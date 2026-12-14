import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RELICS, closureOf, techById, type WorldState } from '@dungeon/engine';
import { stratH } from '../balance/strategies06';
import { abyssProgram } from '../balance/abyss13';
import { combatProgram } from '../balance/arena13';
import { newCampaign, newGamePlus } from '../persistence/db';
import { ENDGAME_SAVE_VERSION, parseSave } from '../persistence/schema';
import { Session } from './session';

/**
 * Jornada tradicional da 13. Parte do mundo final da jornada legítima da 07 (campanha nova, seed 7: primeiro slime,
 * automação, economia, equipamentos, Rei dos Slimes e labirinto concluído, nível 79), gerado por
 * `JOURNEY07_WORLD=docs/benchmarks/journey-07-world.json npx vitest run apps/game/src/runtime/session.journey-final.test.ts`.
 * Daqui em diante só ações de jogador: Python pelo interpretador, compras na árvore com moedas da campanha, Portal,
 * relíquia e New Game+ pelas mesmas funções da interface.
 */
const WORLD = process.env['JOURNEY13_FROM'] ?? 'docs/benchmarks/journey-07-world.json';

describe.runIf(existsSync(WORLD))('jornada tradicional até o New Game+', () => {
  it('vence Imperador e Hidra, abre o Portal, extrai do Abismo, vence a Arena, compra relíquia e cria o NG+', () => {
    const start = JSON.parse(readFileSync(WORLD, 'utf8')) as WorldState;
    expect(start.encMeta.done['slime_king']?.wins).toBe(1);
    expect(start.dun.sites['maze']?.completed).toBe(1);
    const s = new Session(start);
    const w = s.world.state;
    const steps: Record<string, number> = {};
    const mark = (name: string) => (steps[name] = w.tick);
    const run = (code: string, cap: number) => {
      s.runCode(code);
      for (let t = 0; t < cap && s.runState === 'RUNNING'; t += 5000) s.advance(5000);
      const snap = s.snapshot();
      expect(snap.diagnostics.map((d) => d.message)).toEqual([]);
      s.stop();
      return snap;
    };
    // Compra pela árvore: mesma ação do botão, paga com as moedas da campanha.
    const spent: Record<string, number> = {};
    const learn = (goal: string) => {
      // Mesma ordem que um jogador seguiria na árvore: pré-requisitos antes.
      const want = closureOf(goal).filter((id) => !w.techs.includes(id));
      while (want.length) {
        const id = want.find((t) => techById(t)!.requires.every((r) => w.techs.includes(r)))!;
        const coins = w.coins;
        const r = s.world.buy(id);
        expect(r.ok, `${id}: ${r.ok ? '' : r.reason} (${w.coins} moedas)`).toBe(true);
        spent[id] = coins - w.coins;
        want.splice(want.indexOf(id), 1);
      }
    };
    const rest =
      'descansos = 0\nwhile get_health() < get_max_health() and descansos < 40:\n    rest()\n    descansos = descansos + 1';

    run(rest, 10_000);
    run(stratH('SkeletonEmperor'), 60_000);
    expect(w.encMeta.done['skeleton_emperor']?.wins).toBe(1);
    mark('Imperador Esqueleto');
    run(rest, 10_000);
    run(stratH('AncientHydra'), 60_000);
    expect(w.encMeta.done['ancient_hydra']?.wins).toBe(1);
    mark('Hidra Ancestral');

    expect(s.world.endgame.conclude()).toBe(true);
    mark('Portal das Três Marcas');
    for (const goal of [
      'abyss_portal',
      'endgame_combat',
      'trap_disarm',
      'swift2',
      'antidote',
      'effect_sense',
      'print_tech',
    ])
      learn(goal);
    mark('conhecimentos de endgame');

    run(abyssProgram('E', 'classic', 5), 2_000_000);
    const abyss = w.endgame!.history[0]!;
    expect(abyss.mode).toBe('abyss');
    expect(abyss.result).toBe('extracted');
    expect(abyss.cleared).toBeGreaterThanOrEqual(1);
    mark('extração do Abismo');

    run(rest, 10_000);
    run(combatProgram('MA', 'enter_arcane_arena("classic")'), 100_000);
    const arena = w.endgame!.history[0]!;
    expect(arena).toMatchObject({ mode: 'arena', result: 'victory' });
    mark('vitória na Arena');

    // Relíquia ganha por desempenho (requisito diferente de "portal" quando possível).
    const relic =
      RELICS.find((r) => r.requirement !== 'portal' && s.world.endgame.eligibleRelic(r.id)) ??
      RELICS.find((r) => s.world.endgame.eligibleRelic(r.id))!;
    expect(s.world.endgame.buyRelic(relic.id)).toBe(true);
    expect(s.world.endgame.buyRelic(relic.id)).toBe(false);
    mark('relíquia');

    // New Game+: slot novo, regras validadas, campanha original intacta.
    const origin = newCampaign('Jornada 13');
    const source = parseSave({ ...origin, world: structuredClone(w), saveVersion: ENDGAME_SAVE_VERSION });
    expect(source.ok).toBe(true);
    if (!source.ok) return;
    const before = JSON.stringify(source.save.world);
    expect(newGamePlus(source.save, ['scarce_resources', 'nonexistent' as never], 113)).toBeNull();
    const plus = newGamePlus(
      source.save,
      ['scarce_resources', 'complex_expeditions', 'scarce_resources'],
      113,
    )!;
    expect(plus).not.toBeNull();
    expect(JSON.stringify(source.save.world)).toBe(before);
    expect(plus.id).not.toBe(source.save.id);
    expect(plus.world.seed).toBe(113);
    expect(plus.world.techs).toEqual(['attack']);
    expect([plus.world.coins, plus.world.jelly, plus.world.ancient, plus.world.level]).toEqual([0, 0, 0, 1]);
    expect(plus.world.endgame?.origin).toEqual({
      name: 'Jornada 13',
      seed: 7,
      rules: ['scarce_resources', 'complex_expeditions'],
    });
    expect(plus.world.endgame?.history).toEqual([]);
    expect(plus.world.endgame?.records).toEqual({});
    mark('New Game+');

    // Os dois slots carregam e continuam jogáveis de forma independente.
    const reload = (save: unknown) => {
      const r = parseSave(JSON.parse(JSON.stringify(save)));
      expect(r.ok).toBe(true);
      return r.ok ? r.save : null;
    };
    const a = reload(source.save)!;
    const b = reload(plus)!;
    const sa = new Session(a.world);
    const sb = new Session(b.world);
    const coinsA = a.world.coins;
    sa.runCode('attack()\ncollect()');
    const tickB = b.world.tick;
    // Slot novo: só `attack` foi adquirido; a política de conhecimento reiniciado vale para o código também.
    sb.runCode('attack()\nattack()\nattack()');
    sa.advance(5000);
    sb.advance(20_000);
    expect(sa.snapshot().diagnostics).toEqual([]);
    expect(sb.snapshot().diagnostics).toEqual([]);
    expect(sa.world.state.endgame?.completed).not.toBeNull();
    expect(sa.world.state.coins).toBeGreaterThanOrEqual(coinsA);
    expect(sb.world.state.tick).toBeGreaterThan(tickB);
    expect(sb.world.stats.validAttacks + sb.world.stats.invalidAttacks).toBe(3);
    expect(sb.world.state.endgame?.completed ?? null).toBeNull();
    expect(sb.world.state.endgame?.relics ?? []).toEqual([]);
    mark('dois slots retomados');

    const report = {
      from: WORLD,
      steps,
      level: w.level,
      coins: w.coins,
      spent,
      abyss: { result: abyss.result, cleared: abyss.cleared, coins: abyss.coins },
      arena: { result: arena.result, cleared: arena.cleared },
      relic: relic.id,
      plus: { seed: plus.world.seed, rules: plus.world.endgame?.origin?.rules },
      objectives: w.objectives.filter((id) => id.startsWith('endgame_')),
    };
    console.log('JOURNEY13', JSON.stringify(report));
    if (process.env['JOURNEY13_OUT'])
      writeFileSync(process.env['JOURNEY13_OUT'], JSON.stringify(report, null, 1));
  }, 600_000);
});
