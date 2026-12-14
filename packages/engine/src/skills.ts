import type { DamageType } from './combat';

/** Habilidades e efeitos (implementação 05-D). Tudo em ticks simulados e inteiros; milésimos nas frações. */
export type EffectTarget = 'hero' | 'enemy';
export interface EffectDef {
  id: string;
  /** constante da API (Effect.Burning) */
  constant: string;
  name: string;
  target: EffectTarget;
  /** duração padrão em ticks */
  duration: number;
  /** período do efeito periódico (0 = não periódico) */
  period: number;
  description: string;
}
export const EFFECTS: EffectDef[] = [
  {
    id: 'guard',
    constant: 'Guard',
    name: 'Guarda',
    target: 'hero',
    duration: 150,
    period: 0,
    description: 'Reduz o dano recebido em 50% (milésimos em `power`).',
  },
  {
    id: 'fury',
    constant: 'Fury',
    name: 'Fúria',
    target: 'hero',
    duration: 300,
    period: 0,
    description: 'Soma ataque enquanto durar.',
  },
  {
    id: 'barrier',
    constant: 'Barrier',
    name: 'Barreira Arcana',
    target: 'hero',
    duration: 400,
    period: 0,
    description: 'Absorve dano até esgotar os pontos.',
  },
  {
    id: 'regen',
    constant: 'Regeneration',
    name: 'Regeneração',
    target: 'hero',
    duration: 200,
    period: 20,
    description: 'Cura um pouco a cada 20 ticks.',
  },
  {
    id: 'defense_up',
    constant: 'DefenseUp',
    name: 'Defesa elevada',
    target: 'hero',
    duration: 600,
    period: 0,
    description: 'Soma defesa enquanto durar.',
  },
  {
    id: 'strength_up',
    constant: 'StrengthUp',
    name: 'Força elevada',
    target: 'hero',
    duration: 600,
    period: 0,
    description: 'Soma ataque enquanto durar.',
  },
  {
    id: 'poisoned',
    constant: 'Poisoned',
    name: 'Envenenado',
    target: 'hero',
    duration: 500,
    period: 50,
    description: 'Dano periódico que ignora a defesa. Um antídoto remove.',
  },
  {
    id: 'burning',
    constant: 'Burning',
    name: 'Queimadura',
    target: 'enemy',
    duration: 100,
    period: 20,
    description: 'Dano de fogo periódico no inimigo.',
  },
  {
    id: 'slow',
    constant: 'Slow',
    name: 'Lentidão',
    target: 'enemy',
    duration: 300,
    period: 0,
    description: 'Os ataques do inimigo ficam 50% mais espaçados.',
  },
  {
    id: 'vulnerable',
    constant: 'Vulnerable',
    name: 'Vulnerabilidade',
    target: 'enemy',
    duration: 200,
    period: 0,
    description: 'Resistências do inimigo caem 30 pontos percentuais.',
  },
];
const eById = new Map(EFFECTS.map((e) => [e.id, e]));
export const effectDef = (id: string) => eById.get(id);
export const effectByConstant = (c: string) => EFFECTS.find((e) => e.constant === c);

/** Instância ativa de efeito. No máximo UMA por id: reaplicar renova a duração (e usa o maior `power`), nunca acumula. */
export interface EffectInst {
  id: string;
  until: number;
  /** próximo disparo periódico (0 se não periódico) */
  next: number;
  /** intensidade: milésimos (guard), pontos (fury, barrier, regen, defesa/força, burning) */
  power: number;
}
export interface SkillsState {
  /** tick em que cada habilidade volta a ficar disponível (ausente = disponível) */
  cd: Record<string, number>;
  fx: EffectInst[];
}
export const newSkills = (): SkillsState => ({ cd: {}, fx: [] });

