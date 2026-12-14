import { describe, expect, it } from 'vitest';
import { chalSession } from './testWorld';
import * as S from './strategies11';

const run = (code: string, ticks = 3_000_000) => {
  const s = chalSession(code, ticks);
  const h = s.world.state.chal!.history;
  return { s, last: h.at(-1), active: Object.values(s.world.state.chal!.active)[0] };
};
const result = (r: ReturnType<typeof run>) => r.active?.status ?? r.last?.status;

describe('estratégias de referência (Python real)', () => {
  for (const [d, n] of [
    ['Apprentice', 4],
    ['Expert', 4],
  ] as const)
    for (let level = 1; level <= n; level++)
      it(`Sokoban BFS ${d} ${level}`, { timeout: 60_000 }, () => {
        const r = run(S.fill(S.SOKOBAN_BFS, d, level), 10_000_000);
        expect(r.s.diagnostics, JSON.stringify(r.s.diagnostics)).toEqual([]);
        expect(result(r)).toBe('VICTORY');
      });
  for (const d of ['Apprentice', 'Expert'] as const)
    it(`Runas regras locais ${d}`, () => {
      const r = run(S.fill(S.RUNES_LOGIC, d));
      expect(r.s.diagnostics, JSON.stringify(r.s.diagnostics)).toEqual([]);
      expect(result(r)).toBe('VICTORY');
    });
  for (const d of ['Apprentice', 'Expert'] as const)
    it(`Sudoku backtracking ${d}`, () => {
      const r = run(S.fill(S.SUDOKU_BACKTRACK, d));
      expect(r.s.diagnostics, JSON.stringify(r.s.diagnostics)).toEqual([]);
      expect(result(r)).toBe('VICTORY');
    });
  for (const [d, level] of [
    ['Apprentice', 1],
    ['Apprentice', 2],
    ['Expert', 1],
    ['Expert', 2],
    ['Master', 1],
    ['Master', 2],
  ] as const)
    it(`Espelhos força bruta ${d} ${level}`, () => {
      const r = run(S.fill(S.MIRRORS_BRUTE, d, level));
      expect(r.s.diagnostics, JSON.stringify(r.s.diagnostics)).toEqual([]);
      expect(result(r)).toBe('VICTORY');
    });
  it('Circuito NOT', () => {
    const r = run(S.CIRCUIT_NOT);
    expect(r.s.diagnostics, JSON.stringify(r.s.diagnostics)).toEqual([]);
    expect(result(r)).toBe('VICTORY');
  });
  for (const level of [1, 2])
    it(`Autômato ${level}`, () => {
      const r = run(S.fill(S.LIFE_SHAPES, 'Apprentice', level));
      expect(r.s.diagnostics, JSON.stringify(r.s.diagnostics)).toEqual([]);
      expect(result(r)).toBe('VICTORY');
    });
  for (const [d, level] of [
    ['Apprentice', 1],
    ['Apprentice', 2],
    ['Expert', 1],
  ] as const)
    it(`Xadrez busca por experimento ${d} ${level}`, () => {
      const r = run(S.fill(S.CHESS_SEARCH, d, level));
      expect(r.s.diagnostics, JSON.stringify(r.s.diagnostics)).toEqual([]);
      expect(result(r)).toBe('VICTORY');
    });
  for (const d of ['Apprentice', 'Expert', 'Master'] as const)
    it(`Cerco guloso por cobertura ${d}`, () => {
      const r = run(S.fill(S.TOWERS_GREEDY, d));
      expect(r.s.diagnostics, JSON.stringify(r.s.diagnostics)).toEqual([]);
      expect(result(r)).toBe('VICTORY');
    });
  for (const d of ['Apprentice', 'Expert', 'Master'] as const)
    it(`Tetraminós heurística de alturas ${d}`, { timeout: 120_000 }, () => {
      const r = run(S.fill(S.TETRO_HEURISTIC, d), 40_000_000);
      expect(r.s.diagnostics, JSON.stringify(r.s.diagnostics)).toEqual([]);
      expect(result(r)).toBe('VICTORY');
    });
});
