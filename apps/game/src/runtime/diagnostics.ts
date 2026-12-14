import {
  FACILITIES,
  type GameEvent,
  type GuildServicesState,
  type JobState,
  type WorldState,
} from '@dungeon/engine';

/* ============================================================================================
 * Diagnóstico industrial (impl. 10). Só observa World.state.base depois de cada passo do agendador.
 * Resolução: 1 tick (o estado observado vale desde a observação anterior).
 * ========================================================================================== */

export interface SiteUsage {
  id: number;
  type: string;
  name: string;
  /** ticks com pelo menos um lote em cada estado */
  running: number;
  waitingResources: number;
  waitingEnergy: number;
  waitingOutput: number;
  idle: number;
  delivered: number;
  cancelled: number;
  /** lotes prontos ainda no buffer da instalação */
  buffered: number;
}
export interface IndustryReport {
  from: number;
  to: number;
  sites: SiteUsage[];
  coins: { start: number; end: number; bought: number; sold: number; boughtUnits: number; soldUnits: number };
  energyUsed: number;
  /** leitura com evidência, nunca causa presumida */
  findings: string[];
}

const BLOCKED: Partial<Record<JobState, keyof SiteUsage>> = {
  RUNNING: 'running',
  WAITING_RESOURCES: 'waitingResources',
  WAITING_ENERGY: 'waitingEnergy',
  WAITING_OUTPUT: 'waitingOutput',
};

export class IndustryMonitor {
  private last = 0;
  private from = 0;
  private sites = new Map<number, SiteUsage>();
  private coins0 = 0;
  private energy0 = 0;
  /** último registro de comércio já contado (o histórico do mercado é limitado e desliza) */
  private lastTrade: object | undefined;
  private trade = { bought: 0, sold: 0, boughtUnits: 0, soldUnits: 0 };
  private seen = new Map<number, JobState>();

  start(w: WorldState) {
    this.last = this.from = w.tick;
    this.sites.clear();
    this.seen.clear();
    this.coins0 = w.coins;
    this.energy0 = w.base?.energyUsed ?? 0;
    this.lastTrade = w.base?.market?.history.at(-1);
    this.trade = { bought: 0, sold: 0, boughtUnits: 0, soldUnits: 0 };
    this.observe(w);
  }

  private site(id: number, type: string): SiteUsage {
    let s = this.sites.get(id);
    if (!s) {
      s = {
        id,
        type,
        name: FACILITIES[type as keyof typeof FACILITIES]?.name ?? type,
        running: 0,
        waitingResources: 0,
        waitingEnergy: 0,
        waitingOutput: 0,
        idle: 0,
        delivered: 0,
        cancelled: 0,
        buffered: 0,
      };
      this.sites.set(id, s);
    }
    return s;
  }

  /** Chamar depois de cada passo do agendador com o monitor ligado. */
  observe(w: WorldState) {
    const b = w.base;
    const dt = w.tick - this.last;
    this.last = w.tick;
    if (!b) return;
    const h = b.market?.history ?? [];
    let i = h.length;
    while (i > 0 && h[i - 1] !== this.lastTrade) i--;
    for (; i < h.length; i++) {
      const t = h[i]!;
      if (t.side === 'buy') {
        this.trade.bought += t.coins;
        this.trade.boughtUnits += t.count;
      } else {
        this.trade.sold += t.coins;
        this.trade.soldUnits += t.count;
      }
    }
    this.lastTrade = h.at(-1) ?? this.lastTrade;
    const jobs = b.jobs ?? [];
    for (const f of b.facilities) {
      if (f.due) continue;
      const s = this.site(f.id, f.type);
      if (dt > 0) {
        const states = new Set(
          jobs.filter((j) => j.site === f.id).map((j) => this.seen.get(j.id) ?? j.state),
        );
        let busy = false;
        for (const st of states) {
          const key = BLOCKED[st];
          if (key) {
            (s[key] as number) += dt;
            busy = true;
          }
        }
        if (!busy) s.idle += dt;
      }
      s.buffered = jobs.filter((j) => j.site === f.id && j.state === 'READY').length;
    }
    for (const j of jobs) {
      const prev = this.seen.get(j.id);
      if (prev !== j.state) {
        if (j.state === 'COMPLETED')
          this.site(j.site, b.facilities.find((f) => f.id === j.site)?.type ?? '?').delivered++;
        if (j.state === 'CANCELLED')
          this.site(j.site, b.facilities.find((f) => f.id === j.site)?.type ?? '?').cancelled++;
        this.seen.set(j.id, j.state);
      }
    }
  }

