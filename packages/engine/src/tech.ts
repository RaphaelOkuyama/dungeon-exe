import { type EconomyVersion } from './config';
import { RESOURCE_ENUM, type Cost } from './creatures';
import { STAT_NAMES } from './hero';
import { DAMAGE_ENUM } from './combat';
import { ENCHANTS, GEAR, SLOTS } from './equipment';
import { ITEMS, RECIPES } from './recipes';
import { EFFECTS, SKILLS } from './skills';
import { ENCOUNTERS } from './encounters';
import { ABYSS_ARITIES, ENDGAME_COMBAT_ARITIES } from './endgame';
import { BEHAVIOR_NAMES, ENC_STATUS_NAMES } from './encounter';
import { FACILITY_IDS, MATERIALS } from './facilities';
import { INDUSTRY_RECIPES } from './industryCatalog';
import { ARTIFACTS } from './challenges/artifacts';
import { GATES } from './challenges/circuits';
import { TOWERS } from './challenges/towers';
import { chessRules } from './challenges/chess';
import { lifeRules } from './challenges/life';
import { mirrorsRules } from './challenges/mirrors';
import { runesRules } from './challenges/runes';
import { snakeRules } from './challenges/snake';
import { sokobanRules } from './challenges/sokoban';
import { sudokuRules } from './challenges/sudoku';
import { tetrominoRules } from './challenges/tetromino';
import { towersRules } from './challenges/towers';
import { circuitsRules } from './challenges/circuits';

/** funções de um minijogo (move/can_move já vêm de Movimento e passam a valer no desafio) */
const gameFns = (r: { api: object }) => Object.keys(r.api).filter((n) => n !== 'move' && n !== 'can_move');
/** constantes dos desafios (impl. 11) */
export const CHALLENGE_CONSTANTS = [
  'Sokoban',
  'Snake',
  'Tetromino',
  'RuneField',
  'Mirrors',
  'Siege',
  'Circuits',
  'Sudoku',
  'Chess',
  'Automaton',
];

export type TechCategory =
  | 'fundamentos'
  | 'logica'
  | 'exploracao'
  | 'modularizacao'
  | 'dados'
  | 'infra'
  | 'invocacao'
  | 'energia'
  | 'agua'
  | 'catalisadores'
  | 'corrupcao'
  | 'economia'
  | 'rpg'
  | 'inteligencia'
  | 'espacial'
  | 'taticas'
  | 'chefes'
  | 'algoritmos'
  | 'guilda'
  | 'construcao'
  | 'industria'
  | 'logistica'
  | 'servicos'
  | 'comercio'
  | 'masmorras'
  | 'academia'
  | 'desafios'
  | 'endgame';

export interface TechDef {
  id: string;
  name: string;
  category: TechCategory;
  description: string;
  /** moedas + materiais (gelatina, ossos, cristais, núcleos...) */
  cost: { coins: number } & Cost;
  minLevel?: number;
  requires: string[];
  /** Funções e constantes liberadas. */
  unlocksFunctions: string[];
  /** Estruturas liberadas (ids de FEATURE_NAMES em @dungeon/scripting). */
  unlocksSyntax: string[];
  /** Tamanho (lado) da arena quadrada que esta tecnologia abre. */
  arena?: number;
}

export type TechStatus = 'locked' | 'available' | 'acquired';

export const CATEGORIES: { id: TechCategory; name: string }[] = [
  { id: 'fundamentos', name: 'Fundamentos' },
  { id: 'academia', name: 'Academia Arcana' },
  { id: 'logica', name: 'Lógica' },
  { id: 'exploracao', name: 'Exploração' },
  { id: 'modularizacao', name: 'Modularização' },
  { id: 'dados', name: 'Estruturas de dados' },
  { id: 'infra', name: 'Infraestrutura' },
  { id: 'invocacao', name: 'Invocação e criaturas' },
  { id: 'energia', name: 'Energia arcana' },
  { id: 'agua', name: 'Água sagrada' },
  { id: 'catalisadores', name: 'Catalisadores' },
  { id: 'corrupcao', name: 'Corrupção' },
  { id: 'economia', name: 'Economia e automação' },
  { id: 'rpg', name: 'RPG: atributos e sobrevivência' },
  { id: 'inteligencia', name: 'Inteligência dos monstros' },
  { id: 'espacial', name: 'Combate espacial' },
  { id: 'taticas', name: 'Táticas' },
  { id: 'chefes', name: 'Chefes' },
  { id: 'algoritmos', name: 'Algoritmos' },
  { id: 'masmorras', name: 'Masmorras' },
  { id: 'guilda', name: 'Guilda e concorrência' },
  { id: 'construcao', name: 'Construção da base' },
  { id: 'industria', name: 'Produção industrial' },
  { id: 'logistica', name: 'Armazéns e logística' },
  { id: 'servicos', name: 'Serviços da guilda' },
  { id: 'comercio', name: 'Comércio local' },
  { id: 'desafios', name: 'Desafios e artefatos' },
  { id: 'endgame', name: 'Portal e endgame' },
];

const t = (
  id: string,
  name: string,
  category: TechCategory,
  cost: number,
  requires: string[],
  description: string,
  extra: Partial<Pick<TechDef, 'unlocksFunctions' | 'unlocksSyntax' | 'arena' | 'minLevel'>> & {
    jelly?: number;
    materials?: Cost;
  } = {},
): TechDef => ({
  id,
  name,
  category,
  description,
  requires,
  cost: { coins: cost, ...(extra.jelly ? { jelly: extra.jelly } : {}), ...(extra.materials ?? {}) },
  ...(extra.minLevel ? { minLevel: extra.minLevel } : {}),
  unlocksFunctions: extra.unlocksFunctions ?? [],
  unlocksSyntax: extra.unlocksSyntax ?? [],
  ...(extra.arena ? { arena: extra.arena } : {}),
});

const EVENT_FUNCTIONS = new Set([
  'get_active_events',
  'get_event_type',
  'get_event_duration',
  'get_event_modifiers',
  'forecast_event',
]);

