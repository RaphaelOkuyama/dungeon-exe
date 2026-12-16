import type { World, WorldState } from './world';
import { WINDOW_TICKS, windowStat } from './economy';
import { FIRST_ADVENTURER } from './guild';
import { encounterDef } from './encounters';
import { generateValid, mix, type DunKind } from './dungeon';
import type { GameEvent } from './events';

export const CAMPAIGN_BOSSES = ['slime_king', 'skeleton_emperor', 'ancient_hydra'] as const;
export const ENDGAME_MODES = ['abyss', 'rush', 'arena'] as const;
export const ENDGAME_DIFFICULTIES = ['classic', 'endurance', 'master'] as const;
export const ENDGAME_RESULTS = ['extracted', 'victory', 'defeat', 'abandoned'] as const;
export const ENDGAME_VERSION = 1;
export const MAX_ABYSS_DEPTH = 1_000_000;
export const ABYSS_ARITIES: [string, [number, number]][] = [
  ['enter_abyss', [0, 1]],
  ['get_abyss_depth', [0, 0]],
  ['get_abyss_modifiers', [0, 0]],
  ['get_abyss_objective', [0, 0]],
  ['get_extraction_state', [0, 0]],
  ['can_descend', [0, 0]],
  ['descend', [0, 0]],
  ['extract', [0, 0]],
];
export const ENDGAME_COMBAT_ARITIES: [string, [number, number]][] = [
  ['enter_boss_rush', [0, 1]],
  ['enter_arcane_arena', [0, 1]],
  ['continue_endgame', [0, 0]],
  ['get_endgame_stage', [0, 0]],
  ['get_endgame_supplies_left', [0, 0]],
  ['get_active_events', [0, 0]],
  ['get_event_type', [1, 1]],
  ['get_event_duration', [1, 1]],
  ['get_event_modifiers', [1, 1]],
  ['forecast_event', [0, 0]],
];
const ARENA_STAGES = {
  classic: ['arcane_duel'],
  endurance: ['arcane_pair', 'arcane_crossfire'],
  master: ['arcane_pair', 'arcane_crossfire', 'arcane_wave'],
} as const;
const SUPPLIES = { classic: 9, endurance: 5, master: 3 } as const;
export type EndgameDifficulty = (typeof ENDGAME_DIFFICULTIES)[number];
export type EndgameMode = (typeof ENDGAME_MODES)[number];
export type EndgameResult = (typeof ENDGAME_RESULTS)[number];
export const NG_RULES = [
  'slow_respawn',
  'closed_market',
  'unstable_energy',
  'guild_cap',
  'scarce_resources',
  'complex_expeditions',
] as const;
export type NewGameRule = (typeof NG_RULES)[number];
/** Ficha de cada regra do New Game+: identificador estável, efeito real, compatibilidade, desbloqueio e impacto. */
export const NG_RULE_INFO: Record<
  NewGameRule,
  { name: string; effect: string; impact: string; unlock: string; incompatible: readonly NewGameRule[] }
