import { CONFIG, type EconomyVersion } from './config';
import { ChallengeSystem, type ChalState } from './challenges/system';
import { EndgameSystem, type EndgameProgress } from './endgame';
import {
  RESOURCE_IDS,
  STATE_NAME,
  emptyStock,
  enemyDef,
  fusionCores,
  runeMultiplier,
  type Cost,
  type EnemyId,
  type EnemyStateName,
  type Fusion,
  type Monster,
  type ResourceId,
  type Stock,
} from './creatures';
import type { Direction, GameEvent } from './events';
import {
  BASE_OBJECTIVES,
  DEV_OBJECTIVES,
  ENDGAME_OBJECTIVES,
  CHAL_OBJECTIVES,
  GUILD_OBJECTIVES,
  OBJECTIVES,
  emptyStats,
  type RunStats,
} from './objectives';
import { monsterDef } from './monsters';
import { DungeonSystem, newDunState, type DunState } from './dungeonSys';
import { EncounterSystem, newEncMeta, type EncMeta, type EncState } from './encounter';
import { skillRange } from './encounter';
import { nextRandom } from './rng';
import { upgradeCost, upgradeDef } from './upgrades';
import { createEconomy, record, validAmount, validCost, type EconomyState } from './economy';
import {
  arenaSize,
  blockReason,
  masteryBlock,
  techById,
  techCost,
  type MasteryId,
  type MasteryState,
} from './tech';
import {
  computeStats,
  heroAt,
  newHero,
  syncHero,
  type HeroState,
  type StatId,
  type StatMods,
  type Stats,
} from './hero';
import {
  SLOT_IDS,
  emptySpecial,
  equipmentTotals,
  gearDef,
  MAX_ENCHANTS,
  MAX_ITEMS,
  MAX_UPGRADE,
  enchantDef,
  newInventory,
  type EquipReason,
  type GearSpecial,
  type Inventory,
  type ItemInstance,
  type SlotId,
} from './equipment';
import {
  ENCHANT_TICKS,
  ITEM_COOLDOWN,
  ITEM_USE_TICKS,
  RECYCLE_RETURN,
  RECYCLE_TICKS,
  RECYCLE_UPGRADE_RETURN,
  UPGRADE_COST,
  UPGRADE_TICKS,
  itemDef,
  recipeDef,
} from './recipes';
import { effectDef, newSkills, skillDef, type EffectInst, type SkillDef, type SkillsState } from './skills';
import { mitigate, rollCrit, withCrit, type DamageType } from './combat';
import {
  ADVENTURER_FIELDS,
  FIRST_ADVENTURER,
  MAX_ADVENTURERS,
  type Adventurer,
  type AdventurerFields,
  type GuildState,
} from './guild';
import { GuildServices } from './guildServices';
import { BaseSystem, type BaseState } from './base';

export type Surface = 'stone' | 'circle';
/** slime: o slime renasce sozinho. summon: a célula foi limpa e só aceita invocações. */
export type CellMode = 'slime' | 'summon';

export interface Cell {
  alive: boolean;
  hp: number;
  respawnAt: number;
  variant: number;
  loot: Stock;
  surface: Surface;
  mode: CellMode;
  mon: Monster | null;
  /** bênção da água sagrada em milésimos (0..1000) */
  bless: number;
  /** usos acumulados do círculo mágico (economia v2: desgasta após N invocações derrotadas) */
  circleUses?: number;
}

export const TRAINING_KINDS = ['Slime', 'Skeleton', 'CrystalElemental', 'EnergyElemental'] as const;
export type TrainingKind = (typeof TRAINING_KINDS)[number];
const isTrainingKind = (k: string): k is TrainingKind => (TRAINING_KINDS as readonly string[]).includes(k);
/** Campo de treinamento: combate de risco contra uma variante de criatura. `rng` próprio (não perturba a produção). */
export interface TrainingState {
  active: boolean;
  kind: TrainingKind;
  /** há um inimigo vivo agora */
  present: boolean;
  enemyHp: number;
  /** tick do próximo ataque do inimigo */
  nextAttack: number;
  /** tick em que o próximo inimigo aparece */
  spawnAt: number;
  rng: number;
  kills: number;
}

export interface TrainingEnemyDef {
  hp: number;
  damage: number;
  type: DamageType;
  interval: number;
  xp: number;
  res: Partial<Record<DamageType, number>>;
}
export const trainingDef = (k: EnemyId): TrainingEnemyDef | undefined =>
  (CONFIG.training.enemies as Record<string, TrainingEnemyDef>)[k];

export interface SerpentState {
  active: boolean;
  trail: [number, number][];
  apple: [number, number];
  collected: number;
}

export interface WorldState {
  economyVersion?: EconomyVersion;
  mastery?: MasteryState;
  serpent?: SerpentState | null;
  endgame?: EndgameProgress;
  education?: import('./education').EducationProgress;
  experimental?: true;
  seed: number;
  rng: number;
  tick: number;
  level: number;
  xp: number;
  coins: number;
  jelly: number;
  bones: number;
  crystals: number;
  cores: number;
  energy: number;
  runes: number;
  water: number;
  catalyst: number;
  essence: number;
  /** ouro ancestral (07) */
  ancient: number;
  eco: EconomyState;
  techs: string[];
  /** A primeira derrota (na origem) paga a moeda de introdução diretamente. */
  introDone: boolean;
  /** Arena w×h. Origem (0,0); East = +x; North = +y; bordas circulares para o MOVIMENTO. */
  w: number;
  h: number;
  x: number;
  y: number;
  /** índice = y * w + x */
  cells: Cell[];
  objectives: string[];
  /** próximo id de criatura / fusão (identidades estáveis e determinísticas) */
  nextId: number;
  fusions: Fusion[];
  /** vida, mana e regeneração do aventureiro (implementação 05) */
  hero: HeroState;
  training: TrainingState;
  inv: Inventory;
  /** habilidades: recargas e efeitos ativos (05-D) */
  skills: SkillsState;
  /** consumíveis e materiais fabricados: id → quantidade (05-E) */
  bag: Record<string, number>;
  /** encontro de combate espacial ativo (06); nulo fora de encontros */
  enc: EncState | null;
  /** registro permanente dos encontros: vitórias, recordes, recompensas únicas e receitas liberadas */
  encMeta: EncMeta;
  /** masmorras de exploração (07): contexto ativo, masmorras persistidas e contador de labirintos */
  dun: DunState;
  guild?: GuildState;
  base?: BaseState;
  /** desafios e artefatos (impl. 11); ausente em campanhas que nunca entraram no Salão */
  chal?: ChalState;
}

interface AdventurerRuntime {
  dungeon: DungeonSystem;
  stats: RunStats;
  dirty: boolean;
  rpgObj: boolean;
  dunObj: boolean;
  due: number;
  gear: GearSpecial;
  prodBonus: number;
  gearMods: StatMods;
  extraMods: StatMods;
  mods: StatMods;
  statsFor: number;
  statsCache: Stats | null;
  lastHitWeak: boolean;
}

export interface ActionResult {
  ok: boolean;
  ticks: number;
}

export type BuyResult =
  | { ok: true }
  | {
      ok: false;
      reason: 'unknown' | 'owned' | 'locked' | 'mastery' | 'poor' | 'level' | 'jelly' | 'materials';
    };

export const DIRECTIONS: Record<Direction, { dx: number; dy: number }> = {
  North: { dx: 0, dy: 1 },
  East: { dx: 1, dy: 0 },
  South: { dx: 0, dy: -1 },
  West: { dx: -1, dy: 0 },
};
const DIR_LIST: Direction[] = ['North', 'East', 'South', 'West'];

const NEVER = Number.MAX_SAFE_INTEGER;
const mod = (n: number, m: number) => ((n % m) + m) % m;
const hasLoot = (l: Stock) =>
  l.coins > 0 ||
  l.jelly > 0 ||
  l.bones > 0 ||
  l.crystals > 0 ||
  l.cores > 0 ||
  l.energy > 0 ||
  l.runes > 0 ||
  l.water > 0 ||
  l.catalyst > 0 ||
  l.essence > 0;
const newCell = (variant: number, loot: Stock = emptyStock()): Cell => ({
  alive: true,
  hp: CONFIG.slime.hp,
  respawnAt: 0,
  variant,
  loot,
  surface: 'stone',
  mode: 'slime',
  mon: null,
  bless: 0,
});

export function newTraining(seed: number): TrainingState {
  return {
    active: false,
    kind: 'Slime',
    present: false,
    enemyHp: 0,
    nextAttack: 0,
    spawnAt: 0,
    rng: nextRandom((seed ^ 0x9e3779b9) >>> 0)[1],
    kills: 0,
  };
}

export function createWorldState(seed: number, economyVersion: EconomyVersion = 1): WorldState {
  const [variant, rng] = nextRandom(seed >>> 0);
  return {
    economyVersion,
    seed,
    rng,
    tick: 0,
    level: 1,
    xp: 0,
    coins: 0,
    jelly: 0,
    bones: 0,
    crystals: 0,
    cores: 0,
    energy: 0,
    runes: 0,
    water: 0,
    catalyst: 0,
    essence: 0,
    ancient: 0,
    eco: createEconomy(0),
    techs: ['attack'],
    introDone: false,
    w: 1,
    h: 1,
    x: 0,
    y: 0,
    cells: [newCell(variant)],
    objectives: [],
    nextId: 1,
    fusions: [],
    hero: newHero(1, 0),
    training: newTraining(seed),
    inv: newInventory(),
    skills: newSkills(),
    bag: {},
    enc: null,
    encMeta: newEncMeta(),
    dun: newDunState(),
  };
}

/** Motor determinístico: sem Date, sem Math.random, sem renderização. */
export class World {
  private pending: GameEvent[] = [];
  private techsRef: string[] | null = null;
  private holyOn = false;
  /** estatísticas podem ter mudado desde a última avaliação de objetivos */
  objDirty = true;
  objEvals = 0;
  objSkipped = 0;
  private openFor: string[] | null = null;
  private open: typeof OBJECTIVES = [];
  private fountainLvl = 0;
  private waterInterval: number = CONFIG.holy.interval;
  /** Estatísticas da execução atual (a Session aponta para as dela). */
  stats: RunStats = emptyStats();
  private statsFor = 0;
  private statsCache: Stats | null = null;
  private mods: StatMods = {};
  private gearMods: StatMods = {};
  private extraMods: StatMods = {};
  /** próximo tick com evento do RPG (ataque do inimigo, aparição, recuperação); Infinity = nenhum */
  private rpgDue = Infinity;
  /** propriedades especiais somadas dos equipamentos (cache; recalculado ao equipar/desequipar) */
  gear: GearSpecial = emptySpecial();
  private prodBonus = 0;
  adventurerId = FIRST_ADVENTURER;
  executionId = 0;
  readonly guildServices = new GuildServices(this);
  readonly base = new BaseSystem(this);
  readonly chal = new ChallengeSystem(this);
  readonly endgame = new EndgameSystem(this);
  private hostedEncounter: EncState | null = null;
  private guestPosition: { x: number; y: number; invulnerableUntil: number; lastTarget: number } | null =
    null;
  private membersRuntime = new Map<number, AdventurerRuntime>();
  /** combate espacial e inteligência dos monstros (06) */
  readonly encSys = new EncounterSystem(this);
  dunSys = new DungeonSystem(this);
  constructor(public state: WorldState) {
    this.recomputeEquipment(false);
    this.refreshRpg();
    for (const member of state.guild?.members ?? []) this.registerMember(member);
  }

  private captureAdventurer(): AdventurerRuntime {
    return {
      dungeon: this.dunSys,
      stats: this.stats,
      dirty: this.objDirty,
      rpgObj: this.rpgObj,
      dunObj: this.dunObj,
      due: this.rpgDue,
      gear: this.gear,
      prodBonus: this.prodBonus,
      gearMods: this.gearMods,
      extraMods: this.extraMods,
      mods: this.mods,
      statsFor: this.statsFor,
      statsCache: this.statsCache,
      lastHitWeak: this.lastHitWeak,
    };
  }

  private restoreAdventurer(r: AdventurerRuntime) {
    this.dunSys = r.dungeon;
    this.stats = r.stats;
    this.objDirty = r.dirty;
    this.rpgObj = r.rpgObj;
    this.dunObj = r.dunObj;
    this.rpgDue = r.due;
    this.gear = r.gear;
    this.prodBonus = r.prodBonus;
    this.gearMods = r.gearMods;
    this.extraMods = r.extraMods;
    this.mods = r.mods;
    this.statsFor = r.statsFor;
    this.statsCache = r.statsCache;
    this.lastHitWeak = r.lastHitWeak;
  }

  private swapAdventurerField<K extends keyof AdventurerFields>(member: Adventurer, key: K) {
    const active: AdventurerFields = this.state;
    const inactive: AdventurerFields = member;
    const old = active[key];
    active[key] = inactive[key];
    inactive[key] = old;
  }

  /** A fachada atende um aventureiro por chamada síncrona. Tick, células e estoque ficam no mesmo World. */
  asAdventurer<T>(id: number, callback: () => T): T {
    if (id === this.adventurerId) return callback();
    if (this.adventurerId !== FIRST_ADVENTURER) throw new Error('Troca aninhada de aventureiro.');
    const member = this.state.guild?.members[id - 2];
    const runtime = this.membersRuntime.get(id);
    if (!member || !runtime) throw new Error('Aventureiro desconhecido.');
    const primary = this.captureAdventurer();
    const eco = this.state.eco;
    const campaignDungeons = this.state.dun;
    const encounter = this.state.enc;
    const party = encounter?.active && member.team ? member.team : undefined;
    const mode = eco.energyMode;
    const reserve = eco.energyReserve;
    const energyActive = eco.energyActive;
    for (const key of ADVENTURER_FIELDS) this.swapAdventurerField(member, key);
    this.adventurerId = id;
    this.hostedEncounter = encounter;
    if (encounter && party) {
      this.guestPosition = {
        x: encounter.hx,
        y: encounter.hy,
        invulnerableUntil: encounter.invulnUntil,
        lastTarget: encounter.lastTarget,
      };
      [encounter.hx, encounter.hy, encounter.invulnUntil, encounter.lastTarget] = [
        party.x,
        party.y,
        party.invulnerableUntil,
        party.lastTarget,
      ];
      this.state.enc = encounter;
    }
    this.state.dun.sites = campaignDungeons.sites;
    this.state.dun.mazeSeq = campaignDungeons.mazeSeq;
    eco.energyMode = member.energyMode ?? 'off';
    eco.energyReserve = member.energyReserve ?? 0;
    eco.energyActive = false;
    this.restoreAdventurer(runtime);
    try {
      return callback();
    } finally {
      this.membersRuntime.set(id, this.captureAdventurer());
      member.energyMode = eco.energyMode;
      member.energyReserve = eco.energyReserve;
      eco.energyMode = mode;
      eco.energyReserve = reserve;
      eco.energyActive = energyActive;
      campaignDungeons.mazeSeq = this.state.dun.mazeSeq;
      this.state.dun.sites = {};
      this.state.dun.mazeSeq = 0;
      if (encounter && this.guestPosition) {
        if (encounter.active && this.state.enc === encounter && member.team) {
          member.team = {
            x: encounter.hx,
            y: encounter.hy,
            invulnerableUntil: encounter.invulnUntil,
            lastTarget: encounter.lastTarget,
          };
        } else delete member.team;
        [encounter.hx, encounter.hy, encounter.invulnUntil, encounter.lastTarget] = [
          this.guestPosition.x,
          this.guestPosition.y,
          this.guestPosition.invulnerableUntil,
          this.guestPosition.lastTarget,
        ];
        this.state.enc = null;
      }
      this.hostedEncounter = null;
      this.guestPosition = null;
      for (const key of ADVENTURER_FIELDS) this.swapAdventurerField(member, key);
      this.adventurerId = FIRST_ADVENTURER;
      this.restoreAdventurer(primary);
      if (this.state.enc && !this.state.enc.active) {
        this.state.enc = null;
        this.refreshRpg();
      }
      this.endgame.flushDeferred();
    }
  }

