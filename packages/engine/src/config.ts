/** Versão de economia: 1 = legado (saves antigos), 2 = rebalanceamento rígido (padrão TFWR). */
export type EconomyVersion = 1 | 2;
export const ECONOMY_VERSION: EconomyVersion = 2;

/** Todos os números de balanceamento ficam aqui. Unidade de tempo: tick (100 ticks = 1 s a 1x). */
export const CONFIG = {
  ticksPerSecond: 100,
  costs: {
    // duração das ações do aventureiro
    attack: 100,
    collect: 50,
    move: 20,
    /** golpe no vazio: o guerreiro gasta tempo e não ganha nada. Sensores existem para evitar isso. */
    attackMiss: 40,
    /** ação inválida sem gasto físico (nada para coletar...): mínimo para nunca haver loop de custo zero */
    invalid: 1,
    // custo lógico de instruções e sensores
    sense: 1,
    condition: 1,
    iteration: 1,
    statement: 1,
    assign: 1,
    op: 1,
    call: 2,
    return: 1,
    collectionOp: 1,
    print: 1,
    // implementação 03: invocações, sensores de criaturas
    prepareCircle: 100,
    summon: 150,
    clearTile: 50,
    useWater: 30,
    unlock: 100,
    measure: 2,
    swap: 100,
    enemyState: 1,
    synergy: 2,
    getCost: 2,
    enterTraining: 20,
  },
  slime: { hp: 10, originRespawn: 90, otherRespawnMin: 100, otherRespawnSpread: 400, introRespawn: 30 },
  /** Criaturas invocadas (implementação 03). Valores de balanceamento ficam aqui. */
  enemies: {
    skeleton: {
      hp: 20,
      materialization: 50,
      /** cada vizinho cardinal reduz o dano em 1/(1+0.5n) */ resistPerNeighbor: 0.5,
    },
    crystal: { hp: 30, materialization: 200 },
    golem: { hp: 20, materialization: 100, failChance: 0.15, maxFusion: 6 },
    energy: {
      hp: 10,
      materialization: 150,
      minIntensity: 7,
      maxIntensity: 15,
      minEligible: 4,
      multiplier: 4,
    },
    rune: { hp: 10, materialization: 120, values: 10, multipliers: [1, 1, 2, 3, 4, 5, 6, 6, 6] },
    resonanceMultiplier: 3,
  },
  /** Dano do guerreiro na ARENA DE PRODUÇÃO: fixo, não escala com nível (preserva a economia das implementações 01–04). */
  warrior: { damage: 10, health: 100 },
  /**
   * Campo de treinamento (implementação 05-B): combate de risco, separado da arena de produção.
   * Resistências em milésimos (negativa = vulnerável). Os inimigos usam as famílias existentes; só o treino ataca.
   */
  training: {
    /** ticks entre a derrota de um inimigo e o próximo */
    respawn: 160,
    /** vida restaurada ao se recuperar de uma derrota (fração da vida máxima, em milésimos) */
    recoverFraction: 250,
    /** ticks fora de combate depois de uma derrota */
    downTicks: 300,
    rest: { ticks: 100, healFraction: 100 },
    enemies: {
      Slime: { hp: 30, damage: 6, type: 'physical', interval: 150, xp: 6, res: {} },
      Skeleton: { hp: 50, damage: 9, type: 'physical', interval: 200, xp: 9, res: { physical: 250 } },
      CrystalElemental: {
        hp: 60,
        damage: 8,
        type: 'arcane',
        interval: 220,
        xp: 12,
        res: { arcane: 500, physical: -250 },
      },
      EnergyElemental: {
        hp: 45,
        damage: 7,
        type: 'lightning',
        interval: 180,
        xp: 10,
        res: { lightning: 750, ice: -500 },
      },
    },
  },
  /** Masmorras de exploração (implementação 07). Custos de movimento em ticks (multiplicadores em milésimos). */
  dungeon: {
    /** versão do gerador: salva junto com a topologia; mudar o gerador exige nova versão (saves antigos usam a topologia salva) */
    genVersion: 3, // 3: rotas alternativas e zonas de patrulha no labirinto corrompido
    moveBase: 20,
    interact: 10,
    sense: 1,
    terrainCost: {
      stone: 1000,
      wall: 0,
      rubble: 2000,
      ice: 1000,
      poison: 1000,
      lava: 1000,
      water: 1500,
      bridge: 1000,
    },
    /** alcance de visão base (células, distância euclidiana ao quadrado comparada com r*r) */
    sight: 3,
    sightLantern: 2,
    sightTech: 1,
    maxSlide: 4,
    lavaDamage: 70,
    poisonPower: 3,
    poisonTicks: 240,
    portalCost: 15,
    maxPath: 4000,
    genTries: 12,
    sizes: { crypt: [21, 15], crystal: [21, 15] },
    mazeSizes: [5, 7, 9, 11, 15],
    /** essência corrompida por tamanho de labirinto (lado em células de corredor) */
    mazeCost: { 5: 2, 7: 4, 9: 7, 11: 11, 15: 18 },
    /** reutilização: custo de essência por tamanho e limite por labirinto */
    reuseCost: { 5: 1, 7: 2, 9: 4, 11: 6, 15: 10 },
    reuseLimit: 3,
    /** ouro ancestral por tamanho do labirinto (primeira vez / reutilização) */
    gold: { 5: [2, 1], 7: [4, 2], 9: [7, 3], 11: [11, 5], 15: [20, 9] },
    minotaur: {
      hp: 380,
      // 07 (bloco B): aviso 50→250, recuperação 90→200, dano 38→75 (ciclo 145→455 ticks). Um laço Python razoável
      // leva 70–190 ticks entre ver o aviso e pedir a esquiva (docs/balance-07.md); o dano maior mantém o risco
      // de quem ignora o aviso (DPS 0,26→0,16 por tick).
      damage: 75,
      sight: 5,
      step: 26,
      patrolSight: 3,
      searchStep: 75,
      windup: 250,
      recover: 200,
      forget: 260,
      res: { physical: 100 },
    },
    traps: { spikes: 20, fire: 24, rune: 34, dart: 12 },
  },
  /** Equipamentos (implementação 05-C). */
  gear: { equipTicks: 50, maxProdDamage: 5 },
  /** Aventureiro (implementação 05). Ratios em milésimos. Regeneração em pontos por 1000 ticks. */
  hero: {
    health: 100,
    healthPerLevel: 8,
    mana: 30,
    manaPerLevel: 2,
    /** punhos: com a Espada do Aprendiz (+6) o ataque total no nível 1 continua 10 */
    attack: 4,
    attackPerLevel: 1,
    magic: 5,
    magicPerLevel: 1,
    defensePerLevel: 1,
    magicDefensePerLevel: 1,
    healthRegen: 5,
    manaRegen: 10,
    critMultiplier: 1500,
    /** o bônus de nível para de crescer no nível 31 */
    levelCap: 30,
    limits: {
      maxHealth: 5000,
      maxMana: 2000,
      power: 500,
      defense: 400,
      regen: 100,
      critChance: 750,
      critMultiplier: 3000,
      minResist: -500,
      maxResist: 750,
    },
  },
  /** Recompensa por derrota. A célula (0,0) paga menos que as demais: explorar compensa. */
  rewards: {
    intro: { coins: 1, jelly: 0 },
    origin: { coins: 1, jelly: 1 },
    other: { coins: 3, jelly: 1 },
    xp: 4,
  },
  /** XP necessário para sair do nível `level`. */
  xpToNext: (level: number) => 10 * level,
  /** Água sagrada (implementação 04). Bênção em milésimos: 1000 = 100%. */
  holy: {
    baseCapacity: 100,
    capacityStep: 50,
    interval: 200,
    minInterval: 40,
    fountainStep: 0.88,
    applyBonus: 250,
    decayEvery: 100,
    decayAmount: 10,
    /** velocidade de materialização = 1 + maxBonus × bênção (100% → 5×) */
    maxBonus: 4,
  },
  /** Catalisadores e corrupção (implementação 04). */
  catalyst: {
    /** receita: por fabricação */
    recipe: { jelly: 4, bones: 2, crystals: 1 },
    yield: 3,
    craftTicks: 100,
    maxBatch: 20,
    /** fração do trabalho BASE de materialização removida (aditivo; no máximo um catalisador por criatura) */
    workCut: 0.2,
    /** cada uso soma 1; ao atingir o limiar a criatura tratada é corrompida e o contador zera */
    corruptionThreshold: 5,
    useTicks: 30,
    /** essência por criatura corrompida derrotada */
    essence: { Skeleton: 1, CrystalElemental: 2, Golem: 3, EnergyElemental: 2, RuneGuardian: 2 },
  },
  /** Energia arcana (implementação 04). */
  energy: {
    baseCapacity: 200,
    storageStep: 100,
    /** duração de ação energizada = duração × speed (2×) */
    speed: 0.5,
    /** 1 unidade de energia por 100 ticks nominais de ação elegível */
    milliPerTick: 10,
    efficiencyStep: 0.08,
    minConsumption: 0.6,
    speedStep: 0.92,
    minSpeed: 0.3,
  },
  /** Melhorias de velocidade multiplicam o custo das ações (swift1, swift2). */
  swift: { swift1: 0.8, swift2: 0.6 },
  /** Desafios (implementação 11). Custos em ticks; recompensas por dificuldade. */
  challenges: {
    action: 5,
    enter: 20,
    leave: 10,
    entry: { apprentice: 0, expert: 10, master: 25 },
    first: {
      apprentice: { coins: 150, fragments: 3 },
      expert: { coins: 400, fragments: 4 },
      master: { coins: 900, fragments: 6 },
    },
    repeat: { apprentice: 5, expert: 30, master: 80 },
    modifierFragments: 2,
    scalesPerLength: { apprentice: 1, expert: 2, master: 3 },
    hourglass: { apprentice: 4_000, expert: 8_000, master: 16_000 },
    silenceMessages: 5,
    silenceCost: 20,
    historyLimit: 50,
  },
  /** Rebalanceamento rígido (economia v2): elimina farm infinito de slime e exige otimização real nas 8 linguagens. */
  v2: {
    /** Arena de produção só concede XP abaixo deste nível; acima, apenas combate real (treino, encontros, masmorras). */
    productionXpCapLevel: 5,
    /** Origem paga 1 moeda só até o jogador desbloquear Esqueleto; demais células pagam apenas gelatina. */
    slimeOrigin: { coins: 1, jelly: 1 },
    slimeOther: { coins: 0, jelly: 2 },
    /** Tempos de materialização crescentes (cada criatura mais demorada que a anterior). */
    materialization: {
      Skeleton: 220,
      CrystalElemental: 450,
      Golem: 360,
      EnergyElemental: 300,
      RuneGuardian: 280,
    },
    golemFailChance: 0.22,
    energyMinEligible: 8,
    resonanceMultiplier: 5,
    /** Círculo mágico desgasta após N invocações derrotadas e precisa ser repreparado. */
    circleMaxUses: 3,
    /** Elemental de Cristal sem Água Sagrada materializa pela metade da velocidade. */
    crystalUnblessedRate: 500,
    /** Recompensas de objetivos reduzidas a 30% para não financiar tecnologias inteiras sozinhas. */
    objectiveRewardScale: 0.3,
    /** Moedas da primeira vitória em desafios reduzidas (fragmentos preservados). */
    challengeFirstCoins: { apprentice: 50, expert: 140, master: 315 },
    /** Golpe no vazio custa mais ticks para incentivar sensores. */
    attackMiss: 65,
    /** Curva de XP não-linear (~8× mais XP até o nível 30). */
    xpToNext: (level: number) => Math.round(18 * level * Math.pow(level, 0.6)),
  },
} as const;
