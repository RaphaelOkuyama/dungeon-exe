/** Léxico e pré-processador mínimo do C do jogo (#include conhecido e #define de objeto). */
import { ScriptError } from '../types';

export type Kind = 'id' | 'int' | 'float' | 'char' | 'str' | 'op' | 'kw' | 'eof';
export interface Token {
  t: Kind;
  v: string;
  /** Bytes decodificados de literais de texto (sem o \0 final) e de caractere. */
  bytes?: number[];
  line: number;
  column: number;
  start: number;
  end: number;
}

export const MAX_C_SOURCE = 20_000;

export function syntaxError(message: string, line: number, column: number, kind = 'syntax'): never {
  throw new ScriptError({ kind: kind as 'syntax', message, line, column });
}

export const KEYWORDS = new Set([
  'break',
  'case',
  'char',
  'const',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'float',
  'for',
  'if',
  'int',
  'long',
  'return',
  'short',
  'signed',
  'sizeof',
  'static',
  'struct',
  'switch',
  'typedef',
  'union',
  'unsigned',
  'void',
  'while',
  '_Bool',
]);
/** Palavras reservadas de C11 fora do perfil: recusadas com 'unsupported'. */
export const UNSUPPORTED_KEYWORDS: Record<string, string> = {
  goto: 'goto não existe no perfil C do jogo; use laços com break/continue.',
  extern: 'extern está fora do perfil: todo o programa fica em um arquivo.',
  volatile: 'volatile está fora do perfil C do jogo.',
  register: 'register está fora do perfil C do jogo.',
  restrict: 'restrict está fora do perfil C do jogo.',
  inline: 'inline está fora do perfil C do jogo.',
  auto: 'auto está fora do perfil C do jogo.',
  _Alignas: '_Alignas está fora do perfil C do jogo.',
  _Alignof: '_Alignof está fora do perfil C do jogo.',
  _Atomic: '_Atomic está fora do perfil C do jogo.',
  _Complex: '_Complex está fora do perfil C do jogo.',
  _Generic: '_Generic está fora do perfil C do jogo.',
  _Imaginary: '_Imaginary está fora do perfil C do jogo.',
  _Noreturn: '_Noreturn está fora do perfil C do jogo.',
  _Static_assert: '_Static_assert está fora do perfil C do jogo.',
  _Thread_local: '_Thread_local está fora do perfil C do jogo.',
};

const OPS = [
  '<<=',
  '>>=',
  '...',
  '->',
  '++',
  '--',
  '<<',
  '>>',
  '<=',
  '>=',
  '==',
  '!=',
  '&&',
  '||',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '^=',
  '|=',
  '##',
  '[',
  ']',
  '(',
  ')',
  '{',
  '}',
  '.',
  '&',
  '*',
  '+',
  '-',
  '~',
  '!',
  '/',
  '%',
  '<',
  '>',
  '^',
  '|',
  '?',
  ':',
  ';',
  '=',
  ',',
  '#',
];

export const HEADERS = [
  'stdio.h',
  'stdlib.h',
  'string.h',
  'stdbool.h',
  'stdint.h',
  'stddef.h',
  'limits.h',
  'math.h',
  'ctype.h',
  'assert.h',
] as const;
export type Header = (typeof HEADERS)[number];

