/** Analisador sintático do C do jogo (C11, sem pré-processador além do léxico). */
import type {
  Declaration,
  Declarator,
  DeclOp,
  Designator,
  Expr,
  FieldDecl,
  FuncDef,
  Init,
  ParamDecl,
  Pos,
  Specs,
  Stmt,
  TopLevel,
  TypeName,
  Unit,
  VarDecl,
} from './ast';
import { lex, syntaxError, type Token } from './lexer';

const TYPE_WORDS = new Set([
  'void',
  'char',
  'short',
  'int',
  'long',
  'float',
  'double',
  'signed',
  'unsigned',
  '_Bool',
]);
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '^=', '|=', '<<=', '>>=']);
const BINARY: Record<string, number> = {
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
  '<<': 8,
  '>>': 8,
  '+': 9,
  '-': 9,
  '*': 10,
  '/': 10,
  '%': 10,
};

export interface ParseOptions {
  /** Nomes de typedef predefinidos (dungeon.h e cabeçalhos). */
  typedefs: Iterable<string>;
}

export function parseC(source: string, options: ParseOptions): Unit {
  const { tokens, headers } = lex(source);
  return new Parser(tokens, options).unit(headers);
}

/** Expressão isolada (Watch). */
export function parseCExpr(source: string, typedefs: Iterable<string> = []): Expr {
  const { tokens } = lex(source, false);
  const p = new Parser(tokens, { typedefs });
  const e = p.expr();
  p.expectEnd();
  return e;
}

class Parser {
  private i = 0;
  private scopes: Map<string, boolean>[];
  constructor(
    private toks: Token[],
    options: ParseOptions,
  ) {
    this.scopes = [new Map([...options.typedefs].map((n) => [n, true]))];
  }

  // ---------- utilitários ----------
  private get tok(): Token {
    return this.toks[this.i]!;
  }
  private peek(n = 1): Token {
    return this.toks[Math.min(this.i + n, this.toks.length - 1)]!;
  }
  private is(v: string, tok = this.tok) {
    return (tok.t === 'op' || tok.t === 'kw') && tok.v === v;
  }
  private eat(v: string): boolean {
    if (this.is(v)) {
      this.i++;
      return true;
    }
    return false;
  }
  private expect(v: string, what?: string): Token {
    if (!this.is(v)) this.fail(`Esperava ${what ?? `'${v}'`}${this.found()}.`);
    return this.toks[this.i++]!;
  }
  private found(tok = this.tok) {
    return tok.t === 'eof' ? ', mas o código terminou' : `, encontrei '${tok.v}'`;
  }
  private fail(message: string, at: { line: number; column: number } = this.tok, kind = 'syntax'): never {
    return syntaxError(message, at.line, at.column, kind);
  }
  private pos(tok = this.tok): Pos {
    return { line: tok.line, column: tok.column, start: tok.start, end: tok.end };
  }
  private span<T extends Pos>(node: T, from: Pos): T {
    node.line = from.line;
    node.column = from.column;
    node.start = from.start;
    node.end = this.toks[Math.max(this.i - 1, 0)]!.end;
    return node;
  }
  expectEnd() {
    if (this.tok.t !== 'eof') this.fail(`Texto extra${this.found()}.`);
  }
  private isTypedef(name: string): boolean {
    for (let k = this.scopes.length - 1; k >= 0; k--) {
      const v = this.scopes[k]!.get(name);
      if (v !== undefined) return v;
    }
    return false;
  }
  private declareName(name: string, typedef: boolean) {
    this.scopes.at(-1)!.set(name, typedef);
  }
  private startsType(tok = this.tok): boolean {
    if (tok.t === 'kw')
      return (
        TYPE_WORDS.has(tok.v) || ['struct', 'union', 'enum', 'const', 'typedef', 'static'].includes(tok.v)
      );
    return tok.t === 'id' && this.isTypedef(tok.v);
  }

