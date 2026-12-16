import { describe, expect, it } from 'vitest';
import { TECHS, World, emptyStats } from '@dungeon/engine';
import { codeHash, runtimeFor } from '@dungeon/scripting';
import { LabRun, replayRun, validReplay } from '../lab/labRun';
import { GAMEPLAY_OPERATIONS, createHost } from './hostApi';
import { javaScriptHost } from './javascriptHost';
import { validationContext } from './knowledge';
import { newCampaign } from '../persistence/db';
import { parseSave } from '../persistence/schema';
import { Session } from './session';

describe('Assassino no contrato real do motor', () => {
  it('ignora listas grandes de debug inseridas como extras de save histórico', () => {
    const campaign = newCampaign('Slot histórico', undefined, 7);
    const legacy = {
      ...campaign,
      world: { ...campaign.world, stats: { killedAt: Array<string>(20_000).fill('0,0') } },
    };
    const parsed = parseSave(legacy);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.save.world).toEqual(campaign.world);
  });

  it('repete o efeito físico do primeiro ataque Python e distingue a computação', () => {
    const run = (language: 'javascript' | 'python', source: string) => {
      const session = new Session(undefined, 7, language);
      session.measureAll = true;
      session.runCode(source);
      session.advance(500);
      const snapshot = session.snapshot();
      expect(snapshot.diagnostics).toEqual([]);
      expect(snapshot.runState).toBe('COMPLETED');
      return { session, snapshot };
    };
    const py = run('python', 'attack()');
    const js = run('javascript', 'attack();');
    expect(js.session.executionMetrics.gameplayTicks).toBe(py.session.executionMetrics.gameplayTicks);
    expect(js.session.executionMetrics.computeTicks).toBeGreaterThan(0);
    expect(js.snapshot.world).toMatchObject({
      introDone: true,
      coins: py.snapshot.world.coins,
      jelly: py.snapshot.world.jelly,
      rng: py.snapshot.world.rng,
    });
    expect(js.session.world.cell.hp).toBe(py.session.world.cell.hp);
    expect(js.snapshot.events.map(({ type }) => type)).toEqual(py.snapshot.events.map(({ type }) => type));
  });

  it('prepara, pausa no breakpoint e cancela uma ação sem reaplicar dano', () => {
    const session = new Session(undefined, 7, 'javascript');
    const source = 'attack();\nattack();';
    session.setBreakpoints(codeHash(source), [{ line: 1, enabled: true, condition: '1 + 2 === 3' }]);
    session.runCode(source);
    session.advance(500);
    expect(session.runState).toBe('PAUSED');
    expect(session.world.state.introDone).toBe(false);
    session.runCode(source);
    for (let i = 0; i < 10 && !session.world.state.introDone; i++) session.advance(1);
    expect(session.world.state.introDone).toBe(true);
    expect(session.actionUntil).toBeGreaterThan(session.world.state.tick);
    session.stop();
    const world = structuredClone(session.world.state);
    session.advance(2000);
    expect(session.world.state).toEqual(world);
  });

  it('reproduz um replay JavaScript com código, caixa de observação e checkpoints', () => {
    const state = World.create(7).state;
    const run = new LabRun(state, {}, 'javascript');
    run.command({ kind: 'run', agent: 1, code: 'attack();' });
    run.runTo(500, 50);
    run.checkpoint();
    const replay = run.replay();
    expect(validReplay(replay)).toBe(true);
    expect(replay).toMatchObject({
      language: 'javascript',
      runtimeVersion: 'javascript-2',
      costModel: 'javascript-ast-1',
    });
    expect(replayRun(replay).check.ok).toBe(true);
    expect(replayRun({ ...replay, runtimeVersion: 'javascript-1' }).check).toMatchObject({
      ok: false,
      reason: 'incompatível',
    });
    expect(replayRun(replay).run.world.state).toEqual(run.world.state);
  });

  it('cobra conhecimentos como o Python: cabeçalho de for...of e número negativo não são variáveis nem aritmética', () => {
    const runtime = runtimeFor('javascript');
    const context = validationContext('javascript', ['attack', 'while', 'for_range'], [], false);
    const ok = (code: string) => runtime.prepare({ code, language: 'javascript' }, context).ok;
    expect(ok('for (const c of "ab") attack();')).toBe(true);
    expect(ok('attack(-1);')).toBe(true);
    expect(ok('const x = 1;')).toBe(false);
    expect(ok('for (const c of "ab") { let y = c; }')).toBe(false);
    expect(ok('attack(-(1));')).toBe(true);
    expect(ok('const n = 2; attack(-n);')).toBe(false);
  });

  it('recusa artefato forjado e aliases bloqueados no caminho JavaScript', () => {
    const runtime = runtimeFor('javascript');
    const context = validationContext('javascript', ['attack', 'variables'], [], false);
    expect(
      runtime.prepare({ code: 'const colher = collect; colher();', language: 'javascript' }, context),
    ).toMatchObject({ ok: false, diagnostics: [{ kind: 'locked' }] });
    const prepared = runtime.prepare({ code: 'attack();', language: 'javascript' }, context);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    const world = World.create(7);
    const host = javaScriptHost(
      createHost(world, emptyStats(), () => undefined),
      world,
      new Set(),
    );
    expect(() => runtime.createExecution({ ...prepared.program }, host)).toThrow(/incompatível/);
    expect(runtime.createExecution(prepared.program, host).next()).toMatchObject({ done: false });
  });

  it('isola propriedades do motor, dados retornados e assimetria null/undefined', () => {
    const state = World.create(7).state;
    state.techs = TECHS.map((tech) => tech.id);
    const run = new LabRun(state, {}, 'javascript');
    run.command({
      kind: 'run',
      agent: 1,
      code: [
        'const coords = get_position();',
        'coords[0] = 99;',
        'assert_equal(get_position()[0], 0);',
        'assert_true(attack() === undefined);',
        'assert_false(undefined === null);',
      ].join('\n'),
    });
    run.runTo(2000);
    expect(run.guild.primary.diagnostics).toEqual([]);
    expect(run.asserts).toHaveLength(3);
    expect(run.world.state.x).toBe(0);
  });
});

it('alcança cada uma das operações de gameplay pelo mesmo despacho do Python', () => {
  const unreachable: string[] = [];
  for (const op of GAMEPLAY_OPERATIONS) {
    const world = World.create(7).state;
    world.techs = TECHS.map((tech) => tech.id);
    const session = new Session(world, 7, 'javascript');
    session.runCode(`${op.python}();`);
    session.advance(50);
    const message = session.diagnostics[0]?.message ?? '';
    if (/não existe no jogo|indisponível neste perfil|ainda não foi adquirida/.test(message))
      unreachable.push(op.python);
  }
  expect(GAMEPLAY_OPERATIONS.length).toBe(348);
  expect(unreachable).toEqual([]);
});