  get isEncounterGuest(): boolean {
    return this.guestPosition !== null;
  }

  adventurerHealth(id: number): number | undefined {
    if (id === this.adventurerId) return this.state.hero.hp;
    return this.state.guild?.members[(id === FIRST_ADVENTURER ? this.adventurerId : id) - 2]?.hero.hp;
  }

  joinPrimaryEncounter(id: number): ActionResult {
    const s = this.state;
    const host = this.hostedEncounter;
    const members = s.guild?.members;
    const member = members?.[this.adventurerId - 2];
    const fails = { ok: false, ticks: CONFIG.costs.invalid };
    if (
      id !== FIRST_ADVENTURER ||
      this.chal.inside() ||
      !host?.active ||
      !members ||
      !member ||
      s.enc?.active ||
      s.dun.active ||
      s.training.active ||
      s.hero.hp <= 0 ||
      members.filter((other) => other.team).length >= this.endgame.teamLimit() - 1
    )
      return fails;
    const dirs = [...DIR_LIST].map((d) => DIRECTIONS[d]);
    const place = dirs
      .map(({ dx, dy }) => ({ x: host.hx + dx, y: host.hy + dy }))
      .find(
        ({ x, y }) =>
          x >= 0 &&
          y >= 0 &&
          x < host.w &&
          y < host.h &&
          !host.foes.some((foe) => foe.x === x && foe.y === y) &&
          !members.some((other) => other.team?.x === x && other.team.y === y),
      );
    if (!place) return fails;
    member.team = { ...place, invulnerableUntil: 0, lastTarget: 0 };
    this.endgame.noteParticipant(member.id);
    this.guildObjective('guild_encounter');
    this.emit({ type: 'GUILD_JOINED_ENCOUNTER', tick: s.tick, contextId: `encounter:${host.id}` });
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }

  teamCell(x: number, y: number): boolean {
    if (this.guestPosition?.x === x && this.guestPosition.y === y) return true;
    if (this.adventurerId !== FIRST_ADVENTURER && !this.isEncounterGuest) return false;
    return !!this.state.guild?.members.some(
      (member) => member.id !== this.adventurerId && member.team?.x === x && member.team.y === y,
    );
  }

  encounterParty(): number[] {
    if (!this.state.enc?.active || (this.adventurerId !== FIRST_ADVENTURER && !this.isEncounterGuest))
      return [];
    return [
      FIRST_ADVENTURER,
      ...(this.state.guild?.members.flatMap((member) => (member.team ? [member.id] : [])) ?? []),
    ];
  }

  encounterAlly(id: number): { hp: number; x: number; y: number } | null {
    if (id === this.adventurerId || !this.encounterParty().includes(id)) return null;
    const members = this.state.guild?.members;
    if (id === FIRST_ADVENTURER && this.guestPosition) {
      return { hp: this.adventurerHealth(id) ?? 0, x: this.guestPosition.x, y: this.guestPosition.y };
    }
    const member = members?.[id - 2];
    return member?.team ? { ...member.team, hp: member.hero.hp } : null;
  }

  clearEncounterParty() {
    if (this.adventurerId !== FIRST_ADVENTURER && !this.isEncounterGuest) return;
    for (const member of this.state.guild?.members ?? []) delete member.team;
  }

  hitEncounterGuests(
    cells: readonly [number, number][],
    damage: number,
    type: DamageType,
    source: string,
    poison: number,
  ): number {
    if (this.adventurerId !== FIRST_ADVENTURER || !this.state.guild) return 0;
    let hit = 0;
    for (const member of this.state.guild.members) {
      const p = member.team;
      if (!p || p.invulnerableUntil > this.state.tick || !cells.some(([x, y]) => p.x === x && p.y === y))
        continue;
      this.asAdventurer(member.id, () => {
        hit += this.damageHero(damage, type, source);
        if (poison > 0 && this.state.hero.hp > 0) this.applyEffect('poisoned', poison, 500);
      });
    }
    return hit;
  }

  dungeonOccupied(kind: string): boolean {
    return !!this.state.guild?.members.some((member) => member.dun.active === kind);
  }

  private registerMember(member: Adventurer) {
    this.membersRuntime.set(member.id, {
      dungeon: new DungeonSystem(this),
      stats: emptyStats(),
      dirty: true,
      rpgObj: false,
      dunObj: false,
      due: Infinity,
      gear: emptySpecial(),
      prodBonus: 0,
      gearMods: {},
      extraMods: {},
      mods: {},
      statsFor: 0,
      statsCache: null,
      lastHitWeak: false,
    });
    this.asAdventurer(member.id, () => {
      this.recomputeEquipment(false);
      this.refreshRpg();
    });
  }

  /** Perfil inicial do recruta. A política de compra é aplicada pela guilda. */
  addAdventurer(id: number, name: string): Adventurer {
    const guild = this.state.guild;
    if (!guild || id !== guild.members.length + 2 || id > MAX_ADVENTURERS)
      throw new Error('Identidade inválida para o recruta.');
    const actor: Adventurer = {
      id,
      name,
      role: '',
      code: '',
      busyUntil: this.state.tick,
      x: 0,
      y: 0,
      level: 1,
      xp: 0,
      hero: newHero(1, this.state.tick),
      training: newTraining((this.state.seed ^ Math.imul(id, 7919)) >>> 0),
      inv: newInventory(),
      skills: newSkills(),
      bag: {},
      enc: null,
      dun: newDunState(),
    };
    guild.members.push(actor);
    this.registerMember(actor);
    return actor;
  }

  static create(seed: number) {
    return new World(createWorldState(seed));
  }

  get cell(): Cell {
    return this.state.cells[this.state.y * this.state.w + this.state.x]!;
  }
  cellAt(x: number, y: number): Cell | undefined {
    const s = this.state;
    return x < 0 || y < 0 || x >= s.w || y >= s.h ? undefined : s.cells[y * s.w + x];
  }
  /** Vizinho cardinal FÍSICO: não atravessa as bordas (diferente do movimento, que é circular). */
  neighbor(x: number, y: number, d: Direction): { x: number; y: number; cell: Cell } | undefined {
    const { dx, dy } = DIRECTIONS[d];
    const cell = this.cellAt(x + dx, y + dy);
    return cell ? { x: x + dx, y: y + dy, cell } : undefined;
  }
  private neighbors(x: number, y: number) {
    return DIR_LIST.map((d) => this.neighbor(x, y, d)).filter((n): n is NonNullable<typeof n> => !!n);
  }

  // ---------- aventureiro (vida, mana, atributos) ----------
  /** Atributos derivados (cache por nível; invalidar ao mudar equipamentos/efeitos). */
  derived(): Stats {
    const lvl = this.state.level;
    if (!this.statsCache || this.statsFor !== lvl) {
      this.statsCache = computeStats(lvl, this.mods);
      this.statsFor = lvl;
    }
    return this.statsCache;
  }
  stat(id: StatId): number {
    return this.derived()[id];
  }
  // ---------- equipamentos ----------
  /** Recalcula atributos e propriedades especiais a partir do que está equipado. Única porta de entrada dos modificadores. */
  recomputeEquipment(live = true) {
    const { stats: mods, special: sp } = equipmentTotals(this.state.inv);
    this.gear = sp;
    this.prodBonus = Math.min(sp.prodDamage, CONFIG.gear.maxProdDamage);
    this.gearMods = mods;
    if (live) this.applyMods();
    else this.combineMods(); // carga do save: não mexe no estado, só nos modificadores
  }
  private combineMods() {
    const all: Record<string, number> = { ...this.gearMods };
    for (const [k, v] of Object.entries(this.extraMods)) all[k] = (all[k] ?? 0) + (v ?? 0);
    for (const e of this.state.skills.fx) {
      const key =
        e.id === 'fury' || e.id === 'strength_up' ? 'attack' : e.id === 'defense_up' ? 'defense' : null;
      if (key) all[key] = (all[key] ?? 0) + e.power;
    }
    this.mods = all;
    this.statsCache = null;
  }
  private applyMods() {
    this.syncHero(); // contabiliza com os modificadores antigos
    this.combineMods();
    this.invalidateStats();
  }
  /** Dano na arena de produção: fixo (10) mais o bônus limitado de equipamentos de produção. */
  prodDamage(): number {
    return CONFIG.warrior.damage + this.prodBonus;
  }
  item(uid: number): ItemInstance | undefined {
    return this.state.inv.items.find((i) => i.uid === uid);
  }
  /** Concede uma instância nova (origem: fabricação ou migração). Devolve o uid, ou 0 se o limite técnico foi atingido. */
  grantItem(defId: string): number {
    const inv = this.state.inv;
    if (!gearDef(defId) || inv.items.length >= MAX_ITEMS) return 0;
    const uid = inv.nextItem++;
    inv.items = [...inv.items, { uid, def: defId, level: 0, ench: [] }];
    return uid;
  }
  equipBlock(uid: number): EquipReason | null {
    const s = this.state;
    if (!this.has('equipment')) return 'locked';
    if (s.hero.hp <= 0) return 'down';
    const inst = this.item(uid);
    const d = inst && gearDef(inst.def);
    if (!inst || !d) return 'unknown';
    if (s.level < d.minLevel) return 'level';
    if (SLOT_IDS.some((sl) => s.inv.equipped[sl] === uid)) return 'equipped';
    if (d.tech && !this.has(d.tech)) return 'locked';
    if (d.slot === 'offhand') {
      const w = s.inv.equipped.weapon;
      const wd = w === undefined ? undefined : gearDef(this.item(w)?.def ?? '');
      if (wd?.twoHanded) return 'two_handed';
    }
    if (d.twoHanded && s.inv.equipped.offhand !== undefined) return 'two_handed';
    return null;
  }
  /** Equipa; se o slot estava ocupado a peça antiga volta ao inventário (continua sendo a mesma instância). */
  equip(uid: number): { ok: boolean; ticks: number; reason?: EquipReason } {
    const why = this.equipBlock(uid);
    if (why) return { ok: false, ticks: CONFIG.costs.invalid, reason: why };
    const d = gearDef(this.item(uid)!.def)!;
    this.state.inv.equipped = { ...this.state.inv.equipped, [d.slot]: uid };
    this.recomputeEquipment();
    this.stats.equips++;
    this.rpgTouch();
    return { ok: true, ticks: CONFIG.gear.equipTicks };
  }
  unequip(slot: SlotId): { ok: boolean; ticks: number; reason?: EquipReason } {
    const s = this.state;
    if (!this.has('equipment')) return { ok: false, ticks: CONFIG.costs.invalid, reason: 'locked' };
    if (s.hero.hp <= 0) return { ok: false, ticks: CONFIG.costs.invalid, reason: 'down' };
    if (s.inv.equipped[slot] === undefined)
      return { ok: false, ticks: CONFIG.costs.invalid, reason: 'empty' };
    const { [slot]: _removed, ...rest } = s.inv.equipped;
    void _removed;
    s.inv.equipped = rest;
    this.recomputeEquipment();
    this.objDirty = true;
    return { ok: true, ticks: CONFIG.gear.equipTicks };
  }

  /** Bônus aditivos extras (efeitos temporários, testes) somados aos de equipamentos. */
  setStatMods(mods: StatMods) {
    this.extraMods = { ...mods };
    this.applyMods();
  }
  /** Contabiliza a regeneração até o tick atual (idempotente). */
  syncHero(): HeroState {
    syncHero(this.state.hero, this.state.tick, this.derived());
    return this.state.hero;
  }
  /** Muda atributos mantendo a regeneração consistente: contabiliza com os atributos ANTIGOS antes de trocar. */
  invalidateStats() {
    this.syncHero();
    this.statsCache = null;
    this.derived();
    const h = this.state.hero;
    h.hp = Math.min(h.hp, this.stat('maxHealth'));
    h.mana = Math.min(h.mana, this.stat('maxMana'));
  }
  health(): number {
    return this.syncHero().hp;
  }
  mana(): number {
    return this.syncHero().mana;
  }
  isAlive(): boolean {
    return this.health() > 0;
  }
  /** Cura autorizada: nunca passa da vida máxima; devolve quanto foi realmente curado. Morto não é curado aqui. */
  heal(n: number): number {
    if (!validAmount(n) || n === 0) return 0;
    const h = this.syncHero();
    if (h.hp <= 0) return 0;
    const got = Math.min(n, this.stat('maxHealth') - h.hp);
    h.hp += got;
    return got;
  }
  restoreMana(n: number): number {
    if (!validAmount(n) || n === 0) return 0;
    const h = this.syncHero();
    const got = Math.min(n, this.stat('maxMana') - h.mana);
    h.mana += got;
    return got;
  }
  /** Gasto atômico de mana: ou paga tudo ou não altera nada. Nunca negativo. */
  spendMana(n: number): boolean {
    if (!validAmount(n)) return false;
    const h = this.syncHero();
    if (h.mana < n) return false;
    h.mana -= n;
    return true;
  }

  /** Custo de uma ação física, reduzido pelas melhorias de reflexo. */
  scale(base: number): number {
    const t = this.state.techs;
    const m = t.includes('swift2') ? CONFIG.swift.swift2 : t.includes('swift1') ? CONFIG.swift.swift1 : 1;
    return Math.max(1, Math.round(base * m));
  }

