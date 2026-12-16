import { z } from 'zod';
import { AVAILABLE_LANGUAGES, LEGACY_LANGUAGE } from '@dungeon/scripting';
import {
  ENDGAME_DIFFICULTIES,
  ENDGAME_EVENTS,
  ENDGAME_MODES,
  ENDGAME_RESULTS,
  GENESIS_MODES,
  NG_RULES,
  RELICS,
  endgameRecordKey,
  type EndgameEventKind,
} from '@dungeon/engine';
import {
  ARTIFACTS,
  CHALLENGES,
  EDUCATION_HISTORY_LIMIT,
  EDUCATION_SOURCE_BUDGET,
  MEDALS,
  VERDICTS,
  GUILD_LIMITS,
  REGISTRY,
  guildCapacity,
  validPayload,
  type ChalState,
  type Payload,
} from '@dungeon/engine';
import {
  BASE_LIMITS,
  BASE_SIZES,
  FACILITY_IDS,
  FACILITIES,
  JOB_STATES,
  MARKET_GOODS,
  MARKET_IDS,
  MATERIALS,
  TRADE_BATCH,
  baseTerrain,
  footprint,
  industryRecipe,
  type Material,
} from '@dungeon/engine';
import {
  ENEMY_IDS,
  MAX_ITEMS,
  SLOT_IDS,
  MAX_ENCHANTS,
  effectDef,
  enchantDef,
  itemDef,
  gearDef,
  newInventory,
  newSkills,
  skillDef,
  RESOURCE_IDS,
  newHero,
  techById,
  type ResourceId,
  type WorldState,
  TRAINING_KINDS,
  newTraining,
  trainingDef,
  DAMAGE_TYPES,
  MONSTERS,
  ENCOUNTERS,
  ENC_LIMITS,
  newEncMeta,
  monsterDef,
  encounterDef,
  newDunState,
  OBJ_KINDS,
  TERRAIN_CHARS,
  type DunObj,
} from '@dungeon/engine';

/**
 * v1: arena 1×1 com um único slime. v2: grade w×h, células, objetivos.
 * v3: novos recursos, superfície/modo/criatura por célula, fusões, ids de instância.
 * v4: economia (água, catalisador, essência), contabilidade, energia, melhorias, bênção por célula.
 * v5: aventureiro (vida, mana, regeneração).
 * v6: inventário de equipamentos (instâncias, slots).
 * v7: habilidades (recargas, efeitos) e mochila de consumíveis.
 * v8: encontros de combate espacial (encontro ativo, recompensas únicas, receitas liberadas por chefes).
 */
export const SAVE_VERSION = 9;
export const GUILD_SAVE_VERSION = 10;
export const BASE_SAVE_VERSION = 11;
/** v12: desafios e artefatos (`world.chal`); base e guilda continuam opcionais. */
export const CHAL_SAVE_VERSION = 12;
export const EDU_SAVE_VERSION = 13;
export const ENDGAME_SAVE_VERSION = 14;

const KINDS = CHALLENGES.map((c) => c.kind) as [string, ...string[]];
const ART_IDS = ARTIFACTS.map((a) => a.id) as [string, ...string[]];
const DIFFS = z.enum(['apprentice', 'expert', 'master']);
const nat = z.number().int().min(0);
const VerdictSchema = z.enum(VERDICTS);
const MedalSchema = z.enum(MEDALS);
const EducationSchema = z
  .object({
    rev: nat,
    next: nat.min(1),
    tower: nat.max(30),
    claims: z.record(z.string().regex(/^[a-z][a-z0-9-]*@\d+$/), MedalSchema),
    history: z
      .array(
        z.object({
          id: nat.min(1),
          tick: nat,
          contract: z.string().regex(/^[a-z][a-z0-9-]*$/),
          version: nat.min(1),
          engine: z.string().max(120),
          language: z.enum(AVAILABLE_LANGUAGES).default(LEGACY_LANGUAGE),
          runtimeVersion: z.string().max(60).optional(),
          costModel: z.string().max(60).optional(),
          hashes: z.array(z.string().max(64)).min(1).max(8),
          configuration: z.string().max(120),
          scripts: z.array(z.string().max(20_000)).min(1).max(8),
          limits: z.object({ ticks: nat, instructions: nat, events: nat }),
          verdict: VerdictSchema,
          medal: MedalSchema.optional(),
          metrics: z.object({
            ticks: nat,
            instructions: nat,
            computeTicks: nat,
            gameplayTicks: nat,
            apiCalls: nat,
            invalidActions: nat,
            validActions: nat,
            events: nat,
          }),
          actors: z
            .array(
              z.object({
                id: nat.min(1).max(8),
                instructions: nat,
                computeTicks: nat,
                gameplayTicks: nat,
                apiCalls: nat,
              }),
            )
            .max(8),
          publicCases: z
            .array(
              z.object({
                verdict: VerdictSchema,
                message: z.string().max(500).optional(),
                line: nat.optional(),
                expected: z.string().max(180).optional(),
                actual: z.string().max(180).optional(),
              }),
            )
            .max(12),
          hidden: z.object({
            passed: nat,
            total: nat,
            verdicts: z.partialRecord(VerdictSchema, nat),
          }),
          reward: nat,
        }),
      )
      .max(EDUCATION_HISTORY_LIMIT),
  })
  .refine(
    (p) =>
      p.rev === p.next - 1 &&
      Object.keys(p.claims).length <= 256 &&
      p.history.reduce(
        (n, entry) => n + entry.scripts.reduce((size, script) => size + script.length, 0),
        0,
      ) <= EDUCATION_SOURCE_BUDGET &&
      p.history.every(
        (s, i) =>
          s.id < p.next &&
          (i === 0 || p.history[i - 1]!.id > s.id) &&
          s.hashes.length === s.scripts.length &&
          s.hidden.passed <= s.hidden.total &&
          (s.verdict === 'APPROVED') === !!s.medal &&
          (s.verdict === 'APPROVED' || s.reward === 0),
      ),
  );
const AttemptMeasurementSchema = z.object({
  instructions: nat,
  computeTicks: nat,
  gameplayTicks: nat,
  apiCalls: nat,
  restarts: nat,
  runs: nat,
});
const ActiveChalSchema = z
  .object({
    uid: nat,
    kind: z.enum(KINDS),
    difficulty: DIFFS,
    level: z.number().int().min(1).max(20),
    seed: nat,
    artifact: z.enum(ART_IDS).nullable(),
    adventurer: z.number().int().min(1),
    start: nat,
    end: nat.nullable(),
    status: z.enum(['ACTIVE', 'VICTORY', 'DEFEAT']),
    done: z.boolean(),
    actions: nat,
    invalid: nat,
    deadline: nat.nullable(),
    messages: nat,
    attempt: nat,
    script: z.string().max(20_000),
    instr0: nat,
    instr: nat,
    measurement: AttemptMeasurementSchema.optional(),
    g: z.record(z.string(), z.unknown()),
    why: z.string().max(400),
  })
  .refine((a) => {
    // estado do minijogo: precisa ser legível pelas próprias regras (fronteira de confiança do import)
    try {
      const r = REGISTRY[a.kind as keyof typeof REGISTRY];
      r.view(structuredClone(a.g));
      r.score(a.g);
      return true;
    } catch {
      return false;
    }
  }, 'Estado de desafio inválido.');
