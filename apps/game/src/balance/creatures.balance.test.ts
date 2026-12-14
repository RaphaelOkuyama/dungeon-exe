import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TECHS } from '@dungeon/engine';
import { Session } from '../runtime/session';

/**
 * Balanceamento 03: cada criatura com estratégias reais de jogador (interpretador completo, sem fórmulas).
 * Só roda com BALANCE=1 e grava docs/balance-03.md. Estoque inicial folgado: mede o que a estratégia produz e consome.
 */
const RUN = !!process.env.BALANCE;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const HORIZON = 12_000; // 2 min simulados
const L = (...l: string[]) => l.join('\n');
const ind = (s: string, k: number) =>
  s
    .split('\n')
    .map((x) => ' '.repeat(k) + x)
    .join('\n');
const walk = (n: number, body: string) =>
  L(
    `for y in range(${n}):`,
    `    for x in range(${n}):`,
    ind(body, 8),
    '        move(East)',
    '    move(North)',
  );
const prep = (circle: boolean) =>
  L(
    'if get_enemy_type() == Enemy.Slime:',
    '    clear_tile()',
    ...(circle ? ['if get_tile_type() == Tile.Stone:', '    prepare_circle()'] : []),
  );
const wait = (kind: string) =>
  L(
    'while get_enemy_state() == EnemyState.Materializing:',
    '    wait(10)',
    'while get_enemy_state() == EnemyState.Failed:',
    '    clear_tile()',
    `    summon(Enemy.${kind})`,
    '    while get_enemy_state() == EnemyState.Materializing:',
    '        wait(10)',
  );
const summonAll = (n: number, kind: string, circle: boolean, cond = '') =>
  walk(
    n,
    L(
      cond ? `if ${cond}:` : 'if True:',
      ind(prep(circle), 4),
      `    if can_summon(Enemy.${kind}):`,
      `        summon(Enemy.${kind})`,
    ),
  );
const killAll = (n: number) =>
  walk(
    n,
    L('while get_enemy_state() == EnemyState.Ready:', '    attack()', 'if can_collect():', '    collect()'),
  );

interface Strat {
  group: string;
  name: string;
  n: number;
  code: string;
}
const phased = (n: number, kind: string, circle: boolean, cond = '') =>
  L('while True:', ind(summonAll(n, kind, circle, cond), 4), ind(walk(n, wait(kind)), 4), ind(killAll(n), 4));
const fuse = (n: number) =>
  L(
    'while True:',
    ind(summonAll(n, 'Golem', true), 4),
    ind(walk(n, wait('Golem')), 4),
    '    while can_attack():',
    '        attack()',
    '    collect()',
  );
const energyMax = (n: number) =>
  L(
    'while True:',
    ind(summonAll(n, 'EnergyElemental', true), 4),
    ind(walk(n, wait('EnergyElemental')), 4),
    '    best = -1',
    '    bx = 0',
    '    by = 0',
    ind(
      walk(
        n,
        L(
          'v = measure()',
          'if v != None:',
          '    if v > best:',
          '        best = v',
          '        bx = x',
          '        by = y',
        ),
      ),
      4,
    ),
    '    for i in range(bx):',
    '        move(East)',
    '    for i in range(by):',
    '        move(North)',
    '    attack()',
    '    collect()',
    '    for i in range(bx):',
    '        move(West)',
    '    for i in range(by):',
    '        move(South)',
    ind(killAll(n), 4),
  );
const runeSorted = L(
  'while True:',
  ind(summonAll(2, 'RuneGuardian', true), 4),
  ind(walk(2, wait('RuneGuardian')), 4),
  '    for y in range(2):',
  '        a = measure()',
  '        b = measure(East)',
  '        if a > b:',
  '            swap(East)',
  '        move(North)',
  '    for x in range(2):',
  '        a = measure()',
  '        b = measure(North)',
  '        if a > b:',
  '            swap(North)',
  '        move(East)',
  '    attack()',
  '    collect()',
  ind(killAll(2), 4),
);
const resonance = (use: boolean) =>
  L(
    'while True:',
    '    clear_tile()' + '',
    '    prepare_circle()',
    '    summon(Enemy.CrystalElemental)',
    ...(use
      ? [
          '    x = -1',
          '    y = -1',
          '    s = get_synergy()',
          '    if s != None:',
          '        kind, pos = s',
          '        x, y = pos',
          '    if x == 1:',
          '        move(East)',
          '    if y == 1:',
          '        move(North)',
          '    if x >= 0:',
          '        clear_tile()',
          '        summon(Enemy.Skeleton)',
          '    wait(60)',
          '    if x == 1:',
          '        move(West)',
          '    if y == 1:',
          '        move(South)',
        ]
      : []),
    '    while get_enemy_state() == EnemyState.Materializing:',
    '        wait(10)',
    '    while can_attack():',
    '        attack()',
    '    collect()',
    ...(use
      ? [
          '    if x == 1:',
          '        move(East)',
          '    if y == 1:',
          '        move(North)',
          '    while can_attack():',
          '        attack()',
          '    collect()',
          '    if x == 1:',
          '        move(West)',
          '    if y == 1:',
          '        move(South)',
        ]
      : []),
  );
