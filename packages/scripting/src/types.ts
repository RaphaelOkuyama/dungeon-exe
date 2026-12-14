import type { Diagnostic, DiagnosticKind } from './diagnostic';
export type { Diagnostic, DiagnosticKind } from './diagnostic';

interface Pos {
  line: number;
  column: number;
}

export type BinOp = '+' | '-' | '*' | '/' | '//' | '%' | '**';
export type CmpOp = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' | 'not in';

export type Expr = Pos &
  (
    | { type: 'Const'; value: null | boolean | number | string; isFloat?: boolean }
    | { type: 'Name'; name: string }
    | { type: 'BinOp'; op: BinOp; left: Expr; right: Expr }
    | { type: 'Unary'; op: '-' | '+' | 'not'; operand: Expr }
    | { type: 'BoolOp'; op: 'and' | 'or'; left: Expr; right: Expr }
    | { type: 'Compare'; left: Expr; ops: CmpOp[]; rights: Expr[] }
    | { type: 'Call'; func: Expr; args: Expr[] }
    | { type: 'Method'; target: Expr; name: string; args: Expr[] }
    | { type: 'Attr'; target: Expr; name: string }
    | { type: 'Index'; target: Expr; index: Expr }
    | { type: 'List'; items: Expr[] }
    | { type: 'Tuple'; items: Expr[] }
    | { type: 'Dict'; keys: Expr[]; values: Expr[] }
    | { type: 'Set'; items: Expr[] }
  );

/** Alvo de atribuição: nome, índice ou tupla de alvos (desempacotamento). */
export type Target = Pos &
  (
    | { type: 'Name'; name: string }
    | { type: 'Index'; target: Expr; index: Expr }
    | { type: 'Tuple'; items: Target[] }
  );

export type Stmt = Pos &
  (
    | { type: 'Expr'; expr: Expr }
    | { type: 'Assign'; targets: Target[]; value: Expr }
    | { type: 'AugAssign'; target: Target; op: BinOp; value: Expr }
    | { type: 'If'; test: Expr; body: Stmt[]; orelse: Stmt[]; hasElse: boolean; isElif?: boolean }
    | { type: 'While'; test: Expr; body: Stmt[] }
    | { type: 'For'; target: Target; iter: Expr; body: Stmt[] }
    | { type: 'Def'; name: string; params: string[]; body: Stmt[] }
    | { type: 'Return'; value: Expr | null }
    | { type: 'Break' }
    | { type: 'Continue' }
    | { type: 'Pass' }
  );

/** Erro com posição; usado tanto por parser quanto por runtime. */
export class ScriptError extends Error {
  constructor(public diagnostic: Diagnostic) {
    super(diagnostic.message);
  }
}

export const fail = (kind: DiagnosticKind, message: string, p: Pos) =>
  new ScriptError({ kind, message, line: p.line, column: p.column });