const ChalSchema = z.object({
  next: z.number().int().min(1),
  active: z.record(z.string().regex(/^\d+$/), ActiveChalSchema),
  history: z
    .array(
      z.object({
        uid: nat,
        kind: z.enum(KINDS),
        difficulty: DIFFS,
        level: z.number().int().min(1),
        artifact: z.enum(ART_IDS).nullable(),
        adventurer: z.number().int().min(1),
        start: nat,
        end: nat,
        status: z.enum(['AVAILABLE', 'ACTIVE', 'VICTORY', 'DEFEAT', 'ABANDONED', 'COMPLETED']),
        score: z.number(),
        rewards: z.string().max(400),
        measurement: AttemptMeasurementSchema.optional(),
        actions: nat.optional(),
        invalidActions: nat.optional(),
      }),
    )
    .max(50),
  records: z.record(
    z.string(),
    z.object({
      kind: z.enum(KINDS),
      difficulty: DIFFS,
      level: z.number().int().min(1),
      artifact: z.enum(ART_IDS).nullable(),
      seed: nat,
      score: z.number(),
      ticks: nat,
      instructions: nat,
      measurement: AttemptMeasurementSchema.optional(),
      actions: nat,
      invalidActions: nat.optional(),
      adventurer: nat.min(1).optional(),
      result: z.enum(['VICTORY', 'DEFEAT', 'ABANDONED']),
      script: z.string().max(20_000),
      tick: nat,
    }),
  ),
  claims: z.array(z.string().max(80)).max(500),
  scaleBest: z.record(z.string(), nat),
  scales: nat,
  fragments: nat,
  artifacts: z.array(z.enum(ART_IDS)),
  equipped: z.enum(ART_IDS).nullable(),
}) as unknown as z.ZodType<ChalState>; // ids validados como texto; tipos literais vêm do motor

export const SettingsSchema = z.object({
  defaultSpeed: z.number().int().min(1).max(16),
  autosave: z.boolean(),
  sound: z.boolean().optional(),
});
export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = { defaultSpeed: 4, autosave: true, sound: true };

const count = z.number().int().min(0);
const LootV2Schema = z.object({ coins: count, jelly: count });
const LootSchema = z.object({
  coins: count,
  jelly: count,
  bones: count,
  crystals: count,
  cores: count,
  energy: count,
  runes: count,
});
const MonsterSchema = z.object({
  id: z.number().int().min(1),
  type: z.enum(ENEMY_IDS),
  state: z.enum(['MATERIALIZING', 'READY', 'FAILED', 'DEFEATED', 'FUSION_MEMBER']),
  hp: count,
  readyAt: count,
  willFail: z.boolean(),
  power: count.max(15),
  fusion: z.number().int().nullable(),
  syn: z.object({ type: z.enum(ENEMY_IDS), x: count, y: count, used: z.boolean() }).nullable(),
});
const CellV2Schema = z.object({
  alive: z.boolean(),
  hp: z.number(),
  respawnAt: z.number(),
  variant: z.number(),
  loot: LootV2Schema,
});
const CellSchema = CellV2Schema.extend({
  loot: LootSchema,
  surface: z.enum(['stone', 'circle']),
  mode: z.enum(['slime', 'summon']),
  mon: MonsterSchema.nullable(),
});
const FusionSchema = z.object({
  id: z.number().int().min(1),
  size: z.number().int().min(2).max(8),
  ax: count,
  ay: count,
  hp: count,
  maxHp: count,
});

const WorldBase = {
  economyVersion: z.union([z.literal(1), z.literal(2)]).optional(),
  mastery: z.record(z.string(), count).optional(),
  serpent: z
    .object({
      active: z.boolean(),
      trail: z.array(z.tuple([count, count])).max(64),
      apple: z.tuple([count, count]),
      collected: count,
    })
    .nullable()
    .optional(),
  seed: z.number(),
  rng: z.number(),
  tick: count,
  level: z.number().int().min(1),
  xp: count,
  coins: count,
  jelly: count,
  techs: z.array(z.string()),
  introDone: z.boolean(),
};
const GridV2 = {
  w: z.number().int().min(1).max(8),
  h: z.number().int().min(1).max(8),
  x: count,
  y: count,
  objectives: z.array(z.string()),
};

type Grid = { w: number; h: number; x: number; y: number; techs: string[]; cells: unknown[] };
const gridChecks = <T extends Grid>(z0: z.ZodType<T>) =>
  z0
    .refine((w) => w.cells.length === w.w * w.h, 'Quantidade de células não bate com o tamanho da arena.')
    .refine((w) => w.x < w.w && w.y < w.h, 'Posição fora da arena.')
    .refine((w) => w.techs.every((t) => techById(t)), 'Conhecimento desconhecido no save.');

const WorldV2Schema = gridChecks(z.object({ ...WorldBase, ...GridV2, cells: z.array(CellV2Schema).max(64) }));

const consistent = <
  T extends {
    w: number;
    h: number;
    nextId: number;
    fusions: z.infer<typeof FusionSchema>[];
    cells: z.infer<typeof CellSchema>[];
  },
>(
  s: z.ZodType<T>,
) =>
  s
    .refine((w) => {
      // criaturas só existem em células de invocação; ids únicos; nenhuma criatura acima do próximo id
      const ids = w.cells.flatMap((c) => (c.mon ? [c.mon.id] : []));
      return (
        new Set(ids).size === ids.length &&
        ids.every((i) => i < w.nextId) &&
        w.cells.every((c) => !c.mon || c.mode === 'summon')
      );
    }, 'Criaturas inconsistentes no save.')
    .refine((w) => {
      // cada fusão tem exatamente size² membros, todos golens em FUSION_MEMBER, dentro da arena
      return w.fusions.every((f) => {
        if (f.ax + f.size > w.w || f.ay + f.size > w.h) return false;
        let n = 0;
        for (const [i, c] of w.cells.entries())
          if (c.mon?.fusion === f.id) {
            if (c.mon.state !== 'FUSION_MEMBER' || c.mon.type !== 'Golem') return false;
            const x = i % w.w;
            const y = Math.floor(i / w.w);
            if (x < f.ax || x >= f.ax + f.size || y < f.ay || y >= f.ay + f.size) return false;
            n++;
          }
        return n === f.size * f.size;
      });
    }, 'Fusão inconsistente no save.');

const WorldV3Schema = consistent(
  gridChecks(
    z.object({
      ...WorldBase,
      ...GridV2,
      bones: count,
      crystals: count,
      cores: count,
      energy: count,
      runes: count,
      nextId: z.number().int().min(1),
      fusions: z.array(FusionSchema).max(16),
      cells: z.array(CellSchema).max(64),
    }),
  ),
);

