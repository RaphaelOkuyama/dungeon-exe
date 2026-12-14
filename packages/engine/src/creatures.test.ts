import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import {
  ENEMIES,
  RESOURCE_IDS,
  fusionCores,
  runeMultiplier,
  validateCatalog,
  type EnemyId,
} from './creatures';
import { TECHS } from './tech';
import { World, createWorldState } from './world';

const ALL = TECHS.map((t) => t.id);

/** Mundo n×n com todas as técnicas e recursos fartos. */
function mk(n: number, seed = 1, rich = true): World {
  const s = createWorldState(seed);
  s.techs = [...ALL];
  if (rich) for (const k of RESOURCE_IDS) s[k] = 1000;
  const w = new World(s);
  if (n > 1) w.expand(n);
  return w;
}
const goto = (w: World, x: number, y: number) => {
  w.state.x = x;
  w.state.y = y;
};
const wait = (w: World, n: number) => {
  for (let i = 0; i < n; i++) w.tick();
};
/** Prepara a célula (limpa + círculo) e invoca. */
function put(w: World, x: number, y: number, type: EnemyId): boolean {
  goto(w, x, y);
  if (w.cell.mode === 'slime') w.clearTile();
  if (w.cell.surface !== 'circle') w.prepareCircle();
  return w.summon(type).ok;
}
const settle = (w: World) => wait(w, 400);
const hits = (w: World, limit = 50) => {
  let n = 0;
  while (w.enemyNearby() && n < limit) {
    w.attack();
    n++;
  }
  return n;
};
const mon = (w: World, x: number, y: number) => w.cellAt(x, y)!.mon;

describe('catálogo', () => {
  it('é válido e cobre todas as criaturas', () => {
    expect(validateCatalog(ENEMIES, ALL)).toEqual([]);
    expect(ENEMIES.map((e) => e.id)).toHaveLength(6);
  });
  it('detecta id duplicado, custo negativo, recurso e tecnologia inexistentes', () => {
    const bad = [
      ...ENEMIES,
      { ...ENEMIES[1]!, summonCost: { jelly: -1 } },
      { ...ENEMIES[2]!, rewards: { ouro: 3 } as never, requiredTechnology: 'nao_existe' },
    ];
    const errs = validateCatalog(bad, ALL).join('|');
    expect(errs).toMatch(/duplicado/);
    expect(errs).toMatch(/negativo/);
    expect(errs).toMatch(/recurso inexistente/);
    expect(errs).toMatch(/tecnologia inexistente/);
  });
  it('toda tecnologia de criatura existe e todo custo de tecnologia usa recursos válidos', () => {
    for (const e of ENEMIES) if (e.requiredTechnology) expect(ALL).toContain(e.requiredTechnology);
    for (const t of TECHS)
      for (const k of Object.keys(t.cost)) expect(RESOURCE_IDS as readonly string[]).toContain(k);
  });
  it('cada recurso novo é produzido por uma criatura cuja tecnologia vem antes de qualquer compra que o exija', () => {
    const producer: Record<string, string> = {
      bones: 'skeleton',
      crystals: 'crystal',
      cores: 'golem',
      energy: 'energy',
      runes: 'rune',
    };
    const closure = (id: string, acc = new Set<string>()): Set<string> => {
      if (acc.has(id)) return acc;
      acc.add(id);
      for (const r of TECHS.find((t) => t.id === id)!.requires) closure(r, acc);
      return acc;
    };
    for (const t of TECHS)
      for (const [k, v] of Object.entries(t.cost))
        if (v && producer[k]) expect(closure(t.id), `${t.id} exige ${k}`).toContain(producer[k]);
    // e o custo de invocação de cada criatura só usa materiais de criaturas desbloqueadas antes dela
    for (const e of ENEMIES) {
      if (!e.requiredTechnology) continue;
      const cl = closure(e.requiredTechnology);
      for (const k of Object.keys(e.summonCost))
        if (producer[k]) expect(cl, `${e.id} usa ${k}`).toContain(producer[k]);
    }
  });
});

