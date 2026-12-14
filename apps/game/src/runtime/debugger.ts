import {
  ObservationError,
  type FrameView,
  type Probe,
  type RuntimeExecution,
  type RuntimeObserver,
  type ValueNode,
  type WatchExpression,
} from '@dungeon/scripting';
import type { Profiler } from './profiler';

export { codeHash } from '@dungeon/scripting';

export interface BreakpointSpec {
  line: number;
  enabled: boolean;
  condition?: string;
}
export type StepKind = 'into' | 'over' | 'out';
export type PauseReason =
  | { kind: 'breakpoint'; line: number; condition?: string }
  | { kind: 'step'; step: StepKind; line: number }
  | { kind: 'condition-error'; line: number; message: string };

export interface WatchView {
  expr: string;
  value?: ValueNode;
  type?: string;
  error?: string;
}
export interface ScopeTree {
  name: string;
  frame: number;
  vars: { name: string; value: ValueNode; param: boolean; changed: boolean }[];
}
export interface DebugView {
  /** hash da versão em execução (null sem execução) */
  hash: string | null;
  /** hash para o qual os breakpoints foram definidos */
  bpHash: string | null;
  breakpoints: BreakpointSpec[];
  reason: PauseReason | null;
  stack: FrameView[];
  scopes: ScopeTree[];
  watches: WatchView[];
  /** erros de condição de breakpoint (debugger, não do script) */
  errors: string[];
}

export const DEBUG_LIMITS = { breakpoints: 64, watches: 16, conditionBudget: 2000 } as const;

interface CompiledBp extends BreakpointSpec {
  expr?: WatchExpression;
  error?: string;
}

/**
 * Debugger de uma execução. Condições e watches passam pelo observador do runtime
 * (sem chamadas ao jogo, sem funções do jogador, sem mutação) e a parada custa 0 ticks.
 */
export class Debugger {
  private runner: Pick<RuntimeExecution<unknown>, 'stack' | 'setProbe' | 'depth'> | null = null;
  private observer: RuntimeObserver | null = null;
  private bps = new Map<number, CompiledBp>();
  bpHash: string | null = null;
  hash: string | null = null;
  private stepMode: { kind: StepKind; depth: number } | null = null;
  reason: PauseReason | null = null;
  private watches: string[] = [];
  private errors: string[] = [];
  private lastVals = new Map<string, string>();
  private changed = new Set<string>();
  profiler: Profiler | null = null;
  /** a parada mais recente ainda não foi consumida pela sessão */
  hit = false;

  constructor(private readonly parseWatch: (source: string) => WatchExpression) {}

  attach(runner: Debugger['runner'], hash: string | null, observer: RuntimeObserver | null) {
    this.runner = runner;
    this.observer = observer;
    this.hash = hash;
    this.stepMode = null;
    this.reason = null;
    this.hit = false;
    this.lastVals.clear();
    this.changed.clear();
    this.sync();
  }

  /** Só breakpoints da versão em execução valem; os demais esperam o próximo início. */
  private get armed() {
    return this.bps.size > 0 && this.bpHash !== null && this.bpHash === this.hash;
  }

  /** Instala a sonda só quando há algo a observar: sem ferramentas, o runner segue no caminho rápido. */
  sync() {
    const r = this.runner;
    if (!r) return;
    const prof = this.profiler?.on ? this.profiler : null;
    if (!this.armed && !this.stepMode && !prof) return r.setProbe(null);
    const probe: Probe = {
      before: (line, _column, depth) => this.before(line, depth),
    };
    if (prof) {
      probe.enter = (fn) => prof.enter(fn);
      probe.leave = (fn) => prof.leave(fn);
    }
    r.setProbe(probe);
  }

