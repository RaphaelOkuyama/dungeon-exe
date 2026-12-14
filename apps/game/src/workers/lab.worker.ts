/// <reference lib="webworker" />
import type { WorldState } from '@dungeon/engine';
import { LEGACY_LANGUAGE, runtimeFor, type LanguageId } from '@dungeon/scripting';
import { Session } from '../runtime/session';
import { LAB_LIMITS, buildScenario, copyCampaign, type ScenarioParams } from '../lab/scenarios';
import { LabRun, replayRun, validReplay, METRICS, type Replay } from '../lab/labRun';
import { contractById } from '../education/catalog';
import { prepareCase } from '../education/practice';
import {
  compareVariants,
  growth,
  runIntegration,
  runUnitTests,
  runMatrix,
  type Assertion,
  type MatrixAxes,
  type Variant,
} from '../lab/testing';

// Worker próprio do Laboratório: nenhuma referência ao mundo da campanha (recebe uma CÓPIA, por mensagem).
// Cancelar = a UI encerra este worker; nada aqui sobrevive.
Session.containInternal = true;

export interface WorldSpec {
  language?: LanguageId;
  scenario: string; // id do cenário ou 'campaign'
  params: Partial<ScenarioParams>;
  campaign?: WorldState;
  instructionLimit?: number;
  academy?: { contract: string; caseIndex: number };
}
export type ToLab =
  | { type: 'unit'; code: string; world: WorldSpec; ticks: number }
  | { type: 'integration'; world: WorldSpec; scripts: string[]; assertions: Assertion[]; ticks: number }
  | {
      type: 'compare';
      world: WorldSpec;
      variants: Variant[];
      seeds: number[];
      ticks: number;
      metrics: string[];
      agents: number;
    }
  | { type: 'growth'; code: string; world: WorldSpec; sizes: number[] }
  | { type: 'record'; world: WorldSpec; scripts: string[]; ticks: number; every: number }
  | { type: 'replay'; replay: unknown; pulses?: number }
  | { type: 'matrix'; world: WorldSpec; axes: MatrixAxes; code: string; assertions: Assertion[] }
  /** ramificação: reconstrói até `pulses`, reinicia os scripts (código possivelmente modificado) e grava de novo */
  | {
      type: 'branch';
      replay: unknown;
      pulses: number;
      scripts: string[];
      ticks: number;
      every: number;
      instructionLimit?: number;
    };

function publicParams(spec: WorldSpec) {
  const contract = spec.academy && contractById(spec.academy.contract);
  return contract ? (contract.cases[spec.academy!.caseIndex]?.params ?? {}) : {};
}