> = {
  slow_respawn: {
    name: 'Migração lenta',
    effect: 'Slimes demoram 60 ticks a mais para voltar após o primeiro.',
    impact: 'Menos gelatina por minuto no início.',
    unlock: 'Portal concluído.',
    incompatible: [],
  },
  closed_market: {
    name: 'Mercado indisponível',
    effect: 'Compra e venda ficam suspensas. Produza os insumos.',
    impact: 'Toda cadeia precisa ser autossuficiente.',
    unlock: 'Portal concluído.',
    incompatible: [],
  },
  unstable_energy: {
    name: 'Energia instável',
    effect: 'Ações físicas custam 15% mais ticks.',
    impact: 'Rotinas ficam mais lentas; otimizar instruções compensa.',
    unlock: 'Portal concluído.',
    incompatible: [],
  },
  guild_cap: {
    name: 'Guilda enxuta',
    effect: 'No máximo 8 aventureiros (o líder e 7 recrutas).',
    impact: 'Coordenação com menos agentes; Gênesis Absoluto fica indisponível na campanha.',
    unlock: 'Portal concluído.',
    incompatible: [],
  },
  scarce_resources: {
    name: 'Recursos escassos',
    effect: 'Cada coleta de gelatina rende 25% a menos (mínimo 1).',
    impact: 'Economia inicial mais lenta.',
    unlock: 'Portal concluído.',
    incompatible: [],
  },
  complex_expeditions: {
    name: 'Expedições complexas',
    effect: 'Labirintos criados ganham 2 células de lado (até 15).',
    impact: 'Rotas mais longas e mais exposição ao Minotauro.',
    unlock: 'Portal concluído.',
    incompatible: [],
  },
};
export const ENDGAME_EVENTS = {
  migration: {
    name: 'Migração',
    effect: 'O respawn dos slimes demora 60 ticks a mais.',
    goal: 5,
    signal: 'ENEMY_DEFEATED',
  },
  overload: {
    name: 'Sobrecarga arcana',
    effect: 'Ações físicas custam 15% mais ticks.',
    goal: 2,
    signal: 'ITEM_CRAFTED',
  },
  embargo: {
    name: 'Feira interrompida',
    effect: 'Compra e venda ficam suspensas.',
    goal: 2,
    signal: 'BASE_CHANGED',
  },
  tremor: {
    name: 'Instabilidade subterrânea',
    effect: 'Ruínas e água custam mais ticks de deslocamento.',
    goal: 1,
    signal: 'DUN',
  },
  scarcity: {
    name: 'Escassez de insumos',
    effect: 'Receitas industriais custam 50% mais insumos.',
    goal: 2,
    signal: 'BASE_CHANGED',
  },
  trade_shift: {
    name: 'Alteração comercial',
    effect: 'O mercado paga 25% menos nas vendas e cobra 25% mais nas compras.',
    goal: 8,
    signal: 'ENEMY_DEFEATED',
  },
  industrial_stop: {
    name: 'Interrupção industrial',
    effect: 'Lotes novos demoram 50% mais para ficar prontos.',
    goal: 1,
    signal: 'BASE_CHANGED',
  },
  portal_instability: {
    name: 'Instabilidade de portal',
    effect: 'Descer no Abismo exige pelo menos 75% da vida.',
    goal: 1,
    signal: 'DUN',
  },
} as const;
export type EndgameEventKind = keyof typeof ENDGAME_EVENTS;
const EVENT_KEYS = Object.keys(ENDGAME_EVENTS) as EndgameEventKind[];
export const RELICS = [
  {
    id: 'oracle',
    name: 'Relíquia da Antecipação',
    price: 40,
    requirement: 'portal',
    effect: 'Mostra o tipo e o tick do próximo evento.',
  },
  {
    id: 'lantern',
    name: 'Lanterna Abissal',
    price: 50,
    requirement: 'abyss',
    effect: 'Aumenta em uma célula a visão no Abismo.',
  },
  {
    id: 'boots',
    name: 'Botas de Basalto',
    price: 65,
    requirement: 'abyss',
    effect: 'Reduz o custo de água e ruínas no Abismo.',
  },
  {
    id: 'satchel',
    name: 'Bolsa do Intendente',
    price: 80,
    requirement: 'rush',
    effect: 'Leva duas doses a mais à sequência de combate.',
  },
  {
    id: 'anchor',
    name: 'Âncora Dimensional',
    price: 80,
    requirement: 'abyss',
    effect: 'Acrescenta cinco moedas a cada extração consolidada.',
  },
  {
    id: 'aegis',
    name: 'Égide do Retorno',
    price: 95,
    requirement: 'arena',
    effect: 'Recupera dez pontos de vida em cada intervalo de combate.',
  },
  {
    id: 'prism',
    name: 'Prisma da Vigília',
    price: 95,
    requirement: 'rush',
    effect: 'Restaura seis pontos de mana nos intervalos de combate.',
  },
  {
    id: 'heart',
    name: 'Coração do Abismo',
    price: 120,
    requirement: 'deep',
    effect: 'Acrescenta dez moedas ao completar cada andar a partir do quinto.',
  },
] as const;
export type RelicId = (typeof RELICS)[number]['id'];
export const GENESIS_MODES = ['apprentice', 'specialist', 'master', 'absolute', 'endurance'] as const;
export type GenesisMode = (typeof GENESIS_MODES)[number];
export interface GenesisReceipt {
  name: string;
  mode: GenesisMode;
  seed: number;
  manifestHash: string;
  ticks: number;
  instructions: number;
  agents: number;
  approved: boolean;
  reward: number;
}

export interface EndgameEvent {
  id: number;
  type: EndgameEventKind;
  started: number;
  ends: number;
  progress: number;
}

