/** Tipos do C++17 do jogo (modelo LP64; inteiros de 64 bits exatos até 2^53). */
import type { Block, ClassDecl, Expr, FuncDecl, Init, Pos } from './ast';

export type IntName =
  'char' | 'schar' | 'uchar' | 'short' | 'ushort' | 'int' | 'uint' | 'long' | 'ulong' | 'llong' | 'ullong';
export type LibName =
  | 'string'
  | 'vector'
  | 'map'
  | 'set'
  | 'optional'
  | 'pair'
  | 'array'
  | 'ostream'
  | 'Value'
  | 'iter'
  | 'nullopt'
  | 'endl';

export type Ty = (
  | { k: 'void' }
  | { k: 'bool' }
  | { k: 'int'; n: IntName }
  | { k: 'float'; n: 'float' | 'double' }
  | { k: 'nullptr' }
  | { k: 'ptr'; to: Ty }
  | { k: 'ref'; to: Ty }
  | { k: 'arr'; of: Ty; len: number }
  | { k: 'class'; cls: ClassInfo }
  | { k: 'enum'; e: EnumInfo }
  | { k: 'fn'; ret: Ty; params: Ty[] }
  | { k: 'lambda'; l: LambdaInfo }
  | { k: 'lib'; name: LibName; args: Ty[]; n?: number }
  /** Lista entre chaves ainda sem tipo de destino. */
  | { k: 'braced' }
) & { c?: true };

export interface Var {
  name: string;
  type: Ty;
  id: number;
  global: boolean;
  pos: Pos;
  /** static local: inicializado uma vez. */
  staticLocal?: boolean;
}
export interface FieldInfo {
  name: string;
  type: Ty;
  index: number;
  access: 'public' | 'private' | 'protected';
  owner: ClassInfo;
  init: Init | null;
  pos: Pos;
  plan?: Plan;
}
export interface EnumInfo {
  name: string;
  scoped: boolean;
  names: string[];
  values: number[];
  /** Catálogo da API (namespace). */
  api?: string;
}
export interface CompiledInit {
  base?: { f: FuncInfo | null; args: Expr[] };
  field?: { f: FieldInfo; plan: Plan };
}
export interface FuncInfo {
  id: number;
  name: string;
  display: string;
  owner: ClassInfo | null;
  kind: 'fn' | 'method' | 'ctor' | 'dtor';
  params: Var[];
  ret: Ty;
  body: Block | null;
  decl: FuncDecl | null;
  isConst: boolean;
  isStatic: boolean;
  virtual: boolean;
  pure: boolean;
  explicit: boolean;
  access: 'public' | 'private' | 'protected';
  defaults: (Expr | null)[];
  inits: CompiledInit[];
  isDefault: boolean;
  isDelete: boolean;
  /** Chave de assinatura para sobrescrita (nome + parâmetros). */
  sig: string;
  lambda?: LambdaInfo;
  /** Prelúdio (std::exception...): não conta chamadas do jogador. */
  prelude?: boolean;
  used?: Pos;
}
export interface ClassInfo {
  id: number;
  name: string;
  kind: 'class' | 'struct';
  base: ClassInfo | null;
  fields: FieldInfo[];
  statics: Map<string, Var>;
  methods: Map<string, FuncInfo[]>;
  ctors: FuncInfo[];
  dtor: FuncInfo | null;
  /** Sobrescritor final por assinatura. */
  vtable: Map<string, FuncInfo>;
  polymorphic: boolean;
  abstract: boolean;
  final: boolean;
  complete: boolean;
  /** Destruição não trivial (destrutor do jogador em si, nos membros ou na base). */
  needsDtor: boolean;
  aggregate: boolean;
  copyCtor: FuncInfo | null;
  copyAssign: FuncInfo | null;
  noCopy: boolean;
  decl: ClassDecl | null;
  types: Map<string, Ty>;
  prelude?: boolean;
  tmpl?: { decl: ClassDecl; args: Ty[] };
}
export interface LambdaInfo {
  id: number;
  call: FuncInfo;
  captures: { v: Var; byRef: boolean; inner: Var }[];
  self: boolean;
}

export type Res =
  | { k: 'var'; v: Var }
  | { k: 'field'; f: FieldInfo }
  | { k: 'fn'; f: FuncInfo }
  | { k: 'const'; value: number }
  | { k: 'call'; f: FuncInfo; virt: boolean; self: 'none' | 'this' | 'obj' | 'ptr' }
  | { k: 'host'; name: string; params: Ty[]; java: string[]; result: string; opt: boolean }
  | { k: 'lib'; name: string }
  | { k: 'callv' }
  | { k: 'ctor'; f: FuncInfo | null; cls: ClassInfo }
  | { k: 'op'; f: FuncInfo; member: boolean; virt: boolean }
  | { k: 'libop'; name: string }
  | { k: 'plan'; plan: Plan };

