/** VM cooperativa Rust 2021: memória virtual isolada, Drop determinístico (LIFO), custos rust-ast-1 e depurador. */
import type { BoundaryValue } from '../boundaryValue';
import {
  HostError,
  type ExecutionMeter,
  type FrameView,
  type Probe,
  type RuntimeExecution,
  type RuntimeHost,
  type RuntimeStep,
  type ScopeView,
  type ValueNode,
} from '../runtime';
import { ScriptError } from '../types';
import type { BlockExpr, Expr, Pat } from './ast';
import type { FuncEntry, Model } from './checker';
import { apiTy, DIRECTIONS } from './prelude';
import { intRange, type Ty } from './types';

export type RustHost = RuntimeHost<BoundaryValue | undefined>;
export type RustExecution = RuntimeExecution<BoundaryValue | undefined> & {
  readonly stats: { userCalls: number; allocations: number; readonly leaks: number };
  result(name: string): BoundaryValue | undefined;
  storedPositions(): Set<string>;
  observe(expr: Expr, budget: number): RVal;
  frameValues(index: number): [string, ValueNode][] | undefined;
};

export interface Slot {
  value: RVal;
  alive: boolean;
  moved: boolean;
}

export type RVal =
  | { k: 'unit' }
  | { k: 'bool'; v: boolean }
  | { k: 'int'; v: number; ty?: string }
  | { k: 'float'; v: number }
  | { k: 'char'; v: string }
  | { k: 'str'; v: string; owned: boolean }
  | { k: 'tuple'; elems: RVal[] }
  | { k: 'vec'; elems: RVal[]; isArray?: boolean }
  | { k: 'slice'; source: RVal[]; start: number; end: number }
  | { k: 'map'; entries: [RVal, RVal][]; btree?: boolean }
  | { k: 'set'; items: RVal[]; btree?: boolean }
  | { k: 'option'; some: RVal | null }
  | { k: 'result'; ok: boolean; val: RVal }
  | { k: 'box'; slot: Slot }
  | { k: 'ref'; mut: boolean; slot: Slot; field?: string; index?: number }
  | { k: 'struct'; name: string; fields: Map<string, RVal> }
  | { k: 'enum'; name: string; variant: string; api?: string; fields: RVal[]; named?: Map<string, RVal> }
  | { k: 'range'; lo: number; hi: number; inclusive: boolean }
  | { k: 'iter'; items: RVal[] }
  | { k: 'closure'; expr: Extract<Expr, { tag: 'closure' }>; env: Map<string, Slot> }
  | { k: 'fn'; name: string }
  | { k: 'value'; raw: BoundaryValue };

const UNIT: RVal = { k: 'unit' };
const LIMITS = { frames: 48, collection: 100_000, boxes: 10_000, text: 2_000 } as const;
const UNITS_PER_TICK = 4;

class ControlSignal {
  constructor(
    public readonly kind: 'return' | 'break' | 'continue',
    public readonly value: RVal = UNIT,
    public readonly label?: string,
  ) {}
}

function runtimeError(message: string, line: number, column: number): never {
  throw new ScriptError({ kind: 'runtime', message, line, column });
}

function deref(v: RVal, line: number, col: number): RVal {
  let cur = v;
  while (cur.k === 'ref' || cur.k === 'box') {
    if (!cur.slot.alive) runtimeError('Referência inválida: memória virtual já liberada.', line, col);
    if (cur.k === 'box') {
      cur = cur.slot.value;
      continue;
    }
    let inner = cur.slot.value;
    while (inner.k === 'ref' || inner.k === 'box') {
      if (!inner.slot.alive) runtimeError('Referência inválida: memória virtual já liberada.', line, col);
      inner = inner.slot.value;
    }
    if (cur.field !== undefined) {
      if (inner.k === 'struct') inner = inner.fields.get(cur.field) ?? UNIT;
      else if (inner.k === 'tuple') inner = inner.elems[parseInt(cur.field, 10)] ?? UNIT;
    } else if (cur.index !== undefined) {
      if (inner.k === 'vec') inner = inner.elems[cur.index] ?? UNIT;
    }
    cur = inner;
  }
  return cur;
}

function deepClone(v: RVal, trackBox?: () => void): RVal {
  switch (v.k) {
    case 'unit':
    case 'bool':
    case 'int':
    case 'float':
    case 'char':
    case 'fn':
    case 'range':
    case 'ref':
      return { ...v };
    case 'str':
      return { k: 'str', v: v.v, owned: true };
    case 'tuple':
      return { k: 'tuple', elems: v.elems.map((e) => deepClone(e, trackBox)) };
    case 'vec':
      return { k: 'vec', elems: v.elems.map((e) => deepClone(e, trackBox)), isArray: v.isArray };
    case 'slice':
      return { k: 'vec', elems: v.source.slice(v.start, v.end).map((e) => deepClone(e, trackBox)) };
    case 'map':
      return {
        k: 'map',
        entries: v.entries.map(([k, val]) => [deepClone(k, trackBox), deepClone(val, trackBox)]),
        btree: v.btree,
      };
    case 'set':
      return { k: 'set', items: v.items.map((x) => deepClone(x, trackBox)), btree: v.btree };
    case 'option':
      return { k: 'option', some: v.some ? deepClone(v.some, trackBox) : null };
    case 'result':
      return { k: 'result', ok: v.ok, val: deepClone(v.val, trackBox) };
    case 'box': {
      trackBox?.();
      return { k: 'box', slot: { value: deepClone(v.slot.value, trackBox), alive: true, moved: false } };
    }
    case 'struct': {
      const fields = new Map<string, RVal>();
      for (const [fk, fv] of v.fields) fields.set(fk, deepClone(fv, trackBox));
      return { k: 'struct', name: v.name, fields };
    }
    case 'enum': {
      const named = v.named
        ? new Map([...v.named].map(([fk, fv]) => [fk, deepClone(fv, trackBox)]))
        : undefined;
      return {
        k: 'enum',
        name: v.name,
        variant: v.variant,
        api: v.api,
        fields: v.fields.map((f) => deepClone(f, trackBox)),
        named,
      };
    }
    case 'iter':
      return { k: 'iter', items: v.items.map((x) => deepClone(x, trackBox)) };
    case 'closure':
      return v;
    case 'value':
      return { k: 'value', raw: v.raw };
  }
}

export function rvalEq(a: RVal, b: RVal): boolean {
  const x = a.k === 'ref' || a.k === 'box' ? deref(a, 1, 1) : a;
  const y = b.k === 'ref' || b.k === 'box' ? deref(b, 1, 1) : b;
  if (x.k === 'int' && y.k === 'int') return x.v === y.v;
  if (x.k === 'float' && y.k === 'float') return x.v === y.v;
  if (x.k === 'bool' && y.k === 'bool') return x.v === y.v;
  if (x.k === 'char' && y.k === 'char') return x.v === y.v;
  if (x.k === 'str' && y.k === 'str') return x.v === y.v;
  if (x.k === 'unit' && y.k === 'unit') return true;
  if (x.k === 'option' && y.k === 'option') {
    if (!x.some && !y.some) return true;
    if (!x.some || !y.some) return false;
    return rvalEq(x.some, y.some);
  }
  if (x.k === 'result' && y.k === 'result') return x.ok === y.ok && rvalEq(x.val, y.val);
  if (x.k === 'tuple' && y.k === 'tuple')
    return x.elems.length === y.elems.length && x.elems.every((e, i) => rvalEq(e, y.elems[i]!));
  if ((x.k === 'vec' || x.k === 'slice') && (y.k === 'vec' || y.k === 'slice')) {
    const ax = x.k === 'vec' ? x.elems : x.source.slice(x.start, x.end);
    const ay = y.k === 'vec' ? y.elems : y.source.slice(y.start, y.end);
    return ax.length === ay.length && ax.every((e, i) => rvalEq(e, ay[i]!));
  }
  if (x.k === 'enum' && y.k === 'enum') {
    if (x.name !== y.name || x.variant !== y.variant) return false;
    if (x.fields.length !== y.fields.length) return false;
    if (!x.fields.every((f, i) => rvalEq(f, y.fields[i]!))) return false;
    if (x.named && y.named) {
      for (const [k, v] of x.named) if (!rvalEq(v, y.named.get(k) ?? UNIT)) return false;
    }
    return true;
  }
  if (x.k === 'struct' && y.k === 'struct') {
    if (x.name !== y.name || x.fields.size !== y.fields.size) return false;
    for (const [k, v] of x.fields) if (!rvalEq(v, y.fields.get(k) ?? UNIT)) return false;
    return true;
  }
  return false;
}

function rvalCmp(a: RVal, b: RVal): number {
  const x = a.k === 'ref' || a.k === 'box' ? deref(a, 1, 1) : a;
  const y = b.k === 'ref' || b.k === 'box' ? deref(b, 1, 1) : b;
  if ((x.k === 'int' || x.k === 'float') && (y.k === 'int' || y.k === 'float'))
    return x.v < y.v ? -1 : x.v > y.v ? 1 : 0;
  if (x.k === 'str' && y.k === 'str') return x.v < y.v ? -1 : x.v > y.v ? 1 : 0;
  if (x.k === 'char' && y.k === 'char') return x.v < y.v ? -1 : x.v > y.v ? 1 : 0;
  if (x.k === 'bool' && y.k === 'bool') return Number(x.v) - Number(y.v);
  if (x.k === 'tuple' && y.k === 'tuple') {
    for (let i = 0; i < Math.min(x.elems.length, y.elems.length); i++) {
      const c = rvalCmp(x.elems[i]!, y.elems[i]!);
      if (c !== 0) return c;
    }
    return x.elems.length - y.elems.length;
  }
  if (x.k === 'vec' && y.k === 'vec') {
    for (let i = 0; i < Math.min(x.elems.length, y.elems.length); i++) {
      const c = rvalCmp(x.elems[i]!, y.elems[i]!);
      if (c !== 0) return c;
    }
    return x.elems.length - y.elems.length;
  }
  return 0;
}

export function formatRVal(v: RVal, debug = false): string {
  switch (v.k) {
    case 'unit':
      return '()';
    case 'bool':
      return v.v ? 'true' : 'false';
    case 'int':
      return String(v.v);
    case 'float':
      return Number.isInteger(v.v) && debug ? `${v.v}.0` : String(v.v);
    case 'char':
      return debug ? `'${v.v}'` : v.v;
    case 'str':
      return debug ? JSON.stringify(v.v) : v.v;
    case 'ref':
      return v.slot.alive ? formatRVal(deref(v, 1, 1), debug) : '<freed>';
    case 'box':
      return v.slot.alive ? formatRVal(v.slot.value, debug) : '<freed>';
    case 'tuple':
      return `(${v.elems.map((e) => formatRVal(e, true)).join(', ')})`;
    case 'vec':
      return `[${v.elems.map((e) => formatRVal(e, true)).join(', ')}]`;
    case 'slice':
      return `[${v.source
        .slice(v.start, v.end)
        .map((e) => formatRVal(e, true))
        .join(', ')}]`;
    case 'map':
      return `{${v.entries.map(([k, val]) => `${formatRVal(k, true)}: ${formatRVal(val, true)}`).join(', ')}}`;
    case 'set':
      return `{${v.items.map((x) => formatRVal(x, true)).join(', ')}}`;
    case 'option':
      return v.some ? `Some(${formatRVal(v.some, true)})` : 'None';
    case 'result':
      return v.ok ? `Ok(${formatRVal(v.val, true)})` : `Err(${formatRVal(v.val, true)})`;
    case 'struct': {
      const fs = [...v.fields.entries()].map(([k, val]) => `${k}: ${formatRVal(val, true)}`).join(', ');
      return `${v.name} { ${fs} }`;
    }
    case 'enum': {
      if (v.fields.length) return `${v.variant}(${v.fields.map((f) => formatRVal(f, true)).join(', ')})`;
      if (v.named && v.named.size) {
        const fs = [...v.named.entries()].map(([k, val]) => `${k}: ${formatRVal(val, true)}`).join(', ');
        return `${v.variant} { ${fs} }`;
      }
      return v.variant;
    }
    case 'range':
      return `${v.lo}${v.inclusive ? '..=' : '..'}${v.hi}`;
    case 'iter':
      return `Iter(${v.items.length})`;
    case 'closure':
      return '<closure>';
    case 'fn':
      return `<fn ${v.name}>`;
    case 'value':
      return v.raw === null ? 'null' : typeof v.raw === 'object' ? JSON.stringify(v.raw) : String(v.raw);
  }
}

