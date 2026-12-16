/** printf do C (glibc x86-64): análise do formato e formatação exata, com arredondamento par. */
import { isFloat, isInt, isPtr, sizeOf, typeString, type CType } from './types';

export class FormatError extends Error {
  constructor(
    message: string,
    readonly kind = 'syntax',
  ) {
    super(message);
  }
}

export interface Spec {
  flags: string;
  width: number | '*' | null;
  prec: number | '*' | null;
  length: string;
  conv: string;
}
export interface ArgSpec {
  kind: 'int' | 'float' | 'str' | 'ptr';
  /** Motivo da recusa ou null quando o tipo (já promovido) serve. */
  accepts(t: CType): string | null;
}

const INT_CONV = 'diouxXc';
const FLOAT_CONV = 'fFeEgG';

/** Divide o formato em textos literais e conversões. */
export function splitFormat(fmt: ArrayLike<number>): (number[] | Spec)[] {
  const out: (number[] | Spec)[] = [];
  let lit: number[] = [];
  let i = 0;
  const ch = () => (i < fmt.length ? String.fromCharCode(fmt[i]!) : '');
  while (i < fmt.length) {
    const b = fmt[i]!;
    if (b !== 37) {
      lit.push(b);
      i++;
      continue;
    }
    i++;
    if (ch() === '%') {
      lit.push(37);
      i++;
      continue;
    }
    if (lit.length) out.push(lit);
    lit = [];
    let flags = '';
    while (ch() && '-+ #0'.includes(ch())) flags += String.fromCharCode(fmt[i++]!);
    let width: Spec['width'] = null;
    if (ch() === '*') {
      width = '*';
      i++;
    } else if (/[0-9]/.test(ch())) {
      let n = '';
      while (/[0-9]/.test(ch())) n += String.fromCharCode(fmt[i++]!);
      width = Number(n);
    }
    let prec: Spec['prec'] = null;
    if (ch() === '.') {
      i++;
      if (ch() === '*') {
        prec = '*';
        i++;
      } else {
        let n = '';
        while (/[0-9]/.test(ch())) n += String.fromCharCode(fmt[i++]!);
        prec = Number(n || '0');
      }
    }
    let length = '';
    for (const l of ['hh', 'h', 'll', 'l', 'z', 't', 'j', 'L', 'q']) {
      if (String.fromCharCode(...Array.from({ length: l.length }, (_, k) => fmt[i + k] ?? 0)) === l) {
        length = l;
        i += l.length;
        break;
      }
    }
    const conv = ch();
    if (!conv) throw new FormatError('Formato termina no meio de uma conversão %.');
    i++;
    if (length === 'L' || length === 'q')
      throw new FormatError('long double (%L) está fora do perfil C do jogo.', 'unsupported');
    if (conv === 'n') throw new FormatError('%n está fora do perfil C do jogo.', 'unsupported');
    if (conv === 'a' || conv === 'A')
      throw new FormatError('%a está fora do perfil C do jogo.', 'unsupported');
    if (!(INT_CONV + FLOAT_CONV + 'sp').includes(conv))
      throw new FormatError(`Conversão %${conv} desconhecida no formato.`);
    if ((conv === 's' || conv === 'p' || conv === 'c') && length && !(conv === 'c' && length === 'l'))
      throw new FormatError(`Modificador ${length} inválido em %${conv}.`);
    if (conv === 'c' && length === 'l')
      throw new FormatError('%lc está fora do perfil C do jogo.', 'unsupported');
    if (FLOAT_CONV.includes(conv) && length && length !== 'l')
      throw new FormatError(`Modificador ${length} inválido em %${conv}.`);
    out.push({ flags, width, prec, length, conv });
  }
  if (lit.length) out.push(lit);
  return out;
}

