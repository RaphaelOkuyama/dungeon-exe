import { ChallengeError, cellArg, int, tup, type Difficulty, type Plain, type Rules } from './core';

/* Cerco da Fortaleza. A simulação anda tick a tick (catchUp, determinística só do tempo): as ondas
 * nascem em ticks fixos, os invasores andam pelo caminho, as torres disparam sozinhas quando
 * recarregam, no alvo que o JOGADOR escolheu (set_tower_target) ou, sem escolha, no invasor mais
 * adiantado ao alcance. Decidir onde construir, quando melhorar e quem priorizar é do código. */

export const TOWERS = ['Physical', 'Arcane', 'Frost', 'Blast', 'Beacon'] as const;
type TowerKind = (typeof TOWERS)[number];
/** dano, alcance (Chebyshev), recarga em ticks, custo */
const TOWER_STATS: Record<TowerKind, { dmg: number; range: number; cd: number; cost: number }> = {
  Physical: { dmg: 6, range: 2, cd: 10, cost: 40 },
  Arcane: { dmg: 10, range: 3, cd: 18, cost: 60 }, // ignora armadura
  Frost: { dmg: 2, range: 2, cd: 12, cost: 50 }, // lentidão: dobra o tempo por passo durante 30 ticks
  Blast: { dmg: 5, range: 2, cd: 24, cost: 70 }, // atinge todos a 1 célula do alvo
  Beacon: { dmg: 0, range: 1, cd: 0, cost: 60 }, // +50% de dano nas torres vizinhas (não ataca)
};
const ENEMIES = {
  grunt: { hp: 22, armor: 0, step: 8, bounty: 6 },
  armored: { hp: 34, armor: 4, step: 10, bounty: 10 },
  swift: { hp: 14, armor: 0, step: 4, bounty: 7 },
} as const;
type EnemyKind = keyof typeof ENEMIES;

interface MapDef {
  label: string;
  w: number;
  h: number;
  path: [number, number][];
  gold: number;
  waves: EnemyKind[][];
  interval: number;
  hp: number;
}
const line = (pts: [number, number][]): [number, number][] => {
  const out: [number, number][] = [pts[0]!];
  for (let i = 1; i < pts.length; i++) {
    const [tx, ty] = pts[i]!;
    let [x, y] = out[out.length - 1]!;
    while (x !== tx || y !== ty) {
      x += Math.sign(tx - x);
      if (x === tx) y += Math.sign(ty - y);
      out.push([x, y]);
    }
  }
  return out;
};
const W = (n: number, k: EnemyKind) => Array<EnemyKind>(n).fill(k);
const MAPS: Record<Difficulty, MapDef[]> = {
  apprentice: [
    {
      label: 'Vale reto · 3 ondas',
      w: 10,
      h: 6,
      path: line([
        [0, 2],
        [9, 2],
      ]),
      gold: 140,
      waves: [W(4, 'grunt'), W(6, 'grunt'), [...W(4, 'grunt'), ...W(3, 'swift')]],
      interval: 240,
      hp: 10,
    },
  ],
  expert: [
    {
      label: 'Serpentina · 5 ondas',
      w: 10,
      h: 8,
      path: line([
        [0, 1],
        [7, 1],
        [7, 4],
        [2, 4],
        [2, 7],
      ]),
      gold: 160,
      waves: [
        W(6, 'grunt'),
        [...W(4, 'grunt'), ...W(2, 'armored')],
        W(8, 'swift'),
        [...W(4, 'armored'), ...W(4, 'swift')],
        W(6, 'armored'),
      ],
      interval: 260,
      hp: 10,
    },
  ],
  master: [
    {
      label: 'Espiral · 7 ondas',
      w: 12,
      h: 10,
      path: line([
        [0, 0],
        [11, 0],
        [11, 9],
        [1, 9],
        [1, 2],
        [9, 2],
        [9, 7],
        [3, 7],
        [3, 4],
        [7, 4],
      ]),
      gold: 170,
      waves: [
        W(6, 'grunt'),
        W(8, 'swift'),
        [...W(5, 'armored'), ...W(5, 'grunt')],
        W(12, 'swift'),
        W(8, 'armored'),
        [...W(6, 'armored'), ...W(8, 'swift')],
        [...W(10, 'armored'), ...W(6, 'grunt')],
      ],
      interval: 300,
      hp: 8,
    },
  ],
};

