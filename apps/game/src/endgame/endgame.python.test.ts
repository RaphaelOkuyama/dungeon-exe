import { expect, it } from 'vitest';
import { CAMPAIGN_BOSSES, closureOf, createWorldState, generateValid } from '@dungeon/engine';
import { Session } from '../runtime/session';

// Fixture: vitórias e expedição marcadas; o Portal, a tentativa e as ações passam pelo interpretador real.
function portal(techs: string[]) {
  const state = createWorldState(7);
  state.introDone = true;
  state.techs = techs;
  const crypt = generateValid('crypt', 'crypt', 7).site!;
  crypt.completed = 1;
  state.dun.sites['crypt'] = crypt;
  for (const id of CAMPAIGN_BOSSES)
    state.encMeta.done[id] = { state: 'VICTORY', wins: 1, defeats: 0, claimed: true, best: null, last: null };
  const s = new Session(state);
  expect(s.world.endgame.conclude()).toBe(true);
  return s;
}

function run(s: Session, code: string) {
  s.runCode(code);
  for (let i = 0; i < 20 && s.snapshot().runState === 'RUNNING'; i++) s.advance(5000);
  return s.snapshot();
}

it('as funções do Abismo exigem o Portal do Abismo na árvore', () => {
  const snap = run(portal(closureOf('dungeon_entry')), 'enter_abyss()');
  expect(snap.diagnostics[0]?.kind).toBe('locked');
});

it('o script entra no Abismo, lê o andar e recua sem receber o pendente', () => {
  const s = portal(closureOf('abyss_portal'));
  const coins = s.world.state.coins;
  const snap = run(
    s,
    'if enter_abyss():\n    d = get_abyss_depth()\n    m = get_abyss_modifiers()\n    leave_dungeon()',
  );
  expect(snap.diagnostics).toEqual([]);
  const last = snap.world.endgame?.history[0];
  expect(last?.mode).toBe('abyss');
  expect(last?.result).toBe('abandoned');
  expect(last?.stage).toBe(1);
  expect(snap.world.coins).toBe(coins);
});

it('a Arena abre o duelo local pelo código e o abandono encerra a tentativa', () => {
  const s = portal(closureOf('endgame_combat'));
  const snap = run(
    s,
    'if enter_arcane_arena("classic"):\n    etapa = get_endgame_stage()\n    leave_encounter()',
  );
  expect(snap.diagnostics).toEqual([]);
  expect(snap.world.endgame?.history[0]).toMatchObject({ mode: 'arena', result: 'abandoned' });
});
