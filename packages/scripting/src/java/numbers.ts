import { reject, type Expression, type JavaType, type Site } from './syntax';

export const numericTypes = ['byte', 'short', 'char', 'int', 'long', 'float', 'double'] as const;
export type NumericType = (typeof numericTypes)[number];
export type Num = number | bigint;
export const numeric = (type: JavaType): type is NumericType => numericTypes.some((entry) => entry === type);
export const integral = (type: JavaType) => numeric(type) && type !== 'float' && type !== 'double';
export const primitive = (type: JavaType) => numeric(type) || type === 'boolean' || type === 'void';
export const unaryType = (type: JavaType): NumericType =>
  type === 'long' || type === 'float' || type === 'double' ? type : 'int';

export const promoted = (left: JavaType, right: JavaType): NumericType => {
  for (const kind of ['double', 'float', 'long'] as const) if (left === kind || right === kind) return kind;
  return 'int';
};

const widening: Readonly<Record<string, readonly JavaType[]>> = {
  byte: ['short', 'int', 'long', 'float', 'double'],
  short: ['int', 'long', 'float', 'double'],
  char: ['int', 'long', 'float', 'double'],
  int: ['long', 'float', 'double'],
  long: ['float', 'double'],
  float: ['double'],
};
export const widens = (from: JavaType, to: JavaType) => widening[from]?.includes(to) ?? false;

function floatToInteger(value: number, bits: 32 | 64): bigint {
  const limit = 1n << BigInt(bits - 1);
  if (Number.isNaN(value)) return 0n;
  if (value >= Number(limit)) return limit - 1n;
  if (value <= -Number(limit)) return -limit;
  return BigInt(Math.trunc(value));
}

export function convertNumber(value: Num, from: JavaType, to: JavaType): Num {
  if (to === 'double') return Number(value);
  if (to === 'float') return Math.fround(Number(value));
  const integer =
    typeof value === 'bigint'
      ? value
      : integral(from)
        ? BigInt(value)
        : floatToInteger(value, to === 'long' ? 64 : 32);
  switch (to) {
    case 'byte':
      return Number(BigInt.asIntN(8, integer));
    case 'short':
      return Number(BigInt.asIntN(16, integer));
    case 'char':
      return Number(BigInt.asUintN(16, integer));
    case 'long':
      return BigInt.asIntN(64, integer);
    default:
      return Number(BigInt.asIntN(32, integer));
  }
}

export function integerLiteral(raw: string, type: 'int' | 'long', site: Site, negated = false): Num {
  const text = raw.replaceAll('_', '').replace(/[lL]$/, '');
  const base = /^0[xXbB]/.test(text) ? text : /^0[0-7]+$/.test(text) ? '0o' + text.slice(1) : text;
  const decimal = /^([1-9][0-9]*|0)$/.test(base);
  let value: bigint;
  try {
    value = BigInt(base);
  } catch {
    return reject(site, 'Literal inteiro inválido.');
  }
  const size = type === 'long' ? 64 : 32;
  const limit = 1n << BigInt(size - 1);
  if ((decimal && value > (negated ? limit : limit - 1n)) || (!decimal && value >= limit * 2n))
    return reject(site, `Literal fora do intervalo de ${type}.`);
  return convertNumber(negated ? -value : value, 'long', type);
}

export function floatingLiteral(raw: string, type: 'float' | 'double', site: Site): number {
  const text = raw.replaceAll('_', '').replace(/[fdFD]$/, '');
  const hex = /^0x([0-9a-f]*)(?:\.([0-9a-f]*))?p([+-]?\d+)$/i.exec(text);
  let value = Number(text);
  if (hex) {
    const fraction = hex[2] ?? '';
    const digits = (hex[1] + fraction).replace(/^0+/, '');
    const head = digits.slice(0, 15);
    value = digits
      ? Number.parseInt(head, 16) *
        2 ** (Number(hex[3]) + 4 * (digits.length - head.length - fraction.length))
      : 0;
  }
  if (type === 'float') value = Math.fround(value);
  if (!Number.isFinite(value)) reject(site, `Literal fora do intervalo de ${type}.`);
  const significand = text.split(hex ? /p/i : /e/i)[0] ?? '';
  if (value === 0 && /[1-9a-f]/i.test(significand)) reject(site, `Literal não representável como ${type}.`);
  return value;
}

