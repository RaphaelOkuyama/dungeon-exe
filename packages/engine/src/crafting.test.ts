import { describe, expect, it } from 'vitest';
import { RECIPES, UPGRADE_COST, recipeDef } from './recipes';
import { GEAR } from './equipment';
import { World, createWorldState } from './world';

const TECHS = [
  'vitals',
  'if',
  'equipment',
  'resource_sense',
  'mana_sense',
  'stat_sense',
  'item_sense',
  'crafting',
  'alchemy',
  'gear_upgrade',
  'recycling',
  'enchanting',
  'skill_basics',
  'rune',
  'training_field',
  'enemy_sense',
  'attack',
  'collect',
  'while',
];
function mk(rich = true) {
  const st = createWorldState(5);
  st.techs = [...TECHS];
  st.level = 10;
  st.introDone = true;
  if (rich) Object.assign(st, { jelly: 2000, bones: 500, crystals: 500, cores: 50, runes: 100, essence: 50 });
  const w = new World(st);
  w.heal(1000);
  w.restoreMana(1000);
  return w;
}

describe('receitas', () => {
  it('toda peça do catálogo (exceto a inicial) tem receita; custos só usam recursos existentes e positivos', () => {
    for (const g of GEAR) if (g.id !== 'apprentice_sword') expect(recipeDef(g.id), g.id).toBeTruthy();
    for (const r of RECIPES) for (const v of Object.values(r.cost)) expect(v).toBeGreaterThan(0);
  });
  it('fabricar gera instâncias únicas e paga o custo exato', () => {
    const w = mk();
    const j = w.state.jelly;
    expect(w.craft('bone_sword', 2).ok).toBe(true);
    expect(w.state.jelly).toBe(j - 40);
    const ids = w.state.inv.items.filter((i) => i.def === 'bone_sword').map((i) => i.uid);
    expect(new Set(ids).size).toBe(2);
  });
  it('atômico: sem material, conhecimento ou com quantidade inválida nada muda', () => {
    const w = mk(false);
    w.state.jelly = 25;
    w.state.bones = 5; // osso insuficiente (precisa 8)
    const before = JSON.stringify(w.state);
    expect(w.craft('bone_sword').ok).toBe(false);
    expect(w.craft('bone_sword', 0).ok).toBe(false);
    expect(w.craft('bone_sword', 99).ok).toBe(false);
    expect(w.craft('inexistente').ok).toBe(false);
    expect(JSON.stringify(w.state)).toBe(before);
    const w2 = mk();
    w2.state.techs = w2.state.techs.filter((t) => t !== 'crafting');
    expect(w2.craftBlock('bone_sword', 1)).toBe('locked');
  });
  it('não fabrica durante o treino', () => {
    const w = mk();
    w.enterTraining('Slime');
    expect(w.craftBlock('stone_helm', 1)).toBe('busy');
  });
});

describe('alquimia', () => {
  it('poção cura sem passar do máximo; vida cheia falha sem consumir; recarga compartilhada', () => {
    const w = mk();
    w.craft('minor_health', 3);
    w.craft('minor_mana', 1);
    expect(w.useItem('minor_health').ok).toBe(false);
    expect(w.itemCount('minor_health')).toBe(3);
    w.state.hero.hp = 20;
    w.state.hero.hpAcc = 0;
    expect(w.useItem('minor_health').ok).toBe(true);
    expect(w.health()).toBe(60);
    expect(w.itemCount('minor_health')).toBe(2);
    w.state.hero.hp = 20;
    expect(w.itemUseBlock('minor_health')).toBe('cooldown');
    w.state.hero.mana = 0;
    expect(w.useItem('minor_mana').ok).toBe(false); // recarga
    for (let i = 0; i < 100; i++) w.tick();
    expect(w.useItem('minor_mana').ok).toBe(true);
    w.state.hero.hp = w.stat('maxHealth') - 5;
    for (let i = 0; i < 100; i++) w.tick();
    const hp = w.health();
    w.useItem('minor_health');
    expect(w.health()).toBeLessThanOrEqual(w.stat('maxHealth'));
    expect(w.health()).toBeGreaterThan(hp - 1);
  });
  it('elixir soma atributo e expira; limite de estoque', () => {
    const w = mk();
    const atk = w.stat('attack');
    w.craft('strength_elixir', 1);
    w.useItem('strength_elixir');
    expect(w.stat('attack')).toBe(atk + 6);
    for (let i = 0; i < 601; i++) w.tick();
    expect(w.stat('attack')).toBe(atk);
    for (let i = 0; i < 3; i++) w.craft('defense_elixir', 4);
    expect(w.itemCount('defense_elixir')).toBe(8);
    expect(w.craftBlock('defense_elixir', 4)).toBe('full'.replace('full', 'full'));
  });
});

describe('aprimoramento, encantamento, reciclagem', () => {
  it('aprimorar custa progressivamente, muda atributos equipados e para em +5', () => {
    const w = mk();
    const uid = w.state.inv.equipped.weapon!;
    const a0 = w.stat('attack');
    const j = w.state.jelly;
    expect(w.upgradeItem(uid).ok).toBe(true);
    expect(w.state.jelly).toBe(j - UPGRADE_COST[0]!.jelly!);
    expect(w.stat('attack')).toBeGreaterThan(a0);
    for (let i = 0; i < 4; i++) expect(w.upgradeItem(uid).ok).toBe(true);
    expect(w.item(uid)!.level).toBe(5);
    expect(w.upgradeItem(uid).ok).toBe(false);
  });
  it('encantar: máximo 2, sem repetir, custa runas e essência, aplica atributos', () => {
    const w = mk();
    const uid = w.state.inv.equipped.weapon!;
    const a0 = w.stat('attack');
    expect(w.enchantItem(uid, 'power').ok).toBe(true);
    expect(w.stat('attack')).toBe(a0 + 3);
    expect(w.enchantBlock(uid, 'power')).toBe('repeated');
    expect(w.enchantItem(uid, 'focus').ok).toBe(true);
    expect(w.enchantBlock(uid, 'warding')).toBe('max');
    expect(w.manaCost(10)).toBe(9);
  });
  it('reciclar: devolve metade, apaga a instância, protege equipadas, não repete', () => {
    const w = mk();
    w.craft('bone_sword');
    const uid = w.state.inv.items.find((i) => i.def === 'bone_sword')!.uid;
    const j = w.state.jelly;
    expect(w.recycleItem(uid).ok).toBe(true);
    expect(w.state.jelly).toBe(j + 10);
    expect(w.item(uid)).toBeUndefined();
    expect(w.recycleItem(uid).ok).toBe(false);
    expect(w.recycleBlock(w.state.inv.equipped.weapon!)).toBe('equipped');
  });
  it('sem ciclo lucrativo: fabricar + reciclar sempre perde material', () => {
    const w = mk();
    const before = { jelly: w.state.jelly, bones: w.state.bones, crystals: w.state.crystals };
    for (const r of RECIPES.filter((x) => x.out.kind === 'gear')) {
      w.craft(r.id);
      w.recycleItem(w.state.inv.nextItem - 1);
    }
    expect(w.state.jelly).toBeLessThan(before.jelly);
    expect(w.state.bones).toBeLessThanOrEqual(before.bones);
    expect(w.state.crystals).toBeLessThanOrEqual(before.crystals);
  });
});
