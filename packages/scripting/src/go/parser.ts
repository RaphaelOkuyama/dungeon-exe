import type {
  Block,
  CaseClause,
  CommClause,
  Expr,
  FieldDecl,
  FuncDecl,
  Param,
  Pos,
  Signature,
  SourceFile,
  Stmt,
  TypeCase,
  TypeExpr,
  TypeSpec,
  ValueSpec,
} from './ast';
import { lex, syntaxError, type Token } from './lexer';

const BINARY: Record<string, number> = {
  '||': 1,
  '&&': 2,
  '==': 3,
  '!=': 3,
  '<': 3,
  '<=': 3,
  '>': 3,
  '>=': 3,
  '+': 4,
  '-': 4,
  '|': 4,
  '^': 4,
  '*': 5,
  '/': 5,
  '%': 5,
  '<<': 5,
  '>>': 5,
  '&': 5,
  '&^': 5,
};
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '&^=']);

export function unsupported(message: string, at: { line: number; column: number }): never {
  return syntaxError(message, at.line, at.column, 'unsupported');
}

class Parser {
  private i = 0;
  /** Profundidade de cabeçalhos de controle, onde `T {` não é literal composto. */
  private noLit = 0;
  private depth = 0;
  constructor(private readonly toks: Token[]) {}

  private get tok() {
    return this.toks[this.i]!;
  }
  private peek(n = 1) {
    return this.toks[Math.min(this.i + n, this.toks.length - 1)]!;
  }
  private is(v: string) {
    const t = this.tok;
    return (t.t === 'op' || t.t === 'kw') && t.v === v;
  }
  private eat(v: string) {
    if (this.is(v)) {
      this.i++;
      return true;
    }
    return false;
  }
  private fail(message: string, t: Token = this.tok): never {
    return syntaxError(message, t.line, t.column);
  }
  private describe(t: Token) {
    if (t.t === 'eof') return 'fim do arquivo';
    if (t.auto) return 'quebra de linha';
    return `'${t.v}'`;
  }
  private expect(v: string): Token {
    const t = this.tok;
    if (!this.is(v)) this.fail(`Esperado '${v}', encontrado ${this.describe(t)}.`);
    this.i++;
    return t;
  }
  private ident(): Token {
    const t = this.tok;
    if (t.t !== 'id') this.fail(`Esperado um nome, encontrado ${this.describe(t)}.`);
    this.i++;
    return t;
  }
  private pos(t: Token): Pos {
    return { line: t.line, column: t.column, start: t.start, end: t.end };
  }
  private span(from: Token): Pos {
    const last = this.toks[this.i - 1] ?? from;
    return { line: from.line, column: from.column, start: from.start, end: last.end };
  }
  private semi() {
    if (this.is(')') || this.is('}')) return;
    if (!this.eat(';')) this.fail(`Esperado fim de instrução, encontrado ${this.describe(this.tok)}.`);
  }
  private guard() {
    if (++this.depth > 200) this.fail('Aninhamento Go profundo demais.');
  }

