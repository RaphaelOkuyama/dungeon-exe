import {
  FACILITY_IDS,
  GENESIS_MODES,
  NG_RULES,
  RESOURCE_IDS,
  createWorldState,
  newEndgame,
  techById,
} from '@dungeon/engine';
import { z } from 'zod';
import {
  assertLanguage,
  AVAILABLE_LANGUAGES,
  csharpSource,
  cSource,
  cppSource,
  rustSource,
  goSource,
  javaSource,
  type AvailableLanguage,
} from '@dungeon/scripting';
import { GuildSession } from '../runtime/guildSession';
import { codeHash } from '../runtime/debugger';

const number = z.number().int().nonnegative();
const id = z.string().regex(/^[a-z0-9_]{1,36}$/i);
const agent = number.min(1).max(32);
const tech = z
  .string()
  .max(60)
  .refine((key) => !!techById(key), 'Conhecimento desconhecido.');
const trigger = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('completed') }).strict(),
  z
    .object({ kind: z.literal('resource'), resource: z.enum(RESOURCE_IDS), atLeast: number.max(1_000_000) })
    .strict(),
  z.object({ kind: z.literal('knowledge'), tech }).strict(),
  z.object({ kind: z.literal('party'), count: agent }).strict(),
  z.object({ kind: z.literal('objective'), id }).strict(),
  z.object({ kind: z.literal('boss'), id }).strict(),
  z.object({ kind: z.literal('delivered'), count: number.min(1).max(120) }).strict(),
  z.object({ kind: z.literal('dungeon') }).strict(),
  z.object({ kind: z.literal('duration'), ticks: number.max(1_000_000) }).strict(),
]);
const step = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('run'),
      id,
      actor: agent,
      script: id,
      until: trigger,
      ticks: number.min(1).max(1_000_000),
      retries: number.max(4).optional(),
      background: z.boolean().optional(),
    })
    .strict(),
  z.object({ kind: z.literal('buy'), id, tech }).strict(),
  z.object({ kind: z.literal('recruit'), id, name: z.string().trim().min(1).max(60) }).strict(),
  z
    .object({
      kind: z.literal('build'),
      id,
      facility: z.enum(FACILITY_IDS),
      x: number.max(31),
      y: number.max(31),
      rotated: z.boolean().optional(),
    })
    .strict(),
  z.object({ kind: z.literal('upgrade'), id, facilityId: number.min(1).max(9999) }).strict(),
  z.object({ kind: z.literal('stop'), id, actor: agent }).strict(),
  z
    .object({
      kind: z.literal('wait'),
      id,
      until: trigger.refine((value) => value.kind !== 'completed'),
      ticks: number.min(1).max(1_000_000),
    })
    .strict(),
]);

const GenesisSchema = z
  .object({
    formatVersion: z.literal(1),
    name: z.string().trim().min(1).max(60),
    language: z.enum(AVAILABLE_LANGUAGES),
    seed: number.max(0x7fffffff),
    mode: z.enum(GENESIS_MODES),
    /** Modificadores da Resistência: as mesmas regras do New Game+ (mercado fechado, energia instável, respawn lento). */
    rules: z.array(z.enum(NG_RULES)).max(NG_RULES.length).optional(),
    scripts: z
      .array(
        z
          .object({
            id,
            language: z.enum(AVAILABLE_LANGUAGES).optional(),
            version: number.min(1),
            source: z.string().min(1).max(20_000),
            requires: z.array(tech).max(64),
          })
          .strict(),
      )
      .min(1)
      .max(48),
    stages: z.array(step).min(1).max(250),
    limits: z
      .object({ ticks: number.min(1).max(20_000_000), instructions: number.min(1).max(50_000_000) })
      .strict(),
  })
  .strict()
  .refine(
    (manifest) =>
      manifest.scripts.every(
        (script) => script.language === undefined || script.language === manifest.language,
      ),
    { path: ['scripts', 'language'], message: 'Todos os scripts devem usar a linguagem do manifesto.' },
  )
  .refine(
    (m) =>
      new Set(m.scripts.map((s) => s.id)).size === m.scripts.length &&
      new Set(m.stages.map((s) => s.id)).size === m.stages.length &&
      m.stages.every((s) => s.kind !== 'run' || m.scripts.some((script) => script.id === s.script)),
    'Cada identificação deve ser única e cada etapa deve referenciar uma fonte registrada.',
  );
