import { Portrait } from './Portrait';
import { TECHS, ENEMIES, MONSTERS, ENCOUNTERS, RESOURCE_NAMES, type Cost } from '@dungeon/engine';
import { useGame } from '../store';

const fmt = (c: Cost) =>
  Object.entries(c)
    .filter(([, v]) => v)
    .map(([k, v]) => `${v} ${RESOURCE_NAMES[k as keyof typeof RESOURCE_NAMES] ?? k}`)
    .join(' + ') || '—';

/** Bestiário: só leitura. Criaturas aparecem conforme o conhecimento correspondente é adquirido. */
export function Bestiary() {
  const { snapshot, openModal } = useGame();
  const techs = snapshot?.world.techs ?? [];
  const studied = ENEMIES.filter((e) => !e.requiredTechnology || techs.includes(e.requiredTechnology));
  const encounters = MONSTERS.filter((m) => !m.id.startsWith('splitter_') || m.id === 'splitter_large');
  const records = encounters.filter((m) => {
    const enc = ENCOUNTERS.find((e) => e.spawn.some((x) => x.type === m.id) || e.id === m.id);
    if (enc?.tech && !techs.includes(enc.tech) && !techs.includes('encounters')) return false;
    return Object.entries(snapshot?.world.encMeta.done ?? {}).some(
      ([id, d]) =>
        d.wins + d.defeats > 0 && ENCOUNTERS.find((e) => e.id === id)?.spawn.some((x) => x.type === m.id),
    );
  });
  return (
    <div className="bestiary" data-testid="bestiary">
      <h3 className="beast-sep">
        Criaturas da arena{' '}
        <span>
          {studied.length} / {ENEMIES.length}
        </span>
      </h3>
      {ENEMIES.map((e) => {
        const known = studied.includes(e);
        return (
          <article key={e.id} className={`beast ${known ? '' : 'unknown'}`} data-testid={`beast-${e.id}`}>
            <i className="swatch" style={{ background: `#${e.color.toString(16).padStart(6, '0')}` }} />
            <h3>
              {known && (e.id === 'Slime' || e.id === 'Skeleton') && (
                <Portrait id={e.id === 'Slime' ? 'slime' : 'skeleton'} />
              )}
              {known ? e.name : 'Registro bloqueado'}
            </h3>
            {known ? (
              <>
                <p>{e.description}</p>
                <dl>
                  <dt>Família</dt>
                  <dd>{e.family}</dd>
                  <dt>Vida</dt>
                  <dd>{e.maxHealth}</dd>
                  <dt>Materialização</dt>
                  <dd>{e.materializationTicks} ticks</dd>
                  <dt>Custo</dt>
                  <dd>{fmt(e.summonCost)}</dd>
                  <dt>Recompensa</dt>
                  <dd>{fmt(e.rewards)}</dd>
                  <dt>Superfície</dt>
                  <dd>{e.requiresCircle ? 'círculo mágico' : 'qualquer'}</dd>
                  <dt>Conceito</dt>
                  <dd>{e.concept}</dd>
                </dl>
                {e.requiredTechnology && (
                  <button className="btn lesson" onClick={() => openModal('grimoire', e.requiredTechnology)}>
                    Ver lição
                  </button>
                )}
              </>
            ) : (
              <p>
                Requer{' '}
                <strong>
                  {TECHS.find((t) => t.id === e.requiredTechnology)?.name ?? e.requiredTechnology}
                </strong>
              </p>
            )}
          </article>
        );
      })}
      <h3 className="beast-sep">
        Monstros de encontro{' '}
        <span>
          {records.length} / {encounters.length}
        </span>
      </h3>
      {records.length < encounters.length && (
        <p className="beast-intro">Complete um encontro para registrar os monstros que enfrentou.</p>
      )}
      {encounters.map((m, i) => {
        const registered = records.includes(m);
        return (
          <article
            key={m.id}
            className={`beast ${registered ? '' : 'unknown'}`}
            data-testid={`monster-${m.id}`}
          >
            <i className="swatch" style={{ background: `#${m.color.toString(16).padStart(6, '0')}` }} />
            <h3>{registered ? m.name : `Nº ${String(i + 1).padStart(2, '0')} · Desconhecido`}</h3>
            {registered && (
              <>
                <p>{m.description}</p>
                <dl>
                  <dt>Vida</dt>
                  <dd>{m.hp}</dd>
                  <dt>Dano</dt>
                  <dd>
                    {m.damage} ({m.dtype})
                  </dd>
                  <dt>Anúncio do golpe</dt>
                  <dd>{m.windup} ticks</dd>
                  <dt>Conceito</dt>
                  <dd>{m.concept}</dd>
                </dl>
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}
