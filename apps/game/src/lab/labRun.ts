import { CONFIG, FACILITIES, TECHS, createWorldState, type WorldState } from '@dungeon/engine';
import {
  describeValue,
  repr,
  truthy,
  eq,
  typeName,
  type HostReply,
  type Value,
  type ValueNode,
  assertLanguage,
  LEGACY_LANGUAGE,
  isAvailableLanguage,
  runtimeFor,
  type AvailableLanguage,
  type LanguageId,
} from '@dungeon/scripting';
import { HostError } from '@dungeon/scripting';
import { GuildSession } from '../runtime/guildSession';
import { codeHash, type BreakpointSpec } from '../runtime/debugger';
import { waitGraph } from '../runtime/diagnostics';
import type { LabHost, LAB_FUNCTIONS } from '../runtime/session';
import { LAB_LIMITS } from './scenarios';

/** Versão do formato de replay e assinatura das regras que precisam ser iguais para reproduzir. */
export const REPLAY_FORMAT = 1;
export const ENGINE_TAG = `impl10:${codeHash(
  JSON.stringify([CONFIG, TECHS.map((t) => [t.id, t.unlocksFunctions, t.unlocksSyntax]), FACILITIES, 12]),
)}`;

export interface AssertRecord {
  name: string;
  ok: boolean;
  expected?: string;
  actual?: string;
  tick: number;
  agent: number;
}
export interface TraceEntry {
  tick: number;
  agent: number;
  name: string;
  value: ValueNode;
}
export const TRACE_LIMIT = 2000;

export type LabCommand =
  | { kind: 'run'; agent: number; code: string; language?: LanguageId }
  | { kind: 'stop'; agent: number }
  | { kind: 'pause'; agent: number }
  | { kind: 'resume'; agent: number }
  | { kind: 'breakpoints'; agent: number; hash: string; list: BreakpointSpec[] }
  | { kind: 'world-pause'; paused: boolean };
export type TimedCommand = LabCommand & { tick: number; pulses: number; seq: number };

export interface Checkpoint {
  tick: number;
  pulses: number;
  hash: string;
  parts: Record<string, string>;
}
export interface Replay {
  format: number;
  engine: string;
  language?: AvailableLanguage;
  runtimeVersion?: string;
  costModel?: string;
  createdTick: number;
  initial: WorldState;
  params: Record<string, number>;
  commands: TimedCommand[];
  checkpoints: Checkpoint[];
  end: { tick: number; pulses: number };
}

export const REPLAY_LIMITS = { commands: 2000, checkpoints: 400, bytes: 8_000_000 } as const;

/** Hash canônico por parte do estado (as partes nomeiam a categoria de uma divergência). */
export function stateHash(state: WorldState): { hash: string; parts: Record<string, string> } {
  const parts: Record<string, string> = {};
  for (const [k, v] of Object.entries(state)) parts[k] = codeHash(JSON.stringify(v) ?? 'u');
  return { hash: codeHash(JSON.stringify(parts)), parts };
}

const r = (v: Value) => repr(v, { n: 120 });

/**
 * Uma execução do laboratório: mundo e agendador próprios (o mesmo GuildSession da campanha),
 * clone profundo do estado inicial, funções de laboratório ligadas. Nada aqui toca a campanha.
 */
export class LabRun {
  readonly guild: GuildSession;
  readonly initial: WorldState;
  readonly commands: TimedCommand[] = [];
  readonly checkpoints: Checkpoint[] = [];
  readonly asserts: AssertRecord[] = [];
  readonly trace: TraceEntry[] = [];
  traceDropped = 0;
  cancelled = false;
  private seq = 0;
  private params: Record<string, number>;
  /** falha de asserção pendente, por aventureiro (para classificar FAILED x ERROR) */
  readonly failed = new Set<number>();

  constructor(
    state: WorldState,
    params: Record<string, number> = {},
    language: AvailableLanguage = LEGACY_LANGUAGE,
  ) {
    runtimeFor(language);
    this.initial = structuredClone(state);
    this.params = { ...params };
    this.guild = new GuildSession(structuredClone(state), 'Laboratório', language);
    const lab: LabHost = { call: (name, args) => this.labCall(name, args) };
    this.guild.setLab(lab);
  }

