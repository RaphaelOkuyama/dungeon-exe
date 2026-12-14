import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { expect, it } from 'vitest';
import { CONFIG, TECHS, World, newHero, type RunStats } from '@dungeon/engine';
import { GuildSession } from '../runtime/guildSession';
import { DEFAULT_SETTINGS, GUILD_SAVE_VERSION, SAVE_VERSION, parseSave } from '../persistence/schema';

const counts = [1, 2, 4, 8, 16, 32];
const farm = 'while True:\n    if enemy_nearby():\n        attack()\n    collect()\n    move(East)';
const ring = 'while True:\n    send_message(peer, get_self_id())\n    wait_message(35)';
const lock =
  'while True:\n    if acquire_lock("oficina", 60):\n        atomic_add("lotes", 1)\n        release_lock("oficina")\n    wait(4)';
const explore =
  'enter_dungeon(Dungeon.Crypt)\nwhile True:\n    get_objects()\n    move(East)\n    move(West)';
const combat =
  'enter_encounter(Encounter.Skirmish)\nwhile True:\n    attack()\n    move(North)\n    move(East)';

type EnergySetup = 'off' | 'charge' | 'producer' | 'ring' | 'dynamo';

function fixture(count: number, energy: EnergySetup, seed: number) {
  const world = World.create(seed);
  world.expand(8);
  world.state.techs = TECHS.map((tech) => tech.id);
  Object.assign(world.state, {
    coins: 20_000,
    jelly: 10_000,
    bones: 700,
    crystals: 700,
    cores: 100,
    runes: 200,
    essence: 80,
    level: 10,
    hero: newHero(10, 0),
  });
  const session = new GuildSession(world.state);
  for (let id = 2; id <= count; id++) {
    expect(session.recruit(`Oficina ${id}`)).toBe(true);
    Object.assign(session.world.state.guild!.members[id - 2]!, { level: 10, hero: newHero(10, 0) });
  }
  if (energy !== 'off') {
    session.world.state.energy = energy === 'charge' ? 70 : 0;
    for (let id = 1; id <= count; id++)
      session.world.asAdventurer(id, () => {
        session.world.setEnergyMode(id % 2 ? 'auto' : 'reserve');
        session.world.setEnergyReserve(20);
        if (energy === 'ring' || energy === 'dynamo') {
          expect(session.world.craft('energy_ring').ok).toBe(true);
          const item = session.world.state.inv.items.find((entry) => entry.def === 'energy_ring')!;
          if (energy === 'dynamo') expect(session.world.enchantItem(item.uid, 'dynamo').ok).toBe(true);
          expect(session.world.equip(item.uid).ok).toBe(true);
        }
      });
  }
  return session;
}

const scenarios = {
  cpu: () => 'n = 0\nwhile True:\n    n = (n + 1) % 997',
  production: () => farm,
  messages: (id: number, count: number) => `peer = ${(id % count) + 1}\n${ring}`,
  locks: () => lock,
  dungeons: (id: number) =>
    id <= 2 ? explore.replace('Dungeon.Crypt', id === 1 ? 'Dungeon.Crypt' : 'Dungeon.Crystal') : farm,
  combat: (id: number) =>
    id === 1
      ? combat
      : id <= 4
        ? combat.replace('enter_encounter(Encounter.Skirmish)', 'wait(30)\njoin_ally_encounter(1)')
        : farm,
  mixed: (id: number, count: number) =>
    [farm, combat, explore, lock, `peer = ${(id % count) + 1}\n${ring}`][(id - 1) % 5]!,
};

function run(
  count: number,
  code: (id: number, count: number) => string,
  ticks: number,
  energy: EnergySetup = 'off',
  seed = 23,
) {
  const s = fixture(count, energy, seed);
  const entries = Array.from({ length: count }, (_, i) => i + 1);
  const start = performance.now();
  const heap = process.memoryUsage().heapUsed;
  const w = s.world.state;
  const before = w.coins;
  for (const id of entries) s.run(id, code(id, count));
  let maxBatchMs = 0;
  for (let i = 0; i < ticks; i += 528) {
    const batch = performance.now();
    s.advance(Math.min(528, ticks - i));
    maxBatchMs = Math.max(maxBatchMs, performance.now() - batch);
  }
  const ms = performance.now() - start;
  const snapshotStart = performance.now();
  const snap = structuredClone(s.snapshot());
  const snapshotMs = performance.now() - snapshotStart;
  const saveStart = performance.now();
  const data = JSON.stringify({
    id: 'benchmark',
    name: 'Guilda',
    code: '',
    language: 'python',
    updatedAt: 0,
    settings: DEFAULT_SETTINGS,
    saveVersion: w.guild ? GUILD_SAVE_VERSION : SAVE_VERSION,
    world: w,
  });
  const serializeMs = performance.now() - saveStart;
  const parseStart = performance.now();
  expect(parseSave(JSON.parse(data)).ok).toBe(true);
  const parseMs = performance.now() - parseStart;
  expect(entries.map((id) => s.execution(id)!.diagnostics)).toEqual(entries.map(() => []));
  expect(w.tick).toBe(ticks);
  const totals = (
    key:
      | 'validAttacks'
      | 'validCollects'
      | 'invalidCollects'
      | 'energySpent'
      | 'energizedActions'
      | 'reserveActions'
      | 'idleTicks',
  ) => entries.reduce((sum, id) => sum + (s.execution(id)?.stats[key as keyof RunStats] as number), 0);
  return {
    ms,
    maxBatchMs,
    snapshotMs,
    heapDeltaBytes: process.memoryUsage().heapUsed - heap,
    stateBytes: new TextEncoder().encode(data).byteLength,
    serializeMs,
    parseMs,
    instructions: entries.reduce((sum, id) => sum + s.execution(id)!.stepCount, 0),
    active: snap.guild?.members.filter((m) => m.status === 'RUNNING').length ?? 0,
    tick: w.tick,
    coins: w.coins - before,
    produced: w.eco.ledger.produced,
    consumed: w.eco.ledger.consumed,
    wasted: w.eco.ledger.wasted,
    validAttacks: totals('validAttacks'),
    validCollects: totals('validCollects'),
    invalidCollects: totals('invalidCollects'),
    energySpent: totals('energySpent'),
    energized: totals('energizedActions'),
    reserveActions: totals('reserveActions'),
    idleTicks: totals('idleTicks'),
    completedTasks: s.world.guildServices.read('entregas') ?? 0,
    energyShared: w.energy,
    waterShared: w.water,
    energyByActor: entries.map((id) => s.execution(id)!.stats.energySpent),
  };
}

