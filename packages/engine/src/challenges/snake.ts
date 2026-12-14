import {
  ChallengeError,
  dirArg,
  en,
  randInt,
  rngFrom,
  transformDir,
  VEC,
  xy,
  type Dir,
  type Rules,
} from './core';

/* Serpente Ancestral. Tabuleiro sem bordas circulares. Ordem de um movimento (documentada em
 * docs/challenges-11.md): 1 valida a direção, 2 calcula a nova cabeça, 3 decide se come o orbe,
 * 4 decide se a cauda anda (só quando não come), 5 verifica colisão (paredes e corpo, ignorando a
 * cauda que sai neste mesmo movimento), 6 atualiza o corpo, 7 atualiza a pontuação/orbe. */

export interface SnakeGame {
  w: number;
  h: number;
  /** cabeça primeiro */
  body: [number, number][];
  dir: Dir;
  orb: [number, number] | null;
  rng: { s: number };
  moves: number;
  state: 'ACTIVE' | 'VICTORY' | 'DEFEAT';
  why: string;
  /** Relíquia da Escassez: movimentos restantes (null = sem limite) */
  budget: number | null;
}

const SIZES = { apprentice: [4, 6], expert: [8, 12], master: [16] } as const;

function placeOrb(g: SnakeGame) {
  const occ = new Set(g.body.map(([x, y]) => y * g.w + x));
  const free = g.w * g.h - occ.size;
  if (free === 0) {
    g.orb = null;
    g.state = 'VICTORY';
    g.why = 'Tabuleiro preenchido.';
    return;
  }
  // sorteia o k-ésimo livre: termina sempre (não "tenta de novo" indefinidamente)
  let k = randInt(g.rng, free);
  for (let i = 0; i < g.w * g.h; i++) {
    if (occ.has(i)) continue;
    if (k-- === 0) {
      g.orb = [i % g.w, Math.floor(i / g.w)];
      return;
    }
  }
}

/** Passos 1–5: devolve a nova cabeça e se come, ou o motivo da colisão. */
function plan(
  g: SnakeGame,
  d: Dir,
): { ok: true; head: [number, number]; eat: boolean } | { ok: false; why: string } {
  const [hx, hy] = g.body[0]!;
  const [dx, dy] = VEC[d];
  const nx = hx + dx;
  const ny = hy + dy;
  if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h)
    return { ok: false, why: `Bateu na parede em (${nx}, ${ny}).` };
  const eat = !!g.orb && g.orb[0] === nx && g.orb[1] === ny;
  const last = g.body.length - 1;
  for (let i = 0; i <= last; i++) {
    if (i === last && !eat) break; // a cauda sai neste movimento: a célula fica livre
    const [bx, by] = g.body[i]!;
    if (bx === nx && by === ny) return { ok: false, why: `Colidiu com o próprio corpo em (${nx}, ${ny}).` };
  }
  return { ok: true, head: [nx, ny], eat };
}

export const snakeRules: Rules<SnakeGame> = {
  kind: 'snake',
  levels: {
    apprentice: SIZES.apprentice.map((n) => ({ label: `${n}×${n}` })),
    expert: SIZES.expert.map((n) => ({ label: `${n}×${n}` })),
    master: SIZES.master.map((n) => ({ label: `${n}×${n}` })),
  },
  create(d, level, seed, artifact) {
    const n = SIZES[d][level - 1] ?? SIZES[d][0];
    const g: SnakeGame = {
      w: n,
      h: n,
      body: [[0, 0]],
      dir: 'East',
      orb: null,
      rng: rngFrom(seed),
      moves: 0,
      state: 'ACTIVE',
      why: '',
      budget: artifact === 'scarcity_relic' ? n * n * 6 : null,
    };
    placeOrb(g);
    return g;
  },
  status: (g) => g.state,
  score: (g) => g.body.length,
  reason: (g) => g.why,
  view: (g) => ({ w: g.w, h: g.h, body: g.body, orb: g.orb, dir: g.dir, moves: g.moves, budget: g.budget }),
  api: {
    get_snake_length: { arity: [0, 0], cost: 'sense', fn: (g) => g.body.length },
    get_snake_head: { arity: [0, 0], cost: 'sense', fn: (g) => xy(...g.body[0]!) },
    get_snake_body: { arity: [0, 0], cost: 'sense', fn: (g) => g.body.map(([x, y]) => xy(x, y)) },
    get_orb_position: { arity: [0, 0], cost: 'sense', fn: (g) => (g.orb ? xy(...g.orb) : null) },
    get_snake_direction: { arity: [0, 0], cost: 'sense', fn: (g) => en('Direction', g.dir) },
    can_move: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a, ctx) =>
        g.state === 'ACTIVE' && plan(g, transformDir(dirArg('can_move', a[0]), ctx.artifact, g.moves)).ok,
    },
    move: {
      arity: [1, 1],
      cost: 'action',
      acts: true,
      fn(g, a, ctx) {
        if (g.state !== 'ACTIVE')
          throw new ChallengeError('A tentativa da Serpente já terminou. Use leave_challenge().');
        const d = transformDir(dirArg('move', a[0]), ctx.artifact, g.moves);
        g.moves++;
        if (g.budget !== null && --g.budget < 0) {
          g.state = 'DEFEAT';
          g.why = 'Movimentos da Relíquia da Escassez esgotados.';
          return false;
        }
        const p = plan(g, d);
        if (!p.ok) {
          g.state = 'DEFEAT';
          g.why = p.why;
          return false;
        }
        g.body.unshift(p.head);
        if (!p.eat) g.body.pop();
        g.dir = d;
        if (p.eat) placeOrb(g);
        return true;
      },
    },
  },
};
