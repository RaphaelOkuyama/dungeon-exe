import { CONFIG } from './config';
import { DAMAGE_TYPES, mitigate, rollCrit, withCrit, type DamageType } from './combat';
import { RESOURCE_IDS, type Cost } from './creatures';
import { ENC_LIMITS, encounterDef, type EncounterDef } from './encounters';
import type { Direction } from './events';
import { CHAMELEON_FORMS, monsterDef, type MonsterDef } from './monsters';
import { nextRandom } from './rng';
import { effectDef, type EffectInst } from './skills';
import type { World } from './world';

/**
 * Motor de combate espacial e de inteligência dos monstros (implementação 06).
 *
 * Tudo é determinístico e em ticks simulados. Os dados do encontro vivem em `WorldState.enc` (serializável); este módulo
 * só tem comportamento. Ordem de processamento num mesmo tick (estável, documentada em docs/ARCHITECTURE.md):
 *   1. efeitos periódicos/expiração dos monstros (por id)
 *   2. temporizadores (renascimento de cabeças)
 *   3. fim da transição de fase
 *   4. impactos de ataques anunciados (por tick de impacto, depois id)
 *   5. decisões dos monstros (por id) — nascidos neste tick só decidem no próximo
 *   6. condição de vitória
 * Ações do aventureiro acontecem no instante em que o script as executa (entre ticks), antes de tudo isso.
 */
export type FoeState =
  | 'IDLE'
  | 'PATROLLING'
  | 'ALERT'
  | 'CHASING'
  | 'ATTACKING'
  | 'TELEGRAPHING'
  | 'RECOVERING'
  | 'DEFENDING'
  | 'RETREATING'
  | 'CASTING'
  | 'SUMMONING'
  | 'STUNNED'
  | 'DEFEATED';
/** Nomes na API (Behavior.Chasing...). */
export const BEHAVIOR_NAMES: Record<FoeState, string> = {
  IDLE: 'Idle',
  PATROLLING: 'Patrolling',
  ALERT: 'Alert',
  CHASING: 'Chasing',
  ATTACKING: 'Attacking',
  TELEGRAPHING: 'Telegraphing',
  RECOVERING: 'Recovering',
  DEFENDING: 'Defending',
  RETREATING: 'Retreating',
  CASTING: 'Casting',
  SUMMONING: 'Summoning',
  STUNNED: 'Stunned',
  DEFEATED: 'Defeated',
};
export type EncStatus =
  'NOT_STARTED' | 'ACTIVE' | 'PHASE_TRANSITION' | 'VICTORY' | 'DEFEAT' | 'REWARD_CLAIMED';
export const ENC_STATUS_NAMES: Record<EncStatus, string> = {
  NOT_STARTED: 'NotStarted',
  ACTIVE: 'Active',
  PHASE_TRANSITION: 'PhaseTransition',
  VICTORY: 'Victory',
  DEFEAT: 'Defeat',
  REWARD_CLAIMED: 'RewardClaimed',
};

export interface Foe {
  id: number;
  type: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  state: FoeState;
  since: number;
  /** próximo evento deste monstro (decisão ou temporizador próprio) */
  next: number;
  /** efeitos que o aventureiro aplicou nele (queimadura, lentidão, vulnerabilidade) */
  fx: EffectInst[];
  /** memória limitada: só inteiros nomeados (ver cada comportamento) */
  mem: Record<string, number>;
}
export interface Telegraph {
  id: number;
  foe: number;
  name: string;
  cells: [number, number][];
  start: number;
  impact: number;
  damage: number;
  dtype: DamageType;
  /** o aventureiro estava dentro da área quando foi anunciado */
  threat: boolean;
  poison: number;
  steal: number;
  drain: number;
}
export interface EncTimer {
  at: number;
  seq: number;
  type: string;
  x: number;
  y: number;
}
export interface EncRun {
  dealt: number;
  taken: number;
  casts: number;
  potions: number;
  moves: number;
  dodges: number;
  avoided: number;
  invalid: number;
  hits: number;
  kills: number;
  skills: Record<string, number>;
}
export interface EncState {
  active: boolean;
  id: string;
  since: number;
  w: number;
  h: number;
  hx: number;
  hy: number;
  foes: Foe[];
  nextFoe: number;
  tele: Telegraph[];
  nextTele: number;
  timers: EncTimer[];
  nextTimer: number;
  phase: number;
  status: EncStatus;
  /** fim da transição de fase */
  until: number;
  rng: number;
  /** últimas ações do aventureiro (o Espelho Sombrio observa só isto) */
  hist: string[];
  invulnUntil: number;
  lastTarget: number;
  /** mortes de cabeças neste encontro (decide as fases da Hidra Ancestral) */
  kills: number;
  /** moedas roubadas por goblins que escaparam (50% voltam ao fim) */
  lost: number;
  run: EncRun;
}
export interface EncSummary {
  result: 'VICTORY' | 'DEFEAT' | 'LEFT';
  ticks: number;
  dealt: number;
  taken: number;
  casts: number;
  potions: number;
  dodges: number;
  avoided: number;
  kills: number;
  rewards: Cost;
  xp: number;
  recipes: string[];
  record: boolean;
}
export interface EncMetaEntry {
  state: EncStatus;
  wins: number;
  defeats: number;
  claimed: boolean;
  best: { ticks: number; taken: number } | null;
  last: EncSummary | null;
}
export interface EncMeta {
  done: Record<string, EncMetaEntry>;
  /** receitas liberadas por chefes */
  recipes: string[];
}
export const newEncMeta = (): EncMeta => ({ done: {}, recipes: [] });
const emptyRun = (): EncRun => ({
  dealt: 0,
  taken: 0,
  casts: 0,
  potions: 0,
  moves: 0,
  dodges: 0,
  avoided: 0,
  invalid: 0,
  hits: 0,
  kills: 0,
  skills: {},
});

const DIRS: Record<Direction, [number, number]> = {
  North: [0, 1],
  East: [1, 0],
  South: [0, -1],
  West: [-1, 0],
};
const MAX_RES = 900;
const manhattan = (ax: number, ay: number, bx: number, by: number) => Math.abs(ax - bx) + Math.abs(ay - by);

/** Alcance de uma habilidade de dano: corpo a corpo (1) para físicas, 4 para mágicas. Investida usa o seu. */
export const skillRange = (scale: 'attack' | 'magic') => (scale === 'attack' ? 1 : 4);

export class EncounterSystem {
  constructor(private readonly w: World) {}

  private get s() {
    return this.w.state;
  }
  get enc(): EncState | null {
    const e = this.s.enc;
    return e?.active ? e : null;
  }
  get tick() {
    return this.s.tick;
  }