/** Orientado a dados: novos desbloqueios = novas entradas. Os custos de moedas seguem a tabela de balanceamento. */
export const TECHS: TechDef[] = [
  {
    id: 'arcane_academy',
    name: 'Academia Arcana',
    category: 'academia',
    description: 'Abre lições guiadas, contratos avaliados e a Torre da Computação.',
    cost: { coins: 3 },
    requires: ['while'],
    unlocksFunctions: [],
    unlocksSyntax: [],
  },
  t('attack', 'Ataque', 'fundamentos', 0, [], 'Ordena que o guerreiro golpeie o inimigo com a espada.', {
    unlocksFunctions: ['attack'],
  }),
  t(
    'collect',
    'Coleta',
    'fundamentos',
    1,
    ['attack'],
    'Recolhe moedas e gelatina deixadas pelos inimigos derrotados.',
    { unlocksFunctions: ['collect'] },
  ),
  t(
    'while',
    'Automação básica: while',
    'fundamentos',
    5,
    ['collect'],
    'Repete um bloco de código enquanto a condição for verdadeira.',
    { unlocksSyntax: ['while'] },
  ),

  t(
    'enemy_sense',
    'Sensor de inimigo',
    'exploracao',
    8,
    ['while'],
    'Perguntar antes de agir: há um slime aqui? Dá para atacar? Há algo para coletar?',
    {
      unlocksFunctions: [
        'enemy_nearby',
        'can_attack',
        'can_collect',
        'get_enemy_type',
        'get_enemy_health',
        'Enemy',
      ],
    },
  ),
  t(
    'if',
    'Condicional: if',
    'logica',
    12,
    ['enemy_sense'],
    'Executa um bloco somente quando uma condição é verdadeira.',
    { unlocksSyntax: ['if'] },
  ),
  t(
    'movement',
    'Movimentação',
    'exploracao',
    15,
    ['while'],
    'Move o guerreiro entre as células da arena com move(direção).',
    {
      unlocksFunctions: ['move', 'can_move', 'North', 'East', 'South', 'West'],
    },
  ),
  t(
    'else_elif',
    'Alternativas: else e elif',
    'logica',
    20,
    ['if', 'movement'],
    'Escolhe entre vários caminhos: se não for isto, tente aquilo.',
    { unlocksSyntax: ['else'] },
  ),
  t(
    'arena2',
    'Arena 2×2',
    'exploracao',
    25,
    ['movement'],
    'Expande a arena para 4 células, cada uma com seu próprio slime.',
    { arena: 2, jelly: 5 },
  ),
  t('variables', 'Variáveis', 'logica', 30, ['movement'], 'Guarda valores com nome para usar depois.', {
    unlocksSyntax: ['variables'],
  }),
  t(
    'compare',
    'Comparações',
    'logica',
    35,
    ['variables', 'if'],
    'Compara valores: ==, !=, <, >, <=, >=, in.',
    { unlocksSyntax: ['compare'] },
  ),
  t(
    'for_range',
    'Repetição: for e range',
    'logica',
    45,
    ['while'],
    'Repete um número conhecido de vezes, ou percorre uma sequência.',
    { unlocksSyntax: ['for'], unlocksFunctions: ['range'] },
  ),
  t(
    'math',
    'Matemática básica',
    'logica',
    50,
    ['variables', 'for_range'],
    'Soma, subtração, multiplicação, divisão, módulo e potência.',
    { unlocksSyntax: ['math'] },
  ),
  t(
    'pos_sense',
    'Sensores de posição',
    'exploracao',
    60,
    ['movement', 'compare'],
    'Descobre onde o guerreiro está e qual o tamanho da arena.',
    {
      unlocksFunctions: ['get_position', 'get_pos_x', 'get_pos_y', 'get_width', 'get_height'],
    },
  ),
  t('arena3', 'Arena 3×3', 'exploracao', 75, ['arena2', 'for_range'], 'Expande a arena para 9 células.', {
    arena: 3,
    jelly: 15,
  }),
  t(
    'bool_ops',
    'Operadores booleanos',
    'logica',
    85,
    ['if', 'compare'],
    'Combina condições com and, or e not.',
    { unlocksSyntax: ['bool'] },
  ),
  t(
    'flow',
    'Controle de fluxo: break e continue',
    'logica',
    100,
    ['if', 'for_range'],
    'Sai de um loop (break) ou pula para a próxima volta (continue).',
    { unlocksSyntax: ['flow'] },
  ),
  t(
    'functions',
    'Funções',
    'modularizacao',
    120,
    ['variables', 'for_range', 'if'],
    'Dá nome a um bloco de código para reutilizá-lo.',
    { unlocksSyntax: ['def'] },
  ),
  t(
    'params',
    'Parâmetros',
    'modularizacao',
    150,
    ['functions'],
    'Entrega valores a uma função quando ela é chamada.',
    { unlocksSyntax: ['params'] },
  ),
  t(
    'returns',
    'Retornos',
    'modularizacao',
    180,
    ['functions'],
    'Uma função devolve um resultado com return.',
    { unlocksSyntax: ['return'] },
  ),
  t('arena4', 'Arena 4×4', 'exploracao', 200, ['arena3'], 'Expande a arena para 16 células.', {
    arena: 4,
    jelly: 40,
    minLevel: 3,
  }),
  t(
    'lists',
    'Listas',
    'dados',
    220,
    ['variables', 'for_range'],
    'Guarda vários valores em ordem; cresce com append().',
    { unlocksSyntax: ['list'], unlocksFunctions: ['len'] },
  ),
  t(
    'tuples',
    'Tuplas',
    'dados',
    250,
    ['variables'],
    'Agrupa valores que não mudam, como uma posição (x, y).',
    { unlocksSyntax: ['tuple'] },
  ),
  t('dicts', 'Dicionários', 'dados', 300, ['variables', 'lists'], 'Associa chaves a valores.', {
    unlocksSyntax: ['dict'],
  }),
  t(
    'sets',
    'Conjuntos',
    'dados',
    350,
    ['lists', 'tuples', 'pos_sense'],
    'Guarda itens únicos e responde rápido: já vi isto?',
    { unlocksSyntax: ['set'], unlocksFunctions: ['set'] },
  ),
  t('arena5', 'Arena 5×5', 'exploracao', 400, ['arena4'], 'Expande a arena para 25 células.', {
    arena: 5,
    jelly: 80,
    minLevel: 4,
  }),
  t('arena8', 'Arena 8×8', 'exploracao', 800, ['arena5'], 'Expande a arena para 64 células.', {
    arena: 8,
    jelly: 200,
    minLevel: 6,
  }),

  t(
    'print_tech',
    'Diagnóstico: print',
    'infra',
    10,
    ['while'],
    'Escreve mensagens no console para entender seu código.',
    { unlocksFunctions: ['print'] },
  ),
  t(
    'resource_sense',
    'Sensores de recursos',
    'infra',
    30,
    ['variables', 'compare'],
    'Consulta moedas, gelatina, nível, experiência e vida.',
    {
      unlocksFunctions: [
        'get_gold',
        'get_resource',
        'get_level',
        'get_experience',
        'get_health',
        'get_max_health',
        'Resource',
      ],
    },
  ),
  t(
    'time_sense',
    'Informações temporais',
    'infra',
    40,
    ['while'],
    'Consulta o relógio simulado e espera sem gastar ações.',
    { unlocksFunctions: ['get_tick', 'wait'] },
  ),
  t('swift1', 'Reflexos I', 'infra', 150, ['while'], 'Ataque, coleta e movimento 20% mais rápidos.', {
    jelly: 20,
  }),
  t(
    'swift2',
    'Reflexos II',
    'infra',
    400,
    ['swift1'],
    'Ataque, coleta e movimento 40% mais rápidos no total.',
    { jelly: 60, minLevel: 3 },
  ),
  // ---------- implementação 03: invocação, criaturas e sensores ----------
  t(
    'tile_clear',
    'Limpeza de células',
    'invocacao',
    30,
    ['if'],
    'Limpa uma célula: tira o slime para abrir espaço a invocações, ou devolve a célula aos slimes.',
    {
      jelly: 5,
      unlocksFunctions: ['clear_tile'],
    },
  ),
  t(
    'summon_basic',
    'Invocação básica',
    'invocacao',
    40,
    ['tile_clear'],
    'Invoca criaturas em células limpas, pagando materiais de outras criaturas.',
    {
      jelly: 10,
      unlocksFunctions: ['summon', 'can_summon'],
    },
  ),
  t(
    'skeleton',
    'Esqueleto',
    'invocacao',
    60,
    ['summon_basic'],
    'Invoca Esqueletos: fortes quando juntos, rendem ossos.',
    { jelly: 15 },
  ),
  t(
    'circle',
    'Círculos mágicos',
    'invocacao',
    90,
    ['skeleton'],
    'Prepara a célula com um círculo mágico, exigido pelos elementais e construtos.',
    {
      materials: { bones: 10 },
      unlocksFunctions: ['prepare_circle'],
    },
  ),
  t(
    'tile_sense',
    'Tipo de superfície',
    'exploracao',
    40,
    ['circle', 'compare'],
    'Pergunta se a célula é pedra comum ou círculo mágico.',
    {
      unlocksFunctions: ['get_tile_type', 'Tile'],
    },
  ),
  t(
    'cost_sense',
    'Consulta de custos',
    'exploracao',
    60,
    ['summon_basic', 'dicts', 'resource_sense'],
    'Descobre quanto custa invocar uma criatura, como um dicionário.',
    {
      unlocksFunctions: ['get_cost'],
    },
  ),
  t(
    'crystal',
    'Elemental de Cristal',
    'invocacao',
    120,
    ['circle'],
    'Invoca Elementais de Cristal: exigem círculo, gelatina e ossos; rendem cristais.',
    {
      materials: { bones: 15 },
    },
  ),
  t(
    'creature_state',
    'Estado de criatura',
    'exploracao',
    100,
    ['crystal', 'compare'],
    'Consulta o estado da criatura: materializando, pronta, defeituosa, derrotada.',
    {
      materials: { crystals: 5 },
      unlocksFunctions: ['get_enemy_state', 'EnemyState'],
    },
  ),
  t(
    'golem',
    'Golem de Fusão',
    'invocacao',
    180,
    ['creature_state', 'arena2', 'for_range'],
    'Invoca Golens, que podem falhar ao materializar e se fundir em quadrados completos.',
    {
      materials: { crystals: 15 },
    },
  ),
  t(
    'fusion_sense',
    'Estado de fusão',
    'exploracao',
    150,
    ['golem'],
    'Pergunta se o golem atual é parte de uma fusão e qual o tamanho.',
    {
      materials: { crystals: 10 },
      unlocksFunctions: ['is_fused', 'get_fusion_size'],
    },
  ),
  t(
    'measure',
    'Medição',
    'exploracao',
    200,
    ['creature_state', 'compare'],
    'Mede a intensidade ou o valor rúnico da criatura atual.',
    {
      materials: { crystals: 15 },
      unlocksFunctions: ['measure'],
    },
  ),
  t(
    'measure_adjacent',
    'Medição adjacente',
    'exploracao',
    200,
    ['measure'],
    'Mede a criatura de uma célula vizinha: measure(North).',
    {
      materials: { crystals: 15 },
    },
  ),
  t(
    'energy',
    'Elemental de Energia',
    'invocacao',
    250,
    ['measure', 'arena3'],
    'Invoca Elementais de Energia: cada um com sua intensidade arcana.',
    {
      materials: { crystals: 20 },
    },
  ),
  t(
    'swap',
    'Troca de criaturas',
    'exploracao',
    150,
    ['measure'],
    'Troca a criatura atual com a vizinha: swap(direção).',
    {
      materials: { crystals: 10 },
      unlocksFunctions: ['swap'],
    },
  ),
  t(
    'rune',
    'Guardião Rúnico',
    'invocacao',
    350,
    ['swap', 'golem'],
    'Invoca Guardiões Rúnicos. Um tabuleiro ordenado dispara uma reação em cadeia.',
    {
      materials: { crystals: 20, cores: 10 },
      unlocksFunctions: ['start_serpent', 'stop_serpent', 'get_serpent_apple', 'get_serpent_length'],
    },
  ),
  t(
    'resonance',
    'Ressonância',
    'exploracao',
    300,
    ['crystal', 'tuples', 'golem'],
    'Descobre a sinergia exigida por um Elemental de Cristal.',
    {
      materials: { crystals: 15, cores: 10 },
      unlocksFunctions: ['get_synergy'],
    },
  ),
  t(
    'energy_control',
    'Controle de energia',
    'energia',
    200,
    ['energy', 'resource_sense'],
    'Gasta energia arcana para agir mais rápido. Libera o modo de consumo, is_energy_active() e get_capacity().',
    {
      materials: { energy: 30 },
      unlocksFunctions: ['set_energy_mode', 'is_energy_active', 'get_capacity', 'EnergyMode'],
    },
  ),
  t(
    'energy_reserve',
    'Reserva energética',
    'energia',
    150,
    ['energy_control', 'rune'],
    'Define uma reserva mínima que o consumo automático nunca toca: set_energy_reserve(n).',
    {
      materials: { runes: 5 },
      unlocksFunctions: ['set_energy_reserve'],
    },
  ),
  t(
    'econ_stats',
    'Estatísticas econômicas',
    'economia',
    150,
    ['crystal', 'resource_sense'],
    'Abre o painel de Economia: produção, consumo, saldo, desperdício e melhorias repetíveis.',
    {
      materials: { crystals: 5 },
    },
  ),
  t(
    'holy_spring',
    'Fonte sagrada',
    'agua',
    180,
    ['crystal', 'resource_sense'],
    'Uma fonte gera água sagrada sozinha enquanto o tempo simulado corre (1 a cada 200 ticks, até a capacidade).',
    {
      materials: { crystals: 15 },
      unlocksFunctions: ['get_capacity'],
    },
  ),
  t(
    'holy_apply',
    'Aplicação de água',
    'agua',
    100,
    ['holy_spring'],
    'Aplica água sagrada na célula atual: use_holy_water(). A bênção acelera a materialização.',
    {
      materials: { crystals: 5 },
      unlocksFunctions: ['use_holy_water'],
    },
  ),
  t(
    'blessing_sense',
    'Sensor de bênção',
    'agua',
    120,
    ['holy_apply', 'golem', 'if'],
    'Lê a bênção da célula atual: get_blessing().',
    {
      materials: { cores: 5 },
      unlocksFunctions: ['get_blessing'],
    },
  ),
  t(
    'catalysts',
    'Catalisadores arcanos',
    'catalisadores',
    250,
    ['skeleton', 'crystal'],
    'Fabrica catalisadores (craft_catalyst) e os usa para acelerar uma materialização (use_catalyst). Cada uso acumula corrupção.',
    {
      jelly: 20,
      materials: { bones: 10 },
      unlocksFunctions: ['craft_catalyst', 'use_catalyst'],
    },
  ),
  t(
    'corruption_sense',
    'Detecção de corrupção',
    'corrupcao',
    200,
    ['catalysts', 'compare'],
    'Lê a corrupção: is_corrupted() e get_corruption().',
    {
      materials: { crystals: 10 },
      unlocksFunctions: ['is_corrupted', 'get_corruption'],
    },
  ),
  t(
    'auto_research',
    'Pesquisa automatizada',
    'economia',
    500,
    ['econ_stats', 'compare', 'rune'],
    'Pesquisa conhecimento pelo código: is_unlocked, can_unlock, get_unlock_cost e unlock, com a mesma validação da Árvore.',
    {
      materials: { runes: 20 },
      unlocksFunctions: ['is_unlocked', 'can_unlock', 'get_unlock_cost', 'unlock', 'Technology'],
    },
  ),
  t(
    'vitals',
    'Sinais vitais',
    'rpg',
    50,
    ['resource_sense'],
    'Pergunta se o aventureiro está vivo: is_alive(). get_health() e get_max_health() passam a refletir a vida real.',
    { unlocksFunctions: ['is_alive'] },
  ),
  t(
    'mana_sense',
    'Sensor de mana',
    'rpg',
    80,
    ['vitals', 'if'],
    'Consulta a mana atual e máxima: get_mana() e get_max_mana().',
    { unlocksFunctions: ['get_mana', 'get_max_mana'] },
  ),
  t(
    'stat_sense',
    'Atributos',
    'rpg',
    120,
    ['vitals', 'if'],
    'Consulta qualquer atributo do aventureiro: get_stat(Stat.Attack).',
    { unlocksFunctions: ['get_stat', 'Stat'] },
  ),
  t(
    'training_field',
    'Campo de treinamento',
    'rpg',
    150,
    ['vitals', 'enemy_sense', 'if'],
    'Entra no campo de treinamento (enter_training) e sai dele (leave_training). Lá os inimigos atacam de volta; na arena de produção nada muda.',
    { unlocksFunctions: ['enter_training', 'leave_training', 'is_training'] },
  ),
  t(
    'rest',
    'Descanso',
    'rpg',
    120,
    ['training_field'],
    'rest(): fora do treino, gasta 100 ticks para recuperar 10% da vida e da mana máximas.',
    { unlocksFunctions: ['rest'] },
  ),
  t(
    'enemy_analysis',
    'Análise de inimigo',
    'rpg',
    180,
    ['training_field', 'stat_sense'],
    'Lê vida máxima, ataque e resistências do inimigo: get_enemy_max_health(), get_enemy_attack(), get_enemy_resistance(DamageType.X).',
    {
      unlocksFunctions: ['get_enemy_max_health', 'get_enemy_attack', 'get_enemy_resistance', 'DamageType'],
    },
  ),
  t(
    'equipment',
    'Equipamentos',
    'rpg',
    60,
    ['vitals', 'if'],
    'Equipa e desequipa peças: equip(), unequip(), get_equipped(), get_equipment(). Os atributos mudam de verdade.',
    {
      unlocksFunctions: ['equip', 'unequip', 'get_equipped', 'get_equipment', 'Slot'],
    },
  ),
  t(
    'skill_basics',
    'Habilidades básicas',
    'rpg',
    80,
    ['mana_sense', 'training_field', 'if'],
    'cast(), can_cast(), get_cooldown(): Golpe Poderoso e Guarda. Gastam mana e têm recarga em ticks.',
    { unlocksFunctions: ['cast', 'can_cast', 'get_cooldown', 'Skill'] },
  ),
  t(
    'skill_magic',
    'Habilidades mágicas',
    'rpg',
    120,
    ['skill_basics', 'enemy_analysis'],
    'Corte Arcano, Impacto de Fogo, Golpe Congelante e Descarga Elétrica: dano elemental que depende da resistência do inimigo.',
    {},
  ),
  t(
    'skill_support',
    'Habilidades de apoio',
    'rpg',
    110,
    ['skill_basics', 'rest'],
    'Cura, Fúria e Barreira Arcana: sustentam o aventureiro durante o combate.',
    {},
  ),
  t(
    'effect_sense',
    'Sensor de efeitos',
    'rpg',
    70,
    ['skill_basics', 'stat_sense'],
    'has_effect() e get_effect_duration(): saiba o que está ativo em você e no inimigo.',
    { unlocksFunctions: ['has_effect', 'get_effect_duration', 'Effect'] },
  ),
  t(
    'crafting',
    'Fabricação',
    'rpg',
    100,
    ['equipment', 'resource_sense'],
    'craft(), can_craft(), get_recipe_cost(): fabrica peças de equipamento com gelatina, ossos, cristais, núcleos, runas e essência.',
    { unlocksFunctions: ['craft', 'can_craft', 'get_recipe_cost', 'Recipe'] },
  ),
  t(
    'alchemy',
    'Alquimia',
    'rpg',
    90,
    ['crafting', 'mana_sense'],
    'Poções e elixires: get_item_count(), can_use_item(), use_item(). Só são consumidos por código.',
    { unlocksFunctions: ['get_item_count', 'can_use_item', 'use_item', 'Item'] },
  ),
  t(
    'gear_upgrade',
    'Aprimoramento',
    'rpg',
    110,
    ['crafting', 'item_sense'],
    'upgrade_item() e get_item_level(): +1 a +5, cada nível custa mais e dá +12% nos atributos da peça.',
    { unlocksFunctions: ['upgrade_item', 'get_item_level'] },
  ),
  t(
    'recycling',
    'Reciclagem',
    'rpg',
    80,
    ['crafting', 'item_sense'],
    'recycle_item(): desmonta uma peça fora de uso e devolve parte dos materiais.',
    { unlocksFunctions: ['recycle_item'] },
  ),
  t(
    'enchanting',
    'Encantamentos',
    'rpg',
    140,
    ['gear_upgrade', 'rune'],
    'enchant(): até 2 encantamentos por peça, com runas e essência corrompida.',
    { unlocksFunctions: ['enchant', 'Enchant'] },
  ),
  t(
    'item_sense',
    'Consulta de itens',
    'rpg',
    90,
    ['equipment', 'lists', 'stat_sense'],
    'Lista e compara peças: get_items(), get_item_type(), get_item_stat().',
    { unlocksFunctions: ['get_items', 'get_item_type', 'get_item_stat', 'Gear'] },
  ),
  // ---- implementação 06: combate espacial, inteligência dos monstros e chefes ----
  t(
    'encounters',
    'Encontros de combate',
    'espacial',
    200,
    ['training_field', 'lists'],
    'Entra em arenas de combate com paredes: enter_encounter(), leave_encounter(), get_encounter_state().',
    {
      unlocksFunctions: [
        'enter_encounter',
        'leave_encounter',
        'get_encounter_state',
        'Encounter',
        'EncounterState',
      ],
    },
  ),
  t(
    'target_sense',
    'Seleção de alvos',
    'espacial',
    120,
    ['encounters'],
    'get_enemies() lista os inimigos; attack(id) e cast(habilidade, id) escolhem o alvo; get_enemy_health(id) e get_enemy_type(id) consultam um alvo.',
    { unlocksFunctions: ['get_enemies'] },
  ),
  t(
    'position_sense',
    'Sensores de posição inimiga',
    'espacial',
    100,
    ['target_sense', 'pos_sense', 'tuples'],
    'get_enemy_position(id) e get_enemy_distance(id): onde está e a que distância (Manhattan).',
    { unlocksFunctions: ['get_enemy_position', 'get_enemy_distance'] },
  ),
  t(
    'dodge',
    'Esquiva',
    'espacial',
    160,
    ['encounters', 'movement'],
    'dodge(direção): desloca até 2 células e protege por 40 ticks; recarga de 120 ticks.',
    { unlocksFunctions: ['dodge'] },
  ),
  t(
    'charge',
    'Investida',
    'espacial',
    220,
    ['skill_basics', 'position_sense', 'dodge'],
    'cast(Skill.Charge, id): avança até 3 células em linha reta até o alvo e o golpeia.',
  ),
  t(
    'behavior_sense',
    'Observação de comportamento',
    'inteligencia',
    120,
    ['target_sense'],
    'get_enemy_behavior(id) devolve o estado atual do monstro (Behavior.Chasing, Behavior.Telegraphing...).',
    { unlocksFunctions: ['get_enemy_behavior', 'Behavior'] },
  ),
  t(
    'combat_memory',
    'Memória de combate',
    'inteligencia',
    150,
    ['behavior_sense'],
    'get_recent_actions() e get_damage_taken(): o que você fez há pouco e quanto já sofreu neste encontro.',
    { unlocksFunctions: ['get_recent_actions', 'get_damage_taken'] },
  ),
  t(
    'threat_sense',
    'Percepção de ameaças',
    'taticas',
    140,
    ['encounters', 'tuples'],
    'get_incoming_attacks(), get_attack_cells(ataque) e get_attack_impact_tick(ataque): ataques anunciados, área e instante do impacto.',
    { unlocksFunctions: ['get_incoming_attacks', 'get_attack_cells', 'get_attack_impact_tick'] },
  ),
  t(
    'weakness_sense',
    'Análise de vulnerabilidades',
    'taticas',
    130,
    ['target_sense', 'enemy_analysis'],
    'get_enemy_resistance(tipo, id): a resistência atual do alvo escolhido (negativa = vulnerável); o Camaleão, o Espelho e o Imperador mudam a sua.',
  ),
  t(
    'boss_sense',
    'Análise de chefes',
    'chefes',
    300,
    ['target_sense', 'threat_sense', 'behavior_sense'],
    'Libera os desafios de chefe e get_boss_phase(), get_boss_health(), get_boss_parts().',
    { unlocksFunctions: ['get_boss_phase', 'get_boss_health', 'get_boss_parts'] },
  ),
  t(
    'antidote',
    'Antídoto',
    'rpg',
    90,
    ['alchemy', 'effect_sense'],
    'Receita Recipe.Antidote e Item.Antidote: remove Effect.Poisoned.',
  ),
  // ---- implementação 07: masmorras, exploração e algoritmos ----
  t(
    'numeric_tools',
    'Ferramentas numéricas',
    'algoritmos',
    70,
    ['lists', 'compare', 'math'],
    'min(), max(), abs() e sum(): menor, maior, valor absoluto e soma de números ou de uma lista.',
    { unlocksFunctions: ['min', 'max', 'abs', 'sum'] },
  ),
  t(
    'list_tools',
    'Ferramentas de lista',
    'algoritmos',
    90,
    ['lists', 'tuples', 'numeric_tools'],
    'sorted(), list(), tuple() e str(); métodos de lista insert, extend, remove, index, count, sort, reverse e clear: pilhas, filas e ordenação.',
    { unlocksFunctions: ['sorted', 'list', 'tuple', 'str'] },
  ),
  t(
    'recursion',
    'Recursão',
    'algoritmos',
    160,
    ['functions', 'params', 'returns', 'list_tools'],
    'Uma função pode chamar a si mesma (profundidade máxima de 128). Nenhuma masmorra exige recursão: todo problema tem versão iterativa.',
    { unlocksSyntax: ['recursion'] },
  ),
  t(
    'dungeon_entry',
    'Entrada em masmorras',
    'masmorras',
    180,
    ['movement', 'pos_sense', 'tuples', 'lists', 'training_field'],
    'enter_dungeon(Dungeon.Crypt), leave_dungeon(), get_world_type() e get_dungeon_id(): expedições em masmorras com paredes e névoa.',
    {
      minLevel: 3,
      unlocksFunctions: [
        'enter_dungeon',
        'leave_dungeon',
        'get_world_type',
        'get_dungeon_id',
        'Dungeon',
        'WorldType',
      ],
    },
  ),
  t(
    'vision',
    'Visão e memória do mapa',
    'exploracao',
    90,
    ['dungeon_entry', 'tile_sense', 'sets'],
    'is_visible(), is_discovered(), get_visible_tiles(), get_move_cost(), get_exit_position() e get_exploration_progress(): a névoa e o que você já viu.',
    {
      unlocksFunctions: [
        'get_visible_tiles',
        'is_visible',
        'is_discovered',
        'get_move_cost',
        'get_exit_position',
        'get_exploration_progress',
      ],
    },
  ),
  t(
    'object_sense',
    'Objetos da masmorra',
    'exploracao',
    100,
    ['vision', 'dicts'],
    'get_objects(), get_object_type(), get_object_position() e get_object_info(): portas, chaves, placas, portais, baús e mecanismos.',
    {
      unlocksFunctions: [
        'get_objects',
        'get_object_type',
        'get_object_position',
        'get_object_info',
        'Object',
      ],
    },
  ),
  t(
    'mechanisms',
    'Mecanismos',
    'masmorras',
    110,
    ['object_sense'],
    'interact(id) abre portas (com chave), pega chaves, usa portais, gira espelhos, ativa runas e recolhe tesouros; get_keys() lista as chaves.',
    { unlocksFunctions: ['interact', 'get_keys'] },
  ),
  t(
    'trap_sense',
    'Percepção de armadilhas',
    'masmorras',
    120,
    ['object_sense'],
    'get_traps(), get_trap_state(), get_trap_next_activation() e get_trap_cells(): quando e onde cada armadilha ataca.',
    {
      unlocksFunctions: [
        'get_traps',
        'get_trap_state',
        'get_trap_next_activation',
        'get_trap_cells',
        'TrapState',
      ],
    },
  ),
  t(
    'trap_disarm',
    'Desarmar armadilhas',
    'masmorras',
    140,
    ['trap_sense', 'mechanisms'],
    'interact(id) numa armadilha periódica inativa a desarma em definitivo.',
  ),
  t(
    'vision_range',
    'Visão ampliada',
    'exploracao',
    110,
    ['vision'],
    'O alcance da visão em masmorras aumenta em 1 célula. Paredes continuam bloqueando.',
  ),
  t(
    'maze_craft',
    'Criação de labirintos',
    'masmorras',
    260,
    ['mechanisms', 'catalysts', 'list_tools'],
    'create_maze(5 ou 7) e reuse_maze(): gasta essência corrompida para gerar um labirinto com tesouro de ouro ancestral e um Minotauro.',
    { minLevel: 5, unlocksFunctions: ['create_maze', 'reuse_maze'] },
  ),
  t(
    'maze_large',
    'Labirintos grandes',
    'masmorras',
    360,
    ['maze_craft', 'trap_sense'],
    'create_maze(9 ou 11): corredores mais longos, mais essência e mais ouro ancestral.',
    { minLevel: 7, materials: { ancient: 3 } },
  ),
  t(
    'maze_huge',
    'Labirintos enormes',
    'masmorras',
    520,
    ['maze_large'],
    'create_maze(15): o maior labirinto, com a melhor recompensa.',
    { minLevel: 8, materials: { ancient: 8 } },
  ),
  t(
    'guild_company',
    'Companhia',
    'guilda',
    60,
    ['arena2', 'time_sense', 'variables'],
    'Recrute um segundo aventureiro. Cada script avança no próprio ritmo sob o relógio da campanha.',
    {
      jelly: 10,
      unlocksFunctions: [
        'get_self_id',
        'get_self_name',
        'get_adventurers',
        'get_adventurer_state',
        'spawn_agent',
        'wait_for',
        'has_finished',
        'agent_count',
        'max_agents',
      ],
    },
  ),
  t(
    'guild_group',
    'Grupo',
    'guilda',
    150,
    ['guild_company', 'skeleton'],
    'A capacidade da guilda sobe para quatro aventureiros.',
    { materials: { bones: 10 } },
  ),
  t(
    'guild_squad',
    'Esquadrão',
    'guilda',
    300,
    ['guild_group', 'crystal'],
    'A capacidade da guilda sobe para oito aventureiros.',
    { materials: { crystals: 15 } },
  ),
  t(
    'guild_order',
    'Ordem Arcana',
    'guilda',
    550,
    ['guild_squad', 'golem'],
    'A capacidade da guilda sobe para dezesseis aventureiros.',
    { materials: { cores: 10, crystals: 30 } },
  ),
  t(
    'guild_grand',
    'Grande Guilda',
    'guilda',
    900,
    ['guild_order', 'maze_craft'],
    'A capacidade da guilda sobe para trinta e dois aventureiros.',
    { materials: { ancient: 2, cores: 20 } },
  ),
  t(
    'guild_reservations',
    'Reservas de estoque',
    'guilda',
    75,
    ['guild_company', 'resource_sense'],
    'Reserva quantidade de material para a execução atual. Gastos autorizados consomem a reserva primeiro.',
    {
      unlocksFunctions: [
        'get_available_resource',
        'get_reserved_resource',
        'reserve_resource',
        'release_reservation',
        'get_reservation_state',
      ],
    },
  ),
  t(
    'guild_messages',
    'Mensagens da guilda',
    'guilda',
    60,
    ['guild_company'],
    'Envia mensagens entre aventureiros e espera respostas com prazo.',
    {
      unlocksFunctions: [
        'send_message',
        'receive_message',
        'has_message',
        'broadcast_message',
        'wait_message',
      ],
    },
  ),
  t(
    'guild_memory',
    'Memória e operações atômicas',
    'guilda',
    90,
    ['guild_messages', 'math'],
    'Compartilha valores serializados. Atualize contadores e compare valores atomicamente.',
    { unlocksFunctions: ['shared_get', 'shared_set', 'atomic_add', 'compare_and_set'] },
  ),
  t(
    'guild_sync',
    'Locks e semáforos',
    'guilda',
    100,
    ['guild_memory', 'guild_reservations'],
    'Coordena seções críticas e permissões com espera limitada.',
    { unlocksFunctions: ['acquire_lock', 'release_lock', 'acquire_semaphore', 'release_semaphore'] },
  ),
  t(
    'guild_tasks',
    'Filas de trabalho',
    'guilda',
    120,
    ['guild_sync', 'guild_group'],
    'Publica tarefas que um único aventureiro pode reivindicar por vez.',
    { unlocksFunctions: ['enqueue_task', 'claim_task', 'complete_task', 'fail_task'] },
  ),
  t(
    'guild_sectors',
    'Divisão de setores',
    'guilda',
    65,
    ['guild_company', 'movement'],
    'Reserva células de produção para o script atual por um prazo.',
    { unlocksFunctions: ['reserve_tile', 'release_tile'] },
  ),
  t(
    'guild_party',
    'Combate em equipe',
    'guilda',
    100,
    ['guild_group', 'encounters'],
    'Permite que aventureiros participem do encontro do líder e observem seus aliados.',
    { unlocksFunctions: ['join_ally_encounter', 'get_allies', 'get_ally_health', 'get_ally_position'] },
  ),
  t(
    'guild_aid',
    'Cura de aliados',
    'guilda',
    100,
    ['guild_party', 'skill_support'],
    'Permite lançar Cura em um aliado a até dois passos de distância no mesmo encontro.',
    { unlocksFunctions: ['heal_ally'] },
  ),
  t(
    'base_construction',
    'Construção da base',
    'construcao',
    95,
    ['guild_company', 'movement'],
    'Implante o Quartel-general e programe projetos sobre o relógio da campanha.',
    {
      jelly: 14,
      unlocksFunctions: [
        'Building',
        'get_base_width',
        'get_base_height',
        'get_facilities',
        'can_build',
        'build',
        'get_facility_type',
        'get_facility_level',
        'get_facility_state',
        'can_upgrade_facility',
        'upgrade_facility',
        'move_facility',
        'dismantle_facility',
        'expand_base',
        'get_build_cost',
      ],
    },
  ),
  t(
    'base_industry',
    'Filas industriais',
    'industria',
    120,
    ['base_construction', 'crafting'],
    'Produza em Ferreiros e Alquimistas com filas, lotes e saídas limitadas.',
    {
      unlocksFunctions: [
        'IndustrialRecipe',
        'get_production_queue',
        'get_queue_capacity',
        'can_enqueue_production',
        'enqueue_production',
        'get_job_state',
        'get_job_progress',
        'set_job_priority',
        'cancel_job',
        'collect_production',
        'get_industrial_cost',
      ],
    },
  ),
  t(
    'base_refining',
    'Cadeias de refino',
    'industria',
    135,
    ['base_industry', 'crystal'],
    'Planeje dependências da Refinaria e use materiais especializados.',
    { unlocksFunctions: ['Material', 'get_material_stock'] },
  ),
  t(
    'base_runes',
    'Oficina de Runas',
    'industria',
    170,
    ['base_refining', 'enchanting'],
    'Use essência e componentes refinados em processos rúnicos.',
  ),
  t(
    'base_logistics',
    'Armazém e controle de fluxo',
    'logistica',
    100,
    ['base_refining', 'guild_reservations'],
    'Amplie buffers, planeje níveis de estoque e programe prioridades de instalações.',
    {
      unlocksFunctions: [
        'get_material_capacity',
        'set_material_limit',
        'set_facility_priority',
        'pause_facility',
        'resume_facility',
        'get_production_rate',
        'get_consumption_rate',
      ],
    },
  ),
  t(
    'base_energy',
    'Distribuição de energia',
    'energia',
    140,
    ['base_logistics', 'energy_control'],
    'Controle o piso de energia industrial e converta cristais e núcleos na Torre Arcana.',
    {
      unlocksFunctions: [
        'get_energy_supply',
        'get_energy_demand',
        'set_industrial_reserve',
        'set_facility_energy_limit',
      ],
    },
  ),
  t(
    'base_services',
    'Serviços da guilda',
    'servicos',
    125,
    ['base_construction', 'training_field', 'rest', 'holy_spring'],
    'Biblioteca, Academia e Santuário integram pesquisa, treino e descanso.',
    { unlocksFunctions: ['research_at', 'train_at', 'recover_at'] },
  ),
  t(
    'base_expeditions',
    'Infraestrutura de expedições',
    'servicos',
    180,
    ['base_services', 'base_runes', 'dungeon_entry', 'guild_tasks'],
    'Câmara de Invocação, Sala de Expedições e Portal preparam trabalho, viagens e suprimentos.',
    { unlocksFunctions: ['prepare_expedition', 'travel_from_base'] },
  ),
  t(
    'base_trade',
    'Comércio local e tesouraria',
    'comercio',
    145,
    ['base_logistics', 'base_services'],
    'Negocie recursos renováveis com preços por estoque, limites de lote e orçamentos.',
    {
      unlocksFunctions: [
        'get_market_stock',
        'get_buy_price',
        'get_sell_price',
        'market_buy',
        'market_sell',
        'set_budget',
        'get_budget',
        'reserve_budget',
      ],
    },
  ),
  t(
    'base_equipment',
    'Oficina de equipamento',
    'industria',
    115,
    ['base_runes', 'gear_upgrade', 'recycling'],
    'Use o Ferreiro para aprimorar e reciclar e a Oficina de Runas para encantar.',
    { unlocksFunctions: ['workshop_upgrade', 'workshop_recycle', 'workshop_enchant'] },
  ),
  // ferramentas de desenvolvimento (impl. 10): liberam painéis, não funções nem poder no mundo
  t(
    'debugger',
    'Depurador',
    'modularizacao',
    150,
    ['functions'],
    'Breakpoints, passos (entrar, pular, sair), pilha de chamadas e expressões observadas. Só observa: nunca muda o mundo.',
  ),
  t(
    'profiler',
    'Profiler',
    'modularizacao',
    200,
    ['debugger', 'time_sense'],
    'Mede instruções, ticks de cálculo e de ação por linha, por função e por chamada da API.',
  ),
  t(
    'laboratory',
    'Laboratório',
    'modularizacao',
    250,
    ['debugger', 'returns'],
    'Mundos de teste isolados: testes, comparação de versões, replays. Nada volta para a campanha.',
  ),
  // desafios algorítmicos (impl. 11): opcionais, nunca obrigatórios para a produção
  t(
    'challenge_hall',
    'Salão dos Desafios',
    'desafios',
    200,
    ['movement', 'functions', 'tuples'],
    'Minijogos controlados só por código. Entrar, sair, reiniciar, estado, pontuação e recordes.',
    {
      unlocksFunctions: [
        'get_challenges',
        'enter_challenge',
        'leave_challenge',
        'restart_challenge',
        'get_challenge_state',
        'get_challenge_score',
        'get_challenge_type',
        'get_board_size',
        'get_challenge_record',
        'get_fragments',
        'Challenge',
        'Difficulty',
        'ChallengeState',
      ],
    },
  ),
  t(
    'rune_blocks',
    'Blocos Rúnicos',
    'desafios',
    150,
    ['challenge_hall', 'lists'],
    'Câmara dos Guardiões: empurre blocos até os destinos.',
    {
      unlocksFunctions: [...gameFns(sokobanRules), 'BoardCell'],
    },
  ),
  t(
    'serpent_crown',
    'Coroa da Serpente',
    'desafios',
    250,
    ['challenge_hall', 'sets'],
    'Sensores da Serpente Ancestral e forja de artefatos. A coroa precisa ser forjada antes de entrar.',
    {
      unlocksFunctions: [...gameFns(snakeRules), 'craft_artifact', 'get_artifacts', 'get_scales', 'Artifact'],
    },
  ),
  t(
    'artifact_binding',
    'Vínculo de Artefatos',
    'desafios',
    300,
    ['serpent_crown'],
    'Equipar um artefato modificador muda as regras só dentro do desafio.',
    {
      unlocksFunctions: [
        'equip_artifact',
        'unequip_artifact',
        'get_active_artifact',
        'get_direction_transform',
        'get_challenge_deadline',
      ],
    },
  ),
  t(
    'tetrominoes',
    'Tetraminós',
    'desafios',
    200,
    ['challenge_hall', 'lists'],
    'Forja dos Tetraminós: gire, mova e solte peças de quatro células.',
    {
      unlocksFunctions: [...gameFns(tetrominoRules), 'Piece'],
    },
  ),
  t(
    'inference',
    'Inferência',
    'desafios',
    200,
    ['challenge_hall', 'sets'],
    'Campo de Runas: deduza células seguras pelos números vizinhos.',
    {
      unlocksFunctions: [...gameFns(runesRules), 'CellState'],
    },
  ),
  t(
    'mirror_optics',
    'Óptica dos Espelhos',
    'desafios',
    200,
    ['challenge_hall', 'lists'],
    'Câmara dos Espelhos: emissores, filtros, divisores e receptores.',
    {
      unlocksFunctions: gameFns(mirrorsRules),
    },
  ),
  t(
    'siege_towers',
    'Torres de Cerco',
    'desafios',
    250,
    ['challenge_hall', 'lists'],
    'Cerco da Fortaleza: torres, melhorias, alvos e ondas.',
    {
      unlocksFunctions: [...gameFns(towersRules), 'Tower'],
    },
  ),
  t(
    'arcane_circuits',
    'Circuitos Arcanos',
    'desafios',
    250,
    ['challenge_hall', 'bool_ops'],
    'Portas lógicas, ligações e tabelas-verdade.',
    {
      unlocksFunctions: [...gameFns(circuitsRules), 'Component'],
    },
  ),
  t(
    'constraints',
    'Restrições',
    'desafios',
    300,
    ['challenge_hall', 'recursion'],
    'Tabuleiro das Nove Runas: satisfação de restrições e backtracking.',
    {
      unlocksFunctions: gameFns(sudokuRules),
    },
  ),
  t(
    'arcane_chess',
    'Xadrez Arcano',
    'desafios',
    350,
    ['challenge_hall', 'recursion'],
    'Lances legais, xeque e problemas de mate contra um defensor com busca limitada.',
    {
      unlocksFunctions: gameFns(chessRules),
    },
  ),
  t(
    'automata',
    'Autômatos',
    'desafios',
    250,
    ['challenge_hall', 'lists'],
    'Jardim dos Autômatos: células, gerações e regras de vizinhança.',
    {
      unlocksFunctions: gameFns(lifeRules),
    },
  ),
  t(
    'admin_automation',
    'Automação administrativa',
    'economia',
    40,
    ['while', 'if'],
    'has_tech(), can_learn_tech() e learn_tech(): o líder estuda conhecimentos pelo código, pagando o preço normal da árvore.',
    { unlocksFunctions: ['has_tech', 'can_learn_tech', 'learn_tech'] },
  ),
  t(
    'orchestration',
    'Orquestração da guilda',
    'guilda',
    120,
    ['guild_company', 'admin_automation'],
    'recruit_adventurer(), run_registered() e get_script_state(): o líder recruta, atribui scripts registrados e acompanha falhas.',
    {
      unlocksFunctions: [
        'recruit_adventurer',
        'get_registered_scripts',
        'run_registered',
        'get_script_state',
        'stop_adventurer',
      ],
    },
  ),
  t(
    'abyss_portal',
    'Portal do Abismo',
    'endgame',
    220,
    ['dungeon_entry', 'vision'],
    'enter_abyss(), descend() e extract(): expedições de profundidade crescente após o Portal das Três Marcas.',
    { unlocksFunctions: ABYSS_ARITIES.map(([name]) => name) },
  ),
  t(
    'endgame_combat',
    'Sequências de combate',
    'endgame',
    260,
    ['abyss_portal', 'encounters'],
    'enter_boss_rush(), enter_arcane_arena() e continue_endgame(): chefes e adversários locais em sequência, com suprimentos limitados.',
    {
      unlocksFunctions: ENDGAME_COMBAT_ARITIES.filter(([name]) => !EVENT_FUNCTIONS.has(name)).map(
        ([name]) => name,
      ),
    },
  ),
  t(
    'dynamic_events',
    'Eventos dinâmicos',
    'endgame',
    160,
    ['abyss_portal', 'dicts'],
    'get_active_events() e get_event_type(id): perceba eventos aceitos pela guilda e adapte a automação.',
    { unlocksFunctions: [...EVENT_FUNCTIONS] },
  ),
];

