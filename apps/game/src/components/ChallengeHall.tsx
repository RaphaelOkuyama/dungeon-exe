import { useState } from 'react';
import {
  ARTIFACTS,
  CHALLENGES,
  CONFIG,
  DIFFICULTIES,
  DIFFICULTY_NAME,
  REGISTRY,
  recordKey,
  techById,
  type ChallengeKind,
  type Difficulty,
} from '@dungeon/engine';
import { useGame } from '../store';
import '../styles/challenges.css';

export default function ChallengeHall() {
  const world = useGame((s) => s.campaignWorld);
  const active = useGame((s) => s.snapshot?.challenge);
  const runState = useGame((s) => s.runState);
  const notice = useGame((s) => s.challengeNotice);
  const send = useGame((s) => s.send);
  const openModal = useGame((s) => s.openModal);
  const [kind, setKind] = useState<ChallengeKind>(active?.kind ?? 'sokoban');
  const [difficulty, setDifficulty] = useState<Difficulty>('apprentice');
  const [level, setLevel] = useState(1);
  const [tab, setTab] = useState<'games' | 'artifacts'>('games');
  if (!world) return null;

  const state = world.chal;
  const info = CHALLENGES.find((item) => item.kind === kind)!;
  const levels = REGISTRY[kind].levels[difficulty];
  const locked = !world.techs.includes(info.tech);
  const missingCrown = kind === 'snake' && !state?.artifacts.includes('snake_crown');
  const fee = CONFIG.challenges.entry[difficulty];
  const prize = CONFIG.challenges.first[difficulty];
  const equipped = ARTIFACTS.find((art) => art.id === state?.equipped);
  const incompatible = equipped && !equipped.contexts.includes(kind);
  const busy = runState === 'RUNNING' || runState === 'PAUSED';
  const key = recordKey(kind, difficulty, level, state?.equipped ?? null);
  const best = state?.records[key];
  const partial = state?.records[key + '|parcial'];
  const history =
    state?.history
      .filter((row) => row.kind === kind)
      .slice(-5)
      .reverse() ?? [];

  return (
    <section className="chal-hall" data-testid="challenge-hall">
      <div className="chal-hall-bar">
        <nav aria-label="Áreas do salão">
          <button className={`btn ${tab === 'games' ? 'glow' : ''}`} onClick={() => setTab('games')}>
            Desafios
          </button>
          <button className={`btn ${tab === 'artifacts' ? 'glow' : ''}`} onClick={() => setTab('artifacts')}>
            Artefatos
          </button>
        </nav>
        <span data-testid="challenge-wallet">
          {state?.scales ?? 0} escamas · {state?.fragments ?? 0} fragmentos
        </span>
      </div>
      <p className="chal-notice" role="status">
        {notice}
      </p>
      {tab === 'games' ? (
        <div className="chal-hall-layout">
          <nav className="chal-catalog" aria-label="Catálogo de desafios">
            {CHALLENGES.map((item) => (
              <button
                key={item.kind}
                className="btn"
                data-testid={`challenge-choice-${item.kind}`}
                aria-pressed={item.kind === kind}
                onClick={() => {
                  setKind(item.kind);
                  setLevel(1);
                }}
              >
                <span>{item.name}</span>
                {!world.techs.includes(item.tech) && <small>Bloqueado</small>}
              </button>
            ))}
          </nav>
          <div className="chal-card">
            <h3>{info.name}</h3>
            <p>{info.description}</p>
            <ul className="chal-concepts">
              {info.concepts.map((concept) => (
                <li key={concept}>{concept}</li>
              ))}
            </ul>
            <div className="chal-options">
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
                    <option value={d} key={d}>
                      {DIFFICULTY_NAME[d]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tabuleiro
                <select value={level} onChange={(event) => setLevel(Number(event.target.value))}>
                  {levels.map((option, index) => (
                    <option key={index} value={index + 1}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <dl className="chal-facts">
              <dt>Entrada</dt>
              <dd>{fee ? `${fee} moedas` : 'Gratuita'}</dd>
              <dt>Primeira vitória</dt>
              <dd>
                {prize.coins} moedas · {prize.fragments} fragmentos
              </dd>
              <dt>Vitórias seguintes</dt>
              <dd>{CONFIG.challenges.repeat[difficulty]} moedas</dd>
              <dt>Artefato equipado</dt>
              <dd>{equipped?.name ?? 'Nenhum'}</dd>
              <dt>Modificadores compatíveis</dt>
              <dd>
                {ARTIFACTS.filter((art) => art.modifier && art.contexts.includes(kind))
                  .map((art) => art.name)
                  .join(', ')}
              </dd>
              {best && (
                <>
                  <dt>Recorde da configuração</dt>
                  <dd>
                    {best.score} pontos · {best.actions} ações · {best.ticks} ticks · {best.instructions}{' '}
                    instruções
                    {!best.measurement && ' (medição parcial)'}
                  </dd>
                </>
              )}
              {partial && (
                <>
                  <dt>Recorde anterior</dt>
                  <dd>{partial.score} pontos · medição parcial</dd>
                </>
              )}
            </dl>
            {locked && <p>Aprenda {techById(info.tech)?.name ?? info.tech} na Árvore do Conhecimento.</p>}
            {missingCrown && <p>Forje a Coroa da Serpente na aba Artefatos.</p>}
            {incompatible && <p>Retire o modificador equipado para entrar neste desafio.</p>}
            {busy && <p>Interrompa o script deste aventureiro para trocar de contexto.</p>}
            <div className="chal-actions">
              {active ? (
                <>
                  <button className="btn primary" onClick={() => openModal(null)}>
                    Ver tabuleiro
                  </button>
                  <button className="btn" disabled={busy} onClick={() => send({ type: 'challenge-leave' })}>
                    Encerrar tentativa
                  </button>
                </>
              ) : (
                <button
                  className="btn primary"
                  data-testid="challenge-enter"
                  disabled={locked || missingCrown || incompatible || busy || world.coins < fee}
                  onClick={() => send({ type: 'challenge-enter', kind, difficulty, level })}
                >
                  Entrar no desafio
                </button>
              )}
            </div>
            {history.length > 0 && (
              <section data-testid="challenge-history">
                <h4>Tentativas recentes</h4>
                <ul className="chal-history">
                  {history.map((row) => (
                    <li key={row.uid}>
                      <strong>
                        {row.status === 'COMPLETED'
                          ? 'Vitória'
                          : row.status === 'DEFEAT'
                            ? 'Derrota'
                            : 'Abandono'}
                      </strong>
                      <span>
                        {DIFFICULTY_NAME[row.difficulty]} {row.level} · {row.score} pontos
                      </span>
                      {row.rewards && <small>{row.rewards}</small>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      ) : (
        <div className="chal-artifacts">
          {ARTIFACTS.map((artifact) => {
            const owned = state?.artifacts.includes(artifact.id);
            const selected = artifact.id === state?.equipped;
            const requirement = artifact.requires.find((tech) => !world.techs.includes(tech));
            const cost = artifact.cost;
            const affordable =
              (cost.coins ?? 0) <= world.coins &&
              (cost.scales ?? 0) <= (state?.scales ?? 0) &&
              (cost.fragments ?? 0) <= (state?.fragments ?? 0);
            return (
              <article className="chal-card" key={artifact.id}>
                <h3>{artifact.name}</h3>
                <p>{artifact.description}</p>
                <p className="chal-muted">
                  {artifact.origin} {artifact.concept}.
                </p>
                {requirement && <p>Exige {techById(requirement)?.name ?? requirement}.</p>}
                <p>
                  {[
                    [cost.coins, 'moedas'],
                    [cost.scales, 'escamas'],
                    [cost.fragments, 'fragmentos'],
                  ]
                    .filter(([n]) => n)
                    .map(([n, name]) => `${n} ${name}`)
                    .join(' · ')}
                </p>
                {owned && artifact.modifier ? (
                  <button
                    className="btn"
                    onClick={() => send({ type: 'challenge-equip', id: selected ? null : artifact.id })}
                  >
                    {selected ? 'Retirar' : 'Equipar para próxima tentativa'}
                  </button>
                ) : owned ? (
                  <span className="chal-positive">Adquirido</span>
                ) : (
                  <button
                    className="btn"
                    data-testid={`craft-${artifact.id}`}
                    disabled={!!requirement || !affordable}
                    onClick={() => send({ type: 'challenge-craft', id: artifact.id })}
                  >
                    Forjar
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