export interface SkillDef {
  id: string;
  constant: string;
  name: string;
  description: string;
  tech: string;
  mana: number;
  cooldown: number;
  /** tempo da ação (ticks) */
  ticks: number;
  /** dano: tipo, atributo de escala e multiplicador (milésimos) */
  damage?: { type: DamageType; scale: 'attack' | 'magic'; mult: number };
  /** efeito aplicado: no inimigo ou em si */
  apply?: { effect: string; power: number; duration?: number };
  /** cura imediata (pontos) */
  heal?: number;
  /** só em combate de treino com inimigo presente */
  needsEnemy: boolean;
  /** Investida: exige encontro espacial, alinhamento e caminho livre */
  charge?: boolean;
}
const s = (d: SkillDef): SkillDef => d;
export const SKILLS: SkillDef[] = [
  s({
    id: 'power_strike',
    constant: 'PowerStrike',
    name: 'Golpe Poderoso',
    description: 'Golpe físico com 220% do ataque.',
    tech: 'skill_basics',
    mana: 8,
    cooldown: 150,
    ticks: 40,
    damage: { type: 'physical', scale: 'attack', mult: 2200 },
    needsEnemy: true,
  }),
  s({
    id: 'guard',
    constant: 'Guard',
    name: 'Guarda',
    description: 'Reduz o dano recebido em 50% por 150 ticks.',
    tech: 'skill_basics',
    mana: 6,
    cooldown: 300,
    ticks: 20,
    apply: { effect: 'guard', power: 500 },
    needsEnemy: false,
  }),
  s({
    id: 'arcane_slash',
    constant: 'ArcaneSlash',
    name: 'Corte Arcano',
    description: 'Dano arcano com 240% da magia; deixa o inimigo vulnerável por 200 ticks.',
    tech: 'skill_magic',
    mana: 10,
    cooldown: 150,
    ticks: 40,
    damage: { type: 'arcane', scale: 'magic', mult: 2400 },
    apply: { effect: 'vulnerable', power: 300 },
    needsEnemy: true,
  }),
  s({
    id: 'fire_burst',
    constant: 'FireBurst',
    name: 'Impacto de Fogo',
    description: 'Dano de fogo (220% da magia) e queimadura.',
    tech: 'skill_magic',
    mana: 10,
    cooldown: 200,
    ticks: 40,
    damage: { type: 'fire', scale: 'magic', mult: 2200 },
    apply: { effect: 'burning', power: 3 },
    needsEnemy: true,
  }),
  s({
    id: 'frost_strike',
    constant: 'FrostStrike',
    name: 'Golpe Congelante',
    description: 'Dano de gelo (200% da magia) e lentidão.',
    tech: 'skill_magic',
    mana: 10,
    cooldown: 200,
    ticks: 40,
    damage: { type: 'ice', scale: 'magic', mult: 2000 },
    apply: { effect: 'slow', power: 500 },
    needsEnemy: true,
  }),
  s({
    id: 'shock',
    constant: 'Shock',
    name: 'Descarga Elétrica',
    description: 'Dano elétrico (280% da magia).',
    tech: 'skill_magic',
    mana: 10,
    cooldown: 160,
    ticks: 40,
    damage: { type: 'lightning', scale: 'magic', mult: 2800 },
    needsEnemy: true,
  }),
  s({
    id: 'charge',
    constant: 'Charge',
    name: 'Investida',
    description:
      'Avança em linha reta (até 3 células) até ficar ao lado do alvo e o golpeia com 150% do ataque.',
    tech: 'charge',
    mana: 8,
    cooldown: 300,
    ticks: 30,
    damage: { type: 'physical', scale: 'attack', mult: 1500 },
    needsEnemy: true,
    charge: true,
  }),
  s({
    id: 'heal',
    constant: 'Heal',
    name: 'Cura',
    description: 'Recupera 30 de vida.',
    tech: 'skill_support',
    mana: 12,
    cooldown: 250,
    ticks: 30,
    heal: 30,
    needsEnemy: false,
  }),
  s({
    id: 'fury',
    constant: 'Fury',
    name: 'Fúria',
    description: 'Soma 8 de ataque por 300 ticks.',
    tech: 'skill_support',
    mana: 8,
    cooldown: 500,
    ticks: 20,
    apply: { effect: 'fury', power: 8 },
    needsEnemy: false,
  }),
  s({
    id: 'arcane_barrier',
    constant: 'ArcaneBarrier',
    name: 'Barreira Arcana',
    description: 'Absorve 25 pontos de dano por 400 ticks.',
    tech: 'skill_support',
    mana: 14,
    cooldown: 500,
    ticks: 30,
    apply: { effect: 'barrier', power: 25 },
    needsEnemy: false,
  }),
];
const kById = new Map(SKILLS.map((x) => [x.id, x]));
export const skillDef = (id: string) => kById.get(id);
export const skillByConstant = (c: string) => SKILLS.find((x) => x.constant === c);
