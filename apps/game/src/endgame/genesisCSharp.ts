import { csharpSource } from '@dungeon/scripting';
import { exploreCSharp, fightCSharp } from '../balance/csharpStrategies';
import { GENESIS_BOOTSTRAPS, type GenesisManifest } from './genesis';
import { fightStudy, foundations, plan, workerRoles } from './genesisJavaScript';
import { genesisAbsolute, genesisMaster, genesisSpecialist } from './genesisRefs';

const stock = (name: string) => `get_resource(Resource.${name})`;
const array = (items: readonly string[]) =>
  `new string[] { ${items.map((item) => JSON.stringify(item)).join(', ')} }`;
const farm = 'while(true) { attack(); collect(); }';
const harvest = 'static void Harvest(int n) { for(int i=0;i<n;i++){attack();collect();} }';
const position = `int slot=get_self_id()-1,width=get_width();
while(get_pos_x()!=slot%width)move(East);
while(get_pos_y()!=slot/width%get_height())move(North);`;
const recruit = (
  role: string,
  cap: number,
  next = role,
) => `static void Recruit(){int[] agents=get_adventurers();
    if(agents.Length<${cap}&&recruit_adventurer("Agente"))run_registered(agents.Length+1,${next});
    foreach(int id in agents)if(id>1){string state=get_script_state(id);if(state!="RUNNING"&&state!="PAUSED")run_registered(id,${role});}
}`;
const summon = (circle: boolean, catalyst: boolean) => `static void Raise(Enemy kind,int count,bool corrupt){
    for(int n=0;n<count;n++){
        if(!can_summon(kind))clear_tile();${circle ? 'if(kind!=Enemy.Skeleton)prepare_circle();' : ''}
        if(!summon(kind))continue;${catalyst ? 'if(corrupt)use_catalyst();' : ''}
        wait(220);for(int i=0;i<4;i++)attack();collect();
    }
    if(can_summon(kind))clear_tile();
}`;
const facilities = `static int Facility(Building type){foreach(int id in get_facilities())if(get_facility_type(id)==type)return id;return -1;}
static void Construct(Building type){if(Facility(type)>=0)return;
    for(int y=1;y<12;y++)for(int x=1;x<12;x++)if(can_build(type,x,y)){build(type,x,y);return;}
    expand_base();
}`;
const production = `static void Produce(int id,IndustrialRecipe recipe){int? job=enqueue_production(id,recipe,1);
    if(job==null)return;while(!collect_production(job.Value))wait(35);
}`;
const study = (list: readonly string[], work: string, members = '', ready = 'true') =>
  csharpSource(
    `while(!Ready()){foreach(string id in Knowledge)if(can_learn_tech(id))learn_tech(id);${work}}`,
    `static string[] Knowledge=${array(list)};
  ${harvest}\n${members}
  static bool Ready(){foreach(string id in Knowledge)if(!has_tech(id))return false;return ${ready};}`,
  );
const hunt = (enemy: string, cap: number, batches: number, resource: string) =>
  `if(${stock(resource)}<${cap})Raise(Enemy.${enemy},${batches},false);`;
const gather = (...rules: string[]) => rules.join(' else ') + ' else Harvest(12);';
const sustain = (kind: string, resource: string, cap: number, circle: boolean) =>
  csharpSource(`${position}
clear_tile();${circle ? 'prepare_circle();' : ''}
while(true){EnemyState state=get_enemy_state();
    if(state==EnemyState.Ready)attack();
    else if(state==EnemyState.Defeated){collect();wait(35);}
    else if(state==EnemyState.Failed){clear_tile();${circle ? 'if(get_tile_type()==Tile.Stone)prepare_circle();' : ''}}
    else if(state==EnemyState.Empty){
        if(${stock(resource)}<${cap}&&can_summon(Enemy.${kind})){summon(Enemy.${kind});wait(150);}else wait(120);
    }else wait(65);
}`);
const operator = (building: string, recipe: string, test: string, interval: number, before = '') =>
  csharpSource(
    `while(true){
    ${before}
    if(${test})foreach(int id in get_facilities())if(get_facility_type(id)==Building.${building}){Produce(id,IndustrialRecipe.${recipe});break;}
    wait(${interval});
}`,
    production,
  );
const training = `if(get_item_count(Item.MinorHealthPotion)>=6){enter_training(Enemy.Slime);
    while(get_item_count(Item.MinorHealthPotion)>1){
        if(get_health()*10<get_max_health()*7&&can_use_item(Item.MinorHealthPotion))use_item(Item.MinorHealthPotion);else wait(50);
    }
    leave_training();
}`;

