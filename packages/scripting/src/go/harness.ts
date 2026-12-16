import type { ValidationContext } from '../runtime';
import { ScriptError } from '../types';
import { goRuntime } from './runtime';
import type { GoHost } from './vm';

export const OPEN_CONTEXT: ValidationContext = {
  knownFunctions: ['print'],
  constants: [],
  unlockedFunctions: ['print'],
  unlockedSyntax: [...goRuntime.capabilities],
  namespaces: {},
};

/** Executa um programa Go puro (sem API do jogo) e devolve a saída ou o erro. */
export function runGo(code: string, context: ValidationContext = OPEN_CONTEXT, maxSteps = 2_000_000) {
  const prepared = goRuntime.prepare({ language: 'go', code }, context);
  if (!prepared.ok) return { out: '', error: prepared.diagnostics[0]!, ticks: 0 };
  const lines: string[] = [];
  const host: GoHost = {
    costs: {
      condition: 1,
      iteration: 1,
      assign: 1,
      op: 1,
      call: 1,
      return: 1,
      statement: 1,
      collectionOp: 1,
      print: 1,
    },
    recursion: () => true,
    isCallable: () => true,
    constant: () => undefined,
    attr: () => undefined,
    call: () => ({ value: null, ticks: 1 }),
    print: (text) => lines.push(text),
  };
  const execution = goRuntime.createExecution(prepared.program, host);
  let ticks = 0;
  try {
    for (let i = 0; i < maxSteps; i++) {
      const step = execution.next();
      if (step.done) return { out: lines.join('\n'), error: null, ticks };
      ticks += step.value.ticks;
    }
    execution.cancel();
    return {
      out: lines.join('\n'),
      error: { kind: 'limit', message: 'passos esgotados', line: 0, column: 0 },
      ticks,
    };
  } catch (error) {
    if (error instanceof ScriptError) return { out: lines.join('\n'), error: error.diagnostic, ticks };
    throw error;
  }
}
