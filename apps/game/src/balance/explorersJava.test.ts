import { describe, expect, it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { Session } from '../runtime/session';
import { exploreJava, exploreWeightedJava, mazeJava } from './javaStrategies';

function explore(seed: number, code: string, limit = 600_000) {
  const world = World.create(seed);
  world.state.techs = TECHS.map((tech) => tech.id);
  world.state.level = 12;
  for (const piece of ['crystal_blade', 'runic_shield', 'crystal_armor', 'watcher_helm'])
    world.equip(world.grantItem(piece));
  world.state.hero.hp = world.stat('maxHealth');
  world.state.hero.mana = world.stat('maxMana');
  world.state.bag = { greater_health: 4, minor_health: 6 };
  world.state.catalyst = 20;
  Object.assign(world.state, { coins: 2000, jelly: 200, bones: 200, crystals: 100, essence: 40, runes: 40 });
  const session = new Session(world.state, seed, 'java');
  session.runCode(code);
  while (session.runState === 'RUNNING' && world.state.tick < limit) session.advance(5000);
  expect(session.diagnostics).toEqual([]);
  return { session, world: session.world };
}

const seeds = [1, 2, 3, 5, 8, 13];
describe('exploração do Paladino', () => {
  it.each(seeds)('sai da Cripta com a semente %i', (seed) => {
    const { world } = explore(seed, exploreJava('Crypt'));
    expect(world.state.dun.sites['crypt']?.completed).toBe(1);
  });
  it.each(seeds)('mapeia as Cavernas e volta com a semente %i', (seed) => {
    const { world } = explore(seed, exploreJava('Crystal'));
    expect(world.state.dun.sites['crystal']!.disc.split('1').length - 1).toBeGreaterThanOrEqual(35);
    expect(world.state.dun.active).toBeNull();
    expect(world.state.hero.hp).toBeGreaterThan(0);
  });
  it.each(seeds)('busca o baú do Labirinto e volta à entrada com a semente %i', (seed) => {
    const { world, session } = explore(seed, mazeJava(5));
    expect(session.runState).toBe('COMPLETED');
    expect(world.state.dun.sites['maze']?.completed, JSON.stringify(world.state.hero)).toBe(1);
  });
  it.each(
    (['Crypt', 'Crystal'] as const).flatMap((biome) => [1, 2, 3].map((seed) => [biome, seed] as const)),
  )(
    'Dijkstra e A* saem de %s com a semente %i',
    (biome, seed) => {
      for (const astar of [false, true]) {
        const { session, world } = explore(seed, exploreWeightedJava(biome, astar));
        expect(world.state.dun.sites[biome.toLowerCase()]?.completed, `A*: ${astar}`).toBe(1);
        const printed = session.snapshot().logs.filter((log) => log.kind === 'print');
        expect(Number(printed.at(-1)?.text)).toBeGreaterThan(0);
        if (process.env['ROUTES_JAVA'])
          console.log('ROTA', biome, seed, astar ? 'A*' : 'Dijkstra', printed.at(-1)?.text, world.state.tick);
      }
    },
    30_000,
  );
});
