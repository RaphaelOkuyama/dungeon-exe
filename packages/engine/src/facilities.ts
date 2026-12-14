import type { Cost } from './creatures';

export const MATERIALS = {
  gel: 'Gel concentrado',
  alloy: 'Liga óssea',
  refined: 'Cristal refinado',
  core: 'Núcleo estabilizado',
  pure: 'Essência purificada',
} as const;

export type Material = keyof typeof MATERIALS;
export type MaterialCost = Partial<Record<Material, number>>;
export const BASE_SIZES = [5, 8, 12, 16, 32] as const;
export const BASE_LIMITS = { facilities: 80, jobs: 128, history: 128 } as const;

export type FacilityKind = 'construction' | 'industrial' | 'logistics' | 'energy' | 'service' | 'trade';
interface FacilityDefinition {
  name: string;
  category: FacilityKind;
  description: string;
  footprint: readonly [number, number];
  cost: Cost;
  refined?: MaterialCost;
  tech: string;
  ticks: number;
  maxLevel: number;
  capacity?: number;
  energy?: number;
  silhouette: string;
}

export const FACILITIES = {
  Headquarters: {
    name: 'Quartel-general',
    category: 'construction',
    description: 'Autoriza expansões e projetos da base.',
    footprint: [2, 2],
    cost: { coins: 65, jelly: 16 },
    tech: 'base_construction',
    ticks: 200,
    maxLevel: 5,
    silhouette: 'keep',
  },
  Blacksmith: {
    name: 'Ferreiro',
    category: 'industrial',
    description: 'Fabrica equipamentos usando o catálogo portátil.',
    footprint: [2, 1],
    cost: { coins: 100, bones: 12 },
    tech: 'base_industry',
    ticks: 245,
    maxLevel: 5,
    capacity: 3,
    energy: 2,
    silhouette: 'forge',
  },
  Alchemist: {
    name: 'Alquimista',
    category: 'industrial',
    description: 'Produz consumíveis e catalisadores em lotes.',
    footprint: [1, 2],
    cost: { coins: 85, jelly: 30 },
    tech: 'base_industry',
    ticks: 175,
    maxLevel: 5,
    capacity: 4,
    energy: 1,
    silhouette: 'flask',
  },
  Refinery: {
    name: 'Refinaria',
    category: 'industrial',
    description: 'Transforma materiais brutos em intermediários.',
    footprint: [2, 2],
    cost: { coins: 105, bones: 6, jelly: 18 },
    tech: 'base_refining',
    ticks: 220,
    maxLevel: 5,
    capacity: 3,
    energy: 1,
    silhouette: 'stacks',
  },
  RuneWorkshop: {
    name: 'Oficina de Runas',
    category: 'industrial',
    description: 'Processa essência e aplica encantamentos.',
    footprint: [3, 2],
    cost: { coins: 160, crystals: 12, runes: 3 },
    refined: { refined: 3 },
    tech: 'base_runes',
    ticks: 290,
    maxLevel: 5,
    capacity: 2,
    energy: 3,
    silhouette: 'rune',
  },
  Warehouse: {
    name: 'Armazém',
    category: 'logistics',
    description: 'Amplia buffers e o estoque de energia e água.',
    footprint: [2, 2],
    cost: { coins: 70, jelly: 20 },
    tech: 'base_logistics',
    ticks: 180,
    maxLevel: 5,
    silhouette: 'roof',
  },
  ArcaneTower: {
    name: 'Torre Arcana',
    category: 'energy',
    description: 'Converte cristais e núcleos em energia armazenada.',
    footprint: [1, 2],
    cost: { coins: 110, crystals: 6 },
    tech: 'base_energy',
    ticks: 220,
    maxLevel: 5,
    capacity: 2,
    silhouette: 'tower',
  },
  Library: {
    name: 'Biblioteca',
    category: 'service',
    description: 'Organiza pesquisas da árvore de conhecimento.',
    footprint: [2, 1],
    cost: { coins: 90, jelly: 25 },
    tech: 'base_services',
    ticks: 180,
    maxLevel: 3,
    silhouette: 'books',
  },
  Academy: {
    name: 'Academia',
    category: 'service',
    description: 'Prepara integrantes no campo de treinamento.',
    footprint: [2, 2],
    cost: { coins: 120, bones: 10 },
    tech: 'base_services',
    ticks: 200,
    maxLevel: 3,
    silhouette: 'shield',
  },
  Sanctuary: {
    name: 'Santuário',
    category: 'service',
    description: 'Recupera aventureiros fora de combate.',
    footprint: [1, 2],
    cost: { coins: 95, water: 2 },
    tech: 'base_services',
    ticks: 185,
    maxLevel: 3,
    silhouette: 'altar',
  },
  SummoningChamber: {
    name: 'Câmara de Invocação',
    category: 'service',
    description: 'Prepara suprimentos para a arena.',
    footprint: [2, 2],
    cost: { coins: 125, crystals: 8 },
    refined: { alloy: 2 },
    tech: 'base_expeditions',
    ticks: 220,
    maxLevel: 3,
    capacity: 2,
    silhouette: 'circle',
  },
  ExpeditionHall: {
    name: 'Sala de Expedições',
    category: 'service',
    description: 'Publica tarefas e reúne suprimentos de expedição.',
    footprint: [2, 1],
    cost: { coins: 100, bones: 12 },
    tech: 'base_expeditions',
    ticks: 220,
    maxLevel: 3,
    capacity: 2,
    silhouette: 'banner',
  },
  Portal: {
    name: 'Portal',
    category: 'service',
    description: 'Organiza viagens aos sítios conhecidos.',
    footprint: [1, 2],
    cost: { coins: 120, crystals: 8 },
    refined: { core: 1 },
    tech: 'base_expeditions',
    ticks: 245,
    maxLevel: 3,
    silhouette: 'arch',
  },
  Treasury: {
    name: 'Tesouraria',
    category: 'service',
    description: 'Administra limites de gasto sobre as moedas da campanha.',
    footprint: [1, 1],
    cost: { coins: 85, bones: 5 },
    tech: 'base_trade',
    ticks: 150,
    maxLevel: 3,
    silhouette: 'vault',
  },
  Market: {
    name: 'Mercado',
    category: 'trade',
    description: 'Compra e vende materiais renováveis com comerciantes locais.',
    footprint: [2, 1],
    cost: { coins: 125, jelly: 22 },
    tech: 'base_trade',
    ticks: 175,
    maxLevel: 3,
    silhouette: 'awning',
  },
} as const satisfies Record<string, FacilityDefinition>;

export type FacilityId = keyof typeof FACILITIES;
export const FACILITY_IDS = Object.keys(FACILITIES) as FacilityId[];
export function facilityDef(id: string): FacilityDefinition | undefined {
  return Object.hasOwn(FACILITIES, id) ? FACILITIES[id as FacilityId] : undefined;
}

export function baseTerrain(x: number, y: number): 'stone' | 'path' | 'obstacle' {
  if (x === 0 || y === 0) return 'path';
  return x >= 5 && y >= 5 && (x * 17 + y * 11) % 23 === 0 ? 'obstacle' : 'stone';
}

export function footprint(type: FacilityId, rotated = false): [number, number] {
  const [wide, high] = FACILITIES[type].footprint;
  return rotated ? [high, wide] : [wide, high];
}
