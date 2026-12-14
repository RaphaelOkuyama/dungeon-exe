import { ScriptError } from '../types';
import { lexJava, type JavaToken } from './lexer';
import {
  JAVA_LIMITS,
  reject,
  type Block,
  type Expression,
  type JavaClass,
  type JavaField,
  type JavaMethod,
  type JavaUnit,
  type LiteralKind,
  type Site,
  type Statement,
  type TypeParameter,
  type Variable,
} from './syntax';

export { decodeJavaQuoted } from './lexer';

const modifiers = new Set([
  'abstract',
  'default',
  'final',
  'private',
  'protected',
  'public',
  'static',
  'strictfp',
]);
const primitives = new Set(['boolean', 'byte', 'short', 'int', 'long', 'char', 'float', 'double', 'void']);
const literals = new Set<string>(['int', 'long', 'float', 'double', 'char', 'boolean', 'String', 'null']);
const assignments = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=']);
const precedence = new Map(
  Object.entries({
    '||': 1,
    '&&': 2,
    '|': 3,
    '^': 4,
    '&': 5,
    '==': 6,
    '!=': 6,
    '<': 7,
    '>': 7,
    '<=': 7,
    '>=': 7,
    instanceof: 7,
    '<<': 8,
    '>>': 8,
    '>>>': 8,
    '+': 9,
    '-': 9,
    '*': 10,
    '/': 10,
    '%': 10,
  }),
);
const unsupported = new Set([
  'assert',
  'enum',
  'native',
  'package',
  'record',
  'sealed',
  'synchronized',
  'transient',
  'volatile',
  'yield',
  '@',
  '->',
  '::',
]);

class Parser {
  private offset = 0;
  private nesting = 0;
  private nodes = 0;
  private readonly tokens: JavaToken[];
  private readonly grouped = new WeakSet<Expression>();

  constructor(source: string) {
    this.tokens = lexJava(source);
  }

  private peek(ahead = 0): JavaToken {
    return this.tokens[Math.min(this.offset + ahead, this.tokens.length - 1)]!;
  }

  private at(value: string): boolean {
    return this.peek().text === value;
  }

  private consume(): JavaToken {
    const token = this.peek();
    if (token.kind === 'eof') reject(token, 'Fim inesperado do código Java.');
    this.offset++;
    return token;
  }

  private accept(value: string): JavaToken | undefined {
    return this.at(value) ? this.consume() : undefined;
  }

  private expect(value: string): JavaToken {
    const found = this.accept(value);
    if (!found) this.unexpected(`Esperava ${JSON.stringify(value)}.`);
    return found;
  }

  private unexpected(message: string): never {
    const token = this.peek();
    if (unsupported.has(token.text)) reject(token, `${token.text} está fora do perfil Java.`, 'unsupported');
    return reject(token, message);
  }

  private identifier(): string {
    if (this.peek().kind !== 'identifier') this.unexpected('Esperava um identificador Java.');
    return this.consume().text;
  }

  private inside<T>(read: () => T): T {
    if (++this.nesting > JAVA_LIMITS.nesting)
      reject(this.peek(), 'A sintaxe Java ultrapassa o limite de profundidade.');
    try {
      return read();
    } finally {
      this.nesting--;
    }
  }

  private node<const T extends object>(start: Site, fields: T): Site & T {
    if (++this.nodes > JAVA_LIMITS.nodes) reject(start, 'Limite de nós Java atingido.');
    const end = this.tokens[this.offset - 1]?.end ?? start.end;
    return { line: start.line, column: start.column, start: start.start, end, ...fields };
  }

  private commaList<T>(read: () => T): T[] {
    const list = [read()];
    while (this.accept(',')) list.push(read());
    return list;
  }

  private readModifiers(): string[] {
    const found: string[] = [];
    while (modifiers.has(this.peek().text)) {
      const token = this.consume();
      if (found.includes(token.text)) reject(token, `Modificador ${token.text} repetido.`);
      found.push(token.text);
    }
    return found;
  }