export function inspectRust(v: RVal): ValueNode {
  const d = v.k === 'ref' || v.k === 'box' ? (v.slot.alive ? deref(v, 1, 1) : UNIT) : v;
  switch (d.k) {
    case 'vec':
      return {
        type: 'Vec',
        text: formatRVal(d, true),
        size: d.elems.length,
        children: d.elems.slice(0, 32).map((e, i) => [String(i), inspectRust(e)]),
        truncated: d.elems.length > 32,
      };
    case 'map':
      return {
        type: 'HashMap',
        text: formatRVal(d, true),
        size: d.entries.length,
        children: d.entries.slice(0, 32).map(([k, val]) => [formatRVal(k), inspectRust(val)]),
        truncated: d.entries.length > 32,
      };
    case 'struct':
      return {
        type: d.name,
        text: formatRVal(d, true),
        size: d.fields.size,
        children: [...d.fields.entries()].map(([k, val]) => [k, inspectRust(val)]),
      };
    default:
      return { type: d.k, text: formatRVal(d, true) };
  }
}

function toBoundary(v: RVal, line: number, col: number): BoundaryValue {
  const d = deref(v, line, col);
  switch (d.k) {
    case 'unit':
      return null;
    case 'bool':
      return d.v;
    case 'int':
      return d.v;
    case 'float':
      return { kind: 'float', value: d.v };
    case 'char':
      return d.v;
    case 'str':
      return d.v;
    case 'option':
      return d.some ? toBoundary(d.some, line, col) : null;
    case 'enum':
      if (d.api) return { kind: 'enum', namespace: d.api, name: d.variant };
      return d.variant;
    case 'vec':
      return { kind: 'list', items: d.elems.map((e) => toBoundary(e, line, col)) };
    case 'slice':
      return { kind: 'list', items: d.source.slice(d.start, d.end).map((e) => toBoundary(e, line, col)) };
    case 'tuple':
      return { kind: 'tuple', items: d.elems.map((e) => toBoundary(e, line, col)) };
    case 'set':
      return { kind: 'set', items: d.items.map((e) => toBoundary(e, line, col)) };
    case 'map':
      return {
        kind: 'map',
        items: d.entries.map(([k, val]) => [toBoundary(k, line, col), toBoundary(val, line, col)]),
      };
    case 'value':
      return d.raw;
    default:
      return formatRVal(d);
  }
}

function fromBoundary(raw: BoundaryValue | undefined, ty: Ty, model: Model): RVal {
  if (ty.k === 'option') {
    if (raw === null || raw === undefined) return { k: 'option', some: null };
    return { k: 'option', some: fromBoundary(raw, ty.inner, model) };
  }
  if (ty.k === 'value') return { k: 'value', raw: raw ?? null };
  if (raw === null || raw === undefined) {
    if (ty.k === 'prim' && ty.p === 'unit') return UNIT;
    if (ty.k === 'vec') return { k: 'vec', elems: [] };
    if (ty.k === 'map') return { k: 'map', entries: [], btree: ty.btree };
    if (ty.k === 'set') return { k: 'set', items: [], btree: ty.btree };
    return { k: 'option', some: null };
  }
  if (typeof raw === 'boolean') return { k: 'bool', v: raw };
  if (typeof raw === 'number') {
    if (ty.k === 'prim' && (ty.p === 'f32' || ty.p === 'f64')) return { k: 'float', v: raw };
    return { k: 'int', v: Math.trunc(raw) };
  }
  if (typeof raw === 'string') return { k: 'str', v: raw, owned: true };
  if (raw.kind === 'float') return { k: 'float', v: raw.value };
  if (raw.kind === 'coordinate') {
    return {
      k: 'vec',
      elems: [
        { k: 'int', v: raw.x },
        { k: 'int', v: raw.y },
      ],
    };
  }
  if (raw.kind === 'enum') {
    const def = model.apiEnums.get(raw.namespace);
    return { k: 'enum', name: def?.name ?? raw.namespace, variant: raw.name, api: raw.namespace, fields: [] };
  }
  if (raw.kind === 'list' || raw.kind === 'tuple') {
    const inner = ty.k === 'vec' ? ty.inner : { k: 'value' as const };
    return { k: 'vec', elems: raw.items.map((it) => fromBoundary(it, inner, model)) };
  }
  if (raw.kind === 'set') {
    const inner = ty.k === 'set' ? ty.elem : { k: 'value' as const };
    return { k: 'set', items: raw.items.map((it) => fromBoundary(it, inner, model)) };
  }
  if (raw.kind === 'map') {
    const kt = ty.k === 'map' ? ty.key : { k: 'value' as const };
    const vt = ty.k === 'map' ? ty.val : { k: 'value' as const };
    return {
      k: 'map',
      entries: raw.items.map(([k, val]) => [fromBoundary(k, kt, model), fromBoundary(val, vt, model)]),
    };
  }
  return UNIT;
}

interface Frame {
  fn: string;
  line: number;
  callLine: number;
  scopes: Map<string, Slot>[];
  args: [string, string][];
}

