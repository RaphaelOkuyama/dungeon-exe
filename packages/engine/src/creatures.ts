import { CONFIG } from './config';

/** Recursos do jogo. Identificadores estáveis (também usados nos saves). */
export const RESOURCE_IDS = [
  'coins',
  'jelly',
  'bones',
  'crystals',
  'cores',
  'energy',
  'runes',
  'water',
  'catalyst',
  'essence',
  'ancient',
] as const;
export type ResourceId = (typeof RESOURCE_IDS)[number];
export type Stock = Record<ResourceId, number>;
export type Cost = Partial<Stock>;

/** Nome na linguagem do jogador (Resource.Gelatin...) para cada recurso. */
export const RESOURCE_ENUM: Record<ResourceId, string> = {
  coins: 'Coins',
  jelly: 'Gelatin',
  bones: 'Bones',
  crystals: 'Crystals',
  cores: 'Cores',
  energy: 'Energy',
  runes: 'Runes',
  water: 'HolyWater',
  catalyst: 'Catalyst',
  essence: 'Essence',
  ancient: 'AncientGold',
};
export const RESOURCE_NAMES: Record<ResourceId, string> = {
  coins: 'Moedas',
  jelly: 'Gelatina',
  bones: 'Ossos',
  crystals: 'Cristais',
  cores: 'Núcleos de pedra',
  energy: 'Energia arcana',
  runes: 'Runas ancestrais',
  water: 'Água sagrada',
  catalyst: 'Catalisador arcano',
  essence: 'Essência corrompida',
  ancient: 'Ouro ancestral',
};
export const emptyStock = (): Stock => ({
  coins: 0,
  jelly: 0,
  bones: 0,
  crystals: 0,
  cores: 0,
  energy: 0,
  runes: 0,
  water: 0,
  catalyst: 0,
  essence: 0,
  ancient: 0,
});

export const ENEMY_IDS = [
  'Slime',
  'Skeleton',
  'CrystalElemental',
  'Golem',
  'EnergyElemental',
  'RuneGuardian',
] as const;
export type EnemyId = (typeof ENEMY_IDS)[number];

/** Estados do ciclo de vida de uma criatura invocada. */
export type MonsterState = 'MATERIALIZING' | 'READY' | 'FAILED' | 'DEFEATED' | 'FUSION_MEMBER';
/** Estados vistos pelo jogador (EnemyState.*). */
export const ENEMY_STATES = [
  'Empty',
  'Materializing',
  'Ready',
  'Failed',
  'Defeated',
  'FusionMember',
] as const;
export type EnemyStateName = (typeof ENEMY_STATES)[number];
export const STATE_NAME: Record<MonsterState, EnemyStateName> = {
  MATERIALIZING: 'Materializing',
  READY: 'Ready',
  FAILED: 'Failed',
  DEFEATED: 'Defeated',
  FUSION_MEMBER: 'FusionMember',
};

/** Regras especiais conhecidas (identificadores, nunca código vindo de dados). */
export type BehaviorId = 'slime' | 'adjacency' | 'plain' | 'fusion' | 'intensity' | 'sorting';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  description: string;
  family: string;
  maxHealth: number;
  materializationTicks: number;
  summonCost: Cost;
  rewards: Cost;
  xp: number;
  requiredTechnology?: string;
  requiresCircle: boolean;
  behaviorId: BehaviorId;
  /** conceito de programação estimulado (bestiário) */
  concept: string;
  /** cor base da identidade visual (0xRRGGBB) */
  color: number;
}

const E = CONFIG.enemies;

/** Catálogo orientado a dados. Números vêm de CONFIG (balanceamento centralizado). */
export const ENEMIES: EnemyDef[] = [
  {
    id: 'Slime',
    name: 'Slime',
    description: 'Gosma verde que reaparece sozinha. Fonte gratuita e recuperável de gelatina.',
    family: 'Gosmas',
    maxHealth: CONFIG.slime.hp,
    materializationTicks: 0,
    summonCost: {},
    rewards: { coins: 1, jelly: 1 },
    xp: CONFIG.rewards.xp,
    requiresCircle: false,
    behaviorId: 'slime',
    concept: 'Loops e sensores',
    color: 0x4ade80,
  },
  {
    id: 'Skeleton',
    name: 'Esqueleto',
    description: 'Esqueletos vizinhos compartilham energia necromântica e ficam mais resistentes.',
    family: 'Mortos-vivos',
    maxHealth: E.skeleton.hp,
    materializationTicks: E.skeleton.materialization,
    summonCost: { jelly: 2 },
    rewards: { bones: 3, coins: 2 },
    xp: 6,
    requiredTechnology: 'skeleton',
    requiresCircle: false,
    behaviorId: 'adjacency',
    concept: 'Coordenadas, módulo e planejamento espacial',
    color: 0xe7e0cc,
  },
  {
    id: 'CrystalElemental',
    name: 'Elemental de Cristal',
    description: 'Exige um círculo mágico e materiais de outras criaturas. Pode ter uma ressonância.',
    family: 'Elementais',
    maxHealth: E.crystal.hp,
    materializationTicks: E.crystal.materialization,
    summonCost: { jelly: 3, bones: 2 },
    rewards: { crystals: 3, coins: 3 },
    xp: 10,
    requiredTechnology: 'crystal',
    requiresCircle: true,
    behaviorId: 'plain',
    concept: 'Dependências, estoque e condicionais',
    color: 0x8b7bff,
  },
  {
    id: 'Golem',
    name: 'Golem de Fusão',
    description:
      'Golens podem falhar ao materializar. Um quadrado completo de golens se funde em um colosso.',
    family: 'Construtos',
    maxHealth: E.golem.hp,
    materializationTicks: E.golem.materialization,
    summonCost: { jelly: 2, crystals: 1 },
    rewards: { cores: 1, coins: 2 },
    xp: 8,
    requiredTechnology: 'golem',
    requiresCircle: true,
    behaviorId: 'fusion',
    concept: 'Matrizes, validação e recuperação de falhas',
    color: 0x9a8f80,
  },
  {
    id: 'EnergyElemental',
    name: 'Elemental de Energia',
    description: 'Cada um tem uma intensidade arcana. Derrotar o mais intenso primeiro rende bônus.',
    family: 'Elementais',
    maxHealth: E.energy.hp,
    materializationTicks: E.energy.materialization,
    summonCost: { jelly: 2, crystals: 2 },
    rewards: { coins: 4 },
    xp: 10,
    requiredTechnology: 'energy',
    requiresCircle: true,
    behaviorId: 'intensity',
    concept: 'Busca pelo máximo, listas e prioridades',
    color: 0xfbbf24,
  },
  {
    id: 'RuneGuardian',
    name: 'Guardião Rúnico',
    description:
      'Cada guardião carrega uma runa de 0 a 9. Um tabuleiro ordenado dispara uma reação em cadeia.',
    family: 'Construtos',
    maxHealth: E.rune.hp,
    materializationTicks: E.rune.materialization,
    summonCost: { jelly: 2, crystals: 2 },
    rewards: { runes: 1, coins: 1 },
    xp: 10,
    requiredTechnology: 'rune',
    requiresCircle: true,
    behaviorId: 'sorting',
    concept: 'Ordenação bidimensional e trocas',
    color: 0x6d28d9,
  },
];

