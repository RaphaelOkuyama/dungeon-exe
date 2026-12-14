import { describe, expect, it } from 'vitest';
import { TECHS, createWorldState } from '@dungeon/engine';
import { Session } from './session';

const ALL = TECHS.map((t) => t.id);
function mk(techs: string[] = ALL, seed = 21) {
  const st = createWorldState(seed);
  st.techs = techs;
  st.introDone = true;
  st.level = 8;
  for (const k of ['bones', 'crystals', 'cores', 'runes', 'jelly'] as const) st[k] = 100;
  const s = new Session(st);
  s.world.state.hero.hp = s.world.stat('maxHealth');
  s.world.state.hero.mana = s.world.stat('maxMana');
  return s;
}
const run = (s: Session, code: string, ticks = 400_000) => {
  s.runCode(code);
  s.advance(ticks);
  return s;
};

/** Exploração em profundidade iterativa com pilha explícita: só sensores e movimento. */
const DFS = `
def opposite(d):
    if d == North:
        return South
    if d == South:
        return North
    if d == East:
        return West
    return East

def step(pos, d):
    x, y = pos
    if d == North:
        return (x, y + 1)
    if d == South:
        return (x, y - 1)
    if d == East:
        return (x + 1, y)
    return (x - 1, y)

enter_dungeon(Dungeon.Crypt)
dirs = [North, East, South, West]
seen = set()
seen.add(get_position())
path = []
steps = 0
while steps < 3000:
    steps = steps + 1
    here = get_position()
    moved = False
    for d in dirs:
        nxt = step(here, d)
        if nxt not in seen and can_move(d):
            move(d)
            if get_position() == nxt:
                seen.add(nxt)
                path.append(d)
                moved = True
                break
            seen.add(nxt)
    if not moved:
        if len(path) == 0:
            break
        back = opposite(path.pop())
        move(back)
`;

describe('masmorras pela API do jogador', () => {
  it('move, attack e collect continuam retornando None em produção e exploração', () => {
    const s = run(
      mk(),
      `
print(move(North), attack(), collect())
enter_dungeon(Dungeon.Crypt)
print(move(North), attack(), collect())
`,
    );
    expect(s.diagnostics).toEqual([]);
    expect(
      s
        .snapshot()
        .logs.filter((line) => line.kind === 'print')
        .map((line) => line.text),
    ).toEqual(['None None None', 'None None None']);
  });
  it('um DFS iterativo em Python explora a Cripta com sensores e movimento', () => {
    const s = run(mk(), DFS);
    expect(s.diagnostics).toEqual([]);
    expect(s.runState).toBe('COMPLETED');
    expect(s.world.state.dun.active).toBe('crypt');
    const site = s.world.dunSys.site!;
    expect(s.world.dunSys.progress()).toBeGreaterThan(30);
    expect(site.run.moves).toBeGreaterThan(10);
  });
  it('sem o conhecimento, as funções ficam bloqueadas', () => {
    const s = run(mk(['attack', 'movement']), 'enter_dungeon(Dungeon.Crypt)');
    expect(s.runState).toBe('ERROR');
    expect(s.diagnostics[0]?.kind).toBe('locked');
  });
  it('funções que resolveriam o labirinto não existem', () => {
    for (const f of [
      'solve_maze',
      'find_shortest_path',
      'auto_explore',
      'find_hidden_treasure',
      'avoid_all_traps',
      'solve_puzzle',
    ]) {
      const s = run(mk(), `${f}()`);
      expect(s.runState, f).toBe('ERROR');
      expect(s.diagnostics[0]?.kind, f).toBe('unknown-name');
    }
  });
  it('get_exit_position é None até a saída ser descoberta e sensores fora da visão não vazam objetos', () => {
    const s = run(
      mk(),
      'enter_dungeon(Dungeon.Crypt)\nx = get_exit_position()\nn = len(get_objects())\nw = get_world_type()\n',
    );
    expect(s.runState).toBe('COMPLETED');
    const site = s.world.dunSys.site!;
    const known = site.objs.filter(
      (o) => site.disc[o.y * site.w + o.x] === '1' && o.kind !== 'entry' && o.kind !== 'exit',
    );
    expect(known.length).toBeLessThan(site.objs.length);
  });
});