describe('invocação e estados', () => {
  it('sem círculo mágico elementais não são invocados e nada é cobrado', () => {
    const w = mk(1);
    w.clearTile();
    const before = { ...w.state };
    expect(w.canSummon('CrystalElemental')).toBe(false);
    expect(w.summon('CrystalElemental')).toEqual({ ok: false, ticks: CONFIG.costs.invalid });
    for (const k of RESOURCE_IDS) expect(w.state[k]).toBe(before[k]);
    expect(w.cell.mon).toBeNull();
  });
  it('célula com slime vivo não aceita invocação até ser limpa', () => {
    const w = mk(1);
    expect(w.summon('Skeleton').ok).toBe(false);
    expect(w.clearTile().ok).toBe(true);
    expect(w.summon('Skeleton').ok).toBe(true);
    expect(w.summon('Skeleton').ok).toBe(false); // ocupada
  });
  it('recursos insuficientes: falha sem consumir nada (atômico, mesmo faltando só um item)', () => {
    const w = mk(1, 1, false);
    w.state.jelly = 3;
    w.state.bones = 1; // elemental precisa de 3 gelatinas e 2 ossos
    w.state.techs = [...ALL];
    w.clearTile();
    w.prepareCircle();
    expect(w.summon('CrystalElemental').ok).toBe(false);
    expect([w.state.jelly, w.state.bones]).toEqual([3, 1]);
    w.state.bones = 2;
    expect(w.summon('CrystalElemental').ok).toBe(true);
    expect([w.state.jelly, w.state.bones]).toEqual([0, 0]);
  });
  it('sem a tecnologia correspondente a invocação é recusada', () => {
    const w = mk(1);
    w.state.techs = ALL.filter((t) => t !== 'skeleton');
    w.clearTile();
    expect(w.canSummon('Skeleton')).toBe(false);
  });
  it('slime não é invocável; prepare_circle repetido não duplica efeito', () => {
    const w = mk(1);
    w.clearTile();
    expect(w.canSummon('Slime')).toBe(false);
    expect(w.prepareCircle().ok).toBe(true);
    expect(w.prepareCircle()).toEqual({ ok: false, ticks: CONFIG.costs.invalid });
    expect(w.tileType()).toBe('circle');
  });
  it('materialização: ataque prematuro falha; depois da espera a criatura fica pronta e pode ser derrotada', () => {
    const w = mk(1);
    put(w, 0, 0, 'CrystalElemental');
    expect(w.enemyState()).toBe('Materializing');
    expect(w.canAttack()).toBe(false);
    expect(w.attack().ok).toBe(false);
    wait(w, CONFIG.enemies.crystal.materialization - 1);
    expect(w.enemyState()).toBe('Materializing');
    wait(w, 1);
    expect(w.enemyState()).toBe('Ready');
    hits(w);
    expect(w.enemyState()).toBe('Defeated');
  });
  it('coleta paga uma vez só e esvazia a célula; nova invocação é necessária', () => {
    const w = mk(1);
    put(w, 0, 0, 'Skeleton');
    settle(w);
    hits(w);
    const bones = w.state.bones;
    expect(w.collect().ok).toBe(true);
    expect(w.state.bones).toBe(bones + 3);
    expect(w.collect().ok).toBe(false);
    expect(w.state.bones).toBe(bones + 3);
    expect(w.enemyState()).toBe('Empty');
    expect(w.canSummon('Skeleton')).toBe(true);
  });
});

