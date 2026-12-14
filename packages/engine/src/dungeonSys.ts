import { CONFIG } from './config';
import { ENC_LIMITS } from './encounters';
import { mitigate, rollCrit, withCrit } from './combat';
import {
  BIOMES,
  DIR4,
  DIR_NAMES,
  DUNGEON_CONSTANTS,
  bfs,
  beamPath,
  clearObjCache,
  generateValid,
  trapCells,
  hashStr,
  inb,
  los,
  mix,
  minoPatrolCells,
  minoSees,
  moveCost,
  newMino,
  objById,
  objsAt,
  passable,
  planMove,
  reuseMaze,
  terrAt,
  visibleCells,
  type DunKind,
  type DunObj,
  type DunSite,
  type Terrain,
} from './dungeon';
import type { Cost } from './creatures';
import { equipmentTotals, type Inventory } from './equipment';
import type { World } from './world';

/** Estado persistido do contexto "masmorra de exploração". `sites` guarda topologia, mecanismos e histórico de cada masmorra. */
export interface DunState {
  active: string | null;
  sites: Record<string, DunSite>;
  /** contador de labirintos criados: a semente de cada labirinto deriva dele (save/load não rerrola) */
  mazeSeq: number;
}
export const newDunState = (): DunState => ({ active: null, sites: {}, mazeSeq: 0 });

type R = { ok: boolean; ticks: number };
const fail = (t: number = CONFIG.costs.invalid): R => ({ ok: false, ticks: t });
export const MAZE_TECH: Record<number, string> = {
  5: 'maze_craft',
  7: 'maze_craft',
  9: 'maze_large',
  11: 'maze_large',
  15: 'maze_huge',
};

/** Fase de uma armadilha periódica no tick dado. */
export function trapPhase(o: DunObj, tick: number): 'idle' | 'warn' | 'active' {
  if (o.p['off'] === 1 || o.sub === 'crumble') return 'idle';
  const per = o.p['period'] ?? 1;
  const pos = (((tick - (o.p['offset'] ?? 0)) % per) + per) % per;
  const warn = o.p['warn'] ?? 0;
  if (pos < warn) return 'warn';
  if (pos < warn + (o.p['active'] ?? 0)) return 'active';
  return 'idle';
}
/** Próximo tick (> tick) em que a fase da armadilha muda. */
export function nextTrapChange(o: DunObj, tick: number): number {
  if (o.p['off'] === 1 || o.sub === 'crumble') return Infinity;
  const per = o.p['period'] ?? 1;
  const pos = (((tick - (o.p['offset'] ?? 0)) % per) + per) % per;
  const warn = o.p['warn'] ?? 0;
  const marks = [0, warn, warn + (o.p['active'] ?? 0)]
    .filter((m, i, a) => a.indexOf(m) === i)
    .sort((a, b) => a - b);
  for (const m of marks) if (m > pos) return tick + (m - pos);
  return tick + (per - pos);
}
/** Próxima ativação (início da fase ativa) a partir de tick (inclusive se já estiver ativa começando agora). */
export function nextActivation(o: DunObj, tick: number): number {
  if (o.p['off'] === 1 || o.sub === 'crumble') return Infinity;
  const per = o.p['period'] ?? 1;
  const pos = (((tick - (o.p['offset'] ?? 0)) % per) + per) % per;
  const at = o.p['warn'] ?? 0;
  return pos <= at ? tick + (at - pos) : tick + (per - pos) + at;
}
const TRAP_DMG: Record<string, 'physical' | 'fire' | 'arcane'> = {
  spikes: 'physical',
  fire: 'fire',
  rune: 'arcane',
  dart: 'physical',
};
const OBJ_LABEL: Record<string, string> = {
  door: 'Door',
  key: 'Key',
  plate: 'Plate',
  portal: 'Portal',
  trap: 'Trap',
  rune: 'Rune',
  mirror: 'Mirror',
  emitter: 'Emitter',
  receiver: 'Receiver',
  chest: 'Chest',
  gate: 'Gate',
  exit: 'Exit',
  entry: 'Entry',
};
export const OBJECT_NAMES = Object.values(OBJ_LABEL);
export const WORLD_TYPES = ['Production', 'Combat', 'Dungeon'];
export const TRAP_STATE_NAMES = ['Idle', 'Warning', 'Active'];
export const TERRAIN_ENUM: Record<Terrain, string> = {
  stone: 'Stone',
  wall: 'Wall',
  rubble: 'Rubble',
  ice: 'Ice',
  poison: 'Poison',
  lava: 'Lava',
  water: 'Water',
  bridge: 'Bridge',
};
export const DUNGEON_ENUM = Object.keys(DUNGEON_CONSTANTS);
export type Info = Record<
  string,
  number | string | boolean | null | [number, number] | number[] | [number, number][]
>;

const reachCache = new WeakMap<DunSite, number>();
function reachTotal(s: DunSite): number {
  let n = reachCache.get(s);
  if (n === undefined) {
    n = 0;
    const d = bfs(s, s.entry);
    for (let i = 0; i < d.length; i++) if (d[i]! >= 0) n++;
    reachCache.set(s, n);
  }
  return n;
}

/** Alcance de visão em masmorras (também usado pela interface, que só recebe o estado). */
export function dunSight(techs: readonly string[], inv: Inventory, fog = false, lantern = false): number {
  const D = CONFIG.dungeon;
  const sight =
    D.sight + (techs.includes('vision_range') ? D.sightTech : 0) + equipmentTotals(inv).special.sight;
  return (fog ? Math.max(2, sight - 2) : sight) + Number(lantern);
}

/** Porcentagem das células alcançáveis (no estado atual do mapa) já descobertas. */
export function siteProgress(s: DunSite): number {
  const d = bfs(s, s.entry);
  let seen = 0;
  for (let i = 0; i < d.length; i++) if (d[i]! >= 0 && s.disc[i] === '1') seen++;
  return Math.floor((100 * seen) / Math.max(1, reachTotal(s)));
}

