import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AvailableLanguage } from '@dungeon/scripting';
import { tacticalBoss } from './bossFinal';
import { fightCSharp } from './csharpStrategies';
import { fightGo } from './goStrategies';
import { fightC } from './cStrategies';
import { fightCpp } from './cppStrategies';
import { fightRust } from './rustStrategies';
import { KIT, runEncounter, type EncResult } from './enc06';
import { javaMagic, javaTacticalBoss } from './javaBosses';
import { jsMagic, jsTacticalBoss } from './javascriptBosses';
import { stratH } from './strategies06';

const bosses = [
  ['slime_king', 'SlimeKing', 8],
  ['skeleton_emperor', 'SkeletonEmperor', 10],
  ['ancient_hydra', 'AncientHydra', 10],
] as const;
// Mesmo kit, bolsa, níveis e sementes das matrizes Python e JavaScript.
const bag = { greater_health: 3, antidote: 2, greater_mana: 2 };
const validation = [41, 42, 43, 44, 45, 46, 47, 48, 49, 50];
const tactical = (style: 'melee' | 'defensive' | 'hybrid') => ({
  python: (e: string) => tacticalBoss(e, style),
  javascript: (e: string) => jsTacticalBoss(e, style),
  java: (e: string) => javaTacticalBoss(e, style),
  csharp: (e: string) => fightCSharp(e, style === 'hybrid', style !== 'melee', style === 'hybrid'),
  go: (e: string) => fightGo(e, style === 'hybrid', style !== 'melee', style === 'hybrid'),
  c: (e: string) => fightC(e, style === 'hybrid', style !== 'melee', style === 'hybrid'),
  cpp: (e: string) => fightCpp(e, style === 'hybrid', style !== 'melee', style === 'hybrid'),
  rust: (e: string) => fightRust(e, style === 'hybrid', style !== 'melee', style === 'hybrid'),
});
const styles = {
  melee: tactical('melee'),
  defensive: tactical('defensive'),
  magic: {
    python: stratH,
    javascript: jsMagic,
    java: javaMagic,
    csharp: (e: string) => fightCSharp(e),
    go: (e: string) => fightGo(e),
    c: (e: string) => fightC(e),
    cpp: (e: string) => fightCpp(e),
    rust: (e: string) => fightRust(e),
  },
  hybrid: tactical('hybrid'),
};

const fight = (boss: string, code: string, level: number, seed: number, language: AvailableLanguage) =>
  runEncounter(boss, code, { seed, level, gear: KIT, bag, maxTicks: 30_000, language });

describe('chefes com o Paladino', () => {
  for (const [boss, constant, level] of bosses)
    it(`${boss}: corpo a corpo, escudo, magia e híbrido vencem em Java com sementes novas`, () => {
      for (const [style, sources] of Object.entries(styles))
        for (const seed of [201, 202, 203]) {
          const result = fight(boss, sources.java(constant), level, seed, 'java');
          expect(result.error, `${style} ${seed}`).toBeUndefined();
          expect(result.result, `${style} ${seed}`).toBe('VICTORY');
          if (style === 'melee' || style === 'defensive') expect(result.elementalDamage).toBe(0);
        }
    });
});

describe.runIf(
  !!process.env['BOSS_JAVA'] ||
    !!process.env['BOSS_CSHARP'] ||
    !!process.env['BOSS_GO'] ||
    !!process.env['BOSS_C'] ||
    !!process.env['BOSS_CPP'] ||
    !!process.env['BOSS_RUST'],
)('matriz de chefes por linguagem', () => {
  it('compara as quatro famílias nas dez sementes', () => {
    const summary = (rows: EncResult[]) => ({
      wins: rows.filter((r) => r.result === 'VICTORY').length,
      defeats: rows.filter((r) => r.result === 'DEFEAT').length,
      ticks: rows.map((r) => r.ticks),
      taken: rows.map((r) => r.taken),
      hpLeft: rows.map((r) => r.hpLeft),
      instructions: rows.map((r) => r.instructions),
      errors: [...new Set(rows.flatMap((r) => (r.error ? [r.error] : [])))],
    });
    const languages: AvailableLanguage[] = ['python', 'javascript', 'java'];
    if (process.env['BOSS_CSHARP']) languages.push('csharp');
    if (process.env['BOSS_GO']) languages.push('go');
    if (process.env['BOSS_C']) languages.push('c');
    if (process.env['BOSS_CPP']) languages.push('cpp');
    if (process.env['BOSS_RUST']) languages.push('rust');
    const table = bosses.map(([boss, constant, level]) => ({
      boss,
      level,
      styles: Object.fromEntries(
        Object.entries(styles).map(([name, sources]) => [
          name,
          Object.fromEntries(
            languages.map((language) => [
              language,
              summary(
                validation.map((seed) => fight(boss, sources[language](constant), level, seed, language)),
              ),
            ]),
          ),
        ]),
      ),
    }));
    const output =
      process.env['BOSS_RUST_OUT'] ??
      process.env['BOSS_CPP_OUT'] ??
      process.env['BOSS_C_OUT'] ??
      process.env['BOSS_GO_OUT'] ??
      process.env['BOSS_CSHARP_OUT'] ??
      process.env['BOSS_JAVA_OUT'];
    if (output)
      writeFileSync(output, JSON.stringify({ seeds: validation, gear: KIT, bag, table }, null, 2) + '\n');
    for (const row of table)
      for (const [style, result] of Object.entries(row.styles)) {
        console.log(
          row.boss,
          style,
          Object.entries(result).map(([id, r]) => `${id} ${r.wins}/10 hp ${Math.min(...r.hpLeft)}`),
        );
        expect(result['java']!.errors).toEqual([]);
        if (result['csharp']) expect(result['csharp'].errors).toEqual([]);
        if (result['c']) expect(result['c'].errors).toEqual([]);
      }
  }, 600_000);
});
