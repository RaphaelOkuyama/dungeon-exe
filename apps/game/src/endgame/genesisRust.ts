import { rustSource } from '@dungeon/scripting';
import { exploreRust, fightRust } from '../balance/rustStrategies';
import { GENESIS_BOOTSTRAPS, type GenesisManifest } from './genesis';
import { fightStudy, foundations, plan, workerRoles } from './genesisJavaScript';
import { genesisAbsolute, genesisMaster, genesisSpecialist } from './genesisRefs';

/** Mesmos estágios e regras do Gênesis nas demais linguagens, escritos em Rust. */
const stock = (name: string) => `get_resource(Resource::${name})`;
const list = (items: readonly string[]) => `vec![${items.map((item) => JSON.stringify(item)).join(', ')}]`;
const indent = (code: string) => code.replace(/^(?=.)/gm, '    ');
const farm = 'loop {\n    attack();\n    collect();\n}';
const harvest = `fn harvest(n: i32) {
    for _ in 0..n {
        attack();
        collect();
    }
}`;
const position = `let slot = get_self_id() - 1;
let width = get_width();
while get_pos_x() != slot % width { move(East); }
while get_pos_y() != (slot / width) % get_height() { move(North); }`;

const recruit = (role: string, cap: number, next = role) => `fn recruit(roles: &Vec<&str>) {
    let agents = get_adventurers();
    let count = agents.len() as i32;
    if count < ${cap} && recruit_adventurer("Agente") {
        run_registered(count + 1, ${next});
    }
    for id in agents {
        let state = get_script_state(id);
        if id > 1 && state != "RUNNING" && state != "PAUSED" {
            run_registered(id, ${role});
        }
    }
}`;

const summon = (circle: boolean, catalyst: boolean) => `fn raise(kind: Enemy, count: i32, corrupt: bool) {
    for _ in 0..count {
        if !can_summon(kind) { clear_tile(); }${circle ? '\n        if kind != Enemy::Skeleton { prepare_circle(); }' : ''}
        if !summon(kind) { continue; }${catalyst ? '\n        if corrupt { use_catalyst(); }' : ''}
        wait(220);
        for _ in 0..4 { attack(); }
        collect();
    }
    if can_summon(kind) { clear_tile(); }
}`;

const facilities = `fn facility(kind: Building) -> i32 {
    for id in get_facilities() {
        if get_facility_type(id) == Some(kind) { return id; }
    }
    -1
}

fn construct(kind: Building) {
    if facility(kind) >= 0 { return; }
    for y in 1..12 {
        for x in 1..12 {
            if can_build(kind, x, y) {
                build(kind, x, y);
                return;
            }
        }
    }
    expand_base();
}`;

const production = `fn produce(id: i32, recipe: IndustrialRecipe) {
    let job = match enqueue_production(id, recipe, 1) { Some(j) => j, None => return };
    while !collect_production(job) { wait(35); }
}`;

const study = (
  knowledge: readonly string[],
  work: string,
  members = '',
  ready = 'true',
  rolesVec?: readonly string[],
) =>
  rustSource(
    `    let knowledge = ${list(knowledge)};
${rolesVec ? `    let roles = ${list(rolesVec)};\n` : ''}    while !ready(&knowledge) {
        for id in &knowledge {
            if can_learn_tech(id) { learn_tech(id); }
        }
${indent(indent(work))}
    }`,
    `${harvest}
${members}

fn ready(knowledge: &Vec<&str>) -> bool {
    for id in knowledge {
        if !has_tech(id) { return false; }
    }
    ${ready}
}`,
  );

const hunt = (enemy: string, cap: number, batches: number, resource: string) =>
  `if ${stock(resource)} < ${cap} {\n    raise(Enemy::${enemy}, ${batches}, false);\n}`;
const gather = (...rules: string[]) => rules.join(' else ') + ' else {\n    harvest(12);\n}';

const sustain = (kind: string, resource: string, cap: number, circle: boolean) =>
  rustSource(
    indent(`${position}
clear_tile();${circle ? '\nprepare_circle();' : ''}
loop {
    match get_enemy_state() {
        EnemyState::Ready => { attack(); }
        EnemyState::Defeated => { collect(); wait(35); }
        EnemyState::Failed => {
            clear_tile();${circle ? '\n            if get_tile_type() == Tile::Stone { prepare_circle(); }' : ''}
        }
        EnemyState::Empty => {
            if ${stock(resource)} < ${cap} && can_summon(Enemy::${kind}) {
                summon(Enemy::${kind});
                wait(150);
            } else {
                wait(120);
            }
        }
        _ => { wait(65); }
    }
}`),
  );

const operator = (building: string, recipe: string, test: string, interval: number, before = '') =>
  rustSource(
    indent(`loop {
${before ? indent(before) + '\n' : ''}    if ${test} {
        for id in get_facilities() {
            if get_facility_type(id) == Some(Building::${building}) {
                produce(id, IndustrialRecipe::${recipe});
                break;
            }
        }
    }
    wait(${interval});
}`),
    production,
  );

const training = `if get_item_count(Item::MinorHealthPotion) >= 6 {
    enter_training(Enemy::Slime);
    while get_item_count(Item::MinorHealthPotion) > 1 {
        if get_health() * 10 < get_max_health() * 7 && can_use_item(Item::MinorHealthPotion) {
            use_item(Item::MinorHealthPotion);
        } else {
            wait(50);
        }
    }
    leave_training();
}`;

