import { reject, type Site } from '../java/syntax';
import { ScriptError } from '../types';
import { quoted } from './types';

export const LIMITS = {
  source: 20_000,
  nodes: 6_000,
  depth: 72,
  frames: 48,
  heap: 48_000,
  collection: 1_000,
  text: 2_000,
} as const;
export type Expr = Site &
  (
    | { tag: 'literal'; literal: 'integer' | 'real' | 'string' | 'char' | 'bool' | 'null'; raw: string }
    | { tag: 'name'; name: string }
    | { tag: 'member'; receiver: Expr; name: string }
    | { tag: 'index'; receiver: Expr; indices: Expr[] }
    | { tag: 'call'; callee: Expr; args: Expr[]; targs?: string[] }
    | { tag: 'new'; type: string; args: Expr[]; size: Expr[] | null; items: Expr[] | null }
    | { tag: 'unary'; op: string; operand: Expr; postfix?: boolean }
    | { tag: 'binary' | 'assignment'; op: string; left: Expr; right: Expr }
    | { tag: 'conditional'; test: Expr; yes: Expr; no: Expr }
    | { tag: 'cast' | 'typeof' | 'default'; type: string; operand: Expr | null }
    | { tag: 'checked'; active: boolean; operand: Expr }
    | { tag: 'lambda'; params: string[]; types: string[]; body: Expr | null; block: Stmt | null }
    | { tag: 'interpolation'; parts: (string | Expr)[] }
    | { tag: 'safe'; receiver: Expr; hole: Expr; access: Expr }
    | { tag: 'is'; operand: Expr; negate: boolean; type: string; value: Expr | null; slot: Slot | null }
    | { tag: 'as'; type: string; operand: Expr }
    | { tag: 'ref'; mode: Mode; operand: Expr | null; slot: Slot | null }
    | { tag: 'group'; items: Expr[]; indexed: boolean }
  );
export type Mode = 'ref' | 'out' | 'in';
export type Slot = Site & {
  type: string;
  name: string;
  init: Expr | null;
  readonly: boolean;
  mode?: Mode;
};
export type Stmt = Site &
  (
    | { tag: 'block'; body: Stmt[] }
    | { tag: 'expr'; expr: Expr }
    | { tag: 'local'; slots: Slot[] }
    | { tag: 'if'; test: Expr; yes: Stmt; no: Stmt | null }
    | { tag: 'while' | 'do'; test: Expr; body: Stmt }
    | { tag: 'for'; init: Stmt[]; test: Expr | null; updates: Expr[]; body: Stmt }
    | { tag: 'foreach'; slot: Slot; source: Expr; body: Stmt }
    | { tag: 'switch'; value: Expr; sections: { labels: (Expr | null)[]; body: Stmt[] }[] }
    | { tag: 'return' | 'throw'; value: Expr | null }
    | {
        tag: 'try';
        body: Stmt;
        handlers: { slot: Slot | null; type: string; filter: Expr | null; body: Stmt }[];
        cleanup: Stmt | null;
      }
    | { tag: 'checked'; active: boolean; body: Stmt }
    | { tag: 'function'; method: Method; slot: Slot }
    | { tag: 'empty' | 'break' | 'continue' }
  );
export type TypeParam = { name: string; constraints: string[] };
export type Method = Site & {
  name: string;
  result: string;
  params: Slot[];
  body: Stmt;
  modifiers: string[];
  constructor: boolean;
  generics: TypeParam[];
  chain?: Site & { to: 'base' | 'this'; args: Expr[] };
};
export type Field = Slot & {
  modifiers: string[];
  property?: {
    get: boolean;
    set: boolean;
    getter?: Method;
    setter?: Method;
    access: Partial<Record<'get' | 'set', string>>;
    init: boolean;
  };
};
export type Decl = Site & {
  /** `opaque` representa um parâmetro de tipo durante a verificação da declaração genérica aberta. */
  kind: 'class' | 'struct' | 'enum' | 'interface' | 'delegate' | 'opaque';
  name: string;
  members: Field[];
  methods: Method[];
  bases: string[];
  modifiers: string[];
  generics: TypeParam[];
};
export type Unit = { imports: ReadonlySet<string>; top: Stmt[]; declarations: Decl[] };

type Token = Site & {
  kind: 'name' | 'symbol' | 'eof' | 'interpolated' | Extract<Expr, { tag: 'literal' }>['literal'];
  text: string;
};
const token =
  /(?<name>[_\p{L}][_\p{L}\p{Nd}]*)|(?<real>(?:(?:[0-9][0-9_]*\.[0-9][0-9_]*|\.[0-9][0-9_]*)(?:[eE][+-]?[0-9][0-9_]*)?[fFdDmM]?|[0-9][0-9_]*(?:[eE][+-]?[0-9][0-9_]*[fFdDmM]?|[fFdDmM])))|(?<integer>(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9][0-9_]*)(?:[uU][lL]?|[lL][uU]?)?)|(?<string>"(?:\\[^\r\n]|[^"\\\r\n])*")|(?<char>'(?:\\[^\r\n]|[^'\\\r\n])*')|(?<symbol>\?\?=?|=>|\+\+|--|&&|\|\||[+*/%&|^!=<>-]=|[(){}[\].,:;?~!+*/%&|^=<>-])/uy;
