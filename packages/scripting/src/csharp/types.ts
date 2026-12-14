import { reject, type Site } from '../java/syntax';
import type { Expr } from './syntax';

export const integerTypes: Readonly<Record<string, readonly [bits: number, signed: boolean]>> = {
  sbyte: [8, true],
  byte: [8, false],
  short: [16, true],
  ushort: [16, false],
  char: [16, false],
  int: [32, true],
  uint: [32, false],
  long: [64, true],
  ulong: [64, false],
};
export type Scalar = null | boolean | bigint | number | string;
export const integer = (type: string) => Object.hasOwn(integerTypes, type);
export const floating = (type: string) => type === 'float' || type === 'double';
export const numeric = (type: string) => integer(type) || floating(type);
export const neededType = (type: string) => (type.endsWith('?') ? type.slice(0, -1) : type);
export const component = (type: string) =>
  /\[,*\]$/.test(type) ? type.slice(0, type.lastIndexOf('[')) : undefined;
export const rank = (type: string) =>
  component(type) === undefined ? 0 : type.length - type.lastIndexOf('[') - 1;
export const head = (type: string) => type.split('<', 1)[0]!;
export function genericArgs(type: string): string[] {
  const open = type.indexOf('<');
  if (open < 0) return [];
  let depth = 0,
    start = open + 1;
  const args: string[] = [];
  for (let i = start; i < type.length; i++) {
    const char = type[i];
    if (char === '<' || char === '[') depth++;
    if ((char === ',' || char === '>') && depth === 0) {
      args.push(type.slice(start, i));
      if (char === '>') break;
      start = i + 1;
    }
    if (char === '>' || char === ']') depth--;
  }
  return args;
}
export const families: Readonly<Record<string, number>> = {
  List: 1,
  Dictionary: 2,
  HashSet: 1,
  Queue: 1,
  Stack: 1,
  PriorityQueue: 2,
  IEnumerable: 1,
  KeyCollection: 2,
  ValueCollection: 2,
  Comparer: 1,
  Predicate: 1,
  Comparison: 1,
  Func: -1,
  Action: -1,
};
/** Exceções da biblioteca e a base direta usada por catch. SystemException não aparece no perfil. */
export const exceptionBase: Readonly<Record<string, string | undefined>> = {
  Exception: undefined,
  ArithmeticException: 'Exception',
  DivideByZeroException: 'ArithmeticException',
  OverflowException: 'ArithmeticException',
  NullReferenceException: 'Exception',
  IndexOutOfRangeException: 'Exception',
  ArrayTypeMismatchException: 'Exception',
  ArgumentException: 'Exception',
  ArgumentNullException: 'ArgumentException',
  ArgumentOutOfRangeException: 'ArgumentException',
  InvalidOperationException: 'Exception',
  NotSupportedException: 'Exception',
  NotImplementedException: 'Exception',
  FormatException: 'Exception',
  InvalidCastException: 'Exception',
  KeyNotFoundException: 'Exception',
};
const aliases: Readonly<Record<string, string>> = {
  Boolean: 'bool',
  SByte: 'sbyte',
  Byte: 'byte',
  Int16: 'short',
  UInt16: 'ushort',
  Int32: 'int',
  UInt32: 'uint',
  Int64: 'long',
  UInt64: 'ulong',
  Single: 'float',
  Double: 'double',
  Char: 'char',
  String: 'string',
  Object: 'object',
  Void: 'void',
};
export function normalized(type: string): string {
  const array = component(type);
  if (array) return normalized(array) + type.slice(array.length);
  if (type.endsWith('?')) return normalized(neededType(type)) + '?';
  const name = head(type);
  const short = name.startsWith('System.Collections.Generic.')
    ? name.slice('System.Collections.Generic.'.length)
    : name.startsWith('System.')
      ? name.slice('System.'.length)
      : name;
  const base = Object.hasOwn(aliases, short) ? aliases[short]! : short;
  return type.includes('<') ? base + '<' + genericArgs(type).map(normalized).join(',') + '>' : base;
}
export function javaToCSharp(type: string, generic = false): string {
  const array = component(type);
  if (array) return javaToCSharp(array, generic) + type.slice(array.length);
  const name = head(type),
    args = genericArgs(type);
  if (args.length)
    return (
      (name === 'Map' ? 'Dictionary' : name === 'Set' ? 'HashSet' : name) +
      '<' +
      args.map((arg) => javaToCSharp(arg, true)).join(',') +
      '>'
    );
  const wrapper: Record<string, string> = {
    Integer: 'int',
    Long: 'long',
    Double: 'double',
    Boolean: 'bool',
    Float: 'float',
    Short: 'short',
    Byte: 'sbyte',
    Character: 'char',
  };
  if (wrapper[type]) return wrapper[type] + (generic ? '' : '?');
  return type === 'String' ? 'string' : type === 'Object' ? 'object' : type === 'boolean' ? 'bool' : type;
}

