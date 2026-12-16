/** Posição de origem de um nó Go. */
export interface Pos {
  line: number;
  column: number;
  start: number;
  end: number;
}

export type TypeExpr = Pos &
  (
    | { k: 'name'; name: string; pkg?: string }
    | { k: 'ptr'; elem: TypeExpr }
    | { k: 'slice'; elem: TypeExpr }
    | { k: 'array'; len: Expr | null; elem: TypeExpr }
    | { k: 'map'; key: TypeExpr; value: TypeExpr }
    | { k: 'chan'; dir: 'both' | 'send' | 'recv'; elem: TypeExpr }
    | { k: 'func'; sig: Signature }
    | { k: 'struct'; fields: FieldDecl[] }
    | { k: 'interface'; methods: { name: string; sig: Signature; pos: Pos }[]; embeds: TypeExpr[] }
  );

export interface Param {
  name: string | null;
  type: TypeExpr;
  pos: Pos;
}
export interface Signature {
  params: Param[];
  results: Param[];
  variadic: boolean;
}
export interface FieldDecl {
  name: string;
  type: TypeExpr;
  embedded: boolean;
  pos: Pos;
}

export type Expr = Pos &
  (
    | { tag: 'ident'; name: string }
    | { tag: 'lit'; kind: 'int' | 'float' | 'char' | 'str'; raw: string; text?: string }
    | { tag: 'composite'; type: TypeExpr | null; elts: { key: Expr | null; value: Expr }[] }
    | { tag: 'funclit'; sig: Signature; body: Block }
    | { tag: 'paren'; x: Expr }
    | { tag: 'selector'; x: Expr; sel: string }
    | { tag: 'index'; x: Expr; index: Expr }
    | { tag: 'slice'; x: Expr; lo: Expr | null; hi: Expr | null; max: Expr | null }
    | { tag: 'assert'; x: Expr; type: TypeExpr | null }
    | { tag: 'call'; fn: Expr; args: Expr[]; spread: boolean }
    | { tag: 'unary'; op: string; x: Expr }
    | { tag: 'binary'; op: string; l: Expr; r: Expr }
    | { tag: 'type'; type: TypeExpr }
  );

export type Block = Pos & { tag: 'block'; body: Stmt[] };
export interface CaseClause {
  exprs: Expr[] | null;
  body: Stmt[];
  pos: Pos;
}
export interface TypeCase {
  types: (TypeExpr | null)[] | null;
  body: Stmt[];
  pos: Pos;
}
export interface CommClause {
  comm: Stmt | null;
  body: Stmt[];
  pos: Pos;
}
export interface ValueSpec {
  names: { name: string; pos: Pos }[];
  type: TypeExpr | null;
  values: Expr[];
  iota: number;
  pos: Pos;
}
export interface TypeSpec {
  name: string;
  type: TypeExpr;
  alias: boolean;
  pos: Pos;
}

export type Stmt = Pos &
  (
    | Block
    | { tag: 'expr'; x: Expr }
    | { tag: 'send'; ch: Expr; value: Expr }
    | { tag: 'incdec'; x: Expr; op: '++' | '--' }
    | { tag: 'assign'; lhs: Expr[]; op: string; rhs: Expr[] }
    | { tag: 'define'; lhs: Expr[]; rhs: Expr[] }
    | { tag: 'var'; specs: ValueSpec[] }
    | { tag: 'const'; specs: ValueSpec[] }
    | { tag: 'typedecl'; specs: TypeSpec[] }
    | { tag: 'go' | 'defer'; call: Expr }
    | { tag: 'return'; results: Expr[] }
    | { tag: 'branch'; op: 'break' | 'continue' | 'fallthrough' | 'goto'; label: string | null }
    | { tag: 'if'; init: Stmt | null; cond: Expr; then: Block; else: Stmt | null }
    | { tag: 'switch'; init: Stmt | null; value: Expr | null; cases: CaseClause[] }
    | { tag: 'typeswitch'; init: Stmt | null; bind: string | null; x: Expr; cases: TypeCase[] }
    | { tag: 'select'; cases: CommClause[] }
    | { tag: 'for'; init: Stmt | null; cond: Expr | null; post: Stmt | null; body: Block }
    | { tag: 'range'; key: Expr | null; value: Expr | null; define: boolean; x: Expr; body: Block }
    | { tag: 'labeled'; label: string; stmt: Stmt }
    | { tag: 'empty' }
  );

export interface FuncDecl {
  name: string;
  recv: Param | null;
  sig: Signature;
  body: Block;
  pos: Pos;
}

export interface SourceFile {
  pkg: string;
  imports: { path: string; alias: string | null; pos: Pos }[];
  funcs: FuncDecl[];
  types: TypeSpec[];
  vars: ValueSpec[];
  consts: ValueSpec[];
  /** Ordem original das declarações de pacote, para inicialização. */
  order: ({ tag: 'var'; spec: ValueSpec } | { tag: 'const'; spec: ValueSpec })[];
}
