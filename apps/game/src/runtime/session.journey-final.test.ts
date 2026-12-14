import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { TECHS, blockReason, closureOf, createWorldState, type WorldState } from '@dungeon/engine';
import { stratH } from '../balance/strategies06';
import { evadeMaze } from '../balance/evasion07';
import { Session } from './session';

const FARM = 'while True:\n    attack()\n    collect()';
const WANT = [
  'arena2',
  'rune',
  'maze_craft',
  'vision_range',
  'trap_sense',
  'boss_sense',
  'position_sense',
  'weakness_sense',
  'behavior_sense',
  'charge',
  'skill_magic',
  'skill_support',
  'antidote',
  'item_sense',
  'gear_upgrade',
  'movement',
  'for_range',
  'else_elif',
  'bool_ops',
  'returns',
  'params',
  'time_sense',
  'flow',
];

function creatures(kind: string, amount: number, corrupted = false) {
  return `for i in range(${amount}):
    if not can_summon(Enemy.${kind}):
        clear_tile()
    ${kind === 'Skeleton' ? 'pass' : 'prepare_circle()'}
    if summon(Enemy.${kind}):
        ${corrupted ? 'use_catalyst()' : 'pass'}
        wait(220)
        attack()
        attack()
        attack()
        attack()
        collect()
    else:
        pass
if can_summon(Enemy.${kind}):
    clear_tile()
`;
}

