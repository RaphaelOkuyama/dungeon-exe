import { describe, expect, it } from 'vitest';
import { World, createWorldState } from './world';
import { TECHS } from './tech';
import { monsterDef } from './monsters';
import type { Direction } from './events';

const ALL = TECHS.map((t) => t.id);
function mk(level = 12, seed = 7) {
  const st = createWorldState(seed);
  st.techs = ALL;
  st.introDone = true;
  st.level = level;
  Object.assign(st, { coins: 100, jelly: 100, bones: 100, crystals: 100, cores: 20, runes: 30 });
  const w = new World(st);
  st.hero.hp = w.stat('maxHealth');
  st.hero.mana = w.stat('maxMana');
  return w;
}
const pass = (w: World, n: number) => {
  for (let i = 0; i < n; i++) w.tick();
};
const act = (w: World, r: { ok: boolean; ticks: number }) => {
  pass(w, r.ticks);
  return r.ok;
};
const dirTo = (w: World, f: { x: number; y: number }): Direction => {
  const e = w.state.enc!;
  const dx = f.x - e.hx;
  const dy = f.y - e.hy;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'East' : 'West';
  return dy > 0 ? 'North' : 'South';
};
/** Estratégia mínima: perseguir o mais próximo e atacar. */
function bot(w: World, maxTicks: number) {
  const t0 = w.state.tick;
  while (w.state.enc?.active && w.state.tick - t0 < maxTicks && w.state.hero.hp > 0) {
    const ids = w.encSys.ids();
    let best = w.encSys.foe(ids[0]!)!;
    for (const id of ids) {
      const f = w.encSys.foe(id)!;
      if (w.encSys.dist(f) < w.encSys.dist(best)) best = f;
    }
    if (w.encSys.dist(best) <= 1) act(w, w.attack(best.id));
    else if (!act(w, w.move(dirTo(w, best)))) {
      const alt: Direction[] = ['North', 'East', 'South', 'West'];
      for (const d of alt) if (act(w, w.move(d))) break;
    }
  }
}

describe('encontros: ciclo de vida', () => {
  it('entrar exige conhecimento, não estar em treino e estar de pé', () => {
    const w = mk();
    w.state.techs = w.state.techs.filter((t) => t !== 'encounters');
    expect(w.encSys.enterBlock('skirmish')).not.toBeNull();
    const v = mk();
    v.enterTraining('Slime');
    expect(v.encSys.enterBlock('skirmish')).toContain('treinamento');
    expect(mk().encSys.enter('nao_existe').ok).toBe(false);
  });
  it('escaramuça: entrar cria 3 inimigos com ids estáveis e arena 5×5', () => {
    const w = mk();
    expect(w.encSys.enter('skirmish').ok).toBe(true);
    const e = w.state.enc!;
    expect([e.w, e.h, e.hx, e.hy]).toEqual([5, 5, 0, 0]);
    expect(w.encSys.ids()).toEqual([1, 2, 3]);
    expect(e.status).toBe('ACTIVE');
    // produção fica bloqueada durante o encontro
    expect(w.collect().ok).toBe(false);
    expect(w.enterTraining('Slime').ok).toBe(false);
  });
  it('vitória por script simples: recompensa única só na primeira vez, repetição não duplica', () => {
    const w = mk();
    const c0 = w.state.coins;
    w.encSys.enter('skirmish');
    bot(w, 20000);
    expect(w.state.enc).toBeNull();
    const m = w.state.encMeta.done.skirmish!;
    expect(m.wins).toBe(1);
    expect(m.claimed).toBe(true);
    expect(m.state).toBe('REWARD_CLAIMED');
    const after1 = w.state.coins;
    expect(after1).toBeGreaterThanOrEqual(c0 + 25);
    w.encSys.enter('skirmish');
    bot(w, 20000);
    expect(w.state.encMeta.done.skirmish!.wins).toBe(2);
    expect(w.state.encMeta.done.skirmish!.last!.rewards).toEqual({});
    expect(w.state.coins - after1).toBeLessThan(25);
  });
  it('sair do encontro não dá recompensa nem derrota', () => {
    const w = mk();
    w.encSys.enter('goblin_raid');
    expect(w.encSys.leave().ok).toBe(true);
    const m = w.state.encMeta.done.goblin_raid!;
    expect(m.wins + m.defeats).toBe(0);
    expect(m.state).toBe('NOT_STARTED');
  });
  it('derrota encerra o encontro, aplica a queda e registra a derrota', () => {
    const w = mk(1);
    w.encSys.enter('wolf_pack');
    // sem agir: os lobos acabam com o aventureiro
    pass(w, 6000);
    expect(w.state.enc).toBeNull();
    expect(w.state.encMeta.done.wolf_pack!.defeats).toBe(1);
    expect(w.stats.heroDefeats).toBe(1);
  });
});

describe('espaço', () => {
  it('bordas são sólidas e ocupação bloqueia', () => {
    const w = mk();
    w.encSys.enter('skirmish');
    expect(w.move('West').ok).toBe(false);
    expect(w.move('South').ok).toBe(false);
    expect(w.move('East').ok).toBe(true);
    expect(w.state.enc!.hx).toBe(1);
    expect(w.canMove('West')).toBe(true);
  });
  it('alcance: atacar longe falha (1 golpe no vazio) e atacar id inexistente também', () => {
    const w = mk();
    w.encSys.enter('skirmish');
    expect(w.attack(1).ok).toBe(false);
    expect(w.attack(999).ok).toBe(false);
  });
});

