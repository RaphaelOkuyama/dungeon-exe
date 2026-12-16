import { cSource } from '@dungeon/scripting';
import { exploreC, fightC } from '../balance/cStrategies';
import { GENESIS_BOOTSTRAPS, type GenesisManifest } from './genesis';
import { fightStudy, foundations, plan, workerRoles } from './genesisJavaScript';
import { genesisAbsolute, genesisMaster, genesisSpecialist } from './genesisRefs';

/** Mesmos estágios e regras do Gênesis Go, escritos em C. */
const upper = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
const stock = (name: string) => `get_resource(RESOURCE_${upper(name)})`;
const list = (items: readonly string[]) => `{${items.map((item) => JSON.stringify(item)).join(', ')}}`;
const indent = (code: string) => code.replace(/^(?=.)/gm, '    ');
const farm = 'while (true) {\n    attack();\n    collect();\n}';
const harvest = `static void harvest(int n) {
    for (int i = 0; i < n; i++) {
        attack();
        collect();
    }
}`;
const position = `int slot = get_self_id() - 1, width = get_width();
while (get_pos_x() != slot % width) move(EAST);
while (get_pos_y() != slot / width % get_height()) move(NORTH);`;
const same = `static bool same(const char *a, const char *b) { return a != NULL && strcmp(a, b) == 0; }`;
const recruit = (role: string, cap: number, next = role) => `${same}

static void recruit(void) {
    IntArray agents = get_adventurers();
    if (agents.len < ${cap} && recruit_adventurer("Agente")) run_registered(agents.len + 1, ${next});
    for (int i = 0; i < agents.len; i++) {
        int id = agents.items[i];
        const char *state = get_script_state(id);
        if (id > 1 && !same(state, "RUNNING") && !same(state, "PAUSED")) run_registered(id, ${role});
    }
}`;
const summon = (
  circle: boolean,
  catalyst: boolean,
) => `static void raise(Enemy kind, int count, bool corrupt) {
    for (int i = 0; i < count; i++) {
        if (!can_summon(kind)) clear_tile();${circle ? '\n        if (kind != ENEMY_SKELETON) prepare_circle();' : ''}
        if (!summon(kind)) continue;${catalyst ? '\n        if (corrupt) use_catalyst();' : ''}
        wait(220);
        for (int j = 0; j < 4; j++) attack();
        collect();
    }
    if (can_summon(kind)) clear_tile();
}`;
const facilities = `static int facility(Building kind) {
    IntArray all = get_facilities();
    for (int i = 0; i < all.len; i++) {
        Building type = 0;
        get_facility_type(all.items[i], &type);
        if (type == kind) return all.items[i];
    }
    return -1;
}

static void construct(Building kind) {
    if (facility(kind) >= 0) return;
    for (int y = 1; y < 12; y++)
        for (int x = 1; x < 12; x++)
            if (can_build(kind, x, y)) {
                int id;
                build(kind, x, y, &id);
                return;
            }
    expand_base();
}`;
const production = `static void produce(int id, IndustrialRecipe recipe) {
    int job;
    if (!enqueue_production(id, recipe, 1, &job)) return;
    while (!collect_production(job)) wait(35);
}`;
const study = (knowledge: readonly string[], work: string, members = '', ready = 'true') =>
  cSource(
    `    while (!ready()) {
        for (int i = 0; i < ${knowledge.length}; i++)
            if (can_learn_tech(knowledge[i])) learn_tech(knowledge[i]);
${indent(indent(work))}
    }`,
    `static const char *knowledge[] = ${list(knowledge)};

${harvest}
${members}

static bool ready(void) {
    for (int i = 0; i < ${knowledge.length}; i++)
        if (!has_tech(knowledge[i])) return false;
    return ${ready};
}`,
  );
const hunt = (enemy: string, cap: number, batches: number, resource: string) =>
  `if (${stock(resource)} < ${cap}) {\n    raise(ENEMY_${upper(enemy)}, ${batches}, false);\n}`;
