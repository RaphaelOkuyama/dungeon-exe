import type { DamageType } from './combat';
import type { Cost } from './creatures';

/**
 * Monstros de combate espacial (implementação 06). Catálogo orientado a dados: só números, nomes e IDENTIFICADORES de
 * comportamento conhecidos (`AiId`); nenhum código vem de dados. Resistências em milésimos (negativa = vulnerável).
 * Unidades: ticks simulados; distância = Manhattan.
 */
export type AiId =
  | 'melee'
  | 'goblin'
  | 'archer'
  | 'alpha'
  | 'splitter'
  | 'chameleon'
  | 'vampire'
  | 'spider'
  | 'mirror'
  | 'head'
  | 'slime_king'
  | 'skeleton_emperor'
  | 'hydra_boss';

export interface MonsterDef {
  id: string;
  name: string;
  description: string;
  hp: number;
  damage: number;
  dtype: DamageType;
  /** alcance do ataque (Manhattan) */
  range: number;
  /** ticks entre anunciar o ataque e o impacto */
  windup: number;
  /** ticks de recuperação depois do impacto */
  recover: number;
  /** ticks por passo de movimento */
  moveEvery: number;
  /** alcance de percepção: acima disso a criatura fica ociosa */
  perception: number;
  /** defesa fixa (subtrai do dano bruto) */
  armor: number;
  res: Partial<Record<DamageType, number>>;
  ai: AiId;
  xp: number;
  loot: Cost;
  concept: string;
  /** forma desenhada (silhueta) e cor base */
  shape: string;
  color: number;
  /** parâmetros do comportamento */
  params: Record<string, number>;
  /** chefe ou parte de chefe */
  boss?: boolean;
  /** variante de elite do Abismo (mesma IA do monstro base, parâmetros e números próprios) */
  elite?: string;
}

const m = (d: MonsterDef): MonsterDef => d;

