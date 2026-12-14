import { javaSource } from '@dungeon/scripting';
import { javaMagic } from '../balance/javaBosses';
import { mazeJava } from '../balance/javaStrategies';
import { GENESIS_BOOTSTRAP_JAVA, type GenesisManifest } from './genesis';
import { fightStudy, foundations, plan, workerRoles } from './genesisJavaScript';
import { genesisAbsolute, genesisMaster, genesisSpecialist } from './genesisRefs';

/** Antes de conhecer bibliotecas, o programa só importa a API do jogo. */
const early = (body: string) => javaSource(body, '', 'import static dungeon.Game.*;');
const list = (ids: readonly string[]) => `{${ids.map((id) => JSON.stringify(id)).join(', ')}}`;

const farm = 'while (true) { attack(); collect(); }';
const harvest = 'static void harvest(int count) { for (int n = 0; n < count; n++) { attack(); collect(); } }';
const fieldStart = `int id = get_self_id() - 1;
int width = get_width();
int targetX = id % width, targetY = id / width % get_height();
while (get_pos_x() != targetX) move(East);
while (get_pos_y() != targetY) move(North);`;
const collective = (role: string, max: number, nextRole = role) => `static void recruit() {
  int[] agents = get_adventurers();
  if (agents.length < ${max} && recruit_adventurer("Agente")) run_registered(agents.length + 1, ${nextRole});
  for (int id : agents) if (id > 1) {
    String state = get_script_state(id);
    if (!"RUNNING".equals(state) && !"PAUSED".equals(state)) run_registered(id, ${role});
  }
}`;
const summon = (
  circle: boolean,
  catalyst: boolean,
) => `static void raise(Enemy kind, int count, boolean corrupt) {
  for (int n = 0; n < count; n++) {
    if (!can_summon(kind)) clear_tile();
    ${circle ? 'if (kind != Enemy.Skeleton) prepare_circle();' : ''}
    if (!summon(kind)) continue;
    ${catalyst ? 'if (corrupt) use_catalyst();' : ''}
    wait(220);
    for (int strike = 0; strike < 4; strike++) attack();
    collect();
  }
  if (can_summon(kind)) clear_tile();
}`;
const construct = `static int facility(Building type) {
  for (int id : get_facilities()) if (get_facility_type(id) == type) return id;
  return -1;
}
static void construct(Building type) {
  if (facility(type) >= 0) return;
  for (int y = 1; y < 12; y++) for (int x = 1; x < 12; x++) {
    if (can_build(type, x, y)) { build(type, x, y); return; }
  }
  expand_base();
}`;
const produce = `static void produce(int site, IndustrialRecipe recipe) {
  Integer job = enqueue_production(site, recipe, 1);
  if (job == null) return;
  while (!collect_production(job)) wait(35);
}`;
const coordinator = (knowledge: readonly string[], workload: string, extra = '', ready = 'true') =>
  javaSource(
    `while (!ready()) {
  for (String id : STUDIES) if (can_learn_tech(id)) learn_tech(id);
  ${workload}
}`,
    `static final String[] STUDIES = ${list(knowledge)};
${harvest}
${extra}
static boolean ready() {
  for (String id : STUDIES) if (!has_tech(id)) return false;
  return ${ready};
}`,
  );
const stock = (name: string) => `get_resource(Resource.${name})`;
const hunt = (kind: string, cap: number, quantity: number, name: string) =>
  `if (${stock(name)} < ${cap}) raise(Enemy.${kind}, ${quantity}, false);`;
const gather = (reserves: string[]) => reserves.join(' else ') + ' else harvest(12);';

export const keepStockJava = (kind: string, material: string, cap: number, circle: boolean) =>
  javaSource(`${fieldStart}
clear_tile();
${circle ? 'prepare_circle();' : ''}
while (true) {
  switch (get_enemy_state()) {
    case Ready: attack(); break;
    case Defeated: collect(); wait(35); break;
    case Failed: clear_tile(); ${circle ? 'if (get_tile_type() == Tile.Stone) prepare_circle();' : ''} break;
    case Empty:
      if (${stock(material)} < ${cap} && can_summon(Enemy.${kind})) { summon(Enemy.${kind}); wait(150); }
      else wait(120);
      break;
    default: wait(65);
  }
}`);
const operatorJava = (building: string, recipe: string, condition: string, interval: number, before = '') =>
  javaSource(
    `while (true) {
  ${before}
  if (${condition}) for (int id : get_facilities()) {
    if (get_facility_type(id) == Building.${building}) { produce(id, IndustrialRecipe.${recipe}); break; }
  }
  wait(${interval});
}`,
    produce,
  );
const supplies = `if (get_item_count(Item.MinorHealthPotion) >= 6) {
  enter_training(Enemy.Slime);
  while (get_item_count(Item.MinorHealthPotion) > 1) {
    if (get_health() * 10 < get_max_health() * 7 && can_use_item(Item.MinorHealthPotion)) use_item(Item.MinorHealthPotion);
    else wait(50);
  }
  leave_training();
}`;

