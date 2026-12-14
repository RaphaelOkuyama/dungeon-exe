import { describe, expect, it } from 'vitest';
import { createWorldState } from '@dungeon/engine';
import { Session } from './session';

const BASE = [
  'attack',
  'collect',
  'variables',
  'compare',
  'if',
  'while',
  'print_tech',
  'vitals',
  'mana_sense',
  'stat_sense',
  'resource_sense',
  'lists',
  'math',
  'equipment',
  'item_sense',
  'crafting',
  'alchemy',
  'gear_upgrade',
  'recycling',
  'enchanting',
  'rune',
];
function run(code: string, techs: string[] = []) {
  const st = createWorldState(7);
  st.techs = [...BASE, ...techs];
  st.introDone = true;
  st.level = 8;
  Object.assign(st, { jelly: 500, bones: 100, crystals: 100, cores: 10, runes: 30, essence: 10 });
  const s = new Session(st);
  s.runCode(code);
  s.advance(4000);
  return s;
}
const out = (s: Session) => s.snapshot().logs.map((l) => l.text);

describe('API de crafting', () => {
  it('fabricar, equipar, aprimorar, encantar e reciclar por código', () => {
    const s = run(
      [
        'craft(Recipe.BoneSword)',
        'ids = get_items(Slot.Weapon)',
        'new = ids[1]',
        'print(get_item_type(new) == Gear.BoneSword, can_craft(Recipe.StoneHelm), get_recipe_cost(Recipe.BoneSword, Resource.Gelatin))',
        'equip(new)',
        'upgrade_item(new)',
        'enchant(new, Enchant.Power)',
        'print(get_item_level(new), get_stat(Stat.Attack))',
        'old = ids[0]',
        'print(recycle_item(old), recycle_item(new))',
      ].join('\n'),
    );
    expect(s.diagnostics.map((d) => d.message)).toEqual([]);
    const o = out(s);
    expect(o).toContain('True True 20');
    expect(o.some((l) => l.startsWith('1 '))).toBe(true);
    expect(o).toContain('True False');
  });
  it('poção por código com condição; tipos errados e falta de conhecimento dão erro pedagógico', () => {
    const s = run(
      'craft(Recipe.MinorHealthPotion, 2)\nprint(get_item_count(Item.MinorHealthPotion), can_use_item(Item.MinorHealthPotion), use_item(Item.MinorHealthPotion))',
    );
    expect(out(s)).toContain('2 True True'); // vida 100/156 no nível 8: pode usar
    expect(run('craft(1)').runState).toBe('ERROR');
    expect(run('use_item(Item.Nada)').runState).toBe('ERROR');
    const st = createWorldState(1);
    st.techs = ['attack', 'if'];
    const s2 = new Session(st);
    s2.runCode('craft(Recipe.StoneHelm)');
    s2.advance(100);
    expect(s2.runState).toBe('ERROR');
  });
});
