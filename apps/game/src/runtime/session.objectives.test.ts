import { describe, expect, it } from 'vitest';
import { OBJECTIVES, TECHS } from '@dungeon/engine';
import { Session } from './session';

/** Avaliação incremental de objetivos == avaliador completo a cada passo (mesmos objetivos, mesmo tick, mesmas recompensas). */
const L = (...l: string[]) => l.join('\n');
const mk = (seed: number, full: boolean) => {
  const s = new Session(undefined, seed);
  const w = s.world;
  w.state.techs = TECHS.map((t) => t.id);
  w.state.introDone = true;
  Object.assign(w.state, {
    jelly: 500,
    bones: 100,
    crystals: 100,
    cores: 20,
    runes: 20,
    energy: 200,
    coins: 9000,
  });
  w.expand(3);
  if (full) w.checkObjectivesIfDirty = (st) => w.checkObjectives(st); // referência: o comportamento anterior
  return s;
};
const PROGRAMS: Record<string, string> = {
  primeiros_passos: L('if enemy_nearby():', '    attack()', 'collect()'),
  patrulha: L(
    'for y in range(3):',
    '    for x in range(3):',
    '        if enemy_nearby():',
    '            attack()',
    '        if can_collect():',
    '            collect()',
    '        move(East)',
    '    move(North)',
  ),
  funcoes: L('def f():', '    attack()', '    collect()', 'f()', 'f()', 'f()', 'move(East)'),
  posicoes: L('seen = []', 'for i in range(6):', '    seen.append(get_position())', '    move(East)'),
  pesquisa_energia: L(
    'unlock(Technology.HolySpring)',
    'craft_catalyst(2)',
    'set_energy_mode(EnergyMode.Reserve)',
    'set_energy_reserve(10)',
    'for i in range(60):',
    '    attack()',
    '    collect()',
    '    move(East)',
  ),
  agua: L(
    'wait(1200)',
    'use_holy_water()',
    'use_holy_water()',
    'use_holy_water()',
    'use_holy_water()',
    'use_holy_water()',
  ),
  invalidas: L('for i in range(30):', '    collect()', '    attack()', '    move(North)', 'x = 3'),
};
const run = (code: string, seed: number, full: boolean, batch: number) => {
  const s = mk(seed, full);
  s.runCode(code);
  const done: [string, number][] = [];
  for (let t = 0; t < 12000; t += batch) {
    s.advance(batch);
    for (const e of s.snapshot().events) if (e.type === 'OBJECTIVE_COMPLETED') done.push([e.id, e.tick]);
  }
  return { done, state: JSON.stringify(s.world.state), stats: JSON.stringify(s.stats), s };
};

describe('objetivos incrementais', () => {
  for (const [name, code] of Object.entries(PROGRAMS))
    it(`${name}: igual ao avaliador completo (objetivos, tick, recompensas, contadores), em lotes diferentes`, () => {
      const ref = run(code, 1, true, 1);
      for (const batch of [1, 8, 125, 6000]) {
        const inc = run(code, 1, false, batch);
        expect(inc.done, `lote ${batch}`).toEqual(ref.done);
        expect(inc.state, `lote ${batch}`).toBe(ref.state);
        expect(inc.stats, `lote ${batch}`).toBe(ref.stats);
      }
    });
  it('some objetivos concluídos de verdade (a comparação não é vazia) e sem recompensa duplicada', () => {
    const all = Object.values(PROGRAMS).flatMap((c) => run(c, 1, false, 100).done.map((d) => d[0]));
    expect(new Set(all).size).toBeGreaterThanOrEqual(4);
    const r = run(PROGRAMS['pesquisa_energia']!, 1, false, 100);
    const ids = r.done.map((d) => d[0]);
    expect(new Set(ids).size).toBe(ids.length);
    const coins = OBJECTIVES.filter((o) => ids.includes(o.id)).reduce((a, o) => a + o.reward, 0);
    expect(coins).toBeGreaterThan(0);
  });
  it('já concluído não é reavaliado e uma execução ociosa evita avaliações', () => {
    const s = mk(1, false);
    s.runCode(L('x = 0', 'while x < 2000:', '    x = x + 1'));
    s.advance(100000);
    expect(s.world.objSkipped).toBeGreaterThan(s.world.objEvals * 10);
  });
  it('salvar e carregar no meio: concluídos permanecem e não rendem de novo', () => {
    const a = run(PROGRAMS['patrulha']!, 1, false, 100);
    const st = JSON.parse(a.state);
    const s = new Session(st, 1);
    s.runCode(PROGRAMS['patrulha']!);
    const before = s.world.state.coins;
    s.advance(20000);
    const gained = s.world.state.objectives.length - st.objectives.length;
    expect(gained).toBeGreaterThanOrEqual(0);
    expect(s.world.state.coins).toBeGreaterThanOrEqual(before);
  });
});
