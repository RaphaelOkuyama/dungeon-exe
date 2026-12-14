import { BOUNDARY_LIMITS, type BoundaryValue } from '../boundaryValue';
import {
  HostError,
  type ExecutionMeter,
  type FrameView,
  type Probe,
  type RuntimeExecution,
  type RuntimeHost,
  type ValueNode,
} from '../runtime';
import type { CallRef, FieldRef, JavaModel, MethodRef } from './compiler';
import {
  constructNative,
  displayCollection,
  hashOf,
  invokeNative,
  type NativeContext,
} from './libraryRuntime';
import {
  convertNumber,
  floatingLiteral,
  integerLiteral,
  integral,
  numeric,
  numericOperation,
  primitive,
  promoted,
  quotedLiteral,
  unaryType,
  type Num,
} from './numbers';
import {
  JAVA_LIMITS,
  reject,
  type Expression,
  type JavaClass,
  type JavaField,
  type JavaType,
  type Site,
  type Statement,
  type Variable,
} from './syntax';
import {
  aliases,
  boxes,
  canonicalType,
  collectionFamily,
  elementOf,
  rawType,
  referenceAssignable,
  typeArguments,
  unbox,
  unboxed,
} from './typesystem';
import {
  equalsValue,
  javaText,
  nativeScalar,
  reference,
  string,
  throwableText,
  type JavaArray,
  type JavaNative,
  type JavaObject,
  type JavaReference,
  type JavaScalar,
  type JavaString,
  type JavaValue,
  type JavaWork,
} from './values';

export type JavaHost = RuntimeHost<BoundaryValue | undefined> & { feature?(name: string): boolean };
export interface JavaExecution extends RuntimeExecution<BoundaryValue | undefined> {
  readonly stats: { userCalls: number };
  result(name: string): BoundaryValue | undefined;
  storedPositions(): Set<string>;
  frameValues(index: number): [string, ValueNode][] | undefined;
  observe(node: Expression, budget: number): JavaValue;
}

type Scope = Map<Variable, JavaValue>;
interface Frame {
  ref: MethodRef;
  receiver: JavaObject | null;
  scopes: Scope[];
  callLine: number;
  site: Site;
  args: [string, string][];
}
type Flow = undefined | { kind: 'return'; value: JavaValue } | { kind: 'break' | 'continue' };

class Thrown {
  constructor(readonly value: JavaReference) {}
}

const defaultValue = (type: JavaType): JavaValue =>
  type === 'boolean' ? false : type === 'long' ? 0n : numeric(type) ? 0 : null;
const shift = new Set(['<<', '>>', '>>>']);
const compare = new Set(['==', '!=', '<', '<=', '>', '>=']);
const aliasesFromHost = Object.fromEntries(Object.entries(aliases).map(([key, value]) => [value, key]));

const uncaught = (value: JavaReference): string => {
  const message = value.kind === 'exception' || value.kind === 'object' ? value.message?.value : undefined;
  const text: string = message ? `${rawType(value.type)}: ${message}` : rawType(value.type);
  return value.kind === 'exception' && value.cause ? `${text} (causa: ${uncaught(value.cause)})` : text;
};

function sizeOf(value: JavaReference) {
  if ('items' in value) return value.items.length;
  if (value.kind === 'map') return value.entries.length;
  return value.kind === 'object' ? value.fields.size : 0;
}

/** Só o resumo de uma linha, sem montar a árvore de filhos. */
const inspectText = (value: JavaValue, type?: JavaType) => inspectJava(value, type, 0, undefined, false).text;

export function inspectJava(
  value: JavaValue,
  type: JavaType = reference(value) ? value.type : typeof value,
  level = 0,
  seen = new Set<JavaReference>(),
  deep = true,
): ValueNode {
  if (value === null) return { type, text: 'null' };
  if (!reference(value)) return { type, text: javaText(value, type) };
  if (value.kind === 'string')
    return { type: value.type, text: JSON.stringify(value.value.slice(0, 120)), size: value.value.length };
  if (value.kind === 'box') return { type: value.type, text: javaText(value.scalar, unboxed(value.type)) };
  if (value.kind === 'enum') return { type: value.type, text: `${value.type}.${value.name}` };
  if (value.kind === 'exception')
    return { type: value.type, text: `${value.type}: ${value.message?.value ?? ''}` };
  if (value.kind === 'lambda') return { type: value.type, text: `lambda ${value.type}` };
  if (value.kind === 'entry')
    return { type: value.type, text: value.pair.map((item) => inspectJava(item).text).join('=') };
  if (value.kind === 'builder')
    return { type: value.type, text: JSON.stringify(value.text.slice(0, 120)), size: value.text.length };
  if (seen.has(value)) return { type, text: `<ciclo ${type}>`, cycle: true };
  if (level >= 3) return { type, text: `<${value.type}>`, truncated: true };
  if (!deep) return { type: value.type, text: `${value.type} (${sizeOf(value)})` };
  const next = new Set(seen).add(value);
  let fields: [string, JavaValue, JavaType | undefined][];
  if ('items' in value)
    fields = value.items.slice(0, 20).map((item, i) => [String(i), item, elementOf(value.type)]);
  else if (value.kind === 'object')
    fields = [...value.fields].slice(0, 20).map(([key, item]) => [key.name, item, key.type]);
  else if (value.kind === 'map')
    fields = value.entries.slice(0, 20).map(([key, item]) => [javaText(key, 'Object'), item, undefined]);
  else fields = [];
  const size = sizeOf(value);
  return {
    type: value.type,
    text: `${value.type} (${size})`,
    size,
    children: fields.map(([name, item, kind]) => [name, inspectJava(item, kind, level + 1, next)]),
    ...(size > fields.length ? { truncated: true } : {}),
  };
}

