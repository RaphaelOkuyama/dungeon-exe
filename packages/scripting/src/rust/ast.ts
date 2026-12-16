/** AST do subconjunto Rust 2021 do Dungeon.exe. */

export interface Span {
  line: number;
  column: number;
  start: number;
  end: number;
}

export interface Unit {
  items: Item[];
}

export interface Attr {
  name: string;
  args: string[];
  line: number;
  column: number;
}

export interface GenericParam {
  kind: 'type' | 'lifetime';
  name: string;
  bounds: string[];
  line: number;
  column: number;
}

export interface WherePred {
  target: string;
  bounds: string[];
  line: number;
  column: number;
}

export type Item =
  FnItem | StructItem | EnumItem | TraitItem | ImplItem | ModItem | UseItem | ConstItem | TypeAliasItem;

export interface Param {
  pat: Pat;
  ty: TypeSyn | null; // null apenas para self / &self / &mut self
  selfKind?: 'val' | 'mutval' | 'ref' | 'mutref';
  line: number;
  column: number;
}

export interface FnItem extends Span {
  tag: 'fn';
  attrs: Attr[];
  pub: boolean;
  name: string;
  generics: GenericParam[];
  params: Param[];
  ret: TypeSyn | null;
  where: WherePred[];
  body: BlockExpr | null; // null em assinatura de trait
}

export interface StructField {
  pub: boolean;
  name: string;
  ty: TypeSyn;
  line: number;
  column: number;
}

export interface StructItem extends Span {
  tag: 'struct';
  attrs: Attr[];
  pub: boolean;
  name: string;
  generics: GenericParam[];
  kind: 'named' | 'tuple' | 'unit';
  fields: StructField[];
  where: WherePred[];
}

export interface EnumVariant {
  name: string;
  kind: 'unit' | 'tuple' | 'named';
  fields: StructField[];
  discriminant?: Expr;
  line: number;
  column: number;
}

export interface EnumItem extends Span {
  tag: 'enum';
  attrs: Attr[];
  pub: boolean;
  name: string;
  generics: GenericParam[];
  variants: EnumVariant[];
  where: WherePred[];
}

export interface TraitItem extends Span {
  tag: 'trait';
  attrs: Attr[];
  pub: boolean;
  name: string;
  generics: GenericParam[];
  supertraits: string[];
  methods: FnItem[];
}

export interface ImplItem extends Span {
  tag: 'impl';
  attrs: Attr[];
  generics: GenericParam[];
  traitName: string | null;
  traitArgs: TypeSyn[];
  target: TypeSyn;
  where: WherePred[];
  methods: FnItem[];
}

export interface ModItem extends Span {
  tag: 'mod';
  attrs: Attr[];
  pub: boolean;
  name: string;
  items: Item[];
}

export interface UseItem extends Span {
  tag: 'use';
  pub: boolean;
  path: string[];
  glob: boolean;
  alias?: string;
  group?: { name: string; alias?: string }[];
}

export interface ConstItem extends Span {
  tag: 'const';
  pub: boolean;
  name: string;
  ty: TypeSyn;
  value: Expr;
}

export interface TypeAliasItem extends Span {
  tag: 'type';
  pub: boolean;
  name: string;
  generics: GenericParam[];
  ty: TypeSyn;
}

export type TypeSyn =
  | (Span & { tag: 'path'; segments: { name: string; args: TypeSyn[]; lifetimes: string[] }[] })
  | (Span & { tag: 'ref'; mut: boolean; lifetime?: string; inner: TypeSyn })
  | (Span & { tag: 'slice'; inner: TypeSyn })
  | (Span & { tag: 'array'; inner: TypeSyn; len: number })
  | (Span & { tag: 'tuple'; elems: TypeSyn[] })
  | (Span & { tag: 'fn'; params: TypeSyn[]; ret: TypeSyn | null })
  | (Span & { tag: 'infer' })
  | (Span & { tag: 'never' });

