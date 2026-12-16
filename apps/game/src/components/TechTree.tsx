import { materials, requirement } from './techAvailability';
import { useEffect, useMemo, useRef, useLayoutEffect, useState } from 'react';
import { CATEGORIES, TECHS, TECH_MASTERY, techCost, techStatus, type TechDef } from '@dungeon/engine';
import { useGame } from '../store';
import { Coin, Icon, Jelly } from './Icons';

const WIDTH = 134,
  HEIGHT = 62,
  X = 158,
  Y = 100;
const byId = new Map(TECHS.map((t) => [t.id, t]));
const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const rank = (t: TechDef, q: string) => {
  const name = normalize(t.name);
  if (t.id === q || name === q) return 0;
  if (t.id.startsWith(q) || name.startsWith(q)) return 1;
  if (name.includes(q) || t.unlocksFunctions.includes(q)) return 2;
  return 3;
};
const index = TECHS.map((t) => ({
  t,
  keywords: normalize(
    [
      t.name,
      t.id,
      t.description,
      ...t.unlocksFunctions,
      ...t.unlocksSyntax,
      CATEGORIES.find((c) => c.id === t.category)?.name,
    ].join(' '),
  ),
}));
const clamp = (value: number) => Math.min(1.7, Math.max(0.25, value));

/** Cada geração fica abaixo de todos os seus requisitos. Ordenar pelo centro
 * dos pais mantém os ramos próximos sem reservar uma faixa por categoria. */
export function layout(techs: readonly TechDef[]) {
  const rows: TechDef[][] = [];
  const levels = new Map<string, number>();
  const level = (t: TechDef): number => {
    const known = levels.get(t.id);
    if (known !== undefined) return known;
    const n = Math.max(-1, ...t.requires.map((id) => level(byId.get(id)!))) + 1;
    levels.set(t.id, n);
    (rows[n] ??= []).push(t);
    return n;
  };
  techs.forEach(level);
  const width = Math.max(...rows.map((r) => r.length)) * X + 64;
  const pos = new Map<string, { x: number; y: number }>();
  const center = (t: TechDef) =>
    t.requires.reduce((sum, id) => sum + pos.get(id)!.x, 0) / Math.max(1, t.requires.length);
  rows.forEach((row, i) => {
    row.sort((a, b) => center(a) - center(b));
    row.forEach((t, j) => pos.set(t.id, { x: width / 2 + (j - (row.length - 1) / 2) * X, y: i * Y + 34 }));
  });
  // Ligações entre gerações consecutivas. Dependências distantes aparecem como atalhos no painel.
  const edges = techs.flatMap((t) =>
    t.requires.flatMap((id) => {
      const a = pos.get(id)!,
        b = pos.get(t.id)!;
      if (b.y - a.y > Y) return [];
      return [
        { from: id, to: t.id, d: `M${a.x} ${a.y + HEIGHT} V${(a.y + b.y + HEIGHT) / 2} H${b.x} V${b.y}` },
      ];
    }),
  );
  return { pos, width, height: rows.length * Y + 32, edges };
}
const map = layout(TECHS);
const TECH_BADGE: Record<string, string> = {
  arcane_academy: '🎓',
  enemy_sense: '👁',
  movement: '🧭',
  pos_sense: '📍',
  resource_sense: '📦',
  time_sense: '⏱',
  print_tech: '💬',
  swift1: '⚡',
  swift2: '⚡⚡',
  tile_clear: '🧹',
  summon_basic: '✨',
  skeleton: '💀',
  circle: '⭕',
  tile_sense: '🧱',
  cost_sense: '🏷',
  crystal: '💎',
  creature_state: '🔎',
  golem: '🗿',
  fusion_sense: '💠',
  measure: '📏',
  measure_adjacent: '📐',
  swap: '⇄',
  energy: '⚡',
  rune: 'ᚱ',
  resonance: '🔗',
  holy_spring: '⛲',
  holy_apply: '💧',
  holy_sense: '🫧',
  energy_control: '🔋',
  energy_reserve: '🔌',
  research_api: '🔬',
  catalysts: '⚗',
  corruption: '☣',
  vitals: '❤',
  training_field: '⚔',
  rest: '⛺',
  equipment: '🛡',
  crafting: '🔨',
  alchemy: '🧪',
  skills: '🔥',
  enchanting: '✦',
  encounters: '🎯',
  dodge: '💨',
  charge: '🏹',
  boss_sense: '👑',
  dungeon_entry: '🚪',
  vision: '🔦',
  mechanisms: '⚙',
  maze_craft: '🌀',
  guild_company: '👥',
  guild_group: '🛡',
  guild_squad: '⚔',
  guild_order: '🏰',
  guild_grand: '👑',
  guild_messages: '✉',
  guild_reservations: '🔒',
  guild_tasks: '📋',
  guild_memory: '🧠',
  guild_sync: '⏳',
  guild_party: '🤝',
  debugger: '🐞',
  profiler: '📊',
  challenge_hall: '🏆',
  endgame_portal: '🌌',
};

