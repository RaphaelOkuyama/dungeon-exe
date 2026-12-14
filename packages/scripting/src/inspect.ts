import { binop, cmp, index } from './interp';
import { parse } from './parser';
import { ScriptError, type Expr } from './types';
import {
  LIMITS,
  PyDict,
  PyFloat,
  PyFunc,
  PyList,
  PyRange,
  PySet,
  PyTuple,
  ValueError,
  asNum,
  compare,
  iterate,
  keyOf,
  length,
  rangeLen,
  repr,
  str,
  truthy,
  typeName,
  type Value,
} from './values';

/**
 * Inspeção somente leitura (impl. 10): watches e condições de breakpoint.
 * Mesmo parser e mesmas regras de valores do interpretador, mas com política restrita:
 * nenhuma chamada ao jogo, nenhuma função do jogador, nenhum método que muta, orçamento fixo.
 */
export class DebugError extends Error {}

export const WATCH_LIMITS = { chars: 200, budget: 5000 } as const;

/** Compila uma expressão de inspeção (uma linha, sem comandos). */
export function parseWatch(src: string): Expr {
  const text = src.trim();
  if (!text) throw new DebugError('Expressão vazia.');
  if (text.length > WATCH_LIMITS.chars)
    throw new DebugError(`Expressão longa demais (máximo de ${WATCH_LIMITS.chars} caracteres).`);
  if (/[\n\r]/.test(text)) throw new DebugError('A expressão precisa caber em uma linha.');
  let prog;
  try {
    prog = parse(text);
  } catch (e) {
    if (e instanceof ScriptError) throw new DebugError(`Expressão inválida: ${e.message}`);
    throw e;
  }
  const s = prog[0];
  if (prog.length !== 1 || !s || s.type !== 'Expr')
    throw new DebugError('Use só uma expressão (sem atribuição, laço ou def).');
  return s.expr;
}

export interface ReadEnv {
  lookup(name: string): Value | undefined;
  attr(namespace: string, name: string): Value | undefined;
}

const READ_CALLS = new Set(['len', 'abs', 'min', 'max', 'sum', 'sorted', 'str', 'list', 'tuple', 'set']);
const READ_METHODS = new Set(['get', 'keys', 'values', 'items', 'count', 'index']);

