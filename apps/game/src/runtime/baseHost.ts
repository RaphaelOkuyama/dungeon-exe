import {
  FACILITY_IDS,
  MATERIALS,
  MARKET_IDS,
  ENEMY_IDS,
  facilityDef,
  industryConstant,
  industryRecipe,
  windowStat,
  WINDOW_TICKS,
  enchantByConstant,
  encounterByConstant,
  techFromConstant,
  type EnemyId,
  type FacilityId,
  type Material,
  type MarketGood,
  type ResourceId,
  type World,
} from '@dungeon/engine';
import { HostError, PyEnum, PyList, PyTuple, type HostReply, type Value } from '@dungeon/scripting';

export const BASE_ARITIES: [string, [number, number]][] = [
  ['get_base_width', [0, 0]],
  ['get_base_height', [0, 0]],
  ['get_facilities', [0, 0]],
  ['can_build', [3, 4]],
  ['build', [3, 4]],
  ['get_facility_type', [1, 1]],
  ['get_facility_level', [1, 1]],
  ['get_facility_state', [1, 1]],
  ['can_upgrade_facility', [1, 1]],
  ['upgrade_facility', [1, 1]],
  ['move_facility', [3, 4]],
  ['dismantle_facility', [1, 1]],
  ['expand_base', [0, 0]],
  ['get_build_cost', [1, 1]],
  ['get_production_queue', [1, 1]],
  ['get_queue_capacity', [1, 1]],
  ['can_enqueue_production', [3, 3]],
  ['enqueue_production', [3, 4]],
  ['get_job_state', [1, 1]],
  ['get_job_progress', [1, 1]],
  ['set_job_priority', [2, 2]],
  ['cancel_job', [1, 1]],
  ['collect_production', [1, 1]],
  ['get_industrial_cost', [1, 1]],
  ['get_material_stock', [1, 1]],
  ['get_material_capacity', [1, 1]],
  ['set_material_limit', [2, 2]],
  ['set_facility_priority', [2, 2]],
  ['pause_facility', [1, 1]],
  ['resume_facility', [1, 1]],
  ['get_production_rate', [1, 1]],
  ['get_consumption_rate', [1, 1]],
  ['get_energy_supply', [0, 0]],
  ['get_energy_demand', [0, 0]],
  ['set_industrial_reserve', [1, 1]],
  ['set_facility_energy_limit', [2, 2]],
  ['research_at', [2, 2]],
  ['train_at', [2, 2]],
  ['recover_at', [1, 1]],
  ['prepare_expedition', [3, 3]],
  ['travel_from_base', [2, 2]],
  ['workshop_upgrade', [2, 2]],
  ['workshop_recycle', [2, 2]],
  ['workshop_enchant', [3, 3]],
  ['get_market_stock', [1, 1]],
  ['get_buy_price', [1, 2]],
  ['get_sell_price', [1, 2]],
  ['market_buy', [3, 4]],
  ['market_sell', [3, 3]],
  ['set_budget', [2, 2]],
  ['get_budget', [1, 1]],
  ['reserve_budget', [3, 3]],
];