  file(): SourceFile {
    const start = this.tok;
    if (!this.is('package')) this.fail("O arquivo Go começa com 'package main'.");
    this.i++;
    const pkg = this.ident();
    if (pkg.v !== 'main') this.fail("Use 'package main'.", pkg);
    this.semi();
    const out: SourceFile = {
      pkg: pkg.v,
      imports: [],
      funcs: [],
      types: [],
      vars: [],
      consts: [],
      order: [],
    };
    void start;
    while (this.is('import')) {
      this.i++;
      const one = () => {
        let alias: string | null = null;
        if (this.tok.t === 'id') alias = this.ident().v;
        else if (this.is('.')) {
          this.i++;
          alias = '.';
        }
        const t = this.tok;
        if (t.t !== 'str') this.fail('Caminho de import entre aspas.');
        this.i++;
        out.imports.push({ path: t.text!, alias, pos: this.pos(t) });
      };
      if (this.eat('(')) {
        while (!this.is(')')) {
          one();
          this.semi();
        }
        this.expect(')');
      } else one();
      this.semi();
    }
    while (this.tok.t !== 'eof') {
      if (this.is('func')) out.funcs.push(this.funcDecl());
      else if (this.is('var')) {
        for (const spec of this.valueSpecs('var')) {
          out.vars.push(spec);
          out.order.push({ tag: 'var', spec });
        }
      } else if (this.is('const')) {
        for (const spec of this.valueSpecs('const')) {
          out.consts.push(spec);
          out.order.push({ tag: 'const', spec });
        }
      } else if (this.is('type')) out.types.push(...this.typeSpecs());
      else if (this.is('import')) this.fail('Imports ficam antes das declarações.');
      else this.fail(`Declaração inesperada: ${this.describe(this.tok)}.`);
      if (this.peek(0).t !== 'eof') this.semi();
    }
    return out;
  }

  private funcDecl(): FuncDecl {
    const start = this.expect('func');
    let recv: Param | null = null;
    if (this.is('(')) {
      const params = this.params();
      if (params.params.length !== 1) this.fail('O método tem exatamente um receptor.', start);
      recv = params.params[0]!;
    }
    const name = this.ident();
    if (this.is('[')) unsupported('Funções genéricas (type parameters) não são suportadas.', this.tok);
    const sig = this.signature();
    if (!this.is('{')) this.fail(`A função ${name.v} precisa de corpo.`);
    const body = this.block();
    return { name: name.v, recv, sig, body, pos: this.span(start) };
  }

  private signature(): Signature {
    const params = this.params();
    let results: Param[] = [];
    if (this.is('(')) {
      const r = this.params();
      if (r.variadic) this.fail('Resultado não pode ser variádico.');
      results = r.params;
    } else if (this.startsType()) {
      const t = this.tok;
      results = [{ name: null, type: this.type(), pos: this.pos(t) }];
    }
    return { params: params.params, results, variadic: params.variadic };
  }

  private startsType() {
    const t = this.tok;
    if (t.t === 'id') return true;
    return (
      (t.t === 'op' && (t.v === '[' || t.v === '*' || t.v === '(' || t.v === '<-')) ||
      (t.t === 'kw' && ['map', 'chan', 'func', 'struct', 'interface'].includes(t.v))
    );
  }

  /** Lista de parâmetros: `(a, b int, c string)` ou `(int, string)`. */
  private params(): { params: Param[]; variadic: boolean } {
    this.expect('(');
    const entries: { name: Token | null; type: TypeExpr | null; dots: boolean; at: Token }[] = [];
    while (!this.is(')')) {
      const at = this.tok;
      const dots = this.eat('...');
      if (
        !dots &&
        at.t === 'id' &&
        (this.peek().v === ',' || this.peek().v === ')') &&
        this.peek().t === 'op'
      )
        entries.push({ name: null, type: { ...this.pos(at), k: 'name', name: this.ident().v }, dots, at });
      else if (
        !dots &&
        at.t === 'id' &&
        !(this.peek().t === 'op' && (this.peek().v === '.' || this.peek().v === ',' || this.peek().v === ')'))
      ) {
        const name = this.ident();
        const more = this.eat('...');
        entries.push({ name, type: this.type(), dots: more, at });
      } else entries.push({ name: null, type: this.type(), dots, at });
      if (!this.eat(',')) break;
    }
    this.expect(')');
    const named = entries.some((e) => e.name);
    const params: Param[] = [];
    let variadic = false;
    if (named) {
      // nomes sem tipo herdam o tipo seguinte: (a, b int)
      let pending: Token[] = [];
      for (const e of entries) {
        if (!e.name) {
          if (e.type?.k !== 'name' || e.type.pkg)
            this.fail('Misture parâmetros nomeados e sem nome corretamente.', e.at);
          pending.push(e.at);
          continue;
        }
        for (const p of [...pending, e.name]) params.push({ name: p.v, type: e.type!, pos: this.pos(p) });
        if (e.dots) variadic = true;
        pending = [];
      }
      if (pending.length) this.fail('Parâmetro sem tipo.', pending[0]);
    } else
      for (const e of entries) {
        params.push({ name: null, type: e.type!, pos: this.pos(e.at) });
        if (e.dots) variadic = true;
      }
    if (variadic && !entries.at(-1)?.dots) this.fail('Só o último parâmetro pode ser variádico.');
    return { params, variadic };
  }