/** Avalia sem efeitos colaterais. Lança DebugError (nunca ScriptError) com mensagem pedagógica. */
export function evalReadonly(e: Expr, env: ReadEnv, budget: number = WATCH_LIMITS.budget): Value {
  let left = budget;
  const spend = (n = 1) => {
    left -= n;
    if (left < 0) throw new DebugError('A expressão ficou cara demais para inspeção (orçamento esgotado).');
  };
  const items = (v: Value): Value[] => {
    const n = v instanceof PyRange ? rangeLen(v) : length(v);
    if (n > LIMITS.collection) throw new DebugError('Coleção grande demais para inspeção.');
    spend(n);
    return [...iterate(v)];
  };
  const ev = (x: Expr): Value => {
    spend();
    switch (x.type) {
      case 'Const':
        return x.isFloat ? new PyFloat(x.value as number) : x.value;
      case 'Name': {
        const v = env.lookup(x.name);
        if (v === undefined) throw new DebugError(`'${x.name}' não existe neste escopo agora.`);
        return v;
      }
      case 'BinOp':
        return binop(x.op, ev(x.left), ev(x.right), x);
      case 'Unary': {
        const v = ev(x.operand);
        if (x.op === 'not') return !truthy(v);
        const n = asNum(v);
        if (n === null) throw new DebugError(`O operador '${x.op}' não funciona com ${typeName(v)}.`);
        const r = x.op === '-' ? -n : n;
        return v instanceof PyFloat ? new PyFloat(r) : r;
      }
      case 'BoolOp': {
        const l = ev(x.left);
        if (x.op === 'and' ? !truthy(l) : truthy(l)) return l;
        return ev(x.right);
      }
      case 'Compare': {
        let l = ev(x.left);
        for (let i = 0; i < x.ops.length; i++) {
          const r = ev(x.rights[i]!);
          if (!cmp(x.ops[i]!, l, r, x)) return false;
          l = r;
        }
        return true;
      }
      case 'List':
        return new PyList(x.items.map(ev));
      case 'Tuple':
        return new PyTuple(x.items.map(ev));
      case 'Set':
      case 'Dict':
        throw new DebugError('Literais de set/dict não são aceitos em inspeção.');
      case 'Index':
        return index(ev(x.target), ev(x.index), x);
      case 'Attr': {
        if (x.target.type === 'Name') {
          const v = env.attr(x.target.name, x.name);
          if (v !== undefined) return v;
        }
        throw new DebugError(`'${x.name}' não existe aqui.`);
      }
      case 'Method': {
        if (!READ_METHODS.has(x.name))
          throw new DebugError(`${x.name}() pode alterar dados: não é permitido em inspeção.`);
        const t = ev(x.target);
        const args = x.args.map(ev);
        if (t instanceof PyDict) {
          spend(t.map.size);
          if (x.name === 'get') return t.map.get(keyFor(args[0] ?? null))?.[1] ?? args[1] ?? null;
          const es = [...t.map.values()];
          if (x.name === 'keys') return new PyList(es.map(([k]) => k));
          if (x.name === 'values') return new PyList(es.map(([, v]) => v));
          if (x.name === 'items') return new PyList(es.map(([k, v]) => new PyTuple([k, v])));
        }
        if (t instanceof PyList && (x.name === 'count' || x.name === 'index')) {
          spend(t.items.length);
          const i = t.items.findIndex((y) => cmp('==', y, args[0] ?? null, x));
          if (x.name === 'count') return t.items.filter((y) => cmp('==', y, args[0] ?? null, x)).length;
          if (i < 0) throw new DebugError(`${repr(args[0] ?? null)} não está na lista.`);
          return i;
        }
        throw new DebugError(`O tipo ${typeName(t)} não tem o método ${x.name}() em inspeção.`);
      }
      case 'Call': {
        const name = x.func.type === 'Name' ? x.func.name : '';
        if (!READ_CALLS.has(name) || env.lookup(name) instanceof PyFunc)
          throw new DebugError(
            `Chamar ${name || 'funções'}() não é permitido em inspeção: só len, abs, min, max, sum, sorted, str, list, tuple e set.`,
          );
        const args = x.args.map(ev);
        const a = args[0] ?? null;
        if (args.length !== 1 && !(name === 'min' || name === 'max' || name === 'sum'))
          throw new DebugError(`${name}() espera 1 argumento em inspeção.`);
        switch (name) {
          case 'len':
            return length(a);
          case 'abs': {
            const n = asNum(a);
            if (n === null) throw new DebugError('abs() só aceita números.');
            return a instanceof PyFloat ? new PyFloat(Math.abs(n)) : Math.abs(n);
          }
          case 'str':
            return str(a).slice(0, LIMITS.string);
          case 'list':
            return new PyList(items(a));
          case 'tuple':
            return new PyTuple(items(a));
          case 'set': {
            const s = new PySet();
            for (const v of items(a)) s.map.set(keyFor(v), v);
            return s;
          }
          case 'sorted': {
            const xs = items(a);
            spend(xs.length * 4);
            return new PyList([...xs].sort(compare));
          }
          default: {
            const xs = args.length === 1 ? items(a) : args;
            if (name === 'sum') return xs.reduce<Value>((acc, v) => binop('+', acc, v, x), 0);
            if (!xs.length) throw new DebugError(`${name}() de uma coleção vazia.`);
            return xs.reduce((b, v) => ((name === 'min' ? compare(v, b) < 0 : compare(v, b) > 0) ? v : b));
          }
        }
      }
    }
  };
  try {
    return ev(e);
  } catch (err) {
    if (err instanceof DebugError) throw err;
    if (err instanceof ScriptError || err instanceof ValueError) throw new DebugError(err.message);
    throw err;
  }
}

function keyFor(v: Value): string {
  try {
    return keyOf(v);
  } catch (e) {
    throw new DebugError(e instanceof Error ? e.message : 'Chave inválida.');
  }
}

import type { ValueNode } from './runtime';

export const VIEW_LIMITS = { depth: 3, items: 50, text: 120, nodes: 400 } as const;

export function describeValue(v: Value, limits = VIEW_LIMITS): ValueNode {
  let nodes = limits.nodes;
  const walk = (x: Value, depth: number, parents: Value[]): ValueNode => {
    nodes--;
    const type = typeName(x);
    const text = repr(x, { n: limits.text });
    const node: ValueNode = {
      type,
      text: text.length > limits.text ? text.slice(0, limits.text) + '…' : text,
    };
    let entries: [string, Value][] | null = null;
    if (x instanceof PyList || x instanceof PyTuple) entries = x.items.map((y, i) => [String(i), y]);
    else if (x instanceof PyDict) entries = [...x.map.values()].map(([k, y]) => [repr(k, { n: 40 }), y]);
    else if (x instanceof PySet) entries = [...x.map.values()].map((y, i) => [String(i), y]);
    else if (typeof x === 'string' && x.length > limits.text) node.size = x.length;
    if (!entries) return node;
    node.size = entries.length;
    if (parents.includes(x)) return { ...node, cycle: true };
    if (depth >= limits.depth || nodes <= 0) return { ...node, truncated: entries.length > 0 };
    const shown = entries.slice(0, limits.items);
    node.children = shown.map(([k, y]) => [k, walk(y, depth + 1, [...parents, x])]);
    if (entries.length > shown.length) node.truncated = true;
    return node;
  };
  return walk(v, 0, []);
}