const byId = new Map(ENEMIES.map((e) => [e.id, e]));
export const enemyDef = (id: string): EnemyDef | undefined => byId.get(id as EnemyId);
export const isEnemyId = (id: string): id is EnemyId => byId.has(id as EnemyId);

export interface Monster {
  /** identidade estável da instância (sobrevive a trocas de posição) */
  id: number;
  type: EnemyId;
  state: MonsterState;
  hp: number;
  /** tick em que termina a materialização */
  /** tick estimado de conclusão (derivado de `work`; só para exibição) */
  readyAt: number;
  /** trabalho de materialização restante, em milésimos de tick (a bênção acelera o consumo) */
  work: number;
  /** a invocação vai falhar ao terminar de materializar (sorteado no summon, persistido) */
  willFail: boolean;
  /** intensidade (energia, 7–15) ou valor rúnico (0–9) */
  power: number;
  fusion: number | null;
  /** já recebeu um catalisador (no máximo um por criatura: sem empilhar) */
  cat: boolean;
  /** corrompida: recompensa material pela metade + essência; não participa de fusão, runas, energia máxima nem ressonância */
  corrupt: boolean;
  /** ressonância do Elemental de Cristal: vizinho físico que deve conter a criatura pedida */
  syn: { type: EnemyId; x: number; y: number; used: boolean } | null;
}

export interface Fusion {
  id: number;
  size: number;
  /** célula âncora (canto sudoeste); recebe a recompensa única */
  ax: number;
  ay: number;
  hp: number;
  maxHp: number;
}

/** Recompensa de núcleos por tamanho de fusão: n³, limitada por CONFIG.enemies.golem.maxFusion. */
export const fusionCores = (n: number) => n * n * n;
export const runeMultiplier = (size: number) =>
  E.rune.multipliers[Math.min(size, E.rune.multipliers.length - 1)] ?? 1;

export function validateCatalog(
  list: readonly EnemyDef[] = ENEMIES,
  techIds: readonly string[] = [],
): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();
  const known = new Set<string>(RESOURCE_IDS);
  for (const e of list) {
    if (seen.has(e.id)) errs.push(`id duplicado: ${e.id}`);
    seen.add(e.id);
    if (!(ENEMY_IDS as readonly string[]).includes(e.id)) errs.push(`id desconhecido: ${e.id}`);
    if (!Number.isInteger(e.maxHealth) || e.maxHealth <= 0) errs.push(`${e.id}: vida inválida`);
    if (!Number.isInteger(e.materializationTicks) || e.materializationTicks < 0)
      errs.push(`${e.id}: materialização inválida`);
    for (const [kind, c] of [
      ['custo', e.summonCost],
      ['recompensa', e.rewards],
    ] as const)
      for (const [k, v] of Object.entries(c)) {
        if (!known.has(k)) errs.push(`${e.id}: recurso inexistente em ${kind}: ${k}`);
        if (!Number.isInteger(v) || v < 0) errs.push(`${e.id}: ${kind} negativo/fracionário em ${k}`);
      }
    if (e.requiredTechnology && techIds.length && !techIds.includes(e.requiredTechnology))
      errs.push(`${e.id}: tecnologia inexistente ${e.requiredTechnology}`);
    if (e.id !== 'Slime' && !e.requiredTechnology) errs.push(`${e.id}: sem tecnologia`);
    if (!['slime', 'adjacency', 'plain', 'fusion', 'intensity', 'sorting'].includes(e.behaviorId))
      errs.push(`${e.id}: comportamento desconhecido`);
  }
  for (const id of ENEMY_IDS) if (!seen.has(id)) errs.push(`criatura ausente do catálogo: ${id}`);
  return errs;
}