  setBreakpoints(hash: string, list: BreakpointSpec[]) {
    this.bpHash = hash;
    this.bps.clear();
    for (const b of list.slice(0, DEBUG_LIMITS.breakpoints)) {
      if (!Number.isInteger(b.line) || b.line < 1 || b.line > 1000) continue;
      const c: CompiledBp = { line: b.line, enabled: !!b.enabled };
      const cond = typeof b.condition === 'string' ? b.condition.trim() : '';
      if (cond) {
        c.condition = cond.slice(0, 200);
        try {
          c.expr = this.parseWatch(cond);
        } catch (e) {
          c.error = e instanceof Error ? e.message : String(e);
        }
      }
      this.bps.set(b.line, c);
    }
    this.sync();
  }

  setWatches(list: string[]) {
    this.watches = list
      .filter((w) => typeof w === 'string')
      .map((w) => w.slice(0, 1000))
      .slice(0, DEBUG_LIMITS.watches);
  }

  /** Step Into/Over/Out a partir da parada atual. */
  step(kind: StepKind) {
    if (!this.runner) return;
    this.stepMode = { kind, depth: this.runner.depth() };
    this.reason = null;
    this.sync();
  }

  resume() {
    this.stepMode = null;
    this.reason = null;
    this.sync();
  }

  private before(line: number, depth: number): boolean {
    const s = this.stepMode;
    if (s && (s.kind === 'into' || (s.kind === 'over' ? depth <= s.depth : depth < s.depth))) {
      this.stop({ kind: 'step', step: s.kind, line });
      return true;
    }
    if (!this.armed) return false;
    const bp = this.bps.get(line);
    if (!bp?.enabled) return false;
    if (bp.error || bp.expr) {
      let msg = bp.error;
      if (!msg) {
        try {
          if (!this.observer?.condition(bp.expr!, DEBUG_LIMITS.conditionBudget)) return false;
        } catch (e) {
          msg = e instanceof Error ? e.message : String(e);
        }
      }
      if (msg) {
        const text = `Condição do breakpoint da linha ${line} inválida: ${msg}`;
        if (!this.errors.includes(text)) this.errors = [...this.errors, text].slice(-8);
        this.stop({ kind: 'condition-error', line, message: msg });
        return true;
      }
    }
    this.stop({ kind: 'breakpoint', line, ...(bp.condition ? { condition: bp.condition } : {}) });
    return true;
  }

  private stop(reason: PauseReason) {
    this.stepMode = null;
    this.reason = reason;
    this.hit = true;
    this.sync();
  }

  /** Visão para a interface (cópias em texto; nada vivo atravessa o Worker). */
  view(): DebugView {
    const r = this.runner;
    const stack = r ? r.stack() : [];
    const scopes: ScopeTree[] = [];
    if (r) {
      this.changed.clear();
      stack.forEach((f, i) => {
        const vars = this.observer?.frame(i);
        if (!vars) return;
        const params = new Set(f.args.map(([p]) => p));
        const list: ScopeTree['vars'] = [];
        for (const [name, value] of vars) {
          const key = `${i}:${f.fn}:${name}`;
          const prev = this.lastVals.get(key);
          if (prev !== undefined && prev !== value.text) this.changed.add(key);
          this.lastVals.set(key, value.text);
          list.push({ name, value, param: params.has(name), changed: this.changed.has(key) });
        }
        scopes.push({ name: i === 0 ? 'GLOBAL' : `LOCAL: ${f.fn}`, frame: i, vars: list });
      });
    }
    const watches = this.watches.map((expr): WatchView => {
      if (!this.observer) return { expr, error: 'Sem execução ativa.' };
      try {
        const value = this.observer.evaluate(this.parseWatch(expr));
        return { expr, value, type: value.type };
      } catch (e) {
        if (e instanceof ObservationError) return { expr, error: e.message };
        return { expr, error: 'Indisponível.' };
      }
    });
    return {
      hash: this.hash,
      bpHash: this.bpHash,
      breakpoints: [...this.bps.values()].map(({ line, enabled, condition }) => ({
        line,
        enabled,
        ...(condition ? { condition } : {}),
      })),
      reason: this.reason,
      stack,
      scopes,
      watches,
      errors: this.errors,
    };
  }
}
