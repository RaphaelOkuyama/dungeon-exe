import { HostError } from './runtime';

export type BoundaryValue =
  | null
  | boolean
  | number
  | string
  | { kind: 'float'; value: number }
  | { kind: 'enum'; namespace: string; name: string }
  | { kind: 'coordinate'; x: number; y: number }
  | { kind: 'list' | 'tuple' | 'set'; items: BoundaryValue[] }
  | { kind: 'map'; items: [BoundaryValue, BoundaryValue][] };

export const BOUNDARY_LIMITS = { depth: 32, nodes: 16_384, collection: 1_000, text: 2_000 } as const;
const invalid = () => new HostError('Valor incompatível com a fronteira de gameplay.');
const token = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

/** Copia dados próprios, sem invocar getters, e mantém o orçamento em toda a árvore. */
export function copyBoundaryValue(input: unknown): BoundaryValue {
  const ancestors = new Set<object>();
  let remaining = BOUNDARY_LIMITS.nodes;
  const array = (data: unknown): unknown[] => {
    if (!Array.isArray(data) || data.length > BOUNDARY_LIMITS.collection) throw invalid();
    return Array.from({ length: data.length }, (_, index) => {
      const field = Object.getOwnPropertyDescriptor(data, index);
      if (!field || !('value' in field)) throw invalid();
      return field.value as unknown;
    });
  };
  const copy = (data: unknown, depth: number): BoundaryValue => {
    if (--remaining < 0 || depth > BOUNDARY_LIMITS.depth) throw invalid();
    if (data === null || typeof data === 'boolean') return data;
    if (typeof data === 'number' && Number.isSafeInteger(data)) return data;
    if (typeof data === 'string' && data.length <= BOUNDARY_LIMITS.text) return data;
    if (!data || typeof data !== 'object' || ancestors.has(data)) throw invalid();
    const prototype = Object.getPrototypeOf(data);
    if (prototype !== Object.prototype && prototype !== null) throw invalid();
    const fields = Object.getOwnPropertyDescriptors(data);
    const own = (key: string) =>
      Object.hasOwn(fields, key) && 'value' in fields[key]! ? (fields[key]!.value as unknown) : undefined;
    const kind = own('kind');
    const exact = (count: number) => Reflect.ownKeys(fields).length === count;
    if (kind === 'float' && exact(2)) {
      const value = own('value');
      if (typeof value === 'number' && Number.isFinite(value)) return { kind, value };
    }
    if (kind === 'enum' && exact(3)) {
      const namespace = own('namespace');
      const name = own('name');
      if (
        typeof namespace === 'string' &&
        typeof name === 'string' &&
        token.test(namespace) &&
        token.test(name)
      )
        return { kind, namespace, name };
    }
    if (kind === 'coordinate' && exact(3)) {
      const x = own('x');
      const y = own('y');
      if (
        typeof x === 'number' &&
        typeof y === 'number' &&
        Number.isSafeInteger(x) &&
        Number.isSafeInteger(y)
      )
        return { kind, x, y };
    }
    if (!exact(2)) throw invalid();
    ancestors.add(data);
    try {
      if (kind === 'list' || kind === 'tuple' || kind === 'set')
        return { kind, items: array(own('items')).map((item) => copy(item, depth + 1)) };
      if (kind === 'map')
        return {
          kind,
          items: array(own('items')).map((entry) => {
            const pair = array(entry);
            if (pair.length !== 2) throw invalid();
            return [copy(pair[0], depth + 1), copy(pair[1], depth + 1)];
          }),
        };
      throw invalid();
    } finally {
      ancestors.delete(data);
    }
  };
  return copy(input, 0);
}