const STRATS: Strat[] = [
  {
    group: 'Slime',
    name: 'patrulha 2×2 (referência)',
    n: 2,
    code: L('while True:', ind(walk(2, 'attack()\nif can_collect():\n    collect()'), 4)),
  },
  { group: 'Esqueleto', name: 'cheio 3×3 (9 esqueletos vizinhos)', n: 3, code: phased(3, 'Skeleton', false) },
  {
    group: 'Esqueleto',
    name: 'xadrez 3×3 (5 isolados)',
    n: 3,
    code: phased(3, 'Skeleton', false, '(x + y) % 2 == 0'),
  },
  { group: 'Esqueleto', name: 'único 1×1', n: 1, code: phased(1, 'Skeleton', false) },
  { group: 'Cristal', name: 'elementais 2×2', n: 2, code: phased(2, 'CrystalElemental', true) },
  { group: 'Cristal', name: 'ressonância 2×2 (sem esqueleto)', n: 2, code: resonance(false) },
  { group: 'Cristal', name: 'ressonância 2×2 (com esqueleto)', n: 2, code: resonance(true) },
  { group: 'Golem', name: 'individual 1×1', n: 1, code: fuse(1) },
  { group: 'Golem', name: 'fusão 2×2', n: 2, code: fuse(2) },
  { group: 'Golem', name: 'fusão 3×3', n: 3, code: fuse(3) },
  { group: 'Energia', name: 'ordem do percurso 2×2', n: 2, code: phased(2, 'EnergyElemental', true) },
  { group: 'Energia', name: 'maior primeiro 2×2', n: 2, code: energyMax(2) },
  { group: 'Runa', name: 'sem ordenar 2×2', n: 2, code: phased(2, 'RuneGuardian', true) },
  { group: 'Runa', name: 'ordenado 2×2', n: 2, code: runeSorted },
];

const KEYS = ['coins', 'jelly', 'bones', 'crystals', 'cores', 'energy', 'runes'] as const;
const START = { jelly: 5000, bones: 500, crystals: 500, cores: 0, energy: 0, runes: 0, coins: 0 };
const perMin = (d: number) => (d * 6000) / HORIZON;

function once(st: Strat, seed: number) {
  const s = new Session(undefined, seed);
  const w = s.world;
  w.state.techs = TECHS.map((t) => t.id);
  w.state.introDone = true;
  Object.assign(w.state, START);
  if (st.n > 1) w.expand(st.n);
  s.runCode(st.code);
  s.advance(HORIZON);
  const d = Object.fromEntries(KEYS.map((k) => [k, perMin(w.state[k] - START[k])])) as Record<
    (typeof KEYS)[number],
    number
  >;
  return { d, err: s.runState === 'ERROR' ? JSON.stringify(s.diagnostics[0]) : '', st: { ...s.stats } };
}
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

describe.skipIf(!RUN)('balanceamento 03', () => {
  it('compara estratégias por criatura', () => {
    const rows: string[] = [];
    for (const st of STRATS) {
      const runs = SEEDS.map((sd) => once(st, sd));
      const bad = runs.find((r) => r.err);
      expect(bad?.err ?? '', st.name).toBe('');
      const m = (k: (typeof KEYS)[number]) => mean(runs.map((r) => r.d[k]));
      const lo = Math.min(...runs.map((r) => r.d.coins));
      const hi = Math.max(...runs.map((r) => r.d.coins));
      const stat = (f: (r: (typeof runs)[number]['st']) => number) => mean(runs.map((r) => f(r.st)));
      rows.push(
        `| ${st.group} | ${st.name} | ${m('coins').toFixed(1)} (${lo.toFixed(0)}–${hi.toFixed(0)}) | ${m('jelly').toFixed(1)} | ${m('bones').toFixed(1)} | ${m('crystals').toFixed(1)} | ${m('cores').toFixed(1)} | ${m('energy').toFixed(1)} | ${m('runes').toFixed(1)} | ${stat((r) => r.summons).toFixed(1)} | ${stat((r) => Object.values(r.monsterKills).reduce((a, b) => a + b, 0)).toFixed(1)} | ${stat((r) => r.moves).toFixed(0)} | ${stat((r) => r.invalidAttacks).toFixed(1)} |`,
      );
    }
    const md = [
      '# Balanceamento da implementação 03',
      '',
      `Gerado por \`BALANCE=1 npx vitest run apps/game/src/balance/creatures\`. Interpretador real, ${SEEDS.length} sementes (${SEEDS.join(', ')}), ${HORIZON} ticks (${HORIZON / 6000} min simulados) por execução, estoque inicial folgado (gelatina ${START.jelly}, ossos ${START.bones}, cristais ${START.crystals}).`,
      'Valores = variação **líquida** por minuto simulado (recompensas menos materiais consumidos), média das sementes. Moedas mostram (mín–máx) entre sementes.',
      '',
      '| Criatura | Estratégia | Moedas/min | Gelatina/min | Ossos/min | Cristais/min | Núcleos/min | Energia/min | Runas/min | Invocações | Derrotas | Movimentos | Ataques inválidos |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
      ...rows,
      '',
    ].join('\n');
    writeFileSync('docs/balance-03.md', md);
  });
});
