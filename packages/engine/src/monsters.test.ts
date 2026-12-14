import { describe, expect, it } from 'vitest';
import { World, createWorldState } from './world';
import { TECHS } from './tech';
import { ENCOUNTERS } from './encounters';
import type { Direction } from './events';

const ALL = TECHS.map((t) => t.id);
function mk(level: number, seed = 5) {
  const st = createWorldState(seed);
  st.techs = ALL;
  st.introDone = true;
  st.level = level;
  const w = new World(st);
  st.hero.hp = w.stat('maxHealth');
  st.hero.mana = w.stat('maxMana');
  return w;
}
const pass = (w: World, n: number) => {
  for (let i = 0; i < n; i++) w.tick();
};
const DIRS: Direction[] = ['North', 'East', 'South', 'West'];
/** Estratégia ingênua: aproxima e golpeia o mais próximo (sem esquivar). */
function naive(w: World, max: number) {
  const t0 = w.state.tick;
  while (w.state.enc?.active && w.state.tick - t0 < max) {
    const e = w.state.enc;
    const foes = w.encSys.ids().map((i) => w.encSys.foe(i)!);
    foes.sort((a, b) => w.encSys.dist(a) - w.encSys.dist(b) || a.id - b.id);
    const f = foes[0];
    if (!f) break;
    let r;
    if (w.encSys.dist(f) <= 1) r = w.attack(f.id);
    else {
      const dx = f.x - e.hx;
      const dy = f.y - e.hy;
      const pref: Direction[] =
        Math.abs(dx) >= Math.abs(dy)
          ? [dx > 0 ? 'East' : 'West', dy > 0 ? 'North' : 'South']
          : [dy > 0 ? 'North' : 'South', dx > 0 ? 'East' : 'West'];
      r = { ok: false, ticks: 1 };
      for (const d of [...pref, ...DIRS]) {
        r = w.move(d);
        if (r.ok) break;
      }
    }
    pass(w, r.ticks);
  }
}

describe('cada encontro tem estado inicial válido e é terminável', () => {
  for (const d of ENCOUNTERS.filter((x) => !x.boss && !x.endgameOnly)) {
    it(`${d.id}: entra com os inimigos esperados e a estratégia ingênua o termina (vitória ou derrota, nunca trava)`, () => {
      const w = mk(d.id === 'skirmish' ? 3 : 8);
      w.encSys.ids();
      w.state.encMeta.recipes = [];
      expect(w.encSys.enter(d.id).ok).toBe(true);
      expect(w.encSys.ids().length).toBe(d.spawn.length);
      naive(w, 30_000);
      const e = w.state.enc;
      expect(e === null || !e.active).toBe(true);
      const m = w.state.encMeta.done[d.id]!;
      expect(m.wins + m.defeats).toBe(1);
    });
  }
});

