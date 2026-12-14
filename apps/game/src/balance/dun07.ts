import {
  OBJECTIVES,
  TECHS,
  createWorldState,
  moveCost,
  siteProgress,
  terrAt,
  DIR4,
  type DunSite,
} from '@dungeon/engine';
import { Session } from '../runtime/session';

export interface DunResult {
  biome: string;
  seed: number;
  /** concluiu a expedição (saiu pela saída / voltou com o tesouro) */
  done: boolean;
  state: string;
  error?: string;
  ticks: number;
  moves: number;
  invalid: number;
  revisits: number;
  senses: number;
  cost: number;
  damage: number;
  /** % de células descobertas (métrica do motor) */
  progress: number;
  defeated: boolean;
  instructions: number;
  ancient: number;
  evadable: boolean;
  ms: number;
  /** fase 2 (E–G): ticks, custo de terreno, passos e expansões do planejador do script */
  p2?: { ticks: number; cost: number; real: number; moves: number; exp: number };
  /** custo ótimo da fase 2 (oráculo do motor, mesmo mapa conhecido pelo script) */
  oracle?: number;
  /** objetivos cuja condição vale no fim mas não foram concedidos (deve ser vazio: gating de `rpgTouch`) */
  objMissing: string[];
  /** diagnóstico de falhas */
  diag: {
    trapHits: number;
    lava: number;
    minoKilled: boolean;
    minoHits: number;
    keyDoors: number;
    exitSeen: boolean;
    chest: boolean;
    limit: boolean;
    potions: number;
    manaSpent: number;
  };
  /** últimas linhas impressas (só com DBG, para diagnóstico) */
  prints?: string[];
}
const ALL = TECHS.map((t) => t.id);

/** Roda um programa Python numa masmorra. Cenário semeado (todos os conhecimentos, nível 8, essência para labirintos). */
export function runDungeon(
  code: string,
  opts: {
    seed: number;
    biome: string;
    maxTicks?: number;
    level?: number;
    gear?: string[];
    bag?: Record<string, number>;
  },
): DunResult {
  const st = createWorldState(opts.seed);
  st.techs = ALL;
  st.introDone = true;
  st.level = opts.level ?? 8;
  st.essence = 200;
  st.bag = { ...(opts.bag ?? {}) };
  const s = new Session(st);
  const w = s.world;
  for (const spec of opts.gear ?? []) {
    const [def, lv] = spec.split(':');
    const uid = w.grantItem(def!);
    const inst = w.item(uid);
    if (inst) inst.level = Number(lv ?? 0);
    w.equip(uid);
  }
  w.state.hero.hp = w.stat('maxHealth');
  w.state.hero.mana = w.stat('maxMana');
  const t0 = w.state.tick;
  const st0 = {
    trap: w.stats.dunTrapHits,
    lava: w.stats.dunLava,
    mk: w.stats.minoKills,
    mh: w.stats.minoHits,
    kd: w.stats.dunKeyDoors,
    bag: Object.values(w.state.bag).reduce((a, b) => a + b, 0),
  };
  let manaLast = w.state.hero.mana;
  let manaSpent = 0;
  const a0 = w.state.ancient;
  const d0 = w.stats.heroDefeats;
  const ms0 = performance.now();
  s.runCode(code);
  // avança em blocos para capturar o custo real de terreno no início da fase 2 (marcador P2 do script)
  const id0 = opts.biome === 'Maze' ? 'maze' : opts.biome.toLowerCase();
  let cost2: number | undefined;
  const all: string[] = [];
  for (let left = opts.maxTicks ?? 400_000; left > 0 && s.runState === 'RUNNING'; left -= 50) {
    s.advance(Math.min(50, left));
    if (w.state.hero.mana < manaLast) manaSpent += manaLast - w.state.hero.mana;
    manaLast = w.state.hero.mana;
    if (cost2 === undefined) {
      const logs = s.snapshot().logs;
      for (const l of logs) if (l.kind === 'print') all.push(l.text);
      if (all.some((t) => t.startsWith('P2 '))) cost2 = w.state.dun.sites[id0]?.run.cost ?? 0;
    }
  }
  const ms = performance.now() - ms0;
  const id = opts.biome === 'Maze' ? 'maze' : opts.biome.toLowerCase();
  const site = w.state.dun.sites[id] as DunSite | undefined;
  for (const l of s.snapshot().logs) if (l.kind === 'print') all.push(l.text);
  const prints = [...new Set(all)];
  const p2s = prints.find((p) => p.startsWith('P2 '));
  const end = prints.find((p) => p.startsWith('END '));
  let p2: DunResult['p2'];
  let oracle: number | undefined;
  if (p2s && end) {
    const [, t0p, fx, fy, gx, gy] = p2s.split(' ').map(Number);
    const [, t1, c, m, e] = end.split(' ').map(Number);
    p2 = { ticks: t1! - t0p!, cost: c!, real: (site?.run.cost ?? 0) - (cost2 ?? 0), moves: m!, exp: e! };
    if (site) {
      // oráculo: mesmo destino, só células descobertas e transitáveis (sem lava) — limite inferior do custo
      const cells = new Set<number>();
      for (let k = 0; k < site.terr.length; k++) {
        const t = terrAt(site, k % site.w, Math.floor(k / site.w));
        if (site.disc[k] === '1' && t !== 'wall' && t !== 'lava') cells.add(k);
      }
      oracle = oracleCost(site, cells, [fx!, fy!], [gx!, gy!], (t) => w.scale(moveCost(t)));
    }
  }
  const bad = s.runState === 'ERROR' ? JSON.stringify(s.diagnostics[0]) : undefined;
  return {
    biome: opts.biome,
    seed: opts.seed,
    done: (site?.completed ?? 0) > 0,
    state: s.runState,
    ...(bad ? { error: bad } : {}),
    ticks: w.state.tick - t0,
    moves: site?.run.moves ?? 0,
    invalid: site?.run.invalid ?? 0,
    revisits: site?.run.revisits ?? 0,
    senses: site?.run.senses ?? 0,
    cost: site?.run.cost ?? 0,
    damage: site?.run.damage ?? 0,
    progress: site ? siteProgress(site) : 0,
    defeated: w.stats.heroDefeats > d0,
    instructions: s.stepCount,
    ancient: w.state.ancient - a0,
    evadable: !!site?.mino?.home,
    ms: Math.round(ms),
    diag: {
      trapHits: w.stats.dunTrapHits - st0.trap,
      lava: w.stats.dunLava - st0.lava,
      minoKilled: w.stats.minoKills > st0.mk,
      minoHits: w.stats.minoHits - st0.mh,
      keyDoors: w.stats.dunKeyDoors - st0.kd,
      exitSeen: !!site && site.objs.some((o) => o.kind === 'exit' && site.disc[o.y * site.w + o.x] === '1'),
      chest: !!site && site.objs.some((o) => o.kind === 'chest' && o.s === 1),
      limit: s.runState === 'RUNNING',
      potions: st0.bag - Object.values(w.state.bag).reduce((a, b) => a + b, 0),
      manaSpent,
    },
    ...(process.env['DBG']
      ? {
          prints: [
            ...prints.slice(-60),
            'OBJS ' +
              (site?.objs
                .map(
                  (o) =>
                    `${o.id}:${o.kind}:${o.sub ?? ''}:${o.s}:${o.x},${o.y}:${site.disc[o.y * site.w + o.x]}:${JSON.stringify(o.p)}`,
                )
                .join(' ') ?? ''),
            'KEYS ' + JSON.stringify(site?.keys) + ' HERO ' + site?.hx + ',' + site?.hy,
          ],
        }
      : {}),
    objMissing:
      (w.checkObjectivesIfDirty(w.stats),
      OBJECTIVES.filter((o) => o.check(w.stats) && !w.state.objectives.includes(o.id)).map((o) => o.id)),
    ...(p2 ? { p2 } : {}),
    ...(oracle !== undefined && Number.isFinite(oracle) ? { oracle } : {}),
  };
}

