import { GEAR } from './equipment';
import type { Cost } from './creatures';

/** Receitas orientadas a dados (05-E). Gear = instância nova; Item = consumível na mochila (`bag`). */
export type RecipeOut = { kind: 'gear'; def: string } | { kind: 'item'; id: string };
export interface RecipeDef {
  id: string;
  constant: string;
  name: string;
  tech: string;
  cost: Cost;
  /** ticks por unidade fabricada */
  ticks: number;
  out: RecipeOut;
  /** máximo por chamada */
  maxBatch: number;
  /** exige esta receita liberada por um chefe (`encMeta.recipes`) */
  unlock?: string;
}

export interface ItemDef {
  id: string;
  constant: string;
  name: string;
  description: string;
  /** vida/mana imediatas (pontos) */
  heal?: number;
  mana?: number;
  /** efeito temporário aplicado em si */
  effect?: { id: string; power: number };
  /** efeitos do aventureiro removidos ao usar (ex.: veneno) */
  cure?: string[];
  /** limite de unidades guardadas */
  cap: number;
}
/** Todas as poções compartilham uma recarga de uso (anti-spam determinístico). */
export const ITEM_COOLDOWN = 100;
export const ITEM_USE_TICKS = 15;
export const ITEMS: ItemDef[] = [
  {
    id: 'minor_health',
    constant: 'MinorHealthPotion',
    name: 'Poção de Vida Menor',
    description: 'Recupera 40 de vida.',
    heal: 40,
    cap: 30,
  },
  {
    id: 'minor_mana',
    constant: 'MinorManaPotion',
    name: 'Poção de Mana Menor',
    description: 'Recupera 15 de mana.',
    mana: 15,
    cap: 30,
  },
  {
    id: 'greater_health',
    constant: 'GreaterHealthPotion',
    name: 'Poção de Vida Superior',
    description: 'Recupera 100 de vida.',
    heal: 100,
    cap: 20,
  },
  {
    id: 'greater_mana',
    constant: 'GreaterManaPotion',
    name: 'Poção de Mana Superior',
    description: 'Recupera 40 de mana.',
    mana: 40,
    cap: 20,
  },
  {
    id: 'defense_elixir',
    constant: 'DefenseElixir',
    name: 'Elixir de Defesa',
    description: '+6 de defesa por 600 ticks.',
    effect: { id: 'defense_up', power: 6 },
    cap: 10,
  },
  {
    id: 'strength_elixir',
    constant: 'StrengthElixir',
    name: 'Elixir de Força',
    description: '+6 de ataque por 600 ticks.',
    effect: { id: 'strength_up', power: 6 },
    cap: 10,
  },
];
ITEMS.push({
  id: 'antidote',
  constant: 'Antidote',
  name: 'Antídoto',
  description: 'Remove o veneno.',
  cure: ['poisoned'],
  cap: 10,
});
export const itemDef = (id: string) => ITEMS.find((i) => i.id === id);
export const itemByConstant = (c: string) => ITEMS.find((i) => i.constant === c);