  // ---------- consultas ----------
  def(): EncounterDef | undefined {
    const e = this.enc;
    return e ? encounterDef(e.id) : undefined;
  }
  foe(id: number): Foe | undefined {
    return this.enc?.foes.find((f) => f.id === id);
  }
  ids(): number[] {
    return this.enc ? this.enc.foes.map((f) => f.id).sort((a, b) => a - b) : [];
  }
  dist(f: Foe): number {
    const e = this.enc!;
    return manhattan(f.x, f.y, e.hx, e.hy);
  }
  enterBlock(id: string, endgame = false): string | null {
    if (this.w.chal.inside()) return 'Saia do desafio antes de entrar no encontro.';
    const d = encounterDef(id);
    if (!d) return 'Esse encontro não existe.';
    if (d.endgameOnly && !endgame) return 'Esse encontro é reservado à Arena Arcana.';
    if (!this.w.has(d.tech)) return 'O conhecimento necessário ainda não foi adquirido.';
    for (const r of d.requiresWin ?? [])
      if (!((this.s.encMeta.done[r]?.wins ?? 0) > 0)) return `Derrote antes: ${encounterDef(r)?.name ?? r}.`;
    if (this.s.enc?.active) return 'Já existe um encontro ativo.';
    if (this.s.dun.active) return 'Saia da masmorra primeiro.';
    if (this.s.training.active) return 'Saia do campo de treinamento primeiro.';
    if (this.s.hero.hp <= 0 || this.s.hero.downUntil !== 0) return 'O aventureiro está caído.';
    return null;
  }

