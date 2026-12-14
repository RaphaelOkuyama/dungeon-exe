import { describe, expect, it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { newCampaign } from './db';
import { SAVE_VERSION, parseSave } from './schema';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
function campaign() {
  const c = newCampaign('enc', undefined, 9);
  c.world.techs = TECHS.map((t) => t.id);
  c.world.level = 8;
  return c;
}
const tickN = (w: World, n: number) => {
  for (let i = 0; i < n; i++) w.tick();
};

describe('persistência de encontros (v8)', () => {
  it('v8 é a versão atual e um save v7 migra com enc nulo e registro vazio', () => {
    expect(SAVE_VERSION).toBe(9);
    const c = campaign();
    const v7 = clone(c) as unknown as { saveVersion: number; world: Record<string, unknown> };
    v7.saveVersion = 7;
    delete v7.world['enc'];
    delete v7.world['encMeta'];
    const r = parseSave(v7);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.save.saveVersion).toBe(9);
      expect(r.save.world.enc).toBeNull();
      expect(r.save.world.encMeta).toEqual({ done: {}, recipes: [] });
    }
  });

  it('encontro em andamento sobrevive a salvar/carregar sem curar, sem reiniciar e sem rerrolar', () => {
    const c = campaign();
    const w = new World(c.world);
    w.state.hero.hp = w.stat('maxHealth');
    expect(w.encSys.enter('wolf_pack').ok).toBe(true);
    tickN(w, 400);
    const before = clone(w.state);
    const r = parseSave(clone({ ...c, world: before }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.world.enc).toEqual(before.enc);
    // carregar e continuar é idêntico a continuar sem salvar
    const a = new World(clone(before));
    const b = new World(clone(r.save.world));
    tickN(a, 1500);
    tickN(b, 1500);
    expect(b.state).toEqual(a.state);
  });

  it('recompensa única e receita lendária não se repetem ao salvar/carregar e repetir o chefe', () => {
    const c = campaign();
    const w = new World(c.world);
    w.encSys.enter('slime_king');
    for (let g = 0; g < 200 && w.state.enc?.active; g++) {
      const b = w.encSys.bossFoe();
      if (!b) break;
      w.state.enc.status = 'ACTIVE';
      w.encSys.hitFoe(b, 100_000, 'physical', false);
      tickN(w, 70);
    }
    expect(w.state.encMeta.done.slime_king?.claimed).toBe(true);
    const coins = w.state.coins;
    const r = parseSave(clone({ ...c, world: clone(w.state) }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const w2 = new World(r.save.world);
    expect(w2.state.encMeta.recipes).toContain('slime_crown');
    w2.encSys.enter('slime_king');
    for (let g = 0; g < 200 && w2.state.enc?.active; g++) {
      const b = w2.encSys.bossFoe();
      if (!b) break;
      w2.state.enc.status = 'ACTIVE';
      w2.encSys.hitFoe(b, 100_000, 'physical', false);
      tickN(w2, 70);
    }
    expect(w2.state.encMeta.done.slime_king?.wins).toBe(2);
    expect(w2.state.coins - coins).toBeLessThan(150);
    expect(w2.state.encMeta.recipes.filter((x) => x === 'slime_crown')).toHaveLength(1);
  });

  it('save adulterado é recusado: id repetido, fora da grade, monstro desconhecido, vida > máx, recompensa sem vitória', () => {
    const c = campaign();
    const w = new World(c.world);
    w.encSys.enter('skirmish');
    const good = clone(w.state);
    const bad = (mut: (s: typeof good) => void) => {
      const s = clone(good);
      mut(s);
      return parseSave(clone({ ...c, world: s })).ok;
    };
    expect(bad(() => undefined)).toBe(true);
    expect(bad((s) => (s.enc!.foes[1]!.id = s.enc!.foes[0]!.id))).toBe(false);
    expect(bad((s) => (s.enc!.foes[0]!.x = 9))).toBe(false);
    expect(bad((s) => (s.enc!.foes[0]!.type = 'dragao_inexistente'))).toBe(false);
    expect(bad((s) => (s.enc!.foes[0]!.hp = s.enc!.foes[0]!.maxHp + 5))).toBe(false);
    expect(bad((s) => (s.enc!.hx = 50))).toBe(false);
    expect(bad((s) => (s.enc!.id = 'x'))).toBe(false);
    expect(
      bad((s) => (s.enc!.foes[1]!.x = s.enc!.hx && s.enc!.foes[1]!.y === s.enc!.hy ? 3 : s.enc!.foes[1]!.x)),
    ).toBe(true);
    expect(
      bad((s) => {
        s.encMeta.done['skirmish'] = {
          state: 'REWARD_CLAIMED',
          wins: 0,
          defeats: 0,
          claimed: true,
          best: null,
          last: null,
        };
      }),
    ).toBe(false);
    expect(bad((s) => (s.encMeta.recipes = ['nao_existe']))).toBe(false);
    expect(
      bad(
        (s) =>
          (s.encMeta.done['fantasma'] = {
            state: 'NOT_STARTED',
            wins: 0,
            defeats: 0,
            claimed: false,
            best: null,
            last: null,
          }),
      ),
    ).toBe(false);
    expect(
      bad(
        (s) =>
          (s.enc!.tele = [
            {
              id: 1,
              foe: 1,
              name: 'x',
              cells: [[99, 99]],
              start: 0,
              impact: 5,
              damage: 1,
              dtype: 'physical',
              threat: true,
              poison: 0,
              steal: 0,
              drain: 0,
            },
          ]),
      ),
    ).toBe(false);
  });

  it('esquiva em recarga é preservada na chave cd e save com habilidade desconhecida é recusado', () => {
    const c = campaign();
    const w = new World(c.world);
    w.encSys.enter('goblin_raid');
    expect(w.encSys.dodge('East').ok).toBe(true);
    const s = clone(w.state);
    expect(parseSave(clone({ ...c, world: s })).ok).toBe(true);
    s.skills.cd['skill_falsa'] = 5;
    expect(parseSave(clone({ ...c, world: s })).ok).toBe(false);
  });
});
