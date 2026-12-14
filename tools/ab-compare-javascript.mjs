// node tools/ab-compare-javascript.mjs <pré.cjs> <pós.cjs> [rodadas=4] [relatório.json] [--java]
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const [reference, candidate, roundArgument = '4', output] = process.argv
  .slice(2)
  .filter((arg) => arg !== '--java');
const language = process.argv.includes('--java') ? 'java' : 'javascript';
const rounds = Number(roundArgument);
if (!reference || !candidate || !Number.isInteger(rounds) || rounds < 1 || rounds > 20)
  throw new Error('Uso: ab-compare-javascript.mjs <pré.cjs> <pós.cjs> [rodadas=4] [relatório.json]');

const javascript = [
  { name: 'preparo', source: 'for(let i=0;i<8;i++) { attack(); collect(); }', budget: 0, repetitions: 180 },
  {
    name: 'cpu',
    source: 'let x=0; for(let i=0;i<9000;i++) x=(x+i)%1000007; print(x);',
    budget: 100_000,
    repetitions: 5,
  },
  {
    name: 'callbacks',
    source:
      'const a=[]; for(let i=0;i<650;i++) a.push(i); for(let r=0;r<4;r++) print(a.map(n=>n*2).filter(n=>n%3===0).reduce((s,n)=>s+n,0));',
    budget: 100_000,
    repetitions: 5,
  },
  {
    name: 'patrulha',
    source:
      'while(true) { if(enemy_nearby()) attack(); if(can_collect()) collect(); for(let i=0;i<4;i++) move(East); move(North); }',
    budget: 50_000,
    repetitions: 10,
    arena: 4,
  },
  {
    name: 'economia',
    source:
      'while(true) { attack(); collect(); if(can_craft(Recipe.MinorHealthPotion)) craft(Recipe.MinorHealthPotion); wait(30); }',
    budget: 50_000,
    repetitions: 10,
  },
];
const java = [
  { name: 'preparo', source: 'for(int i=0;i<8;i++) { attack(); collect(); }', budget: 0, repetitions: 180 },
  {
    name: 'cpu',
    source: 'int x=0; for(int i=0;i<9000;i++) x=(x+i)%1000007; print(x);',
    budget: 100_000,
    repetitions: 5,
  },
  {
    name: 'colecoes',
    source:
      'List<Integer> data = new ArrayList<Integer>(); for(int i=0;i<450;i++) data.add(i); for(int r=0;r<4;r++) { int total=0; for(int n : data) if(n%3==0) total+=n*2; print(total); }',
    budget: 100_000,
    repetitions: 5,
  },
  {
    ...javascript[3],
    source:
      'while(true) { if(enemy_nearby()) attack(); if(can_collect()) collect(); for(int i=0;i<4;i++) move(East); move(North); }',
  },
  javascript[4],
].map((workload) => ({
  ...workload,
  source:
    'import java.util.*;\nimport static dungeon.Game.*;\npublic class Main { public static void main(String[] args) {\n' +
    workload.source +
    '\n} }',
}));
const workloads = language === 'java' ? java : javascript;

// O programa abaixo roda contra o Session que já está no bundle. O benchmark padrão embutido só usa Python.
const harness = `
const workloads = ${JSON.stringify(workloads)};
const results = Object.fromEntries(workloads.map(({name, source, budget, repetitions, arena}) => {
  function run() {
    const world = createWorldState(7);
    world.techs = TECHS.map(tech => tech.id);
    const session = new Session(world, 7, ${JSON.stringify(language)});
    if (arena) session.world.expand(arena);
    session.runCode(source);
    if (budget) session.advance(budget);
    return session;
  }
  const warmup = budget ? 2 : 30;
  for (let i = 0; i < warmup; i++) run();
  const start = performance.now();
  let session;
  for (let i = 0; i < repetitions; i++) session = run();
  const ms = (performance.now() - start) / repetitions;
  const snapshot = session.snapshot();
  if (snapshot.diagnostics.length || !['RUNNING', 'COMPLETED'].includes(snapshot.runState))
    throw new Error(name + ': ' + JSON.stringify(snapshot.diagnostics));
  if (budget && session.stepCount === 0) throw new Error(name + ': nenhuma instrução');
  const behavior = {
    state: snapshot.runState, tick: session.world.state.tick, steps: session.stepCount,
    coins: session.world.state.coins, jelly: session.world.state.jelly,
    outputs: snapshot.logs.filter(log => log.kind === 'print').map(log => log.text),
  };
  return [name, { ms, behavior }];
}));
process.stdout.write(JSON.stringify(results));
`;

function benchmark(path) {
  const code = readFileSync(path, 'utf8');
  const marker = code.lastIndexOf('// apps/game/src/bench/standalone.ts');
  if (marker < 0) throw new Error(`Ponto de entrada ausente no bundle ${path}`);
  return JSON.parse(
    execFileSync(process.execPath, ['--input-type=commonjs', '-'], {
      input: code.slice(0, marker) + harness,
      encoding: 'utf8',
    }),
  );
}

const paths = [reference, candidate];
const results = [[], []];
for (let i = 0; i < rounds; i++) {
  for (const version of i % 2 === 0 ? [0, 1] : [1, 0]) results[version].push(benchmark(paths[version]));
}

function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

const summary = Object.fromEntries(
  workloads.map(({ name }) => {
    const [before, after] = results.map((version) => version.map((sample) => sample[name]));
    const beforeMs = median(before.map(({ ms }) => ms));
    const afterMs = median(after.map(({ ms }) => ms));
    const changePercent = +((afterMs / beforeMs - 1) * 100).toFixed(2);
    const behavior = before[0].behavior;
    const sameBehavior = [...before, ...after].every((sample) =>
      isDeepStrictEqual(sample.behavior, behavior),
    );
    console.log(`${name}: ${beforeMs.toFixed(3)} → ${afterMs.toFixed(3)} ms (${changePercent}%)`);
    return [name, { beforeMs, afterMs, changePercent, sameBehavior, behavior }];
  }),
);
const behaviorDifferences = Object.keys(summary).filter((name) => !summary[name].sameBehavior);
const slowerThanFivePercent = Object.keys(summary).filter((name) => summary[name].changePercent > 5);
if (output)
  writeFileSync(
    output,
    JSON.stringify(
      {
        node: process.version,
        language,
        rounds,
        reference,
        candidate,
        summary,
        behaviorDifferences,
        slowerThanFivePercent,
        results,
      },
      null,
      2,
    ) + '\n',
  );
if (behaviorDifferences.length) {
  console.log(`Mudanças de comportamento: ${behaviorDifferences.join(', ')}`);
  process.exitCode = 1;
}
