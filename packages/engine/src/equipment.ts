import type { StatId, StatMods } from './hero';

/** Slots de equipamento (implementação 05-C). */
export const SLOTS = [
  { id: 'weapon', name: 'Weapon', label: 'Arma' },
  { id: 'offhand', name: 'Offhand', label: 'Mão secundária' },
  { id: 'helm', name: 'Helm', label: 'Elmo' },
  { id: 'armor', name: 'Armor', label: 'Armadura' },
  { id: 'boots', name: 'Boots', label: 'Botas' },
  { id: 'ring', name: 'Ring', label: 'Anel' },
  { id: 'amulet', name: 'Amulet', label: 'Amuleto' },
] as const;
export type SlotId = (typeof SLOTS)[number]['id'];
export const SLOT_IDS = SLOTS.map((s) => s.id) as SlotId[];
export const slotByName = (n: string) => SLOTS.find((s) => s.name === n);

export const RARITIES = [
  { id: 'common', label: 'Comum', color: '#9aa0ad' },
  { id: 'uncommon', label: 'Incomum', color: '#5fbf6a' },
  { id: 'rare', label: 'Raro', color: '#4f8df0' },
  { id: 'epic', label: 'Épico', color: '#a469e8' },
  { id: 'legendary', label: 'Lendário', color: '#e6b84a' },
  { id: 'ancient', label: 'Ancestral', color: '#e8574a' },
] as const;
export type RarityId = (typeof RARITIES)[number]['id'];

/**
 * Propriedades especiais (inteiros). Cortes de duração em milésimos (150 = −15%); nunca zeram uma ação (piso de 1 tick).
 *  prodDamage  — dano extra na arena de produção (soma limitada por CONFIG.gear.maxProdDamage)
 *  moveCut / tileCut / summonCut / collectCut — reduzem a duração de mover / limpar-trocar / invocar / coletar
 *  energyEff   — reduz o consumo de energia (milésimos), junto com a melhoria; o piso de consumo continua valendo
 *  lifesteal   — vida recuperada ao derrotar um inimigo de treino
 *  reflect     — fração (milésimos) do dano físico/mágico recebido devolvida ao inimigo de treino
 */
export interface GearSpecial {
  prodDamage: number;
  moveCut: number;
  tileCut: number;
  summonCut: number;
  collectCut: number;
  energyEff: number;
  lifesteal: number;
  reflect: number;
  /** reduz o custo de mana das habilidades (milésimos) */
  manaCut: number;
  /** dano extra (milésimos) ao golpear um alvo diferente do golpe anterior em encontros */
  switchBonus: number;
  /** redução de dano recebido (milésimos) quando a vida está abaixo de 35% */
  lowGuard: number;
  /** alcance de visão extra em masmorras (células) */
  sight: number;
  /** reduz o custo extra de entulho e água (milésimos) */
  terrCut: number;
  /** reduz o dano de armadilhas e lava (milésimos) */
  trapGuard: number;
  /** reduz o dano do Minotauro (milésimos) */
  minoGuard: number;
}
export const SPECIAL_KEYS: (keyof GearSpecial)[] = [
  'prodDamage',
  'moveCut',
  'tileCut',
  'summonCut',
  'collectCut',
  'energyEff',
  'lifesteal',
  'reflect',
  'manaCut',
  'switchBonus',
  'lowGuard',
  'sight',
  'terrCut',
  'trapGuard',
  'minoGuard',
];
export const emptySpecial = (): GearSpecial => ({
  prodDamage: 0,
  moveCut: 0,
  tileCut: 0,
  summonCut: 0,
  collectCut: 0,
  energyEff: 0,
  lifesteal: 0,
  reflect: 0,
  manaCut: 0,
  switchBonus: 0,
  lowGuard: 0,
  sight: 0,
  terrCut: 0,
  trapGuard: 0,
  minoGuard: 0,
});

export interface GearDef {
  id: string;
  /** constante da API (Gear.BoneSword) */
  constant: string;
  name: string;
  description: string;
  slot: SlotId;
  rarity: RarityId;
  minLevel: number;
  twoHanded?: boolean;
  stats: StatMods;
  special?: Partial<GearSpecial>;
  /** de onde vem (texto; a receita real fica em recipes.ts quando existir) */
  origin: string;
  /** identidade visual procedural: forma e cor */
  glyph: string;
  /** exige este conhecimento para ser equipado (além de 'equipment') */
  tech?: string;
}