/** Macros de objeto dos cabeçalhos (texto C exato, como na glibc x86-64). */
const HEADER_MACROS: Partial<Record<Header, Record<string, string>>> = {
  'stdio.h': { EOF: '(-1)' },
  'limits.h': {
    CHAR_BIT: '8',
    SCHAR_MIN: '(-128)',
    SCHAR_MAX: '127',
    UCHAR_MAX: '255',
    CHAR_MIN: '(-128)',
    CHAR_MAX: '127',
    SHRT_MIN: '(-32768)',
    SHRT_MAX: '32767',
    USHRT_MAX: '65535',
    INT_MIN: '(-2147483647-1)',
    INT_MAX: '2147483647',
    UINT_MAX: '4294967295U',
    LONG_MIN: '(-9223372036854775807L-1L)',
    LONG_MAX: '9223372036854775807L',
    ULONG_MAX: '18446744073709551615UL',
    LLONG_MIN: '(-9223372036854775807LL-1LL)',
    LLONG_MAX: '9223372036854775807LL',
    ULLONG_MAX: '18446744073709551615ULL',
  },
  'stdint.h': {
    INT8_MIN: '(-128)',
    INT8_MAX: '127',
    UINT8_MAX: '255',
    INT16_MIN: '(-32768)',
    INT16_MAX: '32767',
    UINT16_MAX: '65535',
    INT32_MIN: '(-2147483647-1)',
    INT32_MAX: '2147483647',
    UINT32_MAX: '4294967295U',
    INT64_MIN: '(-9223372036854775807L-1)',
    INT64_MAX: '9223372036854775807L',
    UINT64_MAX: '18446744073709551615UL',
    SIZE_MAX: '18446744073709551615UL',
  },
};
/** Sempre definidas: dungeon.h implícito traz stdbool.h e stddef.h. */
const BASE_MACROS: Record<string, string> = { bool: '_Bool', true: '1', false: '0', NULL: '((void *)0)' };

const ESCAPES: Record<string, number> = {
  n: 10,
  t: 9,
  r: 13,
  a: 7,
  b: 8,
  f: 12,
  v: 11,
  '\\': 92,
  "'": 39,
  '"': 34,
  '?': 63,
};

export function utf8(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return out;
}
/** Decodifica bytes UTF-8; sequências inválidas viram U+FFFD. */
export function fromUtf8(bytes: ArrayLike<number>): string {
  let out = '';
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i]!;
    const n = b < 0x80 ? 1 : b >> 5 === 6 ? 2 : b >> 4 === 14 ? 3 : b >> 3 === 30 ? 4 : 0;
    if (!n || i + n > bytes.length) {
      out += '�';
      i++;
      continue;
    }
    let cp = n === 1 ? b : b & (0x7f >> n);
    let ok = true;
    for (let k = 1; k < n; k++) {
      const c = bytes[i + k]!;
      if (c >> 6 !== 2) ok = false;
      cp = (cp << 6) | (c & 63);
    }
    if (!ok) {
      out += '�';
      i++;
      continue;
    }
    out += String.fromCodePoint(cp);
    i += n;
  }
  return out;
}

export interface Lexed {
  tokens: Token[];
  headers: Set<Header | 'dungeon.h'>;
}

