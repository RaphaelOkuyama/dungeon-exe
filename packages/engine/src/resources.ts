import { RESOURCE_ENUM, RESOURCE_IDS, RESOURCE_NAMES, type ResourceId } from './creatures';

export interface ResourceDef {
  id: ResourceId;
  name: string;
  /** nome da constante na linguagem do jogador (Resource.X) */
  constant: string;
  description: string;
  category: 'basico' | 'material' | 'arcano' | 'corrompido';
  icon: string;
  origin: string;
  unit: string;
  /** conhecimento que revela o recurso na interface (undefined = sempre) */
  unlockedBy?: string;
  /** só energia e água têm limite de armazenamento */
  capped: boolean;
}

const defs: Record<ResourceId, Omit<ResourceDef, 'id' | 'name' | 'constant'>> = {
  coins: {
    description: 'Moeda do reino. Paga conhecimentos.',
    category: 'basico',
    icon: '●',
    origin: 'Qualquer criatura derrotada',
    unit: 'moedas',
    capped: false,
  },
  jelly: {
    description: 'Gelatina de slime. Base de toda invocação.',
    category: 'material',
    icon: '◍',
    origin: 'Slimes',
    unit: 'unidades',
    capped: false,
  },
  bones: {
    description: 'Ossos de esqueleto.',
    category: 'material',
    icon: '🦴',
    origin: 'Esqueletos',
    unit: 'unidades',
    unlockedBy: 'skeleton',
    capped: false,
  },
  crystals: {
    description: 'Cristais de elementais.',
    category: 'material',
    icon: '◆',
    origin: 'Elementais de Cristal',
    unit: 'unidades',
    unlockedBy: 'crystal',
    capped: false,
  },
  cores: {
    description: 'Núcleos de pedra de golens fundidos.',
    category: 'material',
    icon: '⬢',
    origin: 'Golens',
    unit: 'unidades',
    unlockedBy: 'golem',
    capped: false,
  },
  energy: {
    description: 'Energia arcana: acelera ações do aventureiro.',
    category: 'arcano',
    icon: '⚡',
    origin: 'Elementais de Energia',
    unit: 'unidades',
    unlockedBy: 'energy',
    capped: true,
  },
  runes: {
    description: 'Runas ancestrais de guardiões ordenados.',
    category: 'arcano',
    icon: 'ᚱ',
    origin: 'Guardiões Rúnicos',
    unit: 'unidades',
    unlockedBy: 'rune',
    capped: false,
  },
  water: {
    description: 'Água sagrada: acelera a materialização.',
    category: 'arcano',
    icon: '💧',
    origin: 'Fonte sagrada (passiva)',
    unit: 'unidades',
    unlockedBy: 'holy_spring',
    capped: true,
  },
  catalyst: {
    description: 'Catalisador arcano: reduz o trabalho de materialização.',
    category: 'arcano',
    icon: '✦',
    origin: 'Fabricação',
    unit: 'unidades',
    unlockedBy: 'catalysts',
    capped: false,
  },
  essence: {
    description: 'Essência corrompida de criaturas instáveis.',
    category: 'corrompido',
    icon: '☣',
    origin: 'Criaturas corrompidas',
    unit: 'unidades',
    unlockedBy: 'catalysts',
    capped: false,
  },
  ancient: {
    description:
      'Metal raro dos tesouros de labirintos corrompidos. Paga conhecimentos e equipamentos de exploração.',
    category: 'corrompido',
    icon: '✦',
    origin: 'Tesouros de labirintos',
    unit: 'unidades',
    unlockedBy: 'maze_craft',
    capped: false,
  },
};

export const RESOURCES: ResourceDef[] = RESOURCE_IDS.map((id) => ({
  id,
  name: RESOURCE_NAMES[id],
  constant: RESOURCE_ENUM[id],
  ...defs[id],
}));
export const resourceDef = (id: string) => RESOURCES.find((r) => r.id === id);
