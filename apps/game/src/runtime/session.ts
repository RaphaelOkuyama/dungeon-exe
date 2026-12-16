import {
  RESOURCE_NAMES,
  upgradeDef,
  enemyDef,
  encounterDef,
  monsterDef,
  World,
  emptyStats,
  techById,
  type GameEvent,
  type EducationReport,
  type RunStats,
  type WorldState,
  OBJECTIVES,
  GUILD_OBJECTIVES,
  BASE_OBJECTIVES,
  ENDGAME_OBJECTIVES,
  DEV_OBJECTIVES,
  publicWorld,
  effectDef,
  skillDef,
} from '@dungeon/engine';
import {
  ScriptError,
  assertLanguage,
  codeHash,
  LEGACY_LANGUAGE,
  runtimeFor,
  type AvailableLanguage,
  type LanguageId,
  type Diagnostic,
  type HostReply,
  type HostWait,
  type Value,
  type Runner,
  type JavaExecution,
  type CSharpExecution,
  type GoExecution,
  type CExecution,
  type CppExecution,
  type RustExecution,
  type JavaScriptExecution,
  type PendingAction,
  type ScopeView,
  type ExecutionMeter,
  type RuntimeStep,
  HostError,
  languageDefinition,
} from '@dungeon/scripting';
import type { GenesisReport } from '../endgame/genesis';
import { createHost, visitCurrent } from './hostApi';
import { validationContext } from './knowledge';
import { javaScriptHost } from './javascriptHost';
import { ADMIN_SET, adminCall, type AdminHost } from './adminHost';
import { Debugger, type DebugView, type StepKind } from './debugger';
import { Profiler, type ProfileSummary, type ProfileView } from './profiler';
import type { IndustryReport, TimelineEvent, WaitGraph } from './diagnostics';

export interface DiagView {
  industry: IndustryReport | null;
  waits: WaitGraph;
  timeline: TimelineEvent[];
  dropped: number;
}

export type RunState = 'IDLE' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'ERROR';
export interface LogLine {
  kind: 'info' | 'event' | 'error' | 'success' | 'print';
  text: string;
  adventurerId?: number;
  category?: 'combate' | 'economia' | 'mensagens' | 'sincronização';
}

export type ChallengeView = NonNullable<ReturnType<World['chal']['view']>>;

export interface Snapshot {
  runState: RunState;
  line: number | null;
  world: WorldState;
  events: GameEvent[];
  logs: LogLine[];
  diagnostics: Diagnostic[];
  /** Escopos (GLOBAL + chamadas ativas). Cópias em texto: nada mutável atravessa o worker. */
  scopes: ScopeView[];
  stats: RunStats;
  /** Referência da sessão atual: tempo SIMULADO desde que este jogo foi aberto ou carregado (reinicia ao recarregar). */
  session: SessionBase;
  /** Revisão monotônica do snapshot (ordena gravações; nunca repete dentro de uma sessão). */
  rev: number;
  guild?: GuildView;
  /** impl. 10: só presente com o debugger em uso (parado, erro ou watches) */
  debug?: DebugView;
  /** impl. 11: visão segura do desafio do aventureiro (sem informação oculta) */
  challenge?: ChallengeView;
  challengeNotice?: string;
  endgameNotice?: string;
  genesis?: { busy: boolean; paused?: boolean; report?: GenesisReport; reward?: number; notice?: string };
  education?: { busy: boolean; report?: EducationReport; notice?: string; reward?: number };
  /** impl. 10: só presente com o profiler ligado */
  profile?: ProfileView;
  /** impl. 10: diagnóstico (indústria, espera, timeline), só com diagnóstico ligado */
  diag?: DiagView;
  /** impl. 10: identidade da versão em execução e do erro mais recente */
  code?: { hash: string | null; error?: ErrorReport };
}

/** Relato de erro com contexto (impl. 10): o diagnóstico continua sendo a mensagem pedagógica. */
export interface ErrorReport {
  kind: Diagnostic['kind'];
  message: string;
  line: number;
  column: number;
  tick: number;
  hash: string | null;
  adventurer: number;
  stack: { fn: string; line: number; callLine: number; args: [string, string][] }[];
}

export interface GuildView {
  selected: number;
  paused: boolean;
  name: string;
  capacity: number;
  members: {
    id: number;
    name: string;
    role: string;
    status: RunState;
    level: number;
    hp: number;
    mana: number;
    nextTick: number | null;
    waiting: HostWait['kind'] | undefined;
    waitLabel: string | undefined;
    errorLine: number | undefined;
    waitSince?: number;
    prof?: ProfileSummary;
  }[];
  deadlocked: number[];
  debugMode?: 'global' | 'individual';
}

export interface SessionBase {
  startTick: number;
  produced: Record<string, number>;
  consumed: Record<string, number>;
  wasted: Record<string, number>;
}

export const LOG_LIMITS = { perSnapshot: 200, printsPerRun: 2000 };

