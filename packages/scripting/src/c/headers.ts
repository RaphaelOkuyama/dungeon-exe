/** Biblioteca padrão do perfil e dungeon.h (API do jogo traduzida da tabela compartilhada). */
import type { JavaHostSignature } from '../runtime';
import type { Header } from './lexer';
import {
  layout,
  newRecord,
  ptr,
  T,
  TYPEDEF_NAMES,
  withConst,
  type CType,
  type EnumDef,
  type RecordDef,
} from './types';

export interface LibSig {
  header: Header | 'dungeon.h';
  ret: CType;
  params: CType[];
  variadic?: true;
}
const cchar = ptr(withConst(T.char));
const cvoid = ptr(withConst(T.void));
const vptr = ptr(T.void);
const size = T.ulong;
const comparator = ptr({ k: 'func', ret: T.int, params: [cvoid, cvoid], variadic: false, proto: true });

/** Funções da biblioteca padrão implementadas pela VM. */
export const LIBRARY: Record<string, LibSig> = {
  printf: { header: 'stdio.h', ret: T.int, params: [cchar], variadic: true },
  sprintf: { header: 'stdio.h', ret: T.int, params: [ptr(T.char), cchar], variadic: true },
  snprintf: { header: 'stdio.h', ret: T.int, params: [ptr(T.char), size, cchar], variadic: true },
  puts: { header: 'stdio.h', ret: T.int, params: [cchar] },
  putchar: { header: 'stdio.h', ret: T.int, params: [T.int] },
  malloc: { header: 'stdlib.h', ret: vptr, params: [size] },
  calloc: { header: 'stdlib.h', ret: vptr, params: [size, size] },
  realloc: { header: 'stdlib.h', ret: vptr, params: [vptr, size] },
  free: { header: 'stdlib.h', ret: T.void, params: [vptr] },
  abs: { header: 'stdlib.h', ret: T.int, params: [T.int] },
  labs: { header: 'stdlib.h', ret: T.long, params: [T.long] },
  llabs: { header: 'stdlib.h', ret: T.llong, params: [T.llong] },
  atoi: { header: 'stdlib.h', ret: T.int, params: [cchar] },
  qsort: { header: 'stdlib.h', ret: T.void, params: [vptr, size, size, comparator] },
  strlen: { header: 'string.h', ret: size, params: [cchar] },
  strcmp: { header: 'string.h', ret: T.int, params: [cchar, cchar] },
  strncmp: { header: 'string.h', ret: T.int, params: [cchar, cchar, size] },
  strcpy: { header: 'string.h', ret: ptr(T.char), params: [ptr(T.char), cchar] },
  strncpy: { header: 'string.h', ret: ptr(T.char), params: [ptr(T.char), cchar, size] },
  strcat: { header: 'string.h', ret: ptr(T.char), params: [ptr(T.char), cchar] },
  strncat: { header: 'string.h', ret: ptr(T.char), params: [ptr(T.char), cchar, size] },
  strchr: { header: 'string.h', ret: ptr(T.char), params: [cchar, T.int] },
  strstr: { header: 'string.h', ret: ptr(T.char), params: [cchar, cchar] },
  memcpy: { header: 'string.h', ret: vptr, params: [vptr, cvoid, size] },
  memmove: { header: 'string.h', ret: vptr, params: [vptr, cvoid, size] },
  memset: { header: 'string.h', ret: vptr, params: [vptr, T.int, size] },
  memcmp: { header: 'string.h', ret: T.int, params: [cvoid, cvoid, size] },
  sqrt: { header: 'math.h', ret: T.double, params: [T.double] },
  pow: { header: 'math.h', ret: T.double, params: [T.double, T.double] },
  fabs: { header: 'math.h', ret: T.double, params: [T.double] },
  floor: { header: 'math.h', ret: T.double, params: [T.double] },
  ceil: { header: 'math.h', ret: T.double, params: [T.double] },
  fmin: { header: 'math.h', ret: T.double, params: [T.double, T.double] },
  fmax: { header: 'math.h', ret: T.double, params: [T.double, T.double] },
  round: { header: 'math.h', ret: T.double, params: [T.double] },
  isdigit: { header: 'ctype.h', ret: T.int, params: [T.int] },
  isalpha: { header: 'ctype.h', ret: T.int, params: [T.int] },
  isalnum: { header: 'ctype.h', ret: T.int, params: [T.int] },
  isspace: { header: 'ctype.h', ret: T.int, params: [T.int] },
  isupper: { header: 'ctype.h', ret: T.int, params: [T.int] },
  islower: { header: 'ctype.h', ret: T.int, params: [T.int] },
  toupper: { header: 'ctype.h', ret: T.int, params: [T.int] },
  tolower: { header: 'ctype.h', ret: T.int, params: [T.int] },
};
/** Funções conhecidas de C que o perfil recusa com motivo. */
export const LIBRARY_OUTSIDE: Record<string, string> = {
  rand: 'rand() é proibido: a aleatoriedade do jogo pertence ao motor determinístico.',
  srand: 'srand() é proibido: a aleatoriedade do jogo pertence ao motor determinístico.',
  scanf: 'scanf() não existe: o programa não lê entrada.',
  getchar: 'getchar() não existe: o programa não lê entrada.',
  gets: 'gets() não existe: o programa não lê entrada.',
  fgets: 'fgets() não existe: não há arquivos.',
  fopen: 'fopen() não existe: não há arquivos.',
  fprintf: 'fprintf() não existe: use printf.',
  fputs: 'fputs() não existe: use puts.',
  exit: 'exit() está fora do perfil: retorne de main.',
  abort: 'abort() está fora do perfil: use assert.',
  time: 'time() não existe: não há relógio real no jogo.',
  clock: 'clock() não existe: não há relógio real no jogo.',
  system: 'system() não existe no jogo.',
  bsearch: 'bsearch() está fora do perfil C do jogo.',
  strtol: 'strtol() está fora do perfil; use atoi.',
  atof: 'atof() está fora do perfil C do jogo.',
  strdup: 'strdup() está fora do perfil; use malloc e strcpy.',
  offsetof: 'offsetof está fora do perfil C do jogo.',
};