interface Invader {
  id: number;
  kind: EnemyKind;
  hp: number;
  /** índice da célula no caminho */
  at: number;
  next: number;
  slowUntil: number;
}
interface Tower {
  id: number;
  kind: TowerKind;
  x: number;
  y: number;
  level: number;
  ready: number;
  target: number | null;
}
export interface TowersGame {
  map: MapDef;
  gold: number;
  hp: number;
  t0: number;
  now: number;
  wave: number;
  invaders: Invader[];
  towers: Tower[];
  nextId: number;
  kills: number;
  leaks: number;
  shots: { from: number; to: number; tick: number }[];
  state: 'ACTIVE' | 'VICTORY' | 'DEFEAT';
  why: string;
  /** Relíquia da Escassez: ouro inicial reduzido */
  scarce: boolean;
}

const dist = (a: [number, number], b: [number, number]) =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const onPath = (g: TowersGame, x: number, y: number) => g.map.path.some(([px, py]) => px === x && py === y);
const posOf = (g: TowersGame, e: Invader) => g.map.path[e.at]!;

function boost(g: TowersGame, t: Tower) {
  return g.towers.some((b) => b.kind === 'Beacon' && b.id !== t.id && dist([b.x, b.y], [t.x, t.y]) <= 1)
    ? 1.5
    : 1;
}
function hit(g: TowersGame, e: Invader, dmg: number, arcane: boolean) {
  const real = Math.max(1, Math.round(dmg - (arcane ? 0 : ENEMIES[e.kind].armor)));
  e.hp -= real;
}

function tick(g: TowersGame) {
  const t = ++g.now;
  const rel = t - g.t0;
  // nascimento: a onda w começa em w*interval; um invasor a cada 12 ticks
  const w = Math.floor(rel / g.map.interval);
  if (rel >= 0 && w < g.map.waves.length) {
    const offs = rel - w * g.map.interval;
    const list = g.map.waves[w]!;
    if (offs % 12 === 0 && offs / 12 < list.length) {
      const kind = list[offs / 12]!;
      g.invaders.push({
        id: g.nextId++,
        kind,
        hp: ENEMIES[kind].hp,
        at: 0,
        next: t + ENEMIES[kind].step,
        slowUntil: 0,
      });
      if (offs / 12 === list.length - 1) g.wave = w + 1;
    }
  }
  // movimento
  for (const e of g.invaders) {
    if (t < e.next) continue;
    e.at++;
    e.next = t + ENEMIES[e.kind].step * (e.slowUntil > t ? 2 : 1);
    if (e.at >= g.map.path.length) {
      e.hp = 0;
      g.hp--;
      g.leaks++;
    }
  }
  // torres (ordem por id: desempate estável)
  for (const tw of g.towers) {
    if (tw.kind === 'Beacon' || t < tw.ready) continue;
    const S = TOWER_STATS[tw.kind];
    const range = S.range + (tw.level >= 3 ? 1 : 0);
    const inRange = g.invaders.filter((e) => e.hp > 0 && dist(posOf(g, e), [tw.x, tw.y]) <= range);
    if (!inRange.length) continue;
    const chosen = inRange.find((e) => e.id === tw.target) ?? inRange.reduce((a, b) => (b.at > a.at ? b : a));
    const dmg = S.dmg * (1 + 0.5 * (tw.level - 1)) * boost(g, tw);
    if (tw.kind === 'Blast') {
      const c = posOf(g, chosen);
      for (const e of g.invaders) if (e.hp > 0 && dist(posOf(g, e), c) <= 1) hit(g, e, dmg, false);
    } else hit(g, chosen, dmg, tw.kind === 'Arcane');
    if (tw.kind === 'Frost') chosen.slowUntil = t + 30;
    tw.ready = t + S.cd;
    g.shots.push({ from: tw.id, to: chosen.id, tick: t });
  }
  if (g.shots.length > 40) g.shots.splice(0, g.shots.length - 40);
  for (const e of g.invaders)
    if (e.hp <= 0 && e.at < g.map.path.length) {
      g.gold += ENEMIES[e.kind].bounty;
      g.kills++;
    }
  g.invaders = g.invaders.filter((e) => e.hp > 0);
  if (g.hp <= 0) {
    g.state = 'DEFEAT';
    g.why = 'A fortaleza caiu.';
  } else if (g.wave >= g.map.waves.length && !g.invaders.length) {
    g.state = 'VICTORY';
    g.why = `Todas as ${g.map.waves.length} ondas repelidas.`;
  }
}

