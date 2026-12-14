import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '@dungeon/engine';
import { BASIC, EXPLORER, FIGHT_NAMES, duel } from './fight07';
import { runDuel, type DuelResult } from './mino07';
import { KIT } from './enc06';

/**
 * Balanceamento do Minotauro (07, bloco B). Duelo de referência: labirinto 7 real, aventureiro posto à vista do
 * Minotauro (fixture), estratégias I–L e N em Python real. Os scripts usam os tempos documentados do Minotauro.
 * Parte 1 (sempre): garantias de design. Parte 2 (BALANCE=1): docs/balance-07-minotaur.md.
 */
const M = CONFIG.dungeon.minotaur;
const T = { recover: M.recover, windup: M.windup };
const GEAR: Record<string, string[]> = { nenhum: [], basico: BASIC, exploracao: EXPLORER, avancado: KIT };
const POTS: Record<string, Record<string, number>> = {
  sem: {},
  acessiveis: { minor_health: 3 },
  kit: { greater_health: 2 },
};

const go = (id: string, seed: number, level: number, gear: string, pots: string) =>
  runDuel(duel(id, T), { seed, level, gear: GEAR[gear]!, bag: POTS[pots]! });

describe('garantias do Minotauro', () => {
  it('inteligente vence e o ingênuo morre (nível 8, peças básicas, sementes de validação)', () => {
    let naive = 0;
    let smart = 0;
    for (const seed of [11, 12, 13]) {
      const i = go('I', seed, 8, 'basico', 'sem');
      const j = go('J', seed, 8, 'basico', 'sem');
      expect(i.error ?? j.error).toBeUndefined();
      if (i.dead) naive++;
      if (j.win) smart++;
    }
    expect(naive).toBeGreaterThanOrEqual(2);
    expect(smart).toBeGreaterThanOrEqual(2);
  });
  it('a esquiva no aviso funciona: J evita a maioria dos golpes anunciados', () => {
    const r = go('J', 11, 8, 'basico', 'sem');
    const avoided = r.teles.filter((t) => !t.hit).length;
    expect(r.teles.length).toBeGreaterThan(0);
    expect(avoided / r.teles.length).toBeGreaterThan(0.6);
    expect(r.objMissing).toEqual([]);
  });
});

const ratio = (rs: DuelResult[], f: (r: DuelResult) => boolean) => `${rs.filter(f).length}/${rs.length}`;
const med = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)]! : 0;
};

describe.runIf(!!process.env['BALANCE'])('relatório do Minotauro (BALANCE=1)', () => {
  it('gera docs/balance-07-minotaur.md', () => {
    const SEEDS = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    const out: string[] = [
      '# Balanceamento 07 — Minotauro (duelo de referência)',
      '',
      `Gerado por \`BALANCE=1 npx vitest run apps/game/src/balance/minotaur.balance.test.ts\`. Configuração: vida ${M.hp}, dano ${M.damage}, aviso ${M.windup}, recuperação ${M.recover}, passo ${M.step}, visão ${M.sight}. Sementes de **validação** 11–20 (as sementes 1–5 foram usadas no ajuste). Duelo: labirinto 7 real, aventureiro colocado à vista do Minotauro (fixture); o combate é o script Python real. Cenário semeado (todos os conhecimentos), **não é progressão**.`,
      '',
      '| Nível | Peças | Poções | Estratégia | Vitória | Morte | Sem desfecho | Golpes evitados | Dano causado | Dano recebido | Ticks | Mana gasta | Poções usadas | Reação (mediana / p90) | Motivos dos golpes recebidos |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ];
    const cases: [number, string, string][] = [
      [6, 'nenhum', 'sem'],
      [8, 'nenhum', 'sem'],
      [8, 'basico', 'sem'],
      [8, 'basico', 'acessiveis'],
      [8, 'exploracao', 'acessiveis'],
      [10, 'basico', 'acessiveis'],
      [12, 'avancado', 'kit'],
    ];
    for (const [level, gear, pots] of cases)
      for (const id of ['I', 'J', 'K', 'L', 'N']) {
        const rs = SEEDS.map((seed) => go(id, seed, level, gear, pots));
        const teles = rs.flatMap((r) => r.teles);
        const lat = teles.filter((t) => t.dodge !== undefined).map((t) => t.dodge! - t.start);
        const why: Record<string, number> = {};
        for (const t of teles) if (t.hit) why[t.why!] = (why[t.why!] ?? 0) + 1;
        const sl = [...lat].sort((a, b) => a - b);
        out.push(
          `| ${level} | ${gear} | ${pots} | ${FIGHT_NAMES[id]} | ${ratio(rs, (r) => r.win)} | ${ratio(rs, (r) => r.dead)} | ${ratio(rs, (r) => !r.win && !r.dead)} | ${teles.filter((t) => !t.hit).length}/${teles.length} | ${med(rs.map((r) => r.dealt))} | ${med(rs.map((r) => r.taken))} | ${med(rs.map((r) => r.ticks))} | ${med(rs.map((r) => r.manaUsed))} | ${med(rs.map((r) => r.potions))} | ${sl.length ? `${med(sl)} / ${sl[Math.floor(sl.length * 0.9)]}` : '—'} | ${
            Object.entries(why)
              .map(([k, v]) => `${k} ${v}`)
              .join(', ') || '—'
          } |`,
        );
      }
    writeFileSync('docs/balance-07-minotaur.md', out.join('\n') + '\n');
  }, 3_600_000);
});
