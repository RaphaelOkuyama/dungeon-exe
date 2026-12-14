import type { RunStats } from '@dungeon/engine';
import { repr, type Value } from '@dungeon/scripting';

/**
 * Profiler de uma execução (impl. 10). Só soma números que o interpretador e o host já produzem:
 * ticks de cada passo, ticks devolvidos por chamadas ao jogo e esperas. Desligado, nada é chamado.
 *
 * - tick de passo = ticks computacionais + ticks de ação (o que a chamada ao jogo devolveu);
 * - inclusivo: o passo conta para cada função distinta da pilha (recursão não conta duas vezes);
 * - exclusivo: só para a função do topo; a soma dos exclusivos é o total (sem dupla contagem).
 */
export interface LineStat {
  line: number;
  instructions: number;
  ticks: number;
  compute: number;
  action: number;
}
export interface FnStat {
  fn: string;
  calls: number;
  inclusive: number;
  exclusive: number;
  instructions: number;
  maxCall: number;
}
export interface ApiStat {
  name: string;
  category: string;
  calls: number;
  ticks: number;
  fails: number;
  /** mesma consulta repetida sem nenhuma ação entre elas */
  repeats: number;
  /** movimento que desfaz o anterior */
  undone: number;
  energy: number;
}
export interface ProfileView {
  hash: string | null;
  instructions: number;
  ticks: number;
  compute: number;
  action: number;
  wait: { message: number; lock: number; other: number };
  lines: LineStat[];
  fns: FnStat[];
  api: ApiStat[];
}

/** Resumo por aventureiro para o profiler da guilda. */
export interface ProfileSummary {
  instructions: number;
  compute: number;
  action: number;
  wait: number;
  blocked: number;
  calls: Record<string, number>;
}

export const PROFILE_LIMITS = { lines: 1000, fns: 200, api: 120 } as const;

const OPPOSITE: Record<string, string> = { North: 'South', South: 'North', East: 'West', West: 'East' };

export function apiCategory(name: string): string {
  if (/^(move|step_toward|dodge|leave|enter_)/.test(name)) return 'movimento';
  if (/^(attack|strike)/.test(name)) return 'ataque';
  if (/^cast|skill/.test(name)) return 'habilidade';
  if (/^collect/.test(name)) return 'coleta';
  if (/summon|prepare_circle|clear_tile|swap|use_catalyst|use_holy/.test(name)) return 'invocação';
  if (/^(craft|upgrade_gear|recycle|enchant|equip|use_item|queue_job|build)/.test(name)) return 'fabricação';
  if (/^(send|receive|broadcast|wait_message|has_message)/.test(name)) return 'mensagens';
  if (/^(lock|unlock|acquire|release|reserve|claim|enqueue|complete_task|fail_task|atomic)/.test(name))
    return 'sincronização';
  if (/^(get_|is_|can_|measure|scan|count_|has_|sense)/.test(name)) return 'sensor';
  return 'outros';
}

export class Profiler {
  on = false;
  hash: string | null = null;
  private lines = new Map<number, LineStat>();
  private fns = new Map<string, FnStat>();
  private api = new Map<string, ApiStat>();
  private calls: { fn: string; at: number }[] = [];
  private stepAction = 0;
  private acc = 0;
  private instructions = 0;
  private compute = 0;
  private action = 0;
  private wait = { message: 0, lock: 0, other: 0 };
  private lastCall = '';

  reset(hash: string | null) {
    this.hash = hash;
    this.lines.clear();
    this.fns.clear();
    this.api.clear();
    this.calls = [];
    this.stepAction = this.acc = this.instructions = this.compute = this.action = 0;
    this.wait = { message: 0, lock: 0, other: 0 };
    this.lastCall = '';
  }

  private fn(name: string): FnStat {
    let s = this.fns.get(name);
    if (!s) {
      if (this.fns.size >= PROFILE_LIMITS.fns)
        return { fn: name, calls: 0, inclusive: 0, exclusive: 0, instructions: 0, maxCall: 0 };
      s = { fn: name, calls: 0, inclusive: 0, exclusive: 0, instructions: 0, maxCall: 0 };
      this.fns.set(name, s);
    }
    return s;
  }