  private dimensions(): string {
    let suffix = '';
    while (this.at('[') && this.peek(1).text === ']') {
      this.consume();
      this.consume();
      suffix += '[]';
    }
    return suffix;
  }

  private type(arrays = true, diamond = false): string {
    return this.inside(() => {
      const part = (primitive = false) => {
        const token = this.peek();
        let result = primitive && primitives.has(token.text) ? this.consume().text : this.identifier();
        if (this.accept('<')) {
          if (primitives.has(result)) reject(token, 'Tipo primitivo não recebe argumentos de tipo.');
          if (diamond && this.accept('>')) return result + '<>';
          result +=
            '<' +
            this.commaList(() => {
              if (this.at('?'))
                reject(this.peek(), 'Argumentos coringa indisponíveis no perfil Java.', 'unsupported');
              return this.type();
            }).join(',') +
            '>';
          this.expect('>');
        }
        return result;
      };
      let type = part(true);
      if (!primitives.has(type)) while (this.accept('.')) type += '.' + part();
      return type + (arrays ? this.dimensions() : '');
    });
  }

  private declarator(base: string, isFinal: boolean, initAllowed: boolean): Variable {
    const start = this.peek();
    const name = this.identifier();
    const type = base + this.dimensions();
    const init = initAllowed && this.accept('=') ? this.initializer() : null;
    return this.node(start, { name, type, final: isFinal, init });
  }

  private parameter(): Variable {
    const isFinal = !!this.accept('final');
    const type = this.type();
    if (!this.accept('...')) return this.declarator(type, isFinal, false);
    const variable = this.declarator(`${type}[]`, isFinal, false);
    if (!this.at(')')) this.unexpected('O parâmetro variádico precisa ser o último.');
    return { ...variable, varargs: true };
  }

  private typeParameters(): TypeParameter[] {
    if (!this.accept('<')) return [];
    const found = this.commaList(() => {
      const token = this.peek();
      const name = this.identifier();
      const bound = this.accept('extends') ? this.type() : 'Object';
      if (this.at('&')) reject(this.peek(), 'Limites múltiplos ficam fora do perfil Java.', 'unsupported');
      return { name, bound, token };
    });
    this.expect('>');
    for (const [i, { name, token }] of found.entries())
      if (found.findIndex((other) => other.name === name) !== i)
        reject(token, `Parâmetro de tipo ${name} repetido.`);
    return found.map(({ name, bound }) => ({ name, bound }));
  }

  private readClass(): JavaClass {
    const start = this.peek();
    const flags = this.readModifiers();
    const isInterface = !!this.accept('interface');
    if (!isInterface) this.expect('class');
    const name = this.identifier();
    const typeParams = this.typeParameters();
    let parent: string | null = null;
    let interfaces: string[] = [];
    if (this.accept('extends')) {
      if (isInterface) interfaces = this.commaList(() => this.type());
      else parent = this.type();
    }
    if (!isInterface && this.accept('implements')) interfaces = this.commaList(() => this.type());
    this.expect('{');
    const members: (JavaMethod | JavaField)[] = [];
    while (!this.at('}')) {
      if (this.accept(';')) continue;
      members.push(...this.member(name));
    }
    const close = this.expect('}').start;
    return this.node(start, {
      name,
      interface: isInterface,
      typeParams,
      modifiers: flags,
      parent,
      interfaces,
      members,
      close,
    });
  }

  private member(owner: string): (JavaMethod | JavaField)[] {
    const start = this.peek();
    const flags = this.readModifiers();
    if (this.at('{') || this.at('class') || this.at('interface'))
      reject(
        this.peek(),
        'Tipo aninhado ou bloco de inicialização indisponível no perfil Java.',
        'unsupported',
      );
    const typeParams = this.typeParameters();
    const constructorMethod = this.at(owner) && this.peek(1).text === '(';
    const base = constructorMethod ? 'void' : this.type();
    const nameToken = this.peek();
    const name = this.identifier();
    if (this.accept('(')) {
      const params = this.at(')') ? [] : this.commaList(() => this.parameter());
      this.expect(')');
      const type = base + this.dimensions();
      if (this.at('throws'))
        reject(this.peek(), 'Cláusulas throws indisponíveis no perfil Java.', 'unsupported');
      const body = this.accept(';') ? null : this.block();
      return [
        this.node(start, {
          kind: 'method',
          name,
          type,
          constructorMethod,
          typeParams,
          modifiers: flags,
          params,
          body,
        }),
      ];
    }
    this.offset--;
    const fields = this.commaList(() => this.declarator(base, flags.includes('final'), true)).map(
      (variable): JavaField => ({
        ...variable,
        kind: 'field',
        modifiers: flags,
      }),
    );
    if (constructorMethod || typeParams.length) reject(nameToken, 'Esperava parâmetros e corpo.');
    this.expect(';');
    return fields;
  }