  has(tech: string) {
    return this.state.techs.includes(tech);
  }
  level(id: string): number {
    return this.state.eco.upgrades[id] ?? 0;
  }
  /**
   * Duração de uma ação elegível (atacar, coletar, mover, limpar, trocar). Cobrança atômica de energia no INÍCIO da ação;
   * sem energia (ou modo desligado) a ação segue na velocidade normal. O bônus é aplicado uma única vez, sobre a duração já
   * reduzida pelas melhorias de velocidade. Sensores e instruções puras nunca passam por aqui.
   */
  act(base: number, cut = 0): number {
    const s = this.state;
    const e = s.eco;
    let scaled = this.scale(cut ? Math.max(1, Math.round((base * (1000 - cut)) / 1000)) : base);
    if (
      s.endgame &&
      (this.endgame.event?.type === 'overload' ||
        this.endgame.hasRule('unstable_energy') ||
        (s.dun.active === 'abyss' && !!this.endgame.attempt?.modifiers.includes('Energia instável')))
    )
      scaled = Math.ceil(scaled * 1.15);
    if (e.energyMode === 'off' || !this.has('energy_control')) {
      e.energyActive = false;
      return scaled;
    }
    const E = CONFIG.energy;
    const eff = Math.max(
      E.minConsumption,
      1 - E.efficiencyStep * this.level('energy_efficiency') - this.gear.energyEff / 1000,
    );
    const milli = Math.round(scaled * E.milliPerTick * eff);
    const reserve = e.energyMode === 'reserve' ? e.energyReserve * 1000 : 0;
    const available = s.energy - (this.guildServices.state ? this.guildServices.reserved('energy', true) : 0);
    if (available * 1000 - e.energyFrac - reserve < milli) {
      e.energyActive = false;
      return scaled;
    }
    const total = e.energyFrac + milli;
    const units = Math.floor(total / 1000);
    e.energyFrac = total % 1000;
    if (units > 0 && this.spend({ energy: units })) this.stats.energySpent += units;
    e.energyActive = true;
    this.stats.energizedActions++;
    if (e.energyMode === 'reserve' && e.energyReserve > 0) this.stats.reserveActions++;
    const factor = Math.max(E.minSpeed, E.speed * Math.pow(E.speedStep, this.level('action_speed')));
    return Math.max(1, Math.round(scaled * factor));
  }
  setEnergyMode(mode: 'off' | 'auto' | 'reserve') {
    this.state.eco.energyMode = mode;
    if (mode === 'off') this.state.eco.energyActive = false;
  }
  setEnergyReserve(n: number): boolean {
    if (!validAmount(n)) return false;
    this.state.eco.energyReserve = Math.min(n, this.state.eco.caps.energy);
    return true;
  }
  upgradeBlock(id: string): string | null {
    const def = upgradeDef(id);
    if (!def) return 'unknown';
    if (!this.has(def.requires)) return 'locked';
    const lvl = this.level(id);
    if (lvl >= def.max) return 'max';
    return this.canAfford(upgradeCost(def, lvl)) ? null : 'poor';
  }
  /** Melhoria repetível: validada e cobrada pelo motor (mesma regra para interface e scripts). */
  upgrade(id: string): { ok: boolean; reason?: string; level?: number } {
    const why = this.upgradeBlock(id);
    if (why) return { ok: false, reason: why };
    const def = upgradeDef(id)!;
    const lvl = this.level(id);
    this.spend(upgradeCost(def, lvl));
    const s = this.state;
    s.eco.upgrades = { ...s.eco.upgrades, [id]: lvl + 1 };
    this.recomputeCaps();
    this.emit({ type: 'UPGRADE_BOUGHT', tick: s.tick, id, level: lvl + 1 });
    return { ok: true, level: lvl + 1 };
  }
  recomputeCaps() {
    const e = this.state.eco;
    const warehouse = this.state.base ? this.base.installedLevels('Warehouse') : 0;
    const tower = this.state.base ? this.base.installedLevels('ArcaneTower') : 0;
    e.caps.energy =
      CONFIG.energy.baseCapacity +
      CONFIG.energy.storageStep * this.level('energy_storage') +
      warehouse * 30 +
      tower * 45;
    e.caps.water =
      CONFIG.holy.baseCapacity + CONFIG.holy.capacityStep * this.level('holy_reservoir') + warehouse * 10;
  }
  /** Geração passiva: avança só com o tempo simulado (pausa congela; nada acumula por tempo real). */
  /** Intervalo da fonte no nível atual (recalculado só quando o nível muda). */
  private waterIntervalNow(): number {
    const lvl = this.state.eco.upgrades['holy_fountain'] ?? 0;
    if (lvl !== this.fountainLvl) {
      const H = CONFIG.holy;
      this.fountainLvl = lvl;
      this.waterInterval = Math.max(H.minInterval, Math.round(H.interval * Math.pow(H.fountainStep, lvl)));
    }
    return this.waterInterval;
  }
  private passiveWater() {
    const e = this.state.eco;
    if (++e.waterProgress >= this.waterIntervalNow()) {
      e.waterProgress = 0;
      this.deposit('water', 1);
    }
  }
  /** Fabrica catalisadores: n fabricações, cada uma 4 gelatina + 2 ossos + 1 cristal → 3 catalisadores. Atômico. */
  craftCatalyst(n: number): ActionResult {
    const K = CONFIG.catalyst;
    if (!this.has('catalysts') || !Number.isSafeInteger(n) || n < 1 || n > K.maxBatch)
      return { ok: false, ticks: CONFIG.costs.invalid };
    const cost: Cost = {};
    for (const [k, v] of Object.entries(K.recipe)) cost[k as keyof Cost] = v * n;
    if (!this.canAfford(cost) || this.state.catalyst + K.yield * n > this.capacity('catalyst'))
      return { ok: false, ticks: CONFIG.costs.invalid };
    this.spend(cost);
    this.deposit('catalyst', K.yield * n);
    this.stats.catalystsCrafted += K.yield * n;
    this.emit({ type: 'CATALYST_CRAFTED', tick: this.state.tick, crafts: n, produced: K.yield * n });
    return { ok: true, ticks: K.craftTicks * n };
  }
  /** Usa 1 catalisador na criatura em materialização da célula: remove 20% do trabalho base (1× por criatura) e soma corrupção. */
  useCatalyst(): ActionResult {
    const K = CONFIG.catalyst;
    const s = this.state;
    if (this.blocked() || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const m = this.cell.mon;
    if (!this.has('catalysts') || !m || m.state !== 'MATERIALIZING' || m.cat || !this.spend({ catalyst: 1 }))
      return { ok: false, ticks: CONFIG.costs.invalid };
    m.cat = true;
    m.work = Math.max(0, m.work - Math.round(this.matTicks(m.type) * 1000 * K.workCut));
    s.eco.corruption++;
    const corrupted = s.eco.corruption >= K.corruptionThreshold;
    if (corrupted) {
      m.corrupt = true;
      s.eco.corruption = 0;
    }
    this.stats.catalystsUsed++;
    this.emit({ type: 'CATALYST_USED', tick: s.tick, x: s.x, y: s.y, corrupted });
    return { ok: true, ticks: K.useTicks };
  }
  /** Aplica água sagrada na célula atual: +25% de bênção, custo de 1 água. Inválido se vazio ou já em 100%. */
  useHolyWater(): ActionResult {
    const s = this.state;
    if (this.blocked() || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    if (!this.has('holy_apply')) return { ok: false, ticks: CONFIG.costs.invalid };
    const c = this.cell;
    if (this.isV2 && c.bless >= 800) {
      // na v2, regar célula já saturada desperdiça 1 água sagrada (força get_blessing())
      if (!this.spend({ water: 1 })) return { ok: false, ticks: CONFIG.costs.invalid };
      this.stats.waterWasted++;
      this.stats.wasteTotal++;
      return { ok: false, ticks: CONFIG.costs.useWater };
    }
    if (c.bless >= 1000 || !this.spend({ water: 1 })) return { ok: false, ticks: CONFIG.costs.invalid };
    c.bless = Math.min(1000, c.bless + CONFIG.holy.applyBonus);
    this.stats.waterApplied++;
    this.emit({ type: 'WATER_APPLIED', tick: s.tick, x: s.x, y: s.y, bless: c.bless });
    return { ok: true, ticks: CONFIG.costs.useWater };
  }
  /** Capacidade de armazenamento do recurso (Infinity quando não há limite). */
  capacity(id: ResourceId): number {
    if (id === 'energy') return this.state.eco.caps.energy;
    if (id === 'water') return this.state.eco.caps.water;
    return Infinity;
  }
  /** Entrada de recurso (autoridade única): respeita capacidade, registra produção e desperdício. Devolve o que coube. */
  deposit(id: ResourceId, n: number): number {
    const s = this.state;
    if (!validAmount(n) || n === 0) return 0;
    const room = Math.max(0, this.capacity(id) - s[id]);
    const stored = Math.min(n, room);
    s[id] += stored;
    if (stored && s.base) this.base.wake();
    record(s.eco.ledger, s.tick, 0, id, n);
    const st = this.stats;
    this.objDirty = true; // depósitos também ocorrem em tick() (fonte de água)
    st.deposits++;
    st.produced[id] = (st.produced[id] ?? 0) + stored;
    if (id === 'energy') st.energyGained += stored;
    if (n > stored) {
      record(s.eco.ledger, s.tick, 2, id, n - stored);
      st.wasteTotal += n - stored;
      if (id === 'water') st.waterWasted += n - stored;
    }
    return stored;
  }
  /** Custo atômico: ou paga tudo ou não altera nada. Nunca deixa estoque negativo. */
  canAfford(cost: Cost): boolean {
    if (!validCost(cost)) return false;
    if (this.guildServices.state)
      return RESOURCE_IDS.every((k) => !cost[k] || this.availableStock(k) >= cost[k]);
    return RESOURCE_IDS.every((k) => this.state[k] >= (cost[k] ?? 0));
  }
  spend(cost: Cost): boolean {
    const s = this.state;
    if (!this.canAfford(cost)) return false;
    for (const k of RESOURCE_IDS) {
      const v = cost[k] ?? 0;
      if (v === 0) continue;
      if (this.guildServices.state) this.guildServices.consume(k, v);
      s[k] -= v;
      record(s.eco.ledger, s.tick, 1, k, v);
    }
    return true;
  }
  stock(id: ResourceId): number {
    return this.state[id];
  }
  private availableStock(id: ResourceId): number {
    return this.state[id] - this.guildServices.reserved(id, true);
  }

  private get isV2(): boolean {
    return (this.state.economyVersion ?? 1) >= 2;
  }

  /** Registra progresso permanente de maestria no estado do mundo (usado pelos portões da árvore v2). */
  noteMastery(key: MasteryId, val: number, mode: 'inc' | 'max' = 'inc'): void {
    const m = (this.state.mastery ??= {});
    const cur = m[key] ?? 0;
    const next = mode === 'max' ? Math.max(cur, val) : cur + val;
    if (next !== cur) m[key] = next;
  }

  private matTicks(type: EnemyId): number {
    if (this.isV2) {
      const m = CONFIG.v2.materialization as Partial<Record<EnemyId, number>>;
      if (m[type] !== undefined) return m[type]!;
    }
    return enemyDef(type)!.materializationTicks;
  }

  /** Taxa de materialização por tick (milésimos). Compartilhada entre tick() e skipIdle() para determinismo exato. */
  private matRate(
    index: number,
    c: Cell,
    m: Monster,
  ): { rate: number; adjSlow: boolean; unblessedSlow: boolean } {
    let rate = 1000 + CONFIG.holy.maxBonus * c.bless;
    let adjSlow = false;
    let unblessedSlow = false;
    if (this.isV2) {
      if (m.type === 'CrystalElemental' && c.bless === 0) {
        rate = CONFIG.v2.crystalUnblessedRate;
        unblessedSlow = true;
      } else if (m.type === 'Skeleton') {
        const w = this.state.w;
        const adj = this.neighbors(index % w, Math.floor(index / w)).filter(
          (q) =>
            q.cell.mon?.type === 'Skeleton' &&
            (q.cell.mon.state === 'MATERIALIZING' || q.cell.mon.state === 'READY'),
        ).length;
        if (adj > 0) {
          rate = Math.max(125, Math.floor(rate / (1 << adj)));
          adjSlow = true;
        }
      }
    }
    return { rate, adjSlow, unblessedSlow };
  }

  private missTicks(): number {
    return this.scale(this.isV2 ? CONFIG.v2.attackMiss : CONFIG.costs.attackMiss);
  }

  /** Avança 1 tick de tempo simulado. Ordem estável: células por índice. */
  /**
   * Avança até `max` ticks em que, comprovadamente, `tick()` não faria nada além de acumular progresso
   * (nenhum respawn, materialização concluída, decaimento de bênção ou produção de água). Equivale exatamente a chamar
   * `tick()` esse número de vezes; os eventos continuam acontecendo no mesmo tick, via `tick()`. Devolve quantos ticks pulou.
   */
  skipIdle(max: number): number {
    const s = this.state;
    if (max <= 0) return 0;
    if (this.techsRef !== s.techs) {
      this.techsRef = s.techs;
      this.holyOn = s.techs.includes('holy_spring');
    }
    const t0 = s.tick;
    // primeiro tick (valor após o incremento) em que algo acontece
    let first = t0 + max + 1;
    if (s.base) first = Math.min(first, this.base.nextDue());
    if (s.chal) first = Math.min(first, this.chal.nextDue());
    if (s.endgame?.events) first = Math.min(first, this.endgame.nextDue());
    if (this.holyOn) {
      const left = Math.max(1, this.waterIntervalNow() - s.eco.waterProgress);
      first = Math.min(first, t0 + left);
    }
    if (this.rpgDue !== Infinity) first = Math.min(first, this.rpgDue);
    if (this.membersRuntime.size)
      for (const actor of this.membersRuntime.values()) first = Math.min(first, actor.due);
    let blessed = false;
    for (let i = 0; i < s.cells.length; i++) {
      const c = s.cells[i]!;
      if (c.bless > 0) blessed = true;
      const m = c.mon;
      if (m === null) {
        if (!c.alive && c.mode === 'slime') first = Math.min(first, Math.max(c.respawnAt, t0 + 1));
      } else if (m.state === 'MATERIALIZING') {
        const { rate } = this.matRate(i, c, m);
        first = Math.min(first, t0 + Math.max(1, Math.ceil(m.work / rate)));
      }
    }
    if (blessed)
      first = Math.min(first, (Math.floor(t0 / CONFIG.holy.decayEvery) + 1) * CONFIG.holy.decayEvery);
    const k = Math.min(max, first - t0 - 1);
    if (k <= 0) return 0;
    for (let i = 0; i < s.cells.length; i++) {
      const c = s.cells[i]!;
      const m = c.mon;
      if (m !== null && m.state === 'MATERIALIZING') {
        const { rate, adjSlow, unblessedSlow } = this.matRate(i, c, m);
        m.work -= rate * k;
        m.readyAt = t0 + k + Math.ceil(m.work / rate);
        if (adjSlow) this.stats.skeletonAdjSlow += k;
        if (unblessedSlow) this.stats.crystalUnblessedSlow += k;
      }
    }
    if (this.holyOn) s.eco.waterProgress += k;
    s.tick = t0 + k;
    return k;
  }

  tick(): void {
    const s = this.state;
    s.tick++;
    const { cells, tick, w } = s;
    if (this.techsRef !== s.techs) {
      this.techsRef = s.techs;
      this.holyOn = s.techs.includes('holy_spring');
    }
    if (this.holyOn) this.passiveWater();
    if (tick >= this.rpgDue) this.rpgEvents();
    if (this.membersRuntime.size)
      for (const [id, actor] of this.membersRuntime) {
        if (tick >= actor.due) this.asAdventurer(id, () => this.rpgEvents());
      }
    const decay = tick % CONFIG.holy.decayEvery === 0;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i]!;
      if (decay && c.bless > 0) c.bless = Math.max(0, c.bless - CONFIG.holy.decayAmount);
      const m = c.mon;
      if (m === null) {
        // caminho quente: só slimes mortos têm algo a fazer (coordenadas calculadas só quando há evento)
        if (c.alive || c.mode !== 'slime' || tick < c.respawnAt) continue;
        const [variant, rng] = nextRandom(s.rng);
        s.rng = rng;
        const fresh = newCell(variant, c.loot);
        fresh.surface = c.surface;
        cells[i] = fresh;
        this.emit({ type: 'ENEMY_RESPAWNED', tick, x: i % w, y: Math.floor(i / w) });
      } else if (m.state === 'MATERIALIZING') {
        // progresso acumulado: a bênção vigente em CADA tick define o ritmo (lotes diferentes dão o mesmo resultado)
        const { rate, adjSlow, unblessedSlow } = this.matRate(i, c, m);
        if (adjSlow) this.stats.skeletonAdjSlow++;
        if (unblessedSlow) this.stats.crystalUnblessedSlow++;
        m.work -= rate;
        if (m.work > 0) {
          m.readyAt = tick + Math.ceil(m.work / rate);
          continue;
        }
        m.work = 0;
        m.readyAt = tick;
        if (c.bless > 0) {
          this.stats.blessedMaterializations++;
          this.noteMastery('blessedMaterializations', 1);
          this.objDirty = true;
        }
        m.state = m.willFail ? 'FAILED' : 'READY';
        this.emit({
          type: 'MATERIALIZED',
          tick,
          x: i % w,
          y: Math.floor(i / w),
          enemy: m.type,
          ok: !m.willFail,
        });
      }
    }
    if (s.base && this.base.nextDue() <= tick) this.base.advance();
    if (s.chal && this.chal.nextDue() <= tick) this.chal.advance();
    if (s.endgame?.events && this.endgame.nextDue() <= tick) this.endgame.advanceEvent();
  }