describe('ataques anunciados e esquiva', () => {
  it('o goblin anuncia o golpe, dá tempo de reação e o impacto acerta quem ficou na área', () => {
    const w = mk();
    w.encSys.enter('goblin_raid');
    // aproxima o goblin esperando
    let seen = 0;
    for (let i = 0; i < 2000 && w.state.enc && seen === 0; i++) {
      w.tick();
      const inc = w.encSys.incoming();
      if (inc.length) seen = inc[0]!.impact - w.state.tick;
    }
    expect(seen).toBeGreaterThan(0);
    // o tempo de reação cobre pelo menos sensor + um movimento
    expect(seen).toBeGreaterThanOrEqual(40);
    const hp0 = w.health();
    pass(w, seen + 1);
    expect(w.health()).toBeLessThan(hp0);
  });
  it('sair da área antes do impacto evita o dano', () => {
    const w = mk();
    w.encSys.enter('goblin_raid');
    for (let i = 0; i < 2000 && w.encSys.incoming().length === 0; i++) w.tick();
    const t = w.encSys.incoming()[0]!;
    const hp0 = w.health();
    // sai da célula ameaçada
    const e = w.state.enc!;
    const out = (['North', 'East', 'South', 'West'] as Direction[]).find((d) => {
      const [dx, dy] = (
        { North: [0, 1], East: [1, 0], South: [0, -1], West: [-1, 0] } as Record<string, [number, number]>
      )[d]!;
      return w.canMove(d) && !t.cells.some(([x, y]) => x === e.hx + dx && y === e.hy + dy);
    })!;
    expect(act(w, w.move(out))).toBe(true);
    pass(w, t.impact - w.state.tick + 2);
    expect(w.health()).toBe(hp0);
    expect(w.stats.avoided).toBe(1);
  });
  it('esquiva (dodge): protege por 40 ticks, move até 2 células e tem recarga', () => {
    const w = mk();
    w.encSys.enter('goblin_raid');
    expect(w.encSys.dodgeBlock()).toBeNull();
    expect(act(w, w.encSys.dodge('East'))).toBe(true);
    expect(w.state.enc!.hx).toBe(2);
    expect(w.encSys.dodgeBlock()).toBe('cooldown');
    expect(w.encSys.dodge('East').ok).toBe(false);
    expect(w.state.enc!.invulnUntil).toBeGreaterThan(w.state.tick - 1);
  });
});

describe('investida', () => {
  it('exige alinhamento, alcance e caminho livre; avança e golpeia', () => {
    const w = mk();
    w.encSys.enter('goblin_raid');
    // posiciona o goblin em linha com o herói a 3 células
    const f = w.encSys.foe(1)!;
    f.x = 3;
    f.y = 0;
    expect(w.castBlock('charge')).toBeNull();
    const hp = f.hp;
    expect(w.cast('charge').ok).toBe(true);
    expect(w.state.enc!.hx).toBe(2);
    expect(f.hp).toBeLessThan(hp);
    // fora de linha: falha
    const w2 = mk();
    w2.encSys.enter('goblin_raid');
    w2.encSys.foe(1)!.x = 2;
    w2.encSys.foe(1)!.y = 2;
    expect(w2.castBlock('charge')).toBe('range');
  });
});

describe('determinismo', () => {
  it('mesma semente e mesmas ações: mesmo resultado, e saltos de tempo equivalem a tick a tick', () => {
    const run = (skip: boolean) => {
      const w = mk(12, 3);
      w.encSys.enter('wolf_pack');
      let guard = 0;
      while (w.state.enc?.active && guard++ < 4000) {
        const ids = w.encSys.ids();
        const f = w.encSys.foe(ids[0]!)!;
        const r = w.encSys.dist(f) <= 1 ? w.attack(f.id) : w.move(dirTo(w, f));
        let left = r.ticks;
        while (left > 0) {
          if (skip) {
            const k = w.skipIdle(left);
            left -= k;
            if (left <= 0) break;
          }
          w.tick();
          left--;
        }
      }
      return JSON.stringify([w.state.tick, w.state.hero, w.state.encMeta, w.state.coins, w.state.xp]);
    };
    expect(run(false)).toBe(run(true));
    expect(run(false)).toBe(run(false));
  });
});

describe('catálogo de monstros', () => {
  it('todos têm dados válidos e comportamento conhecido', () => {
    for (const id of [
      'goblin',
      'archer',
      'alpha_wolf',
      'splitter_large',
      'chameleon',
      'vampire',
      'spider',
      'mirror',
      'hydra_head',
      'slime_king',
      'skeleton_emperor',
      'ancient_head',
    ]) {
      const d = monsterDef(id)!;
      expect(d, id).toBeDefined();
      expect(d.hp).toBeGreaterThan(0);
      expect(d.windup).toBeGreaterThanOrEqual(40);
    }
  });
});
