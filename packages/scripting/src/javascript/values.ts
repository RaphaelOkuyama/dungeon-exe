import type { ArrowFunctionExpression, FunctionDeclaration, FunctionExpression } from 'acorn';
import type { BoundaryValue } from '../boundaryValue';
import { HostError, type ValueNode } from '../runtime';
import { JS_LIMITS } from './frontend';

export type Primitive = undefined | null | boolean | number | string;
type UserFunction = FunctionDeclaration | FunctionExpression | ArrowFunctionExpression;
export type JavaScriptValue =
  | Primitive
  | ArrayValue
  | ObjectValue
  | MapValue
  | SetValue
  | IteratorValue
  | EnumValue
  | NamespaceValue
  | FunctionValue
  | BuiltinValue;
export interface ArrayValue {
  kind: 'array';
  length: number;
  properties: Map<string, JavaScriptValue>;
}
export interface ObjectValue {
  kind: 'object';
  properties: Map<string, JavaScriptValue>;
}
export interface MapValue {
  kind: 'map';
  items: Map<JavaScriptValue, JavaScriptValue>;
}
export interface SetValue {
  kind: 'set';
  items: Set<JavaScriptValue>;
}
export interface IteratorValue {
  kind: 'iterator';
  iterator: Iterator<JavaScriptValue>;
}
export interface EnumValue {
  kind: 'enum';
  namespace: string;
  name: string;
}
export interface NamespaceValue {
  kind: 'namespace';
  name: string;
}
export interface FunctionValue {
  kind: 'function';
  node: UserFunction;
  scope: Scope;
}
export interface BuiltinValue {
  kind: 'builtin';
  name: string;
}

export interface Cell {
  value: JavaScriptValue;
  ready: boolean;
  mutable: boolean;
}
export class Scope {
  readonly bindings = new Map<string, Cell>();
  readonly functionScope: Scope;
  constructor(
    readonly parent?: Scope,
    boundary = false,
  ) {
    this.functionScope = parent && !boundary ? parent.functionScope : this;
  }
  resolve(name: string): Cell | undefined {
    return this.bindings.get(name) ?? this.parent?.resolve(name);
  }
}

export const isObject = (value: JavaScriptValue): value is Exclude<JavaScriptValue, Primitive> =>
  value !== null && typeof value === 'object';
export const object = (): ObjectValue => ({ kind: 'object', properties: new Map() });
export const sequence = (values: readonly JavaScriptValue[] = []): ArrayValue => ({
  kind: 'array',
  length: values.length,
  properties: new Map(values.map((value, i) => [String(i), value])),
});

export const arrayIndex = (key: string) =>
  /^0$|^[1-9]\d*$/.test(key) && Number(key) < 0xffffffff ? Number(key) : -1;

export function primitive(
  value: JavaScriptValue,
  parents: ReadonlySet<JavaScriptValue> = new Set(),
): Primitive {
  if (!isObject(value)) return value;
  if (parents.size > 32) throw new HostError('Conversão excede a profundidade permitida.');
  if (value.kind === 'array') {
    if (parents.has(value)) return '';
    const next = new Set(parents).add(value);
    let text = '';
    for (let i = 0; i < value.length; i++) {
      const item = value.properties.get(String(i));
      text += (i ? ',' : '') + (item == null ? '' : String(primitive(item, next)));
      if (text.length > JS_LIMITS.string) throw new HostError('Conversão excede o tamanho máximo de string.');
    }
    return text;
  }
  if (value.kind === 'enum') return value.name;
  if (value.kind === 'map') return '[object Map]';
  if (value.kind === 'set') return '[object Set]';
  if (value.kind === 'iterator') return '[object Iterator]';
  if (value.kind === 'function' || value.kind === 'builtin')
    throw new HostError('Conversão de função para primitivo indisponível.');
  return '[object Object]';
}

export const number = (value: JavaScriptValue) => Number(primitive(value));
export const text = (value: JavaScriptValue) => String(primitive(value));
export const typeOf = (value: JavaScriptValue) =>
  isObject(value) && (value.kind === 'function' || value.kind === 'builtin') ? 'function' : typeof value;

export function looseEqual(a: JavaScriptValue, b: JavaScriptValue): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a == null && b == null;
  if (typeof a === typeof b) return false;
  if (typeof a === 'boolean') return looseEqual(Number(a), b);
  if (typeof b === 'boolean') return looseEqual(a, Number(b));
  if (isObject(a)) return looseEqual(primitive(a), b);
  if (isObject(b)) return looseEqual(a, primitive(b));
  return Number(a) === Number(b);
}

export function keys(value: ObjectValue | ArrayValue): string[] {
  const own = [...value.properties.keys()];
  const indices = own.filter((key) => arrayIndex(key) >= 0).sort((a, b) => Number(a) - Number(b));
  return [...indices, ...own.filter((key) => arrayIndex(key) < 0)];
}

