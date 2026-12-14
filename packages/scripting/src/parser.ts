import { tokenize, type Token } from './tokenizer';
import { fail, type BinOp, type CmpOp, type Expr, type Stmt, type Target } from './types';

const MAX_STMT_DEPTH = 20;
const MAX_EXPR_DEPTH = 40;

/** Palavras reservadas de Python: não podem ser nomes de variáveis ou funções. */
export const KEYWORDS = new Set(
  'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(
    ' ',
  ),
);

/** Válidas em Python, mas fora do subconjunto implementado. */
const UNSUPPORTED_TABLE: Record<string, string> = {
  class: 'A definição de classes',
  import: 'O comando import',
  from: 'O comando from',
  try: 'A estrutura try',
  except: 'A estrutura except',
  finally: 'A estrutura finally',
  with: 'A estrutura with',
  lambda: 'A expressão lambda',
  global: 'O comando global',
  nonlocal: 'O comando nonlocal',
  assert: 'O comando assert',
  del: 'O comando del',
  yield: 'O comando yield',
  async: 'A palavra async',
  await: 'A palavra await',
  raise: 'O comando raise',
  is: 'O operador is',
  as: 'A palavra as',
  if: 'A expressão condicional (x if c else y)',
};
const UNSUPPORTED = new Map(Object.entries(UNSUPPORTED_TABLE));
const AUG_TABLE: Record<string, BinOp> = {
  '+=': '+',
  '-=': '-',
  '*=': '*',
  '/=': '/',
  '//=': '//',
  '%=': '%',
  '**=': '**',
};
const AUG = new Map(Object.entries(AUG_TABLE));

const unsupported = (what: string, t: Token) =>
  fail(
    'unsupported',
    `${what} é válido em Python, mas ainda não está disponível nesta versão do Dungeon.exe.`,
    t,
  );