  readUnit(): JavaUnit {
    const imports: JavaUnit['imports'] = [];
    while (this.at('import')) {
      const start = this.consume();
      const isStatic = !!this.accept('static');
      let name = this.identifier();
      while (this.accept('.')) {
        if (this.accept('*')) {
          name += '.*';
          break;
        }
        name += '.' + this.identifier();
      }
      this.expect(';');
      imports.push({ name, static: isStatic, site: this.node(start, {}) });
    }
    const classes: JavaClass[] = [];
    while (this.peek().kind !== 'eof') {
      if (!this.accept(';')) classes.push(this.readClass());
    }
    return { imports, classes };
  }

  readExpression(): Expression {
    const expression = this.expression();
    if (this.peek().kind !== 'eof') this.unexpected('Texto após a expressão Java.');
    return expression;
  }

  readType(): string {
    const type = this.type();
    if (this.peek().kind !== 'eof') this.unexpected('Texto após o tipo Java.');
    return type;
  }

  private block(): Block {
    const start = this.expect('{');
    const body: Statement[] = [];
    while (!this.at('}')) body.push(this.statement());
    this.expect('}');
    return this.node(start, { kind: 'block', body });
  }

  private parenthesized(): Expression {
    this.expect('(');
    const value = this.expression();
    this.expect(')');
    return value;
  }

  private declaration(): { type: string; final: boolean } | undefined {
    const checkpoint = this.offset;
    const final = !!this.accept('final');
    try {
      const type = this.type();
      if (this.peek().kind === 'identifier') return { type, final };
    } catch (error) {
      if (!(error instanceof ScriptError) || error.diagnostic.kind !== 'syntax') throw error;
    }
    this.offset = checkpoint;
    return undefined;
  }

  private statementExpression(): Expression {
    const expression = this.expression();
    const effect =
      ['call', 'assign', 'new'].includes(expression.kind) ||
      (expression.kind === 'unary' && (expression.op === '++' || expression.op === '--'));
    if (!effect || this.grouped.has(expression))
      reject(expression, 'Esta expressão não é uma instrução Java.');
    return expression;
  }

  private embedded(): Statement {
    const statement = this.statement();
    if (statement.kind === 'vars') reject(statement, 'Declare a variável dentro de um bloco.');
    return statement;
  }

  private statement(): Statement {
    return this.inside(() => {
      const start = this.peek();
      if (this.at('{')) return this.block();
      if (this.accept(';')) return this.node(start, { kind: 'empty' });
      if (this.accept('if')) {
        const test = this.parenthesized();
        const yes = this.embedded();
        const no = this.accept('else') ? this.embedded() : null;
        return this.node(start, { kind: 'if', test, yes, no });
      }
      if (this.accept('while')) {
        const test = this.parenthesized();
        const body = this.embedded();
        return this.node(start, { kind: 'while', test, body });
      }
      if (this.accept('do')) {
        const body = this.embedded();
        this.expect('while');
        const test = this.parenthesized();
        this.expect(';');
        return this.node(start, { kind: 'do', test, body });
      }
      if (this.accept('for')) return this.forStatement(start);
      if (this.accept('switch')) return this.switchStatement(start);
      if (this.accept('try')) return this.tryStatement(start);
      if (this.accept('return')) {
        const value = this.at(';') ? null : this.expression();
        this.expect(';');
        return this.node(start, { kind: 'return', value });
      }
      if (this.accept('throw')) {
        const value = this.expression();
        this.expect(';');
        return this.node(start, { kind: 'throw', value });
      }
      if (start.text === 'break' || start.text === 'continue') {
        this.consume();
        this.expect(';');
        return this.node(start, { kind: start.text });
      }
      if (this.peek(1).text === ':') reject(start, 'Rótulos indisponíveis no perfil Java.', 'unsupported');
      const variable = this.declaration();
      if (variable) {
        const variables = this.commaList(() => this.declarator(variable.type, variable.final, true));
        this.expect(';');
        return this.node(start, { kind: 'vars', variables });
      }
      const expression = this.statementExpression();
      this.expect(';');
      return this.node(start, { kind: 'expr', expression });
    });
  }

