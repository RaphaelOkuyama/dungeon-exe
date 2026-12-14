import { CONFIG } from './config';
import { ENEMIES, RESOURCE_IDS, type Cost, type ResourceId } from './creatures';

/** Um processo que consome e/ou produz recursos. Derivado do catálogo real: nenhuma receita é duplicada aqui. */
export interface ChainProcess {
  id: string;
  label: string;
  kind: 'slime' | 'creature' | 'recipe' | 'passive';
  /** conhecimento que libera o processo (undefined = disponível desde o início) */
  tech?: string;
  inputs: Cost;
  outputs: Cost;
  /** nota para o jogador (tempo, regra) */
  note?: string;
}

export function buildChain(): ChainProcess[] {
  const K = CONFIG.catalyst;
  const out: ChainProcess[] = [
    {
      id: 'Slime',
      label: 'Slimes',
      kind: 'slime',
      inputs: {},
      outputs: { ...CONFIG.rewards.other },
      note: 'respawn limita o ritmo',
    },
    ...ENEMIES.filter((e) => e.id !== 'Slime').map((e): ChainProcess => ({
      id: e.id,
      label: e.name,
      kind: 'creature',
      ...(e.requiredTechnology ? { tech: e.requiredTechnology } : {}),
      inputs: { ...e.summonCost },
      // a energia rende a intensidade sorteada (mínimo do catálogo; ×4 para a maior de pelo menos 4)
      outputs: {
        ...e.rewards,
        ...(e.id === 'EnergyElemental' ? { energy: CONFIG.enemies.energy.minIntensity } : {}),
      },
      note: `materializa em ${e.materializationTicks} ticks${e.requiresCircle ? ', exige círculo mágico' : ''}${e.id === 'EnergyElemental' ? '; energia = intensidade (mínimo mostrado)' : ''}`,
    })),
    {
      id: 'craft_catalyst',
      label: 'Fabricar catalisador',
      kind: 'recipe',
      tech: 'catalysts',
      inputs: { ...K.recipe },
      outputs: { catalyst: K.yield },
      note: 'cada uso acumula corrupção',
    },
    {
      id: 'holy_spring',
      label: 'Fonte sagrada',
      kind: 'passive',
      tech: 'holy_spring',
      inputs: {},
      outputs: { water: 1 },
      note: `1 a cada ${CONFIG.holy.interval} ticks simulados`,
    },
  ];
  return out;
}

export interface ChainRole {
  id: ResourceId;
  producers: string[];
  consumers: string[];
}
/** De onde cada recurso vem e para que serve, calculado a partir dos processos. */
export function resourceRoles(chain: ChainProcess[] = buildChain()): ChainRole[] {
  return RESOURCE_IDS.map((id) => ({
    id,
    producers: chain.filter((p) => (p.outputs[id] ?? 0) > 0).map((p) => p.id),
    consumers: chain.filter((p) => (p.inputs[id] ?? 0) > 0).map((p) => p.id),
  }));
}