type Trigger = z.infer<typeof trigger>;
export type GenesisManifest = z.infer<typeof GenesisSchema>;

export function parseGenesis(text: string): GenesisManifest {
  if (text.length > 260_000) throw new Error('O manifesto excede 260.000 caracteres.');
  const result = GenesisSchema.safeParse(JSON.parse(text));
  if (!result.success) {
    const issue = result.error.issues[0]!;
    throw new Error((issue.path.join('.') || 'Manifesto') + ' · ' + issue.message);
  }
  return result.data;
}

export const GENESIS_BOOTSTRAP: GenesisManifest = {
  formatVersion: 1,
  name: 'Da primeira moeda à patrulha',
  language: 'python',
  seed: 7,
  mode: 'apprentice',
  scripts: [
    { id: 'ataque', version: 1, requires: [], source: 'attack()' },
    {
      id: 'coleta',
      version: 1,
      requires: ['collect'],
      source: Array<string>(10).fill('attack()\ncollect()').join('\n'),
    },
    { id: 'repeticao', version: 1, requires: ['while'], source: 'while True:\n    attack()\n    collect()' },
  ],
  stages: [
    {
      kind: 'run',
      id: 'primeiro_slime',
      actor: 1,
      script: 'ataque',
      until: { kind: 'completed' },
      ticks: 1000,
    },
    { kind: 'buy', id: 'estudar_coleta', tech: 'collect' },
    {
      kind: 'run',
      id: 'lote_inicial',
      actor: 1,
      script: 'coleta',
      until: { kind: 'completed' },
      ticks: 4000,
    },
    { kind: 'buy', id: 'estudar_repeticao', tech: 'while' },
    {
      kind: 'run',
      id: 'renda_continua',
      actor: 1,
      script: 'repeticao',
      until: { kind: 'resource', resource: 'coins', atLeast: 350 },
      ticks: 80_000,
    },
    { kind: 'buy', id: 'estudar_sensor', tech: 'enemy_sense' },
    { kind: 'buy', id: 'estudar_condicao', tech: 'if' },
    { kind: 'buy', id: 'estudar_movimento', tech: 'movement' },
    { kind: 'buy', id: 'expandir_arena', tech: 'arena2' },
  ],
  limits: { ticks: 120_000, instructions: 120_000 },
};

export const GENESIS_BOOTSTRAP_JS: GenesisManifest = {
  ...GENESIS_BOOTSTRAP,
  name: 'Primeira patrulha do Assassino',
  language: 'javascript',
  scripts: [
    { id: 'ataque', version: 1, language: 'javascript', requires: [], source: 'attack();' },
    {
      id: 'coleta',
      version: 1,
      language: 'javascript',
      requires: ['collect'],
      source: 'attack();\ncollect();\n'.repeat(10),
    },
    {
      id: 'repeticao',
      version: 1,
      language: 'javascript',
      requires: ['while', 'collect'],
      source: 'while (true) { attack(); collect(); }',
    },
  ],
};

