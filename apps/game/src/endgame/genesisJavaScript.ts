import { TECHS, closureOf } from '@dungeon/engine';
import { fightJavaScript, mazeJavaScript } from '../balance/javascriptStrategies';
import { GENESIS_BOOTSTRAP_JS, type GenesisManifest } from './genesis';
import { genesisAbsolute, genesisMaster, genesisSpecialist } from './genesisRefs';

export const plan = (...goals: string[]) => {
  const needed = new Set(goals.flatMap((goal) => closureOf(goal)));
  return TECHS.filter((tech) => needed.has(tech.id)).map((tech) => tech.id);
};
const farm = 'while (true) { attack(); collect(); }';
const harvest = `function harvest(count) { for (let n=0;n<count;n++) { attack(); collect(); } }`;
const fieldStart = `const id = get_self_id()-1;
const width = get_width();
const targetX = id % width, targetY = Math.floor(id/width) % get_height();
while (get_pos_x() !== targetX) move(East);
while (get_pos_y() !== targetY) move(North);`;
const collective = (role: string, max: number, nextRole = role) => `const agents=get_adventurers();
if (agents.length<${max} && recruit_adventurer("Agente")) run_registered(agents.length+1,${nextRole});
for (const id of agents) if (id>1) {
  const state=get_script_state(id);
  if (state!=="RUNNING" && state!=="PAUSED") run_registered(id,${role});
}`;
const summon = (circle: boolean, catalyst: boolean) => `function raiseCreature(kind, count, corrupt) {
  for (let n=0;n<count;n++) {
    if (!can_summon(kind)) clear_tile();
    ${circle ? 'if (kind !== Enemy.Skeleton) prepare_circle();' : ''}
    if (!summon(kind)) continue;
    ${catalyst ? 'if (corrupt) use_catalyst();' : ''}
    wait(220);
    for (let strike=0;strike<4;strike++) attack();
    collect();
  }
  if (can_summon(kind)) clear_tile();
}`;
const build = `function facility(type) {
  for (const id of get_facilities()) if (get_facility_type(id) === type) return id;
  return null;
}
function construct(type) {
  if (facility(type)!==null) return;
  for (let y=1;y<12;y++) for (let x=1;x<12;x++) {
    if (can_build(type,x,y)) { build(type,x,y); return; }
  }
  expand_base();
}`;
const job = `function produce(site, recipe) {
  const id=enqueue_production(site,recipe,1);
  if (id===null) return;
  while (!collect_production(id)) wait(35);
}`;
const coordinator = (knowledge: string[], workload: string, extra = '', ready = 'true') => `
${harvest}
${extra}
const studies=${JSON.stringify(knowledge)};
function ready() {
  for (const id of studies) if (!has_tech(id)) return false;
  return ${ready};
}
while (!ready()) {
  for (const id of studies) if (can_learn_tech(id)) learn_tech(id);
  ${workload}
}`;
const stock = (name: string) => `get_resource(Resource.${name})`;
const hunt = (kind: string, cap: number, quantity: number, name = kind) =>
  `if (${stock(name)} < ${cap}) raiseCreature(Enemy.${kind},${quantity},false);`;
const gather = (reserves: string[]) => reserves.join(' else ') + ' else harvest(12);';
export const fightStudy = plan(
  'arena2',
  'maze_craft',
  'vision_range',
  'trap_sense',
  'trap_disarm',
  'boss_sense',
  'position_sense',
  'weakness_sense',
  'behavior_sense',
  'charge',
  'skill_magic',
  'skill_support',
  'antidote',
  'item_sense',
  'gear_upgrade',
  'for_range',
  'else_elif',
  'bool_ops',
  'time_sense',
  'flow',
  'rune',
  'dicts',
  'sets',
);
export const foundations = [
  'movement',
  'variables',
  'compare',
  'for_range',
  'else_elif',
  'bool_ops',
  'resource_sense',
  'math',
  'pos_sense',
  'functions',
  'params',
  'returns',
  'flow',
];
export const workerRoles = [
  '',
  '',
  ...Array<string>(4).fill('ossos'),
  ...Array<string>(4).fill('cristais'),
  ...Array<string>(4).fill('nucleos'),
  'carga',
  'gel',
  'racoes',
  ...Array<string>(16).fill('campo'),
];

