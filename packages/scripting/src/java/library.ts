import type { JavaHostSignature } from '../runtime';
import { numericTypes } from './numbers';
import { collectionFamily, libraryParents, rawType, typeArguments, unbox } from './typesystem';
import type { TypeParameter } from './syntax';
import type { JavaScalar } from './values';

/** Assinatura da biblioteca; `typeParams` são inferidos na chamada. */
export interface LibrarySignature extends JavaHostSignature {
  readonly typeParams?: readonly TypeParameter[];
}

const signature = (result: string, ...params: string[]): JavaHostSignature => ({ result, params });
const overloads = (types: readonly string[], result: string, argumentCount = 1) =>
  types.map((type) => signature(result, ...Array.from({ length: argumentCount }, () => type)));
const method = (result: string, ...params: string[]) => [signature(result, ...params)];
type Methods = Readonly<Record<string, readonly LibrarySignature[]>>;
const T: readonly TypeParameter[] = [{ name: 'T', bound: 'Object' }];
const KV: readonly TypeParameter[] = [
  { name: 'K', bound: 'Object' },
  { name: 'V', bound: 'Object' },
];
const generic = (result: string, ...params: string[]): LibrarySignature => ({
  result,
  params,
  typeParams: T,
});
const variadic = (result: string): LibrarySignature => ({
  result,
  params: ['T'],
  typeParams: T,
  varargs: true,
});
const own = <T>(table: Readonly<Record<string, T>>, key: string) =>
  Object.hasOwn(table, key) ? table[key] : undefined;

const printable = ['boolean', 'char', 'int', 'long', 'float', 'double', 'String', 'char[]', 'Object'];
const stringConversions = overloads(printable, 'String');
const primitiveArrays = [...numericTypes.map((type) => `${type}[]`), 'boolean[]'];
const supportedArrays = [...primitiveArrays, 'Object[]'];
const sortableArrays = supportedArrays.filter((type) => type !== 'boolean[]');
const numberMethods = Object.fromEntries(
  numericTypes.filter((type) => type !== 'char').map((type) => [`${type}Value`, method(type)]),
) as Methods;

const instance: Readonly<Record<string, Methods>> = {
  Object: {
    equals: method('boolean', 'Object'),
    hashCode: method('int'),
    toString: method('String'),
  },
  Enum: { name: method('String') },
  String: {
    length: method('int'),
    isEmpty: method('boolean'),
    isBlank: method('boolean'),
    charAt: method('char', 'int'),
    codePointAt: method('int', 'int'),
    codePointBefore: method('int', 'int'),
    codePointCount: method('int', 'int', 'int'),
    compareTo: method('int', 'String'),
    compareToIgnoreCase: method('int', 'String'),
    equals: method('boolean', 'Object'),
    equalsIgnoreCase: method('boolean', 'String'),
    hashCode: method('int'),
    contains: method('boolean', 'String'),
    startsWith: [signature('boolean', 'String'), signature('boolean', 'String', 'int')],
    endsWith: method('boolean', 'String'),
    indexOf: ['int', 'String'].flatMap((t) => [signature('int', t), signature('int', t, 'int')]),
    lastIndexOf: ['int', 'String'].flatMap((t) => [signature('int', t), signature('int', t, 'int')]),
    substring: [signature('String', 'int'), signature('String', 'int', 'int')],
    concat: method('String', 'String'),
    repeat: method('String', 'int'),
    replace: [signature('String', 'char', 'char'), signature('String', 'String', 'String')],
    trim: method('String'),
    strip: method('String'),
    stripLeading: method('String'),
    stripTrailing: method('String'),
    toLowerCase: method('String'),
    toUpperCase: method('String'),
    toCharArray: method('char[]'),
    toString: method('String'),
  },
  StringBuilder: {
    append: overloads(printable, 'StringBuilder'),
    insert: printable.map((t) => signature('StringBuilder', 'int', t)),
    appendCodePoint: method('StringBuilder', 'int'),
    delete: method('StringBuilder', 'int', 'int'),
    deleteCharAt: method('StringBuilder', 'int'),
    reverse: method('StringBuilder'),
    length: method('int'),
    isEmpty: method('boolean'),
    charAt: method('char', 'int'),
    codePointAt: method('int', 'int'),
    setCharAt: method('void', 'int', 'char'),
    setLength: method('void', 'int'),
    substring: [signature('String', 'int'), signature('String', 'int', 'int')],
    toString: method('String'),
  },
  Number: numberMethods,
  PrintStream: {
    print: overloads(printable, 'void'),
    println: [signature('void'), ...overloads(printable, 'void')],
  },
  Throwable: { getMessage: method('String') },
};