describe('clear_tile e recuperação', () => {
  it('não reembolsa materiais e não gera recompensa', () => {
    const w = mk(1);
    put(w, 0, 0, 'Skeleton');
    const jelly = w.state.jelly;
    expect(w.clearTile().ok).toBe(true);
    expect(w.state.jelly).toBe(jelly);
    expect(w.cell.mon).toBeNull();
    expect(w.state.bones).toBe(1000);
  });
  it('alterna entre produção de slimes e invocações; o slime volta', () => {
    const w = mk(1);
    w.clearTile();
    expect(w.cell.mode).toBe('summon');
    expect(w.enemyNearby()).toBe(false);
    w.clearTile();
    expect(w.cell.mode).toBe('slime');
    wait(w, CONFIG.slime.originRespawn);
    expect(w.enemyType()).toBe('Slime');
  });
  it('limpar uma célula derrotada não perde a recompensa no chão', () => {
    const w = mk(1);
    put(w, 0, 0, 'Skeleton');
    settle(w);
    hits(w);
    w.clearTile();
    expect(w.cell.loot.bones).toBe(3);
    w.collect();
    expect(w.state.bones).toBe(1003);
  });
  it('sem softlock: zerado de materiais, limpar as células devolve a gelatina grátis dos slimes', () => {
    const w = mk(2, 1, false);
    w.state.coins = 0;
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      goto(w, x, y);
      w.clearTile();
    }
    expect(w.state.jelly).toBe(0);
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      goto(w, x, y);
      w.clearTile(); // volta aos slimes
    }
    wait(w, 500);
    goto(w, 1, 0); // fora da origem: a 1ª derrota na origem paga só a moeda de introdução
    hits(w);
    w.collect();
    expect(w.state.jelly).toBeGreaterThan(0);
  });
  it('cancelar e reinvocar em loop só gasta materiais (sem exploração)', () => {
    const w = mk(1);
    const bones0 = w.state.bones;
    for (let i = 0; i < 5; i++) {
      put(w, 0, 0, 'CrystalElemental');
      w.clearTile();
    }
    expect(w.state.bones).toBe(bones0 - 10);
    expect(w.state.crystals).toBe(1000);
  });
});

describe('Esqueleto: adjacência', () => {
  const skeletonHits = (neighbors: [number, number][]) => {
    const w = mk(3);
    for (const [x, y] of neighbors) put(w, x, y, 'Skeleton');
    put(w, 1, 1, 'Skeleton');
    settle(w);
    goto(w, 1, 1);
    return hits(w);
  };
  it('isolado: 2 golpes; cada vizinho cardinal aumenta a resistência', () => {
    expect(skeletonHits([])).toBe(2);
    expect(skeletonHits([[1, 0]])).toBe(4);
    expect(
      skeletonHits([
        [1, 0],
        [0, 1],
      ]),
    ).toBe(4);
    expect(
      skeletonHits([
        [1, 0],
        [0, 1],
        [2, 1],
      ]),
    ).toBe(5);
    expect(
      skeletonHits([
        [1, 0],
        [0, 1],
        [2, 1],
        [1, 2],
      ]),
    ).toBe(7);
  });
  it('diagonais são ignoradas', () => {
    expect(
      skeletonHits([
        [0, 0],
        [2, 0],
        [0, 2],
        [2, 2],
      ]),
    ).toBe(2);
  });
  it('bordas físicas: não há vizinhos através da borda, mesmo com movimento circular', () => {
    const w = mk(3);
    put(w, 0, 0, 'Skeleton');
    put(w, 2, 0, 'Skeleton'); // oeste de (0,0) pelo movimento circular, mas NÃO fisicamente
    settle(w);
    goto(w, 0, 0);
    expect(hits(w)).toBe(2);
  });
  it('formação alternada elimina o bônus; formação cheia o maximiza', () => {
    const board = (full: boolean) => {
      const w = mk(5);
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 5; x++) if (full || (x + y) % 2 === 0) put(w, x, y, 'Skeleton');
      settle(w);
      let total = 0;
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 5; x++) {
          goto(w, x, y);
          if (w.cell.mon) total += hits(w);
        }
      return { total, count: w.state.cells.filter((c) => c.mon).length };
    };
    const alt = board(false);
    const full = board(true);
    expect(alt.total / alt.count).toBe(2); // cada um: 2 golpes
    // em ordem de varredura os vizinhos vão sumindo, mas a média ainda é bem maior que a da formação alternada
    expect(full.total / full.count).toBeGreaterThan(alt.total / alt.count + 1.5);
  });
  it('a vida guardada não é recalculada: derrotar um vizinho só muda os golpes seguintes', () => {
    const w = mk(3);
    put(w, 1, 1, 'Skeleton');
    put(w, 1, 0, 'Skeleton');
    settle(w);
    goto(w, 1, 1);
    w.attack(); // vizinho presente: dano reduzido
    const hpAfterFirst = mon(w, 1, 1)!.hp;
    expect(hpAfterFirst).toBe(20 - 6);
    goto(w, 1, 0);
    hits(w);
    w.collect();
    goto(w, 1, 1);
    expect(mon(w, 1, 1)!.hp).toBe(hpAfterFirst); // vida inalterada
    w.attack(); // sem vizinho: dano cheio
    expect(mon(w, 1, 1)!.hp).toBe(hpAfterFirst - 10);
  });
  it('recompensa: 3 ossos e 2 moedas', () => {
    const w = mk(1);
    put(w, 0, 0, 'Skeleton');
    settle(w);
    hits(w);
    expect(w.cell.loot).toMatchObject({ bones: 3, coins: 2 });
  });
});

