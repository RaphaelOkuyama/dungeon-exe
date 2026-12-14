import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { TECHS, closureOf, createWorldState } from '@dungeon/engine';
import { Session } from '../runtime/session';
import { buildScenario } from '../lab/scenarios';
import { compareVariants } from '../lab/testing';
import { CHAL_SAVE_VERSION, DEFAULT_SETTINGS, parseSave } from '../persistence/schema';
import { CIRCUIT_NOT, SNAKE_CYCLE, TOWERS_GREEDY, fill } from './strategies11';

it('campanha nova conquista a Coroa, usa escamas e compara estratégias num mundo separado', () => {
  const s = new Session(createWorldState(7));
  const world = s.world.state;
  const play = (code: string, ticks = 30_000) => {
    s.runCode(code);
    s.advance(ticks);
    expect(s.diagnostics).toEqual([]);
    s.stop();
  };
  const learn = (targets: string[]) => {
    const all = new Set(targets.flatMap((target) => closureOf(target)));
    for (const tech of TECHS)
      if (all.has(tech.id) && !s.world.buyBlock(tech.id)) expect(s.buy(tech.id).ok).toBe(true);
    return [...all].every((id) => world.techs.includes(id));
  };
  play('attack()', 500);
  expect(learn(['collect'])).toBe(true);
  play(Array(10).fill('attack()\ncollect()').join('\n'), 3_000);
  expect(learn(['while'])).toBe(true);
  const goals = [
    'rune_blocks',
    'serpent_crown',
    'artifact_binding',
    'arcane_circuits',
    'siege_towers',
    'laboratory',
    'sets',
    'compare',
    'bool_ops',
    'list_tools',
    'numeric_tools',
    'else_elif',
    'params',
    'returns',
    'flow',
    'time_sense',
  ];
  for (let i = 0; i < 60 && !learn(goals); i++) play('while True:\n    attack()\n    collect()', 20_000);
  expect(learn(goals), 'progressão pelo fecho da árvore').toBe(true);

  play('enter_challenge(Challenge.Sokoban)\nmove(East)\nmove(East)\nmove(East)\nleave_challenge()');
  expect(world.chal!.history.at(-1)).toMatchObject({ kind: 'sokoban', status: 'COMPLETED' });
  play(
    `craft_artifact(Artifact.SnakeCrown)\nenter_challenge(Challenge.Snake)\n${SNAKE_CYCLE}\nleave_challenge()`,
    200_000,
  );
  expect(world.chal!.history.at(-1)).toMatchObject({ kind: 'snake', status: 'COMPLETED' });
  expect(world.chal!.scales).toBeGreaterThanOrEqual(6);
  play('craft_artifact(Artifact.Hourglass)');
  expect(world.chal!.artifacts).toEqual(['snake_crown', 'hourglass']);
  play(`${CIRCUIT_NOT}\nleave_challenge()`);
  expect(world.chal!.history.at(-1)).toMatchObject({ kind: 'circuits', status: 'COMPLETED' });
  play(`${fill(TOWERS_GREEDY, 'Apprentice')}\nleave_challenge()`, 100_000);
  expect(world.chal!.history.at(-1)).toMatchObject({ kind: 'towers', status: 'COMPLETED' });
  const played = structuredClone(world);
  const comparison = compareVariants(
    'challenge-snake',
    (seed) => buildScenario('challenge-snake', { seed }),
    [
      { label: 'Reta', code: 'while get_challenge_state() == ChallengeState.Active:\n    move(East)' },
      { label: 'Ciclo', code: SNAKE_CYCLE },
    ],
    [7, 29],
    100_000,
    ['challengeScore', 'challengeWins', 'instructions'],
  );
  expect(
    comparison.rows.filter((row) => row.variant === 'Ciclo').map((row) => row.metrics['challengeWins']),
  ).toEqual([1, 1]);
  expect(world).toEqual(played);
  const save = parseSave({
    id: 'legitima-11',
    name: 'Jornada dos Artefatos',
    language: 'python',
    code: '',
    settings: DEFAULT_SETTINGS,
    saveVersion: CHAL_SAVE_VERSION,
    updatedAt: 1,
    world: s.snapshot().world,
  });
  if (!save.ok) throw new Error(save.error);
  expect(new Session(save.save.world).world.state.chal).toEqual(world.chal);
  if (process.env['JOURNEY11_WORLD'])
    writeFileSync(process.env['JOURNEY11_WORLD'], JSON.stringify(save.save.world, null, 2));
  console.log(
    'JOURNEY11',
    JSON.stringify({
      tick: world.tick,
      level: world.level,
      techs: world.techs.length,
      artifacts: world.chal!.artifacts,
      scales: world.chal!.scales,
      wins: world.chal!.history.map(({ kind, status }) => ({ kind, status })),
      comparison: comparison.rows,
    }),
  );
}, 60_000);
