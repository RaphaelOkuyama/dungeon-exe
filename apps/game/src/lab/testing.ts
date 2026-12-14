import { LEGACY_LANGUAGE, runtimeFor, type AvailableLanguage } from '@dungeon/scripting';
import type { WorldState } from '@dungeon/engine';
import { codeHash } from '../runtime/debugger';
import { LabRun, readMetric, type AssertRecord } from './labRun';
import { LAB_LIMITS } from './scenarios';

export type TestStatus = 'PASSED' | 'FAILED' | 'ERROR' | 'TIMEOUT' | 'CANCELLED' | 'SKIPPED';
export interface TestResult {
  id: string;
  name: string;
  status: TestStatus;
  message?: string;
  line?: number;
  expected?: string;
  actual?: string;
  ticks: number;
  instructions: number;
  asserts: number;
}
export interface Budget {
  ticks: number;
  instructions: number;
}
export const DEFAULT_BUDGET: Budget = { ticks: 200_000, instructions: 200_000 };

const clampBudget = (b: Partial<Budget> = {}): Budget => ({
  ticks: Math.max(1, Math.min(LAB_LIMITS.ticks, Math.trunc(b.ticks ?? DEFAULT_BUDGET.ticks))),
  instructions: Math.max(
    1,
    Math.min(LAB_LIMITS.instructions, Math.trunc(b.instructions ?? DEFAULT_BUDGET.instructions)),
  ),
});

/**
 * Prepara o código para testes: só `def` e atribuições do nível superior rodam (laços e chamadas soltas
 * — o "programa principal" — viram linhas em branco, mantendo a numeração). Depois chama a função de teste.
 */
export function testSource(
  code: string,
  test: string,
  language: AvailableLanguage = LEGACY_LANGUAGE,
): string {
  return runtimeFor(language).testSource(code, test);
}

/** Funções `test_*` do nível superior, na ordem do código. */
export function discoverTests(code: string, language: AvailableLanguage = LEGACY_LANGUAGE) {
  return runtimeFor(language).discoverTests(code);
}

/** Roda um caso num mundo próprio, novo, com orçamento. */
function runCase(
  id: string,
  name: string,
  world: () => WorldState,
  scripts: string[],
  budget: Budget,
  params: Record<string, number> = {},
  isCancelled: () => boolean = () => false,
  language?: AvailableLanguage,
): { result: TestResult; run: LabRun } {
  const run = new LabRun(world(), params, language);
  scripts.forEach((code, i) => run.command({ kind: 'run', agent: i + 1, code }));
  const start = run.tick;
  while (run.active && !isCancelled()) {
    if (run.tick - start >= budget.ticks || run.instructions() >= budget.instructions) break;
    run.guild.advance(Math.min(2000, budget.ticks - (run.tick - start)));
  }
  const sessions = run.guild.members.map((m) => m.session);
  const err = sessions.find((s) => s.runState === 'ERROR');
  const lastFail = [...run.asserts].reverse().find((a: AssertRecord) => !a.ok);
  const base = {
    id,
    name,
    ticks: run.tick - start,
    instructions: run.instructions(),
    asserts: run.asserts.length,
  };
  let result: TestResult;
  if (isCancelled()) result = { ...base, status: 'CANCELLED', message: 'Cancelado.' };
  else if (err) {
    const d = err.diagnostics[0]!;
    result =
      run.failed.size > 0 && lastFail
        ? {
            ...base,
            status: 'FAILED',
            message: d.message,
            line: d.line,
            ...(lastFail.expected !== undefined ? { expected: lastFail.expected } : {}),
            ...(lastFail.actual !== undefined ? { actual: lastFail.actual } : {}),
          }
        : { ...base, status: 'ERROR', message: d.message, line: d.line };
  } else if (sessions.some((s) => s.runState === 'RUNNING' || s.runState === 'PAUSED'))
    result = {
      ...base,
      status: 'TIMEOUT',
      message: `Orçamento esgotado (${budget.ticks} ticks / ${budget.instructions} instruções).`,
    };
  else result = { ...base, status: 'PASSED' };
  return { result, run };
}

/** Testes unitários: cada `test_*` roda isolado, em mundo novo e intérprete novo. */
export function runUnitTests(
  code: string,
  world: () => WorldState,
  opts: { budget?: Partial<Budget>; isCancelled?: () => boolean; language?: AvailableLanguage } = {},
): { version: string; results: TestResult[]; error?: string } {
  const version = codeHash(code);
  const found = discoverTests(code, opts.language);
  if (found.error) return { version, results: [], error: found.error };
  const budget = clampBudget(opts.budget);
  const results = found.names.map(
    (name) =>
      runCase(
        name,
        name,
        world,
        [testSource(code, name, opts.language)],
        budget,
        {},
        opts.isCancelled,
        opts.language,
      ).result,
  );
  return { version, results };
}

