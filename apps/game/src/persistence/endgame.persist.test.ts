import { expect, it } from 'vitest';
import { CAMPAIGN_BOSSES, World, generateValid, validate } from '@dungeon/engine';
import { newCampaign, newGamePlus } from './db';
import { ENDGAME_SAVE_VERSION, parseSave } from './schema';

function portalFixture(seed: number) {
  const world = World.create(seed);
  world.state.techs.push('dungeon_entry', 'encounters', 'boss_sense');
  const prior = generateValid('crypt', 'crypt', seed).site!;
  prior.completed = 1;
  world.state.dun.sites['crypt'] = prior;
  CAMPAIGN_BOSSES.forEach((id) => {
    world.state.encMeta.done[id] = {
      state: 'VICTORY',
      wins: 1,
      defeats: 0,
      claimed: true,
      best: null,
      last: null,
    };
  });
  return world;
}

it('exige as três vitórias e uma expedição para concluir uma única vez', () => {
  const world = portalFixture(7);
  const original = world.state.encMeta.done['ancient_hydra']!;
  delete world.state.encMeta.done['ancient_hydra'];
  expect(world.endgame.conclude()).toBe(false);
  world.state.encMeta.done['ancient_hydra'] = original;
  expect(world.endgame.conclude()).toBe(true);
  const coins = world.state.coins;
  expect(world.endgame.conclude()).toBe(false);
  expect(world.state.coins).toBe(coins);
  expect(
    parseSave({ ...newCampaign('Portal'), world: world.state, saveVersion: ENDGAME_SAVE_VERSION }).ok,
  ).toBe(true);
});

it('restaura o andar ativo com o mesmo mapa, avança e paga só ao extrair', () => {
  const world = portalFixture(7);
  world.endgame.conclude();
  expect(world.endgame.startAbyss('classic')).toBe(true);
  expect(world.endgame.extract()).toBe(false);
  const original = world.dunSys.site;
  const save = parseSave({ ...newCampaign('Mapa'), world: world.state, saveVersion: ENDGAME_SAVE_VERSION });
  expect(save.ok).toBe(true);
  if (!save.ok) return;
  const loaded = new World(save.save.world);
  expect(loaded.dunSys.site).toEqual(original);
  const coins = loaded.state.coins;
  // No teste de persistência, posiciona o herói fixture na saída. A interação é a mesma da API.
  const floor = loaded.dunSys.site!;
  [floor.hx, floor.hy] = floor.exit;
  loaded.dunSys.look();
  expect(loaded.dunSys.interact(floor.objs.find((o) => o.kind === 'exit')!.id).ok).toBe(true);
  expect(loaded.state.coins).toBe(coins);
  expect(loaded.endgame.canDescend()).toBe(true);
  expect(loaded.endgame.descend()).toBe(true);
  expect(loaded.dunSys.site?.id).toBe('abyss-2');
  expect(loaded.endgame.abandon()).toBe(true);
  expect(loaded.state.coins).toBe(coins);
  expect(loaded.state.endgame?.history[0]?.result).toBe('abandoned');
  expect(loaded.endgame.startAbyss('classic')).toBe(true);
  const second = loaded.dunSys.site!;
  [second.hx, second.hy] = second.exit;
  loaded.dunSys.look();
  expect(loaded.dunSys.interact(second.objs.find((o) => o.kind === 'exit')!.id).ok).toBe(true);
  expect(loaded.endgame.extract()).toBe(true);
  expect(loaded.state.coins).toBeGreaterThan(coins);
  expect(loaded.endgame.extract()).toBe(false);
});

it('gera mapas iniciais determinísticos, limitados e estruturalmente válidos', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const world = portalFixture(seed);
    world.endgame.conclude();
    expect(world.endgame.startAbyss('master')).toBe(true);
    expect(validate(world.dunSys.site!).ok).toBe(true);
    const repeat = portalFixture(seed);
    repeat.endgame.conclude();
    repeat.endgame.startAbyss('master');
    expect(repeat.dunSys.site).toEqual(world.dunSys.site);
  }
});

it('reaproveita os três chefes, conserva o histórico de campanha e liquida a sequência uma vez', () => {
  const world = portalFixture(7);
  world.endgame.conclude();
  expect(world.endgame.startCombat('rush', 'endurance')).toBe(true);
  const initial = world.state.coins;
  for (const [i, name] of CAMPAIGN_BOSSES.entries()) {
    expect(world.state.enc?.id).toBe(name);
    world.encSys.finish('VICTORY');
    expect(world.state.encMeta.done[name]?.wins).toBe(1);
    if (i < 2) {
      expect(world.state.coins).toBe(initial);
      expect(world.endgame.nextFight()).toBe(true);
    }
  }
  expect(world.state.coins).toBeGreaterThan(initial);
  expect(world.endgame.nextFight()).toBe(false);
  expect(world.state.endgame?.history[0]).toMatchObject({ cleared: 3, result: 'victory' });
});

it('impede acesso aos adversários fora da Arena e preserva derrota sem pagamento', () => {
  const world = portalFixture(7);
  world.endgame.conclude();
  const coins = world.state.coins;
  expect(world.encSys.enter('arcane_duel').ok).toBe(false);
  expect(world.endgame.startCombat('arena', 'endurance')).toBe(true);
  expect(world.state.enc?.foes).toHaveLength(2);
  expect(world.endgame.teamLimit()).toBe(2);
  world.encSys.finish('DEFEAT');
  expect(world.state.coins).toBe(coins);
  expect(world.state.endgame?.history[0]).toMatchObject({ cleared: 0, result: 'defeat' });
});

it('avança o relógio dos eventos de forma determinística com saltos e restauração', () => {
  const w = portalFixture(7);
  w.endgame.conclude();
  expect(w.endgame.toggleEvents(true)).toBe(true);
  const fast = new World(structuredClone(w.state));
  for (let i = 0; i < 3000; i++) w.tick();
  while (fast.state.tick < 3000) {
    if (!fast.skipIdle(3000 - fast.state.tick)) fast.tick();
  }
  expect(fast.state).toEqual(w.state);
  expect(w.state.endgame?.events?.next).toBe(2);
  expect(w.endgame.event).toBeNull();
});

it('renasce em outro slot com regras explícitas, mantendo a origem intacta', () => {
  const world = portalFixture(7);
  world.endgame.conclude();
  const original = newCampaign('Origem');
  const source = parseSave({ ...original, world: world.state, saveVersion: ENDGAME_SAVE_VERSION });
  expect(source.ok).toBe(true);
  if (!source.ok) return;
  const plus = newGamePlus(source.save, ['unstable_energy', 'closed_market'], 29)!;
  expect(plus.id).not.toBe(original.id);
  expect(plus.world.techs).toEqual(['attack']);
  expect(plus.world.coins).toBe(0);
  expect(plus.world.endgame?.origin).toMatchObject({ name: 'Origem', seed: 7 });
  expect(parseSave(plus).ok).toBe(true);
  expect(new World(plus.world).act(100)).toBe(115);
  expect(source.save.world.endgame?.completed).not.toBeNull();
});
