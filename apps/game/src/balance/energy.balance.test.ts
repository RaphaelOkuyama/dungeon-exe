import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG, TECHS } from '@dungeon/engine';
import { Session } from '../runtime/session';

/**
 * Revisão econômica da energia (04.1): custo de energia por 100 ticks nominais × cenário, interpretador real,
 * 10 sementes, 30 min simulados. Só roda com BALANCE=1 e grava docs/balance-04.1.md.
 * O custo é variado em memória (CONFIG.energy.milliPerTick) e restaurado ao fim; nada do jogo é alterado pelo teste.
 */
const RUN = !!process.env['BALANCE'];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const HORIZON = 180_000;
const L = (...l: string[]) => l.join('\n');
const E = CONFIG.energy as unknown as { milliPerTick: number };
const ORIGINAL = E.milliPerTick;

const loop = (pre: string[], n: number) =>
  L(
    ...pre,
    'while True:',
    `    for y in range(${n}):`,
    `        for x in range(${n}):`,
    '            if enemy_nearby():',
    '                attack()',
    '            if can_collect():',
    '                collect()',
    '            move(East)',
    '        move(North)',
  );
const chain = (pre: string[], kind: string, n: number, extra: string[] = []) =>
  L(
    ...pre,
    'while True:',
    `    for y in range(${n}):`,
    `        for x in range(${n}):`,
    '            if get_enemy_type() == Enemy.Slime:',
    '                clear_tile()',
    '            if get_tile_type() == Tile.Stone:',
    '                prepare_circle()',
    `            if can_summon(Enemy.${kind}):`,
    `                summon(Enemy.${kind})`,
    ...extra.map((x) => '                ' + x),
    '            while get_enemy_state() == EnemyState.Materializing:',
    '                wait(10)',
    '            while can_attack():',
    '                attack()',
    '            collect()',
    '            move(East)',
    '        move(North)',
  );

interface Sc {
  name: string;
  n: number;
  code: (on: boolean) => string;
  start?: Record<string, number>;
}
const RICH = { jelly: 9000, bones: 900, crystals: 900, cores: 200, runes: 200, coins: 99000 };
const mode = (on: boolean) => (on ? ['set_energy_mode(EnergyMode.Auto)'] : []);
const SCENARIOS: Sc[] = [
  { name: 'Slimes (limitado pelo respawn)', n: 1, code: (on) => loop(mode(on), 1) },
  { name: 'Patrulha 3×3 (limitado por movimento e combate)', n: 3, code: (on) => loop(mode(on), 3) },
  { name: 'Esqueletos 2×2', n: 2, code: (on) => chain(mode(on), 'Skeleton', 2), start: RICH },
  {
    name: 'Elementais de Cristal 2×2',
    n: 2,
    code: (on) => chain(mode(on), 'CrystalElemental', 2),
    start: RICH,
  },
  { name: 'Golens 2×2', n: 2, code: (on) => chain(mode(on), 'Golem', 2), start: RICH },
  {
    name: 'Guardiões Rúnicos 2×2 (ciclo simples, sem ordenação)',
    n: 2,
    code: (on) => chain(mode(on), 'RuneGuardian', 2),
    start: RICH,
  },
];
const RATES = [10, 20, 30, 50]; // milésimos de energia por tick nominal = 1, 2, 3 e 5 energias por 100 ticks

const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
const row = (a: number[]) => `${med(a)} (${Math.min(...a)}–${Math.max(...a)})`;

function runOne(sc: Sc, seed: number, on: boolean, rate: number, supply: boolean, cap?: number) {
  E.milliPerTick = rate;
  const s = new Session(undefined, seed);
  const w = s.world;
  w.state.techs = TECHS.map((t) => t.id);
  w.state.introDone = true;
  w.expand(sc.n);
  Object.assign(w.state, { energy: 200, ...(sc.start ?? {}) });
  if (cap) w.state.eco.caps.energy = cap;
  s.runCode(supply ? sc.code(on) : sc.code(on));
  s.advance(HORIZON);
  const l = w.state.eco.ledger;
  const out = {
    err: s.runState === 'ERROR',
    value:
      l.produced.coins +
      l.produced.jelly +
      l.produced.bones +
      l.produced.crystals +
      l.produced.cores +
      l.produced.runes,
    ePro: l.produced.energy,
    eCon: l.consumed.energy,
    eWaste: l.wasted.energy,
    acts: w.stats.energizedActions,
    ticks: w.state.tick,
    kills: Object.values(w.stats.monsterKills).reduce((a, b) => a + b, 0) + w.stats.kills,
  };
  E.milliPerTick = ORIGINAL;
  return out;
}

