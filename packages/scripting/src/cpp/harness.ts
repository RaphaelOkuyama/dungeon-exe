import type { ValidationContext } from '../runtime';
import { ScriptError } from '../types';
import { cppRuntime } from './runtime';
import type { CppExecution, CppHost } from './vm';

export const OPEN_CONTEXT: ValidationContext = {
  knownFunctions: ['print'],
  constants: [],
  unlockedFunctions: ['print'],
  unlockedSyntax: [...cppRuntime.capabilities],
  namespaces: {},
};

export const TEST_COSTS = {
  condition: 1,
  iteration: 1,
  assign: 1,
  op: 1,
  call: 1,
  return: 1,
  statement: 1,
  collectionOp: 1,
  print: 1,
};

/** Executa um programa C++ puro (sem API do jogo) e devolve a saída ou o erro. */
export function runCpp(
  code: string,
  context: ValidationContext = OPEN_CONTEXT,
  maxSteps = 2_000_000,
  host?: Partial<CppHost>,
) {
  const prepared = cppRuntime.prepare({ language: 'cpp', code }, context);
  if (!prepared.ok) return { out: '', error: prepared.diagnostics[0]!, ticks: 0, execution: null };
  const lines: string[] = [];
  const full: CppHost = {
    costs: TEST_COSTS,
    recursion: () => true,
    isCallable: () => true,
    constant: () => undefined,
    attr: () => undefined,
    call: () => ({ value: null, ticks: 1 }),
    print: (text) => lines.push(text),
    ...host,
  };
  const execution: CppExecution = cppRuntime.createExecution(prepared.program, full);
  let ticks = 0;
  try {
    for (let i = 0; i < maxSteps; i++) {
      const step = execution.next();
      if (step.done) return { out: lines.join('\n'), error: null, ticks, execution };
      ticks += step.value.ticks;
    }
    execution.cancel();
    return {
      out: lines.join('\n'),
      error: { kind: 'limit', message: 'passos esgotados', line: 0, column: 0 },
      ticks,
      execution,
    };
  } catch (error) {
    if (error instanceof ScriptError)
      return { out: lines.join('\n'), error: error.diagnostic, ticks, execution };
    throw error;
  }
}
