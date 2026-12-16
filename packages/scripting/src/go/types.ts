/** Modelo de tipos Go do runtime. Tipos são internados: identidade de objeto = identidade de tipo. */
export type Basic =
  | 'bool'
  | 'int'
  | 'int8'
  | 'int16'
  | 'int32'
  | 'int64'
  | 'uint'
  | 'uint8'
  | 'uint16'
  | 'uint32'
  | 'uint64'
  | 'float32'
  | 'float64'
  | 'string'
  | 'untyped int'
  | 'untyped float'
  | 'untyped rune'
  | 'untyped string'
  | 'untyped bool'
  | 'untyped nil';

export interface MethodInfo {
  name: string;
  /** Receptor ponteiro (`func (p *T)`). */
  pointer: boolean;
  sig: FuncType;
  /** Declaração do jogador ou implementação nativa. */
  decl?: unknown;
  native?: string;
}

export type Type =
  | { k: 'basic'; name: Basic }
  | NamedType
  | { k: 'ptr'; elem: Type }
  | { k: 'slice'; elem: Type }
  | { k: 'array'; len: number; elem: Type }
  | { k: 'map'; key: Type; value: Type }
  | { k: 'chan'; dir: 'both' | 'send' | 'recv'; elem: Type }
  | FuncType
  | StructType
  | InterfaceType
  | { k: 'tuple'; types: Type[] };
export interface NamedType {
  k: 'named';
  name: string;
  id: number;
  under: Type;
  methods: Map<string, MethodInfo>;
  /** Enumeração da API (`Direction`): valores são índices no catálogo. */
  enumOf?: readonly string[];
  /** Namespace da API para a fronteira. */
  namespace?: string;
}
export interface FuncType {
  k: 'func';
  params: Type[];
  results: Type[];
  variadic: boolean;
}
export interface StructType {
  k: 'struct';
  fields: { name: string; type: Type; embedded: boolean }[];
}
export interface InterfaceType {
  k: 'interface';
  methods: Map<string, FuncType>;
}
export type TupleType = Extract<Type, { k: 'tuple' }>;

const interned = new Map<string, Type>();
let namedIds = 0;
const keyOf = (t: Type): string => {
  switch (t.k) {
    case 'basic':
      return t.name;
    case 'named':
      return `#${t.id}`;
    case 'ptr':
      return `*${keyOf(t.elem)}`;
    case 'slice':
      return `[]${keyOf(t.elem)}`;
    case 'array':
      return `[${t.len}]${keyOf(t.elem)}`;
    case 'map':
      return `map[${keyOf(t.key)}]${keyOf(t.value)}`;
    case 'chan':
      return `chan${t.dir}(${keyOf(t.elem)})`;
    case 'func':
      return `func(${t.params.map(keyOf).join(',')}${t.variadic ? '...' : ''})(${t.results.map(keyOf).join(',')})`;
    case 'struct':
      return `struct{${t.fields.map((f) => `${f.embedded ? '!' : ''}${f.name} ${keyOf(f.type)}`).join(';')}}`;
    case 'interface':
      return `interface{${[...t.methods]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([n, s]) => n + keyOf(s))
        .join(';')}}`;
    case 'tuple':
      return `(${t.types.map(keyOf).join(',')})`;
  }
};
export function intern<T extends Type>(t: T): T {
  if (t.k === 'named') return t;
  const key = keyOf(t);
  const prior = interned.get(key);
  if (prior) return prior as T;
  interned.set(key, t);
  return t;
}
export const basic = (name: Basic) => intern({ k: 'basic', name });
export const ptr = (elem: Type) => intern({ k: 'ptr', elem });
export const slice = (elem: Type) => intern({ k: 'slice', elem });
export const array = (len: number, elem: Type) => intern({ k: 'array', len, elem });
export const mapOf = (key: Type, value: Type) => intern({ k: 'map', key, value });
export const chan = (dir: 'both' | 'send' | 'recv', elem: Type) => intern({ k: 'chan', dir, elem });
export const func = (params: Type[], results: Type[], variadic = false) =>
  intern<FuncType>({ k: 'func', params, results, variadic });
export const struct = (fields: StructType['fields']) => intern<StructType>({ k: 'struct', fields });
export const iface = (methods: Map<string, FuncType>) => intern<InterfaceType>({ k: 'interface', methods });
export const tuple = (types: Type[]) => intern<TupleType>({ k: 'tuple', types });
export function named(name: string, under: Type | null): NamedType {
  return { k: 'named', name, id: ++namedIds, under: under as Type, methods: new Map() };
}

export const T = {
  bool: basic('bool'),
  int: basic('int'),
  int8: basic('int8'),
  int16: basic('int16'),
  int32: basic('int32'),
  int64: basic('int64'),
  uint: basic('uint'),
  uint8: basic('uint8'),
  uint16: basic('uint16'),
  uint32: basic('uint32'),
  uint64: basic('uint64'),
  float32: basic('float32'),
  float64: basic('float64'),
  string: basic('string'),
  uInt: basic('untyped int'),
  uFloat: basic('untyped float'),
  uRune: basic('untyped rune'),
  uString: basic('untyped string'),
  uBool: basic('untyped bool'),
  nil: basic('untyped nil'),
  any: iface(new Map()),
};
/** `error` é uma interface nomeada predeclarada. */
export const ERROR: NamedType = named('error', iface(new Map([['Error', func([], [T.string])]])));