export interface EndgameAttempt {
  id: number;
  version: 1;
  mode: EndgameMode;
  difficulty: EndgameDifficulty;
  seed: number;
  actor: typeof FIRST_ADVENTURER;
  started: number;
  stage: number;
  cleared: number;
  status: 'active' | 'checkpoint';
  damage: number;
  dealt: number;
  moves: number;
  instructions: number;
  participants: number[];
  supplies: number;
  pending: number;
  modifiers: string[];
  relic: RelicId | null;
}

export interface EndgameRecord extends Omit<EndgameAttempt, 'status' | 'pending'> {
  ended: number;
  result: EndgameResult;
  coins: number;
}

export interface EndgameProgress {
  completed: number | null;
  next: number;
  rev: number;
  active: EndgameAttempt | null;
  history: EndgameRecord[];
  records: Record<string, EndgameRecord>;
  events: { next: number; due: number; active: EndgameEvent | null; completed: number } | null;
  relics: RelicId[];
  equipped: RelicId | null;
  genesis: GenesisReceipt[];
  genesisClaims: GenesisMode[];
  origin?: { name: string; seed: number; rules: NewGameRule[] };
}

export const newEndgame = (): EndgameProgress => ({
  completed: null,
  next: 1,
  rev: 0,
  active: null,
  history: [],
  records: {},
  events: null,
  relics: [],
  equipped: null,
  genesis: [],
  genesisClaims: [],
});

export function endgameRecordKey(a: Pick<EndgameAttempt, 'mode' | 'difficulty' | 'relic'>): string {
  return [a.mode, a.difficulty, a.relic ?? 'none'].join(':');
}

export function endgameAchievements(w: WorldState) {
  const p = w.endgame;
  const best = Object.values(p?.records ?? {});
  const maxAbyss = Math.max(0, ...best.filter((rec) => rec.mode === 'abyss').map((rec) => rec.cleared));
  return [
    { label: 'Primeira instrução', earned: w.introDone },
    { label: 'Lua de gelatina', earned: w.eco.ledger.produced.jelly >= 100 },
    { label: 'Energia renovável', earned: w.eco.ledger.produced.energy >= 32 },
    { label: 'Cripta restaurada', earned: !!w.dun.sites['crypt']?.completed },
    { label: 'Caverna atravessada', earned: !!w.dun.sites['crystal']?.completed },
    { label: 'Labirinto resolvido', earned: !!w.dun.sites['maze']?.completed },
    { label: 'Ouro ancestral', earned: w.eco.ledger.produced.ancient > 0 },
    ...CAMPAIGN_BOSSES.map((id) => ({ label: encounterDef(id)!.name, earned: !!w.encMeta.done[id]?.wins })),
    ...[2, 4, 8, 16, 32].map((n) => ({
      label: 'Guilda de ' + n,
      earned: (w.guild?.members.length ?? 0) + 1 >= n,
    })),
    { label: 'Primeira planta', earned: !!w.base?.facilities.some((f) => f.level > 0) },
    { label: 'Primeiro lote entregue', earned: !!w.base?.jobs?.some((j) => j.state === 'COMPLETED') },
    {
      label: 'Primeira vitória nos Desafios',
      earned: !!w.chal?.history.some((h) => h.status === 'COMPLETED'),
    },
    { label: 'Primeiro artefato', earned: !!w.chal?.artifacts.length },
    ...[1, 5, 15, 30].map((n) => ({ label: 'Torre · andar ' + n, earned: (w.education?.tower ?? 0) >= n })),
    { label: 'Primeiro ouro da Academia', earned: Object.values(w.education?.claims ?? {}).includes('gold') },
    { label: 'Portal das Três Marcas', earned: p?.completed != null },
    ...[1, 5, 10, 25, 50].map((n) => ({ label: 'Extração · profundidade ' + n, earned: maxAbyss >= n })),
    ...ENDGAME_DIFFICULTIES.flatMap((difficulty) =>
      (['rush', 'arena'] as const).map((mode) => ({
        label: (mode === 'rush' ? 'Boss Rush' : 'Arena Arcana') + ' · ' + difficulty,
        earned: best.some((r) => r.mode === mode && r.difficulty === difficulty && r.result === 'victory'),
      })),
    ),
    { label: 'Primeira relíquia', earned: !!p?.relics.length },
    { label: 'Resposta a eventos', earned: !!p?.events?.completed },
    { label: 'Renascimento', earned: !!p?.origin },
    { label: 'Gênesis Absoluto', earned: !!p?.genesisClaims.includes('absolute') },
  ];
}