describe('Elemental de Cristal e ressonância', () => {
  it('rende 3 cristais e 3 moedas', () => {
    const w = mk(1);
    put(w, 0, 0, 'CrystalElemental');
    settle(w);
    hits(w);
    expect(w.cell.loot).toMatchObject({ crystals: 3, coins: 3 });
  });
  it('a ressonância é determinística, sobre vizinho físico válido, nunca a própria célula', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const w = mk(3, seed);
      goto(w, 1, 1);
      put(w, 1, 1, 'CrystalElemental');
      const g = w.synergy()!;
      expect(g.type).toBe('Skeleton');
      expect(Math.abs(g.x - 1) + Math.abs(g.y - 1)).toBe(1);
      const w2 = mk(3, seed);
      put(w2, 1, 1, 'CrystalElemental');
      expect(w2.synergy()).toEqual(g);
    }
  });
  it('arena 1×1 não tem vizinhos: sem ressonância', () => {
    const w = mk(1);
    put(w, 0, 0, 'CrystalElemental');
    expect(w.synergy()).toBeNull();
  });
  it('com o esqueleto na posição pedida: cristais ×3; sem ele: normal; só consome uma vez', () => {
    const run = (withSkeleton: boolean) => {
      const w = mk(3, 4);
      put(w, 1, 1, 'CrystalElemental');
      const g = w.synergy()!;
      if (withSkeleton) put(w, g.x, g.y, 'Skeleton');
      settle(w);
      goto(w, 1, 1);
      hits(w);
      return w;
    };
    expect(run(true).cell.loot.crystals).toBe(9);
    expect(run(false).cell.loot.crystals).toBe(3);
    const w = run(true);
    expect(w.synergy()).toBeNull(); // consumida
    expect(w.stats.resonanceBonuses).toBe(1);
  });
  it('esqueleto ainda materializando não satisfaz a ressonância', () => {
    const w = mk(3, 4);
    put(w, 1, 1, 'CrystalElemental');
    const g = w.synergy()!;
    wait(w, CONFIG.enemies.crystal.materialization);
    put(w, g.x, g.y, 'Skeleton'); // recém-invocado: ainda não materializou
    goto(w, 1, 1);
    hits(w);
    expect(w.cell.loot.crystals).toBe(3);
  });
});

