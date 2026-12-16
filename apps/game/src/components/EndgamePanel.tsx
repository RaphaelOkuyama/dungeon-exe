import { useState } from 'react';
import {
  ENDGAME_EVENTS,
  NG_RULES,
  NG_RULE_INFO,
  RELICS,
  abyssFloor,
  abyssModifierInfo,
  campaignRequirements,
  endgameAchievements,
  type EndgameDifficulty,
  type NewGameRule,
} from '@dungeon/engine';
import { useGame } from '../store';
import { newGamePlus, putSave } from '../persistence/db';
import { GenesisPanel, SandboxPanel } from './EndgameExperiments';
import {
  loadSpeedrunRecords,
  saveSpeedrunRecord,
  simulateTurbo,
  type SpeedrunRecord,
  type TurboReport,
} from '../runtime/simulator';
import '../styles/endgame.css';

const tabs = ['Portal', 'Abismo', 'Combate', 'Legado', 'Simulação', 'Sandbox', 'Gênesis'] as const;
const difficulties = {
  classic: 'Clássica',
  endurance: 'Resistência',
  master: 'Mestre',
} as const;
const modes = { abyss: 'Abismo', rush: 'Boss Rush', arena: 'Arena Arcana' };
const results = { extracted: 'Extraída', victory: 'Vitória', defeat: 'Derrota', abandoned: 'Abandono' };