const generic = 'System.Collections.Generic.';
const namespaces: Readonly<Record<string, string>> = {
  List: generic,
  Dictionary: generic,
  HashSet: generic,
  Queue: generic,
  Stack: generic,
  PriorityQueue: generic,
  KeyValuePair: generic,
  IEnumerable: generic,
  IComparer: generic,
  KeyNotFoundException: generic,
};
const systemName = (type: string) => Object.keys(aliases).find((name) => aliases[name] === type);
/** Nome curto em tempo de execução, como `Type.Name`. */
export function shortName(type: string): string {
  const array = component(type);
  if (array) return shortName(array) + type.slice(array.length);
  if (type.endsWith('?')) return 'Nullable`1';
  const args = genericArgs(type);
  return (systemName(head(type)) ?? head(type)) + (args.length ? `\`${args.length}` : '');
}
/** Nome completo em tempo de execução, como `Type.ToString()`. */
export function fullName(type: string): string {
  const array = component(type);
  if (array) return fullName(array) + type.slice(array.length);
  if (type.endsWith('?')) return `System.Nullable\`1[${fullName(neededType(type))}]`;
  const root = head(type),
    args = genericArgs(type);
  const system =
    systemName(root) ||
    Object.hasOwn(exceptionBase, root) ||
    ['Func', 'Action', 'Predicate', 'Comparison', 'IComparable', 'IEquatable'].includes(root);
  const space = Object.hasOwn(namespaces, root) ? namespaces[root] : system ? 'System.' : '';
  return space + shortName(type) + (args.length ? `[${args.map(fullName).join(',')}]` : '');
}