const Totals = z.object(
  Object.fromEntries(RESOURCE_IDS.map((k) => [k, count])) as Record<ResourceId, typeof count>,
);
const EcoSchema = z.object({
  caps: z.object({ energy: z.number().int().min(1), water: z.number().int().min(1) }),
  ledger: z.object({
    start: count,
    produced: Totals,
    consumed: Totals,
    wasted: Totals,
    ring: z.object({
      ids: z.array(z.number().int().min(-1)).length(60),
      v: z.object(
        Object.fromEntries(RESOURCE_IDS.map((k) => [k, z.array(count).length(180)])) as Record<
          ResourceId,
          z.ZodArray<typeof count>
        >,
      ),
    }),
  }),
  energyMode: z.enum(['off', 'auto', 'reserve']),
  energyReserve: count,
  energyFrac: z.number().int().min(0).max(999),
  energyActive: z.boolean(),
  waterProgress: count,
  corruption: count.max(10).default(0),
  upgrades: z.record(z.string(), z.number().int().min(0).max(50)),
});
const MonsterV4Schema = MonsterSchema.extend({
  work: count,
  cat: z.boolean().default(false),
  corrupt: z.boolean().default(false),
});
const CellV4Schema = CellSchema.extend({
  mon: MonsterV4Schema.nullable(),
  loot: LootSchema.extend({ water: count, catalyst: count, essence: count, ancient: count.default(0) }),
  bless: z.number().int().min(0).max(1000),
  circleUses: count.optional(),
});

const HeroSchema = z.object({
  hp: count,
  mana: count,
  hpAcc: count.max(999),
  manaAcc: count.max(999),
  clock: count,
  downUntil: count,
});
const TrainingSchema = z.object({
  active: z.boolean(),
  kind: z.enum(TRAINING_KINDS),
  present: z.boolean(),
  enemyHp: count,
  nextAttack: count,
  spawnAt: count,
  rng: z.number(),
  kills: count,
});

const worldV4Shape = {
  ...WorldBase,
  ...GridV2,
  bones: count,
  crystals: count,
  cores: count,
  energy: count,
  runes: count,
  water: count,
  catalyst: count,
  essence: count,
  eco: EcoSchema,
  nextId: z.number().int().min(1),
  fusions: z.array(FusionSchema).max(16),
  cells: z.array(CellV4Schema).max(64),
};
const WorldV4Schema = consistent(gridChecks(z.object(worldV4Shape)));
type RpgWorld = {
  tick: number;
  hero: z.infer<typeof HeroSchema>;
  training: z.infer<typeof TrainingSchema>;
};
const rpgChecks = <T extends RpgWorld>(s: z.ZodType<T>) =>
  s
    .refine((w) => w.hero.clock <= w.tick, 'Relógio do aventureiro adiante do tempo simulado.')
    .refine((w) => (w.hero.hp === 0) === (w.hero.downUntil !== 0), 'Estado de derrota inconsistente.')
    .refine(
      (w) =>
        (!w.training.present || w.training.active) &&
        (!w.training.active || w.hero.hp > 0) &&
        w.training.enemyHp <= (trainingDef(w.training.kind)?.hp ?? 0) &&
        w.training.present === w.training.enemyHp > 0,
      'Campo de treinamento inconsistente.',
    );
const v5Shape = { ...worldV4Shape, hero: HeroSchema, training: TrainingSchema };
const WorldV5Schema = consistent(rpgChecks(gridChecks(z.object(v5Shape))));

const ItemSchema = z.object({
  uid: z.number().int().min(1),
  def: z.string().refine((d) => gearDef(d), 'Equipamento desconhecido no save.'),
  level: z.number().int().min(0).max(5),
  ench: z
    .array(z.string().refine((e) => enchantDef(e), 'Encantamento desconhecido no save.'))
    .max(MAX_ENCHANTS)
    .refine((a) => new Set(a).size === a.length, 'Encantamento repetido no save.'),
});
const InvSchema = z.object({
  items: z.array(ItemSchema).max(MAX_ITEMS),
  equipped: z.object(Object.fromEntries(SLOT_IDS.map((k) => [k, z.number().int().min(1).optional()]))),
  nextItem: z.number().int().min(1),
});
const invChecks = <T extends { inv: z.infer<typeof InvSchema>; level: number }>(s: z.ZodType<T>) =>
  s.refine((w) => {
    const { items, equipped, nextItem } = w.inv;
    const ids = items.map((i) => i.uid);
    if (new Set(ids).size !== ids.length || ids.some((i) => i >= nextItem)) return false;
    const used = new Set<number>();
    for (const slot of SLOT_IDS) {
      const uid = equipped[slot];
      if (uid === undefined) continue;
      const d = gearDef(items.find((i) => i.uid === uid)?.def ?? '');
      if (!d || d.slot !== slot || used.has(uid)) return false;
      used.add(uid);
    }
    const wd = gearDef(items.find((i) => i.uid === equipped.weapon)?.def ?? '');
    return !(wd?.twoHanded && equipped.offhand !== undefined);
  }, 'Inventário inconsistente no save.');
const v6Shape = { ...v5Shape, inv: InvSchema };
const WorldV6Schema = consistent(rpgChecks(invChecks(gridChecks(z.object(v6Shape)))));

const EffectSchema = z.object({
  id: z.string().refine((i) => effectDef(i), 'Efeito desconhecido no save.'),
  until: z.number().int().min(0),
  next: z.number().int().min(0),
  power: z.number().int().min(0).max(100_000),
});
const SkillsSchema = z.object({
  cd: z.record(z.string(), z.number().int().min(0)),
  fx: z.array(EffectSchema).max(16),
});
const BagSchema = z
  .record(z.string(), z.number().int().min(0))
  .refine(
    (b) => Object.entries(b).every(([k, v]) => itemDef(k) && v <= itemDef(k)!.cap),
    'Mochila inconsistente no save.',
  );
const skillChecks = <T extends { tick: number; skills: z.infer<typeof SkillsSchema> }>(s: z.ZodType<T>) =>
  s.refine((w) => {
    const ids = w.skills.fx.map((e) => e.id);
    return (
      new Set(ids).size === ids.length &&
      Object.keys(w.skills.cd).every((k) => k === 'potion' || k === 'dodge' || skillDef(k)) &&
      w.skills.fx.every((e) => e.until > w.tick || e.until === 0)
    );
  }, 'Habilidades ou efeitos inconsistentes no save.');
const v7Shape = { ...v6Shape, skills: SkillsSchema, bag: BagSchema };
const WorldV7Schema = consistent(skillChecks(rpgChecks(invChecks(gridChecks(z.object(v7Shape))))));

const monsterIds = MONSTERS.map((m) => m.id) as [string, ...string[]];
const encIds = ENCOUNTERS.map((e) => e.id) as [string, ...string[]];
const STATUSES = [
  'NOT_STARTED',
  'ACTIVE',
  'PHASE_TRANSITION',
  'VICTORY',
  'DEFEAT',
  'REWARD_CLAIMED',
] as const;
const FOE_STATES = [
  'IDLE',
  'PATROLLING',
  'ALERT',
  'CHASING',
  'ATTACKING',
  'TELEGRAPHING',
  'RECOVERING',
  'DEFENDING',
  'RETREATING',
  'CASTING',
  'SUMMONING',
  'STUNNED',
  'DEFEATED',
] as const;
const tickN = z
  .number()
  .int()
  .min(0)
  .max(2 ** 40);
