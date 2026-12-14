import { ChallengeError, pointArg, tup, type Difficulty, type Plain, type Rules } from './core';

/* Xadrez Arcano: núcleo próprio. Regras suportadas: movimentos legais de todas as peças, xeque,
 * xeque-mate, afogamento, promoção (padrão dama), roque, en passant, regra dos 50 lances,
 * repetição tripla e material insuficiente (rei contra rei, rei e peça menor contra rei).
 * Coordenadas: x = coluna a..h (0..7), y = fileira 1..8 (0..7). Brancas = jogador. O adversário é
 * determinístico: alfa-beta de profundidade fixa, material + mate, desempate pela ordem dos lances. */

export interface Pos {
  b: string[]; // 64 casas, '.' vazia; maiúsculas brancas
  turn: 'w' | 'b';
  castle: string; // KQkq
  ep: number; // casa de en passant ou -1
  half: number;
  full: number;
}
export interface Move {
  from: number;
  to: number;
  promo?: string;
}

const white = (p: string) => p !== '.' && p === p.toUpperCase();
const colorOf = (p: string): 'w' | 'b' | null => (p === '.' ? null : white(p) ? 'w' : 'b');
const X = (i: number) => i % 8;
const Y = (i: number) => Math.floor(i / 8);
const sq = (x: number, y: number) => (x >= 0 && x < 8 && y >= 0 && y < 8 ? y * 8 + x : -1);

export function fromFen(fen: string): Pos {
  const [rows, turn, castle, ep, half, full] = fen.split(' ');
  const b = Array<string>(64).fill('.');
  rows!.split('/').forEach((r, k) => {
    let x = 0;
    for (const c of r) {
      if (/\d/.test(c)) x += +c;
      else b[(7 - k) * 8 + x++] = c;
    }
  });
  const e = ep && ep !== '-' ? sq(ep.charCodeAt(0) - 97, +ep[1]! - 1) : -1;
  return {
    b,
    turn: turn === 'b' ? 'b' : 'w',
    castle: castle === '-' ? '' : (castle ?? ''),
    ep: e,
    half: +(half ?? 0),
    full: +(full ?? 1),
  };
}
export const posKey = (p: Pos) => `${p.b.join('')}${p.turn}${p.castle}${p.ep}`;

const KN = [
  [1, 2],
  [2, 1],
  [-1, 2],
  [-2, 1],
  [1, -2],
  [2, -1],
  [-1, -2],
  [-2, -1],
];
const KG = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const ROOK = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const BISHOP = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export function attacked(b: string[], target: number, by: 'w' | 'b'): boolean {
  const tx = X(target);
  const ty = Y(target);
  const is = (i: number, kinds: string) =>
    i >= 0 && colorOf(b[i]!) === by && kinds.includes(b[i]!.toUpperCase());
  const dir = by === 'w' ? -1 : 1; // peão branco ataca de baixo
  if (is(sq(tx - 1, ty + dir), 'P') || is(sq(tx + 1, ty + dir), 'P')) return true;
  if (KN.some(([dx, dy]) => is(sq(tx + dx!, ty + dy!), 'N'))) return true;
  if (KG.some(([dx, dy]) => is(sq(tx + dx!, ty + dy!), 'K'))) return true;
  const ray = (dirs: number[][], kinds: string) =>
    dirs.some(([dx, dy]) => {
      for (let k = 1; k < 8; k++) {
        const i = sq(tx + dx! * k, ty + dy! * k);
        if (i < 0) return false;
        if (b[i] !== '.') return is(i, kinds);
      }
      return false;
    });
  return ray(ROOK, 'RQ') || ray(BISHOP, 'BQ');
}

const kingOf = (b: string[], c: 'w' | 'b') => b.indexOf(c === 'w' ? 'K' : 'k');
export const inCheck = (p: Pos, c: 'w' | 'b' = p.turn) =>
  attacked(p.b, kingOf(p.b, c), c === 'w' ? 'b' : 'w');

