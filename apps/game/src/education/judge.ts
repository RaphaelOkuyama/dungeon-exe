import {
  EDUCATION_HISTORY_LIMIT,
  EDUCATION_SOURCE_BUDGET,
  MEDALS,
  type EducationCaseResult,
  type EducationMetrics,
  type EducationReport,
  type EducationSubmission,
  type World,
} from '@dungeon/engine';
import {
  MAX_SOURCE_CHARS,
  LEGACY_LANGUAGE,
  runtimeFor,
  type AvailableLanguage,
  type BoundaryValue,
  type LanguageId,
  ScriptError,
  repr,
  type Value,
} from '@dungeon/scripting';
import { boundary, python } from '../runtime/gameplayApi';
import { LabRun, ENGINE_TAG } from '../lab/labRun';
import { discoverTests, testSource } from '../lab/testing';
import { codeHash } from '../runtime/debugger';
import { contractKey, floorReady, type Contract, type PublicCase } from './catalog';
import {
  CORRECT_TARIFF,
  MUTATIONS,
  invariant,
  objective,
  observe,
  observeEvents,
  privateCases,
  type Evidence,
} from './judgeCases';
import { RESULT, functionSource, prepareCase, withImplementation } from './practice';
import { literal, matchesLiteral } from './returnedValue';
import { JAVASCRIPT_TARIFF, JAVASCRIPT_TARIFF_MUTANTS } from './javascriptReferences';
import { JAVA_TARIFF, JAVA_TARIFF_MUTANTS } from './javaReferences';
import { CSHARP_TARIFF, CSHARP_TARIFF_MUTANTS } from './csharpReferences';
import { GO_TARIFF, GO_TARIFF_MUTANTS } from './goReferences';
import { C_TARIFF, C_TARIFF_MUTANTS } from './cReferences';
import { CPP_TARIFF, CPP_TARIFF_MUTANTS } from './cppReferences';
import { RUST_TARIFF, RUST_TARIFF_MUTANTS } from './rustReferences';

const TARIFFS: Record<AvailableLanguage, { correct: string; mutants: readonly string[] }> = {
  python: { correct: CORRECT_TARIFF, mutants: MUTATIONS },
  javascript: { correct: JAVASCRIPT_TARIFF, mutants: JAVASCRIPT_TARIFF_MUTANTS },
  java: { correct: JAVA_TARIFF, mutants: JAVA_TARIFF_MUTANTS },
  csharp: { correct: CSHARP_TARIFF, mutants: CSHARP_TARIFF_MUTANTS },
  go: { correct: GO_TARIFF, mutants: GO_TARIFF_MUTANTS },
  c: { correct: C_TARIFF, mutants: C_TARIFF_MUTANTS },
  cpp: { correct: CPP_TARIFF, mutants: CPP_TARIFF_MUTANTS },
  rust: { correct: RUST_TARIFF, mutants: RUST_TARIFF_MUTANTS },
};

const emptyMetrics = (): EducationMetrics => ({
  ticks: 0,
  instructions: 0,
  computeTicks: 0,
  gameplayTicks: 0,
  apiCalls: 0,
  invalidActions: 0,
  validActions: 0,
  events: 0,
});
const yieldTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const noCancel = () => false;

interface EvaluationOptions {
  language?: LanguageId;
  publicIndex?: number;
  cancelled?: () => boolean;
  yieldControl?: () => Promise<void>;
}

/** Exibição na linguagem da campanha; a comparação é sempre `matchesLiteral`. */
function show(language: LanguageId, value: BoundaryValue): string {
  return (language === 'python' ? repr(python(value), { n: 160 }) : JSON.stringify(value)).slice(0, 300);
}

const aborted = (): EducationCaseResult => ({ verdict: 'CANCELLED', message: 'Avaliação cancelada.' });

