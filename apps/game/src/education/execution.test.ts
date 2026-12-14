import { expect, it } from 'vitest';
import { recordKey } from '@dungeon/engine';
import { buildScenario } from '../lab/scenarios';
import { LabRun, replayRun } from '../lab/labRun';
import { newCampaign } from '../persistence/db';
import { CHAL_SAVE_VERSION, parseSave } from '../persistence/schema';
import { Session } from '../runtime/session';

const solve = 'move(East)\nmove(East)\nmove(East)';

it('conta o trabalho antes de falhar, conserva o acumulado após restauração e fecha a ação vencedora', () => {
  const campaign = newCampaign('Medição', undefined, 7);
  const state = buildScenario('challenge-sokoban', { seed: 7 });
  delete state.experimental;
  const session = new Session(state);
  session.runCode('n = 1\nn = n + 1\nn = 10 // 0');
  session.advance(100);
  expect(session.runState).toBe('ERROR');
  const active = session.world.state.chal!.active['1']!;
  expect(active.measurement).toMatchObject({ instructions: 3, runs: 1, restarts: 0, apiCalls: 0 });
  const save = parseSave({
    ...campaign,
    world: structuredClone(session.snapshot().world),
    saveVersion: CHAL_SAVE_VERSION,
  });
  expect(save.ok).toBe(true);
  if (!save.ok) return;
  const restored = new Session(save.save.world);
  restored.runCode(solve);
  restored.advance(500);
  const w = restored.world.state;
  const key = recordKey('sokoban', 'apprentice', 1, null);
  expect(w.chal!.records[key]).toMatchObject({
    result: 'VICTORY',
    instructions: 6,
    actions: 3,
    invalidActions: 0,
    measurement: { instructions: 6, apiCalls: 3, restarts: 1, runs: 2 },
  });
  expect(w.chal!.history.at(-1)?.measurement).toEqual(w.chal!.records[key]?.measurement);
});

it('reproduz os contadores de duas VMs após reiniciar uma delas', () => {
  const lab = new LabRun(buildScenario('concurrency', { agents: 2, seed: 7 }));
  const start = lab.tick;
  const program = 'x = 0\nwhile True:\n    x += 1\n    wait(5)';
  lab.command({ kind: 'run', agent: 1, code: program });
  lab.command({ kind: 'run', agent: 2, code: program });
  lab.runTo(start + 80);
  lab.command({ kind: 'stop', agent: 2 });
  lab.command({ kind: 'run', agent: 2, code: program });
  lab.runTo(start + 160);
  lab.checkpoint();
  const reproduced = replayRun(lab.replay());
  expect(reproduced.check.ok).toBe(true);
  expect(reproduced.run.instructions()).toBe(lab.instructions());
  expect(reproduced.run.guild.members.map((m) => m.session.executionMetrics)).toEqual(
    lab.guild.members.map((m) => m.session.executionMetrics),
  );
});
