import { describe, expect, it } from 'vitest';
import { CONFIG } from '@dungeon/engine';
import { KEY_UNLOCKS, STRATEGIES, simulate, type SimResult } from './simulate';

const MIN = 60 * CONFIG.ticksPerSecond;
const fmt = (t: number | undefined) => (t === undefined ? '—' : (t / MIN).toFixed(1));

/** Para ver a tabela: `pnpm vitest run apps/game/src/balance` (o console imprime o relatório em Markdown). */
function report(rs: SimResult[], title: string) {
  const rows = [
    `### ${title}`,
    '',
    '| Estratégia | Moedas/min | Recursos/min | Ticks | Movimentos | Ataques válidos | Ataques no vazio | Ocioso | Nível | Arena |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rs.map(
      (r) =>
        `| ${r.id} — ${r.name} | ${r.coinsPerMin} | ${r.resourcesPerMin} | ${r.ticks} | ${r.moves} | ${r.validAttacks} | ${r.invalidAttacks} | ${r.idlePct}% | ${r.level} | ${r.arena}×${r.arena} |`,
    ),
    '',
    '| Tempo até (min) | ' + rs.map((r) => r.id).join(' | ') + ' |',
    '|---|' + rs.map(() => '---').join('|') + '|',
    ...KEY_UNLOCKS.map((u) => `| ${u} | ${rs.map((r) => fmt(r.unlockTick[u])).join(' | ')} |`),
  ];
  console.log('\n' + rows.join('\n') + '\n');
}

describe('balanceamento por simulação (interpretador e motor reais)', () => {
  const results = STRATEGIES.map((s) => simulate(s, 30));
  const by = Object.fromEntries(results.map((r) => [r.id, r])) as Record<string, SimResult>;
  it('relatório (30 min simulados)', () => {
    report(results, 'Resultados em 30 minutos simulados (seed 1)');
    const early = STRATEGIES.map((s) => simulate(s, 10));
    report(early, 'Resultados em 10 minutos simulados (seed 1)');
    for (const r of [...results, ...early]) expect(r.errors, r.id).toEqual([]);
  });
  it('nenhuma estratégia trava: todas rodam o tempo todo e compram while cedo', () => {
    for (const r of results) {
      expect(r.ticks).toBeGreaterThanOrEqual(30 * MIN);
      expect(r.unlockTick['while'], r.id).toBeLessThan(3 * MIN);
    }
  });
  it('sensores evitam golpes no vazio; ficar parado nunca ataca o vazio na origem', () => {
    expect(by.B!.invalidAttacks).toBe(0);
    expect(by.A!.invalidAttacks).toBeLessThanOrEqual(3); // só nos primeiros segundos, antes de comprar collect
    expect(by.C!.invalidAttacks).toBe(0);
  });
  it('explorar compensa: patrulha rende mais que ficar na origem', () => {
    expect(by.C!.coinsPerMin).toBeGreaterThan(by.A!.coinsPerMin * 1.3);
    expect(by.D!.coinsPerMin).toBeGreaterThan(by.A!.coinsPerMin * 1.2);
  });
  it('modularizar custa pouco: patrulha modular fica perto da patrulha direta', () => {
    expect(by.D!.coinsPerMin).toBeGreaterThan(by.C!.coinsPerMin * 0.8);
  });
  it('a patrulha alcança as arenas grandes em tempo humano', () => {
    expect(by.C!.unlockTick['arena3'], 'arena3').toBeLessThan(15 * MIN);
    expect(by.C!.arena).toBeGreaterThanOrEqual(4);
  });
  it('determinismo: mesma seed, mesmo resultado', () => {
    expect(JSON.stringify(simulate(STRATEGIES[2]!, 5))).toBe(JSON.stringify(simulate(STRATEGIES[2]!, 5)));
  });
});
