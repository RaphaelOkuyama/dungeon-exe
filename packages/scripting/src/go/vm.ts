import { BOUNDARY_LIMITS, type BoundaryValue } from '../boundaryValue';
import {
  HostError,
  type ExecutionMeter,
  type FrameView,
  type Probe,
  type RuntimeExecution,
  type RuntimeHost,
  type RuntimeStep,
  type ValueNode,
} from '../runtime';
import { ScriptError } from '../types';
import type { Block, CaseClause, Expr, FuncDecl, Pos, Stmt } from './ast';
import { NATIVE_TYPES, type CallInfo, type Const, type FuncInfo, type Model, type Var } from './checker';
import { floatV, formatFloat, pad, quote } from './format';
import { fromBytes, runes, utf8Bytes, utf8Encode } from './lexer';
import {
  basicName,
  comparable,
  ERROR,
  isFloat,
  isInteger,
  isInterface,
  isString,
  mapOf,
  ptr as ptrType,
  slice as sliceType,
  T,
  typeString,
  under,
  wrapInt,
  type FuncType,
  type MethodInfo,
  type NamedType,
  type Type,
} from './types';

export const GO_LIMITS = {
  frames: 48,
  goroutines: 64,
  heap: 48_000,
  collection: 1_000,
  text: 2_000,
  /** Comandos entre trocas de goroutine (preempção determinística). */
  slice: 200,
} as const;

export type GoHost = RuntimeHost<BoundaryValue | undefined> & { feature?(name: string): boolean };
type Step = RuntimeStep<BoundaryValue | undefined>;
const BLOCK = Object.freeze({ block: true });
const PREEMPT = Object.freeze({ preempt: true });
type Signal = Step | typeof BLOCK | typeof PREEMPT;
type Work<T> = Generator<Signal, T, void>;

export type V = null | boolean | bigint | number | string | Obj;
type Cell = { v: V };
type Env = Map<Var, Cell>;
type Obj =
  | { k: 'struct'; t: Type; f: V[] }
  | { k: 'array'; t: Type; a: V[] }
  | { k: 'slice'; a: V[]; off: number; len: number; cap: number }
  | { k: 'map'; m: Map<string, [V, V]> }
  | { k: 'ptr'; base: Record<string | number, V>; key: string | number }
  | {
      k: 'func';
      fn: FuncDecl | Extract<Expr, { tag: 'funclit' }>;
      env: Env;
      recv?: V;
      method?: MethodInfo;
      owner?: NamedType;
    }
  | { k: 'native'; name: string; recv?: V }
  | { k: 'host'; name: string; call: Extract<CallInfo, { k: 'host' }> }
  | { k: 'iface'; t: Type; v: V }
  | Chan;
interface Chan {
  k: 'chan';
  buf: V[];
  cap: number;
  closed: boolean;
  sendq: { v: V; taken: boolean }[];
  waiting: number;
}
const obj = (v: V): v is Obj => v !== null && typeof v === 'object';

class GoPanic {
  constructor(
    readonly value: V,
    readonly runtime = false,
    /** Texto já formatado (Error()/String() do jogador) para a mensagem final. */
    readonly message?: string,
  ) {}
}
type Flow =
  undefined | { t: 'break' | 'continue'; label: string | null } | { t: 'return' } | { t: 'fallthrough' };

interface Frame {
  name: string;
  env: Env;
  results: Cell[];
  defers: (() => Work<void>)[];
  pos: Pos;
  callLine: number;
  code: object;
  /** Pânico ativo enquanto os defers deste frame rodam. */
  panic?: { p: GoPanic; recovered: boolean };
  /** Frame que adiou esta chamada (recover só funciona aqui). */
  deferredBy?: Frame;
}
interface Goroutine {
  id: number;
  frames: Frame[];
  gen: Work<void>;
  done: boolean;
}

export interface GoExecution extends RuntimeExecution<BoundaryValue | undefined> {
  readonly stats: { userCalls: number; goroutines: number };
  result(name: string): BoundaryValue | undefined;
  frameValues(index: number): [string, ValueNode][] | undefined;
  storedPositions(): Set<string>;
  observe(node: Expr, budget: number): V;
}

const typeIds = new WeakMap<Type, number>();
let nextTypeId = 0;
const typeId = (t: Type) => {
  let id = typeIds.get(t);
  if (id === undefined) typeIds.set(t, (id = ++nextTypeId));
  return id;
};

export function zero(t: Type): V {
  const u = under(t);
  switch (u.k) {
    case 'basic':
      if (isInteger(u)) return 0n;
      if (isFloat(u)) return 0;
      if (u.name === 'string') return '';
      if (u.name === 'bool') return false;
      return null;
    case 'struct':
      return { k: 'struct', t, f: u.fields.map((f) => zero(f.type)) };
    case 'array':
      return { k: 'array', t, a: Array.from({ length: u.len }, () => zero(u.elem)) };
  }
  return null;
}
/** Cópia de valor: structs e arrays são copiados; o resto é referência. */
export function copy(v: V): V {
  if (!obj(v)) return v;
  if (v.k === 'struct') return { k: 'struct', t: v.t, f: v.f.map(copy) };
  if (v.k === 'array') return { k: 'array', t: v.t, a: v.a.map(copy) };
  return v;
}

export function inspectGo(v: V, t: Type | null): ValueNode {
  const type = t ? typeString(t).replace(/main\./g, '') : 'valor';
  if (obj(v) && v.k === 'slice') return { type, text: `${type} (${v.len})`, size: v.len };
  if (obj(v) && v.k === 'map') return { type, text: `${type} (${v.m.size})`, size: v.m.size };
  return { type, text: quickText(v, t).slice(0, 120) };
}
function quickText(v: V, t: Type | null): string {
  if (v === null) return 'nil';
  if (typeof v === 'string') return quote(v);
  if (typeof v === 'number') return floatV(v, t && basicName(t) === 'float32' ? 32 : 64);
  if (typeof v === 'bigint') {
    const nt = t && under(t);
    if (t?.k === 'named' && t.enumOf) return t.enumOf[Number(v)] ?? String(v);
    void nt;
    return String(v);
  }
  if (typeof v === 'boolean') return String(v);
  switch (v.k) {
    case 'struct':
      return `{${v.f.map((x, i) => quickText(x, (under(v.t) as { fields: { type: Type }[] }).fields[i]!.type)).join(' ')}}`;
    case 'array':
      return `[${v.a.map((x) => quickText(x, (under(v.t) as { elem: Type }).elem)).join(' ')}]`;
    case 'iface':
      return quickText(v.v, v.t);
    case 'ptr':
      return (
        '&' + quickText(v.base[v.key]!, t && under(t).k === 'ptr' ? (under(t) as { elem: Type }).elem : null)
      );
    case 'chan':
      return `chan (${v.buf.length}/${v.cap})`;
  }
  return typeString(t ?? T.any);
}