export const GENESIS_BOOTSTRAP_JAVA: GenesisManifest = {
  ...GENESIS_BOOTSTRAP,
  name: 'Primeira patrulha do Paladino',
  language: 'java',
  scripts: GENESIS_BOOTSTRAP_JS.scripts.map((script) => ({
    ...script,
    language: 'java',
    source: javaSource(script.source, '', 'import static dungeon.Game.*;'),
  })),
};
export const GENESIS_BOOTSTRAPS: Record<AvailableLanguage, GenesisManifest> = {
  python: GENESIS_BOOTSTRAP,
  javascript: GENESIS_BOOTSTRAP_JS,
  java: GENESIS_BOOTSTRAP_JAVA,
  csharp: {
    ...GENESIS_BOOTSTRAP,
    name: 'Primeira patrulha do Feiticeiro',
    language: 'csharp',
    scripts: [
      { id: 'ataque', version: 1, language: 'csharp', requires: [], source: csharpSource('attack();') },
      {
        id: 'coleta',
        version: 1,
        language: 'csharp',
        requires: ['collect'],
        source: csharpSource('attack();\ncollect();\n'.repeat(10)),
      },
      {
        id: 'repeticao',
        version: 1,
        language: 'csharp',
        requires: ['while', 'collect'],
        source: csharpSource('while (true) { attack(); collect(); }'),
      },
    ],
  },
  go: {
    ...GENESIS_BOOTSTRAP,
    name: 'Primeira patrulha do Necromante',
    language: 'go',
    scripts: [
      { id: 'ataque', version: 1, language: 'go', requires: [], source: goSource('\tattack()') },
      {
        id: 'coleta',
        version: 1,
        language: 'go',
        requires: ['collect'],
        source: goSource('\tattack()\n\tcollect()\n'.repeat(10)),
      },
      {
        id: 'repeticao',
        version: 1,
        language: 'go',
        requires: ['while', 'collect'],
        source: goSource('\tfor {\n\t\tattack()\n\t\tcollect()\n\t}'),
      },
    ],
  },
  c: {
    ...GENESIS_BOOTSTRAP,
    name: 'Primeira patrulha do Guardião',
    language: 'c',
    scripts: [
      { id: 'ataque', version: 1, language: 'c', requires: [], source: cSource('    attack();') },
      {
        id: 'coleta',
        version: 1,
        language: 'c',
        requires: ['collect'],
        source: cSource('    attack();\n    collect();\n'.repeat(10).trimEnd()),
      },
      {
        id: 'repeticao',
        version: 1,
        language: 'c',
        requires: ['while', 'collect'],
        source: cSource('    while (true) {\n        attack();\n        collect();\n    }'),
      },
    ],
  },
  cpp: {
    ...GENESIS_BOOTSTRAP,
    name: 'Primeira patrulha do Arquimago',
    language: 'cpp',
    scripts: [
      { id: 'ataque', version: 1, language: 'cpp', requires: [], source: cppSource('    attack();') },
      {
        id: 'coleta',
        version: 1,
        language: 'cpp',
        requires: ['collect'],
        source: cppSource('    attack();\n    collect();\n'.repeat(10).trimEnd()),
      },
      {
        id: 'repeticao',
        version: 1,
        language: 'cpp',
        requires: ['while', 'collect'],
        source: cppSource('    while (true) {\n        attack();\n        collect();\n    }'),
      },
    ],
  },
  rust: {
    ...GENESIS_BOOTSTRAP,
    name: 'Primeira patrulha do Cavaleiro Rúnico',
    language: 'rust',
    scripts: [
      { id: 'ataque', version: 1, language: 'rust', requires: [], source: rustSource('    attack();') },
      {
        id: 'coleta',
        version: 1,
        language: 'rust',
        requires: ['collect'],
        source: rustSource('    attack();\n    collect();\n'.repeat(10).trimEnd()),
      },
      {
        id: 'repeticao',
        version: 1,
        language: 'rust',
        requires: ['while', 'collect'],
        source: rustSource('    loop {\n        attack();\n        collect();\n    }'),
      },
    ],
  },
};

// Aprendiz: Origem+Automação · Especialista: até Combate · Mestre: até Exploração · Absoluto/Resistência: os oito.
const modeDepth = { apprentice: 2, specialist: 6, master: 7, absolute: 8, endurance: 8 } as const;
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
type Options = {
  language?: AvailableLanguage;
  cancelled?: () => boolean;
  paused?: () => boolean;
  yieldControl?: () => Promise<void>;
};

function reached(g: GuildSession, t: Trigger, from: number, actor: number) {
  const w = g.world.state;
  switch (t.kind) {
    case 'completed':
      return g.execution(actor)?.runState === 'COMPLETED';
    case 'resource':
      return g.world.stock(t.resource) >= t.atLeast;
    case 'knowledge':
      return g.world.has(t.tech);
    case 'party':
      return g.members.length >= t.count;
    case 'objective':
      return w.objectives.includes(t.id);
    case 'boss':
      return (w.encMeta.done[t.id]?.wins ?? 0) > 0;
    case 'delivered':
      return (w.base?.jobs?.filter((job) => job.state === 'COMPLETED').length ?? 0) >= t.count;
    case 'dungeon':
      return Object.values(w.dun.sites).some((site) => site.completed > 0);
    case 'duration':
      return w.tick - from >= t.ticks;
  }
}

