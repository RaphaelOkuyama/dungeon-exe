import { cellArg, ChallengeError, en, rngFrom, shuffle, type Rules } from './core';

/* Campo de Runas Explosivas. As runas só são sorteadas na PRIMEIRA revelação, longe dela (a célula
 * e as 8 vizinhas ficam livres). Aprendiz e Especialista são "dedutíveis": o gerador refaz o
 * sorteio (até 300 vezes) até o resolvedor lógico interno abrir o tabuleiro inteiro a partir da
 * primeira revelação, sem palpite. Mestre não garante isso: pode exigir decisão probabilística.
 * A posição das runas nunca sai daqui: view() e os sensores só mostram o que foi revelado. */

const LEVELS = {
  apprentice: { n: 5, runes: 3, deducible: true },
  expert: { n: 8, runes: 10, deducible: true },
  master: { n: 12, runes: 24, deducible: false },
} as const;

export interface RunesGame {
  n: number;
  runes: number;
  /** índices das runas; vazio até a primeira revelação */
  mines: number[];
  /** 0 oculta, 1 marcada, 2 revelada */
  cells: number[];
  rng: { s: number };
  /** estado do gerador antes do sorteio + primeira célula: as runas são recalculáveis sem ficar visíveis */
  gen: { s: number; first: number } | null;
  wantDeducible: boolean;
  /** resultado da classificação feita na geração (null antes da primeira revelação) */
  deducible: boolean | null;
  reveals: number;
  state: 'ACTIVE' | 'VICTORY' | 'DEFEAT';
  why: string;
}

const around = (n: number, i: number) => {
  const x = i % n;
  const y = Math.floor(i / n);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const X = x + dx;
      const Y = y + dy;
      if (X >= 0 && Y >= 0 && X < n && Y < n) out.push(Y * n + X);
    }
  return out;
};
const countAt = (n: number, mines: Set<number>, i: number) => around(n, i).filter((j) => mines.has(j)).length;

/** abre a célula (e as vizinhas de zeros); devolve false se era runa */
function open(n: number, mines: Set<number>, cells: number[], i: number): boolean {
  if (mines.has(i)) return false;
  const stack = [i];
  while (stack.length) {
    const c = stack.pop()!;
    if (cells[c] === 2) continue;
    cells[c] = 2;
    if (countAt(n, mines, c) === 0)
      for (const j of around(n, c)) if (cells[j] !== 2 && !mines.has(j)) stack.push(j);
  }
  return true;
}

/** Resolvedor lógico (regras locais + subconjuntos). True se abre tudo sem palpite. */
export function deducible(n: number, mineList: number[], first: number): boolean {
  const mines = new Set(mineList);
  const cells = Array<number>(n * n).fill(0);
  open(n, mines, cells, first);
  const flagged = new Set<number>();
  for (let guard = 0; guard < n * n * 4; guard++) {
    let progress = false;
    const cons: { cells: number[]; k: number }[] = [];
    for (let i = 0; i < n * n; i++) {
      if (cells[i] !== 2) continue;
      const hid = around(n, i).filter((j) => cells[j] !== 2 && !flagged.has(j));
      const k = countAt(n, mines, i) - around(n, i).filter((j) => flagged.has(j)).length;
      if (!hid.length) continue;
      if (k === 0) {
        for (const j of hid) open(n, mines, cells, j);
        progress = true;
      } else if (k === hid.length) {
        for (const j of hid) flagged.add(j);
        progress = true;
      } else cons.push({ cells: hid, k });
    }
    // subconjunto: A ⊂ B ⇒ B∖A tem k(B)−k(A) runas
    if (!progress)
      for (const a of cons)
        for (const b of cons) {
          if (a === b || !a.cells.every((c) => b.cells.includes(c))) continue;
          const rest = b.cells.filter((c) => !a.cells.includes(c));
          if (!rest.length) continue;
          const k = b.k - a.k;
          if (k === 0) rest.forEach((j) => open(n, mines, cells, j));
          else if (k === rest.length) rest.forEach((j) => flagged.add(j));
          else continue;
          progress = true;
        }
    if (cells.filter((c) => c === 2).length === n * n - mines.size) return true;
    if (!progress) return false;
  }
  return false;
}

function generate(g: RunesGame, first: number) {
  g.gen = { s: g.rng.s, first };
  const banned = new Set([first, ...around(g.n, first)]);
  const pool = [...Array(g.n * g.n).keys()].filter((i) => !banned.has(i));
  for (let attempt = 0; attempt < 300; attempt++) {
    const mines = shuffle(g.rng, [...pool]).slice(0, g.runes);
    const ok = deducible(g.n, mines, first);
    if (!g.wantDeducible || ok || attempt === 299) {
      g.mines = mines.sort((a, b) => a - b);
      g.deducible = ok;
      return;
    }
  }
}

