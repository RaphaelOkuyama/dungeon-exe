/// <reference lib="webworker" />
import { CONFIG, DIFFICULTIES, REGISTRY } from '@dungeon/engine';
import { isAvailableLanguage, LEGACY_LANGUAGE } from '@dungeon/scripting';
import { GuildSession } from '../runtime/guildSession';
import { Session } from '../runtime/session';
import type { ToWorker } from './protocol';
import type { Snapshot } from '../runtime/session';

// Toda a simulação (motor + interpretador) vive aqui, longe da thread da UI.
// O worker NÃO é a sandbox: o código do jogador é só dado interpretado pelo runner.
Session.containInternal = true;
let session = new GuildSession();
let initializedCampaignId: string | undefined;
let speed = 4;
let carry = 0;
let last = performance.now();
let evaluation = 0;
let educationBusy = false;
let genesis: { paused: boolean; cancelled: boolean } | null = null;

const post = (
  challengeNotice?: string,
  education?: Snapshot['education'],
  endgame?: Pick<Snapshot, 'endgameNotice' | 'genesis'>,
) => {
  const snapshot = session.snapshot();
  if (challengeNotice !== undefined) snapshot.challengeNotice = challengeNotice;
  if (education !== undefined) snapshot.education = education;
  if (endgame) Object.assign(snapshot, endgame);
  postMessage(snapshot);
};

async function runGenesis(m: Extract<ToWorker, { type: 'genesis-run' }>) {
  if (genesis) return;
  const target = session;
  if (
    typeof m.manifest !== 'string' ||
    m.manifest.length > 260_000 ||
    (m.official && (target.world.state.experimental || target.world.state.endgame?.completed == null))
  ) {
    post(undefined, undefined, {
      genesis: { busy: false, notice: 'A tentativa oficial exige o Portal e um manifesto válido.' },
    });
    return;
  }
  const task = { paused: false, cancelled: false };
  genesis = task;
  post(undefined, undefined, { genesis: { busy: true } });
  try {
    const { evaluateGenesis } = await import('../endgame/genesis');
    const report = await evaluateGenesis(m.manifest, {
      language: target.language,
      paused: () => task.paused,
      cancelled: () => task.cancelled,
    });
    if (genesis !== task || session !== target) return;
    let reward = 0;
    if (m.official && !report.cancelled) {
      const { name, mode, seed, manifestHash, ticks, instructions, agents, approved } = report;
      reward = target.world.endgame.recordGenesis({
        name,
        mode,
        seed,
        manifestHash,
        ticks,
        instructions,
        agents,
        approved,
      });
    }
    post(undefined, undefined, { genesis: { busy: false, report, reward } });
  } catch (error) {
    if (genesis === task)
      post(undefined, undefined, {
        genesis: {
          busy: false,
          notice: error instanceof Error ? error.message.slice(0, 400) : 'O manifesto foi recusado.',
        },
      });
  } finally {
    if (genesis === task) genesis = null;
  }
}

async function assess(m: Extract<ToWorker, { type: 'education-run' }>) {
  if (educationBusy) return;
  if (session.world.state.experimental || !session.world.has('arcane_academy')) {
    post(undefined, { busy: false, notice: 'Adquira a Academia Arcana na Árvore do Conhecimento.' });
    return;
  }
  const target = session;
  const token = ++evaluation;
  const started = performance.now();
  const cancelled = () => token !== evaluation || performance.now() - started > 20_000;
  educationBusy = true;
  post(undefined, { busy: true });
  try {
    const [{ contractById, floorReady }, { evaluateContract, recordSubmission }] = await Promise.all([
      import('../education/catalog'),
      import('../education/judge'),
    ]);
    if (token !== evaluation) return;
    const contract = contractById(m.contract);
    if (!contract || !floorReady(contract, target.world.state.education)) {
      post(undefined, { busy: false, notice: 'Conclua o andar anterior para desbloquear o contrato.' });
      return;
    }
    if (
      !Array.isArray(m.scripts) ||
      m.scripts.length !== contract.agents ||
      m.scripts.some((code) => typeof code !== 'string' || code.length > 20_000) ||
      (m.publicIndex !== undefined && (!Number.isInteger(m.publicIndex) || m.publicIndex < 0))
    ) {
      post(undefined, { busy: false, notice: 'Seleção de casos ou scripts inválida.' });
      return;
    }
    const report = await evaluateContract(contract, m.scripts, {
      publicIndex: m.publicIndex,
      cancelled,
      language: session.language,
    });
    if (token !== evaluation) return;
    if (cancelled()) {
      post(undefined, {
        busy: false,
        notice: 'Avaliação interrompida pelo limite operacional. Tente novamente.',
      });
      return;
    }
    const receipt =
      m.publicIndex === undefined
        ? recordSubmission(target.world, contract, report, m.scripts, target.language)
        : undefined;
    post(undefined, { busy: false, report, reward: receipt?.reward });
  } catch {
    if (token === evaluation)
      post(undefined, { busy: false, notice: 'Falha interna do juiz. Tente novamente.' });
  } finally {
    if (token === evaluation) educationBusy = false;
  }
}

