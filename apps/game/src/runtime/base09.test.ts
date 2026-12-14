import { expect, it } from 'vitest';
import { MARKET_GOODS, TECHS, createWorldState, marketPrice, type FacilityId } from '@dungeon/engine';
import { BASE_SAVE_VERSION, DEFAULT_SETTINGS, parseSave } from '../persistence/schema';
import { GuildSession } from './guildSession';

function camp() {
  const state = createWorldState(9);
  state.techs = TECHS.map((tech) => tech.id);
  Object.assign(state, {
    coins: 3000,
    jelly: 600,
    bones: 300,
    crystals: 150,
    cores: 30,
    water: 20,
    energy: 150,
  });
  return new GuildSession(state);
}

function save(s: GuildSession) {
  return parseSave({
    id: 'base09',
    name: 'Base',
    language: 'python',
    code: '',
    settings: DEFAULT_SETTINGS,
    updatedAt: 1,
    saveVersion: BASE_SAVE_VERSION,
    world: s.world.state,
  });
}

it('constrói por Python no único relógio e para com a pausa global', () => {
  const s = camp();
  s.run(
    1,
    'id = build(Building.Headquarters, 1, 1)\nprint(get_facility_state(id))\nwait(220)\nprint(get_facility_level(id))',
  );
  s.advance(45);
  const base = s.world.base;
  expect(base.facility(1)).toMatchObject({ type: 'Headquarters', level: 0 });
  const due = base.facility(1)!.due;
  s.paused = true;
  s.advance(1_000);
  expect(base.facility(1)?.due).toBe(due);
  expect(s.world.state.tick).toBe(45);
  s.paused = false;
  s.advance(1_000);
  expect(base.facility(1)).toMatchObject({ type: 'Headquarters', level: 1, due: 0 });
  expect(s.world.state.eco.ledger.consumed.coins).toBe(65);
  expect(s.primary.diagnostics).toEqual([]);
});

it('reserva o retângulo de uma obra e restaura o prazo pago uma única vez', () => {
  const s = camp();
  const b = s.world.base;
  expect(b.build('Headquarters', 0, 0)).toBeNull();
  expect(b.build('Headquarters', 3, 3)).toBe(1);
  expect(b.build('Headquarters', 1, 1)).toBeNull();
  s.activateBase();
  s.advance(80);
  const parsed = save(s);
  if (!parsed.ok) throw new Error(parsed.error);
  const restored = new GuildSession(parsed.save.world);
  expect(restored.active).toBe(false);
  restored.advance(800);
  expect(restored.world.state.tick).toBe(80);
  restored.activateBase();
  restored.advance(800);
  expect(restored.world.state.tick).toBe(200);
  expect(restored.world.base.facility(1)?.level).toBe(1);
  expect(restored.world.state.eco.ledger.consumed.coins).toBe(65);
  expect(restored.world.base.dismantle(1)).toBe(false);
  expect(restored.world.base.expand()).toBe(true);
  expect(restored.world.base.size).toBe(8);
});

it('sobrepõe trabalhos em instalações distintas e entrega instâncias e poções uma vez', () => {
  const s = camp();
  const b = s.world.base;
  b.build('Headquarters', 1, 1);
  s.activateBase();
  s.advance(220);
  const forge = b.build('Blacksmith', 3, 1)!;
  const lab = b.build('Alchemist', 3, 2)!;
  expect(forge).toBeTruthy();
  expect(lab).toBeTruthy();
  s.advance(500);
  const script = `a = enqueue_production(${forge}, IndustrialRecipe.BoneSword, 1)
b = enqueue_production(${lab}, IndustrialRecipe.MinorHealthPotion, 1)
wait(170)
print(collect_production(a))
print(collect_production(b))
print(collect_production(a))`;
  s.run(1, script);
  s.advance(700);
  expect(s.primary.diagnostics).toEqual([]);
  const [a, bJob] = b.jobs();
  expect(Math.abs(a!.started! - bJob!.started!)).toBeLessThan(20);
  expect([a!.state, bJob!.state]).toEqual(['COMPLETED', 'COMPLETED']);
  expect(s.world.state.inv.items.filter((item) => item.def === 'bone_sword')).toHaveLength(1);
  expect(s.world.state.bag.minor_health).toBe(1);
  expect(b.state?.energyUsed).toBe(3);
});