  // ---------- unidade ----------
  unit(headers: Set<string>): Unit {
    const items: TopLevel[] = [];
    while (this.tok.t !== 'eof') {
      if (this.eat(';')) continue;
      items.push(this.external());
    }
    return { items, headers };
  }
  private external(): TopLevel {
    const start = this.pos();
    if (!this.startsType()) {
      if (this.tok.t === 'id' && this.is('(', this.peek()))
        this.fail(`Declare o tipo de retorno de ${this.tok.v} (ex.: int ${this.tok.v}(void)).`);
      this.fail(`Esperava uma declaração ou função${this.found()}.`);
    }
    const specs = this.specs(true);
    if (this.eat(';')) return this.span({ tag: 'decl', specs, vars: [] } as unknown as Declaration, start);
    const decl = this.declarator(false);
    const fn = decl.ops.at(-1);
    if (fn?.k === 'func' && this.is('{')) {
      if (!decl.name) this.fail('Função sem nome.', decl);
      if (specs.storage === 'typedef') this.fail('typedef não pode ter corpo.', decl);
      this.declareName(decl.name, false);
      this.scopes.push(new Map());
      for (const p of fn.params) if (p.decl.name) this.declareName(p.decl.name, false);
      const body = this.block(false);
      this.scopes.pop();
      return this.span({ tag: 'func', specs, decl, body } as FuncDef, start);
    }
    if (fn?.k === 'func' && this.startsType())
      this.fail(
        'Definições de função no estilo K&R estão fora do perfil; declare os tipos entre parênteses.',
        this.tok,
        'unsupported',
      );
    return this.declarationRest(specs, decl, start);
  }
  private declarationRest(specs: Specs, first: Declarator, start: Pos): Declaration {
    const vars: VarDecl[] = [];
    let decl = first;
    for (;;) {
      if (!decl.name) this.fail('Declaração sem nome.', decl);
      this.declareName(decl.name, specs.storage === 'typedef');
      let init: Init | null = null;
      if (this.eat('=')) {
        if (specs.storage === 'typedef') this.fail('typedef não recebe valor.', decl);
        init = this.initializer();
      }
      vars.push({
        name: decl.name,
        decl,
        init,
        line: decl.line,
        column: decl.column,
        start: decl.start,
        end: decl.end,
      });
      if (!this.eat(',')) break;
      decl = this.declarator(false);
    }
    this.expect(';', "';' no fim da declaração");
    return this.span({ tag: 'decl', specs, vars } as Declaration, start);
  }

  // ---------- especificadores ----------
  private specs(allowStorage: boolean): Specs {
    const start = this.pos();
    const specs: Specs = { storage: null, isConst: false, words: [], ...start };
    for (;;) {
      const t = this.tok;
      if (t.t === 'kw' && (t.v === 'typedef' || t.v === 'static')) {
        if (!allowStorage) this.fail(`${t.v} não é permitido aqui.`);
        if (specs.storage) this.fail('Mais de uma classe de armazenamento na declaração.');
        specs.storage = t.v;
        this.i++;
        continue;
      }
      if (t.t === 'kw' && t.v === 'const') {
        specs.isConst = true;
        this.i++;
        continue;
      }
      if (t.t === 'kw' && TYPE_WORDS.has(t.v)) {
        if (specs.record || specs.enumSpec || specs.typedefName) this.fail(`Tipo duplicado: ${t.v}.`);
        specs.words.push(t.v);
        this.i++;
        continue;
      }
      if (t.t === 'kw' && (t.v === 'struct' || t.v === 'union' || t.v === 'enum')) {
        if (specs.words.length || specs.record || specs.enumSpec || specs.typedefName)
          this.fail(`Tipo duplicado: ${t.v}.`);
        if (t.v === 'enum') specs.enumSpec = this.enumSpec();
        else specs.record = this.recordSpec(t.v === 'union');
        continue;
      }
      if (
        t.t === 'id' &&
        !specs.words.length &&
        !specs.record &&
        !specs.enumSpec &&
        !specs.typedefName &&
        this.isTypedef(t.v)
      ) {
        specs.typedefName = t.v;
        this.i++;
        continue;
      }
      break;
    }
    if (!specs.words.length && !specs.record && !specs.enumSpec && !specs.typedefName)
      this.fail(`Esperava um tipo${this.found()}.`, start);
    return this.span(specs, start);
  }
  private recordSpec(union: boolean): Specs['record'] {
    const pos = this.pos();
    this.i++;
    let tag: string | null = null;
    if (this.tok.t === 'id') tag = this.toks[this.i++]!.v;
    if (!this.eat('{')) {
      if (!tag) this.fail(`${union ? 'union' : 'struct'} precisa de nome ou de corpo.`, pos);
      return { union, tag, fields: null, pos };
    }
    const fields: FieldDecl[] = [];
    while (!this.eat('}')) {
      if (this.tok.t === 'eof') this.fail(`Faltou '}' no fim de ${union ? 'union' : 'struct'}.`, pos);
      const specs = this.specs(false);
      if (this.is(';')) this.fail('Campos anônimos estão fora do perfil C do jogo.', this.tok, 'unsupported');
      for (;;) {
        const decl = this.declarator(false);
        if (this.is(':'))
          this.fail('Campos de bits estão fora do perfil C do jogo.', this.tok, 'unsupported');
        fields.push({ specs, decl });
        if (!this.eat(',')) break;
      }
      this.expect(';', "';' depois do campo");
    }
    return { union, tag, fields, pos };
  }
  private enumSpec(): Specs['enumSpec'] {
    const pos = this.pos();
    this.i++;
    let tag: string | null = null;
    if (this.tok.t === 'id') tag = this.toks[this.i++]!.v;
    if (!this.eat('{')) {
      if (!tag) this.fail('enum precisa de nome ou de corpo.', pos);
      return { tag, members: null, pos };
    }
    const members: { name: string; value: Expr | null; pos: Pos }[] = [];
    while (!this.eat('}')) {
      if (this.tok.t !== 'id') this.fail(`Esperava o nome de um enumerador${this.found()}.`);
      const t = this.toks[this.i++]!;
      this.declareName(t.v, false);
      members.push({ name: t.v, value: this.eat('=') ? this.assignExpr() : null, pos: this.pos(t) });
      if (!this.eat(',')) {
        this.expect('}', "',' ou '}' na lista do enum");
        break;
      }
    }
    if (!members.length) this.fail('enum vazio.', pos);
    return { tag, members, pos };
  }

