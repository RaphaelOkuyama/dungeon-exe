import { ScriptError } from '../types';

export type Kind = 'id' | 'int' | 'float' | 'char' | 'str' | 'op' | 'kw' | 'eof';
export interface Token {
  t: Kind;
  v: string;
  /** Valor decodificado de literais de texto e caractere. */
  text?: string;
  line: number;
  column: number;
  start: number;
  end: number;
  /** Ponto e vírgula inserido no fim da linha (regra do Go). */
  auto?: true;
}

export const KEYWORDS = new Set([
  'break',
  'case',
  'chan',
  'const',
  'continue',
  'default',
  'defer',
  'else',
  'fallthrough',
  'for',
  'func',
  'go',
  'goto',
  'if',
  'import',
  'interface',
  'map',
  'package',
  'range',
  'return',
  'select',
  'struct',
  'switch',
  'type',
  'var',
]);
const OPS = [
  '<<=',
  '>>=',
  '&^=',
  '...',
  '&&',
  '||',
  '<-',
  '++',
  '--',
  '==',
  '!=',
  '<=',
  '>=',
  ':=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '|=',
  '^=',
  '<<',
  '>>',
  '&^',
  '+',
  '-',
  '*',
  '/',
  '%',
  '&',
  '|',
  '^',
  '<',
  '>',
  '=',
  '!',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  ',',
  ';',
  '.',
  ':',
  '~',
];
const ENDS = new Set(['break', 'continue', 'fallthrough', 'return', '++', '--', ')', ']', '}']);
export const MAX_GO_SOURCE = 20_000;

export function syntaxError(message: string, line: number, column: number, kind = 'syntax'): never {
  throw new ScriptError({ kind: kind as 'syntax', message, line, column });
}

const ESCAPES: Record<string, number> = { a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11, '\\': 92 };

export function lex(source: string): Token[] {
  if (source.length > MAX_GO_SOURCE)
    syntaxError(`O código Go passa de ${MAX_GO_SOURCE} caracteres.`, 1, 1, 'limit');
  const out: Token[] = [];
  let i = 0,
    line = 1,
    lineStart = 0;
  const col = (at: number) => at - lineStart + 1;
  const push = (t: Kind, v: string, start: number, text?: string) => {
    const tok: Token = { t, v, line, column: col(start), start, end: i };
    if (text !== undefined) tok.text = text;
    out.push(tok);
  };
  const needsSemi = () => {
    const last = out.at(-1);
    if (!last || last.auto || (last.t === 'op' && last.v === ';')) return false;
    return (
      last.t === 'id' ||
      last.t === 'int' ||
      last.t === 'float' ||
      last.t === 'char' ||
      last.t === 'str' ||
      ENDS.has(last.v)
    );
  };
  const newline = () => {
    if (needsSemi()) out.push({ ...out.at(-1)!, t: 'op', v: ';', auto: true, start: i, end: i });
    line++;
    lineStart = i + 1;
  };
  /** Lê um escape e devolve o código; bytes `\x`/octal ficam abaixo de 256. */
  const escape = (quote: string): number => {
    const c = source[i + 1];
    if (c === undefined) syntaxError('Escape incompleto.', line, col(i));
    if (c === quote) {
      i += 2;
      return quote.charCodeAt(0);
    }
    if (c in ESCAPES) {
      i += 2;
      return ESCAPES[c]!;
    }
    const hex = (n: number) => {
      const digits = source.slice(i + 2, i + 2 + n);
      if (!new RegExp(`^[0-9a-fA-F]{${n}}$`).test(digits))
        syntaxError('Escape hexadecimal inválido.', line, col(i));
      i += 2 + n;
      return parseInt(digits, 16);
    };
    if (c === 'x') return hex(2);
    if (c === 'u') return hex(4);
    if (c === 'U') return hex(8);
    if (/[0-7]/.test(c)) {
      const digits = source.slice(i + 1, i + 4);
      if (!/^[0-7]{3}$/.test(digits)) syntaxError('Escape octal precisa de três dígitos.', line, col(i));
      i += 4;
      const v = parseInt(digits, 8);
      if (v > 255) syntaxError('Escape octal acima de 255.', line, col(i));
      return v;
    }
    return syntaxError(`Escape desconhecido \\${c}.`, line, col(i));
  };
  while (i < source.length) {
    const c = source[i]!;
    if (c === '\n') {
      newline();
      i++;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      i++;
      continue;
    }
    if (c === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end < 0) syntaxError('Comentário /* sem fechamento.', line, col(i));
      let crossed = false;
      for (let j = i; j < end; j++)
        if (source[j] === '\n') {
          if (!crossed && needsSemi())
            out.push({ ...out.at(-1)!, t: 'op', v: ';', auto: true, start: j, end: j });
          crossed = true;
          line++;
          lineStart = j + 1;
        }
      i = end + 2;
      continue;
    }
    const start = i;
    if (/[A-Za-z_]/.test(c) || c.charCodeAt(0) > 127) {
      if (!/[\p{L}_]/u.test(c)) syntaxError(`Caractere inesperado '${c}'.`, line, col(i));
      while (i < source.length && /[\p{L}\p{Nd}_]/u.test(source[i]!)) i++;
      const word = source.slice(start, i);
      push(KEYWORDS.has(word) ? 'kw' : 'id', word, start);
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      let float = false;
      if (c === '0' && /[xXbBoO]/.test(source[i + 1] ?? '')) {
        i += 2;
        while (/[0-9a-fA-F_]/.test(source[i] ?? '')) i++;
      } else {
        while (/[0-9_]/.test(source[i] ?? '')) i++;
        if (source[i] === '.') {
          float = true;
          i++;
          while (/[0-9_]/.test(source[i] ?? '')) i++;
        }
        if (/[eE]/.test(source[i] ?? '')) {
          float = true;
          i++;
          if (/[+-]/.test(source[i] ?? '')) i++;
          while (/[0-9]/.test(source[i] ?? '')) i++;
        }
      }
      if (source[i] === 'i')
        syntaxError('Números complexos não são suportados.', line, col(start), 'unsupported');
      if (/[A-Za-z_]/.test(source[i] ?? '')) syntaxError('Literal numérico inválido.', line, col(start));
      push(float ? 'float' : 'int', source.slice(start, i), start);
      continue;
    }
    if (c === '"') {
      i++;
      const codes: number[] = [];
      while (source[i] !== '"') {
        if (i >= source.length || source[i] === '\n')
          syntaxError('Texto sem aspas de fechamento.', line, col(start));
        if (source[i] === '\\') {
          const byte = /[x0-7]/.test(source[i + 1] ?? '');
          const code = escape('"');
          codes.push(byte ? -1 - code : code);
        } else {
          const cp = source.codePointAt(i)!;
          codes.push(cp);
          i += cp > 0xffff ? 2 : 1;
        }
      }
      i++;
      push('str', source.slice(start, i), start, decodeLiteral(codes));
      continue;
    }
    if (c === '`') {
      const end = source.indexOf('`', i + 1);
      if (end < 0) syntaxError('Texto bruto sem crase de fechamento.', line, col(i));
      const raw = source.slice(i + 1, end).replace(/\r/g, '');
      const startLine = line;
      for (let j = i; j < end; j++)
        if (source[j] === '\n') {
          line++;
          lineStart = j + 1;
        }
      i = end + 1;
      out.push({
        t: 'str',
        v: source.slice(start, i),
        text: raw,
        line: startLine,
        column: start - lineStart + 1,
        start,
        end: i,
      });
      continue;
    }
    if (c === "'") {
      i++;
      let code: number;
      if (source[i] === '\\') code = escape("'");
      else {
        if (source[i] === "'" || source[i] === '\n' || i >= source.length)
          syntaxError('Literal de rune vazio.', line, col(start));
        code = source.codePointAt(i)!;
        i += code > 0xffff ? 2 : 1;
      }
      if (source[i] !== "'") syntaxError('Literal de rune deve ter um único caractere.', line, col(start));
      i++;
      push('char', source.slice(start, i), start, String(code));
      continue;
    }
    const op = OPS.find((candidate) => source.startsWith(candidate, i));
    if (!op) syntaxError(`Caractere inesperado '${c}'.`, line, col(i));
    i += op.length;
    push('op', op, start);
  }
  if (needsSemi()) out.push({ ...out.at(-1)!, t: 'op', v: ';', auto: true, start: i, end: i });
  out.push({ t: 'eof', v: '', line, column: col(i), start: i, end: i });
  return out;
}