/** Funções que só existem no Laboratório (impl. 10). A campanha não as conhece. */
export const LAB_FUNCTIONS = [
  'assert_equal',
  'assert_not_equal',
  'assert_true',
  'assert_false',
  'lab_param',
  'trace_value',
] as const;
const LAB_SET: ReadonlySet<string> = new Set(LAB_FUNCTIONS);
const SPECIAL: ReadonlySet<string> = new Set([...LAB_FUNCTIONS, ...ADMIN_SET]);
export interface LabHost {
  call(name: (typeof LAB_FUNCTIONS)[number], args: Value[]): HostReply;
}

/** Agenda ticks entre o interpretador e o motor. Não conhece Worker, React nem Phaser. */
export class Session {
  /** Worker liga: falhas internas do motor viram relato 'internal' em vez de derrubar a simulação. */
  static containInternal = false;
  world: World;
  runState: RunState = 'IDLE';
  line: number | null = null;
  diagnostics: Diagnostic[] = [];
  stats: RunStats = emptyStats();
  private rev = 0;
  private runner:
    | Runner
    | JavaScriptExecution
    | JavaExecution
    | CSharpExecution
    | GoExecution
    | CExecution
    | CppExecution
    | RustExecution
    | null = null;
  private gen: Pick<
    | Runner
    | JavaScriptExecution
    | JavaExecution
    | CSharpExecution
    | GoExecution
    | CExecution
    | CppExecution
    | RustExecution,
    'next'
  > | null = null;
  private waitUntil = 0;
  private waiting: PendingAction<unknown> | null = null;
  private generation = 0;
  private startTick = 0;
  private stepActive = false;
  private stepDone = false;
  private logs: LogLine[] = [];
  private events: GameEvent[] = [];
  private scopes: ScopeView[] = [];
  private prints = 0;
  private steps = 0;
  readonly executionMetrics: ExecutionMeter = {
    instructions: 0,
    computeTicks: 0,
    gameplayTicks: 0,
    apiCalls: 0,
  };
  measureAll = false;
  /** instruções (passos do interpretador) executadas desde a criação; usado por benchmarks */
  get stepCount() {
    return this.steps;
  }
  private snaps = 0;
  /** impl. 10: ferramentas de desenvolvimento (desligadas = runner no caminho rápido) */
  readonly dbg: Debugger;
  readonly prof = new Profiler();
  private hash: string | null = null;
  private errorReport: ErrorReport | undefined;
  /** tick em que o passo anterior deveria liberar o agente (medir espera) */
  private dueAt = 0;
  private waitKind: HostWait['kind'] | undefined;
  /** contador de instruções do laboratório; true = parar o lote aqui (sem efeito nas regras) */
  onPulse: (() => boolean) | null = null;
  /** observador de diagnóstico (timeline); nunca altera os eventos */
  onEvents: ((batch: readonly GameEvent[]) => void) | null = null;
  onCompleted:
    | ((
        runner:
          | Runner
          | JavaScriptExecution
          | JavaExecution
          | CSharpExecution
          | GoExecution
          | CExecution
          | CppExecution
          | RustExecution,
      ) => void)
    | null = null;
  rejectSource(message: string) {
    this.log('error', message);
  }
  onLabCall: ((name: string, args: readonly Value[], reply: HostReply) => void) | null = null;
  /** tick desde o qual a execução espera (mensagem/lock) */
  get waitSince(): number | undefined {
    return this.waiting ? this.dueAt : undefined;
  }
  /** contagem de paradas de depuração consumidas (para o agendador da guilda) */
  halts = 0;

  private sessionBase: SessionBase;
  private readonly runtime: ReturnType<typeof runtimeFor>;
  get language() {
    return this.runtime.language;
  }

  constructor(state?: WorldState | World, seed = 1, language: AvailableLanguage = LEGACY_LANGUAGE) {
    this.runtime = runtimeFor(language);
    this.dbg = new Debugger(this.runtime.parseWatch.bind(this.runtime));
    this.world =
      state instanceof World ? state : state ? new World(structuredClone(state)) : World.create(seed);
    const l = this.world.state.eco.ledger;
    // a sessão começa aqui; o ledger guarda totais, então sessão = total atual − total no início
    this.sessionBase = {
      startTick: this.world.state.tick,
      produced: { ...l.produced },
      consumed: { ...l.consumed },
      wasted: { ...l.wasted },
    };
  }

  /** Sessões do laboratório recebem as funções de teste/medição; a campanha nunca (null). */
  lab: LabHost | null = null;
  /** Ações administrativas da guilda (learn_tech, recruit_adventurer...); a GuildSession liga. */
  admin: AdminHost | null = null;

  private caps() {
    const t = this.world.state.techs;
    return validationContext(this.language, t, LAB_FUNCTIONS, !!this.lab || t.includes('laboratory'));
  }

  private fail(d: Diagnostic) {
    this.errorReport = {
      ...d,
      tick: this.world.state.tick,
      hash: this.hash,
      adventurer: this.world.adventurerId,
      stack: this.runner ? this.runner.errorStack().slice(-12) : [],
    };
    this.endExecution();
    this.runState = 'ERROR';
    this.gen = null;
    this.runner = null;
    this.stepActive = false;
    this.line = null;
    this.diagnostics = [d];
    this.log('error', `Linha ${d.line}, coluna ${d.column}: ${d.message}`);
    this.world.emit({
      type: 'SCRIPT_ERROR',
      tick: this.world.state.tick,
      message: d.message,
      line: d.line,
      column: d.column,
    });
  }

