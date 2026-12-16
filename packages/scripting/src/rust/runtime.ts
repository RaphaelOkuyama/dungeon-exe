/** Contrato LanguageRuntime para Rust 2021 (Cavaleiro Rúnico). */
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
import type { Expr, FnItem, Item, TypeSyn, Unit } from './ast';
import { checkRust, type Model } from './checker';
import { syntaxError } from './lexer';
import { parseRust, parseRustExpr } from './parser';
import { executeRust, inspectRust, type RustExecution, type RustHost } from './vm';

export { rustApiType, rustEnumerator, rustPrototype } from './prelude';

const semanticVersion = 'rust-1';
const programs = new WeakMap<PreparedProgram, Model>();
const watches = new WeakMap<WatchExpression, Expr>();

export const RUST_STARTER = 'fn main() {\n    attack();\n}\n';

/** Programa Rust completo a partir do corpo de main e declarações de topo. */
export function rustSource(body: string, members = ''): string {
  const uses: string[] = [];
  const all = body + '\n' + members;
  if (/\bHashMap\b/.test(all) && !/use\s+std::collections::/.test(all)) uses.push('HashMap');
  if (/\bHashSet\b/.test(all) && !/use\s+std::collections::/.test(all)) uses.push('HashSet');
  if (/\bBTreeMap\b/.test(all) && !/use\s+std::collections::/.test(all)) uses.push('BTreeMap');
  if (/\bBTreeSet\b/.test(all) && !/use\s+std::collections::/.test(all)) uses.push('BTreeSet');
  const head = uses.length
    ? uses.length === 1
      ? `use std::collections::${uses[0]};\n\n`
      : `use std::collections::{${uses.join(', ')}};\n\n`
    : '';
  return `${head}${members ? members.trim() + '\n\n' : ''}fn main() {\n${body}\n}\n`;
}

function funcs(items: Item[]): FnItem[] {
  return items.filter((i): i is FnItem => i.tag === 'fn' && !!i.body);
}

function mainOf(u: Unit): FnItem {
  const main = funcs(u.items).find((f) => f.name === 'main');
  if (!main) return syntaxError('Declare fn main() { ... }.', 1, 1);
  return main;
}

export function appendRustMain(source: string, body: string): string {
  const close = mainOf(parseRust(source)).body!.end - 1;
  return source.slice(0, close) + '\n' + body + '\n' + source.slice(close);
}

export function insertRustMembers(source: string, member: string): string {
  const lines = source.split('\n');
  let at = 0;
  lines.forEach((line, i) => {
    if (/^\s*use\s+/.test(line)) at = i + 1;
  });
  const head = lines.slice(0, at).join('\n');
  const tail = lines.slice(at).join('\n').replace(/^\n+/, '');
  return `${head ? head + '\n\n' : ''}${member.trim()}\n\n${tail}`;
}

function replaceMain(source: string, body: string): string {
  const main = mainOf(parseRust(source));
  return `${source.slice(0, main.body!.start)}{\n${body}\n}${source.slice(main.body!.end)}`;
}

const typeText = (source: string, t: TypeSyn) => source.slice(t.start, t.end).trim();

function literal(value: LiteralInput, type: string): string | null {
  const t = type.replace(/\s+/g, ' ').trim();
  const vec = /^(?:&\s*\[(.+)\]|Vec<(.+)>)$/.exec(t);
  if (vec) {
    if (!Array.isArray(value)) return null;
    const inner = (vec[1] ?? vec[2])!;
    const items = value.map((x) => literal(x, inner));
    if (items.some((x) => x === null)) return null;
    return vec[1] ? `&[${items.join(', ')}]` : `vec![${items.join(', ')}]`;
  }
  const opt = /^Option<(.+)>$/.exec(t);
  if (opt) {
    if (value === null) return 'None';
    const inner = literal(value, opt[1]!);
    return inner === null ? null : `Some(${inner})`;
  }
  if (Array.isArray(value)) return null;
  if (value === null) return 'None';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number')
    return /\b(f32|f64)\b/.test(t) && Number.isInteger(value) ? `${value}.0` : String(value);
  if (typeof value === 'string')
    return t === 'String' ? `String::from(${JSON.stringify(value)})` : JSON.stringify(value);
  return null;
}

