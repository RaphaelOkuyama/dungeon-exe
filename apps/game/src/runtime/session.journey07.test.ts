import { describe, expect, it } from 'vitest';
import { TECHS, closureOf, createWorldState } from '@dungeon/engine';
import { Session } from './session';

/**
 * Progressão legítima até a primeira masmorra (07), headless e sem fixtures: campanha nova, moedas produzidas pelo
 * interpretador real, conhecimentos comprados pela validação da árvore (Session.buy), e a exploração feita por um script
 * que só usa o fecho de `dungeon_entry` (sem def/else/and/not/can_move): regra da mão direita com listas; `move()` não
 * devolve sucesso, então o script compara a posição antes e depois.
 */
const WALL_FOLLOW = [
  'enter_dungeon(Dungeon.Crypt)',
  'D = [North, East, South, West]',
  'RIGHT = [1, 2, 3, 0]',
  'LEFT = [3, 0, 1, 2]',
  'h = 0',
  'for i in range(900):',
  '    p = get_position()',
  '    move(D[RIGHT[h]])',
  '    if get_position() != p:',
  '        h = RIGHT[h]',
  '    if get_position() == p:',
  '        move(D[h])',
  '        if get_position() == p:',
  '            h = LEFT[h]',
].join('\n');

describe('progressão legítima até a masmorra', () => {
  it('campanha nova → moedas → fecho de dungeon_entry → cripta explorada por código', () => {
    const s = new Session(createWorldState(7));
    const w = () => s.snapshot().world;
    const order = TECHS.map((t) => t.id).filter((id) => closureOf('dungeon_entry').includes(id));
    let guard = 0;
    while (!w().techs.includes('dungeon_entry')) {
      for (const id of order) if (!w().techs.includes(id)) s.buy(id);
      const has = (t: string) => w().techs.includes(t);
      const code = has('while')
        ? 'while True:\n    attack()\n    collect()'
        : Array(40)
            .fill(has('collect') ? 'attack()\ncollect()' : 'attack()')
            .join('\n');
      const before = w().tick;
      s.runCode(code);
      while (s.snapshot().runState === 'RUNNING' && w().tick - before < 6000) s.advance(1500);
      s.stop();
      expect(++guard, `preso: coins=${w().coins} techs=${w().techs.length}`).toBeLessThan(400);
    }
    expect(w().techs.filter((t) => !order.includes(t))).toEqual([]);
    s.runCode(WALL_FOLLOW);
    for (let i = 0; i < 200 && s.snapshot().runState === 'RUNNING'; i++) s.advance(2000);
    const snap = s.snapshot();
    expect(snap.diagnostics.map((d) => d.message)).toEqual([]);
    expect(snap.runState).toBe('COMPLETED');
    const site = snap.world.dun.sites['crypt'];
    expect(site, 'a cripta foi gerada').toBeDefined();
    expect(site!.run.moves).toBeGreaterThan(30);
    const disc = [...site!.disc].filter((c) => c === '1').length;
    expect(disc, 'células descobertas').toBeGreaterThan(40);
    console.log(
      'JOURNEY07',
      guard,
      'ciclos de farm; tick',
      snap.world.tick,
      'passos',
      site!.run.moves,
      'descobertas',
      disc,
      'objetivos',
      snap.world.objectives.join(','),
    );
  }, 600_000);
});
