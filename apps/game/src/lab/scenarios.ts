import {
  ARTIFACTS,
  CHALLENGES,
  DIFFICULTIES,
  REGISTRY,
  TECHS,
  World,
  newGuildServices,
  newHero,
  nextRandom,
  type ChallengeKind,
  type Difficulty,
  type WorldState,
} from '@dungeon/engine';
import { prepare } from '../balance/industry09';
import { sustainabilityWorld } from '../education/sustainability';

/**
 * Cenários do Laboratório (impl. 10). Todo cenário cria um mundo NOVO pelo mesmo motor da campanha
 * (World.create + regras normais); nenhum compartilha objetos com a campanha. Os mapas e as sementes
 * são do laboratório: não existe atalho para conhecer o mundo real da campanha.
 */
export interface ScenarioParams {
  seed: number;
  /** aventureiros (1–32) */
  agents: number;
  /** lado da arena (1–8) */
  arena: number;
  /** instalações (cenário industrial) */
  facilities: number;
  difficulty?: Difficulty;
  challengeLevel?: number;
  artifact?: string | null;
}
export interface Scenario {
  id: string;
  name: string;
  description: string;
  /** educacional = mundo de treino; configurável = valores escolhidos pelo jogador */
  kind: 'educacional' | 'configurável';
  defaults: Partial<ScenarioParams>;
  challenge?: ChallengeKind;
  build(p: ScenarioParams): WorldState;
}

export const LAB_LIMITS = {
  agents: 32,
  arena: 8,
  facilities: 30,
  ticks: 2_000_000,
  instructions: 5_000_000,
  events: 200_000,
  cases: 1000,
  seed: 2 ** 31 - 1,
} as const;

const STOCK = {
  coins: 9000,
  jelly: 500,
  bones: 200,
  crystals: 200,
  cores: 40,
  runes: 40,
  energy: 200,
  essence: 50,
  water: 60,
};

function base(p: ScenarioParams, extra: Partial<WorldState> = {}): WorldState {
  const w = World.create(p.seed);
  w.state.techs = TECHS.map((t) => t.id);
  w.state.introDone = true;
  Object.assign(w.state, STOCK, { level: 8, hero: newHero(8, 0) }, extra);
  if (p.arena > 1) w.expand(p.arena);
  return w.state;
}

/** Guilda de laboratório com `agents` aventureiros, sem custo (cenário experimental). */
function withGuild(state: WorldState, agents: number): WorldState {
  if (agents <= 1) return state;
  const w = new World(state);
  w.state.guild = {
    name: 'Guilda do Laboratório',
    primaryName: 'Aventureiro 1',
    primaryRole: '',
    primaryBusyUntil: 0,
    members: [],
    services: newGuildServices(),
  };
  for (let id = 2; id <= agents; id++) w.addAdventurer(id, `Aventureiro ${id}`);
  return w.state;
}

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'slime',
    name: 'Slime 1×1',
    description: 'Um slime numa arena 1×1: o primeiro laço, medido.',
    kind: 'educacional',
    defaults: { arena: 1 },
    build: (p) => base(p),
  },
  {
    id: 'patrol',
    name: 'Patrulha',
    description: 'Arena de slimes para comparar rotas de patrulha.',
    kind: 'educacional',
    defaults: { arena: 3 },
    build: (p) => base(p),
  },
  {
    id: 'economy',
    name: 'Produção econômica',
    description: 'Energia, água sagrada e criaturas para medir produção por minuto.',
    kind: 'educacional',
    defaults: { arena: 3 },
    build: (p) => base(p, { energy: 400, water: 100 }),
  },
  {
    id: 'collections',
    name: 'Coleções (algoritmos puros)',
    description: 'Sem inimigos por perto: ideal para testes unitários e análise de crescimento.',
    kind: 'educacional',
    defaults: { arena: 1 },
    build: (p) => base(p),
  },
  {
    id: 'combat',
    name: 'Combate',
    description: 'Herói nível 8 com o campo de treino disponível para estudar ataques anunciados.',
    kind: 'educacional',
    defaults: { arena: 1 },
    build: (p) => base(p),
  },
  {
    id: 'maze',
    name: 'Labirinto educacional',
    description: 'Masmorras geradas pela semente do laboratório (não são as da sua campanha).',
    kind: 'educacional',
    defaults: { arena: 1 },
    build: (p) => base(p, { ancient: 0 }),
  },
  {
    id: 'concurrency',
    name: 'Concorrência',
    description: 'Guilda de 2 a 32 aventureiros com memória compartilhada, locks e filas.',
    kind: 'educacional',
    defaults: { agents: 2, arena: 3 },
    build: (p) => withGuild(base(p), p.agents),
  },
  {
    id: 'industry',
    name: 'Cadeia industrial',
    description:
      'Base da implementação 09 já construída (refinaria, ferreiro, alquimista, energia, mercado).',
    kind: 'educacional',
    defaults: { agents: 4, facilities: 8 },
    build: (p) => prepare(Math.max(1, p.agents), Math.max(1, p.facilities), p.seed).world.state,
  },
  {
    id: 'industry-cycle',
    name: 'Ciclo industrial renovável',
    description: 'Planta com posto de expedições, oito agentes, estoques reduzidos e nenhum núcleo inicial.',
    kind: 'educacional',
    defaults: { agents: 8, facilities: 9 },
    build: (p) => sustainabilityWorld(p.seed),
  },
  {
    id: 'custom',
    name: 'Cenário configurável',
    description: 'Semente, arena e aventureiros escolhidos por você. Experimental.',
    kind: 'configurável',
    defaults: { agents: 1, arena: 3 },
    build: (p) => withGuild(base(p), p.agents),
  },
  ...CHALLENGES.map((info): Scenario => ({
    id: `challenge-${info.kind}`,
    name: info.name,
    description: `${info.description} A tentativa já começa no tabuleiro selecionado.`,
    challenge: info.kind,
    kind: 'configurável',
    defaults: { agents: 1, challengeLevel: 1, difficulty: 'apprentice' },
    build: (params) => {
      const w = new World(base(params));
      if (info.kind === 'snake') w.chal.state.artifacts.push('snake_crown');
      if (params.artifact) {
        w.chal.state.artifacts.push(params.artifact);
        w.chal.equip(params.artifact);
      }
      const result = w.chal.enter(info.kind, params.difficulty ?? 'apprentice', params.challengeLevel ?? 1, {
        instructions: 0,
        script: '',
      });
      if (!result.ok) throw new Error(result.message);
      return w.state;
    },
  })),
];

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id);

