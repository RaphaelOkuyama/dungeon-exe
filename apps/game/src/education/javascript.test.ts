import { expect, it } from 'vitest';
import { newCampaign } from '../persistence/db';
import { EDU_SAVE_VERSION, parseSave } from '../persistence/schema';
import { Session } from '../runtime/session';
import { CONTRACTS } from './catalog';
import { evaluateContract, recordSubmission } from './judge';
import { JAVASCRIPT_REFERENCES } from './javascriptReferences';
import { contextualTip } from './mentor';

const options = { language: 'javascript' as const, yieldControl: async () => undefined };

it.each(CONTRACTS.filter((contract) => JAVASCRIPT_REFERENCES[contract.id]))(
  'aprova a referência JavaScript de $id',
  async (contract) => {
    const scripts = [...JAVASCRIPT_REFERENCES[contract.id]!];
    const report = await evaluateContract(contract, scripts, options);
    expect(report.verdict, JSON.stringify(report)).toBe('APPROVED');
    expect(report.language).toBe('javascript');
  },
  30_000,
);

it('chega ao andar 30 da Torre partindo do primeiro slime do Assassino', async () => {
  const campaign = newCampaign('Aprendiz do Assassino', undefined, 7, 'javascript');
  const main = new Session(campaign.world, 7, campaign.language);
  const play = (script: string, ticks: number) => {
    main.runCode(script);
    main.advance(ticks);
    expect(main.diagnostics).toEqual([]);
    main.stop();
  };
  play('attack();', 500);
  expect(main.buy('collect').ok).toBe(true);
  play('attack();\ncollect();\n'.repeat(12), 4000);
  expect(main.buy('while').ok).toBe(true);
  play('while (true) { attack(); collect(); }', 4000);
  expect(main.buy('arcane_academy').ok).toBe(true);
  for (const contract of CONTRACTS.filter((candidate) => candidate.floor)) {
    const sources = [...JAVASCRIPT_REFERENCES[contract.id]!];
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
  expect(saved.save.language).toBe('javascript');
  expect(saved.save.world.education?.history.every((record) => record.language === 'javascript')).toBe(true);
});

it('o Mentor explica erros próprios de JavaScript', () => {
  const tip = (message: string) => contextualTip({ verdict: 'RUNTIME_ERROR', message }, 'javascript');
  expect(tip('ReferenceError: A variável alvo ainda não foi inicializada.')).toContain('zona morta temporal');
  expect(tip('TypeError: A constante limite não pode ser alterada.')).toContain('let');
  expect(tip('ReferenceError: passos não está definido.')).toContain('Declare');
  expect(tip('TypeError: Não é possível ler propriedade de um valor ausente.')).toContain(
    'null ou undefined',
  );
  expect(contextualTip({ verdict: 'WRONG_ANSWER' }, 'javascript')).toContain('===');
  expect(contextualTip({ verdict: 'RUNTIME_ERROR', message: 'dois-pontos' }, 'javascript')).not.toContain(
    'recuos',
  );
});
