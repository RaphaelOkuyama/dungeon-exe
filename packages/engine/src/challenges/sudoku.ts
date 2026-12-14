import { cellArg, ChallengeError, int, rngFrom, shuffle, type Rules } from './core';

/* Tabuleiro das Nove Runas (Sudoku 4×4 e 9×9). Gerado pela semente: grade completa por busca com
 * ordem sorteada, depois remove pistas uma a uma mantendo a solução ÚNICA (contador de soluções
 * para em 2). O jogador nunca recebe o valor correto de uma célula: set_puzzle_cell só verifica
 * as regras do tabuleiro quando ele termina de preencher. */

const LEVELS = {
  apprentice: { n: 4, clues: 6 },
  expert: { n: 9, clues: 32 },
  master: { n: 9, clues: 26 },
} as const;

const boxOf = (n: number) => (n === 4 ? 2 : 3);

/** Conta soluções até `cap` (backtracking com célula mais restrita primeiro). */
export function countSolutions(n: number, grid: number[], cap = 2): number {
  const b = boxOf(n);
  const g = [...grid];
  const options = (i: number) => {
    const x = i % n;
    const y = Math.floor(i / n);
    const used = new Set<number>();
    for (let k = 0; k < n; k++) {
      used.add(g[y * n + k]!);
      used.add(g[k * n + x]!);
    }
    const bx = x - (x % b);
    const by = y - (y % b);
    for (let dy = 0; dy < b; dy++) for (let dx = 0; dx < b; dx++) used.add(g[(by + dy) * n + bx + dx]!);
    const out: number[] = [];
    for (let v = 1; v <= n; v++) if (!used.has(v)) out.push(v);
    return out;
  };
  let found = 0;
  const rec = (): void => {
    let best = -1;
    let bestOpts: number[] = [];
    for (let i = 0; i < n * n; i++) {
      if (g[i]) continue;
      const o = options(i);
      if (best < 0 || o.length < bestOpts.length) {
        best = i;
        bestOpts = o;
        if (o.length <= 1) break;
      }
    }
    if (best < 0) {
      found++;
      return;
    }
    for (const v of bestOpts) {
      g[best] = v;
      rec();
      g[best] = 0;
      if (found >= cap) return;
    }
  };
  rec();
  return found;
}

function fullGrid(n: number, r: { s: number }): number[] {
  const b = boxOf(n);
  // padrão base válido, depois permutações que preservam as regras (linhas/colunas dentro das faixas, dígitos)
  const base = (y: number, x: number) => ((b * (y % b) + Math.floor(y / b) + x) % n) + 1;
  const groups = shuffle(r, [...Array(b).keys()]);
  const rows = groups.flatMap((gr) => shuffle(r, [...Array(b).keys()]).map((k) => gr * b + k));
  const cols = shuffle(r, [...Array(b).keys()]).flatMap((gr) =>
    shuffle(r, [...Array(b).keys()]).map((k) => gr * b + k),
  );
  const digits = shuffle(
    r,
    [...Array(n).keys()].map((d) => d + 1),
  );
  const out: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out.push(digits[base(rows[y]!, cols[x]!) - 1]!);
  return out;
}

export function makeSudoku(n: number, clues: number, seed: number): { puzzle: number[]; solution: number[] } {
  const r = rngFrom(seed);
  const solution = fullGrid(n, r);
  const puzzle = [...solution];
  const order = shuffle(r, [...Array(n * n).keys()]);
  let filled = n * n;
  for (const i of order) {
    if (filled <= clues) break;
    const keep = puzzle[i]!;
    puzzle[i] = 0;
    if (countSolutions(n, puzzle) !== 1) puzzle[i] = keep;
    else filled--;
  }
  return { puzzle, solution };
}

export interface SudokuGame {
  n: number;
  fixed: boolean[];
  grid: number[];
  writes: number;
  solved: boolean;
}

/** grade completa e válida pelas regras (não compara com a resposta guardada) */
export function validFull(n: number, g: number[]): boolean {
  if (g.some((v) => v < 1 || v > n)) return false;
  const b = boxOf(n);
  for (let k = 0; k < n; k++) {
    const row = new Set<number>();
    const col = new Set<number>();
    const box = new Set<number>();
    for (let j = 0; j < n; j++) {
      row.add(g[k * n + j]!);
      col.add(g[j * n + k]!);
      const bx = (k % b) * b + (j % b);
      const by = Math.floor(k / b) * b + Math.floor(j / b);
      box.add(g[by * n + bx]!);
    }
    if (row.size < n || col.size < n || box.size < n) return false;
  }
  return true;
}

export const sudokuRules: Rules<SudokuGame> = {
  kind: 'sudoku',
  levels: {
    apprentice: [{ label: '4×4 · solução única' }],
    expert: [{ label: '9×9 · 32 pistas · solução única' }],
    master: [{ label: '9×9 · ~26 pistas · solução única' }],
  },
  create(d, _level, seed) {
    const L = LEVELS[d];
    const { puzzle } = makeSudoku(L.n, L.clues, seed);
    return { n: L.n, fixed: puzzle.map((v) => v > 0), grid: puzzle, writes: 0, solved: false };
  },
  status: (g) => (g.solved ? 'VICTORY' : 'ACTIVE'),
  score: (g) => Math.max(0, 1000 - Math.max(0, g.writes - g.fixed.filter((f) => !f).length) * 10),
  view: (g) => ({ w: g.n, h: g.n, grid: g.grid, fixed: g.fixed, writes: g.writes }),
  api: {
    get_puzzle_size: { arity: [0, 0], cost: 'sense', fn: (g) => g.n },
    get_puzzle_cell: {
      arity: [2, 2],
      cost: 'sense',
      fn(g, a) {
        const [x, y] = cellArg('get_puzzle_cell', a, g.n, g.n);
        return g.grid[y * g.n + x]!;
      },
    },
    is_fixed_cell: {
      arity: [2, 2],
      cost: 'sense',
      fn(g, a) {
        const [x, y] = cellArg('is_fixed_cell', a, g.n, g.n);
        return g.fixed[y * g.n + x]!;
      },
    },
    set_puzzle_cell: {
      arity: [3, 3],
      cost: 'action',
      acts: true,
      fn(g, a) {
        const [x, y] = cellArg('set_puzzle_cell', a, g.n, g.n);
        const v = int('set_puzzle_cell', a[2], 1, g.n);
        const i = y * g.n + x;
        if (g.fixed[i]) throw new ChallengeError(`(${x}, ${y}) é uma runa fixa e não pode ser alterada.`);
        g.grid[i] = v;
        g.writes++;
        if (!g.grid.includes(0)) g.solved = validFull(g.n, g.grid);
        return true;
      },
    },
    clear_puzzle_cell: {
      arity: [2, 2],
      cost: 'action',
      acts: true,
      fn(g, a) {
        const [x, y] = cellArg('clear_puzzle_cell', a, g.n, g.n);
        const i = y * g.n + x;
        if (g.fixed[i]) throw new ChallengeError(`(${x}, ${y}) é uma runa fixa e não pode ser apagada.`);
        g.grid[i] = 0;
        return true;
      },
    },
  },
};
