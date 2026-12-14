import {
  compile,
  createRunner,
  PyEnum,
  PyTuple,
  type Capabilities,
  type Costs,
  type Diagnostic,
  type Host,
  type Runner,
  type Value,
} from './index';

export const COSTS: Costs = {
  condition: 1,
  iteration: 1,
  assign: 1,
  op: 1,
  call: 2,
  return: 1,
  statement: 1,
  collectionOp: 1,
  print: 1,
};
export const ALL_SYNTAX = [
  'while',
  'if',
  'else',
  'for',
  'flow',
  'def',
  'params',
  'return',
  'variables',
  'math',
  'compare',
  'bool',
  'list',
  'tuple',
  'dict',
  'set',
];
const FUNCS = ['attack', 'collect', 'move', 'get_position', 'enemy_nearby'];
const CONSTS = ['North', 'East', 'South', 'West', 'Resource'];

export const caps = (over: Partial<Capabilities> = {}): Capabilities => ({
  knownFunctions: [...FUNCS, ...CONSTS],
  constants: CONSTS,
  unlockedFunctions: [
    ...FUNCS,
    ...CONSTS,
    'len',
    'range',
    'set',
    'print',
    'min',
    'max',
    'sorted',
    'abs',
    'sum',
    'list',
    'tuple',
    'str',
  ],
  unlockedSyntax: ALL_SYNTAX,
  namespaces: { Resource: ['Gelatin', 'Coins'] },
  ...over,
});

export interface Exec {
  out: string[];
  calls: string[];
  error?: Diagnostic;
  steps: number;
  ticks: number;
  runner?: Runner;
}

export function mkHost(out: string[], calls: string[], recursion = false): Host {
  let x = 0;
  return {
    costs: COSTS,
    recursion: () => recursion,
    isCallable: (n) => FUNCS.includes(n),
    constant: (n) =>
      ['North', 'East', 'South', 'West'].includes(n) ? new PyEnum('Direction', n) : undefined,
    attr: (ns, n) => (ns === 'Resource' ? new PyEnum('Resource', n) : undefined),
    call: (n) => {
      calls.push(n);
      if (n === 'get_position') return { value: new PyTuple([x, 0]), ticks: 1 };
      if (n === 'move') {
        x++;
        return { value: null, ticks: 20 };
      }
      if (n === 'enemy_nearby') return { value: true, ticks: 1 };
      return { value: null as Value, ticks: n === 'attack' ? 100 : 50 };
    },
    print: (t) => out.push(t),
  };
}

/** Roda até terminar (ou maxSteps). Retorna prints, chamadas, erro e ticks totais. */
export function execute(src: string, maxSteps = 200_000, c: Capabilities = caps()): Exec {
  const out: string[] = [];
  const calls: string[] = [];
  const r = compile(src, c);
  if (!r.ok) return { out, calls, error: r.diagnostics[0], steps: 0, ticks: 0 };
  const runner = createRunner(r.program, mkHost(out, calls, c.unlockedSyntax.includes('recursion')));
  let steps = 0;
  let ticks = 0;
  try {
    for (; steps < maxSteps; steps++) {
      const n = runner.next();
      if (n.done) break;
      ticks += n.value.ticks;
    }
  } catch (e) {
    const d = (e as { diagnostic?: Diagnostic }).diagnostic;
    if (!d) throw e;
    return { out, calls, error: d, steps, ticks, runner };
  }
  return { out, calls, steps, ticks, runner };
}