/* ----------------------------- integração ----------------------------- */

export type Op = '>=' | '<=' | '==' | '>' | '<' | '!=';
export interface Assertion {
  metric: string;
  op: Op;
  value: number;
}
export interface AssertionResult extends Assertion {
  actual: number | null;
  ok: boolean;
}
const OPS: Record<Op, (a: number, b: number) => boolean> = {
  '>=': (a, b) => a >= b,
  '<=': (a, b) => a <= b,
  '==': (a, b) => a === b,
  '>': (a, b) => a > b,
  '<': (a, b) => a < b,
  '!=': (a, b) => a !== b,
};

export interface IntegrationCase {
  id: string;
  language?: AvailableLanguage;
  seed: number;
  params?: Record<string, number>;
  world: () => WorldState;
}
export interface IntegrationResult extends TestResult {
  seed: number;
  params: Record<string, number>;
  checks: AssertionResult[];
}

/**
 * Teste de integração: roda os scripts até o fim (ou o orçamento) e confere métricas autoritativas.
 * As asserções só leem o estado: não executam nada que mude o resultado.
 */
export function runIntegration(
  c: IntegrationCase,
  scripts: string[],
  assertions: Assertion[],
  opts: { budget?: Partial<Budget>; isCancelled?: () => boolean; until?: 'budget' | 'done' } = {},
): IntegrationResult {
  return integrate(c, scripts, assertions, opts).result;
}

function integrate(
  c: IntegrationCase,
  scripts: string[],
  assertions: Assertion[],
  opts: { budget?: Partial<Budget>; isCancelled?: () => boolean; until?: 'budget' | 'done' } = {},
): { result: IntegrationResult; run: LabRun } {
  const budget = clampBudget(opts.budget);
  const { result, run } = runCase(
    c.id,
    c.id,
    c.world,
    scripts.slice(0, LAB_LIMITS.agents),
    budget,
    c.params,
    opts.isCancelled,
    c.language,
  );
  const checks = assertions.slice(0, 32).map((a) => {
    const actual = readMetric(run, a.metric);
    return { ...a, actual, ok: actual !== null && !!OPS[a.op]?.(actual, a.value) };
  });
  // fim por orçamento é o esperado em scripts de produção contínua: não é TIMEOUT de integração
  const status =
    result.status === 'TIMEOUT' && opts.until !== 'done' && result.ticks >= budget.ticks
      ? checks.every((x) => x.ok)
        ? 'PASSED'
        : 'FAILED'
      : result.status === 'PASSED' && !checks.every((x) => x.ok)
        ? 'FAILED'
        : result.status;
  const out: IntegrationResult = {
    ...result,
    status,
    ...(status === 'FAILED' && result.status !== 'FAILED'
      ? {
          message: checks
            .filter((x) => !x.ok)
            .map((x) => `${x.metric} ${x.op} ${x.value} (obtido ${x.actual ?? 'n/d'})`)
            .join('; '),
        }
      : {}),
    seed: c.seed,
    params: c.params ?? {},
    checks,
  };
  return { result: out, run };
}

/* ----------------------------- estatística ----------------------------- */

export interface Stats {
  n: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  sd: number;
  p10?: number;
  p90?: number;
}
/** Estatística descritiva; percentis só com amostra ≥ 10. */
export function stats(xs: number[]): Stats | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  const mean = s.reduce((a, b) => a + b, 0) / n;
  const q = (p: number) => {
    const i = (n - 1) * p;
    const lo = Math.floor(i);
    return s[lo]! + (s[Math.min(n - 1, lo + 1)]! - s[lo]!) * (i - lo);
  };
  const sd = n > 1 ? Math.sqrt(s.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : 0;
  return {
    n,
    mean,
    median: q(0.5),
    min: s[0]!,
    max: s[n - 1]!,
    sd,
    ...(n >= 10 ? { p10: q(0.1), p90: q(0.9) } : {}),
  };
}

/* ----------------------------- benchmarks ----------------------------- */

export interface Variant {
  label: string;
  code: string;
}
export interface BenchRow {
  variant: string;
  version: string;
  seed: number;
  status: TestStatus;
  metrics: Record<string, number | null>;
  realMs: number;
}
export interface BenchReport {
  scenario: string;
  seeds: number[];
  ticks: number;
  metrics: string[];
  rows: BenchRow[];
  summary: {
    variant: string;
    version: string;
    ok: number;
    errors: number;
    timeouts: number;
    cancelled: number;
    stats: Record<string, Stats | null>;
    realMs: Stats | null;
  }[];
  /** diferenças de condição entre variantes (vazio = mesmas condições) */
  caveats: string[];
}

