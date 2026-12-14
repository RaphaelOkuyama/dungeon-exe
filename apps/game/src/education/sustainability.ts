import { World } from '@dungeon/engine';
import { prepare } from '../balance/industry09';

export const SUSTAIN_WINDOW = 36_000;
export const SUSTAIN_STOCK = { jelly: 12, bones: 8, crystals: 10, cores: 4, energy: 8 } as const;
export const SUSTAIN_DRIFT = { jelly: 0, bones: -3, crystals: -3, cores: -1, energy: -7, coins: 0 } as const;

/** Planta pronta de estudo, com estoque inicial reduzido e nenhum núcleo disponível. */
export function sustainabilityWorld(seed: number) {
  const guild = prepare(8, 8, seed);
  const b = guild.world.base;
  let site: number | null = null;
  for (let y = 1; y < b.size && site === null; y++)
    for (let x = 1; x < b.size && site === null; x++) site = b.build('ExpeditionHall', x, y);
  if (site === null) throw new Error('Não há espaço para o posto de expedições.');
  guild.advance(1000);
  const w = guild.world.state;
  Object.assign(w, { coins: 100, jelly: 75, bones: 4, crystals: 3, cores: 0, energy: 15 });
  w.experimental = true;
  return w;
}

const summon = (distance: number, entity: string, resource: string, cap: number, circle: boolean) =>
  'for i in range(' +
  distance +
  '):\n    move(East)\nclear_tile()\n' +
  (circle ? 'prepare_circle()\n' : '') +
  'while True:\n' +
  '    estado = get_enemy_state()\n' +
  '    if estado == EnemyState.Ready:\n        attack()\n' +
  '    elif estado == EnemyState.Defeated:\n        collect()\n' +
  '    elif estado == EnemyState.Failed:\n        clear_tile()\n' +
  (circle ? '        if get_tile_type() == Tile.Stone:\n            prepare_circle()\n' : '') +
  '    elif estado == EnemyState.Empty and get_resource(Resource.' +
  resource +
  ') < ' +
  cap +
  ':\n' +
  '        if can_summon(Enemy.' +
  entity +
  '):\n            summon(Enemy.' +
  entity +
  ')\n' +
  '    wait(25)';

const produce =
  'def produzir(estrutura, receita):\n    lote = enqueue_production(estrutura, receita, 1)\n    if lote != None:\n        while not collect_production(lote):\n            wait(35)\n';
const farm =
  'while True:\n    if enemy_nearby():\n        attack()\n        if not enemy_nearby():\n            collect()\n    wait(30)';

export function sustainabilityScripts(state: ReturnType<typeof sustainabilityWorld>) {
  const w = new World(state);
  const site = (type: string) => w.state.base!.facilities.find((f) => f.type === type)!.id;
  return [
    farm,
    summon(1, 'Skeleton', 'Bones', 24, false),
    summon(2, 'CrystalElemental', 'Crystals', 30, true),
    summon(3, 'Golem', 'Cores', 12, true),
    produce +
      'while True:\n    if get_resource(Resource.Energy) < 18:\n        produzir(' +
      site('ArcaneTower') +
      ', IndustrialRecipe.ArcaneCharge)\n    wait(180)',
    produce +
      'while True:\n    if get_material_stock(Material.gel) < 6:\n        produzir(' +
      site('Refinery') +
      ', IndustrialRecipe.ConcentratedGel)\n    wait(170)',
    produce +
      'while True:\n    if get_resource(Resource.Energy) >= 8 and get_material_stock(Material.gel) >= 1:\n        produzir(' +
      site('ExpeditionHall') +
      ', IndustrialRecipe.TravelRations)\n    wait(750)\n    wait(750)',
    'move(North)\n' + farm,
  ];
}
