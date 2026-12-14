import { HostError } from '../runtime';
import { convertNumber, primitive, type Num } from './numbers';
import { JAVA_LIMITS, type JavaType } from './syntax';
import {
  collectionFamily,
  elementOf,
  libraryParents,
  rawType,
  typeArguments,
  unbox,
  unboxed,
} from './typesystem';
import {
  equalsValue,
  javaText,
  nativeScalar,
  reference,
  type JavaArray,
  type JavaBag,
  type JavaMap,
  type JavaNative,
  type JavaPair,
  type JavaReference,
  type JavaString,
  type JavaValue,
  type JavaWork,
} from './values';

export interface NativeContext {
  makeString(text: string): JavaString;
  makeArray(type: JavaType, items: JavaValue[]): JavaArray;
  allocate(n: number): void;
  work(n: number): JavaWork<void>;
  raise(type: string, message: string): never;
  print(value: JavaValue, textType: JavaType): JavaWork<void>;
  compare(comparator: JavaValue, a: JavaValue, b: JavaValue): JavaWork<number>;
  /** Despacho virtual de métodos definidos pelo jogador. */
  equals(a: JavaValue, b: JavaValue): JavaWork<boolean>;
  text(value: JavaValue, staticType: JavaType): JavaWork<string>;
  /** hashCode() do jogador, ou undefined quando a classe não o sobrescreve. */
  hash(value: JavaReference): JavaWork<number | undefined>;
  identity(value: JavaReference): number;
  intern(text: string): JavaString;
  canStore(type: JavaType, value: JavaValue): boolean;
  box(type: JavaType, scalar: JavaValue, cached: boolean): JavaNative;
}

type Collection = JavaBag;
type Mapped = JavaMap;
const scalarOf = (value: JavaValue) => nativeScalar(value);
const number = (value: JavaValue) => Number(scalarOf(value));
const missing = (name: string): never => {
  throw new HostError(`Método Java indisponível no perfil: ${name}.`);
};
const exceed = (name: string): never => {
  throw new HostError(`Limite Java de ${name} excedido.`);
};
const capItems = (count: number) => {
  if (count > JAVA_LIMITS.collection) exceed('coleção');
};
const capText = (length: number) => {
  if (length > JAVA_LIMITS.text) exceed('texto');
};

function nonNull(ctx: NativeContext, value: JavaValue): Exclude<JavaValue, null> {
  return value === null ? ctx.raise('NullPointerException', 'Referência nula.') : value;
}

function textValue(ctx: NativeContext, value: JavaValue): JavaString {
  const actual = nonNull(ctx, value);
  if (reference(actual) && actual.kind === 'string') return actual;
  return ctx.raise('ClassCastException', 'Esperava String.');
}

function arrayValue(ctx: NativeContext, value: JavaValue): JavaArray {
  const actual = nonNull(ctx, value);
  if (reference(actual) && actual.kind === 'array') return actual;
  return ctx.raise('ClassCastException', 'Esperava array.');
}

function collectionValue(ctx: NativeContext, value: JavaValue): Collection {
  const actual = nonNull(ctx, value);
  if (reference(actual) && (actual.kind === 'list' || actual.kind === 'queue' || actual.kind === 'set'))
    return actual;
  return ctx.raise('ClassCastException', 'Esperava coleção.');
}

function mapValue(ctx: NativeContext, value: JavaValue): Mapped {
  const actual = nonNull(ctx, value);
  if (reference(actual) && actual.kind === 'map') return actual;
  return ctx.raise('ClassCastException', 'Esperava mapa.');
}

function position(ctx: NativeContext, index: number, size: number, inclusive = false) {
  if (index < 0 || (inclusive ? index > size : index >= size))
    ctx.raise('IndexOutOfBoundsException', `Índice ${index} fora do intervalo.`);
  return index;
}

function ascending(ctx: NativeContext, start: number, end: number) {
  if (start > end) ctx.raise('IllegalArgumentException', 'O índice inicial supera o final.');
}

const boxNative = (ctx: NativeContext, type: JavaType, scalar: JavaValue, cached = true) =>
  ctx.box(type, scalar, cached);

function* text(ctx: NativeContext, value: JavaValue, type: JavaType): JavaWork<string> {
  if (type === 'char[]') return yield* chars(ctx, arrayValue(ctx, value), 0, null);
  if (reference(value) && value.kind === 'box') return javaText(value.scalar, unboxed(value.type));
  return yield* ctx.text(value, type);
}

function* chars(
  ctx: NativeContext,
  array: JavaArray,
  offset: number,
  count: number | null,
): JavaWork<string> {
  const length = count ?? array.items.length;
  if (offset < 0 || length < 0 || offset > array.items.length - length)
    ctx.raise('IndexOutOfBoundsException', 'Intervalo de caracteres inválido.');
  capText(length);
  yield* ctx.work(length);
  return String.fromCharCode(...array.items.slice(offset, offset + length).map(number));
}

const simpleUpper = (char: string) => {
  const upper = char.toUpperCase();
  return [...upper].length === 1 ? upper : char;
};
const simpleLower = (char: string) => {
  if (char === 'İ') return 'i';
  const lower = char.toLowerCase();
  return [...lower].length === 1 ? lower : char;
};
const insensitive = (value: string) => [...value].map((ch) => simpleLower(simpleUpper(ch))).join('');
function javaWhitespace(char: string) {
  const code = char.charCodeAt(0);
  return (
    (code >= 9 && code <= 13) ||
    (code >= 28 && code <= 32) ||
    (code >= 0x2000 && code <= 0x200a && code !== 0x2007) ||
    code === 0x1680 ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x205f ||
    code === 0x3000
  );
}
function strip(value: string, whitespace: (char: string) => boolean, leading = true, trailing = true) {
  let from = 0,
    end = value.length;
  if (leading) while (from < end && whitespace(value[from]!)) from++;
  if (trailing) while (from < end && whitespace(value[end - 1]!)) end--;
  return value.slice(from, end);
}
const trim = (value: string) => strip(value, (char) => char.charCodeAt(0) <= 32);

function compareText(left: string, right: string): number {
  const common = Math.min(left.length, right.length);
  for (let i = 0; i < common; i++) {
    const difference = left.charCodeAt(i) - right.charCodeAt(i);
    if (difference) return difference;
  }
  return left.length - right.length;
}

function stringHash(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i++) hash = (Math.imul(hash, 31) + value.charCodeAt(i)) | 0;
  return hash;
}

function stringCopy(ctx: NativeContext, value: JavaString, next: string) {
  capText(next.length);
  if (next === value.value) return value;
  return next === '' ? ctx.intern(next) : ctx.makeString(next);
}

