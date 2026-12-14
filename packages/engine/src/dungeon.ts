import { CONFIG } from './config';
import { nextRandom } from './rng';

/**
 * Masmorras de exploração (implementação 07): tipos, catálogos, geração procedural, validação e movimento puro.
 * Tudo aqui é determinístico e independente de React/Phaser. A geração usa só o RNG semeado (mulberry32).
 * Coordenadas: x cresce para Leste, y cresce para Norte (y=0 é a fileira Sul), como nas demais arenas.
 */
export type Terrain = 'stone' | 'wall' | 'rubble' | 'ice' | 'poison' | 'lava' | 'water' | 'bridge';
export const TERRAINS: Terrain[] = ['stone', 'wall', 'rubble', 'ice', 'poison', 'lava', 'water', 'bridge'];
const CH: Record<Terrain, string> = {
  stone: '.',
  wall: '#',
  rubble: 'r',
  ice: 'i',
  poison: 'p',
  lava: 'l',
  water: 'w',
  bridge: 'b',
};
const FROM_CH: Record<string, Terrain> = Object.fromEntries(
  Object.entries(CH).map(([k, v]) => [v, k as Terrain]),
);
export const TERRAIN_CHARS = Object.values(CH).join('');

export const TERRAIN_INFO: Record<Terrain, { name: string; description: string }> = {
  stone: { name: 'Piso de pedra', description: 'Movimentação normal.' },
  wall: { name: 'Parede', description: 'Impede a passagem e bloqueia a visão.' },
  rubble: { name: 'Entulho', description: 'Atravessar custa o dobro do tempo.' },
  ice: {
    name: 'Gelo',
    description: 'Quem entra desliza na mesma direção até até 4 células ou até algo bloquear.',
  },
  poison: { name: 'Veneno', description: 'Entrar aplica o efeito Envenenado (dano periódico).' },
  lava: {
    name: 'Lava',
    description: 'Dano elevado de fogo ao entrar. Rota alternativa ou resistência ao fogo.',
  },
  water: { name: 'Água rasa', description: 'Atravessar custa 50% a mais de tempo.' },
  bridge: {
    name: 'Ponte',
    description: 'Só pode ser cruzada enquanto sua trava (placa ou mecanismo) a mantém estendida.',
  },
};

export type ObjKind =
  | 'door'
  | 'key'
  | 'plate'
  | 'portal'
  | 'trap'
  | 'rune'
  | 'mirror'
  | 'emitter'
  | 'receiver'
  | 'chest'
  | 'gate'
  | 'exit'
  | 'entry';
export const OBJ_KINDS: ObjKind[] = [
  'door',
  'key',
  'plate',
  'portal',
  'trap',
  'rune',
  'mirror',
  'emitter',
  'receiver',
  'chest',
  'gate',
  'exit',
  'entry',
];
export type TrapType = 'spikes' | 'fire' | 'rune' | 'dart' | 'crumble';
export const TRAP_TYPES: TrapType[] = ['spikes', 'fire', 'rune', 'dart', 'crumble'];
export type ChestType = 'chest' | 'relic' | 'vault' | 'fragment';
export type GateType = 'barrier' | 'bridge' | 'timed';

export interface DunObj {
  id: number;
  kind: ObjKind;
  /** subtipo: trap (spikes/fire/rune/dart/crumble), gate (barrier/bridge/timed), chest (chest/relic/vault/fragment) */
  sub?: string;
  x: number;
  y: number;
  /** estado dinâmico: porta/portão 0=fechado 1=aberto; chave/baú 1=levado; placa 0/1 (ou tick final); runa/espelho; armadilha de desmoronar 0/1/2 */
  s: number;
  /** parâmetros estáticos (inteiros) */
  p: Record<string, number>;
  /** ligações: placas e puzzles apontam para portões; portais para o par */
  l?: number[];
}
export interface MinoState {
  x: number;
  y: number;
  /** Presente quando o mapa tem rota validada fora da zona de patrulha. */
  home?: [number, number];
  hp: number;
  maxHp: number;
  state: 'PATROLLING' | 'ALERT' | 'CHASING' | 'TELEGRAPHING' | 'RECOVERING' | 'INVESTIGATING' | 'DEFEATED';
  next: number;
  /** destino de patrulha ou última posição conhecida do aventureiro */
  tx: number;
  ty: number;
  /** células do ataque anunciado e tick de impacto */
  atk: [number, number][];
  impact: number;
  /** tick em que perdeu o aventureiro de vista */
  lost: number;
  hits: number;
  /** tipo do último golpe recebido (Resistência adaptativa do Abismo) */
  last?: string;
}
export interface DunSite {
  id: string;
  kind: 'crypt' | 'crystal' | 'maze';
  gen: number;
  seed: number;
  /** tamanho em células de corredor (labirinto) ou 0 */
  size: number;
  w: number;
  h: number;
  terr: string;
  objs: DunObj[];
  entry: [number, number];
  exit: [number, number];
  hx: number;
  hy: number;
  /** descoberta: '0'/'1' por célula */
  disc: string;
  /** último estado visto de cada objeto (histórico) */
  seen: Record<string, number>;
  mino: MinoState | null;
  /** recompensas já entregues (ids estáveis) */
  claimed: string[];
  keys: number[];
  reuse: number;
  done: boolean;
  /** tick de entrada da expedição atual (0 = nunca entrou) */
  since: number;
  /** estatísticas da expedição atual */
  run: { moves: number; invalid: number; senses: number; damage: number; revisits: number; cost: number };
  best: { ticks: number; moves: number } | null;
  entered: number;
  completed: number;
  rng: number;
  /** estado persistente de puzzles/mecanismos (circuito: runas ativas em ordem) */
  prog: Record<string, number>;
  /** tick até o qual a esquiva protege do golpe do Minotauro */
  inv?: number;
}

export const BIOMES = {
  crypt: { name: 'Cripta Abandonada', concept: 'busca básica, estados e memória' },
  crystal: { name: 'Cavernas de Cristal', concept: 'grafos ponderados, Dijkstra e heurísticas' },
  maze: { name: 'Labirinto Corrompido', concept: 'DFS, BFS, backtracking, cache e replanejamento' },
} as const;
export type DunKind = keyof typeof BIOMES;
export const DUNGEON_CONSTANTS: Record<string, string> = { Crypt: 'crypt', Crystal: 'crystal', Maze: 'maze' };

// ---------- RNG ----------
export class Rng {
  constructor(public s: number) {}
  next(): number {
    const [v, s] = nextRandom(this.s);
    this.s = s;
    return v;
  }
  int(n: number): number {
    return Math.min(n - 1, Math.floor(this.next() * n));
  }
  pick<T>(a: readonly T[]): T {
    return a[this.int(a.length)]!;
  }
  shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
  }
}
export const mix = (a: number, b: number) =>
  (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35)) >>> 0;
export const hashStr = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

// ---------- grade ----------
export const DIR4: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
export const DIR_NAMES = ['North', 'East', 'South', 'West'] as const;
export const inb = (s: { w: number; h: number }, x: number, y: number) =>
  x >= 0 && y >= 0 && x < s.w && y < s.h;
