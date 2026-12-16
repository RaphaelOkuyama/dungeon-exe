/** Parser recursivo + Pratt para o subconjunto Rust 2021. */
import type {
  Attr,
  BlockExpr,
  EnumItem,
  EnumVariant,
  Expr,
  FnItem,
  GenericParam,
  ImplItem,
  Item,
  MatchArm,
  ModItem,
  Param,
  Pat,
  Stmt,
  StructField,
  StructItem,
  TraitItem,
  TypeSyn,
  Unit,
  UseItem,
  WherePred,
} from './ast';
import { lexRust, syntaxError, type Token } from './lexer';
import { BUILTIN_MACROS } from './prelude';

const MAX_DEPTH = 48;

class Parser {
  private i = 0;
  private depth = 0;
  private pendingGt = false;

  constructor(private readonly toks: Token[]) {}

  private cur(k = 0): Token {
    return this.toks[Math.min(this.i + k, this.toks.length - 1)]!;
  }
  private eof() {
    return this.cur().kind === 'eof';
  }
  private is(text: string, kind?: Token['kind']): boolean {
    if (this.pendingGt) return text === '>';
    const t = this.cur();
    if (!kind && (t.kind === 'str' || t.kind === 'char')) return false;
    return t.text === text && (!kind || t.kind === kind);
  }
  private eat(text: string): Token | null {
    if (this.pendingGt) {
      if (text === '>') {
        this.pendingGt = false;
        return this.toks[this.i - 1]!;
      }
      return null;
    }
    const t = this.cur();
    if (t.kind !== 'str' && t.kind !== 'char' && t.text === text) return this.toks[this.i++]!;
    return null;
  }
  private expect(text: string, msg?: string): Token {
    const t = this.cur();
    if (t.kind === 'str' || t.kind === 'char' || t.text !== text)
      syntaxError(msg ?? `Esperado '${text}', encontrado '${t.text || 'fim do arquivo'}'.`, t.line, t.column);
    return this.toks[this.i++]!;
  }
  private expectIdent(msg = 'Esperado identificador.'): Token {
    const t = this.cur();
    if (t.kind !== 'ident' && t.text !== 'self' && t.text !== 'Self')
      syntaxError(`${msg} Encontrado '${t.text || 'fim'}'.`, t.line, t.column);
    return this.toks[this.i++]!;
  }

  /** Consome '>' dividindo '>>' em contextos de tipos genéricos. */
  private eatGt(): boolean {
    if (this.pendingGt) {
      this.pendingGt = false;
      return true;
    }
    if (this.cur().text === '>') {
      this.i++;
      return true;
    }
    if (this.cur().text === '>>') {
      this.i++;
      this.pendingGt = true;
      return true;
    }
    return false;
  }
  private expectGt() {
    if (!this.eatGt()) {
      const t = this.cur();
      syntaxError(`Esperado '>' fechando parâmetros genéricos, encontrado '${t.text}'.`, t.line, t.column);
    }
  }
  private atGt(): boolean {
    return this.pendingGt || this.cur().text === '>' || this.cur().text === '>>';
  }

  parseUnit(): Unit {
    const items: Item[] = [];
    while (!this.eof()) items.push(this.parseItem());
    return { items };
  }

  parseStandaloneExpr(): Expr {
    const e = this.parseExpr(0, false);
    if (!this.eof())
      syntaxError(`Token inesperado '${this.cur().text}'.`, this.cur().line, this.cur().column);
    return e;
  }

  private parseAttrs(): Attr[] {
    const attrs: Attr[] = [];
    while (this.is('#')) {
      const h = this.toks[this.i++]!;
      if (this.eat('!'))
        syntaxError('Atributos internos #![...] estão fora do perfil.', h.line, h.column, 'unsupported');
      this.expect('[');
      const name = this.expectIdent('Esperado nome de atributo.').text;
      const args: string[] = [];
      if (this.eat('(')) {
        while (!this.is(')') && !this.eof()) {
          args.push(this.expectIdent('Esperado item em atributo.').text);
          if (!this.eat(',')) break;
        }
        this.expect(')');
      } else if (this.eat('=')) {
        args.push(this.toks[this.i++]!.text);
      }
      this.expect(']');
      if (name === 'no_mangle' || name === 'export_name' || name === 'link_section')
        syntaxError(`Atributo #[${name}] está fora do perfil Rust do jogo.`, h.line, h.column, 'unsupported');
      attrs.push({ name, args, line: h.line, column: h.column });
    }
    return attrs;
  }

  private parseItem(): Item {
    const attrs = this.parseAttrs();
    const start = this.cur();
    let pub = false;
    if (this.eat('pub')) {
      pub = true;
      if (this.eat('(')) {
        while (!this.is(')') && !this.eof()) this.i++;
        this.expect(')');
      }
    }
    const t = this.cur();
    if (t.text === 'unsafe')
      syntaxError(
        'Código unsafe é proibido no perfil seguro do Dungeon.exe.',
        t.line,
        t.column,
        'unsupported',
      );
    if (t.text === 'async')
      syntaxError(
        'async/await está fora do perfil determinístico do Dungeon.exe.',
        t.line,
        t.column,
        'unsupported',
      );
    if (t.text === 'extern')
      syntaxError(
        'Blocos e funções extern estão fora do perfil Rust do jogo.',
        t.line,
        t.column,
        'unsupported',
      );
    if (t.text === 'union')
      syntaxError('union está fora do perfil seguro Rust do jogo.', t.line, t.column, 'unsupported');
    if (t.text === 'static')
      syntaxError(
        'Variáveis static estão fora do perfil; use const ou locais em main.',
        t.line,
        t.column,
        'unsupported',
      );
    if (t.text === 'macro_rules')
      syntaxError('macro_rules! está fora do perfil Rust do jogo.', t.line, t.column, 'unsupported');

    if (t.text === 'fn') return this.parseFn(attrs, pub, start);
    if (t.text === 'struct') return this.parseStruct(attrs, pub, start);
    if (t.text === 'enum') return this.parseEnum(attrs, pub, start);
    if (t.text === 'trait') return this.parseTrait(attrs, pub, start);
    if (t.text === 'impl') return this.parseImpl(attrs, start);
    if (t.text === 'mod') return this.parseMod(attrs, pub, start);
    if (t.text === 'use') return this.parseUse(pub, start);
    if (t.text === 'const') {
      if (this.cur(1).text === 'fn')
        syntaxError('const fn está fora do perfil Rust do jogo.', t.line, t.column, 'unsupported');
      return this.parseConst(pub, start);
    }
    if (t.text === 'type') return this.parseTypeAlias(pub, start);

    syntaxError(
      `Esperado item Rust (fn, struct, enum, trait, impl, mod, use, const, type), encontrado '${t.text}'.`,
      t.line,
      t.column,
    );
  }