function* stringMethod(
  ctx: NativeContext,
  receiver: JavaValue,
  name: string,
  args: JavaValue[],
  params: readonly JavaType[],
): JavaWork<JavaValue> {
  const first = args[0] ?? null;
  if (name === 'valueOf' || name === 'copyValueOf') {
    if (params[0] === 'char[]') {
      const array = arrayValue(ctx, first);
      return ctx.makeString(
        yield* chars(
          ctx,
          array,
          args.length === 1 ? 0 : number(args[1]!),
          args.length === 1 ? null : number(args[2]!),
        ),
      );
    }
    if (reference(first) && first.kind === 'string') return first;
    const rendered = yield* text(ctx, first, params[0]!);
    return first === null ? ctx.intern('null') : ctx.makeString(rendered);
  }
  const object = textValue(ctx, receiver);
  const value = object.value;
  const length = value.length;
  switch (name) {
    case 'length':
      return length;
    case 'isEmpty':
      return length === 0;
    case 'charAt':
      return value.charCodeAt(position(ctx, number(first), length));
    case 'codePointAt':
      return value.codePointAt(position(ctx, number(first), length))!;
    case 'codePointBefore': {
      const index = position(ctx, number(first) - 1, length);
      const end = value.charCodeAt(index);
      const lead = index > 0 ? value.charCodeAt(index - 1) : 0;
      return end >= 0xdc00 && end <= 0xdfff && lead >= 0xd800 && lead <= 0xdbff
        ? value.codePointAt(index - 1)!
        : end;
    }
    case 'toString':
      return object;
    case 'substring': {
      const from = position(ctx, number(first), length, true);
      const end = args.length > 1 ? position(ctx, number(args[1]!), length, true) : length;
      if (from > end) ctx.raise('IndexOutOfBoundsException', 'Intervalo de texto invertido.');
      yield* ctx.work(end - from);
      return stringCopy(ctx, object, value.slice(from, end));
    }
    case 'repeat': {
      const count = number(first);
      if (count < 0) ctx.raise('IllegalArgumentException', 'Repetição deve ser não negativa.');
      capText(count * length);
      yield* ctx.work(count * length);
      return stringCopy(ctx, object, length ? value.repeat(count) : '');
    }
  }
  yield* ctx.work(length);
  switch (name) {
    case 'isBlank':
      return [...value].every(javaWhitespace);
    case 'codePointCount': {
      const start = position(ctx, number(first), length, true);
      const end = position(ctx, number(args[1]!), length, true);
      if (start > end) ctx.raise('IndexOutOfBoundsException', 'Intervalo de texto invertido.');
      return [...value.slice(start, end)].length;
    }
    case 'compareTo':
      return compareText(value, textValue(ctx, first).value);
    case 'compareToIgnoreCase':
      return compareText(insensitive(value), insensitive(textValue(ctx, first).value));
    case 'equals':
      return reference(first) && first.kind === 'string' && value === first.value;
    case 'equalsIgnoreCase':
      return (
        reference(first) &&
        first.kind === 'string' &&
        first.value.length === length &&
        insensitive(first.value) === insensitive(value)
      );
    case 'hashCode':
      return stringHash(value);
    case 'contains':
      return value.includes(textValue(ctx, first).value);
    case 'startsWith': {
      const prefix = textValue(ctx, first).value;
      const index = args.length > 1 ? number(args[1]!) : 0;
      return index >= 0 && index + prefix.length <= length && value.startsWith(prefix, index);
    }
    case 'endsWith':
      return value.endsWith(textValue(ctx, first).value);
    case 'indexOf':
    case 'lastIndexOf': {
      let query: string;
      if (params[0] === 'String') query = textValue(ctx, first).value;
      else {
        const code = number(first);
        if (code < 0 || code > 0x10ffff) return -1;
        query = String.fromCodePoint(code);
      }
      if (name === 'indexOf') {
        const index = args.length > 1 ? number(args[1]!) : 0;
        return value.indexOf(query, index);
      }
      const index = args.length > 1 ? number(args[1]!) : length;
      return index < 0 ? -1 : value.lastIndexOf(query, index);
    }
    case 'concat': {
      const suffix = textValue(ctx, first).value;
      capText(length + suffix.length);
      yield* ctx.work(suffix.length);
      return stringCopy(ctx, object, value + suffix);
    }
    case 'replace': {
      const char = params[0] === 'char';
      const query = char ? String.fromCharCode(number(first)) : textValue(ctx, first).value;
      const replacement = char ? String.fromCharCode(number(args[1]!)) : textValue(ctx, args[1]!).value;
      if (!query.length) {
        capText(length + (length + 1) * replacement.length);
        return stringCopy(
          ctx,
          object,
          replacement + value.split('').join(replacement) + (length ? replacement : ''),
        );
      }
      const pieces = value.split(query);
      capText(length + (pieces.length - 1) * (replacement.length - query.length));
      return stringCopy(ctx, object, pieces.join(replacement));
    }
    case 'trim':
      return stringCopy(ctx, object, trim(value));
    case 'strip':
      return stringCopy(ctx, object, strip(value, javaWhitespace));
    case 'stripLeading':
      return stringCopy(ctx, object, strip(value, javaWhitespace, true, false));
    case 'stripTrailing':
      return stringCopy(ctx, object, strip(value, javaWhitespace, false));
    case 'toLowerCase':
      return stringCopy(ctx, object, value.toLowerCase());
    case 'toUpperCase':
      return stringCopy(ctx, object, value.toUpperCase());
    case 'toCharArray': {
      capItems(length);
      return ctx.makeArray(
        'char[]',
        Array.from({ length }, (_, i) => value.charCodeAt(i)),
      );
    }
    default:
      return missing(`String.${name}`);
  }
}

function* builderMethod(
  ctx: NativeContext,
  value: Extract<JavaNative, { kind: 'builder' }>,
  name: string,
  args: JavaValue[],
  params: readonly JavaType[],
): JavaWork<JavaValue> {
  const length = value.text.length;
  const start = number(args[0] ?? 0);
  const first = args[0] ?? null;
  const set = (next: string) => {
    capText(next.length);
    if (next.length > length) ctx.allocate(next.length - length);
    value.text = next;
  };
  switch (name) {
    case 'length':
      return length;
    case 'isEmpty':
      return length === 0;
    case 'charAt':
      return value.text.charCodeAt(position(ctx, start, length));
    case 'codePointAt':
      return value.text.codePointAt(position(ctx, start, length))!;
    case 'append':
    case 'appendCodePoint': {
      const codePoint = name === 'appendCodePoint';
      if (codePoint && (start < 0 || start > 0x10ffff))
        ctx.raise('IllegalArgumentException', 'Ponto de código inválido.');
      const tail = codePoint ? String.fromCodePoint(start) : yield* text(ctx, first, params[0]!);
      yield* ctx.work(tail.length);
      set(value.text + tail);
      return value;
    }
    case 'insert': {
      const index = position(ctx, start, length, true);
      const added = yield* text(ctx, args[1]!, params[1]!);
      yield* ctx.work(added.length + length - index);
      set(value.text.slice(0, index) + added + value.text.slice(index));
      return value;
    }
    case 'delete':
    case 'deleteCharAt': {
      const index = position(ctx, start, length, name === 'delete');
      const end = name === 'delete' ? Math.min(length, number(args[1]!)) : index + 1;
      if (index > end) ctx.raise('IndexOutOfBoundsException', 'Intervalo de texto invertido.');
      yield* ctx.work(length - index);
      set(value.text.slice(0, index) + value.text.slice(end));
      return value;
    }
    case 'setCharAt': {
      const index = position(ctx, start, length);
      yield* ctx.work(length);
      set(value.text.slice(0, index) + String.fromCharCode(number(args[1]!)) + value.text.slice(index + 1));
      return null;
    }
    case 'setLength': {
      if (start < 0) ctx.raise('IndexOutOfBoundsException', 'Comprimento inválido.');
      capText(start);
      yield* ctx.work(Math.abs(start - length));
      set(start < length ? value.text.slice(0, start) : value.text + '\0'.repeat(start - length));
      return null;
    }
    case 'reverse':
      yield* ctx.work(length);
      set([...value.text].reverse().join(''));
      return value;
    case 'substring': {
      const index = position(ctx, start, length, true);
      const end = args.length === 1 ? length : position(ctx, number(args[1]!), length, true);
      if (index > end) ctx.raise('IndexOutOfBoundsException', 'Intervalo de texto invertido.');
      yield* ctx.work(end - index);
      return ctx.makeString(value.text.slice(index, end));
    }
    case 'toString':
      yield* ctx.work(length);
      return ctx.makeString(value.text);
    default:
      return missing(`StringBuilder.${name}`);
  }
}

function digit(char: string, radix: number) {
  const code = char.charCodeAt(0);
  let value = -1;
  if (code >= 48 && code <= 57) value = code - 48;
  else if (code >= 65 && code <= 90) value = code - 65 + 10;
  else if (code >= 97 && code <= 122) value = code - 97 + 10;
  else if (code >= 0xff21 && code <= 0xff3a) value = code - 0xff21 + 10;
  else if (code >= 0xff41 && code <= 0xff5a) value = code - 0xff41 + 10;
  else if (/^\p{Nd}$/u.test(char)) {
    let zero = code;
    while (/^\p{Nd}$/u.test(String.fromCharCode(zero - 1))) zero--;
    value = (code - zero) % 10;
  }
  return value < radix ? value : -1;
}