  get world() {
    return this.guild.world;
  }
  get tick() {
    return this.world.state.tick;
  }

  private labCall(name: (typeof LAB_FUNCTIONS)[number], args: Value[]): HostReply {
    const agent = this.world.adventurerId;
    const need = (n: number) => {
      if (args.length !== n)
        throw new HostError(`${name}() espera ${n} argumento(s), recebeu ${args.length}.`);
    };
    const record = (ok: boolean, extra: Partial<AssertRecord> = {}) => {
      if (this.asserts.length < 5000) this.asserts.push({ name, ok, tick: this.tick, agent, ...extra });
      if (!ok) {
        this.failed.add(agent);
        throw new HostError(
          `${name} falhou${extra.expected !== undefined ? `: esperado ${extra.expected}, recebido ${extra.actual}` : ''}.`,
        );
      }
      return { value: null, ticks: 1 };
    };
    switch (name) {
      case 'assert_equal':
        need(2);
        return record(eq(args[0]!, args[1]!), { actual: r(args[0]!), expected: r(args[1]!) });
      case 'assert_not_equal':
        need(2);
        return record(!eq(args[0]!, args[1]!), {
          actual: r(args[0]!),
          expected: `diferente de ${r(args[1]!)}`,
        });
      case 'assert_true':
        need(1);
        return record(truthy(args[0]!), { actual: r(args[0]!), expected: 'verdadeiro' });
      case 'assert_false':
        need(1);
        return record(!truthy(args[0]!), { actual: r(args[0]!), expected: 'falso' });
      case 'lab_param': {
        need(1);
        const k = args[0];
        if (typeof k !== 'string') throw new HostError('lab_param() recebe o nome do parâmetro como texto.');
        return { value: this.params[k] ?? null, ticks: 1 };
      }
      case 'trace_value': {
        need(2);
        if (typeof args[0] !== 'string')
          throw new HostError('trace_value() recebe um nome (texto) e um valor.');
        if (this.trace.length < TRACE_LIMIT)
          this.trace.push({
            tick: this.tick,
            agent,
            name: args[0].slice(0, 40),
            value: describeValue(args[1]!),
          });
        else this.traceDropped++;
        return { value: null, ticks: 1 };
      }
    }
  }

  /** Aplica (e registra) um comando externo no ponto atual (tick + instruções despachadas). */
  command(c: LabCommand) {
    if (this.commands.length >= REPLAY_LIMITS.commands)
      throw new Error('Limite de comandos do registro atingido.');
    if (c.kind === 'run') {
      assertLanguage(this.guild.language, c.language === undefined ? this.guild.language : c.language);
      c = { ...c, language: this.guild.language };
    }
    this.commands.push({ ...c, tick: this.tick, pulses: this.guild.pulses, seq: this.seq++ });
    apply(this.guild, c);
  }

  checkpoint(): Checkpoint {
    const cp = { tick: this.tick, pulses: this.guild.pulses, ...stateHash(this.world.state) };
    if (this.checkpoints.length < REPLAY_LIMITS.checkpoints) this.checkpoints.push(cp);
    return cp;
  }

  /** Há algo que ainda pode andar? */
  get active() {
    return this.guild.active;
  }

  instructions() {
    return this.guild.members.reduce((n, m) => n + m.session.executionMetrics.instructions, 0);
  }

  /** Avança até `until` ticks (ou parar), com checkpoints a cada `every` ticks. */
  runTo(until: number, every = 0, maxInstructions: number = LAB_LIMITS.instructions) {
    let next = every ? Math.ceil((this.tick + 1) / every) * every : Infinity;
    while (this.tick < until && this.active && !this.cancelled && this.instructions() < maxInstructions) {
      const target = Math.min(until, next, this.tick + 5000);
      const before = this.tick;
      this.guild.advance(target - this.tick);
      if (this.tick === next) {
        this.checkpoint();
        next += every;
      }
      if (this.tick === before) break; // parado (depurador/busca) ou nada a fazer
    }
  }