export function baseCall(
  world: World,
  name: string,
  args: Value[],
  resource: (value: Value) => ResourceId,
): HostReply | undefined {
  const base = world.base;
  const result = (value: Value, ticks = 1): HostReply => ({ value, ticks });
  const integer = (n: Value | undefined, min = 0, max = Number.MAX_SAFE_INTEGER): number => {
    if (typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max) return n;
    throw new HostError(`${name}() espera um inteiro entre ${min} e ${max}.`);
  };
  const building = (v: Value | undefined): FacilityId => {
    if (v instanceof PyEnum && v.type === 'Building' && FACILITY_IDS.includes(v.name as FacilityId))
      return v.name as FacilityId;
    throw new HostError(`${name}() espera uma instalação, como Building.Headquarters.`);
  };
  const rotated = (v: Value | undefined): boolean => {
    if (v === undefined || typeof v === 'boolean') return v ?? false;
    throw new HostError(`${name}() espera True ou False na orientação.`);
  };
  const recipe = (v: Value | undefined): string => {
    const id =
      v instanceof PyEnum && (v.type === 'Recipe' || v.type === 'IndustrialRecipe')
        ? industryConstant(v.name)
        : undefined;
    if (!id) throw new HostError(`${name}() espera uma receita industrial.`);
    return id;
  };
  const material = (v: Value | undefined): Material => {
    if (v instanceof PyEnum && v.type === 'Material' && Object.hasOwn(MATERIALS, v.name))
      return v.name as Material;
    throw new HostError('Use um material refinado, como Material.gel.');
  };
  const destination = (v: Value | undefined): { kind: 'encounter' | 'dungeon'; id: string } => {
    if (v instanceof PyEnum) {
      if (v.type === 'Dungeon' && ['Crypt', 'Crystal', 'Maze'].includes(v.name))
        return { kind: 'dungeon', id: v.name.toLowerCase() };
      const encounter = v.type === 'Encounter' ? encounterByConstant(v.name) : undefined;
      if (encounter) return { kind: 'encounter', id: encounter.id };
    }
    throw new HostError(`${name}() espera uma masmorra ou encontro conhecido.`);
  };
  const label = (v: Value | undefined): string => {
    if (typeof v === 'string' && v.length >= 1 && v.length <= 32) return v;
    throw new HostError(`${name}() espera um nome de 1 a 32 caracteres.`);
  };
  switch (name) {
    case 'get_base_width':
    case 'get_base_height':
      return result(base.size);
    case 'get_facilities':
      return result(new PyList(base.state?.facilities.map((site) => site.id) ?? []));
    case 'can_build':
    case 'build': {
      const type = building(args[0]);
      const x = integer(args[1], 0, 31);
      const y = integer(args[2], 0, 31);
      const turn = rotated(args[3]);
      return name === 'can_build'
        ? result(base.buildBlock(type, x, y, turn) === null)
        : result(base.build(type, x, y, turn), 4);
    }
    case 'get_facility_type': {
      const type = base.facility(integer(args[0], 1))?.type;
      return result(type ? new PyEnum('Building', type) : null);
    }
    case 'get_facility_level':
      return result(base.facility(integer(args[0], 1))?.level ?? null);
    case 'get_facility_state': {
      const site = base.facility(integer(args[0], 1));
      if (!site) return result(null);
      if (site.due || site.paused)
        return result(site.due ? (site.level ? 'UPGRADING' : 'UNDER_CONSTRUCTION') : 'PAUSED');
      const jobs = base.jobs(site.id);
      if (jobs.some((job) => job.state === 'RUNNING')) return result('WORKING');
      return result(jobs.find((job) => job.state.startsWith('WAITING'))?.state ?? 'IDLE');
    }
    case 'can_upgrade_facility':
      return result(base.canUpgrade(integer(args[0], 1)));
    case 'upgrade_facility':
      return result(base.upgrade(integer(args[0], 1)), 4);
    case 'move_facility':
      return result(
        base.move(integer(args[0], 1), integer(args[1], 0, 31), integer(args[2], 0, 31), rotated(args[3])),
        4,
      );
    case 'dismantle_facility':
      return result(base.dismantle(integer(args[0], 1)), 4);
    case 'expand_base':
      return result(base.expand(), 4);
    case 'get_build_cost': {
      const def = facilityDef(building(args[0]))!;
      return result(
        new PyList(
          Object.entries({ ...def.cost, ...def.refined }).map(([id, count]) => new PyTuple([id, count])),
        ),
      );
    }
    case 'get_production_queue':
      return result(
        new PyList(
          base
            .jobs(integer(args[0], 1))
            .filter((job) => !['CANCELLED', 'COMPLETED'].includes(job.state))
            .map((job) => job.id),
        ),
      );
    case 'get_queue_capacity': {
      const site = base.facility(integer(args[0], 1));
      return result(site ? base.queueCapacity(site) : null);
    }
    case 'can_enqueue_production':
    case 'enqueue_production': {
      const site = integer(args[0], 1);
      const key = recipe(args[1]);
      const count = integer(args[2], 1, 50);
      return name === 'can_enqueue_production'
        ? result(base.canEnqueue(site, key, count))
        : result(base.enqueue(site, key, count, integer(args[3] ?? 0, -9, 9)), 3);
    }
    case 'get_job_state':
      return result(base.job(integer(args[0], 1))?.state ?? null);
    case 'get_job_progress': {
      const job = base.job(integer(args[0], 1));
      return result(job ? base.progress(job) : null);
    }
    case 'set_job_priority':
      return result(base.prioritizeJob(integer(args[0], 1), integer(args[1], -9, 9)), 2);
    case 'cancel_job':
      return result(base.cancel(integer(args[0], 1)), 3);
    case 'collect_production':
      return result(base.claim(integer(args[0], 1)), 3);
    case 'get_industrial_cost': {
      const def = industryRecipe(recipe(args[0]))!;
      return result(
        new PyList(
          Object.entries({ ...def.cost, ...def.material, ...(def.energy ? { energy: def.energy } : {}) }).map(
            ([id, count]) => new PyTuple([id, count]),
          ),
        ),
      );
    }
    case 'get_material_stock':
      return result(base.material(material(args[0])));
    case 'get_material_capacity':
      return result(base.materialCapacity(material(args[0])));
    case 'set_material_limit':
      return result(base.setMaterialLimit(material(args[0]), integer(args[1])));
    case 'set_facility_priority':
      return result(base.prioritize(integer(args[0], 1), integer(args[1], -9, 9)), 2);
    case 'pause_facility':
    case 'resume_facility':
      return result(base.pause(integer(args[0], 1), name === 'pause_facility'), 2);
    case 'get_production_rate':
    case 'get_consumption_rate': {
      const data = windowStat(
        world.state.eco.ledger,
        world.state.tick,
        resource(args[0]!),
        WINDOW_TICKS.minute,
      );
      return result(
        new PyTuple([name === 'get_production_rate' ? data.produced : data.consumed, data.observed]),
      );
    }
    case 'get_energy_supply':
      return result(base.energySupply());
    case 'get_energy_demand':
      return result(base.energyDemand());
    case 'set_industrial_reserve':
      return result(base.energyReserve(integer(args[0])), 2);
    case 'set_facility_energy_limit':
      return result(base.energyLimit(integer(args[0], 1), integer(args[1], 0, 1000)), 2);
    case 'research_at': {
      const arg = args[1];
      const tech =
        arg instanceof PyEnum && arg.type === 'Technology' ? techFromConstant(arg.name) : undefined;
      if (!tech) throw new HostError('Use um conhecimento como Technology.Crafting.');
      const r = base.research(integer(args[0], 1), tech);
      return result(r.ok, r.ticks);
    }
    case 'train_at': {
      const arg = args[1];
      if (!(arg instanceof PyEnum) || arg.type !== 'Enemy' || !ENEMY_IDS.includes(arg.name as EnemyId))
        throw new HostError('Use uma criatura como Enemy.Slime.');
      const r = base.train(integer(args[0], 1), arg.name as EnemyId);
      return result(r.ok, r.ticks);
    }
    case 'recover_at': {
      const r = base.recover(integer(args[0], 1));
      return result(r.ok, r.ticks);
    }
    case 'prepare_expedition':
      return result(
        base.prepareExpedition(integer(args[0], 1), destination(args[1]).id, integer(args[2], 0, 30)),
        4,
      );
    case 'travel_from_base': {
      const target = destination(args[1]);
      const r = base.travel(integer(args[0], 1), target.kind, target.id);
      return result(r.ok, r.ticks);
    }
    case 'workshop_upgrade':
    case 'workshop_recycle':
    case 'workshop_enchant': {
      const arg = args[2];
      const enchant =
        arg instanceof PyEnum && arg.type === 'Enchant' ? enchantByConstant(arg.name)?.id : undefined;
      if (name === 'workshop_enchant' && !enchant)
        throw new HostError('Use um encantamento como Enchant.Dynamo.');
      const mode =
        name === 'workshop_upgrade' ? 'upgrade' : name === 'workshop_recycle' ? 'recycle' : 'enchant';
      const r = base.equipment(integer(args[0], 1), integer(args[1], 1), mode, enchant);
      return result(r.ok, r.ticks);
    }
    case 'get_market_stock':
    case 'get_buy_price':
    case 'get_sell_price':
    case 'market_buy':
    case 'market_sell': {
      const good = resource(args[0]!);
      if (!MARKET_IDS.includes(good as MarketGood)) return result(null);
      const item = good as MarketGood;
      if (name === 'get_market_stock')
        return result(base.available('Market') ? (base.state?.market?.stock[item] ?? null) : null);
      const count = integer(args[1] ?? 1, 1, 30);
      const side = name === 'get_buy_price' || name === 'market_buy' ? 'buy' : 'sell';
      if (name === 'get_buy_price' || name === 'get_sell_price') return result(base.quote(item, count, side));
      return result(
        base.trade(item, count, side, integer(args[2]), args[3] === undefined ? undefined : label(args[3])),
        4,
      );
    }
    case 'set_budget':
      return result(base.budget(label(args[0]), integer(args[1])), 3);
    case 'get_budget': {
      const key = label(args[0]);
      const b = base.state?.budgets?.find((record) => record.name === key);
      return result(b ? new PyTuple([b.limit, b.used]) : null);
    }
    case 'reserve_budget': {
      const key = label(args[0]);
      const value = integer(args[1], 1);
      const ttl = integer(args[2], 1, 10_000);
      const b = base.state?.budgets?.find((record) => record.name === key);
      return result(
        base.available('Treasury') && b && value <= b.limit - b.used
          ? world.guildServices.reserve('coins', value, ttl)
          : null,
        3,
      );
    }
  }
  return undefined;
}