const mathOrder = ['int', 'long', 'float', 'double'];
const mathIntegers = ['int', 'long'];
const mathUnary = [
  'sqrt',
  'cbrt',
  'exp',
  'expm1',
  'log',
  'log10',
  'log1p',
  'floor',
  'ceil',
  'rint',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'toRadians',
  'toDegrees',
];
const mathBinary = ['pow', 'atan2', 'hypot'];

const statics: Readonly<Record<string, Methods>> = {
  String: {
    valueOf: [...stringConversions, signature('String', 'char[]', 'int', 'int')],
    copyValueOf: [signature('String', 'char[]'), signature('String', 'char[]', 'int', 'int')],
  },
  Math: {
    ...Object.fromEntries(mathUnary.map((name) => [name, method('double', 'double')])),
    ...Object.fromEntries(mathBinary.map((name) => [name, method('double', 'double', 'double')])),
    abs: mathOrder.map((t) => signature(t, t)),
    min: mathOrder.map((t) => signature(t, t, t)),
    max: mathOrder.map((t) => signature(t, t, t)),
    signum: ['float', 'double'].map((t) => signature(t, t)),
    round: [signature('int', 'float'), signature('long', 'double')],
    floorDiv: [
      signature('int', 'int', 'int'),
      signature('long', 'long', 'int'),
      signature('long', 'long', 'long'),
    ],
    floorMod: [
      signature('int', 'int', 'int'),
      signature('int', 'long', 'int'),
      signature('long', 'long', 'long'),
    ],
    ...Object.fromEntries(
      ['absExact', 'incrementExact', 'decrementExact', 'negateExact'].map((n) => [
        n,
        mathIntegers.map((t) => signature(t, t)),
      ]),
    ),
    ...Object.fromEntries(
      ['addExact', 'subtractExact', 'multiplyExact'].map((n) => [
        n,
        mathIntegers.map((t) => signature(t, t, t)),
      ]),
    ),
    toIntExact: method('int', 'long'),
  },
  Arrays: {
    sort: [
      ...sortableArrays.flatMap((t) => [signature('void', t), signature('void', t, 'int', 'int')]),
      generic('void', 'T[]', 'Comparator<T>'),
      generic('void', 'T[]', 'int', 'int', 'Comparator<T>'),
    ],
    fill: supportedArrays.flatMap((t) => [
      signature('void', t, t.slice(0, -2)),
      signature('void', t, 'int', 'int', t.slice(0, -2)),
    ]),
    equals: supportedArrays.map((t) => signature('boolean', t, t)),
    deepEquals: method('boolean', 'Object[]', 'Object[]'),
    copyOf: [...primitiveArrays.map((t) => signature(t, t, 'int')), generic('T[]', 'T[]', 'int')],
    copyOfRange: [
      ...primitiveArrays.map((t) => signature(t, t, 'int', 'int')),
      generic('T[]', 'T[]', 'int', 'int'),
    ],
    asList: [variadic('List<T>')],
    hashCode: overloads(supportedArrays, 'int'),
    toString: overloads(supportedArrays, 'String'),
    binarySearch: [
      ...sortableArrays.flatMap((t) => [
        signature('int', t, t.slice(0, -2)),
        signature('int', t, 'int', 'int', t.slice(0, -2)),
      ]),
      generic('int', 'T[]', 'T', 'Comparator<T>'),
      generic('int', 'T[]', 'int', 'int', 'T', 'Comparator<T>'),
    ],
  },
  List: { of: [variadic('List<T>')] },
  Set: { of: [variadic('Set<T>')] },
  Map: {
    of: Array.from({ length: 11 }, (_, pairs) => ({
      result: 'Map<K,V>',
      params: Array.from({ length: pairs * 2 }, (_, i) => (i % 2 ? 'V' : 'K')),
      typeParams: KV,
    })),
  },
  Objects: {
    equals: method('boolean', 'Object', 'Object'),
    deepEquals: method('boolean', 'Object', 'Object'),
    isNull: method('boolean', 'Object'),
    nonNull: method('boolean', 'Object'),
    requireNonNull: [generic('T', 'T'), generic('T', 'T', 'String')],
    hash: [{ result: 'int', params: ['Object'], varargs: true }],
    hashCode: method('int', 'Object'),
    toString: [signature('String', 'Object'), signature('String', 'Object', 'String')],
  },
};

