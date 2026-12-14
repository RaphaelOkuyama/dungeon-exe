import { expect, it } from 'vitest';
import { evaluateGenesis, GENESIS_BOOTSTRAP, GENESIS_BOOTSTRAP_JS, parseGenesis } from './genesis';

const options = { yieldControl: async () => undefined };

it('bootstrap JavaScript aprende coleta, repetição e sensores desde o primeiro slime', async () => {
  const source = JSON.stringify(GENESIS_BOOTSTRAP_JS);
  const result = await evaluateGenesis(source, options);
  expect(result.steps, JSON.stringify(result.steps)).toHaveLength(GENESIS_BOOTSTRAP_JS.stages.length);
  expect(result.approved).toBe(true);
  expect(result.techs).toEqual(expect.arrayContaining(['collect', 'while', 'enemy_sense', 'arena2']));
  expect(result.manualInterventions).toBe(0);
  await expect(evaluateGenesis(source, { ...options, language: 'python' })).rejects.toThrow(/incompatível/);
  expect(await evaluateGenesis(source, options)).toEqual(result);
});

it('constrói automação e expande a arena a partir do primeiro slime', async () => {
  const text = JSON.stringify(GENESIS_BOOTSTRAP);
  const first = await evaluateGenesis(text, options);
  expect(first.steps, JSON.stringify(first.steps)).toHaveLength(GENESIS_BOOTSTRAP.stages.length);
  expect(first.approved, JSON.stringify(first)).toBe(true);
  expect(first.evidence.slice(0, 2).every((item) => item.reached)).toBe(true);
  expect(first.instructions).toBeGreaterThan(200);
  expect(await evaluateGenesis(text, options)).toEqual(first);
});

it('recusa código e ações bloqueadas pelo conhecimento inicial', async () => {
  const raw = structuredClone(GENESIS_BOOTSTRAP);
  raw.scripts[0]!.source = 'while True:\n    attack()';
  const report = await evaluateGenesis(JSON.stringify(raw), options);
  expect(report.approved).toBe(false);
  expect(report.steps[0]?.reason).toMatch(/while/i);
  raw.stages.unshift({ kind: 'buy', id: 'preco', tech: 'while' });
  const poor = await evaluateGenesis(JSON.stringify(raw), options);
  expect(poor.steps[0]?.status).toBe('failed');
  expect(() => parseGenesis(JSON.stringify({ ...raw, javascript: 'attack()' }))).toThrow();
});

it('limita resgates e cancela a tentativa sem transformar trabalho parcial em aprovação', async () => {
  let calls = 0;
  const report = await evaluateGenesis(JSON.stringify(GENESIS_BOOTSTRAP), {
    yieldControl: async () => {
      calls++;
    },
    cancelled: () => calls > 4,
  });
  expect(report.cancelled).toBe(true);
  expect(report.approved).toBe(false);
  expect(report.steps.length).toBeLessThan(GENESIS_BOOTSTRAP.stages.length);
});

it('rejeita manipulação: estado injetado, script não registrado, regra desconhecida e variáveis fingindo recursos', async () => {
  const raw = structuredClone(GENESIS_BOOTSTRAP);
  for (const extra of [{ coins: 99_999 }, { state: { coins: 1 } }, { techs: ['while'] }])
    expect(() => parseGenesis(JSON.stringify({ ...raw, ...extra }))).toThrow();
  expect(() => parseGenesis(JSON.stringify({ ...raw, rules: ['infinite_gold'] }))).toThrow();
  expect(() =>
    parseGenesis(
      JSON.stringify({
        ...raw,
        stages: [
          { kind: 'run', id: 'x', actor: 1, script: 'nao_existe', until: { kind: 'completed' }, ticks: 100 },
        ],
      }),
    ),
  ).toThrow();

  const fake = structuredClone(GENESIS_BOOTSTRAP);
  fake.scripts[0]!.source = 'coins = 999999\nmoedas = 999999\nattack()';
  const report = await evaluateGenesis(JSON.stringify(fake), options);
  expect(report.stock['coins']).toBeLessThan(1000);
  expect(report.manualInterventions).toBe(0);
});
