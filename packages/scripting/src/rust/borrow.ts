/** Verificador estático de ownership, borrowing, mutabilidade e lifetimes (pré-execução). */
import type { BlockExpr, Expr, FnItem, Pat, Stmt } from './ast';
import { syntaxError } from './lexer';
import { isCopyType, type Ty } from './types';

interface VarState {
  name: string;
  ty: Ty;
  mut: boolean;
  state: 'init' | 'uninit' | 'moved';
  movedAt?: { line: number; column: number };
  scopeDepth: number;
  isParam: boolean;
  /** Variáveis locais/parâmetros das quais esta variável (ref ou struct com lifetime) empresta. */
  borrowsFrom: { target: string; mut: boolean }[];
}

interface ActiveBorrow {
  holder: string; // nome da variável ou '<tmp>'
  target: string;
  mut: boolean;
  line: number;
  column: number;
}

export interface BorrowContext {
  exprTypes: WeakMap<Expr, Ty>;
  patTypes: WeakMap<Pat, Ty>;
  fnReturnTy: Ty;
  fnHasRefInput: boolean;
}

/** Coleta todos os identificadores referenciados em uma expressão (para cálculo de último uso NLL). */
function collectMentions(expr: Expr | null | undefined, out: Set<string>): void {
  if (!expr) return;
  switch (expr.tag) {
    case 'path':
      if (expr.segments.length === 1) out.add(expr.segments[0]!.name);
      return;
    case 'block':
      for (const s of expr.stmts) collectStmtMentions(s, out);
      collectMentions(expr.tail, out);
      return;
    case 'tuple':
    case 'array':
      for (const e of expr.elems) collectMentions(e, out);
      return;
    case 'repeat':
      collectMentions(expr.elem, out);
      collectMentions(expr.count, out);
      return;
    case 'struct':
      for (const f of expr.fields) collectMentions(f.value, out);
      collectMentions(expr.base, out);
      return;
    case 'unary':
    case 'ref':
    case 'try':
    case 'paren':
    case 'cast':
      collectMentions(expr.expr, out);
      return;
    case 'binary':
      collectMentions(expr.left, out);
      collectMentions(expr.right, out);
      return;
    case 'assign':
      collectMentions(expr.target, out);
      collectMentions(expr.value, out);
      return;
    case 'range':
      collectMentions(expr.lo, out);
      collectMentions(expr.hi, out);
      return;
    case 'call':
      collectMentions(expr.callee, out);
      for (const a of expr.args) collectMentions(a, out);
      return;
    case 'method':
      collectMentions(expr.recv, out);
      for (const a of expr.args) collectMentions(a, out);
      return;
    case 'field':
      collectMentions(expr.recv, out);
      return;
    case 'index':
      collectMentions(expr.recv, out);
      collectMentions(expr.index, out);
      return;
    case 'if':
      collectMentions(expr.cond, out);
      collectMentions(expr.then, out);
      collectMentions(expr.otherwise, out);
      return;
    case 'if_let':
      collectMentions(expr.expr, out);
      collectMentions(expr.then, out);
      collectMentions(expr.otherwise, out);
      return;
    case 'while':
      collectMentions(expr.cond, out);
      collectMentions(expr.body, out);
      return;
    case 'while_let':
      collectMentions(expr.expr, out);
      collectMentions(expr.body, out);
      return;
    case 'loop':
      collectMentions(expr.body, out);
      return;
    case 'for':
      collectMentions(expr.iter, out);
      collectMentions(expr.body, out);
      return;
    case 'match':
      collectMentions(expr.scrutinee, out);
      for (const a of expr.arms) {
        collectMentions(a.guard, out);
        collectMentions(a.body, out);
      }
      return;
    case 'closure':
      collectMentions(expr.body, out);
      return;
    case 'return':
    case 'break':
      collectMentions(expr.value, out);
      return;
    case 'macro':
      for (const a of expr.args) collectMentions(a, out);
      if (expr.repeat) {
        collectMentions(expr.repeat.elem, out);
        collectMentions(expr.repeat.count, out);
      }
      if (expr.matchPat) {
        collectMentions(expr.matchPat.expr, out);
        collectMentions(expr.matchPat.guard, out);
      }
      return;
    default:
      return;
  }
}