/** Como um objeto novo é inicializado. */
export type Plan =
  | { k: 'none' }
  | { k: 'zero' }
  | { k: 'expr'; x: Expr }
  | { k: 'ctor'; f: FuncInfo | null; cls: ClassInfo; args: Expr[]; brace?: true }
  | { k: 'bind'; x: Expr }
  | { k: 'lib'; name: string; args: Expr[] }
  | { k: 'items'; items: Plan[]; each?: true };

export const T = {
  void: { k: 'void' } as Ty,
  bool: { k: 'bool' } as Ty,
  char: { k: 'int', n: 'char' } as Ty,
  uchar: { k: 'int', n: 'uchar' } as Ty,
  short: { k: 'int', n: 'short' } as Ty,
  int: { k: 'int', n: 'int' } as Ty,
  uint: { k: 'int', n: 'uint' } as Ty,
  long: { k: 'int', n: 'long' } as Ty,
  ulong: { k: 'int', n: 'ulong' } as Ty,
  llong: { k: 'int', n: 'llong' } as Ty,
  float: { k: 'float', n: 'float' } as Ty,
  double: { k: 'float', n: 'double' } as Ty,
  nullptr: { k: 'nullptr' } as Ty,
  braced: { k: 'braced' } as Ty,
};
export const lib = (name: LibName, args: Ty[] = [], n?: number): Ty =>
  n === undefined ? { k: 'lib', name, args } : { k: 'lib', name, args, n };
T.void = Object.freeze(T.void);
export const STRING = lib('string');
export const VALUE = lib('Value');
export const OSTREAM = lib('ostream');
export const ptr = (to: Ty): Ty => ({ k: 'ptr', to });
export const ref = (to: Ty): Ty => (to.k === 'ref' ? to : { k: 'ref', to });
export const cstr = (): Ty => ptr({ ...T.char, c: true });
export const withConst = (t: Ty): Ty => (t.c ? t : ({ ...t, c: true } as Ty));
export const unqual = (t: Ty): Ty => {
  if (!t.c) return t;
  const { c: _c, ...rest } = t;
  void _c;
  return rest as Ty;
};
export const deref = (t: Ty): Ty => (t.k === 'ref' ? t.to : t);

const INTS: Record<IntName, { bits: number; signed: boolean; rank: number; text: string }> = {
  char: { bits: 8, signed: true, rank: 1, text: 'char' },
  schar: { bits: 8, signed: true, rank: 1, text: 'signed char' },
  uchar: { bits: 8, signed: false, rank: 1, text: 'unsigned char' },
  short: { bits: 16, signed: true, rank: 2, text: 'short' },
  ushort: { bits: 16, signed: false, rank: 2, text: 'unsigned short' },
  int: { bits: 32, signed: true, rank: 3, text: 'int' },
  uint: { bits: 32, signed: false, rank: 3, text: 'unsigned int' },
  long: { bits: 64, signed: true, rank: 4, text: 'long' },
  ulong: { bits: 64, signed: false, rank: 4, text: 'unsigned long' },
  llong: { bits: 64, signed: true, rank: 5, text: 'long long' },
  ullong: { bits: 64, signed: false, rank: 5, text: 'unsigned long long' },
};
export const intInfo = (n: IntName) => INTS[n];
export const isInt = (t: Ty) => t.k === 'int' || t.k === 'bool' || (t.k === 'enum' && !t.e.scoped);
export const isIntegral = (t: Ty) => t.k === 'int' || t.k === 'bool';
export const isArith = (t: Ty) =>
  t.k === 'int' || t.k === 'float' || t.k === 'bool' || (t.k === 'enum' && !t.e.scoped);
export const isScalar = (t: Ty) => isArith(t) || t.k === 'ptr' || t.k === 'enum' || t.k === 'nullptr';
export const isClass = (t: Ty): t is Extract<Ty, { k: 'class' }> => t.k === 'class';
type LibTy = Extract<Ty, { k: 'lib' }>;
export function isLib(t: Ty): t is LibTy;
export function isLib<N extends LibName>(t: Ty, name: N): t is LibTy & { name: N };
export function isLib(t: Ty, name?: LibName): boolean {
  return t.k === 'lib' && (!name || t.name === name);
}
export const isCstr = (t: Ty) => t.k === 'ptr' && t.to.k === 'int' && t.to.n === 'char';
export const isStringLike = (t: Ty) => isLib(t, 'string') || isCstr(t);

/** Limites exatos: 64 bits do C++ limitados ao intervalo exato de double (documentado em cpp-subset.md). */
export function range(n: IntName): [number, number] {
  const i = INTS[n];
  if (i.bits === 64)
    return i.signed ? [-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER] : [0, Number.MAX_SAFE_INTEGER];
  return i.signed ? [-(2 ** (i.bits - 1)), 2 ** (i.bits - 1) - 1] : [0, 2 ** i.bits - 1];
}

