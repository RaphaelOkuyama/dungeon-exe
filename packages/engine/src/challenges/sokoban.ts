import {
  ChallengeError,
  dirArg,
  en,
  int,
  transformDir,
  VEC,
  xy,
  type Dir,
  type Difficulty,
  type Rules,
} from './core';

/* Câmara dos Guardiões: empurrar blocos rúnicos até os destinos. Mapas originais; cada um é
 * validado pelo solucionador interno (só nos testes e para checar a variante do Anel da Gravidade;
 * a solução nunca é exposta ao jogador). '#' parede, '.' destino, '$' bloco, '*' bloco no destino,
 * '@' guardião, '+' guardião no destino. */

export const SOKOBAN_MAPS: Record<Difficulty, string[][]> = {
  apprentice: [
    ['#######', '#@ $ .#', '#######'],
    ['######', '#    #', '# $$ #', '#@ ..#', '######'],
    ['#######', '#.    #', '#  $  #', '#  @  #', '#######'],
    ['########', '#  .   #', '# $##$ #', '#@  .  #', '########'],
  ],
  expert: [
    ['########', '#   #  #', '# $   .#', '#  ##$ #', '#@  .  #', '########'],
    ['#######', '#.  ..#', '# $$  #', '#  $ @#', '#     #', '#######'],
    ['########', '#.  #  #', '#.$ $  #', '#   #$ #', '# @   .#', '########'],
    ['########', '#  #   #', '# $  $ #', '#   ## #', '#.  @ .#', '########'],
  ],
  master: [
    ['#########', '#   #   #', '# $ $ $ #', '#.# @ #.#', '#   $   #', '#.  #  .#', '#########'],
    ['#########', '#..     #', '#.. $ $ #', '#   $ $ #', '#   @   #', '#########'],
    [
      '##########',
      '#   ##   #',
      '# $    $ #',
      '#  #..#  #',
      '#  #..#  #',
      '# $    $ #',
      '#   @    #',
      '##########',
    ],
    ['#########', '#   .   #', '# #$#$# #', '# . @ . #', '# #$#$# #', '#   .   #', '#########'],
  ],
};

export interface SokoMap {
  w: number;
  h: number;
  walls: Set<number>;
  goals: number[];
  boxes: number[];
  keeper: number;
}
export function parseSoko(rows: string[]): SokoMap {
  const w = Math.max(...rows.map((r) => r.length));
  const m: SokoMap = { w, h: rows.length, walls: new Set(), goals: [], boxes: [], keeper: -1 };
  rows.forEach((r, y) => {
    for (let x = 0; x < w; x++) {
      const c = r[x] ?? '#';
      const i = y * w + x;
      if (c === '#') m.walls.add(i);
      if (c === '.' || c === '*' || c === '+') m.goals.push(i);
      if (c === '$' || c === '*') m.boxes.push(i);
      if (c === '@' || c === '+') m.keeper = i;
    }
  });
  return m;
}

export interface SokobanGame {
  rows: string[];
  w: number;
  h: number;
  keeper: number;
  boxes: number[];
  moves: number;
  pushes: number;
  invalid: number;
  /** Anel da Gravidade: o guardião desliza até parar */
  slide: boolean;
  budget: number | null;
}

const step = (w: number, i: number, d: Dir) => i + VEC[d][0] + VEC[d][1] * w;

/** Um movimento (andar ou empurrar). Com `slide`, anda até a próxima célula não estar livre. */
export function sokoMove(
  m: { w: number; walls: Set<number> },
  keeper: number,
  boxes: number[],
  d: Dir,
  slide: boolean,
): { keeper: number; boxes: number[]; pushed: boolean } | null {
  const has = (i: number) => boxes.includes(i);
  let k = keeper;
  let moved = false;
  for (;;) {
    const n = step(m.w, k, d);
    if (m.walls.has(n)) break;
    if (has(n)) {
      const b = step(m.w, n, d);
      if (m.walls.has(b) || has(b)) break;
      return { keeper: n, boxes: boxes.map((x) => (x === n ? b : x)), pushed: true };
    }
    k = n;
    moved = true;
    if (!slide) break;
  }
  return moved ? { keeper: k, boxes, pushed: false } : null;
}

/** Solucionador interno (BFS; estado canônico = blocos ordenados + menor célula alcançável do
 * guardião). Sem gravidade conta empurrões; com gravidade conta movimentos. Só valida mapas. */
