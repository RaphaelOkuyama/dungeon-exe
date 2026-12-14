import { expect, it } from 'vitest';
import { evaluateGenesis } from './genesis';
import { genesisCSharp } from './genesisCSharp';

for (const mode of ['apprentice', 'specialist', 'master', 'absolute', 'endurance'] as const) {
  if (!process.env['GENESIS_CSHARP_MODES']?.split(',').includes(mode)) continue;
  for (const seed of (process.env['GENESIS_CSHARP_SEEDS'] ?? '7,11,13').split(',').map(Number))
    it(`Gênesis C# ${mode} · seed ${seed}`, async () => {
      const report = await evaluateGenesis(JSON.stringify(genesisCSharp(seed, mode)), {
        language: 'csharp',
        yieldControl: async () => {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        },
      });
      const facts = {
        mode,
        seed,
        approved: report.approved,
        ticks: report.ticks,
        agents: report.agents,
        manual: report.manualInterventions,
        failed: report.steps.find((step) => step.status === 'failed'),
        sustainability: report.sustainability,
      };
      console.log('GENESIS_CSHARP_EVIDENCE', JSON.stringify(facts));
      expect(report.approved, JSON.stringify(facts)).toBe(true);
      expect(report.manualInterventions).toBe(0);
    }, 180_000);
}
it('tem fontes C# próprias para todos os estágios dos cinco manifestos', () => {
  for (const mode of ['apprentice', 'specialist', 'master', 'absolute', 'endurance'] as const)
    expect(
      genesisCSharp(7, mode).scripts.every(
        (script) => script.language === 'csharp' && script.source.includes('using static Dungeon.Game;'),
      ),
    ).toBe(true);
});
