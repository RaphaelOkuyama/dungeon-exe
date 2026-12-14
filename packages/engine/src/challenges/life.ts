import { cellArg, ChallengeError, tup, type Difficulty, type Rules } from './core';

/* Autômatos celulares. Atualização SIMULTÂNEA (a próxima geração é calculada inteira a partir da
 * atual; a ordem de leitura não muda o resultado). Bordas mortas: o tabuleiro nunca cresce.
 * Fases: na geração 0 o jogador coloca células (orçamento limitado); depois de
 * advance_generation() o tabuleiro só evolui. Regra padrão B3/S23; o Coração do Autômato troca
 * para B36/S23. O Fragmento Fractal troca o objetivo: desenhar o tapete fractal de ordem k. */

type Goal =
  | { kind: 'still'; minPop: number }
  | { kind: 'osc'; period: number }
  | { kind: 'mobile' }
  | { kind: 'population'; target: number; by: number }
  | { kind: 'fractal'; order: number };

const LEVELS: Record<Difficulty, { n: number; goal: Goal; budget: number; label: string }[]> = {
  apprentice: [
    { n: 10, goal: { kind: 'still', minPop: 4 }, budget: 12, label: 'Estrutura estável' },
    { n: 10, goal: { kind: 'osc', period: 2 }, budget: 12, label: 'Oscilador de período 2' },
  ],
  expert: [
    { n: 16, goal: { kind: 'mobile' }, budget: 10, label: 'Estrutura móvel' },
    {
      n: 16,
      goal: { kind: 'population', target: 40, by: 40 },
      budget: 6,
      label: 'População 40 com 6 células',
    },
  ],
  master: [{ n: 17, goal: { kind: 'osc', period: 3 }, budget: 48, label: 'Oscilador de período 3' }],
};

export interface LifeGame {
  n: number;
  cells: number[];
  gen: number;
  /** tabuleiros anteriores (mais recente primeiro), no máximo 4 */
  hist: string[];
  budget: number;
  goal: Goal;
  birth: number[];
  survive: number[];
  maxGen: number;
  state: 'ACTIVE' | 'VICTORY' | 'DEFEAT';
  why: string;
}

const enc = (c: number[]) => c.join('');
const pop = (c: number[]) => c.reduce((a, b) => a + b, 0);

export function stepLife(n: number, c: number[], birth: number[], survive: number[]): number[] {
  const out = Array<number>(n * n).fill(0);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let k = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const X = x + dx;
          const Y = y + dy;
          if (X >= 0 && Y >= 0 && X < n && Y < n) k += c[Y * n + X]!;
        }
      const alive = c[y * n + x] === 1;
      out[y * n + x] = (alive ? survive : birth).includes(k) ? 1 : 0;
    }
  return out;
}

/** forma normalizada (células vivas relativas ao canto da caixa) para detectar translação */
function shapeOf(n: number, s: string): string {
  const pts: [number, number][] = [];
  for (let i = 0; i < s.length; i++) if (s[i] === '1') pts.push([i % n, Math.floor(i / n)]);
  if (!pts.length) return '';
  const mx = Math.min(...pts.map((p) => p[0]));
  const my = Math.min(...pts.map((p) => p[1]));
  return pts.map(([x, y]) => `${x - mx},${y - my}`).join(';') + `@${mx},${my}`;
}

/** Tapete fractal de ordem k: célula viva se nenhum dígito na base 3 de x e y for 1 ao mesmo tempo. */
export function carpet(order: number): number[] {
  const n = 3 ** order;
  const out: number[] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let a = x;
      let b = y;
      let hole = false;
      while (a || b) {
        if (a % 3 === 1 && b % 3 === 1) hole = true;
        a = Math.floor(a / 3);
        b = Math.floor(b / 3);
      }
      out.push(hole ? 0 : 1);
    }
  return out;
}

function check(g: LifeGame) {
  const cur = enc(g.cells);
  const p = pop(g.cells);
  const G = g.goal;
  if (G.kind === 'fractal') return;
  if (G.kind === 'population' && p >= G.target && g.gen <= G.by) {
    g.state = 'VICTORY';
    g.why = `População ${p} na geração ${g.gen}.`;
    return;
  }
  if (G.kind === 'still' && g.gen >= 1 && g.hist[0] === cur && p >= G.minPop) {
    g.state = 'VICTORY';
    g.why = `Estável com ${p} células.`;
  } else if (
    G.kind === 'osc' &&
    g.gen >= G.period &&
    g.hist[G.period - 1] === cur &&
    g.hist[0] !== cur &&
    p > 0
  ) {
    // período exato: não repete antes
    if (G.period === 3 && g.hist[1] === cur) return;
    g.state = 'VICTORY';
    g.why = `Oscila com período ${G.period}.`;
  } else if (G.kind === 'mobile' && p > 0) {
    const me = shapeOf(g.n, cur);
    for (let k = 0; k < g.hist.length; k++) {
      const old = shapeOf(g.n, g.hist[k]!);
      if (old && old.split('@')[0] === me.split('@')[0] && old.split('@')[1] !== me.split('@')[1]) {
        g.state = 'VICTORY';
        g.why = `Padrão se deslocou em ${k + 1} gerações.`;
        return;
      }
    }
  }
  if (g.state === 'ACTIVE' && g.gen >= 1 && p === 0) {
    g.state = 'DEFEAT';
    g.why = 'Todas as células morreram.';
  } else if (g.state === 'ACTIVE' && g.gen >= g.maxGen) {
    g.state = 'DEFEAT';
    g.why = `${g.maxGen} gerações sem cumprir o objetivo.`;
  }
}