export function executeGo(model: Model, host: GoHost, initialMeter?: ExecutionMeter): GoExecution {
  const globals: Env = new Map();
  const stats = { userCalls: 0, goroutines: 0 };
  let probe: Probe | null = null,
    meter = initialMeter,
    pos: Pos = { line: 1, column: 1, start: 0, end: 0 },
    errors: FrameView[] | undefined;
  let workUnits = 0,
    sliceUnits = 0,
    cancelled = false,
    pendingText = '',
    progress = 0,
    allocation = 0;
  const goroutines: Goroutine[] = [];
  let cur: Goroutine = { id: 0, frames: [], gen: null!, done: false };
  let mainG: Goroutine;
  const frame = () => cur.frames.at(-1)!;
  const tOf = (e: Expr) => model.types.get(e)!;

  // ---------- custo ----------
  function* work(units = 1): Work<void> {
    workUnits += units;
    sliceUnits += units;
    const ticks = Math.floor(workUnits / 4);
    if (ticks) {
      workUnits %= 4;
      // Mesma unidade do Java: uma instrução por passo entregue ao agendador.
      if (meter) {
        meter.instructions++;
        meter.computeTicks += ticks;
      }
      yield { line: pos.line, column: pos.column, ticks };
    }
    if (sliceUnits >= GO_LIMITS.slice && goroutines.length > 1) {
      sliceUnits = 0;
      yield PREEMPT;
    }
  }
  function* flush(): Work<void> {
    if (!workUnits) return;
    workUnits = 0;
    if (meter) meter.computeTicks++;
    yield { line: pos.line, column: pos.column, ticks: 1 };
  }
  function allocate(size: number) {
    allocation += size;
    if (allocation <= GO_LIMITS.heap) return;
    // recontagem do que é alcançável
    const seen = new Set<object>();
    let units = 0;
    const pending: V[] = [];
    const cells = (env: Env) => {
      for (const c of env.values()) pending.push(c.v);
    };
    cells(globals);
    for (const g of goroutines)
      for (const f of g.frames) {
        cells(f.env);
        for (const r of f.results) pending.push(r.v);
      }
    while (pending.length) {
      const v = pending.pop()!;
      if (!obj(v) || seen.has(v)) {
        if (typeof v === 'string') units += Math.ceil(v.length / 16);
        continue;
      }
      seen.add(v);
      units++;
      switch (v.k) {
        case 'struct':
          pending.push(...v.f);
          break;
        case 'array':
          pending.push(...v.a);
          break;
        case 'slice':
          if (!seen.has(v.a)) {
            seen.add(v.a);
            units += v.a.length;
            pending.push(...v.a);
          }
          break;
        case 'map':
          units += v.m.size * 2;
          for (const [k, x] of v.m.values()) pending.push(k, x);
          break;
        case 'iface':
          pending.push(v.v);
          break;
        case 'func':
          cells(v.env);
          pending.push(v.recv ?? null);
          break;
        case 'chan':
          units += v.buf.length;
          pending.push(...v.buf, ...v.sendq.map((s) => s.v));
          break;
        case 'ptr':
          pending.push(v.base[v.key] ?? null);
          break;
      }
      if (units + size > GO_LIMITS.heap / 2) throw new HostError('Orçamento de memória Go excedido.');
    }
    allocation = units + size;
  }

  // ---------- pânicos ----------
  function runtimeError(text: string): never {
    throw new GoPanic(text, true);
  }
  const box = (t: Type, v: V): V => ({ k: 'iface', t, v: copy(v) });
  const text = (s: string) => {
    if (s.length > GO_LIMITS.text) throw new HostError('Texto Go excede o limite.');
    return s;
  };

  // ---------- strings ----------
  const ascii = (s: string) => {
    for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 0x7f) return false;
    return true;
  };
  let lastText = '',
    lastBytes: number[] = [];
  const bytesOf = (s: string) => {
    if (s !== lastText) {
      lastText = s;
      lastBytes = utf8Bytes(s);
    }
    return lastBytes;
  };
  const byteLen = (s: string) => (ascii(s) ? s.length : bytesOf(s).length);
  function compareStrings(a: string, b: string): number {
    if (a === b) return 0;
    if (ascii(a) && ascii(b)) return a < b ? -1 : 1;
    const x = utf8Bytes(a),
      y = utf8Bytes(b);
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
    return x.length - y.length;
  }

  // ---------- igualdade e chaves ----------
  const ids = new WeakMap<object, number>();
  let nextId = 0;
  const idOf = (o: object) => {
    let id = ids.get(o);
    if (id === undefined) ids.set(o, (id = ++nextId));
    return id;
  };
  function equal(a: V, b: V, t: Type): boolean {
    if (a === b) return true;
    if (a === null || b === null) {
      if (obj(a) && a.k === 'iface') return false;
      if (obj(b) && b.k === 'iface') return false;
      return false;
    }
    if (typeof a !== 'object' || typeof b !== 'object') return a === b;
    if (a.k === 'iface' && b.k === 'iface') {
      if (a.t !== b.t) return false;
      if (!comparable(a.t)) runtimeError(`runtime error: comparing uncomparable type ${typeString(a.t)}`);
      return equal(a.v, b.v, a.t);
    }
    if (a.k === 'struct' && b.k === 'struct') {
      const fields = (under(a.t) as { fields: { type: Type }[] }).fields;
      return a.f.every((x, i) => equal(x, b.f[i]!, fields[i]!.type));
    }
    if (a.k === 'array' && b.k === 'array') {
      const elem = (under(a.t) as { elem: Type }).elem;
      return a.a.every((x, i) => equal(x, b.a[i]!, elem));
    }
    if (a.k === 'ptr' && b.k === 'ptr') return a.base === b.base && a.key === b.key;
    void t;
    return false;
  }
  function keyOf(v: V, t: Type): string {
    if (v === null) return 'nil';
    switch (typeof v) {
      case 'bigint':
        return 'i' + v;
      case 'number':
        return 'f' + (Number.isNaN(v) ? `NaN${++nextId}` : String(v));
      case 'string':
        return 's' + v;
      case 'boolean':
        return v ? 'T' : 'F';
    }
    switch (v.k) {
      case 'iface':
        if (!comparable(v.t)) runtimeError(`runtime error: hash of unhashable type ${typeString(v.t)}`);
        return `I${typeId(v.t)}:${keyOf(v.v, v.t)}`;
      case 'struct': {
        const fields = (under(v.t) as { fields: { type: Type }[] }).fields;
        return `{${v.f.map((x, i) => keyOf(x, fields[i]!.type)).join(',')}}`;
      }
      case 'array':
        return `[${v.a.map((x) => keyOf(x, (under(v.t) as { elem: Type }).elem)).join(',')}]`;
      case 'ptr':
        return `p${idOf(v.base)}:${String(v.key)}`;
      case 'chan':
        return `c${idOf(v)}`;
    }
    void t;
    return runtimeError(`runtime error: hash of unhashable type ${typeString(t)}`);
  }

  // ---------- armazenamento ----------
  /** Grava preservando a identidade de structs/arrays já presentes (ponteiros internos continuam válidos). */
  function store(container: Record<string | number, V>, key: string | number, v: V) {
    const old = container[key] ?? null;
    if (obj(old) && obj(v) && old !== v) {
      if (old.k === 'struct' && v.k === 'struct' && old.t === v.t) {
        for (let i = 0; i < v.f.length; i++) store(old.f as unknown as Record<number, V>, i, v.f[i]!);
        return;
      }
      if (old.k === 'array' && v.k === 'array' && old.a.length === v.a.length) {
        for (let i = 0; i < v.a.length; i++) store(old.a as unknown as Record<number, V>, i, v.a[i]!);
        return;
      }
    }
    container[key] = copy(v);
  }
  const cellOf = (v: Var): Cell => {
    if (v.global) return globals.get(v)!;
    const c = frame().env.get(v);
    if (!c)
      throw new ScriptError({
        kind: 'internal',
        message: `Variável ${v.name} fora do frame Go.`,
        line: pos.line,
        column: pos.column,
      });
    return c;
  };
  const newCell = (v: V): Cell => ({ v: copy(v) });

  // ---------- slices ----------
  function reserve(cap: number) {
    if (cap > GO_LIMITS.collection)
      throw new HostError(`Slice Go acima de ${GO_LIMITS.collection} elementos.`);
    allocate(cap + 1);
  }
  function makeSlice(items: V[], len = items.length): Obj {
    reserve(items.length);
    return { k: 'slice', a: items, off: 0, len, cap: items.length };
  }
  const items = (v: V): V[] => {
    if (v === null) return [];
    if (obj(v) && v.k === 'slice') return v.a.slice(v.off, v.off + v.len);
    if (obj(v) && v.k === 'array') return v.a;
    return [];
  };
  function append(s: V, add: V[], elem: Type): V {
    const sl = s as Extract<Obj, { k: 'slice' }> | null;
    const len = sl?.len ?? 0,
      cap = sl?.cap ?? 0;
    const need = len + add.length;
    if (!add.length) return s;
    if (need <= cap && sl) {
      for (let i = 0; i < add.length; i++)
        store(sl.a as unknown as Record<number, V>, sl.off + len + i, add[i]!);
      return { k: 'slice', a: sl.a, off: sl.off, len: need, cap };
    }
    // crescimento do Go: dobra até 256, depois ~1.25x
    let next = cap;
    if (need > cap * 2) next = need;
    else if (cap < 256) next = Math.max(cap * 2, need);
    else while (next < need) next += Math.floor((next + 768) / 4);
    if (next > GO_LIMITS.collection) next = Math.max(need, GO_LIMITS.collection);
    reserve(next);
    const arr: V[] = new Array(next);
    for (let i = 0; i < len; i++) arr[i] = sl!.a[sl!.off + i]!;
    for (let i = 0; i < add.length; i++) arr[len + i] = copy(add[i]!);
    for (let i = need; i < next; i++) arr[i] = zero(elem);
    return { k: 'slice', a: arr, off: 0, len: need, cap: next };
  }
  function bounds(i: bigint | number, len: number): number {
    const n = Number(i);
    if (n < 0 || n >= len) runtimeError(`runtime error: index out of range [${i}] with length ${len}`);
    return n;
  }

  // ---------- canais ----------
  function newChan(cap: number): Chan {
    if (cap < 0) runtimeError('makechan: size out of range');
    if (cap > GO_LIMITS.collection) throw new HostError('Buffer de canal grande demais.');
    allocate(cap + 1);
    return { k: 'chan', buf: [], cap, closed: false, sendq: [], waiting: 0 };
  }
  /** Envio bloqueante. */
  function* send(c: Chan | null, v: V): Work<void> {
    if (!c) {
      for (;;) yield BLOCK; // envio em nil bloqueia para sempre
    }
    if (c.closed) runtimeError('send on closed channel');
    if (c.buf.length < c.cap) {
      c.buf.push(copy(v));
      progress++;
      return;
    }
    const entry = { v: copy(v), taken: false };
    c.sendq.push(entry);
    progress++;
    while (!entry.taken) {
      if (c.closed) {
        c.sendq.splice(c.sendq.indexOf(entry), 1);
        runtimeError('send on closed channel');
      }
      yield BLOCK;
    }
  }
  /** Tenta receber sem bloquear; null = não pronto. */
  function tryRecv(c: Chan, elem: Type): [V, boolean] | null {
    if (c.buf.length) {
      const v = c.buf.shift()!;
      const next = c.sendq.shift();
      if (next) {
        c.buf.push(next.v);
        next.taken = true;
      }
      progress++;
      return [v, true];
    }
    const sender = c.sendq.shift();
    if (sender) {
      sender.taken = true;
      progress++;
      return [sender.v, true];
    }
    if (c.closed) return [zero(elem), false];
    return null;
  }
  function* recv(c: Chan | null, elem: Type): Work<[V, boolean]> {
    if (!c) for (;;) yield BLOCK;
    let got = tryRecv(c, elem);
    if (got) return got;
    c.waiting++;
    progress++;
    try {
      while (!(got = tryRecv(c, elem))) yield BLOCK;
    } finally {
      c.waiting--;
    }
    return got;
  }
  const canSend = (c: Chan | null) => !!c && (c.closed || c.buf.length < c.cap || c.waiting > 0);

  // ---------- valores e expressões ----------
  function constValue(c: Const): V {
    return c.value;
  }
  function* value(e: Expr): Work<V> {
    // go-ast-1: uma unidade por nó de expressão, como os modelos *-ast das outras linguagens com chaves.
    yield* work();
    const c = model.consts.get(e);
    let v: V;
    if (c) v = constValue(c);
    else v = yield* raw(e);
    const w = model.want.get(e);
    if (w && w.k !== 'tuple') return box(w, v);
    return v;
  }
  /** Valores de uma lista de expressões para n destinos (multivalor e comma-ok). */
  function* values(exprs: Expr[], n: number): Work<V[]> {
    if (exprs.length === 1 && n > 1) return yield* multi(exprs[0]!);
    const out: V[] = [];
    for (const e of exprs) out.push(yield* value(e));
    return out;
  }
  function* multi(e: Expr): Work<V[]> {
    const x = e.tag === 'paren' ? e.x : e;
    if (x.tag === 'call') return yield* callExpr(x);
    if (x.tag === 'index') {
      const m = (yield* value(x.x)) as Extract<Obj, { k: 'map' }> | null;
      const mt = under(tOf(x.x)) as { key: Type; value: Type };
      const k = yield* value(x.index);
      yield* work();
      const hit = m?.m.get(keyOf(k, mt.key));
      return hit ? [hit[1], true] : [zero(mt.value), false];
    }
    if (x.tag === 'assert') {
      const target = model.typeOf.get(x.type!)!;
      const v = (yield* value(x.x)) as Extract<Obj, { k: 'iface' }> | null;
      const ok = matches(v, target);
      return ok ? [isInterface(target) ? v : copy(v!.v), true] : [zero(target), false];
    }
    if (x.tag === 'unary' && x.op === '<-') {
      const c = (yield* value(x.x)) as Chan | null;
      return yield* recv(c, (under(tOf(x.x)) as { elem: Type }).elem);
    }
    return [yield* value(e)];
  }
  function matches(v: Extract<Obj, { k: 'iface' }> | null, target: Type): boolean {
    if (!v) return false;
    if (isInterface(target)) return implementsDyn(v.t, target);
    return v.t === target;
  }
  function implementsDyn(t: Type, target: Type): boolean {
    for (const [name, sig] of (under(target) as { methods: Map<string, FuncType> }).methods) {
      const m = findMethod(t, name);
      if (!m || m.m.sig !== sig) return false;
    }
    return true;
  }
  const methodCache = new Map<string, ReturnType<typeof findMethodRaw>>();
  function findMethod(t: Type, name: string) {
    const key = `${typeId(t)}.${name}`;
    if (!methodCache.has(key)) methodCache.set(key, findMethodRaw(t, name));
    return methodCache.get(key)!;
  }
  /** Método no conjunto do tipo dinâmico, com caminho por campos embutidos. */
  function findMethodRaw(t: Type, name: string): { m: MethodInfo; owner: NamedType; path: number[] } | null {
    const isPtr = t.k === 'ptr';
    let level: { type: Type; path: number[]; addr: boolean }[] = [{ type: t, path: [], addr: isPtr }];
    for (let depth = 0; depth < 8 && level.length; depth++) {
      const next: typeof level = [];
      for (const { type, path, addr } of level) {
        const pointer = type.k === 'ptr';
        const base = pointer ? type.elem : type;
        if (base.k === 'named') {
          const m = base.methods.get(name);
          if (m && (!m.pointer || addr || pointer)) return { m, owner: base, path };
        }
        const u = under(base);
        if (u.k === 'struct')
          u.fields.forEach(
            (f, i) => f.embedded && next.push({ type: f.type, path: [...path, i], addr: addr || pointer }),
          );
      }
      level = next;
    }
    return null;
  }

  function deref(p: V): V {
    if (p === null) runtimeError('runtime error: invalid memory address or nil pointer dereference');
    const q = p as Extract<Obj, { k: 'ptr' }>;
    return q.base[q.key]!;
  }
  /** Segue o caminho de campos a partir de um struct (ou ponteiro). */
  function walk(
    base: V,
    path: number[],
    derefs: boolean[],
    derefBase: boolean,
  ): { obj: Extract<Obj, { k: 'struct' }>; index: number } {
    let cur2 = derefBase ? deref(base) : base;
    for (let i = 0; i < path.length; i++) {
      if (derefs[i]) cur2 = deref(cur2);
      const s = cur2 as Extract<Obj, { k: 'struct' }>;
      if (i === path.length - 1) return { obj: s, index: path[i]! };
      cur2 = s.f[path[i]!]!;
    }
    throw new ScriptError({
      kind: 'internal',
      message: 'Caminho de campo vazio.',
      line: pos.line,
      column: pos.column,
    });
  }

  function* raw(e: Expr): Work<V> {
    switch (e.tag) {
      case 'paren':
        return yield* value(e.x);
      case 'ident': {
        const ref = model.refs.get(e)!;
        switch (ref.k) {
          case 'var':
            return cellOf(ref.v).v;
          case 'const':
            return constValue(ref.c);
          case 'func':
            return { k: 'func', fn: ref.decl, env: new Map() };
          case 'nil':
            return null;
        }
        throw new ScriptError({
          kind: 'internal',
          message: `Nome ${e.name} sem valor.`,
          line: e.line,
          column: e.column,
        });
      }
      case 'lit':
        return constValue(model.consts.get(e)!);
      case 'funclit': {
        const env: Env = new Map();
        for (const v of model.captures.get(e) ?? []) env.set(v, cellOf(v));
        allocate(1);
        return { k: 'func', fn: e, env };
      }
      case 'composite':
        return yield* composite(e);
      case 'selector': {
        const sel = model.sels.get(e)!;
        switch (sel.k) {
          case 'const':
            return constValue(sel.c);
          case 'native':
            return { k: 'native', name: `${sel.pkg}.${sel.name}` };
          case 'field': {
            const base = yield* value(e.x);
            const at = walk(base, sel.path.index, sel.path.deref, sel.derefBase);
            return at.obj.f[at.index]!;
          }
          case 'iface': {
            const v = (yield* value(e.x)) as Extract<Obj, { k: 'iface' }> | null;
            if (!v) runtimeError('runtime error: invalid memory address or nil pointer dereference');
            return bindDynamic(v!, sel.name);
          }
          case 'method': {
            const recv = yield* receiver(e, sel);
            return bound(sel.method, sel.recv, recv);
          }
        }
        break;
      }
      case 'index': {
        const x = yield* value(e.x);
        const t = under(tOf(e.x));
        const i = yield* value(e.index);
        yield* work();
        if (t.k === 'map') {
          const hit = (x as Extract<Obj, { k: 'map' }> | null)?.m.get(keyOf(i, t.key));
          return hit ? hit[1] : zero(t.value);
        }
        if (isString(tOf(e.x))) {
          const s = x as string;
          const bytes = ascii(s) ? null : bytesOf(s);
          const n = bounds(i as bigint, bytes ? bytes.length : s.length);
          return BigInt(bytes ? bytes[n]! : s.charCodeAt(n));
        }
        if (t.k === 'slice') {
          const s = x as Extract<Obj, { k: 'slice' }> | null;
          const n = bounds(i as bigint, s?.len ?? 0);
          return s!.a[s!.off + n]!;
        }
        const arr = (t.k === 'ptr' ? deref(x) : x) as Extract<Obj, { k: 'array' }>;
        return arr.a[bounds(i as bigint, arr.a.length)]!;
      }
      case 'slice':
        return yield* sliceExpr(e);
      case 'assert': {
        const target = model.typeOf.get(e.type!)!;
        const v = (yield* value(e.x)) as Extract<Obj, { k: 'iface' }> | null;
        yield* work();
        if (!matches(v, target)) {
          const from = typeString(tOf(e.x)).replace('interface {}', 'interface {}');
          if (!v) runtimeError(`interface conversion: interface is nil, not ${typeString(target)}`);
          if (isInterface(target))
            runtimeError(
              `interface conversion: ${typeString(v!.t)} is not ${typeString(target)}: missing method`,
            );
          runtimeError(`interface conversion: ${from} is ${typeString(v!.t)}, not ${typeString(target)}`);
        }
        return isInterface(target) ? v : v!.v;
      }
      case 'call': {
        const out = yield* callExpr(e);
        return out[0] ?? null;
      }
      case 'unary':
        return yield* unary(e);
      case 'binary':
        return yield* binary(e);
    }
    throw new ScriptError({
      kind: 'internal',
      message: 'Expressão Go sem execução.',
      line: e.line,
      column: e.column,
    });
  }

  function* receiver(
    e: Extract<Expr, { tag: 'selector' }>,
    sel: Extract<ReturnType<typeof model.sels.get>, { k: 'method' }>,
  ): Work<V> {
    const pointer = sel.method.pointer;
    if (!sel.path.index.length) {
      // método ponteiro sobre valor endereçável: &x
      if (sel.addr) return (yield* lvalue(e.x)).pointer();
      const base = yield* value(e.x);
      if (sel.deref) return copy(deref(base));
      return pointer ? base : copy(base);
    }
    const p = walk(yield* value(e.x), sel.path.index, sel.path.deref, sel.derefBase);
    if (sel.addr) return { k: 'ptr', base: p.obj.f as unknown as Record<number, V>, key: p.index };
    const field = p.obj.f[p.index]!;
    if (sel.deref) return copy(deref(field));
    return pointer ? field : copy(field);
  }
  const bound = (m: MethodInfo, owner: NamedType, recv: V): V =>
    m.native
      ? { k: 'native', name: m.native, recv }
      : { k: 'func', fn: m.decl as FuncDecl, env: new Map(), recv, method: m, owner };
  function bindDynamic(v: Extract<Obj, { k: 'iface' }>, name: string): V {
    const found = findMethod(v.t, name);
    if (!found) runtimeError(`método ${name} ausente em ${typeString(v.t)}`);
    let recv: V = v.v;
    let t: Type = v.t;
    for (const i of found!.path) {
      if (t.k === 'ptr') {
        recv = deref(recv);
        t = t.elem;
      }
      const st = under(t) as { fields: { type: Type }[] };
      recv = (recv as Extract<Obj, { k: 'struct' }>).f[i]!;
      t = st.fields[i]!.type;
    }
    if (!found!.m.pointer && t.k === 'ptr') recv = deref(recv);
    return bound(found!.m, found!.owner, found!.m.pointer ? recv : copy(recv));
  }

  function* composite(e: Extract<Expr, { tag: 'composite' }>): Work<V> {
    const lit = model.typeOf.get(e as unknown as never)!;
    const u = under(lit);
    yield* work();
    let out: V;
    if (u.k === 'struct') {
      const s = zero(lit) as Extract<Obj, { k: 'struct' }>;
      for (let i = 0; i < e.elts.length; i++) {
        const el = e.elts[i]!;
        const at = el.key ? Number((model.refs.get(el.key) as { c: Const }).c.value) : i;
        store(s.f as unknown as Record<number, V>, at, yield* value(el.value));
      }
      allocate(s.f.length);
      out = s;
    } else if (u.k === 'map') {
      const m: Extract<Obj, { k: 'map' }> = { k: 'map', m: new Map() };
      for (const el of e.elts) {
        const k = yield* value(el.key!);
        m.m.set(keyOf(k, u.key), [copy(k), copy(yield* value(el.value))]);
      }
      if (m.m.size > GO_LIMITS.collection) throw new HostError('Map Go acima do limite.');
      allocate(m.m.size * 2 + 1);
      out = m;
    } else {
      const elem = (u as { elem: Type }).elem;
      const vals = new Map<number, V>();
      let idx = 0,
        max = 0;
      for (const el of e.elts) {
        if (el.key) idx = Number(model.consts.get(el.key)!.value);
        vals.set(idx, copy(yield* value(el.value)));
        idx++;
        max = Math.max(max, idx);
      }
      const len = u.k === 'array' ? u.len : max;
      const arr = Array.from({ length: len }, (_, i) => (vals.has(i) ? vals.get(i)! : zero(elem)));
      out = u.k === 'array' ? { k: 'array', t: lit, a: arr } : makeSlice(arr);
      if (u.k === 'array') allocate(len);
    }
    const declared = tOf(e);
    if (declared && under(declared).k === 'ptr' && under(lit).k !== 'ptr')
      return { k: 'ptr', base: { v: out }, key: 'v' };
    return out;
  }

  function* sliceExpr(e: Extract<Expr, { tag: 'slice' }>): Work<V> {
    const xt = tOf(e.x);
    let base: V;
    if (under(xt).k === 'array') {
      const loc = yield* lvalue(e.x);
      base = loc.get();
    } else base = yield* value(e.x);
    const idx: (number | null)[] = [];
    for (const k of [e.lo, e.hi, e.max]) idx.push(k ? Number(yield* value(k)) : null);
    yield* work();
    if (isString(xt)) {
      const s = base as string;
      const bytes = bytesOf(s).slice();
      const lo = idx[0] ?? 0,
        hi = idx[1] ?? bytes.length;
      if (lo < 0 || hi > bytes.length || lo > hi)
        runtimeError(`runtime error: slice bounds out of range [${lo}:${hi}] with length ${bytes.length}`);
      return ascii(s) ? s.slice(lo, hi) : fromBytes(bytes.slice(lo, hi));
    }
    let arr: V[], off: number, len: number, cap: number;
    const u = under(xt);
    if (u.k === 'slice') {
      const sl = base as Extract<Obj, { k: 'slice' }> | null;
      arr = sl?.a ?? [];
      off = sl?.off ?? 0;
      len = sl?.len ?? 0;
      cap = sl?.cap ?? 0;
    } else {
      const a = (u.k === 'ptr' ? deref(base) : base) as Extract<Obj, { k: 'array' }>;
      arr = a.a;
      off = 0;
      len = cap = a.a.length;
    }
    const lo = idx[0] ?? 0,
      hi = idx[1] ?? len,
      max = idx[2] ?? cap;
    if (max > cap || max < 0)
      runtimeError(`runtime error: slice bounds out of range [::${max}] with capacity ${cap}`);
    if (hi > max || hi < 0)
      runtimeError(`runtime error: slice bounds out of range [:${hi}] with capacity ${max}`);
    if (lo > hi || lo < 0) runtimeError(`runtime error: slice bounds out of range [${lo}:${hi}]`);
    if (u.k === 'slice' && base === null && hi === 0 && lo === 0) return null;
    return { k: 'slice', a: arr, off: off + lo, len: hi - lo, cap: max - lo };
  }

  // ---------- localização (lado esquerdo e endereço) ----------
  interface Loc {
    get(): V;
    set(v: V): void;
    pointer(): V;
  }
  const at = (container: Record<string | number, V>, key: string | number): Loc => ({
    get: () => container[key]!,
    set: (v) => store(container, key, v),
    pointer: () => ({ k: 'ptr', base: container, key }),
  });
  function* lvalue(e: Expr): Work<Loc> {
    switch (e.tag) {
      case 'paren':
        return yield* lvalue(e.x);
      case 'ident': {
        if (e.name === '_') return { get: () => null, set: () => undefined, pointer: () => null };
        const ref = model.refs.get(e)!;
        return at(cellOf((ref as { v: Var }).v) as unknown as Record<string, V>, 'v');
      }
      case 'index': {
        const t = under(tOf(e.x));
        if (t.k === 'map') {
          const m = (yield* value(e.x)) as Extract<Obj, { k: 'map' }> | null;
          const k = yield* value(e.index);
          const key = keyOf(k, t.key);
          return {
            get: () => m?.m.get(key)?.[1] ?? zero(t.value),
            set: (v) => {
              if (!m) runtimeError('assignment to entry in nil map');
              if (!m!.m.has(key)) {
                if (m!.m.size >= GO_LIMITS.collection) throw new HostError('Map Go acima do limite.');
                allocate(2);
              }
              m!.m.set(key, [copy(k), copy(v)]);
            },
            pointer: () => runtimeError('map não endereçável'),
          };
        }
        const x = yield* value(e.x);
        const i = yield* value(e.index);
        if (t.k === 'slice') {
          const s = x as Extract<Obj, { k: 'slice' }> | null;
          const n = bounds(i as bigint, s?.len ?? 0);
          return at(s!.a as unknown as Record<number, V>, s!.off + n);
        }
        const arr = (t.k === 'ptr' ? deref(x) : x) as Extract<Obj, { k: 'array' }>;
        return at(arr.a as unknown as Record<number, V>, bounds(i as bigint, arr.a.length));
      }
      case 'selector': {
        const sel = model.sels.get(e)!;
        if (sel.k !== 'field') break;
        const p = walk(yield* value(e.x), sel.path.index, sel.path.deref, sel.derefBase);
        return at(p.obj.f as unknown as Record<number, V>, p.index);
      }
      case 'unary':
        if (e.op === '*') {
          const p = (yield* value(e.x)) as Extract<Obj, { k: 'ptr' }> | null;
          if (!p) runtimeError('runtime error: invalid memory address or nil pointer dereference');
          return at(p!.base, p!.key);
        }
        break;
    }
    // valor temporário (ex.: receptor não endereçável)
    const v = yield* value(e);
    const holder = { v };
    return at(holder, 'v');
  }

  // ---------- operadores ----------
  function* unary(e: Extract<Expr, { tag: 'unary' }>): Work<V> {
    switch (e.op) {
      case '&': {
        const x = e.x.tag === 'paren' ? e.x.x : e.x;
        if (x.tag === 'composite') {
          const v = yield* value(x);
          allocate(1);
          return { k: 'ptr', base: { v }, key: 'v' };
        }
        return (yield* lvalue(e.x)).pointer();
      }
      case '*':
        return deref(yield* value(e.x));
      case '<-': {
        const c = (yield* value(e.x)) as Chan | null;
        yield* work();
        return (yield* recv(c, (under(tOf(e.x)) as { elem: Type }).elem))[0];
      }
    }
    const v = yield* value(e.x);
    const t = tOf(e);
    yield* work();
    switch (e.op) {
      case '!':
        return !v;
      case '+':
        return v;
      case '-':
        return typeof v === 'bigint' ? wrapInt(-v, t) : fround(-(v as number), t);
      case '^':
        return wrapInt(~(v as bigint), t);
    }
    return v;
  }
  const fround = (v: number, t: Type) => (basicName(t) === 'float32' ? Math.fround(v) : v);
  function* binary(e: Extract<Expr, { tag: 'binary' }>): Work<V> {
    if (e.op === '&&' || e.op === '||') {
      const a = yield* value(e.l);
      yield* work();
      if (e.op === '&&' ? !a : a) return a;
      return yield* value(e.r);
    }
    const a = yield* value(e.l),
      b = yield* value(e.r);
    yield* work();
    return arith(e.op, a, b, tOf(e.l), tOf(e));
  }
  function arith(op: string, a: V, b: V, t: Type, rt: Type): V {
    switch (op) {
      case '==':
        return equal(a, b, t);
      case '!=':
        return !equal(a, b, t);
      case '<':
      case '<=':
      case '>':
      case '>=': {
        const k =
          typeof a === 'string'
            ? compareStrings(a, b as string)
            : (a as number) < (b as number)
              ? -1
              : (a as number) > (b as number)
                ? 1
                : a === b
                  ? 0
                  : NaN;
        if (Number.isNaN(k)) return false;
        return op === '<' ? k < 0 : op === '<=' ? k <= 0 : op === '>' ? k > 0 : k >= 0;
      }
    }
    if (typeof a === 'string') {
      allocate(Math.ceil((a.length + (b as string).length) / 16));
      return text(a + (b as string));
    }
    if (typeof a === 'bigint') {
      const y = b as bigint;
      switch (op) {
        case '+':
          return wrapInt(a + y, rt);
        case '-':
          return wrapInt(a - y, rt);
        case '*':
          return wrapInt(a * y, rt);
        case '/':
          if (y === 0n) runtimeError('runtime error: integer divide by zero');
          return wrapInt(a / y, rt);
        case '%':
          if (y === 0n) runtimeError('runtime error: integer divide by zero');
          return wrapInt(a % y, rt);
        case '&':
          return a & y;
        case '|':
          return a | y;
        case '^':
          return wrapInt(a ^ y, rt);
        case '&^':
          return wrapInt(a & ~y, rt);
        case '<<':
        case '>>': {
          if (y < 0n) runtimeError('runtime error: negative shift amount');
          if (y >= 64n) return op === '<<' ? 0n : a < 0n ? -1n : 0n;
          return wrapInt(op === '<<' ? a << y : a >> y, rt);
        }
      }
    }
    const x = a as number,
      y = b as number;
    switch (op) {
      case '+':
        return fround(x + y, rt);
      case '-':
        return fround(x - y, rt);
      case '*':
        return fround(x * y, rt);
      case '/':
        return fround(x / y, rt);
    }
    throw new ScriptError({
      kind: 'internal',
      message: `Operador ${op} sem execução.`,
      line: pos.line,
      column: pos.column,
    });
  }

  // ---------- conversões ----------
  function convert(v: V, from: Type, to: Type): V {
    if (isInterface(to)) {
      if (isInterface(from)) return v;
      return box(from, v);
    }
    const fu = under(from),
      tu = under(to);
    if (isString(to)) {
      if (typeof v === 'bigint') {
        const cp = Number(v);
        return cp >= 0 && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff) ? String.fromCodePoint(cp) : '�';
      }
      if (fu.k === 'slice') {
        const xs = items(v) as bigint[];
        if (basicName(fu.elem) === 'uint8') return text(fromBytes(xs.map(Number)));
        return text(xs.map((r) => convert(r, T.int32, T.string) as string).join(''));
      }
      return v;
    }
    if (tu.k === 'slice' && isString(from)) {
      const s = v as string;
      if (basicName(tu.elem) === 'uint8') return makeSlice(bytesOf(s).map((x) => BigInt(x)));
      const out: V[] = [];
      for (const [cp] of runes(bytesOf(s))) out.push(BigInt(cp));
      return makeSlice(out);
    }
    if (tu.k === 'array' && fu.k === 'slice') {
      const xs = items(v);
      if (xs.length < tu.len)
        runtimeError(
          `panic: runtime error: cannot convert slice with length ${xs.length} to array or pointer to array with length ${tu.len}`,
        );
      return { k: 'array', t: to, a: xs.slice(0, tu.len).map(copy) };
    }
    if (isInteger(to)) {
      if (typeof v === 'number') {
        if (!Number.isFinite(v)) return wrapInt(-(2n ** 63n), to);
        return wrapInt(BigInt(Math.trunc(v)), to);
      }
      return wrapInt(v as bigint, to);
    }
    if (isFloat(to)) {
      const n = typeof v === 'bigint' ? Number(v) : (v as number);
      return basicName(to) === 'float32' ? Math.fround(n) : n;
    }
    return v;
  }

  // ---------- chamadas ----------
  function* callExpr(e: Extract<Expr, { tag: 'call' }>): Work<V[]> {
    const info = model.calls.get(e)!;
    pos = { line: e.line, column: e.column, start: e.start, end: e.end };
    switch (info.k) {
      case 'conv': {
        const a = e.args[0]!;
        const v = yield* value(a);
        yield* work();
        return [convert(v, tOf(a), info.to)];
      }
      case 'builtin':
        return yield* builtin(e, info.name);
      case 'host':
        return yield* hostCall(e, info);
      case 'native':
        if (!model.types.has(e.fn)) {
          // funções genéricas da biblioteca (sort.Slice, slices.*): argumentos já no tipo concreto
          const args: V[] = [];
          for (const a of e.args) args.push(yield* value(a));
          yield* work();
          return yield* native(`${info.pkg}.${info.name}`, args, null, e);
        }
    }
    const fn = yield* value(e.fn);
    const args = yield* callArgs(e, under(tOf(e.fn)) as FuncType);
    return yield* callValue(fn, args, e);
  }
  function* callArgs(e: Extract<Expr, { tag: 'call' }>, ft: FuncType): Work<V[]> {
    let vals: V[];
    const w = e.args.length === 1 ? model.want.get(e.args[0]!) : undefined;
    if (w?.k === 'tuple') vals = yield* multi(e.args[0]!);
    else {
      vals = [];
      for (const a of e.args) vals.push(yield* value(a));
    }
    if (w?.k === 'tuple') {
      // boxing dos valores de uma chamada multivalor
      vals = vals.map((v, i) => {
        const p =
          ft.variadic && i >= ft.params.length - 1
            ? (ft.params.at(-1) as { elem: Type }).elem
            : ft.params[i]!;
        return isInterface(p) && !isInterface(w.types[i]!) ? box(w.types[i]!, v) : v;
      });
    }
    if (ft.variadic && !e.spread) {
      const fixed = ft.params.length - 1;
      const rest = vals.slice(fixed);
      vals = [...vals.slice(0, fixed), rest.length ? makeSlice(rest.map(copy)) : null];
    }
    return vals;
  }
  function* callValue(fn: V, args: V[], site: Pos): Work<V[]> {
    if (fn === null) runtimeError('runtime error: invalid memory address or nil pointer dereference');
    const f = fn as Obj;
    yield* work();
    if (f.k === 'native') return yield* native(f.name, args, f.recv ?? null, site);
    if (f.k === 'func') {
      if ('tag' in f.fn && f.fn.tag === 'funclit')
        return yield* invoke(f.fn, f.fn.body, f.env, null, args, 'func literal');
      const decl = f.fn as FuncDecl;
      return yield* invoke(decl, decl.body, f.env, f.method ? (f.recv ?? null) : null, args, decl.name);
    }
    throw new ScriptError({
      kind: 'internal',
      message: 'Valor não chamável.',
      line: site.line,
      column: site.column,
    });
  }

  function* invoke(
    code: object,
    body: Block,
    captured: Env,
    recv: V,
    args: V[],
    name: string,
    deferredBy?: Frame,
  ): Work<V[]> {
    if (cur.frames.length >= GO_LIMITS.frames) throw new HostError('Limite de profundidade Go excedido.');
    if (!host.recursion?.() && cur.frames.some((f) => f.code === code))
      throw new HostError('Conhecimento de recursão bloqueado.');
    const info = model.info.get(code) as FuncInfo;
    const env: Env = new Map(captured);
    if (info.recv) env.set(info.recv, { v: recv });
    info.params.forEach((p, i) => p && env.set(p, newCell(args[i] ?? null)));
    const results = info.type.results.map((t, i) => {
      const cell = { v: zero(t) };
      const v = info.results[i];
      if (v) env.set(v, cell);
      return cell;
    });
    const f: Frame = {
      name,
      env,
      results,
      defers: [],
      pos: body,
      callLine: pos.line,
      code,
      ...(deferredBy && { deferredBy }),
    };
    cur.frames.push(f);
    stats.userCalls++;
    probe?.enter?.(name, body.line);
    try {
      let panic: GoPanic | null = null;
      try {
        yield* block(body.body);
      } catch (error) {
        if (!(error instanceof GoPanic)) throw error;
        panic = error;
      }
      while (f.defers.length) {
        const d = f.defers.pop()!;
        if (panic) f.panic = { p: panic, recovered: false };
        try {
          yield* d();
        } catch (error) {
          if (!(error instanceof GoPanic)) throw error;
          panic = error;
          continue;
        }
        if (panic && f.panic?.recovered) panic = null;
        f.panic = undefined;
      }
      if (panic) throw panic;
      return results.map((c) => c.v);
    } catch (error) {
      errors ??= stack();
      throw error;
    } finally {
      probe?.leave?.(name);
      cur.frames.pop();
    }
  }

  // ---------- API do jogo ----------
  /** Recusa do jogo é erro de ação (como nas outras linguagens), nunca pânico recuperável. */
  function actionError<T>(site: Pos, call: () => T): T {
    try {
      return call();
    } catch (error) {
      if (error instanceof HostError)
        throw new ScriptError({
          kind: 'action',
          message: error.message,
          line: site.line,
          column: site.column,
        });
      throw error;
    }
  }
  function* hostCall(e: Extract<Expr, { tag: 'call' }>, info: Extract<CallInfo, { k: 'host' }>): Work<V[]> {
    const args: V[] = [];
    for (const a of e.args) args.push(yield* value(a));
    if (cur !== mainG)
      throw new ScriptError({
        kind: 'runtime',
        message: `${info.name}() só roda na goroutine principal; envie o pedido por um canal.`,
        line: e.line,
        column: e.column,
      });
    if (!host.isCallable(info.name))
      throw new ScriptError({
        kind: 'action',
        message: `Operação ${info.name} indisponível.`,
        line: e.line,
        column: e.column,
      });
    const count = { nodes: 0 };
    const input = args.map((v, i) => encode(v, info.params[i]!, count));
    if (count.nodes > args.length) yield* work(count.nodes - args.length);
    yield* flush();
    const reply = actionError(e, () => host.call(info.name, input));
    if (meter) {
      meter.instructions++;
      meter.apiCalls++;
      meter.gameplayTicks += reply.ticks;
    }
    yield { line: e.line, column: e.column, ticks: reply.ticks, ...(reply.wait && { wait: reply.wait }) };
    const raw2 = reply.wait ? actionError(e, () => reply.wait!.finish()) : reply.value;
    if (!info.result) return [];
    if (info.ok) return raw2 == null ? [zero(info.result), false] : [decode(raw2, info.result), true];
    return [raw2 == null ? zero(info.result) : decode(raw2, info.result)];
  }
  function encode(v: V, t: Type, count: { nodes: number }, depth = 0): BoundaryValue {
    if (++count.nodes > BOUNDARY_LIMITS.nodes || depth > BOUNDARY_LIMITS.depth)
      throw new HostError('Valor Go excede a fronteira do jogo.');
    if (obj(v) && v.k === 'iface') return encode(v.v, v.t, count, depth);
    // slice e map nil chegam ao jogo vazios, como em encoding/json com make
    if (v === null && under(t).k === 'slice') return { kind: 'list', items: [] };
    if (v === null && under(t).k === 'map') return { kind: 'map', items: [] };
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'bigint') {
      if (t.k === 'named' && t.enumOf)
        return { kind: 'enum', namespace: t.namespace!, name: t.enumOf[Number(v)]! };
      const n = Number(v);
      if (!Number.isSafeInteger(n)) throw new HostError('Inteiro Go fora do intervalo exato da API.');
      return n;
    }
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw new HostError('A API não admite número não finito.');
      return { kind: 'float', value: v };
    }
    if (typeof v === 'string') return v;
    const u = under(t);
    if (v.k === 'slice' || v.k === 'array') {
      const elem = (u as { elem: Type }).elem;
      return { kind: 'list', items: items(v).map((x) => encode(x, elem, count, depth + 1)) };
    }
    if (v.k === 'map') {
      const mt = u as { key: Type; value: Type };
      return {
        kind: 'map',
        items: [...v.m.values()].map(([k, x]) => [
          encode(k, mt.key, count, depth + 1),
          encode(x, mt.value, count, depth + 1),
        ]),
      };
    }
    throw new HostError(`A API não transporta ${typeString(t)}.`);
  }
  function decode(b: BoundaryValue | undefined, t: Type, depth = 0): V {
    if (b == null) return zero(t);
    if (depth > BOUNDARY_LIMITS.depth) throw new HostError('Resposta excede a fronteira Go.');
    if (isInterface(t)) {
      const dyn = dynamicType(b);
      return box(dyn, decode(b, dyn, depth + 1));
    }
    if (typeof b === 'boolean') return b;
    if (typeof b === 'string') {
      if (t.k === 'named' && t.enumOf) return BigInt(Math.max(0, t.enumOf.indexOf(b)));
      return b;
    }
    if (typeof b === 'number') return isFloat(t) ? b : BigInt(b);
    switch (b.kind) {
      case 'float':
        return isFloat(t) ? b.value : BigInt(Math.trunc(b.value));
      case 'enum': {
        const et = t.k === 'named' && t.enumOf ? t : model.enums.get(b.namespace);
        return BigInt(Math.max(0, et?.enumOf?.indexOf(b.name) ?? 0));
      }
      case 'coordinate':
        return makeSlice([BigInt(b.x), BigInt(b.y)]);
      case 'map': {
        const mt = under(t) as { key: Type; value: Type };
        const m: Extract<Obj, { k: 'map' }> = { k: 'map', m: new Map() };
        for (const [k, x] of b.items) {
          const kv = decode(k, mt.key, depth + 1);
          m.m.set(keyOf(kv, mt.key), [kv, decode(x, mt.value, depth + 1)]);
        }
        allocate(m.m.size * 2 + 1);
        return m;
      }
      default: {
        const elem = (under(t) as { elem: Type }).elem ?? T.any;
        return makeSlice(b.items.map((x) => decode(x, elem, depth + 1)));
      }
    }
  }
  function dynamicType(b: BoundaryValue): Type {
    if (b === null) return T.any;
    if (typeof b === 'boolean') return T.bool;
    if (typeof b === 'number') return T.int;
    if (typeof b === 'string') return T.string;
    switch (b.kind) {
      case 'float':
        return T.float64;
      case 'enum':
        return model.enums.get(b.namespace) ?? T.string;
      case 'coordinate':
        return sliceType(T.int);
      case 'map':
        return model.file && b.items.every(([k]) => typeof k === 'string')
          ? mapOf(T.string, T.any)
          : mapOf(T.any, T.any);
      default:
        return sliceType(T.any);
    }
  }

  // ---------- builtins ----------
  function* builtin(e: Extract<Expr, { tag: 'call' }>, name: string): Work<V[]> {
    const t0 = e.args[0] ? tOf(e.args[0]) : T.any;
    switch (name) {
      case 'len':
      case 'cap': {
        const v = yield* value(e.args[0]!);
        yield* work();
        if (typeof v === 'string') return [BigInt(byteLen(v))];
        if (v === null) return [0n];
        const o = (under(t0).k === 'ptr' ? deref(v) : v) as Obj;
        if (o.k === 'slice') return [BigInt(name === 'len' ? o.len : o.cap)];
        if (o.k === 'array') return [BigInt(o.a.length)];
        if (o.k === 'map') return [BigInt(o.m.size)];
        if (o.k === 'chan') return [BigInt(name === 'len' ? o.buf.length : o.cap)];
        return [0n];
      }
      case 'append': {
        const s = yield* value(e.args[0]!);
        const elem = (under(t0) as { elem: Type }).elem;
        let add: V[] = [];
        if (e.spread) {
          const other = yield* value(e.args[1]!);
          add = typeof other === 'string' ? bytesOf(other).map((x) => BigInt(x)) : items(other).slice();
        } else for (const a of e.args.slice(1)) add.push(yield* value(a));
        yield* work(1 + Math.floor(add.length / 4));
        return [append(s, add, elem)];
      }
      case 'make': {
        const t = tOf(e.args[0]!);
        const u = under(t);
        const nums: number[] = [];
        for (const a of e.args.slice(1)) nums.push(Number(yield* value(a)));
        yield* work();
        if (u.k === 'slice') {
          const [len = 0, cap = len] = nums;
          if (len < 0 || len > GO_LIMITS.collection * 100)
            runtimeError('runtime error: makeslice: len out of range');
          if (cap < len) runtimeError('runtime error: makeslice: cap out of range');
          return [
            makeSlice(
              Array.from({ length: cap }, () => zero(u.elem)),
              len,
            ),
          ];
        }
        if (u.k === 'map') {
          allocate(1);
          return [{ k: 'map', m: new Map() }];
        }
        return [newChan(nums[0] ?? 0)];
      }
      case 'new': {
        allocate(1);
        return [{ k: 'ptr', base: { v: zero(tOf(e.args[0]!)) }, key: 'v' }];
      }
      case 'delete': {
        const m = (yield* value(e.args[0]!)) as Extract<Obj, { k: 'map' }> | null;
        const k = yield* value(e.args[1]!);
        yield* work();
        m?.m.delete(keyOf(k, (under(t0) as { key: Type }).key));
        return [];
      }
      case 'copy': {
        const dst = (yield* value(e.args[0]!)) as Extract<Obj, { k: 'slice' }> | null;
        const src = yield* value(e.args[1]!);
        const from = typeof src === 'string' ? bytesOf(src).map((x) => BigInt(x)) : items(src).slice();
        const n = Math.min(dst?.len ?? 0, from.length);
        for (let i = 0; i < n; i++) store(dst!.a as unknown as Record<number, V>, dst!.off + i, from[i]!);
        yield* work(1 + Math.floor(n / 4));
        return [BigInt(n)];
      }
      case 'panic': {
        const v = yield* value(e.args[0]!);
        yield* flush();
        if (v === null) throw new GoPanic('panic called with nil argument (goexit?)', true);
        throw new GoPanic(v, false, yield* panicText(v));
      }
      case 'recover': {
        yield* work();
        const f = frame();
        const owner = f.deferredBy;
        if (owner?.panic && !owner.panic.recovered) {
          owner.panic.recovered = true;
          const p = owner.panic.p;
          return [p.runtime ? runtimeValue(String(p.value)) : p.value];
        }
        return [null];
      }
      case 'min':
      case 'max': {
        const vals: V[] = [];
        for (const a of e.args) vals.push(yield* value(a));
        yield* work();
        const t = tOf(e);
        let best: V = vals[0]!;
        for (const v of vals.slice(1)) {
          if (typeof v === 'number' && Number.isNaN(v)) return [v];
          if (typeof best === 'number' && Number.isNaN(best)) return [best];
          const less =
            typeof v === 'string' ? compareStrings(v, best as string) < 0 : (v as number) < (best as number);
          if (name === 'min' ? less : !less && v !== best) best = v;
        }
        return [convert(best, t, t)];
      }
      case 'clear': {
        const v = yield* value(e.args[0]!);
        yield* work();
        if (obj(v) && v.k === 'map') v.m.clear();
        if (obj(v) && v.k === 'slice') {
          const elem = (under(t0) as { elem: Type }).elem;
          for (let i = 0; i < v.len; i++) v.a[v.off + i] = zero(elem);
        }
        return [];
      }
      case 'close': {
        const c = (yield* value(e.args[0]!)) as Chan | null;
        yield* work();
        if (!c) runtimeError('close of nil channel');
        if (c!.closed) runtimeError('close of closed channel');
        c!.closed = true;
        progress++;
        return [];
      }
    }
    throw new ScriptError({
      kind: 'internal',
      message: `Builtin ${name} sem execução.`,
      line: e.line,
      column: e.column,
    });
  }
  /** Mensagem do pânico como o runtime do Go imprime: Error(), String() ou o valor. */
  function* panicText(v: V): Work<string> {
    const b = v as Extract<Obj, { k: 'iface' }>;
    if (findMethod(b.t, 'Error') || findMethod(b.t, 'String')) return yield* fmt(b.v, b.t, 'v', {}, 0);
    if (
      typeof b.v === 'string' ||
      typeof b.v === 'bigint' ||
      typeof b.v === 'boolean' ||
      typeof b.v === 'number'
    )
      return (yield* fmt(b.v, b.t, 'v', {}, 0)) + (b.t.k === 'named' ? '' : '');
    return `(${typeString(b.t)}) ${yield* fmt(b.v, b.t, 'v', {}, 0)}`;
  }
  /** Valor de runtime.Error entregue por recover(). */
  const runtimeValue = (message: string): V =>
    box(ptrType(NATIVE_TYPES.errorString), {
      k: 'ptr',
      base: { v: { k: 'struct', t: NATIVE_TYPES.errorString, f: [message] } },
      key: 'v',
    });

  // ---------- nativos ----------
  function errorValue(message: string, wrapped: V = null): V {
    allocate(2);
    if (wrapped !== null)
      return box(ptrType(NATIVE_TYPES.wrapError), {
        k: 'ptr',
        base: { v: { k: 'struct', t: NATIVE_TYPES.wrapError, f: [message, wrapped] } },
        key: 'v',
      });
    return box(ptrType(NATIVE_TYPES.errorString), {
      k: 'ptr',
      base: { v: { k: 'struct', t: NATIVE_TYPES.errorString, f: [message] } },
      key: 'v',
    });
  }
  function* emit(out: string) {
    if (host.feature && !host.feature('print')) throw new HostError('Conhecimento de saída ainda bloqueado.');
    pendingText += out;
    if (pendingText.length > GO_LIMITS.text * 4) throw new HostError('Saída Go excede o limite.');
    const lines = pendingText.split('\n');
    pendingText = lines.pop()!;
    if (lines.length) {
      yield* flush();
      for (const line of lines) host.print(line);
      yield* work(4);
    }
  }
  function* native(name: string, args: V[], recv: V, site: Pos): Work<V[]> {
    const str = (i: number) => args[i] as string;
    const num = (i: number) => args[i] as number;
    const int = (i: number) => args[i] as bigint;
    switch (name) {
      case 'fmt.Println':
        yield* emit((yield* sprint(items(args[0]!), true)) + '\n');
        return [];
      case 'fmt.Print':
        yield* emit(yield* sprint(items(args[0]!), false));
        return [];
      case 'fmt.Printf':
        yield* emit(yield* sprintf(str(0), items(args[1]!)));
        return [];
      case 'fmt.Sprintf':
        return [text(yield* sprintf(str(0), items(args[1]!)))];
      case 'fmt.Sprint':
        return [text(yield* sprint(items(args[0]!), false))];
      case 'fmt.Sprintln':
        return [text((yield* sprint(items(args[0]!), true)) + '\n')];
      case 'fmt.Errorf': {
        const list = items(args[1]!);
        const msg = text(yield* sprintf(str(0).replace(/%w/g, '%v'), list));
        const wi = [...str(0).matchAll(/%[^%a-zA-Z]*[a-zA-Z%]/g)]
          .filter((m) => m[0] !== '%%')
          .findIndex((m) => m[0].endsWith('w'));
        return [errorValue(msg, wi >= 0 ? (list[wi] ?? null) : null)];
      }
      case 'errors.New':
        return [errorValue(str(0))];
      case 'errors.Unwrap':
        return [yield* unwrapErr(args[0]!)];
      case 'errors.Is': {
        let err: V = args[0]!;
        for (let k = 0; k < 32 && err !== null; k++) {
          if (equal(err, args[1]!, ERROR)) return [true];
          err = yield* unwrapErr(err);
        }
        return [args[1] === null && err === null && args[0] === null];
      }
      case 'strings.Contains':
        return [str(0).includes(str(1))];
      case 'strings.ContainsRune':
        return [str(0).includes(convert(int(1), T.int32, T.string) as string)];
      case 'strings.HasPrefix':
        return [str(0).startsWith(str(1))];
      case 'strings.HasSuffix':
        return [str(0).endsWith(str(1))];
      case 'strings.Index':
      case 'strings.LastIndex': {
        const k = name === 'strings.Index' ? str(0).indexOf(str(1)) : str(0).lastIndexOf(str(1));
        return [BigInt(k < 0 ? -1 : byteLen(str(0).slice(0, k)))];
      }
      case 'strings.Count':
        return [BigInt(str(1) === '' ? [...str(0)].length + 1 : str(0).split(str(1)).length - 1)];
      case 'strings.Split': {
        const parts = str(1) === '' ? [...str(0)] : str(0).split(str(1));
        return [makeSlice(parts)];
      }
      case 'strings.Join':
        return [text((items(args[0]!) as string[]).join(str(1)))];
      case 'strings.Repeat':
        if (int(1) < 0n) runtimeError('strings: negative Repeat count');
        if (BigInt(str(0).length) * int(1) > BigInt(GO_LIMITS.text))
          throw new HostError('Texto Go excede o limite.');
        return [str(0).repeat(Number(int(1)))];
      case 'strings.ToUpper':
        return [str(0).toUpperCase()];
      case 'strings.ToLower':
        return [str(0).toLowerCase()];
      case 'strings.TrimSpace':
        return [str(0).replace(/^[\t\n\v\f\r \u0085\u00a0]+|[\t\n\v\f\r \u0085\u00a0]+$/g, '')];
      case 'strings.Trim': {
        const set = new Set([...str(1)]);
        const cs = [...str(0)];
        let a = 0,
          z = cs.length;
        while (a < z && set.has(cs[a]!)) a++;
        while (z > a && set.has(cs[z - 1]!)) z--;
        return [cs.slice(a, z).join('')];
      }
      case 'strings.TrimPrefix':
        return [str(0).startsWith(str(1)) ? str(0).slice(str(1).length) : str(0)];
      case 'strings.TrimSuffix':
        return [str(1) && str(0).endsWith(str(1)) ? str(0).slice(0, -str(1).length) : str(0)];
      case 'strings.Fields':
        return [
          makeSlice(
            str(0)
              .split(/[\t\n\v\f\r \u0085\u00a0]+/)
              .filter(Boolean),
          ),
        ];
      case 'strings.Replace':
      case 'strings.ReplaceAll': {
        let n = name === 'strings.ReplaceAll' ? -1 : Number(int(3));
        const [s, old, rep] = [str(0), str(1), str(2)];
        if (old === '') {
          const cs = [...s];
          let out = '';
          for (let i = 0; i <= cs.length; i++) {
            if (n !== 0) {
              out += rep;
              n--;
            }
            out += cs[i] ?? '';
          }
          return [text(out)];
        }
        let out = '',
          rest = s;
        while (n !== 0) {
          const k = rest.indexOf(old);
          if (k < 0) break;
          out += rest.slice(0, k) + rep;
          rest = rest.slice(k + old.length);
          n--;
        }
        return [text(out + rest)];
      }
      case 'strconv.Itoa':
        return [String(int(0))];
      case 'strconv.FormatInt': {
        const base = Number(int(1));
        if (base < 2 || base > 36) runtimeError('strconv: illegal AppendInt/FormatInt base');
        return [int(0).toString(base)];
      }
      case 'strconv.Quote':
        return [quote(str(0))];
      case 'strconv.Atoi': {
        const s = str(0);
        if (!/^[+-]?[0-9]+$/.test(s))
          return [0n, errorValue(`strconv.Atoi: parsing ${quote(s)}: invalid syntax`)];
        const v = BigInt(s);
        if (v !== BigInt.asIntN(64, v))
          return [
            v < 0n ? -(2n ** 63n) : 2n ** 63n - 1n,
            errorValue(`strconv.Atoi: parsing ${quote(s)}: value out of range`),
          ];
        return [v, null];
      }
      case 'math.Abs':
        return [Math.abs(num(0))];
      case 'math.Sqrt':
        return [Math.sqrt(num(0))];
      case 'math.Floor':
        return [Math.floor(num(0))];
      case 'math.Ceil':
        return [Math.ceil(num(0))];
      case 'math.Round': {
        const x = num(0);
        return [
          Number.isInteger(x) || !Number.isFinite(x) ? x : Math.sign(x) * Math.floor(Math.abs(x) + 0.5),
        ];
      }
      case 'math.Trunc':
        return [Math.trunc(num(0))];
      case 'math.Pow':
        return [Math.pow(num(0), num(1))];
      case 'math.Max':
        return [Number.isNaN(num(0)) || Number.isNaN(num(1)) ? NaN : Math.max(num(0), num(1))];
      case 'math.Min':
        return [Number.isNaN(num(0)) || Number.isNaN(num(1)) ? NaN : Math.min(num(0), num(1))];
      case 'math.Mod':
        return [num(0) % num(1)];
      case 'math.Hypot':
        return [Math.hypot(num(0), num(1))];
      case 'math.Log':
        return [Math.log(num(0))];
      case 'math.Exp':
        return [Math.exp(num(0))];
      case 'math.Inf':
        return [int(0) >= 0n ? Infinity : -Infinity];
      case 'math.IsNaN':
        return [Number.isNaN(num(0))];
      case 'math.IsInf': {
        const s = int(1);
        return [(s >= 0n && num(0) === Infinity) || (s <= 0n && num(0) === -Infinity)];
      }
      case 'sort.Ints':
      case 'sort.Float64s':
      case 'sort.Strings':
      case 'slices.Sort': {
        const s = args[0] as Extract<Obj, { k: 'slice' }> | null;
        if (!s) return [];
        const part = s.a.slice(s.off, s.off + s.len);
        yield* work(Math.ceil((part.length * Math.log2(part.length + 1)) / 4));
        part.sort((x, y) =>
          typeof x === 'string' ? compareStrings(x, y as string) : x! < y! ? -1 : x! > y! ? 1 : 0,
        );
        for (let i = 0; i < part.length; i++) s.a[s.off + i] = part[i]!;
        return [];
      }
      case 'sort.Slice':
      case 'sort.SliceStable': {
        const first = args[0] ?? null;
        const s = (obj(first) && first.k === 'iface' ? first.v : first) as Extract<
          Obj,
          { k: 'slice' }
        > | null;
        if (!s) return [];
        // ordenação por inserção estável chamando less(i, j) sobre o próprio slice
        for (let i = 1; i < s.len; i++)
          for (let j = i; j > 0; j--) {
            const [less] = yield* callValue(args[1]!, [BigInt(j), BigInt(j - 1)], site);
            if (!less) break;
            const tmp = s.a[s.off + j]!;
            s.a[s.off + j] = s.a[s.off + j - 1]!;
            s.a[s.off + j - 1] = tmp;
          }
        return [];
      }
      case 'slices.Contains':
      case 'slices.Index': {
        const xs = items(args[0]!);
        const k = xs.findIndex((x) => equal(x, args[1]!, T.any));
        yield* work(Math.ceil(xs.length / 4));
        return [name === 'slices.Contains' ? k >= 0 : BigInt(k)];
      }
      case 'slices.Reverse': {
        const s = args[0] as Extract<Obj, { k: 'slice' }> | null;
        if (s) {
          const part = s.a.slice(s.off, s.off + s.len).reverse();
          for (let i = 0; i < part.length; i++) s.a[s.off + i] = part[i]!;
        }
        return [];
      }
      case 'slices.Max':
      case 'slices.Min': {
        const xs = items(args[0]!);
        if (!xs.length) runtimeError(`${name}: empty list`);
        let best: V = xs[0]!;
        for (const x of xs) {
          const less = typeof x === 'string' ? compareStrings(x, best as string) < 0 : x! < best!;
          if (name === 'slices.Min' ? less : !less && x !== best && !(x === best)) best = x;
        }
        return [best];
      }
      case 'unicode.IsLetter':
        return [/\p{L}/u.test(String.fromCodePoint(Number(int(0))))];
      case 'unicode.IsDigit':
        return [/\p{Nd}/u.test(String.fromCodePoint(Number(int(0))))];
      case 'unicode.IsSpace':
        return [/[\t\n\v\f\r \u0085\u00a0\p{Zs}]/u.test(String.fromCodePoint(Number(int(0))))];
      case 'unicode.IsUpper':
        return [/\p{Lu}/u.test(String.fromCodePoint(Number(int(0))))];
      case 'unicode.IsLower':
        return [/\p{Ll}/u.test(String.fromCodePoint(Number(int(0))))];
      case 'unicode.ToUpper':
        return [
          BigInt(
            String.fromCodePoint(Number(int(0)))
              .toUpperCase()
              .codePointAt(0)!,
          ),
        ];
      case 'unicode.ToLower':
        return [
          BigInt(
            String.fromCodePoint(Number(int(0)))
              .toLowerCase()
              .codePointAt(0)!,
          ),
        ];
      case 'enum.String': {
        const t = model.enums;
        void t;
        return [String(recv)];
      }
    }
    // métodos nativos com receptor ponteiro
    const target = recv as Extract<Obj, { k: 'ptr' }> | null;
    const self = () => {
      if (!target) runtimeError('runtime error: invalid memory address or nil pointer dereference');
      return target!.base[target!.key] as Extract<Obj, { k: 'struct' }>;
    };
    switch (name) {
      case 'errors.errorString.Error':
      case 'fmt.wrapError.Error':
        return [self().f[0]!];
      case 'fmt.wrapError.Unwrap':
        return [self().f[1]!];
      case 'strings.Builder.WriteString': {
        const s = self();
        s.f[0] = text((s.f[0] as string) + str(0));
        return [BigInt(byteLen(str(0))), null];
      }
      case 'strings.Builder.WriteByte': {
        const s = self();
        s.f[0] = text((s.f[0] as string) + fromBytes([Number(int(0))]));
        return [null];
      }
      case 'strings.Builder.WriteRune': {
        const s = self();
        const ch = convert(int(0), T.int32, T.string) as string;
        s.f[0] = text((s.f[0] as string) + ch);
        return [BigInt(utf8Encode(ch.codePointAt(0)!).length), null];
      }
      case 'strings.Builder.String':
        return [self().f[0]!];
      case 'strings.Builder.Len':
        return [BigInt(byteLen(self().f[0] as string))];
      case 'strings.Builder.Reset':
        self().f[0] = '';
        return [];
      case 'sync.WaitGroup.Add': {
        const s = self();
        const n = (s.f[0] as bigint) + int(0);
        if (n < 0n) runtimeError('sync: negative WaitGroup counter');
        s.f[0] = n;
        progress++;
        return [];
      }
      case 'sync.WaitGroup.Done': {
        const s = self();
        const n = (s.f[0] as bigint) - 1n;
        if (n < 0n) runtimeError('sync: negative WaitGroup counter');
        s.f[0] = n;
        progress++;
        return [];
      }
      case 'sync.WaitGroup.Wait': {
        const s = self();
        while ((s.f[0] as bigint) > 0n) yield BLOCK;
        return [];
      }
      case 'sync.Mutex.Lock': {
        const s = self();
        while (s.f[0]) yield BLOCK;
        s.f[0] = true;
        progress++;
        return [];
      }
      case 'sync.Mutex.Unlock': {
        const s = self();
        if (!s.f[0]) runtimeError('fatal error: sync: unlock of unlocked mutex');
        s.f[0] = false;
        progress++;
        return [];
      }
    }
    throw new ScriptError({
      kind: 'internal',
      message: `Nativo ${name} sem execução.`,
      line: site.line,
      column: site.column,
    });
  }
  function* unwrapErr(err: V): Work<V> {
    const v = err as Extract<Obj, { k: 'iface' }> | null;
    if (!v) return null;
    const m = findMethod(v.t, 'Unwrap');
    if (!m || m.m.sig.results.length !== 1 || m.m.sig.params.length) return null;
    const [out] = yield* callValue(bindDynamic(v, 'Unwrap'), [], pos);
    return out ?? null;
  }

  // ---------- fmt ----------
  function* sprint(args: V[], line: boolean): Work<string> {
    let out = '';
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!;
      const isStr = (x: V) => obj(x) && x.k === 'iface' && isString(x.t);
      if (i > 0 && (line || (!isStr(a) && !isStr(args[i - 1]!)))) out += ' ';
      out += yield* fmtValue(a, 'v', {});
    }
    return out;
  }
  interface Flags {
    plus?: boolean;
    /** %+v: nomes de campo, sem sinal forçado nos números. */
    plusV?: boolean;
    sharp?: boolean;
    minus?: boolean;
    zero?: boolean;
    space?: boolean;
    width?: number | null;
    prec?: number | null;
  }
  function* sprintf(format: string, args: V[]): Work<string> {
    let out = '',
      argi = 0;
    for (let i = 0; i < format.length; i++) {
      const ch = format[i]!;
      if (ch !== '%') {
        out += ch;
        continue;
      }
      const flags: Flags = { width: null, prec: null };
      i++;
      for (; i < format.length; i++) {
        const c = format[i]!;
        if (c === '+') flags.plus = true;
        else if (c === '-') flags.minus = true;
        else if (c === '#') flags.sharp = true;
        else if (c === '0') flags.zero = true;
        else if (c === ' ') flags.space = true;
        else break;
      }
      const num2 = () => {
        if (format[i] === '*') {
          i++;
          const a = args[argi++] ?? null;
          return obj(a) && a.k === 'iface' && typeof a.v === 'bigint' ? Number(a.v) : 0;
        }
        let s = '';
        while (/[0-9]/.test(format[i] ?? '')) s += format[i++];
        return s ? Number(s) : null;
      };
      flags.width = num2();
      if (format[i] === '.') {
        i++;
        flags.prec = num2() ?? 0;
      }
      const verb = format[i];
      if (verb === undefined) {
        out += '%!(NOVERB)';
        break;
      }
      if (verb === '%') {
        out += '%';
        continue;
      }
      if (argi >= args.length) {
        out += `%!${verb}(MISSING)`;
        continue;
      }
      out += yield* fmtValue(args[argi++]!, verb, flags);
    }
    if (argi < args.length) {
      const extra: string[] = [];
      for (const a of args.slice(argi)) {
        const b = a as Extract<Obj, { k: 'iface' }> | null;
        extra.push(b ? `${typeString(b.t)}=${yield* fmtValue(a, 'v', {})}` : '<nil>');
      }
      out += `%!(EXTRA ${extra.join(', ')})`;
    }
    return out;
  }
  /** Formata um valor de interface (argumento de fmt) com um verbo. */
  function* fmtValue(arg: V, verb: string, flags: Flags): Work<string> {
    const b = arg as Extract<Obj, { k: 'iface' }> | null;
    if (verb === 'T')
      return pad(b ? typeString(b.t) : '<nil>', flags.width ?? null, !!flags.minus, false, false);
    if (!b) return pad('<nil>', flags.width ?? null, !!flags.minus, false, false);
    if (verb === 'v' && flags.plus) flags = { ...flags, plus: false, plusV: true };
    const s = yield* fmt(b.v, b.t, verb, flags, 0);
    return s;
  }
  function* fmt(v: V, t: Type, verb: string, flags: Flags, depth: number): Work<string> {
    if (depth > 16) return '...';
    const w = flags.width ?? null;
    const done = (s: string, numeric = false) => pad(s, w, !!flags.minus, !!flags.zero, numeric);
    // Error() e String() do jogador
    if ('vsq'.includes(verb) && !(verb === 'v' && flags.sharp)) {
      const isNilPtr = v === null && under(t).k === 'ptr';
      for (const m of ['Error', 'String']) {
        const found = findMethod(t, m);
        if (
          found &&
          found.m.sig.params.length === 0 &&
          found.m.sig.results.length === 1 &&
          isString(found.m.sig.results[0]!)
        ) {
          if (isNilPtr) return done('<nil>');
          if (t.k === 'named' && t.enumOf)
            return done(verb === 'q' ? quote(t.enumOf[Number(v)] ?? '') : (t.enumOf[Number(v)] ?? String(v)));
          const [out] = yield* callValue(bindDynamic({ k: 'iface', t, v }, m), [], pos);
          const sv = out as string;
          return done(verb === 'q' ? quote(sv) : flags.prec != null ? sv.slice(0, flags.prec) : sv);
        }
      }
    }
    const u = under(t);
    if (v === null) {
      if (u.k === 'slice') return done(verb === 'v' && flags.sharp ? `${typeString(t)}(nil)` : '[]');
      if (u.k === 'map') return done(verb === 'v' && flags.sharp ? `${typeString(t)}(nil)` : 'map[]');
      return done('<nil>');
    }
    if (obj(v) && v.k === 'iface') return yield* fmt(v.v, v.t, verb, flags, depth);
    if (typeof v === 'boolean')
      return verb === 'v' || verb === 't' ? done(String(v)) : done(`%!${verb}(bool=${v})`);
    if (typeof v === 'bigint') {
      const sign = (s: string) => (v < 0n ? '-' : flags.plus ? '+' : flags.space ? ' ' : '') + s;
      const abs = v < 0n ? -v : v;
      let digits: string;
      switch (verb) {
        case 'v':
        case 'd':
          digits = abs.toString();
          break;
        case 'x':
          digits = (flags.sharp ? '0x' : '') + abs.toString(16);
          break;
        case 'X':
          digits = (flags.sharp ? '0X' : '') + abs.toString(16).toUpperCase();
          break;
        case 'o':
          digits = (flags.sharp ? '0' : '') + abs.toString(8);
          break;
        case 'b':
          digits = abs.toString(2);
          break;
        case 'c':
          return done(convert(v, T.int32, T.string) as string);
        case 'q':
          return done(quote(convert(v, T.int32, T.string) as string, "'"));
        case 'U':
          return done('U+' + abs.toString(16).toUpperCase().padStart(4, '0'));
        case 'f':
        case 'e':
        case 'g':
        case 's':
          return done(`%!${verb}(${typeString(t)}=${v})`);
        default:
          return done(`%!${verb}(${typeString(t)}=${v})`);
      }
      if (flags.prec != null) digits = digits.padStart(flags.prec, '0');
      return done(sign(digits), true);
    }
    if (typeof v === 'number') {
      const bits = basicName(t) === 'float32' ? 32 : 64;
      let s: string;
      switch (verb) {
        case 'v':
          s = flags.prec != null ? formatFloat(v, 'g', flags.prec, bits) : floatV(v, bits);
          break;
        case 'g':
        case 'G':
          s = formatFloat(v, 'g', flags.prec ?? -1, bits);
          break;
        case 'f':
        case 'F':
          s = formatFloat(v, 'f', flags.prec ?? 6, bits);
          break;
        case 'e':
        case 'E':
          s = formatFloat(v, 'e', flags.prec ?? 6, bits);
          if (verb === 'E') s = s.toUpperCase();
          break;
        default:
          return done(`%!${verb}(${typeString(t)}=${floatV(v, bits)})`);
      }
      if (flags.plus && !s.startsWith('-') && !s.startsWith('+')) s = '+' + s;
      else if (flags.space && !s.startsWith('-')) s = ' ' + s;
      return done(s, Number.isFinite(v));
    }
    if (typeof v === 'string') {
      switch (verb) {
        case 'v':
        case 's':
          return done(flags.prec != null ? [...v].slice(0, flags.prec).join('') : v);
        case 'q':
          return done(quote(v));
        case 'x':
        case 'X': {
          const hex = bytesOf(v)
            .map((x) => x.toString(16).padStart(2, '0'))
            .join(flags.space ? ' ' : '');
          return done(verb === 'X' ? hex.toUpperCase() : hex);
        }
      }
      return done(`%!${verb}(string=${v})`);
    }
    switch (v.k) {
      case 'slice':
      case 'array': {
        const elem = (u as { elem: Type }).elem;
        if (verb === 's' && basicName(elem) === 'uint8') return done(fromBytes(items(v).map(Number)));
        const parts: string[] = [];
        for (const x of items(v)) parts.push(yield* fmt(x, elem, verb, { ...flags, width: null }, depth + 1));
        if (verb === 'v' && flags.sharp) return done(`${typeString(t)}{${parts.join(', ')}}`);
        return done(`[${parts.join(' ')}]`);
      }
      case 'map': {
        const mt = u as { key: Type; value: Type };
        const entries = [...v.m.values()].sort(([a], [b2]) => mapOrder(a, b2));
        const parts: string[] = [];
        for (const [k, x] of entries)
          parts.push(
            `${yield* fmt(k, mt.key, verb, { ...flags, width: null }, depth + 1)}:${yield* fmt(x, mt.value, verb, { ...flags, width: null }, depth + 1)}`,
          );
        return done(`map[${parts.join(' ')}]`);
      }
      case 'struct': {
        const fields = (u as { fields: { name: string; type: Type }[] }).fields;
        const parts: string[] = [];
        for (let i = 0; i < v.f.length; i++) {
          const val = yield* fmt(v.f[i]!, fields[i]!.type, verb, { ...flags, width: null }, depth + 1);
          parts.push(flags.plusV || (verb === 'v' && flags.sharp) ? `${fields[i]!.name}:${val}` : val);
        }
        if (verb === 'v' && flags.sharp) return done(`${typeString(t)}{${parts.join(', ')}}`);
        return done(`{${parts.join(' ')}}`);
      }
      case 'ptr': {
        const elem = (u as { elem: Type }).elem;
        const eu = under(elem);
        if (depth === 0 && (eu.k === 'struct' || eu.k === 'array' || eu.k === 'slice' || eu.k === 'map'))
          return done('&' + (yield* fmt(v.base[v.key]!, elem, verb, { ...flags, width: null }, depth + 1)));
        return done(address(v.base));
      }
      case 'chan':
        return done(address(v));
      case 'func':
      case 'native':
      case 'host':
        return done(address(v));
    }
    return done('?');
  }
  /** Endereço estável e determinístico (não há memória real). */
  const address = (o: object) => '0xc' + (0x10000 + idOf(o) * 8).toString(16).padStart(9, '0');
  function mapOrder(a: V, b: V): number {
    const x = obj(a) && a.k === 'iface' ? a.v : a,
      y = obj(b) && b.k === 'iface' ? b.v : b;
    if (typeof x === 'string' && typeof y === 'string') return compareStrings(x, y);
    if ((typeof x === 'bigint' || typeof x === 'number') && (typeof y === 'bigint' || typeof y === 'number'))
      return x < y ? -1 : x > y ? 1 : 0;
    if (typeof x === 'boolean' && typeof y === 'boolean') return x === y ? 0 : x ? 1 : -1;
    return 0;
  }

  // ---------- comandos ----------
  function* block(stmts: Stmt[]): Work<Flow> {
    for (const st of stmts) {
      const flow = yield* stmt(st);
      if (flow) return flow;
    }
    return undefined;
  }
  function* assignValues(lhs: Expr[], vals: V[]): Work<void> {
    const locs: Loc[] = [];
    for (const l of lhs) locs.push(yield* lvalue(l));
    locs.forEach((loc, i) => loc.set(vals[i]!));
  }
  function* stmt(st: Stmt): Work<Flow> {
    pos = frame().pos = st;
    if (st.tag !== 'block') {
      if (probe?.before(st.line, st.column, cur.frames.length))
        yield { line: st.line, column: st.column, ticks: 0, pause: true };
      yield* work();
    }
    switch (st.tag) {
      case 'empty':
        return undefined;
      case 'block':
        return yield* block(st.body);
      case 'expr': {
        const x = st.x.tag === 'paren' ? st.x.x : st.x;
        if (x.tag === 'call') yield* callExpr(x);
        else yield* value(st.x);
        return undefined;
      }
      case 'send': {
        const c = (yield* value(st.ch)) as Chan | null;
        const v = yield* value(st.value);
        yield* send(c, v);
        return undefined;
      }
      case 'incdec': {
        const loc = yield* lvalue(st.x);
        const t = tOf(st.x);
        const old = loc.get();
        loc.set(
          typeof old === 'bigint'
            ? wrapInt(st.op === '++' ? old + 1n : old - 1n, t)
            : fround((old as number) + (st.op === '++' ? 1 : -1), t),
        );
        return undefined;
      }
      case 'assign': {
        if (st.op === '=') {
          if (st.lhs.length === 1) {
            const loc = yield* lvalue(st.lhs[0]!);
            loc.set(yield* value(st.rhs[0]!));
            return undefined;
          }
          // avalia índices e operandos à esquerda, depois os valores, depois grava
          const locs: Loc[] = [];
          for (const l of st.lhs) locs.push(yield* lvalue(l));
          const vals = yield* values(st.rhs, st.lhs.length);
          locs.forEach((loc, i) => loc.set(vals[i]!));
          return undefined;
        }
        const loc = yield* lvalue(st.lhs[0]!);
        const r = yield* value(st.rhs[0]!);
        const t = tOf(st.lhs[0]!);
        loc.set(arith(st.op.slice(0, -1), loc.get(), r, t, t));
        return undefined;
      }
      case 'define': {
        const vals = yield* values(st.rhs, st.lhs.length);
        const vars = model.vars.get(st)!;
        const env = frame().env;
        for (let i = 0; i < st.lhs.length; i++) {
          const v = vars[i];
          if (v) env.set(v, newCell(vals[i]!));
          else {
            const ref = model.refs.get(st.lhs[i]!);
            if (ref?.k === 'var') store(cellOf(ref.v) as unknown as Record<string, V>, 'v', vals[i]!);
          }
        }
        return undefined;
      }
      case 'var':
        for (const spec of st.specs) {
          const vars = model.vars.get(spec)!;
          const vals = spec.values.length
            ? yield* values(spec.values, vars.length)
            : vars.map((v) => (v ? zero(v.type) : null));
          vars.forEach((v, i) => v && frame().env.set(v, newCell(vals[i]!)));
        }
        return undefined;
      case 'const':
      case 'typedecl':
        return undefined;
      case 'go':
      case 'defer': {
        const c = st.call as Extract<Expr, { tag: 'call' }>;
        const thunk = yield* prepare(c);
        if (st.tag === 'defer') {
          const owner = frame();
          owner.defers.push(() => thunk(owner));
          return undefined;
        }
        spawn(thunk);
        return undefined;
      }
      case 'return': {
        const f = frame();
        if (st.results.length) {
          const vals = yield* values(st.results, f.results.length);
          f.results.forEach((cell, i) => (cell.v = copy(vals[i]!)));
        }
        return { t: 'return' };
      }
      case 'branch':
        if (st.op === 'fallthrough') return { t: 'fallthrough' };
        return { t: st.op as 'break' | 'continue', label: st.label };
      case 'labeled': {
        const flow = yield* stmt(labelled(st.stmt, st.label));
        if (flow && 'label' in flow && flow.label === st.label && flow.t === 'break') return undefined;
        return flow;
      }
      case 'if': {
        const saved = scope();
        try {
          if (st.init) yield* stmt(st.init);
          const ok = yield* value(st.cond);
          if (ok) return yield* blockScoped(st.then.body);
          if (st.else) return yield* stmt(st.else);
          return undefined;
        } finally {
          restore(saved);
        }
      }
      case 'for':
        return yield* forLoop(st, null);
      case 'range':
        return yield* rangeLoop(st, null);
      case 'switch':
        return yield* switchStmt(st, null);
      case 'typeswitch':
        return yield* typeSwitch(st, null);
      case 'select':
        return yield* selectStmt(st, null);
    }
    return undefined;
  }
  /** Rótulo atual para break/continue rotulados. */
  const labels = new WeakMap<Stmt, string>();
  const labelled = (st: Stmt, label: string) => {
    labels.set(st, label);
    return st;
  };
  /** Variáveis são únicas por declaração e cada execução cria células novas: nada a desfazer. */
  const scope = () => null;
  const restore = (saved: null) => void saved;
  function* blockScoped(stmts: Stmt[]): Work<Flow> {
    const saved = scope();
    try {
      return yield* block(stmts);
    } finally {
      restore(saved);
    }
  }
  /** Decide o que um laço faz com um fluxo vindo do corpo. 'next' continua; senão devolve. */
  function loopFlow(flow: Flow, st: Stmt): 'next' | 'stop' | Flow {
    if (!flow) return 'next';
    const label = labels.get(st) ?? null;
    if (flow.t === 'continue' && (!flow.label || flow.label === label)) return 'next';
    if (flow.t === 'break' && (!flow.label || flow.label === label)) return 'stop';
    return flow;
  }
  function* forLoop(st: Extract<Stmt, { tag: 'for' }>, _: null): Work<Flow> {
    void _;
    const saved = scope();
    try {
      if (st.init) yield* stmt(st.init);
      const loopVars =
        st.init?.tag === 'define' ? (model.vars.get(st.init) ?? []).filter((v): v is Var => !!v) : [];
      for (;;) {
        if (st.cond) {
          pos = st.cond;
          yield* work();
          if (!(yield* value(st.cond))) return undefined;
        }
        const flow = yield* blockScoped(st.body.body);
        const next = loopFlow(flow, st);
        if (next === 'stop') return undefined;
        if (next !== 'next') return next;
        // Go 1.22: cada iteração tem sua própria variável do laço
        const env = frame().env;
        for (const v of loopVars) env.set(v, newCell(env.get(v)!.v));
        if (st.post) yield* stmt(st.post);
        if (!st.cond) yield* work();
      }
    } finally {
      restore(saved);
    }
  }
  function* rangeLoop(st: Extract<Stmt, { tag: 'range' }>, _: null): Work<Flow> {
    void _;
    const xt = tOf(st.x);
    let u = under(xt);
    const x = yield* value(st.x);
    const vars = st.define ? (model.vars.get(st) ?? [null, null]) : null;
    const body = function* (k: V, v: V): Work<'next' | 'stop' | Flow> {
      const saved = scope();
      try {
        if (vars) {
          if (vars[0]) frame().env.set(vars[0], newCell(k));
          if (vars[1]) frame().env.set(vars[1], newCell(v));
        } else {
          if (st.key && !(st.key.tag === 'ident' && st.key.name === '_')) (yield* lvalue(st.key)).set(k);
          if (st.value && !(st.value.tag === 'ident' && st.value.name === '_'))
            (yield* lvalue(st.value)).set(v);
        }
        yield* work();
        return loopFlow(yield* block(st.body.body), st);
      } finally {
        restore(saved);
      }
    };
    const handle = (r: 'next' | 'stop' | Flow): Flow | 'go' =>
      r === 'next' ? 'go' : r === 'stop' ? undefined : r;
    if (isString(xt)) {
      const s = x as string;
      const bytes = bytesOf(s).slice();
      for (const [cp, at] of runes(bytes)) {
        const r = handle(yield* body(BigInt(at), BigInt(cp)));
        if (r !== 'go') return r;
      }
      return undefined;
    }
    if (isInteger(xt)) {
      const n = x as bigint;
      for (let i = 0n; i < n; i++) {
        const r = handle(yield* body(wrapInt(i, xt), null));
        if (r !== 'go') return r;
      }
      return undefined;
    }
    if (u.k === 'ptr') u = under(u.elem);
    if (u.k === 'slice' || u.k === 'array') {
      // o array é copiado no início (semântica de range sobre array por valor)
      const src = under(xt).k === 'array' ? copy(x) : under(xt).k === 'ptr' ? deref(x) : x;
      const sl = src as Obj | null;
      const len = !sl ? 0 : sl.k === 'slice' ? sl.len : (sl as { a: V[] }).a.length;
      for (let i = 0; i < len; i++) {
        const v = !sl ? null : sl.k === 'slice' ? sl.a[sl.off + i]! : (sl as { a: V[] }).a[i]!;
        const r = handle(yield* body(BigInt(i), st.value ? v : null));
        if (r !== 'go') return r;
      }
      return undefined;
    }
    if (u.k === 'map') {
      const m = x as Extract<Obj, { k: 'map' }> | null;
      if (!m) return undefined;
      // ordem de inserção; entradas removidas durante o laço não aparecem, novas não são visitadas
      const keys = [...m.m.keys()];
      for (const key of keys) {
        const hit = m.m.get(key);
        if (!hit) continue;
        const r = handle(yield* body(hit[0], hit[1]));
        if (r !== 'go') return r;
      }
      return undefined;
    }
    if (u.k === 'chan') {
      const c = x as Chan | null;
      for (;;) {
        const [v, ok] = yield* recv(c, u.elem);
        if (!ok) return undefined;
        const r = handle(yield* body(v, null));
        if (r !== 'go') return r;
      }
    }
    return undefined;
  }
  function* switchStmt(st: Extract<Stmt, { tag: 'switch' }>, _: null): Work<Flow> {
    void _;
    const saved = scope();
    try {
      if (st.init) yield* stmt(st.init);
      const tag = st.value ? yield* value(st.value) : true;
      const t = st.value ? tOf(st.value) : T.bool;
      let chosen = -1;
      outer: for (let i = 0; i < st.cases.length; i++) {
        for (const x of st.cases[i]!.exprs ?? []) {
          const v = yield* value(x);
          yield* work();
          const xt = tOf(x);
          const same = isInterface(xt) && !isInterface(t) ? equal(box(t, tag), v, xt) : equal(tag, v, t);
          if (same) {
            chosen = i;
            break outer;
          }
        }
      }
      if (chosen < 0) chosen = st.cases.findIndex((c) => !c.exprs);
      if (chosen < 0) return undefined;
      for (let i = chosen; i < st.cases.length; i++) {
        const flow = yield* caseBody(st.cases[i]!);
        if (flow?.t === 'fallthrough') continue;
        return breakOut(flow, st);
      }
      return undefined;
    } finally {
      restore(saved);
    }
  }
  function breakOut(flow: Flow, st: Stmt): Flow {
    if (flow?.t === 'break' && (!flow.label || flow.label === labels.get(st))) return undefined;
    return flow;
  }
  function* caseBody(c: CaseClause | { body: Stmt[] }): Work<Flow> {
    return yield* blockScoped(c.body);
  }
  function* typeSwitch(st: Extract<Stmt, { tag: 'typeswitch' }>, _: null): Work<Flow> {
    void _;
    const saved = scope();
    try {
      if (st.init) yield* stmt(st.init);
      const v = (yield* value(st.x)) as Extract<Obj, { k: 'iface' }> | null;
      yield* work();
      let chosen = -1;
      for (let i = 0; i < st.cases.length && chosen < 0; i++)
        for (const te of st.cases[i]!.types ?? []) {
          if (te === null ? v === null : matches(v, model.typeOf.get(te)!)) {
            chosen = i;
            break;
          }
        }
      if (chosen < 0) chosen = st.cases.findIndex((c) => !c.types);
      if (chosen < 0) return undefined;
      const c = st.cases[chosen]!;
      const bind = model.typeCaseVars.get(c);
      const inner = scope();
      try {
        if (bind) {
          const single =
            c.types && c.types.length === 1 && c.types[0] !== null ? model.typeOf.get(c.types[0]!)! : null;
          frame().env.set(bind, newCell(single && !isInterface(single) ? v!.v : v));
        }
        return breakOut(yield* block(c.body), st);
      } finally {
        restore(inner);
      }
    } finally {
      restore(saved);
    }
  }
  function* selectStmt(st: Extract<Stmt, { tag: 'select' }>, _: null): Work<Flow> {
    void _;
    // avalia canais e valores uma vez, na ordem do código
    type Ready = { i: number; kind: 'send' | 'recv'; c: Chan | null; v?: V; elem?: Type };
    const cases: Ready[] = [];
    for (let i = 0; i < st.cases.length; i++) {
      const comm = st.cases[i]!.comm;
      if (!comm) continue;
      if (comm.tag === 'send') {
        const c = (yield* value(comm.ch)) as Chan | null;
        cases.push({ i, kind: 'send', c, v: yield* value(comm.value) });
      } else {
        const recvExpr = (comm.tag === 'expr' ? comm.x : (comm as { rhs: Expr[] }).rhs[0]!) as Extract<
          Expr,
          { tag: 'unary' }
        >;
        const inner =
          recvExpr.tag === 'unary'
            ? recvExpr
            : ((recvExpr as unknown as { x: Expr }).x as Extract<Expr, { tag: 'unary' }>);
        const c = (yield* value(inner.x)) as Chan | null;
        cases.push({ i, kind: 'recv', c, elem: (under(tOf(inner.x)) as { elem: Type }).elem });
      }
    }
    yield* work();
    const def = st.cases.findIndex((c) => !c.comm);
    let registered = false;
    try {
      for (;;) {
        // regra determinística: o primeiro case pronto na ordem do código
        for (const r of cases) {
          if (r.kind === 'send' && canSend(r.c)) {
            yield* send(r.c, r.v!);
            return breakOut(yield* blockScoped(st.cases[r.i]!.body), st);
          }
          if (r.kind === 'recv' && r.c) {
            const got = tryRecv(r.c, r.elem!);
            if (got) return breakOut(yield* commBody(st.cases[r.i]!, got), st);
          }
        }
        if (def >= 0) return breakOut(yield* blockScoped(st.cases[def]!.body), st);
        if (!registered) {
          for (const r of cases) if (r.kind === 'recv' && r.c) r.c.waiting++;
          registered = true;
          progress++;
        }
        yield BLOCK;
      }
    } finally {
      if (registered) for (const r of cases) if (r.kind === 'recv' && r.c) r.c.waiting--;
    }
  }
  function* commBody(c: Extract<Stmt, { tag: 'select' }>['cases'][number], got: [V, boolean]): Work<Flow> {
    const saved = scope();
    try {
      const comm = c.comm!;
      if (comm.tag === 'define') {
        const vars = model.vars.get(comm) ?? [];
        vars.forEach((v, i) => v && frame().env.set(v, newCell(got[i]!)));
      } else if (comm.tag === 'assign') yield* assignValues(comm.lhs, got.slice(0, comm.lhs.length));
      return yield* block(c.body);
    } finally {
      restore(saved);
    }
  }

  /** Avalia função e argumentos agora; devolve a chamada adiada. */
  function* prepare(c: Extract<Expr, { tag: 'call' }>): Work<(owner?: Frame) => Work<void>> {
    const info = model.calls.get(c)!;
    if (info.k === 'builtin') {
      const args: V[] = [];
      for (const a of c.args) args.push(yield* value(a));
      // eslint-disable-next-line require-yield -- builtins adiados não suspendem, mas o defer espera um gerador.
      return function* (owner?: Frame) {
        // builtins adiados: reexecuta com valores já avaliados
        if (info.name === 'recover') {
          void owner;
          return;
        }
        if (info.name === 'panic') throw new GoPanic(args[0] ?? null);
        if (info.name === 'close') {
          const ch = args[0] as Chan | null;
          if (!ch) runtimeError('close of nil channel');
          if (ch!.closed) runtimeError('close of closed channel');
          ch!.closed = true;
          progress++;
        }
        if (info.name === 'delete')
          (args[0] as Extract<Obj, { k: 'map' }> | null)?.m.delete(
            keyOf(args[1]!, (under(tOf(c.args[0]!)) as { key: Type }).key),
          );
      };
    }
    if (info.k === 'host') {
      return function* () {
        yield* hostCall(c, info);
      };
    }
    if (info.k === 'conv')
      throw new ScriptError({
        kind: 'internal',
        message: 'Conversão adiada.',
        line: c.line,
        column: c.column,
      });
    const fn = yield* value(c.fn);
    const args = yield* callArgs(c, under(tOf(c.fn)) as FuncType);
    const site = { line: c.line, column: c.column, start: c.start, end: c.end };
    return function* (owner?: Frame) {
      if (owner && obj(fn) && fn.k === 'func') {
        const f = fn;
        if ('tag' in f.fn && f.fn.tag === 'funclit') {
          yield* invoke(f.fn, f.fn.body, f.env, null, args, 'func literal', owner);
          return;
        }
        const decl = f.fn as FuncDecl;
        yield* invoke(decl, decl.body, f.env, f.method ? (f.recv ?? null) : null, args, decl.name, owner);
        return;
      }
      yield* callValue(fn, args, site);
    };
  }

  // ---------- goroutines ----------
  function spawn(run: () => Work<void>) {
    if (goroutines.length >= GO_LIMITS.goroutines)
      throw new HostError(`Limite de ${GO_LIMITS.goroutines} goroutines.`);
    const g: Goroutine = { id: ++stats.goroutines, frames: [], gen: null!, done: false };
    const parent = cur;
    g.frames.push({
      name: `goroutine ${g.id}`,
      env: new Map(),
      results: [],
      defers: [],
      pos,
      callLine: pos.line,
      code: g,
    });
    g.gen = (function* () {
      yield* run();
    })();
    void parent;
    goroutines.push(g);
    allocate(4);
    progress++;
  }
  function* initGlobals(): Work<void> {
    for (const { spec, vars } of model.globals) {
      const vals = spec.values.length
        ? yield* values(spec.values, vars.length)
        : vars.map((v) => (v ? zero(v.type) : null));
      vars.forEach((v, i) => v && globals.set(v, newCell(vals[i]!)));
      for (const v of vars) if (v && !globals.has(v)) globals.set(v, { v: zero(v.type) });
    }
  }
  function* scheduler(): Generator<Step, void, void> {
    mainG = { id: 0, frames: [], gen: null!, done: false };
    mainG.frames.push({
      name: 'main',
      env: new Map(),
      results: [],
      defers: [],
      pos,
      callLine: 1,
      code: mainG,
    });
    mainG.gen = (function* () {
      yield* initGlobals();
      const main = model.main;
      yield* invoke(main, main.body, new Map(), null, [], 'main');
    })();
    goroutines.push(mainG);
    let streak = 0,
      lastProgress = progress,
      index = 0;
    while (!mainG.done) {
      if (index >= goroutines.length) index = 0;
      const g = goroutines[index]!;
      cur = g;
      const r = g.gen.next();
      if (r.done) {
        g.done = true;
        goroutines.splice(index, 1);
        progress++;
        if (g === mainG) break;
        continue;
      }
      const signal = r.value;
      if (signal === BLOCK || signal === PREEMPT) {
        if (signal === BLOCK) {
          if (progress !== lastProgress) {
            lastProgress = progress;
            streak = 0;
          }
          if (++streak > goroutines.length * 2) {
            cur = mainG;
            throw new HostError('fatal error: all goroutines are asleep - deadlock!');
          }
        } else streak = 0;
        index++;
        continue;
      }
      streak = 0;
      yield signal as Step;
    }
    cur = mainG;
    yield* flushOut();
  }
  function* flushOut(): Generator<Step, void, void> {
    if (workUnits) {
      workUnits = 0;
      if (meter) meter.computeTicks++;
      yield { line: pos.line, column: pos.column, ticks: 1 };
    }
    if (pendingText) host.print(pendingText);
    pendingText = '';
  }

  const stack = (): FrameView[] =>
    cur.frames.slice(1).map((f) => ({ fn: f.name, line: f.pos.line, callLine: f.callLine, args: [] }));
  function visible(f: Frame): [string, V, Type][] {
    const out = new Map<string, [V, Type]>();
    for (const [v, c] of globals) out.set(v.name, [c.v, v.type]);
    for (const [v, c] of f.env) out.set(v.name, [c.v, v.type]);
    return [...out].map(([n, [v, t]]) => [n, v, t]);
  }
  function release() {
    for (const g of goroutines) g.frames.length = 0;
    goroutines.length = 0;
    globals.clear();
    pendingText = '';
    probe = null;
  }
  const generator = scheduler();
  const describePanic = (p: GoPanic): string =>
    p.runtime ? `panic: ${String(p.value)}` : `panic: ${p.message ?? quickText(p.value, null)}`;
  return {
    stats,
    next() {
      if (cancelled) return { done: true, value: undefined };
      try {
        return generator.next();
      } catch (error) {
        errors ??= stack();
        release();
        cancelled = true;
        if (error instanceof GoPanic)
          throw new ScriptError({
            kind: 'runtime',
            message: describePanic(error),
            line: pos.line,
            column: pos.column,
          });
        if (error instanceof HostError)
          throw new ScriptError({
            kind: 'runtime',
            message: error.message,
            line: pos.line,
            column: pos.column,
          });
        throw error;
      }
    },
    cancel() {
      cancelled = true;
      probe = null;
      generator.return(undefined);
      release();
    },
    setMeter(value) {
      meter = value;
    },
    setProbe(value) {
      probe = value;
    },
    depth: () => Math.max(cur.frames.length - 1, 0),
    stack,
    errorStack: () => errors ?? stack(),
    callNames: () => stack().map((f) => f.fn),
    inspect: () =>
      cur.frames.slice(1).map((f) => ({
        name: f.name,
        vars: visible(f)
          .slice(0, 40)
          .map(([n, v, t]) => [n, inspectGo(v, t).text] as [string, string]),
      })),
    frameValues(index) {
      const f = cur.frames[index + 1];
      return (
        f &&
        visible(f)
          .slice(0, 40)
          .map(([n, v, t]) => [n, inspectGo(v, t)] as [string, ValueNode])
      );
    },
    result(name) {
      for (const [v, c] of globals) if (v.name === name) return encode(c.v, v.type, { nodes: 0 });
      return undefined;
    },
    storedPositions() {
      const found = new Set<string>();
      const check = (v: V) => {
        const xs = obj(v) && (v.k === 'slice' || v.k === 'array') ? items(v) : null;
        if (xs && xs.length === 2 && xs.every((x) => typeof x === 'bigint')) found.add(xs.join(','));
      };
      for (const g of goroutines) for (const f of g.frames) for (const c of f.env.values()) check(c.v);
      return found;
    },
    observe(node, budget) {
      const f = cur.frames.at(-1);
      if (!f || cur.frames.length < 2) throw new HostError('Sem escopo Go ativo.');
      const vars = new Map(visible(f).map(([n, v]) => [n, v]));
      const evaluate = (e: Expr): V => {
        if (--budget < 0) throw new HostError('Orçamento de Watch excedido.');
        switch (e.tag) {
          case 'paren':
            return evaluate(e.x);
          case 'lit':
            if (e.kind === 'int') return BigInt(e.raw.replace(/_/g, ''));
            if (e.kind === 'float') return Number(e.raw);
            if (e.kind === 'char') return BigInt(e.text!);
            return e.text!;
          case 'ident':
            if (e.name === 'true' || e.name === 'false') return e.name === 'true';
            if (e.name === 'nil') return null;
            if (vars.has(e.name)) {
              const v = vars.get(e.name)!;
              return obj(v) && v.k === 'iface' ? v.v : v;
            }
            throw new HostError(`${e.name} não está visível.`);
          case 'unary': {
            const x = evaluate(e.x);
            if (e.op === '!') return !x;
            if (e.op === '-') return typeof x === 'bigint' ? -x : -(x as number);
            break;
          }
          case 'binary': {
            const a = evaluate(e.l);
            if (e.op === '&&') return a === true && evaluate(e.r) === true;
            if (e.op === '||') return a === true || evaluate(e.r) === true;
            let b2 = evaluate(e.r);
            let a2 = a;
            if (typeof a2 === 'bigint' && typeof b2 === 'number') a2 = Number(a2);
            if (typeof b2 === 'bigint' && typeof a2 === 'number') b2 = Number(b2);
            const t =
              typeof a2 === 'bigint'
                ? T.int
                : typeof a2 === 'number'
                  ? T.float64
                  : typeof a2 === 'string'
                    ? T.string
                    : T.bool;
            if (typeof a2 !== typeof b2 && !['==', '!='].includes(e.op))
              throw new HostError('Tipos diferentes no Watch.');
            return arith(e.op, a2, b2, t, t);
          }
        }
        throw new HostError('Watch Go aceita apenas variáveis, literais e operadores sem efeitos.');
      };
      return evaluate(node);
    },
  };
}
