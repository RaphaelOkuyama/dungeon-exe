import { expect, it } from 'vitest';
import { TECHS, closureOf, createWorldState, type FacilityId } from '@dungeon/engine';
import { writeFileSync } from 'node:fs';
import { evadeMaze } from '../balance/evasion07';
import { GuildSession } from './guildSession';

const farm = 'while True:\n    attack()\n    collect()';

function runGuildJourney() {
  const s = new GuildSession(createWorldState(7), 'Estela');
  const w = s.world.state;
  const run = (scripts: Record<number, string>, budget: number) => {
    for (const [id, code] of Object.entries(scripts)) s.run(Number(id), code);
    s.advance(budget);
    for (const id of Object.keys(scripts)) expect(s.execution(Number(id))!.diagnostics).toEqual([]);
    s.stopAll();
  };
  const buy = (...goals: string[]) => {
    const closure = new Set(goals.flatMap((id) => closureOf(id)));
    for (const { id } of TECHS)
      if (closure.has(id) && !s.world.buyBlock(id)) {
        expect(s.primary.buy(id).ok).toBe(true);
      }
  };
  run({ 1: 'attack()' }, 300);
  buy('collect');
  run({ 1: Array(10).fill('attack()\ncollect()').join('\n') }, 3_000);
  buy('while');
  const goals = [
    'guild_group',
    'guild_reservations',
    'guild_messages',
    'guild_tasks',
    'print_tech',
    'for_range',
    'cost_sense',
    'bool_ops',
    'lists',
  ];
  for (let i = 0; i < 40 && !w.techs.includes('guild_company'); i++) {
    run({ 1: farm }, 16_000);
    buy(...goals);
  }
  expect(w.techs).toContain('guild_company');
  for (let i = 0; i < 20 && !s.recruit('Bia'); i++) run({ 1: farm }, 20_000);
  expect(w.guild?.members).toHaveLength(1);
  const before = w.eco.ledger.produced.jelly;
  const fromSecond = `move(East)\n${farm}`;
  for (let i = 0; i < 52 && !goals.every((id) => w.techs.includes(id)); i++) {
    buy(...goals);
    const skeletons =
      'for i in range(14):\n    if not can_summon(Enemy.Skeleton):\n        clear_tile()\n    if summon(Enemy.Skeleton):\n        wait(150)\n        attack()\n        attack()\n        attack()\n        collect()';
    const wantsBones =
      w.jelly >= 60 &&
      w.bones < 24 &&
      ['for_range', 'skeleton', 'cost_sense', 'bool_ops'].every((id) => w.techs.includes(id));
    run({ 1: wantsBones ? skeletons : farm, 2: i === 0 ? fromSecond : farm }, 28_000);
  }
  expect(w.eco.ledger.produced.jelly).toBeGreaterThan(before);
  expect(goals.filter((id) => !w.techs.includes(id))).toEqual([]);
  expect(s.recruit('Caio')).toBe(true);
  expect(s.recruit('Dora')).toBe(true);
  expect(s.recruit('Quinto')).toBe(false);
  run(
    {
      1: 'enqueue_task("oficina", 2)\nsend_message(2, "lote")\nwait(300)',
      2: 'msg = wait_message(150)\nif msg:\n    tarefa = claim_task("oficina")\n    if tarefa:\n        r = reserve_resource(Resource.Gelatin, tarefa[1], 90)\n        if r:\n            complete_task(tarefa[0])',
      3: `move(North)\n${farm}`,
      4: `move(North)\nmove(East)\n${farm}`,
    },
    2_000,
  );
  expect(w.objectives).toEqual(
    expect.arrayContaining([
      'guild_recruit',
      'guild_parallel',
      'guild_send',
      'guild_receive',
      'guild_reserved',
      'guild_task',
    ]),
  );
  expect(w.guild!.services!.tasks[0]?.status).toBe('COMPLETED');
  const fourAt = w.tick;
  const advanced = [
    'guild_grand',
    'arena4',
    'vision_range',
    'position_sense',
    'behavior_sense',
    'threat_sense',
    'flow',
    'else_elif',
  ];
  const material = (kind: string, corrupt = false) => `for i in range(16):
    if not can_summon(Enemy.${kind}):
        clear_tile()
    ${kind === 'Skeleton' ? 'pass' : 'prepare_circle()'}
    if summon(Enemy.${kind}):
        ${corrupt ? 'use_catalyst()' : 'pass'}
        wait(250)
        attack()
        attack()
        attack()
        attack()
        collect()`;
  const expeditionGoals = advanced.filter((id) => id !== 'guild_grand');
  const wants = [...advanced, 'maze_craft', 'guild_order', 'guild_squad'];
  const camps = { 2: farm, 3: farm, 4: farm };
  for (let i = 0; i < 100 && (w.ancient < 2 || !w.techs.includes('guild_order')); i++) {
    buy(...wants);
    if (w.jelly < 110 || w.coins < 50) run({ 1: 'move(South)\n' + farm, ...camps }, 30_000);
    else if (w.bones < 60) run({ 1: material('Skeleton'), ...camps }, 24_000);
    else if (w.crystals < 45 && w.techs.includes('crystal'))
      run({ 1: material('CrystalElemental'), ...camps }, 24_000);
    else if (w.cores < 25 && w.techs.includes('golem')) run({ 1: material('Golem'), ...camps }, 24_000);
    else if (
      w.ancient < 2 &&
      w.techs.includes('maze_craft') &&
      expeditionGoals.every((id) => w.techs.includes(id))
    ) {
      if (w.essence < 3)
        run({ 1: 'craft_catalyst(5)\n' + material('CrystalElemental', true), ...camps }, 35_000);
      else run({ 1: evadeMaze('distance', 5), ...camps }, 70_000);
    } else run({ 1: farm, ...camps }, 32_000);
  }
  buy(...wants);
  expect(w.techs).toContain('guild_grand');
  expect(w.dun.sites.maze?.completed).toBeGreaterThan(0);
  const train = 'enter_training(Enemy.Slime)\nwhile True:\n    attack()';
  for (let i = 0; i < 12 && w.guild!.members[0]!.level < 3; i++) {
    run({ 2: train }, 12_000);
    run({ 2: 'leave_training()' }, 500);
  }
  expect(w.guild!.members[0]!.level).toBeGreaterThanOrEqual(3);
  run(
    {
      1: 'enter_dungeon(Dungeon.Crypt)\nwait(500)\nleave_dungeon()',
      2: 'enter_dungeon(Dungeon.Crystal)\nwait(500)\nleave_dungeon()',
    },
    1000,
  );
  expect(w.objectives).toContain('guild_expeditions');
  for (let i = 0; i < 100 && w.guild!.members.length < 31; i++) {
    while (w.guild!.members.length < 31 && s.recruit(`Aventureiro ${w.guild!.members.length + 2}`)) {
      // Cada contratação usa o saldo produzido pela campanha.
    }
    if (w.guild!.members.length === 31) break;
    if (w.jelly < 140 || w.coins < 400) run({ 1: 'move(West)\n' + farm, ...camps }, 30_000);
    else if (w.bones < 20) run({ 1: material('Skeleton'), ...camps }, 24_000);
    else if (w.crystals < 20) run({ 1: material('CrystalElemental'), ...camps }, 24_000);
    else run({ 1: farm, ...camps }, 32_000);
  }
  expect(w.guild!.members).toHaveLength(31);
  run(Object.fromEntries(Array.from({ length: 32 }, (_, i) => [i + 1, 'while True:\n    wait(100)'])), 2000);
  expect(w.objectives).toContain('guild_32');
  console.log(
    'JOURNEY_08',
    JSON.stringify({
      seed: w.seed,
      fourAt,
      tick: w.tick,
      capacity: 32,
      activeMembers: w.guild!.members.length + 1,
      techs: w.techs,
      produced: w.eco.ledger.produced,
      consumed: w.eco.ledger.consumed,
    }),
  );
  return { s, run, buy, camps, material };
}

