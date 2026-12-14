import { RESOURCE_IDS, type Cost, type EnemyId, type ResourceId } from './creatures';
import {
  BASE_LIMITS,
  BASE_SIZES,
  baseTerrain,
  facilityDef,
  footprint,
  type FacilityId,
  type Material,
  type MaterialCost,
} from './facilities';
import type { ActionResult, World } from './world';
import { industryRecipe, type IndustryRecipe } from './industryCatalog';
import { MAX_ITEMS } from './equipment';
import { itemDef } from './recipes';
import type { Stock } from './creatures';
import { encounterDef } from './encounters';
import {
  MARKET_GOODS,
  MARKET_IDS,
  TRADE_BATCH,
  TRADE_INTERVAL,
  marketPrice,
  newMarket,
  type MarketGood,
  type MarketState,
} from './market';

export interface Facility {
  id: number;
  type: FacilityId;
  x: number;
  y: number;
  rotated: boolean;
  level: number;
  started: number;
  due: number;
  paused: boolean;
  priority: number;
  energyLimit?: number;
  visits?: number[];
}

export interface BaseState {
  size: (typeof BASE_SIZES)[number];
  nextId: number;
  revision: number;
  facilities: Facility[];
  materials: MaterialCost;
  jobs?: ProductionJob[];
  reviewAt?: number;
  energyUsed?: number;
  energyReserve?: number;
  materialLimits?: MaterialCost;
  market?: MarketState;
  budgets?: { name: string; limit: number; used: number }[];
}

export const JOB_STATES = [
  'QUEUED',
  'WAITING_RESOURCES',
  'WAITING_ENERGY',
  'RUNNING',
  'WAITING_OUTPUT',
  'READY',
  'COMPLETED',
  'CANCELLED',
] as const;
export type JobState = (typeof JOB_STATES)[number];
export interface ProductionJob {
  id: number;
  site: number;
  recipe: string;
  count: number;
  actor: number;
  priority: number;
  state: JobState;
  created: number;
  started: number | null;
  due: number | null;
  blockedSince?: number;
  blockedTicks?: number;
}

const blank = (): BaseState => ({
  size: BASE_SIZES[0],
  nextId: 1,
  revision: 0,
  facilities: [],
  materials: {},
});

export class BaseSystem {
  private cachedDue: number | undefined;
  constructor(private readonly world: World) {}

  get state(): BaseState | undefined {
    return this.world.state.base;
  }
  get size(): number {
    return this.state?.size ?? BASE_SIZES[0];
  }
  get tick(): number {
    return this.world.state.tick;
  }

  facility(id: number): Facility | undefined {
    return this.state?.facilities.find((site) => site.id === id);
  }

  available(type: FacilityId): Facility | undefined {
    return this.state?.facilities.find((site) => site.type === type && !site.due && !site.paused);
  }

  update(kind: string, id?: number) {
    this.cachedDue = undefined;
    if (this.state) this.state.revision++;
    this.world.emit({ type: 'BASE_CHANGED', tick: this.tick, kind, ...(id === undefined ? {} : { id }) });
  }

