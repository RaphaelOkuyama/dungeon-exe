import { expect, it } from 'vitest';
import { newCampaign } from '../persistence/db';
import { EDU_SAVE_VERSION, parseSave } from '../persistence/schema';
import { Session } from '../runtime/session';
import { javaSource } from '@dungeon/scripting';
import { CONTRACTS } from './catalog';
import { evaluateContract, recordSubmission } from './judge';
import { contextualTip } from './mentor';
import { JAVA_REFERENCES } from './javaReferences';

const options = { language: 'java' as const, yieldControl: async () => undefined };

it.each(CONTRACTS)(
  'aprova a referência Java de $id incluindo os casos ocultos',
  async (contract) => {
    const scripts = [...(JAVA_REFERENCES[contract.id] ?? [])];
    expect(scripts).toHaveLength(contract.agents);
    const report = await evaluateContract(contract, scripts, options);
    expect(report.verdict, JSON.stringify(report)).toBe('APPROVED');
    expect(report.language).toBe('java');
    expect(report.hidden.total).toBeGreaterThan(0);
    expect(report.hidden.passed).toBe(report.hidden.total);
  },
  30_000,
);

it('chega ao andar 30 da Torre partindo do primeiro slime do Paladino', async () => {
  const campaign = newCampaign('Aprendiz do Paladino', undefined, 7, 'java');
  const main = new Session(campaign.world, 7, campaign.language);
  const play = (script: string, ticks: number) => {
    main.runCode(script);
    main.advance(ticks);
    expect(main.diagnostics).toEqual([]);
    main.stop();
  };
  play(javaSource('attack();'), 500);
  expect(main.buy('collect').ok).toBe(true);
  play(javaSource('attack();\ncollect();\n'.repeat(12)), 4000);
  expect(main.buy('while').ok).toBe(true);
  play(javaSource('while (true) { attack(); collect(); }'), 4000);
  expect(main.buy('arcane_academy').ok).toBe(true);
  for (const contract of CONTRACTS.filter((candidate) => candidate.floor)) {
    const sources = [...JAVA_REFERENCES[contract.id]!];
    const verdict = await evaluateContract(contract, sources, options);
    expect(verdict.verdict, JSON.stringify(verdict)).toBe('APPROVED');
    expect(
      recordSubmission(main.world, contract, verdict, sources, campaign.language)?.reward,
    ).toBeGreaterThan(0);
  }
  const saved = parseSave({ ...campaign, saveVersion: EDU_SAVE_VERSION, world: main.snapshot().world });
  expect(saved.ok, JSON.stringify(saved)).toBe(true);
  if (!saved.ok) return;
  expect(saved.save.world.education?.tower).toBe(30);
  expect(saved.save.language).toBe('java');
  expect(saved.save.world.education?.history.every((record) => record.language === 'java')).toBe(true);
});

it('o Mentor explica erros próprios de Java', () => {
  const tip = (message: string) => contextualTip({ verdict: 'RUNTIME_ERROR', message }, 'java');
  expect(tip('Importe java.util.List para usar List.')).toContain('import');
  expect(tip('Não é possível atribuir double a int.')).toContain('tipo');
  expect(tip('NullPointerException: alvo é null.')).toContain('null');
  expect(tip('ArithmeticException: / by zero')).toContain('divisor');
  expect(contextualTip({ verdict: 'WRONG_ANSWER' }, 'java')).toContain('equals()');
  expect(contextualTip({ verdict: 'RUNTIME_ERROR', message: 'dois-pontos' }, 'java')).not.toContain('recuos');
});
