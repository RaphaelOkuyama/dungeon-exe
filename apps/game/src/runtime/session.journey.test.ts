import { describe, expect, it } from 'vitest';
import { TECHS, closureOf, createWorldState } from '@dungeon/engine';
import { Session } from './session';

/**
 * Progressão legítima (headless, sem fixtures): campanha nova, recursos produzidos pelo interpretador real,
 * conhecimentos comprados pela mesma validação da árvore (Session.buy), cada fase com um script que só usa o que já foi adquirido.
 */
const FARM = ['while True:', '    attack()', '    collect()'].join('\n');
// clear_tile() numa célula de slime a prepara para invocação; numa célula vazia de invocação, devolve aos slimes
const FARM_SKEL = Array(8)
  .fill(['clear_tile()', 'summon(Enemy.Skeleton)', ...Array(14).fill('attack()'), 'collect()'].join('\n'))
  .join('\n');

const WANT = [
  'training_field',
  'equipment',
  'item_sense',
  'crafting',
  'skill_basics',
  'skeleton',
  'else_elif',
  'math',
  'bool_ops',
];

describe('progressão legítima da campanha nova', () => {
  it('recursos → conhecimentos → receita → peça → habilidade → treino → vitória, sem fixtures', () => {
    const s = new Session(createWorldState(11));
    const w = () => s.snapshot().world;
    const order = TECHS.map((t) => t.id).filter((id) =>
      WANT.some((g) => closureOf(g).includes(id) || g === id),
    );
    const farmCode = () => {
      const has = (t: string) => w().techs.includes(t);
      if (!has('while'))
        return Array(40)
          .fill(has('collect') ? 'attack()\ncollect()' : 'attack()')
          .join('\n');
      const body = has('skeleton') && w().jelly >= 20 ? FARM_SKEL : FARM;
      return body;
    };
    let guard = 0;
    while (!WANT.every((t) => w().techs.includes(t)) || w().bones < 8 || w().jelly < 20) {
      for (const id of order) if (!w().techs.includes(id)) s.buy(id);
      const before = w().tick;
      const code = farmCode();
      s.runCode(code);
      while (s.snapshot().runState === 'RUNNING' && w().tick - before < 6000) s.advance(1500);
      s.stop();
      expect(
        ++guard,
        `preso: coins=${w().coins} jelly=${w().jelly} bones=${w().bones} techs=${w().techs.length}`,
      ).toBeLessThan(400);
    }
    // receita → peça → equipar → habilidade → treino de risco → vitória (tudo por código)
    s.runCode(
      [
        'craft(Recipe.BoneSword)',
        'new = get_items(Slot.Weapon)[1]',
        'equip(new)',
        'enter_training(Enemy.Slime)',
        'kills = 0',
        'while kills < 2:',
        '    if can_attack():',
        '        if can_cast(Skill.PowerStrike):',
        '            cast(Skill.PowerStrike)',
        '        else:',
        '            attack()',
        '        if not enemy_nearby():',
        '            kills += 1',
        'leave_training()',
      ].join('\n'),
    );
    for (let i = 0; i < 60 && s.snapshot().runState === 'RUNNING'; i++) s.advance(2000);
    const logs = s
      .snapshot()
      .logs.map((l) => l.text)
      .join('\n');
    expect(
      s.snapshot().diagnostics.map((d) => d.message),
      logs,
    ).toEqual([]);
    expect(w().training.kills).toBeGreaterThanOrEqual(2);
    expect(w().inv.items.some((it) => it.def === 'bone_sword')).toBe(true);
    expect(w().inv.equipped.weapon).toBeDefined();
    expect(s.snapshot().stats.skillCasts).toBeGreaterThanOrEqual(1);
  });
});
