/** Estatísticas de UMA execução do script. Zeradas a cada "Executar". Objetivos são julgados por estes resultados, nunca por palavras do código. */
export interface RunStats {
  ticks: number;
  moves: number;
  validAttacks: number;
  invalidAttacks: number;
  validCollects: number;
  invalidCollects: number;
  kills: number;
  senses: number;
  idleTicks: number;
  userCalls: number;
  /** células distintas visitadas ("x,y") */
  visited: string[];
  /** Amostra limitada de células da arena onde houve derrota ("x,y"). */
  killedAt: string[];
  /** maior número de posições (x, y) distintas guardadas em coleções ao mesmo tempo */
  storedPositions: number;
  /** maior arena (lado) vista durante a execução */
  arena: number;
  /** implementação 03 */
  summons: number;
  /** telemetria de gargalos (economia v2) */
  ticksMove: number;
  ticksAttack: number;
  ticksMiss: number;
  ticksCollect: number;
  ticksSummon: number;
  ticksInvalid: number;
  ticksCompute: number;
  skeletonAdjSlow: number;
  crystalUnblessedSlow: number;
  circleDegraded: number;
  monsterKills: Record<string, number>;
  /** maior número de esqueletos vivos ao mesmo tempo sem nenhum par cardinalmente adjacente */
  isolatedSkeletons: number;
  crystalsCollected: number;
  maxFusionDefeated: number;
  replacedFailed: number;
  energyBonuses: number;
  energyStreak: number;
  maxEnergyStreak: number;
  chainReactions: number;
  resonanceBonuses: number;
  /** implementação 04 */
  waterApplied: number;
  blessedMaterializations: number;
  energizedActions: number;
  energyGained: number;
  energySpent: number;
  reserveActions: number;
  waterWasted: number;
  wasteTotal: number;
  deposits: number;
  produced: Record<string, number>;
  codeUnlocks: number;
  catalystsCrafted: number;
  catalystsUsed: number;
  corruptedKills: number;
  /** implementação 05 */
  trainingHits: number;
  skillCasts: number;
  /** lançamentos por habilidade */
  casts: Record<string, number>;
  /** abates de treino cujo golpe final usou um tipo de dano ao qual o inimigo é vulnerável */
  weaknessKills: number;
  potionsUsed: number;
  equips: number;
  crafts: number;
  upgrades: number;
  recycles: number;
  trainingKills: number;
  heroDefeats: number;
  restUses: number;
  /** implementação 06 */
  encStarts: number;
  encWins: string[];
  bossWins: string[];
  bossNoPotion: string[];
  records: number;
  encDamage: number;
  encTaken: number;
  foeKills: number;
  splitSkipped: number;
  phases: number;
  telegraphs: number;
  avoided: number;
  stolen: number;
  formChanges: number;
  adaptBroken: number;
  decisions: number;
  dodges: number;
  charges: number;
  cures: number;
  dunEnters: number;
  dunClears: number;
  dunMoves: number;
  dunBlocked: number;
  invalidMoves: number;
  dunDiscovered: number;
  dunBestPct: number;
  dunChests: number;
  dunKeys: number;
  dunKeyDoors: number;
  dunDoors: number;
  dunPortals: number;
  dunTrapHits: number;
  trapsCrossed: number;
  dunDisarmed: number;
  dunRunes: number;
  dunMirrors: number;
  dunPlates: number;
  dunLava: number;
  dunDamage: number;
  dunDeaths: number;
  minoKills: number;
  minoHits: number;
  mazes: number;
  reuses: number;
  ancientGold: number;
  dunSeeds: number[];
  dunKinds: string[];
  dunLastRun: {
    ticks: number;
    moves: number;
    cost: number;
    damage: number;
    kind: string;
    size: number;
  } | null;
}

