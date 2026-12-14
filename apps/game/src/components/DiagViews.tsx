import { useMemo, useState } from 'react';
import type { TimelineEvent, WaitGraph, WaitClass } from '../runtime/diagnostics';

/* Visualizações do diagnóstico. Só desenham dados que o motor já produziu (nada é inventado para
 * preencher o gráfico); a agregação por coluna evita desenhar milhares de marcas. */

const LANE_COLOR: Record<string, string> = {
  código: '#7aa2f7',
  ações: '#9ece6a',
  combate: '#f7768e',
  locks: '#e0af68',
  mensagens: '#bb9af7',
  indústria: '#2ac3de',
  sincronização: '#c0caf5',
  objetivos: '#73daca',
  erros: '#ff5555',
  masmorra: '#a9b1d6',
};
const W = 560;
const ROW = 18;
const LEFT = 46;
const COLS = 120;

export function TimelineView({ events, dropped }: { events: readonly TimelineEvent[]; dropped: number }) {
  const lanes = useMemo(() => [...new Set(events.map((e) => e.lane))].sort(), [events]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [range, setRange] = useState<[number, number] | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [picked, setPicked] = useState<TimelineEvent[] | null>(null);
  const shown = events.filter((e) => !hidden.has(e.lane));
  const t0 = range?.[0] ?? Math.min(...events.map((e) => e.tick));
  const t1 = range?.[1] ?? Math.max(...events.map((e) => e.tick));
  const span = Math.max(1, t1 - t0);
  const rows = [...new Set(shown.map((e) => e.agent ?? 0))].sort((a, b) => a - b);
  // agrega por (linha, coluna): uma marca por célula com contagem
  const cells = new Map<string, TimelineEvent[]>();
  for (const e of shown) {
    if (e.tick < t0 || e.tick > t1) continue;
    const col = Math.min(COLS - 1, Math.floor(((e.tick - t0) / span) * COLS));
    const k = `${e.agent ?? 0}:${col}:${e.lane}`;
    const list = cells.get(k);
    if (list) list.push(e);
    else cells.set(k, [e]);
  }
  const x = (col: number) => LEFT + (col / COLS) * (W - LEFT - 6);
  const tickAt = (px: number) => Math.round(t0 + ((px - LEFT) / (W - LEFT - 6)) * span);
  const h = rows.length * ROW + 22;
  if (!events.length)
    return <p className="hint">Linha do tempo vazia: rode scripts com o diagnóstico ligado.</p>;
  return (
    <div className="timeline" data-testid="timeline">
      <div className="tl-filters">
        {lanes.map((l) => (
          <label key={l} style={{ color: LANE_COLOR[l] }}>
            <input
              type="checkbox"
              checked={!hidden.has(l)}
              onChange={() => {
                const n = new Set(hidden);
                if (n.has(l)) n.delete(l);
                else n.add(l);
                setHidden(n);
              }}
            />
            {l}
          </label>
        ))}
        {range && (
          <button className="btn" onClick={() => setRange(null)} data-testid="tl-reset">
            Ver tudo
          </button>
        )}
      </div>
      <svg
        width={W}
        height={h}
        viewBox={`0 0 ${W} ${h}`}
        onMouseDown={(e) => setDrag(e.nativeEvent.offsetX)}
        onMouseUp={(e) => {
          const a = drag;
          setDrag(null);
          const b = e.nativeEvent.offsetX;
          if (a !== null && Math.abs(b - a) > 8) {
            const lo = tickAt(Math.min(a, b));
            const hi = tickAt(Math.max(a, b));
            if (hi > lo) setRange([lo, hi]);
          }
        }}
        data-testid="tl-svg"
      >
        {rows.map((r, i) => (
          <g key={r}>
            <text x={2} y={i * ROW + 13} className="tl-lane">
              {r ? `#${r}` : 'mundo'}
            </text>
            <line x1={LEFT} x2={W - 4} y1={i * ROW + ROW - 1} y2={i * ROW + ROW - 1} className="tl-grid" />
          </g>
        ))}
        {[...cells].map(([k, list]) => {
          const [agent, col] = k.split(':').map(Number) as [number, number];
          const row = rows.indexOf(agent);
          const first = list[0]!;
          return (
            <rect
              key={k}
              x={x(col)}
              y={row * ROW + 3}
              width={Math.max(3, (W - LEFT) / COLS - 1)}
              height={ROW - 6}
              fill={LANE_COLOR[first.lane] ?? '#888'}
              opacity={Math.min(1, 0.45 + list.length / 10)}
              onClick={() => setPicked(list)}
              data-testid="tl-mark"
            >
              <title>{`${first.lane} · tick ${first.tick}${list.length > 1 ? ` · ${list.length} eventos` : ''}`}</title>
            </rect>
          );
        })}
        <text x={LEFT} y={h - 4} className="tl-axis">
          tick {t0}
        </text>
        <text x={W - 6} y={h - 4} className="tl-axis" textAnchor="end">
          tick {t1}
        </text>
      </svg>
      <p className="hint">
        Arraste sobre o gráfico para ampliar um intervalo. {events.length} eventos reais
        {dropped ? `; ${dropped} antigos descartados pelo limite` : ''}.
      </p>
      {picked && (
        <ul className="tl-picked" data-testid="tl-picked">
          {picked.slice(0, 20).map((e) => (
            <li key={e.seq}>
              tick {e.tick} · {e.agent ? `#${e.agent}` : 'mundo'} · {e.lane}: {e.label}
            </li>
          ))}
          {picked.length > 20 && <li>… mais {picked.length - 20}</li>}
        </ul>
      )}
    </div>
  );
}

const CLS_COLOR: Partial<Record<WaitClass, string>> = {
  'espera normal': '#9ece6a',
  'espera longa': '#e0af68',
  contenção: '#ff9e64',
  deadlock: '#ff3355',
  'falta de recursos': '#7dcfff',
  'falta de energia': '#7dcfff',
  backpressure: '#bb9af7',
  'sem produtor': '#c0a36e',
};
export const CLS_LABEL: [WaitClass, string][] = [
  ['espera normal', 'espera normal'],
  ['contenção', 'contenção'],
  ['deadlock', 'deadlock (ciclo confirmado)'],
  ['falta de recursos', 'falta de recursos/energia'],
  ['sem produtor', 'dependência bloqueada'],
];

export function WaitGraphView({ graph, onAgent }: { graph: WaitGraph; onAgent?: (id: number) => void }) {
  const n = graph.nodes.length;
  if (!n) return <p className="hint">Nada esperando agora.</p>;
  const size = Math.min(420, 160 + n * 14);
  const c = size / 2;
  const rad = c - 30;
  const pos = new Map(
    graph.nodes.map((node, i) => [
      node.id,
      {
        x: c + rad * Math.cos((2 * Math.PI * i) / n - Math.PI / 2),
        y: c + rad * Math.sin((2 * Math.PI * i) / n - Math.PI / 2),
      },
    ]),
  );
  const cyc = new Set(graph.cycles.flat().map((a) => `A${a}`));
  return (
    <div className="waitgraph" data-testid="waitgraph">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <marker
            id="wg-arrow"
            viewBox="0 0 10 10"
            refX="16"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="#c0caf5" />
          </marker>
        </defs>
        {graph.edges.map((e, i) => {
          const a = pos.get(e.from);
          const b = pos.get(e.to);
          if (!a || !b) return null;
          const dead = cyc.has(e.from) && e.kind === 'aguarda';
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className={`wg-edge ${e.kind === 'aguarda' ? 'wg-wait' : 'wg-own'}${dead ? ' wg-dead' : ''}`}
              markerEnd="url(#wg-arrow)"
            >
              <title>{e.kind}</title>
            </line>
          );
        })}
        {graph.nodes.map((node) => {
          const p = pos.get(node.id)!;
          const fill = node.cls ? (CLS_COLOR[node.cls] ?? '#888') : '#3b4261';
          const agent = node.kind === 'agent' ? Number(node.id.slice(1)) : null;
          return (
            <g
              key={node.id}
              transform={`translate(${p.x},${p.y})`}
              className={agent !== null ? 'wg-node wg-click' : 'wg-node'}
              onClick={() => agent !== null && onAgent?.(agent)}
              data-testid={`wg-${node.id}`}
            >
              {node.kind === 'agent' ? (
                <circle r={11} fill={fill} />
              ) : node.kind === 'job' ? (
                <polygon points="0,-11 11,0 0,11 -11,0" fill={fill} />
              ) : (
                <rect
                  x={-10}
                  y={-10}
                  width={20}
                  height={20}
                  rx={node.kind === 'semaphore' ? 8 : node.kind === 'reservation' ? 0 : 3}
                  fill={node.kind === 'reservation' ? '#2ac3de' : '#565f89'}
                />
              )}
              <text y={24} textAnchor="middle" className="wg-label">
                {node.label}
              </text>
              <title>{`${node.kind}${node.cls ? ' · ' + node.cls : ''}`}</title>
            </g>
          );
        })}
      </svg>
      <div className="wg-legend">
        {CLS_LABEL.map(([k, l]) => (
          <span key={k}>
            <i style={{ background: CLS_COLOR[k] }} /> {l}
          </span>
        ))}
        <span>● aventureiro · ■ trava · ▢ semáforo · ◆ lote · linha vermelha = ciclo</span>
      </div>
    </div>
  );
}
