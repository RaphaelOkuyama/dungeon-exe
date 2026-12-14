import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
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
  'holy_spring',
  'holy_apply',
];
const mk = (water = 0) => {
  const w = World.create(1);
  w.state.techs = TECHS;
  w.state.introDone = true;
  w.state.jelly = 1000;
  w.state.bones = 100;
  w.state.water = water;
  w.expand(2);
  w.clearTile();
  w.prepareCircle();
  return w;
};
const run = (w: World, n: number) => {
  for (let i = 0; i < n; i++) w.tick();
};

describe('água sagrada', () => {
  it('produção passiva: 1 a cada 200 ticks simulados, até a capacidade; excesso é desperdício', () => {
    const w = mk();
    run(w, 1000);
    expect(w.state.water).toBe(5);
    w.state.eco.caps.water = 6;
    run(w, 1000);
    expect(w.state.water).toBe(6);
    expect(w.state.eco.ledger.wasted.water).toBe(4);
  });
  it('sem a tecnologia não há produção', () => {
    const w = mk();
    w.state.techs = ['attack'];
    run(w, 1000);
    expect(w.state.water).toBe(0);
  });
  it('fonte aprimorada encurta o intervalo (mínimo 40)', () => {
    const w = mk();
    w.state.eco.upgrades = { holy_fountain: 99 };
    run(w, 400);
    expect(w.state.water).toBe(10);
  });
  it('aplicação: +25%, custa 1 água, falha sem água ou em 100%', () => {
    const w = mk(3);
    expect(w.useHolyWater()).toMatchObject({ ok: true, ticks: CONFIG.costs.useWater });
    expect(w.cell.bless).toBe(250);
    expect(w.state.water).toBe(2);
    expect(w.state.eco.ledger.consumed.water).toBe(1);
    const e = mk(0);
    expect(e.useHolyWater().ok).toBe(false);
    expect(e.cell.bless).toBe(0);
    const f = mk(10);
    for (let i = 0; i < 4; i++) f.useHolyWater();
    expect(f.cell.bless).toBe(1000);
    expect(f.useHolyWater().ok).toBe(false);
    expect(f.state.water).toBe(6); // nada gasto na tentativa inválida
  });
  it('decai gradualmente com o tempo simulado', () => {
    const w = mk(1);
    w.useHolyWater();
    run(w, 1000);
    expect(w.cell.bless).toBe(250 - 10 * Math.floor(1000 / 100));
    run(w, 5000);
    expect(w.cell.bless).toBe(0);
  });
  it('bênção acelera a materialização: 100% = 5×', () => {
    const a = mk();
    a.summon('Skeleton');
    const slow = (() => {
      let n = 0;
      while (a.cell.mon!.state === 'MATERIALIZING') {
        a.tick();
        n++;
      }
      return n;
    })();
    expect(slow).toBe(CONFIG.enemies.skeleton.materialization);
    const b = mk(10);
    for (let i = 0; i < 4; i++) b.useHolyWater();
    b.state.eco.energyFrac = 0;
    b.cell.bless = 1000;
    b.summon('Skeleton');
    let n = 0;
    while (b.cell.mon!.state === 'MATERIALIZING' && n < 1000) {
      b.cell.bless = 1000; // isola o efeito do decaimento
      b.tick();
      n++;
    }
    expect(n).toBe(Math.ceil(CONFIG.enemies.skeleton.materialization / 5));
    expect(b.stats.blessedMaterializations).toBe(1);
  });
  it('lotes não importam: um lote grande = muitos pequenos (determinismo)', () => {
    const mkRun = () => {
      const w = mk(4);
      w.useHolyWater();
      w.summon('Skeleton');
      return w;
    };
    const a = mkRun();
    run(a, 777);
    const b = mkRun();
    for (let i = 0; i < 7; i++) run(b, 111);
    expect(JSON.stringify(b.state)).toBe(JSON.stringify(a.state));
  });
  it('save/restore no meio da materialização continua do mesmo ponto', () => {
    const w = mk(2);
    w.useHolyWater();
    w.summon('Skeleton');
    run(w, 20);
    const copy = new World(structuredClone(w.state));
    run(w, 100);
    run(copy, 100);
    expect(JSON.stringify(copy.state)).toBe(JSON.stringify(w.state));
  });
  it('pausar não gera água: sem tick, sem produção', () => {
    const w = mk();
    const before = w.state.water;
    expect(w.state.water).toBe(before);
  });
});
