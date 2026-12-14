import { createRunner, type Runner } from './interp';
import { parse } from './parser';
import {
  ObservationError,
  codeHash,
  type LanguageRuntime,
  type LiteralInput,
  type PreparedProgram,
  type ValidationContext,
  type WatchExpression,
} from './runtime';
import { ScriptError, type Diagnostic, type Expr, type Stmt } from './types';
import { DebugError, describeValue, evalReadonly, parseWatch } from './inspect';
import { FEATURE_NAMES, validate } from './validate';
import { truthy, type Value } from './values';

export type CompileResult = { ok: true; program: Stmt[] } | { ok: false; diagnostics: Diagnostic[] };

export function compile(
  source: string,
  caps: ValidationContext,
  requirements?: { syntax: Set<string>; functions: Set<string> },
): CompileResult {
  try {
    const program = parse(source);
    const diagnostics = validate(program, caps, requirements);
    return diagnostics.length ? { ok: false, diagnostics } : { ok: true, program };
  } catch (e) {
    if (e instanceof ScriptError) return { ok: false, diagnostics: [e.diagnostic] };
    throw e;
  }
}

const semanticVersion = 'python-1';
const programs = new WeakMap<PreparedProgram, Stmt[]>();
const expressions = new WeakMap<WatchExpression, Expr>();

function literal(input: LiteralInput): string {
  if (input === null) return 'None';
  if (typeof input === 'boolean') return input ? 'True' : 'False';
  if (Array.isArray(input)) return '[' + input.map(literal).join(', ') + ']';
  if (typeof input === 'object')
    return (
      '{' +
      Object.entries(input)
        .map(([key, value]) => literal(key) + ': ' + literal(value))
        .join(', ') +
      '}'
    );
  return JSON.stringify(input);
}

export const pythonRuntime: LanguageRuntime<Value, Runner> & { readonly language: 'python' } = {
  language: 'python',
  semanticVersion,
  costModel: 'python-ticks-1',
  capabilities: Object.freeze(Object.keys(FEATURE_NAMES)),
  prepare(document, context) {
    if (document.language !== this.language)
      return {
        ok: false,
        diagnostics: [
          { kind: 'unsupported', message: 'Código incompatível com a campanha Python.', line: 1, column: 1 },
        ],
      };
    const requirements = { syntax: new Set<string>(), functions: new Set<string>() };
    const result = compile(document.code, context, requirements);
    if (!result.ok) return result;
    const program = Object.freeze<PreparedProgram>({
      language: this.language,
      hash: codeHash(document.code),
      semanticVersion,
      diagnostics: Object.freeze([]),
      requirements: Object.freeze({
        syntax: Object.freeze([...requirements.syntax]),
        functions: Object.freeze([...requirements.functions]),
      }),
      sourceLines: document.code.split('\n').length,
    });
    programs.set(program, result.program);
    return { ok: true, program };
  },
  createExecution(program, host, meter) {
    const ast = programs.get(program);
    if (!ast || program.language !== this.language || program.semanticVersion !== semanticVersion)
      throw new Error('Programa preparado incompatível com o runtime Python.');
    return createRunner(ast, host, meter);
  },
  parseWatch(source) {
    const expression = Object.freeze({ source });
    try {
      expressions.set(expression, parseWatch(source));
    } catch (error) {
      if (error instanceof DebugError) throw new ObservationError(error.message);
      throw error;
    }
    return expression;
  },
  observe(execution, host) {
    const evaluate = (expression: WatchExpression, budget?: number) => {
      const ast = expressions.get(expression);
      if (!ast) throw new ObservationError('Expressão observacional incompatível.');
      try {
        return evalReadonly(ast, { lookup: (name) => execution.peek(name), attr: host.attr }, budget);
      } catch (error) {
        if (error instanceof DebugError) throw new ObservationError(error.message);
        throw error;
      }
    };
    return {
      frame(index) {
        const vars = execution.frameVars(index);
        return vars && [...vars].slice(0, 60).map(([name, value]) => [name, describeValue(value)]);
      },
      evaluate: (expression) => describeValue(evaluate(expression)),
      condition: (expression, budget) => truthy(evaluate(expression, budget)),
    };
  },
  discoverTests(source) {
    try {
      return {
        names: parse(source)
          .flatMap((statement) =>
            statement.type === 'Def' && statement.name.startsWith('test_') ? [statement.name] : [],
          )
          .slice(0, 200),
      };
    } catch (error) {
      return { names: [], error: error instanceof Error ? error.message : String(error) };
    }
  },
  testSource(source, name) {
    const lines = source.split('\n');
    const keep = new Set<number>();
    const statements = parse(source);
    statements.forEach((statement, index) => {
      if (statement.type !== 'Def' && statement.type !== 'Assign') return;
      const end = statements[index + 1]?.line ?? lines.length + 1;
      for (let line = statement.line; line < end; line++) keep.add(line);
    });
    return lines.map((text, index) => (keep.has(index + 1) ? text : '')).join('\n') + `\n${name}()\n`;
  },
  callSource(source, args, output, preferred) {
    const definitions = parse(source).filter((statement) => statement.type === 'Def');
    const selected = definitions.find((statement) => statement.name === preferred) ?? definitions.at(-1);
    if (!selected || !args)
      throw new ScriptError({
        kind: 'syntax',
        message: 'Defina uma função para calcular o resultado.',
        line: 1,
        column: 1,
      });
    return source + '\n' + output + ' = ' + selected.name + '(' + args.map(literal).join(', ') + ')\n';
  },
};
