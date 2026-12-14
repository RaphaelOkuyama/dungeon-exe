import type { Stmt } from './types';

/** Limites contra consumo desproporcional (documentados em docs/ARCHITECTURE.md). */
export const LIMITS = {
  collection: 1000,
  string: 2000,
  callDepth: 40,
  recursionDepth: 128,
  variables: 200,
  maxInt: Number.MAX_SAFE_INTEGER,
  maxExponent: 1000,
};

export class PyFloat {
  constructor(public v: number) {}
}
export class PyList {
  constructor(public items: Value[]) {}
}
export class PyTuple {
  constructor(public items: readonly Value[]) {}
}
export class PyRange {
  constructor(
    public start: number,
    public stop: number,
    public step: number,
  ) {}
}
/** Dicionário e conjunto: Map com chave canônica (ordem de inserção, determinística). */
export class PyDict {
  map = new Map<string, [Value, Value]>();
}
export class PySet {
  map = new Map<string, Value>();
}
export class PyEnum {
  constructor(
    public type: string,
    public name: string,
  ) {}
}
export class PyFunc {
  constructor(
    public name: string,
    public params: string[],
    public body: Stmt[],
  ) {}
}

export type Value =
  null | boolean | number | string | PyFloat | PyList | PyTuple | PyRange | PyDict | PySet | PyEnum | PyFunc;

export class ValueError extends Error {}
const bad = (m: string) => new ValueError(m);

export function typeName(v: Value): string {
  if (v === null) return 'None';
  switch (typeof v) {
    case 'boolean':
      return 'bool';
    case 'number':
      return 'int';
    case 'string':
      return 'str';
  }
  if (v instanceof PyFloat) return 'float';
  if (v instanceof PyList) return 'list';
  if (v instanceof PyTuple) return 'tuple';
  if (v instanceof PyDict) return 'dict';
  if (v instanceof PySet) return 'set';
  if (v instanceof PyRange) return 'range';
  if (v instanceof PyEnum) return v.type;
  return 'função';
}

export function truthy(v: Value): boolean {
  if (v === null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') return v.length > 0;
  if (v instanceof PyFloat) return v.v !== 0;
  if (v instanceof PyList || v instanceof PyTuple) return v.items.length > 0;
  if (v instanceof PyDict || v instanceof PySet) return v.map.size > 0;
  if (v instanceof PyRange) return rangeLen(v) > 0;
  return true;
}

export function rangeLen(r: PyRange): number {
  const n = r.step > 0 ? Math.ceil((r.stop - r.start) / r.step) : Math.ceil((r.start - r.stop) / -r.step);
  return Math.max(0, n);
}

/** Número Python (bool/int/float) como número JS, ou null. */
export function asNum(v: Value): number | null {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof PyFloat) return v.v;
  return null;
}

function floatRepr(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e16) return n.toFixed(1);
  return String(n);
}

function quote(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  const body = s.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll('\t', '\\t');
  return q + (q === "'" ? body.replaceAll("'", "\\'") : body) + q;
}

const MAX_VALUE_DEPTH = 128;

export function repr(v: Value, budget = { n: 200 }, parents: Value[] = []): string {
  if (budget.n <= 0) return '…';
  const nested = v instanceof PyList || v instanceof PyTuple || v instanceof PyDict || v instanceof PySet;
  if (nested) {
    if (parents.length >= MAX_VALUE_DEPTH) return '…';
    if (parents.includes(v)) return v instanceof PyList ? '[...]' : v instanceof PyTuple ? '(...)' : '{...}';
    parents.push(v);
  }
  let out: string;
  if (v === null) out = 'None';
  else if (typeof v === 'boolean') out = v ? 'True' : 'False';
  else if (typeof v === 'number') out = String(v);
  else if (typeof v === 'string') out = quote(v);
  else if (v instanceof PyFloat) out = floatRepr(v.v);
  else if (v instanceof PyList) out = '[' + v.items.map((x) => repr(x, budget, parents)).join(', ') + ']';
  else if (v instanceof PyTuple)
    out =
      '(' + v.items.map((x) => repr(x, budget, parents)).join(', ') + (v.items.length === 1 ? ',' : '') + ')';
  else if (v instanceof PyDict)
    out =
      '{' +
      [...v.map.values()]
        .map(([k, x]) => repr(k, budget, parents) + ': ' + repr(x, budget, parents))
        .join(', ') +
      '}';
  else if (v instanceof PySet)
    out = v.map.size
      ? '{' + [...v.map.values()].map((x) => repr(x, budget, parents)).join(', ') + '}'
      : 'set()';
  else if (v instanceof PyRange)
    out = v.step === 1 ? `range(${v.start}, ${v.stop})` : `range(${v.start}, ${v.stop}, ${v.step})`;
  else if (v instanceof PyEnum) out = `${v.type}.${v.name}`;
  else out = `<função ${v.name}>`;
  if (nested) parents.pop();
  budget.n -= out.length;
  return out;
}

export const str = (v: Value) => (typeof v === 'string' ? v : repr(v));