/** Funções que o jogo implementa fora do interpretador (host) e constantes. */
export const CONSTANTS = [
  'North',
  'East',
  'South',
  'West',
  'Resource',
  'Enemy',
  'EnemyState',
  'Tile',
  'EnergyMode',
  'Technology',
  'Stat',
  'DamageType',
  'Slot',
  'Gear',
  'Skill',
  'Effect',
  'Recipe',
  'Item',
  'Enchant',
  'Encounter',
  'EncounterState',
  'Behavior',
  'Dungeon',
  'WorldType',
  'Building',
  'IndustrialRecipe',
  'Material',
  'Object',
  'TrapState',
  'Challenge',
  'Difficulty',
  'ChallengeState',
  'Artifact',
  'BoardCell',
  'CellState',
  'Piece',
  'Tower',
  'Component',
];
export const NAMESPACES: Record<string, string[]> = {
  Building: FACILITY_IDS,
  IndustrialRecipe: INDUSTRY_RECIPES.map((recipe) => recipe.constant),
  Material: Object.keys(MATERIALS),
  Resource: Object.values(RESOURCE_ENUM),
  EnergyMode: ['Off', 'Auto', 'Reserve'],
  Enemy: ['Slime', 'Skeleton', 'CrystalElemental', 'Golem', 'EnergyElemental', 'RuneGuardian'],
  EnemyState: ['Empty', 'Materializing', 'Ready', 'Failed', 'Defeated', 'FusionMember'],
  Tile: ['Stone', 'Circle', 'Wall', 'Rubble', 'Ice', 'Poison', 'Lava', 'Water', 'Bridge'],
  Dungeon: ['Crypt', 'Crystal', 'Maze'],
  WorldType: ['Production', 'Combat', 'Dungeon'],
  Object: [
    'Door',
    'Key',
    'Plate',
    'Portal',
    'Trap',
    'Rune',
    'Mirror',
    'Emitter',
    'Receiver',
    'Chest',
    'Gate',
    'Exit',
    'Entry',
  ],
  TrapState: ['Idle', 'Warning', 'Active'],
  Stat: STAT_NAMES,
  DamageType: Object.values(DAMAGE_ENUM),
  Slot: SLOTS.map((x) => x.name),
  Gear: GEAR.map((x) => x.constant),
  Skill: SKILLS.map((x) => x.constant),
  Effect: EFFECTS.map((x) => x.constant),
  Recipe: RECIPES.map((x) => x.constant),
  Item: ITEMS.map((x) => x.constant),
  Enchant: ENCHANTS.map((x) => x.constant),
  Encounter: ENCOUNTERS.map((x) => x.constant),
  EncounterState: Object.values(ENC_STATUS_NAMES),
  Behavior: [...Object.values(BEHAVIOR_NAMES), 'Investigating'],
  Challenge: CHALLENGE_CONSTANTS,
  Difficulty: ['Apprentice', 'Expert', 'Master'],
  ChallengeState: ['Available', 'Active', 'Victory', 'Defeat', 'Abandoned', 'Completed'],
  Artifact: ARTIFACTS.map((a) => a.constant),
  BoardCell: ['Wall', 'Block', 'Goal', 'Floor'],
  CellState: ['Hidden', 'Revealed', 'Flagged'],
  Piece: ['I', 'O', 'T', 'S', 'Z', 'J', 'L'],
  Tower: [...TOWERS],
  Component: [...GATES],
};
/** Id da tecnologia → nome da constante (PascalCase): energy_control → EnergyControl. */
export const techConstant = (id: string) =>
  id
    .split('_')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