const cell = z.number().int().min(0).max(11);
const smallInt = z.number().int().min(-1_000_000).max(1_000_000);
const FoeSchema = z.object({
  id: z.number().int().min(1),
  type: z.enum(monsterIds),
  x: cell,
  y: cell,
  hp: count.max(100_000),
  maxHp: count.max(100_000),
  state: z.enum(FOE_STATES),
  since: tickN,
  next: tickN,
  fx: z.array(EffectSchema).max(8),
  mem: z
    .record(z.string().max(24), smallInt)
    .refine((m) => Object.keys(m).length <= 16, 'Memória excessiva.'),
});
const TeleSchema = z.object({
  id: z.number().int().min(1),
  foe: z.number().int().min(1),
  name: z.string().max(40),
  cells: z.array(z.tuple([cell, cell])).max(64),
  start: tickN,
  impact: tickN,
  damage: count.max(100_000),
  dtype: z.enum(DAMAGE_TYPES),
  threat: z.boolean(),
  poison: count.max(1000),
  steal: count.max(1000),
  drain: count.max(1000),
});
const TimerSchema = z.object({
  at: tickN,
  seq: z.number().int().min(1),
  type: z.string().max(24),
  x: cell,
  y: cell,
});
const RunSchema = z.object({
  dealt: count,
  taken: count,
  casts: count,
  potions: count,
  moves: count,
  dodges: count,
  avoided: count,
  invalid: count,
  hits: count,
  kills: count,
  skills: z.record(z.string().max(24), count),
});
const EncSchema = z
  .object({
    active: z.boolean(),
    id: z.enum(encIds),
    since: tickN,
    w: z.number().int().min(1).max(11),
    h: z.number().int().min(1).max(11),
    hx: cell,
    hy: cell,
    foes: z.array(FoeSchema).max(ENC_LIMITS.maxFoes),
    nextFoe: z.number().int().min(1),
    tele: z.array(TeleSchema).max(64),
    nextTele: z.number().int().min(1),
    timers: z.array(TimerSchema).max(32),
    nextTimer: z.number().int().min(1),
    phase: z.number().int().min(1).max(3),
    status: z.enum(STATUSES),
    until: tickN,
    rng: z.number().int().min(0).max(0xffffffff),
    hist: z.array(z.string().max(40)).max(ENC_LIMITS.history),
    invulnUntil: tickN,
    lastTarget: count,
    kills: count,
    lost: count,
    run: RunSchema,
  })
  .refine((e) => {
    const d = encounterDef(e.id);
    if (!d || e.w !== d.w || e.h !== d.h || e.hx >= e.w || e.hy >= e.h) return false;
    const ids = e.foes.map((f) => f.id);
    if (new Set(ids).size !== ids.length || ids.some((i) => i >= e.nextFoe)) return false;
    const seen = new Set<string>([`${e.hx},${e.hy}`]);
    for (const f of e.foes) {
      const m = monsterDef(f.type);
      if (!m || f.x >= e.w || f.y >= e.h || f.hp > f.maxHp || seen.has(`${f.x},${f.y}`)) return false;
      seen.add(`${f.x},${f.y}`);
    }
    return e.tele.every(
      (t) => t.impact >= t.start && t.id < e.nextTele && t.cells.every(([x, y]) => x < e.w && y < e.h),
    );
  }, 'Encontro inconsistente no save.');
const SummarySchema = z.object({
  result: z.enum(['VICTORY', 'DEFEAT', 'LEFT']),
  ticks: count,
  dealt: count,
  taken: count,
  casts: count,
  potions: count,
  dodges: count,
  avoided: count,
  kills: count,
  rewards: z.record(z.string(), count),
  xp: count,
  recipes: z.array(z.string().max(32)).max(8),
  record: z.boolean(),
});
const EncMetaSchema = z
  .object({
    done: z.record(
      z.string().refine((k) => encIds.includes(k), 'Encontro desconhecido no save.'),
      z.object({
        state: z.enum(STATUSES),
        wins: count,
        defeats: count,
        claimed: z.boolean(),
        best: z.object({ ticks: count, taken: count }).nullable(),
        last: SummarySchema.nullable(),
      }),
    ),
    recipes: z.array(z.string().max(32)).max(16),
  })
  .refine(
    (m) =>
      Object.values(m.done).every((d) => !d.claimed || d.wins > 0) &&
      new Set(m.recipes).size === m.recipes.length &&
      m.recipes.every((r) => !!gearDef(r)),
    'Registro de encontros inconsistente no save.',
  );
const v8Shape = { ...v7Shape, enc: EncSchema.nullable(), encMeta: EncMetaSchema };
const WorldV8Schema = consistent(skillChecks(rpgChecks(invChecks(gridChecks(z.object(v8Shape))))));

const dcoord = z.number().int().min(0).max(40);
const DunObjSchema = z.object({
  id: z.number().int().min(1).max(500),
  kind: z.enum(OBJ_KINDS as [string, ...string[]]) as z.ZodType<DunObj['kind']>,
  sub: z.string().max(16).optional(),
  x: dcoord,
  y: dcoord,
  s: z.number().int().min(0).max(9),
  p: z.record(z.string().max(12), z.number().int().min(-1_000_000).max(1_000_000)),
  l: z.array(z.number().int().min(1).max(500)).max(8).optional(),
});
const MinoSchema = z.object({
  x: dcoord,
  y: dcoord,
  home: z.tuple([dcoord, dcoord]).optional(),
  hp: count.max(100_000),
  maxHp: count.max(100_000),
  state: z.enum([
    'PATROLLING',
    'ALERT',
    'CHASING',
    'TELEGRAPHING',
    'RECOVERING',
    'INVESTIGATING',
    'DEFEATED',
  ]),
  next: tickN,
  tx: dcoord,
  ty: dcoord,
  atk: z.array(z.tuple([dcoord, dcoord])).max(8),
  impact: tickN,
  lost: tickN,
  hits: count,
});
const DunSiteSchema = z
  .object({
    id: z.string().max(24),
    kind: z.enum(['crypt', 'crystal', 'maze']),
    gen: z.number().int().min(1).max(999),
    seed: z.number().int().min(0).max(0xffffffff),
    size: z.number().int().min(0).max(15),
    w: z.number().int().min(5).max(40),
    h: z.number().int().min(5).max(40),
    terr: z.string().max(1600),
    objs: z.array(DunObjSchema).max(200),
    entry: z.tuple([dcoord, dcoord]),
    exit: z.tuple([dcoord, dcoord]),
    hx: dcoord,
    hy: dcoord,
    disc: z.string().max(1600),
    seen: z.record(z.string().max(6), z.number().int().min(0).max(9)),
    mino: MinoSchema.nullable(),
    inv: tickN.optional(),
    claimed: z.array(z.string().max(60)).max(400),
    keys: z.array(z.number().int().min(1).max(9)).max(12),
    reuse: count.max(99),
    done: z.boolean(),
    since: tickN,
    run: z.object({
      moves: count,
      invalid: count,
      senses: count,
      damage: count,
      revisits: count,
      cost: count,
    }),
    best: z.object({ ticks: count, moves: count }).nullable(),
    entered: count,
    completed: count,
    rng: z.number().int().min(0).max(0xffffffff),
    prog: z.record(z.string().max(12), z.number().int().min(0).max(1_000_000)),
  })
  .refine((d) => {
    const n = d.w * d.h;
    if (d.terr.length !== n || d.disc.length !== n) return false;
    if (![...d.terr].every((c) => TERRAIN_CHARS.includes(c)) || !/^[01]+$/.test(d.disc)) return false;
    const wall = (x: number, y: number) => x >= d.w || y >= d.h || d.terr[y * d.w + x] === '#';
    if (wall(d.entry[0], d.entry[1]) || wall(d.exit[0], d.exit[1]) || wall(d.hx, d.hy)) return false;
    const ids = d.objs.map((o) => o.id);
    if (new Set(ids).size !== ids.length) return false;
    if (d.objs.some((o) => wall(o.x, o.y) || (o.l ?? []).some((l) => !ids.includes(l)))) return false;
    if (d.mino && (wall(d.mino.x, d.mino.y) || d.mino.hp > d.mino.maxHp)) return false;
    if (d.mino?.home && (d.kind !== 'maze' || d.gen < 3 || wall(...d.mino.home))) return false;
    // chaves seguram só cores que existem; recompensas entregues têm o prefixo do próprio id
    return d.claimed.every((c) => c.startsWith(d.id + ':')) && new Set(d.claimed).size === d.claimed.length;
  }, 'Masmorra inconsistente no save.');
