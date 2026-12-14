import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { World } from './world';

const mk = (mode: 'off' | 'auto' | 'reserve' = 'auto', energy = 100) => {
  const w = World.create(1);
  w.state.techs = ['attack', 'collect', 'movement', 'energy_control', 'energy_reserve', 'swift1'];
  w.state.energy = energy;
  w.setEnergyMode(mode);
  return w;
};
const A = CONFIG.costs.attack;

describe('energia arcana', () => {
  it('desligada: velocidade normal, nenhum consumo', () => {
    const w = mk('off');
    expect(w.act(A)).toBe(w.scale(A));
    expect(w.state.energy).toBe(100);
    expect(w.state.eco.energyActive).toBe(false);
  });
  it('sem a tecnologia o modo não faz efeito', () => {
    const w = mk('auto');
    w.state.techs = ['attack'];
    expect(w.act(A)).toBe(w.scale(A));
    expect(w.state.energy).toBe(100);
  });
  it('energizada: metade da duração e 1 unidade por 100 ticks nominais', () => {
    const w = mk('auto');
    w.state.techs = ['attack', 'energy_control'];
    const t = w.act(100);
    expect(t).toBe(50);
    expect(w.state.energy).toBe(99);
    expect(w.state.eco.ledger.consumed.energy).toBe(1);
    expect(w.state.eco.energyActive).toBe(true);
  });
  it('consumo fracionário acumula em milésimos sem perder nada', () => {
    const w = mk('auto');
    w.state.techs = ['attack', 'energy_control'];
    for (let i = 0; i < 10; i++) w.act(25); // 10 × 25 = 250 ticks nominais = 2,5 unidades
    expect(w.state.energy).toBe(98);
    expect(w.state.eco.energyFrac).toBe(500);
  });
  it('energia insuficiente: a ação segue normal e não debita nada', () => {
    const w = mk('auto', 0);
    w.state.techs = ['attack', 'energy_control'];
    expect(w.act(100)).toBe(100);
    expect(w.state.energy).toBe(0);
    expect(w.state.eco.energyActive).toBe(false);
  });
  it('reserva: nunca desce abaixo do mínimo', () => {
    const w = mk('reserve', 12);
    w.state.techs = ['attack', 'energy_control', 'energy_reserve'];
    w.setEnergyReserve(10);
    let fast = 0;
    for (let i = 0; i < 20; i++) if (w.act(100) === 50) fast++;
    expect(fast).toBe(2);
    expect(w.state.energy).toBe(10);
  });
  it('melhorias: eficiência reduz consumo; velocidade reduz duração; nunca zero', () => {
    const w = mk('auto', 1000);
    w.state.techs = ['attack', 'energy_control'];
    w.state.eco.upgrades = { energy_efficiency: 5, action_speed: 5 };
    expect(w.act(100)).toBe(Math.round(100 * Math.max(0.3, 0.5 * Math.pow(0.92, 5))));
    expect(w.state.energy).toBeGreaterThanOrEqual(999 - 1);
    expect(w.act(1)).toBeGreaterThanOrEqual(1);
    w.state.eco.upgrades = { action_speed: 50 };
    expect(w.act(1)).toBe(1);
  });
  it('bônus aplicado uma única vez: velocidade (swift) primeiro, energia depois', () => {
    const w = mk('auto');
    // swift1 = 0,8 → 100 → 80 → energizado 40
    expect(w.act(100)).toBe(40);
  });
  it('melhoria repetível: custo cresce, respeita o máximo e a tecnologia', () => {
    const w = mk('auto');
    w.state.coins = 1e6;
    w.state.crystals = 1000;
    w.state.runes = 100;
    w.state.cores = 100;
    expect(w.upgrade('energy_storage')).toMatchObject({ ok: true, level: 1 });
    expect(w.state.eco.caps.energy).toBe(300);
    const before = w.state.coins;
    w.upgrade('energy_storage');
    expect(before - w.state.coins).toBe(Math.ceil(100 * 1.6)); // nível 1 → custo base × 1,6
    for (let i = 0; i < 20; i++) w.upgrade('energy_storage');
    expect(w.level('energy_storage')).toBe(10);
    expect(w.upgrade('energy_storage')).toMatchObject({ ok: false, reason: 'max' });
    expect(w.upgrade('inexistente')).toMatchObject({ ok: false, reason: 'unknown' });
    const v = mk('auto');
    v.state.techs = ['attack'];
    v.state.coins = 1e6;
    expect(v.upgrade('energy_storage')).toMatchObject({ ok: false, reason: 'locked' });
  });
  it('capacidade limita a entrada e registra o desperdício', () => {
    const w = mk('auto', 190);
    expect(w.deposit('energy', 50)).toBe(10);
    expect(w.state.eco.ledger.wasted.energy).toBe(40);
  });
});