function pseudo(p: Pos): Move[] {
  const out: Move[] = [];
  const me = p.turn;
  const them = me === 'w' ? 'b' : 'w';
  for (let i = 0; i < 64; i++) {
    const pc = p.b[i]!;
    if (colorOf(pc) !== me) continue;
    const x = X(i);
    const y = Y(i);
    const t = pc.toUpperCase();
    const add = (to: number) => {
      if (to >= 0 && colorOf(p.b[to]!) !== me) out.push({ from: i, to });
    };
    if (t === 'P') {
      const d = me === 'w' ? 1 : -1;
      const last = me === 'w' ? 7 : 0;
      const push = (to: number) => {
        if (Y(to) === last) for (const pr of 'QRBN') out.push({ from: i, to, promo: pr });
        else out.push({ from: i, to });
      };
      const one = sq(x, y + d);
      if (one >= 0 && p.b[one] === '.') {
        push(one);
        const two = sq(x, y + 2 * d);
        if ((me === 'w' ? y === 1 : y === 6) && p.b[two] === '.') out.push({ from: i, to: two });
      }
      for (const dx of [-1, 1]) {
        const c = sq(x + dx, y + d);
        if (c >= 0 && (colorOf(p.b[c]!) === them || c === p.ep)) push(c);
      }
    } else if (t === 'N') KN.forEach(([dx, dy]) => add(sq(x + dx!, y + dy!)));
    else if (t === 'K') {
      KG.forEach(([dx, dy]) => add(sq(x + dx!, y + dy!)));
      const row = me === 'w' ? 0 : 7;
      const [k, q] = me === 'w' ? ['K', 'Q'] : ['k', 'q'];
      if (i === row * 8 + 4 && !inCheck(p, me)) {
        if (
          p.castle.includes(k!) &&
          p.b[row * 8 + 5] === '.' &&
          p.b[row * 8 + 6] === '.' &&
          !attacked(p.b, row * 8 + 5, them)
        )
          out.push({ from: i, to: row * 8 + 6 });
        if (
          p.castle.includes(q!) &&
          p.b[row * 8 + 3] === '.' &&
          p.b[row * 8 + 2] === '.' &&
          p.b[row * 8 + 1] === '.' &&
          !attacked(p.b, row * 8 + 3, them)
        )
          out.push({ from: i, to: row * 8 + 2 });
      }
    } else {
      const dirs = t === 'R' ? ROOK : t === 'B' ? BISHOP : [...ROOK, ...BISHOP];
      for (const [dx, dy] of dirs)
        for (let k = 1; k < 8; k++) {
          const to = sq(x + dx! * k, y + dy! * k);
          if (to < 0) break;
          const c = colorOf(p.b[to]!);
          if (c === me) break;
          out.push({ from: i, to });
          if (c) break;
        }
    }
  }
  return out;
}

export function play(p: Pos, m: Move): Pos {
  const b = [...p.b];
  const pc = b[m.from]!;
  const t = pc.toUpperCase();
  const capture = b[m.to] !== '.' || (t === 'P' && m.to === p.ep);
  if (t === 'P' && m.to === p.ep) b[m.to + (p.turn === 'w' ? -8 : 8)] = '.';
  b[m.to] = m.promo ? (p.turn === 'w' ? m.promo : m.promo.toLowerCase()) : pc;
  b[m.from] = '.';
  if (t === 'K' && Math.abs(m.to - m.from) === 2) {
    const row = Y(m.from) * 8;
    const kside = m.to > m.from;
    b[row + (kside ? 5 : 3)] = b[row + (kside ? 7 : 0)]!;
    b[row + (kside ? 7 : 0)] = '.';
  }
  let castle = p.castle;
  const drop = (s: number, flags: string) => {
    if (m.from === s || m.to === s) castle = castle.replace(new RegExp(`[${flags}]`, 'g'), '');
  };
  drop(4, 'KQ');
  drop(60, 'kq');
  drop(0, 'Q');
  drop(7, 'K');
  drop(56, 'q');
  drop(63, 'k');
  return {
    b,
    turn: p.turn === 'w' ? 'b' : 'w',
    castle,
    ep: t === 'P' && Math.abs(m.to - m.from) === 16 ? (m.to + m.from) / 2 : -1,
    half: t === 'P' || capture ? 0 : p.half + 1,
    full: p.full + (p.turn === 'b' ? 1 : 0),
  };
}

export function legal(p: Pos): Move[] {
  return pseudo(p).filter((m) => !inCheck(play(p, m), p.turn));
}

export function insufficient(b: string[]): boolean {
  const rest = b.filter((c) => c !== '.' && c.toUpperCase() !== 'K');
  return rest.length === 0 || (rest.length === 1 && 'BN'.includes(rest[0]!.toUpperCase()));
}

