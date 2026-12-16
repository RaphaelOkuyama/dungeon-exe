import { create } from 'zustand';
import { ADVENTURER_FIELDS, type GameEvent, type RunStats, type WorldState } from '@dungeon/engine';
import type { LogLine, RunState, Snapshot } from './runtime/session';
import type { Diagnostic } from '@dungeon/scripting';
import type { Save, Settings } from './persistence/schema';
import {
  BASE_SAVE_VERSION,
  CHAL_SAVE_VERSION,
  DEFAULT_SETTINGS,
  EDU_SAVE_VERSION,
  ENDGAME_SAVE_VERSION,
  GUILD_SAVE_VERSION,
  SAVE_VERSION,
} from './persistence/schema';
import { getKv, putKv, putSave } from './persistence/db';
import { SaveTracker, saveOrdered } from './persistence/tracker';
import SimWorker from './workers/sim.worker?worker';
import type { ToWorker } from './workers/protocol';
import { codeHash, type BreakpointSpec, type StepKind } from './runtime/debugger';
import { defaultFileStub, mainFilename, normalizeFilename, resolveModules } from './runtime/modules';
import type { DebugMode } from './runtime/guildSession';
import type { PublicCase } from './education/catalog';

export type Screen = 'menu' | 'new' | 'load' | 'settings' | 'game';
export type Modal =
  | null
  | 'tree'
  | 'grimoire'
  | 'bestiary'
  | 'economy'
  | 'settings'
  | 'guild'
  | 'base'
  | 'library'
  | 'lab'
  | 'challenges'
  | 'academy'
  | 'endgame';
export interface DevTools {
  breakpoints: Record<number, BreakpointSpec[]>;
  watches: string[];
  profiling: boolean;
  diagnostics: boolean;
  mode: DebugMode;
}
export interface ArenaView {
  zoom: number;
  coords: boolean;
  follow: boolean;
  heatmap: boolean;
  pan: { x: number; y: number } | null;
}

interface GameStore {
  screen: Screen;
  modal: Modal;
  grimoirePage: string;
  campaign: Save | null;
  snapshot: Snapshot | null;
  prevStats: RunStats | null;
  campaignWorld: WorldState | null;
  challengeNotice: string;
  education: Snapshot['education'];
  genesis: Snapshot['genesis'];
  endgameNotice: string;
  academyLab: {
    scenario: PublicCase;
    agents: number;
    scripts: string[];
    contract?: string;
    caseIndex?: number;
  } | null;
  academyDrafts: Record<string, string[]>;
  editAcademyDraft: (contract: string, scripts: string[]) => void;
  openAcademyLab: (request: NonNullable<GameStore['academyLab']>) => void;
  runState: RunState;
  line: number | null;
  diagnostics: Diagnostic[];
  logs: LogLine[];
  code: string;
  files: Record<string, string>;
  activeFile: string;
  setActiveFile: (name: string) => void;
  addFile: (rawName: string) => string | null;
  deleteFile: (name: string) => void;
  selected: number;
  drafts: Record<number, string>;
  speed: number;
  settings: Settings;
  savedAt: number | null;
  dirty: boolean;
  view: ArenaView;
  tourOpen: boolean;
  setTourOpen: (open: boolean) => void;
  inspect: { x: number; y: number } | null;
  setView: (v: Partial<ArenaView>) => void;
  go: (s: Screen) => void;
  openModal: (m: Modal, page?: string) => void;
  startCampaign: (save: Save) => void;
  setCode: (c: string) => void;
  selectAdventurer: (id: number) => void;
  setSpeed: (n: number) => void;
  setSettings: (s: Settings) => void;
  send: (m: ToWorker) => void;
  run: () => void;
  step: () => void;
  save: () => Promise<void>;
  dev: DevTools;
  toggleBreakpoint: (line: number) => void;
  /** novas linhas (na ordem da lista) vindas das decorações rastreadas; `valid` diz se a linha ainda tem código */
  remapBreakpoints: (lines: number[], valid: (line: number) => boolean) => void;
  editBreakpoint: (line: number, patch: Partial<BreakpointSpec> | null) => void;
  setWatches: (list: string[]) => void;
  setProfiling: (on: boolean) => void;
  setDiagnostics: (on: boolean) => void;
  setDebugMode: (mode: DebugMode) => void;
  debugStep: (kind: StepKind) => void;
  debugResume: () => void;
}

const NO_DEV: DevTools = {
  breakpoints: {},
  watches: [],
  profiling: false,
  diagnostics: false,
  mode: 'global',
};

let worker: Worker | null = null;
let tracker = new SaveTracker();
const listeners = new Set<(e: GameEvent[]) => void>();
export const onGameEvents = (fn: (e: GameEvent[]) => void) => (
  listeners.add(fn),
  () => void listeners.delete(fn)
);

