import { goSource } from '@dungeon/scripting';
import { exploreGo, fightGo } from '../balance/goStrategies';
import { GENESIS_BOOTSTRAPS, type GenesisManifest } from './genesis';
import { fightStudy, foundations, plan, workerRoles } from './genesisJavaScript';
import { genesisAbsolute, genesisMaster, genesisSpecialist } from './genesisRefs';

/** Mesmos estágios e regras do Gênesis C#, escritos em Go idiomático. */
const stock = (name: string) => `get_resource(Resource.${name})`;
const list = (items: readonly string[]) =>
  `[]string{${items.map((item) => JSON.stringify(item)).join(', ')}}`;
const indent = (code: string) => code.replace(/^(?=.)/gm, '\t');
const farm = 'for {\n\tattack()\n\tcollect()\n}';
const harvest = `func harvest(n int) {
	for range n {
		attack()
		collect()
	}
}`;
const position = `slot, width := get_self_id()-1, get_width()
for get_pos_x() != slot%width {
	move(East)
}
for get_pos_y() != slot/width%get_height() {
	move(North)
}`;
const recruit = (role: string, cap: number, next = role) => `func recruit() {
	agents := get_adventurers()
	if len(agents) < ${cap} && recruit_adventurer("Agente") {
		run_registered(len(agents)+1, ${next})
	}
	for _, id := range agents {
		if state := get_script_state(id); id > 1 && state != "RUNNING" && state != "PAUSED" {
			run_registered(id, ${role})
		}
	}
}`;
const summon = (circle: boolean, catalyst: boolean) => `func raise(kind Enemy, count int, corrupt bool) {
	for range count {
		if !can_summon(kind) {
			clear_tile()
		}${circle ? '\n\t\tif kind != Enemy.Skeleton {\n\t\t\tprepare_circle()\n\t\t}' : ''}
		if !summon(kind) {
			continue
		}${catalyst ? '\n\t\tif corrupt {\n\t\t\tuse_catalyst()\n\t\t}' : ''}
		wait(220)
		for range 4 {
			attack()
		}
		collect()
	}
	if can_summon(kind) {
		clear_tile()
	}
}`;
const facilities = `func facility(kind Building) int {
	for _, id := range get_facilities() {
		if t, _ := get_facility_type(id); t == kind {
			return id
		}
	}
	return -1
}

func construct(kind Building) {
	if facility(kind) >= 0 {
		return
	}
	for y := 1; y < 12; y++ {
		for x := 1; x < 12; x++ {
			if can_build(kind, x, y) {
				build(kind, x, y)
				return
			}
		}
	}
	expand_base()
}`;
const production = `func produce(id int, recipe IndustrialRecipe) {
	job, ok := enqueue_production(id, recipe, 1)
	if !ok {
		return
	}
	for !collect_production(job) {
		wait(35)
	}
}`;
const study = (knowledge: readonly string[], work: string, members = '', ready = 'true') =>
  goSource(
    `\tfor !ready() {\n\t\tfor _, id := range knowledge {\n\t\t\tif can_learn_tech(id) {\n\t\t\t\tlearn_tech(id)\n\t\t\t}\n\t\t}\n${indent(indent(work))}\n\t}`,
    `var knowledge = ${list(knowledge)}

${harvest}
${members}

func ready() bool {
	for _, id := range knowledge {
		if !has_tech(id) {
			return false
		}
	}
	return ${ready}
}`,
  );
const hunt = (enemy: string, cap: number, batches: number, resource: string) =>
  `if ${stock(resource)} < ${cap} {\n\traise(Enemy.${enemy}, ${batches}, false)\n}`;
const gather = (...rules: string[]) => rules.join(' else ') + ' else {\n\tharvest(12)\n}';
const sustain = (kind: string, resource: string, cap: number, circle: boolean) =>
  goSource(
    indent(`${position}
clear_tile()${circle ? '\nprepare_circle()' : ''}
for {
	switch get_enemy_state() {
	case EnemyState.Ready:
		attack()
	case EnemyState.Defeated:
		collect()
		wait(35)
	case EnemyState.Failed:
		clear_tile()${circle ? '\n\t\tif get_tile_type() == Tile.Stone {\n\t\t\tprepare_circle()\n\t\t}' : ''}
	case EnemyState.Empty:
		if ${stock(resource)} < ${cap} && can_summon(Enemy.${kind}) {
			summon(Enemy.${kind})
			wait(150)
		} else {
			wait(120)
		}
	default:
		wait(65)
	}
}`),
  );