export function campaignRequirements(w: WorldState) {
  const base = [
    ...CAMPAIGN_BOSSES.map((id) => ({
      id,
      label: encounterDef(id)!.name,
      done: (w.encMeta.done[id]?.wins ?? 0) > 0,
    })),
    {
      id: 'expedition',
      label: 'Concluir uma expedição de masmorra',
      done: Object.entries(w.dun.sites).some(([key, site]) => key !== 'abyss' && site.completed > 0),
    },
  ];
  if ((w.economyVersion ?? 1) >= 2) {
    const crystalsMin = windowStat(w.eco.ledger, w.tick, 'crystals', WINDOW_TICKS.minute).produced;
    const coresMin = windowStat(w.eco.ledger, w.tick, 'cores', WINDOW_TICKS.minute).produced;
    const bonesMin = windowStat(w.eco.ledger, w.tick, 'bones', WINDOW_TICKS.minute).produced;
    const done = (w.mastery?.throughputMet ?? 0) >= 1 || crystalsMin >= 12 || coresMin >= 8 || bonesMin >= 20;
    base.push({
      id: 'throughput',
      label: 'Vazão sustentada (≥ 12 cristais, 8 núcleos ou 20 ossos no último minuto)',
      done,
    });
  }
  return base;
}

/**
 * Modificadores do Abismo. Os três primeiros mantêm o sorteio original; os demais entram por profundidade, com
 * pré-requisitos (`needs`) e exclusões declaradas. Todos são consultáveis por `get_abyss_modifiers()`.
 */
export const ABYSS_MODIFIERS = [
  { name: 'Névoa profunda', tier: 4, text: 'Visão reduzida em 2 células (mínimo 2).' },
  { name: 'Rotas ponderadas', tier: 7, text: 'Entulho e água custam +40% de movimento.' },
  { name: 'Caçada', tier: 8, text: 'O Minotauro patrulha o labirinto.', kinds: ['maze'] },
  { name: 'Armadilhas afiadas', tier: 6, text: 'Armadilhas causam +50% de dano.' },
  { name: 'Chão incandescente', tier: 6, text: 'Lava causa o dobro de dano.' },
  { name: 'Veneno persistente', tier: 8, text: 'Veneno do terreno e de dardos ganha +2 de potência.' },
  { name: 'Energia instável', tier: 9, text: 'Ações custam +15% de ticks no andar.' },
  { name: 'Carga limitada', tier: 9, text: 'No máximo 3 consumíveis por tentativa no Abismo.' },
  { name: 'Passos pesados', tier: 10, text: 'Todo movimento custa +25%.', excludes: ['Rotas ponderadas'] },
  {
    name: 'Pressão crescente',
    tier: 12,
    text: 'A cada 40 movimentos no andar, dano de lava e armadilhas +10% (até +100%).',
  },
  {
    name: 'Guarda arcana',
    tier: 12,
    text: 'O Minotauro só sofre dano integral em recuperação; fora dela, metade.',
    needs: 'Caçada',
  },
  {
    name: 'Resistência adaptativa',
    tier: 14,
    text: 'O Minotauro reduz à metade o dano do mesmo tipo do golpe anterior.',
    needs: 'Caçada',
    excludes: ['Guarda arcana'],
  },
] as const satisfies readonly {
  name: string;
  tier: number;
  text: string;
  kinds?: readonly DunKind[];
  needs?: string;
  excludes?: readonly string[];
}[];
export type AbyssModifier = (typeof ABYSS_MODIFIERS)[number]['name'];
export const abyssModifierInfo = (name: string) => ABYSS_MODIFIERS.find((m) => m.name === name);

/** Elites do Abismo: a cada 5 andares a partir do nível 11 de dificuldade, o andar é um combate. */
export const ABYSS_ELITES = [
  'abyss_prism',
  'abyss_hunter',
  'abyss_pack',
  'abyss_leech',
  'abyss_weaver',
  'abyss_mirror',
] as const;