function collectStmtMentions(stmt: Stmt, out: Set<string>): void {
  if (stmt.tag === 'let') collectMentions(stmt.init, out);
  else if (stmt.tag === 'expr') collectMentions(stmt.expr, out);
}

/** Verifica se um tipo carrega referência (direta ou struct com lifetime). */
function carriesRef(t: Ty): boolean {
  if (t.k === 'ref') return true;
  if (t.k === 'struct') return t.def.lifetimes.length > 0;
  if (t.k === 'option') return carriesRef(t.inner);
  if (t.k === 'result') return carriesRef(t.ok) || carriesRef(t.err);
  if (t.k === 'tuple') return t.elems.some(carriesRef);
  return false;
}

class BorrowChecker {
  private scopes: Map<string, VarState>[] = [];
  private borrows: ActiveBorrow[] = [];
  private loopDepth = 0;
  private loopStartScope = 0;

  constructor(private readonly ctx: BorrowContext) {}

  private depth() {
    return this.scopes.length;
  }
  private pushScope() {
    this.scopes.push(new Map());
  }
  private popScope() {
    const top = this.scopes.pop();
    if (!top) return;
    for (const name of top.keys()) this.releaseHolder(name);
  }
  private declare(v: VarState) {
    this.scopes[this.scopes.length - 1]!.set(v.name, v);
  }
  private lookup(name: string): VarState | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const v = this.scopes[i]!.get(name);
      if (v) return v;
    }
    return undefined;
  }
  private releaseHolder(holder: string) {
    this.borrows = this.borrows.filter((b) => b.holder !== holder);
  }
  private activeOn(target: string): ActiveBorrow[] {
    return this.borrows.filter((b) => b.target === target);
  }
  private cloneState(): { scopes: Map<string, VarState>[]; borrows: ActiveBorrow[] } {
    return {
      scopes: this.scopes.map((m) => {
        const nm = new Map<string, VarState>();
        for (const [k, v] of m) nm.set(k, { ...v, borrowsFrom: [...v.borrowsFrom] });
        return nm;
      }),
      borrows: this.borrows.map((b) => ({ ...b })),
    };
  }
  private restoreState(s: { scopes: Map<string, VarState>[]; borrows: ActiveBorrow[] }) {
    this.scopes = s.scopes;
    this.borrows = s.borrows;
  }

  checkFn(fn: FnItem, paramTypes: Ty[]): void {
    if (!fn.body) return;
    this.pushScope();
    fn.params.forEach((p, idx) => {
      const ty = paramTypes[idx] ?? { k: 'unknown' };
      this.bindPat(p.pat, ty, true, []);
    });
    const tailBorrows = this.checkBlock(fn.body, true);
    if (carriesRef(this.ctx.fnReturnTy)) {
      this.validateReturnBorrows(tailBorrows, fn.body.tail ?? fn.body);
    }
    this.popScope();
  }

  private bindPat(pat: Pat, ty: Ty, isParam: boolean, borrowsFrom: { target: string; mut: boolean }[]): void {
    switch (pat.tag) {
      case 'wild':
      case 'lit':
      case 'range':
        return;
      case 'ident': {
        const pty = this.ctx.patTypes.get(pat) ?? ty;
        this.declare({
          name: pat.name,
          ty: pty,
          mut: pat.mut,
          state: 'init',
          scopeDepth: this.depth(),
          isParam,
          borrowsFrom: [...borrowsFrom],
        });
        for (const b of borrowsFrom) {
          this.borrows.push({
            holder: pat.name,
            target: b.target,
            mut: b.mut,
            line: pat.line,
            column: pat.column,
          });
        }
        return;
      }
      case 'ref':
        this.bindPat(pat.inner, ty.k === 'ref' ? ty.inner : ty, isParam, borrowsFrom);
        return;
      case 'tuple':
        pat.elems.forEach((el, i) =>
          this.bindPat(
            el,
            ty.k === 'tuple' ? (ty.elems[i] ?? { k: 'unknown' }) : { k: 'unknown' },
            isParam,
            borrowsFrom,
          ),
        );
        return;
      case 'path':
        if (pat.args) {
          pat.args.forEach((a) =>
            this.bindPat(a, this.ctx.patTypes.get(a) ?? { k: 'unknown' }, isParam, borrowsFrom),
          );
        }
        return;
      case 'struct':
        for (const f of pat.fields)
          this.bindPat(f.pat, this.ctx.patTypes.get(f.pat) ?? { k: 'unknown' }, isParam, borrowsFrom);
        return;
      case 'or':
        if (pat.alts[0]) this.bindPat(pat.alts[0], ty, isParam, borrowsFrom);
        return;
    }
  }

  private checkBlock(block: BlockExpr, isFnTail = false): { target: string; mut: boolean }[] {
    this.pushScope();
    // Pré-computa último índice de uso (NLL) para cada variável declarada neste bloco
    const lastUse = new Map<string, number>();
    const n = block.stmts.length;
    for (let i = 0; i < n; i++) {
      const m = new Set<string>();
      collectStmtMentions(block.stmts[i]!, m);
      for (const name of m) lastUse.set(name, i);
    }
    if (block.tail) {
      const m = new Set<string>();
      collectMentions(block.tail, m);
      for (const name of m) lastUse.set(name, n);
    }

    const blockLocals = new Set<string>();
    for (let i = 0; i < n; i++) {
      const s = block.stmts[i]!;
      if (s.tag === 'let') {
        const initBorrows = s.init ? this.checkExpr(s.init, 'move') : [];
        const pty = this.ctx.patTypes.get(s.pat) ??
          (s.init ? this.ctx.exprTypes.get(s.init) : undefined) ?? { k: 'unknown' };
        if (!s.init && s.pat.tag === 'ident') {
          this.declare({
            name: s.pat.name,
            ty: pty,
            mut: s.pat.mut,
            state: 'uninit',
            scopeDepth: this.depth(),
            isParam: false,
            borrowsFrom: [],
          });
          blockLocals.add(s.pat.name);
        } else {
          this.bindPat(s.pat, pty, false, initBorrows);
          if (s.pat.tag === 'ident') blockLocals.add(s.pat.name);
        }
      } else if (s.tag === 'expr') {
        this.checkExpr(s.expr, 'move');
      }
      // Libera empréstimos de variáveis locais cujo último uso já passou (NLL)
      for (const local of blockLocals) {
        const lu = lastUse.get(local);
        if (lu === undefined || lu <= i) this.releaseHolder(local);
      }
    }

    let tailBorrows: { target: string; mut: boolean }[] = [];
    if (block.tail) {
      tailBorrows = this.checkExpr(block.tail, 'move');
      if (isFnTail && carriesRef(this.ctx.fnReturnTy)) {
        this.validateReturnBorrows(tailBorrows, block.tail);
      }
    }
    this.popScope();
    return tailBorrows;
  }

  private validateReturnBorrows(borrows: { target: string; mut: boolean }[], expr: Expr): void {
    // Literais de string têm lifetime 'static
    if (expr.tag === 'str') return;
    if (borrows.length === 0 && !this.ctx.fnHasRefInput && expr.tag !== 'path') {
      // Se retorna &x sem input de referência
      if (expr.tag === 'ref') {
        syntaxError(
          'Referência pendente (dangling): não é possível retornar referência para valor temporário ou local.',
          expr.line,
          expr.column,
        );
      }
    }
    for (const b of borrows) {
      const v = this.lookup(b.target);
      if (!v) continue;
      if (!v.isParam || !carriesRef(v.ty)) {
        syntaxError(
          `Referência pendente (dangling): não é possível retornar referência para '${v.name}', que morre ao fim da função.`,
          expr.line,
          expr.column,
        );
      }
    }
  }

  private rootIdent(expr: Expr): string | null {
    if (expr.tag === 'path' && expr.segments.length === 1) return expr.segments[0]!.name;
    if (expr.tag === 'field' || expr.tag === 'index') return this.rootIdent(expr.recv);
    if (expr.tag === 'paren') return this.rootIdent(expr.expr);
    if (expr.tag === 'unary' && expr.op === '*') return this.rootIdent(expr.expr);
    return null;
  }

  private checkBorrowTarget(
    targetExpr: Expr,
    mut: boolean,
    line: number,
    column: number,
    tmpBorrows?: ActiveBorrow[],
  ): { target: string; mut: boolean }[] {
    const root = this.rootIdent(targetExpr);
    if (!root) {
      // empréstimo de temporário
      this.checkExpr(targetExpr, 'move');
      return [];
    }
    const v = this.lookup(root);
    if (!v) return [];
    if (v.state === 'uninit')
      syntaxError(`Variável '${v.name}' emprestada antes de ser inicializada.`, line, column);
    if (v.state === 'moved')
      syntaxError(
        `Uso após movimento (use-after-move): '${v.name}' já foi movida na linha ${v.movedAt?.line ?? line}.`,
        line,
        column,
      );

    // Se a própria variável é &mut T e estamos fazendo &mut *r ou &mut r.campo, mutabilidade vem do tipo ref
    const isMutRefVar = v.ty.k === 'ref' && v.ty.mut;
    if (mut && !v.mut && !isMutRefVar) {
      syntaxError(
        `Não é possível emprestar '${v.name}' como mutável porque não foi declarada com 'let mut'.`,
        line,
        column,
      );
    }

    const existing = [...this.activeOn(v.name), ...(tmpBorrows ?? []).filter((b) => b.target === v.name)];
    if (mut) {
      if (existing.some((b) => b.mut)) {
        syntaxError(
          `Não é possível emprestar '${v.name}' como mutável mais de uma vez ao mesmo tempo.`,
          line,
          column,
        );
      }
      if (existing.length > 0) {
        syntaxError(
          `Não é possível emprestar '${v.name}' como mutável porque já está emprestada como imutável.`,
          line,
          column,
        );
      }
    } else {
      if (existing.some((b) => b.mut)) {
        syntaxError(
          `Não é possível emprestar '${v.name}' como imutável porque já está emprestada como mutável.`,
          line,
          column,
        );
      }
    }

    if (tmpBorrows) tmpBorrows.push({ holder: '<tmp>', target: v.name, mut, line, column });
    // Se estamos emprestando de uma referência, propaga a origem real
    if (v.ty.k === 'ref' && v.borrowsFrom.length > 0)
      return v.borrowsFrom.map((b) => ({ target: b.target, mut }));
    return [{ target: v.name, mut }];
  }

  private checkExpr(
    expr: Expr,
    mode: 'move' | 'read',
    tmpBorrows?: ActiveBorrow[],
  ): { target: string; mut: boolean }[] {
    switch (expr.tag) {
      case 'int':
      case 'float':
      case 'bool':
      case 'char':
      case 'str':
        return [];
      case 'paren':
        return this.checkExpr(expr.expr, mode, tmpBorrows);
      case 'block':
        return this.checkBlock(expr, false);
      case 'path': {
        if (expr.segments.length !== 1) return [];
        const name = expr.segments[0]!.name;
        const v = this.lookup(name);
        if (!v) return [];
        if (v.state === 'uninit')
          syntaxError(`Variável '${name}' usada antes de ser inicializada.`, expr.line, expr.column);
        if (v.state === 'moved')
          syntaxError(
            `Uso após movimento (use-after-move): '${name}' já foi movida na linha ${v.movedAt?.line ?? expr.line}.`,
            expr.line,
            expr.column,
          );
        const ty = this.ctx.exprTypes.get(expr) ?? v.ty;
        if (mode === 'move' && !isCopyType(ty)) {
          if (this.activeOn(name).length > 0) {
            syntaxError(
              `Não é possível mover '${name}' enquanto houver empréstimo ativo.`,
              expr.line,
              expr.column,
            );
          }
          if (this.loopDepth > 0 && v.scopeDepth <= this.loopStartScope) {
            syntaxError(
              `Valor movido dentro do laço: '${name}' não implementa Copy e seria inválido na próxima iteração.`,
              expr.line,
              expr.column,
            );
          }
          v.state = 'moved';
          v.movedAt = { line: expr.line, column: expr.column };
        }
        return v.borrowsFrom;
      }
      case 'ref':
        return this.checkBorrowTarget(expr.expr, expr.mut, expr.line, expr.column, tmpBorrows);
      case 'unary':
        if (expr.op === '*') {
          // Derreferenciar lê a referência sem mover o alvo (exceto se não-Copy movido para fora)
          this.checkExpr(expr.expr, 'read', tmpBorrows);
          const ty = this.ctx.exprTypes.get(expr);
          if (mode === 'move' && ty && !isCopyType(ty)) {
            const innerTy = this.ctx.exprTypes.get(expr.expr);
            if (innerTy && innerTy.k === 'ref') {
              syntaxError(
                'Não é possível mover valor para fora de uma referência compartilhada ou mutável.',
                expr.line,
                expr.column,
              );
            }
          }
          return [];
        }
        return this.checkExpr(expr.expr, 'read', tmpBorrows);
      case 'binary':
        this.checkExpr(expr.left, 'read', tmpBorrows);
        this.checkExpr(expr.right, 'read', tmpBorrows);
        return [];
      case 'cast':
        this.checkExpr(expr.expr, 'read', tmpBorrows);
        return [];
      case 'range':
        if (expr.lo) this.checkExpr(expr.lo, 'read', tmpBorrows);
        if (expr.hi) this.checkExpr(expr.hi, 'read', tmpBorrows);
        return [];
      case 'assign': {
        const rhsBorrows = this.checkExpr(expr.value, 'move');
        const root = this.rootIdent(expr.target);
        if (root) {
          const v = this.lookup(root);
          if (v) {
            const isDirect = expr.target.tag === 'path' && expr.target.segments.length === 1;
            const isDerefMut = !isDirect && v.ty.k === 'ref' && v.ty.mut;
            if (!isDerefMut && !v.mut && !(isDirect && v.state === 'uninit' && expr.op === '=')) {
              syntaxError(
                `Não é possível atribuir à variável imutável '${v.name}'. Declare com 'let mut'.`,
                expr.line,
                expr.column,
              );
            }
            // Verifica se alguém está emprestando esta variável
            if (this.activeOn(v.name).length > 0 && !isDerefMut) {
              syntaxError(
                `Não é possível modificar '${v.name}' enquanto estiver emprestada.`,
                expr.line,
                expr.column,
              );
            }
            if (expr.op !== '=' && v.state !== 'init') {
              syntaxError(
                `Variável '${v.name}' não está inicializada para '${expr.op}'.`,
                expr.line,
                expr.column,
              );
            }
            if (isDirect && expr.op === '=') {
              // Verifica outlives: referência atribuída a variável de escopo externo
              for (const b of rhsBorrows) {
                const tv = this.lookup(b.target);
                if (tv && tv.scopeDepth > v.scopeDepth) {
                  syntaxError(
                    `Tempo de vida insuficiente: '${tv.name}' não vive o suficiente para ser referenciada por '${v.name}'.`,
                    expr.line,
                    expr.column,
                  );
                }
              }
              this.releaseHolder(v.name);
              v.state = 'init';
              v.borrowsFrom = [...rhsBorrows];
              for (const b of rhsBorrows) {
                this.borrows.push({
                  holder: v.name,
                  target: b.target,
                  mut: b.mut,
                  line: expr.line,
                  column: expr.column,
                });
              }
            }
          }
        }
        return [];
      }
      case 'tuple': {
        const out: { target: string; mut: boolean }[] = [];
        for (const e of expr.elems) out.push(...this.checkExpr(e, 'move', tmpBorrows));
        return out;
      }
      case 'array': {
        for (const e of expr.elems) this.checkExpr(e, 'move', tmpBorrows);
        return [];
      }
      case 'repeat':
        this.checkExpr(expr.elem, 'read', tmpBorrows);
        this.checkExpr(expr.count, 'read', tmpBorrows);
        return [];
      case 'struct': {
        const out: { target: string; mut: boolean }[] = [];
        for (const f of expr.fields) out.push(...this.checkExpr(f.value, 'move', tmpBorrows));
        if (expr.base) this.checkExpr(expr.base, 'move', tmpBorrows);
        return out;
      }
      case 'field': {
        const ty = this.ctx.exprTypes.get(expr);
        this.checkExpr(expr.recv, ty && isCopyType(ty) ? 'read' : mode, tmpBorrows);
        return [];
      }
      case 'index':
        this.checkExpr(expr.recv, 'read', tmpBorrows);
        this.checkExpr(expr.index, 'read', tmpBorrows);
        return [];
      case 'try':
        return this.checkExpr(expr.expr, mode, tmpBorrows);
      case 'call': {
        const callTmp: ActiveBorrow[] = [];
        const argBorrows: { target: string; mut: boolean }[] = [];
        // drop(x) move explicitamente
        this.checkExpr(expr.callee, 'read', callTmp);
        for (const a of expr.args) argBorrows.push(...this.checkExpr(a, 'move', callTmp));
        const retTy = this.ctx.exprTypes.get(expr);
        return retTy && carriesRef(retTy) ? argBorrows : [];
      }
      case 'method': {
        const callTmp: ActiveBorrow[] = [];
        const recvMut = MUT_METHODS.has(expr.name);
        const recvMove = MOVE_METHODS.has(expr.name);
        let recvBorrows: { target: string; mut: boolean }[];
        if (recvMove) {
          recvBorrows = this.checkExpr(expr.recv, 'move', callTmp);
        } else {
          recvBorrows = this.checkBorrowTarget(expr.recv, recvMut, expr.line, expr.column, callTmp);
        }
        for (const a of expr.args) this.checkExpr(a, 'move', callTmp);
        const retTy = this.ctx.exprTypes.get(expr);
        return retTy && carriesRef(retTy) ? recvBorrows : [];
      }
      case 'if': {
        this.checkExpr(expr.cond, 'read');
        const snap = this.cloneState();
        const b1 = this.checkBlock(expr.then);
        const afterThen = this.cloneState();
        this.restoreState(snap);
        let b2: { target: string; mut: boolean }[] = [];
        if (expr.otherwise) {
          b2 =
            expr.otherwise.tag === 'block'
              ? this.checkBlock(expr.otherwise)
              : this.checkExpr(expr.otherwise, 'move');
        }
        this.mergeMoved(afterThen.scopes);
        return [...b1, ...b2];
      }
      case 'if_let': {
        this.checkExpr(expr.expr, 'read');
        const snap = this.cloneState();
        this.pushScope();
        this.bindPat(expr.pat, this.ctx.exprTypes.get(expr.expr) ?? { k: 'unknown' }, false, []);
        const b1 = this.checkBlock(expr.then);
        this.popScope();
        const afterThen = this.cloneState();
        this.restoreState(snap);
        let b2: { target: string; mut: boolean }[] = [];
        if (expr.otherwise) {
          b2 =
            expr.otherwise.tag === 'block'
              ? this.checkBlock(expr.otherwise)
              : this.checkExpr(expr.otherwise, 'move');
        }
        this.mergeMoved(afterThen.scopes);
        return [...b1, ...b2];
      }
      case 'while': {
        this.checkExpr(expr.cond, 'read');
        const prevDepth = this.loopDepth;
        const prevScope = this.loopStartScope;
        if (this.loopDepth === 0) this.loopStartScope = this.depth();
        this.loopDepth++;
        this.checkBlock(expr.body);
        this.loopDepth = prevDepth;
        this.loopStartScope = prevScope;
        return [];
      }
      case 'while_let': {
        this.checkExpr(expr.expr, 'read');
        const prevDepth = this.loopDepth;
        const prevScope = this.loopStartScope;
        if (this.loopDepth === 0) this.loopStartScope = this.depth();
        this.loopDepth++;
        this.pushScope();
        this.bindPat(expr.pat, this.ctx.exprTypes.get(expr.expr) ?? { k: 'unknown' }, false, []);
        this.checkBlock(expr.body);
        this.popScope();
        this.loopDepth = prevDepth;
        this.loopStartScope = prevScope;
        return [];
      }
      case 'loop': {
        const prevDepth = this.loopDepth;
        const prevScope = this.loopStartScope;
        if (this.loopDepth === 0) this.loopStartScope = this.depth();
        this.loopDepth++;
        this.checkBlock(expr.body);
        this.loopDepth = prevDepth;
        this.loopStartScope = prevScope;
        return [];
      }
      case 'for': {
        const iterTy = this.ctx.exprTypes.get(expr.iter);
        const isRefIter =
          iterTy?.k === 'ref' ||
          expr.iter.tag === 'ref' ||
          (expr.iter.tag === 'method' && (expr.iter.name === 'iter' || expr.iter.name === 'iter_mut'));
        this.checkExpr(expr.iter, isRefIter ? 'read' : 'move');
        const prevDepth = this.loopDepth;
        const prevScope = this.loopStartScope;
        if (this.loopDepth === 0) this.loopStartScope = this.depth();
        this.loopDepth++;
        this.pushScope();
        this.bindPat(expr.pat, this.ctx.patTypes.get(expr.pat) ?? { k: 'unknown' }, false, []);
        this.checkBlock(expr.body);
        this.popScope();
        this.loopDepth = prevDepth;
        this.loopStartScope = prevScope;
        return [];
      }
      case 'match': {
        this.checkExpr(expr.scrutinee, 'read');
        const snap = this.cloneState();
        const branchScopes: Map<string, VarState>[][] = [];
        const out: { target: string; mut: boolean }[] = [];
        for (const arm of expr.arms) {
          this.restoreState(snap);
          this.pushScope();
          this.bindPat(arm.pat, this.ctx.exprTypes.get(expr.scrutinee) ?? { k: 'unknown' }, false, []);
          if (arm.guard) this.checkExpr(arm.guard, 'read');
          out.push(...this.checkExpr(arm.body, 'move'));
          this.popScope();
          branchScopes.push(this.cloneState().scopes);
        }
        this.restoreState(snap);
        for (const bs of branchScopes) this.mergeMoved(bs);
        return out;
      }
      case 'closure': {
        this.pushScope();
        for (const p of expr.params)
          this.bindPat(p.pat, this.ctx.patTypes.get(p.pat) ?? { k: 'unknown' }, true, []);
        this.checkExpr(expr.body, 'move');
        this.popScope();
        return [];
      }
      case 'return': {
        if (expr.value) {
          const b = this.checkExpr(expr.value, 'move');
          if (carriesRef(this.ctx.fnReturnTy)) this.validateReturnBorrows(b, expr.value);
        }
        return [];
      }
      case 'break':
        if (expr.value) this.checkExpr(expr.value, 'move');
        return [];
      case 'continue':
        return [];
      case 'macro': {
        if (
          expr.name === 'println' ||
          expr.name === 'print' ||
          expr.name === 'format' ||
          expr.name === 'assert' ||
          expr.name === 'assert_eq' ||
          expr.name === 'assert_ne' ||
          expr.name === 'panic'
        ) {
          for (const a of expr.args) this.checkExpr(a, 'read');
          return [];
        }
        if (expr.repeat) {
          this.checkExpr(expr.repeat.elem, 'read');
          this.checkExpr(expr.repeat.count, 'read');
          return [];
        }
        if (expr.matchPat) {
          this.checkExpr(expr.matchPat.expr, 'read');
          if (expr.matchPat.guard) this.checkExpr(expr.matchPat.guard, 'read');
          return [];
        }
        for (const a of expr.args) this.checkExpr(a, 'move');
        return [];
      }
    }
  }

  private mergeMoved(otherScopes: Map<string, VarState>[]) {
    for (let i = 0; i < Math.min(this.scopes.length, otherScopes.length); i++) {
      for (const [k, ov] of otherScopes[i]!) {
        const cur = this.scopes[i]!.get(k);
        if (cur && ov.state === 'moved') {
          cur.state = 'moved';
          cur.movedAt = ov.movedAt;
        }
      }
    }
  }
}

const MUT_METHODS = new Set([
  'push',
  'pop',
  'insert',
  'remove',
  'clear',
  'sort',
  'sort_by',
  'reverse',
  'extend',
  'push_str',
  'truncate',
  'swap',
  'retain',
  'dedup',
  'iter_mut',
  'get_mut',
  'entry',
]);
const MOVE_METHODS = new Set(['into_iter']);

export function verifyBorrows(fn: FnItem, paramTypes: Ty[], ctx: BorrowContext): void {
  new BorrowChecker(ctx).checkFn(fn, paramTypes);
}
