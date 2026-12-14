import { describe, expect, it } from 'vitest';
import { mitigate, rollCrit, withCrit } from './combat';

describe('fórmula de dano', () => {
  it('defesa: dano × 100 / (100 + defesa), arredondado para baixo', () => {
    expect(mitigate(10, 0, 0)).toBe(10);
    expect(mitigate(10, 100, 0)).toBe(5);
    expect(mitigate(10, 50, 0)).toBe(6); // 6,67 → 6
  });
  it('resistência reduz, vulnerabilidade aumenta; arredonda uma vez no fim', () => {
    expect(mitigate(10, 0, 250)).toBe(7); // 7,5 → 7
    expect(mitigate(10, 0, -250)).toBe(12); // 12,5 → 12
    expect(mitigate(10, 100, 250)).toBe(3); // 3,75 → 3 (não 5 × 0,75 arredondado em dois passos)
  });
  it('dano mínimo é 1; imunidade (≥100%) dá 0; vulnerabilidade tem teto de −100%', () => {
    expect(mitigate(1, 400, 750)).toBe(1);
    expect(mitigate(10, 0, 1000)).toBe(0);
    expect(mitigate(10, 0, 5000)).toBe(0);
    expect(mitigate(10, 0, -9999)).toBe(20);
  });
  it('entradas inválidas não geram dano nem NaN', () => {
    for (const v of [0, -5, NaN, Infinity]) expect(mitigate(v, 0, 0)).toBe(0);
    expect(mitigate(10, -50, 0)).toBe(10); // defesa negativa vira 0
  });
  it('crítico multiplica o bruto antes da defesa', () => {
    expect(withCrit(10, 1500)).toBe(15);
    expect(mitigate(withCrit(10, 1500), 100, 0)).toBe(7);
  });
  it('rollCrit é determinístico e só consome o RNG com chance positiva', () => {
    expect(rollCrit(0, 123)).toEqual({ crit: false, rng: 123 });
    const a = rollCrit(500, 123);
    expect(rollCrit(500, 123)).toEqual(a);
    expect(a.rng).not.toBe(123);
    let rng = 7;
    let n = 0;
    for (let i = 0; i < 2000; i++) {
      const r = rollCrit(250, rng);
      rng = r.rng;
      if (r.crit) n++;
    }
    expect(n).toBeGreaterThan(400);
    expect(n).toBeLessThan(600);
  });
});