  /** Compila e prepara o gerador. Retorna false e marca ERROR se o código for inválido. */
  private start(code: string): boolean {
    this.runner?.cancel();
    this.endExecution();
    this.generation++;
    const r = this.runtime.prepare({ code, language: this.language }, this.caps());
    this.hash = r.ok ? r.program.hash : codeHash(code);
    this.gen = null;
    this.runner = null;
    this.stepActive = this.stepDone = false;
    this.scopes = [];
    if (!r.ok) {
      for (const d of r.diagnostics)
        if (d.kind === 'unknown-name' && LAB_FUNCTIONS.some((f) => d.message.includes(`'${f}'`)))
          d.message = `Esta função só existe no Laboratório (testes e medições não rodam na campanha). ${d.message}`;
      const [first, ...rest] = r.diagnostics;
      this.fail(first!);
      this.diagnostics = r.diagnostics;
      for (const d of rest) this.log('error', `Linha ${d.line}, coluna ${d.column}: ${d.message}`);
      return false;
    }
    this.diagnostics = [];
    this.stats = emptyStats();
    this.prints = 0;
    this.steps = 0;
    this.world.stats = this.stats;
    visitCurrent(this.world, this.stats);
    this.startTick = this.world.state.tick;
    this.waitUntil = this.startTick;
    const host = createHost(
      this.world,
      this.stats,
      (t) => this.print(t),
      () => ({ instructions: this.steps, script: code }),
    );
    const lab = this.lab;
    const known = host.isCallable.bind(host);
    host.isCallable = (n) => (LAB_FUNCTIONS as readonly string[]).includes(n) || known(n);
    const raw = host.call.bind(host);
    const call = (name: string, args: Value[]): HostReply => {
      if (ADMIN_SET.has(name)) return adminCall(this.admin, this.world, name, args);
      if (!LAB_SET.has(name)) return raw(name, args);
      if (!lab)
        throw new HostError(
          `${name}() só existe no Laboratório (testes e medições não rodam na campanha). Rode as funções test_ pela tela Laboratório.`,
        );
      return lab.call(name as (typeof LAB_FUNCTIONS)[number], args);
    };
    // toda mudança de estatísticas nasce numa chamada ao host: marca para reavaliar os objetivos
    const prof = this.prof;
    const world = this.world;
    const observe = this.onLabCall;
    host.call = (name, args) => {
      world.objDirty = true;
      if (observe) {
        const reply = call(name, args);
        const wait = reply.wait;
        if (wait) {
          const finish = wait.finish;
          return {
            ...reply,
            wait: {
              ...wait,
              finish: () => {
                const value = finish();
                observe(name, args, { value, ticks: reply.ticks });
                return value;
              },
            },
          };
        }
        observe(name, args, reply);
        return reply;
      }
      // caminho quente sem ferramentas: uma consulta a Set e a chamada direta
      if (!prof.on) return SPECIAL.has(name) ? call(name, args) : raw(name, args);
      const before = this.prof.apiBefore(this.stats);
      let reply;
      try {
        reply = call(name, args);
      } catch (e) {
        this.prof.apiAfter(name, args, 0, true, before, this.stats);
        throw e;
      }
      this.prof.apiAfter(name, args, reply.ticks, false, before, this.stats);
      return reply;
    };
    this.world.objDirty = true;
    const attempt = world.state.chal?.active[String(world.adventurerId)];
    if (attempt?.measurement && !attempt.done && attempt.measurement.runs++) attempt.measurement.restarts++;
    const meter = this.measureAll || this.lab || attempt?.measurement ? this.executionMetrics : undefined;
    if (this.runtime.language === 'javascript') {
      const adapter = javaScriptHost(host, world, LAB_SET);
      this.runner = this.runtime.createExecution(r.program, adapter, meter);
      this.dbg.attach(this.runner, this.hash, this.runtime.observe(this.runner, adapter));
    } else if (this.runtime.language === 'csharp') {
      const adapter = javaScriptHost(host, world, LAB_SET);
      this.runner = this.runtime.createExecution(r.program, adapter, meter);
      this.dbg.attach(this.runner, this.hash, this.runtime.observe(this.runner, adapter));
    } else if (this.runtime.language === 'go') {
      const adapter = javaScriptHost(host, world, LAB_SET);
      this.runner = this.runtime.createExecution(r.program, adapter, meter);
      this.dbg.attach(this.runner, this.hash, this.runtime.observe(this.runner, adapter));
    } else if (this.runtime.language === 'cpp') {
      const adapter = javaScriptHost(host, world, LAB_SET);
      this.runner = this.runtime.createExecution(r.program, adapter, meter);
      this.dbg.attach(this.runner, this.hash, this.runtime.observe(this.runner, adapter));
    } else if (this.runtime.language === 'rust') {
      const adapter = javaScriptHost(host, world, LAB_SET);
      this.runner = this.runtime.createExecution(r.program, adapter, meter);
      this.dbg.attach(this.runner, this.hash, this.runtime.observe(this.runner, adapter));
    } else if (this.runtime.language === 'c') {
      const adapter = javaScriptHost(host, world, LAB_SET);
      this.runner = this.runtime.createExecution(r.program, adapter, meter);
      this.dbg.attach(this.runner, this.hash, this.runtime.observe(this.runner, adapter));
    } else if (this.runtime.language === 'java') {
      const adapter = javaScriptHost(host, world, LAB_SET);
      this.runner = this.runtime.createExecution(r.program, adapter, meter);
      this.dbg.attach(this.runner, this.hash, this.runtime.observe(this.runner, adapter));
    } else {
      this.runner = this.runtime.createExecution(r.program, host, meter);
      this.dbg.attach(this.runner, this.hash, this.runtime.observe(this.runner, host));
    }
    this.gen = this.runner;
    this.errorReport = undefined;
    this.prof.reset(this.hash);
    this.dbg.profiler = this.prof;
    this.dbg.sync();
    this.dueAt = this.world.state.tick;
    this.waitKind = undefined;
    return true;
  }