  replay(): Replay {
    const runtime = runtimeFor(this.guild.language);
    return {
      format: REPLAY_FORMAT,
      engine: ENGINE_TAG,
      language: this.guild.language,
      runtimeVersion: runtime.semanticVersion,
      costModel: runtime.costModel,
      createdTick: this.initial.tick,
      initial: this.initial,
      params: this.params,
      commands: [...this.commands],
      checkpoints: [...this.checkpoints],
      end: { tick: this.tick, pulses: this.guild.pulses },
    };
  }
}

function apply(g: GuildSession, c: LabCommand) {
  switch (c.kind) {
    case 'run':
      if (c.code.length > 20_000) return;
      if (g.execution(c.agent)?.runState === 'PAUSED') g.resume(c.agent);
      else g.run(c.agent, c.code, c.language);
      return;
    case 'stop':
      return g.stop(c.agent);
    case 'pause':
      return g.pause(c.agent);
    case 'resume':
      return g.resume(c.agent);
    case 'breakpoints':
      return g.setBreakpoints(c.agent, c.hash, c.list);
    case 'world-pause':
      g.paused = c.paused;
      return;
  }
}

/* ----------------------------- reprodução ----------------------------- */

export type ReplayCheck =
  | { ok: true; checked: number; ticks: number }
  | {
      ok: false;
      reason: 'incompatível' | 'inválido' | 'divergência';
      message: string;
      tick?: number;
      checkpoint?: number;
      categories?: string[];
      expected?: string;
      obtained?: string;
    };

/** Validação estrutural de um replay importado (dados, nunca código executado ao importar). */
export function validReplay(x: unknown): x is Replay {
  if (!x || typeof x !== 'object') return false;
  const p = x as Partial<Replay>;
  const initial = p.initial?.tick;
  const end = p.end;
  const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
  if (
    !natural(initial) ||
    !natural(end?.tick) ||
    !natural(end.pulses) ||
    end.tick < initial ||
    end.tick - initial > LAB_LIMITS.ticks + 5_000 ||
    end.pulses > 4 * LAB_LIMITS.instructions
  )
    return false;
  const point = (item: { tick: number; pulses: number }) =>
    natural(item.tick) &&
    item.tick >= initial &&
    item.tick <= end.tick &&
    natural(item.pulses) &&
    item.pulses <= end.pulses;
  return (
    p.format === REPLAY_FORMAT &&
    typeof p.engine === 'string' &&
    (p.language === undefined || isAvailableLanguage(p.language)) &&
    (p.runtimeVersion === undefined || typeof p.runtimeVersion === 'string') &&
    (p.costModel === undefined || typeof p.costModel === 'string') &&
    !!p.initial &&
    typeof p.initial === 'object' &&
    Array.isArray(p.commands) &&
    p.commands.length <= REPLAY_LIMITS.commands &&
    p.commands.every(
      (c) =>
        c &&
        point(c) &&
        natural(c.seq) &&
        ['run', 'stop', 'pause', 'resume', 'breakpoints', 'world-pause'].includes(c.kind) &&
        (c.kind !== 'run' ||
          (typeof c.code === 'string' &&
            c.code.length <= 20_000 &&
            (c.language === undefined || c.language === (p.language ?? LEGACY_LANGUAGE)))) &&
        (!('agent' in c) || (Number.isInteger(c.agent) && c.agent >= 1 && c.agent <= LAB_LIMITS.agents)),
    ) &&
    Array.isArray(p.checkpoints) &&
    p.checkpoints.length <= REPLAY_LIMITS.checkpoints &&
    p.checkpoints.every(
      (checkpoint) =>
        checkpoint &&
        point(checkpoint) &&
        typeof checkpoint.hash === 'string' &&
        !!checkpoint.parts &&
        typeof checkpoint.parts === 'object',
    )
  );
}

/**
 * Reexecuta pelo motor real: mesmo estado inicial, mesmos comandos no mesmo (tick, instruções).
 * Para no primeiro checkpoint divergente e diz em que parte do estado.
 * `stop` opcional: parar logo depois de N instruções despachadas (busca temporal).
 */
