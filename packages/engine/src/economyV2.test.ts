import { describe, expect, it } from 'vitest';
import {
  CONFIG,
  ECONOMY_VERSION,
  TECHS,
  World,
  blockReason,
  campaignRequirements,
  createWorldState,
  monsterDef,
  techById,
  techCost,
} from './index';

describe('Economia v2 (rebalanceamento rígido estilo TFWR)', () => {
  it('novas campanhas usam v2 (ECONOMY_VERSION = 2); saves antigos sem economyVersion preservam v1', () => {
    const v2 = createWorldState(7, ECONOMY_VERSION);
    expect(v2.economyVersion).toBe(2);
    expect(ECONOMY_VERSION).toBe(2);

    const legacy = createWorldState(7, 1);
    delete legacy.economyVersion;
    const w = new World(legacy);
    expect(w.xpToNext(5)).toBe(CONFIG.xpToNext(5));
    expect(techCost(techById('arena4')!, legacy.economyVersion ?? 1).bones).toBeUndefined();
  });

  it('slime para de dar moedas fora da origem e após desbloquear Esqueleto', () => {
    const s = createWorldState(7, 2);
    s.techs = ['attack', 'collect', 'movement', 'arena2'];
    const w = new World(s);
    w.expand(2);

    // intro na origem paga 1 moeda
    w.attack();
    expect(w.state.coins).toBe(1);

    // célula (1,0) paga 0 moedas e 2 gelatinas
    w.move('East');
    w.attack();
    expect(w.state.cells[1]!.loot.coins).toBe(0);
    expect(w.state.cells[1]!.loot.jelly).toBe(2);

    // após desbloquear skeleton, até a origem paga 0 moedas
    w.state.techs.push('skeleton');
    w.move('West');
    for (let i = 0; i < 100; i++) w.tick();
    w.attack();
    expect(w.state.cells[0]!.loot.coins).toBe(0);
    expect(w.state.cells[0]!.loot.jelly).toBe(1);
  });

  it('arena de produção trava XP no nível 5, mas combate de treino continua evoluindo na curva quadrática', () => {
    const s = createWorldState(7, 2);
    s.level = 5;
    s.xp = 0;
    const w = new World(s);
    w.attack(); // mata slime de introdução
    expect(w.state.level).toBe(5);
    expect(w.state.xp).toBe(0);

    // combate real (gainXp direto) continua subindo com curva v2
    const need5 = CONFIG.v2.xpToNext(5);
    expect(need5).toBeGreaterThan(CONFIG.xpToNext(5));
    w.gainXp(need5);
    expect(w.state.level).toBe(6);
  });

  it('esqueletos adjacentes desaceleram materialização (2^n) e skipIdle bate com tick()', () => {
    const setup = () => {
      const s = createWorldState(11, 2);
      s.techs = ['attack', 'collect', 'movement', 'arena2', 'tile_clear', 'summon_basic', 'skeleton'];
      s.jelly = 100;
      const w = new World(s);
      w.expand(2);
      w.clearTile();
      w.summon('Skeleton');
      w.move('East');
      w.clearTile();
      w.summon('Skeleton'); // adjacente ao (0,0)!
      return w;
    };

    const tickByTick = setup();
    const skipped = setup();

    // 1 vizinho -> metade da velocidade (500/tick) -> 220 ticks vira 440 ticks
    for (let i = 0; i < 440; i++) tickByTick.tick();
    let rem = 440;
    while (rem > 0) {
      const k = skipped.skipIdle(rem);
      if (k > 0) {
        rem -= k;
      } else {
        skipped.tick();
        rem--;
      }
    }

    expect(tickByTick.state.cells[0]!.mon?.state).toBe('READY');
    expect(skipped.state.cells[0]!.mon?.state).toBe('READY');
    expect(tickByTick.state.cells[1]!.mon?.state).toBe('READY');
    expect(skipped.state.cells[1]!.mon?.state).toBe('READY');
    expect(tickByTick.stats.skeletonAdjSlow).toBeGreaterThan(0);
    expect(skipped.stats.skeletonAdjSlow).toBe(tickByTick.stats.skeletonAdjSlow);
  });

  it('cristal sem água sagrada materializa 2x mais devagar e círculo desgasta após 3 abates', () => {
    const s = createWorldState(13, 2);
    s.techs = ['attack', 'collect', 'tile_clear', 'summon_basic', 'circle', 'crystal'];
    s.jelly = 100;
    s.bones = 100;
    const w = new World(s);
    w.clearTile();
    w.prepareCircle();
    w.summon('CrystalElemental');

    // 450 ticks base / metade da taxa (500) = 900 ticks sem água
    for (let i = 0; i < 450; i++) w.tick();
    expect(w.state.cells[0]!.mon?.state).toBe('MATERIALIZING');
    expect(w.stats.crystalUnblessedSlow).toBe(450);

    for (let i = 0; i < 450; i++) w.tick();
    expect(w.state.cells[0]!.mon?.state).toBe('READY');

    // derrota 3 cristais no mesmo círculo -> degrada para stone
    for (let round = 0; round < 3; round++) {
      if (round > 0) {
        w.summon('CrystalElemental');
        for (let i = 0; i < 900; i++) w.tick();
      }
      while (w.state.cells[0]!.mon?.state === 'READY') w.attack();
      w.collect();
    }
    expect(w.state.cells[0]!.surface).toBe('stone');
    expect(w.stats.circleDegraded).toBe(1);
  });

  it('custos de arena4/5/8 exigem materiais das criaturas e telemetria registra ticks', () => {
    const c4 = techCost(techById('arena4')!, 2);
    const c5 = techCost(techById('arena5')!, 2);
    const c8 = techCost(techById('arena8')!, 2);
    expect(c4.bones).toBeGreaterThanOrEqual(30);
    expect(c5.crystals).toBeGreaterThanOrEqual(40);
    expect(c8.cores).toBeGreaterThanOrEqual(60);

    const w = new World(createWorldState(7, 2));
    w.attack(); // hit slime
    w.attack(); // miss (slime dead)
    expect(w.stats.ticksAttack).toBeGreaterThan(0);
    expect(w.stats.ticksMiss).toBe(CONFIG.v2.attackMiss);
  });

  it('portões de maestria bloqueiam o próximo tier até o jogador provar uso real das mecânicas', () => {
    const s = createWorldState(7, 2);
    s.coins = 50_000;
    s.jelly = 5000;
    s.bones = 5000;
    s.crystals = 5000;
    s.cores = 5000;
    s.techs = ['attack', 'collect', 'while', 'if', 'tile_clear', 'summon_basic', 'skeleton', 'circle'];
    const w = new World(s);

    // crystal exige 4 Esqueletos isolados (padrão xadrez)
    expect(w.buyBlock('crystal')).toBe('mastery');
    expect(
      blockReason(s.techs, s.level, s.coins, s.jelly, 'crystal', { bones: s.bones }, 2, s.mastery),
    ).toContain('Maestria pendente');

    w.noteMastery('isolatedSkeletons', 4, 'max');
    expect(w.buyBlock('crystal')).toBeNull();
    expect(w.buy('crystal').ok).toBe(true);
  });

  it('anti-força-bruta: Golem isolado dá 0 núcleos, Runa fora de ordem dá 0 runas, Energia errada drena e água saturada desperdiça', () => {
    const s = createWorldState(7, 2);
    s.techs = [
      'attack',
      'collect',
      'movement',
      'tile_clear',
      'summon_basic',
      'circle',
      'golem',
      'rune',
      'energy',
      'holy_spring',
      'holy_apply',
    ];
    s.jelly = 500;
    s.bones = 500;
    s.crystals = 500;
    s.cores = 500;
    s.water = 10;
    s.energy = 50;
    const w = new World(s);
    w.expand(2);

    // Água Sagrada em célula saturada (>= 800) desperdiça 1 água
    w.state.cells[0]!.bless = 850;
    const waterBefore = w.state.water;
    expect(w.useHolyWater().ok).toBe(false);
    expect(w.state.water).toBe(waterBefore - 1);
    expect(w.stats.waterWasted).toBe(1);

    // Golem isolado (não fundido) rende 0 núcleos
    w.clearTile();
    w.prepareCircle();
    w.summon('Golem');
    w.state.cells[0]!.mon!.state = 'READY';
    w.state.cells[0]!.mon!.hp = 1;
    w.attack();
    expect(w.state.cells[0]!.loot.cores).toBe(0);
    w.collect();

    // Guardião Rúnico fora de ordem rende 0 runas
    w.summon('RuneGuardian');
    w.state.cells[0]!.mon!.state = 'READY';
    w.state.cells[0]!.mon!.hp = 1;
    w.attack();
    expect(w.state.cells[0]!.loot.runes).toBe(0);
    w.collect();

    // Elemental de Energia fora da ordem máxima rende 0 e drena energia acumulada
    w.summon('EnergyElemental');
    w.state.cells[0]!.mon!.state = 'READY';
    w.state.cells[0]!.mon!.power = 7;
    w.state.cells[0]!.mon!.hp = 1;
    w.move('East');
    w.clearTile();
    w.prepareCircle();
    w.summon('EnergyElemental');
    w.state.cells[1]!.mon!.state = 'READY';
    w.state.cells[1]!.mon!.power = 15; // maior está em (1,0), mas atacamos o menor em (0,0)
    w.move('West');
    const energyBefore = w.state.energy;
    w.attack();
    expect(w.state.cells[0]!.loot.energy).toBe(0);
    expect(w.state.energy).toBe(energyBefore - 7);
  });

  it('Escudo Adaptativo de chefes reduz 90% do dano após 3 attack() seguidos e vazão entra nos requisitos do Portal v2', () => {
    const s = createWorldState(7, 2);
    s.level = 15;
    s.techs = TECHS.map((t) => t.id);
    const w = new World(s);
    expect(campaignRequirements(w.state).some((r) => r.id === 'throughput')).toBe(true);
    expect(campaignRequirements(createWorldState(7, 1)).some((r) => r.id === 'throughput')).toBe(false);

    expect(w.encSys.enter('slime_king').ok).toBe(true);
    const enc = w.state.enc!;
    const boss = enc.foes.find((f) => monsterDef(f.type)?.boss)!;
    expect(boss).toBeDefined();
    // posiciona adjacente ao chefe
    enc.hx = boss.x - 1;
    enc.hy = boss.y;

    const hp0 = boss.hp;
    w.attack(boss.id);
    const dmg1 = hp0 - boss.hp;
    w.attack(boss.id);
    w.attack(boss.id);
    // 4º attack() consecutivo sem skill/movimento ativa Escudo Adaptativo (90% redução)
    const hp3 = boss.hp;
    w.attack(boss.id);
    const dmg4 = hp3 - boss.hp;
    expect(dmg1).toBeGreaterThan(5);
    expect(dmg4).toBeLessThanOrEqual(Math.max(1, Math.ceil(dmg1 * 0.2)));
  });
});