async function runCase(
  contract: Contract,
  c: PublicCase,
  sources: string[],
  report: EducationReport,
  opts: Required<Pick<EvaluationOptions, 'cancelled' | 'yieldControl'>>,
  checkOutput: boolean,
): Promise<EducationCaseResult> {
  if (opts.cancelled()) return aborted();
  const run = new LabRun(prepareCase(contract, c), c.params, report.language);
  const evidence: Evidence = {
    increments: [],
    locks: [],
    sent: false,
    received: false,
    produced: 0,
    resolved: 0,
    resets: 0,
    violation: undefined,
    supply: { coreHarvest: 0, earlyPotions: 0, latePotions: 0, charges: 0, gel: 0 },
  };
  let returned: Value | undefined;
  let portable: BoundaryValue | undefined;
  let invalidReturn = '';
  let events = 0;
  const members = run.guild.members;
  members.forEach(({ session, id }) => {
    session.onLabCall = (name, args, reply) => {
      observe(contract, c, evidence, id, name, args, reply, run.world.state);
      evidence.violation = invariant(contract, run, evidence);
    };
  });
  run.guild.primary.onCompleted = (runner) => {
    if ('peek' in runner) returned = runner.peek(RESULT, 0);
    else if (checkOutput) {
      try {
        portable = runner.result(RESULT);
      } catch (error) {
        invalidReturn = error instanceof Error ? error.message : 'Valor incompatível.';
      }
    }
  };
  sources.forEach((code, i) => run.command({ kind: 'run', agent: i + 1, code }));
  run.guild.stopAfter = contract.limits.instructions;
  let violation: string | undefined;
  while (run.active && !opts.cancelled()) {
    const elapsed = run.tick - run.initial.tick;
    if ((violation = invariant(contract, run, evidence))) break;
    if (
      elapsed >= contract.limits.ticks ||
      run.instructions() >= contract.limits.instructions ||
      events >= contract.limits.events
    )
      break;
    const start = run.tick;
    const steps = run.instructions();
    // Os limites da VM e do relógio vêm do agendador. O lote só cede o Worker à interface.
    run.guild.advance(Math.min(2000, contract.limits.ticks - elapsed));
    const batch = run.world.drainEvents();
    events += batch.length;
    observeEvents(contract, run, evidence, batch);
    if (run.tick === start && run.instructions() === steps) break;
    if (run.active) await opts.yieldControl();
  }
  const elapsed = run.tick - run.initial.tick;
  const { metrics, actors } = report;
  metrics.ticks += elapsed;
  metrics.events += events;
  for (const { session, id } of members) {
    const measured = session.executionMetrics;
    const actor = (actors[id - 1] ??= {
      id,
      instructions: 0,
      computeTicks: 0,
      gameplayTicks: 0,
      apiCalls: 0,
    });
    actor.instructions += measured.instructions;
    actor.computeTicks += measured.computeTicks;
    actor.gameplayTicks += measured.gameplayTicks;
    actor.apiCalls += measured.apiCalls;
    metrics.instructions += measured.instructions;
    metrics.computeTicks += measured.computeTicks;
    metrics.gameplayTicks += measured.gameplayTicks;
    metrics.apiCalls += measured.apiCalls;
    const stats = session.stats;
    metrics.invalidActions += stats.invalidAttacks + stats.invalidCollects + stats.invalidMoves;
    metrics.validActions += stats.validAttacks + stats.validCollects + stats.moves;
  }
  const challenge = run.world.state.chal;
  if (challenge) {
    for (const attempt of [
      ...challenge.history,
      ...Object.values(challenge.active).filter((entry) => !entry.done),
    ]) {
      const invalid = 'invalid' in attempt ? attempt.invalid : (attempt.invalidActions ?? 0);
      metrics.invalidActions += invalid;
      metrics.validActions += (attempt.actions ?? 0) - invalid;
    }
  }
  if (opts.cancelled()) return aborted();
  violation ??= invariant(contract, run, evidence);
  if (violation) return { verdict: 'REQUIREMENT_VIOLATION', message: violation };
  const error = members.find(({ session }) => session.runState === 'ERROR')?.session.diagnostics[0];
  if (error) {
    const failure = run.asserts.find((a) => !a.ok);
    const verdict =
      error.kind === 'internal'
        ? 'INTERNAL_ERROR'
        : failure
          ? 'WRONG_ANSWER'
          : /profundidade|recursão.*exced|variáveis demais|(?:lista|coleção|texto|tupla|conjunto|dicionário).*grande|memória (?:Java|C#|dinâmica)|Limite Java|(?:Java|C#) excede o (?:limite|orçamento)|Pilha C esgotada|Alocações vivas demais|(?:Texto|Saída) C excede/i.test(
                error.message,
              )
            ? 'MEMORY_LIMIT'
            : error.kind === 'action'
              ? 'INVALID_ACTION'
              : 'RUNTIME_ERROR';
    return {
      verdict,
      message:
        verdict === 'INTERNAL_ERROR' ? 'Falha interna ao executar o caso.' : error.message.slice(0, 500),
      ...(error.line > 0 ? { line: error.line } : {}),
      ...(failure?.expected !== undefined ? { expected: failure.expected } : {}),
      ...(failure?.actual !== undefined ? { actual: failure.actual } : {}),
    };
  }
  if (events >= contract.limits.events)
    return { verdict: 'REQUIREMENT_VIOLATION', message: 'Limite de eventos atingido.' };
  const steady =
    contract.id === 'cadeia-renovavel' &&
    elapsed === contract.limits.ticks &&
    run.instructions() < contract.limits.instructions;
  if (
    !steady &&
    members.some(({ session }) => session.runState === 'RUNNING' || session.runState === 'PAUSED')
  ) {
    return run.instructions() >= contract.limits.instructions
      ? { verdict: 'INSTRUCTION_LIMIT', message: 'Orçamento de instruções esgotado.' }
      : elapsed >= contract.limits.ticks
        ? { verdict: 'TICK_LIMIT', message: 'Orçamento de ticks esgotado.' }
        : { verdict: 'OBJECTIVE_NOT_REACHED', message: 'A execução parou sem concluir.' };
  }
  if (checkOutput) {
    if (returned !== undefined) {
      try {
        portable = boundary(returned);
      } catch (error) {
        invalidReturn = error instanceof Error ? error.message : 'Valor incompatível.';
      }
    }
    return !invalidReturn && matchesLiteral(portable, c.output!)
      ? { verdict: 'APPROVED' }
      : {
          verdict: 'WRONG_ANSWER',
          message: 'O retorno diverge do resultado esperado.',
          expected: show(report.language, literal(c.output!)),
          actual: invalidReturn || (portable === undefined ? 'Sem retorno' : show(report.language, portable)),
        };
  }
  if (contract.modality !== 'Testes') {
    const missed = objective(contract, c, run, evidence);
    if (missed) return { verdict: 'OBJECTIVE_NOT_REACHED', message: missed };
  }
  return { verdict: 'APPROVED' };
}