export function replayRun(
  rec: Replay,
  opts: { stopAt?: { pulses?: number; tick?: number }; verify?: boolean } = {},
): { run: LabRun; check: ReplayCheck } {
  if (!validReplay(rec))
    return {
      run: new LabRun(createWorldState(1)),
      check: { ok: false, reason: 'incompatível', message: 'Estrutura ou linguagem de replay incompatível.' },
    };
  const run = new LabRun(rec.initial, rec.params, rec.language ?? LEGACY_LANGUAGE);
  const runtime = runtimeFor(run.guild.language);
  if (
    (rec.runtimeVersion !== undefined && rec.runtimeVersion !== runtime.semanticVersion) ||
    (rec.costModel !== undefined && rec.costModel !== runtime.costModel)
  )
    return {
      run,
      check: {
        ok: false,
        reason: 'incompatível',
        message: 'Linguagem, versão do runtime ou modelo de custos incompatível.',
      },
    };
  if (rec.engine !== ENGINE_TAG)
    return {
      run,
      check: {
        ok: false,
        reason: 'incompatível',
        message: `Registro feito com outras regras (${rec.engine}); a versão atual é ${ENGINE_TAG}. O arquivo foi preservado, mas a reprodução não seria fiel.`,
      },
    };
  const g = run.guild;
  const stopP = opts.stopAt?.pulses;
  const stopT = opts.stopAt?.tick ?? rec.end.tick;
  if (stopP !== undefined) g.stopAfter = stopP;
  const cps = rec.checkpoints.filter((c) => c.tick <= stopT);
  let ci = 0;
  let checked = 0;
  const verify = (): ReplayCheck | null => {
    while (ci < cps.length && cps[ci]!.tick === run.tick && cps[ci]!.pulses === g.pulses) {
      const want = cps[ci]!;
      const got = stateHash(run.world.state);
      if (got.hash !== want.hash) {
        const categories = Object.keys({ ...want.parts, ...got.parts }).filter(
          (k) => want.parts[k] !== got.parts[k],
        );
        return {
          ok: false,
          reason: 'divergência',
          message: `Estado diferente no checkpoint ${ci + 1} (tick ${want.tick}).`,
          tick: want.tick,
          checkpoint: ci + 1,
          categories,
          expected: want.hash,
          obtained: got.hash,
        };
      }
      ci++;
      checked++;
    }
    return null;
  };
  let k = 0;
  const reached = () => stopP !== undefined && g.pulses >= stopP;
  for (let guard = 0; guard < 1_000_000; guard++) {
    if (reached()) break;
    const cmd = rec.commands[k];
    const cp = cps[ci];
    if (cmd && cmd.tick === run.tick && cmd.pulses === g.pulses) {
      apply(g, cmd);
      run.commands.push(cmd);
      k++;
      continue;
    }
    const bad = opts.verify === false ? null : verify();
    if (bad) return { run, check: bad };
    const target = Math.min(cmd?.tick ?? Infinity, cp?.tick ?? Infinity, stopT);
    if (run.tick >= stopT && !cmd) break;
    if (target <= run.tick) {
      // comando/checkpoint no meio de uma rodada (parada do depurador): avança até a parada reproduzir
      const before = g.pulses;
      g.advance(1);
      if (g.pulses === before && run.tick === target && !reached()) {
        if (cmd && cmd.tick === run.tick)
          return {
            run,
            check: {
              ok: false,
              reason: 'divergência',
              message: `O comando ${cmd.seq + 1} (${cmd.kind}) não pôde ser reaplicado no mesmo ponto (tick ${cmd.tick}).`,
              tick: cmd.tick,
            },
          };
        break;
      }
      continue;
    }
    const before = run.tick;
    g.advance(Math.min(target - run.tick, 5000));
    if (run.tick === before && !reached()) {
      // mundo parado (nada ativo): só comandos podem destravar
      if (cmd && cmd.tick > run.tick)
        return {
          run,
          check: {
            ok: false,
            reason: 'divergência',
            message: `A execução parou no tick ${run.tick}, antes do comando ${cmd.seq + 1} (tick ${cmd.tick}).`,
            tick: run.tick,
          },
        };
      break;
    }
  }
  const bad = opts.verify === false ? null : verify();
  if (bad) return { run, check: bad };
  if (
    stopP === undefined &&
    opts.stopAt?.tick === undefined &&
    (run.tick !== rec.end.tick || g.pulses !== rec.end.pulses)
  )
    return {
      run,
      check: {
        ok: false,
        reason: 'divergência',
        message: `Terminou em (tick ${run.tick}, ${g.pulses} instruções); o original terminou em (tick ${rec.end.tick}, ${rec.end.pulses}).`,
        tick: run.tick,
      },
    };
  return { run, check: { ok: true, checked, ticks: run.tick } };
}