/** Runas atuais; recalcula a partir de `gen` quando foram ocultadas (snapshot/save). */
function minesOf(g: RunesGame): number[] {
  if (!g.mines.length && g.gen) {
    const rng = g.rng;
    g.rng = { s: g.gen.s };
    generate(g, g.gen.first);
    g.rng = rng;
  }
  return g.mines;
}
/** Cópia sem as posições das runas (para a interface e o save). */
export const hideRunes = (g: RunesGame): RunesGame => ({ ...g, mines: [] });

export const runesRules: Rules<RunesGame> = {
  kind: 'runes',
  levels: {
    apprentice: [{ label: '5×5 · 3 runas · dedutível' }],
    expert: [{ label: '8×8 · 10 runas · dedutível' }],
    master: [{ label: '12×12 · 24 runas · pode exigir palpite' }],
  },
  create(d, _level, seed) {
    const L = LEVELS[d];
    return {
      n: L.n,
      runes: L.runes,
      mines: [],
      cells: Array<number>(L.n * L.n).fill(0),
      rng: rngFrom(seed),
      gen: null,
      wantDeducible: L.deducible,
      deducible: null,
      reveals: 0,
      state: 'ACTIVE',
      why: '',
    };
  },
  status: (g) => g.state,
  score: (g) => g.cells.filter((c) => c === 2).length,
  reason: (g) => g.why,
  view: (g) => {
    const mines = new Set(minesOf(g));
    return {
      w: g.n,
      h: g.n,
      runes: g.runes,
      // só o que o jogador já tem: revelada → número; marcada → 'F'; oculta → null.
      // Runas só aparecem depois da explosão (fim da tentativa).
      cells: g.cells.map((c, i) =>
        c === 2 ? countAt(g.n, mines, i) : c === 1 ? 'F' : g.state === 'DEFEAT' && mines.has(i) ? 'X' : null,
      ),
      deducible: g.deducible,
    };
  },
  api: {
    get_rune_count: { arity: [0, 0], cost: 'sense', fn: (g) => g.runes },
    is_deducible: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => (g.deducible === null ? g.wantDeducible : g.deducible),
    },
    get_cell_state: {
      arity: [2, 2],
      cost: 'sense',
      fn(g, a) {
        const [x, y] = cellArg('get_cell_state', a, g.n, g.n);
        const c = g.cells[y * g.n + x];
        return en('CellState', c === 2 ? 'Revealed' : c === 1 ? 'Flagged' : 'Hidden');
      },
    },
    get_adjacent_count: {
      arity: [2, 2],
      cost: 'sense',
      fn(g, a) {
        const [x, y] = cellArg('get_adjacent_count', a, g.n, g.n);
        const i = y * g.n + x;
        return g.cells[i] === 2 ? countAt(g.n, new Set(minesOf(g)), i) : null;
      },
    },
    reveal_tile: {
      arity: [2, 2],
      cost: 'action',
      acts: true,
      fn(g, a) {
        if (g.state !== 'ACTIVE') throw new ChallengeError('A tentativa já terminou. Use leave_challenge().');
        const [x, y] = cellArg('reveal_tile', a, g.n, g.n);
        const i = y * g.n + x;
        if (g.cells[i] === 1)
          throw new ChallengeError(`(${x}, ${y}) está marcada. Use unflag_tile() antes de revelar.`);
        if (!minesOf(g).length) generate(g, i);
        g.reveals++;
        const mines = new Set(g.mines);
        if (!open(g.n, mines, g.cells, i)) {
          g.state = 'DEFEAT';
          g.why = `Runa explosiva em (${x}, ${y}).`;
          return -1;
        }
        if (g.cells.filter((c) => c === 2).length === g.n * g.n - g.runes) {
          g.state = 'VICTORY';
          g.why = 'Todas as células seguras reveladas.';
        }
        return countAt(g.n, mines, i);
      },
    },
    flag_tile: {
      arity: [2, 2],
      cost: 'sense',
      acts: true,
      fn(g, a) {
        const [x, y] = cellArg('flag_tile', a, g.n, g.n);
        const i = y * g.n + x;
        if (g.cells[i] !== 0) return false;
        g.cells[i] = 1;
        return true;
      },
    },
    unflag_tile: {
      arity: [2, 2],
      cost: 'sense',
      acts: true,
      fn(g, a) {
        const [x, y] = cellArg('unflag_tile', a, g.n, g.n);
        const i = y * g.n + x;
        if (g.cells[i] !== 1) return false;
        g.cells[i] = 0;
        return true;
      },
    },
  },
};