/** Modificadores compatíveis entre si para o andar (determinístico pelo `floorSeed`). */
export function pickAbyssModifiers(floorSeed: number, tier: number, kind: DunKind): string[] {
  const chosen: string[] = [
    ...(tier >= 4 && floorSeed % 2 === 0 ? ['Névoa profunda'] : []),
    ...(tier >= 7 && floorSeed % 3 !== 2 ? ['Rotas ponderadas'] : []),
    ...(kind === 'maze' && tier >= 8 ? ['Caçada'] : []),
  ];
  const cap = Math.min(6, 2 + Math.floor(tier / 10));
  ABYSS_MODIFIERS.slice(3).forEach((m, i) => {
    const info = m as { needs?: string; excludes?: readonly string[] };
    if (
      chosen.length < cap &&
      tier >= m.tier &&
      mix(floorSeed, 101 + i) % 3 === 0 &&
      (!info.needs || chosen.includes(info.needs)) &&
      !(info.excludes ?? []).some((x) => chosen.includes(x)) &&
      !chosen.some((c) =>
        (abyssModifierInfo(c) as { excludes?: readonly string[] })?.excludes?.includes(m.name),
      )
    )
      chosen.push(m.name);
  });
  return chosen;
}

export function abyssFloor(a: Pick<EndgameAttempt, 'seed' | 'stage' | 'difficulty'>) {
  const { seed, stage, difficulty } = a;
  const tier = stage + (difficulty === 'master' ? 8 : difficulty === 'endurance' ? 3 : 0);
  const floorSeed = mix(seed, stage);
  const kind: DunKind = tier < 3 ? 'crypt' : (['maze', 'crystal', 'crypt'] as const)[floorSeed % 3]!;
  const size = kind === 'maze' ? Math.min(15, 5 + 2 * Math.floor(tier / 6)) : 0;
  const elite = tier >= 11 && stage % 5 === 0 ? ABYSS_ELITES[mix(floorSeed, 7) % ABYSS_ELITES.length]! : null;
  const modifiers = elite ? [] : pickAbyssModifiers(floorSeed, tier, kind);
  return {
    stage,
    kind,
    size,
    seed: floorSeed,
    modifiers,
    elite,
    objective: elite
      ? 'Derrote a elite: ' + encounterDef(elite)!.name + '.'
      : kind === 'maze'
        ? 'Recolha o tesouro e retorne à entrada.'
        : 'Encontre a saída e interaja com ela.',
    reward: 12 + Math.min(stage, 100) * 3 + modifiers.length * 4,
  };
}

export class EndgameSystem {
  constructor(private readonly world: World) {}

  conclude(): boolean {
    const w = this.world.state;
    if (w.experimental || w.endgame?.completed != null || !campaignRequirements(w).every((r) => r.done))
      return false;
    const progress = (w.endgame ??= newEndgame());
    progress.completed = w.tick;
    progress.rev++;
    this.world.deposit('coins', 80);
    this.world.endgameObjective('endgame_portal');
    return true;
  }

  get attempt() {
    const active = this.world.state.endgame?.active;
    return active?.actor === this.world.adventurerId ? active : null;
  }

  eventKind(sequence: number): EndgameEventKind {
    return EVENT_KEYS[mix(this.world.state.seed, sequence) % EVENT_KEYS.length]!;
  }

  get event() {
    return this.world.state.endgame?.events?.active ?? null;
  }

  toggleEvents(on: boolean): boolean {
    const p = this.world.state.endgame;
    if (!p || p.completed === null || this.world.state.experimental || p.events?.active) return false;
    if (on && !p.events?.due) {
      p.events ??= { next: 1, due: 0, active: null, completed: 0 };
      p.events.due = this.world.state.tick + 900;
    } else if (!on && p.events) p.events.due = 0;
    else return false;
    p.rev++;
    return true;
  }

  nextDue(): number {
    const p = this.world.state.endgame?.events;
    return p?.active?.ends ?? (p?.due || Infinity);
  }

  advanceEvent() {
    const w = this.world.state;
    const p = w.endgame!;
    const events = p.events!;
    if (events.active) {
      if (events.active.progress >= ENDGAME_EVENTS[events.active.type].goal) {
        events.completed++;
        this.world.deposit('coins', 15);
        this.world.endgameObjective('endgame_event');
      }
      events.active = null;
      events.due = w.tick + 2400 + (mix(w.seed, events.next) % 1000);
    } else if (events.due) {
      const id = events.next++;
      events.active = { id, type: this.eventKind(id), started: w.tick, ends: w.tick + 1800, progress: 0 };
    }
    p.rev++;
  }

