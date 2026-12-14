import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runEncounter, KIT, type EncResult } from './enc06';
import { bossS, bossY } from './boss07';
import { stratG, stratH } from './strategies06';

/**
 * Famílias de estratégia contra os chefes (07, bloco D), Python real no harness da 06. G = tático corpo a corpo da 06
 * (sem sincronizar com o aviso), S = corpo a corpo sincronizado, Y = híbrido, H = mágico da 06.
 */
const S: Record<string, [string, (e: string) => string]> = {
  G: ['G — corpo a corpo tático (06)', stratG],
  S: ['S — corpo a corpo sincronizado', bossS],
  Y: ['Y — híbrido', bossY],
  H: ['H — mágico (06)', stratH],
};
const BOSSES: [string, string, string][] = [
  ['slime_king', 'SlimeKing', 'Rei dos Slimes'],
  ['skeleton_emperor', 'SkeletonEmperor', 'Imperador Esqueleto'],
  ['ancient_hydra', 'AncientHydra', 'Hidra Ancestral'],
];
const BAG = { greater_health: 3, antidote: 2, greater_mana: 2 };
const go = (enc: string, c: string, id: string, level: number, seed: number) =>
  runEncounter(enc, S[id]![1](c), { level, seed, gear: KIT, bag: BAG, maxTicks: 30000 });

describe('famílias contra chefes', () => {
  it('o Rei dos Slimes cai por duas famílias (híbrida e mágica); o tático corpo a corpo da 06 perde', () => {
    expect(go('slime_king', 'SlimeKing', 'Y', 10, 1).result).toBe('VICTORY');
    expect(go('slime_king', 'SlimeKing', 'H', 10, 1).result).toBe('VICTORY');
    expect(go('slime_king', 'SlimeKing', 'G', 10, 1).result).not.toBe('VICTORY');
  });
});

describe.runIf(!!process.env['BALANCE'])('relatório (BALANCE=1)', () => {
  it('gera docs/balance-07-bosses.md', () => {
    const out = [
      '# Balanceamento 07 — famílias de estratégia contra chefes',
      '',
      'Gerado por `BALANCE=1 npx vitest run apps/game/src/balance/bosses07.balance.test.ts`. Kit raro +2/+3 da 06 (nenhuma peça de chefe), 3 poções de vida superiores, 2 de mana, 2 antídotos. Sementes 1–5; limite 30 000 ticks. Cenário semeado (não é progressão). Avisos dos chefes com os valores da 06 (a varredura ×2/×2,5/×3 está em docs/balance-07.md).',
      '',
      '| Chefe | Nível | Estratégia | Vitórias | Vida restante (mediana, %) | Dano causado | Dano recebido | Ticks | Desfechos |',
      '|---|---|---|---|---|---|---|---|---|',
    ];
    const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
    for (const [enc, c, name] of BOSSES)
      for (const level of [8, 10, 12])
        for (const id of Object.keys(S)) {
          const rs: EncResult[] = [1, 2, 3, 4, 5].map((seed) => go(enc, c, id, level, seed));
          const won = rs.filter((r) => r.result === 'VICTORY');
          const kinds: Record<string, number> = {};
          for (const r of rs) kinds[r.result] = (kinds[r.result] ?? 0) + 1;
          out.push(
            `| ${name} | ${level} | ${S[id]![0]} | ${won.length}/5 | ${won.length ? med(won.map((r) => Math.round((100 * r.hpLeft) / r.maxHp))) : '—'} | ${med(rs.map((r) => r.dealt))} | ${med(rs.map((r) => r.taken))} | ${med(rs.map((r) => r.ticks))} | ${Object.entries(
              kinds,
            )
              .map(([k, v]) => `${k} ${v}`)
              .join(', ')} |`,
          );
        }
    writeFileSync('docs/balance-07-bosses.md', out.join('\n') + '\n');
  }, 3_600_000);
});