const learnAll = (ids: readonly string[]) =>
  ids.map((id) => `if can_learn_tech("${id}") { learn_tech("${id}"); }`).join('\n');

const nested = (ids: readonly string[]): string =>
  ids.length
    ? `if has_tech("${ids[0]}") {\n${indent(nested(ids.slice(1)))}\n}`
    : 'if can_learn_tech("lists") { learn_tech("lists"); }';

const programs: Record<string, string> = {
  ataque: rustSource('    attack();'),
  coleta: rustSource('    attack();\n    collect();\n'.repeat(10).trimEnd()),
  repeticao: rustSource(indent(farm)),
  fundacao: rustSource(
    indent(`loop {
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
    gather(`if ${stock('Gelatin')} < 60 {\n    harvest(12);\n}`, hunt('Skeleton', 35, 8, 'Bones')),
    summon(false, false),
  ),
  economia: study(
    ['creature_state', 'golem', 'measure', 'energy', 'catalysts', 'orchestration', 'guild_group'],
    gather(
      `if ${stock('Gelatin')} < 80 {\n    harvest(12);\n}`,
      hunt('Skeleton', 40, 8, 'Bones'),
      hunt('CrystalElemental', 45, 8, 'Crystals'),
    ),
    summon(true, false),
  ),
  guilda: study(
    ['guild_squad', 'vitals', 'equipment', 'crafting', 'base_construction', 'base_industry', 'base_refining'],
    `recruit(&roles);\n${gather(
      `if ${stock('Gelatin')} < 100 {\n    harvest(12);\n}`,
      hunt('Skeleton', 40, 8, 'Bones'),
      hunt('CrystalElemental', 45, 8, 'Crystals'),
      hunt('Golem', 12, 6, 'Cores'),
      hunt('EnergyElemental', 20, 6, 'Energy'),
      `if ${stock('Catalyst')} < 3 {\n    craft_catalyst(3);\n}`,
      `if ${stock('Essence')} < 3 {\n    raise(Enemy::CrystalElemental, 5, true);\n}`,
    )}`,
    summon(true, true) + '\n\n' + recruit('"campo"', 8),
    `get_adventurers().len() >= 8 && ${stock('Essence')} > 0 && ${stock('Energy')} > 0`,
    [],
  ),
  base: rustSource(
    `    place(Building::Headquarters, 1, 1);
    expand_base();
    let refinery = place(Building::Refinery, 3, 1);
    place(Building::Alchemist, 3, 3);
    produce(refinery, IndustrialRecipe::ConcentratedGel);
    produce(refinery, IndustrialRecipe::ConcentratedGel);`,
    `${harvest}

fn place(kind: Building, x: i32, y: i32) -> i32 {
    while !can_build(kind, x, y) { harvest(6); }
    let id = build(kind, x, y).unwrap_or(0);
    while get_facility_level(id).unwrap_or(0) < 1 { wait(50); }
    id
}

${production}`,
  ),
  preparo: study(
    fightStudy,
    `recruit(&roles);\n${gather(
      `if ${stock('Gelatin')} < 170 {\n    harvest(12);\n}`,
      hunt('Skeleton', 65, 8, 'Bones'),
      hunt('CrystalElemental', 55, 6, 'Crystals'),
      hunt('Golem', 17, 6, 'Cores'),
      `if has_tech("rune") && ${stock('Runes')} < 6 {\n    raise(Enemy::RuneGuardian, 6, false);\n}`,
    )}`,
    summon(true, true) + '\n\n' + recruit('"campo"', 8),
    `${stock('Runes')} >= 5 && ${stock('Bones')} >= 65 && ${stock('Crystals')} >= 49 && ${stock('Gelatin')} >= 170`,
    [],
  ),
  equipar: rustSource(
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
  campo: rustSource(indent(position + '\n' + farm)),
  rei: fightRust('SlimeKing'),
  labirinto: exploreRust('Maze'),
  autonomia: study(
    plan('arena8', 'guild_grand', 'base_energy', 'base_expeditions', 'energy_control'),
    `if has_tech("base_energy") { construct(Building::ArcaneTower); }
if has_tech("base_expeditions") { construct(Building::ExpeditionHall); }
if has_tech("guild_grand") { recruit(&roles); }
${gather(
  `if ${stock('Gelatin')} < 200 {\n    harvest(12);\n}`,
  hunt('Skeleton', 40, 6, 'Bones'),
  hunt('CrystalElemental', 45, 6, 'Crystals'),
  hunt('Golem', 25, 6, 'Cores'),
)}`,
    `${summon(true, true)}

${facilities}

${recruit('roles[id as usize]', 32, 'roles[(count + 1) as usize]')}`,
    'false',
    workerRoles,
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

export function genesisRust(seed: number, mode: GenesisManifest['mode']): GenesisManifest {
  if (mode === 'apprentice') return { ...GENESIS_BOOTSTRAPS.rust, seed };
  const base =
    mode === 'specialist'
      ? genesisSpecialist(seed)
      : mode === 'master'
        ? genesisMaster(seed)
        : genesisAbsolute(seed, mode);
  return {
    ...base,
    name: base.name + ' · Cavaleiro Rúnico',
    language: 'rust',
    scripts: base.scripts.map(({ id, requires }) => {
      const source = programs[id];
      if (!source) throw new Error(`Script Rust ausente: ${id}.`);
      return { id, source, requires, language: 'rust', version: 1 };
    }),
  };
}