const potion = (id: string, constant: string, name: string, cost: Cost, ticks: number): RecipeDef => ({
  id,
  constant,
  name,
  tech: 'alchemy',
  cost,
  ticks,
  out: { kind: 'item', id },
  maxBatch: 10,
});
const gearCost: Record<string, Cost> = {
  bone_sword: { jelly: 20, bones: 8 },
  crystal_blade: { jelly: 40, bones: 10, crystals: 8 },
  vampiric_sword: { jelly: 50, bones: 15, cores: 2 },
  arcane_staff: { jelly: 30, bones: 6, crystals: 10 },
  runic_shield: { jelly: 30, bones: 10, runes: 3 },
  reflective_shield: { jelly: 60, bones: 12, runes: 5, crystals: 6 },
  stone_helm: { jelly: 15, bones: 4 },
  watcher_helm: { jelly: 25, bones: 8, crystals: 4 },
  bone_armor: { jelly: 25, bones: 14 },
  crystal_armor: { jelly: 50, bones: 10, crystals: 14 },
  traveler_boots: { jelly: 20, bones: 6 },
  arcane_boots: { jelly: 35, crystals: 8, runes: 2 },
  energy_ring: { jelly: 40, crystals: 8, cores: 2 },
  mana_ring: { jelly: 25, crystals: 6 },
  regen_ring: { jelly: 25, bones: 6, essence: 1 },
  summon_amulet: { jelly: 45, bones: 8, cores: 2, runes: 2 },
  efficiency_amulet: { jelly: 45, crystals: 8, cores: 2 },
};
export const RECIPES: RecipeDef[] = [
  potion('minor_health', 'MinorHealthPotion', 'Poção de Vida Menor', { jelly: 4 }, 30),
  potion('minor_mana', 'MinorManaPotion', 'Poção de Mana Menor', { jelly: 3, crystals: 1 }, 30),
  potion(
    'greater_health',
    'GreaterHealthPotion',
    'Poção de Vida Superior',
    { jelly: 10, bones: 2, crystals: 1 },
    50,
  ),
  potion('greater_mana', 'GreaterManaPotion', 'Poção de Mana Superior', { jelly: 8, crystals: 4 }, 50),
  potion('defense_elixir', 'DefenseElixir', 'Elixir de Defesa', { jelly: 8, bones: 6 }, 60),
  potion('strength_elixir', 'StrengthElixir', 'Elixir de Força', { jelly: 8, bones: 3, crystals: 2 }, 60),
  { ...potion('antidote', 'Antidote', 'Antídoto', { jelly: 5, bones: 2 }, 40), tech: 'antidote' },
  ...GEAR.filter((g) => gearCost[g.id]).map((g): RecipeDef => ({
    id: g.id,
    constant: g.constant,
    name: g.name,
    tech: 'crafting',
    cost: gearCost[g.id]!,
    ticks: 120,
    out: { kind: 'gear', def: g.id },
    maxBatch: 3,
  })),
];
/** Lendários: custo alto e receita liberada pela primeira vitória sobre o chefe correspondente. */
const legendary = (id: string, cost: Cost): RecipeDef => {
  const g = GEAR.find((x) => x.id === id)!;
  return {
    id,
    constant: g.constant,
    name: g.name,
    tech: 'crafting',
    cost,
    ticks: 240,
    out: { kind: 'gear', def: id },
    maxBatch: 1,
    unlock: id,
  };
};
RECIPES.push(
  legendary('slime_crown', { jelly: 120, crystals: 20, cores: 4 }),
  legendary('emperor_aegis', { bones: 80, crystals: 20, cores: 6, runes: 8 }),
  legendary('fang_blade', { crystals: 40, cores: 10, runes: 12, bones: 40 }),
);
/** Equipamentos de exploração (07): receitas liberadas por masmorras ou pagas com ouro ancestral. */
const explore = (id: string, cost: Cost, unlock?: string): RecipeDef => {
  const g = GEAR.find((x) => x.id === id)!;
  return {
    id,
    constant: g.constant,
    name: g.name,
    tech: 'crafting',
    cost,
    ticks: 160,
    out: { kind: 'gear', def: id },
    maxBatch: 1,
    ...(unlock ? { unlock } : {}),
  };
};
RECIPES.push(
  explore('arcane_lantern', { jelly: 40, crystals: 12, runes: 3, ancient: 2 }, 'arcane_lantern'),
  explore('explorer_boots', { jelly: 40, bones: 8, crystals: 10, ancient: 2 }, 'explorer_boots'),
  explore('cartographer_amulet', { jelly: 50, crystals: 10, runes: 2, ancient: 3 }),
  explore('labyrinth_armor', { bones: 40, crystals: 14, cores: 3, ancient: 6 }, 'labyrinth_armor'),
  explore('minotaur_ring', { bones: 20, crystals: 8, cores: 2, ancient: 8 }, 'minotaur_ring'),
);
export const recipeDef = (id: string) => RECIPES.find((r) => r.id === id);
export const recipeByConstant = (c: string) => RECIPES.find((r) => r.constant === c);

/** Custo de aprimorar de +n para +n+1 (n = 0..4): cresce progressivamente. */
export const UPGRADE_COST: Cost[] = [
  { jelly: 20, bones: 5 },
  { jelly: 40, bones: 10 },
  { jelly: 60, bones: 10, crystals: 5 },
  { jelly: 90, bones: 15, crystals: 10 },
  { jelly: 130, bones: 20, crystals: 15 },
];
export const UPGRADE_TICKS = 80;
export const ENCHANT_TICKS = 100;
/** Reciclar devolve esta fração (milésimos) do custo de fabricação e 30% do que foi investido em melhorias. */
export const RECYCLE_RETURN = 500;
export const RECYCLE_UPGRADE_RETURN = 300;
export const RECYCLE_TICKS = 60;
