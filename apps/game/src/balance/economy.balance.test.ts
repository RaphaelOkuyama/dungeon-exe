import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TECHS } from '@dungeon/engine';
import { Session } from '../runtime/session';

/**
 * Balanceamento 04: estratégias reais de jogador no interpretador completo, 10 sementes, 30 min simulados.
 * Só roda com BALANCE=1 e grava docs/balance-04.md. Estoque inicial folgado: mede o que cada estratégia produz, gasta e perde.
 */
const RUN = !!process.env.BALANCE;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const HORIZON = 180_000; // 30 min simulados
const L = (...l: string[]) => l.join('\n');

const loop = (pre: string[]) => L(...pre, 'while True:', '    attack()', '    collect()', '    move(East)');
const chain = (pre: string[], kind: string, extra: string[] = []) =>
  L(
    ...pre,
    'while True:',
    '    if get_enemy_type() == Enemy.Slime:',
    '        clear_tile()',
    '    if get_tile_type() == Tile.Stone:',
    '        prepare_circle()',
    `    if can_summon(Enemy.${kind}):`,
    `        summon(Enemy.${kind})`,
    ...extra.map((x) => '        ' + x),
    '    while get_enemy_state() == EnemyState.Materializing:',
    '        wait(10)',
    '    while can_attack():',
    '        attack()',
    '    collect()',
    '    move(East)',
    '    if get_pos_x() == 0:',
    '        move(North)',
  );

interface Scenario {
  name: string;
  code: string;
  n: number;
  start: Record<string, number>;
}
const RICH = { jelly: 2000, bones: 400, crystals: 400, cores: 100, runes: 100, coins: 20000 };
const SCENARIOS: Scenario[] = [
  { name: 'Laço simples, energia desligada', n: 3, start: { ...RICH, energy: 200 }, code: loop([]) },
  {
    name: 'Laço simples, energia automática',
    n: 3,
    start: { ...RICH, energy: 200 },
    code: loop(['set_energy_mode(EnergyMode.Auto)']),
  },
  {
    name: 'Laço simples, reserva 100',
    n: 3,
    start: { ...RICH, energy: 200 },
    code: loop(['set_energy_mode(EnergyMode.Reserve)', 'set_energy_reserve(100)']),
  },
  {
    name: 'Cadeia sustentável: elementais de energia alimentam o modo automático',
    n: 2,
    start: { ...RICH, energy: 50 },
    code: chain(['set_energy_mode(EnergyMode.Auto)'], 'EnergyElemental'),
  },
  {
    name: 'Fonte sem uso (desperdício)',
    n: 2,
    start: { ...RICH, energy: 0 },
    code: loop([]),
  },
  {
    name: 'Fonte com uso inteligente (bênção antes de cada invocação)',
    n: 2,
    start: { ...RICH, energy: 0 },
    code: chain([], 'CrystalElemental', ['if get_resource(Resource.HolyWater) > 0:', '    use_holy_water()']),
  },
  {
    name: 'Catalisadores em criaturas lentas',
    n: 2,
    start: { ...RICH, energy: 0 },
    code: chain(['craft_catalyst(10)'], 'CrystalElemental', [
      'if get_resource(Resource.Catalyst) > 0:',
      '    use_catalyst()',
    ]),
  },
];

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
const row = (a: number[]) => `${median(a)} (${Math.min(...a)}–${Math.max(...a)})`;

describe.skipIf(!RUN)('balanceamento 04 (BALANCE=1)', () => {
  it('estratégias reais, 10 sementes, 30 min', { timeout: 600_000 }, () => {
    const lines: string[] = [
      '# Balanceamento da implementação 04',
      '',
      `Gerado por \`BALANCE=1 npx vitest run apps/game/src/balance/economy.balance.test.ts\`. Interpretador completo, ${SEEDS.length} sementes (${SEEDS[0]}–${SEEDS.at(-1)}), ${HORIZON / 100 / 60} min simulados por execução. Células: mediana (mín–máx). Estoque inicial folgado: o que se mede é o fluxo, não a escassez.`,
      '',
    ];
    for (const sc of SCENARIOS) {
      const m: Record<string, number[]> = {};
      const add = (k: string, v: number) => (m[k] ??= []).push(v);
      let errors = 0;
      for (const seed of SEEDS) {
        const s = new Session(undefined, seed);
        const w = s.world;
        w.state.techs = TECHS.map((t) => t.id);
        w.state.introDone = true;
        w.expand(sc.n);
        Object.assign(w.state, sc.start);
        s.runCode(sc.code);
        s.advance(HORIZON);
        if (s.runState === 'ERROR') errors++;
        const e = w.state.eco;
        const total = (
          k: 'produced' | 'consumed' | 'wasted',
          id: 'energy' | 'water' | 'coins' | 'catalyst' | 'essence',
        ) => e.ledger[k][id];
        add('moedas/min', Math.round(total('produced', 'coins') / (HORIZON / 6000)));
        add('energia produzida', total('produced', 'energy'));
        add('energia gasta', total('consumed', 'energy'));
        add('energia desperdiçada', total('wasted', 'energy'));
        add('ações energizadas', w.stats.energizedActions);
        add('água produzida', total('produced', 'water'));
        add('água gasta', total('consumed', 'water'));
        add('água desperdiçada', total('wasted', 'water'));
        add('catalisadores usados', w.stats.catalystsUsed);
        add('essência', total('produced', 'essence'));
        add('estoque final de energia', w.state.energy);
        add(
          'criaturas derrotadas',
          Object.values(w.stats.monsterKills).reduce((a, b) => a + b, 0),
        );
      }
      expect(errors, sc.name).toBe(0);
      lines.push(`## ${sc.name}`, '', '| Métrica | Valor |', '|---|---|');
      for (const [k, v] of Object.entries(m)) lines.push(`| ${k} | ${row(v)} |`);
      lines.push('');
    }
    writeFileSync('docs/balance-04.md', lines.join('\n') + '\n');
  });
});
