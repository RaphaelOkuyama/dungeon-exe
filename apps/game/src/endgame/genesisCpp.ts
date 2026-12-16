import { cppSource } from '@dungeon/scripting';
import { exploreCpp, fightCpp } from '../balance/cppStrategies';
import { GENESIS_BOOTSTRAPS, type GenesisManifest } from './genesis';
import { fightStudy, foundations, plan, workerRoles } from './genesisJavaScript';
import { genesisAbsolute, genesisMaster, genesisSpecialist } from './genesisRefs';

/** Mesmos estágios e regras do Gênesis C, escritos em C++. */
const stock = (name: string) => `get_resource(Resource::${name})`;
const list = (items: readonly string[]) => `{${items.map((item) => JSON.stringify(item)).join(', ')}}`;
const indent = (code: string) => code.replace(/^(?=.)/gm, '    ');
const farm = 'while (true) {\n    attack();\n    collect();\n}';
const harvest = `void harvest(int n) {
    for (int i = 0; i < n; i++) {
        attack();
        collect();
    }
}`;
const position = `int slot = get_self_id() - 1, width = get_width();
while (get_pos_x() != slot % width) move(East);
while (get_pos_y() != slot / width % get_height()) move(North);`;
const recruit = (role: string, cap: number, next = role) => `void recruit() {
    std::vector<int> agents = get_adventurers();
    int count = static_cast<int>(agents.size());
    if (count < ${cap} && recruit_adventurer("Agente")) run_registered(count + 1, ${next});
    for (int id : agents) {
        std::string state = get_script_state(id);
        if (id > 1 && state != "RUNNING" && state != "PAUSED") run_registered(id, ${role});
    }
}`;
const summon = (circle: boolean, catalyst: boolean) => `void raise(Enemy kind, int count, bool corrupt) {
    for (int i = 0; i < count; i++) {
        if (!can_summon(kind)) clear_tile();${circle ? '\n        if (kind != Enemy::Skeleton) prepare_circle();' : ''}
        if (!summon(kind)) continue;${catalyst ? '\n        if (corrupt) use_catalyst();' : ''}
        wait(220);
        for (int j = 0; j < 4; j++) attack();
        collect();
    }
    if (can_summon(kind)) clear_tile();
}`;
const facilities = `int facility(Building kind) {
    for (int id : get_facilities())
        if (get_facility_type(id) == kind) return id;
    return -1;
}

void construct(Building kind) {
    if (facility(kind) >= 0) return;
    for (int y = 1; y < 12; y++)
        for (int x = 1; x < 12; x++)
            if (can_build(kind, x, y)) {
                build(kind, x, y);
                return;
            }
    expand_base();
}`;
const production = `void produce(int id, IndustrialRecipe recipe) {
    auto job = enqueue_production(id, recipe, 1);
    if (!job) return;
    while (!collect_production(*job)) wait(35);
}`;
const study = (knowledge: readonly string[], work: string, members = '', ready = 'true') =>
  cppSource(
    `    while (!ready()) {
        for (const auto& id : knowledge)
            if (can_learn_tech(id)) learn_tech(id);
${indent(indent(work))}
    }`,
    `const std::vector<std::string> knowledge${list(knowledge)};

${harvest}
${members}

bool ready() {
    for (const auto& id : knowledge)
        if (!has_tech(id)) return false;
    return ${ready};
}`,
  );
const hunt = (enemy: string, cap: number, batches: number, resource: string) =>
  `if (${stock(resource)} < ${cap}) {\n    raise(Enemy::${enemy}, ${batches}, false);\n}`;
