/** Léxico Rust 2021 com posições linha/coluna e diagnósticos em português. */
import type { DiagnosticKind } from '../diagnostic';
import { ScriptError } from '../types';

export type TokKind = 'ident' | 'kw' | 'int' | 'float' | 'str' | 'char' | 'lifetime' | 'op' | 'punc' | 'eof';

export interface Token {
  kind: TokKind;
  text: string;
  suffix?: string;
  line: number;
  column: number;
  start: number;
  end: number;
}

export function syntaxError(
  message: string,
  line: number,
  column: number,
  kind: DiagnosticKind = 'syntax',
): never {
  throw new ScriptError({ kind, message, line, column });
}

export const KEYWORDS = new Set([
  'as',
  'async',
  'await',
  'break',
  'const',
  'continue',
  'crate',
  'dyn',
  'else',
  'enum',
  'extern',
  'false',
  'fn',
  'for',
  'if',
  'impl',
  'in',
  'let',
  'loop',
  'match',
  'mod',
  'move',
  'mut',
  'pub',
  'ref',
  'return',
  'self',
  'Self',
  'static',
  'struct',
  'super',
  'trait',
  'true',
  'type',
  'union',
  'unsafe',
  'use',
  'where',
  'while',
]);

const OPS3 = new Set(['..=', '<<=', '>>=']);
const OPS2 = new Set([
  '::',
  '->',
  '=>',
  '..',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '<<',
  '>>',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '|=',
  '^=',
]);
const PUNC = new Set(['(', ')', '{', '}', '[', ']', ',', ';', ':', '.', '?', '@', '#']);
const OPS1 = new Set(['+', '-', '*', '/', '%', '=', '!', '<', '>', '&', '|', '^', '~']);

const isIdentStart = (c: string) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_';
const isIdentCont = (c: string) => isIdentStart(c) || (c >= '0' && c <= '9');
const isDigit = (c: string) => c >= '0' && c <= '9';
const isHex = (c: string) => isDigit(c) || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');

export const SOURCE_LIMITS = { chars: 20_000, lines: 1_000 } as const;

