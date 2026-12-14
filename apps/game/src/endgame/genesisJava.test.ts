import { expect, it } from 'vitest';
import type { GenesisManifest } from './genesis';
import { evaluateGenesis } from './genesis';
import { genesisJava } from './genesisJava';

const run = it.runIf(!!process.env['GENESIS_JAVA']);
const MODES = (process.env['GENESIS_JAVA_MODES'] ?? 'apprentice,specialist,master,absolute,endurance').split(
  ',',
);
for (const mode of [
  'apprentice',
  'specialist',
  'master',
  'absolute',
  'endurance',
] as const satisfies readonly GenesisManifest['mode'][]) {
  if (!MODES.includes(mode)) continue;
  const seeds = (process.env['GENESIS_JAVA_SEEDS'] ?? '7').split(',').map(Number);
  for (const seed of seeds)
    run(
      `Gênesis Java ${mode} · seed ${seed}`,
      async () => {
        const report = await evaluateGenesis(JSON.stringify(genesisJava(seed, mode)), {
          yieldControl: async () => undefined,
        });
        const evidence = {
          mode,
          seed,
          approved: report.approved,
          ticks: report.ticks,
          instructions: report.instructions,
          agents: report.agents,
          milestones: report.evidence,
          sustainability: report.sustainability,
          manual: report.manualInterventions,
          failed: report.steps.find((step) => step.status === 'failed'),
        };
        console.log('GENESIS_JAVA_EVIDENCE', JSON.stringify(evidence));
        expect(report.approved, JSON.stringify(evidence)).toBe(true);
        expect(report.manualInterventions).toBe(0);
      },
      120_000,
    );
}