export function executeJava(model: JavaModel, host: JavaHost, initialMeter?: ExecutionMeter): JavaExecution {
  let meter = initialMeter,
    probe: Probe | null = null,
    errorStack: FrameView[] | undefined;
  let pending = 0,
    allocated = 0,
    current: Site = model.entry.method,
    stopped = false;
  const stats = { userCalls: 0 };
  const frames: Frame[] = [];
  const statics = new Map<JavaField, JavaValue>(),
    classesStarted = new Set<JavaType>(),
    classesFailed = new Set<JavaType>();
  const intern = new Map<string, JavaString>(),
    enumCache = new Map<string, JavaReference>();
  const boxed = new Map<string, JavaNative>();
  const identities = new WeakMap<JavaReference, number>();
  const specials = new Map<string, MethodRef | null>();
  let nextIdentity = 1;

  // Os nomes de tipo vêm do programa: poucos, repetidos em todo acesso a campo e chamada.
  const memo = (derive: (type: JavaType) => JavaType) => {
    const known = new Map<JavaType, JavaType>();
    return (type: JavaType) => {
      let found = known.get(type);
      if (found === undefined) known.set(type, (found = derive(type)));
      return found;
    };
  };
  const raw = memo(rawType);
  const canonical = memo(canonicalType);

  function allocate(count: number) {
    allocated += count;
    if (allocated <= JAVA_LIMITS.allocations) return;
    const seen = new Set<JavaReference>();
    const live = [...statics.values(), ...intern.values(), ...enumCache.values(), ...boxed.values()];
    for (const frame of frames) {
      live.push(frame.receiver);
      for (const scope of frame.scopes) for (const value of scope.values()) live.push(value);
    }
    let size = 0;
    while (live.length) {
      const value = live.pop()!;
      if (!reference(value) || seen.has(value)) continue;
      seen.add(value);
      size++;
      if ('items' in value) {
        size += value.items.length;
        live.push(...value.items);
      } else if (value.kind === 'object') {
        size += value.fields.size;
        live.push(...value.fields.values());
      } else if (value.kind === 'map') {
        size += value.entries.length * 2;
        for (const [key, item] of value.entries) live.push(key, item);
      } else if (value.kind === 'entry') live.push(...value.pair);
      else if (value.kind === 'lambda') {
        live.push(value.receiver);
        for (const scope of value.scopes) live.push(...scope.values());
      } else if (value.kind === 'string') size += Math.ceil(value.value.length / 16);
      else if (value.kind === 'builder') size += Math.ceil(value.text.length / 16);
      if (size > JAVA_LIMITS.allocations / 2) throw new HostError('Orçamento de memória Java excedido.');
    }
    allocated = size + count;
  }

  /** Acumula unidades e devolve o passo quando completam ticks; evita criar um gerador por nó. */
  function charge(units: number) {
    pending += units;
    if (pending < 4) return null;
    const ticks = Math.floor(pending / 4);
    pending %= 4;
    if (meter) {
      // Mesma unidade dos outros runtimes: uma instrução por passo entregue ao agendador.
      meter.instructions++;
      meter.computeTicks += ticks;
    }
    return { line: current.line, column: current.column, ticks };
  }

  function* work(units: number): JavaWork<void> {
    const step = charge(units);
    if (step) yield step;
  }

  function* flush(): JavaWork<void> {
    if (!pending) return;
    pending = 0;
    if (meter) {
      meter.instructions++;
      meter.computeTicks++;
    }
    yield { line: current.line, column: current.column, ticks: 1 };
  }

  function makeString(text: string): JavaString {
    if (text.length > JAVA_LIMITS.text) throw new HostError('Texto Java excede o limite.');
    allocate(1 + Math.ceil(text.length / 16));
    return string(text);
  }

  function internString(text: string): JavaString {
    const found = intern.get(text);
    if (found) return found;
    const value = makeString(text);
    intern.set(text, value);
    return value;
  }

  function makeArray(type: JavaType, items: JavaValue[]): JavaArray {
    if (items.length > JAVA_LIMITS.collection) throw new HostError('Array Java excede o limite de coleção.');
    allocate(items.length + 1);
    return { kind: 'array', type, items };
  }

  function raise(type: JavaType, message: string): never {
    throw new Thrown({ kind: 'exception', type, message: makeString(message) });
  }

  function box(type: JavaType, scalar: JavaValue, cache = true): JavaNative {
    const small =
      typeof scalar === 'boolean' ||
      ((typeof scalar === 'number' || typeof scalar === 'bigint') &&
        !['Float', 'Double'].includes(type) &&
        scalar >= (type === 'Character' ? 0 : -128) &&
        scalar <= 127);
    const key = `${type}:${String(scalar)}`;
    if (cache && small && boxed.has(key)) return boxed.get(key)!;
    allocate(1);
    const value: JavaNative = { kind: 'box', type, scalar };
    if (cache && small) boxed.set(key, value);
    return value;
  }

  function convert(value: JavaValue, from: JavaType, to: JavaType): JavaValue {
    if (from === to || to === 'void') return value;
    if (primitive(to)) {
      if (value === null) return raise('NullPointerException', 'Conversão de uma referência nula.');
      const scalar = nativeScalar(value);
      if (to === 'boolean') {
        if (typeof scalar !== 'boolean') return raise('ClassCastException', 'Esperado boolean.');
        return scalar;
      }
      if (typeof scalar !== 'bigint' && typeof scalar !== 'number')
        return raise('ClassCastException', `Esperado ${to}.`);
      const origin = reference(value) && value.kind === 'box' ? unboxed(value.type) : unboxed(from);
      return convertNumber(scalar, origin, to);
    }
    if (primitive(from) && boxes[from]) {
      const scalar = unbox.get(to);
      return scalar ? box(to, convert(value, from, scalar)) : box(boxes[from], value);
    }
    return value;
  }

  function enumValue(type: JavaType, name: string): JavaReference {
    const key = `${type}.${name}`;
    const known = enumCache.get(key);
    if (known) return known;
    allocate(1);
    const entry: JavaReference = { kind: 'enum', type, name };
    enumCache.set(key, entry);
    return entry;
  }

  function constant(value: JavaScalar, type: JavaType): JavaValue {
    if (type === 'String' && typeof value === 'string') return internString(value);
    const wrapper = unbox.get(type);
    if (wrapper && typeof value !== 'string') return box(type, convert(value, wrapper, wrapper));
    if (typeof value === 'string') return makeString(value);
    return value;
  }

  function wireOut(
    value: JavaValue,
    type: JavaType,
    count = { n: 0 },
    active = new Set<JavaReference>(),
    depth = 0,
  ): BoundaryValue {
    if (++count.n > BOUNDARY_LIMITS.nodes || depth > BOUNDARY_LIMITS.depth)
      throw new HostError('Valor Java excede a fronteira.');
    if (typeof value === 'boolean' || value === null) return value;
    if (typeof value === 'bigint') {
      const number = Number(value);
      if (!Number.isSafeInteger(number))
        throw new HostError('long fora do intervalo exato aceito pela API do jogo.');
      return number;
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new HostError('A API do jogo exige um número finito.');
      if (type === 'char') return String.fromCharCode(value);
      return type === 'float' || type === 'double' ? { kind: 'float', value } : value;
    }
    if (value.kind === 'string') return value.value;
    if (value.kind === 'enum') {
      const namespace = aliases[value.type] ?? value.type;
      return { kind: 'enum', namespace, name: value.name };
    }
    if (value.kind === 'box') return wireOut(value.scalar, unboxed(value.type), count, active, depth + 1);
    if (active.has(value)) throw new HostError('Referência cíclica não pode atravessar a API do jogo.');
    active.add(value);
    try {
      const args = typeArguments(value.type);
      const encode = (item: JavaValue, kind: JavaType = 'Object') =>
        wireOut(item, kind, count, active, depth + 1);
      if ('items' in value) {
        const element = elementOf(value.type) ?? args[0];
        return {
          kind: value.kind === 'set' ? 'set' : 'list',
          items: value.items.map((item) => encode(item, element)),
        };
      }
      if (value.kind === 'map')
        return {
          kind: 'map',
          items: value.entries.map(([key, item]) => [encode(key, args[0]), encode(item, args[1])]),
        };
      throw new HostError(`Objetos Java ${value.type} não atravessam a API do jogo.`);
    } finally {
      active.delete(value);
    }
  }

  function wireIn(value: BoundaryValue | undefined, type: JavaType, depth = 0): JavaValue {
    if (depth > BOUNDARY_LIMITS.depth)
      throw new HostError('Resposta da API excede a profundidade permitida.');
    if (type === 'void' || value == null) return null;
    if (typeof value === 'boolean')
      return type === 'Object' || type === 'Boolean' ? box('Boolean', value) : value;
    if (typeof value === 'string') {
      if (type === 'char') return value.charCodeAt(0);
      if (type === 'String' || type === 'Object') return makeString(value);
      return enumValue(type, value);
    }
    if (typeof value === 'number' || value.kind === 'float') {
      const n = typeof value === 'number' ? value : value.value;
      const origin =
        typeof value === 'number' ? (n >= -2147483648 && n <= 2147483647 ? 'int' : 'long') : 'double';
      if (numeric(type)) return convertNumber(n, origin, type);
      const requested = unbox.get(type) ?? origin;
      return box(boxes[requested] ?? 'Double', convertNumber(n, origin, requested));
    }
    if (value.kind === 'enum')
      return enumValue(aliasesFromHost[value.namespace] ?? value.namespace, value.name);
    const args = typeArguments(type);
    const decode = (item: BoundaryValue, kind = 'Object') => wireIn(item, kind, depth + 1);
    if (value.kind === 'map') {
      allocate(value.items.length * 2 + 1);
      return {
        kind: 'map',
        type: type === 'Object' ? 'LinkedHashMap<Object,Object>' : type,
        entries: value.items.map(([key, item]) => [decode(key, args[0]), decode(item, args[1])]),
      };
    }
    if (value.kind === 'coordinate') return makeArray('int[]', [value.x, value.y]);
    const component = elementOf(type);
    const items = value.items.map((item) => decode(item, component ?? args[0]));
    if (component || (type === 'Object' && value.kind === 'tuple'))
      return makeArray(component ? type : 'Object[]', items);
    allocate(items.length + 1);
    const family = collectionFamily(type);
    const kind = family === 'queue' ? 'queue' : family === 'set' || value.kind === 'set' ? 'set' : 'list';
    return {
      kind,
      type: type === 'Object' ? (kind === 'set' ? 'HashSet<Object>' : 'ArrayList<Object>') : type,
      items,
    };
  }

  function* print(value: JavaValue, type: JavaType): JavaWork<void> {
    if (host.feature && !host.feature('print'))
      throw new HostError('O conhecimento de saída de texto está bloqueado.');
    const text = yield* toText(value, type);
    yield* flush();
    host.print(text);
    if (meter) {
      meter.instructions++;
      meter.computeTicks++;
    }
    yield { line: current.line, column: current.column, ticks: 1 };
  }

  function* toText(value: JavaValue, type: JavaType): JavaWork<string> {
    if (!reference(value)) return javaText(value, type);
    switch (value.kind) {
      case 'object': {
        const method = special(value.type, 'toString', 0);
        if (method) return javaText(yield* invoke(method, value, []), 'String');
        if (value.message !== undefined) return throwableText(raw(value.type), value.message, false);
        return `${raw(value.type)}@${(yield* hashOf(native, value)).toString(16)}`;
      }
      case 'box':
        return javaText(value.scalar, unboxed(value.type));
      case 'list':
      case 'set':
      case 'queue':
      case 'map':
      case 'entry':
        return yield* displayCollection(native, value);
      case 'array':
        if (value.type === 'char[]' && type === 'char[]') {
          yield* work(value.items.length);
          return value.items.map((item) => String.fromCharCode(Number(item))).join('');
        }
        return `${value.type}@${identity(value).toString(16)}`;
      case 'lambda':
        return `${value.type}@${identity(value).toString(16)}`;
      default:
        return javaText(value, type);
    }
  }

  /** Identidade determinística: a ordem do primeiro hash pedido, nunca um endereço. */
  function identity(value: JavaReference) {
    const known = identities.get(value);
    if (known !== undefined) return known;
    identities.set(value, nextIdentity);
    return nextIdentity++;
  }

  /** Método que a biblioteca chama em objetos do jogador (equals, hashCode, compareTo…). */
  function special(type: JavaType, name: string, arity: number): MethodRef | null {
    const key = `${type}.${name}`;
    let method = specials.get(key);
    if (method === undefined) {
      method =
        model
          .methods(type, name)
          .find(
            (ref) =>
              ref.params.length === arity &&
              !!ref.method.body &&
              (name !== 'equals' || ref.params[0] === 'Object'),
          ) ?? null;
      specials.set(key, method);
    }
    return method;
  }

  function* equal(a: JavaValue, b: JavaValue): JavaWork<boolean> {
    const method = reference(a) && a.kind === 'object' ? special(a.type, 'equals', 1) : null;
    return method ? Boolean(yield* invoke(method, a as JavaObject, [b])) : equalsValue(a, b);
  }

  function* userHash(value: JavaReference): JavaWork<number | undefined> {
    const method = value.kind === 'object' ? special(value.type, 'hashCode', 0) : null;
    return method ? Number(yield* invoke(method, value as JavaObject, [])) : undefined;
  }

  function* compareValues(comparator: JavaValue, a: JavaValue, b: JavaValue): JavaWork<number> {
    if (reference(comparator) && comparator.kind === 'lambda')
      return Number(yield* callLambda(comparator, [a, b]));
    if (reference(comparator) && comparator.kind === 'object') {
      const method = special(comparator.type, 'compare', 2);
      if (method) return Number(yield* invoke(method, comparator, [a, b]));
    }
    if (reference(a) && a.kind === 'object') {
      const method = special(a.type, 'compareTo', 1);
      if (method) return Number(yield* invoke(method, a, [b]));
    }
    if (a === null || b === null) return raise('NullPointerException', 'Comparação natural com null.');
    if (reference(a) && reference(b) && a.kind === 'string' && b.kind === 'string')
      return a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
    const left = nativeScalar(a),
      right = nativeScalar(b);
    if (typeof left === 'number' && typeof right === 'number') {
      if (Number.isNaN(left) || Number.isNaN(right))
        return Number(Number.isNaN(left)) - Number(Number.isNaN(right));
      if (left === 0 && right === 0) return Number(Object.is(right, -0)) - Number(Object.is(left, -0));
      return left < right ? -1 : left > right ? 1 : 0;
    }
    if (typeof left === 'bigint' && typeof right === 'bigint')
      return left < right ? -1 : left > right ? 1 : 0;
    if (typeof left === 'boolean' && typeof right === 'boolean') return Number(left) - Number(right);
    return raise('ClassCastException', 'Valores sem ordem natural comum.');
  }

  const native: NativeContext = {
    allocate,
    work,
    raise,
    makeString,
    makeArray,
    print,
    compare: compareValues,
    equals: equal,
    text: toText,
    box,
    hash: userHash,
    identity,
    intern: internString,
    canStore: (type, value) => reference(value) && referenceAssignable(raw(value.type), type, model.parents),
  };

  function number(value: JavaValue, source: JavaType, type: JavaType) {
    return convert(value, source, type) as Num;
  }
  function truth(value: JavaValue, source: JavaType) {
    return convert(value, source, 'boolean') === true;
  }
  function getType(node: Expression) {
    return model.types.get(node)!;
  }
  function* operation(
    op: string,
    left: JavaValue,
    right: JavaValue,
    a: JavaType,
    b: JavaType,
  ): JavaWork<JavaValue> {
    if (op === '+' && (a === 'String' || b === 'String'))
      return makeString((yield* toText(left, a)) + (yield* toText(right, b)));
    return arithmetic(op, left, right, a, b);
  }

  function arithmetic(op: string, left: JavaValue, right: JavaValue, a: JavaType, b: JavaType): JavaValue {
    const tA = unboxed(a),
      tB = unboxed(b),
      equality = op === '==' || op === '!=';
    if (equality && !primitive(a) && !primitive(b)) return op === '==' ? left === right : left !== right;
    if (tA === 'boolean' && tB === 'boolean') {
      const x = truth(left, a),
        y = truth(right, b);
      if (op === '==' || op === '!=') return op === '==' ? x === y : x !== y;
      if (op === '&') return x && y;
      if (op === '|') return x || y;
      return x !== y;
    }
    const calculation = shift.has(op) ? unaryType(tA) : promoted(tA, tB);
    const x = number(left, a, calculation);
    const y = number(right, b, shift.has(op) ? unaryType(tB) : calculation);
    if ((op === '/' || op === '%') && integral(calculation) && (y === 0 || y === 0n))
      return raise('ArithmeticException', '/ by zero');
    return numericOperation(
      op,
      x,
      calculation === 'int' && typeof y === 'bigint' ? Number(y & 31n) : y,
      calculation,
    );
  }

  function* classInit(type: JavaType, frame: Frame): JavaWork<void> {
    if (classesStarted.has(type) && !classesFailed.size) return;
    const cls = model.classes.get(raw(type));
    if (!cls) return;
    if (classesFailed.has(cls.name)) raise('NoClassDefFoundError', `Could not initialize class ${cls.name}`);
    if (classesStarted.has(cls.name)) return;
    classesStarted.add(cls.name);
    try {
      yield* staticFields(cls, frame);
    } catch (error) {
      if (!(error instanceof Thrown)) throw error;
      classesFailed.add(cls.name);
      if (referenceAssignable(raw(error.value.type), 'Error', model.parents)) throw error;
      allocate(1);
      throw new Thrown({
        kind: 'exception',
        type: 'ExceptionInInitializerError',
        message: null,
        cause: error.value,
      });
    }
  }

  function* staticFields(cls: JavaClass, frame: Frame): JavaWork<void> {
    if (cls.parent) yield* classInit(canonical(cls.parent), frame);
    const fields = cls.members.filter(
      (node): node is JavaField => node.kind === 'field' && node.modifiers.includes('static'),
    );
    for (const item of fields) statics.set(item, defaultValue(canonical(item.type)));
    for (const item of fields)
      if (item.init) {
        const value = yield* expression(item.init, frame);
        statics.set(item, convert(value, getType(item.init), canonical(item.type)));
      }
  }

  function fieldSlot(ref: FieldRef, receiver: JavaValue): Map<JavaField, JavaValue> {
    if (ref.field.modifiers.includes('static')) return statics;
    if (receiver === null) return raise('NullPointerException', `Campo ${ref.field.name} em null.`);
    if (!reference(receiver) || receiver.kind !== 'object')
      return raise('ClassCastException', 'Campo exige um objeto do jogador.');
    return receiver.fields;
  }

  function lookupLocal(variable: Variable, frame: Frame) {
    for (let i = frame.scopes.length - 1; i >= 0; i--)
      if (frame.scopes[i]!.has(variable)) return frame.scopes[i]!;
    return frame.scopes.at(-1)!;
  }

  function checkIndex(object: JavaValue, index: number): JavaArray {
    if (object === null) return raise('NullPointerException', 'Acesso a um array nulo.');
    if (!reference(object) || object.kind !== 'array')
      return raise('ClassCastException', 'Acesso exige array.');
    if (index < 0 || index >= object.items.length)
      return raise(
        'ArrayIndexOutOfBoundsException',
        `Índice ${index} fora do array de tamanho ${object.items.length}.`,
      );
    return object;
  }

  /** `owner`: classe de um campo static, iniciada no primeiro acesso e não ao calcular o endereço. */
  type Address = { owner?: string; get(): JavaValue; set(value: JavaValue): void };
  function* address(node: Expression, frame: Frame): JavaWork<Address> {
    if (node.kind === 'index') {
      const object = yield* expression(node.object, frame);
      const index = Number(number(yield* expression(node.index, frame), getType(node.index), 'int'));
      return {
        get: () => checkIndex(object, index).items[index]!,
        set(value) {
          const array = checkIndex(object, index),
            type = elementOf(array.type)!;
          if (
            reference(value) &&
            !referenceAssignable(value.kind === 'array' ? value.type : raw(value.type), type, model.parents)
          )
            raise('ArrayStoreException', value.type);
          array.items[index] = value;
        },
      };
    }
    const ref = model.values.get(node);
    if (ref?.kind === 'local') {
      const slot = lookupLocal(ref.variable, frame);
      return {
        get: () => slot.get(ref.variable) ?? null,
        set: (value) => void slot.set(ref.variable, value),
      };
    }
    if (ref?.kind === 'field') {
      const receiver = node.kind === 'member' ? yield* expression(node.object, frame) : frame.receiver;
      return {
        owner: ref.field.modifiers.includes('static') ? ref.owner.name : undefined,
        get: () => fieldSlot(ref, receiver).get(ref.field) ?? defaultValue(ref.type),
        set: (value) => void fieldSlot(ref, receiver).set(ref.field, value),
      };
    }
    return reject(node, 'Destino de escrita Java inválido.', 'internal');
  }

  function* expression(node: Expression, frame: Frame): JavaWork<JavaValue> {
    current = node;
    const step = charge(1);
    if (step) yield step;
    const type = getType(node);
    if (model.constants.has(node)) return constant(model.constants.get(node)!, type);
    if (node.kind === 'name' || node.kind === 'member') {
      const ref = model.values.get(node);
      switch (ref?.kind) {
        case 'enum':
          return enumValue(ref.type, ref.name);
        case 'constant':
          return constant(ref.value, ref.type);
        case 'class':
          return null;
        case 'this':
        case 'super':
          return frame.receiver;
        case 'console':
          return { kind: 'stream', type: 'PrintStream' };
        case 'length': {
          if (node.kind !== 'member') return reject(node, 'Comprimento Java inválido.', 'internal');
          const value = yield* expression(node.object, frame);
          if (value === null) return raise('NullPointerException', 'Comprimento de array nulo.');
          return reference(value) && value.kind === 'array' ? value.items.length : 0;
        }
        case 'local':
          return lookupLocal(ref.variable, frame).get(ref.variable) ?? null;
        case 'field': {
          const receiver = node.kind === 'member' ? yield* expression(node.object, frame) : frame.receiver;
          if (ref.field.modifiers.includes('static')) yield* classInit(ref.owner.name, frame);
          return fieldSlot(ref, receiver).get(ref.field) ?? defaultValue(ref.type);
        }
      }
    }
    switch (node.kind) {
      case 'lambda': {
        allocate(1);
        return {
          kind: 'lambda',
          type,
          ref: model.lambdas.get(node)!,
          receiver: frame.receiver,
          scopes: [...frame.scopes],
        };
      }
      case 'index': {
        const object = yield* expression(node.object, frame);
        const index = Number(number(yield* expression(node.index, frame), getType(node.index), 'int'));
        return checkIndex(object, index).items[index]!;
      }
      case 'arrayInit': {
        const child = elementOf(type)!;
        const items: JavaValue[] = [];
        for (const item of node.items)
          items.push(convert(yield* expression(item, frame), getType(item), child));
        return makeArray(type, items);
      }
      case 'newArray': {
        if (node.init) return yield* expression(node.init, frame);
        const sizes: (number | null)[] = [];
        for (const size of node.sizes)
          sizes.push(size ? Number(number(yield* expression(size, frame), getType(size), 'int')) : null);
        if (sizes.some((size) => size !== null && size < 0))
          return raise('NegativeArraySizeException', 'Dimensão de array negativa.');
        let total = 0,
          layer = 1;
        for (const size of sizes) {
          if (size === null) break;
          total += layer * (size + 1);
          layer *= size;
          if (size > JAVA_LIMITS.collection || total > JAVA_LIMITS.allocations / 2)
            throw new HostError('Array Java excede o orçamento de memória.');
        }
        function* build(kind: JavaType, depth: number): JavaWork<JavaValue> {
          const n = sizes[depth];
          if (n === null || n === undefined) return defaultValue(kind);
          const child = elementOf(kind)!;
          yield* work(n + 1);
          const items: JavaValue[] = [];
          for (let i = 0; i < n; i++) items.push(yield* build(child, depth + 1));
          return makeArray(kind, items);
        }
        return yield* build(type, 0);
      }
      case 'conditional': {
        const branch = truth(yield* expression(node.test, frame), getType(node.test)) ? node.yes : node.no;
        return convert(yield* expression(branch, frame), getType(branch), type);
      }
      case 'cast': {
        const value = yield* expression(node.value, frame),
          from = getType(node.value);
        if (
          !primitive(from) &&
          !primitive(type) &&
          reference(value) &&
          !referenceAssignable(raw(value.type), raw(type), model.parents)
        )
          return raise('ClassCastException', `${value.type} não é ${type}.`);
        if (unbox.has(type) && reference(value) && value.type !== type)
          return raise('ClassCastException', `${value.type} não é ${type}.`);
        return convert(value, from, type);
      }
      case 'instanceof': {
        const value = yield* expression(node.value, frame);
        return reference(value) && referenceAssignable(raw(value.type), canonical(node.type), model.parents);
      }
      case 'unary': {
        const t = getType(node.value);
        if (node.op === '!') return !truth(yield* expression(node.value, frame), t);
        const promotedType = unaryType(unboxed(t));
        if (node.op === '++' || node.op === '--') {
          const slot = yield* address(node.value, frame);
          if (slot.owner) yield* classInit(slot.owner, frame);
          const prior = slot.get();
          const old = number(prior, t, promotedType);
          const result = numericOperation(
            node.op === '++' ? '+' : '-',
            old,
            promotedType === 'long' ? 1n : 1,
            promotedType,
          ) as Num;
          const saved = convert(result, promotedType, t);
          slot.set(saved);
          return node.postfix ? prior : saved;
        }
        const value = number(yield* expression(node.value, frame), t, promotedType);
        return convertNumber(
          node.op === '-' ? -value : node.op === '~' ? ~value : value,
          promotedType,
          promotedType,
        );
      }
      case 'binary': {
        const left = yield* expression(node.left, frame),
          a = getType(node.left),
          b = getType(node.right);
        if (node.op === '&&') return truth(left, a) && truth(yield* expression(node.right, frame), b);
        if (node.op === '||') return truth(left, a) || truth(yield* expression(node.right, frame), b);
        const right = yield* expression(node.right, frame);
        return type === 'String'
          ? yield* operation(node.op, left, right, a, b)
          : arithmetic(node.op, left, right, a, b);
      }
      case 'assign': {
        const target = yield* address(node.left, frame);
        const a = getType(node.left),
          b = getType(node.right);
        let result: JavaValue;
        if (node.op === '=') result = convert(yield* expression(node.right, frame), b, a);
        else {
          if (target.owner) yield* classInit(target.owner, frame);
          const prior = target.get();
          const op = node.op.slice(0, -1),
            r = yield* expression(node.right, frame);
          const raw = yield* operation(op, prior, r, a, b);
          const calc =
            a === 'String'
              ? 'String'
              : typeof raw === 'boolean'
                ? 'boolean'
                : shift.has(op)
                  ? unaryType(unboxed(a))
                  : promoted(unboxed(a), unboxed(b));
          result = convert(raw, calc, a);
        }
        if (target.owner) yield* classInit(target.owner, frame);
        target.set(result);
        return result;
      }
      case 'call':
      case 'new': {
        const ref = model.calls.get(node)!;
        if (node.kind === 'new') yield* classInit(type, frame);
        const receiver =
          node.kind === 'call' && node.callee.kind === 'member'
            ? yield* expression(node.callee.object, frame)
            : frame.receiver;
        const args: JavaValue[] = [];
        for (const [i, arg] of node.args.entries()) {
          const wanted = ref.params[Math.min(i, ref.params.length - 1)]!;
          const received = yield* expression(arg, frame);
          args.push(convert(received, getType(arg), wanted));
        }
        if (ref.kind === 'method' && ref.varargs) {
          const rest = args.splice(ref.params.length - 1);
          args.push(makeArray(`${ref.params.at(-1)}[]`, rest));
        }
        if (ref.kind === 'host') return yield* hostCall(node, ref, args);
        if (ref.kind === 'native') {
          if (ref.name === '<super>') {
            const message = args[0] ?? null;
            if (frame.receiver)
              frame.receiver.message = reference(message) && message.kind === 'string' ? message : null;
            return null;
          }
          if (ref.static && ref.name === 'values')
            return makeArray(
              ref.result,
              model.enums.get(ref.owner)!.map((name) => enumValue(ref.owner, name)),
            );
          if (node.kind === 'new') return yield* constructNative(native, ref.owner, args, ref.params);
          if (!ref.static && receiver === null)
            return raise('NullPointerException', `${ref.name}() em null.`);
          return yield* invokeNative(native, ref.owner, ref.name, receiver, args, ref.params, ref.result);
        }
        if (node.kind === 'new') {
          const instance = newInstance(type);
          yield* invoke(ref, instance, args);
          return instance;
        }
        const staticCall = ref.method.modifiers.includes('static');
        if (staticCall) {
          yield* classInit(ref.owner.name, frame);
          return yield* invoke(ref, null, args);
        }
        if (receiver === null) return raise('NullPointerException', `${ref.method.name}() em null.`);
        if (reference(receiver) && receiver.kind === 'lambda') return yield* callLambda(receiver, args);
        if (!reference(receiver) || receiver.kind !== 'object')
          return raise('ClassCastException', 'Método de classe exige objeto Java.');
        const target = ref.direct ? ref : (model.dispatch.get(raw(receiver.type))?.get(ref.method) ?? ref);
        return yield* invoke(target, receiver, args);
      }
    }
    return reject(node, 'Expressão Java sem resolução.', 'internal');
  }

  function newInstance(type: JavaType): JavaObject {
    const object: JavaObject = { kind: 'object', type, fields: new Map() };
    const visit = (name: JavaType) => {
      const cls = model.classes.get(raw(name));
      if (!cls) {
        if (raw(name) !== 'Object') object.message = null;
        return;
      }
      if (cls.parent) visit(canonical(cls.parent));
      for (const item of cls.members)
        if (item.kind === 'field' && !item.modifiers.includes('static'))
          object.fields.set(item, defaultValue(canonical(item.type)));
    };
    visit(type);
    allocate(object.fields.size + 1);
    return object;
  }

  function* hostCall(
    node: Expression,
    ref: Extract<CallRef, { kind: 'host' }>,
    args: JavaValue[],
  ): JavaWork<JavaValue> {
    if (ref.name === 'print') {
      yield* print(args[0] ?? null, ref.params[0] ?? 'Object');
      return null;
    }
    if (!host.isCallable(ref.name)) return reject(node, `Operação Java indisponível: ${ref.name}.`, 'action');
    try {
      const count = { n: 0 };
      const values = args.map((value, i) => wireOut(value, ref.params[i] ?? 'Object', count));
      if (count.n > args.length) yield* work(count.n - args.length);
      yield* flush();
      const reply = host.call(ref.name, values);
      if (meter) {
        meter.instructions++;
        meter.gameplayTicks += reply.ticks;
        meter.apiCalls++;
      }
      yield { line: node.line, column: node.column, ticks: reply.ticks, wait: reply.wait };
      const answer = reply.wait ? reply.wait.finish() : reply.value;
      if (answer == null && primitive(ref.result) && ref.result !== 'void')
        return reject(node, `${ref.name}() não retornou ${ref.result} neste contexto.`, 'action');
      return wireIn(answer, ref.result);
    } catch (error) {
      if (error instanceof HostError) return reject(node, error.message, 'action');
      throw error;
    }
  }

  function* initializeInstance(ref: MethodRef, frame: Frame): JavaWork<number> {
    const receiver = frame.receiver!;
    const first = ref.method.body?.body[0];
    const delegation =
      first?.kind === 'expr' && first.expression.kind === 'call' && first.expression.callee.kind === 'name'
        ? first.expression.callee.name
        : '';
    if ((delegation === 'this' || delegation === 'super') && first) {
      yield* statement(first, frame);
      if (delegation === 'this') return 1;
    } else if (ref.owner.parent) {
      const parent = model.classes.get(raw(canonical(ref.owner.parent)));
      if (parent) {
        const method = parent.members.find(
          (member) => member.kind === 'method' && member.constructorMethod && !member.params.length,
        );
        const initializer =
          method?.kind === 'method'
            ? method
            : {
                ...parent,
                kind: 'method' as const,
                name: parent.name,
                type: parent.name,
                constructorMethod: true,
                typeParams: [],
                params: [],
                body: { ...parent, kind: 'block' as const, body: [] },
              };
        yield* invoke({ owner: parent, method: initializer, params: [], result: parent.name }, receiver, []);
      }
    }
    for (const field of ref.owner.members)
      if (field.kind === 'field' && !field.modifiers.includes('static') && field.init) {
        const value = yield* expression(field.init, frame);
        receiver.fields.set(field, convert(value, getType(field.init), canonical(field.type)));
      }
    return delegation === 'super' ? 1 : 0;
  }

  function* callLambda(
    value: Extract<JavaReference, { kind: 'lambda' }>,
    args: JavaValue[],
  ): JavaWork<JavaValue> {
    return yield* invoke(value.ref, value.receiver, args, value.scopes);
  }

  function* invoke(
    ref: MethodRef,
    receiver: JavaObject | null,
    args: JavaValue[],
    captured: Scope[] = [],
  ): JavaWork<JavaValue> {
    if (frames.length >= JAVA_LIMITS.frames)
      throw new HostError('Limite de profundidade das funções Java atingido.');
    if (!ref.method.body) return raise('IllegalStateException', 'Método abstrato sem implementação.');
    if (!host.recursion?.() && frames.some((frame) => frame.ref.method === ref.method))
      throw new HostError('Recursividade Java ainda não foi adquirida.');
    const scope: Scope = new Map(ref.method.params.map((param, i) => [param, args[i] ?? null]));
    const frame: Frame = {
      ref,
      receiver,
      scopes: [...captured, scope],
      callLine: current.line,
      site: ref.method,
      args: probe
        ? ref.method.params.map((param, i) => [param.name, inspectText(args[i] ?? null, ref.params[i])])
        : [],
    };
    frames.push(frame);
    stats.userCalls++;
    probe?.enter?.(ref.method.name, ref.method.line);
    try {
      const start = ref.method.constructorMethod ? yield* initializeInstance(ref, frame) : 0;
      const flow = yield* statements(ref.method.body.body.slice(start), frame);
      return flow?.kind === 'return' ? flow.value : null;
    } catch (error) {
      errorStack ??= stack();
      throw error;
    } finally {
      probe?.leave?.(ref.method.name);
      frames.pop();
    }
  }

  function* statements(body: readonly Statement[], frame: Frame): JavaWork<Flow> {
    for (const item of body) {
      const flow = yield* statement(item, frame);
      if (flow) return flow;
    }
    return undefined;
  }

  function* inScope(frame: Frame, body: () => JavaWork<Flow>): JavaWork<Flow> {
    frame.scopes.push(new Map());
    try {
      return yield* body();
    } finally {
      frame.scopes.pop();
    }
  }

  function* runLoop(
    stmt: Extract<Statement, { kind: 'for' | 'foreach' | 'while' | 'do' }>,
    frame: Frame,
  ): JavaWork<Flow> {
    if (stmt.kind === 'for') yield* statements(stmt.init, frame);
    if (stmt.kind === 'foreach') {
      const source = yield* expression(stmt.iterable, frame);
      if (source === null) return raise('NullPointerException', 'Laço enhanced for sobre null.');
      if (!reference(source) || !('items' in source))
        return raise('ClassCastException', 'Valor não iterável.');
      const component =
        elementOf(getType(stmt.iterable)) ?? typeArguments(getType(stmt.iterable))[0] ?? 'Object';
      // ArrayList só percebe a mudança ao pedir o próximo; conjuntos já conhecem o elemento seguinte.
      const items = source.kind === 'list' || source.kind === 'array' ? source.items : source.items.slice();
      const mods = source.kind === 'array' ? 0 : (source.mods ?? 0);
      for (let i = 0; i !== items.length; i++) {
        yield* work(1);
        if (source.kind !== 'array' && (source.mods ?? 0) !== mods)
          return raise('ConcurrentModificationException', 'A coleção mudou durante o laço.');
        const flow = yield* inScope(frame, function* () {
          frame.scopes
            .at(-1)!
            .set(stmt.variable, convert(items[i]!, component, model.locals.get(stmt.variable)!));
          return yield* statement(stmt.body, frame);
        });
        if (flow?.kind === 'return') return flow;
        if (flow?.kind === 'break') break;
      }
      return;
    }
    let first = stmt.kind === 'do';
    while (first || !stmt.test || truth(yield* expression(stmt.test, frame), getType(stmt.test))) {
      first = false;
      current = stmt;
      const step = charge(1);
      if (step) yield step;
      const flow = yield* inScope(frame, () => statement(stmt.body, frame));
      if (flow?.kind === 'return') return flow;
      if (flow?.kind === 'break') return;
      if (stmt.kind === 'for') for (const update of stmt.update) yield* expression(update, frame);
    }
  }

  function* statement(stmt: Statement, frame: Frame): JavaWork<Flow> {
    current = frame.site = stmt;
    if (stmt.kind !== 'block') {
      if (probe?.before(stmt.line, stmt.column, frames.length))
        yield { line: stmt.line, column: stmt.column, ticks: 0, pause: true };
      const step = charge(1);
      if (step) yield step;
    }
    switch (stmt.kind) {
      case 'empty':
        return;
      case 'block':
        return yield* inScope(frame, () => statements(stmt.body, frame));
      case 'expr':
        yield* expression(stmt.expression, frame);
        return;
      case 'vars': {
        const scope = frame.scopes.at(-1)!;
        for (const variable of stmt.variables) {
          const type = model.locals.get(variable)!;
          const init = variable.init;
          scope.set(
            variable,
            init ? convert(yield* expression(init, frame), getType(init), type) : defaultValue(type),
          );
        }
        return;
      }
      case 'if': {
        const branch = truth(yield* expression(stmt.test, frame), getType(stmt.test)) ? stmt.yes : stmt.no;
        return branch ? yield* inScope(frame, () => statement(branch, frame)) : undefined;
      }
      case 'for':
      case 'foreach':
      case 'while':
      case 'do':
        return yield* inScope(frame, () => runLoop(stmt, frame));
      case 'throw': {
        const value = yield* expression(stmt.value, frame);
        if (value === null) return raise('NullPointerException', 'throw null');
        if (!reference(value)) return reject(stmt, 'Exceção Java inválida.', 'internal');
        throw new Thrown(value);
      }
      case 'return':
        return {
          kind: 'return',
          value: stmt.value
            ? convert(yield* expression(stmt.value, frame), getType(stmt.value), frame.ref.result)
            : null,
        };
      case 'break':
      case 'continue':
        return { kind: stmt.kind };
      case 'switch': {
        const control = nativeScalar(yield* expression(stmt.value, frame));
        if (control === null) return raise('NullPointerException', 'switch sobre null.');
        let matching = -1,
          fallback = -1;
        for (const [i, entry] of stmt.cases.entries()) {
          if (!entry.label) fallback = i;
          else if (equalsValue(control, yield* expression(entry.label, frame))) {
            matching = i;
            break;
          }
        }
        if (matching < 0) matching = fallback;
        if (matching < 0) return;
        const flow = yield* inScope(frame, function* () {
          for (const entry of stmt.cases.slice(matching)) {
            const flow = yield* statements(entry.body, frame);
            if (flow || (entry.arrow && entry.body.length)) return flow;
          }
        });
        return flow?.kind === 'break' ? undefined : flow;
      }
      case 'try': {
        let flow: Flow, pendingThrow: Thrown | undefined;
        try {
          try {
            flow = yield* statement(stmt.body, frame);
          } catch (error) {
            if (!(error instanceof Thrown)) throw error;
            const handler = stmt.catches.find((entry) =>
              referenceAssignable(error.value.type, model.locals.get(entry.variable)!, model.parents),
            );
            if (!handler) throw error;
            errorStack = undefined;
            flow = yield* inScope(frame, function* () {
              frame.scopes.at(-1)!.set(handler.variable, error.value);
              return yield* statements(handler.body.body, frame);
            });
          }
        } catch (error) {
          if (!(error instanceof Thrown)) throw error;
          pendingThrow = error;
        }
        if (stmt.cleanup) {
          const tail = yield* statement(stmt.cleanup, frame);
          if (tail) return tail;
        }
        if (pendingThrow) throw pendingThrow;
        return flow;
      }
    }
  }

  const stack = (): FrameView[] =>
    frames.map((frame) => ({
      fn: frame.ref.method.name,
      line: frame.site.line,
      callLine: frame.callLine,
      args: [...frame.args],
    }));
  function visible(frame: Frame) {
    const values = new Map<string, { value: JavaValue; type: JavaType }>();
    for (const scope of frame.scopes)
      for (const [variable, value] of scope)
        values.set(variable.name, { value, type: model.locals.get(variable)! });
    for (const [field, value] of frame.receiver?.fields ?? [])
      values.set(field.name, values.get(field.name) ?? { value, type: canonical(field.type) });
    for (const [field, value] of statics)
      if (frame.ref.owner.members.includes(field))
        values.set(field.name, values.get(field.name) ?? { value, type: canonical(field.type) });
    return [...values].slice(0, 60);
  }

  function* script(): JavaWork<void> {
    const entry = model.entry;
    const initial: Frame = {
      ref: entry,
      receiver: null,
      scopes: [new Map()],
      callLine: entry.method.line,
      site: entry.method,
      args: [],
    };
    frames.push(initial);
    try {
      yield* classInit(entry.owner.name, initial);
    } finally {
      frames.pop();
    }
    yield* invoke(entry, null, [makeArray('String[]', [])]);
    yield* flush();
  }

  function release() {
    frames.length = 0;
    statics.clear();
    intern.clear();
    enumCache.clear();
    boxed.clear();
    probe = null;
  }

  const generator = script();
  return {
    stats,
    next() {
      if (stopped) return { done: true, value: undefined };
      try {
        const step = generator.next();
        if (step.done) stopped = true;
        return step;
      } catch (error) {
        stopped = true;
        errorStack ??= stack();
        release();
        if (error instanceof Thrown) reject(current, uncaught(error.value), 'runtime');
        if (error instanceof HostError) reject(current, error.message, 'runtime');
        throw error;
      }
    },
    cancel() {
      stopped = true;
      probe = null;
      generator.return(undefined);
      release();
    },
    setMeter(value) {
      meter = value;
    },
    setProbe(value) {
      probe = value;
    },
    depth: () => frames.length,
    stack,
    errorStack: () => errorStack ?? stack(),
    callNames: () => frames.map((frame) => frame.ref.method.name),
    inspect: () =>
      frames.map((frame) => ({
        name: frame.ref.method.name,
        vars: visible(frame).map(([name, value]) => [name, inspectText(value.value, value.type)]),
      })),
    frameValues(index) {
      return (
        frames[index] &&
        visible(frames[index]).map(([name, value]) => [name, inspectJava(value.value, value.type)])
      );
    },
    result(name) {
      for (const [field, value] of statics)
        if (field.name === name && model.entry.owner.members.includes(field))
          return wireOut(value, canonical(field.type));
      return undefined;
    },
    storedPositions() {
      const found = new Set<string>(),
        visited = new Set<JavaReference>();
      const pending: JavaValue[] = [...statics.values()];
      for (const frame of frames) for (const scope of frame.scopes) pending.push(...scope.values());
      while (pending.length && visited.size < JAVA_LIMITS.collection) {
        const value = pending.pop()!;
        if (!reference(value) || visited.has(value)) continue;
        visited.add(value);
        if ('items' in value) {
          if (value.type === 'int[]' && value.items.length === 2)
            found.add(`${value.items[0]},${value.items[1]}`);
          else pending.push(...value.items);
        } else if (value.kind === 'map') pending.push(...value.entries.map(([key]) => key));
      }
      return found;
    },
    observe(node, budget) {
      const frame = frames.at(-1);
      if (!frame) throw new HostError('Não há escopo Java ativo.');
      const entries = new Map(visible(frame));
      return evaluateWatch(node, entries, () => {
        if (--budget < 0) throw new HostError('Orçamento da expressão observacional esgotado.');
      }).value;
    },
  };
}

