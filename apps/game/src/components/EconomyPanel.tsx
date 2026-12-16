import { useState } from 'react';
import {
  RESOURCES,
  RESOURCE_NAMES,
  UPGRADES,
  WINDOW_TICKS,
  upgradeCost,
  windowStat,
  type Cost,
  type ResourceId,
} from '@dungeon/engine';
import { useGame } from '../store';
import { ProductionChain } from './ProductionChain';

const fmtCost = (c: Cost) =>
  Object.entries(c)
    .filter(([, v]) => v)
    .map(([k, v]) => `${v} ${RESOURCE_NAMES[k as ResourceId] ?? k}`)
    .join(' + ');
const perMin = (n: number, observedTicks: number) => (observedTicks > 0 ? (n * 6000) / observedTicks : 0);
const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±');

/** Painel econômico: só lê o que o motor contabilizou. Estimativas são identificadas como tal. */
export function EconomyPanel() {
  const { snapshot, prevStats, send } = useGame();
  const [win, setWin] = useState<'minute' | 'five' | 'session'>('minute');
  const w = snapshot?.world;
  if (!w) return null;
  const has = (t: string) => w.techs.includes(t);
  const e = w.eco;
  const rows = RESOURCES.filter(
    (r) => (!r.unlockedBy || has(r.unlockedBy) || w[r.id] > 0) && r.id !== 'coins',
  );
  const all = [RESOURCES[0]!, ...rows];
  return (
    <div className="economy" data-testid="economy">
      <div className="eco-win">
        <button
          className={`btn ${win === 'minute' ? 'primary' : ''}`}
          data-testid="win-minute"
          onClick={() => setWin('minute')}
        >
          Último minuto
        </button>
        <button
          className={`btn ${win === 'five' ? 'primary' : ''}`}
          data-testid="win-five"
          onClick={() => setWin('five')}
        >
          Últimos 5 min
        </button>
        <button
          className={`btn ${win === 'session' ? 'primary' : ''}`}
          data-testid="win-session"
          title="Tempo simulado desde que este jogo foi aberto ou carregado. Reinicia ao recarregar; o total acumulado não."
          onClick={() => setWin('session')}
        >
          Sessão atual
        </button>
      </div>
      <div className="eco-rows">
        {all.map((r) => {
          const sb = snapshot!.session;
          const st =
            win === 'session'
              ? {
                  produced: e.ledger.produced[r.id] - (sb.produced[r.id] ?? 0),
                  consumed: e.ledger.consumed[r.id] - (sb.consumed[r.id] ?? 0),
                  wasted: e.ledger.wasted[r.id] - (sb.wasted[r.id] ?? 0),
                  observed: w.tick - sb.startTick,
                }
              : windowStat(e.ledger, w.tick, r.id, WINDOW_TICKS[win]);
          const p = perMin(st.produced, st.observed);
          const c = perMin(st.consumed, st.observed);
          const net = p - c - perMin(st.wasted, st.observed);
          const cap = r.capped ? (r.id === 'energy' ? e.caps.energy : e.caps.water) : null;
          const left = net < -0.05 && st.observed >= 3000 ? Math.floor(w[r.id] / -net) : null;
          return (
            <article key={r.id} className="eco-row" data-testid={`eco-${r.id}`}>
              <h4>
                <span aria-hidden="true">{r.icon}</span> {r.name}
              </h4>
              <dl>
                <dt>Estoque</dt>
                <dd>
                  {w[r.id]}
                  {cap !== null ? ` / ${cap}${w[r.id] >= cap ? ' (cheio)' : ''}` : ''}
                </dd>
                <dt>Produção</dt>
                <dd>+{p.toFixed(1)}/min</dd>
                <dt>Consumo</dt>
                <dd>−{c.toFixed(1)}/min</dd>
                <dt>Saldo líquido</dt>
                <dd data-testid={`eco-net-${r.id}`}>
                  {sign(net)}
                  {Math.abs(net).toFixed(1)}/min {net > 0.05 ? '▲' : net < -0.05 ? '▼' : '■'}
                </dd>
                <dt>Desperdício</dt>
                <dd>{st.wasted}</dd>
                <dt>Total acumulado (todas as sessões): produzido / consumido</dt>
                <dd>
                  {e.ledger.produced[r.id]} / {e.ledger.consumed[r.id]}
                </dd>
              </dl>
              {left !== null && (
                <p className="warn">
                  ⚠ Estimativa pelo ritmo recente: esgota em ~{Math.max(1, Math.round(left))} min.
                </p>
              )}
              <small>Intervalo observado: {Math.round(st.observed / 100)} s simulados.</small>
            </article>
          );
        })}
      </div>

      {has('energy_control') && (
        <section className="eco-energy" data-testid="energy-control">
          <h3>Controle de energia</h3>
          <div role="group" aria-label="Modo de consumo">
            {(
              [
                ['off', 'Desligado'],
                ['auto', 'Automático'],
                ['reserve', 'Com reserva'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                className={`btn ${e.energyMode === m ? 'primary' : ''}`}
                data-testid={`energy-mode-${m}`}
                aria-pressed={e.energyMode === m}
                disabled={m === 'reserve' && !has('energy_reserve')}
                onClick={() => send({ type: 'energy', mode: m })}
              >
                {label}
              </button>
            ))}
          </div>
          {has('energy_reserve') && (
            <label>
              Reserva mínima:{' '}
              <input
                type="number"
                min={0}
                max={e.caps.energy}
                value={e.energyReserve}
                data-testid="energy-reserve"
                onChange={(ev) =>
                  send({ type: 'energy', reserve: Math.max(0, Math.floor(Number(ev.target.value) || 0)) })
                }
              />
            </label>
          )}
          <p data-testid="energy-active">{e.energyActive ? '⚡ Energizado agora' : '○ Velocidade normal'}</p>
        </section>
      )}

      <section className="eco-upgrades" data-testid="eco-upgrades">
        <h3>Melhorias repetíveis</h3>
        {UPGRADES.filter((u) => has(u.requires)).length === 0 && <p>Nenhuma melhoria disponível ainda.</p>}
        {UPGRADES.filter((u) => has(u.requires)).map((u) => {
          const lvl = e.upgrades[u.id] ?? 0;
          const cost = lvl < u.max ? upgradeCost(u, lvl) : null;
          return (
            <div key={u.id} className="upgrade" data-testid={`upgrade-${u.id}`}>
              <b>{u.name}</b> — nível {lvl}/{u.max}
              <small> {u.effect}</small>
              {cost ? (
                <button
                  className="btn"
                  data-testid={`buy-upgrade-${u.id}`}
                  onClick={() => send({ type: 'upgrade', id: u.id })}
                >
                  Melhorar: {w.coins >= cost.coins ? '' : '✗ '}
                  {cost.coins} moedas
                  {fmtCost({ ...cost, coins: 0 }) ? ` + ${fmtCost({ ...cost, coins: 0 })}` : ''}
                </button>
              ) : (
                <em> nível máximo</em>
              )}
            </div>
          );
        })}
      </section>

      <section className="eco-bottlenecks" data-testid="bottleneck-telemetry">
        <h3>Telemetria de gargalos</h3>
        {(() => {
          const st = snapshot!.stats;
          const total = Math.max(1, st.ticks);
          const waste = st.ticksMiss + st.ticksInvalid;
          const compute = Math.max(
            0,
            st.ticks - (st.ticksAttack + st.ticksMove + st.ticksCollect + st.ticksSummon + waste),
          );
          const segments = [
            { id: 'attack', label: 'Ataque', ticks: st.ticksAttack, color: '#4ade80' },
            { id: 'move', label: 'Movimento', ticks: st.ticksMove, color: '#60a5fa' },
            { id: 'collect', label: 'Coleta', ticks: st.ticksCollect, color: '#fbbf24' },
            { id: 'summon', label: 'Invocação', ticks: st.ticksSummon, color: '#a78bfa' },
            { id: 'waste', label: 'Desperdício', ticks: waste, color: '#f87171' },
            { id: 'compute', label: 'Código/Espera', ticks: compute, color: '#64748b' },
          ];
          const pct = (n: number) => Math.round((n / total) * 100);
          const eff = (s: typeof st) => {
            const t = Math.max(1, s.ticks);
            const useful = s.ticksAttack + s.ticksMove + s.ticksCollect + s.ticksSummon;
            return Math.round((useful / t) * 100);
          };
          const alerts: string[] = [];
          if (st.ticks > 0 && waste / total >= 0.1)
            alerts.push(
              `Golpes no vazio/ações inválidas consumiram ${pct(waste)}% dos ticks — use sensores (can_attack, can_collect).`,
            );
          if (st.skeletonAdjSlow > 0)
            alerts.push(
              `Esqueletos adjacentes perderam velocidade (${st.skeletonAdjSlow} ticks sob penalidade) — use padrão xadrez (x + y) % 2 == 0.`,
            );
          if (st.crystalUnblessedSlow > 0)
            alerts.push(
              `Cristais sem Água Sagrada materializaram 2× mais devagar (${st.crystalUnblessedSlow} ticks) — aplique use_water().`,
            );
          if (st.circleDegraded > 0)
            alerts.push(
              `${st.circleDegraded} círculo(s) mágico(s) desgastaram após 3 invocações — cheque get_tile_type() e reprepare.`,
            );
          if ((w.economyVersion ?? 1) >= 2 && w.level >= 5)
            alerts.push(
              'Arena de produção não concede XP acima do nível 5 (economia v2) — evolua no Campo de Treinamento ou Masmorras.',
            );
          return (
            <>
              <div
                style={{
                  display: 'flex',
                  height: 12,
                  borderRadius: 6,
                  overflow: 'hidden',
                  background: '#1e293b',
                  marginBottom: 8,
                }}
                aria-label="Distribuição de ticks da execução atual"
              >
                {segments.map((seg) =>
                  seg.ticks > 0 ? (
                    <div
                      key={seg.id}
                      style={{ width: `${(seg.ticks / total) * 100}%`, background: seg.color }}
                      title={`${seg.label}: ${seg.ticks} ticks (${pct(seg.ticks)}%)`}
                    />
                  ) : null,
                )}
              </div>
              <div
                style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', fontSize: 12, marginBottom: 8 }}
              >
                {segments.map((seg) => (
                  <span key={seg.id}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 8,
                        height: 8,
                        borderRadius: 2,
                        background: seg.color,
                        marginRight: 4,
                      }}
                    />
                    {seg.label}: <b>{pct(seg.ticks)}%</b> ({seg.ticks})
                  </span>
                ))}
              </div>
              {alerts.length > 0 ? (
                <ul style={{ margin: '6px 0', paddingLeft: 18, fontSize: 12 }}>
                  {alerts.map((a, idx) => (
                    <li key={idx} className="warn">
                      ⚠ {a}
                    </li>
                  ))}
                </ul>
              ) : (
                <small>Sem gargalos críticos detectados nesta execução.</small>
              )}
              {prevStats && (
                <div
                  data-testid="run-comparator"
                  style={{
                    marginTop: 10,
                    paddingTop: 8,
                    borderTop: '1px solid rgba(148,163,184,0.2)',
                    fontSize: 12,
                  }}
                >
                  <b>Comparador (execução atual vs anterior):</b>{' '}
                  <span>
                    Eficiência útil: <b>{eff(st)}%</b> ({sign(eff(st) - eff(prevStats))}
                    {Math.abs(eff(st) - eff(prevStats))} pp) · Ticks: <b>{st.ticks}</b> (anterior:{' '}
                    {prevStats.ticks}) · Desperdício: <b>{waste}</b> (anterior:{' '}
                    {prevStats.ticksMiss + prevStats.ticksInvalid})
                  </span>
                </div>
              )}
            </>
          );
        })()}
      </section>

      <section className="eco-chain" data-testid="eco-chain">
        <h3>Cadeias de produção</h3>
        <ProductionChain
          owned={has}
          stock={w}
          net={Object.fromEntries(
            RESOURCES.map((r) => {
              const s = windowStat(e.ledger, w.tick, r.id, WINDOW_TICKS.minute);
              return [r.id, perMin(s.produced - s.consumed - s.wasted, s.observed)];
            }),
          )}
        />
        <small>
          Derivada do catálogo de criaturas, receitas e fonte. ⚠ marca gargalo (estoque zerado ou saldo
          negativo no último minuto); 🔒 marca processo ainda bloqueado.
        </small>
      </section>
    </div>
  );
}