  private parseGenerics(): GenericParam[] {
    if (!this.eat('<')) return [];
    const out: GenericParam[] = [];
    while (!this.atGt() && !this.eof()) {
      const t = this.cur();
      if (t.kind === 'lifetime') {
        this.i++;
        const bounds: string[] = [];
        if (this.eat(':')) {
          do {
            const b = this.cur();
            if (b.kind !== 'lifetime') syntaxError('Esperado lifetime em restrição.', b.line, b.column);
            bounds.push(this.toks[this.i++]!.text);
          } while (this.eat('+'));
        }
        out.push({ kind: 'lifetime', name: t.text, bounds, line: t.line, column: t.column });
      } else if (t.text === 'const') {
        syntaxError('Const generics estão fora do perfil Rust do jogo.', t.line, t.column, 'unsupported');
      } else {
        const name = this.expectIdent('Esperado parâmetro genérico.').text;
        const bounds: string[] = [];
        if (this.eat(':')) {
          do {
            if (this.cur().kind === 'lifetime') {
              bounds.push(this.toks[this.i++]!.text);
            } else {
              let b = this.expectIdent('Esperado trait bound.').text;
              while (this.eat('::')) b += '::' + this.expectIdent().text;
              if (this.is('<')) this.skipTypeArgs();
              bounds.push(b);
            }
          } while (this.eat('+'));
        }
        out.push({ kind: 'type', name, bounds, line: t.line, column: t.column });
      }
      if (!this.eat(',')) break;
    }
    this.expectGt();
    return out;
  }

  private skipTypeArgs() {
    this.expect('<');
    while (!this.atGt() && !this.eof()) {
      if (this.cur().kind === 'lifetime') this.i++;
      else this.parseType();
      if (!this.eat(',')) break;
    }
    this.expectGt();
  }

  private parseWhere(): WherePred[] {
    if (!this.eat('where')) return [];
    const preds: WherePred[] = [];
    while (!this.is('{') && !this.is(';') && !this.eof()) {
      const t = this.cur();
      const target = t.kind === 'lifetime' ? this.toks[this.i++]!.text : this.expectIdent().text;
      this.expect(':');
      const bounds: string[] = [];
      do {
        if (this.cur().kind === 'lifetime') bounds.push(this.toks[this.i++]!.text);
        else {
          let b = this.expectIdent().text;
          while (this.eat('::')) b += '::' + this.expectIdent().text;
          if (this.is('<')) this.skipTypeArgs();
          bounds.push(b);
        }
      } while (this.eat('+'));
      preds.push({ target, bounds, line: t.line, column: t.column });
      if (!this.eat(',')) break;
    }
    return preds;
  }