const g = (d: GearDef): GearDef => d;

export const GEAR: GearDef[] = [
  g({
    id: 'apprentice_sword',
    constant: 'ApprenticeSword',
    name: 'Espada do Aprendiz',
    description: 'A lâmina simples com que todo aventureiro começa. Com ela o ataque total é 10.',
    slot: 'weapon',
    rarity: 'common',
    minLevel: 1,
    stats: { attack: 6 },
    origin: 'Inicial',
    glyph: 'sword',
  }),
  g({
    id: 'bone_sword',
    constant: 'BoneSword',
    name: 'Espada de Osso',
    description: 'Lâmina leve de ossos de esqueleto. Também ajuda a limpar a arena de produção.',
    slot: 'weapon',
    rarity: 'uncommon',
    minLevel: 2,
    stats: { attack: 9 },
    special: { prodDamage: 1 },
    origin: 'Fabricação',
    glyph: 'sword',
  }),
  g({
    id: 'crystal_blade',
    constant: 'CrystalBlade',
    name: 'Lâmina de Cristal',
    description: 'Cristal afiado que amplifica a magia: ataque físico moderado e muito poder mágico.',
    slot: 'weapon',
    rarity: 'rare',
    minLevel: 4,
    stats: { attack: 7, magic: 8, arcaneRes: 100 },
    special: { prodDamage: 2 },
    origin: 'Fabricação',
    glyph: 'blade',
  }),
  g({
    id: 'vampiric_sword',
    constant: 'VampiricSword',
    name: 'Espada Vampírica',
    description: 'Cada inimigo de treino derrotado devolve 4 de vida.',
    slot: 'weapon',
    rarity: 'rare',
    minLevel: 5,
    stats: { attack: 8 },
    special: { lifesteal: 4 },
    origin: 'Fabricação',
    glyph: 'sword',
  }),
  g({
    id: 'arcane_staff',
    constant: 'ArcaneStaff',
    name: 'Cajado Arcano',
    description: 'Duas mãos: pouco ataque físico, muito poder mágico. Não combina com escudo.',
    slot: 'weapon',
    rarity: 'uncommon',
    minLevel: 3,
    twoHanded: true,
    stats: { attack: 2, magic: 14, maxMana: 10 },
    origin: 'Fabricação',
    glyph: 'staff',
  }),
  g({
    id: 'runic_shield',
    constant: 'RunicShield',
    name: 'Escudo Rúnico',
    description: 'Runas gravadas absorvem parte dos golpes físicos.',
    slot: 'offhand',
    rarity: 'uncommon',
    minLevel: 3,
    stats: { defense: 8 },
    origin: 'Fabricação',
    glyph: 'shield',
  }),
  g({
    id: 'reflective_shield',
    constant: 'ReflectiveShield',
    name: 'Escudo Reflexivo',
    description: 'Devolve 20% do dano recebido ao inimigo de treino (mínimo 1).',
    slot: 'offhand',
    rarity: 'rare',
    minLevel: 6,
    stats: { defense: 4 },
    special: { reflect: 200 },
    origin: 'Fabricação',
    glyph: 'shield',
  }),
  g({
    id: 'stone_helm',
    constant: 'StoneHelm',
    name: 'Elmo de Pedra',
    description: 'Pesado e confiável: defesa e um pouco de vida.',
    slot: 'helm',
    rarity: 'common',
    minLevel: 1,
    stats: { defense: 3, maxHealth: 8 },
    origin: 'Fabricação',
    glyph: 'helm',
  }),
  g({
    id: 'watcher_helm',
    constant: 'WatcherHelm',
    name: 'Elmo do Vigia',
    description: 'Protege a mente: defesa mágica e vida extra.',
    slot: 'helm',
    rarity: 'uncommon',
    minLevel: 3,
    stats: { magicDefense: 5, maxHealth: 14 },
    origin: 'Fabricação',
    glyph: 'helm',
  }),
  g({
    id: 'bone_armor',
    constant: 'BoneArmor',
    name: 'Armadura de Osso',
    description: 'Placas de osso: boa defesa física.',
    slot: 'armor',
    rarity: 'uncommon',
    minLevel: 2,
    stats: { defense: 9, maxHealth: 10 },
    origin: 'Fabricação',
    glyph: 'armor',
  }),
  g({
    id: 'crystal_armor',
    constant: 'CrystalArmor',
    name: 'Armadura Cristalina',
    description: 'Cristais refratam a magia: defesa mágica e resistência arcana.',
    slot: 'armor',
    rarity: 'rare',
    minLevel: 5,
    stats: { magicDefense: 10, arcaneRes: 200, defense: 3 },
    origin: 'Fabricação',
    glyph: 'armor',
  }),
  g({
    id: 'traveler_boots',
    constant: 'TravelerBoots',
    name: 'Botas do Viajante',
    description: 'Movimento 20% mais rápido (mínimo de 1 tick).',
    slot: 'boots',
    rarity: 'uncommon',
    minLevel: 2,
    stats: {},
    special: { moveCut: 200 },
    origin: 'Fabricação',
    glyph: 'boots',
  }),
  g({
    id: 'arcane_boots',
    constant: 'ArcaneBoots',
    name: 'Botas Arcanas',
    description: 'Limpar a célula e trocar guardiões 25% mais rápido.',
    slot: 'boots',
    rarity: 'rare',
    minLevel: 4,
    stats: { maxMana: 5 },
    special: { tileCut: 250 },
    origin: 'Fabricação',
    glyph: 'boots',
  }),
  g({
    id: 'energy_ring',
    constant: 'EnergyRing',
    name: 'Anel da Energia',
    description:
      'Reduz o consumo de energia arcana em 10 pontos percentuais (o piso de 60% continua valendo).',
    slot: 'ring',
    rarity: 'rare',
    minLevel: 4,
    stats: {},
    special: { energyEff: 100 },
    origin: 'Fabricação',
    glyph: 'ring',
  }),
  g({
    id: 'mana_ring',
    constant: 'ManaRing',
    name: 'Anel da Mana',
    description: 'Aumenta a mana máxima e a regeneração de mana.',
    slot: 'ring',
    rarity: 'uncommon',
    minLevel: 2,
    stats: { maxMana: 15, manaRegen: 4 },
    origin: 'Fabricação',
    glyph: 'ring',
  }),
  g({
    id: 'regen_ring',
    constant: 'RegenRing',
    name: 'Anel de Regeneração',
    description: 'Dobra aproximadamente a regeneração de vida inicial.',
    slot: 'ring',
    rarity: 'uncommon',
    minLevel: 3,
    stats: { healthRegen: 6 },
    origin: 'Fabricação',
    glyph: 'ring',
  }),
  g({
    id: 'summon_amulet',
    constant: 'SummonAmulet',
    name: 'Amuleto da Invocação',
    description: 'Invocar leva 15% menos tempo.',
    slot: 'amulet',
    rarity: 'rare',
    minLevel: 4,
    stats: {},
    special: { summonCut: 150 },
    origin: 'Fabricação',
    glyph: 'amulet',
  }),
  g({
    id: 'efficiency_amulet',
    constant: 'EfficiencyAmulet',
    name: 'Amuleto da Eficiência',
    description: 'Coletar leva 20% menos tempo.',
    slot: 'amulet',
    rarity: 'rare',
    minLevel: 4,
    stats: {},
    special: { collectCut: 200 },
    origin: 'Fabricação',
    glyph: 'amulet',
  }),
  // ---- lendários: só existem depois da primeira vitória sobre o chefe que libera a receita ----
  g({
    id: 'slime_crown',
    constant: 'SlimeCrown',
    name: 'Coroa do Rei dos Slimes',
    description: 'Regenera vida continuamente: vale mais em combates longos do que em rajadas.',
    slot: 'helm',
    rarity: 'legendary',
    minLevel: 6,
    stats: { maxHealth: 15, defense: 2, healthRegen: 25 },
    origin: 'Receita: derrotar o Rei dos Slimes',
    glyph: 'helm',
  }),
  g({
    id: 'emperor_aegis',
    constant: 'EmperorAegis',
    name: 'Égide do Imperador',
    description: 'Defesa elevada; com menos de 35% de vida, reduz em 25% o dano recebido.',
    slot: 'offhand',
    rarity: 'legendary',
    minLevel: 8,
    stats: { defense: 5, magicDefense: 3 },
    special: { lowGuard: 250 },
    origin: 'Receita: derrotar o Imperador Esqueleto',
    glyph: 'shield',
  }),
  g({
    id: 'fang_blade',
    constant: 'FangBlade',
    name: 'Lâmina das Três Presas',
    description:
      'Golpear um alvo diferente do golpe anterior causa 40% de dano extra: recompensa quem alterna alvos.',
    slot: 'weapon',
    rarity: 'legendary',
    minLevel: 10,
    stats: { attack: 12, critChance: 30 },
    special: { switchBonus: 400 },
    origin: 'Receita: derrotar a Hidra Ancestral',
    glyph: 'blade',
  }),
  // ---- exploração (implementação 07): origem em masmorras; nenhuma resolve labirintos por si ----
  g({
    id: 'arcane_lantern',
    constant: 'ArcaneLantern',
    name: 'Lanterna Arcana',
    description: 'Amplia em 2 células o alcance da visão em masmorras. Não atravessa paredes.',
    slot: 'offhand',
    rarity: 'rare',
    minLevel: 4,
    stats: { magicDefense: 1 },
    special: { sight: 2 },
    origin: 'Receita: abrir o cofre dos espelhos da Cripta Abandonada',
    glyph: 'shield',
  }),
  g({
    id: 'explorer_boots',
    constant: 'ExplorerBoots',
    name: 'Botas do Explorador',
    description: 'Reduzem pela metade o custo extra de entulho e água rasa.',
    slot: 'boots',
    rarity: 'rare',
    minLevel: 4,
    stats: {},
    special: { terrCut: 500 },
    origin: 'Receita: recolher a relíquia das Cavernas de Cristal',
    glyph: 'boots',
  }),
  g({
    id: 'cartographer_amulet',
    constant: 'CartographerAmulet',
    name: 'Amuleto da Cartografia',
    description: 'Amplia em 1 célula o alcance da visão em masmorras e dá um pouco de mana.',
    slot: 'amulet',
    rarity: 'rare',
    minLevel: 5,
    stats: { maxMana: 6 },
    special: { sight: 1 },
    origin: 'Fabricação com ouro ancestral',
    glyph: 'amulet',
  }),
  g({
    id: 'labyrinth_armor',
    constant: 'LabyrinthArmor',
    name: 'Armadura do Labirinto',
    description: 'Reduz em 30% o dano de armadilhas e de lava.',
    slot: 'armor',
    rarity: 'epic',
    minLevel: 6,
    stats: { defense: 4 },
    special: { trapGuard: 300 },
    origin: 'Receita: concluir um labirinto corrompido',
    glyph: 'armor',
  }),
  g({
    id: 'minotaur_ring',
    constant: 'MinotaurRing',
    name: 'Anel do Minotauro',
    description: 'Reduz em 30% o dano do Minotauro e aumenta a vida máxima.',
    slot: 'ring',
    rarity: 'epic',
    minLevel: 6,
    stats: { maxHealth: 12 },
    special: { minoGuard: 300 },
    origin: 'Receita: derrotar um Minotauro',
    glyph: 'ring',
  }),
];