export const emptyStats = (): RunStats => ({
  ticks: 0,
  moves: 0,
  validAttacks: 0,
  invalidAttacks: 0,
  validCollects: 0,
  invalidCollects: 0,
  kills: 0,
  senses: 0,
  idleTicks: 0,
  userCalls: 0,
  visited: [],
  killedAt: [],
  storedPositions: 0,
  arena: 1,
  summons: 0,
  ticksMove: 0,
  ticksAttack: 0,
  ticksMiss: 0,
  ticksCollect: 0,
  ticksSummon: 0,
  ticksInvalid: 0,
  ticksCompute: 0,
  skeletonAdjSlow: 0,
  crystalUnblessedSlow: 0,
  circleDegraded: 0,
  monsterKills: {},
  isolatedSkeletons: 0,
  crystalsCollected: 0,
  maxFusionDefeated: 0,
  replacedFailed: 0,
  energyBonuses: 0,
  energyStreak: 0,
  maxEnergyStreak: 0,
  chainReactions: 0,
  resonanceBonuses: 0,
  waterApplied: 0,
  blessedMaterializations: 0,
  energizedActions: 0,
  energyGained: 0,
  energySpent: 0,
  reserveActions: 0,
  waterWasted: 0,
  wasteTotal: 0,
  deposits: 0,
  produced: {},
  codeUnlocks: 0,
  catalystsCrafted: 0,
  catalystsUsed: 0,
  corruptedKills: 0,
  trainingHits: 0,
  skillCasts: 0,
  casts: {},
  weaknessKills: 0,
  potionsUsed: 0,
  equips: 0,
  crafts: 0,
  upgrades: 0,
  recycles: 0,
  trainingKills: 0,
  heroDefeats: 0,
  restUses: 0,
  encStarts: 0,
  encWins: [],
  bossWins: [],
  bossNoPotion: [],
  records: 0,
  encDamage: 0,
  encTaken: 0,
  foeKills: 0,
  splitSkipped: 0,
  phases: 0,
  telegraphs: 0,
  avoided: 0,
  stolen: 0,
  formChanges: 0,
  adaptBroken: 0,
  decisions: 0,
  dodges: 0,
  charges: 0,
  cures: 0,
  dunEnters: 0,
  dunClears: 0,
  dunMoves: 0,
  dunBlocked: 0,
  invalidMoves: 0,
  dunDiscovered: 0,
  dunBestPct: 0,
  dunChests: 0,
  dunKeys: 0,
  dunKeyDoors: 0,
  dunDoors: 0,
  dunPortals: 0,
  dunTrapHits: 0,
  trapsCrossed: 0,
  dunDisarmed: 0,
  dunRunes: 0,
  dunMirrors: 0,
  dunPlates: 0,
  dunLava: 0,
  dunDamage: 0,
  dunDeaths: 0,
  minoKills: 0,
  minoHits: 0,
  mazes: 0,
  reuses: 0,
  ancientGold: 0,
  dunSeeds: [],
  dunKinds: [],
  dunLastRun: null,
});

export interface ObjectiveDef {
  id: string;
  title: string;
  description: string;
  /** conhecimentos úteis para cumprir (apenas dica; não bloqueia) */
  hint: string;
  reward: number;
  /** objetivo de RPG: só é reavaliado quando um contador de RPG muda (`World.rpgTouch`) */
  rpg?: boolean;
  /** objetivo de masmorra: só é reavaliado quando um contador de masmorra muda (`World.dunTouch`) */
  dun?: boolean;
  check: (s: RunStats) => boolean;
}

const parity = (key: string) => {
  const [x, y] = key.split(',').map(Number);
  return ((x ?? 0) + (y ?? 0)) % 2;
};

/** Preserva as três condições observáveis: 5 abates, 9 células distintas e qualquer célula ímpar. */
export function recordKillCell(cells: string[], cell: string): void {
  if (
    cells.length < 5 ||
    (!cells.includes(cell) &&
      (new Set(cells).size < 9 || (parity(cell) !== 0 && cells.every((key) => parity(key) === 0))))
  ) {
    cells.push(cell);
  }
}

export const GUILD_OBJECTIVES = {
  guild_recruit: {
    title: 'Primeiro recruta',
    description: 'Recrute o segundo aventureiro.',
    hint: 'Companhia',
    reward: 10,
  },
  guild_parallel: {
    title: 'Dois scripts, um relógio',
    description: 'Execute instruções de dois aventureiros no mesmo tick.',
    hint: 'Executar guilda',
    reward: 5,
  },
  guild_send: {
    title: 'Recado enviado',
    description: 'Envie uma mensagem a outro aventureiro.',
    hint: 'send_message()',
    reward: 5,
  },
  guild_receive: {
    title: 'Recado entregue',
    description: 'Receba uma mensagem de outro aventureiro.',
    hint: 'receive_message()',
    reward: 5,
  },
  guild_reserved: {
    title: 'Estoque comprometido',
    description: 'Reserve material para uma execução.',
    hint: 'reserve_resource()',
    reward: 5,
  },
  guild_atomic: {
    title: 'Contador da guilda',
    description: 'Atualize um contador em uma operação atômica.',
    hint: 'atomic_add()',
    reward: 5,
  },
  guild_lock: {
    title: 'Acesso exclusivo',
    description: 'Adquira um lock.',
    hint: 'acquire_lock()',
    reward: 5,
  },
  guild_semaphore: {
    title: 'Vagas controladas',
    description: 'Adquira uma permissão de um semáforo.',
    hint: 'acquire_semaphore()',
    reward: 5,
  },
  guild_task: {
    title: 'Trabalho entregue',
    description: 'Conclua uma tarefa reivindicada.',
    hint: 'complete_task()',
    reward: 5,
  },
  guild_retry: {
    title: 'Trabalho recuperado',
    description: 'Conclua uma tarefa após uma tentativa anterior.',
    hint: 'claim_task()',
    reward: 5,
  },
  guild_expeditions: {
    title: 'Duas expedições',
    description: 'Mantenha aventureiros em duas masmorras simultaneamente.',
    hint: 'enter_dungeon()',
    reward: 10,
  },
  guild_encounter: {
    title: 'Aliado em combate',
    description: 'Entre no encontro de outro aventureiro.',
    hint: 'join_ally_encounter()',
    reward: 5,
  },
  guild_victory: {
    title: 'Vitória em equipe',
    description: 'Vença um encontro com um aliado ativo.',
    hint: 'join_ally_encounter()',
    reward: 10,
  },
  guild_16: {
    title: 'Ordem de dezesseis',
    description: 'Recrute dezesseis aventureiros contando o líder.',
    hint: 'Ordem Arcana',
    reward: 20,
  },
  guild_32: {
    title: 'Grande Guilda ativa',
    description: 'Coloque os 32 aventureiros em execução.',
    hint: 'Executar guilda',
    reward: 30,
  },
} as const;