function* parseInteger(ctx: NativeContext, input: string, radix: number, type: JavaType): JavaWork<Num> {
  const invalid = () => ctx.raise('NumberFormatException', 'Inteiro fora do formato ou intervalo aceito.');
  if (!input.length || radix < 2 || radix > 36) return invalid();
  const negative = input[0] === '-';
  const sign = negative || input[0] === '+';
  const base = BigInt(radix);
  const bits = type === 'byte' ? 8 : type === 'short' ? 16 : type === 'long' ? 64 : 32;
  const limit = (1n << BigInt(bits - 1)) - (negative ? 0n : 1n);
  const start = sign ? 1 : 0;
  if (start === input.length) return invalid();
  let magnitude = 0n;
  for (let i = start; i < input.length; i++) {
    yield* ctx.work(1);
    const next = digit(input[i]!, radix);
    if (next < 0) return invalid();
    magnitude = magnitude * base + BigInt(next);
    if (magnitude > limit) return invalid();
  }
  return convertNumber(negative ? -magnitude : magnitude, 'long', type);
}

function parseFloating(ctx: NativeContext, input: string, type: JavaType) {
  const value = trim(input);
  const sign = value.startsWith('-') ? -1 : 1;
  const unsigned = value.replace(/^[+-]/u, '');
  if (unsigned === 'NaN') return NaN;
  if (unsigned === 'Infinity') return sign * Infinity;
  let parsed: number;
  const hex = /^0[xX]([0-9a-f]*)(?:\.([0-9a-f]*))?[pP]([+-]?\d+)[fFdD]?$/iu.exec(unsigned);
  if (hex && (hex[1] || hex[2])) {
    const fraction = hex[2] ?? '';
    const digits = (hex[1]! + fraction).replace(/^0+/u, '');
    const head = digits.slice(0, 16);
    const exponent = Number(hex[3]) + 4 * (digits.length - head.length - fraction.length);
    // Ajusta em dois estágios para que um expoente abaixo de -1074 ainda possa produzir um subnormal.
    const mantissa = head ? Number.parseInt(head, 16) : 0;
    const e1 = Math.min(0, Math.max(exponent, -1074));
    parsed = mantissa ? sign * (mantissa * 2 ** (exponent - e1)) * 2 ** e1 : sign * 0;
  } else if (/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?[fFdD]?$/u.test(unsigned)) {
    parsed = sign * Number(unsigned.replace(/[fFdD]$/u, ''));
  } else return ctx.raise('NumberFormatException', 'Número fora do formato aceito.');
  return type === 'float' ? Math.fround(parsed) : parsed;
}

function compareNumber(a: Num, b: Num) {
  if (a < b) return -1;
  if (a > b) return 1;
  if (Object.is(a, b)) return 0;
  if (Number.isNaN(a)) return 1;
  if (Number.isNaN(b)) return -1;
  if (Object.is(a, -0)) return -1;
  return Object.is(b, -0) ? 1 : 0;
}

function scalarHash(type: JavaType, value: Num | boolean): number {
  if (typeof value === 'boolean') return value ? 1231 : 1237;
  if (typeof value === 'bigint') return Number(BigInt.asIntN(32, value ^ (value >> 32n)));
  if (type === 'float') {
    if (Number.isNaN(value)) return 0x7fc00000;
    const bytes = new DataView(new ArrayBuffer(4));
    bytes.setFloat32(0, value);
    return bytes.getInt32(0);
  }
  if (type === 'double') {
    if (Number.isNaN(value)) return 0x7ff80000;
    const bytes = new DataView(new ArrayBuffer(8));
    bytes.setFloat64(0, value);
    return bytes.getInt32(0) ^ bytes.getInt32(4);
  }
  return value | 0;
}

function* parseWrapper(
  ctx: NativeContext,
  type: JavaType,
  value: JavaValue,
  radix: number,
): JavaWork<Num | boolean> {
  if (type === 'boolean') {
    if (value === null) return false;
    const source = textValue(ctx, value).value;
    yield* ctx.work(source.length);
    return source.toLowerCase() === 'true';
  }
  if (value === null) ctx.raise('NumberFormatException', 'Texto nulo.');
  const source = textValue(ctx, value).value;
  if (type === 'float' || type === 'double') {
    yield* ctx.work(source.length);
    return parseFloating(ctx, source, type);
  }
  return yield* parseInteger(ctx, source, radix, type);
}

function* wrapperMethod(
  ctx: NativeContext,
  owner: string,
  method: string,
  receiver: JavaValue,
  args: JavaValue[],
  params: readonly JavaType[],
  result: JavaType,
): JavaWork<JavaValue> {
  const type = unboxed(owner);
  const first = args[0] ?? null;
  const second = args[1] ?? null;
  if (method.startsWith('parse'))
    return yield* parseWrapper(ctx, type, first, args.length === 2 ? number(second) : 10);
  if (method === 'valueOf') {
    const scalar =
      params[0] === 'String'
        ? yield* parseWrapper(ctx, type, first, args.length === 2 ? number(second) : 10)
        : first;
    return boxNative(ctx, owner, scalar);
  }
  if (method === 'compare') return compareNumber(first as Num, second as Num);
  if (
    owner === 'Character' &&
    method !== 'equals' &&
    method !== 'charValue' &&
    method !== 'toString' &&
    method !== 'hashCode' &&
    method !== 'compareTo'
  ) {
    const char = String.fromCharCode(number(first));
    switch (method) {
      case 'digit': {
        const radix = number(second);
        return radix >= 2 && radix <= 36 ? digit(char, radix) : -1;
      }
      case 'isDigit':
        return /^\p{Nd}$/u.test(char);
      case 'isLetter':
        return /^\p{L}$/u.test(char);
      case 'isLetterOrDigit':
        return /^[\p{L}\p{Nd}]$/u.test(char);
      case 'isWhitespace':
        return javaWhitespace(char);
      case 'isUpperCase':
        return /^\p{Uppercase}$/u.test(char);
      case 'isLowerCase':
        return /^\p{Lowercase}$/u.test(char);
      case 'toLowerCase':
        return simpleLower(char).charCodeAt(0);
      case 'toUpperCase':
        return simpleUpper(char).charCodeAt(0);
    }
  }
  const actual = receiver === null ? first : nativeScalar(receiver);
  switch (method) {
    case 'toString': {
      if (['int', 'long'].includes(type) && args.length === 2) {
        const radix = number(second);
        return ctx.makeString((actual as Num).toString(radix >= 2 && radix <= 36 ? radix : 10));
      }
      const rendered = javaText(actual, type);
      return type === 'boolean' ? ctx.intern(rendered) : ctx.makeString(rendered);
    }
    case 'isNaN':
      return Number.isNaN(actual);
    case 'isInfinite':
      return actual === Infinity || actual === -Infinity;
    case 'isFinite':
      return Number.isFinite(actual);
    case 'hashCode':
      return scalarHash(type, actual as Num | boolean);
    case 'equals':
      return equalsValue(receiver, first);
    case 'compareTo':
      return compareNumber(actual as Num, nativeScalar(nonNull(ctx, first)) as Num);
    case 'charValue':
    case 'booleanValue':
      return actual;
    case 'byteValue':
    case 'shortValue':
    case 'intValue':
    case 'longValue':
    case 'floatValue':
    case 'doubleValue':
      return convertNumber(actual as Num, type, result);
    default:
      return missing(`${owner}.${method}`);
  }
}

const unaryMath: Readonly<Record<string, (value: number) => number>> = {
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  exp: Math.exp,
  expm1: Math.expm1,
  log: Math.log,
  log10: Math.log10,
  log1p: Math.log1p,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  toRadians: (x) => (x / 180) * Math.PI,
  toDegrees: (x) => (x * 180) / Math.PI,
};

