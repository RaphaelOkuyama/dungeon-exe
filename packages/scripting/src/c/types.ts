/** Tipos C11 no modelo LP64 (char com sinal, long de 64 bits, ponteiros de 8 bytes). */

export type IntName =
  | 'bool'
  | 'char'
  | 'schar'
  | 'uchar'
  | 'short'
  | 'ushort'
  | 'int'
  | 'uint'
  | 'long'
  | 'ulong'
  | 'llong'
  | 'ullong';

export interface RecordDef {
  id: number;
  tag: string | null;
  union: boolean;
  fields: Field[] | null;
  size: number;
  align: number;
}
export interface Field {
  name: string;
  type: CType;
  offset: number;
}
export interface EnumDef {
  tag: string | null;
  /** Catálogo da API (namespace) quando o enum vem de dungeon.h. */
  api?: string;
  members: string[];
}

export type CType = (
  | { k: 'void' }
  | { k: 'int'; name: IntName }
  | { k: 'float'; size: 4 | 8 }
  | { k: 'ptr'; to: CType }
  | { k: 'array'; of: CType; len: number | null }
  | { k: 'record'; def: RecordDef }
  | { k: 'enum'; def: EnumDef }
  | { k: 'func'; ret: CType; params: CType[]; variadic: boolean; proto: boolean }
) & { const?: true };

export type IntType = Extract<CType, { k: 'int' }>;

const INTS: Record<IntName, { size: number; signed: boolean; rank: number; text: string }> = {
  bool: { size: 1, signed: false, rank: 0, text: '_Bool' },
  char: { size: 1, signed: true, rank: 1, text: 'char' },
  schar: { size: 1, signed: true, rank: 1, text: 'signed char' },
  uchar: { size: 1, signed: false, rank: 1, text: 'unsigned char' },
  short: { size: 2, signed: true, rank: 2, text: 'short' },
  ushort: { size: 2, signed: false, rank: 2, text: 'unsigned short' },
  int: { size: 4, signed: true, rank: 3, text: 'int' },
  uint: { size: 4, signed: false, rank: 3, text: 'unsigned int' },
  long: { size: 8, signed: true, rank: 4, text: 'long' },
  ulong: { size: 8, signed: false, rank: 4, text: 'unsigned long' },
  llong: { size: 8, signed: true, rank: 5, text: 'long long' },
  ullong: { size: 8, signed: false, rank: 5, text: 'unsigned long long' },
};
const intType = (name: IntName): IntType => Object.freeze({ k: 'int', name }) as IntType;
export const T = {
  void: Object.freeze({ k: 'void' }) as CType,
  bool: intType('bool'),
  char: intType('char'),
  schar: intType('schar'),
  uchar: intType('uchar'),
  short: intType('short'),
  ushort: intType('ushort'),
  int: intType('int'),
  uint: intType('uint'),
  long: intType('long'),
  ulong: intType('ulong'),
  llong: intType('llong'),
  ullong: intType('ullong'),
  float: Object.freeze({ k: 'float', size: 4 }) as CType,
  double: Object.freeze({ k: 'float', size: 8 }) as CType,
};
export const UNSIGNED_OF: Partial<Record<IntName, IntName>> = {
  char: 'uchar',
  schar: 'uchar',
  short: 'ushort',
  int: 'uint',
  long: 'ulong',
  llong: 'ullong',
};

export const ptr = (to: CType): CType => ({ k: 'ptr', to });
export const arr = (of: CType, len: number | null): CType => ({ k: 'array', of, len });
export const withConst = (t: CType): CType => (t.const ? t : ({ ...t, const: true } as CType));
export const unqual = (t: CType): CType => {
  if (!t.const) return t;
  const { const: _c, ...rest } = t;
  void _c;
  return rest as CType;
};

export const intInfo = (t: IntType) => INTS[t.name];
export const isInt = (t: CType): boolean => t.k === 'int' || t.k === 'enum';
export const isFloat = (t: CType): boolean => t.k === 'float';
export const isArith = (t: CType): boolean => isInt(t) || isFloat(t);
export const isScalar = (t: CType): boolean => isArith(t) || t.k === 'ptr';
export const isPtr = (t: CType): boolean => t.k === 'ptr';
export const isVoidPtr = (t: CType): boolean => t.k === 'ptr' && t.to.k === 'void';
export const isRecord = (t: CType): t is Extract<CType, { k: 'record' }> => t.k === 'record';
export const isComplete = (t: CType): boolean =>
  t.k === 'void' || t.k === 'func'
    ? false
    : t.k === 'array'
      ? t.len !== null && isComplete(t.of)
      : t.k === 'record'
        ? t.def.fields !== null
        : true;

/** Tipo inteiro "efetivo" (enum se comporta como int). */
export const asInt = (t: CType): IntType => (t.k === 'enum' ? T.int : (t as IntType));
export const bits = (t: CType): number => intInfo(asInt(t)).size * 8;
export const signed = (t: CType): boolean => intInfo(asInt(t)).signed;

export function sizeOf(t: CType): number {
  switch (t.k) {
    case 'int':
      return INTS[t.name].size;
    case 'enum':
      return 4;
    case 'float':
      return t.size;
    case 'ptr':
      return 8;
    case 'array':
      return (t.len ?? 0) * sizeOf(t.of);
    case 'record':
      return t.def.size;
    default:
      return 1;
  }
}
export function alignOf(t: CType): number {
  if (t.k === 'array') return alignOf(t.of);
  if (t.k === 'record') return t.def.align;
  return Math.max(1, sizeOf(t));
}

