import { OBJECTIVES, TECHS, bfs, createWorldState } from '@dungeon/engine';
import { Session } from '../runtime/session';

/**
 * Duelo instrumentado contra o Minotauro (07, bloco B). Cenário de referência: labirinto `create_maze(size)` real,
 * aventureiro teleportado (fixture) para uma célula a `gap` passos do Minotauro no caminho do labirinto; o resto é o
 * script Python real rodando no interpretador. Avança tick a tick e registra a linha do tempo de cada golpe anunciado.
 */
export interface Tele {
  /** tick em que o aviso começou (estado TELEGRAPHING) */
  start: number;
  impact: number;
  /** primeiro tick ≥ start em que o interpretador executou uma instrução (fim da ação em andamento) */
  free?: number;
  /** primeiro tick em que o script imprimiu `S` (identificou a ameaça) */
  seen?: number;
  /** tick em que o script pediu a esquiva/defesa (`D`) e se ela foi aceita */
  dodge?: number;
  dodgeOk?: boolean;
  /** recarga da esquiva ativa no início do aviso */
  cdAtStart: boolean;
  hit: boolean;
  dmg: number;
  /** motivo da falha (só quando `hit`) */
  why?: string;
}
export interface DuelResult {
  seed: number;
  win: boolean;
  dead: boolean;
  timeout: boolean;
  ticks: number;
  dealt: number;
  taken: number;
  teles: Tele[];
  potions: number;
  manaUsed: number;
  error?: string;
  objMissing: string[];
  /** distância (passos) do início do duelo e semente do labirinto gerado */
  gap: number;
  mazeSeed: number;
}

const ALL = TECHS.map((t) => t.id);
/** menor reação possível medida: sensor de comportamento (1+2) + comparação + chamada de esquiva (2) */
export const MIN_REACTION = 6;

export function runDuel(
  code: string,
  opts: {
    seed: number;
    size?: number;
    level?: number;
    gear?: string[];
    bag?: Record<string, number>;
    gap?: number;
    maxTicks?: number;
  },
): DuelResult {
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
  // entra pelo próprio código do jogador; a fixture só reposiciona o aventureiro
  s.runCode(`create_maze(${opts.size ?? 7})\nenter_dungeon(Dungeon.Maze)\n`);
  for (let i = 0; i < 2000 && s.runState === 'RUNNING'; i++) s.advance(10);
  const site = w.dunSys.site!;
  const m = site.mino!;
  const d = bfs(site, [m.x, m.y]);
  const gap = opts.gap ?? 3;
  // célula mais próxima de `gap` passos de onde o Minotauro é visível (o duelo começa com ele à vista)
  let best = -1;
  let bd = Infinity;
  for (let k = 0; k < d.length; k++) {
    if (d[k]! <= 0) continue;
    site.hx = k % site.w;
    site.hy = (k / site.w) | 0;
    w.dunSys.look();
    const score = Math.abs(d[k]! - gap) * 1000 + k;
    if (w.dunSys.minoVisible() && score < bd) {
      bd = score;
      best = k;
    }
  }
  site.hx = best % site.w;
  site.hy = (best / site.w) | 0;
  w.dunSys.look();
  const gapReal = d[best]!;
  const bag0 = Object.values(w.state.bag).reduce((a, b) => a + b, 0);
  const hp0 = m.hp;
  const t0 = w.state.tick;
  const dmg0 = w.stats.dunDamage;
  const mana0 = { spent: 0, last: w.state.hero.mana };
  s.runCode(code);
  const teles: Tele[] = [];
  let cur: Tele | null = null;
  let lastStep = s.stepCount;
  let dmgAt: number | undefined;
  // marcadores do script (`print("S")`, `print("D", ok)`): o tick vem do avanço tick a tick, sem sensores extras
  const prints: [string, number][] = [];
  const max = opts.maxTicks ?? 20_000;
  while (
    s.runState === 'RUNNING' &&
    w.state.tick - t0 < max &&
    w.state.dun.active &&
    m.state !== 'DEFEATED'
  ) {
    if (!cur && m.state === 'TELEGRAPHING')
      cur = {
        start: w.state.tick,
        impact: m.impact,
        cdAtStart: (w.state.skills.cd['dodge'] ?? 0) > w.state.tick,
        hit: false,
        dmg: 0,
      };
    dmgAt = w.stats.dunDamage;
    s.advance(1);
    const mana = w.state.hero.mana;
    if (mana < mana0.last) mana0.spent += mana0.last - mana;
    mana0.last = mana;
    for (const l of s.snapshot().logs) if (l.kind === 'print') prints.push([l.text, w.state.tick - 1]);
    if (cur) {
      if (cur.free === undefined && s.stepCount > lastStep) cur.free = w.state.tick - 1;
      if (m.state !== 'TELEGRAPHING' || !w.state.dun.active) {
        cur.dmg = w.stats.dunDamage - (dmgAt ?? 0);
        cur.hit = cur.dmg > 0;
        for (const [p, tk] of prints) {
          const [k, ok] = p.split(' ');
          if (tk < cur.start || tk > cur.impact + 200) continue;
          if (k === 'S' && tk > cur.impact) continue;
          if (k === 'S' && cur.seen === undefined) cur.seen = tk;
          if (k === 'D' && cur.dodge === undefined) cur.dodge = tk;
          if (k === 'O' && cur.dodgeOk === undefined) cur.dodgeOk = ok === 'True';
        }
        if (cur.hit) cur.why = classify(cur);
        teles.push(cur);
        cur = null;
      }
    }
    lastStep = s.stepCount;
  }
  const bag1 = Object.values(w.state.bag).reduce((a, b) => a + b, 0);
  return {
    seed: opts.seed,
    win: m.state === 'DEFEATED',
    dead: w.state.hero.hp <= 0 || !w.state.dun.active,
    timeout: m.state !== 'DEFEATED' && w.state.dun.active !== null && w.state.tick - t0 >= max,
    ticks: w.state.tick - t0,
    gap: gapReal,
    mazeSeed: site.seed,
    dealt: hp0 - m.hp,
    taken: w.stats.dunDamage - dmg0,
    teles,
    potions: bag0 - bag1,
    manaUsed: mana0.spent,
    ...(s.runState === 'ERROR' ? { error: JSON.stringify(s.diagnostics[0]) } : {}),
    objMissing:
      (w.checkObjectivesIfDirty(w.stats),
      OBJECTIVES.filter((o) => o.check(w.stats) && !w.state.objectives.includes(o.id)).map((o) => o.id)),
  };
}

/** Motivo de um golpe recebido, na ordem do contrato temporal. */
export function classify(t: Tele): string {
  if (t.free === undefined || t.free > t.impact) return 'acao_em_andamento';
  if (t.impact - t.free < MIN_REACTION) return 'janela_insuficiente';
  if (t.seen === undefined) return 'nao_observou';
  if (t.dodge === undefined) return t.cdAtStart ? 'cooldown' : 'sem_reacao';
  if (t.dodge > t.impact) return 'reacao_lenta';
  if (!t.dodgeOk) return t.cdAtStart ? 'cooldown' : 'esquiva_recusada';
  return 'posicionamento';
}
