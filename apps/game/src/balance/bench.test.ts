import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { TECHS, createWorldState } from '@dungeon/engine';
import { Session } from '../runtime/session';
import { SCRIPTS } from '../bench/scenarios';

/**
 * Benchmark de desempenho do motor + interpretador reais (Node, sem Worker nem renderização).
 * Só roda com BENCH=<rótulo>: `BENCH=antes pnpm vitest run apps/game/src/balance/bench`.
 * Grava docs/benchmarks/<rótulo>.json. Seed fixa 1; arena criada com a mesma API do jogo (World.expand).
 */
const LABEL = process.env['BENCH'];
const MEASURE_MS = 600; // tempo real por medição
const WARMUP_MS = 300;
const REPEAT = 7;
const ENGINE = 'impl04.1';

function makeSession(n: number, res: Record<string, number> = {}): Session {
  const w = createWorldState(1);
  w.techs = TECHS.filter((t) => !/^arena[2-8]$/.test(t.id) || Number(t.id.slice(5)) <= n).map((t) => t.id);
  Object.assign(w, res);
  const s = new Session(w, 1);
  if (n > 1) s.world.expand(n);
  return s;
}
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
const median = (xs: number[]) => sorted(xs)[Math.floor(xs.length / 2)]!;

function once(code: string, arena: number, res: Record<string, number>, ms: number) {
  const s = makeSession(arena, res);
  s.runCode(code);
  if (s.runState === 'ERROR') throw new Error(s.diagnostics[0]?.message);
  const heap0 = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  const tick0 = s.world.state.tick;
  while (performance.now() - t0 < ms) {
    s.advance(2000);
    s.snapshot(); // como o worker: drena eventos a cada lote
  }
  const dt = (performance.now() - t0) / 1000;
  return {
    tps: (s.world.state.tick - tick0) / dt,
    ips: s.stepCount / dt,
    ticks: s.world.state.tick - tick0,
    heap: process.memoryUsage().heapUsed - heap0,
    dt,
  };
}

function measure(code: string, arena: number, res: Record<string, number>) {
  once(code, arena, res, WARMUP_MS);
  const runs = Array.from({ length: REPEAT }, () => once(code, arena, res, MEASURE_MS));
  const tps = runs.map((r) => r.tps);
  const s = sorted(tps);
  const med = median(tps);
  const mean = tps.reduce((a, b) => a + b, 0) / tps.length;
  const sd = Math.sqrt(tps.reduce((a, b) => a + (b - mean) ** 2, 0) / tps.length);
  return {
    ticksPerSec: Math.round(med),
    min: Math.round(s[0]!),
    max: Math.round(s.at(-1)!),
    cvPercent: Math.round((sd / mean) * 1000) / 10,
    instrPerSec: Math.round(median(runs.map((r) => r.ips))),
    simulatedTicks: Math.round(median(runs.map((r) => r.ticks))),
    realSeconds: Math.round(runs.reduce((a, r) => a + r.dt, 0) * 100) / 100,
    heapDeltaKB: Math.round(median(runs.map((r) => r.heap)) / 1024),
  };
}

describe.skipIf(!LABEL)('benchmark', () => {
  it('mede', () => {
    const out: Record<string, unknown> = {
      label: LABEL,
      engine: ENGINE,
      env: {
        node: process.version,
        platform: process.platform,
        cpus: (globalThis as never)['navigator']?.['hardwareConcurrency'] ?? 'n/d',
        rendering: 'nenhuma (Session headless, sem Worker, sem Phaser)',
      },
      method: `aquecimento ${WARMUP_MS} ms + ${REPEAT} repetições de ${MEASURE_MS} ms reais; Session real; seed 1; advance(2000) + snapshot() por lote; instruções = passos do interpretador`,
      results: {} as Record<string, unknown>,
    };
    for (const [k, v] of Object.entries(SCRIPTS))
      (out['results'] as Record<string, unknown>)[k] = measure(v.code, v.arena, v.res ?? {});
    writeFileSync(`docs/benchmarks/${LABEL}.json`, JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out, null, 2));
  }, 120000);
});