it('conserva lotes aguardando saída ao restaurar', () => {
  const s = camp();
  const b = s.world.base;
  b.build('Headquarters', 1, 1);
  s.activateBase();
  s.advance(300);
  const refinery = b.build('Refinery', 3, 1)!;
  s.advance(350);
  const first = b.enqueue(refinery, 'concentrated_gel', 6)!;
  const next = b.enqueue(refinery, 'concentrated_gel', 6)!;
  const start = s.world.state.tick;
  s.advance(1500);
  expect(b.job(first)?.state).toBe('READY');
  expect(b.job(next)?.state).toBe('WAITING_OUTPUT');
  expect(s.world.state.tick - start).toBe(961);
  const saved = save(s);
  if (!saved.ok) throw new Error(saved.error);
  const r = new GuildSession(saved.save.world);
  r.activateBase();
  expect(r.world.base.claim(first)).toBe(true);
  r.advance(300);
  expect(r.world.base.claim(next)).toBe(true);
  expect(r.world.base.claim(next)).toBe(false);
  expect(r.world.base.material('gel')).toBe(12);
});

function installed(...types: FacilityId[]) {
  const s = camp();
  const b = s.world.base;
  b.build('Headquarters', 1, 1);
  s.activateBase();
  s.advance(400);
  expect(b.expand()).toBe(true);
  const ids = types.map((type, i) => b.build(type, 1 + (i % 2) * 3, 3 + Math.floor(i / 2) * 2)!);
  expect(ids.every((id) => id > 0)).toBe(true);
  s.advance(1000);
  return { s, b, ids };
}

it('ordena a disputa industrial por energia, preserva piso e retoma após um depósito', () => {
  const {
    s,
    b,
    ids: [tower, a, c],
  } = installed('ArcaneTower', 'Alchemist', 'Alchemist');
  expect(s.world.capacity('energy')).toBeGreaterThan(200);
  s.world.state.energy = 2;
  expect(b.energyReserve(1)).toBe(true);
  expect(b.prioritize(c!, 3)).toBe(true);
  const first = b.enqueue(a!, 'minor_health', 1)!;
  const second = b.enqueue(c!, 'minor_health', 1)!;
  s.advance(15);
  expect(b.job(first)?.state).toBe('WAITING_ENERGY');
  expect(b.job(second)?.state).toBe('RUNNING');
  expect(s.world.state.energy).toBe(1);
  const power = b.enqueue(tower!, 'arcane_charge', 1)!;
  s.advance(800);
  expect(b.claim(power)).toBe(true);
  expect(s.world.state.energy).toBe(9);
  s.advance(60);
  expect(b.job(first)?.state).toBe('READY');
  expect(s.world.state.energy).toBe(8);
});

it('recupera o próprio aventureiro no santuário e cobra uma vaga de treino', () => {
  const {
    s,
    b,
    ids: [academy, sanctuary],
  } = installed('Academy', 'Sanctuary');
  s.world.state.hero.hp = 20;
  s.world.state.water = 3;
  expect(b.recover(sanctuary!).ok).toBe(true);
  expect(s.world.state.hero.hp).toBeGreaterThan(20);
  expect(b.recover(sanctuary!).ok).toBe(false);
  expect(b.train(academy!, 'Slime').ok).toBe(true);
  expect(s.world.state.training.active).toBe(true);
  expect(b.recover(sanctuary!).ok).toBe(false);
  expect(s.world.state.water).toBe(2);
});

it('rejeita preço obsoleto e orçamento excedido, preserva mercado no save e repõe no relógio', () => {
  const { s, b } = installed('Market', 'Treasury');
  const q = b.quote('bones', 20, 'buy')!;
  expect(q).toBeGreaterThan(0);
  expect(b.budget('expedições', q)).toBe(true);
  expect(b.trade('bones', 20, 'buy', q - 1)).toBeNull();
  const cash = s.world.state.coins;
  expect(b.trade('bones', 20, 'buy', q, 'expedições')).toBe(q);
  expect(b.trade('bones', 1, 'buy', q, 'expedições')).toBeNull();
  const sale = b.trade('bones', 5, 'sell', 0)!;
  expect(sale).toBeLessThan(q);
  expect(s.world.state.coins).toBe(cash - q + sale + 8);
  const stock = b.state!.market!.stock.bones;
  const restored = save(s);
  if (!restored.ok) throw new Error(restored.error);
  const loaded = new GuildSession(restored.save.world);
  expect(loaded.world.base.state?.market?.stock.bones).toBe(stock);
  loaded.activateBase();
  loaded.advance(1_000);
  expect(loaded.world.base.state?.market?.stock.bones).toBeGreaterThan(stock);
});

