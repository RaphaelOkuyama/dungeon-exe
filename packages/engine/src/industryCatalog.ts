import { CONFIG } from './config';
import type { Cost, ResourceId } from './creatures';
import type { FacilityId, Material, MaterialCost } from './facilities';
import { RECIPES, type RecipeOut } from './recipes';

export type IndustryOutput =
  | RecipeOut
  | { kind: 'resource'; id: ResourceId; units: number }
  | { kind: 'material'; id: Material; units: number };

export interface IndustryRecipe {
  id: string;
  constant: string;
  name: string;
  facility: FacilityId;
  tech: string;
  cost: Cost;
  material?: MaterialCost;
  ticks: number;
  energy: number;
  maxBatch: number;
  out: IndustryOutput;
  unlock?: string;
}

export const INDUSTRY_RECIPES: IndustryRecipe[] = [
  ...RECIPES.map((r): IndustryRecipe => ({
    ...r,
    facility: r.out.kind === 'gear' ? 'Blacksmith' : 'Alchemist',
    energy: r.out.kind === 'gear' ? 2 : 1,
    maxBatch: r.unlock ? r.maxBatch : Math.max(r.maxBatch, r.out.kind === 'item' ? 10 : 3),
  })),
  {
    id: 'catalyst_batch',
    constant: 'CatalystBatch',
    name: 'Catalisadores',
    facility: 'Alchemist',
    tech: 'catalysts',
    cost: CONFIG.catalyst.recipe,
    ticks: 140,
    energy: 2,
    maxBatch: CONFIG.catalyst.maxBatch,
    out: { kind: 'resource', id: 'catalyst', units: CONFIG.catalyst.yield },
  },
  {
    id: 'concentrated_gel',
    constant: 'ConcentratedGel',
    name: 'Gel concentrado',
    facility: 'Refinery',
    tech: 'base_refining',
    cost: { jelly: 6 },
    ticks: 80,
    energy: 0,
    maxBatch: 10,
    out: { kind: 'material', id: 'gel', units: 1 },
  },
  {
    id: 'bone_alloy',
    constant: 'BoneAlloy',
    name: 'Liga óssea',
    facility: 'Refinery',
    tech: 'base_refining',
    cost: { bones: 3, crystals: 1 },
    material: { gel: 1 },
    ticks: 100,
    energy: 1,
    maxBatch: 8,
    out: { kind: 'material', id: 'alloy', units: 1 },
  },
  {
    id: 'refined_crystal',
    constant: 'RefinedCrystal',
    name: 'Cristal refinado',
    facility: 'Refinery',
    tech: 'base_refining',
    cost: { crystals: 4 },
    material: { alloy: 1 },
    ticks: 120,
    energy: 2,
    maxBatch: 8,
    out: { kind: 'material', id: 'refined', units: 1 },
  },
  {
    id: 'stabilized_core',
    constant: 'StabilizedCore',
    name: 'Núcleo estabilizado',
    facility: 'Refinery',
    tech: 'base_refining',
    cost: { cores: 2, runes: 1 },
    material: { refined: 1 },
    ticks: 170,
    energy: 3,
    maxBatch: 4,
    out: { kind: 'material', id: 'core', units: 1 },
  },
  {
    id: 'purified_essence',
    constant: 'PurifiedEssence',
    name: 'Essência purificada',
    facility: 'RuneWorkshop',
    tech: 'base_runes',
    cost: { essence: 3, runes: 1 },
    material: { refined: 1 },
    ticks: 170,
    energy: 3,
    maxBatch: 4,
    out: { kind: 'material', id: 'pure', units: 1 },
  },
  {
    id: 'arcane_charge',
    constant: 'ArcaneCharge',
    name: 'Carga arcana',
    facility: 'ArcaneTower',
    tech: 'base_energy',
    cost: { crystals: 3, cores: 1 },
    ticks: 200,
    energy: 0,
    maxBatch: 5,
    out: { kind: 'resource', id: 'energy', units: 8 },
  },
  {
    id: 'summoning_reagents',
    constant: 'SummoningReagents',
    name: 'Reagentes de invocação',
    facility: 'SummoningChamber',
    tech: 'base_expeditions',
    cost: { jelly: 6, bones: 3, crystals: 2 },
    material: { pure: 1 },
    ticks: 130,
    energy: 1,
    maxBatch: 5,
    out: { kind: 'resource', id: 'catalyst', units: 5 },
  },
  {
    id: 'travel_rations',
    constant: 'TravelRations',
    name: 'Poções para expedição',
    facility: 'ExpeditionHall',
    tech: 'base_expeditions',
    cost: { jelly: 4, bones: 1 },
    material: { gel: 1 },
    ticks: 75,
    energy: 1,
    maxBatch: 8,
    out: { kind: 'item', id: 'minor_health' },
  },
];

const lookup = new Map(INDUSTRY_RECIPES.map((recipe) => [recipe.id, recipe]));
export const industryRecipe = (id: string) => lookup.get(id);
export const industryConstant = (name: string) =>
  INDUSTRY_RECIPES.find((recipe) => recipe.constant === name)?.id;
