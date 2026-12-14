import { RESOURCES, buildChain, type Cost, type ResourceId } from '@dungeon/engine';

const ROW = 46;
const items = (c: Cost) => Object.entries(c).filter(([, v]) => v) as [ResourceId, number][];

/**
 * Cadeia de produção em SVG, derivada do catálogo real (criaturas, receitas, fonte). Cada linha é um processo:
 * insumos → processo → produtos. Gargalo (estoque zerado ou saldo negativo) e bloqueio por conhecimento
 * são marcados com símbolo e contorno tracejado, não só com cor.
 */
export function ProductionChain({
  owned,
  stock,
  net,
}: {
  owned: (tech: string) => boolean;
  stock: Record<ResourceId, number>;
  net: Partial<Record<ResourceId, number>>;
}) {
  const chain = buildChain();
  const icon = (id: ResourceId) => RESOURCES.find((r) => r.id === id)?.icon ?? '?';
  const name = (id: ResourceId) => RESOURCES.find((r) => r.id === id)?.name ?? id;
  const bottleneck = (id: ResourceId) => stock[id] === 0 || (net[id] ?? 0) < -0.05;
  const W = 760;
  const chip = (id: ResourceId, n: number, x: number, y: number, key: string) => {
    const b = bottleneck(id);
    return (
      <g key={key} data-testid={b ? `chain-bottleneck-${id}` : undefined}>
        <title>{`${name(id)}: ${stock[id]} em estoque${b ? ' (gargalo: estoque zerado ou saldo negativo)' : ''}`}</title>
        <rect
          x={x}
          y={y}
          width={92}
          height={26}
          rx={6}
          fill="#181c28"
          stroke={b ? '#fbbf24' : '#3b4261'}
          strokeWidth={b ? 2 : 1}
          strokeDasharray={b ? '4 3' : undefined}
        />
        <text x={x + 6} y={y + 17} fontSize={12} fill="#e6e9f5">
          {icon(id)} {n} {name(id).slice(0, 8)}
          {b ? ' ⚠' : ''}
        </text>
      </g>
    );
  };
  const H = chain.length * ROW + 24;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label="Cadeia de produção: insumos, processos e produtos"
      data-testid="chain-graph"
    >
      <text x={8} y={14} fontSize={11} fill="#8b93aa">
        Insumos
      </text>
      <text x={W / 2 - 30} y={14} fontSize={11} fill="#8b93aa">
        Processo
      </text>
      <text x={W - 100} y={14} fontSize={11} fill="#8b93aa">
        Produtos
      </text>
      {chain.map((p, i) => {
        const y = 24 + i * ROW;
        const locked = !!p.tech && !owned(p.tech);
        const ins = items(p.inputs);
        const outs = items(p.outputs);
        return (
          <g
            key={p.id}
            data-testid={`chain-process-${p.id}`}
            data-locked={locked ? 'true' : 'false'}
            opacity={locked ? 0.55 : 1}
          >
            {ins.slice(0, 3).map(([id, n], j) => chip(id, n, 8 + j * 96, y, `i${id}`))}
            <line
              x1={ins.length ? 8 + Math.min(3, ins.length) * 96 : 20}
              y1={y + 13}
              x2={W / 2 - 100}
              y2={y + 13}
              stroke="#3b4261"
              markerEnd="url(#arr)"
            />
            <rect
              x={W / 2 - 100}
              y={y}
              width={200}
              height={26}
              rx={13}
              fill="#232944"
              stroke={locked ? '#6b7280' : '#a78bfa'}
              strokeDasharray={locked ? '5 3' : undefined}
            />
            <text x={W / 2} y={y + 17} fontSize={12} textAnchor="middle" fill="#e6e9f5">
              {locked ? '🔒 ' : ''}
              {p.label}
            </text>
            <line
              x1={W / 2 + 100}
              y1={y + 13}
              x2={W - 8 - Math.min(2, outs.length) * 96 - 8}
              y2={y + 13}
              stroke="#3b4261"
              markerEnd="url(#arr)"
            />
            {outs
              .slice(0, 2)
              .map(([id, n], j) => chip(id, n, W - 8 - (Math.min(2, outs.length) - j) * 96, y, `o${id}`))}
            {p.note && (
              <text x={W / 2} y={y + 40} fontSize={10} textAnchor="middle" fill="#8b93aa">
                {p.note}
              </text>
            )}
          </g>
        );
      })}
      <defs>
        <marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill="#3b4261" />
        </marker>
      </defs>
    </svg>
  );
}