  type(): TypeExpr {
    const t = this.tok;
    const at = this.pos(t);
    if (t.t === 'id') {
      this.i++;
      if (this.is('.') && this.peek().t === 'id') {
        this.i++;
        const sel = this.ident();
        return { ...this.span(t), k: 'name', pkg: t.v, name: sel.v };
      }
      if (this.is('[') && this.peek().t !== 'op')
        unsupported('Tipos genéricos não são suportados.', this.tok);
      return { ...at, k: 'name', name: t.v };
    }
    if (this.eat('(')) {
      const inner = this.type();
      this.expect(')');
      return inner;
    }
    if (this.eat('*')) return { ...at, k: 'ptr', elem: this.type() };
    if (this.eat('[')) {
      if (this.eat(']')) return { ...at, k: 'slice', elem: this.type() };
      let len: Expr | null = null;
      if (!this.eat('...')) len = this.expr();
      this.expect(']');
      return { ...at, k: 'array', len, elem: this.type() };
    }
    if (this.eat('map')) {
      this.expect('[');
      const key = this.type();
      this.expect(']');
      return { ...at, k: 'map', key, value: this.type() };
    }
    if (this.eat('<-')) {
      this.expect('chan');
      return { ...at, k: 'chan', dir: 'recv', elem: this.type() };
    }
    if (this.eat('chan')) {
      const dir = this.eat('<-') ? 'send' : 'both';
      return { ...at, k: 'chan', dir, elem: this.type() };
    }
    if (this.eat('func')) return { ...at, k: 'func', sig: this.signature() };
    if (this.eat('struct')) {
      this.expect('{');
      const fields: FieldDecl[] = [];
      while (!this.is('}')) {
        const first = this.tok;
        if (first.t === 'id' && (this.peek().v === ';' || this.peek().v === '}' || this.peek().t === 'str')) {
          this.i++;
          fields.push({
            name: first.v,
            type: { ...this.pos(first), k: 'name', name: first.v },
            embedded: true,
            pos: this.pos(first),
          });
        } else if (this.is('*')) {
          const ty = this.type();
          if (ty.k !== 'ptr' || ty.elem.k !== 'name') this.fail('Campo embutido inválido.', first);
          fields.push({ name: ty.elem.name, type: ty, embedded: true, pos: this.pos(first) });
        } else {
          const names = [this.ident()];
          while (this.eat(',')) names.push(this.ident());
          const ty = this.type();
          for (const n of names) fields.push({ name: n.v, type: ty, embedded: false, pos: this.pos(n) });
        }
        if (this.tok.t === 'str') unsupported('Tags de struct não são suportadas.', this.tok);
        this.semi();
      }
      this.expect('}');
      return { ...this.span(t), k: 'struct', fields };
    }
    if (this.eat('interface')) {
      this.expect('{');
      const methods: { name: string; sig: Signature; pos: Pos }[] = [];
      const embeds: TypeExpr[] = [];
      while (!this.is('}')) {
        if (this.tok.t === 'id' && this.peek().v === '(') {
          const name = this.ident();
          methods.push({ name: name.v, sig: this.signature(), pos: this.pos(name) });
        } else {
          if (this.is('~')) unsupported('Restrições de tipo (~T) não são suportadas.', this.tok);
          embeds.push(this.type());
          if (this.is('|')) unsupported('União de tipos em interface não é suportada.', this.tok);
        }
        this.semi();
      }
      this.expect('}');
      return { ...this.span(t), k: 'interface', methods, embeds };
    }
    return this.fail(`Esperado um tipo, encontrado ${this.describe(t)}.`);
  }

