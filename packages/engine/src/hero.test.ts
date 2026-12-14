import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { World, createWorldState } from './world';
import { computeStats, heroAt, newHero, syncHero } from './hero';

describe('atributos do aventureiro', () => {
  it('nível 1 preserva os valores iniciais do projeto', () => {
    const s = computeStats(1, { attack: 6 }); // 6 = Espada do Aprendiz
    expect(s.maxHealth).toBe(100);
    expect(s.maxMana).toBe(30);
    expect(s.attack).toBe(CONFIG.warrior.damage); // punhos 4 + espada 6: sem contar duas vezes
    expect(s.magic).toBe(5);
    expect(s.defense).toBe(0);
    expect(s.critChance).toBe(0);
  });
  it('crescimento é moderado e limitado pelo teto de nível', () => {
    const a = computeStats(31);
    const b = computeStats(500);
    expect(a).toEqual(b);
    expect(a.attack).toBe(4 + 30);
    expect(a.maxHealth).toBe(100 + 8 * 30);
  });
  it('modificadores respeitam limites (resistência, crítico, defesa, vida mínima)', () => {
    const s = computeStats(1, {
      fireRes: 5000,
      iceRes: -5000,
      critChance: 9999,
      maxHealth: -999,
      defense: -5,
    });
    expect(s.fireRes).toBe(CONFIG.hero.limits.maxResist);
    expect(s.iceRes).toBe(CONFIG.hero.limits.minResist);
    expect(s.critChance).toBe(CONFIG.hero.limits.critChance);
    expect(s.maxHealth).toBe(1);
    expect(s.defense).toBe(0);
  });
  it('produção continua com dano fixo: subir de nível não muda o dano da arena', () => {
    const w = World.create(1);
    w.state.level = 20;
    expect(w.stat('attack')).toBeGreaterThan(CONFIG.warrior.damage);
    expect(CONFIG.warrior.damage).toBe(10);
  });
});

describe('vida e mana', () => {
  it('mundo novo começa com vida e mana cheias', () => {
    const w = World.create(1);
    expect(w.health()).toBe(100);
    expect(w.mana()).toBe(30);
    expect(w.isAlive()).toBe(true);
  });
  it('mana é gasta atomicamente, nunca fica negativa e regenera com o tempo simulado', () => {
    const w = World.create(1);
    expect(w.spendMana(31)).toBe(false);
    expect(w.mana()).toBe(30);
    expect(w.spendMana(30)).toBe(true);
    expect(w.spendMana(1)).toBe(false);
    expect(w.mana()).toBe(0);
    w.state.tick += 1000; // 10 por 1000 ticks
    expect(w.mana()).toBe(10);
    w.state.tick += 100_000;
    expect(w.mana()).toBe(30);
  });
  it('valores inválidos são rejeitados (NaN, Infinity, negativos, fracionários)', () => {
    const w = World.create(1);
    for (const v of [NaN, Infinity, -1, 1.5]) {
      expect(w.spendMana(v)).toBe(false);
      expect(w.heal(v)).toBe(0);
      expect(w.restoreMana(v)).toBe(0);
    }
    expect(w.mana()).toBe(30);
  });
  it('cura e restauração respeitam o máximo e devolvem o que coube', () => {
    const w = World.create(1);
    w.state.hero.hp = 90;
    expect(w.heal(50)).toBe(10);
    expect(w.health()).toBe(100);
    w.spendMana(20);
    expect(w.restoreMana(100)).toBe(20);
    expect(w.mana()).toBe(30);
  });
  it('subir de nível aumenta o máximo mas não cura de graça', () => {
    const w = World.create(1);
    w.state.hero.hp = 40;
    w.state.xp = 10; // nível 1 → 2
    (w as unknown as { gainXp(n: number): void }).gainXp(0);
    expect(w.state.level).toBe(2);
    expect(w.stat('maxHealth')).toBe(108);
    expect(w.state.hero.hp).toBe(40);
  });
});

describe('regeneração: equivalência temporal', () => {
  const run = (steps: number[]) => {
    const h = newHero(1, 0);
    h.hp = 10;
    h.mana = 0;
    const st = computeStats(1);
    let t = 0;
    for (const d of steps) {
      t += d;
      syncHero(h, t, st);
    }
    return h;
  };
  it('tick a tick, em lotes e de uma vez dão o mesmo resultado', () => {
    const a = run(Array.from({ length: 7_000 }, () => 1));
    const b = run([700, 1300, 5000]);
    const c = run([7000]);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(a.hp).toBe(10 + 35);
    expect(a.mana).toBe(30);
  });
  it('heroAt não altera o estado original', () => {
    const h = newHero(1, 0);
    h.hp = 10;
    const copy = heroAt(h, 2000, 1);
    expect(copy.hp).toBe(20);
    expect(h.hp).toBe(10);
    expect(h.clock).toBe(0);
  });
  it('skipIdle e tick() não mexem na regeneração (cálculo preguiçoso)', () => {
    const w = World.create(1);
    w.state.hero.hp = 50;
    const before = JSON.stringify(w.state.hero);
    w.skipIdle(100);
    for (let i = 0; i < 50; i++) w.tick();
    expect(JSON.stringify(w.state.hero)).toBe(before);
    expect(w.health()).toBe(50 + Math.floor((5 * 150) / 1000));
  });
  it('createWorldState inclui o aventureiro', () => {
    expect(createWorldState(3).hero).toEqual({
      hp: 100,
      mana: 30,
      hpAcc: 0,
      manaAcc: 0,
      clock: 0,
      downUntil: 0,
    });
  });
});
