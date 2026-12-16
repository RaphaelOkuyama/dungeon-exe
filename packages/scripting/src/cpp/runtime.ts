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
import type { Expr, FuncDecl, TopLevel, TypeSyn, Unit } from './ast';
import { checkCpp, type Model } from './checker';
import { syntaxError } from './lexer';
import { parseCpp, parseCppExpr } from './parser';
import { executeCpp, inspectCpp, type CppExecution, type CppHost } from './vm';

export { cppApiType, cppPrototype, cppEnumerator } from './headers';

const semanticVersion = 'cpp-1';
const programs = new WeakMap<PreparedProgram, Model>(),
  watches = new WeakMap<WatchExpression, Expr>();
export const CPP_STARTER = 'int main() {\n    attack();\n}\n';

const HEADER_NAMES: Record<string, RegExp> = {
  iostream: /\bstd::(cout|endl)\b|\bcout\b/,
  string: /\bstd::(string|to_string|stoi|stol|stod)\b/,
  vector: /\bstd::vector\b/,
  map: /\bstd::map\b/,
  set: /\bstd::set\b/,
  array: /\bstd::array\b/,
  optional: /\bstd::(optional|nullopt)\b/,
  algorithm:
    /\bstd::(sort|reverse|find|find_if|count|count_if|min|max|min_element|max_element|fill|any_of|all_of|none_of)\b/,
  numeric: /\bstd::accumulate\b/,
  utility: /\bstd::(pair|make_pair|swap)\b/,
  stdexcept:
    /\bstd::(runtime_error|logic_error|out_of_range|invalid_argument|overflow_error|range_error|length_error)\b/,
  cmath: /\b(std::)?(sqrt|pow|floor|ceil|round|fabs|abs)\s*\(/,
  cstdio: /\bprintf\s*\(/,
  cstring: /\b(strlen|strcmp)\s*\(/,
  cassert: /\bassert\s*\(/,
  climits: /\b(INT_MAX|INT_MIN|LONG_MAX|LONG_MIN)\b/,
};
/** #include dos cabeçalhos usados no texto (lições e exemplos). */
function includesFor(code: string, present = ''): string {
  return Object.entries(HEADER_NAMES)
    .filter(([h, re]) => re.test(code) && !present.includes(`<${h}>`))
    .map(([h]) => `#include <${h}>\n`)
    .join('');
}
/** Programa completo a partir do corpo de main e de declarações globais. */
export function cppSource(body: string, members = ''): string {
  const inc = includesFor(body + members);
  return `${inc}${inc ? '\n' : ''}${members ? members.trim() + '\n\n' : ''}int main() {\n${body}\n}\n`;
}

/** Análise só sintática para as ferramentas de texto: nomes maiúsculos seguidos de nome viram tipos. */
function parsed(source: string): Unit {
  const guesses = [...source.matchAll(/\b([A-Z]\w*)\s*[*&]?\s*(?=[A-Za-z_(])/g)].map((m) => m[1]!);
  return parseCpp(source, { types: [...new Set(guesses)] });
}
function funcs(items: TopLevel[]): FuncDecl[] {
  const out: FuncDecl[] = [];
  for (const i of items) if (i.tag === 'func' && !i.qual.length && i.body) out.push(i);
  return out;
}
function mainOf(u: Unit): FuncDecl {
  const main = funcs(u.items).find((f) => f.name === 'main');
  if (!main) return syntaxError('Declare int main() { ... }.', 1, 1);
  return main;
}
export function appendCppMain(source: string, body: string): string {
  const close = mainOf(parsed(source)).body!.end - 1;
  return source.slice(0, close) + '\n' + body + '\n' + source.slice(close);
}
/** Insere declarações antes da primeira definição (depois de #include e using) e acrescenta cabeçalhos. */
export function insertCppMembers(source: string, member: string): string {
  const lines = source.split('\n');
  let at = 0;
  lines.forEach((line, i) => {
    if (/^\s*(#|using\s+namespace\b)/.test(line)) at = i + 1;
  });
  const head = lines.slice(0, at).join('\n');
  const inc = includesFor(member, head);
  const before = head + (head ? '\n' : '') + inc;
  return `${before}${before ? '\n' : ''}${member.trim()}\n\n${lines.slice(at).join('\n').replace(/^\n+/, '')}`;
}
function replaceMain(source: string, body: string, member = ''): string {
  const main = mainOf(parsed(source));
  const inc = includesFor(body + member, source);
  const text = `${source.slice(0, main.start)}${member ? member + '\n\n' : ''}${source.slice(main.start, main.body!.start)}{\n${body}\n}${source.slice(main.body!.end)}`;
  return inc + text;
}
const typeText = (source: string, t: TypeSyn) =>
  source
    .slice(t.start, t.end)
    .replace(/\b(static|inline|constexpr)\b\s*/g, '')
    .trim();
const bare = (text: string) =>
  text
    .replace(/\bconst\b/g, '')
    .replace(/&/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Literal C++ de uma entrada de contrato para o tipo do parâmetro (texto). */
function literal(value: LiteralInput, type: string): string | null {
  const t = bare(type);
  const vec = /^std::vector\s*<\s*(.+)\s*>$/.exec(t);
  if (vec) {
    if (!Array.isArray(value)) return null;
    const items = value.map((x) => literal(x, vec[1]!));
    if (items.some((x) => x === null)) return null;
    return `${t}{${items.join(', ')}}`;
  }
  if (Array.isArray(value)) return null;
  if (value === null) return /optional/.test(t) ? 'std::nullopt' : 'nullptr';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number')
    return /\b(double|float)\b/.test(t) && Number.isInteger(value) ? `${value}.0` : String(value);
  if (typeof value === 'string')
    return /std::string/.test(t) ? `std::string(${JSON.stringify(value)})` : JSON.stringify(value);
  return null;
}

type Runtime = LanguageRuntime<BoundaryValue | undefined, CppExecution> & {
  language: 'cpp';
  createExecution(
    program: PreparedProgram,
    host: CppHost,
    meter?: Parameters<typeof executeCpp>[2],
  ): CppExecution;
};
export const cppRuntime: Runtime = {
  language: 'cpp',
  semanticVersion,
  costModel: 'cpp-ast-1',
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
      if (document.language !== 'cpp') syntaxError('Fonte incompatível com C++.', 1, 1, 'unsupported');
      const model = checkCpp(document.code, context);
      const program = Object.freeze<PreparedProgram>({
        language: 'cpp',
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
      throw new Error('Programa C++ preparado incompatível.');
    return executeCpp(model, host, meter);
  },
  parseWatch(source) {
    try {
      const node = parseCppExpr(source),
        pending: Expr[] = [node];
      while (pending.length) {
        const next = pending.pop()!;
        if (next.tag === 'binary' || next.tag === 'logical') pending.push(next.l, next.r2);
        else if (next.tag === 'unary' && (next.op === '-' || next.op === '!')) pending.push(next.x);
        else if (next.tag === 'paren') pending.push(next.x);
        else if (next.tag === 'name' && next.path.some((p) => p.args))
          throw new ObservationError('Watch C++ não aceita templates.');
        else if (!['int', 'float', 'char', 'bool', 'name'].includes(next.tag))
          throw new ObservationError(
            'Watch C++ aceita variáveis e expressões sem chamadas, ponteiros nem campos.',
          );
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
      if (!node) throw new ObservationError('Watch incompatível com C++.');
      try {
        return execution.observe(node, budget);
      } catch (error) {
        throw new ObservationError(error instanceof Error ? error.message : 'Expressão C++ inválida.');
      }
    };
    return {
      frame: (index) => execution.frameValues(index),
      evaluate: (value) => inspectCpp(read(value, 2_000)),
      condition: (value, budget) => !!read(value, budget),
    };
  },
  discoverTests(source) {
    try {
      return {
        names: funcs(parsed(source).items)
          .filter(
            (f) =>
              f.name.startsWith('test_') && !f.params.length && f.ret && typeText(source, f.ret) === 'void',
          )
          .map((f) => f.name),
      };
    } catch (error) {
      return { names: [], error: error instanceof Error ? error.message : String(error) };
    }
  },
  testSource(source, name) {
    if (!this.discoverTests(source).names.includes(name))
      syntaxError('O teste precisa ser void test_nome().', 1, 1);
    return replaceMain(source, `    ${name}();`);
  },
  callSource(source, args, output, preferred) {
    const unit = parsed(source);
    if (!args || !/^[_a-zA-Z]\w*$/.test(output))
      return syntaxError('Defina uma função com os parâmetros e o retorno do contrato.', 1, 1);
    const plan = (f: FuncDecl): string[] | null => {
      if (f.params.length !== args.length) return null;
      const parts: string[] = [];
      for (const [i, value] of args.entries()) {
        const made = literal(value, typeText(source, f.params[i]!.type));
        if (made === null) return null;
        parts.push(made);
      }
      return parts;
    };
    const candidates = funcs(unit.items).filter(
      (f) => f.name !== 'main' && !f.template && f.ret && typeText(source, f.ret) !== 'void' && plan(f),
    );
    const fn = candidates.find((f) => f.name === preferred) ?? candidates.at(-1);
    if (!fn) return syntaxError('Defina uma função com os parâmetros e o retorno do contrato.', 1, 1);
    const ret = bare(typeText(source, fn.ret!));
    const call = `${fn.name}(${plan(fn)!.join(', ')})`;
    if (ret === 'auto') return replaceMain(source, '', `auto ${output} = ${call};`);
    return replaceMain(source, `    ${output} = ${call};`, `${ret} ${output};`);
  },
};