/** Promoções inteiras. */
export function promote(t: Ty): Ty {
  if (t.k === 'bool') return T.int;
  if (t.k === 'enum') return T.int;
  if (t.k !== 'int') return unqual(t);
  return INTS[t.n].rank < 3 ? T.int : unqual(t);
}
/** Conversões aritméticas usuais. */
export function usual(a: Ty, b: Ty): Ty {
  if (a.k === 'float' || b.k === 'float') {
    const f = (t: Ty) => t.k !== 'float' || t.n === 'float';
    return a.k === 'float' && a.n === 'double'
      ? T.double
      : b.k === 'float' && b.n === 'double'
        ? T.double
        : f(a) && f(b)
          ? T.float
          : T.double;
  }
  const x = promote(a) as Extract<Ty, { k: 'int' }>,
    y = promote(b) as Extract<Ty, { k: 'int' }>;
  if (x.n === y.n) return x;
  const ix = INTS[x.n],
    iy = INTS[y.n];
  if (ix.signed === iy.signed) return ix.rank >= iy.rank ? x : y;
  const [s, u] = ix.signed ? [x, y] : [y, x];
  if (INTS[u.n].rank >= INTS[s.n].rank) return u;
  if (INTS[s.n].bits > INTS[u.n].bits) return s;
  return { k: 'int', n: (s.n === 'int' ? 'uint' : s.n === 'long' ? 'ulong' : 'ullong') as IntName };
}

export function same(a: Ty, b: Ty, quals = false): boolean {
  if (a === b) return true;
  if (quals && !!a.c !== !!b.c) return false;
  if (a.k !== b.k) return false;
  switch (a.k) {
    case 'int':
      return a.n === (b as typeof a).n;
    case 'float':
      return a.n === (b as typeof a).n;
    case 'ptr':
    case 'ref':
      return same(a.to, (b as typeof a).to, true);
    case 'arr':
      return a.len === (b as typeof a).len && same(a.of, (b as typeof a).of, true);
    case 'class':
      return a.cls === (b as typeof a).cls;
    case 'enum':
      return a.e === (b as typeof a).e;
    case 'lambda':
      return a.l === (b as typeof a).l;
    case 'fn': {
      const o = b as typeof a;
      return (
        same(a.ret, o.ret) &&
        a.params.length === o.params.length &&
        a.params.every((p, i) => same(p, o.params[i]!))
      );
    }
    case 'lib': {
      const o = b as typeof a;
      return (
        a.name === o.name &&
        a.n === o.n &&
        a.args.length === o.args.length &&
        a.args.every((p, i) => same(p, o.args[i]!))
      );
    }
    default:
      return true;
  }
}

export function typeString(t: Ty): string {
  const c = t.c ? 'const ' : '';
  switch (t.k) {
    case 'void':
    case 'bool':
      return c + t.k;
    case 'int':
      return c + INTS[t.n].text;
    case 'float':
      return c + t.n;
    case 'nullptr':
      return 'std::nullptr_t';
    case 'ptr':
      return `${typeString(t.to)}*${t.c ? ' const' : ''}`;
    case 'ref':
      return `${typeString(t.to)}&`;
    case 'arr':
      return `${typeString(t.of)}[${t.len}]`;
    case 'class':
      return c + t.cls.name;
    case 'enum':
      return c + t.e.name;
    case 'fn':
      return `${typeString(t.ret)}(${t.params.map(typeString).join(', ')})`;
    case 'lambda':
      return 'lambda';
    case 'braced':
      return '{...}';
    case 'lib':
      if (t.name === 'Value' || t.name === 'ostream')
        return c + (t.name === 'Value' ? 'Value' : 'std::ostream');
      if (t.name === 'nullopt') return 'std::nullopt_t';
      if (t.name === 'endl') return 'std::endl';
      if (t.name === 'iter') return `${typeString(t.args[0]!)}::iterator`;
      if (t.name === 'array') return `${c}std::array<${typeString(t.args[0]!)}, ${t.n}>`;
      return `${c}std::${t.name}${t.name === 'string' ? '' : `<${t.args.map(typeString).join(', ')}>`}`;
  }
}

let ids = 0;
export const nextId = () => ++ids;
export function newClass(name: string, kind: 'class' | 'struct', decl: ClassDecl | null): ClassInfo {
  return {
    id: nextId(),
    name,
    kind,
    base: null,
    fields: [],
    statics: new Map(),
    methods: new Map(),
    ctors: [],
    dtor: null,
    vtable: new Map(),
    polymorphic: false,
    abstract: false,
    final: false,
    complete: false,
    needsDtor: false,
    aggregate: true,
    copyCtor: null,
    copyAssign: null,
    noCopy: false,
    decl,
    types: new Map(),
  };
}
export const isDerived = (d: ClassInfo, b: ClassInfo): boolean => {
  for (let c: ClassInfo | null = d; c; c = c.base) if (c === b) return true;
  return false;
};
/** Tipo cujo valor precisa de destruição (destrutor do jogador em algum subobjeto). */
export function needsDtor(t: Ty): boolean {
  switch (t.k) {
    case 'class':
      return t.cls.needsDtor;
    case 'arr':
      return needsDtor(t.of);
    case 'lib':
      return t.args.some(needsDtor);
    default:
      return false;
  }
}