it('forma a Grande Guilda a partir de uma campanha nova', () => {
  runGuildJourney();
}, 30_000);

it('constrói e abastece uma base industrial na mesma jornada legítima de 32 membros', () => {
  const { s, run, buy, camps, material } = runGuildJourney();
  const w = s.world.state;
  const b = s.world.base;
  const want = [
    'base_equipment',
    'base_trade',
    'base_expeditions',
    'base_energy',
    'rune',
    'arena4',
    'alchemy',
  ];
  for (let i = 0; i < 90; i++) {
    buy(...want);
    if (
      want.every((id) => w.techs.includes(id)) &&
      w.coins >= 2600 &&
      w.jelly >= 420 &&
      w.bones >= 150 &&
      w.crystals >= 140 &&
      w.cores >= 20 &&
      w.runes >= 6
    )
      break;
    let code = w.jelly < 190 ? 'move(West)\n' + farm : farm;
    if (w.jelly >= 190 && w.bones < 160) code = material('Skeleton');
    else if (w.jelly >= 190 && w.crystals < 145 && w.techs.includes('crystal'))
      code = material('CrystalElemental');
    else if (w.jelly >= 190 && w.cores < 23 && w.techs.includes('golem')) code = material('Golem');
    else if (w.jelly >= 190 && w.runes < 7 && w.techs.includes('rune')) code = material('RuneGuardian');
    else if (w.jelly >= 190 && w.energy < 45 && w.techs.includes('energy'))
      code = material('EnergyElemental');
    run({ 1: code, ...camps }, 28_000);
  }
  expect(want.filter((id) => !w.techs.includes(id))).toEqual([]);

  const build = (type: FacilityId, x: number, y: number) => {
    const reason = b.buildBlock(type, x, y);
    expect(reason, type).toBeNull();
    const id = b.build(type, x, y)!;
    s.activateBase();
    s.advance(450);
    expect(b.facility(id)?.level).toBe(1);
    return id;
  };
  build('Headquarters', 1, 1);
  expect(b.expand()).toBe(true);
  const refinery = build('Refinery', 3, 1);
  const tower = build('ArcaneTower', 5, 1);
  const forge = build('Blacksmith', 1, 3);
  const lab = build('Alchemist', 3, 3);
  build('Warehouse', 5, 3);
  build('Market', 1, 5);
  build('Treasury', 3, 5);
  const hall = build('ExpeditionHall', 5, 5);
  const batch = (actor: number, site: number, constant: string, count: number) => {
    const n = b.state!.nextId;
    run(
      {
        [actor]: `j = enqueue_production(${site}, IndustrialRecipe.${constant}, ${count})\nwait(1000)\ncollect_production(j)`,
      },
      1400,
    );
    expect(b.job(n)?.state).toBe('COMPLETED');
  };
  batch(1, refinery, 'ConcentratedGel', 5);
  batch(1, tower, 'ArcaneCharge', 4);
  batch(1, refinery, 'BoneAlloy', 2);
  batch(1, refinery, 'RefinedCrystal', 1);
  batch(1, forge, 'BoneSword', 1);
  batch(2, lab, 'MinorHealthPotion', 2);
  expect(w.inv.items.some((item) => item.def === 'bone_sword')).toBe(true);
  expect(w.guild!.members[0]!.bag.minor_health).toBe(2);
  const produced = w.jelly;
  run({ 1: 'market_sell(Resource.Gelatin, 10, 5)' }, 60);
  expect(w.jelly).toBe(produced - 10);
  expect(w.base?.market?.history.at(-1)?.side).toBe('sell');
  run(
    {
      1: `prepare_expedition(${hall}, Dungeon.Crypt, 2)\nsend_message(2, "viaje")`,
      2: 'msg = wait_message(120)\nif msg:\n    tarefa = claim_task("expedições")\n    if tarefa:\n        if enter_dungeon(Dungeon.Crypt):\n            complete_task(tarefa[0])\n            wait(100)\n            leave_dungeon()',
    },
    900,
  );
  expect(w.guild!.services!.tasks.find((task) => task.queue === 'expedições')?.status).toBe('COMPLETED');
  expect(w.dun.sites.crypt?.entered).toBeGreaterThan(0);
  const work = Object.fromEntries(
    Array.from({ length: 32 }, (_, i) => [
      i + 1,
      i === 0
        ? `for i in range(6):\n    j = enqueue_production(${refinery}, IndustrialRecipe.ConcentratedGel, 1)\n    wait(115)\n    collect_production(j)`
        : i === 1 || i === 2 || i === 3
          ? farm
          : 'while True:\n    wait(100)',
    ]),
  );
  const gel = b.material('gel');
  run(work, 3_000);
  expect(b.material('gel')).toBeGreaterThan(gel);
  expect(w.guild!.members).toHaveLength(31);
  expect(w.base!.facilities).toHaveLength(9);
  if (process.env['JOURNEY09_WORLD']) writeFileSync(process.env['JOURNEY09_WORLD'], JSON.stringify(w));
  console.log(
    'JOURNEY_09',
    JSON.stringify({
      seed: w.seed,
      tick: w.tick,
      count: w.guild!.members.length + 1,
      facilities: w.base!.facilities.map((f) => f.type),
      gel: b.material('gel'),
      completed: b.jobs().filter((job) => job.state === 'COMPLETED').length,
      market: w.base!.market!.history,
    }),
  );
}, 45_000);