export function lexRust(source: string): Token[] {
  if (source.length > SOURCE_LIMITS.chars)
    syntaxError(`Código Rust excede o limite de ${SOURCE_LIMITS.chars} caracteres.`, 1, 1);
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const n = source.length;

  const peek = (k = 0) => (i + k < n ? source[i + k]! : '');
  const bump = () => {
    const ch = source[i++]!;
    if (ch === '\n') {
      line++;
      col = 1;
      if (line > SOURCE_LIMITS.lines)
        syntaxError(`Código Rust excede o limite de ${SOURCE_LIMITS.lines} linhas.`, line, 1);
    } else col++;
    return ch;
  };

  while (i < n) {
    const c = peek();
    // whitespace
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
      bump();
      continue;
    }
    // line comment
    if (c === '/' && peek(1) === '/') {
      while (i < n && peek() !== '\n') bump();
      continue;
    }
    // nested block comment
    if (c === '/' && peek(1) === '*') {
      const sl = line;
      const sc = col;
      bump();
      bump();
      let depth = 1;
      while (i < n && depth > 0) {
        if (peek() === '/' && peek(1) === '*') {
          bump();
          bump();
          depth++;
        } else if (peek() === '*' && peek(1) === '/') {
          bump();
          bump();
          depth--;
        } else bump();
      }
      if (depth > 0) syntaxError('Comentário de bloco não fechado.', sl, sc);
      continue;
    }

    const start = i;
    const sl = line;
    const sc = col;

    // raw string r"..." or r#"..."#
    if (c === 'r' && (peek(1) === '"' || peek(1) === '#')) {
      let hashes = 0;
      let j = i + 1;
      while (j < n && source[j] === '#') {
        hashes++;
        j++;
      }
      if (j < n && source[j] === '"') {
        for (let k = 0; k < hashes + 2; k++) bump();
        let val = '';
        let closed = false;
        while (i < n) {
          if (peek() === '"') {
            let match = true;
            for (let k = 1; k <= hashes; k++) if (peek(k) !== '#') match = false;
            if (match) {
              for (let k = 0; k <= hashes; k++) bump();
              closed = true;
              break;
            }
          }
          val += bump();
        }
        if (!closed) syntaxError('String bruta não fechada.', sl, sc);
        tokens.push({ kind: 'str', text: val, line: sl, column: sc, start, end: i });
        continue;
      }
    }

    // normal string
    if (c === '"') {
      bump();
      let val = '';
      let closed = false;
      while (i < n) {
        const ch = bump();
        if (ch === '"') {
          closed = true;
          break;
        }
        if (ch === '\\') {
          if (i >= n) syntaxError('Escape incompleto em string.', line, col);
          const esc = bump();
          if (esc === 'n') val += '\n';
          else if (esc === 'r') val += '\r';
          else if (esc === 't') val += '\t';
          else if (esc === '\\') val += '\\';
          else if (esc === '"') val += '"';
          else if (esc === "'") val += "'";
          else if (esc === '0') val += '\0';
          else if (esc === 'x') {
            const h1 = bump();
            const h2 = bump();
            if (!isHex(h1) || !isHex(h2)) syntaxError('Escape hexadecimal inválido.', line, col);
            val += String.fromCharCode(parseInt(h1 + h2, 16));
          } else if (esc === '\n') {
            while (i < n && (peek() === ' ' || peek() === '\t')) bump();
          } else syntaxError(`Escape desconhecido \\${esc}.`, line, col);
        } else val += ch;
      }
      if (!closed) syntaxError('String não fechada.', sl, sc);
      tokens.push({ kind: 'str', text: val, line: sl, column: sc, start, end: i });
      continue;
    }

    // char literal or lifetime 'a
    if (c === "'") {
      if (isIdentStart(peek(1)) && peek(2) !== "'") {
        bump();
        let name = "'";
        while (i < n && isIdentCont(peek())) name += bump();
        tokens.push({ kind: 'lifetime', text: name, line: sl, column: sc, start, end: i });
        continue;
      }
      bump();
      let ch = '';
      if (peek() === '\\') {
        bump();
        const esc = bump();
        if (esc === 'n') ch = '\n';
        else if (esc === 'r') ch = '\r';
        else if (esc === 't') ch = '\t';
        else if (esc === '\\') ch = '\\';
        else if (esc === "'") ch = "'";
        else if (esc === '"') ch = '"';
        else if (esc === '0') ch = '\0';
        else syntaxError(`Escape de caractere inválido \\${esc}.`, sl, sc);
      } else if (i < n && peek() !== "'") {
        ch = bump();
      } else syntaxError('Literal de caractere vazio.', sl, sc);
      if (peek() !== "'") syntaxError('Literal de caractere não fechado.', sl, sc);
      bump();
      tokens.push({ kind: 'char', text: ch, line: sl, column: sc, start, end: i });
      continue;
    }

    // numbers
    if (isDigit(c)) {
      let raw = '';
      let isFloat = false;
      if (c === '0' && (peek(1) === 'x' || peek(1) === 'X')) {
        raw += bump() + bump();
        while (i < n && (isHex(peek()) || peek() === '_')) raw += bump();
      } else if (c === '0' && (peek(1) === 'b' || peek(1) === 'B')) {
        raw += bump() + bump();
        while (i < n && (peek() === '0' || peek() === '1' || peek() === '_')) raw += bump();
      } else if (c === '0' && (peek(1) === 'o' || peek(1) === 'O')) {
        raw += bump() + bump();
        while (i < n && ((peek() >= '0' && peek() <= '7') || peek() === '_')) raw += bump();
      } else {
        while (i < n && (isDigit(peek()) || peek() === '_')) raw += bump();
        if (peek() === '.' && isDigit(peek(1))) {
          isFloat = true;
          raw += bump();
          while (i < n && (isDigit(peek()) || peek() === '_')) raw += bump();
        }
        if (peek() === 'e' || peek() === 'E') {
          isFloat = true;
          raw += bump();
          if (peek() === '+' || peek() === '-') raw += bump();
          if (!isDigit(peek())) syntaxError('Expoente numérico inválido.', line, col);
          while (i < n && (isDigit(peek()) || peek() === '_')) raw += bump();
        }
      }
      let suffix: string | undefined;
      if (isIdentStart(peek())) {
        let s = '';
        while (i < n && isIdentCont(peek())) s += bump();
        suffix = s;
        if (s === 'f32' || s === 'f64') isFloat = true;
      }
      tokens.push({
        kind: isFloat ? 'float' : 'int',
        text: raw.replace(/_/g, ''),
        suffix,
        line: sl,
        column: sc,
        start,
        end: i,
      });
      continue;
    }

    // identifiers & keywords
    if (isIdentStart(c)) {
      let word = '';
      while (i < n && isIdentCont(peek())) word += bump();
      tokens.push({
        kind: KEYWORDS.has(word) ? 'kw' : 'ident',
        text: word,
        line: sl,
        column: sc,
        start,
        end: i,
      });
      continue;
    }

    // 3-char, 2-char, 1-char ops & punctuation
    const s3 = source.slice(i, i + 3);
    if (OPS3.has(s3)) {
      bump();
      bump();
      bump();
      tokens.push({ kind: 'op', text: s3, line: sl, column: sc, start, end: i });
      continue;
    }
    const s2 = source.slice(i, i + 2);
    if (OPS2.has(s2)) {
      bump();
      bump();
      tokens.push({ kind: 'op', text: s2, line: sl, column: sc, start, end: i });
      continue;
    }
    if (PUNC.has(c)) {
      bump();
      tokens.push({ kind: 'punc', text: c, line: sl, column: sc, start, end: i });
      continue;
    }
    if (OPS1.has(c)) {
      bump();
      tokens.push({ kind: 'op', text: c, line: sl, column: sc, start, end: i });
      continue;
    }

    syntaxError(`Caractere inesperado '${c}'.`, sl, sc);
  }

  tokens.push({ kind: 'eof', text: '', line, column: col, start: i, end: i });
  return tokens;
}
