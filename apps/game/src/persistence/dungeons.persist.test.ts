import { describe, expect, it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { newCampaign } from './db';
import { parseSave } from './schema';
import mazeV2 from './fixtures/maze-v2.json';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
function campaign() {
  const c = newCampaign('dun', undefined, 9);
  c.world.techs = TECHS.map((t) => t.id);
  c.world.level = 8;
  return c;
}
const tickN = (w: World, n: number) => {
  for (let i = 0; i < n; i++) w.tick();
};

describe('persistência de masmorras (v9)', () => {
  it('save v8 migra com ouro ancestral zerado e sem masmorras', () => {
    const c = campaign();
    const v8 = clone(c) as unknown as { saveVersion: number; world: Record<string, unknown> };
    v8.saveVersion = 8;
    delete v8.world['dun'];
    delete v8.world['ancient'];
    const r = parseSave(v8);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.save.saveVersion).toBe(9);
      expect(r.save.world.ancient).toBe(0);
      expect(r.save.world.dun).toEqual({ active: null, sites: {}, mazeSeq: 0 });
    }
  });
  it('expedição em andamento sobrevive a salvar/carregar sem regenerar nem rerrolar', () => {
    const c = campaign();
    const w = new World(c.world);
    w.state.hero.hp = w.stat('maxHealth');
    w.state.essence = 50;
    expect(w.dunSys.createMaze(5).ok).toBe(true);
    expect(w.dunSys.enter('crypt').ok).toBe(true);
    for (const d of ['North', 'East', 'South', 'West'] as const) if (w.canMove(d)) w.move(d);
    tickN(w, 300);
    const before = clone(w.state);
    const r = parseSave(clone({ ...c, world: before }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.world.dun).toEqual(before.dun);
    const a = new World(clone(before));
    const b = new World(r.save.world);
    tickN(a, 500);
    tickN(b, 500);
    expect(b.state).toEqual(a.state);
    // o mesmo labirinto: criar outro com o mesmo contador de sementes não muda nada ao recarregar
    expect(b.state.dun.sites['maze']!.seed).toBe(before.dun.sites['maze']!.seed);
  });
  it('saves adulterados são rejeitados com segurança', () => {
    const c = campaign();
    const w = new World(c.world);
    w.state.hero.hp = w.stat('maxHealth');
    w.dunSys.enter('crypt');
    const good = clone({ ...c, world: clone(w.state) });
    const bad1 = clone(good);
    bad1.world.dun.sites['crypt']!.terr = 'x'.repeat(bad1.world.dun.sites['crypt']!.terr.length);
    expect(parseSave(bad1).ok).toBe(false);
    const bad2 = clone(good);
    bad2.world.dun.active = 'maze';
    expect(parseSave(bad2).ok).toBe(false);
    const bad3 = clone(good);
    bad3.world.dun.sites['crypt']!.objs[0]!.x = 999;
    expect(parseSave(bad3).ok).toBe(false);
    const bad4 = clone(good);
    bad4.world.dun.sites['crypt']!.claimed = ['outro:1:0'];
    expect(parseSave(bad4).ok).toBe(false);
    expect(parseSave(good).ok).toBe(true);
  });
  it('carrega uma topologia v2 com tesouro já recolhido e reaproveita o mapa original', () => {
    const c = campaign();
    const site = clone(mazeV2);
    const loaded = parseSave({
      ...c,
      world: { ...c.world, essence: 10, dun: { active: null, mazeSeq: 1, sites: { maze: site } } },
    });
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) throw new Error(loaded.error);
    const restored = new World(loaded.save.world);
    const copy = restored.state.dun.sites['maze']!;
    expect(copy).toEqual(site);
    expect(restored.dunSys.reuse().ok).toBe(true);
    expect(copy.terr).toBe(site.terr);
    expect(copy.seed).toBe(site.seed);
    expect(copy.claimed).toEqual(site.claimed);
    expect(copy.reuse).toBe(1);
  });
});
