import { JAVA_LIMITS, reject, type LiteralKind, type Site } from './syntax';

export type JavaToken = Site & {
  readonly kind: 'identifier' | 'keyword' | 'symbol' | 'eof' | LiteralKind;
  readonly text: string;
};

const keywords = new Set(
  'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while _'.split(
    ' ',
  ),
);
const identifier = /[\p{L}\p{Nl}\p{Sc}\p{Pc}][\p{L}\p{Nl}\p{Sc}\p{Pc}\p{Mn}\p{Mc}\p{Nd}]*/uy;
const identifierPart = /[\p{L}\p{Nl}\p{Sc}\p{Pc}\p{Mn}\p{Mc}\p{Nd}]/u;
const symbols =
  /(?:\.\.\.|::|->|\+\+|--|\+=|-=|\*=|\/=|%=|==|!=|&&|\|\||&=|\|=|\^=|[{}()[\];,.@=<>!~?:+\-*/%&|^])/y;
const digits = (chars: string) => `[${chars}](?:[${chars}_]*[${chars}])?`;
const decimal = digits('0-9');
const hex = digits('0-9a-fA-F');
const exp10 = `[eE][+-]?${decimal}`;
const exp2 = `[pP][+-]?${decimal}`;
const floatForm = `(?:0[xX](?:${hex}(?:\\.(?:${hex})?)?|\\.${hex})${exp2}[fFdD]?|(?:${decimal}\\.(?:${decimal})?|\\.${decimal})(?:${exp10})?[fFdD]?|${decimal}${exp10}[fFdD]?|${decimal}[fFdD])`;
const intForm = `(?:0[xX]${hex}|0[bB]${digits('01')}|0(?:_*${digits('0-7')})?|[1-9](?:[0-9_]*[0-9])?)[lL]?`;
const numeric = new RegExp(`(${floatForm})|(${intForm})`, 'y');
const escapes: Readonly<Record<string, string>> = Object.freeze({
  b: '\b',
  t: '\t',
  n: '\n',
  f: '\f',
  r: '\r',
  s: ' ',
  '"': '"',
  "'": "'",
  '\\': '\\',
});

/** The lexeme already passed Java Unicode translation. Decode only character/string escape sequences. */
export function decodeJavaQuoted(
  raw: string,
  site: Pick<Site, 'line' | 'column'> = { line: 1, column: 1 },
): string {
  let value = '';
  for (let i = 1; i < raw.length - 1; i++) {
    const char = raw[i]!;
    if (char !== '\\') {
      value += char;
      continue;
    }
    const code = raw[++i]!;
    if (Object.hasOwn(escapes, code)) {
      value += escapes[code];
      continue;
    }
    const octal = (/[0-3]/.test(code) ? /^[0-7]{1,3}/ : /^[4-7][0-7]?/).exec(raw.slice(i, -1))?.[0];
    if (!octal) reject(site, 'Sequência de escape inválida.');
    value += String.fromCharCode(Number.parseInt(octal, 8));
    i += octal.length - 1;
  }
  if (raw[0] === "'" && value.length !== 1) reject(site, 'Literal char exige exatamente uma unidade UTF-16.');
  return value;
}

function translate(source: string) {
  let text = '';
  let line = 1;
  let column = 1;
  let trailingBackslashes = 0;
  let lastUnicode = false;
  const positions: Pick<Site, 'line' | 'column' | 'start'>[] = [];
  for (let i = 0; i < source.length; i++) {
    positions.push({ line, column, start: i });
    let character = source[i]!;
    const eligible: boolean = trailingBackslashes % 2 === 0 || lastUnicode;
    lastUnicode = character === '\\' && eligible && source[i + 1] === 'u';
    if (lastUnicode) {
      let digitsStart = i + 2;
      while (source[digitsStart] === 'u') digitsStart++;
      const code = source.slice(digitsStart, digitsStart + 4);
      if (!/^[\da-fA-F]{4}$/.test(code))
        reject({ line, column }, 'Escape Unicode exige quatro dígitos hexadecimais.');
      character = String.fromCharCode(Number.parseInt(code, 16));
      column += digitsStart + 3 - i;
      i = digitsStart + 3;
    }
    text += character;
    trailingBackslashes = character === '\\' ? trailingBackslashes + 1 : 0;
    if (!lastUnicode && source[i] === '\r') {
      line++;
      column = 1;
    } else if (!lastUnicode && source[i] === '\n') {
      if (source[i - 1] !== '\r') line++;
      column = 1;
    } else column++;
  }
  positions.push({ line, column, start: source.length });
  return { text, positions };
}

