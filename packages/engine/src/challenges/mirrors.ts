import {
  ChallengeError,
  en,
  int,
  tup,
  VEC,
  xy,
  type Dir,
  type Difficulty,
  type Plain,
  type Rules,
} from './core';

/* Câmara dos Espelhos avançada. O motor simula o feixe (a renderização só desenha o resultado):
 * fila de raios, conjunto de estados (x, y, direção, cor) já vistos e teto de passos — nenhum
 * feixe circula para sempre. '/' reflete Leste→Norte; '\' reflete Leste→Sul. Divisor: segue reto
 * e também reflete como '/'. Filtro: luz branca vira a cor do filtro; outra cor é bloqueada. */

type Color = 'white' | 'red' | 'blue';
interface Emitter {
  x: number;
  y: number;
  dir: Dir;
  color: Color;
}
interface Receiver {
  id: number;
  x: number;
  y: number;
  color: Color | null;
}
export interface MirrorLevel {
  w: number;
  h: number;
  emitters: Emitter[];
  mirrors: [number, number, 0 | 1][];
  receivers: [number, number, Color | null][];
  walls?: [number, number][];
  splitters?: [number, number][];
  filters?: [number, number, Color][];
}

export const MIRROR_LEVELS: Record<Difficulty, MirrorLevel[]> = {
  apprentice: [
    {
      w: 5,
      h: 5,
      emitters: [{ x: 0, y: 2, dir: 'East', color: 'white' }],
      mirrors: [[2, 2, 1]],
      receivers: [[2, 0, null]],
    },
    {
      w: 6,
      h: 6,
      emitters: [{ x: 0, y: 0, dir: 'East', color: 'white' }],
      mirrors: [
        [4, 0, 0],
        [4, 4, 1],
        [2, 2, 0],
      ],
      receivers: [[0, 4, null]],
    },
  ],
  expert: [
    {
      w: 7,
      h: 7,
      emitters: [{ x: 0, y: 3, dir: 'East', color: 'white' }],
      mirrors: [
        [5, 3, 0],
        [3, 1, 0],
        [1, 5, 0],
      ],
      splitters: [[3, 3]],
      filters: [[2, 1, 'red']],
      receivers: [
        [5, 6, null],
        [0, 1, 'red'],
      ],
      walls: [[5, 0]],
    },
    {
      w: 7,
      h: 5,
      emitters: [{ x: 0, y: 0, dir: 'East', color: 'white' }],
      mirrors: [
        [3, 0, 0],
        [3, 4, 1],
        [6, 2, 0],
        [1, 2, 1],
      ],
      receivers: [[0, 4, null]],
      walls: [[5, 0]],
    },
  ],
  master: [
    {
      w: 9,
      h: 9,
      emitters: [
        { x: 0, y: 1, dir: 'East', color: 'red' },
        { x: 8, y: 7, dir: 'West', color: 'blue' },
      ],
      mirrors: [
        [4, 1, 0],
        [4, 4, 1],
        [4, 7, 0],
        [1, 4, 1],
        [7, 4, 1],
      ],
      receivers: [
        [1, 8, 'red'],
        [7, 0, 'blue'],
      ],
      walls: [
        [0, 4],
        [8, 4],
      ],
    },
    {
      w: 8,
      h: 8,
      emitters: [{ x: 7, y: 0, dir: 'West', color: 'white' }],
      mirrors: [
        [1, 0, 1],
        [1, 5, 0],
        [6, 5, 1],
        [4, 3, 0],
        [2, 6, 0],
        [5, 7, 1],
      ],
      splitters: [[4, 0]],
      filters: [[3, 5, 'red']],
      receivers: [
        [6, 1, 'red'],
        [7, 3, null],
      ],
    },
  ],
};

export interface MirrorsGame {
  w: number;
  h: number;
  emitters: Emitter[];
  /** orientação atual de cada espelho (id = índice + 1) */
  mirrors: { x: number; y: number; o: 0 | 1 }[];
  receivers: Receiver[];
  walls: [number, number][];
  splitters: [number, number][];
  filters: [number, number, Color][];
  rotations: number;
  /** Orbe da Ressonância: girar um espelho também gira os ligados a ele */
  links: number[][] | null;
  budget: number | null;
  lit: Color[][];
}

const REFLECT: Record<0 | 1, Record<Dir, Dir>> = {
  0: { East: 'North', North: 'East', West: 'South', South: 'West' },
  1: { East: 'South', South: 'East', West: 'North', North: 'West' },
};