const programs: Record<string, string> = {
  ataque: csharpSource('attack();'),
  coleta: csharpSource('attack();\ncollect();\n'.repeat(10)),
  repeticao: csharpSource(farm),
  fundacao: csharpSource(`while(true){attack();collect();
    ${foundations.map((id) => `if(can_learn_tech("${id}"))learn_tech("${id}");`).join('\n')}
    ${foundations.map((id) => `if(has_tech("${id}")){`).join('\n')}
    if(can_learn_tech("lists"))learn_tech("lists");${'}'.repeat(foundations.length)}
  }`),
  invocacao: study(
    ['time_sense', 'arena2', 'tile_clear', 'summon_basic', 'skeleton', 'print_tech'],
    'Harvest(12);',
  ),
  materiais: study(
    ['circle', 'crystal', 'guild_company', 'tuples', 'arena3'],
    gather(`if(${stock('Gelatin')}<60)Harvest(12);`, hunt('Skeleton', 35, 8, 'Bones')),
    summon(false, false),
  ),
  economia: study(
    ['creature_state', 'golem', 'measure', 'energy', 'catalysts', 'orchestration', 'guild_group'],
    gather(
      `if(${stock('Gelatin')}<80)Harvest(12);`,
      hunt('Skeleton', 40, 8, 'Bones'),
      hunt('CrystalElemental', 45, 8, 'Crystals'),
    ),
    summon(true, false),
  ),
  guilda: study(
    ['guild_squad', 'vitals', 'equipment', 'crafting', 'base_construction', 'base_industry', 'base_refining'],
    `Recruit();\n${gather(
      `if(${stock('Gelatin')}<100)Harvest(12);`,
      hunt('Skeleton', 40, 8, 'Bones'),
      hunt('CrystalElemental', 45, 8, 'Crystals'),
      hunt('Golem', 12, 6, 'Cores'),
      hunt('EnergyElemental', 20, 6, 'Energy'),
      `if(${stock('Catalyst')}<3)craft_catalyst(3);`,
      `if(${stock('Essence')}<3)Raise(Enemy.CrystalElemental,5,true);`,
    )}`,
    summon(true, true) + '\n' + recruit('"campo"', 8),
    `get_adventurers().Length>=8&&${stock('Essence')}>0&&${stock('Energy')}>0`,
  ),
  base: csharpSource(
    `Place(Building.Headquarters,1,1);expand_base();int refinery=Place(Building.Refinery,3,1);Place(Building.Alchemist,3,3);
    Produce(refinery,IndustrialRecipe.ConcentratedGel);Produce(refinery,IndustrialRecipe.ConcentratedGel);`,
    `${harvest}
    static int Place(Building type,int x,int y){while(!can_build(type,x,y))Harvest(6);int id=build(type,x,y).Value;
    while(get_facility_level(id)<1)wait(50);return id;}\n${production}`,
  ),
  preparo: study(
    fightStudy,
    `Recruit();\n${gather(`if(${stock('Gelatin')}<170)Harvest(12);`, hunt('Skeleton', 65, 8, 'Bones'), hunt('CrystalElemental', 55, 6, 'Crystals'), hunt('Golem', 17, 6, 'Cores'), `if(has_tech("rune")&&${stock('Runes')}<6)Raise(Enemy.RuneGuardian,6,false);`)}`,
    summon(true, true) + '\n' + recruit('"campo"', 8),
    `${stock('Runes')}>=5&&${stock('Bones')}>=65&&${stock('Crystals')}>=49&&${stock('Gelatin')}>=170`,
  ),
  equipar:
    csharpSource(`craft(Recipe.ArcaneStaff);equip(get_items(Slot.Weapon)[1]);craft(Recipe.CrystalArmor);equip(get_items(Slot.Armor)[0]);
    craft(Recipe.RunicShield);equip(get_items(Slot.Offhand)[0]);craft(Recipe.GreaterHealthPotion,3);craft(Recipe.GreaterManaPotion,2);craft(Recipe.Antidote,2);`),
  campo: csharpSource(position + '\n' + farm),
  rei: fightCSharp('SlimeKing'),
  labirinto: exploreCSharp('Maze'),
  autonomia: study(
    plan('arena8', 'guild_grand', 'base_energy', 'base_expeditions', 'energy_control'),
    `
    if(has_tech("base_energy"))Construct(Building.ArcaneTower);
    if(has_tech("base_expeditions"))Construct(Building.ExpeditionHall);
    if(has_tech("guild_grand"))Recruit();${gather(`if(${stock('Gelatin')}<200)Harvest(12);`, hunt('Skeleton', 40, 6, 'Bones'), hunt('CrystalElemental', 45, 6, 'Crystals'), hunt('Golem', 25, 6, 'Cores'))}`,
    `static string[] Roles=${array(workerRoles)};${summon(true, true)}\n${facilities}\n${recruit('Roles[id]', 32, 'Roles[agents.Length+1]')}`,
    'false',
  ),
  ossos: sustain('Skeleton', 'Bones', 60, false),
  cristais: sustain('CrystalElemental', 'Crystals', 60, true),
  nucleos: sustain('Golem', 'Cores', 30, true),
  carga: operator('ArcaneTower', 'ArcaneCharge', `${stock('Energy')}<40`, 180),
  gel: operator('Refinery', 'ConcentratedGel', 'get_material_stock(Material.gel)<6', 170),
  racoes: operator(
    'ExpeditionHall',
    'TravelRations',
    `${stock('Energy')}>=12&&get_material_stock(Material.gel)>=1`,
    750,
    training,
  ),
};

export function genesisCSharp(seed: number, mode: GenesisManifest['mode']): GenesisManifest {
  if (mode === 'apprentice') return { ...GENESIS_BOOTSTRAPS.csharp, seed };
  const plan =
    mode === 'specialist'
      ? genesisSpecialist(seed)
      : mode === 'master'
        ? genesisMaster(seed)
        : genesisAbsolute(seed, mode);
  return {
    ...plan,
    name: plan.name + ' · Feiticeiro',
    language: 'csharp',
    scripts: plan.scripts.map(({ id, requires }) => {
      const source = programs[id];
      if (!source) throw new Error(`Script C# ausente: ${id}.`);
      return { id, source, requires, language: 'csharp', version: 1 };
    }),
  };
}