  report(w: WorldState): IndustryReport {
    this.observe(w);
    const sites = [...this.sites.values()].map((s) => ({ ...s }));
    const span = Math.max(1, w.tick - this.from);
    const findings: string[] = [];
    for (const s of sites) {
      const pct = (n: number) => Math.round((100 * n) / span);
      if (s.waitingOutput > span * 0.2)
        findings.push(
          `${s.name} #${s.id}: ${pct(s.waitingOutput)}% do tempo com lote pronto sem espaço de saída (backpressure; ${s.buffered} no buffer).`,
        );
      if (s.waitingResources > span * 0.2)
        findings.push(`${s.name} #${s.id}: ${pct(s.waitingResources)}% do tempo esperando materiais.`);
      if (s.waitingEnergy > span * 0.2)
        findings.push(`${s.name} #${s.id}: ${pct(s.waitingEnergy)}% do tempo esperando energia.`);
      if (s.idle > span * 0.8) findings.push(`${s.name} #${s.id}: ociosa em ${pct(s.idle)}% do tempo.`);
    }
    const { bought, sold } = this.trade;
    if (w.coins < this.coins0 && bought > sold)
      findings.push(
        `Saldo caiu ${this.coins0 - w.coins} moedas na janela; compras (${bought}) superam vendas (${sold}). Produzir mais não implica lucro.`,
      );
    return {
      from: this.from,
      to: w.tick,
      sites,
      coins: {
        start: this.coins0,
        end: w.coins,
        bought,
        sold,
        boughtUnits: this.trade.boughtUnits,
        soldUnits: this.trade.soldUnits,
      },
      energyUsed: (w.base?.energyUsed ?? 0) - this.energy0,
      findings,
    };
  }
}

/* ============================================================================================
 * Diagnóstico de concorrência: grafo de espera a partir do estado autoritativo (locks, filas,
 * esperas dos interpretadores). Deadlock só quando há ciclo confirmado.
 * ========================================================================================== */

export interface AgentWait {
  id: number;
  status: string;
  waiting?: 'message' | 'lock';
  label?: string;
  since?: number;
}
export type WaitClass =
  | 'deadlock'
  | 'contenção'
  | 'espera longa'
  | 'espera normal'
  | 'sem produtor'
  | 'falta de recursos'
  | 'falta de energia'
  | 'backpressure';
export interface WaitFinding {
  subject: string;
  kind: WaitClass;
  evidence: string;
}
export interface WaitGraph {
  nodes: {
    id: string;
    kind: 'agent' | 'lock' | 'semaphore' | 'reservation' | 'job';
    label: string;
    cls?: WaitClass;
  }[];
  edges: { from: string; to: string; kind: 'aguarda' | 'pertence a' }[];
  cycles: number[][];
  findings: WaitFinding[];
}

export const LONG_WAIT = 2000;