/** Objetivos das ferramentas (impl. 10): sem recompensa, só registram o primeiro uso. */
export const DEV_OBJECTIVES = {
  dev_first_break: {
    title: 'Primeira parada',
    description: 'Pare a execução num breakpoint e inspecione as variáveis.',
    hint: 'Depurador',
    reward: 0,
  },
  dev_step: {
    title: 'Passo a passo',
    description: 'Use Entrar, Pular ou Sair para avançar uma instrução por vez.',
    hint: 'Depurador',
    reward: 0,
  },
  dev_profile: {
    title: 'Onde vai o tempo',
    description: 'Termine uma execução com o profiler ligado.',
    hint: 'Profiler',
    reward: 0,
  },
} as const;

/** Objetivos do endgame: concluídos por eventos do motor; nunca em mundos experimentais (Sandbox, Gênesis, Laboratório). */
export const ENDGAME_OBJECTIVES = {
  endgame_portal: {
    title: 'Portal das Três Marcas',
    description: 'Vença os três chefes, conclua uma expedição e abra o Portal.',
    hint: 'Campanha',
    reward: 0,
  },
  endgame_extract: {
    title: 'Primeira extração',
    description: 'Extraia recompensas do Abismo Infinito.',
    hint: 'extract()',
    reward: 15,
  },
  endgame_depth5: {
    title: 'Quinto andar',
    description: 'Conclua o andar 5 do Abismo numa mesma tentativa.',
    hint: 'descend()',
    reward: 25,
  },
  endgame_elite: {
    title: 'Elite derrotada',
    description: 'Vença um andar de elite do Abismo.',
    hint: 'Elites',
    reward: 30,
  },
  endgame_arena: {
    title: 'Campeão da Arena',
    description: 'Vença uma sequência da Arena Arcana.',
    hint: 'enter_arcane_arena()',
    reward: 20,
  },
  endgame_rush: {
    title: 'Sequência de chefes',
    description: 'Vença uma sequência completa do Boss Rush.',
    hint: 'enter_boss_rush()',
    reward: 25,
  },
  endgame_event: {
    title: 'Adaptação',
    description: 'Cumpra a meta de um evento dinâmico.',
    hint: 'get_active_events()',
    reward: 10,
  },
  endgame_relic: {
    title: 'Colecionador',
    description: 'Compre uma relíquia de endgame.',
    hint: 'Relíquias',
    reward: 0,
  },
  endgame_genesis: {
    title: 'Origem automatizada',
    description: 'Seja aprovado em qualquer modalidade do Projeto Gênesis.',
    hint: 'Projeto Gênesis',
    reward: 0,
  },
} as const;

export const BASE_OBJECTIVES = {
  base_first_building: {
    title: 'Primeira obra',
    description: 'Conclua uma instalação na base.',
    hint: 'build()',
    reward: 15,
  },
  base_expanded: {
    title: 'Nova planta',
    description: 'Amplie os limites de construção.',
    hint: 'expand_base()',
    reward: 10,
  },
  base_completed_work: {
    title: 'Primeiro lote',
    description: 'Produza um lote industrial e recolha a saída.',
    hint: 'collect_production()',
    reward: 10,
  },
  base_batch_five: {
    title: 'Produção em lote',
    description: 'Recolha cinco unidades de uma única ordem.',
    hint: 'enqueue_production()',
    reward: 10,
  },
  base_refined: {
    title: 'Material intermediário',
    description: 'Recolha a produção de uma etapa de refino.',
    hint: 'IndustrialRecipe.ConcentratedGel',
    reward: 10,
  },
  base_three_stages: {
    title: 'Três etapas',
    description: 'Recolha cristal refinado após as etapas de gel e liga.',
    hint: 'IndustrialRecipe.RefinedCrystal',
    reward: 15,
  },
  base_unblocked_output: {
    title: 'Saída liberada',
    description: 'Faça um lote avançar depois de ficar bloqueado na saída.',
    hint: 'collect_production()',
    reward: 10,
  },
  base_energy_used: {
    title: 'Linha energizada',
    description: 'Pague energia para começar um lote.',
    hint: 'get_energy_supply()',
    reward: 10,
  },
  base_potions: {
    title: 'Botica abastecida',
    description: 'Recolha consumíveis produzidos por uma instalação.',
    hint: 'Alquimista',
    reward: 8,
  },
  base_gear: {
    title: 'Peça de oficina',
    description: 'Recolha um equipamento produzido pelo Ferreiro.',
    hint: 'IndustrialRecipe.BoneSword',
    reward: 10,
  },
  base_training: {
    title: 'Preparação supervisionada',
    description: 'Inicie um treino pela Academia.',
    hint: 'train_at()',
    reward: 8,
  },
  base_expedition: {
    title: 'Roteiro de expedição',
    description: 'Publique uma expedição pela sala de planejamento.',
    hint: 'prepare_expedition()',
    reward: 8,
  },
  base_market_buy: {
    title: 'Compra planejada',
    description: 'Compre um lote no Mercado com limite de preço.',
    hint: 'market_buy()',
    reward: 4,
  },
  base_market_sell: {
    title: 'Escoamento',
    description: 'Venda excedentes aos comerciantes locais.',
    hint: 'market_sell()',
    reward: 4,
  },
} as const;

