import { describe, expect, it } from 'vitest';
import { runDungeon } from './dun07';
import { evadeMaze } from './evasion07';
import { BASIC } from './fight07';
import { strategy07 } from './strategies07';

const validation = Array.from({ length: 30 }, (_, i) => 81 + i);

describe.runIf(!!process.env['BALANCE_FINAL'])('evasão no labirinto corrompido', () => {
  it('compara fuga e combate opcional sob as mesmas condições', () => {
    const seeds = process.env['BALANCE_FINAL'] === 'adjust' ? [31, 32, 33, 34, 35] : validation;
    for (const [name, code] of Object.entries({
      M: strategy07('M', 'Maze'),
      simple: evadeMaze('simple'),
      distance: evadeMaze('distance'),
      memory: evadeMaze('memory'),
      replan: strategy07('P', 'Maze'),
      N: strategy07('N', 'Maze'),
    })) {
      const results = seeds.map((seed) =>
        runDungeon(code, { seed, biome: 'Maze', level: 8, gear: BASIC, bag: { minor_health: 3 } }),
      );
      expect(results.flatMap((result) => (result.error ? [result.error] : []))).toEqual([]);
      console.log('EVASION_FINAL', JSON.stringify({ name, results }));
    }
  }, 120_000);
});