const parseNames: Readonly<Record<string, string>> = {
  Byte: 'parseByte',
  Short: 'parseShort',
  Integer: 'parseInt',
  Long: 'parseLong',
  Float: 'parseFloat',
  Double: 'parseDouble',
  Boolean: 'parseBoolean',
};
const withRadix = new Set(['Byte', 'Short', 'Integer', 'Long']);

function wrapperMethods(owner: string, name: string, statically: boolean): readonly LibrarySignature[] {
  const scalar = unbox.get(owner)!;
  const parseName = parseNames[owner];
  if (statically) {
    if (name === 'valueOf')
      return [
        signature(owner, scalar),
        ...(parseName ? method(owner, 'String') : []),
        ...(withRadix.has(owner) ? method(owner, 'String', 'int') : []),
      ];
    if (parseName && name === parseName)
      return [signature(scalar, 'String'), ...(withRadix.has(owner) ? method(scalar, 'String', 'int') : [])];
    if (name === 'compare') return method('int', scalar, scalar);
    if (name === 'toString')
      return [
        signature('String', scalar),
        ...(['Integer', 'Long'].includes(owner) ? method('String', scalar, 'int') : []),
      ];
    if (name === 'hashCode') return method('int', scalar);
    if (['Float', 'Double'].includes(owner) && ['isNaN', 'isInfinite', 'isFinite'].includes(name))
      return method('boolean', scalar);
    if (owner === 'Character') {
      if (name === 'digit') return method('int', 'char', 'int');
      if (
        ['isDigit', 'isLetter', 'isLetterOrDigit', 'isWhitespace', 'isUpperCase', 'isLowerCase'].includes(
          name,
        )
      )
        return method('boolean', 'char');
      if (['toLowerCase', 'toUpperCase'].includes(name)) return method('char', 'char');
    }
    return [];
  }
  if (name === 'booleanValue' && owner === 'Boolean') return method('boolean');
  if (name === 'charValue' && owner === 'Character') return method('char');
  if (name === 'compareTo') return method('int', owner);
  if (name === 'equals') return method('boolean', 'Object');
  if (name === 'hashCode') return method('int');
  if (name === 'toString') return method('String');
  if (['Float', 'Double'].includes(owner) && ['isNaN', 'isInfinite'].includes(name)) return method('boolean');
  return owner === 'Boolean' || owner === 'Character' ? [] : (own(numberMethods, name) ?? []);
}