export class DungeonSystem {
  private visKey = '';
  private visSet = new Set<number>();
  /** cresce a cada mudança de portas/portões/espelhos (invalida o cache de visão) */
  private ver = 0;
  constructor(private readonly w: World) {}

  private get st() {
    return this.w.state.dun;
  }
  get site(): DunSite | null {
    const a = this.st.active;
    return a ? (this.st.sites[a] ?? null) : null;
  }
  get tick() {
    return this.w.state.tick;
  }
  get active() {
    return this.site !== null;
  }
  sight(): number {
    const sight =
      CONFIG.dungeon.sight + (this.w.has('vision_range') ? CONFIG.dungeon.sightTech : 0) + this.w.gear.sight;
    const lantern = this.st.active === 'abyss' && this.w.endgame.attempt?.relic === 'lantern';
    return (this.abyssModifier('Névoa profunda') ? Math.max(2, sight - 2) : sight) + Number(lantern);
  }

  private abyssModifier(name: string): boolean {
    return this.st.active === 'abyss' && !!this.w.endgame.attempt?.modifiers.includes(name);
  }
  /** Multiplicador (milésimos) de dano ambiental no Abismo: Pressão crescente soma 10% a cada 40 movimentos. */
  private pressure(base: number): number {
    const s = this.site;
    if (!s || !this.abyssModifier('Pressão crescente')) return base;
    return base + Math.min(1000, Math.floor(s.run.moves / 40) * 100);
  }

  // ---------- entrar / sair ----------
  enterBlock(kind: string): string | null {
    if (this.w.chal.inside()) return 'Saia do desafio antes de entrar na masmorra.';
    if (!this.w.has('dungeon_entry')) return 'locked';
    const s = this.w.state;
    if (s.hero.hp <= 0) return 'down';
    if (s.training.active) return 'training';
    if (s.enc?.active) return 'encounter';
    if (this.st.active) return 'inside';
    if (!(kind in BIOMES)) return 'unknown';
    if (this.w.dungeonOccupied(kind)) return 'busy';
    if (kind === 'maze' && !this.st.sites['maze']) return 'no_maze';
    return null;
  }
  enter(kind: string): R {
    if (this.enterBlock(kind) !== null) return fail();
    const s = this.w.state;
    let site = this.st.sites[kind];
    if (!site) {
      const g = generateValid(kind, kind as DunKind, mix(s.seed, hashStr(kind)));
      if (!g.site) return fail();
      site = g.site;
      this.st.sites[kind] = site;
    }
    return this.activate(kind, site);
  }

  enterGenerated(key: 'abyss', site: DunSite): R {
    const w = this.w.state;
    if (
      w.dun.active ||
      w.enc?.active ||
      w.training.active ||
      w.hero.hp <= 0 ||
      this.w.chal.inside() ||
      this.w.dungeonOccupied(key)
    )
      return fail();
    this.st.sites[key] = site;
    return this.activate(key, site);
  }

