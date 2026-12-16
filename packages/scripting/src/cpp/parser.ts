/** Parser descendente recursivo do subconjunto C++17 do jogo. */
import type {
  BaseSpec,
  Block,
  Capture,
  Catch,
  ClassDecl,
  EnumDecl,
  Expr,
  FuncDecl,
  Init,
  Member,
  MemInit,
  NamePart,
  Param,
  Pos,
  Stmt,
  TArg,
  TemplateParam,
  TopLevel,
  TypeSyn,
  Unit,
  UsingDecl,
  VarDecl,
} from './ast';
import { lex, syntaxError, type Token } from './lexer';

const PRIM = new Set([
  'void',
  'bool',
  'char',
  'short',
  'int',
  'long',
  'unsigned',
  'signed',
  'float',
  'double',
]);
export const STD_EXCEPTIONS = [
  'exception',
  'runtime_error',
  'logic_error',
  'out_of_range',
  'invalid_argument',
  'length_error',
  'overflow_error',
  'range_error',
  'bad_optional_access',
  'bad_cast',
];
export const STD_TYPES = new Set([
  'string',
  'vector',
  'map',
  'set',
  'optional',
  'pair',
  'array',
  'ostream',
  'size_t',
  'nullopt_t',
  ...STD_EXCEPTIONS,
]);
export const STD_TEMPLATES = new Set(['vector', 'map', 'set', 'optional', 'pair', 'array', 'make_pair']);
const BASE_TYPES = [
  'size_t',
  'int8_t',
  'int16_t',
  'int32_t',
  'int64_t',
  'uint8_t',
  'uint16_t',
  'uint32_t',
  'uint64_t',
  'Value',
];
const RESERVED = new Set([
  ...PRIM,
  'class',
  'struct',
  'public',
  'private',
  'protected',
  'virtual',
  'template',
  'typename',
  'namespace',
  'using',
  'new',
  'delete',
  'this',
  'nullptr',
  'true',
  'false',
  'operator',
  'try',
  'catch',
  'throw',
  'explicit',
  'inline',
  'static',
  'const',
  'constexpr',
  'auto',
  'typedef',
  'enum',
  'sizeof',
  'static_cast',
  'dynamic_cast',
  'return',
  'if',
  'else',
  'while',
  'do',
  'for',
  'switch',
  'case',
  'default',
  'break',
  'continue',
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
const OPERATORS = [
  '()',
  '[]',
  '==',
  '!=',
  '<=',
  '>=',
  '<<',
  '>>',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '++',
  '--',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '=',
  '!',
  '&&',
  '||',
];

export interface ParseOptions {
  types: Iterable<string>;
}

export function parseCpp(source: string, options: ParseOptions): Unit {
  const { tokens, headers } = lex(source);
  const p = new Parser(tokens, options.types);
  return { items: p.unit(), headers };
}
export function parseCppExpr(source: string): Expr {
  const p = new Parser(lex(source).tokens, []);
  const e = p.expr();
  p.expectEnd();
  return e;
}

class Parser {
  private at = 0;
  /** '>>' partidos em '>' por closeAngle; voltar antes deles (retrocesso) restaura o token original. */
  private splits: { i: number; tok: Token }[] = [];
  get i(): number {
    return this.at;
  }
  set i(v: number) {
    while (this.splits.length && this.splits.at(-1)!.i >= v) {
      const s = this.splits.pop()!;
      this.toks[s.i] = s.tok;
    }
    this.at = v;
  }
  types: Set<string>;
  templates = new Set<string>(STD_TEMPLATES);
  className: string[] = [];
  constructor(
    readonly toks: Token[],
    types: Iterable<string>,
  ) {
    this.types = new Set([...BASE_TYPES, ...types]);
  }
  get tok() {
    return this.toks[this.i]!;
  }
  peek(n = 1) {
    return this.toks[Math.min(this.i + n, this.toks.length - 1)]!;
  }
  fail(message: string, at: { line: number; column: number } = this.tok, kind = 'syntax'): never {
    return syntaxError(message, at.line, at.column, kind);
  }
  is(v: string, n = 0) {
    const t = this.peek(n);
    return (t.t === 'op' || t.t === 'id') && t.v === v;
  }
  eat(v: string) {
    if (this.is(v)) {
      this.i++;
      return true;
    }
    return false;
  }
  expect(v: string): Token {
    if (!this.is(v)) this.fail(`Esperado '${v}' mas encontrado '${this.tok.v || 'fim do código'}'.`);
    return this.toks[this.i++]!;
  }
  /** Fecha uma lista de argumentos de template, dividindo >> e >=. */
  closeAngle() {
    const t = this.tok;
    if (t.t === 'op' && t.v.startsWith('>') && t.v !== '>') {
      this.splits.push({ i: this.i, tok: t });
      this.toks[this.i] = { ...t, v: t.v.slice(1), start: t.start + 1, column: t.column + 1 };
      return;
    }
    this.expect('>');
  }
  ident(what = 'um nome'): Token {
    const t = this.tok;
    if (t.t !== 'id' || RESERVED.has(t.v))
      this.fail(`Esperado ${what} mas encontrado '${t.v || 'fim do código'}'.`);
    this.i++;
    return t;
  }
  pos(t: Token = this.tok): Pos {
    return { line: t.line, column: t.column, start: t.start, end: t.end };
  }
  span<T extends object>(from: Token, node: T): T & Pos {
    const last = this.toks[Math.max(this.i - 1, 0)]!;
    return { ...node, line: from.line, column: from.column, start: from.start, end: last.end };
  }
  expectEnd() {
    if (this.tok.t !== 'eof') this.fail(`Texto inesperado '${this.tok.v}'.`);
  }
  attempt<T>(fn: () => T): T | null {
    const save = this.i;
    try {
      return fn();
    } catch {
      this.i = save;
      return null;
    }
  }

  // ---------- nomes e tipos ----------
  /** O nome no cursor é um tipo? (sem consumir) */
  isTypeStart(n = 0): boolean {
    const t = this.peek(n);
    if (t.t !== 'id' && !(t.t === 'op' && t.v === '::')) return false;
    if (PRIM.has(t.v) || t.v === 'const' || t.v === 'auto' || t.v === 'typename') return true;
    if (t.v === 'std' && this.is('::', n + 1)) return STD_TYPES.has(this.peek(n + 2).v);
    if (t.v === '::') return this.isTypeStart(n + 1);
    if (this.types.has(t.v)) {
      // Classe::membro_estático( não é tipo; Classe::Tipo é.
      let k = n;
      while (this.is('::', k + 1) || (this.is('<', k + 1) && this.templates.has(this.peek(k).v))) {
        if (this.is('<', k + 1)) {
          k = this.skipAngles(k + 1);
          if (k < 0) return false;
          continue;
        }
        const next = this.peek(k + 2);
        if (!this.types.has(next.v) && next.v !== '~') return false;
        k += 2;
      }
      return true;
    }
    // namespace::Tipo
    if (this.is('::', n + 1)) {
      let k = n;
      while (this.is('::', k + 1)) k += 2;
      return this.types.has(this.peek(k).v) && !this.is('::', k + 1);
    }
    return false;
  }
  /** Pula <...> balanceado a partir do índice relativo; devolve o índice relativo do último token ou -1. */
  skipAngles(k: number): number {
    let depth = 0;
    for (; k < 400; k++) {
      const t = this.peek(k);
      if (t.t === 'eof' || (t.t === 'op' && [';', '{', '}'].includes(t.v))) return -1;
      if (t.t === 'op' && t.v === '<') depth++;
      if (t.t === 'op' && t.v === '>') depth--;
      if (t.t === 'op' && t.v === '>>') depth -= 2;
      if (depth <= 0) return depth === 0 ? k : -1;
    }
    return -1;
  }
  targs(): TArg[] {
    this.expect('<');
    const out: TArg[] = [];
    if (this.tok.v === '>' || this.tok.v.startsWith('>')) {
      this.closeAngle();
      return out;
    }
    do out.push(this.isTypeStart() ? this.type() : this.binary(8));
    while (this.eat(','));
    this.closeAngle();
    return out;
  }
  namePath(): { path: NamePart[]; global: boolean } {
    const global = this.eat('::');
    const path: NamePart[] = [];
    for (;;) {
      let name: string;
      if (this.is('~') && path.length) {
        this.i++;
        name = '~' + this.ident().v;
      } else if (this.is('operator')) name = this.operatorName();
      else name = this.ident().v;
      const part: NamePart = { name };
      if (this.is('<') && this.templates.has(name)) part.args = this.targs();
      path.push(part);
      if (this.is('::') && (this.peek(1).t === 'id' || this.is('~', 1))) {
        this.i++;
        continue;
      }
      return { path, global };
    }
  }
  operatorName(): string {
    this.expect('operator');
    if (this.is('(') && this.is(')', 1)) {
      this.i += 2;
      return 'operator()';
    }
    if (this.is('[') && this.is(']', 1)) {
      this.i += 2;
      return 'operator[]';
    }
    if (this.tok.t === 'op' && OPERATORS.includes(this.tok.v)) return 'operator' + this.toks[this.i++]!.v;
    if (this.tok.t === 'id' && (this.isTypeStart() || this.tok.v === 'new' || this.tok.v === 'delete'))
      this.fail(
        'Operadores de conversão, new e delete sobrecarregados estão fora do perfil.',
        this.tok,
        'unsupported',
      );
    return this.fail(
      `Operador '${this.tok.v}' não pode ser sobrecarregado no perfil do jogo.`,
      this.tok,
      'unsupported',
    );
  }
  type(): TypeSyn {
    const from = this.tok;
    let isConst = false;
    while (this.is('const') || this.is('typename')) {
      if (this.tok.v === 'const') isConst = true;
      this.i++;
    }
    let base: TypeSyn['base'];
    if (PRIM.has(this.tok.v)) {
      const words: string[] = [];
      while (PRIM.has(this.tok.v) || this.is('const')) {
        if (this.tok.v === 'const') isConst = true;
        else words.push(this.tok.v);
        this.i++;
      }
      base = { k: 'prim', words };
    } else if (this.eat('auto')) base = { k: 'auto' };
    else if (this.is('struct') || this.is('class') || this.is('enum'))
      return this.fail('Use o nome do tipo sem struct/class/enum na frente.', this.tok, 'unsupported');
    else {
      if (!this.isTypeStart()) this.fail(`Tipo desconhecido '${this.tok.v}'.`);
      const { path, global } = this.namePath();
      base = { k: 'name', path, global };
    }
    if (this.eat('const')) isConst = true;
    const ops: TypeSyn['ops'] = [];
    for (;;) {
      if (this.eat('*')) ops.push({ k: 'ptr', isConst: this.eat('const') });
      else if (this.is('&') && !this.is('&', 1)) {
        this.i++;
        ops.push({ k: 'ref' });
      } else if (this.is('&&'))
        this.fail(
          'Referências rvalue (&&) e move estão fora do perfil C++ do jogo.',
          this.tok,
          'unsupported',
        );
      else break;
    }
    return this.span(from, { tag: 'type' as const, isConst, base, ops });
  }

  // ---------- topo ----------
  unit(): TopLevel[] {
    const items: TopLevel[] = [];
    while (this.tok.t !== 'eof') items.push(...this.topLevel());
    return items;
  }
  templateParams(): TemplateParam[] {
    this.expect('template');
    this.expect('<');
    const params: TemplateParam[] = [];
    if (!this.is('>'))
      do {
        const from = this.tok;
        if (this.eat('typename') || this.eat('class')) {
          if (this.is('...'))
            this.fail('Templates variádicos estão fora do perfil.', this.tok, 'unsupported');
          const name = this.ident('o nome do parâmetro de template').v;
          this.types.add(name);
          const def = this.eat('=') ? this.type() : undefined;
          params.push(this.span(from, { k: 'type' as const, name, ...(def && { def }) }));
        } else {
          if (this.is('template'))
            this.fail('Parâmetros template de template estão fora do perfil.', this.tok, 'unsupported');
          const type = this.type();
          const name = this.ident().v;
          const def = this.eat('=') ? this.binary(8) : undefined;
          params.push(this.span(from, { k: 'value' as const, name, type, ...(def && { def }) }));
        }
      } while (this.eat(','));
    this.closeAngle();
    return params;
  }
  topLevel(): TopLevel[] {
    const from = this.tok;
    if (this.eat(';')) return [];
    if (this.is('template')) {
      const tparams = this.templateParams();
      if (!tparams.length)
        this.fail('Especialização explícita de template está fora do perfil.', from, 'unsupported');
      if (this.is('class') || this.is('struct')) {
        const c = this.classDecl(tparams);
        return [c];
      }
      if (this.is('using')) return [this.using(tparams)];
      const f = this.declaration(false, tparams);
      if (f.length !== 1 || f[0]!.tag !== 'func')
        this.fail('Templates de variável estão fora do perfil.', from, 'unsupported');
      this.templates.add((f[0] as FuncDecl).name);
      return f as FuncDecl[];
    }
    if (this.is('namespace')) {
      this.i++;
      if (this.is('{'))
        this.fail('Namespaces anônimos estão fora do perfil; dê um nome ao namespace.', from, 'unsupported');
      const name = this.ident('o nome do namespace').v;
      this.expect('{');
      const items: TopLevel[] = [];
      while (!this.is('}')) {
        if (this.tok.t === 'eof') this.fail('Namespace sem } de fechamento.', from);
        items.push(...this.topLevel());
      }
      this.expect('}');
      return [this.span(from, { tag: 'namespace' as const, name, items })];
    }
    if (this.is('using')) return [this.using(null)];
    if (this.is('typedef')) return [this.typedef()];
    if ((this.is('class') || this.is('struct')) && !this.isElaboratedVar()) return [this.classDecl(null)];
    if (this.is('enum')) return [this.enumDecl()];
    const ds = this.declaration(false, null);
    if (ds[0]?.tag === 'func') return ds as FuncDecl[];
    return [this.span(from, { tag: 'decls' as const, vars: ds as VarDecl[] })];
  }
  isElaboratedVar() {
    return false;
  }
  typedef(): UsingDecl {
    const from = this.expect('typedef');
    const type = this.type();
    const alias = this.ident('o novo nome do tipo').v;
    if (this.is('[') || this.is('('))
      this.fail('typedef de array ou função está fora do perfil.', this.tok, 'unsupported');
    this.expect(';');
    this.types.add(alias);
    return this.span(from, {
      tag: 'using' as const,
      k: 'alias' as const,
      path: [],
      alias,
      type,
      template: null,
    });
  }
  using(template: TemplateParam[] | null): UsingDecl {
    const from = this.expect('using');
    if (this.eat('namespace')) {
      const { path } = this.namePath();
      this.expect(';');
      if (path.length === 1 && path[0]!.name === 'std') for (const t of STD_TYPES) this.types.add(t);
      return this.span(from, { tag: 'using' as const, k: 'namespace' as const, path, template: null });
    }
    if (this.tok.t === 'id' && this.is('=', 1)) {
      const alias = this.ident().v;
      this.expect('=');
      const type = this.type();
      this.expect(';');
      this.types.add(alias);
      if (template) this.templates.add(alias);
      return this.span(from, { tag: 'using' as const, k: 'alias' as const, path: [], alias, type, template });
    }
    const { path } = this.namePath();
    this.expect(';');
    const last = path.at(-1)!.name;
    if (path[0]?.name === 'std' && STD_TYPES.has(last)) this.types.add(last);
    if (STD_TEMPLATES.has(last)) this.templates.add(last);
    return this.span(from, { tag: 'using' as const, k: 'name' as const, path, template: null });
  }
  enumDecl(): EnumDecl {
    const from = this.expect('enum');
    const scoped = this.eat('class') || this.eat('struct');
    const name = this.tok.t === 'id' && !this.is('{') ? this.ident().v : null;
    if (name) this.types.add(name);
    if (this.eat(':')) this.type();
    if (!this.is('{')) {
      this.expect(';');
      return this.fail('Declaração antecipada de enum está fora do perfil.', from, 'unsupported');
    }
    this.expect('{');
    const members: EnumDecl['members'] = [];
    while (!this.is('}')) {
      const t = this.ident('um enumerador');
      const value = this.eat('=') ? this.cond() : null;
      members.push({ name: t.v, value, pos: this.pos(t) });
      if (!this.eat(',')) break;
    }
    this.expect('}');
    this.expect(';');
    return this.span(from, { tag: 'enum' as const, name, scoped, members });
  }
  classDecl(template: TemplateParam[] | null): ClassDecl {
    const from = this.tok;
    const kind = this.tok.v as 'class' | 'struct';
    this.i++;
    const name = this.ident('o nome da classe').v;
    this.types.add(name);
    if (template) this.templates.add(name);
    if (this.is('<'))
      this.fail('Especialização de template de classe está fora do perfil.', this.tok, 'unsupported');
    const final = this.eat('final');
    if (this.eat(';'))
      return this.span(from, {
        tag: 'class' as const,
        name,
        kind,
        bases: [],
        members: null,
        template,
        final,
      });
    const bases: BaseSpec[] = [];
    if (this.eat(':'))
      do {
        const bfrom = this.tok;
        let access: BaseSpec['access'] = kind === 'struct' ? 'public' : 'private';
        let virt = false;
        for (;;) {
          if (this.is('public') || this.is('private') || this.is('protected'))
            access = this.toks[this.i++]!.v as BaseSpec['access'];
          else if (this.eat('virtual')) virt = true;
          else break;
        }
        bases.push(this.span(bfrom, { access, type: this.type(), virtual: virt }));
      } while (this.eat(','));
    this.expect('{');
    this.className.push(name);
    const members: Member[] = [];
    let access: Member['access'] = kind === 'struct' ? 'public' : 'private';
    while (!this.is('}')) {
      if (this.tok.t === 'eof') this.fail(`Classe ${name} sem } de fechamento.`, from);
      if ((this.is('public') || this.is('private') || this.is('protected')) && this.is(':', 1)) {
        access = this.tok.v as Member['access'];
        this.i += 2;
        continue;
      }
      if (this.eat(';')) continue;
      let tparams: TemplateParam[] | null = null;
      if (this.is('template')) {
        tparams = this.templateParams();
        if (this.is('class') || this.is('struct'))
          this.fail('Templates de classe aninhados estão fora do perfil.', this.tok, 'unsupported');
      }
      if (this.is('class') || this.is('struct')) {
        members.push({ access, decl: this.classDecl(null) });
        continue;
      }
      if (this.is('enum')) {
        members.push({ access, decl: this.enumDecl() });
        continue;
      }
      if (this.is('using') || this.is('typedef')) {
        members.push({ access, decl: this.is('using') ? this.using(null) : this.typedef() });
        continue;
      }
      for (const d of this.declaration(true, tparams)) members.push({ access, decl: d as Member['decl'] });
    }
    this.className.pop();
    this.expect('}');
    this.expect(';');
    return this.span(from, { tag: 'class' as const, name, kind, bases, members, template, final });
  }

  // ---------- declarações ----------
  /** Declaração de variáveis ou função (topo, classe ou bloco). */
  declaration(inClass: boolean, template: TemplateParam[] | null, local = false): (VarDecl | FuncDecl)[] {
    const from = this.tok;
    const flags = { isStatic: false, virtual: false, explicit: false, constexpr: false, inline: false };
    for (;;) {
      if (this.eat('static')) flags.isStatic = true;
      else if (this.eat('virtual')) flags.virtual = true;
      else if (this.eat('explicit')) flags.explicit = true;
      else if (this.eat('constexpr')) flags.constexpr = true;
      else if (this.eat('inline')) flags.inline = true;
      else break;
    }
    const cls = this.className.at(-1);
    // construtor / destrutor dentro da classe
    if (inClass && ((this.tok.v === cls && this.is('(', 1)) || (this.is('~') && this.peek(1).v === cls))) {
      const dtor = this.eat('~');
      const t = this.ident();
      return [this.funcRest(from, (dtor ? '~' : '') + t.v, [], null, flags, template)];
    }
    // definição fora da classe: Classe::Classe(...) / Classe::~Classe()
    if (!inClass && this.tok.t === 'id' && this.types.has(this.tok.v) && this.is('::', 1)) {
      const save = this.i;
      const { path } = this.namePath();
      const last = path.at(-1)!.name;
      const owner = path.at(-2)?.name;
      if (this.is('(') && (last === owner || last === '~' + owner))
        return [this.funcRest(from, last, path.slice(0, -1), null, flags, template)];
      this.i = save;
    }
    if (this.is('operator') && !inClass) this.fail('Declare o tipo de retorno do operador.');
    const type = this.type();
    if (this.is('(') && this.is('*', 1))
      this.fail(
        'Declaradores de ponteiro de função estão fora do perfil; use um template ou lambda.',
        this.tok,
        'unsupported',
      );
    const out: (VarDecl | FuncDecl)[] = [];
    if (this.is('[') && type.base.k === 'auto') {
      // vínculo estruturado
      this.i++;
      const binding: string[] = [];
      do binding.push(this.ident().v);
      while (this.eat(','));
      this.expect(']');
      const init = this.initializer();
      if (!init) this.fail('Um vínculo estruturado precisa de inicializador.');
      this.expect(';');
      return [
        this.span(from, {
          tag: 'var' as const,
          type,
          name: binding.join('_'),
          dims: [],
          init,
          binding,
          isStatic: flags.isStatic,
          constexpr: false,
        }),
      ];
    }
    for (;;) {
      const nameTok = this.tok;
      let name: string,
        qual: NamePart[] = [];
      if (this.is('operator')) name = this.operatorName();
      else {
        const { path } = this.namePath();
        name = path.at(-1)!.name;
        qual = path.slice(0, -1);
        if (qual.length && inClass) this.fail('Nome qualificado dentro da classe.', nameTok);
      }
      if (this.is('(') && (inClass || this.looksLikeParams())) {
        if (local)
          this.fail(
            `'${name}(...)' declara uma função local; para criar um objeto use ${name}{...} ou ${name} sem parênteses.`,
            nameTok,
          );
        out.push(this.funcRest(from, name, qual, type, flags, template));
        return out;
      }
      if (qual.length)
        this.fail(
          'Membro estático definido fora da classe está fora do perfil; inicialize-o na classe com inline.',
          nameTok,
          'unsupported',
        );
      const dims: (Expr | null)[] = [];
      while (this.eat('[')) {
        dims.push(this.is(']') ? null : this.expr());
        this.expect(']');
      }
      const init = this.initializer();
      out.push({
        ...this.pos(nameTok),
        end: this.toks[this.i - 1]!.end,
        tag: 'var',
        type,
        name,
        dims,
        init,
        isStatic: flags.isStatic,
        constexpr: flags.constexpr,
      });
      if (this.eat(',')) continue;
      this.expect(';');
      return out;
    }
  }
  looksLikeParams(): boolean {
    // ( ) ou ( Tipo ...
    return this.is(')', 1) || this.isTypeStart(1);
  }
  initializer(): Init | null {
    if (this.eat('=')) {
      if (this.is('{')) return { k: 'brace', items: this.braceItems(), eq: true };
      return { k: 'expr', x: this.assign() };
    }
    if (this.is('{')) return { k: 'brace', items: this.braceItems(), eq: false };
    if (this.is('(')) {
      this.i++;
      const args: Expr[] = [];
      if (!this.is(')'))
        do args.push(this.assign());
        while (this.eat(','));
      this.expect(')');
      return { k: 'paren', args };
    }
    return null;
  }
  braceItems(): Expr[] {
    this.expect('{');
    const items: Expr[] = [];
    while (!this.is('}')) {
      if (this.is('.'))
        this.fail('Inicializadores designados são C++20; use a ordem dos campos.', this.tok, 'unsupported');
      items.push(this.is('{') ? this.listExpr() : this.assign());
      if (!this.eat(',')) break;
    }
    this.expect('}');
    return items;
  }
  listExpr(): Expr {
    const from = this.tok;
    const items = this.braceItems();
    return this.span(from, { tag: 'list' as const, items });
  }
  params(): { params: Param[]; variadic: boolean } {
    this.expect('(');
    const params: Param[] = [];
    let variadic = false;
    if (this.is('void') && this.is(')', 1)) this.i++;
    if (!this.is(')'))
      do {
        if (this.is('...')) {
          this.fail('Funções variádicas estão fora do perfil.', this.tok, 'unsupported');
          variadic = true;
        }
        const from = this.tok;
        const type = this.type();
        const name = this.tok.t === 'id' && !RESERVED.has(this.tok.v) ? this.ident().v : null;
        const dims: (Expr | null)[] = [];
        while (this.eat('[')) {
          dims.push(this.is(']') ? null : this.expr());
          this.expect(']');
        }
        const def = this.eat('=') ? (this.is('{') ? this.listExpr() : this.assign()) : null;
        params.push(this.span(from, { type, name, dims, def }));
      } while (this.eat(','));
    this.expect(')');
    return { params, variadic };
  }
  funcRest(
    from: Token,
    name: string,
    qual: NamePart[],
    ret: TypeSyn | null,
    flags: { isStatic: boolean; virtual: boolean; explicit: boolean },
    template: TemplateParam[] | null,
  ): FuncDecl {
    const { params, variadic } = this.params();
    const f: FuncDecl = {
      ...this.pos(from),
      tag: 'func',
      name,
      qual,
      ret,
      params,
      body: null,
      isConst: false,
      virtual: flags.virtual,
      override: false,
      final: false,
      pure: false,
      isStatic: flags.isStatic,
      explicit: flags.explicit,
      isDefault: false,
      isDelete: false,
      inits: [],
      template,
      variadic,
    };
    for (;;) {
      if (this.eat('const')) f.isConst = true;
      else if (this.eat('override')) f.override = true;
      else if (this.eat('final')) f.final = true;
      else if (this.is('&') || this.is('&&'))
        this.fail('Qualificadores de referência em métodos estão fora do perfil.', this.tok, 'unsupported');
      else if (this.is('->'))
        this.fail('Tipo de retorno posposto está fora do perfil.', this.tok, 'unsupported');
      else break;
    }
    if (this.eat('=')) {
      if (this.tok.t === 'int' && this.tok.v === '0') f.pure = true;
      else if (this.is('default')) f.isDefault = true;
      else if (this.is('delete')) f.isDelete = true;
      else this.fail('Esperado = 0, = default ou = delete.');
      this.i++;
      this.expect(';');
      return { ...f, end: this.toks[this.i - 1]!.end };
    }
    if (this.eat(';')) return { ...f, end: this.toks[this.i - 1]!.end };
    if (this.eat(':')) {
      if (this.is('try')) this.fail('Blocos try de função estão fora do perfil.', this.tok, 'unsupported');
      do {
        const ifrom = this.tok;
        const { path } = this.namePath();
        let args: Expr[] = [],
          brace = false;
        if (this.is('{')) {
          args = this.braceItems();
          brace = true;
        } else {
          this.expect('(');
          if (!this.is(')'))
            do args.push(this.assign());
            while (this.eat(','));
          this.expect(')');
        }
        f.inits.push(this.span(ifrom, { name: path, args, brace }) as MemInit);
      } while (this.eat(','));
    }
    if (this.is('try')) this.fail('Blocos try de função estão fora do perfil.', this.tok, 'unsupported');
    f.body = this.block();
    return { ...f, end: f.body.end };
  }

  // ---------- comandos ----------
  block(): Block {
    const from = this.expect('{');
    const body: Stmt[] = [];
    while (!this.is('}')) {
      if (this.tok.t === 'eof') this.fail('Bloco sem } de fechamento.', from);
      body.push(this.stmt());
    }
    this.expect('}');
    return this.span(from, { tag: 'block' as const, body });
  }
  /** Tenta uma declaração local; volta para expressão se não for. */
  localDecl(): Stmt | null {
    const from = this.tok;
    if (!(this.isTypeStart() || this.is('static') || this.is('constexpr'))) return null;
    const vars = this.attempt(() => this.declaration(false, null, true));
    if (!vars) {
      // Mensagens de declaração com tipo seguido de nome valem mais que a de expressão.
      const save = this.i;
      try {
        this.declaration(false, null, true);
      } catch (error) {
        this.i = save;
        if (this.isDeclShape()) throw error;
      }
      this.i = save;
      return null;
    }
    return this.span(from, { tag: 'decl' as const, vars: vars as VarDecl[] });
  }
  isDeclShape(): boolean {
    const save = this.i;
    try {
      while (this.is('static') || this.is('constexpr')) this.i++;
      this.type();
      return this.tok.t === 'id' || this.is('[');
    } catch {
      return false;
    } finally {
      this.i = save;
    }
  }
  stmt(): Stmt {
    const from = this.tok;
    const v = this.tok.t === 'id' ? this.tok.v : this.tok.t === 'op' ? this.tok.v : '';
    switch (v) {
      case '{':
        return this.block();
      case ';':
        this.i++;
        return this.span(from, { tag: 'empty' as const });
      case 'if': {
        this.i++;
        if (this.is('constexpr')) this.fail('if constexpr está fora do perfil.', this.tok, 'unsupported');
        this.expect('(');
        // if (T x = expr): vira { T x = expr; if (x) ... } com o mesmo escopo do C++17.
        let decl: VarDecl | null = null;
        if (this.isTypeStart() && this.peek(1).t === 'id' && !this.is('(', 1)) {
          const at = this.tok;
          const type = this.type();
          const name = this.ident();
          this.expect('=');
          const x = this.expr();
          decl = this.span(at, {
            tag: 'var' as const,
            type,
            name: name.v,
            dims: [],
            init: { k: 'expr' as const, x },
            isStatic: false,
            constexpr: false,
          }) as VarDecl;
        }
        const c: Expr = decl
          ? this.span(from, { tag: 'name' as const, path: [{ name: decl.name }] })
          : this.expr();
        this.expect(')');
        const a = this.stmt();
        const b = this.eat('else') ? this.stmt() : null;
        const st = this.span(from, { tag: 'if' as const, c, a, b });
        if (!decl) return st;
        return this.span(from, {
          tag: 'block' as const,
          body: [this.span(from, { tag: 'decl' as const, vars: [decl] }), st],
        });
      }
      case 'while': {
        this.i++;
        this.expect('(');
        const c = this.expr();
        this.expect(')');
        return this.span(from, { tag: 'while' as const, c, body: this.stmt() });
      }
      case 'do': {
        this.i++;
        const body = this.stmt();
        this.expect('while');
        this.expect('(');
        const c = this.expr();
        this.expect(')');
        this.expect(';');
        return this.span(from, { tag: 'do' as const, c, body });
      }
      case 'for': {
        this.i++;
        this.expect('(');
        // for (decl : range)
        const range = this.attempt(() => {
          const dfrom = this.tok;
          const type = this.type();
          let name: string, binding: string[] | undefined;
          if (this.is('[') && type.base.k === 'auto') {
            this.i++;
            binding = [];
            do binding.push(this.ident().v);
            while (this.eat(','));
            this.expect(']');
            name = binding.join('_');
          } else name = this.ident().v;
          this.expect(':');
          const decl: VarDecl = this.span(dfrom, {
            tag: 'var' as const,
            type,
            name,
            dims: [],
            init: null,
            isStatic: false,
            constexpr: false,
            ...(binding && { binding }),
          });
          return decl;
        });
        if (range) {
          const x = this.expr();
          this.expect(')');
          return this.span(from, { tag: 'range' as const, decl: range, x, body: this.stmt() });
        }
        let init: Stmt | null = null;
        if (!this.eat(';')) {
          init = this.localDecl();
          if (!init) {
            const x = this.expr();
            this.expect(';');
            init = this.span(from, { tag: 'expr' as const, x });
          }
        }
        const c = this.is(';') ? null : this.expr();
        this.expect(';');
        const step = this.is(')') ? null : this.expr();
        this.expect(')');
        return this.span(from, { tag: 'for' as const, init, c, step, body: this.stmt() });
      }
      case 'switch': {
        this.i++;
        this.expect('(');
        const x = this.expr();
        this.expect(')');
        if (!this.is('{')) this.fail('switch precisa de um bloco { ... }.');
        return this.span(from, { tag: 'switch' as const, x, body: this.block() });
      }
      case 'case': {
        this.i++;
        const x = this.cond();
        this.expect(':');
        return this.span(from, { tag: 'case' as const, x });
      }
      case 'default':
        this.i++;
        this.expect(':');
        return this.span(from, { tag: 'default' as const });
      case 'break':
      case 'continue':
        this.i++;
        this.expect(';');
        return this.span(from, { tag: v } as Stmt);
      case 'return': {
        this.i++;
        const x = this.is(';') ? null : this.is('{') ? this.listExpr() : this.expr();
        this.expect(';');
        return this.span(from, { tag: 'return' as const, x });
      }
      case 'try': {
        this.i++;
        const body = this.block();
        const catches: Catch[] = [];
        while (this.is('catch')) {
          const cfrom = this.tok;
          this.i++;
          this.expect('(');
          let type: TypeSyn | null = null,
            name: string | null = null;
          if (!this.eat('...')) {
            type = this.type();
            if (this.tok.t === 'id') name = this.ident().v;
          }
          this.expect(')');
          catches.push(this.span(cfrom, { type, name, body: this.block() }));
        }
        if (!catches.length) this.fail('try precisa de pelo menos um catch.');
        return this.span(from, { tag: 'try' as const, body, catches });
      }
      case 'class':
      case 'struct':
        return this.span(from, { tag: 'local' as const, d: this.classDecl(null) });
      case 'enum':
        return this.span(from, { tag: 'local' as const, d: this.enumDecl() });
      case 'using':
        return this.span(from, { tag: 'local' as const, d: this.using(null) });
      case 'typedef':
        return this.span(from, { tag: 'local' as const, d: this.typedef() });
      case 'template':
        return this.fail('Templates só podem ser declarados fora de funções.', this.tok, 'unsupported');
      case 'namespace':
        return this.fail('namespace só pode aparecer fora de funções.');
    }
    const decl = this.localDecl();
    if (decl) return decl;
    const x = this.expr();
    this.expect(';');
    return this.span(from, { tag: 'expr' as const, x });
  }

  // ---------- expressões ----------
  expr(): Expr {
    const from = this.tok;
    let e = this.assign();
    while (this.eat(',')) e = this.span(from, { tag: 'comma' as const, l: e, r2: this.assign() });
    return e;
  }
  assign(): Expr {
    const from = this.tok;
    if (this.is('throw')) {
      this.i++;
      const x = this.is(';') || this.is(')') ? null : this.assign();
      return this.span(from, { tag: 'throw' as const, x });
    }
    const l = this.cond();
    if (this.tok.t === 'op' && ASSIGN.has(this.tok.v)) {
      const op = this.toks[this.i++]!.v;
      const r2 = this.is('{') ? this.listExpr() : this.assign();
      return this.span(from, { tag: 'assign' as const, op, l, r2 });
    }
    return l;
  }
  cond(): Expr {
    const from = this.tok;
    const c = this.binary(1);
    if (!this.eat('?')) return c;
    const a = this.expr();
    this.expect(':');
    const b = this.assign();
    return this.span(from, { tag: 'cond' as const, c, a, b });
  }
  binary(min: number): Expr {
    const from = this.tok;
    let l = this.unary();
    for (;;) {
      const op = this.tok.t === 'op' ? this.tok.v : '';
      const prec = BINARY[op];
      if (prec === undefined || prec < min) return l;
      this.i++;
      const r2 = this.binary(prec + 1);
      l =
        op === '&&' || op === '||'
          ? this.span(from, { tag: 'logical' as const, op, l, r2 })
          : this.span(from, { tag: 'binary' as const, op, l, r2 });
    }
  }
  unary(): Expr {
    const from = this.tok;
    const v = this.tok.v;
    if (this.tok.t === 'op') {
      if (v === '++' || v === '--') {
        this.i++;
        return this.span(from, { tag: 'incdec' as const, op: v, prefix: true, x: this.unary() });
      }
      if (['-', '+', '!', '~', '*', '&'].includes(v)) {
        this.i++;
        return this.span(from, { tag: 'unary' as const, op: v as '-', x: this.unary() });
      }
      if (v === '&&') this.fail('Rótulos como valores (&&) estão fora do perfil.', this.tok, 'unsupported');
      if (v === '(' && this.isTypeStart(1)) {
        const cast = this.attempt(() => {
          this.i++;
          const type = this.type();
          this.expect(')');
          if (this.is('{')) throw new Error('literal');
          return type;
        });
        if (cast)
          return this.span(from, { tag: 'cast' as const, kind: 'c' as const, type: cast, x: this.unary() });
      }
    }
    if (this.tok.t === 'id') {
      if (v === 'sizeof') {
        this.i++;
        if (this.is('...')) this.fail('sizeof... está fora do perfil.', this.tok, 'unsupported');
        if (this.is('(') && this.isTypeStart(1)) {
          this.i++;
          const type = this.type();
          this.expect(')');
          return this.span(from, { tag: 'sizeof' as const, type, x: null });
        }
        return this.span(from, { tag: 'sizeof' as const, type: null, x: this.unary() });
      }
      if (v === 'new') {
        this.i++;
        if (this.is('(')) this.fail('new com posicionamento está fora do perfil.', this.tok, 'unsupported');
        const type = this.newType();
        let count: Expr | null = null,
          args: Expr[] | null = null,
          brace = false;
        if (this.eat('[')) {
          count = this.expr();
          this.expect(']');
          if (this.is('['))
            this.fail(
              'new de array multidimensional está fora do perfil; use std::vector.',
              this.tok,
              'unsupported',
            );
        }
        if (this.is('(')) {
          this.i++;
          args = [];
          if (!this.is(')'))
            do args.push(this.assign());
            while (this.eat(','));
          this.expect(')');
        } else if (this.is('{')) {
          args = this.braceItems();
          brace = true;
        }
        return this.span(from, { tag: 'new' as const, type, args, brace, count });
      }
      if (v === 'delete') {
        this.i++;
        const array = this.eat('[');
        if (array) this.expect(']');
        return this.span(from, { tag: 'delete' as const, x: this.unary(), array });
      }
    }
    return this.postfix(this.primary());
  }
  newType(): TypeSyn {
    const from = this.tok;
    let isConst = this.eat('const');
    let base: TypeSyn['base'];
    if (PRIM.has(this.tok.v)) {
      const words: string[] = [];
      while (PRIM.has(this.tok.v)) words.push(this.toks[this.i++]!.v);
      base = { k: 'prim', words };
    } else {
      if (!this.isTypeStart()) this.fail(`Tipo desconhecido '${this.tok.v}' depois de new.`);
      if (this.eat('auto')) base = { k: 'auto' };
      else base = { k: 'name', ...this.namePath() };
    }
    if (this.eat('const')) isConst = true;
    const ops: TypeSyn['ops'] = [];
    while (this.is('*')) {
      this.i++;
      ops.push({ k: 'ptr', isConst: this.eat('const') });
    }
    return this.span(from, { tag: 'type' as const, isConst, base, ops });
  }
  callArgs(): Expr[] {
    this.expect('(');
    const args: Expr[] = [];
    if (!this.is(')'))
      do args.push(this.is('{') ? this.listExpr() : this.assign());
      while (this.eat(','));
    this.expect(')');
    return args;
  }
  postfix(e: Expr): Expr {
    const from = this.toks[this.i - 1]!;
    const start = e;
    for (;;) {
      const at = { line: start.line, column: start.column, start: start.start };
      if (this.is('(')) {
        const args = this.callArgs();
        e = { ...at, end: this.toks[this.i - 1]!.end, tag: 'call', fn: e, args };
      } else if (this.eat('[')) {
        const i = this.expr();
        this.expect(']');
        e = { ...at, end: this.toks[this.i - 1]!.end, tag: 'index', x: e, i };
      } else if (this.is('.') || this.is('->')) {
        const arrow = this.toks[this.i++]!.v === '->';
        if (this.is('template')) this.i++;
        let name: string;
        if (this.is('~')) {
          this.i++;
          name = '~' + this.ident().v;
          this.fail(
            'Chamar o destrutor diretamente está fora do perfil; deixe o escopo ou delete destruir o objeto.',
            this.tok,
            'unsupported',
          );
        } else if (this.is('operator')) name = this.operatorName();
        else name = this.ident('o nome do membro').v;
        let targs: TArg[] | undefined;
        if (this.is('<') && this.templates.has(name)) targs = this.targs();
        e = {
          ...at,
          end: this.toks[this.i - 1]!.end,
          tag: 'member',
          x: e,
          name,
          arrow,
          ...(targs && { targs }),
        };
      } else if (this.is('++') || this.is('--')) {
        const op = this.toks[this.i++]!.v as '++';
        e = { ...at, end: this.toks[this.i - 1]!.end, tag: 'incdec', op, prefix: false, x: e };
      } else {
        void from;
        return e;
      }
    }
  }
  primary(): Expr {
    const t = this.tok;
    switch (t.t) {
      case 'int':
        this.i++;
        return { ...this.pos(t), tag: 'int', raw: t.v };
      case 'float':
        this.i++;
        return { ...this.pos(t), tag: 'float', raw: t.v };
      case 'char':
        this.i++;
        return { ...this.pos(t), tag: 'char', value: t.bytes![0]! };
      case 'str': {
        this.i++;
        const bytes = [...t.bytes!];
        let end = t.end;
        while (this.tok.t === 'str') {
          bytes.push(...this.tok.bytes!);
          end = this.toks[this.i++]!.end;
        }
        return { ...this.pos(t), end, tag: 'str', bytes };
      }
      case 'op':
        if (t.v === '(') {
          this.i++;
          const x = this.expr();
          this.expect(')');
          return this.span(t, { tag: 'paren' as const, x });
        }
        if (t.v === '[') return this.lambda();
        if (t.v === '{') return this.listExpr();
        if (t.v === '::') break;
        return this.fail(`Expressão esperada, encontrado '${t.v}'.`);
      case 'eof':
        return this.fail('Expressão esperada, encontrado fim do código.');
    }
    switch (t.v) {
      case 'true':
      case 'false':
        this.i++;
        return { ...this.pos(t), tag: 'bool', value: t.v === 'true' };
      case 'nullptr':
        this.i++;
        return { ...this.pos(t), tag: 'nullptr' };
      case 'NULL':
        this.i++;
        return { ...this.pos(t), tag: 'nullptr' };
      case 'this':
        this.i++;
        return { ...this.pos(t), tag: 'this' };
      case 'static_cast':
      case 'dynamic_cast': {
        this.i++;
        this.expect('<');
        const type = this.type();
        this.closeAngle();
        this.expect('(');
        const x = this.expr();
        this.expect(')');
        return this.span(t, {
          tag: 'cast' as const,
          kind: t.v === 'static_cast' ? ('static' as const) : ('dynamic' as const),
          type,
          x,
        });
      }
    }
    if (this.isTypeStart() && PRIM.has(t.v)) {
      let k = 0;
      while (PRIM.has(this.peek(k).v) || this.is('*', k) || this.is('&', k)) k++;
      if (this.is('(', k) && this.is('*', k + 1))
        return this.fail(
          'Declarar ponteiro de função com (*nome)(...) está fora do perfil: use auto ou using Op = int (*)(int, int).',
          t,
          'unsupported',
        );
    }
    if (this.isTypeStart() && (PRIM.has(t.v) || this.typeThenConstruct())) {
      const type = PRIM.has(t.v) ? this.newType() : this.type();
      if (this.is('{'))
        return this.span(t, { tag: 'construct' as const, type, args: this.braceItems(), brace: true });
      if (this.is('('))
        return this.span(t, { tag: 'construct' as const, type, args: this.callArgs(), brace: false });
      return this.fail(`Esperado ( ou { depois do tipo ${t.v}.`);
    }
    if (t.t === 'id' && RESERVED.has(t.v)) this.fail(`Palavra reservada '${t.v}' fora de lugar.`);
    const { path, global } = this.namePath();
    return this.span(t, { tag: 'name' as const, path, ...(global && { global }) });
  }
  /** Tipo seguido de ( ou { forma uma construção (Ponto(1, 2), std::string("x")). */
  typeThenConstruct(): boolean {
    const save = this.i;
    try {
      this.type();
      return this.is('(') || this.is('{');
    } catch {
      return false;
    } finally {
      this.i = save;
    }
  }
  lambda(): Expr {
    const from = this.expect('[');
    const captures: Capture[] = [];
    while (!this.is(']')) {
      if (this.is('=') || (this.is('&') && (this.is(',', 1) || this.is(']', 1)))) {
        captures.push({ name: null, byRef: this.toks[this.i++]!.v === '&', all: true });
      } else if (this.eat('this')) captures.push({ name: null, byRef: true, self: true });
      else {
        const byRef = this.eat('&');
        const name = this.ident('o nome capturado').v;
        if (this.is('='))
          this.fail('Capturas com inicializador estão fora do perfil.', this.tok, 'unsupported');
        captures.push({ name, byRef });
      }
      if (!this.eat(',')) break;
    }
    this.expect(']');
    const params = this.is('(') ? this.params().params : [];
    if (this.is('mutable')) this.fail('Lambdas mutable estão fora do perfil.', this.tok, 'unsupported');
    let ret: TypeSyn | null = null;
    if (this.eat('->')) ret = this.type();
    const body = this.block();
    return this.span(from, { tag: 'lambda' as const, captures, params, ret, body });
  }
}
