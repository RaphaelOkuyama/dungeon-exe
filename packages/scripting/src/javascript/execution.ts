import type { Expression, Node, Pattern, Program, Statement } from 'acorn';
import type { BoundaryValue } from '../boundaryValue';
import {
  HostError,
  type ExecutionMeter,
  type FrameView,
  type Probe,
  type RuntimeExecution,
  type RuntimeHost,
  type RuntimeStep,
} from '../runtime';
import { ScriptError } from '../types';
import { JS_LIMITS, place } from './frontend';
import {
  Scope,
  arrayIndex,
  decodeJavaScript,
  encodeJavaScript,
  inspectText,
  isObject,
  keys,
  looseEqual,
  number,
  object,
  primitive,
  sequence,
  text,
  typeOf,
  type ArrayValue,
  type BuiltinValue,
  type JavaScriptValue,
  type NamespaceValue,
} from './values';

type HostValue = BoundaryValue | undefined;
export type JavaScriptHost = RuntimeHost<HostValue> & {
  namespace(name: string): boolean;
  feature?(name: string): boolean;
};
type Work<T> = Generator<RuntimeStep<HostValue>, T, void>;
type Flow = undefined | { kind: 'break' | 'continue' } | { kind: 'return'; value: JavaScriptValue };
type Frame = { name: string; node?: Node; callLine: number; args: [string, string][]; scope: Scope };

class Raised {
  constructor(
    readonly value: JavaScriptValue,
    readonly node: Node,
  ) {}
}

export interface JavaScriptExecution extends RuntimeExecution<HostValue> {
  readonly stats: { userCalls: number };
  storedPositions(): Set<string>;
  frameValues(index: number): [string, JavaScriptValue][] | undefined;
  observe(expression: Expression, budget: number): JavaScriptValue;
  result(name: string): BoundaryValue | undefined;
}

const builtins = new Set([
  'print',
  'Number',
  'String',
  'Boolean',
  'Array',
  'Object',
  'Map',
  'Set',
  'Error',
  'TypeError',
  'RangeError',
]);
const namespaces = new Set(['Math', 'console']);
const numberConstants: ReadonlyMap<string, number> = new Map([
  ['EPSILON', Number.EPSILON],
  ['MAX_SAFE_INTEGER', Number.MAX_SAFE_INTEGER],
  ['MIN_SAFE_INTEGER', Number.MIN_SAFE_INTEGER],
  ['MAX_VALUE', Number.MAX_VALUE],
  ['MIN_VALUE', Number.MIN_VALUE],
  ['NaN', Number.NaN],
  ['NEGATIVE_INFINITY', Number.NEGATIVE_INFINITY],
  ['POSITIVE_INFINITY', Number.POSITIVE_INFINITY],
]);
const denied = new Set(['__proto__', 'prototype', 'constructor', 'caller', 'callee', 'arguments']);
const arrayMethods = new Set([
  'push',
  'pop',
  'shift',
  'unshift',
  'slice',
  'splice',
  'concat',
  'includes',
  'indexOf',
  'join',
  'reverse',
  'sort',
  'map',
  'filter',
  'reduce',
  'find',
  'some',
  'every',
  'forEach',
]);
const collectionMethods = new Set([
  'get',
  'set',
  'has',
  'add',
  'delete',
  'clear',
  'keys',
  'values',
  'entries',
  'forEach',
]);
const stringMethods = new Set([
  'slice',
  'substring',
  'includes',
  'indexOf',
  'startsWith',
  'endsWith',
  'charAt',
  'charCodeAt',
  'trim',
  'toUpperCase',
  'toLowerCase',
  'split',
  'concat',
  'repeat',
]);
const math = new Map<string, (...args: number[]) => number>([
  ['abs', Math.abs],
  ['ceil', Math.ceil],
  ['floor', Math.floor],
  ['round', Math.round],
  ['trunc', Math.trunc],
  ['min', Math.min],
  ['max', Math.max],
  ['sqrt', Math.sqrt],
  ['pow', Math.pow],
  ['sign', Math.sign],
  ['log', Math.log],
  ['hypot', Math.hypot],
]);

function errorValue(name: string, message: string) {
  const result = object();
  result.properties.set('name', name);
  result.properties.set('message', message);
  return result;
}

