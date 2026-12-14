import { useMemo, useState, type CSSProperties } from 'react';
import {
  BASE_SIZES,
  FACILITIES,
  FACILITY_IDS,
  INDUSTRY_RECIPES,
  ENEMIES,
  MARKET_IDS,
  MATERIALS,
  RESOURCE_NAMES,
  baseTerrain,
  facilityDef,
  footprint,
  industryRecipe,
  marketPrice,
  type Facility,
  type FacilityId,
  type IndustryRecipe,
  type ProductionJob,
} from '@dungeon/engine';
import { useGame } from '../store';

const status = {
  QUEUED: 'Na fila',
  WAITING_RESOURCES: 'Aguardando insumos',
  WAITING_ENERGY: 'Aguardando energia',
  RUNNING: 'Em processo',
  WAITING_OUTPUT: 'Saída cheia',
  READY: 'Pronto para recolher',
  COMPLETED: 'Entregue',
  CANCELLED: 'Cancelado',
} as const;

function costText(cost: Record<string, number>) {
  return Object.entries(cost)
    .map(
      ([id, count]) =>
        `${count} ${RESOURCE_NAMES[id as keyof typeof RESOURCE_NAMES] ?? MATERIALS[id as keyof typeof MATERIALS] ?? id}`,
    )
    .join(' · ');
}

function outputText({ out }: IndustryRecipe): string {
  if (out.kind === 'material') return MATERIALS[out.id];
  if (out.kind === 'resource') return RESOURCE_NAMES[out.id];
  return (
    INDUSTRY_RECIPES.find(
      (r) =>
        r.out.kind === out.kind &&
        (r.out.kind === 'gear'
          ? r.out.def === (out.kind === 'gear' ? out.def : '')
          : r.out.id === (out.kind === 'item' ? out.id : '')),
    )?.name ?? ''
  );
}

function detail(job: ProductionJob, tick: number) {
  if (job.state === 'RUNNING' && job.started !== null && job.due !== null)
    return Math.max(0, Math.min(100, Math.floor(((tick - job.started) * 100) / (job.due - job.started))));
  return ['WAITING_OUTPUT', 'READY', 'COMPLETED'].includes(job.state) ? 100 : 0;
}

function productionWindow(jobs: ProductionJob[], tick: number) {
  const start = jobs.reduce((oldest, job) => Math.min(oldest, job.created), tick);
  const periods = jobs
    .flatMap((job) =>
      job.started === null || job.state === 'CANCELLED'
        ? []
        : [{ from: job.started, until: job.blockedSince ?? tick }],
    )
    .sort((a, b) => a.from - b.from);
  let last = start;
  let working = 0;
  for (const period of periods) {
    working += Math.max(0, period.until - Math.max(last, period.from));
    last = Math.max(last, period.until);
  }
  return {
    utilization: tick === start ? 0 : Math.round((100 * working) / (tick - start)),
    idle: tick - start - working,
    blocked: jobs.reduce(
      (sum, job) =>
        sum + (job.state === 'WAITING_OUTPUT' ? tick - (job.blockedSince ?? tick) : (job.blockedTicks ?? 0)),
      0,
    ),
  };
}

const marker = (type: FacilityId) => FACILITIES[type].silhouette;