/** Tokens de uma fonte; com `pre` aplica as diretivas e expande macros. */
export function lex(source: string, pre = true): Lexed {
  if (source.length > MAX_C_SOURCE)
    syntaxError(`O código C passa de ${MAX_C_SOURCE} caracteres.`, 1, 1, 'limit');
  const raw: Token[] = [];
  const headers = new Set<Header | 'dungeon.h'>();
  const macros = new Map<string, Token[]>();
  const defineText = (name: string, text: string) => macros.set(name, lex(text, false).tokens.slice(0, -1));
  if (pre) for (const [n, t] of Object.entries(BASE_MACROS)) defineText(n, t);
  let i = 0,
    line = 1,
    lineStart = 0,
    atLineStart = true;
  const col = (at: number) => at - lineStart + 1;
  function fail(message: string, at = i, kind = 'syntax'): never {
    return syntaxError(message, line, col(at), kind);
  }
  const push = (t: Kind, v: string, start: number, extra?: Partial<Token>) =>
    raw.push({ t, v, line, column: col(start), start, end: i, ...extra });

  const skipSpace = (stopAtNewline: boolean) => {
    for (;;) {
      const c = source[i];
      if (c === '\\' && source[i + 1] === '\n') {
        i += 2;
        line++;
        lineStart = i;
        continue;
      }
      if (c === '\n') {
        if (stopAtNewline) return;
        i++;
        line++;
        lineStart = i;
        atLineStart = true;
        continue;
      }
      if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') {
        i++;
        continue;
      }
      if (c === '/' && source[i + 1] === '/') {
        while (i < source.length && source[i] !== '\n') i++;
        continue;
      }
      if (c === '/' && source[i + 1] === '*') {
        const start = i;
        i += 2;
        while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
          if (source[i] === '\n') {
            line++;
            lineStart = i + 1;
          }
          i++;
        }
        if (i >= source.length) fail('Comentário /* sem */ de fechamento.', start);
        i += 2;
        continue;
      }
      return;
    }
  };

  const escape = (): number => {
    const c = source[i]!;
    if (c in ESCAPES) {
      i++;
      return ESCAPES[c]!;
    }
    if (c === 'x') {
      i++;
      const start = i;
      while (/[0-9a-fA-F]/.test(source[i] ?? '')) i++;
      if (i === start) fail('Escape \\x sem dígitos hexadecimais.');
      const v = parseInt(source.slice(start, i), 16);
      if (v > 255) fail('Escape \\x fora da faixa de um char.', start);
      return v;
    }
    if (/[0-7]/.test(c)) {
      const start = i;
      while (i - start < 3 && /[0-7]/.test(source[i] ?? '')) i++;
      const v = parseInt(source.slice(start, i), 8);
      if (v > 255) fail('Escape octal fora da faixa de um char.', start);
      return v;
    }
    if (c === 'u' || c === 'U')
      return fail('Nomes universais (\\u) estão fora do perfil C.', i, 'unsupported');
    return fail(`Escape \\${c} desconhecido.`);
  };
  const quoted = (close: string, start: number): number[] => {
    const bytes: number[] = [];
    i++;
    for (;;) {
      const c = source[i];
      if (c === undefined || c === '\n')
        fail(close === '"' ? 'Texto sem aspas de fechamento.' : 'Caractere sem aspas de fechamento.', start);
      if (c === close) {
        i++;
        return bytes;
      }
      if (c === '\\') {
        i++;
        bytes.push(escape());
        continue;
      }
      const cp = source.codePointAt(i)!;
      const ch = String.fromCodePoint(cp);
      bytes.push(...utf8(ch));
      i += ch.length;
    }
  };

  const directive = () => {
    const start = i;
    i++; // '#'
    skipSpace(true);
    const nameStart = i;
    while (/\w/.test(source[i] ?? '')) i++;
    const name = source.slice(nameStart, i);
    const restOfLine = () => {
      const from = i;
      while (i < source.length && source[i] !== '\n') {
        if (source[i] === '\\' && source[i + 1] === '\n') {
          i += 2;
          line++;
          lineStart = i;
          continue;
        }
        i++;
      }
      return source.slice(from, i);
    };
    if (name === 'include') {
      skipSpace(true);
      const m = /^(<([^>\n]*)>|"([^"\n]*)")/.exec(source.slice(i));
      if (!m) fail('Use #include <cabeçalho.h> ou #include "dungeon.h".', start);
      const file = (m[2] ?? m[3])!;
      i += m[0].length;
      if (
        restOfLine()
          .replace(/\/\/.*|\/\*.*?\*\//g, '')
          .trim()
      )
        fail('Texto extra depois de #include.', start);
      if (file === 'dungeon.h') {
        if (m[3] === undefined) fail('Inclua a API como #include "dungeon.h".', start);
        headers.add('dungeon.h');
        return;
      }
      if (!(HEADERS as readonly string[]).includes(file) || m[3] !== undefined)
        fail(
          `O cabeçalho ${m[0]} não existe no C do jogo. Disponíveis: ${HEADERS.map((h) => `<${h}>`).join(', ')} e "dungeon.h".`,
          start,
          'unsupported',
        );
      headers.add(file as Header);
      for (const [n, t] of Object.entries(HEADER_MACROS[file as Header] ?? {})) defineText(n, t);
      return;
    }
    if (name === 'define' || name === 'undef') {
      skipSpace(true);
      const idStart = i;
      while (/\w/.test(source[i] ?? '')) i++;
      const id = source.slice(idStart, i);
      if (!/^[A-Za-z_]\w*$/.test(id)) fail(`#${name} precisa de um nome.`, idStart);
      if (name === 'undef') {
        restOfLine();
        macros.delete(id);
        return;
      }
      if (source[i] === '(')
        fail('Macros com parâmetros estão fora do perfil; use uma função.', idStart, 'unsupported');
      const bodyLine = line,
        bodyCol = col(i);
      const text = restOfLine();
      let body: Token[];
      try {
        body = lex(text, false).tokens.slice(0, -1);
      } catch (error) {
        if (error instanceof ScriptError)
          syntaxError(error.diagnostic.message, bodyLine, bodyCol, error.diagnostic.kind);
        throw error;
      }
      if (body.some((t) => t.v === '#' || t.v === '##'))
        fail('Operadores # e ## de macro estão fora do perfil.', idStart, 'unsupported');
      const prior = macros.get(id);
      if (prior && prior.map((t) => t.v).join(' ') !== body.map((t) => t.v).join(' '))
        fail(`Macro ${id} redefinida com outro texto.`, idStart);
      macros.set(id, body);
      return;
    }
    if (!name) fail('Diretiva vazia.', start);
    fail(
      `A diretiva #${name} está fora do perfil C do jogo (só #include e #define de constantes).`,
      start,
      'unsupported',
    );
  };

  const out: Token[] = [];
  const emit = (tok: Token, hide: Set<string>) => {
    const body = pre && tok.t === 'id' ? macros.get(tok.v) : undefined;
    if (!body || hide.has(tok.v)) {
      out.push(tok);
      return;
    }
    const inner = new Set(hide).add(tok.v);
    for (const b of body)
      emit({ ...b, line: tok.line, column: tok.column, start: tok.start, end: tok.end }, inner);
  };

  for (;;) {
    skipSpace(false);
    if (i >= source.length) break;
    const start = i;
    const c = source[i]!;
    if (c === '#' && atLineStart && pre) {
      directive();
      continue;
    }
    atLineStart = false;
    if (/[A-Za-z_]/.test(c)) {
      while (/\w/.test(source[i] ?? '')) i++;
      const word = source.slice(start, i);
      if ((source[i] === "'" || source[i] === '"') && /^(L|u|U|u8)$/.test(word))
        fail('Prefixos de caractere largo (L, u, U, u8) estão fora do perfil.', start, 'unsupported');
      if (pre && Object.hasOwn(UNSUPPORTED_KEYWORDS, word))
        fail(UNSUPPORTED_KEYWORDS[word]!, start, 'unsupported');
      push(KEYWORDS.has(word) ? 'kw' : 'id', word, start);
      emit(raw.pop()!, new Set());
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      while (
        /[0-9A-Za-z_.]/.test(source[i] ?? '') ||
        (/[eEpP]/.test(source[i - 1]!) && /[+-]/.test(source[i]!))
      )
        i++;
      const text = source.slice(start, i);
      const hex = /^0[xX]/.test(text);
      if (hex && /[.pP]/.test(text))
        fail('Literais hexadecimais de ponto flutuante estão fora do perfil.', start, 'unsupported');
      const isFloat = !hex && /[.eE]/.test(text);
      push(isFloat ? 'float' : 'int', text, start);
      out.push(raw.pop()!);
      continue;
    }
    if (c === "'") {
      const bytes = quoted("'", start);
      if (!bytes.length) fail("Caractere vazio ''.", start);
      if (bytes.length > 1)
        fail(
          'Constante de vários caracteres está fora do perfil; use um caractere por vez.',
          start,
          'unsupported',
        );
      push('char', source.slice(start, i), start, { bytes });
      out.push(raw.pop()!);
      continue;
    }
    if (c === '"') {
      const bytes = quoted('"', start);
      push('str', source.slice(start, i), start, { bytes });
      out.push(raw.pop()!);
      continue;
    }
    const op = OPS.find((o) => source.startsWith(o, i));
    if (!op) fail(`Caractere inesperado ${JSON.stringify(c)}.`);
    i += op.length;
    if (op === '#' || op === '##') fail('# só pode iniciar uma diretiva no começo da linha.', start);
    push('op', op, start);
    out.push(raw.pop()!);
  }
  out.push({ t: 'eof', v: '', line, column: col(i), start: i, end: i });
  return { tokens: out, headers };
}
