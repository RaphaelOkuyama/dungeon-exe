import { useEffect, useRef, useState } from 'react';
import { ARTIFACTS, DIFFICULTIES, DIFFICULTY_NAME, REGISTRY, type Difficulty } from '@dungeon/engine';
import { languageDefinition, LEGACY_LANGUAGE, type ValueNode } from '@dungeon/scripting';
import { useGame } from '../store';
import { LAB_LIMITS, SCENARIOS, scenarioById } from '../lab/scenarios';
import { METRICS, type Replay } from '../lab/labRun';
import {
  SEED_PRESETS,
  type Assertion,
  type BenchReport,
  type GrowthReport,
  type IntegrationResult,
  type TestResult,
} from '../lab/testing';
import LabWorker from '../workers/lab.worker?worker';
import type { ToLab, WorldSpec } from '../workers/lab.worker';
import type { ChallengeView } from '../runtime/session';
import { ChallengeBoard } from '../components/ChallengeBoard';
import '../styles/lab.css';

type Tab = 'tests' | 'integration' | 'compare' | 'growth' | 'matrix' | 'replay';
type Reply =
  | { type: 'done'; kind: ToLab['type']; result: unknown; ms: number }
  | { type: 'error'; kind: ToLab['type']; message: string }
  | { type: 'progress'; done: number; total: number };
