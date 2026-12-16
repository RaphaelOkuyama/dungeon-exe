/** Árvore sintática do C++ do jogo. O verificador anota tipo (t) e resolução (r) nos próprios nós. */
import type { Res, Ty } from './types';

export interface Pos {
  line: number;
  column: number;
  start: number;
  end: number;
}

export interface NamePart {
  name: string;
  args?: TArg[];
}
export type TArg = TypeSyn | Expr;
export type BaseSyn =
  { k: 'prim'; words: string[] } | { k: 'auto' } | { k: 'name'; path: NamePart[]; global?: boolean };
export interface TypeSyn extends Pos {
  tag: 'type';
  isConst: boolean;
  base: BaseSyn;
  ops: ({ k: 'ptr'; isConst: boolean } | { k: 'ref' })[];
  /** Tipo resolvido (cache do verificador). */
  t?: Ty;
}

export type Init =
  { k: 'expr'; x: Expr } | { k: 'paren'; args: Expr[] } | { k: 'brace'; items: Expr[]; eq: boolean };

export interface VarDecl extends Pos {
  tag: 'var';
  type: TypeSyn;
  name: string;
  dims: (Expr | null)[];
  init: Init | null;
  isStatic: boolean;
  constexpr: boolean;
  /** Vínculo estruturado: auto [a, b] = ... */
  binding?: string[];
  /** Preenchido pelo verificador. */
  v?: import('./types').Var;
}
export interface Param extends Pos {
  type: TypeSyn;
  name: string | null;
  dims: (Expr | null)[];
  def: Expr | null;
}
export interface MemInit extends Pos {
  name: NamePart[];
  args: Expr[];
  brace: boolean;
}
export interface TemplateParam extends Pos {
  k: 'type' | 'value';
  name: string;
  type?: TypeSyn;
  def?: TArg;
}
export interface FuncDecl extends Pos {
  tag: 'func';
  name: string;
  /** Definição fora da classe: Classe::metodo. */
  qual: NamePart[];
  ret: TypeSyn | null;
  params: Param[];
  body: Block | null;
  isConst: boolean;
  virtual: boolean;
  override: boolean;
  final: boolean;
  pure: boolean;
  isStatic: boolean;
  explicit: boolean;
  isDefault: boolean;
  isDelete: boolean;
  inits: MemInit[];
  template: TemplateParam[] | null;
  variadic: boolean;
}
export interface Member {
  access: 'public' | 'private' | 'protected';
  decl: VarDecl | FuncDecl | ClassDecl | EnumDecl | UsingDecl;
}
export interface BaseSpec extends Pos {
  access: 'public' | 'private' | 'protected';
  type: TypeSyn;
  virtual: boolean;
}
export interface ClassDecl extends Pos {
  tag: 'class';
  name: string;
  kind: 'class' | 'struct';
  bases: BaseSpec[];
  /** null = declaração antecipada. */
  members: Member[] | null;
  template: TemplateParam[] | null;
  final: boolean;
}
export interface EnumDecl extends Pos {
  tag: 'enum';
  name: string | null;
  scoped: boolean;
  members: { name: string; value: Expr | null; pos: Pos }[];
}
export interface UsingDecl extends Pos {
  tag: 'using';
  k: 'namespace' | 'name' | 'alias';
  path: NamePart[];
  alias?: string;
  type?: TypeSyn;
  template: TemplateParam[] | null;
}
export interface NamespaceDecl extends Pos {
  tag: 'namespace';
  name: string;
  items: TopLevel[];
}
export interface DeclGroup extends Pos {
  tag: 'decls';
  vars: VarDecl[];
}
export type TopLevel = DeclGroup | FuncDecl | ClassDecl | EnumDecl | UsingDecl | NamespaceDecl;

export interface Capture {
  name: string | null;
  byRef: boolean;
  /** [=] ou [&] */
  all?: boolean;
  self?: boolean;
}

export type Expr = Pos & { t?: Ty; r?: Res; lv?: boolean } & (
    | { tag: 'int'; raw: string }
    | { tag: 'float'; raw: string }
    | { tag: 'char'; value: number }
    | { tag: 'str'; bytes: number[] }
    | { tag: 'bool'; value: boolean }
    | { tag: 'nullptr' }
    | { tag: 'this' }
    | { tag: 'name'; path: NamePart[]; global?: boolean }
    | { tag: 'unary'; op: '-' | '+' | '!' | '~' | '*' | '&'; x: Expr }
    | { tag: 'incdec'; op: '++' | '--'; prefix: boolean; x: Expr }
    | { tag: 'binary'; op: string; l: Expr; r2: Expr }
    | { tag: 'logical'; op: '&&' | '||'; l: Expr; r2: Expr }
    | { tag: 'assign'; op: string; l: Expr; r2: Expr }
    | { tag: 'cond'; c: Expr; a: Expr; b: Expr }
    | { tag: 'comma'; l: Expr; r2: Expr }
    | { tag: 'call'; fn: Expr; args: Expr[] }
    | { tag: 'index'; x: Expr; i: Expr }
    | { tag: 'member'; x: Expr; name: string; arrow: boolean; targs?: TArg[] }
    | { tag: 'cast'; kind: 'c' | 'static' | 'dynamic'; type: TypeSyn; x: Expr }
    | { tag: 'construct'; type: TypeSyn; args: Expr[]; brace: boolean }
    | { tag: 'new'; type: TypeSyn; args: Expr[] | null; brace: boolean; count: Expr | null }
    | { tag: 'delete'; x: Expr; array: boolean }
    | { tag: 'sizeof'; type: TypeSyn | null; x: Expr | null }
    | { tag: 'lambda'; captures: Capture[]; params: Param[]; ret: TypeSyn | null; body: Block }
    | { tag: 'list'; items: Expr[] }
    | { tag: 'throw'; x: Expr | null }
    | { tag: 'paren'; x: Expr }
    /** Conversão inserida pelo verificador (sem custo). */
    | { tag: 'conv'; x: Expr; to: Ty; how: string; via?: unknown }
  );

export type Block = Pos & { tag: 'block'; body: Stmt[] };
export interface Catch extends Pos {
  type: TypeSyn | null;
  name: string | null;
  body: Block;
  v?: import('./types').Var;
}
export type Stmt =
  | Block
  | (Pos &
      (
        | { tag: 'decl'; vars: VarDecl[] }
        | { tag: 'expr'; x: Expr }
        | { tag: 'empty' }
        | { tag: 'if'; c: Expr; a: Stmt; b: Stmt | null; cdecl?: VarDecl }
        | { tag: 'while'; c: Expr; body: Stmt }
        | { tag: 'do'; c: Expr; body: Stmt }
        | { tag: 'for'; init: Stmt | null; c: Expr | null; step: Expr | null; body: Stmt }
        | { tag: 'range'; decl: VarDecl; x: Expr; body: Stmt }
        | { tag: 'switch'; x: Expr; body: Block; cases?: { value: number | null; index: number }[] }
        | { tag: 'case'; x: Expr; value?: number }
        | { tag: 'default' }
        | { tag: 'break' }
        | { tag: 'continue' }
        | { tag: 'return'; x: Expr | null }
        | { tag: 'try'; body: Block; catches: Catch[] }
        | { tag: 'local'; d: ClassDecl | EnumDecl | UsingDecl }
      ));

export interface Unit {
  items: TopLevel[];
  headers: Set<string>;
}