function math(
  ctx: NativeContext,
  method: string,
  args: JavaValue[],
  params: readonly JavaType[],
  result: JavaType,
): JavaValue {
  const left = args[0] as Num;
  const right = args[1] as Num | undefined;
  const a = Number(left);
  const b = Number(right);
  if (Object.hasOwn(unaryMath, method)) return unaryMath[method]!(a);
  const intResult = (n: bigint) => convertNumber(n, 'long', result);
  const exact = (n: bigint) => {
    const limited = intResult(n);
    if (BigInt(limited) !== n) ctx.raise('ArithmeticException', 'Estouro de inteiro.');
    return limited;
  };
  switch (method) {
    case 'pow':
      return Math.pow(a, b);
    case 'atan2':
      return Math.atan2(a, b);
    case 'hypot':
      return Math.hypot(a, b);
    case 'signum':
      return Math.sign(a);
    case 'rint': {
      const lower = Math.floor(a);
      const rounded = a - lower === 0.5 ? lower + (lower % 2 === 0 ? 0 : 1) : Math.round(a);
      return rounded === 0 && a < 0 ? -0 : rounded;
    }
    case 'round':
      return convertNumber(Math.round(a), params[0]!, result);
    case 'min':
    case 'max': {
      if (typeof left === 'bigint' && typeof right === 'bigint')
        return (method === 'min' ? left < right : left > right) ? left : right;
      return method === 'min' ? Math.min(a, b) : Math.max(a, b);
    }
    case 'abs':
      if (typeof left === 'bigint' || params[0] === 'int') {
        const n = BigInt(left);
        return intResult(n < 0 ? -n : n);
      }
      return Math.abs(a);
    case 'absExact': {
      const n = BigInt(left);
      return exact(n < 0 ? -n : n);
    }
    case 'addExact':
      return exact(BigInt(left) + BigInt(right!));
    case 'subtractExact':
      return exact(BigInt(left) - BigInt(right!));
    case 'multiplyExact':
      return exact(BigInt(left) * BigInt(right!));
    case 'incrementExact':
      return exact(BigInt(left) + 1n);
    case 'decrementExact':
      return exact(BigInt(left) - 1n);
    case 'negateExact':
      return exact(-BigInt(left));
    case 'toIntExact':
      return exact(BigInt(left));
    case 'floorDiv':
    case 'floorMod': {
      const x = BigInt(left),
        y = BigInt(right!);
      if (y === 0n) ctx.raise('ArithmeticException', '/ by zero');
      let quotient = x / y;
      if (x % y !== 0n && x < 0n !== y < 0n) quotient--;
      return intResult(method === 'floorDiv' ? quotient : x - quotient * y);
    }
    default:
      return missing(`Math.${method}`);
  }
}

function* equal(
  ctx: NativeContext,
  left: JavaValue,
  right: JavaValue,
  deepArrays = false,
  depth = 0,
): JavaWork<boolean> {
  yield* ctx.work(1);
  if (equalsValue(left, right)) return true;
  if (!reference(left) || !reference(right)) return false;
  if (depth >= JAVA_LIMITS.frames) return exceed('comparação estrutural');
  if (left.kind === 'array' && right.kind === 'array') {
    if (!deepArrays || left.items.length !== right.items.length) return false;
    const a = elementOf(left.type)!,
      b = elementOf(right.type)!;
    if ((primitive(a) || primitive(b)) && a !== b) return false;
    for (let i = 0; i < left.items.length; i++)
      if (!(yield* equal(ctx, left.items[i]!, right.items[i]!, true, depth + 1))) return false;
    return true;
  }
  if (left.kind === 'list' && right.kind === 'list') {
    if (left.items.length !== right.items.length) return false;
    for (let i = 0; i < left.items.length; i++)
      if (!(yield* equal(ctx, left.items[i]!, right.items[i]!, false, depth + 1))) return false;
    return true;
  }
  if (left.kind === 'set' && right.kind === 'set') {
    if (left.items.length !== right.items.length) return false;
    for (const item of left.items) if (!(yield* contains(ctx, right, item))) return false;
    return true;
  }
  if (left.kind === 'map' && right.kind === 'map') {
    if (left.entries.length !== right.entries.length) return false;
    for (const [key, value] of left.entries) {
      const entry = yield* findEntry(ctx, right, key);
      if (!entry || !(yield* equal(ctx, value, entry[1], false, depth + 1))) return false;
    }
    return true;
  }
  if (left.kind === 'entry' && right.kind === 'entry')
    return (
      (yield* equal(ctx, left.pair[0], right.pair[0], false, depth + 1)) &&
      (yield* equal(ctx, left.pair[1], right.pair[1], false, depth + 1))
    );
  return yield* ctx.equals(left, right);
}

function* findItem(
  ctx: NativeContext,
  items: readonly JavaValue[],
  value: JavaValue,
  reverse = false,
  depth = 0,
): JavaWork<number> {
  for (let n = 0; n < items.length; n++) {
    const i = reverse ? items.length - n - 1 : n;
    if (yield* equal(ctx, value, items[i]!, false, depth)) return i;
  }
  return -1;
}

/** `hashCode()` de qualquer valor; identidades usam a ordem de criação do primeiro pedido. */
export function* hashOf(ctx: NativeContext, value: JavaValue, depth = 0): JavaWork<number> {
  if (value === null) return 0;
  if (!reference(value)) return scalarHash(typeof value === 'bigint' ? 'long' : 'int', value);
  if (depth >= JAVA_LIMITS.frames) return exceed('hash estrutural');
  let hash = 0;
  switch (value.kind) {
    case 'string':
      yield* ctx.work(Math.ceil(value.value.length / 16));
      return stringHash(value.value);
    case 'box':
      return scalarHash(unboxed(value.type), value.scalar as Num | boolean);
    case 'enum':
      return stringHash(`${value.type}.${value.name}`);
    case 'list':
      hash = 1;
      for (const item of value.items) {
        yield* ctx.work(1);
        hash = (Math.imul(hash, 31) + (yield* hashOf(ctx, item, depth + 1))) | 0;
      }
      return hash;
    case 'set':
      for (const item of value.items) {
        yield* ctx.work(1);
        hash = (hash + (yield* hashOf(ctx, item, depth + 1))) | 0;
      }
      return hash;
    case 'map':
      for (const pair of value.entries) {
        yield* ctx.work(1);
        hash = (hash + (yield* pairHash(ctx, pair, depth + 1))) | 0;
      }
      return hash;
    case 'entry':
      return yield* pairHash(ctx, value.pair, depth + 1);
    default:
      return (yield* ctx.hash(value)) ?? ctx.identity(value);
  }
}

function* pairHash(ctx: NativeContext, [key, value]: JavaPair, depth: number): JavaWork<number> {
  return (yield* hashOf(ctx, key, depth)) ^ (yield* hashOf(ctx, value, depth));
}

/**
 * Endereço de uma chave no índice. Textos, wrappers, enums e identidades são exatos; `#` marca
 * colisões possíveis, que ainda passam por equals(), como no HashMap.
 */
function* address(ctx: NativeContext, key: JavaValue): JavaWork<unknown> {
  yield* ctx.work(1);
  if (!reference(key)) return 'null';
  if (key.kind === 'string') return 's' + key.value;
  if (key.kind === 'box') return key.type + ':' + (Object.is(key.scalar, -0) ? '-0' : String(key.scalar));
  if (key.kind === 'enum') return 'e' + key.type + '.' + key.name;
  if (key.kind === 'object' || key.kind === 'lambda') {
    const hash = yield* ctx.hash(key);
    return hash === undefined ? key : '#' + hash;
  }
  return ['list', 'set', 'map', 'entry'].includes(key.kind) ? '#' + (yield* hashOf(ctx, key)) : key;
}

const exact = (at: unknown) => typeof at !== 'string' || !at.startsWith('#');

function* search<T>(
  ctx: NativeContext,
  index: Map<unknown, T[]>,
  at: unknown,
  key: JavaValue,
  keyOf: (entry: T) => JavaValue,
): JavaWork<T | undefined> {
  for (const entry of index.get(at) ?? [])
    if (exact(at) || keyOf(entry) === key || (yield* equal(ctx, key, keyOf(entry)))) return entry;
  return undefined;
}

function link<T>(index: Map<unknown, T[]>, at: unknown, entry: T) {
  const chain = index.get(at);
  if (chain) chain.push(entry);
  else index.set(at, [entry]);
}