const intArg = (what: string, size: number): ArgSpec => ({
  kind: 'int',
  accepts: (t) =>
    isInt(t) && sizeOf(t) === size
      ? null
      : `${what} espera ${size === 8 ? 'long' : 'int'}, recebeu ${typeString(t)}.`,
});
/** Tipos esperados pelos argumentos variádicos, na ordem. */
export function parseFormat(fmt: ArrayLike<number>): ArgSpec[] {
  const out: ArgSpec[] = [];
  for (const piece of splitFormat(fmt)) {
    if (Array.isArray(piece)) continue;
    const s = piece as Spec;
    if (s.width === '*') out.push(intArg('* (largura)', 4));
    if (s.prec === '*') out.push(intArg('* (precisão)', 4));
    const name = `%${s.length}${s.conv}`;
    if (INT_CONV.includes(s.conv))
      out.push(intArg(name, ['l', 'll', 'z', 't', 'j'].includes(s.length) ? 8 : 4));
    else if (FLOAT_CONV.includes(s.conv))
      out.push({
        kind: 'float',
        accepts: (t) =>
          isFloat(t) && sizeOf(t) === 8 ? null : `${name} espera double, recebeu ${typeString(t)}.`,
      });
    else if (s.conv === 's')
      out.push({
        kind: 'str',
        accepts: (t) =>
          isPtr(t) && (t as { to: CType }).to.k === 'int' && sizeOf((t as { to: CType }).to) === 1
            ? null
            : `%s espera char *, recebeu ${typeString(t)}.`,
      });
    else
      out.push({
        kind: 'ptr',
        accepts: (t) => (isPtr(t) ? null : `%p espera ponteiro, recebeu ${typeString(t)}.`),
      });
  }
  return out;
}

// ---------- números ----------
function decompose(x: number): { m: bigint; e: number } {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const hi = view.getUint32(0),
    lo = view.getUint32(4);
  const exp = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (exp === 0) return { m, e: -1074 };
  m |= 1n << 52n;
  return { m, e: exp - 1075 };
}
/** round(x · 10^p) com empate para o par, exato (x ≥ 0 finito). */
function scaledRound(x: number, p: number): bigint {
  const { m, e } = decompose(x);
  let num = m,
    den = 1n;
  if (e >= 0) num <<= BigInt(e);
  else den <<= BigInt(-e);
  if (p >= 0) num *= 10n ** BigInt(p);
  else den *= 10n ** BigInt(-p);
  const q = num / den,
    r = num % den;
  const twice = 2n * r;
  return twice > den || (twice === den && (q & 1n) === 1n) ? q + 1n : q;
}
function fixed(x: number, prec: number): string {
  const n = (x === 0 ? '0' : scaledRound(x, prec).toString()).padStart(prec + 1, '0');
  return prec ? `${n.slice(0, -prec)}.${n.slice(-prec)}` : n;
}
function expo(x: number, prec: number): { digits: string; exp: number } {
  if (x === 0) return { digits: '0'.repeat(prec + 1), exp: 0 };
  let e = Math.floor(Math.log10(x));
  for (let guard = 0; guard < 8; guard++) {
    const s = scaledRound(x, prec - e).toString();
    if (s.length > prec + 1) e++;
    else if (s.length < prec + 1) e--;
    else return { digits: s, exp: e };
  }
  const s = scaledRound(x, prec - e).toString();
  return { digits: s.slice(0, prec + 1), exp: e };
}
const expText = (e: number) => (e < 0 ? '-' : '+') + String(Math.abs(e)).padStart(2, '0');
function expForm(x: number, prec: number, alt: boolean, upper: boolean): string {
  const { digits, exp } = expo(x, prec);
  const mant = prec > 0 || alt ? `${digits[0]}.${digits.slice(1)}` : digits;
  return mant + (upper ? 'E' : 'e') + expText(exp);
}
/** Corpo (sem sinal) de %f/%e/%g para x ≥ 0 finito. */
export function floatBody(x: number, conv: string, precision: number | null, alt: boolean): string {
  const upper = conv === conv.toUpperCase();
  const c = conv.toLowerCase();
  const prec = precision ?? 6;
  if (c === 'f') {
    const s = fixed(x, prec);
    return alt && prec === 0 ? s + '.' : s;
  }
  if (c === 'e') return expForm(x, prec, alt, upper);
  const p = prec === 0 ? 1 : prec;
  const X = x === 0 ? 0 : expo(x, p - 1).exp;
  let s = p > X && X >= -4 ? fixed(x, p - 1 - X) : expForm(x, p - 1, alt, upper);
  if (!alt) {
    const [mant, ex] = s.split(/(?=[eE])/);
    let m = mant!;
    if (m.includes('.')) m = m.replace(/0+$/, '').replace(/\.$/, '');
    s = m + (ex ?? '');
  } else if (!s.includes('.')) s = s.replace(/(?=[eE])|$/, '.');
  return s;
}

