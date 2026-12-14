// Compara estados do Session com o mesmo código, seed e orçamento nos bundles congelados.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const [reference, candidate, output, startupOutput] = process.argv.slice(2);
const marker = '// apps/game/src/bench/standalone.ts';
const harness = `
const cases = [
  ['primeiro-slime', 7, 'attack()', 2000, false, true],
  ['coleta', 15, 'for i in range(20):\\n    attack()\\n    collect()\\n    wait(100)', 10000, false],
  ['posicoes', 7, 'move(East)\\nprint(get_position())\\nprint(get_resource(Resource.Coins))', 4000, true],
  ['erro-runtime', 7, 'wait(25)\\nprint(9 // 0)', 3000, false],
  ['erro-conhecimento', 7, 'while True:\\n    attack()', 100, false, true],
  ['custo-e-colecoes', 5, 'n = {1: 2, 3: 4}\\nfor x in sorted(n):\\n    print((x, n[x]))\\nattack()', 6000, false],
];
const rows = cases.map(([name, seed, source, budget, expanded, starter]) => {
  const state = createWorldState(seed);
  if (!starter) state.techs = TECHS.map((t) => t.id);
  const execution = new Session(state);
  if (expanded) execution.world.expand(3);
  execution.measureAll = true;
  execution.runCode(source);
  execution.advance(budget);
  const snap = execution.snapshot();
  return { name, seed, source, next: Number.isFinite(execution.nextTick) ? execution.nextTick : null,
    world: execution.world.state, worldView: snap.world, events: snap.events, logs: snap.logs, error: snap.code?.error,
    stats: snap.stats, diagnostics: snap.diagnostics, state: snap.runState, meter: execution.executionMetrics };
});
process.stdout.write(JSON.stringify(rows));
`;

function inspect(path, program = harness) {
  const code = readFileSync(path, 'utf8');
  const end = code.lastIndexOf(marker);
  if (end < 0) throw new Error(`Bundle sem ponto de entrada de benchmark: ${path}`);
  return JSON.parse(
    execFileSync(process.execPath, ['--input-type=commonjs', '-'], {
      input: code.slice(0, end) + program,
      encoding: 'utf8',
    }),
  );
}

const before = inspect(reference);
const after = inspect(candidate);
// RunStats é uma projeção temporária. Compare os fatos usados pelas missões, mantendo os dados brutos no relatório.
function normalize(row) {
  const { killedAt, ...stats } = row.stats;
  return {
    ...row,
    stats: {
      ...stats,
      killCells: {
        minimumKills: Math.min(5, killedAt.length),
        uniqueCells: Math.min(9, new Set(killedAt).size),
        onlyEvenCells: killedAt.every((key) => {
          const [x, y] = key.split(',').map(Number);
          return (x + y) % 2 === 0;
        }),
      },
    },
  };
}
const differences = before
  .filter((row, index) => !isDeepStrictEqual(normalize(row), normalize(after[index])))
  .map((row) => row.name);
writeFileSync(
  output,
  JSON.stringify({ differences, normalized: ['stats.killedAt'], before, after }, null, 2) + '\n',
);
process.stdout.write(
  `Comparados ${before.length} cenários. Diferenças: ${differences.join(', ') || 'zero'}.\n`,
);
if (differences.length) process.exitCode = 1;

if (startupOutput) {
  const startup = `
const source = 'for i in range(20):\\n    attack()\\n    collect()\\n    wait(100)';
const state = createWorldState(7);
state.techs = TECHS.map((tech) => tech.id);
function sample(label, prepare, repetitions) {
  const results = [];
  for (let batch = 0; batch < 6; batch++) {
    const start = performance.now();
    for (let n = 0; n < repetitions; n++) prepare();
    if (batch > 0) results.push((performance.now() - start) * 1000 / repetitions);
  }
  return { label, repetitions, samplesUs: results };
}
const host = createHost(new World(state), emptyStats(), () => {});
const samples = [
  sample('criar, validar e iniciar', () => { const session = new Session(state); session.runCode(source); }, 1000),
  sample('sensor Python', () => host.call('get_position', []), 50000),
];
if (host.invoke) samples.push(sample('sensor semântico', () => host.invoke('position.read', []), 50000));
process.stdout.write(JSON.stringify(samples));
`;
  const front = [];
  const back = [];
  for (const order of [
    [reference, candidate],
    [candidate, reference],
    [reference, candidate],
  ]) {
    for (const path of order) (path === reference ? front : back).push(inspect(path, startup));
  }
  writeFileSync(startupOutput, JSON.stringify({ before: front, after: back }, null, 2) + '\n');
}