/** Converte apenas dados transportáveis. A política do host valida enumerações e faixas de domínio. */
export function encodeJavaScript(value: JavaScriptValue): BoundaryValue {
  const roots = new Set<JavaScriptValue>();
  let remaining = 16_384;
  const convert = (item: JavaScriptValue, depth: number): BoundaryValue => {
    if (--remaining < 0 || depth > 32 || roots.has(item))
      throw new HostError('Valor de gameplay cíclico ou excessivo.');
    if (item === undefined)
      throw new HostError('undefined não é um argumento transportável. Use null para ausência explícita.');
    if (typeof item === 'number') {
      if (!Number.isFinite(item) || (Number.isInteger(item) && !Number.isSafeInteger(item)))
        throw new HostError('Número fora dos limites da API de gameplay.');
      return Number.isSafeInteger(item) ? item : { kind: 'float', value: item };
    }
    if (!isObject(item)) return item;
    if (item.kind === 'enum') return { kind: 'enum', namespace: item.namespace, name: item.name };
    roots.add(item);
    try {
      if (item.kind === 'array')
        return {
          kind: 'list',
          items: Array.from({ length: item.length }, (_, i) =>
            convert(item.properties.get(String(i)), depth + 1),
          ),
        };
      if (item.kind === 'set')
        return { kind: 'set', items: [...item.items].map((value) => convert(value, depth + 1)) };
      if (item.kind === 'object')
        return {
          kind: 'map',
          items: keys(item).map((name) => [name, convert(item.properties.get(name), depth + 1)]),
        };
      if (item.kind === 'map')
        return {
          kind: 'map',
          items: [...item.items].map(([key, value]) => [convert(key, depth + 1), convert(value, depth + 1)]),
        };
      throw new HostError('Funções e namespaces não atravessam a fronteira de gameplay.');
    } finally {
      roots.delete(item);
    }
  };
  return convert(value, 0);
}

export function decodeJavaScript(
  value: BoundaryValue | undefined,
  charge: (size?: number) => void = () => undefined,
): JavaScriptValue {
  charge();
  if (value == null || typeof value !== 'object') return value;
  switch (value.kind) {
    case 'enum':
      return { ...value };
    case 'float':
      return value.value;
    case 'coordinate':
      return sequence([value.x, value.y]);
    case 'list':
    case 'tuple':
      return sequence(value.items.map((item) => decodeJavaScript(item, charge)));
    case 'set':
      return { kind: 'set', items: new Set(value.items.map((item) => decodeJavaScript(item, charge))) };
    case 'map': {
      if (value.items.every(([key]) => typeof key === 'string')) {
        return {
          kind: 'object',
          properties: new Map(
            value.items.map(([key, item]) => [key as string, decodeJavaScript(item, charge)]),
          ),
        };
      }
      return {
        kind: 'map',
        items: new Map(
          value.items.map(([key, item]) => [decodeJavaScript(key, charge), decodeJavaScript(item, charge)]),
        ),
      };
    }
  }
}

export function inspectValue(
  value: JavaScriptValue,
  depth = 0,
  parents: ReadonlySet<JavaScriptValue> = new Set(),
  budget = { remaining: 160 },
): ValueNode {
  const type = typeOf(value);
  if (!isObject(value))
    return { type, text: (typeof value === 'string' ? JSON.stringify(value) : String(value)).slice(0, 180) };
  if (value.kind === 'builtin' || value.kind === 'namespace') return { type, text: value.name };
  if (value.kind === 'function') return { type, text: value.node.id?.name ?? '<função>' };
  if (value.kind === 'enum') return { type: value.namespace, text: `${value.namespace}.${value.name}` };
  if (value.kind === 'iterator') return { type, text: '<iterador>' };
  const entries: [string, JavaScriptValue][] =
    value.kind === 'map'
      ? [...value.items].map(([key, item]) => [isObject(key) ? '<objeto>' : String(key), item])
      : value.kind === 'set'
        ? [...value.items].map((item, i) => [String(i), item])
        : keys(value).map((key) => [key, value.properties.get(key)]);
  const node: ValueNode = {
    type: value.kind,
    text: `${value.kind}(${value.kind === 'array' ? value.length : entries.length})`,
    size: entries.length,
  };
  if (parents.has(value)) return { ...node, cycle: true };
  if (depth >= 3 || budget.remaining <= 0) return { ...node, truncated: entries.length > 0 };
  const next = new Set(parents).add(value);
  node.children = entries.slice(0, Math.min(48, budget.remaining)).map(([key, item]) => {
    budget.remaining--;
    return [key, inspectValue(item, depth + 1, next, budget)];
  });
  if (node.children.length < entries.length) node.truncated = true;
  return node;
}

/** Só o resumo de uma linha: sem orçamento, nenhum filho é montado. */
export const inspectText = (value: JavaScriptValue) =>
  inspectValue(value, 0, undefined, { remaining: 0 }).text;