  enter(fn: string) {
    this.fn(fn).calls++;
    this.calls.push({ fn, at: this.acc });
  }
  leave(fn: string) {
    const c = this.calls.pop();
    if (c && c.fn === fn) {
      const s = this.fn(fn);
      s.maxCall = Math.max(s.maxCall, this.acc - c.at);
    }
  }

  /** Antes da chamada ao jogo: devolve o que comparar depois. */
  apiBefore(stats: RunStats) {
    return { bad: stats.invalidAttacks + stats.invalidCollects, energy: stats.energySpent };
  }
  apiAfter(
    name: string,
    args: Value[],
    ticks: number,
    failed: boolean,
    before: { bad: number; energy: number },
    stats: RunStats,
  ) {
    let s = this.api.get(name);
    if (!s) {
      if (this.api.size >= PROFILE_LIMITS.api) return;
      s = {
        name,
        category: apiCategory(name),
        calls: 0,
        ticks: 0,
        fails: 0,
        repeats: 0,
        undone: 0,
        energy: 0,
      };
      this.api.set(name, s);
    }
    s.calls++;
    s.ticks += ticks;
    if (failed || stats.invalidAttacks + stats.invalidCollects > before.bad) s.fails++;
    s.energy += Math.max(0, stats.energySpent - before.energy);
    const key = name + '(' + args.map((a) => repr(a, { n: 40 })).join(',') + ')';
    if (s.category === 'sensor' && key === this.lastCall) s.repeats++;
    if (name === 'move' && this.lastCall.startsWith('move(')) {
      const prev = /(North|South|East|West)/.exec(this.lastCall)?.[1];
      const cur = /(North|South|East|West)/.exec(key)?.[1];
      if (prev && cur && OPPOSITE[prev] === cur) s.undone++;
    }
    this.lastCall = key;
    this.stepAction += ticks;
  }

  /** Um passo do interpretador terminou: atribui seus ticks à linha e às funções da pilha. */
  step(line: number, ticks: number, names: string[]) {
    const action = Math.min(this.stepAction, ticks);
    this.stepAction = 0;
    const compute = ticks - action;
    this.acc += ticks;
    this.instructions++;
    this.compute += compute;
    this.action += action;
    let l = this.lines.get(line);
    if (!l && this.lines.size < PROFILE_LIMITS.lines) {
      l = { line, instructions: 0, ticks: 0, compute: 0, action: 0 };
      this.lines.set(line, l);
    }
    if (l) {
      l.instructions++;
      l.ticks += ticks;
      l.compute += compute;
      l.action += action;
    }
    const topName = names[names.length - 1] ?? '<módulo>';
    const top = this.fn(topName);
    top.exclusive += ticks;
    top.instructions++;
    const seen = new Set<string>();
    for (const n of names) {
      if (seen.has(n)) continue;
      seen.add(n);
      this.fn(n).inclusive += ticks;
    }
  }

  waited(kind: 'message' | 'lock' | undefined, ticks: number) {
    if (ticks <= 0) return;
    this.wait[kind ?? 'other'] += ticks;
  }

  summary(): ProfileSummary {
    const calls: Record<string, number> = {};
    for (const a of this.api.values()) calls[a.category] = (calls[a.category] ?? 0) + a.calls;
    return {
      instructions: this.instructions,
      compute: this.compute,
      action: this.action,
      wait: this.wait.message + this.wait.lock + this.wait.other,
      blocked: this.wait.message + this.wait.lock,
      calls,
    };
  }

  view(): ProfileView {
    return {
      hash: this.hash,
      instructions: this.instructions,
      ticks: this.compute + this.action,
      compute: this.compute,
      action: this.action,
      wait: { ...this.wait },
      lines: [...this.lines.values()].map((l) => ({ ...l })),
      fns: [...this.fns.values()].map((f) => ({ ...f })),
      api: [...this.api.values()].map((a) => ({ ...a })),
    };
  }
}