export const MONSTERS: MonsterDef[] = [
  m({
    id: 'slime_small',
    name: 'Slime menor',
    description: 'Fragmento de gosma agressivo. Ataca de perto e é frágil.',
    hp: 29,
    damage: 15,
    dtype: 'physical',
    range: 1,
    windup: 70,
    recover: 80,
    moveEvery: 50,
    perception: 8,
    armor: 0,
    res: {},
    ai: 'melee',
    xp: 3,
    loot: { jelly: 1 },
    concept: 'Laços e condições',
    shape: 'blob',
    color: 0x4ade80,
    params: {},
  }),
  m({
    id: 'goblin',
    name: 'Goblin Ladrão',
    description:
      'Rápido e oportunista. Rouba algumas moedas ao acertar e foge quando ferido; se morrer, devolve o butim.',
    hp: 72,
    damage: 21,
    dtype: 'physical',
    range: 1,
    windup: 50,
    recover: 70,
    moveEvery: 45,
    perception: 8,
    armor: 0,
    res: {},
    ai: 'goblin',
    xp: 12,
    loot: { coins: 4, jelly: 2 },
    concept: 'Máquinas de estados e perseguição',
    shape: 'goblin',
    color: 0x84cc16,
    // steal: moedas por golpe (limitado a 25% das suas); fleeAt: vida (milésimos) que dispara a fuga; fleeMax: golpes roubados no máximo
    params: { steal: 5, stealCap: 10, fleeAt: 350 },
  }),
  m({
    id: 'archer',
    name: 'Arqueiro Sombrio',
    description: 'Mantém distância e dispara flechas anunciadas. Encurralado, tropeça e fica exposto.',
    hp: 64,
    damage: 27,
    dtype: 'physical',
    range: 5,
    windup: 90,
    recover: 100,
    moveEvery: 40,
    perception: 10,
    armor: 0,
    res: {},
    ai: 'archer',
    xp: 14,
    loot: { coins: 3, bones: 2 },
    concept: 'Distância e posicionamento',
    shape: 'archer',
    color: 0x6366f1,
    // keep: distância ideal mínima; stumble: ticks de tropeço quando encurralado
    params: { keep: 3, stumble: 60 },
  }),
  m({
    id: 'wolf',
    name: 'Lobo',
    description: 'Lobo menor que acompanha o alfa e ataca pelos flancos.',
    hp: 40,
    damage: 18,
    dtype: 'physical',
    range: 1,
    windup: 60,
    recover: 70,
    moveEvery: 35,
    perception: 8,
    armor: 0,
    res: {},
    ai: 'melee',
    xp: 5,
    loot: { bones: 1 },
    concept: 'Seleção de prioridades',
    shape: 'wolf',
    color: 0x94a3b8,
    params: {},
  }),
  m({
    id: 'alpha_wolf',
    name: 'Lobo Alfa',
    description:
      'Líder da matilha. Forte e veloz enquanto os lobos menores estão por perto; separado deles, perde a vantagem.',
    hp: 112,
    damage: 30,
    dtype: 'physical',
    range: 1,
    windup: 70,
    recover: 90,
    moveEvery: 40,
    perception: 9,
    armor: 1,
    res: {},
    ai: 'alpha',
    xp: 22,
    loot: { bones: 3, coins: 4 },
    concept: 'Coordenação e quebra de formações',
    shape: 'alpha',
    color: 0xcbd5e1,
    // formation: raio da formação; bonus: dano extra (milésimos) em formação; alone: dano extra (negativo) isolado
    params: { formation: 3, bonus: 300, alone: -300 },
  }),
  m({
    id: 'splitter_large',
    name: 'Slime Divisor',
    description: 'Ao ser derrotado, divide-se em dois slimes menores, até a terceira geração.',
    hp: 77,
    damage: 18,
    dtype: 'physical',
    range: 1,
    windup: 80,
    recover: 90,
    moveEvery: 60,
    perception: 8,
    armor: 0,
    res: {},
    ai: 'splitter',
    xp: 10,
    loot: { jelly: 2, coins: 1 },
    concept: 'Filas, pilhas e árvores',
    shape: 'blob_big',
    color: 0x22c55e,
    params: { depth: 0, child: 1 },
  }),
  m({
    id: 'splitter_medium',
    name: 'Slime Divisor médio',
    description: 'Segunda geração do Slime Divisor.',
    hp: 38,
    damage: 15,
    dtype: 'physical',
    range: 1,
    windup: 70,
    recover: 80,
    moveEvery: 55,
    perception: 8,
    armor: 0,
    res: {},
    ai: 'splitter',
    xp: 6,
    loot: { jelly: 1 },
    concept: 'Filas, pilhas e árvores',
    shape: 'blob',
    color: 0x4ade80,
    params: { depth: 1, child: 2 },
  }),
  m({
    id: 'splitter_small',
    name: 'Slime Divisor pequeno',
    description: 'Terceira geração: não se divide mais.',
    hp: 19,
    damage: 12,
    dtype: 'physical',
    range: 1,
    windup: 60,
    recover: 70,
    moveEvery: 45,
    perception: 8,
    armor: 0,
    res: {},
    ai: 'splitter',
    xp: 3,
    loot: { jelly: 1 },
    concept: 'Filas, pilhas e árvores',
    shape: 'blob_small',
    color: 0x86efac,
    params: { depth: 2, child: 0 },
  }),
  m({
    id: 'chameleon',
    name: 'Camaleão Arcano',
    description:
      'Muda de elemento a cada 400 ticks: ígneo, glacial, tempestuoso ou arcano. Cada forma resiste a um elemento e é vulnerável a outro.',
    hp: 144,
    damage: 27,
    dtype: 'fire',
    range: 1,
    windup: 90,
    recover: 100,
    moveEvery: 50,
    perception: 9,
    armor: 0,
    res: {},
    ai: 'chameleon',
    xp: 24,
    loot: { crystals: 2, coins: 3 },
    concept: 'Máquinas de estados e dicionários',
    shape: 'chameleon',
    color: 0xf97316,
    params: { period: 400 },
  }),
  m({
    id: 'vampire',
    name: 'Vampiro',
    description:
      'Regenera vida quando ninguém o fere e rouba a vida de quem morde. Depois de morder, fica exposto.',
    hp: 160,
    damage: 30,
    dtype: 'physical',
    range: 1,
    windup: 70,
    recover: 150,
    moveEvery: 45,
    perception: 9,
    armor: 0,
    res: { arcane: 250 },
    ai: 'vampire',
    xp: 26,
    loot: { bones: 4, crystals: 1 },
    concept: 'Temporização e cooldowns',
    shape: 'vampire',
    color: 0xb91c1c,
    // regen: pontos por intervalo; regenEvery; calm: ticks sem ser ferido para regenerar; exposeBonus: dano extra (milésimos) depois de morder
    params: { regen: 3, regenEvery: 50, calm: 120, exposeBonus: 500, drain: 1000 },
  }),
  m({
    id: 'spider',
    name: 'Aranha Venenosa',
    description: 'Morde e envenena, depois recua. O veneno causa dano periódico até acabar ou ser curado.',
    hp: 96,
    damage: 15,
    dtype: 'physical',
    range: 1,
    windup: 60,
    recover: 40,
    moveEvery: 40,
    perception: 9,
    armor: 0,
    res: { fire: -250 },
    ai: 'spider',
    xp: 18,
    loot: { bones: 2, jelly: 2 },
    concept: 'Dano periódico e estados',
    shape: 'spider',
    color: 0x7c3aed,
    // poison: dano por pulso; retreat: ticks recuando depois da mordida
    params: { poison: 3, retreat: 150 },
  }),
  m({
    id: 'mirror',
    name: 'Espelho Sombrio',
    description:
      'Observa suas últimas ações. Se você repete um padrão, ele se adapta; se você alterna, a adaptação some.',
    hp: 176,
    damage: 24,
    dtype: 'physical',
    range: 1,
    windup: 80,
    recover: 100,
    moveEvery: 50,
    perception: 9,
    armor: 0,
    res: {},
    ai: 'mirror',
    xp: 28,
    loot: { crystals: 3, cores: 1 },
    concept: 'Históricos, filas e frequências',
    shape: 'mirror',
    color: 0x64748b,
    // window: ações observadas; need: repetições para adaptar; boost: resistência (milésimos); lasts: duração
    params: { window: 8, need: 5, boost: 500, lasts: 300 },
  }),
  m({
    id: 'hydra_head',
    name: 'Cabeça de Hidra',
    description:
      'Cabeça presa ao pescoço da Hidra. Ataca quem estiver perto e volta a crescer depois de cortada.',
    hp: 64,
    damage: 24,
    dtype: 'physical',
    range: 3,
    windup: 100,
    recover: 80,
    moveEvery: 0,
    perception: 10,
    armor: 0,
    res: { ice: -250 },
    ai: 'head',
    xp: 15,
    loot: { crystals: 1 },
    concept: 'Filas de prioridade e temporizadores',
    shape: 'head',
    color: 0x16a34a,
    params: { regrow: 600, regrowHp: 500 },
  }),
  // ---- chefes e seus auxiliares ----
  m({
    id: 'slime_king',
    name: 'Rei dos Slimes',
    description: 'Gosma coroada. Ataca, se multiplica e, ferido, libera ondas de choque.',
    hp: 420,
    damage: 48,
    dtype: 'physical',
    range: 1,
    windup: 90,
    recover: 80,
    moveEvery: 70,
    perception: 20,
    armor: 0,
    res: { fire: -250 },
    ai: 'slime_king',
    xp: 120,
    loot: { coins: 40, jelly: 20 },
    concept: 'Alvos múltiplos e ataques anunciados',
    shape: 'king',
    color: 0x16a34a,
    boss: true,
    // adds: slimes por convocação; summonEvery; shockRadius; shockWindup
    params: { adds: 2, addCap: 4, summonEvery: 500, shockRadius: 2, shockWindup: 200, shockRecover: 150 },
  }),
  m({
    id: 'skeleton_guard',
    name: 'Guardião Esqueleto',
    description: 'Soldado do Imperador. Enquanto algum está de pé, o Imperador sofre menos dano.',
    hp: 72,
    damage: 18,
    dtype: 'physical',
    range: 1,
    windup: 150,
    recover: 90,
    moveEvery: 55,
    perception: 20,
    armor: 1,
    res: { physical: 250, fire: -250 },
    ai: 'melee',
    xp: 8,
    loot: { bones: 2 },
    concept: 'Priorização de alvos',
    shape: 'guard',
    color: 0xe5e0d0,
    params: {},
  }),
  m({
    id: 'skeleton_emperor',
    name: 'Imperador Esqueleto',
    description:
      'Soberano de ossos. Defende-se com armadura, convoca guardiões e, coroado, lança magia anunciada.',
    hp: 650,
    damage: 44,
    dtype: 'physical',
    range: 1,
    windup: 90,
    recover: 225,
    moveEvery: 65,
    perception: 20,
    armor: 2,
    res: { physical: 400, fire: -250 },
    ai: 'skeleton_emperor',
    xp: 220,
    loot: { bones: 30, coins: 60, runes: 4 },
    concept: 'Defesa, invocações e prioridades',
    shape: 'emperor',
    color: 0xd6d3c4,
    boss: true,
    // A vulnerabilidade física fica aberta durante a recuperação, inclusive após o raio.
    params: {
      guards: 2,
      guardEvery: 1600,
      guardReduce: 500,
      exposePhysical: -350,
      boltWindup: 220,
      boltRecover: 330,
      shieldEvery: 700,
      shieldFor: 200,
    },
  }),
  m({
    id: 'ancient_head',
    name: 'Cabeça da Hidra Ancestral',
    description:
      'Uma das três cabeças da Hidra Ancestral. Cada uma tem vida, ataque e temporizador próprios.',
    hp: 190,
    damage: 52,
    dtype: 'physical',
    range: 2,
    windup: 110,
    recover: 80,
    moveEvery: 0,
    perception: 20,
    armor: 0,
    res: { ice: -250 },
    ai: 'hydra_boss',
    xp: 60,
    loot: { crystals: 6, cores: 1 },
    concept: 'Temporizadores e prioridade',
    shape: 'head',
    color: 0x0f766e,
    boss: true,
    params: { regrow: 2400, regrowHp: 400, syncEvery: 800, syncWindup: 240 },
  }),
];