const reserved = new Set(
  'abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while'.split(
    ' ',
  ),
);
const mods = new Set(
  'public private protected internal static readonly abstract virtual override sealed const'.split(' '),
);
const outside: Readonly<Record<string, string>> = {
  event: 'Evento da linguagem',
  extern: 'extern',
  unsafe: 'unsafe',
  volatile: 'volatile',
  goto: 'goto',
  lock: 'lock',
  fixed: 'fixed',
  using: 'using como instrução',
  stackalloc: 'stackalloc',
  sizeof: 'sizeof',
  params: 'params',
  implicit: 'Conversão definida pelo usuário',
  explicit: 'Conversão definida pelo usuário',
  namespace: 'namespace',
};
/** Palavras contextuais: só contam como recurso quando outra palavra vem em seguida. */
const contextual = new Set(['async', 'await', 'yield', 'partial', 'required', 'record']);
const typeWords = new Set(['class', 'struct', 'enum', 'interface', 'delegate']);
const operators = new Set('+ - * / % & | ^ ! ~ == != < > <= >='.split(' '));
const primitiveTypes = new Set(
  'bool byte char decimal double float int long object sbyte short string uint ulong ushort void'.split(' '),
);

function scan(source: string, start = 0, line = 1, column = 1): Token[] {
  if (source.length > LIMITS.source)
    reject({ line: 1, column: 1 }, 'Fonte C# excede 20.000 caracteres.', 'unsupported');
  const tokens: Token[] = [];
  const consume = (text: string) => {
    const rows = text.split(/\r\n|\n|\r/);
    start += text.length;
    if (rows.length > 1) {
      line += rows.length - 1;
      column = rows.at(-1)!.length + 1;
    } else column += text.length;
  };
  const trivia = /(?:\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/)/y;
  while (start < source.length) {
    trivia.lastIndex = token.lastIndex = start;
    const skipped = trivia.exec(source)?.[0];
    if (skipped) {
      consume(skipped);
      continue;
    }
    if (source.startsWith('/*', start)) reject({ line, column }, 'Comentário C# não encerrado.');
    if (source.startsWith('$"', start)) {
      const text = source.slice(start, interpolatedEnd(source, start, { line, column }));
      tokens.push({ kind: 'interpolated', text, start, end: start + text.length, line, column });
      consume(text);
      continue;
    }
    if (/^(?:@"|"""|\$@|@\$)/.test(source.slice(start, start + 3)))
      reject({ line, column }, 'Texto literal ou bruto fica fora do perfil C#.', 'unsupported');
    const match = token.exec(source);
    if (!match) reject({ line, column }, 'Token C# fora do perfil ou inválido.');
    const text = match[0];
    let kind = Object.keys(match.groups!).find((name) => match.groups![name] !== undefined) as Token['kind'];
    if (text === 'true' || text === 'false') kind = 'bool';
    if (text === 'null') kind = 'null';
    tokens.push({ kind, text, start, end: start + text.length, line, column });
    if (tokens.length > LIMITS.nodes * 2)
      reject({ line, column }, 'Programa C# excede o limite sintático.', 'unsupported');
    consume(text);
  }
  tokens.push({ kind: 'eof', text: '', start, end: start, line, column });
  return tokens;
}