/** Typedefs dos cabeçalhos padrão. */
export const HEADER_TYPEDEFS: Record<string, { header: Header | 'base'; type: CType }> = {
  size_t: { header: 'base', type: T.ulong },
  ptrdiff_t: { header: 'base', type: T.long },
  int8_t: { header: 'stdint.h', type: T.schar },
  int16_t: { header: 'stdint.h', type: T.short },
  int32_t: { header: 'stdint.h', type: T.int },
  int64_t: { header: 'stdint.h', type: T.long },
  uint8_t: { header: 'stdint.h', type: T.uchar },
  uint16_t: { header: 'stdint.h', type: T.ushort },
  uint32_t: { header: 'stdint.h', type: T.uint },
  uint64_t: { header: 'stdint.h', type: T.ulong },
};

// ---------- dungeon.h ----------

/** Resultados de enum que o jogo pode devolver nulos (mesma lista do Go). */
export const NULLABLE_ENUMS = new Set([
  'get_enemy_behavior',
  'get_trap_state',
  'get_object_type',
  'get_facility_type',
  'get_equipped_slot',
  'get_enemy_damage_type',
  'get_active_artifact',
  'get_challenge_type',
]);
export const DIRECTIONS = ['North', 'East', 'South', 'West'];
/** Operações sempre disponíveis mesmo sem tabela (programas puros e testes). */
export const FALLBACK: Record<string, JavaHostSignature[]> = {
  attack: [{ params: [], result: 'void' }],
  wait: [{ params: ['int'], result: 'void' }],
  collect: [{ params: [], result: 'void' }],
};
const NULLABLE_BOXES: Record<string, string> = {
  Integer: 'int',
  Long: 'long',
  Double: 'double',
  Boolean: 'bool',
};
const ARRAYS: Record<string, string> = {
  'int[]': 'IntArray',
  'long[]': 'LongArray',
  'String[]': 'StringArray',
  'int[][]': 'IntGrid',
  'int[][][]': 'IntGrid3',
  'Object[]': 'ValueArray',
  'Object[][]': 'ValueGrid',
};