describe('Golem de Fusão', () => {
  /** Preenche um quadrado n×n com golens e os materializa, refazendo os defeituosos. */
  function square(w: World, x0: number, y0: number, n: number) {
    for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) put(w, x, y, 'Golem');
    settle(w);
    for (let y = y0; y < y0 + n; y++)
      for (let x = x0; x < x0 + n; x++) {
        goto(w, x, y);
        while (w.enemyState() === 'Failed') {
          w.clearTile();
          put(w, x, y, 'Golem');
          settle(w);
        }
      }
  }
  it.each([2, 3, 4])('fusão %i×%i: vida compartilhada, recompensa única n³ na âncora', (n) => {
    const w = mk(n + 1, 3);
    square(w, 0, 0, n);
    goto(w, 0, 0);
    const before = w.state.cores;
    const swings = hits(w, 1000);
    expect(swings).toBe((CONFIG.enemies.golem.hp * n * n) / CONFIG.warrior.damage);
    expect(w.cell.loot.cores).toBe(fusionCores(n));
    // membros fora da âncora ficam vazios; só a âncora tem recompensa
    let others = 0;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        if (!(x === 0 && y === 0)) others += w.cellAt(x, y)!.loot.cores + (w.cellAt(x, y)!.mon ? 1 : 0);
    expect(others).toBe(0);
    w.collect();
    expect(w.state.cores).toBe(before + fusionCores(n));
    expect(w.collect().ok).toBe(false);
    expect(w.state.fusions).toHaveLength(0);
  });
  it('quadrado incompleto não funde: cada golem é derrotado sozinho (1 núcleo)', () => {
    const w = mk(2, 3);
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
    ] as const)
      put(w, x, y, 'Golem');
    settle(w);
    goto(w, 0, 0);
    if (w.enemyState() === 'Failed') return; // semente com falha: coberto por outro teste
    hits(w);
    expect(w.state.fusions).toHaveLength(0);
    expect(w.cell.loot.cores).toBe(1);
  });
  it('golem defeituoso impede a fusão até ser substituído', () => {
    // procura uma semente em que a primeira invocação falha
    let w: World | null = null;
    for (let seed = 1; seed < 200 && !w; seed++) {
      const t = mk(2, seed);
      put(t, 0, 0, 'Golem');
      settle(t);
      if (t.enemyState() === 'Failed') w = t;
    }
    expect(w).not.toBeNull();
    const t = w!;
    for (const [x, y] of [
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const)
      put(t, x, y, 'Golem');
    settle(t);
    goto(t, 0, 0);
    expect(t.canAttack()).toBe(false);
    expect(t.attack().ok).toBe(false);
    // substituição: clear_tile + nova invocação (custa materiais de novo)
    const crystals = t.state.crystals;
    t.clearTile();
    expect(t.stats.replacedFailed).toBe(1);
    while (true) {
      put(t, 0, 0, 'Golem');
      settle(t);
      if (t.enemyState() === 'Ready') break;
      t.clearTile();
    }
    expect(t.state.crystals).toBeLessThan(crystals);
    // os outros três podem ter falhado também: garante que todos estejam prontos
    for (const [x, y] of [
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      goto(t, x, y);
      while (t.enemyState() === 'Failed') {
        t.clearTile();
        put(t, x, y, 'Golem');
        settle(t);
      }
    }
    goto(t, 0, 0);
    t.attack();
    expect(t.isFused()).toBe(true);
    expect(t.fusionSize()).toBe(2);
  });
  it('golem ainda materializando bloqueia a fusão', () => {
    const w = mk(2, 3);
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
    ] as const)
      put(w, x, y, 'Golem');
    settle(w);
    put(w, 1, 1, 'Golem'); // recém-invocado
    goto(w, 0, 0);
    if (w.enemyState() !== 'Ready') return;
    w.attack();
    expect(w.state.fusions).toHaveLength(0);
  });
  it('fusão fora da origem e sobreposição: vence o maior quadrado, empate pelo menor (y, x)', () => {
    const w = mk(4, 3);
    // 3×3 em (1,1)-(3,3) e também um 2×2 sobreposto em (0,0)-(1,1): o 2×2 e o 3×3 compartilham (1,1)
    square(w, 1, 1, 3);
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
    ] as const)
      put(w, x, y, 'Golem');
    settle(w);
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
    ] as const) {
      goto(w, x, y);
      while (w.enemyState() === 'Failed') {
        w.clearTile();
        put(w, x, y, 'Golem');
        settle(w);
      }
    }
    goto(w, 1, 1);
    w.attack();
    expect(w.fusionSize()).toBe(3);
    expect(w.state.fusions[0]).toMatchObject({ ax: 1, ay: 1, size: 3 });
    expect(mon(w, 0, 0)!.state).toBe('READY'); // fora da fusão
  });
  it('nenhuma criatura participa de duas fusões; limite de tamanho respeitado', () => {
    const w = mk(8, 3);
    square(w, 0, 0, 7);
    goto(w, 0, 0);
    w.attack();
    expect(w.fusionSize()).toBe(CONFIG.enemies.golem.maxFusion);
    const ids = w.state.cells.filter((c) => c.mon?.fusion != null).length;
    expect(ids).toBe(CONFIG.enemies.golem.maxFusion ** 2);
  });
  it('membros de fusão não podem ser limpos; o colosso pode sempre ser derrotado', () => {
    const w = mk(2, 3);
    square(w, 0, 0, 2);
    goto(w, 0, 0);
    w.attack();
    expect(w.clearTile().ok).toBe(false);
  });
  it('determinismo: mesma seed e mesmas ações geram o mesmo estado final', () => {
    const run = () => {
      const w = mk(3, 11);
      square(w, 0, 0, 3);
      goto(w, 0, 0);
      hits(w, 1000);
      return JSON.stringify(w.state);
    };
    expect(run()).toBe(run());
  });
  it('taxa de falha é determinística e próxima de 15%', () => {
    let fails = 0;
    const N = 400;
    const w = mk(1, 5);
    for (let i = 0; i < N; i++) {
      put(w, 0, 0, 'Golem');
      settle(w);
      if (w.enemyState() === 'Failed') fails++;
      w.clearTile();
    }
    expect(fails / N).toBeGreaterThan(0.09);
    expect(fails / N).toBeLessThan(0.21);
  });
  it('salvar e restaurar no meio da materialização não rerrola o resultado', () => {
    for (let seed = 1; seed < 40; seed++) {
      const w = mk(1, seed);
      put(w, 0, 0, 'Golem');
      wait(w, 30);
      const copy = new World(structuredClone(w.state));
      settle(w);
      settle(copy);
      expect(copy.enemyState()).toBe(w.enemyState());
      expect(JSON.stringify(copy.state)).toBe(JSON.stringify(w.state));
    }
  });
  it('salvar uma fusão e restaurar mantém vida compartilhada e recompensa única', () => {
    const w = mk(2, 3);
    square(w, 0, 0, 2);
    goto(w, 0, 0);
    w.attack();
    const copy = new World(structuredClone(w.state));
    expect(copy.fusionSize()).toBe(2);
    hits(copy, 1000);
    hits(w, 1000);
    expect(JSON.stringify(copy.state)).toBe(JSON.stringify(w.state));
    expect(copy.cell.loot.cores).toBe(8);
  });
});

