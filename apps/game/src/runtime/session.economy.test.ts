import { describe, expect, it } from 'vitest';
import { TECHS } from '@dungeon/engine';
import { Session } from './session';

const rich = (seed = 1, extra: Record<string, unknown> = {}) => {
  const s = new Session(undefined, seed);
  const w = s.world;
  w.state.techs = TECHS.map((t) => t.id);
  w.state.introDone = true;
  Object.assign(w.state, {
    jelly: 200,
    bones: 50,
    crystals: 50,
    cores: 20,
    runes: 20,
    energy: 150,
    coins: 5000,
    ...extra,
  });
  w.expand(3);
  return s;
};
const L = (...l: string[]) => l.join('\n');
const run = (s: Session, code: string, budget = 20_000) => {
  s.runCode(code);
  s.advance(budget);
  return s;
};
const prints = (s: Session) =>
  s
    .snapshot()
    .logs.filter((l) => l.kind === 'print')
    .map((l) => l.text);

describe('energia pela API do jogador', () => {
  it('liga o modo, consulta capacidade e estado', () => {
    const s = run(
      rich(),
      L(
        'set_energy_mode(EnergyMode.Auto)',
        'print(get_capacity(Resource.Energy))',
        'print(get_capacity(Resource.Coins))',
        'attack()',
        'print(is_energy_active())',
        'print(get_resource(Resource.Energy))',
      ),
      2000,
    );
    expect(s.runState, JSON.stringify(s.diagnostics)).toBe('COMPLETED');
    expect(prints(s)).toEqual(['200', 'None', 'True', '150']);
  });
  it('energizar acelera o mesmo algoritmo e o resultado não depende do tamanho dos lotes', () => {
    const code = L(
      'set_energy_mode(EnergyMode.Auto)',
      'for i in range(30):',
      '    attack()',
      '    collect()',
      '    move(East)',
    );
    const a = run(rich(5), code, 100_000);
    const slow = run(rich(5, { energy: 0 }), code, 100_000);
    expect(a.world.state.tick).toBeLessThan(slow.world.state.tick);
    const b = rich(5);
    b.runCode(code);
    for (let i = 0; i < 4000; i++) b.advance(13);
    expect(JSON.stringify(b.world.state)).toBe(JSON.stringify(a.world.state));
  });
  it('reserva por código nunca é violada', () => {
    const s = run(
      rich(2, { energy: 40 }),
      L(
        'set_energy_mode(EnergyMode.Reserve)',
        'set_energy_reserve(30)',
        'for i in range(200):',
        '    attack()',
        '    move(East)',
      ),
      200_000,
    );
    expect(s.runState).toBe('COMPLETED');
    expect(s.world.state.energy).toBeGreaterThanOrEqual(30);
  });
  it('entradas inválidas viram erros e não alteram nada', () => {
    for (const code of [
      'set_energy_mode(1)',
      'set_energy_mode("Auto")',
      'set_energy_reserve(-1)',
      'set_energy_reserve(1.5)',
      'set_energy_reserve("a")',
      'get_capacity(Enemy.Golem)',
      'get_capacity()',
      'EnergyMode.Auto = 3',
    ]) {
      const s = run(rich(), code, 1000);
      expect(s.runState, code).toBe('ERROR');
      expect(s.world.state.eco.energyMode, code).toBe('off');
      expect(s.world.state.eco.energyReserve, code).toBe(0);
    }
  });
  it('sem o conhecimento, as funções continuam bloqueadas', () => {
    const s = new Session(undefined, 1);
    s.runCode('set_energy_mode(EnergyMode.Auto)');
    expect(s.diagnostics[0]?.kind).toBe('locked');
  });
  it('melhorias pela interface passam pela mesma validação do motor', () => {
    const s = rich();
    expect(s.upgrade('energy_storage').ok).toBe(true);
    expect(s.world.state.eco.caps.energy).toBe(300);
    s.world.state.coins = 0;
    expect(s.upgrade('energy_storage').ok).toBe(false);
    expect(s.world.state.eco.caps.energy).toBe(300);
    s.setEnergy('auto', 10);
    expect(s.world.state.eco.energyMode).toBe('auto');
    expect(s.world.state.eco.energyReserve).toBe(10);
  });
});