const goalText = (G: Goal) =>
  G.kind === 'still'
    ? `estável (≥ ${G.minPop} células)`
    : G.kind === 'osc'
      ? `oscilador de período ${G.period}`
      : G.kind === 'mobile'
        ? 'estrutura móvel'
        : G.kind === 'population'
          ? `população ≥ ${G.target} até a geração ${G.by}`
          : `tapete fractal de ordem ${G.order}`;

export const lifeRules: Rules<LifeGame> = {
  kind: 'life',
  levels: {
    apprentice: LEVELS.apprentice.map((l) => ({ label: l.label })),
    expert: LEVELS.expert.map((l) => ({ label: l.label })),
    master: LEVELS.master.map((l) => ({ label: l.label })),
  },
  create(d, level, _seed, artifact) {
    const L = LEVELS[d][level - 1] ?? LEVELS[d][0]!;
    const fractal = artifact === 'fractal_fragment';
    const order = d === 'master' ? 3 : 2;
    const n = fractal ? 3 ** order : L.n;
    return {
      n,
      cells: Array<number>(n * n).fill(0),
      gen: 0,
      hist: [],
      budget: fractal ? pop(carpet(order)) : L.budget,
      goal: fractal ? { kind: 'fractal', order } : L.goal,
      birth: artifact === 'automaton_heart' ? [3, 6] : [3],
      survive: [2, 3],
      maxGen: 60,
      state: 'ACTIVE',
      why: '',
    };
  },
  status: (g) => g.state,
  score: (g) => (g.state === 'VICTORY' ? Math.max(1, 200 - g.gen) : 0),
  reason: (g) => g.why,
  view: (g) => ({ w: g.n, h: g.n, cells: g.cells, gen: g.gen, goal: goalText(g.goal), budget: g.budget }),
  api: {
    get_cell: {
      arity: [2, 2],
      cost: 'sense',
      fn(g, a) {
        const [x, y] = cellArg('get_cell', a, g.n, g.n);
        return g.cells[y * g.n + x] === 1;
      },
    },
    set_cell: {
      arity: [3, 3],
      cost: 'action',
      acts: true,
      fn(g, a) {
        const [x, y] = cellArg('set_cell', a, g.n, g.n);
        const v = a[2];
        if (typeof v !== 'boolean')
          throw new ChallengeError('set_cell() espera True ou False no terceiro argumento.');
        if (g.gen > 0)
          throw new ChallengeError('As células só podem ser colocadas na geração 0 (fase de preparação).');
        const i = y * g.n + x;
        if (v && g.cells[i] === 0) {
          if (g.budget <= 0) throw new ChallengeError('Orçamento de células esgotado nesta tentativa.');
          g.budget--;
        } else if (!v && g.cells[i] === 1) g.budget++;
        g.cells[i] = v ? 1 : 0;
        if (g.goal.kind === 'fractal' && enc(g.cells) === enc(carpet(g.goal.order))) {
          g.state = 'VICTORY';
          g.why = `Tapete fractal de ordem ${g.goal.order} completo.`;
        }
        return true;
      },
    },
    get_generation: { arity: [0, 0], cost: 'sense', fn: (g) => g.gen },
    get_population: { arity: [0, 0], cost: 'sense', fn: (g) => pop(g.cells) },
    get_edit_budget: { arity: [0, 0], cost: 'sense', fn: (g) => g.budget },
    get_life_goal: { arity: [0, 0], cost: 'sense', fn: (g) => goalText(g.goal) },
    get_fractal_order: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => (g.goal.kind === 'fractal' ? g.goal.order : null),
    },
    get_automaton_rule: { arity: [0, 0], cost: 'sense', fn: (g) => tup([...g.birth], [...g.survive]) },
    advance_generation: {
      arity: [0, 0],
      cost: 'action',
      acts: true,
      fn(g) {
        if (g.state !== 'ACTIVE') return pop(g.cells);
        if (g.goal.kind === 'fractal')
          throw new ChallengeError('No desafio fractal o desenho é feito na geração 0; não há evolução.');
        g.hist = [enc(g.cells), ...g.hist].slice(0, 4);
        g.cells = stepLife(g.n, g.cells, g.birth, g.survive);
        g.gen++;
        check(g);
        return pop(g.cells);
      },
    },
  },
};
