/** Máquina do C++ do jogo: interpretador por geradores, memória virtual tipada, RAII e exceções. */
import { BOUNDARY_LIMITS, type BoundaryValue } from '../boundaryValue';
import { floatBody, formatC, type FormatArg } from '../c/format';
import { fromUtf8, utf8 } from '../c/lexer';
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
import type { Block, Expr, Pos, Stmt, VarDecl } from './ast';
import type { Model } from './checker';
import { cppEnumerator } from './headers';
import {
  isDerived,
  isLib,
  needsDtor,
  range,
  typeString,
  unqual,
  type ClassInfo,
  type FuncInfo,
  type IntName,
  type LambdaInfo,
  type Plan,
  type Ty,
  type Var,
} from './types';

export const CPP_LIMITS = {
  frames: 48,
  /** Itens de um contêiner ou array. */
  elements: 100_000,
  /** Alocações vivas de new. */
  heap: 10_000,
  text: 2_000,
} as const;

export type CppHost = RuntimeHost<BoundaryValue | undefined> & { feature?(name: string): boolean };
type Step = RuntimeStep<BoundaryValue | undefined>;
type Work<T> = Generator<Step, T, void>;
type Flow = undefined | 'break' | 'continue' | 'return';
type Tag = 'box' | 'arr' | 'obj' | 'str' | 'vec' | 'map' | 'set' | 'pair' | 'opt';

/** Armazenamento: variável (box), array, objeto, std::string, contêineres. */
class H {
  alive = true;
  /** 0 pilha/estático, 1 new, 2 new[]. */
  heap: 0 | 1 | 2 = 0;
  cls: ClassInfo | null = null;
  constructor(
    public tag: Tag,
    public s: V[],
    public id: number,
  ) {}
}
/** Ponteiro, referência, iterador ou lvalue: posição i de h (-1 = o próprio objeto). */
class P {
  constructor(
    public h: H | null,
    public i: number,
  ) {}
}
/** const char*: bytes imutáveis e deslocamento. */
class CS {
  constructor(
    public b: number[],
    public o: number,
  ) {}
}
class Fn {
  constructor(public f: FuncInfo) {}
}
class Lam {
  constructor(
    public info: LambdaInfo,
    public caps: P[],
    public self: P | null,
  ) {}
}
class VB {
  constructor(public b: BoundaryValue) {}
}
type V = number | boolean | string | H | P | CS | Fn | Lam | VB | undefined;
const NULLP = new P(null, 0);
const COUT = '#cout',
  NULLOPT = '#nullopt',
  ENDL = '#endl';

/** Exceção C++ em voo (capturável só por catch do jogador). */
class CppThrow {
  constructor(
    public v: V,
    public t: Ty,
  ) {}
}
class Trap extends Error {}
const trap = (message: string): never => {
  throw new Trap(message);
};

interface Local {
  box: H;
  t: Ty;
}
interface Frame {
  name: string;
  f: FuncInfo | null;
  env: Map<Var, P>;
  self: P | null;
  scope: Local[];
  temps: Local[];
  pos: Pos;
  callLine: number;
  ret?: V | P;
  caught: CppThrow[];
  hidden?: boolean;
}

export interface CppExecution extends RuntimeExecution<BoundaryValue | undefined> {
  readonly stats: { userCalls: number; allocations: number; readonly leaks: number };
  result(name: string): BoundaryValue | undefined;
  frameValues(index: number): [string, ValueNode][] | undefined;
  storedPositions(): Set<string>;
  observe(node: Expr, budget: number): number | boolean;
}

const INT64 = (n: IntName) => range(n)[1] === Number.MAX_SAFE_INTEGER;
const signedInt = (n: IntName) => range(n)[0] < 0;
const bitsOf = (n: IntName) => (INT64(n) ? 64 : Math.log2(range(n)[1] - range(n)[0] + 1));
const isCharT = (t: Ty) => t.k === 'int' && (t.n === 'char' || t.n === 'schar' || t.n === 'uchar');
const scalarT = (t: Ty) => {
  const u = unqual(t);
  return (
    u.k === 'int' || u.k === 'float' || u.k === 'bool' || u.k === 'enum' || u.k === 'ptr' || u.k === 'nullptr'
  );
};
const strip = (e: Expr): Expr => (e.tag === 'paren' ? strip(e.x) : e);

/** Texto de um double como o std::cout padrão (%g, precisão 6). */
export function cppDouble(x: number): string {
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x < 0 ? '-inf' : 'inf';
  return (x < 0 || Object.is(x, -0) ? '-' : '') + floatBody(Math.abs(x), 'g', 6, false);
}
/** Texto de um Value (fronteira da API). */
export function valueText(b: BoundaryValue): string {
  if (b === null) return 'null';
  if (typeof b === 'boolean') return b ? 'true' : 'false';
  if (typeof b === 'number') return String(b);
  if (typeof b === 'string') return b;
  switch (b.kind) {
    case 'float':
      return cppDouble(b.value);
    case 'enum':
      return cppEnumerator(b.namespace, b.name);
    case 'coordinate':
      return `(${b.x}, ${b.y})`;
    case 'map':
      return `{${b.items.map(([k, v]) => `${valueText(k)}: ${valueText(v)}`).join(', ')}}`;
    default:
      return `[${b.items.map(valueText).join(', ')}]`;
  }
}