it('escoa excedentes comerciais gradualmente e libera espaço para vendas', () => {
  const { s, b } = installed('Market');
  const reference = MARKET_GOODS.jelly.reference;
  for (let i = 0; i < (reference * 2 - reference) / 30; i++) {
    expect(b.trade('jelly', 30, 'sell', 0)).not.toBeNull();
  }
  expect(b.quote('jelly', 1, 'sell')).toBeNull();
  const due = b.state!.market!.due;
  s.advance(due - s.world.state.tick - 1);
  expect(b.quote('jelly', 1, 'sell')).toBeNull();
  s.advance(1);
  expect(b.state!.market!.stock.jelly).toBe(reference * 2 - MARKET_GOODS.jelly.restock);
  expect(b.quote('jelly', 1, 'sell')).not.toBeNull();
});

it('preserva a margem contra arbitragem em todos os estoques de cada bem', () => {
  for (const id of Object.keys(MARKET_GOODS) as (keyof typeof MARKET_GOODS)[]) {
    const max = MARKET_GOODS[id].reference * 2;
    const prices = Array.from({ length: max + 1 }, (_, stock) => ({
      buy: marketPrice(id, stock, 'buy'),
      sell: marketPrice(id, stock, 'sell'),
    }));
    expect(Math.max(...prices.map((p) => p.sell))).toBeLessThan(Math.min(...prices.map((p) => p.buy)));
  }
});

it('protege 30 unidades sob disputa de 32 atores e limita ordens simultâneas', () => {
  const {
    s,
    b,
    ids: [one, two, three],
  } = installed('Refinery', 'Refinery', 'Refinery');
  s.world.state.coins = 15_000;
  s.world.state.jelly = 2000;
  s.world.state.bones = 200;
  s.world.state.crystals = 200;
  for (let id = 2; id <= 32; id++) expect(s.recruit(`Agente ${id}`)).toBe(true);
  s.world.state.jelly = 30;
  const before = s.world.state.eco.ledger.consumed.jelly;
  const sites = [one, two, three];
  for (let id = 1; id <= 32; id++) {
    s.run(id, `enqueue_production(${sites[(id - 1) % 3]}, IndustrialRecipe.ConcentratedGel, 1)\nwait(500)`);
  }
  s.advance(700);
  expect(s.world.state.jelly).toBe(0);
  expect(s.world.state.eco.ledger.consumed.jelly - before).toBe(30);
  expect(b.jobs().filter((job) => job.state === 'READY')).toHaveLength(5);
  expect(b.jobs().length).toBeLessThan(32);
  expect(b.jobs().some((job) => job.state === 'WAITING_RESOURCES')).toBe(true);
});

it('refaz a agenda de um lote em andamento, preserva o débito e rejeita cancelamento após a conclusão', () => {
  const {
    s,
    b,
    ids: [refinery],
  } = installed('Refinery');
  const before = s.world.state.jelly;
  const cancelled = b.enqueue(refinery!, 'concentrated_gel', 1)!;
  expect(b.cancel(cancelled)).toBe(true);
  expect(s.world.state.jelly).toBe(before);
  const id = b.enqueue(refinery!, 'concentrated_gel', 2)!;
  s.advance(20);
  expect(b.job(id)?.state).toBe('RUNNING');
  const stored = save(s);
  if (!stored.ok) throw new Error(stored.error);
  const snapshots = [1, 13].map((chunk) => {
    const restored = new GuildSession(stored.save.world);
    const due = restored.world.base.job(id)!.due!;
    restored.activateBase();
    while (restored.world.state.tick < due)
      restored.advance(Math.min(chunk, due - restored.world.state.tick));
    expect(restored.world.base.cancel(id)).toBe(false);
    expect(restored.world.base.claim(id)).toBe(true);
    expect(restored.world.state.jelly).toBe(before - 12);
    return restored.world.state;
  });
  expect(snapshots[0]).toEqual(snapshots[1]);
});

it('abandono do autor preserva a ordem da instalação e limita compradores simultâneos', () => {
  const {
    s,
    b,
    ids: [refinery],
  } = installed('Refinery', 'Market');
  for (let id = 2; id <= 4; id++) expect(s.recruit(`Agente ${id}`)).toBe(true);
  const next = b.state!.nextId;
  s.run(1, `enqueue_production(${refinery}, IndustrialRecipe.ConcentratedGel, 1)\nprint(1 / 0)`);
  for (let id = 2; id <= 4; id++) s.run(id, 'market_buy(Resource.Bones, 30, 1000)\nwait(100)');
  s.advance(140);
  expect(s.primary.runState).toBe('ERROR');
  expect(b.job(next)?.state).toBe('READY');
  expect(b.state!.market!.stock.bones).toBe(10);
  expect(b.state!.market!.history.filter((trade) => trade.side === 'buy')).toHaveLength(2);
});
