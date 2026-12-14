import { describe, expect, it } from 'vitest';
import { API } from './api';
import { CONFIG } from './config';
import { OBJECTIVES, emptyStats } from './objectives';
import {
  ALL_FUNCTIONS,
  CATEGORIES,
  CONSTANTS,
  TECHS,
  arenaSize,
  blockReason,
  techStatus,
  unlockedFunctions,
  unlockedSyntax,
} from './tech';
import { World } from './world';

const types = (w: World) => w.drainEvents().map((e) => e.type);
const give = (w: World, techs: string[]) => {
  w.state.techs = [...new Set([...w.state.techs, ...techs])];
};
const wait = (w: World, n: number) => {
  for (let i = 0; i < n; i++) w.tick();
};

describe('combate (célula 1×1)', () => {
  it('ataque válido causa dano e derrota o slime', () => {
    const w = World.create(1);
    expect(w.attack()).toEqual({ ok: true, ticks: CONFIG.costs.attack });
    expect(w.cell.alive).toBe(false);
    expect(types(w)).toContain('ENEMY_DEFEATED');
  });
  it('ataque no vazio custa attackMiss e não rende nada', () => {
    const w = World.create(1);
    w.attack();
    const xp = w.state.xp;
    const r = w.attack();
    expect(r).toEqual({ ok: false, ticks: CONFIG.costs.attackMiss });
    expect(w.state.xp).toBe(xp);
  });
  it('1º respawn é curto (introdução); depois o da origem é menor que um ciclo de attack+collect', () => {
    const w = World.create(1);
    w.attack();
    wait(w, CONFIG.slime.introRespawn - 1);
    expect(w.cell.alive).toBe(false);
    w.tick();
    expect(w.cell.alive).toBe(true);
    expect(w.cell.hp).toBe(CONFIG.slime.hp);
    w.attack();
    wait(w, CONFIG.slime.originRespawn);
    expect(w.cell.alive).toBe(true);
    expect(CONFIG.slime.originRespawn).toBeLessThan(CONFIG.costs.attack);
  });
});

describe('recompensas', () => {
  it('primeira derrota paga 1 moeda direto; seguintes ficam no chão da célula', () => {
    const w = World.create(1);
    w.attack();
    expect(w.state.coins).toBe(1);
    expect(w.cell.loot).toMatchObject({ coins: 0, jelly: 0 });
    wait(w, CONFIG.slime.introRespawn);
    w.attack();
    expect(w.state.coins).toBe(1);
    expect(w.cell.loot).toMatchObject({ coins: 1, jelly: 1 });
  });
  it('coleta sem desbloqueio não faz nada; coleta não duplica', () => {
    const w = World.create(1);
    w.attack();
    wait(w, CONFIG.slime.introRespawn);
    w.attack();
    expect(w.collect().ok).toBe(false);
    expect(w.cell.loot.coins).toBe(1);
    expect(w.buy('collect').ok).toBe(true);
    expect(w.collect()).toEqual({ ok: true, ticks: CONFIG.costs.collect });
    expect([w.state.coins, w.state.jelly]).toEqual([1, 1]);
    expect(w.collect().ok).toBe(false);
    expect([w.state.coins, w.state.jelly]).toEqual([1, 1]);
  });
  it('xp e nível', () => {
    const w = World.create(1);
    w.attack();
    for (let i = 0; i < 2; i++) {
      wait(w, CONFIG.slime.originRespawn);
      w.attack();
    }
    expect(w.state.level).toBe(2);
    expect(w.state.xp).toBe(2);
    expect(types(w)).toContain('LEVEL_UP');
  });
});