function collectionMethods(type: string, name: string): readonly LibrarySignature[] {
  const owner = rawType(type);
  const [key = 'Object', value = 'Object'] = typeArguments(type);
  const family = collectionFamily(type);
  if (owner === 'Iterable') return [];
  if (name === 'size') return method('int');
  if (name === 'isEmpty') return method('boolean');
  if (name === 'clear') return method('void');
  if (name === 'toString') return method('String');
  if (name === 'equals') return method('boolean', 'Object');
  if (name === 'hashCode') return method('int');
  if (family === 'map') {
    if (name === 'keySet') return method(`Set<${key}>`);
    if (name === 'values') return method(`Collection<${value}>`);
    if (name === 'entrySet') return method(`Set<Map.Entry<${key},${value}>>`);
    if (name === 'containsKey' || name === 'containsValue') return method('boolean', 'Object');
    if (name === 'get') return method(value, 'Object');
    if (name === 'getOrDefault') return method(value, 'Object', value);
    if (name === 'put' || name === 'putIfAbsent') return method(value, key, value);
    if (name === 'putAll') return method('void', `Map<${key},${value}>`);
    if (name === 'remove') return [signature(value, 'Object'), signature('boolean', 'Object', 'Object')];
    if (name === 'replace') return [signature(value, key, value), signature('boolean', key, value, value)];
    return [];
  }
  if (name === 'contains') return method('boolean', 'Object');
  if (name === 'containsAll') return method('boolean', 'Collection');
  if (name === 'addAll')
    return [
      signature('boolean', `Collection<${key}>`),
      ...(family === 'list' ? method('boolean', 'int', `Collection<${key}>`) : []),
    ];
  if (name === 'add')
    return [signature('boolean', key), ...(family === 'list' ? method('void', 'int', key) : [])];
  if (name === 'remove')
    return [
      signature('boolean', 'Object'),
      ...(family === 'list' ? method(key, 'int') : []),
      ...(family === 'queue' ? method(key) : []),
    ];
  if (name === 'toArray') return method('Object[]');
  if (family === 'list') {
    if (name === 'get') return method(key, 'int');
    if (name === 'set') return method(key, 'int', key);
    if (name === 'indexOf' || name === 'lastIndexOf') return method('int', 'Object');
    if (name === 'sort') return method('void', `Comparator<${key}>`);
  }
  if (family === 'queue') {
    if (name === 'offer') return method('boolean', key);
    if (name === 'poll' || name === 'peek' || name === 'element') return method(key);
    if (['Deque', 'ArrayDeque'].includes(owner)) {
      if (['addFirst', 'addLast', 'push'].includes(name)) return method('void', key);
      if (['offerFirst', 'offerLast'].includes(name)) return method('boolean', key);
      if (
        [
          'removeFirst',
          'removeLast',
          'getFirst',
          'getLast',
          'peekFirst',
          'peekLast',
          'pollFirst',
          'pollLast',
          'pop',
        ].includes(name)
      )
        return method(key);
      if (['removeFirstOccurrence', 'removeLastOccurrence'].includes(name))
        return method('boolean', 'Object');
    }
  }
  return [];
}

function throwable(type: string): boolean {
  return type === 'Throwable' || (own(libraryParents, type) ?? []).some(throwable);
}

export function libraryMethods(type: string, name: string, isStatic: boolean): readonly LibrarySignature[] {
  const owner = rawType(type);
  if (unbox.has(owner)) return wrapperMethods(owner, name, isStatic);
  if (isStatic) return own(own(statics, owner) ?? {}, name) ?? [];
  if (collectionFamily(type)) return collectionMethods(type, name);
  if (owner === 'Map.Entry') {
    const [key = 'Object', value = 'Object'] = typeArguments(type);
    if (name === 'getKey') return method(key);
    if (name === 'getValue') return method(value);
  }
  if (throwable(owner)) return own(instance['Throwable']!, name) ?? [];
  if (owner === 'Comparable' && name === 'compareTo')
    return method('int', typeArguments(type)[0] ?? 'Object');
  if (owner === 'Comparator' && name === 'compare') {
    const element = typeArguments(type)[0] ?? 'Object';
    return method('int', element, element);
  }
  return own(own(instance, owner) ?? {}, name) ?? [];
}