/**
 * Strings Go são bytes. O runtime guarda texto JS; bytes avulsos (`\xff`) viram
 * caracteres U+DC80+byte, que `utf8Bytes` converte de volta ao byte original.
 */
function decodeLiteral(codes: number[]): string {
  const bytes: number[] = [];
  for (const code of codes) {
    if (code < 0) bytes.push(-1 - code);
    else bytes.push(...utf8Encode(code));
  }
  return fromBytes(bytes);
}

export function utf8Encode(cp: number): number[] {
  if (cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) cp = 0xfffd;
  if (cp < 0x80) return [cp];
  if (cp < 0x800) return [0xc0 | (cp >> 6), 0x80 | (cp & 63)];
  if (cp < 0x10000) return [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
  return [0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
}

/** Bytes UTF-8 de um texto do runtime (U+DC80..U+DCFF representam bytes inválidos). */
export function utf8Bytes(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 0xdc80 && cp <= 0xdcff) out.push(cp - 0xdc00);
    else out.push(...utf8Encode(cp));
  }
  return out;
}

/** Decodifica UTF-8 como o Go: cada byte inválido vira um byte avulso preservado. */
export function fromBytes(bytes: readonly number[]): string {
  let out = '';
  for (const [cp, at, valid] of runes(bytes))
    out += valid ? String.fromCodePoint(cp) : String.fromCharCode(0xdc00 + bytes[at]!);
  return out;
}

/** Itera runes: [codePoint, índice do byte inicial, válido]. Inválido conta 1 byte e vale U+FFFD. */
export function* runes(bytes: readonly number[]): Generator<[number, number, boolean]> {
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i]!;
    let need: number, cp: number, min: number;
    if (b < 0x80) {
      yield [b, i, true];
      i++;
      continue;
    } else if (b >= 0xc2 && b < 0xe0) {
      need = 1;
      cp = b & 31;
      min = 0x80;
    } else if (b >= 0xe0 && b < 0xf0) {
      need = 2;
      cp = b & 15;
      min = 0x800;
    } else if (b >= 0xf0 && b < 0xf5) {
      need = 3;
      cp = b & 7;
      min = 0x10000;
    } else {
      yield [0xfffd, i, false];
      i++;
      continue;
    }
    let ok = i + need < bytes.length;
    for (let k = 1; ok && k <= need; k++) {
      const next = bytes[i + k];
      if (next === undefined || (next & 0xc0) !== 0x80) ok = false;
      else cp = (cp << 6) | (next & 63);
    }
    if (ok && (cp < min || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff))) ok = false;
    if (!ok) {
      yield [0xfffd, i, false];
      i++;
      continue;
    }
    yield [cp, i, true];
    i += need + 1;
  }
}