const DunSchema = z
  .object({
    active: z.string().max(12).nullable(),
    sites: z.record(z.string().max(12), DunSiteSchema),
    mazeSeq: count.max(100_000),
  })
  .refine(
    (d) =>
      (d.active === null || d.active in d.sites) &&
      Object.entries(d.sites).every(([k, v]) => (k === 'abyss' ? v.id.startsWith('abyss-') : k === v.kind)),
    'Masmorra inconsistente no save.',
  );
const v9Shape = { ...v8Shape, ancient: count, dun: DunSchema };
const AdventurerSchema = invChecks(
  z.object({
    id: z.number().int().min(2).max(32),
    name: z.string().min(1).max(60),
    role: z.string().max(80),
    code: z.string().max(20_000),
    busyUntil: tickN,
    energyMode: z.enum(['off', 'auto', 'reserve']).optional(),
    energyReserve: count.optional(),
    team: z.object({ x: v9Shape.x, y: v9Shape.y, invulnerableUntil: tickN, lastTarget: count }).optional(),
    x: v9Shape.x,
    y: v9Shape.y,
    level: v9Shape.level,
    xp: v9Shape.xp,
    hero: HeroSchema,
    training: TrainingSchema,
    inv: InvSchema,
    skills: SkillsSchema,
    bag: BagSchema,
    enc: EncSchema.nullable(),
    dun: z
      .object({
        active: z.string().max(12).nullable(),
        sites: z.record(z.string(), DunSiteSchema),
        mazeSeq: count,
      })
      .refine(
        (d) => Object.keys(d.sites).length === 0 && d.mazeSeq === 0,
        'Os mapas ficam no registro central da campanha.',
      ),
  }),
);
const ownerShape = { actor: z.number().int().min(1).max(32), run: count };
const PayloadSchema = z.custom<Payload>(validPayload, 'Conteúdo compartilhado inválido.');
const servicesSchema = z.object({
  rev: count,
  next: count.min(1),
  reservations: z
    .array(
      z
        .object({
          ...ownerShape,
          id: count.min(1),
          resource: z.enum(RESOURCE_IDS),
          amount: count.min(1),
          remaining: count,
          created: tickN,
          expires: tickN,
          state: z.enum(['ACTIVE', 'PARTIALLY_CONSUMED', 'CONSUMED', 'RELEASED', 'EXPIRED']),
        })
        .refine((r) => r.remaining <= r.amount && r.expires >= r.created),
    )
    .max(GUILD_LIMITS.records),
  messages: z
    .array(
      z
        .object({
          id: count.min(1),
          from: ownerShape.actor,
          to: ownerShape.actor,
          sent: tickN,
          at: tickN,
          value: PayloadSchema,
        })
        .refine((m) => m.at === m.sent + 1),
    )
    .max(GUILD_LIMITS.messages),
  memory: z
    .array(z.object({ key: z.string().min(1).max(48), rev: count, value: PayloadSchema }))
    .max(GUILD_LIMITS.keys),
  locks: z
    .array(
      z
        .object({
          key: z.string().min(3).max(50),
          capacity: z.number().int().min(1).max(8),
          owners: z.array(z.object({ ...ownerShape, acquired: tickN })).max(8),
          waiting: z.array(z.object({ ...ownerShape, id: count.min(1), expires: tickN })).max(32),
        })
        .refine((lock) => lock.owners.length <= lock.capacity),
    )
    .max(GUILD_LIMITS.keys),
  tasks: z
    .array(
      z
        .object({
          id: count.min(1),
          queue: z.string().min(1).max(48),
          creator: ownerShape.actor,
          value: PayloadSchema,
          created: tickN,
          owner: z.object(ownerShape).nullable(),
          until: tickN,
          attempts: z.number().int().min(0).max(3),
          status: z.enum(['PENDING', 'CLAIMED', 'COMPLETED', 'FAILED', 'RETRYABLE']),
        })
        .refine((task) => !!task.owner === (task.status === 'CLAIMED')),
    )
    .max(GUILD_LIMITS.records),
  tiles: z
    .array(z.object({ ...ownerShape, x: v9Shape.x, y: v9Shape.y, until: tickN }))
    .max(64)
    .optional(),
});
const GuildSchema = z
  .object({
    name: z.string().min(1).max(60),
    primaryName: z.string().min(1).max(60),
    primaryRole: z.string().max(80),
    primaryBusyUntil: tickN,
    cursor: count.max(31).optional(),
    members: z.array(AdventurerSchema).max(31),
    services: servicesSchema.optional(),
  })
  .refine(
    (g) => g.members.every((member, i) => member.id === i + 2),
    'Identidades da guilda inconsistentes.',
  );
