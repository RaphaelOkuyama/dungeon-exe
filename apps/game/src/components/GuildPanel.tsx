import { useState } from 'react';
import { recruitCost, RESOURCE_NAMES } from '@dungeon/engine';
import type { RunState } from '../runtime/session';
import { useGame } from '../store';

const STATES: Record<RunState, string> = {
  IDLE: 'Parado',
  RUNNING: 'Executando',
  PAUSED: 'Pausado',
  COMPLETED: 'Concluído',
  ERROR: 'Erro',
};

export function GuildPanel() {
  const { snapshot, selected, drafts, campaignWorld, send, selectAdventurer, setCode, openModal } = useGame();
  const [name, setName] = useState('');
  const [edit, setEdit] = useState<{ id: number; name: string; role: string } | null>(null);
  const [copyTo, setCopyTo] = useState<number | null>(null);
  const guild = snapshot?.guild;
  if (!guild) return null;
  const services = campaignWorld?.guild?.services;
  const members = campaignWorld?.guild?.members;
  const tick = campaignWorld?.tick ?? 0;
  const label = (id: number) => guild.members.find((m) => m.id === id)?.name ?? `#${id}`;
  const ledger = campaignWorld?.eco.ledger;
  const isFull = guild.members.length >= guild.capacity;
  const cost = recruitCost(guild.members.length + 1);
  const affordable =
    (campaignWorld?.coins ?? 0) >= (cost.coins ?? 0) &&
    (campaignWorld?.jelly ?? 0) >= (cost.jelly ?? 0) &&
    (campaignWorld?.bones ?? 0) >= (cost.bones ?? 0) &&
    (campaignWorld?.crystals ?? 0) >= (cost.crystals ?? 0);
  return (
    <section className="guild-panel" data-testid="guild-panel" aria-label={guild.name}>
      <div className="guild-actions">
        <strong data-testid="guild-capacity">
          {guild.name} · {guild.members.length}/{guild.capacity}
        </strong>
        <button
          className="btn"
          data-testid="guild-run"
          onClick={() =>
            send({
              type: 'run-all',
              scripts: guild.members
                .map(({ id }) => ({
                  id,
                  code: drafts[id] ?? campaignWorld?.guild?.members[id - 2]?.code ?? '',
                }))
                .filter((script) => script.code.trim()),
            })
          }
        >
          Executar guilda
        </button>
        <button
          className="btn"
          data-testid="guild-pause"
          onClick={() => send({ type: 'world-pause', paused: !guild.paused })}
        >
          {guild.paused ? 'Retomar mundo' : 'Pausar mundo'}
        </button>
        <button className="btn" data-testid="guild-stop" onClick={() => send({ type: 'stop-all' })}>
          Interromper todos
        </button>
      </div>
      {!isFull && (
        <form
          className="guild-actions"
          onSubmit={(event) => {
            event.preventDefault();
            if (!affordable || !name.trim()) return;
            send({ type: 'recruit', name });
            setName('');
          }}
        >
          <label>
            Novo aventureiro{' '}
            <input maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <button
            className="btn"
            type="submit"
            data-testid="guild-recruit"
            disabled={!affordable || !name.trim()}
          >
            Recrutar
          </button>
          <span>
            {cost.coins} moedas · {cost.jelly} gelatina
            {cost.bones ? ` · ${cost.bones} ossos · ${cost.crystals} cristal` : ''}
          </span>
        </form>
      )}
      {ledger && guild.members.length > 1 && (
        <small>
          {guild.members.filter((m) => m.status === 'RUNNING' && !m.waiting).length} ativos ·{' '}
          {guild.members.filter((m) => m.waiting).length} em espera ·{' '}
          {guild.members.filter((m) => m.status === 'PAUSED').length} pausados ·{' '}
          {guild.members.filter((m) => m.status === 'ERROR').length} em erro
        </small>
      )}
      {!!guild.deadlocked.length && (
        <p role="status" className="warn" data-testid="guild-deadlock">
          Espera circular entre {guild.deadlocked.map(label).join(', ')}. Os prazos continuam no relógio da
          campanha.
        </p>
      )}
      {services && (
        <details data-testid="guild-services" className="guild-services">
          <summary>
            Coordenação · {services.messages.length} mensagens · {services.tasks.length} tarefas
          </summary>
          <div className="guild-roster">
            <section className="eco-row" data-testid="guild-reservations">
              <h4>Reservas</h4>
              {services.reservations.slice(-12).map((r) => (
                <div key={r.id}>
                  #{r.id} · {label(r.actor)} · {r.remaining}/{r.amount} {RESOURCE_NAMES[r.resource]} ·{' '}
                  {r.state} · tick {r.expires}
                </div>
              ))}
              {services.tiles?.map((tile) => (
                <div key={`${tile.x},${tile.y}`}>
                  ({tile.x}, {tile.y}) · {label(tile.actor)} · tick {tile.until}
                </div>
              ))}
            </section>
            <section className="eco-row" data-testid="guild-messages">
              <h4>Caixas de entrada</h4>
              {services.messages.slice(-12).map((m) => (
                <div key={m.id}>
                  {label(m.from)} → {label(m.to)} · {m.at > tick ? `tick ${m.at}` : 'Disponível'}
                </div>
              ))}
            </section>
            <section className="eco-row" data-testid="guild-locks">
              <h4>Locks e semáforos</h4>
              {services.locks
                .filter((l) => l.owners.length || l.waiting.length)
                .map((l) => (
                  <div key={l.key}>
                    {l.key.slice(2)} · {l.owners.length}/{l.capacity} · fila{' '}
                    {l.waiting.map((w) => label(w.actor)).join(', ') || 'vazia'}
                  </div>
                ))}
            </section>
            <section className="eco-row" data-testid="guild-tasks">
              <h4>Filas de trabalho</h4>
              {services.tasks.slice(-12).map((t) => (
                <div key={t.id}>
                  #{t.id} · {t.queue} · {t.status} · tentativa {t.attempts}
                  {t.owner && ` · ${label(t.owner.actor)}`}
                </div>
              ))}
            </section>
            {ledger && (
              <section className="eco-row">
                <h4>Economia coletiva</h4>
                <dl>
                  {Object.entries(RESOURCE_NAMES).flatMap(([id, name]) => {
                    const key = id as keyof typeof ledger.produced;
                    const produced = ledger.produced[key];
                    const consumed = ledger.consumed[key];
                    return produced || consumed
                      ? [
                          <dt key={id}>{name}</dt>,
                          <dd key={`total-${id}`}>
                            +{produced} / −{consumed}
                          </dd>,
                        ]
                      : [];
                  })}
                </dl>
              </section>
            )}
          </div>
        </details>
      )}
      <ul className="guild-roster">
        {guild.members.map((member) => {
          const data = member.id === 1 ? campaignWorld : members?.[member.id - 2];
          const task = services?.tasks.find((item) => item.owner?.actor === member.id);
          const context =
            data?.dun.active ??
            data?.enc?.id ??
            (data && 'team' in data && data.team ? campaignWorld?.enc?.id : undefined);
          return (
            <li
              key={member.id}
              className="eco-row"
              data-testid={`adventurer-${member.id}`}
              data-state={member.status}
            >
              {edit?.id === member.id ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    send({ type: 'member', ...edit });
                    setEdit(null);
                  }}
                >
                  <label>
                    Nome{' '}
                    <input
                      required
                      maxLength={60}
                      value={edit.name}
                      onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                    />
                  </label>
                  <label>
                    Função{' '}
                    <input
                      maxLength={80}
                      value={edit.role}
                      onChange={(e) => setEdit({ ...edit, role: e.target.value })}
                    />
                  </label>
                  <button className="btn" type="submit">
                    Salvar perfil
                  </button>
                </form>
              ) : (
                <>
                  <h4>{member.name}</h4>
                  {member.role && <small>{member.role}</small>}
                  <dl>
                    <dt>Execução</dt>
                    <dd>
                      {STATES[member.status]}
                      {member.errorLine && ` na linha ${member.errorLine}`}
                    </dd>
                    <dt>Nível</dt>
                    <dd>{member.level}</dd>
                    <dt>Vida / mana</dt>
                    <dd>
                      {member.hp} / {member.mana}
                    </dd>
                    <dt>Contexto</dt>
                    <dd>{context ?? (data?.training.active ? 'Treino' : 'Produção')}</dd>
                    {member.waiting && (
                      <>
                        <dt>Espera</dt>
                        <dd>
                          {member.waiting === 'message'
                            ? 'Mensagem'
                            : `Permissão · ${member.waitLabel ?? ''}`}
                        </dd>
                      </>
                    )}
                    {task && (
                      <>
                        <dt>Tarefa</dt>
                        <dd>
                          #{task.id} · {task.queue}
                        </dd>
                      </>
                    )}
                    {member.nextTick !== null && (
                      <>
                        <dt>Próximo tick</dt>
                        <dd>{member.nextTick}</dd>
                      </>
                    )}
                  </dl>
                  <div className="guild-actions">
                    <button
                      className="btn"
                      aria-pressed={selected === member.id}
                      data-testid={`select-adventurer-${member.id}`}
                      onClick={() => {
                        selectAdventurer(member.id);
                        openModal(null);
                      }}
                    >
                      Abrir editor
                    </button>
                    <button className="btn ghost" onClick={() => setEdit(member)}>
                      Editar perfil
                    </button>
                    {selected !== member.id && (
                      <button className="btn ghost" onClick={() => setCopyTo(member.id)}>
                        Copiar script
                      </button>
                    )}
                  </div>
                  {copyTo === member.id && (
                    <div className="guild-actions">
                      <span>
                        Substituir o script de {member.name} pelo de {label(selected)}?
                      </span>
                      <button
                        className="btn"
                        onClick={() => {
                          const source = useGame.getState().code;
                          selectAdventurer(member.id);
                          setCode(source);
                          setCopyTo(null);
                          openModal(null);
                        }}
                      >
                        Confirmar cópia
                      </button>
                      <button className="btn ghost" onClick={() => setCopyTo(null)}>
                        Cancelar
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