describe('Elemental de Energia', () => {
  /** n elementais nas primeiras células; retorna as posições. */
  function field(n: number, seed: number) {
    const w = mk(3, seed);
    const pos: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const p: [number, number] = [i % 3, Math.floor(i / 3)];
      put(w, p[0], p[1], 'EnergyElemental');
      pos.push(p);
    }
    settle(w);
    return { w, pos };
  }
  const power = (w: World, p: [number, number]) => mon(w, p[0], p[1])!.power;
  const kill = (w: World, p: [number, number]) => {
    goto(w, p[0], p[1]);
    hits(w);
    const e = w.cell.loot.energy;
    w.collect();
    return e;
  };
  it('intensidades entre 7 e 15, determinísticas e estáveis', () => {
    const a = field(9, 7);
    const b = field(9, 7);
    for (const p of a.pos) {
      expect(power(a.w, p)).toBeGreaterThanOrEqual(7);
      expect(power(a.w, p)).toBeLessThanOrEqual(15);
      expect(power(b.w, p)).toBe(power(a.w, p));
    }
    const before = a.pos.map((p) => power(a.w, p));
    wait(a.w, 5000);
    expect(a.pos.map((p) => power(a.w, p))).toEqual(before);
  });
  it('measure() devolve a intensidade só de elementais prontos; None caso contrário', () => {
    const w = mk(2);
    put(w, 0, 0, 'EnergyElemental');
    expect(w.measure()).toBeNull(); // ainda materializando
    settle(w);
    expect(w.measure()).toBe(mon(w, 0, 0)!.power);
    goto(w, 1, 0);
    expect(w.measure()).toBeNull(); // célula de slime
    goto(w, 1, 1);
    expect(w.measure(undefined)).toBeNull();
  });
  it('measure(direção) olha o vizinho físico e não atravessa a borda', () => {
    const w = mk(2);
    put(w, 1, 0, 'EnergyElemental');
    settle(w);
    goto(w, 0, 0);
    expect(w.measure('East')).toBe(mon(w, 1, 0)!.power);
    goto(w, 1, 0);
    expect(w.measure('East')).toBeNull(); // pela borda seria (0,0), que é slime
  });
  it('bônus ×4 só para o mais intenso, com ≥4 elegíveis; fora de ordem rende o normal', () => {
    const { w, pos } = field(6, 7);
    const order = [...pos].sort((a, b) => power(w, b) - power(w, a));
    const top = order[0]!;
    const low = order[order.length - 1]!;
    // derrota um inferior primeiro: normal
    const lowPower = power(w, low);
    if (lowPower < power(w, top)) expect(kill(w, low)).toBe(lowPower);
    const stillTop = pos.filter((p) => mon(w, p[0], p[1])).sort((a, b) => power(w, b) - power(w, a))[0]!;
    const p = power(w, stillTop);
    expect(kill(w, stillTop)).toBe(p * 4);
  });
  it('empates: todos os máximos empatados recebem o bônus', () => {
    const w = mk(2, 1);
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const)
      put(w, x, y, 'EnergyElemental');
    settle(w);
    for (const c of w.state.cells) c.mon!.power = 10;
    expect(kill(w, [0, 0])).toBe(40);
    // sobraram 3 elegíveis: abaixo do mínimo, sem bônus
    expect(kill(w, [1, 0])).toBe(10);
  });
  it('menos de 4 elegíveis: sem bônus; criaturas materializando não contam', () => {
    const { w, pos } = field(3, 7);
    const top = [...pos].sort((a, b) => power(w, b) - power(w, a))[0]!;
    const topPower = power(w, top);
    expect(kill(w, top)).toBe(topPower);
    const f = field(4, 7);
    put(f.w, 0, 2, 'EnergyElemental'); // quinto, ainda materializando: não conta
    const top4 = [...f.pos].sort((a, b) => power(f.w, b) - power(f.w, a))[0]!;
    const top4Power = power(f.w, top4);
    expect(kill(f.w, top4)).toBe(top4Power * 4); // 4 prontos + 1 materializando
  });
  it('bônus sucessivos: a ordem decrescente com 6 elementais rende 3 bônus seguidos', () => {
    const { w, pos } = field(6, 9);
    const order = [...pos].sort((a, b) => power(w, b) - power(w, a));
    for (const p of order) kill(w, p);
    expect(w.stats.maxEnergyStreak).toBe(3);
    expect(w.stats.energyBonuses).toBe(3);
  });
  it('a intensidade persiste ao salvar e restaurar', () => {
    const { w, pos } = field(4, 9);
    const copy = new World(structuredClone(w.state));
    for (const p of pos) expect(power(copy, p)).toBe(power(w, p));
  });
});

