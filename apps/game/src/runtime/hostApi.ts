import {
  ABYSS_ARITIES,
  ENDGAME_COMBAT_ARITIES,
  ENDGAME_EVENTS,
  ENDGAME_DIFFICULTIES,
  abyssFloor,
  CHALLENGE_ARITIES,
  CONFIG,
  FIRST_ADVENTURER,
  type CallMeta,
  NAMESPACES,
  techById,
  techCost,
  techFromConstant,
  RESOURCE_ENUM,
  RESOURCE_IDS,
  enemyDef,
  isEnemyId,
  statByName,
  skillByConstant,
  recipeByConstant,
  recordKillCell,
  itemByConstant,
  enchantByConstant,
  encounterByConstant,
  TERRAIN_ENUM,
  TRAP_STATE_NAMES,
  DUNGEON_ENUM,
  trapCells,
  nextActivation,
  type Info,
  monsterDef,
  BEHAVIOR_NAMES,
  ENC_STATUS_NAMES,
  effectByConstant,
  SLOTS,
  slotByName,
  gearDef,
  itemStats,
  type SlotId,
  damageFromEnum,
  type Direction,
  type EnemyId,
  type ResourceId,
  type RunStats,
  type World,
  unlockedFunctions,
} from '@dungeon/engine';
import {
  HostError,
  PyDict,
  PyEnum,
  PyFloat,
  PyList,
  PyTuple,
  hashKey,
  type Costs,
  type Host,
  type Value,
} from '@dungeon/scripting';
import { GUILD_ARITIES, guildCall } from './guildHost';
import { ADMIN_ARITIES } from './adminHost';
import { BASE_ARITIES, baseCall } from './baseHost';
import { challengeCall, silenceCost } from './challengeHost';
import { bindGameplay, catalogGameplay } from './gameplayApi';

const DIRS: Direction[] = ['North', 'East', 'South', 'West'];
const DIR_VEC: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
const CHAL_NAMES = new Set([...CHALLENGE_ARITIES.map(([n]) => n), 'move', 'can_move']);
const CALLABLE = new Map<string, [number, number]>([
  ...ADMIN_ARITIES,
  ...GUILD_ARITIES,
  ...BASE_ARITIES,
  ...CHALLENGE_ARITIES,
  ...ABYSS_ARITIES,
  ...ENDGAME_COMBAT_ARITIES,
  ['get_self_id', [0, 0]],
  ['get_self_name', [0, 0]],
  ['get_adventurers', [0, 0]],
  ['get_adventurer_state', [1, 1]],
  ['attack', [0, 1]],
  ['collect', [0, 0]],
  ['move', [1, 1]],
  ['can_move', [1, 1]],
  ['get_position', [0, 0]],
  ['get_pos_x', [0, 0]],
  ['get_pos_y', [0, 0]],
  ['get_width', [0, 0]],
  ['get_height', [0, 0]],
  ['enemy_nearby', [0, 0]],
  ['get_enemy_type', [0, 1]],
  ['can_attack', [0, 0]],
  ['can_collect', [0, 0]],
  ['get_enemy_health', [0, 1]],
  ['get_health', [0, 0]],
  ['get_max_health', [0, 0]],
  ['is_alive', [0, 0]],
  ['get_mana', [0, 0]],
  ['get_max_mana', [0, 0]],
  ['get_stat', [1, 1]],
  ['equip', [1, 1]],
  ['unequip', [1, 1]],
  ['get_equipped', [1, 1]],
  ['get_equipment', [0, 0]],
  ['get_items', [0, 1]],
  ['get_item_type', [1, 1]],
  ['get_item_stat', [2, 2]],
  ['enter_training', [1, 1]],
  ['leave_training', [0, 0]],
  ['is_training', [0, 0]],
  ['rest', [0, 0]],
  ['craft', [1, 2]],
  ['can_craft', [1, 2]],
  ['get_recipe_cost', [2, 2]],
  ['get_item_count', [1, 1]],
  ['can_use_item', [1, 1]],
  ['use_item', [1, 1]],
  ['upgrade_item', [1, 1]],
  ['get_item_level', [1, 1]],
  ['recycle_item', [1, 1]],
  ['enchant', [2, 2]],
  ['cast', [1, 2]],
  ['can_cast', [1, 2]],
  ['get_cooldown', [1, 1]],
  ['has_effect', [1, 1]],
  ['get_effect_duration', [1, 1]],
  ['get_enemy_max_health', [0, 1]],
  ['get_enemy_attack', [0, 1]],
  ['get_enemy_resistance', [1, 2]],
  ['enter_encounter', [1, 1]],
  ['leave_encounter', [0, 0]],
  ['get_encounter_state', [0, 0]],
  ['get_enemies', [0, 0]],
  ['get_enemy_position', [1, 1]],
  ['get_enemy_distance', [1, 1]],
  ['get_enemy_behavior', [1, 1]],
  ['dodge', [1, 1]],
  ['get_incoming_attacks', [0, 0]],
  ['get_attack_cells', [1, 1]],
  ['get_attack_impact_tick', [1, 1]],
  ['get_recent_actions', [0, 0]],
  ['get_damage_taken', [0, 0]],
  ['get_boss_phase', [0, 0]],
  ['get_boss_health', [0, 0]],
  ['get_boss_parts', [0, 0]],
  ['get_gold', [0, 0]],
  ['get_resource', [1, 1]],
  ['get_level', [0, 0]],
  ['get_experience', [0, 0]],
  ['get_tick', [0, 0]],
  ['wait', [1, 1]],
  ['prepare_circle', [0, 0]],
  ['summon', [1, 1]],
  ['can_summon', [1, 1]],
  ['clear_tile', [0, 0]],
  ['get_tile_type', [0, 1]],
  ['get_enemy_state', [0, 0]],
  ['measure', [0, 1]],
  ['swap', [1, 1]],
  ['start_serpent', [0, 0]],
  ['stop_serpent', [0, 0]],
  ['get_serpent_apple', [0, 0]],
  ['get_serpent_length', [0, 0]],
  ['get_synergy', [0, 0]],
  ['is_fused', [0, 0]],
  ['get_fusion_size', [0, 0]],
  ['get_cost', [1, 1]],
  ['set_energy_mode', [1, 1]],
  ['set_energy_reserve', [1, 1]],
  ['is_energy_active', [0, 0]],
  ['get_capacity', [1, 1]],
  ['use_holy_water', [0, 0]],
  ['get_blessing', [0, 0]],
  ['is_unlocked', [1, 1]],
  ['can_unlock', [1, 1]],
  ['get_unlock_cost', [1, 1]],
  ['unlock', [1, 1]],
  ['craft_catalyst', [1, 1]],
  ['use_catalyst', [0, 0]],
  ['is_corrupted', [0, 0]],
  ['get_corruption', [0, 0]],
  ['enter_dungeon', [1, 1]],
  ['leave_dungeon', [0, 0]],
  ['get_world_type', [0, 0]],
  ['get_dungeon_id', [0, 0]],
  ['get_visible_tiles', [0, 0]],
  ['is_visible', [2, 2]],
  ['is_discovered', [2, 2]],
  ['get_move_cost', [1, 1]],
  ['get_exit_position', [0, 0]],
  ['get_exploration_progress', [0, 0]],
  ['get_objects', [0, 0]],
  ['get_object_type', [1, 1]],
  ['get_object_position', [1, 1]],
  ['get_object_info', [1, 1]],
  ['interact', [1, 1]],
  ['get_keys', [0, 0]],
  ['get_traps', [0, 0]],
  ['get_trap_state', [1, 1]],
  ['get_trap_next_activation', [1, 1]],
  ['get_trap_cells', [1, 1]],
  ['create_maze', [1, 1]],
  ['reuse_maze', [0, 0]],
]);
export const GAMEPLAY_OPERATIONS = catalogGameplay(CALLABLE);
const SEMANTIC_OPERATIONS = new Map(GAMEPLAY_OPERATIONS.map((op) => [op.id, op]));
const OPERATIONS_BY_PYTHON = new Map(GAMEPLAY_OPERATIONS.map((op) => [op.python, op]));