const byId = new Map(GEAR.map((d) => [d.id, d]));
export const gearDef = (id: string) => byId.get(id);
export const gearFromConstant = (c: string) => GEAR.find((d) => d.constant === c);

/** Instância individual (cada espada fabricada é um objeto diferente, com identidade própria). */
export interface ItemInstance {
  uid: number;
  def: string;
  /** aprimoramento +0..+5 (implementação 05-E) */
  level: number;
  /** encantamentos (implementação 05-E) */
  ench: string[];
}

export interface Inventory {
  items: ItemInstance[];
  equipped: Partial<Record<SlotId, number>>;
  nextItem: number;
}

export const MAX_ITEMS = 500;

export function newInventory(): Inventory {
  return {
    items: [{ uid: 1, def: 'apprentice_sword', level: 0, ench: [] }],
    equipped: { weapon: 1 },
    nextItem: 2,
  };
}

/** Encantamentos (05-E): no máximo 2 por peça, sem repetir. */
export interface EnchantDef {
  id: string;
  constant: string;
  name: string;
  tech: string;
  stats?: StatMods;
  special?: Partial<GearSpecial>;
  cost: Partial<Record<'runes' | 'essence' | 'crystals', number>>;
  description: string;
}
export const MAX_ENCHANTS = 2;
export const MAX_UPGRADE = 5;
export const ENCHANTS: EnchantDef[] = [
  {
    id: 'power',
    constant: 'Power',
    name: 'Poder',
    tech: 'enchanting',
    stats: { attack: 3, magic: 3 },
    cost: { runes: 4, essence: 1 },
    description: '+3 ataque e +3 magia.',
  },
  {
    id: 'warding',
    constant: 'Warding',
    name: 'Proteção elemental',
    tech: 'enchanting',
    stats: { fireRes: 100, iceRes: 100, lightningRes: 100, arcaneRes: 100 },
    cost: { runes: 6, essence: 2 },
    description: '+10 pontos percentuais de resistência a cada elemento.',
  },
  {
    id: 'vigor',
    constant: 'Vigor',
    name: 'Regeneração',
    tech: 'enchanting',
    stats: { healthRegen: 5, manaRegen: 3 },
    cost: { runes: 4, essence: 1 },
    description: 'Regenera vida e mana mais rápido.',
  },
  {
    id: 'focus',
    constant: 'Focus',
    name: 'Eficiência de mana',
    tech: 'enchanting',
    special: { manaCut: 150 },
    cost: { runes: 5, essence: 2 },
    description: 'Habilidades custam 15% menos mana.',
  },
  {
    id: 'dynamo',
    constant: 'Dynamo',
    name: 'Eficiência energética',
    tech: 'enchanting',
    special: { energyEff: 50 },
    cost: { runes: 5, essence: 2 },
    description: 'Consome 5 pontos percentuais menos de energia (piso mantido).',
  },
];
export const enchantDef = (id: string) => ENCHANTS.find((e) => e.id === id);
export const enchantByConstant = (c: string) => ENCHANTS.find((e) => e.constant === c);