export const OBJECTIVES: ObjectiveDef[] = [
  {
    id: 'first_decision',
    title: 'Primeira decisão',
    description:
      'Consulte um sensor e ataque só quando houver inimigo: pelo menos 1 ataque válido, nenhum ataque no vazio.',
    hint: 'if + enemy_nearby()',
    reward: 5,
    check: (s) => s.senses >= 1 && s.validAttacks >= 1 && s.invalidAttacks === 0,
  },
  {
    id: 'explorer',
    title: 'Explorador',
    description: 'Visite as 4 células da arena 2×2 em uma única execução.',
    hint: 'move() em sequência',
    reward: 10,
    check: (s) => s.arena >= 2 && s.visited.length >= 4,
  },
  {
    id: 'patrol3',
    title: 'Patrulha 3×3',
    description: 'Em uma execução, derrote um slime em cada uma das 9 células da arena 3×3.',
    hint: 'for + move() + attack()',
    reward: 30,
    check: (s) => s.arena >= 3 && new Set(s.killedAt).size >= 9,
  },
  {
    id: 'modular',
    title: 'Modularização',
    description:
      'Use funções suas: pelo menos 3 chamadas a funções definidas por você, com ataques e movimentos reais.',
    hint: 'def + chamadas',
    reward: 40,
    check: (s) => s.userCalls >= 3 && s.validAttacks >= 1 && s.moves >= 1,
  },
  {
    id: 'chessboard',
    title: 'Tabuleiro de xadrez',
    description:
      'Na arena 3×3, derrote slimes somente nas casas onde (x + y) % 2 == 0 — pelo menos 5 — sem derrotar nenhum nas outras.',
    hint: 'operador % e posição',
    reward: 60,
    check: (s) =>
      s.arena >= 3 &&
      s.killedAt.length >= 5 &&
      s.killedAt.every((k) => parity(k) === 0) &&
      s.visited.length >= 6,
  },
  {
    id: 'record',
    title: 'Registro de posições',
    description: 'Guarde 4 ou mais posições (x, y) distintas em uma coleção enquanto explora.',
    hint: 'set ou list de tuplas',
    reward: 80,
    check: (s) => s.storedPositions >= 4 && s.visited.length >= 4,
  },
  {
    id: 'ritual',
    title: 'Primeiro ritual',
    description: 'Invoque e derrote um esqueleto.',
    hint: 'summon(Enemy.Skeleton) e attack()',
    reward: 40,
    check: (s) => (s.monsterKills['Skeleton'] ?? 0) >= 1,
  },
  {
    id: 'smart_formation',
    title: 'Formação inteligente',
    description: 'Tenha 3 ou mais esqueletos ao mesmo tempo sem nenhum par cardinalmente adjacente.',
    hint: 'coordenadas e módulo',
    reward: 60,
    check: (s) => s.isolatedSkeletons >= 3,
  },
  {
    id: 'production_chain',
    title: 'Cadeia de produção',
    description: 'Colete cristais produzidos com materiais de slimes e esqueletos.',
    hint: 'gelatina, ossos, círculo mágico',
    reward: 90,
    check: (s) => s.crystalsCollected >= 3,
  },
  {
    id: 'colossus',
    title: 'Colosso',
    description: 'Derrote um Golem de Fusão de pelo menos 2×2.',
    hint: 'quadrado completo de golens',
    reward: 120,
    check: (s) => s.maxFusionDefeated >= 2,
  },
  {
    id: 'recovery',
    title: 'Recuperação de falhas',
    description: 'Substitua um golem defeituoso e conclua uma fusão de pelo menos 2×2 na mesma execução.',
    hint: 'get_enemy_state() e clear_tile()',
    reward: 150,
    check: (s) => s.replacedFailed >= 1 && s.maxFusionDefeated >= 2,
  },
  {
    id: 'energy_priority',
    title: 'Prioridade energética',
    description: 'Obtenha 2 bônus de energia seguidos derrotando sempre o elemental mais intenso.',
    hint: 'measure() e busca pelo máximo',
    reward: 150,
    check: (s) => s.maxEnergyStreak >= 2,
  },
  {
    id: 'order_chaos',
    title: 'Ordem no caos',
    description: 'Ordene uma arena de Guardiões Rúnicos e ative uma reação em cadeia.',
    hint: 'swap() e comparações',
    reward: 200,
    check: (s) => s.chainReactions >= 1,
  },
  {
    id: 'resonance',
    title: 'Ressonância',
    description: 'Receba uma recompensa multiplicada por uma sinergia.',
    hint: 'get_synergy() e tuplas',
    reward: 150,
    check: (s) => s.resonanceBonuses >= 1,
  },
  {
    id: 'sustainable_energy',
    title: 'Energia sustentável',
    description:
      'Execute 20 ações energizadas e termine a execução tendo produzido pelo menos tanta energia quanto gastou.',
    hint: 'set_energy_mode() e Elementais de Energia',
    reward: 250,
    check: (s) => s.energizedActions >= 20 && s.energyGained >= s.energySpent,
  },
  {
    id: 'smart_reserve',
    title: 'Reserva inteligente',
    description: 'Execute 10 ações energizadas com o modo de reserva ligado e uma reserva maior que zero.',
    hint: 'set_energy_reserve()',
    reward: 150,
    check: (s) => s.reserveActions >= 10,
  },
  {
    id: 'efficient_spring',
    title: 'Fonte eficiente',
    description: 'Aplique água sagrada 4 vezes sem nunca deixar a reserva transbordar.',
    hint: 'get_resource(Resource.HolyWater) e get_capacity()',
    reward: 200,
    check: (s) => s.waterApplied >= 4 && s.waterWasted === 0,
  },
  {
    id: 'no_waste',
    title: 'Sem desperdício',
    description: 'Faça 30 depósitos de recursos sem perder nada por excesso de capacidade.',
    hint: 'get_capacity() antes de coletar',
    reward: 200,
    check: (s) => s.deposits >= 30 && s.wasteTotal === 0,
  },
  {
    id: 'alchemist',
    title: 'Alquimista',
    description: 'Fabrique 6 catalisadores e use pelo menos 2.',
    hint: 'craft_catalyst() e use_catalyst()',
    reward: 200,
    check: (s) => s.catalystsCrafted >= 6 && s.catalystsUsed >= 2,
  },
  {
    id: 'corruption_researcher',
    title: 'Pesquisador da corrupção',
    description: 'Derrote uma criatura corrompida e receba essência.',
    hint: 'get_corruption() e is_corrupted()',
    reward: 250,
    check: (s) => s.corruptedKills >= 1,
  },
  {
    id: 'balanced_economy',
    title: 'Economia equilibrada',
    description: 'Produza 5 tipos diferentes de recurso na mesma execução.',
    hint: 'invoque criaturas diferentes',
    reward: 200,
    check: (s) => {
      let n = 0; // sem alocar: roda a cada passo do script
      for (const k in s.produced) if (s.produced[k]! > 0 && ++n >= 5) return true;
      return false;
    },
  },
  {
    id: 'auto_research',
    title: 'Pesquisa automática',
    description: 'Compre um conhecimento pelo código com unlock().',
    hint: 'can_unlock() e unlock()',
    reward: 200,
    check: (s) => s.codeUnlocks >= 1,
  },
  {
    id: 'arcane_engineer',
    title: 'Engenheiro arcano',
    description: 'Use energia, água sagrada e catalisador na mesma execução.',
    hint: 'combine os três sistemas',
    reward: 300,
    check: (s) => s.energizedActions >= 1 && s.waterApplied >= 1 && s.catalystsUsed >= 1,
  },
  {
    id: 'first_gear',
    rpg: true,
    title: 'Primeira peça',
    description: 'Fabrique uma peça de equipamento por código e a equipe.',
    hint: 'craft() e equip()',
    reward: 60,
    check: (s) => s.crafts >= 1 && s.equips >= 1,
  },
  {
    id: 'survivor',
    rpg: true,
    title: 'Sobrevivente',
    description: 'Derrote 5 inimigos no campo de treinamento na mesma execução sem cair nenhuma vez.',
    hint: 'enter_training() e is_alive()',
    reward: 80,
    check: (s) => s.trainingKills >= 5 && s.heroDefeats === 0,
  },
  {
    id: 'medic',
    rpg: true,
    title: 'Médico de campo',
    description: 'Lance Cura durante um treino e termine o abate de 3 inimigos sem cair.',
    hint: 'can_cast(Skill.Heal)',
    reward: 100,
    check: (s) => (s.casts.heal ?? 0) >= 1 && s.trainingKills >= 3 && s.heroDefeats === 0,
  },
  {
    id: 'mana_budget',
    rpg: true,
    title: 'Orçamento de mana',
    description: 'Lance 6 habilidades na mesma execução sem cair: mana é um orçamento.',
    hint: 'can_cast() antes de cast()',
    reward: 100,
    check: (s) => s.skillCasts >= 6 && s.heroDefeats === 0,
  },
  {
    id: 'guardian',
    rpg: true,
    title: 'Guarda erguida',
    description: 'Use Guarda e derrote 2 inimigos de treino sem cair.',
    hint: 'Skill.Guard',
    reward: 80,
    check: (s) => (s.casts.guard ?? 0) >= 1 && s.trainingKills >= 2 && s.heroDefeats === 0,
  },
  {
    id: 'exploit_weakness',
    rpg: true,
    title: 'Ponto fraco',
    description: 'Dê o golpe final de 2 inimigos com um tipo de dano ao qual eles são vulneráveis.',
    hint: 'get_enemy_resistance() < 0',
    reward: 120,
    check: (s) => s.weaknessKills >= 2,
  },
  {
    id: 'adaptive_gear',
    rpg: true,
    title: 'Equipamento adaptativo',
    description: 'Troque de peça pelo menos 3 vezes na mesma execução comparando atributos antes.',
    hint: 'get_items() e get_item_stat()',
    reward: 120,
    check: (s) => s.equips >= 3 && s.senses >= 3,
  },
  {
    id: 'improvement',
    rpg: true,
    title: 'Aprimoramento',
    description: 'Aprimore peças por código 2 vezes.',
    hint: 'upgrade_item()',
    reward: 120,
    check: (s) => s.upgrades >= 2,
  },
  {
    id: 'recycler',
    rpg: true,
    title: 'Reciclador',
    description: 'Recicle uma peça por código.',
    hint: 'recycle_item()',
    reward: 60,
    check: (s) => s.recycles >= 1,
  },
  {
    id: 'sustainable_combat',
    rpg: true,
    title: 'Combate sustentável',
    description:
      'Derrote 6 inimigos de treino usando ao menos uma habilidade e uma poção, sem cair e sem desperdiçar uma tentativa de uso.',
    hint: 'can_cast() e can_use_item()',
    reward: 200,
    check: (s) => s.trainingKills >= 6 && s.skillCasts >= 1 && s.potionsUsed >= 1 && s.heroDefeats === 0,
  },
  // ---- implementação 06: combate espacial, monstros inteligentes e chefes (as 33 anteriores seguem intactas) ----
  {
    id: 'first_encounter',
    rpg: true,
    title: 'Primeiro encontro',
    description: 'Vença a Escaramuça entrando por código e saindo vivo.',
    hint: 'enter_encounter(Encounter.Skirmish)',
    reward: 120,
    check: (s) => s.encWins.includes('skirmish'),
  },
  {
    id: 'target_priority',
    rpg: true,
    title: 'Prioridade de alvos',
    description: 'Derrote 5 inimigos em encontros escolhendo o alvo por id.',
    hint: 'get_enemies() e attack(id)',
    reward: 140,
    check: (s) => s.foeKills >= 5 && s.invalidAttacks <= 3,
  },
  {
    id: 'read_the_telegraph',
    rpg: true,
    title: 'Leitura do golpe',
    description: 'Evite 3 ataques anunciados na mesma execução, saindo da área ou esquivando.',
    hint: 'get_incoming_attacks(), get_attack_cells(), dodge()',
    reward: 160,
    check: (s) => s.avoided >= 3,
  },
  {
    id: 'thief_catcher',
    rpg: true,
    title: 'Pega-ladrão',
    description: 'Vença o Ataque Goblin sem perder nenhuma moeda.',
    hint: 'priorize o Goblin Ladrão',
    reward: 160,
    check: (s) => s.encWins.includes('goblin_raid') && s.stolen === 0,
  },
  {
    id: 'pack_breaker',
    rpg: true,
    title: 'Quebra-matilha',
    description: 'Vença a Matilha sem cair.',
    hint: 'posicione-se para que só um lobo alcance você',
    reward: 200,
    check: (s) => s.encWins.includes('wolf_pack') && s.heroDefeats === 0,
  },
  {
    id: 'shape_reader',
    rpg: true,
    title: 'Leitor de formas',
    description: 'Vença o Camaleão Arcano depois de ele mudar de forma pelo menos 2 vezes.',
    hint: 'get_enemy_resistance(tipo, id)',
    reward: 200,
    check: (s) => s.encWins.includes('chameleon_trial') && s.formChanges >= 2,
  },
  {
    id: 'mirror_breaker',
    rpg: true,
    title: 'Quebra-espelho',
    description: 'Faça o Espelho Sombrio esquecer a adaptação e vença o encontro.',
    hint: 'get_recent_actions(): varie as ações',
    reward: 220,
    check: (s) => s.encWins.includes('mirror_hall') && s.adaptBroken >= 1,
  },
  {
    id: 'vaccinated',
    rpg: true,
    title: 'Vacinado',
    description: 'Cure o veneno da Aranha com um Antídoto e vença o ninho.',
    hint: 'has_effect(Effect.Poisoned) e use_item(Item.Antidote)',
    reward: 200,
    check: (s) => s.encWins.includes('spider_nest') && s.cures >= 1,
  },
  {
    id: 'slime_regicide',
    rpg: true,
    title: 'Regicida de gosma',
    description: 'Derrote o Rei dos Slimes.',
    hint: 'get_boss_phase() e get_boss_parts()',
    reward: 400,
    check: (s) => s.bossWins.includes('slime_king'),
  },
  {
    id: 'emperor_fall',
    rpg: true,
    title: 'Queda do Imperador',
    description: 'Derrote o Imperador Esqueleto.',
    hint: 'derrote os guardas e ataque quando ele estiver exposto',
    reward: 600,
    check: (s) => s.bossWins.includes('skeleton_emperor'),
  },
  {
    id: 'hydra_slayer',
    rpg: true,
    title: 'Matador de hidras',
    description: 'Derrote a Hidra Ancestral.',
    hint: 'get_boss_parts() e cabeças sincronizadas',
    reward: 800,
    check: (s) => s.bossWins.includes('ancient_hydra'),
  },
  {
    id: 'no_potions_boss',
    rpg: true,
    title: 'Sem poções',
    description: 'Derrote qualquer chefe sem usar poções ou antídotos durante o encontro.',
    hint: 'dodge() e vida como recurso',
    reward: 500,
    check: (s) => s.bossNoPotion.length >= 1,
  },
  {
    id: 'record_run',
    rpg: true,
    title: 'Novo recorde',
    description: 'Bata o seu recorde de tempo em algum encontro.',
    hint: 'otimize o roteiro e repita',
    reward: 150,
    check: (s) => s.records >= 1,
  },
  // ---- implementação 07: masmorras e labirintos (resultados, não palavras no código) ----
  {
    id: 'dun_half_map',
    title: 'Cartógrafo iniciante',
    description: 'Descubra metade das células alcançáveis de uma masmorra.',
    hint: 'is_discovered() e um conjunto de células visitadas',
    reward: 60,
    dun: true,
    check: (s) => s.dunBestPct >= 50,
  },
  {
    id: 'dun_full_map',
    title: 'Mapa completo',
    description: 'Descubra todas as células alcançáveis de uma masmorra.',
    hint: 'DFS com pilha explícita e get_exploration_progress()',
    reward: 150,
    dun: true,
    check: (s) => s.dunBestPct >= 100,
  },
  {
    id: 'dun_key_door',
    title: 'Chave e fechadura',
    description: 'Abra uma porta trancada com a chave correspondente.',
    hint: 'get_objects(), interact() e get_keys()',
    reward: 100,
    dun: true,
    check: (s) => s.dunKeyDoors >= 1,
  },
  {
    id: 'dun_runes',
    title: 'Circuito de runas',
    description: 'Ative um circuito de runas na ordem correta.',
    hint: 'get_object_info(id)["glyph"] e ordenação',
    reward: 150,
    dun: true,
    check: (s) => s.dunRunes >= 1,
  },
  {
    id: 'dun_mirrors',
    title: 'Câmara dos espelhos',
    description: 'Oriente os espelhos até o feixe acender o receptor.',
    hint: 'get_object_info(id)["orientation"] e interact()',
    reward: 200,
    dun: true,
    check: (s) => s.dunMirrors >= 1,
  },
  {
    id: 'dun_portal',
    title: 'Atalho dimensional',
    description: 'Atravesse um portal.',
    hint: 'o custo do portal entra no seu planejamento (Dijkstra)',
    reward: 100,
    dun: true,
    check: (s) => s.dunPortals >= 1,
  },
  {
    id: 'dun_plates',
    title: 'Peso certo',
    description: 'Pise em três placas de pressão numa expedição.',
    hint: 'placas alternam portões: lembre o estado de cada uma',
    reward: 120,
    dun: true,
    check: (s) => s.dunPlates >= 3,
  },
  {
    id: 'dun_chest',
    title: 'Primeiro tesouro',
    description: 'Recolha um tesouro de masmorra.',
    hint: 'interact() ao lado do baú',
    reward: 150,
    dun: true,
    check: (s) => s.dunChests >= 1,
  },
  {
    id: 'dun_exit',
    title: 'Saída encontrada',
    description: 'Conclua uma masmorra pela saída.',
    hint: 'get_exit_position() só vale depois de descobrir a saída',
    reward: 200,
    dun: true,
    check: (s) => s.dunClears >= 1,
  },
  {
    id: 'dun_clean',
    title: 'Sem um arranhão',
    description: 'Conclua uma masmorra sem sofrer dano.',
    hint: 'get_trap_state() e get_trap_next_activation()',
    reward: 300,
    dun: true,
    check: (s) => s.dunLastRun !== null && s.dunLastRun.damage === 0,
  },
  {
    id: 'dun_both',
    title: 'Duas masmorras',
    description: 'Conclua a Cripta e as Cavernas de Cristal.',
    hint: 'Dijkstra: custos de terreno e portais',
    reward: 400,
    dun: true,
    check: (s) => s.dunKinds.includes('crypt') && s.dunKinds.includes('crystal'),
  },
  {
    id: 'maze_first',
    title: 'Arquiteto de labirintos',
    description: 'Crie um labirinto corrompido.',
    hint: 'create_maze(5) e essência corrompida',
    reward: 150,
    dun: true,
    check: (s) => s.mazes >= 1,
  },
  {
    id: 'maze_clear',
    title: 'Fora do labirinto',
    description: 'Recolha o ouro ancestral e saia de um labirinto.',
    hint: 'BFS/DFS e replanejamento quando o caminho muda',
    reward: 400,
    dun: true,
    check: (s) => s.dunClears >= 1 && s.dunKinds.includes('maze'),
  },
  {
    id: 'minotaur_slayer',
    title: 'Matador de minotauros',
    description: 'Derrote um Minotauro.',
    hint: 'get_enemy_behavior(id) e get_incoming_attacks()',
    reward: 500,
    dun: true,
    check: (s) => s.minoKills >= 1,
  },
  {
    id: 'maze_reuse',
    title: 'Reaproveitamento',
    description: 'Reutilize um labirinto concluído.',
    hint: 'reuse_maze() e cache do mapa',
    reward: 200,
    dun: true,
    check: (s) => s.reuses >= 1,
  },
];

