// A/B intercalado: node tools/ab-compare.mjs <ref> <novo> [rodadas=2] [saída.json] [repetições=7] [ms=600] [histórico]
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
const [ref, nov, rounds = '2', out, repetitions = '7', ms = '600', historical] = process.argv.slice(2);
const run = (f) => {
  const start = performance.now();
  const results = JSON.parse(
    execFileSync(process.execPath, [f, 'all', repetitions, ms], { encoding: 'utf8' }),
  );
  return { results, wallMs: Math.round(performance.now() - start) };
};
const med = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const A = [],
  B = [],
  C = [];
for (let i = 0; i < Number(rounds); i++) {
  if (historical && i % 2 === 0) C.push(run(historical));
  if (i % 2 === 0) {
    A.push(run(ref));
    B.push(run(nov));
  } else {
    B.push(run(nov));
    A.push(run(ref));
  }
  if (historical && i % 2 !== 0) C.push(run(historical));
} // intercalado: ruído do sistema afeta os dois lados
const res = {};
for (const k of Object.keys(A[0].results)) {
  const samplesA = A.map((r) => r.results[k]);
  const samplesB = B.map((r) => r.results[k]);
  const samplesC = C.flatMap((r) => (r.results[k] ? [r.results[k]] : []));
  const a = med(samplesA.map((r) => r.ticksPerSec)),
    b = med(samplesB.map((r) => r.ticksPerSec));
  const c = med(samplesC.map((r) => r.ticksPerSec));
  res[k] = {
    ref: a,
    novo: b,
    variacaoPercent: Math.round((b / a - 1) * 1000) / 10,
    refMin: Math.min(...samplesA.map((r) => r.min)),
    refMax: Math.max(...samplesA.map((r) => r.max)),
    novoMin: Math.min(...samplesB.map((r) => r.min)),
    novoMax: Math.max(...samplesB.map((r) => r.max)),
    refInstr: med(samplesA.map((r) => r.instrPerSec)),
    novoInstr: med(samplesB.map((r) => r.instrPerSec)),
    ...(c ? { historical: c, finalVsHistorical: Math.round((b / c - 1) * 1000) / 10 } : {}),
  };
  console.log(
    k.padEnd(24),
    (a / 1e6).toFixed(2).padStart(7),
    (b / 1e6).toFixed(2).padStart(7),
    (res[k].variacaoPercent + '%').padStart(7),
  );
}
if (out)
  writeFileSync(
    out,
    JSON.stringify(
      {
        node: process.version,
        rounds: Number(rounds),
        repetitions: Number(repetitions),
        sampleTargetMs: Number(ms),
        processTimesMs: {
          before: A.map((r) => r.wallMs),
          after: B.map((r) => r.wallMs),
          historical: C.map((r) => r.wallMs),
        },
        results: res,
      },
      null,
      2,
    ),
  );
