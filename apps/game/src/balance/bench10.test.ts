import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { buildScenario } from '../lab/scenarios';
import { LabRun, stateHash } from '../lab/labRun';
import { GuildSession } from '../runtime/guildSession';
import { codeHash } from '../runtime/debugger';

/**
 * Custo das ferramentas por modo (impl. 10). Mesmo cenário, mesmo código, mesma semente;
 * mediana de N repetições intercaladas. Também confere que nenhum modo muda o estado final.
 */
const CODE = [
  'def ciclo(n):',
  '    total = 0',
  '    for i in range(n):',
  '        total += i',
  '    if enemy_nearby():',
  '        attack()',
  '    collect()',
  '    move(East)',
  '    return total',
  'k = 0',
  'while True:',
  '    k = ciclo(5)',
];
const TICKS = 60_000;
type Mode =
  | 'ferramentas desligadas'
  | 'depurador armado'
  | 'watches'
  | 'profiler'
  | 'diagnóstico'
  | 'gravação + checkpoints';
const MODES: Mode[] = [
  'ferramentas desligadas',
  'depurador armado',
  'watches',
  'profiler',
  'diagnóstico',
  'gravação + checkpoints',
];

function once(mode: Mode) {
  const world = buildScenario('concurrency', { seed: 3, agents: 4, arena: 6 });
  const code = CODE.join('\n');
  const run = new LabRun(world);
  const g: GuildSession = run.guild;
  for (let a = 1; a <= 4; a++) {
    if (mode === 'depurador armado') g.setBreakpoints(a, '', [{ line: 1, enabled: false }]);
    run.command({ kind: 'run', agent: a, code });
    // breakpoint condicional que nunca é verdadeiro: sonda armada em toda instrução
    if (mode === 'depurador armado')
      g.setBreakpoints(a, codeHash(code), [{ line: 6, enabled: true, condition: 'k < 0' }]);
    if (mode === 'watches') g.setWatches(a, ['k', 'total', 'n * 2']);
  }
  if (mode === 'profiler') g.setProfiling(true);
  if (mode === 'diagnóstico') g.setDiagnostics(true);
  const t0 = performance.now();
  if (mode === 'gravação + checkpoints') run.runTo(run.tick + TICKS, 1000);
  else
    while (run.tick < world.tick + TICKS) {
      g.advance(500);
      if (mode !== 'ferramentas desligadas') g.snapshot(); // o custo de montar a visão entra na conta
    }
  const ms = performance.now() - t0;
  return {
    ms,
    hash: stateHash({ ...run.world.state, objectives: [] }).hash,
    instructions: run.instructions(),
  };
}

it.runIf(!!process.env['BENCH10'])(
  'custo por modo das ferramentas',
  () => {
    const reps = Number(process.env['BENCH10_REPS'] ?? 7);
    const times: Record<string, number[]> = {};
    const hashes = new Set<string>();
    let instructions = 0;
    for (const m of MODES) once(m); // aquecimento
    for (let r = 0; r < reps; r++)
      for (const m of r % 2 ? [...MODES].reverse() : MODES) {
        const o = once(m);
        (times[m] ??= []).push(o.ms);
        hashes.add(o.hash);
        instructions = o.instructions;
      }
    expect(hashes.size).toBe(1); // nenhum modo altera o resultado
    const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
    const base = med(times['ferramentas desligadas']!);
    const rows = MODES.map((m) => {
      const t = med(times[m]!);
      return {
        mode: m,
        medianMs: +t.toFixed(1),
        minMs: +Math.min(...times[m]!).toFixed(1),
        ticksPerSec: Math.round((TICKS / t) * 1000),
        vsOff: +(((t - base) / base) * 100).toFixed(1),
      };
    });
    writeFileSync(
      'docs/benchmarks/modes-10.md',
      [
        `4 aventureiros, ${TICKS} ticks, ${instructions} instruções, mediana de ${reps} repetições intercaladas. Estado final idêntico em todos os modos.`,
        '',
        '| Modo | Mediana (ms) | Mínimo (ms) | Ticks/s | vs. desligado |',
        '|---|---:|---:|---:|---:|',
        ...rows.map(
          (r) =>
            `| ${r.mode} | ${r.medianMs} | ${r.minMs} | ${r.ticksPerSec} | ${r.vsOff > 0 ? '+' : ''}${r.vsOff}% |`,
        ),
      ].join('\n') + '\n',
    );
  },
  600_000,
);