const gather = (...rules: string[]) => rules.join(' else ') + ' else {\n    harvest(12);\n}';
const sustain = (kind: string, resource: string, cap: number, circle: boolean) =>
  cSource(
    indent(`${position}
clear_tile();${circle ? '\nprepare_circle();' : ''}
while (true) {
    switch (get_enemy_state()) {
    case ENEMY_STATE_READY:
        attack();
        break;
    case ENEMY_STATE_DEFEATED:
        collect();
        wait(35);
        break;
    case ENEMY_STATE_FAILED:
        clear_tile();${circle ? '\n        if (get_tile_type() == TILE_STONE) prepare_circle();' : ''}
        break;
    case ENEMY_STATE_EMPTY:
        if (${stock(resource)} < ${cap} && can_summon(ENEMY_${upper(kind)})) {
            summon(ENEMY_${upper(kind)});
            wait(150);
        } else {
            wait(120);
        }
        break;
    default:
        wait(65);
        break;
    }
}`),
  );
const operator = (building: string, recipe: string, test: string, interval: number, before = '') =>
  cSource(
    indent(`while (true) {
${indent(before)}
    if (${test}) {
        IntArray all = get_facilities();
        for (int i = 0; i < all.len; i++) {
            Building type = 0;
            get_facility_type(all.items[i], &type);
            if (type == BUILDING_${upper(building)}) {
                produce(all.items[i], INDUSTRIAL_RECIPE_${upper(recipe)});
                break;
            }
        }
    }
    wait(${interval});
}`),
    production,
  );
const training = `if (get_item_count(ITEM_MINOR_HEALTH_POTION) >= 6) {
    enter_training(ENEMY_SLIME);
    while (get_item_count(ITEM_MINOR_HEALTH_POTION) > 1) {
        if (get_health() * 10 < get_max_health() * 7 && can_use_item(ITEM_MINOR_HEALTH_POTION))
            use_item(ITEM_MINOR_HEALTH_POTION);
        else
            wait(50);
    }
    leave_training();
}`;
const learnAll = (ids: readonly string[]) =>
  ids.map((id) => `if (can_learn_tech("${id}")) learn_tech("${id}");`).join('\n');

// Sem a tecnologia de lógica booleana, cada pré-requisito vira um if aninhado.
const nested = (ids: readonly string[]): string =>
  ids.length
    ? `if (has_tech("${ids[0]}")) {\n${indent(nested(ids.slice(1)))}\n}`
    : 'if (can_learn_tech("lists")) learn_tech("lists");';