function milestones(g: GuildSession, sustainable: boolean) {
  const w = g.world.state;
  const produced = w.eco.ledger.produced;
  const jobs = w.base?.jobs?.filter((j) => j.state === 'COMPLETED') ?? [];
  return [
    {
      name: 'Origem',
      reached: w.introDone && g.world.has('collect') && g.world.has('while') && produced.jelly > 0,
    },
    {
      name: 'Automação',
      reached: w.w >= 2 && g.world.has('enemy_sense') && g.world.has('if') && produced.jelly >= 20,
    },
    {
      name: 'Economia avançada',
      reached: [
        produced.bones,
        produced.crystals,
        produced.cores,
        produced.energy,
        produced.catalyst,
        produced.essence,
      ].every((n) => n > 0),
    },
    {
      name: 'Guilda',
      reached:
        g.members.length >= 8 &&
        g.members.filter((m) => m.session.executionMetrics.instructions > 0).length >= 2,
    },
    {
      name: 'Infraestrutura',
      reached: !!w.base && w.base.facilities.length >= 3 && jobs.length >= 2 && !!w.inv.items.length,
    },
    {
      name: 'Combate',
      reached:
        Object.values(w.encMeta.done).some((e) => e.claimed) && (w.encMeta.done['slime_king']?.wins ?? 0) > 0,
    },
    {
      name: 'Exploração',
      reached: !!w.dun.sites['maze']?.completed && produced.ancient > 0 && w.dun.active === null,
    },
    { name: 'Autonomia', reached: g.members.length === 32 && sustainable },
  ];
}

