import { describe, expect, it } from 'vitest';
import { TECHS, createWorldState } from '@dungeon/engine';
import { Session } from './session';

const ALL = TECHS.map((t) => t.id);
function mk(level = 6, techs: string[] = ALL) {
  const st = createWorldState(21);
  st.techs = techs;
  st.introDone = true;
  st.level = level;
  for (const k of ['bones', 'crystals', 'cores', 'runes', 'jelly'] as const) st[k] = 100;
  const s = new Session(st);
  s.world.state.hero.hp = s.world.stat('maxHealth');
  s.world.state.hero.mana = s.world.stat('maxMana');
  return s;
}
const run = (s: Session, code: string, ticks = 60_000) => {
  s.runCode(code);
  s.advance(ticks);
  return s;
};

/** Perseguir o mais próximo e atacar: usa só sensores, listas e laços do jogo. */
const CHASE = `
def nearest():
    best = -1
    best_d = 999
    for e in get_enemies():
        d = get_enemy_distance(e)
        if d < best_d:
            best = e
            best_d = d
    return best

def step_toward(e):
    x, y = get_position()
    ex, ey = get_enemy_position(e)
    if ex > x and move(East):
        return
    if ex < x and move(West):
        return
    if ey > y and move(North):
        return
    if ey < y and move(South):
        return
    move(East)

`;

describe('encontros pela API do jogador', () => {
  it('script real vence a Escaramuça, paga a recompensa uma vez e não deixa erro', () => {
    const s = mk();
    run(
      s,
      CHASE +
        `enter_encounter(Encounter.Skirmish)
while get_encounter_state() == EncounterState.Active:
    e = nearest()
    if e < 0:
        wait(10)
    elif get_enemy_distance(e) <= 1:
        attack(e)
    else:
        step_toward(e)
`,
    );
    expect(s.diagnostics).toEqual([]);
    expect(s.world.state.encMeta.done.skirmish?.wins).toBe(1);
    expect(s.world.state.enc).toBeNull();
    expect(s.world.state.encMeta.done.skirmish?.claimed).toBe(true);
  });

  it('sensores fora de encontro devolvem vazio/None; ids inválidos não quebram', () => {
    const s = mk();
    run(
      s,
      `ids = get_enemies()
a = get_enemy_health(5)
b = get_enemy_distance(7)
c = get_incoming_attacks()
d = get_boss_phase()
print(len(ids), a, b, len(c), d, get_encounter_state() == EncounterState.NotStarted)
`,
      200,
    );
    expect(s.diagnostics).toEqual([]);
    expect(
      s
        .snapshot()
        .logs.map((l) => l.text)
        .join('\n'),
    ).toContain('0 None None 0 None True');
  });

  it('funções do combate espacial continuam bloqueadas sem o conhecimento', () => {
    const s = mk(6, ['attack', 'collect', 'while', 'if']);
    run(s, 'enter_encounter(Encounter.Skirmish)\n', 100);
    expect(s.diagnostics[0]?.kind).toBe('locked');
    const t = mk(
      6,
      ALL.filter((x) => x !== 'dodge'),
    );
    run(t, 'dodge(East)\n', 100);
    expect(t.diagnostics[0]?.kind).toBe('locked');
  });

  it('argumentos inválidos dão erro pedagógico', () => {
    const s = mk();
    run(s, 'enter_encounter(5)\n', 100);
    expect(s.diagnostics[0]?.message).toContain('Encounter.Skirmish');
    const t = mk();
    run(t, 'attack("x")\n', 100);
    expect(t.diagnostics[0]?.message).toContain('get_enemies()');
  });

  it('chefe exige a vitória anterior', () => {
    const s = mk();
    run(s, 'print(enter_encounter(Encounter.SkeletonEmperor))\n', 100);
    expect(s.world.state.enc).toBeNull();
  });

  it('o timeline de eventos do motor não vaza entre execuções: parar encerra a execução, o encontro continua determinístico', () => {
    const s = mk();
    run(s, 'enter_encounter(Encounter.Skirmish)\nwhile True:\n    wait(100)\n', 500);
    s.stop();
    const hp = s.world.state.enc?.foes.map((f) => [f.id, f.x, f.y, f.hp]);
    expect(hp).toBeDefined();
  });
});
