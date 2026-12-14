import type { Cost } from './creatures';

/** Melhorias repetíveis. Custo do próximo nível = ceil(base × fator^nível) por componente. */
export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  /** conhecimento que as libera */
  requires: string;
  max: number;
  base: { coins: number } & Cost;
  factor: number;
  /** texto do efeito por nível (documentação) */
  effect: string;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'energy_storage',
    name: 'Armazenamento arcano',
    description: 'Aumenta a capacidade de energia arcana.',
    requires: 'energy_control',
    max: 10,
    base: { coins: 100, crystals: 5 },
    factor: 1.6,
    effect: '+100 de capacidade por nível (base 200)',
  },
  {
    id: 'energy_efficiency',
    name: 'Eficiência arcana',
    description: 'Reduz o consumo de energia das ações energizadas.',
    requires: 'energy_control',
    max: 5,
    base: { coins: 150, runes: 2 },
    factor: 1.8,
    effect: '−8% de consumo por nível (mínimo 60% do consumo base)',
  },
  {
    id: 'action_speed',
    name: 'Velocidade de ações',
    description: 'Ações energizadas ficam ainda mais rápidas.',
    requires: 'energy_control',
    max: 5,
    base: { coins: 200, cores: 2 },
    factor: 1.8,
    effect: '×0,92 na duração energizada por nível (mínimo 30% da duração normal, nunca menos de 1 tick)',
  },
  {
    id: 'holy_reservoir',
    name: 'Reservatório sagrado',
    description: 'Aumenta a capacidade de água sagrada.',
    requires: 'holy_spring',
    max: 8,
    base: { coins: 120, crystals: 4 },
    factor: 1.5,
    effect: '+50 de capacidade por nível (base 100)',
  },
  {
    id: 'holy_fountain',
    name: 'Fonte sagrada',
    description: 'Acelera a geração passiva de água sagrada.',
    requires: 'holy_spring',
    max: 6,
    base: { coins: 150, crystals: 6 },
    factor: 1.7,
    effect: '−12% no intervalo entre unidades por nível (mínimo 40 ticks)',
  },
];
export const upgradeDef = (id: string) => UPGRADES.find((u) => u.id === id);

export function upgradeCost(def: UpgradeDef, level: number): { coins: number } & Cost {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(def.base)) if (v) out[k] = Math.ceil(v * Math.pow(def.factor, level));
  return out as { coins: number } & Cost;
}