  private fits(type: FacilityId, x: number, y: number, rotated: boolean, ignore?: number): boolean {
    const [wide, high] = footprint(type, rotated);
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x + wide > this.size ||
      y + high > this.size
    )
      return false;
    for (let row = y; row < y + high; row++)
      for (let column = x; column < x + wide; column++)
        if (baseTerrain(column, row) !== 'stone') return false;
    return !(
      this.state?.facilities.some((site) => {
        if (site.id === ignore) return false;
        const [w, h] = footprint(site.type, site.rotated);
        return site.x < x + wide && x < site.x + w && site.y < y + high && y < site.y + h;
      }) ?? false
    );
  }

  material(id: Material): number {
    return this.state?.materials[id] ?? 0;
  }

  installedLevels(kind: FacilityId): number {
    return this.state?.facilities.reduce((sum, site) => sum + (kind === site.type ? site.level : 0), 0) ?? 0;
  }

  materialCapacity(id: Material): number {
    const capacity = 24 + this.installedLevels('Warehouse') * 18;
    return Math.min(capacity, this.state?.materialLimits?.[id] ?? capacity);
  }

  setMaterialLimit(id: Material, value: number): boolean {
    const state = this.state;
    if (
      !state ||
      !this.available('Warehouse') ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > 24 + this.installedLevels('Warehouse') * 18 ||
      value < this.material(id)
    )
      return false;
    (state.materialLimits ??= {})[id] = value;
    this.update('stock_limit');
    return true;
  }

  prioritize(id: number, priority: number): boolean {
    const site = this.facility(id);
    if (!site || !Number.isInteger(priority) || Math.abs(priority) > 9) return false;
    site.priority = priority;
    this.wake();
    this.update('facility_priority', id);
    return true;
  }

  pause(id: number, paused: boolean): boolean {
    const site = this.facility(id);
    if (!site || !site.level || site.paused === paused) return false;
    site.paused = paused;
    this.wake();
    this.update(paused ? 'paused' : 'resumed', id);
    return true;
  }

  energyReserve(value: number): boolean {
    if (
      !this.state ||
      !this.available('ArcaneTower') ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > this.world.capacity('energy')
    )
      return false;
    this.state.energyReserve = value;
    this.wake();
    this.update('energy_reserve');
    return true;
  }

  energyLimit(id: number, value: number): boolean {
    const site = this.facility(id);
    if (!site || !Number.isInteger(value) || value < 0 || value > 1000) return false;
    site.energyLimit = value;
    this.wake();
    this.update('energy_limit', id);
    return true;
  }

  energyDemand(): number {
    return this.jobs().reduce(
      (sum, job) =>
        sum +
        (['QUEUED', 'WAITING_RESOURCES', 'WAITING_ENERGY'].includes(job.state)
          ? industryRecipe(job.recipe)!.energy * job.count
          : 0),
      0,
    );
  }

  energySupply(): number {
    return Math.max(
      0,
      this.world.stock('energy') -
        this.world.guildServices.reserved('energy') -
        (this.state?.energyReserve ?? 0),
    );
  }

  private service(id: number, type: FacilityId): Facility | undefined {
    const site = this.facility(id);
    const w = this.world.state;
    if (
      site?.type !== type ||
      !site.level ||
      site.due ||
      site.paused ||
      w.dun.active ||
      w.enc?.active ||
      w.training.active ||
      w.hero.hp <= 0
    )
      return undefined;
    if ((site.visits?.filter((until) => until > this.tick).length ?? 0) >= site.level) return undefined;
    return site;
  }

  private visit(site: Facility, kind: string, ticks: number): ActionResult {
    site.visits = [...(site.visits?.filter((until) => until > this.tick) ?? []), this.tick + ticks];
    this.update(kind, site.id);
    return { ok: true, ticks };
  }

  research(id: number, technology: string): ActionResult {
    const site = this.service(id, 'Library');
    if (!site || !this.world.buy(technology).ok) return { ok: false, ticks: 1 };
    return this.visit(site, 'research', 35);
  }

  train(id: number, enemy: EnemyId): ActionResult {
    const site = this.service(id, 'Academy');
    if (!site || this.world.trainingBlock(enemy) || !this.world.spend({ coins: 4 }))
      return { ok: false, ticks: 1 };
    const action = this.world.enterTraining(enemy);
    if (action.ok) this.world.baseObjective('base_training');
    return action.ok ? this.visit(site, 'training', Math.max(35, action.ticks)) : action;
  }

  recover(id: number): ActionResult {
    const site = this.service(id, 'Sanctuary');
    const w = this.world;
    if (!site || !w.has('rest') || !w.spend({ coins: 4, water: 1 })) return { ok: false, ticks: 1 };
    const action = w.rest();
    w.heal(12 * site.level);
    w.restoreMana(8 * site.level);
    return this.visit(site, 'recovery', Math.max(100, action.ticks));
  }

  prepareExpedition(id: number, kind: string, supplies: number): number | null {
    const site = this.service(id, 'ExpeditionHall');
    const w = this.world;
    if (
      !site ||
      !w.guildServices.state ||
      (!['crypt', 'crystal', 'maze'].includes(kind) && !w.has(encounterDef(kind)?.tech ?? ''))
    )
      return null;
    const task = w.guildServices.enqueue('expedições', {
      kind: 'dict',
      items: [
        ['destino', kind],
        ['poções', supplies],
      ],
    });
    if (task !== null) {
      this.visit(site, 'expedition_plan', 25);
      w.baseObjective('base_expedition');
    }
    return task;
  }

  travel(id: number, kind: 'dungeon' | 'encounter', target: string): ActionResult {
    const site = this.service(id, 'Portal');
    const w = this.world;
    if (!site) return { ok: false, ticks: 1 };
    const result = kind === 'dungeon' ? w.dunSys.enter(target) : w.encSys.enter(target);
    return result.ok ? this.visit(site, 'portal', Math.max(1, result.ticks - site.level * 2)) : result;
  }

  equipment(
    id: number,
    uid: number,
    task: 'upgrade' | 'recycle' | 'enchant',
    enchant?: string,
  ): ActionResult {
    const site = this.service(id, task === 'enchant' ? 'RuneWorkshop' : 'Blacksmith');
    if (!site) return { ok: false, ticks: 1 };
    const w = this.world;
    const result =
      task === 'upgrade'
        ? w.upgradeItem(uid)
        : task === 'recycle'
          ? w.recycleItem(uid)
          : w.enchantItem(uid, enchant ?? '');
    return result.ok
      ? this.visit(site, task, Math.max(1, Math.ceil(result.ticks / (1 + site.level * 0.1))))
      : result;
  }

  budget(name: string, limit: number): boolean {
    const state = this.state;
    if (
      !state ||
      !this.available('Treasury') ||
      name.length < 1 ||
      name.length > 32 ||
      !Number.isSafeInteger(limit) ||
      limit < 0 ||
      limit > this.world.stock('coins')
    )
      return false;
    const budgets = (state.budgets ??= []);
    const existing = budgets.find((b) => b.name === name);
    if (existing) {
      if (existing.used > limit) return false;
      existing.limit = limit;
    } else if (budgets.length < 12) budgets.push({ name, limit, used: 0 });
    else return false;
    this.update('budget');
    return true;
  }

  quote(good: MarketGood, count: number, side: 'buy' | 'sell'): number | null {
    const market = this.state?.market;
    if (
      this.world.state.endgame &&
      (this.world.endgame.event?.type === 'embargo' || this.world.endgame.hasRule('closed_market'))
    )
      return null;
    if (!market || !this.available('Market') || !Number.isInteger(count) || count < 1 || count > TRADE_BATCH)
      return null;
    const stock = market.stock[good];
    const direction = side === 'buy' ? -1 : 1;
    if (stock + direction * count < 0 || stock + direction * count > MARKET_GOODS[good].reference * 2)
      return null;
    let total = 0;
    for (let i = 0; i < count; i++) total += marketPrice(good, stock + direction * i, side);
    if (this.world.endgame.event?.type === 'trade_shift')
      total = side === 'sell' ? Math.floor((total * 3) / 4) : Math.ceil((total * 5) / 4);
    return total;
  }

  trade(
    good: MarketGood,
    count: number,
    side: 'buy' | 'sell',
    limit: number,
    budget?: string,
  ): number | null {
    const state = this.state;
    const quote = this.quote(good, count, side);
    const w = this.world;
    if (!state?.market || quote === null || !Number.isSafeInteger(limit) || limit < 0) return null;
    if (side === 'buy') {
      const b = budget === undefined ? undefined : state.budgets?.find((entry) => entry.name === budget);
      if (
        quote > limit ||
        w.stock(good) + count > w.capacity(good) ||
        (budget !== undefined && (!this.available('Treasury') || !b || b.used + quote > b.limit)) ||
        !w.spend({ coins: quote })
      )
        return null;
      w.deposit(good, count);
      if (b) b.used += quote;
      state.market.stock[good] -= count;
    } else {
      if (quote < limit || !w.spend({ [good]: count })) return null;
      w.deposit('coins', quote);
      state.market.stock[good] += count;
    }
    const { market } = state;
    if (market.due <= this.tick) market.due = this.tick + TRADE_INTERVAL;
    if (market.history.length >= BASE_LIMITS.history) market.history.shift();
    market.history.push({
      tick: this.tick,
      actor: w.adventurerId,
      resource: good,
      count,
      coins: quote,
      side,
    });
    w.baseObjective(side === 'buy' ? 'base_market_buy' : 'base_market_sell');
    this.update('trade');
    return quote;
  }

  jobs(id?: number): ProductionJob[] {
    const records = this.state?.jobs ?? [];
    return id === undefined ? records : records.filter((job) => job.site === id);
  }

  job(id: number): ProductionJob | undefined {
    return this.jobs().find((job) => job.id === id);
  }

  wake() {
    const state = this.state;
    if (!state?.jobs?.some((job) => job.state === 'QUEUED' || job.state.startsWith('WAITING'))) return;
    state.reviewAt = Math.min(state.reviewAt ?? Infinity, this.tick + 1);
    this.cachedDue = undefined;
  }

  queueCapacity(site: Facility): number {
    return (facilityDef(site.type)?.capacity ?? 0) * 3 + (site.level - 1) * 2;
  }

  outputCapacity(site: Facility): number {
    return 4 + site.level * 2 + this.installedLevels('Warehouse') * 4;
  }

  private terminal(job: ProductionJob): boolean {
    return job.state === 'CANCELLED' || job.state === 'COMPLETED';
  }

  private occupied(id: number): boolean {
    return this.jobs(id).some((job) => !this.terminal(job));
  }

  canEnqueue(id: number, key: string, count: number): boolean {
    const site = this.facility(id);
    const r = industryRecipe(key);
    return (
      !!site &&
      !site.due &&
      site.level > 0 &&
      !!r &&
      r.facility === site.type &&
      this.world.has(r.tech) &&
      (!r.unlock || this.world.state.encMeta.recipes.includes(r.unlock)) &&
      Number.isSafeInteger(count) &&
      count > 0 &&
      count <= Math.min(r.maxBatch, this.outputCapacity(site)) &&
      this.jobs(id).filter((job) => !this.terminal(job)).length < this.queueCapacity(site) &&
      (this.jobs().length < BASE_LIMITS.jobs || this.jobs().some((job) => this.terminal(job)))
    );
  }

  enqueue(site: number, recipe: string, count: number, priority = 0): number | null {
    if (!this.canEnqueue(site, recipe, count) || !Number.isInteger(priority) || Math.abs(priority) > 9)
      return null;
    const state = this.state!;
    const jobs = (state.jobs ??= []);
    if (jobs.length >= BASE_LIMITS.jobs)
      jobs.splice(
        jobs.findIndex((job) => this.terminal(job)),
        1,
      );
    const id = state.nextId++;
    jobs.push({
      id,
      site,
      recipe,
      count,
      actor: this.world.adventurerId,
      priority,
      state: 'QUEUED',
      created: this.tick,
      started: null,
      due: null,
    });
    this.wake();
    this.update('enqueued', id);
    return id;
  }

  private owns(job: ProductionJob): boolean {
    return job.actor === this.world.adventurerId;
  }

  prioritizeJob(id: number, priority: number): boolean {
    const job = this.job(id);
    if (
      !job ||
      !this.owns(job) ||
      !Number.isInteger(priority) ||
      Math.abs(priority) > 9 ||
      !['QUEUED', 'WAITING_RESOURCES', 'WAITING_ENERGY'].includes(job.state)
    )
      return false;
    job.priority = priority;
    this.wake();
    this.update('job_priority', id);
    return true;
  }

  cancel(id: number): boolean {
    const job = this.job(id);
    if (!job || !this.owns(job) || this.terminal(job) || job.state === 'READY') return false;
    job.state = 'CANCELLED';
    job.due = null;
    this.wake();
    this.update('cancelled', id);
    return true;
  }

  private batchCost(recipe: IndustryRecipe, count: number): [Cost, MaterialCost] {
    const extra = this.world.endgame.event?.type === 'scarcity' ? 1.5 : 1;
    const cost = Object.fromEntries(
      Object.entries(recipe.cost).map(([key, n]) => [key, Math.ceil(n * count * extra)]),
    );
    const material = Object.fromEntries(
      Object.entries(recipe.material ?? {}).map(([key, n]) => [key, n * count]),
    );
    return [cost, material];
  }

  claim(id: number): boolean {
    const job = this.job(id);
    if (!job || job.state !== 'READY') return false;
    const recipe = industryRecipe(job.recipe)!;
    const { out } = recipe;
    const w = this.world;
    const n = job.count;
    if (out.kind === 'gear') {
      if (!this.owns(job) || w.state.inv.items.length + n > MAX_ITEMS) return false;
      for (let i = 0; i < n; i++) w.grantItem(out.def);
    } else if (out.kind === 'item') {
      if (!this.owns(job) || w.itemCount(out.id) + n > itemDef(out.id)!.cap) return false;
      w.state.bag = { ...w.state.bag, [out.id]: w.itemCount(out.id) + n };
    } else if (out.kind === 'resource') {
      const units = out.units * n;
      if (w.stock(out.id) + units > w.capacity(out.id)) return false;
      w.deposit(out.id, units);
    } else {
      const balance = this.material(out.id) + out.units * n;
      if (balance > this.materialCapacity(out.id)) return false;
      this.state!.materials[out.id] = balance;
    }
    job.state = 'COMPLETED';
    w.baseObjective('base_completed_work');
    if (n >= 5) w.baseObjective('base_batch_five');
    if (out.kind === 'gear') w.baseObjective('base_gear');
    if (out.kind === 'item') w.baseObjective('base_potions');
    if (out.kind === 'material') w.baseObjective('base_refined');
    if (job.recipe === 'refined_crystal') w.baseObjective('base_three_stages');
    this.wake();
    this.update('collected', id);
    return true;
  }

  progress(job: ProductionJob): number {
    if (job.state === 'READY' || job.state === 'WAITING_OUTPUT' || job.state === 'COMPLETED') return 100;
    if (job.state !== 'RUNNING' || job.started === null || job.due === null) return 0;
    return Math.floor(((this.tick - job.started) * 100) / (job.due - job.started));
  }

  canPay(cost: Cost, refined: MaterialCost = {}): boolean {
    return (
      this.world.canAfford(cost) &&
      Object.entries(refined).every(([id, count]) => this.material(id as Material) >= count)
    );
  }

  pay(cost: Cost, refined: MaterialCost = {}): boolean {
    if (!this.canPay(cost, refined) || !this.world.spend(cost)) return false;
    for (const [key, count] of Object.entries(refined)) {
      const id = key as Material;
      this.state!.materials[id] = this.material(id) - count;
    }
    return true;
  }

  buildBlock(type: FacilityId, x: number, y: number, rotated = false): string | null {
    const def = facilityDef(type);
    if (!def || !this.world.has(def.tech) || !this.world.has('base_construction'))
      return 'Conhecimento indisponível';
    if (type !== 'Headquarters' && !this.available('Headquarters'))
      return 'Construa o Quartel-general primeiro';
    if (type === 'Headquarters' && this.state?.facilities.some((site) => site.type === type))
      return 'Já existe um Quartel-general';
    if ((this.state?.facilities.length ?? 0) >= BASE_LIMITS.facilities) return 'Limite de instalações';
    if (!this.fits(type, x, y, rotated)) return 'Área ocupada ou fora da base';
    if (!this.canPay(def.cost, def.refined)) return 'Material insuficiente';
    return null;
  }

  build(type: FacilityId, x: number, y: number, rotated = false): number | null {
    if (this.buildBlock(type, x, y, rotated)) return null;
    const def = facilityDef(type)!;
    if (!this.pay(def.cost, def.refined)) return null;
    const state = (this.world.state.base ??= blank());
    const id = state.nextId++;
    state.facilities.push({
      id,
      type,
      x,
      y,
      rotated,
      level: 0,
      started: this.tick,
      due: this.tick + def.ticks,
      paused: false,
      priority: 0,
    });
    this.update('construction', id);
    return id;
  }

  upgradeCost(site: Facility): Cost {
    const base = facilityDef(site.type)!.cost;
    return Object.fromEntries(
      Object.entries(base).map(([k, v]) => [k, Math.ceil(v * (0.6 + 0.3 * site.level))]),
    );
  }

  canUpgrade(id: number): boolean {
    const site = this.facility(id);
    return (
      !!site &&
      !site.due &&
      !this.occupied(id) &&
      site.level < facilityDef(site.type)!.maxLevel &&
      this.canPay(this.upgradeCost(site), site.level >= 2 ? { gel: site.level } : {})
    );
  }

  upgrade(id: number): boolean {
    if (!this.canUpgrade(id)) return false;
    const site = this.facility(id)!;
    if (!this.pay(this.upgradeCost(site), site.level >= 2 ? { gel: site.level } : {})) return false;
    site.started = this.tick;
    site.due = this.tick + Math.ceil(facilityDef(site.type)!.ticks * 0.75);
    this.update('upgrade', id);
    return true;
  }

  move(id: number, x: number, y: number, rotated = false): boolean {
    const site = this.facility(id);
    if (
      !site ||
      site.due ||
      this.occupied(id) ||
      (site.x === x && site.y === y && site.rotated === rotated) ||
      !this.fits(site.type, x, y, rotated, id) ||
      !this.world.spend({ coins: 5 })
    )
      return false;
    Object.assign(site, { x, y, rotated });
    this.update('relocated', id);
    return true;
  }

  dismantle(id: number): boolean {
    const state = this.state;
    const site = this.facility(id);
    if (!state || !site || site.due || this.occupied(id) || site.type === 'Headquarters') return false;
    state.facilities = state.facilities.filter((item) => item !== site);
    const def = facilityDef(site.type)!;
    for (const [key, count] of Object.entries(def.cost))
      if (RESOURCE_IDS.includes(key as ResourceId))
        this.world.deposit(key as ResourceId, Math.floor(count * 0.4));
    this.world.recomputeCaps();
    this.update('dismantled', id);
    return true;
  }

  expand(): boolean {
    const state = this.state;
    const headquarters = this.available('Headquarters');
    if (!state || !headquarters) return false;
    const position = BASE_SIZES.findIndex((size) => size === state.size);
    const next = BASE_SIZES[position + 1];
    if (
      !next ||
      headquarters.level <= position ||
      !this.pay({ coins: next * 14, jelly: next * 4 }, position ? { gel: position * 6 } : {})
    )
      return false;
    state.size = next;
    this.world.baseObjective('base_expanded');
    this.update('expanded');
    return true;
  }

  nextDue(): number {
    if (this.cachedDue !== undefined) return this.cachedDue;
    let due = this.state?.reviewAt ?? Infinity;
    for (const site of this.state?.facilities ?? []) {
      if (site.due) due = Math.min(due, site.due);
    }
    for (const job of this.jobs())
      if (job.state === 'RUNNING' && job.due !== null) due = Math.min(due, job.due);
    const market = this.state?.market;
    if (
      market &&
      this.available('Market') &&
      MARKET_IDS.some((id) => market.stock[id] !== MARKET_GOODS[id].reference)
    )
      due = Math.min(due, market.due);
    this.cachedDue = due;
    return due;
  }

  advance() {
    const state = this.state;
    if (!state) return;
    this.cachedDue = undefined;
    delete state.reviewAt;
    for (const site of state.facilities) {
      if (!site.due || site.due > this.tick) continue;
      site.due = 0;
      site.level++;
      this.world.baseObjective('base_first_building');
      if (site.type === 'Warehouse' || site.type === 'ArcaneTower') this.world.recomputeCaps();
      if (site.type === 'Market') state.market ??= newMarket(this.tick);
      this.update('facility_ready', site.id);
    }
    for (const job of this.jobs()) {
      if (job.state === 'RUNNING' && job.due !== null && job.due <= this.tick) {
        job.due = null;
        job.state = 'WAITING_OUTPUT';
        job.blockedSince = this.tick;
      }
    }
    const sites = state.facilities
      .filter((site) => !site.due)
      .sort((a, b) => b.priority - a.priority || a.id - b.id);
    for (const site of sites) this.processFacility(site);
    const market = state.market;
    if (market && this.available('Market') && market.due <= this.tick) {
      for (const id of MARKET_IDS) {
        const { reference, restock } = MARKET_GOODS[id];
        const difference = reference - market.stock[id];
        market.stock[id] += Math.sign(difference) * Math.min(restock, Math.abs(difference));
      }
      market.due = this.tick + TRADE_INTERVAL;
      this.update('restocked');
    }
  }

  private processFacility(site: Facility) {
    const state = this.state!;
    const jobs = this.jobs(site.id);
    let used = jobs.reduce((n, job) => n + (job.state === 'READY' ? job.count : 0), 0);
    for (const job of jobs) {
      if (job.state !== 'WAITING_OUTPUT' || used + job.count > this.outputCapacity(site)) continue;
      used += job.count;
      job.state = 'READY';
      job.blockedTicks = this.tick - (job.blockedSince ?? this.tick);
      if (job.blockedTicks > 0) this.world.baseObjective('base_unblocked_output');
      this.update('output_ready', job.id);
    }
    if (site.paused) return;
    let active = jobs.filter((job) => job.state === 'RUNNING' || job.state === 'WAITING_OUTPUT').length;
    const slots = 1 + Math.floor((site.level - 1) / 2);
    const candidates = jobs
      .filter((job) => ['QUEUED', 'WAITING_RESOURCES', 'WAITING_ENERGY'].includes(job.state))
      .sort((a, b) => b.priority - a.priority || a.id - b.id);
    for (const job of candidates) {
      if (active >= slots) break;
      const r = industryRecipe(job.recipe)!;
      const [cost, material] = this.batchCost(r, job.count);
      const energy = r.energy
        ? Math.max(1, Math.ceil(r.energy * job.count * (1 - (site.level - 1) * 0.07)))
        : 0;
      if (!this.canPay(cost, material)) {
        this.setWaiting(job, 'WAITING_RESOURCES');
        continue;
      }
      const total = { ...cost, energy: (cost.energy ?? 0) + energy } satisfies Partial<Stock>;
      if (
        energy > (site.energyLimit ?? Infinity) ||
        energy > this.energySupply() ||
        !this.pay(total, material)
      ) {
        this.setWaiting(job, 'WAITING_ENERGY');
        continue;
      }
      state.energyUsed = (state.energyUsed ?? 0) + energy;
      if (energy) this.world.baseObjective('base_energy_used');
      job.state = 'RUNNING';
      job.started = this.tick;
      const slow = this.world.endgame.event?.type === 'industrial_stop' ? 1.5 : 1;
      job.due = this.tick + Math.ceil((r.ticks * job.count * slow) / (1 + (site.level - 1) * 0.18));
      active++;
      this.update('started', job.id);
    }
  }

  private setWaiting(job: ProductionJob, state: JobState) {
    if (job.state === state) return;
    job.state = state;
    this.update(state, job.id);
  }
}