  // ---------- declaradores ----------
  /** abstract: nome opcional (parâmetros e nomes de tipo). */
  private declarator(abstract: boolean | 'maybe'): Declarator {
    const start = this.pos();
    const ptrs: DeclOp[] = [];
    while (this.eat('*')) {
      let isConst = false;
      while (this.tok.t === 'kw' && this.tok.v === 'const') {
        isConst = true;
        this.i++;
      }
      ptrs.push({ k: 'ptr', isConst });
    }
    let name: string | null = null;
    let inner: Declarator | null = null;
    let namePos = start;
    if (this.tok.t === 'id' && !(abstract && this.isTypedef(this.tok.v))) {
      namePos = this.pos();
      name = this.toks[this.i++]!.v;
    } else if (
      this.is('(') &&
      (this.is('*', this.peek()) || this.is('(', this.peek()) || (!abstract && this.peek().t === 'id'))
    ) {
      this.i++;
      inner = this.declarator(abstract);
      this.expect(')');
    } else if (!abstract) this.fail(`Esperava um nome${this.found()}.`);
    const suffixes: DeclOp[] = [];
    for (;;) {
      if (this.is('[')) {
        this.i++;
        if (this.is('static') || this.is('const') || this.is('*'))
          this.fail('Qualificadores em [] estão fora do perfil.', this.tok, 'unsupported');
        const len = this.is(']') ? null : this.assignExpr();
        this.expect(']');
        suffixes.push({ k: 'array', len });
        continue;
      }
      if (this.is('(')) {
        const pos = this.pos();
        this.i++;
        suffixes.push(this.params(pos));
        continue;
      }
      break;
    }
    const ops = [...ptrs, ...suffixes.reverse(), ...(inner?.ops ?? [])];
    const at = inner ?? (name ? namePos : start);
    const decl: Declarator = {
      line: at.line,
      column: at.column,
      start: at.start,
      end: at.end,
      name: inner ? inner.name : name,
      ops,
    };
    return decl;
  }
  private params(pos: Pos): DeclOp {
    if (this.eat(')')) return { k: 'func', params: [], variadic: false, proto: false, pos };
    if (this.is('void') && this.is(')', this.peek())) {
      this.i += 2;
      return { k: 'func', params: [], variadic: false, proto: true, pos };
    }
    const params: ParamDecl[] = [];
    let variadic = false;
    this.scopes.push(new Map());
    for (;;) {
      if (this.is('...')) {
        this.i++;
        variadic = true;
        break;
      }
      const at = this.pos();
      if (!this.startsType()) {
        if (this.tok.t === 'id' && (this.is(',', this.peek()) || this.is(')', this.peek())))
          this.fail(
            'Parâmetros sem tipo (estilo K&R) estão fora do perfil; escreva int f(int a).',
            this.tok,
            'unsupported',
          );
        if (this.tok.t === 'id') this.fail(`Tipo desconhecido ${this.tok.v} no parâmetro.`);
        this.fail(`Esperava o tipo do parâmetro${this.found()}.`);
      }
      const specs = this.specs(false);
      const decl = this.declarator(true);
      if (decl.name) this.declareName(decl.name, false);
      params.push({ specs, decl, pos: at });
      if (!this.eat(',')) break;
    }
    this.scopes.pop();
    this.expect(')', "')' na lista de parâmetros");
    return { k: 'func', params, variadic, proto: true, pos };
  }
  private typeName(): TypeName {
    const start = this.pos();
    const specs = this.specs(false);
    const decl = this.declarator(true);
    if (decl.name) this.fail(`Nome inesperado ${decl.name} em um nome de tipo.`, decl);
    return this.span({ specs, decl } as TypeName, start);
  }