type Runtime = LanguageRuntime<BoundaryValue | undefined, RustExecution> & {
  language: 'rust';
  createExecution(
    program: PreparedProgram,
    host: RustHost,
    meter?: Parameters<typeof executeRust>[2],
  ): RustExecution;
};

export const rustRuntime: Runtime = {
  language: 'rust',
  semanticVersion,
  costModel: 'rust-ast-1',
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
      if (document.language !== 'rust') syntaxError('Fonte incompatível com Rust.', 1, 1, 'unsupported');
      const model = checkRust(document.code, context);
      const program = Object.freeze<PreparedProgram>({
        language: 'rust',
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
      throw new Error('Programa Rust preparado incompatível.');
    return executeRust(model, host, meter);
  },
  parseWatch(source) {
    try {
      const node = parseRustExpr(source);
      const pending: Expr[] = [node];
      while (pending.length) {
        const next = pending.pop()!;
        if (next.tag === 'binary') pending.push(next.left, next.right);
        else if (next.tag === 'unary' && (next.op === '-' || next.op === '!')) pending.push(next.expr);
        else if (next.tag === 'paren') pending.push(next.expr);
        else if (!['int', 'float', 'char', 'bool', 'str', 'path'].includes(next.tag))
          throw new ObservationError(
            'Watch Rust aceita variáveis e expressões puras sem chamadas nem mutação.',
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
      if (!node) throw new ObservationError('Watch incompatível com Rust.');
      try {
        return execution.observe(node, budget);
      } catch (error) {
        throw new ObservationError(error instanceof Error ? error.message : 'Expressão Rust inválida.');
      }
    };
    return {
      frame: (index) => execution.frameValues(index),
      evaluate: (value) => inspectRust(read(value, 2_000)),
      condition: (value, budget) => {
        const v = read(value, budget);
        return v.k === 'bool' ? v.v : v.k === 'int' ? v.v !== 0 : v.k !== 'unit';
      },
    };
  },
  discoverTests(source) {
    try {
      return {
        names: funcs(parseRust(source).items)
          .filter((f) => f.name.startsWith('test_') && !f.params.length && !f.ret)
          .map((f) => f.name),
      };
    } catch (error) {
      return { names: [], error: error instanceof Error ? error.message : String(error) };
    }
  },
  testSource(source, name) {
    if (!this.discoverTests(source).names.includes(name))
      syntaxError('O teste precisa ser fn test_nome().', 1, 1);
    return replaceMain(source, `    ${name}();`);
  },
  callSource(source, args, output, preferred) {
    const unit = parseRust(source);
    if (!args || !/^[_a-zA-Z]\w*$/.test(output))
      return syntaxError('Defina uma função com os parâmetros e o retorno do contrato.', 1, 1);
    const plan = (f: FnItem): string[] | null => {
      if (f.params.length !== args.length) return null;
      const parts: string[] = [];
      for (const [i, value] of args.entries()) {
        if (!f.params[i]!.ty) return null;
        const made = literal(value, typeText(source, f.params[i]!.ty!));
        if (made === null) return null;
        parts.push(made);
      }
      return parts;
    };
    const candidates = funcs(unit.items).filter(
      (f) => f.name !== 'main' && !f.generics.length && f.ret && typeText(source, f.ret) !== '()' && plan(f),
    );
    const fn = candidates.find((f) => f.name === preferred) ?? candidates.at(-1);
    if (!fn) return syntaxError('Defina uma função com os parâmetros e o retorno do contrato.', 1, 1);
    const call = `${fn.name}(${plan(fn)!.join(', ')})`;
    if (!funcs(unit.items).some((f) => f.name === 'main')) {
      return `${source.trimEnd()}\n\nfn main() {\n    let ${output} = ${call};\n}\n`;
    }
    return replaceMain(source, `    let ${output} = ${call};`);
  },
};