const glyph = (t: TechDef) => {
  if (t.id === 'collect') return <Coin />;
  if (t.id === 'attack') return <Icon name="hero" />;
  if (t.arena) return <Icon name="grid" />;
  if (TECH_BADGE[t.id]) return <span aria-hidden="true">{TECH_BADGE[t.id]}</span>;
  if (t.id.includes('snake')) return <span aria-hidden="true">🐍</span>;
  if (t.id.includes('sokoban')) return <span aria-hidden="true">📦</span>;
  if (t.id.includes('tetromino')) return <span aria-hidden="true">🧩</span>;
  if (t.id.includes('sudoku')) return <span aria-hidden="true">🔢</span>;
  if (t.id.includes('chess')) return <span aria-hidden="true">♞</span>;
  if (t.id.includes('mirror')) return <span aria-hidden="true">🪞</span>;
  if (t.id.includes('circuit')) return <span aria-hidden="true">🔌</span>;
  if (t.id.includes('tower')) return <span aria-hidden="true">🗼</span>;
  if (t.id.includes('life')) return <span aria-hidden="true">🧬</span>;
  if (t.id.includes('base') || t.category === 'construcao') return <span aria-hidden="true">🏗</span>;
  if (t.category === 'industria') return <span aria-hidden="true">🏭</span>;
  if (t.category === 'logistica') return <span aria-hidden="true">🚚</span>;
  if (t.category === 'comercio') return <span aria-hidden="true">⚖</span>;
  if (t.category === 'servicos') return <span aria-hidden="true">🛎</span>;
  if (t.unlocksSyntax.length) {
    const symbol =
      (
        {
          variables: 'x =',
          compare: '==',
          list: '[ ]',
          dict: '{ }',
          math: '±',
          flow: '↳',
          params: '(x)',
        } as Record<string, string>
      )[t.unlocksSyntax[0]!] ?? t.unlocksSyntax[0]!;
    return <strong>{symbol.length > 8 ? '{}' : symbol}</strong>;
  }
  if (['rpg', 'guilda', 'taticas'].includes(t.category)) return <Icon name="hero" />;
  if (['masmorras', 'endgame', 'desafios'].includes(t.category)) return <Icon name="portal" />;
  if (['invocacao', 'chefes', 'inteligencia'].includes(t.category)) return <Icon name="skull" />;
  if (t.category === 'exploracao') return <Icon name="focus" />;
  return <Icon name={t.unlocksFunctions.length ? 'code' : 'tree'} />;
};