/**
 * Oráculo interno (não exposto ao jogador): Dijkstra sobre as células `cells` com custo de entrada `moveCost`.
 * Ignora portais e escorregões no gelo (as estratégias E–G também os ignoram no planejamento).
 */
export function oracleCost(
  site: DunSite,
  cells: Set<number>,
  from: [number, number],
  to: [number, number],
  cost: (t: ReturnType<typeof terrAt>) => number = moveCost,
): number {
  const W = site.w;
  const dist = new Map<number, number>([[from[1] * W + from[0], 0]]);
  const open: [number, number][] = [[0, from[1] * W + from[0]]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [g, k] = open.shift()!;
    if (g > (dist.get(k) ?? Infinity)) continue;
    if (k === to[1] * W + to[0]) return g;
    const x = k % W;
    const y = Math.floor(k / W);
    for (const [dx, dy] of DIR4) {
      const nk = (y + dy) * W + x + dx;
      if (!cells.has(nk)) continue;
      const ng = g + cost(terrAt(site, x + dx, y + dy));
      if (ng < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, ng);
        open.push([ng, nk]);
      }
    }
  }
  return Infinity;
}

/** Classe da falha de uma expedição não concluída (ordem: erro, limite, derrota, objetivo). */
export function failReason(r: DunResult): string {
  if (r.done) return 'concluida';
  if (r.error) return 'erro_interpretador';
  if (r.diag.limit) return 'limite_ticks';
  if (r.defeated) {
    if (r.biome === 'Maze' && r.diag.minoHits >= 0 && r.diag.trapHits === 0 && r.diag.lava === 0)
      return 'combate';
    return r.diag.lava > 0 && r.diag.trapHits === 0 ? 'lava' : 'armadilhas';
  }
  if (r.biome === 'Maze') return r.diag.chest ? 'navegacao' : 'objetivo_nao_encontrado';
  if (r.biome === 'Crypt' && r.diag.keyDoors === 0) return 'portas';
  if (!r.diag.exitSeen) return 'objetivo_nao_encontrado';
  return 'navegacao';
}