  private print(text: string) {
    this.prints++;
    if (this.prints === LOG_LIMITS.printsPerRun + 1)
      this.log(
        'info',
        `Limite de ${LOG_LIMITS.printsPerRun} prints por execução atingido; o restante foi descartado.`,
      );
    else if (this.prints <= LOG_LIMITS.printsPerRun) this.log('print', text);
  }

  /** Run: inicia do começo (IDLE/COMPLETED/ERROR) ou continua (PAUSED). */
  runCode(code: string, language: LanguageId = this.language) {
    assertLanguage(this.language, language);
    if (this.runState === 'RUNNING') return;
    if (this.runState === 'PAUSED' && this.gen) {
      this.dbg.resume();
      this.dueAt = Math.max(this.dueAt, this.world.state.tick);
      this.runState = 'RUNNING';
      this.log('info', 'Execução retomada.');
      return;
    }
    if (this.start(code)) {
      this.runState = 'RUNNING';
      this.log('info', 'Executando o script…');
    }
  }

  pause() {
    if (this.runState !== 'RUNNING') return;
    this.runState = 'PAUSED';
    this.stepActive = false;
    this.refreshScopes();
    this.log('info', 'Execução pausada.');
  }

  stop() {
    if (this.runState === 'IDLE') return;
    this.runner?.cancel();
    this.endExecution();
    this.gen = null;
    this.runner = null;
    this.stepActive = false;
    this.runState = 'IDLE';
    this.line = null;
    this.scopes = [];
    this.log('info', 'Execução interrompida.');
  }

  /** Executa uma instrução e deixa o tempo simulado dela passar. */
  step(code: string, language: LanguageId = this.language) {
    assertLanguage(this.language, language);
    if (this.runState === 'RUNNING') return;
    if (this.runState !== 'PAUSED' || !this.gen) {
      if (!this.start(code)) return;
      this.log('info', 'Modo passo a passo.');
    }
    this.runState = 'PAUSED';
    this.stepActive = true;
    this.stepDone = false;
  }

  /** Debugger visível: parado por ele, com watches ou com breakpoints. */
  get debugging(): boolean {
    return !!this.runner && (this.runState === 'PAUSED' || this.watching);
  }
  watching = false;

  setBreakpoints(hash: string, list: Parameters<Debugger['setBreakpoints']>[1]) {
    this.dbg.setBreakpoints(hash, list);
  }
  setWatches(list: string[]) {
    this.dbg.setWatches(list);
    this.watching = list.length > 0;
  }
  setProfiling(on: boolean) {
    this.prof.on = on;
    this.dbg.sync();
  }

  /** Step Into/Over/Out: parado continua até a próxima parada que satisfaz o modo; parado-sem-execução inicia e para na 1ª linha. */
  debugStep(kind: StepKind, code: string): boolean {
    if (this.runState === 'RUNNING') return false;
    if (this.runState !== 'PAUSED' || !this.gen) {
      if (!this.start(code)) return false;
      this.dbg.step('into');
      this.log('info', 'Depuração iniciada: parando na primeira linha.');
    } else this.dbg.step(kind);
    this.dueAt = Math.max(this.dueAt, this.world.state.tick);
    this.stepActive = false;
    this.runState = 'RUNNING';
    return true;
  }

  /** Continuar depois de uma parada (mesma execução, mesma versão). */
  resumeDebug() {
    if (this.runState !== 'PAUSED' || !this.gen) return;
    this.dbg.resume();
    this.dueAt = Math.max(this.dueAt, this.world.state.tick);
    this.runState = 'RUNNING';
    this.log('info', 'Execução retomada.');
  }

  buy(id: string) {
    const r = this.world.buy(id);
    const name = techById(id)?.name ?? id;
    if (r.ok) this.log('success', `Conhecimento adquirido: ${name}.`);
    else
      this.log(
        'error',
        {
          poor: `Moedas insuficientes para ${name}.`,
          jelly: `Gelatina insuficiente para ${name}.`,
          level: `${name} exige um nível maior.`,
          locked: `${name} exige outro conhecimento antes.`,
          mastery: `${name} exige provar maestria da etapa anterior na prática.`,
          materials: `Faltam materiais (ossos, cristais ou núcleos) para ${name}.`,
          owned: `${name} já foi adquirido.`,
          unknown: 'Conhecimento desconhecido.',
        }[r.reason],
      );
    return r;
  }