interface Summary {
  world?: { tick: number; coins: number; hp: number; level: number; energy: number; objectives: number };
  tick: number;
  pulses: number;
  challenge?: ChallengeView | null;
  metrics: Record<string, number>;
  agents: {
    id: number;
    state: string;
    line: number | null;
    error: string | null;
    view?: { scopes: { name: string; vars: { name: string; value: { text: string } }[] }[] };
  }[];
  asserts: unknown[];
  trace: { tick: number; agent: number; name: string; value: ValueNode }[];
  traceDropped: number;
}
const STATUS_TEXT: Record<string, string> = {
  PASSED: 'passou',
  FAILED: 'falhou',
  ERROR: 'erro',
  TIMEOUT: 'tempo esgotado',
  CANCELLED: 'cancelado',
  SKIPPED: 'pulado',
};
const fmt = (n: number | null | undefined, d = 1) =>
  n === null || n === undefined ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(d);

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Laboratório: mundos isolados num worker próprio. Nada aqui escreve na campanha. */
export default function LabScreen() {
  const publicCase = useGame((s) => s.academyLab);
  const close = () => useGame.getState().openModal(publicCase ? 'academy' : null);
  const campaignCode = useGame((s) => s.code);
  const campaign = useGame((s) => s.campaignWorld);
  const language = useGame((s) => s.campaign?.language ?? LEGACY_LANGUAGE);
  const [practiceScripts, setPracticeScripts] = useState(publicCase?.scripts ?? []);
  const code = practiceScripts[0] ?? campaignCode;
  const [tab, setTab] = useState<Tab>(publicCase ? 'replay' : 'tests');
  const [scenario, setScenario] = useState(publicCase?.scenario.scenario ?? 'slime');
  const [seed, setSeed] = useState(publicCase?.scenario.seed ?? 1);
  const [agents, setAgents] = useState(publicCase?.agents ?? 2);
  const [ticks, setTicks] = useState(20_000);
  const [instructionLimit, setInstructionLimit] = useState(200_000);
  const [difficulty, setDifficulty] = useState<Difficulty>('apprentice');
  const [level, setLevel] = useState(publicCase?.scenario.params?.sala ?? 1);
  const [artifact, setArtifact] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<Record<string, unknown>>({});
  const [variantB, setVariantB] = useState(code);
  const [seedsN, setSeedsN] = useState<number>(10);
  const [assertions, setAssertions] = useState<Assertion[]>([{ metric: 'errors', op: '==', value: 0 }]);
  const [replay, setReplay] = useState<Replay | null>(null);
  const [seek, setSeek] = useState(0);
  const [axes, setAxes] = useState({
    seeds: '1,2,3',
    agents: '1,2',
    arena: '',
    coins: '',
    ticks: '5000',
    instructions: '',
  });
  const worker = useRef<Worker | null>(null);

  const spawn = () => {
    worker.current?.terminate();
    const w = new LabWorker();
    w.onmessage = (ev: MessageEvent<Reply>) => {
      const m = ev.data;
      if (m.type === 'progress') return setProgress([m.done, m.total]);
      setBusy(null);
      setProgress(null);
      if (m.type === 'error') return setError(m.message);
      setOut((previous) => {
        const next: Record<string, unknown> = { ...previous, [m.kind]: m.result, [`${m.kind}:ms`]: m.ms };
        if (m.kind === 'record' || m.kind === 'branch') delete next['replay'];
        if (m.kind === 'record') delete next['branch'];
        return next;
      });
      if (m.kind === 'record' || m.kind === 'branch') {
        const r = (m.result as { replay: Replay }).replay;
        setReplay(r);
        setSeek(r.end.pulses);
      }
    };
    worker.current = w;
    return w;
  };
  useEffect(() => () => worker.current?.terminate(), []);

  const selectedScenario = scenarioById(scenario);
  const challenge = selectedScenario?.challenge;
  const runAgents = challenge ? 1 : agents;
  const runScripts = Array.from({ length: runAgents }, (_, i) => practiceScripts[i] ?? code);
  const world: WorldSpec = {
    language,
    scenario,
    params: {
      seed,
      agents: runAgents,
      ...(challenge && { difficulty, challengeLevel: level, artifact: artifact || null }),
    },
    ...(challenge && { instructionLimit }),
    ...(scenario === 'campaign' && campaign ? { campaign } : {}),
    ...(publicCase?.contract && {
      academy: { contract: publicCase.contract, caseIndex: publicCase.caseIndex ?? 0 },
    }),
  };
  const send = (m: ToLab) => {
    setError(null);
    setBusy(m.type);
    (worker.current ?? spawn()).postMessage(m);
  };
  const cancel = () => {
    worker.current?.terminate();
    worker.current = null;
    setBusy(null);
    setProgress(null);
    setError('Cancelado: o worker do laboratório foi encerrado; nenhum resultado parcial foi guardado.');
  };

  const tests = out['unit'] as { version: string; results: TestResult[]; error?: string } | undefined;
  const integ = out['integration'] as IntegrationResult | undefined;
  const bench = out['compare'] as BenchReport | undefined;
  const grow = out['growth'] as GrowthReport | undefined;
  const rec = out['record'] as { summary: Summary } | undefined;
  const br = out['branch'] as { summary: Summary; from: { pulses: number; tick: number } } | undefined;
  const mat = out['matrix'] as
    | { error: string }
    | {
        planned: number;
        executed: number;
        passed: number;
        failed: number;
        rows: { id: string; status: string; message?: string; ticks: number }[];
      }
    | undefined;
  const rep = out['replay'] as
    | {
        seek: number | null;
        marks: { pulses: number; tick: number; label: string }[];
        check: { ok: boolean; message?: string; checked?: number; categories?: string[] };
        summary: Summary;
      }
    | undefined;

  return (
    <div className="lab" role="dialog" aria-label="Laboratório" data-testid="lab">
      <header className="lab-head">
        <h2>Laboratório</h2>
        <span className="lab-badge">mundo isolado · nada volta para a campanha</span>
        <button className="lab-close" onClick={close} data-testid="lab-close">
          {publicCase ? 'Voltar à Academia' : 'Voltar à campanha'}
        </button>
      </header>
      {publicCase && (
        <details className="lab-academy" open data-testid="lab-academy">
          <summary>{publicCase.scenario.label} · prática da Academia</summary>
          {practiceScripts.map((script, i) => (
            <label key={i}>
              Script {i + 1} · {languageDefinition(language)?.name}
              <textarea
                spellCheck={false}
                value={script}
                onChange={(event) => {
                  setPracticeScripts((old) =>
                    old.map((str, index) => (index === i ? event.target.value : str)),
                  );
                }}
              />
            </label>
          ))}
        </details>
      )}
      <section className="lab-world" aria-label="Cenário">
        <label>
          Cenário{' '}
          <select
            value={scenario}
            onChange={(e) => {
              setScenario(e.target.value);
              setLevel(1);
              setArtifact('');
            }}
            data-testid="lab-scenario"
          >
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.kind})
              </option>
            ))}
            {campaign && <option value="campaign">Cópia da campanha (sorteios novos)</option>}
          </select>
        </label>
        <label>
          Semente{' '}
          <input
            type="number"
            min={1}
            value={seed}
            onChange={(e) => setSeed(Math.max(1, +e.target.value | 0))}
          />
        </label>
        {!challenge && (
          <label>
            Aventureiros{' '}
            <input
              type="number"
              min={1}
              max={32}
              value={agents}
              onChange={(e) => setAgents(+e.target.value | 0)}
            />
          </label>
        )}
        {challenge && (
          <>
            <label>
              Dificuldade
              <select
                value={difficulty}
                onChange={(event) => {
                  setDifficulty(event.target.value as Difficulty);
                  setLevel(1);
                }}
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {DIFFICULTY_NAME[d]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tabuleiro
              <select value={level} onChange={(event) => setLevel(Number(event.target.value))}>
                {REGISTRY[challenge].levels[difficulty].map((option, index) => (
                  <option key={index} value={index + 1}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Artefato
              <select value={artifact} onChange={(event) => setArtifact(event.target.value)}>
                <option value="">Nenhum</option>
                {ARTIFACTS.filter((art) => art.modifier && art.contexts.includes(challenge)).map((art) => (
                  <option key={art.id} value={art.id}>
                    {art.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Limite de instruções
              <input
                type="number"
                min={1}
                max={LAB_LIMITS.instructions}
                value={instructionLimit}
                onChange={(event) => setInstructionLimit(Number(event.target.value))}
              />
            </label>
          </>
        )}
        <label>
          Ticks{' '}
          <input
            type="number"
            min={100}
            max={2_000_000}
            step={1000}
            value={ticks}
            onChange={(e) => setTicks(+e.target.value | 0)}
          />
        </label>
        <p className="lab-hint">
          {selectedScenario?.description ??
            'Cópia profunda do estado atual da campanha, com novo gerador de sorteios.'}
        </p>
      </section>
      <nav className="lab-tabs" role="tablist">
        {(
          [
            ['tests', 'Testes'],
            ['integration', 'Integração'],
            ['compare', 'Comparar versões'],
            ['growth', 'Crescimento'],
            ['matrix', 'Matriz'],
            ['replay', 'Replays'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'on' : ''}
            onClick={() => setTab(id)}
            data-testid={`lab-tab-${id}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {busy && (
        <div className="lab-busy" role="status">
          Executando {busy}
          {progress ? ` (${progress[0]}/${progress[1]})` : '…'}{' '}
          <button onClick={cancel} data-testid="lab-cancel">
            Cancelar
          </button>
        </div>
      )}
      {error && (
        <p className="lab-error" role="alert">
          {error}
        </p>
      )}

      <main className="lab-body">
        {tab === 'tests' && (
          <>
            <p>
              Roda cada função <code>test_*</code> do código do editor num mundo novo. O programa principal
              (laços soltos) não roda.
            </p>
            <button
              disabled={!!busy}
              onClick={() => send({ type: 'unit', code, world, ticks })}
              data-testid="lab-run-tests"
            >
              Rodar testes
            </button>
            {tests?.error && <p className="lab-error">{tests.error}</p>}
            {tests && !tests.results.length && !tests.error && <p>Nenhuma função test_ encontrada.</p>}
            {tests && tests.results.length > 0 && (
              <table data-testid="lab-test-results">
                <thead>
                  <tr>
                    <th>Teste</th>
                    <th>Resultado</th>
                    <th>Detalhe</th>
                    <th>Ticks</th>
                  </tr>
                </thead>
                <tbody>
                  {tests.results.map((r) => (
                    <tr key={r.id} className={`st-${r.status}`}>
                      <td>{r.name}</td>
                      <td>{STATUS_TEXT[r.status]}</td>
                      <td>
                        {r.line ? `linha ${r.line}: ` : ''}
                        {r.message ?? ''}
                      </td>
                      <td>{r.ticks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {tests && <p className="lab-hint">Versão do código: {tests.version}</p>}
          </>
        )}

        {tab === 'integration' && (
          <>
            <p>Roda o código do editor em todos os aventureiros do cenário e confere métricas do mundo.</p>
            {assertions.map((a, i) => (
              <div key={i} className="lab-assert">
                <select
                  value={a.metric}
                  onChange={(e) =>
                    setAssertions(assertions.map((x, j) => (j === i ? { ...x, metric: e.target.value } : x)))
                  }
                >
                  {Object.entries(METRICS).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  value={a.op}
                  onChange={(e) =>
                    setAssertions(
                      assertions.map((x, j) =>
                        j === i ? { ...x, op: e.target.value as Assertion['op'] } : x,
                      ),
                    )
                  }
                >
                  {['>=', '<=', '==', '!=', '>', '<'].map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
                <input
                  type="number"
                  value={a.value}
                  onChange={(e) =>
                    setAssertions(assertions.map((x, j) => (j === i ? { ...x, value: +e.target.value } : x)))
                  }
                />
                <button
                  aria-label="Remover asserção"
                  onClick={() => setAssertions(assertions.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              onClick={() => setAssertions([...assertions, { metric: 'coinsGained', op: '>=', value: 1 }])}
            >
              + asserção
            </button>{' '}
            <button
              disabled={!!busy}
              onClick={() =>
                send({
                  type: 'integration',
                  world,
                  scripts: runScripts,
                  assertions,
                  ticks,
                })
              }
              data-testid="lab-run-integration"
            >
              Rodar integração
            </button>
            {integ && (
              <div data-testid="lab-integration-result">
                <p className={`st-${integ.status}`}>
                  {STATUS_TEXT[integ.status]} · {integ.ticks} ticks · {integ.instructions} instruções{' '}
                  {integ.message ? `· ${integ.message}` : ''}
                </p>
                <ul>
                  {integ.checks.map((c, i) => (
                    <li key={i} className={c.ok ? 'st-PASSED' : 'st-FAILED'}>
                      {METRICS[c.metric]?.label ?? c.metric} {c.op} {c.value}: obtido {fmt(c.actual)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {tab === 'compare' && (
          <>
            <p>
              Versão A = código do editor. Versão B = texto abaixo. As duas rodam nas mesmas sementes ({seed}
              ..{seed + seedsN - 1}). Erros e tempo esgotado contam separados e não entram na média.
            </p>
            <textarea
              value={variantB}
              onChange={(e) => setVariantB(e.target.value)}
              rows={8}
              spellCheck={false}
              aria-label="Versão B"
            />
            <label>
              Sementes{' '}
              <select value={seedsN} onChange={(e) => setSeedsN(+e.target.value)}>
                {SEED_PRESETS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>{' '}
            <button
              disabled={!!busy}
              onClick={() =>
                send({
                  type: 'compare',
                  world,
                  variants: [
                    { label: 'A', code },
                    { label: 'B', code: variantB },
                  ],
                  seeds: Array.from({ length: seedsN }, (_, i) => seed + i),
                  ticks,
                  metrics: challenge
                    ? ['challengeScore', 'challengeWins', 'instructions']
                    : ['coinsGained', 'jellyGained', 'kills', 'emptyAttacks', 'instructions'],
                  agents: runAgents,
                })
              }
              data-testid="lab-run-compare"
            >
              Comparar
            </button>
            {bench && (
              <table data-testid="lab-compare-results">
                <thead>
                  <tr>
                    <th>Versão</th>
                    <th>Concluídas</th>
                    <th>Erros</th>
                    <th>Tempo esgotado</th>
                    {bench.metrics.map((m) => (
                      <th key={m}>{METRICS[m]?.label ?? m} (média ± dp · mediana)</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bench.summary.map((s) => (
                    <tr key={s.variant}>
                      <td>
                        {s.variant} <small>{s.version}</small>
                      </td>
                      <td>{s.ok}</td>
                      <td>{s.errors}</td>
                      <td>{s.timeouts}</td>
                      {bench.metrics.map((m) => {
                        const st = s.stats[m];
                        return (
                          <td key={m}>{st ? `${fmt(st.mean)} ± ${fmt(st.sd)} · ${fmt(st.median)}` : '—'}</td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {tab === 'growth' && (
          <>
            <p>
              Roda o código do editor para n = 10, 20, 40, 80, 160 (leia com <code>lab_param("n")</code>) e
              mede instruções e ticks. É uma tendência empírica, não uma prova de complexidade.
            </p>
            <button
              disabled={!!busy}
              onClick={() => send({ type: 'growth', code, world, sizes: [10, 20, 40, 80, 160] })}
              data-testid="lab-run-growth"
            >
              Medir crescimento
            </button>
            {grow && (
              <>
                <table data-testid="lab-growth-results">
                  <thead>
                    <tr>
                      <th>n</th>
                      <th>Instruções</th>
                      <th>Ticks de cálculo</th>
                      <th>Ticks</th>
                      <th>Resultado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grow.points.map((p) => (
                      <tr key={p.n}>
                        <td>{p.n}</td>
                        <td>{p.instructions}</td>
                        <td>{p.computeTicks}</td>
                        <td>{p.ticks}</td>
                        <td>{STATUS_TEXT[p.status]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>{grow.reading}</p>
              </>
            )}
          </>
        )}

        {tab === 'matrix' && (
          <>
            <p>
              Experimento parametrizado: o código do editor roda em cada combinação dos eixos (valores
              separados por vírgula; eixo vazio = padrão do cenário). As asserções são as da aba Integração. O
              plano é recusado antes de rodar se passar de 64 combinações ou do orçamento total de ticks.
            </p>
            <div className="lab-matrix">
              {(
                [
                  ['seeds', 'Sementes'],
                  ['agents', 'Aventureiros'],
                  ['arena', 'Lado da arena'],
                  ['coins', 'Moedas iniciais'],
                  ['ticks', 'Limite de ticks'],
                  ['instructions', 'Limite de instruções'],
                ] as const
              ).map(([k, label]) => (
                <label key={k}>
                  {label}{' '}
                  <input
                    value={axes[k]}
                    onChange={(e) => setAxes({ ...axes, [k]: e.target.value })}
                    data-testid={`lab-axis-${k}`}
                  />
                </label>
              ))}
            </div>
            <button
              disabled={!!busy}
              onClick={() => {
                const parsed = Object.fromEntries(
                  Object.entries(axes)
                    .map(
                      ([k, v]) =>
                        [
                          k,
                          v
                            .split(',')
                            .map((x) => x.trim())
                            .filter(Boolean)
                            .map(Number),
                        ] as const,
                    )
                    .filter(([, v]) => v.length),
                );
                send({ type: 'matrix', world, axes: { seeds: [seed], ...parsed }, code, assertions });
              }}
              data-testid="lab-run-matrix"
            >
              Rodar matriz
            </button>
            {mat && 'error' in mat && <p className="lab-error">{mat.error}</p>}
            {mat && !('error' in mat) && (
              <>
                <p data-testid="lab-matrix-summary">
                  Planejadas {mat.planned} · executadas {mat.executed} · aprovadas {mat.passed} · reprovadas{' '}
                  {mat.failed}
                </p>
                <table>
                  <thead>
                    <tr>
                      <th>Combinação</th>
                      <th>Resultado</th>
                      <th>Ticks</th>
                      <th>Detalhe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mat.rows.map((r) => (
                      <tr key={r.id} className={`st-${r.status}`}>
                        <td>{r.id}</td>
                        <td>{STATUS_TEXT[r.status] ?? r.status}</td>
                        <td>{r.ticks}</td>
                        <td>{r.message ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}

        {tab === 'replay' && (
          <>
            <p>
              Grava o código do editor no cenário (checkpoints a cada 1000 ticks) e reproduz pelo motor. A
              busca reexecuta do início até a instrução escolhida.
            </p>
            <button
              disabled={!!busy}
              onClick={() =>
                send({
                  type: 'record',
                  world,
                  scripts: runScripts,
                  ticks,
                  every: 1000,
                })
              }
              data-testid="lab-record"
            >
              Gravar
            </button>{' '}
            <label className="lab-file">
              Importar replay
              <input
                type="file"
                accept="application/json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (f.size > 8_000_000) return setError('Arquivo grande demais (limite 8 MB).');
                  try {
                    const r = JSON.parse(await f.text()) as Replay;
                    setReplay(r);
                    setSeek(r.end?.pulses ?? 0);
                  } catch {
                    setError('O arquivo não é JSON válido.');
                  }
                }}
              />
            </label>
            {replay && (
              <div className="lab-replay">
                <p>
                  {replay.commands.length} comandos · {replay.checkpoints.length} checkpoints · fim no tick{' '}
                  {replay.end.tick} ({replay.end.pulses} instruções)
                </p>
                <button
                  disabled={!!busy}
                  onClick={() => send({ type: 'replay', replay })}
                  data-testid="lab-verify"
                >
                  Reproduzir e verificar
                </button>{' '}
                <button onClick={() => download(`replay-${replay.end.tick}.json`, replay)}>Exportar</button>
                <div className="lab-seek">
                  <input
                    type="range"
                    min={0}
                    max={replay.end.pulses}
                    value={seek}
                    onChange={(e) => setSeek(+e.target.value)}
                    aria-label="Instrução"
                    data-testid="lab-seek"
                  />
                  <span>instrução {seek}</span>
                  <button
                    disabled={!!busy || !rep?.marks.some((k) => k.pulses < seek)}
                    onClick={() => {
                      const k = [...(rep?.marks ?? [])].reverse().find((x) => x.pulses < seek);
                      if (k) {
                        setSeek(k.pulses);
                        send({ type: 'replay', replay, pulses: k.pulses });
                      }
                    }}
                    data-testid="lab-prev"
                  >
                    ◀ evento anterior
                  </button>
                  <button
                    disabled={!!busy || !rep?.marks.some((k) => k.pulses > seek)}
                    onClick={() => {
                      const k = rep?.marks.find((x) => x.pulses > seek);
                      if (k) {
                        setSeek(k.pulses);
                        send({ type: 'replay', replay, pulses: k.pulses });
                      }
                    }}
                    data-testid="lab-next"
                  >
                    evento posterior ▶
                  </button>
                  <button
                    disabled={!!busy}
                    onClick={() => send({ type: 'replay', replay, pulses: seek })}
                    data-testid="lab-seek-go"
                  >
                    Ir
                  </button>
                </div>
              </div>
            )}
            {rep && (
              <p className={rep.check.ok ? 'st-PASSED' : 'st-FAILED'} data-testid="lab-replay-check">
                {rep.seek !== null
                  ? `Estado reconstruído depois da instrução ${rep.seek} (reexecução do início).`
                  : rep.check.ok
                    ? `Reprodução fiel: ${rep.check.checked ?? 0} checkpoints conferidos.`
                    : `${rep.check.message}${rep.check.categories?.length ? ` Partes diferentes: ${rep.check.categories.join(', ')}.` : ''}`}
              </p>
            )}
            {rep?.seek !== null && rep?.seek !== undefined && replay && (
              <div className="lab-branch">
                <p className="lab-hint">
                  A inspeção temporal é uma <strong>reconstrução por replay</strong>: o motor reexecuta do
                  início até a instrução escolhida. A ramificação parte desse mundo com os interpretadores
                  reiniciados (a pilha da VM não é restaurada) e usa o código atual do editor.
                </p>
                <button
                  disabled={!!busy}
                  onClick={() =>
                    send({
                      type: 'branch',
                      replay,
                      pulses: rep.seek!,
                      scripts: runScripts,
                      ticks,
                      every: 1000,
                      ...(challenge && { instructionLimit }),
                    })
                  }
                  data-testid="lab-branch"
                >
                  Ramificar daqui com o código do editor
                </button>
              </div>
            )}
            {br && (
              <p className="st-PASSED" data-testid="lab-branch-result">
                Ramificação criada a partir da instrução {br.from.pulses} (tick {br.from.tick}). O replay
                acima agora é o da ramificação; o original não mudou.
              </p>
            )}
            {(rep ?? br ?? rec)?.summary && <SummaryView s={(rep ?? br ?? rec)!.summary} />}
          </>
        )}
      </main>
    </div>
  );
}

function SummaryView({ s }: { s: Summary }) {
  const points = s.trace.flatMap(({ name, value }) => {
    if (name !== 'posição' && name !== 'posicao') return [];
    const pair = value.children?.map(([, item]) => (item.type === 'int' ? Number(item.text) : NaN));
    return pair?.length === 2 && pair.every(Number.isInteger) ? [pair as [number, number]] : [];
  });
  return (
    <div className="lab-summary" data-testid="lab-summary">
      <p>
        Tick {s.tick} · {s.pulses} instruções despachadas
      </p>
      {s.world && (
        <p data-testid="lab-world">
          Mundo experimental: {s.world.coins} moedas · nível {s.world.level} · vida {s.world.hp} · energia{' '}
          {s.world.energy} · {s.world.objectives} objetivos
        </p>
      )}
      {s.challenge && <ChallengeBoard view={s.challenge} tick={s.tick} trace={points} />}
      <ul>
        {s.agents.map((a) => (
          <li key={a.id}>
            Aventureiro {a.id}: {a.state}
            {a.line ? ` na linha ${a.line}` : ''}
            {a.error ? ` — ${a.error}` : ''}
            {a.view?.scopes.map((sc) => (
              <div key={sc.name} className="lab-vars" data-testid="lab-vars">
                <small>{sc.name}:</small>{' '}
                {sc.vars.slice(0, 20).map((v) => (
                  <code key={v.name}>
                    {v.name} = {v.value.text}{' '}
                  </code>
                ))}
              </div>
            ))}
          </li>
        ))}
      </ul>
      <table>
        <tbody>
          {Object.entries(s.metrics).map(([k, v]) => (
            <tr key={k}>
              <td>{METRICS[k]?.label ?? k}</td>
              <td>{fmt(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {s.trace.length > 0 && (
        <>
          <h4>trace_value</h4>
          <ol className="lab-trace">
            {s.trace.slice(-50).map((t, i) => (
              <li key={i}>
                t{t.tick} · <TraceValue name={t.name} value={t.value} />
              </li>
            ))}
          </ol>
          {s.traceDropped > 0 && (
            <p className="lab-hint">{s.traceDropped} registros além do limite foram descartados.</p>
          )}
        </>
      )}
    </div>
  );
}

function TraceValue({ name, value }: { name: string; value: ValueNode }) {
  const caption = (
    <code>
      {name} = {value.text}
    </code>
  );
  if (!value.children?.length) return caption;
  return (
    <details className="lab-trace-value">
      <summary>
        {caption}{' '}
        <small>
          {value.type} · {value.size} itens
        </small>
      </summary>
      <ul>
        {value.children.map(([key, child]) => (
          <li key={key}>
            <TraceValue name={key} value={child} />
          </li>
        ))}
        {value.truncated && <li>Mais elementos</li>}
      </ul>
    </details>
  );
}
