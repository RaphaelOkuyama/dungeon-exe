import {
  LIMITS,
  PyDict,
  PyFloat,
  PyFunc,
  PyList,
  PyRange,
  PySet,
  PyTuple,
  ValueError,
  asNum,
  compare,
  contains,
  eq,
  iterate,
  keyOf,
  length,
  repr,
  str,
  truthy,
  typeName,
  type Value,
} from './values';
import { fail, type BinOp, type Expr, type Stmt, type Target } from './types';

import {
  HostError,
  type ActionReply,
  type ExecutionMeter,
  type FrameView,
  type HostCosts,
  type PendingAction,
  type Probe,
  type RuntimeExecution,
  type RuntimeHost,
  type RuntimeStep,
} from './runtime';

export type Costs = HostCosts;
export type HostWait = PendingAction<Value>;
export type HostReply = ActionReply<Value>;
export type Host = RuntimeHost<Value>;
export type Step = RuntimeStep<Value>;

export interface Runner extends RuntimeExecution<Value> {
  /** Posições (x, y) distintas guardadas em coleções de variáveis. */
  storedPositions(): Set<string>;
  stats: { userCalls: number };
  /** Variáveis de um frame (0 = global), valores vivos: só para inspeção, nunca mutar. */
  frameVars(i: number): ReadonlyMap<string, Value> | undefined;
  /** Busca de nome somente leitura no frame `i` (topo por padrão), como o runner faria. */
  peek(name: string, i?: number): Value | undefined;
}

export const PURE_BUILTINS = ['len', 'range', 'set', 'print'] as const;
/** Funções puras novas (07): só valem se o jogador não definiu um nome igual (compatibilidade de scripts antigos). */
export const NEW_BUILTINS = ['min', 'max', 'sorted', 'abs', 'sum', 'list', 'tuple', 'str'] as const;
const PURE_SET: ReadonlySet<string> = new Set(PURE_BUILTINS);
const NEW_SET: ReadonlySet<string> = new Set(NEW_BUILTINS);

type Sig = undefined | 'break' | 'continue' | { ret: Value };
type Gen<T> = Generator<Step, T, void>;
interface Frame {
  fn: PyFunc | null;
  vars: Map<string, Value>;
  line: number;
}
type At = { line: number; column: number };

const rt = (msg: string, p: At) => fail('runtime', msg, p);

function checkInt(n: number, p: At): number {
  if (!Number.isSafeInteger(n))
    throw rt(`O resultado passou do limite de números inteiros (±${LIMITS.maxInt}).`, p);
  return n;
}
function checkFloat(n: number, p: At): PyFloat {
  if (!Number.isFinite(n)) throw rt('O resultado não é um número válido (grande demais ou indefinido).', p);
  return new PyFloat(n);
}