/** Posição da chave que fecha a expressão iniciada em `from`, ou -1. */
function holeEnd(source: string, from: number): number {
  let depth = 1;
  for (let i = from; i < source.length && source[i] !== '\n' && source[i] !== '\r'; i++) {
    const ch = source[i]!;
    const inner =
      (ch === '"' || ch === "'") &&
      /^(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/.exec(source.slice(i, i + LIMITS.text))?.[0];
    if (inner) i += inner.length - 1;
    else if (ch === '{') depth++;
    else if (ch === '}' && !--depth) return i;
  }
  return -1;
}
function interpolatedEnd(source: string, from: number, site: { line: number; column: number }) {
  for (let i = from + 2; i < source.length && source[i] !== '\n' && source[i] !== '\r'; i++) {
    const ch = source[i];
    if (ch === '"') return i + 1;
    if (ch === '\\' || (ch === '{' && source[i + 1] === '{')) i++;
    else if (ch === '{') {
      i = holeEnd(source, i + 1);
      if (i < 0) break;
    }
  }
  return reject(site, 'Texto interpolado C# não encerrado.');
}

const precedence: Record<string, number> = {
  '=': 1,
  '+=': 1,
  '-=': 1,
  '*=': 1,
  '/=': 1,
  '%=': 1,
  '&=': 1,
  '|=': 1,
  '^=': 1,
  '??=': 1,
  '<<=': 1,
  '>>=': 1,
  '>>>=': 1,
  '?': 2,
  '??': 3,
  '||': 4,
  '&&': 5,
  '|': 6,
  '^': 7,
  '&': 8,
  '==': 9,
  '!=': 9,
  '<': 10,
  '<=': 10,
  '>': 10,
  '>=': 10,
  '<<': 11,
  '>>': 11,
  '>>>': 11,
  '+': 12,
  '-': 12,
  '*': 13,
  '/': 13,
  '%': 13,
};

class Parser {
  private index = 0;
  private depth = 0;
  constructor(
    private readonly tokens: Token[],
    private readonly source: string,
  ) {}
  private get next() {
    return this.tokens[this.index + 1];
  }
  private get at() {
    return this.tokens[this.index]!;
  }
  private take() {
    const value = this.at;
    if (value.kind !== 'eof') this.index++;
    return value;
  }
  private span(start: Site): Site {
    return {
      start: start.start,
      end: this.tokens[this.index - 1]?.end ?? start.end,
      line: start.line,
      column: start.column,
    };
  }
  private eat(text: string) {
    if (this.at.text !== text) return false;
    this.take();
    return true;
  }
  private need(text: string) {
    if (!this.eat(text)) reject(this.at, `Esperado ${text}.`);
  }
  private name() {
    if (this.at.kind !== 'name' || reserved.has(this.at.text))
      return reject(this.at, 'Esperado identificador C#.');
    return this.take().text;
  }
  private nested<T>(build: () => T): T {
    if (++this.depth > LIMITS.depth) reject(this.at, 'Profundidade sintática C# excedida.', 'unsupported');
    try {
      return build();
    } finally {
      this.depth--;
    }
  }
  private many<T>(parse: () => T, end: string, trailing = false): T[] {
    const result: T[] = [];
    if (this.eat(end)) return result;
    do {
      result.push(parse());
    } while (this.eat(',') && !(trailing && this.at.text === end));
    this.need(end);
    return result;
  }
  /** Recusa, com nome, uma construção C# válida que o jogo não implementa. */
  private profile() {
    const { text } = this.at;
    if ((contextual.has(text) && this.next?.kind === 'name') || Object.hasOwn(outside, text))
      reject(this.at, `${outside[text] ?? text} fica fora do perfil C#.`, 'unsupported');
  }
  /** Tenta uma leitura. Devolve undefined e restaura a posição quando ela não se aplica. */
  private attempt<T>(read: () => T | undefined): T | undefined {
    const { index, depth } = this;
    try {
      const value = read();
      if (value !== undefined) return value;
    } catch (error) {
      if (!(error instanceof ScriptError) || error.diagnostic.kind === 'unsupported') throw error;
    }
    this.index = index;
    this.depth = depth;
    return undefined;
  }
  private generics(): TypeParam[] {
    if (!this.eat('<')) return [];
    return this.many(() => {
      if (this.at.text === 'in' || this.at.text === 'out')
        reject(this.at, 'Variância de parâmetro de tipo fica fora do perfil C#.', 'unsupported');
      return { name: this.name(), constraints: [] };
    }, '>');
  }
  private constraints(list: TypeParam[]) {
    while (this.at.text === 'where') {
      this.take();
      const site = this.at,
        name = this.name(),
        target = list.find((param) => param.name === name);
      if (!target) return reject(site, `Parâmetro de tipo ${name} não declarado.`);
      this.need(':');
      do {
        if (this.eat('new')) {
          this.need('(');
          this.need(')');
          target.constraints.push('new');
        } else
          target.constraints.push(this.eat('class') ? 'class' : this.eat('struct') ? 'struct' : this.type());
      } while (this.eat(','));
    }
  }
  private type(arrays = true, nullable = true): string {
    let name = primitiveTypes.has(this.at.text) ? this.take().text : this.name();
    for (; this.eat('.');) name += '.' + this.name();
    if (this.eat('<')) name += '<' + this.nested(() => this.many(() => this.type(), '>')).join(',') + '>';
    if (nullable && this.eat('?')) name += '?';
    while (arrays && this.at.text === '[') {
      this.take();
      let rank = '';
      while (this.eat(',')) rank += ',';
      this.need(']');
      name += '[' + rank + ']';
    }
    return name;
  }
  private modifierList(members = false) {
    const list: string[] = [];
    for (;;) {
      this.profile();
      const hiding = this.at.text === 'new' && this.next?.kind === 'name';
      if (!mods.has(this.at.text) && !(members && hiding)) break;
      const entry = this.take();
      if (list.includes(entry.text)) reject(entry, 'Modificador C# duplicado.');
      list.push(entry.text);
    }
    return list;
  }
  private param(): Slot {
    const start = this.at;
    this.profile();
    if (start.text === 'this') reject(start, 'Método de extensão fica fora do perfil C#.', 'unsupported');
    const mode = ['ref', 'out', 'in'].includes(start.text) ? (this.take().text as Mode) : undefined;
    const type = this.type(),
      name = this.name();
    if (this.at.text === '=')
      reject(this.at, 'Parâmetro opcional fica fora do perfil C#. Declare uma sobrecarga.', 'unsupported');
    return { ...this.span(start), type, name, init: null, readonly: mode === 'in', ...(mode && { mode }) };
  }
  private looksLocal() {
    const { index, depth } = this;
    try {
      this.type();
      return this.at.kind === 'name' && !reserved.has(this.at.text);
    } catch {
      return false;
    } finally {
      this.index = index;
      this.depth = depth;
    }
  }
  private initial(): Expr {
    return this.at.text === '{' ? this.nested(() => this.group()) : this.expression();
  }
  private group(): Expr {
    const start = this.at;
    this.need('{');
    const items = this.many(() => this.initial(), '}', true);
    return { ...this.span(start), tag: 'group', items, indexed: false };
  }
  private localFunction(): Stmt | undefined {
    const start = this.at;
    const head = this.attempt(() => {
      const modifiers = this.eat('static') ? ['static'] : [];
      const result = this.type(),
        name = this.name();
      return this.at.text === '(' || this.at.text === '<' ? { modifiers, result, name } : undefined;
    });
    if (!head) return;
    if (this.at.text === '<')
      reject(
        this.at,
        'Função local genérica fica fora do perfil C#. Use um método de classe.',
        'unsupported',
      );
    this.need('(');
    const params = this.many(() => this.param(), ')');
    const method = { ...head, params, generics: [], constructor: false, body: this.body(head.result, start) };
    if (method.body.tag === 'empty') reject(start, 'Função local precisa de corpo.');
    const site = this.span(start);
    const slot: Slot = { ...site, type: '', name: head.name, init: null, readonly: true };
    return { ...site, tag: 'function', method: { ...site, ...method }, slot };
  }
  private body(result: string, start: Site): Stmt {
    if (this.eat('=>')) {
      const value = this.expression();
      this.need(';');
      return result === 'void' ? { ...value, tag: 'expr', expr: value } : { ...value, tag: 'return', value };
    }
    if (this.eat(';')) return { ...this.span(start), tag: 'empty' };
    return this.block();
  }
  private local(start: Site): Stmt {
    const readonly = this.eat('const');
    const type = this.type(),
      slots: Slot[] = [];
    do {
      const loc = this.at,
        name = this.name(),
        init = this.eat('=') ? this.initial() : null;
      slots.push({ ...this.span(loc), type, name, init, readonly });
    } while (this.eat(','));
    this.need(';');
    return { ...this.span(start), tag: 'local', slots };
  }
  private block(): Stmt {
    const start = this.at;
    this.need('{');
    const body: Stmt[] = [];
    while (!this.eat('}')) body.push(this.statement());
    return { ...this.span(start), tag: 'block', body };
  }
  private condition() {
    this.need('(');
    const result = this.expression();
    this.need(')');
    return result;
  }
  private statement(): Stmt {
    return this.nested(() => this.statementCore());
  }
  private statementCore(): Stmt {
    const start = this.at;
    const node = <T extends Omit<Stmt, keyof Site> & { tag: Stmt['tag'] }>(entry: T) => ({
      ...this.span(start),
      ...entry,
    });
    if (this.at.text === '{') return this.block();
    if (this.eat(';')) return node({ tag: 'empty' });
    if (this.eat('if')) {
      const test = this.condition(),
        yes = this.statement(),
        no = this.eat('else') ? this.statement() : null;
      return node({ tag: 'if', test, yes, no });
    }
    if (this.eat('while')) return node({ tag: 'while', test: this.condition(), body: this.statement() });
    if (this.eat('do')) {
      const body = this.statement();
      this.need('while');
      const test = this.condition();
      this.need(';');
      return node({ tag: 'do', test, body });
    }
    if (this.eat('for')) {
      this.need('(');
      const init: Stmt[] = [];
      if (!this.eat(';')) {
        if (this.at.text === 'const' || this.looksLocal()) init.push(this.local(this.at));
        else
          for (const expr of this.many(() => this.expression(), ';'))
            init.push({ ...expr, tag: 'expr', expr });
      }
      const test = this.at.text === ';' ? null : this.expression();
      this.need(';');
      const updates = this.many(() => this.expression(), ')');
      return node({ tag: 'for', init, test, updates, body: this.statement() });
    }
    this.profile();
    if (this.eat('foreach')) {
      this.need('(');
      if (this.at.text === 'var' && this.next?.text === '(')
        reject(this.at, 'Desconstrução fica fora do perfil C#. Use Key e Value.', 'unsupported');
      const slot = this.param();
      this.need('in');
      const source = this.expression();
      this.need(')');
      return node({ tag: 'foreach', slot: { ...slot, readonly: true }, source, body: this.statement() });
    }
    if (this.eat('switch')) {
      const value = this.condition(),
        sections: Extract<Stmt, { tag: 'switch' }>['sections'] = [];
      this.need('{');
      while (!this.eat('}')) {
        const labels: (Expr | null)[] = [];
        do {
          if (this.eat('default')) labels.push(null);
          else {
            this.need('case');
            labels.push(this.expression());
          }
          this.need(':');
        } while (this.at.text === 'case' || this.at.text === 'default');
        const body: Stmt[] = [];
        while (!['case', 'default', '}'].includes(this.at.text)) body.push(this.statement());
        sections.push({ labels, body });
      }
      return node({ tag: 'switch', value, sections });
    }
    if (this.eat('try')) {
      const body = this.block(),
        handlers: Extract<Stmt, { tag: 'try' }>['handlers'] = [];
      while (this.eat('catch')) {
        let type = 'Exception',
          slot: Slot | null = null;
        if (this.eat('(')) {
          const loc = this.at;
          type = this.type();
          if (this.at.text !== ')')
            slot = { ...this.span(loc), type, name: this.name(), init: null, readonly: false };
          this.need(')');
        }
        const filter = this.at.text === 'when' && this.take() ? this.condition() : null;
        handlers.push({ type, slot, filter, body: this.block() });
      }
      const cleanup = this.eat('finally') ? this.block() : null;
      if (!cleanup && !handlers.length) reject(start, 'try exige catch ou finally.');
      return node({ tag: 'try', body, handlers, cleanup });
    }
    if (['checked', 'unchecked'].includes(start.text) && this.tokens[this.index + 1]?.text === '{') {
      this.take();
      return node({ tag: 'checked', active: start.text === 'checked', body: this.block() });
    }
    if (this.eat('return') || this.eat('throw')) {
      const value = this.at.text === ';' ? null : this.expression();
      this.need(';');
      return node({ tag: start.text === 'return' ? 'return' : 'throw', value });
    }
    if (this.eat('break') || this.eat('continue')) {
      this.need(';');
      return node({ tag: start.text === 'break' ? 'break' : 'continue' });
    }
    const declared = this.localFunction();
    if (declared) return declared;
    if (start.text === 'const' || this.looksLocal()) return this.local(start);
    const expr = this.expression();
    this.need(';');
    return node({ tag: 'expr', expr });
  }

  expression(min = 1): Expr {
    return this.nested(() => {
      let left = this.prefix();
      for (;;) {
        let op = this.at.text,
          length = 1;
        if (op === 'is' || op === 'as') {
          if (precedence['<']! < min) break;
          this.take();
          left =
            op === 'is'
              ? this.pattern(left)
              : { ...this.span(left), tag: 'as', type: this.type(true, false), operand: left };
          continue;
        }
        if (op === 'switch') reject(this.at, 'switch como expressão fica fora do perfil C#.', 'unsupported');
        if (
          (op === '<' || op === '>') &&
          this.tokens[this.index + 1]?.text === op &&
          this.at.end === this.tokens[this.index + 1]?.start
        ) {
          op += op;
          length++;
          if (
            op === '>>' &&
            this.tokens[this.index + 2]?.text === '>' &&
            this.tokens[this.index + 1]?.end === this.tokens[this.index + 2]?.start
          ) {
            op = '>>>';
            length++;
          }
        }
        const last = this.tokens[this.index + length - 1]!,
          after = this.tokens[this.index + length];
        if (
          ['<', '>', '<<', '>>'].includes(op) &&
          after?.text === last.text + '=' &&
          after.start === last.end
        ) {
          op += after.text;
          length++;
        }
        const p = precedence[op];
        if (!p || p < min) break;
        for (let i = 0; i < length; i++) this.take();
        if (op === '?') {
          const yes = this.expression();
          this.need(':');
          left = { ...this.span(left), tag: 'conditional', test: left, yes, no: this.expression(p - 1) };
        } else {
          const right = this.expression(p + (p === 1 || op === '??' ? 0 : 1));
          left = { ...this.span(left), tag: p === 1 ? 'assignment' : 'binary', op, left, right };
        }
      }
      return left;
    });
  }

  private pattern(operand: Expr): Expr {
    const negate = this.at.text === 'not' && !!this.take(),
      loc = this.at,
      done = { tag: 'is', operand, negate } as const;
    if (['integer', 'real', 'string', 'char', 'bool', 'null'].includes(loc.kind) || loc.text === '-') {
      const value = this.prefix();
      return { ...this.span(operand), ...done, type: '', value, slot: null };
    }
    if (['<', '>', '<=', '>=', '{', '(', '[', 'var'].includes(loc.text))
      reject(loc, 'Este padrão fica fora do perfil C#. Use comparação ou tipo.', 'unsupported');
    const type = this.type(true, false);
    let slot: Slot | null = null;
    if (this.at.kind === 'name' && !reserved.has(this.at.text)) {
      if (negate || ['and', 'or', 'when'].includes(this.at.text))
        reject(this.at, 'Este padrão fica fora do perfil C#. Use comparação ou tipo.', 'unsupported');
      const site = this.at;
      slot = { ...this.span(site), type, name: this.name(), init: null, readonly: false };
    }
    return { ...this.span(operand), ...done, type, value: null, slot };
  }
  private argument(): Expr {
    const start = this.at;
    if (start.kind === 'name' && this.next?.text === ':')
      reject(start, 'Argumento nomeado fica fora do perfil C#.', 'unsupported');
    if (!['ref', 'out', 'in'].includes(start.text)) return this.expression();
    const mode = this.take().text as Mode;
    if (mode === 'out') {
      const discard = this.at.text === '_' && [',', ')'].includes(this.next?.text ?? '');
      if (discard || this.looksLocal()) {
        const type = discard ? 'var' : this.type(),
          slot = { ...this.at, type, name: this.name(), init: null, readonly: false };
        return { ...this.span(start), tag: 'ref', mode, operand: null, slot };
      }
    }
    const operand = this.prefix();
    return { ...this.span(start), tag: 'ref', mode, operand, slot: null };
  }
  private args() {
    return this.many(() => this.argument(), ')');
  }
  private prefix(): Expr {
    const start = this.at;
    if (['+', '-', '~', '!', '++', '--'].includes(start.text)) {
      this.take();
      const operand = this.nested(() => this.prefix());
      return { ...this.span(start), tag: 'unary', op: start.text, operand };
    }
    return this.postfix(this.primary(), start);
  }
  private postfix(value: Expr, start: Token): Expr {
    for (;;) {
      if (this.at.text === '<' && (value.tag === 'name' || value.tag === 'member')) {
        const targs = this.attempt(() => {
          this.take();
          const list = this.many(() => this.type(), '>');
          return this.at.text === '(' || (this.at.text === '.' && value.tag === 'name') ? list : undefined;
        });
        if (!targs) return value;
        if (this.eat('(')) {
          const args = this.args();
          value = { ...this.span(start), tag: 'call', callee: value, args, targs };
        } else if (value.tag === 'name') value = { ...value, name: `${value.name}<${targs.join(',')}>` };
        continue;
      }
      const link = this.next;
      if (this.at.text === '?' && this.at.end === link?.start && ['.', '['].includes(link.text)) {
        const hole: Expr = { ...this.take(), tag: 'name', name: '?' };
        const access = this.postfix(hole, start);
        return { ...this.span(start), tag: 'safe', receiver: value, hole, access };
      }
      if (this.eat('.')) {
        const name = this.name();
        value = { ...this.span(start), tag: 'member', receiver: value, name };
      } else if (this.eat('(')) {
        const args = this.args();
        value = { ...this.span(start), tag: 'call', callee: value, args };
      } else if (this.eat('[')) {
        const indices = this.many(() => this.expression(), ']');
        value = { ...this.span(start), tag: 'index', receiver: value, indices };
      } else if (this.eat('++') || this.eat('--'))
        return {
          ...this.span(start),
          tag: 'unary',
          op: this.tokens[this.index - 1]!.text,
          operand: value,
          postfix: true,
        };
      else return value;
    }
  }
  private primary(): Expr {
    const loc = this.at;
    if (
      loc.kind === 'integer' ||
      loc.kind === 'real' ||
      loc.kind === 'string' ||
      loc.kind === 'char' ||
      loc.kind === 'bool' ||
      loc.kind === 'null'
    ) {
      this.take();
      return { ...loc, tag: 'literal', literal: loc.kind, raw: loc.text };
    }
    if (loc.kind === 'interpolated') return this.interpolation(this.take());
    if (this.eat('new')) {
      const implied = this.at.text === '(' || this.at.text === '[';
      if (this.at.text === '{') reject(loc, 'Tipo anônimo fica fora do perfil C#.', 'unsupported');
      let type = implied ? 'var' : this.type(false),
        args: Expr[] = [],
        size: Expr[] | null = null,
        items: Expr[] | null = null;
      if (this.eat('[')) {
        let commas = '';
        while (this.eat(',')) commas += ',';
        size = this.many(() => this.expression(), ']');
        type += '[' + (commas || ','.repeat(Math.max(0, size.length - 1))) + ']';
        while (this.eat('[')) {
          this.need(']');
          type += '[]';
        }
      } else if (this.at.text !== '{') {
        this.need('(');
        args = this.args();
      }
      if (this.eat('{')) items = this.many(() => this.element(), '}', true);
      return { ...this.span(loc), tag: 'new', type, args, size, items };
    }
    if (this.eat('typeof') || this.eat('default')) {
      if (loc.text === 'default' && this.at.text !== '(')
        return { ...loc, tag: 'default', type: 'var', operand: null };
      this.need('(');
      const type = this.type();
      this.need(')');
      return { ...this.span(loc), tag: loc.text === 'typeof' ? 'typeof' : 'default', type, operand: null };
    }
    if (this.eat('checked') || this.eat('unchecked')) {
      const operand = this.condition();
      return { ...this.span(loc), tag: 'checked', active: loc.text === 'checked', operand };
    }
    if (this.eat('(')) {
      const names = this.attempt(() => {
        const list = this.many(() => this.name(), ')');
        return this.eat('=>') ? list : undefined;
      });
      if (names) return this.lambda(loc, names, []);
      const slots = this.attempt(() => {
        const list = this.many(() => this.param(), ')');
        return this.eat('=>') ? list : undefined;
      });
      if (slots) {
        if (slots.some((slot) => slot.mode))
          reject(loc, 'Lambda com ref, out ou in fica fora do perfil C#.', 'unsupported');
        return this.lambda(
          loc,
          slots.map((slot) => slot.name),
          slots.map((slot) => slot.type),
        );
      }
      const type = this.attempt(() => {
        const predefined = primitiveTypes.has(this.at.text),
          candidate = this.type();
        if (!this.eat(')')) return undefined;
        const { kind, text } = this.at;
        const operand =
          ['(', '~', '!'].includes(text) ||
          (!['symbol', 'eof'].includes(kind) && !['is', 'as', 'switch'].includes(text));
        return operand || predefined || /[<[?]/.test(candidate) ? candidate : undefined;
      });
      if (type) {
        const operand = this.nested(() => this.prefix());
        return { ...this.span(loc), tag: 'cast', type, operand };
      }
      const inner = this.expression();
      if (this.at.text === ',')
        reject(this.at, 'Tuplas ficam fora do perfil C#. Use struct ou array.', 'unsupported');
      this.need(')');
      return inner;
    }
    if (this.eat('this') || this.eat('base')) return { ...loc, tag: 'name', name: loc.text };
    if (primitiveTypes.has(loc.text) && this.tokens[this.index + 1]?.text === '.') {
      this.take();
      return { ...loc, tag: 'name', name: loc.text };
    }
    this.profile();
    if (loc.text === 'throw') reject(loc, 'throw como expressão fica fora do perfil C#.', 'unsupported');
    if (loc.text === 'delegate') reject(loc, 'Use uma lambda no lugar de delegate anônimo.', 'unsupported');
    if (loc.text === '[') reject(loc, 'Expressão de coleção fica fora do perfil C#. Use new.', 'unsupported');
    const name = this.name();
    if (this.eat('=>')) return this.lambda(loc, [name], []);
    return { ...loc, tag: 'name', name };
  }
  private lambda(loc: Token, params: string[], types: string[]): Expr {
    const block = this.at.text === '{' ? this.nested(() => this.block()) : null,
      body = block ? null : this.expression();
    return { ...this.span(loc), tag: 'lambda', params, types, body, block };
  }
  /** Item de inicializador: valor, grupo `{ chave, valor }` ou `[chave] = valor`. */
  private element(): Expr {
    const start = this.at;
    if (!this.eat('[')) return this.initial();
    const key = this.expression();
    this.need(']');
    this.need('=');
    const items = [key, this.initial()];
    return { ...this.span(start), tag: 'group', items, indexed: true };
  }
  private interpolation(site: Token): Expr {
    const parts: (string | Expr)[] = [],
      { text } = site;
    let plain = '';
    const close = () => {
      if (plain) parts.push(quoted(`"${plain}"`, site));
      plain = '';
    };
    for (let i = 2; i < text.length - 1; i++) {
      const ch = text[i]!;
      if (ch === '\\') plain += ch + text[++i]!;
      else if (ch === '{' && text[i + 1] !== '{') {
        close();
        const end = holeEnd(text, i + 1),
          from = site.start + i + 1;
        const tokens = scan(this.source.slice(0, site.start + end), from, site.line, site.column + i + 1);
        const inner = new Parser(tokens, this.source);
        parts.push(this.nested(() => inner.expression()));
        if ([':', ','].includes(inner.at.text))
          reject(inner.at, 'Formato em texto interpolado fica fora do perfil C#.', 'unsupported');
        if (inner.at.kind !== 'eof') reject(inner.at, 'Esperado }.');
        i = end;
      } else if (ch === '{' || ch === '}') {
        if (text[++i] !== ch) reject(site, 'Chave sem par em texto interpolado.');
        plain += ch;
      } else plain += ch;
    }
    close();
    return { ...site, tag: 'interpolation', parts };
  }

  private declaration(modifiers: string[]): Decl {
    const start = this.take(),
      kind = start.text as Decl['kind'],
      result = kind === 'delegate' ? this.type() : '',
      name = this.name(),
      generics = this.generics(),
      bases: string[] = [];
    if (kind === 'delegate') {
      this.need('(');
      const params = this.many(() => this.param(), ')');
      this.constraints(generics);
      this.need(';');
      const site = this.span(start),
        invoke: Method = {
          ...site,
          name: 'Invoke',
          result,
          params,
          body: { ...site, tag: 'empty' },
          modifiers: ['public'],
          constructor: false,
          generics: [],
        };
      return { ...site, kind, name, members: [], methods: [invoke], bases, modifiers, generics };
    }
    if (this.at.text === '(')
      reject(this.at, 'Construtor primário fica fora do perfil C#. Declare o construtor.', 'unsupported');
    if (this.eat(':'))
      do {
        bases.push(this.type());
      } while (this.eat(','));
    this.constraints(generics);
    this.need('{');
    const members: Field[] = [],
      methods: Method[] = [];
    if (kind === 'enum') {
      for (const field of this.many(
        () => {
          const loc = this.at,
            label = this.name(),
            init = this.eat('=') ? this.expression() : null;
          return {
            ...this.span(loc),
            name: label,
            type: name,
            init,
            readonly: true,
            modifiers: ['public', 'static', 'const'],
          };
        },
        '}',
        true,
      ))
        members.push(field);
    } else
      while (!this.eat('}')) {
        const loc = this.at,
          flags = this.modifierList(true);
        if (typeWords.has(this.at.text))
          reject(
            this.at,
            'Tipo aninhado fica fora do perfil C#. Declare-o no nível do arquivo.',
            'unsupported',
          );
        if (this.at.text === '~') reject(this.at, 'Finalizador fica fora do perfil C#.', 'unsupported');
        const constructor = this.at.text === name && this.tokens[this.index + 1]?.text === '(';
        const type = constructor ? 'void' : this.type();
        if (this.at.text === 'this')
          reject(this.at, 'Indexador do usuário fica fora do perfil C#.', 'unsupported');
        let member: string;
        if (this.eat('operator')) {
          if (
            !operators.has(this.at.text) ||
            (this.at.text === this.next?.text && this.at.end === this.next.start)
          )
            reject(this.at, `operator ${this.at.text} fica fora do perfil C#.`, 'unsupported');
          member = 'operator ' + this.take().text;
          if (!flags.includes('static') || !flags.includes('public'))
            reject(loc, 'Operador do usuário precisa ser public static.');
        } else member = this.name();
        const own = this.generics();
        if (this.eat('(')) {
          const params = this.many(() => this.param(), ')');
          let chain: Method['chain'];
          const site = this.at;
          if (constructor && this.eat(':')) {
            const to = this.eat('this') ? 'this' : 'base';
            if (to === 'base') this.need('base');
            this.need('(');
            const args = this.args();
            chain = { ...this.span(site), to, args };
          }
          this.constraints(own);
          const body = this.body(type, loc);
          methods.push({
            ...this.span(loc),
            name: member,
            result: type,
            params,
            body,
            modifiers: flags,
            constructor,
            generics: own,
            ...(chain && { chain }),
          });
        } else {
          if (own.length) reject(loc, 'Campo não aceita parâmetros de tipo.');
          let property: Field['property'];
          const arrow = this.at.text === '=>';
          if (arrow || this.eat('{')) {
            property = { get: false, set: false, access: {}, init: false };
            while (arrow ? !property.get : !this.eat('}')) {
              const location = this.at,
                access = arrow ? [] : this.modifierList(),
                word = arrow ? 'get' : this.name(),
                accessor = word === 'init' ? 'set' : word;
              if ((accessor !== 'get' && accessor !== 'set') || property[accessor])
                return reject(location, 'Acessor de propriedade inválido.');
              property[accessor] = true;
              property.init ||= word === 'init';
              if (access[0]) property.access[accessor] = access[0];
              if (this.eat(';')) continue;
              const reading = accessor === 'get';
              const body = this.body(reading ? type : 'void', location);
              const method: Method = {
                ...this.span(location),
                name: '$' + accessor + '_' + member,
                result: reading ? type : 'void',
                params: reading ? [] : [{ ...location, name: 'value', type, init: null, readonly: false }],
                body,
                modifiers: flags,
                constructor: false,
                generics: [],
              };
              methods.push(method);
              if (reading) property.getter = method;
              else property.setter = method;
            }
            if (
              (property.getter || property.setter) &&
              ((property.get && !property.getter) || (property.set && !property.setter))
            )
              reject(loc, 'Use corpos nos dois acessores da propriedade.');
          }
          const init = this.eat('=') ? this.initial() : null;
          if (init && (property?.getter || property?.setter))
            reject(loc, 'Inicialização exige propriedade automática.');
          const readonly = flags.includes('const') || flags.includes('readonly');
          members.push({ ...this.span(loc), name: member, type, init, readonly, modifiers: flags, property });
          if (!property)
            while (this.eat(',')) {
              const next = this.at,
                name = this.name(),
                init = this.eat('=') ? this.initial() : null;
              members.push({ ...this.span(next), name, type, init, readonly, modifiers: flags });
            }
          if (!property || init) this.need(';');
        }
      }
    return { ...this.span(start), kind, name, members, methods, bases, modifiers, generics };
  }
  unit(): Unit {
    const imports = new Set<string>(),
      top: Stmt[] = [],
      declarations: Decl[] = [];
    while (this.eat('using')) {
      const statically = this.eat('static');
      let name = this.name();
      while (this.eat('.')) name += '.' + this.name();
      this.need(';');
      if (
        !(statically
          ? name === 'Dungeon.Game'
          : ['System', 'System.Collections.Generic', 'Dungeon'].includes(name))
      )
        reject(this.tokens[this.index - 1]!, `Importação C# fora do perfil: ${name}.`, 'unsupported');
      imports.add(statically ? 'static ' + name : name);
    }
    while (this.at.kind !== 'eof') {
      const save = this.index,
        modifiers = this.modifierList();
      if (typeWords.has(this.at.text)) declarations.push(this.declaration(modifiers));
      else {
        this.index = save;
        if (declarations.length) reject(this.at, 'Instruções de nível superior devem preceder tipos.');
        top.push(this.statement());
      }
    }
    return { imports, top, declarations };
  }
  watch() {
    const expr = this.expression();
    if (this.at.kind !== 'eof') reject(this.at, 'Fim da expressão esperado.');
    return expr;
  }
}

export const parseCSharp = (source: string) => new Parser(scan(source), source).unit();
export const parseCSharpWatch = (source: string) => new Parser(scan(source), source).watch();