  private typeSpecs(): TypeSpec[] {
    this.expect('type');
    const one = (): TypeSpec => {
      const name = this.ident();
      if (this.is('[') && this.peek().t === 'id' && this.peek(2).t !== 'op')
        unsupported('Tipos genéricos não são suportados.', this.tok);
      const alias = this.eat('=');
      return { name: name.v, alias, type: this.type(), pos: this.pos(name) };
    };
    if (this.eat('(')) {
      const out: TypeSpec[] = [];
      while (!this.is(')')) {
        out.push(one());
        this.semi();
      }
      this.expect(')');
      return out;
    }
    return [one()];
  }

  private valueSpecs(kind: 'var' | 'const'): ValueSpec[] {
    this.expect(kind);
    let iota = 0;
    let previous: ValueSpec | null = null;
    const one = (): ValueSpec => {
      const first = this.tok;
      const names = [this.ident()];
      while (this.eat(',')) names.push(this.ident());
      let type: TypeExpr | null = null;
      if (!this.is('=') && !this.is(';') && !this.is(')')) type = this.type();
      let values: Expr[] = [];
      if (this.eat('=')) values = this.exprList();
      const spec: ValueSpec = {
        names: names.map((n) => ({ name: n.v, pos: this.pos(n) })),
        type,
        values,
        iota: iota++,
        pos: this.span(first),
      };
      if (kind === 'const') {
        if (!values.length) {
          if (!previous || type) this.fail('Constante sem valor.', first);
          spec.type = previous.type;
          spec.values = previous.values;
        }
        if (spec.values.length !== names.length)
          this.fail('Quantidade de nomes e valores diferente na constante.', first);
        previous = spec;
      } else if (!type && !values.length) this.fail('Declare o tipo ou o valor da variável.', first);
      return spec;
    };
    if (this.eat('(')) {
      const out: ValueSpec[] = [];
      while (!this.is(')')) {
        out.push(one());
        this.semi();
      }
      this.expect(')');
      return out;
    }
    return [one()];
  }

  block(): Block {
    const start = this.expect('{');
    const saved = this.noLit;
    this.noLit = 0;
    const body = this.stmtList();
    this.noLit = saved;
    this.expect('}');
    return { ...this.span(start), tag: 'block', body };
  }

  private stmtList(): Stmt[] {
    const out: Stmt[] = [];
    while (!this.is('}') && !this.is('case') && !this.is('default') && this.tok.t !== 'eof') {
      if (this.eat(';')) continue;
      out.push(this.stmt());
      if (!this.is('}') && !this.is('case') && !this.is('default')) this.semi();
    }
    return out;
  }

  private stmt(): Stmt {
    this.guard();
    try {
      return this.stmtInner();
    } finally {
      this.depth--;
    }
  }