const clampInt = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.trunc(v))) : d;

/** Valida parâmetros vindos da interface (dados, não confiança). */
export function cleanParams(sc: Scenario, raw: Partial<ScenarioParams> = {}): ScenarioParams {
  const d = sc.defaults;
  const difficulty = raw.difficulty && DIFFICULTIES.includes(raw.difficulty) ? raw.difficulty : 'apprentice';
  const kind = sc.challenge;
  const artifact = ARTIFACTS.find(
    (a) => a.id === raw.artifact && a.modifier && kind && a.contexts.includes(kind),
  );
  return {
    seed: clampInt(raw.seed, 0, LAB_LIMITS.seed, 1),
    agents: clampInt(raw.agents ?? d.agents, 1, LAB_LIMITS.agents, 1),
    arena: clampInt(raw.arena ?? d.arena, 1, LAB_LIMITS.arena, 1),
    facilities: clampInt(raw.facilities ?? d.facilities, 1, LAB_LIMITS.facilities, 8),
    ...(kind && {
      agents: 1,
      difficulty,
      challengeLevel: clampInt(raw.challengeLevel, 1, REGISTRY[kind].levels[difficulty].length, 1),
      artifact: artifact?.id ?? null,
    }),
  };
}

export function buildScenario(id: string, raw?: Partial<ScenarioParams>): WorldState {
  const sc = scenarioById(id);
  if (!sc) throw new Error(`Cenário desconhecido: ${id}`);
  return { ...sc.build(cleanParams(sc, raw)), experimental: true };
}

/**
 * Cópia experimental da campanha: clone profundo (nada compartilhado), RNG re-sorteado pela semente do
 * laboratório e masmorras guardadas removidas — o laboratório não pode prever sorteios nem revelar mapas.
 * Recusa a cópia com alguém dentro de masmorra (o mapa ativo inteiro estaria no estado).
 */
export function copyCampaign(
  state: WorldState,
  seed: number,
): { ok: true; state: WorldState } | { ok: false; reason: string } {
  if (state.dun.active || state.guild?.members.some((m) => m.dun.active))
    return { ok: false, reason: 'Saia da masmorra antes de copiar a campanha para o laboratório.' };
  const s = structuredClone(state);
  s.experimental = true;
  delete s.education;
  delete s.endgame;
  let r = (seed ^ 0x5bd1e995) >>> 0;
  const roll = () => {
    const [, nx] = nextRandom(r);
    r = nx;
    return nx;
  };
  s.rng = roll();
  s.dun = { ...s.dun, sites: {}, active: null };
  if (s.chal) s.chal.active = {}; // tentativas em andamento não vão para o laboratório
  if (s.training) s.training.rng = roll();
  if (s.enc) s.enc.rng = roll();
  for (const m of s.guild?.members ?? []) {
    m.dun = { ...m.dun, active: null };
    if (m.training) m.training.rng = roll();
  }
  return { ok: true, state: s };
}
