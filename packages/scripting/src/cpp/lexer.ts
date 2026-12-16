/** Léxico e pré-processador mínimo do C++ do jogo (#include conhecido e #define de constante). */
import { utf8 } from '../c/lexer';
import { ScriptError } from '../types';

export type Kind = 'id' | 'int' | 'float' | 'char' | 'str' | 'op' | 'eof';
export interface Token {
  t: Kind;
  v: string;
  /** Bytes UTF-8 de literais de texto e de caractere. */
  bytes?: number[];
  line: number;
  column: number;
  start: number;
  end: number;
}

export const MAX_CPP_SOURCE = 24_000;

export function syntaxError(message: string, line: number, column: number, kind = 'syntax'): never {
  throw new ScriptError({ kind: kind as 'syntax', message, line, column });
}

/** Palavras reservadas de C++17 fora do perfil: recusadas com 'unsupported'. */
export const UNSUPPORTED_KEYWORDS: Record<string, string> = {
  goto: 'goto não existe no perfil C++ do jogo; use laços com break/continue.',
  extern: 'extern está fora do perfil: todo o programa fica em um arquivo.',
  volatile: 'volatile está fora do perfil C++ do jogo.',
  register: 'register está fora do perfil C++ do jogo.',
  union: 'union está fora do perfil C++: use uma classe ou std::optional.',
  mutable: 'mutable está fora do perfil C++ do jogo.',
  friend: 'friend está fora do perfil C++: use funções membro públicas ou operadores livres.',
  reinterpret_cast: 'reinterpret_cast está fora do perfil: a memória do jogo é tipada.',
  const_cast: 'const_cast está fora do perfil: não remova const.',
  typeid: 'typeid está fora do perfil; use dynamic_cast ou funções virtuais.',
  decltype: 'decltype está fora do perfil C++ do jogo.',
  noexcept: 'noexcept está fora do perfil C++ do jogo.',
  thread_local: 'thread_local está fora do perfil C++ do jogo.',
  alignas: 'alignas está fora do perfil C++ do jogo.',
  alignof: 'alignof está fora do perfil C++ do jogo.',
  asm: 'asm não existe no jogo: nenhum código nativo roda.',
  co_await: 'Corrotinas estão fora do perfil C++17 do jogo.',
  co_yield: 'Corrotinas estão fora do perfil C++17 do jogo.',
  co_return: 'Corrotinas estão fora do perfil C++17 do jogo.',
  concept: 'concept é C++20 e está fora do perfil C++17.',
  requires: 'requires é C++20 e está fora do perfil C++17.',
  consteval: 'consteval é C++20 e está fora do perfil C++17.',
  constinit: 'constinit é C++20 e está fora do perfil C++17.',
  static_assert: 'static_assert está fora do perfil C++ do jogo.',
  wchar_t: 'wchar_t está fora do perfil C++ do jogo.',
  char16_t: 'char16_t está fora do perfil C++ do jogo.',
  char32_t: 'char32_t está fora do perfil C++ do jogo.',
  char8_t: 'char8_t está fora do perfil C++ do jogo.',
};

const OPS = [
  '<<=',
  '>>=',
  '...',
  '->*',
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
  '::',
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
  'iostream',
  'string',
  'vector',
  'map',
  'set',
  'array',
  'optional',
  'algorithm',
  'numeric',
  'utility',
  'stdexcept',
  'exception',
  'cmath',
  'cstdio',
  'cstdlib',
  'cstring',
  'climits',
  'cstdint',
  'cassert',
] as const;
export type Header = (typeof HEADERS)[number];
/** Cabeçalhos C++ conhecidos e recusados com motivo. */
const OUTSIDE_HEADERS: Record<string, string> = {
  memory: 'Ponteiros inteligentes (<memory>) estão fora do perfil: escreva sua classe RAII com new/delete.',
  functional: 'std::function (<functional>) está fora do perfil: use templates ou ponteiros de função.',
  thread: 'Threads estão fora do perfil: o jogo é determinístico.',
  random: 'A aleatoriedade pertence ao motor determinístico do jogo.',
  chrono: 'Não há relógio real no jogo.',
  fstream: 'Não há arquivos no jogo.',
  unordered_map: 'Use std::map: a ordem determinística das chaves faz parte do jogo.',
  unordered_set: 'Use std::set: a ordem determinística das chaves faz parte do jogo.',
};