  observe(e: GameEvent) {
    const a = this.event;
    if (
      !a ||
      e.type !== ENDGAME_EVENTS[a.type].signal ||
      (e.type === 'BASE_CHANGED' && e.kind !== 'collected') ||
      (e.type === 'DUN' && e.kind !== 'complete')
    )
      return;
    a.progress++;
    this.world.state.endgame!.rev++;
  }

  hasRule(rule: NewGameRule): boolean {
    return this.world.state.endgame?.origin?.rules.includes(rule) ?? false;
  }

  eligibleRelic(id: RelicId): boolean {
    const p = this.world.state.endgame;
    const relic = RELICS.find((r) => r.id === id);
    if (!p || p.completed === null || !relic) return false;
    if (relic.requirement === 'portal') return true;
    return Object.values(p.records).some((r) =>
      relic.requirement === 'deep' ? r.mode === 'abyss' && r.cleared >= 5 : r.mode === relic.requirement,
    );
  }

  buyRelic(id: RelicId): boolean {
    const p = this.world.state.endgame;
    const relic = RELICS.find((r) => r.id === id);
    if (
      !p ||
      !relic ||
      p.active ||
      p.relics.includes(id) ||
      !this.eligibleRelic(id) ||
      !this.world.spend({ coins: relic.price })
    )
      return false;
    p.relics.push(id);
    p.rev++;
    this.world.endgameObjective('endgame_relic');
    return true;
  }

  equipRelic(id: RelicId | null): boolean {
    const p = this.world.state.endgame;
    if (!p || p.active || (id !== null && !p.relics.includes(id))) return false;
    p.equipped = id;
    p.rev++;
    return true;
  }

  recordGenesis(result: Omit<GenesisReceipt, 'reward'>): number {
    const p = this.world.state.endgame;
    if (!p || p.completed === null || this.world.state.experimental) return 0;
    let reward = 0;
    if (result.approved && !p.genesisClaims.includes(result.mode)) {
      reward = this.world.deposit('coins', 30 + GENESIS_MODES.indexOf(result.mode) * 30);
      p.genesisClaims.push(result.mode);
      this.world.endgameObjective('endgame_genesis');
    }
    p.genesis.unshift({ ...result, reward });
    p.genesis.length = Math.min(p.genesis.length, 24);
    p.rev++;
    return reward;
  }

  startAbyss(difficulty: EndgameDifficulty): boolean {
    const attempt = this.begin('abyss', difficulty);
    if (!attempt) return false;
    if (this.openFloor(attempt)) return true;
    this.finish('abandoned');
    return false;
  }

  private openFloor(a: EndgameAttempt): boolean {
    const floor = abyssFloor(a);
    if (floor.elite) {
      const previous = a.modifiers;
      a.modifiers = [];
      if (this.world.encSys.enterEndgame(floor.elite).ok) return true;
      a.modifiers = previous;
      return false;
    }
    const g = generateValid('abyss-' + a.stage, floor.kind, floor.seed, floor.size);
    if (!g.site) return false;
    if (!floor.modifiers.includes('Caçada')) g.site.mino = null;
    const previous = a.modifiers;
    a.modifiers = floor.modifiers;
    if (this.world.dunSys.enterGenerated('abyss', g.site).ok) return true;
    a.modifiers = previous;
    return false;
  }

  canDescend(): boolean {
    const a = this.attempt;
    const w = this.world.state;
    return (
      a?.mode === 'abyss' &&
      a.status === 'checkpoint' &&
      a.stage < MAX_ABYSS_DEPTH &&
      w.hero.hp > 0 &&
      (this.event?.type !== 'portal_instability' || w.hero.hp * 4 >= this.world.stat('maxHealth') * 3) &&
      !w.dun.active &&
      !w.enc?.active &&
      !w.training.active &&
      !this.world.chal.inside()
    );
  }

  descend(): boolean {
    const a = this.attempt;
    if (!a || !this.canDescend()) return false;
    a.stage++;
    a.status = 'active';
    if (!this.openFloor(a)) {
      a.stage--;
      a.status = 'checkpoint';
      return false;
    }
    this.world.state.endgame!.rev++;
    return true;
  }

  extract(): boolean {
    const a = this.attempt;
    if (a?.mode !== 'abyss' || a.status !== 'checkpoint') return false;
    if (a.relic === 'anchor') a.pending += 5;
    const ok = this.finish('extracted');
    if (ok && a.cleared > 0) this.world.endgameObjective('endgame_extract');
    return ok;
  }