/** Chave canônica para dict/set; null = não hasheável (list, dict, set). 1, 1.0 e True são a mesma chave, como em Python. */
export function hashKey(v: Value, depth = 0): string | null {
  if (v === null) return 'N';
  if (typeof v === 'boolean') return 'n:' + (v ? 1 : 0);
  if (typeof v === 'number') return 'n:' + v;
  if (typeof v === 'string') return 's' + JSON.stringify(v);
  if (v instanceof PyFloat) return 'n:' + v.v;
  if (v instanceof PyEnum) return `e:${v.type}.${v.name}`;
  if (v instanceof PyTuple) {
    if (depth >= MAX_VALUE_DEPTH) throw bad('Tupla aninhada demais para usar como chave.');
    const parts: string[] = [];
    for (const x of v.items) {
      const k = hashKey(x, depth + 1);
      if (k === null) return null;
      parts.push(k);
    }
    return 't(' + parts.join(',') + ')';
  }
  return null;
}

export function keyOf(v: Value): string {
  const k = hashKey(v);
  if (k === null)
    throw bad(
      `O tipo ${typeName(v)} não pode ser chave de dicionário nem item de conjunto (não é imutável).`,
    );
  return k;
}

const seqEq = (a: readonly Value[], b: readonly Value[], depth: number) =>
  a.length === b.length && a.every((x, i) => eq(x, b[i]!, depth + 1));

export function eq(a: Value, b: Value, depth = 0): boolean {
  const x = asNum(a),
    y = asNum(b);
  if (x !== null && y !== null) return x === y;
  if (a === null || b === null) return a === b;
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  if (a === b) return true;
  if (depth >= MAX_VALUE_DEPTH) throw bad('Comparação excedeu a profundidade máxima.');
  if (a instanceof PyList && b instanceof PyList) return seqEq(a.items, b.items, depth);
  if (a instanceof PyTuple && b instanceof PyTuple) return seqEq(a.items, b.items, depth);
  if (a instanceof PyDict && b instanceof PyDict) {
    if (a.map.size !== b.map.size) return false;
    for (const [k, [, va]] of a.map) {
      const e = b.map.get(k);
      if (!e || !eq(va, e[1], depth + 1)) return false;
    }
    return true;
  }
  if (a instanceof PySet && b instanceof PySet) {
    if (a.map.size !== b.map.size) return false;
    for (const k of a.map.keys()) if (!b.map.has(k)) return false;
    return true;
  }
  if (a instanceof PyEnum && b instanceof PyEnum) return a.type === b.type && a.name === b.name;
  return a === b;
}

/** Ordenação como em Python: números entre si, textos entre si, listas/tuplas lexicograficamente. */
export function compare(a: Value, b: Value, depth = 0): number {
  const x = asNum(a),
    y = asNum(b);
  if (x !== null && y !== null) return x < y ? -1 : x > y ? 1 : 0;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  if ((a instanceof PyList && b instanceof PyList) || (a instanceof PyTuple && b instanceof PyTuple)) {
    if (a === b) return 0;
    if (depth >= MAX_VALUE_DEPTH) throw bad('Comparação excedeu a profundidade máxima.');
    const n = Math.min(a.items.length, b.items.length);
    for (let i = 0; i < n; i++) {
      const c = compare(a.items[i]!, b.items[i]!, depth + 1);
      if (c) return c;
    }
    return a.items.length - b.items.length;
  }
  throw bad(`Não é possível comparar ${typeName(a)} com ${typeName(b)} usando < ou >.`);
}

export function contains(container: Value, item: Value): boolean {
  if (typeof container === 'string') {
    if (typeof item !== 'string')
      throw bad(`Em um texto só é possível procurar outro texto, não ${typeName(item)}.`);
    return container.includes(item);
  }
  if (container instanceof PyList || container instanceof PyTuple)
    return container.items.some((x) => eq(x, item));
  if (container instanceof PyDict) return container.map.has(keyOf(item));
  if (container instanceof PySet) return container.map.has(keyOf(item));
  if (container instanceof PyRange) {
    const n = asNum(item);
    if (n === null || !Number.isInteger(n)) return false;
    const { start, stop, step } = container;
    return (step > 0 ? n >= start && n < stop : n <= start && n > stop) && (n - start) % step === 0;
  }
  throw bad(`O operador 'in' não funciona com ${typeName(container)}.`);
}

/** Iteração sem materializar: range é preguiçoso; dict/set iteram sobre cópia das chaves. */
export function* iterate(v: Value): Generator<Value> {
  if (v instanceof PyList) {
    for (let i = 0; i < v.items.length; i++) yield v.items[i]!;
  } else if (v instanceof PyTuple) yield* v.items;
  else if (typeof v === 'string') yield* v;
  else if (v instanceof PyDict) yield* [...v.map.values()].map(([k]) => k);
  else if (v instanceof PySet) yield* [...v.map.values()];
  else if (v instanceof PyRange) {
    const n = rangeLen(v);
    for (let i = 0; i < n; i++) yield v.start + i * v.step;
  } else throw bad(`${typeName(v)} não pode ser percorrido com for (não é uma coleção).`);
}

export function length(v: Value): number {
  if (typeof v === 'string') return v.length;
  if (v instanceof PyList || v instanceof PyTuple) return v.items.length;
  if (v instanceof PyDict || v instanceof PySet) return v.map.size;
  if (v instanceof PyRange) return rangeLen(v);
  throw bad(`len() não funciona com ${typeName(v)}.`);
}
