import { expect, it } from 'vitest';
import { closureOf, createWorldState } from '@dungeon/engine';
import { GuildSession } from './guildSession';

function guild(coins: number) {
  // Fixture: moedas e conhecimentos semeados; as ações administrativas passam pelas regras normais.
  const state = createWorldState(3);
  state.introDone = true;
  state.techs = [...new Set([...closureOf('orchestration'), ...closureOf('collect')])];
  state.coins = coins;
  state.jelly = 200;
  const g = new GuildSession(state, 'Líder');
  g.registry.set('coleta', 'attack()\ncollect()');
  g.registry.set('quebrado', 'collect(1)');
  return g;
}

function play(g: GuildSession, code: string, ticks = 5000) {
  g.run(1, code);
  g.advance(ticks);
  return g.execution(1)!.snapshot();
}

it('o líder compra, recruta e atribui scripts registrados pelas regras normais', () => {
  const g = guild(500);
  const before = g.world.state.coins;
  const snap = play(
    g,
    [
      'a = has_tech("print_tech")',
      'b = learn_tech("print_tech")',
      'c = learn_tech("print_tech")',
      'd = recruit_adventurer("Bia")',
      'e = run_registered(2, "coleta")',
      'f = run_registered(2, "inexistente")',
    ].join('\n'),
  );
  expect(snap.diagnostics).toEqual([]);
  expect(g.world.state.techs).toContain('print_tech');
  expect(g.members).toHaveLength(2);
  expect(g.world.state.coins).toBeLessThan(before);
  expect(g.adminLog.map((e) => [e.action, e.ok])).toEqual([
    ['learn', true],
    ['learn', false],
    ['recruit', true],
    ['run', true],
    ['run', false],
  ]);
  expect(g.adminCounts).toEqual({ script: 5, manifest: 0, interface: 0 });
});

it('falha sem dinheiro e não deixa membros administrarem', () => {
  const g = guild(0);
  play(g, 'r = recruit_adventurer("Bia")');
  expect(g.members).toHaveLength(1);
  const rich = guild(500);
  play(rich, 'recruit_adventurer("Bia")');
  rich.registry.set('golpe', 'learn_tech("print_tech")');
  play(rich, 'run_registered(2, "golpe")');
  rich.advance(2000);
  const member = rich.execution(2)!;
  expect(member.runState).toBe('ERROR');
  expect(member.diagnostics[0]?.message).toMatch(/só o líder/);
  expect(rich.world.state.techs).not.toContain('print_tech');
});

it('detecta erro e reinicia respeitando o intervalo mínimo', () => {
  const g = guild(500);
  const snap = play(
    g,
    [
      'recruit_adventurer("Bia")',
      'run_registered(2, "quebrado")',
      'wait(20)',
      'e = get_script_state(2)',
      'cedo = run_registered(2, "coleta")',
      'wait(120)',
      'tarde = run_registered(2, "coleta")',
    ].join('\n'),
  );
  expect(snap.diagnostics).toEqual([]);
  const runs = g.adminLog.filter((e) => e.action === 'run').map((e) => e.ok);
  expect(runs).toEqual([true, false, true]);
  expect(g.scriptState(2)).not.toBe('ERROR');
});
