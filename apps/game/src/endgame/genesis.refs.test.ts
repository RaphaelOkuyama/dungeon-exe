import { expect, it } from 'vitest';
import { GENESIS_BOOTSTRAP, evaluateGenesis } from './genesis';
import { genesisAbsolute, genesisMaster, genesisSpecialist } from './genesisRefs';

const options = { yieldControl: async () => undefined };
const run = process.env['GENESIS'] ? it : it.skip;

run(
  'Gênesis Especialista a partir de uma campanha nova',
  async () => {
    const report = await evaluateGenesis(JSON.stringify(genesisSpecialist(7)), options);
    console.log('GENESIS_SPECIALIST', JSON.stringify({ ...report, hashes: undefined }, null, 1));
    expect(report.manualInterventions).toBe(0);
    expect(report.steps.every((s) => s.status === 'ok')).toBe(true);
  },
  600_000,
);

run(
  'Gênesis Mestre a partir de uma campanha nova',
  async () => {
    const report = await evaluateGenesis(JSON.stringify(genesisMaster(7)), options);
    console.log('GENESIS_MASTER', JSON.stringify({ ...report, hashes: undefined }, null, 1));
    expect(report.manualInterventions).toBe(0);
    expect(report.approved).toBe(true);
  },
  600_000,
);

run(
  'Gênesis Absoluto a partir de uma campanha nova',
  async () => {
    const report = await evaluateGenesis(JSON.stringify(genesisAbsolute(7)), options);
    console.log('GENESIS_ABSOLUTE', JSON.stringify({ ...report, hashes: undefined }, null, 1));
    expect(report.manualInterventions).toBe(0);
    expect(report.approved).toBe(true);
  },
  1_200_000,
);

const seeds = (process.env['GENESIS_SEEDS'] ?? '').split(',').filter(Boolean).map(Number);
for (const seed of seeds)
  it(`Gênesis ${process.env['GENESIS_MODE'] ?? 'absolute'} · seed ${seed}`, async () => {
    const mode = process.env['GENESIS_MODE'] ?? 'absolute';
    const manifest =
      mode === 'apprentice'
        ? { ...GENESIS_BOOTSTRAP, seed }
        : mode === 'specialist'
          ? genesisSpecialist(seed)
          : mode === 'master'
            ? genesisMaster(seed)
            : genesisAbsolute(seed, mode as 'absolute' | 'endurance');
    const report = await evaluateGenesis(JSON.stringify(manifest), options);
    console.log(
      'GENESIS_SEED',
      JSON.stringify({
        seed,
        mode,
        approved: report.approved,
        ticks: report.ticks,
        instructions: report.instructions,
        restarts: report.restarts,
        agents: report.agents,
        failed: report.steps.find((s) => s.status === 'failed'),
        milestones: report.evidence.map((m) => [m.name, m.tick]),
        sustainability: report.sustainability,
        manual: report.manualInterventions,
      }),
    );
    expect(report.manualInterventions).toBe(0);
  }, 1_200_000);