NAMESPACES.Technology = TECHS.map((x) => techConstant(x.id));
export const techFromConstant = (name: string) => TECHS.find((x) => techConstant(x.id) === name)?.id;
export const ALL_FUNCTIONS = [...new Set(TECHS.flatMap((x) => x.unlocksFunctions))];

const byId = new Map(TECHS.map((x) => [x.id, x]));
export const techById = (id: string) => byId.get(id);

export function techStatus(techs: readonly string[], id: string): TechStatus {
  if (techs.includes(id)) return 'acquired';
  const def = byId.get(id);
  return def && def.requires.every((r) => techs.includes(r)) ? 'available' : 'locked';
}

const STARTER_TECHS = new Set([
  'attack',
  'collect',
  'while',
  'arcane_academy',
  'enemy_sense',
  'if',
  'movement',
  'else_elif',
  'tile_clear',
  'summon_basic',
  'skeleton',
]);

/** Custo efetivo da tecnologia conforme a versão da economia (v1 legado, v2 rebalanceamento rígido). */
export function techCost(def: TechDef, economyVersion: EconomyVersion = 1): { coins: number } & Cost {
  if (economyVersion < 2 || STARTER_TECHS.has(def.id)) return def.cost;
  const baseCoins = def.cost.coins;
  const coinMult = baseCoins <= 100 ? 1.5 : baseCoins <= 400 ? 2.2 : 3.0;
  const out: { coins: number } & Cost = { coins: Math.round(baseCoins * coinMult) };
  for (const [k, v] of Object.entries(def.cost)) {
    if (k === 'coins' || !v) continue;
    (out as Record<string, number>)[k] = Math.ceil(v * 1.8);
  }
  // Expansões de arena exigem materiais das criaturas na v2 (impede zerar só no slime)
  if (def.id === 'arena4') {
    out.coins = 400;
    out.bones = Math.max(out.bones ?? 0, 30);
  } else if (def.id === 'arena5') {
    out.coins = 1000;
    out.crystals = Math.max(out.crystals ?? 0, 40);
  } else if (def.id === 'arena8') {
    out.coins = 2400;
    out.cores = Math.max(out.cores ?? 0, 60);
  }
  return out;
}