describe('água, catalisador, corrupção e pesquisa pela API', () => {
  it('água sagrada: consulta bênção, aplica e valida', () => {
    const s = run(
      rich(3, { water: 3 }),
      L(
        'print(get_blessing())',
        'print(use_holy_water())',
        'print(get_blessing())',
        'print(get_capacity(Resource.HolyWater))',
      ),
      3000,
    );
    expect(s.runState, JSON.stringify(s.diagnostics)).toBe('COMPLETED');
    expect(prints(s)).toEqual(['0.0', 'True', '0.25', '100']);
  });
  it('catalisador e corrupção pelo código; entradas inválidas viram erro', () => {
    const s = run(
      rich(4),
      L(
        'print(craft_catalyst(1))',
        'clear_tile()',
        'prepare_circle()',
        'summon(Enemy.CrystalElemental)',
        'print(use_catalyst())',
        'print(use_catalyst())',
        'print(get_corruption())',
        'print(is_corrupted())',
      ),
      5000,
    );
    expect(s.runState, JSON.stringify(s.diagnostics)).toBe('COMPLETED');
    expect(prints(s)).toEqual(['True', 'True', 'False', '1', 'False']);
    for (const code of [
      'craft_catalyst("a")',
      'craft_catalyst()',
      'craft_catalyst(1.5)',
      'use_catalyst(1)',
      'is_corrupted(2)',
    ]) {
      const e = run(rich(), code, 1000);
      expect(e.runState, code).toBe('ERROR');
    }
  });
  it('quantidades absurdas não gastam nada (negativo, enorme, NaN)', () => {
    const s = rich();
    const snap = JSON.stringify(s.world.state.jelly) + s.world.state.catalyst;
    for (const n of ['-1', '0', '99999999999', '1e308', '21']) run(s, `print(craft_catalyst(${n}))`, 500);
    expect(JSON.stringify(s.world.state.jelly) + s.world.state.catalyst).toBe(snap);
  });
  it('unlock() usa a validação da Árvore; conhecimento novo não habilita código já rejeitado', () => {
    const s = rich(6);
    s.world.state.techs = s.world.state.techs.filter(
      (t) => t !== 'holy_spring' && t !== 'holy_apply' && t !== 'blessing_sense',
    );
    s.world.state.coins = 1000;
    s.world.state.crystals = 20;
    const ok = run(
      s,
      L(
        'print(is_unlocked(Technology.HolySpring))',
        'print(get_unlock_cost(Technology.HolySpring))',
        'print(can_unlock(Technology.HolySpring))',
        'print(unlock(Technology.HolySpring))',
        'print(is_unlocked(Technology.HolySpring))',
        'print(unlock(Technology.HolySpring))',
      ),
      3000,
    );
    expect(prints(ok)).toEqual(['False', '180', 'True', 'True', 'True', 'False']);
    expect(s.world.state.coins).toBe(1000 - 180 + 200); // +200: objetivo auto_research
    expect(s.world.state.crystals).toBe(5);
    // código que usa uma função ainda bloqueada continua rejeitado, mesmo que unlock() a compre antes na mesma execução
    const t = rich(6);
    t.world.state.techs = t.world.state.techs.filter((x) => x !== 'holy_apply');
    run(t, L('unlock(Technology.HolyApply)', 'use_holy_water()'), 2000);
    expect(t.runState).toBe('ERROR');
    expect(t.diagnostics[0]?.kind).toBe('locked');
    expect(t.world.state.techs).not.toContain('holy_apply');
  });
  it('unlock() sem pré-requisito, nível ou recursos: False, nada gasto', () => {
    const s = rich(7);
    s.world.state.techs = s.world.state.techs.filter((x) => x !== 'catalysts');
    s.world.state.coins = 10;
    const before = JSON.stringify(s.world.state.coins);
    const r = run(
      s,
      L('print(can_unlock(Technology.Catalysts))', 'print(unlock(Technology.Catalysts))'),
      1000,
    );
    expect(prints(r)).toEqual(['False', 'False']);
    expect(JSON.stringify(r.world.state.coins)).toBe(before);
    for (const code of ['unlock("x")', 'unlock(Technology.Nada)', 'unlock(Resource.Coins)', 'unlock(1)'])
      expect(run(rich(), code, 500).runState, code).toBe('ERROR');
  });
});

describe('objetivos da implementação 04 (simulação real)', () => {
  const done = (s: Session) => s.world.state.objectives;
  it('pesquisa automática, alquimista, energia e reserva', () => {
    const s = rich(9, { energy: 200 });
    s.world.state.techs = s.world.state.techs.filter(
      (t) => t !== 'holy_spring' && t !== 'holy_apply' && t !== 'blessing_sense',
    );
    run(
      s,
      L(
        'unlock(Technology.HolySpring)',
        'craft_catalyst(2)',
        'clear_tile()',
        'prepare_circle()',
        'summon(Enemy.CrystalElemental)',
        'use_catalyst()',
        'set_energy_mode(EnergyMode.Reserve)',
        'set_energy_reserve(10)',
        'for i in range(40):',
        '    attack()',
        '    move(East)',
      ),
      200_000,
    );
    expect(s.runState, JSON.stringify(s.diagnostics)).toBe('COMPLETED');
    for (const id of ['auto_research', 'smart_reserve']) expect(done(s), id).toContain(id);
    expect(done(s)).not.toContain('corruption_researcher'); // nenhuma criatura corrompida derrotada
  });
  it('não completa sem fazer: execução vazia não rende nenhum dos 9', () => {
    const s = run(rich(), 'x = 1', 1000);
    for (const id of [
      'sustainable_energy',
      'smart_reserve',
      'efficient_spring',
      'alchemist',
      'corruption_researcher',
      'auto_research',
      'arcane_engineer',
    ])
      expect(done(s)).not.toContain(id);
  });
});