const HEADER_MACROS: Partial<Record<Header, Record<string, string>>> = {
  climits: {
    INT_MAX: '2147483647',
    INT_MIN: '(-2147483647-1)',
    LONG_MAX: '9007199254740991L',
    LONG_MIN: '(-9007199254740991L)',
  },
  cstdio: { EOF: '(-1)' },
};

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
  '0': 0,
};

export interface Lexed {
  tokens: Token[];
  headers: Set<string>;
}

export function lex(source: string, pre = true): Lexed {
  if (source.length > MAX_CPP_SOURCE)
    syntaxError(`O código C++ passa de ${MAX_CPP_SOURCE} caracteres.`, 1, 1, 'limit');
  const headers = new Set<string>();
  const macros = new Map<string, Token[]>();
  let i = 0,
    line = 1,
    lineStart = 0,
    atLineStart = true;
  const col = (at: number) => at - lineStart + 1;
  function fail(message: string, at = i, kind = 'syntax'): never {
    return syntaxError(message, line, col(at), kind);
  }
  const out: Token[] = [];
  const tok = (t: Kind, v: string, start: number, extra?: Partial<Token>): Token => ({
    t,
    v,
    line,
    column: col(start),
    start,
    end: i,
    ...extra,
  });
  const skipSpace = (stopAtNewline: boolean) => {
    for (;;) {
      const c = source[i];
      if (c === '\\' && source[i + 1] === '\n') {
        i += 2;
        line++;
        lineStart = i;
      } else if (c === '\n') {
        if (stopAtNewline) return;
        i++;
        line++;
        lineStart = i;
        atLineStart = true;
      } else if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') i++;
      else if (c === '/' && source[i + 1] === '/') while (i < source.length && source[i] !== '\n') i++;
      else if (c === '/' && source[i + 1] === '*') {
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
      } else return;
    }
  };
  const escape = (): number => {
    const c = source[i]!;
    if (c === '0' && !/[0-7]/.test(source[i + 1] ?? '')) {
      i++;
      return 0;
    }
    if (c in ESCAPES && c !== '0') {
      i++;
      return ESCAPES[c]!;
    }
    if (c === 'x') {
      i++;
      const start = i;
      while (/[0-9a-fA-F]/.test(source[i] ?? '')) i++;
      const v = parseInt(source.slice(start, i), 16);
      if (i === start || v > 255) fail('Escape \\x inválido.');
      return v;
    }
    if (/[0-7]/.test(c)) {
      const start = i;
      while (i - start < 3 && /[0-7]/.test(source[i] ?? '')) i++;
      return parseInt(source.slice(start, i), 8) & 255;
    }
    return fail(`Escape \\${c} desconhecido.`, i, c === 'u' || c === 'U' ? 'unsupported' : 'syntax');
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
      const ch = String.fromCodePoint(source.codePointAt(i)!);
      bytes.push(...utf8(ch));
      i += ch.length;
    }
  };
  const directive = () => {
    const start = i;
    i++;
    skipSpace(true);
    const nameStart = i;
    while (/\w/.test(source[i] ?? '')) i++;
    const name = source.slice(nameStart, i);
    const rest = () => {
      const from = i;
      while (i < source.length && source[i] !== '\n') i++;
      return source
        .slice(from, i)
        .replace(/\/\/.*|\/\*.*?\*\//g, '')
        .trim();
    };
    if (name === 'include') {
      skipSpace(true);
      const m = /^(<([^>\n]*)>|"([^"\n]*)")/.exec(source.slice(i));
      if (!m) fail('Use #include <cabeçalho> ou #include "dungeon.hpp".', start);
      i += m[0].length;
      if (rest()) fail('Texto extra depois de #include.', start);
      const file = (m[2] ?? m[3])!;
      if (file === 'dungeon.hpp' || file === 'dungeon.h') {
        headers.add('dungeon.hpp');
        return;
      }
      if (OUTSIDE_HEADERS[file]) fail(OUTSIDE_HEADERS[file]!, start, 'unsupported');
      if (!(HEADERS as readonly string[]).includes(file) || m[3] !== undefined)
        fail(
          `O cabeçalho ${m[0]} não existe no C++ do jogo. Disponíveis: ${HEADERS.map((h) => `<${h}>`).join(', ')} e "dungeon.hpp".`,
          start,
          /\.h$/.test(file) || file.startsWith('bits') ? 'unsupported' : 'unsupported',
        );
      headers.add(file);
      for (const [n, t] of Object.entries(HEADER_MACROS[file as Header] ?? {}))
        macros.set(n, lex(t, false).tokens.slice(0, -1));
      return;
    }
    if (name === 'define') {
      skipSpace(true);
      const idStart = i;
      while (/\w/.test(source[i] ?? '')) i++;
      const id = source.slice(idStart, i);
      if (!/^[A-Za-z_]\w*$/.test(id)) fail('#define precisa de um nome.', idStart);
      if (source[i] === '(')
        fail(
          'Macros com parâmetros estão fora do perfil; use uma função inline ou template.',
          idStart,
          'unsupported',
        );
      const bodyLine = line,
        bodyCol = col(i);
      const text = rest();
      try {
        macros.set(id, lex(text, false).tokens.slice(0, -1));
      } catch (error) {
        if (error instanceof ScriptError) syntaxError(error.diagnostic.message, bodyLine, bodyCol);
        throw error;
      }
      return;
    }
    if (name === 'pragma' && rest() === 'once') return;
    fail(
      `A diretiva #${name} está fora do perfil C++ do jogo (só #include e #define de constantes).`,
      start,
      'unsupported',
    );
  };
  const emit = (t: Token, hide: Set<string>) => {
    const body = pre && t.t === 'id' ? macros.get(t.v) : undefined;
    if (!body || hide.has(t.v)) {
      out.push(t);
      return;
    }
    const inner = new Set(hide).add(t.v);
    for (const b of body) emit({ ...b, line: t.line, column: t.column, start: t.start, end: t.end }, inner);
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
      if ((source[i] === "'" || source[i] === '"') && /^(L|u|U|u8|R)$/.test(word))
        fail('Prefixos de literal (L, u, U, u8, R) estão fora do perfil.', start, 'unsupported');
      if (pre && Object.hasOwn(UNSUPPORTED_KEYWORDS, word))
        fail(UNSUPPORTED_KEYWORDS[word]!, start, 'unsupported');
      emit(tok('id', word, start), new Set());
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      while (
        /[0-9A-Za-z_.']/.test(source[i] ?? '') ||
        (/[eE]/.test(source[i - 1]!) && /[+-]/.test(source[i]!) && !/^0[xX]/.test(source.slice(start, i)))
      )
        i++;
      const text = source.slice(start, i).replace(/'/g, '');
      const hex = /^0[xX]/.test(text);
      out.push(tok(!hex && /[.eE]/.test(text) ? 'float' : 'int', text, start));
      continue;
    }
    if (c === "'") {
      const bytes = quoted("'", start);
      if (bytes.length !== 1)
        fail(
          bytes.length ? 'Constante de vários caracteres está fora do perfil.' : "Caractere vazio ''.",
          start,
          bytes.length ? 'unsupported' : 'syntax',
        );
      out.push(tok('char', source.slice(start, i), start, { bytes }));
      continue;
    }
    if (c === '"') {
      const bytes = quoted('"', start);
      out.push(tok('str', source.slice(start, i), start, { bytes }));
      continue;
    }
    const op = OPS.find((o) => source.startsWith(o, i));
    if (!op) fail(`Caractere inesperado ${JSON.stringify(c)}.`);
    i += op.length;
    if (op === '#' || op === '##') fail('# só pode iniciar uma diretiva no começo da linha.', start);
    if (op === '->*') fail('Ponteiros para membro estão fora do perfil C++ do jogo.', start, 'unsupported');
    out.push(tok('op', op, start));
  }
  out.push({ t: 'eof', v: '', line, column: col(i), start: i, end: i });
  return { tokens: out, headers };
}
