import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { expect, it } from 'vitest';
import { CONFIG } from '@dungeon/engine';
import { GuildSession } from '../runtime/guildSession';
import { FARM, plan, prepare, scaleAgents, scaleFacilities, type Strategy } from './industry09';

function sample(
  agents: number,
  count: number,
  seed: number,
  strategy: Strategy,
  ticks: number,
  scripts = (s: GuildSession, actor: number) => plan(s, actor, strategy),
) {
  const s = prepare(agents, count, seed);
  const w = s.world.state;
  const b = s.world.base;
  const start = w.tick;
  const coins = w.coins;
  const hearth = structuredClone(w.eco.ledger);
  const setupCoins = hearth.consumed.coins;
  const heap = process.memoryUsage().heapUsed;
  let events = 0,
    delivered = 0,
    completed = 0,
    maxBatchMs = 0,
    maxSnapshotMs = 0,
    waitingSamples = 0,
    busySamples = 0,
    deliveredLastTenMinutes = 0;
  const begin = performance.now();
  for (let actor = 1; actor <= agents; actor++) s.run(actor, scripts(s, actor));
  for (let k = 0; k < ticks; k += 500) {
    const before = performance.now();
    s.advance(Math.min(500, ticks - k));
    maxBatchMs = Math.max(maxBatchMs, performance.now() - before);
    const snapshotAt = performance.now();
    const snap = structuredClone(s.snapshot());
    maxSnapshotMs = Math.max(maxSnapshotMs, performance.now() - snapshotAt);
    events += snap.events.length;
    const distributed = snap.events.filter(
      (event) => event.type === 'BASE_CHANGED' && event.kind === 'collected',
    ).length;
    delivered += distributed;
    if (k >= ticks - 10 * 60 * CONFIG.ticksPerSecond) deliveredLastTenMinutes += distributed;
    completed += snap.events.filter(
      (event) => event.type === 'BASE_CHANGED' && event.kind === 'output_ready',
    ).length;
    waitingSamples += b.jobs().filter((j) => j.state.startsWith('WAITING')).length;
    busySamples += b.jobs().filter((j) => j.state === 'RUNNING').length;
  }
  const ms = performance.now() - begin;
  const members = Array.from({ length: agents }, (_, i) => s.execution(i + 1)!);
  expect(members.flatMap((actor) => actor.diagnostics)).toEqual([]);
  expect(w.tick - start).toBe(ticks);
  const instructions = members.reduce((sum, actor) => sum + actor.stepCount, 0);
  const portable = members.reduce((sum, actor) => sum + actor.stats.crafts, 0);
  const change = (kind: 'produced' | 'consumed' | 'wasted') =>
    Object.fromEntries(
      Object.entries(w.eco.ledger[kind]).map(([id, count]) => [
        id,
        count - hearth[kind][id as keyof typeof hearth.produced],
      ]),
    );
  const samples = Math.ceil(ticks / 500);
  return {
    seed,
    agents,
    count,
    strategy,
    ticks,
    ms,
    instructions,
    maxBatchMs,
    maxSnapshotMs,
    delivered,
    deliveredLastTenMinutes,
    portable,
    completed,
    events,
    tickRate: ticks / (ms / 1000),
    instructionRate: instructions / (ms / 1000),
    eventRate: events / (ms / 1000),
    jobsRate: completed / (ms / 1000),
    busySamples: busySamples / samples,
    waitingSamples: waitingSamples / samples,
    heapDeltaBytes: process.memoryUsage().heapUsed - heap,
    saveBytes: new TextEncoder().encode(JSON.stringify(w)).byteLength,
    setupCoins,
    coins: w.coins - coins,
    produced: change('produced'),
    consumed: change('consumed'),
    wasted: change('wasted'),
    energyUsed: b.state?.energyUsed ?? 0,
    gel: b.material('gel'),
    remainingEnergy: w.energy,
    trades: b.state?.market?.history ?? [],
    idleTicks: members.reduce((sum, actor) => sum + actor.stats.idleTicks, 0),
  };
}

it.runIf(!!process.env['BENCH09'])(
  'compara escala, economia e cadeias por 30 minutos',
  () => {
    const scale = scaleFacilities.flatMap((buildings) =>
      scaleAgents.map((agents) => {
        sample(agents, buildings, 29, 'H', 1000);
        const measurements = Array.from({ length: 3 }, () => sample(agents, buildings, 29, 'H', 5000)).sort(
          (a, b) => a.ms - b.ms,
        );
        return { median: measurements[1], minMs: measurements[0]!.ms, maxMs: measurements[2]!.ms };
      }),
    );
    const ticks = 30 * 60 * CONFIG.ticksPerSecond;
    const strategies = (['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const).flatMap((strategy) =>
      [29, 71].map((seed) => sample(8, strategy === 'A' ? 0 : 15, seed, strategy, ticks)),
    );
    const sustainableRefining = [29, 71].map((seed) =>
      sample(8, 5, seed, 'D', ticks, (session, actor) => {
        const refinery = session.world.base.state!.facilities.find((site) => site.type === 'Refinery')!;
        return actor === 1
          ? `while True:
    job = enqueue_production(${refinery.id}, IndustrialRecipe.ConcentratedGel, 1)
    if job != None:
        wait(100)
        collect_production(job)
    for i in range(6):
        wait(1000)`
          : FARM;
      }),
    );
    for (const outcome of sustainableRefining) {
      expect(outcome.deliveredLastTenMinutes).toBeGreaterThan(0);
      expect(outcome.produced.jelly ?? 0).toBeGreaterThan(outcome.consumed.jelly ?? 0);
    }
    writeFileSync(
      'docs/benchmarks/bench-09.json',
      JSON.stringify(
        {
          node: process.version,
          cpu: cpus()[0]?.model,
          scale,
          strategies,
          sustainableRefining,
        },
        null,
        2,
      ),
    );
  },
  240_000,
);
