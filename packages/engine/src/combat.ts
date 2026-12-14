import { nextRandom } from './rng';

/**
 * Regras de dano (implementação 05-B), centralizadas e puras.
 *
 * Ordem das operações (sempre esta):
 *  1. dano bruto (ataque × multiplicador crítico, em milésimos, arredondado para baixo);
 *  2. defesa:   × 100 / (100 + defesa)   — física usa a defesa física; os demais tipos, a defesa mágica;
 *  3. resistência: × (1000 − resistência) / 1000 — negativa = vulnerabilidade;
 *  4. arredonda para baixo UMA vez no fim; dano mínimo 1, exceto imunidade (resistência ≥ 100%), que dá 0.
 */
export const DAMAGE_TYPES = ['physical', 'arcane', 'fire', 'ice', 'lightning'] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];
/** Nomes na API (DamageType.Physical…). */
export const DAMAGE_ENUM: Record<DamageType, string> = {
  physical: 'Physical',
  arcane: 'Arcane',
  fire: 'Fire',
  ice: 'Ice',
  lightning: 'Lightning',
};
export const damageFromEnum = (name: string): DamageType | undefined =>
  DAMAGE_TYPES.find((t) => DAMAGE_ENUM[t] === name);

/** Vulnerabilidade máxima aceita: −100% (o dano dobra). */
export const MIN_RESIST = -1000;

export function mitigate(raw: number, defense: number, resist: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  if (resist >= 1000) return 0;
  const r = Math.max(MIN_RESIST, resist);
  const d = Math.max(0, defense);
  return Math.max(1, Math.floor((raw * 100 * (1000 - r)) / ((100 + d) * 1000)));
}

/** Aplica o multiplicador crítico (milésimos) ao dano bruto. */
export const withCrit = (raw: number, multiplier: number) => Math.floor((raw * multiplier) / 1000);

/** Sorteia um crítico. Só consome o RNG quando a chance é positiva (sem chance, a sequência fica intacta). */
export function rollCrit(chance: number, rng: number): { crit: boolean; rng: number } {
  if (chance <= 0) return { crit: false, rng };
  const [r, next] = nextRandom(rng);
  return { crit: r * 1000 < chance, rng: next };
}