  private stmtInner(): Stmt {
    const t = this.tok;
    if (t.t === 'kw')
      switch (t.v) {
        case 'var':
          return { ...this.pos(t), tag: 'var', specs: this.valueSpecs('var') };
        case 'const':
          return { ...this.pos(t), tag: 'const', specs: this.valueSpecs('const') };
        case 'type':
          return { ...this.pos(t), tag: 'typedecl', specs: this.typeSpecs() };
        case 'go':
        case 'defer': {
          this.i++;
          const call = this.expr();
          if (call.tag !== 'call') this.fail(`'${t.v}' exige uma chamada de função.`, t);
          return { ...this.span(t), tag: t.v, call };
        }
        case 'return': {
          this.i++;
          const results = this.is(';') || this.is('}') ? [] : this.exprList();
          return { ...this.span(t), tag: 'return', results };
        }
        case 'break':
        case 'continue':
        case 'goto':
        case 'fallthrough': {
          this.i++;
          if (t.v === 'goto') unsupported('goto não é suportado.', t);
          const label = this.tok.t === 'id' && t.v !== 'fallthrough' ? this.ident().v : null;
          return { ...this.span(t), tag: 'branch', op: t.v, label };
        }
        case 'if':
          return this.ifStmt();
        case 'for':
          return this.forStmt();
        case 'switch':
          return this.switchStmt();
        case 'select':
          return this.selectStmt();
        case 'func':
          if (this.peek().t === 'id')
            this.fail('Funções nomeadas só no nível do pacote; use uma func literal.', t);
      }
    if (this.is('{')) return this.block();
    if (t.t === 'id' && this.peek().v === ':' && this.peek().t === 'op') {
      this.i += 2;
      if (this.is('}'))
        return { ...this.span(t), tag: 'labeled', label: t.v, stmt: { ...this.pos(t), tag: 'empty' } };
      return { ...this.span(t), tag: 'labeled', label: t.v, stmt: this.stmt() };
    }
    return this.simple();
  }

  private simple(rangeOk = false): Stmt {
    const t = this.tok;
    if (rangeOk && this.is('range')) {
      this.i++;
      return {
        ...this.span(t),
        tag: 'range',
        key: null,
        value: null,
        define: false,
        x: this.expr(),
        body: null!,
      };
    }
    const lhs = this.exprList();
    const op = this.tok;
    if (op.t === 'op' && (op.v === ':=' || ASSIGN.has(op.v))) {
      this.i++;
      if (rangeOk && this.is('range')) {
        this.i++;
        if (op.v !== ':=' && op.v !== '=') this.fail('range usa := ou =.', op);
        if (lhs.length > 2) this.fail('range aceita no máximo duas variáveis.', t);
        return {
          ...this.span(t),
          tag: 'range',
          key: lhs[0] ?? null,
          value: lhs[1] ?? null,
          define: op.v === ':=',
          x: this.expr(),
          body: null!,
        };
      }
      const rhs = this.exprList();
      if (op.v === ':=') {
        for (const e of lhs) if (e.tag !== 'ident') this.fail('Do lado esquerdo de := só nomes.', op);
        return { ...this.span(t), tag: 'define', lhs, rhs };
      }
      if (op.v !== '=' && (lhs.length !== 1 || rhs.length !== 1))
        this.fail(`${op.v} aceita um valor de cada lado.`, op);
      return { ...this.span(t), tag: 'assign', lhs, op: op.v, rhs };
    }
    if (lhs.length > 1) this.fail(`Esperado := ou =, encontrado ${this.describe(op)}.`, op);
    const x = lhs[0]!;
    if (this.is('++') || this.is('--')) {
      this.i++;
      return { ...this.span(t), tag: 'incdec', x, op: op.v as '++' | '--' };
    }
    if (this.eat('<-')) return { ...this.span(t), tag: 'send', ch: x, value: this.expr() };
    return { ...this.span(t), tag: 'expr', x };
  }

  private header<T>(run: () => T): T {
    this.noLit++;
    try {
      return run();
    } finally {
      this.noLit--;
    }
  }

  private ifStmt(): Stmt {
    const t = this.expect('if');
    const { init, cond } = this.header(() => {
      let init: Stmt | null = this.simple();
      let cond: Expr;
      if (this.eat(';')) {
        if (this.is('{')) this.fail('Falta a condição do if.');
        const c = this.simple();
        if (c.tag !== 'expr') this.fail('A condição do if é uma expressão.', t);
        cond = c.x;
      } else {
        if (init.tag !== 'expr') this.fail('A condição do if é uma expressão.', t);
        cond = init.x;
        init = null;
      }
      return { init, cond };
    });
    const then = this.block();
    let other: Stmt | null = null;
    if (this.eat('else')) {
      if (this.is('if')) other = this.ifStmt();
      else if (this.is('{')) other = this.block();
      else this.fail('Depois de else vem if ou bloco.');
    }
    return { ...this.span(t), tag: 'if', init, cond, then, else: other };
  }

