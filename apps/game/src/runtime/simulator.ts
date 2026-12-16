import {
  ECONOMY_VERSION,
  RESOURCE_IDS,
  createWorldState,
  type ResourceId,
  type WorldState,
} from '@dungeon/engine';
import type { AvailableLanguage, Diagnostic } from '@dungeon/scripting';
import { GuildSession } from './guildSession';
import { resolveModules } from './modules';

export interface SimMilestone {
  id: string;
  label: string;
  tick: number;
}

export interface TurboReport {
  fromZero: boolean;
  language: AvailableLanguage;
  seed: number;
  ticks: number;
  realMs: number;
  runState: string;
  diagnostics: Diagnostic[];
  level: number;
  arena: number;
  techsCount: number;
  kills: number;
  efficiencyPct: number;
  wasteTicks: number;
  produced: Partial<Record<ResourceId, number>>;
  milestones: SimMilestone[];
}

export interface SpeedrunRecord {
  id: string;
  date: number;
  language: AvailableLanguage;
  seed: number;
  goal: string;
  ticks: number;
  realMs: number;
  efficiencyPct: number;
}

const TRACKED_MILESTONES: [string, string][] = [
  ['collect', 'Coleta'],
  ['while', 'Loop while'],
  ['arena2', 'Arena 2×2'],
  ['skeleton', 'Esqueleto'],
  ['arena3', 'Arena 3×3'],
  ['arena4', 'Arena 4×4'],
  ['golem', 'Golem'],
  ['arena8', 'Arena 8×8'],
];

/**
 * Simulação Turbo headless (estilo simulate() do TFWR): executa o script em velocidade máxima sem renderização,
 * sobre um clone isolado da campanha atual ou partindo do zero absoluto (Corrida do Zero).
 */
export function simulateTurbo(opts: {
  code: string;
  files?: Record<string, string>;
  language: AvailableLanguage;
  world?: WorldState;
  fromZero?: boolean;
  seed?: number;
  maxTicks?: number;
}): TurboReport {
  const fromZero = !!opts.fromZero;
  const seed = opts.seed ?? opts.world?.seed ?? 7;
  const maxTicks = Math.min(300_000, Math.max(100, opts.maxTicks ?? 50_000));
  const initialState: WorldState = fromZero
    ? createWorldState(seed, ECONOMY_VERSION)
    : structuredClone(opts.world ?? createWorldState(seed, ECONOMY_VERSION));
  const baseTick = initialState.tick;
  const baseProd: Record<string, number> = {};
  for (const k of RESOURCE_IDS) baseProd[k] = initialState.eco.ledger.produced[k] ?? 0;

  const guild = new GuildSession(initialState, 'Simulação', opts.language);
  if (opts.files) guild.setProjectFiles(opts.files);
  const resolved = resolveModules(opts.code, opts.files, opts.language);

  const milestones: SimMilestone[] = [];
  const seen = new Set(initialState.techs);
  const t0 = performance.now();

  guild.run(1, resolved);
  let elapsed = 0;
  const step = 500;
  while (elapsed < maxTicks && guild.active) {
    const chunk = Math.min(step, maxTicks - elapsed);
    guild.advance(chunk);
    elapsed += chunk;
    for (const [id, label] of TRACKED_MILESTONES) {
      if (!seen.has(id) && guild.world.state.techs.includes(id)) {
        seen.add(id);
        milestones.push({ id, label, tick: guild.world.state.tick - baseTick });
      }
    }
  }
  const realMs = Math.round((performance.now() - t0) * 10) / 10;
  const w = guild.world.state;
  const st = guild.primary.stats;
  const ticks = Math.max(0, w.tick - baseTick);
  const useful = st.ticksAttack + st.ticksMove + st.ticksCollect + st.ticksSummon;
  const wasteTicks = st.ticksMiss + st.ticksInvalid;
  const efficiencyPct = ticks > 0 ? Math.min(100, Math.round((useful / ticks) * 100)) : 0;

  const produced: Partial<Record<ResourceId, number>> = {};
  for (const k of RESOURCE_IDS) {
    const delta = (w.eco.ledger.produced[k] ?? 0) - (baseProd[k] ?? 0);
    if (delta > 0) produced[k] = delta;
  }

  return {
    fromZero,
    language: opts.language,
    seed,
    ticks,
    realMs,
    runState: guild.primary.runState,
    diagnostics: guild.primary.diagnostics,
    level: w.level,
    arena: w.w,
    techsCount: w.techs.length,
    kills: st.kills + Object.values(st.monsterKills).reduce((a, b) => a + b, 0),
    efficiencyPct,
    wasteTicks,
    produced,
    milestones,
  };
}

const SPEEDRUN_KEY = 'dungeon:speedrun:v1';

export function loadSpeedrunRecords(): SpeedrunRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SPEEDRUN_KEY) ?? '[]');
    return Array.isArray(raw) ? (raw as SpeedrunRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSpeedrunRecord(rec: SpeedrunRecord): SpeedrunRecord[] {
  const list = [...loadSpeedrunRecords(), rec].sort((a, b) => a.ticks - b.ticks).slice(0, 20);
  try {
    localStorage.setItem(SPEEDRUN_KEY, JSON.stringify(list));
  } catch {
    /* localStorage indisponível */
  }
  return list;
}