const programs: Readonly<Record<string, string>> = {
  ataque: early('attack();'),
  coleta: early('attack();\ncollect();\n'.repeat(10)),
  repeticao: early(farm),
  fundacao: early(`while (true) {
    attack(); collect();
    ${foundations.map((id) => `if (can_learn_tech("${id}")) learn_tech("${id}");`).join('\n')}
    ${foundations.map((id) => `if (has_tech("${id}")) {`).join('\n')}
    if (can_learn_tech("lists")) learn_tech("lists");
    ${'}'.repeat(foundations.length)}
  }`),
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
    'recruit();\n' +
      gather([
        `if (${stock('Gelatin')} < 100) harvest(12);`,
        hunt('Skeleton', 40, 8, 'Bones'),
        hunt('CrystalElemental', 45, 8, 'Crystals'),
        hunt('Golem', 12, 6, 'Cores'),
        hunt('EnergyElemental', 20, 6, 'Energy'),
        `if (${stock('Catalyst')} < 3) craft_catalyst(3);`,
        `if (${stock('Essence')} < 3) raise(Enemy.CrystalElemental, 5, true);`,
      ]),
    `${summon(true, true)}\n${collective('"campo"', 8)}`,
    `get_adventurers().length >= 8 && ${stock('Essence')} > 0 && ${stock('Energy')} > 0`,
  ),
  base: javaSource(
    `place(Building.Headquarters, 1, 1);
expand_base();
int refinery = place(Building.Refinery, 3, 1);
place(Building.Alchemist, 3, 3);
produce(refinery, IndustrialRecipe.ConcentratedGel);
produce(refinery, IndustrialRecipe.ConcentratedGel);`,
    `${harvest}
static int place(Building type, int x, int y) {
  while (!can_build(type, x, y)) harvest(6);
  int id = build(type, x, y);
  while (get_facility_level(id) < 1) wait(50);
  return id;
}
${produce}`,
  ),
  preparo: coordinator(
    fightStudy,
    'recruit();\n' +
      gather([
        `if (${stock('Gelatin')} < 170) harvest(12);`,
        hunt('Skeleton', 65, 8, 'Bones'),
        hunt('CrystalElemental', 55, 8, 'Crystals'),
        hunt('Golem', 17, 6, 'Cores'),
        `if (has_tech("rune") && ${stock('Runes')} < 6) raise(Enemy.RuneGuardian, 6, false);`,
      ]),
    `${summon(true, true)}\n${collective('"campo"', 8)}`,
    `${stock('Runes')} >= 5 && ${stock('Bones')} >= 65 && ${stock('Crystals')} >= 49 && ${stock('Gelatin')} >= 170`,
  ),
  equipar: javaSource(`craft(Recipe.ArcaneStaff); equip(get_items(Slot.Weapon)[1]);
craft(Recipe.CrystalArmor); equip(get_items(Slot.Armor)[0]);
craft(Recipe.RunicShield); equip(get_items(Slot.Offhand)[0]);
craft(Recipe.GreaterHealthPotion, 3); craft(Recipe.GreaterManaPotion, 2); craft(Recipe.Antidote, 2);`),
  campo: javaSource(`${fieldStart}\n${farm}`),
  rei: javaMagic('SlimeKing'),
  labirinto: mazeJava(),
  autonomia: coordinator(
    plan('arena8', 'guild_grand', 'base_energy', 'base_expeditions', 'energy_control'),
    `if (has_tech("base_energy")) construct(Building.ArcaneTower);
     if (has_tech("base_expeditions")) construct(Building.ExpeditionHall);
     if (has_tech("guild_grand")) recruit();
     ${gather([
       `if (${stock('Gelatin')} < 200) harvest(12);`,
       hunt('Skeleton', 40, 6, 'Bones'),
       hunt('CrystalElemental', 45, 6, 'Crystals'),
       hunt('Golem', 25, 6, 'Cores'),
     ])}`,
    `static final String[] ROLES = ${list(workerRoles)};
${summon(true, true)}
${construct}
${collective('ROLES[id]', 32, 'ROLES[agents.length + 1]')}`,
    'false',
  ),
  ossos: keepStockJava('Skeleton', 'Bones', 60, false),
  cristais: keepStockJava('CrystalElemental', 'Crystals', 60, true),
  nucleos: keepStockJava('Golem', 'Cores', 30, true),
  carga: operatorJava('ArcaneTower', 'ArcaneCharge', `${stock('Energy')} < 40`, 180),
  gel: operatorJava('Refinery', 'ConcentratedGel', 'get_material_stock(Material.gel) < 6', 170),
  racoes: operatorJava(
    'ExpeditionHall',
    'TravelRations',
    `${stock('Energy')} >= 12 && get_material_stock(Material.gel) >= 1`,
    750,
    supplies,
  ),
};

export function genesisJava(seed: number, mode: GenesisManifest['mode']): GenesisManifest {
  if (mode === 'apprentice') return { ...GENESIS_BOOTSTRAP_JAVA, seed };
  const stages =
    mode === 'specialist'
      ? genesisSpecialist(seed)
      : mode === 'master'
        ? genesisMaster(seed)
        : genesisAbsolute(seed, mode);
  return {
    ...stages,
    name: stages.name + ' · Paladino',
    language: 'java',
    scripts: stages.scripts.map(({ id, requires }) => {
      const source = programs[id];
      if (!source) throw new Error(`Fonte Java ausente no manifesto: ${id}`);
      return { id, requires, source, language: 'java', version: 1 };
    }),
  };
}
