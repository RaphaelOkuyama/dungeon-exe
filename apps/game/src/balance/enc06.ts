import { TECHS, createWorldState, type EncState } from '@dungeon/engine';
import type { AvailableLanguage } from '@dungeon/scripting';
import { Session } from '../runtime/session';

export interface EncResult {
  enc: string;
  result: 'VICTORY' | 'DEFEAT' | 'LEFT' | 'TIMEOUT' | 'ERROR';
  ticks: number;
  instructions: number;
  taken: number;
  dealt: number;
  physicalDamage: number;
  elementalDamage: number;
  hpLeft: number;
  maxHp: number;
  error?: string;
}
const ALL = TECHS.map((t) => t.id);
/** Kit de um jogador que fabricou e aprimorou peças raras (cenário semeado; custos de materiais em `recipes.ts`). */
export const KIT = [
  'crystal_blade:3',
  'runic_shield:2',
  'watcher_helm:2',
  'crystal_armor:3',
  'arcane_boots:2',
  'regen_ring:2',
];
export const BOSS_CHAIN = ['slime_king', 'skeleton_emperor', 'ancient_hydra'];

type EncounterOptions = {
  level: number;
  seed: number;
  bag?: Record<string, number>;
  maxTicks?: number;
  gear?: string[];
  language?: AvailableLanguage;
  trace?: (name: string, reply: unknown) => void;
};

/** Sessão pronta para o encontro: herói de nível `level`, kit equipado, mochila e chefes anteriores liberados. */
export function encounterSession(enc: string, opts: EncounterOptions) {
  const st = createWorldState(opts.seed);
  st.techs = ALL;
  st.introDone = true;
  st.level = opts.level;
  for (const id of BOSS_CHAIN)
    st.encMeta.done[id] = {
      state: 'NOT_STARTED',
      wins: 1,
      defeats: 0,
      claimed: true,
      best: null,
      last: null,
    };
  st.bag = { ...(opts.bag ?? {}) };
  const s = new Session(st, 1, opts.language ?? 'python');
  const w = s.world;
  for (const spec of opts.gear ?? []) {
    const [def, lv] = spec.split(':');
    const uid = w.grantItem(def!);
    const inst = w.item(uid);
    if (inst) inst.level = Number(lv ?? 0);
    w.equip(uid);
  }
  w.state.hero.hp = w.stat('maxHealth');
  w.state.hero.mana = w.stat('maxMana');
  // as vitórias pré-semeadas não contam: o resultado vem de `last`
  delete w.state.encMeta.done[enc];
  return s;
}

/** Roda um programa Python contra um encontro com um herói de nível `level` e a mochila dada. Cenário semeado (não é progressão). */
export function runEncounter(
  enc: string,
  code: string,
  opts: {
    level: number;
    seed: number;
    bag?: Record<string, number>;
    maxTicks?: number;
    gear?: string[];
    language?: AvailableLanguage;
    trace?: (name: string, reply: unknown) => void;
  },
): EncResult {
  const s = encounterSession(enc, opts);
  const w = s.world;
  const ws = w.state;
  const t0 = ws.tick;
  if (opts.trace) s.onLabCall = (name, _args, reply) => opts.trace!(name, reply);
  s.runCode(code);
  s.advance(opts.maxTicks ?? 30_000);
  const m = ws.encMeta.done[enc]?.last;
  const e = ws.enc as EncState | null;
  const bad = s.runState === 'ERROR' ? JSON.stringify(s.diagnostics[0]) : undefined;
  let physicalDamage = 0;
  let elementalDamage = 0;
  for (const event of s.snapshot().events) {
    if (event.type !== 'FOE_HIT') continue;
    if (event.damageType === 'physical') physicalDamage += event.damage;
    else elementalDamage += event.damage;
  }
  return {
    enc,
    result: bad ? 'ERROR' : m ? m.result : e?.active ? 'TIMEOUT' : 'LEFT',
    ticks: ws.tick - t0,
    instructions: s.stepCount,
    taken: m?.taken ?? e?.run.taken ?? 0,
    dealt: m?.dealt ?? e?.run.dealt ?? 0,
    physicalDamage,
    elementalDamage,
    hpLeft: w.health(),
    maxHp: w.stat('maxHealth'),
    ...(bad ? { error: bad } : {}),
  };
}
