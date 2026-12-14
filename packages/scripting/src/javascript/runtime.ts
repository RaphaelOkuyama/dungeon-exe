import type { ExpressionStatement, Program } from 'acorn';
import type { BoundaryValue } from '../boundaryValue';
import {
  ObservationError,
  codeHash,
  type LanguageRuntime,
  type PreparedProgram,
  type WatchExpression,
} from '../runtime';
import { ScriptError } from '../types';
import { executeJavaScript, type JavaScriptExecution, type JavaScriptHost } from './execution';
import { parseJavaScript, STRICT_HEADER, syntaxByNode, validateJavaScript } from './frontend';
import { inspectValue } from './values';

const programs = new WeakMap<PreparedProgram, Program>();
const observations = new WeakMap<WatchExpression, ExpressionStatement['expression']>();
const semanticVersion = 'javascript-2';

type Runtime = Omit<LanguageRuntime<BoundaryValue | undefined, JavaScriptExecution>, 'createExecution'> & {
  readonly language: 'javascript';
  createExecution(
    program: PreparedProgram,
    host: JavaScriptHost,
    meter?: Parameters<typeof executeJavaScript>[2],
  ): JavaScriptExecution;
};

export const javaScriptRuntime: Runtime = {
  language: 'javascript',
  semanticVersion,
  costModel: 'javascript-ast-1',
  capabilities: Object.freeze([
    ...new Set([...Object.values(syntaxByNode), 'compare', 'params', 'set', 'recursion']),
  ]),
  prepare(document, context) {
    try {
      if (document.language !== 'javascript')
        throw new ScriptError({
          kind: 'unsupported',
          message: 'Fonte incompatível com JavaScript.',
          line: 1,
          column: 1,
        });
      const ast = parseJavaScript(document.code);
      const requirements = validateJavaScript(ast, context);
      const program = Object.freeze<PreparedProgram>({
        language: 'javascript',
        hash: codeHash(document.code),
        semanticVersion,
        diagnostics: Object.freeze([]),
        requirements: Object.freeze({
          syntax: Object.freeze(requirements.syntax),
          functions: Object.freeze(requirements.functions),
        }),
        sourceLines: document.code.split('\n').length,
      });
      programs.set(program, ast);
      return { ok: true, program };
    } catch (error) {
      if (error instanceof ScriptError) return { ok: false, diagnostics: [error.diagnostic] };
      throw error;
    }
  },
  createExecution(program, host, meter) {
    const ast = programs.get(program);
    if (!ast || program.language !== 'javascript' || program.semanticVersion !== semanticVersion)
      throw new Error('Programa preparado incompatível com JavaScript.');
    return executeJavaScript(ast, host, meter);
  },
  parseWatch(source) {
    try {
      const ast = parseJavaScript(`(${source}\n);`);
      validateJavaScript(ast, undefined, true);
      if (ast.body.length !== 1 || ast.body[0]?.type !== 'ExpressionStatement')
        throw new ObservationError('Use uma expressão sem efeitos colaterais.');
      const watch = Object.freeze({ source });
      observations.set(watch, ast.body[0].expression);
      return watch;
    } catch (error) {
      throw new ObservationError(error instanceof Error ? error.message : String(error));
    }
  },
  observe(execution) {
    const evaluate = (watch: WatchExpression, budget: number) => {
      const expr = observations.get(watch);
      if (!expr) throw new ObservationError('Expressão observacional incompatível.');
      try {
        return execution.observe(expr, budget);
      } catch (error) {
        throw new ObservationError(error instanceof Error ? error.message : String(error));
      }
    };
    return {
      frame: (index) => execution.frameValues(index)?.map(([name, value]) => [name, inspectValue(value)]),
      evaluate: (watch) => inspectValue(evaluate(watch, 2000)),
      condition: (watch, budget) => Boolean(evaluate(watch, budget)),
    };
  },
  discoverTests(source) {
    try {
      return {
        names: parseJavaScript(source)
          .body.flatMap((statement) =>
            statement.type === 'FunctionDeclaration' && statement.id?.name.startsWith('test_')
              ? [statement.id.name]
              : [],
          )
          .slice(0, 200),
      };
    } catch (error) {
      return { names: [], error: error instanceof Error ? error.message : String(error) };
    }
  },
  testSource(source, name) {
    const ast = parseJavaScript(source);
    const ranges = ast.body.filter(
      (node) => node.type === 'VariableDeclaration' || node.type === 'FunctionDeclaration',
    );
    const kept: string[] = source.split('').map((char) => (char === '\n' || char === '\r' ? char : ' '));
    for (const node of ranges)
      for (let i = node.start - STRICT_HEADER.length; i < node.end - STRICT_HEADER.length; i++)
        kept[i] = source[i]!;
    return kept.join('') + `\n${name}();\n`;
  },
  callSource(source, args, output, preferred) {
    const functions = parseJavaScript(source).body.filter(
      (statement) => statement.type === 'FunctionDeclaration',
    );
    const chosen = functions.find((statement) => statement.id?.name === preferred) ?? functions.at(-1);
    if (!chosen?.id || !args)
      throw new ScriptError({
        kind: 'syntax',
        message: 'Defina uma função para calcular o resultado.',
        line: 1,
        column: 1,
      });
    return `${source}\nconst ${output} = ${chosen.id.name}(${args.map((arg) => JSON.stringify(arg)).join(', ')});\n`;
  },
};