export const terrAt = (s: DunSite, x: number, y: number): Terrain =>
  inb(s, x, y) ? FROM_CH[s.terr[y * s.w + x]!]! : 'wall';
const setT = (g: string[], w: number, x: number, y: number, t: Terrain) => {
  g[y * w + x] = CH[t];
};

const cellKey = (s: { w: number }, x: number, y: number) => y * s.w + x;
const objCache = new WeakMap<DunObj[], Map<number, DunObj[]>>();
export function objsAt(s: DunSite, x: number, y: number): DunObj[] {
  let m = objCache.get(s.objs);
  if (!m || m.size === -1) m = undefined;
  if (!m) {
    m = new Map();
    for (const o of s.objs) {
      const k = o.y * s.w + o.x;
      const l = m.get(k);
      if (l) l.push(o);
      else m.set(k, [o]);
    }
    objCache.set(s.objs, m);
  }
  return m.get(y * s.w + x) ?? [];
}
export const clearObjCache = (s: DunSite) => objCache.delete(s.objs);
export const objById = (s: DunSite, id: number) => s.objs.find((o) => o.id === id);

/** gate/porta temporizada: aberta enquanto (tick - offset) mod period < open */
export function timedOpen(o: DunObj, tick: number): boolean {
  const per = o.p['period'] ?? 1;
  return (((tick - (o.p['offset'] ?? 0)) % per) + per) % per < (o.p['open'] ?? 0);
}
/** Em validação (tick < 0) obstáculos temporizados contam como transponíveis (basta esperar). */
export function blockedByObj(o: DunObj, tick: number, dx = 0, dy = 0): boolean {
  if (o.kind === 'door') {
    if (o.s !== 1) return true;
    if (o.p['one'] === 1) {
      const [ox, oy] = DIR4[o.p['dir'] ?? 0]!;
      return ox !== dx || oy !== dy;
    }
    return false;
  }
  if (o.kind === 'gate') {
    if (o.sub === 'timed') return tick >= 0 && !timedOpen(o, tick);
    return o.s !== 1;
  }
  if (o.kind === 'trap' && o.sub === 'crumble') return o.s === 2;
  return false;
}
export function passable(s: DunSite, x: number, y: number, tick: number, dx = 0, dy = 0): boolean {
  if (!inb(s, x, y)) return false;
  const t = terrAt(s, x, y);
  if (t === 'wall') return false;
  const os = objsAt(s, x, y);
  if (t === 'bridge') {
    const g = os.find((o) => o.kind === 'gate');
    if (!g || g.s !== 1) return false;
  }
  for (const o of os) if (blockedByObj(o, tick, dx, dy)) return false;
  return true;
}
/** Custo base (ticks) de pisar em `t` (sem equipamento). */
export const moveCost = (t: Terrain) =>
  Math.max(1, Math.round((CONFIG.dungeon.moveBase * CONFIG.dungeon.terrainCost[t]) / 1000));

export interface MovePlan {
  ok: boolean;
  x: number;
  y: number;
  /** células percorridas (inclui escorregões) */
  path: [number, number][];
  ticks: number;
  reason?: 'wall' | 'door' | 'gate' | 'bounds' | 'mino';
}
/** Resolve um passo (com escorregão no gelo). Função pura compartilhada entre motor e validador. */
export function planMove(
  s: DunSite,
  x: number,
  y: number,
  dir: number,
  tick: number,
  cutMilli = 0,
  trueCost?: (t: Terrain) => number,
): MovePlan {
  const [dx, dy] = DIR4[dir]!;
  let cx = x + dx;
  let cy = y + dy;
  if (!inb(s, cx, cy)) return { ok: false, x, y, path: [], ticks: 0, reason: 'bounds' };
  if (!passable(s, cx, cy, tick, dx, dy)) {
    const t = terrAt(s, cx, cy);
    const os = objsAt(s, cx, cy);
    return {
      ok: false,
      x,
      y,
      path: [],
      ticks: 0,
      reason: t === 'wall' ? 'wall' : os.some((o) => o.kind === 'door') ? 'door' : 'gate',
    };
  }
  const path: [number, number][] = [[cx, cy]];
  let ticks = 0;
  const cost = trueCost ?? moveCost;
  const per = (t: Terrain) => Math.max(1, Math.round((cost(t) * (1000 - cutMilli)) / 1000));
  ticks += per(terrAt(s, cx, cy));
  let slid = 0;
  while (terrAt(s, cx, cy) === 'ice' && slid < CONFIG.dungeon.maxSlide) {
    const nx = cx + dx;
    const ny = cy + dy;
    if (!passable(s, nx, ny, tick, dx, dy) || terrAt(s, nx, ny) === 'lava') break;
    cx = nx;
    cy = ny;
    slid++;
    path.push([cx, cy]);
    ticks += Math.max(1, Math.round(per('ice') / 2));
  }
  return { ok: true, x: cx, y: cy, path, ticks };
}

// ---------- feixe dos espelhos ----------
export function beamPath(s: DunSite, groupId: number): { cells: [number, number][]; hit: boolean } {
  const em = s.objs.find((o) => o.kind === 'emitter' && o.p['group'] === groupId);
  const cells: [number, number][] = [];
  if (!em) return { cells, hit: false };
  let [x, y] = [em.x, em.y];
  let d = em.p['dir'] ?? 1;
  for (let i = 0; i < s.w * s.h; i++) {
    x += DIR4[d]![0];
    y += DIR4[d]![1];
    if (!inb(s, x, y) || terrAt(s, x, y) === 'wall') return { cells, hit: false };
    cells.push([x, y]);
    const os = objsAt(s, x, y);
    if (os.some((o) => o.kind === 'receiver' && o.p['group'] === groupId)) return { cells, hit: true };
    if (os.some((o) => o.kind === 'door' && o.s !== 1)) return { cells, hit: false };
    const m = os.find((o) => o.kind === 'mirror' && o.p['group'] === groupId);
    if (m) {
      // '/' (s=0): N<->E, S<->W ; '\' (s=1): N<->W, S<->E  (índices 0=N 1=E 2=S 3=W)
      const slash = [1, 0, 3, 2];
      const back = [3, 2, 1, 0];
      d = m.s === 0 ? slash[d]! : back[d]!;
    }
  }
  return { cells, hit: false };
}

// ---------- visão ----------
/** Campo de visão simples: círculo de raio r e linha reta (Bresenham) sem paredes/portas fechadas no meio. */
export function los(s: DunSite, x0: number, y0: number, x1: number, y1: number): boolean {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  while (x !== x1 || y !== y1) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    if (x === x1 && y === y1) return true;
    if (terrAt(s, x, y) === 'wall') return false;
    const os = objsAt(s, x, y);
    for (const o of os) if (o.kind === 'door' && o.s !== 1) return false;
  }
  return true;
}
export function visibleCells(s: DunSite, x: number, y: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  for (let yy = Math.max(0, y - r); yy <= Math.min(s.h - 1, y + r); yy++)
    for (let xx = Math.max(0, x - r); xx <= Math.min(s.w - 1, x + r); xx++) {
      if ((xx - x) ** 2 + (yy - y) ** 2 > r * r + 1) continue;
      if (los(s, x, y, xx, yy)) out.push([xx, yy]);
    }
  return out;
}