  abandon(): boolean {
    const a = this.attempt;
    if (!a) return false;
    if (a.mode === 'abyss' && this.world.state.dun.active === 'abyss') return this.world.dunSys.leave().ok;
    if (this.combatFor(this.world.state.enc?.id ?? '')) return this.world.encSys.leave().ok;
    return this.finish('abandoned');
  }

  startCombat(mode: 'rush' | 'arena', difficulty: EndgameDifficulty): boolean {
    const a = this.begin(mode, difficulty);
    if (!a) return false;
    a.modifiers =
      difficulty === 'classic' && mode === 'rush'
        ? ['Recuperação parcial entre chefes']
        : ['Suprimentos compartilhados'];
    if (this.openFight(a)) return true;
    this.finish('abandoned');
    return false;
  }

  private fightList(a: EndgameAttempt): readonly string[] {
    return a.mode === 'rush' ? CAMPAIGN_BOSSES : ARENA_STAGES[a.difficulty];
  }

  private openFight(a: EndgameAttempt): boolean {
    const id = this.fightList(a)[a.stage - 1];
    return id !== undefined && this.world.encSys.enterEndgame(id).ok;
  }

  nextFight(): boolean {
    const a = this.attempt;
    if (!a || a.mode === 'abyss' || a.status !== 'checkpoint') return false;
    a.stage++;
    a.status = 'active';
    if (!this.openFight(a)) {
      a.stage--;
      a.status = 'checkpoint';
      return false;
    }
    this.world.state.endgame!.rev++;
    return true;
  }

  combatFor(id: string) {
    const a = this.world.state.endgame?.active;
    if (!a || a.status !== 'active') return null;
    const target = a.mode === 'abyss' ? abyssFloor(a).elite : this.fightList(a)[a.stage - 1];
    return target === id && (a.actor === this.world.adventurerId || this.world.isEncounterGuest) ? a : null;
  }

  teamLimit() {
    const a = this.world.state.endgame?.active;
    if (a?.mode !== 'arena' || a.status !== 'active') return 4;
    return a.difficulty === 'classic' ? 1 : a.difficulty === 'endurance' ? 2 : 4;
  }

  noteParticipant(id: number) {
    const a = this.world.state.endgame?.active;
    if (a && a.mode !== 'abyss' && a.status === 'active' && !a.participants.includes(id))
      a.participants.push(id);
  }

  suppliesLeft(): number | null {
    const a = this.attempt ?? this.combatFor(this.world.state.enc?.id ?? '');
    if (a?.mode === 'abyss')
      return a.modifiers.includes('Carga limitada') && this.world.state.dun.active === 'abyss'
        ? Math.max(0, 3 - a.supplies)
        : null;
    return a ? Math.max(0, SUPPLIES[a.difficulty] + (a.relic === 'satchel' ? 2 : 0) - a.supplies) : null;
  }

  noteSupply() {
    const a = this.attempt ?? this.combatFor(this.world.state.enc?.id ?? '');
    if (a) a.supplies++;
  }

  /** Luta encerrada por um aliado convidado: fecha no contexto do líder quando a fachada volta a ele. */
  private deferred:
    [result: 'VICTORY' | 'DEFEAT' | 'LEFT', run: { moves: number; taken: number; dealt: number }] | null =
    null;

  flushDeferred() {
    const d = this.deferred;
    this.deferred = null;
    if (d) this.fightEnded(...d);
  }