it.runIf(!!process.env['BENCH08'])(
  'mede escala e economia da guilda',
  () => {
    const scale = counts.flatMap((count) =>
      Object.entries(scenarios).map(([scenario, code]) => {
        run(count, code, 1_000);
        const sample = Array.from({ length: 3 }, () => run(count, code, 5_000)).sort((a, b) => a.ms - b.ms);
        return { count, scenario, median: sample[1], minMs: sample[0]!.ms, maxMs: sample[2]!.ms };
      }),
    );
    const minutes = 30;
    const farmTicks = minutes * 60 * CONFIG.ticksPerSecond;
    const stationary = () => 'while True:\n    attack()\n    collect()';
    const goToSector = (id: number) =>
      `for i in range(${(id - 1) % 8}):\n    move(East)\nfor i in range(${Math.floor((id - 1) / 8)}):\n    move(North)\n`;
    const sectors = (id: number) => goToSector(id) + stationary();
    const balance = counts.flatMap((count) => [
      { count, strategy: 'same-tile', ...run(count, stationary, farmTicks) },
      { count, strategy: 'sectors', ...run(count, sectors, farmTicks) },
      { count, strategy: 'sectors-energy', ...run(count, sectors, farmTicks, 'charge') },
    ]);
    const producers = (id: number) =>
      id === 1
        ? 'while True:\n    if not can_summon(Enemy.EnergyElemental):\n        clear_tile()\n    prepare_circle()\n    if summon(Enemy.EnergyElemental):\n        wait(250)\n        attack()\n        attack()\n        attack()\n        attack()\n        collect()'
        : sectors(id);
    const energy = [1, 4, 16, 32].flatMap((count) =>
      (['producer', 'ring', 'dynamo'] as const).map((strategy) => ({
        count,
        strategy,
        ...run(count, producers, farmTicks, strategy, 71),
      })),
    );
    const alternateSeed = [8, 32].flatMap((count) =>
      [23, 101].map((seed) => ({ count, seed, ...run(count, sectors, farmTicks, 'off', seed) })),
    );
    const work = '        if enemy_nearby():\n            attack()\n        collect()';
    const dispatcher = 'while True:\n    enqueue_task("setores", 1)\n    wait(40)';
    const consumer = (id: number) =>
      goToSector(id) +
      `while True:
    task = claim_task("setores")
    if task:
${work}
        if complete_task(task[0]):
            atomic_add("entregas", 1)
    else:
        wait(40)`;
    const strategies = {
      messaging: (id: number) =>
        id === 1
          ? 'while True:\n    broadcast_message("produção")\n    wait(100)'
          : goToSector(id) +
            `while True:
    pedido = wait_message(250)
    if pedido:
${work}`,
      reservations: (id: number) =>
        goToSector(id) +
        `while True:
    if acquire_lock("suprimentos", 120):
        r = reserve_resource(Resource.Gelatin, 10, 180)
        release_lock("suprimentos")
        if r:
            if enemy_nearby():
                attack()
            collect()
            release_reservation(r)
    wait(15)`,
      tasks: (id: number) => (id === 1 ? dispatcher : consumer(id)),
      integrated: (id: number) =>
        id === 1
          ? dispatcher
          : id === 2
            ? combat
            : id === 3
              ? explore
              : id === 4
                ? explore.replace('Dungeon.Crypt', 'Dungeon.Crystal')
                : consumer(id),
    };
    const coordinated = [8, 32].flatMap((count) =>
      Object.entries(strategies).map(([strategy, code]) => ({
        count,
        strategy,
        ...run(count, code, farmTicks, 'off', 101),
      })),
    );
    writeFileSync(
      'docs/benchmarks/bench-08.json',
      JSON.stringify(
        {
          node: process.version,
          cpu: cpus()[0]?.model,
          repetitions: 3,
          minutes,
          scale,
          balance,
          energy,
          alternateSeed,
          coordinated,
        },
        null,
        2,
      ),
    );
  },
  240_000,
);