// ---------- busca interna (geração/validação; NÃO exposta ao jogador) ----------
const floorish = (s: DunSite, x: number, y: number) =>
  inb(s, x, y) && terrAt(s, x, y) !== 'wall' && terrAt(s, x, y) !== 'lava';
/** BFS estático por terreno (ignora objetos, exceto `block`). Devolve distâncias (-1 = inalcançável). */
export function bfs(s: DunSite, from: [number, number], block?: Set<number>): Int32Array {
  const d = new Int32Array(s.w * s.h).fill(-1);
  const q: number[] = [from[1] * s.w + from[0]];
  d[q[0]!] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i]!;
    const cx = c % s.w;
    const cy = (c / s.w) | 0;
    for (const [dx, dy] of DIR4) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!floorish(s, nx, ny)) continue;
      const k = ny * s.w + nx;
      if (d[k] !== -1 || block?.has(k)) continue;
      d[k] = d[c]! + 1;
      q.push(k);
    }
  }
  return d;
}
export function pathCells(
  s: DunSite,
  from: [number, number],
  to: [number, number],
  block?: Set<number>,
): [number, number][] | null {
  const d = bfs(s, to, block);
  const f = from[1] * s.w + from[0];
  if (d[f] === -1) return null;
  const out: [number, number][] = [from];
  let [x, y] = from;
  while (x !== to[0] || y !== to[1]) {
    let best: [number, number] | null = null;
    for (const [dx, dy] of DIR4) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inb(s, nx, ny)) continue;
      const k = ny * s.w + nx;
      if (d[k] !== -1 && d[k]! < d[y * s.w + x]! && (!best || d[k]! < d[best[1] * s.w + best[0]]!))
        best = [nx, ny];
    }
    if (!best) return null;
    [x, y] = best;
    out.push(best);
  }
  return out;
}
const separates = (s: DunSite, cell: [number, number], a: [number, number], b: [number, number]) =>
  bfs(s, a, new Set([cell[1] * s.w + cell[0]]))[b[1] * s.w + b[0]] === -1;

// ---------- geradores ----------
function blank(id: string, kind: DunKind, seed: number, w: number, h: number): DunSite {
  return {
    id,
    kind,
    gen: CONFIG.dungeon.genVersion,
    seed,
    size: 0,
    w,
    h,
    terr: CH.wall.repeat(w * h),
    objs: [],
    entry: [1, 1],
    exit: [1, 1],
    hx: 1,
    hy: 1,
    disc: '0'.repeat(w * h),
    seen: {},
    mino: null,
    claimed: [],
    keys: [],
    reuse: 0,
    done: false,
    since: 0,
    run: { moves: 0, invalid: 0, senses: 0, damage: 0, revisits: 0, cost: 0 },
    best: null,
    entered: 0,
    completed: 0,
    rng: seed >>> 0,
    prog: {},
  };
}
const carve = (g: string[], w: number, x: number, y: number) => {
  g[y * w + x] = CH.stone;
};

/** Labirinto clássico: DFS com backtracking iterativo sobre células ímpares; `loops` paredes extras removidas. */
export function genMaze(id: string, seed: number, n: number, loops = 0): DunSite {
  const w = 2 * n + 1;
  const s = blank(id, 'maze', seed, w, w);
  s.size = n;
  const r = new Rng(mix(seed, 0x4d415a45));
  const g = [...s.terr];
  const seen = new Uint8Array(w * w);
  const stack: [number, number][] = [[1, 1]];
  carve(g, w, 1, 1);
  seen[w + 1] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1]!;
    const opts = DIR4.map(([dx, dy]) => [x + dx * 2, y + dy * 2, dx, dy] as const).filter(
      ([nx, ny]) => nx > 0 && ny > 0 && nx < w - 1 && ny < w - 1 && !seen[ny * w + nx],
    );
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const [nx, ny, dx, dy] = r.pick(opts);
    carve(g, w, x + dx, y + dy);
    carve(g, w, nx, ny);
    seen[ny * w + nx] = 1;
    stack.push([nx, ny]);
  }
  for (let i = 0, tries = 0; i < loops && tries < 200; tries++) {
    const x = 1 + r.int(w - 2);
    const y = 1 + r.int(w - 2);
    if (g[y * w + x] !== CH.wall || (x + y) % 2 === 0) continue;
    const horiz = g[y * w + x - 1] === CH.stone && g[y * w + x + 1] === CH.stone;
    const vert = g[(y - 1) * w + x] === CH.stone && g[(y + 1) * w + x] === CH.stone;
    if (horiz !== vert) {
      carve(g, w, x, y);
      i++;
    }
  }
  s.terr = g.join('');
  s.entry = [1, 1];
  s.hx = 1;
  s.hy = 1;
  return s;
}

interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}
const roomCenter = (r: Room): [number, number] => [r.x + (r.w >> 1), r.y + (r.h >> 1)];

/** Salas conectadas por corredores. `prot` impede que corredores atravessem regiões protegidas (cofres). */
function genRoomsBase(
  id: string,
  kind: DunKind,
  seed: number,
  w: number,
  h: number,
  extra?: (g: string[], s: DunSite, r: Rng) => { rooms: Room[]; prot: Set<number> },
) {
  const s = blank(id, kind, seed, w, h);
  const r = new Rng(mix(seed, hashStr(kind)));
  const g = [...s.terr];
  const pre = extra ? extra(g, s, r) : { rooms: [], prot: new Set<number>() };
  const rooms: Room[] = [...pre.rooms];
  const occupied = (rm: Room) =>
    rooms.some(
      (o) => rm.x - 2 < o.x + o.w && rm.x + rm.w + 2 > o.x && rm.y - 2 < o.y + o.h && rm.y + rm.h + 2 > o.y,
    ) ||
    [...pre.prot].some((k) => {
      const px = k % w;
      const py = (k / w) | 0;
      return px >= rm.x - 1 && px <= rm.x + rm.w && py >= rm.y - 1 && py <= rm.y + rm.h;
    });
  for (let i = 0; i < 60 && rooms.length < 8; i++) {
    const rw = 3 + r.int(3);
    const rh = 3 + r.int(3);
    const rm = { x: 1 + r.int(w - rw - 2), y: 1 + r.int(h - rh - 2), w: rw, h: rh };
    if (occupied(rm)) continue;
    for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) carve(g, w, x, y);
    rooms.push(rm);
  }
  // ordena por x para conexões previsíveis
  const order = rooms.map((_, i) => i).sort((a, b) => rooms[a]!.x - rooms[b]!.x || rooms[a]!.y - rooms[b]!.y);
  const corridor = (a: Room, b: Room) => {
    const [ax, ay] = roomCenter(a);
    const [bx, by] = roomCenter(b);
    for (const horizFirst of r.next() < 0.5 ? [true, false] : [false, true]) {
      const cells: [number, number][] = [];
      let x = ax;
      let y = ay;
      const stepX = () => {
        while (x !== bx) {
          x += Math.sign(bx - x);
          cells.push([x, y]);
        }
      };
      const stepY = () => {
        while (y !== by) {
          y += Math.sign(by - y);
          cells.push([x, y]);
        }
      };
      if (horizFirst) {
        stepX();
        stepY();
      } else {
        stepY();
        stepX();
      }
      if (cells.some(([cx, cy]) => pre.prot.has(cy * w + cx))) continue;
      for (const [cx, cy] of cells) if (g[cy * w + cx] === CH.wall) carve(g, w, cx, cy);
      return true;
    }
    return false;
  };
  for (let i = 1; i < order.length; i++) corridor(rooms[order[i - 1]!]!, rooms[order[i]!]!);
  for (let i = 2; i < order.length; i += 2) corridor(rooms[order[i - 2]!]!, rooms[order[i]!]!);
  s.terr = g.join('');
  // entrada/saída: salas mais distantes (por BFS)
  const [ex, ey] = roomCenter(rooms[order[0]!]!);
  s.entry = [ex, ey];
  const d = bfs(s, s.entry);
  let best = -1;
  let far: [number, number] = s.entry;
  for (const rm of rooms) {
    const [cx, cy] = roomCenter(rm);
    const dd = d[cy * w + cx]!;
    if (dd > best && !pre.prot.has(cy * w + cx)) {
      best = dd;
      far = [cx, cy];
    }
  }
  s.exit = far;
  s.hx = ex;
  s.hy = ey;
  return { s, r, rooms: order.map((i) => rooms[i]!), prot: pre.prot };
}

