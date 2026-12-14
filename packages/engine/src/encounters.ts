import type { Cost } from './creatures';

/**
 * Encontros de combate (implementação 06). Dados puros: arena, quem aparece, requisitos e recompensas.
 * Estados do encontro: NOT_STARTED → ACTIVE → (PHASE_TRANSITION) → VICTORY | DEFEAT → REWARD_CLAIMED.
 * Recompensa ÚNICA = bônus da primeira vitória (uma vez por campanha, controlado em `encMeta`); o restante
 * (saque das criaturas, experiência) é repetível.
 */
export type WinRule = 'clear' | 'heads' | 'boss';

export interface Reward {
  resources?: Cost;
  xp?: number;
  /** receitas liberadas (ids de `RECIPES`), só na primeira vitória */
  recipes?: string[];
}

export interface EncounterDef {
  id: string;
  /** constante da API (Encounter.SlimeKing) */
  constant: string;
  name: string;
  description: string;
  w: number;
  h: number;
  hero: [number, number];
  spawn: { type: string; x: number; y: number }[];
  /** conhecimento necessário */
  tech: string;
  /** vitórias anteriores exigidas (ids de encontros) */
  requiresWin?: string[];
  win: WinRule;
  boss?: boolean;
  /** conceito de programação (bestiário/grimório) */
  concept: string;
  endgameOnly?: true;
  /** bônus único da primeira vitória */
  first: Reward;
}

const e = (d: EncounterDef): EncounterDef => d;

