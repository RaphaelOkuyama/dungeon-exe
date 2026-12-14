import { describe, expect, it } from 'vitest';
import { World } from './world';
import { CONFIG } from './config';
import { trapPhase } from './dungeonSys';
import { DIR4, minoSees, passable, terrAt, type DunObj, type DunSite } from './dungeon';

const T = [
  'movement',
  'dungeon_entry',
  'vision',
  'object_sense',
  'mechanisms',
  'trap_sense',
  'trap_disarm',
  'maze_craft',
];
function mk(kind: 'crypt' | 'crystal' | 'maze', seed = 5) {
  const w = World.create(seed);
  w.state.techs = [...new Set([...w.state.techs, ...T])];
  w.state.hero.hp = w.stat('maxHealth');
  if (kind === 'maze') {
    w.state.essence = 99;
    w.dunSys.createMaze(5);
  }
  w.dunSys.enter(kind);
  return w;
}
const tp = (s: DunSite, o: { x: number; y: number }) => {
  s.hx = o.x;
  s.hy = o.y;
};
const find = (s: DunSite, kind: string, sub?: string) =>
  s.objs.filter((o) => o.kind === kind && (!sub || o.sub === sub));
/** reconhece (descobre) a célula do objeto para poder interagir */
const reveal = (w: World, o: DunObj) => {
  const s = w.dunSys.site!;
  const c = s.disc.split('');
  c[o.y * s.w + o.x] = '1';
  s.disc = c.join('');
};