let nid = 0;
const mk = (s: DunSite, kind: ObjKind, x: number, y: number, o: Partial<DunObj> = {}): DunObj => {
  const obj: DunObj = { id: ++nid, kind, x, y, s: 0, p: {}, ...o };
  s.objs.push(obj);
  return obj;
};
const freeCell = (s: DunSite, x: number, y: number) =>
  terrAt(s, x, y) === 'stone' &&
  objsAt(s, x, y).length === 0 &&
  !(x === s.entry[0] && y === s.entry[1]) &&
  !(x === s.exit[0] && y === s.exit[1]);

function reachableList(s: DunSite, block: Set<number>): [number, number][] {
  const d = bfs(s, s.entry, block);
  const out: [number, number][] = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (d[y * s.w + x]! >= 0) out.push([x, y]);
  return out;
}
const distFrom = (s: DunSite) => bfs(s, s.entry);

function placeBase(s: DunSite) {
  mk(s, 'entry', s.entry[0], s.entry[1]);
  mk(s, 'exit', s.exit[0], s.exit[1]);
}
/** Primeiro ponto de estrangulamento no caminho a→b (de b para trás), fora de células ocupadas. */
function chokepoint(
  s: DunSite,
  a: [number, number],
  b: [number, number],
  fromEnd = true,
): [number, number] | null {
  const p = pathCells(s, a, b);
  if (!p) return null;
  const inner = p.slice(1, -1);
  if (fromEnd) inner.reverse();
  for (const c of inner) {
    if (objsAt(s, c[0], c[1]).length) continue;
    const nbrs = DIR4.filter(([dx, dy]) => floorish(s, c[0] + dx, c[1] + dy)).length;
    if (nbrs !== 2) continue;
    if (separates(s, c, a, b)) return c;
  }
  return null;
}

function decorateCrypt(s: DunSite, r: Rng, rooms: Room[], mirror: { x0: number; y0: number } | null) {
  placeBase(s);
  const ex = s.exit;
  const en = s.entry;
  // porta trancada no estrangulamento perto da saída
  const dc = chokepoint(s, en, ex, true);
  let doorKey = new Set<number>();
  if (dc) {
    mk(s, 'door', dc[0], dc[1], { p: { lock: 1 } });
    doorKey = new Set([dc[1] * s.w + dc[0]]);
  }
  const R = reachableList(s, doorKey).filter(([x, y]) => freeCell(s, x, y));
  const dist = distFrom(s);
  const far = [...R].sort(
    (a, b) => dist[b[1] * s.w + b[0]]! - dist[a[1] * s.w + a[0]]! || a[0] - b[0] || a[1] - b[1],
  );
  if (dc) {
    const k = far[r.int(Math.max(1, Math.floor(far.length / 4)))]!;
    mk(s, 'key', k[0], k[1], { p: { color: 1 } });
  }
  // baú guardado por circuito rúnico
  const farFree = far.filter(([x, y]) => freeCell(s, x, y));
  if (farFree.length > 4) {
    const t = farFree[Math.min(farFree.length - 1, Math.floor(farFree.length / 8) + r.int(3))]!;
    const gc = chokepoint(s, en, t, true);
    const chest = mk(s, 'chest', t[0], t[1], { sub: 'chest', p: { tier: 1 } });
    if (gc && objsAt(s, gc[0], gc[1]).length === 0) {
      const gate = mk(s, 'gate', gc[0], gc[1], { sub: 'barrier' });
      const block = new Set([gc[1] * s.w + gc[0], ...doorKey]);
      const place = reachableList(s, block).filter(
        ([x, y]) => freeCell(s, x, y) && !(x === t[0] && y === t[1]),
      );
      const glyphs = r.shuffle([1, 2, 3]);
      for (let i = 0; i < 3 && place.length; i++) {
        const [px, py] = place.splice(r.int(place.length), 1)[0]!;
        mk(s, 'rune', px, py, { p: { glyph: glyphs[i]!, group: 1 }, l: [gate.id] });
      }
      chest.p['guard'] = gate.id;
    }
  }
  // armadilhas periódicas no caminho principal e nas salas
  const path = pathCells(s, en, ex) ?? [];
  const spots = path.filter(([x, y], i) => i > 2 && i < path.length - 2 && freeCell(s, x, y));
  r.shuffle(spots);
  const T = CONFIG.dungeon.traps;
  const addTrap = (sub: TrapType, c: [number, number], p: Record<string, number>) =>
    mk(s, 'trap', c[0], c[1], { sub, p });
  if (spots[0])
    addTrap('spikes', spots[0], { period: 150, offset: r.int(150), warn: 0, active: 50, dmg: T.spikes });
  if (spots[1])
    addTrap('spikes', spots[1], { period: 120, offset: r.int(120), warn: 0, active: 40, dmg: T.spikes });
  if (spots[2])
    addTrap('fire', spots[2], {
      period: 200,
      offset: r.int(200),
      warn: 30,
      active: 40,
      dmg: T.fire,
      len: 3,
      dir: r.int(4),
    });
  if (spots[3])
    addTrap('dart', spots[3], {
      period: 180,
      offset: r.int(180),
      warn: 0,
      active: 4,
      dmg: T.dart,
      range: 6,
      dir: r.int(4),
    });
  if (spots[4]) addTrap('crumble', spots[4], {});
  // piso instável só fora de rotas necessárias: validação final remove se bloquear
  // câmara dos espelhos
  if (mirror) {
    const { x0, y0 } = mirror;
    const grp = 1;
    mk(s, 'emitter', x0 + 1, y0, { p: { dir: 1, group: grp } });
    const A = mk(s, 'mirror', x0 + 4, y0, { s: 1, p: { group: grp } });
    mk(s, 'mirror', x0 + 4, y0 + 2, { s: r.next() < 0.5 ? 1 : 0, p: { group: grp } });
    mk(s, 'mirror', x0 + 2, y0 + 4, { s: r.int(2), p: { group: grp } });
    void A;
    const gate = mk(s, 'gate', x0 + 8, y0 + 2, { sub: 'barrier' });
    mk(s, 'receiver', x0 + 7, y0 + 2, { p: { group: grp }, l: [gate.id] });
    mk(s, 'chest', x0 + 9, y0 + 2, { sub: 'vault', p: { tier: 2, guard: gate.id } });
  }
  void rooms;
}

