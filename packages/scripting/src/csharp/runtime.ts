import type { BoundaryValue } from '../boundaryValue';
import {
  codeHash,
  ObservationError,
  type LanguageRuntime,
  type LiteralInput,
  type PreparedProgram,
  type WatchExpression,
} from '../runtime';
import { reject, type Site } from '../java/syntax';
import { ScriptError } from '../types';
import { compileCSharp, type Model } from './compiler';
import { executeCSharp, inspectCSharp, type CSharpExecution, type CSharpHost } from './execution';
import { parseCSharp, parseCSharpWatch, type Decl, type Expr, type Method } from './syntax';
import { component, genericArgs, head } from './types';

const semanticVersion = 'csharp-2';
const programs = new WeakMap<PreparedProgram, Model>(),
  watches = new WeakMap<WatchExpression, Expr>();
const imports = 'using System;\nusing System.Collections.Generic;\nusing static Dungeon.Game;';
export const CSHARP_STARTER = 'using static Dungeon.Game;\n\nattack();';
export function csharpSource(body: string, members = ''): string {
  return members
    ? `${imports}\n\nstatic class Program {\n${members}\n    static void Main() {\n${body}\n    }\n}\n`
    : `${imports}\n\n${body}\n`;
}

function entry(source: string) {
  const unit = parseCSharp(source);
  const cls =
    unit.declarations.find((decl) => decl.name === 'Program') ??
    unit.declarations.find((decl) => decl.methods.some((method) => method.name === 'Main'));
  if (!cls)
    throw new ScriptError({
      kind: 'syntax',
      message: 'Declare os métodos static numa classe Program.',
      line: 1,
      column: 1,
    });
  return cls;
}
export function appendCSharpMain(source: string, body: string) {
  const main = entry(source).methods.find((method) => method.name === 'Main');
  if (!main || main.body.tag !== 'block') throw new Error('Declare Main com um bloco.');
  const close = main.body.end - 1;
  return source.slice(0, close) + '\n' + body + '\n' + source.slice(close);
}
const methods = (cls: Decl) =>
  cls.methods.filter((method) => method.modifiers.includes('static') && !method.constructor);
function replaceMain(source: string, cls: Decl, body: string, member = '') {
  const main = methods(cls).find((method) => method.name === 'Main');
  const close = cls.end - 1;
  if (main)
    return `${source.slice(0, main.body.start)}{ ${body} }${source.slice(main.body.end, close)}\n${member}\n${source.slice(close)}`;
  return `${source.slice(0, close)}\n${member}\nstatic void Main() { ${body} }\n${source.slice(close)}`;
}
export function insertCSharpMembers(source: string, member: string): string {
  const close = entry(source).end - 1;
  return source.slice(0, close) + '\n' + member + '\n' + source.slice(close);
}
function input(value: LiteralInput, type: string, site: Site): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') {
    const suffix =
      type === 'long'
        ? 'L'
        : type === 'uint'
          ? 'U'
          : type === 'ulong'
            ? 'UL'
            : type === 'float'
              ? 'F'
              : type === 'double'
                ? 'D'
                : '';
    return String(value) + suffix;
  }
  if (Array.isArray(value)) {
    const child = component(type) ?? genericArgs(type)[0];
    if (child && component(type))
      return `new ${type} { ${value.map((item) => input(item, child, site)).join(', ')} }`;
    if (child && head(type) === 'List')
      return `new ${type}() { ${value.map((item) => input(item, child, site)).join(', ')} }`;
  }
  return reject(site, `Entrada de contrato indisponível para ${type}.`, 'unsupported');
}

