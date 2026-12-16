import {
  FIRST_ADVENTURER,
  guildCapacity,
  newGuildServices,
  recruitCost,
  type WorldState,
} from '@dungeon/engine';
import { assertLanguage, LEGACY_LANGUAGE, type AvailableLanguage, type LanguageId } from '@dungeon/scripting';
import { Session, type LabHost, type Snapshot } from './session';
import { lookupProjectFile, resolveModules } from './modules';
import { RESTART_GAP, type AdminEntry, type AdminHost, type AdminOrigin } from './adminHost';
import type { BreakpointSpec, StepKind } from './debugger';
import { IndustryMonitor, Timeline, waitGraph } from './diagnostics';

/** Depuração global: o relógio para em ponto consistente; individual: só o interpretador para (impl. 10). */
export type DebugMode = 'global' | 'individual';

interface Execution {
  id: number;
  session: Session;
}

/** Despacha interpretadores cooperativos em uma única linha temporal. */
export class GuildSession implements AdminHost {
  /** Scripts imutáveis que run_registered() pode atribuir (o Gênesis registra os do manifesto). */
  readonly registry = new Map<string, string>();
  /** Arquivos do projeto multi-arquivo do jogador (sincronizados pelo editor para spawn_agent). */
  projectFiles: Record<string, string> = {};

  setProjectFiles(files: Record<string, string>) {
    this.projectFiles = { ...files };
    for (const [name, code] of Object.entries(files)) {
      const resolved = resolveModules(code, this.projectFiles, this.language);
      this.registry.set(name, resolved);
      const stem = name.replace(/\.[^.]+$/, '');
      if (stem && stem !== name) this.registry.set(stem, resolved);
    }
  }
  /** Registro das ações administrativas, com origem (limitado; contagens agregadas em adminCounts). */
  readonly adminLog: AdminEntry[] = [];
  readonly adminCounts: Record<AdminOrigin, number> = { script: 0, manifest: 0, interface: 0 };
  private readonly lastStart = new Map<number, number>();
  /** Instruções despachadas por aventureiro (atividade real; acumula entre reinícios). */
  readonly dispatchedBy: number[] = [];

  readonly primary: Session;
  get language() {
    return this.primary.language;
  }
  private readonly executions: Execution[];
  private started = false;
  private stepId: number | null = null;
  paused = false;
  selected = FIRST_ADVENTURER;
  debugMode: DebugMode = 'global';
  /** rodada interrompida por uma parada global: retoma no mesmo agente, no mesmo tick (mesma ordem) */
  private round: { tick: number; index: number; dispatched: number } | null = null;
  /** paradas de depuração já vistas por execução */
  private halts = new Map<number, number>();
  /** diagnóstico ligado (indústria + timeline); null = custo zero */
  private monitor: IndustryMonitor | null = null;
  timeline: Timeline | null = null;
  private diagSnaps = 0;

  setDiagnostics(on: boolean) {
    if (!on) {
      this.monitor = this.timeline = null;
      this.primary.onEvents = null;
      return;
    }
    if (this.monitor) return;
    this.monitor = new IndustryMonitor();
    this.monitor.start(this.world.state);
    const tl = (this.timeline = new Timeline());
    this.primary.onEvents = (batch) => tl.ingest(batch);
  }

  private agentWaits() {
    return this.executions.map(({ id, session }) => ({
      id,
      status: session.runState,
      waiting: session.waitingFor,
      label: session.waitLabel,
      since: session.waitSince,
    }));
  }

  /** Relatório de diagnóstico (cópias): indústria, grafo de espera e as últimas entradas da timeline. */
  diagnose() {
    const w = this.world.state;
    return {
      industry: this.monitor ? this.monitor.report(w) : null,
      waits: waitGraph(w.guild?.services, this.agentWaits(), w.tick, w),
      timeline: this.timeline ? this.timeline.list().slice(-500) : [],
      dropped: this.timeline?.dropped ?? 0,
    };
  }