export function BasePanel() {
  const w = useGame((s) => s.campaignWorld);
  const send = useGame((s) => s.send);
  const [tab, setTab] = useState<'layout' | 'flow' | 'market'>('layout');
  const [type, setType] = useState<FacilityId>('Headquarters');
  const [selected, select] = useState<number | null>(null);
  const [tile, setTile] = useState({ x: 1, y: 1 });
  const [rotated, turn] = useState(false);
  const [relocate, setRelocate] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [recipeKey, setRecipe] = useState('concentrated_gel');
  const base = w?.base;
  const size = base?.size ?? BASE_SIZES[0];
  const squares = useMemo(
    () =>
      Array.from({ length: size * size }, (_, i) => ({
        x: i % size,
        y: size - Math.floor(i / size) - 1,
      })),
    [size],
  );
  if (!w) return null;
  const sites = base?.facilities ?? [];
  const site = sites.find((f) => f.id === selected);
  const moving = sites.find((f) => f.id === relocate);
  const chosen = moving?.type ?? type;
  const def = facilityDef(chosen)!;
  const jobs = base?.jobs ?? [];
  const local = jobs.filter((job) => job.site === site?.id);
  const unresolved = local.some((job) => !['COMPLETED', 'CANCELLED'].includes(job.state));
  const [width, height] = footprint(chosen, rotated);
  const overlaps = (x: number, y: number, item: Facility) => {
    const [wide, high] = footprint(item.type, item.rotated);
    return x < item.x + wide && x >= item.x && y < item.y + high && y >= item.y;
  };
  const placed = squares.filter(
    ({ x, y }) => x >= tile.x && x < tile.x + width && y >= tile.y && y < tile.y + height,
  );
  const fits =
    placed.length === width * height &&
    placed.every(
      ({ x, y }) =>
        baseTerrain(x, y) === 'stone' && !sites.some((f) => f.id !== relocate && overlaps(x, y, f)),
    );
  const head = sites.find((f) => f.type === 'Headquarters');
  const canPlan =
    fits &&
    (moving ? w.coins >= 5 : chosen === 'Headquarters' ? !head : !!head?.level && !head.due) &&
    (moving ||
      (Object.entries(def.cost).every(([k, n]) => w[k as keyof typeof RESOURCE_NAMES] >= n) &&
        Object.entries(def.refined ?? {}).every(
          ([k, n]) => (base?.materials[k as keyof typeof MATERIALS] ?? 0) >= n,
        )));
  const selectedRecipe = industryRecipe(recipeKey)!;
  const inputKeys = Object.keys({ ...selectedRecipe.cost, ...selectedRecipe.material });
  const trackedResources = new Set([
    ...Object.keys(selectedRecipe.cost),
    ...(selectedRecipe.energy ? ['energy'] : []),
    ...(selectedRecipe.out.kind === 'resource' ? [selectedRecipe.out.id] : []),
  ]);
  const ledger = w.eco.ledger;
  const upstream = INDUSTRY_RECIPES.filter(
    (recipe) =>
      (recipe.out.kind === 'material' || recipe.out.kind === 'resource') && inputKeys.includes(recipe.out.id),
  );
  const creatures = ENEMIES.filter(
    (enemy) =>
      Object.keys(enemy.rewards).some((key) => inputKeys.includes(key)) ||
      (enemy.id === 'EnergyElemental' && (selectedRecipe.energy > 0 || inputKeys.includes('energy'))),
  );
  const market = base?.market;
  const running = jobs.filter((j) => j.state === 'RUNNING').length;
  const blocked = jobs.filter((j) => j.state.startsWith('WAITING')).length;
  const fulfilled = jobs.filter((j) => j.state === 'READY').length;
  const delivered = jobs.filter((j) => j.state === 'COMPLETED');
  const pending = jobs.filter((j) => j.state === 'QUEUED' || j.state.startsWith('WAITING')).length;
  const production = productionWindow(local, w.tick);
  const choose = (id: number) => {
    select(id);
    setRelocate(null);
    setConfirm(false);
  };

  return (
    <section className="base-panel" data-testid="base-panel">
      <div className="base-top">
        <nav aria-label="Áreas da base">
          <button className={tab === 'layout' ? 'on' : ''} onClick={() => setTab('layout')}>
            Planta
          </button>
          <button
            className={tab === 'flow' ? 'on' : ''}
            data-testid="base-flow"
            onClick={() => setTab('flow')}
          >
            Cadeias produtivas
          </button>
          <button
            className={tab === 'market' ? 'on' : ''}
            data-testid="base-market"
            onClick={() => setTab('market')}
          >
            Mercado
          </button>
        </nav>
        <div className="base-meter" aria-label="Energia da base">
          <span>Energia arcana</span>
          <meter min={0} max={w.eco.caps.energy} value={Math.min(w.energy, w.eco.caps.energy)} />
          <b>
            {w.energy}/{w.eco.caps.energy}
          </b>
        </div>
      </div>
      {tab === 'layout' && (
        <div className="base-layout">
          <section className="base-board" aria-label="Planta da base">
            <header>
              <div>
                <h3>Planta da base</h3>
                <span data-testid="base-size">
                  {size} × {size} · {sites.length} instalações
                </span>
              </div>
              {head && (
                <button
                  className="btn ghost"
                  onClick={() => send({ type: 'base-project', action: 'resume' })}
                >
                  Ativar base
                </button>
              )}
            </header>
            <div className="base-grid-viewport">
              <div
                className="base-grid"
                style={
                  {
                    '--base-size': size,
                    '--base-row': `${Math.max(26, Math.min(54, Math.floor(414 / size)))}px`,
                  } as CSSProperties
                }
              >
                {squares.map(({ x, y }) => (
                  <button
                    type="button"
                    key={`${x},${y}`}
                    className={`base-cell ${baseTerrain(x, y)} ${placed.some((p) => p.x === x && p.y === y) ? (fits ? 'placement' : 'conflict') : ''}`}
                    data-testid={`base-cell-${x}-${y}`}
                    aria-label={`Terreno ${x}, ${y}`}
                    style={{ gridColumn: x + 1, gridRow: size - y }}
                    onClick={() => {
                      setTile({ x, y });
                      select(null);
                      setConfirm(false);
                    }}
                  />
                ))}
                {sites.map((f) => {
                  const [wide, high] = footprint(f.type, f.rotated);
                  const busy = jobs.some((job) => job.site === f.id && job.state === 'RUNNING');
                  const waiting = jobs.some((job) => job.site === f.id && job.state.startsWith('WAITING'));
                  return (
                    <button
                      type="button"
                      key={f.id}
                      className={`base-site ${selected === f.id ? 'selected' : ''}`}
                      style={{
                        gridColumn: `${f.x + 1} / span ${wide}`,
                        gridRow: `${size - f.y - high + 1} / span ${high}`,
                      }}
                      aria-label={`${FACILITIES[f.type].name}, nível ${f.level}`}
                      data-testid={`facility-${f.id}`}
                      data-state={f.due ? 'building' : waiting ? 'waiting' : busy ? 'working' : 'ready'}
                      onClick={() => choose(f.id)}
                    >
                      <i className="base-glyph" data-shape={marker(f.type)} aria-hidden />
                      <span>{f.due ? (f.level ? 'Melhoria' : 'Obra') : `N${f.level}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="base-grid-legend">
              <span>Pedra</span>
              <span>Caminho</span>
              <span>Obra</span>
              <span>Produção</span>
              <span>Bloqueio</span>
            </div>
          </section>
          <aside className="base-inspector">
            {site ? (
              <>
                <div className="base-inspector-title">
                  <i className="base-glyph" data-shape={marker(site.type)} aria-hidden />
                  <div>
                    <h3>{FACILITIES[site.type].name}</h3>
                    <span>
                      {site.due ? (site.level ? 'Em aprimoramento' : 'Em construção') : `Nível ${site.level}`}{' '}
                      · ({site.x}, {site.y})
                    </span>
                  </div>
                </div>
                <p>{FACILITIES[site.type].description}</p>
                {site.due > 0 && (
                  <label>
                    Conclusão no tick {site.due}
                    <progress
                      value={Math.max(0, Math.min(site.due - site.started, w.tick - site.started))}
                      max={site.due - site.started}
                    />
                  </label>
                )}
                {site.level > 0 && !site.due && (
                  <div className="base-inspector-controls">
                    <button
                      className="btn"
                      disabled={unresolved || site.level >= FACILITIES[site.type].maxLevel}
                      onClick={() => send({ type: 'base-project', action: 'upgrade', id: site.id })}
                    >
                      Aprimorar
                    </button>
                    <button
                      className="btn"
                      disabled={unresolved}
                      onClick={() => {
                        setRelocate(site.id);
                        select(null);
                        setTile({ x: site.x, y: site.y });
                        turn(site.rotated);
                      }}
                    >
                      Reposicionar
                    </button>
                    <button
                      className="btn ghost"
                      onClick={() =>
                        send({
                          type: 'base-control',
                          action: 'pause',
                          id: site.id,
                          value: site.paused ? 0 : 1,
                        })
                      }
                    >
                      {site.paused ? 'Retomar' : 'Pausar'}
                    </button>
                    {site.type === 'Headquarters' ? (
                      <button
                        className="btn ghost"
                        disabled={size === 32 || site.level <= BASE_SIZES.indexOf(size)}
                        onClick={() => send({ type: 'base-project', action: 'expand' })}
                      >
                        Expandir planta
                      </button>
                    ) : (
                      <button className="btn ghost" disabled={unresolved} onClick={() => setConfirm(true)}>
                        Desmontar
                      </button>
                    )}
                    {confirm && (
                      <button
                        className="btn"
                        onClick={() => {
                          send({ type: 'base-project', action: 'dismantle', id: site.id });
                          select(null);
                          setConfirm(false);
                        }}
                      >
                        Confirmar desmontagem
                      </button>
                    )}
                  </div>
                )}
                {site.level > 0 && (
                  <label className="base-select">
                    Prioridade
                    <select
                      value={site.priority}
                      onChange={(event) =>
                        send({
                          type: 'base-control',
                          action: 'priority',
                          id: site.id,
                          value: Number(event.target.value),
                        })
                      }
                    >
                      {Array.from({ length: 19 }, (_, i) => i - 9).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="base-jobs" data-testid="base-job-list">
                  {local.slice(-15).map((job) => (
                    <article key={job.id} data-testid={`base-job-${job.id}`} data-state={job.state}>
                      <div>
                        <b>{industryRecipe(job.recipe)?.name}</b>
                        <span>×{job.count}</span>
                      </div>
                      <div>
                        <small>{status[job.state]}</small>
                        <small>#{job.id}</small>
                      </div>
                      <progress max={100} value={detail(job, w.tick)} />
                    </article>
                  ))}
                </div>
                {INDUSTRY_RECIPES.some((r) => r.facility === site.type) && (
                  <>
                    <button
                      className="btn ghost"
                      onClick={() => {
                        setRecipe(INDUSTRY_RECIPES.find((r) => r.facility === site.type)!.id);
                        setTab('flow');
                      }}
                    >
                      Ver receitas
                    </button>
                    <details>
                      <summary>Atividade recente</summary>
                      <dl aria-label="Atividade dos trabalhos registrados">
                        <dt>Utilização</dt>
                        <dd>{production.utilization}%</dd>
                        <dt>Sem produção</dt>
                        <dd>{production.idle} ticks</dd>
                        <dt>Espera acumulada por saída</dt>
                        <dd>{production.blocked} ticks</dd>
                      </dl>
                    </details>
                  </>
                )}
              </>
            ) : (
              <>
                <h3>{moving ? 'Reposicionar instalação' : 'Projeto de construção'}</h3>
                {!moving && (
                  <label className="base-select">
                    Instalação
                    <select
                      value={type}
                      onChange={(event) => setType(event.target.value as FacilityId)}
                      data-testid="base-choice"
                    >
                      {FACILITY_IDS.filter((id) => w.techs.includes(FACILITIES[id].tech)).map((id) => (
                        <option key={id} value={id}>
                          {FACILITIES[id].name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <i className="base-glyph base-preview" data-shape={marker(chosen)} aria-hidden />
                <h4>{def.name}</h4>
                <p>{def.description}</p>
                <dl>
                  <dt>Área</dt>
                  <dd>
                    {width} × {height}
                  </dd>
                  <dt>Origem</dt>
                  <dd>
                    {tile.x}, {tile.y}
                  </dd>
                  <dt>Custo</dt>
                  <dd>{moving ? '5 Moedas' : costText({ ...def.cost, ...def.refined })}</dd>
                </dl>
                <label className="base-rotate">
                  <input type="checkbox" checked={rotated} onChange={(event) => turn(event.target.checked)} />{' '}
                  Girar planta
                </label>
                <button
                  className="btn primary"
                  data-testid="base-build"
                  disabled={!canPlan}
                  onClick={() => {
                    if (moving) {
                      send({ type: 'base-place', id: moving.id, ...tile, rotated });
                      choose(moving.id);
                    } else send({ type: 'base-build', facility: type, ...tile, rotated });
                  }}
                >
                  {moving ? 'Confirmar posição' : 'Construir'}
                </button>
                {moving && (
                  <button className="btn ghost" onClick={() => choose(moving.id)}>
                    Cancelar
                  </button>
                )}
              </>
            )}
          </aside>
        </div>
      )}
      {tab === 'flow' && (
        <section className="base-flow" data-testid="base-production-graph">
          <h3>Fluxo de produção</h3>
          <label className="base-select">
            Receita{' '}
            <select value={recipeKey} onChange={(event) => setRecipe(event.target.value)}>
              {INDUSTRY_RECIPES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <div className="base-flow-nodes">
            <article>
              <h4>Insumos</h4>
              <p>{costText({ ...selectedRecipe.cost, ...selectedRecipe.material })}</p>
              <small>{selectedRecipe.energy} energia por unidade</small>
            </article>
            <article>
              <h4>{FACILITIES[selectedRecipe.facility].name}</h4>
              <p>{selectedRecipe.name}</p>
              <small>{selectedRecipe.ticks} ticks por unidade no nível 1</small>
            </article>
            <article>
              <h4>Saída</h4>
              <p>{outputText(selectedRecipe)}</p>
              <small>
                {jobs.filter((job) => job.recipe === recipeKey && job.state === 'READY').length} lotes prontos
              </small>
            </article>
          </div>
          {(upstream.length > 0 || creatures.length > 0) && (
            <div className="base-upstream">
              <h4>Origem dos insumos</h4>
              {creatures.map((enemy) => (
                <span key={enemy.id}>{enemy.name}</span>
              ))}
              {upstream.map((recipe) => (
                <button className="btn ghost" key={recipe.id} onClick={() => setRecipe(recipe.id)}>
                  {recipe.name}
                </button>
              ))}
            </div>
          )}
          <dl className="base-bottlenecks">
            <div>
              <dt>Em processo</dt>
              <dd>{running}</dd>
            </div>
            <div>
              <dt>Bloqueados</dt>
              <dd>{blocked}</dd>
            </div>
            <div>
              <dt>Saídas prontas</dt>
              <dd>{fulfilled}</dd>
            </div>
            <div>
              <dt>Energia usada</dt>
              <dd>{base?.energyUsed ?? 0}</dd>
            </div>
            <div>
              <dt>Pendentes</dt>
              <dd>{pending}</dd>
            </div>
            <div>
              <dt>Entregues no histórico</dt>
              <dd>{delivered.length}</dd>
            </div>
          </dl>
          {trackedResources.size > 0 && (
            <details>
              <summary>Fluxo de insumos compartilhados</summary>
              <dl>
                {[...trackedResources].map((id) => {
                  const resource = id as keyof typeof RESOURCE_NAMES;
                  const produced = ledger.produced[resource];
                  const consumed = ledger.consumed[resource];
                  const wasted = ledger.wasted[resource];
                  return (
                    <div key={resource}>
                      <dt>{RESOURCE_NAMES[resource]}</dt>
                      <dd>
                        {w[resource]} em estoque · {produced} produzidos · {consumed} consumidos · {wasted}{' '}
                        descartados · saldo do fluxo {produced - consumed - wasted}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </details>
          )}
        </section>
      )}
      {tab === 'market' && (
        <section data-testid="base-market-panel" className="base-market">
          <h3>Mercado local</h3>
          {market ? (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Mercadoria</th>
                    <th>Estoque local</th>
                    <th>Compra</th>
                    <th>Venda</th>
                  </tr>
                </thead>
                <tbody>
                  {MARKET_IDS.map((id) => (
                    <tr key={id}>
                      <td>{RESOURCE_NAMES[id]}</td>
                      <td>{market.stock[id]}</td>
                      <td>{marketPrice(id, market.stock[id], 'buy')} moedas</td>
                      <td>{marketPrice(id, market.stock[id], 'sell')} moedas</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <h4>Transações</h4>
              {market.history
                .slice(-8)
                .reverse()
                .map((entry, i) => (
                  <p key={i}>
                    {entry.side === 'buy' ? 'Compra' : 'Venda'} · {entry.count}{' '}
                    {RESOURCE_NAMES[entry.resource]} · {entry.coins} moedas · tick {entry.tick}
                  </p>
                ))}
            </>
          ) : (
            <p>Construa um Mercado para consultar cotações e negociar por código.</p>
          )}
        </section>
      )}
      <footer className="base-stock">
        <span>
          <b>{w.coins}</b> moedas
        </span>
        {Object.entries(MATERIALS).map(([key, name]) => (
          <span key={key}>
            <b>{base?.materials[key as keyof typeof MATERIALS] ?? 0}</b> {name}
          </span>
        ))}
      </footer>
    </section>
  );
}