/** Objetivos dos desafios (impl. 11): avaliados por resultados reais do motor, nunca pelo texto do código. */
export const CHAL_OBJECTIVES = {
  chal_enter: {
    title: 'Salão aberto',
    description: 'Entre num desafio pelo código.',
    hint: 'Salão dos Desafios',
    reward: 20,
  },
  chal_first_win: {
    title: 'Primeira vitória',
    description: 'Vença qualquer desafio.',
    hint: 'Salão dos Desafios',
    reward: 60,
  },
  chal_artifact: {
    title: 'Primeiro artefato',
    description: 'Forje um artefato.',
    hint: 'Artefatos',
    reward: 40,
  },
  chal_snake_orb: {
    title: 'Primeiro orbe',
    description: 'Faça a Serpente coletar um orbe.',
    hint: 'Coroa da Serpente',
    reward: 30,
  },
  chal_snake_8: {
    title: 'Serpente longa',
    description: 'Chegue a comprimento 8.',
    hint: 'Coroa da Serpente',
    reward: 80,
  },
  chal_snake_fill: {
    title: 'Tabuleiro completo',
    description: 'Preencha um tabuleiro inteiro com a Serpente.',
    hint: 'Ciclo hamiltoniano',
    reward: 200,
  },
  chal_scales: {
    title: 'Escamas ancestrais',
    description: 'Receba escamas da Serpente.',
    hint: 'Coroa da Serpente',
    reward: 20,
  },
  chal_use_scales: {
    title: 'Escamas em uso',
    description: 'Forje um artefato pago com escamas.',
    hint: 'Artefatos',
    reward: 40,
  },
  chal_sokoban: {
    title: 'Guardião',
    description: 'Resolva uma Câmara dos Guardiões.',
    hint: 'Blocos rúnicos',
    reward: 40,
  },
  chal_tetromino: {
    title: 'Forjador',
    description: 'Vença a Forja dos Tetraminós.',
    hint: 'Tetraminós',
    reward: 60,
  },
  chal_lines: {
    title: 'Linhas forjadas',
    description: 'Complete linhas na Forja dos Tetraminós.',
    hint: 'Tetraminós',
    reward: 20,
  },
  chal_runes: {
    title: 'Campo limpo',
    description: 'Conclua um Campo de Runas.',
    hint: 'Inferência',
    reward: 50,
  },
  chal_towers: {
    title: 'Fortaleza de pé',
    description: 'Resista a todas as ondas de um cerco.',
    hint: 'Torres',
    reward: 60,
  },
  chal_circuit: {
    title: 'Circuito válido',
    description: 'Monte um circuito que confira a tabela-verdade.',
    hint: 'Circuitos',
    reward: 40,
  },
  chal_circuits: {
    title: 'Engenheiro arcano',
    description: 'Vença um desafio de circuitos.',
    hint: 'Circuitos',
    reward: 0,
  },
  chal_adder: { title: 'Somador', description: 'Construa um somador.', hint: 'Circuitos', reward: 80 },
  chal_sudoku: {
    title: 'Nove runas',
    description: 'Resolva um Tabuleiro das Nove Runas.',
    hint: 'Restrições',
    reward: 50,
  },
  chal_chess: {
    title: 'Estrategista',
    description: 'Vença um desafio de xadrez.',
    hint: 'Xadrez Arcano',
    reward: 0,
  },
  chal_mate1: {
    title: 'Mate em um',
    description: 'Dê xeque-mate num desafio de um lance.',
    hint: 'Xadrez Arcano',
    reward: 40,
  },
  chal_mate2: {
    title: 'Mate em dois',
    description: 'Dê xeque-mate num desafio de dois ou mais lances.',
    hint: 'Minimax',
    reward: 100,
  },
  chal_life: {
    title: 'Jardineiro',
    description: 'Vença um desafio de autômatos.',
    hint: 'Autômatos',
    reward: 40,
  },
  chal_oscillator: {
    title: 'Oscilador',
    description: 'Crie um oscilador celular.',
    hint: 'Autômatos',
    reward: 40,
  },
  chal_mirrors: {
    title: 'Luz guiada',
    description: 'Resolva uma Câmara dos Espelhos.',
    hint: 'Espelhos',
    reward: 40,
  },
  chal_snake: {
    title: 'Serpente vitoriosa',
    description: 'Vença a Serpente Ancestral.',
    hint: 'Coroa da Serpente',
    reward: 0,
  },
  chal_modified: {
    title: 'Regra modificada',
    description: 'Vença um desafio com um artefato modificador.',
    hint: 'Artefatos',
    reward: 80,
  },
  chal_record: {
    title: 'Novo recorde',
    description: 'Melhore um recorde pessoal.',
    hint: 'Recordes',
    reward: 30,
  },
  chal_lab_compare: {
    title: 'Estratégias comparadas',
    description: 'Compare duas estratégias de desafio no Laboratório.',
    hint: 'Laboratório',
    reward: 0,
  },
} as const;