/* ----------------------------- métricas ----------------------------- */

/** Métricas autoritativas (somente leitura) para asserções de integração e benchmarks. */
export const METRICS: Record<string, { label: string; unit: string; read: (r: LabRun) => number }> = {
  dungeonClears: {
    label: 'Expedições concluídas',
    unit: 'expedições',
    read: (r) => r.guild.members.reduce((n, m) => n + m.session.stats.dunClears, 0),
  },
  challengeScore: {
    label: 'Pontuação do desafio',
    unit: 'pontos',
    read: (r) => r.world.chal.view(1)?.score ?? r.world.state.chal?.history.at(-1)?.score ?? 0,
  },
  challengeWins: {
    label: 'Vitórias no desafio',
    unit: 'vitórias',
    read: (r) => r.world.state.chal?.history.filter((attempt) => attempt.status === 'COMPLETED').length ?? 0,
  },
  ticks: { label: 'Ticks simulados', unit: 'ticks', read: (r) => r.tick - r.initial.tick },
  instructions: { label: 'Instruções', unit: 'instruções', read: (r) => r.instructions() },
  coins: { label: 'Moedas (saldo)', unit: 'moedas', read: (r) => r.world.state.coins },
  coinsGained: { label: 'Moedas ganhas', unit: 'moedas', read: (r) => r.world.state.coins - r.initial.coins },
  jelly: { label: 'Gelatina', unit: 'unidades', read: (r) => r.world.state.jelly },
  jellyGained: {
    label: 'Gelatina ganha',
    unit: 'unidades',
    read: (r) => r.world.state.jelly - r.initial.jelly,
  },
  bones: { label: 'Ossos', unit: 'unidades', read: (r) => r.world.state.bones },
  crystals: { label: 'Cristais', unit: 'unidades', read: (r) => r.world.state.crystals },
  energy: { label: 'Energia', unit: 'unidades', read: (r) => r.world.state.energy },
  kills: { label: 'Abates', unit: 'abates', read: (r) => sumStat(r, 'kills') },
  moves: { label: 'Movimentos', unit: 'movimentos', read: (r) => sumStat(r, 'moves') },
  emptyAttacks: { label: 'Ataques no vazio', unit: 'ataques', read: (r) => sumStat(r, 'invalidAttacks') },
  hp: { label: 'Vida do herói', unit: 'pontos', read: (r) => r.world.state.hero.hp },
  errors: {
    label: 'Execuções com erro',
    unit: 'aventureiros',
    read: (r) => r.guild.members.filter((m) => m.session.runState === 'ERROR').length,
  },
  delivered: {
    label: 'Lotes entregues',
    unit: 'lotes',
    read: (r) => (r.world.state.base?.jobs ?? []).filter((j) => j.state === 'COMPLETED').length,
  },
  deadlocks: {
    label: 'Ciclos de espera',
    unit: 'ciclos',
    read: (r) => waitGraph(r.world.state.guild?.services, [], r.tick).cycles.length,
  },
};
function sumStat(r: LabRun, k: 'kills' | 'moves' | 'invalidAttacks') {
  return r.guild.members.reduce((n, m) => n + m.session.stats[k], 0);
}
/** Valor numérico de uma chave da memória compartilhada (`shared:nome`). */
export function readMetric(r: LabRun, name: string): number | null {
  if (name.startsWith('shared:')) {
    const v = r.world.state.guild?.services?.memory.find((m) => m.key === name.slice(7))?.value;
    return typeof v === 'number' ? v : null;
  }
  const m = METRICS[name];
  return m ? m.read(r) : null;
}

export { typeName };