export const ENCOUNTERS: EncounterDef[] = [
  e({
    id: 'skirmish',
    constant: 'Skirmish',
    name: 'Escaramuça',
    description: 'Três slimes menores em uma arena 5×5. O primeiro problema de seleção de alvos.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [
      { type: 'slime_small', x: 3, y: 3 },
      { type: 'slime_small', x: 4, y: 1 },
      { type: 'slime_small', x: 1, y: 4 },
    ],
    tech: 'encounters',
    win: 'clear',
    concept: 'Listas e seleção do alvo mais frágil',
    first: { resources: { coins: 25 }, xp: 20 },
  }),
  e({
    id: 'goblin_raid',
    constant: 'GoblinRaid',
    name: 'Ladrão na arena',
    description: 'Um Goblin Ladrão rouba moedas ao acertar e foge quando ferido.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: 'goblin', x: 4, y: 4 }],
    tech: 'encounters',
    win: 'clear',
    concept: 'Máquinas de estados e perseguição',
    first: { resources: { coins: 25 }, xp: 25 },
  }),
  e({
    id: 'shadow_range',
    constant: 'ShadowRange',
    name: 'Campo de tiro',
    description: 'Um Arqueiro Sombrio mantém distância e dispara flechas anunciadas.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: 'archer', x: 4, y: 4 }],
    tech: 'encounters',
    win: 'clear',
    concept: 'Distância e posicionamento',
    first: { resources: { coins: 30 }, xp: 30 },
  }),
  e({
    id: 'wolf_pack',
    constant: 'WolfPack',
    name: 'Matilha',
    description: 'O Lobo Alfa lidera dois lobos menores. Separado deles, o alfa perde a vantagem.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [
      { type: 'alpha_wolf', x: 4, y: 4 },
      { type: 'wolf', x: 3, y: 4 },
      { type: 'wolf', x: 4, y: 3 },
    ],
    tech: 'encounters',
    win: 'clear',
    concept: 'Prioridades e quebra de formações',
    first: { resources: { coins: 35, bones: 4 }, xp: 40 },
  }),
  e({
    id: 'slime_split',
    constant: 'SlimeSplit',
    name: 'Divisão',
    description: 'Um Slime Divisor se divide duas vezes: sete criaturas no total.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: 'splitter_large', x: 3, y: 3 }],
    tech: 'encounters',
    win: 'clear',
    concept: 'Filas, pilhas e árvores',
    first: { resources: { coins: 30, jelly: 5 }, xp: 35 },
  }),
  e({
    id: 'chameleon_trial',
    constant: 'ChameleonTrial',
    name: 'Prova do Camaleão',
    description: 'O Camaleão Arcano troca de elemento a cada 400 ticks. Descubra a fraqueza do momento.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: 'chameleon', x: 4, y: 4 }],
    tech: 'encounters',
    win: 'clear',
    concept: 'Máquinas de estados e dicionários',
    first: { resources: { coins: 40, crystals: 3 }, xp: 50 },
  }),
  e({
    id: 'vampire_crypt',
    constant: 'VampireCrypt',
    name: 'Cripta do Vampiro',
    description:
      'O Vampiro regenera quando está em paz. Concentre o dano nas janelas em que ele está exposto.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: 'vampire', x: 4, y: 4 }],
    tech: 'encounters',
    win: 'clear',
    concept: 'Temporização e cooldowns',
    first: { resources: { coins: 45, bones: 5 }, xp: 55 },
  }),
  e({
    id: 'spider_nest',
    constant: 'SpiderNest',
    name: 'Ninho da Aranha',
    description: 'A Aranha Venenosa envenena e recua. Leve um antídoto.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: 'spider', x: 4, y: 4 }],
    tech: 'antidote',
    win: 'clear',
    concept: 'Dano periódico e estados',
    first: { resources: { coins: 40, jelly: 6 }, xp: 45 },
  }),
  e({
    id: 'mirror_hall',
    constant: 'MirrorHall',
    name: 'Salão do Espelho',
    description: 'O Espelho Sombrio se adapta a quem repete o mesmo padrão.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: 'mirror', x: 4, y: 4 }],
    tech: 'combat_memory',
    win: 'clear',
    concept: 'Históricos e estratégias adaptativas',
    first: { resources: { coins: 55, crystals: 4 }, xp: 65 },
  }),
  e({
    id: 'hydra_pit',
    constant: 'HydraPit',
    name: 'Poço da Hidra',
    description: 'Duas cabeças que voltam a crescer. Derrube as duas antes que a primeira regenere.',
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [
      { type: 'hydra_head', x: 4, y: 1 },
      { type: 'hydra_head', x: 4, y: 3 },
    ],
    tech: 'boss_sense',
    win: 'heads',
    concept: 'Filas de prioridade e temporizadores',
    first: { resources: { coins: 60, crystals: 5 }, xp: 70 },
  }),
  // ---- chefes ----
  e({
    id: 'slime_king',
    constant: 'SlimeKing',
    name: 'Rei dos Slimes',
    description: 'Primeiro chefe: ataca, multiplica-se e libera ondas de choque.',
    w: 7,
    h: 7,
    hero: [0, 0],
    spawn: [{ type: 'slime_king', x: 5, y: 5 }],
    tech: 'boss_sense',
    win: 'boss',
    boss: true,
    concept: 'Alvos múltiplos e ataques anunciados',
    first: {
      resources: { coins: 150, jelly: 60, crystals: 10 },
      xp: 150,
      recipes: ['slime_crown'],
    },
  }),
  e({
    id: 'skeleton_emperor',
    constant: 'SkeletonEmperor',
    name: 'Imperador Esqueleto',
    description: 'Segundo chefe: armadura, guardiões e magia anunciada.',
    w: 8,
    h: 8,
    hero: [0, 0],
    spawn: [{ type: 'skeleton_emperor', x: 6, y: 6 }],
    tech: 'boss_sense',
    requiresWin: ['slime_king'],
    win: 'boss',
    boss: true,
    concept: 'Defesa, invocações e prioridades',
    first: {
      resources: { coins: 300, bones: 50, runes: 8, cores: 4 },
      xp: 300,
      recipes: ['emperor_aegis'],
    },
  }),
  e({
    id: 'ancient_hydra',
    constant: 'AncientHydra',
    name: 'Hidra Ancestral',
    description:
      'Terceiro chefe: três cabeças com temporizadores próprios, regeneração e ataques sincronizados.',
    w: 8,
    h: 8,
    hero: [0, 0],
    spawn: [
      { type: 'ancient_head', x: 6, y: 3 },
      { type: 'ancient_head', x: 7, y: 4 },
      { type: 'ancient_head', x: 6, y: 5 },
    ],
    tech: 'boss_sense',
    requiresWin: ['skeleton_emperor'],
    win: 'heads',
    boss: true,
    concept: 'Temporizadores e prioridade de alvos',
    first: {
      resources: { coins: 500, crystals: 30, cores: 8, runes: 12 },
      xp: 600,
      recipes: ['fang_blade'],
    },
  }),
];

