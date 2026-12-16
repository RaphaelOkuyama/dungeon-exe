import type { BoundaryValue } from '../boundaryValue';
import {
  codeHash,
  ObservationError,
  type LanguageRuntime,
  type LiteralInput,
  type PreparedProgram,
  type WatchExpression,
} from '../runtime';
import { ScriptError } from '../types';
import type { Expr, FuncDecl, SourceFile, TypeExpr } from './ast';
import { checkGo, PACKAGES, type Model } from './checker';
import { syntaxError } from './lexer';
import { parseGo, parseGoExpr } from './parser';
import { executeGo, inspectGo, type GoExecution, type GoHost } from './vm';

const semanticVersion = 'go-1';
const programs = new WeakMap<PreparedProgram, Model>(),
  watches = new WeakMap<WatchExpression, Expr>();
export const GO_STARTER = 'package main\n\nfunc main() {\n\tattack()\n}';

/** Imports dos pacotes usados no texto (ajuda para lições e exemplos). */
function importsFor(code: string): string {
  const used = PACKAGES.filter((pkg) => new RegExp(`\\b${pkg}\\.[A-Z]`).test(code));
  if (!used.length) return '';
  return used.length === 1
    ? `import "${used[0]}"\n\n`
    : `import (\n${used.map((p) => `\t"${p}"`).join('\n')}\n)\n\n`;
}
/** Programa completo a partir do corpo de main e de declarações de pacote. */
export function goSource(body: string, members = ''): string {
  return `package main\n\n${importsFor(body + members)}${members ? members.trim() + '\n\n' : ''}func main() {\n${body}\n}\n`;
}

function parsed(source: string): SourceFile {
  return parseGo(source);
}
function mainOf(file: SourceFile): FuncDecl {
  const main = file.funcs.find((fn) => fn.name === 'main' && !fn.recv);
  if (!main) return syntaxError('Declare func main() { ... }.', 1, 1);
  return main;
}
export function appendGoMain(source: string, body: string): string {
  const main = mainOf(parsed(source));
  const close = main.body.end - 1;
  return source.slice(0, close) + '\n' + body + '\n' + source.slice(close);
}
export function insertGoMembers(source: string, member: string): string {
  const file = parsed(source);
  const needed = importsFor(member);
  let out = source.trimEnd() + '\n\n' + member.trim() + '\n';
  // acrescenta imports que faltarem
  for (const pkg of PACKAGES)
    if (needed.includes(`"${pkg}"`) && !file.imports.some((imp) => imp.path === pkg))
      out = out.replace(/^package main\s*\n/, `package main\n\nimport "${pkg}"\n`);
  return out;
}
function replaceMain(source: string, body: string, member = ''): string {
  const main = mainOf(parsed(source));
  return `${source.slice(0, main.body.start)}{\n${body}\n}${source.slice(main.body.end)}${member ? `\n${member}\n` : ''}`;
}
/** Texto Go de um tipo do AST (as posições do parser marcam só o primeiro token). */
function typeText(source: string, t: TypeExpr): string {
  switch (t.k) {
    case 'name':
      return t.pkg ? `${t.pkg}.${t.name}` : t.name;
    case 'ptr':
      return '*' + typeText(source, t.elem);
    case 'slice':
      return '[]' + typeText(source, t.elem);
    case 'array':
      return `[${t.len ? source.slice(t.len.start, t.len.end) : '...'}]${typeText(source, t.elem)}`;
    case 'map':
      return `map[${typeText(source, t.key)}]${typeText(source, t.value)}`;
  }
  return syntaxError('Tipo de contrato indisponível em Go.', t.line, t.column, 'unsupported');
}

function input(value: LiteralInput, type: string): string {
  if (value === null) return 'nil';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number')
    return /^float/.test(type) && Number.isInteger(value) ? `${value}.0` : String(value);
  if (Array.isArray(value)) {
    const elem = type.startsWith('[]') ? type.slice(2) : (/^\[\d+\](.+)$/.exec(type)?.[1] ?? 'any');
    return `${type}{${value.map((item) => input(item, elem)).join(', ')}}`;
  }
  const m = /^map\[(\w+)\](.+)$/.exec(type);
  if (m)
    return `${type}{${Object.entries(value)
      .map(([k, v]) => `${input(m[1] === 'string' ? k : Number(k), m[1]!)}: ${input(v, m[2]!)}`)
      .join(', ')}}`;
  return syntaxError(`Entrada de contrato indisponível para ${type}.`, 1, 1, 'unsupported');
}