export async function evaluateGenesis(text: string, options: Options = {}) {
  const manifest = parseGenesis(text);
  assertLanguage(options.language ?? manifest.language, manifest.language);
  const initial = createWorldState(manifest.seed);
  initial.experimental = true;
  if (manifest.rules?.length)
    initial.endgame = {
      ...newEndgame(),
      origin: { name: manifest.name, seed: manifest.seed, rules: [...new Set(manifest.rules)] },
    };
  const guild = new GuildSession(initial, manifest.name, manifest.language);
  guild.primary.measureAll = true;
  guild.stopAfter = manifest.limits.instructions;
  const w = guild.world.state;
  for (const script of manifest.scripts) guild.registry.set(script.id, script.source);
  const compiled = new Map(
    manifest.scripts.map((script) => [
      script.id,
      {
        ...script,
        hash: codeHash(script.source),
      },
    ]),
  );
  const yieldControl = options.yieldControl ?? pause;
  const cancelled = options.cancelled ?? (() => false);
  const steps: { id: string; tick: number; status: 'ok' | 'failed'; reason?: string }[] = [];
  let restarts = 0;
  let lateDeliveries = 0;
  const lateByRecipe: Record<string, number> = {};
  let latePotions = 0;
  let lateTrainingHits = 0;
  let lateTrainingTaken = 0;
  let lateTrainingKills = 0;
  let lateCollects = 0;
  let lateHarvests = 0;
  let latePurchases = 0;
  let minimumEnergy = Infinity;
  // 100 ticks = 1 s: 180.000 ticks são 30 minutos simulados (Resistência: 60 minutos).
  const sustainabilityWindow = manifest.mode === 'endurance' ? 360_000 : 180_000;
  let late: { activity: number[]; produced: number; consumed: number; jobs: number } | null = null;
  let windowStart: number | undefined;
  let windowCoins = 0;
  const instructions = () => guild.members.reduce((n, m) => n + m.session.executionMetrics.instructions, 0);
  const budget = () => w.tick < manifest.limits.ticks && instructions() < manifest.limits.instructions;
  const ready = async () => {
    while (options.paused?.() && !cancelled()) await pause();
    return !cancelled() && budget();
  };
  const reachedAt: Record<string, number> = {};
  let nextMilestoneCheck = 0;
  const observe = () => {
    if (w.tick >= nextMilestoneCheck) {
      nextMilestoneCheck = w.tick + 2000;
      for (const m of milestones(guild, false)) if (m.reached) reachedAt[m.name] ??= w.tick;
    }
    const events = guild.world.drainEvents();
    if (
      windowStart === undefined &&
      guild.members.length === 32 &&
      w.base &&
      w.dun.sites['maze']?.completed &&
      w.eco.ledger.produced.cores > 0
    ) {
      windowStart = w.tick;
      windowCoins = w.coins;
    }
    if (windowStart === undefined || w.tick < windowStart + (sustainabilityWindow * 2) / 3) return;
    late ??= {
      activity: guild.members.map((m) => guild.dispatchedBy[m.id] ?? 0),
      produced: w.eco.ledger.produced.energy,
      consumed: w.eco.ledger.consumed.energy,
      jobs: w.base?.jobs?.filter((j) => j.state === 'COMPLETED').length ?? 0,
    };
    minimumEnergy = Math.min(minimumEnergy, w.energy);
    lateDeliveries += events.filter((e) => e.type === 'BASE_CHANGED' && e.kind === 'collected').length;
    for (const e of events) {
      if (e.type === 'BASE_CHANGED' && e.kind === 'collected') {
        const recipe = w.base?.jobs?.find((j) => j.id === e.id)?.recipe ?? '?';
        lateByRecipe[recipe] = (lateByRecipe[recipe] ?? 0) + 1;
      } else if (e.type === 'ITEM_USED') latePotions++;
      else if (e.type === 'ENEMY_HIT' && e.contextId?.startsWith('training:')) lateTrainingHits++;
      else if (e.type === 'HERO_HIT' && e.contextId?.startsWith('training:')) lateTrainingTaken += e.damage;
      else if (e.type === 'TRAINING_KILL') lateTrainingKills++;
      else if (e.type === 'RESOURCE_COLLECTED') lateCollects++;
    }
    lateHarvests += events.filter((e) => e.type === 'RESOURCE_COLLECTED' && (e.extra?.cores ?? 0) > 0).length;
    latePurchases +=
      w.base?.market?.history.filter(
        (i) =>
          i.side === 'buy' &&
          i.tick >= windowStart! + (sustainabilityWindow * 2) / 3 &&
          i.tick > Math.max(w.tick - 400, windowStart!),
      ).length ?? 0;
  };
  const advance = async (deadline: number) => {
    if (!(await ready())) return false;
    const amount = Math.min(400, deadline - w.tick, manifest.limits.ticks - w.tick);
    if (amount <= 0) return false;
    const before = w.tick;
    const pulses = guild.pulses;
    guild.advance(amount);
    if (w.tick === before && guild.pulses === pulses && budget()) {
      if (!guild.world.skipIdle(amount)) guild.world.tick();
    }
    observe();
    await yieldControl();
    return w.tick !== before || guild.pulses !== pulses;
  };
  for (const stage of manifest.stages) {
    if (!(await ready())) break;
    let ok = false;
    let reason: string | undefined;
    switch (stage.kind) {
      case 'buy':
        ok = guild.learn(stage.tech, 'manifest');
        break;
      case 'recruit':
        ok = guild.adminRecruit(stage.name, 'manifest');
        break;
      case 'build':
        ok = !!guild.world.base.build(stage.facility, stage.x, stage.y, stage.rotated);
        if (ok) guild.activateBase();
        break;
      case 'upgrade':
        ok = guild.world.base.upgrade(stage.facilityId);
        if (ok) guild.activateBase();
        break;
      case 'stop':
        ok = guild.stopAdventurer(stage.actor, 'manifest');
        break;
      case 'wait': {
        const start = w.tick;
        while (!reached(guild, stage.until, start, 1) && (await advance(start + stage.ticks))) {
          /* roda até o gatilho */
        }
        ok = reached(guild, stage.until, start, 1);
        break;
      }
      case 'run': {
        const script = compiled.get(stage.script)!;
        const session = guild.execution(stage.actor);
        if (!session || !script.requires.every((id) => guild.world.has(id))) {
          reason = 'Aventureiro ou conhecimentos ainda indisponíveis.';
          break;
        }
        const started = w.tick;
        const deadline = started + stage.ticks;
        for (let retry = 0; retry <= (stage.retries ?? 0) && w.tick < deadline && (await ready()); retry++) {
          guild.stop(stage.actor);
          guild.run(stage.actor, script.source);
          if (retry) restarts++;
          if (stage.background && session.runState === 'RUNNING') {
            ok = true;
            break;
          }
          while (
            !reached(guild, stage.until, started, stage.actor) &&
            String(session.runState) !== 'ERROR' &&
            // script terminado só continua esperando gatilhos que outros agentes ainda podem cumprir
            !(
              session.runState === 'COMPLETED' &&
              !(['duration', 'resource', 'delivered', 'party'].includes(stage.until.kind) && guild.active)
            ) &&
            (await advance(deadline))
          ) {
            /* executa o script sob o orçamento */
          }
          ok = reached(guild, stage.until, started, stage.actor) && String(session.runState) !== 'ERROR';
          if (ok) break;
          reason = session.diagnostics[0]?.message ?? 'Gatilho não atingido nessa janela.';
          for (let i = 0; i < 3 && (await advance(Math.min(deadline, w.tick + 100))); i++) {
            /* espera antes do reinício */
          }
        }
        if (!stage.background) guild.stop(stage.actor);
        break;
      }
    }
    observe();
    steps.push({
      id: stage.id,
      tick: w.tick,
      status: ok ? 'ok' : 'failed',
      ...(!ok && { reason: reason ?? 'A ação foi recusada pelo motor da campanha.' }),
    });
    if (!ok) break;
  }
  const complete = steps.length === manifest.stages.length && steps.every((s) => s.status === 'ok');
  // `late` é preenchido dentro de observe(); o TypeScript não acompanha a atribuição no fechamento.
  const snap = late as { activity: number[]; produced: number; consumed: number } | null;
  const activeLate = snap
    ? guild.members.filter((m, i) => (guild.dispatchedBy[m.id] ?? 0) > snap.activity[i]!).length
    : 0;
  const lateEnergy = snap
    ? {
        produced: w.eco.ledger.produced.energy - snap.produced,
        consumed: w.eco.ledger.consumed.energy - snap.consumed,
      }
    : { produced: 0, consumed: 0 };
  const stops = guild.adminLog.filter((e) => e.origin === 'manifest' && e.action === 'stop' && e.ok);
  const recovered = stops.filter((stop) =>
    guild.adminLog.some(
      (e) =>
        e.origin === 'script' &&
        e.action === 'run' &&
        e.ok &&
        e.tick > stop.tick &&
        e.target.startsWith(stop.target + ':'),
    ),
  ).length;
  const sustainable =
    windowStart !== undefined &&
    activeLate === 32 &&
    lateEnergy.produced > 0 &&
    lateEnergy.consumed > 0 &&
    recovered >= 1 &&
    w.tick - windowStart >= sustainabilityWindow &&
    lateDeliveries > 0 &&
    lateHarvests > 0 &&
    minimumEnergy >= 8 &&
    latePurchases === 0 &&
    w.coins >= windowCoins;
  const evidence = milestones(guild, sustainable);
  const approved =
    !cancelled() && complete && evidence.slice(0, modeDepth[manifest.mode]).every((s) => s.reached);
  return {
    name: manifest.name,
    seed: manifest.seed,
    mode: manifest.mode,
    version: 1 as const,
    language: manifest.language,
    manifestHash: codeHash(text),
    hashes: [...compiled.values()].map(({ id, version, hash }) => ({ id, version, hash })),
    complete,
    approved,
    cancelled: cancelled(),
    ticks: w.tick,
    instructions: instructions(),
    restarts,
    agents: guild.members.length,
    coins: w.coins,
    energy: w.energy,
    steps,
    evidence: evidence.map((m) => ({ ...m, tick: m.reached ? (reachedAt[m.name] ?? w.tick) : null })),
    admin: { ...guild.adminCounts },
    techs: [...w.techs],
    stock: Object.fromEntries(RESOURCE_IDS.map((id) => [id, guild.world.stock(id)])),
    level: w.level,
    manualInterventions: guild.adminCounts.interface,
    facilities: w.base?.facilities.map((f) => f.type + ':' + f.level) ?? [],
    jobs: w.base?.jobs?.filter((j) => j.state === 'COMPLETED').length ?? 0,
    jobsBy: (w.base?.jobs ?? []).reduce<Record<string, number>>((acc, j) => {
      const key = j.recipe + ':' + j.state;
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {}),
    members: guild.members.map((m) => ({
      id: m.id,
      state: m.session.runState,
      error: m.session.diagnostics[0]?.message,
    })),
    sustainability: {
      window: sustainabilityWindow,
      start: windowStart ?? null,
      activeLate,
      lateDeliveries,
      lateByRecipe,
      latePotions,
      lateTrainingHits,
      lateTrainingTaken,
      lateTrainingKills,
      lateCollects,
      lateHarvests,
      lateEnergy,
      minimumEnergy: Number.isFinite(minimumEnergy) ? minimumEnergy : null,
      latePurchases,
      coinsAtStart: windowCoins,
      failures: stops.length,
      recovered,
      sustainable,
    },
  };
}

export type GenesisReport = Awaited<ReturnType<typeof evaluateGenesis>>;