onmessage = (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  let challengeNotice: string | undefined;
  if (
    (m.type !== 'init' && 'language' in m && m.language !== undefined && m.language !== session.language) ||
    (m.type === 'run-all' &&
      m.scripts.some((script) => script.language !== undefined && script.language !== session.language))
  ) {
    session.primary.rejectSource('Linguagem do script incompatível com a campanha.');
    post();
    return;
  }
  switch (m.type) {
    case 'init': {
      const language = m.language === undefined ? LEGACY_LANGUAGE : m.language;
      if (
        !isAvailableLanguage(language) ||
        (m.campaignId && initializedCampaignId === m.campaignId && language !== session.language)
      ) {
        session.primary.rejectSource('Linguagem indisponível ou incompatível com a campanha.');
        break;
      }
      if (genesis) genesis.cancelled = true;
      genesis = null;
      evaluation++;
      educationBusy = false;
      session = new GuildSession(m.world, m.name, language);
      initializedCampaignId = m.campaignId;
      speed = m.speed;
      carry = 0;
      break;
    }
    case 'genesis-run':
      void runGenesis(m);
      return;
    case 'genesis-control':
      if (genesis) {
        if (m.action === 'cancel') genesis.cancelled = true;
        else genesis.paused = m.action === 'pause';
        post(undefined, undefined, { genesis: { busy: true, paused: genesis.paused } });
      }
      return;
    case 'endgame':
    case 'endgame-start':
    case 'endgame-events':
    case 'endgame-relic': {
      const system = session.world.endgame;
      let ok = false;
      if (m.type === 'endgame-events') ok = system.toggleEvents(m.enabled);
      else if (m.type === 'endgame-relic')
        ok = m.action === 'equip' ? system.equipRelic(m.relic) : !!m.relic && system.buyRelic(m.relic);
      else if (session.primary.runState === 'RUNNING' || session.primary.runState === 'PAUSED') {
        post(undefined, undefined, {
          endgameNotice: 'Interrompa o script do líder antes de trocar o contexto pelo painel.',
        });
        return;
      } else if (m.type === 'endgame-start') {
        ok = m.mode === 'abyss' ? system.startAbyss(m.difficulty) : system.startCombat(m.mode, m.difficulty);
      } else {
        switch (m.action) {
          case 'conclude':
            ok = system.conclude();
            break;
          case 'advance':
            ok = system.attempt?.mode === 'abyss' ? system.descend() : system.nextFight();
            break;
          case 'extract':
            ok = system.extract();
            break;
          case 'abandon':
            ok = system.abandon();
            break;
        }
      }
      post(undefined, undefined, {
        endgameNotice: ok ? 'Ação registrada.' : 'A ação ainda não está disponível.',
      });
      return;
    }
    case 'education-run':
      void assess(m);
      return;
    case 'education-cancel':
      evaluation++;
      educationBusy = false;
      post(undefined, { busy: false, notice: 'Avaliação cancelada.' });
      return;
    case 'files':
      session.setProjectFiles(m.files);
      return;
    case 'run':
      session.run(m.id ?? 1, m.code, m.language);
      break;
    case 'step':
      session.step(m.id ?? 1, m.code, m.language);
      break;
    case 'pause':
      session.pause(m.id ?? 1);
      break;
    case 'stop':
      session.stop(m.id ?? 1);
      break;
    case 'select':
      if (session.execution(m.id)) session.selected = m.id;
      break;
    case 'recruit':
      session.recruit(m.name);
      break;
    case 'member':
      session.editMember(m.id, m.name, m.role);
      break;
    case 'code':
      session.setCode(m.id, m.code, m.language);
      break;
    case 'world-pause':
      session.paused = m.paused;
      break;
    case 'run-all':
      session.paused = false;
      for (const script of m.scripts.slice(0, 32)) session.run(script.id, script.code, script.language);
      break;
    case 'stop-all':
      session.stopAll();
      break;
    case 'buy':
      session.primary.buy(m.id);
      break;
    case 'upgrade':
      session.primary.upgrade(m.id);
      break;
    case 'energy':
      session.world.asAdventurer(session.selected, () => session.primary.setEnergy(m.mode, m.reserve));
      break;
    case 'speed':
      speed = m.speed;
      break;
    case 'base-build':
      if (session.world.base.build(m.facility, m.x, m.y, m.rotated)) session.activateBase();
      break;
    case 'base-project': {
      const base = session.world.base;
      if (m.action === 'upgrade') {
        if (base.upgrade(m.id ?? 0)) session.activateBase();
      } else if (m.action === 'dismantle') base.dismantle(m.id ?? 0);
      else if (m.action === 'expand') base.expand();
      else session.activateBase();
      break;
    }
    case 'base-place':
      session.world.base.move(m.id, m.x, m.y, m.rotated);
      break;
    case 'base-control':
      if (m.action === 'pause') session.world.base.pause(m.id, m.value !== 0);
      else session.world.base.prioritize(m.id, m.value);
      session.activateBase();
      break;
    case 'challenge-enter':
    case 'challenge-leave': {
      const actor = session.execution(session.selected);
      if (!actor || actor.runState === 'RUNNING' || actor.runState === 'PAUSED') {
        challengeNotice = 'Interrompa o script deste aventureiro antes de trocar de contexto.';
        break;
      }
      challengeNotice = session.world.asAdventurer(session.selected, () => {
        const chal = session.world.chal;
        if (m.type === 'challenge-leave')
          return chal.leave() ? 'Tentativa encerrada.' : 'Nenhuma tentativa ativa.';
        if (
          !Object.hasOwn(REGISTRY, m.kind) ||
          !DIFFICULTIES.includes(m.difficulty) ||
          !Number.isInteger(m.level)
        )
          return 'Configuração de desafio inválida.';
        return chal.enter(m.kind, m.difficulty, m.level, { script: '', instructions: 0 }).message;
      });
      break;
    }
    case 'challenge-craft':
    case 'challenge-equip': {
      const chal = session.world.chal;
      const result = m.type === 'challenge-craft' ? chal.craft(m.id) : chal.equip(m.id);
      challengeNotice =
        result.message || (m.type === 'challenge-craft' ? 'Artefato forjado.' : 'Seleção atualizada.');
      break;
    }
    // ferramentas de desenvolvimento: só observam ou controlam a execução; nunca escrevem no mundo
    case 'breakpoints':
      session.setBreakpoints(m.id, m.hash, m.list.slice(0, 64));
      break;
    case 'watches':
      session.setWatches(m.id, m.list.slice(0, 16));
      break;
    case 'debug-step':
      session.debugStep(m.id, m.kind, m.code, m.language);
      break;
    case 'debug-resume':
      session.resume(m.id);
      break;
    case 'debug-mode':
      if (m.mode === 'global' || m.mode === 'individual') session.debugMode = m.mode;
      break;
    case 'profiling':
      session.setProfiling(m.on);
      break;
    case 'diagnostics':
      session.setDiagnostics(m.on);
      break;
  }
  last = performance.now();
  post(challengeNotice);
};

// Relógio de visualização: só decide QUANTOS ticks simular por quadro; as regras ficam no motor.
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(now - last, 250) / 1000;
  last = now;
  carry += dt * CONFIG.ticksPerSecond * speed;
  const ticks = Math.floor(carry);
  carry -= ticks;
  if (ticks <= 0 || !session.active) return;
  session.advance(ticks);
  post();
}, 33);