/** Elites do Abismo: reutilizam a IA do monstro base; o comportamento muda pelos parâmetros, sempre observáveis. */
const elite = (
  base: string,
  id: string,
  name: string,
  role: string,
  patch: Partial<MonsterDef>,
): MonsterDef => {
  const b = MONSTERS.find((x) => x.id === base)!;
  return {
    ...b,
    id,
    name,
    description: role,
    elite: role,
    hp: Math.round(b.hp * 1.6),
    xp: b.xp * 2,
    ...patch,
    params: { ...b.params, ...patch.params },
  };
};
MONSTERS.push(
  elite('chameleon', 'elite_prism', 'Guardião Prismático', 'Alterna a defesa a cada 250 ticks.', {
    params: { period: 250 },
  }),
  elite('wolf', 'elite_hunter', 'Predador Interceptor', 'Rápido e atento: corta a rota de fuga.', {
    moveEvery: 30,
    perception: 12,
    damage: 22,
  }),
  elite(
    'alpha_wolf',
    'elite_pack',
    'Líder da Alcateia',
    'Protege a matilha: aliados próximos batem mais forte.',
    {
      params: { formation: 4, bonus: 450, alone: -400 },
    },
  ),
  elite(
    'vampire',
    'elite_leech',
    'Sanguessuga Exposta',
    'Regenera, mas fica vulnerável por mais tempo ao se expor.',
    {
      params: { regen: 4, calm: 200, exposeBonus: 800 },
    },
  ),
  elite('spider', 'elite_weaver', 'Tecelã de Rotas', 'Recua e envenena mais forte, fechando passagens.', {
    params: { poison: 5, retreat: 100 },
  }),
  elite('mirror', 'elite_mirror', 'Espelho Vigilante', 'Reage mais cedo a ações repetidas.', {
    params: { window: 6, need: 4, boost: 600 },
  }),
);

const byId = new Map(MONSTERS.map((x) => [x.id, x]));
export const monsterDef = (id: string): MonsterDef | undefined => byId.get(id);

/** Elementos do Camaleão Arcano: resistência e vulnerabilidade (milésimos). Ordem = ciclo. */
export const CHAMELEON_FORMS: {
  id: string;
  name: string;
  dtype: DamageType;
  res: Partial<Record<DamageType, number>>;
}[] = [
  { id: 'igneous', name: 'Ígneo', dtype: 'fire', res: { fire: 750, ice: -500 } },
  { id: 'glacial', name: 'Glacial', dtype: 'ice', res: { ice: 750, fire: -500 } },
  { id: 'stormy', name: 'Tempestuoso', dtype: 'lightning', res: { lightning: 750, arcane: -500 } },
  { id: 'arcane', name: 'Arcano', dtype: 'arcane', res: { arcane: 750, physical: -500 } },
];
