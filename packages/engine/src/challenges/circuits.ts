import { ChallengeError, int, tup, type Difficulty, type Plain, type Rules } from './core';

/* Circuitos Arcanos (combinacionais). Semântica: um circuito é um grafo de componentes; cada
 * entrada de porta recebe UM fio; simulate_circuit() ordena por dependência (ordem topológica) e
 * avalia uma vez. Ciclo combinacional = erro (não há memória nem clock nesta implementação).
 * O jogador monta o circuito por código; submit_circuit() confere a tabela-verdade inteira. */

export const GATES = ['And', 'Or', 'Not', 'Xor', 'Nand', 'Nor'] as const;
export type Gate = (typeof GATES)[number];
const ARITY: Record<Gate, number> = { And: 2, Or: 2, Not: 1, Xor: 2, Nand: 2, Nor: 2 };
const EVAL: Record<Gate, (a: boolean, b: boolean) => boolean> = {
  And: (a, b) => a && b,
  Or: (a, b) => a || b,
  Not: (a) => !a,
  Xor: (a, b) => a !== b,
  Nand: (a, b) => !(a && b),
  Nor: (a, b) => !(a || b),
};

interface Puzzle {
  label: string;
  inputs: number;
  /** saídas em função das entradas (tabela-verdade de referência) */
  outputs: ((i: boolean[]) => boolean)[];
  allowed: Gate[];
  maxParts: number;
}
const PUZZLES: Record<Difficulty, Puzzle[]> = {
  apprentice: [
    {
      label: 'Inversor (NOT)',
      inputs: 1,
      outputs: [(i) => !i[0]],
      allowed: ['Not', 'And', 'Or'],
      maxParts: 2,
    },
    {
      label: 'A e não B',
      inputs: 2,
      outputs: [(i) => i[0]! && !i[1]],
      allowed: ['Not', 'And', 'Or'],
      maxParts: 3,
    },
    {
      label: 'Maioria de 3',
      inputs: 3,
      outputs: [(i) => i.filter(Boolean).length >= 2],
      allowed: ['And', 'Or', 'Not'],
      maxParts: 6,
    },
  ],
  expert: [
    {
      label: 'XOR com AND/OR/NOT',
      inputs: 2,
      outputs: [(i) => i[0] !== i[1]],
      allowed: ['And', 'Or', 'Not'],
      maxParts: 5,
    },
    {
      label: 'Meio-somador',
      inputs: 2,
      outputs: [(i) => i[0] !== i[1], (i) => i[0]! && i[1]!],
      allowed: ['And', 'Or', 'Not', 'Xor'],
      maxParts: 4,
    },
    {
      label: 'Comparador (A > B, A = B)',
      inputs: 2,
      outputs: [(i) => i[0]! && !i[1], (i) => i[0] === i[1]],
      allowed: ['And', 'Or', 'Not', 'Xor', 'Nor'],
      maxParts: 6,
    },
  ],
  master: [
    {
      label: 'Somador completo só com NAND',
      inputs: 3,
      outputs: [(i) => (i[0] !== i[1]) !== i[2], (i) => i.filter(Boolean).length >= 2],
      allowed: ['Nand'],
      maxParts: 12,
    },
    {
      label: 'Seletor 2:1 (S ? B : A)',
      inputs: 3,
      outputs: [(i) => (i[2] ? i[1]! : i[0]!)],
      allowed: ['Nand', 'Not'],
      maxParts: 5,
    },
  ],
};

interface Part {
  id: number;
  kind: 'in' | 'out' | Gate;
  x: number;
  y: number;
  /** origem de cada entrada (id do componente) ou null */
  src: (number | null)[];
}
export interface CircuitGame {
  d: Difficulty;
  level: number;
  inputs: number;
  outputs: number;
  allowed: Gate[];
  maxParts: number;
  parts: Part[];
  /** valores de entrada definidos pelo jogador para simular */
  set: boolean[];
  values: Record<number, boolean>;
  solved: boolean;
  submits: number;
}

const puzzleOf = (g: CircuitGame) => PUZZLES[g.d][g.level - 1] ?? PUZZLES[g.d][0]!;

/** Ordem topológica (Kahn); lança erro pedagógico em ciclo ou entrada sem fio. */
export function evaluate(parts: Part[], inputs: boolean[]): Record<number, boolean> {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const indeg = new Map<number, number>();
  const users = new Map<number, number[]>();
  for (const p of parts) {
    indeg.set(p.id, p.src.length);
    for (const s of p.src) {
      if (s === null)
        throw new ChallengeError(
          `O componente ${p.id} (${p.kind}) tem uma entrada sem fio. Ligue-a com connect_components().`,
        );
      users.set(s, [...(users.get(s) ?? []), p.id]);
    }
  }
  const val: Record<number, boolean> = {};
  const q = parts.filter((p) => p.src.length === 0).map((p) => p.id);
  let done = 0;
  while (q.length) {
    const id = q.shift()!;
    const p = byId.get(id)!;
    done++;
    if (p.kind === 'in') val[id] = inputs[id - 1] ?? false;
    else if (p.kind === 'out') val[id] = val[p.src[0]!]!;
    else val[id] = EVAL[p.kind](val[p.src[0]!]!, val[p.src[1] ?? p.src[0]!]!);
    for (const u of users.get(id) ?? []) {
      indeg.set(u, indeg.get(u)! - 1);
      if (indeg.get(u) === 0) q.push(u);
    }
  }
  if (done < parts.length)
    throw new ChallengeError(
      'Ciclo combinacional: um sinal depende dele mesmo. Circuitos sem memória não podem ter laços.',
    );
  return val;
}