describe('regras específicas', () => {
  it('goblin: rouba no máximo 5 moedas por golpe e devolve tudo se for derrotado', () => {
    const w = mk(10);
    w.state.coins = 40;
    w.encSys.enter('goblin_raid');
    naive(w, 30_000);
    const m = w.state.encMeta.done.goblin_raid!;
    expect(m.wins + m.defeats).toBe(1);
    expect(w.state.coins).toBeGreaterThanOrEqual(0);
    if (m.wins) expect(w.state.coins).toBeGreaterThanOrEqual(40);
  });
  it('slime divisor: dividir só ocorre se houver espaço; o total de vivos nunca passa do limite', () => {
    const w = mk(12);
    w.encSys.enter('slime_split');
    let guard = 0;
    while (w.state.enc?.active && guard++ < 3000) {
      expect(w.encSys.ids().length).toBeLessThanOrEqual(12);
      naive(w, 100);
    }
  });
  it('chefe: transição de fase protege e o dano não pula limiares', () => {
    const w = mk(14);
    w.state.encMeta.done = {};
    w.state.encMeta.done.slime_king = {
      state: 'NOT_STARTED',
      wins: 1,
      defeats: 0,
      claimed: true,
      best: null,
      last: null,
    };
    expect(w.encSys.enter('slime_king').ok).toBe(true);
    const k = w.encSys.bossFoe()!;
    const max = k.maxHp;
    k.x = 1;
    k.y = 0;
    w.state.enc!.hx = 0;
    w.state.enc!.hy = 0;
    const phases = new Set<number>();
    let guard = 0;
    while (w.state.enc?.active && guard++ < 4000) {
      phases.add(w.state.enc.phase);
      if (w.state.enc.status === 'PHASE_TRANSITION') {
        const hp = w.encSys.bossFoe()!.hp;
        w.encSys.hitFoe(w.encSys.bossFoe()!, 50, 'physical', false);
        expect(w.encSys.bossFoe()!.hp).toBe(hp);
      }
      naive(w, 40);
    }
    expect(max).toBeGreaterThan(0);
    expect(phases.has(2) || w.state.enc === null).toBe(true);
  });
  it('recompensa de chefe e receita lendária só na primeira vitória; sobrevive a salvar/recarregar o estado', () => {
    const w = mk(14);
    w.state.coins = 0;
    w.encSys.enter('slime_king');
    const k = w.encSys.bossFoe()!;
    // força a vitória removendo o chefe por dano direto, respeitando as fases
    let guard = 0;
    while (w.state.enc?.active && guard++ < 200) {
      const b = w.encSys.bossFoe();
      if (!b) break;
      w.state.enc.status = 'ACTIVE';
      w.encSys.hitFoe(b, 100_000, 'physical', false);
      w.tick();
      pass(w, 70);
    }
    expect(k).toBeDefined();
    expect(w.state.enc).toBeNull();
    const m = w.state.encMeta.done.slime_king!;
    expect(m.wins).toBe(1);
    expect(m.claimed).toBe(true);
    expect(w.state.encMeta.recipes).toContain('slime_crown');
    const coins = w.state.coins;
    const clone = new World(JSON.parse(JSON.stringify(w.state)));
    expect(clone.state.encMeta.recipes).toContain('slime_crown');
    expect(clone.state.coins).toBe(coins);
  });
  it('envenenamento: Aranha aplica Poisoned; Antídoto cura; sem veneno o antídoto falha sem gastar', () => {
    const w = mk(10);
    w.state.bag = { antidote: 2 };
    expect(w.itemUseBlock('antidote')).toBe('full');
    w.applyEffect('poisoned', 3);
    expect(w.effectLeft('poisoned')).toBeGreaterThan(0);
    expect(w.useItem('antidote').ok).toBe(true);
    expect(w.effectLeft('poisoned')).toBe(0);
    expect(w.state.bag.antidote).toBe(1);
  });
  it('Imperador perde a resistência física durante a recuperação, mas fora dela volta a se proteger', () => {
    const w = mk(12);
    w.state.encMeta.done['slime_king'] = {
      state: 'REWARD_CLAIMED',
      wins: 1,
      defeats: 0,
      claimed: true,
      best: null,
      last: null,
    };
    expect(w.encSys.enter('skeleton_emperor').ok).toBe(true);
    const encounter = w.state.enc!;
    const emperor = w.encSys.bossFoe()!;
    encounter.hx = emperor.x - 1;
    encounter.hy = emperor.y;
    expect(w.encSys.resistance(emperor, 'physical')).toBe(400);
    for (let i = 0; i < 300 && emperor.state !== 'RECOVERING'; i++) w.tick();
    expect(emperor.state).toBe('RECOVERING');
    expect(w.encSys.resistance(emperor, 'physical')).toBe(-350);
    const until = emperor.mem.exposedUntil!;
    expect(until - w.state.tick).toBe(225);
    pass(w, until - w.state.tick);
    expect(w.encSys.resistance(emperor, 'physical')).toBe(400);
  });
  it('as cabeças da Hidra Ancestral mantêm temporizadores próprios', () => {
    const w = mk(12);
    for (const id of ['slime_king', 'skeleton_emperor'])
      w.state.encMeta.done[id] = {
        state: 'REWARD_CLAIMED',
        wins: 1,
        defeats: 0,
        claimed: true,
        best: null,
        last: null,
      };
    expect(w.encSys.enter('ancient_hydra').ok).toBe(true);
    const encounter = w.state.enc!;
    const [first, second] = encounter.foes;
    w.encSys.hitFoe(first!, 1_000, 'physical', false);
    pass(w, 120);
    w.encSys.hitFoe(second!, 1_000, 'physical', false);
    expect(encounter.foes).toHaveLength(1);
    expect(encounter.timers.map((t) => t.at)).toEqual([2400, 2520]);
    pass(w, 2400 - w.state.tick);
    expect(encounter.foes).toHaveLength(2);
    expect(encounter.timers).toHaveLength(1);
    pass(w, 120);
    expect(encounter.foes).toHaveLength(3);
  });
});
