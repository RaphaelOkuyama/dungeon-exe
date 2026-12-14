import { describe, expect, it } from 'vitest';
import {
  DIR4,
  generateValid,
  genDungeon,
  genMaze,
  terrAt,
  trapCells,
  validate,
  type DunKind,
} from './dungeon';

describe('geração de masmorras', () => {
  it('preserva a árvore clássica e abre ciclos controlados no labirinto corrompido', () => {
    const surplusEdges = (s: ReturnType<typeof genMaze>) => {
      let cells = 0;
      let edges = 0;
      for (let y = 0; y < s.h; y++)
        for (let x = 0; x < s.w; x++) {
          if (terrAt(s, x, y) === 'wall') continue;
          cells++;
          edges += DIR4.filter(([dx, dy]) => terrAt(s, x + dx, y + dy) !== 'wall').length;
        }
      return edges / 2 - cells + 1;
    };
    const classic = genMaze('classic', 42, 7);
    const corrupted = genDungeon('corrupted', 'maze', 42, 7);
    expect(surplusEdges(classic)).toBe(0);
    expect(corrupted.gen).toBe(3);
    expect(surplusEdges(corrupted)).toBeGreaterThan(0);
    expect(surplusEdges(corrupted)).toBeLessThanOrEqual(4);
  });
  it('mesma seed produz o mesmo mapa; seeds diferentes mudam', () => {
    for (const k of ['crypt', 'crystal', 'maze'] as DunKind[]) {
      const a = genDungeon('x', k, 42, k === 'maze' ? 7 : 0);
      const b = genDungeon('x', k, 42, k === 'maze' ? 7 : 0);
      const c = genDungeon('x', k, 43, k === 'maze' ? 7 : 0);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      expect(a.terr).not.toBe(c.terr);
    }
  });
  it('seeds geram masmorras válidas (amostra)', () => {
    const fails: string[] = [];
    for (const [k, size] of [
      ['crypt', 0],
      ['crystal', 0],
      ['maze', 5],
      ['maze', 9],
    ] as [DunKind, number][])
      for (let seed = 1; seed <= 60; seed++) {
        const r = generateValid('t', k, seed, size);
        if (!r.site) fails.push(`${k}${size}:${seed}:${r.error}`);
        else expect(validate(r.site).ok).toBe(true);
      }
    expect(fails).toEqual([]);
  });
  it('1000 seeds reproduzíveis entre tipos e tamanhos: todas válidas, entrada fora de armadilhas, determinísticas', () => {
    const plan: [DunKind, number, number][] = [
      ['crypt', 0, 300],
      ['crystal', 0, 300],
      ['maze', 5, 80],
      ['maze', 7, 80],
      ['maze', 9, 80],
      ['maze', 11, 80],
      ['maze', 15, 80],
    ];
    const fails: string[] = [];
    let n = 0;
    let tries = 0;
    for (const [k, size, count] of plan)
      for (let i = 0; i < count; i++) {
        const seed = 10_000 + i * 7919;
        const r = generateValid('t', k, seed, size);
        n++;
        tries += r.tries;
        if (!r.site) {
          fails.push(`${k}${size}:${seed}:${r.error}`);
          continue;
        }
        const s = r.site;
        if (!validate(s).ok) fails.push(`${k}${size}:${seed}: inválida`);
        for (const o of s.objs)
          if (
            o.kind === 'trap' &&
            o.sub !== 'crumble' &&
            trapCells(s, o).some(([x, y]) => x === s.entry[0] && y === s.entry[1])
          )
            fails.push(`${k}${size}:${seed}: armadilha na entrada`);
        if (i % 50 === 0)
          expect(JSON.stringify(generateValid('t', k, seed, size).site)).toBe(JSON.stringify(s));
      }
    expect(n).toBe(1000);
    expect(fails).toEqual([]);
    // tentativas por masmorra ficam bem abaixo do limite (genTries)
    expect(tries / n).toBeLessThan(3);
  });
});