export type MasteryId =
  | 'isolatedSkeletons'
  | 'resonanceBonuses'
  | 'blessedMaterializations'
  | 'maxFusionDefeated'
  | 'maxEnergyStreak'
  | 'chainReactions'
  | 'weaknessKills'
  | 'spawnedAgents'
  | 'throughputMet';

export type MasteryState = Partial<Record<MasteryId, number>>;

export interface MasteryGate {
  key: MasteryId;
  min: number;
  label: string;
}

/** Portões de maestria (economia v2): provam uso real das funções da árvore antes de abrir o próximo tier. */
export const TECH_MASTERY: Record<string, MasteryGate[]> = {
  crystal: [{ key: 'isolatedSkeletons', min: 4, label: 'Forme 4 Esqueletos isolados (padrão xadrez)' }],
  golem: [{ key: 'resonanceBonuses', min: 1, label: 'Ative 1 Ressonância de Cristal com get_synergy()' }],
  rune: [{ key: 'maxFusionDefeated', min: 2, label: 'Derrote 1 Colosso de Golem fundido (≥ 2×2)' }],
  dungeon_entry: [
    { key: 'chainReactions', min: 1, label: 'Dispare 1 reação em cadeia de Guardiões Rúnicos' },
    { key: 'weaknessKills', min: 1, label: 'Derrote 1 inimigo no treino explorando fraqueza elemental' },
  ],
  guild_squad: [{ key: 'spawnedAgents', min: 1, label: 'Despache 1 agente paralelo com spawn_agent()' }],
};

