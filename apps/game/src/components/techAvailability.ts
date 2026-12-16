import { blockReason, type WorldState } from '@dungeon/engine';

export const materials = [
  ['bones', 'ossos'],
  ['crystals', 'cristais'],
  ['cores', 'núcleos'],
  ['energy', 'energia'],
  ['runes', 'runas'],
  ['ancient', 'ouro ancestral'],
] as const;

export function requirement(w: WorldState, id: string) {
  return blockReason(
    w.techs,
    w.level,
    w.coins,
    w.jelly,
    id,
    {
      bones: w.bones,
      crystals: w.crystals,
      cores: w.cores,
      energy: w.energy,
      runes: w.runes,
      ancient: w.ancient,
    },
    w.economyVersion ?? 1,
    w.mastery,
  );
}