const operator = (building: string, recipe: string, test: string, interval: number, before = '') =>
  goSource(
    indent(`for {
${indent(before)}
	if ${test} {
		for _, id := range get_facilities() {
			if t, _ := get_facility_type(id); t == Building.${building} {
				produce(id, IndustrialRecipe.${recipe})
				break
			}
		}
	}
	wait(${interval})
}`),
    production,
  );
const training = `if get_item_count(Item.MinorHealthPotion) >= 6 {
	enter_training(Enemy.Slime)
	for get_item_count(Item.MinorHealthPotion) > 1 {
		if get_health()*10 < get_max_health()*7 && can_use_item(Item.MinorHealthPotion) {
			use_item(Item.MinorHealthPotion)
		} else {
			wait(50)
		}
	}
	leave_training()
}`;
const learnAll = (ids: readonly string[]) =>
  ids.map((id) => `if can_learn_tech("${id}") {\n\tlearn_tech("${id}")\n}`).join('\n');

// Sem a tecnologia de lógica booleana, cada pré-requisito vira um if aninhado.
const nested = (ids: readonly string[]): string =>
  ids.length
    ? `if has_tech("${ids[0]}") {\n${indent(nested(ids.slice(1)))}\n}`
    : 'if can_learn_tech("lists") {\n\tlearn_tech("lists")\n}';

