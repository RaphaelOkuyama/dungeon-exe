import { describe, expect, it } from 'vitest';
import { TECHS, createWorldState, newGuildServices, emptyStats } from '@dungeon/engine';
import { javaSource, runtimeFor } from '@dungeon/scripting';
import { LabRun } from '../lab/labRun';
import { GuildSession } from './guildSession';
import { createHost } from './hostApi';
import { javaScriptHost } from './javascriptHost';
import { validationContext } from './knowledge';

type Language = 'javascript' | 'java';

/** Recursos da guilda presos a um script que termina por parada, por limite ou normalmente. */
function guild(language: Language) {
  const state = createWorldState(7);
  state.techs = TECHS.map((t) => t.id);
  state.introDone = true;
  state.jelly = 50;
  state.guild = {
    name: 'Companhia',
    primaryName: 'A',
    primaryRole: '',
    primaryBusyUntil: 0,
    members: [],
    services: newGuildServices(),
  };
  const s = new GuildSession(state, 'Aventureiro', language);
  s.world.addAdventurer(2, 'B');
  s.register(2);
  return s;
}

const HOLD = `enqueue_task("fila", 1);
acquire_lock("oficina", 100);
reserve_resource(Resource.Gelatin, 5, 2000);
reserve_tile(0, 0, 2000);
claim_task("fila");`;

const held = (s: GuildSession) => {
  const g = s.world.state.guild!.services!;
  return {
    locks: g.locks.filter((l) => l.owners.some((o) => o.actor === 1) || l.waiting.some((o) => o.actor === 1))
      .length,
    // Vencida (expires <= tick) não segura nada, mesmo antes da varredura de expiração.
    reservations: g.reservations.filter(
      (r) =>
        r.actor === 1 &&
        (r.state === 'ACTIVE' || r.state === 'PARTIALLY_CONSUMED') &&
        r.expires > s.world.state.tick,
    ).length,
    tiles: (g.tiles ?? []).filter((t) => t.actor === 1).length,
    claimed: g.tasks.filter((t) => t.status === 'CLAIMED').length,
  };
};
const none = { locks: 0, reservations: 0, tiles: 0, claimed: 0 };

describe('callbacks suspensos', () => {
  it.each([
    [
      'javascript',
      javaScriptHost,
      'const save = [1,2]; save.forEach(() => { try { wait(20); } catch (e) { collect(); } finally { attack(); } });',
    ],
    [
      'java',
      javaScriptHost,
      javaSource(
        'Job job = () -> { try { wait(20); } catch (RuntimeException e) { collect(); } finally { attack(); } }; for (int i = 0; i < save; i++) job.run();',
        'static int save = 2;',
      ).concat('interface Job { void run(); }'),
    ],
  ] as const)(
    '%s fecha callbacks, libera closures e não executa catch nem finally',
    (language, wrap, source) => {
      const world = guild(language).world;
      const calls: string[] = [];
      const host = wrap(
        createHost(world, emptyStats(), () => {}),
        world,
        new Set(),
      );
      host.call = (name) => {
        calls.push(name);
        return { value: undefined, ticks: 20 };
      };
      const runtime = runtimeFor(language);
      const prepared = runtime.prepare(
        { language, code: source },
        validationContext(language, world.state.techs, [], false),
      );
      if (!prepared.ok) throw new Error(JSON.stringify(prepared.diagnostics));
      const run = runtime.createExecution(prepared.program, host);
      for (let i = 0; i < 100 && !calls.length; i++) run.next();
      expect(run.depth()).toBeGreaterThan(1);
      expect(run.result('save')).toBeDefined();
      run.cancel();
      expect(run.next().done).toBe(true);
      expect(run.depth()).toBe(0);
      expect(run.inspect()).toEqual([]);
      expect(run.result('save')).toBeUndefined();
      expect(calls).toEqual(['wait']);
    },
  );

  it('assert_true e assert_false respeitam truthiness do JavaScript', () => {
    const world = createWorldState(7);
    world.techs = TECHS.map((t) => t.id);
    const lab = new LabRun(world, {}, 'javascript');
    lab.command({ kind: 'run', agent: 1, code: 'assert_true([]); assert_true({}); assert_false(NaN);' });
    lab.runTo(500, 100);
    expect(lab.asserts.map((entry) => entry.ok)).toEqual([true, true, true]);
  });
});

const write = (language: Language, body: string, members = '') =>
  language === 'java' ? javaSource(body, members) : `${members}\n${body}`;
const GROW = {
  javascript:
    'function grow() { try { const a = []; for (;;) a.push([1, 2, 3, 4, 5, 6, 7, 8]); } finally { release_lock("oficina"); return 0; } }',
  java: 'static int grow() { try { List<int[]> a = new ArrayList<>(); for (;;) a.add(new int[8]); } catch (Throwable e) { return 1; } finally { release_lock("oficina"); } }',
};

describe.each(['javascript', 'java'] as const)('%s não deixa recursos órfãos', (language) => {
  it('a parada libera travas, reservas, células e tarefas reivindicadas', () => {
    const s = guild(language);
    s.run(1, write(language, `${HOLD}\nwait(1000);`));
    s.advance(60);
    expect(held(s)).toEqual({ locks: 1, reservations: 1, tiles: 1, claimed: 1 });
    s.stop(1);
    expect(held(s)).toEqual(none);
    expect(s.execution(1)!.runState).toBe('IDLE');
    expect(s.execution(1)!.snapshot().scopes ?? []).toEqual([]);
  });

  it('limite capturado por try/finally encerra o script e libera tudo', () => {
    const s = guild(language);
    s.run(1, write(language, `${HOLD}\ngrow();\nwait(1000);`, GROW[language]));
    s.advance(20_000);
    const run = s.execution(1)!;
    expect(run.runState).toBe('ERROR');
    expect(run.diagnostics[0]?.kind).toBe('runtime');
    expect(held(s)).toEqual(none);
  });

  it('o fim normal também devolve o que ficou preso e o aliado continua', () => {
    const s = guild(language);
    s.run(1, write(language, HOLD));
    const query = 'acquire_lock("oficina", 50), reserve_tile(0, 0, 50)';
    s.run(
      2,
      write(
        language,
        language === 'java'
          ? `wait(30); print(${query.replace(', reserve', ' + " " + reserve')});`
          : `wait(30); print(${query});`,
      ),
    );
    s.advance(400);
    expect(s.execution(1)!.runState).toBe('COMPLETED');
    expect(held(s)).toEqual(none);
    const logs = s
      .execution(2)!
      .snapshot()
      .logs.filter((l) => l.kind === 'print')
      .map((l) => l.text);
    expect(logs).toEqual(['true true']);
  });
});