  private forStatement(start: Site): Statement {
    this.expect('(');
    const init: Statement[] = [];
    const begin = this.peek();
    if (!this.at(';')) {
      const decl = this.declaration();
      if (decl) {
        const variable = this.declarator(decl.type, decl.final, true);
        if (this.accept(':')) {
          if (variable.init) reject(variable, 'A variável do laço aprimorado não tem inicializador.');
          const iterable = this.expression();
          this.expect(')');
          return this.node(start, { kind: 'foreach', variable, iterable, body: this.embedded() });
        }
        const variables = [variable];
        while (this.accept(',')) variables.push(this.declarator(decl.type, decl.final, true));
        init.push(this.node(begin, { kind: 'vars', variables }));
      } else {
        do {
          const at = this.peek();
          init.push(this.node(at, { kind: 'expr', expression: this.statementExpression() }));
        } while (this.accept(','));
      }
    }
    this.expect(';');
    const test = this.at(';') ? null : this.expression();
    this.expect(';');
    const update = this.at(')') ? [] : this.commaList(() => this.statementExpression());
    this.expect(')');
    return this.node(start, { kind: 'for', init, test, update, body: this.embedded() });
  }

  private switchStatement(start: Site): Statement {
    const value = this.parenthesized();
    this.expect('{');
    const cases: Extract<Statement, { kind: 'switch' }>['cases'] = [];
    let style: boolean | undefined;
    while (!this.at('}')) {
      if (this.accept('default')) cases.push({ label: null, body: [] });
      else {
        this.expect('case');
        for (const label of this.commaList(() => this.conditional())) cases.push({ label, body: [] });
      }
      const body = cases.at(-1)!.body;
      const arrow = !!this.accept('->');
      if (style !== undefined && arrow !== style)
        this.unexpected('Use só ":" ou só "->" nos rótulos do switch.');
      style = arrow;
      if (arrow) {
        cases.at(-1)!.arrow = true;
        const statement = this.statement();
        if (!['block', 'expr', 'throw'].includes(statement.kind))
          reject(statement, 'Depois de -> use uma expressão, um bloco ou throw.');
        body.push(statement);
        continue;
      }
      this.expect(':');
      while (!this.at('case') && !this.at('default') && !this.at('}')) body.push(this.statement());
    }
    this.expect('}');
    return this.node(start, { kind: 'switch', value, cases });
  }

  private tryStatement(start: Site): Statement {
    if (this.at('(')) reject(this.peek(), 'Try com recursos indisponível no perfil Java.', 'unsupported');
    const body = this.block();
    const catches: Extract<Statement, { kind: 'try' }>['catches'] = [];
    while (this.accept('catch')) {
      this.expect('(');
      const variable = this.parameter();
      this.expect(')');
      catches.push({ variable, body: this.block() });
    }
    const cleanup = this.accept('finally') ? this.block() : null;
    if (!catches.length && !cleanup) reject(start, 'Try requer catch ou finally.');
    return this.node(start, { kind: 'try', body, catches, cleanup });
  }

  private operator(): { op: string; width: number } {
    const first = this.peek();
    if (first.text !== '<' && first.text !== '>') return { op: first.text, width: 1 };
    let op = first.text;
    let width = 1;
    const max = op === '>' ? 3 : 2;
    while (
      width < max &&
      this.peek(width).text === first.text &&
      this.peek(width - 1).end === this.peek(width).start
    ) {
      op += this.peek(width).text;
      width++;
    }
    if (this.peek(width).text === '=' && this.peek(width - 1).end === this.peek(width).start)
      return { op: op + '=', width: width + 1 };
    return { op, width };
  }

