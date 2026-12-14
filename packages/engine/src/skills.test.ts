import { describe, expect, it } from 'vitest';
import { World, createWorldState } from './world';
import { trainingDef } from './world';

const TECHS = [
  'attack',
  'collect',
  'while',
  'enemy_sense',
  'if',
  'resource_sense',
  'vitals',
  'mana_sense',
  'stat_sense',
  'training_field',
  'rest',
  'enemy_analysis',
  'skill_basics',
  'skill_magic',
  'skill_support',
  'effect_sense',
  'skeleton',
  'crystal',
  'energy',
];
function mk(kind: 'Slime' | 'Skeleton' | 'CrystalElemental' | 'EnergyElemental' = 'Skeleton', level = 5) {
  const st = createWorldState(3);
  st.techs = [...TECHS];
  st.level = level;
  st.introDone = true;
  const w = new World(st);
  w.enterTraining(kind);
  w.heal(1000);
  w.restoreMana(1000);
  return w;
}
const run = (w: World, n: number) => {
  for (let i = 0; i < n; i++) w.tick();
};

describe('habilidades', () => {
  it('conhecimento, mana insuficiente e cooldown bloqueiam sem gastar nada', () => {
    const w = mk();
    w.state.techs = w.state.techs.filter((t) => t !== 'skill_magic');
    expect(w.castBlock('fire_burst')).toBe('locked');
    w.state.hero.mana = 3;
    w.state.hero.manaAcc = 0;
    expect(w.cast('power_strike')).toMatchObject({ ok: false });
    expect(w.state.hero.mana).toBe(3);
    w.restoreMana(100);
    expect([w.castBlock('power_strike'), w.state.training.active, w.state.training.present]).toEqual([
      null,
      true,
      true,
    ]);
    expect(w.cast('power_strike').ok).toBe(true);
    expect(w.cooldownLeft('power_strike')).toBe(150);
    const mana = w.mana();
    expect(w.cast('power_strike').ok).toBe(false);
    expect(w.mana()).toBe(mana);
    run(w, 150);
    expect(w.cooldownLeft('power_strike')).toBe(0);
  });
  it('dano elemental respeita a resistência (Energia resiste a raio, é frágil ao gelo)', () => {
    const a = mk('EnergyElemental', 1);
    const b = mk('EnergyElemental', 1);
    a.cast('shock');
    b.cast('frost_strike');
    const hp = trainingDef('EnergyElemental')!.hp;
    const shock = hp - a.state.training.enemyHp;
    const ice = hp - b.state.training.enemyHp;
    expect(ice).toBeGreaterThan(shock);
  });
  it('habilidade de dano exige inimigo; cura não passa do máximo e falha com vida cheia', () => {
    const w = mk();
    w.leaveTraining();
    expect(w.castBlock('power_strike')).toBe('no_enemy');
    expect(w.castBlock('heal')).toBe('full');
    w.state.hero.hp = 10;
    w.state.hero.hpAcc = 0;
    expect(w.cast('heal').ok).toBe(true);
    expect(w.health()).toBe(40);
  });
});

describe('efeitos', () => {
  it('guarda reduz o dano; barreira absorve e some ao esgotar', () => {
    const base = mk('Skeleton', 1);
    const g = mk('Skeleton', 1);
    g.cast('guard');
    const d0 = base.damageHero(30, 'physical', 'Skeleton');
    const d1 = g.damageHero(30, 'physical', 'Skeleton');
    expect(d1).toBeLessThan(d0);
    const b = mk('Skeleton', 1);
    b.cast('arcane_barrier');
    expect(b.damageHero(20, 'physical', 'Skeleton')).toBe(0);
    expect(b.effect('barrier')!.power).toBeGreaterThan(0);
    b.damageHero(200, 'physical', 'Skeleton');
    expect(b.effect('barrier')).toBeUndefined();
  });
  it('fúria soma ataque e expira; reaplicar renova sem acumular', () => {
    const w = mk('Slime', 1);
    const atk = w.stat('attack');
    w.cast('fury');
    expect(w.stat('attack')).toBe(atk + 8);
    run(w, 100);
    w.state.skills.cd.fury = 0;
    w.cast('fury');
    expect(w.state.skills.fx.filter((e) => e.id === 'fury').length).toBe(1);
    expect(w.stat('attack')).toBe(atk + 8);
    run(w, 301);
    expect(w.stat('attack')).toBe(atk);
    expect(w.state.skills.fx.length).toBe(0);
  });
  it('queimadura causa dano periódico; lentidão espaça ataques; vulnerabilidade aumenta dano', () => {
    const w = mk('Skeleton', 5);
    w.cast('fire_burst');
    const hp0 = w.state.training.enemyHp;
    run(w, 60);
    expect(w.state.training.enemyHp).toBeLessThan(hp0);
    expect(w.effectLeft('burning')).toBeGreaterThan(0);
    const s = mk('Skeleton', 5);
    s.cast('frost_strike');
    const before = s.state.training.nextAttack;
    expect(s.effect('slow')).toBeTruthy();
    run(s, before - s.state.tick + 1);
    expect(s.state.training.nextAttack - s.state.tick).toBeGreaterThan(trainingDef('Skeleton')!.interval - 5);
  });
  it('derrota apaga os efeitos mas as recargas continuam', () => {
    const w = mk('Slime', 1);
    w.cast('guard');
    w.damageHero(9999, 'physical', 'Slime');
    expect(w.state.skills.fx.length).toBe(0);
    expect(w.cooldownLeft('guard')).toBeGreaterThan(0);
    expect(w.cast('heal')).toMatchObject({ ok: false });
  });
  it('efeitos do inimigo somem quando ele morre', () => {
    const w = mk('Slime', 10);
    w.state.training.enemyHp = 1;
    w.cast('fire_burst');
    expect(w.state.training.present).toBe(false);
    expect(w.effect('burning')).toBeUndefined();
  });
});

describe('equivalência temporal', () => {
  it('tick a tick = skipIdle, com queimadura, regeneração e ataques do inimigo', () => {
    const mkw = () => {
      const w = mk('Skeleton', 8);
      w.cast('fire_burst');
      w.applyEffect('regen', 1);
      w.state.hero.hp = 30;
      w.state.hero.hpAcc = 0;
      return w;
    };
    const a = mkw();
    const b = mkw();
    run(a, 600);
    let left = 600;
    while (left > 0) {
      const n = b.skipIdle(left);
      if (n > 0) left -= n;
      else {
        b.tick();
        left--;
      }
    }
    expect(JSON.stringify(b.state)).toBe(JSON.stringify(a.state));
  });
});

describe('objetivos de combate', () => {
  it('Corte Arcano deixa vulnerável por 200 ticks', () => {
    const a = mk('Skeleton', 10);
    a.cast('arcane_slash');
    expect(a.effectLeft('vulnerable')).toBe(200);
  });
  it('golpe final no ponto fraco conta; objetivo marca objDirty', () => {
    const w = mk('EnergyElemental', 10);
    w.state.training.enemyHp = 1;
    w.objDirty = false;
    w.cast('frost_strike');
    expect(w.stats.weaknessKills).toBe(1);
    expect(w.objDirty).toBe(true);
    expect(w.stats.casts.frost_strike).toBe(1);
  });
});