export function libraryConstructors(type: string): readonly JavaHostSignature[] {
  const owner = rawType(type);
  if (owner === 'Object') return method(type);
  if (owner === 'String')
    return [
      signature(type),
      signature(type, 'String'),
      signature(type, 'char[]'),
      signature(type, 'char[]', 'int', 'int'),
      signature(type, 'StringBuilder'),
    ];
  if (owner === 'StringBuilder') return [signature(type), signature(type, 'int'), signature(type, 'String')];
  if (throwable(owner)) return [signature(type), signature(type, 'String')];
  const wrapper = unbox.get(owner);
  if (wrapper)
    return [
      signature(type, wrapper),
      ...(parseNames[owner] ? method(type, 'String') : []),
      ...(owner === 'Float' ? method(type, 'double') : []),
    ];
  const [element = 'Object', value = 'Object'] = typeArguments(type);
  if (['HashMap', 'LinkedHashMap'].includes(owner))
    return [signature(type), signature(type, 'int'), signature(type, `Map<${element},${value}>`)];
  if (['ArrayList', 'HashSet', 'ArrayDeque', 'PriorityQueue'].includes(owner)) {
    const comparator = `Comparator<${element}>`;
    return [
      signature(type),
      signature(type, 'int'),
      signature(type, `Collection<${element}>`),
      ...(owner === 'PriorityQueue'
        ? [
            signature(type, comparator),
            signature(type, 'int', comparator),
            signature(type, `PriorityQueue<${element}>`),
          ]
        : []),
    ];
  }
  return [];
}

interface Constant {
  type: string;
  value: JavaScalar;
}
const limits = (
  type: string,
  min: JavaScalar,
  max: JavaScalar,
  bits: number,
): Readonly<Record<string, Constant>> => ({
  MIN_VALUE: { type, value: min },
  MAX_VALUE: { type, value: max },
  SIZE: { type: 'int', value: bits },
  BYTES: { type: 'int', value: bits / 8 },
});
const fpLimits = (
  type: string,
  min: number,
  max: number,
  normal: number,
  bits: number,
  exponent: number,
): Readonly<Record<string, Constant>> => ({
  ...limits(type, min, max, bits),
  MIN_NORMAL: { type, value: normal },
  MIN_EXPONENT: { type: 'int', value: 1 - exponent },
  MAX_EXPONENT: { type: 'int', value: exponent },
  POSITIVE_INFINITY: { type, value: Infinity },
  NEGATIVE_INFINITY: { type, value: -Infinity },
  NaN: { type, value: NaN },
});

const constants: Readonly<Record<string, Readonly<Record<string, Constant>>>> = {
  Math: { PI: { type: 'double', value: Math.PI }, E: { type: 'double', value: Math.E } },
  System: { out: { type: 'PrintStream', value: 'out' }, err: { type: 'PrintStream', value: 'err' } },
  Boolean: { TRUE: { type: 'Boolean', value: true }, FALSE: { type: 'Boolean', value: false } },
  Character: limits('char', 0, 65535, 16),
  Byte: limits('byte', -128, 127, 8),
  Short: limits('short', -32768, 32767, 16),
  Integer: limits('int', -2147483648, 2147483647, 32),
  Long: limits('long', -(1n << 63n), (1n << 63n) - 1n, 64),
  Float: fpLimits('float', 2 ** -149, (2 - 2 ** -23) * 2 ** 127, 2 ** -126, 32, 127),
  Double: fpLimits('double', Number.MIN_VALUE, Number.MAX_VALUE, 2 ** -1022, 64, 1023),
};

export function libraryConstant(type: string, name: string): Constant | undefined {
  const entries = own(constants, rawType(type));
  return entries && own(entries, name);
}