  upgrade(id: string) {
    const r = this.world.upgrade(id);
    const name = upgradeDef(id)?.name ?? id;
    if (r.ok) this.log('success', `Melhoria ${name}: nível ${r.level}.`);
    else
      this.log(
        'error',
        (
          {
            unknown: 'Melhoria desconhecida.',
            locked: `${name} exige outro conhecimento antes.`,
            max: `${name} já está no nível máximo.`,
            poor: `Faltam recursos para ${name}.`,
          } as Record<string, string>
        )[r.reason ?? 'unknown'] ?? 'Melhoria indisponível.',
      );
    return r;
  }

  /** Configuração pela interface (a mesma do código): só vale com Controle de energia adquirido. */
  setEnergy(mode?: 'off' | 'auto' | 'reserve', reserve?: number) {
    if (!this.world.has('energy_control')) return;
    if (mode) this.world.setEnergyMode(mode);
    if (reserve !== undefined) this.world.setEnergyReserve(reserve);
  }

  private refreshScopes() {
    this.scopes = this.runner ? this.runner.inspect() : [];
    if (this.runner) this.noteStored(this.runner.storedPositions().size);
  }

  private noteStored(n: number) {
    if (n > this.stats.storedPositions) {
      this.stats.storedPositions = n;
      this.world.objDirty = true;
    }
  }

  get nextTick(): number {
    if (!this.gen || (this.runState !== 'RUNNING' && !this.stepActive)) return Infinity;
    if (this.waiting && !this.waiting.ready()) return Math.max(this.waitUntil, this.waiting.until);
    return this.waitUntil;
  }

  get waitingFor() {
    return this.waiting?.kind;
  }
  get waitLabel() {
    return this.waiting?.label;
  }
  get actionUntil() {
    return this.waitUntil;
  }

  private endExecution() {
    this.waiting = null;
    if (this.world.guildServices.state)
      this.world.guildServices.end({ actor: this.world.adventurerId, run: this.generation });
  }

  /** Despacha uma execução elegível, sem avançar o relógio. */
  pulse(): boolean {
    const w = this.world;
    const previous = w.executionId;
    w.executionId = this.generation;
    try {
      return this.pulseInstruction();
    } finally {
      w.executionId = previous;
    }
  }

  private pulseInstruction(): boolean {
    const w = this.world;
    if (this.stepActive && this.stepDone) {
      this.stepActive = false;
      this.refreshScopes();
      return false;
    }
    let r: IteratorResult<RuntimeStep<unknown>, void>;
    try {
      this.waiting = null;
      r = w.state.chal || w.state.endgame?.active ? this.nextMeasured() : this.gen!.next();
    } catch (e) {
      if (!(e instanceof ScriptError)) {
        // defeito do motor (não do jogador): nos testes propaga; no Worker vira relato 'internal' e só esta execução para
        if (!Session.containInternal) throw e;
        console.error(e);
        this.refreshScopes();
        this.fail({
          kind: 'internal',
          message: `Erro interno do motor (não é um erro do seu código): ${e instanceof Error ? e.message : String(e)}`,
          line: this.line ?? 1,
          column: 1,
        });
        return false;
      }
      this.refreshScopes();
      this.finishStats();
      this.fail(e.diagnostic);
      return false;
    }
    if (r.done) {
      this.endExecution();
      this.finishStats();
      this.refreshScopes();
      if (this.runner) this.onCompleted?.(this.runner);
      this.gen = null;
      this.runner = null;
      this.stepActive = false;
      this.runState = 'COMPLETED';
      this.line = null;
      if (this.prof.on) this.world.devObjective('dev_profile');
      this.log('success', 'Script concluído.');
      return false;
    }
    if (r.value.pause) {
      // parada de depuração antes do comando: 0 ticks, nada executado, mundo intacto
      this.line = r.value.line;
      this.runState = 'PAUSED';
      this.stepActive = false;
      this.halts++;
      this.refreshScopes();
      const why = this.dbg.reason;
      // registro de uso (recompensa 0): só a lista de objetivos muda, nunca recursos
      if (why?.kind !== 'condition-error')
        this.world.devObjective(why?.kind === 'step' ? 'dev_step' : 'dev_first_break');
      this.log(
        'info',
        why?.kind === 'step'
          ? `Parado antes da linha ${r.value.line}.`
          : why?.kind === 'condition-error'
            ? `Debugger: condição inválida na linha ${r.value.line} (${why.message}).`
            : `Breakpoint: parado antes da linha ${r.value.line}.`,
      );
      return false;
    }
    if (this.prof.on) {
      this.prof.waited(this.waitKind, w.state.tick - this.dueAt);
      this.prof.step(r.value.line, r.value.ticks, this.runner!.callNames());
    }
    this.line = r.value.line;
    this.waitUntil = w.state.tick + r.value.ticks;
    this.dueAt = this.waitUntil;
    this.waitKind = r.value.wait?.kind;
    this.waiting = r.value.wait ?? null;
    if (this.stepActive) this.stepDone = true;
    if (++this.steps % 16 === 0) this.refreshScopes();
    const uc = this.runner?.stats.userCalls ?? this.stats.userCalls;
    if (uc !== this.stats.userCalls) {
      this.stats.userCalls = uc;
      w.objDirty = true;
    }
    this.stats.ticks = w.state.tick - this.startTick;
    w.checkObjectivesIfDirty(this.stats);
    return true;
  }