  constructor(
    state?: WorldState,
    private readonly campaignName = 'Aventureiro',
    language: AvailableLanguage = LEGACY_LANGUAGE,
  ) {
    this.primary = new Session(state, 1, language);
    this.primary.admin = this;
    this.primary.onPulse = () => ++this.pulses === this.stopAfter;
    this.executions = [{ id: FIRST_ADVENTURER, session: this.primary }];
    for (const member of this.world.state.guild?.members ?? []) this.register(member.id);
    const services = this.world.guildServices;
    const saved = services.state;
    if (saved) {
      for (const owner of [
        ...saved.reservations,
        ...saved.locks.flatMap((lock) => [...lock.owners, ...lock.waiting]),
        ...saved.tasks.flatMap((task) => (task.owner ? [task.owner] : [])),
        ...(saved.tiles ?? []),
      ])
        services.end(owner);
    }
  }

  get world() {
    return this.primary.world;
  }

  activateBase() {
    if (this.world.state.base) this.started = true;
  }
  get active(): boolean {
    return (
      this.started &&
      (!this.paused || this.stepId !== null) &&
      ((!!this.world.state.base && this.world.base.nextDue() !== Infinity) ||
        (!!this.world.state.chal && this.world.chal.nextDue() !== Infinity) ||
        this.executions.some(
          ({ id, session }) => session.nextTick !== Infinity || this.busyUntil(id) > this.world.state.tick,
        ))
    );
  }

  recruit(name: string): boolean {
    const w = this.world;
    const clean = name.trim();
    const id = (w.state.guild?.members.length ?? 0) + 2;
    const cap = w.endgame.hasRule('guild_cap') ? 8 : guildCapacity(w.state.techs);
    if (!clean || clean.length > 60 || id > Math.min(cap, guildCapacity(w.state.techs))) return false;
    if (!w.spend(recruitCost(id))) return false;
    w.state.guild ??= {
      name: `Guilda de ${this.campaignName}`.slice(0, 60),
      primaryName: this.campaignName,
      primaryRole: '',
      primaryBusyUntil: Math.max(w.state.tick, this.primary.actionUntil),
      members: [],
      services: newGuildServices(),
    };
    w.addAdventurer(id, clean);
    this.register(id);
    if (id === 2) w.guildObjective('guild_recruit');
    if (id === 16) w.guildObjective('guild_16');
    return true;
  }

  private note(origin: AdminOrigin, action: string, target: string, ok: boolean): boolean {
    this.adminCounts[origin]++;
    this.adminLog.push({
      tick: this.world.state.tick,
      origin,
      actor: this.world.adventurerId,
      action,
      target,
      ok,
    });
    if (this.adminLog.length > 2000) this.adminLog.splice(0, this.adminLog.length - 2000);
    return ok;
  }

  canLearn(id: string): boolean {
    const w = this.world.state;
    return !w.techs.includes(id) && !this.world.buyBlock(id);
  }

  learn(id: string, origin: AdminOrigin): boolean {
    return this.note(origin, 'learn', id, this.primary.buy(id).ok);
  }

  adminRecruit(name: string, origin: AdminOrigin): boolean {
    return this.note(origin, 'recruit', name, this.recruit(name));
  }

  scripts(): string[] {
    return [...this.registry.keys()];
  }

  runRegistered(actor: number, script: string, origin: AdminOrigin): boolean {
    const code = this.registry.get(script);
    const session = this.execution(actor);
    const tick = this.world.state.tick;
    const last = this.lastStart.get(actor);
    let ok = false;
    if (
      code !== undefined &&
      session &&
      actor !== this.world.adventurerId &&
      (last === undefined || tick - last >= RESTART_GAP)
    ) {
      this.lastStart.set(actor, tick);
      this.stop(actor);
      this.run(actor, code);
      ok = session.runState === 'RUNNING';
    }
    return this.note(origin, 'run', `${actor}:${script}`, ok);
  }