export function waitGraph(
  services: GuildServicesState | undefined,
  agents: AgentWait[],
  tick: number,
  w?: WorldState,
): WaitGraph {
  const nodes: WaitGraph['nodes'] = agents.map((a) => ({ id: `A${a.id}`, kind: 'agent', label: `#${a.id}` }));
  const edges: WaitGraph['edges'] = [];
  const out = new Map<number, Set<number>>();
  for (const lock of services?.locks ?? []) {
    if (!lock.owners.length && !lock.waiting.length) continue;
    const id = `L:${lock.key}`;
    nodes.push({ id, kind: lock.key.startsWith('L:') ? 'lock' : 'semaphore', label: lock.key.slice(2) });
    for (const o of lock.owners) edges.push({ from: id, to: `A${o.actor}`, kind: 'pertence a' });
    for (const t of lock.waiting) {
      edges.push({ from: `A${t.actor}`, to: id, kind: 'aguarda' });
      const s = out.get(t.actor) ?? new Set<number>();
      for (const o of lock.owners) s.add(o.actor);
      out.set(t.actor, s);
    }
  }
  for (const r of services?.reservations ?? []) {
    if (r.state !== 'ACTIVE' && r.state !== 'PARTIALLY_CONSUMED') continue;
    const id = `R:${r.id}`;
    nodes.push({ id, kind: 'reservation', label: `${r.remaining} ${r.resource}` });
    edges.push({ from: id, to: `A${r.actor}`, kind: 'pertence a' });
  }
  // ciclos simples por DFS (n ≤ 32)
  const cycles: number[][] = [];
  const key = new Set<string>();
  const dfs = (start: number, at: number, path: number[]) => {
    for (const nx of out.get(at) ?? []) {
      if (nx === start) {
        const c = [...path];
        const k = [...c].sort((a, b) => a - b).join(',');
        if (!key.has(k)) {
          key.add(k);
          cycles.push(c);
        }
      } else if (!path.includes(nx) && path.length < 32) dfs(start, nx, [...path, nx]);
    }
  };
  for (const a of out.keys()) dfs(a, a, [a]);
  const inCycle = new Set(cycles.flat());
  const alive = agents.filter((a) => a.status === 'RUNNING' && !a.waiting);
  const findings: WaitFinding[] = [];
  for (const a of agents) {
    if (!a.waiting) continue;
    const waited = a.since === undefined ? 0 : tick - a.since;
    const subject = `Aventureiro #${a.id}`;
    if (a.waiting === 'lock') {
      const lock = services?.locks.find((l) => l.waiting.some((t) => t.actor === a.id));
      if (inCycle.has(a.id))
        findings.push({
          subject,
          kind: 'deadlock',
          evidence: `Ciclo confirmado: ${cycles
            .find((c) => c.includes(a.id))!
            .map((n) => '#' + n)
            .join(' → ')} → #${a.id}.`,
        });
      else if (lock && lock.waiting.length + lock.owners.length > lock.capacity + 1)
        findings.push({
          subject,
          kind: 'contenção',
          evidence: `${lock.waiting.length} na fila de "${lock.key.slice(2)}" com ${lock.owners.length}/${lock.capacity} permissões ocupadas.`,
        });
      else
        findings.push({
          subject,
          kind: waited > LONG_WAIT ? 'espera longa' : 'espera normal',
          evidence: `Aguarda "${a.label ?? lock?.key.slice(2) ?? 'lock'}" há ${waited} ticks; sem ciclo.`,
        });
    } else {
      findings.push(
        alive.length === 0
          ? {
              subject,
              kind: 'sem produtor',
              evidence: 'Espera mensagem, mas nenhum outro aventureiro está executando.',
            }
          : {
              subject,
              kind: waited > LONG_WAIT ? 'espera longa' : 'espera normal',
              evidence: `Aguarda mensagem há ${waited} ticks; ${alive.length} aventureiro(s) ativos podem enviar.`,
            },
      );
    }
  }
  for (const j of w?.base?.jobs ?? []) {
    const label = `Lote #${j.id} (${j.recipe})`;
    if (j.state === 'WAITING_OUTPUT')
      findings.push({
        subject: label,
        kind: 'backpressure',
        evidence: 'Pronto, mas a saída da instalação está cheia.',
      });
    else if (j.state === 'WAITING_RESOURCES')
      findings.push({
        subject: label,
        kind: 'falta de recursos',
        evidence: 'Materiais insuficientes para começar.',
      });
    else if (j.state === 'WAITING_ENERGY')
      findings.push({
        subject: label,
        kind: 'falta de energia',
        evidence: 'Energia insuficiente ou acima do limite.',
      });
  }
  for (const j of w?.base?.jobs ?? [])
    if (j.state.startsWith('WAITING_'))
      nodes.push({ id: `J:${j.id}`, kind: 'job', label: `#${j.id} ${j.recipe}` });
  // classe visual de cada nó vem do achado correspondente (mesma evidência da lista)
  for (const f of findings) {
    const m = /^Aventureiro #(\d+)$/.exec(f.subject) ?? /^Lote #(\d+)/.exec(f.subject);
    const node = m && nodes.find((n) => n.id === (f.subject.startsWith('Lote') ? 'J:' : 'A') + m[1]);
    if (node) node.cls = f.kind;
  }
  return { nodes, edges, cycles, findings };
}

/* ============================================================================================
 * Timeline: buffer circular de eventos (diagnóstico). Nunca guarda eventos de masmorra que
 * revelem o mapa: só os que a interface já mostra no console.
 * ========================================================================================== */