const MaterialSchema = z.partialRecord(z.enum(Object.keys(MATERIALS) as Material[]), count);
const BaseSchema = z
  .object({
    size: z.literal(BASE_SIZES),
    nextId: count.min(1),
    revision: count,
    materials: MaterialSchema,
    reviewAt: tickN.optional(),
    energyUsed: count.optional(),
    energyReserve: count.optional(),
    materialLimits: MaterialSchema.optional(),
    market: z
      .object({
        stock: z.record(z.enum(MARKET_IDS), count),
        due: tickN,
        history: z
          .array(
            z.object({
              tick: tickN,
              actor: count.min(1).max(32),
              resource: z.enum(MARKET_IDS),
              count: count.min(1).max(TRADE_BATCH),
              coins: count.min(1),
              side: z.enum(['buy', 'sell']),
            }),
          )
          .max(BASE_LIMITS.history),
      })
      .refine((market) => MARKET_IDS.every((id) => market.stock[id] <= 2 * MARKET_GOODS[id].reference))
      .optional(),
    budgets: z
      .array(
        z
          .object({
            name: z.string().min(1).max(32),
            limit: count,
            used: count,
          })
          .refine((budget) => budget.used <= budget.limit),
      )
      .max(12)
      .optional(),
    jobs: z
      .array(
        z.object({
          id: count.min(1),
          site: count.min(1),
          recipe: z.string().max(48),
          count: count.min(1).max(50),
          actor: count.min(1).max(32),
          priority: z.number().int().min(-9).max(9),
          state: z.enum(JOB_STATES),
          created: tickN,
          started: tickN.nullable(),
          due: tickN.nullable(),
          blockedSince: tickN.optional(),
          blockedTicks: tickN.optional(),
        }),
      )
      .max(BASE_LIMITS.jobs)
      .optional(),
    facilities: z
      .array(
        z.object({
          id: count.min(1),
          type: z.enum(FACILITY_IDS),
          x: count.max(31),
          y: count.max(31),
          rotated: z.boolean(),
          level: count.max(5),
          started: tickN,
          due: tickN,
          paused: z.boolean(),
          priority: z.number().int().min(-9).max(9),
          energyLimit: count.max(1000).optional(),
          visits: z.array(tickN).max(5).optional(),
        }),
      )
      .max(BASE_LIMITS.facilities),
  })
  .refine((base) => {
    const ids = new Set<number>();
    const cells = new Set<number>();
    if (base.budgets && new Set(base.budgets.map((b) => b.name)).size !== base.budgets.length) return false;
    if (base.facilities.filter((f) => f.type === 'Headquarters').length !== 1) return false;
    for (const site of base.facilities) {
      if (
        ids.has(site.id) ||
        site.id >= base.nextId ||
        site.level > FACILITIES[site.type].maxLevel ||
        (!site.level && !site.due) ||
        (site.due && site.due <= site.started)
      )
        return false;
      ids.add(site.id);
      const [wide, high] = footprint(site.type, site.rotated);
      if (site.x + wide > base.size || site.y + high > base.size) return false;
      for (let y = site.y; y < site.y + high; y++)
        for (let x = site.x; x < site.x + wide; x++) {
          if (baseTerrain(x, y) !== 'stone' || cells.has(y * base.size + x)) return false;
          cells.add(y * base.size + x);
        }
    }
    for (const job of base.jobs ?? []) {
      const site = base.facilities.find((f) => f.id === job.site);
      const recipe = industryRecipe(job.recipe);
      if (
        ids.has(job.id) ||
        job.id >= base.nextId ||
        !recipe ||
        (site && site.type !== recipe.facility) ||
        (!site && job.state !== 'COMPLETED' && job.state !== 'CANCELLED') ||
        job.count > recipe.maxBatch ||
        (job.state === 'RUNNING') !== (job.due !== null) ||
        (['RUNNING', 'WAITING_OUTPUT', 'READY', 'COMPLETED'].includes(job.state) && job.started === null) ||
        (job.started !== null && job.started < job.created) ||
        (job.due !== null && (job.started === null || job.due <= job.started))
      )
        return false;
      ids.add(job.id);
    }
    return true;
  }, 'Planta da base inconsistente.');
const RelicSchema = z.enum(RELICS.map((r) => r.id));
const EndgameAttemptShape = {
  id: count.min(1),
  version: z.literal(1),
  mode: z.enum(ENDGAME_MODES),
  difficulty: z.enum(ENDGAME_DIFFICULTIES),
  seed: count.max(0xffffffff),
  actor: z.literal(1),
  started: tickN,
  stage: count.min(1).max(1_000_000),
  cleared: count.max(1_000_000),
  damage: count,
  dealt: count,
  moves: count,
  instructions: count,
  participants: z.array(count.min(1).max(32)).min(1).max(32),
  supplies: count.max(100),
  modifiers: z.array(z.string().max(60)).max(16),
  relic: RelicSchema.nullable(),
};
const EndgameRecordSchema = z.object({
  ...EndgameAttemptShape,
  ended: tickN,
  result: z.enum(ENDGAME_RESULTS),
  coins: count,
});
const EndgameSchema = z.object({
  completed: tickN.nullable(),
  next: count.min(1),
  rev: count,
  active: z
    .object({
      ...EndgameAttemptShape,
      status: z.enum(['active', 'checkpoint']),
      pending: count,
    })
    .nullable(),
  history: z.array(EndgameRecordSchema).max(40),
  records: z.record(z.string().max(64), EndgameRecordSchema),
  events: z
    .object({
      next: count.min(1),
      due: tickN,
      completed: count,
      active: z
        .object({
          id: count.min(1),
          type: z.enum(Object.keys(ENDGAME_EVENTS) as EndgameEventKind[]),
          started: tickN,
          ends: tickN,
          progress: count,
        })
        .nullable(),
    })
    .nullable(),
  relics: z.array(RelicSchema).max(RELICS.length),
  equipped: RelicSchema.nullable(),
  genesis: z
    .array(
      z.object({
        name: z.string().max(60),
        mode: z.enum(GENESIS_MODES),
        seed: count.max(0x7fffffff),
        manifestHash: z.string().max(20),
        ticks: tickN,
        instructions: count,
        agents: count.min(1).max(32),
        approved: z.boolean(),
        reward: count,
      }),
    )
    .max(24),
  genesisClaims: z.array(z.enum(GENESIS_MODES)).max(GENESIS_MODES.length),
  origin: z
    .object({
      name: z.string().min(1).max(60),
      seed: count.max(0xffffffff),
      rules: z.array(z.enum(NG_RULES)).max(NG_RULES.length),
    })
    .optional(),
});

const WorldSchema = consistent(
  skillChecks(
    rpgChecks(
      invChecks(
        gridChecks(
          z.object({
            ...v9Shape,
            guild: GuildSchema.optional(),
            base: BaseSchema.optional(),
            chal: ChalSchema.optional(),
            education: EducationSchema.optional(),
            endgame: EndgameSchema.optional(),
          }),
        ),
      ),
    ),
  ),
) satisfies z.ZodType<WorldState>;

const WorldV1Schema = z.object({
  ...WorldBase,
  slime: z.object({ alive: z.boolean(), hp: z.number(), respawnAt: z.number(), variant: z.number() }),
  loot: LootV2Schema,
});

const SaveBase = {
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  language: z.enum(AVAILABLE_LANGUAGES).default(LEGACY_LANGUAGE),
  updatedAt: z.number(),
  code: z.string().max(20_000),
  files: z.record(z.string().min(1).max(60), z.string().max(20_000)).optional(),
  settings: SettingsSchema,
};