  private forStmt(): Stmt {
    const t = this.expect('for');
    if (this.is('{'))
      return { ...this.pos(t), tag: 'for', init: null, cond: null, post: null, body: this.block() };
    const head = this.header(() => {
      let init: Stmt | null = null,
        cond: Expr | null = null,
        post: Stmt | null = null;
      if (!this.is(';')) {
        const first = this.simple(true);
        if (first.tag === 'range') return { range: first };
        if (!this.is(';')) {
          if (first.tag !== 'expr') this.fail('A condição do for é uma expressão.', t);
          return { cond: first.x };
        }
        init = first;
      }
      this.expect(';');
      if (!this.is(';')) {
        const c = this.simple();
        if (c.tag !== 'expr') this.fail('A condição do for é uma expressão.', t);
        cond = c.x;
      }
      this.expect(';');
      if (!this.is('{')) post = this.simple();
      if (post?.tag === 'define') this.fail('O pós-comando do for não declara variáveis.', t);
      return { init, cond, post };
    });
    const body = this.block();
    if ('range' in head && head.range) return { ...head.range, ...this.span(t), body } as Stmt;
    const h = head as { init?: Stmt | null; cond?: Expr | null; post?: Stmt | null };
    return {
      ...this.span(t),
      tag: 'for',
      init: h.init ?? null,
      cond: h.cond ?? null,
      post: h.post ?? null,
      body,
    };
  }

  private switchStmt(): Stmt {
    const t = this.expect('switch');
    let init: Stmt | null = null,
      tag: Stmt | null = null;
    this.header(() => {
      if (!this.is('{')) {
        const first = this.is(';') ? null : this.simple();
        if (this.eat(';')) {
          init = first;
          if (!this.is('{')) tag = this.simple();
        } else tag = first;
      }
    });
    // type switch: x.(type) ou v := x.(type)
    const guard = (s: Stmt | null): { bind: string | null; x: Expr } | null => {
      if (!s) return null;
      if (s.tag === 'expr' && s.x.tag === 'assert' && !s.x.type) return { bind: null, x: s.x.x };
      if (s.tag === 'define' && s.lhs.length === 1 && s.rhs.length === 1) {
        const r = s.rhs[0]!;
        if (r.tag === 'assert' && !r.type) return { bind: (s.lhs[0] as { name: string }).name, x: r.x };
      }
      return null;
    };
    const ts = guard(tag);
    this.expect('{');
    if (ts) {
      const cases: TypeCase[] = [];
      while (!this.is('}')) {
        const c = this.tok;
        let types: (TypeExpr | null)[] | null;
        if (this.eat('default')) types = null;
        else {
          this.expect('case');
          types = [];
          do {
            if (this.tok.t === 'id' && this.tok.v === 'nil') {
              this.i++;
              types.push(null);
            } else types.push(this.type());
          } while (this.eat(','));
        }
        this.expect(':');
        cases.push({ types, body: this.stmtList(), pos: this.pos(c) });
      }
      this.expect('}');
      return { ...this.span(t), tag: 'typeswitch', init, bind: ts.bind, x: ts.x, cases };
    }
    const value = tag as Stmt | null;
    if (value && value.tag !== 'expr') this.fail('O switch avalia uma expressão.', t);
    const cases: CaseClause[] = [];
    while (!this.is('}')) {
      const c = this.tok;
      let exprs: Expr[] | null = null;
      if (!this.eat('default')) {
        this.expect('case');
        exprs = this.exprList();
      }
      this.expect(':');
      cases.push({ exprs, body: this.stmtList(), pos: this.pos(c) });
    }
    this.expect('}');
    return {
      ...this.span(t),
      tag: 'switch',
      init,
      value: value ? (value as { x: Expr }).x : null,
      cases,
    };
  }