  private nextMeasured(): IteratorResult<RuntimeStep<unknown>, void> {
    const attempt = this.world.chal.active();
    const meter = attempt && !attempt.done ? attempt.measurement : undefined;
    const endgame = this.world.endgame.attempt;
    if (!meter && !endgame) return this.gen!.next();
    const total = this.executionMetrics;
    this.runner?.setMeter(total);
    const { instructions, computeTicks, gameplayTicks, apiCalls } = total;
    try {
      return this.gen!.next();
    } finally {
      if (endgame) this.world.endgame.countInstructions(endgame, total.instructions - instructions);
      if (meter) {
        meter.instructions += total.instructions - instructions;
        meter.computeTicks += total.computeTicks - computeTicks;
        meter.gameplayTicks += total.gameplayTicks - gameplayTicks;
        meter.apiCalls += total.apiCalls - apiCalls;
      }
      if (attempt?.done && meter) {
        this.world.chal.finalizeMeasurement(attempt);
      }
      if (!this.measureAll && !this.lab && (!attempt || attempt.done) && !this.world.endgame.attempt)
        this.runner?.setMeter();
    }
  }

  /** Avança até `budget` ticks de tempo simulado. Só avança enquanto há execução ativa. */
  advance(budget: number) {
    const w = this.world;
    const coordinated = !!w.state.guild?.services;
    for (let n = 0; n < budget; n++) {
      const active = this.runState === 'RUNNING' || (this.runState === 'PAUSED' && this.stepActive);
      if (!active || !this.gen) break;
      const due = coordinated ? this.nextTick : this.waitUntil;
      if (due - w.state.tick >= 3) {
        // espera: pula os ticks ociosos de uma vez (idêntico a chamar tick() um a um)
        const k = w.skipIdle(Math.min(due - w.state.tick, budget - n));
        if (k > 0) {
          n += k - 1;
          continue;
        }
      }
      if (w.state.tick >= due) {
        if (!(coordinated ? this.pulse() : this.pulseInstruction())) break;
        // busca temporal do laboratório: para logo depois da instrução pedida, antes do tick
        if (this.onPulse !== null && this.onPulse()) break;
      }
      w.tick();
    }
    this.stats.ticks = w.state.tick - this.startTick;
    this.collectEvents();
  }

  private finishStats() {
    if (this.runner) {
      this.stats.userCalls = this.runner.stats.userCalls;
      this.noteStored(this.runner.storedPositions().size);
    }
    this.world.checkObjectives(this.stats);
  }

  /** Entrega (e limpa) o que mudou desde o último snapshot. */
  snapshot(): Snapshot {
    this.collectEvents();
    if (this.runState !== 'RUNNING' && this.runner && this.snaps % 4 === 0) this.refreshScopes();
    else if (this.runState === 'RUNNING' && this.snaps % 6 === 0) this.refreshScopes();
    this.snaps++;
    const logs = this.drainLogs();
    const snap: Snapshot = {
      runState: this.runState,
      line: this.line,
      world: publicWorld(this.world.state),
      events: this.events,
      logs,
      diagnostics: this.diagnostics,
      scopes: this.scopes,
      stats: this.stats,
      session: this.sessionBase,
      rev: ++this.rev,
      code: { hash: this.hash, ...(this.errorReport ? { error: this.errorReport } : {}) },
    };
    if (this.world.state.chal) {
      const v = this.world.chal.view(this.world.adventurerId);
      if (v) snap.challenge = v;
    }
    if (this.debugging) snap.debug = this.dbg.view();
    if (this.prof.on && (this.runState !== 'RUNNING' || this.snaps % 8 === 1))
      snap.profile = this.prof.view();
    this.events = [];
    return snap;
  }

  drainLogs(): LogLine[] {
    const logs =
      this.logs.length > LOG_LIMITS.perSnapshot ? this.logs.slice(-LOG_LIMITS.perSnapshot) : this.logs;
    this.logs = [];
    return logs;
  }

  private log(kind: LogLine['kind'], text: string, adventurerId?: number, category?: LogLine['category']) {
    this.logs.push(adventurerId === undefined ? { kind, text } : { kind, text, adventurerId, category });
  }