  fightEnded(result: 'VICTORY' | 'DEFEAT' | 'LEFT', run: { moves: number; taken: number; dealt: number }) {
    const a = this.attempt;
    if (!a) {
      if (this.world.isEncounterGuest && this.world.state.endgame?.active?.status === 'active')
        this.deferred = [result, { ...run }];
      return;
    }
    a.moves += run.moves;
    a.damage += run.taken;
    a.dealt += run.dealt;
    if (a.mode === 'abyss') {
      if (result !== 'VICTORY') return void this.finish(result === 'DEFEAT' ? 'defeat' : 'abandoned');
      a.cleared++;
      a.pending += abyssFloor(a).reward + 20;
      this.world.endgameObjective('endgame_elite');
      if (a.stage >= 5) this.world.endgameObjective('endgame_depth5');
      if (a.relic === 'heart' && a.stage >= 5) a.pending += 10;
      a.status = 'checkpoint';
      this.world.state.endgame!.rev++;
      return;
    }
    if (result !== 'VICTORY') {
      this.finish(result === 'DEFEAT' ? 'defeat' : 'abandoned');
      return;
    }
    a.cleared++;
    a.pending += 35 + 15 * a.stage;
    if (a.cleared === this.fightList(a).length) {
      this.finish('victory');
      this.world.endgameObjective(a.mode === 'rush' ? 'endgame_rush' : 'endgame_arena');
      return;
    }
    a.status = 'checkpoint';
    this.world.state.endgame!.rev++;
    if (a.mode === 'rush' && a.difficulty === 'classic') {
      this.world.heal(Math.ceil(this.world.stat('maxHealth') / 4));
      this.world.restoreMana(Math.ceil(this.world.stat('maxMana') / 4));
    }
    if (a.relic === 'aegis') this.world.heal(10);
    if (a.relic === 'prism') this.world.restoreMana(6);
  }

  dungeonEnded(reason: 'abandon' | 'complete' | 'defeat', run: { moves: number; damage: number }) {
    const a = this.attempt;
    if (a?.mode !== 'abyss' || a.status !== 'active') return;
    a.moves += run.moves;
    a.damage += run.damage;
    delete this.world.state.dun.sites['abyss'];
    if (reason === 'complete') {
      a.cleared++;
      a.pending += abyssFloor(a).reward;
      if (a.stage >= 5) this.world.endgameObjective('endgame_depth5');
      if (a.relic === 'heart' && a.stage >= 5) a.pending += 10;
      a.status = 'checkpoint';
      this.world.state.endgame!.rev++;
    } else this.finish(reason === 'defeat' ? 'defeat' : 'abandoned');
  }

  protected begin(mode: EndgameMode, difficulty: EndgameDifficulty): EndgameAttempt | null {
    const w = this.world.state;
    const progress = w.endgame;
    if (
      w.experimental ||
      !progress ||
      progress.completed === null ||
      progress.active ||
      this.world.adventurerId !== FIRST_ADVENTURER ||
      w.hero.hp <= 0 ||
      w.training.active ||
      w.dun.active ||
      w.enc?.active ||
      this.world.chal.inside() ||
      !ENDGAME_DIFFICULTIES.includes(difficulty)
    )
      return null;
    const id = progress.next++;
    const attempt: EndgameAttempt = {
      id,
      mode,
      difficulty,
      version: ENDGAME_VERSION,
      seed: (w.seed ^ Math.imul(id, 0x9e3779b1)) >>> 0,
      actor: FIRST_ADVENTURER,
      started: w.tick,
      stage: 1,
      cleared: 0,
      status: 'active',
      damage: 0,
      dealt: 0,
      moves: 0,
      instructions: 0,
      participants: [FIRST_ADVENTURER],
      supplies: 0,
      pending: 0,
      modifiers: [],
      relic: progress.equipped,
    };
    progress.active = attempt;
    progress.rev++;
    return attempt;
  }

  protected finish(result: EndgameResult): boolean {
    const w = this.world.state;
    const a = this.attempt;
    if (!a) return false;
    const p = w.endgame!;
    const { status, pending, ...metrics } = a;
    void status;
    const coins = result === 'extracted' || result === 'victory' ? this.world.deposit('coins', pending) : 0;
    const receipt = { ...metrics, ended: w.tick, result, coins };
    p.history.unshift(receipt);
    p.history.length = Math.min(p.history.length, 40);
    if (result === 'extracted' || result === 'victory') {
      const key = endgameRecordKey(a);
      const old = p.records[key];
      if (
        !old ||
        receipt.cleared > old.cleared ||
        (receipt.cleared === old.cleared && receipt.ended - receipt.started < old.ended - old.started)
      )
        p.records[key] = receipt;
    }
    p.active = null;
    p.rev++;
    return true;
  }

  countInstructions(attempt: EndgameAttempt, count: number) {
    attempt.instructions += count;
    const progress = this.world.state.endgame!;
    const last = progress.history[0];
    if (last?.id !== attempt.id) return;
    last.instructions = attempt.instructions;
    const best = progress.records[endgameRecordKey(attempt)];
    if (best?.id === attempt.id) best.instructions = attempt.instructions;
  }
}
