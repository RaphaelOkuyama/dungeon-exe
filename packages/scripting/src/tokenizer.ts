import { fail } from './types';

export type TokenType = 'NAME' | 'INT' | 'FLOAT' | 'STRING' | 'OP' | 'NEWLINE' | 'INDENT' | 'DEDENT' | 'EOF';
export interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
}

export const MAX_SOURCE_CHARS = 20_000;
export const MAX_LINES = 1_000;

const OPS = [
  '**=',
  '//=',
  '>>=',
  '<<=',
  '==',
  '!=',
  '<=',
  '>=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '//',
  '**',
  '->',
  ':=',
  '<<',
  '>>',
];
const SINGLE = '()[]{}:,.;=+-*/%<>&|^~@!';
const ESCAPES: Record<string, string> = { n: '\n', t: '\t', '\\': '\\', '"': '"', "'": "'" };

export function tokenize(source: string): Token[] {
  const at = (line: number, column = 1) => ({ line, column });
  if (source.length > MAX_SOURCE_CHARS)
    throw fail('syntax', `O código é longo demais (máximo de ${MAX_SOURCE_CHARS} caracteres).`, at(1));
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  if (lines.length > MAX_LINES)
    throw fail('syntax', `O código tem linhas demais (máximo de ${MAX_LINES}).`, at(MAX_LINES));

  const tokens: Token[] = [];
  const indents = [0];
  let depth = 0; // parênteses abertos: newline é ignorado dentro deles

  lines.forEach((text, i) => {
    const line = i + 1;
    let pos = 0;
    if (depth === 0) {
      let width = 0;
      while (pos < text.length && (text[pos] === ' ' || text[pos] === '\t')) {
        width = text[pos] === '\t' ? width + 4 - (width % 4) : width + 1;
        pos++;
      }
      const rest = text.slice(pos);
      if (rest === '' || rest.startsWith('#')) return; // linha vazia/comentário
      const top = indents[indents.length - 1]!;
      if (width > top) {
        indents.push(width);
        tokens.push({ type: 'INDENT', value: '', line, column: 1 });
      } else if (width < top) {
        while (width < indents[indents.length - 1]!) {
          indents.pop();
          tokens.push({ type: 'DEDENT', value: '', line, column: 1 });
        }
        if (width !== indents[indents.length - 1]!)
          throw fail('syntax', 'A indentação desta linha não corresponde a nenhum bloco anterior.', at(line));
      }
    }
    while (pos < text.length) {
      const c = text[pos]!;
      const column = pos + 1;
      if (c === ' ' || c === '\t') pos++;
      else if (c === '#') break;
      else if (/[0-9]/.test(c)) {
        const m = /^[0-9][0-9_]*(\.[0-9]+)?/.exec(text.slice(pos))!;
        tokens.push({ type: m[1] ? 'FLOAT' : 'INT', value: m[0].replace(/_/g, ''), line, column });
        pos += m[0].length;
      } else if (/[A-Za-z_]/.test(c) || c.charCodeAt(0) > 127) {
        const m = /^[\p{L}\p{N}_]+/u.exec(text.slice(pos));
        if (!m) throw fail('syntax', `Caractere inesperado: '${c}'.`, at(line, column));
        tokens.push({ type: 'NAME', value: m[0], line, column });
        pos += m[0].length;
      } else if (c === '"' || c === "'") {
        let out = '';
        let j = pos + 1;
        for (; j < text.length && text[j] !== c; j++) {
          if (text[j] === '\\') {
            j++;
            const e = ESCAPES[text[j] ?? ''];
            if (e === undefined)
              throw fail('syntax', `Sequência de escape inválida: \\${text[j] ?? ''}.`, at(line, j));
            out += e;
          } else out += text[j];
        }
        if (j >= text.length) throw fail('syntax', 'Texto sem aspas de fechamento.', at(line, column));
        tokens.push({ type: 'STRING', value: out, line, column });
        pos = j + 1;
      } else {
        const op = OPS.find((o) => text.startsWith(o, pos)) ?? (SINGLE.includes(c) ? c : null);
        if (!op) throw fail('syntax', `Caractere inesperado: '${c}'.`, at(line, column));
        if ('([{'.includes(op)) depth++;
        if (')]}'.includes(op)) depth = Math.max(0, depth - 1);
        tokens.push({ type: 'OP', value: op, line, column });
        pos += op.length;
      }
    }
    if (depth === 0) tokens.push({ type: 'NEWLINE', value: '', line, column: text.length + 1 });
  });

  const last = lines.length;
  if (depth > 0) throw fail('syntax', 'Falta fechar um parêntese, colchete ou chave.', at(last));
  if (tokens.length && tokens[tokens.length - 1]!.type !== 'NEWLINE')
    tokens.push({ type: 'NEWLINE', value: '', line: last, column: 1 });
  while (indents.length > 1) {
    indents.pop();
    tokens.push({ type: 'DEDENT', value: '', line: last, column: 1 });
  }
  tokens.push({ type: 'EOF', value: '', line: last, column: 1 });
  return tokens;
}