  scriptState(actor: number): string | null {
    return this.execution(actor)?.runState ?? null;
  }

  stopAdventurer(actor: number, origin: AdminOrigin): boolean {
    const session = this.execution(actor);
    const ok = !!session && actor !== this.world.adventurerId && session.runState !== 'IDLE';
    if (ok) this.stop(actor);
    return this.note(origin, 'stop', String(actor), ok);
  }

  /** Estilo spawn_drone: encontra um agente ocioso da guilda e executa o arquivo/script do projeto nele. */
  spawnAgent(script: string, origin: AdminOrigin): number {
    let code = this.registry.get(script);
    if (code === undefined) {
      const found = lookupProjectFile(this.projectFiles, script, this.language);
      if (found) code = resolveModules(found.code, this.projectFiles, this.language);
    }
    if (code === undefined) {
      this.note(origin, 'run', `spawn:${script}`, false);
      return 0;
    }
    const tick = this.world.state.tick;
    for (const { id, session } of this.executions) {
      if (id === FIRST_ADVENTURER || id === this.world.adventurerId) continue;
      if (session.runState === 'RUNNING') continue;
      const last = this.lastStart.get(id);
      if (last !== undefined && tick - last < RESTART_GAP) continue;
      this.lastStart.set(id, tick);
      this.stop(id);
      this.run(id, code);
      if (this.scriptState(id) === 'RUNNING') {
        this.world.noteMastery('spawnedAgents', 1);
        this.note(origin, 'run', `spawn:${id}:${script}`, true);
        return id;
      }
    }
    this.note(origin, 'run', `spawn:${script}`, false);
    return 0;
  }

  agentCount(): number {
    return this.executions.filter(({ session }) => session.runState === 'RUNNING').length;
  }

  maxAgents(): number {
    return this.executions.length;
  }

  editMember(id: number, name: string, role: string): boolean {
    const g = this.world.state.guild;
    const clean = name.trim();
    if (!g || !clean || clean.length > 60 || role.length > 80) return false;
    if (id === FIRST_ADVENTURER) {
      g.primaryName = clean;
      g.primaryRole = role.trim();
      return true;
    }
    const member = g.members[id - 2];
    if (!member) return false;
    member.name = clean;
    member.role = role.trim();
    return true;
  }

  setCode(id: number, code: string, language: LanguageId = this.language) {
    assertLanguage(this.language, language);
    const member = this.world.state.guild?.members[id - 2];
    if (member && code.length <= 20_000) member.code = code;
  }

  register(id: number) {
    if (!this.execution(id)) {
      const session = new Session(this.world, 1, this.language);
      session.lab = this.lab;
      session.admin = this;
      session.measureAll = this.primary.measureAll;
      this.executions.push({ id, session });
    }
  }

  private lab: LabHost | null = null;
  /** Só o laboratório chama: liga as funções de teste/medição em todas as execuções. */
  setLab(lab: LabHost | null) {
    this.lab = lab;
    for (const { session } of this.executions) session.lab = lab;
  }

  /** Instruções despachadas (todas as execuções), para depuração temporal. */
  pulses = 0;
  /** Parar logo depois da N-ésima instrução despachada (busca temporal no laboratório). */
  stopAfter: number | null = null;
  /** Ids e sessões (somente leitura) para ferramentas. */
  get members(): readonly { id: number; session: Session }[] {
    return this.executions;
  }

  execution(id: number): Session | undefined {
    return this.executions[id - 1]?.session;
  }

  run(id: number, code: string, language: LanguageId = this.language) {
    assertLanguage(this.language, language);
    const session = this.execution(id);
    if (session) {
      this.setCode(id, code, language);
      this.world.asAdventurer(id, () => session.runCode(code));
      if (session.runState === 'RUNNING') this.started = true;
    }
  }

  pause(id: number) {
    this.execution(id)?.pause();
  }

  stop(id: number) {
    const session = this.execution(id);
    if (session) this.world.asAdventurer(id, () => session.stop());
  }

