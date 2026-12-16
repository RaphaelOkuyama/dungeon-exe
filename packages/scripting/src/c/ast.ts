/** Árvore sintática do C do jogo. O verificador anota tipos e referências nos próprios nós. */
import type { CType, Field } from './types';

export interface Pos {
  line: number;
  column: number;
  start: number;
  end: number;
}

/** Especificadores de declaração ainda não resolvidos. */
export interface Specs extends Pos {
  storage: 'typedef' | 'static' | null;
  isConst: boolean;
  /** Palavras de tipo básicas (int, unsigned, long...). */
  words: string[];
  record?: { union: boolean; tag: string | null; fields: FieldDecl[] | null; pos: Pos };
  enumSpec?: {
    tag: string | null;
    members: { name: string; value: Expr | null; pos: Pos }[] | null;
    pos: Pos;
  };
  typedefName?: string;
}
export interface FieldDecl {
  specs: Specs;
  decl: Declarator;
}
/** Declarador: nome (ou null) e derivação de fora para dentro aplicada ao tipo base. */
export interface Declarator extends Pos {
  name: string | null;
  /** Derivações na ordem de aplicação ao tipo base. */
  ops: DeclOp[];
}
export type DeclOp =
  | { k: 'ptr'; isConst: boolean }
  | { k: 'array'; len: Expr | null }
  | { k: 'func'; params: ParamDecl[]; variadic: boolean; proto: boolean; pos: Pos };
export interface ParamDecl {
  specs: Specs;
  decl: Declarator;
  pos: Pos;
}
export interface TypeName extends Pos {
  specs: Specs;
  decl: Declarator;
}

export type Init = Pos &
  ({ k: 'expr'; x: Expr } | { k: 'list'; items: { designators: Designator[]; init: Init }[] });
export type Designator = Pos & ({ k: 'field'; name: string } | { k: 'index'; x: Expr });

export interface VarDecl extends Pos {
  name: string;
  decl: Declarator;
  init: Init | null;
  /** Preenchido pelo verificador. */
  v?: Var;
}
/** Inicialização compilada: zera o objeto (se pedido) e grava cada parte. */
export type InitAction = { off: number; t: CType; x: Expr } | { off: number; bytes: number[]; len: number };
export interface Declaration extends Pos {
  tag: 'decl';
  specs: Specs;
  vars: VarDecl[];
}

/** Variável resolvida (local, parâmetro, global ou static local). */
export interface Var {
  name: string;
  type: CType;
  /** Global ou static: vive num bloco global. */
  global: boolean;
  /** Endereço tomado, array ou agregado: vive num bloco de memória. */
  memory: boolean;
  pos: Pos;
  id: number;
  /** Ações de inicialização (null = sem inicializador). */
  init: InitAction[] | null;
  /** Objeto const: o bloco vira somente leitura depois de inicializado. */
  readonly: boolean;
}
export interface Func {
  name: string;
  type: Extract<CType, { k: 'func' }>;
  params: Var[];
  body: Extract<Stmt, { tag: 'block' }> | null;
  pos: Pos;
  /** Primeiro uso (para recusar função declarada e não definida). */
  used?: Pos;
}

export type Expr = Pos & {
  /** Tipo anotado pelo verificador. */
  t?: CType;
  /** Valor de expressão constante inteira (dobrada pelo verificador). */
  cv?: bigint;
  /** Lvalue (designa um objeto). */
  lv?: boolean;
} & (
    | { tag: 'int'; raw: string; value?: bigint }
    | { tag: 'float'; raw: string; value?: number }
    | { tag: 'char'; value: number }
    | { tag: 'str'; bytes: number[] }
    | { tag: 'ident'; name: string; ref?: Ref }
    | { tag: 'unary'; op: '-' | '+' | '!' | '~' | '*' | '&'; x: Expr }
    | { tag: 'incdec'; op: '++' | '--'; prefix: boolean; x: Expr }
    | { tag: 'binary'; op: string; l: Expr; r: Expr; ptrOp?: 'add' | 'sub' | 'diff'; ct?: CType }
    | { tag: 'logical'; op: '&&' | '||'; l: Expr; r: Expr }
    | { tag: 'assign'; op: string; l: Expr; r: Expr; ct?: CType; ptrOp?: 'add' | 'sub' }
    | { tag: 'cond'; c: Expr; a: Expr; b: Expr }
    | { tag: 'comma'; l: Expr; r: Expr }
    | { tag: 'call'; fn: Expr; args: Expr[]; call?: CallInfo; source?: string }
    | { tag: 'index'; x: Expr; i: Expr }
    | { tag: 'member'; x: Expr; name: string; arrow: boolean; field?: Field }
    | { tag: 'cast'; type: TypeName; x: Expr }
    | { tag: 'sizeof'; type: TypeName | null; x: Expr | null; value?: bigint }
    | { tag: 'paren'; x: Expr }
    /** Conversão implícita inserida pelo verificador (sem custo). */
    | { tag: 'conv'; x: Expr }
    /** Decaimento de array/função em ponteiro (sem custo). */
    | { tag: 'decay'; x: Expr }
  );

export type Ref =
  | { k: 'var'; v: Var }
  | { k: 'func'; f: Func }
  | { k: 'const'; value: bigint }
  | { k: 'lib'; name: string }
  | { k: 'host'; name: string };

export type CallInfo =
  | { k: 'user'; f: Func }
  | { k: 'ptr' }
  | { k: 'lib'; name: string }
  | {
      k: 'host';
      name: string;
      /** Tipos C dos parâmetros Java da sobrecarga escolhida. */
      params: CType[];
      javaParams: string[];
      result: string;
      /** Resultado anulável devolvido por ponteiro de saída. */
      out: CType | null;
    };

export type Stmt = Pos &
  (
    | { tag: 'block'; body: Stmt[] }
    | { tag: 'decl'; d: Declaration }
    | { tag: 'expr'; x: Expr }
    | { tag: 'empty' }
    | { tag: 'if'; c: Expr; a: Stmt; b: Stmt | null }
    | { tag: 'while'; c: Expr; body: Stmt }
    | { tag: 'do'; c: Expr; body: Stmt }
    | { tag: 'for'; init: Stmt | null; c: Expr | null; step: Expr | null; body: Stmt }
    | { tag: 'switch'; x: Expr; body: Stmt; cases?: { value: bigint | null; index: number }[] }
    | { tag: 'case'; x: Expr; value?: bigint }
    | { tag: 'default' }
    | { tag: 'break' }
    | { tag: 'continue' }
    | { tag: 'return'; x: Expr | null }
  );

export interface FuncDef extends Pos {
  tag: 'func';
  specs: Specs;
  decl: Declarator;
  body: Extract<Stmt, { tag: 'block' }>;
}
export type TopLevel = Declaration | FuncDef;
export interface Unit {
  items: TopLevel[];
  headers: Set<string>;
}