export const circuitsRules: Rules<CircuitGame> = {
  kind: 'circuits',
  levels: {
    apprentice: PUZZLES.apprentice.map((p) => ({ label: p.label })),
    expert: PUZZLES.expert.map((p) => ({ label: p.label })),
    master: PUZZLES.master.map((p) => ({ label: p.label })),
  },
  create(d, level) {
    const P = PUZZLES[d][level - 1] ?? PUZZLES[d][0]!;
    const parts: Part[] = [];
    for (let i = 0; i < P.inputs; i++) parts.push({ id: i + 1, kind: 'in', x: 0, y: i * 2, src: [] });
    P.outputs.forEach((_, j) =>
      parts.push({ id: P.inputs + j + 1, kind: 'out', x: 11, y: j * 2, src: [null] }),
    );
    return {
      d,
      level: PUZZLES[d][level - 1] ? level : 1,
      inputs: P.inputs,
      outputs: P.outputs.length,
      allowed: [...P.allowed],
      maxParts: P.maxParts,
      parts,
      set: Array<boolean>(P.inputs).fill(false),
      values: {},
      solved: false,
      submits: 0,
    };
  },
  status: (g) => (g.solved ? 'VICTORY' : 'ACTIVE'),
  score: (g) => Math.max(0, 500 - (g.parts.length - g.inputs - g.outputs) * 25 - g.submits * 10),
  view: (g) => ({
    w: 12,
    h: 8,
    parts: g.parts,
    values: g.values,
    set: g.set,
    allowed: g.allowed,
    maxParts: g.maxParts,
  }),
  api: {
    get_inputs: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => g.parts.filter((p) => p.kind === 'in').map((p) => p.id),
    },
    get_outputs: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => g.parts.filter((p) => p.kind === 'out').map((p) => p.id),
    },
    get_allowed_components: {
      arity: [0, 0],
      cost: 'sense',
      fn: (g) => g.allowed.map((k) => ({ e: ['Component', k] }) as Plain),
    },
    get_component_limit: { arity: [0, 0], cost: 'sense', fn: (g) => g.maxParts },
    place_component: {
      arity: [1, 3],
      cost: 'action',
      acts: true,
      fn(g, a) {
        const k = a[0];
        if (typeof k !== 'string' || !(GATES as readonly string[]).includes(k))
          throw new ChallengeError('place_component() espera um componente, como Component.And.');
        if (!g.allowed.includes(k as Gate))
          throw new ChallengeError(`Este circuito só aceita: ${g.allowed.join(', ')}.`);
        if (g.parts.length - g.inputs - g.outputs >= g.maxParts)
          throw new ChallengeError(`Limite de ${g.maxParts} portas neste circuito.`);
        const x = a.length > 1 ? int('place_component', a[1], 1, 10) : 1 + (g.parts.length % 10);
        const y = a.length > 2 ? int('place_component', a[2], 0, 7) : Math.floor(g.parts.length / 10);
        const id = Math.max(...g.parts.map((p) => p.id)) + 1;
        g.parts.push({ id, kind: k as Gate, x, y, src: Array<number | null>(ARITY[k as Gate]).fill(null) });
        return id;
      },
    },
    connect_components: {
      arity: [2, 3],
      cost: 'action',
      acts: true,
      fn(g, a) {
        const s = int('connect_components', a[0], 1, 999);
        const d = int('connect_components', a[1], 1, 999);
        const src = g.parts.find((p) => p.id === s);
        const dst = g.parts.find((p) => p.id === d);
        if (!src || !dst) throw new ChallengeError('connect_components(): componente inexistente.');
        if (src.kind === 'out') throw new ChallengeError('Uma saída não alimenta outros componentes.');
        if (dst.kind === 'in') throw new ChallengeError('Uma entrada não recebe fios.');
        const slot =
          a.length > 2 ? int('connect_components', a[2], 0, dst.src.length - 1) : dst.src.indexOf(null);
        if (slot < 0)
          throw new ChallengeError(
            `O componente ${d} já tem todas as entradas ligadas (informe a entrada 0 ou 1 para trocar).`,
          );
        dst.src[slot] = s;
        return true;
      },
    },
    set_input: {
      arity: [2, 2],
      cost: 'sense',
      fn(g, a) {
        const i = int('set_input', a[0], 1, g.inputs);
        if (typeof a[1] !== 'boolean') throw new ChallengeError('set_input() espera True ou False.');
        g.set[i - 1] = a[1];
        return true;
      },
    },
    simulate_circuit: {
      arity: [0, 0],
      cost: 'action',
      fn(g) {
        g.values = evaluate(g.parts, g.set);
        return true;
      },
    },
    get_output: {
      arity: [1, 1],
      cost: 'sense',
      fn(g, a) {
        const id = int('get_output', a[0], 1, 999);
        if (!(id in g.values)) return null;
        return g.values[id]!;
      },
    },
    submit_circuit: {
      arity: [0, 0],
      cost: 'action',
      acts: true,
      fn(g) {
        g.submits++;
        const P = puzzleOf(g);
        let wrong = 0;
        for (let m = 0; m < 1 << g.inputs; m++) {
          const ins = Array.from({ length: g.inputs }, (_, k) => !!(m & (1 << k)));
          const v = evaluate(g.parts, ins);
          P.outputs.forEach((f, j) => {
            if (v[g.inputs + j + 1] !== f(ins)) wrong++;
          });
        }
        g.solved = wrong === 0;
        return tup(g.solved, wrong);
      },
    },
  },
};
