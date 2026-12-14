import { expect, it } from 'vitest';
import { emptyStats, recordKillCell } from './objectives';
import { World } from './world';

const objectives = (killedAt: string[]) => {
  const world = World.create(7);
  return world
    .checkObjectives({
      ...emptyStats(),
      arena: 3,
      visited: ['0,0', '0,1', '0,2', '1,0', '1,1', '1,2'],
      killedAt,
    })
    .filter((id) => id === 'patrol3' || id === 'chessboard');
};

it('preserva a patrulha e a paridade com repetições, mapas grandes e o primeiro ímpar tardio', () => {
  const even = [...Array<string>(5).fill('0,0'), ...Array.from({ length: 20_000 }, (_, i) => `${2 * i},0`)];
  const summary: string[] = [];
  for (const cell of even) recordKillCell(summary, cell);
  expect(summary).toHaveLength(13);
  expect(objectives(summary)).toEqual(objectives(even));
  expect(objectives(summary)).toEqual(['patrol3', 'chessboard']);

  for (let i = 0; i < 10_000; i++) recordKillCell(summary, `-1,${2 * i}`);
  expect(summary).toHaveLength(14);
  expect(objectives(summary)).toEqual(objectives([...even, '-1,0']));
  expect(objectives(summary)).toEqual(['patrol3']);
});

it.each([0, 4, 5, 8, 9])('mantém os resultados históricos no prefixo de %i abates', (length) => {
  const history = Array.from({ length }, (_, i) => `${i * 2},2`);
  const summary: string[] = [];
  history.forEach((cell) => recordKillCell(summary, cell));
  expect(objectives(summary)).toEqual(objectives(history));
});
