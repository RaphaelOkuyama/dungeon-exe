/** Máquina virtual do C do jogo: geradores por comando, memória virtual e custos c-ast-1. */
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
import type { CallInfo, Expr, Func, InitAction, Pos, Stmt, Var } from './ast';
import type { Model } from './checker';
import { formatC, parseFormat, splitFormat, type FormatArg } from './format';
import { apiNamespace, cEnumerator, cEnumName, VALUE_KINDS } from './headers';
import { fromUtf8, utf8 } from './lexer';
import {
  address,
  Block,
  copyInto,
  CTrap,
  isNull,
  Memory,
  NULL,
  Ptr,
  readRaw,
  trap,
  writeRaw,
  type Val,
} from './memory';
import {
  asInt,
  bits,
  isFloat,
  isInt,
  MAX,
  MIN,
  same,
  signed,
  sizeOf,
  T,
  typeString,
  wrap,
  type CType,
  type Field,
} from './types';

export const C_LIMITS = {
  frames: 48,
  heap: 1_048_576,
  allocations: 10_000,
  stack: 262_144,
  object: 1_048_576,
  hostData: 262_144,
  text: 2_000,
} as const;

export type CHost = RuntimeHost<BoundaryValue | undefined> & { feature?(name: string): boolean };
type Step = RuntimeStep<BoundaryValue | undefined>;
type Work<T> = Generator<Step, T, void>;
type Cell = { v: Val | undefined };
type Loc = Cell | Ptr;
type Flow = undefined | 'break' | 'continue' | 'return';
type Host = Extract<CallInfo, { k: 'host' }>;

interface Frame {
  name: string;
  func: Func | null;
  env: Map<Var, Cell | Block>;
  blocks: Block[];
  scope: Var[];
  pos: Pos;
  callLine: number;
  ret?: Val;
}

export interface CExecution extends RuntimeExecution<BoundaryValue | undefined> {
  readonly stats: {
    userCalls: number;
    allocations: number;
    readonly leaks: number;
    readonly heapBytes: number;
  };
  result(name: string): BoundaryValue | undefined;
  frameValues(index: number): [string, ValueNode][] | undefined;
  storedPositions(): Set<string>;
  observe(node: Expr, budget: number): Val;
}

const strip = (e: Expr): Expr => (e.tag === 'paren' ? strip(e.x) : e);
const pointee = (t: CType): CType => (t as { to: CType }).to;
const truthy = (v: Val): boolean => (v instanceof Ptr ? !isNull(v) : v !== 0n && v !== 0);
const hex = (p: Ptr) => (isNull(p) ? '(nil)' : '0x' + address(p).toString(16));

