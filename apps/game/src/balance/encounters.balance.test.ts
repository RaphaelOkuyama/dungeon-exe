import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CONFIG,
  ENCOUNTERS,
  TRAINING_KINDS,
  computeStats,
  mitigate,
  trainingDef,
  TECHS,
  createWorldState,
} from '@dungeon/engine';
import { Session } from '../runtime/session';
import { GENERIC } from './strategies06';
import { KIT, runEncounter, type EncResult } from './enc06';

/**
 * Balanceamento do combate espacial (06-G). Estratégias A–H são programas Python reais, rodando no interpretador.
 * Cenário semeado (NÃO é progressão): todos os conhecimentos, nível dado, mochila fixa, kit de peças raras +2/+3 nas variantes "kit".
 * Parte 1 (sempre roda): garantias — o ingênuo não vence chefes; a estratégia H vence cada chefe no nível indicado.
 * Parte 2 (BALANCE=1): tabelas completas (10 sementes) gravadas em docs/balance-06.md.
 */
const BAG = { greater_health: 4, antidote: 3, minor_health: 4, greater_mana: 4 };
const BOSSES = ENCOUNTERS.filter((e) => e.boss);
const SOLVE_LEVEL: Record<string, number> = { slime_king: 6, skeleton_emperor: 10, ancient_hydra: 6 };

const sim = (enc: string, strat: string, level: number, seed: number, kit: boolean, maxTicks = 20_000) => {
  const d = ENCOUNTERS.find((e) => e.id === enc)!;
  return runEncounter(enc, GENERIC[strat]!(d.constant), {
    level,
    seed,
    bag: BAG,
    maxTicks,
    gear: kit ? KIT : [],
  });
};

describe('garantias de balanceamento dos encontros', () => {
  for (const b of BOSSES) {
    it(`${b.id}: o ingênuo (B) perde e a estratégia H vence no nível ${SOLVE_LEVEL[b.id]} com o kit`, () => {
      for (const seed of [1, 2, 3]) {
        const naive = sim(b.id, 'B', SOLVE_LEVEL[b.id]!, seed, true);
        expect(naive.result, `B seed ${seed}`).not.toBe('VICTORY');
        expect(naive.error).toBeUndefined();
        const h = sim(b.id, 'H', SOLVE_LEVEL[b.id]!, seed, true, 30_000);
        expect(h.error, `H seed ${seed}`).toBeUndefined();
        expect(h.result, `H seed ${seed}: ${JSON.stringify(h)}`).toBe('VICTORY');
      }
    });
  }
  it('parado (A) nunca vence nada, nem encontros simples', () => {
    for (const e of ENCOUNTERS) expect(sim(e.id, 'A', 8, 1, true).result).not.toBe('VICTORY');
  });
  it('a estratégia H vence todos os encontros comuns no nível 8 com o kit', () => {
    for (const e of ENCOUNTERS.filter((x) => !x.boss && !x.endgameOnly)) {
      const r = sim(e.id, 'H', 8, 2, true);
      expect(r.error, e.id).toBeUndefined();
      expect(r.result, `${e.id}: ${JSON.stringify(r)}`).toBe('VICTORY');
    }
  });
});

const med = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)]! : 0;
};
const disp = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? `${s[0]}–${s[s.length - 1]}` : '—';
};