const escapes: Readonly<Record<string, string>> = {
  b: '\b',
  t: '\t',
  n: '\n',
  f: '\f',
  r: '\r',
  s: ' ',
  '"': '"',
  "'": "'",
  '\\': '\\',
};

export function quotedLiteral(
  node: Pick<Extract<Expression, { kind: 'literal' }>, 'raw' | 'line' | 'column'>,
): string {
  return node.raw
    .slice(1, -1)
    .replace(/\\(u+[a-f\d]{4}|[0-3][0-7]{0,2}|[4-7][0-7]?|.)/gi, (_all, code: string) => {
      if (code[0] === 'u') return String.fromCharCode(Number.parseInt(code.replace(/^u+/, ''), 16));
      if (/^[0-7]+$/.test(code)) return String.fromCharCode(Number.parseInt(code, 8));
      return escapes[code] ?? reject(node, 'Escape de texto inválido.');
    });
}

export function javaNumberText(value: Num, type: JavaType): string {
  if (type === 'char') return String.fromCharCode(Number(value));
  if (type !== 'float' && type !== 'double') return String(value);
  const n = Number(value);
  if (!Number.isFinite(n)) return String(n);
  if (Object.is(n, -0)) return '-0.0';
  let text = String(n);
  if (type === 'float') {
    for (let precision = 1; precision <= 9; precision++) {
      const rounded = Number(n.toPrecision(precision));
      if (Math.fround(rounded) === n) {
        text = String(rounded);
        break;
      }
    }
  }
  const absolute = Math.abs(n);
  if (absolute >= 1e7 || (absolute > 0 && absolute < 1e-3)) {
    const [mantissa, exponent] = Number(text).toExponential().split('e');
    return (mantissa!.includes('.') ? mantissa : `${mantissa}.0`) + 'E' + Number(exponent);
  }
  return text.includes('.') ? text : text + '.0';
}

export function numericOperation(op: string, left: Num, right: Num, type: NumericType): Num | boolean {
  if (op === '==') return left === right;
  if (op === '!=') return left !== right;
  if (op === '<') return left < right;
  if (op === '>') return left > right;
  if (op === '<=') return left <= right;
  if (op === '>=') return left >= right;
  if (type === 'long') {
    const a = BigInt(left),
      b = BigInt(right),
      shift = b & 63n;
    let answer: bigint;
    switch (op) {
      case '+':
        answer = a + b;
        break;
      case '-':
        answer = a - b;
        break;
      case '*':
        answer = a * b;
        break;
      case '/':
        answer = a / b;
        break;
      case '%':
        answer = a % b;
        break;
      case '|':
        answer = a | b;
        break;
      case '&':
        answer = a & b;
        break;
      case '^':
        answer = a ^ b;
        break;
      case '<<':
        answer = a << shift;
        break;
      case '>>':
        answer = a >> shift;
        break;
      case '>>>':
        answer = BigInt.asUintN(64, a) >> shift;
        break;
      default:
        throw new Error(`Operador Java inválido: ${op}`);
    }
    return BigInt.asIntN(64, answer);
  }
  const a = Number(left),
    b = Number(right);
  let answer: number;
  switch (op) {
    case '+':
      answer = a + b;
      break;
    case '-':
      answer = a - b;
      break;
    case '*':
      answer = type === 'int' ? Math.imul(a, b) : a * b;
      break;
    case '/':
      answer = a / b;
      break;
    case '%':
      answer = a % b;
      break;
    case '|':
      answer = a | b;
      break;
    case '&':
      answer = a & b;
      break;
    case '^':
      answer = a ^ b;
      break;
    case '<<':
      answer = a << b;
      break;
    case '>>':
      answer = a >> b;
      break;
    case '>>>':
      answer = a >>> b;
      break;
    default:
      throw new Error(`Operador Java inválido: ${op}`);
  }
  return type === 'float' ? Math.fround(answer) : type === 'int' ? answer | 0 : answer;
}