/** Nome C de um catálogo (namespace) da API. */
export const cEnumName = (ns: string) => (ns === 'Object' || ns === 'DungeonObject' ? 'DungeonObject' : ns);
/** Catálogo da API a partir do nome C. */
export const apiNamespace = (name: string) => (name === 'DungeonObject' ? 'Object' : name);
/** PascalCase → MAIÚSCULAS_COM_SUBLINHADO. */
export const upperSnake = (text: string) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toUpperCase();
/** Enumerador C de um membro de catálogo: Resource.Gold → RESOURCE_GOLD; direções → NORTH... */
export const cEnumerator = (ns: string, member: string) =>
  ns === 'Direction' ? member.toUpperCase() : `${upperSnake(ns)}_${upperSnake(member)}`;

/** Tipo C de um tipo da assinatura compartilhada (escrita em Java). */
export function cApiType(java: string, role: 'param' | 'result' = 'result'): string {
  const j = java.replace(/\s+/g, '');
  if (ARRAYS[j]) return ARRAYS[j]!;
  if (j.endsWith('[]')) return `${cEnumName(j.slice(0, -2))}Array`;
  if (j.startsWith('Map<')) return 'ValueMap';
  switch (j) {
    case 'int':
    case 'long':
    case 'double':
    case 'void':
      return j;
    case 'boolean':
      return 'bool';
    case 'String':
      return 'const char *';
    case 'Object':
      return 'Value';
    case 'Integer':
      return role === 'param' ? 'const int *' : 'int';
  }
  if (NULLABLE_BOXES[j]) return NULLABLE_BOXES[j]!;
  return cEnumName(j);
}
/** O resultado volta por ponteiro de saída (bool f(..., T *out))? */
export const cOutResult = (name: string, result: string) =>
  !!NULLABLE_BOXES[result] ||
  (NULLABLE_ENUMS.has(name) &&
    /^[A-Z]/.test(result) &&
    !ARRAYS[result] &&
    result !== 'String' &&
    result !== 'Object');

/** Protótipo C de uma assinatura: `bool get_ally_health(int id, int *out)`. */
export function cPrototype(name: string, sig: JavaHostSignature, names?: readonly string[]): string {
  const params = sig.params.map((p, i) => {
    const t = cApiType(p, 'param');
    const n = names?.[i] ?? `p${i + 1}`;
    return t.endsWith('*') ? `${t}${n}` : `${t} ${n}`;
  });
  if (cOutResult(name, sig.result))
    return `bool ${name}(${[...params, `${cApiType(sig.result)} *out`].join(', ')})`;
  const ret = cApiType(sig.result);
  return `${ret}${ret.endsWith('*') ? '' : ' '}${name}(${params.length ? params.join(', ') : 'void'})`;
}

export interface DungeonTypes {
  typedefs: Map<string, CType>;
  enums: Map<string, CType>;
  /** Enumeradores da API: nome C → (valor, tipo, catálogo, membro). */
  enumerators: Map<string, { value: bigint; type: CType; ns: string; member: string }>;
  value: CType;
  valueArray: CType;
  valueMap: CType;
  /** Funções construtoras de Value. */
  constructors: Record<string, LibSig>;
}

export const VALUE_KINDS = [
  'VALUE_NULL',
  'VALUE_BOOL',
  'VALUE_INT',
  'VALUE_DOUBLE',
  'VALUE_STRING',
  'VALUE_ENUM',
  'VALUE_LIST',
  'VALUE_MAP',
] as const;