  // ---------- ciclo de vida ----------
  enter(id: string): { ok: boolean; ticks: number } {
    if (this.enterBlock(id) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    return this.open(id);
  }

  enterEndgame(id: string): { ok: boolean; ticks: number } {
    if (!this.w.endgame.combatFor(id) || this.enterBlock(id, true) !== null)
      return { ok: false, ticks: CONFIG.costs.invalid };
    return this.open(id);
  }

  private open(id: string): { ok: boolean; ticks: number } {
    const d = encounterDef(id)!;
    const s = this.s;
    const [r, rng] = nextRandom(s.rng);
    s.rng = rng;
    void r;
    const e: EncState = {
      active: true,
      id,
      since: s.tick,
      w: d.w,
      h: d.h,
      hx: d.hero[0],
      hy: d.hero[1],
      foes: [],
      nextFoe: 1,
      tele: [],
      nextTele: 1,
      timers: [],
      nextTimer: 1,
      phase: 1,
      status: 'ACTIVE',
      until: 0,
      rng: nextRandom((s.rng ^ 0x85ebca6b) >>> 0)[1],
      hist: [],
      invulnUntil: 0,
      lastTarget: 0,
      kills: 0,
      lost: 0,
      run: emptyRun(),
    };
    s.enc = e;
    if (!this.w.endgame.combatFor(id)) this.meta(id).state = 'ACTIVE';
    for (const sp of d.spawn) this.spawn(sp.type, sp.x, sp.y, 60);
    this.w.stats.encStarts++;
    this.w.rpgTouch();
    this.w.emit({ type: 'ENC_STARTED', tick: s.tick, id });
    this.w.refreshRpg();
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  leave(): { ok: boolean; ticks: number } {
    if (!this.enc) return { ok: false, ticks: CONFIG.costs.invalid };
    if (this.w.isEncounterGuest) {
      this.s.enc = null;
      this.w.refreshRpg();
      return { ok: true, ticks: CONFIG.costs.enterTraining };
    }
    this.finish('LEFT');
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  private meta(id: string): EncMetaEntry {
    const m = this.s.encMeta.done;
    return (m[id] ??= { state: 'NOT_STARTED', wins: 0, defeats: 0, claimed: false, best: null, last: null });
  }

  /** Encerra o encontro (vitória, derrota ou saída). Recompensas únicas só uma vez por campanha. */
  finish(result: 'VICTORY' | 'DEFEAT' | 'LEFT') {
    const e = this.enc;
    if (!e) return;
    const s = this.s;
    const d = encounterDef(e.id)!;
    if (this.w.endgame.combatFor(e.id)) {
      e.active = false;
      this.w.clearEncounterParty();
      s.enc = null;
      this.w.endgame.fightEnded(result, e.run);
      this.w.rpgTouch();
      this.w.refreshRpg();
      this.w.emit({ type: 'ENC_ENDED', tick: s.tick, id: e.id, result, ticks: s.tick - e.since });
      return;
    }
    const meta = this.meta(e.id);
    const ticks = s.tick - e.since;
    // butim de goblins que escaparam ou que ainda vivem: metade volta
    let back = Math.floor(e.lost / 2);
    for (const f of e.foes) back += Math.floor((f.mem.stolen ?? 0) / 2);
    if (back > 0) this.w.deposit('coins', back);
    const rewards: Cost = {};
    let xp = 0;
    const recipes: string[] = [];
    let record = false;
    if (result === 'VICTORY') {
      if (this.w.encounterParty().length > 1) this.w.guildObjective('guild_victory');
      meta.wins++;
      meta.state = 'VICTORY';
      if (!meta.claimed) {
        meta.claimed = true;
        for (const k of RESOURCE_IDS) {
          const v = d.first.resources?.[k] ?? 0;
          if (v > 0) {
            this.w.deposit(k, v);
            rewards[k] = v;
          }
        }
        xp = d.first.xp ?? 0;
        for (const r of d.first.recipes ?? []) {
          if (!s.encMeta.recipes.includes(r)) {
            s.encMeta.recipes = [...s.encMeta.recipes, r];
            recipes.push(r);
          }
        }
        meta.state = 'REWARD_CLAIMED';
      }
      if (!meta.best || ticks < meta.best.ticks) {
        record = meta.best !== null;
        meta.best = { ticks, taken: e.run.taken };
      }
      if (d.boss) this.w.stats.bossWins = [...new Set([...this.w.stats.bossWins, e.id])];
      this.w.stats.encWins = [...new Set([...this.w.stats.encWins, e.id])];
      if (e.run.potions === 0 && d.boss)
        this.w.stats.bossNoPotion = [...new Set([...this.w.stats.bossNoPotion, e.id])];
      if (record) this.w.stats.records++;
    } else if (result === 'DEFEAT') {
      meta.defeats++;
      meta.state = 'DEFEAT';
    } else if (meta.state === 'ACTIVE') {
      meta.state = meta.claimed ? 'REWARD_CLAIMED' : 'NOT_STARTED';
    }
    meta.last = {
      result,
      ticks,
      dealt: e.run.dealt,
      taken: e.run.taken,
      casts: e.run.casts,
      potions: e.run.potions,
      dodges: e.run.dodges,
      avoided: e.run.avoided,
      kills: e.run.kills,
      rewards,
      xp,
      recipes,
      record,
    };
    e.active = false;
    this.w.clearEncounterParty();
    s.enc = null;
    if (xp > 0) this.w.gainXp(xp);
    this.w.rpgTouch();
    this.w.refreshRpg();
    this.w.emit({
      type: 'ENC_ENDED',
      tick: s.tick,
      id: e.id,
      result,
      ticks,
      ...(s.guild?.members.length
        ? { contextId: `encounter:${this.w.isEncounterGuest ? 1 : this.w.adventurerId}:${e.id}` }
        : {}),
    });
  }

  // ---------- entidades ----------
  private spawn(type: string, x: number, y: number, delay: number): Foe | null {
    const e = this.enc!;
    const d = monsterDef(type);
    if (!d || e.foes.length >= ENC_LIMITS.maxFoes) return null;
    const f: Foe = {
      id: e.nextFoe++,
      type,
      x,
      y,
      hp: d.hp,
      maxHp: d.hp,
      state: 'IDLE',
      since: this.tick,
      next: this.tick + delay,
      fx: [],
      mem: { act: this.tick + delay },
    };
    if (d.ai === 'chameleon') {
      const [r, rng] = nextRandom(e.rng);
      e.rng = rng;
      f.mem.form = Math.floor(r * CHAMELEON_FORMS.length);
      f.mem.formNext = this.tick + (d.params.period ?? 400);
    }
    if (d.ai === 'vampire') f.mem.regenNext = this.tick + (d.params.regenEvery ?? 50);
    e.foes.push(f);
    this.w.emit({ type: 'FOE_SPAWN', tick: this.tick, foe: f.id, kind: type, x, y, hp: f.hp });
    return f;
  }
  private free(x: number, y: number): boolean {
    const e = this.enc!;
    if (x < 0 || y < 0 || x >= e.w || y >= e.h) return false;
    if ((e.hx === x && e.hy === y) || this.w.teamCell(x, y)) return false;
    return !e.foes.some((f) => f.x === x && f.y === y);
  }
  /** Células livres perto de (x,y), em ordem fixa (anel por distância, depois N, L, S, O). */
  private nearFree(x: number, y: number, n: number): [number, number][] {
    const out: [number, number][] = [];
    for (let r = 1; r <= 3 && out.length < n; r++)
      for (const [dx, dy] of [
        [0, r],
        [r, 0],
        [0, -r],
        [-r, 0],
        [r, r],
        [r, -r],
        [-r, -r],
        [-r, r],
      ] as const) {
        if (out.length >= n) break;
        if (this.free(x + dx, y + dy) && !out.some((c) => c[0] === x + dx && c[1] === y + dy))
          out.push([x + dx, y + dy]);
      }
    return out;
  }
  private setState(f: Foe, st: FoeState) {
    if (f.state === st) return;
    f.state = st;
    f.since = this.tick;
    this.w.emit({ type: 'FOE_STATE', tick: this.tick, foe: f.id, state: BEHAVIOR_NAMES[st] });
  }
  private slowed(f: Foe) {
    return f.fx.some((x) => x.id === 'slow' && x.until > this.tick);
  }
  private slow(f: Foe, n: number) {
    return this.slowed(f) ? Math.floor((n * 3) / 2) : n;
  }
  private effect(f: Foe, id: string) {
    return f.fx.find((x) => x.id === id && x.until > this.tick);
  }

  // ---------- resistências e dano ao monstro ----------
  /** Resistência efetiva (milésimos; negativa = vulnerável). É a mesma usada pelo sensor, pelo dano e pela interface. */
  resistance(f: Foe, type: DamageType): number {
    const d = monsterDef(f.type)!;
    let r = d.res[type] ?? 0;
    if (d.ai === 'chameleon') r = CHAMELEON_FORMS[f.mem.form ?? 0]!.res[type] ?? 0;
    if (d.ai === 'skeleton_emperor') {
      if (type === 'physical' && this.exposed(f)) r = d.params.exposePhysical ?? 0;
      else if ((f.mem.shieldUntil ?? 0) > this.tick) r += 600;
    }
    if (
      d.ai === 'mirror' &&
      (f.mem.adaptUntil ?? 0) > this.tick &&
      DAMAGE_TYPES[f.mem.adaptType ?? 0] === type
    )
      r += d.params.boost ?? 500;
    if (this.effect(f, 'vulnerable')) r -= this.effect(f, 'vulnerable')!.power;
    return Math.max(-1000, Math.min(MAX_RES, r));
  }
  private exposed(f: Foe) {
    return (f.mem.exposedUntil ?? 0) > this.tick;
  }
  private aliveOf(type: string) {
    return this.enc!.foes.filter((f) => f.type === type).length;
  }
  /** Aplica dano do aventureiro. Devolve o dano realmente causado. */
  hitFoe(f: Foe, raw: number, dtype: DamageType, crit: boolean, byHero = true): number {
    const e = this.enc!;
    const d = monsterDef(f.type)!;
    if (e.status === 'PHASE_TRANSITION' && d.boss) {
      this.w.emit({
        type: 'FOE_HIT',
        tick: this.tick,
        foe: f.id,
        damage: 0,
        damageType: dtype,
        crit: false,
        hp: f.hp,
        maxHp: f.maxHp,
      });
      return 0;
    }
    let dmg = mitigate(raw, d.armor, this.resistance(f, dtype));
    if (dmg > 0) {
      if (this.exposed(f)) dmg = Math.floor((dmg * (1000 + (d.params.exposeBonus ?? 500))) / 1000);
      if (d.ai === 'skeleton_emperor' && this.aliveOf('skeleton_guard') > 0)
        dmg = Math.max(1, Math.floor((dmg * (1000 - (d.params.guardReduce ?? 0))) / 1000));
      if (byHero && this.w.gear.switchBonus > 0 && e.lastTarget !== 0 && e.lastTarget !== f.id)
        dmg = Math.floor((dmg * (1000 + this.w.gear.switchBonus)) / 1000);
    }
    let dealt = Math.min(dmg, f.hp);
    let hit: 0 | 1 | 2 = 0;
    // fases por vida (chefes de vida única): o dano nunca atravessa um limiar de uma vez
    if (d.boss && (d.ai === 'slime_king' || d.ai === 'skeleton_emperor') && e.phase <= 2) {
      const thr = Math.ceil((f.maxHp * ENC_LIMITS.bossThresholds[e.phase - 1]!) / 1000);
      if (f.hp - dealt <= thr && f.hp > thr) {
        dealt = f.hp - thr;
        hit = 1;
      }
    }
    f.hp -= dealt;
    f.mem.hitAt = this.tick;
    f.mem.lastWeak = this.resistance(f, dtype) < 0 ? 1 : 0;
    if (byHero) {
      e.run.dealt += dealt;
      e.run.hits++;
      this.w.stats.encDamage += dealt;
    }
    this.w.emit({
      type: 'FOE_HIT',
      tick: this.tick,
      foe: f.id,
      damage: dealt,
      damageType: dtype,
      crit,
      hp: f.hp,
      maxHp: f.maxHp,
    });
    this.w.objDirty = true;
    if (hit === 1) this.phaseTo(f, e.phase + 1);
    else if (f.hp <= 0) this.kill(f);
    return dealt;
  }

  private kill(f: Foe) {
    const e = this.enc!;
    const d = monsterDef(f.type)!;
    e.foes = e.foes.filter((x) => x !== f);
    e.tele = e.tele.filter((t) => t.foe !== f.id);
    e.run.kills++;
    this.w.stats.foeKills++;
    if (f.mem.lastWeak) this.w.stats.weaknessKills++;
    this.w.rpgTouch();
    this.w.emit({ type: 'FOE_DEFEATED', tick: this.tick, foe: f.id, kind: f.type, x: f.x, y: f.y });
    if (!this.w.endgame.combatFor(e.id)) {
      for (const k of RESOURCE_IDS) {
        const v = d.loot[k] ?? 0;
        if (v > 0) this.w.deposit(k, v);
      }
      if (d.xp > 0) this.w.gainXp(d.xp);
    }
    if (f.mem.stolen) this.w.deposit('coins', f.mem.stolen);
    if (d.ai === 'splitter') this.split(f, d);
    if (d.ai === 'head' || d.ai === 'hydra_boss') {
      e.kills++;
      const at = this.tick + (d.params.regrow ?? 600);
      e.timers.push({ at, seq: e.nextTimer++, type: f.type, x: f.x, y: f.y });
      if (d.ai === 'hydra_boss') this.hydraPhase();
    }
    this.checkWin();
  }
  private split(f: Foe, d: MonsterDef) {
    const childId = d.params.child ?? 0;
    if (childId <= 0) return;
    const type = childId === 1 ? 'splitter_medium' : 'splitter_small';
    const spots = this.nearFree(f.x, f.y, 2);
    const kids: number[] = [];
    for (const [x, y] of spots) {
      const k = this.spawn(type, x, y, 80);
      if (k) kids.push(k.id);
    }
    if (kids.length < 2) this.w.stats.splitSkipped += 2 - kids.length;
    this.w.emit({ type: 'FOE_SPLIT', tick: this.tick, foe: f.id, children: kids });
  }
  private escape(f: Foe) {
    const e = this.enc!;
    e.foes = e.foes.filter((x) => x !== f);
    e.tele = e.tele.filter((t) => t.foe !== f.id);
    e.lost += f.mem.stolen ?? 0;
    this.w.emit({ type: 'FOE_ESCAPED', tick: this.tick, foe: f.id });
    this.checkWin();
  }

  // ---------- fases ----------
  private phaseTo(f: Foe, phase: number) {
    const e = this.enc!;
    e.phase = phase;
    e.status = 'PHASE_TRANSITION';
    e.until = this.tick + ENC_LIMITS.transitionTicks;
    e.tele = e.tele.filter((t) => t.foe !== f.id);
    this.setState(f, 'STUNNED');
    f.mem.act = e.until + 20;
    f.next = e.until;
    this.w.stats.phases++;
    this.w.emit({ type: 'PHASE_CHANGED', tick: this.tick, phase, boss: f.type });
  }
  private hydraPhase() {
    const e = this.enc!;
    const want = e.kills >= 3 ? 3 : e.kills >= 1 ? 2 : 1;
    if (want <= e.phase) return;
    e.phase = want;
    e.status = 'PHASE_TRANSITION';
    e.until = this.tick + ENC_LIMITS.transitionTicks;
    for (const f of e.foes) {
      f.mem.act = Math.max(f.mem.act ?? 0, e.until);
      if (want === 3) f.mem.syncNext = e.until + (monsterDef(f.type)!.params.syncEvery ?? 800);
    }
    this.w.stats.phases++;
    this.w.emit({ type: 'PHASE_CHANGED', tick: this.tick, phase: want, boss: 'ancient_head' });
  }
  private endTransition() {
    const e = this.enc!;
    e.status = 'ACTIVE';
    for (const f of e.foes) {
      const d = monsterDef(f.type)!;
      if (f.state === 'STUNNED') this.setState(f, 'IDLE');
      f.mem.act = Math.max(f.mem.act ?? 0, this.tick + 20);
      if (d.ai === 'slime_king' && e.phase === 2) f.mem.summonNext = this.tick + 30;
      if (d.ai === 'skeleton_emperor') {
        if (e.phase === 2) f.mem.guardNext = this.tick + 30;
        if (e.phase === 3) f.mem.shieldNext = this.tick + 150;
      }
      f.next = this.nextOf(f);
    }
  }

  // ---------- vitória ----------
  private checkWin() {
    const e = this.enc;
    if (!e) return;
    const d = encounterDef(e.id)!;
    const won =
      d.win === 'clear'
        ? e.foes.length === 0
        : d.win === 'heads'
          ? !e.foes.some((f) => monsterDef(f.type)!.ai === 'head' || monsterDef(f.type)!.ai === 'hydra_boss')
          : !e.foes.some((f) => monsterDef(f.type)!.boss);
    if (won) this.finish('VICTORY');
  }

  // ---------- ataques anunciados ----------
  private announce(
    f: Foe,
    name: string,
    cells: [number, number][],
    windup: number,
    damage: number,
    dtype: DamageType,
    extra: Partial<Pick<Telegraph, 'poison' | 'steal' | 'drain'>> = {},
  ) {
    const e = this.enc!;
    const inb = cells.filter(([x, y]) => x >= 0 && y >= 0 && x < e.w && y < e.h);
    const t: Telegraph = {
      id: e.nextTele++,
      foe: f.id,
      name,
      cells: inb,
      start: this.tick,
      impact: this.tick + this.slow(f, windup),
      damage,
      dtype,
      threat: inb.some(([x, y]) => x === e.hx && y === e.hy),
      poison: extra.poison ?? 0,
      steal: extra.steal ?? 0,
      drain: extra.drain ?? 0,
    };
    e.tele.push(t);
    this.setState(f, 'TELEGRAPHING');
    f.mem.act = t.impact + 1; // a resolução define a recuperação
    this.w.stats.telegraphs++;
    this.w.emit({
      type: 'TELEGRAPH',
      tick: this.tick,
      id: t.id,
      foe: f.id,
      cells: inb,
      impact: t.impact,
      damage,
      damageType: dtype,
      name,
    });
    return t;
  }
  private resolve(t: Telegraph) {
    const e = this.enc!;
    const f = e.foes.find((x) => x.id === t.foe);
    e.tele = e.tele.filter((x) => x !== t);
    if (!f) return;
    const d = monsterDef(f.type)!;
    const inside = t.cells.some(([x, y]) => x === e.hx && y === e.hy);
    const shielded = e.invulnUntil > this.tick;
    const hit = inside && !shielded;
    const avoided = t.threat && !hit;
    this.w.emit({
      type: 'TELEGRAPH_RESOLVED',
      tick: this.tick,
      id: t.id,
      foe: f.id,
      hit,
      avoided,
      damage: t.damage,
    });
    if (avoided) {
      e.run.avoided++;
      this.w.stats.avoided++;
      this.w.rpgTouch();
    }
    this.setState(f, 'RECOVERING');
    const recover = this.slow(f, f.mem.recoverOverride || d.recover);
    f.mem.recoverOverride = 0;
    f.mem.act = this.tick + recover;
    // janelas de vulnerabilidade: o monstro fica exposto enquanto se recupera de certos ataques
    if (d.ai === 'vampire' || d.ai === 'skeleton_emperor') f.mem.exposedUntil = this.tick + recover;
    else if (f.mem.exposeNext) {
      f.mem.exposedUntil = this.tick + recover;
      f.mem.exposeNext = 0;
    }
    if (this.w.state.guild) {
      const teamDamage = this.w.hitEncounterGuests(t.cells, t.damage, t.dtype, d.name, t.poison);
      e.run.taken += teamDamage;
    }
    if (hit) {
      const before = this.s.hero.hp;
      const dealt = this.w.damageHero(t.damage, t.dtype, d.name);
      e.run.taken += dealt;
      this.w.stats.encTaken += dealt;
      if (!this.enc || this.s.hero.hp <= 0) return; // derrota encerrou o encontro
      void before;
      if (t.poison > 0) this.w.applyEffect('poisoned', t.poison, 500);
      if (t.steal > 0) this.steal(f, d);
      if (t.drain > 0 && dealt > 0) {
        const heal = Math.min(f.maxHp - f.hp, Math.floor((dealt * t.drain) / 1000));
        if (heal > 0) {
          f.hp += heal;
          this.w.emit({ type: 'FOE_HEAL', tick: this.tick, foe: f.id, amount: heal, hp: f.hp });
        }
      }
    }
    if (d.ai === 'spider') {
      f.mem.retreatUntil = this.tick + (d.params.retreat ?? 150);
      this.setState(f, 'RETREATING');
      f.mem.act = this.tick + this.slow(f, d.moveEvery);
    }
    if (d.ai === 'goblin' && (f.mem.fleeing ?? 0) === 0) f.mem.fleeSteps = 0;
    this.refreshNext(f);
  }
  private steal(f: Foe, d: MonsterDef) {
    const cap = d.params.stealCap ?? 10;
    const room = cap - (f.mem.stolen ?? 0);
    const coins = this.s.coins - this.w.guildServices.reserved('coins');
    const amt = Math.max(0, Math.min(d.params.steal ?? 0, Math.floor(coins / 4), room));
    if (amt <= 0) return;
    this.s.coins -= amt;
    f.mem.stolen = (f.mem.stolen ?? 0) + amt;
    this.w.stats.stolen += amt;
    this.w.emit({ type: 'STOLEN', tick: this.tick, foe: f.id, amount: amt });
  }

  // ---------- movimento dos monstros ----------
  private stepToward(f: Foe): boolean {
    const e = this.enc!;
    const dx = e.hx - f.x;
    const dy = e.hy - f.y;
    const opts: [number, number][] = [];
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (sx) opts.push([sx, 0]);
      if (sy) opts.push([0, sy]);
    } else {
      if (sy) opts.push([0, sy]);
      if (sx) opts.push([sx, 0]);
    }
    return this.tryMove(f, opts);
  }
  private stepAway(f: Foe): boolean {
    const e = this.enc!;
    const dx = f.x - e.hx;
    const dy = f.y - e.hy;
    const opts: [number, number][] = [];
    const sx = dx === 0 ? 0 : Math.sign(dx);
    const sy = dy === 0 ? 0 : Math.sign(dy);
    const horiz: [number, number][] = sx
      ? [[sx, 0]]
      : [
          [1, 0],
          [-1, 0],
        ];
    const vert: [number, number][] = sy
      ? [[0, sy]]
      : [
          [0, 1],
          [0, -1],
        ];
    if (Math.abs(dx) >= Math.abs(dy)) opts.push(...horiz, ...vert);
    else opts.push(...vert, ...horiz);
    // só vale se aumenta (ou mantém) a distância: nunca "foge" em direção ao herói
    const here = this.dist(f);
    return this.tryMove(
      f,
      opts.filter(([ox, oy]) => manhattan(f.x + ox, f.y + oy, e.hx, e.hy) > here),
    );
  }
  private tryMove(f: Foe, opts: [number, number][]): boolean {
    for (const [ox, oy] of opts) {
      const nx = f.x + ox;
      const ny = f.y + oy;
      if (!this.free(nx, ny)) continue;
      const from = { x: f.x, y: f.y };
      f.x = nx;
      f.y = ny;
      this.w.emit({ type: 'FOE_MOVED', tick: this.tick, foe: f.id, from, to: { x: nx, y: ny } });
      return true;
    }
    return false;
  }

  // ---------- inteligência: decisões ----------
  /** próximo evento do monstro = o mais cedo entre a próxima ação e seus temporizadores próprios */
  private nextOf(f: Foe): number {
    const d = monsterDef(f.type)!;
    let n = f.mem.act ?? this.tick + 1;
    if (d.ai === 'chameleon') n = Math.min(n, f.mem.formNext ?? n);
    if (d.ai === 'vampire') n = Math.min(n, f.mem.regenNext ?? n);
    if (d.ai === 'slime_king' && this.enc!.phase === 2) n = Math.min(n, f.mem.summonNext ?? n);
    if (d.ai === 'skeleton_emperor') {
      if (this.enc!.phase === 2) n = Math.min(n, f.mem.guardNext ?? n);
      if (this.enc!.phase === 3)
        n = Math.min(
          n,
          f.mem.shieldNext ?? n,
          f.mem.shieldUntil && f.mem.shieldUntil > this.tick ? f.mem.shieldUntil : n,
        );
    }
    if (d.ai === 'hydra_boss' && this.enc!.phase === 3 && f.mem.syncNext) n = Math.min(n, f.mem.syncNext);
    for (const x of f.fx) {
      n = Math.min(n, x.until, x.next || Infinity);
    }
    if (f.state === 'STUNNED') n = Math.min(n, this.enc!.until);
    return Math.max(n, this.tick + 1);
  }
  private refreshNext(f: Foe) {
    f.next = this.nextOf(f);
  }

  private runFoe(f: Foe) {
    const e = this.enc!;
    const d = monsterDef(f.type)!;
    // temporizadores próprios (primeiro): formas, regeneração, convocações, escudos
    this.side(f, d);
    if (!this.enc || !e.foes.includes(f)) return;
    if (e.status === 'PHASE_TRANSITION') {
      f.next = Math.max(this.tick + 1, e.until);
      return;
    }
    if (this.tick >= (f.mem.act ?? 0) && f.state !== 'TELEGRAPHING' && f.state !== 'STUNNED')
      this.decide(f, d);
    if (this.enc && e.foes.includes(f)) this.refreshNext(f);
  }

  /** Temporizadores independentes da ação (determinísticos, em ticks). */
  private side(f: Foe, d: MonsterDef) {
    const e = this.enc!;
    if (d.ai === 'chameleon' && this.tick >= (f.mem.formNext ?? Infinity)) {
      f.mem.form = ((f.mem.form ?? 0) + 1) % CHAMELEON_FORMS.length;
      f.mem.formNext = this.tick + (d.params.period ?? 400);
      this.w.stats.formChanges++;
      this.w.emit({ type: 'FOE_FORM', tick: this.tick, foe: f.id, form: CHAMELEON_FORMS[f.mem.form]!.id });
    }
    if (d.ai === 'vampire' && this.tick >= (f.mem.regenNext ?? Infinity)) {
      f.mem.regenNext = this.tick + (d.params.regenEvery ?? 50);
      if (f.hp < f.maxHp && this.tick - (f.mem.hitAt ?? -9999) >= (d.params.calm ?? 120)) {
        const heal = Math.min(f.maxHp - f.hp, d.params.regen ?? 3);
        f.hp += heal;
        this.w.emit({ type: 'FOE_HEAL', tick: this.tick, foe: f.id, amount: heal, hp: f.hp });
      }
    }
    if (d.ai === 'slime_king' && e.phase === 2 && this.tick >= (f.mem.summonNext ?? Infinity)) {
      f.mem.summonNext = this.tick + (d.params.summonEvery ?? 500);
      const room = (d.params.addCap ?? 4) - this.aliveOf('slime_small');
      const n = Math.min(d.params.adds ?? 2, room);
      if (n > 0 && f.state !== 'TELEGRAPHING') {
        this.setState(f, 'SUMMONING');
        for (const [x, y] of this.nearFree(f.x, f.y, n)) this.spawn('slime_small', x, y, 60);
        f.mem.act = Math.max(f.mem.act ?? 0, this.tick + 40);
      }
    }
    if (d.ai === 'skeleton_emperor') {
      if (e.phase === 2 && this.tick >= (f.mem.guardNext ?? Infinity)) {
        f.mem.guardNext = this.tick + (d.params.guardEvery ?? 1100);
        const n = (d.params.guards ?? 2) - this.aliveOf('skeleton_guard');
        if (n > 0) {
          this.setState(f, 'SUMMONING');
          for (const [x, y] of this.nearFree(f.x, f.y, n)) this.spawn('skeleton_guard', x, y, 70);
          f.mem.act = Math.max(f.mem.act ?? 0, this.tick + 40);
        }
      }
      if (e.phase === 3 && this.tick >= (f.mem.shieldNext ?? Infinity)) {
        f.mem.shieldUntil = this.tick + (d.params.shieldFor ?? 200);
        f.mem.shieldNext = f.mem.shieldUntil + (d.params.shieldEvery ?? 700);
        this.w.emit({ type: 'FOE_ADAPT', tick: this.tick, foe: f.id, adapt: 'shield', on: true });
      }
      if ((f.mem.shieldUntil ?? 0) !== 0 && this.tick >= f.mem.shieldUntil!) {
        f.mem.shieldUntil = 0;
        this.w.emit({ type: 'FOE_ADAPT', tick: this.tick, foe: f.id, adapt: 'shield', on: false });
      }
    }
    if (d.ai === 'hydra_boss' && e.phase === 3 && this.tick >= (f.mem.syncNext ?? Infinity)) {
      // ataque sincronizado: todas as cabeças vivas anunciam a mesma cruz no mesmo tick
      f.mem.syncNext = this.tick + (d.params.syncEvery ?? 800);
      if (f.state !== 'TELEGRAPHING') {
        const cells = this.cross(e.hx, e.hy);
        this.announce(
          f,
          'Ataque sincronizado',
          cells,
          d.params.syncWindup ?? 240,
          Math.floor((d.damage * 12) / 10),
          d.dtype,
        );
        f.mem.act = this.tick + (d.params.syncWindup ?? 240) + d.recover;
      }
    }
    if (d.ai === 'mirror') this.mirrorWatch(f, d);
    // efeitos do aventureiro sobre o monstro
    for (const fx of f.fx) {
      while (fx.next !== 0 && fx.next <= this.tick && fx.next <= fx.until) {
        fx.next += effectDef(fx.id)!.period;
        if (fx.id === 'burning') this.hitFoe(f, fx.power, 'fire', false, false);
        if (!this.enc?.foes.includes(f)) return;
      }
    }
    if (f.fx.some((x) => x.until <= this.tick)) f.fx = f.fx.filter((x) => x.until > this.tick);
  }

  private cross(x: number, y: number): [number, number][] {
    return [
      [x, y],
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ];
  }
  /** Espelho Sombrio: reage só ao histórico recente (limitado) do que o aventureiro JÁ fez. */
  private mirrorWatch(f: Foe, d: MonsterDef) {
    const e = this.enc!;
    const win = d.params.window ?? 8;
    const h = e.hist.slice(-win);
    const counts = new Map<string, number>();
    for (const k of h) counts.set(k, (counts.get(k) ?? 0) + 1);
    const active = (f.mem.adaptUntil ?? 0) > this.tick;
    // alternar ações desfaz a adaptação (e dá uma folga antes da próxima)
    const distinct = new Set(h.slice(-4)).size;
    if (active && distinct >= 3) {
      f.mem.adaptUntil = 0;
      f.mem.adaptCd = this.tick + 200;
      this.w.stats.adaptBroken++;
      this.w.rpgTouch();
      this.w.emit({ type: 'FOE_ADAPT', tick: this.tick, foe: f.id, adapt: 'none', on: false });
      return;
    }
    if (active || this.tick < (f.mem.adaptCd ?? 0)) return;
    const need = d.params.need ?? 5;
    let kind: string | null = null;
    let type: DamageType = 'physical';
    for (const [k, n] of counts) {
      if (k === 'attack' && n >= need) {
        kind = 'physical';
        type = 'physical';
      } else if (k.startsWith('skill:') && n >= 3) {
        const sk = k.slice(6);
        const dm = this.w.skillDamageType(sk);
        if (dm) {
          kind = dm;
          type = dm;
        }
      }
    }
    if (kind) {
      f.mem.adaptType = DAMAGE_TYPES.indexOf(type);
      f.mem.adaptUntil = this.tick + (d.params.lasts ?? 300);
      this.w.emit({ type: 'FOE_ADAPT', tick: this.tick, foe: f.id, adapt: type, on: true });
    }
  }

  private decide(f: Foe, d: MonsterDef) {
    const e = this.enc!;
    this.w.stats.decisions++;
    const dist = this.dist(f);
    const heroCell: [number, number] = [e.hx, e.hy];
    const wait = (n: number, st: FoeState = 'IDLE') => {
      this.setState(f, st);
      f.mem.act = this.tick + n;
    };
    const chase = () => {
      if (this.stepToward(f)) {
        this.setState(f, 'CHASING');
        f.mem.act = this.tick + this.slow(f, d.moveEvery);
      } else wait(20, 'ALERT');
    };
    const melee = (cells: [number, number][] = [heroCell], mult = 1000, windup = d.windup) => {
      if (dist > d.perception) return wait(50);
      if (dist <= d.range) {
        this.announce(f, 'Ataque', cells, windup, Math.floor((d.damage * mult) / 1000), d.dtype);
      } else chase();
    };
    switch (d.ai) {
      case 'melee':
      case 'splitter':
        return melee();
      case 'chameleon': {
        const form = CHAMELEON_FORMS[f.mem.form ?? 0]!;
        if (dist > d.perception) return wait(50);
        if (dist <= d.range)
          this.announce(f, `Ataque ${form.name}`, [heroCell], d.windup, d.damage, form.dtype);
        else chase();
        return;
      }
      case 'goblin': {
        if (f.hp * 1000 < f.maxHp * (d.params.fleeAt ?? 350)) f.mem.fleeing = 1;
        if (f.mem.fleeing) {
          this.setState(f, 'RETREATING');
          f.mem.fleeSteps = (f.mem.fleeSteps ?? 0) + 1;
          const edge = f.x === 0 || f.y === 0 || f.x === e.w - 1 || f.y === e.h - 1;
          if (f.mem.fleeSteps >= 4 && edge) return this.escape(f);
          if (this.stepAway(f)) f.mem.act = this.tick + this.slow(f, d.moveEvery);
          else if (dist <= d.range)
            this.announce(f, 'Desespero', [heroCell], d.windup, d.damage, d.dtype, { steal: 0 });
          else f.mem.act = this.tick + this.slow(f, d.moveEvery);
          return;
        }
        if (dist > d.perception) return wait(50);
        if (dist <= d.range)
          this.announce(f, 'Facada', [heroCell], d.windup, d.damage, d.dtype, { steal: d.params.steal ?? 0 });
        else chase();
        return;
      }
      case 'archer': {
        const keep = d.params.keep ?? 3;
        if (dist > d.perception) return wait(50);
        if (dist < keep) {
          if (this.stepAway(f)) {
            this.setState(f, 'RETREATING');
            f.mem.act = this.tick + this.slow(f, d.moveEvery);
          } else {
            // encurralado: tropeça e fica exposto (nunca foge para sempre)
            this.setState(f, 'RECOVERING');
            f.mem.act = this.tick + (d.params.stumble ?? 60);
          }
        } else if (dist <= d.range) this.announce(f, 'Flecha', [heroCell], d.windup, d.damage, d.dtype);
        else chase();
        return;
      }
      case 'alpha': {
        const near = e.foes.filter(
          (x) => x.type === 'wolf' && manhattan(x.x, x.y, f.x, f.y) <= (d.params.formation ?? 3),
        ).length;
        const inForm = near > 0 ? 1 : 0;
        if ((f.mem.form ?? -1) !== inForm) {
          f.mem.form = inForm;
          this.w.emit({
            type: 'FOE_ADAPT',
            tick: this.tick,
            foe: f.id,
            adapt: 'formation',
            on: inForm === 1,
          });
        }
        const mult = inForm ? 1000 + (d.params.bonus ?? 0) : 1000 + (d.params.alone ?? 0);
        const windup = inForm ? Math.floor((d.windup * 8) / 10) : d.windup;
        return melee([heroCell], mult, windup);
      }
      case 'vampire': {
        if (dist > d.perception) return wait(50);
        if (dist <= d.range)
          this.announce(f, 'Mordida', [heroCell], d.windup, d.damage, d.dtype, {
            drain: d.params.drain ?? 1000,
          });
        else chase();
        return;
      }
      case 'spider': {
        if (this.tick < (f.mem.retreatUntil ?? 0)) {
          if (this.stepAway(f)) {
            this.setState(f, 'RETREATING');
            f.mem.act = this.tick + this.slow(f, d.moveEvery);
          } else wait(30, 'RETREATING');
          return;
        }
        if (dist > d.perception) return wait(50);
        if (dist <= d.range)
          this.announce(f, 'Mordida venenosa', [heroCell], d.windup, d.damage, d.dtype, {
            poison: d.params.poison ?? 3,
          });
        else chase();
        return;
      }
      case 'mirror':
        return melee();
      case 'head':
      case 'hydra_boss': {
        // cabeças não andam: atacam quem estiver ao alcance
        if (dist <= d.range) this.announce(f, 'Mordida da Hidra', [heroCell], d.windup, d.damage, d.dtype);
        else wait(50);
        return;
      }
      case 'slime_king': {
        if (e.phase === 3) {
          f.mem.cyc = (f.mem.cyc ?? 0) + 1;
          if (f.mem.cyc % 3 === 0) {
            const r = d.params.shockRadius ?? 2;
            const cells: [number, number][] = [];
            for (let x = f.x - r; x <= f.x + r; x++)
              for (let y = f.y - r; y <= f.y + r; y++) if (manhattan(x, y, f.x, f.y) <= r) cells.push([x, y]);
            f.mem.recoverOverride = d.params.shockRecover ?? 150;
            f.mem.exposeNext = 1;
            this.announce(
              f,
              'Onda de choque',
              cells,
              d.params.shockWindup ?? 200,
              Math.floor((d.damage * 15) / 10),
              'physical',
            );
            return;
          }
        }
        return melee();
      }
      case 'skeleton_emperor': {
        if (e.phase === 3) {
          // magia anunciada: linha e coluna do herói (duas esquivas de distância)
          const cells: [number, number][] = [];
          for (let x = 0; x < e.w; x++) cells.push([x, e.hy]);
          for (let y = 0; y < e.h; y++) if (y !== e.hy) cells.push([e.hx, y]);
          f.mem.recoverOverride = d.params.boltRecover ?? d.recover;
          this.announce(
            f,
            'Raio necromântico',
            cells,
            d.params.boltWindup ?? 220,
            Math.floor((d.damage * 12) / 10),
            'arcane',
          );
          return;
        }
        return melee();
      }
    }
  }

  // ---------- passo do relógio ----------
  /** Próximo tick em que algo acontece neste encontro (Infinity se nada). */
  due(): number {
    const e = this.enc;
    if (!e) return Infinity;
    let n = Infinity;
    for (const f of e.foes) n = Math.min(n, f.next);
    for (const t of e.tele) n = Math.min(n, t.impact);
    for (const t of e.timers) n = Math.min(n, t.at);
    if (e.status === 'PHASE_TRANSITION') n = Math.min(n, e.until);
    return n;
  }
  step() {
    let e = this.enc;
    if (!e) return;
    const tick = this.tick;
    if (e.status === 'PHASE_TRANSITION' && tick >= e.until) this.endTransition();
    // temporizadores (renascimento de cabeças)
    const due = e.timers.filter((t) => t.at <= tick).sort((a, b) => a.at - b.at || a.seq - b.seq);
    for (const t of due) {
      if (!this.enc) return;
      if (!this.free(t.x, t.y)) {
        t.at = tick + 20;
        continue;
      }
      e.timers = e.timers.filter((x) => x !== t);
      const d = monsterDef(t.type)!;
      const f = this.spawn(t.type, t.x, t.y, 60);
      if (f) {
        f.hp = Math.max(1, Math.floor((f.maxHp * (d.params.regrowHp ?? 500)) / 1000));
        if (d.ai === 'hydra_boss' && e.phase === 3) f.mem.syncNext = tick + (d.params.syncEvery ?? 800);
        this.w.emit({ type: 'FOE_HEAL', tick, foe: f.id, amount: f.hp, hp: f.hp });
      }
    }
    // impactos anunciados
    const hits = e.tele.filter((t) => t.impact <= tick).sort((a, b) => a.impact - b.impact || a.id - b.id);
    for (const t of hits) {
      if (!this.enc) return;
      if (e.tele.includes(t)) this.resolve(t);
    }
    // decisões (por id; nascidos neste tick ficam para o próximo)
    for (const id of e.foes.map((f) => f.id).sort((a, b) => a - b)) {
      if (!this.enc) return;
      const f = e.foes.find((x) => x.id === id);
      if (f && f.next <= tick) this.runFoe(f);
    }
    e = this.enc ?? undefined!;
    if (e) this.checkWin();
  }

  // ---------- ações do aventureiro ----------
  private note(kind: string) {
    const e = this.enc!;
    e.hist.push(kind);
    if (e.hist.length > ENC_LIMITS.history) e.hist.shift();
  }
  private fail(ticks: number) {
    this.enc!.run.invalid++;
    this.w.stats.invalidAttacks++;
    return { ok: false, ticks };
  }
  /** Alvo nomeado ou, sem nome, o mais próximo dentro do alcance (empate: menor id). */
  pick(range: number, id?: number): Foe | null {
    const e = this.enc;
    if (!e) return null;
    if (id !== undefined) {
      const f = this.foe(id);
      return f && this.dist(f) <= range ? f : null;
    }
    let best: Foe | null = null;
    for (const f of [...e.foes].sort((a, b) => a.id - b.id))
      if (this.dist(f) <= range && (!best || this.dist(f) < this.dist(best))) best = f;
    return best;
  }
  attack(id?: number) {
    const e = this.enc!;
    const f = this.pick(1, id);
    if (!f) {
      this.w.emit({ type: 'ATTACK_FAILED', tick: this.tick, x: e.hx, y: e.hy });
      return this.fail(this.w.scale(CONFIG.costs.attackMiss));
    }
    const roll = rollCrit(this.w.stat('critChance'), e.rng);
    e.rng = roll.rng;
    const base = this.w.stat('attack');
    let raw = roll.crit ? withCrit(base, this.w.stat('critMultiplier')) : base;
    // Escudo Adaptativo (economia v2): repetir attack() 3× seguidas contra um chefe reduz dano físico em 90%
    if (
      (this.w.state.economyVersion ?? 1) >= 2 &&
      monsterDef(f.type)?.boss &&
      e.hist.length >= 3 &&
      e.hist.slice(-3).every((a) => a === 'attack')
    ) {
      raw = Math.max(1, Math.floor(raw * 0.1));
    }
    this.note('attack');
    this.w.emit({ type: 'HERO_STRIKE', tick: this.tick, foe: f.id, skill: '' });
    this.hitFoe(f, raw, 'physical', roll.crit);
    e.lastTarget = f.id;
    this.w.refreshRpg();
    return { ok: true, ticks: this.w.act(CONFIG.costs.attack) };
  }
  move(dir: Direction) {
    const e = this.enc!;
    const [dx, dy] = DIRS[dir];
    const nx = e.hx + dx;
    const ny = e.hy + dy;
    if (!this.free(nx, ny)) return this.fail(CONFIG.costs.invalid);
    const from = { x: e.hx, y: e.hy };
    e.hx = nx;
    e.hy = ny;
    e.run.moves++;
    this.note('move');
    this.w.emit({ type: 'HERO_MOVED', tick: this.tick, from, to: { x: nx, y: ny }, kind: 'move' });
    return { ok: true, ticks: this.w.act(CONFIG.costs.move, this.w.gear.moveCut) };
  }
  canMove(dir: Direction): boolean {
    const e = this.enc;
    if (!e) return false;
    const [dx, dy] = DIRS[dir];
    return this.free(e.hx + dx, e.hy + dy);
  }
  dodgeBlock(): string | null {
    if (!this.enc) return 'no_encounter';
    if (!this.w.has('dodge')) return 'locked';
    if (this.w.cooldownLeft('dodge') > 0) return 'cooldown';
    return null;
  }
  dodge(dir: Direction) {
    if (this.dodgeBlock() !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const e = this.enc!;
    const D = ENC_LIMITS.dodge;
    const [dx, dy] = DIRS[dir];
    let n = 0;
    while (n < D.distance && this.free(e.hx + dx * (n + 1), e.hy + dy * (n + 1))) n++;
    if (n === 0) return this.fail(CONFIG.costs.invalid);
    const from = { x: e.hx, y: e.hy };
    e.hx += dx * n;
    e.hy += dy * n;
    e.invulnUntil = this.tick + D.invulnerable;
    this.s.skills.cd.dodge = this.tick + D.cooldown;
    e.run.dodges++;
    this.w.stats.dodges++;
    this.w.rpgTouch();
    this.note('dodge');
    this.w.emit({ type: 'HERO_MOVED', tick: this.tick, from, to: { x: e.hx, y: e.hy }, kind: 'dodge' });
    return { ok: true, ticks: D.ticks };
  }
  /** Investida: avança em linha reta até ficar ao lado do alvo (alcance 3, caminho livre) e golpeia. */
  chargeBlock(id?: number): string | null {
    const e = this.enc;
    if (!e) return 'no_enemy';
    const f = id !== undefined ? this.foe(id) : this.pick(99);
    if (!f) return 'no_enemy';
    const dist = this.dist(f);
    if (dist < 2 || dist > ENC_LIMITS.charge.reach) return 'range';
    if (f.x !== e.hx && f.y !== e.hy) return 'range';
    const sx = Math.sign(f.x - e.hx);
    const sy = Math.sign(f.y - e.hy);
    for (let i = 1; i < dist; i++) if (!this.free(e.hx + sx * i, e.hy + sy * i)) return 'path';
    return null;
  }
  charge(id: number | undefined, raw: number, crit: boolean, dtype: DamageType) {
    const e = this.enc!;
    const f = id !== undefined ? this.foe(id)! : this.pick(ENC_LIMITS.charge.reach)!;
    const dist = this.dist(f);
    const sx = Math.sign(f.x - e.hx);
    const sy = Math.sign(f.y - e.hy);
    const from = { x: e.hx, y: e.hy };
    e.hx += sx * (dist - 1);
    e.hy += sy * (dist - 1);
    this.w.stats.charges++;
    this.note('skill:charge');
    this.w.emit({ type: 'HERO_MOVED', tick: this.tick, from, to: { x: e.hx, y: e.hy }, kind: 'charge' });
    this.hitFoe(f, raw, dtype, crit);
    e.lastTarget = f.id;
    this.w.refreshRpg();
  }
  /** Habilidade de dano (chamada por World.cast já com mana paga). */
  castDamage(
    f: Foe,
    raw: number,
    dtype: DamageType,
    crit: boolean,
    skill: string,
    effect?: { effect: string; power: number; duration?: number },
  ) {
    const e = this.enc!;
    this.note(`skill:${skill}`);
    e.run.casts++;
    e.run.skills[skill] = (e.run.skills[skill] ?? 0) + 1;
    this.w.emit({ type: 'HERO_STRIKE', tick: this.tick, foe: f.id, skill });
    this.hitFoe(f, raw, dtype, crit);
    e.lastTarget = f.id;
    if (effect && this.enc?.foes.includes(f)) this.foeEffect(f, effect.effect, effect.power, effect.duration);
    this.w.refreshRpg();
  }
  noteSelfCast(skill: string) {
    const e = this.enc;
    if (!e) return;
    this.note(`skill:${skill}`);
    e.run.casts++;
    e.run.skills[skill] = (e.run.skills[skill] ?? 0) + 1;
  }
  noteItem() {
    const e = this.enc;
    if (!e) return;
    this.note('item');
    e.run.potions++;
  }
  foeEffect(f: Foe, id: string, power: number, duration?: number) {
    const def = effectDef(id);
    if (!def) return;
    const until = this.tick + (duration ?? def.duration);
    const cur = f.fx.find((x) => x.id === id);
    if (cur) {
      cur.until = Math.max(cur.until, until);
      cur.power = Math.max(cur.power, power);
    } else f.fx.push({ id, until, next: def.period ? this.tick + def.period : 0, power });
    this.w.emit({ type: 'EFFECT_APPLIED', tick: this.tick, effect: id, until });
    this.refreshNext(f);
  }

  // ---------- sensores ----------
  heads(): Foe[] {
    const e = this.enc;
    if (!e) return [];
    return e.foes.filter((f) => {
      const a = monsterDef(f.type)!.ai;
      return a === 'head' || a === 'hydra_boss';
    });
  }
  bossFoe(): Foe | null {
    const e = this.enc;
    if (!e) return null;
    return e.foes.find((f) => monsterDef(f.type)!.boss) ?? null;
  }
  bossHealth(): number | null {
    const e = this.enc;
    const d = e ? encounterDef(e.id) : undefined;
    if (!e || !d || !d.boss) return null;
    if (d.win === 'heads') return this.heads().reduce((a, f) => a + f.hp, 0);
    return this.bossFoe()?.hp ?? 0;
  }
  incoming(): Telegraph[] {
    const e = this.enc;
    return e ? [...e.tele].sort((a, b) => a.impact - b.impact || a.id - b.id) : [];
  }
}
