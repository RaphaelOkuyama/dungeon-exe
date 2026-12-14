import type { ChallengeKind } from './core';

/* Catálogo de artefatos (orientado a dados). Um artefato MODIFICADOR muda as regras de um desafio
 * específico só na tentativa em que está ativo; fora dela nada muda (scripts antigos continuam
 * válidos). A Coroa da Serpente não é modificador: é o acesso à Serpente Ancestral. */

export interface ArtifactDef {
  id: string;
  constant: string;
  name: string;
  description: string;
  origin: string;
  rarity: 'comum' | 'raro' | 'lendário';
  /** tecnologias exigidas para forjar */
  requires: string[];
  cost: { coins?: number; scales?: number; fragments?: number };
  effects: string;
  contexts: ChallengeKind[];
  restrictions: string;
  concept: string;
  modifier: boolean;
  color: string;
  glyph: string;
}

const ALL: ChallengeKind[] = [
  'snake',
  'sokoban',
  'tetromino',
  'runes',
  'mirrors',
  'towers',
  'circuits',
  'sudoku',
  'chess',
  'life',
];

export const ARTIFACTS: ArtifactDef[] = [
  {
    id: 'snake_crown',
    constant: 'SnakeCrown',
    name: 'Coroa da Serpente',
    description: 'Permite conduzir a Serpente Ancestral e colher escamas ancestrais.',
    origin: 'Forjada com fragmentos de artefato (a primeira vitória em qualquer desafio Aprendiz dá 3).',
    rarity: 'raro',
    requires: ['serpent_crown'],
    cost: { coins: 300, fragments: 3 },
    effects:
      'Libera enter_challenge(Challenge.Snake). Não transforma o aventureiro: só vale dentro do desafio.',
    contexts: ['snake'],
    restrictions: 'Não é modificador: não ocupa o espaço de artefato ativo.',
    concept: 'Planejamento de caminhos, ciclos hamiltonianos',
    modifier: false,
    color: '#7dd87d',
    glyph: '♛',
  },
  {
    id: 'hourglass',
    constant: 'Hourglass',
    name: 'Ampulheta Arcana',
    description: 'A tentativa tem prazo em ticks a partir da entrada; perder o prazo é derrota.',
    origin: 'Forjada com escamas ancestrais.',
    rarity: 'comum',
    requires: ['artifact_binding'],
    cost: { scales: 6 },
    effects:
      'Prazo: Aprendiz 4.000, Especialista 8.000, Mestre 16.000 ticks. get_challenge_deadline() informa o tick limite.',
    contexts: ALL,
    restrictions: 'Nunca altera o relógio da campanha nem volta no tempo.',
    concept: 'Prazos, agendamento, planejamento',
    modifier: true,
    color: '#e0af68',
    glyph: '⌛',
  },
  {
    id: 'inverse_mirror',
    constant: 'InverseMirror',
    name: 'Espelho do Inverso',
    description: 'Dentro do desafio, Norte vira Sul e Leste vira Oeste.',
    origin: 'Forjado com escamas ancestrais.',
    rarity: 'comum',
    requires: ['artifact_binding'],
    cost: { scales: 4 },
    effects: 'move/can_move transformam a direção. get_direction_transform(North) devolve a direção real.',
    contexts: ['snake', 'sokoban'],
    restrictions: 'Não vale na arena de produção nem em masmorras.',
    concept: 'Transformações espaciais',
    modifier: true,
    color: '#7aa2f7',
    glyph: '⇅',
  },
  {
    id: 'chaos_compass',
    constant: 'ChaosCompass',
    name: 'Bússola do Caos',
    description: 'A cada 12 movimentos, as direções giram 90° no sentido horário.',
    origin: 'Forjada com escamas e um fragmento.',
    rarity: 'raro',
    requires: ['artifact_binding'],
    cost: { scales: 8, fragments: 1 },
    effects: 'Transformação determinística e observável por get_direction_transform().',
    contexts: ['snake', 'sokoban'],
    restrictions: 'Sem aleatoriedade: o estado depende só do número de movimentos.',
    concept: 'Estado, recalcular caminhos',
    modifier: true,
    color: '#bb9af7',
    glyph: '✣',
  },
  {
    id: 'scarcity_relic',
    constant: 'ScarcityRelic',
    name: 'Relíquia da Escassez',
    description: 'Orçamento de movimentos, giros ou ouro reduzido.',
    origin: 'Forjada com fragmentos e escamas.',
    rarity: 'raro',
    requires: ['artifact_binding'],
    cost: { scales: 4, fragments: 2 },
    effects:
      'Serpente: 6·lado² movimentos. Sokoban: 2× a solução mínima. Espelhos: giros mínimos + 1. Cerco: 70% do ouro.',
    contexts: ['snake', 'sokoban', 'mirrors', 'towers'],
    restrictions: 'Não remove nada da campanha: o orçamento existe só na tentativa.',
    concept: 'Otimização, alocação, algoritmos gulosos',
    modifier: true,
    color: '#f7768e',
    glyph: '⚖',
  },
  {
    id: 'gravity_ring',
    constant: 'GravityRing',
    name: 'Anel da Gravidade',
    description: 'O guardião desliza até encontrar um obstáculo (pode empurrar o bloco onde parar).',
    origin: 'Forjado com escamas ancestrais.',
    rarity: 'raro',
    requires: ['artifact_binding', 'rune_blocks'],
    cost: { scales: 10 },
    effects: 'Sokoban com deslizamento. Câmaras sem solução nessa regra são recusadas na entrada.',
    contexts: ['sokoban'],
    restrictions: 'Nunca atravessa paredes nem blocos.',
    concept: 'Busca de estados, simulação',
    modifier: true,
    color: '#9ece6a',
    glyph: '◎',
  },
  {
    id: 'resonance_orb',
    constant: 'ResonanceOrb',
    name: 'Orbe da Ressonância',
    description: 'Girar um espelho também gira os espelhos ressonantes próximos (até 3 células).',
    origin: 'Forjado com escamas ancestrais.',
    rarity: 'raro',
    requires: ['artifact_binding', 'mirror_optics'],
    cost: { scales: 8 },
    effects: 'get_resonance_links(id) lista os espelhos ligados. Salas sem solução são recusadas.',
    contexts: ['mirrors'],
    restrictions: 'Não escolhe a configuração: só acopla os giros.',
    concept: 'Grafos, sistemas acoplados, otimização combinatória',
    modifier: true,
    color: '#2ac3de',
    glyph: '◉',
  },
  {
    id: 'silence_seal',
    constant: 'SilenceSeal',
    name: 'Selo do Silêncio',
    description:
      'Durante a tentativa, o aventureiro só envia 5 mensagens da guilda, cada uma custando +20 ticks.',
    origin: 'Forjado com fragmentos.',
    rarity: 'raro',
    requires: ['artifact_binding'],
    cost: { fragments: 3 },
    effects: 'send_message/broadcast_message limitados enquanto o desafio estiver ativo.',
    contexts: ALL,
    restrictions: 'Nunca impede parar scripts nem as ações administrativas da interface.',
    concept: 'Protocolos, comunicação eficiente',
    modifier: true,
    color: '#a9b1d6',
    glyph: '⊘',
  },
  {
    id: 'fractal_fragment',
    constant: 'FractalFragment',
    name: 'Fragmento Fractal',
    description: 'No autômato, o objetivo vira desenhar o tapete fractal de ordem 2 (ou 3 no Mestre).',
    origin: 'Forjado com escamas ancestrais.',
    rarity: 'lendário',
    requires: ['artifact_binding', 'automata'],
    cost: { scales: 12 },
    effects: 'get_fractal_order() informa a ordem; o tabuleiro tem 3^ordem de lado.',
    contexts: ['life'],
    restrictions: 'Profundidade máxima 3 (27×27).',
    concept: 'Recursividade, divisão e conquista',
    modifier: true,
    color: '#ff9e64',
    glyph: '❖',
  },
  {
    id: 'automaton_heart',
    constant: 'AutomatonHeart',
    name: 'Coração do Autômato',
    description: 'Troca a regra das células para B36/S23 (nasce com 3 ou 6 vizinhas).',
    origin: 'Forjado com escamas e fragmentos.',
    rarity: 'lendário',
    requires: ['artifact_binding', 'automata'],
    cost: { scales: 10, fragments: 2 },
    effects: 'get_automaton_rule() devolve ([3, 6], [2, 3]).',
    contexts: ['life'],
    restrictions: 'Mesmos limites de gerações e de tabuleiro.',
    concept: 'Regras alternativas, sistemas dinâmicos',
    modifier: true,
    color: '#ff5555',
    glyph: '♥',
  },
];

const byId = new Map(ARTIFACTS.map((a) => [a.id, a]));
export const artifactDef = (id: string) => byId.get(id);
export const artifactByConstant = (c: string) => ARTIFACTS.find((a) => a.constant === c);
