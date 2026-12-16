import { useEffect, useRef, useState } from 'react';
import {
  assertLanguage,
  isAvailableLanguage,
  goSource,
  cSource,
  cppSource,
  rustSource,
  javaSource,
  languageDefinition,
  LEGACY_LANGUAGE,
  type AvailableLanguage,
} from '@dungeon/scripting';
import { GENESIS_BOOTSTRAPS, parseGenesis } from '../endgame/genesis';
import { parseSandbox, SANDBOX_PRESET } from '../endgame/sandbox';
import { getKv, putKv } from '../persistence/db';
import { useGame } from '../store';
import SandboxWorker from '../workers/sandbox.worker?worker';
import type { IntegrationResult } from '../lab/testing';

const encode = (value: unknown) => JSON.stringify(value, null, 2);
const message = (error: unknown) => (error instanceof Error ? error.message : 'Arquivo recusado.');
const SANDBOX_STORAGE = 'sandbox-13:editor';
const GENESIS_STORAGE = 'genesis-13:manifest';

function download(name: string, json: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const PALETTE = ['.', '#', '~', 'r', '^', 'K', 'D', 'S', 'E', 'A', 'B'] as const;
const TILE_NAMES: Record<string, string> = {
  '.': 'pedra',
  '#': 'parede',
  '~': 'água',
  r: 'ruínas',
  '^': 'armadilha',
  K: 'chave',
  D: 'porta',
  S: 'entrada',
  E: 'saída',
  A: 'portal A',
  B: 'portal B',
};
/** Mapa inicial válido para o validador da masmorra (saída distante da entrada). */
export const BLANK_MAP = ['S......', '.#####.', '.......', '.#####.', '.......', '.#####.', '......E'];

/** Grade clicável do mapa: lê `map` do JSON e grava de volta; a validação continua no `parseSandbox`. */
function MapEditor({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const [brush, setBrush] = useState<string>('#');
  let draft: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object') draft = parsed as Record<string, unknown>;
  } catch {
    /* rascunho inválido: a grade espera o JSON voltar a ser legível */
  }
  if (!draft) return <p>Corrija o JSON para usar o editor espacial.</p>;
  const rows = Array.isArray(draft['map']) ? (draft['map'] as string[]) : null;
  const write = (map: string[]) =>
    onChange(JSON.stringify({ ...draft, scenario: 'maze', agents: 1, map }, null, 2));
  if (!rows)
    return (
      <button className="btn" data-testid="sandbox-map-new" onClick={() => write(BLANK_MAP)}>
        Criar mapa de masmorra 7×7
      </button>
    );
  const paint = (x: number, y: number) =>
    write(rows.map((line, j) => (j === y ? line.slice(0, x) + brush + line.slice(x + 1) : line)));
  return (
    <div className="sandbox-map">
      <div role="radiogroup" aria-label="Pincel do mapa" className="endgame-actions">
        {PALETTE.map((tile) => (
          <button
            key={tile}
            className={'btn' + (brush === tile ? ' active' : '')}
            role="radio"
            aria-checked={brush === tile}
            onClick={() => setBrush(tile)}
          >
            {tile} {TILE_NAMES[tile]}
          </button>
        ))}
      </div>
      <div
        className="sandbox-grid"
        data-testid="sandbox-grid"
        style={{ gridTemplateColumns: `repeat(${rows[0]?.length ?? 1}, 1.6rem)` }}
      >
        {rows.flatMap((line, y) =>
          [...line].map((tile, x) => (
            <button
              key={x + ':' + y}
              className={'sandbox-cell tile-' + (TILE_NAMES[tile] ?? 'x').replace(' ', '-')}
              aria-label={`${x},${y}: ${TILE_NAMES[tile] ?? tile}`}
              onClick={() => paint(x, y)}
            >
              {tile}
            </button>
          )),
        )}
      </div>
      <div className="endgame-actions">
        <button
          className="btn"
          disabled={(rows[0]?.length ?? 0) >= 32}
          onClick={() => write(rows.map((line) => line + '.'))}
        >
          + coluna
        </button>
        <button
          className="btn"
          disabled={rows.length >= 32}
          onClick={() => write([...rows, '.'.repeat(rows[0]?.length ?? 5)])}
        >
          + linha
        </button>
      </div>
    </div>
  );
}

/** A linguagem histórica mantém a chave sem sufixo. */
const languageStorage = (key: string, language: AvailableLanguage) =>
  language === LEGACY_LANGUAGE ? key : `${key}:${language}`;

export function SandboxPanel() {
  const campaignLanguage = useGame((state) => state.campaign?.language ?? LEGACY_LANGUAGE);
  const storage = languageStorage(SANDBOX_STORAGE, campaignLanguage);
  const [text, setText] = useState(() => encode({ ...SANDBOX_PRESET, language: campaignLanguage }));
  const [codes, setCodes] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<IntegrationResult>();
  const [busy, setBusy] = useState(false);
  const worker = useRef<Worker | null>(null);
  useEffect(() => {
    let live = true;
    void getKv(storage)
      .then((data) => {
        if (live && typeof data === 'string') setText(data);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      worker.current?.terminate();
    };
  }, [storage]);

  let language = campaignLanguage;
  try {
    const data = JSON.parse(text) as { language?: unknown } | null;
    if (isAvailableLanguage(data?.language)) language = data.language;
  } catch {
    /* A definição ainda pode estar em edição. */
  }
  const patrol =
    language === 'rust'
      ? rustSource('    for _ in 0..3 { move(East); }')
      : language === 'cpp'
        ? cppSource('    for (int i = 0; i < 3; i++) move(East);')
        : language === 'c'
          ? cSource('    for (int i = 0; i < 3; i++) move(EAST);')
          : language === 'go'
            ? goSource('\tfor range 3 {\n\t\tmove(East)\n\t}')
            : language === 'csharp'
              ? 'using static Dungeon.Game;\nfor (int i = 0; i < 3; i++) move(East);'
              : language === 'javascript'
                ? 'for (let i = 0; i < 3; i++) move(East);'
                : language === 'java'
                  ? javaSource('        for (int i = 0; i < 3; i++) move(East);')
                  : 'for i in range(3):\n    move(East)';

  let agents = 1;
  try {
    const input: unknown = JSON.parse(text);
    if (
      input &&
      typeof input === 'object' &&
      'agents' in input &&
      typeof input.agents === 'number' &&
      Number.isInteger(input.agents)
    )
      agents = Math.min(32, Math.max(1, input.agents));
  } catch {
    /* o editor também aceita temporariamente um rascunho inválido */
  }
  const run = () => {
    try {
      const config = parseSandbox(text);
      worker.current?.terminate();
      const local = new SandboxWorker();
      worker.current = local;
      setBusy(true);
      setResult(undefined);
      setStatus('Executando o cenário isolado…');
      local.onmessage = (event: MessageEvent<{ error?: string; result?: IntegrationResult }>) => {
        if (worker.current !== local) return;
        setStatus(event.data.error ?? '');
        setResult(event.data.result);
        setBusy(false);
        local.terminate();
      };
      local.onerror = () => {
        setStatus('O Worker encerrou a execução.');
        setBusy(false);
        local.terminate();
      };
      local.postMessage({
        text,
        scripts: Array.from({ length: config.agents }, (_, i) => codes[i] ?? patrol),
      });
    } catch (e) {
      setStatus(message(e));
    }
  };
  return (
    <section className="endgame-section">
      <h3>Editor local de desafios</h3>
      <p>Escolha um cenário do Laboratório ou edite um mapa de masmorra. As tentativas são experimentais.</p>
      <details>
        <summary>Legenda do mapa</summary>
        <p>
          No cenário maze, use linhas de S para a entrada, E para a saída, # para paredes, . para pedra, ~
          para água, r para ruínas, K para chave, D para porta, ^ para armadilha e A/B para um par de portais.
        </p>
      </details>
      <details>
        <summary>Editor espacial</summary>
        <MapEditor text={text} onChange={setText} />
      </details>
      <label>
        Definição do cenário
        <textarea
          data-testid="sandbox-definition"
          value={text}
          rows={11}
          onChange={(event) => setText(event.target.value)}
          spellCheck={false}
        />
      </label>
      <div className="endgame-actions">
        <button
          className="btn"
          onClick={() => {
            try {
              parseSandbox(text);
              setStatus('Definição estruturalmente válida.');
            } catch (error) {
              setStatus(message(error));
            }
          }}
        >
          Validar cenário
        </button>
        <button
          className="btn"
          onClick={() => {
            try {
              const valid = encode(parseSandbox(text));
              void putKv(storage, valid)
                .then(() => setStatus('Rascunho experimental salvo.'))
                .catch((error) => setStatus(message(error)));
            } catch (error) {
              setStatus(message(error));
            }
          }}
        >
          Salvar rascunho
        </button>
        <button
          className="btn"
          onClick={() => {
            try {
              download('dungeon-desafio.json', encode(parseSandbox(text)));
            } catch (error) {
              setStatus(message(error));
            }
          }}
        >
          Exportar cenário
        </button>
        <label>
          Importar cenário{' '}
          <input
            type="file"
            accept=".json,application/json"
            data-testid="sandbox-import"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              if (file.size > 256_000) {
                setStatus('Arquivo acima do limite.');
                return;
              }
              void file
                .text()
                .then((raw) => {
                  setText(encode(parseSandbox(raw)));
                  setResult(undefined);
                  setStatus('Cenário importado. Valide ou execute quando quiser.');
                })
                .catch((error) => setStatus(message(error)));
            }}
          />
        </label>
      </div>
      {Array.from({ length: agents }, (_, i) => (
        <label key={i}>
          {languageDefinition(language)?.name} do aventureiro {i + 1}
          <textarea
            rows={3}
            value={codes[i] ?? patrol}
            spellCheck={false}
            onChange={(event) =>
              setCodes((old) => {
                const all = [...old];
                all[i] = event.target.value;
                return all;
              })
            }
          />
        </label>
      ))}
      <div className="endgame-actions">
        <button className="btn" data-testid="sandbox-run" disabled={busy} onClick={run}>
          Executar Sandbox
        </button>
        {busy && (
          <button
            className="btn"
            onClick={() => {
              worker.current?.terminate();
              worker.current = null;
              setBusy(false);
              setStatus('Experimento cancelado.');
            }}
          >
            Cancelar
          </button>
        )}
      </div>
      {status && (
        <p role="status" data-testid="sandbox-status">
          {status}
        </p>
      )}
      {result && (
        <div role="status" data-testid="sandbox-result">
          <strong>{result.status === 'PASSED' ? 'Objetivo atingido' : 'Objetivo pendente'}</strong>
          <p>
            {result.ticks} ticks · {result.instructions} instruções
          </p>
          {result.message && <p>{result.message}</p>}
          <ul>
            {result.checks.map((check, i) => (
              <li key={i}>
                {check.metric} · {check.actual ?? 'indisponível'} {check.op} {check.value} ·{' '}
                {check.ok ? 'cumprido' : 'pendente'}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function GenesisPanel({ official }: { official: boolean }) {
  const state = useGame((s) => s.genesis);
  const send = useGame((s) => s.send);
  const history = useGame((s) => s.campaignWorld?.endgame?.genesis);
  const language = useGame((current) => current.campaign?.language ?? LEGACY_LANGUAGE);
  const storage = languageStorage(GENESIS_STORAGE, language);
  const [text, setText] = useState(() => encode(GENESIS_BOOTSTRAPS[language]));
  const [status, setStatus] = useState('');
  useEffect(() => {
    let live = true;
    void getKv(storage)
      .then((data) => {
        if (live && typeof data === 'string') setText(data);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [storage]);
  const run = (official: boolean) => {
    try {
      const parsed = parseGenesis(text);
      assertLanguage(language, parsed.language);
      setStatus('');
      send({ type: 'genesis-run', manifest: encode(parsed), official });
    } catch (error) {
      setStatus(message(error));
    }
  };
  return (
    <section className="endgame-section">
      <h3>Console Gênesis</h3>
      <p>
        Cada manifesto começa com um slime, um aventureiro e os conhecimentos iniciais. As compras,
        construções e ativações passam pelo motor da campanha.
      </p>
      <label>
        Manifesto {languageDefinition(language)?.name}
        <textarea
          data-testid="genesis-manifest"
          value={text}
          rows={12}
          disabled={state?.busy}
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <div className="endgame-actions">
        <button
          className="btn"
          disabled={state?.busy}
          data-testid="genesis-practice"
          onClick={() => run(false)}
        >
          Praticar Gênesis
        </button>
        <button
          className="btn primary"
          disabled={!official || state?.busy}
          data-testid="genesis-official"
          onClick={() => run(true)}
        >
          Submeter tentativa oficial
        </button>
        <button
          className="btn"
          disabled={state?.busy}
          onClick={() => {
            try {
              const parsed = parseGenesis(text);
              assertLanguage(language, parsed.language);
              void putKv(storage, encode(parsed))
                .then(() => setStatus('Manifesto salvo.'))
                .catch((error) => setStatus(message(error)));
            } catch (error) {
              setStatus(message(error));
            }
          }}
        >
          Salvar manifesto
        </button>
        {state?.busy && (
          <>
            <button
              className="btn"
              onClick={() => send({ type: 'genesis-control', action: state.paused ? 'resume' : 'pause' })}
            >
              {state.paused ? 'Retomar' : 'Pausar'}
            </button>
            <button className="btn" onClick={() => send({ type: 'genesis-control', action: 'cancel' })}>
              Cancelar
            </button>
          </>
        )}
      </div>
      {(status || state?.notice || state?.busy) && (
        <p role="status">
          {status || state?.notice || (state?.paused ? 'Tentativa pausada.' : 'Executando o manifesto…')}
        </p>
      )}
      {state?.report && (
        <div className="endgame-result" role="status" data-testid="genesis-result">
          <strong>
            {state.report.cancelled
              ? 'Cancelado'
              : state.report.approved
                ? 'Modalidade aprovada'
                : 'Marcos pendentes'}
          </strong>
          <p>
            {state.report.ticks} ticks · {state.report.instructions} instruções · {state.report.agents}{' '}
            aventureiros · {state.report.restarts} reinícios
          </p>
          <p>
            Manifesto {state.report.manifestHash} · {state.reward ?? 0} moedas creditadas na campanha
          </p>
          <ul>
            {state.report.evidence.map((item) => (
              <li key={item.name}>
                {item.name} · {item.reached ? `cumprido no tick ${item.tick ?? '?'}` : 'pendente'}
              </li>
            ))}
          </ul>
          <p data-testid="genesis-admin">
            Administração: {state.report.admin.script} ações por script, {state.report.admin.manifest} pelo
            manifesto, {state.report.manualInterventions} intervenções manuais · nível {state.report.level}
          </p>
          {state.report.sustainability.start !== null && (
            <details data-testid="genesis-sustainability">
              <summary>
                Operação sustentada ({state.report.sustainability.window} ticks):{' '}
                {state.report.sustainability.sustainable ? 'aprovada' : 'reprovada'}
              </summary>
              <ul className="endgame-list">
                <li>Agentes ativos no último terço: {state.report.sustainability.activeLate}/32</li>
                <li>Entregas: {state.report.sustainability.lateDeliveries}</li>
                <li>Colheitas de núcleos: {state.report.sustainability.lateHarvests}</li>
                <li>
                  Energia: +{state.report.sustainability.lateEnergy.produced} / −
                  {state.report.sustainability.lateEnergy.consumed} · mínimo{' '}
                  {state.report.sustainability.minimumEnergy ?? '—'}
                </li>
                <li>Compras no mercado: {state.report.sustainability.latePurchases}</li>
                <li>
                  Falhas controladas: {state.report.sustainability.failures} · recuperadas:{' '}
                  {state.report.sustainability.recovered}
                </li>
              </ul>
            </details>
          )}
          <details>
            <summary>Rastro de etapas e versões</summary>
            <ul>
              {state.report.steps.map((step) => (
                <li key={step.id}>
                  {step.id} · {step.tick} ticks · {step.reason ?? step.status}
                </li>
              ))}
            </ul>
            <ul>
              {state.report.hashes.map((script) => (
                <li key={script.id}>
                  {script.id} v{script.version} · {script.hash}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
      {!!history?.length && (
        <details>
          <summary>Histórico oficial</summary>
          <ul>
            {history.map((attempt, i) => (
              <li key={i}>
                {attempt.name} · {attempt.mode} · {attempt.approved ? 'aprovado' : 'pendente'} ·{' '}
                {attempt.instructions} instruções · {attempt.manifestHash}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