  private activate(key: string, site: DunSite): R {
    this.st.active = key;
    site.hx = site.entry[0];
    site.hy = site.entry[1];
    site.since = this.tick;
    site.entered++;
    site.run = { moves: 0, invalid: 0, senses: 0, damage: 0, revisits: 0, cost: 0 };
    if (site.mino && site.mino.state !== 'DEFEATED') {
      site.mino.state = 'PATROLLING';
      site.mino.next = this.tick + 40;
      site.mino.lost = 0;
      site.mino.atk = [];
      if (site.mino.home) [site.mino.tx, site.mino.ty] = site.mino.home;
    }
    this.w.stats.dunEnters++;
    this.ver++;
    this.look();
    this.w.emit({ type: 'DUN', tick: this.tick, kind: 'enter', id: site.id });
    this.w.dunTouch();
    this.w.refreshRpg();
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  leave(reason: 'abandon' | 'complete' | 'defeat' = 'abandon'): R {
    const site = this.site;
    if (!site) return fail();
    const abyss = this.st.active === 'abyss';
    if (reason === 'complete' && !abyss) {
      site.done = true;
      site.completed++;
      const ticks = this.tick - site.since;
      if (!site.best || ticks < site.best.ticks) site.best = { ticks, moves: site.run.moves };
      this.w.stats.dunClears++;
      if (!this.w.stats.dunSeeds.includes(site.seed)) this.w.stats.dunSeeds.push(site.seed);
      if (!this.w.stats.dunKinds.includes(site.kind)) this.w.stats.dunKinds.push(site.kind);
      const pct = this.progress(site);
      this.w.stats.dunBestPct = Math.max(this.w.stats.dunBestPct, pct);
      this.w.stats.dunLastRun = {
        ticks,
        moves: site.run.moves,
        cost: site.run.cost,
        damage: site.run.damage,
        kind: site.kind,
        size: site.size,
      };
      this.recordDiscovery();
      if (site.kind === 'maze' && !this.w.state.encMeta.recipes.includes('labyrinth_armor'))
        this.w.state.encMeta.recipes.push('labyrinth_armor');
    }
    if (reason === 'defeat') this.w.stats.dunDeaths++;
    this.st.active = null;
    // posição de retorno: a entrada (zona segura); o estado dos mecanismos permanece
    site.hx = site.entry[0];
    site.hy = site.entry[1];
    this.w.emit({
      type: 'DUN',
      tick: this.tick,
      kind: reason === 'complete' ? 'complete' : 'leave',
      id: site.id,
    });
    if (abyss) this.w.endgame.dungeonEnded(reason, site.run);
    this.w.dunTouch();
    this.w.refreshRpg();
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  private recordDiscovery() {
    let n = 0;
    for (const site of Object.values(this.st.sites)) for (const c of site.disc) if (c === '1') n++;
    this.w.stats.dunDiscovered = Math.max(this.w.stats.dunDiscovered, n);
  }

  // ---------- labirintos ----------
  mazeBlock(size: number): string | null {
    const t = MAZE_TECH[size];
    if (!t || !(CONFIG.dungeon.mazeSizes as readonly number[]).includes(size)) return 'size';
    if (!this.w.has(t)) return 'locked';
    if (this.st.active) return 'inside';
    if (this.w.dungeonOccupied('maze')) return 'busy';
    if (this.w.state.hero.hp <= 0) return 'down';
    const old = this.st.sites['maze'];
    if (old && !old.done && old.objs.some((o) => o.kind === 'chest' && o.s !== 1)) return 'busy';
    if (!this.w.canAfford(this.mazeCost(size))) return 'poor';
    return null;
  }
  mazeCost = (size: number): Cost => ({
    essence: (CONFIG.dungeon.mazeCost as Record<number, number>)[size] ?? 99,
  });
  createMaze(size: number): R & { id?: string } {
    if (this.mazeBlock(size) !== null) return fail();
    const seq = this.st.mazeSeq + 1;
    const grown = this.w.endgame.hasRule('complex_expeditions') ? Math.min(15, size + 2) : size;
    const g = generateValid(`maze-${seq}`, 'maze', mix(this.w.state.seed, seq * 7919), grown);
    if (!g.site) return fail();
    if (!this.w.spend(this.mazeCost(size))) return fail();
    this.st.mazeSeq = seq;
    this.st.sites['maze'] = g.site;
    this.w.stats.mazes++;
    this.w.dunTouch();
    this.w.emit({ type: 'DUN', tick: this.tick, kind: 'maze', id: g.site.id });
    return { ok: true, ticks: 60, id: g.site.id };
  }
  reuseBlock(): string | null {
    const m = this.st.sites['maze'];
    if (!this.w.has('maze_craft')) return 'locked';
    if (!m) return 'no_maze';
    if (this.st.active) return 'inside';
    if (this.w.dungeonOccupied('maze')) return 'busy';
    if (m.reuse >= CONFIG.dungeon.reuseLimit) return 'limit';
    const ch = m.objs.find((o) => o.kind === 'chest');
    if (!ch || ch.s !== 1) return 'not_done';
    if (!this.w.canAfford(this.reuseCost())) return 'poor';
    return null;
  }
  reuseCost = (): Cost => ({
    essence: (CONFIG.dungeon.reuseCost as Record<number, number>)[this.st.sites['maze']?.size ?? 5] ?? 99,
  });
  reuse(): R {
    if (this.reuseBlock() !== null) return fail();
    const m = this.st.sites['maze']!;
    const copy = JSON.stringify(m);
    if (!reuseMaze(m)) return fail();
    if (!this.w.spend(this.reuseCost())) {
      Object.assign(m, JSON.parse(copy) as DunSite);
      clearObjCache(m);
      return fail();
    }
    m.reuse++;
    m.done = false;
    m.keys = [];
    m.prog = {};
    if (m.mino) {
      const home = m.mino.home;
      m.mino = newMino(...(home ?? [m.mino.x, m.mino.y]));
      if (home) m.mino.home = home;
    }
    clearObjCache(m);
    this.w.stats.reuses++;
    this.w.dunTouch();
    this.w.emit({ type: 'DUN', tick: this.tick, kind: 'reuse', id: m.id });
    return { ok: true, ticks: 60 };
  }

  // ---------- visão e memória ----------
  private objVisibleState(o: DunObj): number {
    if (o.kind === 'gate' && o.sub === 'timed') return Number(passable(this.site!, o.x, o.y, this.tick));
    return o.s;
  }
  look() {
    const site = this.site;
    if (!site) return;
    const r = this.sight();
    const key = `${site.hx},${site.hy},${r},${this.ver}`;
    if (key !== this.visKey) {
      this.visKey = key;
      this.visSet = new Set(visibleCells(site, site.hx, site.hy, r).map(([x, y]) => y * site.w + x));
      const chars = site.disc.split('');
      let changed = false;
      for (const k of this.visSet)
        if (chars[k] !== '1') {
          chars[k] = '1';
          changed = true;
        }
      if (changed) {
        site.disc = chars.join('');
        this.w.dunTouch();
        this.recordDiscovery();
        this.w.stats.dunBestPct = Math.max(this.w.stats.dunBestPct, this.progress(site));
      }
    }
    for (const o of site.objs)
      if (this.visSet.has(o.y * site.w + o.x)) site.seen[o.id] = this.objVisibleState(o);
  }
  isVisible(x: number, y: number): boolean {
    const s = this.site;
    return !!s && inb(s, x, y) && this.visSet.has(y * s.w + x);
  }
  isDiscovered(x: number, y: number): boolean {
    const s = this.site;
    return !!s && inb(s, x, y) && s.disc[y * s.w + x] === '1';
  }
  visibleList(): [number, number][] {
    const s = this.site;
    if (!s) return [];
    return [...this.visSet].sort((a, b) => a - b).map((k) => [k % s.w, (k / s.w) | 0]);
  }
  progress(s: DunSite = this.site!): number {
    return siteProgress(s);
  }
  /** Terreno conhecido de uma célula (None se nunca observada). Fora da grade: parede (limite físico). */
  knownTerrain(x: number, y: number): Terrain | null {
    const s = this.site;
    if (!s) return null;
    if (!inb(s, x, y)) return 'wall';
    return s.disc[y * s.w + x] === '1' ? terrAt(s, x, y) : null;
  }
  private terrCost(t: Terrain): number {
    const mult = CONFIG.dungeon.terrainCost[t];
    const eff =
      t === 'rubble' || t === 'water'
        ? 1000 + Math.floor(((mult - 1000) * (1000 - this.w.gear.terrCut)) / 1000)
        : mult;
    const difficult = t === 'rubble' || t === 'water';
    const weighted =
      difficult &&
      (this.abyssModifier('Rotas ponderadas') || this.w.state.endgame?.events?.active?.type === 'tremor')
        ? 400
        : 0;
    const boots =
      difficult && this.st.active === 'abyss' && this.w.endgame.attempt?.relic === 'boots' ? 300 : 0;
    const heavy = this.abyssModifier('Passos pesados') ? 250 : 0;
    return Math.max(1, Math.round((CONFIG.dungeon.moveBase * (eff + weighted + heavy - boots)) / 1000));
  }
  moveCostAt(dir: number): number | null {
    const s = this.site;
    if (!s) return null;
    const [dx, dy] = DIR4[dir]!;
    const x = s.hx + dx;
    const y = s.hy + dy;
    const t = this.knownTerrain(x, y);
    if (t === null || t === 'wall') return null;
    if (!passable(s, x, y, this.tick, dx, dy)) return null;
    return this.w.act(this.terrCost(t), this.w.gear.moveCut);
  }
  canMove(dir: number): boolean {
    const s = this.site;
    if (!s) return false;
    const [dx, dy] = DIR4[dir]!;
    return passable(s, s.hx + dx, s.hy + dy, this.tick, dx, dy) && !this.minoAt(s.hx + dx, s.hy + dy);
  }
  private minoAt(x: number, y: number) {
    const m = this.site?.mino;
    return !!m && m.state !== 'DEFEATED' && m.x === x && m.y === y;
  }

  // ---------- movimento ----------
  move(dir: number): R {
    const s = this.site;
    if (!s || !this.w.has('movement') || this.w.state.hero.hp <= 0) return fail();
    const [dx, dy] = DIR4[dir]!;
    if (this.minoAt(s.hx + dx, s.hy + dy)) {
      s.run.invalid++;
      this.w.stats.dunBlocked++;
      return fail();
    }
    const plan = planMove(s, s.hx, s.hy, dir, this.tick, 0, (t) => this.terrCost(t));
    if (!plan.ok) {
      s.run.invalid++;
      this.w.stats.dunBlocked++;
      return fail();
    }
    // piso instável: desmorona quando o aventureiro o abandona
    for (const o of objsAt(s, s.hx, s.hy)) if (o.kind === 'trap' && o.sub === 'crumble' && o.s === 1) o.s = 2;
    const from = { x: s.hx, y: s.hy };
    s.run.moves++;
    this.w.stats.dunMoves++;
    for (let i = 0; i < plan.path.length; i++) {
      const [px, py] = plan.path[i]!;
      s.hx = px;
      s.hy = py;
      this.enterCell(s, px, py, i === plan.path.length - 1);
      if (this.w.state.hero.hp <= 0 || !this.site) return { ok: true, ticks: plan.ticks };
    }
    const ticks = this.w.act(plan.ticks, this.w.gear.moveCut);
    s.run.cost += ticks;
    this.ver++;
    this.look();
    this.w.emit({
      type: 'DUN',
      tick: this.tick,
      kind: 'move',
      id: s.id,
      x: s.hx,
      y: s.hy,
      fx: from.x,
      fy: from.y,
    });
    this.w.dunTouch();
    return { ok: true, ticks };
  }
  /** Esquiva na masmorra: mesmo contrato do encontro (até 2 células em linha, proteção contra o golpe do Minotauro, recarga). */
  dodgeBlock(): string | null {
    if (!this.site) return 'outside';
    if (!this.w.has('dodge')) return 'locked';
    if (this.w.cooldownLeft('dodge') > 0) return 'cooldown';
    return null;
  }
  dodge(dir: number): R {
    const s = this.site;
    if (!s || this.dodgeBlock() !== null || this.w.state.hero.hp <= 0) return fail();
    const D = ENC_LIMITS.dodge;
    const [dx, dy] = DIR4[dir]!;
    let n = 0;
    while (n < D.distance) {
      const x = s.hx + dx * (n + 1);
      const y = s.hy + dy * (n + 1);
      if (
        !inb(s, x, y) ||
        !passable(s, x, y, this.tick, dx, dy) ||
        this.minoAt(x, y) ||
        terrAt(s, x, y) === 'lava'
      )
        break;
      n++;
    }
    if (n === 0) {
      s.run.invalid++;
      return fail();
    }
    for (const o of objsAt(s, s.hx, s.hy)) if (o.kind === 'trap' && o.sub === 'crumble' && o.s === 1) o.s = 2;
    const from = { x: s.hx, y: s.hy };
    for (let i = 1; i <= n; i++) {
      s.hx = from.x + dx * i;
      s.hy = from.y + dy * i;
      this.enterCell(s, s.hx, s.hy, i === n);
      if (this.w.state.hero.hp <= 0 || !this.site) return { ok: true, ticks: D.ticks };
    }
    s.inv = this.tick + D.invulnerable;
    this.w.state.skills.cd['dodge'] = this.tick + D.cooldown;
    s.run.moves++;
    this.w.stats.dodges++;
    this.w.dunTouch();
    this.ver++;
    this.look();
    this.w.emit({
      type: 'DUN',
      tick: this.tick,
      kind: 'move',
      id: s.id,
      x: s.hx,
      y: s.hy,
      fx: from.x,
      fy: from.y,
    });
    this.w.dunTouch();
    return { ok: true, ticks: D.ticks };
  }
  private trapGuard(raw: number): number {
    return Math.max(1, Math.floor((raw * (1000 - Math.min(800, this.w.gear.trapGuard))) / 1000));
  }
  private hurt(raw: number, type: 'physical' | 'fire' | 'arcane', src: string) {
    const s = this.site;
    const dealt = this.w.damageHero(raw, type, src);
    if (s) s.run.damage += dealt;
    this.w.stats.dunDamage += dealt;
    return dealt;
  }
  private enterCell(s: DunSite, x: number, y: number, final: boolean) {
    const t = terrAt(s, x, y);
    if (t === 'lava') {
      this.w.stats.dunLava++;
      const lava = this.pressure(this.abyssModifier('Chão incandescente') ? 2000 : 1000);
      this.hurt(this.trapGuard(Math.floor((CONFIG.dungeon.lavaDamage * lava) / 1000)), 'fire', 'Lava');
    } else if (t === 'poison') {
      this.w.applyEffect('poisoned', this.poisonPower(), CONFIG.dungeon.poisonTicks);
    }
    for (const o of objsAt(s, x, y)) {
      if (o.kind === 'trap') {
        if (o.sub === 'crumble') {
          if (o.s === 0) o.s = 1;
        } else if (trapPhase(o, this.tick) === 'active') this.fireTrap(o, true);
        else if (trapPhase(o, this.tick) === 'idle') this.w.stats.trapsCrossed++;
      } else if (o.kind === 'plate' && final) this.pressPlate(s, o);
    }
  }
  private pressPlate(s: DunSite, p: DunObj) {
    p.s = p.s === 1 ? 0 : 1;
    for (const id of p.l ?? []) {
      const g = objById(s, id);
      if (g) g.s = g.s === 1 ? 0 : 1;
    }
    this.w.stats.dunPlates++;
    this.ver++;
    this.w.emit({ type: 'DUN', tick: this.tick, kind: 'plate', id: s.id, x: p.x, y: p.y });
  }
  private fireTrap(o: DunObj, entering: boolean) {
    const s = this.site!;
    const cells = trapCells(s, o);
    if (!cells.some(([x, y]) => x === s.hx && y === s.hy)) return;
    if (o.sub === 'dart' && !los(s, o.x, o.y, s.hx, s.hy)) return;
    this.w.stats.dunTrapHits++;
    const sharp = this.pressure(this.abyssModifier('Armadilhas afiadas') ? 1500 : 1000);
    const raw = this.trapGuard(Math.floor(((o.p['dmg'] ?? CONFIG.dungeon.traps.spikes) * sharp) / 1000));
    this.w.emit({ type: 'DUN', tick: this.tick, kind: 'trap', id: s.id, x: o.x, y: o.y });
    void entering;
    this.hurt(raw, TRAP_DMG[o.sub ?? 'spikes'] ?? 'physical', `Armadilha (${o.sub})`);
    if (o.sub === 'dart' && this.w.state.hero.hp > 0)
      this.w.applyEffect('poisoned', this.poisonPower(), CONFIG.dungeon.poisonTicks);
  }
  private poisonPower() {
    return CONFIG.dungeon.poisonPower + (this.abyssModifier('Veneno persistente') ? 2 : 0);
  }

  // ---------- interação ----------
  interactBlock(id: number): string | null {
    const s = this.site;
    if (!s) return 'outside';
    const o = objById(s, id);
    if (!o || !this.isDiscovered(o.x, o.y)) return 'unknown';
    const d = Math.abs(o.x - s.hx) + Math.abs(o.y - s.hy);
    if (o.kind === 'portal' ? d > 0 : d > 1) return 'far';
    return null;
  }
  interact(id: number): R & { msg?: string } {
    const s = this.site;
    if (!s || this.w.state.hero.hp <= 0) return fail();
    if (this.interactBlock(id) !== null) {
      s.run.invalid++;
      return fail();
    }
    const o = objById(s, id)!;
    const T = CONFIG.dungeon.interact;
    const done = (msg: string, ticks: number = T): R & { msg: string } => {
      this.ver++;
      this.look();
      this.w.dunTouch();
      this.w.emit({ type: 'DUN', tick: this.tick, kind: 'interact', id: s.id, x: o.x, y: o.y, detail: msg });
      return { ok: true, ticks: this.w.act(ticks), msg };
    };
    const no = (msg: string): R & { msg: string } => {
      s.run.invalid++;
      return { ok: false, ticks: CONFIG.costs.invalid, msg };
    };
    switch (o.kind) {
      case 'door': {
        if (o.s === 1) return no('A porta já está aberta.');
        const lock = o.p['lock'] ?? 0;
        if (lock > 0) {
          const i = s.keys.indexOf(lock);
          if (i < 0) return no('A porta está trancada: falta a chave.');
          s.keys.splice(i, 1);
          this.w.stats.dunKeyDoors++;
        }
        o.s = 1;
        this.w.stats.dunDoors++;
        return done('door');
      }
      case 'key':
        if (o.s === 1) return no('A chave já foi pega.');
        o.s = 1;
        s.keys.push(o.p['color'] ?? 1);
        this.w.stats.dunKeys++;
        return done('key');
      case 'portal': {
        const to = o.l?.[0] !== undefined ? objById(s, o.l[0]) : undefined;
        if (!to || o.s !== 0) return no('O portal está inativo.');
        if (!this.isDiscovered(to.x, to.y)) {
          // atravessar revela o destino; permitido (descoberta por uso)
        }
        const from = { x: s.hx, y: s.hy };
        s.hx = to.x;
        s.hy = to.y;
        this.w.stats.dunPortals++;
        this.enterCell(s, to.x, to.y, false);
        this.w.emit({
          type: 'DUN',
          tick: this.tick,
          kind: 'move',
          id: s.id,
          x: s.hx,
          y: s.hy,
          fx: from.x,
          fy: from.y,
        });
        return done('portal', o.p['cost'] ?? CONFIG.dungeon.portalCost);
      }
      case 'rune': {
        const group = s.objs.filter((r) => r.kind === 'rune' && r.p['group'] === o.p['group']);
        if (o.s === 1) return no('A runa já está ativa.');
        const expected = group.filter((r) => r.s === 1).length + 1;
        if ((o.p['glyph'] ?? 0) !== expected) {
          for (const r of group) r.s = 0;
          return done('rune_reset');
        }
        o.s = 1;
        if (group.every((r) => r.s === 1)) {
          for (const gid of o.l ?? []) {
            const g = objById(s, gid);
            if (g) g.s = 1;
          }
          this.w.stats.dunRunes++;
          return done('rune_solved');
        }
        return done('rune');
      }
      case 'mirror': {
        o.s = o.s === 1 ? 0 : 1;
        const gid = o.p['group'] ?? 0;
        const b = beamPath(s, gid);
        const rec = s.objs.find((r) => r.kind === 'receiver' && r.p['group'] === gid);
        if (rec) {
          rec.s = b.hit ? 1 : 0;
          if (b.hit)
            for (const g of rec.l ?? []) {
              const gate = objById(s, g);
              if (gate && gate.s !== 1) {
                gate.s = 1;
                this.w.stats.dunMirrors++;
              }
            }
        }
        return done('mirror');
      }
      case 'chest':
        return this.claimChest(s, o, done, no);
      case 'trap': {
        if (!this.w.has('trap_disarm')) return no('Você ainda não sabe desarmar armadilhas.');
        if (o.sub === 'crumble' || o.p['off'] === 1) return no('Esta armadilha não pode ser desarmada.');
        if (trapPhase(o, this.tick) !== 'idle')
          return no('Espere a armadilha voltar a ficar inativa para desarmá-la.');
        o.p['off'] = 1;
        this.w.stats.dunDisarmed++;
        return done('disarm', 30);
      }
      case 'exit':
      case 'entry': {
        if (o.kind === 'entry' && s.kind !== 'maze')
          return no('Esta é a entrada. Use leave_dungeon() para abandonar a expedição.');
        // no labirinto a saída é a entrada: só conclui depois de recolher o tesouro
        if (s.kind === 'maze' && s.objs.find((c) => c.kind === 'chest')?.s !== 1)
          return no('O tesouro do labirinto ainda não foi recolhido. Use leave_dungeon() para abandonar.');
        this.leave('complete');
        return { ok: true, ticks: this.w.act(T), msg: 'exit' };
      }
      default:
        return no('Nada acontece.');
    }
  }
  private claimChest(
    s: DunSite,
    o: DunObj,
    done: (m: string, t?: number) => R & { msg: string },
    no: (m: string) => R & { msg: string },
  ) {
    if (o.s === 1) return no('O tesouro já foi recolhido.');
    const cid = `${s.id}:${o.id}:${s.reuse}`;
    if (s.claimed.includes(cid)) {
      o.s = 1;
      return no('A recompensa deste tesouro já foi entregue.');
    }
    s.claimed.push(cid);
    o.s = 1;
    if (this.st.active === 'abyss') return done('chest', 20);
    const R: Cost = {};
    let xp: number;
    const sub = o.sub ?? 'chest';
    if (s.kind === 'maze') {
      const [first = 1, again = 1] = (CONFIG.dungeon.gold as unknown as Record<number, number[]>)[s.size] ?? [
        1, 1,
      ];
      R.ancient = s.reuse === 0 ? first : again;
      R.coins = s.size * 20;
      R.essence =
        s.reuse === 0
          ? Math.floor(((CONFIG.dungeon.mazeCost as Record<number, number>)[s.size] ?? 0) * 0.4)
          : Math.floor(((CONFIG.dungeon.reuseCost as Record<number, number>)[s.size] ?? 0) * 0.4);
      xp = 40 + s.size * 10;
    } else if (sub === 'vault') {
      Object.assign(R, { coins: 200, crystals: 12, runes: 3, essence: 1 });
      xp = 120;
    } else if (sub === 'relic') {
      Object.assign(R, { coins: 220, crystals: 15, cores: 2, runes: 3, essence: 2 });
      xp = 140;
    } else {
      Object.assign(R, { coins: 120, bones: 10, runes: 2 });
      xp = 80;
    }
    for (const [k, v] of Object.entries(R))
      this.w.deposit(k as keyof Cost & Parameters<World['deposit']>[0], v!);
    if (xp) this.w.gainXp(xp);
    this.w.stats.dunChests++;
    this.w.stats.ancientGold += R.ancient ?? 0;
    this.unlockRecipes(s, sub);
    this.w.emit({ type: 'DUN', tick: this.tick, kind: 'chest', id: s.id, x: o.x, y: o.y });
    this.w.dunTouch();
    return done('chest', 20);
  }
  private unlockRecipes(s: DunSite, sub: string) {
    const rec = this.w.state.encMeta.recipes;
    const add = (r: string) => {
      if (!rec.includes(r)) rec.push(r);
    };
    if (s.kind === 'crypt' && sub === 'vault') add('arcane_lantern');
    if (s.kind === 'crystal') add('explorer_boots');
  }

  // ---------- combate (Minotauro) ----------
  private minoDist(): number {
    const s = this.site!;
    const m = s.mino;
    if (!m || m.state === 'DEFEATED') return Infinity;
    return Math.abs(m.x - s.hx) + Math.abs(m.y - s.hy);
  }
  minoVisible(): boolean {
    const s = this.site;
    const m = s?.mino;
    return !!s && !!m && m.state !== 'DEFEATED' && this.visSet.has(m.y * s.w + m.x);
  }
  /** O Minotauro está ao alcance (Manhattan) com linha de visão? */
  inRange(range: number): boolean {
    const s = this.site;
    const m = s?.mino;
    if (!s || !m || m.state === 'DEFEATED') return false;
    return this.minoDist() <= range && los(s, s.hx, s.hy, m.x, m.y);
  }
  attack(): R {
    const s = this.site;
    if (!s) return fail();
    if (!this.inRange(1)) {
      this.w.emit({ type: 'ATTACK_FAILED', tick: this.tick, x: s.hx, y: s.hy });
      return fail(this.w.scale(CONFIG.costs.attackMiss));
    }
    const rng = { v: s.rng };
    const roll = rollCrit(this.w.stat('critChance'), rng.v);
    s.rng = roll.rng;
    const base = this.w.stat('attack');
    this.hitMino(roll.crit ? withCrit(base, this.w.stat('critMultiplier')) : base, 'physical');
    return { ok: true, ticks: this.w.act(CONFIG.costs.attack) };
  }
  castDamage(raw: number, type: string) {
    this.hitMino(raw, type);
  }
  hitMino(raw: number, type: string) {
    const s = this.site;
    const m = s?.mino;
    if (!s || !m || m.state === 'DEFEATED') return;
    const res = (CONFIG.dungeon.minotaur.res as Record<string, number>)[type] ?? 0;
    // Guarda arcana: dano integral só em recuperação. Resistência adaptativa: repete o tipo, metade do dano.
    const guarded =
      (this.abyssModifier('Guarda arcana') && m.state !== 'RECOVERING') ||
      (this.abyssModifier('Resistência adaptativa') && m.last === type);
    m.last = type;
    const full = mitigate(raw, 0, res);
    const dealt = Math.min(m.hp, guarded ? Math.max(1, Math.floor(full / 2)) : full);
    m.hp -= dealt;
    m.hits++;
    this.w.stats.minoHits++;
    this.w.emit({
      type: 'DUN',
      tick: this.tick,
      kind: 'mino_hit',
      id: s.id,
      x: m.x,
      y: m.y,
      detail: String(dealt),
    });
    if (m.hp <= 0) {
      m.state = 'DEFEATED';
      m.atk = [];
      this.w.stats.minoKills++;
      const rid = `${s.id}:mino:${s.reuse}`;
      if (this.st.active !== 'abyss' && !s.claimed.includes(rid)) {
        s.claimed.push(rid);
        this.w.deposit('coins', 80);
        this.w.gainXp(120);
        const rec = this.w.state.encMeta.recipes;
        if (!rec.includes('minotaur_ring')) rec.push('minotaur_ring');
      }
      this.w.dunTouch();
    } else if (m.state === 'PATROLLING' || m.state === 'INVESTIGATING') {
      m.state = 'ALERT';
      m.next = this.tick + 10;
      m.tx = s.hx;
      m.ty = s.hy;
    }
    this.w.dunTouch();
    this.w.refreshRpg();
  }

  // ---------- agenda ----------
  due(): number {
    const s = this.site;
    if (!s) return Infinity;
    let n = Infinity;
    const t = this.tick;
    for (const o of s.objs)
      if (o.kind === 'trap' && o.sub !== 'crumble') n = Math.min(n, nextTrapChange(o, t));
    const m = s.mino;
    if (m && m.state !== 'DEFEATED')
      n = Math.min(n, m.next, m.state === 'TELEGRAPHING' ? m.impact : Infinity);
    return n;
  }
  step() {
    const s = this.site;
    if (!s) return;
    const t = this.tick;
    // armadilhas que entram na fase ativa neste tick atingem quem está na área
    for (const o of s.objs)
      if (o.kind === 'trap' && o.sub !== 'crumble' && o.p['off'] !== 1) {
        const per = o.p['period'] ?? 1;
        const pos = (((t - (o.p['offset'] ?? 0)) % per) + per) % per;
        if (pos === (o.p['warn'] ?? 0) && (o.p['active'] ?? 0) > 0) {
          this.fireTrap(o, false);
          if (!this.site) return;
        }
      }
    const m = s.mino;
    if (m && m.state !== 'DEFEATED') this.stepMino(s, m);
    this.look();
  }
  private path1(s: DunSite, m: { x: number; y: number }, tx: number, ty: number): [number, number] | null {
    // passo seguinte de uma busca interna (a IA pode usar BFS; o jogador não recebe isso pela API)
    const d = bfs(s, [tx, ty]);
    let best: [number, number] | null = null;
    let bd = d[m.y * s.w + m.x]!;
    if (bd < 0) return null;
    for (const [dx, dy] of DIR4) {
      const nx = m.x + dx;
      const ny = m.y + dy;
      if (!inb(s, nx, ny) || !passable(s, nx, ny, this.tick, dx, dy)) continue;
      if (nx === s.hx && ny === s.hy) continue;
      const k = d[ny * s.w + nx]!;
      if (k >= 0 && k < bd) {
        bd = k;
        best = [nx, ny];
      }
    }
    return best;
  }
  private stepMino(s: DunSite, m: NonNullable<DunSite['mino']>) {
    const M = CONFIG.dungeon.minotaur;
    const t = this.tick;
    if (m.state === 'TELEGRAPHING') {
      if (t < m.impact) return;
      this.w.stats.telegraphs++;
      if (m.atk.some(([x, y]) => x === s.hx && y === s.hy) && !(s.inv !== undefined && t < s.inv)) {
        const raw = Math.max(
          1,
          Math.floor((M.damage * (1000 - Math.min(800, this.w.gear.minoGuard))) / 1000),
        );
        this.hurt(raw, 'physical', 'Minotauro');
        if (!this.site) return;
      } else this.w.stats.avoided++;
      m.atk = [];
      m.state = 'RECOVERING';
      m.next = t + M.recover;
      return;
    }
    if (t < m.next) return;
    const dist = Math.abs(m.x - s.hx) + Math.abs(m.y - s.hy);
    const sees =
      (!(m.home && m.state === 'PATROLLING') || dist <= M.patrolSight) && minoSees(s, m.x, m.y, s.hx, s.hy);
    if (m.state === 'RECOVERING') {
      m.state = sees ? 'CHASING' : 'INVESTIGATING';
      if (!sees && m.home) m.lost = t;
      m.next = t + 5;
      return;
    }
    if (sees) {
      m.tx = s.hx;
      m.ty = s.hy;
      m.lost = 0;
      if (m.state === 'PATROLLING') {
        m.state = 'ALERT';
        m.next = t + 20;
        return;
      }
      if (m.state === 'ALERT' || (m.home && m.state === 'INVESTIGATING')) m.state = 'CHASING';
      if (dist <= 1) {
        // golpe anunciado: a célula do aventureiro e a seguinte na mesma linha
        const dx = Math.sign(s.hx - m.x);
        const dy = Math.sign(s.hy - m.y);
        m.atk = [
          [s.hx, s.hy],
          [s.hx + dx, s.hy + dy],
        ].filter(([x, y]) => inb(s, x!, y!) && terrAt(s, x!, y!) !== 'wall') as [number, number][];
        m.state = 'TELEGRAPHING';
        m.impact = t + M.windup;
        m.next = m.impact;
        this.w.emit({ type: 'DUN', tick: t, kind: 'mino_windup', id: s.id, x: m.x, y: m.y });
        return;
      }
    } else if (m.state === 'CHASING' || m.state === 'ALERT') {
      m.state = 'INVESTIGATING';
      m.lost = t;
    }
    if (m.state === 'INVESTIGATING' && ((m.x === m.tx && m.y === m.ty) || t - m.lost > M.forget)) {
      m.state = 'PATROLLING';
      [m.tx, m.ty] = m.home ?? [m.x, m.y];
    }
    if (m.state === 'PATROLLING' && m.x === m.tx && m.y === m.ty) {
      const cells = this.patrolTargets(s, m);
      if (cells.length) {
        const rr = (Math.imul(s.rng ^ (t + 1), 0x9e3779b1) >>> 0) % cells.length;
        s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
        const k = cells[rr]!;
        m.tx = k % s.w;
        m.ty = (k / s.w) | 0;
      }
    }
    const nxt = this.path1(s, m, m.tx, m.ty);
    const step = m.home && (m.state !== 'CHASING' || dist > M.patrolSight) ? M.searchStep : M.step;
    if (nxt) {
      m.x = nxt[0];
      m.y = nxt[1];
      const tc = terrAt(s, m.x, m.y);
      m.next = t + Math.max(1, Math.round((step * CONFIG.dungeon.terrainCost[tc]) / 1000));
    } else {
      m.next = t + step;
      if (m.state === 'PATROLLING') {
        m.tx = m.x;
        m.ty = m.y;
      }
    }
  }

  private patrolTargets(s: DunSite, m: NonNullable<DunSite['mino']>): number[] {
    if (m.home) {
      const [x, y] = m.home;
      if (x !== m.x || y !== m.y) return [y * s.w + x];
      return minoPatrolCells(s, m.home)
        .slice(1)
        .map(([nx, ny]) => ny * s.w + nx);
    }
    const d = bfs(s, [m.x, m.y]);
    const cells: number[] = [];
    for (let i = 0; i < d.length; i++) if (d[i]! > 2 && d[i]! < 16) cells.push(i);
    return cells;
  }

  // ---------- sensores / projeção ----------
  /** Estado observável de um objeto: atual se visível, histórico caso contrário. */
  info(o: DunObj): Info {
    const s = this.site!;
    const vis = this.visSet.has(o.y * s.w + o.x);
    const st = vis ? o.s : (s.seen[o.id] ?? o.s);
    const base: Info = { kind: OBJ_LABEL[o.kind]!, x: o.x, y: o.y, visible: vis };
    switch (o.kind) {
      case 'door':
        base['open'] = st === 1;
        base['locked'] = (o.p['lock'] ?? 0) > 0 && st !== 1;
        base['color'] = o.p['lock'] ?? 0;
        base['one_way'] = o.p['one'] === 1;
        break;
      case 'key':
        base['color'] = o.p['color'] ?? 1;
        base['taken'] = st === 1;
        break;
      case 'plate':
        base['pressed'] = st === 1;
        break;
      case 'portal': {
        base['active'] = st === 0;
        base['one_way'] = o.p['one'] === 1;
        const to = o.l?.[0] !== undefined ? objById(s, o.l[0]) : undefined;
        base['destination'] = to && this.isDiscovered(to.x, to.y) ? [to.x, to.y] : null;
        base['cost'] = o.p['cost'] ?? CONFIG.dungeon.portalCost;
        break;
      }
      case 'trap':
        base['trap'] = o.sub ?? '';
        base['disarmed'] = o.p['off'] === 1;
        if (vis && o.sub !== 'crumble') {
          base['period'] = o.p['period'] ?? 0;
          base['cells'] = trapCells(s, o);
        }
        if (o.sub === 'crumble') base['broken'] = st === 2;
        break;
      case 'rune':
        base['glyph'] = o.p['glyph'] ?? 0;
        base['active'] = st === 1;
        break;
      case 'mirror':
        base['angle'] = st;
        base['orientation'] = st === 0 ? '/' : '\\';
        break;
      case 'emitter':
        base['direction'] = DIR_NAMES[o.p['dir'] ?? 0]!;
        break;
      case 'receiver':
        base['lit'] = st === 1;
        break;
      case 'chest':
        base['type'] = o.sub ?? 'chest';
        base['opened'] = st === 1;
        break;
      case 'gate':
        base['open'] = vis
          ? o.sub === 'timed'
            ? passable(s, o.x, o.y, this.tick)
            : st === 1
          : o.sub === 'timed'
            ? null
            : st === 1;
        base['timed'] = o.sub === 'timed';
        if (vis && o.sub === 'timed') {
          base['period'] = o.p['period'] ?? 0;
          base['open_for'] = o.p['open'] ?? 0;
        }
        break;
      default:
        break;
    }
    return base;
  }
  /** Objetos de células descobertas (ids), sem entrada/saída e sem armadilhas (que têm sensores próprios). */
  objectIds(kinds?: (o: DunObj) => boolean): number[] {
    const s = this.site;
    if (!s) return [];
    return (
      s.objs
        // entrada e saída entram: interact(id) da saída conclui a expedição (no labirinto, a entrada)
        .filter((o) => s.disc[o.y * s.w + o.x] === '1' && (kinds ? kinds(o) : true))
        .map((o) => o.id)
    );
  }
  known(id: number): DunObj | null {
    const s = this.site;
    const o = s ? objById(s, id) : undefined;
    return o && s && s.disc[o.y * s.w + o.x] === '1' ? o : null;
  }
  trapState(o: DunObj): 'idle' | 'warn' | 'active' | null {
    if (!this.visSet.has(o.y * this.site!.w + o.x) && !this.trapSeenArea(o)) return null;
    return trapPhase(o, this.tick);
  }
  private trapSeenArea(o: DunObj): boolean {
    const s = this.site!;
    return trapCells(s, o).some(([x, y]) => this.visSet.has(y * s.w + x));
  }
  exitPos(): [number, number] | null {
    const s = this.site;
    if (!s) return null;
    return s.disc[s.exit[1] * s.w + s.exit[0]] === '1' ? [...s.exit] : null;
  }
  enemyInfo(): Info | null {
    const m = this.site?.mino;
    if (!m || m.state === 'DEFEATED' || !this.minoVisible()) return null;
    return { x: m.x, y: m.y, hp: m.hp, max_hp: m.maxHp, state: m.state };
  }
}

export { moveCost, DIR4 };