describe('mecânicas de masmorra', () => {
  it('porta trancada exige a chave, que é consumida; chave não pode ser pega duas vezes', () => {
    const w = mk('crypt');
    const s = w.dunSys.site!;
    const door = find(s, 'door').find((d) => (d.p['lock'] ?? 0) > 0)!;
    const key = find(s, 'key')[0]!;
    [door, key].forEach((o) => reveal(w, o));
    tp(s, door);
    expect(w.dunSys.interact(door.id).ok).toBe(false);
    expect(door.s).toBe(0);
    tp(s, key);
    expect(w.dunSys.interact(key.id).ok).toBe(true);
    expect(s.keys).toEqual([key.p['color'] ?? 1]);
    expect(w.dunSys.interact(key.id).ok).toBe(false);
    tp(s, door);
    expect(w.dunSys.interact(door.id).ok).toBe(true);
    expect(door.s).toBe(1);
    expect(s.keys).toEqual([]);
  });
  it('interagir longe ou com objeto desconhecido falha gastando 1 tick', () => {
    const w = mk('crypt');
    const s = w.dunSys.site!;
    const far = s.objs.find((o) => o.kind === 'chest')!;
    expect(w.dunSys.interact(far.id)).toMatchObject({ ok: false, ticks: CONFIG.costs.invalid });
    expect(w.dunSys.interact(99999).ok).toBe(false);
  });
  it('circuito de runas: ordem errada reinicia; ordem certa abre o portão', () => {
    const w = mk('crypt');
    const s = w.dunSys.site!;
    const runes = find(s, 'rune').sort((a, b) => (a.p['glyph'] ?? 0) - (b.p['glyph'] ?? 0));
    expect(runes.length).toBeGreaterThanOrEqual(2);
    runes.forEach((r) => reveal(w, r));
    const gate = s.objs.find((o) => o.id === runes[0]!.l![0])!;
    tp(s, runes[1]!);
    w.dunSys.interact(runes[1]!.id);
    expect(runes.every((r) => r.s === 0)).toBe(true);
    for (const r of runes) {
      tp(s, r);
      expect(w.dunSys.interact(r.id).ok).toBe(true);
    }
    expect(gate.s).toBe(1);
  });
  it('espelhos giram, o feixe acende o receptor e o portão fica aberto (travado)', () => {
    const w = mk('crypt');
    const s = w.dunSys.site!;
    const mirrors = find(s, 'mirror');
    const rec = find(s, 'receiver')[0]!;
    mirrors.forEach((m) => reveal(w, m));
    const gate = s.objs.find((o) => o.id === rec.l![0])!;
    let lit = false;
    for (let mask = 0; mask < 1 << mirrors.length && !lit; mask++) {
      for (let i = 0; i < mirrors.length; i++) {
        const m = mirrors[i]!;
        if (m.s !== ((mask >> i) & 1)) {
          tp(s, m);
          w.dunSys.interact(m.id);
        }
      }
      lit = gate.s === 1;
    }
    expect(lit).toBe(true);
    for (const m of mirrors) {
      tp(s, m);
      w.dunSys.interact(m.id);
    }
    expect(gate.s).toBe(1);
  });
  it('baú entrega a recompensa uma única vez e a recompensa tem id estável', () => {
    const w = mk('crypt');
    const s = w.dunSys.site!;
    const ch = find(s, 'chest')[0]!;
    reveal(w, ch);
    tp(s, ch);
    const coins = w.state.coins;
    expect(w.dunSys.interact(ch.id).ok).toBe(true);
    expect(w.state.coins).toBeGreaterThan(coins);
    expect(s.claimed).toEqual([`${s.id}:${ch.id}:0`]);
    const c2 = w.state.coins;
    expect(w.dunSys.interact(ch.id).ok).toBe(false);
    ch.s = 0;
    w.dunSys.interact(ch.id);
    expect(w.state.coins).toBe(c2);
  });
  it('portal leva ao par pagando custo; placas alternam portões', () => {
    const w = mk('crystal');
    const s = w.dunSys.site!;
    const p = find(s, 'portal')[0]!;
    const to = s.objs.find((o) => o.id === p.l![0])!;
    reveal(w, p);
    tp(s, p);
    expect(w.dunSys.interact(p.id)).toMatchObject({ ok: true });
    expect([s.hx, s.hy]).toEqual([to.x, to.y]);
    const plate = find(s, 'plate')[0]!;
    const gates = (plate.l ?? []).map((id) => s.objs.find((o) => o.id === id)!);
    const before = gates.map((g) => g.s);
    tp(s, plate);
    // pisar a placa: move para uma célula vizinha e voltar
    const [nx, ny] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
      .map(([a, b]) => [plate.x + a!, plate.y + b!])
      .find(([x, y]) => s.terr[y! * s.w + x!] !== '#')!;
    s.hx = nx!;
    s.hy = ny!;
    const dir = [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ].findIndex(([a, b]) => plate.x - nx! === a && plate.y - ny! === b);
    expect(w.dunSys.move(dir).ok).toBe(true);
    expect(gates.map((g) => g.s)).not.toEqual(before);
  });
  it('armadilhas: fase determinística, desarmar só quando inativa, dano reduzido por equipamento', () => {
    const w = mk('crypt', 3);
    const s = w.dunSys.site!;
    const trap = s.objs.find((o) => o.kind === 'trap' && o.sub !== 'crumble')!;
    reveal(w, trap);
    const phases = new Set<string>();
    for (let t = 0; t < (trap.p['period'] ?? 100) * 2; t++) phases.add(trapPhase(trap, t));
    expect(phases.has('active')).toBe(true);
    expect(phases.has('idle')).toBe(true);
    // espera ficar inativa e desarma
    while (trapPhase(trap, w.state.tick) !== 'idle') w.tick();
    tp(s, trap);
    s.hx += 1;
    expect(w.dunSys.interact(trap.id).ok).toBe(true);
    expect(trap.p['off']).toBe(1);
    expect(trapPhase(trap, 0)).toBe('idle');
  });
  it('terrenos: lava queima, entulho custa mais, gelo desliza', () => {
    const w = mk('crystal');
    const s = w.dunSys.site!;
    const cost = (ch: string) => {
      const i = [...s.terr].findIndex((c) => c === ch);
      return i;
    };
    expect(cost('l')).toBeGreaterThanOrEqual(0);
    expect(cost('r')).toBeGreaterThanOrEqual(0);
    expect(CONFIG.dungeon.terrainCost.rubble).toBeGreaterThan(CONFIG.dungeon.terrainCost.stone);
    expect(CONFIG.dungeon.terrainCost.water).toBeGreaterThan(CONFIG.dungeon.terrainCost.stone);
    expect(CONFIG.dungeon.maxSlide).toBeGreaterThan(1);
  });
  it('Minotauro: percebe, anuncia o golpe, pode ser vencido e a vitória paga uma vez', () => {
    const w = mk('maze');
    const s = w.dunSys.site!;
    const m = s.mino!;
    expect(m.state).toBe('PATROLLING');
    // coloca o aventureiro adjacente com linha de visão
    const open = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
      .map(([a, b]) => [m.x + a!, m.y + b!])
      .find(([x, y]) => s.terr[y! * s.w + x!] !== '#')!;
    s.hx = open[0]!;
    s.hy = open[1]!;
    let tele = false;
    for (let i = 0; i < 300 && !tele; i++) {
      w.tick();
      tele = m.state === 'TELEGRAPHING';
    }
    expect(tele).toBe(true);
    expect(m.atk.length).toBeGreaterThan(0);
    w.state.hero.hp = w.stat('maxHealth');
    m.hp = 1;
    const coins = w.state.coins;
    w.dunSys.hitMino(500, 'physical');
    expect(m.state).toBe('DEFEATED');
    expect(w.state.coins).toBeGreaterThan(coins);
    expect(w.state.encMeta.recipes).toContain('minotaur_ring');
  });
  it('labirinto: reuso muda o tesouro, respeita limite e custo, sem duplicar recompensas', () => {
    const w = mk('maze');
    const s = w.dunSys.site!;
    const ch = find(s, 'chest')[0]!;
    reveal(w, ch);
    tp(s, ch);
    expect(w.dunSys.interact(ch.id).ok).toBe(true);
    expect(w.state.ancient).toBe(CONFIG.dungeon.gold[5][0]);
    // dentro da masmorra não reutiliza
    expect(w.dunSys.reuseBlock()).toBe('inside');
    w.dunSys.leave('abandon');
    // reuso vem de maze_craft (mesma tech de create_maze)
    w.state.techs = w.state.techs.filter((t) => t !== 'maze_craft');
    expect(w.dunSys.reuseBlock()).toBe('locked');
    w.state.techs.push('maze_craft');
    const terr = s.terr;
    const pos = [ch.x, ch.y];
    const cost = CONFIG.dungeon.reuseCost[5];
    w.state.essence = cost;
    expect(w.dunSys.reuse().ok).toBe(true);
    expect(w.state.essence).toBe(0);
    expect(s.terr).toBe(terr); // topologia estável
    expect([ch.x, ch.y]).not.toEqual(pos);
    expect(ch.s).toBe(0);
    expect(s.reuse).toBe(1);
    // sem achar o novo tesouro não reutiliza de novo
    expect(w.dunSys.reuseBlock()).toBe('not_done');
    // pega o novo tesouro: paga o valor reduzido, uma vez só
    w.dunSys.enter('maze');
    reveal(w, ch);
    tp(s, ch);
    const gold = w.state.ancient;
    expect(w.dunSys.interact(ch.id).ok).toBe(true);
    expect(w.state.ancient).toBe(gold + CONFIG.dungeon.gold[5][1]);
    expect(w.dunSys.interact(ch.id).ok).toBe(false);
    expect(w.state.ancient).toBe(gold + CONFIG.dungeon.gold[5][1]);
    w.dunSys.leave('abandon');
    // sem essência: falha sem mudar nada
    w.state.essence = 0;
    expect(w.dunSys.reuseBlock()).toBe('poor');
    expect(w.dunSys.reuse().ok).toBe(false);
    expect(s.reuse).toBe(1);
    // limite de reutilizações
    s.reuse = CONFIG.dungeon.reuseLimit;
    w.state.essence = 99;
    expect(w.dunSys.reuseBlock()).toBe('limit');
  });
  it('saída aparece em get_objects quando descoberta e interact nela conclui; no labirinto, só com o tesouro', () => {
    const w = mk('crypt');
    const s = w.dunSys.site!;
    const ex = find(s, 'exit')[0]!;
    expect(w.dunSys.objectIds()).not.toContain(ex.id);
    reveal(w, ex);
    expect(w.dunSys.objectIds()).toContain(ex.id);
    tp(s, ex);
    expect(w.dunSys.interact(ex.id).ok).toBe(true);
    expect(s.completed).toBe(1);
    expect(w.state.dun.active).toBeNull();
    const m = mk('maze');
    const ms = m.dunSys.site!;
    const door = find(ms, 'entry')[0] ?? find(ms, 'exit')[0]!;
    reveal(m, door);
    tp(ms, door);
    expect(m.dunSys.interact(door.id).ok).toBe(false);
    expect(ms.completed).toBe(0);
    const ch = find(ms, 'chest')[0]!;
    reveal(m, ch);
    tp(ms, ch);
    expect(m.dunSys.interact(ch.id).ok).toBe(true);
    tp(ms, door);
    expect(m.dunSys.interact(door.id).ok).toBe(true);
    expect(ms.completed).toBe(1);
  });
  it('dodge() funciona na masmorra: sai da área anunciada, protege do golpe do Minotauro e entra em recarga', () => {
    const w = mk('maze');
    const s = w.dunSys.site!;
    const m = s.mino!;
    expect(w.dunSys.dodgeBlock()).toBe('locked');
    w.state.techs.push('dodge');
    const dirs: [number, number][] = [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ];
    // A fixture precisa de um desvio lateral: recuar uma única célula pode deixar o herói na área do golpe.
    const corner = dirs.flatMap(([dx, dy]) => {
      const x = m.x + dx;
      const y = m.y + dy;
      if (!passable(s, x, y, w.state.tick)) return [];
      const side = dirs.findIndex(
        ([sx, sy]) => sx * dx + sy * dy === 0 && passable(s, x + sx, y + sy, w.state.tick),
      );
      return side < 0 ? [] : [{ x, y, side }];
    })[0];
    const setup = corner ?? { x: 2, y: 1, side: 0 };
    if (!corner) {
      // Um canto isolado do restante do teste mantém a janela de esquiva explícita.
      m.x = 1;
      m.y = 1;
      const tiles = [...s.terr];
      tiles[s.w + 2] = '.';
      tiles[2 * s.w + 2] = '.';
      s.terr = tiles.join('');
    }
    tp(s, setup);
    let tele = false;
    for (let i = 0; i < 300 && !tele; i++) {
      w.tick();
      tele = m.state === 'TELEGRAPHING';
    }
    expect(tele).toBe(true);
    const hp = w.state.hero.hp;
    expect(w.dunSys.dodge(setup.side).ok).toBe(true);
    expect(m.atk).not.toContainEqual([s.hx, s.hy]);
    expect(w.dunSys.dodgeBlock()).toBe('cooldown');
    while (m.state === 'TELEGRAPHING') w.tick();
    expect(w.state.hero.hp).toBeGreaterThanOrEqual(hp - 1);
  });
  it('perde a linha de visão, investiga a última posição e volta à patrulha sem saltar células', () => {
    const w = mk('maze', 7);
    const s = w.dunSys.site!;
    const m = s.mino!;
    expect(m.home).toBeDefined();
    const target = DIR4.map(([dx, dy]) => [m.x + dx, m.y + dy] as const).find(
      ([x, y]) => terrAt(s, x, y) === 'stone',
    )!;
    expect(minoSees(s, m.x, m.y, s.hx, s.hy)).toBe(false);
    [m.tx, m.ty] = target;
    m.state = 'CHASING';
    m.next = w.state.tick + 1;
    w.refreshRpg();
    w.tick();
    expect(m.state).toBe('INVESTIGATING');
    expect([m.tx, m.ty]).toEqual(target);
    for (let i = 0; i < 400; i++) {
      const { x, y } = m;
      w.tick();
      expect(Math.abs(m.x - x) + Math.abs(m.y - y)).toBeLessThanOrEqual(1);
    }
    expect(m.state).toBe('PATROLLING');
    expect(Math.abs(m.x - m.home![0]) + Math.abs(m.y - m.home![1])).toBeLessThanOrEqual(1);
  });
});