type Runtime = LanguageRuntime<BoundaryValue | undefined, CSharpExecution> & {
  language: 'csharp';
  createExecution(
    program: PreparedProgram,
    host: CSharpHost,
    meter?: Parameters<typeof executeCSharp>[2],
  ): CSharpExecution;
};
export const csharpRuntime: Runtime = {
  language: 'csharp',
  semanticVersion,
  costModel: 'csharp-ast-1',
  capabilities: Object.freeze([
    'variables',
    'math',
    'compare',
    'bool',
    'if',
    'else',
    'while',
    'for',
    'flow',
    'def',
    'params',
    'return',
    'recursion',
    'list',
    'tuple',
    'dict',
    'set',
    'exceptions',
  ]),
  prepare(document, context) {
    try {
      if (document.language !== 'csharp')
        reject({ line: 1, column: 1 }, 'Fonte incompatível com C#.', 'unsupported');
      const model = compileCSharp(parseCSharp(document.code), context);
      const program = Object.freeze<PreparedProgram>({
        language: 'csharp',
        semanticVersion,
        hash: codeHash(document.code),
        diagnostics: Object.freeze([]),
        sourceLines: document.code.split('\n').length,
        requirements: Object.freeze({
          syntax: Object.freeze(model.syntax),
          functions: Object.freeze(model.functions),
        }),
      });
      programs.set(program, model);
      return { ok: true, program };
    } catch (error) {
      if (error instanceof ScriptError) return { ok: false, diagnostics: [error.diagnostic] };
      throw error;
    }
  },
  createExecution(program, host, meter) {
    const model = programs.get(program);
    if (!model || program.semanticVersion !== semanticVersion)
      throw new Error('Programa C# preparado incompatível.');
    return executeCSharp(model, host, meter);
  },
  parseWatch(source) {
    try {
      const node = parseCSharpWatch(source),
        pending: Expr[] = [node];
      while (pending.length) {
        const next = pending.pop()!;
        if (next.tag === 'binary') pending.push(next.left, next.right);
        else if (next.tag === 'conditional') pending.push(next.test, next.yes, next.no);
        else if (next.tag !== 'literal' && next.tag !== 'name')
          throw new ObservationError('Watch C# aceita locais e expressões sem chamadas ou propriedades.');
      }
      const value = Object.freeze({ source });
      watches.set(value, node);
      return value;
    } catch (error) {
      throw new ObservationError(error instanceof Error ? error.message : String(error));
    }
  },
  observe(execution) {
    const read = (expression: WatchExpression, budget: number) => {
      const node = watches.get(expression);
      if (!node) throw new ObservationError('Watch incompatível com C#.');
      try {
        return execution.observe(node, budget);
      } catch (error) {
        throw new ObservationError(error instanceof Error ? error.message : 'Expressão C# inválida.');
      }
    };
    return {
      frame: (index) => execution.frameValues(index),
      evaluate: (value) => inspectCSharp(read(value, 2_000)),
      condition: (value, budget) => {
        const result = read(value, budget);
        if (typeof result !== 'boolean') throw new ObservationError('Use condição bool.');
        return result;
      },
    };
  },
  discoverTests(source) {
    try {
      return {
        names: methods(entry(source))
          .filter(
            (method) => method.name.startsWith('test_') && method.result === 'void' && !method.params.length,
          )
          .map((method) => method.name),
      };
    } catch (error) {
      return { names: [], error: error instanceof Error ? error.message : String(error) };
    }
  },
  testSource(source, name) {
    const cls = entry(source);
    if (
      !methods(cls).some(
        (method) => method.name === name && method.result === 'void' && !method.params.length,
      )
    )
      reject(cls, 'O teste precisa ser static void, sem parâmetros.');
    return replaceMain(source, cls, `${name}();`);
  },
  callSource(source, args, output, preferred) {
    const cls = entry(source);
    const candidates = methods(cls).filter(
      (method) => method.name !== 'Main' && method.result !== 'void' && method.params.length === args?.length,
    );
    const method: Method | undefined =
      candidates.find((method) => method.name === preferred) ?? candidates.at(-1);
    if (!method || !args || !/^[_a-zA-Z][_a-zA-Z0-9]*$/.test(output))
      return reject(cls, 'Defina um método static com parâmetros e retorno do contrato.');
    const values = args.map((value, index) =>
      input(value, method.params[index]!.type, method.params[index]!),
    );
    return replaceMain(
      source,
      cls,
      `${output} = ${method.name}(${values.join(', ')});`,
      `static ${method.result} ${output};`,
    );
  },
};