  stopAll() {
    for (const { id } of this.executions) this.stop(id);
    this.stepId = null;
  }

  step(id: number, code: string, language: LanguageId = this.language) {
    assertLanguage(this.language, language);
    const session = this.execution(id);
    if (!session) return;
    if (this.paused || this.executions.length > 1) {
      this.paused = true;
      this.stepId = id;
      session.pause();
    }
    this.world.asAdventurer(id, () => session.step(code));
    if (session.nextTick !== Infinity) this.started = true;
  }

  setBreakpoints(id: number, hash: string, list: BreakpointSpec[]) {
    this.execution(id)?.setBreakpoints(hash, list);
  }
  setWatches(id: number, list: string[]) {
    this.execution(id)?.setWatches(list);
  }
  setProfiling(on: boolean) {
    for (const { session } of this.executions) session.setProfiling(on);
  }

  /**
   * Step Into/Over/Out. Global: o mundo segue parado e só este agente é despachado pelo agendador real
   * (os demais não emitem instruções; o relógio anda o tempo das ações dele). Individual: o resto do mundo continua.
   */
  debugStep(id: number, kind: StepKind, code: string, language: LanguageId = this.language) {
    assertLanguage(this.language, language);
    const session = this.execution(id);
    if (!session) return;
    if (this.debugMode === 'global' && (this.paused || this.executions.length > 1)) {
      this.paused = true;
      this.stepId = id;
    }
    if (this.world.asAdventurer(id, () => session.debugStep(kind, code))) this.started = true;
  }

  /** Continuar depois de uma parada; no modo global também solta o relógio. */
  resume(id: number) {
    const session = this.execution(id);
    if (!session) return;
    session.resumeDebug();
    if (this.debugMode === 'global') {
      this.paused = false;
      this.stepId = null;
    }
    this.started = true;
  }

  snapshot(): Snapshot {
    const snap = this.primary.snapshot();
    if (!this.world.has('guild_company') && this.executions.length === 1)
      return this.monitor && this.diagSnaps++ % 6 === 0 ? { ...snap, diag: this.diagnose() } : snap;
    const w = this.world.state;
    const g = w.guild;
    const selected = this.execution(this.selected) ?? this.primary;
    const active =
      selected === this.primary ? snap : this.world.asAdventurer(this.selected, () => selected.snapshot());
    const logs = snap.logs.map((line) => ({ adventurerId: 1, ...line }));
    const members = this.executions.map(({ id, session }) => {
      const member = g?.members[id - 2];
      const hero = member?.hero ?? w.hero;
      if (id !== 1) {
        const local = session === selected ? active.logs : session.drainLogs();
        logs.push(...local.map((line) => ({ adventurerId: id, ...line })));
      }
      return {
        id,
        name: member?.name ?? g?.primaryName ?? this.campaignName,
        role: member?.role ?? g?.primaryRole ?? '',
        status: session.runState,
        level: member?.level ?? w.level,
        hp: hero.hp,
        mana: hero.mana,
        nextTick: Number.isFinite(session.nextTick) ? session.nextTick : null,
        waiting: session.waitingFor,
        waitLabel: session.waitLabel,
        errorLine: session.diagnostics[0]?.line,
        ...(session.waitSince !== undefined ? { waitSince: session.waitSince } : {}),
        ...(session.prof.on ? { prof: session.prof.summary() } : {}),
      };
    });
    return {
      ...snap,
      logs,
      line: active.line,
      runState: active.runState,
      diagnostics: active.diagnostics,
      scopes: active.scopes,
      stats: active.stats,
      debug: active.debug,
      profile: active.profile,
      code: active.code,
      challenge: active.challenge,
      ...(this.monitor && this.diagSnaps++ % 6 === 0 ? { diag: this.diagnose() } : {}),
      guild: {
        selected: this.selected,
        paused: this.paused,
        debugMode: this.debugMode,
        name: g?.name ?? `Guilda de ${this.campaignName}`,
        capacity: Math.min(guildCapacity(w.techs), this.world.endgame.hasRule('guild_cap') ? 8 : 32),
        members,
        deadlocked: this.world.guildServices.deadlockedActors(),
      },
    };
  }

