import { describe, expect, it } from 'vitest';
import { planMatrix, runMatrix } from './testing';
import { buildScenario } from './scenarios';
import { Timeline, waitGraph } from '../runtime/diagnostics';

describe('matriz de parâmetros (11-A)', () => {
  it('planeja o produto cartesiano e recusa expansões grandes antes de rodar', () => {
    const ok = planMatrix({ seeds: [1, 2, 3], agents: [1, 2] });
    expect(ok.ok && ok.cases.length).toBe(6);
    const big = planMatrix({ seeds: [1, 2, 3, 4, 5, 6, 7, 8], agents: [1, 2, 3, 4, 5, 6, 7, 8, 9] });
    expect(big.ok).toBe(false);
    expect(planMatrix({ seeds: [1], ticks: [2_000_000, 2_000_000, 2_000_000] }).ok).toBe(false);
    expect(planMatrix({ seeds: [Number.NaN] }).ok).toBe(false);
  });
  it('executa cada combinação e conta aprovadas/reprovadas com métrica real', () => {
    const r = runMatrix(
      { seeds: [1, 2], ticks: [300] },
      (p) => buildScenario('slime', { seed: p.seeds ?? 1 }),
      () => ['while True:\n    attack()'],
      [{ metric: 'errors', op: '==', value: 0 }],
    );
    if ('error' in r) throw new Error(r.error);
    expect(r.planned).toBe(2);
    expect(r.executed).toBe(2);
    expect(r.passed + r.failed).toBe(2);
  });
});

describe('timeline e grafo de espera (11-A)', () => {
  it('registra só transições reais de agentes', () => {
    const t = new Timeline();
    t.observeAgents(1, [{ id: 1, status: 'RUNNING' }]);
    t.observeAgents(2, [{ id: 1, status: 'RUNNING' }]);
    t.observeAgents(3, [{ id: 1, status: 'RUNNING', waiting: 'lock', label: 'porta' }]);
    t.observeAgents(9, [{ id: 1, status: 'RUNNING' }]);
    expect(t.list().map((e) => e.label)).toEqual(['RUNNING', 'aguarda porta', 'obteve a trava']);
  });
  it('classifica nós: ciclo é deadlock, espera simples não', () => {
    const own = (actor: number) => ({ actor, run: 1, since: 0, count: 1 });
    const g = waitGraph(
      {
        locks: [
          { key: 'L:a', capacity: 1, owners: [own(1)], waiting: [{ ...own(2) }] },
          { key: 'L:b', capacity: 1, owners: [own(2)], waiting: [{ ...own(1) }] },
          { key: 'L:c', capacity: 1, owners: [own(4)], waiting: [{ ...own(3) }] },
        ],
        reservations: [],
      } as never,
      [
        { id: 1, status: 'RUNNING', waiting: 'lock', since: 0 },
        { id: 2, status: 'RUNNING', waiting: 'lock', since: 0 },
        { id: 3, status: 'RUNNING', waiting: 'lock', since: 0 },
        { id: 4, status: 'RUNNING' },
      ],
      10,
    );
    const cls = (id: string) => g.nodes.find((n) => n.id === id)?.cls;
    expect(cls('A1')).toBe('deadlock');
    expect(cls('A2')).toBe('deadlock');
    expect(cls('A3')).toBe('espera normal');
    expect(cls('A4')).toBeUndefined();
  });
});