export const SEED_PRESETS = [1, 10, 100, 1000] as const;

/**
 * Compara versões de código nas MESMAS sementes e no mesmo cenário (mesmo estado inicial por semente).
 * Falhas e timeouts entram no relatório; só as métricas dos casos concluídos entram na estatística.
 */
export function compareVariants(
  scenario: string,
  world: (seed: number) => WorldState,
  variants: Variant[],
  seeds: number[],
  ticks: number,
  metrics: string[],
  opts: {
    language?: AvailableLanguage;
    isCancelled?: () => boolean;
    agents?: number;
    instructions?: number;
    onCase?: (done: number, total: number) => void;
  } = {},
): BenchReport {
  const rows: BenchRow[] = [];
  const total = variants.length * seeds.length;
  let done = 0;
  for (const seed of seeds.slice(0, LAB_LIMITS.cases))
    for (const v of variants) {
      const t0 = performance.now();
      const scripts = Array.from({ length: Math.max(1, opts.agents ?? 1) }, () => v.code);
      const { result: r, run } = integrate(
        { id: `${v.label}#${seed}`, seed, language: opts.language, world: () => world(seed) },
        scripts,
        [],
        {
          budget: { ticks, instructions: opts.instructions ?? LAB_LIMITS.instructions },
          ...(opts.isCancelled ? { isCancelled: opts.isCancelled } : {}),
        },
      );
      rows.push({
        variant: v.label,
        version: codeHash(v.code),
        seed,
        status: r.status,
        metrics: Object.fromEntries(metrics.map((m) => [m, readMetric(run, m)])),
        realMs: performance.now() - t0,
      });
      opts.onCase?.(++done, total);
    }
  const summary = variants.map((v) => {
    const mine = rows.filter((x) => x.variant === v.label);
    const okRows = mine.filter((x) => x.status === 'PASSED');
    return {
      variant: v.label,
      version: codeHash(v.code),
      ok: okRows.length,
      errors: mine.filter((x) => x.status === 'ERROR' || x.status === 'FAILED').length,
      timeouts: mine.filter((x) => x.status === 'TIMEOUT').length,
      cancelled: mine.filter((x) => x.status === 'CANCELLED').length,
      stats: Object.fromEntries(
        metrics.map((m) => [
          m,
          stats(okRows.map((x) => x.metrics[m]).filter((x): x is number => x !== null)),
        ]),
      ),
      realMs: stats(mine.map((x) => x.realMs)),
    };
  });
  return { scenario, seeds, ticks, metrics, rows, summary, caveats: [] };
}

/* ----------------------------- crescimento ----------------------------- */

export interface GrowthPoint {
  n: number;
  instructions: number;
  computeTicks: number;
  ticks: number;
  realMs: number;
  status: TestStatus;
}
export interface GrowthReport {
  axis: string;
  points: GrowthPoint[];
  /** inclinação log-log das instruções (só tendência empírica) */
  slope: number | null;
  reading: string;
}

/** Roda o mesmo script para vários tamanhos de entrada (`lab_param("n")`) e mede o custo real. */
export function growth(
  code: string,
  world: () => WorldState,
  sizes: number[],
  opts: { axis?: string; budget?: Partial<Budget>; language?: AvailableLanguage } = {},
): GrowthReport {
  const budget = clampBudget(opts.budget);
  const points = sizes.slice(0, 12).map((n): GrowthPoint => {
    const t0 = performance.now();
    const run = new LabRun(world(), { n }, opts.language);
    run.guild.setProfiling(true);
    run.command({ kind: 'run', agent: 1, code });
    while (
      run.active &&
      run.instructions() < budget.instructions &&
      run.tick - run.initial.tick < budget.ticks
    )
      run.guild.advance(5000);
    const s = run.guild.primary;
    const p = s.prof.summary();
    return {
      n,
      instructions: s.stepCount,
      computeTicks: p.compute,
      ticks: run.tick - run.initial.tick,
      realMs: performance.now() - t0,
      status: s.runState === 'COMPLETED' ? 'PASSED' : s.runState === 'ERROR' ? 'ERROR' : 'TIMEOUT',
    };
  });
  const ok = points.filter((p) => p.status === 'PASSED' && p.n > 0 && p.instructions > 0);
  let slope: number | null = null;
  if (ok.length >= 3) {
    const xs = ok.map((p) => Math.log(p.n));
    const ys = ok.map((p) => Math.log(p.instructions));
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const num = xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0);
    const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    slope = den ? num / den : null;
  }
  const reading =
    slope === null
      ? 'Poucos pontos concluídos: sem tendência.'
      : `Tendência empírica: instruções crescem ~n^${slope.toFixed(2)} nesta faixa (${ok.length} pontos). ` +
        (slope < 0.3
          ? 'Parece quase constante.'
          : slope < 1.25
            ? 'Parece próximo de linear (n log n também cabe aqui).'
            : slope < 2.4
              ? 'Parece próximo de quadrático.'
              : 'Cresce muito rápido (polinomial alto ou exponencial).') +
        ' Amostra pequena não prova complexidade assintótica.';
  return { axis: opts.axis ?? 'n (lab_param("n"))', points, slope, reading };
}

