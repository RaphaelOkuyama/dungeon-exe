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
import type { Declarator, Expr, FuncDef, Specs, Unit } from './ast';
import { checkC, type Model } from './checker';
import { dungeonTypes, HEADER_TYPEDEFS } from './headers';
import { syntaxError } from './lexer';
import { parseC, parseCExpr } from './parser';
import { executeC, inspectC, type CExecution, type CHost } from './vm';

export { cApiType, cPrototype, cEnumerator } from './headers';

const semanticVersion = 'c-1';
const programs = new WeakMap<PreparedProgram, Model>(),
  watches = new WeakMap<WatchExpression, Expr>();
export const C_STARTER = 'int main(void) {\n    attack();\n}\n';

const HEADER_NAMES: Record<string, RegExp> = {
  'stdio.h': /\b(printf|sprintf|snprintf|puts|putchar|EOF)\b/,
  'stdlib.h': /\b(malloc|calloc|realloc|free|abs|labs|llabs|atoi|qsort)\s*\(/,
  'string.h':
    /\b(strlen|strcmp|strncmp|strcpy|strncpy|strcat|strncat|strchr|strstr|memcpy|memmove|memset|memcmp)\s*\(/,
  'math.h': /\b(sqrt|pow|fabs|floor|ceil|fmin|fmax|round)\s*\(/,
  'ctype.h': /\b(isdigit|isalpha|isalnum|isspace|isupper|islower|toupper|tolower)\s*\(/,
  'limits.h':
    /\b(CHAR_BIT|S?CHAR_M(IN|AX)|UCHAR_MAX|U?SHRT_M(IN|AX)|U?INT_M(IN|AX)|U?LONG_M(IN|AX)|U?LLONG_M(IN|AX))\b/,
  'stdint.h': /\bu?int(8|16|32|64)_t\b|\b(U?INT(8|16|32|64)_M(IN|AX)|SIZE_MAX)\b/,
  'assert.h': /\bassert\s*\(/,
};
/** #include dos cabeçalhos usados no texto (lições e exemplos). */
function includesFor(code: string, present = ''): string {
  return Object.entries(HEADER_NAMES)
    .filter(([h, re]) => re.test(code) && !present.includes(`<${h}>`))
    .map(([h]) => `#include <${h}>\n`)
    .join('');
}
/** Programa completo a partir do corpo de main e de declarações globais. */
export function cSource(body: string, members = ''): string {
  const inc = includesFor(body + members);
  return `${inc}${inc ? '\n' : ''}${members ? members.trim() + '\n\n' : ''}int main(void) {\n${body}\n}\n`;
}

/** Análise só sintática para as ferramentas de texto: nomes maiúsculos seguidos de nome viram tipos. */
function parsed(source: string): Unit {
  const guesses = [...source.matchAll(/\b([A-Z]\w*)\s*\*?\s*(?=[A-Za-z_(])/g)].map((m) => m[1]!);
  return parseC(source, {
    typedefs: [...dungeonTypes({}).typedefs.keys(), ...Object.keys(HEADER_TYPEDEFS), ...guesses],
  });
}
const funcs = (u: Unit) => u.items.filter((i): i is FuncDef => i.tag === 'func');
function mainOf(u: Unit): FuncDef {
  const main = funcs(u).find((f) => f.decl.name === 'main');
  if (!main) return syntaxError('Declare int main(void) { ... }.', 1, 1);
  return main;
}
export function appendCMain(source: string, body: string): string {
  const close = mainOf(parsed(source)).body.end - 1;
  return source.slice(0, close) + '\n' + body + '\n' + source.slice(close);
}
/** Insere declarações antes da primeira função (depois dos #include) e acrescenta cabeçalhos. */
export function insertCMembers(source: string, member: string): string {
  const lines = source.split('\n');
  let at = 0;
  lines.forEach((line, i) => {
    if (/^\s*#/.test(line)) at = i + 1;
  });
  const head = lines.slice(0, at).join('\n');
  const inc = includesFor(member, head);
  const before = head + (head ? '\n' : '') + inc;
  return `${before}${before ? '\n' : ''}${member.trim()}\n\n${lines.slice(at).join('\n').replace(/^\n+/, '')}`;
}
function replaceMain(source: string, body: string, member = ''): string {
  const main = mainOf(parsed(source));
  const inc = includesFor(body, source);
  const text = `${source.slice(0, main.start)}${member ? member + '\n\n' : ''}${source.slice(main.start, main.body.start)}{\n${body}\n}${source.slice(main.body.end)}`;
  return inc + text;
}
const specsText = (source: string, s: Specs) =>
  source
    .slice(s.start, s.end)
    .replace(/\b(static|const)\b\s*/g, '')
    .trim();
const isPointer = (d: Declarator) => d.ops.some((o) => o.k === 'ptr' || o.k === 'array');
const fnOp = (f: FuncDef) => f.decl.ops.at(-1) as Extract<Declarator['ops'][number], { k: 'func' }>;

function literal(value: LiteralInput, type: string): string {
  if (value === null) return 'NULL';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number')
    return /\b(double|float)\b/.test(type) && Number.isInteger(value) ? `${value}.0` : String(value);
  if (typeof value === 'string') return JSON.stringify(value);
  return syntaxError(`Entrada de contrato indisponível para ${type}.`, 1, 1, 'unsupported');
}

/** Tipos de lista de dungeon.h aceitos como argumento de contrato e o tipo dos seus itens. */
const LIST_ITEMS: Record<string, string> = {
  IntArray: 'int',
  LongArray: 'long',
  StringArray: 'const char *',
  IntGrid: 'IntArray',
  IntGrid3: 'IntGrid',
};

type Runtime = LanguageRuntime<BoundaryValue | undefined, CExecution> & {
  language: 'c';
  createExecution(program: PreparedProgram, host: CHost, meter?: Parameters<typeof executeC>[2]): CExecution;
};
export const cRuntime: Runtime = {
  language: 'c',
  semanticVersion,
  costModel: 'c-ast-1',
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
      if (document.language !== 'c') syntaxError('Fonte incompatível com C.', 1, 1, 'unsupported');
      const model = checkC(document.code, context);
      const program = Object.freeze<PreparedProgram>({
        language: 'c',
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
      throw new Error('Programa C preparado incompatível.');
    return executeC(model, host, meter);
  },
  parseWatch(source) {
    try {
      const node = parseCExpr(source),
        pending: Expr[] = [node];
      while (pending.length) {
        const next = pending.pop()!;
        if (next.tag === 'binary' || next.tag === 'logical') pending.push(next.l, next.r);
        else if (next.tag === 'unary' && (next.op === '-' || next.op === '!')) pending.push(next.x);
        else if (next.tag === 'paren') pending.push(next.x);
        else if (!['int', 'float', 'char', 'ident'].includes(next.tag))
          throw new ObservationError(
            'Watch C aceita variáveis e expressões sem chamadas, ponteiros nem campos.',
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
      if (!node) throw new ObservationError('Watch incompatível com C.');
      try {
        return execution.observe(node, budget);
      } catch (error) {
        throw new ObservationError(error instanceof Error ? error.message : 'Expressão C inválida.');
      }
    };
    return {
      frame: (index) => execution.frameValues(index),
      evaluate: (value) => inspectC(read(value, 2_000)),
      condition: (value, budget) => {
        const result = read(value, budget);
        if (typeof result !== 'bigint' && typeof result !== 'number')
          throw new ObservationError('Use uma condição numérica.');
        return result !== 0n && result !== 0;
      },
    };
  },
  discoverTests(source) {
    try {
      return {
        names: funcs(parsed(source))
          .filter((f) => {
            const op = fnOp(f);
            return (
              f.decl.name!.startsWith('test_') &&
              !op.params.length &&
              f.specs.words.join(' ') === 'void' &&
              f.decl.ops.length === 1
            );
          })
          .map((f) => f.decl.name!),
      };
    } catch (error) {
      return { names: [], error: error instanceof Error ? error.message : String(error) };
    }
  },
  testSource(source, name) {
    if (!this.discoverTests(source).names.includes(name))
      syntaxError('O teste precisa ser void test_nome(void).', 1, 1);
    return replaceMain(source, `    ${name}();`);
  },
  callSource(source, args, output, preferred) {
    const unit = parsed(source);
    if (!args || !/^[_a-zA-Z]\w*$/.test(output))
      return syntaxError('Defina uma função com os parâmetros e o retorno do contrato.', 1, 1);
    const plan = (f: FuncDef) => {
      const params = fnOp(f).params;
      const parts: string[] = [];
      const globals: string[] = [];
      /** Inicializador de um elemento; listas aninhadas viram arrays estáticos de IntArray, IntGrid... */
      const init = (value: LiteralInput, type: string, name: string): string | null => {
        const item = LIST_ITEMS[type];
        if (!item) return Array.isArray(value) ? null : literal(value, type);
        if (!Array.isArray(value)) return null;
        const items = value.map((x, j) => init(x, item, `${name}_${j}`));
        if (items.some((x) => x === null)) return null;
        if (!value.length) return '{0, NULL}';
        globals.push(`static const ${item} ${name}[] = {${items.join(', ')}};`);
        return `{${value.length}, ${name}}`;
      };
      let pi = 0;
      for (const [i, value] of args.entries()) {
        const p = params[pi];
        if (!p) return null;
        const type = specsText(source, p.specs);
        const name = `contract_arg${i}`;
        if (Array.isArray(value) && !isPointer(p.decl) && LIST_ITEMS[type]) {
          const made = init(value, type, `${name}_items`);
          if (made === null) return null;
          globals.push(`static ${type} ${name} = ${made};`);
          parts.push(name);
          pi += 1;
          continue;
        }
        if (Array.isArray(value)) {
          if (!isPointer(p.decl)) return null;
          // Elemento = tipo base com os ponteiros internos (const char **xs → const char *).
          const inner = p.decl.ops.slice(0, -1);
          const elem = inner.length
            ? `${source
                .slice(p.specs.start, p.specs.end)
                .replace(/\bstatic\b\s*/g, '')
                .trim()} ${inner.map((o) => (o.k === 'ptr' && o.isConst ? '*const ' : '*')).join('')}`.trim()
            : type;
          const items = value.map((x, j) => init(x, elem, `${name}_${j}`));
          if (items.some((x) => x === null)) return null;
          globals.push(`static ${elem} ${name}[] = {${items.join(', ')}${value.length ? '' : '0'}};`);
          parts.push(name);
          const next = params[pi + 1];
          if (
            next &&
            !isPointer(next.decl) &&
            /\b(int|long|size_t|short)\b/.test(specsText(source, next.specs))
          ) {
            parts.push(String(value.length));
            pi += 2;
          } else pi += 1;
          continue;
        }
        if (value !== null && typeof value === 'object') return null;
        parts.push(literal(value, type + (isPointer(p.decl) ? '*' : '')));
        pi += 1;
      }
      return pi === params.length ? { parts, globals } : null;
    };
    const candidates = funcs(unit).filter(
      (f) =>
        f.decl.name !== 'main' && !(f.specs.words.join(' ') === 'void' && f.decl.ops.length === 1) && plan(f),
    );
    const fn = candidates.find((f) => f.decl.name === preferred) ?? candidates.at(-1);
    if (!fn) return syntaxError('Defina uma função com os parâmetros e o retorno do contrato.', 1, 1);
    const { parts, globals } = plan(fn)!;
    const stars = fn.decl.ops.slice(0, -1).filter((o) => o.k === 'ptr').length;
    const ret = `${source
      .slice(fn.specs.start, fn.specs.end)
      .replace(/\bstatic\b\s*/g, '')
      .trim()} ${'*'.repeat(stars)}`;
    const member = [...globals, `${ret}${output};`].join('\n');
    return replaceMain(source, `    ${output} = ${fn.decl.name}(${parts.join(', ')});`, member);
  },
};
