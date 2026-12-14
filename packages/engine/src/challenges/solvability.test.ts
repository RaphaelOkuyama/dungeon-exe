import { describe, expect, it } from 'vitest';
import { CHESS_PUZZLES, fromFen, mateIn } from './chess';
import { circuitsRules } from './circuits';
import { DIFFICULTIES, type Ctx, type Plain, type Rules } from './core';
import { lifeRules } from './life';
import { MIRROR_LEVELS, mirrorsRules, solveMirrors } from './mirrors';
import { runesRules } from './runes';
import { SOKOBAN_MAPS, solveSoko } from './sokoban';
import { countSolutions, makeSudoku, validFull } from './sudoku';

const ctx: Ctx = { tick: 0, artifact: null, costs: { sense: 1, action: 5 } };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (r: Rules<any>, g: unknown, name: string, ...a: Plain[]) => r.api[name]!.fn(g, a, ctx);

describe('resolubilidade (solucionadores internos)', () => {
  for (const difficulty of DIFFICULTIES)
    SOKOBAN_MAPS[difficulty].forEach((map, index) =>
      it(`Sokoban ${difficulty} ${index + 1} tem solução`, { timeout: 30_000 }, () => {
        expect(solveSoko(map), map.join('/')).not.toBeNull();
      }),
    );
  it('todas as salas de espelhos têm solução', () => {
    for (const d of DIFFICULTIES)
      MIRROR_LEVELS[d].forEach((_, i) => {
        const g = mirrorsRules.create(d, i + 1, 1, null);
        expect(solveMirrors(g), `${d} ${i + 1}`).not.toBeNull();
      });
  });
  it('1000 Sudokus 4×4 têm solução única e válida', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const { puzzle, solution } = makeSudoku(4, 6, seed);
      expect(countSolutions(4, puzzle)).toBe(1);
      expect(validFull(4, solution)).toBe(true);
    }
  });
  it('Sudokus 9×9 (32 e 26 pistas) têm solução única', { timeout: 120_000 }, () => {
    for (const clues of [32, 26])
      for (let seed = 1; seed <= 25; seed++)
        expect(countSolutions(9, makeSudoku(9, clues, seed).puzzle)).toBe(1);
  });
  for (const [d, n] of [
    ['apprentice', 1000],
    ['expert', 300],
  ] as const)
    it(`Campo de Runas ${d}: ${n} sementes dedutíveis a partir do centro`, { timeout: 120_000 }, () => {
      let ok = 0;
      for (let seed = 1; seed <= n; seed++) {
        const g = runesRules.create(d, 1, seed, null);
        const c = Math.floor(g.n / 2);
        expect(call(runesRules, g, 'reveal_tile', c, c)).not.toBe(-1);
        if (g.deducible) ok++;
      }
      expect(ok).toBe(n);
    });
  it('problemas de xadrez: mate exatamente no número de lances pedido', () => {
    for (const d of DIFFICULTIES)
      for (const P of CHESS_PUZZLES[d]) {
        const p = fromFen(P.fen);
        expect(mateIn(p, P.moves), P.label).toBe(true);
        expect(mateIn(p, P.moves - 1), P.label).toBe(false);
      }
  });
  const life = (d: (typeof DIFFICULTIES)[number], level: number, cells: [number, number][]) => {
    const g = lifeRules.create(d, level, 1, null);
    for (const [x, y] of cells) call(lifeRules, g, 'set_cell', x, y, true);
    while (lifeRules.status(g) === 'ACTIVE') call(lifeRules, g, 'advance_generation');
    return lifeRules.status(g);
  };
  it('autômatos: cada nível tem padrão vencedor dentro do orçamento', () => {
    expect(
      life('apprentice', 1, [
        [4, 4],
        [5, 4],
        [4, 5],
        [5, 5],
      ]),
    ).toBe('VICTORY');
    expect(
      life('apprentice', 2, [
        [4, 5],
        [5, 5],
        [6, 5],
      ]),
    ).toBe('VICTORY');
    expect(
      life('expert', 1, [
        [2, 1],
        [3, 2],
        [1, 3],
        [2, 3],
        [3, 3],
      ]),
    ).toBe('VICTORY');
    // achado por busca exaustiva (caixa 4×5, até 6 células): população 68 na geração 26
    expect(
      life('expert', 2, [
        [6, 6],
        [6, 9],
        [7, 9],
        [8, 9],
        [6, 10],
        [9, 10],
      ]),
    ).toBe('VICTORY');
    // pulsar: período 3, 48 células
    const q: [number, number][] = [];
    for (const [a, b] of [
      [2, 1],
      [3, 1],
      [4, 1],
      [2, 6],
      [3, 6],
      [4, 6],
      [1, 2],
      [1, 3],
      [1, 4],
      [6, 2],
      [6, 3],
      [6, 4],
    ] as const)
      for (const [sx, sy] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ] as const)
        q.push([8 + sx * a, 8 + sy * b]);
    expect(new Set(q.map((p) => p.join())).size).toBe(48);
    expect(life('master', 1, q)).toBe('VICTORY');
  });
  it('circuitos: cada problema tem montagem dentro do limite de portas', () => {
    const build = (d: (typeof DIFFICULTIES)[number], level: number, gates: [string, ...number[]][]) => {
      const g = circuitsRules.create(d, level, 1, null);
      const ids: number[] = [];
      for (const [kind] of gates) ids.push(call(circuitsRules, g, 'place_component', kind) as number);
      const ref = (v: number) => (v > 0 ? v : ids[-v]!); // >0: entrada ou saída; <=0: porta de índice -v
      gates.forEach(([, ...src], k) =>
        src.forEach((s, slot) => call(circuitsRules, g, 'connect_components', ref(s), ids[k]!, slot)),
      );
      return { g, ref };
    };
    const done = (g: unknown, outs: [number, number][]) => {
      for (const [src, out] of outs) call(circuitsRules, g, 'connect_components', src, out, 0);
      return (call(circuitsRules, g, 'submit_circuit') as { t: Plain[] }).t[0];
    };
    let b = build('apprentice', 1, [['Not', 1]]);
    expect(done(b.g, [[b.ref(0), 2]])).toBe(true);
    b = build('apprentice', 2, [
      ['Not', 2],
      ['And', 1, 0],
    ]);
    expect(done(b.g, [[b.ref(-1), 3]])).toBe(true);
    b = build('apprentice', 3, [
      ['And', 1, 2],
      ['Or', 1, 2],
      ['And', 3, -1],
      ['Or', 0, -2],
    ]);
    expect(done(b.g, [[b.ref(-3), 4]])).toBe(true);
    b = build('expert', 1, [
      ['Or', 1, 2],
      ['And', 1, 2],
      ['Not', -1],
      ['And', 0, -2],
    ]);
    expect(done(b.g, [[b.ref(-3), 3]])).toBe(true);
    b = build('expert', 2, [
      ['Xor', 1, 2],
      ['And', 1, 2],
    ]);
    expect(
      done(b.g, [
        [b.ref(0), 3],
        [b.ref(-1), 4],
      ]),
    ).toBe(true);
    b = build('expert', 3, [
      ['Not', 2],
      ['And', 1, 0],
      ['Xor', 1, 2],
      ['Not', -2],
    ]);
    expect(
      done(b.g, [
        [b.ref(-1), 3],
        [b.ref(-3), 4],
      ]),
    ).toBe(true);
    // somador completo com 9 NAND (A=1, B=2, Cin=3; S=4, Cout=5)
    b = build('master', 1, [
      ['Nand', 1, 2],
      ['Nand', 1, 0],
      ['Nand', 2, 0],
      ['Nand', -1, -2],
      ['Nand', -3, 3],
      ['Nand', -3, -4],
      ['Nand', 3, -4],
      ['Nand', -5, -6],
      ['Nand', -4, 0],
    ]);
    expect(
      done(b.g, [
        [b.ref(-7), 4],
        [b.ref(-8), 5],
      ]),
    ).toBe(true);
    // seletor: (A nand ¬S) nand (B nand S)
    b = build('master', 2, [
      ['Not', 3],
      ['Nand', 1, 0],
      ['Nand', 2, 3],
      ['Nand', -1, -2],
    ]);
    expect(done(b.g, [[b.ref(-3), 4]])).toBe(true);
  });
});