export const INT_BITS: Readonly<Partial<Record<Basic, [number, boolean]>>> = {
  int: [64, true],
  int8: [8, true],
  int16: [16, true],
  int32: [32, true],
  int64: [64, true],
  uint: [64, false],
  uint8: [8, false],
  uint16: [16, false],
  uint32: [32, false],
  uint64: [64, false],
};

export const under = (t: Type): Type => (t.k === 'named' ? t.under : t);
export const basicName = (t: Type): Basic | undefined => {
  const u = under(t);
  return u.k === 'basic' ? u.name : undefined;
};
export const isUntyped = (t: Type) => t.k === 'basic' && t.name.startsWith('untyped');
export const isInteger = (t: Type) => {
  const n = basicName(t);
  return !!n && (n in INT_BITS || n === 'untyped int' || n === 'untyped rune');
};
export const isFloat = (t: Type) => {
  const n = basicName(t);
  return n === 'float32' || n === 'float64' || n === 'untyped float';
};
export const isNumeric = (t: Type) => isInteger(t) || isFloat(t);
export const isString = (t: Type) => {
  const n = basicName(t);
  return n === 'string' || n === 'untyped string';
};
export const isBool = (t: Type) => {
  const n = basicName(t);
  return n === 'bool' || n === 'untyped bool';
};
export const isInterface = (t: Type): boolean => under(t).k === 'interface';
export const ifaceMethods = (t: Type) => (under(t) as InterfaceType).methods;

/** Tipo padrão de uma constante sem tipo. */
export function defaultType(t: Type): Type {
  if (t.k !== 'basic') return t;
  switch (t.name) {
    case 'untyped int':
      return T.int;
    case 'untyped float':
      return T.float64;
    case 'untyped rune':
      return T.int32;
    case 'untyped string':
      return T.string;
    case 'untyped bool':
      return T.bool;
  }
  return t;
}

export function typeString(t: Type): string {
  switch (t.k) {
    case 'basic':
      return t.name === 'uint8' ? 'uint8' : t.name === 'untyped nil' ? 'nil' : t.name;
    case 'named':
      return t.name === 'error' || t.enumOf ? t.name : `main.${t.name}`;
    case 'ptr':
      return `*${typeString(t.elem)}`;
    case 'slice':
      return `[]${typeString(t.elem)}`;
    case 'array':
      return `[${t.len}]${typeString(t.elem)}`;
    case 'map':
      return `map[${typeString(t.key)}]${typeString(t.value)}`;
    case 'chan':
      return (t.dir === 'recv' ? '<-chan ' : t.dir === 'send' ? 'chan<- ' : 'chan ') + typeString(t.elem);
    case 'func': {
      const params = t.params.map((p, i) =>
        t.variadic && i === t.params.length - 1
          ? '...' + typeString((p as { elem: Type }).elem)
          : typeString(p),
      );
      const res = t.results.map(typeString);
      return `func(${params.join(', ')})${res.length === 0 ? '' : res.length === 1 ? ' ' + res[0] : ` (${res.join(', ')})`}`;
    }
    case 'struct':
      return `struct { ${t.fields.map((f) => (f.embedded ? typeString(f.type) : `${f.name} ${typeString(f.type)}`)).join('; ')} }`;
    case 'interface':
      return t.methods.size
        ? `interface { ${[...t.methods].map(([n, s]) => n + typeString(s).slice(4)).join('; ')} }`
        : 'interface {}';
    case 'tuple':
      return `(${t.types.map(typeString).join(', ')})`;
  }
}

/** Nome do tipo nas mensagens para o jogador (sem prefixo `main.`). */
export const display = (t: Type) => typeString(t).replace(/main\./g, '');

/** Tipos comparáveis com == (chave de map, switch). */
export function comparable(t: Type): boolean {
  const u = under(t);
  switch (u.k) {
    case 'slice':
    case 'map':
    case 'func':
      return false;
    case 'array':
      return comparable(u.elem);
    case 'struct':
      return u.fields.every((f) => comparable(f.type));
  }
  return true;
}

/** Envolve um inteiro no tamanho do tipo (overflow de complemento de dois). */
export function wrapInt(value: bigint, t: Type): bigint {
  const n = basicName(t);
  const bits = n && INT_BITS[n];
  if (!bits) return value;
  return bits[1] ? BigInt.asIntN(bits[0], value) : BigInt.asUintN(bits[0], value);
}
export function fitsInt(value: bigint, t: Type): boolean {
  return wrapInt(value, t) === value;
}
export function float32(value: number) {
  return Math.fround(value);
}