export async function evaluateContract(
  contract: Contract,
  scripts: string[],
  options: EvaluationOptions = {},
): Promise<EducationReport> {
  const runtime = runtimeFor(options.language === undefined ? LEGACY_LANGUAGE : options.language);
  const opts = { cancelled: options.cancelled ?? noCancel, yieldControl: options.yieldControl ?? yieldTask };
  const report: EducationReport = {
    contract: contract.id,
    version: contract.version,
    language: runtime.language,
    runtimeVersion: runtime.semanticVersion,
    costModel: runtime.costModel,
    engine: ENGINE_TAG,
    hashes: scripts.map(codeHash),
    configuration: contractKey(contract),
    limits: contract.limits,
    verdict: 'INTERNAL_ERROR',
    metrics: emptyMetrics(),
    actors: [],
    publicCases: [],
    hidden: { passed: 0, total: 0, verdicts: {} },
  };
  const addHidden = (result: EducationCaseResult) => {
    report.hidden.total++;
    if (result.verdict === 'APPROVED') report.hidden.passed++;
    else report.hidden.verdicts[result.verdict] = (report.hidden.verdicts[result.verdict] ?? 0) + 1;
  };
  const full = options.publicIndex === undefined;
  const chosen = full ? contract.cases : contract.cases.slice(options.publicIndex, options.publicIndex! + 1);
  if (
    scripts.length !== contract.agents ||
    scripts.some((s) => !s.trim() || s.length > MAX_SOURCE_CHARS - 500) ||
    !chosen.length
  ) {
    report.verdict = 'REQUIREMENT_VIOLATION';
    report.publicCases.push({
      verdict: report.verdict,
      message: 'Forneça um script dentro do limite para cada agente e selecione um caso válido.',
    });
    return report;
  }
  try {
    if (contract.modality === 'Testes') {
      const tests = discoverTests(scripts[0]!, runtime.language);
      if (tests.error || !tests.names.length || tests.names.length > 8) {
        report.verdict = tests.error ? 'RUNTIME_ERROR' : 'REQUIREMENT_VIOLATION';
        report.publicCases.push({
          verdict: report.verdict,
          message: tests.error?.slice(0, 500) ?? 'Escreva de uma a oito funções test_*.',
        });
        return report;
      }
      const against = async (implementation: string) => {
        for (const name of tests.names) {
          const result = await runCase(
            contract,
            chosen[0]!,
            [
              withImplementation(
                implementation,
                testSource(scripts[0]!, name, runtime.language),
                runtime.language,
              ),
            ],
            report,
            opts,
            false,
          );
          if (result.verdict !== 'APPROVED') return result;
        }
        return { verdict: 'APPROVED' } satisfies EducationCaseResult;
      };
      report.publicCases.push(await against(TARIFFS[runtime.language].correct));
      if (full && report.publicCases[0]!.verdict === 'APPROVED') {
        for (const mutant of TARIFFS[runtime.language].mutants) {
          const result = await against(mutant);
          addHidden(
            result.verdict === 'WRONG_ANSWER'
              ? { verdict: 'APPROVED' }
              : result.verdict === 'APPROVED'
                ? { verdict: 'WRONG_ANSWER' }
                : result,
          );
          if (opts.cancelled()) break;
        }
      }
    } else {
      const evaluate = (c: PublicCase) =>
        runCase(
          contract,
          c,
          contract.modality === 'Função' ? [functionSource(scripts[0]!, c, runtime.language)] : scripts,
          report,
          opts,
          contract.modality === 'Função',
        );
      for (const c of chosen) report.publicCases.push(await evaluate(c));
      if (full && report.publicCases.every((test) => test.verdict !== 'RUNTIME_ERROR')) {
        for (const c of privateCases(contract)) {
          addHidden(await evaluate(c));
          if (opts.cancelled()) break;
        }
      }
    }
    const publicPassed = report.publicCases.filter((c) => c.verdict === 'APPROVED').length;
    const failures = [
      ...report.publicCases.map((c) => c.verdict),
      ...Object.keys(report.hidden.verdicts),
    ] as EducationCaseResult['verdict'][];
    report.verdict = opts.cancelled()
      ? 'CANCELLED'
      : failures.includes('INTERNAL_ERROR')
        ? 'INTERNAL_ERROR'
        : failures.includes('CANCELLED')
          ? 'CANCELLED'
          : publicPassed === chosen.length && report.hidden.passed === report.hidden.total
            ? 'APPROVED'
            : publicPassed + report.hidden.passed > 0
              ? 'PARTIALLY_APPROVED'
              : (failures.find((verdict) => verdict !== 'APPROVED') ?? 'INTERNAL_ERROR');
    if (full && report.verdict === 'APPROVED') {
      const average = report.metrics.instructions / Math.max(1, publicPassed + report.hidden.passed);
      report.medal =
        average <= contract.targets[1] && !report.metrics.invalidActions
          ? 'gold'
          : average <= contract.targets[0]
            ? 'silver'
            : 'bronze';
    }
  } catch (error) {
    if (error instanceof ScriptError) {
      report.verdict = 'RUNTIME_ERROR';
      report.publicCases = [
        { verdict: report.verdict, message: error.message.slice(0, 500), line: error.diagnostic.line },
      ];
    } else {
      report.verdict = 'INTERNAL_ERROR';
      report.publicCases = [
        { verdict: report.verdict, message: 'Falha interna ao avaliar. Tente novamente.' },
      ];
    }
  }
  return report;
}