function unlink<T>(index: Map<unknown, T[]>, at: unknown, entry: T) {
  const chain = (index.get(at) ?? []).filter((other) => other !== entry);
  if (chain.length) index.set(at, chain);
  else index.delete(at);
}

function* indexOfMap(ctx: NativeContext, map: Mapped): JavaWork<Map<unknown, JavaPair[]>> {
  if (!map.index) {
    const index = new Map<unknown, JavaPair[]>();
    for (const entry of map.entries) link(index, yield* address(ctx, entry[0]), entry);
    map.index = index;
  }
  return map.index;
}

function* indexOfSet(ctx: NativeContext, set: Collection): JavaWork<Map<unknown, JavaValue[]>> {
  if (!set.index) {
    const index = new Map<unknown, JavaValue[]>();
    for (const item of set.items) link(index, yield* address(ctx, item), item);
    set.index = index;
  }
  return set.index;
}

const self = (item: JavaValue) => item;
const keyOfPair = (entry: JavaPair) => entry[0];

function* findEntry(ctx: NativeContext, map: Mapped, key: JavaValue): JavaWork<JavaPair | undefined> {
  return yield* search(ctx, yield* indexOfMap(ctx, map), yield* address(ctx, key), key, keyOfPair);
}

function* removeEntry(ctx: NativeContext, map: Mapped, entry: JavaPair): JavaWork<void> {
  unlink(yield* indexOfMap(ctx, map), yield* address(ctx, entry[0]), entry);
  map.entries.splice(map.entries.indexOf(entry), 1);
  map.mods = (map.mods ?? 0) + 1;
}

/** `contains` de qualquer coleção: hash em conjuntos e keySet, busca linear nas demais. */
function* contains(ctx: NativeContext, bag: Collection, value: JavaValue): JavaWork<boolean> {
  if (bag.kind !== 'set' || bag.source) {
    if (bag.source && bag.type.startsWith('Set<') && !bag.type.startsWith('Set<Map.Entry'))
      return (yield* findEntry(ctx, bag.source, value)) !== undefined;
    return (yield* findItem(ctx, bag.items, value)) >= 0;
  }
  const index = yield* indexOfSet(ctx, bag);
  return index.size > 0 && (yield* setMember(ctx, index, value)) !== undefined;
}

/** Elemento guardado que é igual a `value`; null guardado volta como texto vazio interno. */
function* setMember(ctx: NativeContext, index: Map<unknown, JavaValue[]>, value: JavaValue) {
  const at = yield* address(ctx, value);
  const found = yield* search(ctx, index, at, value, self);
  return found === undefined ? undefined : { at, found };
}

/** Visão viva do mapa: o array é refeito só depois de uma mudança estrutural. */
function mapView(
  map: Mapped,
  kind: 'set' | 'list',
  type: JavaType,
  select: (pair: JavaPair) => JavaValue,
): Collection {
  let version = -1;
  let items: JavaValue[] = [];
  return {
    kind,
    type,
    source: map,
    get items() {
      if (version !== (map.mods ?? 0)) {
        version = map.mods ?? 0;
        items = map.entries.map(select);
      }
      return items;
    },
    get mods() {
      return map.mods ?? 0;
    },
  };
}

function* ordering(ctx: NativeContext, comparator: JavaValue, a: JavaValue, b: JavaValue): JavaWork<number> {
  yield* ctx.work(1);
  if (comparator === null) {
    if ((typeof a === 'number' || typeof a === 'bigint') && typeof a === typeof b)
      return compareNumber(a, b as Num);
    if (reference(a) && a.kind === 'string' && reference(b) && b.kind === 'string')
      return compareText(a.value, b.value);
    if (reference(a) && a.kind === 'box' && reference(b) && b.kind === 'box' && a.type === b.type)
      return compareNumber(a.scalar as Num, b.scalar as Num);
  }
  return yield* ctx.compare(comparator, a, b);
}

/** Merge estável. Comparador e cópias avançam cooperativamente sem delegar callbacks ao host JavaScript. */
function* sorted(
  ctx: NativeContext,
  items: JavaValue[],
  start: number,
  end: number,
  comparator: JavaValue,
): JavaWork<void> {
  const count = end - start;
  if (count < 2) return;
  ctx.allocate(count * 2);
  yield* ctx.work(count);
  let from = items.slice(start, end);
  let into = new Array<JavaValue>(count);
  for (let width = 1; width < count; width *= 2) {
    for (let low = 0; low < count; low += width * 2) {
      const middle = Math.min(count, low + width);
      const stop = Math.min(count, low + width * 2);
      let l = low,
        r = middle;
      for (let i = low; i < stop; i++) {
        const takeLeft: boolean =
          r >= stop || (l < middle && (yield* ordering(ctx, comparator, from[l]!, from[r]!)) <= 0);
        into[i] = from[takeLeft ? l++ : r++]!;
        yield* ctx.work(1);
      }
    }
    [from, into] = [into, from];
  }
  for (let i = 0; i < count; i++) {
    yield* ctx.work(1);
    items[start + i] = from[i]!;
  }
}

function* binarySearch(
  ctx: NativeContext,
  items: JavaValue[],
  from: number,
  to: number,
  key: JavaValue,
  comparator: JavaValue,
): JavaWork<number> {
  let lo = from,
    hi = to - 1;
  while (lo <= hi) {
    const middle = (lo + hi) >>> 1;
    const difference = yield* ordering(ctx, comparator, items[middle]!, key);
    if (difference < 0) lo = middle + 1;
    else if (difference > 0) hi = middle - 1;
    else return middle;
  }
  return -(lo + 1);
}

export function* displayCollection(
  ctx: NativeContext,
  value: Collection | Mapped | Extract<JavaNative, { kind: 'entry' }>,
  ancestors = new Set<JavaValue>(),
): JavaWork<string> {
  if (value.kind === 'entry') {
    const [key, item] = value.pair;
    return (yield* ctx.text(key, 'Object')) + '=' + (yield* ctx.text(item, 'Object'));
  }
  if (ancestors.has(value)) return value.kind === 'map' ? '(this Map)' : '(this Collection)';
  if (ancestors.size >= JAVA_LIMITS.frames) return exceed('exibição de coleção');
  ancestors.add(value);
  function* entry(item: JavaValue): JavaWork<string> {
    yield* ctx.work(1);
    if (
      reference(item) &&
      (item.kind === 'map' || item.kind === 'list' || item.kind === 'set' || item.kind === 'queue')
    )
      return yield* displayCollection(ctx, item, ancestors);
    if (reference(item) && item.kind === 'entry')
      return (yield* entry(item.pair[0])) + '=' + (yield* entry(item.pair[1]));
    return yield* text(ctx, item, 'Object');
  }
  let result = value.kind === 'map' ? '{' : '[';
  if (value.kind === 'map') {
    for (const [index, [k, v]] of value.entries.entries()) {
      result += (index ? ', ' : '') + (yield* entry(k)) + '=' + (yield* entry(v));
      capText(result.length + 1);
    }
  } else {
    for (const [index, v] of value.items.entries()) {
      result += (index ? ', ' : '') + (yield* entry(v));
      capText(result.length + 1);
    }
  }
  ancestors.delete(value);
  return result + (value.kind === 'map' ? '}' : ']');
}

const initialValue = (type: JavaType): JavaValue =>
  type === 'long' ? 0n : type === 'boolean' ? false : primitive(type) ? 0 : null;

function range(ctx: NativeContext, from: number, to: number, length: number) {
  ascending(ctx, from, to);
  if (from < 0 || to > length) ctx.raise('ArrayIndexOutOfBoundsException', 'Intervalo fora do array.');
}

