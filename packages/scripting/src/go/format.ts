/** Formatação numérica e de texto no estilo do pacote fmt/strconv do Go. */
import { runes, utf8Bytes } from './lexer';

/** Dígitos e expoente decimal mais curtos que reproduzem o valor. */
function shortest(value: number, bits: 32 | 64): { digits: string; exp: number } {
  let text: string;
  if (bits === 32) {
    text = value.toExponential(0);
    for (let p = 1; p <= 9; p++) {
      const candidate = value.toExponential(p - 1);
      if (Math.fround(Number(candidate)) === value) {
        text = candidate;
        break;
      }
    }
  } else text = value.toExponential();
  const [mant, e] = text.split('e');
  return { digits: mant!.replace('.', '').replace(/0+$/, '') || '0', exp: Number(e) };
}

function special(value: number, plus: boolean): string | null {
  if (Number.isNaN(value)) return 'NaN';
  if (value === Infinity) return plus ? '+Inf' : '+Inf';
  if (value === -Infinity) return '-Inf';
  return null;
}

/** strconv.FormatFloat(value, verb, prec, bits). prec < 0 = mais curto. */
export function formatFloat(value: number, verb: 'e' | 'f' | 'g', prec: number, bits: 32 | 64 = 64): string {
  const sp = special(value, false);
  if (sp) return sp === '+Inf' ? '+Inf' : sp;
  const neg = value < 0 || Object.is(value, -0);
  const abs = Math.abs(value);
  let out: string;
  if (prec < 0) {
    const { digits, exp } = abs === 0 ? { digits: '0', exp: 0 } : shortest(abs, bits);
    if (verb === 'e') out = expForm(digits, exp, Math.max(digits.length - 1, 0));
    else if (verb === 'f') out = fixedForm(digits, exp, Math.max(digits.length - exp - 1, 0));
    else {
      // strconv: com precisão mínima, a decisão usa precisão 6
      const use = exp < -4 || exp >= 6;
      out = use
        ? expForm(digits, exp, digits.length - 1)
        : fixedForm(digits, exp, Math.max(digits.length - exp - 1, 0));
    }
  } else if (verb === 'e') out = fixExp(abs.toExponential(Math.min(prec, 100)));
  else if (verb === 'f') out = abs >= 1e21 ? bigFixed(abs, prec) : abs.toFixed(Math.min(prec, 100));
  else {
    const p = prec === 0 ? 1 : prec;
    if (abs === 0) out = '0';
    else {
      const t = abs.toExponential(p - 1);
      const exp = Number(t.split('e')[1]);
      if (exp < -4 || exp >= p) out = fixExp(t).replace(/\.?0+e/, 'e');
      else
        out = abs
          .toFixed(Math.max(p - 1 - exp, 0))
          .replace(/(\.\d*?)0+$/, '$1')
          .replace(/\.$/, '');
    }
  }
  return (neg ? '-' : '') + out;
}
const fixExp = (t: string) => t.replace(/e([+-])(\d)$/, 'e$10$2');
function expForm(digits: string, exp: number, prec: number) {
  const d = digits.padEnd(prec + 1, '0');
  const mant = prec > 0 ? `${d[0]}.${d.slice(1, prec + 1)}` : d[0]!;
  const sign = exp < 0 ? '-' : '+';
  return `${mant}e${sign}${String(Math.abs(exp)).padStart(2, '0')}`;
}
function fixedForm(digits: string, exp: number, prec: number) {
  // valor = 0.d1d2... * 10^(exp+1)
  const point = exp + 1;
  let int: string, frac: string;
  if (point <= 0) {
    int = '0';
    frac = '0'.repeat(-point) + digits;
  } else if (point >= digits.length) {
    int = digits + '0'.repeat(point - digits.length);
    frac = '';
  } else {
    int = digits.slice(0, point);
    frac = digits.slice(point);
  }
  frac = frac.padEnd(prec, '0').slice(0, prec);
  return prec > 0 ? `${int}.${frac}` : int;
}
function bigFixed(abs: number, prec: number) {
  const int = BigInt(abs).toString();
  return prec > 0 ? `${int}.${'0'.repeat(prec)}` : int;
}

/** Formato %v de float64/float32: strconv 'g' com precisão mínima. */
export function floatV(value: number, bits: 32 | 64 = 64): string {
  return formatFloat(value, 'g', -1, bits);
}

/** strconv.Quote: aspas duplas e escapes do Go. */
export function quote(text: string, quoteChar = '"'): string {
  let out = quoteChar;
  const bytes = utf8Bytes(text);
  for (const [cp, at, valid] of runes(bytes)) {
    if (!valid) {
      out += '\\x' + bytes[at]!.toString(16).padStart(2, '0');
      continue;
    }
    const ch = String.fromCodePoint(cp);
    if (ch === quoteChar || ch === '\\') out += '\\' + ch;
    else if (cp === 7) out += '\\a';
    else if (cp === 8) out += '\\b';
    else if (cp === 12) out += '\\f';
    else if (cp === 10) out += '\\n';
    else if (cp === 13) out += '\\r';
    else if (cp === 9) out += '\\t';
    else if (cp === 11) out += '\\v';
    else if (cp < 0x20 || cp === 0x7f) out += '\\x' + cp.toString(16).padStart(2, '0');
    else if (!printable(cp))
      out +=
        cp > 0xffff ? '\\U' + cp.toString(16).padStart(8, '0') : '\\u' + cp.toString(16).padStart(4, '0');
    else out += ch;
  }
  return out + quoteChar;
}
const printable = (cp: number) =>
  !/[\p{C}\p{Zl}\p{Zp}]/u.test(String.fromCodePoint(cp)) &&
  (cp === 0x20 || !/\p{Zs}/u.test(String.fromCodePoint(cp)));

/** Aplica largura e flags (-, 0) a um texto formatado. */
export function pad(
  text: string,
  width: number | null,
  minus: boolean,
  zero: boolean,
  numeric: boolean,
): string {
  const len = [...text].length;
  if (width === null || len >= width) return text;
  const fill = width - len;
  if (minus) return text + ' '.repeat(fill);
  if (zero && numeric) {
    const sign = /^[+-]/.test(text) ? text[0]! : '';
    return sign + '0'.repeat(fill) + text.slice(sign.length);
  }
  return ' '.repeat(fill) + text;
}
