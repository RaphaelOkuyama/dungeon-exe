/** Harness de testes unitários e diferenciais para o runtime Rust. */
import type { BoundaryValue } from '../boundaryValue';
import { HostError, type ActionReply, type ExecutionMeter, type ValidationContext } from '../runtime';
import { ScriptError } from '../types';
import { rustRuntime } from './runtime';

const ZERO_COSTS = {
  condition: 0,
  iteration: 0,
  assign: 0,
  op: 0,
  call: 0,
  return: 0,
  statement: 0,
  collectionOp: 0,
  print: 0,
};

export const FULL_RUST_CONTEXT: ValidationContext = {
  knownFunctions: ['attack', 'collect', 'wait'],
  constants: ['North', 'East', 'South', 'West'],
  unlockedFunctions: ['attack', 'collect', 'wait'],
  unlockedSyntax: [...rustRuntime.capabilities],
  namespaces: {},
};

export interface RustRunResult {
  out: string;
  lines: string[];
  ticks: number;
  error: string | null;
  kind?: string;
  meter: ExecutionMeter;
}

export function runRust(
  code: string,
  context: ValidationContext = FULL_RUST_CONTEXT,
  maxTicks = 100_000,
  overrides?: {
    call?: (name: string, args: (BoundaryValue | undefined)[]) => ActionReply<BoundaryValue | undefined>;
    recursion?: () => boolean;
  },
): RustRunResult {
  const prep = rustRuntime.prepare({ language: 'rust', code }, context);
  const meter: ExecutionMeter = { instructions: 0, computeTicks: 0, gameplayTicks: 0, apiCalls: 0 };
  if (!prep.ok) {
    return {
      out: '',
      lines: [],
      ticks: 0,
      error: prep.diagnostics[0]!.message,
      kind: prep.diagnostics[0]!.kind,
      meter,
    };
  }
  const lines: string[] = [];
  const exec = rustRuntime.createExecution(
    prep.program,
    {
      costs: ZERO_COSTS,
      recursion: overrides?.recursion ?? (() => true),
      isCallable: () => true,
      constant: () => undefined,
      attr: () => undefined,
      call: overrides?.call ?? (() => ({ value: null, ticks: 1 })),
      print: (t) => lines.push(t),
    },
    meter,
  );
  let ticks = 0;
  try {
    while (ticks <= maxTicks) {
      const step = exec.next();
      if (step.done) break;
      ticks += step.value.ticks;
    }
    if (ticks > maxTicks)
      return {
        out: lines.join('\n'),
        lines,
        ticks,
        error: 'Limite de ticks excedido.',
        kind: 'runtime',
        meter,
      };
    return { out: lines.join('\n'), lines, ticks, error: null, meter };
  } catch (e) {
    if (e instanceof ScriptError)
      return {
        out: lines.join('\n'),
        lines,
        ticks,
        error: e.diagnostic.message,
        kind: e.diagnostic.kind,
        meter,
      };
    if (e instanceof HostError)
      return { out: lines.join('\n'), lines, ticks, error: e.message, kind: 'action', meter };
    throw e;
  }
}