  private selectStmt(): Stmt {
    const t = this.expect('select');
    this.expect('{');
    const cases: CommClause[] = [];
    while (!this.is('}')) {
      const c = this.tok;
      let comm: Stmt | null = null;
      if (!this.eat('default')) {
        this.expect('case');
        comm = this.simple();
        const recv = (e: Expr) => e.tag === 'unary' && e.op === '<-';
        const ok =
          comm.tag === 'send' ||
          (comm.tag === 'expr' && recv(comm.x)) ||
          ((comm.tag === 'define' || (comm.tag === 'assign' && comm.op === '=')) &&
            comm.rhs.length === 1 &&
            recv(comm.rhs[0]!) &&
            comm.lhs.length <= 2);
        if (!ok) this.fail('Cada case do select envia ou recebe de um canal.', c);
      }
      this.expect(':');
      cases.push({ comm, body: this.stmtList(), pos: this.pos(c) });
    }
    this.expect('}');
    return { ...this.span(t), tag: 'select', cases };
  }

  exprList(): Expr[] {
    const out = [this.expr()];
    while (this.eat(',')) out.push(this.expr());
    return out;
  }

  expr(prec = 1): Expr {
    this.guard();
    try {
      let left = this.unary();
      for (;;) {
        const t = this.tok;
        const p = t.t === 'op' ? BINARY[t.v] : undefined;
        if (!p || p < prec) return left;
        this.i++;
        const right = this.expr(p + 1);
        left = {
          line: left.line,
          column: left.column,
          start: left.start,
          end: right.end,
          tag: 'binary',
          op: t.v,
          l: left,
          r: right,
        };
      }
    } finally {
      this.depth--;
    }
  }

  private unary(): Expr {
    const t = this.tok;
    if (t.t === 'op' && ['+', '-', '!', '^', '*', '&', '<-'].includes(t.v)) {
      this.i++;
      if (t.v === '<-' && this.is('chan')) {
        this.i--;
        return this.primary();
      }
      const x = this.unary();
      return { ...this.span(t), tag: 'unary', op: t.v, x };
    }
    return this.primary();
  }

  private operand(): Expr {
    const t = this.tok;
    const at = this.pos(t);
    switch (t.t) {
      case 'int':
      case 'float':
      case 'char':
      case 'str':
        this.i++;
        return { ...at, tag: 'lit', kind: t.t, raw: t.v, ...(t.text !== undefined ? { text: t.text } : {}) };
      case 'id':
        this.i++;
        return { ...at, tag: 'ident', name: t.v };
    }
    if (this.is('(')) {
      this.i++;
      const saved = this.noLit;
      this.noLit = 0;
      const x = this.startsTypeOnly() ? ({ ...at, tag: 'type', type: this.type() } as Expr) : this.expr();
      this.noLit = saved;
      this.expect(')');
      return { ...this.span(t), tag: 'paren', x };
    }
    if (this.is('func')) {
      this.i++;
      const sig = this.signature();
      if (!this.is('{')) return { ...this.span(t), tag: 'type', type: { ...at, k: 'func', sig } };
      const saved = this.noLit;
      this.noLit = 0;
      const body = this.block();
      this.noLit = saved;
      return { ...this.span(t), tag: 'funclit', sig, body };
    }
    if (
      this.is('[') ||
      this.is('map') ||
      this.is('chan') ||
      this.is('struct') ||
      this.is('interface') ||
      this.is('*')
    )
      return { ...at, tag: 'type', type: this.type() };
    return this.fail(`Esperada uma expressão, encontrado ${this.describe(t)}.`);
  }

  /** `(*T)` e `([]int)` dentro de parênteses são tipos. */
  private startsTypeOnly() {
    return this.is('[') || this.is('map') || this.is('chan') || this.is('struct') || this.is('interface');
  }