export function executeJavaScript(
  program: Program,
  host: JavaScriptHost,
  initialMeter?: ExecutionMeter,
): JavaScriptExecution {
  const global = new Scope();
  const frames: Frame[] = [{ name: '<módulo>', callLine: 0, args: [], scope: global }];
  const enumCache = new Map<string, JavaScriptValue>();
  const stats = { userCalls: 0 };
  let meter = initialMeter;
  let probe: Probe | null = null;
  let errorStack: FrameView[] | undefined;
  let allocated = 0;
  let observation: number | undefined;
  const workPerTick = 4;
  let pendingWork = 0;
  const functions = new Map<string, BuiltinValue>();
  const intrinsicNamespaces = new Map<string, NamespaceValue>();
  function builtin(name: string): BuiltinValue {
    const found = functions.get(name);
    if (found) return found;
    const value: BuiltinValue = { kind: 'builtin', name };
    functions.set(name, value);
    return value;
  }

  function fail(node: Node, message: string, kind: 'runtime' | 'action' = 'runtime'): never {
    throw new ScriptError({ kind, message, ...place(node) });
  }
  function raise(node: Node, name: string, message: string): never {
    throw new Raised(errorValue(name, message), node);
  }
  function charge(size = 1) {
    allocated += size;
    if (allocated <= JS_LIMITS.allocations) return;
    const live = new Set<Scope | Exclude<JavaScriptValue, import('./values').Primitive>>();
    const pending: (Scope | JavaScriptValue)[] = [
      global,
      ...frames.map((frame) => frame.scope),
      ...enumCache.values(),
    ];
    let retained = 0;
    while (pending.length) {
      const value = pending.pop();
      if (!(value instanceof Scope) && !isObject(value)) continue;
      if (live.has(value)) continue;
      live.add(value);
      retained++;
      if (value instanceof Scope) {
        retained += value.bindings.size;
        pending.push(value.parent);
        for (const cell of value.bindings.values()) pending.push(cell.value);
      } else if (value.kind === 'function') pending.push(value.scope);
      else if (value.kind === 'array' || value.kind === 'object') {
        retained +=
          value.kind === 'array' ? Math.max(value.length, value.properties.size) : value.properties.size;
        for (const item of value.properties.values()) pending.push(item);
      } else if (value.kind === 'map' || value.kind === 'set') {
        retained += value.items.size;
        for (const [key, item] of value.items.entries()) pending.push(key, item);
      }
      if (retained > JS_LIMITS.allocations / 2)
        throw new HostError('Orçamento de memória JavaScript excedido.');
    }
    allocated = retained + size;
  }
  function bounded(node: Node, value: JavaScriptValue): JavaScriptValue {
    if (typeof value === 'string' && value.length > JS_LIMITS.string)
      fail(node, 'String excede 2.000 caracteres.');
    return value;
  }
  function* compute(node: Node, ticks = 1): Work<void> {
    if (observation !== undefined) {
      observation -= ticks;
      if (observation < 0) fail(node, 'Orçamento de observação excedido.');
      return;
    }
    pendingWork += ticks;
    const elapsed = Math.floor(pendingWork / workPerTick);
    if (!elapsed) return;
    pendingWork %= workPerTick;
    if (meter) {
      meter.instructions++;
      meter.computeTicks += elapsed;
    }
    yield { ...place(node), ticks: elapsed };
  }
  function* settleWork(node: Node): Work<void> {
    if (pendingWork) yield* compute(node, workPerTick - pendingWork);
  }
  function fromHost(value: HostValue) {
    if (value && typeof value === 'object' && value.kind === 'enum') {
      const key = `${value.namespace}.${value.name}`;
      if (!enumCache.has(key)) enumCache.set(key, decodeJavaScript(value, charge));
      return enumCache.get(key);
    }
    return decodeJavaScript(value, charge);
  }
  function nameValue(node: Node, scope: Scope, name: string, allowMissing = false): JavaScriptValue {
    const cell = scope.resolve(name);
    if (cell) {
      if (!cell.ready) raise(node, 'ReferenceError', `A variável ${name} ainda não foi inicializada.`);
      return cell.value;
    }
    if (name === 'undefined' || name === 'Infinity' || name === 'NaN')
      return name === 'Infinity' ? Infinity : name === 'NaN' ? NaN : undefined;
    if (builtins.has(name) || host.isCallable(name)) return builtin(name);
    if (namespaces.has(name) || host.namespace(name)) {
      if (!intrinsicNamespaces.has(name)) intrinsicNamespaces.set(name, { kind: 'namespace', name });
      return intrinsicNamespaces.get(name);
    }
    const value = host.constant(name);
    if (value !== undefined) return fromHost(value);
    if (allowMissing) return undefined;
    raise(node, 'ReferenceError', `${name} não está definido.`);
  }
  function property(node: Node, value: JavaScriptValue, key: string): JavaScriptValue {
    if (denied.has(key)) fail(node, `Propriedade ${key} indisponível neste perfil.`);
    if (value == null) raise(node, 'TypeError', 'Não é possível ler propriedade de um valor ausente.');
    if (typeof value === 'string') {
      if (key === 'length') return value.length;
      if (arrayIndex(key) >= 0) return value[arrayIndex(key)];
      if (stringMethods.has(key)) return builtin(`string.${key}`);
    }
    if (!isObject(value)) return undefined;
    if (value.kind === 'object' || value.kind === 'array') {
      if (value.properties.has(key)) return value.properties.get(key);
      if (value.kind === 'array') {
        if (key === 'length') return value.length;
        if (arrayMethods.has(key)) return builtin(`array.${key}`);
      }
    }
    if (value.kind === 'map' || value.kind === 'set') {
      if (key === 'size') return value.items.size;
      if (collectionMethods.has(key)) {
        if (
          (value.kind === 'map' && key === 'add') ||
          (value.kind === 'set' && (key === 'get' || key === 'set'))
        )
          return undefined;
        return builtin(`${value.kind}.${value.kind === 'set' && key === 'keys' ? 'values' : key}`);
      }
    }
    if (value.kind === 'iterator' && key === 'next') return builtin('iterator.next');
    if (value.kind === 'namespace') {
      if (value.name === 'Math' && key === 'PI') return Math.PI;
      if (value.name === 'Math' && key === 'E') return Math.E;
      if (
        (value.name === 'Math' && math.has(key)) ||
        (value.name === 'console' && ['log', 'warn', 'error'].includes(key))
      )
        return builtin(`${value.name}.${key}`);
      return fromHost(host.attr(value.name, key));
    }
    if (value.kind === 'builtin') {
      if (value.name === 'Number') {
        if (numberConstants.has(key)) return numberConstants.get(key);
        if (['isNaN', 'isFinite', 'isInteger', 'isSafeInteger'].includes(key))
          return builtin(`Number.${key}`);
      }
      if (value.name === 'Object' && ['keys', 'values', 'entries', 'hasOwn'].includes(key))
        return builtin(`Object.${key}`);
      if (value.name === 'Array' && (key === 'isArray' || key === 'from')) return builtin(`Array.${key}`);
      if (host.namespace(value.name)) return fromHost(host.attr(value.name, key));
    }
    return undefined;
  }
  function writeProperty(node: Node, target: JavaScriptValue, key: string, value: JavaScriptValue) {
    if (denied.has(key)) fail(node, `Propriedade ${key} indisponível neste perfil.`);
    if (!isObject(target) || (target.kind !== 'array' && target.kind !== 'object'))
      raise(node, 'TypeError', 'Objeto não permite essa gravação.');
    if (target.kind === 'array' && key === 'length') {
      const length = number(value);
      if (!Number.isInteger(length) || length < 0 || length > JS_LIMITS.collection)
        raise(node, 'RangeError', 'Comprimento de array inválido.');
      for (const name of target.properties.keys())
        if (arrayIndex(name) >= length) target.properties.delete(name);
      target.length = length;
      return;
    }
    const index = target.kind === 'array' ? arrayIndex(key) : -1;
    if (
      index >= JS_LIMITS.collection ||
      (!target.properties.has(key) && target.properties.size >= JS_LIMITS.collection)
    )
      fail(node, 'Limite de elementos da coleção excedido.');
    if (!target.properties.has(key)) charge();
    target.properties.set(key, value);
    if (target.kind === 'array' && index >= target.length) target.length = index + 1;
  }
  function* reference(
    node: Node,
    scope: Scope,
  ): Work<{ get(): JavaScriptValue; set(value: JavaScriptValue): void; receiver?: JavaScriptValue }> {
    if (node.type === 'Identifier') {
      const name = (node as Extract<Expression, { type: 'Identifier' }>).name;
      return {
        get: () => nameValue(node, scope, name),
        set: (value) => {
          const cell = scope.resolve(name);
          if (!cell?.ready) raise(node, 'ReferenceError', `${name} não está disponível para atribuição.`);
          if (!cell.mutable) raise(node, 'TypeError', `A constante ${name} não pode ser alterada.`);
          cell.value = value;
        },
      };
    }
    if (node.type === 'MemberExpression') {
      const member = node as Extract<Expression, { type: 'MemberExpression' }>;
      const target = yield* expression(member.object as Expression, scope);
      const key = member.computed
        ? text(yield* expression(member.property as Expression, scope))
        : (member.property as Extract<Expression, { type: 'Identifier' }>).name;
      return {
        receiver: target,
        get: () => property(node, target, key),
        set: (value) => writeProperty(node, target, key, value),
      };
    }
    return fail(node, 'Alvo de atribuição indisponível.');
  }
  function comparison(a: JavaScriptValue, b: JavaScriptValue, op: '<' | '<=' | '>' | '>=') {
    const x = primitive(a),
      y = primitive(b);
    if (typeof x === 'string' && typeof y === 'string')
      return op === '<' ? x < y : op === '<=' ? x <= y : op === '>' ? x > y : x >= y;
    const left = Number(x),
      right = Number(y);
    return op === '<'
      ? left < right
      : op === '<='
        ? left <= right
        : op === '>'
          ? left > right
          : left >= right;
  }
  function binary(node: Node, op: string, left: JavaScriptValue, right: JavaScriptValue): JavaScriptValue {
    switch (op) {
      case '===':
        return left === right;
      case '!==':
        return left !== right;
      case '==':
        return looseEqual(left, right);
      case '!=':
        return !looseEqual(left, right);
      case '<':
      case '<=':
      case '>':
      case '>=':
        return comparison(left, right, op);
      case '+': {
        const a = primitive(left),
          b = primitive(right);
        return bounded(
          node,
          typeof a === 'string' || typeof b === 'string' ? String(a) + String(b) : Number(a) + Number(b),
        );
      }
      case 'in': {
        if (!isObject(right)) raise(node, 'TypeError', 'O operador in exige um objeto.');
        const key = text(left);
        return (
          (right.kind === 'object' || right.kind === 'array') &&
          (right.properties.has(key) || (right.kind === 'array' && key === 'length'))
        );
      }
    }
    const a = number(left),
      b = number(right);
    switch (op) {
      case '-':
        return a - b;
      case '*':
        return a * b;
      case '/':
        return a / b;
      case '%':
        return a % b;
      case '**':
        return a ** b;
      case '|':
        return a | b;
      case '^':
        return a ^ b;
      case '&':
        return a & b;
      case '<<':
        return a << b;
      case '>>':
        return a >> b;
      case '>>>':
        return a >>> b;
      default:
        return fail(node, `Operador ${op} indisponível.`);
    }
  }
  function* iterate(node: Node, value: JavaScriptValue): IterableIterator<JavaScriptValue> {
    if (typeof value === 'string') {
      yield* value;
      return;
    }
    if (isObject(value)) {
      if (value.kind === 'array') {
        for (let i = 0; i < value.length; i++) yield value.properties.get(String(i));
        return;
      }
      if (value.kind === 'set') {
        yield* value.items;
        return;
      }
      if (value.kind === 'map') {
        for (const pair of value.items) yield packed(node, pair);
        return;
      }
      if (value.kind === 'iterator') {
        for (let item = value.iterator.next(); !item.done; item = value.iterator.next()) yield item.value;
        return;
      }
    }
    return raise(node, 'TypeError', 'Valor não iterável neste perfil.');
  }
  function iterable(node: Node, value: JavaScriptValue) {
    const captured: JavaScriptValue[] = [];
    for (const item of iterate(node, value)) {
      if (captured.length >= JS_LIMITS.collection) fail(node, 'Limite do iterável excedido.');
      captured.push(item);
    }
    return captured;
  }
  function* argumentsOf(nodes: readonly Node[], scope: Scope): Work<JavaScriptValue[]> {
    const values: JavaScriptValue[] = [];
    for (const arg of nodes) {
      if (arg.type === 'SpreadElement') {
        const spread = iterable(
          arg,
          yield* expression((arg as Node & { argument: Expression }).argument, scope),
        );
        yield* compute(arg, Math.max(1, spread.length));
        values.push(...spread);
      } else values.push(yield* expression(arg as Expression, scope));
      if (values.length > JS_LIMITS.collection) fail(arg, 'Número de argumentos excede o limite.');
    }
    return values;
  }

  function* expression(node: Expression, scope: Scope): Work<JavaScriptValue> {
    yield* compute(node);
    switch (node.type) {
      case 'Literal':
        return bounded(node, node.value as JavaScriptValue);
      case 'Identifier':
        return nameValue(node, scope, node.name);
      case 'MemberExpression':
        return (yield* reference(node, scope)).get();
      case 'ConditionalExpression':
        return yield* expression(
          (yield* expression(node.test, scope)) ? node.consequent : node.alternate,
          scope,
        );
      case 'LogicalExpression': {
        const left = yield* expression(node.left, scope);
        const proceed =
          node.operator === '&&' ? Boolean(left) : node.operator === '||' ? !left : left == null;
        return proceed ? yield* expression(node.right, scope) : left;
      }
      case 'BinaryExpression':
        return binary(
          node,
          node.operator,
          yield* expression(node.left as Expression, scope),
          yield* expression(node.right, scope),
        );
      case 'UnaryExpression': {
        const value =
          node.operator === 'typeof' && node.argument.type === 'Identifier'
            ? nameValue(node, scope, node.argument.name, true)
            : yield* expression(node.argument, scope);
        switch (node.operator) {
          case 'typeof':
            return typeOf(value);
          case 'void':
            return undefined;
          case '!':
            return !value;
          case '+':
            return number(value);
          case '-':
            return -number(value);
          case '~':
            return ~number(value);
          default:
            return fail(node, 'Operador unário indisponível.');
        }
      }
      case 'ArrayExpression': {
        const result = sequence();
        for (const member of node.elements) {
          if (!member) result.length++;
          else
            for (const item of yield* argumentsOf([member], scope))
              writeProperty(node, result, String(result.length), item);
          if (result.length > JS_LIMITS.collection) fail(node, 'Limite de elementos do array excedido.');
        }
        charge();
        return result;
      }
      case 'ObjectExpression': {
        const result = object();
        charge();
        for (const entry of node.properties) {
          if (entry.type !== 'Property') fail(entry, 'Spread de objeto indisponível.');
          const key =
            !entry.computed && entry.key.type === 'Identifier'
              ? entry.key.name
              : text(yield* expression(entry.key as Expression, scope));
          writeProperty(node, result, key, yield* expression(entry.value as Expression, scope));
        }
        return result;
      }
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        charge();
        return { kind: 'function', node, scope };
      case 'CallExpression':
      case 'NewExpression': {
        let target: JavaScriptValue, receiver: JavaScriptValue;
        if (node.callee.type === 'MemberExpression') {
          yield* compute(node.callee);
          const member = yield* reference(node.callee, scope);
          receiver = member.receiver;
          target = member.get();
        } else target = yield* expression(node.callee as Expression, scope);
        return yield* call(
          node,
          target,
          yield* argumentsOf(node.arguments, scope),
          node.type === 'NewExpression',
          receiver,
        );
      }
      case 'AssignmentExpression': {
        const target = yield* reference(node.left, scope);
        if (node.operator === '=') {
          const value = yield* expression(node.right, scope);
          target.set(value);
          return value;
        }
        const previous = target.get();
        if (
          (node.operator === '&&=' && !previous) ||
          (node.operator === '||=' && previous) ||
          (node.operator === '??=' && previous != null)
        )
          return previous;
        const right = yield* expression(node.right, scope);
        const value = ['&&=', '||=', '??='].includes(node.operator)
          ? right
          : binary(node, node.operator.slice(0, -1), previous, right);
        target.set(value);
        return value;
      }
      case 'UpdateExpression': {
        const target = yield* reference(node.argument, scope);
        const old = number(target.get());
        const next = old + (node.operator === '++' ? 1 : -1);
        target.set(next);
        return node.prefix ? next : old;
      }
      case 'TemplateLiteral': {
        let result = node.quasis[0]?.value.cooked ?? '';
        for (let i = 0; i < node.expressions.length; i++)
          result = text(
            bounded(
              node,
              result +
                text(yield* expression(node.expressions[i]!, scope)) +
                (node.quasis[i + 1]?.value.cooked ?? ''),
            ),
          );
        return bounded(node, result);
      }
      default:
        return fail(node, `Expressão indisponível (${node.type}).`);
    }
  }

  function declare(node: Pattern, scope: Scope, mutable: boolean, ready = false, value?: JavaScriptValue) {
    if (node.type === 'ArrayPattern') {
      node.elements.forEach((part) => {
        if (part) declare(part, scope, mutable);
      });
      return;
    }
    if (node.type !== 'Identifier') fail(node, 'Padrão de atribuição indisponível.');
    charge();
    scope.bindings.set(node.name, { mutable, ready, value });
  }
  function initialize(node: Pattern, scope: Scope, value: JavaScriptValue) {
    if (node.type === 'ArrayPattern') {
      if (
        typeof value !== 'string' &&
        (!isObject(value) || !['array', 'map', 'set', 'iterator'].includes(value.kind))
      )
        raise(node, 'TypeError', 'Valor não iterável neste perfil.');
      const iterator = iterate(node, value);
      for (const part of node.elements) {
        const item = iterator.next().value;
        if (part) initialize(part, scope, item);
      }
    } else if (node.type === 'Identifier') {
      const cell = scope.bindings.get(node.name)!;
      cell.value = value;
      cell.ready = true;
    } else fail(node, 'Padrão de atribuição indisponível.');
  }
  function hoist(statements: readonly Statement[], scope: Scope) {
    for (const statement of statements) {
      if (statement.type === 'VariableDeclaration' && statement.kind !== 'var')
        for (const item of statement.declarations) declare(item.id, scope, statement.kind !== 'const');
      else if (statement.type === 'FunctionDeclaration' && statement.id)
        declare(statement.id, scope, true, true, { kind: 'function', node: statement, scope });
    }
  }
  function copyLoopScope(scope: Scope) {
    const next = new Scope(scope.parent);
    for (const [name, cell] of scope.bindings) {
      charge();
      next.bindings.set(name, { ...cell });
    }
    return next;
  }
  function hoistVars(root: Node, scope: Scope) {
    const nodes = [root];
    const bind = (pattern: Pattern) => {
      if (pattern.type === 'ArrayPattern')
        pattern.elements.forEach((item) => {
          if (item) bind(item);
        });
      else if (pattern.type === 'Identifier' && !scope.bindings.has(pattern.name))
        declare(pattern, scope, true, true);
    };
    while (nodes.length) {
      const node = nodes.pop()!;
      if (['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(node.type))
        continue;
      if (node.type === 'VariableDeclaration') {
        const decl = node as Extract<Statement, { type: 'VariableDeclaration' }>;
        if (decl.kind === 'var') decl.declarations.forEach((item) => bind(item.id));
        continue;
      }
      for (const item of Object.values(node)) {
        const children: unknown[] = Array.isArray(item) ? item : [item];
        for (const child of children)
          if (child && typeof child === 'object' && 'type' in child) nodes.push(child as Node);
      }
    }
  }
  function* block(statements: readonly Statement[], scope: Scope): Work<Flow> {
    hoist(statements, scope);
    for (const statement of statements) {
      const flow = yield* exec(statement, scope);
      if (flow) return flow;
    }
    return undefined;
  }
  function* exec(node: Statement, scope: Scope): Work<Flow> {
    const frame = frames.at(-1)!;
    frame.node = node;
    frame.scope = scope;
    if (node.type !== 'BlockStatement') {
      const pos = place(node);
      if (probe?.before(pos.line, pos.column, frames.length)) yield { ...pos, ticks: 0, pause: true };
      yield* compute(node);
    }
    switch (node.type) {
      case 'EmptyStatement':
      case 'FunctionDeclaration':
        return;
      case 'ExpressionStatement':
        yield* expression(node.expression, scope);
        return;
      case 'BlockStatement':
        return yield* block(node.body, new Scope(scope));
      case 'VariableDeclaration':
        for (const item of node.declarations)
          if (item.init || node.kind !== 'var')
            initialize(
              item.id,
              node.kind === 'var' ? scope.functionScope : scope,
              item.init ? yield* expression(item.init, scope) : undefined,
            );
        return;
      case 'IfStatement': {
        const branch = (yield* expression(node.test, scope)) ? node.consequent : node.alternate;
        return branch ? yield* exec(branch, scope) : undefined;
      }
      case 'WhileStatement':
      case 'DoWhileStatement': {
        let first = node.type === 'DoWhileStatement';
        while (first || (yield* expression(node.test, scope))) {
          first = false;
          const flow = yield* exec(node.body, scope);
          if (flow?.kind === 'return') return flow;
          if (flow?.kind === 'break') break;
        }
        return;
      }
      case 'ForStatement': {
        let loopScope = new Scope(scope);
        const perIteration = node.init?.type === 'VariableDeclaration' && node.init.kind === 'let';
        if (node.init?.type === 'VariableDeclaration') {
          hoist([node.init], loopScope);
          yield* exec(node.init, loopScope);
          if (perIteration) loopScope = copyLoopScope(loopScope);
        } else if (node.init) yield* expression(node.init, loopScope);
        while (!node.test || (yield* expression(node.test, loopScope))) {
          yield* compute(node);
          const flow = yield* exec(node.body, loopScope);
          if (flow?.kind === 'return') return flow;
          if (flow?.kind === 'break') break;
          if (perIteration) loopScope = copyLoopScope(loopScope);
          if (node.update) yield* expression(node.update, loopScope);
        }
        return;
      }
      case 'ForOfStatement':
      case 'ForInStatement': {
        const left = node.left;
        const lexical = left.type === 'VariableDeclaration' && left.kind !== 'var';
        const head = lexical ? new Scope(scope) : scope;
        if (lexical) declare(left.declarations[0]!.id, head, left.kind !== 'const');
        const value = yield* expression(node.right, head);
        const items =
          node.type === 'ForOfStatement'
            ? iterate(node, value)
            : isObject(value) && (value.kind === 'object' || value.kind === 'array')
              ? keys(value)
              : typeof value === 'string'
                ? Array.from({ length: value.length }, (_, i) => String(i))
                : [];
        for (const item of items) {
          yield* compute(node);
          const child = new Scope(scope);
          if (node.left.type === 'VariableDeclaration') {
            const id = node.left.declarations[0]!.id;
            if (node.left.kind !== 'var') declare(id, child, node.left.kind !== 'const');
            initialize(id, node.left.kind === 'var' ? child.functionScope : child, item);
          } else (yield* reference(node.left, child)).set(item);
          const flow = yield* exec(node.body, child);
          if (flow?.kind === 'return') return flow;
          if (flow?.kind === 'break') break;
        }
        return;
      }
      case 'ReturnStatement':
        return { kind: 'return', value: node.argument ? yield* expression(node.argument, scope) : undefined };
      case 'BreakStatement':
        return { kind: 'break' };
      case 'ContinueStatement':
        return { kind: 'continue' };
      case 'SwitchStatement': {
        const subject = yield* expression(node.discriminant, scope);
        const child = new Scope(scope);
        hoist(
          node.cases.flatMap((entry) => entry.consequent),
          child,
        );
        let start = -1,
          fallback = -1;
        for (const [i, entry] of node.cases.entries()) {
          if (!entry.test) fallback = i;
          else if ((yield* expression(entry.test, child)) === subject) {
            start = i;
            break;
          }
        }
        if (start < 0) start = fallback;
        if (start >= 0)
          for (const entry of node.cases.slice(start))
            for (const stmt of entry.consequent) {
              const flow = yield* exec(stmt, child);
              if (flow?.kind === 'break') return;
              if (flow) return flow;
            }
        return;
      }
      case 'ThrowStatement':
        throw new Raised(yield* expression(node.argument, scope), node);
      case 'TryStatement': {
        let flow: Flow;
        let pending: Raised | undefined;
        try {
          try {
            flow = yield* exec(node.block, scope);
          } catch (error) {
            if (!(error instanceof Raised) || !node.handler) throw error;
            const child = new Scope(scope);
            if (node.handler.param) {
              declare(node.handler.param, child, true);
              initialize(node.handler.param, child, error.value);
            }
            flow = yield* exec(node.handler.body, child);
          }
        } catch (error) {
          // Só exceções do jogador passam pelo finally; limites e cancelamento do host nunca são capturados.
          if (!(error instanceof Raised) || !node.finalizer) throw error;
          pending = error;
        }
        if (node.finalizer) {
          const final = yield* exec(node.finalizer, scope);
          if (final) return final;
        }
        if (pending) throw pending;
        return flow;
      }
      default:
        return fail(node, `Comando indisponível (${node.type}).`);
    }
  }

  function packed(node: Node, values: JavaScriptValue[]) {
    if (values.length > JS_LIMITS.collection) fail(node, 'Limite de elementos da coleção excedido.');
    charge(values.length + 1);
    return sequence(values);
  }
  function arrayCopy(node: Node, value: ArrayValue, indices: number[]) {
    charge(indices.length + 1);
    if (indices.length > JS_LIMITS.collection) fail(node, 'Limite de elementos da coleção excedido.');
    const result = sequence();
    result.length = indices.length;
    indices.forEach((index, i) => {
      const key = String(index);
      if (value.properties.has(key)) result.properties.set(String(i), value.properties.get(key));
    });
    return result;
  }
  function* sort(node: Node, items: JavaScriptValue[], cmp: JavaScriptValue): Work<JavaScriptValue[]> {
    if (items.length < 2) return items;
    const pivot = Math.floor(items.length / 2);
    const a = yield* sort(node, items.slice(0, pivot), cmp);
    const b = yield* sort(node, items.slice(pivot), cmp);
    const output: JavaScriptValue[] = [];
    let i = 0,
      j = 0;
    while (i < a.length && j < b.length) {
      yield* compute(node);
      const left = a[i],
        right = b[j];
      const order =
        left === undefined
          ? right === undefined
            ? 0
            : 1
          : right === undefined
            ? -1
            : cmp === undefined
              ? text(left) < text(right)
                ? -1
                : text(left) > text(right)
                  ? 1
                  : 0
              : number(yield* call(node, cmp, [left, right]));
      if (order > 0) output.push(b[j++]);
      else output.push(a[i++]);
    }
    return output.concat(a.slice(i), b.slice(j));
  }
  function* arrayCall(
    node: Node,
    key: string,
    array: ArrayValue,
    args: JavaScriptValue[],
  ): Work<JavaScriptValue> {
    const size = array.length;
    const at = (index: number) => array.properties.get(String(index));
    const has = (index: number) => array.properties.has(String(index));
    const set = (index: number, value: JavaScriptValue) => writeProperty(node, array, String(index), value);
    const erase = (index: number) => array.properties.delete(String(index));
    const endpoint = (value: JavaScriptValue, defaultValue: number) => {
      const n = value === undefined ? defaultValue : Math.trunc(number(value)) || 0;
      return n < 0 ? Math.max(0, size + n) : Math.min(n, size);
    };
    const [arg, second] = args;
    switch (key) {
      case 'push':
        if (size + args.length > JS_LIMITS.collection) fail(node, 'Limite de elementos do array excedido.');
        yield* compute(node, Math.max(1, args.length));
        args.forEach((value, i) => set(size + i, value));
        return array.length;
      case 'pop': {
        if (!size) return undefined;
        const last = at(size - 1);
        erase(--array.length);
        return last;
      }
      case 'shift':
      case 'unshift': {
        const moved = key === 'shift' ? -1 : args.length;
        if (size + moved > JS_LIMITS.collection) fail(node, 'Limite de elementos do array excedido.');
        if (key === 'shift' && !size) return undefined;
        yield* compute(node, Math.max(1, size + args.length));
        const first = at(0);
        if (key === 'shift') {
          for (let i = 1; i < size; i++)
            if (has(i)) set(i - 1, at(i));
            else erase(i - 1);
          erase(size - 1);
        } else if (moved) {
          for (let i = size - 1; i >= 0; i--)
            if (has(i)) set(i + moved, at(i));
            else erase(i + moved);
          args.forEach((value, index) => set(index, value));
        }
        array.length = size + moved;
        return key === 'shift' ? first : array.length;
      }
      case 'slice': {
        const from = endpoint(arg, 0),
          to = endpoint(second, size);
        yield* compute(node, Math.max(1, to - from));
        return arrayCopy(
          node,
          array,
          Array.from({ length: Math.max(0, to - from) }, (_, i) => i + from),
        );
      }
      case 'concat':
      case 'splice': {
        let cursor = 0;
        const result = sequence();
        const append = (source: ArrayValue, from: number, to: number) => {
          if (cursor + to - from > JS_LIMITS.collection) fail(node, 'Limite de elementos do array excedido.');
          for (let i = from; i < to; i++, cursor++) {
            const name = String(i);
            if (source.properties.has(name))
              result.properties.set(String(cursor), source.properties.get(name));
          }
        };
        if (key === 'concat') {
          yield* compute(node, Math.max(1, size + args.length));
          append(array, 0, size);
          for (const value of args) {
            if (isObject(value) && value.kind === 'array') {
              yield* compute(node, Math.max(1, value.length));
              append(value, 0, value.length);
            } else {
              if (cursor >= JS_LIMITS.collection) fail(node, 'Limite de elementos do array excedido.');
              result.properties.set(String(cursor++), value);
            }
          }
          charge(cursor);
          result.length = cursor;
          return result;
        }
        const start = endpoint(arg, 0);
        const deleted = !args.length
          ? 0
          : args.length === 1
            ? size - start
            : Math.max(0, Math.min(size - start, Math.trunc(number(second)) || 0));
        yield* compute(node, Math.max(1, size + args.length));
        const removed = arrayCopy(
          node,
          array,
          Array.from({ length: deleted }, (_, i) => start + i),
        );
        append(array, 0, start);
        for (const value of args.slice(2)) result.properties.set(String(cursor++), value);
        append(array, start + deleted, size);
        for (let i = 0; i < size; i++) erase(i);
        for (const [index, value] of result.properties) set(Number(index), value);
        array.length = cursor;
        return removed;
      }
      case 'join': {
        yield* compute(node, Math.max(1, size));
        const separator = arg === undefined ? ',' : text(arg);
        let result = '';
        for (let i = 0; i < size; i++)
          result = text(bounded(node, result + (i ? separator : '') + (at(i) == null ? '' : text(at(i)))));
        return result;
      }
      case 'includes':
      case 'indexOf':
        for (let i = endpoint(second, 0); i < size; i++) {
          yield* compute(node);
          const value = at(i);
          if (
            key === 'includes'
              ? value === arg || (Number.isNaN(value) && Number.isNaN(arg))
              : has(i) && value === arg
          )
            return key === 'includes' ? true : i;
        }
        return key === 'includes' ? false : -1;
      case 'reverse':
      case 'sort': {
        yield* compute(node, Math.max(1, size));
        if (key === 'reverse') {
          for (let i = 0; i < Math.floor(size / 2); i++) {
            const j = size - i - 1,
              left = at(i),
              right = at(j),
              leftPresent = has(i),
              rightPresent = has(j);
            if (rightPresent) set(i, right);
            else erase(i);
            if (leftPresent) set(j, left);
            else erase(j);
          }
        } else {
          const items = Array.from({ length: size }, (_, i) => i)
            .filter(has)
            .map(at);
          const ordered = yield* sort(node, items, arg);
          for (let i = 0; i < size; i++)
            if (i < ordered.length) set(i, ordered[i]);
            else erase(i);
        }
        return array;
      }
    }
    if (!isObject(arg) || (arg.kind !== 'function' && arg.kind !== 'builtin'))
      raise(node, 'TypeError', 'O método espera uma função.');
    const result = sequence();
    let aggregate = second;
    let started = args.length > 1;
    if (key === 'map') result.length = size;
    for (let i = 0; i < size; i++) {
      yield* compute(node);
      if (!has(i) && key !== 'find') continue;
      const value = at(i);
      if (key === 'reduce' && !started) {
        aggregate = value;
        started = true;
        continue;
      }
      const returned = yield* call(
        node,
        arg,
        key === 'reduce' ? [aggregate, value, i, array] : [value, i, array],
      );
      switch (key) {
        case 'map':
          writeProperty(node, result, String(i), returned);
          break;
        case 'filter':
          if (returned) writeProperty(node, result, String(result.length), value);
          break;
        case 'find':
          if (returned) return value;
          break;
        case 'some':
          if (returned) return true;
          break;
        case 'every':
          if (!returned) return false;
          break;
        case 'reduce':
          aggregate = returned;
          break;
      }
    }
    if (key === 'reduce' && !started) raise(node, 'TypeError', 'reduce exige um elemento ou valor inicial.');
    return key === 'reduce'
      ? aggregate
      : key === 'every'
        ? true
        : key === 'some'
          ? false
          : key === 'map' || key === 'filter'
            ? result
            : undefined;
  }
  function* collectionCall(
    node: Node,
    target: Extract<JavaScriptValue, { kind: 'map' | 'set' }>,
    key: string,
    args: JavaScriptValue[],
  ): Work<JavaScriptValue> {
    const [first, second] = args;
    const items = target.items;
    if (key === 'has') return items.has(first);
    if (key === 'get' && target.kind === 'map') return target.items.get(first);
    if (key === 'delete') return items.delete(first);
    if ((key === 'add' && target.kind === 'set') || (key === 'set' && target.kind === 'map')) {
      if (!items.has(first)) {
        if (items.size >= JS_LIMITS.collection) fail(node, 'Limite de elementos da coleção excedido.');
        charge();
      }
      if (target.kind === 'set') target.items.add(first);
      else target.items.set(first, second);
      return target;
    }
    if (key === 'clear') {
      yield* compute(node, Math.max(1, items.size));
      items.clear();
      return undefined;
    }
    if (key === 'forEach') {
      if (!isObject(first) || (first.kind !== 'function' && first.kind !== 'builtin'))
        raise(node, 'TypeError', 'O método espera uma função.');
      for (const [k, value] of items.entries()) {
        yield* compute(node);
        yield* call(node, first, [value, k, target]);
      }
      return undefined;
    }
    if (key === 'keys' || key === 'values' || key === 'entries') {
      charge();
      if (key === 'keys') return { kind: 'iterator', iterator: items.keys() };
      if (key === 'values') return { kind: 'iterator', iterator: items.values() };
      const entries = items.entries();
      return {
        kind: 'iterator',
        iterator: {
          next() {
            const result = entries.next();
            return result.done
              ? { done: true, value: undefined }
              : { done: false, value: packed(node, result.value) };
          },
        },
      };
    }
    return raise(node, 'TypeError', 'Método indisponível para esta coleção.');
  }
  function* stringCall(
    node: Node,
    key: string,
    value: string,
    args: JavaScriptValue[],
  ): Work<JavaScriptValue> {
    const [a, b] = args;
    const first = () => (a === undefined ? undefined : number(a));
    const second = () => (b === undefined ? undefined : number(b));
    yield* compute(node, Math.max(1, Math.ceil(value.length / 16)));
    switch (key) {
      case 'slice':
        return value.slice(first(), second());
      case 'substring':
        return value.substring(first() ?? 0, second());
      case 'includes':
        return value.includes(text(a), second());
      case 'indexOf':
        return value.indexOf(text(a), second());
      case 'startsWith':
        return value.startsWith(text(a), second());
      case 'endsWith':
        return value.endsWith(text(a), second());
      case 'charAt':
        return value.charAt(first() ?? 0);
      case 'charCodeAt':
        return value.charCodeAt(first() ?? 0);
      case 'trim':
        return value.trim();
      case 'toUpperCase':
        return bounded(node, value.toUpperCase());
      case 'toLowerCase':
        return bounded(node, value.toLowerCase());
      case 'concat':
        return bounded(node, value + args.map(text).join(''));
      case 'split': {
        const limit = b === undefined ? 0xffffffff : number(b) >>> 0;
        return packed(
          node,
          a === undefined
            ? limit
              ? [value]
              : []
            : value.split(text(a), Math.min(limit, JS_LIMITS.collection + 1)),
        );
      }
      case 'repeat': {
        const count = Math.trunc(first() ?? 0) || 0;
        if (!Number.isFinite(count) || count < 0 || count * value.length > JS_LIMITS.string)
          raise(node, 'RangeError', 'Repetição de string excede o limite.');
        return value.length ? value.repeat(count) : '';
      }
      default:
        return fail(node, 'Método de string indisponível.');
    }
  }
  function* builtinCall(
    node: Node,
    name: string,
    receiver: JavaScriptValue,
    args: JavaScriptValue[],
    construct: boolean,
  ): Work<JavaScriptValue> {
    const [a, b] = args;
    const [group, method] = name.split('.');
    if (construct && !['Map', 'Set', 'Array', 'Object', 'Error', 'TypeError', 'RangeError'].includes(name))
      raise(node, 'TypeError', 'Construtor indisponível.');
    if (group === 'array' && isObject(receiver) && receiver.kind === 'array')
      return yield* arrayCall(node, method!, receiver, args);
    if ((group === 'map' || group === 'set') && isObject(receiver) && receiver.kind === group)
      return yield* collectionCall(node, receiver, method!, args);
    if (group === 'string' && typeof receiver === 'string')
      return yield* stringCall(node, method!, receiver, args);
    if (name === 'iterator.next' && isObject(receiver) && receiver.kind === 'iterator') {
      const entry = receiver.iterator.next();
      const result = object();
      result.properties.set('done', !!entry.done);
      result.properties.set('value', entry.value);
      charge(3);
      return result;
    }
    if (group && ['array', 'map', 'set', 'string', 'iterator'].includes(group))
      raise(node, 'TypeError', 'Receptor incompatível com o método.');
    if (group === 'Math' && method) {
      const fn = math.get(method);
      if (fn) {
        yield* compute(node, Math.max(1, args.length));
        return fn(...args.map(number));
      }
    }
    if (group === 'Object' && method) {
      if (a == null) raise(node, 'TypeError', 'Objeto esperado.');
      const properties =
        typeof a === 'string'
          ? sequence(Array.from(a.split(''))).properties
          : isObject(a) && (a.kind === 'object' || a.kind === 'array')
            ? a.properties
            : new Map<string, JavaScriptValue>();
      if (method === 'hasOwn')
        return (
          properties.has(text(b)) ||
          (text(b) === 'length' && (typeof a === 'string' || (isObject(a) && a.kind === 'array')))
        );
      const own = keys({ kind: 'object', properties });
      yield* compute(node, Math.max(1, own.length));
      return packed(
        node,
        method === 'keys'
          ? own
          : method === 'values'
            ? own.map((key) => properties.get(key))
            : own.map((key) => packed(node, [key, properties.get(key)])),
      );
    }
    switch (name) {
      case 'print':
      case 'console.log':
      case 'console.warn':
      case 'console.error':
        if (host.feature && !host.feature('print'))
          fail(node, 'O conhecimento de saída de texto ainda está bloqueado.');
        yield* compute(node, Math.max(1, args.length));
        yield* settleWork(node);
        host.print(
          args
            .map((value) => {
              try {
                return text(value);
              } catch {
                return inspectText(value);
              }
            })
            .join(' ')
            .slice(0, JS_LIMITS.string),
        );
        return undefined;
      case 'Boolean':
        return Boolean(a);
      case 'Number':
        return args.length ? number(a) : 0;
      case 'String':
        return args.length ? text(a) : '';
      case 'Number.isNaN':
        return Number.isNaN(a);
      case 'Number.isFinite':
        return Number.isFinite(a);
      case 'Number.isInteger':
        return Number.isInteger(a);
      case 'Number.isSafeInteger':
        return Number.isSafeInteger(a);
      case 'Array.isArray':
        return isObject(a) && a.kind === 'array';
      case 'Array.from': {
        if (b !== undefined && (!isObject(b) || (b.kind !== 'function' && b.kind !== 'builtin')))
          raise(node, 'TypeError', 'O método espera uma função.');
        const items = iterable(node, a);
        yield* compute(node, Math.max(1, items.length));
        if (b === undefined) return packed(node, items);
        for (let i = 0; i < items.length; i++) items[i] = yield* call(node, b, [items[i], i]);
        return packed(node, items);
      }
      case 'Array': {
        if (args.length !== 1 || typeof a !== 'number') return packed(node, args);
        if (!Number.isSafeInteger(a) || a < 0 || a > JS_LIMITS.collection)
          raise(node, 'RangeError', 'Comprimento de array inválido.');
        charge(a + 1);
        const array = sequence();
        array.length = a;
        return array;
      }
      case 'Object':
        if (a == null || isObject(a)) {
          charge();
          return a ?? object();
        }
        return fail(node, 'Objetos wrapper indisponíveis.');
      case 'Error':
      case 'TypeError':
      case 'RangeError':
        charge();
        return errorValue(name, a === undefined ? '' : text(a));
      case 'Map':
      case 'Set': {
        if (!construct) raise(node, 'TypeError', `Use new ${name}().`);
        const items = a == null ? [] : iterable(node, a);
        charge(items.length + 1);
        yield* compute(node, Math.max(1, items.length));
        if (name === 'Set') return { kind: 'set', items: new Set(items) };
        const result = new Map<JavaScriptValue, JavaScriptValue>();
        for (const item of items) {
          if (!isObject(item) || (item.kind !== 'array' && item.kind !== 'object'))
            raise(node, 'TypeError', 'Map espera pares de chave e valor.');
          result.set(item.properties.get('0'), item.properties.get('1'));
        }
        return { kind: 'map', items: result };
      }
    }
    if (!host.isCallable(name)) return raise(node, 'TypeError', 'Função indisponível.');
    try {
      yield* settleWork(node);
      const input = name === 'assert_true' || name === 'assert_false' ? args.map(Boolean) : args;
      const reply = host.call(name, input.map(encodeJavaScript));
      if (meter) {
        meter.instructions++;
        meter.apiCalls++;
        meter.gameplayTicks += reply.ticks;
      }
      yield { ...place(node), ticks: reply.ticks, wait: reply.wait };
      return fromHost(reply.wait ? reply.wait.finish() : reply.value);
    } catch (error) {
      if (error instanceof HostError) fail(node, error.message, 'action');
      throw error;
    }
  }

  function* call(
    node: Node,
    target: JavaScriptValue,
    args: JavaScriptValue[],
    construct = false,
    receiver?: JavaScriptValue,
  ): Work<JavaScriptValue> {
    yield* compute(node);
    if (!isObject(target) || (target.kind !== 'function' && target.kind !== 'builtin'))
      raise(node, 'TypeError', 'Valor não é uma função.');
    if (target.kind === 'builtin') return yield* builtinCall(node, target.name, receiver, args, construct);
    if (construct) fail(node, 'Construtores definidos pelo jogador ainda não estão disponíveis.');
    if (frames.length >= JS_LIMITS.frames) fail(node, 'Limite de profundidade das funções atingido.');
    const fn = target.node;
    if (!host.recursion?.() && frames.some((frame) => frame.scope.resolve('\u0000função')?.value === target))
      fail(node, 'Recursividade ainda não foi adquirida.');
    const env = new Scope(target.scope, true);
    env.bindings.set('\u0000função', { value: target, ready: true, mutable: false });
    if (fn.type === 'FunctionExpression' && fn.id) declare(fn.id, env, false, true, target);
    fn.params.forEach((param, i) => {
      declare(param, env, true);
      initialize(param, env, args[i]);
    });
    const fnName = fn.id?.name ?? '<função>';
    stats.userCalls++;
    const traceArgs: [string, string][] = probe
      ? fn.params.map((param, i) => [
          param.type === 'Identifier' ? param.name : `[${i}]`,
          inspectText(args[i]),
        ])
      : [];
    frames.push({ name: fnName, node: fn, callLine: place(node).line, args: traceArgs, scope: env });
    probe?.enter?.(fnName, place(fn).line);
    try {
      if (fn.body.type !== 'BlockStatement') return yield* expression(fn.body, env);
      hoistVars(fn.body, env);
      const flow = yield* block(fn.body.body, new Scope(env));
      return flow?.kind === 'return' ? flow.value : undefined;
    } catch (error) {
      if (!(error instanceof Raised)) errorStack ??= stack();
      throw error;
    } finally {
      probe?.leave?.(fnName);
      frames.pop();
    }
  }

  const stack = () =>
    frames.map((frame): FrameView => ({
      fn: frame.name,
      line: frame.node ? place(frame.node).line : 0,
      callLine: frame.callLine,
      args: [...frame.args],
    }));
  const scopeValues = (frame: Frame) => {
    const values = new Map<string, JavaScriptValue>();
    for (let scope: Scope | undefined = frame.scope; scope; scope = scope.parent)
      for (const [name, cell] of scope.bindings)
        if (cell.ready && name[0] !== '\u0000' && !values.has(name)) values.set(name, cell.value);
    return [...values].slice(0, 60);
  };
  function* script() {
    hoistVars(program, global);
    yield* block(program.body as Statement[], global);
    yield* settleWork(program);
  }
  const generator = script();
  let cancelled = false;
  let finished = false;
  function releaseReferences() {
    frames.length = 0;
    global.bindings.clear();
    enumCache.clear();
    functions.clear();
    intrinsicNamespaces.clear();
    allocated = 0;
    probe = null;
  }
  return {
    stats,
    next() {
      if (cancelled || finished) return { done: true, value: undefined };
      try {
        const step = generator.next();
        if (step.done) {
          finished = true;
          return { done: true, value: undefined };
        }
        return step;
      } catch (error) {
        finished = true;
        const node = frames.at(-1)?.node ?? program;
        errorStack ??= stack();
        releaseReferences();
        if (error instanceof Raised) {
          const value = error.value;
          const message =
            isObject(value) && value.kind === 'object' && typeof value.properties.get('message') === 'string'
              ? String(value.properties.get('message'))
              : inspectText(value);
          fail(error.node, message);
        }
        if (error instanceof HostError) fail(node, error.message);
        throw error;
      }
    },
    cancel() {
      if (cancelled) return;
      cancelled = true;
      probe = null;
      // O retorno fecha o gerador suspenso sem despachar o finally do jogador.
      generator.return(undefined);
      releaseReferences();
    },
    setMeter(value) {
      meter = value;
    },
    setProbe(value) {
      probe = value;
    },
    stack,
    errorStack: () => errorStack ?? stack(),
    depth: () => frames.length,
    callNames: () => frames.map((frame) => frame.name),
    frameValues(index) {
      return frames[index] && scopeValues(frames[index]);
    },
    inspect() {
      return frames.map((frame, i) => ({
        name: i === 0 ? 'GLOBAL' : `LOCAL: ${frame.name}`,
        vars: scopeValues(frame)
          .slice(0, 40)
          .map(([key, value]) => [key, inspectText(value)]),
      }));
    },
    observe(expr, budget) {
      if (!frames.length) throw new HostError('Execução JavaScript encerrada.');
      const saved = observation;
      const memory = allocated;
      observation = budget;
      try {
        const result = expression(expr, frames.at(-1)!.scope).next();
        if (!result.done) fail(expr, 'A expressão observacional tentou executar uma ação.');
        return result.value;
      } catch (error) {
        if (error instanceof Raised) throw new HostError(inspectText(error.value));
        throw error;
      } finally {
        observation = saved;
        allocated = memory;
      }
    },
    result(name) {
      const value = global.bindings.get(name)?.value;
      return value === undefined ? undefined : encodeJavaScript(value);
    },
    storedPositions() {
      const found = new Set<string>();
      const add = (value: JavaScriptValue) => {
        if (isObject(value) && value.kind === 'array' && value.length === 2) {
          const x = value.properties.get('0'),
            y = value.properties.get('1');
          if (typeof x === 'number' && typeof y === 'number') found.add(`${x},${y}`);
        }
      };
      for (const frame of frames)
        for (const [, value] of scopeValues(frame)) {
          if (!isObject(value)) continue;
          if (value.kind === 'array' || value.kind === 'object')
            for (const item of value.properties.values()) add(item);
          if (value.kind === 'set') for (const item of value.items) add(item);
          if (value.kind === 'map') for (const item of value.items.keys()) add(item);
        }
      return found;
    },
  };
}