const programs: Record<string, string> = {
  ataque: cSource('    attack();'),
  coleta: cSource('    attack();\n    collect();\n'.repeat(10).trimEnd()),
  repeticao: cSource(indent(farm)),
  fundacao: cSource(
    indent(`while (true) {
    attack();
    collect();
${indent(learnAll(foundations))}
${indent(nested(foundations))}
}`),
  ),
  invocacao: study(
    ['time_sense', 'arena2', 'tile_clear', 'summon_basic', 'skeleton', 'print_tech'],
    'harvest(12);',
  ),
  materiais: study(
    ['circle', 'crystal', 'guild_company', 'tuples', 'arena3'],
    gather(`if (${stock('Gelatin')} < 60) {\n    harvest(12);\n}`, hunt('Skeleton', 35, 8, 'Bones')),
    summon(false, false),
  ),
  economia: study(
    ['creature_state', 'golem', 'measure', 'energy', 'catalysts', 'orchestration', 'guild_group'],
    gather(
      `if (${stock('Gelatin')} < 80) {\n    harvest(12);\n}`,
      hunt('Skeleton', 40, 8, 'Bones'),
      hunt('CrystalElemental', 45, 8, 'Crystals'),
    ),
    summon(true, false),
  ),
  guilda: study(
    ['guild_squad', 'vitals', 'equipment', 'crafting', 'base_construction', 'base_industry', 'base_refining'],
    `recruit();\n${gather(
      `if (${stock('Gelatin')} < 100) {\n    harvest(12);\n}`,
      hunt('Skeleton', 40, 8, 'Bones'),
      hunt('CrystalElemental', 45, 8, 'Crystals'),
      hunt('Golem', 12, 6, 'Cores'),
      hunt('EnergyElemental', 20, 6, 'Energy'),
      `if (${stock('Catalyst')} < 3) {\n    craft_catalyst(3);\n}`,
      `if (${stock('Essence')} < 3) {\n    raise(ENEMY_CRYSTAL_ELEMENTAL, 5, true);\n}`,
    )}`,
    summon(true, true) + '\n\n' + recruit('"campo"', 8),
    `get_adventurers().len >= 8 && ${stock('Essence')} > 0 && ${stock('Energy')} > 0`,
  ),
  base: cSource(
    `    place(BUILDING_HEADQUARTERS, 1, 1);
    expand_base();
    int refinery = place(BUILDING_REFINERY, 3, 1);
    place(BUILDING_ALCHEMIST, 3, 3);
    produce(refinery, INDUSTRIAL_RECIPE_CONCENTRATED_GEL);
    produce(refinery, INDUSTRIAL_RECIPE_CONCENTRATED_GEL);`,
    `${harvest}

static int place(Building kind, int x, int y) {
    while (!can_build(kind, x, y)) harvest(6);
    int id = 0, level;
    build(kind, x, y, &id);
    while (true) {
        if (get_facility_level(id, &level) && level >= 1) return id;
        wait(50);
    }
}

${production}`,
  ),
  preparo: study(
    fightStudy,
    `recruit();\n${gather(
      `if (${stock('Gelatin')} < 170) {\n    harvest(12);\n}`,
      hunt('Skeleton', 65, 8, 'Bones'),
      hunt('CrystalElemental', 55, 6, 'Crystals'),
      hunt('Golem', 17, 6, 'Cores'),
      `if (has_tech("rune") && ${stock('Runes')} < 6) {\n    raise(ENEMY_RUNE_GUARDIAN, 6, false);\n}`,
    )}`,
    summon(true, true) + '\n\n' + recruit('"campo"', 8),
    `${stock('Runes')} >= 5 && ${stock('Bones')} >= 65 && ${stock('Crystals')} >= 49 && ${stock('Gelatin')} >= 170`,
  ),
  equipar: cSource(
    indent(`craft(RECIPE_ARCANE_STAFF);
equip(get_items(SLOT_WEAPON).items[1]);
craft(RECIPE_CRYSTAL_ARMOR);
equip(get_items(SLOT_ARMOR).items[0]);
craft(RECIPE_RUNIC_SHIELD);
equip(get_items(SLOT_OFFHAND).items[0]);
craft(RECIPE_GREATER_HEALTH_POTION, 3);
craft(RECIPE_GREATER_MANA_POTION, 2);
craft(RECIPE_ANTIDOTE, 2);`),
  ),
  campo: cSource(indent(position + '\n' + farm)),
  rei: fightC('SlimeKing'),
  labirinto: exploreC('Maze'),
  autonomia: study(
    plan('arena8', 'guild_grand', 'base_energy', 'base_expeditions', 'energy_control'),
    `if (has_tech("base_energy")) construct(BUILDING_ARCANE_TOWER);
if (has_tech("base_expeditions")) construct(BUILDING_EXPEDITION_HALL);
if (has_tech("guild_grand")) recruit();
${gather(
  `if (${stock('Gelatin')} < 200) {\n    harvest(12);\n}`,
  hunt('Skeleton', 40, 6, 'Bones'),
  hunt('CrystalElemental', 45, 6, 'Crystals'),
  hunt('Golem', 25, 6, 'Cores'),
)}`,
    `static const char *roles[] = ${list(workerRoles)};

${summon(true, true)}

${facilities}

${recruit('roles[id]', 32, 'roles[agents.len + 1]')}`,
    'false',
  ),
  ossos: sustain('Skeleton', 'Bones', 60, false),
  cristais: sustain('CrystalElemental', 'Crystals', 60, true),
  nucleos: sustain('Golem', 'Cores', 30, true),
  carga: operator('ArcaneTower', 'ArcaneCharge', `${stock('Energy')} < 40`, 180),
  gel: operator('Refinery', 'ConcentratedGel', 'get_material_stock(MATERIAL_GEL) < 6', 170),
  racoes: operator(
    'ExpeditionHall',
    'TravelRations',
    `${stock('Energy')} >= 12 && get_material_stock(MATERIAL_GEL) >= 1`,
    750,
    training,
  ),
};

export function genesisC(seed: number, mode: GenesisManifest['mode']): GenesisManifest {
  if (mode === 'apprentice') return { ...GENESIS_BOOTSTRAPS.c, seed };
  const base =
    mode === 'specialist'
      ? genesisSpecialist(seed)
      : mode === 'master'
        ? genesisMaster(seed)
        : genesisAbsolute(seed, mode);
  return {
    ...base,
    name: base.name + ' · Guardião',
    language: 'c',
    scripts: base.scripts.map(({ id, requires }) => {
      const source = programs[id];
      if (!source) throw new Error(`Script C ausente: ${id}.`);
      return { id, source, requires, language: 'c', version: 1 };
    }),
  };
}