function decorateCrystal(s: DunSite, r: Rng) {
  placeBase(s);
  const en = s.entry;
  const ex = s.exit;
  const path = pathCells(s, en, ex) ?? [];
  // veneno e água ao longo do caminho principal (grafo ponderado), entulho nas laterais
  const mid = path.filter((c, i) => i > 3 && i < path.length - 3);
  for (let i = 0; i < mid.length; i += 1) {
    const [x, y] = mid[i]!;
    const t = r.next();
    if (t < 0.18) setTerr(s, x, y, 'rubble');
    else if (t < 0.3) setTerr(s, x, y, 'water');
    else if (t < 0.36) setTerr(s, x, y, 'poison');
  }
  // atalho direto cheio de entulho/água (menos células, custo maior)
  const ax = en[0];
  const ay = en[1];
  const bx = ex[0];
  const by = ex[1];
  const sc: [number, number][] = [];
  let x = ax;
  let y = ay;
  while (x !== bx) {
    x += Math.sign(bx - x);
    sc.push([x, y]);
  }
  while (y !== by) {
    y += Math.sign(by - y);
    sc.push([x, y]);
  }
  if (sc.length < 40) {
    for (const [cx, cy] of sc) {
      if (terrAt(s, cx, cy) === 'wall') setTerr(s, cx, cy, r.next() < 0.6 ? 'rubble' : 'water');
    }
  }
  // lava lateral (nunca em células do caminho principal)
  const onPath = new Set(path.map(([px, py]) => py * s.w + px));
  for (let i = 0; i < 40; i++) {
    const cx = 1 + r.int(s.w - 2);
    const cy = 1 + r.int(s.h - 2);
    if (
      terrAt(s, cx, cy) === 'stone' &&
      !onPath.has(cy * s.w + cx) &&
      !(cx === en[0] && cy === en[1]) &&
      !(cx === ex[0] && cy === ex[1]) &&
      r.next() < 0.5
    )
      setTerr(s, cx, cy, 'lava');
  }
  // gelo em uma sala
  for (let i = 0; i < 12; i++) {
    const cx = 1 + r.int(s.w - 2);
    const cy = 1 + r.int(s.h - 2);
    if (terrAt(s, cx, cy) === 'stone' && !onPath.has(cy * s.w + cx) && freeCell(s, cx, cy))
      setTerr(s, cx, cy, 'ice');
  }
  // portais
  const dist = distFrom(s);
  const cand = reachableList(s, new Set()).filter(
    ([px, py]) => terrAt(s, px, py) === 'stone' && freeCell(s, px, py),
  );
  const near = cand.filter(([px, py]) => dist[py * s.w + px]! > 4 && dist[py * s.w + px]! < 14);
  const farC = cand.filter(
    ([px, py]) => dist[py * s.w + px]! >= Math.max(10, (dist[ex[1] * s.w + ex[0]] ?? 20) - 8),
  );
  if (near.length && farC.length) {
    const a = near[r.int(near.length)]!;
    const b = farC[r.int(farC.length)]!;
    const pa = mk(s, 'portal', a[0], a[1], { p: { cost: CONFIG.dungeon.portalCost, one: 0 } });
    const pb = mk(s, 'portal', b[0], b[1], { p: { cost: CONFIG.dungeon.portalCost, one: 0 } });
    pa.l = [pb.id];
    pb.l = [pa.id];
  }
  // câmara das placas: dois portões em série perto da saída; três placas ligadas a eles
  const g1 = chokepoint(s, en, ex, true);
  if (g1 && freeCell(s, g1[0], g1[1])) {
    const gate1 = mk(s, 'gate', g1[0], g1[1], { sub: 'barrier' });
    const g2 = (() => {
      const blk = new Set([g1[1] * s.w + g1[0]]);
      const p2 = pathCells(s, en, ex, undefined) ?? [];
      void blk;
      for (const c of [...p2].reverse().slice(1)) {
        if (c[0] === g1[0] && c[1] === g1[1]) continue;
        if (!freeCell(s, c[0], c[1])) continue;
        const nb = DIR4.filter(([dx, dy]) => floorish(s, c[0] + dx, c[1] + dy)).length;
        if (nb === 2 && separates(s, c, en, ex)) return c;
      }
      return null;
    })();
    const gates = [gate1];
    if (g2) gates.push(mk(s, 'gate', g2[0], g2[1], { sub: 'barrier' }));
    const block = new Set(gates.map((g) => g.y * s.w + g.x));
    const place = reachableList(s, block).filter(
      ([px, py]) => freeCell(s, px, py) && terrAt(s, px, py) === 'stone',
    );
    r.shuffle(place);
    // cada placa alterna um subconjunto; combinação resolvível garantida pelo validador
    const links = gates.length === 1 ? [[0], [0], [0]] : [[0], [1], [0, 1]];
    for (let i = 0; i < 3 && place.length; i++) {
      const [px, py] = place.pop()!;
      mk(s, 'plate', px, py, { p: { mode: 0 }, l: links[i]!.map((k) => gates[k]!.id) });
    }
  }
  // runas explosivas na rota
  const spots = path.filter(([px, py], i) => i > 2 && i < path.length - 2 && freeCell(s, px, py));
  r.shuffle(spots);
  const T = CONFIG.dungeon.traps;
  for (let i = 0; i < 2 && spots[i]; i++)
    mk(s, 'trap', spots[i]![0], spots[i]![1], {
      sub: 'rune',
      p: { period: 260, offset: r.int(260), warn: 60, active: 6, dmg: T.rune, rad: 1 },
    });
  // baú relíquia no ponto mais distante alcançável sem portões
  const reach = reachableList(
    s,
    new Set([...s.objs.filter((o) => o.kind === 'gate').map((o) => o.y * s.w + o.x)]),
  ).filter(([px, py]) => freeCell(s, px, py));
  reach.sort((a, b) => dist[b[1] * s.w + b[0]]! - dist[a[1] * s.w + a[0]]! || a[0] - b[0]);
  if (reach[0]) mk(s, 'chest', reach[0][0], reach[0][1], { sub: 'relic', p: { tier: 1 } });
}
function setTerr(s: DunSite, x: number, y: number, t: Terrain) {
  const g = [...s.terr];
  setT(g, s.w, x, y, t);
  s.terr = g.join('');
}

/** A mesma regra de percepção é usada na patrulha e na validação da rota. */
export function minoSees(s: DunSite, x: number, y: number, tx: number, ty: number): boolean {
  return Math.abs(x - tx) + Math.abs(y - ty) <= CONFIG.dungeon.minotaur.sight && los(s, x, y, tx, ty);
}