  // ---------- inicializadores ----------
  private initializer(): Init {
    const start = this.pos();
    if (!this.eat('{')) {
      const x = this.assignExpr();
      return { k: 'expr', x, ...start, end: x.end };
    }
    const items: { designators: Designator[]; init: Init }[] = [];
    while (!this.eat('}')) {
      const designators: Designator[] = [];
      while (this.is('.') || this.is('[')) {
        const at = this.pos();
        if (this.eat('.')) {
          if (this.tok.t !== 'id') this.fail('Esperava o nome do campo depois de "."');
          designators.push({ k: 'field', name: this.toks[this.i++]!.v, ...at });
        } else {
          this.i++;
          const x = this.condExpr();
          if (this.is('...'))
            this.fail('Faixas em designadores são extensão do gcc.', this.tok, 'unsupported');
          this.expect(']');
          designators.push({ k: 'index', x, ...at });
        }
      }
      if (designators.length) this.expect('=', "'=' depois do designador");
      items.push({ designators, init: this.initializer() });
      if (!this.eat(',')) {
        this.expect('}', "',' ou '}' no inicializador");
        break;
      }
    }
    return this.span({ k: 'list', items } as Init, start);
  }

  // ---------- comandos ----------
  private block(scope = true): Extract<Stmt, { tag: 'block' }> {
    const start = this.pos();
    this.expect('{');
    if (scope) this.scopes.push(new Map());
    const body: Stmt[] = [];
    while (!this.eat('}')) {
      if (this.tok.t === 'eof') this.fail("Faltou '}' para fechar o bloco.", start);
      body.push(this.stmt());
    }
    if (scope) this.scopes.pop();
    return this.span({ tag: 'block', body } as Extract<Stmt, { tag: 'block' }>, start);
  }
  private sub(): Stmt {
    // Comando filho de if/while/for tem escopo próprio (C11 6.8.4/6.8.5).
    this.scopes.push(new Map());
    const st = this.stmt();
    this.scopes.pop();
    return st;
  }
  private stmt(): Stmt {
    const start = this.pos();
    const t = this.tok;
    const done = <S extends Stmt>(node: S): S => this.span(node, start);
    if (this.is('{')) return this.block();
    if (this.startsType()) {
      const specs = this.specs(true);
      if (this.eat(';'))
        return done({
          tag: 'decl',
          d: this.span({ tag: 'decl', specs, vars: [] } as unknown as Declaration, start),
        } as Stmt);
      const decl = this.declarator(false);
      if (decl.ops.at(-1)?.k === 'func' && this.is('{'))
        this.fail('Funções aninhadas não existem em C; declare a função fora de main.', decl);
      return done({ tag: 'decl', d: this.declarationRest(specs, decl, start) } as Stmt);
    }
    if (t.t === 'kw')
      switch (t.v) {
        case 'if': {
          this.i++;
          this.expect('(');
          const c = this.expr();
          this.expect(')');
          const a = this.sub();
          const b = this.eat('else') ? this.sub() : null;
          return done({ tag: 'if', c, a, b } as Stmt);
        }
        case 'while': {
          this.i++;
          this.expect('(');
          const c = this.expr();
          this.expect(')');
          return done({ tag: 'while', c, body: this.sub() } as Stmt);
        }
        case 'do': {
          this.i++;
          const body = this.sub();
          this.expect('while', "'while' depois do corpo do do");
          this.expect('(');
          const c = this.expr();
          this.expect(')');
          this.expect(';', "';' depois de do/while");
          return done({ tag: 'do', c, body } as Stmt);
        }
        case 'for': {
          this.i++;
          this.expect('(');
          this.scopes.push(new Map());
          let init: Stmt | null = null;
          if (this.startsType()) init = this.stmt();
          else if (!this.eat(';')) {
            const at = this.pos();
            const x = this.expr();
            this.expect(';', "';' no for");
            init = this.span({ tag: 'expr', x } as Stmt, at);
          }
          const c = this.is(';') ? null : this.expr();
          this.expect(';', "';' no for");
          const step = this.is(')') ? null : this.expr();
          this.expect(')');
          const body = this.sub();
          this.scopes.pop();
          return done({ tag: 'for', init, c, step, body } as Stmt);
        }
        case 'switch': {
          this.i++;
          this.expect('(');
          const x = this.expr();
          this.expect(')');
          return done({ tag: 'switch', x, body: this.sub() } as Stmt);
        }
        case 'case': {
          this.i++;
          const x = this.condExpr();
          if (this.is('...')) this.fail('Faixas em case são extensão do gcc.', this.tok, 'unsupported');
          this.expect(':', "':' depois do case");
          return done({ tag: 'case', x } as Stmt);
        }
        case 'default':
          this.i++;
          this.expect(':', "':' depois de default");
          return done({ tag: 'default' } as Stmt);
        case 'break':
        case 'continue':
          this.i++;
          this.expect(';', `';' depois de ${t.v}`);
          return done({ tag: t.v } as Stmt);
        case 'return': {
          this.i++;
          const x = this.is(';') ? null : this.expr();
          this.expect(';', "';' depois do return");
          return done({ tag: 'return', x } as Stmt);
        }
        case 'else':
          this.fail('else sem if.');
      }
    if (this.eat(';')) return done({ tag: 'empty' } as Stmt);
    if (t.t === 'id' && this.is(':', this.peek()))
      this.fail('Rótulos (e goto) estão fora do perfil C do jogo.', t, 'unsupported');
    const x = this.expr();
    if (!this.is(';') && x.tag === 'ident' && this.tok.t === 'id')
      this.fail(`Tipo desconhecido ${x.name}.`, x);
    this.expect(';', "';' no fim do comando");
    return done({ tag: 'expr', x } as Stmt);
  }

