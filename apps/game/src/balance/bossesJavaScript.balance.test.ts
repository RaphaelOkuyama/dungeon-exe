import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { tacticalBoss } from './bossFinal';
import { KIT, runEncounter, type EncResult } from './enc06';
import { JS_SLIME_MELEE, jsMagic, jsTacticalBoss } from './javascriptBosses';
import { stratH } from './strategies06';

const bosses = [
  ['slime_king', 'SlimeKing', 8],
  ['skeleton_emperor', 'SkeletonEmperor', 10],
  ['ancient_hydra', 'AncientHydra', 10],
] as const;
// Mesmo kit, bolsa, níveis e sementes da matriz Python de `boss-final.balance.test.ts`.
const bag = { greater_health: 3, antidote: 2, greater_mana: 2 };
const validation = [41, 42, 43, 44, 45, 46, 47, 48, 49, 50];
const styles = {
  melee: [(e: string) => tacticalBoss(e, 'melee'), (e: string) => jsTacticalBoss(e, 'melee')],
  defensive: [(e: string) => tacticalBoss(e, 'defensive'), (e: string) => jsTacticalBoss(e, 'defensive')],
  magic: [stratH, jsMagic],
  hybrid: [(e: string) => tacticalBoss(e, 'hybrid'), (e: string) => jsTacticalBoss(e, 'hybrid')],
} as const;

const fight = (boss: string, code: string, level: number, seed: number, language: 'python' | 'javascript') =>
  runEncounter(boss, code, { seed, level, gear: KIT, bag, maxTicks: 30_000, language });

describe('chefes com o Assassino', () => {
  it('vence o Rei dos Slimes corpo a corpo nas dez sementes de avaliação', () => {
    for (let seed = 201; seed <= 210; seed++) {
      const result = fight('slime_king', JS_SLIME_MELEE, 8, seed, 'javascript');
      expect(result.result, `seed ${seed}`).toBe('VICTORY');
      expect(result.elementalDamage).toBe(0);
    }
  });
  for (const [boss, constant, level] of bosses)
    it(`${boss}: defesa física e magia vencem em JavaScript como em Python`, () => {
      for (const style of ['defensive', 'magic'] as const)
        for (const seed of validation.slice(0, 2)) {
          const result = fight(boss, styles[style][1](constant), level, seed, 'javascript');
          expect(result.error, `${style} ${seed}`).toBeUndefined();
          expect(result.result, `${style} ${seed}`).toBe('VICTORY');
          if (style === 'defensive') expect(result.elementalDamage).toBe(0);
        }
    });
});

describe.runIf(!!process.env['BOSS_JS'])('matriz de chefes Python × JavaScript', () => {
  it('compara as quatro famílias nas dez sementes', () => {
    const summary = (rows: EncResult[]) => ({
      wins: rows.filter((r) => r.result === 'VICTORY').length,
      defeats: rows.filter((r) => r.result === 'DEFEAT').length,
      ticks: rows.map((r) => r.ticks),
      taken: rows.map((r) => r.taken),
      hpLeft: rows.map((r) => r.hpLeft),
      instructions: rows.map((r) => r.instructions),
      errors: rows.flatMap((r) => (r.error ? [r.error] : [])),
    });
    const table = bosses.map(([boss, constant, level]) => ({
      boss,
      level,
      styles: Object.fromEntries(
        Object.entries(styles).map(([name, [py, js]]) => [
          name,
          {
            python: summary(validation.map((seed) => fight(boss, py(constant), level, seed, 'python'))),
            javascript: summary(
              validation.map((seed) => fight(boss, js(constant), level, seed, 'javascript')),
            ),
          },
        ]),
      ),
    }));
    writeFileSync(
      process.env['BOSS_JS_OUT'] ?? 'docs/benchmarks/bosses-14.1.json',
      JSON.stringify({ seeds: validation, gear: KIT, bag, table }, null, 2) + '\n',
    );
    for (const row of table)
      for (const result of Object.values(row.styles)) expect(result.javascript.errors).toEqual([]);
  }, 600_000);
});