/** Bônus de aprimoramento: +12% por nível sobre o valor base de cada atributo (arredondado para cima: nunca zero). */
const upgraded = (base: number, level: number) =>
  base + Math.ceil((Math.abs(base) * 12 * level) / 100) * Math.sign(base);

/** Contribuição de uma instância aos atributos: base aprimorada + encantamentos. */
export function itemStats(inst: ItemInstance): StatMods {
  const d = gearDef(inst.def);
  if (!d) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(d.stats)) out[k] = upgraded(v ?? 0, inst.level);
  for (const id of inst.ench)
    for (const [k, v] of Object.entries(enchantDef(id)?.stats ?? {})) out[k] = (out[k] ?? 0) + (v ?? 0);
  return out as StatMods;
}
export function itemSpecial(inst: ItemInstance): Partial<GearSpecial> {
  const out: Partial<GearSpecial> = { ...(gearDef(inst.def)?.special ?? {}) };
  for (const id of inst.ench)
    for (const [k, v] of Object.entries(enchantDef(id)?.special ?? {}))
      out[k as keyof GearSpecial] = (out[k as keyof GearSpecial] ?? 0) + (v ?? 0);
  return out;
}
export const STAT_KEYS_OF = (m: StatMods) => Object.keys(m) as StatId[];

export type EquipReason = 'locked' | 'unknown' | 'level' | 'equipped' | 'two_handed' | 'down' | 'empty';

/** Soma atributos e propriedades de tudo que está equipado. Única fonte para o motor e para a UI. */
export function equipmentTotals(inv: Inventory): { stats: Record<string, number>; special: GearSpecial } {
  const stats: Record<string, number> = {};
  const special = emptySpecial();
  for (const slot of SLOT_IDS) {
    const uid = inv.equipped[slot];
    const inst = uid === undefined ? undefined : inv.items.find((i) => i.uid === uid);
    if (!inst) continue;
    for (const [k, v] of Object.entries(itemStats(inst))) stats[k] = (stats[k] ?? 0) + (v ?? 0);
    for (const [k, v] of Object.entries(itemSpecial(inst))) special[k as keyof GearSpecial] += v ?? 0;
  }
  return { stats, special };
}