function* arrayMethod(
  ctx: NativeContext,
  name: string,
  args: JavaValue[],
  params: readonly JavaType[],
  result: JavaType,
): JavaWork<JavaValue> {
  const first = args[0] ?? null;
  const second = args[1] ?? null;
  if (name === 'deepEquals') return yield* equal(ctx, first, second, true);
  if (name === 'toString' && first === null) return ctx.intern('null');
  if (name === 'equals') {
    if (first === second) return true;
    if (first === null || second === null) return false;
    const left = arrayValue(ctx, first),
      right = arrayValue(ctx, second);
    if (left.items.length !== right.items.length) return false;
    for (let i = 0; i < left.items.length; i++)
      if (!(yield* equal(ctx, left.items[i]!, right.items[i]!))) return false;
    return true;
  }
  if (name === 'asList' || name === 'asList[]') {
    // A lista compartilha o array recebido: set() aparece nos dois.
    const items = name === 'asList' ? args : arrayValue(ctx, first).items;
    capItems(items.length);
    ctx.allocate(items.length + 1);
    return { kind: 'list', type: result, items, fixed: 'size' };
  }
  if (name === 'hashCode') {
    if (first === null) return 0;
    let hash = 1;
    for (const item of arrayValue(ctx, first).items) {
      yield* ctx.work(1);
      const scalar = !reference(item) && item !== null;
      const one = scalar ? scalarHash(elementOf(params[0]!)!, item) : yield* hashOf(ctx, item);
      hash = (Math.imul(hash, 31) + one) | 0;
    }
    return hash;
  }
  const array = arrayValue(ctx, first);
  const { items } = array;
  const element = elementOf(array.type)!;
  const length = items.length;
  const smaller = number(second);
  switch (name) {
    case 'sort': {
      const explicitRange = args.length >= 3;
      const start = explicitRange ? smaller : 0;
      const end = explicitRange ? number(args[2]!) : length;
      range(ctx, start, end, length);
      return (yield* sorted(ctx, items, start, end, (explicitRange ? args[3] : args[1]) ?? null)) ?? null;
    }
    case 'fill': {
      const explicitRange = args.length === 4;
      const start = explicitRange ? smaller : 0;
      const end = explicitRange ? number(args[2]!) : length;
      range(ctx, start, end, length);
      const value = explicitRange ? args[3]! : second;
      if (
        start < end &&
        !primitive(element) &&
        value !== null &&
        reference(value) &&
        !ctx.canStore(element, value)
      )
        ctx.raise('ArrayStoreException', `Objeto incompatível com ${element}.`);
      yield* ctx.work(end - start);
      for (let i = start; i < end; i++) items[i] = value;
      return null;
    }
    case 'copyOf':
    case 'copyOfRange': {
      const from = name === 'copyOf' ? 0 : smaller;
      const size = name === 'copyOf' ? smaller : number(args[2]!) - from;
      if (size < 0 && name === 'copyOf') ctx.raise('NegativeArraySizeException', 'Comprimento negativo.');
      if (size < 0) ctx.raise('IllegalArgumentException', 'Intervalo invertido.');
      if (from < 0 || from > length)
        ctx.raise('ArrayIndexOutOfBoundsException', 'Índice inicial fora do array.');
      capItems(size);
      yield* ctx.work(size);
      return ctx.makeArray(
        array.type,
        Array.from({ length: size }, (_, i) =>
          i + from < length ? items[i + from]! : initialValue(element),
        ),
      );
    }
    case 'binarySearch': {
      const explicitRange = args.length >= 4;
      const start = explicitRange ? smaller : 0;
      const end = explicitRange ? number(args[2]!) : length;
      range(ctx, start, end, length);
      const key = explicitRange ? args[3]! : second;
      return yield* binarySearch(ctx, items, start, end, key, (explicitRange ? args[4] : args[2]) ?? null);
    }
    case 'toString': {
      let out = '[';
      for (let i = 0; i < length; i++) {
        yield* ctx.work(1);
        out += (i ? ', ' : '') + (yield* text(ctx, items[i]!, element));
        capText(out.length + 1);
      }
      return ctx.makeString(out + ']');
    }
    default:
      return missing(`Arrays.${name}`);
  }
}

function* objectsMethod(ctx: NativeContext, name: string, args: JavaValue[]): JavaWork<JavaValue> {
  const first = args[0] ?? null,
    second = args[1] ?? null;
  switch (name) {
    case 'equals':
      return yield* equal(ctx, first, second);
    case 'deepEquals':
      return yield* equal(ctx, first, second, true);
    case 'hash':
    case 'hash[]': {
      const items = name === 'hash' ? args : first === null ? [] : arrayValue(ctx, first).items;
      let hash = 1;
      for (const item of items) hash = (Math.imul(hash, 31) + (yield* hashOf(ctx, item))) | 0;
      return first === null && name === 'hash[]' ? 0 : hash;
    }
    case 'hashCode':
      return yield* hashOf(ctx, first);
    case 'isNull':
      return first === null;
    case 'nonNull':
      return first !== null;
    case 'requireNonNull':
      return first === null
        ? ctx.raise(
            'NullPointerException',
            second === null ? 'Referência nula.' : textValue(ctx, second).value,
          )
        : first;
    case 'toString': {
      if (first === null && args.length > 1) return second;
      if (reference(first) && first.kind === 'string') return first;
      return ctx.makeString(yield* text(ctx, first, 'Object'));
    }
    default:
      return missing(`Objects.${name}`);
  }
}

function grow(ctx: NativeContext, current: number, count = 1) {
  capItems(current + count);
  ctx.allocate(count);
}

function* put(ctx: NativeContext, map: Mapped, key: JavaValue, item: JavaValue): JavaWork<JavaValue> {
  const index = yield* indexOfMap(ctx, map);
  const at = yield* address(ctx, key);
  const entry = yield* search(ctx, index, at, key, keyOfPair);
  if (!entry) {
    capItems(map.entries.length + 1);
    ctx.allocate(2);
    const added: JavaPair = [key, item];
    map.entries.push(added);
    link(index, at, added);
    map.mods = (map.mods ?? 0) + 1;
    return null;
  }
  const old = entry[1];
  entry[1] = item;
  return old;
}

const immutable = (ctx: NativeContext): never =>
  ctx.raise('UnsupportedOperationException', 'Esta coleção não aceita a alteração.');
const mapChanges = new Set(['put', 'putAll', 'putIfAbsent', 'remove', 'replace', 'clear']);

function* mapMethod(ctx: NativeContext, map: Mapped, name: string, args: JavaValue[]): JavaWork<JavaValue> {
  const first = args[0] ?? null,
    second = args[1] ?? null,
    third = args[2] ?? null;
  const { entries } = map;
  if (map.fixed && mapChanges.has(name)) immutable(ctx);
  const [key = 'Object', value = 'Object'] = typeArguments(map.type);
  switch (name) {
    case 'keySet':
      return mapView(map, 'set', `Set<${key}>`, (pair) => pair[0]);
    case 'values':
      return mapView(map, 'list', `Collection<${value}>`, (pair) => pair[1]);
    case 'entrySet': {
      const type = `Map.Entry<${key},${value}>`;
      return mapView(map, 'set', `Set<${type}>`, (pair) => ({ kind: 'entry', type, pair }));
    }
    case 'hashCode':
      return yield* hashOf(ctx, map);
    case 'size':
      return entries.length;
    case 'isEmpty':
      return entries.length === 0;
    case 'clear':
      yield* ctx.work(entries.length);
      entries.length = 0;
      map.index = undefined;
      map.mods = (map.mods ?? 0) + 1;
      return null;
    case 'toString':
      return ctx.makeString(yield* displayCollection(ctx, map));
    case 'equals':
      return yield* equal(ctx, map, first);
    case 'containsValue':
      for (const [, value] of entries) if (yield* equal(ctx, first, value)) return true;
      return false;
    case 'put':
      return yield* put(ctx, map, first, second);
    case 'putAll': {
      const source = mapValue(ctx, first);
      if (map !== source) for (const [key, value] of source.entries) yield* put(ctx, map, key, value);
      return null;
    }
  }
  const entry = yield* findEntry(ctx, map, first);
  switch (name) {
    case 'containsKey':
      return entry !== undefined;
    case 'get':
      return entry?.[1] ?? null;
    case 'getOrDefault':
      return entry ? entry[1] : second;
    case 'putIfAbsent': {
      if (!entry) return yield* put(ctx, map, first, second);
      const previous = entry[1];
      if (previous === null) entry[1] = second;
      return previous;
    }
    case 'remove': {
      if (!entry) return args.length === 2 ? false : null;
      if (args.length === 2 && !(yield* equal(ctx, entry[1], second))) return false;
      yield* removeEntry(ctx, map, entry);
      return args.length === 2 ? true : entry[1];
    }
    case 'replace': {
      if (!entry) return args.length === 3 ? false : null;
      if (args.length === 3) {
        if (!(yield* equal(ctx, entry[1], second))) return false;
        entry[1] = third;
        return true;
      }
      const previous = entry[1];
      entry[1] = second;
      return previous;
    }
    default:
      return missing(`${map.type}.${name}`);
  }
}

