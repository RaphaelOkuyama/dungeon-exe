import { CONFIG } from './config';

/**
 * Atributos do aventureiro (implementação 05-A). Valores inteiros; atributos "ratio" são milésimos (1000 = 100%).
 * Só existem atributos que alguma regra consome: vida/mana (recursos), ataque/poder/defesas/crítico/resistências (dano).
 */
export const STAT_DEFS = [
  { id: 'maxHealth', name: 'MaxHealth', label: 'Vida máxima', ratio: false },
  { id: 'maxMana', name: 'MaxMana', label: 'Mana máxima', ratio: false },
  { id: 'attack', name: 'Attack', label: 'Ataque físico', ratio: false },
  { id: 'magic', name: 'MagicPower', label: 'Poder mágico', ratio: false },
  { id: 'defense', name: 'Defense', label: 'Defesa física', ratio: false },
  { id: 'magicDefense', name: 'MagicDefense', label: 'Defesa mágica', ratio: false },
  { id: 'healthRegen', name: 'HealthRegen', label: 'Regeneração de vida (por 1000 ticks)', ratio: false },
  { id: 'manaRegen', name: 'ManaRegen', label: 'Regeneração de mana (por 1000 ticks)', ratio: false },
  { id: 'critChance', name: 'CritChance', label: 'Chance crítica', ratio: true },
  { id: 'critMultiplier', name: 'CritMultiplier', label: 'Multiplicador crítico', ratio: true },
  { id: 'fireRes', name: 'FireResistance', label: 'Resistência ao fogo', ratio: true },
  { id: 'iceRes', name: 'IceResistance', label: 'Resistência ao gelo', ratio: true },
  { id: 'lightningRes', name: 'LightningResistance', label: 'Resistência elétrica', ratio: true },
  { id: 'arcaneRes', name: 'ArcaneResistance', label: 'Resistência arcana', ratio: true },
] as const;

export type StatId = (typeof STAT_DEFS)[number]['id'];
export type Stats = Record<StatId, number>;
export type StatMods = Partial<Record<StatId, number>>;
export const STAT_NAMES = STAT_DEFS.map((s) => s.name);
export const statByName = (name: string) => STAT_DEFS.find((s) => s.name === name);

export interface HeroState {
  hp: number;
  mana: number;
  /** resto fracionário da regeneração, em milésimos de ponto */
  hpAcc: number;
  manaAcc: number;
  /** tick da última contabilização da regeneração (cálculo preguiçoso: nada roda por tick) */
  clock: number;
  /** tick em que o aventureiro se recupera de uma derrota (0 = de pé) */
  downUntil: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Ordem formal: (1) base; (2) bônus de nível (limitado a `levelCap`); (3) bônus aditivos (equipamentos, efeitos);
 * (4) limites. Multiplicadores percentuais futuros entram depois do passo 3 e antes do 4.
 */
export function computeStats(level: number, mods: StatMods = {}): Stats {
  const H = CONFIG.hero;
  const n = clamp(level - 1, 0, H.levelCap);
  const m = (k: StatId) => mods[k] ?? 0;
  const raw: Stats = {
    maxHealth: H.health + H.healthPerLevel * n + m('maxHealth'),
    maxMana: H.mana + H.manaPerLevel * n + m('maxMana'),
    attack: H.attack + H.attackPerLevel * n + m('attack'),
    magic: H.magic + H.magicPerLevel * n + m('magic'),
    defense: H.defensePerLevel * n + m('defense'),
    magicDefense: H.magicDefensePerLevel * n + m('magicDefense'),
    healthRegen: H.healthRegen + m('healthRegen'),
    manaRegen: H.manaRegen + m('manaRegen'),
    critChance: m('critChance'),
    critMultiplier: H.critMultiplier + m('critMultiplier'),
    fireRes: m('fireRes'),
    iceRes: m('iceRes'),
    lightningRes: m('lightningRes'),
    arcaneRes: m('arcaneRes'),
  };
  const L = H.limits;
  return {
    maxHealth: clamp(raw.maxHealth, 1, L.maxHealth),
    maxMana: clamp(raw.maxMana, 0, L.maxMana),
    attack: clamp(raw.attack, 1, L.power),
    magic: clamp(raw.magic, 0, L.power),
    defense: clamp(raw.defense, 0, L.defense),
    magicDefense: clamp(raw.magicDefense, 0, L.defense),
    healthRegen: clamp(raw.healthRegen, 0, L.regen),
    manaRegen: clamp(raw.manaRegen, 0, L.regen),
    critChance: clamp(raw.critChance, 0, L.critChance),
    critMultiplier: clamp(raw.critMultiplier, 1000, L.critMultiplier),
    fireRes: clamp(raw.fireRes, L.minResist, L.maxResist),
    iceRes: clamp(raw.iceRes, L.minResist, L.maxResist),
    lightningRes: clamp(raw.lightningRes, L.minResist, L.maxResist),
    arcaneRes: clamp(raw.arcaneRes, L.minResist, L.maxResist),
  };
}

/** Aventureiro recém-criado (ou migrado): vida e mana cheias para o nível. */
export function newHero(level: number, tick: number): HeroState {
  const st = computeStats(level);
  return { hp: st.maxHealth, mana: st.maxMana, hpAcc: 0, manaAcc: 0, clock: tick, downUntil: 0 };
}

/**
 * Contabiliza a regeneração até `tick` com os atributos vigentes. Independe de como o tempo foi avançado
 * (tick a tick, em lote ou saltado): o resultado só depende de `tick - clock`. Chamar antes de mudar atributos ou recursos.
 */
export function syncHero(h: HeroState, tick: number, st: Stats): void {
  const dt = tick - h.clock;
  if (dt <= 0) return;
  h.clock = tick;
  if (h.hp > 0 && h.hp < st.maxHealth) {
    const total = h.hpAcc + st.healthRegen * dt;
    h.hp = Math.min(st.maxHealth, h.hp + Math.floor(total / 1000));
    h.hpAcc = h.hp >= st.maxHealth ? 0 : total % 1000;
  } else h.hpAcc = 0;
  if (h.mana < st.maxMana) {
    const total = h.manaAcc + st.manaRegen * dt;
    h.mana = Math.min(st.maxMana, h.mana + Math.floor(total / 1000));
    h.manaAcc = h.mana >= st.maxMana ? 0 : total % 1000;
  } else h.manaAcc = 0;
  if (h.hp > st.maxHealth) h.hp = st.maxHealth;
  if (h.mana > st.maxMana) h.mana = st.maxMana;
}

/** Cópia do aventureiro com a regeneração contabilizada até `tick`, sem alterar o estado (para a interface). */
export function heroAt(h: HeroState, tick: number, level: number, mods: StatMods = {}): HeroState {
  const copy = { ...h };
  syncHero(copy, tick, computeStats(level, mods));
  return copy;
}