  /**
   * Eventos autoritativos seguem inteiros para a interface (animações, estatísticas). O texto do console é diagnóstico:
   * só as últimas `perSnapshot` linhas chegam à tela, então não se gasta formatação com o resto do lote
   * (erros de script e objetivos concluídos são sempre formatados).
   */
  private collectEvents() {
    const batch = this.world.drainEvents();
    if (this.onEvents && batch.length) this.onEvents(batch);
    const textFrom = batch.length - LOG_LIMITS.perSnapshot;
    for (let i = 0; i < batch.length; i++) {
      const e = batch[i]!;
      this.events.push(e);
      const key = e.type === 'SCRIPT_ERROR' || e.type === 'OBJECTIVE_COMPLETED';
      if (i < textFrom && !key) continue;
      const text = describe(e, languageDefinition(this.language)?.className ?? 'Guerreiro');
      if (text)
        this.log(
          e.type === 'SCRIPT_ERROR' ? 'error' : e.type === 'OBJECTIVE_COMPLETED' ? 'success' : 'event',
          text,
          e.adventurerId,
          e.type === 'GUILD_ACTIVITY'
            ? e.category
            : e.contextId?.startsWith('encounter:') || e.contextId?.startsWith('training:')
              ? 'combate'
              : e.contextId === 'production'
                ? 'economia'
                : undefined,
        );
    }
  }
}

const at = (x: number, y: number) => `(${x}, ${y})`;
const extraText = (x?: Partial<Record<string, number>>) =>
  Object.entries(x ?? {})
    .filter(([, v]) => v)
    .map(([k, v]) => `, ${v} ${RESOURCE_NAMES[k as keyof typeof RESOURCE_NAMES]?.toLowerCase() ?? k}`)
    .join('');