/** A patrulha restrita vai e volta entre a base e vizinhos, sem atalhos nem teletransporte. */
export function minoPatrolCells(s: DunSite, home: [number, number]): [number, number][] {
  const [x, y] = home;
  return [
    home,
    ...DIR4.map(([dx, dy]) => [x + dx, y + dy] as [number, number]).filter(
      ([nx, ny]) => terrAt(s, nx, ny) === 'stone' && !objsAt(s, nx, ny).some((o) => o.kind === 'gate'),
    ),
  ];
}

/** Uma rota sem percepção durante toda a patrulha é viável a qualquer velocidade.
 * Portões periódicos podem ser aguardados em segurança, inclusive na volta. */
function patrolSafeDistances(s: DunSite, home: [number, number]): Int32Array | null {
  const blocked = new Set<number>();
  const sight = CONFIG.dungeon.minotaur.sight;
  for (const [x, y] of minoPatrolCells(s, home)) {
    for (let ty = Math.max(1, y - sight); ty <= Math.min(s.h - 2, y + sight); ty++)
      for (let tx = Math.max(1, x - sight); tx <= Math.min(s.w - 2, x + sight); tx++)
        if (terrAt(s, tx, ty) === 'stone' && minoSees(s, x, y, tx, ty)) blocked.add(ty * s.w + tx);
  }
  if (blocked.has(s.entry[1] * s.w + s.entry[0])) return null;
  return bfs(s, s.entry, blocked);
}

function decorateMaze(s: DunSite, r: Rng) {
  placeBase(s);
  // tesouro: beco sem saída mais distante
  const d = bfs(s, s.entry);
  const dead: [number, number][] = [];
  for (let y = 1; y < s.h - 1; y++)
    for (let x = 1; x < s.w - 1; x++) {
      if (terrAt(s, x, y) !== 'stone' || (x === s.entry[0] && y === s.entry[1])) continue;
      const n = DIR4.filter(([dx, dy]) => terrAt(s, x + dx, y + dy) !== 'wall').length;
      if (n === 1) dead.push([x, y]);
    }
  dead.sort((a, b) => d[b[1] * s.w + b[0]]! - d[a[1] * s.w + a[0]]! || a[0] - b[0] || a[1] - b[1]);
  const t = dead[0] ?? ([s.w - 2, s.h - 2] as [number, number]);
  mk(s, 'chest', t[0], t[1], { sub: s.size >= 9 ? 'relic' : 'chest', p: { tier: 3, maze: 1 } });
  s.exit = s.entry;
  // portões temporizados em estrangulamentos do caminho até o tesouro
  const path = pathCells(s, s.entry, t) ?? [];
  const chokes = path
    .slice(2, -2)
    .filter((c) => DIR4.filter(([dx, dy]) => terrAt(s, c[0] + dx, c[1] + dy) !== 'wall').length === 2);
  r.shuffle(chokes);
  const nGates = s.size >= 9 ? 2 : s.size >= 7 ? 1 : 0;
  for (let i = 0; i < nGates && chokes[i]; i++)
    mk(s, 'gate', chokes[i]![0], chokes[i]![1], {
      sub: 'timed',
      p: { period: 160, open: 90, offset: r.int(160) },
    });
  // Minotauro: no meio do caminho entre a entrada e o tesouro (fora da visão inicial)
  if (s.size >= 5 && path.length > 6) {
    const middle = path[Math.floor(path.length / 2)]!;
    const near = bfs(s, middle);
    const homes = reachableList(s, new Set()).filter(([x, y]) => freeCell(s, x, y) && d[y * s.w + x]! >= 6);
    homes.sort(([ax, ay], [bx, by]) => near[ay * s.w + ax]! - near[by * s.w + bx]!);
    const chestIndex = t[1] * s.w + t[0];
    const home = homes.slice(0, 24).find((p) => (patrolSafeDistances(s, p)?.[chestIndex] ?? -1) >= 0);
    const [x, y] = home ?? middle;
    s.mino = newMino(x, y);
    if (home) s.mino.home = home;
  }
}
export const newMino = (x: number, y: number): MinoState => ({
  x,
  y,
  hp: CONFIG.dungeon.minotaur.hp,
  maxHp: CONFIG.dungeon.minotaur.hp,
  state: 'PATROLLING',
  next: 0,
  tx: x,
  ty: y,
  atk: [],
  impact: 0,
  lost: 0,
  hits: 0,
});

const MAZE_LOOPS: Record<number, number> = { 5: 3, 7: 4, 9: 5, 11: 6, 15: 8 };

export function genDungeon(id: string, kind: DunKind, seed: number, size = 0): DunSite {
  nid = 0;
  let s: DunSite;
  if (kind === 'maze') {
    s = genMaze(id, seed, size, MAZE_LOOPS[size] ?? 2);
    s.size = size;
    decorateMaze(s, new Rng(mix(seed, 0x51)));
  } else if (kind === 'crypt') {
    const [w, h] = CONFIG.dungeon.sizes.crypt;
    let mirror: { x0: number; y0: number } | null = null;
    const base = genRoomsBase(id, kind, seed, w, h, (g, st, rr) => {
      const x0 = 1 + rr.int(w - 13);
      const y0 = 1 + rr.int(h - 7);
      for (let y = 0; y < 5; y++) for (let x = 0; x < 8; x++) carve(g, w, x0 + x, y0 + y);
      carve(g, w, x0 + 8, y0 + 2);
      carve(g, w, x0 + 9, y0 + 2);
      mirror = { x0, y0 };
      const prot = new Set<number>();
      for (let y = y0 - 1; y <= y0 + 5; y++) for (let x = x0 + 8; x <= x0 + 10; x++) prot.add(y * w + x);
      void st;
      return { rooms: [{ x: x0, y: y0, w: 8, h: 5 }], prot };
    });
    s = base.s;
    decorateCrypt(s, base.r, base.rooms, mirror);
  } else {
    const [w, h] = CONFIG.dungeon.sizes.crystal;
    const base = genRoomsBase(id, kind, seed, w, h);
    s = base.s;
    decorateCrystal(s, base.r);
  }
  return finalizeIds(s);
}
/** mk() usa ids provisórios; renumeração estável preserva ligações (os ids provisórios já eram únicos e crescentes). */
function finalizeIds(s: DunSite): DunSite {
  clearObjCache(s);
  return s;
}

/** Cria o labirinto corrompido pedido pelo jogador. */
export const genMazeSite = (id: string, seed: number, n: number) => genDungeon(id, 'maze', seed, n);