const towerOf = (g: TowersGame, name: string, v: Plain | undefined) => {
  const id = int(name, v, 1, 9999);
  const t = g.towers.find((x) => x.id === id);
  if (!t) throw new ChallengeError(`${name}(): não existe torre ${id}.`);
  return t;
};
const invaderOf = (g: TowersGame, name: string, v: Plain | undefined) => {
  const id = int(name, v, 1, 99999);
  return g.invaders.find((x) => x.id === id) ?? null;
};

export const towersRules: Rules<TowersGame> = {
  kind: 'towers',
  levels: {
    apprentice: MAPS.apprentice.map((m) => ({ label: m.label })),
    expert: MAPS.expert.map((m) => ({ label: m.label })),
    master: MAPS.master.map((m) => ({ label: m.label })),
  },
  create(d, level, _seed, artifact) {
    const map = MAPS[d][level - 1] ?? MAPS[d][0]!;
    const scarce = artifact === 'scarcity_relic';
    return {
      map,
      gold: scarce ? Math.round(map.gold * 0.7) : map.gold,
      hp: map.hp,
      t0: -1,
      now: -1,
      wave: 0,
      invaders: [],
      towers: [],
      nextId: 1,
      kills: 0,
      leaks: 0,
      shots: [],
      state: 'ACTIVE',
      why: '',
      scarce,
    };
  },
  catchUp(g, t) {
    if (g.t0 < 0) {
      // preparação: nada acontece até start_siege(); o cálculo do plano não é punido pelo relógio
      g.now = t;
      return;
    }
    while (g.state === 'ACTIVE' && g.now < t) {
      if (g.now < g.t0 - 1) {
        g.now = Math.min(t, g.t0 - 1);
        continue;
      }
      tick(g);
    }
  },
  due(g) {
    if (g.t0 < 0) return Infinity;
    const relative = Math.max(0, g.now + 1 - g.t0);
    const wave = Math.floor(relative / g.map.interval);
    const offset = Math.ceil((relative % g.map.interval) / 12) * 12;
    const nextWave = offset < (g.map.waves[wave]?.length ?? 0) * 12 ? wave : wave + 1;
    let due =
      nextWave < g.map.waves.length
        ? g.t0 + nextWave * g.map.interval + (nextWave === wave ? offset : 0)
        : Infinity;
    for (const enemy of g.invaders) due = Math.min(due, enemy.next);
    for (const tower of g.towers) {
      if (tower.kind === 'Beacon') continue;
      const range = TOWER_STATS[tower.kind].range + (tower.level >= 3 ? 1 : 0);
      if (g.invaders.some((enemy) => dist(posOf(g, enemy), [tower.x, tower.y]) <= range))
        due = Math.min(due, Math.max(g.now + 1, tower.ready));
    }
    return due;
  },
  status: (g) => g.state,
  score: (g) => g.hp * 100 + g.gold + g.kills * 5,
  reason: (g) => g.why,
  view: (g) => ({
    w: g.map.w,
    h: g.map.h,
    path: g.map.path,
    gold: g.gold,
    hp: g.hp,
    wave: g.wave,
    waves: g.map.waves.length,
    invaders: g.invaders.map((e) => ({ id: e.id, kind: e.kind, hp: e.hp, pos: posOf(g, e) })),
    towers: g.towers,
    shots: g.shots.slice(-10),
  }),
  api: {
    start_siege: {
      arity: [0, 0],
      cost: 'action',
      acts: true,
      fn(g) {
        if (g.t0 >= 0) return false;
        g.t0 = g.now + 1;
        return true;
      },
    },
    is_siege_started: { arity: [0, 0], cost: 'sense', fn: (g) => g.t0 >= 0 },
    get_wave: { arity: [0, 0], cost: 'sense', fn: (g) => g.wave },
    get_wave_count: { arity: [0, 0], cost: 'sense', fn: (g) => g.map.waves.length },
    get_fortress_health: { arity: [0, 0], cost: 'sense', fn: (g) => g.hp },
    get_siege_gold: { arity: [0, 0], cost: 'sense', fn: (g) => g.gold },
    get_path: { arity: [0, 0], cost: 'sense', fn: (g) => g.map.path.map(([x, y]) => tup(x, y)) },
    get_invaders: { arity: [0, 0], cost: 'sense', fn: (g) => g.invaders.map((e) => e.id) },
    get_invader_health: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => invaderOf(g, 'get_invader_health', a[0])?.hp ?? null,
    },
    get_invader_kind: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => invaderOf(g, 'get_invader_kind', a[0])?.kind ?? null,
    },
    get_invader_position: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => {
        const e = invaderOf(g, 'get_invader_position', a[0]);
        return e ? tup(...posOf(g, e)) : null;
      },
    },
    get_invader_distance: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => {
        const e = invaderOf(g, 'get_invader_distance', a[0]);
        return e ? g.map.path.length - 1 - e.at : null;
      },
    },
    get_towers: { arity: [0, 0], cost: 'sense', fn: (g) => g.towers.map((t) => t.id) },
    get_tower_info: {
      arity: [1, 1],
      cost: 'sense',
      fn: (g, a) => {
        const t = towerOf(g, 'get_tower_info', a[0]);
        return tup({ e: ['Tower', t.kind] }, t.x, t.y, t.level);
      },
    },
    get_tower_cost: {
      arity: [1, 1],
      cost: 'sense',
      fn: (_g, a) => {
        const k = a[0];
        if (typeof k !== 'string' || !(TOWERS as readonly string[]).includes(k))
          throw new ChallengeError('get_tower_cost() espera uma torre, como Tower.Arcane.');
        return TOWER_STATS[k as TowerKind].cost;
      },
    },
    build_tower: {
      arity: [3, 3],
      cost: 'action',
      acts: true,
      fn(g, a) {
        const k = a[0];
        if (typeof k !== 'string' || !(TOWERS as readonly string[]).includes(k))
          throw new ChallengeError('build_tower() espera uma torre, como Tower.Arcane.');
        const [x, y] = cellArg('build_tower', a.slice(1), g.map.w, g.map.h);
        if (onPath(g, x, y))
          throw new ChallengeError(`(${x}, ${y}) é parte do caminho: não dá para construir ali.`);
        if (g.towers.some((t) => t.x === x && t.y === y)) return null;
        const S = TOWER_STATS[k as TowerKind];
        if (g.gold < S.cost) return null;
        g.gold -= S.cost;
        const id = g.towers.length ? Math.max(...g.towers.map((t) => t.id)) + 1 : 1;
        g.towers.push({ id, kind: k as TowerKind, x, y, level: 1, ready: g.now + S.cd, target: null });
        return id;
      },
    },
    upgrade_tower: {
      arity: [1, 1],
      cost: 'action',
      acts: true,
      fn(g, a) {
        const t = towerOf(g, 'upgrade_tower', a[0]);
        const price = TOWER_STATS[t.kind].cost * t.level;
        if (t.level >= 3 || g.gold < price) return false;
        g.gold -= price;
        t.level++;
        return true;
      },
    },
    set_tower_target: {
      arity: [2, 2],
      cost: 'sense',
      acts: true,
      fn(g, a) {
        const t = towerOf(g, 'set_tower_target', a[0]);
        const e = a[1] === null ? null : invaderOf(g, 'set_tower_target', a[1]);
        t.target = e?.id ?? null;
        return e !== null;
      },
    },
  },
};