/** Tipos de dungeon.h para os catálogos da validação. */
export function dungeonTypes(namespaces: Readonly<Record<string, readonly string[]>>): DungeonTypes {
  const typedefs = new Map<string, CType>();
  const record = (
    name: string,
    fields: [string, CType][],
    def: RecordDef = newRecord(null, false),
  ): CType => {
    layout(
      def,
      fields.map(([n, type]) => ({ name: n, type })),
    );
    TYPEDEF_NAMES.set(def, name);
    const t: CType = { k: 'record', def };
    typedefs.set(name, t);
    return t;
  };
  const list = (name: string, item: CType) =>
    record(name, [
      ['len', T.int],
      ['items', ptr(withConst(item))],
    ]);
  const intArray = list('IntArray', T.int);
  list('LongArray', T.long);
  list('StringArray', ptr(withConst(T.char)));
  const grid = list('IntGrid', intArray);
  list('IntGrid3', grid);
  const valueDef = newRecord('Value', false);
  TYPEDEF_NAMES.set(valueDef, 'Value');
  const value: CType = { k: 'record', def: valueDef };
  typedefs.set('Value', value);
  const valueArray = list('ValueArray', value);
  list('ValueGrid', valueArray);
  const valueMap = record('ValueMap', [
    ['len', T.int],
    ['keys', ptr(withConst(value))],
    ['values', ptr(withConst(value))],
  ]);
  const kindDef: EnumDef = { tag: null, api: 'ValueKind', members: [...VALUE_KINDS] };
  const kind: CType = { k: 'enum', def: kindDef };
  typedefs.set('ValueKind', kind);
  record(
    'Value',
    [
      ['kind', kind],
      ['b', T.bool],
      ['i', T.long],
      ['d', T.double],
      ['s', ptr(withConst(T.char))],
      ['type', ptr(withConst(T.char))],
      ['list', valueArray],
      ['map', valueMap],
    ],
    valueDef,
  );
  const enums = new Map<string, CType>();
  const enumerators: DungeonTypes['enumerators'] = new Map();
  VALUE_KINDS.forEach((name, i) =>
    enumerators.set(name, { value: BigInt(i), type: kind, ns: 'ValueKind', member: name }),
  );
  const all: Record<string, readonly string[]> = { ...namespaces, Direction: DIRECTIONS };
  for (const [ns, members] of Object.entries(all)) {
    const name = cEnumName(ns);
    const t: CType = { k: 'enum', def: { tag: null, api: name, members: [...members] } };
    enums.set(ns, t);
    typedefs.set(name, t);
    list(`${name}Array`, t);
    members.forEach((m, i) =>
      enumerators.set(cEnumerator(ns, m), { value: BigInt(i), type: t, ns, member: m }),
    );
  }
  const cvalue = ptr(withConst(value));
  const constructors: Record<string, LibSig> = {
    value_null: { header: 'dungeon.h', ret: value, params: [] },
    value_bool: { header: 'dungeon.h', ret: value, params: [T.bool] },
    value_int: { header: 'dungeon.h', ret: value, params: [T.long] },
    value_double: { header: 'dungeon.h', ret: value, params: [T.double] },
    value_str: { header: 'dungeon.h', ret: value, params: [ptr(withConst(T.char))] },
    value_enum: { header: 'dungeon.h', ret: value, params: [ptr(withConst(T.char)), T.int] },
    value_list: { header: 'dungeon.h', ret: value, params: [cvalue, T.int] },
    value_map: { header: 'dungeon.h', ret: value, params: [cvalue, cvalue, T.int] },
  };
  return { typedefs, enums, enumerators, value, valueArray, valueMap, constructors };
}

/** Tipo C (objeto) de um tipo Java da API, com os tipos de dungeon.h. */
export function apiCType(java: string, role: 'param' | 'result', d: DungeonTypes): CType {
  const j = java.replace(/\s+/g, '');
  switch (j) {
    case 'int':
      return T.int;
    case 'long':
      return T.long;
    case 'double':
      return T.double;
    case 'boolean':
      return T.bool;
    case 'void':
      return T.void;
    case 'String':
      return ptr(withConst(T.char));
    case 'Object':
      return d.value;
    case 'Integer':
      return role === 'param' ? ptr(withConst(T.int)) : T.int;
    case 'Long':
      return T.long;
    case 'Double':
      return T.double;
    case 'Boolean':
      return T.bool;
  }
  const name = cApiType(j, role);
  const t = d.typedefs.get(name);
  if (!t) throw new Error(`Tipo da API sem tradução C: ${java}`);
  return t;
}