/** Reposiciona o tesouro e reinicia mecanismos mantendo a topologia (reutilização). */
export function reuseMaze(s: DunSite): boolean {
  const r = new Rng(mix(s.seed, 0x7200 + s.reuse + 1));
  const d = bfs(s, s.entry);
  const safe = s.mino?.home ? patrolSafeDistances(s, s.mino.home) : null;
  if (s.mino?.home && !safe) return false;
  const prev = s.objs.find((o) => o.kind === 'chest');
  const cand: [number, number][] = [];
  for (let y = 1; y < s.h - 1; y++)
    for (let x = 1; x < s.w - 1; x++) {
      if (
        terrAt(s, x, y) !== 'stone' ||
        d[y * s.w + x]! < Math.max(4, s.size) ||
        (x === s.entry[0] && y === s.entry[1])
      )
        continue;
      if (prev && prev.x === x && prev.y === y) continue;
      if (objsAt(s, x, y).length) continue;
      if (safe && safe[y * s.w + x]! < 0) continue;
      cand.push([x, y]);
    }
  if (!cand.length || !prev) return false;
  // prefere becos e cantos distantes: ordena por distância e escolhe entre o terço mais longe, de forma determinística
  cand.sort((a, b) => d[b[1] * s.w + b[0]]! - d[a[1] * s.w + a[0]]! || a[0] - b[0] || a[1] - b[1]);
  const top = cand.slice(0, Math.max(1, Math.floor(cand.length / 3)));
  const t = top[r.int(top.length)]!;
  prev.x = t[0];
  prev.y = t[1];
  prev.s = 0;
  clearObjCache(s);
  for (const o of s.objs)
    if (o.kind === 'gate' && o.sub === 'timed') o.p['offset'] = r.int(o.p['period'] ?? 1);
  return true;
}

// ---------- validação ----------
export interface Validation {
  ok: boolean;
  reason?: string;
}
/**
 * Busca de estados (apenas no motor): (x, y, chaves, runas tocadas, espelhos tocados, placas pisadas).
 * Portas só abrem com a chave; portões de circuito/espelho abrem quando todos os elementos do grupo foram alcançados;
 * portões de placas seguem a paridade; portais são arestas; lava e piso desmoronável são evitados; temporizados são transponíveis.
 */
/** Células atingidas por uma armadilha (área de efeito). */
export function trapCells(s: DunSite, o: DunObj): [number, number][] {
  const out: [number, number][] = [];
  if (o.sub === 'spikes') return [[o.x, o.y]];
  if (o.sub === 'rune') {
    const r = o.p['rad'] ?? 1;
    out.push([o.x, o.y]);
    for (let i = 1; i <= r; i++)
      for (const [dx, dy] of DIR4)
        if (inb(s, o.x + dx * i, o.y + dy * i) && terrAt(s, o.x + dx * i, o.y + dy * i) !== 'wall')
          out.push([o.x + dx * i, o.y + dy * i]);
    return out;
  }
  const [dx, dy] = DIR4[o.p['dir'] ?? 0]!;
  const n = o.sub === 'fire' ? (o.p['len'] ?? 3) : (o.p['range'] ?? 6);
  out.push([o.x, o.y]);
  for (let i = 1; i <= n; i++) {
    const x = o.x + dx * i;
    const y = o.y + dy * i;
    if (!inb(s, x, y) || terrAt(s, x, y) === 'wall') break;
    out.push([x, y]);
  }
  return out;
}