describe('campanha legítima da implementação 07', () => {
  it('parte de uma campanha nova, vence o Rei, extrai ouro ancestral e reutiliza o mapa', () => {
    const started = performance.now();
    const s = new Session(createWorldState(7));
    const w = s.world.state;
    const steps: Record<string, number> = {};
    const shots: Record<string, WorldState> = {};
    const evidence = (name: string) => {
      if (process.env['JOURNEY_EVIDENCE']) shots[name] = structuredClone(w);
    };
    const run = (code: string, cap = 50_000, bounded = false) => {
      s.runCode(code);
      s.advance(cap);
      const snap = s.snapshot();
      expect(
        snap.diagnostics.map((d) => d.message),
        code.slice(0, 100),
      ).toEqual([]);
      expect(bounded || snap.runState === 'COMPLETED', `tick ${w.tick}, linha ${snap.line}`).toBe(true);
      s.stop();
      return snap;
    };
    const mark = (name: string) => {
      steps[name] = w.tick;
    };
    const acquire = (...goals: string[]) => {
      const required = new Set(goals.flatMap((goal) => closureOf(goal)));
      for (const t of TECHS) {
        if (!required.has(t.id) || w.techs.includes(t.id)) continue;
        if (
          !blockReason(w.techs, w.level, w.coins, w.jelly, t.id, {
            bones: w.bones,
            crystals: w.crystals,
            cores: w.cores,
            runes: w.runes,
            ancient: w.ancient,
          })
        )
          expect(s.buy(t.id).ok).toBe(true);
      }
    };
    run('attack()');
    expect(w.introDone).toBe(true);
    mark('primeiro ataque');
    acquire('collect');
    run(Array(10).fill('attack()\ncollect()').join('\n'));
    expect(w.jelly).toBeGreaterThan(0);
    mark('primeira coleta');
    acquire('while');
    expect(w.techs).toContain('while');
    run(FARM, 12_000, true);
    mark('automação');

    for (let i = 0; i < 150; i++) {
      acquire(...WANT);
      if (w.techs.includes('arena2') && !steps['arena 2×2']) {
        expect(w.w).toBe(2);
        mark('arena 2×2');
      }
      if (
        WANT.every((id) => w.techs.includes(id)) &&
        w.bones >= 65 &&
        w.crystals >= 49 &&
        w.jelly >= 170 &&
        w.runes >= 5
      )
        break;
      if (w.jelly < 110 || !w.techs.includes('for_range')) run(FARM, 24_000, true);
      else if (w.techs.includes('skeleton') && w.bones < 65) run(creatures('Skeleton', 16));
      else if (w.techs.includes('crystal') && w.crystals < 55 && w.bones >= 40)
        run(creatures('CrystalElemental', 16));
      else if (w.techs.includes('golem') && w.cores < 17) run(creatures('Golem', 12));
      else if (w.techs.includes('rune') && w.runes < 6) run(creatures('RuneGuardian', 8));
      else run(FARM, 32_000, true);
      if (!steps['ossos'] && w.bones > 0) mark('ossos');
      if (!steps['cristais'] && w.crystals > 0) mark('cristais');
      if (!steps['núcleos'] && w.cores > 0) mark('núcleos');
      if (!steps['runas'] && w.runes > 0) mark('runas');
    }
    expect(
      WANT.filter((id) => !w.techs.includes(id)),
      JSON.stringify({
        tick: w.tick,
        coins: w.coins,
        jelly: w.jelly,
        bones: w.bones,
        crystals: w.crystals,
        cores: w.cores,
        runes: w.runes,
      }),
    ).toEqual([]);
    expect(w.level).toBeGreaterThanOrEqual(6);
    expect(w.cores).toBeGreaterThan(0);

    run(
      [
        'craft(Recipe.ArcaneStaff)',
        'equip(get_items(Slot.Weapon)[1])',
        'craft(Recipe.CrystalArmor)',
        'equip(get_items(Slot.Armor)[0])',
        'craft(Recipe.RunicShield)',
        'equip(get_items(Slot.Offhand)[0])',
        'craft(Recipe.GreaterHealthPotion, 3)',
        'craft(Recipe.GreaterManaPotion, 2)',
        'craft(Recipe.Antidote, 2)',
      ].join('\n'),
    );
    expect(w.inv.items.map((item) => item.def)).toEqual(
      expect.arrayContaining(['arcane_staff', 'crystal_armor', 'runic_shield']),
    );
    expect(w.bag).toMatchObject({ greater_health: 3, greater_mana: 2, antidote: 2 });
    mark('equipamentos e consumíveis');

    expect(s.world.encSys.enterBlock('slime_king')).toBeNull();
    mark('acesso ao Rei');
    run(stratH('SlimeKing'), 45_000);
    expect(w.encMeta.done['slime_king']).toMatchObject({ wins: 1, claimed: true });
    expect(w.encMeta.recipes).toContain('slime_crown');
    mark('vitória e recompensa do Rei');
    evidence('rei-vitoria');

    run('craft_catalyst(5)');
    expect(w.catalyst).toBe(15);
    mark('catalisadores');
    run(creatures('CrystalElemental', 15, true));
    expect(w.essence).toBeGreaterThanOrEqual(3);
    mark('essência');

    let expedition;
    if (process.env['JOURNEY_EVIDENCE']) {
      s.runCode(evadeMaze('distance', 5));
      while (s.runState === 'RUNNING' && !w.dun.active) s.advance(1);
      evidence('labirinto-entrada');
      while (s.runState === 'RUNNING' && w.dun.active && w.ancient === 0) s.advance(20);
      evidence('labirinto-tesouro');
      s.advance(400_000);
      expedition = s.snapshot();
      expect(expedition.diagnostics).toEqual([]);
      s.stop();
    } else expedition = run(evadeMaze('distance', 5), 400_000, true);
    const maze = w.dun.sites['maze'];
    expect(maze).toBeDefined();
    if (!maze) throw new Error('labirinto ausente');
    steps['entrada no labirinto'] = maze.since;
    expect(maze.completed).toBe(1);
    expect(w.ancient).toBe(2);
    expect(expedition.stats.minoKills).toBe(0);
    const treasure = expedition.events.find((event) => event.type === 'DUN' && event.kind === 'chest');
    expect(treasure).toBeDefined();
    steps['primeiro ouro ancestral'] = treasure!.tick;
    expect(w.dun.active).toBeNull();
    mark('retorno com ouro ancestral');
    evidence('labirinto-retorno');
    const produced = w.eco.ledger.produced.jelly;
    run(`move(East)\n${FARM}`, 10_000, true);
    expect(w.eco.ledger.produced.jelly).toBeGreaterThan(produced);
    mark('retorno à produção');
    const terrain = maze.terr;
    run('reuse_maze()');
    expect(maze.reuse).toBe(1);
    expect(maze.terr).toBe(terrain);
    mark('reuso');
    if (process.env['JOURNEY_EVIDENCE'])
      writeFileSync(process.env['JOURNEY_EVIDENCE'], JSON.stringify(shots));
    // Mundo final da jornada, usado como ponto de partida legítimo da jornada da 13.
    if (process.env['JOURNEY07_WORLD']) writeFileSync(process.env['JOURNEY07_WORLD'], JSON.stringify(w));
    console.log(
      'JOURNEY_FINAL',
      JSON.stringify({
        seed: w.seed,
        steps,
        level: w.level,
        techs: w.techs,
        items: w.inv.items,
        produced: w.eco.ledger.produced,
        consumed: w.eco.ledger.consumed,
        maze: {
          id: maze.id,
          gen: maze.gen,
          seed: maze.seed,
          completed: maze.completed,
          evadable: !!maze.mino?.home,
        },
        ancient: w.ancient,
        ms: Math.round(performance.now() - started),
      }),
    );
  }, 120_000);
});
