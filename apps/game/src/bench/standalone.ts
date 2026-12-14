import { TECHS, createWorldState } from '@dungeon/engine';
import { Session } from '../runtime/session';
import { SCRIPTS } from './scenarios';

/**
 * Benchmark independente (sem vitest): empacotado por tools/bench-ab.mjs e executado direto no Node.
 * Permite congelar uma versão de referência (bundle) e comparar A/B em sequência, na mesma máquina.
 * Uso: node bench.cjs [cenário|all] [repetições] [ms]
 */
const which = process.argv[2] ?? 'all';
const REPEAT = Number(process.argv[3] ?? 7);
const MS = Number(process.argv[4] ?? 600);
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);

function once(name: string, ms: number) {
  const sc = SCRIPTS[name]!;
  const w = createWorldState(1);
  w.techs = TECHS.filter((t) => !/^arena[2-8]$/.test(t.id) || Number(t.id.slice(5)) <= sc.arena).map(
    (t) => t.id,
  );
  Object.assign(w, sc.res ?? {});
  const s = new Session(w, 1);
  if (sc.arena > 1) s.world.expand(sc.arena);
  s.runCode(sc.code);
  if (s.runState === 'ERROR') throw new Error(name + ': ' + s.diagnostics[0]?.message);
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    s.advance(2000);
    s.snapshot();
  }
  const dt = (performance.now() - t0) / 1000;
  return { tps: s.world.state.tick / dt, ips: s.stepCount / dt };
}

const out: Record<string, unknown> = {};
for (const name of which === 'all' ? Object.keys(SCRIPTS) : [which]) {
  once(name, 300);
  const runs = Array.from({ length: REPEAT }, () => once(name, MS));
  const t = sorted(runs.map((r) => r.tps));
  const i = sorted(runs.map((r) => r.ips));
  out[name] = {
    ticksPerSec: Math.round(t[Math.floor(t.length / 2)]!),
    min: Math.round(t[0]!),
    max: Math.round(t.at(-1)!),
    instrPerSec: Math.round(i[Math.floor(i.length / 2)]!),
  };
}
console.log(JSON.stringify(out));