export type Pat =
  | (Span & { tag: 'wild' })
  | (Span & { tag: 'ident'; name: string; mut: boolean; ref: boolean })
  | (Span & { tag: 'lit'; expr: Expr })
  | (Span & { tag: 'range'; lo: Expr; hi: Expr; inclusive: boolean })
  | (Span & { tag: 'tuple'; elems: Pat[] })
  | (Span & { tag: 'path'; segments: string[]; args?: Pat[] })
  | (Span & { tag: 'struct'; segments: string[]; fields: { name: string; pat: Pat }[]; rest: boolean })
  | (Span & { tag: 'or'; alts: Pat[] })
  | (Span & { tag: 'ref'; mut: boolean; inner: Pat });

export type Stmt =
  | (Span & { tag: 'let'; pat: Pat; ty: TypeSyn | null; init: Expr | null })
  | (Span & { tag: 'item'; item: Item })
  | (Span & { tag: 'expr'; expr: Expr; semi: boolean });

export interface BlockExpr extends Span {
  tag: 'block';
  stmts: Stmt[];
  tail: Expr | null;
}

export interface MatchArm {
  pat: Pat;
  guard: Expr | null;
  body: Expr;
  line: number;
  column: number;
}

export type Expr =
  | (Span & { tag: 'int'; value: number; suffix?: string })
  | (Span & { tag: 'float'; value: number; suffix?: string })
  | (Span & { tag: 'bool'; value: boolean })
  | (Span & { tag: 'char'; value: string })
  | (Span & { tag: 'str'; value: string })
  | (Span & { tag: 'path'; segments: { name: string; args?: TypeSyn[] }[] })
  | BlockExpr
  | (Span & { tag: 'tuple'; elems: Expr[] })
  | (Span & { tag: 'array'; elems: Expr[] })
  | (Span & { tag: 'repeat'; elem: Expr; count: Expr })
  | (Span & {
      tag: 'struct';
      path: { name: string; args?: TypeSyn[] }[];
      fields: { name: string; value: Expr }[];
      base: Expr | null;
    })
  | (Span & { tag: 'unary'; op: '-' | '!' | '*'; expr: Expr })
  | (Span & { tag: 'ref'; mut: boolean; expr: Expr })
  | (Span & { tag: 'binary'; op: string; left: Expr; right: Expr })
  | (Span & { tag: 'assign'; op: string; target: Expr; value: Expr })
  | (Span & { tag: 'cast'; expr: Expr; ty: TypeSyn })
  | (Span & { tag: 'range'; lo: Expr | null; hi: Expr | null; inclusive: boolean })
  | (Span & { tag: 'call'; callee: Expr; args: Expr[] })
  | (Span & { tag: 'method'; recv: Expr; name: string; turbo: TypeSyn[] | null; args: Expr[] })
  | (Span & { tag: 'field'; recv: Expr; name: string })
  | (Span & { tag: 'index'; recv: Expr; index: Expr })
  | (Span & { tag: 'try'; expr: Expr })
  | (Span & { tag: 'paren'; expr: Expr })
  | (Span & { tag: 'if'; cond: Expr; then: BlockExpr; otherwise: Expr | null })
  | (Span & { tag: 'if_let'; pat: Pat; expr: Expr; then: BlockExpr; otherwise: Expr | null })
  | (Span & { tag: 'while'; cond: Expr; body: BlockExpr; label?: string })
  | (Span & { tag: 'while_let'; pat: Pat; expr: Expr; body: BlockExpr; label?: string })
  | (Span & { tag: 'loop'; body: BlockExpr; label?: string })
  | (Span & { tag: 'for'; pat: Pat; iter: Expr; body: BlockExpr; label?: string })
  | (Span & { tag: 'match'; scrutinee: Expr; arms: MatchArm[] })
  | (Span & {
      tag: 'closure';
      move: boolean;
      params: { pat: Pat; ty: TypeSyn | null }[];
      ret: TypeSyn | null;
      body: Expr;
    })
  | (Span & { tag: 'return'; value: Expr | null })
  | (Span & { tag: 'break'; label?: string; value: Expr | null })
  | (Span & { tag: 'continue'; label?: string })
  | (Span & {
      tag: 'macro';
      name: string;
      args: Expr[];
      repeat?: { elem: Expr; count: Expr };
      matchPat?: { expr: Expr; pat: Pat; guard: Expr | null };
    });