  private parseFn(attrs: Attr[], pub: boolean, start: Token): FnItem {
    this.expect('fn');
    const name = this.expectIdent('Esperado nome da função.').text;
    const generics = this.parseGenerics();
    this.expect('(');
    const params: Param[] = [];
    while (!this.is(')') && !this.eof()) {
      const pt = this.cur();
      // self, mut self, &self, &mut self, &'a self, &'a mut self
      if (
        pt.text === '&' &&
        (this.cur(1).text === 'self' ||
          (this.cur(1).text === 'mut' && this.cur(2).text === 'self') ||
          (this.cur(1).kind === 'lifetime' &&
            (this.cur(2).text === 'self' || (this.cur(2).text === 'mut' && this.cur(3).text === 'self'))))
      ) {
        this.i++;
        if (this.cur().kind === 'lifetime') this.i++;
        const isMut = !!this.eat('mut');
        const st = this.expect('self');
        params.push({
          pat: {
            tag: 'ident',
            name: 'self',
            mut: false,
            ref: false,
            line: st.line,
            column: st.column,
            start: st.start,
            end: st.end,
          },
          ty: null,
          selfKind: isMut ? 'mutref' : 'ref',
          line: pt.line,
          column: pt.column,
        });
      } else if (pt.text === 'mut' && this.cur(1).text === 'self' && this.cur(2).text !== ':') {
        this.i++;
        const st = this.expect('self');
        params.push({
          pat: {
            tag: 'ident',
            name: 'self',
            mut: true,
            ref: false,
            line: st.line,
            column: st.column,
            start: st.start,
            end: st.end,
          },
          ty: null,
          selfKind: 'mutval',
          line: pt.line,
          column: pt.column,
        });
      } else if (pt.text === 'self' && this.cur(1).text !== ':') {
        const st = this.expect('self');
        params.push({
          pat: {
            tag: 'ident',
            name: 'self',
            mut: false,
            ref: false,
            line: st.line,
            column: st.column,
            start: st.start,
            end: st.end,
          },
          ty: null,
          selfKind: 'val',
          line: pt.line,
          column: pt.column,
        });
      } else {
        const pat = this.parsePat();
        this.expect(':');
        const ty = this.parseType();
        params.push({ pat, ty, line: pt.line, column: pt.column });
      }
      if (!this.eat(',')) break;
    }
    this.expect(')');
    let ret: TypeSyn | null = null;
    if (this.eat('->')) ret = this.parseType();
    const where = this.parseWhere();
    let body: BlockExpr | null = null;
    let end: number;
    if (this.is('{')) {
      body = this.parseBlock();
      end = body.end;
    } else {
      end = this.expect(';').end;
    }
    return {
      tag: 'fn',
      attrs,
      pub,
      name,
      generics,
      params,
      ret,
      where,
      body,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  private parseStruct(attrs: Attr[], pub: boolean, start: Token): StructItem {
    this.expect('struct');
    const name = this.expectIdent('Esperado nome da struct.').text;
    const generics = this.parseGenerics();
    const where = this.parseWhere();
    const fields: StructField[] = [];
    let kind: 'named' | 'tuple' | 'unit' = 'unit';
    let end: number;
    if (this.eat('{')) {
      kind = 'named';
      while (!this.is('}') && !this.eof()) {
        const ft = this.cur();
        const fpub = !!this.eat('pub');
        const fname = this.expectIdent('Esperado nome de campo.').text;
        this.expect(':');
        const fty = this.parseType();
        fields.push({ pub: fpub, name: fname, ty: fty, line: ft.line, column: ft.column });
        if (!this.eat(',')) break;
      }
      end = this.expect('}').end;
    } else if (this.eat('(')) {
      kind = 'tuple';
      let idx = 0;
      while (!this.is(')') && !this.eof()) {
        const ft = this.cur();
        const fpub = !!this.eat('pub');
        const fty = this.parseType();
        fields.push({ pub: fpub, name: String(idx++), ty: fty, line: ft.line, column: ft.column });
        if (!this.eat(',')) break;
      }
      this.expect(')');
      end = this.expect(';').end;
    } else {
      end = this.expect(';').end;
    }
    return {
      tag: 'struct',
      attrs,
      pub,
      name,
      generics,
      kind,
      fields,
      where,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  private parseEnum(attrs: Attr[], pub: boolean, start: Token): EnumItem {
    this.expect('enum');
    const name = this.expectIdent('Esperado nome do enum.').text;
    const generics = this.parseGenerics();
    const where = this.parseWhere();
    this.expect('{');
    const variants: EnumVariant[] = [];
    while (!this.is('}') && !this.eof()) {
      const vt = this.cur();
      const vname = this.expectIdent('Esperado variante do enum.').text;
      const fields: StructField[] = [];
      let kind: 'unit' | 'tuple' | 'named' = 'unit';
      let discriminant: Expr | undefined;
      if (this.eat('(')) {
        kind = 'tuple';
        let idx = 0;
        while (!this.is(')') && !this.eof()) {
          const ft = this.cur();
          fields.push({
            pub: true,
            name: String(idx++),
            ty: this.parseType(),
            line: ft.line,
            column: ft.column,
          });
          if (!this.eat(',')) break;
        }
        this.expect(')');
      } else if (this.eat('{')) {
        kind = 'named';
        while (!this.is('}') && !this.eof()) {
          const ft = this.cur();
          const fname = this.expectIdent().text;
          this.expect(':');
          fields.push({ pub: true, name: fname, ty: this.parseType(), line: ft.line, column: ft.column });
          if (!this.eat(',')) break;
        }
        this.expect('}');
      } else if (this.eat('=')) {
        discriminant = this.parseExpr(0, false);
      }
      variants.push({ name: vname, kind, fields, discriminant, line: vt.line, column: vt.column });
      if (!this.eat(',')) break;
    }
    const end = this.expect('}').end;
    return {
      tag: 'enum',
      attrs,
      pub,
      name,
      generics,
      variants,
      where,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  private parseTrait(attrs: Attr[], pub: boolean, start: Token): TraitItem {
    this.expect('trait');
    const name = this.expectIdent('Esperado nome do trait.').text;
    const generics = this.parseGenerics();
    const supertraits: string[] = [];
    if (this.eat(':')) {
      do {
        supertraits.push(this.expectIdent().text);
      } while (this.eat('+'));
    }
    this.expect('{');
    const methods: FnItem[] = [];
    while (!this.is('}') && !this.eof()) {
      const mattrs = this.parseAttrs();
      const mt = this.cur();
      if (mt.text === 'type')
        syntaxError(
          'Tipos associados em traits estão fora do perfil Rust do jogo.',
          mt.line,
          mt.column,
          'unsupported',
        );
      methods.push(this.parseFn(mattrs, true, mt));
    }
    const end = this.expect('}').end;
    return {
      tag: 'trait',
      attrs,
      pub,
      name,
      generics,
      supertraits,
      methods,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  private parseImpl(attrs: Attr[], start: Token): ImplItem {
    this.expect('impl');
    const generics = this.parseGenerics();
    const first = this.parseType();
    let traitName: string | null = null;
    let traitArgs: TypeSyn[] = [];
    let target: TypeSyn = first;
    if (this.eat('for')) {
      if (first.tag !== 'path') syntaxError('Nome de trait inválido em impl.', first.line, first.column);
      const last = first.segments[first.segments.length - 1]!;
      traitName = first.segments.map((s) => s.name).join('::');
      traitArgs = last.args;
      target = this.parseType();
    }
    const where = this.parseWhere();
    this.expect('{');
    const methods: FnItem[] = [];
    while (!this.is('}') && !this.eof()) {
      const mattrs = this.parseAttrs();
      const mt = this.cur();
      const mpub = !!this.eat('pub');
      methods.push(this.parseFn(mattrs, mpub, mt));
    }
    const end = this.expect('}').end;
    return {
      tag: 'impl',
      attrs,
      generics,
      traitName,
      traitArgs,
      target,
      where,
      methods,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  private parseMod(attrs: Attr[], pub: boolean, start: Token): ModItem {
    this.expect('mod');
    const name = this.expectIdent('Esperado nome do módulo.').text;
    if (this.is(';'))
      syntaxError(
        'Módulos em arquivos externos (`mod foo;`) estão fora do perfil; use `mod foo { ... }`.',
        this.cur().line,
        this.cur().column,
        'unsupported',
      );
    this.expect('{');
    const items: Item[] = [];
    while (!this.is('}') && !this.eof()) items.push(this.parseItem());
    const end = this.expect('}').end;
    return {
      tag: 'mod',
      attrs,
      pub,
      name,
      items,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  private parseUse(pub: boolean, start: Token): UseItem {
    this.expect('use');
    const path: string[] = [];
    let glob = false;
    let alias: string | undefined;
    let group: { name: string; alias?: string }[] | undefined;
    this.eat('::');
    path.push(this.expectIdent('Esperado caminho em use.').text);
    while (this.eat('::')) {
      if (this.eat('*')) {
        glob = true;
        break;
      }
      if (this.eat('{')) {
        group = [];
        while (!this.is('}') && !this.eof()) {
          const n = this.expectIdent().text;
          let a: string | undefined;
          if (this.eat('as')) a = this.expectIdent().text;
          group.push({ name: n, alias: a });
          if (!this.eat(',')) break;
        }
        this.expect('}');
        break;
      }
      path.push(this.expectIdent().text);
    }
    if (this.eat('as')) alias = this.expectIdent().text;
    const end = this.expect(';').end;
    return {
      tag: 'use',
      pub,
      path,
      glob,
      alias,
      group,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  private parseConst(pub: boolean, start: Token): Item {
    this.expect('const');
    const name = this.expectIdent('Esperado nome da constante.').text;
    this.expect(':');
    const ty = this.parseType();
    this.expect('=');
    const value = this.parseExpr(0, false);
    const end = this.expect(';').end;
    return {
      tag: 'const',
      pub,
      name,
      ty,
      value,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  private parseTypeAlias(pub: boolean, start: Token): Item {
    this.expect('type');
    const name = this.expectIdent('Esperado nome do alias de tipo.').text;
    const generics = this.parseGenerics();
    this.expect('=');
    const ty = this.parseType();
    const end = this.expect(';').end;
    return {
      tag: 'type',
      pub,
      name,
      generics,
      ty,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  parseType(): TypeSyn {
    const t = this.cur();
    if (t.text === 'dyn')
      syntaxError(
        'Trait objects dinâmicos (dyn Trait) estão fora do perfil Rust do jogo.',
        t.line,
        t.column,
        'unsupported',
      );
    if (t.text === 'impl')
      syntaxError(
        'Tipos opacos (impl Trait) estão fora do perfil; use genéricos <T: Trait>.',
        t.line,
        t.column,
        'unsupported',
      );
    if (t.text === '*')
      syntaxError(
        'Ponteiros brutos (*const/*mut) são proibidos no perfil seguro.',
        t.line,
        t.column,
        'unsupported',
      );

    if (this.eat('&')) {
      let lifetime: string | undefined;
      if (this.cur().kind === 'lifetime') lifetime = this.toks[this.i++]!.text;
      const mut = !!this.eat('mut');
      const inner = this.parseType();
      return {
        tag: 'ref',
        mut,
        lifetime,
        inner,
        line: t.line,
        column: t.column,
        start: t.start,
        end: inner.end,
      };
    }
    if (this.eat('[')) {
      const inner = this.parseType();
      if (this.eat(';')) {
        const lenTok = this.cur();
        if (lenTok.kind !== 'int')
          syntaxError('Tamanho de array deve ser inteiro constante.', lenTok.line, lenTok.column);
        this.i++;
        const end = this.expect(']').end;
        return {
          tag: 'array',
          inner,
          len: parseInt(lenTok.text, 10),
          line: t.line,
          column: t.column,
          start: t.start,
          end,
        };
      }
      const end = this.expect(']').end;
      return { tag: 'slice', inner, line: t.line, column: t.column, start: t.start, end };
    }
    if (this.eat('(')) {
      const elems: TypeSyn[] = [];
      while (!this.is(')') && !this.eof()) {
        elems.push(this.parseType());
        if (!this.eat(',')) break;
      }
      const end = this.expect(')').end;
      return { tag: 'tuple', elems, line: t.line, column: t.column, start: t.start, end };
    }
    if (this.eat('!')) return { tag: 'never', line: t.line, column: t.column, start: t.start, end: t.end };
    if (t.text === '_' && t.kind === 'ident') {
      this.i++;
      return { tag: 'infer', line: t.line, column: t.column, start: t.start, end: t.end };
    }
    if (t.text === 'fn') {
      this.i++;
      this.expect('(');
      const params: TypeSyn[] = [];
      while (!this.is(')') && !this.eof()) {
        params.push(this.parseType());
        if (!this.eat(',')) break;
      }
      let end = this.expect(')').end;
      let ret: TypeSyn | null = null;
      if (this.eat('->')) {
        ret = this.parseType();
        end = ret.end;
      }
      return { tag: 'fn', params, ret, line: t.line, column: t.column, start: t.start, end };
    }
    // path type
    const segments: { name: string; args: TypeSyn[]; lifetimes: string[] }[] = [];
    this.eat('::');
    do {
      const name = this.expectIdent('Esperado nome de tipo.').text;
      const args: TypeSyn[] = [];
      const lifetimes: string[] = [];
      if (this.eat('<')) {
        while (!this.atGt() && !this.eof()) {
          if (this.cur().kind === 'lifetime') lifetimes.push(this.toks[this.i++]!.text);
          else args.push(this.parseType());
          if (!this.eat(',')) break;
        }
        this.expectGt();
      }
      segments.push({ name, args, lifetimes });
    } while (this.eat('::'));
    const lastEnd = this.toks[this.i - 1]!.end;
    return { tag: 'path', segments, line: t.line, column: t.column, start: t.start, end: lastEnd };
  }

  parsePat(): Pat {
    const first = this.parseSinglePat();
    if (!this.is('|')) return first;
    const alts: Pat[] = [first];
    while (this.eat('|')) alts.push(this.parseSinglePat());
    return {
      tag: 'or',
      alts,
      line: first.line,
      column: first.column,
      start: first.start,
      end: alts[alts.length - 1]!.end,
    };
  }

  private parseSinglePat(): Pat {
    const t = this.cur();
    if (this.eat('&')) {
      const mut = !!this.eat('mut');
      const inner = this.parseSinglePat();
      return { tag: 'ref', mut, inner, line: t.line, column: t.column, start: t.start, end: inner.end };
    }
    if (t.text === '_' && t.kind === 'ident') {
      this.i++;
      return { tag: 'wild', line: t.line, column: t.column, start: t.start, end: t.end };
    }
    if (this.eat('(')) {
      const elems: Pat[] = [];
      while (!this.is(')') && !this.eof()) {
        elems.push(this.parsePat());
        if (!this.eat(',')) break;
      }
      const end = this.expect(')').end;
      return { tag: 'tuple', elems, line: t.line, column: t.column, start: t.start, end };
    }
    // literal or range pattern
    if (
      t.kind === 'int' ||
      t.kind === 'float' ||
      t.kind === 'char' ||
      t.kind === 'str' ||
      t.text === 'true' ||
      t.text === 'false' ||
      (t.text === '-' && (this.cur(1).kind === 'int' || this.cur(1).kind === 'float'))
    ) {
      const lit = this.parsePatLit();
      if (this.is('..=') || this.is('..')) {
        const inc = this.toks[this.i++]!.text === '..=';
        const end = this.parsePatLit();
        return {
          tag: 'range',
          lo: lit,
          hi: end,
          inclusive: inc,
          line: t.line,
          column: t.column,
          start: t.start,
          end: end.end,
        };
      }
      return { tag: 'lit', expr: lit, line: t.line, column: t.column, start: lit.start, end: lit.end };
    }
    let isRef = false;
    let isMut = false;
    if (this.eat('ref')) isRef = true;
    if (this.eat('mut')) isMut = true;
    const name = this.expectIdent('Esperado padrão.').text;
    // path / enum / struct pattern
    if (this.is('::') || this.is('(') || this.is('{')) {
      const segments = [name];
      while (this.eat('::')) segments.push(this.expectIdent().text);
      if (this.eat('(')) {
        const args: Pat[] = [];
        while (!this.is(')') && !this.eof()) {
          args.push(this.parsePat());
          if (!this.eat(',')) break;
        }
        const end = this.expect(')').end;
        return { tag: 'path', segments, args, line: t.line, column: t.column, start: t.start, end };
      }
      if (this.eat('{')) {
        const fields: { name: string; pat: Pat }[] = [];
        let rest = false;
        while (!this.is('}') && !this.eof()) {
          if (this.eat('..')) {
            rest = true;
            break;
          }
          const ft = this.cur();
          const fm = !!this.eat('mut');
          const fname = this.expectIdent().text;
          let fpat: Pat;
          if (this.eat(':')) fpat = this.parsePat();
          else
            fpat = {
              tag: 'ident',
              name: fname,
              mut: fm,
              ref: false,
              line: ft.line,
              column: ft.column,
              start: ft.start,
              end: ft.end,
            };
          fields.push({ name: fname, pat: fpat });
          if (!this.eat(',')) break;
        }
        const end = this.expect('}').end;
        return { tag: 'struct', segments, fields, rest, line: t.line, column: t.column, start: t.start, end };
      }
      return {
        tag: 'path',
        segments,
        line: t.line,
        column: t.column,
        start: t.start,
        end: this.toks[this.i - 1]!.end,
      };
    }
    // Single uppercase identifier like None or North
    if (!isMut && !isRef && name[0]! >= 'A' && name[0]! <= 'Z') {
      return {
        tag: 'path',
        segments: [name],
        line: t.line,
        column: t.column,
        start: t.start,
        end: this.toks[this.i - 1]!.end,
      };
    }
    return {
      tag: 'ident',
      name,
      mut: isMut,
      ref: isRef,
      line: t.line,
      column: t.column,
      start: t.start,
      end: this.toks[this.i - 1]!.end,
    };
  }

  private parsePatLit(): Expr {
    const t = this.cur();
    if (this.eat('-')) {
      const inner = this.parsePatLit();
      return {
        tag: 'unary',
        op: '-',
        expr: inner,
        line: t.line,
        column: t.column,
        start: t.start,
        end: inner.end,
      };
    }
    this.i++;
    if (t.kind === 'int')
      return {
        tag: 'int',
        value: parseInt(t.text),
        suffix: t.suffix,
        line: t.line,
        column: t.column,
        start: t.start,
        end: t.end,
      };
    if (t.kind === 'float')
      return {
        tag: 'float',
        value: parseFloat(t.text),
        suffix: t.suffix,
        line: t.line,
        column: t.column,
        start: t.start,
        end: t.end,
      };
    if (t.kind === 'char')
      return { tag: 'char', value: t.text, line: t.line, column: t.column, start: t.start, end: t.end };
    if (t.kind === 'str')
      return { tag: 'str', value: t.text, line: t.line, column: t.column, start: t.start, end: t.end };
    if (t.text === 'true' || t.text === 'false')
      return {
        tag: 'bool',
        value: t.text === 'true',
        line: t.line,
        column: t.column,
        start: t.start,
        end: t.end,
      };
    syntaxError(`Esperado literal no padrão, encontrado '${t.text}'.`, t.line, t.column);
  }

  parseBlock(): BlockExpr {
    const open = this.expect('{');
    if (++this.depth > MAX_DEPTH) syntaxError('Aninhamento excessivo de blocos.', open.line, open.column);
    const stmts: Stmt[] = [];
    let tail: Expr | null = null;
    while (!this.is('}') && !this.eof()) {
      if (this.eat(';')) continue;
      const t = this.cur();
      if (t.text === 'let') {
        stmts.push(this.parseLet());
        continue;
      }
      if (
        t.text === 'fn' ||
        t.text === 'struct' ||
        t.text === 'enum' ||
        t.text === 'trait' ||
        t.text === 'impl' ||
        t.text === 'use' ||
        t.text === 'const' ||
        t.text === 'type' ||
        t.text === 'mod' ||
        (t.text === 'pub' &&
          ['fn', 'struct', 'enum', 'trait', 'use', 'const', 'type', 'mod'].includes(this.cur(1).text)) ||
        t.text === '#'
      ) {
        const item = this.parseItem();
        stmts.push({
          tag: 'item',
          item,
          line: item.line,
          column: item.column,
          start: item.start,
          end: item.end,
        });
        continue;
      }
      const expr = this.parseExpr(0, false);
      const hasSemi = !!this.eat(';');
      if (hasSemi) {
        stmts.push({
          tag: 'expr',
          expr,
          semi: true,
          line: expr.line,
          column: expr.column,
          start: expr.start,
          end: expr.end,
        });
      } else if (this.is('}')) {
        tail = expr;
        break;
      } else if (this.isBlockLike(expr)) {
        stmts.push({
          tag: 'expr',
          expr,
          semi: false,
          line: expr.line,
          column: expr.column,
          start: expr.start,
          end: expr.end,
        });
      } else {
        syntaxError(
          `Esperado ';' após expressão, encontrado '${this.cur().text}'.`,
          this.cur().line,
          this.cur().column,
        );
      }
    }
    this.depth--;
    const close = this.expect('}');
    return {
      tag: 'block',
      stmts,
      tail,
      line: open.line,
      column: open.column,
      start: open.start,
      end: close.end,
    };
  }

  private isBlockLike(e: Expr): boolean {
    return (
      e.tag === 'block' ||
      e.tag === 'if' ||
      e.tag === 'if_let' ||
      e.tag === 'while' ||
      e.tag === 'while_let' ||
      e.tag === 'loop' ||
      e.tag === 'for' ||
      e.tag === 'match'
    );
  }

  private parseLet(): Stmt {
    const start = this.expect('let');
    const pat = this.parsePat();
    let ty: TypeSyn | null = null;
    if (this.eat(':')) ty = this.parseType();
    let init: Expr | null = null;
    if (this.eat('=')) init = this.parseExpr(0, false);
    const end = this.expect(';').end;
    return { tag: 'let', pat, ty, init, line: start.line, column: start.column, start: start.start, end };
  }

  private parseExpr(minBp: number, noStruct: boolean): Expr {
    let lhs = this.parsePrefix(noStruct);

    while (!this.eof()) {
      const t = this.cur();
      if (t.kind === 'str' || t.kind === 'char') break;

      // postfix: ., (), [], ?, as
      if (t.text === '.') {
        if (this.cur(1).text === 'await')
          syntaxError(
            '.await está fora do perfil determinístico do Dungeon.exe.',
            t.line,
            t.column,
            'unsupported',
          );
        this.i++;
        const ft = this.cur();
        if (ft.kind === 'int') {
          this.i++;
          lhs = {
            tag: 'field',
            recv: lhs,
            name: ft.text,
            line: lhs.line,
            column: lhs.column,
            start: lhs.start,
            end: ft.end,
          };
        } else {
          const name = this.expectIdent('Esperado nome de campo ou método.').text;
          let turbo: TypeSyn[] | null = null;
          if (this.is('::') && this.cur(1).text === '<') {
            this.i++;
            this.i++;
            turbo = [];
            while (!this.atGt() && !this.eof()) {
              turbo.push(this.parseType());
              if (!this.eat(',')) break;
            }
            this.expectGt();
          }
          if (this.eat('(')) {
            const args = this.parseArgs(')');
            lhs = {
              tag: 'method',
              recv: lhs,
              name,
              turbo,
              args,
              line: lhs.line,
              column: lhs.column,
              start: lhs.start,
              end: this.toks[this.i - 1]!.end,
            };
          } else {
            if (turbo) syntaxError('Turbofish em acesso de campo inválido.', ft.line, ft.column);
            lhs = {
              tag: 'field',
              recv: lhs,
              name,
              line: lhs.line,
              column: lhs.column,
              start: lhs.start,
              end: ft.end,
            };
          }
        }
        continue;
      }
      if (t.text === '(' && !this.isBlockLike(lhs)) {
        this.i++;
        const args = this.parseArgs(')');
        lhs = {
          tag: 'call',
          callee: lhs,
          args,
          line: lhs.line,
          column: lhs.column,
          start: lhs.start,
          end: this.toks[this.i - 1]!.end,
        };
        continue;
      }
      if (t.text === '[' && !this.isBlockLike(lhs)) {
        this.i++;
        const index = this.parseExpr(0, false);
        const end = this.expect(']').end;
        lhs = { tag: 'index', recv: lhs, index, line: lhs.line, column: lhs.column, start: lhs.start, end };
        continue;
      }
      if (t.text === '?') {
        this.i++;
        lhs = { tag: 'try', expr: lhs, line: t.line, column: t.column, start: lhs.start, end: t.end };
        continue;
      }
      if (t.text === 'as' && minBp <= 22) {
        this.i++;
        const ty = this.parseType();
        lhs = { tag: 'cast', expr: lhs, ty, line: t.line, column: t.column, start: lhs.start, end: ty.end };
        continue;
      }

      // infix & assignment & range
      if (this.isBlockLike(lhs) && t.line > this.toks[this.i - 1]!.line) break;
      const bp = infixBp(t.text);
      if (!bp || bp[0] < minBp) break;
      const op = this.toks[this.i++]!.text;

      if (op === '..' || op === '..=') {
        const inc = op === '..=';
        let endExpr: Expr | null = null;
        if (![';', ')', ']', '}', ',', '{'].includes(this.cur().text)) {
          endExpr = this.parseExpr(bp[1], noStruct);
        }
        lhs = {
          tag: 'range',
          lo: lhs,
          hi: endExpr,
          inclusive: inc,
          line: t.line,
          column: t.column,
          start: lhs.start,
          end: endExpr ? endExpr.end : t.end,
        };
        continue;
      }

      const rhs = this.parseExpr(bp[1], noStruct);
      if (ASSIGN_OPS.has(op)) {
        lhs = {
          tag: 'assign',
          op,
          target: lhs,
          value: rhs,
          line: t.line,
          column: t.column,
          start: lhs.start,
          end: rhs.end,
        };
      } else {
        lhs = {
          tag: 'binary',
          op,
          left: lhs,
          right: rhs,
          line: t.line,
          column: t.column,
          start: lhs.start,
          end: rhs.end,
        };
      }
    }
    return lhs;
  }

  private parsePrefix(noStruct: boolean): Expr {
    const t = this.cur();
    if (t.kind === 'str') {
      this.i++;
      return { tag: 'str', value: t.text, line: t.line, column: t.column, start: t.start, end: t.end };
    }
    if (t.kind === 'char') {
      this.i++;
      return { tag: 'char', value: t.text, line: t.line, column: t.column, start: t.start, end: t.end };
    }
    if (t.text === 'unsafe')
      syntaxError(
        'Bloco unsafe é proibido no perfil seguro do Dungeon.exe.',
        t.line,
        t.column,
        'unsupported',
      );
    if (t.text === 'async')
      syntaxError(
        'Bloco async está fora do perfil determinístico do Dungeon.exe.',
        t.line,
        t.column,
        'unsupported',
      );

    // labeled loop: 'a: loop / while / for
    if (t.kind === 'lifetime' && this.cur(1).text === ':') {
      const label = this.toks[this.i++]!.text;
      this.i++;
      const inner = this.parsePrefix(noStruct);
      if (inner.tag === 'loop' || inner.tag === 'while' || inner.tag === 'while_let' || inner.tag === 'for') {
        inner.label = label;
        return inner;
      }
      syntaxError('Rótulo só pode ser aplicado a loop, while ou for.', t.line, t.column);
    }

    if (t.text === '{') return this.parseBlock();
    if (t.text === 'if') return this.parseIf();
    if (t.text === 'while') return this.parseWhile();
    if (t.text === 'loop') {
      this.i++;
      const body = this.parseBlock();
      return { tag: 'loop', body, line: t.line, column: t.column, start: t.start, end: body.end };
    }
    if (t.text === 'for') return this.parseFor();
    if (t.text === 'match') return this.parseMatch();
    if (t.text === 'return') {
      this.i++;
      let value: Expr | null = null;
      if (![';', '}', ',', ')'].includes(this.cur().text)) value = this.parseExpr(0, noStruct);
      return {
        tag: 'return',
        value,
        line: t.line,
        column: t.column,
        start: t.start,
        end: value ? value.end : t.end,
      };
    }
    if (t.text === 'break') {
      this.i++;
      let label: string | undefined;
      if (this.cur().kind === 'lifetime') label = this.toks[this.i++]!.text;
      let value: Expr | null = null;
      if (![';', '}', ',', ')'].includes(this.cur().text)) value = this.parseExpr(0, noStruct);
      return {
        tag: 'break',
        label,
        value,
        line: t.line,
        column: t.column,
        start: t.start,
        end: value ? value.end : t.end,
      };
    }
    if (t.text === 'continue') {
      this.i++;
      let label: string | undefined;
      if (this.cur().kind === 'lifetime') label = this.toks[this.i++]!.text;
      return {
        tag: 'continue',
        label,
        line: t.line,
        column: t.column,
        start: t.start,
        end: this.toks[this.i - 1]!.end,
      };
    }

    // closures: || expr, |x| expr, move |x| expr
    if (t.text === 'move' && (this.cur(1).text === '|' || this.cur(1).text === '||')) {
      this.i++;
      return this.parseClosure(true, t);
    }
    if (t.text === '|' || t.text === '||') return this.parseClosure(false, t);

    // range prefix ..b / ..=b / ..
    if (t.text === '..' || t.text === '..=') {
      const inc = this.toks[this.i++]!.text === '..=';
      let endExpr: Expr | null = null;
      if (![';', ')', ']', '}', ','].includes(this.cur().text)) endExpr = this.parseExpr(7, noStruct);
      return {
        tag: 'range',
        lo: null,
        hi: endExpr,
        inclusive: inc,
        line: t.line,
        column: t.column,
        start: t.start,
        end: endExpr ? endExpr.end : t.end,
      };
    }

    // unary: -, !, *, &, &mut, &&
    if (t.kind === 'op' && (t.text === '-' || t.text === '!' || t.text === '*')) {
      this.i++;
      const expr = this.parseExpr(23, noStruct);
      return {
        tag: 'unary',
        op: t.text as '-' | '!' | '*',
        expr,
        line: t.line,
        column: t.column,
        start: t.start,
        end: expr.end,
      };
    }
    if (t.kind === 'op' && t.text === '&') {
      this.i++;
      const mut = !!this.eat('mut');
      const expr = this.parseExpr(23, noStruct);
      return { tag: 'ref', mut, expr, line: t.line, column: t.column, start: t.start, end: expr.end };
    }
    if (t.kind === 'op' && t.text === '&&') {
      this.i++;
      const mut = !!this.eat('mut');
      const expr = this.parseExpr(23, noStruct);
      const inner: Expr = {
        tag: 'ref',
        mut,
        expr,
        line: t.line,
        column: t.column,
        start: t.start,
        end: expr.end,
      };
      return {
        tag: 'ref',
        mut: false,
        expr: inner,
        line: t.line,
        column: t.column,
        start: t.start,
        end: expr.end,
      };
    }

    // literals
    if (t.kind === 'int') {
      this.i++;
      const val =
        t.text.startsWith('0x') || t.text.startsWith('0X')
          ? parseInt(t.text.slice(2), 16)
          : t.text.startsWith('0b') || t.text.startsWith('0B')
            ? parseInt(t.text.slice(2), 2)
            : t.text.startsWith('0o') || t.text.startsWith('0O')
              ? parseInt(t.text.slice(2), 8)
              : parseInt(t.text, 10);
      return {
        tag: 'int',
        value: val,
        suffix: t.suffix,
        line: t.line,
        column: t.column,
        start: t.start,
        end: t.end,
      };
    }
    if (t.kind === 'float') {
      this.i++;
      return {
        tag: 'float',
        value: parseFloat(t.text),
        suffix: t.suffix,
        line: t.line,
        column: t.column,
        start: t.start,
        end: t.end,
      };
    }
    if (t.text === 'true' || t.text === 'false') {
      this.i++;
      return {
        tag: 'bool',
        value: t.text === 'true',
        line: t.line,
        column: t.column,
        start: t.start,
        end: t.end,
      };
    }

    // paren or tuple
    if (this.eat('(')) {
      if (this.eat(')'))
        return {
          tag: 'tuple',
          elems: [],
          line: t.line,
          column: t.column,
          start: t.start,
          end: this.toks[this.i - 1]!.end,
        };
      const first = this.parseExpr(0, false);
      if (this.eat(',')) {
        const elems = [first];
        while (!this.is(')') && !this.eof()) {
          elems.push(this.parseExpr(0, false));
          if (!this.eat(',')) break;
        }
        const end = this.expect(')').end;
        return { tag: 'tuple', elems, line: t.line, column: t.column, start: t.start, end };
      }
      const end = this.expect(')').end;
      return { tag: 'paren', expr: first, line: t.line, column: t.column, start: t.start, end };
    }

    // array literal [a, b] or [val; count]
    if (this.eat('[')) {
      if (this.eat(']'))
        return {
          tag: 'array',
          elems: [],
          line: t.line,
          column: t.column,
          start: t.start,
          end: this.toks[this.i - 1]!.end,
        };
      const first = this.parseExpr(0, false);
      if (this.eat(';')) {
        const count = this.parseExpr(0, false);
        const end = this.expect(']').end;
        return { tag: 'repeat', elem: first, count, line: t.line, column: t.column, start: t.start, end };
      }
      const elems = [first];
      while (this.eat(',')) {
        if (this.is(']')) break;
        elems.push(this.parseExpr(0, false));
      }
      const end = this.expect(']').end;
      return { tag: 'array', elems, line: t.line, column: t.column, start: t.start, end };
    }

    // path, macro call, or struct literal (inclui move() da API do jogo)
    if (
      t.kind === 'ident' ||
      t.text === 'self' ||
      t.text === 'Self' ||
      t.text === 'crate' ||
      t.text === 'super' ||
      (t.text === 'move' && this.cur(1).text === '(')
    ) {
      const segments: { name: string; args?: TypeSyn[] }[] = [];
      segments.push({ name: this.toks[this.i++]!.text });
      while (this.is('::')) {
        if (this.cur(1).text === '<') {
          this.i += 2;
          const args: TypeSyn[] = [];
          while (!this.atGt() && !this.eof()) {
            args.push(this.parseType());
            if (!this.eat(',')) break;
          }
          this.expectGt();
          segments[segments.length - 1]!.args = args;
        } else {
          this.i++;
          segments.push({ name: this.expectIdent().text });
        }
      }
      // macro call: name!(...) or name![...]
      if (this.is('!')) {
        const macroName = segments.map((s) => s.name).join('::');
        return this.parseMacroCall(macroName, t);
      }
      // struct literal: Path { a: 1, b, ..base }
      if (!noStruct && this.is('{') && this.looksLikeStructLit()) {
        return this.parseStructLit(segments, t);
      }
      return {
        tag: 'path',
        segments,
        line: t.line,
        column: t.column,
        start: t.start,
        end: this.toks[this.i - 1]!.end,
      };
    }

    syntaxError(`Expressão inesperada '${t.text || 'fim do arquivo'}'.`, t.line, t.column);
  }

  private looksLikeStructLit(): boolean {
    if (this.cur().text !== '{') return false;
    const t1 = this.cur(1);
    const t2 = this.cur(2);
    if (t1.text === '}') return true;
    if (t1.text === '..') return true;
    if (t1.kind === 'ident' && (t2.text === ':' || t2.text === ',' || t2.text === '}')) return true;
    return false;
  }

  private parseStructLit(path: { name: string; args?: TypeSyn[] }[], start: Token): Expr {
    this.expect('{');
    const fields: { name: string; value: Expr }[] = [];
    let base: Expr | null = null;
    while (!this.is('}') && !this.eof()) {
      if (this.eat('..')) {
        base = this.parseExpr(0, false);
        break;
      }
      const ft = this.cur();
      const fname = this.expectIdent('Esperado nome de campo.').text;
      let val: Expr;
      if (this.eat(':')) val = this.parseExpr(0, false);
      else
        val = {
          tag: 'path',
          segments: [{ name: fname }],
          line: ft.line,
          column: ft.column,
          start: ft.start,
          end: ft.end,
        };
      fields.push({ name: fname, value: val });
      if (!this.eat(',')) break;
    }
    const end = this.expect('}').end;
    return {
      tag: 'struct',
      path,
      fields,
      base,
      line: start.line,
      column: start.column,
      start: start.start,
      end,
    };
  }

  private parseMacroCall(name: string, start: Token): Expr {
    this.expect('!');
    const bare = name.includes('::') ? name.split('::').pop()! : name;
    if (!BUILTIN_MACROS.has(bare))
      syntaxError(
        `Macro '${name}!' está fora do perfil Rust do jogo.`,
        start.line,
        start.column,
        'unsupported',
      );
    const open = this.cur().text;
    const close = open === '(' ? ')' : open === '[' ? ']' : open === '{' ? '}' : '';
    if (!close) syntaxError(`Esperado delimitador após '${name}!'.`, this.cur().line, this.cur().column);
    this.i++;

    if (bare === 'vec') {
      if (this.eat(close))
        return {
          tag: 'macro',
          name: bare,
          args: [],
          line: start.line,
          column: start.column,
          start: start.start,
          end: this.toks[this.i - 1]!.end,
        };
      const first = this.parseExpr(0, false);
      if (this.eat(';')) {
        const count = this.parseExpr(0, false);
        const end = this.expect(close).end;
        return {
          tag: 'macro',
          name: bare,
          args: [],
          repeat: { elem: first, count },
          line: start.line,
          column: start.column,
          start: start.start,
          end,
        };
      }
      const args = [first];
      while (this.eat(',')) {
        if (this.is(close)) break;
        args.push(this.parseExpr(0, false));
      }
      const end = this.expect(close).end;
      return {
        tag: 'macro',
        name: bare,
        args,
        line: start.line,
        column: start.column,
        start: start.start,
        end,
      };
    }

    if (bare === 'matches') {
      const expr = this.parseExpr(0, false);
      this.expect(',');
      const pat = this.parsePat();
      let guard: Expr | null = null;
      if (this.eat('if')) guard = this.parseExpr(0, false);
      this.eat(',');
      const end = this.expect(close).end;
      return {
        tag: 'macro',
        name: bare,
        args: [],
        matchPat: { expr, pat, guard },
        line: start.line,
        column: start.column,
        start: start.start,
        end,
      };
    }

    const args = this.parseArgs(close);
    return {
      tag: 'macro',
      name: bare,
      args,
      line: start.line,
      column: start.column,
      start: start.start,
      end: this.toks[this.i - 1]!.end,
    };
  }

  private parseClosure(move: boolean, start: Token): Expr {
    const params: { pat: Pat; ty: TypeSyn | null }[] = [];
    if (!this.eat('||')) {
      this.expect('|');
      while (!this.is('|') && !this.eof()) {
        const pat = this.parseSinglePat();
        let ty: TypeSyn | null = null;
        if (this.eat(':')) ty = this.parseType();
        params.push({ pat, ty });
        if (!this.eat(',')) break;
      }
      this.expect('|');
    }
    let ret: TypeSyn | null = null;
    if (this.eat('->')) ret = this.parseType();
    const body = ret ? this.parseBlock() : this.parseExpr(0, false);
    return {
      tag: 'closure',
      move,
      params,
      ret,
      body,
      line: start.line,
      column: start.column,
      start: start.start,
      end: body.end,
    };
  }

  private parseIf(): Expr {
    const start = this.expect('if');
    if (this.eat('let')) {
      const pat = this.parsePat();
      this.expect('=');
      const expr = this.parseExpr(0, true);
      const then = this.parseBlock();
      let otherwise: Expr | null = null;
      if (this.eat('else')) otherwise = this.is('if') ? this.parseIf() : this.parseBlock();
      return {
        tag: 'if_let',
        pat,
        expr,
        then,
        otherwise,
        line: start.line,
        column: start.column,
        start: start.start,
        end: (otherwise ?? then).end,
      };
    }
    const cond = this.parseExpr(0, true);
    const then = this.parseBlock();
    let otherwise: Expr | null = null;
    if (this.eat('else')) otherwise = this.is('if') ? this.parseIf() : this.parseBlock();
    return {
      tag: 'if',
      cond,
      then,
      otherwise,
      line: start.line,
      column: start.column,
      start: start.start,
      end: (otherwise ?? then).end,
    };
  }

  private parseWhile(): Expr {
    const start = this.expect('while');
    if (this.eat('let')) {
      const pat = this.parsePat();
      this.expect('=');
      const expr = this.parseExpr(0, true);
      const body = this.parseBlock();
      return {
        tag: 'while_let',
        pat,
        expr,
        body,
        line: start.line,
        column: start.column,
        start: start.start,
        end: body.end,
      };
    }
    const cond = this.parseExpr(0, true);
    const body = this.parseBlock();
    return {
      tag: 'while',
      cond,
      body,
      line: start.line,
      column: start.column,
      start: start.start,
      end: body.end,
    };
  }

  private parseFor(): Expr {
    const start = this.expect('for');
    const pat = this.parsePat();
    this.expect('in');
    const iter = this.parseExpr(0, true);
    const body = this.parseBlock();
    return {
      tag: 'for',
      pat,
      iter,
      body,
      line: start.line,
      column: start.column,
      start: start.start,
      end: body.end,
    };
  }

  private parseMatch(): Expr {
    const start = this.expect('match');
    const scrutinee = this.parseExpr(0, true);
    this.expect('{');
    const arms: MatchArm[] = [];
    while (!this.is('}') && !this.eof()) {
      const at = this.cur();
      const pat = this.parsePat();
      let guard: Expr | null = null;
      if (this.eat('if')) guard = this.parseExpr(0, false);
      this.expect('=>');
      const body = this.parseExpr(0, false);
      arms.push({ pat, guard, body, line: at.line, column: at.column });
      if (!this.eat(',') && !this.isBlockLike(body) && !this.is('}'))
        syntaxError("Esperado ',' entre braços do match.", this.cur().line, this.cur().column);
    }
    const end = this.expect('}').end;
    return { tag: 'match', scrutinee, arms, line: start.line, column: start.column, start: start.start, end };
  }

  private parseArgs(close: string): Expr[] {
    const args: Expr[] = [];
    while (!this.is(close) && !this.eof()) {
      args.push(this.parseExpr(0, false));
      if (!this.eat(',')) break;
    }
    this.expect(close);
    return args;
  }
}

const ASSIGN_OPS = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']);

function infixBp(op: string): [number, number] | null {
  if (ASSIGN_OPS.has(op)) return [2, 1];
  if (op === '..' || op === '..=') return [6, 7];
  if (op === '||') return [8, 9];
  if (op === '&&') return [10, 11];
  if (op === '==' || op === '!=' || op === '<' || op === '<=' || op === '>' || op === '>=') return [12, 13];
  if (op === '|') return [14, 15];
  if (op === '^') return [15, 16];
  if (op === '&') return [16, 17];
  if (op === '<<' || op === '>>') return [17, 18];
  if (op === '+' || op === '-') return [18, 19];
  if (op === '*' || op === '/' || op === '%') return [20, 21];
  return null;
}

export function parseRust(source: string): Unit {
  return new Parser(lexRust(source)).parseUnit();
}

export function parseRustExpr(source: string): Expr {
  return new Parser(lexRust(source)).parseStandaloneExpr();
}