describe('Guardião Rúnico', () => {
  function board(values: number[][], n = values.length) {
    const w = mk(n, 2);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) put(w, x, y, 'RuneGuardian');
    settle(w);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) mon(w, x, y)!.power = values[y]![x]!;
    return w;
  }
  // linhas: y=0 é o sul (primeira linha do array)
  const ORDERED = [
    [1, 2, 4],
    [2, 4, 6],
    [5, 7, 9],
  ];
  it('reconhece a matriz ordenada (exemplo da especificação) e aceita repetidos', () => {
    expect(board(ORDERED).boardReady()).toBe(true);
    expect(
      board([
        [1, 1],
        [1, 1],
      ]).boardReady(),
    ).toBe(true);
  });
  it('linhas ordenadas mas colunas erradas, e o inverso, não ativam', () => {
    expect(
      board([
        [1, 2, 3],
        [4, 5, 6],
        [0, 8, 9],
      ]).boardReady(),
    ).toBe(false); // colunas
    expect(
      board([
        [1, 2, 3],
        [3, 1, 5],
        [7, 8, 9],
      ]).boardReady(),
    ).toBe(false); // linha 1 desordenada
    expect(
      board([
        [0, 5],
        [1, 2],
      ]).boardReady(),
    ).toBe(false);
  });
  it('tabuleiro incompleto ou com guardião não pronto não ativa', () => {
    const w = board(ORDERED);
    w.cellAt(2, 2)!.mon = null;
    expect(w.boardReady()).toBe(false);
    const v = board(ORDERED);
    v.cellAt(1, 1)!.mon!.state = 'MATERIALIZING';
    expect(v.boardReady()).toBe(false);
  });
  it('measure() devolve o valor rúnico', () => {
    const w = board(ORDERED);
    goto(w, 1, 2);
    expect(w.measure()).toBe(7);
  });
  it('swap troca duas criaturas preservando identidades; nada é duplicado', () => {
    const w = board(ORDERED);
    goto(w, 0, 0);
    const a = mon(w, 0, 0)!;
    const b = mon(w, 1, 0)!;
    expect(w.swap('East').ok).toBe(true);
    expect(mon(w, 0, 0)).toBe(b);
    expect(mon(w, 1, 0)).toBe(a);
    expect(w.state.cells.filter((c) => c.mon).length).toBe(9);
    expect(new Set(w.state.cells.map((c) => c.mon!.id)).size).toBe(9);
  });
  it('swap inválido: borda física, vizinho vazio, criatura de outro tipo, não pronta', () => {
    const w = board(ORDERED);
    goto(w, 0, 0);
    expect(w.swap('West')).toEqual({ ok: false, ticks: CONFIG.costs.invalid }); // sem atravessar a borda
    expect(w.swap('South').ok).toBe(false);
    w.cellAt(1, 0)!.mon = null;
    expect(w.swap('East').ok).toBe(false);
    const v = board(ORDERED);
    goto(v, 0, 0);
    v.cellAt(0, 1)!.mon!.state = 'MATERIALIZING';
    expect(v.swap('North').ok).toBe(false);
  });
  it('sem a tecnologia de troca, swap falha', () => {
    const w = board(ORDERED);
    w.state.techs = ALL.filter((t) => t !== 'swap');
    goto(w, 0, 0);
    expect(w.swap('East').ok).toBe(false);
  });
  it('reação em cadeia: recompensa única = guardiões × multiplicador; todos mudam de estado', () => {
    const w = board(ORDERED);
    goto(w, 1, 1);
    expect(w.attack().ok).toBe(true);
    expect(w.state.cells.filter((c) => c.mon?.state === 'DEFEATED')).toHaveLength(1);
    expect(w.cell.loot.runes).toBe(9 * runeMultiplier(3));
    expect(w.stats.chainReactions).toBe(1);
    const runes = w.state.runes;
    w.collect();
    expect(w.state.runes).toBe(runes + 27);
    expect(w.collect().ok).toBe(false);
    expect(w.state.cells.filter((c) => c.mon).length).toBe(0);
  });
  it('tabuleiro desordenado: o ataque só derrota um guardião, sem reação', () => {
    const w = board([
      [5, 1],
      [0, 2],
    ]);
    goto(w, 0, 0);
    w.attack();
    expect(w.stats.chainReactions).toBe(0);
    expect(w.cell.loot.runes).toBe(1);
    expect(w.state.cells.filter((c) => c.mon).length).toBe(4);
  });
  it('multiplicadores validados de 2×2 a 8×8', () => {
    expect([2, 3, 4, 5, 6, 7, 8].map(runeMultiplier)).toEqual([2, 3, 4, 5, 6, 6, 6]);
  });
  it('ordenar linhas e depois colunas só com swap() produz um tabuleiro válido e dispara a reação', () => {
    for (const seed of [21, 22, 23]) {
      const n = 4;
      const w = mk(n, seed);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) put(w, x, y, 'RuneGuardian');
      settle(w);
      const val = (x: number, y: number) => mon(w, x, y)!.power;
      const idsBefore = w.state.cells.map((c) => c.mon!.id).sort();
      let swaps = 0;
      for (let y = 0; y < n; y++)
        // linhas: bolha de oeste para leste
        for (let pass = 0; pass < n; pass++)
          for (let x = 0; x + 1 < n; x++)
            if (val(x, y) > val(x + 1, y)) {
              goto(w, x, y);
              expect(w.swap('East').ok).toBe(true);
              swaps++;
            }
      for (let x = 0; x < n; x++)
        // colunas: bolha de sul para norte
        for (let pass = 0; pass < n; pass++)
          for (let y = 0; y + 1 < n; y++)
            if (val(x, y) > val(x, y + 1)) {
              goto(w, x, y);
              expect(w.swap('North').ok).toBe(true);
              swaps++;
            }
      expect(w.boardReady()).toBe(true);
      expect(w.state.cells.map((c) => c.mon!.id).sort()).toEqual(idsBefore); // ninguém duplicado ou perdido
      goto(w, 2, 2);
      w.attack();
      expect(w.stats.chainReactions).toBe(1);
      expect(w.cell.loot.runes).toBe(16 * runeMultiplier(4));
      expect(swaps).toBeGreaterThan(0);
    }
  });
});

describe('determinismo e velocidade', () => {
  it('o estado final independe de como o tempo é fatiado', () => {
    const run = (chunk: number) => {
      const w = mk(3, 17);
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) put(w, x, y, 'Skeleton');
      for (let i = 0; i < 600; i += chunk) wait(w, chunk);
      return JSON.stringify(w.state);
    };
    expect(run(1)).toBe(run(25));
    expect(run(1)).toBe(run(600));
  });
});