  /** `x ->`, `() ->`, `(a, b) ->` ou `(int a, int b) ->`. */
  private atLambda(): boolean {
    if (this.peek().kind === 'identifier') return this.peek(1).text === '->';
    if (!this.at('(')) return false;
    let depth = 0;
    for (let i = 0; ; i++) {
      const { text, kind } = this.peek(i);
      if (kind === 'eof') return false;
      if (text === '(') depth++;
      if (text === ')' && --depth === 0) return this.peek(i + 1).text === '->';
    }
  }

  private lambda(): Expression {
    const start = this.peek();
    const inferred = (): Variable => {
      const at = this.peek();
      return this.node(at, { name: this.identifier(), type: 'var', final: false, init: null });
    };
    let params: Variable[];
    if (this.accept('(')) {
      const bare = this.peek().kind === 'identifier' && [',', ')'].includes(this.peek(1).text);
      params = this.at(')') ? [] : this.commaList(bare ? inferred : () => this.parameter());
      this.expect(')');
    } else params = [inferred()];
    this.expect('->');
    const body = this.at('{') ? this.block() : this.expression();
    return this.node(start, { kind: 'lambda', params, body });
  }

  private expression(): Expression {
    return this.inside(() => {
      if (this.atLambda()) return this.lambda();
      const expression = this.conditional();
      const { op, width } = this.operator();
      if (assignments.has(op)) {
        if (!['name', 'member', 'index'].includes(expression.kind))
          reject(expression, 'Atribuição exige variável, campo ou elemento de array.');
        this.offset += width;
        const right = this.expression();
        return this.node(expression, { kind: 'assign', op, left: expression, right });
      }
      return expression;
    });
  }

  private conditional(): Expression {
    return this.inside(() => {
      const test = this.binary(1);
      if (!this.accept('?')) return test;
      const yes = this.expression();
      this.expect(':');
      return this.node(test, { kind: 'conditional', test, yes, no: this.conditional() });
    });
  }

  private binary(min: number): Expression {
    let left = this.unary();
    while (true) {
      const { op, width } = this.operator();
      const rank = precedence.get(op);
      if (rank === undefined || rank < min) return left;
      this.offset += width;
      if (op === 'instanceof') {
        left = this.node(left, { kind: 'instanceof', type: this.type(), value: left });
        if (this.peek().kind === 'identifier')
          reject(
            this.peek(),
            'Padrões em instanceof indisponíveis no perfil Java: use um cast.',
            'unsupported',
          );
      } else left = this.node(left, { kind: 'binary', op, left, right: this.binary(rank + 1) });
    }
  }

  private castType(): string | undefined {
    const checkpoint = this.offset;
    this.expect('(');
    try {
      const type = this.type();
      if (this.accept(')')) {
        const next = this.peek();
        if (
          literals.has(next.kind) ||
          next.kind === 'identifier' ||
          ['(', 'new', 'this', 'super', '!', '~'].includes(next.text) ||
          (primitives.has(type) && ['+', '-', '++', '--'].includes(next.text))
        )
          return type;
      }
    } catch (error) {
      if (!(error instanceof ScriptError) || error.diagnostic.kind !== 'syntax') throw error;
    }
    this.offset = checkpoint;
    return undefined;
  }

