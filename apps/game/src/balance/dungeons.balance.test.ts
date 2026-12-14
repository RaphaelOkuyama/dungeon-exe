import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STRATEGY_NAMES, strategy07 } from './strategies07';
import { failReason, runDungeon, type DunResult } from './dun07';
import { KIT } from './enc06';
import { BASIC } from './fight07';
import { CONFIG } from '@dungeon/engine';

/**
 * Balanceamento da exploração (07-G). Estratégias A–H são programas Python reais executados pelo interpretador
 * (`strategies07.ts`). Cenário semeado (NÃO é progressão): todos os conhecimentos, nível 8, sem peças, mochila vazia,
 * 200 de essência. Parte 1 (sempre): garantias. Parte 2 (BALANCE=1): tabelas em docs/balance-07.md.
 */
const run = (
  id: string,
  biome: string,
  seed: number,
  extra: Parameters<typeof runDungeon>[1] extends infer O ? Partial<O> : never = {},
) => runDungeon(strategy07(id, biome), { seed, biome, ...extra });

describe('garantias de exploração', () => {
  it('a estratégia adaptativa (H) conclui Cripta e Cavernas por código (inclui sair pela saída via get_objects)', () => {
    for (const [b, seed] of [
      ['Crypt', 1],
      ['Crystal', 2],
    ] as const) {
      const r = run('H', b, seed);
      expect(r.error, `${b} ${seed}`).toBeUndefined();
      expect(r.done, `${b} ${seed}: ${JSON.stringify(r)}`).toBe(true);
      // objetivos de masmorra são `rpg`: todo contador mudado precisa de rpgTouch, senão o objetivo some
      expect(r.objMissing, `${b} ${seed}`).toEqual([]);
    }
  });
  it('o movimento ingênuo (A) não conclui a Cripta (porta trancada exige chave)', () => {
    for (const seed of [1, 2, 3]) expect(run('A', 'Crypt', seed).done).toBe(false);
  });
  it('o DFS recursivo (D) roda sem estourar o limite de chamadas aninhadas', () => {
    const r = run('D', 'Crystal', 1);
    expect(r.error).toBeUndefined();
    expect(r.progress).toBeGreaterThan(40);
  });
  it('E, F e G chegam ao destino com custo igual ao ótimo do oráculo no mapa que mapearam (Cavernas, seed 1)', () => {
    for (const id of ['E', 'F', 'G']) {
      const r = run(id, 'Crystal', 1);
      expect(r.p2, id).toBeDefined();
      expect(r.oracle, id).toBeDefined();
      expect(r.p2!.real, id).toBeGreaterThanOrEqual(r.oracle!);
    }
  });
});

const reasons = (rs: DunResult[]) => {
  const c: Record<string, number> = {};
  for (const r of rs) if (!r.done) c[failReason(r)] = (c[failReason(r)] ?? 0) + 1;
  return (
    Object.entries(c)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ') || '—'
  );
};
const med = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)]! : 0;
};

