import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LabRun } from '../lab/labRun';
import { sustainabilityScripts, sustainabilityWorld } from './sustainability';

const resources = ['coins', 'jelly', 'bones', 'crystals', 'cores', 'energy'] as const;
const window = 36_000;
const testSeeds = [101, 419, 587, 1217, 2347, 3229, 4523, 5189, 6133, 7753];

function measure(seed: number, ticks: number) {
  const initial = sustainabilityWorld(seed);
  const run = new LabRun(initial);
  const start = run.tick;
  const scripts = sustainabilityScripts(initial);
  scripts.forEach((code, i) => run.command({ kind: 'run', code, agent: i + 1 }));
  const state = run.world.state;
  const resourcesNow = () => Object.fromEntries(resources.map((key) => [key, state[key]]));
  let lastThird = resourcesNow();
  let energyFloor = state.energy;
  for (let elapsed = 0; elapsed < ticks; elapsed += 100) {
    run.guild.advance(100);
    if (elapsed + 100 === (ticks * 2) / 3) lastThird = resourcesNow();
    if (elapsed + 100 >= (ticks * 2) / 3) energyFloor = Math.min(energyFloor, state.energy);
  }
  const jobs = state.base!.jobs!.filter((j) => j.state === 'COMPLETED');
  const potions = jobs.filter((job) => job.recipe === 'travel_rations');
  const last = potions.filter((job) => job.started! >= start + (ticks * 2) / 3);
  const diagnostics = run.guild.members.flatMap(({ id, session }) =>
    session.diagnostics.map((d) => ({ id, message: d.message })),
  );
  return {
    seed,
    ticks,
    initialCores: initial.cores,
    initialEnergy: initial.energy,
    energyFloor,
    firstPotions: potions.filter((job) => job.started! < start + ticks / 3).length,
    potions: potions.length,
    lastPotions: last.length,
    gel: jobs.filter((job) => job.recipe === 'concentrated_gel').length,
    charge: jobs.filter((job) => job.recipe === 'arcane_charge').length,
    instructions: run.instructions(),
    diagnostics,
    stock: resourcesNow(),
    lastThird: Object.fromEntries(resources.map((key) => [key, state[key] - lastThird[key]!])),
  };
}

it('mede a produção com consumidor de gel e núcleo renovável a partir de zero', () => {
  const row = measure(101, window);
  expect(row.diagnostics, JSON.stringify(row)).toEqual([]);
  expect(row.initialCores).toBe(0);
  expect(row.charge, JSON.stringify(row)).toBeGreaterThan(0);
  expect(row.firstPotions, JSON.stringify(row)).toBeGreaterThan(0);
  expect(row.lastPotions, JSON.stringify(row)).toBeGreaterThan(0);
});

it.runIf(!!process.env['EDU_BENCH12'])(
  'reproduz a janela industrial em dez sementes',
  () => {
    const rows = testSeeds.map((seed) => measure(seed, window));
    writeFileSync('docs/benchmarks/sustainability-12.json', JSON.stringify(rows, null, 2) + '\n');
    expect(rows.every((row) => !row.diagnostics.length)).toBe(true);
  },
  60_000,
);