function Overview({
  viewport,
  active,
  owned,
  zoom,
}: {
  viewport: React.RefObject<HTMLDivElement | null>;
  active: string;
  owned: readonly string[];
  zoom: number;
}) {
  const frame = useRef<SVGRectElement>(null);
  useLayoutEffect(() => {
    const el = viewport.current!;
    const rect = frame.current!;
    const refresh = () => {
      rect.setAttribute('x', String(el.scrollLeft / zoom));
      rect.setAttribute('y', String(el.scrollTop / zoom));
      rect.setAttribute('width', String(Math.min(map.width, el.clientWidth / zoom)));
      rect.setAttribute('height', String(Math.min(map.height, el.clientHeight / zoom)));
    };
    refresh();
    const observer = new ResizeObserver(refresh);
    observer.observe(el);
    el.addEventListener('scroll', refresh);
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', refresh);
    };
  }, [viewport, zoom]);
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = viewport.current!,
      box = e.currentTarget.getBoundingClientRect();
    el.scrollTo(
      ((e.clientX - box.left) / box.width) * map.width * zoom - el.clientWidth / 2,
      ((e.clientY - box.top) / box.height) * map.height * zoom - el.clientHeight / 2,
    );
  };
  return (
    <svg
      className="overview"
      data-testid="tree-overview"
      aria-label="Visão geral da árvore"
      viewBox={`0 0 ${map.width} ${map.height}`}
      preserveAspectRatio="none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
      }}
    >
      <title>Arraste para navegar pela árvore</title>
      {TECHS.map((t) => {
        const pos = map.pos.get(t.id)!;
        return (
          <rect
            key={t.id}
            x={pos.x - WIDTH / 2}
            y={pos.y}
            width={WIDTH}
            height={HEIGHT}
            rx={18}
            fill={
              t.id === active
                ? '#fff'
                : { locked: '#345067', acquired: '#60efcf', available: '#ffca6d' }[techStatus(owned, t.id)]
            }
          />
        );
      })}
      <rect ref={frame} fill="#88d9ff1a" stroke="#99dbfa" strokeWidth={18} />
    </svg>
  );
}

