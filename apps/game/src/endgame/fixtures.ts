import { CAMPAIGN_BOSSES, TECHS, World, closureOf, generateValid, type WorldState } from '@dungeon/engine';
import { KIT } from '../balance/enc06';

/** Fixture de teste: campanha com os três chefes e uma expedição marcados e o Portal concluído. */
export function portalWorld(seed: number, techs: string[] = closureOf('endgame_combat'), base?: WorldState) {
  const world = base ? new World(structuredClone({ ...base, seed })) : World.create(seed);
  world.state.introDone = true;
  world.state.techs = [...new Set([...world.state.techs, ...techs, ...closureOf('abyss_portal')])];
  const crypt = generateValid('crypt', 'crypt', seed).site!;
  crypt.completed = 1;
  world.state.dun.sites['crypt'] = crypt;
  for (const id of CAMPAIGN_BOSSES)
    world.state.encMeta.done[id] = {
      state: 'VICTORY',
      wins: 1,
      defeats: 0,
      claimed: true,
      best: null,
      last: null,
    };
  if (!world.endgame.conclude()) throw new Error('Portal não concluído na fixture.');
  return world;
}

/** Conhecimento da jornada legítima final da 07 (`session.journey-final.test.ts`, seed 7) mais o endgame. */
export const JOURNEY_TECHS = [
  'attack',
  'collect',
  'while',
  'enemy_sense',
  'if',
  'movement',
  'else_elif',
  'arena2',
  'variables',
  'compare',
  'for_range',
  'math',
  'resource_sense',
  'pos_sense',
  'bool_ops',
  'flow',
  'functions',
  'params',
  'time_sense',
  'tile_clear',
  'returns',
  'summon_basic',
  'skeleton',
  'vitals',
  'mana_sense',
  'circle',
  'tile_sense',
  'crystal',
  'equipment',
  'creature_state',
  'crafting',
  'lists',
  'numeric_tools',
  'golem',
  'stat_sense',
  'measure',
  'swap',
  'tuples',
  'catalysts',
  'training_field',
  'skill_basics',
  'rest',
  'skill_support',
  'enemy_analysis',
  'skill_magic',
  'effect_sense',
  'alchemy',
  'item_sense',
  'dicts',
  'gear_upgrade',
  'antidote',
  'encounters',
  'target_sense',
  'position_sense',
  'dodge',
  'charge',
  'behavior_sense',
  'threat_sense',
  'weakness_sense',
  'list_tools',
  'dungeon_entry',
  'sets',
  'vision',
  'object_sense',
  'mechanisms',
  'trap_sense',
  'vision_range',
  'rune',
  'boss_sense',
  'maze_craft',
  'print_tech',
  'endgame_combat',
];

/**
 * Conhecimentos da medição v2 do Abismo: os da jornada mais `trap_disarm` (desarmar com interact) e `swift2`, compras
 * comuns da árvore (140 e 550 moedas) que o explorador da 07 pressupõe. A v1 (só JOURNEY_TECHS) fica como baseline.
 */
export const ABYSS_TECHS = [...JOURNEY_TECHS, 'trap_disarm', 'swift2'];

/** Cenário semeado da 06 (nível e kit do `enc06.ts`) sobre uma campanha com o Portal concluído. */
export function combatWorld(seed: number, level: number) {
  const world = portalWorld(
    seed,
    TECHS.map((t) => t.id),
  );
  world.state.level = level;
  for (const spec of KIT) {
    const [def, lv] = spec.split(':');
    const uid = world.grantItem(def!);
    world.item(uid)!.level = Number(lv);
    world.equip(uid);
  }
  world.state.bag = { greater_health: 4, greater_mana: 4, antidote: 2 };
  world.state.hero.hp = world.stat('maxHealth');
  world.state.hero.mana = world.stat('maxMana');
  return world;
}