export const keepStockJavaScript = (
  kind: string,
  material: string,
  cap: number,
  circle: boolean,
  enter = fieldStart,
) => `${enter}
clear_tile();
${circle ? 'prepare_circle();' : ''}
while (true) {
  const state = get_enemy_state();
  switch (state) {
    case EnemyState.Ready: attack(); break;
    case EnemyState.Defeated: collect(); wait(35); break;
    case EnemyState.Failed: clear_tile(); ${circle ? 'if (get_tile_type() === Tile.Stone) prepare_circle();' : ''} break;
    case EnemyState.Empty:
      if (${stock(material)} < ${cap} && can_summon(Enemy.${kind})) { summon(Enemy.${kind}); wait(150); }
      else wait(120);
      break;
    default: wait(65);
  }
}`;
export const operatorJavaScript = (
  building: string,
  recipe: string,
  condition: string,
  interval: number,
  before = '',
) => `${job}
while (true) {
  ${before}
  if (${condition}) for (const id of get_facilities()) {
    if (get_facility_type(id) === Building.${building}) { produce(id,IndustrialRecipe.${recipe}); break; }
  }
  wait(${interval});
}`;
const supplies = `if (get_item_count(Item.MinorHealthPotion) >= 6) {
  enter_training(Enemy.Slime);
  while (get_item_count(Item.MinorHealthPotion)>1) {
    if (get_health()/get_max_health()<0.7 && can_use_item(Item.MinorHealthPotion)) use_item(Item.MinorHealthPotion);
    else wait(50);
  }
  leave_training();
}`;