export function lexJava(source: string): JavaToken[] {
  if (source.length > JAVA_LIMITS.source)
    reject({ line: 1, column: 1 }, 'Código Java ultrapassa o limite de texto.');
  const { text, positions } = translate(source);
  const tokens: JavaToken[] = [];
  let i = 0;
  function emit(start: number, kind: JavaToken['kind'], value = text.slice(start, i)) {
    const point = positions[start]!;
    if (tokens.length >= JAVA_LIMITS.nodes * 3) reject(point, 'Limite de tokens Java atingido.');
    tokens.push({ ...point, end: positions[i]!.start, kind, text: value });
  }
  while (i < text.length) {
    const start = i;
    const char = text[i]!;
    const next = text[i + 1];
    if (' \t\f\r\n'.includes(char) || (char === '\x1a' && i + 1 === text.length)) {
      i++;
      continue;
    }
    if (text.startsWith('//', i)) {
      i += 2;
      while (i < text.length && !'\r\n'.includes(text[i]!)) i++;
      continue;
    }
    if (text.startsWith('/*', i)) {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) reject(positions[i]!, 'Comentário não terminado.');
      i = end + 2;
      continue;
    }
    if (char === '"' || char === "'") {
      if (text.startsWith('"""', i))
        reject(positions[i]!, 'Blocos de texto indisponíveis no perfil Java.', 'unsupported');
      i++;
      while (i < text.length && text[i] !== char) {
        if ('\r\n'.includes(text[i]!)) break;
        if (text[i] === '\\' && i + 1 < text.length && !'\r\n'.includes(text[i + 1]!)) i++;
        i++;
      }
      if (text[i] !== char) reject(positions[start]!, 'Literal de texto não terminado.');
      i++;
      const raw = text.slice(start, i);
      const decoded = decodeJavaQuoted(raw, positions[start]);
      if (decoded.length > JAVA_LIMITS.text)
        reject(positions[start]!, 'Literal de texto ultrapassa o limite.');
      emit(start, char === '"' ? 'String' : 'char');
      continue;
    }
    if (/[0-9]/.test(char) || (char === '.' && next !== undefined && /[0-9]/.test(next))) {
      numeric.lastIndex = i;
      const match = numeric.exec(text);
      if (!match) reject(positions[start]!, 'Literal numérico inválido.');
      const raw = match[0];
      i = numeric.lastIndex;
      if (i < text.length && identifierPart.test(String.fromCodePoint(text.codePointAt(i)!)))
        reject(positions[start]!, 'Literal numérico inválido.');
      emit(start, match[1] ? (/[fF]$/.test(raw) ? 'float' : 'double') : /[lL]$/.test(raw) ? 'long' : 'int');
      continue;
    }
    identifier.lastIndex = i;
    const word = identifier.exec(text)?.[0];
    if (word) {
      i = identifier.lastIndex;
      const kind =
        word === 'null'
          ? 'null'
          : word === 'true' || word === 'false'
            ? 'boolean'
            : keywords.has(word)
              ? 'keyword'
              : 'identifier';
      emit(start, kind, word);
      continue;
    }
    symbols.lastIndex = i;
    const symbol = symbols.exec(text)?.[0];
    if (!symbol) reject(positions[start]!, `Caractere inválido: ${char}.`);
    i = symbols.lastIndex;
    emit(start, 'symbol', symbol);
  }
  emit(i, 'eof', '');
  return tokens;
}
