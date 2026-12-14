import { describe, expect, it } from 'vitest';
import { tacticalBoss } from './bossFinal';
import { KIT, runEncounter } from './enc06';
import { stratB, stratH } from './strategies06';

const bosses = [
  ['slime_king', 'SlimeKing', 8],
  ['skeleton_emperor', 'SkeletonEmperor', 10],
  ['ancient_hydra', 'AncientHydra', 10],
] as const;
const strategies = {
  naive: stratB,
  melee: (enc: string) => tacticalBoss(enc, 'melee'),
  defensive: (enc: string) => tacticalBoss(enc, 'defensive'),
  magic: stratH,
  hybrid: (enc: string) => tacticalBoss(enc, 'hybrid'),
};
const bag = { greater_health: 3, antidote: 2, greater_mana: 2 };
const validation = [41, 42, 43, 44, 45, 46, 47, 48, 49, 50];

function run(seeds: readonly number[]) {
  return bosses.map(([boss, constant, level]) => ({
    boss,
    level,
    results: Object.entries(strategies).map(([strategy, code]) => {
      const results = seeds.map((seed) =>
        runEncounter(boss, code(constant), { seed, level, gear: KIT, bag, maxTicks: 30_000 }),
      );
      expect(results.flatMap((result) => (result.error ? [result.error] : []))).toEqual([]);
      return { strategy, wins: results.filter((result) => result.result === 'VICTORY').length, results };
    }),
  }));
}

it('cada chefe aceita magia e combate físico; o ataque ingênuo continua em desvantagem', () => {
  for (const { boss, results } of run(validation.slice(0, 2))) {
    expect(results.find((s) => s.strategy === 'naive')?.wins, boss).toBe(0);
    expect(results.find((s) => s.strategy === 'defensive')?.wins, boss).toBe(2);
    expect(results.find((s) => s.strategy === 'magic')?.wins, boss).toBe(2);
    expect(
      results.find((s) => s.strategy === 'defensive')?.results.every((r) => r.elementalDamage === 0),
      boss,
    ).toBe(true);
  }
});

describe.runIf(!!process.env['BALANCE_FINAL'])('matriz final de chefes', () => {
  it('executa a matriz Python com kit pré-chefe comum a todas as famílias', () => {
    const seeds = process.env['BALANCE_FINAL'] === 'adjust' ? [6, 7, 8, 9, 10] : validation;
    console.log('BOSS_FINAL', JSON.stringify({ seeds, gear: KIT, bag, bosses: run(seeds) }));
  });
});