export const useGame = create<GameStore>((set, get) => ({
  screen: 'menu',
  modal: null,
  grimoirePage: 'attack',
  campaign: null,
  snapshot: null,
  prevStats: null,
  campaignWorld: null,
  challengeNotice: '',
  education: undefined,
  genesis: undefined,
  endgameNotice: '',
  academyLab: null,
  academyDrafts: {},
  editAcademyDraft: (contract, scripts) =>
    set((s) => ({ academyDrafts: { ...s.academyDrafts, [contract]: scripts } })),
  openAcademyLab: (academyLab) => set({ academyLab, modal: 'lab' }),
  runState: 'IDLE',
  line: null,
  diagnostics: [],
  logs: [],
  code: '',
  files: {},
  activeFile: 'main.py',
  selected: 1,
  drafts: {},
  speed: DEFAULT_SETTINGS.defaultSpeed,
  settings: DEFAULT_SETTINGS,
  savedAt: null,
  dirty: false,
  view: { zoom: 1, coords: false, follow: true, heatmap: false, pan: null },
  tourOpen: false,
  setTourOpen: (tourOpen) => set({ tourOpen }),
  inspect: null,
  dev: NO_DEV,
  toggleBreakpoint: (line) => {
    const { dev, selected } = get();
    const list = dev.breakpoints[selected] ?? [];
    const next = list.some((b) => b.line === line)
      ? list.filter((b) => b.line !== line)
      : list.length < 64
        ? [...list, { line, enabled: true }].sort((a, b) => a.line - b.line)
        : list;
    set({ dev: { ...dev, breakpoints: { ...dev.breakpoints, [selected]: next } } });
    syncBreakpoints(get());
    persistBreakpoints(get());
  },
  remapBreakpoints: (lines, valid) => {
    const { dev, selected } = get();
    const list = dev.breakpoints[selected] ?? [];
    if (lines.length !== list.length || lines.every((l, i) => l === list[i]!.line)) return;
    // política: a linha apagada (vazia) perde o breakpoint; dois que caem na mesma linha viram um
    const seen = new Set<number>();
    const next = list
      .map((b, i) => ({ ...b, line: lines[i]! }))
      .filter((b) => valid(b.line) && !seen.has(b.line) && (seen.add(b.line), true))
      .sort((a, b) => a.line - b.line);
    set({ dev: { ...dev, breakpoints: { ...dev.breakpoints, [selected]: next } } });
    persistBreakpoints(get());
  },
  editBreakpoint: (line, patch) => {
    const { dev, selected } = get();
    const list = (dev.breakpoints[selected] ?? []).flatMap((b) =>
      b.line !== line ? [b] : patch === null ? [] : [{ ...b, ...patch }],
    );
    set({ dev: { ...dev, breakpoints: { ...dev.breakpoints, [selected]: list } } });
    syncBreakpoints(get());
    persistBreakpoints(get());
  },
  setWatches: (watches) => {
    const list = watches.slice(0, 16);
    set((s) => ({ dev: { ...s.dev, watches: list } }));
    get().send({ type: 'watches', id: get().selected, list });
  },
  setProfiling: (profiling) => {
    set((s) => ({ dev: { ...s.dev, profiling } }));
    get().send({ type: 'profiling', on: profiling });
  },
  setDiagnostics: (diagnostics) => {
    set((s) => ({ dev: { ...s.dev, diagnostics } }));
    get().send({ type: 'diagnostics', on: diagnostics });
  },
  setDebugMode: (mode) => {
    set((s) => ({ dev: { ...s.dev, mode } }));
    get().send({ type: 'debug-mode', mode });
  },
  debugStep: (kind) => {
    const s = get();
    syncBreakpoints(s);
    s.send({ type: 'debug-step', id: s.selected, kind, code: s.code });
  },
  debugResume: () => get().send({ type: 'debug-resume', id: get().selected }),
  setView: (v) => set((s) => ({ view: { ...s.view, ...v } })),
  go: (screen) => {
    if (screen !== 'game') {
      worker?.terminate();
      worker = null;
    }
    set({ screen, modal: null });
  },
  openModal: (modal, page) =>
    set((s) => ({ modal, grimoirePage: page ?? s.grimoirePage, challengeNotice: '', academyLab: null })),
  startCampaign: (save) => {
    tracker = new SaveTracker();
    worker?.terminate();
    const activeWorker = new SimWorker();
    worker = activeWorker;
    activeWorker.onmessage = (ev: MessageEvent<Snapshot>) => {
      if (worker !== activeWorker) return;
      const snap = ev.data;
      if (snap.events.length) listeners.forEach((fn) => fn(snap.events));
      set((s) => {
        const member = snap.world.guild?.members[s.selected - 2];
        const view = member
          ? {
              ...snap,
              world: {
                ...snap.world,
                ...Object.fromEntries(ADVENTURER_FIELDS.map((field) => [field, member[field]])),
                dun: { ...snap.world.dun, active: member.dun.active },
                enc:
                  member.team && snap.world.enc
                    ? { ...snap.world.enc, hx: member.team.x, hy: member.team.y }
                    : member.enc,
              },
            }
          : snap;
        return {
          snapshot:
            !view.diag && s.dev.diagnostics && s.snapshot?.diag ? { ...view, diag: s.snapshot.diag } : view,
          campaignWorld: snap.world,
          challengeNotice: snap.challengeNotice ?? s.challengeNotice,
          education: snap.education ?? s.education,
          genesis: snap.genesis ?? s.genesis,
          endgameNotice: snap.endgameNotice ?? s.endgameNotice,
          runState: snap.runState,
          line: snap.line,
          diagnostics:
            snap.runState === 'ERROR' || snap.diagnostics.length
              ? snap.diagnostics
              : s.diagnostics.length && snap.runState === 'IDLE'
                ? []
                : snap.diagnostics,
          logs: snap.logs.length ? [...s.logs, ...snap.logs].slice(-300) : s.logs,
          dirty:
            (tracker.noteSnapshot(
              snap.rev,
              snap.events.length > 0 ||
                (!!(snap.world.guild || snap.world.base || snap.world.chal) &&
                  snap.world.tick !== s.campaignWorld?.tick) ||
                snap.world.chal?.next !== s.campaignWorld?.chal?.next ||
                snap.world.chal?.equipped !== s.campaignWorld?.chal?.equipped ||
                snap.world.chal?.artifacts.length !== s.campaignWorld?.chal?.artifacts.length ||
                Object.keys(snap.world.chal?.active ?? {}).length !==
                  Object.keys(s.campaignWorld?.chal?.active ?? {}).length ||
                (snap.world.guild?.members.length ?? 0) !== (s.campaignWorld?.guild?.members.length ?? 0) ||
                snap.world.guild?.services?.rev !== s.campaignWorld?.guild?.services?.rev ||
                snap.world.education?.rev !== s.campaignWorld?.education?.rev ||
                snap.world.endgame?.rev !== s.campaignWorld?.endgame?.rev ||
                (!!snap.world.endgame?.active && snap.world.tick !== s.campaignWorld?.tick),
            ),
            tracker.dirty),
        };
      });
    };
    const speed = save.settings.defaultSpeed;
    const main = mainFilename(save.language);
    const files = { ...(save.files ?? {}), [main]: save.code };
    set({
      screen: 'game',
      modal: null,
      campaign: save,
      view: { ...get().view, pan: null, zoom: 1 },
      code: save.code,
      files,
      activeFile: main,
      selected: 1,
      drafts: { 1: save.code },
      speed,
      settings: save.settings,
      snapshot: null,
      prevStats: null,
      campaignWorld: null,
      challengeNotice: '',
      education: undefined,
      genesis: undefined,
      endgameNotice: '',
      academyLab: null,
      academyDrafts: {},
      runState: 'IDLE',
      line: null,
      diagnostics: [],
      dirty: false,
      dev: NO_DEV,
      savedAt: save.updatedAt,
      logs: [
        { kind: 'info', text: `Campanha "${save.name}" carregada. Escreva código e pressione Executar.` },
      ],
    });
    get().send({
      type: 'init',
      world: save.world,
      speed,
      name: save.name,
      language: save.language,
      campaignId: save.id,
    });
    get().send({ type: 'files', files });
    void getKv(`bp:${save.id}`)
      .then((bp) => {
        if (!bp || typeof bp !== 'object' || get().campaign?.id !== save.id) return;
        set((st) => ({ dev: { ...st.dev, breakpoints: bp as DevTools['breakpoints'] } }));
        syncBreakpoints(get());
      })
      .catch(() => undefined);
  },
  setCode: (code) => {
    tracker.noteCode();
    const { selected, drafts, send, files, activeFile, campaign } = get();
    const main = mainFilename(campaign?.language ?? 'python');
    if (selected === 1) {
      const nextFiles = { ...files, [activeFile]: code };
      const nextDrafts = activeFile === main ? { ...drafts, 1: code } : drafts;
      set({ code, dirty: true, files: nextFiles, drafts: nextDrafts });
      send({ type: 'files', files: nextFiles });
      syncBreakpoints(get());
      return;
    }
    set({ code, dirty: true, drafts: { ...drafts, [selected]: code } });
    send({ type: 'code', id: selected, code });
    syncBreakpoints(get());
  },
  setActiveFile: (name) => {
    const { files } = get();
    if (files[name] === undefined) return;
    set({ activeFile: name, code: files[name]! });
  },
  addFile: (rawName) => {
    const { files, campaign, send } = get();
    const lang = campaign?.language ?? 'python';
    const name = normalizeFilename(rawName, lang);
    if (!name || files[name] !== undefined || Object.keys(files).length >= 16) return null;
    const stub = defaultFileStub(name, lang);
    const nextFiles = { ...files, [name]: stub };
    tracker.noteCode();
    set({ files: nextFiles, activeFile: name, code: stub, dirty: true });
    send({ type: 'files', files: nextFiles });
    return name;
  },
  deleteFile: (name) => {
    const { files, activeFile, campaign, send } = get();
    const main = mainFilename(campaign?.language ?? 'python');
    if (name === main || files[name] === undefined) return;
    const nextFiles = { ...files };
    delete nextFiles[name];
    const nextActive = activeFile === name ? main : activeFile;
    tracker.noteCode();
    set({ files: nextFiles, activeFile: nextActive, code: nextFiles[nextActive] ?? '', dirty: true });
    send({ type: 'files', files: nextFiles });
  },
  selectAdventurer: (id) => {
    const s = get();
    if (!s.snapshot?.guild?.members.some((member) => member.id === id)) return;
    set({
      selected: id,
      code: s.drafts[id] ?? s.campaignWorld?.guild?.members[id - 2]?.code ?? '',
      inspect: null,
      line: null,
      diagnostics: [],
    });
    s.send({ type: 'select', id });
    syncBreakpoints(get());
    get().send({ type: 'watches', id, list: s.dev.watches });
  },
  setSpeed: (speed) => {
    set({ speed });
    get().send({ type: 'speed', speed });
  },
  setSettings: (settings) => set({ settings }),
  send: (m) => {
    if (m.type === 'member') {
      tracker.noteCode();
      set({ dirty: true });
    }
    const language = get().campaign?.language;
    switch (m.type) {
      case 'run':
      case 'step':
      case 'code':
      case 'debug-step':
      case 'education-run':
        worker?.postMessage({ ...m, language: m.language === undefined ? language : m.language });
        break;
      case 'run-all':
        worker?.postMessage({ ...m, scripts: m.scripts.map((script) => ({ language, ...script })) });
        break;
      default:
        worker?.postMessage(m);
    }
  },
  run: () => {
    const s = get();
    if (s.snapshot && s.snapshot.stats.ticks > 0) set({ prevStats: s.snapshot.stats });
    const lang = s.campaign?.language ?? 'python';
    const resolved = s.selected === 1 ? resolveModules(s.code, s.files, lang) : s.code;
    syncBreakpoints(s);
    s.send({ type: 'run', code: resolved, id: s.selected });
  },
  step: () => {
    const s = get();
    const lang = s.campaign?.language ?? 'python';
    const resolved = s.selected === 1 ? resolveModules(s.code, s.files, lang) : s.code;
    s.send({ type: 'step', code: resolved, id: s.selected });
  },
  save: async () => {
    const { campaign, snapshot, drafts, files, settings, campaignWorld } = get();
    if (!campaign || !snapshot || !campaignWorld) return;
    const tk = tracker;
    const mark = tk.begin(snapshot.rev);
    const guild = campaignWorld.guild;
    const world = guild
      ? {
          ...campaignWorld,
          guild: {
            ...guild,
            members: guild.members.map((member) => ({
              ...member,
              code: drafts[member.id] ?? member.code,
            })),
          },
        }
      : campaignWorld;
    const next: Save = {
      ...campaign,
      saveVersion: world.endgame
        ? ENDGAME_SAVE_VERSION
        : world.education
          ? EDU_SAVE_VERSION
          : world.chal
            ? CHAL_SAVE_VERSION
            : world.base
              ? BASE_SAVE_VERSION
              : guild
                ? GUILD_SAVE_VERSION
                : SAVE_VERSION,
      code: drafts[1] ?? campaign.code,
      ...(Object.keys(files).length > 1 ? { files } : {}),
      settings,
      world,
      updatedAt: Date.now(),
    };
    const newest = await saveOrdered(tk, mark, () => putSave(next));
    if (tk !== tracker) return; // outra campanha foi aberta enquanto gravava
    set(newest ? { campaign: next, dirty: tk.dirty, savedAt: next.updatedAt } : { dirty: tk.dirty });
  },
}));

/** Breakpoints valem para a versão do código no editor; o motor só para se for a mesma versão em execução. */
function syncBreakpoints(s: GameStore) {
  const list = s.dev.breakpoints[s.selected] ?? [];
  s.send({ type: 'breakpoints', id: s.selected, hash: codeHash(s.code), list });
}

/** Breakpoints da campanha ficam no IndexedDB (kv), fora do save: são ferramenta, não progresso. */
function persistBreakpoints(s: GameStore) {
  if (s.campaign) void putKv(`bp:${s.campaign.id}`, s.dev.breakpoints).catch(() => undefined);
}