  private unary(): Expression {
    return this.inside(() => {
      const start = this.peek();
      if (['+', '-', '!', '~', '++', '--'].includes(start.text)) {
        const op = this.consume().text;
        return this.node(start, { kind: 'unary', op, value: this.unary() });
      }
      if (this.at('(')) {
        const type = this.castType();
        if (type !== undefined) return this.node(start, { kind: 'cast', type, value: this.unary() });
      }
      let value = this.primary();
      while (true) {
        if (this.accept('.'))
          value = this.node(value, { kind: 'member', object: value, name: this.identifier() });
        else if (this.accept('[')) {
          const index = this.expression();
          this.expect(']');
          value = this.node(value, { kind: 'index', object: value, index });
        } else if (this.at('(')) {
          if ((value.kind !== 'name' && value.kind !== 'member') || this.grouped.has(value))
            reject(value, 'Chamada de método exige um nome Java.');
          const args = this.arguments();
          value = this.node(value, { kind: 'call', callee: value, args });
        } else break;
      }
      if (this.at('++') || this.at('--'))
        return this.node(value, { kind: 'unary', op: this.consume().text, value, postfix: true });
      return value;
    });
  }

  private arguments(): Expression[] {
    this.expect('(');
    const args = this.at(')') ? [] : this.commaList(() => this.expression());
    this.expect(')');
    return args;
  }

  private primary(): Expression {
    const start = this.peek();
    if (literals.has(start.kind)) {
      this.consume();
      return this.node(start, { kind: 'literal', type: start.kind as LiteralKind, raw: start.text });
    }
    if (this.at('(')) {
      const value = this.parenthesized();
      this.grouped.add(value);
      return value;
    }
    if (this.accept('new')) {
      const type = this.type(false, true);
      if (this.at('(')) {
        const args = this.arguments();
        if (this.at('{'))
          reject(this.peek(), 'Classes anônimas indisponíveis no perfil Java.', 'unsupported');
        return this.node(start, { kind: 'new', type, args });
      }
      if (!this.at('[')) this.unexpected('Esperava argumentos ou dimensões após new.');
      const sizes: (Expression | null)[] = [];
      while (this.accept('[')) {
        const size = this.at(']') ? null : this.expression();
        if (size !== null && sizes.includes(null)) reject(size, 'Dimensão sem tamanho deve vir por último.');
        sizes.push(size);
        this.expect(']');
      }
      const init = this.at('{') ? this.initializer() : null;
      if (init && sizes.some((size) => size !== null))
        reject(init, 'Inicialização de array não aceita dimensão explícita.');
      if (!init && sizes.every((size) => size === null))
        reject(start, 'Array exige tamanho ou inicializador.');
      return this.node(start, { kind: 'newArray', element: type, sizes, init });
    }
    if (start.kind === 'identifier' || start.text === 'this' || start.text === 'super') {
      this.consume();
      return this.node(start, { kind: 'name', name: start.text });
    }
    if (start.text === 'switch')
      reject(start, 'switch como expressão está indisponível no perfil Java.', 'unsupported');
    if (start.text === 'class' || start.text === 'interface')
      reject(start, 'Tipos locais indisponíveis no perfil Java: declare fora de Main.', 'unsupported');
    return this.unexpected('Esperava uma expressão Java.');
  }

  private initializer(): Expression {
    return this.inside(() => {
      const start = this.accept('{');
      if (!start) return this.expression();
      const items: Expression[] = [];
      while (!this.at('}')) {
        items.push(this.initializer());
        if (!this.accept(',')) break;
      }
      this.expect('}');
      return this.node(start, { kind: 'arrayInit', items });
    });
  }
}

/** Even left-associative expression chains must fit the semantic walker and VM stack. */
function assertDepth(root: unknown) {
  const pending: [unknown, number][] = [[root, 0]];
  while (pending.length) {
    const [value, depth] = pending.pop()!;
    if (value === null || typeof value !== 'object') continue;
    if (Array.isArray(value)) {
      for (const item of value) pending.push([item, depth]);
      continue;
    }
    if (depth > JAVA_LIMITS.nesting && 'line' in value && 'column' in value)
      reject(value as Site, 'A sintaxe Java ultrapassa o limite de profundidade.');
    for (const child of Object.values(value)) pending.push([child, depth + 1]);
  }
}

export function parseJava(source: string): JavaUnit {
  const unit = new Parser(source).readUnit();
  assertDepth(unit);
  return unit;
}

export function parseJavaExpression(source: string): Expression {
  const expression = new Parser(source).readExpression();
  assertDepth(expression);
  return expression;
}

export function parseJavaType(source: string): string {
  return new Parser(source).readType();
}