function* upward(ctx: NativeContext, queue: Collection, index: number): JavaWork<void> {
  const { items } = queue;
  const comparator = queue.comparator ?? null;
  while (index > 0) {
    const parent = (index - 1) >>> 1;
    if ((yield* ordering(ctx, comparator, items[index]!, items[parent]!)) >= 0) return;
    [items[parent], items[index]] = [items[index]!, items[parent]!];
    index = parent;
  }
}

function* downward(ctx: NativeContext, queue: Collection, index: number): JavaWork<void> {
  const { items } = queue;
  const comparator = queue.comparator ?? null;
  while (index * 2 + 1 < items.length) {
    let child = index * 2 + 1;
    if (child + 1 < items.length && (yield* ordering(ctx, comparator, items[child]!, items[child + 1]!)) > 0)
      child++;
    if ((yield* ordering(ctx, comparator, items[index]!, items[child]!)) <= 0) return;
    [items[child], items[index]] = [items[index]!, items[child]!];
    index = child;
  }
}

function* addItem(
  ctx: NativeContext,
  bag: Collection,
  item: JavaValue,
  position?: number,
): JavaWork<boolean> {
  const { items } = bag;
  if (bag.kind === 'queue' && item === null) ctx.raise('NullPointerException', 'Filas não aceitam null.');
  if (bag.kind === 'set') {
    const index = yield* indexOfSet(ctx, bag);
    const at = yield* address(ctx, item);
    if ((yield* search(ctx, index, at, item, self)) !== undefined) return false;
    capItems(items.length + 1);
    link(index, at, item);
  }
  grow(ctx, items.length);
  bag.mods = (bag.mods ?? 0) + 1;
  if (rawType(bag.type) === 'PriorityQueue') {
    if (!items.length && (bag.comparator ?? null) === null) {
      const builtinComparable = reference(item) && (item.kind === 'string' || item.kind === 'box');
      if (!builtinComparable && !ctx.canStore('Comparable', item))
        ctx.raise('ClassCastException', 'Elemento sem ordenação natural.');
    }
    items.push(item);
    yield* upward(ctx, bag, items.length - 1);
  } else if (position === undefined || position === items.length) items.push(item);
  else {
    yield* ctx.work(items.length - position);
    items.splice(position, 0, item);
  }
  return true;
}

function* removeItem(ctx: NativeContext, bag: Collection, index: number): JavaWork<JavaValue> {
  const { items } = bag;
  const removed = items[index]!;
  bag.mods = (bag.mods ?? 0) + 1;
  if (bag.kind === 'set') unlink(yield* indexOfSet(ctx, bag), yield* address(ctx, removed), removed);
  if (rawType(bag.type) === 'PriorityQueue') {
    const moved = items.pop()!;
    if (index < items.length) {
      items[index] = moved;
      yield* downward(ctx, bag, index);
      if (items[index] === moved) yield* upward(ctx, bag, index);
    }
  } else {
    yield* ctx.work(items.length - index);
    items.splice(index, 1);
  }
  return removed;
}

function* endItem(
  ctx: NativeContext,
  bag: Collection,
  last: boolean,
  remove: boolean,
  strict: boolean,
): JavaWork<JavaValue> {
  if (!bag.items.length) return strict ? ctx.raise('NoSuchElementException', 'Fila vazia.') : null;
  const index = last ? bag.items.length - 1 : 0;
  return remove ? yield* removeItem(ctx, bag, index) : bag.items[index]!;
}

const bagChanges = new Set(
  'add addAll addFirst addLast clear offer offerFirst offerLast poll pollFirst pollLast pop push remove removeFirst removeFirstOccurrence removeLast removeLastOccurrence set sort'.split(
    ' ',
  ),
);

function* collectionMethod(
  ctx: NativeContext,
  bag: Collection,
  name: string,
  args: JavaValue[],
  params: readonly JavaType[],
): JavaWork<JavaValue> {
  const { items } = bag;
  const first = args[0] ?? null;
  if (bagChanges.has(name)) {
    if (bag.source) {
      if (name === 'clear') return yield* mapMethod(ctx, bag.source, 'clear', []);
      if (name !== 'remove') immutable(ctx);
      const at = (yield* contains(ctx, bag, first)) ? yield* findItem(ctx, items, first) : -1;
      if (at >= 0) yield* removeEntry(ctx, bag.source, bag.source.entries[at]!);
      return at >= 0;
    }
    if (bag.fixed === 'all' || (bag.fixed && name !== 'set' && name !== 'sort')) immutable(ctx);
  }
  switch (name) {
    case 'hashCode':
      return yield* hashOf(ctx, bag);
    case 'size':
      return items.length;
    case 'isEmpty':
      return items.length === 0;
    case 'clear':
      yield* ctx.work(items.length);
      items.length = 0;
      bag.index = undefined;
      bag.mods = (bag.mods ?? 0) + 1;
      return null;
    case 'equals':
      return yield* equal(ctx, bag, first);
    case 'toString':
      return ctx.makeString(yield* displayCollection(ctx, bag));
    case 'toArray':
      yield* ctx.work(items.length);
      return ctx.makeArray('Object[]', [...items]);
    case 'contains':
      return yield* contains(ctx, bag, first);
    case 'containsAll':
      for (const value of collectionValue(ctx, first).items)
        if (!(yield* contains(ctx, bag, value))) return false;
      return true;
    case 'indexOf':
    case 'lastIndexOf':
      return yield* findItem(ctx, items, first, name === 'lastIndexOf');
    case 'get':
      return items[position(ctx, number(first), items.length)]!;
    case 'set': {
      const index = position(ctx, number(first), items.length);
      const previous = items[index]!;
      items[index] = args[1]!;
      return previous;
    }
    case 'add':
      if (args.length === 2) {
        yield* addItem(ctx, bag, args[1]!, position(ctx, number(first), items.length, true));
        return null;
      }
      return yield* addItem(ctx, bag, first);
    case 'addAll': {
      const indexed = args.length === 2;
      const offset = indexed ? position(ctx, number(first), items.length, true) : items.length;
      const source = collectionValue(ctx, indexed ? args[1]! : first);
      const copy = source.items.slice();
      yield* ctx.work(copy.length);
      let changed = false;
      for (let i = 0; i < copy.length; i++)
        if (yield* addItem(ctx, bag, copy[i]!, offset + i)) changed = true;
      return changed;
    }
    case 'push':
    case 'addFirst':
      yield* addItem(ctx, bag, first, 0);
      return null;
    case 'addLast':
      yield* addItem(ctx, bag, first);
      return null;
    case 'offer':
    case 'offerLast':
      return yield* addItem(ctx, bag, first);
    case 'offerFirst':
      return yield* addItem(ctx, bag, first, 0);
    case 'pop':
    case 'removeFirst':
      return yield* endItem(ctx, bag, false, true, true);
    case 'removeLast':
      return yield* endItem(ctx, bag, true, true, true);
    case 'poll':
    case 'pollFirst':
      return yield* endItem(ctx, bag, false, true, false);
    case 'pollLast':
      return yield* endItem(ctx, bag, true, true, false);
    case 'element':
    case 'getFirst':
      return yield* endItem(ctx, bag, false, false, true);
    case 'getLast':
      return yield* endItem(ctx, bag, true, false, true);
    case 'peek':
    case 'peekFirst':
      return yield* endItem(ctx, bag, false, false, false);
    case 'peekLast':
      return yield* endItem(ctx, bag, true, false, false);
    case 'remove':
    case 'removeFirstOccurrence':
    case 'removeLastOccurrence': {
      if (!args.length) return yield* endItem(ctx, bag, false, true, true);
      if (params[0] === 'int') return yield* removeItem(ctx, bag, position(ctx, number(first), items.length));
      let index: number;
      if (bag.kind === 'set') {
        const member = yield* setMember(ctx, yield* indexOfSet(ctx, bag), first);
        if (!member) return false;
        index = items.indexOf(member.found);
      } else index = yield* findItem(ctx, items, first, name === 'removeLastOccurrence');
      if (index < 0) return false;
      yield* removeItem(ctx, bag, index);
      return true;
    }
    case 'sort':
      yield* sorted(ctx, items, 0, items.length, first);
      bag.mods = (bag.mods ?? 0) + 1;
      return null;
    default:
      return missing(`${bag.type}.${name}`);
  }
}