describe('grade, movimento e sensores', () => {
  const arena = (n: number) => {
    const w = World.create(5);
    give(w, ['collect', 'while', 'movement', 'enemy_sense']);
    w.expand(n);
    return w;
  };
  it('move exige a tecnologia; custo 20; East = +x, North = +y', () => {
    const w = World.create(1);
    expect(w.move('East')).toEqual({ ok: false, ticks: CONFIG.costs.invalid });
    const a = arena(2);
    expect(a.move('East')).toEqual({ ok: true, ticks: CONFIG.costs.move });
    expect([a.state.x, a.state.y]).toEqual([1, 0]);
    a.move('North');
    expect([a.state.x, a.state.y]).toEqual([1, 1]);
  });
  it('bordas circulares nos dois eixos e em 1×1', () => {
    const a = arena(2);
    a.move('West');
    expect(a.state.x).toBe(1);
    a.move('South');
    expect(a.state.y).toBe(1);
    const b = World.create(1);
    give(b, ['movement']);
    b.move('East');
    expect([b.state.x, b.state.y]).toEqual([0, 0]);
    expect(b.canMove('East')).toBe(false);
    expect(arena(2).canMove('East')).toBe(true);
  });
  it('cada célula tem slime, respawn e loot próprios; ataque/coleta agem na célula atual', () => {
    const a = arena(2);
    a.attack();
    a.move('East');
    expect(a.enemyNearby()).toBe(true);
    a.attack();
    a.move('West');
    expect(a.canCollect()).toBe(false); // origem: a 1ª derrota pagou direto
    expect(a.collect().ok).toBe(false);
    expect(a.state.coins).toBe(1);
    expect(a.cellAt(1, 0)!.loot.coins).toBe(3);
    a.move('East');
    a.collect();
    expect(a.state.coins).toBe(4);
    expect(a.cellAt(1, 0)!.alive).toBe(false);
    expect(a.cellAt(0, 1)!.alive).toBe(true);
  });
  it('respawn de células não-origem fica entre 100 e 499 ticks e é determinístico', () => {
    const run = () => {
      const a = arena(2);
      a.move('East');
      a.attack();
      return a.cellAt(1, 0)!.respawnAt - a.state.tick;
    };
    const d = run();
    expect(d).toBeGreaterThanOrEqual(CONFIG.slime.otherRespawnMin);
    expect(d).toBeLessThan(CONFIG.slime.otherRespawnMin + CONFIG.slime.otherRespawnSpread);
    expect(run()).toBe(d);
  });
  it('sensores respondem sem alterar o estado', () => {
    const a = arena(2);
    const before = JSON.stringify(a.state);
    expect([a.enemyNearby(), a.enemyType(), a.enemyHealth(), a.canAttack(), a.canCollect()]).toEqual([
      true,
      'Slime',
      10,
      true,
      false,
    ]);
    expect(JSON.stringify(a.state)).toBe(before);
    a.attack();
    expect([a.enemyNearby(), a.enemyType(), a.enemyHealth(), a.canAttack()]).toEqual([
      false,
      null,
      null,
      false,
    ]);
  });
  it('expansão preserva posição, recursos, techs e células; sem duplicar recompensa; determinística', () => {
    const w = World.create(3);
    give(w, ['collect', 'movement']);
    w.attack();
    wait(w, 30);
    w.attack();
    const snap = { coins: w.state.coins, techs: [...w.state.techs], c0: JSON.stringify(w.state.cells[0]) };
    w.drainEvents();
    w.expand(3);
    expect([w.state.w, w.state.h, w.state.cells.length]).toEqual([3, 3, 9]);
    expect(w.state.coins).toBe(snap.coins);
    expect(w.state.techs).toEqual(snap.techs);
    expect(JSON.stringify(w.state.cells[0])).toBe(snap.c0);
    expect(w.state.cells[0]!.loot.coins).toBe(1);
    expect(types(w)).toEqual(['ARENA_EXPANDED']);
    const w2 = World.create(3);
    give(w2, ['collect', 'movement']);
    w2.attack();
    wait(w2, 30);
    w2.attack();
    w2.expand(3);
    expect(JSON.stringify(w2.state)).toBe(JSON.stringify(w.state));
    w.expand(3);
    expect(w.state.cells.length).toBe(9);
  });
});

