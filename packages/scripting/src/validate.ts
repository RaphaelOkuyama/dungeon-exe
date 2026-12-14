import { KEYWORDS } from './parser';
import { NEW_BUILTINS, PURE_BUILTINS, suggest } from './interp';
import type { Diagnostic, Expr, Stmt, Target } from './types';
import type { ValidationContext } from './runtime';

export type Capabilities = ValidationContext;

export const FEATURE_NAMES: Record<string, string> = {
  while: 'A estrutura while',
  if: 'A estrutura if',
  else: 'As estruturas else e elif',
  for: 'A estrutura for',
  flow: 'Os comandos break e continue',
  def: 'A definição de funções (def)',
  params: 'Os parâmetros de funções',
  return: 'O comando return',
  variables: 'As variáveis',
  math: 'Os operadores matemáticos',
  compare: 'Os operadores de comparação',
  bool: 'Os operadores booleanos (and, or, not)',
  list: 'As listas',
  tuple: 'As tuplas',
  dict: 'Os dicionários',
  set: 'Os conjuntos',
  recursion: 'A recursão',
};

/** Método -> estrutura que o libera. */
const METHODS_TABLE: Record<string, string> = {
  append: 'list',
  pop: 'list',
  insert: 'list',
  extend: 'list',
  index: 'list',
  count: 'list',
  sort: 'list',
  reverse: 'list',
  clear: 'list',
  get: 'dict',
  keys: 'dict',
  values: 'dict',
  items: 'dict',
  add: 'set',
  remove: 'set',
  discard: 'set',
};
const METHODS = new Map(Object.entries(METHODS_TABLE));

type At = { line: number; column: number };