export function TechTree() {
  const { snapshot, send, openModal } = useGame();
  const w = snapshot!.world;
  const available = TECHS.filter((t) => techStatus(w.techs, t.id) === 'available').sort(
    (a, b) => a.cost.coins - b.cost.coins,
  );
  const ready = available.filter((t) => !requirement(w, t.id));
  const suggested = ready[0] ?? available[0] ?? TECHS[0]!;
  const [chosen, choose] = useState(suggested);
  const [justBought, setJustBought] = useState<string | null>(null);
  const buyTech = (id: string) => {
    setJustBought(id);
    send({ type: 'buy', id });
    setTimeout(() => setJustBought((cur) => (cur === id ? null : cur)), 900);
  };
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [zoom, setZoom] = useState(1);
  const q = normalize(query.trim());
  const results = useMemo(
    () =>
      q
        ? index
            .filter((e) => e.keywords.includes(q))
            .map((e) => e.t)
            .sort((a, b) => rank(a, q) - rank(b, q))
        : [],
    [q],
  );
  const active = results[cursor] ?? chosen;
  const status = techStatus(w.techs, active.id);
  const reason = status === 'acquired' ? null : requirement(w, active.id);
  const next = TECHS.filter((t) => t.requires.includes(active.id));
  const viewport = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLElement>(null);
  const scale = useRef(1);
  const anchor = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const center = (t: TechDef, z = scale.current) => {
    const el = viewport.current!;
    const p = map.pos.get(t.id)!;
    el.scrollTo(p.x * z - el.clientWidth / 2, (p.y + HEIGHT / 2) * z - el.clientHeight * 0.4);
  };
  const visit = (t: TechDef) => {
    setQuery('');
    setCursor(0);
    choose(t);
    center(t);
  };
  const cycle = (direction: number) => {
    if (results.length) setCursor((i) => (i + direction + results.length) % results.length);
  };
  const zoomAt = (value: number, x?: number, y?: number) => {
    const el = viewport.current!;
    const px = x ?? el.clientWidth / 2,
      py = y ?? el.clientHeight / 2;
    anchor.current = {
      x: px,
      y: py,
      left:
        (el.scrollLeft + px - Math.max(0, (el.clientWidth - map.width * scale.current) / 2)) / scale.current,
      top: (el.scrollTop + py) / scale.current,
    };
    setZoom(clamp(value));
  };
  useLayoutEffect(() => {
    const a = anchor.current;
    if (a) viewport.current!.scrollTo(a.left * zoom - a.x, a.top * zoom - a.y);
    scale.current = zoom;
    anchor.current = null;
  }, [zoom]);
  useLayoutEffect(() => {
    center(active);
    detail.current?.scrollTo(0, 0);
    const observer = new ResizeObserver(() => center(active));
    observer.observe(viewport.current!);
    return () => observer.disconnect();
  }, [active]);
  useEffect(() => {
    const el = viewport.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomAt(
        scale.current * Math.exp(-Math.max(-0.22, Math.min(0.22, e.deltaY * 0.0018))),
        e.clientX - box.left,
        e.clientY - box.top,
      );
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  const jump = (t: TechDef) => {
    if (zoom < 0.8) {
      anchor.current = null;
      setZoom(1);
    }
    visit(t);
    if (zoom < 0.8) center(t, 1);
  };
  const relations = (list: TechDef[], title: string) =>
    list.length > 0 && (
      <>
        <h3>{title}</h3>
        {list.map((t) => (
          <button className="branch-link" key={t.id} onClick={() => jump(t)}>
            <Icon name={w.techs.includes(t.id) ? 'check' : 'tree'} />
            {t.name}
            <span>↗</span>
          </button>
        ))}
      </>
    );
  const actions = [
    ...active.unlocksFunctions.map((f) => (/^[A-Z]/.test(f) ? f : f + '()')),
    ...active.unlocksSyntax,
  ];
  return (
    <div className="tree2" data-testid="tree">
      <div className="tree-tools">
        <input
          type="search"
          placeholder="Buscar nome, função ou categoria"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setCursor(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              cycle(e.shiftKey ? -1 : 1);
            }
          }}
          data-testid="tree-search"
          aria-label="Buscar conhecimento"
        />
        {q && (
          <div className="tree-results">
            <span role="status">
              {results.length ? `${cursor + 1} de ${results.length}` : 'Sem resultados'}
            </span>
            {results.length > 1 && (
              <>
                <button className="btn" aria-label="Resultado anterior" onClick={() => cycle(-1)}>
                  ↑
                </button>
                <button className="btn" aria-label="Próximo resultado" onClick={() => cycle(1)}>
                  ↓
                </button>
              </>
            )}
          </div>
        )}
        <span className="count">
          {TECHS.filter((t) => w.techs.includes(t.id)).length}/{TECHS.length} adquiridos
        </span>
        <button className="btn" onClick={() => jump(TECHS[0]!)} title="Voltar ao início">
          Início
        </button>
        <button
          className="btn"
          data-testid="tree-next"
          disabled={!available.length}
          onClick={() => {
            const list = ready.length ? ready : available;
            jump(list[(list.indexOf(active) + 1) % list.length]!);
          }}
        >
          <Icon name="focus" />
          {ready.length ? `Disponíveis (${ready.length})` : 'Próximo'}
        </button>
        <button
          className="btn"
          data-testid="tree-zoom-out"
          aria-label="Diminuir zoom"
          onClick={() => zoomAt(zoom / 1.2)}
        >
          −
        </button>
        <button
          className="btn zoom"
          title="Centralizar seleção a 100%"
          onClick={() => {
            anchor.current = null;
            setZoom(1);
            center(active, 1);
          }}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          className="btn"
          data-testid="tree-zoom-in"
          aria-label="Aumentar zoom"
          onClick={() => zoomAt(zoom * 1.2)}
        >
          +
        </button>
      </div>
      <div className="knowledge">
        <div
          ref={viewport}
          className="tree-scroll"
          data-testid="tree-map"
          tabIndex={0}
          aria-label="Mapa de conhecimentos"
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return;
            const el = e.currentTarget;
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              left: el.scrollLeft,
              top: el.scrollTop,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || !e.buttons || !e.isPrimary) return;
            const dx = e.clientX - d.x,
              dy = e.clientY - d.y;
            if (!d.moved && Math.hypot(dx, dy) < 5) return;
            d.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            e.currentTarget.scrollTo(d.left - dx, d.top - dy);
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
          <div className="tree-canvas" style={{ width: map.width * zoom, height: map.height * zoom }}>
            <div
              style={{
                width: map.width,
                height: map.height,
                transform: `scale(${zoom})`,
                transformOrigin: '0 0',
                position: 'relative',
              }}
            >
              <svg className="edges" width={map.width} height={map.height} aria-hidden="true">
                {map.edges.map((edge) => (
                  <path
                    key={edge.from + '-' + edge.to}
                    d={edge.d}
                    className={
                      edge.to === active.id || edge.from === active.id
                        ? 'selected'
                        : w.techs.includes(edge.from)
                          ? 'lit'
                          : ''
                    }
                  />
                ))}
              </svg>
              {TECHS.map((t) => {
                const state = techStatus(w.techs, t.id);
                const p = map.pos.get(t.id)!;
                const hot = ready.includes(t);
                const gates =
                  (w.economyVersion ?? 1) >= 2 && state !== 'acquired' ? TECH_MASTERY[t.id] : undefined;
                const pendingGate = gates?.find((g) => (w.mastery?.[g.key] ?? 0) < g.min);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`node ${state} ${q ? (results.includes(t) ? 'hit' : 'dim') : ''}`}
                    style={{
                      left: p.x - WIDTH / 2,
                      top: p.y,
                      width: WIDTH,
                      height: HEIGHT,
                      ...(justBought === t.id
                        ? {
                            boxShadow: '0 0 0 4px rgba(66,226,204,0.55), 0 0 28px rgba(251,191,36,0.75)',
                            transform: 'scale(1.08)',
                            transition: 'transform 220ms ease, box-shadow 220ms ease',
                          }
                        : undefined),
                    }}
                    title={pendingGate ? `${t.name} · ${pendingGate.label}` : t.name}
                    data-testid={'tech-' + t.id}
                    data-status={state}
                    data-ready={hot}
                    aria-current={active === t ? 'true' : undefined}
                    onClick={() => jump(t)}
                  >
                    <span className="rune">{glyph(t)}</span>
                    <span className="node-name">{t.name}</span>
                    {pendingGate && (
                      <span
                        data-testid={`mastery-badge-${t.id}`}
                        style={{
                          position: 'absolute',
                          right: 4,
                          bottom: 3,
                          fontSize: 10,
                          padding: '0 4px',
                          borderRadius: 4,
                          background: 'rgba(245,158,11,0.22)',
                          border: '1px solid rgba(245,158,11,0.55)',
                          color: '#fde68a',
                        }}
                      >
                        {w.mastery?.[pendingGate.key] ?? 0}/{pendingGate.min}
                      </span>
                    )}
                    <span className="seal">
                      <Icon name={state === 'acquired' ? 'check' : state === 'locked' ? 'lock' : 'down'} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="knowledge-dock">
          <aside className="knowledge-info" ref={detail} aria-label="Detalhes do conhecimento">
            <div className="topic">{CATEGORIES.find((c) => c.id === active.category)?.name}</div>
            <h2>{active.name}</h2>
            <p>{active.description}</p>
            {status !== 'acquired' &&
              (() => {
                const cost = techCost(active, w.economyVersion ?? 1);
                return (
                  <div className="price">
                    {cost.coins > 0 && (
                      <span>
                        <Coin />
                        {cost.coins}
                      </span>
                    )}
                    {!!cost.jelly && (
                      <span>
                        <Jelly />
                        {cost.jelly}
                      </span>
                    )}
                    {materials.map(([k, label]) =>
                      cost[k] ? (
                        <span key={k}>
                          {cost[k]} {label}
                        </span>
                      ) : null,
                    )}
                    {!!active.minLevel && <span>Nível {active.minLevel}</span>}
                  </div>
                );
              })()}
            {reason && (
              <p className="missing" data-testid={'reason-' + active.id}>
                {reason}
              </p>
            )}
            <div className="purchase">
              {status === 'acquired' ? (
                <span>
                  <Icon name="check" /> Adquirido
                </span>
              ) : (
                !reason && (
                  <button
                    className="btn primary"
                    data-testid={'buy-' + active.id}
                    onClick={() => buyTech(active.id)}
                  >
                    Adquirir
                  </button>
                )
              )}
              <button
                className="btn"
                data-testid={'lesson-link-' + active.id}
                onClick={() => openModal('grimoire', active.id)}
              >
                <Icon name="book" />
                Ver lição
              </button>
            </div>
            {relations(
              active.requires.map((id) => byId.get(id)!),
              'Requisitos',
            )}
            {relations(next, 'Leva a')}
            {actions.length > 0 && (
              <>
                <h3>Desbloqueia</h3>
                <div className="syntax">
                  {actions.map((a, i) => (
                    <code key={i}>{a}</code>
                  ))}
                </div>
              </>
            )}
          </aside>
          <Overview viewport={viewport} active={active.id} owned={w.techs} zoom={zoom} />
        </div>
      </div>
      <div className="map-foot">
        <span>Arraste para navegar · Use a roda para ampliar</span>
        <b>✓ Adquirido</b>
        <b>Disponível</b>
        <b>Bloqueado</b>
      </div>
    </div>
  );
}