function worldOf(spec: WorldSpec, seed?: number, coins?: number): WorldState {
  const p = { ...spec.params, ...(seed !== undefined ? { seed } : {}) };
  if (spec.scenario !== 'campaign') {
    const contract = spec.academy && contractById(spec.academy.contract);
    const c = contract && contract.cases[spec.academy!.caseIndex];
    const st =
      contract && c && c.scenario === spec.scenario
        ? prepareCase(
            contract,
            {
              ...c,
              seed: p.seed ?? c.seed,
              params: { ...c.params, ...(p.challengeLevel && { sala: p.challengeLevel }) },
            },
            p.agents,
          )
        : buildScenario(spec.scenario, p);
    // recursos iniciais do experimento (só existe no mundo do laboratório)
    if (coins !== undefined) st.coins = Math.max(0, Math.min(1_000_000, Math.trunc(coins)));
    return st;
  }
  if (!spec.campaign) throw new Error('Nenhuma campanha aberta para copiar.');
  const r = copyCampaign(spec.campaign, p.seed ?? 1);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

/** Pontos navegáveis de um replay (comandos e checkpoints), para evento anterior/posterior. */
function marks(rec: Replay): { pulses: number; tick: number; label: string }[] {
  const all = [
    ...rec.commands.map((c) => ({
      pulses: c.pulses,
      tick: c.tick,
      label: `comando ${c.kind}${'agent' in c ? ' #' + String(c.agent) : ''}`,
    })),
    ...rec.checkpoints.map((c) => ({ pulses: c.pulses, tick: c.tick, label: 'checkpoint' })),
  ];
  return all.sort((a, b) => a.pulses - b.pulses).slice(0, 2000);
}

/** Resumo do fim de uma execução: métricas e estado legível de cada agente. */
function summary(run: LabRun) {
  const w = run.world.state;
  return {
    world: {
      tick: w.tick,
      coins: w.coins,
      hp: w.hero.hp,
      level: w.level,
      energy: w.energy,
      objectives: w.objectives.length,
    },
    tick: run.tick,
    pulses: run.guild.pulses,
    challenge: run.world.chal.view(1),
    metrics: Object.fromEntries(Object.keys(METRICS).map((k) => [k, METRICS[k]!.read(run)])),
    agents: run.guild.members.map((m) => ({
      id: m.id,
      state: m.session.runState,
      line: m.session.line,
      error: m.session.diagnostics[0]?.message ?? null,
      view: m.session.dbg.view(),
    })),
    asserts: run.asserts.slice(-200),
    trace: run.trace,
    traceDropped: run.traceDropped,
  };
}

onmessage = (ev: MessageEvent<ToLab>) => {
  const m = ev.data;
  const t0 = performance.now();
  try {
    const selected = 'world' in m ? m.world.language : undefined;
    const language = runtimeFor(selected === undefined ? LEGACY_LANGUAGE : selected).language;
    const desired =
      'world' in m ? m.world.instructionLimit : m.type === 'branch' ? m.instructionLimit : undefined;
    const instructions =
      typeof desired === 'number' && Number.isFinite(desired)
        ? Math.max(1, Math.min(LAB_LIMITS.instructions, Math.trunc(desired)))
        : LAB_LIMITS.instructions;
    let result: unknown;
    switch (m.type) {
      case 'unit':
        result = runUnitTests(m.code, () => worldOf(m.world), {
          language,
          budget: { ticks: m.ticks, instructions: Math.min(m.ticks, instructions) },
        });
        break;
      case 'integration':
        result = runIntegration(
          {
            id: 'integração',
            seed: m.world.params.seed ?? 1,
            world: () => worldOf(m.world),
            params: publicParams(m.world),
            language,
          },
          m.scripts,
          m.assertions,
          { budget: { ticks: m.ticks, ...('instructionLimit' in m.world ? { instructions } : {}) } },
        );
        break;
      case 'compare':
        result = compareVariants(
          m.world.scenario,
          (seed) => worldOf(m.world, seed),
          m.variants,
          m.seeds,
          m.ticks,
          m.metrics,
          {
            agents: m.agents,
            language,
            instructions,
            onCase: (done, total) => postMessage({ type: 'progress', done, total }),
          },
        );
        break;
      case 'growth':
        result = growth(m.code, () => worldOf(m.world), m.sizes, { language });
        break;
      case 'record': {
        const run = new LabRun(worldOf(m.world), publicParams(m.world), language);
        m.scripts.forEach((code, i) => run.command({ kind: 'run', agent: i + 1, code }));
        run.runTo(run.tick + m.ticks, m.every, instructions);
        run.checkpoint();
        result = { replay: run.replay(), summary: summary(run) };
        break;
      }
      case 'replay': {
        if (!validReplay(m.replay)) throw new Error('Arquivo de replay inválido ou de outro formato.');
        const rec = m.replay as Replay;
        const { run, check } = replayRun(
          rec,
          m.pulses !== undefined ? { stopAt: { pulses: m.pulses }, verify: false } : {},
        );
        result = { check, summary: summary(run), end: rec.end, seek: m.pulses ?? null, marks: marks(rec) };
        break;
      }
      case 'matrix': {
        result = runMatrix(
          m.axes,
          (p) =>
            worldOf(
              {
                ...m.world,
                params: {
                  ...m.world.params,
                  ...(p.agents ? { agents: p.agents } : {}),
                  ...(p.arena ? { arena: p.arena } : {}),
                },
              },
              p.seeds,
              p.coins,
            ),
          (p) => Array.from({ length: p.agents ?? m.world.params.agents ?? 1 }, () => m.code),
          m.assertions,
          (done, total) => postMessage({ type: 'progress', done, total }),
          language,
        );
        break;
      }
      case 'branch': {
        if (!validReplay(m.replay)) throw new Error('Arquivo de replay inválido ou de outro formato.');
        const { run: at, check } = replayRun(m.replay, { stopAt: { pulses: m.pulses }, verify: false });
        if (!check.ok) throw new Error(check.message);
        // reconstrução por replay: os interpretadores recomeçam do zero; o mundo é o do ponto escolhido
        const run = new LabRun(at.world.state, {}, at.guild.language);
        m.scripts.forEach((code, i) => run.command({ kind: 'run', agent: i + 1, code }));
        run.runTo(run.tick + m.ticks, m.every, instructions);
        run.checkpoint();
        const replay = run.replay();
        result = { replay, summary: summary(run), from: { pulses: m.pulses, tick: at.tick } };
        break;
      }
    }
    postMessage({ type: 'done', kind: m.type, result, ms: performance.now() - t0 });
  } catch (e) {
    postMessage({ type: 'error', kind: m.type, message: e instanceof Error ? e.message : String(e) });
  }
};
