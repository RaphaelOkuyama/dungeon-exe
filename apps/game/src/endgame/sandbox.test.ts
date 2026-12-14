import { expect, it } from 'vitest';
import { csharpSource } from '@dungeon/scripting';
import { parseSandbox, SANDBOX_PRESET, runSandbox, sandboxWorld } from './sandbox';
import { newCampaign } from '../persistence/db';
import { parseSave } from '../persistence/schema';

it('valida formato sem código executável e mede agentes concorrentes em mundo descartável', () => {
  const authoring = JSON.stringify(SANDBOX_PRESET);
  expect(() => parseSandbox(JSON.stringify({ ...SANDBOX_PRESET, python: 'attack()' }))).toThrow();
  const result = runSandbox(authoring, Array<string>(2).fill('for n in range(3):\n    move(East)'));
  expect(result.status).toBe('PASSED');
  const campaign = newCampaign('Legítima');
  expect(parseSave({ ...campaign, world: sandboxWorld(parseSandbox(authoring)) }).ok).toBe(false);
});

it('usa o validador da masmorra e rejeita paredes que isolam a saída', () => {
  const config = {
    ...SANDBOX_PRESET,
    scenario: 'maze',
    agents: 1,
    objectives: [{ metric: 'dungeonClears', op: '>=', value: 1 }],
    map: [
      '################',
      '#S.....#.......#',
      '#......#.......#',
      '#..............#',
      '#......#......E#',
      '################',
    ],
  };
  const world = sandboxWorld(parseSandbox(JSON.stringify(config)));
  expect(world.dun.sites['crypt']?.w).toBe(16);
  config.map[3] = '#......#.......#';
  expect(() => parseSandbox(JSON.stringify(config))).toThrow();
});

it('executa a patrulha C# com dois agentes num Sandbox descartável', () => {
  const authoring = { ...SANDBOX_PRESET, language: 'csharp' };
  const text = JSON.stringify(authoring);
  const code = csharpSource('for (int n=0;n<3;n++) move(East);');
  const result = runSandbox(text, [code, code]);
  expect(result.status).toBe('PASSED');
  expect(parseSandbox(text).language).toBe('csharp');
  const campaign = newCampaign('Feiticeiro', undefined, 7, 'csharp');
  expect(parseSave({ ...campaign, world: sandboxWorld(parseSandbox(text)) }).ok).toBe(false);
});

it('o mapa inicial do editor espacial passa no validador', async () => {
  const { BLANK_MAP } = await import('../components/EndgameExperiments');
  const { parseSandbox, SANDBOX_PRESET } = await import('./sandbox');
  expect(() =>
    parseSandbox(JSON.stringify({ ...SANDBOX_PRESET, scenario: 'maze', agents: 1, map: BLANK_MAP })),
  ).not.toThrow();
});
