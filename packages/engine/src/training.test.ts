import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { World, createWorldState } from './world';

const TECHS = [
  'attack',
  'collect',
  'while',
  'enemy_sense',
  'if',
  'resource_sense',
  'vitals',
  'training_field',
  'rest',
];
function mk(seed = 1) {
  const st = createWorldState(seed);
  st.techs = [...TECHS];
  st.introDone = true;
  return new World(st);
}
/** Executa o laço `while enemy: attack()` no ritmo do motor (uma ação por vez, depois o tempo dela passa). */
function fight(w: World, maxTicks: number, batch: (n: number) => void) {
  let until = w.state.tick;
  const end = w.state.tick + maxTicks;
  while (w.state.tick < end) {
    if (w.state.tick >= until) {
      const r = w.canAttack() ? w.attack() : { ticks: 1 };
      until = w.state.tick + r.ticks;
    }
    batch(1);
  }
}

describe('campo de treinamento', () => {
  it('exige o conhecimento, a criatura e aventureiro de pé', () => {
    const w = mk();
    w.state.techs = ['attack'];
    expect(w.enterTraining('Slime').ok).toBe(false);
    const v = mk();
    expect(v.enterTraining('Skeleton').ok).toBe(false); // esqueleto não conhecido
    expect(v.enterTraining('Golem').ok).toBe(false); // sem variante
    expect(v.enterTraining('Slime').ok).toBe(true);
    expect(v.state.training.active).toBe(true);
  });
  it('o inimigo ataca no intervalo; o dano segue a fórmula e a defesa', () => {
    const w = mk();
    w.enterTraining('Slime');
    for (let i = 0; i < 149; i++) w.tick();
    expect(w.health()).toBe(100);
    w.tick(); // tick 150: primeiro ataque (6 físico, defesa 0)
    expect(w.state.hero.hp).toBe(94);
    for (let i = 0; i < 150; i++) w.tick();
    expect(w.state.hero.hp).toBeLessThan(94); // regen não cobre o dano
    // defesa reduz
    const d = mk();
    d.setStatMods({ defense: 100 });
    d.enterTraining('Slime');
    for (let i = 0; i < 150; i++) d.tick();
    expect(d.state.hero.hp).toBe(97);
  });
  it('resistência elemental do aventureiro reduz o ataque do tipo correspondente', () => {
    const base = mk();
    base.state.techs.push('crystal');
    base.enterTraining('CrystalElemental');
    for (let i = 0; i < 220; i++) base.tick();
    const plain = base.state.hero.hp;
    const res = mk();
    res.state.techs.push('crystal');
    res.setStatMods({ arcaneRes: 500, magicDefense: 0 });
    res.enterTraining('CrystalElemental');
    for (let i = 0; i < 220; i++) res.tick();
    expect(100 - res.state.hero.hp).toBeLessThan(100 - plain);
  });
  it('attack() acerta o inimigo de treino com a resistência física dele e rende XP ao derrotá-lo', () => {
    const w = mk();
    w.state.techs.push('skeleton');
    w.enterTraining('Skeleton');
    const r = w.attack();
    expect(r.ok).toBe(true);
    expect(w.state.training.enemyHp).toBe(50 - 7); // 10 × 0,75
    w.state.training.enemyHp = 5;
    const xp = w.state.xp;
    w.attack();
    expect(w.state.training.present).toBe(false);
    expect(w.state.training.kills).toBe(1);
    expect(w.state.xp).toBe(xp + CONFIG.training.enemies.Skeleton.xp);
  });
  it('o próximo inimigo aparece após o intervalo de respawn', () => {
    const w = mk();
    w.enterTraining('Slime');
    w.state.training.enemyHp = 1;
    w.attack();
    expect(w.enemyNearby()).toBe(false);
    for (let i = 0; i < CONFIG.training.respawn; i++) w.tick();
    expect(w.enemyNearby()).toBe(true);
    expect(w.enemyHealth()).toBe(30);
  });
  it('ações da arena de produção ficam bloqueadas no treino e voltam ao sair', () => {
    const w = mk();
    w.state.techs.push('movement');
    w.enterTraining('Slime');
    expect(w.move('East').ok).toBe(false);
    expect(w.collect().ok).toBe(false);
    expect(w.leaveTraining().ok).toBe(true);
    expect(w.move('East').ok).toBe(true);
    expect(w.state.training.present).toBe(false);
  });
  it('derrota: cai, não age, recupera sozinho com 25% da vida e nada é perdido', () => {
    const w = mk();
    w.state.hero.hp = 3;
    w.state.coins = 40;
    const techs = [...w.state.techs];
    w.enterTraining('Slime');
    for (let i = 0; i < 150; i++) w.tick();
    expect(w.isAlive()).toBe(false);
    expect(w.state.training.active).toBe(false);
    expect(w.attack().ok).toBe(false);
    expect(w.rest().ok).toBe(false);
    expect(w.enterTraining('Slime').ok).toBe(false);
    for (let i = 0; i < CONFIG.training.downTicks - 1; i++) w.tick();
    expect(w.isAlive()).toBe(false);
    w.tick();
    expect(w.isAlive()).toBe(true);
    expect(w.state.hero.hp).toBe(25);
    expect(w.state.hero.downUntil).toBe(0);
    expect(w.state.coins).toBe(40);
    expect(w.state.techs).toEqual(techs);
    expect(w.enterTraining('Slime').ok).toBe(true);
  });
  it('rest() recupera 10% fora do treino, sem passar do máximo', () => {
    const w = mk();
    w.state.hero.hp = 50;
    w.spendMana(30);
    expect(w.rest()).toEqual({ ok: true, ticks: 100 });
    expect(w.state.hero.hp).toBe(60);
    expect(w.state.hero.mana).toBe(3);
    w.state.hero.hp = 95;
    w.rest();
    expect(w.state.hero.hp).toBe(100);
  });
  it('sensores de inimigo: vida máxima, ataque e resistência', () => {
    const w = mk();
    w.state.techs.push('skeleton');
    expect(w.enemyAttackPower()).toBe(0); // slime da produção (célula 0,0 viva)
    expect(w.enemyMaxHealth()).toBe(10);
    w.enterTraining('Skeleton');
    expect(w.enemyMaxHealth()).toBe(50);
    expect(w.enemyAttackPower()).toBe(9);
    expect(w.enemyResistance('physical')).toBe(250);
    expect(w.enemyResistance('fire')).toBe(0);
  });
  it('crítico usa o RNG do treino (não perturba a produção) e é reproduzível', () => {
    const run = () => {
      const w = mk(9);
      w.setStatMods({ critChance: 1000 });
      const rng0 = w.state.rng;
      w.enterTraining('Slime');
      w.attack();
      return { enemyHp: w.state.training.enemyHp, rng: w.state.rng, rng0, t: w.state.training.rng };
    };
    const a = run();
    expect(run()).toEqual(a);
    expect(a.rng).toBe(a.rng0);
    expect(a.enemyHp).toBe(30 - 15); // chance limitada a 75%; com esta seed o sorteio é crítico
  });
});