const programs: Record<string, string> = {
  ataque: goSource('\tattack()'),
  coleta: goSource('\tattack()\n\tcollect()\n'.repeat(10)),
  repeticao: goSource(indent(farm)),
  fundacao: goSource(
    indent(`for {
	attack()
	collect()
${indent(learnAll(foundations))}
${indent(nested(foundations))}
}`),
  ),
  invocacao: study(
    ['time_sense', 'arena2', 'tile_clear', 'summon_basic', 'skeleton', 'print_tech'],
    'harvest(12)',
  ),
  materiais: study(
    ['circle', 'crystal', 'guild_company', 'tuples', 'arena3'],
    gather(`if ${stock('Gelatin')} < 60 {\n\tharvest(12)\n}`, hunt('Skeleton', 35, 8, 'Bones')),
    summon(false, false),
  ),
  economia: study(
    ['creature_state', 'golem', 'measure', 'energy', 'catalysts', 'orchestration', 'guild_group'],
    gather(
      `if ${stock('Gelatin')} < 80 {\n\tharvest(12)\n}`,
      hunt('Skeleton', 40, 8, 'Bones'),
      hunt('CrystalElemental', 45, 8, 'Crystals'),
    ),
    summon(true, false),
  ),
  guilda: study(
    ['guild_squad', 'vitals', 'equipment', 'crafting', 'base_construction', 'base_industry', 'base_refining'],
    `recruit()\n${gather(
      `if ${stock('Gelatin')} < 100 {\n\tharvest(12)\n}`,
      hunt('Skeleton', 40, 8, 'Bones'),
      hunt('CrystalElemental', 45, 8, 'Crystals'),
      hunt('Golem', 12, 6, 'Cores'),
      hunt('EnergyElemental', 20, 6, 'Energy'),
      `if ${stock('Catalyst')} < 3 {\n\tcraft_catalyst(3)\n}`,
      `if ${stock('Essence')} < 3 {\n\traise(Enemy.CrystalElemental, 5, true)\n}`,
    )}`,
    summon(true, true) + '\n\n' + recruit('"campo"', 8),
    `len(get_adventurers()) >= 8 && ${stock('Essence')} > 0 && ${stock('Energy')} > 0`,
  ),
  base: goSource(
    `\tplace(Building.Headquarters, 1, 1)
\texpand_base()
\trefinery := place(Building.Refinery, 3, 1)
\tplace(Building.Alchemist, 3, 3)
\tproduce(refinery, IndustrialRecipe.ConcentratedGel)
\tproduce(refinery, IndustrialRecipe.ConcentratedGel)`,
    `${harvest}

func place(kind Building, x, y int) int {
	for !can_build(kind, x, y) {
		harvest(6)
	}
	id, _ := build(kind, x, y)
	for {
		if level, _ := get_facility_level(id); level >= 1 {
			return id
		}
		wait(50)
	}
}

${production}`,
  ),
  preparo: study(
    fightStudy,
    `recruit()\n${gather(
      `if ${stock('Gelatin')} < 170 {\n\tharvest(12)\n}`,
      hunt('Skeleton', 65, 8, 'Bones'),
      hunt('CrystalElemental', 55, 6, 'Crystals'),
      hunt('Golem', 17, 6, 'Cores'),
      `if has_tech("rune") && ${stock('Runes')} < 6 {\n\traise(Enemy.RuneGuardian, 6, false)\n}`,
    )}`,
    summon(true, true) + '\n\n' + recruit('"campo"', 8),
    `${stock('Runes')} >= 5 && ${stock('Bones')} >= 65 && ${stock('Crystals')} >= 49 && ${stock('Gelatin')} >= 170`,
  ),
  equipar: goSource(
    indent(`craft(Recipe.ArcaneStaff)
equip(get_items(Slot.Weapon)[1])
craft(Recipe.CrystalArmor)
equip(get_items(Slot.Armor)[0])
craft(Recipe.RunicShield)
equip(get_items(Slot.Offhand)[0])
craft(Recipe.GreaterHealthPotion, 3)
craft(Recipe.GreaterManaPotion, 2)
craft(Recipe.Antidote, 2)`),
  ),
  campo: goSource(indent(position + '\n' + farm)),
  rei: fightGo('SlimeKing'),
  labirinto: exploreGo('Maze'),
  autonomia: study(
    plan('arena8', 'guild_grand', 'base_energy', 'base_expeditions', 'energy_control'),
    `if has_tech("base_energy") {
	construct(Building.ArcaneTower)
}
if has_tech("base_expeditions") {
	construct(Building.ExpeditionHall)
}
if has_tech("guild_grand") {
	recruit()
}
${gather(
  `if ${stock('Gelatin')} < 200 {\n\tharvest(12)\n}`,
  hunt('Skeleton', 40, 6, 'Bones'),
  hunt('CrystalElemental', 45, 6, 'Crystals'),
  hunt('Golem', 25, 6, 'Cores'),
)}`,
    `var roles = ${list(workerRoles)}

${summon(true, true)}

${facilities}

${recruit('roles[id]', 32, 'roles[len(agents)+1]')}`,
    'false',
  ),
  ossos: sustain('Skeleton', 'Bones', 60, false),
  cristais: sustain('CrystalElemental', 'Crystals', 60, true),
  nucleos: sustain('Golem', 'Cores', 30, true),
  carga: operator('ArcaneTower', 'ArcaneCharge', `${stock('Energy')} < 40`, 180),
  gel: operator('Refinery', 'ConcentratedGel', 'get_material_stock(Material.gel) < 6', 170),
  racoes: operator(
    'ExpeditionHall',
    'TravelRations',
    `${stock('Energy')} >= 12 && get_material_stock(Material.gel) >= 1`,
    750,
    training,
  ),
};

export function genesisGo(seed: number, mode: GenesisManifest['mode']): GenesisManifest {
  if (mode === 'apprentice') return { ...GENESIS_BOOTSTRAPS.go, seed };
  const base =
    mode === 'specialist'
      ? genesisSpecialist(seed)
      : mode === 'master'
        ? genesisMaster(seed)
        : genesisAbsolute(seed, mode);
  return {
    ...base,
    name: base.name + ' · Necromante',
    language: 'go',
    scripts: base.scripts.map(({ id, requires }) => {
      const source = programs[id];
      if (!source) throw new Error(`Script Go ausente: ${id}.`);
      return { id, source, requires, language: 'go', version: 1 };
    }),
  };
}