export type ChessEnd = 'checkmate' | 'stalemate' | 'fifty' | 'repetition' | 'material' | null;
export function ending(p: Pos, seen: string[] = []): ChessEnd {
  if (!legal(p).length) return inCheck(p) ? 'checkmate' : 'stalemate';
  if (p.half >= 100) return 'fifty';
  if (insufficient(p.b)) return 'material';
  const k = posKey(p);
  if (seen.filter((s) => s === k).length >= 3) return 'repetition';
  return null;
}

const VALUE: Record<string, number> = { P: 100, N: 300, B: 320, R: 500, Q: 900, K: 0 };
const material = (b: string[]) =>
  b.reduce((s, c) => (c === '.' ? s : s + (white(c) ? 1 : -1) * VALUE[c.toUpperCase()]!), 0);

/** alfa-beta (negamax): pontuação para o lado a jogar. Mate mais rápido vale mais. */
function search(
  p: Pos,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  budget: { n: number },
): number {
  budget.n--;
  const moves = legal(p);
  if (!moves.length) return inCheck(p) ? -100_000 + ply : 0;
  if (p.half >= 100 || insufficient(p.b)) return 0;
  if (depth === 0 || budget.n <= 0) return (p.turn === 'w' ? 1 : -1) * material(p.b);
  let best = -Infinity;
  for (const m of moves) {
    const v = -search(play(p, m), depth - 1, -beta, -alpha, ply + 1, budget);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}
export function bestReply(p: Pos, depth: number): Move | null {
  const moves = legal(p);
  let best: Move | null = null;
  let score = -Infinity;
  const budget = { n: 200_000 };
  for (const m of moves) {
    const v = -search(play(p, m), depth - 1, -Infinity, Infinity, 1, budget);
    if (v > score) {
      score = v;
      best = m;
    }
  }
  return best;
}

/** Oráculo dos testes: brancas forçam mate em até n lances? */
export function mateIn(p: Pos, n: number): boolean {
  if (n <= 0) return false;
  for (const m of legal(p)) {
    const q = play(p, m);
    const replies = legal(q);
    if (!replies.length) {
      if (inCheck(q)) return true;
      continue;
    }
    if (n > 1 && replies.every((r) => mateIn(play(q, r), n - 1))) return true;
  }
  return false;
}

interface Puzzle {
  label: string;
  fen: string;
  moves: number;
  depth: number;
}
export const CHESS_PUZZLES: Record<Difficulty, Puzzle[]> = {
  apprentice: [
    { label: 'Mate em um · fileira do fundo', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', moves: 1, depth: 1 },
    { label: 'Mate em um · dama no canto', fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', moves: 1, depth: 1 },
  ],
  expert: [
    { label: 'Mate em dois · torre e rei', fen: '7k/8/5K2/8/8/8/8/6R1 w - - 0 1', moves: 2, depth: 3 },
    { label: 'Mate em dois · cerco na coluna', fen: 'k7/8/2K5/8/8/8/8/1R6 w - - 0 1', moves: 2, depth: 3 },
  ],
  master: [
    { label: 'Mate em três · final de torre', fen: '6k1/8/8/6K1/8/8/8/R7 w - - 0 1', moves: 3, depth: 4 },
  ],
};

export interface ChessGame {
  pos: Pos;
  seen: string[];
  movesLeft: number;
  depth: number;
  last: [number, number] | null;
  played: [number, number][];
  invalid: number;
  result: ChessEnd;
  state: 'ACTIVE' | 'VICTORY' | 'DEFEAT';
  why: string;
}

const RESULT: Record<string, string> = {
  checkmate: 'xeque-mate',
  stalemate: 'afogamento',
  fifty: 'empate (50 lances)',
  repetition: 'empate (repetição)',
  material: 'empate (material insuficiente)',
};

function sqArg(name: string, v: Plain | undefined) {
  const [x, y] = pointArg(name, v, 8, 8);
  return y * 8 + x;
}

export const chessRules: Rules<ChessGame> = {
  kind: 'chess',
  levels: {
    apprentice: CHESS_PUZZLES.apprentice.map((p) => ({ label: p.label })),
    expert: CHESS_PUZZLES.expert.map((p) => ({ label: p.label })),
    master: CHESS_PUZZLES.master.map((p) => ({ label: p.label })),
  },
  create(d, level) {
    const P = CHESS_PUZZLES[d][level - 1] ?? CHESS_PUZZLES[d][0]!;
    const pos = fromFen(P.fen);
    return {
      pos,
      seen: [posKey(pos)],
      movesLeft: P.moves,
      depth: P.depth,
      last: null,
      played: [],
      invalid: 0,
      result: null,
      state: 'ACTIVE',
      why: '',
    };
  },
  status: (g) => g.state,
  score: (g) => (g.state === 'VICTORY' ? 100 + g.movesLeft * 50 - g.invalid * 5 : 0),
  reason: (g) => g.why,
  view: (g) => ({
    w: 8,
    h: 8,
    board: g.pos.b,
    turn: g.pos.turn,
    last: g.last,
    played: g.played,
    movesLeft: g.movesLeft,
  }),
  api: {
    get_chess_board: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => Array.from({ length: 8 }, (_, y) => g.pos.b.slice(y * 8, y * 8 + 8).join('')),
    },
    get_piece: {
      arity: [2, 2],
      cost: 'sense',
      fn(g, a) {
        const i = sqArg('get_piece', tup(a[0]!, a[1]!));
        return g.pos.b[i] === '.' ? null : g.pos.b[i]!;
      },
    },
    get_legal_moves: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) =>
        g.state !== 'ACTIVE'
          ? []
          : legal(g.pos)
              .filter((m) => !m.promo || m.promo === 'Q')
              .map((m) => tup(tup(X(m.from), Y(m.from)), tup(X(m.to), Y(m.to)))),
    },
    get_chess_turn: { arity: [0, 0], cost: 'sense', fn: (g) => g.pos.turn },
    is_in_check: { arity: [0, 0], cost: 'sense', fn: (g) => inCheck(g.pos) },
    get_moves_left: { arity: [0, 0], cost: 'sense', fn: (g) => g.movesLeft },
    get_last_opponent_move: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => (g.last ? tup(tup(X(g.last[0]), Y(g.last[0])), tup(X(g.last[1]), Y(g.last[1]))) : null),
    },
    get_chess_result: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => (g.result ? RESULT[g.result]! : g.state === 'DEFEAT' ? 'derrota' : 'em andamento'),
    },
    play_chess_move: {
      arity: [2, 3],
      cost: 'action',
      acts: true,
      fn(g, a) {
        if (g.state !== 'ACTIVE') throw new ChallengeError('A partida já terminou. Use leave_challenge().');
        const from = sqArg('play_chess_move', a[0]);
        const to = sqArg('play_chess_move', a[1]);
        const promo = a.length > 2 ? a[2] : null;
        if (
          promo !== null &&
          (typeof promo !== 'string' || !['Q', 'R', 'B', 'N'].includes(promo.toUpperCase()))
        )
          throw new ChallengeError('Promoção: use "Q", "R", "B" ou "N".');
        const m = legal(g.pos).find(
          (x) =>
            x.from === from &&
            x.to === to &&
            (!x.promo || x.promo === ((promo as string | null)?.toUpperCase() ?? 'Q')),
        );
        if (!m) {
          g.invalid++;
          return false;
        }
        g.pos = play(g.pos, m);
        g.played.push([m.from, m.to]);
        g.seen.push(posKey(g.pos));
        g.movesLeft--;
        let end = ending(g.pos, g.seen);
        if (end === 'checkmate') {
          g.result = end;
          g.state = 'VICTORY';
          g.why = 'Xeque-mate.';
          return true;
        }
        if (end) {
          g.result = end;
          g.state = 'DEFEAT';
          g.why = `${RESULT[end]}: o desafio pede xeque-mate.`;
          return true;
        }
        const r = bestReply(g.pos, g.depth)!;
        g.pos = play(g.pos, r);
        g.last = [r.from, r.to];
        g.played.push([r.from, r.to]);
        g.seen.push(posKey(g.pos));
        end = ending(g.pos, g.seen);
        if (end) {
          g.result = end;
          g.state = 'DEFEAT';
          g.why = `${RESULT[end]}.`;
        } else if (g.movesLeft <= 0) {
          g.state = 'DEFEAT';
          g.why = 'Os lances do desafio acabaram sem xeque-mate.';
        }
        return true;
      },
    },
  },
};