  // ---------- crafting, alquimia, melhorias (05-E) ----------
  itemCount(id: string): number {
    return this.state.bag[id] ?? 0;
  }
  /** Custo total de n unidades (nulo se a receita não existe ou n é inválido). */
  recipeCost(id: string, n = 1): Cost | null {
    const r = recipeDef(id);
    if (!r || !Number.isSafeInteger(n) || n < 1 || n > r.maxBatch) return null;
    const c: Cost = {};
    for (const [k, v] of Object.entries(r.cost)) c[k as keyof Cost] = (v ?? 0) * n;
    return c;
  }
  craftBlock(id: string, n: number): string | null {
    const r = recipeDef(id);
    if (!r) return 'unknown';
    if (!this.has(r.tech)) return 'locked';
    if (this.blocked() || this.sequenceLocked()) return 'busy';
    if (r.unlock && !this.state.encMeta.recipes.includes(r.unlock)) return 'locked';
    const cost = this.recipeCost(id, n);
    if (!cost) return 'quantity';
    if (r.out.kind === 'item') {
      const d = itemDef(r.out.id);
      if (!d || this.itemCount(d.id) + n > d.cap) return 'full';
    } else if (this.state.inv.items.length + n > MAX_ITEMS) return 'full';
    return this.canAfford(cost) ? null : 'poor';
  }
  /** Fabrica n unidades. Atômico: ou paga tudo e entrega tudo, ou não muda nada. */
  craft(id: string, n = 1): ActionResult {
    if (this.craftBlock(id, n) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const r = recipeDef(id)!;
    this.spend(this.recipeCost(id, n)!);
    if (r.out.kind === 'item')
      this.state.bag = { ...this.state.bag, [r.out.id]: this.itemCount(r.out.id) + n };
    else for (let i = 0; i < n; i++) this.grantItem(r.out.def);
    this.stats.crafts += n;
    this.rpgTouch();
    this.emit({ type: 'ITEM_CRAFTED', tick: this.state.tick, item: id, count: n });
    return { ok: true, ticks: r.ticks * n };
  }
  itemUseBlock(id: string): string | null {
    const d = itemDef(id);
    if (!d) return 'unknown';
    if (!this.has('alchemy')) return 'locked';
    if (this.state.hero.hp <= 0) return 'down';
    if (this.itemCount(id) < 1) return 'none';
    if (this.state.endgame?.active && this.endgame.suppliesLeft() === 0) return 'limit';
    if (this.cooldownLeft('potion') > 0) return 'cooldown';
    if (d.heal && this.health() >= this.stat('maxHealth')) return 'full';
    if (d.mana && this.mana() >= this.stat('maxMana')) return 'full';
    if (d.cure && !d.cure.some((c) => this.effect(c))) return 'full';
    return null;
  }
  /** Usa 1 unidade (só por código). Nunca cura acima do máximo; falha não consome nada. */
  useItem(id: string): ActionResult {
    if (this.itemUseBlock(id) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const d = itemDef(id)!;
    this.state.bag = { ...this.state.bag, [id]: this.itemCount(id) - 1 };
    this.state.skills.cd.potion = this.state.tick + ITEM_COOLDOWN;
    if (d.heal) this.heal(d.heal);
    if (d.mana) this.restoreMana(d.mana);
    if (d.effect) this.applyEffect(d.effect.id, d.effect.power);
    if (d.cure) {
      this.state.skills.fx = this.state.skills.fx.filter((e) => !d.cure!.includes(e.id));
      this.stats.cures++;
      this.fxChanged();
    }
    this.encSys.noteItem();
    if (this.state.endgame?.active) this.endgame.noteSupply();
    this.stats.potionsUsed++;
    this.rpgTouch();
    this.emit({ type: 'ITEM_USED', tick: this.state.tick, item: id });
    return { ok: true, ticks: ITEM_USE_TICKS };
  }
  gearUpgradeBlock(uid: number): string | null {
    if (!this.has('gear_upgrade')) return 'locked';
    if (this.blocked()) return 'busy';
    const inst = this.item(uid);
    if (!inst) return 'unknown';
    if (inst.level >= MAX_UPGRADE) return 'max';
    return this.canAfford(UPGRADE_COST[inst.level]!) ? null : 'poor';
  }
  upgradeItem(uid: number): ActionResult {
    if (this.gearUpgradeBlock(uid) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const inst = this.item(uid)!;
    this.spend(UPGRADE_COST[inst.level]!);
    inst.level++;
    this.recomputeEquipment();
    this.stats.upgrades++;
    this.rpgTouch();
    this.emit({ type: 'GEAR_UPGRADED', tick: this.state.tick, uid, level: inst.level });
    return { ok: true, ticks: UPGRADE_TICKS };
  }
  enchantBlock(uid: number, id: string): string | null {
    const e = enchantDef(id);
    if (!e) return 'unknown_enchant';
    if (!this.has(e.tech)) return 'locked';
    if (this.blocked()) return 'busy';
    const inst = this.item(uid);
    if (!inst) return 'unknown';
    if (inst.ench.includes(id)) return 'repeated';
    if (inst.ench.length >= MAX_ENCHANTS) return 'max';
    return this.canAfford(e.cost) ? null : 'poor';
  }
  enchantItem(uid: number, id: string): ActionResult {
    if (this.enchantBlock(uid, id) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    this.spend(enchantDef(id)!.cost);
    const inst = this.item(uid)!;
    inst.ench = [...inst.ench, id];
    this.recomputeEquipment();
    this.objDirty = true;
    return { ok: true, ticks: ENCHANT_TICKS };
  }
  /** O que reciclar devolve: metade do custo de fabricação + 30% das melhorias. Sem receita (peça inicial): nada. */
  recycleRefund(uid: number): Cost {
    const inst = this.item(uid);
    const out: Cost = {};
    if (!inst) return out;
    const add = (c: Cost, frac: number) => {
      for (const [k, v] of Object.entries(c))
        out[k as keyof Cost] = (out[k as keyof Cost] ?? 0) + Math.floor(((v ?? 0) * frac) / 1000);
    };
    const r = recipeDef(inst.def);
    if (r) add(r.cost, RECYCLE_RETURN);
    for (let i = 0; i < inst.level; i++) add(UPGRADE_COST[i]!, RECYCLE_UPGRADE_RETURN);
    return out;
  }
  recycleBlock(uid: number): string | null {
    if (!this.has('recycling')) return 'locked';
    if (this.blocked()) return 'busy';
    if (!this.item(uid)) return 'unknown';
    if (SLOT_IDS.some((sl) => this.state.inv.equipped[sl] === uid)) return 'equipped';
    return null;
  }
  recycleItem(uid: number): ActionResult {
    if (this.recycleBlock(uid) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const refund = this.recycleRefund(uid);
    this.state.inv.items = this.state.inv.items.filter((i) => i.uid !== uid);
    for (const [k, v] of Object.entries(refund)) if (v) this.deposit(k as ResourceId, v);
    this.rpgTouch();
    this.stats.recycles++;
    this.emit({ type: 'GEAR_RECYCLED', tick: this.state.tick, uid });
    return { ok: true, ticks: RECYCLE_TICKS };
  }

  // ---------- efeitos e habilidades (05-D) ----------
  effect(id: string): EffectInst | undefined {
    return this.state.skills.fx.find((e) => e.id === id);
  }
  effectLeft(id: string): number {
    const e = this.effect(id);
    return e ? Math.max(0, e.until - this.state.tick) : 0;
  }
  /** Aplica ou renova (nunca empilha): duração volta ao máximo e vale o maior `power`. */
  applyEffect(id: string, power: number, duration?: number) {
    const d = effectDef(id);
    if (!d) return;
    const s = this.state;
    const until = s.tick + (duration ?? d.duration);
    const cur = this.effect(id);
    const next = d.period ? s.tick + d.period : 0;
    if (cur) {
      cur.until = until;
      cur.power = Math.max(cur.power, power);
      if (d.period && cur.next === 0) cur.next = next;
    } else s.skills.fx = [...s.skills.fx, { id, until, next, power }];
    this.fxChanged();
    this.emit({ type: 'EFFECT_APPLIED', tick: s.tick, effect: id, until });
  }
  private clearEffects(target?: 'hero' | 'enemy') {
    const keep = this.state.skills.fx.filter((e) => target && effectDef(e.id)?.target !== target);
    if (keep.length === this.state.skills.fx.length) return;
    this.state.skills.fx = keep;
    this.fxChanged();
  }
  /** Efeitos mudaram: atributos derivados e agenda do RPG precisam ser recalculados. */
  private fxChanged() {
    this.applyMods();
    this.refreshRpg();
    this.objDirty = true;
  }
  /** Resistência efetiva do inimigo de treino, já com Vulnerabilidade. */
  private enemyRes(type: DamageType): number {
    const t = this.state.training;
    const base = trainingDef(t.kind)?.res[type] ?? 0;
    return this.effect('vulnerable') ? base - 300 : base;
  }
  manaCost(base: number): number {
    return Math.max(1, Math.ceil((base * (1000 - Math.min(this.gear.manaCut, 500))) / 1000));
  }
  cooldownLeft(id: string): number {
    return Math.max(0, (this.state.skills.cd[id] ?? 0) - this.state.tick);
  }
  /** Motivo pelo qual não dá para lançar agora (ou nulo). */
  castBlock(id: string, target?: number): string | null {
    const d = skillDef(id);
    if (!d) return 'unknown';
    if (!this.has(d.tech)) return 'locked';
    if (this.state.hero.hp <= 0) return 'down';
    if (this.cooldownLeft(id) > 0) return 'cooldown';
    if (d.needsEnemy) {
      if (this.state.enc?.active) {
        if (d.charge) {
          const r = this.encSys.chargeBlock(target);
          if (r) return r;
        } else if (!this.encSys.pick(skillRange(d.damage?.scale ?? 'attack'), target))
          return target !== undefined && this.encSys.foe(target) ? 'range' : 'no_enemy';
      } else if (this.state.dun.active) {
        if (d.charge) return 'no_enemy';
        if (!this.dunSys.inRange(skillRange(d.damage?.scale ?? 'attack')))
          return this.dunSys.minoVisible() ? 'range' : 'no_enemy';
      } else if (d.charge || !(this.state.training.active && this.state.training.present)) return 'no_enemy';
    }
    if (this.mana() < this.manaCost(d.mana)) return 'mana';
    if (d.heal && this.health() >= this.stat('maxHealth')) return 'full';
    return null;
  }
  /** Lança: paga mana, inicia a recarga, aplica efeitos. Atômico: se falhar nada muda. */
  private startCast(d: SkillDef) {
    this.spendMana(this.manaCost(d.mana));
    this.state.skills.cd[d.id] = this.state.tick + d.cooldown;
    this.stats.skillCasts++;
    this.stats.casts[d.id] = (this.stats.casts[d.id] ?? 0) + 1;
    this.rpgTouch();
    this.emit({ type: 'SKILL_CAST', tick: this.state.tick, skill: d.id });
  }

  healAlly(id: number): ActionResult {
    const bad = { ok: false, ticks: CONFIG.costs.invalid };
    const enc = this.state.enc;
    const position = this.encounterAlly(id);
    const d = skillDef('heal')!;
    if (
      !enc ||
      !position ||
      !this.has('guild_aid') ||
      this.state.hero.hp <= 0 ||
      !position.hp ||
      Math.abs(position.x - enc.hx) + Math.abs(position.y - enc.hy) > 2 ||
      this.cooldownLeft(d.id) ||
      this.mana() < this.manaCost(d.mana)
    )
      return bad;
    const target = this.state.guild?.members[(id === FIRST_ADVENTURER ? this.adventurerId : id) - 2];
    if (!target) return bad;
    const mods = equipmentTotals(target.inv).stats;
    const attributes = computeStats(target.level, mods);
    const h = heroAt(target.hero, this.state.tick, target.level, mods);
    const amount = Math.min(d.heal!, attributes.maxHealth - h.hp);
    if (amount <= 0) return bad;
    this.startCast(d);
    Object.assign(target.hero, h, { hp: h.hp + amount });
    return { ok: true, ticks: d.ticks };
  }

  cast(id: string, target?: number): ActionResult {
    const d = skillDef(id);
    if (!d || this.castBlock(id, target) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const s = this.state;
    const t = s.training;
    const inEnc = !!s.enc?.active;
    const inDun = s.dun.active !== null;
    this.startCast(d);
    if (d.heal) this.heal(d.heal);
    if (d.apply) {
      const tg = effectDef(d.apply.effect)?.target;
      if (tg === 'hero' || (!inEnc && t.active && t.present))
        this.applyEffect(d.apply.effect, d.apply.power, d.apply.duration);
    }
    if (inEnc && d.damage) {
      const dm = d.damage;
      const e = s.enc!;
      const f = d.charge
        ? (this.encSys.foe(target ?? -1) ?? this.encSys.pick(3)!)
        : this.encSys.pick(skillRange(dm.scale), target)!;
      const roll = rollCrit(this.stat('critChance'), e.rng);
      e.rng = roll.rng;
      const base = Math.floor((this.stat(dm.scale) * dm.mult) / 1000);
      const raw = roll.crit ? withCrit(base, this.stat('critMultiplier')) : base;
      if (d.charge) this.encSys.charge(f.id, raw, roll.crit, dm.type);
      else
        this.encSys.castDamage(
          f,
          raw,
          dm.type,
          roll.crit,
          id,
          d.apply && effectDef(d.apply.effect)?.target === 'enemy' ? d.apply : undefined,
        );
      return { ok: true, ticks: d.ticks };
    }
    if (inDun && d.damage) {
      const dm = d.damage;
      const roll = rollCrit(this.stat('critChance'), this.dunSys.site!.rng);
      this.dunSys.site!.rng = roll.rng;
      const base = Math.floor((this.stat(dm.scale) * dm.mult) / 1000);
      this.dunSys.castDamage(roll.crit ? withCrit(base, this.stat('critMultiplier')) : base, dm.type);
      return { ok: true, ticks: d.ticks };
    }
    if (inEnc) this.encSys.noteSelfCast(id);
    if (d.damage) {
      const dm = d.damage;
      const roll = rollCrit(this.stat('critChance'), t.rng);
      t.rng = roll.rng;
      const base = Math.floor((this.stat(dm.scale) * dm.mult) / 1000);
      const raw = roll.crit ? withCrit(base, this.stat('critMultiplier')) : base;
      this.lastHitWeak = (trainingDef(t.kind)?.res[dm.type] ?? 0) < 0;
      const dealt = Math.min(mitigate(raw, 0, this.enemyRes(dm.type)), t.enemyHp);
      t.enemyHp -= dealt;
      this.emit({
        type: 'ENEMY_HIT',
        tick: s.tick,
        enemy: t.kind,
        damage: dealt,
        damageType: dm.type,
        crit: roll.crit,
        hp: t.enemyHp,
      });
      if (t.enemyHp <= 0) this.killTraining();
    }
    return { ok: true, ticks: d.ticks };
  }
  /** Pulso de veneno: dano fixo que ignora defesa. Pode derrotar o aventureiro. */
  private poisonPulse(n: number) {
    const h = this.syncHero();
    if (h.hp <= 0) return;
    const dealt = Math.min(n, h.hp);
    h.hp -= dealt;
    const e = this.state.enc;
    if (e?.active) e.run.taken += dealt;
    this.emit({
      type: 'HERO_HIT',
      tick: this.state.tick,
      enemy: 'Veneno',
      damage: dealt,
      damageType: 'poison',
      hp: h.hp,
    });
    if (h.hp <= 0) this.defeatHero('Veneno');
  }
  /** Tipo de dano de uma habilidade (para o Espelho Sombrio). */
  skillDamageType(id: string): DamageType | undefined {
    return skillDef(id)?.damage?.type;
  }
  /** Eventos de efeitos vencidos neste tick: disparos periódicos e expirações. */
  private fxEvents() {
    const s = this.state;
    let changed = false;
    for (const e of s.skills.fx) {
      while (e.next !== 0 && e.next <= s.tick && e.next <= e.until) {
        const at = e.next;
        e.next += effectDef(e.id)!.period;
        if (e.id === 'regen') this.heal(e.power);
        else if (e.id === 'poisoned') this.poisonPulse(e.power);
        else if (e.id === 'burning' && s.training.active && s.training.present) {
          const dealt = Math.min(mitigate(e.power, 0, this.enemyRes('fire')), s.training.enemyHp);
          s.training.enemyHp -= dealt;
          this.emit({
            type: 'ENEMY_HIT',
            tick: at,
            enemy: s.training.kind,
            damage: dealt,
            damageType: 'fire',
            crit: false,
            hp: s.training.enemyHp,
          });
          if (s.training.enemyHp <= 0) this.killTraining();
        }
      }
    }
    if (s.skills.fx.some((e) => e.until <= s.tick)) {
      s.skills.fx = s.skills.fx.filter((e) => e.until > s.tick);
      changed = true;
    }
    if (changed) this.fxChanged();
  }

  // ---------- campo de treinamento (combate de risco) ----------
  /** Ações da arena de produção ficam bloqueadas no treino e enquanto o aventureiro está caído. */
  /** Boss Rush e Arena: recursos compartilhados por toda a sequência; descanso e fabricação só depois de encerrar. */
  private sequenceLocked(): boolean {
    const a = this.state.endgame?.active;
    return !!a && a.mode !== 'abyss' && a.actor === this.adventurerId;
  }
  private blocked(): boolean {
    return (
      this.state.training.active ||
      this.state.hero.hp <= 0 ||
      !!this.state.enc?.active ||
      this.state.dun.active !== null
    );
  }
  /** Recalcula o próximo evento do RPG (chamar sempre que treino ou recuperação mudar). */
  refreshRpg() {
    const s = this.state;
    const t = s.training;
    let due = Infinity;
    if (s.hero.downUntil !== 0) due = s.hero.downUntil;
    else if (t.active) due = t.present ? t.nextAttack : t.spawnAt;
    for (const e of s.skills.fx) due = Math.min(due, e.until, e.next || Infinity);
    if (s.enc?.active && !this.isEncounterGuest) due = Math.min(due, this.encSys.due());
    if (s.dun.active) due = Math.min(due, this.dunSys.due());
    this.rpgDue = due;
  }
  trainingBlock(kind: EnemyId): string | null {
    if (this.chal.inside()) return 'Saia do desafio antes de entrar no treino.';
    const def = enemyDef(kind);
    if (!this.has('training_field')) return 'O campo de treinamento ainda não foi adquirido.';
    if (!def || !isTrainingKind(kind)) return 'Essa criatura não tem variante de treinamento.';
    if (def.requiredTechnology && !this.has(def.requiredTechnology))
      return `${def.name} ainda não foi adquirido.`;
    if (this.state.hero.hp <= 0) return 'O aventureiro está caído.';
    if (this.state.enc?.active) return 'Saia do encontro primeiro.';
    if (this.state.dun.active) return 'Saia da masmorra primeiro.';
    return null;
  }
  /** Entra no campo de treinamento diante de uma variante de criatura. Sai da produção sem perder nada. */
  enterTraining(kind: EnemyId): ActionResult {
    if (this.trainingBlock(kind) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const s = this.state;
    const t = s.training;
    t.active = true;
    t.kind = kind as TrainingKind;
    this.spawnTraining();
    this.emit({ type: 'TRAINING_STARTED', tick: s.tick, enemy: kind });
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  leaveTraining(): ActionResult {
    const s = this.state;
    const t = s.training;
    if (!t.active) return { ok: false, ticks: CONFIG.costs.invalid };
    t.active = false;
    t.present = false;
    t.enemyHp = 0;
    this.clearEffects('enemy');
    this.refreshRpg();
    this.emit({ type: 'TRAINING_ENDED', tick: s.tick });
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  /** Contador de RPG mudou: reavalia também os objetivos de RPG (os demais já são reavaliados por `objDirty`). */
  rpgTouch() {
    this.objDirty = true;
    this.rpgObj = true;
  }
  private rpgObj = false;
  /** contador de masmorra mudou (objetivos `dun`) */
  dunTouch() {
    // ações de masmorra também mudam contadores de RPG (dano, poções): reavalia os dois grupos
    this.objDirty = true;
    this.dunObj = true;
    this.rpgObj = true;
  }
  private dunObj = false;
  private openRpg: typeof OBJECTIVES = [];
  private openDun: typeof OBJECTIVES = [];
  /** o golpe mais recente no inimigo de treino usou um tipo de dano ao qual ele é vulnerável */
  private lastHitWeak = false;
  private enemyInterval(base: number): number {
    return this.effect('slow') ? Math.floor((base * 3) / 2) : base;
  }
  private spawnTraining() {
    const s = this.state;
    const t = s.training;
    const def = trainingDef(t.kind)!;
    t.present = true;
    t.enemyHp = def.hp;
    t.nextAttack = s.tick + this.enemyInterval(def.interval);
    this.refreshRpg();
    this.emit({ type: 'TRAINING_SPAWN', tick: s.tick, enemy: t.kind, hp: def.hp });
  }
  /** Descanso em área segura (fora do treino): paga o tempo e recupera uma fração da vida e da mana. */
  rest(): ActionResult {
    const s = this.state;
    if (!this.has('rest') || this.blocked() || this.sequenceLocked())
      return { ok: false, ticks: CONFIG.costs.invalid };
    const R = CONFIG.training.rest;
    this.heal(Math.ceil((this.stat('maxHealth') * R.healFraction) / 1000));
    this.restoreMana(Math.ceil((this.stat('maxMana') * R.healFraction) / 1000));
    const h = s.hero;
    this.stats.restUses++;
    this.objDirty = true;
    this.emit({ type: 'HERO_RESTED', tick: s.tick, hp: h.hp, mana: h.mana });
    return { ok: true, ticks: R.ticks };
  }
  /** Atributos do inimigo de treino atual (resistência em milésimos). Nulo se não houver inimigo. */
  enemyResistance(type: DamageType): number | null {
    if (this.state.enc?.active) {
      const f = this.nearestFoe();
      return f ? this.encSys.resistance(f, type) : null;
    }
    const t = this.state.training;
    if (!t.active) return this.cell.mon || (this.cell.mode === 'slime' && this.cell.alive) ? 0 : null;
    return t.present ? (trainingDef(t.kind)!.res[type] ?? 0) : null;
  }
  enemyMaxHealth(): number | null {
    if (this.state.enc?.active) return this.nearestFoe()?.maxHp ?? null;
    const t = this.state.training;
    if (t.active) return t.present ? trainingDef(t.kind)!.hp : null;
    const type = this.enemyType();
    return type ? (enemyDef(type)?.maxHealth ?? null) : null;
  }
  /** Dano base do ataque do inimigo (só o treino ataca). */
  enemyAttackPower(): number | null {
    if (this.state.enc?.active)
      return this.nearestFoe() ? (monsterDef(this.nearestFoe()!.type)?.damage ?? 0) : null;
    const t = this.state.training;
    if (t.active) return t.present ? trainingDef(t.kind)!.damage : null;
    return this.enemyType() ? 0 : null;
  }
  /** Defesa e resistência do aventureiro para um tipo de dano. */
  heroDefenseFor(type: DamageType): number {
    return this.stat(type === 'physical' ? 'defense' : 'magicDefense');
  }
  heroResistFor(type: DamageType): number {
    if (type === 'physical') return 0;
    const id: Record<Exclude<DamageType, 'physical'>, StatId> = {
      arcane: 'arcaneRes',
      fire: 'fireRes',
      ice: 'iceRes',
      lightning: 'lightningRes',
    };
    return this.stat(id[type]);
  }
  /** Dano recebido (fórmula central). Devolve o dano aplicado; zero vida inicia a derrota. */
  damageHero(raw: number, type: DamageType, source: string): number {
    let dmg = mitigate(raw, this.heroDefenseFor(type), this.heroResistFor(type));
    if (this.gear.lowGuard > 0 && this.health() * 1000 < this.stat('maxHealth') * 350)
      dmg = Math.max(1, Math.floor((dmg * (1000 - this.gear.lowGuard)) / 1000));
    const guard = this.effect('guard');
    if (guard) dmg = Math.max(1, Math.floor((dmg * (1000 - guard.power)) / 1000));
    const bar = this.effect('barrier');
    if (bar) {
      const soak = Math.min(bar.power, dmg);
      bar.power -= soak;
      dmg -= soak;
      if (bar.power <= 0) {
        this.state.skills.fx = this.state.skills.fx.filter((e) => e !== bar);
        this.fxChanged();
      }
    }
    const h = this.syncHero();
    if (h.hp <= 0) return 0;
    const dealt = Math.min(dmg, h.hp);
    h.hp -= dealt;
    this.emit({
      type: 'HERO_HIT',
      tick: this.state.tick,
      enemy: source,
      damage: dealt,
      damageType: type,
      hp: h.hp,
    });
    if (h.hp <= 0) this.defeatHero(source);
    return dealt;
  }
  private defeatHero(source: string) {
    const s = this.state;
    if (this.guildServices.state)
      this.guildServices.end({ actor: this.adventurerId, run: this.executionId }, true);
    if (s.enc?.active) {
      if (this.isEncounterGuest) s.enc = null;
      else this.encSys.finish('DEFEAT');
    }
    if (s.dun.active) this.dunSys.leave('defeat');
    const t = s.training;
    t.active = false;
    t.present = false;
    t.enemyHp = 0;
    s.hero.hp = 0;
    s.hero.hpAcc = 0;
    s.hero.downUntil = s.tick + CONFIG.training.downTicks;
    this.clearEffects();
    this.stats.heroDefeats++;
    this.objDirty = true;
    this.refreshRpg();
    this.emit({ type: 'HERO_DEFEATED', tick: s.tick, enemy: source });
  }
  private attackTraining(): ActionResult {
    const s = this.state;
    const t = s.training;
    if (!t.present) {
      this.emit({ type: 'ATTACK_FAILED', tick: s.tick, x: s.x, y: s.y });
      const miss = this.missTicks();
      this.stats.ticksMiss += miss;
      return { ok: false, ticks: miss };
    }
    const ticks = this.act(CONFIG.costs.attack);
    this.stats.ticksAttack += ticks;
    const roll = rollCrit(this.stat('critChance'), t.rng);
    t.rng = roll.rng;
    const raw = roll.crit ? withCrit(this.stat('attack'), this.stat('critMultiplier')) : this.stat('attack');
    this.lastHitWeak = (trainingDef(t.kind)?.res.physical ?? 0) < 0;
    const dealt = Math.min(mitigate(raw, 0, this.enemyRes('physical')), t.enemyHp);
    t.enemyHp -= dealt;
    this.stats.trainingHits++;
    this.objDirty = true;
    this.emit({
      type: 'ENEMY_HIT',
      tick: s.tick,
      enemy: t.kind,
      damage: dealt,
      damageType: 'physical',
      crit: roll.crit,
      hp: t.enemyHp,
    });
    if (t.enemyHp <= 0) this.killTraining();
    return { ok: true, ticks };
  }
  private killTraining() {
    const s = this.state;
    const t = s.training;
    const def = trainingDef(t.kind)!;
    t.present = false;
    this.clearEffects('enemy');
    t.kills++;
    this.rpgTouch();
    if (this.lastHitWeak) {
      this.stats.weaknessKills++;
      this.noteMastery('weaknessKills', 1);
    }
    this.lastHitWeak = false;
    t.spawnAt = s.tick + CONFIG.training.respawn;
    this.stats.trainingKills++;
    this.refreshRpg();
    this.emit({ type: 'TRAINING_KILL', tick: s.tick, enemy: t.kind, xp: def.xp });
    if (this.gear.lifesteal > 0) this.heal(this.gear.lifesteal);
    this.gainXp(def.xp);
  }
  /** Eventos agendados do RPG, no tick em que vencem. Empate: recuperação, depois aparição, depois ataque do inimigo. */
  private rpgEvents() {
    const s = this.state;
    const h = s.hero;
    const t = s.training;
    if (h.downUntil !== 0) {
      if (s.tick < h.downUntil) return;
      h.downUntil = 0;
      h.clock = s.tick;
      h.hp = Math.max(1, Math.ceil((this.stat('maxHealth') * CONFIG.training.recoverFraction) / 1000));
      this.refreshRpg();
      this.emit({ type: 'HERO_RECOVERED', tick: s.tick, hp: h.hp });
      return;
    }
    if (s.enc?.active) {
      this.fxEvents();
      if (s.enc?.active && !this.isEncounterGuest) this.encSys.step();
      return this.refreshRpg();
    }
    if (s.dun.active) {
      this.fxEvents();
      if (s.dun.active) this.dunSys.step();
      return this.refreshRpg();
    }
    if (t.active && !t.present && s.tick >= t.spawnAt) this.spawnTraining();
    this.fxEvents();
    if (!t.active || !t.present) return this.refreshRpg();
    if (s.tick >= t.nextAttack) {
      const def = trainingDef(t.kind)!;
      t.nextAttack = s.tick + this.enemyInterval(def.interval);
      this.objDirty = true;
      const dealt = this.damageHero(def.damage, def.type, t.kind);
      if (this.gear.reflect > 0 && dealt > 0 && t.active && t.present) {
        // dano devolvido: fixo, sem resistência do inimigo; mínimo 1
        const back = Math.min(t.enemyHp, Math.max(1, Math.floor((dealt * this.gear.reflect) / 1000)));
        t.enemyHp -= back;
        this.emit({
          type: 'ENEMY_HIT',
          tick: s.tick,
          enemy: t.kind,
          damage: back,
          damageType: 'reflect',
          crit: false,
          hp: t.enemyHp,
        });
        if (t.enemyHp <= 0) this.killTraining();
      }
      this.refreshRpg();
    }
  }

  // ---------- sensores (puros: não alteram o estado) ----------
  private attackable(c: Cell): boolean {
    return c.mon ? c.mon.state === 'READY' || c.mon.state === 'FUSION_MEMBER' : c.mode === 'slime' && c.alive;
  }
  /** Em encontros, os sensores sem argumento falam do inimigo mais próximo (o mesmo alvo padrão de attack()). */
  private nearestFoe() {
    return this.state.enc?.active ? this.encSys.pick(99) : undefined;
  }
  heroPos(): { x: number; y: number } {
    const ds = this.dunSys.site;
    if (ds) return { x: ds.hx, y: ds.hy };
    const e = this.state.enc;
    return e?.active ? { x: e.hx, y: e.hy } : { x: this.state.x, y: this.state.y };
  }
  arenaDims(): { w: number; h: number } {
    const ds = this.dunSys.site;
    if (ds) return { w: ds.w, h: ds.h };
    const e = this.state.enc;
    return e?.active ? { w: e.w, h: e.h } : { w: this.state.w, h: this.state.h };
  }
  enemyNearby(): boolean {
    if (this.state.enc?.active) return this.encSys.pick(1) !== null;
    if (this.state.training.active) return this.state.training.present;
    const c = this.cell;
    return c.mon ? c.mon.state !== 'DEFEATED' : c.mode === 'slime' && c.alive;
  }
  enemyType(): EnemyId | null {
    if (this.state.enc?.active) return null;
    const t = this.state.training;
    if (t.active) return t.present ? t.kind : null;
    const c = this.cell;
    if (c.mon) return c.mon.state === 'DEFEATED' ? null : c.mon.type;
    return c.mode === 'slime' && c.alive ? 'Slime' : null;
  }
  enemyHealth(): number | null {
    if (this.state.enc?.active) return this.nearestFoe()?.hp ?? null;
    const t = this.state.training;
    if (t.active) return t.present ? t.enemyHp : null;
    const c = this.cell;
    if (c.mon) {
      if (c.mon.state === 'DEFEATED') return null;
      return c.mon.fusion !== null ? (this.fusionOf(c.mon)?.hp ?? c.mon.hp) : c.mon.hp;
    }
    return c.mode === 'slime' && c.alive ? c.hp : null;
  }
  enemyState(): EnemyStateName {
    if (this.state.enc?.active) return this.nearestFoe() ? 'Ready' : 'Empty';
    const t = this.state.training;
    if (t.active) return t.present ? 'Ready' : 'Empty';
    const c = this.cell;
    if (c.mon) return STATE_NAME[c.mon.state];
    if (c.mode === 'slime') return c.alive ? 'Ready' : hasLoot(c.loot) ? 'Defeated' : 'Empty';
    return 'Empty';
  }
  canAttack(): boolean {
    if (this.state.enc?.active) return this.has('attack') && this.encSys.pick(1) !== null;
    const t = this.state.training;
    if (t.active) return this.has('attack') && t.present && this.state.hero.hp > 0;
    return this.has('attack') && this.attackable(this.cell);
  }
  canCollect(): boolean {
    return this.has('collect') && hasLoot(this.cell.loot);
  }
  /** Com bordas circulares, mover só é inútil se o eixo tem tamanho 1. */
  canMove(d: Direction): boolean {
    if (this.state.dun.active) return this.dunSys.canMove(DIR_LIST.indexOf(d));
    if (this.state.enc?.active) return this.encSys.canMove(d);
    const { dx } = DIRECTIONS[d];
    return dx !== 0 ? this.state.w > 1 : this.state.h > 1;
  }
  tileType(): Surface {
    return this.cell.surface;
  }
  /** Intensidade (Elemental de Energia) ou valor rúnico (Guardião). `d` consulta o vizinho físico. */
  measure(d?: Direction): number | null {
    const s = this.state;
    const c = d ? this.neighbor(s.x, s.y, d)?.cell : this.cell;
    const m = c?.mon;
    if (!m || m.state !== 'READY') return null;
    return m.type === 'EnergyElemental' || m.type === 'RuneGuardian' ? m.power : null;
  }
  synergy(): { type: EnemyId; x: number; y: number } | null {
    const m = this.cell.mon;
    if (!m?.syn || m.syn.used || m.state === 'DEFEATED') return null;
    return { type: m.syn.type, x: m.syn.x, y: m.syn.y };
  }
  fusionOf(m: Monster): Fusion | undefined {
    return m.fusion === null ? undefined : this.state.fusions.find((f) => f.id === m.fusion);
  }
  isFused(): boolean {
    return this.cell.mon?.state === 'FUSION_MEMBER';
  }
  fusionSize(): number {
    const m = this.cell.mon;
    return m ? (this.fusionOf(m)?.size ?? 0) : 0;
  }
  summonCost(type: EnemyId): Cost {
    return { ...(enemyDef(type)?.summonCost ?? {}) };
  }

  /** Motivo pelo qual summon(type) falharia agora (null = pode). Puro. */
  summonBlock(type: EnemyId): string | null {
    const def = enemyDef(type);
    const c = this.cell;
    if (!def || def.id === 'Slime') return 'Slimes não podem ser invocados: eles renascem sozinhos.';
    if (!this.has('summon_basic')) return 'Invocação ainda não adquirida.';
    if (def.requiredTechnology && !this.has(def.requiredTechnology))
      return `${def.name} ainda não foi adquirido.`;
    if (def.requiresCircle && c.surface !== 'circle')
      return 'Esta criatura exige um círculo mágico na célula.';
    if (c.mode !== 'summon') return 'A célula ainda tem um slime: limpe-a com clear_tile().';
    if (c.mon) return 'A célula já está ocupada.';
    if (this.workReserved()) return 'A célula está reservada.';
    for (const k of RESOURCE_IDS)
      if (this.availableStock(k) < (def.summonCost[k] ?? 0)) return `Faltam ${k}.`;
    return null;
  }
  canSummon(type: EnemyId): boolean {
    return this.summonBlock(type) === null;
  }

  // ---------- ações ----------
  private workReserved(): boolean {
    return !!this.state.guild && this.guildServices.tileBusy(this.state.x, this.state.y);
  }

  attack(target?: number): ActionResult {
    const s = this.state;
    if (!this.has('attack')) return { ok: false, ticks: CONFIG.costs.invalid };
    if (this.state.hero.hp <= 0) return { ok: false, ticks: CONFIG.costs.invalid };
    if (s.dun.active) return this.dunSys.attack();
    if (s.enc?.active) return this.encSys.attack(target);
    if (this.state.training.active) return this.attackTraining();
    if (this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const c = this.cell;
    if (c.mon) return this.attackMonster(c);
    if (c.mode !== 'slime' || !c.alive) {
      this.emit({ type: 'ATTACK_FAILED', tick: s.tick, x: s.x, y: s.y });
      const miss = this.missTicks();
      this.stats.ticksMiss += miss;
      return { ok: false, ticks: miss };
    }
    const damage = Math.min(this.prodDamage(), c.hp);
    c.hp -= damage;
    this.emit({ type: 'ENTITY_ATTACKED', tick: s.tick, x: s.x, y: s.y, damage });
    if (c.hp <= 0) this.defeat(c);
    const ticks = this.act(CONFIG.costs.attack);
    this.stats.ticksAttack += ticks;
    return { ok: true, ticks };
  }

  collect(): ActionResult {
    const s = this.state;
    if (this.blocked()) return { ok: false, ticks: CONFIG.costs.invalid };
    if (!this.has('collect') || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const c = this.cell;
    if (!hasLoot(c.loot)) {
      this.emit({ type: 'COLLECT_FAILED', tick: s.tick });
      this.stats.ticksInvalid += CONFIG.costs.invalid;
      return { ok: false, ticks: CONFIG.costs.invalid };
    }
    const got = c.loot;
    const { coins, jelly } = got;
    let rest: Partial<Stock> | undefined;
    for (const k of RESOURCE_IDS) {
      const v = got[k];
      if (v === 0) continue;
      got[k] = 0; // zera na mesma operação: sem duplicação
      this.deposit(
        k,
        k === 'jelly' && this.endgame.hasRule('scarce_resources') ? Math.max(1, v - Math.floor(v / 4)) : v,
      );
      if (k !== 'coins' && k !== 'jelly') (rest ??= {})[k] = v;
    }
    this.stats.crystalsCollected += rest?.crystals ?? 0;
    this.emit({ type: 'RESOURCE_COLLECTED', tick: s.tick, x: s.x, y: s.y, coins, jelly, extra: rest });
    if (c.mon?.state === 'DEFEATED') c.mon = null; // célula volta a Empty
    const ticks = this.act(CONFIG.costs.collect, this.gear.collectCut);
    this.stats.ticksCollect += ticks;
    return { ok: true, ticks };
  }

  move(d: Direction): ActionResult {
    const s = this.state;
    if (s.dun.active) return this.dunSys.move(DIR_LIST.indexOf(d));
    if (s.enc?.active)
      return this.has('movement') ? this.encSys.move(d) : { ok: false, ticks: CONFIG.costs.invalid };
    if (this.blocked()) return { ok: false, ticks: CONFIG.costs.invalid };
    if (!this.has('movement')) return { ok: false, ticks: CONFIG.costs.invalid };
    if (s.serpent?.active) return this.moveSerpent(d);
    const from = { x: s.x, y: s.y };
    const { dx, dy } = DIRECTIONS[d];
    const nx = mod(s.x + dx, s.w);
    const ny = mod(s.y + dy, s.h);
    const wrapped = s.x + dx !== nx || s.y + dy !== ny;
    s.x = nx;
    s.y = ny;
    this.emit({ type: 'MOVED', tick: s.tick, from, to: { x: nx, y: ny }, direction: d, wrapped });
    const ticks = this.act(CONFIG.costs.move, this.gear.moveCut);
    this.stats.ticksMove += ticks;
    return { ok: true, ticks };
  }

  /** Modo Serpente / Rastro Rúnico (estilo Chapéu de Dinossauro do TFWR): recompensa L² em runas. */
  startSerpent(): ActionResult {
    const s = this.state;
    if (this.blocked() || s.w < 2 || s.h < 2 || s.serpent?.active)
      return { ok: false, ticks: CONFIG.costs.invalid };
    const trail: [number, number][] = [[s.x, s.y]];
    const apple = this.nextSerpentApple(trail);
    if (!apple) return { ok: false, ticks: CONFIG.costs.invalid };
    s.serpent = { active: true, trail, apple, collected: 0 };
    return { ok: true, ticks: CONFIG.costs.move };
  }

  stopSerpent(): ActionResult {
    const s = this.state;
    if (!s.serpent?.active) return { ok: false, ticks: CONFIG.costs.invalid };
    this.finishSerpent();
    return { ok: true, ticks: CONFIG.costs.move };
  }

  serpentApple(): [number, number] | null {
    return this.state.serpent?.active ? [...this.state.serpent.apple] : null;
  }

  serpentLength(): number {
    return this.state.serpent?.active ? this.state.serpent.trail.length : 0;
  }

  private nextSerpentApple(trail: [number, number][]): [number, number] | null {
    const s = this.state;
    const occ = new Set(trail.map(([x, y]) => `${x},${y}`));
    const free: [number, number][] = [];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (!occ.has(`${x},${y}`)) free.push([x, y]);
    if (free.length === 0) return null;
    const [r, rng] = nextRandom(s.rng);
    s.rng = rng;
    return free[Math.floor(r * free.length)]!;
  }

  private finishSerpent() {
    const s = this.state;
    const sp = s.serpent;
    if (!sp) return;
    const n = sp.collected;
    s.serpent = null;
    if (n > 0) {
      const runes = n * n;
      const coins = n * 2;
      this.deposit('runes', runes);
      this.deposit('coins', coins);
      this.emit({
        type: 'RESOURCE_COLLECTED',
        tick: s.tick,
        x: s.x,
        y: s.y,
        coins,
        jelly: 0,
        extra: { runes },
      });
    }
  }

  private moveSerpent(d: Direction): ActionResult {
    const s = this.state;
    const sp = s.serpent!;
    const from = { x: s.x, y: s.y };
    const { dx, dy } = DIRECTIONS[d];
    const nx = s.x + dx;
    const ny = s.y + dy;
    const outOfBounds = nx < 0 || ny < 0 || nx >= s.w || ny >= s.h;
    const tail = sp.trail[0]!;
    const hitSelf = sp.trail.some(([tx, ty], idx) => idx > 0 && tx === nx && ty === ny);
    const hitTail = tail[0] === nx && tail[1] === ny && (nx !== sp.apple[0] || ny !== sp.apple[1]);
    if (outOfBounds || hitSelf || (hitTail && sp.trail.length > 2)) {
      this.finishSerpent();
      this.stats.ticksInvalid += CONFIG.costs.invalid;
      return { ok: false, ticks: CONFIG.costs.invalid };
    }
    s.x = nx;
    s.y = ny;
    sp.trail.push([nx, ny]);
    if (nx === sp.apple[0] && ny === sp.apple[1]) {
      sp.collected++;
      const next = this.nextSerpentApple(sp.trail);
      if (!next) {
        // Grade 100% preenchida (ciclo Hamiltoniano completo)!
        this.finishSerpent();
      } else {
        sp.apple = next;
      }
    } else {
      sp.trail.shift();
    }
    this.emit({ type: 'MOVED', tick: s.tick, from, to: { x: nx, y: ny }, direction: d, wrapped: false });
    const ticks = this.act(CONFIG.costs.move, this.gear.moveCut);
    this.stats.ticksMove += ticks;
    return { ok: true, ticks };
  }

  /** Prepara um círculo mágico. Repetir não faz nada (e custa só 1 tick). */
  prepareCircle(): ActionResult {
    const s = this.state;
    if (this.blocked() || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const c = this.cell;
    if (!this.has('circle') || c.surface === 'circle') return { ok: false, ticks: CONFIG.costs.invalid };
    c.surface = 'circle';
    c.circleUses = 0;
    this.emit({ type: 'CIRCLE_PREPARED', tick: s.tick, x: s.x, y: s.y });
    this.stats.ticksSummon += CONFIG.costs.prepareCircle;
    return { ok: true, ticks: CONFIG.costs.prepareCircle };
  }

  /**
   * Invoca uma criatura. Valida tudo ANTES de cobrar (atômico); falha = 1 tick e nenhum material consumido.
   * O resultado do sorteio (falha de materialização, intensidade, valor, ressonância) nasce aqui e fica no estado.
   */
  summon(type: EnemyId): ActionResult {
    const s = this.state;
    if (this.blocked()) return { ok: false, ticks: CONFIG.costs.invalid };
    if (this.summonBlock(type) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const def = enemyDef(type)!;
    const c = this.cell;
    this.spend(def.summonCost);
    const draw = () => {
      const [r, rng] = nextRandom(s.rng);
      s.rng = rng;
      return r;
    };
    const E = CONFIG.enemies;
    const mat = this.matTicks(type);
    const m: Monster = {
      id: s.nextId++,
      type,
      state: mat > 0 ? 'MATERIALIZING' : 'READY',
      hp: def.maxHealth,
      readyAt: s.tick + mat,
      work: mat * 1000,
      willFail: false,
      power: 0,
      fusion: null,
      cat: false,
      corrupt: false,
      syn: null,
    };
    const failChance = this.isV2 ? CONFIG.v2.golemFailChance : E.golem.failChance;
    if (type === 'Golem') m.willFail = draw() < failChance;
    else if (type === 'EnergyElemental')
      m.power =
        E.energy.minIntensity + Math.floor(draw() * (E.energy.maxIntensity - E.energy.minIntensity + 1));
    else if (type === 'RuneGuardian') m.power = Math.floor(draw() * E.rune.values);
    else if (type === 'CrystalElemental') {
      const around = this.neighbors(s.x, s.y);
      if (around.length) {
        const n = around[Math.floor(draw() * around.length)]!;
        m.syn = { type: 'Skeleton', x: n.x, y: n.y, used: false };
      }
    }
    c.mon = m;
    this.stats.summons++;
    this.emit({ type: 'SUMMON_STARTED', tick: s.tick, x: s.x, y: s.y, enemy: type });
    if (type === 'Skeleton') this.noteIsolation();
    const ticks = Math.max(1, Math.round((CONFIG.costs.summon * (1000 - this.gear.summonCut)) / 1000));
    this.stats.ticksSummon += ticks;
    return { ok: true, ticks };
  }

  /**
   * Limpa a célula (sem reembolso de materiais, sem recompensas):
   *  - célula de slime        → vira célula de invocação, vazia (o slime some; o chão fica);
   *  - criatura (qualquer estado, menos fusão) → removida; célula de invocação vazia;
   *  - célula de invocação vazia → volta a produzir slimes (o slime renasce em breve).
   * Membros de uma fusão não podem ser limpos: derrote o colosso.
   */
  clearTile(): ActionResult {
    const s = this.state;
    if (this.blocked() || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const c = this.cell;
    if (!this.has('tile_clear') || c.mon?.state === 'FUSION_MEMBER')
      return { ok: false, ticks: CONFIG.costs.invalid };
    if (c.mode === 'slime') {
      c.mode = 'summon';
      c.alive = false;
      c.respawnAt = NEVER;
      this.emit({ type: 'TILE_CLEARED', tick: s.tick, x: s.x, y: s.y, toSlime: false });
    } else if (c.mon) {
      if (c.mon.state === 'FAILED') this.stats.replacedFailed++;
      c.mon = null;
      this.emit({ type: 'TILE_CLEARED', tick: s.tick, x: s.x, y: s.y, toSlime: false });
    } else {
      c.mode = 'slime';
      c.alive = false;
      c.respawnAt = s.tick + CONFIG.slime.originRespawn;
      this.emit({ type: 'TILE_CLEARED', tick: s.tick, x: s.x, y: s.y, toSlime: true });
    }
    return { ok: true, ticks: this.act(CONFIG.costs.clearTile, this.gear.tileCut) };
  }

  /** Troca o guardião atual com o vizinho físico. Atômico; preserva as duas identidades. */
  swap(d: Direction): ActionResult {
    const s = this.state;
    const bad = { ok: false, ticks: CONFIG.costs.invalid };
    if (!this.has('swap') || this.blocked()) return bad;
    const n = this.neighbor(s.x, s.y, d);
    const a = this.cell.mon;
    const b = n?.cell.mon;
    if (!n || !a || !b || this.workReserved() || this.guildServices.tileBusy(n.x, n.y)) return bad;
    if (a.type !== 'RuneGuardian' || b.type !== 'RuneGuardian') return bad;
    if (a.state !== 'READY' || b.state !== 'READY') return bad;
    this.cell.mon = b;
    n.cell.mon = a;
    this.emit({ type: 'SWAPPED', tick: s.tick, a: { x: s.x, y: s.y }, b: { x: n.x, y: n.y } });
    return { ok: true, ticks: this.act(CONFIG.costs.swap, this.gear.tileCut) };
  }

  // ---------- combate contra criaturas invocadas ----------
  private attackMonster(c: Cell): ActionResult {
    const s = this.state;
    const m = c.mon!;
    if (m.state !== 'READY' && m.state !== 'FUSION_MEMBER') {
      // ataque prematuro / criatura defeituosa / já derrotada: golpe no vazio
      this.emit({ type: 'ATTACK_FAILED', tick: s.tick, x: s.x, y: s.y });
      const miss = this.missTicks();
      this.stats.ticksMiss += miss;
      return { ok: false, ticks: miss };
    }
    const ticks = this.act(CONFIG.costs.attack);
    this.stats.ticksAttack += ticks;
    if (m.type === 'Golem' && m.state === 'READY') this.tryFuse(s.x, s.y);
    if (m.state === 'FUSION_MEMBER') {
      this.attackFusion(m);
      return { ok: true, ticks };
    }
    if (m.type === 'RuneGuardian' && this.boardReady()) {
      this.chainReaction(c);
      return { ok: true, ticks };
    }
    const E = CONFIG.enemies;
    const n =
      m.type === 'Skeleton'
        ? this.neighbors(s.x, s.y).filter(
            (q) => q.cell.mon?.type === 'Skeleton' && q.cell.mon.state === 'READY',
          ).length
        : 0;
    // a vida guardada nunca é recalculada: só o dano efetivo muda com a vizinhança no momento do golpe
    const raw = n
      ? Math.max(1, Math.floor(this.prodDamage() / (1 + E.skeleton.resistPerNeighbor * n)))
      : this.prodDamage();
    const damage = Math.min(raw, m.hp);
    m.hp -= damage;
    this.emit({ type: 'ENTITY_ATTACKED', tick: s.tick, x: s.x, y: s.y, damage });
    if (m.hp <= 0) this.defeatMonster(c, s.x, s.y);
    return { ok: true, ticks };
  }

  private gain(c: Cell, r: Cost) {
    for (const k of RESOURCE_IDS) c.loot[k] += r[k] ?? 0;
  }

  private defeatMonster(c: Cell, x: number, y: number) {
    const s = this.state;
    const m = c.mon!;
    const def = enemyDef(m.type)!;
    const reward: Cost = { ...def.rewards };
    let bonus: string | undefined;
    if (m.type === 'EnergyElemental') {
      reward.energy = m.power;
      const elig = this.eligibleEnergy();
      const max = Math.max(...elig.map((e) => e.power));
      const minElig = this.isV2 ? CONFIG.v2.energyMinEligible : CONFIG.enemies.energy.minEligible;
      if (elig.length >= minElig && m.power === max) {
        reward.energy = m.power * CONFIG.enemies.energy.multiplier;
        bonus = 'energy';
        this.stats.energyBonuses++;
        this.stats.energyStreak++;
        this.stats.maxEnergyStreak = Math.max(this.stats.maxEnergyStreak, this.stats.energyStreak);
        this.noteMastery('maxEnergyStreak', this.stats.energyStreak, 'max');
      } else {
        if (this.isV2 && m.power !== max) {
          // força bruta fora da ordem máxima na v2: rende 0 e drena energia acumulada
          reward.energy = 0;
          if (s.energy > 0) s.energy = Math.max(0, s.energy - m.power);
        }
        this.stats.energyStreak = 0;
      }
    }
    if (this.isV2) {
      // força bruta sem fusão / sem ordenação não rende núcleos nem runas na v2
      if (m.type === 'Golem') reward.cores = 0;
      if (m.type === 'RuneGuardian') reward.runes = 0;
    }
    if (m.type === 'CrystalElemental' && m.syn && !m.syn.used) {
      const at = this.cellAt(m.syn.x, m.syn.y)?.mon;
      m.syn.used = true; // uma ressonância só é consumida uma vez
      if (at && at.type === m.syn.type && at.state === 'READY' && !at.corrupt) {
        const mult = this.isV2 ? CONFIG.v2.resonanceMultiplier : CONFIG.enemies.resonanceMultiplier;
        reward.crystals = (reward.crystals ?? 0) * mult;
        bonus = 'resonance';
        this.stats.resonanceBonuses++;
        this.noteMastery('resonanceBonuses', 1);
      }
    }
    if (m.corrupt) {
      // recompensa calculada UMA vez (bônus de ressonância/energia já aplicados) e então partida: metade (piso) fica, o resto vira essência pela tabela
      for (const k of Object.keys(reward) as (keyof Cost)[])
        if (k !== 'coins') reward[k] = Math.floor((reward[k] ?? 0) / 2);
      reward.essence = CONFIG.catalyst.essence[m.type as keyof typeof CONFIG.catalyst.essence] ?? 0;
      this.stats.corruptedKills++;
    }
    m.state = 'DEFEATED';
    m.hp = 0;
    this.gain(c, reward);
    this.stats.monsterKills[m.type] = (this.stats.monsterKills[m.type] ?? 0) + 1;
    const { coins, jelly, ...rest } = c.loot;
    this.emit({ type: 'LOOT_DROPPED', tick: s.tick, x, y, coins, jelly, extra: rest });
    this.emit({ type: 'MONSTER_DEFEATED', tick: s.tick, x, y, enemy: m.type, ...(bonus ? { bonus } : {}) });
    if (this.isV2 && def.requiresCircle && c.surface === 'circle') {
      c.circleUses = (c.circleUses ?? 0) + 1;
      if (c.circleUses >= CONFIG.v2.circleMaxUses) {
        c.surface = 'stone';
        c.circleUses = 0;
        this.stats.circleDegraded++;
      }
    }
    this.gainProductionXp(def.xp);
  }

  private eligibleEnergy(): Monster[] {
    return this.state.cells
      .map((c) => c.mon)
      .filter((m): m is Monster => !!m && m.type === 'EnergyElemental' && m.state === 'READY' && !m.corrupt);
  }

  /** Esqueletos vivos sem nenhum par cardinalmente adjacente (objetivo de formação). */
  private noteIsolation() {
    const s = this.state;
    const live: [number, number][] = [];
    for (let i = 0; i < s.cells.length; i++) {
      const m = s.cells[i]!.mon;
      if (m?.type === 'Skeleton' && (m.state === 'MATERIALIZING' || m.state === 'READY'))
        live.push([i % s.w, Math.floor(i / s.w)]);
    }
    const adj = live.some(([ax, ay]) => live.some(([bx, by]) => Math.abs(ax - bx) + Math.abs(ay - by) === 1));
    if (!adj) {
      this.stats.isolatedSkeletons = Math.max(this.stats.isolatedSkeletons, live.length);
      this.noteMastery('isolatedSkeletons', live.length, 'max');
    }
  }

  // ---------- fusão de golens ----------
  private isFusible(x: number, y: number): boolean {
    const m = this.cellAt(x, y)?.mon;
    return (
      !!m &&
      m.type === 'Golem' &&
      m.state === 'READY' &&
      m.fusion === null &&
      !m.corrupt &&
      !this.guildServices.tileBusy(x, y)
    );
  }

  /**
   * Tenta fundir golens ao redor de (cx, cy). Avaliada só quando um golem é atacado (não a cada tick).
   * Regra de sobreposição: o MAIOR quadrado que contém a célula e está completo; empate pela menor (y, x) do canto sudoeste.
   */
  private tryFuse(cx: number, cy: number): Fusion | null {
    const s = this.state;
    const max = Math.min(CONFIG.enemies.golem.maxFusion, s.w, s.h);
    for (let n = max; n >= 2; n--) {
      for (let y0 = Math.max(0, cy - n + 1); y0 <= Math.min(cy, s.h - n); y0++) {
        for (let x0 = Math.max(0, cx - n + 1); x0 <= Math.min(cx, s.w - n); x0++) {
          let ok = true;
          for (let yy = y0; ok && yy < y0 + n; yy++)
            for (let xx = x0; xx < x0 + n; xx++)
              if (!this.isFusible(xx, yy)) {
                ok = false;
                break;
              }
          if (!ok) continue;
          const f: Fusion = {
            id: s.nextId++,
            size: n,
            ax: x0,
            ay: y0,
            maxHp: CONFIG.enemies.golem.hp * n * n,
            hp: CONFIG.enemies.golem.hp * n * n,
          };
          for (let yy = y0; yy < y0 + n; yy++)
            for (let xx = x0; xx < x0 + n; xx++) {
              const m = this.cellAt(xx, yy)!.mon!;
              m.state = 'FUSION_MEMBER';
              m.fusion = f.id;
            }
          s.fusions = [...s.fusions, f];
          this.emit({ type: 'FUSION_FORMED', tick: s.tick, id: f.id, size: n, ax: x0, ay: y0 });
          return f;
        }
      }
    }
    return null;
  }

  private attackFusion(m: Monster) {
    const s = this.state;
    const f = this.fusionOf(m)!;
    const damage = Math.min(this.prodDamage(), f.hp);
    f.hp -= damage;
    this.emit({ type: 'ENTITY_ATTACKED', tick: s.tick, x: s.x, y: s.y, damage });
    if (f.hp > 0) return;
    // derrota única: recompensa só na âncora, todos os membros mudam de estado na mesma operação
    const n = f.size;
    const cores = fusionCores(n);
    for (let yy = f.ay; yy < f.ay + n; yy++)
      for (let xx = f.ax; xx < f.ax + n; xx++) {
        const c = this.cellAt(xx, yy)!;
        if (xx === f.ax && yy === f.ay) {
          c.mon!.state = 'DEFEATED';
          c.mon!.fusion = null;
          c.mon!.hp = 0;
          this.gain(c, { cores, coins: 2 * n * n });
        } else c.mon = null;
      }
    s.fusions = s.fusions.filter((q) => q.id !== f.id);
    this.stats.maxFusionDefeated = Math.max(this.stats.maxFusionDefeated, n);
    this.noteMastery('maxFusionDefeated', n, 'max');
    this.stats.monsterKills['Golem'] = (this.stats.monsterKills['Golem'] ?? 0) + 1;
    const anchor = this.cellAt(f.ax, f.ay)!;
    const { coins, jelly, ...rest } = anchor.loot;
    this.emit({ type: 'LOOT_DROPPED', tick: s.tick, x: f.ax, y: f.ay, coins, jelly, extra: rest });
    this.emit({ type: 'FUSION_DEFEATED', tick: s.tick, id: f.id, size: n, ax: f.ax, ay: f.ay, cores });
    this.gainProductionXp(enemyDef('Golem')!.xp * n * n);
  }

  // ---------- guardiões rúnicos ----------
  /** Tabuleiro completo (todas as células) de guardiões prontos e ordenado em AMBAS as dimensões. Mínimo 2×2. */
  boardReady(): boolean {
    const s = this.state;
    if (s.w < 2 || s.h < 2) return false;
    const val = (x: number, y: number) => {
      const m = this.cellAt(x, y)?.mon;
      return m &&
        m.type === 'RuneGuardian' &&
        m.state === 'READY' &&
        !m.corrupt &&
        !this.guildServices.tileBusy(x, y)
        ? m.power
        : null;
    };
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const v = val(x, y);
        if (v === null) return false;
        const east = x + 1 < s.w ? val(x + 1, y) : v;
        const north = y + 1 < s.h ? val(x, y + 1) : v;
        if (east === null || north === null || v > east || v > north) return false;
      }
    return true;
  }

  private chainReaction(hit: Cell) {
    const s = this.state;
    const guardians = s.w * s.h;
    const runes = guardians * runeMultiplier(Math.min(s.w, s.h));
    for (const c of s.cells) if (c !== hit) c.mon = null;
    hit.mon!.state = 'DEFEATED';
    hit.mon!.hp = 0;
    this.gain(hit, { runes, coins: guardians });
    this.stats.chainReactions++;
    this.noteMastery('chainReactions', 1);
    this.stats.monsterKills['RuneGuardian'] = (this.stats.monsterKills['RuneGuardian'] ?? 0) + guardians;
    this.emit({ type: 'CHAIN_REACTION', tick: s.tick, size: Math.min(s.w, s.h), guardians, runes });
    const { coins, jelly, ...rest } = hit.loot;
    this.emit({ type: 'LOOT_DROPPED', tick: s.tick, x: s.x, y: s.y, coins, jelly, extra: rest });
    this.gainProductionXp(enemyDef('RuneGuardian')!.xp * guardians);
  }

  /** Compra atômica: valida tudo antes de alterar o estado. */
  buyBlock(id: string): Exclude<BuyResult, { ok: true }>['reason'] | null {
    const s = this.state;
    const def = techById(id);
    if (!def) return 'unknown';
    if (s.techs.includes(id)) return 'owned';
    if (def.requires.some((r) => !s.techs.includes(r))) return 'locked';
    if (masteryBlock(id, s.mastery, s.economyVersion ?? 1)) return 'mastery';
    if (def.minLevel && s.level < def.minLevel) return 'level';
    const cost = techCost(def, s.economyVersion ?? 1);
    if (this.availableStock('coins') < cost.coins) return 'poor';
    if (this.availableStock('jelly') < (cost.jelly ?? 0)) return 'jelly';
    for (const k of RESOURCE_IDS) if (this.availableStock(k) < (cost[k] ?? 0)) return 'materials';
    return null;
  }

  /** Compra atômica (a mesma validação para a interface e para unlock() no código). */
  buy(id: string): BuyResult {
    const s = this.state;
    const block = this.buyBlock(id);
    if (block) return { ok: false, reason: block };
    const def = techById(id)!;
    this.spend({ ...techCost(def, s.economyVersion ?? 1) });
    s.techs = [...s.techs, id];
    this.emit({ type: 'TECHNOLOGY_UNLOCKED', tick: s.tick, techId: id });
    const size = arenaSize(s.techs);
    if (size > s.w) this.expand(size);
    return { ok: true };
  }

  /** Expande a arena para n×n preservando células, posição e recursos. Células novas nascem determinísticas, sem recompensa. */
  expand(n: number): void {
    const s = this.state;
    if (n <= s.w && n <= s.h) return;
    const cells: Cell[] = [];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const old = this.cellAt(x, y);
        if (old) cells.push(old);
        else {
          const [variant, rng] = nextRandom(s.rng);
          s.rng = rng;
          cells.push(newCell(variant));
        }
      }
    }
    s.cells = cells;
    s.w = n;
    s.h = n;
    this.emit({ type: 'ARENA_EXPANDED', tick: s.tick, w: n, h: n });
  }

  /** Avalia objetivos com as estatísticas da execução atual. Retorna os recém-concluídos. */
  /**
   * Avaliação incremental. Os critérios são funções puras de `RunStats`, que só muda dentro de chamadas ao host
   * (ações/sensores), em `tick()` (bênção) e nos contadores do interpretador. Quem muda essas fontes marca
   * `objDirty`; sem marca, a avaliação seria idêntica à anterior e é pulada. `force` ignora a marca (fim da execução).
   */
  checkObjectivesIfDirty(stats: RunStats): string[] {
    if (!this.objDirty) {
      this.objSkipped++;
      return [];
    }
    return this.checkObjectives(stats);
  }

  /** Avaliador completo: percorre todos os objetivos pendentes (referência dos testes diferenciais). */
  checkObjectives(stats: RunStats): string[] {
    this.objDirty = false;
    this.objEvals++;
    const s = this.state;
    const done: string[] = [];
    if (this.openFor !== s.objectives) {
      // só os pendentes: este método roda a cada passo do script
      this.openFor = s.objectives;
      const completed = new Set(s.objectives);
      this.open = [];
      this.openRpg = [];
      this.openDun = [];
      for (const goal of OBJECTIVES) {
        if (completed.has(goal.id)) continue;
        if (goal.rpg) this.openRpg.push(goal);
        else if (goal.dun) this.openDun.push(goal);
        else this.open.push(goal);
      }
    }
    const rpg = this.rpgObj;
    const dun = this.dunObj;
    this.rpgObj = false;
    this.dunObj = false;
    this.completeObjectives(this.open, stats, done);
    if (rpg) this.completeObjectives(this.openRpg, stats, done);
    if (dun) this.completeObjectives(this.openDun, stats, done);
    if (done.length) this.objDirty = true; // a recompensa é um depósito e altera as estatísticas
    return done;
  }

  private completeObjectives(list: typeof OBJECTIVES, stats: RunStats, done: string[]) {
    for (const o of list) {
      if (!o.check(stats)) continue;
      this.finishObjective(o.id, o.reward);
      done.push(o.id);
    }
  }

  guildObjective(id: keyof typeof GUILD_OBJECTIVES) {
    if (this.state.guild?.members.length && !this.state.objectives.includes(id)) {
      this.finishObjective(id, GUILD_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }

  devObjective(id: keyof typeof DEV_OBJECTIVES) {
    const tech = id === 'dev_profile' ? 'profiler' : 'debugger';
    if (this.has(tech) && !this.state.objectives.includes(id)) {
      this.finishObjective(id, DEV_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }

  chalObjective(id: keyof typeof CHAL_OBJECTIVES) {
    if (this.has('challenge_hall') && CHAL_OBJECTIVES[id] && !this.state.objectives.includes(id)) {
      this.finishObjective(id, CHAL_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }

  endgameObjective(id: keyof typeof ENDGAME_OBJECTIVES) {
    if (!this.state.experimental && !this.state.objectives.includes(id)) {
      this.finishObjective(id, ENDGAME_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }

  baseObjective(id: keyof typeof BASE_OBJECTIVES) {
    if (this.state.base && !this.state.objectives.includes(id)) {
      this.finishObjective(id, BASE_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }

  private finishObjective(id: string, reward: number) {
    const s = this.state;
    s.objectives = [...s.objectives, id];
    const actual = this.isV2 ? Math.max(1, Math.round(reward * CONFIG.v2.objectiveRewardScale)) : reward;
    this.deposit('coins', actual);
    this.emit({ type: 'OBJECTIVE_COMPLETED', tick: s.tick, id, reward: actual });
  }

  emit(e: GameEvent) {
    if (this.state.endgame?.events?.active) this.endgame.observe(e);
    if (this.state.guild?.members.length) {
      const { dun, enc, training } = this.state;
      e.adventurerId = this.adventurerId;
      e.contextId ??= dun.active
        ? `dungeon:${dun.active}`
        : enc?.active
          ? `encounter:${this.isEncounterGuest ? 1 : this.adventurerId}:${enc.id}`
          : training.active
            ? `training:${this.adventurerId}`
            : 'production';
      if (
        e.type === 'DUN' &&
        e.kind === 'enter' &&
        this.state.guild.members.some((m) => m.dun.active !== null && m.dun.active !== dun.active)
      )
        this.guildObjective('guild_expeditions');
    }
    this.pending.push(e);
  }

  drainEvents(): GameEvent[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  private defeat(c: Cell) {
    const s = this.state;
    const origin = s.x === 0 && s.y === 0;
    c.alive = false;
    const intro = origin && !s.introDone;
    const respawn = intro
      ? CONFIG.slime.introRespawn
      : origin
        ? CONFIG.slime.originRespawn
        : this.otherRespawn();
    const late =
      !intro &&
      s.endgame &&
      (this.endgame.event?.type === 'migration' || this.endgame.hasRule('slow_respawn'))
        ? 60
        : 0;
    c.respawnAt = s.tick + respawn + late;
    this.emit({ type: 'ENEMY_DEFEATED', tick: s.tick, x: s.x, y: s.y, intro });
    if (intro) {
      s.introDone = true;
      this.deposit('coins', CONFIG.rewards.intro.coins);
      this.emit({
        type: 'RESOURCE_COLLECTED',
        tick: s.tick,
        x: s.x,
        y: s.y,
        coins: CONFIG.rewards.intro.coins,
        jelly: 0,
      });
    } else {
      const r = this.isV2
        ? origin
          ? s.techs.includes('skeleton')
            ? { coins: 0, jelly: 1 }
            : CONFIG.v2.slimeOrigin
          : CONFIG.v2.slimeOther
        : origin
          ? CONFIG.rewards.origin
          : CONFIG.rewards.other;
      c.loot.coins += r.coins;
      c.loot.jelly += r.jelly;
      this.emit({ type: 'LOOT_DROPPED', tick: s.tick, x: s.x, y: s.y, coins: r.coins, jelly: r.jelly });
    }
    this.gainProductionXp(CONFIG.rewards.xp);
  }

  /** Respawn das demais células: 100..499 ticks, sorteio determinístico guardado no estado. */
  private otherRespawn(): number {
    const [r, rng] = nextRandom(this.state.rng);
    this.state.rng = rng;
    return CONFIG.slime.otherRespawnMin + Math.floor(r * CONFIG.slime.otherRespawnSpread);
  }

  /** Na economia v2, a arena de produção para de conceder XP no nível `productionXpCapLevel`. */
  private gainProductionXp(amount: number) {
    if (this.isV2) {
      const cap = CONFIG.v2.productionXpCapLevel;
      if (this.state.level >= cap) return;
      this.gainXp(amount, cap);
      return;
    }
    this.gainXp(amount);
  }

  xpToNext(level = this.state.level): number {
    return this.isV2 ? CONFIG.v2.xpToNext(level) : CONFIG.xpToNext(level);
  }

  gainXp(amount: number, maxLevel = Infinity) {
    const s = this.state;
    s.xp += amount;
    this.emit({ type: 'EXPERIENCE_GAINED', tick: s.tick, amount });
    while (s.level < maxLevel && s.xp >= this.xpToNext(s.level)) {
      s.xp -= this.xpToNext(s.level);
      this.syncHero(); // contabiliza com os atributos do nível antigo
      s.level++;
      this.invalidateStats();
      this.emit({ type: 'LEVEL_UP', tick: s.tick, level: s.level });
    }
    if (s.level >= maxLevel && s.xp >= this.xpToNext(s.level)) s.xp = this.xpToNext(s.level) - 1;
  }
}

export { blockReason };