/** Simulação autoritativa: para cada receptor, as cores que chegam nele. */
export function traceBeams(
  g: Omit<MirrorsGame, 'lit'>,
  segment?: (from: [number, number], to: [number, number], color: Color) => void,
): Color[][] {
  const at = new Map<string, { kind: string; i: number }>();
  g.mirrors.forEach((m, i) => at.set(`${m.x},${m.y}`, { kind: 'm', i }));
  g.receivers.forEach((r, i) => at.set(`${r.x},${r.y}`, { kind: 'r', i }));
  g.walls.forEach(([x, y]) => at.set(`${x},${y}`, { kind: 'w', i: 0 }));
  g.splitters.forEach(([x, y]) => at.set(`${x},${y}`, { kind: 's', i: 0 }));
  g.filters.forEach(([x, y], i) => at.set(`${x},${y}`, { kind: 'f', i }));
  const lit: Color[][] = g.receivers.map(() => []);
  const seen = new Set<string>();
  const q: [number, number, Dir, Color][] = g.emitters.map((e) => [e.x, e.y, e.dir, e.color]);
  let steps = 0;
  while (q.length && steps++ < g.w * g.h * 16) {
    const [x0, y0, d, c] = q.shift()!;
    let x = x0 + VEC[d][0];
    let y = y0 + VEC[d][1];
    let dir = d;
    let col = c;
    let from: [number, number] = [x0, y0];
    for (;;) {
      if (x < 0 || y < 0 || x >= g.w || y >= g.h) break;
      const k = `${x},${y},${dir},${col}`;
      if (seen.has(k)) break; // estado repetido: ciclo de feixe
      seen.add(k);
      const o = at.get(`${x},${y}`);
      if (o?.kind === 'w') break;
      if (segment) {
        const to: [number, number] = [x, y];
        segment(from, to, col);
        from = to;
      }
      if (o?.kind === 'r') {
        if (!lit[o.i]!.includes(col)) lit[o.i]!.push(col);
        break;
      }
      if (o?.kind === 'm') dir = REFLECT[g.mirrors[o.i]!.o][dir];
      if (o?.kind === 's') q.push([x, y, REFLECT[0][dir], col]);
      if (o?.kind === 'f') {
        const fc = g.filters[o.i]![2];
        if (col !== 'white' && col !== fc) break;
        col = fc;
      }
      x += VEC[dir][0];
      y += VEC[dir][1];
    }
  }
  return lit;
}

const solvedBy = (g: Omit<MirrorsGame, 'lit'>, lit: Color[][]) =>
  g.receivers.every((r, i) => (r.color ? lit[i]!.includes(r.color) : lit[i]!.length > 0));

/** Ligações da ressonância: espelhos a até 3 células (Chebyshev). */
export const resonanceLinks = (ms: { x: number; y: number }[]) =>
  ms.map((m, i) =>
    ms.flatMap((o, j) => (j !== i && Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y)) <= 3 ? [j] : [])),
  );

function press(g: Omit<MirrorsGame, 'lit'>, i: number) {
  for (const j of [i, ...(g.links?.[i] ?? [])]) g.mirrors[j]!.o = (1 - g.mirrors[j]!.o) as 0 | 1;
}

/** Oráculo interno (2^m combinações de giros, m ≤ 12): menor número de giros, ou null. */
export function solveMirrors(g: Omit<MirrorsGame, 'lit'>): number | null {
  const m = g.mirrors.length;
  let best: number | null = null;
  for (let mask = 0; mask < 1 << m; mask++) {
    const c = structuredClone(g);
    for (let i = 0; i < m; i++) if (mask & (1 << i)) press(c, i);
    if (solvedBy(c, traceBeams(c))) {
      const bits = mask.toString(2).replace(/0/g, '').length;
      if (best === null || bits < best) best = bits;
    }
  }
  return best;
}

export function mirrorsFrom(L: MirrorLevel, artifact: string | null): MirrorsGame {
  const g: MirrorsGame = {
    w: L.w,
    h: L.h,
    emitters: L.emitters,
    mirrors: L.mirrors.map(([x, y, o]) => ({ x, y, o })),
    receivers: L.receivers.map(([x, y, color], i) => ({ id: i + 1, x, y, color })),
    walls: L.walls ?? [],
    splitters: L.splitters ?? [],
    filters: L.filters ?? [],
    rotations: 0,
    links: null,
    budget: null,
    lit: [],
  };
  if (artifact === 'resonance_orb') {
    g.links = resonanceLinks(g.mirrors);
    if (solveMirrors(g) === null)
      throw new ChallengeError(
        'Com o Orbe da Ressonância esta câmara não tem solução. Escolha outra câmara.',
      );
  }
  if (artifact === 'scarcity_relic') g.budget = (solveMirrors(g) ?? 4) + 1;
  g.lit = traceBeams(g);
  return g;
}