  // ---------- expressões ----------
  expr(): Expr {
    let e = this.assignExpr();
    while (this.is(',')) {
      this.i++;
      const r = this.assignExpr();
      e = this.node({ tag: 'comma', l: e, r }, e);
    }
    return e;
  }
  private node(n: object, from: Pos): Expr {
    return this.span(n as Expr, from);
  }
  private assignExpr(): Expr {
    const l = this.condExpr();
    if (this.tok.t === 'op' && ASSIGN.has(this.tok.v)) {
      const op = this.toks[this.i++]!.v;
      const r = this.assignExpr();
      return this.node({ tag: 'assign', op, l, r }, l);
    }
    return l;
  }
  private condExpr(): Expr {
    const c = this.binary(1);
    if (!this.eat('?')) return c;
    const a = this.expr();
    this.expect(':', "':' no operador ternário");
    const b = this.condExpr();
    return this.node({ tag: 'cond', c, a, b }, c);
  }
  private binary(min: number): Expr {
    let l = this.unary();
    for (;;) {
      const t = this.tok;
      const prec = t.t === 'op' ? BINARY[t.v] : undefined;
      if (prec === undefined || prec < min) return l;
      this.i++;
      const r = this.binary(prec + 1);
      l =
        t.v === '&&' || t.v === '||'
          ? this.node({ tag: 'logical', op: t.v, l, r }, l)
          : this.node({ tag: 'binary', op: t.v, l, r }, l);
    }
  }
  private unary(): Expr {
    const start = this.pos();
    const t = this.tok;
    if (t.t === 'op') {
      if (t.v === '++' || t.v === '--') {
        this.i++;
        const x = this.unary();
        return this.node({ tag: 'incdec', op: t.v, prefix: true, x }, start);
      }
      if (['-', '+', '!', '~', '*', '&'].includes(t.v)) {
        this.i++;
        const x = this.unary();
        return this.node({ tag: 'unary', op: t.v as '-', x }, start);
      }
      if (t.v === '&&') this.fail('Endereço de rótulo (&&) é extensão do gcc.', t, 'unsupported');
    }
    if (this.is('sizeof')) {
      this.i++;
      if (this.is('(') && this.startsType(this.peek())) {
        this.i++;
        const type = this.typeName();
        this.expect(')');
        if (this.is('{'))
          this.fail(
            'Literais compostos estão fora do perfil; declare uma variável.',
            this.tok,
            'unsupported',
          );
        return this.node({ tag: 'sizeof', type, x: null }, start);
      }
      const x = this.unary();
      return this.node({ tag: 'sizeof', type: null, x }, start);
    }
    return this.castExpr();
  }
  private castExpr(): Expr {
    const start = this.pos();
    if (this.is('(') && this.startsType(this.peek())) {
      this.i++;
      const type = this.typeName();
      this.expect(')');
      if (this.is('{'))
        this.fail('Literais compostos estão fora do perfil; declare uma variável.', this.tok, 'unsupported');
      const x = this.unary();
      return this.node({ tag: 'cast', type, x }, start);
    }
    return this.postfix(this.primary());
  }
  private postfix(e: Expr): Expr {
    for (;;) {
      const t = this.tok;
      if (this.eat('[')) {
        const i = this.expr();
        this.expect(']');
        e = this.node({ tag: 'index', x: e, i }, e);
      } else if (this.eat('(')) {
        const args: Expr[] = [];
        if (!this.is(')'))
          for (;;) {
            args.push(this.assignExpr());
            if (!this.eat(',')) break;
          }
        this.expect(')', "')' na chamada");
        e = this.node({ tag: 'call', fn: e, args }, e);
      } else if (this.is('.') || this.is('->')) {
        this.i++;
        if (this.tok.t !== 'id') this.fail(`Esperava o nome do campo depois de '${t.v}'.`);
        const name = this.toks[this.i++]!.v;
        e = this.node({ tag: 'member', x: e, name, arrow: t.v === '->' }, e);
      } else if (this.is('++') || this.is('--')) {
        this.i++;
        e = this.node({ tag: 'incdec', op: t.v as '++', prefix: false, x: e }, e);
      } else return e;
    }
  }
  private primary(): Expr {
    const t = this.tok;
    const at = this.pos();
    switch (t.t) {
      case 'int':
        this.i++;
        return { tag: 'int', raw: t.v, ...at };
      case 'float':
        this.i++;
        return { tag: 'float', raw: t.v, ...at };
      case 'char':
        this.i++;
        return { tag: 'char', value: t.bytes![0]!, ...at };
      case 'str': {
        const bytes: number[] = [];
        while (this.tok.t === 'str') bytes.push(...this.toks[this.i++]!.bytes!);
        return this.span({ tag: 'str', bytes } as Expr, at);
      }
      case 'id':
        this.i++;
        if (this.isTypedef(t.v)) this.fail(`${t.v} é um tipo, não um valor.`, t);
        return { tag: 'ident', name: t.v, ...at };
    }
    if (this.eat('(')) {
      if (this.is('{'))
        this.fail('Expressões de comando ({ }) são extensão do gcc.', this.tok, 'unsupported');
      const x = this.expr();
      this.expect(')');
      return this.span({ tag: 'paren', x } as Expr, at);
    }
    return this.fail(`Esperava uma expressão${this.found()}.`);
  }
}