export function executeC(model: Model, host: CHost, initialMeter?: ExecutionMeter): CExecution {
  const mem = new Memory(C_LIMITS);
  const globals = new Map<Var, Block>();
  const literals = new Map<Expr, Block>();
  const d = model.dungeon;
  const stats = {
    userCalls: 0,
    allocations: 0,
    get leaks() {
      return mem.heap.size;
    },
    get heapBytes() {
      return mem.heapBytes;
    },
  };
  let probe: Probe | null = null,
    meter = initialMeter,
    pos: Pos = { line: 1, column: 1, start: 0, end: 0 },
    errors: FrameView[] | undefined;
  let workUnits = 0,
    cancelled = false,
    pending: number[] = [],
    mallocs = 0;
  const frames: Frame[] = [];
  const pins: Val[] = [];
  const frame = () => frames.at(-1)!;

  // ---------- custo ----------
  function* work(units = 1): Work<void> {
    workUnits += units;
    const ticks = Math.floor(workUnits / 4);
    if (ticks) {
      workUnits %= 4;
      if (meter) {
        meter.instructions++;
        meter.computeTicks += ticks;
      }
      yield { line: pos.line, column: pos.column, ticks };
    }
  }
  function* flush(): Work<void> {
    if (!workUnits) return;
    workUnits = 0;
    if (meter) meter.computeTicks++;
    yield { line: pos.line, column: pos.column, ticks: 1 };
  }
  const per8 = (n: number) => Math.ceil(n / 8);

  // ---------- armazenamento ----------
  function storage(v: Var): Cell | Block {
    if (v.global) return globals.get(v)!;
    const s = frame().env.get(v);
    if (!s)
      throw new ScriptError({
        kind: 'internal',
        message: `Variável ${v.name} fora do frame C.`,
        line: pos.line,
        column: pos.column,
      });
    return s;
  }
  function literal(e: Extract<Expr, { tag: 'str' }>): Block {
    let b = literals.get(e);
    if (!b) {
      b = mem.alloc('literal', e.bytes.length + 1, 'literal de texto');
      b.bytes.set(e.bytes);
      b.init.fill(1);
      b.readonly = true;
      literals.set(e, b);
    }
    return b;
  }
  function readLoc(loc: Loc, t: CType, name: string): Val {
    if (loc instanceof Ptr) return mem.read(loc, t);
    if (loc.v === undefined) return trap(`Variável ${name} usada sem valor inicial.`);
    return loc.v;
  }
  function writeLoc(loc: Loc, t: CType, v: Val) {
    if (loc instanceof Ptr) mem.write(loc, t, v);
    else loc.v = v;
  }

  // ---------- aritmética ----------
  function convert(v: Val, to: CType): Val {
    switch (to.k) {
      case 'void':
        return 0n;
      case 'record':
        return v;
      case 'float': {
        const n = typeof v === 'bigint' ? Number(v) : (v as number);
        return to.size === 4 ? Math.fround(n) : n;
      }
      case 'ptr':
        if (v instanceof Ptr) return v;
        if (v === 0n) return NULL;
        return trap('Inteiro diferente de 0 não vira ponteiro na memória virtual do jogo.');
      case 'int':
        if (to.name === 'bool') return truthy(v) ? 1n : 0n;
    }
    if (typeof v === 'bigint') return wrap(to, v);
    if (typeof v === 'number') {
      if (Number.isNaN(v)) return trap(`NaN não pode virar ${typeString(to)}.`);
      const n = Number.isFinite(v) ? BigInt(Math.trunc(v)) : null;
      if (n === null || n < MIN(to) || n > MAX(to))
        return trap(
          `O valor ${v} não cabe em ${typeString(to)} (conversão de ponto flutuante fora da faixa).`,
        );
      return n;
    }
    if (v instanceof Ptr) return wrap(to, address(v));
    return trap('Conversão inválida.');
  }
  function arith(op: string, a: Val, b: Val, t: CType): Val {
    if (isFloat(t)) {
      const x = a as number,
        y = b as number;
      let r: number;
      switch (op) {
        case '+':
          r = x + y;
          break;
        case '-':
          r = x - y;
          break;
        case '*':
          r = x * y;
          break;
        case '/':
          r = x / y;
          break;
        case '==':
          return x === y ? 1n : 0n;
        case '!=':
          return x !== y ? 1n : 0n;
        case '<':
          return x < y ? 1n : 0n;
        case '>':
          return x > y ? 1n : 0n;
        case '<=':
          return x <= y ? 1n : 0n;
        case '>=':
          return x >= y ? 1n : 0n;
        default:
          return trap(`Operador ${op} inválido para ponto flutuante.`);
      }
      return (t as { size: number }).size === 4 ? Math.fround(r) : r;
    }
    const x = a as bigint,
      y = b as bigint;
    let r: bigint;
    switch (op) {
      case '+':
        r = x + y;
        break;
      case '-':
        r = x - y;
        break;
      case '*':
        r = x * y;
        break;
      case '/':
      case '%':
        if (y === 0n) return trap(op === '/' ? 'Divisão inteira por zero.' : 'Resto de divisão por zero.');
        if (signed(t) && x === MIN(t) && y === -1n)
          return trap(`Estouro de ${typeString(t)}: ${x} ${op} -1 não cabe (comportamento indefinido em C).`);
        r = op === '/' ? x / y : x % y;
        break;
      case '&':
        r = x & y;
        break;
      case '|':
        r = x | y;
        break;
      case '^':
        r = x ^ y;
        break;
      case '<<':
      case '>>': {
        const n = bits(t);
        if (y < 0n) return trap(`Deslocamento negativo (${y}).`);
        if (y >= BigInt(n)) return trap(`Deslocamento de ${y} bits em ${typeString(t)}, que tem ${n} bits.`);
        if (op === '>>') return x >> y;
        if (signed(t) && x < 0n) return trap(`Deslocamento à esquerda de valor negativo (${x}).`);
        r = x << y;
        break;
      }
      case '==':
        return x === y ? 1n : 0n;
      case '!=':
        return x !== y ? 1n : 0n;
      case '<':
        return x < y ? 1n : 0n;
      case '>':
        return x > y ? 1n : 0n;
      case '<=':
        return x <= y ? 1n : 0n;
      case '>=':
        return x >= y ? 1n : 0n;
      default:
        return trap(`Operador ${op} desconhecido.`);
    }
    if (signed(t)) {
      if (r < MIN(t) || r > MAX(t))
        return trap(
          `Estouro de ${typeString(t)}: ${x} ${op} ${y} = ${r} não cabe (comportamento indefinido em C).`,
        );
      return r;
    }
    return wrap(t, r);
  }
  function ptrAdd(p: Ptr, n: bigint, size: number): Ptr {
    if (p.f) return trap('Aritmética com ponteiro de função.');
    if (!p.b) return n === 0n ? p : trap('Aritmética com ponteiro NULL.');
    const o = p.o + Number(n) * size;
    if (o < 0 || o > p.b.size)
      return trap(
        `Aritmética de ponteiro saiu do bloco: deslocamento ${o} (${p.b.name}, ${p.b.size} bytes; vale de 0 até um além do fim).`,
      );
    return new Ptr(p.b, o);
  }
  function ptrCompare(op: string, a: Ptr, b: Ptr): bigint {
    if (op === '==' || op === '!=') {
      const eq = a.b === b.b && a.o === b.o && a.f === b.f;
      return eq === (op === '==') ? 1n : 0n;
    }
    if (a.b !== b.b || a.f || b.f)
      return trap(
        'Comparação < > entre ponteiros de blocos diferentes (só vale dentro do mesmo array ou bloco).',
      );
    return arith(op, BigInt(a.o), BigInt(b.o), T.long) as bigint;
  }

  // ---------- endereços ----------
  /** Endereço de um lvalue de memória. Não cobra o nó em si (como o lvalue do Go). */
  function* addressOf(e: Expr): Work<Ptr> {
    switch (e.tag) {
      case 'paren':
        return yield* addressOf(e.x);
      case 'ident': {
        if (e.ref?.k === 'func') return new Ptr(null, 0, e.ref.f);
        const s = storage((e.ref as { v: Var }).v);
        if (!(s instanceof Block))
          throw new ScriptError({
            kind: 'internal',
            message: `${e.name} sem endereço.`,
            line: e.line,
            column: e.column,
          });
        return new Ptr(s, 0);
      }
      case 'str':
        return new Ptr(literal(e), 0);
      case 'unary':
        return (yield* value(e.x)) as Ptr;
      case 'index': {
        const p = (yield* value(e.x)) as Ptr;
        const i = (yield* value(e.i)) as bigint;
        return ptrAdd(p, i, sizeOf(e.t!));
      }
      case 'member': {
        const base = e.arrow ? ((yield* value(e.x)) as Ptr) : yield* addressOf(e.x);
        if (!base.b) mem.access(base, 1, false);
        return new Ptr(base.b, base.o + e.field!.offset);
      }
      case 'decay':
        return yield* addressOf(e.x);
      default:
        throw new ScriptError({
          kind: 'internal',
          message: 'Expressão sem endereço.',
          line: e.line,
          column: e.column,
        });
    }
  }
  function* lvalue(e: Expr): Work<Loc> {
    const x = strip(e);
    if (x.tag === 'ident' && x.ref?.k === 'var') {
      const s = storage(x.ref.v);
      return s instanceof Block ? new Ptr(s, 0) : s;
    }
    return yield* addressOf(x);
  }
  const nameOf = (e: Expr) => {
    const x = strip(e);
    return x.tag === 'ident' ? x.name : 'valor';
  };

  // ---------- expressões ----------
  function* value(e: Expr): Work<Val> {
    switch (e.tag) {
      case 'paren':
        return yield* value(e.x);
      case 'conv':
        return convert(yield* value(e.x), e.t!);
      case 'decay':
        return yield* addressOf(e.x);
    }
    // c-ast-1: uma unidade por nó de expressão avaliado (como go-ast-1).
    yield* work();
    if (e.cv !== undefined) return e.cv;
    switch (e.tag) {
      case 'float':
        return e.value!;
      case 'ident':
      case 'index':
        return readLoc(yield* lvalue(e), e.t!, nameOf(e));
      case 'member': {
        const x = strip(e.x);
        if (!e.arrow && !x.lv) {
          const agg = (yield* value(e.x)) as Block;
          const f = e.field!;
          return f.type.k === 'record' ? sub(agg, f) : readRaw(agg, f.offset, f.type);
        }
        return mem.read(yield* addressOf(e), e.t!);
      }
      case 'unary':
        switch (e.op) {
          case '&':
            return yield* addressOf(e.x);
          case '*': {
            const p = (yield* value(e.x)) as Ptr;
            if (e.t!.k === 'func') return p;
            return mem.read(p, e.t!);
          }
          case '!':
            return truthy(yield* value(e.x)) ? 0n : 1n;
          case '+':
            return yield* value(e.x);
          case '-': {
            const v = yield* value(e.x);
            return typeof v === 'number' ? -v : arith('-', 0n, v, e.t!);
          }
          case '~':
            return wrap(e.t!, ~((yield* value(e.x)) as bigint));
        }
        break;
      case 'incdec': {
        const loc = yield* lvalue(e.x);
        const t = e.t!;
        const old = readLoc(loc, t, nameOf(e.x));
        const delta = e.op === '++' ? 1n : -1n;
        let next: Val;
        if (old instanceof Ptr) next = ptrAdd(old, delta, sizeOf(pointee(t)));
        else if (typeof old === 'number') next = convert(old + Number(delta), t);
        else if (asInt(t).name === 'bool') next = truthy(arith('+', old, delta, T.int)) ? 1n : 0n;
        else {
          const pt = sizeOf(t) < 4 ? T.int : t;
          next = convert(arith('+', old, delta, pt), t);
        }
        writeLoc(loc, t, next);
        return e.prefix ? next : old;
      }
      case 'binary': {
        const l = yield* value(e.l);
        const r = yield* value(e.r);
        if (e.ptrOp === 'add' || e.ptrOp === 'sub')
          return ptrAdd(l as Ptr, e.ptrOp === 'add' ? (r as bigint) : -(r as bigint), sizeOf(pointee(e.t!)));
        if (e.ptrOp === 'diff') {
          const a = l as Ptr,
            b = r as Ptr;
          if (a.b !== b.b) return trap('Subtração entre ponteiros de blocos diferentes.');
          return BigInt(Math.trunc((a.o - b.o) / sizeOf(pointee(e.l.t!))));
        }
        if (l instanceof Ptr) return ptrCompare(e.op, l, r as Ptr);
        return arith(e.op, l, r, e.ct!);
      }
      case 'logical': {
        const l = truthy(yield* value(e.l));
        if (e.op === '&&' ? !l : l) return e.op === '&&' ? 0n : 1n;
        return truthy(yield* value(e.r)) ? 1n : 0n;
      }
      case 'assign': {
        const loc = yield* lvalue(e.l);
        const t = e.t!;
        if (e.op === '=') {
          let v = yield* value(e.r);
          if (v instanceof Block) v = copyAgg(v);
          writeLoc(loc, t, v);
          return v;
        }
        const old = readLoc(loc, t, nameOf(e.l));
        const r = yield* value(e.r);
        let next: Val;
        if (e.ptrOp)
          next = ptrAdd(old as Ptr, e.ptrOp === 'add' ? (r as bigint) : -(r as bigint), sizeOf(pointee(t)));
        else next = convert(arith(e.op.slice(0, -1), convert(old, e.ct!), r, e.ct!), t);
        writeLoc(loc, t, next);
        return next;
      }
      case 'cond':
        return truthy(yield* value(e.c)) ? yield* value(e.a) : yield* value(e.b);
      case 'comma':
        yield* value(e.l);
        return yield* value(e.r);
      case 'call': {
        const r = yield* callExpr(e, true);
        return r ?? 0n;
      }
      case 'cast': {
        const v = yield* value(e.x);
        return convert(v, e.t!);
      }
      case 'str':
        return new Ptr(literal(e), 0);
    }
    throw new ScriptError({
      kind: 'internal',
      message: `Expressão ${e.tag} sem valor.`,
      line: e.line,
      column: e.column,
    });
  }
  const copyAgg = (agg: Block): Block => {
    const out = mem.temp(agg.size);
    copyInto(out, 0, agg, 0, agg.size);
    return out;
  };
  const sub = (agg: Block, f: Field): Block => {
    const out = mem.temp(sizeOf(f.type));
    copyInto(out, 0, agg, f.offset, out.size);
    return out;
  };

  // ---------- chamadas ----------
  function* callExpr(e: Extract<Expr, { tag: 'call' }>, used: boolean): Work<Val | undefined> {
    const info = e.call!;
    if (info.k === 'lib') return yield* library(e, info.name);
    if (info.k === 'host') return yield* hostCall(e, info);
    let f: Func;
    if (info.k === 'user') f = info.f;
    else {
      const fp = (yield* value(e.fn)) as Ptr;
      if (!fp.f)
        return trap(
          isNull(fp) ? 'Chamada por ponteiro de função NULL.' : 'O ponteiro não aponta para uma função.',
        );
      const ft = e.fn.t!.k === 'ptr' ? pointee(e.fn.t!) : e.fn.t!;
      if (!same(fp.f.type, ft))
        return trap(`Chamada por ponteiro de função com tipo incompatível (${typeString(fp.f.type)}).`);
      f = fp.f;
    }
    const args: Val[] = [];
    for (const a of e.args) args.push(yield* value(a));
    const r = yield* invoke(f, args);
    if (r === undefined && used && f.type.ret.k !== 'void')
      return trap(`${f.name} terminou sem return, mas o valor foi usado.`);
    if (r instanceof Ptr || r instanceof Block) pins.push(r);
    return r;
  }
  function* invoke(f: Func, args: Val[]): Work<Val | undefined> {
    if (frames.length >= C_LIMITS.frames) throw new HostError('Limite de profundidade C excedido.');
    if (!host.recursion?.() && frames.some((fr) => fr.func === f))
      throw new HostError('Conhecimento de recursão bloqueado.');
    const fr: Frame = {
      name: f.name,
      func: f,
      env: new Map(),
      blocks: [],
      scope: [],
      pos: f.body!,
      callLine: pos.line,
    };
    frames.push(fr);
    f.params.forEach((p, i) => {
      const v = args[i]!;
      if (p.memory) {
        const b = mem.alloc('stack', sizeOf(p.type), `o parâmetro ${p.name}`);
        writeRaw2(b, p.type, v);
        fr.env.set(p, b);
        fr.blocks.push(b);
      } else fr.env.set(p, { v });
    });
    stats.userCalls++;
    probe?.enter?.(f.name, f.body!.line);
    try {
      yield* block(f.body!.body);
      if (fr.ret === undefined && f === model.main) return 0n;
      return fr.ret;
    } catch (error) {
      errors ??= stack();
      throw error;
    } finally {
      probe?.leave?.(f.name);
      for (const b of fr.blocks) mem.kill(b);
      frames.pop();
    }
  }
  const writeRaw2 = (b: Block, t: CType, v: Val) => {
    if (t.k === 'record') copyInto(b, 0, v as Block, 0, b.size);
    else writeRaw(b, 0, t, v);
  };

  // ---------- comandos ----------
  function* block(stmts: Stmt[]): Work<Flow> {
    const fr = frame();
    const marks = [fr.blocks.length, fr.scope.length] as const;
    try {
      for (const st of stmts) {
        const flow = yield* stmt(st);
        if (flow) return flow;
      }
      return undefined;
    } finally {
      leave(fr, marks);
    }
  }
  function leave(fr: Frame, [blocks, scope]: readonly [number, number]) {
    while (fr.blocks.length > blocks) mem.kill(fr.blocks.pop()!);
    while (fr.scope.length > scope) fr.env.delete(fr.scope.pop()!);
  }
  function declareLocal(v: Var): Cell | Block {
    const fr = frame();
    let s: Cell | Block;
    if (v.memory) {
      const b = mem.alloc('stack', sizeOf(v.type), `a variável ${v.name}`);
      fr.blocks.push(b);
      s = b;
    } else s = { v: undefined };
    fr.env.set(v, s);
    fr.scope.push(v);
    return s;
  }
  function* initialize(target: Cell | Block, v: Var, actions: InitAction[]): Work<void> {
    if (!(target instanceof Block)) {
      const a = actions[0] as { x: Expr };
      target.v = yield* value(a.x);
      return;
    }
    target.zero();
    for (const a of actions) {
      if ('bytes' in a) {
        target.bytes.set(a.bytes.slice(0, a.len), a.off);
        continue;
      }
      let x = yield* value(a.x);
      if (x instanceof Block) x = copyAgg(x);
      if (a.t.k === 'record') copyInto(target, a.off, x as Block, 0, sizeOf(a.t));
      else writeRaw(target, a.off, a.t, x);
    }
    if (v.readonly) target.readonly = true;
  }
  function* stmt(st: Stmt): Work<Flow> {
    pos = frame().pos = st;
    if (st.tag !== 'block') {
      if (st.tag === 'case' || st.tag === 'default') return undefined;
      if (probe?.before(st.line, st.column, frames.length - 1))
        yield { line: st.line, column: st.column, ticks: 0, pause: true };
      yield* work();
    }
    const mark = pins.length;
    const flow = yield* run(st);
    pins.length = mark;
    return flow;
  }
  function* loopBody(body: Stmt): Work<Flow | 'stop'> {
    const flow = yield* stmt(body);
    if (flow === 'break') return 'stop';
    if (flow === 'return') return 'return';
    return undefined;
  }
  function* run(st: Stmt): Work<Flow> {
    switch (st.tag) {
      case 'block':
        return yield* block(st.body);
      case 'empty':
        return undefined;
      case 'decl':
        for (const vd of st.d.vars) {
          const v = vd.v;
          if (!v || v.global) continue;
          const s = declareLocal(v);
          if (v.init) yield* initialize(s, v, v.init);
        }
        return undefined;
      case 'expr': {
        const x = strip(st.x);
        if (x.tag === 'call') yield* callExpr(x, false);
        else yield* value(st.x);
        return undefined;
      }
      case 'if':
        if (truthy(yield* value(st.c))) return yield* stmt(st.a);
        return st.b ? yield* stmt(st.b) : undefined;
      case 'while':
        for (;;) {
          pos = st;
          yield* work();
          if (!truthy(yield* value(st.c))) return undefined;
          const flow = yield* loopBody(st.body);
          if (flow === 'stop') return undefined;
          if (flow === 'return') return flow;
        }
      case 'do':
        for (;;) {
          const flow = yield* loopBody(st.body);
          if (flow === 'stop') return undefined;
          if (flow === 'return') return flow;
          pos = st;
          yield* work();
          if (!truthy(yield* value(st.c))) return undefined;
        }
      case 'for': {
        const fr = frame();
        const marks = [fr.blocks.length, fr.scope.length] as const;
        try {
          if (st.init) yield* stmt(st.init);
          for (;;) {
            pos = st;
            yield* work();
            if (st.c && !truthy(yield* value(st.c))) return undefined;
            const flow = yield* loopBody(st.body);
            if (flow === 'stop') return undefined;
            if (flow === 'return') return flow;
            pos = st;
            if (st.step) yield* value(st.step);
          }
        } finally {
          leave(fr, marks);
        }
      }
      case 'switch': {
        const v = (yield* value(st.x)) as bigint;
        const cases = st.cases!;
        const hit = cases.find((c) => c.value === v) ?? cases.find((c) => c.value === null);
        if (!hit) return undefined;
        const body = (st.body as Extract<Stmt, { tag: 'block' }>).body;
        const fr = frame();
        const marks = [fr.blocks.length, fr.scope.length] as const;
        try {
          // Declarações puladas pelo salto existem, mas sem valor (C11 6.8.4.2).
          for (let k = 0; k < hit.index; k++) {
            const s = body[k]!;
            if (s.tag === 'decl') for (const vd of s.d.vars) if (vd.v && !vd.v.global) declareLocal(vd.v);
          }
          for (let k = hit.index; k < body.length; k++) {
            const flow = yield* stmt(body[k]!);
            if (flow === 'break') return undefined;
            if (flow) return flow;
          }
          return undefined;
        } finally {
          leave(fr, marks);
        }
      }
      case 'break':
        return 'break';
      case 'continue':
        return 'continue';
      case 'return':
        if (st.x) {
          let v = yield* value(st.x);
          if (v instanceof Block) v = copyAgg(v);
          frame().ret = v;
        }
        return 'return';
      case 'case':
      case 'default':
        return undefined;
    }
  }

  // ---------- textos ----------
  function cstr(p: Ptr, what: string, max = Infinity): number[] {
    const b = mem.access(p, 0, false);
    const out: number[] = [];
    for (let k = p.o; k < b.size; k++) {
      if (out.length >= max) return out;
      if (!b.init[k]) return trap(`${what}: texto com bytes não inicializados (${b.name}).`);
      const c = b.bytes[k]!;
      if (!c) return out;
      out.push(c);
      if (out.length > C_LIMITS.text * 4 + 1_048_576) break;
    }
    if (out.length >= max) return out;
    return trap(`${what}: texto sem terminador \\0 (${b.name}).`);
  }
  function writeBytes(p: Ptr, bytes: number[], what: string) {
    void what;
    const b = mem.access(p, bytes.length, true);
    b.bytes.set(bytes, p.o);
    b.init.fill(1, p.o, p.o + bytes.length);
    b.clearPtrs(p.o, bytes.length);
  }
  const overlap = (a: Ptr, an: number, b: Ptr, bn: number) => a.b === b.b && a.o < b.o + bn && b.o < a.o + an;
  function* emit(bytes: number[]): Work<void> {
    if (host.feature && !host.feature('print')) throw new HostError('Conhecimento de saída ainda bloqueado.');
    if (bytes.length > C_LIMITS.text * 4) throw new HostError('Texto C excede o limite.');
    yield* work(per8(bytes.length));
    pending.push(...bytes);
    if (pending.length > C_LIMITS.text * 4) throw new HostError('Saída C excede o limite.');
    let nl = pending.indexOf(10);
    if (nl < 0) return;
    yield* flush();
    while (nl >= 0) {
      host.print(fromUtf8(pending.slice(0, nl)));
      pending = pending.slice(nl + 1);
      nl = pending.indexOf(10);
    }
    yield* work(4);
  }
  function formatArgs(fmt: number[], vals: Val[], types: CType[]): FormatArg[] {
    const specs = parseFormat(fmt);
    if (specs.length !== vals.length)
      return trap(`O formato pede ${specs.length} valor(es), mas a chamada passa ${vals.length}.`);
    return specs.map((spec, i) => {
      const why = spec.accepts(types[i]!);
      if (why) return trap(why);
      const v = vals[i]!;
      if (spec.kind === 'str') {
        const p = v as Ptr;
        if (isNull(p)) return trap('printf %s recebeu NULL.');
        return { text: cstr(p, '%s'), address: hex(p) };
      }
      if (spec.kind === 'ptr') return { text: null, address: hex(v as Ptr) };
      return v as bigint | number;
    });
  }
  function* format(e: Extract<Expr, { tag: 'call' }>, a: Val[], fixed: number): Work<number[]> {
    const fmt = cstr(a[fixed - 1] as Ptr, 'formato');
    let out: number[];
    try {
      splitFormat(fmt);
      out = formatC(
        fmt,
        formatArgs(
          fmt,
          a.slice(fixed),
          e.args.slice(fixed).map((x) => x.t!),
        ),
      );
    } catch (error) {
      if (error instanceof CTrap) throw error;
      if (error instanceof Error && !(error instanceof ScriptError) && !(error instanceof HostError))
        return trap(error.message);
      throw error;
    }
    if (out.length > C_LIMITS.text * 4) throw new HostError('Texto C excede o limite.');
    yield* work(per8(out.length));
    return out;
  }

  // ---------- biblioteca ----------
  const intArg = (v: Val) => v as bigint;
  const num = (v: Val) => v as number;
  function heapAlloc(n: bigint, what: string): Block {
    if (n > BigInt(C_LIMITS.object))
      throw new HostError(`${what}(${n}) passa do limite de ${C_LIMITS.object} bytes por bloco.`);
    stats.allocations++;
    return mem.alloc('heap', Number(n), `malloc nº ${++mallocs}`);
  }
  function ctype(name: string, v: bigint): number {
    if (v < -1n || v > 255n)
      return trap(
        `${name}() recebeu ${v}; use valores de unsigned char (converta char com (unsigned char)).`,
      );
    return Number(v);
  }
  function* library(e: Extract<Expr, { tag: 'call' }>, name: string): Work<Val | undefined> {
    if (name === 'assert') {
      if (!truthy(yield* value(e.args[0]!))) return trap(`Asserção falhou: ${e.source}`);
      return undefined;
    }
    const a: Val[] = [];
    for (const x of e.args) a.push(yield* value(x));
    yield* work();
    switch (name) {
      case 'printf': {
        const out = yield* format(e, a, 1);
        yield* emit(out);
        return BigInt(out.length);
      }
      case 'sprintf': {
        const out = yield* format(e, a, 2);
        writeBytes(a[0] as Ptr, [...out, 0], 'sprintf');
        return BigInt(out.length);
      }
      case 'snprintf': {
        const out = yield* format(e, a, 3);
        const n = Number(intArg(a[1]!));
        if (n > 0) writeBytes(a[0] as Ptr, [...out.slice(0, n - 1), 0], 'snprintf');
        return BigInt(out.length);
      }
      case 'puts': {
        const s = cstr(a[0] as Ptr, 'puts');
        yield* emit([...s, 10]);
        return 1n;
      }
      case 'putchar': {
        const c = Number(BigInt.asUintN(8, intArg(a[0]!)));
        yield* emit([c]);
        return BigInt(c);
      }
      case 'malloc':
        return new Ptr(heapAlloc(intArg(a[0]!), 'malloc'), 0);
      case 'calloc': {
        const b = heapAlloc(intArg(a[0]!) * intArg(a[1]!), 'calloc');
        b.zero();
        yield* work(per8(b.size));
        return new Ptr(b, 0);
      }
      case 'realloc': {
        const p = a[0] as Ptr,
          n = intArg(a[1]!);
        if (isNull(p)) return new Ptr(heapAlloc(n, 'realloc'), 0);
        const old = p.b;
        if (!old || old.kind !== 'heap' || p.o !== 0 || !old.alive) {
          mem.free(p);
          return trap('realloc() precisa de um ponteiro devolvido pelo malloc.');
        }
        if (n === 0n) {
          mem.free(p);
          return NULL;
        }
        const b = heapAlloc(n, 'realloc');
        const keep = Math.min(old.size, b.size);
        copyInto(b, 0, old, 0, keep);
        yield* work(per8(keep));
        mem.free(p);
        return new Ptr(b, 0);
      }
      case 'free':
        mem.free(a[0] as Ptr);
        return undefined;
      case 'abs':
      case 'labs':
      case 'llabs': {
        const v = intArg(a[0]!);
        const t = e.t!;
        if (v === MIN(t)) return trap(`${name}(${v}) não cabe em ${typeString(t)}.`);
        return v < 0n ? -v : v;
      }
      case 'atoi': {
        const s = cstr(a[0] as Ptr, 'atoi');
        yield* work(per8(s.length));
        const m = /^[ \t\n\v\f\r]*([+-]?)(\d*)/.exec(fromUtf8(s))!;
        const v = BigInt((m[1] === '-' ? '-' : '') + (m[2] || '0'));
        if (v < MIN(T.int) || v > MAX(T.int)) return trap(`atoi: ${m[1]}${m[2]} não cabe em int.`);
        return v;
      }
      case 'qsort':
        yield* qsort(a[0] as Ptr, intArg(a[1]!), intArg(a[2]!), a[3] as Ptr);
        return undefined;
      case 'strlen': {
        const s = cstr(a[0] as Ptr, 'strlen');
        yield* work(per8(s.length));
        return BigInt(s.length);
      }
      case 'strcmp':
      case 'strncmp': {
        const max = name === 'strncmp' ? Number(intArg(a[2]!)) : Infinity;
        const x = cstr(a[0] as Ptr, name, max),
          y = cstr(a[1] as Ptr, name, max);
        yield* work(per8(Math.min(x.length, y.length)));
        for (let k = 0; k < Math.min(x.length, y.length); k++)
          if (x[k] !== y[k]) return BigInt(x[k]! - y[k]!);
        return BigInt((x[Math.min(x.length, y.length)] ?? 0) - (y[Math.min(x.length, y.length)] ?? 0));
      }
      case 'strcpy':
      case 'strcat': {
        const dst = a[0] as Ptr,
          src = cstr(a[1] as Ptr, name);
        const at = name === 'strcat' ? ptrAdd(dst, BigInt(cstr(dst, 'strcat').length), 1) : dst;
        if (overlap(at, src.length + 1, a[1] as Ptr, src.length + 1))
          return trap(`${name} com regiões sobrepostas.`);
        writeBytes(at, [...src, 0], name);
        yield* work(per8(src.length + 1));
        return dst;
      }
      case 'strncpy': {
        const dst = a[0] as Ptr,
          n = Number(intArg(a[2]!));
        const src = cstr(a[1] as Ptr, name, n);
        const bytes = [...src, ...Array<number>(Math.max(0, n - src.length)).fill(0)].slice(0, n);
        if (overlap(dst, n, a[1] as Ptr, src.length)) return trap('strncpy com regiões sobrepostas.');
        writeBytes(dst, bytes, name);
        yield* work(per8(n));
        return dst;
      }
      case 'strncat': {
        const dst = a[0] as Ptr;
        const src = cstr(a[1] as Ptr, name, Number(intArg(a[2]!)));
        const at = ptrAdd(dst, BigInt(cstr(dst, 'strncat').length), 1);
        writeBytes(at, [...src, 0], name);
        yield* work(per8(src.length + 1));
        return dst;
      }
      case 'strchr': {
        const p = a[0] as Ptr;
        const s = cstr(p, 'strchr');
        const c = Number(BigInt.asUintN(8, intArg(a[1]!)));
        yield* work(per8(s.length));
        const k = c === 0 ? s.length : s.indexOf(c);
        return k < 0 ? NULL : ptrAdd(p, BigInt(k), 1);
      }
      case 'strstr': {
        const p = a[0] as Ptr;
        const h = cstr(p, 'strstr'),
          n = cstr(a[1] as Ptr, 'strstr');
        yield* work(per8(h.length + n.length));
        outer: for (let k = 0; k + n.length <= h.length; k++) {
          for (let j = 0; j < n.length; j++) if (h[k + j] !== n[j]) continue outer;
          return ptrAdd(p, BigInt(k), 1);
        }
        return NULL;
      }
      case 'memcpy':
      case 'memmove': {
        const dst = a[0] as Ptr,
          src = a[1] as Ptr,
          n = Number(intArg(a[2]!));
        const db = mem.access(dst, n, true),
          sb = mem.access(src, n, false);
        if (name === 'memcpy' && overlap(dst, n, src, n))
          return trap('memcpy com regiões sobrepostas; use memmove.');
        copyInto(db, dst.o, sb, src.o, n);
        yield* work(per8(n));
        return dst;
      }
      case 'memset': {
        const dst = a[0] as Ptr,
          n = Number(intArg(a[2]!));
        const b = mem.access(dst, n, true);
        b.bytes.fill(Number(BigInt.asUintN(8, intArg(a[1]!))), dst.o, dst.o + n);
        b.init.fill(1, dst.o, dst.o + n);
        b.clearPtrs(dst.o, n);
        yield* work(per8(n));
        return dst;
      }
      case 'memcmp': {
        const x = a[0] as Ptr,
          y = a[1] as Ptr,
          n = Number(intArg(a[2]!));
        const xb = mem.access(x, n, false),
          yb = mem.access(y, n, false);
        yield* work(per8(n));
        for (let k = 0; k < n; k++) {
          if (!xb.init[x.o + k] || !yb.init[y.o + k]) return trap('memcmp leu bytes não inicializados.');
          const diff = xb.bytes[x.o + k]! - yb.bytes[y.o + k]!;
          if (diff) return BigInt(diff);
        }
        return 0n;
      }
      case 'sqrt':
        return Math.sqrt(num(a[0]!));
      case 'pow':
        return Math.pow(num(a[0]!), num(a[1]!));
      case 'fabs':
        return Math.abs(num(a[0]!));
      case 'floor':
        return Math.floor(num(a[0]!));
      case 'ceil':
        return Math.ceil(num(a[0]!));
      case 'round': {
        const x = num(a[0]!);
        const t = Math.trunc(x);
        return Math.abs(x - t) >= 0.5 ? t + Math.sign(x) : t;
      }
      case 'fmin':
      case 'fmax': {
        const x = num(a[0]!),
          y = num(a[1]!);
        if (Number.isNaN(x)) return y;
        if (Number.isNaN(y)) return x;
        return name === 'fmin' ? Math.min(x, y) : Math.max(x, y);
      }
      case 'isdigit':
      case 'isalpha':
      case 'isalnum':
      case 'isspace':
      case 'isupper':
      case 'islower': {
        const c = ctype(name, intArg(a[0]!));
        const ch = c >= 0 && c < 128 ? String.fromCharCode(c) : '';
        const test = {
          isdigit: /[0-9]/,
          isalpha: /[A-Za-z]/,
          isalnum: /[A-Za-z0-9]/,
          isspace: /[ \t\n\v\f\r]/,
          isupper: /[A-Z]/,
          islower: /[a-z]/,
        }[name];
        return ch && test.test(ch) ? 1n : 0n;
      }
      case 'toupper':
      case 'tolower': {
        const c = ctype(name, intArg(a[0]!));
        if (name === 'toupper' && c >= 97 && c <= 122) return BigInt(c - 32);
        if (name === 'tolower' && c >= 65 && c <= 90) return BigInt(c + 32);
        return BigInt(c);
      }
    }
    if (name.startsWith('value_')) return makeValue(name, a);
    return trap(`Função ${name} indisponível.`);
  }
  function* qsort(base: Ptr, count: bigint, width: bigint, cmp: Ptr): Work<void> {
    const n = Number(count),
      size = Number(width);
    if (n <= 1) return;
    if (size <= 0) return trap('qsort com tamanho de elemento 0.');
    if (!cmp.f) return trap('qsort precisa de uma função comparadora.');
    const total = n * size;
    const b = mem.access(base, total, true);
    const tmp = mem.alloc('stack', total, 'a área temporária do qsort');
    frame().blocks.push(tmp);
    // Intercalação estável de baixo para cima: o resultado não depende de detalhes da implementação.
    let src: [Block, number] = [b, base.o],
      dst: [Block, number] = [tmp, 0];
    for (let run = 1; run < n; run *= 2) {
      for (let lo = 0; lo < n; lo += 2 * run) {
        const mid = Math.min(lo + run, n),
          hi = Math.min(lo + 2 * run, n);
        let i = lo,
          j = mid,
          k = lo;
        while (i < mid && j < hi) {
          yield* work();
          const r = (yield* invoke(cmp.f, [
            new Ptr(src[0], src[1] + i * size),
            new Ptr(src[0], src[1] + j * size),
          ])) as bigint | undefined;
          if (r === undefined) return trap('O comparador do qsort terminou sem return.');
          if (r <= 0n) copyInto(dst[0], dst[1] + k++ * size, src[0], src[1] + i++ * size, size);
          else copyInto(dst[0], dst[1] + k++ * size, src[0], src[1] + j++ * size, size);
        }
        while (i < mid) copyInto(dst[0], dst[1] + k++ * size, src[0], src[1] + i++ * size, size);
        while (j < hi) copyInto(dst[0], dst[1] + k++ * size, src[0], src[1] + j++ * size, size);
      }
      [src, dst] = [dst, src];
      yield* work(per8(total));
    }
    if (src[0] !== b) copyInto(b, base.o, tmp, 0, total);
    mem.kill(tmp);
    frame().blocks.splice(frame().blocks.indexOf(tmp), 1);
  }

  // ---------- Value (dungeon.h) ----------
  const valueDef = (d.value as { def: { fields: Field[]; size: number } }).def;
  const vf = (name: string) => valueDef.fields.find((f) => f.name === name)!;
  const listField = (rec: CType, name: string) =>
    (rec as { def: { fields: Field[] } }).def.fields.find((f) => f.name === name)!;
  function makeValue(name: string, a: Val[]): Block {
    const agg = mem.temp(valueDef.size);
    agg.zero();
    const kind = (k: (typeof VALUE_KINDS)[number]) =>
      writeRaw(agg, vf('kind').offset, T.int, BigInt(VALUE_KINDS.indexOf(k)));
    switch (name) {
      case 'value_null':
        kind('VALUE_NULL');
        break;
      case 'value_bool':
        kind('VALUE_BOOL');
        writeRaw(agg, vf('b').offset, T.bool, a[0]!);
        break;
      case 'value_int':
        kind('VALUE_INT');
        writeRaw(agg, vf('i').offset, T.long, a[0]!);
        break;
      case 'value_double':
        kind('VALUE_DOUBLE');
        writeRaw(agg, vf('d').offset, T.double, a[0]!);
        break;
      case 'value_str':
        kind('VALUE_STRING');
        writeRaw(agg, vf('s').offset, vf('s').type, a[0]!);
        break;
      case 'value_enum':
        kind('VALUE_ENUM');
        writeRaw(agg, vf('type').offset, vf('type').type, a[0]!);
        writeRaw(agg, vf('i').offset, T.long, a[1]!);
        break;
      case 'value_list': {
        kind('VALUE_LIST');
        const l = vf('list');
        writeRaw(agg, l.offset + listField(l.type, 'len').offset, T.int, a[1]!);
        writeRaw(agg, l.offset + listField(l.type, 'items').offset, listField(l.type, 'items').type, a[0]!);
        break;
      }
      case 'value_map': {
        kind('VALUE_MAP');
        const m = vf('map');
        writeRaw(agg, m.offset + listField(m.type, 'len').offset, T.int, a[2]!);
        writeRaw(agg, m.offset + listField(m.type, 'keys').offset, listField(m.type, 'keys').type, a[0]!);
        writeRaw(agg, m.offset + listField(m.type, 'values').offset, listField(m.type, 'values').type, a[1]!);
        break;
      }
    }
    return agg;
  }

  // ---------- API do jogo ----------
  function actionError<R>(site: Pos, call: () => R): R {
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
  function* hostCall(e: Extract<Expr, { tag: 'call' }>, info: Host): Work<Val | undefined> {
    const args: Val[] = [];
    for (const a of e.args) args.push(yield* value(a));
    if (!host.isCallable(info.name))
      throw new ScriptError({
        kind: 'action',
        message: `Operação ${info.name} indisponível.`,
        line: e.line,
        column: e.column,
      });
    let out: Ptr | null = null;
    if (info.out) {
      out = args.pop() as Ptr;
      mem.access(out, sizeOf(info.out), true);
    }
    const count = { nodes: 0 };
    const input = args.map((v, i) => encode(v, info.params[i]!, count, 0));
    if (count.nodes > args.length) yield* work(count.nodes - args.length);
    yield* flush();
    const reply = actionError(e, () => host.call(info.name, input));
    if (meter) {
      meter.instructions++;
      meter.apiCalls++;
      meter.gameplayTicks += reply.ticks;
    }
    yield { line: e.line, column: e.column, ticks: reply.ticks, ...(reply.wait && { wait: reply.wait }) };
    const raw = reply.wait ? actionError(e, () => reply.wait!.finish()) : reply.value;
    if (info.out) {
      if (raw == null) return 0n;
      if (mem.hostBytes > C_LIMITS.hostData / 2) collectHost();
      mem.write(out!, info.out, decode(raw, info.out, 0));
      return 1n;
    }
    if (info.result === 'void') return undefined;
    // Recolhe dados antigos antes de decodificar: durante a decodificação nada novo está enraizado.
    if (mem.hostBytes > C_LIMITS.hostData / 2) collectHost();
    const v = decode(raw, e.t!, 0);
    if (v instanceof Ptr || v instanceof Block) pins.push(v);
    return v;
  }
  const enumDef = (t: CType) => (t as { def: { api?: string; members: string[] } }).def;
  function encode(v: Val, t: CType, count: { nodes: number }, depth: number): BoundaryValue {
    if (++count.nodes > BOUNDARY_LIMITS.nodes || depth > BOUNDARY_LIMITS.depth)
      throw new HostError('Valor C excede a fronteira do jogo.');
    switch (t.k) {
      case 'int': {
        if (t.name === 'bool') return truthy(v);
        const n = Number(v as bigint);
        if (!Number.isSafeInteger(n)) throw new HostError('Inteiro C fora do intervalo exato da API.');
        return n;
      }
      case 'enum': {
        const def = enumDef(t);
        const name = def.members[Number(v as bigint)];
        if (name === undefined || !def.api)
          throw new HostError(`Valor ${v} fora do catálogo ${def.api ?? 'enum'}.`);
        return { kind: 'enum', namespace: apiNamespace(def.api), name };
      }
      case 'float':
        if (!Number.isFinite(v as number)) throw new HostError('A API não admite número não finito.');
        return { kind: 'float', value: v as number };
      case 'ptr': {
        const p = v as Ptr;
        if (isNull(p)) return null;
        const to = pointee(t);
        if (to.k === 'int' && sizeOf(to) === 1) {
          const s = fromUtf8(cstr(p, 'texto da API'));
          if (s.length > BOUNDARY_LIMITS.text) throw new HostError('Texto C excede a fronteira do jogo.');
          return s;
        }
        return encode(mem.read(p, to), to, count, depth + 1);
      }
      case 'record': {
        const agg = v as Block;
        if (t.def === valueDef) return encodeValue(agg, 0, count, depth);
        return encodeList(agg, 0, t, count, depth);
      }
    }
    throw new HostError(`A API não transporta ${typeString(t)}.`);
  }
  /** Struct {len, items} (IntArray, ValueArray...) → lista. */
  function encodeList(
    b: Block,
    off: number,
    t: CType,
    count: { nodes: number },
    depth: number,
  ): BoundaryValue {
    const fields = (t as { def: { fields: Field[] } }).def.fields;
    const len = Number(readRaw(b, off + fields[0]!.offset, T.int) as bigint);
    const items = readRaw(b, off + fields[1]!.offset, fields[1]!.type) as Ptr;
    if (len < 0 || len > BOUNDARY_LIMITS.collection)
      throw new HostError('Lista C fora do limite da fronteira.');
    const et = pointee(fields[1]!.type);
    const out: BoundaryValue[] = [];
    for (let i = 0; i < len; i++)
      out.push(encode(mem.read(ptrAdd(items, BigInt(i), sizeOf(et)), et), et, count, depth + 1));
    return { kind: 'list', items: out };
  }
  function encodeValue(b: Block, off: number, count: { nodes: number }, depth: number): BoundaryValue {
    if (depth > BOUNDARY_LIMITS.depth) throw new HostError('Value aninhado demais.');
    const at = (n: string) => off + vf(n).offset;
    const kind = VALUE_KINDS[Number(readRaw(b, at('kind'), T.int) as bigint)];
    switch (kind) {
      case 'VALUE_NULL':
        return null;
      case 'VALUE_BOOL':
        return truthy(readRaw(b, at('b'), T.bool));
      case 'VALUE_INT': {
        const n = Number(readRaw(b, at('i'), T.long) as bigint);
        if (!Number.isSafeInteger(n)) throw new HostError('Inteiro C fora do intervalo exato da API.');
        return n;
      }
      case 'VALUE_DOUBLE':
        return encode(readRaw(b, at('d'), T.double), T.double, count, depth);
      case 'VALUE_STRING':
        return encode(readRaw(b, at('s'), vf('s').type), vf('s').type, count, depth);
      case 'VALUE_ENUM': {
        const type = fromUtf8(cstr(readRaw(b, at('type'), vf('type').type) as Ptr, 'value_enum'));
        const et = d.enums.get(apiNamespace(type));
        if (!et) throw new HostError(`Catálogo ${type} desconhecido em value_enum.`);
        return encode(readRaw(b, at('i'), T.long), et, count, depth);
      }
      case 'VALUE_LIST':
        return encodeList(b, at('list'), vf('list').type, count, depth);
      case 'VALUE_MAP': {
        const m = vf('map');
        const fields = (m.type as { def: { fields: Field[] } }).def.fields;
        const len = Number(readRaw(b, at('map') + fields[0]!.offset, T.int) as bigint);
        const keys = readRaw(b, at('map') + fields[1]!.offset, fields[1]!.type) as Ptr;
        const vals = readRaw(b, at('map') + fields[2]!.offset, fields[2]!.type) as Ptr;
        if (len < 0 || len > BOUNDARY_LIMITS.collection)
          throw new HostError('Map C fora do limite da fronteira.');
        const items: [BoundaryValue, BoundaryValue][] = [];
        for (let i = 0; i < len; i++)
          items.push([
            encode(mem.read(ptrAdd(keys, BigInt(i), valueDef.size), d.value), d.value, count, depth + 1),
            encode(mem.read(ptrAdd(vals, BigInt(i), valueDef.size), d.value), d.value, count, depth + 1),
          ]);
        return { kind: 'map', items };
      }
    }
    throw new HostError('Value com tipo (kind) inválido.');
  }

  // Dados do jogo vivem em blocos 'host' somente leitura, recolhidos quando nenhum ponteiro os alcança.
  function hostBlock(size: number, name: string): Block {
    if (mem.hostBytes + size > C_LIMITS.hostData)
      throw new HostError('Dados do jogo retidos demais (libere referências antigas).');
    const b = mem.alloc('host', size, name);
    b.init.fill(1);
    return b;
  }
  let gcMark = 0;
  function collectHost() {
    const mark = ++gcMark;
    const pending: Block[] = [];
    const reach = (p: Ptr | undefined) => {
      const b = p?.b;
      if (b && b.kind === 'host' && b.mark !== mark) {
        b.mark = mark;
        pending.push(b);
      }
    };
    const scan = (b: Block) => {
      if (b.ptrs) for (const p of b.ptrs.values()) reach(p);
    };
    for (const b of mem.roots) scan(b);
    for (const fr of frames)
      for (const s of fr.env.values()) if (!(s instanceof Block) && s.v instanceof Ptr) reach(s.v);
    for (const v of pins) {
      if (v instanceof Ptr) reach(v);
      else if (v instanceof Block) scan(v);
    }
    while (pending.length) scan(pending.pop()!);
    for (const b of [...mem.hosts]) if (b.mark !== mark) mem.kill(b);
  }
  function hostString(s: string): Ptr {
    const bytes = utf8(s);
    const b = hostBlock(bytes.length + 1, 'texto');
    b.bytes.set(bytes);
    b.readonly = true;
    return new Ptr(b, 0);
  }
  function decode(raw: BoundaryValue | undefined, t: CType, depth: number): Val {
    if (depth > BOUNDARY_LIMITS.depth) throw new HostError('Resposta excede a fronteira C.');
    switch (t.k) {
      case 'int':
        if (t.name === 'bool') return raw ? 1n : 0n;
        return wrap(t, BigInt(Math.trunc(scalar(raw))));
      case 'float':
        return t.size === 4 ? Math.fround(scalar(raw)) : scalar(raw);
      case 'enum':
        return BigInt(enumIndex(raw, t));
      case 'ptr':
        if (raw == null) return NULL;
        return hostString(typeof raw === 'string' ? raw : JSON.stringify(raw));
      case 'record': {
        const agg = mem.temp(t.def.size);
        agg.zero();
        writeInto(agg, 0, raw, t, depth);
        return agg;
      }
    }
    throw new HostError(`A API não devolve ${typeString(t)}.`);
  }
  function scalar(raw: BoundaryValue | undefined): number {
    if (raw == null) return 0;
    if (typeof raw === 'number') return raw;
    if (typeof raw === 'boolean') return +raw;
    if (typeof raw === 'object' && raw.kind === 'float') return raw.value;
    if (typeof raw === 'object' && raw.kind === 'enum') {
      const et = d.enums.get(raw.namespace);
      return et ? enumIndex(raw, et) : 0;
    }
    return 0;
  }
  function enumIndex(raw: BoundaryValue | undefined, t: CType): number {
    const def = enumDef(t);
    if (raw == null) return 0;
    if (typeof raw === 'string') return Math.max(0, def.members.indexOf(raw));
    if (typeof raw === 'number') return raw;
    if (typeof raw === 'object' && raw.kind === 'enum') return Math.max(0, def.members.indexOf(raw.name));
    return 0;
  }
  const itemsOf = (raw: BoundaryValue | undefined): BoundaryValue[] => {
    if (raw == null || typeof raw !== 'object') return [];
    if (raw.kind === 'coordinate') return [raw.x, raw.y];
    if (raw.kind === 'list' || raw.kind === 'tuple' || raw.kind === 'set') return raw.items;
    if (raw.kind === 'map') return raw.items.map(([k, v]) => ({ kind: 'list', items: [k, v] }));
    return [];
  };
  /** Grava um valor da API dentro de um bloco (structs de dungeon.h). */
  function writeInto(b: Block, off: number, raw: BoundaryValue | undefined, t: CType, depth: number): void {
    if (t.k !== 'record') {
      writeRaw(b, off, t, decode(raw, t, depth + 1));
      return;
    }
    if (t.def === valueDef) return writeValue(b, off, raw, depth);
    const fields = t.def.fields!;
    if (fields[0]!.name === 'keys' || fields[1]?.name === 'keys') {
      const items = raw && typeof raw === 'object' && raw.kind === 'map' ? raw.items : [];
      writeRaw(b, off + fields[0]!.offset, T.int, BigInt(items.length));
      writeRaw(
        b,
        off + fields[1]!.offset,
        fields[1]!.type,
        array(
          items.map((x) => x[0]),
          d.value,
          depth,
        ),
      );
      writeRaw(
        b,
        off + fields[2]!.offset,
        fields[2]!.type,
        array(
          items.map((x) => x[1]),
          d.value,
          depth,
        ),
      );
      return;
    }
    const items = itemsOf(raw);
    writeRaw(b, off + fields[0]!.offset, T.int, BigInt(items.length));
    writeRaw(b, off + fields[1]!.offset, fields[1]!.type, array(items, pointee(fields[1]!.type), depth));
  }
  function array(items: BoundaryValue[], et: CType, depth: number): Ptr {
    if (!items.length) return NULL;
    const size = sizeOf(et);
    const b = hostBlock(items.length * size, 'lista');
    items.forEach((x, i) => writeInto(b, i * size, x, et, depth + 1));
    b.readonly = true;
    return new Ptr(b, 0);
  }
  function writeValue(b: Block, off: number, raw: BoundaryValue | undefined, depth: number): void {
    const at = (n: string) => off + vf(n).offset;
    const kind = (k: (typeof VALUE_KINDS)[number]) =>
      writeRaw(b, at('kind'), T.int, BigInt(VALUE_KINDS.indexOf(k)));
    if (raw == null) return kind('VALUE_NULL');
    if (typeof raw === 'boolean') {
      kind('VALUE_BOOL');
      return writeRaw(b, at('b'), T.bool, raw ? 1n : 0n);
    }
    if (typeof raw === 'number') {
      kind('VALUE_INT');
      return writeRaw(b, at('i'), T.long, BigInt(raw));
    }
    if (typeof raw === 'string') {
      kind('VALUE_STRING');
      return writeRaw(b, at('s'), vf('s').type, hostString(raw));
    }
    switch (raw.kind) {
      case 'float':
        kind('VALUE_DOUBLE');
        return writeRaw(b, at('d'), T.double, raw.value);
      case 'enum': {
        kind('VALUE_ENUM');
        const et = d.enums.get(raw.namespace);
        writeRaw(b, at('i'), T.long, BigInt(et ? enumIndex(raw, et) : 0));
        return writeRaw(b, at('type'), vf('type').type, hostString(cEnumName(raw.namespace)));
      }
      case 'map':
        kind('VALUE_MAP');
        return writeInto(b, at('map'), raw, vf('map').type, depth);
      default:
        kind('VALUE_LIST');
        return writeInto(b, at('list'), raw, vf('list').type, depth);
    }
  }

  // ---------- programa ----------
  function* program(): Generator<Step, void, void> {
    frames.push({ name: 'main', func: null, env: new Map(), blocks: [], scope: [], pos, callLine: 1 });
    for (const v of model.globals) {
      const b = mem.alloc('global', sizeOf(v.type), `a variável ${v.name}`);
      b.zero();
      globals.set(v, b);
    }
    for (const v of model.globals) if (v.init) yield* initialize(globals.get(v)!, v, v.init);
    yield* invoke(model.main, []);
    if (workUnits) {
      workUnits = 0;
      if (meter) meter.computeTicks++;
      yield { line: pos.line, column: pos.column, ticks: 1 };
    }
    if (pending.length) host.print(fromUtf8(pending));
    pending = [];
  }

  // ---------- inspeção ----------
  const stack = (): FrameView[] =>
    frames.slice(1).map((f) => ({ fn: f.name, line: f.pos.line, callLine: f.callLine, args: [] }));
  function visible(f: Frame): [string, Cell | Block, CType][] {
    const out = new Map<string, [Cell | Block, CType]>();
    for (const [v, b] of globals) out.set(v.name, [b, v.type]);
    for (const [v, s] of f.env) out.set(v.name, [s, v.type]);
    return [...out].map(([n, [s, t]]) => [n, s, t]);
  }
  function show(s: Cell | Block, t: CType): string {
    try {
      if (!(s instanceof Block)) return s.v === undefined ? '?' : text(s.v, t, 2);
      return textAt(s, 0, t, 2);
    } catch {
      return '?';
    }
  }
  function textAt(b: Block, off: number, t: CType, depth: number): string {
    if (t.k === 'array') {
      if (isInt(t.of) && sizeOf(t.of) === 1 && b.init[off]) {
        const end = b.bytes.indexOf(0, off);
        if (end >= 0 && end < off + sizeOf(t)) return JSON.stringify(fromUtf8(b.bytes.subarray(off, end)));
      }
      const n = Math.min(t.len ?? 0, 20);
      const parts = Array.from({ length: n }, (_, i) =>
        depth ? textAt(b, off + i * sizeOf(t.of), t.of, depth - 1) : '…',
      );
      return `{${parts.join(', ')}${(t.len ?? 0) > n ? ', …' : ''}}`;
    }
    if (t.k === 'record') {
      if (!depth) return '{…}';
      return `{${t.def.fields!.map((f) => `${f.name} = ${textAt(b, off + f.offset, f.type, depth - 1)}`).join(', ')}}`;
    }
    for (let k = 0; k < sizeOf(t); k++) if (!b.init[off + k]) return '?';
    return text(readRaw(b, off, t), t, depth);
  }
  function text(v: Val, t: CType, depth: number): string {
    if (v instanceof Block) return textAt(v, 0, t, depth);
    if (v instanceof Ptr) {
      if (isNull(v)) return 'NULL';
      if (v.f) return `&${v.f.name}`;
      const to = pointee(t);
      if (to.k === 'int' && sizeOf(to) === 1 && v.b?.alive) {
        const end = v.b.bytes.indexOf(0, v.o);
        if (end >= 0 && v.b.init[v.o])
          return `${hex(v)} ${JSON.stringify(fromUtf8(v.b.bytes.subarray(v.o, end)))}`;
      }
      return hex(v);
    }
    if (typeof v === 'number')
      return t.k === 'float' && t.size === 4 ? String(Number(v.toPrecision(9))) : String(v);
    if (t.k === 'enum') {
      const def = enumDef(t);
      const name = def.members[Number(v)];
      if (def.api && name !== undefined)
        return def.api === 'ValueKind' ? name : cEnumerator(apiNamespace(def.api), name);
      return String(v);
    }
    if (t.k === 'int' && t.name === 'bool') return v ? 'true' : 'false';
    if (t.k === 'int' && sizeOf(t) === 1 && v >= 32n && v < 127n)
      return `${v} '${String.fromCharCode(Number(v))}'`;
    return String(v);
  }
  const node = (s: Cell | Block, t: CType): ValueNode => {
    const type = typeString(t);
    const out: ValueNode = { type, text: show(s, t).slice(0, 120) };
    if (t.k === 'array') out.size = t.len ?? 0;
    return out;
  };
  function release() {
    frames.length = 0;
    pins.length = 0;
    pending = [];
    probe = null;
  }

  const generator = program();
  return {
    stats,
    next() {
      if (cancelled) return { done: true, value: undefined };
      try {
        return generator.next();
      } catch (error) {
        errors ??= stack();
        if (pending.length) host.print(fromUtf8(pending));
        release();
        cancelled = true;
        if (error instanceof CTrap || error instanceof HostError)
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
    depth: () => Math.max(frames.length - 1, 0),
    stack,
    errorStack: () => errors ?? stack(),
    callNames: () => stack().map((f) => f.fn),
    inspect: () =>
      frames.slice(1).map((f) => ({
        name: f.name,
        vars: visible(f)
          .slice(0, 40)
          .map(([n, s, t]) => [n, show(s, t)] as [string, string]),
      })),
    frameValues(index) {
      const f = frames[index + 1];
      return (
        f &&
        visible(f)
          .slice(0, 40)
          .map(([n, s, t]) => [n, node(s, t)] as [string, ValueNode])
      );
    },
    result(name) {
      for (const [v, b] of globals)
        if (v.name === name) {
          try {
            const t = v.type;
            if (t.k === 'array') {
              if (isInt(t.of) && sizeOf(t.of) === 1) return fromUtf8(cstr(new Ptr(b, 0), name));
              const items: BoundaryValue[] = [];
              for (let i = 0; i < (t.len ?? 0); i++)
                items.push(encode(mem.read(new Ptr(b, i * sizeOf(t.of)), t.of), t.of, { nodes: 0 }, 1));
              return { kind: 'list', items };
            }
            return encode(mem.read(new Ptr(b, 0), t), t, { nodes: 0 }, 0);
          } catch (error) {
            if (error instanceof CTrap) throw new HostError(error.message);
            throw error;
          }
        }
      return undefined;
    },
    storedPositions() {
      const found = new Set<string>();
      for (const f of frames)
        for (const [v, s] of f.env) {
          if (!(s instanceof Block)) continue;
          const t = v.type;
          try {
            if (t.k === 'array' && t.len === 2 && isInt(t.of) && s.init.every((x) => x))
              found.add(`${readRaw(s, 0, t.of)},${readRaw(s, sizeOf(t.of), t.of)}`);
            else if (t.k === 'record' && t.def.fields?.length === 2 && t.def.fields[1]!.name === 'items') {
              const len = readRaw(s, 0, T.int) as bigint;
              const items = readRaw(s, t.def.fields[1]!.offset, t.def.fields[1]!.type) as Ptr;
              const et = pointee(t.def.fields[1]!.type);
              if (len === 2n && et.k === 'int' && items.b?.alive)
                found.add(`${readRaw(items.b, items.o, et)},${readRaw(items.b, items.o + 4, et)}`);
            }
          } catch {
            // posição incompleta: ignorada
          }
        }
      return found;
    },
    observe(root, budget) {
      const f = frames.at(-1);
      if (!f || frames.length < 2) throw new HostError('Sem escopo C ativo.');
      const vars = new Map(visible(f).map(([n, s, t]) => [n, [s, t] as const]));
      const evaluate = (e: Expr): Val => {
        if (--budget < 0) throw new HostError('Orçamento de Watch excedido.');
        switch (e.tag) {
          case 'paren':
            return evaluate(e.x);
          case 'int':
            return BigInt(e.raw.replace(/[uUlL]+$/, ''));
          case 'float':
            return Number(e.raw.replace(/[fF]$/, ''));
          case 'char':
            return BigInt(e.value);
          case 'ident': {
            if (e.name === 'true' || e.name === 'false') return e.name === 'true' ? 1n : 0n;
            const found = vars.get(e.name);
            if (!found) {
              const en = d.enumerators.get(e.name);
              if (en) return en.value;
              throw new HostError(`${e.name} não está visível.`);
            }
            const [s, t] = found;
            if (t.k === 'array' || t.k === 'record') throw new HostError(`${e.name} não é um valor escalar.`);
            if (s instanceof Block) {
              for (let k = 0; k < sizeOf(t); k++)
                if (!s.init[k]) throw new HostError(`${e.name} ainda não tem valor.`);
              return readRaw(s, 0, t);
            }
            if (s.v === undefined) throw new HostError(`${e.name} ainda não tem valor.`);
            return s.v;
          }
          case 'unary': {
            const x = evaluate(e.x);
            if (e.op === '!') return truthy(x) ? 0n : 1n;
            if (e.op === '-') return typeof x === 'bigint' ? -x : -(x as number);
            break;
          }
          case 'logical': {
            const a = truthy(evaluate(e.l));
            if (e.op === '&&') return a && truthy(evaluate(e.r)) ? 1n : 0n;
            return a || truthy(evaluate(e.r)) ? 1n : 0n;
          }
          case 'binary': {
            let a = evaluate(e.l),
              b = evaluate(e.r);
            if (a instanceof Ptr || b instanceof Ptr) {
              if (a instanceof Ptr && b instanceof Ptr && (e.op === '==' || e.op === '!='))
                return ptrCompare(e.op, a, b);
              throw new HostError('Watch C compara ponteiros só com == e !=.');
            }
            if (typeof a === 'bigint' && typeof b === 'number') a = Number(a);
            if (typeof b === 'bigint' && typeof a === 'number') b = Number(b);
            try {
              return arith(e.op, a, b, typeof a === 'number' ? T.double : T.llong);
            } catch (error) {
              if (error instanceof CTrap) throw new HostError(error.message);
              throw error;
            }
          }
        }
        throw new HostError('Watch C aceita apenas variáveis, literais e operadores sem efeitos.');
      };
      return evaluate(root);
    },
  };
}

/** Texto curto de um valor observado (Watch). */
export function inspectC(v: Val): ValueNode {
  if (typeof v === 'bigint') return { type: 'int', text: String(v) };
  if (typeof v === 'number') return { type: 'double', text: String(v) };
  if (v instanceof Ptr) return { type: 'ponteiro', text: hex(v) };
  return { type: 'struct', text: '{…}' };
}