describe('progressão', () => {
  it('compra válida desconta custo e libera funções/sintaxe', () => {
    const w = World.create(1);
    expect(unlockedFunctions(w.state.techs)).toEqual(['attack']);
    w.attack();
    expect(w.buy('collect')).toEqual({ ok: true });
    expect(w.state.coins).toBe(0);
    w.state.coins = 5;
    w.buy('while');
    expect(unlockedSyntax(w.state.techs)).toEqual(['while']);
  });
  it('recusa: sem moedas, sem dependência, repetida, desconhecida, nível, gelatina', () => {
    const w = World.create(1);
    expect(w.buy('collect')).toEqual({ ok: false, reason: 'poor' });
    w.state.coins = 9999;
    expect(w.buy('while')).toEqual({ ok: false, reason: 'locked' });
    expect(w.buy('attack')).toEqual({ ok: false, reason: 'owned' });
    expect(w.buy('xyz')).toEqual({ ok: false, reason: 'unknown' });
    give(w, ['collect', 'while', 'movement', 'arena2', 'arena3']);
    expect(w.buy('arena4')).toEqual({ ok: false, reason: 'level' });
    w.state.level = 3;
    expect(w.buy('arena4')).toEqual({ ok: false, reason: 'jelly' });
    expect(w.state.coins).toBe(9999);
    expect(blockReason(w.state.techs, 3, 9999, 0, 'arena4')).toContain('gelatina');
    expect(techStatus(w.state.techs, 'arena4')).toBe('available');
  });
  it('comprar tecnologia de arena expande a arena', () => {
    const w = World.create(1);
    give(w, ['collect', 'while', 'movement']);
    w.state.coins = 100;
    w.state.jelly = 10;
    expect(w.buy('arena2')).toEqual({ ok: true });
    expect([w.state.w, w.state.cells.length, w.state.jelly]).toEqual([2, 4, 5]);
  });
  it('melhorias de reflexo reduzem o custo das ações', () => {
    const w = World.create(1);
    give(w, ['swift1']);
    expect(w.attack().ticks).toBe(80);
    give(w, ['swift2']);
    expect(w.scale(CONFIG.costs.move)).toBe(12);
  });
});

describe('validação da árvore tecnológica', () => {
  const ids = TECHS.map((t) => t.id);
  it('ids únicos, dependências existentes, custos não negativos', () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TECHS) {
      expect(t.cost.coins, t.id).toBeGreaterThanOrEqual(0);
      expect(t.cost.jelly ?? 0, t.id).toBeGreaterThanOrEqual(0);
      for (const r of t.requires) expect(ids, `${t.id} -> ${r}`).toContain(r);
      expect(t.requires, t.id).not.toContain(t.id);
    }
  });
  it('sem ciclos e todas alcançáveis a partir da raiz', () => {
    const owned = new Set<string>();
    let progress = true;
    while (progress) {
      progress = false;
      for (const t of TECHS)
        if (!owned.has(t.id) && t.requires.every((r) => owned.has(r))) {
          owned.add(t.id);
          progress = true;
        }
    }
    expect([...owned].length).toBe(TECHS.length);
  });
  it('toda função/constante desbloqueada tem documentação; toda doc é desbloqueável', () => {
    const documented = new Set(API.map((a) => a.name));
    for (const f of ALL_FUNCTIONS) expect(documented, f).toContain(f);
    for (const a of API) expect([...ALL_FUNCTIONS, ...CONSTANTS], a.name).toContain(a.name);
    for (const a of API) {
      expect(a.summary.length, a.name).toBeGreaterThan(5);
      expect(a.example.length, a.name).toBeGreaterThan(0);
    }
  });
  it('toda tecnologia tem uma faixa na árvore', () => {
    const lanes = new Set(CATEGORIES.map((category) => category.id));
    for (const tech of TECHS) expect(lanes.has(tech.category), tech.name).toBe(true);
  });
  it('custos de moedas seguem a tabela do projeto', () => {
    const cost = Object.fromEntries(TECHS.map((t) => [t.id, t.cost.coins]));
    expect(cost).toMatchObject({
      attack: 0,
      collect: 1,
      while: 5,
      enemy_sense: 8,
      if: 12,
      movement: 15,
      else_elif: 20,
      arena2: 25,
      variables: 30,
      compare: 35,
      for_range: 45,
      math: 50,
      pos_sense: 60,
      arena3: 75,
      bool_ops: 85,
      flow: 100,
      functions: 120,
      params: 150,
      returns: 180,
      arena4: 200,
      lists: 220,
      tuples: 250,
      dicts: 300,
      sets: 350,
      arena5: 400,
      arena8: 800,
    });
  });
  it('tamanhos de arena: 1,2,3,4,5,8', () => {
    expect(TECHS.filter((t) => t.arena).map((t) => t.arena)).toEqual([2, 3, 4, 5, 8]);
    expect(arenaSize(['attack'])).toBe(1);
    expect(arenaSize(['arena2', 'arena3'])).toBe(3);
  });
  it('compra dupla é recusada e não cobra duas vezes', () => {
    const w = World.create(1);
    w.state.coins = 10;
    expect(w.buy('collect').ok).toBe(true);
    expect(w.buy('collect')).toEqual({ ok: false, reason: 'owned' });
    expect(w.state.coins).toBe(9);
  });
  it('nunca bloqueia: todo estado com a raiz permite chegar a toda tecnologia só ganhando moedas/gelatina/nível', () => {
    // Moedas, gelatina e nível vêm de atacar; Ataque custa 0 e é a raiz. Cada requisito é extrínseco ou outra tech.
    const maxLevel = Math.max(...TECHS.map((t) => t.minLevel ?? 1));
    expect(maxLevel).toBeLessThanOrEqual(8);
    expect(TECHS.find((t) => t.id === 'attack')!.cost.coins).toBe(0);
    expect(TECHS.find((t) => t.id === 'collect')!.cost.coins).toBeLessThanOrEqual(1);
  });
});