export function solveSoko(rows: string[], slide = false, limit = 400_000): number | null {
  const m = parseSoko(rows);
  const goal = [...m.goals].sort((a, b) => a - b).join(',');
  const dead = (i: number) =>
    !m.goals.includes(i) &&
    (m.walls.has(i - 1) || m.walls.has(i + 1)) &&
    (m.walls.has(i - m.w) || m.walls.has(i + m.w));
  const dirs: Dir[] = ['North', 'East', 'South', 'West'];
  const sorted = (b: number[]) => [...b].sort((x, y) => x - y);
  /** células alcançáveis andando (sem empurrar) */
  const reach = (k: number, b: number[]) => {
    const seen = new Set([k]);
    const q = [k];
    while (q.length) {
      const c = q.pop()!;
      for (const d of dirs) {
        const n = step(m.w, c, d);
        if (!m.walls.has(n) && !b.includes(n) && !seen.has(n)) {
          seen.add(n);
          q.push(n);
        }
      }
    }
    return seen;
  };
  const key = (k: number, b: number[]) => `${slide ? k : Math.min(...reach(k, b))}|${sorted(b).join(',')}`;
  const seen = new Set([key(m.keeper, m.boxes)]);
  let frontier: [number, number[]][] = [[m.keeper, m.boxes]];
  for (let depth = 0; frontier.length && seen.size < limit; depth++) {
    const next: [number, number[]][] = [];
    for (const [k, b] of frontier) {
      if (sorted(b).join(',') === goal) return depth;
      const starts = slide ? [k] : [...reach(k, b)];
      for (const s0 of starts)
        for (const d of dirs) {
          if (!slide && !b.includes(step(m.w, s0, d))) continue; // sem gravidade: só empurrões geram estado novo
          const r = sokoMove(m, s0, b, d, slide);
          if (!r || (r.pushed && r.boxes.some(dead))) continue;
          const s = key(r.keeper, r.boxes);
          if (seen.has(s)) continue;
          seen.add(s);
          next.push([r.keeper, r.boxes]);
        }
    }
    frontier = next;
  }
  return null;
}

const CELL = (g: SokobanGame, x: number, y: number) => g.rows[y]?.[x] ?? '#';

export const sokobanRules: Rules<SokobanGame> = {
  kind: 'sokoban',
  levels: {
    apprentice: SOKOBAN_MAPS.apprentice.map((_, i) => ({ label: `Câmara ${i + 1}` })),
    expert: SOKOBAN_MAPS.expert.map((_, i) => ({ label: `Câmara ${i + 5}` })),
    master: SOKOBAN_MAPS.master.map((_, i) => ({ label: `Câmara ${i + 9}` })),
  },
  create(d, level, _seed, artifact) {
    const rows = SOKOBAN_MAPS[d][level - 1] ?? SOKOBAN_MAPS[d][0]!;
    const m = parseSoko(rows);
    const slide = artifact === 'gravity_ring';
    if (slide && solveSoko(rows, true) === null)
      throw new ChallengeError(
        'Esta câmara não tem solução com o Anel da Gravidade. Escolha outra câmara ou outro artefato.',
      );
    return {
      rows,
      w: m.w,
      h: m.h,
      keeper: m.keeper,
      boxes: m.boxes,
      moves: 0,
      pushes: 0,
      invalid: 0,
      slide,
      budget: artifact === 'scarcity_relic' ? (solveSoko(rows) ?? 50) * 2 : null,
    };
  },
  status(g) {
    const goals = parseSoko(g.rows).goals;
    if (g.boxes.every((b) => goals.includes(b))) return 'VICTORY';
    if (g.budget !== null && g.budget < 0) return 'DEFEAT';
    return 'ACTIVE';
  },
  score: (g) => Math.max(0, 1000 - g.moves * 5 - g.pushes * 2),
  reason: (g) => (g.budget !== null && g.budget < 0 ? 'Movimentos da Relíquia da Escassez esgotados.' : ''),
  view: (g) => ({
    w: g.w,
    h: g.h,
    rows: g.rows.map((r) => r.replace(/[$@*+]/g, (c) => (c === '*' || c === '+' ? '.' : ' '))),
    keeper: [g.keeper % g.w, Math.floor(g.keeper / g.w)],
    boxes: g.boxes.map((b) => [b % g.w, Math.floor(b / g.w)]),
    moves: g.moves,
    pushes: g.pushes,
    budget: g.budget,
  }),
  api: {
    get_blocks: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => g.boxes.map((b) => xy(b % g.w, Math.floor(b / g.w))),
    },
    get_goals: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => parseSoko(g.rows).goals.map((b) => xy(b % g.w, Math.floor(b / g.w))),
    },
    get_keeper_position: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => xy(g.keeper % g.w, Math.floor(g.keeper / g.w)),
    },
    get_board_cell: {
      arity: [2, 2],
      cost: 'sense',
      fn(g, a) {
        const x = int('get_board_cell', a[0], 0, g.w - 1);
        const y = int('get_board_cell', a[1], 0, g.h - 1);
        const c = CELL(g, x, y);
        const i = y * g.w + x;
        if (c === '#') return en('BoardCell', 'Wall');
        if (g.boxes.includes(i)) return en('BoardCell', 'Block');
        return en('BoardCell', c === '.' || c === '*' || c === '+' ? 'Goal' : 'Floor');
      },
    },
    can_move: {
      arity: [1, 1],
      cost: 'sense',
      fn(g, a, ctx) {
        const d = transformDir(dirArg('can_move', a[0]), ctx.artifact, g.moves);
        return !!sokoMove(parseSoko(g.rows), g.keeper, g.boxes, d, g.slide);
      },
    },
    move: {
      arity: [1, 1],
      cost: 'action',
      acts: true,
      fn(g, a, ctx) {
        const d = transformDir(dirArg('move', a[0]), ctx.artifact, g.moves);
        if (g.budget !== null) g.budget--;
        g.moves++;
        const r = sokoMove(parseSoko(g.rows), g.keeper, g.boxes, d, g.slide);
        if (!r) {
          g.invalid++;
          return false;
        }
        g.keeper = r.keeper;
        g.boxes = r.boxes;
        if (r.pushed) g.pushes++;
        return true;
      },
    },
  },
};