const DUN_TEXT: Record<string, string> = {
  enter: 'Você entrou na masmorra.',
  leave: 'Você abandonou a masmorra.',
  complete: 'Masmorra concluída!',
  chest: 'Tesouro recolhido.',
  trap: 'Uma armadilha foi acionada!',
  mino_windup: 'O Minotauro prepara um golpe!',
  maze: 'Um labirinto corrompido foi criado.',
  reuse: 'O labirinto foi reutilizado.',
  plate: 'Uma placa foi pressionada.',
};
function describe(e: GameEvent, hero: string): string | null {
  switch (e.type) {
    case 'BASE_CHANGED':
      return e.kind === 'facility_ready' ? `Instalação #${e.id} pronta.` : null;
    case 'GUILD_ACTIVITY':
      return e.text;
    case 'GUILD_JOINED_ENCOUNTER':
      return 'Entrou no encontro da guilda.';
    case 'DUN':
      return DUN_TEXT[e.kind] ?? null;
    case 'CHALLENGE':
      return `Desafio encerrado: ${e.result === 'VICTORY' ? 'vitória' : e.result === 'DEFEAT' ? 'derrota' : 'abandono'} · ${e.score} pontos${e.rewards ? ' · ' + e.rewards : ''}.`;
    case 'ENC_STARTED':
      return `Encontro iniciado: ${encounterDef(e.id)?.name ?? e.id}.`;
    case 'ENC_ENDED':
      return `Encontro encerrado (${e.result === 'VICTORY' ? 'vitória' : e.result === 'DEFEAT' ? 'derrota' : 'saída'}) em ${e.ticks} ticks.`;
    case 'FOE_SPAWN':
      return `${monsterDef(e.kind)?.name ?? e.kind} #${e.foe} surgiu em ${at(e.x, e.y)}.`;
    case 'FOE_DEFEATED':
      return `${monsterDef(e.kind)?.name ?? e.kind} #${e.foe} derrotado.`;
    case 'TELEGRAPH':
      return `#${e.foe} anuncia ${e.name}: impacto no tick ${e.impact}.`;
    case 'TELEGRAPH_RESOLVED':
      return e.avoided
        ? `Golpe de #${e.foe} evitado.`
        : e.hit
          ? `Golpe de #${e.foe} acertou: ${e.damage} de dano.`
          : null;
    case 'PHASE_CHANGED':
      return `${monsterDef(e.boss)?.name ?? e.boss} entra na fase ${e.phase}!`;
    case 'STOLEN':
      return `Goblin #${e.foe} roubou ${e.amount} moeda(s)!`;
    case 'FOE_SPLIT':
      return `Slime #${e.foe} se dividiu.`;
    case 'FOE_FORM':
      return `Camaleão #${e.foe} mudou de forma: ${e.form}.`;
    case 'FOE_ADAPT':
      return `Espelho #${e.foe} ${e.on ? 'adaptou-se a' : 'esqueceu'} ${e.adapt}.`;
    case 'FOE_ESCAPED':
      return `#${e.foe} escapou.`;
    case 'FOE_HIT':
    case 'FOE_HEAL':
    case 'FOE_MOVED':
    case 'FOE_STATE':
    case 'HERO_MOVED':
    case 'HERO_STRIKE':
      return null;
    case 'ENTITY_ATTACKED':
      return `${hero} atacou em ${at(e.x, e.y)}: ${e.damage} de dano.`;
    case 'ATTACK_FAILED':
      return `attack() falhou em ${at(e.x, e.y)}: não há nada atacável aqui agora.`;
    case 'ENEMY_DEFEATED':
      return `Slime derrotado em ${at(e.x, e.y)}!`;
    case 'LOOT_DROPPED':
      return `Recompensa no chão de ${at(e.x, e.y)}: ${e.coins} moeda(s), ${e.jelly} gelatina(s)${extraText(e.extra)}. Use collect().`;
    case 'RESOURCE_COLLECTED':
      return `Coletou ${e.coins} moeda(s)${e.jelly ? ` e ${e.jelly} gelatina(s)` : ''}${extraText(e.extra)}.`;
    case 'MOVED':
      return null;
    case 'CIRCLE_PREPARED':
      return `Círculo mágico preparado em ${at(e.x, e.y)}.`;
    case 'SUMMON_STARTED':
      return `Invocando ${enemyDef(e.enemy)?.name ?? e.enemy} em ${at(e.x, e.y)}…`;
    case 'MATERIALIZED':
      return e.ok
        ? `${enemyDef(e.enemy)?.name} materializou em ${at(e.x, e.y)}.`
        : `A invocação em ${at(e.x, e.y)} falhou: criatura defeituosa. Limpe a célula e invoque de novo.`;
    case 'TILE_CLEARED':
      return e.toSlime
        ? `Célula ${at(e.x, e.y)} devolvida aos slimes (eles renascem em breve).`
        : `Célula ${at(e.x, e.y)} limpa: pronta para invocações.`;
    case 'MONSTER_DEFEATED':
      return `${enemyDef(e.enemy)?.name} derrotado em ${at(e.x, e.y)}${e.bonus === 'energy' ? ' — bônus de energia ×4!' : e.bonus === 'resonance' ? ' — ressonância ×3!' : ''}.`;
    case 'SWAPPED':
      return `Guardiões trocados: ${at(e.a.x, e.a.y)} ⇄ ${at(e.b.x, e.b.y)}.`;
    case 'FUSION_FORMED':
      return `Fusão formada: Golem Colossal ${e.size}×${e.size} a partir de ${at(e.ax, e.ay)}.`;
    case 'FUSION_DEFEATED':
      return `Golem Colossal ${e.size}×${e.size} derrotado! ${e.cores} núcleos em ${at(e.ax, e.ay)}.`;
    case 'CHAIN_REACTION':
      return `Reação em cadeia! ${e.guardians} guardiões ordenados renderam ${e.runes} runas.`;
    case 'ARENA_EXPANDED':
      return `A arena agora é ${e.w}×${e.h}.`;
    case 'EXPERIENCE_GAINED':
      return `+${e.amount} XP.`;
    case 'LEVEL_UP':
      return `Nível ${e.level} alcançado!`;
    case 'OBJECTIVE_COMPLETED':
      return `Objetivo concluído: ${
        OBJECTIVES.find((o) => o.id === e.id)?.title ??
        GUILD_OBJECTIVES[e.id as keyof typeof GUILD_OBJECTIVES]?.title ??
        BASE_OBJECTIVES[e.id as keyof typeof BASE_OBJECTIVES]?.title ??
        DEV_OBJECTIVES[e.id as keyof typeof DEV_OBJECTIVES]?.title ??
        ENDGAME_OBJECTIVES[e.id as keyof typeof ENDGAME_OBJECTIVES]?.title ??
        e.id
      }${e.reward ? ` (+${e.reward} moedas)` : ''}.`;
    case 'TRAINING_STARTED':
      return `Campo de treinamento: ${enemyDef(e.enemy)?.name ?? e.enemy}. Aqui o inimigo ataca de volta.`;
    case 'TRAINING_ENDED':
      return 'Você saiu do campo de treinamento.';
    case 'TRAINING_SPAWN':
      return `${enemyDef(e.enemy)?.name ?? e.enemy} de treino apareceu (${e.hp} de vida).`;
    case 'ENEMY_HIT':
      return `Golpe${e.crit ? ' CRÍTICO' : ''}: ${e.damage} de dano (${e.damageType}). Vida do inimigo: ${e.hp}.`;
    case 'TRAINING_KILL':
      return `${enemyDef(e.enemy)?.name ?? e.enemy} de treino derrotado: +${e.xp} XP.`;
    case 'HERO_HIT':
      return `Você recebeu ${e.damage} de dano (${e.damageType}). Vida: ${e.hp}.`;
    case 'HERO_DEFEATED':
      return 'Você foi derrotado! O treino acabou e você precisa se recuperar na arena.';
    case 'HERO_RECOVERED':
      return `Recuperado na arena com ${e.hp} de vida.`;
    case 'HERO_RESTED':
      return `Descansou: vida ${e.hp}, mana ${e.mana}.`;
    case 'SKILL_CAST':
      return `Habilidade lançada: ${skillDef(e.skill)?.name ?? e.skill}.`;
    case 'EFFECT_APPLIED':
      return `Efeito ativo: ${effectDef(e.effect)?.name ?? e.effect} (até o tick ${e.until}).`;
    case 'ITEM_CRAFTED':
      return `Fabricado: ${e.count}× ${e.item}.`;
    case 'ITEM_USED':
      return `Item usado: ${e.item}.`;
    case 'GEAR_UPGRADED':
      return `Peça #${e.uid} aprimorada para +${e.level}.`;
    case 'GEAR_RECYCLED':
      return `Peça #${e.uid} reciclada.`;
    case 'ENEMY_RESPAWNED':
    case 'COLLECT_FAILED':
    case 'TECHNOLOGY_UNLOCKED':
    case 'UPGRADE_BOUGHT':
    case 'WATER_APPLIED':
    case 'CATALYST_USED':
    case 'CATALYST_CRAFTED':
    case 'SCRIPT_ERROR':
      return null;
  }
}