describe('objetivos', () => {
  it('são julgados por resultados e pagos uma vez', () => {
    const w = World.create(1);
    const s = emptyStats();
    expect(w.checkObjectives(s)).toEqual([]);
    Object.assign(s, { senses: 3, validAttacks: 2 });
    expect(w.checkObjectives(s)).toEqual(['first_decision']);
    expect(w.state.coins).toBe(OBJECTIVES.find((o) => o.id === 'first_decision')!.reward);
    expect(w.checkObjectives(s)).toEqual([]);
  });
  it('palavras no código não bastam; ataque no vazio invalida a primeira decisão', () => {
    const w = World.create(1);
    const s = { ...emptyStats(), senses: 2, validAttacks: 1, invalidAttacks: 1 };
    expect(w.checkObjectives(s)).toEqual([]);
  });
  it('tabuleiro exige só casas pares', () => {
    const base = {
      ...emptyStats(),
      arena: 3,
      visited: ['0,0', '1,0', '2,0', '0,1', '1,1', '2,1', '0,2', '1,2', '2,2'],
    };
    const even = ['0,0', '2,0', '1,1', '0,2', '2,2'];
    const w = World.create(1);
    expect(w.checkObjectives({ ...base, killedAt: [...even, '1,0'] })).not.toContain('chessboard');
    expect(w.checkObjectives({ ...base, killedAt: even })).toContain('chessboard');
  });
});

describe('determinismo', () => {
  const play = (seed: number) => {
    const w = World.create(seed);
    give(w, ['movement', 'collect']);
    w.expand(3);
    const dirs = ['East', 'North', 'West', 'South'] as const;
    for (let i = 0; i < 900; i++) {
      if (i % 40 === 0) w.attack();
      if (i % 40 === 10) w.move(dirs[((i / 40) % 4) | 0]!);
      if (i % 40 === 20) w.collect();
      w.tick();
    }
    return JSON.stringify([w.state, w.drainEvents()]);
  };
  it('mesma seed + ações = mesmo resultado', () => expect(play(7)).toBe(play(7)));
  it('seeds diferentes mudam o mundo', () => expect(play(7)).not.toBe(play(8)));
});
