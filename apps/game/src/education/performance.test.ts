import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { World } from '@dungeon/engine';
import { FARM, plan, prepare } from '../balance/industry09';
import { contractById } from './catalog';
import { evaluateContract, recordSubmission } from './judge';

const yieldControl = async () => undefined;
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;

function campaignSample(agents: number, facilities: number) {
  const guild = prepare(agents, facilities, 7);
  for (const { id } of guild.members) guild.run(id, facilities ? plan(guild, id, 'H') : FARM);
  const from = guild.world.state.tick;
  const heap = process.memoryUsage().heapUsed;
  let events = 0;
  const snapshots: number[] = [];
  const start = performance.now();
  for (let i = 0; i < 20; i++) {
    guild.advance(500);
    const beforeSnapshot = performance.now();
    const snap = structuredClone(guild.snapshot());
    snapshots.push(performance.now() - beforeSnapshot);
    events += snap.events.length;
  }
  const seconds = (performance.now() - start) / 1000;
  expect(guild.members.flatMap((m) => m.session.diagnostics)).toEqual([]);
  return {
    ticksPerSecond: (guild.world.state.tick - from) / seconds,
    instructionsPerSecond: guild.pulses / seconds,
    eventsPerSecond: events / seconds,
    medianSnapshotMs: median(snapshots),
    maxSnapshotMs: Math.max(...snapshots),
    heapDeltaBytes: process.memoryUsage().heapUsed - heap,
    worldBytes: bytes(guild.world.state),
  };
}

it.runIf(!!process.env['EDU_BENCH12'])(
  'mede escala, avaliações leves, cancelamento e histórico',
  async () => {
    const campaigns = [
      [1, 0],
      [32, 0],
      [32, 15],
    ].map(([agents, facilities]) => {
      const samples = Array.from({ length: 3 }, () => campaignSample(agents!, facilities!));
      return { agents, facilities, samples };
    });
    const c = contractById('dobro')!;
    const source = [c.example];
    const batches = [];
    for (const count of [10, 100, 1000]) {
      const times: number[] = [];
      const heap = process.memoryUsage().heapUsed;
      for (let i = 0; i < count; i++) {
        const start = performance.now();
        const trial = await evaluateContract(c, source, { yieldControl, publicIndex: 0 });
        expect(trial.verdict).toBe('APPROVED');
        times.push(performance.now() - start);
      }
      batches.push({
        count,
        totalMs: times.reduce((n, ms) => n + ms, 0),
        medianMs: median(times),
        maxMs: Math.max(...times),
        heapDeltaBytes: process.memoryUsage().heapUsed - heap,
      });
    }
    let stop = false;
    const cancelStart = performance.now();
    const cancelled = await evaluateContract(c, ['def resolver(x):\n    while True:\n        pass'], {
      yieldControl: async () => {
        stop = true;
      },
      cancelled: () => stop,
    });
    const cancelMs = performance.now() - cancelStart;
    expect(cancelled.verdict).toBe('CANCELLED');
    const w = World.create(7);
    w.state.techs.push('arcane_academy');
    const full = await evaluateContract(c, source, { yieldControl });
    const emptySaveBytes = bytes(w.state);
    for (let i = 0; i < 90; i++) recordSubmission(w, c, full, source);
    const start = performance.now();
    const snapshot = structuredClone(w.state);
    const history = {
      cloneMs: performance.now() - start,
      receipts: snapshot.education!.history.length,
      emptySaveBytes,
      worldBytes: bytes(snapshot),
    };
    expect(history.receipts).toBe(80);
    expect(w.state.coins).toBe(4);
    writeFileSync(
      process.env['EDU_SCALE_RESULT'] ?? 'docs/benchmarks/education-scale-12.json',
      JSON.stringify({ campaigns, batches, cancelMs, history, node: process.version }, null, 2) + '\n',
    );
  },
  60_000,
);
