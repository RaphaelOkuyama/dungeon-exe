import type { BoundaryValue } from '@dungeon/scripting';
import type { Input } from './catalog';

/**
 * Igualdade estrutural de contrato, comum a todas as linguagens. Cada runtime entrega o retorno já
 * convertido em `BoundaryValue` pela própria fronteira; a igualdade da linguagem (`==`, `===`) não
 * participa. Política:
 * - número: inteiro ou float com o mesmo valor (`2 == 2.0`); `-0` vale `0`; `NaN` nunca coincide;
 * - booleano só coincide com booleano, texto com texto e `null` com ausência (`None`/`null`);
 * - lista esperada exige sequência mutável da linguagem (`list` do Python, array do JavaScript, array ou `List` do Java),
 *   na mesma ordem; tupla e coordenada não substituem lista, como na correção histórica do Python;
 * - registro esperado exige mapa com as mesmas chaves de texto, em qualquer ordem;
 * - `undefined`, funções, ciclos e coleções acima de `BOUNDARY_LIMITS` não chegam aqui: a fronteira
 *   os recusa e o juiz registra a recusa como resposta errada.
 */
export function matchesLiteral(actual: BoundaryValue | undefined, expected: Input): boolean {
  if (typeof expected === 'number') {
    const n = typeof actual === 'number' ? actual : isFloat(actual) ? actual.value : undefined;
    return n === expected;
  }
  if (expected === null || typeof expected !== 'object') return actual === expected;
  if (!actual || typeof actual !== 'object') return false;
  if (Array.isArray(expected))
    return (
      actual.kind === 'list' &&
      actual.items.length === expected.length &&
      actual.items.every((value, index) => matchesLiteral(value, expected[index]!))
    );
  if (actual.kind !== 'map' || actual.items.length !== Object.keys(expected).length) return false;
  const entries = new Map(actual.items);
  return Object.entries(expected).every(
    ([key, value]) => entries.has(key) && matchesLiteral(entries.get(key), value),
  );
}

const isFloat = (value: BoundaryValue | undefined): value is { kind: 'float'; value: number } =>
  !!value && typeof value === 'object' && value.kind === 'float';

/** Literal do catálogo na mesma representação neutra, para exibição pela linguagem da campanha. */
export function literal(input: Input): BoundaryValue {
  if (Array.isArray(input)) return { kind: 'list', items: input.map(literal) };
  if (input === null || typeof input !== 'object')
    return typeof input === 'number' && !Number.isInteger(input) ? { kind: 'float', value: input } : input;
  return { kind: 'map', items: Object.entries(input).map(([key, value]) => [key, literal(value)]) };
}