export function masteryBlock(
  id: string,
  mastery: MasteryState | undefined,
  economyVersion: EconomyVersion = 1,
): string | null {
  if (economyVersion < 2) return null;
  const gates = TECH_MASTERY[id];
  if (!gates) return null;
  for (const g of gates) {
    const have = mastery?.[g.key] ?? 0;
    if (have < g.min) return `Maestria pendente: ${g.label} (${have}/${g.min}).`;
  }
  return null;
}

/** Primeiro motivo pelo qual uma tecnologia não pode ser comprada agora (null = pode). */
export function blockReason(
  techs: readonly string[],
  level: number,
  coins: number,
  jelly: number,
  id: string,
  stock: Partial<Record<string, number>> = {},
  economyVersion: EconomyVersion = 1,
  mastery?: MasteryState,
): string | null {
  const def = byId.get(id);
  if (!def) return 'Conhecimento desconhecido.';
  if (techs.includes(id)) return 'Já adquirido.';
  const missing = def.requires.filter((r) => !techs.includes(r)).map((r) => byId.get(r)?.name ?? r);
  if (missing.length) return `Exige: ${missing.join(', ')}.`;
  const mBlock = masteryBlock(id, mastery, economyVersion);
  if (mBlock) return mBlock;
  if (def.minLevel && level < def.minLevel) return `Exige nível ${def.minLevel} (você está no ${level}).`;
  const cost = techCost(def, economyVersion);
  if (coins < cost.coins) return `Faltam ${cost.coins - coins} moeda(s).`;
  if (coins >= cost.coins && jelly < (cost.jelly ?? 0))
    return `Faltam ${(cost.jelly ?? 0) - jelly} gelatina(s).`;
  for (const [k, v] of Object.entries(cost)) {
    if (k === 'coins' || k === 'jelly' || !v) continue;
    const have = stock[k] ?? 0;
    if (have < v) return `Faltam ${v - have} ${MATERIAL_NAMES[k] ?? k}.`;
  }
  return null;
}

export const unlockedFunctions = (techs: readonly string[]): string[] =>
  TECHS.filter((x) => techs.includes(x.id)).flatMap((x) => x.unlocksFunctions);
export const unlockedSyntax = (techs: readonly string[]): string[] =>
  TECHS.filter((x) => techs.includes(x.id)).flatMap((x) => x.unlocksSyntax);
export const arenaSize = (techs: readonly string[]): number =>
  Math.max(1, ...TECHS.filter((x) => x.arena && techs.includes(x.id)).map((x) => x.arena!));

const MATERIAL_NAMES: Record<string, string> = {
  bones: 'osso(s)',
  crystals: 'cristal(is)',
  cores: 'núcleo(s) de pedra',
  energy: 'energia arcana',
  runes: 'runa(s)',
  essence: 'essência corrompida',
  ancient: 'ouro ancestral',
};

/** Um conhecimento e todas as suas dependências (transitivas). */
export function closureOf(id: string, acc: string[] = []): string[] {
  if (acc.includes(id)) return acc;
  acc.push(id);
  for (const r of byId.get(id)?.requires ?? []) closureOf(r, acc);
  return acc;
}