export const SaveSchema = z
  .object({
    ...SaveBase,
    saveVersion: z.union([
      z.literal(SAVE_VERSION),
      z.literal(GUILD_SAVE_VERSION),
      z.literal(BASE_SAVE_VERSION),
      z.literal(CHAL_SAVE_VERSION),
      z.literal(EDU_SAVE_VERSION),
      z.literal(ENDGAME_SAVE_VERSION),
    ]),
    world: WorldSchema,
  })
  .refine((save) => {
    const w = save.world;
    const chal = save.saveVersion === CHAL_SAVE_VERSION;
    const education = save.saveVersion === EDU_SAVE_VERSION;
    const endgame = save.saveVersion === ENDGAME_SAVE_VERSION;
    if (
      endgame !== !!w.endgame ||
      (!endgame && (education !== !!w.education || (!education && chal !== !!w.chal)))
    )
      return false;
    if (w.endgame) {
      const p = w.endgame;
      if (
        (p.completed !== null && p.completed > w.tick) ||
        (p.active && (p.active.started > w.tick || p.active.id >= p.next)) ||
        [...p.history, ...Object.values(p.records)].some(
          (r) => r.id >= p.next || r.ended > w.tick || r.started > r.ended,
        )
      )
        return false;
      if (
        (p.completed === null && (p.active || p.history.length || p.events || p.relics.length)) ||
        (p.completed === null && (p.genesis.length || p.genesisClaims.length)) ||
        new Set(p.genesisClaims).size !== p.genesisClaims.length ||
        (p.equipped !== null && !p.relics.includes(p.equipped)) ||
        new Set(p.relics).size !== p.relics.length ||
        (p.origin && new Set(p.origin.rules).size !== p.origin.rules.length) ||
        Object.entries(p.records).some(([key, r]) => key !== endgameRecordKey(r)) ||
        (p.events?.active &&
          (p.events.active.started > w.tick ||
            p.events.active.ends <= w.tick ||
            p.events.active.id >= p.events.next))
      )
        return false;
    }
    const abyss = w.endgame?.active?.mode === 'abyss' && w.endgame.active.status === 'active';
    if (Boolean(abyss) !== (w.dun.active === 'abyss') || Boolean(abyss) !== !!w.dun.sites['abyss'])
      return false;
    if (
      w.education &&
      (!w.techs.includes('arcane_academy') || w.education.history.some((s) => s.tick > w.tick))
    )
      return false;
    if (w.chal && Object.values(w.chal.active).some((a) => a.start > w.tick || a.uid >= w.chal!.next))
      return false;
    if (!endgame && !education && !chal && (save.saveVersion === BASE_SAVE_VERSION) !== !!w.base)
      return false;
    if (
      w.base &&
      (!w.techs.includes('base_construction') ||
        w.base.facilities.some((f) => f.started > w.tick || (f.due && f.due <= w.tick)) ||
        w.base.jobs?.some(
          (job) =>
            job.actor > (w.guild?.members.length ?? 0) + 1 ||
            job.created > w.tick ||
            (job.started !== null && job.started > w.tick) ||
            (job.due !== null && job.due <= w.tick),
        ))
    )
      return false;
    if (save.saveVersion === SAVE_VERSION) return w.guild === undefined;
    if ((save.saveVersion === BASE_SAVE_VERSION || chal || education || endgame) && !w.guild) return true;
    const g = w.guild;
    if (
      !g ||
      (g.cursor ?? 0) > g.members.length ||
      g.members.length + 1 > guildCapacity(w.techs) ||
      !g.members.every((member) => member.x < w.w && member.y < w.h && member.hero.clock <= w.tick)
    )
      return false;
    const expeditions = [w.dun.active, ...g.members.map((member) => member.dun.active)].filter(
      (site) => site !== null,
    );
    if (new Set(expeditions).size !== expeditions.length || !expeditions.every((site) => site in w.dun.sites))
      return false;
    const party = g.members.filter((member) => member.team);
    if (
      party.length > 3 ||
      (party.length && !w.enc?.active) ||
      party.some(
        (member) =>
          !!member.enc || !!member.dun.active || member.team!.x >= w.enc!.w || member.team!.y >= w.enc!.h,
      )
    )
      return false;
    const service = g.services;
    if (!service) return true;
    const ids = [
      ...service.reservations,
      ...service.messages,
      ...service.tasks,
      ...service.locks.flatMap((lock) => lock.waiting),
    ].map((entry) => entry.id);
    return (
      new Set(ids).size === ids.length &&
      ids.every((id) => id < service.next) &&
      new Set(service.locks.map((lock) => lock.key)).size === service.locks.length &&
      new Set(service.memory.map((record) => record.key)).size === service.memory.length &&
      RESOURCE_IDS.every(
        (id) =>
          service.reservations
            .filter(
              (r) =>
                r.resource === id &&
                r.expires > w.tick &&
                (r.state === 'ACTIVE' || r.state === 'PARTIALLY_CONSUMED'),
            )
            .reduce((sum, r) => sum + r.remaining, 0) <= w[id],
      )
    );
  }, 'Estado da guilda incompatível com o save.');
const SaveV8Schema = z.object({ ...SaveBase, saveVersion: z.literal(8), world: WorldV8Schema });
const SaveV7Schema = z.object({ ...SaveBase, saveVersion: z.literal(7), world: WorldV7Schema });
const SaveV6Schema = z.object({ ...SaveBase, saveVersion: z.literal(6), world: WorldV6Schema });
const SaveV5Schema = z.object({ ...SaveBase, saveVersion: z.literal(5), world: WorldV5Schema });
const SaveV4Schema = z.object({ ...SaveBase, saveVersion: z.literal(4), world: WorldV4Schema });
const SaveV3Schema = z.object({ ...SaveBase, saveVersion: z.literal(3), world: WorldV3Schema });
const SaveV2Schema = z.object({ ...SaveBase, saveVersion: z.literal(2), world: WorldV2Schema });
const SaveV1Schema = z.object({ ...SaveBase, saveVersion: z.literal(1), world: WorldV1Schema });
export type Save = z.infer<typeof SaveSchema>;

/** v1 → v2: o slime único vira a célula (0,0) de uma arena 1×1. Nada é perdido; o script volta parado (sempre). */
export function migrateV1(v1: z.infer<typeof SaveV1Schema>): z.infer<typeof SaveV2Schema> {
  const { slime, loot, ...rest } = v1.world;
  return {
    ...v1,
    saveVersion: 2,
    world: { ...rest, w: 1, h: 1, x: 0, y: 0, cells: [{ ...slime, loot }], objectives: [] },
  };
}

/** v2 → v3: recursos novos zerados; todas as células continuam de slime, em pedra comum, sem criaturas. */
export function migrateV2(v2: z.infer<typeof SaveV2Schema>): z.infer<typeof SaveV3Schema> {
  return {
    ...v2,
    saveVersion: 3,
    world: {
      ...v2.world,
      bones: 0,
      crystals: 0,
      cores: 0,
      energy: 0,
      runes: 0,
      nextId: 1,
      fusions: [],
      cells: v2.world.cells.map((c) => ({
        ...c,
        loot: { ...c.loot, bones: 0, crystals: 0, cores: 0, energy: 0, runes: 0 },
        surface: 'stone' as const,
        mode: 'slime' as const,
        mon: null,
      })),
    },
  };
}

