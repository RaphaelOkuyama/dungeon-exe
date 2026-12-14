import type { EnemyId, Stock } from './creatures';

export type Direction = 'North' | 'East' | 'South' | 'West';

export type GameEvent = EventData & { adventurerId?: number; contextId?: string };

type EventData =
  | { type: 'BASE_CHANGED'; tick: number; kind: string; id?: number }
  | { type: 'CHALLENGE'; tick: number; kind: string; result: string; score: number; rewards: string }
  | { type: 'GUILD_JOINED_ENCOUNTER'; tick: number }
  | { type: 'GUILD_ACTIVITY'; tick: number; category: 'mensagens' | 'sincronização'; text: string }
  | { type: 'ENTITY_ATTACKED'; tick: number; x: number; y: number; damage: number }
  | { type: 'ATTACK_FAILED'; tick: number; x: number; y: number }
  | { type: 'ENEMY_DEFEATED'; tick: number; x: number; y: number; intro: boolean }
  | { type: 'ENEMY_RESPAWNED'; tick: number; x: number; y: number }
  | {
      type: 'LOOT_DROPPED';
      tick: number;
      x: number;
      y: number;
      coins: number;
      jelly: number;
      extra?: Partial<Stock>;
    }
  | {
      type: 'RESOURCE_COLLECTED';
      tick: number;
      x: number;
      y: number;
      coins: number;
      jelly: number;
      extra?: Partial<Stock>;
    }
  | { type: 'CIRCLE_PREPARED'; tick: number; x: number; y: number }
  | { type: 'SUMMON_STARTED'; tick: number; x: number; y: number; enemy: EnemyId }
  | { type: 'MATERIALIZED'; tick: number; x: number; y: number; enemy: EnemyId; ok: boolean }
  | { type: 'TILE_CLEARED'; tick: number; x: number; y: number; toSlime: boolean }
  | { type: 'MONSTER_DEFEATED'; tick: number; x: number; y: number; enemy: EnemyId; bonus?: string }
  | { type: 'SWAPPED'; tick: number; a: { x: number; y: number }; b: { x: number; y: number } }
  | { type: 'FUSION_FORMED'; tick: number; id: number; size: number; ax: number; ay: number }
  | { type: 'FUSION_DEFEATED'; tick: number; id: number; size: number; ax: number; ay: number; cores: number }
  | { type: 'CHAIN_REACTION'; tick: number; size: number; guardians: number; runes: number }
  | { type: 'COLLECT_FAILED'; tick: number }
  | {
      type: 'MOVED';
      tick: number;
      from: { x: number; y: number };
      to: { x: number; y: number };
      direction: Direction;
      wrapped: boolean;
    }
  | { type: 'ARENA_EXPANDED'; tick: number; w: number; h: number }
  | { type: 'EXPERIENCE_GAINED'; tick: number; amount: number }
  | { type: 'LEVEL_UP'; tick: number; level: number }
  | { type: 'TECHNOLOGY_UNLOCKED'; tick: number; techId: string }
  | { type: 'CATALYST_USED'; tick: number; x: number; y: number; corrupted: boolean }
  | { type: 'CATALYST_CRAFTED'; tick: number; crafts: number; produced: number }
  | { type: 'WATER_APPLIED'; tick: number; x: number; y: number; bless: number }
  | { type: 'UPGRADE_BOUGHT'; tick: number; id: string; level: number }
  | { type: 'TRAINING_STARTED'; tick: number; enemy: EnemyId }
  | { type: 'TRAINING_ENDED'; tick: number }
  | { type: 'SKILL_CAST'; tick: number; skill: string }
  | { type: 'EFFECT_APPLIED'; tick: number; effect: string; until: number }
  | { type: 'ITEM_CRAFTED'; tick: number; item: string; count: number }
  | { type: 'ITEM_USED'; tick: number; item: string }
  | { type: 'GEAR_UPGRADED'; tick: number; uid: number; level: number }
  | { type: 'GEAR_RECYCLED'; tick: number; uid: number }
  | { type: 'TRAINING_SPAWN'; tick: number; enemy: EnemyId; hp: number }
  | {
      type: 'ENEMY_HIT';
      tick: number;
      enemy: EnemyId;
      damage: number;
      damageType: string;
      crit: boolean;
      hp: number;
    }
  | { type: 'TRAINING_KILL'; tick: number; enemy: EnemyId; xp: number }
  | { type: 'HERO_HIT'; tick: number; enemy: string; damage: number; damageType: string; hp: number }
  | { type: 'HERO_DEFEATED'; tick: number; enemy: string }
  | {
      type: 'DUN';
      tick: number;
      kind: string;
      id: string;
      x?: number;
      y?: number;
      fx?: number;
      fy?: number;
      detail?: string;
    }
  | { type: 'ENC_STARTED'; tick: number; id: string }
  | { type: 'ENC_ENDED'; tick: number; id: string; result: 'VICTORY' | 'DEFEAT' | 'LEFT'; ticks: number }
  | { type: 'FOE_SPAWN'; tick: number; foe: number; kind: string; x: number; y: number; hp: number }
  | {
      type: 'FOE_MOVED';
      tick: number;
      foe: number;
      from: { x: number; y: number };
      to: { x: number; y: number };
    }
  | { type: 'FOE_STATE'; tick: number; foe: number; state: string }
  | {
      type: 'FOE_HIT';
      tick: number;
      foe: number;
      damage: number;
      damageType: string;
      crit: boolean;
      hp: number;
      maxHp: number;
    }
  | { type: 'FOE_DEFEATED'; tick: number; foe: number; kind: string; x: number; y: number }
  | { type: 'FOE_HEAL'; tick: number; foe: number; amount: number; hp: number }
  | { type: 'FOE_FORM'; tick: number; foe: number; form: string }
  | { type: 'FOE_ADAPT'; tick: number; foe: number; adapt: string; on: boolean }
  | { type: 'FOE_SPLIT'; tick: number; foe: number; children: number[] }
  | { type: 'FOE_ESCAPED'; tick: number; foe: number }
  | { type: 'STOLEN'; tick: number; foe: number; amount: number }
  | {
      type: 'TELEGRAPH';
      tick: number;
      id: number;
      foe: number;
      cells: [number, number][];
      impact: number;
      damage: number;
      damageType: string;
      name: string;
    }
  | {
      type: 'TELEGRAPH_RESOLVED';
      tick: number;
      id: number;
      foe: number;
      hit: boolean;
      avoided: boolean;
      damage: number;
    }
  | {
      type: 'HERO_MOVED';
      tick: number;
      from: { x: number; y: number };
      to: { x: number; y: number };
      kind: 'move' | 'dodge' | 'charge';
    }
  | { type: 'HERO_STRIKE'; tick: number; foe: number; skill: string }
  | { type: 'PHASE_CHANGED'; tick: number; phase: number; boss: string }
  | { type: 'HERO_RECOVERED'; tick: number; hp: number }
  | { type: 'HERO_RESTED'; tick: number; hp: number; mana: number }
  | { type: 'OBJECTIVE_COMPLETED'; tick: number; id: string; reward: number }
  | { type: 'SCRIPT_ERROR'; tick: number; message: string; line?: number; column?: number };