/** Texto padrão de um número real no .NET 8 com cultura invariante. */
export function realText(value: number, type: string): string {
  if (Number.isNaN(value)) return 'NaN';
  if (!Number.isFinite(value)) return value > 0 ? 'Infinity' : '-Infinity';
  if (value === 0) return Object.is(value, -0) ? '-0' : '0';
  let shortest = value.toExponential();
  if (type === 'float')
    for (let digits = 0; digits < 9; digits++) {
      shortest = value.toExponential(digits);
      if (Math.fround(Number(shortest)) === value) break;
    }
  const [, sign, lead, rest = '', power] = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(shortest)!;
  const digits = (lead + rest).replace(/0+$/, ''),
    point = Number(power) + 1;
  if (point > (type === 'float' ? 9 : 17) || point < -3) {
    const exponent = String(Math.abs(point - 1)).padStart(2, '0');
    return `${sign}${digits[0]}${digits.length > 1 ? '.' + digits.slice(1) : ''}E${point > 0 ? '+' : '-'}${exponent}`;
  }
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`;
  return digits.length <= point
    ? sign + digits.padEnd(point, '0')
    : `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

export const fits = (value: bigint, type: string) => {
  const [bits, signed] = integerTypes[type]!;
  const limit = 1n << BigInt(signed ? bits - 1 : bits);
  return value >= (signed ? -limit : 0n) && value < limit;
};
export function wrap(value: bigint, type: string): bigint {
  const [bits, signed] = integerTypes[type]!;
  return signed ? BigInt.asIntN(bits, value) : BigInt.asUintN(bits, value);
}
const implicit: Record<string, string[]> = {
  sbyte: ['short', 'int', 'long', 'float', 'double'],
  byte: ['short', 'ushort', 'int', 'uint', 'long', 'ulong', 'float', 'double'],
  short: ['int', 'long', 'float', 'double'],
  ushort: ['int', 'uint', 'long', 'ulong', 'float', 'double'],
  char: ['ushort', 'int', 'uint', 'long', 'ulong', 'float', 'double'],
  int: ['long', 'float', 'double'],
  uint: ['long', 'ulong', 'float', 'double'],
  long: ['float', 'double'],
  ulong: ['float', 'double'],
  float: ['double'],
};
export function implicitNumber(from: string, to: string, value: Scalar | undefined): boolean {
  if (from === to || implicit[from]?.includes(to)) return true;
  if (typeof value !== 'bigint' || !integer(to)) return false;
  return (
    ((from === 'int' && ['sbyte', 'byte', 'short', 'ushort', 'uint', 'ulong'].includes(to)) ||
      (from === 'long' && to === 'ulong')) &&
    fits(value, to)
  );
}
export function promote(a: string, b: string, site: Site, left?: Scalar, right?: Scalar): string {
  if (a === 'double' || b === 'double') return 'double';
  if (a === 'float' || b === 'float') return 'float';
  if (a === 'ulong' || b === 'ulong') {
    const other = a === 'ulong' ? b : a,
      value = a === 'ulong' ? right : left;
    if (['sbyte', 'short', 'int', 'long'].includes(other) && !implicitNumber(other, 'ulong', value))
      return reject(site, 'ulong não combina implicitamente com este tipo assinado.');
    return 'ulong';
  }
  if (a === 'long' || b === 'long') return 'long';
  if (a === 'uint' || b === 'uint') {
    const other = a === 'uint' ? b : a,
      value = a === 'uint' ? right : left;
    return ['sbyte', 'short', 'int'].includes(other) && !implicitNumber(other, 'uint', value)
      ? 'long'
      : 'uint';
  }
  return 'int';
}
export const unaryNumber = (type: string) => (integer(type) && integerTypes[type]![0] < 32 ? 'int' : type);

export function quoted(raw: string, site: Site) {
  let result = '';
  const escapes: Record<string, string> = {
    '0': '\0',
    a: '\x07',
    b: '\b',
    f: '\f',
    n: '\n',
    r: '\r',
    t: '\t',
    v: '\v',
    '\\': '\\',
    '"': '"',
    "'": "'",
  };
  for (let i = 1; i < raw.length - 1; i++) {
    const ch = raw[i]!;
    if (ch !== '\\') {
      result += ch;
      continue;
    }
    const code = raw[++i]!;
    if (Object.hasOwn(escapes, code)) {
      result += escapes[code];
      continue;
    }
    const pattern =
      code === 'u' ? /^[\da-f]{4}/i : code === 'U' ? /^[\da-f]{8}/i : code === 'x' ? /^[\da-f]{1,4}/i : null;
    const hex = pattern?.exec(raw.slice(i + 1, -1))?.[0];
    if (!hex) return reject(site, 'Sequência de escape C# inválida.');
    const number = Number.parseInt(hex, 16);
    if (number > 0x10ffff) return reject(site, 'Ponto de código C# inválido.');
    result += String.fromCodePoint(number);
    i += hex.length;
  }
  return result;
}
export function literal(node: Extract<Expr, { tag: 'literal' }>): { type: string; value: Scalar } {
  const { literal: kind, raw } = node;
  if (kind === 'null') return { type: 'null', value: null };
  if (kind === 'bool') return { type: 'bool', value: raw === 'true' };
  if (kind === 'string' || kind === 'char') {
    const value = quoted(raw, node);
    if (kind === 'char' && value.length !== 1) return reject(node, 'Literal char exige uma unidade UTF-16.');
    return kind === 'char' ? { type: 'char', value: BigInt(value.charCodeAt(0)) } : { type: 'string', value };
  }
  const text = raw.replaceAll('_', '');
  if (kind === 'real') {
    if (/[mM]$/.test(text)) return reject(node, 'decimal fica fora do perfil C#.', 'unsupported');
    const type = /[fF]$/.test(text) ? 'float' : 'double';
    const n = Number(text.replace(/[fFdD]$/, '')),
      value = type === 'float' ? Math.fround(n) : n;
    if (!Number.isFinite(value)) reject(node, 'Literal fora do intervalo real C#.');
    return { type, value };
  }
  const suffix = /[uUlL]+$/.exec(text)?.[0]?.toLowerCase() ?? '';
  let value: bigint;
  try {
    value = BigInt(text.slice(0, text.length - suffix.length));
  } catch {
    return reject(node, 'Literal inteiro C# inválido.');
  }
  const candidates =
    suffix.length === 2
      ? ['ulong']
      : suffix === 'u'
        ? ['uint', 'ulong']
        : suffix === 'l'
          ? ['long', 'ulong']
          : ['int', 'uint', 'long', 'ulong'];
  const type = candidates.find((candidate) => fits(value, candidate));
  if (!type) return reject(node, 'Literal inteiro C# grande demais.');
  return { type, value };
}

export function calc(
  op: string,
  a: number | bigint,
  b: number | bigint,
  type: string,
  check: boolean,
  fail: (name: string, message: string) => never,
): Scalar {
  if (op === '==') return a === b;
  if (op === '!=') return a !== b;
  if (op === '<') return a < b;
  if (op === '>') return a > b;
  if (op === '<=') return a <= b;
  if (op === '>=') return a >= b;
  if (integer(type)) {
    const x = BigInt(a),
      y = BigInt(b),
      bits = integerTypes[type]![0],
      count = y & BigInt(bits - 1);
    if ((op === '/' || op === '%') && y === 0n)
      return fail('DivideByZeroException', 'Divisão inteira por zero.');
    if (op === '/' && integerTypes[type]![1] && x === -(1n << BigInt(bits - 1)) && y === -1n)
      return fail('OverflowException', 'Estouro na divisão inteira.');
    let v: bigint;
    switch (op) {
      case '+':
        v = x + y;
        break;
      case '-':
        v = x - y;
        break;
      case '*':
        v = x * y;
        break;
      case '/':
        v = x / y;
        break;
      case '%':
        v = x % y;
        break;
      case '&':
        v = x & y;
        break;
      case '|':
        v = x | y;
        break;
      case '^':
        v = x ^ y;
        break;
      case '<<':
        v = x << count;
        break;
      case '>>':
        v = x >> count;
        break;
      case '>>>':
        v = BigInt.asUintN(bits, x) >> count;
        break;
      default:
        throw new Error('Operador C# interno inválido.');
    }
    if (check && ['+', '-', '*'].includes(op) && !fits(v, type))
      return fail('OverflowException', 'Estouro aritmético C# em checked.');
    return wrap(v, type);
  }
  const x = Number(a),
    y = Number(b);
  let result: number;
  switch (op) {
    case '+':
      result = x + y;
      break;
    case '-':
      result = x - y;
      break;
    case '*':
      result = x * y;
      break;
    case '/':
      result = x / y;
      break;
    case '%':
      result = x % y;
      break;
    default:
      throw new Error('Operador real C# interno inválido.');
  }
  return type === 'float' ? Math.fround(result) : result;
}