const arcane = (id: string, constant: string, name: string, spawn: EncounterDef['spawn']): EncounterDef =>
  e({
    id,
    constant,
    name,
    spawn,
    w: 7,
    h: 7,
    hero: [0, 3],
    tech: 'encounters',
    win: 'clear',
    concept: 'Alternância de alcance e prioridades',
    description: 'Adversários locais da Arena.',
    first: {},
    endgameOnly: true,
  });
ENCOUNTERS.push(
  arcane('arcane_duel', 'ArcaneDuel', 'Duelo do Batedor', [{ type: 'archer', x: 5, y: 3 }]),
  arcane('arcane_pair', 'ArcanePair', 'Guarda em dupla', [
    { type: 'wolf', x: 5, y: 3 },
    { type: 'archer', x: 6, y: 2 },
  ]),
  arcane('arcane_crossfire', 'ArcaneCrossfire', 'Fogo cruzado', [
    { type: 'chameleon', x: 5, y: 3 },
    { type: 'archer', x: 5, y: 5 },
  ]),
  arcane('arcane_wave', 'ArcaneWave', 'Onda final', [
    { type: 'alpha_wolf', x: 5, y: 3 },
    { type: 'archer', x: 6, y: 1 },
    { type: 'wolf', x: 5, y: 4 },
    { type: 'chameleon', x: 6, y: 5 },
  ]),
);
const abyss = (id: string, constant: string, name: string, spawn: EncounterDef['spawn']): EncounterDef => ({
  ...arcane(id, constant, name, spawn),
  concept: 'Elite do Abismo',
  description: 'Andar de elite do Abismo Infinito.',
});
ENCOUNTERS.push(
  abyss('abyss_prism', 'AbyssPrism', 'Guardião Prismático', [{ type: 'elite_prism', x: 5, y: 3 }]),
  abyss('abyss_hunter', 'AbyssHunter', 'Predador Interceptor', [
    { type: 'elite_hunter', x: 6, y: 3 },
    { type: 'wolf', x: 5, y: 1 },
  ]),
  abyss('abyss_pack', 'AbyssPack', 'Líder da Alcateia', [
    { type: 'elite_pack', x: 5, y: 3 },
    { type: 'wolf', x: 6, y: 2 },
    { type: 'wolf', x: 6, y: 4 },
  ]),
  abyss('abyss_leech', 'AbyssLeech', 'Sanguessuga Exposta', [{ type: 'elite_leech', x: 5, y: 3 }]),
  abyss('abyss_weaver', 'AbyssWeaver', 'Tecelã de Rotas', [
    { type: 'elite_weaver', x: 5, y: 3 },
    { type: 'archer', x: 6, y: 6 },
  ]),
  abyss('abyss_mirror', 'AbyssMirror', 'Espelho Vigilante', [{ type: 'elite_mirror', x: 5, y: 3 }]),
);
const byId = new Map(ENCOUNTERS.map((x) => [x.id, x]));
export const encounterDef = (id: string) => byId.get(id);
export const encounterByConstant = (c: string) => ENCOUNTERS.find((x) => x.constant === c);

/** Limites de segurança por encontro (nunca crescem sem teto). */
export const ENC_LIMITS = {
  maxFoes: 12,
  history: 16,
  /** pontos de vida percentuais (milésimos) em que um chefe de vida única troca de fase */
  bossThresholds: [660, 330],
  transitionTicks: 60,
  dodge: { distance: 2, ticks: 15, invulnerable: 40, cooldown: 120 },
  charge: { reach: 3 },
};