/** Chamado uma vez pelo Worker que iniciou a avaliação e possui o World da campanha. */
export function recordSubmission(
  world: World,
  contract: Contract,
  report: EducationReport,
  scripts: string[],
  language: AvailableLanguage = LEGACY_LANGUAGE,
): EducationSubmission | undefined {
  if (
    world.state.experimental ||
    report.language !== language ||
    !world.has('arcane_academy') ||
    !floorReady(contract, world.state.education) ||
    report.verdict === 'CANCELLED' ||
    report.verdict === 'INTERNAL_ERROR' ||
    report.hashes.length !== contract.agents ||
    scripts.length !== contract.agents ||
    scripts.some((code) => code.length > MAX_SOURCE_CHARS) ||
    (report.verdict === 'APPROVED' && !report.medal)
  )
    return undefined;
  const progress = (world.state.education ??= { rev: 0, next: 1, tower: 0, claims: {}, history: [] });
  const key = contractKey(contract);
  const previous = progress.claims[key];
  const rank = report.medal ? MEDALS.indexOf(report.medal) : -1;
  const oldRank = previous ? MEDALS.indexOf(previous) : -1;
  let reward = 0;
  if (report.medal && rank > oldRank) {
    const tier = Math.ceil(contract.reward / 2);
    reward = world.deposit('coins', oldRank < 0 ? contract.reward + rank * tier : (rank - oldRank) * tier);
    progress.claims[key] = report.medal;
  }
  if (report.verdict === 'APPROVED' && contract.floor === progress.tower + 1) progress.tower++;
  const receipt = { ...report, id: progress.next++, tick: world.state.tick, reward, scripts: [...scripts] };
  progress.rev++;
  progress.history.unshift(receipt);
  progress.history.length = Math.min(progress.history.length, EDUCATION_HISTORY_LIMIT);
  let sourceSize = 0;
  for (const [index, item] of progress.history.entries()) {
    sourceSize += item.scripts.reduce((size, code) => size + code.length, 0);
    if (sourceSize > EDUCATION_SOURCE_BUDGET) {
      progress.history.length = index;
      break;
    }
  }
  return receipt;
}