const mid = (g: MirrorsGame, name: string, v: Plain | undefined) => int(name, v, 1, g.mirrors.length);
const rid = (g: MirrorsGame, name: string, v: Plain | undefined) => int(name, v, 1, g.receivers.length);

export const mirrorsRules: Rules<MirrorsGame> = {
  kind: 'mirrors',
  levels: {
    apprentice: MIRROR_LEVELS.apprentice.map((L, i) => ({
      label: `Sala ${i + 1} · ${L.mirrors.length} espelhos`,
    })),
    expert: MIRROR_LEVELS.expert.map((L, i) => ({ label: `Sala ${i + 3} · ${L.mirrors.length} espelhos` })),
    master: MIRROR_LEVELS.master.map((L, i) => ({ label: `Sala ${i + 5} · ${L.mirrors.length} espelhos` })),
  },
  create: (d, level, _seed, artifact) =>
    mirrorsFrom(structuredClone(MIRROR_LEVELS[d][level - 1] ?? MIRROR_LEVELS[d][0]!), artifact),
  status: (g) => (solvedBy(g, g.lit) ? 'VICTORY' : g.budget !== null && g.budget <= 0 ? 'DEFEAT' : 'ACTIVE'),
  score: (g) => Math.max(0, 500 - g.rotations * 20),
  reason: (g) => (g.budget !== null && g.budget <= 0 ? 'Giros da Relíquia da Escassez esgotados.' : ''),
  view: (g) => ({
    w: g.w,
    h: g.h,
    emitters: g.emitters,
    mirrors: g.mirrors,
    receivers: g.receivers.map((r, i) => ({ ...r, lit: g.lit[i] })),
    walls: g.walls,
    splitters: g.splitters,
    filters: g.filters,
    rotations: g.rotations,
    links: g.links,
    rays: beamSegments(g),
  }),
  api: {
    get_mirrors: { arity: [0, 0], cost: 'sense', fn: (g) => g.mirrors.map((_, i) => i + 1) },
    get_mirror_position: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => {
        const m = g.mirrors[mid(g, 'get_mirror_position', a[0]) - 1]!;
        return xy(m.x, m.y);
      },
    },
    get_mirror_orientation: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => (g.mirrors[mid(g, 'get_mirror_orientation', a[0]) - 1]!.o === 0 ? '/' : '\\'),
    },
    get_resonance_links: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => (g.links?.[mid(g, 'get_resonance_links', a[0]) - 1] ?? []).map((j) => j + 1),
    },
    get_emitters: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => g.emitters.map((e) => tup(e.x, e.y, en('Direction', e.dir), e.color)),
    },
    get_receivers: { arity: [0, 0], cost: 'sense', fn: (g) => g.receivers.map((r) => r.id) },
    get_receiver_position: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => {
        const r = g.receivers[rid(g, 'get_receiver_position', a[0]) - 1]!;
        return xy(r.x, r.y);
      },
    },
    get_receiver_color: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => g.receivers[rid(g, 'get_receiver_color', a[0]) - 1]!.color,
    },
    get_receiver_state: {
      arity: [1, 1],
      cost: 'sense',
      fn(g, a) {
        const i = rid(g, 'get_receiver_state', a[0]) - 1;
        const r = g.receivers[i]!;
        const got = g.lit[i]!;
        return r.color ? got.includes(r.color) : got.length > 0;
      },
    },
    get_obstacles: { arity: [0, 0], cost: 'sense', fn: (g) => g.walls.map(([x, y]) => xy(x, y)) },
    get_splitters: { arity: [0, 0], cost: 'sense', fn: (g) => g.splitters.map(([x, y]) => xy(x, y)) },
    get_filters: { arity: [0, 0], cost: 'sense', fn: (g) => g.filters.map(([x, y, c]) => tup(x, y, c)) },
    rotate_mirror: {
      arity: [1, 1],
      cost: 'action',
      acts: true,
      fn(g, a) {
        const i = mid(g, 'rotate_mirror', a[0]) - 1;
        if (g.budget !== null) g.budget--;
        g.rotations++;
        press(g, i);
        g.lit = traceBeams(g);
        return g.mirrors[i]!.o === 0 ? '/' : '\\';
      },
    },
  },
};

function beamSegments(g: MirrorsGame) {
  const segments: { from: [number, number]; to: [number, number]; color: Color }[] = [];
  traceBeams(g, (from, to, color) => segments.push({ from, to, color }));
  return segments;
}