  private primary(): Expr {
    let x = this.operand();
    for (;;) {
      const t = this.tok;
      if (this.is('.')) {
        this.i++;
        if (this.eat('(')) {
          let type: TypeExpr | null = null;
          if (!this.eat('type')) type = this.type();
          this.expect(')');
          x = { ...this.join(x), tag: 'assert', x, type };
          continue;
        }
        const sel = this.ident();
        x = { ...this.join(x), tag: 'selector', x, sel: sel.v };
        continue;
      }
      if (this.is('[')) {
        this.i++;
        const saved = this.noLit;
        this.noLit = 0;
        let lo: Expr | null = null;
        if (!this.is(':')) lo = this.expr();
        if (this.eat(':')) {
          let hi: Expr | null = null,
            max: Expr | null = null;
          if (!this.is(']') && !this.is(':')) hi = this.expr();
          if (this.eat(':')) {
            if (!hi) this.fail('Slice de 3 índices exige o índice do meio.');
            max = this.expr();
          }
          this.noLit = saved;
          this.expect(']');
          x = { ...this.join(x), tag: 'slice', x, lo, hi, max };
          continue;
        }
        if (this.is(',')) unsupported('Instanciação genérica não é suportada.', this.tok);
        this.noLit = saved;
        this.expect(']');
        x = { ...this.join(x), tag: 'index', x, index: lo! };
        continue;
      }
      if (this.is('(')) {
        this.i++;
        const saved = this.noLit;
        this.noLit = 0;
        const args: Expr[] = [];
        let spread = false;
        while (!this.is(')')) {
          args.push(this.expr());
          if (this.eat('...')) {
            spread = true;
            this.eat(',');
            break;
          }
          if (!this.eat(',')) break;
        }
        this.noLit = saved;
        this.expect(')');
        x = { ...this.join(x), tag: 'call', fn: x, args, spread };
        continue;
      }
      if (this.is('{') && this.literalType(x)) {
        x = this.composite(x.tag === 'type' ? x.type : this.asType(x), x);
        continue;
      }
      void t;
      return x;
    }
  }

  private join(x: Expr): Pos {
    const last = this.toks[this.i - 1]!;
    return { line: x.line, column: x.column, start: x.start, end: last.end };
  }

  private literalType(x: Expr): boolean {
    if (x.tag === 'type')
      return x.type.k === 'array' || x.type.k === 'slice' || x.type.k === 'map' || x.type.k === 'struct';
    if (this.noLit) return false;
    return x.tag === 'ident' || (x.tag === 'selector' && x.x.tag === 'ident');
  }

  private asType(x: Expr): TypeExpr {
    if (x.tag === 'ident') return { ...(x as Pos), k: 'name', name: x.name };
    if (x.tag === 'selector' && x.x.tag === 'ident')
      return { ...(x as Pos), k: 'name', pkg: x.x.name, name: x.sel };
    return this.fail('Tipo inválido no literal composto.');
  }

  private composite(type: TypeExpr | null, at: Pos): Expr {
    this.expect('{');
    const saved = this.noLit;
    this.noLit = 0;
    const elts: { key: Expr | null; value: Expr }[] = [];
    const element = (): Expr => (this.is('{') ? this.composite(null, this.pos(this.tok)) : this.expr());
    while (!this.is('}')) {
      let value = element();
      let key: Expr | null = null;
      if (this.eat(':')) {
        key = value;
        value = element();
      }
      elts.push({ key, value });
      if (!this.eat(',')) break;
    }
    this.noLit = saved;
    const end = this.expect('}');
    return { line: at.line, column: at.column, start: at.start, end: end.end, tag: 'composite', type, elts };
  }
}

export function parseGo(source: string): SourceFile {
  return new Parser(lex(source)).file();
}

/** Expressão isolada para Watch. */
export function parseGoExpr(source: string): Expr {
  const toks = lex(source).filter((t) => !t.auto);
  const p = new Parser(toks);
  const x = p.expr();
  if (toks[(p as unknown as { i: number }).i]?.t !== 'eof') syntaxError('Expressão de Watch inválida.', 1, 1);
  return x;
}