/** v3 → v4: recursos e economia zerados (a contabilidade começa no tick do save); células sem bênção. Nada é gerado de graça. */
export function migrateV3(v3: z.infer<typeof SaveV3Schema>): z.infer<typeof SaveV4Schema> {
  const zero = (): Record<ResourceId, number> =>
    Object.fromEntries(RESOURCE_IDS.map((k) => [k, 0])) as Record<ResourceId, number>;
  const ring = {
    ids: Array.from({ length: 60 }, () => -1),
    v: Object.fromEntries(RESOURCE_IDS.map((k) => [k, Array.from({ length: 180 }, () => 0)])) as Record<
      ResourceId,
      number[]
    >,
  };
  return {
    ...v3,
    saveVersion: 4 as const,
    world: {
      ...v3.world,
      water: 0,
      catalyst: 0,
      essence: 0,
      eco: {
        caps: { energy: 200, water: 100 },
        ledger: { start: v3.world.tick, produced: zero(), consumed: zero(), wasted: zero(), ring },
        energyMode: 'off',
        energyReserve: 0,
        energyFrac: 0,
        energyActive: false,
        waterProgress: 0,
        corruption: 0,
        upgrades: {},
      },
      cells: v3.world.cells.map((c) => ({
        ...c,
        loot: { ...c.loot, water: 0, catalyst: 0, essence: 0, ancient: 0 },
        bless: 0,
        mon: c.mon
          ? {
              ...c.mon,
              cat: false,
              corrupt: false,
              work: c.mon.state === 'MATERIALIZING' ? Math.max(0, c.mon.readyAt - v3.world.tick) * 1000 : 0,
            }
          : null,
      })),
    },
  };
}

/** v4 → v5: aventureiro com vida e mana cheias para o nível do save (antes não existiam). Nada mais muda. */
export function migrateV4(v4: z.infer<typeof SaveV4Schema>): z.infer<typeof SaveV5Schema> {
  return {
    ...v4,
    saveVersion: 5 as const,
    world: {
      ...v4.world,
      hero: newHero(v4.world.level, v4.world.tick),
      training: newTraining(v4.world.seed),
    },
  };
}

/** v5 → v6: uma Espada do Aprendiz equipada (o ataque total do nível 1 continua 10). Nada mais é concedido. */
export function migrateV5(v5: z.infer<typeof SaveV5Schema>): z.infer<typeof SaveV6Schema> {
  return { ...v5, saveVersion: 6 as const, world: { ...v5.world, inv: newInventory() } };
}

/** v6 → v7: sem recargas nem efeitos ativos, mochila de consumíveis vazia. Nada mais muda. */
export function migrateV6(v6: z.infer<typeof SaveV6Schema>): z.infer<typeof SaveV7Schema> {
  return { ...v6, saveVersion: 7 as const, world: { ...v6.world, skills: newSkills(), bag: {} } };
}

/** v7 → v8: sem encontro ativo e sem registro de encontros. Nada mais muda. */
export function migrateV7(v7: z.infer<typeof SaveV7Schema>): z.infer<typeof SaveV8Schema> {
  return { ...v7, saveVersion: 8 as const, world: { ...v7.world, enc: null, encMeta: newEncMeta() } };
}

/** v8 → v9: sem ouro ancestral e sem masmorras exploradas. Nada mais muda. */
export function migrateV8(v8: z.infer<typeof SaveV8Schema>): Save {
  return { ...v8, saveVersion: 9, world: { ...v8.world, ancient: 0, dun: newDunState() } };
}

export function parseSave(
  raw: unknown,
): { ok: true; save: Save; migrated?: boolean } | { ok: false; error: string } {
  if ((raw as { world?: { experimental?: unknown } } | null)?.world?.experimental === true)
    return { ok: false, error: 'Um mundo experimental não pode ser importado como campanha.' };
  const fail = (e: z.ZodError) => ({ ok: false as const, error: e.issues[0]?.message ?? 'Save inválido' });
  const version = (raw as { saveVersion?: unknown } | null)?.saveVersion;
  // encadeia as migrações até a versão atual (v4 → v5 → v6)
  const finish = (
    v:
      | z.infer<typeof SaveV5Schema>
      | z.infer<typeof SaveV6Schema>
      | z.infer<typeof SaveV7Schema>
      | z.infer<typeof SaveV8Schema>,
  ) => {
    let cur:
      | z.infer<typeof SaveV5Schema>
      | z.infer<typeof SaveV6Schema>
      | z.infer<typeof SaveV7Schema>
      | z.infer<typeof SaveV8Schema>
      | Save = v;
    if (cur.saveVersion === 5) cur = migrateV5(cur as z.infer<typeof SaveV5Schema>);
    if (cur.saveVersion === 6) cur = migrateV6(cur as z.infer<typeof SaveV6Schema>);
    if (cur.saveVersion === 7) cur = migrateV7(cur as z.infer<typeof SaveV7Schema>);
    if (cur.saveVersion === 8) cur = migrateV8(cur as z.infer<typeof SaveV8Schema>);
    const m = SaveSchema.safeParse(cur);
    return m.success ? { ok: true as const, save: m.data, migrated: true } : fail(m.error);
  };
  if (version === 1 || version === 2 || version === 3) {
    let v3: z.infer<typeof SaveV3Schema>;
    if (version === 3) {
      const r3 = SaveV3Schema.safeParse(raw);
      if (!r3.success) return fail(r3.error);
      v3 = r3.data;
    } else {
      let v2: z.infer<typeof SaveV2Schema>;
      if (version === 1) {
        const r1 = SaveV1Schema.safeParse(raw);
        if (!r1.success) return fail(r1.error);
        const m2 = SaveV2Schema.safeParse(migrateV1(r1.data));
        if (!m2.success) return fail(m2.error);
        v2 = m2.data;
      } else {
        const r2 = SaveV2Schema.safeParse(raw);
        if (!r2.success) return fail(r2.error);
        v2 = r2.data;
      }
      const m3 = SaveV3Schema.safeParse(migrateV2(v2));
      if (!m3.success) return fail(m3.error);
      v3 = m3.data;
    }
    const m4 = SaveV4Schema.safeParse(migrateV3(v3));
    if (!m4.success) return fail(m4.error);
    return finish(migrateV4(m4.data));
  }
  if (version === 4) {
    const r4 = SaveV4Schema.safeParse(raw);
    if (!r4.success) return fail(r4.error);
    return finish(migrateV4(r4.data));
  }
  if (version === 5) {
    const r5 = SaveV5Schema.safeParse(raw);
    if (!r5.success) return fail(r5.error);
    return finish(r5.data);
  }
  if (version === 6) {
    const r6 = SaveV6Schema.safeParse(raw);
    if (!r6.success) return fail(r6.error);
    return finish(r6.data);
  }
  if (version === 7) {
    const r7 = SaveV7Schema.safeParse(raw);
    if (!r7.success) return fail(r7.error);
    return finish(r7.data);
  }
  if (version === 8) {
    const r8 = SaveV8Schema.safeParse(raw);
    if (!r8.success) return fail(r8.error);
    return finish(r8.data);
  }
  const r = SaveSchema.safeParse(raw);
  return r.success ? { ok: true, save: r.data } : fail(r.error);
}