function throwable(type: string): boolean {
  return (
    type === 'Throwable' ||
    (Object.hasOwn(libraryParents, type) && (libraryParents[type] ?? []).some(throwable))
  );
}

/** List.of, Set.of e Map.of: imutáveis, sem null e sem repetição de chave. */
function* factory(
  ctx: NativeContext,
  owner: string,
  type: JavaType,
  values: JavaValue[],
): JavaWork<JavaValue> {
  for (const value of values) nonNull(ctx, value);
  capItems(values.length);
  yield* ctx.work(values.length);
  ctx.allocate(values.length + 1);
  if (owner === 'List') return { kind: 'list', type, items: [...values], fixed: 'all' };
  if (owner === 'Set') {
    const set: Collection = { kind: 'set', type, items: [] };
    for (const value of values)
      if (!(yield* addItem(ctx, set, value))) ctx.raise('IllegalArgumentException', 'Elemento repetido.');
    set.fixed = 'all';
    return set;
  }
  const map: Mapped = { kind: 'map', type, entries: [] };
  for (let i = 0; i < values.length; i += 2) {
    yield* put(ctx, map, values[i]!, values[i + 1]!);
    if (map.entries.length !== i / 2 + 1) ctx.raise('IllegalArgumentException', 'Chave repetida.');
  }
  map.fixed = true;
  return map;
}

export function* invokeNative(
  ctx: NativeContext,
  owner: JavaType,
  name: string,
  receiver: JavaValue,
  args: JavaValue[],
  params: readonly JavaType[],
  result: JavaType,
): JavaWork<JavaValue> {
  const type = rawType(owner);
  if (type === 'Math') return math(ctx, name, args, params, result);
  if (type === 'Arrays') return yield* arrayMethod(ctx, name, args, params, result);
  if (type === 'Objects') return yield* objectsMethod(ctx, name, args);
  if (name === 'of' || name === 'of[]')
    return yield* factory(ctx, type, result, name === 'of' ? args : arrayValue(ctx, args[0]!).items);
  const actual = reference(receiver) ? rawType(receiver.type) : type;
  if (unbox.has(actual)) return yield* wrapperMethod(ctx, actual, name, receiver, args, params, result);
  if (actual === 'String') return yield* stringMethod(ctx, receiver, name, args, params);
  const target = nonNull(ctx, receiver);
  if (reference(target)) {
    if (target.kind === 'builder') return yield* builderMethod(ctx, target, name, args, params);
    if (target.kind === 'map') return yield* mapMethod(ctx, target, name, args);
    if (target.kind === 'list' || target.kind === 'set' || target.kind === 'queue')
      return yield* collectionMethod(ctx, target, name, args, params);
    if (target.kind === 'exception' && name === 'getMessage') return target.message;
    if (target.kind === 'object' && name === 'getMessage') return target.message ?? null;
    if (target.kind === 'enum' && name === 'name') return ctx.intern(target.name);
    if (target.kind === 'entry' && name === 'getKey') return target.pair[0];
    if (target.kind === 'entry' && name === 'getValue') return target.pair[1];
    if (target.kind === 'stream' && (name === 'print' || name === 'println')) {
      const first = args[0] ?? null;
      const param = params[0];
      if (param === 'char[]' && first === null) nonNull(ctx, first);
      if (param === 'char[]' || !param)
        yield* ctx.print(ctx.makeString(param ? yield* text(ctx, first, param) : ''), 'String');
      else yield* ctx.print(first, param);
      return null;
    }
  }
  if (name === 'equals') return yield* equal(ctx, target, args[0] ?? null);
  if (name === 'toString') return ctx.makeString(yield* ctx.text(target, 'Object'));
  if (name === 'hashCode') return yield* hashOf(ctx, target);
  if (type === 'Comparable' && name === 'compareTo')
    return yield* ordering(ctx, null, target, args[0] ?? null);
  if (type === 'Comparator' && name === 'compare')
    return yield* ordering(ctx, target, args[0] ?? null, args[1] ?? null);
  return missing(`${owner}.${name}`);
}

export function* constructNative(
  ctx: NativeContext,
  type: JavaType,
  args: JavaValue[],
  params: readonly JavaType[],
): JavaWork<JavaValue> {
  const owner = rawType(type);
  const first = args[0] ?? null;
  if (owner === 'Object') {
    ctx.allocate(1);
    return { kind: 'object', type: 'Object', fields: new Map() };
  }
  if (owner === 'String') {
    let source = '';
    if (params[0] === 'char[]')
      source = yield* chars(
        ctx,
        arrayValue(ctx, first),
        args.length === 1 ? 0 : number(args[1]!),
        args.length === 1 ? null : number(args[2]!),
      );
    else if (params[0] === 'String') source = textValue(ctx, first).value;
    else if (params[0] === 'StringBuilder') {
      const builder = nonNull(ctx, first);
      if (reference(builder) && builder.kind === 'builder') source = builder.text;
      else ctx.raise('ClassCastException', 'Esperava StringBuilder.');
    }
    yield* ctx.work(source.length);
    return ctx.makeString(source);
  }
  if (owner === 'StringBuilder') {
    const contents = params[0] === 'String' ? textValue(ctx, first).value : '';
    const capacity = params[0] === 'int' ? number(first) : contents.length;
    if (capacity < 0) ctx.raise('NegativeArraySizeException', 'Capacidade negativa.');
    capText(capacity);
    ctx.allocate(1 + capacity);
    return { kind: 'builder', type, text: contents };
  }
  if (throwable(owner)) {
    ctx.allocate(1);
    return { kind: 'exception', type, message: first === null ? null : textValue(ctx, first) };
  }
  const wrapper = unbox.get(owner);
  if (wrapper) {
    const value =
      params[0] === 'String'
        ? yield* parseWrapper(ctx, wrapper, first, 10)
        : owner === 'Float' && params[0] === 'double'
          ? Math.fround(number(first))
          : first;
    return boxNative(ctx, owner, value, false);
  }
  const family = collectionFamily(type);
  if (family === 'map' || family === 'list' || family === 'set' || family === 'queue') {
    if (params[0] === 'int') {
      const capacity = number(first);
      if ((capacity < 0 && owner !== 'ArrayDeque') || (capacity === 0 && owner === 'PriorityQueue'))
        ctx.raise('IllegalArgumentException', 'Capacidade inválida.');
      capItems(capacity);
      ctx.allocate(Math.max(0, capacity));
    }
    ctx.allocate(1);
    if (family === 'map') {
      const map: Mapped = { kind: 'map', type, entries: [] };
      if (params[0] && rawType(params[0]) === 'Map') {
        for (const [key, value] of mapValue(ctx, first).entries) yield* put(ctx, map, key, value);
      }
      return map;
    }
    const sourceType = params[0] ? rawType(params[0]) : undefined;
    const source =
      sourceType === 'Collection' || sourceType === 'PriorityQueue' ? collectionValue(ctx, first) : undefined;
    let comparator: JavaValue = null;
    if (owner === 'PriorityQueue') {
      comparator = source?.comparator ?? (sourceType === 'Comparator' ? first : (args[1] ?? null));
    }
    const bag: Collection = { kind: family, type, items: [], ...(comparator === null ? {} : { comparator }) };
    if (source) for (const item of source.items) yield* addItem(ctx, bag, item);
    return bag;
  }
  return missing(`new ${type}`);
}