function evaluateWatch(
  node: Expression,
  vars: ReadonlyMap<string, { value: JavaValue; type: JavaType }>,
  charge: () => void,
): { value: JavaValue; type: JavaType } {
  charge();
  const evalNode = (expr: Expression) => evaluateWatch(expr, vars, charge);
  if (node.kind === 'name') {
    const value = vars.get(node.name);
    if (value) return value;
    throw new HostError(`Variável ${node.name} não está no escopo.`);
  }
  if (node.kind === 'literal') {
    if (node.type === 'null') return { type: 'null', value: null };
    if (node.type === 'boolean') return { type: 'boolean', value: node.raw === 'true' };
    if (node.type === 'int' || node.type === 'long')
      return { type: node.type, value: integerLiteral(node.raw, node.type, node) };
    if (node.type === 'float' || node.type === 'double')
      return { type: node.type, value: floatingLiteral(node.raw, node.type, node) };
    const text = quotedLiteral(node);
    return node.type === 'char'
      ? { type: 'char', value: text.charCodeAt(0) }
      : { type: 'String', value: string(text) };
  }
  if (node.kind === 'member' || node.kind === 'index') {
    const { value } = evalNode(node.object);
    if (!reference(value)) throw new HostError('Expressão observacional exige referência não nula.');
    if (node.kind === 'member') {
      if (node.name === 'length' && value.kind === 'array') return { type: 'int', value: value.items.length };
      if (value.kind === 'object')
        for (const [field, item] of value.fields)
          if (field.name === node.name) return { type: canonicalType(field.type), value: item };
    } else if (value.kind === 'array') {
      const { value: index } = evalNode(node.index);
      if (typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < value.items.length)
        return { type: elementOf(value.type)!, value: value.items[index]! };
    }
  }
  if (node.kind === 'unary' && ['+', '-', '!', '~'].includes(node.op)) {
    const x = evalNode(node.value),
      v = nativeScalar(x.value);
    if (node.op === '!' && typeof v === 'boolean') return { type: 'boolean', value: !v };
    if (typeof v === 'number' || typeof v === 'bigint') {
      const p = unaryType(unboxed(x.type));
      return { type: p, value: convertNumber(node.op === '-' ? -v : node.op === '~' ? ~v : v, p, p) };
    }
  }
  if (node.kind === 'binary') {
    const a = evalNode(node.left);
    if (node.op === '&&' && a.value === false) return { type: 'boolean', value: false };
    if (node.op === '||' && a.value === true) return { type: 'boolean', value: true };
    const b = evalNode(node.right);
    if ((node.op === '==' || node.op === '!=') && !primitive(a.type) && !primitive(b.type))
      return { type: 'boolean', value: node.op === '==' ? a.value === b.value : a.value !== b.value };
    const x = nativeScalar(a.value),
      y = nativeScalar(b.value);
    if (
      (typeof x === 'number' || typeof x === 'bigint') &&
      (typeof y === 'number' || typeof y === 'bigint')
    ) {
      const type = shift.has(node.op)
        ? unaryType(unboxed(a.type))
        : promoted(unboxed(a.type), unboxed(b.type));
      return {
        type: compare.has(node.op) ? 'boolean' : type,
        value: numericOperation(
          node.op,
          convertNumber(x, unboxed(a.type), type),
          convertNumber(y, unboxed(b.type), type),
          type,
        ),
      };
    }
    if (typeof x === 'boolean' && typeof y === 'boolean') {
      if (node.op === '&&' || node.op === '&') return { type: 'boolean', value: x && y };
      if (node.op === '||' || node.op === '|') return { type: 'boolean', value: x || y };
      if (node.op === '==' || node.op === '!=' || node.op === '^')
        return { type: 'boolean', value: node.op === '==' ? x === y : x !== y };
    }
  }
  if (node.kind === 'conditional') {
    const test = evalNode(node.test);
    if (typeof test.value === 'boolean') return evalNode(test.value ? node.yes : node.no);
  }
  throw new HostError('A expressão observacional Java não pode chamar métodos ou alterar valores.');
}
