import { describe, expect, it } from 'vitest';
import { PyDict, PyList, PyTuple, keyOf } from '@dungeon/scripting';
import { boundary } from '../runtime/gameplayApi';
import { literal, matchesLiteral } from './returnedValue';

describe('igualdade estrutural de contrato', () => {
  it('compara números, booleanos e ausência pela mesma política nas duas linguagens', () => {
    expect(matchesLiteral(2, 2)).toBe(true);
    expect(matchesLiteral({ kind: 'float', value: 2 }, 2)).toBe(true);
    expect(matchesLiteral(-0, 0)).toBe(true);
    expect(matchesLiteral(Number.NaN, Number.NaN)).toBe(false);
    expect(matchesLiteral(true, 1)).toBe(false);
    expect(matchesLiteral(1, true)).toBe(false);
    expect(matchesLiteral(null, null)).toBe(true);
    expect(matchesLiteral(undefined, null)).toBe(false);
    expect(matchesLiteral('1', 1)).toBe(false);
  });

  it('exige lista na ordem e mapa com as mesmas chaves de texto', () => {
    expect(matchesLiteral(literal([1, [2, 3]]), [1, [2, 3]])).toBe(true);
    expect(matchesLiteral({ kind: 'list', items: [2, 1] }, [1, 2])).toBe(false);
    expect(matchesLiteral({ kind: 'tuple', items: [1, 2] }, [1, 2])).toBe(false);
    expect(matchesLiteral({ kind: 'coordinate', x: 1, y: 2 }, [1, 2])).toBe(false);
    expect(
      matchesLiteral(
        {
          kind: 'map',
          items: [
            ['b', 1],
            ['a', 2],
          ],
        },
        { a: 2, b: 1 },
      ),
    ).toBe(true);
    expect(matchesLiteral({ kind: 'map', items: [[1, 2]] }, { 1: 2 })).toBe(false);
  });

  it('normaliza o Python na fronteira e recusa estruturas cíclicas', () => {
    const dict = new PyDict();
    dict.map.set(keyOf('a'), ['a', new PyList([1, 2])]);
    expect(matchesLiteral(boundary(dict), { a: [1, 2] })).toBe(true);
    expect(matchesLiteral(boundary(new PyTuple([1, 2])), [1, 2])).toBe(false);
    const cycle = new PyList([]);
    cycle.items.push(cycle);
    expect(() => boundary(cycle)).toThrow();
  });
});