const programs: Readonly<Record<string, string>> = {
  ataque: 'attack();',
  coleta: 'attack();\ncollect();\n'.repeat(10),
  repeticao: farm,
  fundacao: `while (true) {
    attack(); collect();
    ${foundations.map((id) => `if (can_learn_tech(${JSON.stringify(id)})) learn_tech(${JSON.stringify(id)});`).join('\n')}
    ${foundations.map((tech) => `if (has_tech(${JSON.stringify(tech)})) {`).join('\n')}
    if (can_learn_tech("lists")) learn_tech("lists");
    ${'}'.repeat(foundations.length)}
  }`,
  invocacao: coordinator(
    ['time_sense', 'arena2', 'tile_clear', 'summon_basic', 'skeleton', 'print_tech'],
    'harvest(12);',
  ),
  materiais: coordinator(
    ['circle', 'crystal', 'guild_company', 'tuples', 'arena3'],
    gather([`if (${stock('Gelatin')} < 60) harvest(12);`, hunt('Skeleton', 35, 8, 'Bones')]),
    summon(false, false),
  ),
  economia: coordinator(
    ['creature_state', 'golem', 'measure', 'energy', 'catalysts', 'orchestration', 'guild_group'],
    gather([
      `if (${stock('Gelatin')} < 80) harvest(12);`,
      hunt('Skeleton', 40, 8, 'Bones'),
      hunt('CrystalElemental', 45, 8, 'Crystals'),
    ]),
    summon(true, false),
  ),
  guilda: coordinator(
    ['guild_squad', 'vitals', 'equipment', 'crafting', 'base_construction', 'base_industry', 'base_refining'],
    `function recruit() { ${collective('"campo"', 8)} } recruit();
    ${gather([`if (${stock('Gelatin')} < 100) harvest(12);`, hunt('Skeleton', 40, 8, 'Bones'), hunt('CrystalElemental', 45, 8, 'Crystals'), hunt('Golem', 12, 6, 'Cores'), hunt('EnergyElemental', 20, 6, 'Energy'), `if (${stock('Catalyst')} < 3) craft_catalyst(3);`, `if (${stock('Essence')} < 3) raiseCreature(Enemy.CrystalElemental,5,true);`])}`,
    summon(true, true),
    `get_adventurers().length>=8 && ${stock('Essence')}>0 && ${stock('Energy')}>0`,
  ),
  base: `${harvest}
    function buildAt(type,x,y) {
      while (!can_build(type,x,y)) harvest(6);
      const id=build(type,x,y); while (get_facility_level(id)<1) wait(50);
      return id;
    }
    buildAt(Building.Headquarters,1,1); expand_base();
    const refinery=buildAt(Building.Refinery,3,1); buildAt(Building.Alchemist,3,3);
    ${job}
    produce(refinery,IndustrialRecipe.ConcentratedGel); produce(refinery,IndustrialRecipe.ConcentratedGel);`,
  preparo: coordinator(
    fightStudy,
    `function recruit() { ${collective('"campo"', 8)} } recruit();
    ${gather([`if (${stock('Gelatin')} < 170) harvest(12);`, hunt('Skeleton', 65, 8, 'Bones'), hunt('CrystalElemental', 55, 8, 'Crystals'), hunt('Golem', 17, 6, 'Cores'), `if (has_tech("rune") && ${stock('Runes')}<6) raiseCreature(Enemy.RuneGuardian,6,false);`])}`,
    summon(true, true),
    `${stock('Runes')}>=5 && ${stock('Bones')}>=65 && ${stock('Crystals')}>=49 && ${stock('Gelatin')}>=170`,
  ),
  equipar: `craft(Recipe.ArcaneStaff); equip(get_items(Slot.Weapon)[1]);
    craft(Recipe.CrystalArmor); equip(get_items(Slot.Armor)[0]);
    craft(Recipe.RunicShield); equip(get_items(Slot.Offhand)[0]);
    craft(Recipe.GreaterHealthPotion,3); craft(Recipe.GreaterManaPotion,2); craft(Recipe.Antidote,2);`,
  campo: fieldStart + '\n' + farm,
  rei: fightJavaScript('SlimeKing'),
  labirinto: mazeJavaScript(),
  autonomia: coordinator(
    plan('arena8', 'guild_grand', 'base_energy', 'base_expeditions', 'energy_control'),
    `if (has_tech("base_energy")) construct(Building.ArcaneTower);
     if (has_tech("base_expeditions")) construct(Building.ExpeditionHall);
     recruit();
     ${gather([`if (${stock('Gelatin')} < 200) harvest(12);`, hunt('Skeleton', 40, 6, 'Bones'), hunt('CrystalElemental', 45, 6, 'Crystals'), hunt('Golem', 25, 6, 'Cores')])}`,
    summon(true, true) +
      '\n' +
      build +
      `\nconst roles=${JSON.stringify(workerRoles)};
      function recruit() { if (!has_tech("guild_grand")) return; ${collective('roles[id]', 32, 'roles[agents.length+1]')} }`,
    'false',
  ),
  ossos: keepStockJavaScript('Skeleton', 'Bones', 60, false),
  cristais: keepStockJavaScript('CrystalElemental', 'Crystals', 60, true),
  nucleos: keepStockJavaScript('Golem', 'Cores', 30, true),
  carga: operatorJavaScript('ArcaneTower', 'ArcaneCharge', `${stock('Energy')} < 40`, 180),
  gel: operatorJavaScript('Refinery', 'ConcentratedGel', 'get_material_stock(Material.gel) < 6', 170),
  racoes: operatorJavaScript(
    'ExpeditionHall',
    'TravelRations',
    `${stock('Energy')} >= 12 && get_material_stock(Material.gel) >= 1`,
    750,
    supplies,
  ),
};

export function genesisJavaScript(seed: number, mode: GenesisManifest['mode']): GenesisManifest {
  if (mode === 'apprentice') return { ...GENESIS_BOOTSTRAP_JS, seed };
  const stages =
    mode === 'specialist'
      ? genesisSpecialist(seed)
      : mode === 'master'
        ? genesisMaster(seed)
        : genesisAbsolute(seed, mode);
  return {
    ...stages,
    name: stages.name + ' · Assassino',
    language: 'javascript',
    scripts: stages.scripts.map(({ id, requires }) => {
      const source = programs[id];
      if (!source) throw new Error(`Fonte JavaScript ausente no manifesto: ${id}`);
      return { id, requires, source, language: 'javascript', version: 1 };
    }),
  };
}