const gather = (...rules: string[]) => rules.join(' else ') + ' else {\n    harvest(12);\n}';
const sustain = (kind: string, resource: string, cap: number, circle: boolean) =>
  cppSource(
    indent(`${position}
clear_tile();${circle ? '\nprepare_circle();' : ''}
while (true) {
    switch (get_enemy_state()) {
    case EnemyState::Ready:
        attack();
        break;
    case EnemyState::Defeated:
        collect();
        wait(35);
        break;
    case EnemyState::Failed:
        clear_tile();${circle ? '\n        if (get_tile_type() == Tile::Stone) prepare_circle();' : ''}
        break;
    case EnemyState::Empty:
        if (${stock(resource)} < ${cap} && can_summon(Enemy::${kind})) {
            summon(Enemy::${kind});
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
  cppSource(
    indent(`while (true) {
${indent(before)}
    if (${test}) {
        for (int id : get_facilities())
            if (get_facility_type(id) == Building::${building}) {
                produce(id, IndustrialRecipe::${recipe});
                break;
            }
    }
    wait(${interval});
}`),
    production,
  );
const training = `if (get_item_count(Item::MinorHealthPotion) >= 6) {
    enter_training(Enemy::Slime);
    while (get_item_count(Item::MinorHealthPotion) > 1) {
        if (get_health() * 10 < get_max_health() * 7 && can_use_item(Item::MinorHealthPotion))
            use_item(Item::MinorHealthPotion);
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
  ataque: cppSource('    attack();'),
  coleta: cppSource('    attack();\n    collect();\n'.repeat(10).trimEnd()),
  repeticao: cppSource(indent(farm)),
  fundacao: cppSource(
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
      `if (${stock('Essence')} < 3) {\n    raise(Enemy::CrystalElemental, 5, true);\n}`,
    )}`,
    summon(true, true) + '\n\n' + recruit('"campo"', 8),
    `get_adventurers().size() >= 8 && ${stock('Essence')} > 0 && ${stock('Energy')} > 0`,
  ),
  base: cppSource(
    `    place(Building::Headquarters, 1, 1);
    expand_base();
    int refinery = place(Building::Refinery, 3, 1);
    place(Building::Alchemist, 3, 3);
    produce(refinery, IndustrialRecipe::ConcentratedGel);
    produce(refinery, IndustrialRecipe::ConcentratedGel);`,
    `${harvest}

int place(Building kind, int x, int y) {
    while (!can_build(kind, x, y)) harvest(6);
    int id = build(kind, x, y).value_or(0);
    while (get_facility_level(id).value_or(0) < 1) wait(50);
    return id;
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
      `if (has_tech("rune") && ${stock('Runes')} < 6) {\n    raise(Enemy::RuneGuardian, 6, false);\n}`,
    )}`,
    summon(true, true) + '\n\n' + recruit('"campo"', 8),
    `${stock('Runes')} >= 5 && ${stock('Bones')} >= 65 && ${stock('Crystals')} >= 49 && ${stock('Gelatin')} >= 170`,
  ),
  equipar: cppSource(
    indent(`craft(Recipe::ArcaneStaff);
equip(get_items(Slot::Weapon)[1]);
craft(Recipe::CrystalArmor);
equip(get_items(Slot::Armor)[0]);
craft(Recipe::RunicShield);
equip(get_items(Slot::Offhand)[0]);
craft(Recipe::GreaterHealthPotion, 3);
craft(Recipe::GreaterManaPotion, 2);
craft(Recipe::Antidote, 2);`),
  ),
  campo: cppSource(indent(position + '\n' + farm)),
  rei: fightCpp('SlimeKing'),
  labirinto: exploreCpp('Maze'),
  autonomia: study(
    plan('arena8', 'guild_grand', 'base_energy', 'base_expeditions', 'energy_control'),
    `if (has_tech("base_energy")) construct(Building::ArcaneTower);
if (has_tech("base_expeditions")) construct(Building::ExpeditionHall);
if (has_tech("guild_grand")) recruit();
${gather(
  `if (${stock('Gelatin')} < 200) {\n    harvest(12);\n}`,
  hunt('Skeleton', 40, 6, 'Bones'),
  hunt('CrystalElemental', 45, 6, 'Crystals'),
  hunt('Golem', 25, 6, 'Cores'),
)}`,
    `const std::vector<std::string> roles${list(workerRoles)};

${summon(true, true)}

${facilities}

${recruit('roles[id]', 32, 'roles[count + 1]')}`,
    'false',
  ),
  ossos: sustain('Skeleton', 'Bones', 60, false),
  cristais: sustain('CrystalElemental', 'Crystals', 60, true),
  nucleos: sustain('Golem', 'Cores', 30, true),
  carga: operator('ArcaneTower', 'ArcaneCharge', `${stock('Energy')} < 40`, 180),
  gel: operator('Refinery', 'ConcentratedGel', 'get_material_stock(Material::gel) < 6', 170),
  racoes: operator(
    'ExpeditionHall',
    'TravelRations',
    `${stock('Energy')} >= 12 && get_material_stock(Material::gel) >= 1`,
    750,
    training,
  ),
};

export function genesisCpp(seed: number, mode: GenesisManifest['mode']): GenesisManifest {
  if (mode === 'apprentice') return { ...GENESIS_BOOTSTRAPS.cpp, seed };
  const base =
    mode === 'specialist'
      ? genesisSpecialist(seed)
      : mode === 'master'
        ? genesisMaster(seed)
        : genesisAbsolute(seed, mode);
  return {
    ...base,
    name: base.name + ' · Arquimago',
    language: 'cpp',
    scripts: base.scripts.map(({ id, requires }) => {
      const source = programs[id];
      if (!source) throw new Error(`Script C++ ausente: ${id}.`);
      return { id, source, requires, language: 'cpp', version: 1 };
    }),
  };
}