export function validate(s: DunSite): Validation {
  const bad = (reason: string): Validation => ({ ok: false, reason });
  if (!inb(s, s.entry[0], s.entry[1]) || terrAt(s, s.entry[0], s.entry[1]) === 'wall')
    return bad('entrada inválida');
  if (!inb(s, s.exit[0], s.exit[1]) || terrAt(s, s.exit[0], s.exit[1]) === 'wall')
    return bad('saída inválida');
  if (s.terr.length !== s.w * s.h) return bad('terreno com tamanho errado');
  if (s.kind !== 'maze') {
    const dd = bfs(s, s.entry)[s.exit[1] * s.w + s.exit[0]]!;
    if (dd < 12) return bad('saída perto demais da entrada');
  }
  for (const o of s.objs) {
    if (!inb(s, o.x, o.y) || terrAt(s, o.x, o.y) === 'wall') return bad(`objeto ${o.id} em parede`);
    if (!OBJ_KINDS.includes(o.kind)) return bad('tipo de objeto');
  }
  const ids = new Set(s.objs.map((o) => o.id));
  if (ids.size !== s.objs.length) return bad('ids duplicados');
  for (const o of s.objs) for (const l of o.l ?? []) if (!ids.has(l)) return bad('ligação inválida');
  for (const x of [s.mino]) if (x && terrAt(s, x.x, x.y) === 'wall') return bad('criatura em parede');
  if (s.mino?.home) {
    const chest = s.objs.find((o) => o.kind === 'chest');
    const safe = patrolSafeDistances(s, s.mino.home);
    if (!chest || !safe || safe[chest.y * s.w + chest.x]! < 0) return bad('rota de evasão bloqueada');
  }
  // a entrada é o ponto seguro de chegada: nenhuma área de armadilha pode cobri-la
  for (const o of s.objs)
    if (
      o.kind === 'trap' &&
      o.sub !== 'crumble' &&
      trapCells(s, o).some(([x, y]) => x === s.entry[0] && y === s.entry[1])
    )
      return bad('armadilha cobre a entrada');
  // mapeamentos
  const keys = [
    ...new Set(s.objs.filter((o) => o.kind === 'door' && (o.p['lock'] ?? 0) > 0).map((o) => o.p['lock']!)),
  ];
  const runes = s.objs.filter((o) => o.kind === 'rune');
  const mirrorsAll = s.objs.filter((o) => o.kind === 'mirror');
  const plates = s.objs.filter((o) => o.kind === 'plate');
  if (keys.length > 3 || runes.length > 8 || plates.length > 5) return bad('mecanismos demais');
  const keyBit = new Map(keys.map((k, i) => [k, i]));
  const runeBit = new Map(runes.map((o, i) => [o.id, i]));
  const plateBit = new Map(plates.map((o, i) => [o.id, i]));
  const groups = [...new Set(mirrorsAll.map((o) => o.p['group']!))];
  // espelhos: o grupo precisa ser resolúvel por alguma combinação de ângulos
  const mirrorSolvable = new Map<number, boolean>();
  for (const g of groups) {
    const ms = mirrorsAll.filter((o) => o.p['group'] === g);
    const save = ms.map((m) => m.s);
    let ok = false;
    for (let mask = 0; mask < 1 << ms.length && !ok; mask++) {
      ms.forEach((m, i) => (m.s = (mask >> i) & 1));
      ok = beamPath(s, g).hit;
    }
    ms.forEach((m, i) => (m.s = save[i]!));
    mirrorSolvable.set(g, ok);
    if (!ok) return bad(`espelhos do grupo ${g} sem solução`);
  }
  const mirrorBit = new Map(groups.map((g, i) => [g, i]));
  const solvedOf = (o: DunObj, rm: number, mm: number): boolean => {
    // portão controlado por puzzle?
    const circuit = runes.filter((r) => r.l?.includes(o.id));
    if (circuit.length) return circuit.every((r) => rm & (1 << runeBit.get(r.id)!));
    const rec = s.objs.find((q) => q.kind === 'receiver' && q.l?.includes(o.id));
    if (rec) {
      const g = rec.p['group']!;
      return !!mirrorSolvable.get(g) && !!(mm & (1 << mirrorBit.get(g)!));
    }
    return false;
  };
  const gateControlledByPlate = (o: DunObj) => plates.some((p) => p.l?.includes(o.id));
  const bitsPlate = plates.length;
  const W = s.w;
  const startPortalPartner = new Map<number, number>();
  for (const o of s.objs)
    if (o.kind === 'portal' && o.l?.[0] !== undefined && o.s === 0)
      startPortalPartner.set(o.y * W + o.x, o.l[0]);
  const objById2 = new Map(s.objs.map((o) => [o.id, o]));
  const blockedAt = (
    x: number,
    y: number,
    key: number,
    rm: number,
    mm: number,
    pm: number,
    dx: number,
    dy: number,
  ): boolean => {
    if (!inb(s, x, y)) return true;
    const t = terrAt(s, x, y);
    if (t === 'wall' || t === 'lava') return true;
    const os = objsAt(s, x, y);
    if (t === 'bridge' && !os.some((o) => o.kind === 'gate' && gateOpen(o, rm, mm, pm))) return true;
    for (const o of os) {
      if (o.kind === 'door') {
        const lock = o.p['lock'] ?? 0;
        if (o.s !== 1 && lock > 0 && !(key & (1 << keyBit.get(lock)!))) return true;
        if (o.s !== 1 && lock === 0) {
          /* porta comum: abre com interact */
        }
        if (o.p['one'] === 1) {
          const [ox, oy] = DIR4[o.p['dir'] ?? 0]!;
          if (ox !== dx || oy !== dy) return true;
        }
      } else if (o.kind === 'gate') {
        if (!gateOpen(o, rm, mm, pm)) return true;
      } else if (o.kind === 'trap' && o.sub === 'crumble') return true;
    }
    return false;
  };
  const gateOpen = (o: DunObj, rm: number, mm: number, pm: number): boolean => {
    if (o.sub === 'timed') return true;
    if (gateControlledByPlate(o)) {
      let par = o.s;
      for (const p of plates) if (p.l?.includes(o.id) && pm & (1 << plateBit.get(p.id)!)) par ^= 1;
      return par === 1;
    }
    if (o.s === 1) return true;
    return solvedOf(o, rm, mm);
  };
  const adjTouch = (x: number, y: number, key: number, rm: number, mm: number) => {
    for (const [dx, dy] of [[0, 0], ...DIR4] as [number, number][]) {
      for (const o of objsAt(s, x + dx, y + dy)) {
        if (o.kind === 'key' && keyBit.has(o.p['color']!)) key |= 1 << keyBit.get(o.p['color']!)!;
        else if (o.kind === 'rune') rm |= 1 << runeBit.get(o.id)!;
        else if (o.kind === 'mirror') mm |= 1 << mirrorBit.get(o.p['group']!)!;
      }
    }
    return [key, rm, mm] as const;
  };
  const enc = (x: number, y: number, key: number, rm: number, mm: number, pm: number) =>
    (((((y * W + x) * 8 + key) * 256 + rm) * 8 + mm) * 32 + pm) >>> 0;
  void bitsPlate;
  const seenS = new Set<number>();
  const q: [number, number, number, number, number, number][] = [];
  const touchedChests = new Set<number>();
  let exitOk = false;
  const [k0, r0, m0] = adjTouch(s.entry[0], s.entry[1], 0, 0, 0);
  q.push([s.entry[0], s.entry[1], k0, r0, m0, 0]);
  seenS.add(enc(s.entry[0], s.entry[1], k0, r0, m0, 0));
  const mazeKind = s.kind === 'maze';
  for (let i = 0; i < q.length; i++) {
    if (q.length > 600000) return bad('espaço de estados grande demais');
    const [x, y, key, rm, mm, pm] = q[i]!;
    if (x === s.exit[0] && y === s.exit[1]) exitOk = true;
    for (const o of objsAt(s, x, y)) void o;
    for (const [dx, dy] of [[0, 0], ...DIR4] as [number, number][])
      for (const o of objsAt(s, x + dx, y + dy)) if (o.kind === 'chest') touchedChests.add(o.id);
    const push = (nx: number, ny: number, k2: number, r2: number, m2: number, p2: number) => {
      const [k3, r3, m3] = adjTouch(nx, ny, k2, r2, m2);
      const e = enc(nx, ny, k3, r3, m3, p2);
      if (seenS.has(e)) return;
      seenS.add(e);
      q.push([nx, ny, k3, r3, m3, p2]);
    };
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIR4[d]!;
      if (blockedAt(x + dx, y + dy, key, rm, mm, pm, dx, dy)) continue;
      let cx = x + dx;
      let cy = y + dy;
      let slid = 0;
      while (terrAt(s, cx, cy) === 'ice' && slid < CONFIG.dungeon.maxSlide) {
        if (blockedAt(cx + dx, cy + dy, key, rm, mm, pm, dx, dy)) break;
        cx += dx;
        cy += dy;
        slid++;
      }
      let p2 = pm;
      for (const o of objsAt(s, cx, cy)) if (o.kind === 'plate') p2 ^= 1 << plateBit.get(o.id)!;
      push(cx, cy, key, rm, mm, p2);
    }
    const pp = startPortalPartner.get(y * W + x);
    if (pp !== undefined) {
      const po = objById2.get(pp);
      if (po && po.s === 0) push(po.x, po.y, key, rm, mm, pm);
    }
  }
  if (!mazeKind && !exitOk) return bad('saída inalcançável');
  for (const c of s.objs.filter((o) => o.kind === 'chest'))
    if (!touchedChests.has(c.id)) return bad(`tesouro ${c.id} inalcançável`);
  for (const k of s.objs.filter((o) => o.kind === 'key')) {
    let got = false;
    for (const st of q) {
      if (Math.abs(st[0]! - k.x) + Math.abs(st[1]! - k.y) <= 1) {
        got = true;
        break;
      }
    }
    if (!got) return bad(`chave ${k.id} inalcançável`);
  }
  for (const p of plates) {
    if (![...q].some((st) => st[0] === p.x && st[1] === p.y)) return bad(`placa ${p.id} inalcançável`);
  }
  return { ok: true };
}

/** Gera com limite de tentativas; falhando, devolve erro seguro (nunca fica em laço). */
export function generateValid(
  id: string,
  kind: DunKind,
  seed: number,
  size = 0,
): { site: DunSite | null; tries: number; error?: string } {
  let last = '';
  for (let i = 0; i < CONFIG.dungeon.genTries; i++) {
    const s = genDungeon(id, kind, i === 0 ? seed : mix(seed, i), size);
    s.seed = seed >>> 0;
    // remove piso desmoronável que torne algo inalcançável
    let v = validate(s);
    if (!v.ok && s.objs.some((o) => o.kind === 'trap' && o.sub === 'crumble')) {
      s.objs = s.objs.filter((o) => !(o.kind === 'trap' && o.sub === 'crumble'));
      clearObjCache(s);
      v = validate(s);
    }
    if (v.ok) return { site: s, tries: i + 1 };
    last = v.reason ?? 'inválida';
  }
  return { site: null, tries: CONFIG.dungeon.genTries, error: last };
}

export const siteKey = (s: DunSite) => cellKey(s, 0, 0);