export function executeRust(model: Model, host: RustHost, initialMeter?: ExecutionMeter): RustExecution {
  let cancelled = false;
  let meter = initialMeter;
  let probe: Probe | null = null;
  let unitAcc = 0;
  let liveBoxes = 0;
  let totalAllocations = 0;
  let userCalls = 0;
  let lastCallLine = 1;
  let lastCallCol = 1;
  const frames: Frame[] = [];
  let savedErrorStack: FrameView[] = [];
  const constCache = new Map<string, RVal>();
  const finalLocals = new Map<string, BoundaryValue>();

  const checkCancel = () => {
    if (cancelled) throw new HostError('Execução cancelada.');
  };

  const trackBox = () => {
    totalAllocations++;
    if (++liveBoxes > LIMITS.boxes)
      throw new HostError(`Limite de ${LIMITS.boxes} alocações vivas (Box) excedido.`);
  };

  function* charge(
    units: number,
    line: number,
    column: number,
  ): Generator<RuntimeStep<BoundaryValue | undefined>, void> {
    checkCancel();
    if (meter) meter.instructions += units;
    unitAcc += units;
    if (unitAcc >= UNITS_PER_TICK) {
      const ticks = Math.floor(unitAcc / UNITS_PER_TICK);
      unitAcc -= ticks * UNITS_PER_TICK;
      if (meter) meter.computeTicks += ticks;
      yield { line, column, ticks };
      checkCancel();
    }
  }

  function* maybePause(
    line: number,
    column: number,
  ): Generator<RuntimeStep<BoundaryValue | undefined>, void> {
    if (probe && probe.before(line, column, frames.length)) {
      yield { line, column, ticks: 0, pause: true };
      checkCancel();
    }
  }

  const curFrame = () => frames[frames.length - 1]!;
  const lookupSlot = (name: string): Slot | undefined => {
    const f = curFrame();
    if (!f) return undefined;
    for (let i = f.scopes.length - 1; i >= 0; i--) {
      const s = f.scopes[i]!.get(name);
      if (s) return s;
    }
    return undefined;
  };
  const declareSlot = (name: string, val: RVal): Slot => {
    const slot: Slot = { value: val, alive: true, moved: false };
    curFrame().scopes[curFrame().scopes.length - 1]!.set(name, slot);
    return slot;
  };

  /** Destruição determinística (Drop) em ordem LIFO. */
  function* dropValue(
    val: RVal,
    line: number,
    col: number,
  ): Generator<RuntimeStep<BoundaryValue | undefined>, void> {
    if (val.k === 'box') {
      if (val.slot.alive) {
        val.slot.alive = false;
        liveBoxes = Math.max(0, liveBoxes - 1);
        yield* dropValue(val.slot.value, line, col);
      }
      return;
    }
    if (val.k === 'struct') {
      const dropFn = model.methods.get(val.name)?.get('drop');
      if (dropFn && dropFn.traitName === 'Drop') {
        const tmpSlot: Slot = { value: val, alive: true, moved: false };
        yield* invokeFunc(dropFn, [{ k: 'ref', mut: true, slot: tmpSlot }], line, col);
        tmpSlot.alive = false;
      }
      for (const fv of val.fields.values()) yield* dropValue(fv, line, col);
      return;
    }
    if (val.k === 'enum') {
      const dropFn = model.methods.get(val.name)?.get('drop');
      if (dropFn && dropFn.traitName === 'Drop') {
        const tmpSlot: Slot = { value: val, alive: true, moved: false };
        yield* invokeFunc(dropFn, [{ k: 'ref', mut: true, slot: tmpSlot }], line, col);
        tmpSlot.alive = false;
      }
      for (const f of val.fields) yield* dropValue(f, line, col);
      if (val.named) for (const f of val.named.values()) yield* dropValue(f, line, col);
      return;
    }
    if (val.k === 'vec') {
      for (const el of val.elems) yield* dropValue(el, line, col);
      return;
    }
    if (val.k === 'tuple') {
      for (const el of val.elems) yield* dropValue(el, line, col);
      return;
    }
    if (val.k === 'option' && val.some) {
      yield* dropValue(val.some, line, col);
      return;
    }
    if (val.k === 'result') {
      yield* dropValue(val.val, line, col);
      return;
    }
  }

  function* popScope(line: number, col: number): Generator<RuntimeStep<BoundaryValue | undefined>, void> {
    const f = curFrame();
    const scope = f.scopes.pop();
    if (!scope) return;
    if (f.fn === 'main') {
      for (const [name, slot] of scope) {
        if (slot.alive && !slot.moved) {
          try {
            finalLocals.set(name, toBoundary(slot.value, line, col));
          } catch {
            // valores não serializáveis na fronteira são ignorados
          }
        }
      }
    }
    const entries = [...scope.values()].reverse(); // LIFO!
    for (const slot of entries) {
      if (slot.alive && !slot.moved) {
        slot.alive = false;
        yield* dropValue(slot.value, line, col);
      } else {
        slot.alive = false;
      }
    }
  }

  function matchPat(pat: Pat, val: RVal, binds: [string, RVal][], line: number, col: number): boolean {
    const d = pat.tag === 'ref' ? deref(val, line, col) : val;
    const u = d.k === 'ref' || d.k === 'box' ? deref(d, line, col) : d;
    switch (pat.tag) {
      case 'wild':
        return true;
      case 'ident':
        binds.push([
          pat.name,
          pat.ref ? { k: 'ref', mut: pat.mut, slot: { value: val, alive: true, moved: false } } : val,
        ]);
        return true;
      case 'ref':
        return matchPat(pat.inner, u, binds, line, col);
      case 'lit': {
        const lv = evalPureLit(pat.expr);
        return rvalEq(u, lv);
      }
      case 'range': {
        const lo = evalPureLit(pat.lo);
        const hi = evalPureLit(pat.hi);
        const c1 = rvalCmp(u, lo);
        const c2 = rvalCmp(u, hi);
        return c1 >= 0 && (pat.inclusive ? c2 <= 0 : c2 < 0);
      }
      case 'tuple':
        if (u.k !== 'tuple' || u.elems.length !== pat.elems.length) return false;
        return pat.elems.every((p, i) => matchPat(p, u.elems[i]!, binds, line, col));
      case 'or': {
        for (const alt of pat.alts) {
          const tmp: [string, RVal][] = [];
          if (matchPat(alt, val, tmp, line, col)) {
            binds.push(...tmp);
            return true;
          }
        }
        return false;
      }
      case 'path': {
        const last = pat.segments[pat.segments.length - 1]!;
        if (last === 'None') return u.k === 'option' && u.some === null;
        if (last === 'Some') {
          if (u.k !== 'option' || u.some === null) return false;
          return pat.args?.[0] ? matchPat(pat.args[0], u.some, binds, line, col) : true;
        }
        if (last === 'Ok') {
          if (u.k !== 'result' || !u.ok) return false;
          return pat.args?.[0] ? matchPat(pat.args[0], u.val, binds, line, col) : true;
        }
        if (last === 'Err') {
          if (u.k !== 'result' || u.ok) return false;
          return pat.args?.[0] ? matchPat(pat.args[0], u.val, binds, line, col) : true;
        }
        if (u.k === 'enum') {
          if (u.variant !== last) return false;
          if (pat.args) return pat.args.every((p, i) => matchPat(p, u.fields[i] ?? UNIT, binds, line, col));
          return true;
        }
        if (u.k === 'struct' && pat.args) {
          return pat.args.every((p, i) => matchPat(p, u.fields.get(String(i)) ?? UNIT, binds, line, col));
        }
        return false;
      }
      case 'struct': {
        const last = pat.segments[pat.segments.length - 1]!;
        if (u.k === 'struct') {
          for (const f of pat.fields) {
            if (!matchPat(f.pat, u.fields.get(f.name) ?? UNIT, binds, line, col)) return false;
          }
          return true;
        }
        if (u.k === 'enum' && u.variant === last && u.named) {
          for (const f of pat.fields) {
            if (!matchPat(f.pat, u.named.get(f.name) ?? UNIT, binds, line, col)) return false;
          }
          return true;
        }
        return false;
      }
    }
  }

  function evalPureLit(expr: Expr): RVal {
    if (expr.tag === 'int') return { k: 'int', v: expr.value };
    if (expr.tag === 'float') return { k: 'float', v: expr.value };
    if (expr.tag === 'bool') return { k: 'bool', v: expr.value };
    if (expr.tag === 'char') return { k: 'char', v: expr.value };
    if (expr.tag === 'str') return { k: 'str', v: expr.value, owned: false };
    if (expr.tag === 'unary' && expr.op === '-') {
      const inner = evalPureLit(expr.expr);
      if (inner.k === 'int') return { k: 'int', v: -inner.v };
      if (inner.k === 'float') return { k: 'float', v: -inner.v };
    }
    return UNIT;
  }

  function* evalBlock(block: BlockExpr): Generator<RuntimeStep<BoundaryValue | undefined>, RVal> {
    curFrame().scopes.push(new Map());
    let ret: RVal = UNIT;
    let signal: unknown = null;
    try {
      for (const s of block.stmts) {
        curFrame().line = s.line;
        yield* maybePause(s.line, s.column);
        if (s.tag === 'let') {
          yield* charge(1, s.line, s.column);
          const v = s.init ? yield* evalExpr(s.init) : UNIT;
          const binds: [string, RVal][] = [];
          matchPat(s.pat, v, binds, s.line, s.column);
          for (const [bn, bv] of binds) declareSlot(bn, bv);
        } else if (s.tag === 'expr') {
          yield* charge(1, s.line, s.column);
          yield* evalExpr(s.expr);
        }
      }
      if (block.tail) {
        curFrame().line = block.tail.line;
        ret = yield* evalExpr(block.tail);
      }
    } catch (e) {
      signal = e;
    }
    yield* popScope(block.line, block.column);
    if (signal) throw signal;
    return ret;
  }

  function* invokeFunc(
    entry: FuncEntry,
    args: RVal[],
    callLine: number,
    callCol: number,
  ): Generator<RuntimeStep<BoundaryValue | undefined>, RVal> {
    const fn = entry.item;
    if (!fn.body) runtimeError(`Função '${fn.name}' sem corpo.`, callLine, callCol);
    if (frames.length >= LIMITS.frames)
      throw new HostError(`Limite de recursão (${LIMITS.frames} frames) excedido.`);
    if (host.recursion && !host.recursion() && frames.some((f) => f.fn === fn.name))
      throw new ScriptError({
        kind: 'locked',
        message: 'Recursão exige o conhecimento recursion.',
        line: callLine,
        column: callCol,
      });

    if (fn.name !== 'main') {
      userCalls++;
      yield* charge(2, callLine, callCol);
    }
    const argView: [string, string][] = fn.params.map((p, i) => [
      p.pat.tag === 'ident' ? p.pat.name : `p${i}`,
      formatRVal(args[i] ?? UNIT, true),
    ]);
    frames.push({ fn: fn.name, line: fn.line, callLine, scopes: [new Map()], args: argView });
    probe?.enter?.(fn.name, callLine);

    fn.params.forEach((p, i) => {
      const binds: [string, RVal][] = [];
      matchPat(p.pat, args[i] ?? UNIT, binds, p.line, p.column);
      for (const [bn, bv] of binds) declareSlot(bn, bv);
    });

    let result: RVal = UNIT;
    let err: unknown = null;
    try {
      result = yield* evalBlock(fn.body);
    } catch (e) {
      if (e instanceof ControlSignal && e.kind === 'return') {
        result = e.value;
      } else {
        err = e;
      }
    }
    // Pop parameter scope (running Drop on by-value params)
    yield* popScope(fn.line, fn.column);
    probe?.leave?.(fn.name);
    frames.pop();
    if (err) throw err;
    return result;
  }

  function* invokeClosure(
    cl: Extract<RVal, { k: 'closure' }>,
    args: RVal[],
    line: number,
    col: number,
  ): Generator<RuntimeStep<BoundaryValue | undefined>, RVal> {
    if (frames.length >= LIMITS.frames)
      throw new HostError(`Limite de chamadas (${LIMITS.frames} frames) excedido.`);
    const capScope = new Map(cl.env);
    frames.push({
      fn: '<closure>',
      line: cl.expr.line,
      callLine: line,
      scopes: [capScope, new Map()],
      args: [],
    });
    cl.expr.params.forEach((p, i) => {
      const binds: [string, RVal][] = [];
      matchPat(p.pat, args[i] ?? UNIT, binds, p.pat.line, p.pat.column);
      for (const [bn, bv] of binds) declareSlot(bn, bv);
    });
    let res: RVal = UNIT;
    let err: unknown = null;
    try {
      res = yield* evalExpr(cl.expr.body);
    } catch (e) {
      if (e instanceof ControlSignal && e.kind === 'return') res = e.value;
      else err = e;
    }
    yield* popScope(line, col);
    frames.pop();
    if (err) throw err;
    return res;
  }

  function formatTemplate(fmt: string, args: RVal[]): string {
    let out = '';
    let idx = 0;
    for (let i = 0; i < fmt.length; i++) {
      const c = fmt[i]!;
      if (c === '{' && fmt[i + 1] === '{') {
        out += '{';
        i++;
      } else if (c === '}' && fmt[i + 1] === '}') {
        out += '}';
        i++;
      } else if (c === '{') {
        const end = fmt.indexOf('}', i + 1);
        if (end < 0) {
          out += c;
          continue;
        }
        const spec = fmt.slice(i + 1, end);
        i = end;
        const val = args[idx++] ?? UNIT;
        if (spec === ':?' || spec === ':#?') out += formatRVal(val, true);
        else if (spec.startsWith(':.')) {
          const prec = parseInt(spec.slice(2), 10);
          const d = deref(val, 1, 1);
          out +=
            (d.k === 'float' || d.k === 'int') && !Number.isNaN(prec) ? d.v.toFixed(prec) : formatRVal(val);
        } else out += formatRVal(val, false);
      } else {
        out += c;
      }
    }
    if (out.length > LIMITS.text) throw new HostError(`String excede o limite de ${LIMITS.text} caracteres.`);
    return out;
  }

  function* evalLValueRef(
    target: Expr,
    mut: boolean,
  ): Generator<RuntimeStep<BoundaryValue | undefined>, RVal> {
    if (target.tag === 'path' && target.segments.length === 1) {
      const slot = lookupSlot(target.segments[0]!.name);
      if (slot) return { k: 'ref', mut, slot };
    }
    if (target.tag === 'field' && target.recv.tag === 'path' && target.recv.segments.length === 1) {
      const slot = lookupSlot(target.recv.segments[0]!.name);
      if (slot) return { k: 'ref', mut, slot, field: target.name };
    }
    if (target.tag === 'index' && target.recv.tag === 'path' && target.recv.segments.length === 1) {
      const slot = lookupSlot(target.recv.segments[0]!.name);
      const idx = deref(yield* evalExpr(target.index), target.line, target.column);
      if (slot && idx.k === 'int') return { k: 'ref', mut, slot, index: idx.v };
    }
    // Temporário ou slice
    const val = yield* evalExpr(target);
    return { k: 'ref', mut, slot: { value: val, alive: true, moved: false } };
  }

  function* evalExpr(expr: Expr): Generator<RuntimeStep<BoundaryValue | undefined>, RVal> {
    switch (expr.tag) {
      case 'int':
        return { k: 'int', v: expr.value, ty: expr.suffix };
      case 'float':
        return { k: 'float', v: expr.value };
      case 'bool':
        return { k: 'bool', v: expr.value };
      case 'char':
        return { k: 'char', v: expr.value };
      case 'str':
        return { k: 'str', v: expr.value, owned: false };
      case 'paren':
        return yield* evalExpr(expr.expr);
      case 'block':
        return yield* evalBlock(expr);
      case 'path': {
        yield* charge(1, expr.line, expr.column);
        const segs = expr.segments;
        if (segs.length === 1) {
          const name = segs[0]!.name;
          const slot = lookupSlot(name);
          if (slot) {
            if (!slot.alive) runtimeError(`Variável '${name}' já liberada.`, expr.line, expr.column);
            return slot.value;
          }
          if (name === 'None') return { k: 'option', some: null };
          if (DIRECTIONS.includes(name))
            return { k: 'enum', name: 'Direction', variant: name, api: 'Direction', fields: [] };
          const c = model.consts.get(name);
          if (c) {
            if (!constCache.has(name)) constCache.set(name, yield* evalExpr(c.expr));
            return deepClone(constCache.get(name)!, trackBox);
          }
          const sd = model.structs.get(name);
          if (sd && sd.kind === 'unit') return { k: 'struct', name: sd.name, fields: new Map() };
          if (model.funcs.has(name)) return { k: 'fn', name };
          runtimeError(`Nome '${name}' não encontrado.`, expr.line, expr.column);
        }
        const full = segs.map((s) => s.name).join('::');
        const head = segs
          .slice(0, -1)
          .map((s) => s.name)
          .join('::');
        const tail = segs[segs.length - 1]!.name;
        if (tail === 'None' && (head === 'Option' || head === 'std::option::Option'))
          return { k: 'option', some: null };
        const ed = model.enums.get(head);
        if (ed) return { k: 'enum', name: ed.name, variant: tail, api: ed.api, fields: [] };
        if (head === 'i32' && tail === 'MAX') return { k: 'int', v: 2147483647 };
        if (head === 'i32' && tail === 'MIN') return { k: 'int', v: -2147483648 };
        if (head === 'i64' && tail === 'MAX') return { k: 'int', v: Number.MAX_SAFE_INTEGER };
        if (head === 'i64' && tail === 'MIN') return { k: 'int', v: Number.MIN_SAFE_INTEGER };
        if (head === 'usize' && tail === 'MAX') return { k: 'int', v: Number.MAX_SAFE_INTEGER };
        if (head === 'f64' && tail === 'INFINITY') return { k: 'float', v: Infinity };
        if (head === 'f64' && tail === 'NEG_INFINITY') return { k: 'float', v: -Infinity };
        if (model.consts.has(full)) {
          if (!constCache.has(full)) constCache.set(full, yield* evalExpr(model.consts.get(full)!.expr));
          return deepClone(constCache.get(full)!, trackBox);
        }
        if (model.funcs.has(full)) return { k: 'fn', name: full };
        return runtimeError(`Caminho '${full}' não encontrado.`, expr.line, expr.column);
      }
      case 'ref':
        yield* charge(1, expr.line, expr.column);
        return yield* evalLValueRef(expr.expr, expr.mut);
      case 'tuple': {
        yield* charge(1, expr.line, expr.column);
        if (expr.elems.length === 0) return UNIT;
        const elems: RVal[] = [];
        for (const e of expr.elems) elems.push(yield* evalExpr(e));
        return { k: 'tuple', elems };
      }
      case 'array': {
        yield* charge(1, expr.line, expr.column);
        if (expr.elems.length > LIMITS.collection) throw new HostError('Array excede o limite de tamanho.');
        const elems: RVal[] = [];
        for (const e of expr.elems) elems.push(yield* evalExpr(e));
        return { k: 'vec', elems, isArray: true };
      }
      case 'repeat': {
        yield* charge(1, expr.line, expr.column);
        const el = yield* evalExpr(expr.elem);
        const cnt = deref(yield* evalExpr(expr.count), expr.line, expr.column);
        const n = cnt.k === 'int' ? cnt.v : 0;
        if (n < 0 || n > LIMITS.collection)
          throw new HostError('Tamanho de array inválido ou excede o limite.');
        const elems: RVal[] = [];
        for (let i = 0; i < n; i++) elems.push(deepClone(el, trackBox));
        return { k: 'vec', elems, isArray: true };
      }
      case 'struct': {
        yield* charge(1, expr.line, expr.column);
        const full = expr.path.map((s) => s.name).join('::');
        if (expr.path.length >= 2) {
          const ename = expr.path
            .slice(0, -1)
            .map((s) => s.name)
            .join('::');
          const vname = expr.path[expr.path.length - 1]!.name;
          const ed = model.enums.get(ename);
          if (ed) {
            const named = new Map<string, RVal>();
            for (const f of expr.fields) named.set(f.name, yield* evalExpr(f.value));
            return { k: 'enum', name: ed.name, variant: vname, fields: [], named };
          }
        }
        const fields = new Map<string, RVal>();
        if (expr.base) {
          const bv = deref(yield* evalExpr(expr.base), expr.line, expr.column);
          if (bv.k === 'struct') for (const [k, v] of bv.fields) fields.set(k, v);
        }
        for (const f of expr.fields) fields.set(f.name, yield* evalExpr(f.value));
        return { k: 'struct', name: full, fields };
      }
      case 'unary': {
        yield* charge(1, expr.line, expr.column);
        const v = yield* evalExpr(expr.expr);
        if (expr.op === '*') {
          if (v.k === 'ref' || v.k === 'box') return deref(v, expr.line, expr.column);
          return v;
        }
        const d = deref(v, expr.line, expr.column);
        if (expr.op === '-') {
          if (d.k === 'int') return { k: 'int', v: -d.v };
          if (d.k === 'float') return { k: 'float', v: -d.v };
        }
        if (expr.op === '!') {
          if (d.k === 'bool') return { k: 'bool', v: !d.v };
          if (d.k === 'int') return { k: 'int', v: ~d.v };
        }
        return runtimeError(`Operador unário '${expr.op}' inválido.`, expr.line, expr.column);
      }
      case 'binary': {
        yield* charge(1, expr.line, expr.column);
        const op = expr.op;
        if (op === '&&') {
          const l = deref(yield* evalExpr(expr.left), expr.line, expr.column);
          if (l.k === 'bool' && !l.v) return { k: 'bool', v: false };
          const r = deref(yield* evalExpr(expr.right), expr.line, expr.column);
          return { k: 'bool', v: r.k === 'bool' && r.v };
        }
        if (op === '||') {
          const l = deref(yield* evalExpr(expr.left), expr.line, expr.column);
          if (l.k === 'bool' && l.v) return { k: 'bool', v: true };
          const r = deref(yield* evalExpr(expr.right), expr.line, expr.column);
          return { k: 'bool', v: r.k === 'bool' && r.v };
        }
        const l = deref(yield* evalExpr(expr.left), expr.line, expr.column);
        const r = deref(yield* evalExpr(expr.right), expr.line, expr.column);
        if (op === '==') return { k: 'bool', v: rvalEq(l, r) };
        if (op === '!=') return { k: 'bool', v: !rvalEq(l, r) };
        if (op === '<') return { k: 'bool', v: rvalCmp(l, r) < 0 };
        if (op === '<=') return { k: 'bool', v: rvalCmp(l, r) <= 0 };
        if (op === '>') return { k: 'bool', v: rvalCmp(l, r) > 0 };
        if (op === '>=') return { k: 'bool', v: rvalCmp(l, r) >= 0 };
        if (op === '+' && l.k === 'str' && r.k === 'str') {
          const s = l.v + r.v;
          if (s.length > LIMITS.text)
            throw new HostError(`String excede o limite de ${LIMITS.text} caracteres.`);
          return { k: 'str', v: s, owned: true };
        }
        if ((l.k === 'int' || l.k === 'float') && (r.k === 'int' || r.k === 'float')) {
          const isF = l.k === 'float' || r.k === 'float';
          let res: number;
          if (op === '+') res = l.v + r.v;
          else if (op === '-') res = l.v - r.v;
          else if (op === '*') res = l.v * r.v;
          else if (op === '/') {
            if (!isF && r.v === 0) runtimeError('Divisão por zero.', expr.line, expr.column);
            res = isF ? l.v / r.v : Math.trunc(l.v / r.v);
          } else if (op === '%') {
            if (!isF && r.v === 0) runtimeError('Resto da divisão por zero.', expr.line, expr.column);
            res = l.v % r.v;
          } else if (op === '&') res = l.v & r.v;
          else if (op === '|') res = l.v | r.v;
          else if (op === '^') res = l.v ^ r.v;
          else if (op === '<<') res = l.v << r.v;
          else if (op === '>>') res = l.v >> r.v;
          else runtimeError(`Operador '${op}' inválido.`, expr.line, expr.column);
          if (!isF && !Number.isSafeInteger(res))
            runtimeError('Estouro aritmético de inteiro.', expr.line, expr.column);
          return isF ? { k: 'float', v: res } : { k: 'int', v: res };
        }
        return runtimeError(`Operador '${op}' inválido para os operandos.`, expr.line, expr.column);
      }
      case 'cast': {
        yield* charge(1, expr.line, expr.column);
        const v = deref(yield* evalExpr(expr.expr), expr.line, expr.column);
        const ty = model.exprTypes.get(expr);
        if (ty?.k === 'prim') {
          if (ty.p === 'f32' || ty.p === 'f64') {
            if (v.k === 'int' || v.k === 'float') return { k: 'float', v: v.v };
          }
          if (ty.p === 'char' && v.k === 'int') return { k: 'char', v: String.fromCharCode(v.v) };
          const rng = intRange(ty.p);
          if (rng) {
            const enumDisc =
              v.k === 'enum'
                ? (model.enums.get(v.name)?.variants.find((x) => x.name === v.variant)?.discriminant ?? 0)
                : 0;
            const num =
              v.k === 'int'
                ? v.v
                : v.k === 'float'
                  ? Math.trunc(v.v)
                  : v.k === 'bool'
                    ? v.v
                      ? 1
                      : 0
                    : v.k === 'char'
                      ? v.v.charCodeAt(0)
                      : v.k === 'enum'
                        ? enumDisc
                        : 0;
            return { k: 'int', v: num, ty: ty.p };
          }
        }
        return v;
      }
      case 'range': {
        const lo = expr.lo
          ? deref(yield* evalExpr(expr.lo), expr.line, expr.column)
          : { k: 'int' as const, v: 0 };
        const hi = expr.hi
          ? deref(yield* evalExpr(expr.hi), expr.line, expr.column)
          : { k: 'int' as const, v: 0 };
        return {
          k: 'range',
          lo: lo.k === 'int' ? lo.v : 0,
          hi: hi.k === 'int' ? hi.v : 0,
          inclusive: expr.inclusive,
        };
      }
      case 'assign': {
        yield* charge(1, expr.line, expr.column);
        const rhs = yield* evalExpr(expr.value);
        const applyOp = (cur: RVal): RVal => {
          if (expr.op === '=') return rhs;
          const l = deref(cur, expr.line, expr.column);
          const r = deref(rhs, expr.line, expr.column);
          if ((l.k === 'int' || l.k === 'float') && (r.k === 'int' || r.k === 'float')) {
            const isF = l.k === 'float' || r.k === 'float';
            const op = expr.op.slice(0, -1);
            let res = l.v;
            if (op === '+') res = l.v + r.v;
            else if (op === '-') res = l.v - r.v;
            else if (op === '*') res = l.v * r.v;
            else if (op === '/') {
              if (!isF && r.v === 0) runtimeError('Divisão por zero.', expr.line, expr.column);
              res = isF ? l.v / r.v : Math.trunc(l.v / r.v);
            } else if (op === '%') {
              if (!isF && r.v === 0) runtimeError('Resto da divisão por zero.', expr.line, expr.column);
              res = l.v % r.v;
            } else if (op === '&') res = l.v & r.v;
            else if (op === '|') res = l.v | r.v;
            else if (op === '^') res = l.v ^ r.v;
            else if (op === '<<') res = l.v << r.v;
            else if (op === '>>') res = l.v >> r.v;
            return isF ? { k: 'float', v: res } : { k: 'int', v: res };
          }
          return rhs;
        };

        if (expr.target.tag === 'path' && expr.target.segments.length === 1) {
          const slot = lookupSlot(expr.target.segments[0]!.name);
          if (slot) {
            const next = applyOp(slot.value);
            if (expr.op === '=' && slot.alive && !slot.moved)
              yield* dropValue(slot.value, expr.line, expr.column);
            slot.value = next;
            slot.alive = true;
            slot.moved = false;
            return UNIT;
          }
        }
        if (expr.target.tag === 'unary' && expr.target.op === '*') {
          const rv = yield* evalExpr(expr.target.expr);
          if (rv.k === 'ref' || rv.k === 'box') {
            if (!rv.slot.alive) runtimeError('Escrita em referência inválida.', expr.line, expr.column);
            if (rv.k === 'ref' && rv.field !== undefined && rv.slot.value.k === 'struct') {
              rv.slot.value.fields.set(rv.field, applyOp(rv.slot.value.fields.get(rv.field) ?? UNIT));
            } else if (rv.k === 'ref' && rv.index !== undefined && rv.slot.value.k === 'vec') {
              rv.slot.value.elems[rv.index] = applyOp(rv.slot.value.elems[rv.index] ?? UNIT);
            } else {
              rv.slot.value = applyOp(rv.slot.value);
            }
            return UNIT;
          }
        }
        if (expr.target.tag === 'field') {
          const obj = deref(yield* evalExpr(expr.target.recv), expr.line, expr.column);
          if (obj.k === 'struct')
            obj.fields.set(expr.target.name, applyOp(obj.fields.get(expr.target.name) ?? UNIT));
          else if (obj.k === 'tuple') {
            const i = parseInt(expr.target.name, 10);
            obj.elems[i] = applyOp(obj.elems[i] ?? UNIT);
          }
          return UNIT;
        }
        if (expr.target.tag === 'index') {
          const obj = deref(yield* evalExpr(expr.target.recv), expr.line, expr.column);
          const idx = deref(yield* evalExpr(expr.target.index), expr.line, expr.column);
          if (obj.k === 'vec' && idx.k === 'int') {
            if (idx.v < 0 || idx.v >= obj.elems.length)
              runtimeError(
                `Índice ${idx.v} fora dos limites (tamanho ${obj.elems.length}).`,
                expr.line,
                expr.column,
              );
            obj.elems[idx.v] = applyOp(obj.elems[idx.v]!);
          }
          return UNIT;
        }
        return UNIT;
      }
      case 'field': {
        yield* charge(1, expr.line, expr.column);
        const obj = deref(yield* evalExpr(expr.recv), expr.line, expr.column);
        if (obj.k === 'struct') return obj.fields.get(expr.name) ?? UNIT;
        if (obj.k === 'tuple') return obj.elems[parseInt(expr.name, 10)] ?? UNIT;
        return runtimeError(`Acesso a campo '.${expr.name}' inválido.`, expr.line, expr.column);
      }
      case 'index': {
        yield* charge(1, expr.line, expr.column);
        const obj = deref(yield* evalExpr(expr.recv), expr.line, expr.column);
        const idx = deref(yield* evalExpr(expr.index), expr.line, expr.column);
        if (idx.k === 'range') {
          const arr =
            obj.k === 'vec' ? obj.elems : obj.k === 'slice' ? obj.source.slice(obj.start, obj.end) : null;
          if (arr) {
            const lo = expr.index.tag === 'range' && !expr.index.lo ? 0 : idx.lo;
            const hi =
              expr.index.tag === 'range' && !expr.index.hi ? arr.length : idx.inclusive ? idx.hi + 1 : idx.hi;
            if (lo < 0 || hi > arr.length || lo > hi)
              runtimeError(
                `Fatia ${lo}..${hi} fora dos limites (tamanho ${arr.length}).`,
                expr.line,
                expr.column,
              );
            return { k: 'slice', source: arr, start: lo, end: hi };
          }
          if (obj.k === 'str') {
            const lo = expr.index.tag === 'range' && !expr.index.lo ? 0 : idx.lo;
            const hi =
              expr.index.tag === 'range' && !expr.index.hi
                ? obj.v.length
                : idx.inclusive
                  ? idx.hi + 1
                  : idx.hi;
            if (lo < 0 || hi > obj.v.length || lo > hi)
              runtimeError(`Fatia de string ${lo}..${hi} fora dos limites.`, expr.line, expr.column);
            return { k: 'str', v: obj.v.slice(lo, hi), owned: false };
          }
        }
        if ((obj.k === 'vec' || obj.k === 'slice') && idx.k === 'int') {
          const len = obj.k === 'vec' ? obj.elems.length : obj.end - obj.start;
          if (idx.v < 0 || idx.v >= len)
            runtimeError(`Índice ${idx.v} fora dos limites (tamanho ${len}).`, expr.line, expr.column);
          return obj.k === 'vec' ? obj.elems[idx.v]! : obj.source[obj.start + idx.v]!;
        }
        if (obj.k === 'map') {
          const entry = obj.entries.find(([k]) => rvalEq(k, idx));
          if (!entry)
            runtimeError(`Chave ${formatRVal(idx, true)} não encontrada no HashMap.`, expr.line, expr.column);
          return entry[1];
        }
        return runtimeError('Indexação inválida.', expr.line, expr.column);
      }
      case 'try': {
        yield* charge(1, expr.line, expr.column);
        const v = deref(yield* evalExpr(expr.expr), expr.line, expr.column);
        if (v.k === 'option') {
          if (v.some === null) throw new ControlSignal('return', { k: 'option', some: null });
          return v.some;
        }
        if (v.k === 'result') {
          if (!v.ok) throw new ControlSignal('return', v);
          return v.val;
        }
        return v;
      }
      case 'call':
        return yield* evalCall(expr);
      case 'method':
        return yield* evalMethod(expr);
      case 'if': {
        yield* charge(1, expr.line, expr.column);
        const c = deref(yield* evalExpr(expr.cond), expr.line, expr.column);
        if (c.k === 'bool' && c.v) return yield* evalBlock(expr.then);
        if (expr.otherwise) return yield* evalExpr(expr.otherwise);
        return UNIT;
      }
      case 'if_let': {
        yield* charge(1, expr.line, expr.column);
        const v = yield* evalExpr(expr.expr);
        const binds: [string, RVal][] = [];
        if (matchPat(expr.pat, v, binds, expr.line, expr.column)) {
          curFrame().scopes.push(new Map());
          for (const [bn, bv] of binds) declareSlot(bn, bv);
          let res: RVal = UNIT;
          let err: unknown = null;
          try {
            res = yield* evalBlock(expr.then);
          } catch (e) {
            err = e;
          }
          yield* popScope(expr.line, expr.column);
          if (err) throw err;
          return res;
        }
        if (expr.otherwise) return yield* evalExpr(expr.otherwise);
        return UNIT;
      }
      case 'while': {
        while (true) {
          yield* charge(1, expr.line, expr.column);
          const c = deref(yield* evalExpr(expr.cond), expr.line, expr.column);
          if (!(c.k === 'bool' && c.v)) break;
          try {
            yield* evalBlock(expr.body);
          } catch (e) {
            if (e instanceof ControlSignal && e.kind === 'break' && (!e.label || e.label === expr.label))
              break;
            if (e instanceof ControlSignal && e.kind === 'continue' && (!e.label || e.label === expr.label))
              continue;
            throw e;
          }
        }
        return UNIT;
      }
      case 'while_let': {
        while (true) {
          yield* charge(1, expr.line, expr.column);
          const v = yield* evalExpr(expr.expr);
          const binds: [string, RVal][] = [];
          if (!matchPat(expr.pat, v, binds, expr.line, expr.column)) break;
          curFrame().scopes.push(new Map());
          for (const [bn, bv] of binds) declareSlot(bn, bv);
          let sig: unknown = null;
          try {
            yield* evalBlock(expr.body);
          } catch (e) {
            sig = e;
          }
          yield* popScope(expr.line, expr.column);
          if (
            sig instanceof ControlSignal &&
            sig.kind === 'break' &&
            (!sig.label || sig.label === expr.label)
          )
            break;
          if (
            sig instanceof ControlSignal &&
            sig.kind === 'continue' &&
            (!sig.label || sig.label === expr.label)
          )
            continue;
          if (sig) throw sig;
        }
        return UNIT;
      }
      case 'loop': {
        while (true) {
          yield* charge(1, expr.line, expr.column);
          try {
            yield* evalBlock(expr.body);
          } catch (e) {
            if (e instanceof ControlSignal && e.kind === 'break' && (!e.label || e.label === expr.label))
              return e.value;
            if (e instanceof ControlSignal && e.kind === 'continue' && (!e.label || e.label === expr.label))
              continue;
            throw e;
          }
        }
      }
      case 'for': {
        yield* charge(1, expr.line, expr.column);
        const iter = deref(yield* evalExpr(expr.iter), expr.line, expr.column);
        const items = materializeIter(iter, expr.line, expr.column);
        for (const item of items) {
          yield* charge(4, expr.line, expr.column);
          curFrame().scopes.push(new Map());
          const binds: [string, RVal][] = [];
          matchPat(expr.pat, item, binds, expr.line, expr.column);
          for (const [bn, bv] of binds) declareSlot(bn, bv);
          let sig: unknown = null;
          try {
            yield* evalBlock(expr.body);
          } catch (e) {
            sig = e;
          }
          yield* popScope(expr.line, expr.column);
          if (
            sig instanceof ControlSignal &&
            sig.kind === 'break' &&
            (!sig.label || sig.label === expr.label)
          )
            break;
          if (
            sig instanceof ControlSignal &&
            sig.kind === 'continue' &&
            (!sig.label || sig.label === expr.label)
          )
            continue;
          if (sig) throw sig;
        }
        return UNIT;
      }
      case 'match': {
        yield* charge(1, expr.line, expr.column);
        const scrut = yield* evalExpr(expr.scrutinee);
        for (const arm of expr.arms) {
          const binds: [string, RVal][] = [];
          if (!matchPat(arm.pat, scrut, binds, arm.line, arm.column)) continue;
          curFrame().scopes.push(new Map());
          for (const [bn, bv] of binds) declareSlot(bn, bv);
          let ok = true;
          let res: RVal = UNIT;
          let err: unknown = null;
          try {
            if (arm.guard) {
              const g = deref(yield* evalExpr(arm.guard), arm.line, arm.column);
              ok = g.k === 'bool' && g.v;
            }
            if (ok) res = yield* evalExpr(arm.body);
          } catch (e) {
            err = e;
          }
          yield* popScope(arm.line, arm.column);
          if (err) throw err;
          if (ok) return res;
        }
        return UNIT;
      }
      case 'closure': {
        const env = new Map<string, Slot>();
        for (const sc of curFrame().scopes)
          for (const [k, s] of sc)
            env.set(k, expr.move ? { value: deepClone(s.value, trackBox), alive: true, moved: false } : s);
        return { k: 'closure', expr, env };
      }
      case 'return': {
        const v = expr.value ? yield* evalExpr(expr.value) : UNIT;
        throw new ControlSignal('return', v);
      }
      case 'break': {
        const v = expr.value ? yield* evalExpr(expr.value) : UNIT;
        throw new ControlSignal('break', v, expr.label);
      }
      case 'continue':
        throw new ControlSignal('continue', UNIT, expr.label);
      case 'macro':
        return yield* evalMacro(expr);
    }
  }

  function materializeIter(iter: RVal, line: number, col: number): RVal[] {
    if (iter.k === 'range') {
      const end = iter.inclusive ? iter.hi + 1 : iter.hi;
      const len = Math.max(0, end - iter.lo);
      if (len > LIMITS.collection) throw new HostError('Intervalo excede o limite de iterações.');
      const out: RVal[] = [];
      for (let i = iter.lo; i < end; i++) out.push({ k: 'int', v: i });
      return out;
    }
    if (iter.k === 'vec') return [...iter.elems];
    if (iter.k === 'slice') return iter.source.slice(iter.start, iter.end);
    if (iter.k === 'iter') return [...iter.items];
    if (iter.k === 'set') return [...iter.items];
    if (iter.k === 'map') return iter.entries.map(([k, v]) => ({ k: 'tuple', elems: [k, v] }));
    runtimeError(`Tipo '${iter.k}' não é iterável.`, line, col);
  }

  function* evalCall(
    expr: Extract<Expr, { tag: 'call' }>,
  ): Generator<RuntimeStep<BoundaryValue | undefined>, RVal> {
    yield* charge(1, expr.line, expr.column);
    if (expr.callee.tag === 'path') {
      const segs = expr.callee.segments;
      const full = segs.map((s) => s.name).join('::');

      if (full === 'Some' || full === 'Option::Some')
        return { k: 'option', some: yield* evalExpr(expr.args[0]!) };
      if (full === 'Ok' || full === 'Result::Ok')
        return { k: 'result', ok: true, val: yield* evalExpr(expr.args[0]!) };
      if (full === 'Err' || full === 'Result::Err')
        return { k: 'result', ok: false, val: yield* evalExpr(expr.args[0]!) };
      if (full === 'drop' || full === 'std::mem::drop') {
        const arg = expr.args[0]!;
        if (arg.tag === 'path' && arg.segments.length === 1) {
          const slot = lookupSlot(arg.segments[0]!.name);
          if (slot && slot.alive && !slot.moved) {
            slot.moved = true;
            slot.alive = false;
            yield* dropValue(slot.value, expr.line, expr.column);
            return UNIT;
          }
        }
        const v = yield* evalExpr(arg);
        yield* dropValue(v, expr.line, expr.column);
        return UNIT;
      }
      if (full === 'String::new') return { k: 'str', v: '', owned: true };
      if (full === 'String::from') {
        const v = deref(yield* evalExpr(expr.args[0]!), expr.line, expr.column);
        return { k: 'str', v: v.k === 'str' ? v.v : formatRVal(v), owned: true };
      }
      if (full === 'Vec::new' || full === 'Vec::with_capacity') {
        if (expr.args[0]) yield* evalExpr(expr.args[0]!);
        return { k: 'vec', elems: [] };
      }
      if (full === 'Box::new') {
        trackBox();
        const v = yield* evalExpr(expr.args[0]!);
        return { k: 'box', slot: { value: v, alive: true, moved: false } };
      }
      if (full === 'HashMap::new' || full === 'BTreeMap::new')
        return { k: 'map', entries: [], btree: full.startsWith('BTree') };
      if (full === 'HashSet::new' || full === 'BTreeSet::new')
        return { k: 'set', items: [], btree: full.startsWith('BTree') };
      if (full === 'Value::null') return { k: 'value', raw: null };
      if (full === 'Value::from') {
        const v = yield* evalExpr(expr.args[0]!);
        return { k: 'value', raw: toBoundary(v, expr.line, expr.column) };
      }
      if (full === 'std::cmp::min' || full === 'std::cmp::max') {
        const a = yield* evalExpr(expr.args[0]!);
        const b = yield* evalExpr(expr.args[1]!);
        const c = rvalCmp(a, b);
        return full.endsWith('min') ? (c <= 0 ? a : b) : c >= 0 ? a : b;
      }

      // Host API call
      if (segs.length === 1) {
        const name = segs[0]!.name;
        if (model.hostSigs.has(name) && !model.funcs.has(name) && !lookupSlot(name)) {
          const bargs: BoundaryValue[] = [];
          for (const a of expr.args) bargs.push(toBoundary(yield* evalExpr(a), a.line, a.column));
          lastCallLine = expr.line;
          lastCallCol = expr.column;
          const reply = host.call(name, bargs);
          if (meter) {
            meter.apiCalls++;
            meter.gameplayTicks += reply.ticks;
          }
          if (reply.ticks > 0 || reply.wait) {
            yield { line: expr.line, column: expr.column, ticks: reply.ticks, wait: reply.wait };
            checkCancel();
          }
          const raw = reply.wait ? reply.wait.finish() : reply.value;
          const retTy =
            model.exprTypes.get(expr) ??
            apiTy(model.hostSigs.get(name)![0]!.result, 'result', model.apiEnums, name);
          return fromBoundary(raw, retTy, model);
        }
      }

      // Tuple struct constructor
      const sd = model.structs.get(full);
      if (sd && sd.kind === 'tuple') {
        const fields = new Map<string, RVal>();
        for (let i = 0; i < expr.args.length; i++) fields.set(String(i), yield* evalExpr(expr.args[i]!));
        return { k: 'struct', name: sd.name, fields };
      }

      // Enum tuple variant constructor or Associated method
      if (segs.length >= 2) {
        const ename = segs
          .slice(0, -1)
          .map((s) => s.name)
          .join('::');
        const vname = segs[segs.length - 1]!.name;
        const ed = model.enums.get(ename);
        if (ed) {
          const fields: RVal[] = [];
          for (const a of expr.args) fields.push(yield* evalExpr(a));
          return { k: 'enum', name: ed.name, variant: vname, api: ed.api, fields };
        }
        const m = model.methods.get(ename)?.get(vname);
        if (m) {
          const args: RVal[] = [];
          for (const a of expr.args) args.push(yield* evalExpr(a));
          return yield* invokeFunc(m, args, expr.line, expr.column);
        }
      }

      const fn = model.funcs.get(full);
      if (fn) {
        const args: RVal[] = [];
        for (const a of expr.args) args.push(yield* evalExpr(a));
        return yield* invokeFunc(fn, args, expr.line, expr.column);
      }
    }

    const callee = deref(yield* evalExpr(expr.callee), expr.line, expr.column);
    const args: RVal[] = [];
    for (const a of expr.args) args.push(yield* evalExpr(a));
    if (callee.k === 'closure') return yield* invokeClosure(callee, args, expr.line, expr.column);
    if (callee.k === 'fn') {
      const f = model.funcs.get(callee.name);
      if (f) return yield* invokeFunc(f, args, expr.line, expr.column);
    }
    runtimeError('Alvo de chamada inválido.', expr.line, expr.column);
  }

  function* evalMethod(
    expr: Extract<Expr, { tag: 'method' }>,
  ): Generator<RuntimeStep<BoundaryValue | undefined>, RVal> {
    yield* charge(1, expr.line, expr.column);
    const recvRef = yield* evalLValueRef(expr.recv, true);
    const base = deref(recvRef, expr.line, expr.column);
    const m = expr.name;

    // User impl method
    if (base.k === 'struct' || base.k === 'enum') {
      const um = model.methods.get(base.name)?.get(m);
      if (um) {
        const selfParam = um.item.params[0];
        const selfArg = selfParam?.selfKind === 'val' || selfParam?.selfKind === 'mutval' ? base : recvRef;
        const args: RVal[] = [selfArg];
        for (const a of expr.args) args.push(yield* evalExpr(a));
        return yield* invokeFunc(um, args, expr.line, expr.column);
      }
    }

    const args: RVal[] = [];
    for (const a of expr.args) args.push(yield* evalExpr(a));

    if (m === 'clone') return deepClone(base, trackBox);
    if (m === 'to_string' || m === 'to_owned') return { k: 'str', v: formatRVal(base), owned: true };

    // Option
    if (base.k === 'option') {
      if (m === 'is_some') return { k: 'bool', v: base.some !== null };
      if (m === 'is_none') return { k: 'bool', v: base.some === null };
      if (m === 'unwrap' || m === 'expect') {
        if (base.some === null)
          runtimeError(
            args[0] ? formatRVal(args[0]) : 'unwrap() chamado em Option::None.',
            expr.line,
            expr.column,
          );
        return base.some;
      }
      if (m === 'unwrap_or') return base.some ?? args[0]!;
      if (m === 'unwrap_or_else') {
        if (base.some !== null) return base.some;
        const cl = deref(args[0]!, expr.line, expr.column);
        return cl.k === 'closure' ? yield* invokeClosure(cl, [], expr.line, expr.column) : UNIT;
      }
      if (m === 'map') {
        if (base.some === null) return { k: 'option', some: null };
        const cl = deref(args[0]!, expr.line, expr.column);
        return {
          k: 'option',
          some:
            cl.k === 'closure' ? yield* invokeClosure(cl, [base.some], expr.line, expr.column) : base.some,
        };
      }
      if (m === 'and_then') {
        if (base.some === null) return { k: 'option', some: null };
        const cl = deref(args[0]!, expr.line, expr.column);
        return cl.k === 'closure'
          ? yield* invokeClosure(cl, [base.some], expr.line, expr.column)
          : { k: 'option', some: null };
      }
      if (m === 'as_ref')
        return {
          k: 'option',
          some: base.some
            ? { k: 'ref', mut: false, slot: { value: base.some, alive: true, moved: false } }
            : null,
        };
      if (m === 'ok_or')
        return base.some !== null
          ? { k: 'result', ok: true, val: base.some }
          : { k: 'result', ok: false, val: args[0]! };
    }

    // Result
    if (base.k === 'result') {
      if (m === 'is_ok') return { k: 'bool', v: base.ok };
      if (m === 'is_err') return { k: 'bool', v: !base.ok };
      if (m === 'unwrap' || m === 'expect') {
        if (!base.ok)
          runtimeError(
            args[0]
              ? `${formatRVal(args[0])}: ${formatRVal(base.val)}`
              : `unwrap() chamado em Err(${formatRVal(base.val, true)}).`,
            expr.line,
            expr.column,
          );
        return base.val;
      }
      if (m === 'unwrap_err') {
        if (base.ok) runtimeError('unwrap_err() chamado em Ok.', expr.line, expr.column);
        return base.val;
      }
      if (m === 'unwrap_or') return base.ok ? base.val : args[0]!;
      if (m === 'ok') return { k: 'option', some: base.ok ? base.val : null };
      if (m === 'err') return { k: 'option', some: !base.ok ? base.val : null };
      if (m === 'map') {
        if (!base.ok) return base;
        const cl = deref(args[0]!, expr.line, expr.column);
        return {
          k: 'result',
          ok: true,
          val: cl.k === 'closure' ? yield* invokeClosure(cl, [base.val], expr.line, expr.column) : base.val,
        };
      }
      if (m === 'map_err') {
        if (base.ok) return base;
        const cl = deref(args[0]!, expr.line, expr.column);
        return {
          k: 'result',
          ok: false,
          val: cl.k === 'closure' ? yield* invokeClosure(cl, [base.val], expr.line, expr.column) : base.val,
        };
      }
    }

    // String / &str
    if (base.k === 'str') {
      if (m === 'len') return { k: 'int', v: base.v.length };
      if (m === 'is_empty') return { k: 'bool', v: base.v.length === 0 };
      if (m === 'as_str') return { k: 'str', v: base.v, owned: false };
      if (m === 'trim') return { k: 'str', v: base.v.trim(), owned: false };
      if (m === 'to_uppercase') return { k: 'str', v: base.v.toUpperCase(), owned: true };
      if (m === 'to_lowercase') return { k: 'str', v: base.v.toLowerCase(), owned: true };
      if (m === 'contains') return { k: 'bool', v: base.v.includes(formatRVal(args[0]!)) };
      if (m === 'starts_with') return { k: 'bool', v: base.v.startsWith(formatRVal(args[0]!)) };
      if (m === 'ends_with') return { k: 'bool', v: base.v.endsWith(formatRVal(args[0]!)) };
      if (m === 'replace')
        return { k: 'str', v: base.v.split(formatRVal(args[0]!)).join(formatRVal(args[1]!)), owned: true };
      if (m === 'repeat') {
        const n = deref(args[0]!, expr.line, expr.column);
        const s = base.v.repeat(n.k === 'int' ? Math.max(0, n.v) : 0);
        if (s.length > LIMITS.text)
          throw new HostError(`String excede o limite de ${LIMITS.text} caracteres.`);
        return { k: 'str', v: s, owned: true };
      }
      if (m === 'push_str') {
        base.v += formatRVal(args[0]!);
        if (base.v.length > LIMITS.text)
          throw new HostError(`String excede o limite de ${LIMITS.text} caracteres.`);
        return UNIT;
      }
      if (m === 'push') {
        base.v += formatRVal(args[0]!);
        if (base.v.length > LIMITS.text)
          throw new HostError(`String excede o limite de ${LIMITS.text} caracteres.`);
        return UNIT;
      }
      if (m === 'clear') {
        base.v = '';
        return UNIT;
      }
      if (m === 'chars') return { k: 'iter', items: [...base.v].map((ch) => ({ k: 'char', v: ch })) };
      if (m === 'split')
        return {
          k: 'iter',
          items: base.v.split(formatRVal(args[0]!)).map((p) => ({ k: 'str', v: p, owned: false })),
        };
      if (m === 'parse') {
        const s = base.v.trim();
        const isFloat =
          expr.turbo?.[0]?.tag === 'path' && ['f32', 'f64'].includes(expr.turbo[0].segments[0]?.name ?? '');
        const num = isFloat ? Number(s) : /^[-+]?\d+$/.test(s) ? parseInt(s, 10) : NaN;
        if (Number.isNaN(num))
          return { k: 'result', ok: false, val: { k: 'str', v: `invalid number: ${s}`, owned: true } };
        return { k: 'result', ok: true, val: isFloat ? { k: 'float', v: num } : { k: 'int', v: num } };
      }
    }

    // Vec / Array / Slice
    if (base.k === 'vec' || base.k === 'slice') {
      const arr = base.k === 'vec' ? base.elems : base.source.slice(base.start, base.end);
      if (m === 'len') return { k: 'int', v: arr.length };
      if (m === 'is_empty') return { k: 'bool', v: arr.length === 0 };
      if (m === 'contains') {
        yield* charge(arr.length, expr.line, expr.column);
        return { k: 'bool', v: arr.some((e) => rvalEq(e, args[0]!)) };
      }
      if (m === 'first') return { k: 'option', some: arr.length ? arr[0]! : null };
      if (m === 'last') return { k: 'option', some: arr.length ? arr[arr.length - 1]! : null };
      if (m === 'get') {
        const idx = deref(args[0]!, expr.line, expr.column);
        if (idx.k === 'int' && idx.v >= 0 && idx.v < arr.length) return { k: 'option', some: arr[idx.v]! };
        return { k: 'option', some: null };
      }
      if (m === 'to_vec') return { k: 'vec', elems: arr.map((e) => deepClone(e, trackBox)) };
      if (m === 'as_slice') return { k: 'slice', source: arr, start: 0, end: arr.length };
      if (m === 'iter' || m === 'into_iter' || m === 'iter_mut') return { k: 'iter', items: [...arr] };
      if (m === 'join')
        return { k: 'str', v: arr.map((e) => formatRVal(e)).join(formatRVal(args[0]!)), owned: true };
      if (base.k === 'vec') {
        if (m === 'push') {
          if (base.elems.length >= LIMITS.collection)
            throw new HostError(`Limite de ${LIMITS.collection} elementos em Vec excedido.`);
          base.elems.push(args[0]!);
          return UNIT;
        }
        if (m === 'pop') return { k: 'option', some: base.elems.pop() ?? null };
        if (m === 'remove') {
          const i = deref(args[0]!, expr.line, expr.column);
          if (i.k !== 'int' || i.v < 0 || i.v >= base.elems.length)
            runtimeError(`remove(${formatRVal(i)}) fora dos limites.`, expr.line, expr.column);
          return base.elems.splice(i.v, 1)[0]!;
        }
        if (m === 'insert') {
          const i = deref(args[0]!, expr.line, expr.column);
          if (i.k !== 'int' || i.v < 0 || i.v > base.elems.length)
            runtimeError('insert fora dos limites.', expr.line, expr.column);
          base.elems.splice(i.v, 0, args[1]!);
          return UNIT;
        }
        if (m === 'swap') {
          const a = deref(args[0]!, expr.line, expr.column);
          const b = deref(args[1]!, expr.line, expr.column);
          if (a.k === 'int' && b.k === 'int') {
            const tmp = base.elems[a.v]!;
            base.elems[a.v] = base.elems[b.v]!;
            base.elems[b.v] = tmp;
          }
          return UNIT;
        }
        if (m === 'clear') {
          base.elems.length = 0;
          return UNIT;
        }
        if (m === 'truncate') {
          const n = deref(args[0]!, expr.line, expr.column);
          if (n.k === 'int' && n.v < base.elems.length) base.elems.length = Math.max(0, n.v);
          return UNIT;
        }
        if (m === 'reverse') {
          yield* charge(base.elems.length, expr.line, expr.column);
          base.elems.reverse();
          return UNIT;
        }
        if (m === 'sort') {
          yield* charge(
            Math.max(1, Math.ceil(base.elems.length * Math.log2(Math.max(2, base.elems.length)))),
            expr.line,
            expr.column,
          );
          base.elems.sort(rvalCmp);
          return UNIT;
        }
        if (m === 'dedup') {
          const out: RVal[] = [];
          for (const el of base.elems) if (!out.length || !rvalEq(out[out.length - 1]!, el)) out.push(el);
          base.elems = out;
          return UNIT;
        }
        if (m === 'extend') {
          const more = materializeIter(deref(args[0]!, expr.line, expr.column), expr.line, expr.column);
          if (base.elems.length + more.length > LIMITS.collection)
            throw new HostError('Vec excede o limite.');
          base.elems.push(...more);
          return UNIT;
        }
        if (m === 'retain') {
          const cl = deref(args[0]!, expr.line, expr.column);
          const kept: RVal[] = [];
          for (const el of base.elems) {
            yield* charge(1, expr.line, expr.column);
            const r =
              cl.k === 'closure'
                ? deref(yield* invokeClosure(cl, [el], expr.line, expr.column), expr.line, expr.column)
                : { k: 'bool' as const, v: true };
            if (r.k === 'bool' && r.v) kept.push(el);
          }
          base.elems = kept;
          return UNIT;
        }
      }
    }

    // HashMap / BTreeMap
    if (base.k === 'map') {
      if (m === 'len') return { k: 'int', v: base.entries.length };
      if (m === 'is_empty') return { k: 'bool', v: base.entries.length === 0 };
      if (m === 'contains_key') {
        yield* charge(1, expr.line, expr.column);
        return { k: 'bool', v: base.entries.some(([k]) => rvalEq(k, args[0]!)) };
      }
      if (m === 'get' || m === 'get_mut') {
        yield* charge(1, expr.line, expr.column);
        const e = base.entries.find(([k]) => rvalEq(k, args[0]!));
        return { k: 'option', some: e ? e[1] : null };
      }
      if (m === 'insert') {
        yield* charge(1, expr.line, expr.column);
        const idx = base.entries.findIndex(([k]) => rvalEq(k, args[0]!));
        if (idx >= 0) {
          const old = base.entries[idx]![1];
          base.entries[idx]![1] = args[1]!;
          return { k: 'option', some: old };
        }
        if (base.entries.length >= LIMITS.collection) throw new HostError('HashMap excede o limite.');
        base.entries.push([args[0]!, args[1]!]);
        if (base.btree) base.entries.sort((a, b) => rvalCmp(a[0], b[0]));
        return { k: 'option', some: null };
      }
      if (m === 'remove') {
        const idx = base.entries.findIndex(([k]) => rvalEq(k, args[0]!));
        if (idx >= 0) return { k: 'option', some: base.entries.splice(idx, 1)[0]![1] };
        return { k: 'option', some: null };
      }
      if (m === 'clear') {
        base.entries.length = 0;
        return UNIT;
      }
      if (m === 'keys') return { k: 'iter', items: base.entries.map(([k]) => k) };
      if (m === 'values') return { k: 'iter', items: base.entries.map(([, v]) => v) };
      if (m === 'iter')
        return { k: 'iter', items: base.entries.map(([k, v]) => ({ k: 'tuple', elems: [k, v] })) };
    }

    // HashSet / BTreeSet
    if (base.k === 'set') {
      if (m === 'len') return { k: 'int', v: base.items.length };
      if (m === 'is_empty') return { k: 'bool', v: base.items.length === 0 };
      if (m === 'contains') return { k: 'bool', v: base.items.some((x) => rvalEq(x, args[0]!)) };
      if (m === 'insert') {
        if (base.items.some((x) => rvalEq(x, args[0]!))) return { k: 'bool', v: false };
        if (base.items.length >= LIMITS.collection) throw new HostError('HashSet excede o limite.');
        base.items.push(args[0]!);
        if (base.btree) base.items.sort(rvalCmp);
        return { k: 'bool', v: true };
      }
      if (m === 'remove') {
        const idx = base.items.findIndex((x) => rvalEq(x, args[0]!));
        if (idx >= 0) {
          base.items.splice(idx, 1);
          return { k: 'bool', v: true };
        }
        return { k: 'bool', v: false };
      }
      if (m === 'clear') {
        base.items.length = 0;
        return UNIT;
      }
      if (m === 'iter') return { k: 'iter', items: [...base.items] };
    }

    // Iteradores & Range
    if (base.k === 'iter' || base.k === 'range') {
      const items = materializeIter(base, expr.line, expr.column);
      if (m === 'count') return { k: 'int', v: items.length };
      if (m === 'rev') return { k: 'iter', items: [...items].reverse() };
      if (m === 'copied' || m === 'cloned')
        return { k: 'iter', items: items.map((x) => deepClone(deref(x, expr.line, expr.column), trackBox)) };
      if (m === 'enumerate')
        return { k: 'iter', items: items.map((x, i) => ({ k: 'tuple', elems: [{ k: 'int', v: i }, x] })) };
      if (m === 'take') {
        const n = deref(args[0]!, expr.line, expr.column);
        return { k: 'iter', items: items.slice(0, n.k === 'int' ? Math.max(0, n.v) : 0) };
      }
      if (m === 'skip') {
        const n = deref(args[0]!, expr.line, expr.column);
        return { k: 'iter', items: items.slice(n.k === 'int' ? Math.max(0, n.v) : 0) };
      }
      if (m === 'zip') {
        const other = materializeIter(deref(args[0]!, expr.line, expr.column), expr.line, expr.column);
        const len = Math.min(items.length, other.length);
        const zipped: RVal[] = [];
        for (let i = 0; i < len; i++) zipped.push({ k: 'tuple', elems: [items[i]!, other[i]!] });
        return { k: 'iter', items: zipped };
      }
      if (m === 'map') {
        const cl = deref(args[0]!, expr.line, expr.column);
        const out: RVal[] = [];
        for (const it of items) {
          yield* charge(1, expr.line, expr.column);
          out.push(cl.k === 'closure' ? yield* invokeClosure(cl, [it], expr.line, expr.column) : it);
        }
        return { k: 'iter', items: out };
      }
      if (m === 'filter') {
        const cl = deref(args[0]!, expr.line, expr.column);
        const out: RVal[] = [];
        for (const it of items) {
          yield* charge(1, expr.line, expr.column);
          const r =
            cl.k === 'closure'
              ? deref(yield* invokeClosure(cl, [it], expr.line, expr.column), expr.line, expr.column)
              : { k: 'bool' as const, v: true };
          if (r.k === 'bool' && r.v) out.push(it);
        }
        return { k: 'iter', items: out };
      }
      if (m === 'sum') {
        let isF = false;
        let acc = 0;
        for (const it of items) {
          yield* charge(1, expr.line, expr.column);
          const d = deref(it, expr.line, expr.column);
          if (d.k === 'float') {
            isF = true;
            acc += d.v;
          } else if (d.k === 'int') acc += d.v;
        }
        return isF ? { k: 'float', v: acc } : { k: 'int', v: acc };
      }
      if (m === 'min' || m === 'max') {
        if (!items.length) return { k: 'option', some: null };
        let best = items[0]!;
        for (let i = 1; i < items.length; i++) {
          const c = rvalCmp(items[i]!, best);
          if (m === 'min' ? c < 0 : c > 0) best = items[i]!;
        }
        return { k: 'option', some: best };
      }
      if (m === 'any' || m === 'all') {
        const cl = deref(args[0]!, expr.line, expr.column);
        for (const it of items) {
          yield* charge(1, expr.line, expr.column);
          const r =
            cl.k === 'closure'
              ? deref(yield* invokeClosure(cl, [it], expr.line, expr.column), expr.line, expr.column)
              : { k: 'bool' as const, v: false };
          const b = r.k === 'bool' && r.v;
          if (m === 'any' && b) return { k: 'bool', v: true };
          if (m === 'all' && !b) return { k: 'bool', v: false };
        }
        return { k: 'bool', v: m === 'all' };
      }
      if (m === 'find') {
        const cl = deref(args[0]!, expr.line, expr.column);
        for (const it of items) {
          yield* charge(1, expr.line, expr.column);
          const r =
            cl.k === 'closure'
              ? deref(yield* invokeClosure(cl, [it], expr.line, expr.column), expr.line, expr.column)
              : { k: 'bool' as const, v: false };
          if (r.k === 'bool' && r.v) return { k: 'option', some: it };
        }
        return { k: 'option', some: null };
      }
      if (m === 'fold') {
        let acc = args[0]!;
        const cl = deref(args[1]!, expr.line, expr.column);
        for (const it of items) {
          yield* charge(1, expr.line, expr.column);
          if (cl.k === 'closure') acc = yield* invokeClosure(cl, [acc, it], expr.line, expr.column);
        }
        return acc;
      }
      if (m === 'collect') {
        const retTy = model.exprTypes.get(expr);
        if (retTy?.k === 'string')
          return { k: 'str', v: items.map((x) => formatRVal(x)).join(''), owned: true };
        if (retTy?.k === 'set') {
          const uniq: RVal[] = [];
          for (const it of items) if (!uniq.some((u) => rvalEq(u, it))) uniq.push(it);
          return { k: 'set', items: uniq, btree: retTy.btree };
        }
        return { k: 'vec', elems: items };
      }
    }

    // Value (dungeon::Value)
    if (base.k === 'value') {
      const r = base.raw;
      if (m === 'is_null') return { k: 'bool', v: r === null };
      if (m === 'is_bool') return { k: 'bool', v: typeof r === 'boolean' };
      if (m === 'is_int') return { k: 'bool', v: typeof r === 'number' };
      if (m === 'is_float')
        return { k: 'bool', v: typeof r === 'object' && r !== null && r.kind === 'float' };
      if (m === 'is_string') return { k: 'bool', v: typeof r === 'string' };
      if (m === 'is_list') return { k: 'bool', v: typeof r === 'object' && r !== null && r.kind === 'list' };
      if (m === 'is_enum') return { k: 'bool', v: typeof r === 'object' && r !== null && r.kind === 'enum' };
      if (m === 'as_bool') return { k: 'bool', v: Boolean(r) };
      if (m === 'as_int' || m === 'as_i32' || m === 'as_i64')
        return { k: 'int', v: typeof r === 'number' ? Math.trunc(r) : 0 };
      if (m === 'as_float' || m === 'as_f64')
        return {
          k: 'float',
          v:
            typeof r === 'object' && r !== null && r.kind === 'float'
              ? r.value
              : typeof r === 'number'
                ? r
                : 0,
        };
      if (m === 'as_string') return { k: 'str', v: typeof r === 'string' ? r : '', owned: true };
      if (m === 'enum_name')
        return {
          k: 'str',
          v: typeof r === 'object' && r !== null && r.kind === 'enum' ? r.name : '',
          owned: true,
        };
      if (m === 'as_list')
        return {
          k: 'vec',
          elems:
            typeof r === 'object' && r !== null && r.kind === 'list'
              ? r.items.map((it) => ({ k: 'value', raw: it }))
              : [],
        };
    }

    // Numeric methods
    if (base.k === 'int' || base.k === 'float') {
      const a0 = args[0] ? deref(args[0], expr.line, expr.column) : undefined;
      const a1 = args[1] ? deref(args[1], expr.line, expr.column) : undefined;
      if (m === 'abs') return { k: base.k, v: Math.abs(base.v) };
      if (m === 'min' && a0 && (a0.k === 'int' || a0.k === 'float'))
        return { k: base.k, v: Math.min(base.v, a0.v) };
      if (m === 'max' && a0 && (a0.k === 'int' || a0.k === 'float'))
        return { k: base.k, v: Math.max(base.v, a0.v) };
      if (
        m === 'clamp' &&
        a0 &&
        a1 &&
        (a0.k === 'int' || a0.k === 'float') &&
        (a1.k === 'int' || a1.k === 'float')
      )
        return { k: base.k, v: Math.min(a1.v, Math.max(a0.v, base.v)) };
      if (m === 'pow' && a0 && (a0.k === 'int' || a0.k === 'float'))
        return { k: base.k, v: Math.pow(base.v, a0.v) };
      if (m === 'sqrt') return { k: 'float', v: Math.sqrt(base.v) };
      if (m === 'floor') return { k: 'float', v: Math.floor(base.v) };
      if (m === 'ceil') return { k: 'float', v: Math.ceil(base.v) };
      if (m === 'round') return { k: 'float', v: Math.round(base.v) };
      if (m === 'saturating_sub' && a0 && a0.k === 'int') return { k: 'int', v: Math.max(0, base.v - a0.v) };
      if (m === 'saturating_add' && a0 && a0.k === 'int') return { k: 'int', v: base.v + a0.v };
    }

    // Char methods
    if (base.k === 'char') {
      if (m === 'is_ascii_digit') return { k: 'bool', v: base.v >= '0' && base.v <= '9' };
      if (m === 'is_alphabetic') return { k: 'bool', v: /[a-zA-Z]/.test(base.v) };
      if (m === 'is_alphanumeric') return { k: 'bool', v: /[a-zA-Z0-9]/.test(base.v) };
      if (m === 'is_whitespace') return { k: 'bool', v: /\s/.test(base.v) };
      if (m === 'is_uppercase') return { k: 'bool', v: base.v >= 'A' && base.v <= 'Z' };
      if (m === 'is_lowercase') return { k: 'bool', v: base.v >= 'a' && base.v <= 'z' };
      if (m === 'to_ascii_uppercase') return { k: 'char', v: base.v.toUpperCase() };
      if (m === 'to_ascii_lowercase') return { k: 'char', v: base.v.toLowerCase() };
    }

    runtimeError(`Método '${m}' não suportado em runtime para '${base.k}'.`, expr.line, expr.column);
  }

  function* evalMacro(
    expr: Extract<Expr, { tag: 'macro' }>,
  ): Generator<RuntimeStep<BoundaryValue | undefined>, RVal> {
    yield* charge(1, expr.line, expr.column);
    if (expr.name === 'println' || expr.name === 'print' || expr.name === 'format') {
      const vals: RVal[] = [];
      for (const a of expr.args) vals.push(yield* evalExpr(a));
      const text = vals.length === 0 ? '' : formatTemplate(formatRVal(vals[0]!), vals.slice(1));
      if (expr.name === 'format') return { k: 'str', v: text, owned: true };
      host.print(text);
      return UNIT;
    }
    if (expr.name === 'vec') {
      if (expr.repeat) {
        const el = yield* evalExpr(expr.repeat.elem);
        const cnt = deref(yield* evalExpr(expr.repeat.count), expr.line, expr.column);
        const n = cnt.k === 'int' ? cnt.v : 0;
        if (n < 0 || n > LIMITS.collection) throw new HostError('vec! excede o limite.');
        const elems: RVal[] = [];
        for (let i = 0; i < n; i++) elems.push(deepClone(el, trackBox));
        return { k: 'vec', elems };
      }
      const elems: RVal[] = [];
      for (const a of expr.args) elems.push(yield* evalExpr(a));
      return { k: 'vec', elems };
    }
    if (expr.name === 'assert') {
      const c = deref(yield* evalExpr(expr.args[0]!), expr.line, expr.column);
      if (!(c.k === 'bool' && c.v)) {
        const msg = expr.args.length > 1 ? formatRVal(yield* evalExpr(expr.args[1]!)) : 'assertion failed';
        runtimeError(`panic: ${msg}`, expr.line, expr.column);
      }
      return UNIT;
    }
    if (expr.name === 'assert_eq' || expr.name === 'assert_ne') {
      const a = yield* evalExpr(expr.args[0]!);
      const b = yield* evalExpr(expr.args[1]!);
      const eq = rvalEq(a, b);
      if (expr.name === 'assert_eq' ? !eq : eq) {
        runtimeError(
          `panic: ${expr.name}! falhou (${formatRVal(a, true)} vs ${formatRVal(b, true)}).`,
          expr.line,
          expr.column,
        );
      }
      return UNIT;
    }
    if (
      expr.name === 'panic' ||
      expr.name === 'todo' ||
      expr.name === 'unimplemented' ||
      expr.name === 'unreachable'
    ) {
      const vals: RVal[] = [];
      for (const a of expr.args) vals.push(yield* evalExpr(a));
      const msg = vals.length ? formatTemplate(formatRVal(vals[0]!), vals.slice(1)) : expr.name;
      runtimeError(`panic: ${msg}`, expr.line, expr.column);
    }
    if (expr.name === 'matches' && expr.matchPat) {
      const v = yield* evalExpr(expr.matchPat.expr);
      const binds: [string, RVal][] = [];
      if (!matchPat(expr.matchPat.pat, v, binds, expr.line, expr.column)) return { k: 'bool', v: false };
      if (!expr.matchPat.guard) return { k: 'bool', v: true };
      curFrame().scopes.push(new Map());
      for (const [bn, bv] of binds) declareSlot(bn, bv);
      const g = deref(yield* evalExpr(expr.matchPat.guard), expr.line, expr.column);
      yield* popScope(expr.line, expr.column);
      return { k: 'bool', v: g.k === 'bool' && g.v };
    }
    if (expr.name === 'dbg') {
      const v = expr.args[0] ? yield* evalExpr(expr.args[0]) : UNIT;
      host.print(formatRVal(v, true));
      return v;
    }
    return UNIT;
  }

  function* run(): Generator<RuntimeStep<BoundaryValue | undefined>, void> {
    try {
      const main = model.funcs.get('main');
      if (!main) runtimeError('Função main() não encontrada.', 1, 1);
      yield* invokeFunc(main, [], 1, 1);
    } catch (e) {
      savedErrorStack = frames.map((f) => ({ fn: f.fn, line: f.line, callLine: f.callLine, args: f.args }));
      if (e instanceof HostError) {
        const top = frames[frames.length - 1];
        throw new ScriptError({
          kind: 'action',
          message: e.message,
          line: top?.line ?? lastCallLine,
          column: lastCallCol,
        });
      }
      throw e;
    }
  }

  const gen = run();

  function observePure(expr: Expr, budget: { rem: number }): RVal {
    if (--budget.rem < 0) throw new Error('Orçamento do Watch excedido.');
    switch (expr.tag) {
      case 'int':
        return { k: 'int', v: expr.value };
      case 'float':
        return { k: 'float', v: expr.value };
      case 'bool':
        return { k: 'bool', v: expr.value };
      case 'char':
        return { k: 'char', v: expr.value };
      case 'str':
        return { k: 'str', v: expr.value, owned: false };
      case 'paren':
        return observePure(expr.expr, budget);
      case 'path': {
        const name = expr.segments[0]!.name;
        const slot = lookupSlot(name);
        if (!slot || !slot.alive) throw new Error(`Variável '${name}' indisponível no escopo atual.`);
        return slot.value;
      }
      case 'unary': {
        const v = deref(observePure(expr.expr, budget), 1, 1);
        if (expr.op === '-' && (v.k === 'int' || v.k === 'float')) return { k: v.k, v: -v.v };
        if (expr.op === '!' && v.k === 'bool') return { k: 'bool', v: !v.v };
        return v;
      }
      case 'binary': {
        const l = deref(observePure(expr.left, budget), 1, 1);
        const r = deref(observePure(expr.right, budget), 1, 1);
        if (expr.op === '==') return { k: 'bool', v: rvalEq(l, r) };
        if (expr.op === '!=') return { k: 'bool', v: !rvalEq(l, r) };
        if (expr.op === '<') return { k: 'bool', v: rvalCmp(l, r) < 0 };
        if (expr.op === '<=') return { k: 'bool', v: rvalCmp(l, r) <= 0 };
        if (expr.op === '>') return { k: 'bool', v: rvalCmp(l, r) > 0 };
        if (expr.op === '>=') return { k: 'bool', v: rvalCmp(l, r) >= 0 };
        if ((l.k === 'int' || l.k === 'float') && (r.k === 'int' || r.k === 'float')) {
          if (expr.op === '+') return { k: l.k, v: l.v + r.v };
          if (expr.op === '-') return { k: l.k, v: l.v - r.v };
          if (expr.op === '*') return { k: l.k, v: l.v * r.v };
          if (expr.op === '/' && r.v !== 0)
            return { k: l.k, v: l.k === 'float' ? l.v / r.v : Math.trunc(l.v / r.v) };
          if (expr.op === '%' && r.v !== 0) return { k: l.k, v: l.v % r.v };
        }
        throw new Error(`Operador '${expr.op}' não suportado no Watch.`);
      }
      default:
        throw new Error('Expressão não suportada no Watch Rust.');
    }
  }

  return {
    get stats() {
      return { userCalls, allocations: totalAllocations, leaks: liveBoxes };
    },
    next: () => gen.next(),
    cancel: () => {
      cancelled = true;
    },
    result: (name: string) => finalLocals.get(name),
    storedPositions: () => new Set<string>(),
    inspect: (): ScopeView[] => {
      const f = frames[frames.length - 1];
      if (!f) return [];
      const vars: [string, string][] = [];
      for (const sc of f.scopes) {
        for (const [name, slot] of sc) {
          if (slot.alive && !slot.moved) vars.push([name, formatRVal(slot.value, true)]);
        }
      }
      return [{ name: f.fn, vars }];
    },
    stack: (): FrameView[] =>
      frames.map((f) => ({ fn: f.fn, line: f.line, callLine: f.callLine, args: f.args })),
    errorStack: (): FrameView[] => savedErrorStack,
    depth: () => frames.length,
    callNames: () => frames.map((f) => f.fn),
    setMeter: (m) => {
      meter = m;
    },
    setProbe: (p) => {
      probe = p;
    },
    observe: (expr, budget) => observePure(expr, { rem: budget }),
    frameValues: (index) => {
      const f = frames[index];
      if (!f) return undefined;
      const out: [string, ValueNode][] = [];
      for (const sc of f.scopes) {
        for (const [name, slot] of sc) {
          if (slot.alive && !slot.moved) out.push([name, inspectRust(slot.value)]);
        }
      }
      return out;
    },
  };
}