  private busyUntil(id: number): number {
    const guild = this.world.state.guild;
    if (!guild) return 0;
    if (id === FIRST_ADVENTURER) return guild.primaryBusyUntil;
    return guild.members[id - 2]?.busyUntil ?? 0;
  }

  private keepDuration(id: number, deadline: number) {
    const guild = this.world.state.guild!;
    if (id === FIRST_ADVENTURER) guild.primaryBusyUntil = deadline;
    else guild.members[id - 2]!.busyUntil = deadline;
  }

  advance(budget: number) {
    if (!this.started || (this.paused && this.stepId === null)) return;
    const w = this.world;
    if (this.executions.length === 1 && !w.state.base && (!w.state.chal || w.chal.nextDue() === Infinity)) {
      const before = w.state.tick;
      this.primary.advance(budget);
      if (this.primary.nextTick === Infinity) this.stepId = null;
      if (this.paused || (!w.state.base && (!w.state.chal || w.chal.nextDue() === Infinity))) return;
      budget -= w.state.tick - before;
    }
    const guild = w.state.guild;
    const end = w.state.tick + budget;
    const length = this.executions.length;
    while (w.state.tick < end) {
      const tick = w.state.tick;
      const resume = this.round?.tick === tick ? this.round : null;
      this.round = null;
      if (!resume) w.guildServices.expire();
      let due = Infinity;
      let dispatched = resume?.dispatched ?? 0;
      for (let i = 0; i < length; i++) {
        const { id, session } = this.executions[((guild?.cursor ?? 0) + i) % length]!;
        if (this.stepId !== null && id !== this.stepId) continue;
        const busy = this.busyUntil(id);
        if (session.nextTick <= tick && busy <= tick && (!resume || i >= resume.index)) {
          if (w.asAdventurer(id, () => session.pulse())) {
            dispatched++;
            this.dispatchedBy[id] = (this.dispatchedBy[id] ?? 0) + 1;
            if (++this.pulses === this.stopAfter) {
              if (guild && session.actionUntil > tick) this.keepDuration(id, session.actionUntil);
              this.round = { tick, index: i + 1, dispatched };
              return;
            }
          } else if (session.halts !== (this.halts.get(id) ?? 0)) {
            this.halts.set(id, session.halts);
            if (this.debugMode === 'global' || this.stepId === id) {
              // parada global antes do comando deste agente: os seguintes ainda não rodaram neste tick
              this.paused = true;
              this.stepId = null;
              this.round = { tick, index: i, dispatched };
              return;
            }
          }
          if (guild && session.actionUntil > tick) this.keepDuration(id, session.actionUntil);
        }
        const remaining = this.busyUntil(id);
        if (session.nextTick !== Infinity) due = Math.min(due, Math.max(session.nextTick, remaining));
        else if (remaining > tick) due = Math.min(due, remaining);
      }
      if (guild && dispatched > 1) {
        w.guildObjective('guild_parallel');
        guild.cursor = ((guild.cursor ?? 0) + 1) % length;
      }
      if (length === 32 && this.executions.every(({ session }) => session.runState === 'RUNNING')) {
        w.guildObjective('guild_32');
      }
      if (w.state.base && this.stepId === null) due = Math.min(due, w.base.nextDue());
      if (w.state.chal && this.stepId === null) due = Math.min(due, w.chal.nextDue());
      if (due === Infinity) {
        this.stepId = null;
        break;
      }
      due = Math.min(due, w.guildServices.nextDue());
      if (due - tick < 3 || w.skipIdle(Math.min(due, end) - tick) === 0) w.tick();
      if (this.monitor) {
        this.monitor.observe(w.state);
        this.timeline!.observeAgents(tick, this.agentWaits());
      }
    }
  }
}