/** Valida o AST inteiro (inclusive ramos que nunca executam e corpos de funções). */
export function validate(
  program: Stmt[],
  caps: Capabilities,
  requirements?: { syntax: Set<string>; functions: Set<string> },
): Diagnostic[] {
  const out: Diagnostic[] = [];
  const seen = new Set<string>();
  const known = new Set<string>([...caps.knownFunctions, ...PURE_BUILTINS]);
  const unlockedFns = new Set(caps.unlockedFunctions);
  const syntax = new Set(caps.unlockedSyntax);
  const consts = new Set(caps.constants);

  const push = (kind: Diagnostic['kind'], message: string, p: At) => {
    if (out.length >= 20) return;
    const key = `${kind}|${message}`;
    if (kind === 'locked' && seen.has(key)) return;
    seen.add(key);
    out.push({ kind, message, line: p.line, column: p.column });
  };
  const feature = (f: string, p: At) => {
    requirements?.syntax.add(f);
    if (!syntax.has(f))
      push(
        'locked',
        `${FEATURE_NAMES[f]} ainda não está desbloqueado. Consulte a Árvore do Conhecimento.`,
        p,
      );
  };

  // Nomes definidos pelo jogador em qualquer lugar do programa (checagem estática barata).
  const defined = new Set<string>();
  const defs = new Map<string, number>();
  const addTarget = (t: Target) => {
    if (t.type === 'Name') defined.add(t.name);
    else if (t.type === 'Tuple') t.items.forEach(addTarget);
  };
  const collect = (stmts: Stmt[]) => {
    for (const s of stmts) {
      if (s.type === 'Assign') s.targets.forEach(addTarget);
      else if (s.type === 'AugAssign') addTarget(s.target);
      else if (s.type === 'For') {
        addTarget(s.target);
        collect(s.body);
      } else if (s.type === 'Def') {
        defined.add(s.name);
        s.params.forEach((p) => defined.add(p));
        defs.set(s.name, s.params.length);
        collect(s.body);
      } else if (s.type === 'If') {
        collect(s.body);
        collect(s.orelse);
      } else if (s.type === 'While') collect(s.body);
    }
  };
  collect(program);
  // builtins novos: só reservam o nome se o jogador não definiu um igual (scripts antigos com `max`, `sum`... continuam válidos)
  for (const n of NEW_BUILTINS)
    if (defined.has(n)) known.delete(n);
    else known.add(n);

  const reserved = (name: string, p: At) => {
    if (KEYWORDS.has(name) || known.has(name))
      push(
        'syntax',
        `O nome '${name}' é reservado pelo jogo/Python e não pode ser usado como variável ou função.`,
        p,
      );
  };
  const unknownName = (name: string, p: At, call: boolean) =>
    push(
      'unknown-name',
      `${call ? 'A função' : 'O nome'} '${name}' não existe no jogo.${suggest(name, [...known, ...defined], call ? '()' : '')}`,
      p,
    );

  function checkTarget(t: Target, loopVar = false) {
    if (t.type === 'Name') {
      reserved(t.name, t);
      if (!loopVar) feature('variables', t);
    } else if (t.type === 'Tuple') {
      feature('tuple', t);
      t.items.forEach((i) => checkTarget(i, loopVar));
    } else {
      feature('variables', t);
      expr(t.target);
      expr(t.index);
    }
  }

  function expr(e: Expr): void {
    switch (e.type) {
      case 'Const':
        return;
      case 'Name':
        if (known.has(e.name)) {
          if (!consts.has(e.name))
            push(
              'syntax',
              `'${e.name}' é uma função: para executá-la escreva ${e.name}() com parênteses.`,
              e,
            );
          else if (!unlockedFns.has(e.name))
            push('locked', `${e.name} ainda não foi adquirido. Consulte a Árvore do Conhecimento.`, e);
        } else if (!defined.has(e.name)) unknownName(e.name, e, false);
        return;
      case 'BinOp':
        feature('math', e);
        expr(e.left);
        expr(e.right);
        return;
      case 'Unary':
        feature(e.op === 'not' ? 'bool' : 'math', e);
        expr(e.operand);
        return;
      case 'BoolOp':
        feature('bool', e);
        expr(e.left);
        expr(e.right);
        return;
      case 'Compare':
        feature('compare', e);
        expr(e.left);
        e.rights.forEach(expr);
        return;
      case 'Call': {
        if (e.func.type === 'Name') {
          const n = e.func.name;
          if (known.has(n)) {
            if (!consts.has(n)) requirements?.functions.add(n);
            if (consts.has(n)) push('syntax', `'${n}' é um valor, não uma função: não use parênteses.`, e);
            else if (!unlockedFns.has(n))
              push(
                'locked',
                `A função ${n}() ainda não foi adquirida. Consulte a Árvore do Conhecimento.`,
                e,
              );
          } else if (defined.has(n)) {
            const arity = defs.get(n);
            if (arity !== undefined && arity !== e.args.length)
              push('runtime', `${n}() espera ${arity} argumento(s), mas recebeu ${e.args.length}.`, e);
          } else unknownName(n, e, true);
        } else expr(e.func);
        e.args.forEach(expr);
        return;
      }
      case 'Method': {
        const f = METHODS.get(e.name);
        if (!f)
          push(
            'unknown-name',
            `O método .${e.name}() não existe. Disponíveis: ${[...METHODS.keys()].join(', ')}.`,
            e,
          );
        else if (!(e.name === 'remove' && syntax.has('list'))) feature(f, e);
        expr(e.target);
        e.args.forEach(expr);
        return;
      }
      case 'Attr': {
        const ns =
          e.target.type === 'Name' && Object.hasOwn(caps.namespaces, e.target.name)
            ? caps.namespaces[e.target.name]
            : undefined;
        if (!ns || e.target.type !== 'Name') {
          push(
            'unsupported',
            'Acessar atributos com ponto só funciona com Resource (ex.: Resource.Gelatin) e com métodos (lista.append(x)).',
            e,
          );
          return;
        }
        expr(e.target);
        if (!ns.includes(e.name))
          push('unknown-name', `${e.target.name}.${e.name} não existe. Opções: ${ns.join(', ')}.`, e);
        return;
      }
      case 'Index':
        expr(e.target);
        expr(e.index);
        return;
      case 'List':
        feature('list', e);
        e.items.forEach(expr);
        return;
      case 'Tuple':
        feature('tuple', e);
        e.items.forEach(expr);
        return;
      case 'Set':
        feature('set', e);
        e.items.forEach(expr);
        return;
      case 'Dict':
        feature('dict', e);
        e.keys.forEach(expr);
        e.values.forEach(expr);
        return;
    }
  }

  function walk(stmts: Stmt[], ctx: { loop: boolean; fn: string | null }) {
    for (const s of stmts) {
      switch (s.type) {
        case 'Expr':
          expr(s.expr);
          break;
        case 'Assign':
          s.targets.forEach((t) => checkTarget(t));
          expr(s.value);
          break;
        case 'AugAssign':
          feature('math', s);
          checkTarget(s.target);
          expr(s.value);
          break;
        case 'If':
          feature('if', s);
          if (s.hasElse) feature('else', s);
          expr(s.test);
          walk(s.body, ctx);
          walk(s.orelse, ctx);
          break;
        case 'While':
          feature('while', s);
          expr(s.test);
          walk(s.body, { ...ctx, loop: true });
          break;
        case 'For':
          feature('for', s);
          checkTarget(s.target, true);
          expr(s.iter);
          walk(s.body, { ...ctx, loop: true });
          break;
        case 'Def':
          feature('def', s);
          if (s.params.length) feature('params', s);
          reserved(s.name, s);
          s.params.forEach((p) => reserved(p, s));
          if (new Set(s.params).size !== s.params.length)
            push('syntax', 'Há parâmetros com o mesmo nome.', s);
          if (ctx.fn)
            push(
              'unsupported',
              'Definir uma função dentro de outra função é válido em Python, mas ainda não está disponível nesta versão.',
              s,
            );
          walk(s.body, { loop: false, fn: s.name });
          break;
        case 'Return':
          feature('return', s);
          if (!ctx.fn) push('syntax', 'O comando return só pode ser usado dentro de uma função (def).', s);
          if (s.value) expr(s.value);
          break;
        case 'Break':
        case 'Continue':
          feature('flow', s);
          if (!ctx.loop)
            push(
              'syntax',
              `O comando ${s.type === 'Break' ? 'break' : 'continue'} só pode ser usado dentro de um while ou for.`,
              s,
            );
          break;
        case 'Pass':
          break;
      }
    }
  }
  walk(program, { loop: false, fn: null });
  return out;
}