export function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i]![j] = Math.min(
        d[i - 1]![j]! + 1,
        d[i]![j - 1]! + 1,
        d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
  return d[a.length]![b.length]!;
}
export function suggest(name: string, options: Iterable<string>, suffix = ''): string {
  let best: string | null = null;
  let bd = 3;
  for (const o of options) {
    const d = lev(name, o);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best ? ` Você quis dizer ${best}${suffix}?` : '';
}

const wrap = <T>(f: () => T, p: At): T => {
  try {
    return f();
  } catch (e) {
    throw e instanceof ValueError ? rt(e.message, p) : e;
  }
};

// ---------- operadores ----------
const limitStr = (s: string, p: At) => {
  if (s.length > LIMITS.string)
    throw rt(`O texto ficou grande demais (máximo de ${LIMITS.string} caracteres).`, p);
  return s;
};
const limitList = (l: PyList, p: At) => {
  if (l.items.length > LIMITS.collection)
    throw rt(`A lista ficou grande demais (máximo de ${LIMITS.collection} itens).`, p);
  return l;
};

export function binop(op: BinOp, l: Value, r: Value, p: At): Value {
  const bothNum = asNum(l) !== null && asNum(r) !== null;
  if (op === '+') {
    if (typeof l === 'string' && typeof r === 'string') return limitStr(l + r, p);
    if (l instanceof PyList && r instanceof PyList) return limitList(new PyList([...l.items, ...r.items]), p);
    if (l instanceof PyTuple && r instanceof PyTuple) return new PyTuple([...l.items, ...r.items]);
  }
  if (op === '*' && !bothNum) {
    const rn = typeof r === 'number' ? r : null;
    const [seq, n] = rn !== null ? ([l, rn] as const) : ([r, typeof l === 'number' ? l : null] as const);
    if (n !== null) {
      const k = Math.max(0, n);
      if (typeof seq === 'string') {
        if (seq.length * k > LIMITS.string) throw rt('O texto ficaria grande demais.', p);
        return seq.repeat(k);
      }
      if (seq instanceof PyList || seq instanceof PyTuple) {
        if (seq.items.length * k > LIMITS.collection) throw rt('A coleção ficaria grande demais.', p);
        const items = Array.from({ length: k }, () => seq.items).flat();
        return seq instanceof PyList ? new PyList(items) : new PyTuple(items);
      }
    }
  }
  if (!bothNum) throw rt(`Não é possível usar '${op}' entre ${typeName(l)} e ${typeName(r)}.`, p);
  const a = asNum(l)!;
  const b = asNum(r)!;
  const isF = l instanceof PyFloat || r instanceof PyFloat;
  switch (op) {
    case '+':
      return isF ? checkFloat(a + b, p) : checkInt(a + b, p);
    case '-':
      return isF ? checkFloat(a - b, p) : checkInt(a - b, p);
    case '*':
      return isF ? checkFloat(a * b, p) : checkInt(a * b, p);
    case '/':
      if (b === 0) throw rt('Divisão por zero.', p);
      return checkFloat(a / b, p);
    case '//':
    case '%': {
      if (b === 0) throw rt(op === '//' ? 'Divisão inteira por zero.' : 'Módulo por zero.', p);
      let m = a % b;
      if (m !== 0 && m < 0 !== b < 0) m += b;
      if (op === '%') return isF ? checkFloat(m, p) : m;
      return isF ? checkFloat(Math.floor(a / b), p) : checkInt((a - m) / b, p);
    }
    case '**': {
      if (!isF && b >= 0) {
        if (Math.abs(a) > 1 && b > LIMITS.maxExponent) throw rt('Potência grande demais.', p);
        const big = BigInt(a) ** BigInt(b);
        if (big > BigInt(LIMITS.maxInt) || big < -BigInt(LIMITS.maxInt))
          throw rt(`O resultado passou do limite de números inteiros (±${LIMITS.maxInt}).`, p);
        return Number(big);
      }
      if (a === 0 && b < 0) throw rt('Zero não pode ser elevado a um expoente negativo.', p);
      return checkFloat(Math.pow(a, b), p);
    }
  }
}

export function cmp(op: string, l: Value, r: Value, p: At): boolean {
  return wrap(() => {
    switch (op) {
      case '==':
        return eq(l, r);
      case '!=':
        return !eq(l, r);
      case '<':
        return compare(l, r) < 0;
      case '>':
        return compare(l, r) > 0;
      case '<=':
        return compare(l, r) <= 0;
      case '>=':
        return compare(l, r) >= 0;
      case 'in':
        return contains(r, l);
      default:
        return !contains(r, l);
    }
  }, p);
}

export const keyAt = (v: Value, p: At) => wrap(() => keyOf(v), p);

export function index(target: Value, idx: Value, p: At): Value {
  if (target instanceof PyDict) {
    const e = target.map.get(keyAt(idx, p));
    if (!e) throw rt(`A chave ${repr(idx)} não existe no dicionário.`, p);
    return e[1];
  }
  const seq =
    target instanceof PyList || target instanceof PyTuple
      ? target.items
      : typeof target === 'string'
        ? [...target]
        : null;
  if (seq === null) throw rt(`${typeName(target)} não aceita índice [ ].`, p);
  if (typeof idx !== 'number') throw rt(`O índice precisa ser um número inteiro, não ${typeName(idx)}.`, p);
  const i = idx < 0 ? seq.length + idx : idx;
  if (i < 0 || i >= seq.length) throw rt(`Índice ${idx} fora da sequência (tamanho ${seq.length}).`, p);
  return seq[i]!;
}

export function createRunner(program: Stmt[], host: Host, meter?: ExecutionMeter): Runner {
  const globals = new Map<string, Value>();
  const frames: Frame[] = [{ fn: null, vars: globals, line: 0 }];
  const stats = { userCalls: 0 };
  let pending = 0;
  let gameplay = 0;
  let probe: Probe | null = null;
  let errStack: FrameView[] | null = null;
  const costs = host.costs;
  const top = () => frames[frames.length - 1]!;
  const take = () => {
    const t = Math.max(1, pending);
    if (meter) {
      meter.instructions++;
      meter.computeTicks += t - gameplay;
      meter.gameplayTicks += gameplay;
      gameplay = 0;
    }
    pending = 0;
    return t;
  };

  // ---------- variáveis ----------
  function lookup(name: string, p: At): Value {
    const f = top();
    if (f.vars.has(name)) return f.vars.get(name)!;
    if (f.fn && globals.has(name)) return globals.get(name)!;
    const c = host.constant(name);
    if (c !== undefined) return c;
    throw rt(
      `A variável '${name}' não existe. Atribua um valor a ela antes de usar.${suggest(name, [...f.vars.keys(), ...globals.keys()])}`,
      p,
    );
  }
  function setVar(name: string, value: Value, p: At) {
    const vars = top().vars;
    if (!vars.has(name) && vars.size >= LIMITS.variables)
      throw rt(`Variáveis demais (máximo de ${LIMITS.variables}).`, p);
    vars.set(name, value);
  }

  function method(target: Value, name: string, args: Value[], p: At): Value {
    const need = (min: number, max = min) => {
      if (args.length < min || args.length > max)
        throw rt(
          `${name}() espera ${min === max ? min : `${min} a ${max}`} argumento(s), recebeu ${args.length}.`,
          p,
        );
    };
    pending += costs.collectionOp;
    if (target instanceof PyList) {
      if (name === 'append') {
        need(1);
        if (target.items.length >= LIMITS.collection)
          throw rt(`A lista ficou grande demais (máximo de ${LIMITS.collection} itens).`, p);
        target.items.push(args[0]!);
        return null;
      }
      if (name === 'pop') {
        need(0, 1);
        if (!target.items.length) throw rt('pop() em uma lista vazia.', p);
        const i = args.length ? args[0]! : -1;
        if (typeof i !== 'number') throw rt(`O índice do pop() precisa ser inteiro, não ${typeName(i)}.`, p);
        const j = i < 0 ? target.items.length + i : i;
        if (j < 0 || j >= target.items.length) throw rt(`Índice ${i} inválido para pop().`, p);
        return target.items.splice(j, 1)[0]!;
      }
      if (name === 'insert') {
        need(2);
        const i = args[0]!;
        if (typeof i !== 'number')
          throw rt(`O índice do insert() precisa ser inteiro, não ${typeName(i)}.`, p);
        if (target.items.length >= LIMITS.collection)
          throw rt(`A lista ficou grande demais (máximo de ${LIMITS.collection} itens).`, p);
        const j = Math.max(0, Math.min(target.items.length, i < 0 ? target.items.length + i : i));
        target.items.splice(j, 0, args[1]!);
        return null;
      }
      if (name === 'extend') {
        need(1);
        const add = wrap(() => [...iterate(args[0]!)], p);
        if (target.items.length + add.length > LIMITS.collection)
          throw rt(`A lista ficaria grande demais (máximo de ${LIMITS.collection} itens).`, p);
        pending += add.length;
        target.items.push(...add);
        return null;
      }
      if (name === 'remove') {
        need(1);
        const i = target.items.findIndex((x) => eq(x, args[0]!));
        if (i < 0) throw rt(`${repr(args[0]!)} não está na lista.`, p);
        pending += target.items.length;
        target.items.splice(i, 1);
        return null;
      }
      if (name === 'index') {
        need(1);
        const i = target.items.findIndex((x) => eq(x, args[0]!));
        if (i < 0) throw rt(`${repr(args[0]!)} não está na lista.`, p);
        pending += i;
        return i;
      }
      if (name === 'count') {
        need(1);
        pending += target.items.length;
        return target.items.filter((x) => eq(x, args[0]!)).length;
      }
      if (name === 'sort') {
        need(0);
        pending += target.items.length * Math.max(1, Math.ceil(Math.log2(target.items.length + 1)));
        const sorted = wrap(
          () =>
            target.items.map((v, i) => [v, i] as const).sort((a, b) => compare(a[0], b[0]) || a[1] - b[1]),
          p,
        );
        target.items = sorted.map(([v]) => v);
        return null;
      }
      if (name === 'reverse') {
        need(0);
        target.items.reverse();
        return null;
      }
      if (name === 'clear') {
        need(0);
        target.items = [];
        return null;
      }
    } else if (target instanceof PyDict) {
      if (name === 'pop') {
        need(1, 2);
        const k = keyAt(args[0]!, p);
        const e = target.map.get(k);
        if (!e) {
          if (args.length > 1) return args[1]!;
          throw rt(`A chave ${repr(args[0]!)} não existe no dicionário.`, p);
        }
        target.map.delete(k);
        return e[1];
      }
      if (name === 'clear') {
        need(0);
        target.map.clear();
        return null;
      }
      if (name === 'get') {
        need(1, 2);
        return target.map.get(keyAt(args[0]!, p))?.[1] ?? args[1] ?? null;
      }
      if (name === 'keys') {
        need(0);
        return new PyList([...target.map.values()].map(([k]) => k));
      }
      if (name === 'values') {
        need(0);
        return new PyList([...target.map.values()].map(([, v]) => v));
      }
      if (name === 'items') {
        need(0);
        return new PyList([...target.map.values()].map(([k, v]) => new PyTuple([k, v])));
      }
    } else if (target instanceof PySet) {
      if (name === 'clear') {
        need(0);
        target.map.clear();
        return null;
      }
      if (name === 'add') {
        need(1);
        const k = keyAt(args[0]!, p);
        if (!target.map.has(k) && target.map.size >= LIMITS.collection)
          throw rt(`O conjunto ficou grande demais (máximo de ${LIMITS.collection} itens).`, p);
        target.map.set(k, args[0]!);
        return null;
      }
      if (name === 'remove') {
        need(1);
        if (!target.map.delete(keyAt(args[0]!, p)))
          throw rt(`${repr(args[0]!)} não está no conjunto (use discard() para não dar erro).`, p);
        return null;
      }
      if (name === 'discard') {
        need(1);
        target.map.delete(keyAt(args[0]!, p));
        return null;
      }
    }
    throw rt(`O tipo ${typeName(target)} não tem o método ${name}().`, p);
  }

  // ---------- expressões ----------
  function* evalList(items: Expr[]): Gen<Value[]> {
    const out: Value[] = [];
    for (const it of items) out.push(yield* evalExpr(it));
    return out;
  }

  function* evalExpr(e: Expr): Gen<Value> {
    switch (e.type) {
      case 'Const':
        return e.isFloat ? new PyFloat(e.value as number) : e.value;
      case 'Name':
        return lookup(e.name, e);
      case 'BinOp': {
        const l = yield* evalExpr(e.left);
        const r = yield* evalExpr(e.right);
        pending += costs.op;
        return binop(e.op, l, r, e);
      }
      case 'Unary': {
        const v = yield* evalExpr(e.operand);
        pending += costs.op;
        if (e.op === 'not') return !truthy(v);
        const n = asNum(v);
        if (n === null) throw rt(`O operador '${e.op}' não funciona com ${typeName(v)}.`, e);
        const r = e.op === '-' ? -n : n;
        return v instanceof PyFloat ? new PyFloat(r) : r;
      }
      case 'BoolOp': {
        const l = yield* evalExpr(e.left);
        pending += costs.op;
        if (e.op === 'and' ? !truthy(l) : truthy(l)) return l;
        return yield* evalExpr(e.right);
      }
      case 'Compare': {
        let l = yield* evalExpr(e.left);
        for (let i = 0; i < e.ops.length; i++) {
          const r = yield* evalExpr(e.rights[i]!);
          pending += costs.op;
          if (!cmp(e.ops[i]!, l, r, e)) return false;
          l = r;
        }
        return true;
      }
      case 'List':
        pending += costs.collectionOp;
        return limitList(new PyList(yield* evalList(e.items)), e);
      case 'Tuple':
        pending += costs.collectionOp;
        return new PyTuple(yield* evalList(e.items));
      case 'Set': {
        pending += costs.collectionOp;
        const s = new PySet();
        for (const v of yield* evalList(e.items)) s.map.set(keyAt(v, e), v);
        return s;
      }
      case 'Dict': {
        pending += costs.collectionOp;
        const d = new PyDict();
        for (let i = 0; i < e.keys.length; i++) {
          const k = yield* evalExpr(e.keys[i]!);
          d.map.set(keyAt(k, e), [k, yield* evalExpr(e.values[i]!)]);
        }
        return d;
      }
      case 'Index': {
        const t = yield* evalExpr(e.target);
        const i = yield* evalExpr(e.index);
        pending += costs.collectionOp;
        return index(t, i, e);
      }
      case 'Attr': {
        if (e.target.type === 'Name') {
          const v = host.attr(e.target.name, e.name);
          if (v !== undefined) return v;
        }
        throw rt(`'${e.name}' não existe aqui.`, e);
      }
      case 'Method': {
        const t = yield* evalExpr(e.target);
        const args = yield* evalList(e.args);
        return method(t, e.name, args, e);
      }
      case 'Call':
        return yield* evalCall(e);
    }
  }

  function* evalCall(e: Extract<Expr, { type: 'Call' }>): Gen<Value> {
    const name = e.func.type === 'Name' ? e.func.name : null;
    if (name && PURE_SET.has(name)) return pure(name, yield* evalList(e.args), e);
    if (name && NEW_SET.has(name) && !top().vars.has(name) && !globals.has(name))
      return pureNew(name, yield* evalList(e.args), e);
    if (name && host.isCallable(name)) {
      const args = yield* evalList(e.args);
      if (meter) meter.apiCalls++;
      try {
        const r = host.call(name, args);
        pending += r.ticks;
        if (meter) gameplay += r.ticks;
        if (r.wait) {
          yield { line: e.line, column: e.column, ticks: take(), wait: r.wait };
          return r.wait.finish();
        }
        return r.value;
      } catch (err) {
        throw err instanceof HostError ? fail('action', err.message, e) : err;
      }
    }
    const fn = yield* evalExpr(e.func);
    if (!(fn instanceof PyFunc)) throw rt(`${repr(fn)} não é uma função e não pode ser chamado.`, e);
    const args = yield* evalList(e.args);
    if (args.length !== fn.params.length)
      throw rt(`${fn.name}() espera ${fn.params.length} argumento(s), mas recebeu ${args.length}.`, e);
    const recursing = frames.some((f) => f.fn === fn);
    if (recursing && !host.recursion?.())
      throw rt(
        `${fn.name}() chamou a si mesma: a recursão ainda não está disponível. Adquira o conhecimento Recursão na Árvore.`,
        e,
      );
    if (recursing && frames.length > LIMITS.recursionDepth)
      throw rt(
        `Recursão profunda demais (máximo de ${LIMITS.recursionDepth} chamadas aninhadas). Verifique o caso base: toda função recursiva precisa de uma condição que pare.`,
        e,
      );
    // com Recursão, helpers chamados de dentro de uma recursão profunda seguem o limite da recursão
    // (só consulta o host além do limite comum: o caminho quente não paga a checagem)
    const cap =
      frames.length > LIMITS.callDepth && host.recursion?.() ? LIMITS.recursionDepth : LIMITS.callDepth;
    if (!recursing && frames.length > cap)
      throw rt(`Chamadas de função aninhadas demais (máximo de ${cap}).`, e);
    pending += costs.call;
    stats.userCalls++;
    const vars = new Map<string, Value>();
    fn.params.forEach((p, i) => vars.set(p, args[i]!));
    frames.push({ fn, vars, line: e.line });
    probe?.enter?.(fn.name, e.line);
    try {
      const sig = yield* execBlock(fn.body);
      return sig && typeof sig === 'object' ? sig.ret : null;
    } catch (err) {
      // pilha do erro capturada no frame mais interno, antes de desempilhar
      errStack ??= viewStack();
      throw err;
    } finally {
      frames.pop();
      probe?.leave?.(fn.name);
    }
  }

  function pureNew(name: string, args: Value[], p: At): Value {
    pending += costs.collectionOp;
    const need = (min: number, max = min) => {
      if (args.length < min || args.length > max)
        throw rt(
          `${name}() espera ${min === max ? min : `${min} a ${max}`} argumento(s), recebeu ${args.length}.`,
          p,
        );
    };
    const items = (v: Value): Value[] => {
      const out: Value[] = [];
      for (const x of wrap(() => [...iterate(v)], p)) {
        if (out.length >= LIMITS.collection) throw rt('A coleção ficou grande demais.', p);
        out.push(x);
      }
      return out;
    };
    return wrap(() => {
      switch (name) {
        case 'abs': {
          need(1);
          const a = args[0]!;
          if (typeof a === 'number') return Math.abs(a);
          if (a instanceof PyFloat) return new PyFloat(Math.abs(a.v));
          throw rt(`abs() só aceita números, não ${typeName(a)}.`, p);
        }
        case 'min':
        case 'max': {
          need(1, LIMITS.collection);
          const xs = args.length === 1 ? items(args[0]!) : args;
          if (!xs.length) throw rt(`${name}() de uma coleção vazia.`, p);
          pending += xs.length;
          let best: Value = xs[0]!;
          for (const x of xs) if (name === 'min' ? compare(x, best) < 0 : compare(x, best) > 0) best = x;
          return best;
        }
        case 'sorted': {
          need(1);
          const xs = items(args[0]!);
          pending += xs.length * Math.max(1, Math.ceil(Math.log2(xs.length + 1)));
          // estável como em Python
          return new PyList(
            xs
              .map((v, i) => [v, i] as const)
              .sort((a, b) => compare(a[0], b[0]) || a[1] - b[1])
              .map(([v]) => v),
          );
        }
        case 'sum': {
          need(1, 2);
          const xs = items(args[0]!);
          pending += xs.length;
          let acc: Value = args.length > 1 ? args[1]! : 0;
          for (const x of xs) acc = binop('+', acc, x, p);
          return acc;
        }
        case 'list':
          need(0, 1);
          return new PyList(args.length ? items(args[0]!) : []);
        case 'tuple':
          need(0, 1);
          return new PyTuple(args.length ? items(args[0]!) : []);
        default:
          need(1);
          return limitStr(str(args[0]!), p);
      }
    }, p);
  }

  function pure(name: string, args: Value[], p: At): Value {
    pending += name === 'print' ? costs.print : costs.collectionOp;
    const need = (min: number, max = min) => {
      if (args.length < min || args.length > max)
        throw rt(
          `${name}() espera ${min === max ? min : `${min} a ${max}`} argumento(s), recebeu ${args.length}.`,
          p,
        );
    };
    return wrap(() => {
      if (name === 'print') {
        host.print(args.map(str).join(' ').slice(0, 200));
        return null;
      }
      if (name === 'len') {
        need(1);
        return length(args[0]!);
      }
      if (name === 'set') {
        need(0, 1);
        const s = new PySet();
        if (args.length)
          for (const v of iterate(args[0]!)) {
            if (s.map.size >= LIMITS.collection) throw rt('O conjunto ficou grande demais.', p);
            s.map.set(keyOf(v), v);
          }
        return s;
      }
      need(1, 3);
      const ints = args.map((a) => {
        if (typeof a !== 'number') throw rt(`range() só aceita números inteiros, não ${typeName(a)}.`, p);
        return a;
      });
      const step = ints[2] ?? 1;
      if (step === 0) throw rt('O passo do range() não pode ser zero.', p);
      return ints.length === 1 ? new PyRange(0, ints[0]!, 1) : new PyRange(ints[0]!, ints[1]!, step);
    }, p);
  }

  // ---------- comandos ----------
  function* execBlock(stmts: Stmt[]): Gen<Sig> {
    for (const s of stmts) {
      const sig = yield* execStmt(s);
      if (sig) return sig;
    }
    return undefined;
  }

  /** Parada de depuração antes do comando (0 ticks; `pending` acumulado continua para o comando). */
  const halt = (s: At): Step => ({ line: s.line, column: s.column, ticks: 0, pause: true });

  function* execStmt(s: Stmt): Gen<Sig> {
    top().line = s.line;
    if (probe !== null && probe.before(s.line, s.column, frames.length)) yield halt(s);
    switch (s.type) {
      case 'Expr':
        yield* evalExpr(s.expr);
        yield { line: s.line, column: s.column, ticks: take() };
        return undefined;
      case 'Assign': {
        const v = yield* evalExpr(s.value);
        pending += costs.assign;
        for (const t of s.targets) yield* assign(t, v);
        yield { line: s.line, column: s.column, ticks: take() };
        return undefined;
      }
      case 'AugAssign': {
        if (s.target.type === 'Tuple')
          throw rt('Não é possível usar += com várias variáveis ao mesmo tempo.', s);
        const cur =
          s.target.type === 'Name'
            ? lookup(s.target.name, s)
            : index(yield* evalExpr(s.target.target), yield* evalExpr(s.target.index), s);
        const r = yield* evalExpr(s.value);
        pending += costs.op + costs.assign;
        if (cur instanceof PyList && s.op === '+' && r instanceof PyList) {
          if (cur.items.length + r.items.length > LIMITS.collection)
            throw rt('A lista ficou grande demais.', s);
          cur.items.push(...r.items);
        } else yield* assign(s.target, binop(s.op, cur, r, s));
        yield { line: s.line, column: s.column, ticks: take() };
        return undefined;
      }
      case 'If': {
        const yes = truthy(yield* evalExpr(s.test));
        pending += costs.condition;
        yield { line: s.line, column: s.column, ticks: take() };
        return yield* execBlock(yes ? s.body : s.orelse);
      }
      case 'While':
        for (let lap = 0; ; lap++) {
          if (lap > 0 && probe !== null) {
            top().line = s.line;
            if (probe.before(s.line, s.column, frames.length)) yield halt(s);
          }
          const yes = truthy(yield* evalExpr(s.test));
          pending += costs.condition;
          yield { line: s.line, column: s.column, ticks: take() };
          if (!yes) return undefined;
          const sig = yield* execBlock(s.body);
          if (sig === 'break') return undefined;
          if (sig && sig !== 'continue') return sig;
        }
      case 'For': {
        const it = yield* evalExpr(s.iter);
        const gen = iterate(it);
        for (let lap = 0; ; lap++) {
          if (lap > 0 && probe !== null) {
            top().line = s.line;
            if (probe.before(s.line, s.column, frames.length)) yield halt(s);
          }
          const next = wrap(() => gen.next(), s);
          pending += costs.iteration;
          if (next.done) {
            yield { line: s.line, column: s.column, ticks: take() };
            return undefined;
          }
          yield* assign(s.target, next.value);
          yield { line: s.line, column: s.column, ticks: take() };
          const sig = yield* execBlock(s.body);
          if (sig === 'break') return undefined;
          if (sig && sig !== 'continue') return sig;
        }
      }
      case 'Def':
        setVar(s.name, new PyFunc(s.name, s.params, s.body), s);
        pending += costs.statement;
        yield { line: s.line, column: s.column, ticks: take() };
        return undefined;
      case 'Return': {
        const v = s.value ? yield* evalExpr(s.value) : null;
        pending += costs.return;
        yield { line: s.line, column: s.column, ticks: take() };
        return { ret: v };
      }
      default:
        pending += costs.statement;
        yield { line: s.line, column: s.column, ticks: take() };
        return s.type === 'Break' ? 'break' : s.type === 'Continue' ? 'continue' : undefined;
    }
  }

  function* assign(t: Target, v: Value): Gen<void> {
    if (t.type === 'Name') return setVar(t.name, v, t);
    if (t.type === 'Tuple') {
      if (!(v instanceof PyTuple || v instanceof PyList))
        throw rt(`Não é possível desempacotar ${typeName(v)} em ${t.items.length} variáveis.`, t);
      if (v.items.length !== t.items.length)
        throw rt(`Esperava ${t.items.length} valores para desempacotar, mas recebeu ${v.items.length}.`, t);
      for (let i = 0; i < t.items.length; i++) yield* assign(t.items[i]!, v.items[i]!);
      return;
    }
    const container = yield* evalExpr(t.target);
    const idx = yield* evalExpr(t.index);
    pending += costs.collectionOp;
    if (container instanceof PyDict) {
      const k = keyAt(idx, t);
      if (!container.map.has(k) && container.map.size >= LIMITS.collection)
        throw rt(`O dicionário ficou grande demais (máximo de ${LIMITS.collection} itens).`, t);
      container.map.set(k, [idx, v]);
    } else if (container instanceof PyList) {
      if (typeof idx !== 'number')
        throw rt(`O índice precisa ser um número inteiro, não ${typeName(idx)}.`, t);
      const i = idx < 0 ? container.items.length + idx : idx;
      if (i < 0 || i >= container.items.length)
        throw rt(`Índice ${idx} fora da lista (tamanho ${container.items.length}).`, t);
      container.items[i] = v;
    } else throw rt(`${typeName(container)} não permite alterar itens (tuplas e textos são imutáveis).`, t);
  }

  function viewStack(): FrameView[] {
    return frames.map((f, i) => ({
      fn: f.fn ? f.fn.name : '<módulo>',
      line: f.line,
      callLine: i === 0 ? 0 : frames[i - 1]!.line,
      args: (f.fn?.params ?? []).map((p) => [p, repr(f.vars.get(p) ?? null, { n: 80 })] as [string, string]),
    }));
  }

  const gen = execBlock(program);
  return {
    cancel() {
      probe = null;
      gen.return(undefined);
    },
    next() {
      try {
        const result = gen.next();
        return result.done ? { done: true, value: undefined } : result;
      } catch (error) {
        if (meter) take();
        throw error;
      }
    },
    stats,
    setMeter(next) {
      meter = next;
    },
    setProbe(p) {
      probe = p;
    },
    depth: () => frames.length,
    callNames: () => frames.map((f) => (f.fn ? f.fn.name : '<módulo>')),
    stack: viewStack,
    errorStack: () => errStack ?? viewStack(),
    frameVars: (i) => frames[i]?.vars,
    peek(name, i = frames.length - 1) {
      const f = frames[i];
      if (!f) return undefined;
      if (f.vars.has(name)) return f.vars.get(name);
      if (f.fn && globals.has(name)) return globals.get(name);
      return host.constant(name);
    },
    inspect() {
      return frames.map((f, i) => ({
        name: i === 0 ? 'GLOBAL' : `LOCAL: ${f.fn?.name}`,
        vars: [...f.vars].slice(0, 40).map(([k, v]) => [k, repr(v, { n: 80 })] as [string, string]),
      }));
    },
    storedPositions() {
      const found = new Set<string>();
      const isPos = (v: Value) =>
        v instanceof PyTuple && v.items.length === 2 && v.items.every((x) => typeof x === 'number');
      const scan = (v: Value) => {
        const items =
          v instanceof PyList
            ? v.items
            : v instanceof PySet
              ? [...v.map.values()]
              : v instanceof PyDict
                ? [...v.map.values()].map(([k]) => k)
                : [];
        for (const it of items) if (isPos(it)) found.add(repr(it));
      };
      for (const f of frames) for (const v of f.vars.values()) scan(v);
      return found;
    },
  };
}
