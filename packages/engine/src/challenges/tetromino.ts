import { ChallengeError, dirArg, en, rngFrom, shuffle, tup, xy, type Plain, type Rules } from './core';

/* Forja dos Tetraminós. Gravidade por ticks simulados (nunca por FPS): a cada `gravity` ticks a
 * peça desce 1; se não puder, trava. Rotação horária dentro da caixa da peça, sem "chutes": se a
 * posição girada colidir, rotate_piece() devolve False e nada muda. Sorteio em sacos de 7. */

export const PIECES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'] as const;
export type PieceId = (typeof PIECES)[number];
const BASE: Record<PieceId, { n: number; cells: [number, number][] }> = {
  I: {
    n: 4,
    cells: [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
  },
  O: {
    n: 2,
    cells: [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ],
  },
  T: {
    n: 3,
    cells: [
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
  S: {
    n: 3,
    cells: [
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
    ],
  },
  Z: {
    n: 3,
    cells: [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1],
    ],
  },
  J: {
    n: 3,
    cells: [
      [0, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
  L: {
    n: 3,
    cells: [
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
};
/** células da peça na rotação r (0–3), relativas ao canto da caixa */
export function shape(p: PieceId, r: number): [number, number][] {
  const { n, cells } = BASE[p];
  let c = cells;
  for (let i = 0; i < ((r % 4) + 4) % 4; i++) c = c.map(([x, y]) => [n - 1 - y, x]);
  return c;
}

const LEVELS = {
  apprentice: { w: 6, h: 12, target: 4, gravity: 4000, preview: true, pieces: 40 },
  expert: { w: 8, h: 14, target: 10, gravity: 3000, preview: true, pieces: 80 },
  master: { w: 10, h: 16, target: 20, gravity: 1500, preview: false, pieces: 140 },
} as const;

export interface TetroGame {
  w: number;
  h: number;
  /** linhas de cima para baixo; 0 vazio, 1–7 família que travou ali (só para a cor) */
  grid: number[][];
  piece: PieceId;
  rot: number;
  x: number;
  y: number;
  queue: PieceId[];
  rng: { s: number };
  gravity: number;
  last: number;
  lines: number;
  target: number;
  score: number;
  spawned: number;
  maxPieces: number;
  preview: boolean;
  state: 'ACTIVE' | 'VICTORY' | 'DEFEAT';
  why: string;
}

const fits = (g: TetroGame, p: PieceId, r: number, x: number, y: number) =>
  shape(p, r).every(([cx, cy]) => {
    const X = x + cx;
    const Y = y + cy;
    return X >= 0 && X < g.w && Y >= 0 && Y < g.h && g.grid[Y]![X] === 0;
  });

function refill(g: TetroGame) {
  while (g.queue.length < 2) g.queue.push(...shuffle(g.rng, [...PIECES]));
}

function spawn(g: TetroGame) {
  refill(g);
  g.piece = g.queue.shift()!;
  g.rot = 0;
  g.x = Math.floor((g.w - BASE[g.piece].n) / 2);
  g.y = 0;
  g.spawned++;
  if (g.spawned > g.maxPieces) {
    g.state = 'DEFEAT';
    g.why = `As ${g.maxPieces} peças da forja acabaram antes de ${g.target} linhas.`;
  } else if (!fits(g, g.piece, 0, g.x, 0)) {
    g.state = 'DEFEAT';
    g.why = 'Sem espaço para a nova peça.';
  }
}

/** trava a peça, limpa linhas completas e cria a próxima; devolve quantas linhas saíram */
function lock(g: TetroGame): number {
  const id = PIECES.indexOf(g.piece) + 1;
  for (const [cx, cy] of shape(g.piece, g.rot)) g.grid[g.y + cy]![g.x + cx] = id;
  const keep = g.grid.filter((row) => row.some((c) => c === 0));
  const k = g.h - keep.length;
  g.grid = [...Array.from({ length: k }, () => Array<number>(g.w).fill(0)), ...keep];
  g.lines += k;
  g.score += [0, 100, 300, 500, 800][k]!;
  if (g.lines >= g.target) {
    g.state = 'VICTORY';
    g.why = `${g.lines} linhas forjadas.`;
  } else spawn(g);
  return k;
}

function gravityStep(g: TetroGame) {
  if (fits(g, g.piece, g.rot, g.x, g.y + 1)) g.y++;
  else lock(g);
}

export const tetrominoRules: Rules<TetroGame> = {
  kind: 'tetromino',
  levels: {
    apprentice: [{ label: '6×12 · 4 linhas' }],
    expert: [{ label: '8×14 · 10 linhas' }],
    master: [{ label: '10×16 · 20 linhas, sem prévia' }],
  },
  create(d, _level, seed) {
    const L = LEVELS[d];
    const g: TetroGame = {
      w: L.w,
      h: L.h,
      grid: Array.from({ length: L.h }, () => Array<number>(L.w).fill(0)),
      piece: 'I',
      rot: 0,
      x: 0,
      y: 0,
      queue: [],
      rng: rngFrom(seed),
      gravity: L.gravity,
      last: -1,
      lines: 0,
      target: L.target,
      score: 0,
      spawned: 0,
      maxPieces: L.pieces,
      preview: L.preview,
      state: 'ACTIVE',
      why: '',
    };
    spawn(g);
    return g;
  },
  catchUp(g, tick) {
    if (g.last < 0) g.last = tick; // primeira observação: a gravidade conta a partir da entrada
    while (g.state === 'ACTIVE' && tick - g.last >= g.gravity) {
      g.last += g.gravity;
      gravityStep(g);
    }
  },
  due: (g) => g.last + g.gravity,
  status: (g) => g.state,
  score: (g) => g.score,
  reason: (g) => g.why,
  view: (g) => ({
    w: g.w,
    h: g.h,
    grid: g.grid,
    piece: g.piece,
    cells: shape(g.piece, g.rot).map(([x, y]) => [g.x + x, g.y + y]),
    next: g.preview ? g.queue[0] : null,
    lines: g.lines,
    target: g.target,
    score: g.score,
  }),
  api: {
    get_board: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => g.grid.map((r) => r.map((c) => (c ? 1 : 0))) as Plain,
    },
    get_current_piece: { arity: [0, 0], cost: 'sense', fn: (g) => en('Piece', g.piece) },
    get_next_piece: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => (g.preview ? en('Piece', g.queue[0]!) : null),
    },
    get_piece_position: { arity: [0, 0], cost: 'sense', fn: (g) => xy(g.x, g.y) },
    get_piece_rotation: { arity: [0, 0], cost: 'sense', fn: (g) => g.rot },
    get_piece_cells: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => shape(g.piece, g.rot).map(([x, y]) => xy(g.x + x, g.y + y)),
    },
    get_piece_shape: {
      arity: [1, 2],
      cost: 'sense',
      fn(_g, a) {
        const p = a[0];
        if (typeof p !== 'string' || !(PIECES as readonly string[]).includes(p))
          throw new ChallengeError('get_piece_shape() espera uma peça, como Piece.T.');
        const r = a.length > 1 ? a[1] : 0;
        if (typeof r !== 'number' || !Number.isInteger(r))
          throw new ChallengeError('A rotação deve ser um inteiro.');
        return shape(p as PieceId, r).map(([x, y]) => tup(x, y));
      },
    },
    get_lines_cleared: { arity: [0, 0], cost: 'sense', fn: (g) => g.lines },
    rotate_piece: {
      arity: [0, 0],
      cost: 'action',
      acts: true,
      fn(g) {
        if (g.state !== 'ACTIVE') return false;
        const r = (g.rot + 1) % 4;
        if (!fits(g, g.piece, r, g.x, g.y)) return false;
        g.rot = r;
        return true;
      },
    },
    move_piece: {
      arity: [1, 1],
      cost: 'action',
      acts: true,
      fn(g, a) {
        const d = dirArg('move_piece', a[0]);
        if (d === 'North')
          throw new ChallengeError('move_piece() aceita West, East ou South: peças não sobem.');
        if (g.state !== 'ACTIVE') return false;
        const dx = d === 'West' ? -1 : d === 'East' ? 1 : 0;
        const dy = d === 'South' ? 1 : 0;
        if (!fits(g, g.piece, g.rot, g.x + dx, g.y + dy)) return false;
        g.x += dx;
        g.y += dy;
        return true;
      },
    },
    drop_piece: {
      arity: [0, 0],
      cost: 'action',
      acts: true,
      fn(g) {
        if (g.state !== 'ACTIVE') return 0;
        while (fits(g, g.piece, g.rot, g.x, g.y + 1)) g.y++;
        return lock(g);
      },
    },
  },
};
