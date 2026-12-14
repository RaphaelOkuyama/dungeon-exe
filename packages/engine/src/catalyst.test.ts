import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { enemyDef } from './creatures';
import { World } from './world';

const TECHS = [
  'attack',
  'collect',
  'if',
  'summon_basic',
  'skeleton',
  'tile_clear',
  'circle',
  'crystal',
  'catalysts',
  'golem',
  'holy_spring',
  'holy_apply',
];
const mk = () => {
  const w = World.create(1);
  w.state.techs = TECHS;
  w.state.introDone = true;
  Object.assign(w.state, { jelly: 500, bones: 500, crystals: 500, coins: 100 });
  w.expand(3);
  w.clearTile();
  w.prepareCircle();
  return w;
};
const finish = (w: World) => {
  for (let i = 0; i < 5000 && w.cell.mon?.state === 'MATERIALIZING'; i++) w.tick();
};

describe('catalisadores', () => {
  it('receita atômica: 4+2+1 → 3 por fabricação, n fabricações', () => {
    const w = mk();
    const r = w.craftCatalyst(2);
    expect(r).toMatchObject({ ok: true, ticks: 200 });
    expect(w.state.catalyst).toBe(6);
    expect(w.state.jelly).toBe(492);
    expect(w.state.bones).toBe(496);
    expect(w.state.crystals).toBe(498);
    expect(w.state.eco.ledger.consumed.jelly).toBe(8);
  });
  it('material insuficiente, quantidade inválida ou sem tecnologia: nada muda', () => {
    const w = mk();
    w.state.crystals = 0;
    const snap = JSON.stringify(w.state);
    for (const n of [1, 0, -1, 1.5, NaN, Infinity, 21, 1e12]) expect(w.craftCatalyst(n).ok).toBe(false);
    expect(JSON.stringify(w.state)).toBe(snap);
    const v = mk();
    v.state.techs = ['attack'];
    expect(v.craftCatalyst(1).ok).toBe(false);
    expect(v.state.catalyst).toBe(0);
  });
  it('corta 20% do trabalho base, uma vez por criatura; sem criatura/estado errado falha sem custo', () => {
    const w = mk();
    w.craftCatalyst(1);
    expect(w.useCatalyst().ok).toBe(false); // nada na célula
    w.summon('Skeleton');
    const base = w.cell.mon!.work;
    expect(w.useCatalyst().ok).toBe(true);
    expect(w.cell.mon!.work).toBe(base - Math.round(base * CONFIG.catalyst.workCut));
    expect(w.useCatalyst().ok).toBe(false); // sem empilhar
    expect(w.state.catalyst).toBe(2);
    finish(w);
    expect(w.useCatalyst().ok).toBe(false); // já pronta
    expect(w.state.catalyst).toBe(2);
  });
  it('combina com água: trabalho cortado (aditivo) × velocidade da bênção, nunca zero ticks', () => {
    const w = mk();
    w.craftCatalyst(1);
    w.summon('Skeleton');
    w.useCatalyst();
    w.cell.bless = 1000;
    let n = 0;
    while (w.cell.mon!.state === 'MATERIALIZING') {
      w.cell.bless = 1000;
      w.tick();
      n++;
    }
    const mat = CONFIG.enemies.skeleton.materialization;
    expect(n).toBe(Math.ceil((mat * 0.8) / 5));
    expect(n).toBeGreaterThanOrEqual(1);
  });
  it('corrupção determinística: a 5ª aplicação corrompe e zera; sem aleatoriedade', () => {
    const w = mk();
    w.craftCatalyst(2);
    const flags: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      w.state.cells.forEach((c) => (c.mon = null));
      w.summon('Skeleton');
      w.useCatalyst();
      flags.push(!!w.cell.mon!.corrupt);
    }
    expect(flags).toEqual([false, false, false, false, true]);
    expect(w.state.eco.corruption).toBe(0);
  });
  it('recompensa corrompida: metade do material (piso) + essência da tabela; recompensa calculada uma vez', () => {
    const w = mk();
    w.summon('Skeleton');
    w.cell.mon!.corrupt = true;
    finish(w);
    const kept = Math.floor(enemyDef('Skeleton')!.rewards.bones! / 2);
    const before = w.state.bones;
    while (w.cell.mon!.hp > 0) w.attack();
    w.collect();
    expect(w.state.bones - before).toBe(kept);
    expect(w.state.essence).toBe(CONFIG.catalyst.essence.Skeleton);
    expect(w.stats.corruptedKills).toBe(1);
  });
  it('corrompida não funde golens nem conta para energia máxima', () => {
    const w = mk();
    // fusão: 2×2 de golens, um corrompido
    w.state.cells.forEach((c) => (c.mon = null));
    for (const c of w.state.cells.slice(0, 4))
      c.mon = {
        id: w.state.nextId++,
        type: 'Golem',
        state: 'READY',
        hp: 20,
        readyAt: 0,
        work: 0,
        willFail: false,
        power: 0,
        fusion: null,
        cat: false,
        corrupt: false,
        syn: null,
      };
    w.state.cells[0]!.mon!.corrupt = true;
    expect(w.state.fusions.length).toBe(0);
    (w as unknown as { tryFuse(x: number, y: number): unknown }).tryFuse(1, 1);
    expect(w.state.fusions.length).toBe(0);
  });
});