export function parse(source: string): Stmt[] {
  const tokens = tokenize(source);
  let i = 0;
  let exprDepth = 0;
  const peek = () => tokens[i]!;
  const next = () => tokens[i++]!;
  const isOp = (v: string) => peek().type === 'OP' && peek().value === v;
  const isKw = (v: string) => peek().type === 'NAME' && peek().value === v;
  const pos = (t: Token) => ({ line: t.line, column: t.column });

  function parseBlockStatements(depth: number): Stmt[] {
    const out: Stmt[] = [];
    while (peek().type !== 'EOF' && peek().type !== 'DEDENT') out.push(parseStatement(depth));
    return out;
  }

  function parseStatement(depth: number): Stmt {
    const t = peek();
    if (t.type === 'INDENT')
      throw fail('syntax', 'Indentação inesperada: esta linha não pertence a nenhum bloco.', t);
    if (t.type === 'NAME') {
      if (t.value === 'while') return parseWhile(depth);
      if (t.value === 'if') return parseIf(depth);
      if (t.value === 'for') return parseFor(depth);
      if (t.value === 'def') return parseDef(depth);
      if (t.value === 'elif' || t.value === 'else')
        throw fail(
          'syntax',
          `Este '${t.value}' não tem um 'if' correspondente logo acima, na mesma indentação.`,
          t,
        );
    }
    return parseSimple();
  }

  /** `kw` expressão? ':' bloco */
  function parseHeaderAndBlock(kw: Token, depth: number): Stmt[] {
    if (depth >= MAX_STMT_DEPTH) throw fail('syntax', 'Blocos aninhados demais.', kw);
    return finishBlock(kw, depth);
  }

  function finishBlock(kw: Token, depth: number): Stmt[] {
    if (!isOp(':'))
      throw fail(
        'syntax',
        `Na linha ${kw.line}, falta o caractere ':' ao final da declaração ${kw.value}.`,
        kw,
      );
    next();
    if (peek().type !== 'NEWLINE') return [parseSimple()]; // while True: attack()
    next();
    if (peek().type !== 'INDENT')
      throw fail(
        'syntax',
        `As instruções que pertencem ao bloco ${kw.value} precisam estar indentadas.`,
        peek().type === 'EOF' ? kw : peek(),
      );
    next();
    const body = parseBlockStatements(depth + 1);
    if (peek().type === 'DEDENT') next();
    return body;
  }

  function parseWhile(depth: number): Stmt {
    const kw = next();
    const test = parseExpr();
    return { type: 'While', test, body: parseHeaderAndBlock(kw, depth), ...pos(kw) };
  }

  function parseIf(depth: number): Stmt {
    const kw = next(); // 'if' ou 'elif'
    const test = parseExpr();
    const body = parseHeaderAndBlock(kw, depth);
    let orelse: Stmt[] = [];
    let hasElse = false;
    if (isKw('elif')) {
      orelse = [parseIf(depth)];
      hasElse = true;
      (orelse[0] as Extract<Stmt, { type: 'If' }>).isElif = true;
    } else if (isKw('else')) {
      const e = next();
      orelse = parseHeaderAndBlock(e, depth);
      hasElse = true;
    }
    return { type: 'If', test, body, orelse, hasElse, ...pos(kw) };
  }

  function parseFor(depth: number): Stmt {
    const kw = next();
    const target = parseForTarget();
    if (!isKw('in'))
      throw fail('syntax', `Na linha ${kw.line}, falta a palavra 'in' no for (ex.: for i in range(5):).`, kw);
    next();
    const iter = parseExprList();
    return { type: 'For', target, iter, body: parseHeaderAndBlock(kw, depth), ...pos(kw) };
  }

  function parseForTarget(): Target {
    const t = peek();
    if (isOp('(')) {
      next();
      const items = [parseForTarget()];
      while (isOp(',')) {
        next();
        if (isOp(')')) break;
        items.push(parseForTarget());
      }
      if (!isOp(')')) throw fail('syntax', "Falta fechar o parêntese ')'.", peek());
      next();
      return { type: 'Tuple', items, ...pos(t) };
    }
    if (t.type !== 'NAME' || KEYWORDS.has(t.value))
      throw fail('syntax', 'O for precisa de um nome de variável: for i in ...', t);
    next();
    const first: Target = { type: 'Name', name: t.value, ...pos(t) };
    if (!isOp(',')) return first;
    const items: Target[] = [first];
    while (isOp(',')) {
      next();
      if (isKw('in')) break;
      items.push(parseForTarget());
    }
    return { type: 'Tuple', items, ...pos(t) };
  }

  function parseDef(depth: number): Stmt {
    const kw = next();
    const name = next();
    if (name.type !== 'NAME') throw fail('syntax', 'Depois de def escreva o nome da função.', name);
    if (!isOp('('))
      throw fail(
        'syntax',
        `Depois do nome da função '${name.value}' faltam os parênteses: def ${name.value}():`,
        peek(),
      );
    next();
    const params: string[] = [];
    while (!isOp(')')) {
      const p = next();
      if (p.type === 'OP' && (p.value === '*' || p.value === '**'))
        throw unsupported('Parâmetros com * ou **', p);
      if (p.type !== 'NAME') throw fail('syntax', 'Esperava o nome de um parâmetro.', p);
      if (isOp('=')) throw unsupported('Valores padrão de parâmetros', peek());
      if (isOp(':')) throw unsupported('Anotações de tipo', peek());
      params.push(p.value);
      if (isOp(',')) next();
      else if (!isOp(')'))
        throw fail('syntax', "Parâmetros são separados por vírgula e a lista termina com ')'.", peek());
    }
    next();
    if (isOp('->')) throw unsupported('Anotações de tipo', peek());
    return { type: 'Def', name: name.value, params, body: parseHeaderAndBlock(kw, depth), ...pos(kw) };
  }

  function endOfLine() {
    const t = peek();
    if (t.type === 'NEWLINE') {
      next();
      return;
    }
    if (t.type === 'OP' && t.value === ';') throw unsupported('Várias instruções na mesma linha com ;', t);
    if (t.type === 'NAME' && UNSUPPORTED.has(t.value)) throw unsupported(UNSUPPORTED.get(t.value)!, t);
    if (t.type === 'STRING' || t.type === 'INT' || t.type === 'FLOAT' || t.type === 'NAME')
      throw fail(
        'syntax',
        'Esperava o fim da linha, mas encontrei outra instrução. Cada instrução fica em uma linha.',
        t,
      );
    throw fail('syntax', `Não esperava '${t.value || t.type}' aqui.`, t);
  }

  function toTarget(e: Expr, at: Token): Target {
    if (e.type === 'Name') return { type: 'Name', name: e.name, line: e.line, column: e.column };
    if (e.type === 'Index')
      return { type: 'Index', target: e.target, index: e.index, line: e.line, column: e.column };
    if (e.type === 'Tuple' || e.type === 'List')
      return { type: 'Tuple', items: e.items.map((x) => toTarget(x, at)), line: e.line, column: e.column };
    throw fail(
      'syntax',
      'Só é possível atribuir a uma variável, a um item de lista/dicionário ou a um grupo de variáveis.',
      e,
    );
  }

  function parseSimple(): Stmt {
    const first = peek();
    const p = pos(first);
    if (first.type === 'NAME') {
      if (first.value === 'break' || first.value === 'continue' || first.value === 'pass') {
        next();
        endOfLine();
        return {
          type: first.value === 'break' ? 'Break' : first.value === 'continue' ? 'Continue' : 'Pass',
          ...p,
        };
      }
      if (first.value === 'return') {
        next();
        const value = peek().type === 'NEWLINE' ? null : parseExprList();
        endOfLine();
        return { type: 'Return', value, ...p };
      }
      if (UNSUPPORTED.has(first.value) && first.value !== 'if')
        throw unsupported(UNSUPPORTED.get(first.value)!, first);
    }
    const e = parseExprList();
    const t = peek();
    if (t.type === 'OP' && t.value === '=') {
      const targets: Target[] = [toTarget(e, t)];
      let value: Expr = e;
      while (isOp('=')) {
        next();
        value = parseExprList();
        if (isOp('=')) targets.push(toTarget(value, peek()));
      }
      endOfLine();
      return { type: 'Assign', targets, value, ...p };
    }
    if (t.type === 'OP' && AUG.has(t.value)) {
      next();
      const value = parseExprList();
      endOfLine();
      return { type: 'AugAssign', target: toTarget(e, t), op: AUG.get(t.value)!, value, ...p };
    }
    endOfLine();
    return { type: 'Expr', expr: e, ...p };
  }

  /** a, b, c sem parênteses vira tupla. */
  function parseExprList(): Expr {
    const t = peek();
    const first = parseExpr();
    if (!isOp(',')) return first;
    const items: Expr[] = [first];
    while (isOp(',')) {
      next();
      if (peek().type === 'NEWLINE' || isOp('=') || isOp(':')) break;
      items.push(parseExpr());
    }
    return { type: 'Tuple', items, ...pos(t) };
  }

  function parseExpr(): Expr {
    if (++exprDepth > MAX_EXPR_DEPTH) throw fail('syntax', 'Expressão aninhada demais.', peek());
    try {
      return parseOr();
    } finally {
      exprDepth--;
    }
  }

  function parseOr(): Expr {
    let left = parseAnd();
    while (isKw('or')) {
      const t = next();
      left = { type: 'BoolOp', op: 'or', left, right: parseAnd(), ...pos(t) };
    }
    return left;
  }
  function parseAnd(): Expr {
    let left = parseNot();
    while (isKw('and')) {
      const t = next();
      left = { type: 'BoolOp', op: 'and', left, right: parseNot(), ...pos(t) };
    }
    return left;
  }
  function parseNot(): Expr {
    if (isKw('not')) {
      const t = next();
      if (++exprDepth > MAX_EXPR_DEPTH) throw fail('syntax', 'Expressão aninhada demais.', t);
      try {
        return { type: 'Unary', op: 'not', operand: parseNot(), ...pos(t) };
      } finally {
        exprDepth--;
      }
    }
    return parseCompare();
  }

  function cmpOp(): CmpOp | null {
    const t = peek();
    if (t.type === 'OP' && ['==', '!=', '<', '>', '<=', '>='].includes(t.value)) return t.value as CmpOp;
    if (t.type === 'NAME' && t.value === 'in') return 'in';
    if (t.type === 'NAME' && t.value === 'not' && tokens[i + 1]?.value === 'in') return 'not in';
    if (t.type === 'NAME' && t.value === 'is') throw unsupported('O operador is', t);
    return null;
  }
  function parseCompare(): Expr {
    const left = parseArith();
    const ops: CmpOp[] = [];
    const rights: Expr[] = [];
    let op: CmpOp | null;
    const start = peek();
    while ((op = cmpOp())) {
      next();
      if (op === 'not in') next();
      ops.push(op);
      rights.push(parseArith());
    }
    return ops.length ? { type: 'Compare', left, ops, rights, ...pos(start) } : left;
  }
  function parseArith(): Expr {
    let left = parseTerm();
    while (isOp('+') || isOp('-')) {
      const t = next();
      left = { type: 'BinOp', op: t.value as BinOp, left, right: parseTerm(), ...pos(t) };
    }
    return left;
  }
  function parseTerm(): Expr {
    let left = parseFactor();
    while (isOp('*') || isOp('/') || isOp('//') || isOp('%')) {
      const t = next();
      left = { type: 'BinOp', op: t.value as BinOp, left, right: parseFactor(), ...pos(t) };
    }
    return left;
  }
  function parseFactor(): Expr {
    if (isOp('-') || isOp('+')) {
      const t = next();
      if (++exprDepth > MAX_EXPR_DEPTH) throw fail('syntax', 'Expressão aninhada demais.', t);
      try {
        const operand = parseFactor();
        if (t.value === '-' && operand.type === 'Const' && typeof operand.value === 'number')
          return { ...operand, value: -operand.value }; // literal negativo: sem custo de operador
        return { type: 'Unary', op: t.value as '-' | '+', operand, ...pos(t) };
      } finally {
        exprDepth--;
      }
    }
    return parsePower();
  }
  function parsePower(): Expr {
    const base = parsePostfix();
    if (isOp('**')) {
      const t = next();
      return { type: 'BinOp', op: '**', left: base, right: parseFactor(), ...pos(t) };
    }
    return base;
  }

  function parseArgs(): Expr[] {
    const args: Expr[] = [];
    while (!isOp(')')) {
      if (peek().type === 'NEWLINE' || peek().type === 'EOF')
        throw fail('syntax', "Falta fechar o parêntese ')'.", peek());
      if (isOp('*') || isOp('**')) throw unsupported('Desempacotar argumentos com * ou **', peek());
      args.push(parseExpr());
      if (peek().type === 'NAME' && tokens[i + 1]?.value === '=')
        throw unsupported('Argumentos nomeados', peek());
      if (isOp('=')) throw unsupported('Argumentos nomeados', peek());
      if (isOp(',')) next();
      else if (!isOp(')'))
        throw fail('syntax', "Argumentos são separados por vírgula e a chamada termina com ')'.", peek());
    }
    next();
    return args;
  }

  function parsePostfix(): Expr {
    let e = parseAtom();
    for (;;) {
      const t = peek();
      if (t.type !== 'OP') return e;
      if (t.value === '(') {
        next();
        e = { type: 'Call', func: e, args: parseArgs(), line: e.line, column: e.column };
      } else if (t.value === '[') {
        next();
        const index = parseExpr();
        if (isOp(':')) throw unsupported('Fatiamento (slices)', peek());
        if (!isOp(']')) throw fail('syntax', "Falta fechar o colchete ']'.", peek());
        next();
        e = { type: 'Index', target: e, index, line: e.line, column: e.column };
      } else if (t.value === '.') {
        next();
        const name = next();
        if (name.type !== 'NAME') throw fail('syntax', 'Depois do ponto escreva um nome.', name);
        if (isOp('(')) {
          next();
          e = {
            type: 'Method',
            target: e,
            name: name.value,
            args: parseArgs(),
            line: name.line,
            column: name.column,
          };
        } else e = { type: 'Attr', target: e, name: name.value, line: name.line, column: name.column };
      } else return e;
    }
  }

  function parseAtom(): Expr {
    const t = next();
    const p = pos(t);
    switch (t.type) {
      case 'INT':
        return { type: 'Const', value: Number(t.value), ...p };
      case 'FLOAT':
        return { type: 'Const', value: Number(t.value), isFloat: true, ...p };
      case 'STRING':
        return { type: 'Const', value: t.value, ...p };
      case 'NAME': {
        if (t.value === 'True') return { type: 'Const', value: true, ...p };
        if (t.value === 'False') return { type: 'Const', value: false, ...p };
        if (t.value === 'None') return { type: 'Const', value: null, ...p };
        if (UNSUPPORTED.has(t.value)) throw unsupported(UNSUPPORTED.get(t.value)!, t);
        if (KEYWORDS.has(t.value)) throw fail('syntax', `'${t.value}' não pode ser usado aqui.`, t);
        if (peek().type === 'STRING' && /^[fFrRbBuU]$/.test(t.value))
          throw unsupported('Strings com prefixo (f"", r"", b"")', t);
        return { type: 'Name', name: t.value, ...p };
      }
      case 'OP':
        if (t.value === '(') return parseParen(t);
        if (t.value === '[') {
          const items: Expr[] = [];
          while (!isOp(']')) {
            if (peek().type === 'NEWLINE' || peek().type === 'EOF')
              throw fail('syntax', "Falta fechar o colchete ']'.", peek());
            items.push(parseExpr());
            if (isKw('for')) throw unsupported('Compreensão de listas', peek());
            if (isOp(',')) next();
            else if (!isOp(']')) throw fail('syntax', 'Itens de lista são separados por vírgula.', peek());
          }
          next();
          return { type: 'List', items, ...p };
        }
        if (t.value === '{') return parseBrace(t);
        throw unsupported(`O símbolo '${t.value}'`, t);
      case 'NEWLINE':
      case 'EOF':
        throw fail('syntax', 'Esperava uma expressão aqui, mas a linha terminou.', t);
      default:
        throw fail('syntax', `Não esperava '${t.value || t.type}' aqui.`, t);
    }
  }

  function parseParen(open: Token): Expr {
    if (isOp(')')) {
      next();
      return { type: 'Tuple', items: [], ...pos(open) };
    }
    const first = parseExpr();
    if (isKw('for')) throw unsupported('Expressões geradoras', peek());
    if (isOp(',')) {
      const items: Expr[] = [first];
      while (isOp(',')) {
        next();
        if (isOp(')')) break;
        items.push(parseExpr());
      }
      if (!isOp(')')) throw fail('syntax', "Falta fechar o parêntese ')'.", peek());
      next();
      return { type: 'Tuple', items, ...pos(open) };
    }
    if (!isOp(')')) throw fail('syntax', "Falta fechar o parêntese ')'.", peek());
    next();
    return first;
  }

  function parseBrace(open: Token): Expr {
    const p = pos(open);
    if (isOp('}')) {
      next();
      return { type: 'Dict', keys: [], values: [], ...p };
    }
    const first = parseExpr();
    if (isOp(':')) {
      const keys = [first];
      const values: Expr[] = [];
      next();
      values.push(parseExpr());
      while (isOp(',')) {
        next();
        if (isOp('}')) break;
        keys.push(parseExpr());
        if (!isOp(':')) throw fail('syntax', "Dicionários usam 'chave: valor'. Falta o ':'.", peek());
        next();
        values.push(parseExpr());
      }
      if (!isOp('}')) throw fail('syntax', "Falta fechar a chave '}'.", peek());
      next();
      return { type: 'Dict', keys, values, ...p };
    }
    const items: Expr[] = [first];
    while (isOp(',')) {
      next();
      if (isOp('}')) break;
      items.push(parseExpr());
    }
    if (!isOp('}')) throw fail('syntax', "Falta fechar a chave '}'.", peek());
    next();
    return { type: 'Set', items, ...p };
  }

  const program = parseBlockStatements(0);
  if (peek().type === 'DEDENT') throw fail('syntax', 'Indentação inconsistente.', peek());
  return program;
}