/** Valor de um argumento já avaliado pela VM. */
export type FormatArg = bigint | number | { text: number[] | null; address: string };

function padBytes(
  body: string,
  prefix: string,
  s: Spec,
  width: number | null,
  numeric: boolean,
  zeroOk = true,
): number[] {
  const len = prefix.length + body.length;
  let out = prefix + body;
  if (width !== null && len < width) {
    const fill = width - len;
    if (s.flags.includes('-')) out = out + ' '.repeat(fill);
    else if (numeric && zeroOk && s.flags.includes('0')) out = prefix + '0'.repeat(fill) + body;
    else out = ' '.repeat(fill) + out;
  }
  return Array.from(out, (c) => c.charCodeAt(0));
}

/** Formata a saída em bytes. `args` são os valores na ordem do formato. */
export function formatC(fmt: ArrayLike<number>, args: FormatArg[]): number[] {
  const out: number[] = [];
  let k = 0;
  const next = () => args[k++]!;
  for (const piece of splitFormat(fmt)) {
    if (Array.isArray(piece)) {
      out.push(...piece);
      continue;
    }
    const s = { ...(piece as Spec) };
    let width: number | null = s.width === '*' ? Number(next() as bigint) : s.width;
    if (width !== null && width < 0) {
      s.flags += '-';
      width = -width;
    }
    let prec: number | null = s.prec === '*' ? Number(next() as bigint) : s.prec;
    if (prec !== null && prec < 0) prec = null;
    const v = next();
    const sign = (neg: boolean) =>
      neg ? '-' : s.flags.includes('+') ? '+' : s.flags.includes(' ') ? ' ' : '';
    if (INT_CONV.includes(s.conv) && s.conv !== 'c') {
      let n = v as bigint;
      const bits =
        s.length === 'hh'
          ? 8
          : s.length === 'h'
            ? 16
            : ['l', 'll', 'z', 't', 'j'].includes(s.length)
              ? 64
              : 32;
      const signedConv = s.conv === 'd' || s.conv === 'i';
      n = signedConv ? BigInt.asIntN(bits, n) : BigInt.asUintN(bits, n);
      const neg = n < 0n;
      const abs = neg ? -n : n;
      const base = s.conv === 'o' ? 8 : s.conv === 'x' || s.conv === 'X' ? 16 : 10;
      let digits = prec === 0 && abs === 0n ? '' : abs.toString(base);
      if (s.conv === 'X') digits = digits.toUpperCase();
      if (prec !== null) digits = digits.padStart(prec, '0');
      let prefix = signedConv ? sign(neg) : '';
      if (s.flags.includes('#')) {
        if (s.conv === 'o' && !digits.startsWith('0')) digits = '0' + digits;
        if ((s.conv === 'x' || s.conv === 'X') && abs !== 0n) prefix += s.conv === 'x' ? '0x' : '0X';
      }
      out.push(...padBytes(digits, prefix, s, width, true, prec === null));
    } else if (s.conv === 'c') {
      const byte = Number(BigInt.asUintN(8, v as bigint));
      const fill: number[] = Array(width !== null && width > 1 ? width - 1 : 0).fill(32);
      if (s.flags.includes('-')) out.push(byte, ...fill);
      else out.push(...fill, byte);
    } else if (FLOAT_CONV.includes(s.conv)) {
      const x = v as number;
      const neg = x < 0 || Object.is(x, -0);
      const abs = Math.abs(x);
      if (!Number.isFinite(abs)) {
        const t = Number.isNaN(abs) ? 'nan' : 'inf';
        out.push(
          ...padBytes(
            s.conv === s.conv.toUpperCase() ? t.toUpperCase() : t,
            Number.isNaN(x) ? sign(false) : sign(neg),
            s,
            width,
            false,
          ),
        );
      } else
        out.push(...padBytes(floatBody(abs, s.conv, prec, s.flags.includes('#')), sign(neg), s, width, true));
    } else if (s.conv === 's') {
      let bytes = (v as { text: number[] }).text;
      if (prec !== null) bytes = bytes.slice(0, prec);
      const fill = width !== null && width > bytes.length ? width - bytes.length : 0;
      if (s.flags.includes('-')) out.push(...bytes, ...Array(fill).fill(32));
      else out.push(...Array(fill).fill(32), ...bytes);
    } else {
      out.push(...padBytes((v as { address: string }).address, '', s, width, false));
    }
  }
  return out;
}