type Runtime = LanguageRuntime<BoundaryValue | undefined, GoExecution> & {
  language: 'go';
  createExecution(
    program: PreparedProgram,
    host: GoHost,
    meter?: Parameters<typeof executeGo>[2],
  ): GoExecution;
};
export const goRuntime: Runtime = {
  language: 'go',
  semanticVersion,
  costModel: 'go-ast-1',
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
      if (document.language !== 'go') syntaxError('Fonte incompatível com Go.', 1, 1, 'unsupported');
      const model = checkGo(parseGo(document.code), context);
      const program = Object.freeze<PreparedProgram>({
        language: 'go',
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
      throw new Error('Programa Go preparado incompatível.');
    return executeGo(model, host, meter);
  },
  parseWatch(source) {
    try {
      const node = parseGoExpr(source),
        pending: Expr[] = [node];
      while (pending.length) {
        const next = pending.pop()!;
        if (next.tag === 'binary') pending.push(next.l, next.r);
        else if (next.tag === 'unary' && (next.op === '-' || next.op === '!')) pending.push(next.x);
        else if (next.tag === 'paren') pending.push(next.x);
        else if (next.tag !== 'lit' && next.tag !== 'ident')
          throw new ObservationError('Watch Go aceita variáveis e expressões sem chamadas nem campos.');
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
      if (!node) throw new ObservationError('Watch incompatível com Go.');
      try {
        return execution.observe(node, budget);
      } catch (error) {
        throw new ObservationError(error instanceof Error ? error.message : 'Expressão Go inválida.');
      }
    };
    return {
      frame: (index) => execution.frameValues(index),
      evaluate: (value) => {
        const v = read(value, 2_000);
        return inspectGo(v, null);
      },
      condition: (value, budget) => {
        const result = read(value, budget);
        if (typeof result !== 'boolean') throw new ObservationError('Use uma condição bool.');
        return result;
      },
    };
  },
  discoverTests(source) {
    try {
      return {
        names: parsed(source)
          .funcs.filter(
            (fn) =>
              !fn.recv && fn.name.startsWith('test_') && !fn.sig.params.length && !fn.sig.results.length,
          )
          .map((fn) => fn.name),
      };
    } catch (error) {
      return { names: [], error: error instanceof Error ? error.message : String(error) };
    }
  },
  testSource(source, name) {
    const file = parsed(source);
    if (
      !file.funcs.some(
        (fn) => !fn.recv && fn.name === name && !fn.sig.params.length && !fn.sig.results.length,
      )
    )
      syntaxError('O teste precisa ser func sem parâmetros nem retorno.', 1, 1);
    return replaceMain(source, `\t${name}()`);
  },
  callSource(source, args, output, preferred) {
    const file = parsed(source);
    const candidates = file.funcs.filter(
      (fn) =>
        !fn.recv &&
        fn.name !== 'main' &&
        fn.sig.results.length === 1 &&
        fn.sig.params.length === args?.length,
    );
    const fn = candidates.find((item) => item.name === preferred) ?? candidates.at(-1);
    if (!fn || !args || !/^[_a-zA-Z][_a-zA-Z0-9]*$/.test(output))
      return syntaxError('Defina uma função com os parâmetros e o retorno do contrato.', 1, 1);
    if (fn.sig.variadic)
      return syntaxError('A função do contrato não pode ser variádica.', fn.pos.line, fn.pos.column);
    const values = args.map((value, index) => input(value, typeText(source, fn.sig.params[index]!.type)));
    return replaceMain(
      source,
      `\t${output} = ${fn.name}(${values.join(', ')})`,
      `var ${output} ${typeText(source, fn.sig.results[0]!.type)}`,
    );
  },
};

/** Tipo Go de um tipo da assinatura compartilhada (escrita em Java). */
export function goApiType(java: string): string {
  if (java.endsWith('[]')) return '[]' + goApiType(java.slice(0, -2));
  const map = /^Map<(\w+),\s*(\w+)>$/.exec(java);
  if (map) return `map[${goApiType(map[1]!)}]${goApiType(map[2]!)}`;
  switch (java) {
    case 'int':
    case 'long':
      return 'int';
    case 'Integer':
    case 'Long':
      return '(int, bool)';
    case 'double':
      return 'float64';
    case 'Double':
      return '(float64, bool)';
    case 'boolean':
      return 'bool';
    case 'Boolean':
      return '(bool, bool)';
    case 'String':
      return 'string';
    case 'Object':
      return 'any';
    case 'void':
      return '';
    case 'DungeonObject':
      return 'Object';
  }
  return java;
}