export function executeCpp(model: Model, host: CppHost, initialMeter?: ExecutionMeter): CppExecution {
  let hid = 0;
  const mk = (tag: Tag, s: V[]) => {
    if (s.length > CPP_LIMITS.elements) trap(`Contêiner com mais de ${CPP_LIMITS.elements} itens.`);
    return new H(tag, s, ++hid);
  };
  const globals = new Map<Var, P>();
  const finals = new Map<string, BoundaryValue>();
  const built: Local[] = [];
  const heapLive = new Set<H>();
  const literals = new WeakMap<Expr, V>();
  const coutBox = mk('box', [COUT]);
  const stats = {
    userCalls: 0,
    allocations: 0,
    get leaks() {
      return heapLive.size;
    },
  };
  let probe: Probe | null = null,
    meter = initialMeter,
    pos: Pos = { line: 1, column: 1, start: 0, end: 0 },
    errors: FrameView[] | undefined,
    W = 0,
    cancelled = false,
    pending: number[] = [];
  const frames: Frame[] = [];
  const frame = () => frames.at(-1)!;

  // ---------- custo ----------
  function* drain(): Work<void> {
    const ticks = Math.floor(W / 4);
    W %= 4;
    if (meter) {
      meter.instructions++;
      meter.computeTicks += ticks;
    }
    yield { line: pos.line, column: pos.column, ticks };
  }
  function* work(units: number): Work<void> {
    W += units;
    if (W >= 4) yield* drain();
  }
  function* flush(): Work<void> {
    if (!W) return;
    W = 0;
    if (meter) meter.computeTicks++;
    yield { line: pos.line, column: pos.column, ticks: 1 };
  }
  const bulk = (n: number) => Math.ceil(n / 8);

  // ---------- memória ----------
  function deref(p: P): V {
    if (!(p instanceof P)) return trap('Ponteiro inválido.');
    if (!p.h) return trap('Acesso por ponteiro nulo (nullptr).');
    if (!p.h.alive) return trap('Acesso a memória já destruída (ponteiro ou referência pendente).');
    if (p.i === -1) return p.h;
    if (p.i < 0 || p.i >= p.h.s.length)
      return trap(`Acesso fora dos limites: posição ${p.i} de ${p.h.s.length}.`);
    return p.h.s[p.i];
  }
  function store(p: P, v: V) {
    deref(p);
    if (p.i === -1) trap('Atribuição inválida ao objeto inteiro.');
    p.h!.s[p.i] = v;
  }
  const objOf = (p: P): H => {
    const v = deref(p);
    if (!(v instanceof H) || v.tag !== 'obj') return trap('O ponteiro não aponta para um objeto.');
    if (!v.alive) return trap('Uso de objeto já destruído.');
    return v;
  };
  /** Endereço canônico: objetos são identificados por si mesmos. */
  const addr = (p: P): P => {
    if (p.h && p.i >= 0 && p.i < p.h.s.length) {
      const v = p.h.s[p.i];
      if (v instanceof H && v.tag === 'obj') return new P(v, -1);
    }
    return p;
  };
  function kill(v: V) {
    if (!(v instanceof H) || !v.alive) return;
    v.alive = false;
    for (const x of v.s) if (x instanceof H) kill(x);
  }
  const fakeAddress = (p: P) =>
    p.h ? '0x' + (0x5000 + p.h.id * 64 + Math.max(p.i, 0) * 8).toString(16) : '0';
  const csText = (c: CS): number[] => {
    const end = c.b.indexOf(0, c.o);
    return c.b.slice(c.o, end < 0 ? c.b.length : end);
  };

  // ---------- números ----------
  function fitInt(x: number, n: IntName, fromFloat = false): number {
    if (!Number.isFinite(x)) return trap('Conversão de valor não finito para inteiro.');
    x = Math.trunc(x);
    const [lo, hi] = range(n);
    if (x >= lo && x <= hi) return x === 0 ? 0 : x;
    if (fromFloat)
      return trap(
        `Conversão de ${x} para ${n === 'int' ? 'int' : typeString({ k: 'int', n })} fora do intervalo.`,
      );
    if (INT64(n))
      return trap(
        signedInt(n)
          ? `Valor ${x} fora do intervalo exato de long (±2^53) no C++ do jogo.`
          : `Valor ${x} não cabe em ${n === 'ulong' ? 'size_t/unsigned long' : 'unsigned long long'} (no jogo, sem sinal de 64 bits vai até 2^53).`,
      );
    const span = hi - lo + 1;
    let r = ((((x - lo) % span) + span) % span) + lo;
    if (Object.is(r, -0)) r = 0;
    return r;
  }
  function conv(v: V, from: Ty, to: Ty): V {
    const f = unqual(from),
      t = unqual(to);
    if (t.k === 'bool') return truthy(v);
    const n = typeof v === 'boolean' ? Number(v) : (v as number);
    if (t.k === 'float') return t.n === 'float' ? Math.fround(n) : n;
    if (t.k === 'int') return fitInt(n, t.n, f.k === 'float');
    if (t.k === 'enum') return n;
    return v;
  }
  const truthy = (v: V): boolean => {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    if (v instanceof P) return v.h !== null;
    if (v instanceof CS) return true;
    if (v instanceof H && v.tag === 'opt') return v.s.length > 0;
    return v !== undefined;
  };
  function checkResult(x: number, t: Ty, what: string): number {
    if (t.k !== 'int') return t.k === 'float' && t.n === 'float' ? Math.fround(x) : x;
    const n = t.n;
    if (!Number.isSafeInteger(x) && Number.isFinite(x) && INT64(n))
      return trap(`Estouro em ${what}: resultado além de 2^53 em ${typeString(t)}.`);
    const [lo, hi] = range(n);
    if (x >= lo && x <= hi) return x === 0 ? 0 : x;
    if (signedInt(n))
      return trap(`Estouro de ${typeString(t)} em ${what} (signed overflow é comportamento indefinido).`);
    return fitInt(x, n);
  }
  function arith(op: string, a: number, b: number, t: Ty): number | boolean {
    switch (op) {
      case '==':
        return a === b;
      case '!=':
        return a !== b;
      case '<':
        return a < b;
      case '>':
        return a > b;
      case '<=':
        return a <= b;
      case '>=':
        return a >= b;
    }
    if (t.k === 'float') {
      const r =
        op === '+'
          ? a + b
          : op === '-'
            ? a - b
            : op === '*'
              ? a * b
              : op === '/'
                ? a / b
                : trap(`Operação ${op} inválida em ponto flutuante.`);
      return t.n === 'float' ? Math.fround(r) : r;
    }
    const n = (t as { n: IntName }).n;
    switch (op) {
      case '+':
        return checkResult(a + b, t, 'soma');
      case '-':
        return checkResult(a - b, t, 'subtração');
      case '*':
        return checkResult(a * b, t, 'multiplicação');
      case '/':
        if (b === 0) return trap('Divisão inteira por zero.');
        return checkResult(Math.trunc(a / b), t, 'divisão');
      case '%':
        if (b === 0) return trap('Resto de divisão por zero.');
        return checkResult(a % b, t, 'resto');
      case '<<': {
        if (b < 0 || b >= bitsOf(n)) return trap(`Deslocamento de ${b} bits fora da faixa.`);
        if (signedInt(n) && a < 0) return trap('Deslocamento à esquerda de número negativo.');
        return checkResult(a * 2 ** b, t, 'deslocamento');
      }
      case '>>':
        if (b < 0 || b >= bitsOf(n)) return trap(`Deslocamento de ${b} bits fora da faixa.`);
        return Math.floor(a / 2 ** b);
      case '&':
      case '|':
      case '^': {
        if (INT64(n)) {
          const x = BigInt(a),
            y = BigInt(b);
          return fitInt(Number(op === '&' ? x & y : op === '|' ? x | y : x ^ y), n);
        }
        const r = op === '&' ? a & b : op === '|' ? a | b : a ^ b;
        return fitInt(r, n);
      }
    }
    return trap(`Operação ${op} desconhecida.`);
  }

  // ---------- comparação síncrona ----------
  function cmpV(a: V, b: V): number {
    if (typeof a === 'number' || typeof a === 'boolean') {
      const x = Number(a),
        y = Number(b);
      return x < y ? -1 : x > y ? 1 : 0;
    }
    if (a instanceof H && b instanceof H) {
      if (a.tag === 'obj') return trap('Comparação de objetos sem operador definido.');
      if (a.tag === 'opt') {
        if (!a.s.length || !b.s.length) return a.s.length - b.s.length;
      }
      const n = Math.min(a.s.length, b.s.length);
      for (let i = 0; i < n; i++) {
        const c = cmpV(a.s[i], b.s[i]);
        if (c) return c;
      }
      return a.s.length - b.s.length;
    }
    if (a instanceof VB && b instanceof VB)
      return valueText(a.b) < valueText(b.b) ? -1 : valueText(a.b) > valueText(b.b) ? 1 : 0;
    if (a instanceof CS && b instanceof CS) return cmpV(mk('str', csText(a)), mk('str', csText(b)));
    if (a === undefined || b === undefined) return trap('Comparação com valor não inicializado.');
    return 0;
  }
  const lessOps = new Map<ClassInfo, FuncInfo | null>();
  function findLess(c: ClassInfo): FuncInfo | null {
    if (lessOps.has(c)) return lessOps.get(c)!;
    const f =
      model.funcs.find(
        (g) => g.name === 'operator<' && g.owner && isDerived(c, g.owner) && g.params.length === 1,
      ) ??
      model.funcs.find(
        (g) =>
          g.name === 'operator<' &&
          !g.owner &&
          g.params.length === 2 &&
          unqual(g.params[0]!.type.k === 'ref' ? g.params[0]!.type.to : g.params[0]!.type).k === 'class' &&
          (unqual((g.params[0]!.type as { to: Ty }).to ?? g.params[0]!.type) as { cls: ClassInfo }).cls === c,
      ) ??
      null;
    lessOps.set(c, f);
    return f;
  }
  /** a < b para chaves de map/set e algoritmos sem comparador. */
  function* less(a: V, b: V, t: Ty, op?: FuncInfo | null): Work<boolean> {
    const u = unqual(t);
    if (u.k === 'class') {
      const f = op ?? findLess(u.cls);
      if (!f) return trap(`${u.cls.name} não tem operator<.`);
      const ao = new P(a as H, -1),
        bo = new P(b as H, -1);
      const r = f.owner ? yield* invoke(f, ao, [bo]) : yield* invoke(f, null, [ao, bo]);
      return truthy(r as V);
    }
    return cmpV(a, b) < 0;
  }

  // ---------- frames ----------
  function pushFrame(name: string, f: FuncInfo | null, self: P | null, hidden = false): Frame {
    if (frames.length >= CPP_LIMITS.frames) throw new HostError('Limite de profundidade C++ excedido.');
    const fr: Frame = {
      name,
      f,
      env: new Map(),
      self,
      scope: [],
      temps: [],
      pos,
      callLine: pos.line,
      caught: [],
      hidden,
    };
    frames.push(fr);
    return fr;
  }
  function* unwind(list: Local[], mark: number, thrown: unknown): Work<void> {
    while (list.length > mark) {
      const l = list.pop()!;
      if (cancelled || (thrown !== undefined && !(thrown instanceof CppThrow))) {
        kill(l.box);
        continue;
      }
      const v = l.box.s[0];
      try {
        if (v !== undefined && l.box.alive) yield* destroy(v, l.t);
      } catch (error) {
        if (error instanceof CppThrow) return trap('Um destrutor lançou exceção: std::terminate.');
        throw error;
      }
      kill(l.box);
    }
  }
  function* popFrame(fr: Frame, thrown: unknown): Work<void> {
    yield* unwind(fr.temps, 0, thrown);
    yield* unwind(fr.scope, 0, thrown);
    frames.pop();
  }

  // ---------- chamadas ----------
  function* bindArgs(f: FuncInfo, args: Expr[]): Work<(V | P)[]> {
    const out: (V | P)[] = [];
    for (let i = 0; i < f.params.length; i++) {
      const a = args[i] ?? f.defaults[i];
      if (!a) return trap(`Argumento ${i + 1} ausente.`);
      out.push(f.params[i]!.type.k === 'ref' ? yield* loc(a) : yield* owned(a));
    }
    return out;
  }
  /** Argumentos a partir de posições (algoritmos e comparadores). */
  function* bindLocs(f: FuncInfo, locs: P[]): Work<(V | P)[]> {
    const out: (V | P)[] = [];
    for (let i = 0; i < f.params.length; i++) {
      const p = locs[i]!;
      out.push(f.params[i]!.type.k === 'ref' ? p : yield* copyV(deref(p), f.params[i]!.type));
    }
    return out;
  }
  function* invoke(f: FuncInfo, self: P | null, args: (V | P)[], lam?: Lam): Work<V | P> {
    if (f.isDelete) return trap(`${f.display} foi deletada.`);
    if (!f.body)
      return trap(f.pure ? `Chamada do método virtual puro ${f.display}.` : `${f.display} não tem corpo.`);
    if (!f.prelude) {
      if (!host.recursion?.() && frames.some((fr) => fr.f === f))
        throw new HostError('Conhecimento de recursão bloqueado.');
      stats.userCalls++;
    }
    const fr = pushFrame(f.lambda ? 'lambda' : f.display, f, self && addr(self), !!f.prelude);
    fr.pos = f.body;
    f.params.forEach((p, i) => {
      const a = args[i];
      if (p.type.k === 'ref') fr.env.set(p, a as P);
      else {
        const box = mk('box', [a as V]);
        fr.env.set(p, new P(box, 0));
        fr.scope.push({ box, t: p.type });
      }
    });
    if (lam) {
      lam.info.captures.forEach((c, i) => fr.env.set(c.inner, lam.caps[i]!));
      if (lam.self) fr.self = lam.self;
    }
    if (!f.prelude) probe?.enter?.(fr.name, f.body.line);
    let thrown: unknown;
    try {
      yield* block(f.body, false);
      if (fr.ret === undefined && f.ret.k !== 'void') {
        if (f.name === 'main' && !f.owner) return 0;
        return trap(`${f.display} terminou sem return, mas devolve ${typeString(f.ret)}.`);
      }
      return fr.ret;
    } catch (error) {
      thrown = error;
      errors ??= stack();
      throw error;
    } finally {
      if (!f.prelude) probe?.leave?.(fr.name);
      yield* popFrame(fr, thrown);
    }
  }
  function* callUser(
    e: Extract<Expr, { tag: 'call' }>,
    r: Extract<Expr['r'] & object, { k: 'call' }>,
  ): Work<V | P> {
    let self: P | null = null;
    const fnx = e.fn.tag === 'member' ? e.fn.x : null;
    if (r.self === 'this') self = frame().self;
    else if (r.self === 'obj') self = yield* loc(fnx!);
    else if (r.self === 'ptr') {
      const v = yield* value(fnx!);
      if (v instanceof H && v.tag === 'opt') {
        if (!v.s.length) trap('Acesso a std::optional vazio.');
        self = new P(v, 0);
      } else self = v as P;
    }
    let f = r.f;
    if (self && !f.isStatic) {
      const obj = objOf(self);
      if (r.virt) f = obj.cls!.vtable.get(f.sig) ?? f;
      self = new P(obj, -1);
    } else if (f.isStatic) self = null;
    const args = yield* bindArgs(f, e.args);
    return yield* invoke(f, self, args);
  }
  /** Chamada de função passada como valor (lambda, ponteiro, objeto com operator()). */
  function* callValue(node: Expr, fv: V, locs: P[]): Work<V | P> {
    const chosen = (node as { call?: FuncInfo }).call;
    if (fv instanceof Lam) {
      const f = chosen ?? fv.info.call;
      return yield* invoke(f, fv.self, yield* bindLocs(f, locs), fv);
    }
    if (fv instanceof Fn) return yield* invoke(fv.f, null, yield* bindLocs(fv.f, locs));
    if (fv instanceof H && fv.tag === 'obj' && chosen)
      return yield* invoke(chosen, new P(fv, -1), yield* bindLocs(chosen, locs));
    return trap('Valor não pode ser chamado.');
  }
  const asValue = (f: FuncInfo, r: V | P): V => (f.ret.k === 'ref' ? deref(r as P) : (r as V));

  // ---------- objetos ----------
  const defaultCtor = (c: ClassInfo) =>
    c.ctors.find((k) => !k.isDefault && !k.isDelete && k.params.every((_, i) => k.defaults[i])) ?? null;
  function* ctorCall(cls: ClassInfo, f: FuncInfo, bound: (V | P)[]): Work<H> {
    const obj = mk('obj', new Array(cls.fields.length));
    obj.cls = cls;
    yield* runCtor(obj, cls, f, bound, false);
    return obj;
  }
  function* runCtor(
    obj: H,
    cls: ClassInfo,
    f: FuncInfo | null,
    bound: (V | P)[],
    valueInit: boolean,
  ): Work<void> {
    obj.cls = cls;
    const self = new P(obj, -1);
    const fr = pushFrame(f ? f.display : cls.name, f, self, !f || !!f.prelude);
    if (f) {
      if (!f.prelude) {
        if (!host.recursion?.() && frames.slice(0, -1).some((x) => x.f === f))
          throw new HostError('Conhecimento de recursão bloqueado.');
        stats.userCalls++;
        probe?.enter?.(fr.name, (f.body ?? f.decl ?? pos).line);
      }
      f.params.forEach((p, i) => {
        const a = bound[i];
        if (p.type.k === 'ref') fr.env.set(p, a as P);
        else {
          const box = mk('box', [a as V]);
          fr.env.set(p, new P(box, 0));
          fr.scope.push({ box, t: p.type });
        }
      });
    }
    const done: { v: H; t: Ty; base?: ClassInfo }[] = [];
    let thrown: unknown;
    try {
      if (cls.base) {
        const bi = f?.inits.find((i) => i.base)?.base;
        if (bi?.f) yield* runCtor(obj, cls.base, bi.f, yield* bindArgs(bi.f, bi.args), false);
        else if (bi && bi.args.length === 1) yield* copyInto(obj, objOf(yield* loc(bi.args[0]!)), cls.base);
        else {
          const dc = bi ? null : defaultCtor(cls.base);
          if (dc) yield* runCtor(obj, cls.base, dc, yield* bindArgs(dc, []), false);
          else yield* runCtor(obj, cls.base, null, [], valueInit || !!bi);
        }
        done.push({ v: obj, t: { k: 'class', cls: cls.base }, base: cls.base });
        obj.cls = cls;
      }
      for (const field of cls.fields) {
        if (field.owner !== cls) continue;
        const ci = f?.inits.find((i) => i.field?.f === field)?.field;
        const plan = ci ? ci.plan : field.plan;
        if (!plan) return trap(`O campo ${field.name} de ${cls.name} não foi inicializado.`);
        pos = ci ? ((plan as { x?: Pos }).x ?? pos) : field.pos;
        obj.s[field.index] =
          plan.k === 'none' && valueInit ? yield* zero(field.type) : yield* make(plan, field.type);
        done.push({ v: obj, t: field.type, base: undefined });
        (done.at(-1) as { idx?: number }).idx = field.index;
      }
      if (f?.body) {
        fr.pos = f.body;
        yield* block(f.body, false);
      }
    } catch (error) {
      thrown = error;
      if (error instanceof CppThrow && !cancelled)
        for (let k = done.length - 1; k >= 0; k--) {
          const d = done[k]!;
          if (d.base) yield* destroyObj(obj, d.base);
          else yield* destroy(obj.s[(d as { idx?: number }).idx!], d.t);
        }
      if (error instanceof CppThrow) obj.alive = false;
      throw error;
    } finally {
      if (f && !f.prelude) probe?.leave?.(fr.name);
      yield* popFrame(fr, thrown);
    }
  }
  function* copyInto(obj: H, src: H, cls: ClassInfo): Work<void> {
    if (!src.alive) trap('Cópia de objeto já destruído.');
    if (cls.copyCtor) return yield* runCtor(obj, cls, cls.copyCtor, [new P(src, -1)], false);
    if (cls.base) yield* copyInto(obj, src, cls.base);
    obj.cls = cls;
    for (const field of cls.fields)
      if (field.owner === cls) obj.s[field.index] = yield* copyV(src.s[field.index], field.type);
  }
  function* copyObj(src: H, cls: ClassInfo): Work<H> {
    const obj = mk('obj', new Array(cls.fields.length));
    obj.cls = cls;
    yield* copyInto(obj, src, cls);
    obj.cls = cls;
    return obj;
  }
  function* assignObj(dst: H, src: H, cls: ClassInfo): Work<void> {
    if (!dst.alive || !src.alive) trap('Atribuição envolvendo objeto já destruído.');
    if (dst === src) return;
    if (cls.copyAssign) {
      const f = cls.copyAssign;
      yield* invoke(
        f,
        new P(dst, -1),
        f.params[0]!.type.k === 'ref' ? [new P(src, -1)] : [yield* copyObj(src, cls)],
      );
      return;
    }
    if (cls.base) yield* assignObj(dst, src, cls.base);
    for (const field of cls.fields) {
      if (field.owner !== cls) continue;
      const t = unqual(field.type);
      if (t.k === 'class') yield* assignObj(dst.s[field.index] as H, src.s[field.index] as H, t.cls);
      else {
        const old = dst.s[field.index];
        dst.s[field.index] = yield* copyV(src.s[field.index], field.type);
        if (old instanceof H) yield* destroy(old, field.type);
      }
    }
  }
  /** Cópia de valor (construtor de cópia do jogador quando houver). */
  function* copyV(v: V, t: Ty): Work<V> {
    if (!(v instanceof H)) return v;
    const u = unqual(t.k === 'ref' ? t.to : t);
    switch (v.tag) {
      case 'obj':
        return yield* copyObj(v, u.k === 'class' ? u.cls : v.cls!);
      case 'str':
        yield* work(bulk(v.s.length));
        return mk('str', v.s.slice());
      default: {
        if (!v.alive) return trap('Cópia de valor já destruído.');
        const el = elemTypes(u, v.tag);
        yield* work(bulk(v.s.length));
        if (el.every(scalarT) && !v.s.some((x) => x instanceof H)) return mk(v.tag, v.s.slice());
        const out: V[] = [];
        for (let i = 0; i < v.s.length; i++)
          out.push(yield* copyV(v.s[i], el[v.tag === 'pair' ? i : 0] ?? el[0]!));
        return mk(v.tag, out);
      }
    }
  }
  /** Tipos dos itens de um armazenamento. */
  function elemTypes(t: Ty, tag: Tag): Ty[] {
    const u = unqual(t);
    if (u.k === 'arr') return [u.of];
    if (u.k === 'lib') {
      if (u.name === 'map') return [{ k: 'lib', name: 'pair', args: [u.args[0]!, u.args[1]!] }];
      if (u.name === 'pair') return u.args;
      if (u.name === 'string') return [{ k: 'int', n: 'char' }];
      return [u.args[0]!];
    }
    return tag === 'str' ? [{ k: 'int', n: 'char' }] : [{ k: 'int', n: 'int' }];
  }
  function* destroyObj(obj: H, cls: ClassInfo): Work<void> {
    if (!obj.alive) return trap(`Objeto ${cls.name} destruído duas vezes.`);
    for (let c: ClassInfo | null = cls; c; c = c.base) {
      obj.cls = c;
      if (c.dtor && c.dtor.body && !c.dtor.isDefault) yield* invoke(c.dtor, new P(obj, -1), []);
      const own = c.fields.filter((f) => f.owner === c);
      for (let k = own.length - 1; k >= 0; k--) {
        const f = own[k]!;
        const v = obj.s[f.index];
        if (v !== undefined && needsDtor(f.type)) yield* destroy(v, f.type);
        else kill(v);
      }
    }
    obj.alive = false;
  }
  function* destroy(v: V, t: Ty): Work<void> {
    const u = unqual(t);
    if (!(v instanceof H)) return;
    if (!needsDtor(u)) return kill(v);
    if (!v.alive) return;
    if (v.tag === 'obj') return yield* destroyObj(v, u.k === 'class' ? u.cls : v.cls!);
    const el = elemTypes(u, v.tag);
    const order =
      v.tag === 'arr' || v.tag === 'map' || v.tag === 'set' || v.tag === 'pair'
        ? [...v.s.keys()].reverse()
        : [...v.s.keys()];
    for (const i of order) yield* destroy(v.s[i], el[v.tag === 'pair' ? i : 0]!);
    kill(v);
  }

  // ---------- construção ----------
  function* zero(t: Ty): Work<V> {
    const u = unqual(t);
    switch (u.k) {
      case 'bool':
        return false;
      case 'int':
      case 'float':
      case 'enum':
        return 0;
      case 'ptr':
      case 'nullptr':
        return NULLP;
      case 'arr': {
        const out: V[] = [];
        for (let i = 0; i < u.len; i++) out.push(yield* zero(u.of));
        return mk('arr', out);
      }
      case 'class': {
        const dc = defaultCtor(u.cls);
        if (dc) return yield* ctorCall(u.cls, dc, yield* bindArgs(dc, []));
        const obj = mk('obj', new Array(u.cls.fields.length));
        yield* runCtor(obj, u.cls, null, [], true);
        return obj;
      }
      case 'lib':
        return yield* libDefault(u);
    }
    return undefined;
  }
  function* libDefault(u: Extract<Ty, { k: 'lib' }>): Work<V> {
    switch (u.name) {
      case 'string':
        return mk('str', []);
      case 'vector':
        return mk('vec', []);
      case 'map':
        return mk('map', []);
      case 'set':
        return mk('set', []);
      case 'optional':
        return mk('opt', []);
      case 'pair':
        return mk('pair', [yield* zero(u.args[0]!), yield* zero(u.args[1]!)]);
      case 'array': {
        const out: V[] = [];
        for (let i = 0; i < u.n!; i++) out.push(scalarT(u.args[0]!) ? undefined : yield* zero(u.args[0]!));
        return mk('arr', out);
      }
      case 'Value':
        return new VB(null);
    }
    return trap(`${typeString(u)} não pode ser criado.`);
  }
  function* defaultInit(t: Ty): Work<V> {
    const u = unqual(t);
    if (u.k === 'arr') {
      if (scalarT(u.of)) return mk('arr', new Array<V>(u.len).fill(undefined));
      const out: V[] = [];
      for (let i = 0; i < u.len; i++) out.push(yield* defaultInit(u.of));
      return mk('arr', out);
    }
    if (u.k === 'class') {
      const dc = defaultCtor(u.cls);
      if (dc) return yield* ctorCall(u.cls, dc, yield* bindArgs(dc, []));
      const obj = mk('obj', new Array(u.cls.fields.length));
      yield* runCtor(obj, u.cls, null, [], false);
      return obj;
    }
    if (u.k === 'lib') return yield* libDefault(u);
    return undefined;
  }
  function* make(plan: Plan, t: Ty): Work<V> {
    switch (plan.k) {
      case 'none':
        return yield* defaultInit(t);
      case 'zero':
        return yield* zero(t);
      case 'expr':
        return yield* owned(plan.x);
      case 'bind':
        return trap('Referência inicializada como valor.');
      case 'ctor': {
        const cls = plan.cls;
        if (plan.f) return yield* ctorCall(cls, plan.f, yield* bindArgs(plan.f, plan.args));
        if (!plan.args.length) {
          const obj = mk('obj', new Array(cls.fields.length));
          yield* runCtor(obj, cls, null, [], !!plan.brace);
          return obj;
        }
        const a0 = plan.args[0]!;
        const a0t = a0.t && unqual(a0.t);
        if (plan.args.length === 1 && a0t?.k === 'class' && a0t.cls === cls)
          return yield* copyObj(objOf(yield* loc(a0)), cls);
        return yield* aggregate(cls, plan.args);
      }
      case 'lib': {
        const u = unqual(t) as Extract<Ty, { k: 'lib' }>;
        if (plan.name === 'default') return yield* libDefault(u);
        if (plan.name === 'pair')
          return mk('pair', [yield* owned(plan.args[0]!), yield* owned(plan.args[1]!)]);
        if (plan.name === 'range') {
          const [f, l] = [(yield* value(plan.args[0]!)) as P, (yield* value(plan.args[1]!)) as P];
          if (!f.h || f.h !== l.h || f.i > l.i)
            return trap('Intervalo com iteradores de contêineres diferentes ou invertidos.');
          const el = u.args[0]!;
          yield* work(bulk(l.i - f.i));
          const out = mk(u.name === 'set' ? 'set' : 'vec', []);
          for (let i = f.i; i < l.i; i++) {
            const v = yield* copyV(f.h.s[i], el);
            if (u.name === 'vector') out.s.push(v);
            else if (!(yield* setInsert(out, v, el))[1] && v instanceof H) yield* destroy(v, el);
          }
          return out;
        }
        const n = (yield* value(plan.args[0]!)) as number;
        if (n < 0 || n > CPP_LIMITS.elements) return trap(`Tamanho ${n} inválido.`);
        yield* work(bulk(n));
        if (plan.name === 'string(n,c)') {
          const c = (yield* value(plan.args[1]!)) as number;
          return mk('str', new Array<number>(n).fill(c & 255));
        }
        const out: V[] = [];
        const el = u.args[0]!;
        if (plan.args[1]) {
          const proto = (yield* value(plan.args[1])) as V;
          for (let i = 0; i < n; i++) out.push(yield* copyV(proto, el));
        } else for (let i = 0; i < n; i++) out.push(yield* zero(el));
        return mk('vec', out);
      }
      case 'items': {
        const u = unqual(t) as Extract<Ty, { k: 'arr' }>;
        const out: V[] = [];
        for (let i = 0; i < u.len; i++)
          out.push(
            plan.each
              ? yield* make(plan.items[0]!, u.of)
              : plan.items[i]
                ? yield* make(plan.items[i]!, u.of)
                : yield* zero(u.of),
          );
        return mk('arr', out);
      }
    }
  }
  function* aggregate(cls: ClassInfo, items: Expr[]): Work<H> {
    const obj = mk('obj', new Array(cls.fields.length));
    obj.cls = cls;
    for (let i = 0; i < cls.fields.length; i++) {
      const f = cls.fields[i]!;
      obj.s[f.index] = items[i]
        ? yield* owned(items[i]!)
        : f.init && f.plan
          ? yield* withSelf(obj, () => make(f.plan!, f.type))
          : yield* zero(f.type);
    }
    return obj;
  }
  function* withSelf<R>(obj: H, run: () => Work<R>): Work<R> {
    const fr = pushFrame(obj.cls!.name, null, new P(obj, -1), true);
    try {
      return yield* run();
    } finally {
      frames.pop();
      void fr;
    }
  }
  /** Lista entre chaves convertida para o tipo de destino. */
  function* listValue(e: Extract<Expr, { tag: 'conv' }>): Work<V> {
    const items = (e.x as Extract<Expr, { tag: 'list' }>).items;
    const t = unqual(e.to);
    const all = function* () {
      const out: V[] = [];
      for (const x of items) out.push(yield* owned(x));
      return out;
    };
    if (t.k === 'lib')
      switch (t.name) {
        case 'vector':
          return mk('vec', yield* all());
        case 'set': {
          const s = mk('set', []);
          for (const x of items) yield* setInsert(s, yield* owned(x), t.args[0]!);
          return s;
        }
        case 'map': {
          const m = mk('map', []);
          for (const x of items) {
            const pr = (yield* owned(x)) as H;
            yield* mapInsert(m, pr, t.args[0]!);
          }
          return m;
        }
        case 'array': {
          const out = yield* all();
          while (out.length < t.n!) out.push(yield* zero(t.args[0]!));
          return mk('arr', out);
        }
        case 'pair':
          return mk('pair', yield* all());
        case 'string':
          return items.length ? yield* owned(items[0]!) : mk('str', []);
        case 'optional':
          return mk('opt', yield* all());
      }
    if (t.k === 'arr') {
      const out = yield* all();
      while (out.length < t.len) out.push(yield* zero(t.of));
      return mk('arr', out);
    }
    if (t.k === 'class') {
      const f = e.via as FuncInfo | null | undefined;
      if (f) return yield* ctorCall(t.cls, f, yield* bindArgs(f, items));
      const a0 = items[0];
      const a0t = a0?.t && unqual(a0.t);
      if (items.length === 1 && a0t?.k === 'class' && a0t.cls === t.cls)
        return yield* copyObj(objOf(yield* loc(a0!)), t.cls);
      if (!items.length) {
        const obj = mk('obj', new Array(t.cls.fields.length));
        yield* runCtor(obj, t.cls, null, [], true);
        return obj;
      }
      return yield* aggregate(t.cls, items);
    }
    return items.length ? yield* owned(items[0]!) : yield* zero(t);
  }

  // ---------- contêineres ordenados ----------
  function* search(h: H, key: V, kt: Ty, pairs: boolean): Work<[number, boolean]> {
    let lo = 0,
      hi = h.s.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const k = pairs ? (h.s[mid] as H).s[0] : h.s[mid];
      W += 1;
      if (yield* less(k, key, kt)) lo = mid + 1;
      else hi = mid;
    }
    if (W >= 4) yield* drain();
    if (lo < h.s.length) {
      const k = pairs ? (h.s[lo] as H).s[0] : h.s[lo];
      if (!(yield* less(key, k, kt))) return [lo, true];
    }
    return [lo, false];
  }
  function* setInsert(h: H, v: V, kt: Ty): Work<[number, boolean]> {
    const [i, found] = yield* search(h, v, kt, false);
    if (found) return [i, false];
    if (h.s.length >= CPP_LIMITS.elements) trap('Contêiner cheio demais.');
    h.s.splice(i, 0, v);
    return [i, true];
  }
  function* mapInsert(h: H, pr: H, kt: Ty): Work<[number, boolean]> {
    const [i, found] = yield* search(h, pr.s[0], kt, true);
    if (found) return [i, false];
    if (h.s.length >= CPP_LIMITS.elements) trap('Contêiner cheio demais.');
    h.s.splice(i, 0, pr);
    return [i, true];
  }

  // ---------- saída ----------
  function* emit(bytes: number[]): Work<void> {
    if (host.feature && !host.feature('print')) throw new HostError('Conhecimento de saída ainda bloqueado.');
    yield* work(bulk(bytes.length));
    for (const b of bytes) pending.push(b);
    if (pending.length > CPP_LIMITS.text * 4) throw new HostError('Saída C++ excede o limite.');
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
  function printable(v: V, t: Ty): number[] {
    const u = unqual(t);
    if (u.k === 'bool') return utf8(v ? '1' : '0');
    if (u.k === 'int') {
      if (isCharT(u)) return [(v as number) & 255];
      return utf8(String(v));
    }
    if (u.k === 'float') return utf8(cppDouble(v as number));
    if (u.k === 'enum') return utf8(String(v));
    if (v instanceof CS) return csText(v);
    if (v instanceof H && v.tag === 'str') return v.s as number[];
    if (v instanceof VB) return utf8(valueText(v.b));
    if (v instanceof P) return utf8(fakeAddress(v));
    return utf8(String(v));
  }

  // ---------- fronteira ----------
  function enc(v: V, t: Ty, count: { n: number }, depth: number): BoundaryValue {
    if (++count.n > BOUNDARY_LIMITS.nodes || depth > BOUNDARY_LIMITS.depth)
      throw new HostError('Valor C++ excede a fronteira do jogo.');
    const u = unqual(t.k === 'ref' ? t.to : t);
    if (v === undefined) return trap('Valor não inicializado enviado à API.');
    switch (u.k) {
      case 'bool':
        return truthy(v);
      case 'int':
        if (!Number.isSafeInteger(v)) throw new HostError('Inteiro fora do intervalo exato da API.');
        return v as number;
      case 'float':
        if (!Number.isFinite(v as number)) throw new HostError('A API não admite número não finito.');
        return { kind: 'float', value: v as number };
      case 'enum': {
        const name = u.e.names[u.e.values.indexOf(v as number)];
        if (!u.e.api || name === undefined)
          throw new HostError(`Valor ${String(v)} fora do catálogo ${u.e.name}.`);
        return { kind: 'enum', namespace: u.e.api, name };
      }
      case 'ptr':
        if (v instanceof CS) return fromUtf8(csText(v));
        if (v instanceof P && v.h === null) return null;
        break;
      case 'arr':
        return { kind: 'list', items: (v as H).s.map((x) => enc(x, u.of, count, depth + 1)) };
      case 'lib': {
        if (v instanceof VB) return v.b;
        const h = v as H;
        switch (u.name) {
          case 'string': {
            const s = fromUtf8(h.s as number[]);
            if (s.length > BOUNDARY_LIMITS.text) throw new HostError('Texto C++ excede a fronteira do jogo.');
            return s;
          }
          case 'vector':
          case 'array':
          case 'set':
            if (h.s.length > BOUNDARY_LIMITS.collection)
              throw new HostError('Coleção C++ excede a fronteira do jogo.');
            return { kind: 'list', items: h.s.map((x) => enc(x, u.args[0]!, count, depth + 1)) };
          case 'map':
            return {
              kind: 'map',
              items: h.s.map((pr) => [
                enc((pr as H).s[0], u.args[0]!, count, depth + 1),
                enc((pr as H).s[1], u.args[1]!, count, depth + 1),
              ]),
            };
          case 'pair':
            return { kind: 'tuple', items: h.s.map((x, i) => enc(x, u.args[i]!, count, depth + 1)) };
          case 'optional':
            return h.s.length ? enc(h.s[0], u.args[0]!, count, depth) : null;
        }
      }
    }
    throw new HostError(`A API não transporta ${typeString(u)}.`);
  }
  function dec(b: BoundaryValue | undefined, t: Ty, depth: number): V {
    const u = unqual(t);
    if (depth > BOUNDARY_LIMITS.depth) throw new HostError('Resposta da API profunda demais.');
    const num = (x: BoundaryValue | undefined) =>
      x == null
        ? 0
        : typeof x === 'number'
          ? x
          : typeof x === 'boolean'
            ? Number(x)
            : x && typeof x === 'object' && x.kind === 'float'
              ? x.value
              : trap('Resposta numérica inválida da API.');
    const items = (x: BoundaryValue | undefined): BoundaryValue[] =>
      x == null
        ? []
        : typeof x === 'object' && 'items' in x && x.kind !== 'map'
          ? x.items
          : x && typeof x === 'object' && x.kind === 'coordinate'
            ? [x.x, x.y]
            : trap('Resposta de lista inválida da API.');
    switch (u.k) {
      case 'void':
        return undefined;
      case 'bool':
        // Algumas ações devolvem o novo estado (texto) onde a assinatura diz boolean: vale a veracidade, como em C.
        return typeof b === 'boolean' ? b : typeof b === 'string' ? b !== '' : !!num(b);
      case 'int':
        return Math.trunc(num(b));
      case 'float':
        return num(b);
      case 'enum': {
        const name =
          b && typeof b === 'object' && b.kind === 'enum' ? b.name : typeof b === 'string' ? b : null;
        const i = name === null ? -1 : u.e.names.indexOf(name);
        if (i < 0) return trap(`Resposta fora do catálogo ${u.e.name}.`);
        return u.e.values[i]!;
      }
      case 'lib':
        switch (u.name) {
          case 'Value':
            return new VB(b ?? null);
          case 'string':
            return mk('str', utf8(b == null ? '' : typeof b === 'string' ? b : valueText(b)));
          case 'optional':
            return b == null ? mk('opt', []) : mk('opt', [dec(b, u.args[0]!, depth + 1)]);
          case 'vector':
            return mk(
              'vec',
              items(b).map((x) => dec(x, u.args[0]!, depth + 1)),
            );
          case 'map': {
            if (b == null) return mk('map', []);
            if (typeof b !== 'object' || b.kind !== 'map') return trap('Resposta de mapa inválida da API.');
            const pairs = b.items.map(([k, x]) =>
              mk('pair', [dec(k, u.args[0]!, depth + 1), dec(x, u.args[1]!, depth + 1)]),
            );
            pairs.sort((p, q) => cmpV(p.s[0], q.s[0]));
            return mk('map', pairs);
          }
        }
    }
    return trap(`Resposta da API incompatível com ${typeString(u)}.`);
  }
  function actionError<R>(at: Pos, run: () => R): R {
    try {
      return run();
    } catch (error) {
      if (error instanceof HostError)
        throw new ScriptError({ kind: 'action', message: error.message, line: at.line, column: at.column });
      throw error;
    }
  }
  function* hostCall(
    e: Extract<Expr, { tag: 'call' }>,
    r: Extract<Expr['r'] & object, { k: 'host' }>,
  ): Work<V> {
    const args: V[] = [];
    for (const a of e.args) args.push(yield* value(a));
    if (!host.isCallable(r.name))
      throw new ScriptError({
        kind: 'action',
        message: `Operação ${r.name} indisponível.`,
        line: e.line,
        column: e.column,
      });
    const count = { n: 0 };
    const input = args.map((v, i) => enc(v, r.params[i]!, count, 0));
    if (count.n > args.length) yield* work(count.n - args.length);
    yield* flush();
    const reply = actionError(e, () => host.call(r.name, input));
    if (meter) {
      meter.instructions++;
      meter.apiCalls++;
      meter.gameplayTicks += reply.ticks;
    }
    yield { line: e.line, column: e.column, ticks: reply.ticks, ...(reply.wait && { wait: reply.wait }) };
    const raw = reply.wait ? actionError(e, () => reply.wait!.finish()) : reply.value;
    return dec(raw, e.t!, 0);
  }

  // ---------- exceções da biblioteca ----------
  function* stdThrow(name: string, message?: string): Work<never> {
    const cls = model.std.get(name)!;
    let obj: H;
    if (message === undefined)
      obj = yield* ctorCall(
        cls,
        cls.ctors.find((c) => !c.params.length)!,
        [],
      );
    else {
      const f = cls.ctors.find(
        (c) =>
          c.params.length === 1 &&
          isLib(unqual((c.params[0]!.type as { to: Ty }).to ?? c.params[0]!.type), 'string'),
      )!;
      obj = yield* ctorCall(cls, f, [new P(mk('box', [mk('str', utf8(message))]), 0)]);
    }
    throw new CppThrow(obj, { k: 'class', cls });
  }
  function* whatOf(err: CppThrow): Work<string> {
    const v = err.v;
    if (v instanceof H && v.tag === 'obj') {
      const what = [...v.cls!.vtable.values()].find((f) => f.name === 'what' && !f.params.length);
      if (what) {
        const r = yield* invoke(what, new P(v, -1), []);
        return `${v.cls!.name}: ${r instanceof CS ? fromUtf8(csText(r)) : ''}`;
      }
      return v.cls!.name;
    }
    return `${typeString(err.t)} ${v instanceof CS ? JSON.stringify(fromUtf8(csText(v))) : String(v)}`;
  }

  // ---------- expressões ----------
  function* owned(e: Expr): Work<V> {
    const v = yield* value(e);
    const s = strip(e);
    return s.lv && v instanceof H ? yield* copyV(v, e.t!) : v;
  }
  function* value(e: Expr): Work<V> {
    if (e.tag !== 'conv' && e.tag !== 'paren' && (W += 1) >= 4) yield* drain();
    if (e.lv && e.tag !== 'conv') {
      const p = yield* locInner(e);
      const v = deref(p);
      if (v === undefined && scalarT(e.t!))
        return trap(`${e.tag === 'name' ? e.path.at(-1)!.name : 'Valor'} lido sem valor inicializado.`);
      return v;
    }
    return yield* rvalue(e);
  }
  function* loc(e: Expr): Work<P> {
    if (e.tag !== 'conv' && e.tag !== 'paren' && (W += 1) >= 4) yield* drain();
    return yield* locInner(e);
  }
  function temp(v: V, t: Ty): P {
    const box = mk('box', [v]);
    frame().temps.push({ box, t });
    return new P(box, 0);
  }
  function* locInner(e: Expr): Work<P> {
    switch (e.tag) {
      case 'paren':
        return yield* loc(e.x);
      case 'name': {
        const r = e.r!;
        if (r.k === 'var') return varLoc(r.v);
        if (r.k === 'field') return new P(objOf(frame().self!), r.f.index);
        if (r.k === 'lib' && r.name === 'cout') return new P(coutBox, 0);
        break;
      }
      case 'unary':
        if (e.r?.k === 'op') break;
        if (e.op === '*') {
          const v = yield* value(e.x);
          if (e.r?.k === 'libop' && e.r.name === 'opt*') {
            const o = v as H;
            if (!o.s.length) return trap('Acesso a std::optional vazio (operator*).');
            return new P(o, 0);
          }
          const p = v instanceof P ? v : trap('Desreferência de valor que não é ponteiro.');
          deref(p);
          return p;
        }
        break;
      case 'index':
        return yield* indexLoc(e);
      case 'member':
        return yield* memberLoc(e);
      case 'assign':
        return yield* assign(e);
      case 'incdec':
        if (e.prefix && e.r?.k !== 'op') return (yield* incdec(e)) as P;
        break;
      case 'cond':
        if (e.lv) return truthy(yield* value(e.c)) ? yield* loc(e.a) : yield* loc(e.b);
        break;
      case 'comma':
        if (e.lv) {
          yield* discard(e.l);
          return yield* loc(e.r2);
        }
        break;
      case 'conv':
        if (e.how === 'bind') return yield* loc(e.x);
        if (e.how === 'tmp') return temp(yield* owned(e.x), e.to.k === 'ref' ? e.to.to : e.to);
        break;
      case 'cast':
        if (e.r?.k === 'libop' && e.r.name === 'refcast') {
          const p = yield* loc(e.x);
          const target = unqual(e.t!) as Extract<Ty, { k: 'class' }>;
          if (!isDerived(objOf(p).cls!, target.cls))
            return trap(`static_cast: o objeto não é ${target.cls.name}.`);
          return p;
        }
        break;
      case 'binary':
        if (e.r?.k === 'libop' && (e.r.name === 'os<<' || e.r.name === 'os<<endl')) {
          yield* value(e.l);
          if (e.r.name === 'os<<endl') yield* emit([10]);
          else yield* emit(printable(yield* value(e.r2), e.r2.t!));
          return new P(coutBox, 0);
        }
        break;
    }
    // chamadas que devolvem referência e operadores
    if (e.tag === 'call' || e.r?.k === 'op') {
      const r = yield* callish(e);
      if (r instanceof P && e.lv) return r;
      return temp(r as V, e.t!);
    }
    const v = yield* rvalue(e);
    return temp(v, e.t!);
  }
  const varLoc = (v: Var): P => {
    const p = v.global ? globals.get(v) : frame().env.get(v);
    if (!p) return trap(`${v.name} ainda não foi inicializada.`);
    return p;
  };
  /** Chamadas e operadores do jogador (podem devolver posição). */
  function* callish(e: Expr): Work<V | P> {
    if (e.r?.k === 'op') {
      const r = e.r;
      const ops = (e as { ops?: Expr[] }).ops!;
      let f = r.f;
      if (r.member) {
        const self = yield* loc(ops[0]!);
        const obj = objOf(self);
        if (r.virt) f = obj.cls!.vtable.get(f.sig) ?? f;
        return yield* invoke(f, new P(obj, -1), yield* bindArgs(f, ops.slice(1)));
      }
      return yield* invoke(f, null, yield* bindArgs(f, ops));
    }
    return yield* call(e as Extract<Expr, { tag: 'call' }>);
  }
  function* indexLoc(e: Extract<Expr, { tag: 'index' }>): Work<P> {
    if (e.r?.k === 'op') return (yield* callish(e)) as P;
    const name = e.r?.k === 'libop' ? e.r.name : '';
    if (name === 'map[]') {
      const m = (yield* value(e.x)) as H;
      const mt = unqual(e.x.t!) as Extract<Ty, { k: 'lib' }>;
      const key = yield* owned(e.i);
      const [i, found] = yield* search(m, key, mt.args[0]!, true);
      if (!found) {
        if (m.s.length >= CPP_LIMITS.elements) trap('Contêiner cheio demais.');
        m.s.splice(i, 0, mk('pair', [key, yield* zero(mt.args[1]!)]));
      }
      return new P(m.s[i] as H, 1);
    }
    const base = yield* value(e.x);
    const i = (yield* value(e.i)) as number;
    if (name === 'seq[]') {
      const h = base as H;
      if (!h.alive) return trap('Acesso a contêiner já destruído.');
      if (i < 0 || i >= h.s.length) return trap(`Índice ${i} fora dos limites (tamanho ${h.s.length}).`);
      return new P(h, i);
    }
    if (name === 'cstr[]') {
      const c = base as CS;
      const k = c.o + i;
      if (k < 0 || k > c.b.length) return trap(`Índice ${i} fora do texto.`);
      return temp(k === c.b.length ? 0 : c.b[k]! > 127 ? c.b[k]! - 256 : c.b[k]!, e.t!);
    }
    if (base instanceof H) {
      if (i < 0 || i >= base.s.length)
        return trap(`Índice ${i} fora dos limites do array (tamanho ${base.s.length}).`);
      return new P(base, i);
    }
    const p = base as P;
    if (!p.h) return trap('Indexação de ponteiro nulo.');
    if (p.i === -1) {
      if (i !== 0) return trap('Indexação além do objeto.');
      return p;
    }
    return new P(p.h, p.i + i);
  }
  function* objectFor(e: Extract<Expr, { tag: 'member' }>): Work<H> {
    if (e.arrow) {
      const v = yield* value(e.x);
      if (v instanceof H && v.tag === 'opt') {
        if (!v.s.length) return trap('Acesso a std::optional vazio (->).');
        return v.s[0] as H;
      }
      const o = deref(v as P);
      if (!(o instanceof H)) return trap('-> em valor que não é objeto.');
      if (!o.alive) return trap('Uso de objeto já destruído.');
      return o;
    }
    const o = deref(yield* loc(e.x));
    if (!(o instanceof H)) return trap('Acesso a membro de valor que não é objeto.');
    if (!o.alive) return trap('Uso de objeto já destruído.');
    return o;
  }
  function* memberLoc(e: Extract<Expr, { tag: 'member' }>): Work<P> {
    const r = e.r!;
    if (r.k === 'var') {
      if (!e.arrow) yield* value(e.x);
      return varLoc(r.v);
    }
    const o = yield* objectFor(e);
    if (r.k === 'field') return new P(o, r.f.index);
    if (r.k === 'lib') return new P(o, r.name === 'first' ? 0 : 1);
    return trap('Membro inválido.');
  }

  function* incdec(e: Extract<Expr, { tag: 'incdec' }>): Work<V | P> {
    if (e.r?.k === 'op') return yield* callish(e);
    const L = yield* loc(e.x);
    const old = deref(L);
    if (old === undefined) return trap('Incremento de variável sem valor.');
    const t = unqual(e.x.t!);
    const d = e.op === '++' ? 1 : -1;
    let nv: V;
    if (old instanceof P) nv = movePtr(old, d);
    else if (t.k === 'float') nv = t.n === 'float' ? Math.fround((old as number) + d) : (old as number) + d;
    else {
      const n = (old as number) + d;
      const it = t as Extract<Ty, { k: 'int' }>;
      nv = range(it.n)[1] >= 2 ** 31 - 1 ? checkResult(n, it, e.op) : fitInt(n, it.n);
    }
    store(L, nv);
    return e.prefix ? L : old;
  }
  function movePtr(p: P, d: number): P {
    if (!p.h) return trap('Aritmética com ponteiro nulo.');
    if (!p.h.alive) return trap('Aritmética com ponteiro pendente.');
    const len = p.i === -1 ? 1 : p.h.s.length;
    const i = (p.i === -1 ? 0 : p.i) + d;
    if (i < 0 || i > len) return trap(`Ponteiro/iterador saiu do intervalo válido (posição ${i} de ${len}).`);
    if (p.i === -1) return i === 0 ? p : new P(p.h, -2);
    return new P(p.h, i);
  }

  function* assign(e: Extract<Expr, { tag: 'assign' }>): Work<P> {
    if (e.r?.k === 'op') return (yield* callish(e)) as P;
    const lt = unqual(e.l.t!);
    if (e.op === '=') {
      if (lt.k === 'class') {
        const src = (yield* value(e.r2)) as H;
        const L = yield* loc(e.l);
        yield* assignObj(objOf(L), src, lt.cls);
        if (!strip(e.r2).lv) yield* destroy(src, lt);
        return L;
      }
      const v = yield* owned(e.r2);
      const L = yield* loc(e.l);
      const old = deref(L);
      store(L, v);
      if (old instanceof H && old !== v) yield* destroy(old, lt);
      return L;
    }
    const name = e.r?.k === 'libop' ? e.r.name : '';
    if (name === 'str+=' || name === 'str+=c') {
      const add = yield* value(e.r2);
      const L = yield* loc(e.l);
      const s = deref(L) as H;
      if (name === 'str+=c') s.s.push((add as number) & 255);
      else {
        const bytes = (add as H).s;
        yield* work(bulk(bytes.length));
        for (const b of bytes) s.s.push(b);
      }
      if (s.s.length > CPP_LIMITS.elements) trap('Texto longo demais.');
      return L;
    }
    const rv = (yield* value(e.r2)) as number;
    const L = yield* loc(e.l);
    const old = deref(L);
    if (old === undefined) return trap('Operação composta em variável sem valor.');
    if (old instanceof P) {
      store(L, movePtr(old, e.op === '+=' ? rv : -rv));
      return L;
    }
    const ct = (e as { ct?: Ty }).ct!;
    const r = arith(e.op.slice(0, -1), conv(old, lt, ct) as number, rv, ct) as number;
    store(L, conv(r, ct, lt));
    return L;
  }

  function ptrOf(v: V): P | CS {
    if (v === 0) return NULLP;
    return v as P | CS;
  }
  function ptrEq(a: P | CS, b: P | CS): boolean {
    if (a instanceof CS || b instanceof CS)
      return a instanceof CS && b instanceof CS && a.b === b.b && a.o === b.o;
    const x = addr(a),
      y = addr(b);
    return x.h === y.h && x.i === y.i;
  }
  function* binary(e: Extract<Expr, { tag: 'binary' }>): Work<V> {
    const name = e.r?.k === 'libop' ? e.r.name : '';
    if (name) {
      if (name.startsWith('os<<')) return deref(yield* locInner(e));
      const a = yield* value(e.l);
      const b = yield* value(e.r2);
      switch (name) {
        case 'str+': {
          const x = (a as H).s,
            y = (b as H).s;
          yield* work(bulk(x.length + y.length));
          return mk('str', x.concat(y));
        }
        case 'str+c':
          return mk('str', [...(a as H).s, (b as number) & 255]);
        case 'c+str':
          return mk('str', [(a as number) & 255, ...(b as H).s]);
        case 'cstr+':
        case 'cstr-': {
          const c = a as CS;
          const o = c.o + (name === 'cstr+' ? 1 : -1) * (b as number);
          if (o < 0 || o > c.b.length) return trap('Aritmética de ponteiro saiu do texto.');
          return new CS(c.b, o);
        }
        case 'it-it':
          return (a as P).i - (b as P).i;
        case 'it+n':
        case 'it-n':
          return movePtr(a as P, name === 'it+n' ? (b as number) : -(b as number));
        case 'opt==':
        case 'opt!=': {
          const [o, other] = a instanceof H && a.tag === 'opt' ? [a, b] : [b as H, a];
          const eq = other === NULLOPT ? !o.s.length : o.s.length > 0 && cmpV(o.s[0], other) === 0;
          return name === 'opt==' ? eq : !eq;
        }
      }
      if (name.startsWith('str')) {
        yield* work(bulk(Math.min((a as H).s.length, (b as H).s.length)));
        return arith(name.slice(3), cmpV(a, b), 0, { k: 'int', n: 'int' });
      }
      if (name.startsWith('it')) {
        const p = a as P,
          q = b as P;
        if (p.h !== q.h) return trap('Comparação de iteradores de contêineres diferentes.');
        return arith(name.slice(2), p.i, q.i, { k: 'int', n: 'long' });
      }
      if (name.startsWith('cmp')) return arith(name.slice(3), cmpV(a, b), 0, { k: 'int', n: 'int' });
    }
    if (e.r?.k === 'op') return asValue(e.r.f, yield* callish(e));
    const a = yield* value(e.l);
    const b = yield* value(e.r2);
    const lt = unqual(e.l.t!),
      rt = unqual(e.r2.t!);
    const isP = (t: Ty, v: V) => t.k === 'ptr' || t.k === 'nullptr' || v instanceof P || v instanceof CS;
    if (isP(lt, a) || isP(rt, b)) {
      if ((e.op === '+' || e.op === '-') && isP(lt, a) && !isP(rt, b))
        return movePtr(a as P, e.op === '+' ? (b as number) : -(b as number));
      if (e.op === '+') return movePtr(b as P, a as number);
      const p = ptrOf(a),
        q = ptrOf(b);
      if (e.op === '==') return ptrEq(p, q);
      if (e.op === '!=') return !ptrEq(p, q);
      const x = p instanceof CS ? null : addr(p),
        y = q instanceof CS ? null : addr(q);
      if (!x || !y || x.h !== y.h || !x.h)
        return trap('Comparação ou subtração de ponteiros de objetos diferentes.');
      if (e.op === '-') return x.i - y.i;
      return arith(e.op, x.i, y.i, { k: 'int', n: 'long' });
    }
    const ct = (e as { ct?: Ty }).ct ?? e.t!;
    return arith(e.op, a as number, b as number, unqual(ct));
  }

  function* rvalue(e: Expr): Work<V> {
    switch (e.tag) {
      case 'int': {
        let v = literals.get(e);
        if (v === undefined) {
          const raw = e.raw.replace(/[uUlL]+$/, '');
          v = /^0[0-7]+$/.test(raw) ? parseInt(raw.slice(1), 8) : Number(raw);
          literals.set(e, v);
        }
        return v;
      }
      case 'float': {
        const n = Number(e.raw.replace(/[fF]$/, ''));
        return e.t!.k === 'float' && e.t!.n === 'float' ? Math.fround(n) : n;
      }
      case 'char':
        return e.value > 127 ? e.value - 256 : e.value;
      case 'str': {
        let v = literals.get(e);
        if (!v) {
          v = new CS([...e.bytes], 0);
          literals.set(e, v);
        }
        return v;
      }
      case 'bool':
        return e.value;
      case 'nullptr':
        return NULLP;
      case 'this':
        return frame().self ?? trap('this fora de método.');
      case 'paren':
        return yield* value(e.x);
      case 'name': {
        const r = e.r!;
        if (r.k === 'const') return r.value;
        if (r.k === 'fn') return new Fn(r.f);
        if (r.k === 'lib') return r.name === 'nullopt' ? NULLOPT : r.name === 'endl' ? ENDL : COUT;
        if (e.t?.k === 'lib' && e.t.name === 'endl') return ENDL;
        return deref(yield* locInner(e));
      }
      case 'unary': {
        if (e.r?.k === 'op') return asValue(e.r.f, yield* callish(e));
        if (e.op === '*') return deref(yield* locInner(e));
        if (e.op === '&') {
          if (e.x.r?.k === 'fn') return new Fn(e.x.r.f);
          return addr(yield* loc(e.x));
        }
        const v = yield* value(e.x);
        if (e.op === '!') return !truthy(v);
        const t = unqual(e.t!);
        if (e.op === '+') return v;
        if (e.op === '-') return t.k === 'float' ? -(v as number) : checkResult(-(v as number), t, 'negação');
        const n = (t as Extract<Ty, { k: 'int' }>).n;
        return signedInt(n)
          ? -(v as number) - 1
          : INT64(n)
            ? trap('~ em sem sinal de 64 bits fora do perfil exato.')
            : range(n)[1] - (v as number);
      }
      case 'incdec': {
        const r = yield* incdec(e);
        return r instanceof P && e.prefix && e.r?.k !== 'op'
          ? deref(r)
          : e.r?.k === 'op'
            ? asValue(e.r.f, r)
            : (r as V);
      }
      case 'binary':
        return yield* binary(e);
      case 'logical': {
        const a = truthy(yield* value(e.l));
        if (e.op === '&&') return a && truthy(yield* value(e.r2));
        return a || truthy(yield* value(e.r2));
      }
      case 'assign':
        return deref(yield* assign(e));
      case 'cond':
        return truthy(yield* value(e.c)) ? yield* value(e.a) : yield* value(e.b);
      case 'comma':
        yield* discard(e.l);
        return yield* value(e.r2);
      case 'call': {
        const r = yield* call(e);
        return e.lv && r instanceof P ? deref(r) : (r as V);
      }
      case 'index':
      case 'member':
        return deref(yield* locInner(e));
      case 'cast':
        return yield* cast(e);
      case 'construct':
        return yield* make((e.r as { plan: Plan }).plan, e.t!);
      case 'new':
        return yield* newExpr(e);
      case 'delete':
        yield* deleteExpr(e);
        return undefined;
      case 'sizeof':
        return (e as { value?: number }).value!;
      case 'lambda': {
        const t = e.t as Extract<Ty, { k: 'lambda' }>;
        const caps: P[] = [];
        for (const c of t.l.captures)
          caps.push(
            c.byRef ? varLoc(c.v) : new P(mk('box', [yield* copyV(deref(varLoc(c.v)), c.v.type)]), 0),
          );
        return new Lam(t.l, caps, t.l.self ? frame().self : null);
      }
      case 'list':
        return trap('Lista entre chaves sem tipo.');
      case 'throw':
        return yield* throwExpr(e);
      case 'conv':
        return yield* convValue(e);
    }
  }
  function* convValue(e: Extract<Expr, { tag: 'conv' }>): Work<V> {
    switch (e.how) {
      case 'bind':
      case 'tmp':
        return yield* value(e.x);
      case 'num':
      case 'bool':
        return conv(yield* value(e.x), e.x.t!, e.to);
      case 'enum':
        return conv(yield* value(e.x), e.x.t!, { k: 'int', n: 'int' });
      case 'decay': {
        const v = yield* value(e.x);
        return v instanceof H ? new P(v, 0) : v;
      }
      case 'fnptr':
        return new Fn((e.x.r as { f: FuncInfo }).f);
      case 'ptr':
        return yield* value(e.x);
      case 'null':
        yield* value(e.x);
        return NULLP;
      case 'str': {
        const v = yield* value(e.x);
        return v instanceof CS ? mk('str', csText(v)) : v;
      }
      case 'nullopt':
        yield* value(e.x);
        return mk('opt', []);
      case 'opt':
        return mk('opt', [yield* owned(e.x)]);
      case 'optbool':
        return ((yield* value(e.x)) as H).s.length > 0;
      case 'val':
        return new VB(enc(yield* value(e.x), e.via as Ty, { n: 0 }, 0));
      case 'slice': {
        const v = (yield* value(e.x)) as H;
        return yield* copyObj(v, (unqual(e.to) as Extract<Ty, { k: 'class' }>).cls);
      }
      case 'ctor': {
        const f = e.via as FuncInfo;
        return yield* ctorCall(
          (unqual(e.to) as Extract<Ty, { k: 'class' }>).cls,
          f,
          yield* bindArgs(f, [e.x]),
        );
      }
      case 'list':
        return yield* listValue(e);
      case 'strarr': {
        const bytes = (e.x as Extract<Expr, { tag: 'str' }>).bytes;
        const len = (unqual(e.to) as Extract<Ty, { k: 'arr' }>).len;
        const out: V[] = [];
        for (let i = 0; i < len; i++)
          out.push(i < bytes.length ? (bytes[i]! > 127 ? bytes[i]! - 256 : bytes[i]!) : 0);
        return mk('arr', out);
      }
      case 'arrstr': {
        const a = (yield* value(e.x)) as H;
        return new CS(
          a.s.map((x) => ((x as number) ?? 0) & 255),
          0,
        );
      }
    }
    return trap(`Conversão ${e.how} desconhecida.`);
  }
  function* cast(e: Extract<Expr, { tag: 'cast' }>): Work<V> {
    const name = e.r?.k === 'libop' ? e.r.name : '';
    if (name === 'refcast') return deref(yield* locInner(e));
    const v = yield* value(e.x);
    if (name === 'dyncast' || name === 'downcast') {
      const p = v as P;
      if (!p.h) return NULLP;
      const target = (unqual(e.t!) as Extract<Ty, { k: 'ptr' }>).to as Extract<Ty, { k: 'class' }>;
      const obj = objOf(p);
      if (isDerived(obj.cls!, target.cls)) return new P(obj, -1);
      if (name === 'dyncast') return NULLP;
      return trap(`static_cast: o objeto é ${obj.cls!.name}, não ${target.cls.name}.`);
    }
    if (e.t!.k === 'void') return undefined;
    return v;
  }
  function* newExpr(e: Extract<Expr, { tag: 'new' }>): Work<V> {
    const plan = (e.r as { plan: Plan }).plan;
    const t = (e.t as Extract<Ty, { k: 'ptr' }>).to;
    if (heapLive.size >= CPP_LIMITS.heap) return trap(`Mais de ${CPP_LIMITS.heap} alocações vivas com new.`);
    stats.allocations++;
    if (e.count) {
      const n = (yield* value(e.count)) as number;
      if (n < 0 || n > CPP_LIMITS.elements) return trap(`Tamanho ${n} inválido em new[].`);
      yield* work(bulk(n));
      const out: V[] = [];
      for (let i = 0; i < n; i++) {
        if (plan.k === 'items' && !plan.each)
          out.push(plan.items[i] ? yield* make(plan.items[i]!, t) : yield* zero(t));
        else if (plan.k === 'items') out.push(yield* make(plan.items[0]!, t));
        else if (plan.k === 'zero') out.push(yield* zero(t));
        else out.push(yield* make(plan, t));
      }
      const arr = mk('arr', out);
      arr.heap = 2;
      heapLive.add(arr);
      return new P(arr, 0);
    }
    const v = yield* make(plan, t);
    if (v instanceof H && v.tag === 'obj') {
      v.heap = 1;
      heapLive.add(v);
      return new P(v, -1);
    }
    const box = mk('box', [v]);
    box.heap = 1;
    heapLive.add(box);
    return new P(box, 0);
  }
  const virtualDtor = (c: ClassInfo): boolean => !!c.dtor?.virtual || (!!c.base && virtualDtor(c.base));
  function* deleteExpr(e: Extract<Expr, { tag: 'delete' }>): Work<void> {
    const p = (yield* value(e.x)) as P;
    if (!(p instanceof P)) return trap('delete de valor que não é ponteiro.');
    if (!p.h) return;
    const st = (unqual(e.x.t!) as Extract<Ty, { k: 'ptr' }>).to;
    let h = p.h;
    if (p.i >= 0 && h.tag === 'arr' && h.heap !== 2) {
      const el = h.s[p.i];
      if (el instanceof H && el.tag === 'obj') h = el;
    }
    if (e.array) {
      if (h.heap === 1) return trap('delete[] em memória criada com new (use delete).');
      if (h.heap !== 2 || p.i !== 0) return trap('delete[] de memória que não veio de new[].');
      if (!h.alive || !heapLive.has(h)) return trap('delete[] duplo: a memória já foi liberada.');
      for (let i = h.s.length - 1; i >= 0; i--) yield* destroy(h.s[i], st);
      kill(h);
      heapLive.delete(h);
      return;
    }
    if (h.heap === 2) return trap('delete em memória criada com new[] (use delete[]).');
    if (h.heap !== 1) return trap('delete de memória que não veio de new.');
    if (!h.alive || !heapLive.has(h)) return trap('delete duplo: a memória já foi liberada.');
    if (h.tag === 'obj') {
      const sc = (unqual(st) as Extract<Ty, { k: 'class' }>).cls;
      if (h.cls !== sc && !virtualDtor(sc))
        return trap(
          `delete de ${h.cls!.name} por ponteiro para ${sc.name} sem destrutor virtual (comportamento indefinido).`,
        );
      yield* destroyObj(h, h.cls!);
    } else yield* destroy(h.s[0], st);
    kill(h);
    heapLive.delete(h);
  }
  function* throwExpr(e: Extract<Expr, { tag: 'throw' }>): Work<never> {
    if (!e.x) {
      for (let k = frames.length - 1; k >= 0; k--) {
        const c = frames[k]!.caught.at(-1);
        if (c) throw c;
      }
      return trap('throw; sem exceção ativa.');
    }
    const v = yield* owned(e.x);
    const t = unqual(e.x.t!);
    throw new CppThrow(v, t.k === 'class' && v instanceof H ? { k: 'class', cls: v.cls! } : t);
  }
  function* discard(e: Expr): Work<void> {
    if (e.lv) {
      yield* loc(e);
      return;
    }
    const v = yield* value(e);
    if (v instanceof H && e.t) yield* destroy(v, e.t);
  }

  // ---------- chamadas ----------
  function* call(e: Extract<Expr, { tag: 'call' }>): Work<V | P> {
    const r = e.r!;
    switch (r.k) {
      case 'call':
        return yield* callUser(e, r);
      case 'host':
        return yield* hostCall(e, r);
      case 'op':
        return yield* callish(e);
      case 'callv': {
        const fv = yield* value(e.fn);
        if (fv instanceof Lam) {
          const f = (e as { lam?: FuncInfo }).lam ?? fv.info.call;
          return yield* invoke(f, fv.self, yield* bindArgs(f, e.args), fv);
        }
        if (fv instanceof Fn) return yield* invoke(fv.f, null, yield* bindArgs(fv.f, e.args));
        if (fv instanceof P && !fv.h) return trap('Chamada por ponteiro de função nulo.');
        return trap('Valor não pode ser chamado.');
      }
      case 'lib':
        return r.name.includes('.') ? yield* libMethod(e, r.name) : yield* libCall(e, r.name);
    }
    return trap('Chamada inválida.');
  }
  /** Elementos [a, b) de dois iteradores/ponteiros. */
  function rangeOf(a: P, b: P): [H, number, number] {
    if (!a.h || a.h !== b.h) return trap('Intervalo com iteradores de contêineres diferentes.');
    if (!a.h.alive) return trap('Intervalo sobre contêiner já destruído.');
    if (a.i > b.i || b.i > a.h.s.length) return trap('Intervalo de iteradores inválido.');
    return [a.h, a.i, b.i];
  }
  function* libCall(e: Extract<Expr, { tag: 'call' }>, name: string): Work<V | P> {
    const a = e.args;
    const vals = function* (n = a.length) {
      const out: V[] = [];
      for (let i = 0; i < n; i++) out.push(yield* value(a[i]!));
      return out;
    };
    switch (name) {
      case 'sort':
      case 'reverse':
      case 'min_element':
      case 'max_element': {
        const [p, q] = (yield* vals(2)) as P[];
        const [h, i0, i1] = rangeOf(p!, q!);
        const fv = a[2] ? yield* value(a[2]) : undefined;
        const el = rangeElem(a[0]!.t!, h);
        const lt = function* (x: number, y: number): Work<boolean> {
          W += 1;
          if (fv !== undefined)
            return truthy(asValueAny(yield* callValue(a[2]!, fv, [new P(h, x), new P(h, y)])));
          return yield* less(h.s[x], h.s[y], el, (e as { less?: FuncInfo }).less);
        };
        if (name === 'reverse') {
          yield* work(bulk(i1 - i0));
          const part = h.s.slice(i0, i1).reverse();
          h.s.splice(i0, part.length, ...part);
          return undefined;
        }
        if (name === 'sort') {
          // shortcut: merge sort estável; a ordem de iguais pode diferir do introsort do libstdc++.
          const idx: V[] = h.s.slice(i0, i1);
          const sorted = yield* mergeSort(idx, function* (x, y) {
            const tmp = mk('arr', [x, y]);
            W += 1;
            if (fv !== undefined)
              return truthy(asValueAny(yield* callValue(a[2]!, fv, [new P(tmp, 0), new P(tmp, 1)])));
            return yield* less(x, y, el, (e as { less?: FuncInfo }).less);
          });
          h.s.splice(i0, sorted.length, ...sorted);
          if (W >= 4) yield* drain();
          return undefined;
        }
        if (i0 === i1) return q!;
        let best = i0;
        for (let k = i0 + 1; k < i1; k++) {
          if (name === 'min_element' ? yield* lt(k, best) : yield* lt(best, k)) best = k;
          if (W >= 4) yield* drain();
        }
        return new P(h, best);
      }
      case 'fill': {
        const [p, q] = (yield* vals(2)) as P[];
        const [h, i0, i1] = rangeOf(p!, q!);
        const v = yield* value(a[2]!);
        yield* work(bulk(i1 - i0));
        for (let k = i0; k < i1; k++) h.s[k] = (yield* copyV(v, a[2]!.t!)) as V;
        return undefined;
      }
      case 'find':
      case 'count': {
        const [p, q] = (yield* vals(2)) as P[];
        const [h, i0, i1] = rangeOf(p!, q!);
        const v = yield* value(a[2]!);
        let n = 0;
        yield* work(bulk(i1 - i0));
        for (let k = i0; k < i1; k++)
          if (cmpV(h.s[k], v) === 0) {
            if (name === 'find') return new P(h, k);
            n++;
          }
        return name === 'find' ? q! : n;
      }
      case 'find_if':
      case 'count_if':
      case 'any_of':
      case 'all_of':
      case 'none_of': {
        const [p, q] = (yield* vals(2)) as P[];
        const [h, i0, i1] = rangeOf(p!, q!);
        const fv = yield* value(a[2]!);
        let n = 0;
        for (let k = i0; k < i1; k++) {
          W += 1;
          const ok = truthy(asValueAny(yield* callValue(a[2]!, fv, [new P(h, k)])));
          if (ok) {
            if (name === 'find_if') return new P(h, k);
            if (name === 'any_of') return true;
            if (name === 'none_of') return false;
            n++;
          } else if (name === 'all_of') return false;
        }
        return name === 'find_if' ? q! : name === 'count_if' ? n : name === 'any_of' ? false : true;
      }
      case 'accumulate': {
        const [p, q] = (yield* vals(2)) as P[];
        const [h, i0, i1] = rangeOf(p!, q!);
        let acc = yield* owned(a[2]!);
        const at = unqual(a[2]!.t!);
        const fv = a[3] ? yield* value(a[3]) : undefined;
        for (let k = i0; k < i1; k++) {
          W += 1;
          if (fv !== undefined) {
            const tmp = mk('box', [acc]);
            acc = asValueAny(yield* callValue(a[3]!, fv, [new P(tmp, 0), new P(h, k)]));
          } else if (acc instanceof H) {
            const x = h.s[k];
            acc = mk(
              'str',
              (acc.s as number[]).concat(x instanceof CS ? csText(x) : ((x as H).s as number[])),
            );
          } else acc = arith('+', acc as number, Number(h.s[k]), at) as number;
          if (W >= 4) yield* drain();
        }
        return acc;
      }
      case 'min':
      case 'max': {
        const fv = a[2] ? yield* value(a[2]) : undefined;
        const t = unqual(e.t!);
        const lt = function* (x: P, y: P): Work<boolean> {
          if (fv !== undefined) return truthy(asValueAny(yield* callValue(a[2]!, fv, [x, y])));
          return yield* less(deref(x), deref(y), t, (e as { less?: FuncInfo }).less);
        };
        const x = yield* loc(a[0]!),
          y = yield* loc(a[1]!);
        // std::min devolve b só se b < a; std::max devolve b só se a < b.
        const pick = name === 'min' ? ((yield* lt(y, x)) ? y : x) : (yield* lt(x, y)) ? y : x;
        return yield* copyV(deref(pick), t);
      }
      case 'min{}':
      case 'max{}': {
        const items = (a[0] as Extract<Expr, { tag: 'list' }>).items;
        let best = yield* value(items[0]!);
        for (const it of items.slice(1)) {
          const v = yield* value(it);
          if (name === 'min{}' ? cmpV(v, best) < 0 : cmpV(best, v) < 0) best = v;
        }
        return best;
      }
      case 'swap': {
        const x = yield* loc(a[0]!),
          y = yield* loc(a[1]!);
        const t = unqual(a[0]!.t!);
        if (t.k === 'class') {
          const ox = objOf(x),
            oy = objOf(y);
          const tmp = yield* copyObj(ox, t.cls);
          yield* assignObj(ox, oy, t.cls);
          yield* assignObj(oy, tmp, t.cls);
          yield* destroy(tmp, t);
          return undefined;
        }
        const vx = deref(x);
        store(x, deref(y));
        store(y, vx);
        return undefined;
      }
      case 'to_string': {
        const v = (yield* value(a[0]!)) as number;
        const t = unqual(a[0]!.t!);
        return mk(
          'str',
          utf8(t.k === 'float' ? (v < 0 ? '-' : '') + floatBody(Math.abs(v), 'f', 6, false) : String(v)),
        );
      }
      case 'stoi':
      case 'stol':
      case 'stod': {
        const text = fromUtf8((deref(yield* loc(a[0]!)) as H).s as number[]);
        const m =
          name === 'stod'
            ? /^\s*[+-]?(\d+\.?\d*([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?)/.exec(text)
            : /^\s*[+-]?\d+/.exec(text);
        if (!m) return yield* stdThrow('invalid_argument', name);
        const v = Number(m[0]);
        if (name === 'stoi' && (v < -(2 ** 31) || v >= 2 ** 31)) return yield* stdThrow('out_of_range', name);
        if (name === 'stol' && !Number.isSafeInteger(v)) return yield* stdThrow('out_of_range', name);
        return v;
      }
      case 'abs': {
        const v = (yield* value(a[0]!)) as number;
        return unqual(e.t!).k === 'float' ? Math.abs(v) : checkResult(Math.abs(v), unqual(e.t!), 'abs');
      }
      case 'fabs':
        return Math.abs((yield* value(a[0]!)) as number);
      case 'sqrt':
        return Math.sqrt((yield* value(a[0]!)) as number);
      case 'floor':
        return Math.floor((yield* value(a[0]!)) as number);
      case 'ceil':
        return Math.ceil((yield* value(a[0]!)) as number);
      case 'round': {
        const v = (yield* value(a[0]!)) as number;
        return Math.sign(v) * Math.round(Math.abs(v));
      }
      case 'pow': {
        const [x, y] = (yield* vals(2)) as number[];
        return Math.pow(x!, y!);
      }
      case 'pair':
        return mk('pair', [yield* owned(a[0]!), yield* owned(a[1]!)]);
      case 'strlen':
        return csText((yield* value(a[0]!)) as CS).length;
      case 'strcmp': {
        const [x, y] = (yield* vals(2)) as CS[];
        return cmpV(mk('str', csText(x!)), mk('str', csText(y!)));
      }
      case 'assert':
        if (!truthy(yield* value(a[0]!)))
          return trap(`assert falhou: ${(e as { text?: string }).text ?? ''}.`);
        return undefined;
      case 'printf': {
        const fmt = csText((yield* value(a[0]!)) as CS);
        const args: FormatArg[] = [];
        for (const x of a.slice(1)) {
          const v = yield* value(x);
          const t = unqual(x.t!);
          if (v instanceof CS) args.push({ text: csText(v), address: '0x1000' });
          else if (v instanceof P) args.push({ text: null, address: fakeAddress(v) });
          else if (t.k === 'float') args.push(v as number);
          else args.push(BigInt(Number(v)));
        }
        let bytes: number[];
        try {
          bytes = formatC(fmt, args);
        } catch (error) {
          return trap(error instanceof Error ? error.message : 'Formato inválido.');
        }
        yield* emit(bytes);
        return bytes.length;
      }
    }
    return trap(`std::${name} indisponível.`);
  }
  function rangeElem(t: Ty, h: H): Ty {
    const it = unqual(t);
    if (it.k === 'ptr') return unqual(it.to);
    return unqual(elemTypes((it as Extract<Ty, { k: 'lib' }>).args[0]!, h.tag)[0]!);
  }
  const asValueAny = (r: V | P): V => (r instanceof P ? deref(r) : r);
  function* mergeSort(items: V[], lt: (x: V, y: V) => Work<boolean>): Work<V[]> {
    if (items.length < 2) return items;
    const mid = items.length >> 1;
    const left = yield* mergeSort(items.slice(0, mid), lt);
    const right = yield* mergeSort(items.slice(mid), lt);
    const out: V[] = [];
    let i = 0,
      j = 0;
    while (i < left.length && j < right.length) {
      if (yield* lt(right[j], left[i])) out.push(right[j++]);
      else out.push(left[i++]);
      if (W >= 4) yield* drain();
    }
    while (i < left.length) out.push(left[i++]);
    while (j < right.length) out.push(right[j++]);
    return out;
  }
  function* libMethod(e: Extract<Expr, { tag: 'call' }>, full: string): Work<V | P> {
    const fn = e.fn as Extract<Expr, { tag: 'member' }>;
    const [kind, m] = full.split('.') as [string, string];
    const target = fn.arrow ? deref((yield* value(fn.x)) as P) : deref(yield* loc(fn.x));
    if (target instanceof VB) return valueMethod(target.b, m);
    const h = target as H;
    if (!h.alive) return trap('Uso de contêiner já destruído.');
    const a = e.args;
    const ct = unqual(fn.x.t!.k === 'ptr' ? (fn.x.t as Extract<Ty, { k: 'ptr' }>).to : fn.x.t!) as Extract<
      Ty,
      { k: 'lib' }
    >;
    const ot = fn.arrow ? (unqual(fn.x.t!) as Extract<Ty, { k: 'ptr' }>).to : fn.x.t!;
    const libT = unqual(ot) as Extract<Ty, { k: 'lib' }>;
    void ct;
    const size = h.s.length;
    const idx = function* (i: number) {
      const n = (yield* value(a[i]!)) as number;
      return n;
    };
    switch (m) {
      case 'size':
        return size;
      case 'empty':
        return size === 0;
      case 'clear':
        for (const x of h.s) if (x instanceof H) yield* destroy(x, elemTypes(libT, h.tag)[0]!);
        h.s.length = 0;
        return undefined;
      case 'begin':
        return new P(h, 0);
      case 'end':
        return new P(h, size);
      case 'c_str':
        return new CS([...(h.s as number[])], 0);
    }
    if (kind === 'string' || kind === 'vector' || kind === 'array') {
      const el = kind === 'string' ? ({ k: 'int', n: 'char' } as Ty) : libT.args[0]!;
      switch (m) {
        case 'push_back': {
          let v = kind === 'string' ? ((yield* value(a[0]!)) as number) & 255 : yield* owned(a[0]!);
          // Sem construtor de movimento no perfil: temporário de classe com cópia própria é copiado e destruído no fim da expressão.
          const ue = unqual(el);
          if (ue.k === 'class' && ue.cls.copyCtor && !strip(a[0]!).lv && v instanceof H) {
            temp(v, el);
            v = yield* copyObj(v, ue.cls);
          }
          if (size >= CPP_LIMITS.elements) return trap('Contêiner cheio demais.');
          h.s.push(v);
          return undefined;
        }
        case 'emplace_back': {
          const v = yield* make((e as { plan?: Plan }).plan!, el);
          if (size >= CPP_LIMITS.elements) return trap('Contêiner cheio demais.');
          h.s.push(v);
          return undefined;
        }
        case 'pop_back': {
          if (!size) return trap(`pop_back em ${kind === 'string' ? 'std::string' : 'std::vector'} vazio.`);
          const v = h.s.pop();
          if (v instanceof H) yield* destroy(v, el);
          return undefined;
        }
        case 'front':
        case 'back':
          if (!size) return trap(`${m}() em contêiner vazio.`);
          return new P(h, m === 'front' ? 0 : size - 1);
        case 'at': {
          const i = yield* idx(0);
          if (i < 0 || i >= size)
            return yield* stdThrow(
              'out_of_range',
              kind === 'string'
                ? `basic_string::at: __n (which is ${i}) >= this->size() (which is ${size})`
                : kind === 'array'
                  ? `array::at: __n (which is ${i}) >= _Nm (which is ${size})`
                  : `vector::_M_range_check: __n (which is ${i}) >= this->size() (which is ${size})`,
            );
          return new P(h, i);
        }
        case 'append': {
          const s = (yield* value(a[0]!)) as H;
          h.s.push(...s.s);
          return new P(h, -1);
        }
        case 'substr': {
          const p = a[0] ? yield* idx(0) : 0;
          const n = a[1] ? yield* idx(1) : Number.MAX_SAFE_INTEGER;
          if (p > size)
            return yield* stdThrow(
              'out_of_range',
              `basic_string::substr: __pos (which is ${p}) > this->size() (which is ${size})`,
            );
          return mk('str', h.s.slice(p, p + Math.min(n, size - p)));
        }
        case 'find':
        case 'rfind':
        case 'findc':
        case 'rfindc': {
          const needle = m.endsWith('c')
            ? [((yield* value(a[0]!)) as number) & 255]
            : (((yield* value(a[0]!)) as H).s as number[]);
          const from = a[1] ? yield* idx(1) : m.startsWith('r') ? Number.MAX_SAFE_INTEGER : 0;
          const hay = h.s as number[];
          yield* work(bulk(hay.length));
          const at = (k: number) => needle.every((b, j) => hay[k + j] === b);
          if (m.startsWith('r')) {
            for (let k = Math.min(from, hay.length - needle.length); k >= 0; k--) if (at(k)) return k;
          } else for (let k = from; k + needle.length <= hay.length; k++) if (at(k)) return k;
          return Number.MAX_SAFE_INTEGER;
        }
        case 'resize': {
          const n = yield* idx(0);
          if (n < 0 || n > CPP_LIMITS.elements) return trap(`resize(${n}) inválido.`);
          while (h.s.length > n) {
            const v = h.s.pop();
            if (v instanceof H) yield* destroy(v, el);
          }
          const proto = a[1] ? yield* value(a[1]) : undefined;
          while (h.s.length < n) h.s.push(proto !== undefined ? yield* copyV(proto, el) : yield* zero(el));
          return undefined;
        }
        case 'reserve': {
          const n = yield* idx(0);
          if (n < 0 || n > CPP_LIMITS.elements) return trap(`reserve(${n}) acima do limite.`);
          return undefined;
        }
        case 'insert': {
          const p = (yield* value(a[0]!)) as P;
          if (p.h !== h || p.i < 0 || p.i > size) return trap('insert com iterador de outro contêiner.');
          h.s.splice(p.i, 0, yield* owned(a[1]!));
          yield* work(bulk(size));
          return new P(h, p.i);
        }
        case 'erase': {
          const p = (yield* value(a[0]!)) as P;
          const q = a[1] ? ((yield* value(a[1])) as P) : new P(h, p.i + 1);
          if (p.h !== h || q.h !== h || p.i < 0 || q.i > size || p.i > q.i || (p.i === size && !a[1]))
            return trap('erase com iterador inválido.');
          for (const v of h.s.splice(p.i, q.i - p.i)) if (v instanceof H) yield* destroy(v, el);
          yield* work(bulk(size));
          return new P(h, p.i);
        }
        case 'fill': {
          const v = yield* value(a[0]!);
          for (let k = 0; k < size; k++) h.s[k] = yield* copyV(v, el);
          return undefined;
        }
      }
    }
    if (kind === 'map' || kind === 'set') {
      const kt = libT.args[0]!;
      const pairs = kind === 'map';
      switch (m) {
        case 'count':
          return (yield* search(h, yield* value(a[0]!), kt, pairs))[1] ? 1 : 0;
        case 'find': {
          const [i, found] = yield* search(h, yield* value(a[0]!), kt, pairs);
          return new P(h, found ? i : size);
        }
        case 'at': {
          const [i, found] = yield* search(h, yield* value(a[0]!), kt, true);
          if (!found) return yield* stdThrow('out_of_range', 'map::at');
          return new P(h.s[i] as H, 1);
        }
        case 'erase': {
          const [i, found] = yield* search(h, yield* value(a[0]!), kt, pairs);
          if (!found) return 0;
          const [v] = h.s.splice(i, 1);
          yield* destroy(v, elemTypes(libT, h.tag)[0]!);
          return 1;
        }
        case 'eraseit': {
          const p = (yield* value(a[0]!)) as P;
          if (p.h !== h || p.i < 0 || p.i >= size) return trap('erase com iterador inválido.');
          const [v] = h.s.splice(p.i, 1);
          yield* destroy(v, elemTypes(libT, h.tag)[0]!);
          return new P(h, p.i);
        }
        case 'insert': {
          const v = yield* owned(a[0]!);
          const [i, added] = pairs ? yield* mapInsert(h, v as H, kt) : yield* setInsert(h, v, kt);
          if (!added && v instanceof H) yield* destroy(v, elemTypes(libT, h.tag)[0]!);
          return mk('pair', [new P(h, i), added]);
        }
      }
    }
    if (kind === 'optional')
      switch (m) {
        case 'has_value':
          return size > 0;
        case 'value':
          if (!size) return yield* stdThrow('bad_optional_access');
          return new P(h, 0);
        case 'value_or':
          return size ? yield* copyV(h.s[0], libT.args[0]!) : yield* owned(a[0]!);
        case 'reset':
          if (size) yield* destroy(h.s.pop(), libT.args[0]!);
          return undefined;
      }
    return trap(`Método ${m} indisponível.`);
  }
  function valueMethod(b: BoundaryValue, m: string): V {
    const kind =
      b === null
        ? 'null'
        : typeof b === 'boolean'
          ? 'bool'
          : typeof b === 'number'
            ? 'int'
            : typeof b === 'string'
              ? 'string'
              : b.kind;
    switch (m) {
      case 'is_null':
        return kind === 'null';
      case 'is_bool':
        return kind === 'bool';
      case 'is_int':
        return kind === 'int';
      case 'is_double':
        return kind === 'float';
      case 'is_string':
        return kind === 'string';
      case 'is_enum':
        return kind === 'enum';
      case 'is_list':
        return kind === 'list' || kind === 'tuple' || kind === 'set' || kind === 'coordinate';
      case 'is_map':
        return kind === 'map';
      case 'as_bool':
        if (typeof b !== 'boolean') return trap('Value não guarda bool.');
        return b;
      case 'as_int':
      case 'as_long':
        if (typeof b !== 'number') return trap(`Value não guarda inteiro (${kind}).`);
        if (m === 'as_int' && (b < -(2 ** 31) || b >= 2 ** 31))
          return trap('Value fora do intervalo de int.');
        return b;
      case 'as_double':
        if (typeof b === 'number') return b;
        if (b && typeof b === 'object' && b.kind === 'float') return b.value;
        return trap(`Value não guarda número (${kind}).`);
      case 'as_string':
        if (typeof b !== 'string') return trap(`Value não guarda texto (${kind}).`);
        return mk('str', utf8(b));
      case 'enum_name':
        if (!b || typeof b !== 'object' || b.kind !== 'enum') return trap('Value não guarda enum.');
        return mk('str', utf8(b.name));
      case 'as_list': {
        if (b && typeof b === 'object' && b.kind === 'coordinate')
          return mk('vec', [new VB(b.x), new VB(b.y)]);
        if (!b || typeof b !== 'object' || !('items' in b) || b.kind === 'map')
          return trap(`Value não guarda lista (${kind}).`);
        return mk(
          'vec',
          b.items.map((x) => new VB(x)),
        );
      }
      case 'as_map': {
        if (!b || typeof b !== 'object' || b.kind !== 'map') return trap(`Value não guarda mapa (${kind}).`);
        const pairs = b.items.map(([k, x]) =>
          mk('pair', [mk('str', utf8(typeof k === 'string' ? k : valueText(k))), new VB(x)]),
        );
        pairs.sort((p, q) => cmpV(p.s[0], q.s[0]));
        return mk('map', pairs);
      }
    }
    return trap(`Value não tem ${m}().`);
  }

  // ---------- comandos ----------
  function* stmt(st: Stmt): Work<Flow> {
    pos = frame().pos = st;
    if (st.tag !== 'block') {
      if (st.tag === 'case' || st.tag === 'default') return undefined;
      if (probe?.before(st.line, st.column, frames.length - 1))
        yield { line: st.line, column: st.column, ticks: 0, pause: true };
      if ((W += 1) >= 4) yield* drain();
    }
    const fr = frame();
    const mark = fr.temps.length;
    let thrown: unknown;
    try {
      return yield* run(st);
    } catch (error) {
      thrown = error;
      throw error;
    } finally {
      if (fr.temps.length > mark) yield* unwind(fr.temps, mark, thrown);
    }
  }
  function* full(e: Expr): Work<V> {
    const fr = frame();
    const mark = fr.temps.length;
    const v = yield* value(e);
    if (fr.temps.length > mark) yield* unwind(fr.temps, mark, undefined);
    return v;
  }
  function* block(b: Block, scoped = true): Work<Flow> {
    const fr = frame();
    const mark = fr.scope.length;
    let thrown: unknown;
    try {
      for (const st of b.body) {
        const flow = yield* stmt(st);
        if (flow) return flow;
      }
      return undefined;
    } catch (error) {
      thrown = error;
      throw error;
    } finally {
      if (scoped || thrown === undefined || fr.scope.length > mark) yield* unwind(fr.scope, mark, thrown);
    }
  }
  function* scoped(body: Stmt): Work<Flow> {
    const fr = frame();
    const mark = fr.scope.length;
    let thrown: unknown;
    try {
      return yield* stmt(body);
    } catch (error) {
      thrown = error;
      throw error;
    } finally {
      yield* unwind(fr.scope, mark, thrown);
    }
  }
  function* declare(d: VarDecl): Work<void> {
    const v = d.v!;
    const plan = (d as VarDecl & { plan?: Plan }).plan!;
    const fr = frame();
    if (v.staticLocal) {
      if (globals.has(v)) return;
      if (plan.k === 'bind') {
        globals.set(v, yield* loc(plan.x));
        return;
      }
      const box = mk('box', [undefined]);
      box.s[0] = yield* make(plan, v.type);
      globals.set(v, new P(box, 0));
      built.push({ box, t: v.type });
      return;
    }
    if (d.binding) {
      const parts = (d as VarDecl & { parts?: Var[] }).parts!;
      let whole: P;
      if (v.type.k === 'ref') {
        const tm = fr.temps.length;
        whole = yield* loc(plan.k === 'bind' ? plan.x : (plan as { x: Expr }).x);
        fr.scope.push(...fr.temps.splice(tm));
      } else {
        const box = mk('box', [yield* make(plan, v.type)]);
        fr.scope.push({ box, t: v.type });
        whole = new P(box, 0);
      }
      const h = deref(whole) as H;
      const ut = unqual(v.type.k === 'ref' ? v.type.to : v.type);
      parts.forEach((p, i) => fr.env.set(p, new P(h, ut.k === 'class' ? ut.cls.fields[i]!.index : i)));
      return;
    }
    if (v.type.k === 'ref') {
      const x = (plan as { x: Expr }).x;
      const tm = fr.temps.length;
      const p = yield* loc(x);
      if (x.tag === 'conv' && x.how === 'tmp') fr.scope.push(...fr.temps.splice(tm));
      fr.env.set(v, p);
      return;
    }
    const box = mk('box', [undefined]);
    fr.env.set(v, new P(box, 0));
    box.s[0] = yield* make(plan, v.type);
    fr.scope.push({ box, t: v.type });
  }
  function* run(st: Stmt): Work<Flow> {
    const fr = frame();
    switch (st.tag) {
      case 'block':
        return yield* block(st);
      case 'decl':
        for (const d of st.vars) yield* declare(d);
        return undefined;
      case 'expr':
        yield* discard(st.x);
        return undefined;
      case 'empty':
      case 'local':
        return undefined;
      case 'if':
        if (truthy(yield* full(st.c))) return yield* scoped(st.a);
        if (st.b) return yield* scoped(st.b);
        return undefined;
      case 'while':
        while (truthy(yield* full(st.c))) {
          if ((W += 1) >= 4) yield* drain();
          const flow = yield* scoped(st.body);
          if (flow === 'break') break;
          if (flow === 'return') return flow;
        }
        return undefined;
      case 'do':
        do {
          if ((W += 1) >= 4) yield* drain();
          const flow = yield* scoped(st.body);
          if (flow === 'break') break;
          if (flow === 'return') return flow;
        } while (truthy(yield* full(st.c)));
        return undefined;
      case 'for': {
        const mark = fr.scope.length;
        let thrown: unknown;
        try {
          if (st.init) yield* stmt(st.init);
          while (!st.c || truthy(yield* full(st.c))) {
            if ((W += 1) >= 4) yield* drain();
            const flow = yield* scoped(st.body);
            if (flow === 'break') break;
            if (flow === 'return') return flow;
            if (st.step) {
              const tm = fr.temps.length;
              yield* discard(st.step);
              if (fr.temps.length > tm) yield* unwind(fr.temps, tm, undefined);
            }
          }
          return undefined;
        } catch (error) {
          thrown = error;
          throw error;
        } finally {
          yield* unwind(fr.scope, mark, thrown);
        }
      }
      case 'range': {
        const c = deref(yield* loc(st.x)) as H;
        const d = st.decl;
        const v = d.v!;
        for (let i = 0; ; i++) {
          if (!c.alive) return trap('O contêiner do for foi destruído durante o laço.');
          if (i >= c.s.length) break;
          if ((W += 1) >= 4) yield* drain();
          const mark = fr.scope.length;
          let thrown: unknown;
          let flow: Flow;
          try {
            const el = new P(c, i);
            if (v.type.k === 'ref') fr.env.set(v, el);
            else {
              const box = mk('box', [yield* copyV(deref(el), v.type)]);
              fr.env.set(v, new P(box, 0));
              fr.scope.push({ box, t: v.type });
            }
            if (d.binding) {
              const h = deref(fr.env.get(v)!) as H;
              const ut = unqual(v.type.k === 'ref' ? v.type.to : v.type);
              (d as VarDecl & { parts?: Var[] }).parts!.forEach((p, k) =>
                fr.env.set(p, new P(h, ut.k === 'class' ? ut.cls.fields[k]!.index : k)),
              );
            }
            flow = yield* scoped(st.body);
          } catch (error) {
            thrown = error;
            throw error;
          } finally {
            yield* unwind(fr.scope, mark, thrown);
          }
          if (flow === 'break') break;
          if (flow === 'return') return flow;
        }
        return undefined;
      }
      case 'switch': {
        const x = (yield* full(st.x)) as number;
        const cases = st.cases!;
        const hit = cases.find((c) => c.value === x) ?? cases.find((c) => c.value === null);
        if (!hit) return undefined;
        const mark = fr.scope.length;
        let thrown: unknown;
        try {
          for (const s of st.body.body.slice(hit.index)) {
            const flow = yield* stmt(s);
            if (flow === 'break') return undefined;
            if (flow) return flow;
          }
          return undefined;
        } catch (error) {
          thrown = error;
          throw error;
        } finally {
          yield* unwind(fr.scope, mark, thrown);
        }
      }
      case 'break':
        return 'break';
      case 'continue':
        return 'continue';
      case 'return': {
        const f = fr.f;
        if (st.x && f) {
          if (f.ret.k === 'ref') fr.ret = yield* loc(st.x);
          else {
            const s = strip(st.x);
            if (
              s.tag === 'name' &&
              s.r?.k === 'var' &&
              !s.r.v.global &&
              s.r.v.type.k !== 'ref' &&
              fr.env.has(s.r.v) &&
              unqual(f.ret).k !== 'void'
            ) {
              // NRVO: o objeto local vira o valor devolvido, sem cópia nem destrutor.
              const p = fr.env.get(s.r.v)!;
              const v = deref(p);
              if (v === undefined && scalarT(s.r.v.type)) return trap(`${s.r.v.name} devolvida sem valor.`);
              if (v instanceof H && p.h!.s.length === 1 && fr.scope.some((l) => l.box === p.h)) {
                p.h!.s[0] = undefined;
                fr.ret = v;
              } else fr.ret = yield* owned(st.x);
            } else fr.ret = yield* owned(st.x);
          }
        } else if (st.x) yield* discard(st.x);
        return 'return';
      }
      case 'try': {
        try {
          return yield* block(st.body);
        } catch (error) {
          if (!(error instanceof CppThrow) || cancelled) throw error;
          for (const c of st.catches) {
            if (!matches(c.type ? c.v!.type : null, error)) continue;
            const mark = fr.scope.length;
            let thrown: unknown;
            fr.caught.push(error);
            try {
              if (c.v) {
                if (c.v.type.k === 'ref') fr.env.set(c.v, new P(mk('box', [error.v]), 0));
                else {
                  const box = mk('box', [yield* copyV(error.v, c.v.type)]);
                  fr.env.set(c.v, new P(box, 0));
                  fr.scope.push({ box, t: c.v.type });
                }
              }
              return yield* block(c.body, false);
            } catch (inner) {
              thrown = inner;
              throw inner;
            } finally {
              fr.caught.pop();
              yield* unwind(fr.scope, mark, thrown);
              if (thrown !== error && !cancelled && (thrown === undefined || thrown instanceof CppThrow))
                yield* destroy(error.v, error.t);
            }
          }
          throw error;
        }
      }
      case 'case':
      case 'default':
        return undefined;
    }
  }
  function matches(t: Ty | null, err: CppThrow): boolean {
    if (!t) return true;
    const ct = unqual(t.k === 'ref' ? t.to : t);
    const et = unqual(err.t);
    if (ct.k === 'class') return et.k === 'class' && isDerived(et.cls, ct.cls);
    return typeString(ct) === typeString(et);
  }

  // ---------- programa ----------
  function* program(): Generator<Step, void, void> {
    frames.push({
      name: 'main',
      f: null,
      env: new Map(),
      self: null,
      scope: [],
      temps: [],
      pos,
      callLine: 1,
      caught: [],
      hidden: true,
    });
    try {
      for (const d of model.globals) {
        const v = d.v!;
        if (v.staticLocal) continue;
        const plan = (d as VarDecl & { plan?: Plan }).plan!;
        if (plan.k === 'bind') {
          globals.set(v, yield* loc(plan.x));
          continue;
        }
        const box = mk('box', [undefined]);
        globals.set(v, new P(box, 0));
        pos = d;
        box.s[0] = yield* make(plan, v.type);
        built.push({ box, t: v.type });
        yield* unwind(frame().temps, 0, undefined);
      }
      yield* invoke(model.main, null, []);
      // Resultado de contrato lido depois do fim: guarda os globais antes dos destrutores.
      for (const [v, p] of globals)
        try {
          finals.set(v.name, enc(deref(p), v.type, { n: 0 }, 0));
        } catch {
          // global sem representação na fronteira
        }
      yield* unwind(built, 0, undefined);
    } catch (error) {
      if (error instanceof CppThrow) {
        let text: string;
        try {
          text = yield* whatOf(error);
        } catch {
          text = typeString(error.t);
        }
        throw new HostError(`terminate: exceção não capturada (${text}).`);
      }
      throw error;
    }
    if (heapLive.size) {
      const n = heapLive.size;
      pending.push(
        ...utf8(
          `${pending.length ? '\n' : ''}[aviso] ${n} ${n === 1 ? 'alocação feita com new não foi liberada' : 'alocações feitas com new não foram liberadas'} (vazamento de memória).\n`,
        ),
      );
    }
    if (W) {
      W = 0;
      if (meter) meter.computeTicks++;
      yield { line: pos.line, column: pos.column, ticks: 1 };
    }
    if (pending.length) {
      for (const line of fromUtf8(pending).replace(/\n$/, '').split('\n')) host.print(line);
    }
    pending = [];
  }

  // ---------- inspeção ----------
  const stack = (): FrameView[] =>
    frames
      .filter((f) => !f.hidden)
      .map((f) => ({ fn: f.name, line: f.pos.line, callLine: f.callLine, args: [] }));
  function visible(f: Frame): [string, V, Ty][] {
    const out = new Map<string, [V, Ty]>();
    for (const [v, p] of globals)
      if (!v.staticLocal)
        try {
          out.set(v.name, [deref(p), v.type]);
        } catch {
          // fora de alcance
        }
    for (const [v, p] of f.env) {
      if (v.name.startsWith('#') || v.name.startsWith('[')) continue;
      try {
        out.set(v.name, [deref(p), v.type]);
      } catch {
        out.set(v.name, [undefined, v.type]);
      }
    }
    return [...out].map(([n, [v, t]]) => [n, v, t]);
  }
  function show(v: V, t: Ty, depth = 2): string {
    const u = unqual(t.k === 'ref' ? t.to : t);
    if (v === undefined) return '?';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'number') {
      if (u.k === 'float') return cppDouble(v);
      if (u.k === 'enum')
        return u.e.names[u.e.values.indexOf(v)]
          ? cppEnumerator(u.e.api ?? u.e.name, u.e.names[u.e.values.indexOf(v)]!)
          : String(v);
      if (isCharT(u) && v >= 32 && v < 127) return `${v} '${String.fromCharCode(v)}'`;
      return String(v);
    }
    if (v instanceof CS) return JSON.stringify(fromUtf8(csText(v)));
    if (v instanceof P) return v.h ? fakeAddress(v) : 'nullptr';
    if (v instanceof VB) return valueText(v.b);
    if (v instanceof Lam) return 'lambda';
    if (v instanceof Fn) return v.f.display;
    if (typeof v === 'string') return v;
    if (!v.alive) return '(destruído)';
    if (depth < 0) return '{…}';
    if (v.tag === 'str') return JSON.stringify(fromUtf8(v.s as number[]));
    if (v.tag === 'obj') {
      const parts = v
        .cls!.fields.slice(0, 8)
        .map((f) => `${f.name}=${show(v.s[f.index], f.type, depth - 1)}`);
      return `{${parts.join(', ')}${v.cls!.fields.length > 8 ? ', …' : ''}}`;
    }
    const el = elemTypes(u, v.tag);
    const items = v.s.slice(0, 10).map((x, i) => show(x, el[v.tag === 'pair' ? i : 0] ?? el[0]!, depth - 1));
    const more = v.s.length > 10 ? ', …' : '';
    if (v.tag === 'pair') return `(${items.join(', ')})`;
    if (v.tag === 'opt') return v.s.length ? items[0]! : 'nullopt';
    if (v.tag === 'map')
      return `{${(v.s.slice(0, 10) as H[]).map((p) => `${show(p.s[0], el[0]!.k === 'lib' ? (el[0] as Extract<Ty, { k: 'lib' }>).args[0]! : el[0]!, 0)}: ${show(p.s[1], el[0]!.k === 'lib' ? (el[0] as Extract<Ty, { k: 'lib' }>).args[1]! : el[0]!, 0)}`).join(', ')}${more}}`;
    return `[${items.join(', ')}${more}]`;
  }
  function release() {
    frames.length = 0;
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
        if (error instanceof Trap || error instanceof HostError)
          throw new ScriptError({
            kind: 'runtime',
            message: error.message,
            line: pos.line,
            column: pos.column,
          });
        if (error instanceof CppThrow)
          throw new ScriptError({
            kind: 'runtime',
            message: 'terminate: exceção não capturada.',
            line: pos.line,
            column: pos.column,
          });
        throw error;
      }
    },
    cancel() {
      cancelled = true;
      probe = null;
      try {
        generator.return(undefined);
      } catch {
        // cancelamento ignora destrutores
      }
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
      frames
        .filter((f) => !f.hidden)
        .map((f) => ({
          name: f.name,
          vars: visible(f)
            .slice(0, 40)
            .map(([n, v, t]) => [n, show(v, t)] as [string, string]),
        })),
    frameValues(index) {
      const f = frames.filter((x) => !x.hidden)[index];
      return (
        f &&
        visible(f)
          .slice(0, 40)
          .map(([n, v, t]) => {
            const node: ValueNode = { type: typeString(t), text: show(v, t).slice(0, 120) };
            if (v instanceof H && v.tag !== 'obj') node.size = v.s.length;
            return [n, node] as [string, ValueNode];
          })
      );
    },
    result(name) {
      if (finals.has(name)) return finals.get(name);
      for (const [v, p] of globals)
        if (v.name === name) {
          try {
            return enc(deref(p), v.type, { n: 0 }, 0);
          } catch (error) {
            if (error instanceof Trap) throw new HostError(error.message);
            throw error;
          }
        }
      return undefined;
    },
    storedPositions() {
      const found = new Set<string>();
      for (const f of frames)
        for (const [, p] of f.env) {
          try {
            const v = deref(p);
            if (
              v instanceof H &&
              v.alive &&
              (v.tag === 'vec' || v.tag === 'arr' || v.tag === 'pair') &&
              v.s.length === 2 &&
              v.s.every((x) => typeof x === 'number')
            )
              found.add(`${v.s[0]},${v.s[1]}`);
          } catch {
            // posição incompleta
          }
        }
      return found;
    },
    observe(root, budget) {
      const f = frames.filter((x) => !x.hidden).at(-1);
      if (!f) throw new HostError('Sem escopo C++ ativo.');
      const vars = new Map(visible(f).map(([n, v, t]) => [n, [v, t] as const]));
      const evaluate = (e: Expr): number | boolean => {
        if (--budget < 0) throw new HostError('Orçamento de Watch excedido.');
        switch (e.tag) {
          case 'paren':
            return evaluate(e.x);
          case 'int':
            return Number(e.raw.replace(/[uUlL]+$/, ''));
          case 'float':
            return Number(e.raw.replace(/[fF]$/, ''));
          case 'char':
            return e.value;
          case 'bool':
            return e.value;
          case 'name': {
            const n = e.path.map((p) => p.name).join('::');
            const found = vars.get(n);
            if (!found) throw new HostError(`${n} não está visível.`);
            const [v] = found;
            if (typeof v === 'number' || typeof v === 'boolean') return v;
            if (v === undefined) throw new HostError(`${n} ainda não tem valor.`);
            throw new HostError(`${n} não é um valor escalar.`);
          }
          case 'unary': {
            const x = evaluate(e.x);
            if (e.op === '!') return !x;
            if (e.op === '-') return -Number(x);
            break;
          }
          case 'logical': {
            const a = !!evaluate(e.l);
            return e.op === '&&' ? a && !!evaluate(e.r2) : a || !!evaluate(e.r2);
          }
          case 'binary': {
            const a = Number(evaluate(e.l)),
              b = Number(evaluate(e.r2));
            const intLike = Number.isInteger(a) && Number.isInteger(b);
            try {
              if (e.op === '/' && intLike) {
                if (b === 0) throw new HostError('Divisão por zero.');
                return Math.trunc(a / b);
              }
              return arith(e.op, a, b, intLike ? { k: 'int', n: 'long' } : { k: 'float', n: 'double' });
            } catch (error) {
              if (error instanceof Trap) throw new HostError(error.message);
              throw error;
            }
          }
        }
        throw new HostError('Watch C++ aceita apenas variáveis, literais e operadores sem efeitos.');
      };
      return evaluate(root);
    },
  };
}

/** Texto curto de um valor observado (Watch). */
export function inspectCpp(v: number | boolean): ValueNode {
  if (typeof v === 'boolean') return { type: 'bool', text: v ? 'true' : 'false' };
  return Number.isInteger(v)
    ? { type: Math.abs(v) <= 2 ** 31 ? 'int' : 'long', text: String(v) }
    : { type: 'double', text: cppDouble(v) };
}