/** Leiaute do gcc x86-64: alinhamento natural e preenchimento final. */
export function layout(def: RecordDef, fields: { name: string; type: CType }[]): void {
  let offset = 0,
    align = 1,
    size = 0;
  def.fields = fields.map((f) => {
    const a = alignOf(f.type);
    align = Math.max(align, a);
    const at = def.union ? 0 : Math.ceil(offset / a) * a;
    offset = at + sizeOf(f.type);
    size = Math.max(size, offset);
    return { name: f.name, type: f.type, offset: at };
  });
  def.align = align;
  def.size = Math.ceil(size / align) * align;
}

export const MIN = (t: CType): bigint => (signed(t) ? -(1n << BigInt(bits(t) - 1)) : 0n);
export const MAX = (t: CType): bigint =>
  asInt(t).name === 'bool' ? 1n : signed(t) ? (1n << BigInt(bits(t) - 1)) - 1n : (1n << BigInt(bits(t))) - 1n;

/** Conversão inteira de C: sem sinal é módulo 2^N; com sinal, truncamento em complemento de dois. */
export function wrap(t: CType, v: bigint): bigint {
  const it = asInt(t);
  if (it.name === 'bool') return v === 0n ? 0n : 1n;
  const n = INTS[it.name].size * 8;
  return INTS[it.name].signed ? BigInt.asIntN(n, v) : BigInt.asUintN(n, v);
}
export const fits = (t: CType, v: bigint) => v >= MIN(t) && v <= MAX(t);

/** Promoções inteiras (C11 6.3.1.1). */
export function promote(t: CType): CType {
  if (t.k === 'enum') return T.int;
  if (t.k !== 'int') return unqual(t);
  return INTS[t.name].rank < 3 ? T.int : unqual(t);
}

/** Conversões aritméticas usuais (C11 6.3.1.8). */
export function usual(a: CType, b: CType): CType {
  if (a.k === 'float' || b.k === 'float') {
    const sa = a.k === 'float' ? a.size : 0,
      sb = b.k === 'float' ? b.size : 0;
    return Math.max(sa, sb) === 8 ? T.double : T.float;
  }
  const x = promote(a) as IntType,
    y = promote(b) as IntType;
  if (x.name === y.name) return x;
  const ix = INTS[x.name],
    iy = INTS[y.name];
  if (ix.signed === iy.signed) return ix.rank >= iy.rank ? x : y;
  const [s, u] = ix.signed ? [x, y] : [y, x];
  const is = INTS[s.name],
    iu = INTS[u.name];
  if (iu.rank >= is.rank) return u;
  if (is.size > iu.size) return s;
  return intType(UNSIGNED_OF[s.name]!);
}

/** Igualdade de tipos ignorando qualificadores no topo (compatibilidade). */
export function same(a: CType, b: CType, quals = false): boolean {
  if (a === b) return true;
  if (quals && !!a.const !== !!b.const) return false;
  if (a.k !== b.k) return false;
  switch (a.k) {
    case 'int':
      return a.name === (b as IntType).name;
    case 'float':
      return a.size === (b as { size: number }).size;
    case 'void':
      return true;
    case 'ptr':
      return same(a.to, (b as { to: CType }).to, true);
    case 'array': {
      const o = b as { of: CType; len: number | null };
      return same(a.of, o.of, true) && (a.len === null || o.len === null || a.len === o.len);
    }
    case 'record':
      return a.def === (b as { def: RecordDef }).def;
    case 'enum':
      return a.def === (b as { def: EnumDef }).def;
    case 'func': {
      const o = b as Extract<CType, { k: 'func' }>;
      if (!same(a.ret, o.ret)) return false;
      if (!a.proto || !o.proto) return true;
      return (
        a.variadic === o.variadic &&
        a.params.length === o.params.length &&
        a.params.every((p, i) => same(p, o.params[i]!))
      );
    }
  }
}

export function typeString(t: CType, inner = ''): string {
  const c = t.const ? 'const ' : '';
  switch (t.k) {
    case 'void':
      return `${c}void${inner && ' ' + inner}`;
    case 'int':
      return `${c}${INTS[t.name].text}${inner && ' ' + inner}`;
    case 'float':
      return `${c}${t.size === 4 ? 'float' : 'double'}${inner && ' ' + inner}`;
    case 'record': {
      const name = t.def.tag
        ? `${t.def.union ? 'union' : 'struct'} ${t.def.tag}`
        : (TYPEDEF_NAMES.get(t.def) ?? (t.def.union ? 'union <anônima>' : 'struct <anônima>'));
      return `${c}${name}${inner && ' ' + inner}`;
    }
    case 'enum': {
      const name = t.def.api ?? (t.def.tag ? `enum ${t.def.tag}` : 'enum <anônimo>');
      return `${c}${name}${inner && ' ' + inner}`;
    }
    case 'ptr': {
      const star = '*' + (t.const ? 'const' + (inner ? ' ' : '') : '') + inner;
      const wrapped = t.to.k === 'array' || t.to.k === 'func' ? `(${star})` : star;
      return typeString(t.to, wrapped);
    }
    case 'array':
      return typeString(t.of, `${inner}[${t.len ?? ''}]`);
    case 'func':
      return typeString(
        t.ret,
        `${inner}(${t.params.length ? t.params.map((p) => typeString(p)).join(', ') : t.proto ? 'void' : ''}${t.variadic ? ', ...' : ''})`,
      );
  }
}
/** Nomes de typedef usados nas mensagens (IntArray em vez de struct <anônima>). */
export const TYPEDEF_NAMES = new WeakMap<RecordDef, string>();

let recordIds = 0;
export const newRecord = (tag: string | null, union: boolean): RecordDef => ({
  id: ++recordIds,
  tag,
  union,
  fields: null,
  size: 0,
  align: 1,
});
