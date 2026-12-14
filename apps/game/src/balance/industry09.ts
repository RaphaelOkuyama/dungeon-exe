import { BASE_LIMITS, TECHS, World, newHero, type FacilityId } from '@dungeon/engine';
import { GuildSession } from '../runtime/guildSession';

/** Cenários industriais da 09 (planta e estratégias A–H), reusados pelo benchmark e pelo laboratório da 10. */
function ensure(ok: boolean): asserts ok {
  if (!ok) throw new Error('montagem do cenário industrial falhou');
}

export const FARM = 'while True:\n    if enemy_nearby():\n        attack()\n    collect()\n    move(East)';
export type Strategy = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
export const scaleAgents = [1, 2, 8, 16, 32];
export const scaleFacilities = [0, 5, 15, 30, BASE_LIMITS.facilities];

export function prepare(agents: number, count: number, seed: number) {
  const world = World.create(seed);
  world.expand(8);
  world.state.techs = TECHS.map((tech) => tech.id);
  Object.assign(world.state, {
    coins: 40_000,
    jelly: 16_000,
    bones: 6_000,
    crystals: 4_000,
    cores: 900,
    runes: 80,
    energy: 30,
    water: 40,
    level: 10,
    hero: newHero(10, 0),
  });
  const guild = new GuildSession(world.state);
  for (let id = 2; id <= agents; id++) {
    ensure(guild.recruit(`Trabalhador ${id}`));
    Object.assign(guild.world.state.guild!.members[id - 2]!, { level: 10, hero: newHero(10, 0) });
  }
  const b = guild.world.base;
  if (count === 0) return guild;
  ensure(b.build('Headquarters', 1, 1) === 1);
  guild.activateBase();
  guild.advance(500);
  b.state!.materials = { gel: 48, alloy: 6 };
  ensure(b.expand());
  const target = count <= 5 ? 8 : count <= 15 ? 12 : count <= 30 ? 16 : 32;
  while (b.size < target) {
    ensure(b.upgrade(1));
    guild.advance(500);
    ensure(b.expand());
  }
  const order: FacilityId[] = [
    'Refinery',
    'Blacksmith',
    'Alchemist',
    'ArcaneTower',
    'Alchemist',
    'Market',
    'Warehouse',
  ];
  const more = ['Refinery', 'Alchemist', 'ArcaneTower', 'Blacksmith'] as const;
  for (let i = 0; i < count - 1; i++) {
    const kind = order[i] ?? more[i % more.length]!;
    let built = false;
    for (let y = 1; y < b.size && !built; y++)
      for (let x = 1; x < b.size && !built; x++) built = b.build(kind, x, y) !== null;
    ensure(built);
  }
  guild.advance(1000);
  ensure(b.state?.facilities.length === count);
  b.state!.materials = {};
  guild.snapshot();
  return guild;
}

export function orderLoop(site: number, recipe: string, count: number, wait: number) {
  return `while True:
    job = enqueue_production(${site}, IndustrialRecipe.${recipe}, ${count})
    if job != None:
        wait(${wait})
        collect_production(job)
    else:
        wait(30)`;
}

export function plan(s: GuildSession, n: number, strategy: Strategy): string {
  const b = s.world.base;
  const sites = b.state?.facilities ?? [];
  const get = (kind: FacilityId) => sites.filter((site) => site.type === kind);
  const refinery = get('Refinery')[(n - 1) % Math.max(1, get('Refinery').length)]?.id ?? 2;
  const forge = get('Blacksmith')[0]?.id ?? 3;
  const lab = get('Alchemist')[0]?.id ?? 4;
  const tower = get('ArcaneTower')[0]?.id ?? 5;
  if (!sites.length || strategy === 'A') {
    if (strategy === 'H' && n === 2)
      return 'enter_encounter(Encounter.Skirmish)\nwhile True:\n    attack()\n    move(North)\n    move(East)';
    if (strategy === 'H' && n === 3)
      return 'enter_dungeon(Dungeon.Crypt)\nwhile True:\n    get_objects()\n    move(East)\n    move(West)';
    if (strategy === 'H' && n > 3 && n % 3 === 0)
      return 'while True:\n    if acquire_lock("medição", 100):\n        atomic_add("lotes", 1)\n        release_lock("medição")\n    wait(20)';
    return n === 1 && strategy === 'A'
      ? 'while True:\n    if get_item_count(Item.MinorHealthPotion) < 20:\n        craft(Recipe.MinorHealthPotion, 2)\n    else:\n        attack()\n        collect()'
      : FARM;
  }
  if (strategy === 'B')
    return `while True:
    enqueue_production(${refinery}, IndustrialRecipe.ConcentratedGel, 2)
    wait(50)`;
  if (strategy === 'C') return orderLoop(refinery, 'ConcentratedGel', 4, 370);
  if (strategy === 'D')
    return `while True:
    if get_material_stock(Material.gel) < 16:
        job = enqueue_production(${refinery}, IndustrialRecipe.ConcentratedGel, 2)
        if job != None:
            wait(180)
            collect_production(job)
    wait(40)`;
  if (strategy === 'E' && n <= 3)
    return n === 1
      ? orderLoop(refinery, 'ConcentratedGel', 2, 200)
      : n === 2
        ? orderLoop(refinery, 'BoneAlloy', 1, 180)
        : orderLoop(refinery, 'RefinedCrystal', 1, 200);
  if (strategy === 'F' && n <= 3)
    return n === 1
      ? 'while True:\n    enqueue_task("insumos", 2)\n    wait(250)'
      : `while True:
    task = claim_task("insumos")
    if task != None:
        r = reserve_resource(Resource.Gelatin, 6, 200)
        if r != None:
            job = enqueue_production(${refinery}, IndustrialRecipe.ConcentratedGel, 1)
            release_reservation(r)
            if job != None:
                wait(110)
                collect_production(job)
                complete_task(task[0])
    wait(35)`;
  if ((strategy === 'G' || strategy === 'H') && n === 1)
    return `set_industrial_reserve(8)\nset_facility_priority(${forge}, 3)\n${orderLoop(tower, 'ArcaneCharge', 1, 240)}`;
  if ((strategy === 'G' || strategy === 'H') && n === 2) return orderLoop(forge, 'BoneSword', 1, 200);
  if ((strategy === 'G' || strategy === 'H') && n === 3) return orderLoop(lab, 'MinorHealthPotion', 4, 240);
  if (strategy === 'H' && n === 4)
    return `while True:
    bones = get_market_stock(Resource.Bones)
    if bones != None and bones >= 12:
        market_buy(Resource.Bones, 12, 90)
    if get_available_resource(Resource.Gelatin) >= 250:
        market_sell(Resource.Gelatin, 12, 6)
    wait(650)`;
  if (strategy === 'H' && n === 5)
    return 'enter_dungeon(Dungeon.Crypt)\nwhile True:\n    get_objects()\n    move(East)\n    move(West)';
  if (strategy === 'H' && n === 6)
    return 'enter_encounter(Encounter.Skirmish)\nwhile True:\n    attack()\n    move(North)\n    move(East)';
  if (strategy === 'H' && (n === 7 || n % 3 === 0)) return orderLoop(refinery, 'ConcentratedGel', 2, 200);
  return FARM;
}