export default function EndgamePanel() {
  const world = useGame((s) => s.campaignWorld);
  const campaign = useGame((s) => s.campaign);
  const notice = useGame((s) => s.endgameNotice);
  const send = useGame((s) => s.send);
  const startCampaign = useGame((s) => s.startCampaign);
  const save = useGame((s) => s.save);
  const [tab, setTab] = useState<(typeof tabs)[number]>('Portal');
  const [difficulty, setDifficulty] = useState<EndgameDifficulty>('classic');
  const [rules, setRules] = useState<NewGameRule[]>([]);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [turbo, setTurbo] = useState<TurboReport | null>(null);
  const [records, setRecords] = useState<SpeedrunRecord[]>(() => loadSpeedrunRecords());
  const code = useGame((s) => s.code);
  const files = useGame((s) => s.files);
  if (!world || !campaign) return null;
  const runTurbo = (fromZero: boolean) => {
    const rep = simulateTurbo({
      code,
      files,
      language: campaign.language,
      world,
      fromZero,
      seed: fromZero ? 7 : world.seed,
      maxTicks: 50_000,
    });
    setTurbo(rep);
    if (fromZero && rep.milestones.length > 0) {
      const top = rep.milestones[rep.milestones.length - 1]!;
      setRecords(
        saveSpeedrunRecord({
          id: `${Date.now()}`,
          date: Date.now(),
          language: campaign.language,
          seed: 7,
          goal: top.label,
          ticks: top.tick,
          realMs: rep.realMs,
          efficiencyPct: rep.efficiencyPct,
        }),
      );
    }
  };
  const progress = world.endgame;
  const completed = progress?.completed != null;
  const attempt = progress?.active;
  const requirements = campaignRequirements(world);
  const event = progress?.events?.active;
  const eventRunning = !!progress?.events?.due;
  const nextFloor = attempt?.mode === 'abyss' ? abyssFloor(attempt) : undefined;
  const create = async () => {
    const seed = (world.seed + 104729) % 0x7fffffff;
    const plus = newGamePlus({ ...campaign, world }, rules, seed);
    if (!plus) return;
    setCreating(true);
    try {
      await save();
      await putSave(plus);
      startCampaign(plus);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível criar o novo slot.');
    } finally {
      setCreating(false);
    }
  };
  const selectDifficulty = (
    <label>
      Modalidade
      <select
        data-testid="endgame-difficulty"
        value={difficulty}
        onChange={(event) => setDifficulty(event.target.value as EndgameDifficulty)}
      >
        {Object.entries(difficulties).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="endgame" data-testid="endgame-panel">
      <nav className="endgame-actions" aria-label="Seções do Portal">
        {tabs.map((name) => (
          <button
            className="btn"
            key={name}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {notice && (
        <p role="status" data-testid="endgame-notice">
          {notice}
        </p>
      )}
      {tab === 'Portal' && (
        <section className="endgame-section">
          <h3>{completed ? 'Passagem aberta' : 'As Três Marcas'}</h3>
          <p>
            As vitórias regionais e a prova de exploração revelam o caminho para além da campanha tradicional.
          </p>
          <ul aria-label="Requisitos do Portal">
            {requirements.map((r) => (
              <li key={r.id} data-completed={r.done}>
                {r.label} · {r.done ? 'cumprido' : 'pendente'}
              </li>
            ))}
          </ul>
          {completed ? (
            <p>
              Campanha concluída no tick {progress!.completed}. A guilda pode continuar produzindo e
              explorando.
            </p>
          ) : (
            <button
              className="btn primary"
              data-testid="endgame-conclude"
              disabled={!requirements.every((r) => r.done)}
              onClick={() => send({ type: 'endgame', action: 'conclude' })}
            >
              Abrir o Portal
            </button>
          )}
          <h3>Eventos da campanha</h3>
          {event && (
            <div className="endgame-result" data-testid="endgame-event">
              <strong>{ENDGAME_EVENTS[event.type].name}</strong>
              <p>{ENDGAME_EVENTS[event.type].effect}</p>
              <p>
                {event.ends - world.tick} ticks restantes · resposta {event.progress}/
                {ENDGAME_EVENTS[event.type].goal}
              </p>
            </div>
          )}
          {completed && (
            <label className="endgame-check">
              <input
                type="checkbox"
                checked={eventRunning}
                disabled={!!event}
                onChange={(e) => send({ type: 'endgame-events', enabled: e.target.checked })}
              />{' '}
              Ativar agenda de eventos
            </label>
          )}
          {!event && eventRunning && progress?.equipped === 'oracle' && (
            <p>Próximo sinal no tick {progress.events!.due}.</p>
          )}
        </section>
      )}
      {tab === 'Abismo' && (
        <section className="endgame-section">
          <h3>Atlas do Abismo</h3>
          <p>
            Explore expedições procedurais e extraia o prêmio no checkpoint. Uma derrota ou abandono perde o
            valor pendente.
          </p>
          {attempt?.mode === 'abyss' ? (
            <>
              <p data-testid="abyss-stage">
                Profundidade {attempt.stage} · {attempt.status === 'active' ? 'em expedição' : 'checkpoint'}
              </p>
              <p>
                {nextFloor?.objective} · {attempt.pending} moedas aguardando extração
              </p>
              {!!attempt.modifiers.length && (
                <ul aria-label="Modificadores do andar" data-testid="abyss-modifiers">
                  {attempt.modifiers.map((value) => (
                    <li key={value}>
                      <strong>{value}</strong>: {abyssModifierInfo(value)?.text}
                    </li>
                  ))}
                </ul>
              )}
              <div className="endgame-actions">
                <button
                  className="btn"
                  data-testid="endgame-descend"
                  disabled={attempt.status !== 'checkpoint'}
                  onClick={() => send({ type: 'endgame', action: 'advance' })}
                >
                  Descer
                </button>
                <button
                  className="btn primary"
                  data-testid="endgame-extract"
                  disabled={attempt.status !== 'checkpoint'}
                  onClick={() => send({ type: 'endgame', action: 'extract' })}
                >
                  Extrair
                </button>
                <button className="btn" onClick={() => send({ type: 'endgame', action: 'abandon' })}>
                  Abandonar
                </button>
              </div>
            </>
          ) : (
            <div className="endgame-actions">
              {selectDifficulty}
              <button
                className="btn primary"
                data-testid="endgame-enter-abyss"
                disabled={!completed || !!attempt}
                onClick={() => send({ type: 'endgame-start', mode: 'abyss', difficulty })}
              >
                Entrar no Abismo
              </button>
            </div>
          )}
        </section>
      )}
      {tab === 'Combate' && (
        <section className="endgame-section">
          <h3>Boss Rush e Arena Arcana</h3>
          <p>
            O Boss Rush reúne os três chefes. Na Arena, os oponentes alternam alcance, defesa e formação. As
            doses disponíveis dependem da modalidade.
          </p>
          {attempt && attempt.mode !== 'abyss' ? (
            <>
              <p data-testid="combat-stage">
                {modes[attempt.mode]} · etapa {attempt.stage} ·{' '}
                {attempt.status === 'active' ? 'em combate' : 'checkpoint'}
              </p>
              <p>
                {attempt.participants.length} participante(s) nessa tentativa · {attempt.supplies} dose(s)
                usadas
              </p>
              <div className="endgame-actions">
                <button
                  className="btn primary"
                  disabled={attempt.status !== 'checkpoint'}
                  onClick={() => send({ type: 'endgame', action: 'advance' })}
                >
                  Próximo encontro
                </button>
                <button className="btn" onClick={() => send({ type: 'endgame', action: 'abandon' })}>
                  Abandonar
                </button>
              </div>
            </>
          ) : (
            <div className="endgame-actions">
              {selectDifficulty}
              <button
                className="btn"
                data-testid="endgame-enter-rush"
                disabled={!completed || !!attempt}
                onClick={() => send({ type: 'endgame-start', mode: 'rush', difficulty })}
              >
                Iniciar Boss Rush
              </button>
              <button
                className="btn"
                data-testid="endgame-enter-arena"
                disabled={!completed || !!attempt}
                onClick={() => send({ type: 'endgame-start', mode: 'arena', difficulty })}
              >
                Entrar na Arena
              </button>
            </div>
          )}
        </section>
      )}
      {tab === 'Legado' && (
        <section className="endgame-section">
          <h3>New Game+</h3>
          <p>
            Abre outro slot com o primeiro slime. As regras escolhidas ficam registradas com a origem da
            campanha.
          </p>
          {NG_RULES.map((rule) => (
            <label className="endgame-check" key={rule}>
              <input
                type="checkbox"
                checked={rules.includes(rule)}
                onChange={(e) =>
                  setRules(e.target.checked ? [...rules, rule] : rules.filter((r) => r !== rule))
                }
              />{' '}
              <strong>{NG_RULE_INFO[rule].name}</strong>: {NG_RULE_INFO[rule].effect}{' '}
              <small>{NG_RULE_INFO[rule].impact}</small>
            </label>
          ))}
          <button
            className="btn"
            data-testid="new-game-plus"
            disabled={!completed || creating}
            onClick={() => void create()}
          >
            Criar slot New Game+
          </button>
          {error && <p role="alert">{error}</p>}
          <h3>Relíquias</h3>
          <ul className="endgame-list">
            {RELICS.map((relic) => {
              const owned = progress?.relics.includes(relic.id);
              const eligible =
                relic.requirement === 'portal' ||
                Object.values(progress?.records ?? {}).some((record) =>
                  relic.requirement === 'deep'
                    ? record.mode === 'abyss' && record.cleared >= 5
                    : record.mode === relic.requirement,
                );
              return (
                <li key={relic.id}>
                  <strong>{relic.name}</strong>
                  <p>{relic.effect}</p>
                  {owned ? (
                    <button
                      className="btn"
                      disabled={!!attempt}
                      onClick={() =>
                        send({
                          type: 'endgame-relic',
                          action: 'equip',
                          relic: progress?.equipped === relic.id ? null : relic.id,
                        })
                      }
                    >
                      {progress?.equipped === relic.id ? 'Retirar' : 'Equipar'}
                    </button>
                  ) : (
                    <button
                      className="btn"
                      disabled={!completed || !eligible || !!attempt || world.coins < relic.price}
                      onClick={() => send({ type: 'endgame-relic', action: 'buy', relic: relic.id })}
                    >
                      Comprar · {relic.price} moedas
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <details>
            <summary>Conquistas</summary>
            <ul>
              {endgameAchievements(world).map((a) => (
                <li key={a.label} data-completed={a.earned}>
                  {a.label} · {a.earned ? 'conquistada' : 'pendente'}
                </li>
              ))}
            </ul>
          </details>
          <h3>Recordes pessoais</h3>
          {Object.values(progress?.records ?? {}).map((record) => (
            <p key={record.id}>
              {modes[record.mode]} · {difficulties[record.difficulty]} · {record.cleared} etapas ·{' '}
              {record.ended - record.started} ticks · {record.instructions} instruções
            </p>
          ))}
        </section>
      )}
      {tab === 'Simulação' && (
        <section className="endgame-section" data-testid="turbo-sim-panel">
          <h3>Simulação Turbo (`simulate()`) e Corrida do Zero</h3>
          <p>
            Execute seu script atual em velocidade máxima headless (50.000 ticks em milissegundos) sem afetar
            a campanha, ou dispute a Corrida do Zero (seed 7 · economia v2) comparando suas 8 linguagens.
          </p>
          <div className="endgame-actions">
            <button className="btn primary" data-testid="run-turbo-clone" onClick={() => runTurbo(false)}>
              Simular campanha atual (50k ticks)
            </button>
            <button className="btn" data-testid="run-turbo-zero" onClick={() => runTurbo(true)}>
              Corrida do Zero (Seed 7 · v2)
            </button>
          </div>
          {turbo && (
            <div data-testid="turbo-report" style={{ marginTop: 12, fontSize: 13 }}>
              <p>
                <b>{turbo.fromZero ? 'Corrida do Zero' : 'Clone da campanha'}</b> · <b>{turbo.language}</b> ·{' '}
                {turbo.ticks} ticks em <b>{turbo.realMs} ms</b> ({turbo.runState})
              </p>
              <p>
                Eficiência útil: <b>{turbo.efficiencyPct}%</b> · Desperdício: <b>{turbo.wasteTicks}</b> ticks
                · Nível <b>{turbo.level}</b> · Arena{' '}
                <b>
                  {turbo.arena}×{turbo.arena}
                </b>{' '}
                · Abates: <b>{turbo.kills}</b>
              </p>
              {Object.keys(turbo.produced).length > 0 && (
                <p>
                  Produzido:{' '}
                  {Object.entries(turbo.produced)
                    .map(([k, v]) => `${k}: +${v}`)
                    .join(' · ')}
                </p>
              )}
              {turbo.milestones.length > 0 && (
                <ul>
                  {turbo.milestones.map((m) => (
                    <li key={m.id}>
                      {m.label}: <b>{m.tick} ticks</b>
                    </li>
                  ))}
                </ul>
              )}
              {turbo.diagnostics.length > 0 && <p className="warn">⚠ {turbo.diagnostics[0]!.message}</p>}
            </div>
          )}
          {records.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <h4>Leaderboard local (Corrida do Zero)</h4>
              <ul data-testid="speedrun-leaderboard">
                {records.slice(0, 8).map((r) => (
                  <li key={r.id}>
                    <b>{r.language}</b> · {r.goal} em <b>{r.ticks} ticks</b> ({r.efficiencyPct}% efic. ·{' '}
                    {r.realMs} ms)
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      {tab === 'Sandbox' && <SandboxPanel />}
      {tab === 'Gênesis' && <GenesisPanel official={completed} />}
      {(tab === 'Abismo' || tab === 'Combate') && !!progress?.history.length && (
        <details>
          <summary>Histórico de tentativas</summary>
          <ul>
            {progress.history
              .filter((record) => (tab === 'Abismo') === (record.mode === 'abyss'))
              .map((record) => (
                <li key={record.id}>
                  {results[record.result]} · {modes[record.mode]} · {record.cleared} etapas · {record.coins}{' '}
                  moedas
                </li>
              ))}
          </ul>
        </details>
      )}
    </div>
  );
}
