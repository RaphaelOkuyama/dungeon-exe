import { describe, expect, it } from 'vitest';
import { World } from './world';
import { CONFIG } from './config';

const TECHS = [
  'movement',
  'dungeon_entry',
  'vision',
  'object_sense',
  'mechanisms',
  'trap_sense',
  'trap_disarm',
];
function mk(seed = 7) {
  const w = World.create(seed);
  w.state.techs = [...new Set([...w.state.techs, ...TECHS])];
  w.state.hero.hp = w.stat('maxHealth');
  return w;
}
const run = (w: World, n: number) => {
  for (let i = 0; i < n; i++) w.tick();
};

describe('sistema de masmorras', () => {
  it('entrar exige conhecimento, cria o sítio e revela só o que está visível', () => {
    const w = World.create(1);
    expect(w.dunSys.enter('crypt').ok).toBe(false);
    const x = mk();
    expect(x.dunSys.enter('crypt').ok).toBe(true);
    const s = x.dunSys.site!;
    expect([...s.disc].filter((c) => c === '1').length).toBeGreaterThan(3);
    expect([...s.disc].filter((c) => c === '1').length).toBeLessThan(s.w * s.h);
    expect(x.heroPos()).toEqual({ x: s.entry[0], y: s.entry[1] });
    expect(x.dunSys.exitPos()).toBeNull();
  });
  it('movimento respeita paredes, custa ticks e só move o aventureiro da masmorra', () => {
    const w = mk();
    w.dunSys.enter('crypt');
    const s = w.dunSys.site!;
    const prodPos = { x: w.state.x, y: w.state.y };
    let moved = 0;
    for (const d of ['North', 'East', 'South', 'West'] as const) {
      if (w.canMove(d)) {
        const r = w.move(d);
        expect(r.ok).toBe(true);
        expect(r.ticks).toBeGreaterThanOrEqual(1);
        moved++;
        break;
      }
    }
    expect(moved).toBe(1);
    expect({ x: w.state.x, y: w.state.y }).toEqual(prodPos);
    expect(s.hx !== s.entry[0] || s.hy !== s.entry[1]).toBe(true);
  });
  it('sair preserva o mapa descoberto e voltar não regenera a masmorra', () => {
    const w = mk();
    w.dunSys.enter('crypt');
    const before = JSON.stringify(w.dunSys.site!.terr) + JSON.stringify(w.dunSys.site!.objs.map((o) => o.id));
    for (const d of ['North', 'East', 'South', 'West'] as const) if (w.canMove(d)) w.move(d);
    const disc = w.dunSys.site!.disc;
    expect(w.dunSys.leave().ok).toBe(true);
    expect(w.state.dun.active).toBeNull();
    expect(w.dunSys.enter('crypt').ok).toBe(true);
    const s = w.dunSys.site!;
    expect(JSON.stringify(s.terr) + JSON.stringify(s.objs.map((o) => o.id))).toBe(before);
    expect(s.disc).toBe(disc);
  });
  it('produção fica bloqueada dentro da masmorra e a derrota devolve ao mundo normal', () => {
    const w = mk();
    w.dunSys.enter('crypt');
    expect(w.collect().ok).toBe(false);
    w.state.hero.hp = 1;
    w.damageHero(500, 'physical', 'teste');
    expect(w.state.dun.active).toBeNull();
  });
  it('labirinto exige conhecimento e essência, e é atômico', () => {
    const w = mk();
    expect(w.dunSys.createMaze(5).ok).toBe(false);
    w.state.techs.push('maze_craft');
    expect(w.dunSys.createMaze(5).ok).toBe(false);
    w.state.essence = CONFIG.dungeon.mazeCost[5];
    const r = w.dunSys.createMaze(5);
    expect(r.ok).toBe(true);
    expect(w.state.essence).toBe(0);
    expect(w.state.dun.mazeSeq).toBe(1);
    expect(w.dunSys.createMaze(5).ok).toBe(false);
    expect(w.state.essence).toBe(0);
    expect(w.dunSys.enter('maze').ok).toBe(true);
  });
  it('armadilhas periódicas atacam no tick previsto, sem depender de skipIdle', () => {
    const a = mk(3);
    const b = mk(3);
    a.dunSys.enter('crypt');
    b.dunSys.enter('crypt');
    run(a, 600);
    while (b.state.tick < 600) if (b.skipIdle(600 - b.state.tick) === 0) b.tick();
    expect(b.state.tick).toBe(a.state.tick);
    expect(JSON.stringify(b.state.dun)).toBe(JSON.stringify(a.state.dun));
  });
});