describe.runIf(!!process.env['BALANCE'])('relatório completo (BALANCE=1)', () => {
  it('gera docs/balance-06.md', () => {
    const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const LEVELS = [6, 10];
    const out: string[] = [];
    out.push(
      '# Balanceamento 06 — combate espacial, monstros e chefes',
      '',
      'Gerado por `BALANCE=1 npx vitest run apps/game/src/balance/encounters.balance.test.ts`. Estratégias A–H são programas Python reais executados pelo interpretador do jogo (ver `apps/game/src/balance/strategies06.ts`). Cenário **semeado**: todos os conhecimentos, mochila fixa (4 poções de vida superior, 4 de vida menor, 4 de mana superior, 3 antídotos), kit de peças fabricáveis +2/+3 quando indicado. **Não é progressão legítima.**',
      '',
      '- A: parado · B: persegue e ataca o mais próximo · C: ataca o adjacente mais fraco · D: sai da área anunciada · E: D + esquiva, Golpe Poderoso, Investida, Cura · F: E + poções e antídoto · G: tático corpo a corpo · H: tático com magia (escolhe a magia à qual o alvo é mais vulnerável, alcance 4).',
      `- ${SEEDS.length} sementes por célula; limite de 20 000 ticks por execução (chefes: 30 000). Vitórias/${SEEDS.length}, vida restante mediana na vitória, ticks medianos (mín–máx).`,
      '',
    );
    for (const kit of [false, true]) {
      for (const level of LEVELS) {
        out.push(
          `## Nível ${level}${kit ? ' com kit' : ' sem equipamento'}`,
          '',
          '| Encontro | ' + 'ABCDEFGH'.split('').join(' | ') + ' |',
          '|---|' +
            'ABCDEFGH'
              .split('')
              .map(() => '---')
              .join('|') +
            '|',
        );
        for (const e of ENCOUNTERS) {
          const cells: string[] = [];
          for (const k of 'ABCDEFGH') {
            const rs: EncResult[] = SEEDS.map((s) => sim(e.id, k, level, s, kit, e.boss ? 30_000 : 20_000));
            const wins = rs.filter((r) => r.result === 'VICTORY');
            const errs = rs.filter((r) => r.error).length;
            cells.push(
              `${wins.length}/${rs.length}` +
                (wins.length
                  ? ` (${Math.round(med(wins.map((r) => (100 * r.hpLeft) / r.maxHp)))}%, ${med(wins.map((r) => r.ticks))}t, ${disp(wins.map((r) => r.ticks))})`
                  : '') +
                (errs ? ` ⚠${errs}` : ''),
            );
          }
          out.push(`| ${e.name} | ${cells.join(' | ')} |`);
        }
        out.push('');
      }
    }
    // sobrevivência no treino (05): por que o nível 6 raramente cai
    out.push(
      '## Sobrevivência no campo de treinamento (investigação do nível 6)',
      '',
      'Dano por 1000 ticks do inimigo de treino (já mitigado pela defesa do herói sem equipamento) contra a vida máxima, por nível. Quanto menor a razão "tempo para cair", mais perigoso.',
      '',
      '| Inimigo | Nível | Dano/1000 ticks | Vida máx. | Ticks até cair (sem cura) |',
      '|---|---|---|---|---|',
    );
    for (const kind of TRAINING_KINDS) {
      const def = trainingDef(kind)!;
      for (const level of [1, 3, 6, 10]) {
        const st = computeStats(level, {});
        const dmg = mitigate(def.damage, def.type === 'physical' ? st.defense : st.magicDefense, 0);
        const per1000 = Math.round((dmg * 1000) / def.interval);
        out.push(
          `| ${kind} | ${level} | ${per1000} | ${st.maxHealth} | ${Math.round((st.maxHealth * 1000) / Math.max(1, per1000))} |`,
        );
      }
    }
    out.push('');
    // economia do equipamento
    out.push(
      '## Retorno do equipamento na produção (cenário semeado, arena 8×8)',
      '',
      'Patrulha completa 8×8 por 60 000 ticks, sementes 1–5, todos os conhecimentos. "Ações/1000 ticks" = ataques + coletas válidos; moedas e gelatina por 1000 ticks.',
      '',
      '| Peça | Ações/1000 ticks | Moedas/1000 ticks | Gelatina/1000 ticks |',
      '|---|---|---|---|',
    );
    const PATROL = [
      'while True:',
      '    for y in range(8):',
      '        for x in range(8):',
      '            if enemy_nearby():',
      '                attack()',
      '            if can_collect():',
      '                collect()',
      '            move(East)',
      '        move(North)',
    ].join('\n');
    const econ = (gear: string[]) => {
      const rows = [1, 2, 3, 4, 5].map((seed) => {
        const st = createWorldState(seed);
        st.techs = TECHS.map((t) => t.id);
        st.introDone = true;
        st.level = 8;
        const s = new Session(st);
        s.world.expand(8);
        for (const g of gear) {
          const uid = s.world.grantItem(g);
          s.world.equip(uid);
        }
        const c0 = s.world.state.coins;
        const j0 = s.world.state.jelly;
        s.runCode(PATROL);
        s.advance(60_000);
        const k = (n: number) => Math.round(((n * 1000) / 60_000) * 10) / 10;
        return [
          k(s.stats.validAttacks + s.stats.validCollects),
          k(s.world.state.coins - c0),
          k(s.world.state.jelly - j0),
        ] as const;
      });
      const m = (i: 0 | 1 | 2) => med(rows.map((r) => r[i] * 10)) / 10;
      return `${m(0)} | ${m(1)} | ${m(2)}`;
    };
    for (const [name, gear] of [
      ['Sem peças', []],
      ['Botas do Viajante (mover −)', ['traveler_boots']],
      ['Amuleto da Eficiência (coletar −20%)', ['efficiency_amulet']],
      ['Botas + Amuleto', ['traveler_boots', 'efficiency_amulet']],
      ['Anel da Energia (só reduz consumo)', ['energy_ring']],
    ] as [string, string[]][])
      out.push(`| ${name} | ${econ(gear)} |`);
    out.push(
      '',
      '_Anel da Energia e o encantamento Eficiência energética só reduzem o consumo de energia (piso 60%); sem fonte de energia ativa o ganho de produção medido é nulo — ver docs/balance-05.md para o consumo._',
      '',
      `Parâmetros globais: XP para nível n = ${CONFIG.xpToNext(1)}·n; nível máx. ${CONFIG.hero.levelCap}.`,
      '',
    );
    writeFileSync('docs/balance-06.md', out.join('\n'));
    expect(out.length).toBeGreaterThan(20);
  }, 3_000_000);
});
