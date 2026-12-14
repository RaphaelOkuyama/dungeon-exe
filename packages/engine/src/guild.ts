import type { WorldState } from './world';
import type { Cost } from './creatures';
import type { GuildServicesState } from './guildServices';

export const MAX_ADVENTURERS = 32;
export const FIRST_ADVENTURER = 1;

export const GUILD_CAPACITIES = [
  ['guild_company', 2],
  ['guild_group', 4],
  ['guild_squad', 8],
  ['guild_order', 16],
  ['guild_grand', 32],
] as const;

export function guildCapacity(techs: readonly string[]): number {
  return GUILD_CAPACITIES.reduce<number>(
    (capacity, [id, limit]) => (techs.includes(id) ? limit : capacity),
    1,
  );
}

export function recruitCost(id: number): Cost {
  return { coins: 30 + id * 10, jelly: 8 + id, ...(id >= 5 ? { bones: 2, crystals: 1 } : {}) };
}

export const ADVENTURER_FIELDS = [
  'x',
  'y',
  'level',
  'xp',
  'hero',
  'training',
  'inv',
  'skills',
  'bag',
  'enc',
  'dun',
] as const;

export type AdventurerFields = Pick<WorldState, (typeof ADVENTURER_FIELDS)[number]>;

export interface Adventurer extends AdventurerFields {
  id: number;
  name: string;
  role: string;
  code: string;
  busyUntil: number;
  energyMode?: 'off' | 'auto' | 'reserve';
  energyReserve?: number;
  team?: { x: number; y: number; invulnerableUntil: number; lastTarget: number };
}

export interface GuildState {
  name: string;
  primaryName: string;
  primaryRole: string;
  primaryBusyUntil: number;
  cursor?: number;
  members: Adventurer[];
  services?: GuildServicesState;
}