/* ============================================================================================
 * Matriz de parâmetros (impl. 11): produto cartesiano de eixos, limitado ANTES de rodar.
 * ========================================================================================== */

export interface MatrixAxes {
  seeds: number[];
  agents?: number[];
  arena?: number[];
  coins?: number[];
  ticks?: number[];
  instructions?: number[];
  /** dimensão/dificuldade de desafios (lidas pelo cenário de desafio quando existir) */
  size?: number[];
  difficulty?: number[];
}
export const MATRIX_LIMIT = 64;
/** orçamento total de ticks somados de todas as combinações (evita lançar milhares de casos pesados) */
export const MATRIX_TICK_BUDGET = 4_000_000;

export interface MatrixCase {
  id: string;
  params: Record<string, number>;
}
export interface MatrixReport {
  planned: number;
  executed: number;
  passed: number;
  failed: number;
  rows: (IntegrationResult & { id: string })[];
}

/** Combinações planejadas, ou o motivo de recusa (antes de executar qualquer uma). */
export function planMatrix(
  axes: MatrixAxes,
): { ok: true; cases: MatrixCase[] } | { ok: false; reason: string } {
  const dims = Object.entries(axes).filter(([, v]) => Array.isArray(v) && v.length) as [string, number[]][];
  for (const [k, v] of dims) {
    if (v.length > 16) return { ok: false, reason: `Eixo "${k}" tem ${v.length} valores (máximo 16).` };
    if (v.some((x) => !Number.isFinite(x) || x < 0))
      return { ok: false, reason: `Eixo "${k}" tem valor inválido.` };
  }
  const total = dims.reduce((n, [, v]) => n * v.length, 1);
  if (total > MATRIX_LIMIT)
    return {
      ok: false,
      reason: `${total} combinações planejadas; o limite é ${MATRIX_LIMIT}. Reduza os eixos.`,
    };
  let cases: MatrixCase[] = [{ id: '', params: {} }];
  for (const [k, vals] of dims)
    cases = cases.flatMap((c) =>
      vals.map((v) => ({ id: `${c.id}${c.id ? ' · ' : ''}${k}=${v}`, params: { ...c.params, [k]: v } })),
    );
  const ticks = cases.reduce((n, c) => n + (c.params.ticks ?? 20_000), 0);
  if (ticks > MATRIX_TICK_BUDGET)
    return {
      ok: false,
      reason: `${ticks} ticks no total; o limite é ${MATRIX_TICK_BUDGET}. Reduza ticks ou combinações.`,
    };
  return { ok: true, cases };
}

export function runMatrix(
  axes: MatrixAxes,
  world: (p: Record<string, number>) => WorldState,
  scripts: (p: Record<string, number>) => string[],
  assertions: Assertion[],
  onCase?: (done: number, total: number) => void,
  language?: AvailableLanguage,
): MatrixReport | { error: string } {
  const plan = planMatrix(axes);
  if (!plan.ok) return { error: plan.reason };
  const rows: MatrixReport['rows'] = [];
  for (const c of plan.cases) {
    const r = runIntegration(
      { id: c.id, language, seed: c.params.seeds ?? 1, params: c.params, world: () => world(c.params) },
      scripts(c.params),
      assertions,
      { budget: { ticks: c.params.ticks ?? 20_000, instructions: c.params.instructions ?? 1_000_000 } },
    );
    rows.push({ ...r, id: c.id });
    onCase?.(rows.length, plan.cases.length);
  }
  return {
    planned: plan.cases.length,
    executed: rows.length,
    passed: rows.filter((r) => r.status === 'PASSED').length,
    failed: rows.filter((r) => r.status !== 'PASSED').length,
    rows,
  };
}