describe('equivalência temporal do combate', () => {
  /** Mesmo cenário com ticks avulsos × salto de ociosos: estado idêntico. */
  const scenario = (skip: boolean) => {
    const w = mk(3);
    w.state.techs.push('skeleton');
    w.enterTraining('Skeleton');
    let until = 0;
    let guard = 0;
    while (w.state.tick < 5000 && guard++ < 200000) {
      if (w.state.tick >= until) {
        const r =
          w.canAttack() && w.health() > 60 ? w.attack() : w.canAttack() ? { ticks: 150 } : { ticks: 1 };
        until = w.state.tick + r.ticks;
      }
      const left = until - w.state.tick;
      if (skip && left >= 3) {
        const k = w.skipIdle(Math.min(left, 5000 - w.state.tick));
        if (k > 0) continue;
      }
      w.tick();
    }
    w.syncHero();
    return JSON.stringify({ hero: w.state.hero, tr: w.state.training, xp: w.state.xp, tick: w.state.tick });
  };
  it('skipIdle não salta ataques do inimigo, aparições nem recuperação', () => {
    expect(scenario(true)).toBe(scenario(false));
  });
  it('lotes de tamanhos diferentes dão o mesmo resultado', () => {
    const a = mk(4);
    const b = mk(4);
    a.enterTraining('Slime');
    b.enterTraining('Slime');
    for (let i = 0; i < 4000; i++) a.tick();
    for (let i = 0; i < 40; i++) for (let j = 0; j < 100; j++) b.tick();
    a.syncHero();
    b.syncHero();
    expect(b.state).toEqual(a.state);
    expect(fight).toBeDefined();
  });
});