export const costsFromConfig = (): Costs => ({
  condition: CONFIG.costs.condition,
  iteration: CONFIG.costs.iteration,
  assign: CONFIG.costs.assign,
  op: CONFIG.costs.op,
  call: CONFIG.costs.call,
  return: CONFIG.costs.return,
  statement: CONFIG.costs.statement,
  collectionOp: CONFIG.costs.collectionOp,
  print: CONFIG.costs.print,
});

const key = (x: number, y: number) => `${x},${y}`;

/** Ponte entre o interpretador e o motor. Nomes e argumentos são validados aqui; nenhuma função do motor é acessível por reflexão. */
export function createHost(
  world: World,
  stats: RunStats,
  print: (text: string) => void,
  /** instruções e código do script, para recordes de desafio */
  meta: () => CallMeta = () => ({ instructions: 0, script: '' }),
): Host & { invoke: ReturnType<typeof bindGameplay> } {
  const s = world.state;
  const allowed = new Map<string, (typeof GAMEPLAY_OPERATIONS)[number]>();
  for (const name of unlockedFunctions(s.techs)) {
    const operation = OPERATIONS_BY_PYTHON.get(name);
    if (operation) allowed.set(name, operation);
  }
  const sense = (value: Value): { value: Value; ticks: number } => {
    stats.senses++;
    return { value, ticks: CONFIG.costs.sense };
  };
  const resArg = (name: string, r: Value): ResourceId => {
    const id =
      r instanceof PyEnum && r.type === 'Resource'
        ? RESOURCE_IDS.find((k) => RESOURCE_ENUM[k] === r.name)
        : undefined;
    if (!id) throw new HostError(`${name}() espera um recurso, como Resource.Coins ou Resource.Gelatin.`);
    return id;
  };
  const techArg = (name: string, v: Value): string => {
    const id = v instanceof PyEnum && v.type === 'Technology' ? techFromConstant(v.name) : undefined;
    if (!id) throw new HostError(`${name}() espera um conhecimento, como Technology.Skeleton.`);
    return id;
  };
  const enemyArg = (name: string, v: Value): EnemyId => {
    // Enemy.X vale a string "X" (valor de domínio da API desde a implementação 01): scripts antigos e novos coincidem
    if (typeof v === 'string' && isEnemyId(v)) return v;
    throw new HostError(`${name}() espera uma criatura, como Enemy.Skeleton.`);
  };
  const act = (r: { ok: boolean; ticks: number }) => {
    if (!r.ok) stats.idleTicks += r.ticks;
    return { value: r.ok as Value, ticks: r.ticks };
  };
  const recipeArg = (name: string, v: Value): string => {
    const d = v instanceof PyEnum && v.type === 'Recipe' ? recipeByConstant(v.name) : undefined;
    if (!d) throw new HostError(`${name}() espera uma receita, como Recipe.BoneSword.`);
    return d.id;
  };
  const recipeArgs = (name: string, a: Value[]): [string, number] => {
    const n = a.length > 1 ? a[1] : 1;
    if (typeof n !== 'number' || !Number.isInteger(n))
      throw new HostError(`${name}() espera a quantidade como inteiro.`);
    return [recipeArg(name, a[0]!), n];
  };
  const itemArg = (name: string, v: Value): string => {
    const d = v instanceof PyEnum && v.type === 'Item' ? itemByConstant(v.name) : undefined;
    if (!d) throw new HostError(`${name}() espera um item, como Item.MinorHealthPotion.`);
    return d.id;
  };
  const enchantArg = (name: string, v: Value): string => {
    const d = v instanceof PyEnum && v.type === 'Enchant' ? enchantByConstant(v.name) : undefined;
    if (!d) throw new HostError(`${name}() espera um encantamento, como Enchant.Power.`);
    return d.id;
  };
  const uidArg = (name: string, v: Value): number => {
    if (typeof v !== 'number' || !Number.isInteger(v))
      throw new HostError(`${name}() espera o id (inteiro) de uma peça, como os de get_items().`);
    return v;
  };
  const skillArg = (name: string, v: Value): string => {
    const d = v instanceof PyEnum && v.type === 'Skill' ? skillByConstant(v.name) : undefined;
    if (!d) throw new HostError(`${name}() espera uma habilidade, como Skill.PowerStrike.`);
    return d.id;
  };
  const effectArg = (name: string, v: Value): string => {
    const d = v instanceof PyEnum && v.type === 'Effect' ? effectByConstant(v.name) : undefined;
    if (!d) throw new HostError(`${name}() espera um efeito, como Effect.Burning.`);
    return d.id;
  };
  const slotArg = (name: string, v: Value): SlotId => {
    const d = v instanceof PyEnum && v.type === 'Slot' ? slotByName(v.name) : undefined;
    if (!d) throw new HostError(`${name}() espera um slot, como Slot.Weapon.`);
    return d.id;
  };
  const dirArg = (name: string, v: Value): Direction => {
    if (v instanceof PyEnum && v.type === 'Direction' && DIRS.includes(v.name as Direction))
      return v.name as Direction;
    throw new HostError(`${name}() espera uma direção: North, South, East ou West.`);
  };
  const enc = () => world.state.enc?.active === true;
  const dun = () => world.state.dun.active !== null;
  const D = () => world.dunSys;
  const intArg = (name: string, v: Value, what: string): number => {
    if (typeof v !== 'number' || !Number.isInteger(v))
      throw new HostError(`${name}() espera ${what} (inteiro).`);
    return v;
  };
  const infoDict = (info: Info): PyDict => {
    const d = new PyDict();
    for (const [k, v] of Object.entries(info)) {
      const val: Value = Array.isArray(v)
        ? Array.isArray(v[0])
          ? new PyList((v as [number, number][]).map((c) => new PyTuple(c)))
          : new PyTuple(v as number[])
        : (v as Value);
      d.map.set(hashKey(k)!, [k, val]);
    }
    return d;
  };
  const dunKinds = Object.fromEntries(DUNGEON_ENUM.map((k) => [k.toLowerCase(), k])) as Record<
    string,
    string
  >;
  void dunKinds;
  const mino = () => {
    const m = D().site?.mino;
    return m && D().minoVisible() ? m : null;
  };
  /** Alvo do Minotauro numa masmorra: só o id 1 e só enquanto estiver à vista. */
  const minoArg = (name: string, v: Value) => {
    if (typeof v !== 'number' || !Number.isInteger(v))
      throw new HostError(`${name}() espera o id (inteiro) de um inimigo, como os de get_enemies().`);
    if (!world.has('target_sense')) throw new HostError(`${name}(id) exige o conhecimento Seleção de alvos.`);
    return v === 1 ? mino() : null;
  };
  const foeArg = (name: string, v: Value) => {
    if (typeof v !== 'number' || !Number.isInteger(v))
      throw new HostError(`${name}() espera o id (inteiro) de um inimigo, como os de get_enemies().`);
    if (!world.has('target_sense')) throw new HostError(`${name}(id) exige o conhecimento Seleção de alvos.`);
    return enc() ? world.encSys.foe(v) : undefined;
  };
  /** Alvo opcional: sem argumento, o inimigo mais próximo (o mesmo alvo padrão de attack()). */
  const foeOpt = (name: string, a: Value[], i: number) =>
    a.length > i ? foeArg(name, a[i]!) : enc() ? (world.encSys.pick(99) ?? undefined) : undefined;
  const pos = (): [number, number] => {
    const p = world.heroPos();
    return [p.x, p.y];
  };
  const visit = () => {
    if (enc() || dun()) return;
    const k = key(s.x, s.y);
    if (!stats.visited.includes(k)) stats.visited.push(k);
    stats.arena = Math.max(stats.arena, s.w);
  };

  const host: Host = {
    costs: costsFromConfig(),
    recursion: () => world.has('recursion'),
    isCallable: (n) => CALLABLE.has(n),
    constant: (n) => (DIRS.includes(n as Direction) ? new PyEnum('Direction', n) : undefined),
    attr: (ns, n) =>
      Object.hasOwn(NAMESPACES, ns) && NAMESPACES[ns]!.includes(n)
        ? ns === 'Enemy'
          ? n
          : new PyEnum(ns, n)
        : undefined,
    print,
    call(name, args) {
      let operation = allowed.get(name);
      if (!operation) {
        operation = OPERATIONS_BY_PYTHON.get(name);
        if (!operation) throw new HostError(`A função ${name}() não existe no jogo.`);
        if (!operation.knowledge.some((tech) => world.has(tech)))
          throw new HostError(`A função ${name}() ainda não foi adquirida.`);
        allowed.set(name, operation);
      }
      const { arity } = operation;
      if (args.length < arity[0] || args.length > arity[1]) {
        const n = arity[0];
        throw new HostError(
          `${name}() ${n === 0 ? 'não recebe argumentos' : `espera ${n} argumento${n > 1 ? 's' : ''}`}, mas recebeu ${args.length}.`,
        );
      }
      if (CHAL_NAMES.has(name) && (world.chal.inside() || (name !== 'move' && name !== 'can_move'))) {
        const r = challengeCall(world, name, args, meta());
        if (r) return r;
      }
      if ((name === 'attack' || name === 'collect') && world.chal.inside())
        throw new HostError(
          `${name}() não vale dentro de um desafio. Use leave_challenge() para voltar à arena.`,
        );
      switch (name) {
        case 'enter_abyss':
        case 'enter_boss_rush':
        case 'enter_arcane_arena': {
          const difficulty = ENDGAME_DIFFICULTIES.find((d) => d === (args[0] ?? 'classic'));
          if (!difficulty) throw new HostError('Escolha classic, endurance ou master.');
          const value =
            name === 'enter_abyss'
              ? world.endgame.startAbyss(difficulty)
              : world.endgame.startCombat(name === 'enter_boss_rush' ? 'rush' : 'arena', difficulty);
          return { value, ticks: value ? CONFIG.costs.enterTraining : CONFIG.costs.invalid };
        }
        case 'get_endgame_stage':
          return { value: world.endgame.attempt?.stage ?? null, ticks: CONFIG.costs.sense };
        case 'get_endgame_supplies_left':
          return { value: world.endgame.suppliesLeft(), ticks: CONFIG.costs.sense };
        case 'get_active_events':
          return {
            value: new PyList(world.endgame.event ? [world.endgame.event.id] : []),
            ticks: CONFIG.costs.sense,
          };
        case 'get_event_type':
        case 'get_event_duration':
        case 'get_event_modifiers': {
          const event = world.endgame.event;
          const value =
            !event || event.id !== args[0]
              ? null
              : name === 'get_event_type'
                ? event.type
                : name === 'get_event_duration'
                  ? event.ends - s.tick
                  : new PyList([ENDGAME_EVENTS[event.type].effect]);
          return { value, ticks: CONFIG.costs.sense };
        }
        case 'forecast_event': {
          const p = s.endgame;
          const event = p?.events;
          const value =
            p?.equipped === 'oracle' && event?.due && !event.active
              ? new PyTuple([world.endgame.eventKind(event.next), event.due])
              : null;
          return { value, ticks: CONFIG.costs.sense };
        }
        case 'get_abyss_depth':
          return {
            value: world.endgame.attempt?.mode === 'abyss' ? world.endgame.attempt.stage : null,
            ticks: CONFIG.costs.sense,
          };
        case 'get_abyss_modifiers':
          return {
            value: new PyList(
              world.endgame.attempt?.mode === 'abyss' ? [...world.endgame.attempt.modifiers] : [],
            ),
            ticks: CONFIG.costs.sense,
          };
        case 'get_abyss_objective': {
          const attempt = world.endgame.attempt;
          return {
            value: attempt?.mode === 'abyss' ? abyssFloor(attempt).objective : null,
            ticks: CONFIG.costs.sense,
          };
        }
        case 'get_extraction_state':
          return {
            value: world.endgame.attempt?.mode === 'abyss' ? world.endgame.attempt.status : null,
            ticks: CONFIG.costs.sense,
          };
        case 'can_descend':
          return { value: world.endgame.canDescend(), ticks: CONFIG.costs.sense };
        case 'descend':
        case 'extract':
        case 'continue_endgame': {
          const value =
            name === 'descend'
              ? world.endgame.descend()
              : name === 'extract'
                ? world.endgame.extract()
                : world.endgame.nextFight();
          return { value, ticks: value ? CONFIG.costs.enterTraining : CONFIG.costs.invalid };
        }
        case 'get_self_id':
          return sense(world.adventurerId);
        case 'get_self_name':
          return sense(
            world.adventurerId === FIRST_ADVENTURER
              ? (s.guild?.primaryName ?? 'Aventureiro')
              : (s.guild?.members[world.adventurerId - 2]?.name ?? null),
          );
        case 'get_adventurers':
          return sense(
            new PyList([FIRST_ADVENTURER, ...(s.guild?.members.map((member) => member.id) ?? [])]),
          );
        case 'get_adventurer_state': {
          const id = args[0];
          if (typeof id !== 'number' || !Number.isInteger(id) || id < 1)
            throw new HostError(`${name}() espera um ID inteiro positivo.`);
          const health = world.adventurerHealth(id);
          return sense(health === undefined ? null : health > 0 ? 'disponível' : 'em recuperação');
        }
        case 'attack': {
          if (dun()) {
            if (args.length) minoArg(name, args[0]!);
            const r = world.attack();
            if (r.ok) stats.validAttacks++;
            else {
              stats.invalidAttacks++;
              stats.idleTicks += r.ticks;
            }
            return { value: null, ticks: r.ticks };
          }
          const tgt = args.length ? (foeArg(name, args[0]!)?.id ?? -1) : undefined;
          if (enc()) {
            const r = world.attack(tgt);
            if (r.ok) stats.validAttacks++;
            else {
              stats.invalidAttacks++;
              stats.idleTicks += r.ticks;
            }
            return { value: null, ticks: r.ticks };
          }
          const wasAlive = world.cell.alive;
          const r = world.attack();
          if (r.ok) {
            stats.validAttacks++;
            if (wasAlive && !world.cell.alive) {
              stats.kills++;
              recordKillCell(stats.killedAt, key(s.x, s.y));
            }
          } else {
            stats.invalidAttacks++;
            stats.idleTicks += r.ticks;
          }
          return { value: null, ticks: r.ticks };
        }
        case 'collect': {
          const r = world.collect();
          if (r.ok) stats.validCollects++;
          else {
            stats.invalidCollects++;
            stats.idleTicks += r.ticks;
          }
          return { value: null, ticks: r.ticks };
        }
        case 'move': {
          const r = world.move(dirArg(name, args[0]!));
          if (r.ok) {
            stats.moves++;
            visit();
          }
          return { value: null, ticks: r.ticks };
        }
        case 'wait': {
          const n = args[0];
          if (typeof n !== 'number') throw new HostError('wait() espera um número inteiro de ticks.');
          if (n < 1 || n > 1000) throw new HostError('wait() aceita de 1 a 1000 ticks por chamada.');
          stats.idleTicks += n;
          return { value: null, ticks: n };
        }
        case 'prepare_circle':
          return act(world.prepareCircle());
        case 'clear_tile':
          return act(world.clearTile());
        case 'start_serpent':
          return act(world.startSerpent());
        case 'stop_serpent':
          return act(world.stopSerpent());
        case 'get_serpent_apple': {
          const ap = world.serpentApple();
          return sense(ap ? new PyTuple([ap[0], ap[1]]) : null);
        }
        case 'get_serpent_length':
          return sense(world.serpentLength());
        case 'use_holy_water':
          return act(world.useHolyWater());
        case 'is_unlocked':
          return sense(s.techs.includes(techArg(name, args[0]!)));
        case 'can_unlock':
          return sense(world.buyBlock(techArg(name, args[0]!)) === null);
        case 'get_unlock_cost':
          return sense(techCost(techById(techArg(name, args[0]!))!, world.state.economyVersion ?? 1).coins);
        case 'unlock': {
          const r = world.buy(techArg(name, args[0]!));
          if (r.ok) stats.codeUnlocks++;
          return act({ ok: r.ok, ticks: r.ok ? CONFIG.costs.unlock : CONFIG.costs.invalid });
        }
        case 'craft_catalyst': {
          const n = args[0];
          if (typeof n !== 'number' || !Number.isInteger(n))
            throw new HostError('craft_catalyst() espera um número inteiro de fabricações.');
          return act(world.craftCatalyst(n));
        }
        case 'use_catalyst':
          return act(world.useCatalyst());
        case 'is_corrupted':
          return sense(!!world.cell.mon?.corrupt);
        case 'get_corruption':
          return sense(s.eco.corruption);
        case 'get_blessing':
          return sense(new PyFloat(world.cell.bless / 1000));
        case 'summon': {
          const r = world.summon(enemyArg(name, args[0]!));
          if (r.ok) visit();
          return act(r);
        }
        case 'can_summon':
          return sense(world.canSummon(enemyArg(name, args[0]!)));
        case 'get_tile_type': {
          if (dun()) {
            const t = args.length
              ? (() => {
                  const di = DIRS.indexOf(dirArg(name, args[0]!));
                  const [dx, dy] = DIR_VEC[di]!;
                  const p = world.heroPos();
                  return D().knownTerrain(p.x + dx, p.y + dy);
                })()
              : D().knownTerrain(world.heroPos().x, world.heroPos().y);
            return sense(t ? new PyEnum('Tile', TERRAIN_ENUM[t]) : null);
          }
          if (args.length) throw new HostError('get_tile_type(direção) só funciona dentro de masmorras.');
          return sense(new PyEnum('Tile', world.tileType() === 'circle' ? 'Circle' : 'Stone'));
        }
        case 'get_enemy_state':
          return { value: new PyEnum('EnemyState', world.enemyState()), ticks: CONFIG.costs.enemyState };
        case 'measure': {
          stats.senses++;
          if (args.length) {
            if (!world.has('measure_adjacent'))
              throw new HostError('measure(direção) exige o conhecimento Medição adjacente.');
            return { value: world.measure(dirArg(name, args[0]!)), ticks: CONFIG.costs.measure };
          }
          return { value: world.measure(), ticks: CONFIG.costs.measure };
        }
        case 'swap':
          return act(world.swap(dirArg(name, args[0]!)));
        case 'get_synergy': {
          stats.senses++;
          const g = world.synergy();
          return {
            value: g ? new PyTuple([g.type, new PyTuple([g.x, g.y])]) : null,
            ticks: CONFIG.costs.synergy,
          };
        }
        case 'is_fused':
          return sense(world.isFused());
        case 'get_fusion_size':
          return sense(world.fusionSize());
        case 'get_cost': {
          stats.senses++;
          const e = enemyArg(name, args[0]!);
          const d = new PyDict();
          const cost = enemyDef(e)?.summonCost ?? {};
          for (const k of RESOURCE_IDS as readonly ResourceId[]) {
            const v = cost[k];
            if (!v) continue;
            const key = new PyEnum('Resource', RESOURCE_ENUM[k]);
            d.map.set(hashKey(key)!, [key, v]);
          }
          return { value: d, ticks: CONFIG.costs.getCost };
        }
        case 'can_move':
          return sense(world.canMove(dirArg(name, args[0]!)));
        case 'enter_dungeon': {
          const a = args[0];
          const kind = a instanceof PyEnum && a.type === 'Dungeon' ? a.name.toLowerCase() : undefined;
          if (!kind) throw new HostError('enter_dungeon() espera uma masmorra, como Dungeon.Crypt.');
          const r = D().enter(kind);
          return act(r);
        }
        case 'leave_dungeon':
          return act(D().leave('abandon'));
        case 'get_world_type':
          return sense(new PyEnum('WorldType', dun() ? 'Dungeon' : enc() ? 'Combat' : 'Production'));
        case 'get_dungeon_id':
          return sense(D().site?.kind ?? null);
        case 'get_visible_tiles':
          return sense(
            new PyList(
              D()
                .visibleList()
                .map((c) => new PyTuple(c)),
            ),
          );
        case 'is_visible':
          return sense(D().isVisible(intArg(name, args[0]!, 'x'), intArg(name, args[1]!, 'y')));
        case 'is_discovered':
          return sense(D().isDiscovered(intArg(name, args[0]!, 'x'), intArg(name, args[1]!, 'y')));
        case 'get_move_cost':
          return sense(D().moveCostAt(DIRS.indexOf(dirArg(name, args[0]!))));
        case 'get_exit_position': {
          const e = D().exitPos();
          return sense(e ? new PyTuple(e) : null);
        }
        case 'get_exploration_progress':
          return sense(dun() ? D().progress() : 0);
        case 'get_objects':
          return sense(new PyList(D().objectIds()));
        case 'get_object_type': {
          const o = D().known(intArg(name, args[0]!, 'o id'));
          return sense(o ? new PyEnum('Object', D().info(o)['kind'] as string) : null);
        }
        case 'get_object_position': {
          const o = D().known(intArg(name, args[0]!, 'o id'));
          return sense(o ? new PyTuple([o.x, o.y]) : null);
        }
        case 'get_object_info': {
          const o = D().known(intArg(name, args[0]!, 'o id'));
          return sense(o ? infoDict(D().info(o)) : null);
        }
        case 'interact': {
          const id = intArg(name, args[0]!, 'o id');
          const r = D().interact(id);
          if (!r.ok) stats.idleTicks += r.ticks;
          return { value: r.ok as Value, ticks: r.ticks };
        }
        case 'get_keys':
          return sense(new PyList(dun() ? [...D().site!.keys] : []));
        case 'get_traps':
          return sense(new PyList(D().objectIds((o) => o.kind === 'trap')));
        case 'get_trap_state': {
          const o = D().known(intArg(name, args[0]!, 'o id'));
          const st = o && o.kind === 'trap' ? D().trapState(o) : null;
          return sense(
            st ? new PyEnum('TrapState', TRAP_STATE_NAMES[['idle', 'warn', 'active'].indexOf(st)]!) : null,
          );
        }
        case 'get_trap_next_activation': {
          const o = D().known(intArg(name, args[0]!, 'o id'));
          if (!o || o.kind !== 'trap' || o.sub === 'crumble' || o.p['off'] === 1 || !D().trapState(o))
            return sense(null);
          const n = nextActivation(o, s.tick);
          return sense(Number.isFinite(n) ? n : null);
        }
        case 'get_trap_cells': {
          const o = D().known(intArg(name, args[0]!, 'o id'));
          if (!o || o.kind !== 'trap' || !D().trapState(o) || o.sub === 'crumble') return sense(null);
          return sense(new PyList(trapCells(D().site!, o).map((c) => new PyTuple(c))));
        }
        case 'create_maze': {
          const n = intArg(name, args[0]!, 'o tamanho');
          const r = D().createMaze(n);
          if (!r.ok) stats.idleTicks += r.ticks;
          return { value: r.ok as Value, ticks: r.ticks };
        }
        case 'reuse_maze':
          return act(D().reuse());
        case 'get_position':
          return sense(new PyTuple(pos()));
        case 'get_pos_x':
          return sense(pos()[0]);
        case 'get_pos_y':
          return sense(pos()[1]);
        case 'get_width':
          return sense(world.arenaDims().w);
        case 'get_height':
          return sense(world.arenaDims().h);
        case 'enemy_nearby':
          return sense(world.enemyNearby());
        case 'get_enemy_type': {
          if (dun()) {
            if (args.length) minoArg(name, args[0]!);
            return sense(null);
          }
          if (args.length && !enc()) {
            foeArg(name, args[0]!);
            return sense(null);
          }
          if (enc()) return sense(foeOpt(name, args, 0)?.type ?? null);
          const t = world.enemyType();
          return sense(t ?? null);
        }
        case 'can_attack':
          return sense(world.canAttack());
        case 'can_collect':
          return sense(world.canCollect());
        case 'get_enemy_health':
          if (dun()) {
            const m = args.length ? minoArg(name, args[0]!) : mino();
            return sense(m ? m.hp : null);
          }
          if (args.length && !enc()) {
            foeArg(name, args[0]!);
            return sense(null);
          }
          return sense(enc() ? (foeOpt(name, args, 0)?.hp ?? null) : world.enemyHealth());
        case 'get_health':
          return sense(world.health());
        case 'get_max_health':
          return sense(world.stat('maxHealth'));
        case 'is_alive':
          return sense(world.isAlive());
        case 'get_mana':
          return sense(world.mana());
        case 'get_max_mana':
          return sense(world.stat('maxMana'));
        case 'enter_training':
          return act(world.enterTraining(enemyArg(name, args[0]!)));
        case 'leave_training':
          return act(world.leaveTraining());
        case 'is_training':
          return sense(s.training.active);
        case 'rest':
          return act(world.rest());
        case 'craft': {
          const [id, n] = recipeArgs(name, args);
          return act(world.craft(id, n));
        }
        case 'can_craft': {
          const [id, n] = recipeArgs(name, args);
          return sense(world.craftBlock(id, n) === null);
        }
        case 'get_recipe_cost': {
          const key = resArg(name, args[1]!);
          const c = world.recipeCost(recipeArg(name, args[0]!));
          return sense(key && c ? (c[key] ?? 0) : 0);
        }
        case 'get_item_count':
          return sense(world.itemCount(itemArg(name, args[0]!)));
        case 'can_use_item':
          return sense(world.itemUseBlock(itemArg(name, args[0]!)) === null);
        case 'use_item':
          return act(world.useItem(itemArg(name, args[0]!)));
        case 'upgrade_item':
          return act(world.upgradeItem(uidArg(name, args[0]!)));
        case 'get_item_level': {
          const inst = world.item(uidArg(name, args[0]!));
          return sense(inst ? inst.level : null);
        }
        case 'recycle_item':
          return act(world.recycleItem(uidArg(name, args[0]!)));
        case 'enchant':
          return act(world.enchantItem(uidArg(name, args[0]!), enchantArg(name, args[1]!)));
        case 'cast': {
          const tid = args.length > 1 ? (foeArg(name, args[1]!)?.id ?? -1) : undefined;
          return act(world.cast(skillArg(name, args[0]!), tid));
        }
        case 'can_cast': {
          const tid = args.length > 1 ? (foeArg(name, args[1]!)?.id ?? -1) : undefined;
          return sense(world.castBlock(skillArg(name, args[0]!), tid) === null);
        }
        case 'get_cooldown':
          return sense(world.cooldownLeft(skillArg(name, args[0]!)));
        case 'has_effect':
          return sense(world.effectLeft(effectArg(name, args[0]!)) > 0);
        case 'get_effect_duration':
          return sense(world.effectLeft(effectArg(name, args[0]!)));
        case 'get_enemy_max_health':
          if (dun()) {
            const m = args.length ? minoArg(name, args[0]!) : mino();
            return sense(m ? m.maxHp : null);
          }
          if (args.length && !enc()) {
            foeArg(name, args[0]!);
            return sense(null);
          }
          return sense(enc() ? (foeOpt(name, args, 0)?.maxHp ?? null) : world.enemyMaxHealth());
        case 'get_enemy_attack': {
          if (args.length && !enc()) {
            foeArg(name, args[0]!);
            return sense(null);
          }
          if (!enc()) return sense(world.enemyAttackPower());
          const f = foeOpt(name, args, 0);
          return sense(f ? (monsterDef(f.type)?.damage ?? null) : null);
        }
        case 'get_enemy_resistance': {
          const a = args[0];
          const type = a instanceof PyEnum && a.type === 'DamageType' ? damageFromEnum(a.name) : undefined;
          if (!type)
            throw new HostError('get_enemy_resistance() espera um tipo de dano, como DamageType.Fire.');
          if (enc()) {
            const f = foeOpt(name, args, 1);
            return sense(f ? new PyFloat(world.encSys.resistance(f, type) / 1000) : null);
          }
          const r = world.enemyResistance(type);
          return sense(r === null ? null : new PyFloat(r / 1000));
        }
        case 'enter_encounter': {
          const a = args[0];
          const d = a instanceof PyEnum && a.type === 'Encounter' ? encounterByConstant(a.name) : undefined;
          if (!d) throw new HostError('enter_encounter() espera um encontro, como Encounter.Skirmish.');
          return act(world.encSys.enter(d.id));
        }
        case 'leave_encounter':
          return act(world.encSys.leave());
        case 'get_encounter_state': {
          const e = s.enc;
          const st = e ? e.status : 'NOT_STARTED';
          return sense(new PyEnum('EncounterState', ENC_STATUS_NAMES[st]));
        }
        case 'get_enemies':
          if (dun()) return sense(new PyList(world.has('target_sense') && mino() ? [1] : []));
          return sense(new PyList(enc() ? world.encSys.ids() : []));
        case 'get_enemy_position': {
          if (dun()) {
            const m = minoArg(name, args[0]!);
            return sense(m ? new PyTuple([m.x, m.y]) : null);
          }
          const f = foeArg(name, args[0]!);
          return sense(f ? new PyTuple([f.x, f.y]) : null);
        }
        case 'get_enemy_distance': {
          if (dun()) {
            const m = minoArg(name, args[0]!);
            const p = world.heroPos();
            return sense(m ? Math.abs(m.x - p.x) + Math.abs(m.y - p.y) : null);
          }
          const f = foeArg(name, args[0]!);
          return sense(f ? world.encSys.dist(f) : null);
        }
        case 'get_enemy_behavior': {
          if (dun()) {
            const m = minoArg(name, args[0]!);
            const nm: Record<string, string> = { INVESTIGATING: 'Investigating' };
            return sense(
              m
                ? new PyEnum(
                    'Behavior',
                    nm[m.state] ?? BEHAVIOR_NAMES[m.state as keyof typeof BEHAVIOR_NAMES],
                  )
                : null,
            );
          }
          const f = foeArg(name, args[0]!);
          return sense(f ? new PyEnum('Behavior', BEHAVIOR_NAMES[f.state]) : null);
        }
        case 'dodge': {
          if (dun()) return act(D().dodge(DIRS.indexOf(dirArg(name, args[0]!))));
          return act(world.encSys.dodge(dirArg(name, args[0]!)));
        }
        case 'get_incoming_attacks':
          if (dun()) {
            const m = mino();
            return sense(new PyList(m && m.state === 'TELEGRAPHING' ? [1] : []));
          }
          return sense(new PyList(enc() ? world.encSys.incoming().map((t) => t.id) : []));
        case 'get_attack_cells': {
          if (dun()) {
            const m = mino();
            return sense(
              m && m.state === 'TELEGRAPHING' && args[0] === 1
                ? new PyList(m.atk.map((c) => new PyTuple(c)))
                : null,
            );
          }
          const t = enc() ? world.encSys.incoming().find((x) => x.id === args[0]) : undefined;
          return sense(t ? new PyList(t.cells.map(([x, y]) => new PyTuple([x, y]))) : null);
        }
        case 'get_attack_impact_tick': {
          if (dun()) {
            const m = mino();
            return sense(m && m.state === 'TELEGRAPHING' && args[0] === 1 ? m.impact : null);
          }
          const t = enc() ? world.encSys.incoming().find((x) => x.id === args[0]) : undefined;
          return sense(t ? t.impact : null);
        }
        case 'get_recent_actions':
          return sense(new PyList(enc() ? [...s.enc!.hist] : []));
        case 'get_damage_taken':
          return sense(enc() ? s.enc!.run.taken : 0);
        case 'get_boss_phase':
          return sense(enc() && world.encSys.bossFoe() ? s.enc!.phase : null);
        case 'get_boss_health':
          return sense(enc() ? world.encSys.bossHealth() : null);
        case 'get_boss_parts':
          return sense(new PyList(enc() ? world.encSys.heads().map((f) => f.id) : []));
        case 'equip': {
          const id = args[0];
          if (typeof id !== 'number' || !Number.isInteger(id))
            throw new HostError('equip() espera o id (inteiro) de uma peça, como os de get_items().');
          return act(world.equip(id));
        }
        case 'unequip':
          return act(world.unequip(slotArg(name, args[0]!)));
        case 'get_equipped':
          return sense(s.inv.equipped[slotArg(name, args[0]!)] ?? null);
        case 'get_equipment': {
          stats.senses++;
          const d = new PyDict();
          for (const sl of SLOTS) {
            const uid = s.inv.equipped[sl.id];
            if (uid === undefined) continue;
            const k = new PyEnum('Slot', sl.name);
            d.map.set(hashKey(k)!, [k, uid]);
          }
          return { value: d, ticks: CONFIG.costs.sense };
        }
        case 'get_items': {
          stats.senses++;
          const slot = args.length ? slotArg(name, args[0]!) : null;
          const ids = s.inv.items
            .filter((i) => slot === null || gearDef(i.def)?.slot === slot)
            .map((i) => i.uid);
          return { value: new PyList(ids), ticks: CONFIG.costs.sense };
        }
        case 'get_item_type': {
          const inst = typeof args[0] === 'number' ? world.item(args[0]) : undefined;
          const d = inst && gearDef(inst.def);
          return sense(d ? new PyEnum('Gear', d.constant) : null);
        }
        case 'get_item_stat': {
          world.rpgTouch(); // alimenta o objetivo de equipamento adaptativo (senses)
          const a = args[1];
          const def = a instanceof PyEnum && a.type === 'Stat' ? statByName(a.name) : undefined;
          if (!def) throw new HostError('get_item_stat() espera um atributo, como Stat.Attack.');
          const inst = typeof args[0] === 'number' ? world.item(args[0]) : undefined;
          if (!inst) return sense(null);
          const v = itemStats(inst)[def.id] ?? 0;
          return sense(def.ratio ? new PyFloat(v / 1000) : v);
        }
        case 'get_stat': {
          const a = args[0];
          const def = a instanceof PyEnum && a.type === 'Stat' ? statByName(a.name) : undefined;
          if (!def) throw new HostError('get_stat() espera um atributo, como Stat.Attack.');
          const v = world.stat(def.id);
          return sense(def.ratio ? new PyFloat(v / 1000) : v);
        }
        case 'get_gold':
          return sense(s.coins);
        case 'get_resource':
          return sense(s[resArg(name, args[0]!)]);
        case 'get_capacity': {
          const cap = world.capacity(resArg(name, args[0]!));
          return sense(Number.isFinite(cap) ? cap : null);
        }
        case 'is_energy_active':
          return sense(s.eco.energyActive);
        case 'set_energy_mode': {
          const m = args[0];
          const mode =
            m instanceof PyEnum && m.type === 'EnergyMode'
              ? ({ Off: 'off', Auto: 'auto', Reserve: 'reserve' } as const)[m.name as 'Off']
              : undefined;
          if (!mode) throw new HostError('set_energy_mode() espera um modo, como EnergyMode.Auto.');
          world.setEnergyMode(mode);
          return sense(null);
        }
        case 'set_energy_reserve': {
          const n = args[0];
          if (typeof n !== 'number' || !world.setEnergyReserve(n))
            throw new HostError('set_energy_reserve() espera um inteiro maior ou igual a zero.');
          return sense(null);
        }
        case 'get_level':
          return sense(s.level);
        case 'get_experience':
          return sense(s.xp);
        case 'get_tick':
          return sense(s.tick);
      }
      // Selo do Silêncio: cobra/recusa ANTES de enviar
      const hush =
        (name === 'send_message' || name === 'broadcast_message') && world.chal.inside()
          ? silenceCost(world)
          : 0;
      const response = guildCall(world, name, args, (arg) => resArg(name, arg));
      if (response) return hush ? { ...response, ticks: response.ticks + hush } : response;
      const base = baseCall(world, name, args, (arg) => resArg(name, arg));
      if (base) return base;
      throw new HostError(`A função ${name}() não existe no jogo.`);
    },
  };
  return Object.assign(host, { invoke: bindGameplay(host, SEMANTIC_OPERATIONS) });
}

export const visitCurrent = (world: World, stats: RunStats) => {
  const k = key(world.state.x, world.state.y);
  if (!stats.visited.includes(k)) stats.visited.push(k);
  stats.arena = Math.max(stats.arena, world.state.w);
};