describe.skipIf(!RUN)('balanceamento da energia (BALANCE=1)', () => {
  it('custo × cenário, 10 sementes, 30 min', { timeout: 900_000 }, () => {
    const md: string[] = [
      '# Revisão econômica da energia (04.1)',
      '',
      `Gerado por \`BALANCE=1 npx vitest run apps/game/src/balance/energy.balance.test.ts\`. Interpretador completo, ${SEEDS.length} sementes, ${HORIZON / 6000} min simulados. Estoque inicial de energia: 200, **sem reposição** (mede o que 200 energias compram em cada custo). Valor produzido = soma de moedas, gelatina, ossos, cristais, núcleos e runas que entraram no estoque. Células: mediana (mín–máx).`,
      '',
    ];
    for (const sc of SCENARIOS) {
      md.push(
        `## ${sc.name}`,
        '',
        '| Custo (energia/100 ticks) | Valor produzido | Δ vs sem energia | Energia gasta | Ações energizadas | Valor extra por energia gasta |',
        '|---|---|---|---|---|---|',
      );
      const base = SEEDS.map((sd) => runOne(sc, sd, false, ORIGINAL, false));
      expect(base.some((b) => b.err)).toBe(false);
      md.push(`| desligada | ${row(base.map((b) => b.value))} | — | 0 | 0 | — |`);
      for (const r of RATES) {
        const runs = SEEDS.map((sd) => runOne(sc, sd, true, r, false));
        expect(
          runs.some((b) => b.err),
          sc.name,
        ).toBe(false);
        const dv = runs.map((x, i) => x.value - base[i]!.value);
        const per = runs.map((x, i) =>
          x.eCon > 0 ? Math.round(((x.value - base[i]!.value) / x.eCon) * 100) / 100 : 0,
        );
        md.push(
          `| ${r / 10} | ${row(runs.map((x) => x.value))} | ${row(dv)} | ${row(runs.map((x) => x.eCon))} | ${row(runs.map((x) => x.acts))} | ${row(per)} |`,
        );
      }
      md.push('');
    }
    // cadeia integrada: elementais de energia sustentam o modo automático (sustentabilidade)
    const integrated: Sc = {
      name: 'Cadeia integrada',
      n: 2,
      code: (on) => chain(mode(on), 'EnergyElemental', 2),
      start: RICH,
    };
    md.push(
      '## Cadeia integrada: Elementais de Energia sustentando o modo automático',
      '',
      '| Custo | Capacidade | Energia produzida | Energia gasta | Desperdício | % do que foi produzido que se perdeu | Estoque final | Ações energizadas |',
      '|---|---|---|---|---|---|---|---|',
    );
    for (const cap of [200, 400]) {
      for (const r of RATES) {
        const runs = SEEDS.map((sd) => runOne(integrated, sd, true, r, true, cap));
        expect(runs.some((x) => x.err)).toBe(false);
        const lost = runs.map((x) => (x.ePro ? Math.round((x.eWaste / x.ePro) * 100) : 0));
        md.push(
          `| ${r / 10} | ${cap} | ${row(runs.map((x) => x.ePro))} | ${row(runs.map((x) => x.eCon))} | ${row(runs.map((x) => x.eWaste))} | ${row(lost)}% | — | ${row(runs.map((x) => x.acts))} |`,
        );
      }
    }
    md.push('');
    // catalisadores: valor líquido em criaturas lentas (Elemental de Cristal 2×2), sem energia
    const cat = (extra: string[], pre: string[] = []) => chain(pre, 'CrystalElemental', 2, extra);
    const variants: [string, string][] = [
      ['sem catalisador', cat([])],
      [
        'catalisador em toda invocação',
        cat(['if get_resource(Resource.Catalyst) == 0:', '    craft_catalyst(1)', 'use_catalyst()']),
      ],
      [
        'catalisador + água sagrada antes de invocar',
        cat([
          'if get_resource(Resource.HolyWater) > 0:',
          '    use_holy_water()',
          'if get_resource(Resource.Catalyst) == 0:',
          '    craft_catalyst(1)',
          'use_catalyst()',
        ]),
      ],
    ];
    md.push(
      '## Catalisadores em Elementais de Cristal 2×2 (30 min, sem energia)',
      '',
      '| Estratégia | Valor produzido | Criaturas derrotadas | Essência | Catalisadores usados | Corrompidas derrotadas |',
      '|---|---|---|---|---|---|',
    );
    for (const [label, code] of variants) {
      const rs = SEEDS.map((sd) => {
        const s = new Session(undefined, sd);
        const w = s.world;
        w.state.techs = TECHS.map((x) => x.id);
        w.state.introDone = true;
        w.expand(2);
        Object.assign(w.state, RICH);
        s.runCode(code);
        s.advance(HORIZON);
        const l = w.state.eco.ledger;
        return {
          err: s.runState === 'ERROR',
          value:
            l.produced.coins +
            l.produced.jelly +
            l.produced.bones +
            l.produced.crystals +
            l.produced.cores +
            l.produced.runes,
          kills: Object.values(w.stats.monsterKills).reduce((x, y) => x + y, 0),
          ess: l.produced.essence,
          used: w.stats.catalystsUsed,
          corr: w.stats.corruptedKills,
        };
      });
      expect(
        rs.some((r) => r.err),
        label,
      ).toBe(false);
      md.push(
        `| ${label} | ${row(rs.map((r) => r.value))} | ${row(rs.map((r) => r.kills))} | ${row(rs.map((r) => r.ess))} | ${row(rs.map((r) => r.used))} | ${row(rs.map((r) => r.corr))} |`,
      );
    }
    md.push('');
    writeFileSync('docs/balance-04.1.md', md.join('\n') + '\n');
  });
});