export interface TimelineEvent {
  tick: number;
  seq: number;
  lane: string;
  agent?: number;
  label: string;
}

export const TIMELINE_LIMIT = 5000;

const LANE: Partial<Record<GameEvent['type'], string>> = {
  ENTITY_ATTACKED: 'combate',
  ATTACK_FAILED: 'combate',
  ENEMY_DEFEATED: 'combate',
  MONSTER_DEFEATED: 'combate',
  HERO_HIT: 'combate',
  ENEMY_HIT: 'combate',
  TELEGRAPH: 'combate',
  FOE_DEFEATED: 'combate',
  RESOURCE_COLLECTED: 'ações',
  MOVED: 'ações',
  HERO_MOVED: 'ações',
  SUMMON_STARTED: 'ações',
  ITEM_CRAFTED: 'ações',
  SKILL_CAST: 'ações',
  BASE_CHANGED: 'indústria',
  GUILD_ACTIVITY: 'sincronização',
  OBJECTIVE_COMPLETED: 'objetivos',
  SCRIPT_ERROR: 'erros',
  DUN: 'masmorra',
};

export class Timeline {
  private buf: TimelineEvent[] = [];
  private head = 0;
  private seq = 0;
  dropped = 0;
  constructor(readonly limit = TIMELINE_LIMIT) {}

  push(e: Omit<TimelineEvent, 'seq'>) {
    const ev = { ...e, seq: this.seq++ };
    if (this.buf.length < this.limit) this.buf.push(ev);
    else {
      this.buf[this.head] = ev;
      this.head = (this.head + 1) % this.limit;
      this.dropped++;
    }
  }

  /** Eventos autoritativos já emitidos (copiados em texto curto). */
  ingest(events: readonly GameEvent[]) {
    for (const e of events) {
      const lane = LANE[e.type];
      if (!lane) continue;
      const label =
        e.type === 'GUILD_ACTIVITY'
          ? e.text
          : e.type === 'BASE_CHANGED'
            ? `${e.kind}${e.id !== undefined ? ' #' + e.id : ''}`
            : e.type === 'DUN'
              ? e.kind
              : e.type;
      this.push({ tick: e.tick, lane, label, ...(e.adventurerId ? { agent: e.adventurerId } : {}) });
    }
  }

  private prev = new Map<number, string>();
  /** Transições reais de estado de cada agente (código, espera, lock, mensagem). Só roda com diagnóstico ligado. */
  observeAgents(tick: number, agents: readonly AgentWait[]) {
    for (const a of agents) {
      const key = a.waiting ? `${a.waiting}:${a.label ?? ''}` : a.status;
      const was = this.prev.get(a.id);
      if (was === key) continue;
      this.prev.set(a.id, key);
      if (was === undefined && a.status === 'IDLE') continue;
      if (a.waiting === 'lock')
        this.push({ tick, lane: 'locks', agent: a.id, label: `aguarda ${a.label ?? 'trava'}` });
      else if (a.waiting === 'message')
        this.push({
          tick,
          lane: 'mensagens',
          agent: a.id,
          label: `aguarda mensagem ${a.label ?? ''}`.trim(),
        });
      else if (was?.startsWith('lock:'))
        this.push({ tick, lane: 'locks', agent: a.id, label: 'obteve a trava' });
      else if (was?.startsWith('message:'))
        this.push({ tick, lane: 'mensagens', agent: a.id, label: 'recebeu mensagem' });
      else this.push({ tick, lane: 'código', agent: a.id, label: a.status });
    }
  }

  list(): TimelineEvent[] {
    return [...this.buf.slice(this.head), ...this.buf.slice(0, this.head)];
  }

  /** Agregação por faixa e intervalo para escalas grandes (não desenha milhões de eventos). */
  buckets(from: number, to: number, n: number): { lane: string; counts: number[] }[] {
    const span = Math.max(1, to - from);
    const lanes = new Map<string, number[]>();
    for (const e of this.buf) {
      if (e.tick < from || e.tick > to) continue;
      const row = lanes.get(e.lane) ?? Array<number>(n).fill(0);
      row[Math.min(n - 1, Math.floor(((e.tick - from) / span) * n))]!++;
      lanes.set(e.lane, row);
    }
    return [...lanes].map(([lane, counts]) => ({ lane, counts }));
  }
}