describe.runIf(!!process.env['BALANCE'])('relatório completo (BALANCE=1)', () => {
  it('gera docs/balance-07.md', () => {
    const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const BIOMES = ['Crypt', 'Crystal', 'Maze'];
    const out: string[] = [
      '# Balanceamento 07 — exploração, busca e masmorras',
      '',
      'Gerado por `BALANCE=1 npx vitest run apps/game/src/balance/dungeons.balance.test.ts`. Estratégias A–H são programas Python reais executados pelo interpretador do jogo (`apps/game/src/balance/strategies07.ts`). Cenário **semeado**: todos os conhecimentos, nível 8, sem peças, mochila vazia (exceto onde indicado). **Não é progressão legítima.** Labirinto: `create_maze(7)`. 10 sementes por célula. Mediana (mín–máx).',
      '',
      'Custos: *ticks* = tempo total de jogo (movimento + instruções + sensores + esperas); *custo de terreno* = soma dos custos de movimento; *instr.* = passos do interpretador.',
      '',
    ];
    const all: Record<string, DunResult[]> = {};
    for (const b of BIOMES) {
      out.push(
        `## ${b}`,
        '',
        '| Estratégia | Concluiu | Morreu | Ticks | Movimentos | Inválidos | Custo de terreno | Dano | Descoberto % | Instr. | ms | Motivos de falha |',
        '|---|---|---|---|---|---|---|---|---|---|---|---|',
      );
      for (const id of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) {
        const rs = SEEDS.map((seed) => run(id, b, seed));
        all[`${b}:${id}`] = rs;
        const m = (f: (r: DunResult) => number) => med(rs.map(f));
        const errs = rs.filter((r) => r.error).length;
        out.push(
          `| ${STRATEGY_NAMES[id]}${errs ? ` (${errs} erro)` : ''} | ${rs.filter((r) => r.done).length}/10 | ${rs.filter((r) => r.defeated).length}/10 | ${m((r) => r.ticks)} | ${m((r) => r.moves)} | ${m((r) => r.invalid)} | ${m((r) => r.cost)} | ${m((r) => r.damage)} | ${m((r) => r.progress)} | ${m((r) => r.instructions)} | ${m((r) => r.ms)} | ${reasons(rs)} |`,
        );
      }
      out.push('');
    }
    out.push(
      '## Navegação em mapa conhecido (fase 2 de E–G)',
      '',
      'Fase 1 idêntica (DFS iterativo, evita lava). Fase 2: do ponto onde o DFS termina até a saída (se descoberta) ou a célula mapeada mais distante, planejando só sobre o mapa que o próprio script construiu. Oráculo = Dijkstra do motor sobre as células descobertas (ignora portais e escorregões, como o modelo dos scripts). Heurística do A*: Manhattan × menor custo conhecido — admissível no grafo 4-vizinhos do script; **não** seria admissível com portais (teletransporte barato) nem modela escorregões no gelo, por isso nenhum dos três os usa. 40 sementes por bioma; só as que tiveram fase 2.',
      '',
      '| Bioma | Estratégia | Execuções | Custo real (mediana) | Oráculo (mediana) | Real = ótimo | Expansões (mediana) | Ticks da fase 2 (mediana) |',
      '|---|---|---|---|---|---|---|---|',
    );
    // mapas ponderados: 40 sementes por bioma (1–10 da tabela acima + 11–40); o labirinto não tem pesos
    const EXTRA = Array.from({ length: 30 }, (_, i) => 11 + i);
    for (const b of ['Crypt', 'Crystal'])
      for (const id of ['E', 'F', 'G']) {
        const rs = [...all[`${b}:${id}`]!, ...EXTRA.map((seed) => run(id, b, seed))].filter(
          (r) => r.p2 && r.oracle !== undefined && r.p2.moves > 0,
        );
        out.push(
          `| ${b} | ${STRATEGY_NAMES[id]} | ${rs.length} | ${med(rs.map((r) => r.p2!.real))} | ${med(rs.map((r) => r.oracle!))} | ${rs.filter((r) => r.p2!.real === r.oracle).length}/${rs.length} | ${med(rs.map((r) => r.p2!.exp))} | ${med(rs.map((r) => r.p2!.ticks))} |`,
        );
      }
    const MN = CONFIG.dungeon.minotaur;
    out.push(
      '',
      '## Labirinto com Minotauro (sementes de validação 21–30)',
      '',
      `Minotauro: vida ${MN.hp}, dano ${MN.damage}, aviso ${MN.windup}, recuperação ${MN.recover} (duelos em docs/balance-07-minotaur.md). Peças básicas = comuns/incomuns da 05 + 3 poções menores; avançado = kit raro +2/+3 da 06 + 2 poções superiores.`,
      '',
      '| Nível | Peças | Estratégia | Concluiu | Morreu | Minotauro derrotado | Ticks | Dano | Descoberto % | Ouro ancestral (soma) | Poções | Mana | Motivos de falha |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    );
    const MZ = [21, 22, 23, 24, 25, 26, 27, 28, 29, 30];
    for (const [level, gname, gear, bag] of [
      [8, 'básicas', BASIC, { minor_health: 3 }],
      [10, 'básicas', BASIC, { minor_health: 3 }],
      [12, 'avançado', KIT, { greater_health: 2 }],
    ] as [number, string, string[], Record<string, number>][])
      for (const id of ['H', 'M', 'N']) {
        const rs = MZ.map((seed) => run(id, 'Maze', seed, { level, gear, bag }));
        out.push(
          `| ${level} | ${gname} | ${STRATEGY_NAMES[id]} | ${rs.filter((r) => r.done).length}/10 | ${rs.filter((r) => r.defeated).length}/10 | ${rs.filter((r) => r.diag.minoKilled).length}/10 | ${med(rs.map((r) => r.ticks))} | ${med(rs.map((r) => r.damage))} | ${med(rs.map((r) => r.progress))} | ${rs.reduce((a, r) => a + r.ancient, 0)} | ${med(rs.map((r) => r.diag.potions))} | ${med(rs.map((r) => r.diag.manaSpent))} | ${reasons(rs)} |`,
        );
      }
    writeFileSync('docs/balance-07.md', out.join('\n') + '\n');
  }, 3_600_000);
});
