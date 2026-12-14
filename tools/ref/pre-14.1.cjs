"use strict";

// packages/engine/src/config.ts
var CONFIG = {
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
    enterTraining: 20
  },
  slime: { hp: 10, originRespawn: 90, otherRespawnMin: 100, otherRespawnSpread: 400, introRespawn: 30 },
  /** Criaturas invocadas (implementação 03). Valores de balanceamento ficam aqui. */
  enemies: {
    skeleton: {
      hp: 20,
      materialization: 50,
      /** cada vizinho cardinal reduz o dano em 1/(1+0.5n) */
      resistPerNeighbor: 0.5
    },
    crystal: { hp: 30, materialization: 200 },
    golem: { hp: 20, materialization: 100, failChance: 0.15, maxFusion: 6 },
    energy: {
      hp: 10,
      materialization: 150,
      minIntensity: 7,
      maxIntensity: 15,
      minEligible: 4,
      multiplier: 4
    },
    rune: { hp: 10, materialization: 120, values: 10, multipliers: [1, 1, 2, 3, 4, 5, 6, 6, 6] },
    resonanceMultiplier: 3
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
      Slime: { hp: 30, damage: 6, type: "physical", interval: 150, xp: 6, res: {} },
      Skeleton: { hp: 50, damage: 9, type: "physical", interval: 200, xp: 9, res: { physical: 250 } },
      CrystalElemental: {
        hp: 60,
        damage: 8,
        type: "arcane",
        interval: 220,
        xp: 12,
        res: { arcane: 500, physical: -250 }
      },
      EnergyElemental: {
        hp: 45,
        damage: 7,
        type: "lightning",
        interval: 180,
        xp: 10,
        res: { lightning: 750, ice: -500 }
      }
    }
  },
  /** Masmorras de exploração (implementação 07). Custos de movimento em ticks (multiplicadores em milésimos). */
  dungeon: {
    /** versão do gerador: salva junto com a topologia; mudar o gerador exige nova versão (saves antigos usam a topologia salva) */
    genVersion: 3,
    // 3: rotas alternativas e zonas de patrulha no labirinto corrompido
    moveBase: 20,
    interact: 10,
    sense: 1,
    terrainCost: {
      stone: 1e3,
      wall: 0,
      rubble: 2e3,
      ice: 1e3,
      poison: 1e3,
      lava: 1e3,
      water: 1500,
      bridge: 1e3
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
    maxPath: 4e3,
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
      res: { physical: 100 }
    },
    traps: { spikes: 20, fire: 24, rune: 34, dart: 12 }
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
      maxHealth: 5e3,
      maxMana: 2e3,
      power: 500,
      defense: 400,
      regen: 100,
      critChance: 750,
      critMultiplier: 3e3,
      minResist: -500,
      maxResist: 750
    }
  },
  /** Recompensa por derrota. A célula (0,0) paga menos que as demais: explorar compensa. */
  rewards: {
    intro: { coins: 1, jelly: 0 },
    origin: { coins: 1, jelly: 1 },
    other: { coins: 3, jelly: 1 },
    xp: 4
  },
  /** XP necessário para sair do nível `level`. */
  xpToNext: (level) => 10 * level,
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
    maxBonus: 4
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
    essence: { Skeleton: 1, CrystalElemental: 2, Golem: 3, EnergyElemental: 2, RuneGuardian: 2 }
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
    minSpeed: 0.3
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
      master: { coins: 900, fragments: 6 }
    },
    repeat: { apprentice: 5, expert: 30, master: 80 },
    modifierFragments: 2,
    scalesPerLength: { apprentice: 1, expert: 2, master: 3 },
    hourglass: { apprentice: 4e3, expert: 8e3, master: 16e3 },
    silenceMessages: 5,
    silenceCost: 20,
    historyLimit: 50
  }
};

// packages/engine/src/api.ts
var c = CONFIG.costs;
var API = [
  {
    name: "attack",
    signature: "attack()  |  attack(id)",
    category: "a\xE7\xE3o",
    summary: "Golpeia o inimigo da c\xE9lula atual. Em encontros golpeia o alvo adjacente (dist\xE2ncia 1): sem id, o mais pr\xF3ximo; com attack(id) (exige Sele\xE7\xE3o de alvos), o escolhido.",
    params: "id (opcional): inteiro de get_enemies()",
    returns: "None (para saber se deu certo, compare o estado antes e depois, ou use can_move/can_attack/can_collect antes)",
    cost: `${c.attack} ticks; ${c.attackMiss} se n\xE3o houver inimigo`,
    example: "attack()"
  },
  {
    name: "collect",
    signature: "collect()",
    category: "a\xE7\xE3o",
    summary: "Recolhe moedas e gelatina no ch\xE3o da c\xE9lula atual.",
    params: "nenhum",
    returns: "None (para saber se deu certo, compare o estado antes e depois, ou use can_move/can_attack/can_collect antes)",
    cost: `${c.collect} ticks; ${c.invalid} se n\xE3o houver nada`,
    example: "collect()"
  },
  {
    name: "move",
    signature: "move(dire\xE7\xE3o)",
    category: "movimento",
    summary: "Move o guerreiro uma c\xE9lula. Bordas s\xE3o circulares: sair pelo leste volta pelo oeste.",
    params: "dire\xE7\xE3o: North, South, East ou West",
    returns: "None (para saber se deu certo, compare o estado antes e depois, ou use can_move/can_attack/can_collect antes)",
    cost: `${c.move} ticks`,
    example: "move(East)"
  },
  {
    name: "can_move",
    signature: "can_move(dire\xE7\xE3o)",
    category: "sensor de ambiente",
    summary: "Diz se mover naquela dire\xE7\xE3o levaria a outra c\xE9lula.",
    params: "dire\xE7\xE3o",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if can_move(East):\n    move(East)"
  },
  {
    name: "get_position",
    signature: "get_position()",
    category: "sensor de posi\xE7\xE3o",
    summary: "Posi\xE7\xE3o atual como tupla (x, y). A origem \xE9 (0, 0); East aumenta x e North aumenta y.",
    params: "nenhum",
    returns: "tupla (x, y)",
    cost: `${c.sense} tick`,
    example: "x, y = get_position()"
  },
  {
    name: "get_pos_x",
    signature: "get_pos_x()",
    category: "sensor de posi\xE7\xE3o",
    summary: "Coordenada x atual.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "x = get_pos_x()"
  },
  {
    name: "get_pos_y",
    signature: "get_pos_y()",
    category: "sensor de posi\xE7\xE3o",
    summary: "Coordenada y atual.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "y = get_pos_y()"
  },
  {
    name: "get_width",
    signature: "get_width()",
    category: "sensor de posi\xE7\xE3o",
    summary: "Largura da arena em c\xE9lulas.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "w = get_width()"
  },
  {
    name: "get_height",
    signature: "get_height()",
    category: "sensor de posi\xE7\xE3o",
    summary: "Altura da arena em c\xE9lulas.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "h = get_height()"
  },
  {
    name: "enemy_nearby",
    signature: "enemy_nearby()",
    category: "sensor de ambiente",
    summary: "H\xE1 um inimigo vivo na c\xE9lula atual?",
    params: "nenhum",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if enemy_nearby():\n    attack()"
  },
  {
    name: "get_enemy_type",
    signature: "get_enemy_type()",
    category: "sensor de ambiente",
    summary: "Tipo do inimigo da c\xE9lula atual.",
    params: "nenhum",
    returns: "Enemy.* ou None (ex.: Enemy.Slime, Enemy.Skeleton)",
    cost: `${c.sense} tick`,
    example: "if get_enemy_type() == Enemy.Slime:\n    attack()"
  },
  {
    name: "can_attack",
    signature: "can_attack()",
    category: "sensor de ambiente",
    summary: "Um ataque agora acertaria algu\xE9m?",
    params: "nenhum",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if can_attack():\n    attack()"
  },
  {
    name: "can_collect",
    signature: "can_collect()",
    category: "sensor de ambiente",
    summary: "H\xE1 algo no ch\xE3o para coletar na c\xE9lula atual?",
    params: "nenhum",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if can_collect():\n    collect()"
  },
  {
    name: "get_enemy_health",
    signature: "get_enemy_health()",
    category: "combate",
    summary: "Vida do inimigo da c\xE9lula atual.",
    params: "nenhum",
    returns: "int ou None (sem inimigo)",
    cost: `${c.sense} tick`,
    example: "hp = get_enemy_health()"
  },
  {
    name: "get_health",
    signature: "get_health()",
    category: "combate",
    summary: "Vida atual do aventureiro (regenera com o tempo simulado).",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "hp = get_health()"
  },
  {
    name: "get_max_health",
    signature: "get_max_health()",
    category: "combate",
    summary: "Vida m\xE1xima do guerreiro.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "top = get_max_health()"
  },
  {
    name: "is_alive",
    signature: "is_alive()",
    category: "combate",
    summary: "True enquanto a vida do aventureiro for maior que zero.",
    params: "nenhum",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "while is_alive():\n    attack()"
  },
  {
    name: "get_mana",
    signature: "get_mana()",
    category: "combate",
    summary: "Mana atual. Habilidades gastam mana; ela regenera com o tempo simulado. N\xE3o \xE9 energia arcana.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "mp = get_mana()"
  },
  {
    name: "get_max_mana",
    signature: "get_max_mana()",
    category: "combate",
    summary: "Mana m\xE1xima do aventureiro.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "top = get_max_mana()"
  },
  {
    name: "get_stat",
    signature: "get_stat(Stat.Attack)",
    category: "combate",
    summary: "Valor efetivo de um atributo (base + n\xEDvel). Chance cr\xEDtica, multiplicador e resist\xEAncias devolvem decimais (0.25 = 25%).",
    params: "atributo: Stat.Attack, Stat.Defense, Stat.MagicPower, Stat.MaxHealth\u2026",
    returns: "int ou float",
    cost: `${c.sense} tick`,
    example: "atk = get_stat(Stat.Attack)"
  },
  {
    name: "enter_training",
    signature: "enter_training(Enemy.Skeleton)",
    category: "combate",
    summary: "Entra no campo de treinamento diante de uma variante da criatura (Slime, Skeleton, CrystalElemental ou EnergyElemental). L\xE1 o inimigo ataca de volta; a arena de produ\xE7\xE3o fica pausada, nada se perde.",
    params: "criatura: Enemy.*",
    returns: "bool",
    cost: `${c.enterTraining} ticks; ${c.invalid} se falhar`,
    example: "enter_training(Enemy.Slime)"
  },
  {
    name: "leave_training",
    signature: "leave_training()",
    category: "combate",
    summary: "Sai do campo de treinamento e volta \xE0 arena de produ\xE7\xE3o.",
    params: "nenhum",
    returns: "bool",
    cost: `${c.enterTraining} ticks; ${c.invalid} se falhar`,
    example: "leave_training()"
  },
  {
    name: "is_training",
    signature: "is_training()",
    category: "combate",
    summary: "True enquanto estiver no campo de treinamento.",
    params: "nenhum",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if is_training():\n    attack()"
  },
  {
    name: "rest",
    signature: "rest()",
    category: "combate",
    summary: "Fora do treino, descansa: recupera 10% da vida e da mana m\xE1ximas. Indispon\xEDvel durante Boss Rush e Arena (recursos compartilhados).",
    params: "nenhum",
    returns: "bool",
    cost: "100 ticks; 1 se falhar (no treino ou ca\xEDdo)",
    example: "if get_health() < 50:\n    rest()"
  },
  {
    name: "get_enemy_max_health",
    signature: "get_enemy_max_health()",
    category: "combate",
    summary: "Vida m\xE1xima do inimigo da c\xE9lula (ou do treino).",
    params: "nenhum",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "top = get_enemy_max_health()"
  },
  {
    name: "get_enemy_attack",
    signature: "get_enemy_attack()",
    category: "combate",
    summary: "Dano base do ataque do inimigo (0 na arena de produ\xE7\xE3o, onde ningu\xE9m ataca).",
    params: "nenhum",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "dmg = get_enemy_attack()"
  },
  {
    name: "get_enemy_resistance",
    signature: "get_enemy_resistance(DamageType.Fire)  |  get_enemy_resistance(DamageType.Fire, id)",
    category: "combate",
    summary: "Resist\xEAncia do inimigo a um tipo de dano: 0.25 = 25% menos dano; negativo = vulner\xE1vel. 1.0 = imune.",
    params: "tipo: DamageType.Physical, Arcane, Fire, Ice ou Lightning; id (opcional, em encontros): alvo de get_enemies() \u2014 exige An\xE1lise de vulnerabilidades",
    returns: "float ou None",
    cost: `${c.sense} tick`,
    example: "r = get_enemy_resistance(DamageType.Physical)"
  },
  {
    name: "DamageType",
    signature: "DamageType.Physical | Arcane | Fire | Ice | Lightning",
    category: "constante",
    summary: "Tipos de dano aceitos por get_enemy_resistance().",
    params: "-",
    returns: "tipo de dano",
    cost: "0",
    example: "get_enemy_resistance(DamageType.Ice)"
  },
  {
    name: "equip",
    signature: "equip(item_id)",
    category: "combate",
    summary: "Equipa a pe\xE7a com esse id. Falha (1 tick) se o conhecimento n\xE3o existir, o n\xEDvel for baixo, a pe\xE7a j\xE1 estiver equipada ou houver conflito com arma de duas m\xE3os. A pe\xE7a antiga volta ao invent\xE1rio.",
    params: "item_id: inteiro devolvido por get_items()",
    returns: "bool",
    cost: "50 ticks; 1 se falhar",
    example: "equip(get_items(Slot.Weapon)[0])"
  },
  {
    name: "unequip",
    signature: "unequip(Slot.Weapon)",
    category: "combate",
    summary: "Tira a pe\xE7a do slot e a devolve ao invent\xE1rio.",
    params: "slot: Slot.Weapon, Offhand, Helm, Armor, Boots, Ring ou Amulet",
    returns: "bool",
    cost: "50 ticks; 1 se falhar",
    example: "unequip(Slot.Offhand)"
  },
  {
    name: "get_equipped",
    signature: "get_equipped(Slot.Weapon)",
    category: "combate",
    summary: "Id da pe\xE7a equipada no slot, ou None.",
    params: "slot: Slot.*",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "arma = get_equipped(Slot.Weapon)"
  },
  {
    name: "get_equipment",
    signature: "get_equipment()",
    category: "combate",
    summary: "Dicion\xE1rio {Slot.*: id} s\xF3 com os slots ocupados (uma c\xF3pia).",
    params: "nenhum",
    returns: "dicion\xE1rio",
    cost: `${c.sense} tick`,
    example: "eq = get_equipment()"
  },
  {
    name: "get_items",
    signature: "get_items(Slot.Weapon)",
    category: "combate",
    summary: "Lista de ids das pe\xE7as que voc\xEA possui (equipadas ou n\xE3o). Com slot, s\xF3 as desse slot.",
    params: "slot opcional: Slot.*",
    returns: "lista de int",
    cost: `${c.sense} tick`,
    example: "armas = get_items(Slot.Weapon)"
  },
  {
    name: "get_item_type",
    signature: "get_item_type(item_id)",
    category: "combate",
    summary: "Tipo da pe\xE7a (Gear.BoneSword\u2026), ou None se o id n\xE3o existe.",
    params: "item_id: int",
    returns: "Gear ou None",
    cost: `${c.sense} tick`,
    example: "get_item_type(id) == Gear.BoneSword"
  },
  {
    name: "get_item_stat",
    signature: "get_item_stat(item_id, Stat.Attack)",
    category: "combate",
    summary: "Quanto essa pe\xE7a soma a um atributo (0 se n\xE3o afeta). \xDAtil para comparar antes de equipar.",
    params: "item_id: int; atributo: Stat.*",
    returns: "int ou float",
    cost: `${c.sense} tick`,
    example: "get_item_stat(id, Stat.Defense)"
  },
  {
    name: "Slot",
    signature: "Slot.Weapon | Offhand | Helm | Armor | Boots | Ring | Amulet",
    category: "constante",
    summary: "Slots de equipamento.",
    params: "-",
    returns: "slot",
    cost: "0",
    example: "get_equipped(Slot.Helm)"
  },
  {
    name: "Gear",
    signature: "Gear.ApprenticeSword | BoneSword | CrystalBlade | \u2026",
    category: "constante",
    summary: "Tipos de equipamento, devolvidos por get_item_type().",
    params: "-",
    returns: "tipo de equipamento",
    cost: "0",
    example: "get_item_type(id) == Gear.RunicShield"
  },
  {
    name: "cast",
    signature: "cast(Skill.PowerStrike)  |  cast(Skill.Charge, id)",
    category: "combate",
    summary: "Lan\xE7a a habilidade: gasta mana, inicia a recarga e aplica o efeito. Falha (1 tick, nada \xE9 gasto) se faltar mana, a recarga n\xE3o terminou, o conhecimento n\xE3o existir ou n\xE3o houver inimigo para uma habilidade de dano.",
    params: "habilidade: Skill.*; id (opcional, em encontros): alvo de get_enemies(). Investida (Skill.Charge) exige o alvo alinhado na linha ou coluna, a 2\u20133 c\xE9lulas, com o caminho livre.",
    returns: "bool",
    cost: "tempo da habilidade (20 a 40 ticks); 1 se falhar",
    example: "if can_cast(Skill.Heal):\n    cast(Skill.Heal)"
  },
  {
    name: "can_cast",
    signature: "can_cast(Skill.PowerStrike)",
    category: "combate",
    summary: "Diz se cast() daria certo agora, sem gastar nada.",
    params: "habilidade: Skill.*",
    returns: "bool",
    cost: "1 tick",
    example: "can_cast(Skill.Guard)"
  },
  {
    name: "get_cooldown",
    signature: "get_cooldown(Skill.PowerStrike)",
    category: "combate",
    summary: "Ticks que faltam para a habilidade ficar dispon\xEDvel (0 = pronta).",
    params: "habilidade: Skill.*",
    returns: "int",
    cost: "1 tick",
    example: "get_cooldown(Skill.Fury)"
  },
  {
    name: "has_effect",
    signature: "has_effect(Effect.Burning)",
    category: "combate",
    summary: "Verdadeiro se o efeito est\xE1 ativo, em voc\xEA (Guard, Fury\u2026) ou no inimigo do treino (Burning, Slow, Vulnerable).",
    params: "efeito: Effect.*",
    returns: "bool",
    cost: "1 tick",
    example: "has_effect(Effect.Guard)"
  },
  {
    name: "get_effect_duration",
    signature: "get_effect_duration(Effect.Burning)",
    category: "combate",
    summary: "Ticks restantes do efeito (0 se inativo).",
    params: "efeito: Effect.*",
    returns: "int",
    cost: "1 tick",
    example: "get_effect_duration(Effect.Fury)"
  },
  {
    name: "Skill",
    signature: "Skill.PowerStrike | Guard | ArcaneSlash | FireBurst | FrostStrike | Shock | Heal | Fury | ArcaneBarrier",
    category: "constante",
    summary: "Habilidades do aventureiro.",
    params: "-",
    returns: "habilidade",
    cost: "0",
    example: "cast(Skill.Shock)"
  },
  {
    name: "Effect",
    signature: "Effect.Guard | Fury | Barrier | Regeneration | DefenseUp | StrengthUp | Burning | Slow | Vulnerable",
    category: "constante",
    summary: "Efeitos tempor\xE1rios.",
    params: "-",
    returns: "efeito",
    cost: "0",
    example: "has_effect(Effect.Slow)"
  },
  {
    name: "craft",
    signature: "craft(Recipe.BoneSword, 1)",
    category: "combate",
    summary: "Fabrica a receita n vezes (padr\xE3o 1). At\xF4mico: se faltar material, o conhecimento n\xE3o existir ou a mochila estiver cheia, nada \xE9 gasto e custa 1 tick. Cada pe\xE7a fabricada \xE9 uma inst\xE2ncia \xFAnica, que aparece em get_items().",
    params: "receita: Recipe.*; n: inteiro (m\xE1x. 3 pe\xE7as ou 10 po\xE7\xF5es)",
    returns: "bool",
    cost: "tempo da receita \xD7 n (120 por pe\xE7a, 30 a 60 por po\xE7\xE3o)",
    example: "craft(Recipe.MinorHealthPotion, 5)"
  },
  {
    name: "can_craft",
    signature: "can_craft(Recipe.BoneSword, 1)",
    category: "combate",
    summary: "Diz se craft() daria certo agora, sem gastar nada.",
    params: "receita: Recipe.*; n opcional",
    returns: "bool",
    cost: "1 tick",
    example: "can_craft(Recipe.StoneHelm)"
  },
  {
    name: "get_recipe_cost",
    signature: "get_recipe_cost(Recipe.BoneSword, Resource.Bones)",
    category: "combate",
    summary: "Quanto de um recurso uma unidade da receita custa.",
    params: "receita: Recipe.*; recurso: Resource.*",
    returns: "int",
    cost: "1 tick",
    example: "get_recipe_cost(Recipe.BoneSword, Resource.Gelatin)"
  },
  {
    name: "get_item_count",
    signature: "get_item_count(Item.MinorHealthPotion)",
    category: "combate",
    summary: "Quantas unidades do consum\xEDvel voc\xEA tem.",
    params: "item: Item.*",
    returns: "int",
    cost: "1 tick",
    example: "get_item_count(Item.GreaterManaPotion)"
  },
  {
    name: "can_use_item",
    signature: "can_use_item(Item.MinorHealthPotion)",
    category: "combate",
    summary: "Verdadeiro se use_item() daria certo: tem unidade, a recarga das po\xE7\xF5es (100 ticks) acabou e a vida/mana n\xE3o est\xE1 cheia.",
    params: "item: Item.*",
    returns: "bool",
    cost: "1 tick",
    example: "can_use_item(Item.MinorManaPotion)"
  },
  {
    name: "use_item",
    signature: "use_item(Item.MinorHealthPotion)",
    category: "combate",
    summary: "Consome 1 unidade. Nunca cura acima do m\xE1ximo; se falhar nada \xE9 consumido. Po\xE7\xF5es s\xE3o sempre manuais: nada as usa sozinho.",
    params: "item: Item.*",
    returns: "bool",
    cost: "15 ticks; 1 se falhar",
    example: "use_item(Item.StrengthElixir)"
  },
  {
    name: "upgrade_item",
    signature: "upgrade_item(item_id)",
    category: "combate",
    summary: "Aprimora a pe\xE7a em +1 (m\xE1ximo +5), pagando o custo do n\xEDvel. +12% em cada atributo da pe\xE7a por n\xEDvel. N\xE3o h\xE1 risco de perder a pe\xE7a.",
    params: "item_id: inteiro",
    returns: "bool",
    cost: "80 ticks; 1 se falhar",
    example: "upgrade_item(get_equipped(Slot.Weapon))"
  },
  {
    name: "get_item_level",
    signature: "get_item_level(item_id)",
    category: "combate",
    summary: "N\xEDvel de aprimoramento (+0 a +5), ou None se o id n\xE3o existe.",
    params: "item_id: inteiro",
    returns: "int ou None",
    cost: "1 tick",
    example: "get_item_level(id)"
  },
  {
    name: "recycle_item",
    signature: "recycle_item(item_id)",
    category: "combate",
    summary: "Desmonta a pe\xE7a e devolve metade do custo de fabrica\xE7\xE3o (e 30% das melhorias). A inst\xE2ncia deixa de existir. Pe\xE7as equipadas n\xE3o podem ser recicladas.",
    params: "item_id: inteiro",
    returns: "bool",
    cost: "60 ticks; 1 se falhar",
    example: "recycle_item(id)"
  },
  {
    name: "enchant",
    signature: "enchant(item_id, Enchant.Power)",
    category: "combate",
    summary: "Adiciona um encantamento (m\xE1ximo 2 por pe\xE7a, sem repetir), pagando runas e ess\xEAncia.",
    params: "item_id: inteiro; encantamento: Enchant.*",
    returns: "bool",
    cost: "100 ticks; 1 se falhar",
    example: "enchant(id, Enchant.Focus)"
  },
  {
    name: "Recipe",
    signature: "Recipe.BoneSword | StoneHelm | MinorHealthPotion | \u2026",
    category: "constante",
    summary: "Receitas de fabrica\xE7\xE3o (uma por pe\xE7a fabric\xE1vel e por po\xE7\xE3o/elixir).",
    params: "-",
    returns: "receita",
    cost: "0",
    example: "craft(Recipe.RunicShield)"
  },
  {
    name: "Item",
    signature: "Item.MinorHealthPotion | MinorManaPotion | GreaterHealthPotion | GreaterManaPotion | DefenseElixir | StrengthElixir",
    category: "constante",
    summary: "Consum\xEDveis.",
    params: "-",
    returns: "item",
    cost: "0",
    example: "use_item(Item.DefenseElixir)"
  },
  {
    name: "Enchant",
    signature: "Enchant.Power | Warding | Vigor | Focus | Dynamo",
    category: "constante",
    summary: "Encantamentos dispon\xEDveis.",
    params: "-",
    returns: "encantamento",
    cost: "0",
    example: "enchant(id, Enchant.Warding)"
  },
  {
    name: "get_gold",
    signature: "get_gold()",
    category: "recursos",
    summary: "Moedas que voc\xEA tem.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "coins = get_gold()"
  },
  {
    name: "get_resource",
    signature: "get_resource(recurso)",
    category: "recursos",
    summary: "Quantidade de um recurso.",
    params: "recurso: Resource.Coins, Resource.Gelatin, Resource.Energy, Resource.HolyWater, Resource.Catalyst, Resource.Essence...",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "jelly = get_resource(Resource.Gelatin)"
  },
  {
    name: "get_capacity",
    signature: "get_capacity(recurso)",
    category: "recursos",
    summary: "Capacidade m\xE1xima de armazenamento (energia e \xE1gua sagrada). Devolve None para recursos sem limite.",
    params: "recurso: Resource.Energy ou Resource.HolyWater",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "free = get_capacity(Resource.Energy) - get_resource(Resource.Energy)"
  },
  {
    name: "is_energy_active",
    signature: "is_energy_active()",
    category: "recursos",
    summary: "True se a \xFAltima a\xE7\xE3o eleg\xEDvel foi energizada (mais r\xE1pida, gastando energia).",
    params: "nenhum",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if is_energy_active():\n    attack()"
  },
  {
    name: "set_energy_mode",
    signature: "set_energy_mode(modo)",
    category: "recursos",
    summary: "Define quando a energia \xE9 gasta: EnergyMode.Off, Auto ou Reserve (respeita set_energy_reserve).",
    params: "modo: EnergyMode.Off, EnergyMode.Auto ou EnergyMode.Reserve",
    returns: "None",
    cost: `${c.sense} tick`,
    example: "set_energy_mode(EnergyMode.Auto)"
  },
  {
    name: "set_energy_reserve",
    signature: "set_energy_reserve(quantidade)",
    category: "recursos",
    summary: "Reserva m\xEDnima de energia que o modo EnergyMode.Reserve nunca gasta.",
    params: "quantidade: inteiro >= 0",
    returns: "None",
    cost: `${c.sense} tick`,
    example: "set_energy_reserve(100)"
  },
  {
    name: "use_holy_water",
    signature: "use_holy_water()",
    category: "recursos",
    summary: "Aplica 1 \xE1gua sagrada na c\xE9lula atual (+25% de b\xEAn\xE7\xE3o). Falha sem \xE1gua ou com a c\xE9lula j\xE1 em 100%.",
    params: "nenhum",
    returns: "bool",
    cost: `${c.useWater} ticks`,
    example: "if get_resource(Resource.HolyWater) > 0:\n    use_holy_water()"
  },
  {
    name: "get_blessing",
    signature: "get_blessing()",
    category: "recursos",
    summary: "B\xEAn\xE7\xE3o da c\xE9lula atual, de 0.0 a 1.0. A b\xEAn\xE7\xE3o decai com o tempo.",
    params: "nenhum",
    returns: "float",
    cost: `${c.sense} tick`,
    example: "if get_blessing() < 0.5:\n    use_holy_water()"
  },
  {
    name: "craft_catalyst",
    signature: "craft_catalyst(quantidade)",
    category: "recursos",
    summary: "Fabrica catalisadores: cada fabrica\xE7\xE3o gasta 4 gelatina, 2 ossos e 1 cristal e rende 3 catalisadores. Leva 100 ticks por fabrica\xE7\xE3o. Falha, sem custo, se faltar material, se passar do limite ou se a quantidade n\xE3o estiver entre 1 e 20.",
    params: "quantidade: n\xFAmero de fabrica\xE7\xF5es (1 a 20)",
    returns: "bool",
    cost: "100 ticks por fabrica\xE7\xE3o",
    example: "if craft_catalyst(2):\n    print(get_resource(Resource.Catalyst))"
  },
  {
    name: "use_catalyst",
    signature: "use_catalyst()",
    category: "recursos",
    summary: "Gasta 1 catalisador na criatura que est\xE1 materializando na c\xE9lula atual: remove 20% do trabalho base (uma vez por criatura). Cada uso acumula corrup\xE7\xE3o; ao chegar a 5 a criatura fica corrompida.",
    params: "nenhum",
    returns: "bool",
    cost: "30 ticks",
    example: "summon(Enemy.Skeleton)\nuse_catalyst()"
  },
  {
    name: "is_corrupted",
    signature: "is_corrupted()",
    category: "recursos",
    summary: "True se a criatura na c\xE9lula atual est\xE1 corrompida.",
    params: "nenhum",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if is_corrupted():\n    attack()"
  },
  {
    name: "get_corruption",
    signature: "get_corruption()",
    category: "recursos",
    summary: "Corrup\xE7\xE3o acumulada (0 a 4). Ao chegar a 5, a pr\xF3xima criatura tratada se corrompe e o contador zera.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "print(get_corruption())"
  },
  {
    name: "is_unlocked",
    signature: "is_unlocked(tecnologia)",
    category: "recursos",
    summary: "True se o conhecimento j\xE1 foi adquirido.",
    params: "tecnologia: Technology.NomeDaTecnologia (em PascalCase: energy_control vira Technology.EnergyControl)",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if is_unlocked(Technology.EnergyControl):\n    set_energy_mode(EnergyMode.Auto)"
  },
  {
    name: "can_unlock",
    signature: "can_unlock(tecnologia)",
    category: "recursos",
    summary: "True se o conhecimento pode ser comprado agora: n\xE3o adquirido, pr\xE9-requisitos, n\xEDvel e todos os custos.",
    params: "tecnologia: Technology.*",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if can_unlock(Technology.HolySpring):\n    unlock(Technology.HolySpring)"
  },
  {
    name: "get_unlock_cost",
    signature: "get_unlock_cost(tecnologia)",
    category: "recursos",
    summary: "Custo em moedas do conhecimento (os demais materiais s\xE3o checados por can_unlock).",
    params: "tecnologia: Technology.*",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "cost = get_unlock_cost(Technology.HolySpring)"
  },
  {
    name: "unlock",
    signature: "unlock(tecnologia)",
    category: "recursos",
    summary: "Compra o conhecimento, com a mesma valida\xE7\xE3o e o mesmo custo da \xC1rvore. Devolve False, sem custo, se n\xE3o puder. O que for adquirido durante a execu\xE7\xE3o s\xF3 vale para c\xF3digos validados depois.",
    params: "tecnologia: Technology.*",
    returns: "bool",
    cost: "100 ticks",
    example: "if can_unlock(Technology.HolySpring):\n    unlock(Technology.HolySpring)"
  },
  {
    name: "Technology",
    signature: "Technology.NomeDaTecnologia",
    category: "constante",
    summary: "Uma constante para cada conhecimento da \xC1rvore, em PascalCase.",
    params: "-",
    returns: "tecnologia",
    cost: "0",
    example: "is_unlocked(Technology.Skeleton)"
  },
  {
    name: "get_level",
    signature: "get_level()",
    category: "recursos",
    summary: "N\xEDvel do guerreiro.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "lv = get_level()"
  },
  {
    name: "get_experience",
    signature: "get_experience()",
    category: "recursos",
    summary: "Experi\xEAncia acumulada no n\xEDvel atual.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "xp = get_experience()"
  },
  {
    name: "get_tick",
    signature: "get_tick()",
    category: "tempo",
    summary: "Rel\xF3gio simulado em ticks (100 ticks = 1 s). N\xE3o depende da velocidade da anima\xE7\xE3o.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "t = get_tick()"
  },
  {
    name: "wait",
    signature: "wait(n)",
    category: "tempo",
    summary: "Espera n ticks sem fazer nada. \xDAtil para esperar um slime renascer.",
    params: "n: inteiro de 1 a 1000",
    returns: "None",
    cost: "n ticks",
    example: "wait(50)"
  },
  {
    name: "print",
    signature: "print(valor, ...)",
    category: "diagn\xF3stico",
    summary: "Escreve no console. M\xE1ximo de 200 caracteres por linha e 200 linhas guardadas.",
    params: "um ou mais valores",
    returns: "None",
    cost: `${c.print} tick`,
    example: 'print("x =", x)'
  },
  {
    name: "range",
    signature: "range(fim) | range(in\xEDcio, fim) | range(in\xEDcio, fim, passo)",
    category: "estrutura",
    summary: "Sequ\xEAncia de inteiros, calculada sob demanda. Passo 0 \xE9 erro.",
    params: "inteiros",
    returns: "range",
    cost: `${c.call} ticks`,
    example: "for i in range(3):\n    attack()"
  },
  {
    name: "len",
    signature: "len(cole\xE7\xE3o)",
    category: "estrutura",
    summary: "Quantidade de itens de uma lista, tupla, dicion\xE1rio, conjunto, range ou texto.",
    params: "cole\xE7\xE3o",
    returns: "int",
    cost: `${c.call} ticks`,
    example: "n = len(items)"
  },
  {
    name: "set",
    signature: "set() | set(cole\xE7\xE3o)",
    category: "estrutura",
    summary: "Cria um conjunto, vazio ou a partir de uma cole\xE7\xE3o.",
    params: "cole\xE7\xE3o opcional",
    returns: "set",
    cost: `${c.call} ticks`,
    example: "seen = set()"
  },
  {
    name: "North",
    signature: "North",
    category: "constante",
    summary: "Dire\xE7\xE3o +y.",
    params: "-",
    returns: "dire\xE7\xE3o",
    cost: "0",
    example: "move(North)"
  },
  {
    name: "East",
    signature: "East",
    category: "constante",
    summary: "Dire\xE7\xE3o +x.",
    params: "-",
    returns: "dire\xE7\xE3o",
    cost: "0",
    example: "move(East)"
  },
  {
    name: "South",
    signature: "South",
    category: "constante",
    summary: "Dire\xE7\xE3o \u2212y.",
    params: "-",
    returns: "dire\xE7\xE3o",
    cost: "0",
    example: "move(South)"
  },
  {
    name: "West",
    signature: "West",
    category: "constante",
    summary: "Dire\xE7\xE3o \u2212x.",
    params: "-",
    returns: "dire\xE7\xE3o",
    cost: "0",
    example: "move(West)"
  },
  {
    name: "Resource",
    signature: "Resource.Coins | Gelatin | Bones | Crystals | Cores | Energy | Runes",
    category: "constante",
    summary: "Tipos de recurso aceitos por get_resource(). Moedas, gelatina, ossos, cristais, n\xFAcleos de pedra, energia arcana e runas.",
    params: "-",
    returns: "recurso",
    cost: "0",
    example: "get_resource(Resource.Gelatin)"
  },
  {
    name: "clear_tile",
    signature: "clear_tile()",
    category: "invoca\xE7\xE3o",
    summary: "Limpa a c\xE9lula atual, sem reembolso. C\xE9lula de slime vira c\xE9lula de invoca\xE7\xE3o (o slime some); criatura \xE9 removida; c\xE9lula de invoca\xE7\xE3o vazia volta a produzir slimes. Membros de fus\xE3o n\xE3o podem ser limpos.",
    params: "nenhum",
    returns: "None",
    cost: `${c.clearTile} ticks; ${c.invalid} se inv\xE1lido (membro de fus\xE3o)`,
    example: "clear_tile()\nsummon(Enemy.Skeleton)"
  },
  {
    name: "summon",
    signature: "summon(criatura)",
    category: "invoca\xE7\xE3o",
    summary: "Invoca uma criatura na c\xE9lula atual, cobrando os materiais de uma s\xF3 vez. Falha sem cobrar nada se faltar tecnologia, c\xEDrculo, material ou espa\xE7o.",
    params: "criatura: Enemy.Skeleton, Enemy.CrystalElemental, Enemy.Golem, Enemy.EnergyElemental ou Enemy.RuneGuardian",
    returns: "bool: True se a invoca\xE7\xE3o come\xE7ou",
    cost: `${c.summon} ticks; ${c.invalid} se falhar`,
    example: "if can_summon(Enemy.Skeleton):\n    summon(Enemy.Skeleton)"
  },
  {
    name: "can_summon",
    signature: "can_summon(criatura)",
    category: "invoca\xE7\xE3o",
    summary: "Pergunta se summon(criatura) funcionaria agora: tecnologia, superf\xEDcie, espa\xE7o e materiais.",
    params: "criatura: Enemy.*",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if can_summon(Enemy.Skeleton):\n    summon(Enemy.Skeleton)"
  },
  {
    name: "prepare_circle",
    signature: "prepare_circle()",
    category: "invoca\xE7\xE3o",
    summary: "Prepara um c\xEDrculo m\xE1gico na c\xE9lula atual, exigido por elementais e construtos. Repetir n\xE3o faz nada.",
    params: "nenhum",
    returns: "None",
    cost: `${c.prepareCircle} ticks; ${c.invalid} se j\xE1 houver c\xEDrculo`,
    example: "prepare_circle()"
  },
  {
    name: "get_tile_type",
    signature: "get_tile_type()  /  get_tile_type(dire\xE7\xE3o)",
    category: "sensor de ambiente",
    summary: "Tipo de superf\xEDcie da c\xE9lula atual. Em masmorras aceita uma dire\xE7\xE3o e devolve o terreno da c\xE9lula vizinha (None se ainda n\xE3o foi observada).",
    params: "dire\xE7\xE3o opcional (apenas em masmorras)",
    returns: "Tile.* ou None",
    cost: `${c.sense} tick`,
    example: "if get_tile_type() == Tile.Stone:\n    prepare_circle()"
  },
  {
    name: "get_enemy_state",
    signature: "get_enemy_state()",
    category: "criaturas",
    summary: "Estado da criatura da c\xE9lula atual: Empty, Materializing, Ready, Failed, Defeated ou FusionMember.",
    params: "nenhum",
    returns: "EnemyState.*",
    cost: `${c.enemyState} tick`,
    example: "if get_enemy_state() == EnemyState.Failed:\n    clear_tile()"
  },
  {
    name: "measure",
    signature: "measure()  |  measure(dire\xE7\xE3o)",
    category: "criaturas",
    summary: "Mede a intensidade de um Elemental de Energia ou o valor r\xFAnico de um Guardi\xE3o pronto. Com dire\xE7\xE3o (exige Medi\xE7\xE3o adjacente) mede o vizinho f\xEDsico: n\xE3o atravessa as bordas.",
    params: "dire\xE7\xE3o (opcional)",
    returns: "int, ou None se n\xE3o houver o que medir",
    cost: `${c.measure} ticks`,
    example: "v = measure()\nif v != None:\n    print(v)"
  },
  {
    name: "swap",
    signature: "swap(dire\xE7\xE3o)",
    category: "criaturas",
    summary: "Troca o guardi\xE3o atual com o vizinho f\xEDsico naquela dire\xE7\xE3o. Os dois precisam estar prontos; as identidades s\xE3o preservadas.",
    params: "dire\xE7\xE3o: North, South, East ou West",
    returns: "None",
    cost: `${c.swap} ticks; ${c.invalid} se inv\xE1lida (sem guardi\xE3o, n\xE3o pronto ou borda)`,
    example: "swap(East)"
  },
  {
    name: "get_synergy",
    signature: "get_synergy()",
    category: "criaturas",
    summary: "Resson\xE2ncia pedida pelo Elemental de Cristal da c\xE9lula: qual criatura deve estar em qual posi\xE7\xE3o quando ele for derrotado.",
    params: "nenhum",
    returns: "(Enemy.*, (x, y)) ou None",
    cost: `${c.synergy} ticks`,
    example: "s = get_synergy()\nif s != None:\n    kind, pos = s\n    x, y = pos"
  },
  {
    name: "is_fused",
    signature: "is_fused()",
    category: "criaturas",
    summary: "O golem desta c\xE9lula faz parte de uma fus\xE3o?",
    params: "nenhum",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "if is_fused():\n    attack()"
  },
  {
    name: "get_fusion_size",
    signature: "get_fusion_size()",
    category: "criaturas",
    summary: "Lado do quadrado da fus\xE3o da c\xE9lula atual (0 se n\xE3o houver).",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "n = get_fusion_size()"
  },
  {
    name: "get_cost",
    signature: "get_cost(criatura)",
    category: "invoca\xE7\xE3o",
    summary: "Custo de invoca\xE7\xE3o como dicion\xE1rio {Resource.*: quantidade}.",
    params: "criatura: Enemy.*",
    returns: "dicion\xE1rio",
    cost: `${c.getCost} ticks`,
    example: "cost = get_cost(Enemy.Skeleton)\nneed = cost[Resource.Gelatin]"
  },
  {
    name: "Stat",
    signature: "Stat.Attack | MagicPower | Defense | MagicDefense | MaxHealth | MaxMana | CritChance | \u2026",
    category: "constante",
    summary: "Atributos aceitos por get_stat(): Attack, MagicPower, Defense, MagicDefense, MaxHealth, MaxMana, HealthRegen, ManaRegen, CritChance, CritMultiplier, FireResistance, IceResistance, LightningResistance, ArcaneResistance.",
    params: "-",
    returns: "atributo",
    cost: "0",
    example: "get_stat(Stat.Defense)"
  },
  {
    name: "Enemy",
    signature: "Enemy.Slime | Skeleton | CrystalElemental | Golem | EnergyElemental | RuneGuardian",
    category: "constante",
    summary: "Tipos de criatura aceitos por summon(), can_summon(), get_cost() e devolvidos por get_enemy_type().",
    params: "-",
    returns: "criatura",
    cost: "0",
    example: "summon(Enemy.Skeleton)"
  },
  {
    name: "EnemyState",
    signature: "EnemyState.Empty | Materializing | Ready | Failed | Defeated | FusionMember",
    category: "constante",
    summary: "Estados devolvidos por get_enemy_state().",
    params: "-",
    returns: "estado",
    cost: "0",
    example: "get_enemy_state() == EnemyState.Ready"
  },
  {
    name: "EnergyMode",
    signature: "EnergyMode.Off | Auto | Reserve",
    category: "constante",
    summary: "Modos de consumo de energia aceitos por set_energy_mode().",
    params: "-",
    returns: "modo",
    cost: "0",
    example: "set_energy_mode(EnergyMode.Reserve)"
  },
  {
    name: "Tile",
    signature: "Tile.Stone | Circle | Wall | Rubble | Ice | Poison | Lava | Water | Bridge",
    category: "constante",
    summary: "Superf\xEDcies devolvidas por get_tile_type(). Entulho e \xE1gua custam mais tempo; gelo desliza; veneno envenena; lava queima.",
    params: "-",
    returns: "superf\xEDcie",
    cost: "0",
    example: "get_tile_type() == Tile.Circle"
  },
  {
    name: "enter_encounter",
    signature: "enter_encounter(Encounter.Skirmish)",
    category: "encontro",
    summary: "Entra numa arena de combate com paredes. Enquanto durar, move/attack/cast/dodge agem na arena do encontro; produ\xE7\xE3o, fabrica\xE7\xE3o e treino ficam bloqueados. Falha (1 tick) se o encontro estiver bloqueado, se o aventureiro estiver ca\xEDdo ou em treino.",
    params: "encontro: Encounter.Skirmish, GoblinRaid, ShadowRange, WolfPack, SlimeSplit, ChameleonTrial, VampireCrypt, SpiderNest, MirrorHall, HydraPit, SlimeKing, SkeletonEmperor ou AncientHydra",
    returns: "bool",
    cost: `${c.enterTraining} ticks`,
    example: "enter_encounter(Encounter.Skirmish)"
  },
  {
    name: "leave_encounter",
    signature: "leave_encounter()",
    category: "encontro",
    summary: "Sai do encontro atual sem vit\xF3ria nem derrota (sem recompensa). Falha (1 tick) fora de um encontro.",
    params: "nenhum",
    returns: "bool",
    cost: `${c.enterTraining} ticks`,
    example: "leave_encounter()"
  },
  {
    name: "get_encounter_state",
    signature: "get_encounter_state()",
    category: "encontro",
    summary: "Estado do encontro: EncounterState.NotStarted fora de encontros, Active ou PhaseTransition durante.",
    params: "nenhum",
    returns: "EncounterState",
    cost: `${c.sense} tick`,
    example: "get_encounter_state() == EncounterState.Active"
  },
  {
    name: "Encounter",
    signature: "Encounter.Skirmish | GoblinRaid | ShadowRange | WolfPack | SlimeSplit | ChameleonTrial | VampireCrypt | SpiderNest | MirrorHall | HydraPit | SlimeKing | SkeletonEmperor | AncientHydra",
    category: "constante",
    summary: "Encontros de combate aceitos por enter_encounter(). Chefes exigem a vit\xF3ria sobre o chefe anterior.",
    params: "-",
    returns: "encontro",
    cost: "0",
    example: "enter_encounter(Encounter.WolfPack)"
  },
  {
    name: "EncounterState",
    signature: "EncounterState.NotStarted | Active | PhaseTransition | Victory | Defeat | RewardClaimed",
    category: "constante",
    summary: "Estados devolvidos por get_encounter_state().",
    params: "-",
    returns: "estado",
    cost: "0",
    example: "get_encounter_state() == EncounterState.PhaseTransition"
  },
  {
    name: "get_enemies",
    signature: "get_enemies()",
    category: "encontro",
    summary: "Lista os ids (inteiros est\xE1veis) dos inimigos vivos do encontro, em ordem crescente. Vazia fora de encontros. Esses ids valem para attack(id), cast(habilidade, id) e os sensores com id.",
    params: "nenhum",
    returns: "lista de int",
    cost: `${c.sense} tick`,
    example: "ids = get_enemies()"
  },
  {
    name: "get_enemy_position",
    signature: "get_enemy_position(id)",
    category: "encontro",
    summary: "Posi\xE7\xE3o (x, y) do inimigo com esse id. None se o id n\xE3o existe.",
    params: "id: inteiro de get_enemies()",
    returns: "tupla ou None",
    cost: `${c.sense} tick`,
    example: "x, y = get_enemy_position(id)"
  },
  {
    name: "get_enemy_distance",
    signature: "get_enemy_distance(id)",
    category: "encontro",
    summary: "Dist\xE2ncia de Manhattan entre o aventureiro e o inimigo. None se o id n\xE3o existe. Ataques corpo a corpo alcan\xE7am dist\xE2ncia 1; magias, 4.",
    params: "id: inteiro de get_enemies()",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "d = get_enemy_distance(id)"
  },
  {
    name: "get_enemy_behavior",
    signature: "get_enemy_behavior(id)",
    category: "encontro",
    summary: "O que o monstro est\xE1 fazendo agora: Behavior.Idle, Patrolling, Alert, Chasing, Attacking, Telegraphing (anunciando um golpe), Recovering, Defending, Retreating, Casting, Summoning, Stunned ou Defeated.",
    params: "id: inteiro de get_enemies()",
    returns: "Behavior ou None",
    cost: `${c.sense} tick`,
    example: "get_enemy_behavior(id) == Behavior.Telegraphing"
  },
  {
    name: "Behavior",
    signature: "Behavior.Idle | Patrolling | Alert | Chasing | Attacking | Telegraphing | Recovering | Defending | Retreating | Casting | Summoning | Stunned | Defeated",
    category: "constante",
    summary: "Estados de comportamento devolvidos por get_enemy_behavior().",
    params: "-",
    returns: "comportamento",
    cost: "0",
    example: "get_enemy_behavior(id) == Behavior.Recovering"
  },
  {
    name: "dodge",
    signature: "dodge(dire\xE7\xE3o)",
    category: "encontro",
    summary: "Esquiva: desloca at\xE9 2 c\xE9lulas na dire\xE7\xE3o (parando antes de paredes ou ocupantes) e fica protegido por 40 ticks. Recarga de 120 ticks. Funciona em encontros e em masmorras (protege do golpe anunciado do Minotauro). Falha (1 tick) fora deles, em recarga ou sem espa\xE7o para sair do lugar.",
    params: "dire\xE7\xE3o: North, South, East ou West",
    returns: "bool",
    cost: `15 ticks`,
    example: "dodge(East)"
  },
  {
    name: "get_incoming_attacks",
    signature: "get_incoming_attacks()",
    category: "encontro",
    summary: "Ids dos ataques j\xE1 anunciados e ainda n\xE3o resolvidos, do mais pr\xF3ximo do impacto ao mais distante. Combine com get_attack_cells() e get_attack_impact_tick().",
    params: "nenhum",
    returns: "lista de int",
    cost: `${c.sense} tick`,
    example: "for a in get_incoming_attacks():\n    t = get_attack_impact_tick(a)"
  },
  {
    name: "get_attack_cells",
    signature: "get_attack_cells(ataque)",
    category: "encontro",
    summary: "C\xE9lulas (x, y) que o ataque anunciado vai atingir. None se o ataque n\xE3o existe mais.",
    params: "ataque: id de get_incoming_attacks()",
    returns: "lista de tuplas ou None",
    cost: `${c.sense} tick`,
    example: "cells = get_attack_cells(a)"
  },
  {
    name: "get_attack_impact_tick",
    signature: "get_attack_impact_tick(ataque)",
    category: "encontro",
    summary: "Tick (de get_tick()) em que o ataque anunciado vai atingir. None se n\xE3o existe mais.",
    params: "ataque: id de get_incoming_attacks()",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "t = get_attack_impact_tick(a)"
  },
  {
    name: "get_recent_actions",
    signature: "get_recent_actions()",
    category: "encontro",
    summary: 'Suas \xFAltimas a\xE7\xF5es neste encontro (no m\xE1ximo 8), da mais antiga \xE0 mais nova: "attack", "move", "dodge", "item" ou o id da habilidade. \xC9 o que o Espelho Sombrio tamb\xE9m observa.',
    params: "nenhum",
    returns: "lista de str",
    cost: `${c.sense} tick`,
    example: "recent = get_recent_actions()"
  },
  {
    name: "get_damage_taken",
    signature: "get_damage_taken()",
    category: "encontro",
    summary: "Dano total que o aventureiro sofreu neste encontro. 0 fora de encontros.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "taken = get_damage_taken()"
  },
  {
    name: "get_boss_phase",
    signature: "get_boss_phase()",
    category: "encontro",
    summary: "Fase atual do chefe (1 a 3). None se n\xE3o h\xE1 chefe no encontro.",
    params: "nenhum",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "phase = get_boss_phase()"
  },
  {
    name: "get_boss_health",
    signature: "get_boss_health()",
    category: "encontro",
    summary: "Vida do chefe; na Hidra Ancestral, a soma da vida das cabe\xE7as vivas. None se n\xE3o h\xE1 chefe.",
    params: "nenhum",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "hp = get_boss_health()"
  },
  {
    name: "get_boss_parts",
    signature: "get_boss_parts()",
    category: "encontro",
    summary: "Ids das partes do chefe que podem ser atacadas separadamente (as cabe\xE7as da Hidra). Vazia se n\xE3o h\xE1 partes.",
    params: "nenhum",
    returns: "lista de int",
    cost: `${c.sense} tick`,
    example: "heads = get_boss_parts()"
  },
  {
    name: "enter_dungeon",
    signature: "enter_dungeon(Dungeon.Crypt)",
    category: "masmorra",
    summary: "Entra numa masmorra de explora\xE7\xE3o (a posi\xE7\xE3o de produ\xE7\xE3o fica guardada). Crypt e Crystal existem desde o in\xEDcio; Maze exige um labirinto criado com create_maze(). Falha (1 tick) se j\xE1 estiver numa masmorra, em encontro, treino ou ca\xEDdo.",
    params: "masmorra: Dungeon.Crypt, Crystal ou Maze",
    returns: "bool",
    cost: `${CONFIG.costs.enterTraining} ticks`,
    example: "enter_dungeon(Dungeon.Crypt)"
  },
  {
    name: "leave_dungeon",
    signature: "leave_dungeon()",
    category: "masmorra",
    summary: "Abandona a expedi\xE7\xE3o atual. O mapa descoberto e o estado dos mecanismos s\xE3o preservados; ao voltar voc\xEA recome\xE7a na entrada.",
    params: "nenhum",
    returns: "bool",
    cost: `${CONFIG.costs.enterTraining} ticks`,
    example: "leave_dungeon()"
  },
  {
    name: "get_world_type",
    signature: "get_world_type()",
    category: "masmorra",
    summary: "Em que contexto o aventureiro est\xE1: Production (arena de produ\xE7\xE3o), Combat (encontro) ou Dungeon (masmorra).",
    params: "nenhum",
    returns: "WorldType",
    cost: `${c.sense} tick`,
    example: "if get_world_type() == WorldType.Dungeon:\n    print(get_dungeon_id())"
  },
  {
    name: "get_dungeon_id",
    signature: "get_dungeon_id()",
    category: "masmorra",
    summary: 'Id da masmorra atual (por exemplo "crypt" ou "maze"), ou None fora de masmorras.',
    params: "nenhum",
    returns: "texto ou None",
    cost: `${c.sense} tick`,
    example: "id = get_dungeon_id()"
  },
  {
    name: "Dungeon",
    signature: "Dungeon.Crypt | Crystal | Maze",
    category: "constante",
    summary: "Masmorras aceitas por enter_dungeon(): Cripta Abandonada, Cavernas de Cristal e Labirinto Corrompido.",
    params: "-",
    returns: "masmorra",
    cost: "0",
    example: "enter_dungeon(Dungeon.Crystal)"
  },
  {
    name: "WorldType",
    signature: "WorldType.Production | Combat | Dungeon",
    category: "constante",
    summary: "Valores devolvidos por get_world_type().",
    params: "-",
    returns: "tipo",
    cost: "0",
    example: "get_world_type() == WorldType.Production"
  },
  {
    name: "get_visible_tiles",
    signature: "get_visible_tiles()",
    category: "masmorra",
    summary: "Lista de (x, y) das c\xE9lulas que voc\xEA enxerga agora (alcance limitado, paredes bloqueiam). Fora de masmorras devolve lista vazia.",
    params: "nenhum",
    returns: "lista de tuplas",
    cost: `${c.sense} tick`,
    example: "cells = get_visible_tiles()"
  },
  {
    name: "is_visible",
    signature: "is_visible(x, y)",
    category: "masmorra",
    summary: "True se a c\xE9lula est\xE1 dentro da sua vis\xE3o neste instante.",
    params: "x, y inteiros",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "is_visible(3, 4)"
  },
  {
    name: "is_discovered",
    signature: "is_discovered(x, y)",
    category: "masmorra",
    summary: "True se a c\xE9lula j\xE1 foi vista alguma vez (mem\xF3ria do mapa). C\xE9lulas nunca vistas devolvem False.",
    params: "x, y inteiros",
    returns: "bool",
    cost: `${c.sense} tick`,
    example: "is_discovered(3, 4)"
  },
  {
    name: "get_move_cost",
    signature: "get_move_cost(dire\xE7\xE3o)",
    category: "masmorra",
    summary: "Custo em ticks de andar nessa dire\xE7\xE3o, ou None se a c\xE9lula \xE9 desconhecida, parede ou est\xE1 bloqueada agora.",
    params: "dire\xE7\xE3o",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "c = get_move_cost(North)"
  },
  {
    name: "get_exit_position",
    signature: "get_exit_position()",
    category: "masmorra",
    summary: "Posi\xE7\xE3o (x, y) da sa\xEDda, mas s\xF3 depois de a c\xE9lula ter sido descoberta; antes disso, None.",
    params: "nenhum",
    returns: "tupla ou None",
    cost: `${c.sense} tick`,
    example: "exit = get_exit_position()"
  },
  {
    name: "get_exploration_progress",
    signature: "get_exploration_progress()",
    category: "masmorra",
    summary: "Porcentagem (0 a 100) das c\xE9lulas alcan\xE7\xE1veis j\xE1 descobertas.",
    params: "nenhum",
    returns: "int",
    cost: `${c.sense} tick`,
    example: "p = get_exploration_progress()"
  },
  {
    name: "get_objects",
    signature: "get_objects()",
    category: "masmorra",
    summary: "Ids dos objetos (portas, chaves, placas, portais, ba\xFAs, espelhos...) em c\xE9lulas j\xE1 descobertas, em ordem crescente.",
    params: "nenhum",
    returns: "lista de int",
    cost: `${c.sense} tick`,
    example: "ids = get_objects()"
  },
  {
    name: "get_object_type",
    signature: "get_object_type(id)",
    category: "masmorra",
    summary: "Tipo do objeto (Object.Door, Key, Plate, Portal, Trap, Rune, Mirror, Emitter, Receiver, Chest, Gate...), ou None se o id \xE9 desconhecido.",
    params: "id de get_objects()",
    returns: "Object ou None",
    cost: `${c.sense} tick`,
    example: "t = get_object_type(ids[0])"
  },
  {
    name: "get_object_position",
    signature: "get_object_position(id)",
    category: "masmorra",
    summary: "Posi\xE7\xE3o (x, y) do objeto, ou None se desconhecido.",
    params: "id de get_objects()",
    returns: "tupla ou None",
    cost: `${c.sense} tick`,
    example: "p = get_object_position(ids[0])"
  },
  {
    name: "get_object_info",
    signature: "get_object_info(id)",
    category: "masmorra",
    summary: "Dicion\xE1rio com o estado do objeto. Se ele est\xE1 fora da vis\xE3o, mostra o \xFAltimo estado que voc\xEA viu (campo visible = False): a informa\xE7\xE3o pode estar desatualizada.",
    params: "id de get_objects()",
    returns: "dict ou None",
    cost: `${c.sense} tick`,
    example: "info = get_object_info(ids[0])"
  },
  {
    name: "Object",
    signature: "Object.Door | Key | Plate | Portal | Trap | Rune | Mirror | Emitter | Receiver | Chest | Gate | Exit | Entry",
    category: "constante",
    summary: "Tipos de objeto devolvidos por get_object_type().",
    params: "-",
    returns: "objeto",
    cost: "0",
    example: "get_object_type(i) == Object.Door"
  },
  {
    name: "interact",
    signature: "interact(id)",
    category: "masmorra",
    summary: "Interage com um objeto adjacente (portal: s\xF3 em cima dele): abre porta (gasta a chave), pega chave, usa portal, gira espelho, ativa runa, recolhe ba\xFA, desarma armadilha inativa (com o conhecimento certo) ou sai pela sa\xEDda. Falha (1 tick) se longe, desconhecido ou imposs\xEDvel.",
    params: "id de get_objects()",
    returns: "bool",
    cost: `${CONFIG.dungeon.interact} ticks`,
    example: "interact(ids[0])"
  },
  {
    name: "get_keys",
    signature: "get_keys()",
    category: "masmorra",
    summary: "Cores das chaves que voc\xEA carrega, em ordem de coleta.",
    params: "nenhum",
    returns: "lista de int",
    cost: `${c.sense} tick`,
    example: "keys = get_keys()"
  },
  {
    name: "get_traps",
    signature: "get_traps()",
    category: "masmorra",
    summary: "Ids das armadilhas conhecidas (em c\xE9lulas descobertas).",
    params: "nenhum",
    returns: "lista de int",
    cost: `${c.sense} tick`,
    example: "traps = get_traps()"
  },
  {
    name: "get_trap_state",
    signature: "get_trap_state(id)",
    category: "masmorra",
    summary: "Estado atual da armadilha se alguma c\xE9lula dela est\xE1 \xE0 vista (TrapState.Idle, Warning ou Active); None se voc\xEA n\xE3o a enxerga agora.",
    params: "id de armadilha",
    returns: "TrapState ou None",
    cost: `${c.sense} tick`,
    example: "s = get_trap_state(traps[0])"
  },
  {
    name: "get_trap_next_activation",
    signature: "get_trap_next_activation(id)",
    category: "masmorra",
    summary: "Tick em que a armadilha ativa de novo, ou None se n\xE3o for peri\xF3dica, estiver desarmada ou fora da vis\xE3o.",
    params: "id de armadilha",
    returns: "int ou None",
    cost: `${c.sense} tick`,
    example: "t = get_trap_next_activation(traps[0])"
  },
  {
    name: "get_trap_cells",
    signature: "get_trap_cells(id)",
    category: "masmorra",
    summary: "C\xE9lulas atingidas pela armadilha (lista de tuplas), se vis\xEDvel.",
    params: "id de armadilha",
    returns: "lista ou None",
    cost: `${c.sense} tick`,
    example: "cells = get_trap_cells(traps[0])"
  },
  {
    name: "TrapState",
    signature: "TrapState.Idle | Warning | Active",
    category: "constante",
    summary: "Estados devolvidos por get_trap_state(): inativa, aviso (a ativa\xE7\xE3o est\xE1 prestes a ocorrer) e ativa.",
    params: "-",
    returns: "estado",
    cost: "0",
    example: "get_trap_state(t) == TrapState.Active"
  },
  {
    name: "create_maze",
    signature: "create_maze(tamanho)",
    category: "masmorra",
    summary: "Gasta ess\xEAncia corrompida para criar o Labirinto Corrompido (lado em c\xE9lulas de corredor: 5 e 7 com Cria\xE7\xE3o de labirintos, 9 e 11 com Labirintos grandes, 15 com Labirintos enormes). A semente vem do contador do jogo: salvar e carregar nunca muda o resultado. Falha (1 tick) se j\xE1 houver um labirinto com tesouro por pegar.",
    params: "tamanho: 5, 7, 9, 11 ou 15",
    returns: "bool",
    cost: `60 ticks`,
    example: "create_maze(5)"
  },
  {
    name: "reuse_maze",
    signature: "reuse_maze()",
    category: "masmorra",
    summary: "Gasta ess\xEAncia para reaproveitar o labirinto conclu\xEDdo: o tesouro muda de lugar (determin\xEDstico), o Minotauro volta. Limite de 3 reutiliza\xE7\xF5es; a recompensa de reuso \xE9 menor.",
    params: "nenhum",
    returns: "bool",
    cost: `60 ticks`,
    example: "reuse_maze()"
  },
  {
    name: "min",
    signature: "min(a, b)  /  min(lista)",
    category: "algoritmo",
    summary: "Menor valor entre n\xFAmeros ou de uma lista n\xE3o vazia.",
    params: "n\xFAmeros ou uma lista",
    returns: "n\xFAmero",
    cost: "1 tick + 1 por elemento",
    example: "m = min(3, 7)"
  },
  {
    name: "max",
    signature: "max(a, b)  /  max(lista)",
    category: "algoritmo",
    summary: "Maior valor entre n\xFAmeros ou de uma lista n\xE3o vazia.",
    params: "n\xFAmeros ou uma lista",
    returns: "n\xFAmero",
    cost: "1 tick + 1 por elemento",
    example: "m = max([3, 7, 5])"
  },
  {
    name: "abs",
    signature: "abs(x)",
    category: "algoritmo",
    summary: "Valor absoluto de um n\xFAmero.",
    params: "n\xFAmero",
    returns: "n\xFAmero",
    cost: "1 tick",
    example: "d = abs(3 - 7)"
  },
  {
    name: "sum",
    signature: "sum(lista)",
    category: "algoritmo",
    summary: "Soma dos n\xFAmeros de uma lista.",
    params: "lista de n\xFAmeros",
    returns: "n\xFAmero",
    cost: "1 tick + 1 por elemento",
    example: "t = sum([1, 2, 3])"
  },
  {
    name: "sorted",
    signature: "sorted(lista)",
    category: "algoritmo",
    summary: "Nova lista ordenada (n\xFAmeros entre si, ou textos entre si, ou tuplas); a original n\xE3o muda.",
    params: "lista, tupla, conjunto, dicion\xE1rio",
    returns: "lista",
    cost: "1 tick + 1 por elemento",
    example: "xs = sorted([3, 1, 2])"
  },
  {
    name: "list",
    signature: "list(x)",
    category: "algoritmo",
    summary: "Cria uma lista a partir de lista, tupla, conjunto, intervalo ou dicion\xE1rio.",
    params: "cole\xE7\xE3o",
    returns: "lista",
    cost: "1 tick + 1 por elemento",
    example: "xs = list(range(3))"
  },
  {
    name: "tuple",
    signature: "tuple(x)",
    category: "algoritmo",
    summary: "Cria uma tupla a partir de uma cole\xE7\xE3o; tuplas servem de chave de dicion\xE1rio e de conjunto.",
    params: "cole\xE7\xE3o",
    returns: "tupla",
    cost: "1 tick + 1 por elemento",
    example: "t = tuple([1, 2])"
  },
  {
    name: "str",
    signature: "str(x)",
    category: "algoritmo",
    summary: "Texto de um valor.",
    params: "valor",
    returns: "texto",
    cost: "1 tick",
    example: "s = str(5)"
  }
];
var guildDocs = [
  ["get_self_id", "", "ID do aventureiro atual.", "int", "1", "get_self_id()"],
  ["get_self_name", "", "Nome do aventureiro atual.", "str", "1", "get_self_name()"],
  ["get_adventurers", "", "IDs dos membros da guilda.", "list[int]", "1", "get_adventurers()"],
  [
    "get_adventurer_state",
    "id",
    "Estado p\xFAblico de um aventureiro.",
    "str ou None",
    "1",
    "get_adventurer_state(2)"
  ],
  [
    "get_available_resource",
    "recurso",
    "Saldo livre de reservas.",
    "int",
    "1",
    "get_available_resource(Resource.Gelatin)"
  ],
  [
    "get_reserved_resource",
    "recurso",
    "Saldo comprometido em reservas vigentes.",
    "int",
    "1",
    "get_reserved_resource(Resource.Gelatin)"
  ],
  [
    "reserve_resource",
    "recurso, quantidade, prazo=1000",
    "Reserva material at\xE9 o prazo ou fim da execu\xE7\xE3o.",
    "ID ou None",
    "3",
    "reserve_resource(Resource.Gelatin, 2, 100)"
  ],
  [
    "release_reservation",
    "id",
    "Libera o saldo de uma reserva pr\xF3pria.",
    "bool",
    "2",
    "release_reservation(1)"
  ],
  [
    "get_reservation_state",
    "id",
    "Consulta o estado de uma reserva.",
    "str ou None",
    "1",
    "get_reservation_state(1)"
  ],
  [
    "send_message",
    "id, valor",
    "Entrega uma c\xF3pia ao destinat\xE1rio no pr\xF3ximo tick.",
    "bool",
    "3",
    'send_message(2, "pronto")'
  ],
  [
    "broadcast_message",
    "valor",
    "Entrega a mesma mensagem a todos os outros membros.",
    "bool",
    "2 + destinat\xE1rios",
    'broadcast_message("pronto")'
  ],
  [
    "receive_message",
    "",
    "Retira a pr\xF3xima mensagem dispon\xEDvel.",
    "(id, valor) ou None",
    "2",
    "receive_message()"
  ],
  ["has_message", "", "Indica se h\xE1 mensagem dispon\xEDvel.", "bool", "1", "has_message()"],
  [
    "wait_message",
    "prazo",
    "Espera uma mensagem at\xE9 o prazo em ticks.",
    "(id, valor) ou None",
    "at\xE9 o prazo",
    "wait_message(300)"
  ],
  [
    "shared_get",
    "chave",
    "L\xEA uma c\xF3pia da mem\xF3ria compartilhada.",
    "valor ou None",
    "1",
    'shared_get("produ\xE7\xE3o")'
  ],
  [
    "shared_set",
    "chave, valor",
    "Grava uma c\xF3pia na mem\xF3ria compartilhada.",
    "bool",
    "2",
    'shared_set("produ\xE7\xE3o", 0)'
  ],
  [
    "atomic_add",
    "chave, incremento",
    "Soma um inteiro \xE0 chave em uma \xFAnica opera\xE7\xE3o.",
    "int ou None",
    "2",
    'atomic_add("produ\xE7\xE3o", 1)'
  ],
  [
    "compare_and_set",
    "chave, esperado, novo",
    "Grava se a chave ainda cont\xE9m o valor esperado.",
    "bool",
    "2",
    'compare_and_set("produ\xE7\xE3o", 0, 1)'
  ],
  [
    "acquire_lock",
    "nome, prazo",
    "Tenta adquirir uma permiss\xE3o exclusiva, em ordem de chegada.",
    "bool",
    "2 ou at\xE9 o prazo",
    'acquire_lock("oficina", 150)'
  ],
  ["release_lock", "nome", "Devolve um lock mantido pela execu\xE7\xE3o.", "bool", "2", 'release_lock("oficina")'],
  [
    "acquire_semaphore",
    "nome, prazo, capacidade=2",
    "Tenta adquirir uma permiss\xE3o de um conjunto limitado.",
    "bool",
    "2 ou at\xE9 o prazo",
    'acquire_semaphore("forno", 100, 2)'
  ],
  [
    "release_semaphore",
    "nome",
    "Devolve uma permiss\xE3o ao sem\xE1foro.",
    "bool",
    "2",
    'release_semaphore("forno")'
  ],
  [
    "enqueue_task",
    "fila, valor",
    "Acrescenta uma tarefa ao final da fila.",
    "ID ou None",
    "3",
    'enqueue_task("oficina", "lote")'
  ],
  [
    "claim_task",
    "fila",
    "Reivindica com exclusividade a pr\xF3xima tarefa dispon\xEDvel.",
    "(id, valor, tentativa) ou None",
    "3",
    'claim_task("oficina")'
  ],
  ["complete_task", "id", "Conclui uma tarefa mantida pela execu\xE7\xE3o.", "bool", "3", "complete_task(1)"],
  [
    "fail_task",
    "id",
    "Encerra a tentativa e permite nova reivindica\xE7\xE3o dentro do limite.",
    "bool",
    "3",
    "fail_task(1)"
  ],
  [
    "reserve_tile",
    "x, y, prazo",
    "Reserva o trabalho em uma c\xE9lula de produ\xE7\xE3o.",
    "bool",
    "3",
    "reserve_tile(0, 0, 100)"
  ],
  [
    "release_tile",
    "x, y",
    "Libera uma c\xE9lula de produ\xE7\xE3o reservada pela execu\xE7\xE3o.",
    "bool",
    "2",
    "release_tile(0, 0)"
  ],
  [
    "join_ally_encounter",
    "id",
    "Entra no encontro ativo do l\xEDder, se houver vaga.",
    "bool",
    String(c.enterTraining),
    "join_ally_encounter(1)"
  ],
  ["get_allies", "", "IDs dos aliados no encontro compartilhado.", "list[int]", "1", "get_allies()"],
  ["get_ally_health", "id", "Vida do aliado no mesmo encontro.", "int ou None", "1", "get_ally_health(1)"],
  [
    "get_ally_position",
    "id",
    "Posi\xE7\xE3o do aliado no mesmo encontro.",
    "(x, y) ou None",
    "1",
    "get_ally_position(1)"
  ],
  [
    "heal_ally",
    "id",
    "Lan\xE7a Cura em aliado vivo a at\xE9 duas c\xE9lulas, consumindo mana e a recarga de Cura.",
    "bool",
    "30 ou 1 na falha",
    "heal_ally(1)"
  ]
];
for (const [name, params, summary, returns, cost, example] of guildDocs) {
  API.push({
    name,
    signature: `${name}(${params})`,
    category: "guilda",
    summary,
    params: params || "Nenhum",
    returns,
    cost: `${cost} ticks`,
    example
  });
}
var baseDocs = [
  ["get_base_width", "", "Largura da planta.", "int", 1, ""],
  ["get_base_height", "", "Altura da planta.", "int", 1, ""],
  ["get_facilities", "", "IDs das instala\xE7\xF5es registradas.", "list[int]", 1, ""],
  [
    "can_build",
    "tipo, x, y, girada=False",
    "Confere tecnologia, saldo e ret\xE2ngulo livre.",
    "bool",
    1,
    "Building.Headquarters, 1, 1"
  ],
  [
    "build",
    "tipo, x, y, girada=False",
    "Debita e agenda uma constru\xE7\xE3o.",
    "ID ou None",
    4,
    "Building.Headquarters, 1, 1"
  ],
  ["get_facility_type", "id", "Tipo Building de uma instala\xE7\xE3o.", "Building ou None", 1, "1"],
  [
    "get_facility_level",
    "id",
    "N\xEDvel da instala\xE7\xE3o. Zero identifica obra em andamento.",
    "int ou None",
    1,
    "1"
  ],
  [
    "get_facility_state",
    "id",
    "Estado atual, inclusive espera por insumos, energia ou sa\xEDda.",
    "str ou None",
    1,
    "1"
  ],
  ["can_upgrade_facility", "id", "Verifica saldo, n\xEDvel e disponibilidade da instala\xE7\xE3o.", "bool", 1, "1"],
  ["upgrade_facility", "id", "Debita e inicia melhoria de n\xEDvel.", "bool", 4, "1"],
  [
    "move_facility",
    "id, x, y, girada=False",
    "Move uma instala\xE7\xE3o ociosa para um ret\xE2ngulo dispon\xEDvel.",
    "bool",
    4,
    "2, 3, 2"
  ],
  [
    "dismantle_facility",
    "id",
    "Desmonta uma instala\xE7\xE3o ociosa e recupera parte do custo inicial.",
    "bool",
    4,
    "2"
  ],
  ["expand_base", "", "Expande a planta conforme o n\xEDvel do Quartel e os insumos.", "bool", 4, ""],
  [
    "get_build_cost",
    "tipo",
    "Lista pares de materiais e quantidades da constru\xE7\xE3o.",
    "list[tuple]",
    1,
    "Building.Headquarters"
  ],
  [
    "get_production_queue",
    "instala\xE7\xE3o",
    "IDs de ordens ainda sob responsabilidade da instala\xE7\xE3o.",
    "list[int]",
    1,
    "2"
  ],
  ["get_queue_capacity", "instala\xE7\xE3o", "Capacidade da fila de uma instala\xE7\xE3o.", "int ou None", 1, "2"],
  [
    "can_enqueue_production",
    "instala\xE7\xE3o, receita, quantidade",
    "Verifica vaga, receita, tecnologia e tamanho do lote.",
    "bool",
    1,
    "2, IndustrialRecipe.ConcentratedGel, 4"
  ],
  [
    "enqueue_production",
    "instala\xE7\xE3o, receita, quantidade, prioridade=0",
    "Agenda lote. O saldo \xE9 verificado quando a m\xE1quina come\xE7a.",
    "ID ou None",
    3,
    "2, IndustrialRecipe.ConcentratedGel, 4"
  ],
  ["get_job_state", "ordem", "Estado de uma ordem industrial.", "str ou None", 1, "1"],
  ["get_job_progress", "ordem", "Percentual inteiro de progresso da ordem.", "int ou None", 1, "1"],
  [
    "set_job_priority",
    "ordem, prioridade",
    "Reordena um lote pr\xF3prio que ainda aguarda. Prioridade de \u22129 a 9.",
    "bool",
    2,
    "1, 3"
  ],
  [
    "cancel_job",
    "ordem",
    "Cancela lote pr\xF3prio antes de chegar \xE0 sa\xEDda. Insumos consumidos permanecem debitados.",
    "bool",
    3,
    "1"
  ],
  [
    "collect_production",
    "ordem",
    "Transfere o resultado pronto, se houver capacidade no destino.",
    "bool",
    3,
    "1"
  ],
  [
    "get_industrial_cost",
    "receita",
    "Pares de insumos e quantidades por unidade.",
    "list[tuple]",
    1,
    "IndustrialRecipe.ConcentratedGel"
  ],
  ["get_material_stock", "material", "Saldo compartilhado do intermedi\xE1rio.", "int", 1, "Material.gel"],
  [
    "get_material_capacity",
    "material",
    "Capacidade atual de receber o material refinado.",
    "int",
    1,
    "Material.gel"
  ],
  [
    "set_material_limit",
    "material, limite",
    "Limita estoque do intermedi\xE1rio, com Armaz\xE9m ativo.",
    "bool",
    1,
    "Material.gel, 20"
  ],
  [
    "set_facility_priority",
    "instala\xE7\xE3o, prioridade",
    "Ajusta a ordem de aloca\xE7\xE3o por instala\xE7\xE3o, de \u22129 a 9.",
    "bool",
    2,
    "2, 3"
  ],
  [
    "pause_facility",
    "instala\xE7\xE3o",
    "Impede novas partidas. Lotes em curso concluem normalmente.",
    "bool",
    2,
    "2"
  ],
  ["resume_facility", "instala\xE7\xE3o", "Volta a aceitar partidas de lotes.", "bool", 2, "2"],
  [
    "get_production_rate",
    "recurso",
    "Produ\xE7\xE3o e ticks observados na janela de at\xE9 um minuto.",
    "(unidades, ticks)",
    1,
    "Resource.Bones"
  ],
  [
    "get_consumption_rate",
    "recurso",
    "Consumo e ticks observados na janela de at\xE9 um minuto.",
    "(unidades, ticks)",
    1,
    "Resource.Bones"
  ],
  [
    "get_energy_supply",
    "",
    "Saldo que a ind\xFAstria pode consumir acima do piso e das reservas.",
    "int",
    1,
    ""
  ],
  ["get_energy_demand", "", "Energia nominal das ordens que ainda aguardam partida.", "int", 1, ""],
  [
    "set_industrial_reserve",
    "energia",
    "Define piso de energia da ind\xFAstria com uma Torre ativa.",
    "bool",
    2,
    "20"
  ],
  [
    "set_facility_energy_limit",
    "instala\xE7\xE3o, energia",
    "Define limite de energia por lote na instala\xE7\xE3o.",
    "bool",
    2,
    "2, 10"
  ],
  [
    "research_at",
    "biblioteca, tecnologia",
    "Compra a tecnologia pelas regras da \xE1rvore, usando uma vaga da Biblioteca.",
    "bool",
    "35 ou 1 na falha",
    "2, Technology.Crafting"
  ],
  [
    "train_at",
    "academia, inimigo",
    "Inicia treino real e pago para o pr\xF3prio aventureiro.",
    "bool",
    "35 ou 1 na falha",
    "2, Enemy.Slime"
  ],
  [
    "recover_at",
    "santu\xE1rio",
    "Paga \xE1gua e moedas para recuperar o pr\xF3prio aventureiro fora de combate.",
    "bool",
    "tempo de descanso",
    "2"
  ],
  [
    "prepare_expedition",
    "sala, destino, po\xE7\xF5es",
    "Publica um pedido de expedi\xE7\xE3o que outro aventureiro pode reivindicar.",
    "ID ou None",
    4,
    "2, Dungeon.Crypt, 3"
  ],
  [
    "travel_from_base",
    "portal, destino",
    "Tenta entrar no contexto se cumprir os requisitos legados.",
    "bool",
    "tempo da transi\xE7\xE3o",
    "2, Dungeon.Crypt"
  ],
  [
    "workshop_upgrade",
    "ferreiro, pe\xE7a",
    "Aprimora um equipamento pr\xF3prio usando os custos existentes.",
    "bool",
    "tempo do servi\xE7o",
    "2, 1"
  ],
  [
    "workshop_recycle",
    "ferreiro, pe\xE7a",
    "Recicla equipamento pr\xF3prio pelas regras existentes.",
    "bool",
    "tempo do servi\xE7o",
    "2, 1"
  ],
  [
    "workshop_enchant",
    "oficina, pe\xE7a, encantamento",
    "Encanta a pe\xE7a pr\xF3pria usando o cat\xE1logo e o limite existentes.",
    "bool",
    "tempo do servi\xE7o",
    "2, 1, Enchant.Dynamo"
  ],
  ["get_market_stock", "recurso", "Estoque anunciado dos comerciantes.", "int ou None", 1, "Resource.Bones"],
  [
    "get_buy_price",
    "recurso, quantidade=1",
    "Cota\xE7\xE3o de compra para o lote e o estoque atuais.",
    "int ou None",
    1,
    "Resource.Bones, 4"
  ],
  [
    "get_sell_price",
    "recurso, quantidade=1",
    "Cota\xE7\xE3o de venda para o lote e o estoque atuais.",
    "int ou None",
    1,
    "Resource.Gelatin, 5"
  ],
  [
    "market_buy",
    "recurso, quantidade, m\xE1ximo, or\xE7amento=None",
    "Compra um lote dentro do teto de moedas.",
    "custo ou None",
    4,
    "Resource.Bones, 4, 30"
  ],
  [
    "market_sell",
    "recurso, quantidade, m\xEDnimo",
    "Vende um lote se a receita total atingir o piso.",
    "receita ou None",
    4,
    "Resource.Gelatin, 5, 4"
  ],
  [
    "set_budget",
    "nome, limite",
    "Autoriza um teto de gasto para compras com a Tesouraria.",
    "bool",
    3,
    '"forja", 100'
  ],
  ["get_budget", "nome", "Mostra teto e total gasto do or\xE7amento.", "(limite, gasto) ou None", 1, '"forja"'],
  [
    "reserve_budget",
    "nome, moedas, prazo",
    "Reserva moedas reais para a execu\xE7\xE3o usando a Tesouraria.",
    "ID ou None",
    3,
    '"forja", 20, 100'
  ]
];
for (const [name, params, summary, returns, ticks, args] of baseDocs) {
  API.push({
    name,
    category: "base",
    signature: `${name}(${params})`,
    summary,
    params: params || "nenhum",
    returns,
    cost: typeof ticks === "number" ? `${ticks} ticks` : ticks,
    example: `${name}(${args})`
  });
}
API.push(
  {
    name: "Building",
    signature: "Building.<instala\xE7\xE3o>",
    category: "constante",
    summary: "Tipos de instala\xE7\xE3o aceitos pelos comandos da base.",
    params: "Nome da instala\xE7\xE3o",
    returns: "Building",
    cost: "0 ticks",
    example: "Building.Headquarters"
  },
  {
    name: "IndustrialRecipe",
    signature: "IndustrialRecipe.<receita>",
    category: "constante",
    summary: "Receitas executadas nas instala\xE7\xF5es industriais.",
    params: "Nome da receita",
    returns: "IndustrialRecipe",
    cost: "0 ticks",
    example: "IndustrialRecipe.ConcentratedGel"
  },
  {
    name: "Material",
    signature: "Material.<intermedi\xE1rio>",
    category: "constante",
    summary: "Materiais intermedi\xE1rios produzidos pela ind\xFAstria.",
    params: "Nome do material",
    returns: "Material",
    cost: "0 ticks",
    example: "Material.ConcentratedGel"
  }
);
var ch = CONFIG.challenges;
var challengeDocs = [
  [
    "get_challenges",
    "",
    "Lista (desafio, liberado) para cada minijogo do Sal\xE3o.",
    "list[tuple]",
    c.sense,
    ""
  ],
  [
    "enter_challenge",
    "desafio, dificuldade=Difficulty.Apprentice, nivel=1",
    "Entra numa tentativa nova. Cobra a entrada da dificuldade e aplica o artefato equipado.",
    "bool",
    ch.enter,
    "Challenge.Sokoban, Difficulty.Apprentice, 1"
  ],
  [
    "leave_challenge",
    "",
    "Sai do desafio. Sem vit\xF3ria, a tentativa vira abandono (sem recompensa repet\xEDvel).",
    "bool",
    ch.leave,
    ""
  ],
  ["restart_challenge", "", "Abandona e reabre a mesma configura\xE7\xE3o.", "bool", ch.enter, ""],
  [
    "get_challenge_state",
    "",
    "Estado da tentativa: ChallengeState.Active, Victory, Defeat ou Available fora de um desafio.",
    "ChallengeState",
    c.sense,
    ""
  ],
  [
    "get_challenge_score",
    "",
    "Pontua\xE7\xE3o atual da tentativa (None fora de um desafio).",
    "int | None",
    c.sense,
    ""
  ],
  ["get_challenge_type", "", "Desafio atual (Challenge.*) ou None.", "Challenge | None", c.sense, ""],
  ["get_board_size", "", "Tamanho do tabuleiro como (largura, altura).", "tuple | None", c.sense, ""],
  [
    "get_challenge_record",
    "desafio, dificuldade=Difficulty.Apprentice, nivel=1",
    "Melhor pontua\xE7\xE3o pessoal sem artefato.",
    "int | None",
    c.sense,
    "Challenge.Sokoban"
  ],
  ["get_fragments", "", "Fragmentos de artefato acumulados.", "int", c.sense, ""],
  ["get_scales", "", "Escamas ancestrais acumuladas.", "int", c.sense, ""],
  [
    "craft_artifact",
    "artefato",
    "Forja um artefato pagando moedas, escamas e fragmentos.",
    "bool",
    ch.enter,
    "Artifact.SnakeCrown"
  ],
  ["get_artifacts", "", "Artefatos j\xE1 forjados.", "list[Artifact]", c.sense, ""],
  [
    "equip_artifact",
    "artefato",
    "Equipa um modificador para as pr\xF3ximas tentativas (fora de um desafio).",
    "bool",
    ch.enter,
    "Artifact.InverseMirror"
  ],
  ["unequip_artifact", "", "Remove o modificador equipado.", "bool", c.sense, ""],
  [
    "get_active_artifact",
    "",
    "Artefato ativo na tentativa (ou o equipado, fora dela).",
    "Artifact | None",
    c.sense,
    ""
  ],
  [
    "get_direction_transform",
    "direcao",
    "Dire\xE7\xE3o real em que a ordem ser\xE1 executada, com Espelho do Inverso ou B\xFAssola do Caos.",
    "Direction",
    c.sense,
    "North"
  ],
  ["get_challenge_deadline", "", "Tick limite da Ampulheta Arcana (ou None).", "int | None", c.sense, ""],
  ["get_snake_length", "", "Comprimento da Serpente.", "int", c.sense, ""],
  ["get_snake_head", "", "Posi\xE7\xE3o (x, y) da cabe\xE7a.", "tuple", c.sense, ""],
  ["get_snake_body", "", "Lista de posi\xE7\xF5es do corpo, da cabe\xE7a \xE0 cauda.", "list[tuple]", c.sense, ""],
  ["get_orb_position", "", "Posi\xE7\xE3o do orbe (ou None com o tabuleiro cheio).", "tuple | None", c.sense, ""],
  ["get_snake_direction", "", "Dire\xE7\xE3o do \xFAltimo movimento.", "Direction", c.sense, ""],
  ["get_blocks", "", "Posi\xE7\xF5es dos blocos r\xFAnicos.", "list[tuple]", c.sense, ""],
  ["get_goals", "", "Posi\xE7\xF5es dos destinos.", "list[tuple]", c.sense, ""],
  ["get_keeper_position", "", "Posi\xE7\xE3o do guardi\xE3o.", "tuple", c.sense, ""],
  ["get_board_cell", "x, y", "Conte\xFAdo de uma c\xE9lula da c\xE2mara.", "BoardCell", c.sense, "1, 1"],
  ["get_board", "", "Matriz do po\xE7o: 0 vazio, 1 ocupado (linha 0 no topo).", "list[list[int]]", c.sense, ""],
  ["get_current_piece", "", "Pe\xE7a em queda.", "Piece", c.sense, ""],
  ["get_next_piece", "", "Pr\xF3xima pe\xE7a (None quando a pr\xE9via est\xE1 desligada).", "Piece | None", c.sense, ""],
  ["get_piece_position", "", "Canto (x, y) da caixa da pe\xE7a.", "tuple", c.sense, ""],
  ["get_piece_rotation", "", "Rota\xE7\xE3o atual (0 a 3).", "int", c.sense, ""],
  ["get_piece_cells", "", "C\xE9lulas ocupadas pela pe\xE7a em queda.", "list[tuple]", c.sense, ""],
  [
    "get_piece_shape",
    "peca, rotacao=0",
    "C\xE9lulas relativas de uma pe\xE7a numa rota\xE7\xE3o.",
    "list[tuple]",
    c.sense,
    "Piece.T, 1"
  ],
  ["get_lines_cleared", "", "Linhas completas at\xE9 agora.", "int", c.sense, ""],
  ["rotate_piece", "", "Gira a pe\xE7a no sentido hor\xE1rio (falha sem espa\xE7o).", "bool", ch.action, ""],
  ["move_piece", "direcao", "Move a pe\xE7a para East, West ou South.", "bool", ch.action, "West"],
  ["drop_piece", "", "Solta a pe\xE7a at\xE9 o fundo e a fixa.", "int", ch.action, ""],
  ["get_rune_count", "", "Total de runas do campo.", "int", c.sense, ""],
  ["is_deducible", "", "Se o campo deste n\xEDvel garante solu\xE7\xE3o sem chute.", "bool", c.sense, ""],
  ["get_cell_state", "x, y", "Estado vis\xEDvel de uma c\xE9lula.", "CellState", c.sense, "0, 0"],
  [
    "get_adjacent_count",
    "x, y",
    "Runas vizinhas de uma c\xE9lula revelada (None se oculta).",
    "int | None",
    c.sense,
    "0, 0"
  ],
  [
    "reveal_tile",
    "x, y",
    "Revela a c\xE9lula. Devolve o n\xFAmero de vizinhas ou -1 se era runa.",
    "int",
    ch.action,
    "2, 2"
  ],
  ["flag_tile", "x, y", "Marca a c\xE9lula como suspeita.", "bool", c.sense, "0, 1"],
  ["unflag_tile", "x, y", "Remove a marca.", "bool", c.sense, "0, 1"],
  ["get_mirrors", "", "IDs dos espelhos gir\xE1veis.", "list[int]", c.sense, ""],
  ["get_mirror_position", "id", "Posi\xE7\xE3o de um espelho.", "tuple", c.sense, "1"],
  ["get_mirror_orientation", "id", '"/" ou "\\\\".', "str", c.sense, "1"],
  ["get_resonance_links", "id", "Espelhos girados junto (Orbe da Resson\xE2ncia).", "list[int]", c.sense, "1"],
  ["get_emitters", "", "Emissores como (x, y, dire\xE7\xE3o, cor).", "list[tuple]", c.sense, ""],
  ["get_receivers", "", "IDs dos receptores.", "list[int]", c.sense, ""],
  ["get_receiver_position", "id", "Posi\xE7\xE3o de um receptor.", "tuple", c.sense, "1"],
  ["get_receiver_color", "id", "Cor exigida pelo receptor.", "str", c.sense, "1"],
  ["get_receiver_state", "id", "Se o receptor est\xE1 aceso com a cor certa.", "bool", c.sense, "1"],
  ["get_obstacles", "", "Posi\xE7\xF5es bloqueadas.", "list[tuple]", c.sense, ""],
  ["get_splitters", "", "Posi\xE7\xF5es dos divisores de feixe.", "list[tuple]", c.sense, ""],
  ["get_filters", "", "Filtros como (x, y, cor).", "list[tuple]", c.sense, ""],
  ["rotate_mirror", "id", "Alterna a orienta\xE7\xE3o do espelho (e dos ressonantes).", "bool", ch.action, "1"],
  ["start_siege", "", "Inicia a primeira onda do cerco.", "bool", ch.action, ""],
  ["is_siege_started", "", "Indica se o cerco j\xE1 foi iniciado.", "bool", c.sense, ""],
  ["get_wave", "", "Ondas j\xE1 iniciadas.", "int", c.sense, ""],
  ["get_wave_count", "", "Total de ondas.", "int", c.sense, ""],
  ["get_fortress_health", "", "Vida da fortaleza.", "int", c.sense, ""],
  ["get_siege_gold", "", "Ouro do cerco (separado das moedas da campanha).", "int", c.sense, ""],
  ["get_path", "", "Caminho dos invasores, da entrada \xE0 fortaleza.", "list[tuple]", c.sense, ""],
  ["get_invaders", "", "IDs dos invasores vivos.", "list[int]", c.sense, ""],
  ["get_invader_health", "id", "Vida de um invasor.", "int | None", c.sense, "1"],
  ["get_invader_kind", "id", 'Tipo do invasor: "grunt", "armored" ou "swift".', "str | None", c.sense, "1"],
  ["get_invader_position", "id", "Posi\xE7\xE3o atual.", "tuple | None", c.sense, "1"],
  ["get_invader_distance", "id", "C\xE9lulas restantes at\xE9 a fortaleza.", "int | None", c.sense, "1"],
  ["get_towers", "", "IDs das torres constru\xEDdas.", "list[int]", c.sense, ""],
  ["get_tower_info", "id", "(tipo, x, y, n\xEDvel, alvo).", "tuple | None", c.sense, "1"],
  ["get_tower_cost", "tipo", "Custo em ouro do cerco.", "int", c.sense, "Tower.Physical"],
  [
    "build_tower",
    "tipo, x, y",
    "Constr\xF3i uma torre fora do caminho. Devolve o id (ou None).",
    "int | None",
    ch.action,
    "Tower.Physical, 2, 1"
  ],
  ["upgrade_tower", "id", "Melhora a torre (at\xE9 o n\xEDvel 3).", "bool", ch.action, "1"],
  [
    "set_tower_target",
    "id, regra",
    'Alvo: "first", "last", "strong" ou "weak".',
    "bool",
    c.sense,
    '1, "strong"'
  ],
  ["get_inputs", "", "IDs das entradas.", "list[int]", c.sense, ""],
  ["get_outputs", "", "IDs das sa\xEDdas.", "list[int]", c.sense, ""],
  ["get_allowed_components", "", "Portas permitidas neste problema.", "list[Component]", c.sense, ""],
  ["get_component_limit", "", "M\xE1ximo de portas.", "int", c.sense, ""],
  [
    "place_component",
    "porta, x=0, y=0",
    "Coloca uma porta e devolve o id.",
    "int",
    ch.action,
    "Component.Not"
  ],
  [
    "connect_components",
    "origem, destino, entrada=0",
    "Liga a sa\xEDda de um n\xF3 a uma entrada de outro.",
    "bool",
    ch.action,
    "1, 3"
  ],
  ["set_input", "id, valor", "Define uma entrada para simular.", "bool", c.sense, "1, True"],
  ["simulate_circuit", "", "Avalia o circuito com as entradas atuais.", "bool", ch.action, ""],
  ["get_output", "id", "Valor de uma sa\xEDda ap\xF3s a simula\xE7\xE3o.", "bool | None", c.sense, "3"],
  [
    "submit_circuit",
    "",
    "Confere a tabela-verdade inteira: (resolvido, linhas erradas).",
    "tuple",
    ch.action,
    ""
  ],
  ["get_puzzle_size", "", "Lado da grade (4 ou 9).", "int", c.sense, ""],
  ["get_puzzle_cell", "x, y", "Valor da c\xE9lula (0 = vazia).", "int", c.sense, "0, 0"],
  ["is_fixed_cell", "x, y", "Se a c\xE9lula \xE9 uma pista fixa.", "bool", c.sense, "0, 0"],
  [
    "set_puzzle_cell",
    "x, y, valor",
    "Escreve um valor. N\xE3o diz se est\xE1 certo: s\xF3 a grade completa e v\xE1lida vence.",
    "bool",
    ch.action,
    "0, 0, 1"
  ],
  ["clear_puzzle_cell", "x, y", "Apaga uma c\xE9lula n\xE3o fixa.", "bool", ch.action, "0, 0"],
  [
    "get_chess_board",
    "",
    "8 textos, um por fileira (\xEDndice 0 = fileira 1). Mai\xFAsculas s\xE3o brancas.",
    "list[str]",
    c.sense,
    ""
  ],
  ["get_piece", "x, y", 'Pe\xE7a na casa ("K", "q"...) ou None.', "str | None", c.sense, "4, 0"],
  ["get_legal_moves", "", "Lances legais das brancas como ((x, y), (x, y)).", "list[tuple]", c.sense, ""],
  ["get_chess_turn", "", '"w" ou "b".', "str", c.sense, ""],
  ["is_in_check", "", "Se o lado a jogar est\xE1 em xeque.", "bool", c.sense, ""],
  ["get_moves_left", "", "Lances restantes para dar mate.", "int", c.sense, ""],
  ["get_last_opponent_move", "", "\xDAltimo lance do advers\xE1rio.", "tuple | None", c.sense, ""],
  ["get_chess_result", "", "Resultado em texto.", "str", c.sense, ""],
  [
    "play_chess_move",
    'origem, destino, promocao="Q"',
    "Joga um lance; o advers\xE1rio responde em seguida.",
    "bool",
    ch.action,
    "(0, 0), (0, 7)"
  ],
  ["get_cell", "x, y", "Se a c\xE9lula est\xE1 viva.", "bool", c.sense, "1, 1"],
  [
    "set_cell",
    "x, y, viva",
    "Muda a c\xE9lula (s\xF3 na gera\xE7\xE3o 0, dentro do or\xE7amento).",
    "bool",
    ch.action,
    "1, 1, True"
  ],
  ["get_generation", "", "Gera\xE7\xE3o atual.", "int", c.sense, ""],
  ["get_population", "", "C\xE9lulas vivas.", "int", c.sense, ""],
  ["get_edit_budget", "", "Edi\xE7\xF5es restantes.", "int", c.sense, ""],
  ["get_life_goal", "", "Objetivo do n\xEDvel em texto.", "str", c.sense, ""],
  ["get_fractal_order", "", "Ordem do tapete (Fragmento Fractal) ou 0.", "int", c.sense, ""],
  ["get_automaton_rule", "", "(nascimento, sobreviv\xEAncia).", "tuple", c.sense, ""],
  ["advance_generation", "", "Avan\xE7a uma gera\xE7\xE3o (atualiza\xE7\xE3o simult\xE2nea).", "int", ch.action, ""]
];
for (const [name, params, summary, returns, ticks, args] of challengeDocs)
  API.push({
    name,
    category: "desafio",
    signature: `${name}(${params})`,
    summary,
    params: params || "nenhum",
    returns,
    cost: `${ticks} ticks`,
    example: `${name}(${args})`
  });
for (const [name, summary, example] of [
  ["Challenge", "Desafios do Sal\xE3o.", "Challenge.Sokoban"],
  ["Difficulty", "Apprentice, Expert ou Master.", "Difficulty.Expert"],
  ["ChallengeState", "Estados de uma tentativa.", "ChallengeState.Victory"],
  ["Artifact", "Artefatos forj\xE1veis.", "Artifact.Hourglass"],
  ["BoardCell", "Conte\xFAdo de uma c\xE9lula da C\xE2mara dos Guardi\xF5es.", "BoardCell.Wall"],
  ["CellState", "Estado vis\xEDvel no Campo de Runas.", "CellState.Hidden"],
  ["Piece", "Tetramin\xF3s.", "Piece.T"],
  ["Tower", "Torres do Cerco.", "Tower.Frost"],
  ["Component", "Portas l\xF3gicas.", "Component.Nand"]
])
  API.push({
    name,
    signature: `${name}.<nome>`,
    category: "constante",
    summary,
    params: "Nome",
    returns: name,
    cost: "0 ticks",
    example
  });
for (const [name, summary, returns] of [
  ["enter_abyss", "Abre a primeira expedi\xE7\xE3o ap\xF3s o Portal das Tr\xEAs Marcas.", "bool"],
  ["get_abyss_depth", "Profundidade atual da expedi\xE7\xE3o.", "int ou None"],
  ["get_abyss_modifiers", "Modificadores p\xFAblicos do andar.", "lista de textos"],
  ["get_abyss_objective", "Objetivo p\xFAblico do andar.", "texto ou None"],
  ["get_extraction_state", "Estado da expedi\xE7\xE3o. O checkpoint permite extrair.", "texto ou None"],
  ["can_descend", "Indica se o pr\xF3ximo andar pode abrir.", "bool"],
  ["descend", "Abre o pr\xF3ximo andar a partir do checkpoint.", "bool"],
  ["extract", "Credita o tesouro pendente e encerra a tentativa.", "bool"],
  ["enter_boss_rush", "Inicia a sequ\xEAncia de chefes do Portal.", "bool"],
  ["enter_arcane_arena", "Enfrenta advers\xE1rios locais no Portal.", "bool"],
  ["continue_endgame", "Abre o pr\xF3ximo encontro ap\xF3s o checkpoint.", "bool"],
  ["get_endgame_stage", "Consulta a etapa atual da tentativa.", "int ou None"],
  ["get_endgame_supplies_left", "Consulta as doses dispon\xEDveis para a equipe.", "int ou None"],
  ["get_active_events", "Consulta os identificadores de eventos presentes.", "lista de int"],
  ["get_event_type", "Identifica um evento ativo pelo ID.", "texto ou None"],
  ["get_event_duration", "Calcula os ticks restantes de um evento ativo.", "int ou None"],
  ["get_event_modifiers", "Mostra os efeitos p\xFAblicos de um evento ativo.", "lista ou None"],
  ["forecast_event", "Prev\xEA um evento agendado quando a Antecipa\xE7\xE3o est\xE1 equipada.", "tupla ou None"]
])
  API.push({
    name,
    signature: name + (name.startsWith("enter_") ? "(difficulty)" : name.startsWith("get_event_") ? "(id)" : "()"),
    category: "masmorra",
    summary,
    returns,
    params: name.startsWith("enter_") ? "classic, endurance ou master, opcional" : name.startsWith("get_event_") ? "ID do evento" : "nenhum",
    cost: name.startsWith("enter_") || ["descend", "extract", "continue_endgame"].includes(name) ? `${c.enterTraining} ticks em caso de sucesso` : `${c.sense} tick`,
    example: name + "()"
  });
for (const [name, signature, summary, params, returns, cost] of [
  [
    "has_tech",
    "has_tech(id)",
    "Diz se a campanha j\xE1 possui o conhecimento.",
    "id do conhecimento, texto",
    "bool",
    "1 tick"
  ],
  [
    "can_learn_tech",
    "can_learn_tech(id)",
    "Diz se o conhecimento pode ser comprado agora (pr\xE9-requisitos, n\xEDvel e custo).",
    "id do conhecimento, texto",
    "bool",
    "1 tick"
  ],
  [
    "learn_tech",
    "learn_tech(id)",
    "O l\xEDder compra um conhecimento pelo pre\xE7o normal da \xE1rvore.",
    "id do conhecimento, texto",
    "bool",
    "10 ticks"
  ],
  [
    "recruit_adventurer",
    "recruit_adventurer(nome)",
    "O l\xEDder recruta o pr\xF3ximo aventureiro, pagando o custo normal e respeitando a capacidade.",
    "nome, texto",
    "bool",
    "50 ticks"
  ],
  [
    "get_registered_scripts",
    "get_registered_scripts()",
    "Lista os scripts registrados que podem ser atribu\xEDdos (no G\xEAnesis, os do manifesto).",
    "nenhum",
    "lista de textos",
    "1 tick"
  ],
  [
    "run_registered",
    "run_registered(id, script)",
    "O l\xEDder reinicia outro aventureiro com um script registrado. Exige 100 ticks entre partidas do mesmo aventureiro.",
    "id do aventureiro (2 a 32), id do script",
    "bool",
    "10 ticks"
  ],
  [
    "get_script_state",
    "get_script_state(id)",
    "Estado da execu\xE7\xE3o de um aventureiro: IDLE, RUNNING, PAUSED, COMPLETED ou ERROR.",
    "id do aventureiro",
    "texto ou None",
    "1 tick"
  ],
  [
    "stop_adventurer",
    "stop_adventurer(id)",
    "O l\xEDder interrompe o script de outro aventureiro.",
    "id do aventureiro (2 a 32)",
    "bool",
    "5 ticks"
  ]
])
  API.push({
    name,
    signature,
    category: "guilda",
    summary,
    params,
    returns,
    cost,
    example: {
      has_tech: 'has_tech("collect")',
      can_learn_tech: 'can_learn_tech("for_range")',
      learn_tech: 'learn_tech("for_range")',
      recruit_adventurer: 'recruit_adventurer("Bia")',
      run_registered: 'run_registered(2, "coleta")',
      get_script_state: "get_script_state(2)",
      stop_adventurer: "stop_adventurer(2)"
    }[name] ?? signature
  });

// packages/engine/src/objectives.ts
var emptyStats = () => ({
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
  dunLastRun: null
});
var parity = (key2) => {
  const [x, y] = key2.split(",").map(Number);
  return ((x ?? 0) + (y ?? 0)) % 2;
};
var GUILD_OBJECTIVES = {
  guild_recruit: {
    title: "Primeiro recruta",
    description: "Recrute o segundo aventureiro.",
    hint: "Companhia",
    reward: 10
  },
  guild_parallel: {
    title: "Dois scripts, um rel\xF3gio",
    description: "Execute instru\xE7\xF5es de dois aventureiros no mesmo tick.",
    hint: "Executar guilda",
    reward: 5
  },
  guild_send: {
    title: "Recado enviado",
    description: "Envie uma mensagem a outro aventureiro.",
    hint: "send_message()",
    reward: 5
  },
  guild_receive: {
    title: "Recado entregue",
    description: "Receba uma mensagem de outro aventureiro.",
    hint: "receive_message()",
    reward: 5
  },
  guild_reserved: {
    title: "Estoque comprometido",
    description: "Reserve material para uma execu\xE7\xE3o.",
    hint: "reserve_resource()",
    reward: 5
  },
  guild_atomic: {
    title: "Contador da guilda",
    description: "Atualize um contador em uma opera\xE7\xE3o at\xF4mica.",
    hint: "atomic_add()",
    reward: 5
  },
  guild_lock: {
    title: "Acesso exclusivo",
    description: "Adquira um lock.",
    hint: "acquire_lock()",
    reward: 5
  },
  guild_semaphore: {
    title: "Vagas controladas",
    description: "Adquira uma permiss\xE3o de um sem\xE1foro.",
    hint: "acquire_semaphore()",
    reward: 5
  },
  guild_task: {
    title: "Trabalho entregue",
    description: "Conclua uma tarefa reivindicada.",
    hint: "complete_task()",
    reward: 5
  },
  guild_retry: {
    title: "Trabalho recuperado",
    description: "Conclua uma tarefa ap\xF3s uma tentativa anterior.",
    hint: "claim_task()",
    reward: 5
  },
  guild_expeditions: {
    title: "Duas expedi\xE7\xF5es",
    description: "Mantenha aventureiros em duas masmorras simultaneamente.",
    hint: "enter_dungeon()",
    reward: 10
  },
  guild_encounter: {
    title: "Aliado em combate",
    description: "Entre no encontro de outro aventureiro.",
    hint: "join_ally_encounter()",
    reward: 5
  },
  guild_victory: {
    title: "Vit\xF3ria em equipe",
    description: "Ven\xE7a um encontro com um aliado ativo.",
    hint: "join_ally_encounter()",
    reward: 10
  },
  guild_16: {
    title: "Ordem de dezesseis",
    description: "Recrute dezesseis aventureiros contando o l\xEDder.",
    hint: "Ordem Arcana",
    reward: 20
  },
  guild_32: {
    title: "Grande Guilda ativa",
    description: "Coloque os 32 aventureiros em execu\xE7\xE3o.",
    hint: "Executar guilda",
    reward: 30
  }
};
var DEV_OBJECTIVES = {
  dev_first_break: {
    title: "Primeira parada",
    description: "Pare a execu\xE7\xE3o num breakpoint e inspecione as vari\xE1veis.",
    hint: "Depurador",
    reward: 0
  },
  dev_step: {
    title: "Passo a passo",
    description: "Use Entrar, Pular ou Sair para avan\xE7ar uma instru\xE7\xE3o por vez.",
    hint: "Depurador",
    reward: 0
  },
  dev_profile: {
    title: "Onde vai o tempo",
    description: "Termine uma execu\xE7\xE3o com o profiler ligado.",
    hint: "Profiler",
    reward: 0
  }
};
var ENDGAME_OBJECTIVES = {
  endgame_portal: {
    title: "Portal das Tr\xEAs Marcas",
    description: "Ven\xE7a os tr\xEAs chefes, conclua uma expedi\xE7\xE3o e abra o Portal.",
    hint: "Campanha",
    reward: 0
  },
  endgame_extract: {
    title: "Primeira extra\xE7\xE3o",
    description: "Extraia recompensas do Abismo Infinito.",
    hint: "extract()",
    reward: 15
  },
  endgame_depth5: {
    title: "Quinto andar",
    description: "Conclua o andar 5 do Abismo numa mesma tentativa.",
    hint: "descend()",
    reward: 25
  },
  endgame_elite: {
    title: "Elite derrotada",
    description: "Ven\xE7a um andar de elite do Abismo.",
    hint: "Elites",
    reward: 30
  },
  endgame_arena: {
    title: "Campe\xE3o da Arena",
    description: "Ven\xE7a uma sequ\xEAncia da Arena Arcana.",
    hint: "enter_arcane_arena()",
    reward: 20
  },
  endgame_rush: {
    title: "Sequ\xEAncia de chefes",
    description: "Ven\xE7a uma sequ\xEAncia completa do Boss Rush.",
    hint: "enter_boss_rush()",
    reward: 25
  },
  endgame_event: {
    title: "Adapta\xE7\xE3o",
    description: "Cumpra a meta de um evento din\xE2mico.",
    hint: "get_active_events()",
    reward: 10
  },
  endgame_relic: {
    title: "Colecionador",
    description: "Compre uma rel\xEDquia de endgame.",
    hint: "Rel\xEDquias",
    reward: 0
  },
  endgame_genesis: {
    title: "Origem automatizada",
    description: "Seja aprovado em qualquer modalidade do Projeto G\xEAnesis.",
    hint: "Projeto G\xEAnesis",
    reward: 0
  }
};
var BASE_OBJECTIVES = {
  base_first_building: {
    title: "Primeira obra",
    description: "Conclua uma instala\xE7\xE3o na base.",
    hint: "build()",
    reward: 15
  },
  base_expanded: {
    title: "Nova planta",
    description: "Amplie os limites de constru\xE7\xE3o.",
    hint: "expand_base()",
    reward: 10
  },
  base_completed_work: {
    title: "Primeiro lote",
    description: "Produza um lote industrial e recolha a sa\xEDda.",
    hint: "collect_production()",
    reward: 10
  },
  base_batch_five: {
    title: "Produ\xE7\xE3o em lote",
    description: "Recolha cinco unidades de uma \xFAnica ordem.",
    hint: "enqueue_production()",
    reward: 10
  },
  base_refined: {
    title: "Material intermedi\xE1rio",
    description: "Recolha a produ\xE7\xE3o de uma etapa de refino.",
    hint: "IndustrialRecipe.ConcentratedGel",
    reward: 10
  },
  base_three_stages: {
    title: "Tr\xEAs etapas",
    description: "Recolha cristal refinado ap\xF3s as etapas de gel e liga.",
    hint: "IndustrialRecipe.RefinedCrystal",
    reward: 15
  },
  base_unblocked_output: {
    title: "Sa\xEDda liberada",
    description: "Fa\xE7a um lote avan\xE7ar depois de ficar bloqueado na sa\xEDda.",
    hint: "collect_production()",
    reward: 10
  },
  base_energy_used: {
    title: "Linha energizada",
    description: "Pague energia para come\xE7ar um lote.",
    hint: "get_energy_supply()",
    reward: 10
  },
  base_potions: {
    title: "Botica abastecida",
    description: "Recolha consum\xEDveis produzidos por uma instala\xE7\xE3o.",
    hint: "Alquimista",
    reward: 8
  },
  base_gear: {
    title: "Pe\xE7a de oficina",
    description: "Recolha um equipamento produzido pelo Ferreiro.",
    hint: "IndustrialRecipe.BoneSword",
    reward: 10
  },
  base_training: {
    title: "Prepara\xE7\xE3o supervisionada",
    description: "Inicie um treino pela Academia.",
    hint: "train_at()",
    reward: 8
  },
  base_expedition: {
    title: "Roteiro de expedi\xE7\xE3o",
    description: "Publique uma expedi\xE7\xE3o pela sala de planejamento.",
    hint: "prepare_expedition()",
    reward: 8
  },
  base_market_buy: {
    title: "Compra planejada",
    description: "Compre um lote no Mercado com limite de pre\xE7o.",
    hint: "market_buy()",
    reward: 4
  },
  base_market_sell: {
    title: "Escoamento",
    description: "Venda excedentes aos comerciantes locais.",
    hint: "market_sell()",
    reward: 4
  }
};
var OBJECTIVES = [
  {
    id: "first_decision",
    title: "Primeira decis\xE3o",
    description: "Consulte um sensor e ataque s\xF3 quando houver inimigo: pelo menos 1 ataque v\xE1lido, nenhum ataque no vazio.",
    hint: "if + enemy_nearby()",
    reward: 5,
    check: (s2) => s2.senses >= 1 && s2.validAttacks >= 1 && s2.invalidAttacks === 0
  },
  {
    id: "explorer",
    title: "Explorador",
    description: "Visite as 4 c\xE9lulas da arena 2\xD72 em uma \xFAnica execu\xE7\xE3o.",
    hint: "move() em sequ\xEAncia",
    reward: 10,
    check: (s2) => s2.arena >= 2 && s2.visited.length >= 4
  },
  {
    id: "patrol3",
    title: "Patrulha 3\xD73",
    description: "Em uma execu\xE7\xE3o, derrote um slime em cada uma das 9 c\xE9lulas da arena 3\xD73.",
    hint: "for + move() + attack()",
    reward: 30,
    check: (s2) => s2.arena >= 3 && new Set(s2.killedAt).size >= 9
  },
  {
    id: "modular",
    title: "Modulariza\xE7\xE3o",
    description: "Use fun\xE7\xF5es suas: pelo menos 3 chamadas a fun\xE7\xF5es definidas por voc\xEA, com ataques e movimentos reais.",
    hint: "def + chamadas",
    reward: 40,
    check: (s2) => s2.userCalls >= 3 && s2.validAttacks >= 1 && s2.moves >= 1
  },
  {
    id: "chessboard",
    title: "Tabuleiro de xadrez",
    description: "Na arena 3\xD73, derrote slimes somente nas casas onde (x + y) % 2 == 0 \u2014 pelo menos 5 \u2014 sem derrotar nenhum nas outras.",
    hint: "operador % e posi\xE7\xE3o",
    reward: 60,
    check: (s2) => s2.arena >= 3 && s2.killedAt.length >= 5 && s2.killedAt.every((k) => parity(k) === 0) && s2.visited.length >= 6
  },
  {
    id: "record",
    title: "Registro de posi\xE7\xF5es",
    description: "Guarde 4 ou mais posi\xE7\xF5es (x, y) distintas em uma cole\xE7\xE3o enquanto explora.",
    hint: "set ou list de tuplas",
    reward: 80,
    check: (s2) => s2.storedPositions >= 4 && s2.visited.length >= 4
  },
  {
    id: "ritual",
    title: "Primeiro ritual",
    description: "Invoque e derrote um esqueleto.",
    hint: "summon(Enemy.Skeleton) e attack()",
    reward: 40,
    check: (s2) => (s2.monsterKills["Skeleton"] ?? 0) >= 1
  },
  {
    id: "smart_formation",
    title: "Forma\xE7\xE3o inteligente",
    description: "Tenha 3 ou mais esqueletos ao mesmo tempo sem nenhum par cardinalmente adjacente.",
    hint: "coordenadas e m\xF3dulo",
    reward: 60,
    check: (s2) => s2.isolatedSkeletons >= 3
  },
  {
    id: "production_chain",
    title: "Cadeia de produ\xE7\xE3o",
    description: "Colete cristais produzidos com materiais de slimes e esqueletos.",
    hint: "gelatina, ossos, c\xEDrculo m\xE1gico",
    reward: 90,
    check: (s2) => s2.crystalsCollected >= 3
  },
  {
    id: "colossus",
    title: "Colosso",
    description: "Derrote um Golem de Fus\xE3o de pelo menos 2\xD72.",
    hint: "quadrado completo de golens",
    reward: 120,
    check: (s2) => s2.maxFusionDefeated >= 2
  },
  {
    id: "recovery",
    title: "Recupera\xE7\xE3o de falhas",
    description: "Substitua um golem defeituoso e conclua uma fus\xE3o de pelo menos 2\xD72 na mesma execu\xE7\xE3o.",
    hint: "get_enemy_state() e clear_tile()",
    reward: 150,
    check: (s2) => s2.replacedFailed >= 1 && s2.maxFusionDefeated >= 2
  },
  {
    id: "energy_priority",
    title: "Prioridade energ\xE9tica",
    description: "Obtenha 2 b\xF4nus de energia seguidos derrotando sempre o elemental mais intenso.",
    hint: "measure() e busca pelo m\xE1ximo",
    reward: 150,
    check: (s2) => s2.maxEnergyStreak >= 2
  },
  {
    id: "order_chaos",
    title: "Ordem no caos",
    description: "Ordene uma arena de Guardi\xF5es R\xFAnicos e ative uma rea\xE7\xE3o em cadeia.",
    hint: "swap() e compara\xE7\xF5es",
    reward: 200,
    check: (s2) => s2.chainReactions >= 1
  },
  {
    id: "resonance",
    title: "Resson\xE2ncia",
    description: "Receba uma recompensa multiplicada por uma sinergia.",
    hint: "get_synergy() e tuplas",
    reward: 150,
    check: (s2) => s2.resonanceBonuses >= 1
  },
  {
    id: "sustainable_energy",
    title: "Energia sustent\xE1vel",
    description: "Execute 20 a\xE7\xF5es energizadas e termine a execu\xE7\xE3o tendo produzido pelo menos tanta energia quanto gastou.",
    hint: "set_energy_mode() e Elementais de Energia",
    reward: 250,
    check: (s2) => s2.energizedActions >= 20 && s2.energyGained >= s2.energySpent
  },
  {
    id: "smart_reserve",
    title: "Reserva inteligente",
    description: "Execute 10 a\xE7\xF5es energizadas com o modo de reserva ligado e uma reserva maior que zero.",
    hint: "set_energy_reserve()",
    reward: 150,
    check: (s2) => s2.reserveActions >= 10
  },
  {
    id: "efficient_spring",
    title: "Fonte eficiente",
    description: "Aplique \xE1gua sagrada 4 vezes sem nunca deixar a reserva transbordar.",
    hint: "get_resource(Resource.HolyWater) e get_capacity()",
    reward: 200,
    check: (s2) => s2.waterApplied >= 4 && s2.waterWasted === 0
  },
  {
    id: "no_waste",
    title: "Sem desperd\xEDcio",
    description: "Fa\xE7a 30 dep\xF3sitos de recursos sem perder nada por excesso de capacidade.",
    hint: "get_capacity() antes de coletar",
    reward: 200,
    check: (s2) => s2.deposits >= 30 && s2.wasteTotal === 0
  },
  {
    id: "alchemist",
    title: "Alquimista",
    description: "Fabrique 6 catalisadores e use pelo menos 2.",
    hint: "craft_catalyst() e use_catalyst()",
    reward: 200,
    check: (s2) => s2.catalystsCrafted >= 6 && s2.catalystsUsed >= 2
  },
  {
    id: "corruption_researcher",
    title: "Pesquisador da corrup\xE7\xE3o",
    description: "Derrote uma criatura corrompida e receba ess\xEAncia.",
    hint: "get_corruption() e is_corrupted()",
    reward: 250,
    check: (s2) => s2.corruptedKills >= 1
  },
  {
    id: "balanced_economy",
    title: "Economia equilibrada",
    description: "Produza 5 tipos diferentes de recurso na mesma execu\xE7\xE3o.",
    hint: "invoque criaturas diferentes",
    reward: 200,
    check: (s2) => {
      let n = 0;
      for (const k in s2.produced) if (s2.produced[k] > 0 && ++n >= 5) return true;
      return false;
    }
  },
  {
    id: "auto_research",
    title: "Pesquisa autom\xE1tica",
    description: "Compre um conhecimento pelo c\xF3digo com unlock().",
    hint: "can_unlock() e unlock()",
    reward: 200,
    check: (s2) => s2.codeUnlocks >= 1
  },
  {
    id: "arcane_engineer",
    title: "Engenheiro arcano",
    description: "Use energia, \xE1gua sagrada e catalisador na mesma execu\xE7\xE3o.",
    hint: "combine os tr\xEAs sistemas",
    reward: 300,
    check: (s2) => s2.energizedActions >= 1 && s2.waterApplied >= 1 && s2.catalystsUsed >= 1
  },
  {
    id: "first_gear",
    rpg: true,
    title: "Primeira pe\xE7a",
    description: "Fabrique uma pe\xE7a de equipamento por c\xF3digo e a equipe.",
    hint: "craft() e equip()",
    reward: 60,
    check: (s2) => s2.crafts >= 1 && s2.equips >= 1
  },
  {
    id: "survivor",
    rpg: true,
    title: "Sobrevivente",
    description: "Derrote 5 inimigos no campo de treinamento na mesma execu\xE7\xE3o sem cair nenhuma vez.",
    hint: "enter_training() e is_alive()",
    reward: 80,
    check: (s2) => s2.trainingKills >= 5 && s2.heroDefeats === 0
  },
  {
    id: "medic",
    rpg: true,
    title: "M\xE9dico de campo",
    description: "Lance Cura durante um treino e termine o abate de 3 inimigos sem cair.",
    hint: "can_cast(Skill.Heal)",
    reward: 100,
    check: (s2) => (s2.casts.heal ?? 0) >= 1 && s2.trainingKills >= 3 && s2.heroDefeats === 0
  },
  {
    id: "mana_budget",
    rpg: true,
    title: "Or\xE7amento de mana",
    description: "Lance 6 habilidades na mesma execu\xE7\xE3o sem cair: mana \xE9 um or\xE7amento.",
    hint: "can_cast() antes de cast()",
    reward: 100,
    check: (s2) => s2.skillCasts >= 6 && s2.heroDefeats === 0
  },
  {
    id: "guardian",
    rpg: true,
    title: "Guarda erguida",
    description: "Use Guarda e derrote 2 inimigos de treino sem cair.",
    hint: "Skill.Guard",
    reward: 80,
    check: (s2) => (s2.casts.guard ?? 0) >= 1 && s2.trainingKills >= 2 && s2.heroDefeats === 0
  },
  {
    id: "exploit_weakness",
    rpg: true,
    title: "Ponto fraco",
    description: "D\xEA o golpe final de 2 inimigos com um tipo de dano ao qual eles s\xE3o vulner\xE1veis.",
    hint: "get_enemy_resistance() < 0",
    reward: 120,
    check: (s2) => s2.weaknessKills >= 2
  },
  {
    id: "adaptive_gear",
    rpg: true,
    title: "Equipamento adaptativo",
    description: "Troque de pe\xE7a pelo menos 3 vezes na mesma execu\xE7\xE3o comparando atributos antes.",
    hint: "get_items() e get_item_stat()",
    reward: 120,
    check: (s2) => s2.equips >= 3 && s2.senses >= 3
  },
  {
    id: "improvement",
    rpg: true,
    title: "Aprimoramento",
    description: "Aprimore pe\xE7as por c\xF3digo 2 vezes.",
    hint: "upgrade_item()",
    reward: 120,
    check: (s2) => s2.upgrades >= 2
  },
  {
    id: "recycler",
    rpg: true,
    title: "Reciclador",
    description: "Recicle uma pe\xE7a por c\xF3digo.",
    hint: "recycle_item()",
    reward: 60,
    check: (s2) => s2.recycles >= 1
  },
  {
    id: "sustainable_combat",
    rpg: true,
    title: "Combate sustent\xE1vel",
    description: "Derrote 6 inimigos de treino usando ao menos uma habilidade e uma po\xE7\xE3o, sem cair e sem desperdi\xE7ar uma tentativa de uso.",
    hint: "can_cast() e can_use_item()",
    reward: 200,
    check: (s2) => s2.trainingKills >= 6 && s2.skillCasts >= 1 && s2.potionsUsed >= 1 && s2.heroDefeats === 0
  },
  // ---- implementação 06: combate espacial, monstros inteligentes e chefes (as 33 anteriores seguem intactas) ----
  {
    id: "first_encounter",
    rpg: true,
    title: "Primeiro encontro",
    description: "Ven\xE7a a Escaramu\xE7a entrando por c\xF3digo e saindo vivo.",
    hint: "enter_encounter(Encounter.Skirmish)",
    reward: 120,
    check: (s2) => s2.encWins.includes("skirmish")
  },
  {
    id: "target_priority",
    rpg: true,
    title: "Prioridade de alvos",
    description: "Derrote 5 inimigos em encontros escolhendo o alvo por id.",
    hint: "get_enemies() e attack(id)",
    reward: 140,
    check: (s2) => s2.foeKills >= 5 && s2.invalidAttacks <= 3
  },
  {
    id: "read_the_telegraph",
    rpg: true,
    title: "Leitura do golpe",
    description: "Evite 3 ataques anunciados na mesma execu\xE7\xE3o, saindo da \xE1rea ou esquivando.",
    hint: "get_incoming_attacks(), get_attack_cells(), dodge()",
    reward: 160,
    check: (s2) => s2.avoided >= 3
  },
  {
    id: "thief_catcher",
    rpg: true,
    title: "Pega-ladr\xE3o",
    description: "Ven\xE7a o Ataque Goblin sem perder nenhuma moeda.",
    hint: "priorize o Goblin Ladr\xE3o",
    reward: 160,
    check: (s2) => s2.encWins.includes("goblin_raid") && s2.stolen === 0
  },
  {
    id: "pack_breaker",
    rpg: true,
    title: "Quebra-matilha",
    description: "Ven\xE7a a Matilha sem cair.",
    hint: "posicione-se para que s\xF3 um lobo alcance voc\xEA",
    reward: 200,
    check: (s2) => s2.encWins.includes("wolf_pack") && s2.heroDefeats === 0
  },
  {
    id: "shape_reader",
    rpg: true,
    title: "Leitor de formas",
    description: "Ven\xE7a o Camale\xE3o Arcano depois de ele mudar de forma pelo menos 2 vezes.",
    hint: "get_enemy_resistance(tipo, id)",
    reward: 200,
    check: (s2) => s2.encWins.includes("chameleon_trial") && s2.formChanges >= 2
  },
  {
    id: "mirror_breaker",
    rpg: true,
    title: "Quebra-espelho",
    description: "Fa\xE7a o Espelho Sombrio esquecer a adapta\xE7\xE3o e ven\xE7a o encontro.",
    hint: "get_recent_actions(): varie as a\xE7\xF5es",
    reward: 220,
    check: (s2) => s2.encWins.includes("mirror_hall") && s2.adaptBroken >= 1
  },
  {
    id: "vaccinated",
    rpg: true,
    title: "Vacinado",
    description: "Cure o veneno da Aranha com um Ant\xEDdoto e ven\xE7a o ninho.",
    hint: "has_effect(Effect.Poisoned) e use_item(Item.Antidote)",
    reward: 200,
    check: (s2) => s2.encWins.includes("spider_nest") && s2.cures >= 1
  },
  {
    id: "slime_regicide",
    rpg: true,
    title: "Regicida de gosma",
    description: "Derrote o Rei dos Slimes.",
    hint: "get_boss_phase() e get_boss_parts()",
    reward: 400,
    check: (s2) => s2.bossWins.includes("slime_king")
  },
  {
    id: "emperor_fall",
    rpg: true,
    title: "Queda do Imperador",
    description: "Derrote o Imperador Esqueleto.",
    hint: "derrote os guardas e ataque quando ele estiver exposto",
    reward: 600,
    check: (s2) => s2.bossWins.includes("skeleton_emperor")
  },
  {
    id: "hydra_slayer",
    rpg: true,
    title: "Matador de hidras",
    description: "Derrote a Hidra Ancestral.",
    hint: "get_boss_parts() e cabe\xE7as sincronizadas",
    reward: 800,
    check: (s2) => s2.bossWins.includes("ancient_hydra")
  },
  {
    id: "no_potions_boss",
    rpg: true,
    title: "Sem po\xE7\xF5es",
    description: "Derrote qualquer chefe sem usar po\xE7\xF5es ou ant\xEDdotos durante o encontro.",
    hint: "dodge() e vida como recurso",
    reward: 500,
    check: (s2) => s2.bossNoPotion.length >= 1
  },
  {
    id: "record_run",
    rpg: true,
    title: "Novo recorde",
    description: "Bata o seu recorde de tempo em algum encontro.",
    hint: "otimize o roteiro e repita",
    reward: 150,
    check: (s2) => s2.records >= 1
  },
  // ---- implementação 07: masmorras e labirintos (resultados, não palavras no código) ----
  {
    id: "dun_half_map",
    title: "Cart\xF3grafo iniciante",
    description: "Descubra metade das c\xE9lulas alcan\xE7\xE1veis de uma masmorra.",
    hint: "is_discovered() e um conjunto de c\xE9lulas visitadas",
    reward: 60,
    dun: true,
    check: (s2) => s2.dunBestPct >= 50
  },
  {
    id: "dun_full_map",
    title: "Mapa completo",
    description: "Descubra todas as c\xE9lulas alcan\xE7\xE1veis de uma masmorra.",
    hint: "DFS com pilha expl\xEDcita e get_exploration_progress()",
    reward: 150,
    dun: true,
    check: (s2) => s2.dunBestPct >= 100
  },
  {
    id: "dun_key_door",
    title: "Chave e fechadura",
    description: "Abra uma porta trancada com a chave correspondente.",
    hint: "get_objects(), interact() e get_keys()",
    reward: 100,
    dun: true,
    check: (s2) => s2.dunKeyDoors >= 1
  },
  {
    id: "dun_runes",
    title: "Circuito de runas",
    description: "Ative um circuito de runas na ordem correta.",
    hint: 'get_object_info(id)["glyph"] e ordena\xE7\xE3o',
    reward: 150,
    dun: true,
    check: (s2) => s2.dunRunes >= 1
  },
  {
    id: "dun_mirrors",
    title: "C\xE2mara dos espelhos",
    description: "Oriente os espelhos at\xE9 o feixe acender o receptor.",
    hint: 'get_object_info(id)["orientation"] e interact()',
    reward: 200,
    dun: true,
    check: (s2) => s2.dunMirrors >= 1
  },
  {
    id: "dun_portal",
    title: "Atalho dimensional",
    description: "Atravesse um portal.",
    hint: "o custo do portal entra no seu planejamento (Dijkstra)",
    reward: 100,
    dun: true,
    check: (s2) => s2.dunPortals >= 1
  },
  {
    id: "dun_plates",
    title: "Peso certo",
    description: "Pise em tr\xEAs placas de press\xE3o numa expedi\xE7\xE3o.",
    hint: "placas alternam port\xF5es: lembre o estado de cada uma",
    reward: 120,
    dun: true,
    check: (s2) => s2.dunPlates >= 3
  },
  {
    id: "dun_chest",
    title: "Primeiro tesouro",
    description: "Recolha um tesouro de masmorra.",
    hint: "interact() ao lado do ba\xFA",
    reward: 150,
    dun: true,
    check: (s2) => s2.dunChests >= 1
  },
  {
    id: "dun_exit",
    title: "Sa\xEDda encontrada",
    description: "Conclua uma masmorra pela sa\xEDda.",
    hint: "get_exit_position() s\xF3 vale depois de descobrir a sa\xEDda",
    reward: 200,
    dun: true,
    check: (s2) => s2.dunClears >= 1
  },
  {
    id: "dun_clean",
    title: "Sem um arranh\xE3o",
    description: "Conclua uma masmorra sem sofrer dano.",
    hint: "get_trap_state() e get_trap_next_activation()",
    reward: 300,
    dun: true,
    check: (s2) => s2.dunLastRun !== null && s2.dunLastRun.damage === 0
  },
  {
    id: "dun_both",
    title: "Duas masmorras",
    description: "Conclua a Cripta e as Cavernas de Cristal.",
    hint: "Dijkstra: custos de terreno e portais",
    reward: 400,
    dun: true,
    check: (s2) => s2.dunKinds.includes("crypt") && s2.dunKinds.includes("crystal")
  },
  {
    id: "maze_first",
    title: "Arquiteto de labirintos",
    description: "Crie um labirinto corrompido.",
    hint: "create_maze(5) e ess\xEAncia corrompida",
    reward: 150,
    dun: true,
    check: (s2) => s2.mazes >= 1
  },
  {
    id: "maze_clear",
    title: "Fora do labirinto",
    description: "Recolha o ouro ancestral e saia de um labirinto.",
    hint: "BFS/DFS e replanejamento quando o caminho muda",
    reward: 400,
    dun: true,
    check: (s2) => s2.dunClears >= 1 && s2.dunKinds.includes("maze")
  },
  {
    id: "minotaur_slayer",
    title: "Matador de minotauros",
    description: "Derrote um Minotauro.",
    hint: "get_enemy_behavior(id) e get_incoming_attacks()",
    reward: 500,
    dun: true,
    check: (s2) => s2.minoKills >= 1
  },
  {
    id: "maze_reuse",
    title: "Reaproveitamento",
    description: "Reutilize um labirinto conclu\xEDdo.",
    hint: "reuse_maze() e cache do mapa",
    reward: 200,
    dun: true,
    check: (s2) => s2.reuses >= 1
  }
];
var CHAL_OBJECTIVES = {
  chal_enter: {
    title: "Sal\xE3o aberto",
    description: "Entre num desafio pelo c\xF3digo.",
    hint: "Sal\xE3o dos Desafios",
    reward: 20
  },
  chal_first_win: {
    title: "Primeira vit\xF3ria",
    description: "Ven\xE7a qualquer desafio.",
    hint: "Sal\xE3o dos Desafios",
    reward: 60
  },
  chal_artifact: {
    title: "Primeiro artefato",
    description: "Forje um artefato.",
    hint: "Artefatos",
    reward: 40
  },
  chal_snake_orb: {
    title: "Primeiro orbe",
    description: "Fa\xE7a a Serpente coletar um orbe.",
    hint: "Coroa da Serpente",
    reward: 30
  },
  chal_snake_8: {
    title: "Serpente longa",
    description: "Chegue a comprimento 8.",
    hint: "Coroa da Serpente",
    reward: 80
  },
  chal_snake_fill: {
    title: "Tabuleiro completo",
    description: "Preencha um tabuleiro inteiro com a Serpente.",
    hint: "Ciclo hamiltoniano",
    reward: 200
  },
  chal_scales: {
    title: "Escamas ancestrais",
    description: "Receba escamas da Serpente.",
    hint: "Coroa da Serpente",
    reward: 20
  },
  chal_use_scales: {
    title: "Escamas em uso",
    description: "Forje um artefato pago com escamas.",
    hint: "Artefatos",
    reward: 40
  },
  chal_sokoban: {
    title: "Guardi\xE3o",
    description: "Resolva uma C\xE2mara dos Guardi\xF5es.",
    hint: "Blocos r\xFAnicos",
    reward: 40
  },
  chal_tetromino: {
    title: "Forjador",
    description: "Ven\xE7a a Forja dos Tetramin\xF3s.",
    hint: "Tetramin\xF3s",
    reward: 60
  },
  chal_lines: {
    title: "Linhas forjadas",
    description: "Complete linhas na Forja dos Tetramin\xF3s.",
    hint: "Tetramin\xF3s",
    reward: 20
  },
  chal_runes: {
    title: "Campo limpo",
    description: "Conclua um Campo de Runas.",
    hint: "Infer\xEAncia",
    reward: 50
  },
  chal_towers: {
    title: "Fortaleza de p\xE9",
    description: "Resista a todas as ondas de um cerco.",
    hint: "Torres",
    reward: 60
  },
  chal_circuit: {
    title: "Circuito v\xE1lido",
    description: "Monte um circuito que confira a tabela-verdade.",
    hint: "Circuitos",
    reward: 40
  },
  chal_circuits: {
    title: "Engenheiro arcano",
    description: "Ven\xE7a um desafio de circuitos.",
    hint: "Circuitos",
    reward: 0
  },
  chal_adder: { title: "Somador", description: "Construa um somador.", hint: "Circuitos", reward: 80 },
  chal_sudoku: {
    title: "Nove runas",
    description: "Resolva um Tabuleiro das Nove Runas.",
    hint: "Restri\xE7\xF5es",
    reward: 50
  },
  chal_chess: {
    title: "Estrategista",
    description: "Ven\xE7a um desafio de xadrez.",
    hint: "Xadrez Arcano",
    reward: 0
  },
  chal_mate1: {
    title: "Mate em um",
    description: "D\xEA xeque-mate num desafio de um lance.",
    hint: "Xadrez Arcano",
    reward: 40
  },
  chal_mate2: {
    title: "Mate em dois",
    description: "D\xEA xeque-mate num desafio de dois ou mais lances.",
    hint: "Minimax",
    reward: 100
  },
  chal_life: {
    title: "Jardineiro",
    description: "Ven\xE7a um desafio de aut\xF4matos.",
    hint: "Aut\xF4matos",
    reward: 40
  },
  chal_oscillator: {
    title: "Oscilador",
    description: "Crie um oscilador celular.",
    hint: "Aut\xF4matos",
    reward: 40
  },
  chal_mirrors: {
    title: "Luz guiada",
    description: "Resolva uma C\xE2mara dos Espelhos.",
    hint: "Espelhos",
    reward: 40
  },
  chal_snake: {
    title: "Serpente vitoriosa",
    description: "Ven\xE7a a Serpente Ancestral.",
    hint: "Coroa da Serpente",
    reward: 0
  },
  chal_modified: {
    title: "Regra modificada",
    description: "Ven\xE7a um desafio com um artefato modificador.",
    hint: "Artefatos",
    reward: 80
  },
  chal_record: {
    title: "Novo recorde",
    description: "Melhore um recorde pessoal.",
    hint: "Recordes",
    reward: 30
  },
  chal_lab_compare: {
    title: "Estrat\xE9gias comparadas",
    description: "Compare duas estrat\xE9gias de desafio no Laborat\xF3rio.",
    hint: "Laborat\xF3rio",
    reward: 0
  }
};

// packages/engine/src/creatures.ts
var RESOURCE_IDS = [
  "coins",
  "jelly",
  "bones",
  "crystals",
  "cores",
  "energy",
  "runes",
  "water",
  "catalyst",
  "essence",
  "ancient"
];
var RESOURCE_ENUM = {
  coins: "Coins",
  jelly: "Gelatin",
  bones: "Bones",
  crystals: "Crystals",
  cores: "Cores",
  energy: "Energy",
  runes: "Runes",
  water: "HolyWater",
  catalyst: "Catalyst",
  essence: "Essence",
  ancient: "AncientGold"
};
var RESOURCE_NAMES = {
  coins: "Moedas",
  jelly: "Gelatina",
  bones: "Ossos",
  crystals: "Cristais",
  cores: "N\xFAcleos de pedra",
  energy: "Energia arcana",
  runes: "Runas ancestrais",
  water: "\xC1gua sagrada",
  catalyst: "Catalisador arcano",
  essence: "Ess\xEAncia corrompida",
  ancient: "Ouro ancestral"
};
var emptyStock = () => ({
  coins: 0,
  jelly: 0,
  bones: 0,
  crystals: 0,
  cores: 0,
  energy: 0,
  runes: 0,
  water: 0,
  catalyst: 0,
  essence: 0,
  ancient: 0
});
var ENEMY_IDS = [
  "Slime",
  "Skeleton",
  "CrystalElemental",
  "Golem",
  "EnergyElemental",
  "RuneGuardian"
];
var STATE_NAME = {
  MATERIALIZING: "Materializing",
  READY: "Ready",
  FAILED: "Failed",
  DEFEATED: "Defeated",
  FUSION_MEMBER: "FusionMember"
};
var E = CONFIG.enemies;
var ENEMIES = [
  {
    id: "Slime",
    name: "Slime",
    description: "Gosma verde que reaparece sozinha. Fonte gratuita e recuper\xE1vel de gelatina.",
    family: "Gosmas",
    maxHealth: CONFIG.slime.hp,
    materializationTicks: 0,
    summonCost: {},
    rewards: { coins: 1, jelly: 1 },
    xp: CONFIG.rewards.xp,
    requiresCircle: false,
    behaviorId: "slime",
    concept: "Loops e sensores",
    color: 4906624
  },
  {
    id: "Skeleton",
    name: "Esqueleto",
    description: "Esqueletos vizinhos compartilham energia necrom\xE2ntica e ficam mais resistentes.",
    family: "Mortos-vivos",
    maxHealth: E.skeleton.hp,
    materializationTicks: E.skeleton.materialization,
    summonCost: { jelly: 2 },
    rewards: { bones: 3, coins: 2 },
    xp: 6,
    requiredTechnology: "skeleton",
    requiresCircle: false,
    behaviorId: "adjacency",
    concept: "Coordenadas, m\xF3dulo e planejamento espacial",
    color: 15196364
  },
  {
    id: "CrystalElemental",
    name: "Elemental de Cristal",
    description: "Exige um c\xEDrculo m\xE1gico e materiais de outras criaturas. Pode ter uma resson\xE2ncia.",
    family: "Elementais",
    maxHealth: E.crystal.hp,
    materializationTicks: E.crystal.materialization,
    summonCost: { jelly: 3, bones: 2 },
    rewards: { crystals: 3, coins: 3 },
    xp: 10,
    requiredTechnology: "crystal",
    requiresCircle: true,
    behaviorId: "plain",
    concept: "Depend\xEAncias, estoque e condicionais",
    color: 9141247
  },
  {
    id: "Golem",
    name: "Golem de Fus\xE3o",
    description: "Golens podem falhar ao materializar. Um quadrado completo de golens se funde em um colosso.",
    family: "Construtos",
    maxHealth: E.golem.hp,
    materializationTicks: E.golem.materialization,
    summonCost: { jelly: 2, crystals: 1 },
    rewards: { cores: 1, coins: 2 },
    xp: 8,
    requiredTechnology: "golem",
    requiresCircle: true,
    behaviorId: "fusion",
    concept: "Matrizes, valida\xE7\xE3o e recupera\xE7\xE3o de falhas",
    color: 10129280
  },
  {
    id: "EnergyElemental",
    name: "Elemental de Energia",
    description: "Cada um tem uma intensidade arcana. Derrotar o mais intenso primeiro rende b\xF4nus.",
    family: "Elementais",
    maxHealth: E.energy.hp,
    materializationTicks: E.energy.materialization,
    summonCost: { jelly: 2, crystals: 2 },
    rewards: { coins: 4 },
    xp: 10,
    requiredTechnology: "energy",
    requiresCircle: true,
    behaviorId: "intensity",
    concept: "Busca pelo m\xE1ximo, listas e prioridades",
    color: 16498468
  },
  {
    id: "RuneGuardian",
    name: "Guardi\xE3o R\xFAnico",
    description: "Cada guardi\xE3o carrega uma runa de 0 a 9. Um tabuleiro ordenado dispara uma rea\xE7\xE3o em cadeia.",
    family: "Construtos",
    maxHealth: E.rune.hp,
    materializationTicks: E.rune.materialization,
    summonCost: { jelly: 2, crystals: 2 },
    rewards: { runes: 1, coins: 1 },
    xp: 10,
    requiredTechnology: "rune",
    requiresCircle: true,
    behaviorId: "sorting",
    concept: "Ordena\xE7\xE3o bidimensional e trocas",
    color: 7153881
  }
];
var byId = new Map(ENEMIES.map((e2) => [e2.id, e2]));
var enemyDef = (id) => byId.get(id);
var isEnemyId = (id) => byId.has(id);
var fusionCores = (n) => n * n * n;
var runeMultiplier = (size) => E.rune.multipliers[Math.min(size, E.rune.multipliers.length - 1)] ?? 1;

// packages/engine/src/hero.ts
var STAT_DEFS = [
  { id: "maxHealth", name: "MaxHealth", label: "Vida m\xE1xima", ratio: false },
  { id: "maxMana", name: "MaxMana", label: "Mana m\xE1xima", ratio: false },
  { id: "attack", name: "Attack", label: "Ataque f\xEDsico", ratio: false },
  { id: "magic", name: "MagicPower", label: "Poder m\xE1gico", ratio: false },
  { id: "defense", name: "Defense", label: "Defesa f\xEDsica", ratio: false },
  { id: "magicDefense", name: "MagicDefense", label: "Defesa m\xE1gica", ratio: false },
  { id: "healthRegen", name: "HealthRegen", label: "Regenera\xE7\xE3o de vida (por 1000 ticks)", ratio: false },
  { id: "manaRegen", name: "ManaRegen", label: "Regenera\xE7\xE3o de mana (por 1000 ticks)", ratio: false },
  { id: "critChance", name: "CritChance", label: "Chance cr\xEDtica", ratio: true },
  { id: "critMultiplier", name: "CritMultiplier", label: "Multiplicador cr\xEDtico", ratio: true },
  { id: "fireRes", name: "FireResistance", label: "Resist\xEAncia ao fogo", ratio: true },
  { id: "iceRes", name: "IceResistance", label: "Resist\xEAncia ao gelo", ratio: true },
  { id: "lightningRes", name: "LightningResistance", label: "Resist\xEAncia el\xE9trica", ratio: true },
  { id: "arcaneRes", name: "ArcaneResistance", label: "Resist\xEAncia arcana", ratio: true }
];
var STAT_NAMES = STAT_DEFS.map((s2) => s2.name);
var statByName = (name) => STAT_DEFS.find((s2) => s2.name === name);
var clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
function computeStats(level, mods = {}) {
  const H = CONFIG.hero;
  const n = clamp(level - 1, 0, H.levelCap);
  const m2 = (k) => mods[k] ?? 0;
  const raw = {
    maxHealth: H.health + H.healthPerLevel * n + m2("maxHealth"),
    maxMana: H.mana + H.manaPerLevel * n + m2("maxMana"),
    attack: H.attack + H.attackPerLevel * n + m2("attack"),
    magic: H.magic + H.magicPerLevel * n + m2("magic"),
    defense: H.defensePerLevel * n + m2("defense"),
    magicDefense: H.magicDefensePerLevel * n + m2("magicDefense"),
    healthRegen: H.healthRegen + m2("healthRegen"),
    manaRegen: H.manaRegen + m2("manaRegen"),
    critChance: m2("critChance"),
    critMultiplier: H.critMultiplier + m2("critMultiplier"),
    fireRes: m2("fireRes"),
    iceRes: m2("iceRes"),
    lightningRes: m2("lightningRes"),
    arcaneRes: m2("arcaneRes")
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
    critMultiplier: clamp(raw.critMultiplier, 1e3, L.critMultiplier),
    fireRes: clamp(raw.fireRes, L.minResist, L.maxResist),
    iceRes: clamp(raw.iceRes, L.minResist, L.maxResist),
    lightningRes: clamp(raw.lightningRes, L.minResist, L.maxResist),
    arcaneRes: clamp(raw.arcaneRes, L.minResist, L.maxResist)
  };
}
function newHero(level, tick2) {
  const st = computeStats(level);
  return { hp: st.maxHealth, mana: st.maxMana, hpAcc: 0, manaAcc: 0, clock: tick2, downUntil: 0 };
}
function syncHero(h, tick2, st) {
  const dt = tick2 - h.clock;
  if (dt <= 0) return;
  h.clock = tick2;
  if (h.hp > 0 && h.hp < st.maxHealth) {
    const total = h.hpAcc + st.healthRegen * dt;
    h.hp = Math.min(st.maxHealth, h.hp + Math.floor(total / 1e3));
    h.hpAcc = h.hp >= st.maxHealth ? 0 : total % 1e3;
  } else h.hpAcc = 0;
  if (h.mana < st.maxMana) {
    const total = h.manaAcc + st.manaRegen * dt;
    h.mana = Math.min(st.maxMana, h.mana + Math.floor(total / 1e3));
    h.manaAcc = h.mana >= st.maxMana ? 0 : total % 1e3;
  } else h.manaAcc = 0;
  if (h.hp > st.maxHealth) h.hp = st.maxHealth;
  if (h.mana > st.maxMana) h.mana = st.maxMana;
}
function heroAt(h, tick2, level, mods = {}) {
  const copy = { ...h };
  syncHero(copy, tick2, computeStats(level, mods));
  return copy;
}

// packages/engine/src/rng.ts
function nextRandom(state) {
  const s2 = state + 1831565813 >>> 0;
  let t2 = s2;
  t2 = Math.imul(t2 ^ t2 >>> 15, t2 | 1);
  t2 ^= t2 + Math.imul(t2 ^ t2 >>> 7, t2 | 61);
  return [((t2 ^ t2 >>> 14) >>> 0) / 4294967296, s2];
}

// packages/engine/src/combat.ts
var DAMAGE_TYPES = ["physical", "arcane", "fire", "ice", "lightning"];
var DAMAGE_ENUM = {
  physical: "Physical",
  arcane: "Arcane",
  fire: "Fire",
  ice: "Ice",
  lightning: "Lightning"
};
var damageFromEnum = (name) => DAMAGE_TYPES.find((t2) => DAMAGE_ENUM[t2] === name);
var MIN_RESIST = -1e3;
function mitigate(raw, defense, resist) {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  if (resist >= 1e3) return 0;
  const r = Math.max(MIN_RESIST, resist);
  const d = Math.max(0, defense);
  return Math.max(1, Math.floor(raw * 100 * (1e3 - r) / ((100 + d) * 1e3)));
}
var withCrit = (raw, multiplier) => Math.floor(raw * multiplier / 1e3);
function rollCrit(chance, rng) {
  if (chance <= 0) return { crit: false, rng };
  const [r, next] = nextRandom(rng);
  return { crit: r * 1e3 < chance, rng: next };
}

// packages/engine/src/equipment.ts
var SLOTS = [
  { id: "weapon", name: "Weapon", label: "Arma" },
  { id: "offhand", name: "Offhand", label: "M\xE3o secund\xE1ria" },
  { id: "helm", name: "Helm", label: "Elmo" },
  { id: "armor", name: "Armor", label: "Armadura" },
  { id: "boots", name: "Boots", label: "Botas" },
  { id: "ring", name: "Ring", label: "Anel" },
  { id: "amulet", name: "Amulet", label: "Amuleto" }
];
var SLOT_IDS = SLOTS.map((s2) => s2.id);
var slotByName = (n) => SLOTS.find((s2) => s2.name === n);
var emptySpecial = () => ({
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
  minoGuard: 0
});
var g = (d) => d;
var GEAR = [
  g({
    id: "apprentice_sword",
    constant: "ApprenticeSword",
    name: "Espada do Aprendiz",
    description: "A l\xE2mina simples com que todo aventureiro come\xE7a. Com ela o ataque total \xE9 10.",
    slot: "weapon",
    rarity: "common",
    minLevel: 1,
    stats: { attack: 6 },
    origin: "Inicial",
    glyph: "sword"
  }),
  g({
    id: "bone_sword",
    constant: "BoneSword",
    name: "Espada de Osso",
    description: "L\xE2mina leve de ossos de esqueleto. Tamb\xE9m ajuda a limpar a arena de produ\xE7\xE3o.",
    slot: "weapon",
    rarity: "uncommon",
    minLevel: 2,
    stats: { attack: 9 },
    special: { prodDamage: 1 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "sword"
  }),
  g({
    id: "crystal_blade",
    constant: "CrystalBlade",
    name: "L\xE2mina de Cristal",
    description: "Cristal afiado que amplifica a magia: ataque f\xEDsico moderado e muito poder m\xE1gico.",
    slot: "weapon",
    rarity: "rare",
    minLevel: 4,
    stats: { attack: 7, magic: 8, arcaneRes: 100 },
    special: { prodDamage: 2 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "blade"
  }),
  g({
    id: "vampiric_sword",
    constant: "VampiricSword",
    name: "Espada Vamp\xEDrica",
    description: "Cada inimigo de treino derrotado devolve 4 de vida.",
    slot: "weapon",
    rarity: "rare",
    minLevel: 5,
    stats: { attack: 8 },
    special: { lifesteal: 4 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "sword"
  }),
  g({
    id: "arcane_staff",
    constant: "ArcaneStaff",
    name: "Cajado Arcano",
    description: "Duas m\xE3os: pouco ataque f\xEDsico, muito poder m\xE1gico. N\xE3o combina com escudo.",
    slot: "weapon",
    rarity: "uncommon",
    minLevel: 3,
    twoHanded: true,
    stats: { attack: 2, magic: 14, maxMana: 10 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "staff"
  }),
  g({
    id: "runic_shield",
    constant: "RunicShield",
    name: "Escudo R\xFAnico",
    description: "Runas gravadas absorvem parte dos golpes f\xEDsicos.",
    slot: "offhand",
    rarity: "uncommon",
    minLevel: 3,
    stats: { defense: 8 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "shield"
  }),
  g({
    id: "reflective_shield",
    constant: "ReflectiveShield",
    name: "Escudo Reflexivo",
    description: "Devolve 20% do dano recebido ao inimigo de treino (m\xEDnimo 1).",
    slot: "offhand",
    rarity: "rare",
    minLevel: 6,
    stats: { defense: 4 },
    special: { reflect: 200 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "shield"
  }),
  g({
    id: "stone_helm",
    constant: "StoneHelm",
    name: "Elmo de Pedra",
    description: "Pesado e confi\xE1vel: defesa e um pouco de vida.",
    slot: "helm",
    rarity: "common",
    minLevel: 1,
    stats: { defense: 3, maxHealth: 8 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "helm"
  }),
  g({
    id: "watcher_helm",
    constant: "WatcherHelm",
    name: "Elmo do Vigia",
    description: "Protege a mente: defesa m\xE1gica e vida extra.",
    slot: "helm",
    rarity: "uncommon",
    minLevel: 3,
    stats: { magicDefense: 5, maxHealth: 14 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "helm"
  }),
  g({
    id: "bone_armor",
    constant: "BoneArmor",
    name: "Armadura de Osso",
    description: "Placas de osso: boa defesa f\xEDsica.",
    slot: "armor",
    rarity: "uncommon",
    minLevel: 2,
    stats: { defense: 9, maxHealth: 10 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "armor"
  }),
  g({
    id: "crystal_armor",
    constant: "CrystalArmor",
    name: "Armadura Cristalina",
    description: "Cristais refratam a magia: defesa m\xE1gica e resist\xEAncia arcana.",
    slot: "armor",
    rarity: "rare",
    minLevel: 5,
    stats: { magicDefense: 10, arcaneRes: 200, defense: 3 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "armor"
  }),
  g({
    id: "traveler_boots",
    constant: "TravelerBoots",
    name: "Botas do Viajante",
    description: "Movimento 20% mais r\xE1pido (m\xEDnimo de 1 tick).",
    slot: "boots",
    rarity: "uncommon",
    minLevel: 2,
    stats: {},
    special: { moveCut: 200 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "boots"
  }),
  g({
    id: "arcane_boots",
    constant: "ArcaneBoots",
    name: "Botas Arcanas",
    description: "Limpar a c\xE9lula e trocar guardi\xF5es 25% mais r\xE1pido.",
    slot: "boots",
    rarity: "rare",
    minLevel: 4,
    stats: { maxMana: 5 },
    special: { tileCut: 250 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "boots"
  }),
  g({
    id: "energy_ring",
    constant: "EnergyRing",
    name: "Anel da Energia",
    description: "Reduz o consumo de energia arcana em 10 pontos percentuais (o piso de 60% continua valendo).",
    slot: "ring",
    rarity: "rare",
    minLevel: 4,
    stats: {},
    special: { energyEff: 100 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "ring"
  }),
  g({
    id: "mana_ring",
    constant: "ManaRing",
    name: "Anel da Mana",
    description: "Aumenta a mana m\xE1xima e a regenera\xE7\xE3o de mana.",
    slot: "ring",
    rarity: "uncommon",
    minLevel: 2,
    stats: { maxMana: 15, manaRegen: 4 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "ring"
  }),
  g({
    id: "regen_ring",
    constant: "RegenRing",
    name: "Anel de Regenera\xE7\xE3o",
    description: "Dobra aproximadamente a regenera\xE7\xE3o de vida inicial.",
    slot: "ring",
    rarity: "uncommon",
    minLevel: 3,
    stats: { healthRegen: 6 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "ring"
  }),
  g({
    id: "summon_amulet",
    constant: "SummonAmulet",
    name: "Amuleto da Invoca\xE7\xE3o",
    description: "Invocar leva 15% menos tempo.",
    slot: "amulet",
    rarity: "rare",
    minLevel: 4,
    stats: {},
    special: { summonCut: 150 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "amulet"
  }),
  g({
    id: "efficiency_amulet",
    constant: "EfficiencyAmulet",
    name: "Amuleto da Efici\xEAncia",
    description: "Coletar leva 20% menos tempo.",
    slot: "amulet",
    rarity: "rare",
    minLevel: 4,
    stats: {},
    special: { collectCut: 200 },
    origin: "Fabrica\xE7\xE3o",
    glyph: "amulet"
  }),
  // ---- lendários: só existem depois da primeira vitória sobre o chefe que libera a receita ----
  g({
    id: "slime_crown",
    constant: "SlimeCrown",
    name: "Coroa do Rei dos Slimes",
    description: "Regenera vida continuamente: vale mais em combates longos do que em rajadas.",
    slot: "helm",
    rarity: "legendary",
    minLevel: 6,
    stats: { maxHealth: 15, defense: 2, healthRegen: 25 },
    origin: "Receita: derrotar o Rei dos Slimes",
    glyph: "helm"
  }),
  g({
    id: "emperor_aegis",
    constant: "EmperorAegis",
    name: "\xC9gide do Imperador",
    description: "Defesa elevada; com menos de 35% de vida, reduz em 25% o dano recebido.",
    slot: "offhand",
    rarity: "legendary",
    minLevel: 8,
    stats: { defense: 5, magicDefense: 3 },
    special: { lowGuard: 250 },
    origin: "Receita: derrotar o Imperador Esqueleto",
    glyph: "shield"
  }),
  g({
    id: "fang_blade",
    constant: "FangBlade",
    name: "L\xE2mina das Tr\xEAs Presas",
    description: "Golpear um alvo diferente do golpe anterior causa 40% de dano extra: recompensa quem alterna alvos.",
    slot: "weapon",
    rarity: "legendary",
    minLevel: 10,
    stats: { attack: 12, critChance: 30 },
    special: { switchBonus: 400 },
    origin: "Receita: derrotar a Hidra Ancestral",
    glyph: "blade"
  }),
  // ---- exploração (implementação 07): origem em masmorras; nenhuma resolve labirintos por si ----
  g({
    id: "arcane_lantern",
    constant: "ArcaneLantern",
    name: "Lanterna Arcana",
    description: "Amplia em 2 c\xE9lulas o alcance da vis\xE3o em masmorras. N\xE3o atravessa paredes.",
    slot: "offhand",
    rarity: "rare",
    minLevel: 4,
    stats: { magicDefense: 1 },
    special: { sight: 2 },
    origin: "Receita: abrir o cofre dos espelhos da Cripta Abandonada",
    glyph: "shield"
  }),
  g({
    id: "explorer_boots",
    constant: "ExplorerBoots",
    name: "Botas do Explorador",
    description: "Reduzem pela metade o custo extra de entulho e \xE1gua rasa.",
    slot: "boots",
    rarity: "rare",
    minLevel: 4,
    stats: {},
    special: { terrCut: 500 },
    origin: "Receita: recolher a rel\xEDquia das Cavernas de Cristal",
    glyph: "boots"
  }),
  g({
    id: "cartographer_amulet",
    constant: "CartographerAmulet",
    name: "Amuleto da Cartografia",
    description: "Amplia em 1 c\xE9lula o alcance da vis\xE3o em masmorras e d\xE1 um pouco de mana.",
    slot: "amulet",
    rarity: "rare",
    minLevel: 5,
    stats: { maxMana: 6 },
    special: { sight: 1 },
    origin: "Fabrica\xE7\xE3o com ouro ancestral",
    glyph: "amulet"
  }),
  g({
    id: "labyrinth_armor",
    constant: "LabyrinthArmor",
    name: "Armadura do Labirinto",
    description: "Reduz em 30% o dano de armadilhas e de lava.",
    slot: "armor",
    rarity: "epic",
    minLevel: 6,
    stats: { defense: 4 },
    special: { trapGuard: 300 },
    origin: "Receita: concluir um labirinto corrompido",
    glyph: "armor"
  }),
  g({
    id: "minotaur_ring",
    constant: "MinotaurRing",
    name: "Anel do Minotauro",
    description: "Reduz em 30% o dano do Minotauro e aumenta a vida m\xE1xima.",
    slot: "ring",
    rarity: "epic",
    minLevel: 6,
    stats: { maxHealth: 12 },
    special: { minoGuard: 300 },
    origin: "Receita: derrotar um Minotauro",
    glyph: "ring"
  })
];
var byId2 = new Map(GEAR.map((d) => [d.id, d]));
var gearDef = (id) => byId2.get(id);
var MAX_ITEMS = 500;
function newInventory() {
  return {
    items: [{ uid: 1, def: "apprentice_sword", level: 0, ench: [] }],
    equipped: { weapon: 1 },
    nextItem: 2
  };
}
var MAX_ENCHANTS = 2;
var MAX_UPGRADE = 5;
var ENCHANTS = [
  {
    id: "power",
    constant: "Power",
    name: "Poder",
    tech: "enchanting",
    stats: { attack: 3, magic: 3 },
    cost: { runes: 4, essence: 1 },
    description: "+3 ataque e +3 magia."
  },
  {
    id: "warding",
    constant: "Warding",
    name: "Prote\xE7\xE3o elemental",
    tech: "enchanting",
    stats: { fireRes: 100, iceRes: 100, lightningRes: 100, arcaneRes: 100 },
    cost: { runes: 6, essence: 2 },
    description: "+10 pontos percentuais de resist\xEAncia a cada elemento."
  },
  {
    id: "vigor",
    constant: "Vigor",
    name: "Regenera\xE7\xE3o",
    tech: "enchanting",
    stats: { healthRegen: 5, manaRegen: 3 },
    cost: { runes: 4, essence: 1 },
    description: "Regenera vida e mana mais r\xE1pido."
  },
  {
    id: "focus",
    constant: "Focus",
    name: "Efici\xEAncia de mana",
    tech: "enchanting",
    special: { manaCut: 150 },
    cost: { runes: 5, essence: 2 },
    description: "Habilidades custam 15% menos mana."
  },
  {
    id: "dynamo",
    constant: "Dynamo",
    name: "Efici\xEAncia energ\xE9tica",
    tech: "enchanting",
    special: { energyEff: 50 },
    cost: { runes: 5, essence: 2 },
    description: "Consome 5 pontos percentuais menos de energia (piso mantido)."
  }
];
var enchantDef = (id) => ENCHANTS.find((e2) => e2.id === id);
var enchantByConstant = (c2) => ENCHANTS.find((e2) => e2.constant === c2);
var upgraded = (base, level) => base + Math.ceil(Math.abs(base) * 12 * level / 100) * Math.sign(base);
function itemStats(inst) {
  const d = gearDef(inst.def);
  if (!d) return {};
  const out2 = {};
  for (const [k, v] of Object.entries(d.stats)) out2[k] = upgraded(v ?? 0, inst.level);
  for (const id of inst.ench)
    for (const [k, v] of Object.entries(enchantDef(id)?.stats ?? {})) out2[k] = (out2[k] ?? 0) + (v ?? 0);
  return out2;
}
function itemSpecial(inst) {
  const out2 = { ...gearDef(inst.def)?.special ?? {} };
  for (const id of inst.ench)
    for (const [k, v] of Object.entries(enchantDef(id)?.special ?? {}))
      out2[k] = (out2[k] ?? 0) + (v ?? 0);
  return out2;
}
function equipmentTotals(inv) {
  const stats = {};
  const special = emptySpecial();
  for (const slot of SLOT_IDS) {
    const uid = inv.equipped[slot];
    const inst = uid === void 0 ? void 0 : inv.items.find((i) => i.uid === uid);
    if (!inst) continue;
    for (const [k, v] of Object.entries(itemStats(inst))) stats[k] = (stats[k] ?? 0) + (v ?? 0);
    for (const [k, v] of Object.entries(itemSpecial(inst))) special[k] += v ?? 0;
  }
  return { stats, special };
}

// packages/engine/src/recipes.ts
var ITEM_COOLDOWN = 100;
var ITEM_USE_TICKS = 15;
var ITEMS = [
  {
    id: "minor_health",
    constant: "MinorHealthPotion",
    name: "Po\xE7\xE3o de Vida Menor",
    description: "Recupera 40 de vida.",
    heal: 40,
    cap: 30
  },
  {
    id: "minor_mana",
    constant: "MinorManaPotion",
    name: "Po\xE7\xE3o de Mana Menor",
    description: "Recupera 15 de mana.",
    mana: 15,
    cap: 30
  },
  {
    id: "greater_health",
    constant: "GreaterHealthPotion",
    name: "Po\xE7\xE3o de Vida Superior",
    description: "Recupera 100 de vida.",
    heal: 100,
    cap: 20
  },
  {
    id: "greater_mana",
    constant: "GreaterManaPotion",
    name: "Po\xE7\xE3o de Mana Superior",
    description: "Recupera 40 de mana.",
    mana: 40,
    cap: 20
  },
  {
    id: "defense_elixir",
    constant: "DefenseElixir",
    name: "Elixir de Defesa",
    description: "+6 de defesa por 600 ticks.",
    effect: { id: "defense_up", power: 6 },
    cap: 10
  },
  {
    id: "strength_elixir",
    constant: "StrengthElixir",
    name: "Elixir de For\xE7a",
    description: "+6 de ataque por 600 ticks.",
    effect: { id: "strength_up", power: 6 },
    cap: 10
  }
];
ITEMS.push({
  id: "antidote",
  constant: "Antidote",
  name: "Ant\xEDdoto",
  description: "Remove o veneno.",
  cure: ["poisoned"],
  cap: 10
});
var itemDef = (id) => ITEMS.find((i) => i.id === id);
var itemByConstant = (c2) => ITEMS.find((i) => i.constant === c2);
var potion = (id, constant, name, cost, ticks) => ({
  id,
  constant,
  name,
  tech: "alchemy",
  cost,
  ticks,
  out: { kind: "item", id },
  maxBatch: 10
});
var gearCost = {
  bone_sword: { jelly: 20, bones: 8 },
  crystal_blade: { jelly: 40, bones: 10, crystals: 8 },
  vampiric_sword: { jelly: 50, bones: 15, cores: 2 },
  arcane_staff: { jelly: 30, bones: 6, crystals: 10 },
  runic_shield: { jelly: 30, bones: 10, runes: 3 },
  reflective_shield: { jelly: 60, bones: 12, runes: 5, crystals: 6 },
  stone_helm: { jelly: 15, bones: 4 },
  watcher_helm: { jelly: 25, bones: 8, crystals: 4 },
  bone_armor: { jelly: 25, bones: 14 },
  crystal_armor: { jelly: 50, bones: 10, crystals: 14 },
  traveler_boots: { jelly: 20, bones: 6 },
  arcane_boots: { jelly: 35, crystals: 8, runes: 2 },
  energy_ring: { jelly: 40, crystals: 8, cores: 2 },
  mana_ring: { jelly: 25, crystals: 6 },
  regen_ring: { jelly: 25, bones: 6, essence: 1 },
  summon_amulet: { jelly: 45, bones: 8, cores: 2, runes: 2 },
  efficiency_amulet: { jelly: 45, crystals: 8, cores: 2 }
};
var RECIPES = [
  potion("minor_health", "MinorHealthPotion", "Po\xE7\xE3o de Vida Menor", { jelly: 4 }, 30),
  potion("minor_mana", "MinorManaPotion", "Po\xE7\xE3o de Mana Menor", { jelly: 3, crystals: 1 }, 30),
  potion(
    "greater_health",
    "GreaterHealthPotion",
    "Po\xE7\xE3o de Vida Superior",
    { jelly: 10, bones: 2, crystals: 1 },
    50
  ),
  potion("greater_mana", "GreaterManaPotion", "Po\xE7\xE3o de Mana Superior", { jelly: 8, crystals: 4 }, 50),
  potion("defense_elixir", "DefenseElixir", "Elixir de Defesa", { jelly: 8, bones: 6 }, 60),
  potion("strength_elixir", "StrengthElixir", "Elixir de For\xE7a", { jelly: 8, bones: 3, crystals: 2 }, 60),
  { ...potion("antidote", "Antidote", "Ant\xEDdoto", { jelly: 5, bones: 2 }, 40), tech: "antidote" },
  ...GEAR.filter((g2) => gearCost[g2.id]).map((g2) => ({
    id: g2.id,
    constant: g2.constant,
    name: g2.name,
    tech: "crafting",
    cost: gearCost[g2.id],
    ticks: 120,
    out: { kind: "gear", def: g2.id },
    maxBatch: 3
  }))
];
var legendary = (id, cost) => {
  const g2 = GEAR.find((x) => x.id === id);
  return {
    id,
    constant: g2.constant,
    name: g2.name,
    tech: "crafting",
    cost,
    ticks: 240,
    out: { kind: "gear", def: id },
    maxBatch: 1,
    unlock: id
  };
};
RECIPES.push(
  legendary("slime_crown", { jelly: 120, crystals: 20, cores: 4 }),
  legendary("emperor_aegis", { bones: 80, crystals: 20, cores: 6, runes: 8 }),
  legendary("fang_blade", { crystals: 40, cores: 10, runes: 12, bones: 40 })
);
var explore = (id, cost, unlock) => {
  const g2 = GEAR.find((x) => x.id === id);
  return {
    id,
    constant: g2.constant,
    name: g2.name,
    tech: "crafting",
    cost,
    ticks: 160,
    out: { kind: "gear", def: id },
    maxBatch: 1,
    ...unlock ? { unlock } : {}
  };
};
RECIPES.push(
  explore("arcane_lantern", { jelly: 40, crystals: 12, runes: 3, ancient: 2 }, "arcane_lantern"),
  explore("explorer_boots", { jelly: 40, bones: 8, crystals: 10, ancient: 2 }, "explorer_boots"),
  explore("cartographer_amulet", { jelly: 50, crystals: 10, runes: 2, ancient: 3 }),
  explore("labyrinth_armor", { bones: 40, crystals: 14, cores: 3, ancient: 6 }, "labyrinth_armor"),
  explore("minotaur_ring", { bones: 20, crystals: 8, cores: 2, ancient: 8 }, "minotaur_ring")
);
var recipeDef = (id) => RECIPES.find((r) => r.id === id);
var recipeByConstant = (c2) => RECIPES.find((r) => r.constant === c2);
var UPGRADE_COST = [
  { jelly: 20, bones: 5 },
  { jelly: 40, bones: 10 },
  { jelly: 60, bones: 10, crystals: 5 },
  { jelly: 90, bones: 15, crystals: 10 },
  { jelly: 130, bones: 20, crystals: 15 }
];
var UPGRADE_TICKS = 80;
var ENCHANT_TICKS = 100;
var RECYCLE_RETURN = 500;
var RECYCLE_UPGRADE_RETURN = 300;
var RECYCLE_TICKS = 60;

// packages/engine/src/skills.ts
var EFFECTS = [
  {
    id: "guard",
    constant: "Guard",
    name: "Guarda",
    target: "hero",
    duration: 150,
    period: 0,
    description: "Reduz o dano recebido em 50% (mil\xE9simos em `power`)."
  },
  {
    id: "fury",
    constant: "Fury",
    name: "F\xFAria",
    target: "hero",
    duration: 300,
    period: 0,
    description: "Soma ataque enquanto durar."
  },
  {
    id: "barrier",
    constant: "Barrier",
    name: "Barreira Arcana",
    target: "hero",
    duration: 400,
    period: 0,
    description: "Absorve dano at\xE9 esgotar os pontos."
  },
  {
    id: "regen",
    constant: "Regeneration",
    name: "Regenera\xE7\xE3o",
    target: "hero",
    duration: 200,
    period: 20,
    description: "Cura um pouco a cada 20 ticks."
  },
  {
    id: "defense_up",
    constant: "DefenseUp",
    name: "Defesa elevada",
    target: "hero",
    duration: 600,
    period: 0,
    description: "Soma defesa enquanto durar."
  },
  {
    id: "strength_up",
    constant: "StrengthUp",
    name: "For\xE7a elevada",
    target: "hero",
    duration: 600,
    period: 0,
    description: "Soma ataque enquanto durar."
  },
  {
    id: "poisoned",
    constant: "Poisoned",
    name: "Envenenado",
    target: "hero",
    duration: 500,
    period: 50,
    description: "Dano peri\xF3dico que ignora a defesa. Um ant\xEDdoto remove."
  },
  {
    id: "burning",
    constant: "Burning",
    name: "Queimadura",
    target: "enemy",
    duration: 100,
    period: 20,
    description: "Dano de fogo peri\xF3dico no inimigo."
  },
  {
    id: "slow",
    constant: "Slow",
    name: "Lentid\xE3o",
    target: "enemy",
    duration: 300,
    period: 0,
    description: "Os ataques do inimigo ficam 50% mais espa\xE7ados."
  },
  {
    id: "vulnerable",
    constant: "Vulnerable",
    name: "Vulnerabilidade",
    target: "enemy",
    duration: 200,
    period: 0,
    description: "Resist\xEAncias do inimigo caem 30 pontos percentuais."
  }
];
var eById = new Map(EFFECTS.map((e2) => [e2.id, e2]));
var effectDef = (id) => eById.get(id);
var effectByConstant = (c2) => EFFECTS.find((e2) => e2.constant === c2);
var newSkills = () => ({ cd: {}, fx: [] });
var s = (d) => d;
var SKILLS = [
  s({
    id: "power_strike",
    constant: "PowerStrike",
    name: "Golpe Poderoso",
    description: "Golpe f\xEDsico com 220% do ataque.",
    tech: "skill_basics",
    mana: 8,
    cooldown: 150,
    ticks: 40,
    damage: { type: "physical", scale: "attack", mult: 2200 },
    needsEnemy: true
  }),
  s({
    id: "guard",
    constant: "Guard",
    name: "Guarda",
    description: "Reduz o dano recebido em 50% por 150 ticks.",
    tech: "skill_basics",
    mana: 6,
    cooldown: 300,
    ticks: 20,
    apply: { effect: "guard", power: 500 },
    needsEnemy: false
  }),
  s({
    id: "arcane_slash",
    constant: "ArcaneSlash",
    name: "Corte Arcano",
    description: "Dano arcano com 240% da magia; deixa o inimigo vulner\xE1vel por 200 ticks.",
    tech: "skill_magic",
    mana: 10,
    cooldown: 150,
    ticks: 40,
    damage: { type: "arcane", scale: "magic", mult: 2400 },
    apply: { effect: "vulnerable", power: 300 },
    needsEnemy: true
  }),
  s({
    id: "fire_burst",
    constant: "FireBurst",
    name: "Impacto de Fogo",
    description: "Dano de fogo (220% da magia) e queimadura.",
    tech: "skill_magic",
    mana: 10,
    cooldown: 200,
    ticks: 40,
    damage: { type: "fire", scale: "magic", mult: 2200 },
    apply: { effect: "burning", power: 3 },
    needsEnemy: true
  }),
  s({
    id: "frost_strike",
    constant: "FrostStrike",
    name: "Golpe Congelante",
    description: "Dano de gelo (200% da magia) e lentid\xE3o.",
    tech: "skill_magic",
    mana: 10,
    cooldown: 200,
    ticks: 40,
    damage: { type: "ice", scale: "magic", mult: 2e3 },
    apply: { effect: "slow", power: 500 },
    needsEnemy: true
  }),
  s({
    id: "shock",
    constant: "Shock",
    name: "Descarga El\xE9trica",
    description: "Dano el\xE9trico (280% da magia).",
    tech: "skill_magic",
    mana: 10,
    cooldown: 160,
    ticks: 40,
    damage: { type: "lightning", scale: "magic", mult: 2800 },
    needsEnemy: true
  }),
  s({
    id: "charge",
    constant: "Charge",
    name: "Investida",
    description: "Avan\xE7a em linha reta (at\xE9 3 c\xE9lulas) at\xE9 ficar ao lado do alvo e o golpeia com 150% do ataque.",
    tech: "charge",
    mana: 8,
    cooldown: 300,
    ticks: 30,
    damage: { type: "physical", scale: "attack", mult: 1500 },
    needsEnemy: true,
    charge: true
  }),
  s({
    id: "heal",
    constant: "Heal",
    name: "Cura",
    description: "Recupera 30 de vida.",
    tech: "skill_support",
    mana: 12,
    cooldown: 250,
    ticks: 30,
    heal: 30,
    needsEnemy: false
  }),
  s({
    id: "fury",
    constant: "Fury",
    name: "F\xFAria",
    description: "Soma 8 de ataque por 300 ticks.",
    tech: "skill_support",
    mana: 8,
    cooldown: 500,
    ticks: 20,
    apply: { effect: "fury", power: 8 },
    needsEnemy: false
  }),
  s({
    id: "arcane_barrier",
    constant: "ArcaneBarrier",
    name: "Barreira Arcana",
    description: "Absorve 25 pontos de dano por 400 ticks.",
    tech: "skill_support",
    mana: 14,
    cooldown: 500,
    ticks: 30,
    apply: { effect: "barrier", power: 25 },
    needsEnemy: false
  })
];
var kById = new Map(SKILLS.map((x) => [x.id, x]));
var skillDef = (id) => kById.get(id);
var skillByConstant = (c2) => SKILLS.find((x) => x.constant === c2);

// packages/engine/src/encounters.ts
var e = (d) => d;
var ENCOUNTERS = [
  e({
    id: "skirmish",
    constant: "Skirmish",
    name: "Escaramu\xE7a",
    description: "Tr\xEAs slimes menores em uma arena 5\xD75. O primeiro problema de sele\xE7\xE3o de alvos.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [
      { type: "slime_small", x: 3, y: 3 },
      { type: "slime_small", x: 4, y: 1 },
      { type: "slime_small", x: 1, y: 4 }
    ],
    tech: "encounters",
    win: "clear",
    concept: "Listas e sele\xE7\xE3o do alvo mais fr\xE1gil",
    first: { resources: { coins: 25 }, xp: 20 }
  }),
  e({
    id: "goblin_raid",
    constant: "GoblinRaid",
    name: "Ladr\xE3o na arena",
    description: "Um Goblin Ladr\xE3o rouba moedas ao acertar e foge quando ferido.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: "goblin", x: 4, y: 4 }],
    tech: "encounters",
    win: "clear",
    concept: "M\xE1quinas de estados e persegui\xE7\xE3o",
    first: { resources: { coins: 25 }, xp: 25 }
  }),
  e({
    id: "shadow_range",
    constant: "ShadowRange",
    name: "Campo de tiro",
    description: "Um Arqueiro Sombrio mant\xE9m dist\xE2ncia e dispara flechas anunciadas.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: "archer", x: 4, y: 4 }],
    tech: "encounters",
    win: "clear",
    concept: "Dist\xE2ncia e posicionamento",
    first: { resources: { coins: 30 }, xp: 30 }
  }),
  e({
    id: "wolf_pack",
    constant: "WolfPack",
    name: "Matilha",
    description: "O Lobo Alfa lidera dois lobos menores. Separado deles, o alfa perde a vantagem.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [
      { type: "alpha_wolf", x: 4, y: 4 },
      { type: "wolf", x: 3, y: 4 },
      { type: "wolf", x: 4, y: 3 }
    ],
    tech: "encounters",
    win: "clear",
    concept: "Prioridades e quebra de forma\xE7\xF5es",
    first: { resources: { coins: 35, bones: 4 }, xp: 40 }
  }),
  e({
    id: "slime_split",
    constant: "SlimeSplit",
    name: "Divis\xE3o",
    description: "Um Slime Divisor se divide duas vezes: sete criaturas no total.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: "splitter_large", x: 3, y: 3 }],
    tech: "encounters",
    win: "clear",
    concept: "Filas, pilhas e \xE1rvores",
    first: { resources: { coins: 30, jelly: 5 }, xp: 35 }
  }),
  e({
    id: "chameleon_trial",
    constant: "ChameleonTrial",
    name: "Prova do Camale\xE3o",
    description: "O Camale\xE3o Arcano troca de elemento a cada 400 ticks. Descubra a fraqueza do momento.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: "chameleon", x: 4, y: 4 }],
    tech: "encounters",
    win: "clear",
    concept: "M\xE1quinas de estados e dicion\xE1rios",
    first: { resources: { coins: 40, crystals: 3 }, xp: 50 }
  }),
  e({
    id: "vampire_crypt",
    constant: "VampireCrypt",
    name: "Cripta do Vampiro",
    description: "O Vampiro regenera quando est\xE1 em paz. Concentre o dano nas janelas em que ele est\xE1 exposto.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: "vampire", x: 4, y: 4 }],
    tech: "encounters",
    win: "clear",
    concept: "Temporiza\xE7\xE3o e cooldowns",
    first: { resources: { coins: 45, bones: 5 }, xp: 55 }
  }),
  e({
    id: "spider_nest",
    constant: "SpiderNest",
    name: "Ninho da Aranha",
    description: "A Aranha Venenosa envenena e recua. Leve um ant\xEDdoto.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: "spider", x: 4, y: 4 }],
    tech: "antidote",
    win: "clear",
    concept: "Dano peri\xF3dico e estados",
    first: { resources: { coins: 40, jelly: 6 }, xp: 45 }
  }),
  e({
    id: "mirror_hall",
    constant: "MirrorHall",
    name: "Sal\xE3o do Espelho",
    description: "O Espelho Sombrio se adapta a quem repete o mesmo padr\xE3o.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [{ type: "mirror", x: 4, y: 4 }],
    tech: "combat_memory",
    win: "clear",
    concept: "Hist\xF3ricos e estrat\xE9gias adaptativas",
    first: { resources: { coins: 55, crystals: 4 }, xp: 65 }
  }),
  e({
    id: "hydra_pit",
    constant: "HydraPit",
    name: "Po\xE7o da Hidra",
    description: "Duas cabe\xE7as que voltam a crescer. Derrube as duas antes que a primeira regenere.",
    w: 5,
    h: 5,
    hero: [0, 0],
    spawn: [
      { type: "hydra_head", x: 4, y: 1 },
      { type: "hydra_head", x: 4, y: 3 }
    ],
    tech: "boss_sense",
    win: "heads",
    concept: "Filas de prioridade e temporizadores",
    first: { resources: { coins: 60, crystals: 5 }, xp: 70 }
  }),
  // ---- chefes ----
  e({
    id: "slime_king",
    constant: "SlimeKing",
    name: "Rei dos Slimes",
    description: "Primeiro chefe: ataca, multiplica-se e libera ondas de choque.",
    w: 7,
    h: 7,
    hero: [0, 0],
    spawn: [{ type: "slime_king", x: 5, y: 5 }],
    tech: "boss_sense",
    win: "boss",
    boss: true,
    concept: "Alvos m\xFAltiplos e ataques anunciados",
    first: {
      resources: { coins: 150, jelly: 60, crystals: 10 },
      xp: 150,
      recipes: ["slime_crown"]
    }
  }),
  e({
    id: "skeleton_emperor",
    constant: "SkeletonEmperor",
    name: "Imperador Esqueleto",
    description: "Segundo chefe: armadura, guardi\xF5es e magia anunciada.",
    w: 8,
    h: 8,
    hero: [0, 0],
    spawn: [{ type: "skeleton_emperor", x: 6, y: 6 }],
    tech: "boss_sense",
    requiresWin: ["slime_king"],
    win: "boss",
    boss: true,
    concept: "Defesa, invoca\xE7\xF5es e prioridades",
    first: {
      resources: { coins: 300, bones: 50, runes: 8, cores: 4 },
      xp: 300,
      recipes: ["emperor_aegis"]
    }
  }),
  e({
    id: "ancient_hydra",
    constant: "AncientHydra",
    name: "Hidra Ancestral",
    description: "Terceiro chefe: tr\xEAs cabe\xE7as com temporizadores pr\xF3prios, regenera\xE7\xE3o e ataques sincronizados.",
    w: 8,
    h: 8,
    hero: [0, 0],
    spawn: [
      { type: "ancient_head", x: 6, y: 3 },
      { type: "ancient_head", x: 7, y: 4 },
      { type: "ancient_head", x: 6, y: 5 }
    ],
    tech: "boss_sense",
    requiresWin: ["skeleton_emperor"],
    win: "heads",
    boss: true,
    concept: "Temporizadores e prioridade de alvos",
    first: {
      resources: { coins: 500, crystals: 30, cores: 8, runes: 12 },
      xp: 600,
      recipes: ["fang_blade"]
    }
  })
];
var arcane = (id, constant, name, spawn2) => e({
  id,
  constant,
  name,
  spawn: spawn2,
  w: 7,
  h: 7,
  hero: [0, 3],
  tech: "encounters",
  win: "clear",
  concept: "Altern\xE2ncia de alcance e prioridades",
  description: "Advers\xE1rios locais da Arena.",
  first: {},
  endgameOnly: true
});
ENCOUNTERS.push(
  arcane("arcane_duel", "ArcaneDuel", "Duelo do Batedor", [{ type: "archer", x: 5, y: 3 }]),
  arcane("arcane_pair", "ArcanePair", "Guarda em dupla", [
    { type: "wolf", x: 5, y: 3 },
    { type: "archer", x: 6, y: 2 }
  ]),
  arcane("arcane_crossfire", "ArcaneCrossfire", "Fogo cruzado", [
    { type: "chameleon", x: 5, y: 3 },
    { type: "archer", x: 5, y: 5 }
  ]),
  arcane("arcane_wave", "ArcaneWave", "Onda final", [
    { type: "alpha_wolf", x: 5, y: 3 },
    { type: "archer", x: 6, y: 1 },
    { type: "wolf", x: 5, y: 4 },
    { type: "chameleon", x: 6, y: 5 }
  ])
);
var abyss = (id, constant, name, spawn2) => ({
  ...arcane(id, constant, name, spawn2),
  concept: "Elite do Abismo",
  description: "Andar de elite do Abismo Infinito."
});
ENCOUNTERS.push(
  abyss("abyss_prism", "AbyssPrism", "Guardi\xE3o Prism\xE1tico", [{ type: "elite_prism", x: 5, y: 3 }]),
  abyss("abyss_hunter", "AbyssHunter", "Predador Interceptor", [
    { type: "elite_hunter", x: 6, y: 3 },
    { type: "wolf", x: 5, y: 1 }
  ]),
  abyss("abyss_pack", "AbyssPack", "L\xEDder da Alcateia", [
    { type: "elite_pack", x: 5, y: 3 },
    { type: "wolf", x: 6, y: 2 },
    { type: "wolf", x: 6, y: 4 }
  ]),
  abyss("abyss_leech", "AbyssLeech", "Sanguessuga Exposta", [{ type: "elite_leech", x: 5, y: 3 }]),
  abyss("abyss_weaver", "AbyssWeaver", "Tecel\xE3 de Rotas", [
    { type: "elite_weaver", x: 5, y: 3 },
    { type: "archer", x: 6, y: 6 }
  ]),
  abyss("abyss_mirror", "AbyssMirror", "Espelho Vigilante", [{ type: "elite_mirror", x: 5, y: 3 }])
);
var byId3 = new Map(ENCOUNTERS.map((x) => [x.id, x]));
var encounterDef = (id) => byId3.get(id);
var encounterByConstant = (c2) => ENCOUNTERS.find((x) => x.constant === c2);
var ENC_LIMITS = {
  maxFoes: 12,
  history: 16,
  /** pontos de vida percentuais (milésimos) em que um chefe de vida única troca de fase */
  bossThresholds: [660, 330],
  transitionTicks: 60,
  dodge: { distance: 2, ticks: 15, invulnerable: 40, cooldown: 120 },
  charge: { reach: 3 }
};

// packages/engine/src/guild.ts
var MAX_ADVENTURERS = 32;
var FIRST_ADVENTURER = 1;
var ADVENTURER_FIELDS = [
  "x",
  "y",
  "level",
  "xp",
  "hero",
  "training",
  "inv",
  "skills",
  "bag",
  "enc",
  "dun"
];

// packages/engine/src/dungeon.ts
var CH = {
  stone: ".",
  wall: "#",
  rubble: "r",
  ice: "i",
  poison: "p",
  lava: "l",
  water: "w",
  bridge: "b"
};
var FROM_CH = Object.fromEntries(
  Object.entries(CH).map(([k, v]) => [v, k])
);
var TERRAIN_CHARS = Object.values(CH).join("");
var OBJ_KINDS = [
  "door",
  "key",
  "plate",
  "portal",
  "trap",
  "rune",
  "mirror",
  "emitter",
  "receiver",
  "chest",
  "gate",
  "exit",
  "entry"
];
var BIOMES = {
  crypt: { name: "Cripta Abandonada", concept: "busca b\xE1sica, estados e mem\xF3ria" },
  crystal: { name: "Cavernas de Cristal", concept: "grafos ponderados, Dijkstra e heur\xEDsticas" },
  maze: { name: "Labirinto Corrompido", concept: "DFS, BFS, backtracking, cache e replanejamento" }
};
var DUNGEON_CONSTANTS = { Crypt: "crypt", Crystal: "crystal", Maze: "maze" };
var Rng = class {
  constructor(s2) {
    this.s = s2;
  }
  s;
  next() {
    const [v, s2] = nextRandom(this.s);
    this.s = s2;
    return v;
  }
  int(n) {
    return Math.min(n - 1, Math.floor(this.next() * n));
  }
  pick(a) {
    return a[this.int(a.length)];
  }
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
};
var mix = (a, b) => (Math.imul(a ^ 2654435769, 2246822507) ^ Math.imul(b + 2135587861, 3266489909)) >>> 0;
var hashStr = (s2) => {
  let h = 2166136261;
  for (let i = 0; i < s2.length; i++) h = Math.imul(h ^ s2.charCodeAt(i), 16777619);
  return h >>> 0;
};
var DIR4 = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0]
];
var DIR_NAMES = ["North", "East", "South", "West"];
var inb = (s2, x, y) => x >= 0 && y >= 0 && x < s2.w && y < s2.h;
var terrAt = (s2, x, y) => inb(s2, x, y) ? FROM_CH[s2.terr[y * s2.w + x]] : "wall";
var setT = (g2, w, x, y, t2) => {
  g2[y * w + x] = CH[t2];
};
var objCache = /* @__PURE__ */ new WeakMap();
function objsAt(s2, x, y) {
  let m2 = objCache.get(s2.objs);
  if (!m2 || m2.size === -1) m2 = void 0;
  if (!m2) {
    m2 = /* @__PURE__ */ new Map();
    for (const o of s2.objs) {
      const k = o.y * s2.w + o.x;
      const l = m2.get(k);
      if (l) l.push(o);
      else m2.set(k, [o]);
    }
    objCache.set(s2.objs, m2);
  }
  return m2.get(y * s2.w + x) ?? [];
}
var clearObjCache = (s2) => objCache.delete(s2.objs);
var objById = (s2, id) => s2.objs.find((o) => o.id === id);
function timedOpen(o, tick2) {
  const per = o.p["period"] ?? 1;
  return ((tick2 - (o.p["offset"] ?? 0)) % per + per) % per < (o.p["open"] ?? 0);
}
function blockedByObj(o, tick2, dx = 0, dy = 0) {
  if (o.kind === "door") {
    if (o.s !== 1) return true;
    if (o.p["one"] === 1) {
      const [ox, oy] = DIR4[o.p["dir"] ?? 0];
      return ox !== dx || oy !== dy;
    }
    return false;
  }
  if (o.kind === "gate") {
    if (o.sub === "timed") return tick2 >= 0 && !timedOpen(o, tick2);
    return o.s !== 1;
  }
  if (o.kind === "trap" && o.sub === "crumble") return o.s === 2;
  return false;
}
function passable(s2, x, y, tick2, dx = 0, dy = 0) {
  if (!inb(s2, x, y)) return false;
  const t2 = terrAt(s2, x, y);
  if (t2 === "wall") return false;
  const os = objsAt(s2, x, y);
  if (t2 === "bridge") {
    const g2 = os.find((o) => o.kind === "gate");
    if (!g2 || g2.s !== 1) return false;
  }
  for (const o of os) if (blockedByObj(o, tick2, dx, dy)) return false;
  return true;
}
var moveCost = (t2) => Math.max(1, Math.round(CONFIG.dungeon.moveBase * CONFIG.dungeon.terrainCost[t2] / 1e3));
function planMove(s2, x, y, dir, tick2, cutMilli = 0, trueCost) {
  const [dx, dy] = DIR4[dir];
  let cx = x + dx;
  let cy = y + dy;
  if (!inb(s2, cx, cy)) return { ok: false, x, y, path: [], ticks: 0, reason: "bounds" };
  if (!passable(s2, cx, cy, tick2, dx, dy)) {
    const t2 = terrAt(s2, cx, cy);
    const os = objsAt(s2, cx, cy);
    return {
      ok: false,
      x,
      y,
      path: [],
      ticks: 0,
      reason: t2 === "wall" ? "wall" : os.some((o) => o.kind === "door") ? "door" : "gate"
    };
  }
  const path = [[cx, cy]];
  let ticks = 0;
  const cost = trueCost ?? moveCost;
  const per = (t2) => Math.max(1, Math.round(cost(t2) * (1e3 - cutMilli) / 1e3));
  ticks += per(terrAt(s2, cx, cy));
  let slid = 0;
  while (terrAt(s2, cx, cy) === "ice" && slid < CONFIG.dungeon.maxSlide) {
    const nx = cx + dx;
    const ny = cy + dy;
    if (!passable(s2, nx, ny, tick2, dx, dy) || terrAt(s2, nx, ny) === "lava") break;
    cx = nx;
    cy = ny;
    slid++;
    path.push([cx, cy]);
    ticks += Math.max(1, Math.round(per("ice") / 2));
  }
  return { ok: true, x: cx, y: cy, path, ticks };
}
function beamPath(s2, groupId) {
  const em = s2.objs.find((o) => o.kind === "emitter" && o.p["group"] === groupId);
  const cells = [];
  if (!em) return { cells, hit: false };
  let [x, y] = [em.x, em.y];
  let d = em.p["dir"] ?? 1;
  for (let i = 0; i < s2.w * s2.h; i++) {
    x += DIR4[d][0];
    y += DIR4[d][1];
    if (!inb(s2, x, y) || terrAt(s2, x, y) === "wall") return { cells, hit: false };
    cells.push([x, y]);
    const os = objsAt(s2, x, y);
    if (os.some((o) => o.kind === "receiver" && o.p["group"] === groupId)) return { cells, hit: true };
    if (os.some((o) => o.kind === "door" && o.s !== 1)) return { cells, hit: false };
    const m2 = os.find((o) => o.kind === "mirror" && o.p["group"] === groupId);
    if (m2) {
      const slash = [1, 0, 3, 2];
      const back = [3, 2, 1, 0];
      d = m2.s === 0 ? slash[d] : back[d];
    }
  }
  return { cells, hit: false };
}
function los(s2, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  while (x !== x1 || y !== y1) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    if (x === x1 && y === y1) return true;
    if (terrAt(s2, x, y) === "wall") return false;
    const os = objsAt(s2, x, y);
    for (const o of os) if (o.kind === "door" && o.s !== 1) return false;
  }
  return true;
}
function visibleCells(s2, x, y, r) {
  const out2 = [];
  for (let yy = Math.max(0, y - r); yy <= Math.min(s2.h - 1, y + r); yy++)
    for (let xx = Math.max(0, x - r); xx <= Math.min(s2.w - 1, x + r); xx++) {
      if ((xx - x) ** 2 + (yy - y) ** 2 > r * r + 1) continue;
      if (los(s2, x, y, xx, yy)) out2.push([xx, yy]);
    }
  return out2;
}
var floorish = (s2, x, y) => inb(s2, x, y) && terrAt(s2, x, y) !== "wall" && terrAt(s2, x, y) !== "lava";
function bfs(s2, from, block) {
  const d = new Int32Array(s2.w * s2.h).fill(-1);
  const q = [from[1] * s2.w + from[0]];
  d[q[0]] = 0;
  for (let i = 0; i < q.length; i++) {
    const c2 = q[i];
    const cx = c2 % s2.w;
    const cy = c2 / s2.w | 0;
    for (const [dx, dy] of DIR4) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!floorish(s2, nx, ny)) continue;
      const k = ny * s2.w + nx;
      if (d[k] !== -1 || block?.has(k)) continue;
      d[k] = d[c2] + 1;
      q.push(k);
    }
  }
  return d;
}
function pathCells(s2, from, to, block) {
  const d = bfs(s2, to, block);
  const f = from[1] * s2.w + from[0];
  if (d[f] === -1) return null;
  const out2 = [from];
  let [x, y] = from;
  while (x !== to[0] || y !== to[1]) {
    let best = null;
    for (const [dx, dy] of DIR4) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inb(s2, nx, ny)) continue;
      const k = ny * s2.w + nx;
      if (d[k] !== -1 && d[k] < d[y * s2.w + x] && (!best || d[k] < d[best[1] * s2.w + best[0]]))
        best = [nx, ny];
    }
    if (!best) return null;
    [x, y] = best;
    out2.push(best);
  }
  return out2;
}
var separates = (s2, cell, a, b) => bfs(s2, a, /* @__PURE__ */ new Set([cell[1] * s2.w + cell[0]]))[b[1] * s2.w + b[0]] === -1;
function blank(id, kind, seed, w, h) {
  return {
    id,
    kind,
    gen: CONFIG.dungeon.genVersion,
    seed,
    size: 0,
    w,
    h,
    terr: CH.wall.repeat(w * h),
    objs: [],
    entry: [1, 1],
    exit: [1, 1],
    hx: 1,
    hy: 1,
    disc: "0".repeat(w * h),
    seen: {},
    mino: null,
    claimed: [],
    keys: [],
    reuse: 0,
    done: false,
    since: 0,
    run: { moves: 0, invalid: 0, senses: 0, damage: 0, revisits: 0, cost: 0 },
    best: null,
    entered: 0,
    completed: 0,
    rng: seed >>> 0,
    prog: {}
  };
}
var carve = (g2, w, x, y) => {
  g2[y * w + x] = CH.stone;
};
function genMaze(id, seed, n, loops = 0) {
  const w = 2 * n + 1;
  const s2 = blank(id, "maze", seed, w, w);
  s2.size = n;
  const r = new Rng(mix(seed, 1296128581));
  const g2 = [...s2.terr];
  const seen = new Uint8Array(w * w);
  const stack = [[1, 1]];
  carve(g2, w, 1, 1);
  seen[w + 1] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = DIR4.map(([dx2, dy2]) => [x + dx2 * 2, y + dy2 * 2, dx2, dy2]).filter(
      ([nx2, ny2]) => nx2 > 0 && ny2 > 0 && nx2 < w - 1 && ny2 < w - 1 && !seen[ny2 * w + nx2]
    );
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const [nx, ny, dx, dy] = r.pick(opts);
    carve(g2, w, x + dx, y + dy);
    carve(g2, w, nx, ny);
    seen[ny * w + nx] = 1;
    stack.push([nx, ny]);
  }
  for (let i = 0, tries = 0; i < loops && tries < 200; tries++) {
    const x = 1 + r.int(w - 2);
    const y = 1 + r.int(w - 2);
    if (g2[y * w + x] !== CH.wall || (x + y) % 2 === 0) continue;
    const horiz = g2[y * w + x - 1] === CH.stone && g2[y * w + x + 1] === CH.stone;
    const vert = g2[(y - 1) * w + x] === CH.stone && g2[(y + 1) * w + x] === CH.stone;
    if (horiz !== vert) {
      carve(g2, w, x, y);
      i++;
    }
  }
  s2.terr = g2.join("");
  s2.entry = [1, 1];
  s2.hx = 1;
  s2.hy = 1;
  return s2;
}
var roomCenter = (r) => [r.x + (r.w >> 1), r.y + (r.h >> 1)];
function genRoomsBase(id, kind, seed, w, h, extra) {
  const s2 = blank(id, kind, seed, w, h);
  const r = new Rng(mix(seed, hashStr(kind)));
  const g2 = [...s2.terr];
  const pre = extra ? extra(g2, s2, r) : { rooms: [], prot: /* @__PURE__ */ new Set() };
  const rooms = [...pre.rooms];
  const occupied = (rm) => rooms.some(
    (o) => rm.x - 2 < o.x + o.w && rm.x + rm.w + 2 > o.x && rm.y - 2 < o.y + o.h && rm.y + rm.h + 2 > o.y
  ) || [...pre.prot].some((k) => {
    const px = k % w;
    const py = k / w | 0;
    return px >= rm.x - 1 && px <= rm.x + rm.w && py >= rm.y - 1 && py <= rm.y + rm.h;
  });
  for (let i = 0; i < 60 && rooms.length < 8; i++) {
    const rw = 3 + r.int(3);
    const rh = 3 + r.int(3);
    const rm = { x: 1 + r.int(w - rw - 2), y: 1 + r.int(h - rh - 2), w: rw, h: rh };
    if (occupied(rm)) continue;
    for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) carve(g2, w, x, y);
    rooms.push(rm);
  }
  const order = rooms.map((_, i) => i).sort((a, b) => rooms[a].x - rooms[b].x || rooms[a].y - rooms[b].y);
  const corridor = (a, b) => {
    const [ax, ay] = roomCenter(a);
    const [bx, by] = roomCenter(b);
    for (const horizFirst of r.next() < 0.5 ? [true, false] : [false, true]) {
      const cells = [];
      let x = ax;
      let y = ay;
      const stepX = () => {
        while (x !== bx) {
          x += Math.sign(bx - x);
          cells.push([x, y]);
        }
      };
      const stepY = () => {
        while (y !== by) {
          y += Math.sign(by - y);
          cells.push([x, y]);
        }
      };
      if (horizFirst) {
        stepX();
        stepY();
      } else {
        stepY();
        stepX();
      }
      if (cells.some(([cx, cy]) => pre.prot.has(cy * w + cx))) continue;
      for (const [cx, cy] of cells) if (g2[cy * w + cx] === CH.wall) carve(g2, w, cx, cy);
      return true;
    }
    return false;
  };
  for (let i = 1; i < order.length; i++) corridor(rooms[order[i - 1]], rooms[order[i]]);
  for (let i = 2; i < order.length; i += 2) corridor(rooms[order[i - 2]], rooms[order[i]]);
  s2.terr = g2.join("");
  const [ex, ey] = roomCenter(rooms[order[0]]);
  s2.entry = [ex, ey];
  const d = bfs(s2, s2.entry);
  let best = -1;
  let far = s2.entry;
  for (const rm of rooms) {
    const [cx, cy] = roomCenter(rm);
    const dd = d[cy * w + cx];
    if (dd > best && !pre.prot.has(cy * w + cx)) {
      best = dd;
      far = [cx, cy];
    }
  }
  s2.exit = far;
  s2.hx = ex;
  s2.hy = ey;
  return { s: s2, r, rooms: order.map((i) => rooms[i]), prot: pre.prot };
}
var nid = 0;
var mk = (s2, kind, x, y, o = {}) => {
  const obj = { id: ++nid, kind, x, y, s: 0, p: {}, ...o };
  s2.objs.push(obj);
  return obj;
};
var freeCell = (s2, x, y) => terrAt(s2, x, y) === "stone" && objsAt(s2, x, y).length === 0 && !(x === s2.entry[0] && y === s2.entry[1]) && !(x === s2.exit[0] && y === s2.exit[1]);
function reachableList(s2, block) {
  const d = bfs(s2, s2.entry, block);
  const out2 = [];
  for (let y = 0; y < s2.h; y++) for (let x = 0; x < s2.w; x++) if (d[y * s2.w + x] >= 0) out2.push([x, y]);
  return out2;
}
var distFrom = (s2) => bfs(s2, s2.entry);
function placeBase(s2) {
  mk(s2, "entry", s2.entry[0], s2.entry[1]);
  mk(s2, "exit", s2.exit[0], s2.exit[1]);
}
function chokepoint(s2, a, b, fromEnd = true) {
  const p = pathCells(s2, a, b);
  if (!p) return null;
  const inner = p.slice(1, -1);
  if (fromEnd) inner.reverse();
  for (const c2 of inner) {
    if (objsAt(s2, c2[0], c2[1]).length) continue;
    const nbrs = DIR4.filter(([dx, dy]) => floorish(s2, c2[0] + dx, c2[1] + dy)).length;
    if (nbrs !== 2) continue;
    if (separates(s2, c2, a, b)) return c2;
  }
  return null;
}
function decorateCrypt(s2, r, rooms, mirror) {
  placeBase(s2);
  const ex = s2.exit;
  const en2 = s2.entry;
  const dc = chokepoint(s2, en2, ex, true);
  let doorKey = /* @__PURE__ */ new Set();
  if (dc) {
    mk(s2, "door", dc[0], dc[1], { p: { lock: 1 } });
    doorKey = /* @__PURE__ */ new Set([dc[1] * s2.w + dc[0]]);
  }
  const R = reachableList(s2, doorKey).filter(([x, y]) => freeCell(s2, x, y));
  const dist2 = distFrom(s2);
  const far = [...R].sort(
    (a, b) => dist2[b[1] * s2.w + b[0]] - dist2[a[1] * s2.w + a[0]] || a[0] - b[0] || a[1] - b[1]
  );
  if (dc) {
    const k = far[r.int(Math.max(1, Math.floor(far.length / 4)))];
    mk(s2, "key", k[0], k[1], { p: { color: 1 } });
  }
  const farFree = far.filter(([x, y]) => freeCell(s2, x, y));
  if (farFree.length > 4) {
    const t2 = farFree[Math.min(farFree.length - 1, Math.floor(farFree.length / 8) + r.int(3))];
    const gc = chokepoint(s2, en2, t2, true);
    const chest = mk(s2, "chest", t2[0], t2[1], { sub: "chest", p: { tier: 1 } });
    if (gc && objsAt(s2, gc[0], gc[1]).length === 0) {
      const gate = mk(s2, "gate", gc[0], gc[1], { sub: "barrier" });
      const block = /* @__PURE__ */ new Set([gc[1] * s2.w + gc[0], ...doorKey]);
      const place = reachableList(s2, block).filter(
        ([x, y]) => freeCell(s2, x, y) && !(x === t2[0] && y === t2[1])
      );
      const glyphs = r.shuffle([1, 2, 3]);
      for (let i = 0; i < 3 && place.length; i++) {
        const [px, py] = place.splice(r.int(place.length), 1)[0];
        mk(s2, "rune", px, py, { p: { glyph: glyphs[i], group: 1 }, l: [gate.id] });
      }
      chest.p["guard"] = gate.id;
    }
  }
  const path = pathCells(s2, en2, ex) ?? [];
  const spots = path.filter(([x, y], i) => i > 2 && i < path.length - 2 && freeCell(s2, x, y));
  r.shuffle(spots);
  const T = CONFIG.dungeon.traps;
  const addTrap = (sub, c2, p) => mk(s2, "trap", c2[0], c2[1], { sub, p });
  if (spots[0])
    addTrap("spikes", spots[0], { period: 150, offset: r.int(150), warn: 0, active: 50, dmg: T.spikes });
  if (spots[1])
    addTrap("spikes", spots[1], { period: 120, offset: r.int(120), warn: 0, active: 40, dmg: T.spikes });
  if (spots[2])
    addTrap("fire", spots[2], {
      period: 200,
      offset: r.int(200),
      warn: 30,
      active: 40,
      dmg: T.fire,
      len: 3,
      dir: r.int(4)
    });
  if (spots[3])
    addTrap("dart", spots[3], {
      period: 180,
      offset: r.int(180),
      warn: 0,
      active: 4,
      dmg: T.dart,
      range: 6,
      dir: r.int(4)
    });
  if (spots[4]) addTrap("crumble", spots[4], {});
  if (mirror) {
    const { x0, y0 } = mirror;
    const grp = 1;
    mk(s2, "emitter", x0 + 1, y0, { p: { dir: 1, group: grp } });
    const A = mk(s2, "mirror", x0 + 4, y0, { s: 1, p: { group: grp } });
    mk(s2, "mirror", x0 + 4, y0 + 2, { s: r.next() < 0.5 ? 1 : 0, p: { group: grp } });
    mk(s2, "mirror", x0 + 2, y0 + 4, { s: r.int(2), p: { group: grp } });
    void A;
    const gate = mk(s2, "gate", x0 + 8, y0 + 2, { sub: "barrier" });
    mk(s2, "receiver", x0 + 7, y0 + 2, { p: { group: grp }, l: [gate.id] });
    mk(s2, "chest", x0 + 9, y0 + 2, { sub: "vault", p: { tier: 2, guard: gate.id } });
  }
  void rooms;
}
function decorateCrystal(s2, r) {
  placeBase(s2);
  const en2 = s2.entry;
  const ex = s2.exit;
  const path = pathCells(s2, en2, ex) ?? [];
  const mid2 = path.filter((c2, i) => i > 3 && i < path.length - 3);
  for (let i = 0; i < mid2.length; i += 1) {
    const [x2, y2] = mid2[i];
    const t2 = r.next();
    if (t2 < 0.18) setTerr(s2, x2, y2, "rubble");
    else if (t2 < 0.3) setTerr(s2, x2, y2, "water");
    else if (t2 < 0.36) setTerr(s2, x2, y2, "poison");
  }
  const ax = en2[0];
  const ay = en2[1];
  const bx = ex[0];
  const by = ex[1];
  const sc = [];
  let x = ax;
  let y = ay;
  while (x !== bx) {
    x += Math.sign(bx - x);
    sc.push([x, y]);
  }
  while (y !== by) {
    y += Math.sign(by - y);
    sc.push([x, y]);
  }
  if (sc.length < 40) {
    for (const [cx, cy] of sc) {
      if (terrAt(s2, cx, cy) === "wall") setTerr(s2, cx, cy, r.next() < 0.6 ? "rubble" : "water");
    }
  }
  const onPath2 = new Set(path.map(([px, py]) => py * s2.w + px));
  for (let i = 0; i < 40; i++) {
    const cx = 1 + r.int(s2.w - 2);
    const cy = 1 + r.int(s2.h - 2);
    if (terrAt(s2, cx, cy) === "stone" && !onPath2.has(cy * s2.w + cx) && !(cx === en2[0] && cy === en2[1]) && !(cx === ex[0] && cy === ex[1]) && r.next() < 0.5)
      setTerr(s2, cx, cy, "lava");
  }
  for (let i = 0; i < 12; i++) {
    const cx = 1 + r.int(s2.w - 2);
    const cy = 1 + r.int(s2.h - 2);
    if (terrAt(s2, cx, cy) === "stone" && !onPath2.has(cy * s2.w + cx) && freeCell(s2, cx, cy))
      setTerr(s2, cx, cy, "ice");
  }
  const dist2 = distFrom(s2);
  const cand = reachableList(s2, /* @__PURE__ */ new Set()).filter(
    ([px, py]) => terrAt(s2, px, py) === "stone" && freeCell(s2, px, py)
  );
  const near = cand.filter(([px, py]) => dist2[py * s2.w + px] > 4 && dist2[py * s2.w + px] < 14);
  const farC = cand.filter(
    ([px, py]) => dist2[py * s2.w + px] >= Math.max(10, (dist2[ex[1] * s2.w + ex[0]] ?? 20) - 8)
  );
  if (near.length && farC.length) {
    const a = near[r.int(near.length)];
    const b = farC[r.int(farC.length)];
    const pa = mk(s2, "portal", a[0], a[1], { p: { cost: CONFIG.dungeon.portalCost, one: 0 } });
    const pb = mk(s2, "portal", b[0], b[1], { p: { cost: CONFIG.dungeon.portalCost, one: 0 } });
    pa.l = [pb.id];
    pb.l = [pa.id];
  }
  const g1 = chokepoint(s2, en2, ex, true);
  if (g1 && freeCell(s2, g1[0], g1[1])) {
    const gate1 = mk(s2, "gate", g1[0], g1[1], { sub: "barrier" });
    const g2 = (() => {
      const blk = /* @__PURE__ */ new Set([g1[1] * s2.w + g1[0]]);
      const p2 = pathCells(s2, en2, ex, void 0) ?? [];
      void blk;
      for (const c2 of [...p2].reverse().slice(1)) {
        if (c2[0] === g1[0] && c2[1] === g1[1]) continue;
        if (!freeCell(s2, c2[0], c2[1])) continue;
        const nb = DIR4.filter(([dx, dy]) => floorish(s2, c2[0] + dx, c2[1] + dy)).length;
        if (nb === 2 && separates(s2, c2, en2, ex)) return c2;
      }
      return null;
    })();
    const gates = [gate1];
    if (g2) gates.push(mk(s2, "gate", g2[0], g2[1], { sub: "barrier" }));
    const block = new Set(gates.map((g3) => g3.y * s2.w + g3.x));
    const place = reachableList(s2, block).filter(
      ([px, py]) => freeCell(s2, px, py) && terrAt(s2, px, py) === "stone"
    );
    r.shuffle(place);
    const links = gates.length === 1 ? [[0], [0], [0]] : [[0], [1], [0, 1]];
    for (let i = 0; i < 3 && place.length; i++) {
      const [px, py] = place.pop();
      mk(s2, "plate", px, py, { p: { mode: 0 }, l: links[i].map((k) => gates[k].id) });
    }
  }
  const spots = path.filter(([px, py], i) => i > 2 && i < path.length - 2 && freeCell(s2, px, py));
  r.shuffle(spots);
  const T = CONFIG.dungeon.traps;
  for (let i = 0; i < 2 && spots[i]; i++)
    mk(s2, "trap", spots[i][0], spots[i][1], {
      sub: "rune",
      p: { period: 260, offset: r.int(260), warn: 60, active: 6, dmg: T.rune, rad: 1 }
    });
  const reach = reachableList(
    s2,
    /* @__PURE__ */ new Set([...s2.objs.filter((o) => o.kind === "gate").map((o) => o.y * s2.w + o.x)])
  ).filter(([px, py]) => freeCell(s2, px, py));
  reach.sort((a, b) => dist2[b[1] * s2.w + b[0]] - dist2[a[1] * s2.w + a[0]] || a[0] - b[0]);
  if (reach[0]) mk(s2, "chest", reach[0][0], reach[0][1], { sub: "relic", p: { tier: 1 } });
}
function setTerr(s2, x, y, t2) {
  const g2 = [...s2.terr];
  setT(g2, s2.w, x, y, t2);
  s2.terr = g2.join("");
}
function minoSees(s2, x, y, tx, ty) {
  return Math.abs(x - tx) + Math.abs(y - ty) <= CONFIG.dungeon.minotaur.sight && los(s2, x, y, tx, ty);
}
function minoPatrolCells(s2, home) {
  const [x, y] = home;
  return [
    home,
    ...DIR4.map(([dx, dy]) => [x + dx, y + dy]).filter(
      ([nx, ny]) => terrAt(s2, nx, ny) === "stone" && !objsAt(s2, nx, ny).some((o) => o.kind === "gate")
    )
  ];
}
function patrolSafeDistances(s2, home) {
  const blocked = /* @__PURE__ */ new Set();
  const sight = CONFIG.dungeon.minotaur.sight;
  for (const [x, y] of minoPatrolCells(s2, home)) {
    for (let ty = Math.max(1, y - sight); ty <= Math.min(s2.h - 2, y + sight); ty++)
      for (let tx = Math.max(1, x - sight); tx <= Math.min(s2.w - 2, x + sight); tx++)
        if (terrAt(s2, tx, ty) === "stone" && minoSees(s2, x, y, tx, ty)) blocked.add(ty * s2.w + tx);
  }
  if (blocked.has(s2.entry[1] * s2.w + s2.entry[0])) return null;
  return bfs(s2, s2.entry, blocked);
}
function decorateMaze(s2, r) {
  placeBase(s2);
  const d = bfs(s2, s2.entry);
  const dead = [];
  for (let y = 1; y < s2.h - 1; y++)
    for (let x = 1; x < s2.w - 1; x++) {
      if (terrAt(s2, x, y) !== "stone" || x === s2.entry[0] && y === s2.entry[1]) continue;
      const n = DIR4.filter(([dx, dy]) => terrAt(s2, x + dx, y + dy) !== "wall").length;
      if (n === 1) dead.push([x, y]);
    }
  dead.sort((a, b) => d[b[1] * s2.w + b[0]] - d[a[1] * s2.w + a[0]] || a[0] - b[0] || a[1] - b[1]);
  const t2 = dead[0] ?? [s2.w - 2, s2.h - 2];
  mk(s2, "chest", t2[0], t2[1], { sub: s2.size >= 9 ? "relic" : "chest", p: { tier: 3, maze: 1 } });
  s2.exit = s2.entry;
  const path = pathCells(s2, s2.entry, t2) ?? [];
  const chokes = path.slice(2, -2).filter((c2) => DIR4.filter(([dx, dy]) => terrAt(s2, c2[0] + dx, c2[1] + dy) !== "wall").length === 2);
  r.shuffle(chokes);
  const nGates = s2.size >= 9 ? 2 : s2.size >= 7 ? 1 : 0;
  for (let i = 0; i < nGates && chokes[i]; i++)
    mk(s2, "gate", chokes[i][0], chokes[i][1], {
      sub: "timed",
      p: { period: 160, open: 90, offset: r.int(160) }
    });
  if (s2.size >= 5 && path.length > 6) {
    const middle = path[Math.floor(path.length / 2)];
    const near = bfs(s2, middle);
    const homes = reachableList(s2, /* @__PURE__ */ new Set()).filter(([x2, y2]) => freeCell(s2, x2, y2) && d[y2 * s2.w + x2] >= 6);
    homes.sort(([ax, ay], [bx, by]) => near[ay * s2.w + ax] - near[by * s2.w + bx]);
    const chestIndex = t2[1] * s2.w + t2[0];
    const home = homes.slice(0, 24).find((p) => (patrolSafeDistances(s2, p)?.[chestIndex] ?? -1) >= 0);
    const [x, y] = home ?? middle;
    s2.mino = newMino(x, y);
    if (home) s2.mino.home = home;
  }
}
var newMino = (x, y) => ({
  x,
  y,
  hp: CONFIG.dungeon.minotaur.hp,
  maxHp: CONFIG.dungeon.minotaur.hp,
  state: "PATROLLING",
  next: 0,
  tx: x,
  ty: y,
  atk: [],
  impact: 0,
  lost: 0,
  hits: 0
});
var MAZE_LOOPS = { 5: 3, 7: 4, 9: 5, 11: 6, 15: 8 };
function genDungeon(id, kind, seed, size = 0) {
  nid = 0;
  let s2;
  if (kind === "maze") {
    s2 = genMaze(id, seed, size, MAZE_LOOPS[size] ?? 2);
    s2.size = size;
    decorateMaze(s2, new Rng(mix(seed, 81)));
  } else if (kind === "crypt") {
    const [w, h] = CONFIG.dungeon.sizes.crypt;
    let mirror = null;
    const base = genRoomsBase(id, kind, seed, w, h, (g2, st, rr) => {
      const x0 = 1 + rr.int(w - 13);
      const y0 = 1 + rr.int(h - 7);
      for (let y = 0; y < 5; y++) for (let x = 0; x < 8; x++) carve(g2, w, x0 + x, y0 + y);
      carve(g2, w, x0 + 8, y0 + 2);
      carve(g2, w, x0 + 9, y0 + 2);
      mirror = { x0, y0 };
      const prot = /* @__PURE__ */ new Set();
      for (let y = y0 - 1; y <= y0 + 5; y++) for (let x = x0 + 8; x <= x0 + 10; x++) prot.add(y * w + x);
      void st;
      return { rooms: [{ x: x0, y: y0, w: 8, h: 5 }], prot };
    });
    s2 = base.s;
    decorateCrypt(s2, base.r, base.rooms, mirror);
  } else {
    const [w, h] = CONFIG.dungeon.sizes.crystal;
    const base = genRoomsBase(id, kind, seed, w, h);
    s2 = base.s;
    decorateCrystal(s2, base.r);
  }
  return finalizeIds(s2);
}
function finalizeIds(s2) {
  clearObjCache(s2);
  return s2;
}
function reuseMaze(s2) {
  const r = new Rng(mix(s2.seed, 29184 + s2.reuse + 1));
  const d = bfs(s2, s2.entry);
  const safe = s2.mino?.home ? patrolSafeDistances(s2, s2.mino.home) : null;
  if (s2.mino?.home && !safe) return false;
  const prev = s2.objs.find((o) => o.kind === "chest");
  const cand = [];
  for (let y = 1; y < s2.h - 1; y++)
    for (let x = 1; x < s2.w - 1; x++) {
      if (terrAt(s2, x, y) !== "stone" || d[y * s2.w + x] < Math.max(4, s2.size) || x === s2.entry[0] && y === s2.entry[1])
        continue;
      if (prev && prev.x === x && prev.y === y) continue;
      if (objsAt(s2, x, y).length) continue;
      if (safe && safe[y * s2.w + x] < 0) continue;
      cand.push([x, y]);
    }
  if (!cand.length || !prev) return false;
  cand.sort((a, b) => d[b[1] * s2.w + b[0]] - d[a[1] * s2.w + a[0]] || a[0] - b[0] || a[1] - b[1]);
  const top = cand.slice(0, Math.max(1, Math.floor(cand.length / 3)));
  const t2 = top[r.int(top.length)];
  prev.x = t2[0];
  prev.y = t2[1];
  prev.s = 0;
  clearObjCache(s2);
  for (const o of s2.objs)
    if (o.kind === "gate" && o.sub === "timed") o.p["offset"] = r.int(o.p["period"] ?? 1);
  return true;
}
function trapCells(s2, o) {
  const out2 = [];
  if (o.sub === "spikes") return [[o.x, o.y]];
  if (o.sub === "rune") {
    const r = o.p["rad"] ?? 1;
    out2.push([o.x, o.y]);
    for (let i = 1; i <= r; i++)
      for (const [dx2, dy2] of DIR4)
        if (inb(s2, o.x + dx2 * i, o.y + dy2 * i) && terrAt(s2, o.x + dx2 * i, o.y + dy2 * i) !== "wall")
          out2.push([o.x + dx2 * i, o.y + dy2 * i]);
    return out2;
  }
  const [dx, dy] = DIR4[o.p["dir"] ?? 0];
  const n = o.sub === "fire" ? o.p["len"] ?? 3 : o.p["range"] ?? 6;
  out2.push([o.x, o.y]);
  for (let i = 1; i <= n; i++) {
    const x = o.x + dx * i;
    const y = o.y + dy * i;
    if (!inb(s2, x, y) || terrAt(s2, x, y) === "wall") break;
    out2.push([x, y]);
  }
  return out2;
}
function validate(s2) {
  const bad2 = (reason) => ({ ok: false, reason });
  if (!inb(s2, s2.entry[0], s2.entry[1]) || terrAt(s2, s2.entry[0], s2.entry[1]) === "wall")
    return bad2("entrada inv\xE1lida");
  if (!inb(s2, s2.exit[0], s2.exit[1]) || terrAt(s2, s2.exit[0], s2.exit[1]) === "wall")
    return bad2("sa\xEDda inv\xE1lida");
  if (s2.terr.length !== s2.w * s2.h) return bad2("terreno com tamanho errado");
  if (s2.kind !== "maze") {
    const dd = bfs(s2, s2.entry)[s2.exit[1] * s2.w + s2.exit[0]];
    if (dd < 12) return bad2("sa\xEDda perto demais da entrada");
  }
  for (const o of s2.objs) {
    if (!inb(s2, o.x, o.y) || terrAt(s2, o.x, o.y) === "wall") return bad2(`objeto ${o.id} em parede`);
    if (!OBJ_KINDS.includes(o.kind)) return bad2("tipo de objeto");
  }
  const ids = new Set(s2.objs.map((o) => o.id));
  if (ids.size !== s2.objs.length) return bad2("ids duplicados");
  for (const o of s2.objs) for (const l of o.l ?? []) if (!ids.has(l)) return bad2("liga\xE7\xE3o inv\xE1lida");
  for (const x of [s2.mino]) if (x && terrAt(s2, x.x, x.y) === "wall") return bad2("criatura em parede");
  if (s2.mino?.home) {
    const chest = s2.objs.find((o) => o.kind === "chest");
    const safe = patrolSafeDistances(s2, s2.mino.home);
    if (!chest || !safe || safe[chest.y * s2.w + chest.x] < 0) return bad2("rota de evas\xE3o bloqueada");
  }
  for (const o of s2.objs)
    if (o.kind === "trap" && o.sub !== "crumble" && trapCells(s2, o).some(([x, y]) => x === s2.entry[0] && y === s2.entry[1]))
      return bad2("armadilha cobre a entrada");
  const keys = [
    ...new Set(s2.objs.filter((o) => o.kind === "door" && (o.p["lock"] ?? 0) > 0).map((o) => o.p["lock"]))
  ];
  const runes = s2.objs.filter((o) => o.kind === "rune");
  const mirrorsAll = s2.objs.filter((o) => o.kind === "mirror");
  const plates = s2.objs.filter((o) => o.kind === "plate");
  if (keys.length > 3 || runes.length > 8 || plates.length > 5) return bad2("mecanismos demais");
  const keyBit = new Map(keys.map((k, i) => [k, i]));
  const runeBit = new Map(runes.map((o, i) => [o.id, i]));
  const plateBit = new Map(plates.map((o, i) => [o.id, i]));
  const groups = [...new Set(mirrorsAll.map((o) => o.p["group"]))];
  const mirrorSolvable = /* @__PURE__ */ new Map();
  for (const g2 of groups) {
    const ms = mirrorsAll.filter((o) => o.p["group"] === g2);
    const save = ms.map((m2) => m2.s);
    let ok = false;
    for (let mask = 0; mask < 1 << ms.length && !ok; mask++) {
      ms.forEach((m2, i) => m2.s = mask >> i & 1);
      ok = beamPath(s2, g2).hit;
    }
    ms.forEach((m2, i) => m2.s = save[i]);
    mirrorSolvable.set(g2, ok);
    if (!ok) return bad2(`espelhos do grupo ${g2} sem solu\xE7\xE3o`);
  }
  const mirrorBit = new Map(groups.map((g2, i) => [g2, i]));
  const solvedOf = (o, rm, mm) => {
    const circuit = runes.filter((r) => r.l?.includes(o.id));
    if (circuit.length) return circuit.every((r) => rm & 1 << runeBit.get(r.id));
    const rec = s2.objs.find((q2) => q2.kind === "receiver" && q2.l?.includes(o.id));
    if (rec) {
      const g2 = rec.p["group"];
      return !!mirrorSolvable.get(g2) && !!(mm & 1 << mirrorBit.get(g2));
    }
    return false;
  };
  const gateControlledByPlate = (o) => plates.some((p) => p.l?.includes(o.id));
  const bitsPlate = plates.length;
  const W2 = s2.w;
  const startPortalPartner = /* @__PURE__ */ new Map();
  for (const o of s2.objs)
    if (o.kind === "portal" && o.l?.[0] !== void 0 && o.s === 0)
      startPortalPartner.set(o.y * W2 + o.x, o.l[0]);
  const objById2 = new Map(s2.objs.map((o) => [o.id, o]));
  const blockedAt = (x, y, key2, rm, mm, pm, dx, dy) => {
    if (!inb(s2, x, y)) return true;
    const t2 = terrAt(s2, x, y);
    if (t2 === "wall" || t2 === "lava") return true;
    const os = objsAt(s2, x, y);
    if (t2 === "bridge" && !os.some((o) => o.kind === "gate" && gateOpen(o, rm, mm, pm))) return true;
    for (const o of os) {
      if (o.kind === "door") {
        const lock2 = o.p["lock"] ?? 0;
        if (o.s !== 1 && lock2 > 0 && !(key2 & 1 << keyBit.get(lock2))) return true;
        if (o.s !== 1 && lock2 === 0) {
        }
        if (o.p["one"] === 1) {
          const [ox, oy] = DIR4[o.p["dir"] ?? 0];
          if (ox !== dx || oy !== dy) return true;
        }
      } else if (o.kind === "gate") {
        if (!gateOpen(o, rm, mm, pm)) return true;
      } else if (o.kind === "trap" && o.sub === "crumble") return true;
    }
    return false;
  };
  const gateOpen = (o, rm, mm, pm) => {
    if (o.sub === "timed") return true;
    if (gateControlledByPlate(o)) {
      let par = o.s;
      for (const p of plates) if (p.l?.includes(o.id) && pm & 1 << plateBit.get(p.id)) par ^= 1;
      return par === 1;
    }
    if (o.s === 1) return true;
    return solvedOf(o, rm, mm);
  };
  const adjTouch = (x, y, key2, rm, mm) => {
    for (const [dx, dy] of [[0, 0], ...DIR4]) {
      for (const o of objsAt(s2, x + dx, y + dy)) {
        if (o.kind === "key" && keyBit.has(o.p["color"])) key2 |= 1 << keyBit.get(o.p["color"]);
        else if (o.kind === "rune") rm |= 1 << runeBit.get(o.id);
        else if (o.kind === "mirror") mm |= 1 << mirrorBit.get(o.p["group"]);
      }
    }
    return [key2, rm, mm];
  };
  const enc2 = (x, y, key2, rm, mm, pm) => ((((y * W2 + x) * 8 + key2) * 256 + rm) * 8 + mm) * 32 + pm >>> 0;
  void bitsPlate;
  const seenS = /* @__PURE__ */ new Set();
  const q = [];
  const touchedChests = /* @__PURE__ */ new Set();
  let exitOk = false;
  const [k0, r0, m0] = adjTouch(s2.entry[0], s2.entry[1], 0, 0, 0);
  q.push([s2.entry[0], s2.entry[1], k0, r0, m0, 0]);
  seenS.add(enc2(s2.entry[0], s2.entry[1], k0, r0, m0, 0));
  const mazeKind = s2.kind === "maze";
  for (let i = 0; i < q.length; i++) {
    if (q.length > 6e5) return bad2("espa\xE7o de estados grande demais");
    const [x, y, key2, rm, mm, pm] = q[i];
    if (x === s2.exit[0] && y === s2.exit[1]) exitOk = true;
    for (const o of objsAt(s2, x, y)) void o;
    for (const [dx, dy] of [[0, 0], ...DIR4])
      for (const o of objsAt(s2, x + dx, y + dy)) if (o.kind === "chest") touchedChests.add(o.id);
    const push = (nx, ny, k2, r2, m2, p2) => {
      const [k3, r3, m3] = adjTouch(nx, ny, k2, r2, m2);
      const e2 = enc2(nx, ny, k3, r3, m3, p2);
      if (seenS.has(e2)) return;
      seenS.add(e2);
      q.push([nx, ny, k3, r3, m3, p2]);
    };
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIR4[d];
      if (blockedAt(x + dx, y + dy, key2, rm, mm, pm, dx, dy)) continue;
      let cx = x + dx;
      let cy = y + dy;
      let slid = 0;
      while (terrAt(s2, cx, cy) === "ice" && slid < CONFIG.dungeon.maxSlide) {
        if (blockedAt(cx + dx, cy + dy, key2, rm, mm, pm, dx, dy)) break;
        cx += dx;
        cy += dy;
        slid++;
      }
      let p2 = pm;
      for (const o of objsAt(s2, cx, cy)) if (o.kind === "plate") p2 ^= 1 << plateBit.get(o.id);
      push(cx, cy, key2, rm, mm, p2);
    }
    const pp = startPortalPartner.get(y * W2 + x);
    if (pp !== void 0) {
      const po = objById2.get(pp);
      if (po && po.s === 0) push(po.x, po.y, key2, rm, mm, pm);
    }
  }
  if (!mazeKind && !exitOk) return bad2("sa\xEDda inalcan\xE7\xE1vel");
  for (const c2 of s2.objs.filter((o) => o.kind === "chest"))
    if (!touchedChests.has(c2.id)) return bad2(`tesouro ${c2.id} inalcan\xE7\xE1vel`);
  for (const k of s2.objs.filter((o) => o.kind === "key")) {
    let got = false;
    for (const st of q) {
      if (Math.abs(st[0] - k.x) + Math.abs(st[1] - k.y) <= 1) {
        got = true;
        break;
      }
    }
    if (!got) return bad2(`chave ${k.id} inalcan\xE7\xE1vel`);
  }
  for (const p of plates) {
    if (![...q].some((st) => st[0] === p.x && st[1] === p.y)) return bad2(`placa ${p.id} inalcan\xE7\xE1vel`);
  }
  return { ok: true };
}
function generateValid(id, kind, seed, size = 0) {
  let last = "";
  for (let i = 0; i < CONFIG.dungeon.genTries; i++) {
    const s2 = genDungeon(id, kind, i === 0 ? seed : mix(seed, i), size);
    s2.seed = seed >>> 0;
    let v = validate(s2);
    if (!v.ok && s2.objs.some((o) => o.kind === "trap" && o.sub === "crumble")) {
      s2.objs = s2.objs.filter((o) => !(o.kind === "trap" && o.sub === "crumble"));
      clearObjCache(s2);
      v = validate(s2);
    }
    if (v.ok) return { site: s2, tries: i + 1 };
    last = v.reason ?? "inv\xE1lida";
  }
  return { site: null, tries: CONFIG.dungeon.genTries, error: last };
}

// packages/engine/src/endgame.ts
var CAMPAIGN_BOSSES = ["slime_king", "skeleton_emperor", "ancient_hydra"];
var ENDGAME_DIFFICULTIES = ["classic", "endurance", "master"];
var ENDGAME_VERSION = 1;
var MAX_ABYSS_DEPTH = 1e6;
var ABYSS_ARITIES = [
  ["enter_abyss", [0, 1]],
  ["get_abyss_depth", [0, 0]],
  ["get_abyss_modifiers", [0, 0]],
  ["get_abyss_objective", [0, 0]],
  ["get_extraction_state", [0, 0]],
  ["can_descend", [0, 0]],
  ["descend", [0, 0]],
  ["extract", [0, 0]]
];
var ENDGAME_COMBAT_ARITIES = [
  ["enter_boss_rush", [0, 1]],
  ["enter_arcane_arena", [0, 1]],
  ["continue_endgame", [0, 0]],
  ["get_endgame_stage", [0, 0]],
  ["get_endgame_supplies_left", [0, 0]],
  ["get_active_events", [0, 0]],
  ["get_event_type", [1, 1]],
  ["get_event_duration", [1, 1]],
  ["get_event_modifiers", [1, 1]],
  ["forecast_event", [0, 0]]
];
var ARENA_STAGES = {
  classic: ["arcane_duel"],
  endurance: ["arcane_pair", "arcane_crossfire"],
  master: ["arcane_pair", "arcane_crossfire", "arcane_wave"]
};
var SUPPLIES = { classic: 9, endurance: 5, master: 3 };
var ENDGAME_EVENTS = {
  migration: {
    name: "Migra\xE7\xE3o",
    effect: "O respawn dos slimes demora 60 ticks a mais.",
    goal: 5,
    signal: "ENEMY_DEFEATED"
  },
  overload: {
    name: "Sobrecarga arcana",
    effect: "A\xE7\xF5es f\xEDsicas custam 15% mais ticks.",
    goal: 2,
    signal: "ITEM_CRAFTED"
  },
  embargo: {
    name: "Feira interrompida",
    effect: "Compra e venda ficam suspensas.",
    goal: 2,
    signal: "BASE_CHANGED"
  },
  tremor: {
    name: "Instabilidade subterr\xE2nea",
    effect: "Ru\xEDnas e \xE1gua custam mais ticks de deslocamento.",
    goal: 1,
    signal: "DUN"
  },
  scarcity: {
    name: "Escassez de insumos",
    effect: "Receitas industriais custam 50% mais insumos.",
    goal: 2,
    signal: "BASE_CHANGED"
  },
  trade_shift: {
    name: "Altera\xE7\xE3o comercial",
    effect: "O mercado paga 25% menos nas vendas e cobra 25% mais nas compras.",
    goal: 8,
    signal: "ENEMY_DEFEATED"
  },
  industrial_stop: {
    name: "Interrup\xE7\xE3o industrial",
    effect: "Lotes novos demoram 50% mais para ficar prontos.",
    goal: 1,
    signal: "BASE_CHANGED"
  },
  portal_instability: {
    name: "Instabilidade de portal",
    effect: "Descer no Abismo exige pelo menos 75% da vida.",
    goal: 1,
    signal: "DUN"
  }
};
var EVENT_KEYS = Object.keys(ENDGAME_EVENTS);
var RELICS = [
  {
    id: "oracle",
    name: "Rel\xEDquia da Antecipa\xE7\xE3o",
    price: 40,
    requirement: "portal",
    effect: "Mostra o tipo e o tick do pr\xF3ximo evento."
  },
  {
    id: "lantern",
    name: "Lanterna Abissal",
    price: 50,
    requirement: "abyss",
    effect: "Aumenta em uma c\xE9lula a vis\xE3o no Abismo."
  },
  {
    id: "boots",
    name: "Botas de Basalto",
    price: 65,
    requirement: "abyss",
    effect: "Reduz o custo de \xE1gua e ru\xEDnas no Abismo."
  },
  {
    id: "satchel",
    name: "Bolsa do Intendente",
    price: 80,
    requirement: "rush",
    effect: "Leva duas doses a mais \xE0 sequ\xEAncia de combate."
  },
  {
    id: "anchor",
    name: "\xC2ncora Dimensional",
    price: 80,
    requirement: "abyss",
    effect: "Acrescenta cinco moedas a cada extra\xE7\xE3o consolidada."
  },
  {
    id: "aegis",
    name: "\xC9gide do Retorno",
    price: 95,
    requirement: "arena",
    effect: "Recupera dez pontos de vida em cada intervalo de combate."
  },
  {
    id: "prism",
    name: "Prisma da Vig\xEDlia",
    price: 95,
    requirement: "rush",
    effect: "Restaura seis pontos de mana nos intervalos de combate."
  },
  {
    id: "heart",
    name: "Cora\xE7\xE3o do Abismo",
    price: 120,
    requirement: "deep",
    effect: "Acrescenta dez moedas ao completar cada andar a partir do quinto."
  }
];
var GENESIS_MODES = ["apprentice", "specialist", "master", "absolute", "endurance"];
var newEndgame = () => ({
  completed: null,
  next: 1,
  rev: 0,
  active: null,
  history: [],
  records: {},
  events: null,
  relics: [],
  equipped: null,
  genesis: [],
  genesisClaims: []
});
function endgameRecordKey(a) {
  return [a.mode, a.difficulty, a.relic ?? "none"].join(":");
}
function campaignRequirements(w) {
  return [
    ...CAMPAIGN_BOSSES.map((id) => ({
      id,
      label: encounterDef(id).name,
      done: (w.encMeta.done[id]?.wins ?? 0) > 0
    })),
    {
      id: "expedition",
      label: "Concluir uma expedi\xE7\xE3o de masmorra",
      done: Object.entries(w.dun.sites).some(([key2, site]) => key2 !== "abyss" && site.completed > 0)
    }
  ];
}
var ABYSS_MODIFIERS = [
  { name: "N\xE9voa profunda", tier: 4, text: "Vis\xE3o reduzida em 2 c\xE9lulas (m\xEDnimo 2)." },
  { name: "Rotas ponderadas", tier: 7, text: "Entulho e \xE1gua custam +40% de movimento." },
  { name: "Ca\xE7ada", tier: 8, text: "O Minotauro patrulha o labirinto.", kinds: ["maze"] },
  { name: "Armadilhas afiadas", tier: 6, text: "Armadilhas causam +50% de dano." },
  { name: "Ch\xE3o incandescente", tier: 6, text: "Lava causa o dobro de dano." },
  { name: "Veneno persistente", tier: 8, text: "Veneno do terreno e de dardos ganha +2 de pot\xEAncia." },
  { name: "Energia inst\xE1vel", tier: 9, text: "A\xE7\xF5es custam +15% de ticks no andar." },
  { name: "Carga limitada", tier: 9, text: "No m\xE1ximo 3 consum\xEDveis por tentativa no Abismo." },
  { name: "Passos pesados", tier: 10, text: "Todo movimento custa +25%.", excludes: ["Rotas ponderadas"] },
  {
    name: "Press\xE3o crescente",
    tier: 12,
    text: "A cada 40 movimentos no andar, dano de lava e armadilhas +10% (at\xE9 +100%)."
  },
  {
    name: "Guarda arcana",
    tier: 12,
    text: "O Minotauro s\xF3 sofre dano integral em recupera\xE7\xE3o; fora dela, metade.",
    needs: "Ca\xE7ada"
  },
  {
    name: "Resist\xEAncia adaptativa",
    tier: 14,
    text: "O Minotauro reduz \xE0 metade o dano do mesmo tipo do golpe anterior.",
    needs: "Ca\xE7ada",
    excludes: ["Guarda arcana"]
  }
];
var abyssModifierInfo = (name) => ABYSS_MODIFIERS.find((m2) => m2.name === name);
var ABYSS_ELITES = [
  "abyss_prism",
  "abyss_hunter",
  "abyss_pack",
  "abyss_leech",
  "abyss_weaver",
  "abyss_mirror"
];
function pickAbyssModifiers(floorSeed, tier, kind) {
  const chosen = [
    ...tier >= 4 && floorSeed % 2 === 0 ? ["N\xE9voa profunda"] : [],
    ...tier >= 7 && floorSeed % 3 !== 2 ? ["Rotas ponderadas"] : [],
    ...kind === "maze" && tier >= 8 ? ["Ca\xE7ada"] : []
  ];
  const cap = Math.min(6, 2 + Math.floor(tier / 10));
  ABYSS_MODIFIERS.slice(3).forEach((m2, i) => {
    const info = m2;
    if (chosen.length < cap && tier >= m2.tier && mix(floorSeed, 101 + i) % 3 === 0 && (!info.needs || chosen.includes(info.needs)) && !(info.excludes ?? []).some((x) => chosen.includes(x)) && !chosen.some(
      (c2) => abyssModifierInfo(c2)?.excludes?.includes(m2.name)
    ))
      chosen.push(m2.name);
  });
  return chosen;
}
function abyssFloor(a) {
  const { seed, stage, difficulty } = a;
  const tier = stage + (difficulty === "master" ? 8 : difficulty === "endurance" ? 3 : 0);
  const floorSeed = mix(seed, stage);
  const kind = tier < 3 ? "crypt" : ["maze", "crystal", "crypt"][floorSeed % 3];
  const size = kind === "maze" ? Math.min(15, 5 + 2 * Math.floor(tier / 6)) : 0;
  const elite2 = tier >= 11 && stage % 5 === 0 ? ABYSS_ELITES[mix(floorSeed, 7) % ABYSS_ELITES.length] : null;
  const modifiers = elite2 ? [] : pickAbyssModifiers(floorSeed, tier, kind);
  return {
    stage,
    kind,
    size,
    seed: floorSeed,
    modifiers,
    elite: elite2,
    objective: elite2 ? "Derrote a elite: " + encounterDef(elite2).name + "." : kind === "maze" ? "Recolha o tesouro e retorne \xE0 entrada." : "Encontre a sa\xEDda e interaja com ela.",
    reward: 12 + Math.min(stage, 100) * 3 + modifiers.length * 4
  };
}
var EndgameSystem = class {
  constructor(world) {
    this.world = world;
  }
  world;
  conclude() {
    const w = this.world.state;
    if (w.experimental || w.endgame?.completed != null || !campaignRequirements(w).every((r) => r.done))
      return false;
    const progress = w.endgame ??= newEndgame();
    progress.completed = w.tick;
    progress.rev++;
    this.world.deposit("coins", 80);
    this.world.endgameObjective("endgame_portal");
    return true;
  }
  get attempt() {
    const active = this.world.state.endgame?.active;
    return active?.actor === this.world.adventurerId ? active : null;
  }
  eventKind(sequence) {
    return EVENT_KEYS[mix(this.world.state.seed, sequence) % EVENT_KEYS.length];
  }
  get event() {
    return this.world.state.endgame?.events?.active ?? null;
  }
  toggleEvents(on) {
    const p = this.world.state.endgame;
    if (!p || p.completed === null || this.world.state.experimental || p.events?.active) return false;
    if (on && !p.events?.due) {
      p.events ??= { next: 1, due: 0, active: null, completed: 0 };
      p.events.due = this.world.state.tick + 900;
    } else if (!on && p.events) p.events.due = 0;
    else return false;
    p.rev++;
    return true;
  }
  nextDue() {
    const p = this.world.state.endgame?.events;
    return p?.active?.ends ?? (p?.due || Infinity);
  }
  advanceEvent() {
    const w = this.world.state;
    const p = w.endgame;
    const events = p.events;
    if (events.active) {
      if (events.active.progress >= ENDGAME_EVENTS[events.active.type].goal) {
        events.completed++;
        this.world.deposit("coins", 15);
        this.world.endgameObjective("endgame_event");
      }
      events.active = null;
      events.due = w.tick + 2400 + mix(w.seed, events.next) % 1e3;
    } else if (events.due) {
      const id = events.next++;
      events.active = { id, type: this.eventKind(id), started: w.tick, ends: w.tick + 1800, progress: 0 };
    }
    p.rev++;
  }
  observe(e2) {
    const a = this.event;
    if (!a || e2.type !== ENDGAME_EVENTS[a.type].signal || e2.type === "BASE_CHANGED" && e2.kind !== "collected" || e2.type === "DUN" && e2.kind !== "complete")
      return;
    a.progress++;
    this.world.state.endgame.rev++;
  }
  hasRule(rule) {
    return this.world.state.endgame?.origin?.rules.includes(rule) ?? false;
  }
  eligibleRelic(id) {
    const p = this.world.state.endgame;
    const relic = RELICS.find((r) => r.id === id);
    if (!p || p.completed === null || !relic) return false;
    if (relic.requirement === "portal") return true;
    return Object.values(p.records).some(
      (r) => relic.requirement === "deep" ? r.mode === "abyss" && r.cleared >= 5 : r.mode === relic.requirement
    );
  }
  buyRelic(id) {
    const p = this.world.state.endgame;
    const relic = RELICS.find((r) => r.id === id);
    if (!p || !relic || p.active || p.relics.includes(id) || !this.eligibleRelic(id) || !this.world.spend({ coins: relic.price }))
      return false;
    p.relics.push(id);
    p.rev++;
    this.world.endgameObjective("endgame_relic");
    return true;
  }
  equipRelic(id) {
    const p = this.world.state.endgame;
    if (!p || p.active || id !== null && !p.relics.includes(id)) return false;
    p.equipped = id;
    p.rev++;
    return true;
  }
  recordGenesis(result) {
    const p = this.world.state.endgame;
    if (!p || p.completed === null || this.world.state.experimental) return 0;
    let reward = 0;
    if (result.approved && !p.genesisClaims.includes(result.mode)) {
      reward = this.world.deposit("coins", 30 + GENESIS_MODES.indexOf(result.mode) * 30);
      p.genesisClaims.push(result.mode);
      this.world.endgameObjective("endgame_genesis");
    }
    p.genesis.unshift({ ...result, reward });
    p.genesis.length = Math.min(p.genesis.length, 24);
    p.rev++;
    return reward;
  }
  startAbyss(difficulty) {
    const attempt = this.begin("abyss", difficulty);
    if (!attempt) return false;
    if (this.openFloor(attempt)) return true;
    this.finish("abandoned");
    return false;
  }
  openFloor(a) {
    const floor = abyssFloor(a);
    if (floor.elite) {
      const previous2 = a.modifiers;
      a.modifiers = [];
      if (this.world.encSys.enterEndgame(floor.elite).ok) return true;
      a.modifiers = previous2;
      return false;
    }
    const g2 = generateValid("abyss-" + a.stage, floor.kind, floor.seed, floor.size);
    if (!g2.site) return false;
    if (!floor.modifiers.includes("Ca\xE7ada")) g2.site.mino = null;
    const previous = a.modifiers;
    a.modifiers = floor.modifiers;
    if (this.world.dunSys.enterGenerated("abyss", g2.site).ok) return true;
    a.modifiers = previous;
    return false;
  }
  canDescend() {
    const a = this.attempt;
    const w = this.world.state;
    return a?.mode === "abyss" && a.status === "checkpoint" && a.stage < MAX_ABYSS_DEPTH && w.hero.hp > 0 && (this.event?.type !== "portal_instability" || w.hero.hp * 4 >= this.world.stat("maxHealth") * 3) && !w.dun.active && !w.enc?.active && !w.training.active && !this.world.chal.inside();
  }
  descend() {
    const a = this.attempt;
    if (!a || !this.canDescend()) return false;
    a.stage++;
    a.status = "active";
    if (!this.openFloor(a)) {
      a.stage--;
      a.status = "checkpoint";
      return false;
    }
    this.world.state.endgame.rev++;
    return true;
  }
  extract() {
    const a = this.attempt;
    if (a?.mode !== "abyss" || a.status !== "checkpoint") return false;
    if (a.relic === "anchor") a.pending += 5;
    const ok = this.finish("extracted");
    if (ok && a.cleared > 0) this.world.endgameObjective("endgame_extract");
    return ok;
  }
  abandon() {
    const a = this.attempt;
    if (!a) return false;
    if (a.mode === "abyss" && this.world.state.dun.active === "abyss") return this.world.dunSys.leave().ok;
    if (this.combatFor(this.world.state.enc?.id ?? "")) return this.world.encSys.leave().ok;
    return this.finish("abandoned");
  }
  startCombat(mode, difficulty) {
    const a = this.begin(mode, difficulty);
    if (!a) return false;
    a.modifiers = difficulty === "classic" && mode === "rush" ? ["Recupera\xE7\xE3o parcial entre chefes"] : ["Suprimentos compartilhados"];
    if (this.openFight(a)) return true;
    this.finish("abandoned");
    return false;
  }
  fightList(a) {
    return a.mode === "rush" ? CAMPAIGN_BOSSES : ARENA_STAGES[a.difficulty];
  }
  openFight(a) {
    const id = this.fightList(a)[a.stage - 1];
    return id !== void 0 && this.world.encSys.enterEndgame(id).ok;
  }
  nextFight() {
    const a = this.attempt;
    if (!a || a.mode === "abyss" || a.status !== "checkpoint") return false;
    a.stage++;
    a.status = "active";
    if (!this.openFight(a)) {
      a.stage--;
      a.status = "checkpoint";
      return false;
    }
    this.world.state.endgame.rev++;
    return true;
  }
  combatFor(id) {
    const a = this.world.state.endgame?.active;
    if (!a || a.status !== "active") return null;
    const target = a.mode === "abyss" ? abyssFloor(a).elite : this.fightList(a)[a.stage - 1];
    return target === id && (a.actor === this.world.adventurerId || this.world.isEncounterGuest) ? a : null;
  }
  teamLimit() {
    const a = this.world.state.endgame?.active;
    if (a?.mode !== "arena" || a.status !== "active") return 4;
    return a.difficulty === "classic" ? 1 : a.difficulty === "endurance" ? 2 : 4;
  }
  noteParticipant(id) {
    const a = this.world.state.endgame?.active;
    if (a && a.mode !== "abyss" && a.status === "active" && !a.participants.includes(id))
      a.participants.push(id);
  }
  suppliesLeft() {
    const a = this.attempt ?? this.combatFor(this.world.state.enc?.id ?? "");
    if (a?.mode === "abyss")
      return a.modifiers.includes("Carga limitada") && this.world.state.dun.active === "abyss" ? Math.max(0, 3 - a.supplies) : null;
    return a ? Math.max(0, SUPPLIES[a.difficulty] + (a.relic === "satchel" ? 2 : 0) - a.supplies) : null;
  }
  noteSupply() {
    const a = this.attempt ?? this.combatFor(this.world.state.enc?.id ?? "");
    if (a) a.supplies++;
  }
  /** Luta encerrada por um aliado convidado: fecha no contexto do líder quando a fachada volta a ele. */
  deferred = null;
  flushDeferred() {
    const d = this.deferred;
    this.deferred = null;
    if (d) this.fightEnded(...d);
  }
  fightEnded(result, run) {
    const a = this.attempt;
    if (!a) {
      if (this.world.isEncounterGuest && this.world.state.endgame?.active?.status === "active")
        this.deferred = [result, { ...run }];
      return;
    }
    a.moves += run.moves;
    a.damage += run.taken;
    a.dealt += run.dealt;
    if (a.mode === "abyss") {
      if (result !== "VICTORY") return void this.finish(result === "DEFEAT" ? "defeat" : "abandoned");
      a.cleared++;
      a.pending += abyssFloor(a).reward + 20;
      this.world.endgameObjective("endgame_elite");
      if (a.stage >= 5) this.world.endgameObjective("endgame_depth5");
      if (a.relic === "heart" && a.stage >= 5) a.pending += 10;
      a.status = "checkpoint";
      this.world.state.endgame.rev++;
      return;
    }
    if (result !== "VICTORY") {
      this.finish(result === "DEFEAT" ? "defeat" : "abandoned");
      return;
    }
    a.cleared++;
    a.pending += 35 + 15 * a.stage;
    if (a.cleared === this.fightList(a).length) {
      this.finish("victory");
      this.world.endgameObjective(a.mode === "rush" ? "endgame_rush" : "endgame_arena");
      return;
    }
    a.status = "checkpoint";
    this.world.state.endgame.rev++;
    if (a.mode === "rush" && a.difficulty === "classic") {
      this.world.heal(Math.ceil(this.world.stat("maxHealth") / 4));
      this.world.restoreMana(Math.ceil(this.world.stat("maxMana") / 4));
    }
    if (a.relic === "aegis") this.world.heal(10);
    if (a.relic === "prism") this.world.restoreMana(6);
  }
  dungeonEnded(reason, run) {
    const a = this.attempt;
    if (a?.mode !== "abyss" || a.status !== "active") return;
    a.moves += run.moves;
    a.damage += run.damage;
    delete this.world.state.dun.sites["abyss"];
    if (reason === "complete") {
      a.cleared++;
      a.pending += abyssFloor(a).reward;
      if (a.stage >= 5) this.world.endgameObjective("endgame_depth5");
      if (a.relic === "heart" && a.stage >= 5) a.pending += 10;
      a.status = "checkpoint";
      this.world.state.endgame.rev++;
    } else this.finish(reason === "defeat" ? "defeat" : "abandoned");
  }
  begin(mode, difficulty) {
    const w = this.world.state;
    const progress = w.endgame;
    if (w.experimental || !progress || progress.completed === null || progress.active || this.world.adventurerId !== FIRST_ADVENTURER || w.hero.hp <= 0 || w.training.active || w.dun.active || w.enc?.active || this.world.chal.inside() || !ENDGAME_DIFFICULTIES.includes(difficulty))
      return null;
    const id = progress.next++;
    const attempt = {
      id,
      mode,
      difficulty,
      version: ENDGAME_VERSION,
      seed: (w.seed ^ Math.imul(id, 2654435761)) >>> 0,
      actor: FIRST_ADVENTURER,
      started: w.tick,
      stage: 1,
      cleared: 0,
      status: "active",
      damage: 0,
      dealt: 0,
      moves: 0,
      instructions: 0,
      participants: [FIRST_ADVENTURER],
      supplies: 0,
      pending: 0,
      modifiers: [],
      relic: progress.equipped
    };
    progress.active = attempt;
    progress.rev++;
    return attempt;
  }
  finish(result) {
    const w = this.world.state;
    const a = this.attempt;
    if (!a) return false;
    const p = w.endgame;
    const { status, pending, ...metrics } = a;
    void status;
    const coins = result === "extracted" || result === "victory" ? this.world.deposit("coins", pending) : 0;
    const receipt = { ...metrics, ended: w.tick, result, coins };
    p.history.unshift(receipt);
    p.history.length = Math.min(p.history.length, 40);
    if (result === "extracted" || result === "victory") {
      const key2 = endgameRecordKey(a);
      const old = p.records[key2];
      if (!old || receipt.cleared > old.cleared || receipt.cleared === old.cleared && receipt.ended - receipt.started < old.ended - old.started)
        p.records[key2] = receipt;
    }
    p.active = null;
    p.rev++;
    return true;
  }
  countInstructions(attempt, count) {
    attempt.instructions += count;
    const progress = this.world.state.endgame;
    const last = progress.history[0];
    if (last?.id !== attempt.id) return;
    last.instructions = attempt.instructions;
    const best = progress.records[endgameRecordKey(attempt)];
    if (best?.id === attempt.id) best.instructions = attempt.instructions;
  }
};

// packages/engine/src/monsters.ts
var m = (d) => d;
var MONSTERS = [
  m({
    id: "slime_small",
    name: "Slime menor",
    description: "Fragmento de gosma agressivo. Ataca de perto e \xE9 fr\xE1gil.",
    hp: 29,
    damage: 15,
    dtype: "physical",
    range: 1,
    windup: 70,
    recover: 80,
    moveEvery: 50,
    perception: 8,
    armor: 0,
    res: {},
    ai: "melee",
    xp: 3,
    loot: { jelly: 1 },
    concept: "La\xE7os e condi\xE7\xF5es",
    shape: "blob",
    color: 4906624,
    params: {}
  }),
  m({
    id: "goblin",
    name: "Goblin Ladr\xE3o",
    description: "R\xE1pido e oportunista. Rouba algumas moedas ao acertar e foge quando ferido; se morrer, devolve o butim.",
    hp: 72,
    damage: 21,
    dtype: "physical",
    range: 1,
    windup: 50,
    recover: 70,
    moveEvery: 45,
    perception: 8,
    armor: 0,
    res: {},
    ai: "goblin",
    xp: 12,
    loot: { coins: 4, jelly: 2 },
    concept: "M\xE1quinas de estados e persegui\xE7\xE3o",
    shape: "goblin",
    color: 8702998,
    // steal: moedas por golpe (limitado a 25% das suas); fleeAt: vida (milésimos) que dispara a fuga; fleeMax: golpes roubados no máximo
    params: { steal: 5, stealCap: 10, fleeAt: 350 }
  }),
  m({
    id: "archer",
    name: "Arqueiro Sombrio",
    description: "Mant\xE9m dist\xE2ncia e dispara flechas anunciadas. Encurralado, trope\xE7a e fica exposto.",
    hp: 64,
    damage: 27,
    dtype: "physical",
    range: 5,
    windup: 90,
    recover: 100,
    moveEvery: 40,
    perception: 10,
    armor: 0,
    res: {},
    ai: "archer",
    xp: 14,
    loot: { coins: 3, bones: 2 },
    concept: "Dist\xE2ncia e posicionamento",
    shape: "archer",
    color: 6514417,
    // keep: distância ideal mínima; stumble: ticks de tropeço quando encurralado
    params: { keep: 3, stumble: 60 }
  }),
  m({
    id: "wolf",
    name: "Lobo",
    description: "Lobo menor que acompanha o alfa e ataca pelos flancos.",
    hp: 40,
    damage: 18,
    dtype: "physical",
    range: 1,
    windup: 60,
    recover: 70,
    moveEvery: 35,
    perception: 8,
    armor: 0,
    res: {},
    ai: "melee",
    xp: 5,
    loot: { bones: 1 },
    concept: "Sele\xE7\xE3o de prioridades",
    shape: "wolf",
    color: 9741240,
    params: {}
  }),
  m({
    id: "alpha_wolf",
    name: "Lobo Alfa",
    description: "L\xEDder da matilha. Forte e veloz enquanto os lobos menores est\xE3o por perto; separado deles, perde a vantagem.",
    hp: 112,
    damage: 30,
    dtype: "physical",
    range: 1,
    windup: 70,
    recover: 90,
    moveEvery: 40,
    perception: 9,
    armor: 1,
    res: {},
    ai: "alpha",
    xp: 22,
    loot: { bones: 3, coins: 4 },
    concept: "Coordena\xE7\xE3o e quebra de forma\xE7\xF5es",
    shape: "alpha",
    color: 13358561,
    // formation: raio da formação; bonus: dano extra (milésimos) em formação; alone: dano extra (negativo) isolado
    params: { formation: 3, bonus: 300, alone: -300 }
  }),
  m({
    id: "splitter_large",
    name: "Slime Divisor",
    description: "Ao ser derrotado, divide-se em dois slimes menores, at\xE9 a terceira gera\xE7\xE3o.",
    hp: 77,
    damage: 18,
    dtype: "physical",
    range: 1,
    windup: 80,
    recover: 90,
    moveEvery: 60,
    perception: 8,
    armor: 0,
    res: {},
    ai: "splitter",
    xp: 10,
    loot: { jelly: 2, coins: 1 },
    concept: "Filas, pilhas e \xE1rvores",
    shape: "blob_big",
    color: 2278750,
    params: { depth: 0, child: 1 }
  }),
  m({
    id: "splitter_medium",
    name: "Slime Divisor m\xE9dio",
    description: "Segunda gera\xE7\xE3o do Slime Divisor.",
    hp: 38,
    damage: 15,
    dtype: "physical",
    range: 1,
    windup: 70,
    recover: 80,
    moveEvery: 55,
    perception: 8,
    armor: 0,
    res: {},
    ai: "splitter",
    xp: 6,
    loot: { jelly: 1 },
    concept: "Filas, pilhas e \xE1rvores",
    shape: "blob",
    color: 4906624,
    params: { depth: 1, child: 2 }
  }),
  m({
    id: "splitter_small",
    name: "Slime Divisor pequeno",
    description: "Terceira gera\xE7\xE3o: n\xE3o se divide mais.",
    hp: 19,
    damage: 12,
    dtype: "physical",
    range: 1,
    windup: 60,
    recover: 70,
    moveEvery: 45,
    perception: 8,
    armor: 0,
    res: {},
    ai: "splitter",
    xp: 3,
    loot: { jelly: 1 },
    concept: "Filas, pilhas e \xE1rvores",
    shape: "blob_small",
    color: 8843180,
    params: { depth: 2, child: 0 }
  }),
  m({
    id: "chameleon",
    name: "Camale\xE3o Arcano",
    description: "Muda de elemento a cada 400 ticks: \xEDgneo, glacial, tempestuoso ou arcano. Cada forma resiste a um elemento e \xE9 vulner\xE1vel a outro.",
    hp: 144,
    damage: 27,
    dtype: "fire",
    range: 1,
    windup: 90,
    recover: 100,
    moveEvery: 50,
    perception: 9,
    armor: 0,
    res: {},
    ai: "chameleon",
    xp: 24,
    loot: { crystals: 2, coins: 3 },
    concept: "M\xE1quinas de estados e dicion\xE1rios",
    shape: "chameleon",
    color: 16347926,
    params: { period: 400 }
  }),
  m({
    id: "vampire",
    name: "Vampiro",
    description: "Regenera vida quando ningu\xE9m o fere e rouba a vida de quem morde. Depois de morder, fica exposto.",
    hp: 160,
    damage: 30,
    dtype: "physical",
    range: 1,
    windup: 70,
    recover: 150,
    moveEvery: 45,
    perception: 9,
    armor: 0,
    res: { arcane: 250 },
    ai: "vampire",
    xp: 26,
    loot: { bones: 4, crystals: 1 },
    concept: "Temporiza\xE7\xE3o e cooldowns",
    shape: "vampire",
    color: 12131356,
    // regen: pontos por intervalo; regenEvery; calm: ticks sem ser ferido para regenerar; exposeBonus: dano extra (milésimos) depois de morder
    params: { regen: 3, regenEvery: 50, calm: 120, exposeBonus: 500, drain: 1e3 }
  }),
  m({
    id: "spider",
    name: "Aranha Venenosa",
    description: "Morde e envenena, depois recua. O veneno causa dano peri\xF3dico at\xE9 acabar ou ser curado.",
    hp: 96,
    damage: 15,
    dtype: "physical",
    range: 1,
    windup: 60,
    recover: 40,
    moveEvery: 40,
    perception: 9,
    armor: 0,
    res: { fire: -250 },
    ai: "spider",
    xp: 18,
    loot: { bones: 2, jelly: 2 },
    concept: "Dano peri\xF3dico e estados",
    shape: "spider",
    color: 8141549,
    // poison: dano por pulso; retreat: ticks recuando depois da mordida
    params: { poison: 3, retreat: 150 }
  }),
  m({
    id: "mirror",
    name: "Espelho Sombrio",
    description: "Observa suas \xFAltimas a\xE7\xF5es. Se voc\xEA repete um padr\xE3o, ele se adapta; se voc\xEA alterna, a adapta\xE7\xE3o some.",
    hp: 176,
    damage: 24,
    dtype: "physical",
    range: 1,
    windup: 80,
    recover: 100,
    moveEvery: 50,
    perception: 9,
    armor: 0,
    res: {},
    ai: "mirror",
    xp: 28,
    loot: { crystals: 3, cores: 1 },
    concept: "Hist\xF3ricos, filas e frequ\xEAncias",
    shape: "mirror",
    color: 6583435,
    // window: ações observadas; need: repetições para adaptar; boost: resistência (milésimos); lasts: duração
    params: { window: 8, need: 5, boost: 500, lasts: 300 }
  }),
  m({
    id: "hydra_head",
    name: "Cabe\xE7a de Hidra",
    description: "Cabe\xE7a presa ao pesco\xE7o da Hidra. Ataca quem estiver perto e volta a crescer depois de cortada.",
    hp: 64,
    damage: 24,
    dtype: "physical",
    range: 3,
    windup: 100,
    recover: 80,
    moveEvery: 0,
    perception: 10,
    armor: 0,
    res: { ice: -250 },
    ai: "head",
    xp: 15,
    loot: { crystals: 1 },
    concept: "Filas de prioridade e temporizadores",
    shape: "head",
    color: 1483594,
    params: { regrow: 600, regrowHp: 500 }
  }),
  // ---- chefes e seus auxiliares ----
  m({
    id: "slime_king",
    name: "Rei dos Slimes",
    description: "Gosma coroada. Ataca, se multiplica e, ferido, libera ondas de choque.",
    hp: 420,
    damage: 48,
    dtype: "physical",
    range: 1,
    windup: 90,
    recover: 80,
    moveEvery: 70,
    perception: 20,
    armor: 0,
    res: { fire: -250 },
    ai: "slime_king",
    xp: 120,
    loot: { coins: 40, jelly: 20 },
    concept: "Alvos m\xFAltiplos e ataques anunciados",
    shape: "king",
    color: 1483594,
    boss: true,
    // adds: slimes por convocação; summonEvery; shockRadius; shockWindup
    params: { adds: 2, addCap: 4, summonEvery: 500, shockRadius: 2, shockWindup: 200, shockRecover: 150 }
  }),
  m({
    id: "skeleton_guard",
    name: "Guardi\xE3o Esqueleto",
    description: "Soldado do Imperador. Enquanto algum est\xE1 de p\xE9, o Imperador sofre menos dano.",
    hp: 72,
    damage: 18,
    dtype: "physical",
    range: 1,
    windup: 150,
    recover: 90,
    moveEvery: 55,
    perception: 20,
    armor: 1,
    res: { physical: 250, fire: -250 },
    ai: "melee",
    xp: 8,
    loot: { bones: 2 },
    concept: "Prioriza\xE7\xE3o de alvos",
    shape: "guard",
    color: 15065296,
    params: {}
  }),
  m({
    id: "skeleton_emperor",
    name: "Imperador Esqueleto",
    description: "Soberano de ossos. Defende-se com armadura, convoca guardi\xF5es e, coroado, lan\xE7a magia anunciada.",
    hp: 650,
    damage: 44,
    dtype: "physical",
    range: 1,
    windup: 90,
    recover: 225,
    moveEvery: 65,
    perception: 20,
    armor: 2,
    res: { physical: 400, fire: -250 },
    ai: "skeleton_emperor",
    xp: 220,
    loot: { bones: 30, coins: 60, runes: 4 },
    concept: "Defesa, invoca\xE7\xF5es e prioridades",
    shape: "emperor",
    color: 14078916,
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
      shieldFor: 200
    }
  }),
  m({
    id: "ancient_head",
    name: "Cabe\xE7a da Hidra Ancestral",
    description: "Uma das tr\xEAs cabe\xE7as da Hidra Ancestral. Cada uma tem vida, ataque e temporizador pr\xF3prios.",
    hp: 190,
    damage: 52,
    dtype: "physical",
    range: 2,
    windup: 110,
    recover: 80,
    moveEvery: 0,
    perception: 20,
    armor: 0,
    res: { ice: -250 },
    ai: "hydra_boss",
    xp: 60,
    loot: { crystals: 6, cores: 1 },
    concept: "Temporizadores e prioridade",
    shape: "head",
    color: 1013358,
    boss: true,
    params: { regrow: 2400, regrowHp: 400, syncEvery: 800, syncWindup: 240 }
  })
];
var elite = (base, id, name, role, patch) => {
  const b = MONSTERS.find((x) => x.id === base);
  return {
    ...b,
    id,
    name,
    description: role,
    elite: role,
    hp: Math.round(b.hp * 1.6),
    xp: b.xp * 2,
    ...patch,
    params: { ...b.params, ...patch.params }
  };
};
MONSTERS.push(
  elite("chameleon", "elite_prism", "Guardi\xE3o Prism\xE1tico", "Alterna a defesa a cada 250 ticks.", {
    params: { period: 250 }
  }),
  elite("wolf", "elite_hunter", "Predador Interceptor", "R\xE1pido e atento: corta a rota de fuga.", {
    moveEvery: 30,
    perception: 12,
    damage: 22
  }),
  elite(
    "alpha_wolf",
    "elite_pack",
    "L\xEDder da Alcateia",
    "Protege a matilha: aliados pr\xF3ximos batem mais forte.",
    {
      params: { formation: 4, bonus: 450, alone: -400 }
    }
  ),
  elite(
    "vampire",
    "elite_leech",
    "Sanguessuga Exposta",
    "Regenera, mas fica vulner\xE1vel por mais tempo ao se expor.",
    {
      params: { regen: 4, calm: 200, exposeBonus: 800 }
    }
  ),
  elite("spider", "elite_weaver", "Tecel\xE3 de Rotas", "Recua e envenena mais forte, fechando passagens.", {
    params: { poison: 5, retreat: 100 }
  }),
  elite("mirror", "elite_mirror", "Espelho Vigilante", "Reage mais cedo a a\xE7\xF5es repetidas.", {
    params: { window: 6, need: 4, boost: 600 }
  })
);
var byId4 = new Map(MONSTERS.map((x) => [x.id, x]));
var monsterDef = (id) => byId4.get(id);
var CHAMELEON_FORMS = [
  { id: "igneous", name: "\xCDgneo", dtype: "fire", res: { fire: 750, ice: -500 } },
  { id: "glacial", name: "Glacial", dtype: "ice", res: { ice: 750, fire: -500 } },
  { id: "stormy", name: "Tempestuoso", dtype: "lightning", res: { lightning: 750, arcane: -500 } },
  { id: "arcane", name: "Arcano", dtype: "arcane", res: { arcane: 750, physical: -500 } }
];

// packages/engine/src/encounter.ts
var BEHAVIOR_NAMES = {
  IDLE: "Idle",
  PATROLLING: "Patrolling",
  ALERT: "Alert",
  CHASING: "Chasing",
  ATTACKING: "Attacking",
  TELEGRAPHING: "Telegraphing",
  RECOVERING: "Recovering",
  DEFENDING: "Defending",
  RETREATING: "Retreating",
  CASTING: "Casting",
  SUMMONING: "Summoning",
  STUNNED: "Stunned",
  DEFEATED: "Defeated"
};
var ENC_STATUS_NAMES = {
  NOT_STARTED: "NotStarted",
  ACTIVE: "Active",
  PHASE_TRANSITION: "PhaseTransition",
  VICTORY: "Victory",
  DEFEAT: "Defeat",
  REWARD_CLAIMED: "RewardClaimed"
};
var newEncMeta = () => ({ done: {}, recipes: [] });
var emptyRun = () => ({
  dealt: 0,
  taken: 0,
  casts: 0,
  potions: 0,
  moves: 0,
  dodges: 0,
  avoided: 0,
  invalid: 0,
  hits: 0,
  kills: 0,
  skills: {}
});
var DIRS = {
  North: [0, 1],
  East: [1, 0],
  South: [0, -1],
  West: [-1, 0]
};
var MAX_RES = 900;
var manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
var skillRange = (scale) => scale === "attack" ? 1 : 4;
var EncounterSystem = class {
  constructor(w) {
    this.w = w;
  }
  w;
  get s() {
    return this.w.state;
  }
  get enc() {
    const e2 = this.s.enc;
    return e2?.active ? e2 : null;
  }
  get tick() {
    return this.s.tick;
  }
  // ---------- consultas ----------
  def() {
    const e2 = this.enc;
    return e2 ? encounterDef(e2.id) : void 0;
  }
  foe(id) {
    return this.enc?.foes.find((f) => f.id === id);
  }
  ids() {
    return this.enc ? this.enc.foes.map((f) => f.id).sort((a, b) => a - b) : [];
  }
  dist(f) {
    const e2 = this.enc;
    return manhattan(f.x, f.y, e2.hx, e2.hy);
  }
  enterBlock(id, endgame = false) {
    if (this.w.chal.inside()) return "Saia do desafio antes de entrar no encontro.";
    const d = encounterDef(id);
    if (!d) return "Esse encontro n\xE3o existe.";
    if (d.endgameOnly && !endgame) return "Esse encontro \xE9 reservado \xE0 Arena Arcana.";
    if (!this.w.has(d.tech)) return "O conhecimento necess\xE1rio ainda n\xE3o foi adquirido.";
    for (const r of d.requiresWin ?? [])
      if (!((this.s.encMeta.done[r]?.wins ?? 0) > 0)) return `Derrote antes: ${encounterDef(r)?.name ?? r}.`;
    if (this.s.enc?.active) return "J\xE1 existe um encontro ativo.";
    if (this.s.dun.active) return "Saia da masmorra primeiro.";
    if (this.s.training.active) return "Saia do campo de treinamento primeiro.";
    if (this.s.hero.hp <= 0 || this.s.hero.downUntil !== 0) return "O aventureiro est\xE1 ca\xEDdo.";
    return null;
  }
  // ---------- ciclo de vida ----------
  enter(id) {
    if (this.enterBlock(id) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    return this.open(id);
  }
  enterEndgame(id) {
    if (!this.w.endgame.combatFor(id) || this.enterBlock(id, true) !== null)
      return { ok: false, ticks: CONFIG.costs.invalid };
    return this.open(id);
  }
  open(id) {
    const d = encounterDef(id);
    const s2 = this.s;
    const [r, rng] = nextRandom(s2.rng);
    s2.rng = rng;
    void r;
    const e2 = {
      active: true,
      id,
      since: s2.tick,
      w: d.w,
      h: d.h,
      hx: d.hero[0],
      hy: d.hero[1],
      foes: [],
      nextFoe: 1,
      tele: [],
      nextTele: 1,
      timers: [],
      nextTimer: 1,
      phase: 1,
      status: "ACTIVE",
      until: 0,
      rng: nextRandom((s2.rng ^ 2246822507) >>> 0)[1],
      hist: [],
      invulnUntil: 0,
      lastTarget: 0,
      kills: 0,
      lost: 0,
      run: emptyRun()
    };
    s2.enc = e2;
    if (!this.w.endgame.combatFor(id)) this.meta(id).state = "ACTIVE";
    for (const sp of d.spawn) this.spawn(sp.type, sp.x, sp.y, 60);
    this.w.stats.encStarts++;
    this.w.rpgTouch();
    this.w.emit({ type: "ENC_STARTED", tick: s2.tick, id });
    this.w.refreshRpg();
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  leave() {
    if (!this.enc) return { ok: false, ticks: CONFIG.costs.invalid };
    if (this.w.isEncounterGuest) {
      this.s.enc = null;
      this.w.refreshRpg();
      return { ok: true, ticks: CONFIG.costs.enterTraining };
    }
    this.finish("LEFT");
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  meta(id) {
    const m2 = this.s.encMeta.done;
    return m2[id] ??= { state: "NOT_STARTED", wins: 0, defeats: 0, claimed: false, best: null, last: null };
  }
  /** Encerra o encontro (vitória, derrota ou saída). Recompensas únicas só uma vez por campanha. */
  finish(result) {
    const e2 = this.enc;
    if (!e2) return;
    const s2 = this.s;
    const d = encounterDef(e2.id);
    if (this.w.endgame.combatFor(e2.id)) {
      e2.active = false;
      this.w.clearEncounterParty();
      s2.enc = null;
      this.w.endgame.fightEnded(result, e2.run);
      this.w.rpgTouch();
      this.w.refreshRpg();
      this.w.emit({ type: "ENC_ENDED", tick: s2.tick, id: e2.id, result, ticks: s2.tick - e2.since });
      return;
    }
    const meta = this.meta(e2.id);
    const ticks = s2.tick - e2.since;
    let back = Math.floor(e2.lost / 2);
    for (const f of e2.foes) back += Math.floor((f.mem.stolen ?? 0) / 2);
    if (back > 0) this.w.deposit("coins", back);
    const rewards = {};
    let xp = 0;
    const recipes = [];
    let record2 = false;
    if (result === "VICTORY") {
      if (this.w.encounterParty().length > 1) this.w.guildObjective("guild_victory");
      meta.wins++;
      meta.state = "VICTORY";
      if (!meta.claimed) {
        meta.claimed = true;
        for (const k of RESOURCE_IDS) {
          const v = d.first.resources?.[k] ?? 0;
          if (v > 0) {
            this.w.deposit(k, v);
            rewards[k] = v;
          }
        }
        xp = d.first.xp ?? 0;
        for (const r of d.first.recipes ?? []) {
          if (!s2.encMeta.recipes.includes(r)) {
            s2.encMeta.recipes = [...s2.encMeta.recipes, r];
            recipes.push(r);
          }
        }
        meta.state = "REWARD_CLAIMED";
      }
      if (!meta.best || ticks < meta.best.ticks) {
        record2 = meta.best !== null;
        meta.best = { ticks, taken: e2.run.taken };
      }
      if (d.boss) this.w.stats.bossWins = [.../* @__PURE__ */ new Set([...this.w.stats.bossWins, e2.id])];
      this.w.stats.encWins = [.../* @__PURE__ */ new Set([...this.w.stats.encWins, e2.id])];
      if (e2.run.potions === 0 && d.boss)
        this.w.stats.bossNoPotion = [.../* @__PURE__ */ new Set([...this.w.stats.bossNoPotion, e2.id])];
      if (record2) this.w.stats.records++;
    } else if (result === "DEFEAT") {
      meta.defeats++;
      meta.state = "DEFEAT";
    } else if (meta.state === "ACTIVE") {
      meta.state = meta.claimed ? "REWARD_CLAIMED" : "NOT_STARTED";
    }
    meta.last = {
      result,
      ticks,
      dealt: e2.run.dealt,
      taken: e2.run.taken,
      casts: e2.run.casts,
      potions: e2.run.potions,
      dodges: e2.run.dodges,
      avoided: e2.run.avoided,
      kills: e2.run.kills,
      rewards,
      xp,
      recipes,
      record: record2
    };
    e2.active = false;
    this.w.clearEncounterParty();
    s2.enc = null;
    if (xp > 0) this.w.gainXp(xp);
    this.w.rpgTouch();
    this.w.refreshRpg();
    this.w.emit({
      type: "ENC_ENDED",
      tick: s2.tick,
      id: e2.id,
      result,
      ticks,
      ...s2.guild?.members.length ? { contextId: `encounter:${this.w.isEncounterGuest ? 1 : this.w.adventurerId}:${e2.id}` } : {}
    });
  }
  // ---------- entidades ----------
  spawn(type, x, y, delay) {
    const e2 = this.enc;
    const d = monsterDef(type);
    if (!d || e2.foes.length >= ENC_LIMITS.maxFoes) return null;
    const f = {
      id: e2.nextFoe++,
      type,
      x,
      y,
      hp: d.hp,
      maxHp: d.hp,
      state: "IDLE",
      since: this.tick,
      next: this.tick + delay,
      fx: [],
      mem: { act: this.tick + delay }
    };
    if (d.ai === "chameleon") {
      const [r, rng] = nextRandom(e2.rng);
      e2.rng = rng;
      f.mem.form = Math.floor(r * CHAMELEON_FORMS.length);
      f.mem.formNext = this.tick + (d.params.period ?? 400);
    }
    if (d.ai === "vampire") f.mem.regenNext = this.tick + (d.params.regenEvery ?? 50);
    e2.foes.push(f);
    this.w.emit({ type: "FOE_SPAWN", tick: this.tick, foe: f.id, kind: type, x, y, hp: f.hp });
    return f;
  }
  free(x, y) {
    const e2 = this.enc;
    if (x < 0 || y < 0 || x >= e2.w || y >= e2.h) return false;
    if (e2.hx === x && e2.hy === y || this.w.teamCell(x, y)) return false;
    return !e2.foes.some((f) => f.x === x && f.y === y);
  }
  /** Células livres perto de (x,y), em ordem fixa (anel por distância, depois N, L, S, O). */
  nearFree(x, y, n) {
    const out2 = [];
    for (let r = 1; r <= 3 && out2.length < n; r++)
      for (const [dx, dy] of [
        [0, r],
        [r, 0],
        [0, -r],
        [-r, 0],
        [r, r],
        [r, -r],
        [-r, -r],
        [-r, r]
      ]) {
        if (out2.length >= n) break;
        if (this.free(x + dx, y + dy) && !out2.some((c2) => c2[0] === x + dx && c2[1] === y + dy))
          out2.push([x + dx, y + dy]);
      }
    return out2;
  }
  setState(f, st) {
    if (f.state === st) return;
    f.state = st;
    f.since = this.tick;
    this.w.emit({ type: "FOE_STATE", tick: this.tick, foe: f.id, state: BEHAVIOR_NAMES[st] });
  }
  slowed(f) {
    return f.fx.some((x) => x.id === "slow" && x.until > this.tick);
  }
  slow(f, n) {
    return this.slowed(f) ? Math.floor(n * 3 / 2) : n;
  }
  effect(f, id) {
    return f.fx.find((x) => x.id === id && x.until > this.tick);
  }
  // ---------- resistências e dano ao monstro ----------
  /** Resistência efetiva (milésimos; negativa = vulnerável). É a mesma usada pelo sensor, pelo dano e pela interface. */
  resistance(f, type) {
    const d = monsterDef(f.type);
    let r = d.res[type] ?? 0;
    if (d.ai === "chameleon") r = CHAMELEON_FORMS[f.mem.form ?? 0].res[type] ?? 0;
    if (d.ai === "skeleton_emperor") {
      if (type === "physical" && this.exposed(f)) r = d.params.exposePhysical ?? 0;
      else if ((f.mem.shieldUntil ?? 0) > this.tick) r += 600;
    }
    if (d.ai === "mirror" && (f.mem.adaptUntil ?? 0) > this.tick && DAMAGE_TYPES[f.mem.adaptType ?? 0] === type)
      r += d.params.boost ?? 500;
    if (this.effect(f, "vulnerable")) r -= this.effect(f, "vulnerable").power;
    return Math.max(-1e3, Math.min(MAX_RES, r));
  }
  exposed(f) {
    return (f.mem.exposedUntil ?? 0) > this.tick;
  }
  aliveOf(type) {
    return this.enc.foes.filter((f) => f.type === type).length;
  }
  /** Aplica dano do aventureiro. Devolve o dano realmente causado. */
  hitFoe(f, raw, dtype, crit, byHero = true) {
    const e2 = this.enc;
    const d = monsterDef(f.type);
    if (e2.status === "PHASE_TRANSITION" && d.boss) {
      this.w.emit({
        type: "FOE_HIT",
        tick: this.tick,
        foe: f.id,
        damage: 0,
        damageType: dtype,
        crit: false,
        hp: f.hp,
        maxHp: f.maxHp
      });
      return 0;
    }
    let dmg = mitigate(raw, d.armor, this.resistance(f, dtype));
    if (dmg > 0) {
      if (this.exposed(f)) dmg = Math.floor(dmg * (1e3 + (d.params.exposeBonus ?? 500)) / 1e3);
      if (d.ai === "skeleton_emperor" && this.aliveOf("skeleton_guard") > 0)
        dmg = Math.max(1, Math.floor(dmg * (1e3 - (d.params.guardReduce ?? 0)) / 1e3));
      if (byHero && this.w.gear.switchBonus > 0 && e2.lastTarget !== 0 && e2.lastTarget !== f.id)
        dmg = Math.floor(dmg * (1e3 + this.w.gear.switchBonus) / 1e3);
    }
    let dealt = Math.min(dmg, f.hp);
    let hit2 = 0;
    if (d.boss && (d.ai === "slime_king" || d.ai === "skeleton_emperor") && e2.phase <= 2) {
      const thr = Math.ceil(f.maxHp * ENC_LIMITS.bossThresholds[e2.phase - 1] / 1e3);
      if (f.hp - dealt <= thr && f.hp > thr) {
        dealt = f.hp - thr;
        hit2 = 1;
      }
    }
    f.hp -= dealt;
    f.mem.hitAt = this.tick;
    f.mem.lastWeak = this.resistance(f, dtype) < 0 ? 1 : 0;
    if (byHero) {
      e2.run.dealt += dealt;
      e2.run.hits++;
      this.w.stats.encDamage += dealt;
    }
    this.w.emit({
      type: "FOE_HIT",
      tick: this.tick,
      foe: f.id,
      damage: dealt,
      damageType: dtype,
      crit,
      hp: f.hp,
      maxHp: f.maxHp
    });
    this.w.objDirty = true;
    if (hit2 === 1) this.phaseTo(f, e2.phase + 1);
    else if (f.hp <= 0) this.kill(f);
    return dealt;
  }
  kill(f) {
    const e2 = this.enc;
    const d = monsterDef(f.type);
    e2.foes = e2.foes.filter((x) => x !== f);
    e2.tele = e2.tele.filter((t2) => t2.foe !== f.id);
    e2.run.kills++;
    this.w.stats.foeKills++;
    if (f.mem.lastWeak) this.w.stats.weaknessKills++;
    this.w.rpgTouch();
    this.w.emit({ type: "FOE_DEFEATED", tick: this.tick, foe: f.id, kind: f.type, x: f.x, y: f.y });
    if (!this.w.endgame.combatFor(e2.id)) {
      for (const k of RESOURCE_IDS) {
        const v = d.loot[k] ?? 0;
        if (v > 0) this.w.deposit(k, v);
      }
      if (d.xp > 0) this.w.gainXp(d.xp);
    }
    if (f.mem.stolen) this.w.deposit("coins", f.mem.stolen);
    if (d.ai === "splitter") this.split(f, d);
    if (d.ai === "head" || d.ai === "hydra_boss") {
      e2.kills++;
      const at2 = this.tick + (d.params.regrow ?? 600);
      e2.timers.push({ at: at2, seq: e2.nextTimer++, type: f.type, x: f.x, y: f.y });
      if (d.ai === "hydra_boss") this.hydraPhase();
    }
    this.checkWin();
  }
  split(f, d) {
    const childId = d.params.child ?? 0;
    if (childId <= 0) return;
    const type = childId === 1 ? "splitter_medium" : "splitter_small";
    const spots = this.nearFree(f.x, f.y, 2);
    const kids = [];
    for (const [x, y] of spots) {
      const k = this.spawn(type, x, y, 80);
      if (k) kids.push(k.id);
    }
    if (kids.length < 2) this.w.stats.splitSkipped += 2 - kids.length;
    this.w.emit({ type: "FOE_SPLIT", tick: this.tick, foe: f.id, children: kids });
  }
  escape(f) {
    const e2 = this.enc;
    e2.foes = e2.foes.filter((x) => x !== f);
    e2.tele = e2.tele.filter((t2) => t2.foe !== f.id);
    e2.lost += f.mem.stolen ?? 0;
    this.w.emit({ type: "FOE_ESCAPED", tick: this.tick, foe: f.id });
    this.checkWin();
  }
  // ---------- fases ----------
  phaseTo(f, phase) {
    const e2 = this.enc;
    e2.phase = phase;
    e2.status = "PHASE_TRANSITION";
    e2.until = this.tick + ENC_LIMITS.transitionTicks;
    e2.tele = e2.tele.filter((t2) => t2.foe !== f.id);
    this.setState(f, "STUNNED");
    f.mem.act = e2.until + 20;
    f.next = e2.until;
    this.w.stats.phases++;
    this.w.emit({ type: "PHASE_CHANGED", tick: this.tick, phase, boss: f.type });
  }
  hydraPhase() {
    const e2 = this.enc;
    const want = e2.kills >= 3 ? 3 : e2.kills >= 1 ? 2 : 1;
    if (want <= e2.phase) return;
    e2.phase = want;
    e2.status = "PHASE_TRANSITION";
    e2.until = this.tick + ENC_LIMITS.transitionTicks;
    for (const f of e2.foes) {
      f.mem.act = Math.max(f.mem.act ?? 0, e2.until);
      if (want === 3) f.mem.syncNext = e2.until + (monsterDef(f.type).params.syncEvery ?? 800);
    }
    this.w.stats.phases++;
    this.w.emit({ type: "PHASE_CHANGED", tick: this.tick, phase: want, boss: "ancient_head" });
  }
  endTransition() {
    const e2 = this.enc;
    e2.status = "ACTIVE";
    for (const f of e2.foes) {
      const d = monsterDef(f.type);
      if (f.state === "STUNNED") this.setState(f, "IDLE");
      f.mem.act = Math.max(f.mem.act ?? 0, this.tick + 20);
      if (d.ai === "slime_king" && e2.phase === 2) f.mem.summonNext = this.tick + 30;
      if (d.ai === "skeleton_emperor") {
        if (e2.phase === 2) f.mem.guardNext = this.tick + 30;
        if (e2.phase === 3) f.mem.shieldNext = this.tick + 150;
      }
      f.next = this.nextOf(f);
    }
  }
  // ---------- vitória ----------
  checkWin() {
    const e2 = this.enc;
    if (!e2) return;
    const d = encounterDef(e2.id);
    const won = d.win === "clear" ? e2.foes.length === 0 : d.win === "heads" ? !e2.foes.some((f) => monsterDef(f.type).ai === "head" || monsterDef(f.type).ai === "hydra_boss") : !e2.foes.some((f) => monsterDef(f.type).boss);
    if (won) this.finish("VICTORY");
  }
  // ---------- ataques anunciados ----------
  announce(f, name, cells, windup, damage, dtype, extra = {}) {
    const e2 = this.enc;
    const inb2 = cells.filter(([x, y]) => x >= 0 && y >= 0 && x < e2.w && y < e2.h);
    const t2 = {
      id: e2.nextTele++,
      foe: f.id,
      name,
      cells: inb2,
      start: this.tick,
      impact: this.tick + this.slow(f, windup),
      damage,
      dtype,
      threat: inb2.some(([x, y]) => x === e2.hx && y === e2.hy),
      poison: extra.poison ?? 0,
      steal: extra.steal ?? 0,
      drain: extra.drain ?? 0
    };
    e2.tele.push(t2);
    this.setState(f, "TELEGRAPHING");
    f.mem.act = t2.impact + 1;
    this.w.stats.telegraphs++;
    this.w.emit({
      type: "TELEGRAPH",
      tick: this.tick,
      id: t2.id,
      foe: f.id,
      cells: inb2,
      impact: t2.impact,
      damage,
      damageType: dtype,
      name
    });
    return t2;
  }
  resolve(t2) {
    const e2 = this.enc;
    const f = e2.foes.find((x) => x.id === t2.foe);
    e2.tele = e2.tele.filter((x) => x !== t2);
    if (!f) return;
    const d = monsterDef(f.type);
    const inside = t2.cells.some(([x, y]) => x === e2.hx && y === e2.hy);
    const shielded = e2.invulnUntil > this.tick;
    const hit2 = inside && !shielded;
    const avoided = t2.threat && !hit2;
    this.w.emit({
      type: "TELEGRAPH_RESOLVED",
      tick: this.tick,
      id: t2.id,
      foe: f.id,
      hit: hit2,
      avoided,
      damage: t2.damage
    });
    if (avoided) {
      e2.run.avoided++;
      this.w.stats.avoided++;
      this.w.rpgTouch();
    }
    this.setState(f, "RECOVERING");
    const recover = this.slow(f, f.mem.recoverOverride || d.recover);
    f.mem.recoverOverride = 0;
    f.mem.act = this.tick + recover;
    if (d.ai === "vampire" || d.ai === "skeleton_emperor") f.mem.exposedUntil = this.tick + recover;
    else if (f.mem.exposeNext) {
      f.mem.exposedUntil = this.tick + recover;
      f.mem.exposeNext = 0;
    }
    if (this.w.state.guild) {
      const teamDamage = this.w.hitEncounterGuests(t2.cells, t2.damage, t2.dtype, d.name, t2.poison);
      e2.run.taken += teamDamage;
    }
    if (hit2) {
      const before = this.s.hero.hp;
      const dealt = this.w.damageHero(t2.damage, t2.dtype, d.name);
      e2.run.taken += dealt;
      this.w.stats.encTaken += dealt;
      if (!this.enc || this.s.hero.hp <= 0) return;
      void before;
      if (t2.poison > 0) this.w.applyEffect("poisoned", t2.poison, 500);
      if (t2.steal > 0) this.steal(f, d);
      if (t2.drain > 0 && dealt > 0) {
        const heal = Math.min(f.maxHp - f.hp, Math.floor(dealt * t2.drain / 1e3));
        if (heal > 0) {
          f.hp += heal;
          this.w.emit({ type: "FOE_HEAL", tick: this.tick, foe: f.id, amount: heal, hp: f.hp });
        }
      }
    }
    if (d.ai === "spider") {
      f.mem.retreatUntil = this.tick + (d.params.retreat ?? 150);
      this.setState(f, "RETREATING");
      f.mem.act = this.tick + this.slow(f, d.moveEvery);
    }
    if (d.ai === "goblin" && (f.mem.fleeing ?? 0) === 0) f.mem.fleeSteps = 0;
    this.refreshNext(f);
  }
  steal(f, d) {
    const cap = d.params.stealCap ?? 10;
    const room = cap - (f.mem.stolen ?? 0);
    const coins = this.s.coins - this.w.guildServices.reserved("coins");
    const amt = Math.max(0, Math.min(d.params.steal ?? 0, Math.floor(coins / 4), room));
    if (amt <= 0) return;
    this.s.coins -= amt;
    f.mem.stolen = (f.mem.stolen ?? 0) + amt;
    this.w.stats.stolen += amt;
    this.w.emit({ type: "STOLEN", tick: this.tick, foe: f.id, amount: amt });
  }
  // ---------- movimento dos monstros ----------
  stepToward(f) {
    const e2 = this.enc;
    const dx = e2.hx - f.x;
    const dy = e2.hy - f.y;
    const opts = [];
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (sx) opts.push([sx, 0]);
      if (sy) opts.push([0, sy]);
    } else {
      if (sy) opts.push([0, sy]);
      if (sx) opts.push([sx, 0]);
    }
    return this.tryMove(f, opts);
  }
  stepAway(f) {
    const e2 = this.enc;
    const dx = f.x - e2.hx;
    const dy = f.y - e2.hy;
    const opts = [];
    const sx = dx === 0 ? 0 : Math.sign(dx);
    const sy = dy === 0 ? 0 : Math.sign(dy);
    const horiz = sx ? [[sx, 0]] : [
      [1, 0],
      [-1, 0]
    ];
    const vert = sy ? [[0, sy]] : [
      [0, 1],
      [0, -1]
    ];
    if (Math.abs(dx) >= Math.abs(dy)) opts.push(...horiz, ...vert);
    else opts.push(...vert, ...horiz);
    const here = this.dist(f);
    return this.tryMove(
      f,
      opts.filter(([ox, oy]) => manhattan(f.x + ox, f.y + oy, e2.hx, e2.hy) > here)
    );
  }
  tryMove(f, opts) {
    for (const [ox, oy] of opts) {
      const nx = f.x + ox;
      const ny = f.y + oy;
      if (!this.free(nx, ny)) continue;
      const from = { x: f.x, y: f.y };
      f.x = nx;
      f.y = ny;
      this.w.emit({ type: "FOE_MOVED", tick: this.tick, foe: f.id, from, to: { x: nx, y: ny } });
      return true;
    }
    return false;
  }
  // ---------- inteligência: decisões ----------
  /** próximo evento do monstro = o mais cedo entre a próxima ação e seus temporizadores próprios */
  nextOf(f) {
    const d = monsterDef(f.type);
    let n = f.mem.act ?? this.tick + 1;
    if (d.ai === "chameleon") n = Math.min(n, f.mem.formNext ?? n);
    if (d.ai === "vampire") n = Math.min(n, f.mem.regenNext ?? n);
    if (d.ai === "slime_king" && this.enc.phase === 2) n = Math.min(n, f.mem.summonNext ?? n);
    if (d.ai === "skeleton_emperor") {
      if (this.enc.phase === 2) n = Math.min(n, f.mem.guardNext ?? n);
      if (this.enc.phase === 3)
        n = Math.min(
          n,
          f.mem.shieldNext ?? n,
          f.mem.shieldUntil && f.mem.shieldUntil > this.tick ? f.mem.shieldUntil : n
        );
    }
    if (d.ai === "hydra_boss" && this.enc.phase === 3 && f.mem.syncNext) n = Math.min(n, f.mem.syncNext);
    for (const x of f.fx) {
      n = Math.min(n, x.until, x.next || Infinity);
    }
    if (f.state === "STUNNED") n = Math.min(n, this.enc.until);
    return Math.max(n, this.tick + 1);
  }
  refreshNext(f) {
    f.next = this.nextOf(f);
  }
  runFoe(f) {
    const e2 = this.enc;
    const d = monsterDef(f.type);
    this.side(f, d);
    if (!this.enc || !e2.foes.includes(f)) return;
    if (e2.status === "PHASE_TRANSITION") {
      f.next = Math.max(this.tick + 1, e2.until);
      return;
    }
    if (this.tick >= (f.mem.act ?? 0) && f.state !== "TELEGRAPHING" && f.state !== "STUNNED")
      this.decide(f, d);
    if (this.enc && e2.foes.includes(f)) this.refreshNext(f);
  }
  /** Temporizadores independentes da ação (determinísticos, em ticks). */
  side(f, d) {
    const e2 = this.enc;
    if (d.ai === "chameleon" && this.tick >= (f.mem.formNext ?? Infinity)) {
      f.mem.form = ((f.mem.form ?? 0) + 1) % CHAMELEON_FORMS.length;
      f.mem.formNext = this.tick + (d.params.period ?? 400);
      this.w.stats.formChanges++;
      this.w.emit({ type: "FOE_FORM", tick: this.tick, foe: f.id, form: CHAMELEON_FORMS[f.mem.form].id });
    }
    if (d.ai === "vampire" && this.tick >= (f.mem.regenNext ?? Infinity)) {
      f.mem.regenNext = this.tick + (d.params.regenEvery ?? 50);
      if (f.hp < f.maxHp && this.tick - (f.mem.hitAt ?? -9999) >= (d.params.calm ?? 120)) {
        const heal = Math.min(f.maxHp - f.hp, d.params.regen ?? 3);
        f.hp += heal;
        this.w.emit({ type: "FOE_HEAL", tick: this.tick, foe: f.id, amount: heal, hp: f.hp });
      }
    }
    if (d.ai === "slime_king" && e2.phase === 2 && this.tick >= (f.mem.summonNext ?? Infinity)) {
      f.mem.summonNext = this.tick + (d.params.summonEvery ?? 500);
      const room = (d.params.addCap ?? 4) - this.aliveOf("slime_small");
      const n = Math.min(d.params.adds ?? 2, room);
      if (n > 0 && f.state !== "TELEGRAPHING") {
        this.setState(f, "SUMMONING");
        for (const [x, y] of this.nearFree(f.x, f.y, n)) this.spawn("slime_small", x, y, 60);
        f.mem.act = Math.max(f.mem.act ?? 0, this.tick + 40);
      }
    }
    if (d.ai === "skeleton_emperor") {
      if (e2.phase === 2 && this.tick >= (f.mem.guardNext ?? Infinity)) {
        f.mem.guardNext = this.tick + (d.params.guardEvery ?? 1100);
        const n = (d.params.guards ?? 2) - this.aliveOf("skeleton_guard");
        if (n > 0) {
          this.setState(f, "SUMMONING");
          for (const [x, y] of this.nearFree(f.x, f.y, n)) this.spawn("skeleton_guard", x, y, 70);
          f.mem.act = Math.max(f.mem.act ?? 0, this.tick + 40);
        }
      }
      if (e2.phase === 3 && this.tick >= (f.mem.shieldNext ?? Infinity)) {
        f.mem.shieldUntil = this.tick + (d.params.shieldFor ?? 200);
        f.mem.shieldNext = f.mem.shieldUntil + (d.params.shieldEvery ?? 700);
        this.w.emit({ type: "FOE_ADAPT", tick: this.tick, foe: f.id, adapt: "shield", on: true });
      }
      if ((f.mem.shieldUntil ?? 0) !== 0 && this.tick >= f.mem.shieldUntil) {
        f.mem.shieldUntil = 0;
        this.w.emit({ type: "FOE_ADAPT", tick: this.tick, foe: f.id, adapt: "shield", on: false });
      }
    }
    if (d.ai === "hydra_boss" && e2.phase === 3 && this.tick >= (f.mem.syncNext ?? Infinity)) {
      f.mem.syncNext = this.tick + (d.params.syncEvery ?? 800);
      if (f.state !== "TELEGRAPHING") {
        const cells = this.cross(e2.hx, e2.hy);
        this.announce(
          f,
          "Ataque sincronizado",
          cells,
          d.params.syncWindup ?? 240,
          Math.floor(d.damage * 12 / 10),
          d.dtype
        );
        f.mem.act = this.tick + (d.params.syncWindup ?? 240) + d.recover;
      }
    }
    if (d.ai === "mirror") this.mirrorWatch(f, d);
    for (const fx of f.fx) {
      while (fx.next !== 0 && fx.next <= this.tick && fx.next <= fx.until) {
        fx.next += effectDef(fx.id).period;
        if (fx.id === "burning") this.hitFoe(f, fx.power, "fire", false, false);
        if (!this.enc?.foes.includes(f)) return;
      }
    }
    if (f.fx.some((x) => x.until <= this.tick)) f.fx = f.fx.filter((x) => x.until > this.tick);
  }
  cross(x, y) {
    return [
      [x, y],
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1]
    ];
  }
  /** Espelho Sombrio: reage só ao histórico recente (limitado) do que o aventureiro JÁ fez. */
  mirrorWatch(f, d) {
    const e2 = this.enc;
    const win = d.params.window ?? 8;
    const h = e2.hist.slice(-win);
    const counts = /* @__PURE__ */ new Map();
    for (const k of h) counts.set(k, (counts.get(k) ?? 0) + 1);
    const active = (f.mem.adaptUntil ?? 0) > this.tick;
    const distinct = new Set(h.slice(-4)).size;
    if (active && distinct >= 3) {
      f.mem.adaptUntil = 0;
      f.mem.adaptCd = this.tick + 200;
      this.w.stats.adaptBroken++;
      this.w.rpgTouch();
      this.w.emit({ type: "FOE_ADAPT", tick: this.tick, foe: f.id, adapt: "none", on: false });
      return;
    }
    if (active || this.tick < (f.mem.adaptCd ?? 0)) return;
    const need = d.params.need ?? 5;
    let kind = null;
    let type = "physical";
    for (const [k, n] of counts) {
      if (k === "attack" && n >= need) {
        kind = "physical";
        type = "physical";
      } else if (k.startsWith("skill:") && n >= 3) {
        const sk = k.slice(6);
        const dm = this.w.skillDamageType(sk);
        if (dm) {
          kind = dm;
          type = dm;
        }
      }
    }
    if (kind) {
      f.mem.adaptType = DAMAGE_TYPES.indexOf(type);
      f.mem.adaptUntil = this.tick + (d.params.lasts ?? 300);
      this.w.emit({ type: "FOE_ADAPT", tick: this.tick, foe: f.id, adapt: type, on: true });
    }
  }
  decide(f, d) {
    const e2 = this.enc;
    this.w.stats.decisions++;
    const dist2 = this.dist(f);
    const heroCell = [e2.hx, e2.hy];
    const wait = (n, st = "IDLE") => {
      this.setState(f, st);
      f.mem.act = this.tick + n;
    };
    const chase = () => {
      if (this.stepToward(f)) {
        this.setState(f, "CHASING");
        f.mem.act = this.tick + this.slow(f, d.moveEvery);
      } else wait(20, "ALERT");
    };
    const melee = (cells = [heroCell], mult = 1e3, windup = d.windup) => {
      if (dist2 > d.perception) return wait(50);
      if (dist2 <= d.range) {
        this.announce(f, "Ataque", cells, windup, Math.floor(d.damage * mult / 1e3), d.dtype);
      } else chase();
    };
    switch (d.ai) {
      case "melee":
      case "splitter":
        return melee();
      case "chameleon": {
        const form = CHAMELEON_FORMS[f.mem.form ?? 0];
        if (dist2 > d.perception) return wait(50);
        if (dist2 <= d.range)
          this.announce(f, `Ataque ${form.name}`, [heroCell], d.windup, d.damage, form.dtype);
        else chase();
        return;
      }
      case "goblin": {
        if (f.hp * 1e3 < f.maxHp * (d.params.fleeAt ?? 350)) f.mem.fleeing = 1;
        if (f.mem.fleeing) {
          this.setState(f, "RETREATING");
          f.mem.fleeSteps = (f.mem.fleeSteps ?? 0) + 1;
          const edge = f.x === 0 || f.y === 0 || f.x === e2.w - 1 || f.y === e2.h - 1;
          if (f.mem.fleeSteps >= 4 && edge) return this.escape(f);
          if (this.stepAway(f)) f.mem.act = this.tick + this.slow(f, d.moveEvery);
          else if (dist2 <= d.range)
            this.announce(f, "Desespero", [heroCell], d.windup, d.damage, d.dtype, { steal: 0 });
          else f.mem.act = this.tick + this.slow(f, d.moveEvery);
          return;
        }
        if (dist2 > d.perception) return wait(50);
        if (dist2 <= d.range)
          this.announce(f, "Facada", [heroCell], d.windup, d.damage, d.dtype, { steal: d.params.steal ?? 0 });
        else chase();
        return;
      }
      case "archer": {
        const keep = d.params.keep ?? 3;
        if (dist2 > d.perception) return wait(50);
        if (dist2 < keep) {
          if (this.stepAway(f)) {
            this.setState(f, "RETREATING");
            f.mem.act = this.tick + this.slow(f, d.moveEvery);
          } else {
            this.setState(f, "RECOVERING");
            f.mem.act = this.tick + (d.params.stumble ?? 60);
          }
        } else if (dist2 <= d.range) this.announce(f, "Flecha", [heroCell], d.windup, d.damage, d.dtype);
        else chase();
        return;
      }
      case "alpha": {
        const near = e2.foes.filter(
          (x) => x.type === "wolf" && manhattan(x.x, x.y, f.x, f.y) <= (d.params.formation ?? 3)
        ).length;
        const inForm = near > 0 ? 1 : 0;
        if ((f.mem.form ?? -1) !== inForm) {
          f.mem.form = inForm;
          this.w.emit({
            type: "FOE_ADAPT",
            tick: this.tick,
            foe: f.id,
            adapt: "formation",
            on: inForm === 1
          });
        }
        const mult = inForm ? 1e3 + (d.params.bonus ?? 0) : 1e3 + (d.params.alone ?? 0);
        const windup = inForm ? Math.floor(d.windup * 8 / 10) : d.windup;
        return melee([heroCell], mult, windup);
      }
      case "vampire": {
        if (dist2 > d.perception) return wait(50);
        if (dist2 <= d.range)
          this.announce(f, "Mordida", [heroCell], d.windup, d.damage, d.dtype, {
            drain: d.params.drain ?? 1e3
          });
        else chase();
        return;
      }
      case "spider": {
        if (this.tick < (f.mem.retreatUntil ?? 0)) {
          if (this.stepAway(f)) {
            this.setState(f, "RETREATING");
            f.mem.act = this.tick + this.slow(f, d.moveEvery);
          } else wait(30, "RETREATING");
          return;
        }
        if (dist2 > d.perception) return wait(50);
        if (dist2 <= d.range)
          this.announce(f, "Mordida venenosa", [heroCell], d.windup, d.damage, d.dtype, {
            poison: d.params.poison ?? 3
          });
        else chase();
        return;
      }
      case "mirror":
        return melee();
      case "head":
      case "hydra_boss": {
        if (dist2 <= d.range) this.announce(f, "Mordida da Hidra", [heroCell], d.windup, d.damage, d.dtype);
        else wait(50);
        return;
      }
      case "slime_king": {
        if (e2.phase === 3) {
          f.mem.cyc = (f.mem.cyc ?? 0) + 1;
          if (f.mem.cyc % 3 === 0) {
            const r = d.params.shockRadius ?? 2;
            const cells = [];
            for (let x = f.x - r; x <= f.x + r; x++)
              for (let y = f.y - r; y <= f.y + r; y++) if (manhattan(x, y, f.x, f.y) <= r) cells.push([x, y]);
            f.mem.recoverOverride = d.params.shockRecover ?? 150;
            f.mem.exposeNext = 1;
            this.announce(
              f,
              "Onda de choque",
              cells,
              d.params.shockWindup ?? 200,
              Math.floor(d.damage * 15 / 10),
              "physical"
            );
            return;
          }
        }
        return melee();
      }
      case "skeleton_emperor": {
        if (e2.phase === 3) {
          const cells = [];
          for (let x = 0; x < e2.w; x++) cells.push([x, e2.hy]);
          for (let y = 0; y < e2.h; y++) if (y !== e2.hy) cells.push([e2.hx, y]);
          f.mem.recoverOverride = d.params.boltRecover ?? d.recover;
          this.announce(
            f,
            "Raio necrom\xE2ntico",
            cells,
            d.params.boltWindup ?? 220,
            Math.floor(d.damage * 12 / 10),
            "arcane"
          );
          return;
        }
        return melee();
      }
    }
  }
  // ---------- passo do relógio ----------
  /** Próximo tick em que algo acontece neste encontro (Infinity se nada). */
  due() {
    const e2 = this.enc;
    if (!e2) return Infinity;
    let n = Infinity;
    for (const f of e2.foes) n = Math.min(n, f.next);
    for (const t2 of e2.tele) n = Math.min(n, t2.impact);
    for (const t2 of e2.timers) n = Math.min(n, t2.at);
    if (e2.status === "PHASE_TRANSITION") n = Math.min(n, e2.until);
    return n;
  }
  step() {
    let e2 = this.enc;
    if (!e2) return;
    const tick2 = this.tick;
    if (e2.status === "PHASE_TRANSITION" && tick2 >= e2.until) this.endTransition();
    const due = e2.timers.filter((t2) => t2.at <= tick2).sort((a, b) => a.at - b.at || a.seq - b.seq);
    for (const t2 of due) {
      if (!this.enc) return;
      if (!this.free(t2.x, t2.y)) {
        t2.at = tick2 + 20;
        continue;
      }
      e2.timers = e2.timers.filter((x) => x !== t2);
      const d = monsterDef(t2.type);
      const f = this.spawn(t2.type, t2.x, t2.y, 60);
      if (f) {
        f.hp = Math.max(1, Math.floor(f.maxHp * (d.params.regrowHp ?? 500) / 1e3));
        if (d.ai === "hydra_boss" && e2.phase === 3) f.mem.syncNext = tick2 + (d.params.syncEvery ?? 800);
        this.w.emit({ type: "FOE_HEAL", tick: tick2, foe: f.id, amount: f.hp, hp: f.hp });
      }
    }
    const hits = e2.tele.filter((t2) => t2.impact <= tick2).sort((a, b) => a.impact - b.impact || a.id - b.id);
    for (const t2 of hits) {
      if (!this.enc) return;
      if (e2.tele.includes(t2)) this.resolve(t2);
    }
    for (const id of e2.foes.map((f) => f.id).sort((a, b) => a - b)) {
      if (!this.enc) return;
      const f = e2.foes.find((x) => x.id === id);
      if (f && f.next <= tick2) this.runFoe(f);
    }
    e2 = this.enc ?? void 0;
    if (e2) this.checkWin();
  }
  // ---------- ações do aventureiro ----------
  note(kind) {
    const e2 = this.enc;
    e2.hist.push(kind);
    if (e2.hist.length > ENC_LIMITS.history) e2.hist.shift();
  }
  fail(ticks) {
    this.enc.run.invalid++;
    this.w.stats.invalidAttacks++;
    return { ok: false, ticks };
  }
  /** Alvo nomeado ou, sem nome, o mais próximo dentro do alcance (empate: menor id). */
  pick(range, id) {
    const e2 = this.enc;
    if (!e2) return null;
    if (id !== void 0) {
      const f = this.foe(id);
      return f && this.dist(f) <= range ? f : null;
    }
    let best = null;
    for (const f of [...e2.foes].sort((a, b) => a.id - b.id))
      if (this.dist(f) <= range && (!best || this.dist(f) < this.dist(best))) best = f;
    return best;
  }
  attack(id) {
    const e2 = this.enc;
    const f = this.pick(1, id);
    if (!f) {
      this.w.emit({ type: "ATTACK_FAILED", tick: this.tick, x: e2.hx, y: e2.hy });
      return this.fail(this.w.scale(CONFIG.costs.attackMiss));
    }
    const roll = rollCrit(this.w.stat("critChance"), e2.rng);
    e2.rng = roll.rng;
    const base = this.w.stat("attack");
    const raw = roll.crit ? withCrit(base, this.w.stat("critMultiplier")) : base;
    this.note("attack");
    this.w.emit({ type: "HERO_STRIKE", tick: this.tick, foe: f.id, skill: "" });
    this.hitFoe(f, raw, "physical", roll.crit);
    e2.lastTarget = f.id;
    this.w.refreshRpg();
    return { ok: true, ticks: this.w.act(CONFIG.costs.attack) };
  }
  move(dir) {
    const e2 = this.enc;
    const [dx, dy] = DIRS[dir];
    const nx = e2.hx + dx;
    const ny = e2.hy + dy;
    if (!this.free(nx, ny)) return this.fail(CONFIG.costs.invalid);
    const from = { x: e2.hx, y: e2.hy };
    e2.hx = nx;
    e2.hy = ny;
    e2.run.moves++;
    this.note("move");
    this.w.emit({ type: "HERO_MOVED", tick: this.tick, from, to: { x: nx, y: ny }, kind: "move" });
    return { ok: true, ticks: this.w.act(CONFIG.costs.move, this.w.gear.moveCut) };
  }
  canMove(dir) {
    const e2 = this.enc;
    if (!e2) return false;
    const [dx, dy] = DIRS[dir];
    return this.free(e2.hx + dx, e2.hy + dy);
  }
  dodgeBlock() {
    if (!this.enc) return "no_encounter";
    if (!this.w.has("dodge")) return "locked";
    if (this.w.cooldownLeft("dodge") > 0) return "cooldown";
    return null;
  }
  dodge(dir) {
    if (this.dodgeBlock() !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const e2 = this.enc;
    const D = ENC_LIMITS.dodge;
    const [dx, dy] = DIRS[dir];
    let n = 0;
    while (n < D.distance && this.free(e2.hx + dx * (n + 1), e2.hy + dy * (n + 1))) n++;
    if (n === 0) return this.fail(CONFIG.costs.invalid);
    const from = { x: e2.hx, y: e2.hy };
    e2.hx += dx * n;
    e2.hy += dy * n;
    e2.invulnUntil = this.tick + D.invulnerable;
    this.s.skills.cd.dodge = this.tick + D.cooldown;
    e2.run.dodges++;
    this.w.stats.dodges++;
    this.w.rpgTouch();
    this.note("dodge");
    this.w.emit({ type: "HERO_MOVED", tick: this.tick, from, to: { x: e2.hx, y: e2.hy }, kind: "dodge" });
    return { ok: true, ticks: D.ticks };
  }
  /** Investida: avança em linha reta até ficar ao lado do alvo (alcance 3, caminho livre) e golpeia. */
  chargeBlock(id) {
    const e2 = this.enc;
    if (!e2) return "no_enemy";
    const f = id !== void 0 ? this.foe(id) : this.pick(99);
    if (!f) return "no_enemy";
    const dist2 = this.dist(f);
    if (dist2 < 2 || dist2 > ENC_LIMITS.charge.reach) return "range";
    if (f.x !== e2.hx && f.y !== e2.hy) return "range";
    const sx = Math.sign(f.x - e2.hx);
    const sy = Math.sign(f.y - e2.hy);
    for (let i = 1; i < dist2; i++) if (!this.free(e2.hx + sx * i, e2.hy + sy * i)) return "path";
    return null;
  }
  charge(id, raw, crit, dtype) {
    const e2 = this.enc;
    const f = id !== void 0 ? this.foe(id) : this.pick(ENC_LIMITS.charge.reach);
    const dist2 = this.dist(f);
    const sx = Math.sign(f.x - e2.hx);
    const sy = Math.sign(f.y - e2.hy);
    const from = { x: e2.hx, y: e2.hy };
    e2.hx += sx * (dist2 - 1);
    e2.hy += sy * (dist2 - 1);
    this.w.stats.charges++;
    this.note("skill:charge");
    this.w.emit({ type: "HERO_MOVED", tick: this.tick, from, to: { x: e2.hx, y: e2.hy }, kind: "charge" });
    this.hitFoe(f, raw, dtype, crit);
    e2.lastTarget = f.id;
    this.w.refreshRpg();
  }
  /** Habilidade de dano (chamada por World.cast já com mana paga). */
  castDamage(f, raw, dtype, crit, skill, effect) {
    const e2 = this.enc;
    this.note(`skill:${skill}`);
    e2.run.casts++;
    e2.run.skills[skill] = (e2.run.skills[skill] ?? 0) + 1;
    this.w.emit({ type: "HERO_STRIKE", tick: this.tick, foe: f.id, skill });
    this.hitFoe(f, raw, dtype, crit);
    e2.lastTarget = f.id;
    if (effect && this.enc?.foes.includes(f)) this.foeEffect(f, effect.effect, effect.power, effect.duration);
    this.w.refreshRpg();
  }
  noteSelfCast(skill) {
    const e2 = this.enc;
    if (!e2) return;
    this.note(`skill:${skill}`);
    e2.run.casts++;
    e2.run.skills[skill] = (e2.run.skills[skill] ?? 0) + 1;
  }
  noteItem() {
    const e2 = this.enc;
    if (!e2) return;
    this.note("item");
    e2.run.potions++;
  }
  foeEffect(f, id, power, duration) {
    const def = effectDef(id);
    if (!def) return;
    const until = this.tick + (duration ?? def.duration);
    const cur = f.fx.find((x) => x.id === id);
    if (cur) {
      cur.until = Math.max(cur.until, until);
      cur.power = Math.max(cur.power, power);
    } else f.fx.push({ id, until, next: def.period ? this.tick + def.period : 0, power });
    this.w.emit({ type: "EFFECT_APPLIED", tick: this.tick, effect: id, until });
    this.refreshNext(f);
  }
  // ---------- sensores ----------
  heads() {
    const e2 = this.enc;
    if (!e2) return [];
    return e2.foes.filter((f) => {
      const a = monsterDef(f.type).ai;
      return a === "head" || a === "hydra_boss";
    });
  }
  bossFoe() {
    const e2 = this.enc;
    if (!e2) return null;
    return e2.foes.find((f) => monsterDef(f.type).boss) ?? null;
  }
  bossHealth() {
    const e2 = this.enc;
    const d = e2 ? encounterDef(e2.id) : void 0;
    if (!e2 || !d || !d.boss) return null;
    if (d.win === "heads") return this.heads().reduce((a, f) => a + f.hp, 0);
    return this.bossFoe()?.hp ?? 0;
  }
  incoming() {
    const e2 = this.enc;
    return e2 ? [...e2.tele].sort((a, b) => a.impact - b.impact || a.id - b.id) : [];
  }
};

// packages/engine/src/facilities.ts
var MATERIALS = {
  gel: "Gel concentrado",
  alloy: "Liga \xF3ssea",
  refined: "Cristal refinado",
  core: "N\xFAcleo estabilizado",
  pure: "Ess\xEAncia purificada"
};
var BASE_SIZES = [5, 8, 12, 16, 32];
var BASE_LIMITS = { facilities: 80, jobs: 128, history: 128 };
var FACILITIES = {
  Headquarters: {
    name: "Quartel-general",
    category: "construction",
    description: "Autoriza expans\xF5es e projetos da base.",
    footprint: [2, 2],
    cost: { coins: 65, jelly: 16 },
    tech: "base_construction",
    ticks: 200,
    maxLevel: 5,
    silhouette: "keep"
  },
  Blacksmith: {
    name: "Ferreiro",
    category: "industrial",
    description: "Fabrica equipamentos usando o cat\xE1logo port\xE1til.",
    footprint: [2, 1],
    cost: { coins: 100, bones: 12 },
    tech: "base_industry",
    ticks: 245,
    maxLevel: 5,
    capacity: 3,
    energy: 2,
    silhouette: "forge"
  },
  Alchemist: {
    name: "Alquimista",
    category: "industrial",
    description: "Produz consum\xEDveis e catalisadores em lotes.",
    footprint: [1, 2],
    cost: { coins: 85, jelly: 30 },
    tech: "base_industry",
    ticks: 175,
    maxLevel: 5,
    capacity: 4,
    energy: 1,
    silhouette: "flask"
  },
  Refinery: {
    name: "Refinaria",
    category: "industrial",
    description: "Transforma materiais brutos em intermedi\xE1rios.",
    footprint: [2, 2],
    cost: { coins: 105, bones: 6, jelly: 18 },
    tech: "base_refining",
    ticks: 220,
    maxLevel: 5,
    capacity: 3,
    energy: 1,
    silhouette: "stacks"
  },
  RuneWorkshop: {
    name: "Oficina de Runas",
    category: "industrial",
    description: "Processa ess\xEAncia e aplica encantamentos.",
    footprint: [3, 2],
    cost: { coins: 160, crystals: 12, runes: 3 },
    refined: { refined: 3 },
    tech: "base_runes",
    ticks: 290,
    maxLevel: 5,
    capacity: 2,
    energy: 3,
    silhouette: "rune"
  },
  Warehouse: {
    name: "Armaz\xE9m",
    category: "logistics",
    description: "Amplia buffers e o estoque de energia e \xE1gua.",
    footprint: [2, 2],
    cost: { coins: 70, jelly: 20 },
    tech: "base_logistics",
    ticks: 180,
    maxLevel: 5,
    silhouette: "roof"
  },
  ArcaneTower: {
    name: "Torre Arcana",
    category: "energy",
    description: "Converte cristais e n\xFAcleos em energia armazenada.",
    footprint: [1, 2],
    cost: { coins: 110, crystals: 6 },
    tech: "base_energy",
    ticks: 220,
    maxLevel: 5,
    capacity: 2,
    silhouette: "tower"
  },
  Library: {
    name: "Biblioteca",
    category: "service",
    description: "Organiza pesquisas da \xE1rvore de conhecimento.",
    footprint: [2, 1],
    cost: { coins: 90, jelly: 25 },
    tech: "base_services",
    ticks: 180,
    maxLevel: 3,
    silhouette: "books"
  },
  Academy: {
    name: "Academia",
    category: "service",
    description: "Prepara integrantes no campo de treinamento.",
    footprint: [2, 2],
    cost: { coins: 120, bones: 10 },
    tech: "base_services",
    ticks: 200,
    maxLevel: 3,
    silhouette: "shield"
  },
  Sanctuary: {
    name: "Santu\xE1rio",
    category: "service",
    description: "Recupera aventureiros fora de combate.",
    footprint: [1, 2],
    cost: { coins: 95, water: 2 },
    tech: "base_services",
    ticks: 185,
    maxLevel: 3,
    silhouette: "altar"
  },
  SummoningChamber: {
    name: "C\xE2mara de Invoca\xE7\xE3o",
    category: "service",
    description: "Prepara suprimentos para a arena.",
    footprint: [2, 2],
    cost: { coins: 125, crystals: 8 },
    refined: { alloy: 2 },
    tech: "base_expeditions",
    ticks: 220,
    maxLevel: 3,
    capacity: 2,
    silhouette: "circle"
  },
  ExpeditionHall: {
    name: "Sala de Expedi\xE7\xF5es",
    category: "service",
    description: "Publica tarefas e re\xFAne suprimentos de expedi\xE7\xE3o.",
    footprint: [2, 1],
    cost: { coins: 100, bones: 12 },
    tech: "base_expeditions",
    ticks: 220,
    maxLevel: 3,
    capacity: 2,
    silhouette: "banner"
  },
  Portal: {
    name: "Portal",
    category: "service",
    description: "Organiza viagens aos s\xEDtios conhecidos.",
    footprint: [1, 2],
    cost: { coins: 120, crystals: 8 },
    refined: { core: 1 },
    tech: "base_expeditions",
    ticks: 245,
    maxLevel: 3,
    silhouette: "arch"
  },
  Treasury: {
    name: "Tesouraria",
    category: "service",
    description: "Administra limites de gasto sobre as moedas da campanha.",
    footprint: [1, 1],
    cost: { coins: 85, bones: 5 },
    tech: "base_trade",
    ticks: 150,
    maxLevel: 3,
    silhouette: "vault"
  },
  Market: {
    name: "Mercado",
    category: "trade",
    description: "Compra e vende materiais renov\xE1veis com comerciantes locais.",
    footprint: [2, 1],
    cost: { coins: 125, jelly: 22 },
    tech: "base_trade",
    ticks: 175,
    maxLevel: 3,
    silhouette: "awning"
  }
};
var FACILITY_IDS = Object.keys(FACILITIES);
function facilityDef(id) {
  return Object.hasOwn(FACILITIES, id) ? FACILITIES[id] : void 0;
}
function baseTerrain(x, y) {
  if (x === 0 || y === 0) return "path";
  return x >= 5 && y >= 5 && (x * 17 + y * 11) % 23 === 0 ? "obstacle" : "stone";
}
function footprint(type, rotated = false) {
  const [wide, high] = FACILITIES[type].footprint;
  return rotated ? [high, wide] : [wide, high];
}

// packages/engine/src/industryCatalog.ts
var INDUSTRY_RECIPES = [
  ...RECIPES.map((r) => ({
    ...r,
    facility: r.out.kind === "gear" ? "Blacksmith" : "Alchemist",
    energy: r.out.kind === "gear" ? 2 : 1,
    maxBatch: r.unlock ? r.maxBatch : Math.max(r.maxBatch, r.out.kind === "item" ? 10 : 3)
  })),
  {
    id: "catalyst_batch",
    constant: "CatalystBatch",
    name: "Catalisadores",
    facility: "Alchemist",
    tech: "catalysts",
    cost: CONFIG.catalyst.recipe,
    ticks: 140,
    energy: 2,
    maxBatch: CONFIG.catalyst.maxBatch,
    out: { kind: "resource", id: "catalyst", units: CONFIG.catalyst.yield }
  },
  {
    id: "concentrated_gel",
    constant: "ConcentratedGel",
    name: "Gel concentrado",
    facility: "Refinery",
    tech: "base_refining",
    cost: { jelly: 6 },
    ticks: 80,
    energy: 0,
    maxBatch: 10,
    out: { kind: "material", id: "gel", units: 1 }
  },
  {
    id: "bone_alloy",
    constant: "BoneAlloy",
    name: "Liga \xF3ssea",
    facility: "Refinery",
    tech: "base_refining",
    cost: { bones: 3, crystals: 1 },
    material: { gel: 1 },
    ticks: 100,
    energy: 1,
    maxBatch: 8,
    out: { kind: "material", id: "alloy", units: 1 }
  },
  {
    id: "refined_crystal",
    constant: "RefinedCrystal",
    name: "Cristal refinado",
    facility: "Refinery",
    tech: "base_refining",
    cost: { crystals: 4 },
    material: { alloy: 1 },
    ticks: 120,
    energy: 2,
    maxBatch: 8,
    out: { kind: "material", id: "refined", units: 1 }
  },
  {
    id: "stabilized_core",
    constant: "StabilizedCore",
    name: "N\xFAcleo estabilizado",
    facility: "Refinery",
    tech: "base_refining",
    cost: { cores: 2, runes: 1 },
    material: { refined: 1 },
    ticks: 170,
    energy: 3,
    maxBatch: 4,
    out: { kind: "material", id: "core", units: 1 }
  },
  {
    id: "purified_essence",
    constant: "PurifiedEssence",
    name: "Ess\xEAncia purificada",
    facility: "RuneWorkshop",
    tech: "base_runes",
    cost: { essence: 3, runes: 1 },
    material: { refined: 1 },
    ticks: 170,
    energy: 3,
    maxBatch: 4,
    out: { kind: "material", id: "pure", units: 1 }
  },
  {
    id: "arcane_charge",
    constant: "ArcaneCharge",
    name: "Carga arcana",
    facility: "ArcaneTower",
    tech: "base_energy",
    cost: { crystals: 3, cores: 1 },
    ticks: 200,
    energy: 0,
    maxBatch: 5,
    out: { kind: "resource", id: "energy", units: 8 }
  },
  {
    id: "summoning_reagents",
    constant: "SummoningReagents",
    name: "Reagentes de invoca\xE7\xE3o",
    facility: "SummoningChamber",
    tech: "base_expeditions",
    cost: { jelly: 6, bones: 3, crystals: 2 },
    material: { pure: 1 },
    ticks: 130,
    energy: 1,
    maxBatch: 5,
    out: { kind: "resource", id: "catalyst", units: 5 }
  },
  {
    id: "travel_rations",
    constant: "TravelRations",
    name: "Po\xE7\xF5es para expedi\xE7\xE3o",
    facility: "ExpeditionHall",
    tech: "base_expeditions",
    cost: { jelly: 4, bones: 1 },
    material: { gel: 1 },
    ticks: 75,
    energy: 1,
    maxBatch: 8,
    out: { kind: "item", id: "minor_health" }
  }
];
var lookup = new Map(INDUSTRY_RECIPES.map((recipe) => [recipe.id, recipe]));
var industryRecipe = (id) => lookup.get(id);
var industryConstant = (name) => INDUSTRY_RECIPES.find((recipe) => recipe.constant === name)?.id;

// packages/engine/src/challenges/artifacts.ts
var ALL = [
  "snake",
  "sokoban",
  "tetromino",
  "runes",
  "mirrors",
  "towers",
  "circuits",
  "sudoku",
  "chess",
  "life"
];
var ARTIFACTS = [
  {
    id: "snake_crown",
    constant: "SnakeCrown",
    name: "Coroa da Serpente",
    description: "Permite conduzir a Serpente Ancestral e colher escamas ancestrais.",
    origin: "Forjada com fragmentos de artefato (a primeira vit\xF3ria em qualquer desafio Aprendiz d\xE1 3).",
    rarity: "raro",
    requires: ["serpent_crown"],
    cost: { coins: 300, fragments: 3 },
    effects: "Libera enter_challenge(Challenge.Snake). N\xE3o transforma o aventureiro: s\xF3 vale dentro do desafio.",
    contexts: ["snake"],
    restrictions: "N\xE3o \xE9 modificador: n\xE3o ocupa o espa\xE7o de artefato ativo.",
    concept: "Planejamento de caminhos, ciclos hamiltonianos",
    modifier: false,
    color: "#7dd87d",
    glyph: "\u265B"
  },
  {
    id: "hourglass",
    constant: "Hourglass",
    name: "Ampulheta Arcana",
    description: "A tentativa tem prazo em ticks a partir da entrada; perder o prazo \xE9 derrota.",
    origin: "Forjada com escamas ancestrais.",
    rarity: "comum",
    requires: ["artifact_binding"],
    cost: { scales: 6 },
    effects: "Prazo: Aprendiz 4.000, Especialista 8.000, Mestre 16.000 ticks. get_challenge_deadline() informa o tick limite.",
    contexts: ALL,
    restrictions: "Nunca altera o rel\xF3gio da campanha nem volta no tempo.",
    concept: "Prazos, agendamento, planejamento",
    modifier: true,
    color: "#e0af68",
    glyph: "\u231B"
  },
  {
    id: "inverse_mirror",
    constant: "InverseMirror",
    name: "Espelho do Inverso",
    description: "Dentro do desafio, Norte vira Sul e Leste vira Oeste.",
    origin: "Forjado com escamas ancestrais.",
    rarity: "comum",
    requires: ["artifact_binding"],
    cost: { scales: 4 },
    effects: "move/can_move transformam a dire\xE7\xE3o. get_direction_transform(North) devolve a dire\xE7\xE3o real.",
    contexts: ["snake", "sokoban"],
    restrictions: "N\xE3o vale na arena de produ\xE7\xE3o nem em masmorras.",
    concept: "Transforma\xE7\xF5es espaciais",
    modifier: true,
    color: "#7aa2f7",
    glyph: "\u21C5"
  },
  {
    id: "chaos_compass",
    constant: "ChaosCompass",
    name: "B\xFAssola do Caos",
    description: "A cada 12 movimentos, as dire\xE7\xF5es giram 90\xB0 no sentido hor\xE1rio.",
    origin: "Forjada com escamas e um fragmento.",
    rarity: "raro",
    requires: ["artifact_binding"],
    cost: { scales: 8, fragments: 1 },
    effects: "Transforma\xE7\xE3o determin\xEDstica e observ\xE1vel por get_direction_transform().",
    contexts: ["snake", "sokoban"],
    restrictions: "Sem aleatoriedade: o estado depende s\xF3 do n\xFAmero de movimentos.",
    concept: "Estado, recalcular caminhos",
    modifier: true,
    color: "#bb9af7",
    glyph: "\u2723"
  },
  {
    id: "scarcity_relic",
    constant: "ScarcityRelic",
    name: "Rel\xEDquia da Escassez",
    description: "Or\xE7amento de movimentos, giros ou ouro reduzido.",
    origin: "Forjada com fragmentos e escamas.",
    rarity: "raro",
    requires: ["artifact_binding"],
    cost: { scales: 4, fragments: 2 },
    effects: "Serpente: 6\xB7lado\xB2 movimentos. Sokoban: 2\xD7 a solu\xE7\xE3o m\xEDnima. Espelhos: giros m\xEDnimos + 1. Cerco: 70% do ouro.",
    contexts: ["snake", "sokoban", "mirrors", "towers"],
    restrictions: "N\xE3o remove nada da campanha: o or\xE7amento existe s\xF3 na tentativa.",
    concept: "Otimiza\xE7\xE3o, aloca\xE7\xE3o, algoritmos gulosos",
    modifier: true,
    color: "#f7768e",
    glyph: "\u2696"
  },
  {
    id: "gravity_ring",
    constant: "GravityRing",
    name: "Anel da Gravidade",
    description: "O guardi\xE3o desliza at\xE9 encontrar um obst\xE1culo (pode empurrar o bloco onde parar).",
    origin: "Forjado com escamas ancestrais.",
    rarity: "raro",
    requires: ["artifact_binding", "rune_blocks"],
    cost: { scales: 10 },
    effects: "Sokoban com deslizamento. C\xE2maras sem solu\xE7\xE3o nessa regra s\xE3o recusadas na entrada.",
    contexts: ["sokoban"],
    restrictions: "Nunca atravessa paredes nem blocos.",
    concept: "Busca de estados, simula\xE7\xE3o",
    modifier: true,
    color: "#9ece6a",
    glyph: "\u25CE"
  },
  {
    id: "resonance_orb",
    constant: "ResonanceOrb",
    name: "Orbe da Resson\xE2ncia",
    description: "Girar um espelho tamb\xE9m gira os espelhos ressonantes pr\xF3ximos (at\xE9 3 c\xE9lulas).",
    origin: "Forjado com escamas ancestrais.",
    rarity: "raro",
    requires: ["artifact_binding", "mirror_optics"],
    cost: { scales: 8 },
    effects: "get_resonance_links(id) lista os espelhos ligados. Salas sem solu\xE7\xE3o s\xE3o recusadas.",
    contexts: ["mirrors"],
    restrictions: "N\xE3o escolhe a configura\xE7\xE3o: s\xF3 acopla os giros.",
    concept: "Grafos, sistemas acoplados, otimiza\xE7\xE3o combinat\xF3ria",
    modifier: true,
    color: "#2ac3de",
    glyph: "\u25C9"
  },
  {
    id: "silence_seal",
    constant: "SilenceSeal",
    name: "Selo do Sil\xEAncio",
    description: "Durante a tentativa, o aventureiro s\xF3 envia 5 mensagens da guilda, cada uma custando +20 ticks.",
    origin: "Forjado com fragmentos.",
    rarity: "raro",
    requires: ["artifact_binding"],
    cost: { fragments: 3 },
    effects: "send_message/broadcast_message limitados enquanto o desafio estiver ativo.",
    contexts: ALL,
    restrictions: "Nunca impede parar scripts nem as a\xE7\xF5es administrativas da interface.",
    concept: "Protocolos, comunica\xE7\xE3o eficiente",
    modifier: true,
    color: "#a9b1d6",
    glyph: "\u2298"
  },
  {
    id: "fractal_fragment",
    constant: "FractalFragment",
    name: "Fragmento Fractal",
    description: "No aut\xF4mato, o objetivo vira desenhar o tapete fractal de ordem 2 (ou 3 no Mestre).",
    origin: "Forjado com escamas ancestrais.",
    rarity: "lend\xE1rio",
    requires: ["artifact_binding", "automata"],
    cost: { scales: 12 },
    effects: "get_fractal_order() informa a ordem; o tabuleiro tem 3^ordem de lado.",
    contexts: ["life"],
    restrictions: "Profundidade m\xE1xima 3 (27\xD727).",
    concept: "Recursividade, divis\xE3o e conquista",
    modifier: true,
    color: "#ff9e64",
    glyph: "\u2756"
  },
  {
    id: "automaton_heart",
    constant: "AutomatonHeart",
    name: "Cora\xE7\xE3o do Aut\xF4mato",
    description: "Troca a regra das c\xE9lulas para B36/S23 (nasce com 3 ou 6 vizinhas).",
    origin: "Forjado com escamas e fragmentos.",
    rarity: "lend\xE1rio",
    requires: ["artifact_binding", "automata"],
    cost: { scales: 10, fragments: 2 },
    effects: "get_automaton_rule() devolve ([3, 6], [2, 3]).",
    contexts: ["life"],
    restrictions: "Mesmos limites de gera\xE7\xF5es e de tabuleiro.",
    concept: "Regras alternativas, sistemas din\xE2micos",
    modifier: true,
    color: "#ff5555",
    glyph: "\u2665"
  }
];
var byId5 = new Map(ARTIFACTS.map((a) => [a.id, a]));
var artifactDef = (id) => byId5.get(id);

// packages/engine/src/challenges/core.ts
var DIFFICULTIES = ["apprentice", "expert", "master"];
var DIFFICULTY_NAME = {
  apprentice: "Aprendiz",
  expert: "Especialista",
  master: "Mestre"
};
var DIRS2 = ["North", "East", "South", "West"];
var VEC = {
  North: [0, -1],
  East: [1, 0],
  South: [0, 1],
  West: [-1, 0]
};
var tup = (...items) => ({ t: items });
var en = (type, name) => ({ e: [type, name] });
var xy = (x, y) => tup(x, y);
var ChallengeError = class extends Error {
};
function rngFrom(seed) {
  return { s: (seed ^ 2654435769) >>> 0 };
}
function rand(r) {
  const [v, nx] = nextRandom(r.s);
  r.s = nx;
  return v;
}
var randInt = (r, n) => Math.floor(rand(r) * n);
function shuffle(r, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(r, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function int(name, v, lo, hi) {
  if (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi) return v;
  throw new ChallengeError(`${name}() espera um inteiro entre ${lo} e ${hi}.`);
}
function dirArg(name, v) {
  if (typeof v === "string" && DIRS2.includes(v)) return v;
  throw new ChallengeError(`${name}() espera uma dire\xE7\xE3o: North, East, South ou West.`);
}
function cellArg(name, a, w, h) {
  const x = a[0];
  const y = a[1];
  if (typeof x === "number" && typeof y === "number" && Number.isInteger(x) && Number.isInteger(y)) {
    if (x < 0 || y < 0 || x >= w || y >= h)
      throw new ChallengeError(`${name}(): (${x}, ${y}) est\xE1 fora do tabuleiro ${w}\xD7${h}.`);
    return [x, y];
  }
  throw new ChallengeError(`${name}() espera coordenadas inteiras x, y.`);
}
function pointArg(name, v, w, h) {
  const items = Array.isArray(v) ? v : v && typeof v === "object" && "t" in v ? v.t : null;
  if (!items || items.length !== 2) throw new ChallengeError(`${name}() espera uma posi\xE7\xE3o (x, y).`);
  return cellArg(name, items, w, h);
}
var ROT = ["North", "East", "South", "West"];
function transformDir(d, artifact, moves, period = 12) {
  if (artifact === "inverse_mirror") return ROT[(ROT.indexOf(d) + 2) % 4];
  if (artifact === "chaos_compass") return ROT[(ROT.indexOf(d) + Math.floor(moves / period)) % 4];
  return d;
}

// packages/engine/src/challenges/circuits.ts
var GATES = ["And", "Or", "Not", "Xor", "Nand", "Nor"];
var ARITY = { And: 2, Or: 2, Not: 1, Xor: 2, Nand: 2, Nor: 2 };
var EVAL = {
  And: (a, b) => a && b,
  Or: (a, b) => a || b,
  Not: (a) => !a,
  Xor: (a, b) => a !== b,
  Nand: (a, b) => !(a && b),
  Nor: (a, b) => !(a || b)
};
var PUZZLES = {
  apprentice: [
    {
      label: "Inversor (NOT)",
      inputs: 1,
      outputs: [(i) => !i[0]],
      allowed: ["Not", "And", "Or"],
      maxParts: 2
    },
    {
      label: "A e n\xE3o B",
      inputs: 2,
      outputs: [(i) => i[0] && !i[1]],
      allowed: ["Not", "And", "Or"],
      maxParts: 3
    },
    {
      label: "Maioria de 3",
      inputs: 3,
      outputs: [(i) => i.filter(Boolean).length >= 2],
      allowed: ["And", "Or", "Not"],
      maxParts: 6
    }
  ],
  expert: [
    {
      label: "XOR com AND/OR/NOT",
      inputs: 2,
      outputs: [(i) => i[0] !== i[1]],
      allowed: ["And", "Or", "Not"],
      maxParts: 5
    },
    {
      label: "Meio-somador",
      inputs: 2,
      outputs: [(i) => i[0] !== i[1], (i) => i[0] && i[1]],
      allowed: ["And", "Or", "Not", "Xor"],
      maxParts: 4
    },
    {
      label: "Comparador (A > B, A = B)",
      inputs: 2,
      outputs: [(i) => i[0] && !i[1], (i) => i[0] === i[1]],
      allowed: ["And", "Or", "Not", "Xor", "Nor"],
      maxParts: 6
    }
  ],
  master: [
    {
      label: "Somador completo s\xF3 com NAND",
      inputs: 3,
      outputs: [(i) => i[0] !== i[1] !== i[2], (i) => i.filter(Boolean).length >= 2],
      allowed: ["Nand"],
      maxParts: 12
    },
    {
      label: "Seletor 2:1 (S ? B : A)",
      inputs: 3,
      outputs: [(i) => i[2] ? i[1] : i[0]],
      allowed: ["Nand", "Not"],
      maxParts: 5
    }
  ]
};
var puzzleOf = (g2) => PUZZLES[g2.d][g2.level - 1] ?? PUZZLES[g2.d][0];
function evaluate(parts, inputs) {
  const byId7 = new Map(parts.map((p) => [p.id, p]));
  const indeg = /* @__PURE__ */ new Map();
  const users = /* @__PURE__ */ new Map();
  for (const p of parts) {
    indeg.set(p.id, p.src.length);
    for (const s2 of p.src) {
      if (s2 === null)
        throw new ChallengeError(
          `O componente ${p.id} (${p.kind}) tem uma entrada sem fio. Ligue-a com connect_components().`
        );
      users.set(s2, [...users.get(s2) ?? [], p.id]);
    }
  }
  const val = {};
  const q = parts.filter((p) => p.src.length === 0).map((p) => p.id);
  let done = 0;
  while (q.length) {
    const id = q.shift();
    const p = byId7.get(id);
    done++;
    if (p.kind === "in") val[id] = inputs[id - 1] ?? false;
    else if (p.kind === "out") val[id] = val[p.src[0]];
    else val[id] = EVAL[p.kind](val[p.src[0]], val[p.src[1] ?? p.src[0]]);
    for (const u of users.get(id) ?? []) {
      indeg.set(u, indeg.get(u) - 1);
      if (indeg.get(u) === 0) q.push(u);
    }
  }
  if (done < parts.length)
    throw new ChallengeError(
      "Ciclo combinacional: um sinal depende dele mesmo. Circuitos sem mem\xF3ria n\xE3o podem ter la\xE7os."
    );
  return val;
}
var circuitsRules = {
  kind: "circuits",
  levels: {
    apprentice: PUZZLES.apprentice.map((p) => ({ label: p.label })),
    expert: PUZZLES.expert.map((p) => ({ label: p.label })),
    master: PUZZLES.master.map((p) => ({ label: p.label }))
  },
  create(d, level) {
    const P = PUZZLES[d][level - 1] ?? PUZZLES[d][0];
    const parts = [];
    for (let i = 0; i < P.inputs; i++) parts.push({ id: i + 1, kind: "in", x: 0, y: i * 2, src: [] });
    P.outputs.forEach(
      (_, j) => parts.push({ id: P.inputs + j + 1, kind: "out", x: 11, y: j * 2, src: [null] })
    );
    return {
      d,
      level: PUZZLES[d][level - 1] ? level : 1,
      inputs: P.inputs,
      outputs: P.outputs.length,
      allowed: [...P.allowed],
      maxParts: P.maxParts,
      parts,
      set: Array(P.inputs).fill(false),
      values: {},
      solved: false,
      submits: 0
    };
  },
  status: (g2) => g2.solved ? "VICTORY" : "ACTIVE",
  score: (g2) => Math.max(0, 500 - (g2.parts.length - g2.inputs - g2.outputs) * 25 - g2.submits * 10),
  view: (g2) => ({
    w: 12,
    h: 8,
    parts: g2.parts,
    values: g2.values,
    set: g2.set,
    allowed: g2.allowed,
    maxParts: g2.maxParts
  }),
  api: {
    get_inputs: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.parts.filter((p) => p.kind === "in").map((p) => p.id)
    },
    get_outputs: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.parts.filter((p) => p.kind === "out").map((p) => p.id)
    },
    get_allowed_components: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.allowed.map((k) => ({ e: ["Component", k] }))
    },
    get_component_limit: { arity: [0, 0], cost: "sense", fn: (g2) => g2.maxParts },
    place_component: {
      arity: [1, 3],
      cost: "action",
      acts: true,
      fn(g2, a) {
        const k = a[0];
        if (typeof k !== "string" || !GATES.includes(k))
          throw new ChallengeError("place_component() espera um componente, como Component.And.");
        if (!g2.allowed.includes(k))
          throw new ChallengeError(`Este circuito s\xF3 aceita: ${g2.allowed.join(", ")}.`);
        if (g2.parts.length - g2.inputs - g2.outputs >= g2.maxParts)
          throw new ChallengeError(`Limite de ${g2.maxParts} portas neste circuito.`);
        const x = a.length > 1 ? int("place_component", a[1], 1, 10) : 1 + g2.parts.length % 10;
        const y = a.length > 2 ? int("place_component", a[2], 0, 7) : Math.floor(g2.parts.length / 10);
        const id = Math.max(...g2.parts.map((p) => p.id)) + 1;
        g2.parts.push({ id, kind: k, x, y, src: Array(ARITY[k]).fill(null) });
        return id;
      }
    },
    connect_components: {
      arity: [2, 3],
      cost: "action",
      acts: true,
      fn(g2, a) {
        const s2 = int("connect_components", a[0], 1, 999);
        const d = int("connect_components", a[1], 1, 999);
        const src = g2.parts.find((p) => p.id === s2);
        const dst = g2.parts.find((p) => p.id === d);
        if (!src || !dst) throw new ChallengeError("connect_components(): componente inexistente.");
        if (src.kind === "out") throw new ChallengeError("Uma sa\xEDda n\xE3o alimenta outros componentes.");
        if (dst.kind === "in") throw new ChallengeError("Uma entrada n\xE3o recebe fios.");
        const slot = a.length > 2 ? int("connect_components", a[2], 0, dst.src.length - 1) : dst.src.indexOf(null);
        if (slot < 0)
          throw new ChallengeError(
            `O componente ${d} j\xE1 tem todas as entradas ligadas (informe a entrada 0 ou 1 para trocar).`
          );
        dst.src[slot] = s2;
        return true;
      }
    },
    set_input: {
      arity: [2, 2],
      cost: "sense",
      fn(g2, a) {
        const i = int("set_input", a[0], 1, g2.inputs);
        if (typeof a[1] !== "boolean") throw new ChallengeError("set_input() espera True ou False.");
        g2.set[i - 1] = a[1];
        return true;
      }
    },
    simulate_circuit: {
      arity: [0, 0],
      cost: "action",
      fn(g2) {
        g2.values = evaluate(g2.parts, g2.set);
        return true;
      }
    },
    get_output: {
      arity: [1, 1],
      cost: "sense",
      fn(g2, a) {
        const id = int("get_output", a[0], 1, 999);
        if (!(id in g2.values)) return null;
        return g2.values[id];
      }
    },
    submit_circuit: {
      arity: [0, 0],
      cost: "action",
      acts: true,
      fn(g2) {
        g2.submits++;
        const P = puzzleOf(g2);
        let wrong = 0;
        for (let m2 = 0; m2 < 1 << g2.inputs; m2++) {
          const ins = Array.from({ length: g2.inputs }, (_, k) => !!(m2 & 1 << k));
          const v = evaluate(g2.parts, ins);
          P.outputs.forEach((f, j) => {
            if (v[g2.inputs + j + 1] !== f(ins)) wrong++;
          });
        }
        g2.solved = wrong === 0;
        return tup(g2.solved, wrong);
      }
    }
  }
};

// packages/engine/src/challenges/towers.ts
var TOWERS = ["Physical", "Arcane", "Frost", "Blast", "Beacon"];
var TOWER_STATS = {
  Physical: { dmg: 6, range: 2, cd: 10, cost: 40 },
  Arcane: { dmg: 10, range: 3, cd: 18, cost: 60 },
  // ignora armadura
  Frost: { dmg: 2, range: 2, cd: 12, cost: 50 },
  // lentidão: dobra o tempo por passo durante 30 ticks
  Blast: { dmg: 5, range: 2, cd: 24, cost: 70 },
  // atinge todos a 1 célula do alvo
  Beacon: { dmg: 0, range: 1, cd: 0, cost: 60 }
  // +50% de dano nas torres vizinhas (não ataca)
};
var ENEMIES2 = {
  grunt: { hp: 22, armor: 0, step: 8, bounty: 6 },
  armored: { hp: 34, armor: 4, step: 10, bounty: 10 },
  swift: { hp: 14, armor: 0, step: 4, bounty: 7 }
};
var line = (pts) => {
  const out2 = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [tx, ty] = pts[i];
    let [x, y] = out2[out2.length - 1];
    while (x !== tx || y !== ty) {
      x += Math.sign(tx - x);
      if (x === tx) y += Math.sign(ty - y);
      out2.push([x, y]);
    }
  }
  return out2;
};
var W = (n, k) => Array(n).fill(k);
var MAPS = {
  apprentice: [
    {
      label: "Vale reto \xB7 3 ondas",
      w: 10,
      h: 6,
      path: line([
        [0, 2],
        [9, 2]
      ]),
      gold: 140,
      waves: [W(4, "grunt"), W(6, "grunt"), [...W(4, "grunt"), ...W(3, "swift")]],
      interval: 240,
      hp: 10
    }
  ],
  expert: [
    {
      label: "Serpentina \xB7 5 ondas",
      w: 10,
      h: 8,
      path: line([
        [0, 1],
        [7, 1],
        [7, 4],
        [2, 4],
        [2, 7]
      ]),
      gold: 160,
      waves: [
        W(6, "grunt"),
        [...W(4, "grunt"), ...W(2, "armored")],
        W(8, "swift"),
        [...W(4, "armored"), ...W(4, "swift")],
        W(6, "armored")
      ],
      interval: 260,
      hp: 10
    }
  ],
  master: [
    {
      label: "Espiral \xB7 7 ondas",
      w: 12,
      h: 10,
      path: line([
        [0, 0],
        [11, 0],
        [11, 9],
        [1, 9],
        [1, 2],
        [9, 2],
        [9, 7],
        [3, 7],
        [3, 4],
        [7, 4]
      ]),
      gold: 170,
      waves: [
        W(6, "grunt"),
        W(8, "swift"),
        [...W(5, "armored"), ...W(5, "grunt")],
        W(12, "swift"),
        W(8, "armored"),
        [...W(6, "armored"), ...W(8, "swift")],
        [...W(10, "armored"), ...W(6, "grunt")]
      ],
      interval: 300,
      hp: 8
    }
  ]
};
var dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
var onPath = (g2, x, y) => g2.map.path.some(([px, py]) => px === x && py === y);
var posOf = (g2, e2) => g2.map.path[e2.at];
function boost(g2, t2) {
  return g2.towers.some((b) => b.kind === "Beacon" && b.id !== t2.id && dist([b.x, b.y], [t2.x, t2.y]) <= 1) ? 1.5 : 1;
}
function hit(g2, e2, dmg, arcane2) {
  const real = Math.max(1, Math.round(dmg - (arcane2 ? 0 : ENEMIES2[e2.kind].armor)));
  e2.hp -= real;
}
function tick(g2) {
  const t2 = ++g2.now;
  const rel = t2 - g2.t0;
  const w = Math.floor(rel / g2.map.interval);
  if (rel >= 0 && w < g2.map.waves.length) {
    const offs = rel - w * g2.map.interval;
    const list = g2.map.waves[w];
    if (offs % 12 === 0 && offs / 12 < list.length) {
      const kind = list[offs / 12];
      g2.invaders.push({
        id: g2.nextId++,
        kind,
        hp: ENEMIES2[kind].hp,
        at: 0,
        next: t2 + ENEMIES2[kind].step,
        slowUntil: 0
      });
      if (offs / 12 === list.length - 1) g2.wave = w + 1;
    }
  }
  for (const e2 of g2.invaders) {
    if (t2 < e2.next) continue;
    e2.at++;
    e2.next = t2 + ENEMIES2[e2.kind].step * (e2.slowUntil > t2 ? 2 : 1);
    if (e2.at >= g2.map.path.length) {
      e2.hp = 0;
      g2.hp--;
      g2.leaks++;
    }
  }
  for (const tw of g2.towers) {
    if (tw.kind === "Beacon" || t2 < tw.ready) continue;
    const S = TOWER_STATS[tw.kind];
    const range = S.range + (tw.level >= 3 ? 1 : 0);
    const inRange = g2.invaders.filter((e2) => e2.hp > 0 && dist(posOf(g2, e2), [tw.x, tw.y]) <= range);
    if (!inRange.length) continue;
    const chosen = inRange.find((e2) => e2.id === tw.target) ?? inRange.reduce((a, b) => b.at > a.at ? b : a);
    const dmg = S.dmg * (1 + 0.5 * (tw.level - 1)) * boost(g2, tw);
    if (tw.kind === "Blast") {
      const c2 = posOf(g2, chosen);
      for (const e2 of g2.invaders) if (e2.hp > 0 && dist(posOf(g2, e2), c2) <= 1) hit(g2, e2, dmg, false);
    } else hit(g2, chosen, dmg, tw.kind === "Arcane");
    if (tw.kind === "Frost") chosen.slowUntil = t2 + 30;
    tw.ready = t2 + S.cd;
    g2.shots.push({ from: tw.id, to: chosen.id, tick: t2 });
  }
  if (g2.shots.length > 40) g2.shots.splice(0, g2.shots.length - 40);
  for (const e2 of g2.invaders)
    if (e2.hp <= 0 && e2.at < g2.map.path.length) {
      g2.gold += ENEMIES2[e2.kind].bounty;
      g2.kills++;
    }
  g2.invaders = g2.invaders.filter((e2) => e2.hp > 0);
  if (g2.hp <= 0) {
    g2.state = "DEFEAT";
    g2.why = "A fortaleza caiu.";
  } else if (g2.wave >= g2.map.waves.length && !g2.invaders.length) {
    g2.state = "VICTORY";
    g2.why = `Todas as ${g2.map.waves.length} ondas repelidas.`;
  }
}
var towerOf = (g2, name, v) => {
  const id = int(name, v, 1, 9999);
  const t2 = g2.towers.find((x) => x.id === id);
  if (!t2) throw new ChallengeError(`${name}(): n\xE3o existe torre ${id}.`);
  return t2;
};
var invaderOf = (g2, name, v) => {
  const id = int(name, v, 1, 99999);
  return g2.invaders.find((x) => x.id === id) ?? null;
};
var towersRules = {
  kind: "towers",
  levels: {
    apprentice: MAPS.apprentice.map((m2) => ({ label: m2.label })),
    expert: MAPS.expert.map((m2) => ({ label: m2.label })),
    master: MAPS.master.map((m2) => ({ label: m2.label }))
  },
  create(d, level, _seed, artifact) {
    const map = MAPS[d][level - 1] ?? MAPS[d][0];
    const scarce = artifact === "scarcity_relic";
    return {
      map,
      gold: scarce ? Math.round(map.gold * 0.7) : map.gold,
      hp: map.hp,
      t0: -1,
      now: -1,
      wave: 0,
      invaders: [],
      towers: [],
      nextId: 1,
      kills: 0,
      leaks: 0,
      shots: [],
      state: "ACTIVE",
      why: "",
      scarce
    };
  },
  catchUp(g2, t2) {
    if (g2.t0 < 0) {
      g2.now = t2;
      return;
    }
    while (g2.state === "ACTIVE" && g2.now < t2) {
      if (g2.now < g2.t0 - 1) {
        g2.now = Math.min(t2, g2.t0 - 1);
        continue;
      }
      tick(g2);
    }
  },
  due(g2) {
    if (g2.t0 < 0) return Infinity;
    const relative = Math.max(0, g2.now + 1 - g2.t0);
    const wave = Math.floor(relative / g2.map.interval);
    const offset = Math.ceil(relative % g2.map.interval / 12) * 12;
    const nextWave = offset < (g2.map.waves[wave]?.length ?? 0) * 12 ? wave : wave + 1;
    let due = nextWave < g2.map.waves.length ? g2.t0 + nextWave * g2.map.interval + (nextWave === wave ? offset : 0) : Infinity;
    for (const enemy of g2.invaders) due = Math.min(due, enemy.next);
    for (const tower of g2.towers) {
      if (tower.kind === "Beacon") continue;
      const range = TOWER_STATS[tower.kind].range + (tower.level >= 3 ? 1 : 0);
      if (g2.invaders.some((enemy) => dist(posOf(g2, enemy), [tower.x, tower.y]) <= range))
        due = Math.min(due, Math.max(g2.now + 1, tower.ready));
    }
    return due;
  },
  status: (g2) => g2.state,
  score: (g2) => g2.hp * 100 + g2.gold + g2.kills * 5,
  reason: (g2) => g2.why,
  view: (g2) => ({
    w: g2.map.w,
    h: g2.map.h,
    path: g2.map.path,
    gold: g2.gold,
    hp: g2.hp,
    wave: g2.wave,
    waves: g2.map.waves.length,
    invaders: g2.invaders.map((e2) => ({ id: e2.id, kind: e2.kind, hp: e2.hp, pos: posOf(g2, e2) })),
    towers: g2.towers,
    shots: g2.shots.slice(-10)
  }),
  api: {
    start_siege: {
      arity: [0, 0],
      cost: "action",
      acts: true,
      fn(g2) {
        if (g2.t0 >= 0) return false;
        g2.t0 = g2.now + 1;
        return true;
      }
    },
    is_siege_started: { arity: [0, 0], cost: "sense", fn: (g2) => g2.t0 >= 0 },
    get_wave: { arity: [0, 0], cost: "sense", fn: (g2) => g2.wave },
    get_wave_count: { arity: [0, 0], cost: "sense", fn: (g2) => g2.map.waves.length },
    get_fortress_health: { arity: [0, 0], cost: "sense", fn: (g2) => g2.hp },
    get_siege_gold: { arity: [0, 0], cost: "sense", fn: (g2) => g2.gold },
    get_path: { arity: [0, 0], cost: "sense", fn: (g2) => g2.map.path.map(([x, y]) => tup(x, y)) },
    get_invaders: { arity: [0, 0], cost: "sense", fn: (g2) => g2.invaders.map((e2) => e2.id) },
    get_invader_health: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => invaderOf(g2, "get_invader_health", a[0])?.hp ?? null
    },
    get_invader_kind: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => invaderOf(g2, "get_invader_kind", a[0])?.kind ?? null
    },
    get_invader_position: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => {
        const e2 = invaderOf(g2, "get_invader_position", a[0]);
        return e2 ? tup(...posOf(g2, e2)) : null;
      }
    },
    get_invader_distance: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => {
        const e2 = invaderOf(g2, "get_invader_distance", a[0]);
        return e2 ? g2.map.path.length - 1 - e2.at : null;
      }
    },
    get_towers: { arity: [0, 0], cost: "sense", fn: (g2) => g2.towers.map((t2) => t2.id) },
    get_tower_info: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => {
        const t2 = towerOf(g2, "get_tower_info", a[0]);
        return tup({ e: ["Tower", t2.kind] }, t2.x, t2.y, t2.level);
      }
    },
    get_tower_cost: {
      arity: [1, 1],
      cost: "sense",
      fn: (_g, a) => {
        const k = a[0];
        if (typeof k !== "string" || !TOWERS.includes(k))
          throw new ChallengeError("get_tower_cost() espera uma torre, como Tower.Arcane.");
        return TOWER_STATS[k].cost;
      }
    },
    build_tower: {
      arity: [3, 3],
      cost: "action",
      acts: true,
      fn(g2, a) {
        const k = a[0];
        if (typeof k !== "string" || !TOWERS.includes(k))
          throw new ChallengeError("build_tower() espera uma torre, como Tower.Arcane.");
        const [x, y] = cellArg("build_tower", a.slice(1), g2.map.w, g2.map.h);
        if (onPath(g2, x, y))
          throw new ChallengeError(`(${x}, ${y}) \xE9 parte do caminho: n\xE3o d\xE1 para construir ali.`);
        if (g2.towers.some((t2) => t2.x === x && t2.y === y)) return null;
        const S = TOWER_STATS[k];
        if (g2.gold < S.cost) return null;
        g2.gold -= S.cost;
        const id = g2.towers.length ? Math.max(...g2.towers.map((t2) => t2.id)) + 1 : 1;
        g2.towers.push({ id, kind: k, x, y, level: 1, ready: g2.now + S.cd, target: null });
        return id;
      }
    },
    upgrade_tower: {
      arity: [1, 1],
      cost: "action",
      acts: true,
      fn(g2, a) {
        const t2 = towerOf(g2, "upgrade_tower", a[0]);
        const price = TOWER_STATS[t2.kind].cost * t2.level;
        if (t2.level >= 3 || g2.gold < price) return false;
        g2.gold -= price;
        t2.level++;
        return true;
      }
    },
    set_tower_target: {
      arity: [2, 2],
      cost: "sense",
      acts: true,
      fn(g2, a) {
        const t2 = towerOf(g2, "set_tower_target", a[0]);
        const e2 = a[1] === null ? null : invaderOf(g2, "set_tower_target", a[1]);
        t2.target = e2?.id ?? null;
        return e2 !== null;
      }
    }
  }
};

// packages/engine/src/challenges/chess.ts
var white = (p) => p !== "." && p === p.toUpperCase();
var colorOf = (p) => p === "." ? null : white(p) ? "w" : "b";
var X = (i) => i % 8;
var Y = (i) => Math.floor(i / 8);
var sq = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8 ? y * 8 + x : -1;
function fromFen(fen) {
  const [rows, turn, castle, ep, half, full] = fen.split(" ");
  const b = Array(64).fill(".");
  rows.split("/").forEach((r, k) => {
    let x = 0;
    for (const c2 of r) {
      if (/\d/.test(c2)) x += +c2;
      else b[(7 - k) * 8 + x++] = c2;
    }
  });
  const e2 = ep && ep !== "-" ? sq(ep.charCodeAt(0) - 97, +ep[1] - 1) : -1;
  return {
    b,
    turn: turn === "b" ? "b" : "w",
    castle: castle === "-" ? "" : castle ?? "",
    ep: e2,
    half: +(half ?? 0),
    full: +(full ?? 1)
  };
}
var posKey = (p) => `${p.b.join("")}${p.turn}${p.castle}${p.ep}`;
var KN = [
  [1, 2],
  [2, 1],
  [-1, 2],
  [-2, 1],
  [1, -2],
  [2, -1],
  [-1, -2],
  [-2, -1]
];
var KG = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1]
];
var ROOK = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
];
var BISHOP = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1]
];
function attacked(b, target, by) {
  const tx = X(target);
  const ty = Y(target);
  const is = (i, kinds) => i >= 0 && colorOf(b[i]) === by && kinds.includes(b[i].toUpperCase());
  const dir = by === "w" ? -1 : 1;
  if (is(sq(tx - 1, ty + dir), "P") || is(sq(tx + 1, ty + dir), "P")) return true;
  if (KN.some(([dx, dy]) => is(sq(tx + dx, ty + dy), "N"))) return true;
  if (KG.some(([dx, dy]) => is(sq(tx + dx, ty + dy), "K"))) return true;
  const ray = (dirs, kinds) => dirs.some(([dx, dy]) => {
    for (let k = 1; k < 8; k++) {
      const i = sq(tx + dx * k, ty + dy * k);
      if (i < 0) return false;
      if (b[i] !== ".") return is(i, kinds);
    }
    return false;
  });
  return ray(ROOK, "RQ") || ray(BISHOP, "BQ");
}
var kingOf = (b, c2) => b.indexOf(c2 === "w" ? "K" : "k");
var inCheck = (p, c2 = p.turn) => attacked(p.b, kingOf(p.b, c2), c2 === "w" ? "b" : "w");
function pseudo(p) {
  const out2 = [];
  const me = p.turn;
  const them = me === "w" ? "b" : "w";
  for (let i = 0; i < 64; i++) {
    const pc = p.b[i];
    if (colorOf(pc) !== me) continue;
    const x = X(i);
    const y = Y(i);
    const t2 = pc.toUpperCase();
    const add = (to) => {
      if (to >= 0 && colorOf(p.b[to]) !== me) out2.push({ from: i, to });
    };
    if (t2 === "P") {
      const d = me === "w" ? 1 : -1;
      const last = me === "w" ? 7 : 0;
      const push = (to) => {
        if (Y(to) === last) for (const pr of "QRBN") out2.push({ from: i, to, promo: pr });
        else out2.push({ from: i, to });
      };
      const one = sq(x, y + d);
      if (one >= 0 && p.b[one] === ".") {
        push(one);
        const two = sq(x, y + 2 * d);
        if ((me === "w" ? y === 1 : y === 6) && p.b[two] === ".") out2.push({ from: i, to: two });
      }
      for (const dx of [-1, 1]) {
        const c2 = sq(x + dx, y + d);
        if (c2 >= 0 && (colorOf(p.b[c2]) === them || c2 === p.ep)) push(c2);
      }
    } else if (t2 === "N") KN.forEach(([dx, dy]) => add(sq(x + dx, y + dy)));
    else if (t2 === "K") {
      KG.forEach(([dx, dy]) => add(sq(x + dx, y + dy)));
      const row = me === "w" ? 0 : 7;
      const [k, q] = me === "w" ? ["K", "Q"] : ["k", "q"];
      if (i === row * 8 + 4 && !inCheck(p, me)) {
        if (p.castle.includes(k) && p.b[row * 8 + 5] === "." && p.b[row * 8 + 6] === "." && !attacked(p.b, row * 8 + 5, them))
          out2.push({ from: i, to: row * 8 + 6 });
        if (p.castle.includes(q) && p.b[row * 8 + 3] === "." && p.b[row * 8 + 2] === "." && p.b[row * 8 + 1] === "." && !attacked(p.b, row * 8 + 3, them))
          out2.push({ from: i, to: row * 8 + 2 });
      }
    } else {
      const dirs = t2 === "R" ? ROOK : t2 === "B" ? BISHOP : [...ROOK, ...BISHOP];
      for (const [dx, dy] of dirs)
        for (let k = 1; k < 8; k++) {
          const to = sq(x + dx * k, y + dy * k);
          if (to < 0) break;
          const c2 = colorOf(p.b[to]);
          if (c2 === me) break;
          out2.push({ from: i, to });
          if (c2) break;
        }
    }
  }
  return out2;
}
function play(p, m2) {
  const b = [...p.b];
  const pc = b[m2.from];
  const t2 = pc.toUpperCase();
  const capture = b[m2.to] !== "." || t2 === "P" && m2.to === p.ep;
  if (t2 === "P" && m2.to === p.ep) b[m2.to + (p.turn === "w" ? -8 : 8)] = ".";
  b[m2.to] = m2.promo ? p.turn === "w" ? m2.promo : m2.promo.toLowerCase() : pc;
  b[m2.from] = ".";
  if (t2 === "K" && Math.abs(m2.to - m2.from) === 2) {
    const row = Y(m2.from) * 8;
    const kside = m2.to > m2.from;
    b[row + (kside ? 5 : 3)] = b[row + (kside ? 7 : 0)];
    b[row + (kside ? 7 : 0)] = ".";
  }
  let castle = p.castle;
  const drop = (s2, flags) => {
    if (m2.from === s2 || m2.to === s2) castle = castle.replace(new RegExp(`[${flags}]`, "g"), "");
  };
  drop(4, "KQ");
  drop(60, "kq");
  drop(0, "Q");
  drop(7, "K");
  drop(56, "q");
  drop(63, "k");
  return {
    b,
    turn: p.turn === "w" ? "b" : "w",
    castle,
    ep: t2 === "P" && Math.abs(m2.to - m2.from) === 16 ? (m2.to + m2.from) / 2 : -1,
    half: t2 === "P" || capture ? 0 : p.half + 1,
    full: p.full + (p.turn === "b" ? 1 : 0)
  };
}
function legal(p) {
  return pseudo(p).filter((m2) => !inCheck(play(p, m2), p.turn));
}
function insufficient(b) {
  const rest = b.filter((c2) => c2 !== "." && c2.toUpperCase() !== "K");
  return rest.length === 0 || rest.length === 1 && "BN".includes(rest[0].toUpperCase());
}
function ending(p, seen = []) {
  if (!legal(p).length) return inCheck(p) ? "checkmate" : "stalemate";
  if (p.half >= 100) return "fifty";
  if (insufficient(p.b)) return "material";
  const k = posKey(p);
  if (seen.filter((s2) => s2 === k).length >= 3) return "repetition";
  return null;
}
var VALUE = { P: 100, N: 300, B: 320, R: 500, Q: 900, K: 0 };
var material = (b) => b.reduce((s2, c2) => c2 === "." ? s2 : s2 + (white(c2) ? 1 : -1) * VALUE[c2.toUpperCase()], 0);
function search(p, depth, alpha, beta, ply, budget) {
  budget.n--;
  const moves = legal(p);
  if (!moves.length) return inCheck(p) ? -1e5 + ply : 0;
  if (p.half >= 100 || insufficient(p.b)) return 0;
  if (depth === 0 || budget.n <= 0) return (p.turn === "w" ? 1 : -1) * material(p.b);
  let best = -Infinity;
  for (const m2 of moves) {
    const v = -search(play(p, m2), depth - 1, -beta, -alpha, ply + 1, budget);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}
function bestReply(p, depth) {
  const moves = legal(p);
  let best = null;
  let score = -Infinity;
  const budget = { n: 2e5 };
  for (const m2 of moves) {
    const v = -search(play(p, m2), depth - 1, -Infinity, Infinity, 1, budget);
    if (v > score) {
      score = v;
      best = m2;
    }
  }
  return best;
}
var CHESS_PUZZLES = {
  apprentice: [
    { label: "Mate em um \xB7 fileira do fundo", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", moves: 1, depth: 1 },
    { label: "Mate em um \xB7 dama no canto", fen: "k7/8/1K6/8/8/8/8/7Q w - - 0 1", moves: 1, depth: 1 }
  ],
  expert: [
    { label: "Mate em dois \xB7 torre e rei", fen: "7k/8/5K2/8/8/8/8/6R1 w - - 0 1", moves: 2, depth: 3 },
    { label: "Mate em dois \xB7 cerco na coluna", fen: "k7/8/2K5/8/8/8/8/1R6 w - - 0 1", moves: 2, depth: 3 }
  ],
  master: [
    { label: "Mate em tr\xEAs \xB7 final de torre", fen: "6k1/8/8/6K1/8/8/8/R7 w - - 0 1", moves: 3, depth: 4 }
  ]
};
var RESULT = {
  checkmate: "xeque-mate",
  stalemate: "afogamento",
  fifty: "empate (50 lances)",
  repetition: "empate (repeti\xE7\xE3o)",
  material: "empate (material insuficiente)"
};
function sqArg(name, v) {
  const [x, y] = pointArg(name, v, 8, 8);
  return y * 8 + x;
}
var chessRules = {
  kind: "chess",
  levels: {
    apprentice: CHESS_PUZZLES.apprentice.map((p) => ({ label: p.label })),
    expert: CHESS_PUZZLES.expert.map((p) => ({ label: p.label })),
    master: CHESS_PUZZLES.master.map((p) => ({ label: p.label }))
  },
  create(d, level) {
    const P = CHESS_PUZZLES[d][level - 1] ?? CHESS_PUZZLES[d][0];
    const pos = fromFen(P.fen);
    return {
      pos,
      seen: [posKey(pos)],
      movesLeft: P.moves,
      depth: P.depth,
      last: null,
      played: [],
      invalid: 0,
      result: null,
      state: "ACTIVE",
      why: ""
    };
  },
  status: (g2) => g2.state,
  score: (g2) => g2.state === "VICTORY" ? 100 + g2.movesLeft * 50 - g2.invalid * 5 : 0,
  reason: (g2) => g2.why,
  view: (g2) => ({
    w: 8,
    h: 8,
    board: g2.pos.b,
    turn: g2.pos.turn,
    last: g2.last,
    played: g2.played,
    movesLeft: g2.movesLeft
  }),
  api: {
    get_chess_board: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => Array.from({ length: 8 }, (_, y) => g2.pos.b.slice(y * 8, y * 8 + 8).join(""))
    },
    get_piece: {
      arity: [2, 2],
      cost: "sense",
      fn(g2, a) {
        const i = sqArg("get_piece", tup(a[0], a[1]));
        return g2.pos.b[i] === "." ? null : g2.pos.b[i];
      }
    },
    get_legal_moves: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.state !== "ACTIVE" ? [] : legal(g2.pos).filter((m2) => !m2.promo || m2.promo === "Q").map((m2) => tup(tup(X(m2.from), Y(m2.from)), tup(X(m2.to), Y(m2.to))))
    },
    get_chess_turn: { arity: [0, 0], cost: "sense", fn: (g2) => g2.pos.turn },
    is_in_check: { arity: [0, 0], cost: "sense", fn: (g2) => inCheck(g2.pos) },
    get_moves_left: { arity: [0, 0], cost: "sense", fn: (g2) => g2.movesLeft },
    get_last_opponent_move: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.last ? tup(tup(X(g2.last[0]), Y(g2.last[0])), tup(X(g2.last[1]), Y(g2.last[1]))) : null
    },
    get_chess_result: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.result ? RESULT[g2.result] : g2.state === "DEFEAT" ? "derrota" : "em andamento"
    },
    play_chess_move: {
      arity: [2, 3],
      cost: "action",
      acts: true,
      fn(g2, a) {
        if (g2.state !== "ACTIVE") throw new ChallengeError("A partida j\xE1 terminou. Use leave_challenge().");
        const from = sqArg("play_chess_move", a[0]);
        const to = sqArg("play_chess_move", a[1]);
        const promo = a.length > 2 ? a[2] : null;
        if (promo !== null && (typeof promo !== "string" || !["Q", "R", "B", "N"].includes(promo.toUpperCase())))
          throw new ChallengeError('Promo\xE7\xE3o: use "Q", "R", "B" ou "N".');
        const m2 = legal(g2.pos).find(
          (x) => x.from === from && x.to === to && (!x.promo || x.promo === (promo?.toUpperCase() ?? "Q"))
        );
        if (!m2) {
          g2.invalid++;
          return false;
        }
        g2.pos = play(g2.pos, m2);
        g2.played.push([m2.from, m2.to]);
        g2.seen.push(posKey(g2.pos));
        g2.movesLeft--;
        let end = ending(g2.pos, g2.seen);
        if (end === "checkmate") {
          g2.result = end;
          g2.state = "VICTORY";
          g2.why = "Xeque-mate.";
          return true;
        }
        if (end) {
          g2.result = end;
          g2.state = "DEFEAT";
          g2.why = `${RESULT[end]}: o desafio pede xeque-mate.`;
          return true;
        }
        const r = bestReply(g2.pos, g2.depth);
        g2.pos = play(g2.pos, r);
        g2.last = [r.from, r.to];
        g2.played.push([r.from, r.to]);
        g2.seen.push(posKey(g2.pos));
        end = ending(g2.pos, g2.seen);
        if (end) {
          g2.result = end;
          g2.state = "DEFEAT";
          g2.why = `${RESULT[end]}.`;
        } else if (g2.movesLeft <= 0) {
          g2.state = "DEFEAT";
          g2.why = "Os lances do desafio acabaram sem xeque-mate.";
        }
        return true;
      }
    }
  }
};

// packages/engine/src/challenges/life.ts
var LEVELS = {
  apprentice: [
    { n: 10, goal: { kind: "still", minPop: 4 }, budget: 12, label: "Estrutura est\xE1vel" },
    { n: 10, goal: { kind: "osc", period: 2 }, budget: 12, label: "Oscilador de per\xEDodo 2" }
  ],
  expert: [
    { n: 16, goal: { kind: "mobile" }, budget: 10, label: "Estrutura m\xF3vel" },
    {
      n: 16,
      goal: { kind: "population", target: 40, by: 40 },
      budget: 6,
      label: "Popula\xE7\xE3o 40 com 6 c\xE9lulas"
    }
  ],
  master: [{ n: 17, goal: { kind: "osc", period: 3 }, budget: 48, label: "Oscilador de per\xEDodo 3" }]
};
var enc = (c2) => c2.join("");
var pop = (c2) => c2.reduce((a, b) => a + b, 0);
function stepLife(n, c2, birth, survive) {
  const out2 = Array(n * n).fill(0);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let k = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const X2 = x + dx;
          const Y2 = y + dy;
          if (X2 >= 0 && Y2 >= 0 && X2 < n && Y2 < n) k += c2[Y2 * n + X2];
        }
      const alive = c2[y * n + x] === 1;
      out2[y * n + x] = (alive ? survive : birth).includes(k) ? 1 : 0;
    }
  return out2;
}
function shapeOf(n, s2) {
  const pts = [];
  for (let i = 0; i < s2.length; i++) if (s2[i] === "1") pts.push([i % n, Math.floor(i / n)]);
  if (!pts.length) return "";
  const mx = Math.min(...pts.map((p) => p[0]));
  const my = Math.min(...pts.map((p) => p[1]));
  return pts.map(([x, y]) => `${x - mx},${y - my}`).join(";") + `@${mx},${my}`;
}
function carpet(order) {
  const n = 3 ** order;
  const out2 = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let a = x;
      let b = y;
      let hole = false;
      while (a || b) {
        if (a % 3 === 1 && b % 3 === 1) hole = true;
        a = Math.floor(a / 3);
        b = Math.floor(b / 3);
      }
      out2.push(hole ? 0 : 1);
    }
  return out2;
}
function check(g2) {
  const cur = enc(g2.cells);
  const p = pop(g2.cells);
  const G = g2.goal;
  if (G.kind === "fractal") return;
  if (G.kind === "population" && p >= G.target && g2.gen <= G.by) {
    g2.state = "VICTORY";
    g2.why = `Popula\xE7\xE3o ${p} na gera\xE7\xE3o ${g2.gen}.`;
    return;
  }
  if (G.kind === "still" && g2.gen >= 1 && g2.hist[0] === cur && p >= G.minPop) {
    g2.state = "VICTORY";
    g2.why = `Est\xE1vel com ${p} c\xE9lulas.`;
  } else if (G.kind === "osc" && g2.gen >= G.period && g2.hist[G.period - 1] === cur && g2.hist[0] !== cur && p > 0) {
    if (G.period === 3 && g2.hist[1] === cur) return;
    g2.state = "VICTORY";
    g2.why = `Oscila com per\xEDodo ${G.period}.`;
  } else if (G.kind === "mobile" && p > 0) {
    const me = shapeOf(g2.n, cur);
    for (let k = 0; k < g2.hist.length; k++) {
      const old = shapeOf(g2.n, g2.hist[k]);
      if (old && old.split("@")[0] === me.split("@")[0] && old.split("@")[1] !== me.split("@")[1]) {
        g2.state = "VICTORY";
        g2.why = `Padr\xE3o se deslocou em ${k + 1} gera\xE7\xF5es.`;
        return;
      }
    }
  }
  if (g2.state === "ACTIVE" && g2.gen >= 1 && p === 0) {
    g2.state = "DEFEAT";
    g2.why = "Todas as c\xE9lulas morreram.";
  } else if (g2.state === "ACTIVE" && g2.gen >= g2.maxGen) {
    g2.state = "DEFEAT";
    g2.why = `${g2.maxGen} gera\xE7\xF5es sem cumprir o objetivo.`;
  }
}
var goalText = (G) => G.kind === "still" ? `est\xE1vel (\u2265 ${G.minPop} c\xE9lulas)` : G.kind === "osc" ? `oscilador de per\xEDodo ${G.period}` : G.kind === "mobile" ? "estrutura m\xF3vel" : G.kind === "population" ? `popula\xE7\xE3o \u2265 ${G.target} at\xE9 a gera\xE7\xE3o ${G.by}` : `tapete fractal de ordem ${G.order}`;
var lifeRules = {
  kind: "life",
  levels: {
    apprentice: LEVELS.apprentice.map((l) => ({ label: l.label })),
    expert: LEVELS.expert.map((l) => ({ label: l.label })),
    master: LEVELS.master.map((l) => ({ label: l.label }))
  },
  create(d, level, _seed, artifact) {
    const L = LEVELS[d][level - 1] ?? LEVELS[d][0];
    const fractal = artifact === "fractal_fragment";
    const order = d === "master" ? 3 : 2;
    const n = fractal ? 3 ** order : L.n;
    return {
      n,
      cells: Array(n * n).fill(0),
      gen: 0,
      hist: [],
      budget: fractal ? pop(carpet(order)) : L.budget,
      goal: fractal ? { kind: "fractal", order } : L.goal,
      birth: artifact === "automaton_heart" ? [3, 6] : [3],
      survive: [2, 3],
      maxGen: 60,
      state: "ACTIVE",
      why: ""
    };
  },
  status: (g2) => g2.state,
  score: (g2) => g2.state === "VICTORY" ? Math.max(1, 200 - g2.gen) : 0,
  reason: (g2) => g2.why,
  view: (g2) => ({ w: g2.n, h: g2.n, cells: g2.cells, gen: g2.gen, goal: goalText(g2.goal), budget: g2.budget }),
  api: {
    get_cell: {
      arity: [2, 2],
      cost: "sense",
      fn(g2, a) {
        const [x, y] = cellArg("get_cell", a, g2.n, g2.n);
        return g2.cells[y * g2.n + x] === 1;
      }
    },
    set_cell: {
      arity: [3, 3],
      cost: "action",
      acts: true,
      fn(g2, a) {
        const [x, y] = cellArg("set_cell", a, g2.n, g2.n);
        const v = a[2];
        if (typeof v !== "boolean")
          throw new ChallengeError("set_cell() espera True ou False no terceiro argumento.");
        if (g2.gen > 0)
          throw new ChallengeError("As c\xE9lulas s\xF3 podem ser colocadas na gera\xE7\xE3o 0 (fase de prepara\xE7\xE3o).");
        const i = y * g2.n + x;
        if (v && g2.cells[i] === 0) {
          if (g2.budget <= 0) throw new ChallengeError("Or\xE7amento de c\xE9lulas esgotado nesta tentativa.");
          g2.budget--;
        } else if (!v && g2.cells[i] === 1) g2.budget++;
        g2.cells[i] = v ? 1 : 0;
        if (g2.goal.kind === "fractal" && enc(g2.cells) === enc(carpet(g2.goal.order))) {
          g2.state = "VICTORY";
          g2.why = `Tapete fractal de ordem ${g2.goal.order} completo.`;
        }
        return true;
      }
    },
    get_generation: { arity: [0, 0], cost: "sense", fn: (g2) => g2.gen },
    get_population: { arity: [0, 0], cost: "sense", fn: (g2) => pop(g2.cells) },
    get_edit_budget: { arity: [0, 0], cost: "sense", fn: (g2) => g2.budget },
    get_life_goal: { arity: [0, 0], cost: "sense", fn: (g2) => goalText(g2.goal) },
    get_fractal_order: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.goal.kind === "fractal" ? g2.goal.order : null
    },
    get_automaton_rule: { arity: [0, 0], cost: "sense", fn: (g2) => tup([...g2.birth], [...g2.survive]) },
    advance_generation: {
      arity: [0, 0],
      cost: "action",
      acts: true,
      fn(g2) {
        if (g2.state !== "ACTIVE") return pop(g2.cells);
        if (g2.goal.kind === "fractal")
          throw new ChallengeError("No desafio fractal o desenho \xE9 feito na gera\xE7\xE3o 0; n\xE3o h\xE1 evolu\xE7\xE3o.");
        g2.hist = [enc(g2.cells), ...g2.hist].slice(0, 4);
        g2.cells = stepLife(g2.n, g2.cells, g2.birth, g2.survive);
        g2.gen++;
        check(g2);
        return pop(g2.cells);
      }
    }
  }
};

// packages/engine/src/challenges/mirrors.ts
var MIRROR_LEVELS = {
  apprentice: [
    {
      w: 5,
      h: 5,
      emitters: [{ x: 0, y: 2, dir: "East", color: "white" }],
      mirrors: [[2, 2, 1]],
      receivers: [[2, 0, null]]
    },
    {
      w: 6,
      h: 6,
      emitters: [{ x: 0, y: 0, dir: "East", color: "white" }],
      mirrors: [
        [4, 0, 0],
        [4, 4, 1],
        [2, 2, 0]
      ],
      receivers: [[0, 4, null]]
    }
  ],
  expert: [
    {
      w: 7,
      h: 7,
      emitters: [{ x: 0, y: 3, dir: "East", color: "white" }],
      mirrors: [
        [5, 3, 0],
        [3, 1, 0],
        [1, 5, 0]
      ],
      splitters: [[3, 3]],
      filters: [[2, 1, "red"]],
      receivers: [
        [5, 6, null],
        [0, 1, "red"]
      ],
      walls: [[5, 0]]
    },
    {
      w: 7,
      h: 5,
      emitters: [{ x: 0, y: 0, dir: "East", color: "white" }],
      mirrors: [
        [3, 0, 0],
        [3, 4, 1],
        [6, 2, 0],
        [1, 2, 1]
      ],
      receivers: [[0, 4, null]],
      walls: [[5, 0]]
    }
  ],
  master: [
    {
      w: 9,
      h: 9,
      emitters: [
        { x: 0, y: 1, dir: "East", color: "red" },
        { x: 8, y: 7, dir: "West", color: "blue" }
      ],
      mirrors: [
        [4, 1, 0],
        [4, 4, 1],
        [4, 7, 0],
        [1, 4, 1],
        [7, 4, 1]
      ],
      receivers: [
        [1, 8, "red"],
        [7, 0, "blue"]
      ],
      walls: [
        [0, 4],
        [8, 4]
      ]
    },
    {
      w: 8,
      h: 8,
      emitters: [{ x: 7, y: 0, dir: "West", color: "white" }],
      mirrors: [
        [1, 0, 1],
        [1, 5, 0],
        [6, 5, 1],
        [4, 3, 0],
        [2, 6, 0],
        [5, 7, 1]
      ],
      splitters: [[4, 0]],
      filters: [[3, 5, "red"]],
      receivers: [
        [6, 1, "red"],
        [7, 3, null]
      ]
    }
  ]
};
var REFLECT = {
  0: { East: "North", North: "East", West: "South", South: "West" },
  1: { East: "South", South: "East", West: "North", North: "West" }
};
function traceBeams(g2, segment) {
  const at2 = /* @__PURE__ */ new Map();
  g2.mirrors.forEach((m2, i) => at2.set(`${m2.x},${m2.y}`, { kind: "m", i }));
  g2.receivers.forEach((r, i) => at2.set(`${r.x},${r.y}`, { kind: "r", i }));
  g2.walls.forEach(([x, y]) => at2.set(`${x},${y}`, { kind: "w", i: 0 }));
  g2.splitters.forEach(([x, y]) => at2.set(`${x},${y}`, { kind: "s", i: 0 }));
  g2.filters.forEach(([x, y], i) => at2.set(`${x},${y}`, { kind: "f", i }));
  const lit = g2.receivers.map(() => []);
  const seen = /* @__PURE__ */ new Set();
  const q = g2.emitters.map((e2) => [e2.x, e2.y, e2.dir, e2.color]);
  let steps = 0;
  while (q.length && steps++ < g2.w * g2.h * 16) {
    const [x0, y0, d, c2] = q.shift();
    let x = x0 + VEC[d][0];
    let y = y0 + VEC[d][1];
    let dir = d;
    let col = c2;
    let from = [x0, y0];
    for (; ; ) {
      if (x < 0 || y < 0 || x >= g2.w || y >= g2.h) break;
      const k = `${x},${y},${dir},${col}`;
      if (seen.has(k)) break;
      seen.add(k);
      const o = at2.get(`${x},${y}`);
      if (o?.kind === "w") break;
      if (segment) {
        const to = [x, y];
        segment(from, to, col);
        from = to;
      }
      if (o?.kind === "r") {
        if (!lit[o.i].includes(col)) lit[o.i].push(col);
        break;
      }
      if (o?.kind === "m") dir = REFLECT[g2.mirrors[o.i].o][dir];
      if (o?.kind === "s") q.push([x, y, REFLECT[0][dir], col]);
      if (o?.kind === "f") {
        const fc = g2.filters[o.i][2];
        if (col !== "white" && col !== fc) break;
        col = fc;
      }
      x += VEC[dir][0];
      y += VEC[dir][1];
    }
  }
  return lit;
}
var solvedBy = (g2, lit) => g2.receivers.every((r, i) => r.color ? lit[i].includes(r.color) : lit[i].length > 0);
var resonanceLinks = (ms) => ms.map(
  (m2, i) => ms.flatMap((o, j) => j !== i && Math.max(Math.abs(o.x - m2.x), Math.abs(o.y - m2.y)) <= 3 ? [j] : [])
);
function press(g2, i) {
  for (const j of [i, ...g2.links?.[i] ?? []]) g2.mirrors[j].o = 1 - g2.mirrors[j].o;
}
function solveMirrors(g2) {
  const m2 = g2.mirrors.length;
  let best = null;
  for (let mask = 0; mask < 1 << m2; mask++) {
    const c2 = structuredClone(g2);
    for (let i = 0; i < m2; i++) if (mask & 1 << i) press(c2, i);
    if (solvedBy(c2, traceBeams(c2))) {
      const bits = mask.toString(2).replace(/0/g, "").length;
      if (best === null || bits < best) best = bits;
    }
  }
  return best;
}
function mirrorsFrom(L, artifact) {
  const g2 = {
    w: L.w,
    h: L.h,
    emitters: L.emitters,
    mirrors: L.mirrors.map(([x, y, o]) => ({ x, y, o })),
    receivers: L.receivers.map(([x, y, color], i) => ({ id: i + 1, x, y, color })),
    walls: L.walls ?? [],
    splitters: L.splitters ?? [],
    filters: L.filters ?? [],
    rotations: 0,
    links: null,
    budget: null,
    lit: []
  };
  if (artifact === "resonance_orb") {
    g2.links = resonanceLinks(g2.mirrors);
    if (solveMirrors(g2) === null)
      throw new ChallengeError(
        "Com o Orbe da Resson\xE2ncia esta c\xE2mara n\xE3o tem solu\xE7\xE3o. Escolha outra c\xE2mara."
      );
  }
  if (artifact === "scarcity_relic") g2.budget = (solveMirrors(g2) ?? 4) + 1;
  g2.lit = traceBeams(g2);
  return g2;
}
var mid = (g2, name, v) => int(name, v, 1, g2.mirrors.length);
var rid = (g2, name, v) => int(name, v, 1, g2.receivers.length);
var mirrorsRules = {
  kind: "mirrors",
  levels: {
    apprentice: MIRROR_LEVELS.apprentice.map((L, i) => ({
      label: `Sala ${i + 1} \xB7 ${L.mirrors.length} espelhos`
    })),
    expert: MIRROR_LEVELS.expert.map((L, i) => ({ label: `Sala ${i + 3} \xB7 ${L.mirrors.length} espelhos` })),
    master: MIRROR_LEVELS.master.map((L, i) => ({ label: `Sala ${i + 5} \xB7 ${L.mirrors.length} espelhos` }))
  },
  create: (d, level, _seed, artifact) => mirrorsFrom(structuredClone(MIRROR_LEVELS[d][level - 1] ?? MIRROR_LEVELS[d][0]), artifact),
  status: (g2) => solvedBy(g2, g2.lit) ? "VICTORY" : g2.budget !== null && g2.budget <= 0 ? "DEFEAT" : "ACTIVE",
  score: (g2) => Math.max(0, 500 - g2.rotations * 20),
  reason: (g2) => g2.budget !== null && g2.budget <= 0 ? "Giros da Rel\xEDquia da Escassez esgotados." : "",
  view: (g2) => ({
    w: g2.w,
    h: g2.h,
    emitters: g2.emitters,
    mirrors: g2.mirrors,
    receivers: g2.receivers.map((r, i) => ({ ...r, lit: g2.lit[i] })),
    walls: g2.walls,
    splitters: g2.splitters,
    filters: g2.filters,
    rotations: g2.rotations,
    links: g2.links,
    rays: beamSegments(g2)
  }),
  api: {
    get_mirrors: { arity: [0, 0], cost: "sense", fn: (g2) => g2.mirrors.map((_, i) => i + 1) },
    get_mirror_position: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => {
        const m2 = g2.mirrors[mid(g2, "get_mirror_position", a[0]) - 1];
        return xy(m2.x, m2.y);
      }
    },
    get_mirror_orientation: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => g2.mirrors[mid(g2, "get_mirror_orientation", a[0]) - 1].o === 0 ? "/" : "\\"
    },
    get_resonance_links: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => (g2.links?.[mid(g2, "get_resonance_links", a[0]) - 1] ?? []).map((j) => j + 1)
    },
    get_emitters: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.emitters.map((e2) => tup(e2.x, e2.y, en("Direction", e2.dir), e2.color))
    },
    get_receivers: { arity: [0, 0], cost: "sense", fn: (g2) => g2.receivers.map((r) => r.id) },
    get_receiver_position: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => {
        const r = g2.receivers[rid(g2, "get_receiver_position", a[0]) - 1];
        return xy(r.x, r.y);
      }
    },
    get_receiver_color: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a) => g2.receivers[rid(g2, "get_receiver_color", a[0]) - 1].color
    },
    get_receiver_state: {
      arity: [1, 1],
      cost: "sense",
      fn(g2, a) {
        const i = rid(g2, "get_receiver_state", a[0]) - 1;
        const r = g2.receivers[i];
        const got = g2.lit[i];
        return r.color ? got.includes(r.color) : got.length > 0;
      }
    },
    get_obstacles: { arity: [0, 0], cost: "sense", fn: (g2) => g2.walls.map(([x, y]) => xy(x, y)) },
    get_splitters: { arity: [0, 0], cost: "sense", fn: (g2) => g2.splitters.map(([x, y]) => xy(x, y)) },
    get_filters: { arity: [0, 0], cost: "sense", fn: (g2) => g2.filters.map(([x, y, c2]) => tup(x, y, c2)) },
    rotate_mirror: {
      arity: [1, 1],
      cost: "action",
      acts: true,
      fn(g2, a) {
        const i = mid(g2, "rotate_mirror", a[0]) - 1;
        if (g2.budget !== null) g2.budget--;
        g2.rotations++;
        press(g2, i);
        g2.lit = traceBeams(g2);
        return g2.mirrors[i].o === 0 ? "/" : "\\";
      }
    }
  }
};
function beamSegments(g2) {
  const segments = [];
  traceBeams(g2, (from, to, color) => segments.push({ from, to, color }));
  return segments;
}

// packages/engine/src/challenges/runes.ts
var LEVELS2 = {
  apprentice: { n: 5, runes: 3, deducible: true },
  expert: { n: 8, runes: 10, deducible: true },
  master: { n: 12, runes: 24, deducible: false }
};
var around = (n, i) => {
  const x = i % n;
  const y = Math.floor(i / n);
  const out2 = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const X2 = x + dx;
      const Y2 = y + dy;
      if (X2 >= 0 && Y2 >= 0 && X2 < n && Y2 < n) out2.push(Y2 * n + X2);
    }
  return out2;
};
var countAt = (n, mines, i) => around(n, i).filter((j) => mines.has(j)).length;
function open(n, mines, cells, i) {
  if (mines.has(i)) return false;
  const stack = [i];
  while (stack.length) {
    const c2 = stack.pop();
    if (cells[c2] === 2) continue;
    cells[c2] = 2;
    if (countAt(n, mines, c2) === 0) {
      for (const j of around(n, c2)) if (cells[j] !== 2 && !mines.has(j)) stack.push(j);
    }
  }
  return true;
}
function deducible(n, mineList, first) {
  const mines = new Set(mineList);
  const cells = Array(n * n).fill(0);
  open(n, mines, cells, first);
  const flagged = /* @__PURE__ */ new Set();
  for (let guard = 0; guard < n * n * 4; guard++) {
    let progress = false;
    const cons = [];
    for (let i = 0; i < n * n; i++) {
      if (cells[i] !== 2) continue;
      const hid = around(n, i).filter((j) => cells[j] !== 2 && !flagged.has(j));
      const k = countAt(n, mines, i) - around(n, i).filter((j) => flagged.has(j)).length;
      if (!hid.length) continue;
      if (k === 0) {
        for (const j of hid) open(n, mines, cells, j);
        progress = true;
      } else if (k === hid.length) {
        for (const j of hid) flagged.add(j);
        progress = true;
      } else cons.push({ cells: hid, k });
    }
    if (!progress)
      for (const a of cons)
        for (const b of cons) {
          if (a === b || !a.cells.every((c2) => b.cells.includes(c2))) continue;
          const rest = b.cells.filter((c2) => !a.cells.includes(c2));
          if (!rest.length) continue;
          const k = b.k - a.k;
          if (k === 0) rest.forEach((j) => open(n, mines, cells, j));
          else if (k === rest.length) rest.forEach((j) => flagged.add(j));
          else continue;
          progress = true;
        }
    if (cells.filter((c2) => c2 === 2).length === n * n - mines.size) return true;
    if (!progress) return false;
  }
  return false;
}
function generate(g2, first) {
  g2.gen = { s: g2.rng.s, first };
  const banned = /* @__PURE__ */ new Set([first, ...around(g2.n, first)]);
  const pool = [...Array(g2.n * g2.n).keys()].filter((i) => !banned.has(i));
  for (let attempt = 0; attempt < 300; attempt++) {
    const mines = shuffle(g2.rng, [...pool]).slice(0, g2.runes);
    const ok = deducible(g2.n, mines, first);
    if (!g2.wantDeducible || ok || attempt === 299) {
      g2.mines = mines.sort((a, b) => a - b);
      g2.deducible = ok;
      return;
    }
  }
}
function minesOf(g2) {
  if (!g2.mines.length && g2.gen) {
    const rng = g2.rng;
    g2.rng = { s: g2.gen.s };
    generate(g2, g2.gen.first);
    g2.rng = rng;
  }
  return g2.mines;
}
var hideRunes = (g2) => ({ ...g2, mines: [] });
var runesRules = {
  kind: "runes",
  levels: {
    apprentice: [{ label: "5\xD75 \xB7 3 runas \xB7 dedut\xEDvel" }],
    expert: [{ label: "8\xD78 \xB7 10 runas \xB7 dedut\xEDvel" }],
    master: [{ label: "12\xD712 \xB7 24 runas \xB7 pode exigir palpite" }]
  },
  create(d, _level, seed) {
    const L = LEVELS2[d];
    return {
      n: L.n,
      runes: L.runes,
      mines: [],
      cells: Array(L.n * L.n).fill(0),
      rng: rngFrom(seed),
      gen: null,
      wantDeducible: L.deducible,
      deducible: null,
      reveals: 0,
      state: "ACTIVE",
      why: ""
    };
  },
  status: (g2) => g2.state,
  score: (g2) => g2.cells.filter((c2) => c2 === 2).length,
  reason: (g2) => g2.why,
  view: (g2) => {
    const mines = new Set(minesOf(g2));
    return {
      w: g2.n,
      h: g2.n,
      runes: g2.runes,
      // só o que o jogador já tem: revelada → número; marcada → 'F'; oculta → null.
      // Runas só aparecem depois da explosão (fim da tentativa).
      cells: g2.cells.map(
        (c2, i) => c2 === 2 ? countAt(g2.n, mines, i) : c2 === 1 ? "F" : g2.state === "DEFEAT" && mines.has(i) ? "X" : null
      ),
      deducible: g2.deducible
    };
  },
  api: {
    get_rune_count: { arity: [0, 0], cost: "sense", fn: (g2) => g2.runes },
    is_deducible: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.deducible === null ? g2.wantDeducible : g2.deducible
    },
    get_cell_state: {
      arity: [2, 2],
      cost: "sense",
      fn(g2, a) {
        const [x, y] = cellArg("get_cell_state", a, g2.n, g2.n);
        const c2 = g2.cells[y * g2.n + x];
        return en("CellState", c2 === 2 ? "Revealed" : c2 === 1 ? "Flagged" : "Hidden");
      }
    },
    get_adjacent_count: {
      arity: [2, 2],
      cost: "sense",
      fn(g2, a) {
        const [x, y] = cellArg("get_adjacent_count", a, g2.n, g2.n);
        const i = y * g2.n + x;
        return g2.cells[i] === 2 ? countAt(g2.n, new Set(minesOf(g2)), i) : null;
      }
    },
    reveal_tile: {
      arity: [2, 2],
      cost: "action",
      acts: true,
      fn(g2, a) {
        if (g2.state !== "ACTIVE") throw new ChallengeError("A tentativa j\xE1 terminou. Use leave_challenge().");
        const [x, y] = cellArg("reveal_tile", a, g2.n, g2.n);
        const i = y * g2.n + x;
        if (g2.cells[i] === 1)
          throw new ChallengeError(`(${x}, ${y}) est\xE1 marcada. Use unflag_tile() antes de revelar.`);
        if (!minesOf(g2).length) generate(g2, i);
        g2.reveals++;
        const mines = new Set(g2.mines);
        if (!open(g2.n, mines, g2.cells, i)) {
          g2.state = "DEFEAT";
          g2.why = `Runa explosiva em (${x}, ${y}).`;
          return -1;
        }
        if (g2.cells.filter((c2) => c2 === 2).length === g2.n * g2.n - g2.runes) {
          g2.state = "VICTORY";
          g2.why = "Todas as c\xE9lulas seguras reveladas.";
        }
        return countAt(g2.n, mines, i);
      }
    },
    flag_tile: {
      arity: [2, 2],
      cost: "sense",
      acts: true,
      fn(g2, a) {
        const [x, y] = cellArg("flag_tile", a, g2.n, g2.n);
        const i = y * g2.n + x;
        if (g2.cells[i] !== 0) return false;
        g2.cells[i] = 1;
        return true;
      }
    },
    unflag_tile: {
      arity: [2, 2],
      cost: "sense",
      acts: true,
      fn(g2, a) {
        const [x, y] = cellArg("unflag_tile", a, g2.n, g2.n);
        const i = y * g2.n + x;
        if (g2.cells[i] !== 1) return false;
        g2.cells[i] = 0;
        return true;
      }
    }
  }
};

// packages/engine/src/challenges/snake.ts
var SIZES = { apprentice: [4, 6], expert: [8, 12], master: [16] };
function placeOrb(g2) {
  const occ = new Set(g2.body.map(([x, y]) => y * g2.w + x));
  const free = g2.w * g2.h - occ.size;
  if (free === 0) {
    g2.orb = null;
    g2.state = "VICTORY";
    g2.why = "Tabuleiro preenchido.";
    return;
  }
  let k = randInt(g2.rng, free);
  for (let i = 0; i < g2.w * g2.h; i++) {
    if (occ.has(i)) continue;
    if (k-- === 0) {
      g2.orb = [i % g2.w, Math.floor(i / g2.w)];
      return;
    }
  }
}
function plan(g2, d) {
  const [hx, hy] = g2.body[0];
  const [dx, dy] = VEC[d];
  const nx = hx + dx;
  const ny = hy + dy;
  if (nx < 0 || ny < 0 || nx >= g2.w || ny >= g2.h)
    return { ok: false, why: `Bateu na parede em (${nx}, ${ny}).` };
  const eat = !!g2.orb && g2.orb[0] === nx && g2.orb[1] === ny;
  const last = g2.body.length - 1;
  for (let i = 0; i <= last; i++) {
    if (i === last && !eat) break;
    const [bx, by] = g2.body[i];
    if (bx === nx && by === ny) return { ok: false, why: `Colidiu com o pr\xF3prio corpo em (${nx}, ${ny}).` };
  }
  return { ok: true, head: [nx, ny], eat };
}
var snakeRules = {
  kind: "snake",
  levels: {
    apprentice: SIZES.apprentice.map((n) => ({ label: `${n}\xD7${n}` })),
    expert: SIZES.expert.map((n) => ({ label: `${n}\xD7${n}` })),
    master: SIZES.master.map((n) => ({ label: `${n}\xD7${n}` }))
  },
  create(d, level, seed, artifact) {
    const n = SIZES[d][level - 1] ?? SIZES[d][0];
    const g2 = {
      w: n,
      h: n,
      body: [[0, 0]],
      dir: "East",
      orb: null,
      rng: rngFrom(seed),
      moves: 0,
      state: "ACTIVE",
      why: "",
      budget: artifact === "scarcity_relic" ? n * n * 6 : null
    };
    placeOrb(g2);
    return g2;
  },
  status: (g2) => g2.state,
  score: (g2) => g2.body.length,
  reason: (g2) => g2.why,
  view: (g2) => ({ w: g2.w, h: g2.h, body: g2.body, orb: g2.orb, dir: g2.dir, moves: g2.moves, budget: g2.budget }),
  api: {
    get_snake_length: { arity: [0, 0], cost: "sense", fn: (g2) => g2.body.length },
    get_snake_head: { arity: [0, 0], cost: "sense", fn: (g2) => xy(...g2.body[0]) },
    get_snake_body: { arity: [0, 0], cost: "sense", fn: (g2) => g2.body.map(([x, y]) => xy(x, y)) },
    get_orb_position: { arity: [0, 0], cost: "sense", fn: (g2) => g2.orb ? xy(...g2.orb) : null },
    get_snake_direction: { arity: [0, 0], cost: "sense", fn: (g2) => en("Direction", g2.dir) },
    can_move: {
      arity: [1, 1],
      cost: "sense",
      fn: (g2, a, ctx) => g2.state === "ACTIVE" && plan(g2, transformDir(dirArg("can_move", a[0]), ctx.artifact, g2.moves)).ok
    },
    move: {
      arity: [1, 1],
      cost: "action",
      acts: true,
      fn(g2, a, ctx) {
        if (g2.state !== "ACTIVE")
          throw new ChallengeError("A tentativa da Serpente j\xE1 terminou. Use leave_challenge().");
        const d = transformDir(dirArg("move", a[0]), ctx.artifact, g2.moves);
        g2.moves++;
        if (g2.budget !== null && --g2.budget < 0) {
          g2.state = "DEFEAT";
          g2.why = "Movimentos da Rel\xEDquia da Escassez esgotados.";
          return false;
        }
        const p = plan(g2, d);
        if (!p.ok) {
          g2.state = "DEFEAT";
          g2.why = p.why;
          return false;
        }
        g2.body.unshift(p.head);
        if (!p.eat) g2.body.pop();
        g2.dir = d;
        if (p.eat) placeOrb(g2);
        return true;
      }
    }
  }
};

// packages/engine/src/challenges/sokoban.ts
var SOKOBAN_MAPS = {
  apprentice: [
    ["#######", "#@ $ .#", "#######"],
    ["######", "#    #", "# $$ #", "#@ ..#", "######"],
    ["#######", "#.    #", "#  $  #", "#  @  #", "#######"],
    ["########", "#  .   #", "# $##$ #", "#@  .  #", "########"]
  ],
  expert: [
    ["########", "#   #  #", "# $   .#", "#  ##$ #", "#@  .  #", "########"],
    ["#######", "#.  ..#", "# $$  #", "#  $ @#", "#     #", "#######"],
    ["########", "#.  #  #", "#.$ $  #", "#   #$ #", "# @   .#", "########"],
    ["########", "#  #   #", "# $  $ #", "#   ## #", "#.  @ .#", "########"]
  ],
  master: [
    ["#########", "#   #   #", "# $ $ $ #", "#.# @ #.#", "#   $   #", "#.  #  .#", "#########"],
    ["#########", "#..     #", "#.. $ $ #", "#   $ $ #", "#   @   #", "#########"],
    [
      "##########",
      "#   ##   #",
      "# $    $ #",
      "#  #..#  #",
      "#  #..#  #",
      "# $    $ #",
      "#   @    #",
      "##########"
    ],
    ["#########", "#   .   #", "# #$#$# #", "# . @ . #", "# #$#$# #", "#   .   #", "#########"]
  ]
};
function parseSoko(rows) {
  const w = Math.max(...rows.map((r) => r.length));
  const m2 = { w, h: rows.length, walls: /* @__PURE__ */ new Set(), goals: [], boxes: [], keeper: -1 };
  rows.forEach((r, y) => {
    for (let x = 0; x < w; x++) {
      const c2 = r[x] ?? "#";
      const i = y * w + x;
      if (c2 === "#") m2.walls.add(i);
      if (c2 === "." || c2 === "*" || c2 === "+") m2.goals.push(i);
      if (c2 === "$" || c2 === "*") m2.boxes.push(i);
      if (c2 === "@" || c2 === "+") m2.keeper = i;
    }
  });
  return m2;
}
var step = (w, i, d) => i + VEC[d][0] + VEC[d][1] * w;
function sokoMove(m2, keeper, boxes, d, slide) {
  const has = (i) => boxes.includes(i);
  let k = keeper;
  let moved = false;
  for (; ; ) {
    const n = step(m2.w, k, d);
    if (m2.walls.has(n)) break;
    if (has(n)) {
      const b = step(m2.w, n, d);
      if (m2.walls.has(b) || has(b)) break;
      return { keeper: n, boxes: boxes.map((x) => x === n ? b : x), pushed: true };
    }
    k = n;
    moved = true;
    if (!slide) break;
  }
  return moved ? { keeper: k, boxes, pushed: false } : null;
}
function solveSoko(rows, slide = false, limit = 4e5) {
  const m2 = parseSoko(rows);
  const goal = [...m2.goals].sort((a, b) => a - b).join(",");
  const dead = (i) => !m2.goals.includes(i) && (m2.walls.has(i - 1) || m2.walls.has(i + 1)) && (m2.walls.has(i - m2.w) || m2.walls.has(i + m2.w));
  const dirs = ["North", "East", "South", "West"];
  const sorted2 = (b) => [...b].sort((x, y) => x - y);
  const reach = (k, b) => {
    const seen2 = /* @__PURE__ */ new Set([k]);
    const q = [k];
    while (q.length) {
      const c2 = q.pop();
      for (const d of dirs) {
        const n = step(m2.w, c2, d);
        if (!m2.walls.has(n) && !b.includes(n) && !seen2.has(n)) {
          seen2.add(n);
          q.push(n);
        }
      }
    }
    return seen2;
  };
  const key2 = (k, b) => `${slide ? k : Math.min(...reach(k, b))}|${sorted2(b).join(",")}`;
  const seen = /* @__PURE__ */ new Set([key2(m2.keeper, m2.boxes)]);
  let frontier = [[m2.keeper, m2.boxes]];
  for (let depth = 0; frontier.length && seen.size < limit; depth++) {
    const next = [];
    for (const [k, b] of frontier) {
      if (sorted2(b).join(",") === goal) return depth;
      const starts = slide ? [k] : [...reach(k, b)];
      for (const s0 of starts)
        for (const d of dirs) {
          if (!slide && !b.includes(step(m2.w, s0, d))) continue;
          const r = sokoMove(m2, s0, b, d, slide);
          if (!r || r.pushed && r.boxes.some(dead)) continue;
          const s2 = key2(r.keeper, r.boxes);
          if (seen.has(s2)) continue;
          seen.add(s2);
          next.push([r.keeper, r.boxes]);
        }
    }
    frontier = next;
  }
  return null;
}
var CELL = (g2, x, y) => g2.rows[y]?.[x] ?? "#";
var sokobanRules = {
  kind: "sokoban",
  levels: {
    apprentice: SOKOBAN_MAPS.apprentice.map((_, i) => ({ label: `C\xE2mara ${i + 1}` })),
    expert: SOKOBAN_MAPS.expert.map((_, i) => ({ label: `C\xE2mara ${i + 5}` })),
    master: SOKOBAN_MAPS.master.map((_, i) => ({ label: `C\xE2mara ${i + 9}` }))
  },
  create(d, level, _seed, artifact) {
    const rows = SOKOBAN_MAPS[d][level - 1] ?? SOKOBAN_MAPS[d][0];
    const m2 = parseSoko(rows);
    const slide = artifact === "gravity_ring";
    if (slide && solveSoko(rows, true) === null)
      throw new ChallengeError(
        "Esta c\xE2mara n\xE3o tem solu\xE7\xE3o com o Anel da Gravidade. Escolha outra c\xE2mara ou outro artefato."
      );
    return {
      rows,
      w: m2.w,
      h: m2.h,
      keeper: m2.keeper,
      boxes: m2.boxes,
      moves: 0,
      pushes: 0,
      invalid: 0,
      slide,
      budget: artifact === "scarcity_relic" ? (solveSoko(rows) ?? 50) * 2 : null
    };
  },
  status(g2) {
    const goals = parseSoko(g2.rows).goals;
    if (g2.boxes.every((b) => goals.includes(b))) return "VICTORY";
    if (g2.budget !== null && g2.budget < 0) return "DEFEAT";
    return "ACTIVE";
  },
  score: (g2) => Math.max(0, 1e3 - g2.moves * 5 - g2.pushes * 2),
  reason: (g2) => g2.budget !== null && g2.budget < 0 ? "Movimentos da Rel\xEDquia da Escassez esgotados." : "",
  view: (g2) => ({
    w: g2.w,
    h: g2.h,
    rows: g2.rows.map((r) => r.replace(/[$@*+]/g, (c2) => c2 === "*" || c2 === "+" ? "." : " ")),
    keeper: [g2.keeper % g2.w, Math.floor(g2.keeper / g2.w)],
    boxes: g2.boxes.map((b) => [b % g2.w, Math.floor(b / g2.w)]),
    moves: g2.moves,
    pushes: g2.pushes,
    budget: g2.budget
  }),
  api: {
    get_blocks: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.boxes.map((b) => xy(b % g2.w, Math.floor(b / g2.w)))
    },
    get_goals: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => parseSoko(g2.rows).goals.map((b) => xy(b % g2.w, Math.floor(b / g2.w)))
    },
    get_keeper_position: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => xy(g2.keeper % g2.w, Math.floor(g2.keeper / g2.w))
    },
    get_board_cell: {
      arity: [2, 2],
      cost: "sense",
      fn(g2, a) {
        const x = int("get_board_cell", a[0], 0, g2.w - 1);
        const y = int("get_board_cell", a[1], 0, g2.h - 1);
        const c2 = CELL(g2, x, y);
        const i = y * g2.w + x;
        if (c2 === "#") return en("BoardCell", "Wall");
        if (g2.boxes.includes(i)) return en("BoardCell", "Block");
        return en("BoardCell", c2 === "." || c2 === "*" || c2 === "+" ? "Goal" : "Floor");
      }
    },
    can_move: {
      arity: [1, 1],
      cost: "sense",
      fn(g2, a, ctx) {
        const d = transformDir(dirArg("can_move", a[0]), ctx.artifact, g2.moves);
        return !!sokoMove(parseSoko(g2.rows), g2.keeper, g2.boxes, d, g2.slide);
      }
    },
    move: {
      arity: [1, 1],
      cost: "action",
      acts: true,
      fn(g2, a, ctx) {
        const d = transformDir(dirArg("move", a[0]), ctx.artifact, g2.moves);
        if (g2.budget !== null) g2.budget--;
        g2.moves++;
        const r = sokoMove(parseSoko(g2.rows), g2.keeper, g2.boxes, d, g2.slide);
        if (!r) {
          g2.invalid++;
          return false;
        }
        g2.keeper = r.keeper;
        g2.boxes = r.boxes;
        if (r.pushed) g2.pushes++;
        return true;
      }
    }
  }
};

// packages/engine/src/challenges/sudoku.ts
var LEVELS3 = {
  apprentice: { n: 4, clues: 6 },
  expert: { n: 9, clues: 32 },
  master: { n: 9, clues: 26 }
};
var boxOf = (n) => n === 4 ? 2 : 3;
function countSolutions(n, grid, cap = 2) {
  const b = boxOf(n);
  const g2 = [...grid];
  const options = (i) => {
    const x = i % n;
    const y = Math.floor(i / n);
    const used = /* @__PURE__ */ new Set();
    for (let k = 0; k < n; k++) {
      used.add(g2[y * n + k]);
      used.add(g2[k * n + x]);
    }
    const bx = x - x % b;
    const by = y - y % b;
    for (let dy = 0; dy < b; dy++) for (let dx = 0; dx < b; dx++) used.add(g2[(by + dy) * n + bx + dx]);
    const out2 = [];
    for (let v = 1; v <= n; v++) if (!used.has(v)) out2.push(v);
    return out2;
  };
  let found = 0;
  const rec = () => {
    let best = -1;
    let bestOpts = [];
    for (let i = 0; i < n * n; i++) {
      if (g2[i]) continue;
      const o = options(i);
      if (best < 0 || o.length < bestOpts.length) {
        best = i;
        bestOpts = o;
        if (o.length <= 1) break;
      }
    }
    if (best < 0) {
      found++;
      return;
    }
    for (const v of bestOpts) {
      g2[best] = v;
      rec();
      g2[best] = 0;
      if (found >= cap) return;
    }
  };
  rec();
  return found;
}
function fullGrid(n, r) {
  const b = boxOf(n);
  const base = (y, x) => (b * (y % b) + Math.floor(y / b) + x) % n + 1;
  const groups = shuffle(r, [...Array(b).keys()]);
  const rows = groups.flatMap((gr) => shuffle(r, [...Array(b).keys()]).map((k) => gr * b + k));
  const cols = shuffle(r, [...Array(b).keys()]).flatMap(
    (gr) => shuffle(r, [...Array(b).keys()]).map((k) => gr * b + k)
  );
  const digits = shuffle(
    r,
    [...Array(n).keys()].map((d) => d + 1)
  );
  const out2 = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out2.push(digits[base(rows[y], cols[x]) - 1]);
  return out2;
}
function makeSudoku(n, clues, seed) {
  const r = rngFrom(seed);
  const solution = fullGrid(n, r);
  const puzzle = [...solution];
  const order = shuffle(r, [...Array(n * n).keys()]);
  let filled = n * n;
  for (const i of order) {
    if (filled <= clues) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (countSolutions(n, puzzle) !== 1) puzzle[i] = keep;
    else filled--;
  }
  return { puzzle, solution };
}
function validFull(n, g2) {
  if (g2.some((v) => v < 1 || v > n)) return false;
  const b = boxOf(n);
  for (let k = 0; k < n; k++) {
    const row = /* @__PURE__ */ new Set();
    const col = /* @__PURE__ */ new Set();
    const box = /* @__PURE__ */ new Set();
    for (let j = 0; j < n; j++) {
      row.add(g2[k * n + j]);
      col.add(g2[j * n + k]);
      const bx = k % b * b + j % b;
      const by = Math.floor(k / b) * b + Math.floor(j / b);
      box.add(g2[by * n + bx]);
    }
    if (row.size < n || col.size < n || box.size < n) return false;
  }
  return true;
}
var sudokuRules = {
  kind: "sudoku",
  levels: {
    apprentice: [{ label: "4\xD74 \xB7 solu\xE7\xE3o \xFAnica" }],
    expert: [{ label: "9\xD79 \xB7 32 pistas \xB7 solu\xE7\xE3o \xFAnica" }],
    master: [{ label: "9\xD79 \xB7 ~26 pistas \xB7 solu\xE7\xE3o \xFAnica" }]
  },
  create(d, _level, seed) {
    const L = LEVELS3[d];
    const { puzzle } = makeSudoku(L.n, L.clues, seed);
    return { n: L.n, fixed: puzzle.map((v) => v > 0), grid: puzzle, writes: 0, solved: false };
  },
  status: (g2) => g2.solved ? "VICTORY" : "ACTIVE",
  score: (g2) => Math.max(0, 1e3 - Math.max(0, g2.writes - g2.fixed.filter((f) => !f).length) * 10),
  view: (g2) => ({ w: g2.n, h: g2.n, grid: g2.grid, fixed: g2.fixed, writes: g2.writes }),
  api: {
    get_puzzle_size: { arity: [0, 0], cost: "sense", fn: (g2) => g2.n },
    get_puzzle_cell: {
      arity: [2, 2],
      cost: "sense",
      fn(g2, a) {
        const [x, y] = cellArg("get_puzzle_cell", a, g2.n, g2.n);
        return g2.grid[y * g2.n + x];
      }
    },
    is_fixed_cell: {
      arity: [2, 2],
      cost: "sense",
      fn(g2, a) {
        const [x, y] = cellArg("is_fixed_cell", a, g2.n, g2.n);
        return g2.fixed[y * g2.n + x];
      }
    },
    set_puzzle_cell: {
      arity: [3, 3],
      cost: "action",
      acts: true,
      fn(g2, a) {
        const [x, y] = cellArg("set_puzzle_cell", a, g2.n, g2.n);
        const v = int("set_puzzle_cell", a[2], 1, g2.n);
        const i = y * g2.n + x;
        if (g2.fixed[i]) throw new ChallengeError(`(${x}, ${y}) \xE9 uma runa fixa e n\xE3o pode ser alterada.`);
        g2.grid[i] = v;
        g2.writes++;
        if (!g2.grid.includes(0)) g2.solved = validFull(g2.n, g2.grid);
        return true;
      }
    },
    clear_puzzle_cell: {
      arity: [2, 2],
      cost: "action",
      acts: true,
      fn(g2, a) {
        const [x, y] = cellArg("clear_puzzle_cell", a, g2.n, g2.n);
        const i = y * g2.n + x;
        if (g2.fixed[i]) throw new ChallengeError(`(${x}, ${y}) \xE9 uma runa fixa e n\xE3o pode ser apagada.`);
        g2.grid[i] = 0;
        return true;
      }
    }
  }
};

// packages/engine/src/challenges/tetromino.ts
var PIECES = ["I", "O", "T", "S", "Z", "J", "L"];
var BASE = {
  I: {
    n: 4,
    cells: [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1]
    ]
  },
  O: {
    n: 2,
    cells: [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1]
    ]
  },
  T: {
    n: 3,
    cells: [
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1]
    ]
  },
  S: {
    n: 3,
    cells: [
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1]
    ]
  },
  Z: {
    n: 3,
    cells: [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1]
    ]
  },
  J: {
    n: 3,
    cells: [
      [0, 0],
      [0, 1],
      [1, 1],
      [2, 1]
    ]
  },
  L: {
    n: 3,
    cells: [
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1]
    ]
  }
};
function shape(p, r) {
  const { n, cells } = BASE[p];
  let c2 = cells;
  for (let i = 0; i < (r % 4 + 4) % 4; i++) c2 = c2.map(([x, y]) => [n - 1 - y, x]);
  return c2;
}
var LEVELS4 = {
  apprentice: { w: 6, h: 12, target: 4, gravity: 4e3, preview: true, pieces: 40 },
  expert: { w: 8, h: 14, target: 10, gravity: 3e3, preview: true, pieces: 80 },
  master: { w: 10, h: 16, target: 20, gravity: 1500, preview: false, pieces: 140 }
};
var fits = (g2, p, r, x, y) => shape(p, r).every(([cx, cy]) => {
  const X2 = x + cx;
  const Y2 = y + cy;
  return X2 >= 0 && X2 < g2.w && Y2 >= 0 && Y2 < g2.h && g2.grid[Y2][X2] === 0;
});
function refill(g2) {
  while (g2.queue.length < 2) g2.queue.push(...shuffle(g2.rng, [...PIECES]));
}
function spawn(g2) {
  refill(g2);
  g2.piece = g2.queue.shift();
  g2.rot = 0;
  g2.x = Math.floor((g2.w - BASE[g2.piece].n) / 2);
  g2.y = 0;
  g2.spawned++;
  if (g2.spawned > g2.maxPieces) {
    g2.state = "DEFEAT";
    g2.why = `As ${g2.maxPieces} pe\xE7as da forja acabaram antes de ${g2.target} linhas.`;
  } else if (!fits(g2, g2.piece, 0, g2.x, 0)) {
    g2.state = "DEFEAT";
    g2.why = "Sem espa\xE7o para a nova pe\xE7a.";
  }
}
function lock(g2) {
  const id = PIECES.indexOf(g2.piece) + 1;
  for (const [cx, cy] of shape(g2.piece, g2.rot)) g2.grid[g2.y + cy][g2.x + cx] = id;
  const keep = g2.grid.filter((row) => row.some((c2) => c2 === 0));
  const k = g2.h - keep.length;
  g2.grid = [...Array.from({ length: k }, () => Array(g2.w).fill(0)), ...keep];
  g2.lines += k;
  g2.score += [0, 100, 300, 500, 800][k];
  if (g2.lines >= g2.target) {
    g2.state = "VICTORY";
    g2.why = `${g2.lines} linhas forjadas.`;
  } else spawn(g2);
  return k;
}
function gravityStep(g2) {
  if (fits(g2, g2.piece, g2.rot, g2.x, g2.y + 1)) g2.y++;
  else lock(g2);
}
var tetrominoRules = {
  kind: "tetromino",
  levels: {
    apprentice: [{ label: "6\xD712 \xB7 4 linhas" }],
    expert: [{ label: "8\xD714 \xB7 10 linhas" }],
    master: [{ label: "10\xD716 \xB7 20 linhas, sem pr\xE9via" }]
  },
  create(d, _level, seed) {
    const L = LEVELS4[d];
    const g2 = {
      w: L.w,
      h: L.h,
      grid: Array.from({ length: L.h }, () => Array(L.w).fill(0)),
      piece: "I",
      rot: 0,
      x: 0,
      y: 0,
      queue: [],
      rng: rngFrom(seed),
      gravity: L.gravity,
      last: -1,
      lines: 0,
      target: L.target,
      score: 0,
      spawned: 0,
      maxPieces: L.pieces,
      preview: L.preview,
      state: "ACTIVE",
      why: ""
    };
    spawn(g2);
    return g2;
  },
  catchUp(g2, tick2) {
    if (g2.last < 0) g2.last = tick2;
    while (g2.state === "ACTIVE" && tick2 - g2.last >= g2.gravity) {
      g2.last += g2.gravity;
      gravityStep(g2);
    }
  },
  due: (g2) => g2.last + g2.gravity,
  status: (g2) => g2.state,
  score: (g2) => g2.score,
  reason: (g2) => g2.why,
  view: (g2) => ({
    w: g2.w,
    h: g2.h,
    grid: g2.grid,
    piece: g2.piece,
    cells: shape(g2.piece, g2.rot).map(([x, y]) => [g2.x + x, g2.y + y]),
    next: g2.preview ? g2.queue[0] : null,
    lines: g2.lines,
    target: g2.target,
    score: g2.score
  }),
  api: {
    get_board: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.grid.map((r) => r.map((c2) => c2 ? 1 : 0))
    },
    get_current_piece: { arity: [0, 0], cost: "sense", fn: (g2) => en("Piece", g2.piece) },
    get_next_piece: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => g2.preview ? en("Piece", g2.queue[0]) : null
    },
    get_piece_position: { arity: [0, 0], cost: "sense", fn: (g2) => xy(g2.x, g2.y) },
    get_piece_rotation: { arity: [0, 0], cost: "sense", fn: (g2) => g2.rot },
    get_piece_cells: {
      arity: [0, 0],
      cost: "sense",
      fn: (g2) => shape(g2.piece, g2.rot).map(([x, y]) => xy(g2.x + x, g2.y + y))
    },
    get_piece_shape: {
      arity: [1, 2],
      cost: "sense",
      fn(_g, a) {
        const p = a[0];
        if (typeof p !== "string" || !PIECES.includes(p))
          throw new ChallengeError("get_piece_shape() espera uma pe\xE7a, como Piece.T.");
        const r = a.length > 1 ? a[1] : 0;
        if (typeof r !== "number" || !Number.isInteger(r))
          throw new ChallengeError("A rota\xE7\xE3o deve ser um inteiro.");
        return shape(p, r).map(([x, y]) => tup(x, y));
      }
    },
    get_lines_cleared: { arity: [0, 0], cost: "sense", fn: (g2) => g2.lines },
    rotate_piece: {
      arity: [0, 0],
      cost: "action",
      acts: true,
      fn(g2) {
        if (g2.state !== "ACTIVE") return false;
        const r = (g2.rot + 1) % 4;
        if (!fits(g2, g2.piece, r, g2.x, g2.y)) return false;
        g2.rot = r;
        return true;
      }
    },
    move_piece: {
      arity: [1, 1],
      cost: "action",
      acts: true,
      fn(g2, a) {
        const d = dirArg("move_piece", a[0]);
        if (d === "North")
          throw new ChallengeError("move_piece() aceita West, East ou South: pe\xE7as n\xE3o sobem.");
        if (g2.state !== "ACTIVE") return false;
        const dx = d === "West" ? -1 : d === "East" ? 1 : 0;
        const dy = d === "South" ? 1 : 0;
        if (!fits(g2, g2.piece, g2.rot, g2.x + dx, g2.y + dy)) return false;
        g2.x += dx;
        g2.y += dy;
        return true;
      }
    },
    drop_piece: {
      arity: [0, 0],
      cost: "action",
      acts: true,
      fn(g2) {
        if (g2.state !== "ACTIVE") return 0;
        while (fits(g2, g2.piece, g2.rot, g2.x, g2.y + 1)) g2.y++;
        return lock(g2);
      }
    }
  }
};

// packages/engine/src/tech.ts
var gameFns = (r) => Object.keys(r.api).filter((n) => n !== "move" && n !== "can_move");
var CHALLENGE_CONSTANTS = [
  "Sokoban",
  "Snake",
  "Tetromino",
  "RuneField",
  "Mirrors",
  "Siege",
  "Circuits",
  "Sudoku",
  "Chess",
  "Automaton"
];
var t = (id, name, category, cost, requires, description, extra = {}) => ({
  id,
  name,
  category,
  description,
  requires,
  cost: { coins: cost, ...extra.jelly ? { jelly: extra.jelly } : {}, ...extra.materials ?? {} },
  ...extra.minLevel ? { minLevel: extra.minLevel } : {},
  unlocksFunctions: extra.unlocksFunctions ?? [],
  unlocksSyntax: extra.unlocksSyntax ?? [],
  ...extra.arena ? { arena: extra.arena } : {}
});
var EVENT_FUNCTIONS = /* @__PURE__ */ new Set([
  "get_active_events",
  "get_event_type",
  "get_event_duration",
  "get_event_modifiers",
  "forecast_event"
]);
var TECHS = [
  {
    id: "arcane_academy",
    name: "Academia Arcana",
    category: "academia",
    description: "Abre li\xE7\xF5es guiadas, contratos avaliados e a Torre da Computa\xE7\xE3o.",
    cost: { coins: 3 },
    requires: ["while"],
    unlocksFunctions: [],
    unlocksSyntax: []
  },
  t("attack", "Ataque", "fundamentos", 0, [], "Ordena que o guerreiro golpeie o inimigo com a espada.", {
    unlocksFunctions: ["attack"]
  }),
  t(
    "collect",
    "Coleta",
    "fundamentos",
    1,
    ["attack"],
    "Recolhe moedas e gelatina deixadas pelos inimigos derrotados.",
    { unlocksFunctions: ["collect"] }
  ),
  t(
    "while",
    "Automa\xE7\xE3o b\xE1sica: while",
    "fundamentos",
    5,
    ["collect"],
    "Repete um bloco de c\xF3digo enquanto a condi\xE7\xE3o for verdadeira.",
    { unlocksSyntax: ["while"] }
  ),
  t(
    "enemy_sense",
    "Sensor de inimigo",
    "exploracao",
    8,
    ["while"],
    "Perguntar antes de agir: h\xE1 um slime aqui? D\xE1 para atacar? H\xE1 algo para coletar?",
    {
      unlocksFunctions: [
        "enemy_nearby",
        "can_attack",
        "can_collect",
        "get_enemy_type",
        "get_enemy_health",
        "Enemy"
      ]
    }
  ),
  t(
    "if",
    "Condicional: if",
    "logica",
    12,
    ["enemy_sense"],
    "Executa um bloco somente quando uma condi\xE7\xE3o \xE9 verdadeira.",
    { unlocksSyntax: ["if"] }
  ),
  t(
    "movement",
    "Movimenta\xE7\xE3o",
    "exploracao",
    15,
    ["while"],
    "Move o guerreiro entre as c\xE9lulas da arena com move(dire\xE7\xE3o).",
    {
      unlocksFunctions: ["move", "can_move", "North", "East", "South", "West"]
    }
  ),
  t(
    "else_elif",
    "Alternativas: else e elif",
    "logica",
    20,
    ["if", "movement"],
    "Escolhe entre v\xE1rios caminhos: se n\xE3o for isto, tente aquilo.",
    { unlocksSyntax: ["else"] }
  ),
  t(
    "arena2",
    "Arena 2\xD72",
    "exploracao",
    25,
    ["movement"],
    "Expande a arena para 4 c\xE9lulas, cada uma com seu pr\xF3prio slime.",
    { arena: 2, jelly: 5 }
  ),
  t("variables", "Vari\xE1veis", "logica", 30, ["movement"], "Guarda valores com nome para usar depois.", {
    unlocksSyntax: ["variables"]
  }),
  t(
    "compare",
    "Compara\xE7\xF5es",
    "logica",
    35,
    ["variables", "if"],
    "Compara valores: ==, !=, <, >, <=, >=, in.",
    { unlocksSyntax: ["compare"] }
  ),
  t(
    "for_range",
    "Repeti\xE7\xE3o: for e range",
    "logica",
    45,
    ["while"],
    "Repete um n\xFAmero conhecido de vezes, ou percorre uma sequ\xEAncia.",
    { unlocksSyntax: ["for"], unlocksFunctions: ["range"] }
  ),
  t(
    "math",
    "Matem\xE1tica b\xE1sica",
    "logica",
    50,
    ["variables", "for_range"],
    "Soma, subtra\xE7\xE3o, multiplica\xE7\xE3o, divis\xE3o, m\xF3dulo e pot\xEAncia.",
    { unlocksSyntax: ["math"] }
  ),
  t(
    "pos_sense",
    "Sensores de posi\xE7\xE3o",
    "exploracao",
    60,
    ["movement", "compare"],
    "Descobre onde o guerreiro est\xE1 e qual o tamanho da arena.",
    {
      unlocksFunctions: ["get_position", "get_pos_x", "get_pos_y", "get_width", "get_height"]
    }
  ),
  t("arena3", "Arena 3\xD73", "exploracao", 75, ["arena2", "for_range"], "Expande a arena para 9 c\xE9lulas.", {
    arena: 3,
    jelly: 15
  }),
  t(
    "bool_ops",
    "Operadores booleanos",
    "logica",
    85,
    ["if", "compare"],
    "Combina condi\xE7\xF5es com and, or e not.",
    { unlocksSyntax: ["bool"] }
  ),
  t(
    "flow",
    "Controle de fluxo: break e continue",
    "logica",
    100,
    ["if", "for_range"],
    "Sai de um loop (break) ou pula para a pr\xF3xima volta (continue).",
    { unlocksSyntax: ["flow"] }
  ),
  t(
    "functions",
    "Fun\xE7\xF5es",
    "modularizacao",
    120,
    ["variables", "for_range", "if"],
    "D\xE1 nome a um bloco de c\xF3digo para reutiliz\xE1-lo.",
    { unlocksSyntax: ["def"] }
  ),
  t(
    "params",
    "Par\xE2metros",
    "modularizacao",
    150,
    ["functions"],
    "Entrega valores a uma fun\xE7\xE3o quando ela \xE9 chamada.",
    { unlocksSyntax: ["params"] }
  ),
  t(
    "returns",
    "Retornos",
    "modularizacao",
    180,
    ["functions"],
    "Uma fun\xE7\xE3o devolve um resultado com return.",
    { unlocksSyntax: ["return"] }
  ),
  t("arena4", "Arena 4\xD74", "exploracao", 200, ["arena3"], "Expande a arena para 16 c\xE9lulas.", {
    arena: 4,
    jelly: 40,
    minLevel: 3
  }),
  t(
    "lists",
    "Listas",
    "dados",
    220,
    ["variables", "for_range"],
    "Guarda v\xE1rios valores em ordem; cresce com append().",
    { unlocksSyntax: ["list"], unlocksFunctions: ["len"] }
  ),
  t(
    "tuples",
    "Tuplas",
    "dados",
    250,
    ["variables"],
    "Agrupa valores que n\xE3o mudam, como uma posi\xE7\xE3o (x, y).",
    { unlocksSyntax: ["tuple"] }
  ),
  t("dicts", "Dicion\xE1rios", "dados", 300, ["variables", "lists"], "Associa chaves a valores.", {
    unlocksSyntax: ["dict"]
  }),
  t(
    "sets",
    "Conjuntos",
    "dados",
    350,
    ["lists", "tuples", "pos_sense"],
    "Guarda itens \xFAnicos e responde r\xE1pido: j\xE1 vi isto?",
    { unlocksSyntax: ["set"], unlocksFunctions: ["set"] }
  ),
  t("arena5", "Arena 5\xD75", "exploracao", 400, ["arena4"], "Expande a arena para 25 c\xE9lulas.", {
    arena: 5,
    jelly: 80,
    minLevel: 4
  }),
  t("arena8", "Arena 8\xD78", "exploracao", 800, ["arena5"], "Expande a arena para 64 c\xE9lulas.", {
    arena: 8,
    jelly: 200,
    minLevel: 6
  }),
  t(
    "print_tech",
    "Diagn\xF3stico: print",
    "infra",
    10,
    ["while"],
    "Escreve mensagens no console para entender seu c\xF3digo.",
    { unlocksFunctions: ["print"] }
  ),
  t(
    "resource_sense",
    "Sensores de recursos",
    "infra",
    30,
    ["variables", "compare"],
    "Consulta moedas, gelatina, n\xEDvel, experi\xEAncia e vida.",
    {
      unlocksFunctions: [
        "get_gold",
        "get_resource",
        "get_level",
        "get_experience",
        "get_health",
        "get_max_health",
        "Resource"
      ]
    }
  ),
  t(
    "time_sense",
    "Informa\xE7\xF5es temporais",
    "infra",
    40,
    ["while"],
    "Consulta o rel\xF3gio simulado e espera sem gastar a\xE7\xF5es.",
    { unlocksFunctions: ["get_tick", "wait"] }
  ),
  t("swift1", "Reflexos I", "infra", 150, ["while"], "Ataque, coleta e movimento 20% mais r\xE1pidos.", {
    jelly: 20
  }),
  t(
    "swift2",
    "Reflexos II",
    "infra",
    400,
    ["swift1"],
    "Ataque, coleta e movimento 40% mais r\xE1pidos no total.",
    { jelly: 60, minLevel: 3 }
  ),
  // ---------- implementação 03: invocação, criaturas e sensores ----------
  t(
    "tile_clear",
    "Limpeza de c\xE9lulas",
    "invocacao",
    30,
    ["if"],
    "Limpa uma c\xE9lula: tira o slime para abrir espa\xE7o a invoca\xE7\xF5es, ou devolve a c\xE9lula aos slimes.",
    {
      jelly: 5,
      unlocksFunctions: ["clear_tile"]
    }
  ),
  t(
    "summon_basic",
    "Invoca\xE7\xE3o b\xE1sica",
    "invocacao",
    40,
    ["tile_clear"],
    "Invoca criaturas em c\xE9lulas limpas, pagando materiais de outras criaturas.",
    {
      jelly: 10,
      unlocksFunctions: ["summon", "can_summon"]
    }
  ),
  t(
    "skeleton",
    "Esqueleto",
    "invocacao",
    60,
    ["summon_basic"],
    "Invoca Esqueletos: fortes quando juntos, rendem ossos.",
    { jelly: 15 }
  ),
  t(
    "circle",
    "C\xEDrculos m\xE1gicos",
    "invocacao",
    90,
    ["skeleton"],
    "Prepara a c\xE9lula com um c\xEDrculo m\xE1gico, exigido pelos elementais e construtos.",
    {
      materials: { bones: 10 },
      unlocksFunctions: ["prepare_circle"]
    }
  ),
  t(
    "tile_sense",
    "Tipo de superf\xEDcie",
    "exploracao",
    40,
    ["circle", "compare"],
    "Pergunta se a c\xE9lula \xE9 pedra comum ou c\xEDrculo m\xE1gico.",
    {
      unlocksFunctions: ["get_tile_type", "Tile"]
    }
  ),
  t(
    "cost_sense",
    "Consulta de custos",
    "exploracao",
    60,
    ["summon_basic", "dicts", "resource_sense"],
    "Descobre quanto custa invocar uma criatura, como um dicion\xE1rio.",
    {
      unlocksFunctions: ["get_cost"]
    }
  ),
  t(
    "crystal",
    "Elemental de Cristal",
    "invocacao",
    120,
    ["circle"],
    "Invoca Elementais de Cristal: exigem c\xEDrculo, gelatina e ossos; rendem cristais.",
    {
      materials: { bones: 15 }
    }
  ),
  t(
    "creature_state",
    "Estado de criatura",
    "exploracao",
    100,
    ["crystal", "compare"],
    "Consulta o estado da criatura: materializando, pronta, defeituosa, derrotada.",
    {
      materials: { crystals: 5 },
      unlocksFunctions: ["get_enemy_state", "EnemyState"]
    }
  ),
  t(
    "golem",
    "Golem de Fus\xE3o",
    "invocacao",
    180,
    ["creature_state", "arena2", "for_range"],
    "Invoca Golens, que podem falhar ao materializar e se fundir em quadrados completos.",
    {
      materials: { crystals: 15 }
    }
  ),
  t(
    "fusion_sense",
    "Estado de fus\xE3o",
    "exploracao",
    150,
    ["golem"],
    "Pergunta se o golem atual \xE9 parte de uma fus\xE3o e qual o tamanho.",
    {
      materials: { crystals: 10 },
      unlocksFunctions: ["is_fused", "get_fusion_size"]
    }
  ),
  t(
    "measure",
    "Medi\xE7\xE3o",
    "exploracao",
    200,
    ["creature_state", "compare"],
    "Mede a intensidade ou o valor r\xFAnico da criatura atual.",
    {
      materials: { crystals: 15 },
      unlocksFunctions: ["measure"]
    }
  ),
  t(
    "measure_adjacent",
    "Medi\xE7\xE3o adjacente",
    "exploracao",
    200,
    ["measure"],
    "Mede a criatura de uma c\xE9lula vizinha: measure(North).",
    {
      materials: { crystals: 15 }
    }
  ),
  t(
    "energy",
    "Elemental de Energia",
    "invocacao",
    250,
    ["measure", "arena3"],
    "Invoca Elementais de Energia: cada um com sua intensidade arcana.",
    {
      materials: { crystals: 20 }
    }
  ),
  t(
    "swap",
    "Troca de criaturas",
    "exploracao",
    150,
    ["measure"],
    "Troca a criatura atual com a vizinha: swap(dire\xE7\xE3o).",
    {
      materials: { crystals: 10 },
      unlocksFunctions: ["swap"]
    }
  ),
  t(
    "rune",
    "Guardi\xE3o R\xFAnico",
    "invocacao",
    350,
    ["swap", "golem"],
    "Invoca Guardi\xF5es R\xFAnicos. Um tabuleiro ordenado dispara uma rea\xE7\xE3o em cadeia.",
    {
      materials: { crystals: 20, cores: 10 }
    }
  ),
  t(
    "resonance",
    "Resson\xE2ncia",
    "exploracao",
    300,
    ["crystal", "tuples", "golem"],
    "Descobre a sinergia exigida por um Elemental de Cristal.",
    {
      materials: { crystals: 15, cores: 10 },
      unlocksFunctions: ["get_synergy"]
    }
  ),
  t(
    "energy_control",
    "Controle de energia",
    "energia",
    200,
    ["energy", "resource_sense"],
    "Gasta energia arcana para agir mais r\xE1pido. Libera o modo de consumo, is_energy_active() e get_capacity().",
    {
      materials: { energy: 30 },
      unlocksFunctions: ["set_energy_mode", "is_energy_active", "get_capacity", "EnergyMode"]
    }
  ),
  t(
    "energy_reserve",
    "Reserva energ\xE9tica",
    "energia",
    150,
    ["energy_control", "rune"],
    "Define uma reserva m\xEDnima que o consumo autom\xE1tico nunca toca: set_energy_reserve(n).",
    {
      materials: { runes: 5 },
      unlocksFunctions: ["set_energy_reserve"]
    }
  ),
  t(
    "econ_stats",
    "Estat\xEDsticas econ\xF4micas",
    "economia",
    150,
    ["crystal", "resource_sense"],
    "Abre o painel de Economia: produ\xE7\xE3o, consumo, saldo, desperd\xEDcio e melhorias repet\xEDveis.",
    {
      materials: { crystals: 5 }
    }
  ),
  t(
    "holy_spring",
    "Fonte sagrada",
    "agua",
    180,
    ["crystal", "resource_sense"],
    "Uma fonte gera \xE1gua sagrada sozinha enquanto o tempo simulado corre (1 a cada 200 ticks, at\xE9 a capacidade).",
    {
      materials: { crystals: 15 },
      unlocksFunctions: ["get_capacity"]
    }
  ),
  t(
    "holy_apply",
    "Aplica\xE7\xE3o de \xE1gua",
    "agua",
    100,
    ["holy_spring"],
    "Aplica \xE1gua sagrada na c\xE9lula atual: use_holy_water(). A b\xEAn\xE7\xE3o acelera a materializa\xE7\xE3o.",
    {
      materials: { crystals: 5 },
      unlocksFunctions: ["use_holy_water"]
    }
  ),
  t(
    "blessing_sense",
    "Sensor de b\xEAn\xE7\xE3o",
    "agua",
    120,
    ["holy_apply", "golem", "if"],
    "L\xEA a b\xEAn\xE7\xE3o da c\xE9lula atual: get_blessing().",
    {
      materials: { cores: 5 },
      unlocksFunctions: ["get_blessing"]
    }
  ),
  t(
    "catalysts",
    "Catalisadores arcanos",
    "catalisadores",
    250,
    ["skeleton", "crystal"],
    "Fabrica catalisadores (craft_catalyst) e os usa para acelerar uma materializa\xE7\xE3o (use_catalyst). Cada uso acumula corrup\xE7\xE3o.",
    {
      jelly: 20,
      materials: { bones: 10 },
      unlocksFunctions: ["craft_catalyst", "use_catalyst"]
    }
  ),
  t(
    "corruption_sense",
    "Detec\xE7\xE3o de corrup\xE7\xE3o",
    "corrupcao",
    200,
    ["catalysts", "compare"],
    "L\xEA a corrup\xE7\xE3o: is_corrupted() e get_corruption().",
    {
      materials: { crystals: 10 },
      unlocksFunctions: ["is_corrupted", "get_corruption"]
    }
  ),
  t(
    "auto_research",
    "Pesquisa automatizada",
    "economia",
    500,
    ["econ_stats", "compare", "rune"],
    "Pesquisa conhecimento pelo c\xF3digo: is_unlocked, can_unlock, get_unlock_cost e unlock, com a mesma valida\xE7\xE3o da \xC1rvore.",
    {
      materials: { runes: 20 },
      unlocksFunctions: ["is_unlocked", "can_unlock", "get_unlock_cost", "unlock", "Technology"]
    }
  ),
  t(
    "vitals",
    "Sinais vitais",
    "rpg",
    50,
    ["resource_sense"],
    "Pergunta se o aventureiro est\xE1 vivo: is_alive(). get_health() e get_max_health() passam a refletir a vida real.",
    { unlocksFunctions: ["is_alive"] }
  ),
  t(
    "mana_sense",
    "Sensor de mana",
    "rpg",
    80,
    ["vitals", "if"],
    "Consulta a mana atual e m\xE1xima: get_mana() e get_max_mana().",
    { unlocksFunctions: ["get_mana", "get_max_mana"] }
  ),
  t(
    "stat_sense",
    "Atributos",
    "rpg",
    120,
    ["vitals", "if"],
    "Consulta qualquer atributo do aventureiro: get_stat(Stat.Attack).",
    { unlocksFunctions: ["get_stat", "Stat"] }
  ),
  t(
    "training_field",
    "Campo de treinamento",
    "rpg",
    150,
    ["vitals", "enemy_sense", "if"],
    "Entra no campo de treinamento (enter_training) e sai dele (leave_training). L\xE1 os inimigos atacam de volta; na arena de produ\xE7\xE3o nada muda.",
    { unlocksFunctions: ["enter_training", "leave_training", "is_training"] }
  ),
  t(
    "rest",
    "Descanso",
    "rpg",
    120,
    ["training_field"],
    "rest(): fora do treino, gasta 100 ticks para recuperar 10% da vida e da mana m\xE1ximas.",
    { unlocksFunctions: ["rest"] }
  ),
  t(
    "enemy_analysis",
    "An\xE1lise de inimigo",
    "rpg",
    180,
    ["training_field", "stat_sense"],
    "L\xEA vida m\xE1xima, ataque e resist\xEAncias do inimigo: get_enemy_max_health(), get_enemy_attack(), get_enemy_resistance(DamageType.X).",
    {
      unlocksFunctions: ["get_enemy_max_health", "get_enemy_attack", "get_enemy_resistance", "DamageType"]
    }
  ),
  t(
    "equipment",
    "Equipamentos",
    "rpg",
    60,
    ["vitals", "if"],
    "Equipa e desequipa pe\xE7as: equip(), unequip(), get_equipped(), get_equipment(). Os atributos mudam de verdade.",
    {
      unlocksFunctions: ["equip", "unequip", "get_equipped", "get_equipment", "Slot"]
    }
  ),
  t(
    "skill_basics",
    "Habilidades b\xE1sicas",
    "rpg",
    80,
    ["mana_sense", "training_field", "if"],
    "cast(), can_cast(), get_cooldown(): Golpe Poderoso e Guarda. Gastam mana e t\xEAm recarga em ticks.",
    { unlocksFunctions: ["cast", "can_cast", "get_cooldown", "Skill"] }
  ),
  t(
    "skill_magic",
    "Habilidades m\xE1gicas",
    "rpg",
    120,
    ["skill_basics", "enemy_analysis"],
    "Corte Arcano, Impacto de Fogo, Golpe Congelante e Descarga El\xE9trica: dano elemental que depende da resist\xEAncia do inimigo.",
    {}
  ),
  t(
    "skill_support",
    "Habilidades de apoio",
    "rpg",
    110,
    ["skill_basics", "rest"],
    "Cura, F\xFAria e Barreira Arcana: sustentam o aventureiro durante o combate.",
    {}
  ),
  t(
    "effect_sense",
    "Sensor de efeitos",
    "rpg",
    70,
    ["skill_basics", "stat_sense"],
    "has_effect() e get_effect_duration(): saiba o que est\xE1 ativo em voc\xEA e no inimigo.",
    { unlocksFunctions: ["has_effect", "get_effect_duration", "Effect"] }
  ),
  t(
    "crafting",
    "Fabrica\xE7\xE3o",
    "rpg",
    100,
    ["equipment", "resource_sense"],
    "craft(), can_craft(), get_recipe_cost(): fabrica pe\xE7as de equipamento com gelatina, ossos, cristais, n\xFAcleos, runas e ess\xEAncia.",
    { unlocksFunctions: ["craft", "can_craft", "get_recipe_cost", "Recipe"] }
  ),
  t(
    "alchemy",
    "Alquimia",
    "rpg",
    90,
    ["crafting", "mana_sense"],
    "Po\xE7\xF5es e elixires: get_item_count(), can_use_item(), use_item(). S\xF3 s\xE3o consumidos por c\xF3digo.",
    { unlocksFunctions: ["get_item_count", "can_use_item", "use_item", "Item"] }
  ),
  t(
    "gear_upgrade",
    "Aprimoramento",
    "rpg",
    110,
    ["crafting", "item_sense"],
    "upgrade_item() e get_item_level(): +1 a +5, cada n\xEDvel custa mais e d\xE1 +12% nos atributos da pe\xE7a.",
    { unlocksFunctions: ["upgrade_item", "get_item_level"] }
  ),
  t(
    "recycling",
    "Reciclagem",
    "rpg",
    80,
    ["crafting", "item_sense"],
    "recycle_item(): desmonta uma pe\xE7a fora de uso e devolve parte dos materiais.",
    { unlocksFunctions: ["recycle_item"] }
  ),
  t(
    "enchanting",
    "Encantamentos",
    "rpg",
    140,
    ["gear_upgrade", "rune"],
    "enchant(): at\xE9 2 encantamentos por pe\xE7a, com runas e ess\xEAncia corrompida.",
    { unlocksFunctions: ["enchant", "Enchant"] }
  ),
  t(
    "item_sense",
    "Consulta de itens",
    "rpg",
    90,
    ["equipment", "lists", "stat_sense"],
    "Lista e compara pe\xE7as: get_items(), get_item_type(), get_item_stat().",
    { unlocksFunctions: ["get_items", "get_item_type", "get_item_stat", "Gear"] }
  ),
  // ---- implementação 06: combate espacial, inteligência dos monstros e chefes ----
  t(
    "encounters",
    "Encontros de combate",
    "espacial",
    200,
    ["training_field", "lists"],
    "Entra em arenas de combate com paredes: enter_encounter(), leave_encounter(), get_encounter_state().",
    {
      unlocksFunctions: [
        "enter_encounter",
        "leave_encounter",
        "get_encounter_state",
        "Encounter",
        "EncounterState"
      ]
    }
  ),
  t(
    "target_sense",
    "Sele\xE7\xE3o de alvos",
    "espacial",
    120,
    ["encounters"],
    "get_enemies() lista os inimigos; attack(id) e cast(habilidade, id) escolhem o alvo; get_enemy_health(id) e get_enemy_type(id) consultam um alvo.",
    { unlocksFunctions: ["get_enemies"] }
  ),
  t(
    "position_sense",
    "Sensores de posi\xE7\xE3o inimiga",
    "espacial",
    100,
    ["target_sense", "pos_sense", "tuples"],
    "get_enemy_position(id) e get_enemy_distance(id): onde est\xE1 e a que dist\xE2ncia (Manhattan).",
    { unlocksFunctions: ["get_enemy_position", "get_enemy_distance"] }
  ),
  t(
    "dodge",
    "Esquiva",
    "espacial",
    160,
    ["encounters", "movement"],
    "dodge(dire\xE7\xE3o): desloca at\xE9 2 c\xE9lulas e protege por 40 ticks; recarga de 120 ticks.",
    { unlocksFunctions: ["dodge"] }
  ),
  t(
    "charge",
    "Investida",
    "espacial",
    220,
    ["skill_basics", "position_sense", "dodge"],
    "cast(Skill.Charge, id): avan\xE7a at\xE9 3 c\xE9lulas em linha reta at\xE9 o alvo e o golpeia."
  ),
  t(
    "behavior_sense",
    "Observa\xE7\xE3o de comportamento",
    "inteligencia",
    120,
    ["target_sense"],
    "get_enemy_behavior(id) devolve o estado atual do monstro (Behavior.Chasing, Behavior.Telegraphing...).",
    { unlocksFunctions: ["get_enemy_behavior", "Behavior"] }
  ),
  t(
    "combat_memory",
    "Mem\xF3ria de combate",
    "inteligencia",
    150,
    ["behavior_sense"],
    "get_recent_actions() e get_damage_taken(): o que voc\xEA fez h\xE1 pouco e quanto j\xE1 sofreu neste encontro.",
    { unlocksFunctions: ["get_recent_actions", "get_damage_taken"] }
  ),
  t(
    "threat_sense",
    "Percep\xE7\xE3o de amea\xE7as",
    "taticas",
    140,
    ["encounters", "tuples"],
    "get_incoming_attacks(), get_attack_cells(ataque) e get_attack_impact_tick(ataque): ataques anunciados, \xE1rea e instante do impacto.",
    { unlocksFunctions: ["get_incoming_attacks", "get_attack_cells", "get_attack_impact_tick"] }
  ),
  t(
    "weakness_sense",
    "An\xE1lise de vulnerabilidades",
    "taticas",
    130,
    ["target_sense", "enemy_analysis"],
    "get_enemy_resistance(tipo, id): a resist\xEAncia atual do alvo escolhido (negativa = vulner\xE1vel); o Camale\xE3o, o Espelho e o Imperador mudam a sua."
  ),
  t(
    "boss_sense",
    "An\xE1lise de chefes",
    "chefes",
    300,
    ["target_sense", "threat_sense", "behavior_sense"],
    "Libera os desafios de chefe e get_boss_phase(), get_boss_health(), get_boss_parts().",
    { unlocksFunctions: ["get_boss_phase", "get_boss_health", "get_boss_parts"] }
  ),
  t(
    "antidote",
    "Ant\xEDdoto",
    "rpg",
    90,
    ["alchemy", "effect_sense"],
    "Receita Recipe.Antidote e Item.Antidote: remove Effect.Poisoned."
  ),
  // ---- implementação 07: masmorras, exploração e algoritmos ----
  t(
    "numeric_tools",
    "Ferramentas num\xE9ricas",
    "algoritmos",
    70,
    ["lists", "compare", "math"],
    "min(), max(), abs() e sum(): menor, maior, valor absoluto e soma de n\xFAmeros ou de uma lista.",
    { unlocksFunctions: ["min", "max", "abs", "sum"] }
  ),
  t(
    "list_tools",
    "Ferramentas de lista",
    "algoritmos",
    90,
    ["lists", "tuples", "numeric_tools"],
    "sorted(), list(), tuple() e str(); m\xE9todos de lista insert, extend, remove, index, count, sort, reverse e clear: pilhas, filas e ordena\xE7\xE3o.",
    { unlocksFunctions: ["sorted", "list", "tuple", "str"] }
  ),
  t(
    "recursion",
    "Recurs\xE3o",
    "algoritmos",
    160,
    ["functions", "params", "returns", "list_tools"],
    "Uma fun\xE7\xE3o pode chamar a si mesma (profundidade m\xE1xima de 128). Nenhuma masmorra exige recurs\xE3o: todo problema tem vers\xE3o iterativa.",
    { unlocksSyntax: ["recursion"] }
  ),
  t(
    "dungeon_entry",
    "Entrada em masmorras",
    "masmorras",
    180,
    ["movement", "pos_sense", "tuples", "lists", "training_field"],
    "enter_dungeon(Dungeon.Crypt), leave_dungeon(), get_world_type() e get_dungeon_id(): expedi\xE7\xF5es em masmorras com paredes e n\xE9voa.",
    {
      minLevel: 3,
      unlocksFunctions: [
        "enter_dungeon",
        "leave_dungeon",
        "get_world_type",
        "get_dungeon_id",
        "Dungeon",
        "WorldType"
      ]
    }
  ),
  t(
    "vision",
    "Vis\xE3o e mem\xF3ria do mapa",
    "exploracao",
    90,
    ["dungeon_entry", "tile_sense", "sets"],
    "is_visible(), is_discovered(), get_visible_tiles(), get_move_cost(), get_exit_position() e get_exploration_progress(): a n\xE9voa e o que voc\xEA j\xE1 viu.",
    {
      unlocksFunctions: [
        "get_visible_tiles",
        "is_visible",
        "is_discovered",
        "get_move_cost",
        "get_exit_position",
        "get_exploration_progress"
      ]
    }
  ),
  t(
    "object_sense",
    "Objetos da masmorra",
    "exploracao",
    100,
    ["vision", "dicts"],
    "get_objects(), get_object_type(), get_object_position() e get_object_info(): portas, chaves, placas, portais, ba\xFAs e mecanismos.",
    {
      unlocksFunctions: [
        "get_objects",
        "get_object_type",
        "get_object_position",
        "get_object_info",
        "Object"
      ]
    }
  ),
  t(
    "mechanisms",
    "Mecanismos",
    "masmorras",
    110,
    ["object_sense"],
    "interact(id) abre portas (com chave), pega chaves, usa portais, gira espelhos, ativa runas e recolhe tesouros; get_keys() lista as chaves.",
    { unlocksFunctions: ["interact", "get_keys"] }
  ),
  t(
    "trap_sense",
    "Percep\xE7\xE3o de armadilhas",
    "masmorras",
    120,
    ["object_sense"],
    "get_traps(), get_trap_state(), get_trap_next_activation() e get_trap_cells(): quando e onde cada armadilha ataca.",
    {
      unlocksFunctions: [
        "get_traps",
        "get_trap_state",
        "get_trap_next_activation",
        "get_trap_cells",
        "TrapState"
      ]
    }
  ),
  t(
    "trap_disarm",
    "Desarmar armadilhas",
    "masmorras",
    140,
    ["trap_sense", "mechanisms"],
    "interact(id) numa armadilha peri\xF3dica inativa a desarma em definitivo."
  ),
  t(
    "vision_range",
    "Vis\xE3o ampliada",
    "exploracao",
    110,
    ["vision"],
    "O alcance da vis\xE3o em masmorras aumenta em 1 c\xE9lula. Paredes continuam bloqueando."
  ),
  t(
    "maze_craft",
    "Cria\xE7\xE3o de labirintos",
    "masmorras",
    260,
    ["mechanisms", "catalysts", "list_tools"],
    "create_maze(5 ou 7) e reuse_maze(): gasta ess\xEAncia corrompida para gerar um labirinto com tesouro de ouro ancestral e um Minotauro.",
    { minLevel: 5, unlocksFunctions: ["create_maze", "reuse_maze"] }
  ),
  t(
    "maze_large",
    "Labirintos grandes",
    "masmorras",
    360,
    ["maze_craft", "trap_sense"],
    "create_maze(9 ou 11): corredores mais longos, mais ess\xEAncia e mais ouro ancestral.",
    { minLevel: 7, materials: { ancient: 3 } }
  ),
  t(
    "maze_huge",
    "Labirintos enormes",
    "masmorras",
    520,
    ["maze_large"],
    "create_maze(15): o maior labirinto, com a melhor recompensa.",
    { minLevel: 8, materials: { ancient: 8 } }
  ),
  t(
    "guild_company",
    "Companhia",
    "guilda",
    60,
    ["arena2", "time_sense", "variables"],
    "Recrute um segundo aventureiro. Cada script avan\xE7a no pr\xF3prio ritmo sob o rel\xF3gio da campanha.",
    {
      jelly: 10,
      unlocksFunctions: ["get_self_id", "get_self_name", "get_adventurers", "get_adventurer_state"]
    }
  ),
  t(
    "guild_group",
    "Grupo",
    "guilda",
    150,
    ["guild_company", "skeleton"],
    "A capacidade da guilda sobe para quatro aventureiros.",
    { materials: { bones: 10 } }
  ),
  t(
    "guild_squad",
    "Esquadr\xE3o",
    "guilda",
    300,
    ["guild_group", "crystal"],
    "A capacidade da guilda sobe para oito aventureiros.",
    { materials: { crystals: 15 } }
  ),
  t(
    "guild_order",
    "Ordem Arcana",
    "guilda",
    550,
    ["guild_squad", "golem"],
    "A capacidade da guilda sobe para dezesseis aventureiros.",
    { materials: { cores: 10, crystals: 30 } }
  ),
  t(
    "guild_grand",
    "Grande Guilda",
    "guilda",
    900,
    ["guild_order", "maze_craft"],
    "A capacidade da guilda sobe para trinta e dois aventureiros.",
    { materials: { ancient: 2, cores: 20 } }
  ),
  t(
    "guild_reservations",
    "Reservas de estoque",
    "guilda",
    75,
    ["guild_company", "resource_sense"],
    "Reserva quantidade de material para a execu\xE7\xE3o atual. Gastos autorizados consomem a reserva primeiro.",
    {
      unlocksFunctions: [
        "get_available_resource",
        "get_reserved_resource",
        "reserve_resource",
        "release_reservation",
        "get_reservation_state"
      ]
    }
  ),
  t(
    "guild_messages",
    "Mensagens da guilda",
    "guilda",
    60,
    ["guild_company"],
    "Envia mensagens entre aventureiros e espera respostas com prazo.",
    {
      unlocksFunctions: [
        "send_message",
        "receive_message",
        "has_message",
        "broadcast_message",
        "wait_message"
      ]
    }
  ),
  t(
    "guild_memory",
    "Mem\xF3ria e opera\xE7\xF5es at\xF4micas",
    "guilda",
    90,
    ["guild_messages", "math"],
    "Compartilha valores serializados. Atualize contadores e compare valores atomicamente.",
    { unlocksFunctions: ["shared_get", "shared_set", "atomic_add", "compare_and_set"] }
  ),
  t(
    "guild_sync",
    "Locks e sem\xE1foros",
    "guilda",
    100,
    ["guild_memory", "guild_reservations"],
    "Coordena se\xE7\xF5es cr\xEDticas e permiss\xF5es com espera limitada.",
    { unlocksFunctions: ["acquire_lock", "release_lock", "acquire_semaphore", "release_semaphore"] }
  ),
  t(
    "guild_tasks",
    "Filas de trabalho",
    "guilda",
    120,
    ["guild_sync", "guild_group"],
    "Publica tarefas que um \xFAnico aventureiro pode reivindicar por vez.",
    { unlocksFunctions: ["enqueue_task", "claim_task", "complete_task", "fail_task"] }
  ),
  t(
    "guild_sectors",
    "Divis\xE3o de setores",
    "guilda",
    65,
    ["guild_company", "movement"],
    "Reserva c\xE9lulas de produ\xE7\xE3o para o script atual por um prazo.",
    { unlocksFunctions: ["reserve_tile", "release_tile"] }
  ),
  t(
    "guild_party",
    "Combate em equipe",
    "guilda",
    100,
    ["guild_group", "encounters"],
    "Permite que aventureiros participem do encontro do l\xEDder e observem seus aliados.",
    { unlocksFunctions: ["join_ally_encounter", "get_allies", "get_ally_health", "get_ally_position"] }
  ),
  t(
    "guild_aid",
    "Cura de aliados",
    "guilda",
    100,
    ["guild_party", "skill_support"],
    "Permite lan\xE7ar Cura em um aliado a at\xE9 dois passos de dist\xE2ncia no mesmo encontro.",
    { unlocksFunctions: ["heal_ally"] }
  ),
  t(
    "base_construction",
    "Constru\xE7\xE3o da base",
    "construcao",
    95,
    ["guild_company", "movement"],
    "Implante o Quartel-general e programe projetos sobre o rel\xF3gio da campanha.",
    {
      jelly: 14,
      unlocksFunctions: [
        "Building",
        "get_base_width",
        "get_base_height",
        "get_facilities",
        "can_build",
        "build",
        "get_facility_type",
        "get_facility_level",
        "get_facility_state",
        "can_upgrade_facility",
        "upgrade_facility",
        "move_facility",
        "dismantle_facility",
        "expand_base",
        "get_build_cost"
      ]
    }
  ),
  t(
    "base_industry",
    "Filas industriais",
    "industria",
    120,
    ["base_construction", "crafting"],
    "Produza em Ferreiros e Alquimistas com filas, lotes e sa\xEDdas limitadas.",
    {
      unlocksFunctions: [
        "IndustrialRecipe",
        "get_production_queue",
        "get_queue_capacity",
        "can_enqueue_production",
        "enqueue_production",
        "get_job_state",
        "get_job_progress",
        "set_job_priority",
        "cancel_job",
        "collect_production",
        "get_industrial_cost"
      ]
    }
  ),
  t(
    "base_refining",
    "Cadeias de refino",
    "industria",
    135,
    ["base_industry", "crystal"],
    "Planeje depend\xEAncias da Refinaria e use materiais especializados.",
    { unlocksFunctions: ["Material", "get_material_stock"] }
  ),
  t(
    "base_runes",
    "Oficina de Runas",
    "industria",
    170,
    ["base_refining", "enchanting"],
    "Use ess\xEAncia e componentes refinados em processos r\xFAnicos."
  ),
  t(
    "base_logistics",
    "Armaz\xE9m e controle de fluxo",
    "logistica",
    100,
    ["base_refining", "guild_reservations"],
    "Amplie buffers, planeje n\xEDveis de estoque e programe prioridades de instala\xE7\xF5es.",
    {
      unlocksFunctions: [
        "get_material_capacity",
        "set_material_limit",
        "set_facility_priority",
        "pause_facility",
        "resume_facility",
        "get_production_rate",
        "get_consumption_rate"
      ]
    }
  ),
  t(
    "base_energy",
    "Distribui\xE7\xE3o de energia",
    "energia",
    140,
    ["base_logistics", "energy_control"],
    "Controle o piso de energia industrial e converta cristais e n\xFAcleos na Torre Arcana.",
    {
      unlocksFunctions: [
        "get_energy_supply",
        "get_energy_demand",
        "set_industrial_reserve",
        "set_facility_energy_limit"
      ]
    }
  ),
  t(
    "base_services",
    "Servi\xE7os da guilda",
    "servicos",
    125,
    ["base_construction", "training_field", "rest", "holy_spring"],
    "Biblioteca, Academia e Santu\xE1rio integram pesquisa, treino e descanso.",
    { unlocksFunctions: ["research_at", "train_at", "recover_at"] }
  ),
  t(
    "base_expeditions",
    "Infraestrutura de expedi\xE7\xF5es",
    "servicos",
    180,
    ["base_services", "base_runes", "dungeon_entry", "guild_tasks"],
    "C\xE2mara de Invoca\xE7\xE3o, Sala de Expedi\xE7\xF5es e Portal preparam trabalho, viagens e suprimentos.",
    { unlocksFunctions: ["prepare_expedition", "travel_from_base"] }
  ),
  t(
    "base_trade",
    "Com\xE9rcio local e tesouraria",
    "comercio",
    145,
    ["base_logistics", "base_services"],
    "Negocie recursos renov\xE1veis com pre\xE7os por estoque, limites de lote e or\xE7amentos.",
    {
      unlocksFunctions: [
        "get_market_stock",
        "get_buy_price",
        "get_sell_price",
        "market_buy",
        "market_sell",
        "set_budget",
        "get_budget",
        "reserve_budget"
      ]
    }
  ),
  t(
    "base_equipment",
    "Oficina de equipamento",
    "industria",
    115,
    ["base_runes", "gear_upgrade", "recycling"],
    "Use o Ferreiro para aprimorar e reciclar e a Oficina de Runas para encantar.",
    { unlocksFunctions: ["workshop_upgrade", "workshop_recycle", "workshop_enchant"] }
  ),
  // ferramentas de desenvolvimento (impl. 10): liberam painéis, não funções nem poder no mundo
  t(
    "debugger",
    "Depurador",
    "modularizacao",
    150,
    ["functions"],
    "Breakpoints, passos (entrar, pular, sair), pilha de chamadas e express\xF5es observadas. S\xF3 observa: nunca muda o mundo."
  ),
  t(
    "profiler",
    "Profiler",
    "modularizacao",
    200,
    ["debugger", "time_sense"],
    "Mede instru\xE7\xF5es, ticks de c\xE1lculo e de a\xE7\xE3o por linha, por fun\xE7\xE3o e por chamada da API."
  ),
  t(
    "laboratory",
    "Laborat\xF3rio",
    "modularizacao",
    250,
    ["debugger", "returns"],
    "Mundos de teste isolados: testes, compara\xE7\xE3o de vers\xF5es, replays. Nada volta para a campanha."
  ),
  // desafios algorítmicos (impl. 11): opcionais, nunca obrigatórios para a produção
  t(
    "challenge_hall",
    "Sal\xE3o dos Desafios",
    "desafios",
    200,
    ["movement", "functions", "tuples"],
    "Minijogos controlados s\xF3 por c\xF3digo. Entrar, sair, reiniciar, estado, pontua\xE7\xE3o e recordes.",
    {
      unlocksFunctions: [
        "get_challenges",
        "enter_challenge",
        "leave_challenge",
        "restart_challenge",
        "get_challenge_state",
        "get_challenge_score",
        "get_challenge_type",
        "get_board_size",
        "get_challenge_record",
        "get_fragments",
        "Challenge",
        "Difficulty",
        "ChallengeState"
      ]
    }
  ),
  t(
    "rune_blocks",
    "Blocos R\xFAnicos",
    "desafios",
    150,
    ["challenge_hall", "lists"],
    "C\xE2mara dos Guardi\xF5es: empurre blocos at\xE9 os destinos.",
    {
      unlocksFunctions: [...gameFns(sokobanRules), "BoardCell"]
    }
  ),
  t(
    "serpent_crown",
    "Coroa da Serpente",
    "desafios",
    250,
    ["challenge_hall", "sets"],
    "Sensores da Serpente Ancestral e forja de artefatos. A coroa precisa ser forjada antes de entrar.",
    {
      unlocksFunctions: [...gameFns(snakeRules), "craft_artifact", "get_artifacts", "get_scales", "Artifact"]
    }
  ),
  t(
    "artifact_binding",
    "V\xEDnculo de Artefatos",
    "desafios",
    300,
    ["serpent_crown"],
    "Equipar um artefato modificador muda as regras s\xF3 dentro do desafio.",
    {
      unlocksFunctions: [
        "equip_artifact",
        "unequip_artifact",
        "get_active_artifact",
        "get_direction_transform",
        "get_challenge_deadline"
      ]
    }
  ),
  t(
    "tetrominoes",
    "Tetramin\xF3s",
    "desafios",
    200,
    ["challenge_hall", "lists"],
    "Forja dos Tetramin\xF3s: gire, mova e solte pe\xE7as de quatro c\xE9lulas.",
    {
      unlocksFunctions: [...gameFns(tetrominoRules), "Piece"]
    }
  ),
  t(
    "inference",
    "Infer\xEAncia",
    "desafios",
    200,
    ["challenge_hall", "sets"],
    "Campo de Runas: deduza c\xE9lulas seguras pelos n\xFAmeros vizinhos.",
    {
      unlocksFunctions: [...gameFns(runesRules), "CellState"]
    }
  ),
  t(
    "mirror_optics",
    "\xD3ptica dos Espelhos",
    "desafios",
    200,
    ["challenge_hall", "lists"],
    "C\xE2mara dos Espelhos: emissores, filtros, divisores e receptores.",
    {
      unlocksFunctions: gameFns(mirrorsRules)
    }
  ),
  t(
    "siege_towers",
    "Torres de Cerco",
    "desafios",
    250,
    ["challenge_hall", "lists"],
    "Cerco da Fortaleza: torres, melhorias, alvos e ondas.",
    {
      unlocksFunctions: [...gameFns(towersRules), "Tower"]
    }
  ),
  t(
    "arcane_circuits",
    "Circuitos Arcanos",
    "desafios",
    250,
    ["challenge_hall", "bool_ops"],
    "Portas l\xF3gicas, liga\xE7\xF5es e tabelas-verdade.",
    {
      unlocksFunctions: [...gameFns(circuitsRules), "Component"]
    }
  ),
  t(
    "constraints",
    "Restri\xE7\xF5es",
    "desafios",
    300,
    ["challenge_hall", "recursion"],
    "Tabuleiro das Nove Runas: satisfa\xE7\xE3o de restri\xE7\xF5es e backtracking.",
    {
      unlocksFunctions: gameFns(sudokuRules)
    }
  ),
  t(
    "arcane_chess",
    "Xadrez Arcano",
    "desafios",
    350,
    ["challenge_hall", "recursion"],
    "Lances legais, xeque e problemas de mate contra um defensor com busca limitada.",
    {
      unlocksFunctions: gameFns(chessRules)
    }
  ),
  t(
    "automata",
    "Aut\xF4matos",
    "desafios",
    250,
    ["challenge_hall", "lists"],
    "Jardim dos Aut\xF4matos: c\xE9lulas, gera\xE7\xF5es e regras de vizinhan\xE7a.",
    {
      unlocksFunctions: gameFns(lifeRules)
    }
  ),
  t(
    "admin_automation",
    "Automa\xE7\xE3o administrativa",
    "economia",
    40,
    ["while", "if"],
    "has_tech(), can_learn_tech() e learn_tech(): o l\xEDder estuda conhecimentos pelo c\xF3digo, pagando o pre\xE7o normal da \xE1rvore.",
    { unlocksFunctions: ["has_tech", "can_learn_tech", "learn_tech"] }
  ),
  t(
    "orchestration",
    "Orquestra\xE7\xE3o da guilda",
    "guilda",
    120,
    ["guild_company", "admin_automation"],
    "recruit_adventurer(), run_registered() e get_script_state(): o l\xEDder recruta, atribui scripts registrados e acompanha falhas.",
    {
      unlocksFunctions: [
        "recruit_adventurer",
        "get_registered_scripts",
        "run_registered",
        "get_script_state",
        "stop_adventurer"
      ]
    }
  ),
  t(
    "abyss_portal",
    "Portal do Abismo",
    "endgame",
    220,
    ["dungeon_entry", "vision"],
    "enter_abyss(), descend() e extract(): expedi\xE7\xF5es de profundidade crescente ap\xF3s o Portal das Tr\xEAs Marcas.",
    { unlocksFunctions: ABYSS_ARITIES.map(([name]) => name) }
  ),
  t(
    "endgame_combat",
    "Sequ\xEAncias de combate",
    "endgame",
    260,
    ["abyss_portal", "encounters"],
    "enter_boss_rush(), enter_arcane_arena() e continue_endgame(): chefes e advers\xE1rios locais em sequ\xEAncia, com suprimentos limitados.",
    {
      unlocksFunctions: ENDGAME_COMBAT_ARITIES.filter(([name]) => !EVENT_FUNCTIONS.has(name)).map(
        ([name]) => name
      )
    }
  ),
  t(
    "dynamic_events",
    "Eventos din\xE2micos",
    "endgame",
    160,
    ["abyss_portal", "dicts"],
    "get_active_events() e get_event_type(id): perceba eventos aceitos pela guilda e adapte a automa\xE7\xE3o.",
    { unlocksFunctions: [...EVENT_FUNCTIONS] }
  )
];
var CONSTANTS = [
  "North",
  "East",
  "South",
  "West",
  "Resource",
  "Enemy",
  "EnemyState",
  "Tile",
  "EnergyMode",
  "Technology",
  "Stat",
  "DamageType",
  "Slot",
  "Gear",
  "Skill",
  "Effect",
  "Recipe",
  "Item",
  "Enchant",
  "Encounter",
  "EncounterState",
  "Behavior",
  "Dungeon",
  "WorldType",
  "Building",
  "IndustrialRecipe",
  "Material",
  "Object",
  "TrapState",
  "Challenge",
  "Difficulty",
  "ChallengeState",
  "Artifact",
  "BoardCell",
  "CellState",
  "Piece",
  "Tower",
  "Component"
];
var NAMESPACES = {
  Building: FACILITY_IDS,
  IndustrialRecipe: INDUSTRY_RECIPES.map((recipe) => recipe.constant),
  Material: Object.keys(MATERIALS),
  Resource: Object.values(RESOURCE_ENUM),
  EnergyMode: ["Off", "Auto", "Reserve"],
  Enemy: ["Slime", "Skeleton", "CrystalElemental", "Golem", "EnergyElemental", "RuneGuardian"],
  EnemyState: ["Empty", "Materializing", "Ready", "Failed", "Defeated", "FusionMember"],
  Tile: ["Stone", "Circle", "Wall", "Rubble", "Ice", "Poison", "Lava", "Water", "Bridge"],
  Dungeon: ["Crypt", "Crystal", "Maze"],
  WorldType: ["Production", "Combat", "Dungeon"],
  Object: [
    "Door",
    "Key",
    "Plate",
    "Portal",
    "Trap",
    "Rune",
    "Mirror",
    "Emitter",
    "Receiver",
    "Chest",
    "Gate",
    "Exit",
    "Entry"
  ],
  TrapState: ["Idle", "Warning", "Active"],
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
  Behavior: [...Object.values(BEHAVIOR_NAMES), "Investigating"],
  Challenge: CHALLENGE_CONSTANTS,
  Difficulty: ["Apprentice", "Expert", "Master"],
  ChallengeState: ["Available", "Active", "Victory", "Defeat", "Abandoned", "Completed"],
  Artifact: ARTIFACTS.map((a) => a.constant),
  BoardCell: ["Wall", "Block", "Goal", "Floor"],
  CellState: ["Hidden", "Revealed", "Flagged"],
  Piece: ["I", "O", "T", "S", "Z", "J", "L"],
  Tower: [...TOWERS],
  Component: [...GATES]
};
var techConstant = (id) => id.split("_").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");
NAMESPACES.Technology = TECHS.map((x) => techConstant(x.id));
var techFromConstant = (name) => TECHS.find((x) => techConstant(x.id) === name)?.id;
var ALL_FUNCTIONS = [...new Set(TECHS.flatMap((x) => x.unlocksFunctions))];
var byId6 = new Map(TECHS.map((x) => [x.id, x]));
var techById = (id) => byId6.get(id);
var unlockedFunctions = (techs) => TECHS.filter((x) => techs.includes(x.id)).flatMap((x) => x.unlocksFunctions);
var unlockedSyntax = (techs) => TECHS.filter((x) => techs.includes(x.id)).flatMap((x) => x.unlocksSyntax);
var arenaSize = (techs) => Math.max(1, ...TECHS.filter((x) => x.arena && techs.includes(x.id)).map((x) => x.arena));

// packages/engine/src/challenges/system.ts
var REGISTRY = {
  snake: snakeRules,
  sokoban: sokobanRules,
  tetromino: tetrominoRules,
  runes: runesRules,
  mirrors: mirrorsRules,
  towers: towersRules,
  circuits: circuitsRules,
  sudoku: sudokuRules,
  chess: chessRules,
  life: lifeRules
};
var CHALLENGES = [
  {
    kind: "sokoban",
    constant: "Sokoban",
    name: "C\xE2mara dos Guardi\xF5es",
    tech: "rune_blocks",
    concepts: ["busca de estados", "BFS", "backtracking", "detec\xE7\xE3o de estados insol\xFAveis"],
    description: "Empurre os blocos r\xFAnicos at\xE9 os destinos. Blocos n\xE3o podem ser puxados."
  },
  {
    kind: "snake",
    constant: "Snake",
    name: "Serpente Ancestral",
    tech: "serpent_crown",
    concepts: ["planejamento de caminhos", "BFS", "ciclo hamiltoniano", "heur\xEDsticas"],
    description: "Colete orbes e cres\xE7a sem bater nas paredes nem no pr\xF3prio corpo. Exige a Coroa da Serpente."
  },
  {
    kind: "tetromino",
    constant: "Tetromino",
    name: "Forja dos Tetramin\xF3s",
    tech: "tetrominoes",
    concepts: ["matrizes", "avalia\xE7\xE3o de estados", "heur\xEDsticas"],
    description: "Encaixe cristais de quatro c\xE9lulas e complete linhas antes que o espa\xE7o acabe."
  },
  {
    kind: "runes",
    constant: "RuneField",
    name: "Campo de Runas Explosivas",
    tech: "inference",
    concepts: ["infer\xEAncia l\xF3gica", "restri\xE7\xF5es", "probabilidade", "conjuntos"],
    description: "Revele as c\xE9lulas seguras deduzindo onde est\xE3o as runas pelos n\xFAmeros vizinhos."
  },
  {
    kind: "mirrors",
    constant: "Mirrors",
    name: "C\xE2mara dos Espelhos",
    tech: "mirror_optics",
    concepts: ["geometria", "reflex\xE3o", "simula\xE7\xE3o", "busca de estados"],
    description: "Gire os espelhos para levar a luz certa a cada receptor."
  },
  {
    kind: "towers",
    constant: "Siege",
    name: "Cerco da Fortaleza",
    tech: "siege_towers",
    concepts: ["aloca\xE7\xE3o", "prioriza\xE7\xE3o", "or\xE7amento", "agendamento"],
    description: "Construa e melhore torres e escolha alvos para resistir \xE0s ondas."
  },
  {
    kind: "circuits",
    constant: "Circuits",
    name: "Circuitos Arcanos",
    tech: "arcane_circuits",
    concepts: ["\xE1lgebra booleana", "tabelas-verdade", "grafos de depend\xEAncia"],
    description: "Monte portas l\xF3gicas que reproduzam a tabela-verdade pedida."
  },
  {
    kind: "sudoku",
    constant: "Sudoku",
    name: "Tabuleiro das Nove Runas",
    tech: "constraints",
    concepts: ["backtracking", "satisfa\xE7\xE3o de restri\xE7\xF5es", "propaga\xE7\xE3o", "vari\xE1vel mais restrita"],
    description: "Preencha a grade sem repetir runas em linha, coluna ou regi\xE3o."
  },
  {
    kind: "chess",
    constant: "Chess",
    name: "Xadrez Arcano",
    tech: "arcane_chess",
    concepts: ["minimax", "poda alfa-beta", "avalia\xE7\xE3o de posi\xE7\xF5es", "\xE1rvores de busca"],
    description: "D\xEA xeque-mate dentro do n\xFAmero de lances. O advers\xE1rio defende com busca limitada."
  },
  {
    kind: "life",
    constant: "Automaton",
    name: "Jardim dos Aut\xF4matos",
    tech: "automata",
    concepts: ["aut\xF4matos celulares", "simula\xE7\xE3o", "atualiza\xE7\xE3o simult\xE2nea", "emerg\xEAncia"],
    description: "Prepare c\xE9lulas vivas e deixe evoluir at\xE9 cumprir o objetivo."
  }
];
var infoOf = new Map(CHALLENGES.map((c2) => [c2.kind, c2]));
var challengeByConstant = (c2) => CHALLENGES.find((x) => x.constant === c2);
var newChalState = () => ({
  next: 1,
  active: {},
  history: [],
  records: {},
  claims: [],
  scaleBest: {},
  scales: 0,
  fragments: 0,
  artifacts: [],
  equipped: null
});
var recordKey = (kind, d, level, artifact) => `${kind}|${d}|${level}|${artifact ?? "-"}`;
var HALL_FUNCTIONS = {
  get_challenges: [0, 0],
  enter_challenge: [1, 3],
  leave_challenge: [0, 0],
  restart_challenge: [0, 0],
  get_challenge_state: [0, 0],
  get_challenge_score: [0, 0],
  get_challenge_type: [0, 0],
  get_challenge_deadline: [0, 0],
  get_board_size: [0, 0],
  get_challenge_record: [1, 3],
  get_scales: [0, 0],
  get_fragments: [0, 0]
};
var ARTIFACT_FUNCTIONS = {
  get_artifacts: [0, 0],
  craft_artifact: [1, 1],
  equip_artifact: [1, 1],
  unequip_artifact: [0, 0],
  get_active_artifact: [0, 0],
  get_direction_transform: [1, 1]
};
var GAME_FUNCTIONS = /* @__PURE__ */ new Map();
for (const [kind, rules] of Object.entries(REGISTRY))
  for (const [name, f] of Object.entries(rules.api)) {
    const cur = GAME_FUNCTIONS.get(name);
    if (cur) cur.kinds.push(kind);
    else GAME_FUNCTIONS.set(name, { arity: f.arity, kinds: [kind] });
  }
var CHALLENGE_ARITIES = [
  ...Object.entries(HALL_FUNCTIONS),
  ...Object.entries(ARTIFACT_FUNCTIONS),
  ...[...GAME_FUNCTIONS].filter(([n]) => n !== "move" && n !== "can_move").map(([n, f]) => [n, f.arity])
];
var C = () => CONFIG.challenges;
var statusEnum = (s2) => en("ChallengeState", s2.charAt(0) + s2.slice(1).toLowerCase());
var ChallengeSystem = class {
  constructor(world) {
    this.world = world;
  }
  world;
  get state() {
    return this.world.state.chal ??= newChalState();
  }
  /** estado sem criar (para leitura barata no caminho quente) */
  get maybe() {
    return this.world.state.chal;
  }
  active(adv = this.world.adventurerId) {
    return this.world.state.chal?.active[String(adv)] ?? null;
  }
  /** true se o aventureiro atual está num desafio (não processa nada) */
  inside() {
    const c2 = this.world.state.chal;
    return !!c2 && String(this.world.adventurerId) in c2.active;
  }
  ctx(a) {
    return {
      tick: this.world.state.tick,
      artifact: a.artifact,
      costs: { sense: CONFIG.costs.sense, action: C().action }
    };
  }
  /** Simula eventos temporais e aplica prazo/fim. Determinístico: só depende do tick. */
  sync(a) {
    if (a.done) return;
    const rules = REGISTRY[a.kind];
    rules.catchUp?.(a.g, this.world.state.tick);
    const st = rules.status(a.g);
    if (st !== "ACTIVE") {
      a.status = st;
      a.why = rules.reason?.(a.g) ?? "";
    } else if (a.deadline !== null && this.world.state.tick > a.deadline) {
      a.status = "DEFEAT";
      a.why = "O prazo da Ampulheta Arcana acabou.";
    }
    if (a.status !== "ACTIVE") this.finish(a, a.status);
  }
  deadline(a) {
    if (a.done) return Infinity;
    return Math.min(a.deadline === null ? Infinity : a.deadline + 1, REGISTRY[a.kind].due?.(a.g) ?? Infinity);
  }
  nextDue() {
    let due = Infinity;
    const active = this.maybe?.active;
    for (const id in active) due = Math.min(due, this.deadline(active[id]));
    return due;
  }
  advance() {
    const w = this.world;
    const active = this.maybe?.active;
    for (const id in active) {
      const attempt = active[id];
      if (this.deadline(attempt) <= w.state.tick)
        w.asAdventurer(attempt.adventurer, () => this.sync(attempt));
    }
  }
  /** Locked? Motivo do bloqueio para um desafio (ou null). */
  lockReason(kind) {
    const info = infoOf.get(kind);
    if (!this.world.has("challenge_hall")) return "Aprenda o Sal\xE3o dos Desafios.";
    if (!this.world.has(info.tech)) return `Exige o conhecimento ${info.tech}.`;
    if (kind === "snake" && !this.state.artifacts.includes("snake_crown"))
      return "Exige a Coroa da Serpente (forje com craft_artifact).";
    return null;
  }
  enter(kind, d, level, meta) {
    const w = this.world;
    const s2 = this.state;
    const id = String(w.adventurerId);
    if (s2.active[id]) return { ok: false, message: "J\xE1 est\xE1 num desafio. Use leave_challenge() antes." };
    const lock2 = this.lockReason(kind);
    if (lock2) return { ok: false, message: lock2 };
    if (w.state.dun.active || w.state.enc?.active || w.state.training.active)
      return {
        ok: false,
        message: "Saia da masmorra, do encontro ou do treino antes de entrar num desafio."
      };
    if (w.state.hero.hp <= 0) return { ok: false, message: "Recupere o aventureiro antes de entrar." };
    const rules = REGISTRY[kind];
    const lv = rules.levels[d];
    if (level < 1 || level > lv.length)
      return { ok: false, message: `${DIFFICULTY_NAME[d]} tem ${lv.length} n\xEDvel(is) neste desafio.` };
    const art = s2.equipped && artifactDef(s2.equipped)?.modifier ? s2.equipped : null;
    if (art && !artifactDef(art).contexts.includes(kind))
      return {
        ok: false,
        message: `${artifactDef(art).name} n\xE3o \xE9 compat\xEDvel com ${infoOf.get(kind).name}. Use unequip_artifact().`
      };
    const fee = C().entry[d];
    if (fee && !w.canAfford({ coins: fee }))
      return { ok: false, message: `A entrada custa ${fee} moedas livres.` };
    const uid = s2.next;
    const seed = (Math.imul(w.state.seed ^ 5369127, 2654435761) ^ Math.imul(uid, 40503)) >>> 0;
    let g2;
    try {
      g2 = rules.create(d, level, seed, art);
    } catch (e2) {
      if (e2 instanceof ChallengeError) return { ok: false, message: e2.message };
      throw e2;
    }
    if (fee && !w.spend({ coins: fee }))
      return { ok: false, message: `A entrada custa ${fee} moedas livres.` };
    s2.next++;
    const a = {
      uid,
      kind,
      difficulty: d,
      level,
      seed,
      artifact: art,
      adventurer: w.adventurerId,
      start: w.state.tick,
      end: null,
      status: "ACTIVE",
      done: false,
      actions: 0,
      invalid: 0,
      deadline: art === "hourglass" ? w.state.tick + C().hourglass[d] : null,
      messages: 0,
      attempt: s2.history.filter((h) => h.kind === kind && h.difficulty === d && h.level === level).length + 1,
      script: meta.script,
      instr0: meta.instructions,
      instr: meta.instructions,
      measurement: {
        instructions: 0,
        computeTicks: 0,
        gameplayTicks: 0,
        apiCalls: 0,
        restarts: 0,
        runs: meta.script ? 1 : 0
      },
      g: g2,
      why: ""
    };
    s2.active[id] = a;
    rules.catchUp?.(g2, w.state.tick);
    w.objDirty = true;
    w.chalObjective("chal_enter");
    return { ok: true, message: "" };
  }
  /** Entrega recompensas UMA vez e grava recorde/histórico. Abandono só paga escamas já conquistadas. */
  finish(a, result) {
    if (a.done) return;
    a.done = true;
    a.end = this.world.state.tick;
    const s2 = this.state;
    const w = this.world;
    const rules = REGISTRY[a.kind];
    const score = rules.score(a.g);
    const parts = [];
    if (result === "VICTORY") {
      const first = `win|${a.kind}|${a.difficulty}|${a.level}`;
      if (!s2.claims.includes(first)) {
        s2.claims.push(first);
        const r = C().first[a.difficulty];
        w.deposit("coins", r.coins);
        s2.fragments += r.fragments;
        parts.push(`+${r.coins} moedas, +${r.fragments} fragmentos (primeira vit\xF3ria)`);
      } else {
        const r = C().repeat[a.difficulty];
        w.deposit("coins", r);
        parts.push(`+${r} moedas`);
      }
      if (a.artifact) {
        const k = `mod|${a.kind}|${a.artifact}`;
        if (!s2.claims.includes(k)) {
          s2.claims.push(k);
          s2.fragments += C().modifierFragments;
          parts.push(`+${C().modifierFragments} fragmentos (regra modificada)`);
          w.chalObjective("chal_modified");
        }
      }
      w.chalObjective("chal_first_win");
      w.chalObjective(`chal_${a.kind}`);
    }
    if (a.kind === "snake") {
      const g2 = a.g;
      const key2 = `${g2.w}|${a.difficulty}`;
      const best = s2.scaleBest[key2] ?? 1;
      const len = g2.body.length;
      if (len > best) {
        const gain = (len - best) * C().scalesPerLength[a.difficulty];
        s2.scaleBest[key2] = len;
        s2.scales += gain;
        parts.push(`+${gain} escamas`);
        w.chalObjective("chal_scales");
      }
      if (len >= 2) w.chalObjective("chal_snake_orb");
      if (len >= 8) w.chalObjective("chal_snake_8");
      if (result === "VICTORY") w.chalObjective("chal_snake_fill");
    }
    if (a.kind === "circuits" && result === "VICTORY") {
      w.chalObjective("chal_circuit");
      const lbl = rules.levels[a.difficulty][a.level - 1]?.label ?? "";
      if (/somador/i.test(lbl)) w.chalObjective("chal_adder");
    }
    if (a.kind === "chess" && result === "VICTORY")
      w.chalObjective(a.difficulty === "apprentice" ? "chal_mate1" : "chal_mate2");
    if (a.kind === "life" && result === "VICTORY" && /oscila/i.test(a.why))
      w.chalObjective("chal_oscillator");
    if (a.kind === "tetromino" && a.g.lines > 0) w.chalObjective("chal_lines");
    const baseKey = recordKey(a.kind, a.difficulty, a.level, a.artifact);
    const records = s2.records;
    const rk = !a.measurement && records[baseKey]?.measurement ? baseKey + "|parcial" : baseKey;
    let old = s2.records[rk];
    if (old && !old.measurement && a.measurement) {
      s2.records[`${rk}|parcial`] = old;
      old = void 0;
    }
    const rec = {
      kind: a.kind,
      difficulty: a.difficulty,
      level: a.level,
      artifact: a.artifact,
      seed: a.seed,
      score,
      ticks: a.end - a.start,
      instructions: a.measurement?.instructions ?? Math.max(0, a.instr - a.instr0),
      ...a.measurement && { measurement: a.measurement },
      actions: a.actions,
      invalidActions: a.invalid,
      adventurer: a.adventurer,
      result,
      script: a.script,
      tick: a.end
    };
    const better = (x, y) => (x.result === "VICTORY" ? 1 : 0) - (y.result === "VICTORY" ? 1 : 0) || x.score - y.score || y.ticks - x.ticks;
    if (!old || better(rec, old) > 0) {
      if (old && result === "VICTORY" && old.result === "VICTORY") {
        s2.fragments += 1;
        parts.push("+1 fragmento (novo recorde)");
        w.chalObjective("chal_record");
      }
      s2.records[rk] = rec;
    }
    s2.history.push({
      uid: a.uid,
      kind: a.kind,
      difficulty: a.difficulty,
      level: a.level,
      artifact: a.artifact,
      adventurer: a.adventurer,
      start: a.start,
      end: a.end,
      status: result === "VICTORY" ? "COMPLETED" : result,
      score,
      rewards: parts.join(", "),
      ...a.measurement && { measurement: a.measurement, actions: a.actions, invalidActions: a.invalid }
    });
    if (s2.history.length > C().historyLimit) s2.history.splice(0, s2.history.length - C().historyLimit);
    w.objDirty = true;
    w.emit({ type: "CHALLENGE", tick: w.state.tick, kind: a.kind, result, score, rewards: parts.join(", ") });
  }
  /** Uma ação pode encerrar o desafio antes que a VM contabilize a instrução de fechamento. */
  finalizeMeasurement(a) {
    if (!a.measurement) return;
    const record2 = this.maybe?.records[recordKey(a.kind, a.difficulty, a.level, a.artifact)];
    if (record2?.measurement === a.measurement) record2.instructions = a.measurement.instructions;
  }
  leave() {
    const s2 = this.state;
    const a = this.active();
    if (!a) return false;
    this.sync(a);
    if (!a.done) this.finish(a, "ABANDONED");
    delete s2.active[String(a.adventurer)];
    this.world.objDirty = true;
    return true;
  }
  /** Reinício seguro: encerra (sem recompensa repetível se não venceu) e abre outra tentativa igual. */
  restart(meta) {
    const a = this.active();
    if (!a) return { ok: false, message: "Fora de um desafio." };
    const { kind, difficulty, level, artifact } = a;
    const equipped = this.state.equipped;
    this.leave();
    this.state.equipped = artifact ?? equipped;
    const r = this.enter(kind, difficulty, level, meta);
    this.state.equipped = equipped;
    return r;
  }
  craft(id) {
    const def = artifactDef(id);
    const s2 = this.state;
    if (!def) return { ok: false, message: "Artefato desconhecido." };
    if (s2.artifacts.includes(id)) return { ok: false, message: `${def.name} j\xE1 foi forjado.` };
    const miss = def.requires.find((t2) => !this.world.has(t2));
    if (miss) return { ok: false, message: `Exige o conhecimento ${miss}.` };
    const c2 = def.cost;
    if ((c2.scales ?? 0) > s2.scales || (c2.fragments ?? 0) > s2.fragments || c2.coins && !this.world.spend({ coins: c2.coins }))
      return {
        ok: false,
        message: `Faltam materiais: ${c2.coins ?? 0} moedas, ${c2.scales ?? 0} escamas, ${c2.fragments ?? 0} fragmentos.`
      };
    s2.scales -= c2.scales ?? 0;
    s2.fragments -= c2.fragments ?? 0;
    s2.artifacts.push(id);
    this.world.objDirty = true;
    this.world.chalObjective("chal_artifact");
    if (c2.scales) this.world.chalObjective("chal_use_scales");
    return { ok: true, message: "" };
  }
  equip(id) {
    const s2 = this.state;
    if (id === null) {
      s2.equipped = null;
      return { ok: true, message: "" };
    }
    const def = artifactDef(id);
    if (!def || !s2.artifacts.includes(id))
      return { ok: false, message: "Este artefato ainda n\xE3o foi forjado." };
    if (!def.modifier)
      return { ok: false, message: `${def.name} n\xE3o \xE9 modificador: j\xE1 vale sempre que for necess\xE1rio.` };
    s2.equipped = id;
    return { ok: true, message: "" };
  }
  /** Selo do Silêncio: custo extra de uma mensagem, ou erro se o limite acabou. */
  messageCost() {
    const a = this.active();
    if (!a || a.done || a.artifact !== "silence_seal") return 0;
    if (a.messages >= C().silenceMessages)
      throw new ChallengeError(`Selo do Sil\xEAncio: s\xF3 ${C().silenceMessages} mensagens por tentativa.`);
    a.messages++;
    return C().silenceCost;
  }
  /** Chamada de função de desafio vinda do host. `undefined` = o nome não é deste sistema. */
  call(name, args, meta) {
    const w = this.world;
    const sense = CONFIG.costs.sense;
    const a = this.active();
    if (a && !a.done) {
      a.instr = Math.max(a.instr, meta.instructions);
      if (meta.script) a.script = meta.script;
    }
    const kindArg = (v) => {
      const c2 = typeof v === "string" ? challengeByConstant(v) : void 0;
      if (!c2) throw new ChallengeError(`${name}() espera um desafio, como Challenge.Sokoban.`);
      return c2.kind;
    };
    const diffArg = (v) => {
      const d = DIFFICULTIES.find((x) => x.charAt(0).toUpperCase() + x.slice(1) === v);
      if (!d) throw new ChallengeError(`${name}() espera uma dificuldade, como Difficulty.Apprentice.`);
      return d;
    };
    const levelArg = (v) => {
      if (v === void 0) return 1;
      if (typeof v !== "number" || !Number.isInteger(v))
        throw new ChallengeError(`${name}(): o n\xEDvel deve ser um inteiro.`);
      return v;
    };
    switch (name) {
      case "get_challenges":
        return {
          value: CHALLENGES.map((c2) => tup(en("Challenge", c2.constant), this.lockReason(c2.kind) === null)),
          ticks: sense
        };
      case "enter_challenge": {
        const r = this.enter(
          kindArg(args[0]),
          args.length > 1 ? diffArg(args[1]) : "apprentice",
          levelArg(args[2]),
          meta
        );
        if (!r.ok) throw new ChallengeError(r.message);
        return { value: true, ticks: C().enter };
      }
      case "leave_challenge":
        return { value: this.leave(), ticks: C().leave };
      case "restart_challenge": {
        const r = this.restart(meta);
        if (!r.ok) throw new ChallengeError(r.message);
        return { value: true, ticks: C().enter };
      }
      case "get_challenge_state": {
        if (!a) return { value: statusEnum("AVAILABLE"), ticks: sense };
        this.sync(a);
        return { value: statusEnum(a.status), ticks: sense };
      }
      case "get_challenge_score":
        if (a) this.sync(a);
        return { value: a ? REGISTRY[a.kind].score(a.g) : null, ticks: sense };
      case "get_challenge_type":
        return { value: a ? en("Challenge", infoOf.get(a.kind).constant) : null, ticks: sense };
      case "get_challenge_deadline":
        return { value: a?.deadline ?? null, ticks: sense };
      case "get_board_size": {
        if (!a) return { value: null, ticks: sense };
        const v = REGISTRY[a.kind].view(a.g);
        return { value: v.w !== void 0 ? tup(v.w, v.h ?? v.w) : null, ticks: sense };
      }
      case "get_challenge_record": {
        const kind = kindArg(args[0]);
        const d = args.length > 1 ? diffArg(args[1]) : "apprentice";
        const r = this.state.records[recordKey(kind, d, levelArg(args[2]), null)];
        return { value: r ? r.score : null, ticks: sense };
      }
      case "get_scales":
        return { value: this.maybe?.scales ?? 0, ticks: sense };
      case "get_fragments":
        return { value: this.maybe?.fragments ?? 0, ticks: sense };
      case "get_artifacts":
        return {
          value: (this.maybe?.artifacts ?? []).map((id) => en("Artifact", artifactDef(id).constant)),
          ticks: sense
        };
      case "craft_artifact":
      case "equip_artifact": {
        const def = typeof args[0] === "string" ? ARTIFACTS.find((x) => x.constant === args[0]) : void 0;
        if (!def) throw new ChallengeError(`${name}() espera um artefato, como Artifact.SnakeCrown.`);
        if (a && name === "equip_artifact") throw new ChallengeError("Troque de artefato fora do desafio.");
        const r = name === "craft_artifact" ? this.craft(def.id) : this.equip(def.id);
        return { value: r.ok, ticks: r.ok ? C().enter : 1 };
      }
      case "unequip_artifact":
        if (a) throw new ChallengeError("Troque de artefato fora do desafio.");
        return { value: this.equip(null).ok, ticks: sense };
      case "get_active_artifact": {
        const id = a ? a.artifact : this.maybe?.equipped ?? null;
        return { value: id ? en("Artifact", artifactDef(id).constant) : null, ticks: sense };
      }
      case "get_direction_transform": {
        const d = dirArg(name, args[0]);
        const moves = a ? a.g.moves ?? 0 : 0;
        return { value: en("Direction", transformDir(d, a?.artifact ?? null, moves)), ticks: sense };
      }
    }
    const f = GAME_FUNCTIONS.get(name);
    if (!f) return void 0;
    if (!a) {
      if (name === "move" || name === "can_move") return void 0;
      throw new ChallengeError(
        `${name}() s\xF3 funciona dentro de um desafio (${f.kinds.map((k) => infoOf.get(k).name).join(", ")}).`
      );
    }
    const rules = REGISTRY[a.kind];
    const fn = rules.api[name];
    if (!fn) {
      if (name === "move" || name === "can_move")
        throw new ChallengeError(
          `${name}() n\xE3o existe em ${infoOf.get(a.kind).name}. Consulte o Grim\xF3rio do desafio.`
        );
      throw new ChallengeError(
        `${name}() pertence a ${f.kinds.map((k) => infoOf.get(k).name).join(", ")}, n\xE3o a ${infoOf.get(a.kind).name}.`
      );
    }
    this.sync(a);
    if (a.done && fn.acts)
      throw new ChallengeError(
        `A tentativa terminou (${a.status === "VICTORY" ? "vit\xF3ria" : "derrota"}). Use leave_challenge().`
      );
    let value;
    try {
      value = fn.fn(a.g, args, this.ctx(a));
    } catch (error) {
      if (fn.acts && error instanceof ChallengeError) {
        a.actions++;
        a.invalid++;
      }
      throw error;
    }
    if (fn.acts) {
      a.actions++;
      if (value === false || value === null) a.invalid++;
    }
    this.sync(a);
    w.objDirty = true;
    const ticks = fn.cost === "sense" ? sense : fn.cost === "action" ? C().action : fn.cost;
    return { value, ticks };
  }
  /** Visão segura de um desafio para a interface (sem informação oculta). */
  view(adv) {
    const a = this.world.state.chal?.active[String(adv)];
    if (!a) return null;
    const g2 = structuredClone(a.g);
    const rules = REGISTRY[a.kind];
    if (!a.done) rules.catchUp?.(g2, this.world.state.tick);
    const status = a.done ? a.status : rules.status(g2);
    const expired = status === "ACTIVE" && a.deadline !== null && this.world.state.tick > a.deadline;
    return {
      uid: a.uid,
      kind: a.kind,
      difficulty: a.difficulty,
      level: a.level,
      artifact: a.artifact,
      status: expired ? "DEFEAT" : status,
      done: a.done,
      score: rules.score(g2),
      start: a.start,
      deadline: a.deadline,
      actions: a.actions,
      why: expired ? "O prazo da Ampulheta Arcana acabou." : a.why || rules.reason?.(g2) || "",
      board: rules.view(g2)
    };
  }
};
function publicWorld(state) {
  const c2 = state.chal;
  if (!c2 || !Object.values(c2.active).some((a) => a.kind === "runes")) return state;
  const active = Object.fromEntries(
    Object.entries(c2.active).map(([k, a]) => [
      k,
      a.kind === "runes" ? { ...a, g: hideRunes(a.g) } : a
    ])
  );
  return { ...state, chal: { ...c2, active } };
}

// packages/engine/src/dungeonSys.ts
var newDunState = () => ({ active: null, sites: {}, mazeSeq: 0 });
var fail = (t2 = CONFIG.costs.invalid) => ({ ok: false, ticks: t2 });
var MAZE_TECH = {
  5: "maze_craft",
  7: "maze_craft",
  9: "maze_large",
  11: "maze_large",
  15: "maze_huge"
};
function trapPhase(o, tick2) {
  if (o.p["off"] === 1 || o.sub === "crumble") return "idle";
  const per = o.p["period"] ?? 1;
  const pos = ((tick2 - (o.p["offset"] ?? 0)) % per + per) % per;
  const warn = o.p["warn"] ?? 0;
  if (pos < warn) return "warn";
  if (pos < warn + (o.p["active"] ?? 0)) return "active";
  return "idle";
}
function nextTrapChange(o, tick2) {
  if (o.p["off"] === 1 || o.sub === "crumble") return Infinity;
  const per = o.p["period"] ?? 1;
  const pos = ((tick2 - (o.p["offset"] ?? 0)) % per + per) % per;
  const warn = o.p["warn"] ?? 0;
  const marks = [0, warn, warn + (o.p["active"] ?? 0)].filter((m2, i, a) => a.indexOf(m2) === i).sort((a, b) => a - b);
  for (const m2 of marks) if (m2 > pos) return tick2 + (m2 - pos);
  return tick2 + (per - pos);
}
function nextActivation(o, tick2) {
  if (o.p["off"] === 1 || o.sub === "crumble") return Infinity;
  const per = o.p["period"] ?? 1;
  const pos = ((tick2 - (o.p["offset"] ?? 0)) % per + per) % per;
  const at2 = o.p["warn"] ?? 0;
  return pos <= at2 ? tick2 + (at2 - pos) : tick2 + (per - pos) + at2;
}
var TRAP_DMG = {
  spikes: "physical",
  fire: "fire",
  rune: "arcane",
  dart: "physical"
};
var OBJ_LABEL = {
  door: "Door",
  key: "Key",
  plate: "Plate",
  portal: "Portal",
  trap: "Trap",
  rune: "Rune",
  mirror: "Mirror",
  emitter: "Emitter",
  receiver: "Receiver",
  chest: "Chest",
  gate: "Gate",
  exit: "Exit",
  entry: "Entry"
};
var OBJECT_NAMES = Object.values(OBJ_LABEL);
var TRAP_STATE_NAMES = ["Idle", "Warning", "Active"];
var TERRAIN_ENUM = {
  stone: "Stone",
  wall: "Wall",
  rubble: "Rubble",
  ice: "Ice",
  poison: "Poison",
  lava: "Lava",
  water: "Water",
  bridge: "Bridge"
};
var DUNGEON_ENUM = Object.keys(DUNGEON_CONSTANTS);
var reachCache = /* @__PURE__ */ new WeakMap();
function reachTotal(s2) {
  let n = reachCache.get(s2);
  if (n === void 0) {
    n = 0;
    const d = bfs(s2, s2.entry);
    for (let i = 0; i < d.length; i++) if (d[i] >= 0) n++;
    reachCache.set(s2, n);
  }
  return n;
}
function siteProgress(s2) {
  const d = bfs(s2, s2.entry);
  let seen = 0;
  for (let i = 0; i < d.length; i++) if (d[i] >= 0 && s2.disc[i] === "1") seen++;
  return Math.floor(100 * seen / Math.max(1, reachTotal(s2)));
}
var DungeonSystem = class {
  constructor(w) {
    this.w = w;
  }
  w;
  visKey = "";
  visSet = /* @__PURE__ */ new Set();
  /** cresce a cada mudança de portas/portões/espelhos (invalida o cache de visão) */
  ver = 0;
  get st() {
    return this.w.state.dun;
  }
  get site() {
    const a = this.st.active;
    return a ? this.st.sites[a] ?? null : null;
  }
  get tick() {
    return this.w.state.tick;
  }
  get active() {
    return this.site !== null;
  }
  sight() {
    const sight = CONFIG.dungeon.sight + (this.w.has("vision_range") ? CONFIG.dungeon.sightTech : 0) + this.w.gear.sight;
    const lantern = this.st.active === "abyss" && this.w.endgame.attempt?.relic === "lantern";
    return (this.abyssModifier("N\xE9voa profunda") ? Math.max(2, sight - 2) : sight) + Number(lantern);
  }
  abyssModifier(name) {
    return this.st.active === "abyss" && !!this.w.endgame.attempt?.modifiers.includes(name);
  }
  /** Multiplicador (milésimos) de dano ambiental no Abismo: Pressão crescente soma 10% a cada 40 movimentos. */
  pressure(base) {
    const s2 = this.site;
    if (!s2 || !this.abyssModifier("Press\xE3o crescente")) return base;
    return base + Math.min(1e3, Math.floor(s2.run.moves / 40) * 100);
  }
  // ---------- entrar / sair ----------
  enterBlock(kind) {
    if (this.w.chal.inside()) return "Saia do desafio antes de entrar na masmorra.";
    if (!this.w.has("dungeon_entry")) return "locked";
    const s2 = this.w.state;
    if (s2.hero.hp <= 0) return "down";
    if (s2.training.active) return "training";
    if (s2.enc?.active) return "encounter";
    if (this.st.active) return "inside";
    if (!(kind in BIOMES)) return "unknown";
    if (this.w.dungeonOccupied(kind)) return "busy";
    if (kind === "maze" && !this.st.sites["maze"]) return "no_maze";
    return null;
  }
  enter(kind) {
    if (this.enterBlock(kind) !== null) return fail();
    const s2 = this.w.state;
    let site = this.st.sites[kind];
    if (!site) {
      const g2 = generateValid(kind, kind, mix(s2.seed, hashStr(kind)));
      if (!g2.site) return fail();
      site = g2.site;
      this.st.sites[kind] = site;
    }
    return this.activate(kind, site);
  }
  enterGenerated(key2, site) {
    const w = this.w.state;
    if (w.dun.active || w.enc?.active || w.training.active || w.hero.hp <= 0 || this.w.chal.inside() || this.w.dungeonOccupied(key2))
      return fail();
    this.st.sites[key2] = site;
    return this.activate(key2, site);
  }
  activate(key2, site) {
    this.st.active = key2;
    site.hx = site.entry[0];
    site.hy = site.entry[1];
    site.since = this.tick;
    site.entered++;
    site.run = { moves: 0, invalid: 0, senses: 0, damage: 0, revisits: 0, cost: 0 };
    if (site.mino && site.mino.state !== "DEFEATED") {
      site.mino.state = "PATROLLING";
      site.mino.next = this.tick + 40;
      site.mino.lost = 0;
      site.mino.atk = [];
      if (site.mino.home) [site.mino.tx, site.mino.ty] = site.mino.home;
    }
    this.w.stats.dunEnters++;
    this.ver++;
    this.look();
    this.w.emit({ type: "DUN", tick: this.tick, kind: "enter", id: site.id });
    this.w.dunTouch();
    this.w.refreshRpg();
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  leave(reason = "abandon") {
    const site = this.site;
    if (!site) return fail();
    const abyss2 = this.st.active === "abyss";
    if (reason === "complete" && !abyss2) {
      site.done = true;
      site.completed++;
      const ticks = this.tick - site.since;
      if (!site.best || ticks < site.best.ticks) site.best = { ticks, moves: site.run.moves };
      this.w.stats.dunClears++;
      if (!this.w.stats.dunSeeds.includes(site.seed)) this.w.stats.dunSeeds.push(site.seed);
      if (!this.w.stats.dunKinds.includes(site.kind)) this.w.stats.dunKinds.push(site.kind);
      const pct = this.progress(site);
      this.w.stats.dunBestPct = Math.max(this.w.stats.dunBestPct, pct);
      this.w.stats.dunLastRun = {
        ticks,
        moves: site.run.moves,
        cost: site.run.cost,
        damage: site.run.damage,
        kind: site.kind,
        size: site.size
      };
      this.recordDiscovery();
      if (site.kind === "maze" && !this.w.state.encMeta.recipes.includes("labyrinth_armor"))
        this.w.state.encMeta.recipes.push("labyrinth_armor");
    }
    if (reason === "defeat") this.w.stats.dunDeaths++;
    this.st.active = null;
    site.hx = site.entry[0];
    site.hy = site.entry[1];
    this.w.emit({
      type: "DUN",
      tick: this.tick,
      kind: reason === "complete" ? "complete" : "leave",
      id: site.id
    });
    if (abyss2) this.w.endgame.dungeonEnded(reason, site.run);
    this.w.dunTouch();
    this.w.refreshRpg();
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  recordDiscovery() {
    let n = 0;
    for (const site of Object.values(this.st.sites)) for (const c2 of site.disc) if (c2 === "1") n++;
    this.w.stats.dunDiscovered = Math.max(this.w.stats.dunDiscovered, n);
  }
  // ---------- labirintos ----------
  mazeBlock(size) {
    const t2 = MAZE_TECH[size];
    if (!t2 || !CONFIG.dungeon.mazeSizes.includes(size)) return "size";
    if (!this.w.has(t2)) return "locked";
    if (this.st.active) return "inside";
    if (this.w.dungeonOccupied("maze")) return "busy";
    if (this.w.state.hero.hp <= 0) return "down";
    const old = this.st.sites["maze"];
    if (old && !old.done && old.objs.some((o) => o.kind === "chest" && o.s !== 1)) return "busy";
    if (!this.w.canAfford(this.mazeCost(size))) return "poor";
    return null;
  }
  mazeCost = (size) => ({
    essence: CONFIG.dungeon.mazeCost[size] ?? 99
  });
  createMaze(size) {
    if (this.mazeBlock(size) !== null) return fail();
    const seq = this.st.mazeSeq + 1;
    const grown = this.w.endgame.hasRule("complex_expeditions") ? Math.min(15, size + 2) : size;
    const g2 = generateValid(`maze-${seq}`, "maze", mix(this.w.state.seed, seq * 7919), grown);
    if (!g2.site) return fail();
    if (!this.w.spend(this.mazeCost(size))) return fail();
    this.st.mazeSeq = seq;
    this.st.sites["maze"] = g2.site;
    this.w.stats.mazes++;
    this.w.dunTouch();
    this.w.emit({ type: "DUN", tick: this.tick, kind: "maze", id: g2.site.id });
    return { ok: true, ticks: 60, id: g2.site.id };
  }
  reuseBlock() {
    const m2 = this.st.sites["maze"];
    if (!this.w.has("maze_craft")) return "locked";
    if (!m2) return "no_maze";
    if (this.st.active) return "inside";
    if (this.w.dungeonOccupied("maze")) return "busy";
    if (m2.reuse >= CONFIG.dungeon.reuseLimit) return "limit";
    const ch2 = m2.objs.find((o) => o.kind === "chest");
    if (!ch2 || ch2.s !== 1) return "not_done";
    if (!this.w.canAfford(this.reuseCost())) return "poor";
    return null;
  }
  reuseCost = () => ({
    essence: CONFIG.dungeon.reuseCost[this.st.sites["maze"]?.size ?? 5] ?? 99
  });
  reuse() {
    if (this.reuseBlock() !== null) return fail();
    const m2 = this.st.sites["maze"];
    const copy = JSON.stringify(m2);
    if (!reuseMaze(m2)) return fail();
    if (!this.w.spend(this.reuseCost())) {
      Object.assign(m2, JSON.parse(copy));
      clearObjCache(m2);
      return fail();
    }
    m2.reuse++;
    m2.done = false;
    m2.keys = [];
    m2.prog = {};
    if (m2.mino) {
      const home = m2.mino.home;
      m2.mino = newMino(...home ?? [m2.mino.x, m2.mino.y]);
      if (home) m2.mino.home = home;
    }
    clearObjCache(m2);
    this.w.stats.reuses++;
    this.w.dunTouch();
    this.w.emit({ type: "DUN", tick: this.tick, kind: "reuse", id: m2.id });
    return { ok: true, ticks: 60 };
  }
  // ---------- visão e memória ----------
  objVisibleState(o) {
    if (o.kind === "gate" && o.sub === "timed") return Number(passable(this.site, o.x, o.y, this.tick));
    return o.s;
  }
  look() {
    const site = this.site;
    if (!site) return;
    const r = this.sight();
    const key2 = `${site.hx},${site.hy},${r},${this.ver}`;
    if (key2 !== this.visKey) {
      this.visKey = key2;
      this.visSet = new Set(visibleCells(site, site.hx, site.hy, r).map(([x, y]) => y * site.w + x));
      const chars = site.disc.split("");
      let changed = false;
      for (const k of this.visSet)
        if (chars[k] !== "1") {
          chars[k] = "1";
          changed = true;
        }
      if (changed) {
        site.disc = chars.join("");
        this.w.dunTouch();
        this.recordDiscovery();
        this.w.stats.dunBestPct = Math.max(this.w.stats.dunBestPct, this.progress(site));
      }
    }
    for (const o of site.objs)
      if (this.visSet.has(o.y * site.w + o.x)) site.seen[o.id] = this.objVisibleState(o);
  }
  isVisible(x, y) {
    const s2 = this.site;
    return !!s2 && inb(s2, x, y) && this.visSet.has(y * s2.w + x);
  }
  isDiscovered(x, y) {
    const s2 = this.site;
    return !!s2 && inb(s2, x, y) && s2.disc[y * s2.w + x] === "1";
  }
  visibleList() {
    const s2 = this.site;
    if (!s2) return [];
    return [...this.visSet].sort((a, b) => a - b).map((k) => [k % s2.w, k / s2.w | 0]);
  }
  progress(s2 = this.site) {
    return siteProgress(s2);
  }
  /** Terreno conhecido de uma célula (None se nunca observada). Fora da grade: parede (limite físico). */
  knownTerrain(x, y) {
    const s2 = this.site;
    if (!s2) return null;
    if (!inb(s2, x, y)) return "wall";
    return s2.disc[y * s2.w + x] === "1" ? terrAt(s2, x, y) : null;
  }
  terrCost(t2) {
    const mult = CONFIG.dungeon.terrainCost[t2];
    const eff = t2 === "rubble" || t2 === "water" ? 1e3 + Math.floor((mult - 1e3) * (1e3 - this.w.gear.terrCut) / 1e3) : mult;
    const difficult = t2 === "rubble" || t2 === "water";
    const weighted = difficult && (this.abyssModifier("Rotas ponderadas") || this.w.state.endgame?.events?.active?.type === "tremor") ? 400 : 0;
    const boots = difficult && this.st.active === "abyss" && this.w.endgame.attempt?.relic === "boots" ? 300 : 0;
    const heavy = this.abyssModifier("Passos pesados") ? 250 : 0;
    return Math.max(1, Math.round(CONFIG.dungeon.moveBase * (eff + weighted + heavy - boots) / 1e3));
  }
  moveCostAt(dir) {
    const s2 = this.site;
    if (!s2) return null;
    const [dx, dy] = DIR4[dir];
    const x = s2.hx + dx;
    const y = s2.hy + dy;
    const t2 = this.knownTerrain(x, y);
    if (t2 === null || t2 === "wall") return null;
    if (!passable(s2, x, y, this.tick, dx, dy)) return null;
    return this.w.act(this.terrCost(t2), this.w.gear.moveCut);
  }
  canMove(dir) {
    const s2 = this.site;
    if (!s2) return false;
    const [dx, dy] = DIR4[dir];
    return passable(s2, s2.hx + dx, s2.hy + dy, this.tick, dx, dy) && !this.minoAt(s2.hx + dx, s2.hy + dy);
  }
  minoAt(x, y) {
    const m2 = this.site?.mino;
    return !!m2 && m2.state !== "DEFEATED" && m2.x === x && m2.y === y;
  }
  // ---------- movimento ----------
  move(dir) {
    const s2 = this.site;
    if (!s2 || !this.w.has("movement") || this.w.state.hero.hp <= 0) return fail();
    const [dx, dy] = DIR4[dir];
    if (this.minoAt(s2.hx + dx, s2.hy + dy)) {
      s2.run.invalid++;
      this.w.stats.dunBlocked++;
      return fail();
    }
    const plan2 = planMove(s2, s2.hx, s2.hy, dir, this.tick, 0, (t2) => this.terrCost(t2));
    if (!plan2.ok) {
      s2.run.invalid++;
      this.w.stats.dunBlocked++;
      return fail();
    }
    for (const o of objsAt(s2, s2.hx, s2.hy)) if (o.kind === "trap" && o.sub === "crumble" && o.s === 1) o.s = 2;
    const from = { x: s2.hx, y: s2.hy };
    s2.run.moves++;
    this.w.stats.dunMoves++;
    for (let i = 0; i < plan2.path.length; i++) {
      const [px, py] = plan2.path[i];
      s2.hx = px;
      s2.hy = py;
      this.enterCell(s2, px, py, i === plan2.path.length - 1);
      if (this.w.state.hero.hp <= 0 || !this.site) return { ok: true, ticks: plan2.ticks };
    }
    const ticks = this.w.act(plan2.ticks, this.w.gear.moveCut);
    s2.run.cost += ticks;
    this.ver++;
    this.look();
    this.w.emit({
      type: "DUN",
      tick: this.tick,
      kind: "move",
      id: s2.id,
      x: s2.hx,
      y: s2.hy,
      fx: from.x,
      fy: from.y
    });
    this.w.dunTouch();
    return { ok: true, ticks };
  }
  /** Esquiva na masmorra: mesmo contrato do encontro (até 2 células em linha, proteção contra o golpe do Minotauro, recarga). */
  dodgeBlock() {
    if (!this.site) return "outside";
    if (!this.w.has("dodge")) return "locked";
    if (this.w.cooldownLeft("dodge") > 0) return "cooldown";
    return null;
  }
  dodge(dir) {
    const s2 = this.site;
    if (!s2 || this.dodgeBlock() !== null || this.w.state.hero.hp <= 0) return fail();
    const D = ENC_LIMITS.dodge;
    const [dx, dy] = DIR4[dir];
    let n = 0;
    while (n < D.distance) {
      const x = s2.hx + dx * (n + 1);
      const y = s2.hy + dy * (n + 1);
      if (!inb(s2, x, y) || !passable(s2, x, y, this.tick, dx, dy) || this.minoAt(x, y) || terrAt(s2, x, y) === "lava")
        break;
      n++;
    }
    if (n === 0) {
      s2.run.invalid++;
      return fail();
    }
    for (const o of objsAt(s2, s2.hx, s2.hy)) if (o.kind === "trap" && o.sub === "crumble" && o.s === 1) o.s = 2;
    const from = { x: s2.hx, y: s2.hy };
    for (let i = 1; i <= n; i++) {
      s2.hx = from.x + dx * i;
      s2.hy = from.y + dy * i;
      this.enterCell(s2, s2.hx, s2.hy, i === n);
      if (this.w.state.hero.hp <= 0 || !this.site) return { ok: true, ticks: D.ticks };
    }
    s2.inv = this.tick + D.invulnerable;
    this.w.state.skills.cd["dodge"] = this.tick + D.cooldown;
    s2.run.moves++;
    this.w.stats.dodges++;
    this.w.dunTouch();
    this.ver++;
    this.look();
    this.w.emit({
      type: "DUN",
      tick: this.tick,
      kind: "move",
      id: s2.id,
      x: s2.hx,
      y: s2.hy,
      fx: from.x,
      fy: from.y
    });
    this.w.dunTouch();
    return { ok: true, ticks: D.ticks };
  }
  trapGuard(raw) {
    return Math.max(1, Math.floor(raw * (1e3 - Math.min(800, this.w.gear.trapGuard)) / 1e3));
  }
  hurt(raw, type, src) {
    const s2 = this.site;
    const dealt = this.w.damageHero(raw, type, src);
    if (s2) s2.run.damage += dealt;
    this.w.stats.dunDamage += dealt;
    return dealt;
  }
  enterCell(s2, x, y, final) {
    const t2 = terrAt(s2, x, y);
    if (t2 === "lava") {
      this.w.stats.dunLava++;
      const lava = this.pressure(this.abyssModifier("Ch\xE3o incandescente") ? 2e3 : 1e3);
      this.hurt(this.trapGuard(Math.floor(CONFIG.dungeon.lavaDamage * lava / 1e3)), "fire", "Lava");
    } else if (t2 === "poison") {
      this.w.applyEffect("poisoned", this.poisonPower(), CONFIG.dungeon.poisonTicks);
    }
    for (const o of objsAt(s2, x, y)) {
      if (o.kind === "trap") {
        if (o.sub === "crumble") {
          if (o.s === 0) o.s = 1;
        } else if (trapPhase(o, this.tick) === "active") this.fireTrap(o, true);
        else if (trapPhase(o, this.tick) === "idle") this.w.stats.trapsCrossed++;
      } else if (o.kind === "plate" && final) this.pressPlate(s2, o);
    }
  }
  pressPlate(s2, p) {
    p.s = p.s === 1 ? 0 : 1;
    for (const id of p.l ?? []) {
      const g2 = objById(s2, id);
      if (g2) g2.s = g2.s === 1 ? 0 : 1;
    }
    this.w.stats.dunPlates++;
    this.ver++;
    this.w.emit({ type: "DUN", tick: this.tick, kind: "plate", id: s2.id, x: p.x, y: p.y });
  }
  fireTrap(o, entering) {
    const s2 = this.site;
    const cells = trapCells(s2, o);
    if (!cells.some(([x, y]) => x === s2.hx && y === s2.hy)) return;
    if (o.sub === "dart" && !los(s2, o.x, o.y, s2.hx, s2.hy)) return;
    this.w.stats.dunTrapHits++;
    const sharp = this.pressure(this.abyssModifier("Armadilhas afiadas") ? 1500 : 1e3);
    const raw = this.trapGuard(Math.floor((o.p["dmg"] ?? CONFIG.dungeon.traps.spikes) * sharp / 1e3));
    this.w.emit({ type: "DUN", tick: this.tick, kind: "trap", id: s2.id, x: o.x, y: o.y });
    void entering;
    this.hurt(raw, TRAP_DMG[o.sub ?? "spikes"] ?? "physical", `Armadilha (${o.sub})`);
    if (o.sub === "dart" && this.w.state.hero.hp > 0)
      this.w.applyEffect("poisoned", this.poisonPower(), CONFIG.dungeon.poisonTicks);
  }
  poisonPower() {
    return CONFIG.dungeon.poisonPower + (this.abyssModifier("Veneno persistente") ? 2 : 0);
  }
  // ---------- interação ----------
  interactBlock(id) {
    const s2 = this.site;
    if (!s2) return "outside";
    const o = objById(s2, id);
    if (!o || !this.isDiscovered(o.x, o.y)) return "unknown";
    const d = Math.abs(o.x - s2.hx) + Math.abs(o.y - s2.hy);
    if (o.kind === "portal" ? d > 0 : d > 1) return "far";
    return null;
  }
  interact(id) {
    const s2 = this.site;
    if (!s2 || this.w.state.hero.hp <= 0) return fail();
    if (this.interactBlock(id) !== null) {
      s2.run.invalid++;
      return fail();
    }
    const o = objById(s2, id);
    const T = CONFIG.dungeon.interact;
    const done = (msg, ticks = T) => {
      this.ver++;
      this.look();
      this.w.dunTouch();
      this.w.emit({ type: "DUN", tick: this.tick, kind: "interact", id: s2.id, x: o.x, y: o.y, detail: msg });
      return { ok: true, ticks: this.w.act(ticks), msg };
    };
    const no = (msg) => {
      s2.run.invalid++;
      return { ok: false, ticks: CONFIG.costs.invalid, msg };
    };
    switch (o.kind) {
      case "door": {
        if (o.s === 1) return no("A porta j\xE1 est\xE1 aberta.");
        const lock2 = o.p["lock"] ?? 0;
        if (lock2 > 0) {
          const i = s2.keys.indexOf(lock2);
          if (i < 0) return no("A porta est\xE1 trancada: falta a chave.");
          s2.keys.splice(i, 1);
          this.w.stats.dunKeyDoors++;
        }
        o.s = 1;
        this.w.stats.dunDoors++;
        return done("door");
      }
      case "key":
        if (o.s === 1) return no("A chave j\xE1 foi pega.");
        o.s = 1;
        s2.keys.push(o.p["color"] ?? 1);
        this.w.stats.dunKeys++;
        return done("key");
      case "portal": {
        const to = o.l?.[0] !== void 0 ? objById(s2, o.l[0]) : void 0;
        if (!to || o.s !== 0) return no("O portal est\xE1 inativo.");
        if (!this.isDiscovered(to.x, to.y)) {
        }
        const from = { x: s2.hx, y: s2.hy };
        s2.hx = to.x;
        s2.hy = to.y;
        this.w.stats.dunPortals++;
        this.enterCell(s2, to.x, to.y, false);
        this.w.emit({
          type: "DUN",
          tick: this.tick,
          kind: "move",
          id: s2.id,
          x: s2.hx,
          y: s2.hy,
          fx: from.x,
          fy: from.y
        });
        return done("portal", o.p["cost"] ?? CONFIG.dungeon.portalCost);
      }
      case "rune": {
        const group = s2.objs.filter((r) => r.kind === "rune" && r.p["group"] === o.p["group"]);
        if (o.s === 1) return no("A runa j\xE1 est\xE1 ativa.");
        const expected = group.filter((r) => r.s === 1).length + 1;
        if ((o.p["glyph"] ?? 0) !== expected) {
          for (const r of group) r.s = 0;
          return done("rune_reset");
        }
        o.s = 1;
        if (group.every((r) => r.s === 1)) {
          for (const gid of o.l ?? []) {
            const g2 = objById(s2, gid);
            if (g2) g2.s = 1;
          }
          this.w.stats.dunRunes++;
          return done("rune_solved");
        }
        return done("rune");
      }
      case "mirror": {
        o.s = o.s === 1 ? 0 : 1;
        const gid = o.p["group"] ?? 0;
        const b = beamPath(s2, gid);
        const rec = s2.objs.find((r) => r.kind === "receiver" && r.p["group"] === gid);
        if (rec) {
          rec.s = b.hit ? 1 : 0;
          if (b.hit)
            for (const g2 of rec.l ?? []) {
              const gate = objById(s2, g2);
              if (gate && gate.s !== 1) {
                gate.s = 1;
                this.w.stats.dunMirrors++;
              }
            }
        }
        return done("mirror");
      }
      case "chest":
        return this.claimChest(s2, o, done, no);
      case "trap": {
        if (!this.w.has("trap_disarm")) return no("Voc\xEA ainda n\xE3o sabe desarmar armadilhas.");
        if (o.sub === "crumble" || o.p["off"] === 1) return no("Esta armadilha n\xE3o pode ser desarmada.");
        if (trapPhase(o, this.tick) !== "idle")
          return no("Espere a armadilha voltar a ficar inativa para desarm\xE1-la.");
        o.p["off"] = 1;
        this.w.stats.dunDisarmed++;
        return done("disarm", 30);
      }
      case "exit":
      case "entry": {
        if (o.kind === "entry" && s2.kind !== "maze")
          return no("Esta \xE9 a entrada. Use leave_dungeon() para abandonar a expedi\xE7\xE3o.");
        if (s2.kind === "maze" && s2.objs.find((c2) => c2.kind === "chest")?.s !== 1)
          return no("O tesouro do labirinto ainda n\xE3o foi recolhido. Use leave_dungeon() para abandonar.");
        this.leave("complete");
        return { ok: true, ticks: this.w.act(T), msg: "exit" };
      }
      default:
        return no("Nada acontece.");
    }
  }
  claimChest(s2, o, done, no) {
    if (o.s === 1) return no("O tesouro j\xE1 foi recolhido.");
    const cid = `${s2.id}:${o.id}:${s2.reuse}`;
    if (s2.claimed.includes(cid)) {
      o.s = 1;
      return no("A recompensa deste tesouro j\xE1 foi entregue.");
    }
    s2.claimed.push(cid);
    o.s = 1;
    if (this.st.active === "abyss") return done("chest", 20);
    const R = {};
    let xp;
    const sub = o.sub ?? "chest";
    if (s2.kind === "maze") {
      const [first = 1, again = 1] = CONFIG.dungeon.gold[s2.size] ?? [
        1,
        1
      ];
      R.ancient = s2.reuse === 0 ? first : again;
      R.coins = s2.size * 20;
      R.essence = s2.reuse === 0 ? Math.floor((CONFIG.dungeon.mazeCost[s2.size] ?? 0) * 0.4) : Math.floor((CONFIG.dungeon.reuseCost[s2.size] ?? 0) * 0.4);
      xp = 40 + s2.size * 10;
    } else if (sub === "vault") {
      Object.assign(R, { coins: 200, crystals: 12, runes: 3, essence: 1 });
      xp = 120;
    } else if (sub === "relic") {
      Object.assign(R, { coins: 220, crystals: 15, cores: 2, runes: 3, essence: 2 });
      xp = 140;
    } else {
      Object.assign(R, { coins: 120, bones: 10, runes: 2 });
      xp = 80;
    }
    for (const [k, v] of Object.entries(R))
      this.w.deposit(k, v);
    if (xp) this.w.gainXp(xp);
    this.w.stats.dunChests++;
    this.w.stats.ancientGold += R.ancient ?? 0;
    this.unlockRecipes(s2, sub);
    this.w.emit({ type: "DUN", tick: this.tick, kind: "chest", id: s2.id, x: o.x, y: o.y });
    this.w.dunTouch();
    return done("chest", 20);
  }
  unlockRecipes(s2, sub) {
    const rec = this.w.state.encMeta.recipes;
    const add = (r) => {
      if (!rec.includes(r)) rec.push(r);
    };
    if (s2.kind === "crypt" && sub === "vault") add("arcane_lantern");
    if (s2.kind === "crystal") add("explorer_boots");
  }
  // ---------- combate (Minotauro) ----------
  minoDist() {
    const s2 = this.site;
    const m2 = s2.mino;
    if (!m2 || m2.state === "DEFEATED") return Infinity;
    return Math.abs(m2.x - s2.hx) + Math.abs(m2.y - s2.hy);
  }
  minoVisible() {
    const s2 = this.site;
    const m2 = s2?.mino;
    return !!s2 && !!m2 && m2.state !== "DEFEATED" && this.visSet.has(m2.y * s2.w + m2.x);
  }
  /** O Minotauro está ao alcance (Manhattan) com linha de visão? */
  inRange(range) {
    const s2 = this.site;
    const m2 = s2?.mino;
    if (!s2 || !m2 || m2.state === "DEFEATED") return false;
    return this.minoDist() <= range && los(s2, s2.hx, s2.hy, m2.x, m2.y);
  }
  attack() {
    const s2 = this.site;
    if (!s2) return fail();
    if (!this.inRange(1)) {
      this.w.emit({ type: "ATTACK_FAILED", tick: this.tick, x: s2.hx, y: s2.hy });
      return fail(this.w.scale(CONFIG.costs.attackMiss));
    }
    const rng = { v: s2.rng };
    const roll = rollCrit(this.w.stat("critChance"), rng.v);
    s2.rng = roll.rng;
    const base = this.w.stat("attack");
    this.hitMino(roll.crit ? withCrit(base, this.w.stat("critMultiplier")) : base, "physical");
    return { ok: true, ticks: this.w.act(CONFIG.costs.attack) };
  }
  castDamage(raw, type) {
    this.hitMino(raw, type);
  }
  hitMino(raw, type) {
    const s2 = this.site;
    const m2 = s2?.mino;
    if (!s2 || !m2 || m2.state === "DEFEATED") return;
    const res = CONFIG.dungeon.minotaur.res[type] ?? 0;
    const guarded = this.abyssModifier("Guarda arcana") && m2.state !== "RECOVERING" || this.abyssModifier("Resist\xEAncia adaptativa") && m2.last === type;
    m2.last = type;
    const full = mitigate(raw, 0, res);
    const dealt = Math.min(m2.hp, guarded ? Math.max(1, Math.floor(full / 2)) : full);
    m2.hp -= dealt;
    m2.hits++;
    this.w.stats.minoHits++;
    this.w.emit({
      type: "DUN",
      tick: this.tick,
      kind: "mino_hit",
      id: s2.id,
      x: m2.x,
      y: m2.y,
      detail: String(dealt)
    });
    if (m2.hp <= 0) {
      m2.state = "DEFEATED";
      m2.atk = [];
      this.w.stats.minoKills++;
      const rid2 = `${s2.id}:mino:${s2.reuse}`;
      if (this.st.active !== "abyss" && !s2.claimed.includes(rid2)) {
        s2.claimed.push(rid2);
        this.w.deposit("coins", 80);
        this.w.gainXp(120);
        const rec = this.w.state.encMeta.recipes;
        if (!rec.includes("minotaur_ring")) rec.push("minotaur_ring");
      }
      this.w.dunTouch();
    } else if (m2.state === "PATROLLING" || m2.state === "INVESTIGATING") {
      m2.state = "ALERT";
      m2.next = this.tick + 10;
      m2.tx = s2.hx;
      m2.ty = s2.hy;
    }
    this.w.dunTouch();
    this.w.refreshRpg();
  }
  // ---------- agenda ----------
  due() {
    const s2 = this.site;
    if (!s2) return Infinity;
    let n = Infinity;
    const t2 = this.tick;
    for (const o of s2.objs)
      if (o.kind === "trap" && o.sub !== "crumble") n = Math.min(n, nextTrapChange(o, t2));
    const m2 = s2.mino;
    if (m2 && m2.state !== "DEFEATED")
      n = Math.min(n, m2.next, m2.state === "TELEGRAPHING" ? m2.impact : Infinity);
    return n;
  }
  step() {
    const s2 = this.site;
    if (!s2) return;
    const t2 = this.tick;
    for (const o of s2.objs)
      if (o.kind === "trap" && o.sub !== "crumble" && o.p["off"] !== 1) {
        const per = o.p["period"] ?? 1;
        const pos = ((t2 - (o.p["offset"] ?? 0)) % per + per) % per;
        if (pos === (o.p["warn"] ?? 0) && (o.p["active"] ?? 0) > 0) {
          this.fireTrap(o, false);
          if (!this.site) return;
        }
      }
    const m2 = s2.mino;
    if (m2 && m2.state !== "DEFEATED") this.stepMino(s2, m2);
    this.look();
  }
  path1(s2, m2, tx, ty) {
    const d = bfs(s2, [tx, ty]);
    let best = null;
    let bd = d[m2.y * s2.w + m2.x];
    if (bd < 0) return null;
    for (const [dx, dy] of DIR4) {
      const nx = m2.x + dx;
      const ny = m2.y + dy;
      if (!inb(s2, nx, ny) || !passable(s2, nx, ny, this.tick, dx, dy)) continue;
      if (nx === s2.hx && ny === s2.hy) continue;
      const k = d[ny * s2.w + nx];
      if (k >= 0 && k < bd) {
        bd = k;
        best = [nx, ny];
      }
    }
    return best;
  }
  stepMino(s2, m2) {
    const M = CONFIG.dungeon.minotaur;
    const t2 = this.tick;
    if (m2.state === "TELEGRAPHING") {
      if (t2 < m2.impact) return;
      this.w.stats.telegraphs++;
      if (m2.atk.some(([x, y]) => x === s2.hx && y === s2.hy) && !(s2.inv !== void 0 && t2 < s2.inv)) {
        const raw = Math.max(
          1,
          Math.floor(M.damage * (1e3 - Math.min(800, this.w.gear.minoGuard)) / 1e3)
        );
        this.hurt(raw, "physical", "Minotauro");
        if (!this.site) return;
      } else this.w.stats.avoided++;
      m2.atk = [];
      m2.state = "RECOVERING";
      m2.next = t2 + M.recover;
      return;
    }
    if (t2 < m2.next) return;
    const dist2 = Math.abs(m2.x - s2.hx) + Math.abs(m2.y - s2.hy);
    const sees = (!(m2.home && m2.state === "PATROLLING") || dist2 <= M.patrolSight) && minoSees(s2, m2.x, m2.y, s2.hx, s2.hy);
    if (m2.state === "RECOVERING") {
      m2.state = sees ? "CHASING" : "INVESTIGATING";
      if (!sees && m2.home) m2.lost = t2;
      m2.next = t2 + 5;
      return;
    }
    if (sees) {
      m2.tx = s2.hx;
      m2.ty = s2.hy;
      m2.lost = 0;
      if (m2.state === "PATROLLING") {
        m2.state = "ALERT";
        m2.next = t2 + 20;
        return;
      }
      if (m2.state === "ALERT" || m2.home && m2.state === "INVESTIGATING") m2.state = "CHASING";
      if (dist2 <= 1) {
        const dx = Math.sign(s2.hx - m2.x);
        const dy = Math.sign(s2.hy - m2.y);
        m2.atk = [
          [s2.hx, s2.hy],
          [s2.hx + dx, s2.hy + dy]
        ].filter(([x, y]) => inb(s2, x, y) && terrAt(s2, x, y) !== "wall");
        m2.state = "TELEGRAPHING";
        m2.impact = t2 + M.windup;
        m2.next = m2.impact;
        this.w.emit({ type: "DUN", tick: t2, kind: "mino_windup", id: s2.id, x: m2.x, y: m2.y });
        return;
      }
    } else if (m2.state === "CHASING" || m2.state === "ALERT") {
      m2.state = "INVESTIGATING";
      m2.lost = t2;
    }
    if (m2.state === "INVESTIGATING" && (m2.x === m2.tx && m2.y === m2.ty || t2 - m2.lost > M.forget)) {
      m2.state = "PATROLLING";
      [m2.tx, m2.ty] = m2.home ?? [m2.x, m2.y];
    }
    if (m2.state === "PATROLLING" && m2.x === m2.tx && m2.y === m2.ty) {
      const cells = this.patrolTargets(s2, m2);
      if (cells.length) {
        const rr = (Math.imul(s2.rng ^ t2 + 1, 2654435761) >>> 0) % cells.length;
        s2.rng = Math.imul(s2.rng, 1664525) + 1013904223 >>> 0;
        const k = cells[rr];
        m2.tx = k % s2.w;
        m2.ty = k / s2.w | 0;
      }
    }
    const nxt = this.path1(s2, m2, m2.tx, m2.ty);
    const step2 = m2.home && (m2.state !== "CHASING" || dist2 > M.patrolSight) ? M.searchStep : M.step;
    if (nxt) {
      m2.x = nxt[0];
      m2.y = nxt[1];
      const tc = terrAt(s2, m2.x, m2.y);
      m2.next = t2 + Math.max(1, Math.round(step2 * CONFIG.dungeon.terrainCost[tc] / 1e3));
    } else {
      m2.next = t2 + step2;
      if (m2.state === "PATROLLING") {
        m2.tx = m2.x;
        m2.ty = m2.y;
      }
    }
  }
  patrolTargets(s2, m2) {
    if (m2.home) {
      const [x, y] = m2.home;
      if (x !== m2.x || y !== m2.y) return [y * s2.w + x];
      return minoPatrolCells(s2, m2.home).slice(1).map(([nx, ny]) => ny * s2.w + nx);
    }
    const d = bfs(s2, [m2.x, m2.y]);
    const cells = [];
    for (let i = 0; i < d.length; i++) if (d[i] > 2 && d[i] < 16) cells.push(i);
    return cells;
  }
  // ---------- sensores / projeção ----------
  /** Estado observável de um objeto: atual se visível, histórico caso contrário. */
  info(o) {
    const s2 = this.site;
    const vis = this.visSet.has(o.y * s2.w + o.x);
    const st = vis ? o.s : s2.seen[o.id] ?? o.s;
    const base = { kind: OBJ_LABEL[o.kind], x: o.x, y: o.y, visible: vis };
    switch (o.kind) {
      case "door":
        base["open"] = st === 1;
        base["locked"] = (o.p["lock"] ?? 0) > 0 && st !== 1;
        base["color"] = o.p["lock"] ?? 0;
        base["one_way"] = o.p["one"] === 1;
        break;
      case "key":
        base["color"] = o.p["color"] ?? 1;
        base["taken"] = st === 1;
        break;
      case "plate":
        base["pressed"] = st === 1;
        break;
      case "portal": {
        base["active"] = st === 0;
        base["one_way"] = o.p["one"] === 1;
        const to = o.l?.[0] !== void 0 ? objById(s2, o.l[0]) : void 0;
        base["destination"] = to && this.isDiscovered(to.x, to.y) ? [to.x, to.y] : null;
        base["cost"] = o.p["cost"] ?? CONFIG.dungeon.portalCost;
        break;
      }
      case "trap":
        base["trap"] = o.sub ?? "";
        base["disarmed"] = o.p["off"] === 1;
        if (vis && o.sub !== "crumble") {
          base["period"] = o.p["period"] ?? 0;
          base["cells"] = trapCells(s2, o);
        }
        if (o.sub === "crumble") base["broken"] = st === 2;
        break;
      case "rune":
        base["glyph"] = o.p["glyph"] ?? 0;
        base["active"] = st === 1;
        break;
      case "mirror":
        base["angle"] = st;
        base["orientation"] = st === 0 ? "/" : "\\";
        break;
      case "emitter":
        base["direction"] = DIR_NAMES[o.p["dir"] ?? 0];
        break;
      case "receiver":
        base["lit"] = st === 1;
        break;
      case "chest":
        base["type"] = o.sub ?? "chest";
        base["opened"] = st === 1;
        break;
      case "gate":
        base["open"] = vis ? o.sub === "timed" ? passable(s2, o.x, o.y, this.tick) : st === 1 : o.sub === "timed" ? null : st === 1;
        base["timed"] = o.sub === "timed";
        if (vis && o.sub === "timed") {
          base["period"] = o.p["period"] ?? 0;
          base["open_for"] = o.p["open"] ?? 0;
        }
        break;
      default:
        break;
    }
    return base;
  }
  /** Objetos de células descobertas (ids), sem entrada/saída e sem armadilhas (que têm sensores próprios). */
  objectIds(kinds) {
    const s2 = this.site;
    if (!s2) return [];
    return s2.objs.filter((o) => s2.disc[o.y * s2.w + o.x] === "1" && (kinds ? kinds(o) : true)).map((o) => o.id);
  }
  known(id) {
    const s2 = this.site;
    const o = s2 ? objById(s2, id) : void 0;
    return o && s2 && s2.disc[o.y * s2.w + o.x] === "1" ? o : null;
  }
  trapState(o) {
    if (!this.visSet.has(o.y * this.site.w + o.x) && !this.trapSeenArea(o)) return null;
    return trapPhase(o, this.tick);
  }
  trapSeenArea(o) {
    const s2 = this.site;
    return trapCells(s2, o).some(([x, y]) => this.visSet.has(y * s2.w + x));
  }
  exitPos() {
    const s2 = this.site;
    if (!s2) return null;
    return s2.disc[s2.exit[1] * s2.w + s2.exit[0]] === "1" ? [...s2.exit] : null;
  }
  enemyInfo() {
    const m2 = this.site?.mino;
    if (!m2 || m2.state === "DEFEATED" || !this.minoVisible()) return null;
    return { x: m2.x, y: m2.y, hp: m2.hp, max_hp: m2.maxHp, state: m2.state };
  }
};

// packages/engine/src/upgrades.ts
var UPGRADES = [
  {
    id: "energy_storage",
    name: "Armazenamento arcano",
    description: "Aumenta a capacidade de energia arcana.",
    requires: "energy_control",
    max: 10,
    base: { coins: 100, crystals: 5 },
    factor: 1.6,
    effect: "+100 de capacidade por n\xEDvel (base 200)"
  },
  {
    id: "energy_efficiency",
    name: "Efici\xEAncia arcana",
    description: "Reduz o consumo de energia das a\xE7\xF5es energizadas.",
    requires: "energy_control",
    max: 5,
    base: { coins: 150, runes: 2 },
    factor: 1.8,
    effect: "\u22128% de consumo por n\xEDvel (m\xEDnimo 60% do consumo base)"
  },
  {
    id: "action_speed",
    name: "Velocidade de a\xE7\xF5es",
    description: "A\xE7\xF5es energizadas ficam ainda mais r\xE1pidas.",
    requires: "energy_control",
    max: 5,
    base: { coins: 200, cores: 2 },
    factor: 1.8,
    effect: "\xD70,92 na dura\xE7\xE3o energizada por n\xEDvel (m\xEDnimo 30% da dura\xE7\xE3o normal, nunca menos de 1 tick)"
  },
  {
    id: "holy_reservoir",
    name: "Reservat\xF3rio sagrado",
    description: "Aumenta a capacidade de \xE1gua sagrada.",
    requires: "holy_spring",
    max: 8,
    base: { coins: 120, crystals: 4 },
    factor: 1.5,
    effect: "+50 de capacidade por n\xEDvel (base 100)"
  },
  {
    id: "holy_fountain",
    name: "Fonte sagrada",
    description: "Acelera a gera\xE7\xE3o passiva de \xE1gua sagrada.",
    requires: "holy_spring",
    max: 6,
    base: { coins: 150, crystals: 6 },
    factor: 1.7,
    effect: "\u221212% no intervalo entre unidades por n\xEDvel (m\xEDnimo 40 ticks)"
  }
];
var upgradeDef = (id) => UPGRADES.find((u) => u.id === id);
function upgradeCost(def, level) {
  const out2 = {};
  for (const [k, v] of Object.entries(def.base)) if (v) out2[k] = Math.ceil(v * Math.pow(def.factor, level));
  return out2;
}

// packages/engine/src/economy.ts
var BUCKET_TICKS = 600;
var BUCKETS = 60;
var WINDOW_TICKS = { minute: 6e3, five: 3e4 };
var zero = () => Object.fromEntries(RESOURCE_IDS.map((k) => [k, 0]));
var createLedger = (start = 0) => ({
  start,
  produced: zero(),
  consumed: zero(),
  wasted: zero(),
  ring: {
    ids: Array.from({ length: BUCKETS }, () => -1),
    v: Object.fromEntries(
      RESOURCE_IDS.map((k) => [k, Array.from({ length: BUCKETS * 3 }, () => 0)])
    )
  }
});
var createEconomy = (tick2 = 0) => ({
  caps: { energy: 200, water: 100 },
  ledger: createLedger(tick2),
  energyMode: "off",
  energyReserve: 0,
  energyFrac: 0,
  energyActive: false,
  waterProgress: 0,
  corruption: 0,
  upgrades: {}
});
function record(l, tick2, kind, id, n) {
  if (n <= 0) return;
  const b = Math.floor(tick2 / BUCKET_TICKS);
  const slot = b % BUCKETS;
  if (l.ring.ids[slot] !== b) {
    l.ring.ids[slot] = b;
    for (const k of RESOURCE_IDS) for (let j = 0; j < 3; j++) l.ring.v[k][slot * 3 + j] = 0;
  }
  l.ring.v[id][slot * 3 + kind] += n;
  (kind === 0 ? l.produced : kind === 1 ? l.consumed : l.wasted)[id] += n;
}
function windowStat(l, tick2, id, windowTicks) {
  const nowB = Math.floor(tick2 / BUCKET_TICKS);
  const from = Math.max(
    nowB - Math.floor(windowTicks / BUCKET_TICKS) + 1,
    Math.floor(l.start / BUCKET_TICKS)
  );
  const out2 = { produced: 0, consumed: 0, wasted: 0, observed: 0 };
  for (let b = from; b <= nowB; b++) {
    const slot = b % BUCKETS;
    if (l.ring.ids[slot] !== b) continue;
    out2.produced += l.ring.v[id][slot * 3];
    out2.consumed += l.ring.v[id][slot * 3 + 1];
    out2.wasted += l.ring.v[id][slot * 3 + 2];
  }
  out2.observed = Math.max(0, Math.min(windowTicks, tick2 - l.start));
  return out2;
}
var validAmount = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 1e9;
var validCost = (c2) => Object.values(c2).every((v) => v === void 0 || validAmount(v));

// packages/engine/src/guildServices.ts
var GUILD_LIMITS = { messages: 256, inbox: 32, records: 128, keys: 64, wait: 1e4 };
function validPayload(value) {
  let budget = 256;
  const visit = (v, depth) => {
    if (--budget < 0 || depth > 6) return false;
    if (v === null || typeof v === "boolean") return true;
    if (typeof v === "number") return Number.isFinite(v);
    if (typeof v === "string") return v.length <= 256;
    if (!v || typeof v !== "object") return false;
    const p = v;
    if (p.kind === "float") return typeof p.value === "number" && Number.isFinite(p.value);
    if (!Array.isArray(p.items) || p.items.length > 64) return false;
    if (p.kind === "list" || p.kind === "tuple") return p.items.every((x) => visit(x, depth + 1));
    return p.kind === "dict" && p.items.every(
      (pair) => Array.isArray(pair) && pair.length === 2 && typeof pair[0] === "string" && pair[0].length <= 64 && visit(pair[1], depth + 1)
    );
  };
  return visit(value, 0);
}
var same = (a, b) => a.actor === b.actor && a.run === b.run;
var live = (r, tick2) => r.remaining > 0 && r.expires > tick2 && (r.state === "ACTIVE" || r.state === "PARTIALLY_CONSUMED");
var GuildServices = class {
  constructor(world) {
    this.world = world;
  }
  world;
  get state() {
    return this.world.state.guild?.services;
  }
  get tick() {
    return this.world.state.tick;
  }
  get owner() {
    return { actor: this.world.adventurerId, run: this.world.executionId };
  }
  changed() {
    if (this.state) this.state.rev++;
  }
  announce(category, text) {
    this.world.emit({ type: "GUILD_ACTIVITY", tick: this.tick, category, text });
  }
  reserved(resource, ignoreOwn = false) {
    const reservations = this.state?.reservations;
    if (!reservations?.length) return 0;
    const owner = this.owner;
    let n = 0;
    for (const r of reservations) {
      if (r.resource === resource && live(r, this.tick) && (!ignoreOwn || !same(r, owner))) n += r.remaining;
    }
    return n;
  }
  reserve(resource, amount, ttl) {
    const s2 = this.state;
    if (!s2 || amount > this.world.stock(resource) - this.reserved(resource)) return null;
    if (s2.reservations.length >= GUILD_LIMITS.records) {
      const old = s2.reservations.findIndex((r) => !live(r, this.tick));
      if (old < 0) return null;
      s2.reservations.splice(old, 1);
    }
    const id = s2.next++;
    s2.reservations.push({
      ...this.owner,
      id,
      resource,
      amount,
      remaining: amount,
      created: this.tick,
      expires: this.tick + ttl,
      state: "ACTIVE"
    });
    this.changed();
    this.world.guildObjective("guild_reserved");
    return id;
  }
  reservation(id) {
    return this.state?.reservations.find((r) => r.id === id && same(r, this.owner));
  }
  release(id) {
    const r = this.reservation(id);
    if (!r || !live(r, this.tick)) return false;
    r.state = "RELEASED";
    this.changed();
    if (this.world.state.base) this.world.base.wake();
    return true;
  }
  consume(resource, amount) {
    const owner = this.owner;
    for (const r of this.state?.reservations ?? []) {
      if (r.resource !== resource || !live(r, this.tick) || !same(r, owner)) continue;
      const used = Math.min(amount, r.remaining);
      if (!used) break;
      amount -= used;
      r.remaining -= used;
      r.state = r.remaining ? "PARTIALLY_CONSUMED" : "CONSUMED";
      this.changed();
    }
  }
  send(to, value) {
    const s2 = this.state;
    const g2 = this.world.state.guild;
    if (!s2 || !g2 || !to.length || s2.messages.length + to.length > GUILD_LIMITS.messages || !to.every(
      (id) => (id === 1 || g2.members[id - 2]?.id === id) && s2.messages.filter((m2) => m2.to === id).length < GUILD_LIMITS.inbox
    ))
      return false;
    for (const id of to)
      s2.messages.push({
        id: s2.next++,
        from: this.owner.actor,
        to: id,
        sent: this.tick,
        at: this.tick + 1,
        value: structuredClone(value)
      });
    this.changed();
    if (to.some((id) => id !== this.owner.actor)) this.world.guildObjective("guild_send");
    this.announce("mensagens", `Mensagem enviada para ${to.map((id) => `#${id}`).join(", ")}.`);
    return true;
  }
  hasMessage(actor) {
    return !!this.state?.messages.some((m2) => m2.to === actor && m2.at <= this.tick);
  }
  receive(actor) {
    const messages = this.state?.messages;
    const at2 = messages?.findIndex((m2) => m2.to === actor && m2.at <= this.tick) ?? -1;
    if (!messages || at2 < 0) return void 0;
    this.changed();
    const message = messages.splice(at2, 1)[0];
    if (message.from !== actor) this.world.guildObjective("guild_receive");
    this.announce("mensagens", `Mensagem #${message.id} recebida de #${message.from}.`);
    return message;
  }
  read(key2) {
    return this.state?.memory.find((record2) => record2.key === key2)?.value;
  }
  write(key2, value) {
    const s2 = this.state;
    if (!s2) return false;
    const record2 = s2.memory.find((entry) => entry.key === key2);
    if (!record2 && s2.memory.length >= GUILD_LIMITS.keys) return false;
    this.changed();
    if (record2) Object.assign(record2, { value: structuredClone(value), rev: s2.rev });
    else s2.memory.push({ key: key2, value: structuredClone(value), rev: s2.rev });
    return true;
  }
  add(key2, delta) {
    const old = this.read(key2) ?? 0;
    if (typeof old !== "number" || !Number.isSafeInteger(old + delta)) return null;
    if (!this.write(key2, old + delta)) return null;
    this.world.guildObjective("guild_atomic");
    return old + delta;
  }
  queueLock(key2, capacity, timeout) {
    const s2 = this.state;
    if (!s2) return void 0;
    const owner = this.owner;
    let lock2 = s2.locks.find((entry2) => entry2.key === key2);
    if (!lock2) {
      if (s2.locks.length >= GUILD_LIMITS.keys) return void 0;
      lock2 = { key: key2, capacity, owners: [], waiting: [] };
      s2.locks.push(lock2);
    }
    if (lock2.capacity !== capacity || lock2.owners.some((o) => same(o, owner))) return void 0;
    const ticket = { ...owner, id: s2.next++, expires: this.tick + timeout };
    const entry = lock2;
    entry.waiting.push(ticket);
    this.changed();
    const ready = () => entry.waiting[0] === ticket && entry.owners.length < entry.capacity;
    return {
      ready,
      finish: () => {
        const i = entry.waiting.indexOf(ticket);
        if (i < 0) return false;
        const granted = ready() && this.tick <= ticket.expires;
        entry.waiting.splice(i, 1);
        if (granted) {
          entry.owners.push({ ...owner, acquired: this.tick });
          this.world.guildObjective(key2.startsWith("L:") ? "guild_lock" : "guild_semaphore");
        }
        this.announce(
          "sincroniza\xE7\xE3o",
          granted ? `Permiss\xE3o adquirida: ${key2.slice(2)}.` : `Prazo de espera atingido: ${key2.slice(2)}.`
        );
        this.changed();
        return granted;
      }
    };
  }
  unlock(key2) {
    const lock2 = this.state?.locks.find((entry) => entry.key === key2);
    const i = lock2?.owners.findIndex((o) => same(o, this.owner)) ?? -1;
    if (!lock2 || i < 0) return false;
    lock2.owners.splice(i, 1);
    this.changed();
    this.announce("sincroniza\xE7\xE3o", `Permiss\xE3o liberada: ${key2.slice(2)}.`);
    return true;
  }
  reserveTile(x, y, timeout) {
    const s2 = this.state;
    if (!s2 || !this.world.cellAt(x, y) || this.world.state.dun.active || this.world.state.enc?.active || this.world.state.training.active)
      return false;
    const tiles = s2.tiles ??= [];
    if (tiles.length >= 64 || tiles.some((p) => p.x === x && p.y === y && p.until > this.tick)) return false;
    tiles.push({ ...this.owner, x, y, until: this.tick + timeout });
    this.changed();
    return true;
  }
  releaseTile(x, y) {
    const tiles = this.state?.tiles;
    const i = tiles?.findIndex((p) => p.x === x && p.y === y && same(p, this.owner)) ?? -1;
    if (!tiles || i < 0) return false;
    tiles.splice(i, 1);
    this.changed();
    return true;
  }
  tileBusy(x, y) {
    return !!this.state?.tiles?.some(
      (p) => p.x === x && p.y === y && p.until > this.tick && !same(p, this.owner)
    );
  }
  deadlockedActors() {
    const edges = /* @__PURE__ */ new Map();
    for (const lock2 of this.state?.locks ?? []) {
      for (const waiting of lock2.waiting) {
        const set = edges.get(waiting.actor) ?? /* @__PURE__ */ new Set();
        for (const owner of lock2.owners) set.add(owner.actor);
        edges.set(waiting.actor, set);
      }
    }
    return [...edges.keys()].filter((actor) => {
      const queue = [...edges.get(actor) ?? []];
      const seen = /* @__PURE__ */ new Set();
      for (let i = 0; i < queue.length; i++) {
        const id = queue[i];
        if (id === actor) return true;
        if (seen.has(id)) continue;
        seen.add(id);
        queue.push(...edges.get(id) ?? []);
      }
      return false;
    }).sort((a, b) => a - b);
  }
  enqueue(queue, value) {
    const s2 = this.state;
    if (!s2) return null;
    if (s2.tasks.length >= GUILD_LIMITS.records) {
      const old = s2.tasks.findIndex((t2) => t2.status === "COMPLETED" || t2.status === "FAILED");
      if (old < 0) return null;
      s2.tasks.splice(old, 1);
    }
    const id = s2.next++;
    s2.tasks.push({
      id,
      queue,
      creator: this.owner.actor,
      value: structuredClone(value),
      created: this.tick,
      status: "PENDING",
      owner: null,
      until: 0,
      attempts: 0
    });
    this.changed();
    return id;
  }
  claim(queue) {
    const task = this.state?.tasks.find(
      (t2) => t2.queue === queue && (t2.status === "PENDING" || t2.status === "RETRYABLE")
    );
    if (!task) return void 0;
    task.owner = this.owner;
    task.status = "CLAIMED";
    task.until = this.tick + 1e3;
    task.attempts++;
    this.changed();
    return task;
  }
  resolveTask(id, complete) {
    const task = this.state?.tasks.find((t2) => t2.id === id);
    if (!task?.owner || !same(task.owner, this.owner) || task.until <= this.tick) return false;
    this.releaseTask(task, complete);
    if (complete) {
      this.world.guildObjective("guild_task");
      if (task.attempts > 1) this.world.guildObjective("guild_retry");
    }
    return true;
  }
  releaseTask(task, complete) {
    task.owner = null;
    task.until = 0;
    task.status = complete ? "COMPLETED" : task.attempts < 3 ? "RETRYABLE" : "FAILED";
    this.changed();
  }
  expire() {
    for (const r of this.state?.reservations ?? []) {
      if (r.expires <= this.tick && (r.state === "ACTIVE" || r.state === "PARTIALLY_CONSUMED")) {
        r.state = "EXPIRED";
        this.changed();
        if (this.world.state.base) this.world.base.wake();
      }
    }
    for (const t2 of this.state?.tasks ?? []) if (t2.owner && t2.until <= this.tick) this.releaseTask(t2, false);
    for (const lock2 of this.state?.locks ?? []) {
      const count = lock2.waiting.length;
      lock2.waiting = lock2.waiting.filter((ticket) => ticket.expires >= this.tick);
      if (count !== lock2.waiting.length) this.changed();
    }
    const s2 = this.state;
    if (s2?.tiles?.some((p) => p.until <= this.tick)) {
      s2.tiles = s2.tiles.filter((p) => p.until > this.tick);
      this.changed();
    }
  }
  nextDue() {
    let n = Infinity;
    const s2 = this.state;
    if (!s2) return n;
    for (const m2 of s2.messages) if (m2.at > this.tick) n = Math.min(n, m2.at);
    for (const t2 of s2.tasks) if (t2.owner && t2.until > this.tick) n = Math.min(n, t2.until);
    for (const r of s2.reservations) if (live(r, this.tick)) n = Math.min(n, r.expires);
    for (const p of s2.tiles ?? []) if (p.until > this.tick) n = Math.min(n, p.until);
    return n;
  }
  end(owner, allRuns = false) {
    const s2 = this.state;
    if (!s2) return;
    const owns = (o) => allRuns ? o.actor === owner.actor : same(o, owner);
    for (const r of s2.reservations)
      if (owns(r) && live(r, this.tick)) {
        r.state = "RELEASED";
        this.changed();
        if (this.world.state.base) this.world.base.wake();
      }
    for (const lock2 of s2.locks) {
      const size = lock2.owners.length + lock2.waiting.length;
      lock2.owners = lock2.owners.filter((o) => !owns(o));
      lock2.waiting = lock2.waiting.filter((o) => !owns(o));
      if (size !== lock2.owners.length + lock2.waiting.length) this.changed();
    }
    for (const t2 of s2.tasks) if (t2.owner && owns(t2.owner)) this.releaseTask(t2, false);
    if (s2.tiles?.some(owns)) {
      s2.tiles = s2.tiles.filter((p) => !owns(p));
      this.changed();
    }
  }
};

// packages/engine/src/market.ts
var MARKET_GOODS = {
  jelly: { reference: 120, price: 3, restock: 18 },
  bones: { reference: 70, price: 6, restock: 9 },
  crystals: { reference: 40, price: 11, restock: 4 },
  water: { reference: 36, price: 6, restock: 3 }
};
var MARKET_IDS = Object.keys(MARKET_GOODS);
var TRADE_INTERVAL = 600;
var TRADE_BATCH = 30;
function newMarket(tick2) {
  return {
    stock: Object.fromEntries(
      MARKET_IDS.map((id) => [id, MARKET_GOODS[id].reference])
    ),
    due: tick2 + TRADE_INTERVAL,
    history: []
  };
}
function marketPrice(id, stock, side) {
  const { reference, price } = MARKET_GOODS[id];
  const scarcity = Math.max(0, Math.min(1, (reference - stock) / reference));
  return side === "buy" ? Math.ceil(price * (1 + 0.7 * scarcity)) : Math.max(1, Math.floor(price * (0.38 + 0.32 * scarcity)));
}

// packages/engine/src/base.ts
var blank2 = () => ({
  size: BASE_SIZES[0],
  nextId: 1,
  revision: 0,
  facilities: [],
  materials: {}
});
var BaseSystem = class {
  constructor(world) {
    this.world = world;
  }
  world;
  cachedDue;
  get state() {
    return this.world.state.base;
  }
  get size() {
    return this.state?.size ?? BASE_SIZES[0];
  }
  get tick() {
    return this.world.state.tick;
  }
  facility(id) {
    return this.state?.facilities.find((site) => site.id === id);
  }
  available(type) {
    return this.state?.facilities.find((site) => site.type === type && !site.due && !site.paused);
  }
  update(kind, id) {
    this.cachedDue = void 0;
    if (this.state) this.state.revision++;
    this.world.emit({ type: "BASE_CHANGED", tick: this.tick, kind, ...id === void 0 ? {} : { id } });
  }
  fits(type, x, y, rotated, ignore) {
    const [wide, high] = footprint(type, rotated);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + wide > this.size || y + high > this.size)
      return false;
    for (let row = y; row < y + high; row++)
      for (let column = x; column < x + wide; column++)
        if (baseTerrain(column, row) !== "stone") return false;
    return !(this.state?.facilities.some((site) => {
      if (site.id === ignore) return false;
      const [w, h] = footprint(site.type, site.rotated);
      return site.x < x + wide && x < site.x + w && site.y < y + high && y < site.y + h;
    }) ?? false);
  }
  material(id) {
    return this.state?.materials[id] ?? 0;
  }
  installedLevels(kind) {
    return this.state?.facilities.reduce((sum, site) => sum + (kind === site.type ? site.level : 0), 0) ?? 0;
  }
  materialCapacity(id) {
    const capacity = 24 + this.installedLevels("Warehouse") * 18;
    return Math.min(capacity, this.state?.materialLimits?.[id] ?? capacity);
  }
  setMaterialLimit(id, value) {
    const state = this.state;
    if (!state || !this.available("Warehouse") || !Number.isInteger(value) || value < 0 || value > 24 + this.installedLevels("Warehouse") * 18 || value < this.material(id))
      return false;
    (state.materialLimits ??= {})[id] = value;
    this.update("stock_limit");
    return true;
  }
  prioritize(id, priority) {
    const site = this.facility(id);
    if (!site || !Number.isInteger(priority) || Math.abs(priority) > 9) return false;
    site.priority = priority;
    this.wake();
    this.update("facility_priority", id);
    return true;
  }
  pause(id, paused) {
    const site = this.facility(id);
    if (!site || !site.level || site.paused === paused) return false;
    site.paused = paused;
    this.wake();
    this.update(paused ? "paused" : "resumed", id);
    return true;
  }
  energyReserve(value) {
    if (!this.state || !this.available("ArcaneTower") || !Number.isInteger(value) || value < 0 || value > this.world.capacity("energy"))
      return false;
    this.state.energyReserve = value;
    this.wake();
    this.update("energy_reserve");
    return true;
  }
  energyLimit(id, value) {
    const site = this.facility(id);
    if (!site || !Number.isInteger(value) || value < 0 || value > 1e3) return false;
    site.energyLimit = value;
    this.wake();
    this.update("energy_limit", id);
    return true;
  }
  energyDemand() {
    return this.jobs().reduce(
      (sum, job) => sum + (["QUEUED", "WAITING_RESOURCES", "WAITING_ENERGY"].includes(job.state) ? industryRecipe(job.recipe).energy * job.count : 0),
      0
    );
  }
  energySupply() {
    return Math.max(
      0,
      this.world.stock("energy") - this.world.guildServices.reserved("energy") - (this.state?.energyReserve ?? 0)
    );
  }
  service(id, type) {
    const site = this.facility(id);
    const w = this.world.state;
    if (site?.type !== type || !site.level || site.due || site.paused || w.dun.active || w.enc?.active || w.training.active || w.hero.hp <= 0)
      return void 0;
    if ((site.visits?.filter((until) => until > this.tick).length ?? 0) >= site.level) return void 0;
    return site;
  }
  visit(site, kind, ticks) {
    site.visits = [...site.visits?.filter((until) => until > this.tick) ?? [], this.tick + ticks];
    this.update(kind, site.id);
    return { ok: true, ticks };
  }
  research(id, technology) {
    const site = this.service(id, "Library");
    if (!site || !this.world.buy(technology).ok) return { ok: false, ticks: 1 };
    return this.visit(site, "research", 35);
  }
  train(id, enemy) {
    const site = this.service(id, "Academy");
    if (!site || this.world.trainingBlock(enemy) || !this.world.spend({ coins: 4 }))
      return { ok: false, ticks: 1 };
    const action = this.world.enterTraining(enemy);
    if (action.ok) this.world.baseObjective("base_training");
    return action.ok ? this.visit(site, "training", Math.max(35, action.ticks)) : action;
  }
  recover(id) {
    const site = this.service(id, "Sanctuary");
    const w = this.world;
    if (!site || !w.has("rest") || !w.spend({ coins: 4, water: 1 })) return { ok: false, ticks: 1 };
    const action = w.rest();
    w.heal(12 * site.level);
    w.restoreMana(8 * site.level);
    return this.visit(site, "recovery", Math.max(100, action.ticks));
  }
  prepareExpedition(id, kind, supplies) {
    const site = this.service(id, "ExpeditionHall");
    const w = this.world;
    if (!site || !w.guildServices.state || !["crypt", "crystal", "maze"].includes(kind) && !w.has(encounterDef(kind)?.tech ?? ""))
      return null;
    const task = w.guildServices.enqueue("expedi\xE7\xF5es", {
      kind: "dict",
      items: [
        ["destino", kind],
        ["po\xE7\xF5es", supplies]
      ]
    });
    if (task !== null) {
      this.visit(site, "expedition_plan", 25);
      w.baseObjective("base_expedition");
    }
    return task;
  }
  travel(id, kind, target) {
    const site = this.service(id, "Portal");
    const w = this.world;
    if (!site) return { ok: false, ticks: 1 };
    const result = kind === "dungeon" ? w.dunSys.enter(target) : w.encSys.enter(target);
    return result.ok ? this.visit(site, "portal", Math.max(1, result.ticks - site.level * 2)) : result;
  }
  equipment(id, uid, task, enchant) {
    const site = this.service(id, task === "enchant" ? "RuneWorkshop" : "Blacksmith");
    if (!site) return { ok: false, ticks: 1 };
    const w = this.world;
    const result = task === "upgrade" ? w.upgradeItem(uid) : task === "recycle" ? w.recycleItem(uid) : w.enchantItem(uid, enchant ?? "");
    return result.ok ? this.visit(site, task, Math.max(1, Math.ceil(result.ticks / (1 + site.level * 0.1)))) : result;
  }
  budget(name, limit) {
    const state = this.state;
    if (!state || !this.available("Treasury") || name.length < 1 || name.length > 32 || !Number.isSafeInteger(limit) || limit < 0 || limit > this.world.stock("coins"))
      return false;
    const budgets = state.budgets ??= [];
    const existing = budgets.find((b) => b.name === name);
    if (existing) {
      if (existing.used > limit) return false;
      existing.limit = limit;
    } else if (budgets.length < 12) budgets.push({ name, limit, used: 0 });
    else return false;
    this.update("budget");
    return true;
  }
  quote(good, count, side) {
    const market = this.state?.market;
    if (this.world.state.endgame && (this.world.endgame.event?.type === "embargo" || this.world.endgame.hasRule("closed_market")))
      return null;
    if (!market || !this.available("Market") || !Number.isInteger(count) || count < 1 || count > TRADE_BATCH)
      return null;
    const stock = market.stock[good];
    const direction = side === "buy" ? -1 : 1;
    if (stock + direction * count < 0 || stock + direction * count > MARKET_GOODS[good].reference * 2)
      return null;
    let total = 0;
    for (let i = 0; i < count; i++) total += marketPrice(good, stock + direction * i, side);
    if (this.world.endgame.event?.type === "trade_shift")
      total = side === "sell" ? Math.floor(total * 3 / 4) : Math.ceil(total * 5 / 4);
    return total;
  }
  trade(good, count, side, limit, budget) {
    const state = this.state;
    const quote2 = this.quote(good, count, side);
    const w = this.world;
    if (!state?.market || quote2 === null || !Number.isSafeInteger(limit) || limit < 0) return null;
    if (side === "buy") {
      const b = budget === void 0 ? void 0 : state.budgets?.find((entry) => entry.name === budget);
      if (quote2 > limit || w.stock(good) + count > w.capacity(good) || budget !== void 0 && (!this.available("Treasury") || !b || b.used + quote2 > b.limit) || !w.spend({ coins: quote2 }))
        return null;
      w.deposit(good, count);
      if (b) b.used += quote2;
      state.market.stock[good] -= count;
    } else {
      if (quote2 < limit || !w.spend({ [good]: count })) return null;
      w.deposit("coins", quote2);
      state.market.stock[good] += count;
    }
    const { market } = state;
    if (market.due <= this.tick) market.due = this.tick + TRADE_INTERVAL;
    if (market.history.length >= BASE_LIMITS.history) market.history.shift();
    market.history.push({
      tick: this.tick,
      actor: w.adventurerId,
      resource: good,
      count,
      coins: quote2,
      side
    });
    w.baseObjective(side === "buy" ? "base_market_buy" : "base_market_sell");
    this.update("trade");
    return quote2;
  }
  jobs(id) {
    const records = this.state?.jobs ?? [];
    return id === void 0 ? records : records.filter((job) => job.site === id);
  }
  job(id) {
    return this.jobs().find((job) => job.id === id);
  }
  wake() {
    const state = this.state;
    if (!state?.jobs?.some((job) => job.state === "QUEUED" || job.state.startsWith("WAITING"))) return;
    state.reviewAt = Math.min(state.reviewAt ?? Infinity, this.tick + 1);
    this.cachedDue = void 0;
  }
  queueCapacity(site) {
    return (facilityDef(site.type)?.capacity ?? 0) * 3 + (site.level - 1) * 2;
  }
  outputCapacity(site) {
    return 4 + site.level * 2 + this.installedLevels("Warehouse") * 4;
  }
  terminal(job) {
    return job.state === "CANCELLED" || job.state === "COMPLETED";
  }
  occupied(id) {
    return this.jobs(id).some((job) => !this.terminal(job));
  }
  canEnqueue(id, key2, count) {
    const site = this.facility(id);
    const r = industryRecipe(key2);
    return !!site && !site.due && site.level > 0 && !!r && r.facility === site.type && this.world.has(r.tech) && (!r.unlock || this.world.state.encMeta.recipes.includes(r.unlock)) && Number.isSafeInteger(count) && count > 0 && count <= Math.min(r.maxBatch, this.outputCapacity(site)) && this.jobs(id).filter((job) => !this.terminal(job)).length < this.queueCapacity(site) && (this.jobs().length < BASE_LIMITS.jobs || this.jobs().some((job) => this.terminal(job)));
  }
  enqueue(site, recipe, count, priority = 0) {
    if (!this.canEnqueue(site, recipe, count) || !Number.isInteger(priority) || Math.abs(priority) > 9)
      return null;
    const state = this.state;
    const jobs = state.jobs ??= [];
    if (jobs.length >= BASE_LIMITS.jobs)
      jobs.splice(
        jobs.findIndex((job) => this.terminal(job)),
        1
      );
    const id = state.nextId++;
    jobs.push({
      id,
      site,
      recipe,
      count,
      actor: this.world.adventurerId,
      priority,
      state: "QUEUED",
      created: this.tick,
      started: null,
      due: null
    });
    this.wake();
    this.update("enqueued", id);
    return id;
  }
  owns(job) {
    return job.actor === this.world.adventurerId;
  }
  prioritizeJob(id, priority) {
    const job = this.job(id);
    if (!job || !this.owns(job) || !Number.isInteger(priority) || Math.abs(priority) > 9 || !["QUEUED", "WAITING_RESOURCES", "WAITING_ENERGY"].includes(job.state))
      return false;
    job.priority = priority;
    this.wake();
    this.update("job_priority", id);
    return true;
  }
  cancel(id) {
    const job = this.job(id);
    if (!job || !this.owns(job) || this.terminal(job) || job.state === "READY") return false;
    job.state = "CANCELLED";
    job.due = null;
    this.wake();
    this.update("cancelled", id);
    return true;
  }
  batchCost(recipe, count) {
    const extra = this.world.endgame.event?.type === "scarcity" ? 1.5 : 1;
    const cost = Object.fromEntries(
      Object.entries(recipe.cost).map(([key2, n]) => [key2, Math.ceil(n * count * extra)])
    );
    const material2 = Object.fromEntries(
      Object.entries(recipe.material ?? {}).map(([key2, n]) => [key2, n * count])
    );
    return [cost, material2];
  }
  claim(id) {
    const job = this.job(id);
    if (!job || job.state !== "READY") return false;
    const recipe = industryRecipe(job.recipe);
    const { out: out2 } = recipe;
    const w = this.world;
    const n = job.count;
    if (out2.kind === "gear") {
      if (!this.owns(job) || w.state.inv.items.length + n > MAX_ITEMS) return false;
      for (let i = 0; i < n; i++) w.grantItem(out2.def);
    } else if (out2.kind === "item") {
      if (!this.owns(job) || w.itemCount(out2.id) + n > itemDef(out2.id).cap) return false;
      w.state.bag = { ...w.state.bag, [out2.id]: w.itemCount(out2.id) + n };
    } else if (out2.kind === "resource") {
      const units = out2.units * n;
      if (w.stock(out2.id) + units > w.capacity(out2.id)) return false;
      w.deposit(out2.id, units);
    } else {
      const balance = this.material(out2.id) + out2.units * n;
      if (balance > this.materialCapacity(out2.id)) return false;
      this.state.materials[out2.id] = balance;
    }
    job.state = "COMPLETED";
    w.baseObjective("base_completed_work");
    if (n >= 5) w.baseObjective("base_batch_five");
    if (out2.kind === "gear") w.baseObjective("base_gear");
    if (out2.kind === "item") w.baseObjective("base_potions");
    if (out2.kind === "material") w.baseObjective("base_refined");
    if (job.recipe === "refined_crystal") w.baseObjective("base_three_stages");
    this.wake();
    this.update("collected", id);
    return true;
  }
  progress(job) {
    if (job.state === "READY" || job.state === "WAITING_OUTPUT" || job.state === "COMPLETED") return 100;
    if (job.state !== "RUNNING" || job.started === null || job.due === null) return 0;
    return Math.floor((this.tick - job.started) * 100 / (job.due - job.started));
  }
  canPay(cost, refined = {}) {
    return this.world.canAfford(cost) && Object.entries(refined).every(([id, count]) => this.material(id) >= count);
  }
  pay(cost, refined = {}) {
    if (!this.canPay(cost, refined) || !this.world.spend(cost)) return false;
    for (const [key2, count] of Object.entries(refined)) {
      const id = key2;
      this.state.materials[id] = this.material(id) - count;
    }
    return true;
  }
  buildBlock(type, x, y, rotated = false) {
    const def = facilityDef(type);
    if (!def || !this.world.has(def.tech) || !this.world.has("base_construction"))
      return "Conhecimento indispon\xEDvel";
    if (type !== "Headquarters" && !this.available("Headquarters"))
      return "Construa o Quartel-general primeiro";
    if (type === "Headquarters" && this.state?.facilities.some((site) => site.type === type))
      return "J\xE1 existe um Quartel-general";
    if ((this.state?.facilities.length ?? 0) >= BASE_LIMITS.facilities) return "Limite de instala\xE7\xF5es";
    if (!this.fits(type, x, y, rotated)) return "\xC1rea ocupada ou fora da base";
    if (!this.canPay(def.cost, def.refined)) return "Material insuficiente";
    return null;
  }
  build(type, x, y, rotated = false) {
    if (this.buildBlock(type, x, y, rotated)) return null;
    const def = facilityDef(type);
    if (!this.pay(def.cost, def.refined)) return null;
    const state = this.world.state.base ??= blank2();
    const id = state.nextId++;
    state.facilities.push({
      id,
      type,
      x,
      y,
      rotated,
      level: 0,
      started: this.tick,
      due: this.tick + def.ticks,
      paused: false,
      priority: 0
    });
    this.update("construction", id);
    return id;
  }
  upgradeCost(site) {
    const base = facilityDef(site.type).cost;
    return Object.fromEntries(
      Object.entries(base).map(([k, v]) => [k, Math.ceil(v * (0.6 + 0.3 * site.level))])
    );
  }
  canUpgrade(id) {
    const site = this.facility(id);
    return !!site && !site.due && !this.occupied(id) && site.level < facilityDef(site.type).maxLevel && this.canPay(this.upgradeCost(site), site.level >= 2 ? { gel: site.level } : {});
  }
  upgrade(id) {
    if (!this.canUpgrade(id)) return false;
    const site = this.facility(id);
    if (!this.pay(this.upgradeCost(site), site.level >= 2 ? { gel: site.level } : {})) return false;
    site.started = this.tick;
    site.due = this.tick + Math.ceil(facilityDef(site.type).ticks * 0.75);
    this.update("upgrade", id);
    return true;
  }
  move(id, x, y, rotated = false) {
    const site = this.facility(id);
    if (!site || site.due || this.occupied(id) || site.x === x && site.y === y && site.rotated === rotated || !this.fits(site.type, x, y, rotated, id) || !this.world.spend({ coins: 5 }))
      return false;
    Object.assign(site, { x, y, rotated });
    this.update("relocated", id);
    return true;
  }
  dismantle(id) {
    const state = this.state;
    const site = this.facility(id);
    if (!state || !site || site.due || this.occupied(id) || site.type === "Headquarters") return false;
    state.facilities = state.facilities.filter((item) => item !== site);
    const def = facilityDef(site.type);
    for (const [key2, count] of Object.entries(def.cost))
      if (RESOURCE_IDS.includes(key2))
        this.world.deposit(key2, Math.floor(count * 0.4));
    this.world.recomputeCaps();
    this.update("dismantled", id);
    return true;
  }
  expand() {
    const state = this.state;
    const headquarters = this.available("Headquarters");
    if (!state || !headquarters) return false;
    const position = BASE_SIZES.findIndex((size) => size === state.size);
    const next = BASE_SIZES[position + 1];
    if (!next || headquarters.level <= position || !this.pay({ coins: next * 14, jelly: next * 4 }, position ? { gel: position * 6 } : {}))
      return false;
    state.size = next;
    this.world.baseObjective("base_expanded");
    this.update("expanded");
    return true;
  }
  nextDue() {
    if (this.cachedDue !== void 0) return this.cachedDue;
    let due = this.state?.reviewAt ?? Infinity;
    for (const site of this.state?.facilities ?? []) {
      if (site.due) due = Math.min(due, site.due);
    }
    for (const job of this.jobs())
      if (job.state === "RUNNING" && job.due !== null) due = Math.min(due, job.due);
    const market = this.state?.market;
    if (market && this.available("Market") && MARKET_IDS.some((id) => market.stock[id] !== MARKET_GOODS[id].reference))
      due = Math.min(due, market.due);
    this.cachedDue = due;
    return due;
  }
  advance() {
    const state = this.state;
    if (!state) return;
    this.cachedDue = void 0;
    delete state.reviewAt;
    for (const site of state.facilities) {
      if (!site.due || site.due > this.tick) continue;
      site.due = 0;
      site.level++;
      this.world.baseObjective("base_first_building");
      if (site.type === "Warehouse" || site.type === "ArcaneTower") this.world.recomputeCaps();
      if (site.type === "Market") state.market ??= newMarket(this.tick);
      this.update("facility_ready", site.id);
    }
    for (const job of this.jobs()) {
      if (job.state === "RUNNING" && job.due !== null && job.due <= this.tick) {
        job.due = null;
        job.state = "WAITING_OUTPUT";
        job.blockedSince = this.tick;
      }
    }
    const sites = state.facilities.filter((site) => !site.due).sort((a, b) => b.priority - a.priority || a.id - b.id);
    for (const site of sites) this.processFacility(site);
    const market = state.market;
    if (market && this.available("Market") && market.due <= this.tick) {
      for (const id of MARKET_IDS) {
        const { reference, restock } = MARKET_GOODS[id];
        const difference = reference - market.stock[id];
        market.stock[id] += Math.sign(difference) * Math.min(restock, Math.abs(difference));
      }
      market.due = this.tick + TRADE_INTERVAL;
      this.update("restocked");
    }
  }
  processFacility(site) {
    const state = this.state;
    const jobs = this.jobs(site.id);
    let used = jobs.reduce((n, job) => n + (job.state === "READY" ? job.count : 0), 0);
    for (const job of jobs) {
      if (job.state !== "WAITING_OUTPUT" || used + job.count > this.outputCapacity(site)) continue;
      used += job.count;
      job.state = "READY";
      job.blockedTicks = this.tick - (job.blockedSince ?? this.tick);
      if (job.blockedTicks > 0) this.world.baseObjective("base_unblocked_output");
      this.update("output_ready", job.id);
    }
    if (site.paused) return;
    let active = jobs.filter((job) => job.state === "RUNNING" || job.state === "WAITING_OUTPUT").length;
    const slots = 1 + Math.floor((site.level - 1) / 2);
    const candidates = jobs.filter((job) => ["QUEUED", "WAITING_RESOURCES", "WAITING_ENERGY"].includes(job.state)).sort((a, b) => b.priority - a.priority || a.id - b.id);
    for (const job of candidates) {
      if (active >= slots) break;
      const r = industryRecipe(job.recipe);
      const [cost, material2] = this.batchCost(r, job.count);
      const energy = r.energy ? Math.max(1, Math.ceil(r.energy * job.count * (1 - (site.level - 1) * 0.07))) : 0;
      if (!this.canPay(cost, material2)) {
        this.setWaiting(job, "WAITING_RESOURCES");
        continue;
      }
      const total = { ...cost, energy: (cost.energy ?? 0) + energy };
      if (energy > (site.energyLimit ?? Infinity) || energy > this.energySupply() || !this.pay(total, material2)) {
        this.setWaiting(job, "WAITING_ENERGY");
        continue;
      }
      state.energyUsed = (state.energyUsed ?? 0) + energy;
      if (energy) this.world.baseObjective("base_energy_used");
      job.state = "RUNNING";
      job.started = this.tick;
      const slow = this.world.endgame.event?.type === "industrial_stop" ? 1.5 : 1;
      job.due = this.tick + Math.ceil(r.ticks * job.count * slow / (1 + (site.level - 1) * 0.18));
      active++;
      this.update("started", job.id);
    }
  }
  setWaiting(job, state) {
    if (job.state === state) return;
    job.state = state;
    this.update(state, job.id);
  }
};

// packages/engine/src/world.ts
var TRAINING_KINDS = ["Slime", "Skeleton", "CrystalElemental", "EnergyElemental"];
var isTrainingKind = (k) => TRAINING_KINDS.includes(k);
var trainingDef = (k) => CONFIG.training.enemies[k];
var DIRECTIONS = {
  North: { dx: 0, dy: 1 },
  East: { dx: 1, dy: 0 },
  South: { dx: 0, dy: -1 },
  West: { dx: -1, dy: 0 }
};
var DIR_LIST = ["North", "East", "South", "West"];
var NEVER = Number.MAX_SAFE_INTEGER;
var mod = (n, m2) => (n % m2 + m2) % m2;
var hasLoot = (l) => l.coins > 0 || l.jelly > 0 || l.bones > 0 || l.crystals > 0 || l.cores > 0 || l.energy > 0 || l.runes > 0 || l.water > 0 || l.catalyst > 0 || l.essence > 0;
var newCell = (variant, loot = emptyStock()) => ({
  alive: true,
  hp: CONFIG.slime.hp,
  respawnAt: 0,
  variant,
  loot,
  surface: "stone",
  mode: "slime",
  mon: null,
  bless: 0
});
function newTraining(seed) {
  return {
    active: false,
    kind: "Slime",
    present: false,
    enemyHp: 0,
    nextAttack: 0,
    spawnAt: 0,
    rng: nextRandom((seed ^ 2654435769) >>> 0)[1],
    kills: 0
  };
}
function createWorldState(seed) {
  const [variant, rng] = nextRandom(seed >>> 0);
  return {
    seed,
    rng,
    tick: 0,
    level: 1,
    xp: 0,
    coins: 0,
    jelly: 0,
    bones: 0,
    crystals: 0,
    cores: 0,
    energy: 0,
    runes: 0,
    water: 0,
    catalyst: 0,
    essence: 0,
    ancient: 0,
    eco: createEconomy(0),
    techs: ["attack"],
    introDone: false,
    w: 1,
    h: 1,
    x: 0,
    y: 0,
    cells: [newCell(variant)],
    objectives: [],
    nextId: 1,
    fusions: [],
    hero: newHero(1, 0),
    training: newTraining(seed),
    inv: newInventory(),
    skills: newSkills(),
    bag: {},
    enc: null,
    encMeta: newEncMeta(),
    dun: newDunState()
  };
}
var World = class _World {
  constructor(state) {
    this.state = state;
    this.recomputeEquipment(false);
    this.refreshRpg();
    for (const member of state.guild?.members ?? []) this.registerMember(member);
  }
  state;
  pending = [];
  techsRef = null;
  holyOn = false;
  /** estatísticas podem ter mudado desde a última avaliação de objetivos */
  objDirty = true;
  objEvals = 0;
  objSkipped = 0;
  openFor = null;
  open = [];
  fountainLvl = 0;
  waterInterval = CONFIG.holy.interval;
  /** Estatísticas da execução atual (a Session aponta para as dela). */
  stats = emptyStats();
  statsFor = 0;
  statsCache = null;
  mods = {};
  gearMods = {};
  extraMods = {};
  /** próximo tick com evento do RPG (ataque do inimigo, aparição, recuperação); Infinity = nenhum */
  rpgDue = Infinity;
  /** propriedades especiais somadas dos equipamentos (cache; recalculado ao equipar/desequipar) */
  gear = emptySpecial();
  prodBonus = 0;
  adventurerId = FIRST_ADVENTURER;
  executionId = 0;
  guildServices = new GuildServices(this);
  base = new BaseSystem(this);
  chal = new ChallengeSystem(this);
  endgame = new EndgameSystem(this);
  hostedEncounter = null;
  guestPosition = null;
  membersRuntime = /* @__PURE__ */ new Map();
  /** combate espacial e inteligência dos monstros (06) */
  encSys = new EncounterSystem(this);
  dunSys = new DungeonSystem(this);
  captureAdventurer() {
    return {
      dungeon: this.dunSys,
      stats: this.stats,
      dirty: this.objDirty,
      rpgObj: this.rpgObj,
      dunObj: this.dunObj,
      due: this.rpgDue,
      gear: this.gear,
      prodBonus: this.prodBonus,
      gearMods: this.gearMods,
      extraMods: this.extraMods,
      mods: this.mods,
      statsFor: this.statsFor,
      statsCache: this.statsCache,
      lastHitWeak: this.lastHitWeak
    };
  }
  restoreAdventurer(r) {
    this.dunSys = r.dungeon;
    this.stats = r.stats;
    this.objDirty = r.dirty;
    this.rpgObj = r.rpgObj;
    this.dunObj = r.dunObj;
    this.rpgDue = r.due;
    this.gear = r.gear;
    this.prodBonus = r.prodBonus;
    this.gearMods = r.gearMods;
    this.extraMods = r.extraMods;
    this.mods = r.mods;
    this.statsFor = r.statsFor;
    this.statsCache = r.statsCache;
    this.lastHitWeak = r.lastHitWeak;
  }
  swapAdventurerField(member, key2) {
    const active = this.state;
    const inactive = member;
    const old = active[key2];
    active[key2] = inactive[key2];
    inactive[key2] = old;
  }
  /** A fachada atende um aventureiro por chamada síncrona. Tick, células e estoque ficam no mesmo World. */
  asAdventurer(id, callback) {
    if (id === this.adventurerId) return callback();
    if (this.adventurerId !== FIRST_ADVENTURER) throw new Error("Troca aninhada de aventureiro.");
    const member = this.state.guild?.members[id - 2];
    const runtime = this.membersRuntime.get(id);
    if (!member || !runtime) throw new Error("Aventureiro desconhecido.");
    const primary = this.captureAdventurer();
    const eco = this.state.eco;
    const campaignDungeons = this.state.dun;
    const encounter = this.state.enc;
    const party = encounter?.active && member.team ? member.team : void 0;
    const mode = eco.energyMode;
    const reserve = eco.energyReserve;
    const energyActive = eco.energyActive;
    for (const key2 of ADVENTURER_FIELDS) this.swapAdventurerField(member, key2);
    this.adventurerId = id;
    this.hostedEncounter = encounter;
    if (encounter && party) {
      this.guestPosition = {
        x: encounter.hx,
        y: encounter.hy,
        invulnerableUntil: encounter.invulnUntil,
        lastTarget: encounter.lastTarget
      };
      [encounter.hx, encounter.hy, encounter.invulnUntil, encounter.lastTarget] = [
        party.x,
        party.y,
        party.invulnerableUntil,
        party.lastTarget
      ];
      this.state.enc = encounter;
    }
    this.state.dun.sites = campaignDungeons.sites;
    this.state.dun.mazeSeq = campaignDungeons.mazeSeq;
    eco.energyMode = member.energyMode ?? "off";
    eco.energyReserve = member.energyReserve ?? 0;
    eco.energyActive = false;
    this.restoreAdventurer(runtime);
    try {
      return callback();
    } finally {
      this.membersRuntime.set(id, this.captureAdventurer());
      member.energyMode = eco.energyMode;
      member.energyReserve = eco.energyReserve;
      eco.energyMode = mode;
      eco.energyReserve = reserve;
      eco.energyActive = energyActive;
      campaignDungeons.mazeSeq = this.state.dun.mazeSeq;
      this.state.dun.sites = {};
      this.state.dun.mazeSeq = 0;
      if (encounter && this.guestPosition) {
        if (encounter.active && this.state.enc === encounter && member.team) {
          member.team = {
            x: encounter.hx,
            y: encounter.hy,
            invulnerableUntil: encounter.invulnUntil,
            lastTarget: encounter.lastTarget
          };
        } else delete member.team;
        [encounter.hx, encounter.hy, encounter.invulnUntil, encounter.lastTarget] = [
          this.guestPosition.x,
          this.guestPosition.y,
          this.guestPosition.invulnerableUntil,
          this.guestPosition.lastTarget
        ];
        this.state.enc = null;
      }
      this.hostedEncounter = null;
      this.guestPosition = null;
      for (const key2 of ADVENTURER_FIELDS) this.swapAdventurerField(member, key2);
      this.adventurerId = FIRST_ADVENTURER;
      this.restoreAdventurer(primary);
      if (this.state.enc && !this.state.enc.active) {
        this.state.enc = null;
        this.refreshRpg();
      }
      this.endgame.flushDeferred();
    }
  }
  get isEncounterGuest() {
    return this.guestPosition !== null;
  }
  adventurerHealth(id) {
    if (id === this.adventurerId) return this.state.hero.hp;
    return this.state.guild?.members[(id === FIRST_ADVENTURER ? this.adventurerId : id) - 2]?.hero.hp;
  }
  joinPrimaryEncounter(id) {
    const s2 = this.state;
    const host = this.hostedEncounter;
    const members = s2.guild?.members;
    const member = members?.[this.adventurerId - 2];
    const fails = { ok: false, ticks: CONFIG.costs.invalid };
    if (id !== FIRST_ADVENTURER || this.chal.inside() || !host?.active || !members || !member || s2.enc?.active || s2.dun.active || s2.training.active || s2.hero.hp <= 0 || members.filter((other) => other.team).length >= this.endgame.teamLimit() - 1)
      return fails;
    const dirs = [...DIR_LIST].map((d) => DIRECTIONS[d]);
    const place = dirs.map(({ dx, dy }) => ({ x: host.hx + dx, y: host.hy + dy })).find(
      ({ x, y }) => x >= 0 && y >= 0 && x < host.w && y < host.h && !host.foes.some((foe) => foe.x === x && foe.y === y) && !members.some((other) => other.team?.x === x && other.team.y === y)
    );
    if (!place) return fails;
    member.team = { ...place, invulnerableUntil: 0, lastTarget: 0 };
    this.endgame.noteParticipant(member.id);
    this.guildObjective("guild_encounter");
    this.emit({ type: "GUILD_JOINED_ENCOUNTER", tick: s2.tick, contextId: `encounter:${host.id}` });
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  teamCell(x, y) {
    if (this.guestPosition?.x === x && this.guestPosition.y === y) return true;
    if (this.adventurerId !== FIRST_ADVENTURER && !this.isEncounterGuest) return false;
    return !!this.state.guild?.members.some(
      (member) => member.id !== this.adventurerId && member.team?.x === x && member.team.y === y
    );
  }
  encounterParty() {
    if (!this.state.enc?.active || this.adventurerId !== FIRST_ADVENTURER && !this.isEncounterGuest)
      return [];
    return [
      FIRST_ADVENTURER,
      ...this.state.guild?.members.flatMap((member) => member.team ? [member.id] : []) ?? []
    ];
  }
  encounterAlly(id) {
    if (id === this.adventurerId || !this.encounterParty().includes(id)) return null;
    const members = this.state.guild?.members;
    if (id === FIRST_ADVENTURER && this.guestPosition) {
      return { hp: this.adventurerHealth(id) ?? 0, x: this.guestPosition.x, y: this.guestPosition.y };
    }
    const member = members?.[id - 2];
    return member?.team ? { ...member.team, hp: member.hero.hp } : null;
  }
  clearEncounterParty() {
    if (this.adventurerId !== FIRST_ADVENTURER && !this.isEncounterGuest) return;
    for (const member of this.state.guild?.members ?? []) delete member.team;
  }
  hitEncounterGuests(cells, damage, type, source, poison) {
    if (this.adventurerId !== FIRST_ADVENTURER || !this.state.guild) return 0;
    let hit2 = 0;
    for (const member of this.state.guild.members) {
      const p = member.team;
      if (!p || p.invulnerableUntil > this.state.tick || !cells.some(([x, y]) => p.x === x && p.y === y))
        continue;
      this.asAdventurer(member.id, () => {
        hit2 += this.damageHero(damage, type, source);
        if (poison > 0 && this.state.hero.hp > 0) this.applyEffect("poisoned", poison, 500);
      });
    }
    return hit2;
  }
  dungeonOccupied(kind) {
    return !!this.state.guild?.members.some((member) => member.dun.active === kind);
  }
  registerMember(member) {
    this.membersRuntime.set(member.id, {
      dungeon: new DungeonSystem(this),
      stats: emptyStats(),
      dirty: true,
      rpgObj: false,
      dunObj: false,
      due: Infinity,
      gear: emptySpecial(),
      prodBonus: 0,
      gearMods: {},
      extraMods: {},
      mods: {},
      statsFor: 0,
      statsCache: null,
      lastHitWeak: false
    });
    this.asAdventurer(member.id, () => {
      this.recomputeEquipment(false);
      this.refreshRpg();
    });
  }
  /** Perfil inicial do recruta. A política de compra é aplicada pela guilda. */
  addAdventurer(id, name) {
    const guild = this.state.guild;
    if (!guild || id !== guild.members.length + 2 || id > MAX_ADVENTURERS)
      throw new Error("Identidade inv\xE1lida para o recruta.");
    const actor = {
      id,
      name,
      role: "",
      code: "",
      busyUntil: this.state.tick,
      x: 0,
      y: 0,
      level: 1,
      xp: 0,
      hero: newHero(1, this.state.tick),
      training: newTraining((this.state.seed ^ Math.imul(id, 7919)) >>> 0),
      inv: newInventory(),
      skills: newSkills(),
      bag: {},
      enc: null,
      dun: newDunState()
    };
    guild.members.push(actor);
    this.registerMember(actor);
    return actor;
  }
  static create(seed) {
    return new _World(createWorldState(seed));
  }
  get cell() {
    return this.state.cells[this.state.y * this.state.w + this.state.x];
  }
  cellAt(x, y) {
    const s2 = this.state;
    return x < 0 || y < 0 || x >= s2.w || y >= s2.h ? void 0 : s2.cells[y * s2.w + x];
  }
  /** Vizinho cardinal FÍSICO: não atravessa as bordas (diferente do movimento, que é circular). */
  neighbor(x, y, d) {
    const { dx, dy } = DIRECTIONS[d];
    const cell = this.cellAt(x + dx, y + dy);
    return cell ? { x: x + dx, y: y + dy, cell } : void 0;
  }
  neighbors(x, y) {
    return DIR_LIST.map((d) => this.neighbor(x, y, d)).filter((n) => !!n);
  }
  // ---------- aventureiro (vida, mana, atributos) ----------
  /** Atributos derivados (cache por nível; invalidar ao mudar equipamentos/efeitos). */
  derived() {
    const lvl = this.state.level;
    if (!this.statsCache || this.statsFor !== lvl) {
      this.statsCache = computeStats(lvl, this.mods);
      this.statsFor = lvl;
    }
    return this.statsCache;
  }
  stat(id) {
    return this.derived()[id];
  }
  // ---------- equipamentos ----------
  /** Recalcula atributos e propriedades especiais a partir do que está equipado. Única porta de entrada dos modificadores. */
  recomputeEquipment(live2 = true) {
    const { stats: mods, special: sp } = equipmentTotals(this.state.inv);
    this.gear = sp;
    this.prodBonus = Math.min(sp.prodDamage, CONFIG.gear.maxProdDamage);
    this.gearMods = mods;
    if (live2) this.applyMods();
    else this.combineMods();
  }
  combineMods() {
    const all = { ...this.gearMods };
    for (const [k, v] of Object.entries(this.extraMods)) all[k] = (all[k] ?? 0) + (v ?? 0);
    for (const e2 of this.state.skills.fx) {
      const key2 = e2.id === "fury" || e2.id === "strength_up" ? "attack" : e2.id === "defense_up" ? "defense" : null;
      if (key2) all[key2] = (all[key2] ?? 0) + e2.power;
    }
    this.mods = all;
    this.statsCache = null;
  }
  applyMods() {
    this.syncHero();
    this.combineMods();
    this.invalidateStats();
  }
  /** Dano na arena de produção: fixo (10) mais o bônus limitado de equipamentos de produção. */
  prodDamage() {
    return CONFIG.warrior.damage + this.prodBonus;
  }
  item(uid) {
    return this.state.inv.items.find((i) => i.uid === uid);
  }
  /** Concede uma instância nova (origem: fabricação ou migração). Devolve o uid, ou 0 se o limite técnico foi atingido. */
  grantItem(defId) {
    const inv = this.state.inv;
    if (!gearDef(defId) || inv.items.length >= MAX_ITEMS) return 0;
    const uid = inv.nextItem++;
    inv.items = [...inv.items, { uid, def: defId, level: 0, ench: [] }];
    return uid;
  }
  equipBlock(uid) {
    const s2 = this.state;
    if (!this.has("equipment")) return "locked";
    if (s2.hero.hp <= 0) return "down";
    const inst = this.item(uid);
    const d = inst && gearDef(inst.def);
    if (!inst || !d) return "unknown";
    if (s2.level < d.minLevel) return "level";
    if (SLOT_IDS.some((sl) => s2.inv.equipped[sl] === uid)) return "equipped";
    if (d.tech && !this.has(d.tech)) return "locked";
    if (d.slot === "offhand") {
      const w = s2.inv.equipped.weapon;
      const wd = w === void 0 ? void 0 : gearDef(this.item(w)?.def ?? "");
      if (wd?.twoHanded) return "two_handed";
    }
    if (d.twoHanded && s2.inv.equipped.offhand !== void 0) return "two_handed";
    return null;
  }
  /** Equipa; se o slot estava ocupado a peça antiga volta ao inventário (continua sendo a mesma instância). */
  equip(uid) {
    const why = this.equipBlock(uid);
    if (why) return { ok: false, ticks: CONFIG.costs.invalid, reason: why };
    const d = gearDef(this.item(uid).def);
    this.state.inv.equipped = { ...this.state.inv.equipped, [d.slot]: uid };
    this.recomputeEquipment();
    this.stats.equips++;
    this.rpgTouch();
    return { ok: true, ticks: CONFIG.gear.equipTicks };
  }
  unequip(slot) {
    const s2 = this.state;
    if (!this.has("equipment")) return { ok: false, ticks: CONFIG.costs.invalid, reason: "locked" };
    if (s2.hero.hp <= 0) return { ok: false, ticks: CONFIG.costs.invalid, reason: "down" };
    if (s2.inv.equipped[slot] === void 0)
      return { ok: false, ticks: CONFIG.costs.invalid, reason: "empty" };
    const { [slot]: _removed, ...rest } = s2.inv.equipped;
    void _removed;
    s2.inv.equipped = rest;
    this.recomputeEquipment();
    this.objDirty = true;
    return { ok: true, ticks: CONFIG.gear.equipTicks };
  }
  /** Bônus aditivos extras (efeitos temporários, testes) somados aos de equipamentos. */
  setStatMods(mods) {
    this.extraMods = { ...mods };
    this.applyMods();
  }
  /** Contabiliza a regeneração até o tick atual (idempotente). */
  syncHero() {
    syncHero(this.state.hero, this.state.tick, this.derived());
    return this.state.hero;
  }
  /** Muda atributos mantendo a regeneração consistente: contabiliza com os atributos ANTIGOS antes de trocar. */
  invalidateStats() {
    this.syncHero();
    this.statsCache = null;
    this.derived();
    const h = this.state.hero;
    h.hp = Math.min(h.hp, this.stat("maxHealth"));
    h.mana = Math.min(h.mana, this.stat("maxMana"));
  }
  health() {
    return this.syncHero().hp;
  }
  mana() {
    return this.syncHero().mana;
  }
  isAlive() {
    return this.health() > 0;
  }
  /** Cura autorizada: nunca passa da vida máxima; devolve quanto foi realmente curado. Morto não é curado aqui. */
  heal(n) {
    if (!validAmount(n) || n === 0) return 0;
    const h = this.syncHero();
    if (h.hp <= 0) return 0;
    const got = Math.min(n, this.stat("maxHealth") - h.hp);
    h.hp += got;
    return got;
  }
  restoreMana(n) {
    if (!validAmount(n) || n === 0) return 0;
    const h = this.syncHero();
    const got = Math.min(n, this.stat("maxMana") - h.mana);
    h.mana += got;
    return got;
  }
  /** Gasto atômico de mana: ou paga tudo ou não altera nada. Nunca negativo. */
  spendMana(n) {
    if (!validAmount(n)) return false;
    const h = this.syncHero();
    if (h.mana < n) return false;
    h.mana -= n;
    return true;
  }
  /** Custo de uma ação física, reduzido pelas melhorias de reflexo. */
  scale(base) {
    const t2 = this.state.techs;
    const m2 = t2.includes("swift2") ? CONFIG.swift.swift2 : t2.includes("swift1") ? CONFIG.swift.swift1 : 1;
    return Math.max(1, Math.round(base * m2));
  }
  has(tech) {
    return this.state.techs.includes(tech);
  }
  level(id) {
    return this.state.eco.upgrades[id] ?? 0;
  }
  /**
   * Duração de uma ação elegível (atacar, coletar, mover, limpar, trocar). Cobrança atômica de energia no INÍCIO da ação;
   * sem energia (ou modo desligado) a ação segue na velocidade normal. O bônus é aplicado uma única vez, sobre a duração já
   * reduzida pelas melhorias de velocidade. Sensores e instruções puras nunca passam por aqui.
   */
  act(base, cut = 0) {
    const s2 = this.state;
    const e2 = s2.eco;
    let scaled = this.scale(cut ? Math.max(1, Math.round(base * (1e3 - cut) / 1e3)) : base);
    if (s2.endgame && (this.endgame.event?.type === "overload" || this.endgame.hasRule("unstable_energy") || s2.dun.active === "abyss" && !!this.endgame.attempt?.modifiers.includes("Energia inst\xE1vel")))
      scaled = Math.ceil(scaled * 1.15);
    if (e2.energyMode === "off" || !this.has("energy_control")) {
      e2.energyActive = false;
      return scaled;
    }
    const E2 = CONFIG.energy;
    const eff = Math.max(
      E2.minConsumption,
      1 - E2.efficiencyStep * this.level("energy_efficiency") - this.gear.energyEff / 1e3
    );
    const milli = Math.round(scaled * E2.milliPerTick * eff);
    const reserve = e2.energyMode === "reserve" ? e2.energyReserve * 1e3 : 0;
    const available = s2.energy - (this.guildServices.state ? this.guildServices.reserved("energy", true) : 0);
    if (available * 1e3 - e2.energyFrac - reserve < milli) {
      e2.energyActive = false;
      return scaled;
    }
    const total = e2.energyFrac + milli;
    const units = Math.floor(total / 1e3);
    e2.energyFrac = total % 1e3;
    if (units > 0 && this.spend({ energy: units })) this.stats.energySpent += units;
    e2.energyActive = true;
    this.stats.energizedActions++;
    if (e2.energyMode === "reserve" && e2.energyReserve > 0) this.stats.reserveActions++;
    const factor = Math.max(E2.minSpeed, E2.speed * Math.pow(E2.speedStep, this.level("action_speed")));
    return Math.max(1, Math.round(scaled * factor));
  }
  setEnergyMode(mode) {
    this.state.eco.energyMode = mode;
    if (mode === "off") this.state.eco.energyActive = false;
  }
  setEnergyReserve(n) {
    if (!validAmount(n)) return false;
    this.state.eco.energyReserve = Math.min(n, this.state.eco.caps.energy);
    return true;
  }
  upgradeBlock(id) {
    const def = upgradeDef(id);
    if (!def) return "unknown";
    if (!this.has(def.requires)) return "locked";
    const lvl = this.level(id);
    if (lvl >= def.max) return "max";
    return this.canAfford(upgradeCost(def, lvl)) ? null : "poor";
  }
  /** Melhoria repetível: validada e cobrada pelo motor (mesma regra para interface e scripts). */
  upgrade(id) {
    const why = this.upgradeBlock(id);
    if (why) return { ok: false, reason: why };
    const def = upgradeDef(id);
    const lvl = this.level(id);
    this.spend(upgradeCost(def, lvl));
    const s2 = this.state;
    s2.eco.upgrades = { ...s2.eco.upgrades, [id]: lvl + 1 };
    this.recomputeCaps();
    this.emit({ type: "UPGRADE_BOUGHT", tick: s2.tick, id, level: lvl + 1 });
    return { ok: true, level: lvl + 1 };
  }
  recomputeCaps() {
    const e2 = this.state.eco;
    const warehouse = this.state.base ? this.base.installedLevels("Warehouse") : 0;
    const tower = this.state.base ? this.base.installedLevels("ArcaneTower") : 0;
    e2.caps.energy = CONFIG.energy.baseCapacity + CONFIG.energy.storageStep * this.level("energy_storage") + warehouse * 30 + tower * 45;
    e2.caps.water = CONFIG.holy.baseCapacity + CONFIG.holy.capacityStep * this.level("holy_reservoir") + warehouse * 10;
  }
  /** Geração passiva: avança só com o tempo simulado (pausa congela; nada acumula por tempo real). */
  /** Intervalo da fonte no nível atual (recalculado só quando o nível muda). */
  waterIntervalNow() {
    const lvl = this.state.eco.upgrades["holy_fountain"] ?? 0;
    if (lvl !== this.fountainLvl) {
      const H = CONFIG.holy;
      this.fountainLvl = lvl;
      this.waterInterval = Math.max(H.minInterval, Math.round(H.interval * Math.pow(H.fountainStep, lvl)));
    }
    return this.waterInterval;
  }
  passiveWater() {
    const e2 = this.state.eco;
    if (++e2.waterProgress >= this.waterIntervalNow()) {
      e2.waterProgress = 0;
      this.deposit("water", 1);
    }
  }
  /** Fabrica catalisadores: n fabricações, cada uma 4 gelatina + 2 ossos + 1 cristal → 3 catalisadores. Atômico. */
  craftCatalyst(n) {
    const K = CONFIG.catalyst;
    if (!this.has("catalysts") || !Number.isSafeInteger(n) || n < 1 || n > K.maxBatch)
      return { ok: false, ticks: CONFIG.costs.invalid };
    const cost = {};
    for (const [k, v] of Object.entries(K.recipe)) cost[k] = v * n;
    if (!this.canAfford(cost) || this.state.catalyst + K.yield * n > this.capacity("catalyst"))
      return { ok: false, ticks: CONFIG.costs.invalid };
    this.spend(cost);
    this.deposit("catalyst", K.yield * n);
    this.stats.catalystsCrafted += K.yield * n;
    this.emit({ type: "CATALYST_CRAFTED", tick: this.state.tick, crafts: n, produced: K.yield * n });
    return { ok: true, ticks: K.craftTicks * n };
  }
  /** Usa 1 catalisador na criatura em materialização da célula: remove 20% do trabalho base (1× por criatura) e soma corrupção. */
  useCatalyst() {
    const K = CONFIG.catalyst;
    const s2 = this.state;
    if (this.blocked() || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const m2 = this.cell.mon;
    if (!this.has("catalysts") || !m2 || m2.state !== "MATERIALIZING" || m2.cat || !this.spend({ catalyst: 1 }))
      return { ok: false, ticks: CONFIG.costs.invalid };
    m2.cat = true;
    m2.work = Math.max(0, m2.work - Math.round(enemyDef(m2.type).materializationTicks * 1e3 * K.workCut));
    s2.eco.corruption++;
    const corrupted = s2.eco.corruption >= K.corruptionThreshold;
    if (corrupted) {
      m2.corrupt = true;
      s2.eco.corruption = 0;
    }
    this.stats.catalystsUsed++;
    this.emit({ type: "CATALYST_USED", tick: s2.tick, x: s2.x, y: s2.y, corrupted });
    return { ok: true, ticks: K.useTicks };
  }
  /** Aplica água sagrada na célula atual: +25% de bênção, custo de 1 água. Inválido se vazio ou já em 100%. */
  useHolyWater() {
    const s2 = this.state;
    if (this.blocked() || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    if (!this.has("holy_apply")) return { ok: false, ticks: CONFIG.costs.invalid };
    const c2 = this.cell;
    if (c2.bless >= 1e3 || !this.spend({ water: 1 })) return { ok: false, ticks: CONFIG.costs.invalid };
    c2.bless = Math.min(1e3, c2.bless + CONFIG.holy.applyBonus);
    this.stats.waterApplied++;
    this.emit({ type: "WATER_APPLIED", tick: s2.tick, x: s2.x, y: s2.y, bless: c2.bless });
    return { ok: true, ticks: CONFIG.costs.useWater };
  }
  /** Capacidade de armazenamento do recurso (Infinity quando não há limite). */
  capacity(id) {
    if (id === "energy") return this.state.eco.caps.energy;
    if (id === "water") return this.state.eco.caps.water;
    return Infinity;
  }
  /** Entrada de recurso (autoridade única): respeita capacidade, registra produção e desperdício. Devolve o que coube. */
  deposit(id, n) {
    const s2 = this.state;
    if (!validAmount(n) || n === 0) return 0;
    const room = Math.max(0, this.capacity(id) - s2[id]);
    const stored = Math.min(n, room);
    s2[id] += stored;
    if (stored && s2.base) this.base.wake();
    record(s2.eco.ledger, s2.tick, 0, id, n);
    const st = this.stats;
    this.objDirty = true;
    st.deposits++;
    st.produced[id] = (st.produced[id] ?? 0) + stored;
    if (id === "energy") st.energyGained += stored;
    if (n > stored) {
      record(s2.eco.ledger, s2.tick, 2, id, n - stored);
      st.wasteTotal += n - stored;
      if (id === "water") st.waterWasted += n - stored;
    }
    return stored;
  }
  /** Custo atômico: ou paga tudo ou não altera nada. Nunca deixa estoque negativo. */
  canAfford(cost) {
    if (!validCost(cost)) return false;
    if (this.guildServices.state)
      return RESOURCE_IDS.every((k) => !cost[k] || this.availableStock(k) >= cost[k]);
    return RESOURCE_IDS.every((k) => this.state[k] >= (cost[k] ?? 0));
  }
  spend(cost) {
    const s2 = this.state;
    if (!this.canAfford(cost)) return false;
    for (const k of RESOURCE_IDS) {
      const v = cost[k] ?? 0;
      if (v === 0) continue;
      if (this.guildServices.state) this.guildServices.consume(k, v);
      s2[k] -= v;
      record(s2.eco.ledger, s2.tick, 1, k, v);
    }
    return true;
  }
  stock(id) {
    return this.state[id];
  }
  availableStock(id) {
    return this.state[id] - this.guildServices.reserved(id, true);
  }
  /** Avança 1 tick de tempo simulado. Ordem estável: células por índice. */
  /**
   * Avança até `max` ticks em que, comprovadamente, `tick()` não faria nada além de acumular progresso
   * (nenhum respawn, materialização concluída, decaimento de bênção ou produção de água). Equivale exatamente a chamar
   * `tick()` esse número de vezes; os eventos continuam acontecendo no mesmo tick, via `tick()`. Devolve quantos ticks pulou.
   */
  skipIdle(max) {
    const s2 = this.state;
    if (max <= 0) return 0;
    if (this.techsRef !== s2.techs) {
      this.techsRef = s2.techs;
      this.holyOn = s2.techs.includes("holy_spring");
    }
    const t0 = s2.tick;
    let first = t0 + max + 1;
    if (s2.base) first = Math.min(first, this.base.nextDue());
    if (s2.chal) first = Math.min(first, this.chal.nextDue());
    if (s2.endgame?.events) first = Math.min(first, this.endgame.nextDue());
    if (this.holyOn) {
      const left = Math.max(1, this.waterIntervalNow() - s2.eco.waterProgress);
      first = Math.min(first, t0 + left);
    }
    if (this.rpgDue !== Infinity) first = Math.min(first, this.rpgDue);
    if (this.membersRuntime.size)
      for (const actor of this.membersRuntime.values()) first = Math.min(first, actor.due);
    let blessed = false;
    for (const c2 of s2.cells) {
      if (c2.bless > 0) blessed = true;
      const m2 = c2.mon;
      if (m2 === null) {
        if (!c2.alive && c2.mode === "slime") first = Math.min(first, Math.max(c2.respawnAt, t0 + 1));
      } else if (m2.state === "MATERIALIZING") {
        const rate = 1e3 + CONFIG.holy.maxBonus * c2.bless;
        first = Math.min(first, t0 + Math.max(1, Math.ceil(m2.work / rate)));
      }
    }
    if (blessed)
      first = Math.min(first, (Math.floor(t0 / CONFIG.holy.decayEvery) + 1) * CONFIG.holy.decayEvery);
    const k = Math.min(max, first - t0 - 1);
    if (k <= 0) return 0;
    for (const c2 of s2.cells) {
      const m2 = c2.mon;
      if (m2 !== null && m2.state === "MATERIALIZING") {
        const rate = 1e3 + CONFIG.holy.maxBonus * c2.bless;
        m2.work -= rate * k;
        m2.readyAt = t0 + k + Math.ceil(m2.work / rate);
      }
    }
    if (this.holyOn) s2.eco.waterProgress += k;
    s2.tick = t0 + k;
    return k;
  }
  tick() {
    const s2 = this.state;
    s2.tick++;
    const { cells, tick: tick2, w } = s2;
    if (this.techsRef !== s2.techs) {
      this.techsRef = s2.techs;
      this.holyOn = s2.techs.includes("holy_spring");
    }
    if (this.holyOn) this.passiveWater();
    if (tick2 >= this.rpgDue) this.rpgEvents();
    if (this.membersRuntime.size)
      for (const [id, actor] of this.membersRuntime) {
        if (tick2 >= actor.due) this.asAdventurer(id, () => this.rpgEvents());
      }
    const decay = tick2 % CONFIG.holy.decayEvery === 0;
    for (let i = 0; i < cells.length; i++) {
      const c2 = cells[i];
      if (decay && c2.bless > 0) c2.bless = Math.max(0, c2.bless - CONFIG.holy.decayAmount);
      const m2 = c2.mon;
      if (m2 === null) {
        if (c2.alive || c2.mode !== "slime" || tick2 < c2.respawnAt) continue;
        const [variant, rng] = nextRandom(s2.rng);
        s2.rng = rng;
        const fresh = newCell(variant, c2.loot);
        fresh.surface = c2.surface;
        cells[i] = fresh;
        this.emit({ type: "ENEMY_RESPAWNED", tick: tick2, x: i % w, y: Math.floor(i / w) });
      } else if (m2.state === "MATERIALIZING") {
        const rate = 1e3 + CONFIG.holy.maxBonus * c2.bless;
        m2.work -= rate;
        if (m2.work > 0) {
          m2.readyAt = tick2 + Math.ceil(m2.work / rate);
          continue;
        }
        m2.work = 0;
        m2.readyAt = tick2;
        if (c2.bless > 0) {
          this.stats.blessedMaterializations++;
          this.objDirty = true;
        }
        m2.state = m2.willFail ? "FAILED" : "READY";
        this.emit({
          type: "MATERIALIZED",
          tick: tick2,
          x: i % w,
          y: Math.floor(i / w),
          enemy: m2.type,
          ok: !m2.willFail
        });
      }
    }
    if (s2.base && this.base.nextDue() <= tick2) this.base.advance();
    if (s2.chal && this.chal.nextDue() <= tick2) this.chal.advance();
    if (s2.endgame?.events && this.endgame.nextDue() <= tick2) this.endgame.advanceEvent();
  }
  // ---------- crafting, alquimia, melhorias (05-E) ----------
  itemCount(id) {
    return this.state.bag[id] ?? 0;
  }
  /** Custo total de n unidades (nulo se a receita não existe ou n é inválido). */
  recipeCost(id, n = 1) {
    const r = recipeDef(id);
    if (!r || !Number.isSafeInteger(n) || n < 1 || n > r.maxBatch) return null;
    const c2 = {};
    for (const [k, v] of Object.entries(r.cost)) c2[k] = (v ?? 0) * n;
    return c2;
  }
  craftBlock(id, n) {
    const r = recipeDef(id);
    if (!r) return "unknown";
    if (!this.has(r.tech)) return "locked";
    if (this.blocked() || this.sequenceLocked()) return "busy";
    if (r.unlock && !this.state.encMeta.recipes.includes(r.unlock)) return "locked";
    const cost = this.recipeCost(id, n);
    if (!cost) return "quantity";
    if (r.out.kind === "item") {
      const d = itemDef(r.out.id);
      if (!d || this.itemCount(d.id) + n > d.cap) return "full";
    } else if (this.state.inv.items.length + n > MAX_ITEMS) return "full";
    return this.canAfford(cost) ? null : "poor";
  }
  /** Fabrica n unidades. Atômico: ou paga tudo e entrega tudo, ou não muda nada. */
  craft(id, n = 1) {
    if (this.craftBlock(id, n) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const r = recipeDef(id);
    this.spend(this.recipeCost(id, n));
    if (r.out.kind === "item")
      this.state.bag = { ...this.state.bag, [r.out.id]: this.itemCount(r.out.id) + n };
    else for (let i = 0; i < n; i++) this.grantItem(r.out.def);
    this.stats.crafts += n;
    this.rpgTouch();
    this.emit({ type: "ITEM_CRAFTED", tick: this.state.tick, item: id, count: n });
    return { ok: true, ticks: r.ticks * n };
  }
  itemUseBlock(id) {
    const d = itemDef(id);
    if (!d) return "unknown";
    if (!this.has("alchemy")) return "locked";
    if (this.state.hero.hp <= 0) return "down";
    if (this.itemCount(id) < 1) return "none";
    if (this.state.endgame?.active && this.endgame.suppliesLeft() === 0) return "limit";
    if (this.cooldownLeft("potion") > 0) return "cooldown";
    if (d.heal && this.health() >= this.stat("maxHealth")) return "full";
    if (d.mana && this.mana() >= this.stat("maxMana")) return "full";
    if (d.cure && !d.cure.some((c2) => this.effect(c2))) return "full";
    return null;
  }
  /** Usa 1 unidade (só por código). Nunca cura acima do máximo; falha não consome nada. */
  useItem(id) {
    if (this.itemUseBlock(id) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const d = itemDef(id);
    this.state.bag = { ...this.state.bag, [id]: this.itemCount(id) - 1 };
    this.state.skills.cd.potion = this.state.tick + ITEM_COOLDOWN;
    if (d.heal) this.heal(d.heal);
    if (d.mana) this.restoreMana(d.mana);
    if (d.effect) this.applyEffect(d.effect.id, d.effect.power);
    if (d.cure) {
      this.state.skills.fx = this.state.skills.fx.filter((e2) => !d.cure.includes(e2.id));
      this.stats.cures++;
      this.fxChanged();
    }
    this.encSys.noteItem();
    if (this.state.endgame?.active) this.endgame.noteSupply();
    this.stats.potionsUsed++;
    this.rpgTouch();
    this.emit({ type: "ITEM_USED", tick: this.state.tick, item: id });
    return { ok: true, ticks: ITEM_USE_TICKS };
  }
  gearUpgradeBlock(uid) {
    if (!this.has("gear_upgrade")) return "locked";
    if (this.blocked()) return "busy";
    const inst = this.item(uid);
    if (!inst) return "unknown";
    if (inst.level >= MAX_UPGRADE) return "max";
    return this.canAfford(UPGRADE_COST[inst.level]) ? null : "poor";
  }
  upgradeItem(uid) {
    if (this.gearUpgradeBlock(uid) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const inst = this.item(uid);
    this.spend(UPGRADE_COST[inst.level]);
    inst.level++;
    this.recomputeEquipment();
    this.stats.upgrades++;
    this.rpgTouch();
    this.emit({ type: "GEAR_UPGRADED", tick: this.state.tick, uid, level: inst.level });
    return { ok: true, ticks: UPGRADE_TICKS };
  }
  enchantBlock(uid, id) {
    const e2 = enchantDef(id);
    if (!e2) return "unknown_enchant";
    if (!this.has(e2.tech)) return "locked";
    if (this.blocked()) return "busy";
    const inst = this.item(uid);
    if (!inst) return "unknown";
    if (inst.ench.includes(id)) return "repeated";
    if (inst.ench.length >= MAX_ENCHANTS) return "max";
    return this.canAfford(e2.cost) ? null : "poor";
  }
  enchantItem(uid, id) {
    if (this.enchantBlock(uid, id) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    this.spend(enchantDef(id).cost);
    const inst = this.item(uid);
    inst.ench = [...inst.ench, id];
    this.recomputeEquipment();
    this.objDirty = true;
    return { ok: true, ticks: ENCHANT_TICKS };
  }
  /** O que reciclar devolve: metade do custo de fabricação + 30% das melhorias. Sem receita (peça inicial): nada. */
  recycleRefund(uid) {
    const inst = this.item(uid);
    const out2 = {};
    if (!inst) return out2;
    const add = (c2, frac) => {
      for (const [k, v] of Object.entries(c2))
        out2[k] = (out2[k] ?? 0) + Math.floor((v ?? 0) * frac / 1e3);
    };
    const r = recipeDef(inst.def);
    if (r) add(r.cost, RECYCLE_RETURN);
    for (let i = 0; i < inst.level; i++) add(UPGRADE_COST[i], RECYCLE_UPGRADE_RETURN);
    return out2;
  }
  recycleBlock(uid) {
    if (!this.has("recycling")) return "locked";
    if (this.blocked()) return "busy";
    if (!this.item(uid)) return "unknown";
    if (SLOT_IDS.some((sl) => this.state.inv.equipped[sl] === uid)) return "equipped";
    return null;
  }
  recycleItem(uid) {
    if (this.recycleBlock(uid) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const refund = this.recycleRefund(uid);
    this.state.inv.items = this.state.inv.items.filter((i) => i.uid !== uid);
    for (const [k, v] of Object.entries(refund)) if (v) this.deposit(k, v);
    this.rpgTouch();
    this.stats.recycles++;
    this.emit({ type: "GEAR_RECYCLED", tick: this.state.tick, uid });
    return { ok: true, ticks: RECYCLE_TICKS };
  }
  // ---------- efeitos e habilidades (05-D) ----------
  effect(id) {
    return this.state.skills.fx.find((e2) => e2.id === id);
  }
  effectLeft(id) {
    const e2 = this.effect(id);
    return e2 ? Math.max(0, e2.until - this.state.tick) : 0;
  }
  /** Aplica ou renova (nunca empilha): duração volta ao máximo e vale o maior `power`. */
  applyEffect(id, power, duration) {
    const d = effectDef(id);
    if (!d) return;
    const s2 = this.state;
    const until = s2.tick + (duration ?? d.duration);
    const cur = this.effect(id);
    const next = d.period ? s2.tick + d.period : 0;
    if (cur) {
      cur.until = until;
      cur.power = Math.max(cur.power, power);
      if (d.period && cur.next === 0) cur.next = next;
    } else s2.skills.fx = [...s2.skills.fx, { id, until, next, power }];
    this.fxChanged();
    this.emit({ type: "EFFECT_APPLIED", tick: s2.tick, effect: id, until });
  }
  clearEffects(target) {
    const keep = this.state.skills.fx.filter((e2) => target && effectDef(e2.id)?.target !== target);
    if (keep.length === this.state.skills.fx.length) return;
    this.state.skills.fx = keep;
    this.fxChanged();
  }
  /** Efeitos mudaram: atributos derivados e agenda do RPG precisam ser recalculados. */
  fxChanged() {
    this.applyMods();
    this.refreshRpg();
    this.objDirty = true;
  }
  /** Resistência efetiva do inimigo de treino, já com Vulnerabilidade. */
  enemyRes(type) {
    const t2 = this.state.training;
    const base = trainingDef(t2.kind)?.res[type] ?? 0;
    return this.effect("vulnerable") ? base - 300 : base;
  }
  manaCost(base) {
    return Math.max(1, Math.ceil(base * (1e3 - Math.min(this.gear.manaCut, 500)) / 1e3));
  }
  cooldownLeft(id) {
    return Math.max(0, (this.state.skills.cd[id] ?? 0) - this.state.tick);
  }
  /** Motivo pelo qual não dá para lançar agora (ou nulo). */
  castBlock(id, target) {
    const d = skillDef(id);
    if (!d) return "unknown";
    if (!this.has(d.tech)) return "locked";
    if (this.state.hero.hp <= 0) return "down";
    if (this.cooldownLeft(id) > 0) return "cooldown";
    if (d.needsEnemy) {
      if (this.state.enc?.active) {
        if (d.charge) {
          const r = this.encSys.chargeBlock(target);
          if (r) return r;
        } else if (!this.encSys.pick(skillRange(d.damage?.scale ?? "attack"), target))
          return target !== void 0 && this.encSys.foe(target) ? "range" : "no_enemy";
      } else if (this.state.dun.active) {
        if (d.charge) return "no_enemy";
        if (!this.dunSys.inRange(skillRange(d.damage?.scale ?? "attack")))
          return this.dunSys.minoVisible() ? "range" : "no_enemy";
      } else if (d.charge || !(this.state.training.active && this.state.training.present)) return "no_enemy";
    }
    if (this.mana() < this.manaCost(d.mana)) return "mana";
    if (d.heal && this.health() >= this.stat("maxHealth")) return "full";
    return null;
  }
  /** Lança: paga mana, inicia a recarga, aplica efeitos. Atômico: se falhar nada muda. */
  startCast(d) {
    this.spendMana(this.manaCost(d.mana));
    this.state.skills.cd[d.id] = this.state.tick + d.cooldown;
    this.stats.skillCasts++;
    this.stats.casts[d.id] = (this.stats.casts[d.id] ?? 0) + 1;
    this.rpgTouch();
    this.emit({ type: "SKILL_CAST", tick: this.state.tick, skill: d.id });
  }
  healAlly(id) {
    const bad2 = { ok: false, ticks: CONFIG.costs.invalid };
    const enc2 = this.state.enc;
    const position = this.encounterAlly(id);
    const d = skillDef("heal");
    if (!enc2 || !position || !this.has("guild_aid") || this.state.hero.hp <= 0 || !position.hp || Math.abs(position.x - enc2.hx) + Math.abs(position.y - enc2.hy) > 2 || this.cooldownLeft(d.id) || this.mana() < this.manaCost(d.mana))
      return bad2;
    const target = this.state.guild?.members[(id === FIRST_ADVENTURER ? this.adventurerId : id) - 2];
    if (!target) return bad2;
    const mods = equipmentTotals(target.inv).stats;
    const attributes = computeStats(target.level, mods);
    const h = heroAt(target.hero, this.state.tick, target.level, mods);
    const amount = Math.min(d.heal, attributes.maxHealth - h.hp);
    if (amount <= 0) return bad2;
    this.startCast(d);
    Object.assign(target.hero, h, { hp: h.hp + amount });
    return { ok: true, ticks: d.ticks };
  }
  cast(id, target) {
    const d = skillDef(id);
    if (!d || this.castBlock(id, target) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const s2 = this.state;
    const t2 = s2.training;
    const inEnc = !!s2.enc?.active;
    const inDun = s2.dun.active !== null;
    this.startCast(d);
    if (d.heal) this.heal(d.heal);
    if (d.apply) {
      const tg = effectDef(d.apply.effect)?.target;
      if (tg === "hero" || !inEnc && t2.active && t2.present)
        this.applyEffect(d.apply.effect, d.apply.power, d.apply.duration);
    }
    if (inEnc && d.damage) {
      const dm = d.damage;
      const e2 = s2.enc;
      const f = d.charge ? this.encSys.foe(target ?? -1) ?? this.encSys.pick(3) : this.encSys.pick(skillRange(dm.scale), target);
      const roll = rollCrit(this.stat("critChance"), e2.rng);
      e2.rng = roll.rng;
      const base = Math.floor(this.stat(dm.scale) * dm.mult / 1e3);
      const raw = roll.crit ? withCrit(base, this.stat("critMultiplier")) : base;
      if (d.charge) this.encSys.charge(f.id, raw, roll.crit, dm.type);
      else
        this.encSys.castDamage(
          f,
          raw,
          dm.type,
          roll.crit,
          id,
          d.apply && effectDef(d.apply.effect)?.target === "enemy" ? d.apply : void 0
        );
      return { ok: true, ticks: d.ticks };
    }
    if (inDun && d.damage) {
      const dm = d.damage;
      const roll = rollCrit(this.stat("critChance"), this.dunSys.site.rng);
      this.dunSys.site.rng = roll.rng;
      const base = Math.floor(this.stat(dm.scale) * dm.mult / 1e3);
      this.dunSys.castDamage(roll.crit ? withCrit(base, this.stat("critMultiplier")) : base, dm.type);
      return { ok: true, ticks: d.ticks };
    }
    if (inEnc) this.encSys.noteSelfCast(id);
    if (d.damage) {
      const dm = d.damage;
      const roll = rollCrit(this.stat("critChance"), t2.rng);
      t2.rng = roll.rng;
      const base = Math.floor(this.stat(dm.scale) * dm.mult / 1e3);
      const raw = roll.crit ? withCrit(base, this.stat("critMultiplier")) : base;
      this.lastHitWeak = (trainingDef(t2.kind)?.res[dm.type] ?? 0) < 0;
      const dealt = Math.min(mitigate(raw, 0, this.enemyRes(dm.type)), t2.enemyHp);
      t2.enemyHp -= dealt;
      this.emit({
        type: "ENEMY_HIT",
        tick: s2.tick,
        enemy: t2.kind,
        damage: dealt,
        damageType: dm.type,
        crit: roll.crit,
        hp: t2.enemyHp
      });
      if (t2.enemyHp <= 0) this.killTraining();
    }
    return { ok: true, ticks: d.ticks };
  }
  /** Pulso de veneno: dano fixo que ignora defesa. Pode derrotar o aventureiro. */
  poisonPulse(n) {
    const h = this.syncHero();
    if (h.hp <= 0) return;
    const dealt = Math.min(n, h.hp);
    h.hp -= dealt;
    const e2 = this.state.enc;
    if (e2?.active) e2.run.taken += dealt;
    this.emit({
      type: "HERO_HIT",
      tick: this.state.tick,
      enemy: "Veneno",
      damage: dealt,
      damageType: "poison",
      hp: h.hp
    });
    if (h.hp <= 0) this.defeatHero("Veneno");
  }
  /** Tipo de dano de uma habilidade (para o Espelho Sombrio). */
  skillDamageType(id) {
    return skillDef(id)?.damage?.type;
  }
  /** Eventos de efeitos vencidos neste tick: disparos periódicos e expirações. */
  fxEvents() {
    const s2 = this.state;
    let changed = false;
    for (const e2 of s2.skills.fx) {
      while (e2.next !== 0 && e2.next <= s2.tick && e2.next <= e2.until) {
        const at2 = e2.next;
        e2.next += effectDef(e2.id).period;
        if (e2.id === "regen") this.heal(e2.power);
        else if (e2.id === "poisoned") this.poisonPulse(e2.power);
        else if (e2.id === "burning" && s2.training.active && s2.training.present) {
          const dealt = Math.min(mitigate(e2.power, 0, this.enemyRes("fire")), s2.training.enemyHp);
          s2.training.enemyHp -= dealt;
          this.emit({
            type: "ENEMY_HIT",
            tick: at2,
            enemy: s2.training.kind,
            damage: dealt,
            damageType: "fire",
            crit: false,
            hp: s2.training.enemyHp
          });
          if (s2.training.enemyHp <= 0) this.killTraining();
        }
      }
    }
    if (s2.skills.fx.some((e2) => e2.until <= s2.tick)) {
      s2.skills.fx = s2.skills.fx.filter((e2) => e2.until > s2.tick);
      changed = true;
    }
    if (changed) this.fxChanged();
  }
  // ---------- campo de treinamento (combate de risco) ----------
  /** Ações da arena de produção ficam bloqueadas no treino e enquanto o aventureiro está caído. */
  /** Boss Rush e Arena: recursos compartilhados por toda a sequência; descanso e fabricação só depois de encerrar. */
  sequenceLocked() {
    const a = this.state.endgame?.active;
    return !!a && a.mode !== "abyss" && a.actor === this.adventurerId;
  }
  blocked() {
    return this.state.training.active || this.state.hero.hp <= 0 || !!this.state.enc?.active || this.state.dun.active !== null;
  }
  /** Recalcula o próximo evento do RPG (chamar sempre que treino ou recuperação mudar). */
  refreshRpg() {
    const s2 = this.state;
    const t2 = s2.training;
    let due = Infinity;
    if (s2.hero.downUntil !== 0) due = s2.hero.downUntil;
    else if (t2.active) due = t2.present ? t2.nextAttack : t2.spawnAt;
    for (const e2 of s2.skills.fx) due = Math.min(due, e2.until, e2.next || Infinity);
    if (s2.enc?.active && !this.isEncounterGuest) due = Math.min(due, this.encSys.due());
    if (s2.dun.active) due = Math.min(due, this.dunSys.due());
    this.rpgDue = due;
  }
  trainingBlock(kind) {
    if (this.chal.inside()) return "Saia do desafio antes de entrar no treino.";
    const def = enemyDef(kind);
    if (!this.has("training_field")) return "O campo de treinamento ainda n\xE3o foi adquirido.";
    if (!def || !isTrainingKind(kind)) return "Essa criatura n\xE3o tem variante de treinamento.";
    if (def.requiredTechnology && !this.has(def.requiredTechnology))
      return `${def.name} ainda n\xE3o foi adquirido.`;
    if (this.state.hero.hp <= 0) return "O aventureiro est\xE1 ca\xEDdo.";
    if (this.state.enc?.active) return "Saia do encontro primeiro.";
    if (this.state.dun.active) return "Saia da masmorra primeiro.";
    return null;
  }
  /** Entra no campo de treinamento diante de uma variante de criatura. Sai da produção sem perder nada. */
  enterTraining(kind) {
    if (this.trainingBlock(kind) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const s2 = this.state;
    const t2 = s2.training;
    t2.active = true;
    t2.kind = kind;
    this.spawnTraining();
    this.emit({ type: "TRAINING_STARTED", tick: s2.tick, enemy: kind });
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  leaveTraining() {
    const s2 = this.state;
    const t2 = s2.training;
    if (!t2.active) return { ok: false, ticks: CONFIG.costs.invalid };
    t2.active = false;
    t2.present = false;
    t2.enemyHp = 0;
    this.clearEffects("enemy");
    this.refreshRpg();
    this.emit({ type: "TRAINING_ENDED", tick: s2.tick });
    return { ok: true, ticks: CONFIG.costs.enterTraining };
  }
  /** Contador de RPG mudou: reavalia também os objetivos de RPG (os demais já são reavaliados por `objDirty`). */
  rpgTouch() {
    this.objDirty = true;
    this.rpgObj = true;
  }
  rpgObj = false;
  /** contador de masmorra mudou (objetivos `dun`) */
  dunTouch() {
    this.objDirty = true;
    this.dunObj = true;
    this.rpgObj = true;
  }
  dunObj = false;
  openRpg = [];
  openDun = [];
  /** o golpe mais recente no inimigo de treino usou um tipo de dano ao qual ele é vulnerável */
  lastHitWeak = false;
  enemyInterval(base) {
    return this.effect("slow") ? Math.floor(base * 3 / 2) : base;
  }
  spawnTraining() {
    const s2 = this.state;
    const t2 = s2.training;
    const def = trainingDef(t2.kind);
    t2.present = true;
    t2.enemyHp = def.hp;
    t2.nextAttack = s2.tick + this.enemyInterval(def.interval);
    this.refreshRpg();
    this.emit({ type: "TRAINING_SPAWN", tick: s2.tick, enemy: t2.kind, hp: def.hp });
  }
  /** Descanso em área segura (fora do treino): paga o tempo e recupera uma fração da vida e da mana. */
  rest() {
    const s2 = this.state;
    if (!this.has("rest") || this.blocked() || this.sequenceLocked())
      return { ok: false, ticks: CONFIG.costs.invalid };
    const R = CONFIG.training.rest;
    this.heal(Math.ceil(this.stat("maxHealth") * R.healFraction / 1e3));
    this.restoreMana(Math.ceil(this.stat("maxMana") * R.healFraction / 1e3));
    const h = s2.hero;
    this.stats.restUses++;
    this.objDirty = true;
    this.emit({ type: "HERO_RESTED", tick: s2.tick, hp: h.hp, mana: h.mana });
    return { ok: true, ticks: R.ticks };
  }
  /** Atributos do inimigo de treino atual (resistência em milésimos). Nulo se não houver inimigo. */
  enemyResistance(type) {
    if (this.state.enc?.active) {
      const f = this.nearestFoe();
      return f ? this.encSys.resistance(f, type) : null;
    }
    const t2 = this.state.training;
    if (!t2.active) return this.cell.mon || this.cell.mode === "slime" && this.cell.alive ? 0 : null;
    return t2.present ? trainingDef(t2.kind).res[type] ?? 0 : null;
  }
  enemyMaxHealth() {
    if (this.state.enc?.active) return this.nearestFoe()?.maxHp ?? null;
    const t2 = this.state.training;
    if (t2.active) return t2.present ? trainingDef(t2.kind).hp : null;
    const type = this.enemyType();
    return type ? enemyDef(type)?.maxHealth ?? null : null;
  }
  /** Dano base do ataque do inimigo (só o treino ataca). */
  enemyAttackPower() {
    if (this.state.enc?.active)
      return this.nearestFoe() ? monsterDef(this.nearestFoe().type)?.damage ?? 0 : null;
    const t2 = this.state.training;
    if (t2.active) return t2.present ? trainingDef(t2.kind).damage : null;
    return this.enemyType() ? 0 : null;
  }
  /** Defesa e resistência do aventureiro para um tipo de dano. */
  heroDefenseFor(type) {
    return this.stat(type === "physical" ? "defense" : "magicDefense");
  }
  heroResistFor(type) {
    if (type === "physical") return 0;
    const id = {
      arcane: "arcaneRes",
      fire: "fireRes",
      ice: "iceRes",
      lightning: "lightningRes"
    };
    return this.stat(id[type]);
  }
  /** Dano recebido (fórmula central). Devolve o dano aplicado; zero vida inicia a derrota. */
  damageHero(raw, type, source) {
    let dmg = mitigate(raw, this.heroDefenseFor(type), this.heroResistFor(type));
    if (this.gear.lowGuard > 0 && this.health() * 1e3 < this.stat("maxHealth") * 350)
      dmg = Math.max(1, Math.floor(dmg * (1e3 - this.gear.lowGuard) / 1e3));
    const guard = this.effect("guard");
    if (guard) dmg = Math.max(1, Math.floor(dmg * (1e3 - guard.power) / 1e3));
    const bar = this.effect("barrier");
    if (bar) {
      const soak = Math.min(bar.power, dmg);
      bar.power -= soak;
      dmg -= soak;
      if (bar.power <= 0) {
        this.state.skills.fx = this.state.skills.fx.filter((e2) => e2 !== bar);
        this.fxChanged();
      }
    }
    const h = this.syncHero();
    if (h.hp <= 0) return 0;
    const dealt = Math.min(dmg, h.hp);
    h.hp -= dealt;
    this.emit({
      type: "HERO_HIT",
      tick: this.state.tick,
      enemy: source,
      damage: dealt,
      damageType: type,
      hp: h.hp
    });
    if (h.hp <= 0) this.defeatHero(source);
    return dealt;
  }
  defeatHero(source) {
    const s2 = this.state;
    if (this.guildServices.state)
      this.guildServices.end({ actor: this.adventurerId, run: this.executionId }, true);
    if (s2.enc?.active) {
      if (this.isEncounterGuest) s2.enc = null;
      else this.encSys.finish("DEFEAT");
    }
    if (s2.dun.active) this.dunSys.leave("defeat");
    const t2 = s2.training;
    t2.active = false;
    t2.present = false;
    t2.enemyHp = 0;
    s2.hero.hp = 0;
    s2.hero.hpAcc = 0;
    s2.hero.downUntil = s2.tick + CONFIG.training.downTicks;
    this.clearEffects();
    this.stats.heroDefeats++;
    this.objDirty = true;
    this.refreshRpg();
    this.emit({ type: "HERO_DEFEATED", tick: s2.tick, enemy: source });
  }
  attackTraining() {
    const s2 = this.state;
    const t2 = s2.training;
    if (!t2.present) {
      this.emit({ type: "ATTACK_FAILED", tick: s2.tick, x: s2.x, y: s2.y });
      return { ok: false, ticks: this.scale(CONFIG.costs.attackMiss) };
    }
    const ticks = this.act(CONFIG.costs.attack);
    const roll = rollCrit(this.stat("critChance"), t2.rng);
    t2.rng = roll.rng;
    const raw = roll.crit ? withCrit(this.stat("attack"), this.stat("critMultiplier")) : this.stat("attack");
    this.lastHitWeak = (trainingDef(t2.kind)?.res.physical ?? 0) < 0;
    const dealt = Math.min(mitigate(raw, 0, this.enemyRes("physical")), t2.enemyHp);
    t2.enemyHp -= dealt;
    this.stats.trainingHits++;
    this.objDirty = true;
    this.emit({
      type: "ENEMY_HIT",
      tick: s2.tick,
      enemy: t2.kind,
      damage: dealt,
      damageType: "physical",
      crit: roll.crit,
      hp: t2.enemyHp
    });
    if (t2.enemyHp <= 0) this.killTraining();
    return { ok: true, ticks };
  }
  killTraining() {
    const s2 = this.state;
    const t2 = s2.training;
    const def = trainingDef(t2.kind);
    t2.present = false;
    this.clearEffects("enemy");
    t2.kills++;
    this.rpgTouch();
    if (this.lastHitWeak) this.stats.weaknessKills++;
    this.lastHitWeak = false;
    t2.spawnAt = s2.tick + CONFIG.training.respawn;
    this.stats.trainingKills++;
    this.refreshRpg();
    this.emit({ type: "TRAINING_KILL", tick: s2.tick, enemy: t2.kind, xp: def.xp });
    if (this.gear.lifesteal > 0) this.heal(this.gear.lifesteal);
    this.gainXp(def.xp);
  }
  /** Eventos agendados do RPG, no tick em que vencem. Empate: recuperação, depois aparição, depois ataque do inimigo. */
  rpgEvents() {
    const s2 = this.state;
    const h = s2.hero;
    const t2 = s2.training;
    if (h.downUntil !== 0) {
      if (s2.tick < h.downUntil) return;
      h.downUntil = 0;
      h.clock = s2.tick;
      h.hp = Math.max(1, Math.ceil(this.stat("maxHealth") * CONFIG.training.recoverFraction / 1e3));
      this.refreshRpg();
      this.emit({ type: "HERO_RECOVERED", tick: s2.tick, hp: h.hp });
      return;
    }
    if (s2.enc?.active) {
      this.fxEvents();
      if (s2.enc?.active && !this.isEncounterGuest) this.encSys.step();
      return this.refreshRpg();
    }
    if (s2.dun.active) {
      this.fxEvents();
      if (s2.dun.active) this.dunSys.step();
      return this.refreshRpg();
    }
    if (t2.active && !t2.present && s2.tick >= t2.spawnAt) this.spawnTraining();
    this.fxEvents();
    if (!t2.active || !t2.present) return this.refreshRpg();
    if (s2.tick >= t2.nextAttack) {
      const def = trainingDef(t2.kind);
      t2.nextAttack = s2.tick + this.enemyInterval(def.interval);
      this.objDirty = true;
      const dealt = this.damageHero(def.damage, def.type, t2.kind);
      if (this.gear.reflect > 0 && dealt > 0 && t2.active && t2.present) {
        const back = Math.min(t2.enemyHp, Math.max(1, Math.floor(dealt * this.gear.reflect / 1e3)));
        t2.enemyHp -= back;
        this.emit({
          type: "ENEMY_HIT",
          tick: s2.tick,
          enemy: t2.kind,
          damage: back,
          damageType: "reflect",
          crit: false,
          hp: t2.enemyHp
        });
        if (t2.enemyHp <= 0) this.killTraining();
      }
      this.refreshRpg();
    }
  }
  // ---------- sensores (puros: não alteram o estado) ----------
  attackable(c2) {
    return c2.mon ? c2.mon.state === "READY" || c2.mon.state === "FUSION_MEMBER" : c2.mode === "slime" && c2.alive;
  }
  /** Em encontros, os sensores sem argumento falam do inimigo mais próximo (o mesmo alvo padrão de attack()). */
  nearestFoe() {
    return this.state.enc?.active ? this.encSys.pick(99) : void 0;
  }
  heroPos() {
    const ds = this.dunSys.site;
    if (ds) return { x: ds.hx, y: ds.hy };
    const e2 = this.state.enc;
    return e2?.active ? { x: e2.hx, y: e2.hy } : { x: this.state.x, y: this.state.y };
  }
  arenaDims() {
    const ds = this.dunSys.site;
    if (ds) return { w: ds.w, h: ds.h };
    const e2 = this.state.enc;
    return e2?.active ? { w: e2.w, h: e2.h } : { w: this.state.w, h: this.state.h };
  }
  enemyNearby() {
    if (this.state.enc?.active) return this.encSys.pick(1) !== null;
    if (this.state.training.active) return this.state.training.present;
    const c2 = this.cell;
    return c2.mon ? c2.mon.state !== "DEFEATED" : c2.mode === "slime" && c2.alive;
  }
  enemyType() {
    if (this.state.enc?.active) return null;
    const t2 = this.state.training;
    if (t2.active) return t2.present ? t2.kind : null;
    const c2 = this.cell;
    if (c2.mon) return c2.mon.state === "DEFEATED" ? null : c2.mon.type;
    return c2.mode === "slime" && c2.alive ? "Slime" : null;
  }
  enemyHealth() {
    if (this.state.enc?.active) return this.nearestFoe()?.hp ?? null;
    const t2 = this.state.training;
    if (t2.active) return t2.present ? t2.enemyHp : null;
    const c2 = this.cell;
    if (c2.mon) {
      if (c2.mon.state === "DEFEATED") return null;
      return c2.mon.fusion !== null ? this.fusionOf(c2.mon)?.hp ?? c2.mon.hp : c2.mon.hp;
    }
    return c2.mode === "slime" && c2.alive ? c2.hp : null;
  }
  enemyState() {
    if (this.state.enc?.active) return this.nearestFoe() ? "Ready" : "Empty";
    const t2 = this.state.training;
    if (t2.active) return t2.present ? "Ready" : "Empty";
    const c2 = this.cell;
    if (c2.mon) return STATE_NAME[c2.mon.state];
    if (c2.mode === "slime") return c2.alive ? "Ready" : hasLoot(c2.loot) ? "Defeated" : "Empty";
    return "Empty";
  }
  canAttack() {
    if (this.state.enc?.active) return this.has("attack") && this.encSys.pick(1) !== null;
    const t2 = this.state.training;
    if (t2.active) return this.has("attack") && t2.present && this.state.hero.hp > 0;
    return this.has("attack") && this.attackable(this.cell);
  }
  canCollect() {
    return this.has("collect") && hasLoot(this.cell.loot);
  }
  /** Com bordas circulares, mover só é inútil se o eixo tem tamanho 1. */
  canMove(d) {
    if (this.state.dun.active) return this.dunSys.canMove(DIR_LIST.indexOf(d));
    if (this.state.enc?.active) return this.encSys.canMove(d);
    const { dx } = DIRECTIONS[d];
    return dx !== 0 ? this.state.w > 1 : this.state.h > 1;
  }
  tileType() {
    return this.cell.surface;
  }
  /** Intensidade (Elemental de Energia) ou valor rúnico (Guardião). `d` consulta o vizinho físico. */
  measure(d) {
    const s2 = this.state;
    const c2 = d ? this.neighbor(s2.x, s2.y, d)?.cell : this.cell;
    const m2 = c2?.mon;
    if (!m2 || m2.state !== "READY") return null;
    return m2.type === "EnergyElemental" || m2.type === "RuneGuardian" ? m2.power : null;
  }
  synergy() {
    const m2 = this.cell.mon;
    if (!m2?.syn || m2.syn.used || m2.state === "DEFEATED") return null;
    return { type: m2.syn.type, x: m2.syn.x, y: m2.syn.y };
  }
  fusionOf(m2) {
    return m2.fusion === null ? void 0 : this.state.fusions.find((f) => f.id === m2.fusion);
  }
  isFused() {
    return this.cell.mon?.state === "FUSION_MEMBER";
  }
  fusionSize() {
    const m2 = this.cell.mon;
    return m2 ? this.fusionOf(m2)?.size ?? 0 : 0;
  }
  summonCost(type) {
    return { ...enemyDef(type)?.summonCost ?? {} };
  }
  /** Motivo pelo qual summon(type) falharia agora (null = pode). Puro. */
  summonBlock(type) {
    const def = enemyDef(type);
    const c2 = this.cell;
    if (!def || def.id === "Slime") return "Slimes n\xE3o podem ser invocados: eles renascem sozinhos.";
    if (!this.has("summon_basic")) return "Invoca\xE7\xE3o ainda n\xE3o adquirida.";
    if (def.requiredTechnology && !this.has(def.requiredTechnology))
      return `${def.name} ainda n\xE3o foi adquirido.`;
    if (def.requiresCircle && c2.surface !== "circle")
      return "Esta criatura exige um c\xEDrculo m\xE1gico na c\xE9lula.";
    if (c2.mode !== "summon") return "A c\xE9lula ainda tem um slime: limpe-a com clear_tile().";
    if (c2.mon) return "A c\xE9lula j\xE1 est\xE1 ocupada.";
    if (this.workReserved()) return "A c\xE9lula est\xE1 reservada.";
    for (const k of RESOURCE_IDS)
      if (this.availableStock(k) < (def.summonCost[k] ?? 0)) return `Faltam ${k}.`;
    return null;
  }
  canSummon(type) {
    return this.summonBlock(type) === null;
  }
  // ---------- ações ----------
  workReserved() {
    return !!this.state.guild && this.guildServices.tileBusy(this.state.x, this.state.y);
  }
  attack(target) {
    const s2 = this.state;
    if (!this.has("attack")) return { ok: false, ticks: CONFIG.costs.invalid };
    if (this.state.hero.hp <= 0) return { ok: false, ticks: CONFIG.costs.invalid };
    if (s2.dun.active) return this.dunSys.attack();
    if (s2.enc?.active) return this.encSys.attack(target);
    if (this.state.training.active) return this.attackTraining();
    if (this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const c2 = this.cell;
    if (c2.mon) return this.attackMonster(c2);
    if (c2.mode !== "slime" || !c2.alive) {
      this.emit({ type: "ATTACK_FAILED", tick: s2.tick, x: s2.x, y: s2.y });
      return { ok: false, ticks: this.scale(CONFIG.costs.attackMiss) };
    }
    const damage = Math.min(this.prodDamage(), c2.hp);
    c2.hp -= damage;
    this.emit({ type: "ENTITY_ATTACKED", tick: s2.tick, x: s2.x, y: s2.y, damage });
    if (c2.hp <= 0) this.defeat(c2);
    return { ok: true, ticks: this.act(CONFIG.costs.attack) };
  }
  collect() {
    const s2 = this.state;
    if (this.blocked()) return { ok: false, ticks: CONFIG.costs.invalid };
    if (!this.has("collect") || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const c2 = this.cell;
    if (!hasLoot(c2.loot)) {
      this.emit({ type: "COLLECT_FAILED", tick: s2.tick });
      return { ok: false, ticks: CONFIG.costs.invalid };
    }
    const got = c2.loot;
    const { coins, jelly } = got;
    let rest;
    for (const k of RESOURCE_IDS) {
      const v = got[k];
      if (v === 0) continue;
      got[k] = 0;
      this.deposit(
        k,
        k === "jelly" && this.endgame.hasRule("scarce_resources") ? Math.max(1, v - Math.floor(v / 4)) : v
      );
      if (k !== "coins" && k !== "jelly") (rest ??= {})[k] = v;
    }
    this.stats.crystalsCollected += rest?.crystals ?? 0;
    this.emit({ type: "RESOURCE_COLLECTED", tick: s2.tick, x: s2.x, y: s2.y, coins, jelly, extra: rest });
    if (c2.mon?.state === "DEFEATED") c2.mon = null;
    return { ok: true, ticks: this.act(CONFIG.costs.collect, this.gear.collectCut) };
  }
  move(d) {
    const s2 = this.state;
    if (s2.dun.active) return this.dunSys.move(DIR_LIST.indexOf(d));
    if (s2.enc?.active)
      return this.has("movement") ? this.encSys.move(d) : { ok: false, ticks: CONFIG.costs.invalid };
    if (this.blocked()) return { ok: false, ticks: CONFIG.costs.invalid };
    if (!this.has("movement")) return { ok: false, ticks: CONFIG.costs.invalid };
    const from = { x: s2.x, y: s2.y };
    const { dx, dy } = DIRECTIONS[d];
    const nx = mod(s2.x + dx, s2.w);
    const ny = mod(s2.y + dy, s2.h);
    const wrapped = s2.x + dx !== nx || s2.y + dy !== ny;
    s2.x = nx;
    s2.y = ny;
    this.emit({ type: "MOVED", tick: s2.tick, from, to: { x: nx, y: ny }, direction: d, wrapped });
    return { ok: true, ticks: this.act(CONFIG.costs.move, this.gear.moveCut) };
  }
  /** Prepara um círculo mágico. Repetir não faz nada (e custa só 1 tick). */
  prepareCircle() {
    const s2 = this.state;
    if (this.blocked() || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const c2 = this.cell;
    if (!this.has("circle") || c2.surface === "circle") return { ok: false, ticks: CONFIG.costs.invalid };
    c2.surface = "circle";
    this.emit({ type: "CIRCLE_PREPARED", tick: s2.tick, x: s2.x, y: s2.y });
    return { ok: true, ticks: CONFIG.costs.prepareCircle };
  }
  /**
   * Invoca uma criatura. Valida tudo ANTES de cobrar (atômico); falha = 1 tick e nenhum material consumido.
   * O resultado do sorteio (falha de materialização, intensidade, valor, ressonância) nasce aqui e fica no estado.
   */
  summon(type) {
    const s2 = this.state;
    if (this.blocked()) return { ok: false, ticks: CONFIG.costs.invalid };
    if (this.summonBlock(type) !== null) return { ok: false, ticks: CONFIG.costs.invalid };
    const def = enemyDef(type);
    const c2 = this.cell;
    this.spend(def.summonCost);
    const draw = () => {
      const [r, rng] = nextRandom(s2.rng);
      s2.rng = rng;
      return r;
    };
    const E2 = CONFIG.enemies;
    const m2 = {
      id: s2.nextId++,
      type,
      state: def.materializationTicks > 0 ? "MATERIALIZING" : "READY",
      hp: def.maxHealth,
      readyAt: s2.tick + def.materializationTicks,
      work: def.materializationTicks * 1e3,
      willFail: false,
      power: 0,
      fusion: null,
      cat: false,
      corrupt: false,
      syn: null
    };
    if (type === "Golem") m2.willFail = draw() < E2.golem.failChance;
    else if (type === "EnergyElemental")
      m2.power = E2.energy.minIntensity + Math.floor(draw() * (E2.energy.maxIntensity - E2.energy.minIntensity + 1));
    else if (type === "RuneGuardian") m2.power = Math.floor(draw() * E2.rune.values);
    else if (type === "CrystalElemental") {
      const around2 = this.neighbors(s2.x, s2.y);
      if (around2.length) {
        const n = around2[Math.floor(draw() * around2.length)];
        m2.syn = { type: "Skeleton", x: n.x, y: n.y, used: false };
      }
    }
    c2.mon = m2;
    this.stats.summons++;
    this.emit({ type: "SUMMON_STARTED", tick: s2.tick, x: s2.x, y: s2.y, enemy: type });
    if (type === "Skeleton") this.noteIsolation();
    return {
      ok: true,
      ticks: Math.max(1, Math.round(CONFIG.costs.summon * (1e3 - this.gear.summonCut) / 1e3))
    };
  }
  /**
   * Limpa a célula (sem reembolso de materiais, sem recompensas):
   *  - célula de slime        → vira célula de invocação, vazia (o slime some; o chão fica);
   *  - criatura (qualquer estado, menos fusão) → removida; célula de invocação vazia;
   *  - célula de invocação vazia → volta a produzir slimes (o slime renasce em breve).
   * Membros de uma fusão não podem ser limpos: derrote o colosso.
   */
  clearTile() {
    const s2 = this.state;
    if (this.blocked() || this.workReserved()) return { ok: false, ticks: CONFIG.costs.invalid };
    const c2 = this.cell;
    if (!this.has("tile_clear") || c2.mon?.state === "FUSION_MEMBER")
      return { ok: false, ticks: CONFIG.costs.invalid };
    if (c2.mode === "slime") {
      c2.mode = "summon";
      c2.alive = false;
      c2.respawnAt = NEVER;
      this.emit({ type: "TILE_CLEARED", tick: s2.tick, x: s2.x, y: s2.y, toSlime: false });
    } else if (c2.mon) {
      if (c2.mon.state === "FAILED") this.stats.replacedFailed++;
      c2.mon = null;
      this.emit({ type: "TILE_CLEARED", tick: s2.tick, x: s2.x, y: s2.y, toSlime: false });
    } else {
      c2.mode = "slime";
      c2.alive = false;
      c2.respawnAt = s2.tick + CONFIG.slime.originRespawn;
      this.emit({ type: "TILE_CLEARED", tick: s2.tick, x: s2.x, y: s2.y, toSlime: true });
    }
    return { ok: true, ticks: this.act(CONFIG.costs.clearTile, this.gear.tileCut) };
  }
  /** Troca o guardião atual com o vizinho físico. Atômico; preserva as duas identidades. */
  swap(d) {
    const s2 = this.state;
    const bad2 = { ok: false, ticks: CONFIG.costs.invalid };
    if (!this.has("swap") || this.blocked()) return bad2;
    const n = this.neighbor(s2.x, s2.y, d);
    const a = this.cell.mon;
    const b = n?.cell.mon;
    if (!n || !a || !b || this.workReserved() || this.guildServices.tileBusy(n.x, n.y)) return bad2;
    if (a.type !== "RuneGuardian" || b.type !== "RuneGuardian") return bad2;
    if (a.state !== "READY" || b.state !== "READY") return bad2;
    this.cell.mon = b;
    n.cell.mon = a;
    this.emit({ type: "SWAPPED", tick: s2.tick, a: { x: s2.x, y: s2.y }, b: { x: n.x, y: n.y } });
    return { ok: true, ticks: this.act(CONFIG.costs.swap, this.gear.tileCut) };
  }
  // ---------- combate contra criaturas invocadas ----------
  attackMonster(c2) {
    const s2 = this.state;
    const m2 = c2.mon;
    if (m2.state !== "READY" && m2.state !== "FUSION_MEMBER") {
      this.emit({ type: "ATTACK_FAILED", tick: s2.tick, x: s2.x, y: s2.y });
      return { ok: false, ticks: this.scale(CONFIG.costs.attackMiss) };
    }
    const ticks = this.act(CONFIG.costs.attack);
    if (m2.type === "Golem" && m2.state === "READY") this.tryFuse(s2.x, s2.y);
    if (m2.state === "FUSION_MEMBER") {
      this.attackFusion(m2);
      return { ok: true, ticks };
    }
    if (m2.type === "RuneGuardian" && this.boardReady()) {
      this.chainReaction(c2);
      return { ok: true, ticks };
    }
    const E2 = CONFIG.enemies;
    const n = m2.type === "Skeleton" ? this.neighbors(s2.x, s2.y).filter(
      (q) => q.cell.mon?.type === "Skeleton" && q.cell.mon.state === "READY"
    ).length : 0;
    const raw = n ? Math.max(1, Math.floor(this.prodDamage() / (1 + E2.skeleton.resistPerNeighbor * n))) : this.prodDamage();
    const damage = Math.min(raw, m2.hp);
    m2.hp -= damage;
    this.emit({ type: "ENTITY_ATTACKED", tick: s2.tick, x: s2.x, y: s2.y, damage });
    if (m2.hp <= 0) this.defeatMonster(c2, s2.x, s2.y);
    return { ok: true, ticks };
  }
  gain(c2, r) {
    for (const k of RESOURCE_IDS) c2.loot[k] += r[k] ?? 0;
  }
  defeatMonster(c2, x, y) {
    const s2 = this.state;
    const m2 = c2.mon;
    const def = enemyDef(m2.type);
    const reward = { ...def.rewards };
    let bonus;
    if (m2.type === "EnergyElemental") {
      reward.energy = m2.power;
      const elig = this.eligibleEnergy();
      const max = Math.max(...elig.map((e2) => e2.power));
      if (elig.length >= CONFIG.enemies.energy.minEligible && m2.power === max) {
        reward.energy = m2.power * CONFIG.enemies.energy.multiplier;
        bonus = "energy";
        this.stats.energyBonuses++;
        this.stats.energyStreak++;
        this.stats.maxEnergyStreak = Math.max(this.stats.maxEnergyStreak, this.stats.energyStreak);
      } else this.stats.energyStreak = 0;
    }
    if (m2.type === "CrystalElemental" && m2.syn && !m2.syn.used) {
      const at2 = this.cellAt(m2.syn.x, m2.syn.y)?.mon;
      m2.syn.used = true;
      if (at2 && at2.type === m2.syn.type && at2.state === "READY" && !at2.corrupt) {
        reward.crystals = (reward.crystals ?? 0) * CONFIG.enemies.resonanceMultiplier;
        bonus = "resonance";
        this.stats.resonanceBonuses++;
      }
    }
    if (m2.corrupt) {
      for (const k of Object.keys(reward))
        if (k !== "coins") reward[k] = Math.floor((reward[k] ?? 0) / 2);
      reward.essence = CONFIG.catalyst.essence[m2.type] ?? 0;
      this.stats.corruptedKills++;
    }
    m2.state = "DEFEATED";
    m2.hp = 0;
    this.gain(c2, reward);
    this.stats.monsterKills[m2.type] = (this.stats.monsterKills[m2.type] ?? 0) + 1;
    const { coins, jelly, ...rest } = c2.loot;
    this.emit({ type: "LOOT_DROPPED", tick: s2.tick, x, y, coins, jelly, extra: rest });
    this.emit({ type: "MONSTER_DEFEATED", tick: s2.tick, x, y, enemy: m2.type, ...bonus ? { bonus } : {} });
    this.gainXp(def.xp);
  }
  eligibleEnergy() {
    return this.state.cells.map((c2) => c2.mon).filter((m2) => !!m2 && m2.type === "EnergyElemental" && m2.state === "READY" && !m2.corrupt);
  }
  /** Esqueletos vivos sem nenhum par cardinalmente adjacente (objetivo de formação). */
  noteIsolation() {
    const s2 = this.state;
    const live2 = [];
    for (let i = 0; i < s2.cells.length; i++) {
      const m2 = s2.cells[i].mon;
      if (m2?.type === "Skeleton" && (m2.state === "MATERIALIZING" || m2.state === "READY"))
        live2.push([i % s2.w, Math.floor(i / s2.w)]);
    }
    const adj = live2.some(([ax, ay]) => live2.some(([bx, by]) => Math.abs(ax - bx) + Math.abs(ay - by) === 1));
    if (!adj) this.stats.isolatedSkeletons = Math.max(this.stats.isolatedSkeletons, live2.length);
  }
  // ---------- fusão de golens ----------
  isFusible(x, y) {
    const m2 = this.cellAt(x, y)?.mon;
    return !!m2 && m2.type === "Golem" && m2.state === "READY" && m2.fusion === null && !m2.corrupt && !this.guildServices.tileBusy(x, y);
  }
  /**
   * Tenta fundir golens ao redor de (cx, cy). Avaliada só quando um golem é atacado (não a cada tick).
   * Regra de sobreposição: o MAIOR quadrado que contém a célula e está completo; empate pela menor (y, x) do canto sudoeste.
   */
  tryFuse(cx, cy) {
    const s2 = this.state;
    const max = Math.min(CONFIG.enemies.golem.maxFusion, s2.w, s2.h);
    for (let n = max; n >= 2; n--) {
      for (let y0 = Math.max(0, cy - n + 1); y0 <= Math.min(cy, s2.h - n); y0++) {
        for (let x0 = Math.max(0, cx - n + 1); x0 <= Math.min(cx, s2.w - n); x0++) {
          let ok = true;
          for (let yy = y0; ok && yy < y0 + n; yy++)
            for (let xx = x0; xx < x0 + n; xx++)
              if (!this.isFusible(xx, yy)) {
                ok = false;
                break;
              }
          if (!ok) continue;
          const f = {
            id: s2.nextId++,
            size: n,
            ax: x0,
            ay: y0,
            maxHp: CONFIG.enemies.golem.hp * n * n,
            hp: CONFIG.enemies.golem.hp * n * n
          };
          for (let yy = y0; yy < y0 + n; yy++)
            for (let xx = x0; xx < x0 + n; xx++) {
              const m2 = this.cellAt(xx, yy).mon;
              m2.state = "FUSION_MEMBER";
              m2.fusion = f.id;
            }
          s2.fusions = [...s2.fusions, f];
          this.emit({ type: "FUSION_FORMED", tick: s2.tick, id: f.id, size: n, ax: x0, ay: y0 });
          return f;
        }
      }
    }
    return null;
  }
  attackFusion(m2) {
    const s2 = this.state;
    const f = this.fusionOf(m2);
    const damage = Math.min(this.prodDamage(), f.hp);
    f.hp -= damage;
    this.emit({ type: "ENTITY_ATTACKED", tick: s2.tick, x: s2.x, y: s2.y, damage });
    if (f.hp > 0) return;
    const n = f.size;
    const cores = fusionCores(n);
    for (let yy = f.ay; yy < f.ay + n; yy++)
      for (let xx = f.ax; xx < f.ax + n; xx++) {
        const c2 = this.cellAt(xx, yy);
        if (xx === f.ax && yy === f.ay) {
          c2.mon.state = "DEFEATED";
          c2.mon.fusion = null;
          c2.mon.hp = 0;
          this.gain(c2, { cores, coins: 2 * n * n });
        } else c2.mon = null;
      }
    s2.fusions = s2.fusions.filter((q) => q.id !== f.id);
    this.stats.maxFusionDefeated = Math.max(this.stats.maxFusionDefeated, n);
    this.stats.monsterKills["Golem"] = (this.stats.monsterKills["Golem"] ?? 0) + 1;
    const anchor = this.cellAt(f.ax, f.ay);
    const { coins, jelly, ...rest } = anchor.loot;
    this.emit({ type: "LOOT_DROPPED", tick: s2.tick, x: f.ax, y: f.ay, coins, jelly, extra: rest });
    this.emit({ type: "FUSION_DEFEATED", tick: s2.tick, id: f.id, size: n, ax: f.ax, ay: f.ay, cores });
    this.gainXp(enemyDef("Golem").xp * n * n);
  }
  // ---------- guardiões rúnicos ----------
  /** Tabuleiro completo (todas as células) de guardiões prontos e ordenado em AMBAS as dimensões. Mínimo 2×2. */
  boardReady() {
    const s2 = this.state;
    if (s2.w < 2 || s2.h < 2) return false;
    const val = (x, y) => {
      const m2 = this.cellAt(x, y)?.mon;
      return m2 && m2.type === "RuneGuardian" && m2.state === "READY" && !m2.corrupt && !this.guildServices.tileBusy(x, y) ? m2.power : null;
    };
    for (let y = 0; y < s2.h; y++)
      for (let x = 0; x < s2.w; x++) {
        const v = val(x, y);
        if (v === null) return false;
        const east = x + 1 < s2.w ? val(x + 1, y) : v;
        const north = y + 1 < s2.h ? val(x, y + 1) : v;
        if (east === null || north === null || v > east || v > north) return false;
      }
    return true;
  }
  chainReaction(hit2) {
    const s2 = this.state;
    const guardians = s2.w * s2.h;
    const runes = guardians * runeMultiplier(Math.min(s2.w, s2.h));
    for (const c2 of s2.cells) if (c2 !== hit2) c2.mon = null;
    hit2.mon.state = "DEFEATED";
    hit2.mon.hp = 0;
    this.gain(hit2, { runes, coins: guardians });
    this.stats.chainReactions++;
    this.stats.monsterKills["RuneGuardian"] = (this.stats.monsterKills["RuneGuardian"] ?? 0) + guardians;
    this.emit({ type: "CHAIN_REACTION", tick: s2.tick, size: Math.min(s2.w, s2.h), guardians, runes });
    const { coins, jelly, ...rest } = hit2.loot;
    this.emit({ type: "LOOT_DROPPED", tick: s2.tick, x: s2.x, y: s2.y, coins, jelly, extra: rest });
    this.gainXp(enemyDef("RuneGuardian").xp * guardians);
  }
  /** Compra atômica: valida tudo antes de alterar o estado. */
  buyBlock(id) {
    const s2 = this.state;
    const def = techById(id);
    if (!def) return "unknown";
    if (s2.techs.includes(id)) return "owned";
    if (def.requires.some((r) => !s2.techs.includes(r))) return "locked";
    if (def.minLevel && s2.level < def.minLevel) return "level";
    if (this.availableStock("coins") < def.cost.coins) return "poor";
    if (this.availableStock("jelly") < (def.cost.jelly ?? 0)) return "jelly";
    for (const k of RESOURCE_IDS) if (this.availableStock(k) < (def.cost[k] ?? 0)) return "materials";
    return null;
  }
  /** Compra atômica (a mesma validação para a interface e para unlock() no código). */
  buy(id) {
    const s2 = this.state;
    const block = this.buyBlock(id);
    if (block) return { ok: false, reason: block };
    const def = techById(id);
    this.spend({ ...def.cost });
    s2.techs = [...s2.techs, id];
    this.emit({ type: "TECHNOLOGY_UNLOCKED", tick: s2.tick, techId: id });
    const size = arenaSize(s2.techs);
    if (size > s2.w) this.expand(size);
    return { ok: true };
  }
  /** Expande a arena para n×n preservando células, posição e recursos. Células novas nascem determinísticas, sem recompensa. */
  expand(n) {
    const s2 = this.state;
    if (n <= s2.w && n <= s2.h) return;
    const cells = [];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const old = this.cellAt(x, y);
        if (old) cells.push(old);
        else {
          const [variant, rng] = nextRandom(s2.rng);
          s2.rng = rng;
          cells.push(newCell(variant));
        }
      }
    }
    s2.cells = cells;
    s2.w = n;
    s2.h = n;
    this.emit({ type: "ARENA_EXPANDED", tick: s2.tick, w: n, h: n });
  }
  /** Avalia objetivos com as estatísticas da execução atual. Retorna os recém-concluídos. */
  /**
   * Avaliação incremental. Os critérios são funções puras de `RunStats`, que só muda dentro de chamadas ao host
   * (ações/sensores), em `tick()` (bênção) e nos contadores do interpretador. Quem muda essas fontes marca
   * `objDirty`; sem marca, a avaliação seria idêntica à anterior e é pulada. `force` ignora a marca (fim da execução).
   */
  checkObjectivesIfDirty(stats) {
    if (!this.objDirty) {
      this.objSkipped++;
      return [];
    }
    return this.checkObjectives(stats);
  }
  /** Avaliador completo: percorre todos os objetivos pendentes (referência dos testes diferenciais). */
  checkObjectives(stats) {
    this.objDirty = false;
    this.objEvals++;
    const s2 = this.state;
    const done = [];
    if (this.openFor !== s2.objectives) {
      this.openFor = s2.objectives;
      const completed = new Set(s2.objectives);
      this.open = [];
      this.openRpg = [];
      this.openDun = [];
      for (const goal of OBJECTIVES) {
        if (completed.has(goal.id)) continue;
        if (goal.rpg) this.openRpg.push(goal);
        else if (goal.dun) this.openDun.push(goal);
        else this.open.push(goal);
      }
    }
    const rpg = this.rpgObj;
    const dun = this.dunObj;
    this.rpgObj = false;
    this.dunObj = false;
    this.completeObjectives(this.open, stats, done);
    if (rpg) this.completeObjectives(this.openRpg, stats, done);
    if (dun) this.completeObjectives(this.openDun, stats, done);
    if (done.length) this.objDirty = true;
    return done;
  }
  completeObjectives(list, stats, done) {
    for (const o of list) {
      if (!o.check(stats)) continue;
      this.finishObjective(o.id, o.reward);
      done.push(o.id);
    }
  }
  guildObjective(id) {
    if (this.state.guild?.members.length && !this.state.objectives.includes(id)) {
      this.finishObjective(id, GUILD_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }
  devObjective(id) {
    const tech = id === "dev_profile" ? "profiler" : "debugger";
    if (this.has(tech) && !this.state.objectives.includes(id)) {
      this.finishObjective(id, DEV_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }
  chalObjective(id) {
    if (this.has("challenge_hall") && CHAL_OBJECTIVES[id] && !this.state.objectives.includes(id)) {
      this.finishObjective(id, CHAL_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }
  endgameObjective(id) {
    if (!this.state.experimental && !this.state.objectives.includes(id)) {
      this.finishObjective(id, ENDGAME_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }
  baseObjective(id) {
    if (this.state.base && !this.state.objectives.includes(id)) {
      this.finishObjective(id, BASE_OBJECTIVES[id].reward);
      this.objDirty = true;
    }
  }
  finishObjective(id, reward) {
    const s2 = this.state;
    s2.objectives = [...s2.objectives, id];
    this.deposit("coins", reward);
    this.emit({ type: "OBJECTIVE_COMPLETED", tick: s2.tick, id, reward });
  }
  emit(e2) {
    if (this.state.endgame?.events?.active) this.endgame.observe(e2);
    if (this.state.guild?.members.length) {
      const { dun, enc: enc2, training } = this.state;
      e2.adventurerId = this.adventurerId;
      e2.contextId ??= dun.active ? `dungeon:${dun.active}` : enc2?.active ? `encounter:${this.isEncounterGuest ? 1 : this.adventurerId}:${enc2.id}` : training.active ? `training:${this.adventurerId}` : "production";
      if (e2.type === "DUN" && e2.kind === "enter" && this.state.guild.members.some((m2) => m2.dun.active !== null && m2.dun.active !== dun.active))
        this.guildObjective("guild_expeditions");
    }
    this.pending.push(e2);
  }
  drainEvents() {
    const out2 = this.pending;
    this.pending = [];
    return out2;
  }
  defeat(c2) {
    const s2 = this.state;
    const origin = s2.x === 0 && s2.y === 0;
    c2.alive = false;
    const intro = origin && !s2.introDone;
    const respawn = intro ? CONFIG.slime.introRespawn : origin ? CONFIG.slime.originRespawn : this.otherRespawn();
    const late = !intro && s2.endgame && (this.endgame.event?.type === "migration" || this.endgame.hasRule("slow_respawn")) ? 60 : 0;
    c2.respawnAt = s2.tick + respawn + late;
    this.emit({ type: "ENEMY_DEFEATED", tick: s2.tick, x: s2.x, y: s2.y, intro });
    if (intro) {
      s2.introDone = true;
      this.deposit("coins", CONFIG.rewards.intro.coins);
      this.emit({
        type: "RESOURCE_COLLECTED",
        tick: s2.tick,
        x: s2.x,
        y: s2.y,
        coins: CONFIG.rewards.intro.coins,
        jelly: 0
      });
    } else {
      const r = origin ? CONFIG.rewards.origin : CONFIG.rewards.other;
      c2.loot.coins += r.coins;
      c2.loot.jelly += r.jelly;
      this.emit({ type: "LOOT_DROPPED", tick: s2.tick, x: s2.x, y: s2.y, coins: r.coins, jelly: r.jelly });
    }
    this.gainXp(CONFIG.rewards.xp);
  }
  /** Respawn das demais células: 100..499 ticks, sorteio determinístico guardado no estado. */
  otherRespawn() {
    const [r, rng] = nextRandom(this.state.rng);
    this.state.rng = rng;
    return CONFIG.slime.otherRespawnMin + Math.floor(r * CONFIG.slime.otherRespawnSpread);
  }
  gainXp(amount) {
    const s2 = this.state;
    s2.xp += amount;
    this.emit({ type: "EXPERIENCE_GAINED", tick: s2.tick, amount });
    while (s2.xp >= CONFIG.xpToNext(s2.level)) {
      s2.xp -= CONFIG.xpToNext(s2.level);
      this.syncHero();
      s2.level++;
      this.invalidateStats();
      this.emit({ type: "LEVEL_UP", tick: s2.tick, level: s2.level });
    }
  }
};

// packages/engine/src/resources.ts
var defs = {
  coins: {
    description: "Moeda do reino. Paga conhecimentos.",
    category: "basico",
    icon: "\u25CF",
    origin: "Qualquer criatura derrotada",
    unit: "moedas",
    capped: false
  },
  jelly: {
    description: "Gelatina de slime. Base de toda invoca\xE7\xE3o.",
    category: "material",
    icon: "\u25CD",
    origin: "Slimes",
    unit: "unidades",
    capped: false
  },
  bones: {
    description: "Ossos de esqueleto.",
    category: "material",
    icon: "\u{1F9B4}",
    origin: "Esqueletos",
    unit: "unidades",
    unlockedBy: "skeleton",
    capped: false
  },
  crystals: {
    description: "Cristais de elementais.",
    category: "material",
    icon: "\u25C6",
    origin: "Elementais de Cristal",
    unit: "unidades",
    unlockedBy: "crystal",
    capped: false
  },
  cores: {
    description: "N\xFAcleos de pedra de golens fundidos.",
    category: "material",
    icon: "\u2B22",
    origin: "Golens",
    unit: "unidades",
    unlockedBy: "golem",
    capped: false
  },
  energy: {
    description: "Energia arcana: acelera a\xE7\xF5es do aventureiro.",
    category: "arcano",
    icon: "\u26A1",
    origin: "Elementais de Energia",
    unit: "unidades",
    unlockedBy: "energy",
    capped: true
  },
  runes: {
    description: "Runas ancestrais de guardi\xF5es ordenados.",
    category: "arcano",
    icon: "\u16B1",
    origin: "Guardi\xF5es R\xFAnicos",
    unit: "unidades",
    unlockedBy: "rune",
    capped: false
  },
  water: {
    description: "\xC1gua sagrada: acelera a materializa\xE7\xE3o.",
    category: "arcano",
    icon: "\u{1F4A7}",
    origin: "Fonte sagrada (passiva)",
    unit: "unidades",
    unlockedBy: "holy_spring",
    capped: true
  },
  catalyst: {
    description: "Catalisador arcano: reduz o trabalho de materializa\xE7\xE3o.",
    category: "arcano",
    icon: "\u2726",
    origin: "Fabrica\xE7\xE3o",
    unit: "unidades",
    unlockedBy: "catalysts",
    capped: false
  },
  essence: {
    description: "Ess\xEAncia corrompida de criaturas inst\xE1veis.",
    category: "corrompido",
    icon: "\u2623",
    origin: "Criaturas corrompidas",
    unit: "unidades",
    unlockedBy: "catalysts",
    capped: false
  },
  ancient: {
    description: "Metal raro dos tesouros de labirintos corrompidos. Paga conhecimentos e equipamentos de explora\xE7\xE3o.",
    category: "corrompido",
    icon: "\u2726",
    origin: "Tesouros de labirintos",
    unit: "unidades",
    unlockedBy: "maze_craft",
    capped: false
  }
};
var RESOURCES = RESOURCE_IDS.map((id) => ({
  id,
  name: RESOURCE_NAMES[id],
  constant: RESOURCE_ENUM[id],
  ...defs[id]
}));

// packages/scripting/src/languages.ts
var LANGUAGES = [
  {
    id: "python",
    name: "Python",
    className: "Guerreiro",
    extension: ".py",
    editor: "python",
    availability: "available"
  },
  {
    id: "javascript",
    name: "JavaScript",
    className: "Assassino",
    extension: ".js",
    editor: "javascript",
    availability: "planned"
  },
  {
    id: "java",
    name: "Java",
    className: "Paladino",
    extension: ".java",
    editor: "java",
    availability: "planned"
  },
  { id: "c", name: "C", className: "Guardi\xE3o", extension: ".c", editor: "c", availability: "planned" },
  {
    id: "cpp",
    name: "C++",
    className: "Arquimago",
    extension: ".cpp",
    editor: "cpp",
    availability: "planned"
  },
  { id: "go", name: "Go", className: "Necromante", extension: ".go", editor: "go", availability: "planned" },
  {
    id: "rust",
    name: "Rust",
    className: "Cavaleiro R\xFAnico",
    extension: ".rs",
    editor: "rust",
    availability: "planned"
  },
  {
    id: "csharp",
    name: "C#",
    className: "Feiticeiro",
    extension: ".cs",
    editor: "csharp",
    availability: "planned"
  }
];
var LEGACY_LANGUAGE = "python";
function languageDefinition(id) {
  return LANGUAGES.find((language) => language.id === id);
}
function assertLanguage(expected, actual) {
  if (actual !== expected)
    throw new Error(`Linguagem incompat\xEDvel com a execu\xE7\xE3o ${languageDefinition(expected)?.name}.`);
}

// packages/scripting/src/runtime.ts
var ObservationError = class extends Error {
};
var HostError = class extends Error {
};
function codeHash(code) {
  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

// packages/scripting/src/boundaryValue.ts
var BOUNDARY_LIMITS = { depth: 32, nodes: 16384, collection: 1e3, text: 2e3 };
var invalid = () => new HostError("Valor incompat\xEDvel com a fronteira de gameplay.");
var token = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
function copyBoundaryValue(input) {
  const ancestors = /* @__PURE__ */ new Set();
  let remaining = BOUNDARY_LIMITS.nodes;
  const array = (data) => {
    if (!Array.isArray(data) || data.length > BOUNDARY_LIMITS.collection) throw invalid();
    return Array.from({ length: data.length }, (_, index2) => {
      const field = Object.getOwnPropertyDescriptor(data, index2);
      if (!field || !("value" in field)) throw invalid();
      return field.value;
    });
  };
  const copy = (data, depth) => {
    if (--remaining < 0 || depth > BOUNDARY_LIMITS.depth) throw invalid();
    if (data === null || typeof data === "boolean") return data;
    if (typeof data === "number" && Number.isSafeInteger(data)) return data;
    if (typeof data === "string" && data.length <= BOUNDARY_LIMITS.text) return data;
    if (!data || typeof data !== "object" || ancestors.has(data)) throw invalid();
    const prototype = Object.getPrototypeOf(data);
    if (prototype !== Object.prototype && prototype !== null) throw invalid();
    const fields = Object.getOwnPropertyDescriptors(data);
    const own = (key2) => Object.hasOwn(fields, key2) && "value" in fields[key2] ? fields[key2].value : void 0;
    const kind = own("kind");
    const exact = (count) => Reflect.ownKeys(fields).length === count;
    if (kind === "float" && exact(2)) {
      const value = own("value");
      if (typeof value === "number" && Number.isFinite(value)) return { kind, value };
    }
    if (kind === "enum" && exact(3)) {
      const namespace = own("namespace");
      const name = own("name");
      if (typeof namespace === "string" && typeof name === "string" && token.test(namespace) && token.test(name))
        return { kind, namespace, name };
    }
    if (kind === "coordinate" && exact(3)) {
      const x = own("x");
      const y = own("y");
      if (typeof x === "number" && typeof y === "number" && Number.isSafeInteger(x) && Number.isSafeInteger(y))
        return { kind, x, y };
    }
    if (!exact(2)) throw invalid();
    ancestors.add(data);
    try {
      if (kind === "list" || kind === "tuple" || kind === "set")
        return { kind, items: array(own("items")).map((item) => copy(item, depth + 1)) };
      if (kind === "map")
        return {
          kind,
          items: array(own("items")).map((entry) => {
            const pair = array(entry);
            if (pair.length !== 2) throw invalid();
            return [copy(pair[0], depth + 1), copy(pair[1], depth + 1)];
          })
        };
      throw invalid();
    } finally {
      ancestors.delete(data);
    }
  };
  return copy(input, 0);
}

// packages/scripting/src/types.ts
var ScriptError = class extends Error {
  constructor(diagnostic) {
    super(diagnostic.message);
    this.diagnostic = diagnostic;
  }
  diagnostic;
};
var fail2 = (kind, message, p) => new ScriptError({ kind, message, line: p.line, column: p.column });

// packages/scripting/src/values.ts
var LIMITS = {
  collection: 1e3,
  string: 2e3,
  callDepth: 40,
  recursionDepth: 128,
  variables: 200,
  maxInt: Number.MAX_SAFE_INTEGER,
  maxExponent: 1e3
};
var PyFloat = class {
  constructor(v) {
    this.v = v;
  }
  v;
};
var PyList = class {
  constructor(items) {
    this.items = items;
  }
  items;
};
var PyTuple = class {
  constructor(items) {
    this.items = items;
  }
  items;
};
var PyRange = class {
  constructor(start, stop, step2) {
    this.start = start;
    this.stop = stop;
    this.step = step2;
  }
  start;
  stop;
  step;
};
var PyDict = class {
  map = /* @__PURE__ */ new Map();
};
var PySet = class {
  map = /* @__PURE__ */ new Map();
};
var PyEnum = class {
  constructor(type, name) {
    this.type = type;
    this.name = name;
  }
  type;
  name;
};
var PyFunc = class {
  constructor(name, params, body) {
    this.name = name;
    this.params = params;
    this.body = body;
  }
  name;
  params;
  body;
};
var ValueError = class extends Error {
};
var bad = (m2) => new ValueError(m2);
function typeName(v) {
  if (v === null) return "None";
  switch (typeof v) {
    case "boolean":
      return "bool";
    case "number":
      return "int";
    case "string":
      return "str";
  }
  if (v instanceof PyFloat) return "float";
  if (v instanceof PyList) return "list";
  if (v instanceof PyTuple) return "tuple";
  if (v instanceof PyDict) return "dict";
  if (v instanceof PySet) return "set";
  if (v instanceof PyRange) return "range";
  if (v instanceof PyEnum) return v.type;
  return "fun\xE7\xE3o";
}
function truthy(v) {
  if (v === null) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") return v.length > 0;
  if (v instanceof PyFloat) return v.v !== 0;
  if (v instanceof PyList || v instanceof PyTuple) return v.items.length > 0;
  if (v instanceof PyDict || v instanceof PySet) return v.map.size > 0;
  if (v instanceof PyRange) return rangeLen(v) > 0;
  return true;
}
function rangeLen(r) {
  const n = r.step > 0 ? Math.ceil((r.stop - r.start) / r.step) : Math.ceil((r.start - r.stop) / -r.step);
  return Math.max(0, n);
}
function asNum(v) {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof PyFloat) return v.v;
  return null;
}
function floatRepr(n) {
  if (Number.isInteger(n) && Math.abs(n) < 1e16) return n.toFixed(1);
  return String(n);
}
function quote(s2) {
  const q = s2.includes("'") && !s2.includes('"') ? '"' : "'";
  const body = s2.replaceAll("\\", "\\\\").replaceAll("\n", "\\n").replaceAll("	", "\\t");
  return q + (q === "'" ? body.replaceAll("'", "\\'") : body) + q;
}
var MAX_VALUE_DEPTH = 128;
function repr(v, budget = { n: 200 }, parents = []) {
  if (budget.n <= 0) return "\u2026";
  const nested = v instanceof PyList || v instanceof PyTuple || v instanceof PyDict || v instanceof PySet;
  if (nested) {
    if (parents.length >= MAX_VALUE_DEPTH) return "\u2026";
    if (parents.includes(v)) return v instanceof PyList ? "[...]" : v instanceof PyTuple ? "(...)" : "{...}";
    parents.push(v);
  }
  let out2;
  if (v === null) out2 = "None";
  else if (typeof v === "boolean") out2 = v ? "True" : "False";
  else if (typeof v === "number") out2 = String(v);
  else if (typeof v === "string") out2 = quote(v);
  else if (v instanceof PyFloat) out2 = floatRepr(v.v);
  else if (v instanceof PyList) out2 = "[" + v.items.map((x) => repr(x, budget, parents)).join(", ") + "]";
  else if (v instanceof PyTuple)
    out2 = "(" + v.items.map((x) => repr(x, budget, parents)).join(", ") + (v.items.length === 1 ? "," : "") + ")";
  else if (v instanceof PyDict)
    out2 = "{" + [...v.map.values()].map(([k, x]) => repr(k, budget, parents) + ": " + repr(x, budget, parents)).join(", ") + "}";
  else if (v instanceof PySet)
    out2 = v.map.size ? "{" + [...v.map.values()].map((x) => repr(x, budget, parents)).join(", ") + "}" : "set()";
  else if (v instanceof PyRange)
    out2 = v.step === 1 ? `range(${v.start}, ${v.stop})` : `range(${v.start}, ${v.stop}, ${v.step})`;
  else if (v instanceof PyEnum) out2 = `${v.type}.${v.name}`;
  else out2 = `<fun\xE7\xE3o ${v.name}>`;
  if (nested) parents.pop();
  budget.n -= out2.length;
  return out2;
}
var str = (v) => typeof v === "string" ? v : repr(v);
function hashKey(v, depth = 0) {
  if (v === null) return "N";
  if (typeof v === "boolean") return "n:" + (v ? 1 : 0);
  if (typeof v === "number") return "n:" + v;
  if (typeof v === "string") return "s" + JSON.stringify(v);
  if (v instanceof PyFloat) return "n:" + v.v;
  if (v instanceof PyEnum) return `e:${v.type}.${v.name}`;
  if (v instanceof PyTuple) {
    if (depth >= MAX_VALUE_DEPTH) throw bad("Tupla aninhada demais para usar como chave.");
    const parts = [];
    for (const x of v.items) {
      const k = hashKey(x, depth + 1);
      if (k === null) return null;
      parts.push(k);
    }
    return "t(" + parts.join(",") + ")";
  }
  return null;
}
function keyOf(v) {
  const k = hashKey(v);
  if (k === null)
    throw bad(
      `O tipo ${typeName(v)} n\xE3o pode ser chave de dicion\xE1rio nem item de conjunto (n\xE3o \xE9 imut\xE1vel).`
    );
  return k;
}
var seqEq = (a, b, depth) => a.length === b.length && a.every((x, i) => eq(x, b[i], depth + 1));
function eq(a, b, depth = 0) {
  const x = asNum(a), y = asNum(b);
  if (x !== null && y !== null) return x === y;
  if (a === null || b === null) return a === b;
  if (typeof a === "string" || typeof b === "string") return a === b;
  if (a === b) return true;
  if (depth >= MAX_VALUE_DEPTH) throw bad("Compara\xE7\xE3o excedeu a profundidade m\xE1xima.");
  if (a instanceof PyList && b instanceof PyList) return seqEq(a.items, b.items, depth);
  if (a instanceof PyTuple && b instanceof PyTuple) return seqEq(a.items, b.items, depth);
  if (a instanceof PyDict && b instanceof PyDict) {
    if (a.map.size !== b.map.size) return false;
    for (const [k, [, va]] of a.map) {
      const e2 = b.map.get(k);
      if (!e2 || !eq(va, e2[1], depth + 1)) return false;
    }
    return true;
  }
  if (a instanceof PySet && b instanceof PySet) {
    if (a.map.size !== b.map.size) return false;
    for (const k of a.map.keys()) if (!b.map.has(k)) return false;
    return true;
  }
  if (a instanceof PyEnum && b instanceof PyEnum) return a.type === b.type && a.name === b.name;
  return a === b;
}
function compare(a, b, depth = 0) {
  const x = asNum(a), y = asNum(b);
  if (x !== null && y !== null) return x < y ? -1 : x > y ? 1 : 0;
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  if (a instanceof PyList && b instanceof PyList || a instanceof PyTuple && b instanceof PyTuple) {
    if (a === b) return 0;
    if (depth >= MAX_VALUE_DEPTH) throw bad("Compara\xE7\xE3o excedeu a profundidade m\xE1xima.");
    const n = Math.min(a.items.length, b.items.length);
    for (let i = 0; i < n; i++) {
      const c2 = compare(a.items[i], b.items[i], depth + 1);
      if (c2) return c2;
    }
    return a.items.length - b.items.length;
  }
  throw bad(`N\xE3o \xE9 poss\xEDvel comparar ${typeName(a)} com ${typeName(b)} usando < ou >.`);
}
function contains(container, item) {
  if (typeof container === "string") {
    if (typeof item !== "string")
      throw bad(`Em um texto s\xF3 \xE9 poss\xEDvel procurar outro texto, n\xE3o ${typeName(item)}.`);
    return container.includes(item);
  }
  if (container instanceof PyList || container instanceof PyTuple)
    return container.items.some((x) => eq(x, item));
  if (container instanceof PyDict) return container.map.has(keyOf(item));
  if (container instanceof PySet) return container.map.has(keyOf(item));
  if (container instanceof PyRange) {
    const n = asNum(item);
    if (n === null || !Number.isInteger(n)) return false;
    const { start, stop, step: step2 } = container;
    return (step2 > 0 ? n >= start && n < stop : n <= start && n > stop) && (n - start) % step2 === 0;
  }
  throw bad(`O operador 'in' n\xE3o funciona com ${typeName(container)}.`);
}
function* iterate(v) {
  if (v instanceof PyList) {
    for (let i = 0; i < v.items.length; i++) yield v.items[i];
  } else if (v instanceof PyTuple) yield* v.items;
  else if (typeof v === "string") yield* v;
  else if (v instanceof PyDict) yield* [...v.map.values()].map(([k]) => k);
  else if (v instanceof PySet) yield* [...v.map.values()];
  else if (v instanceof PyRange) {
    const n = rangeLen(v);
    for (let i = 0; i < n; i++) yield v.start + i * v.step;
  } else throw bad(`${typeName(v)} n\xE3o pode ser percorrido com for (n\xE3o \xE9 uma cole\xE7\xE3o).`);
}
function length(v) {
  if (typeof v === "string") return v.length;
  if (v instanceof PyList || v instanceof PyTuple) return v.items.length;
  if (v instanceof PyDict || v instanceof PySet) return v.map.size;
  if (v instanceof PyRange) return rangeLen(v);
  throw bad(`len() n\xE3o funciona com ${typeName(v)}.`);
}

// packages/scripting/src/interp.ts
var PURE_BUILTINS = ["len", "range", "set", "print"];
var NEW_BUILTINS = ["min", "max", "sorted", "abs", "sum", "list", "tuple", "str"];
var PURE_SET = new Set(PURE_BUILTINS);
var NEW_SET = new Set(NEW_BUILTINS);
var rt = (msg, p) => fail2("runtime", msg, p);
function checkInt(n, p) {
  if (!Number.isSafeInteger(n))
    throw rt(`O resultado passou do limite de n\xFAmeros inteiros (\xB1${LIMITS.maxInt}).`, p);
  return n;
}
function checkFloat(n, p) {
  if (!Number.isFinite(n)) throw rt("O resultado n\xE3o \xE9 um n\xFAmero v\xE1lido (grande demais ou indefinido).", p);
  return new PyFloat(n);
}
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
  return d[a.length][b.length];
}
function suggest(name, options, suffix = "") {
  let best = null;
  let bd = 3;
  for (const o of options) {
    const d = lev(name, o);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best ? ` Voc\xEA quis dizer ${best}${suffix}?` : "";
}
var wrap = (f, p) => {
  try {
    return f();
  } catch (e2) {
    throw e2 instanceof ValueError ? rt(e2.message, p) : e2;
  }
};
var limitStr = (s2, p) => {
  if (s2.length > LIMITS.string)
    throw rt(`O texto ficou grande demais (m\xE1ximo de ${LIMITS.string} caracteres).`, p);
  return s2;
};
var limitList = (l, p) => {
  if (l.items.length > LIMITS.collection)
    throw rt(`A lista ficou grande demais (m\xE1ximo de ${LIMITS.collection} itens).`, p);
  return l;
};
function binop(op, l, r, p) {
  const bothNum = asNum(l) !== null && asNum(r) !== null;
  if (op === "+") {
    if (typeof l === "string" && typeof r === "string") return limitStr(l + r, p);
    if (l instanceof PyList && r instanceof PyList) return limitList(new PyList([...l.items, ...r.items]), p);
    if (l instanceof PyTuple && r instanceof PyTuple) return new PyTuple([...l.items, ...r.items]);
  }
  if (op === "*" && !bothNum) {
    const rn = typeof r === "number" ? r : null;
    const [seq, n] = rn !== null ? [l, rn] : [r, typeof l === "number" ? l : null];
    if (n !== null) {
      const k = Math.max(0, n);
      if (typeof seq === "string") {
        if (seq.length * k > LIMITS.string) throw rt("O texto ficaria grande demais.", p);
        return seq.repeat(k);
      }
      if (seq instanceof PyList || seq instanceof PyTuple) {
        if (seq.items.length * k > LIMITS.collection) throw rt("A cole\xE7\xE3o ficaria grande demais.", p);
        const items = Array.from({ length: k }, () => seq.items).flat();
        return seq instanceof PyList ? new PyList(items) : new PyTuple(items);
      }
    }
  }
  if (!bothNum) throw rt(`N\xE3o \xE9 poss\xEDvel usar '${op}' entre ${typeName(l)} e ${typeName(r)}.`, p);
  const a = asNum(l);
  const b = asNum(r);
  const isF = l instanceof PyFloat || r instanceof PyFloat;
  switch (op) {
    case "+":
      return isF ? checkFloat(a + b, p) : checkInt(a + b, p);
    case "-":
      return isF ? checkFloat(a - b, p) : checkInt(a - b, p);
    case "*":
      return isF ? checkFloat(a * b, p) : checkInt(a * b, p);
    case "/":
      if (b === 0) throw rt("Divis\xE3o por zero.", p);
      return checkFloat(a / b, p);
    case "//":
    case "%": {
      if (b === 0) throw rt(op === "//" ? "Divis\xE3o inteira por zero." : "M\xF3dulo por zero.", p);
      let m2 = a % b;
      if (m2 !== 0 && m2 < 0 !== b < 0) m2 += b;
      if (op === "%") return isF ? checkFloat(m2, p) : m2;
      return isF ? checkFloat(Math.floor(a / b), p) : checkInt((a - m2) / b, p);
    }
    case "**": {
      if (!isF && b >= 0) {
        if (Math.abs(a) > 1 && b > LIMITS.maxExponent) throw rt("Pot\xEAncia grande demais.", p);
        const big = BigInt(a) ** BigInt(b);
        if (big > BigInt(LIMITS.maxInt) || big < -BigInt(LIMITS.maxInt))
          throw rt(`O resultado passou do limite de n\xFAmeros inteiros (\xB1${LIMITS.maxInt}).`, p);
        return Number(big);
      }
      if (a === 0 && b < 0) throw rt("Zero n\xE3o pode ser elevado a um expoente negativo.", p);
      return checkFloat(Math.pow(a, b), p);
    }
  }
}
function cmp(op, l, r, p) {
  return wrap(() => {
    switch (op) {
      case "==":
        return eq(l, r);
      case "!=":
        return !eq(l, r);
      case "<":
        return compare(l, r) < 0;
      case ">":
        return compare(l, r) > 0;
      case "<=":
        return compare(l, r) <= 0;
      case ">=":
        return compare(l, r) >= 0;
      case "in":
        return contains(r, l);
      default:
        return !contains(r, l);
    }
  }, p);
}
var keyAt = (v, p) => wrap(() => keyOf(v), p);
function index(target, idx, p) {
  if (target instanceof PyDict) {
    const e2 = target.map.get(keyAt(idx, p));
    if (!e2) throw rt(`A chave ${repr(idx)} n\xE3o existe no dicion\xE1rio.`, p);
    return e2[1];
  }
  const seq = target instanceof PyList || target instanceof PyTuple ? target.items : typeof target === "string" ? [...target] : null;
  if (seq === null) throw rt(`${typeName(target)} n\xE3o aceita \xEDndice [ ].`, p);
  if (typeof idx !== "number") throw rt(`O \xEDndice precisa ser um n\xFAmero inteiro, n\xE3o ${typeName(idx)}.`, p);
  const i = idx < 0 ? seq.length + idx : idx;
  if (i < 0 || i >= seq.length) throw rt(`\xCDndice ${idx} fora da sequ\xEAncia (tamanho ${seq.length}).`, p);
  return seq[i];
}
function createRunner(program, host, meter) {
  const globals = /* @__PURE__ */ new Map();
  const frames = [{ fn: null, vars: globals, line: 0 }];
  const stats = { userCalls: 0 };
  let pending = 0;
  let gameplay = 0;
  let probe = null;
  let errStack = null;
  const costs = host.costs;
  const top = () => frames[frames.length - 1];
  const take = () => {
    const t2 = Math.max(1, pending);
    if (meter) {
      meter.instructions++;
      meter.computeTicks += t2 - gameplay;
      meter.gameplayTicks += gameplay;
      gameplay = 0;
    }
    pending = 0;
    return t2;
  };
  function lookup2(name, p) {
    const f = top();
    if (f.vars.has(name)) return f.vars.get(name);
    if (f.fn && globals.has(name)) return globals.get(name);
    const c2 = host.constant(name);
    if (c2 !== void 0) return c2;
    throw rt(
      `A vari\xE1vel '${name}' n\xE3o existe. Atribua um valor a ela antes de usar.${suggest(name, [...f.vars.keys(), ...globals.keys()])}`,
      p
    );
  }
  function setVar(name, value, p) {
    const vars = top().vars;
    if (!vars.has(name) && vars.size >= LIMITS.variables)
      throw rt(`Vari\xE1veis demais (m\xE1ximo de ${LIMITS.variables}).`, p);
    vars.set(name, value);
  }
  function method(target, name, args, p) {
    const need = (min, max = min) => {
      if (args.length < min || args.length > max)
        throw rt(
          `${name}() espera ${min === max ? min : `${min} a ${max}`} argumento(s), recebeu ${args.length}.`,
          p
        );
    };
    pending += costs.collectionOp;
    if (target instanceof PyList) {
      if (name === "append") {
        need(1);
        if (target.items.length >= LIMITS.collection)
          throw rt(`A lista ficou grande demais (m\xE1ximo de ${LIMITS.collection} itens).`, p);
        target.items.push(args[0]);
        return null;
      }
      if (name === "pop") {
        need(0, 1);
        if (!target.items.length) throw rt("pop() em uma lista vazia.", p);
        const i = args.length ? args[0] : -1;
        if (typeof i !== "number") throw rt(`O \xEDndice do pop() precisa ser inteiro, n\xE3o ${typeName(i)}.`, p);
        const j = i < 0 ? target.items.length + i : i;
        if (j < 0 || j >= target.items.length) throw rt(`\xCDndice ${i} inv\xE1lido para pop().`, p);
        return target.items.splice(j, 1)[0];
      }
      if (name === "insert") {
        need(2);
        const i = args[0];
        if (typeof i !== "number")
          throw rt(`O \xEDndice do insert() precisa ser inteiro, n\xE3o ${typeName(i)}.`, p);
        if (target.items.length >= LIMITS.collection)
          throw rt(`A lista ficou grande demais (m\xE1ximo de ${LIMITS.collection} itens).`, p);
        const j = Math.max(0, Math.min(target.items.length, i < 0 ? target.items.length + i : i));
        target.items.splice(j, 0, args[1]);
        return null;
      }
      if (name === "extend") {
        need(1);
        const add = wrap(() => [...iterate(args[0])], p);
        if (target.items.length + add.length > LIMITS.collection)
          throw rt(`A lista ficaria grande demais (m\xE1ximo de ${LIMITS.collection} itens).`, p);
        pending += add.length;
        target.items.push(...add);
        return null;
      }
      if (name === "remove") {
        need(1);
        const i = target.items.findIndex((x) => eq(x, args[0]));
        if (i < 0) throw rt(`${repr(args[0])} n\xE3o est\xE1 na lista.`, p);
        pending += target.items.length;
        target.items.splice(i, 1);
        return null;
      }
      if (name === "index") {
        need(1);
        const i = target.items.findIndex((x) => eq(x, args[0]));
        if (i < 0) throw rt(`${repr(args[0])} n\xE3o est\xE1 na lista.`, p);
        pending += i;
        return i;
      }
      if (name === "count") {
        need(1);
        pending += target.items.length;
        return target.items.filter((x) => eq(x, args[0])).length;
      }
      if (name === "sort") {
        need(0);
        pending += target.items.length * Math.max(1, Math.ceil(Math.log2(target.items.length + 1)));
        const sorted2 = wrap(
          () => target.items.map((v, i) => [v, i]).sort((a, b) => compare(a[0], b[0]) || a[1] - b[1]),
          p
        );
        target.items = sorted2.map(([v]) => v);
        return null;
      }
      if (name === "reverse") {
        need(0);
        target.items.reverse();
        return null;
      }
      if (name === "clear") {
        need(0);
        target.items = [];
        return null;
      }
    } else if (target instanceof PyDict) {
      if (name === "pop") {
        need(1, 2);
        const k = keyAt(args[0], p);
        const e2 = target.map.get(k);
        if (!e2) {
          if (args.length > 1) return args[1];
          throw rt(`A chave ${repr(args[0])} n\xE3o existe no dicion\xE1rio.`, p);
        }
        target.map.delete(k);
        return e2[1];
      }
      if (name === "clear") {
        need(0);
        target.map.clear();
        return null;
      }
      if (name === "get") {
        need(1, 2);
        return target.map.get(keyAt(args[0], p))?.[1] ?? args[1] ?? null;
      }
      if (name === "keys") {
        need(0);
        return new PyList([...target.map.values()].map(([k]) => k));
      }
      if (name === "values") {
        need(0);
        return new PyList([...target.map.values()].map(([, v]) => v));
      }
      if (name === "items") {
        need(0);
        return new PyList([...target.map.values()].map(([k, v]) => new PyTuple([k, v])));
      }
    } else if (target instanceof PySet) {
      if (name === "clear") {
        need(0);
        target.map.clear();
        return null;
      }
      if (name === "add") {
        need(1);
        const k = keyAt(args[0], p);
        if (!target.map.has(k) && target.map.size >= LIMITS.collection)
          throw rt(`O conjunto ficou grande demais (m\xE1ximo de ${LIMITS.collection} itens).`, p);
        target.map.set(k, args[0]);
        return null;
      }
      if (name === "remove") {
        need(1);
        if (!target.map.delete(keyAt(args[0], p)))
          throw rt(`${repr(args[0])} n\xE3o est\xE1 no conjunto (use discard() para n\xE3o dar erro).`, p);
        return null;
      }
      if (name === "discard") {
        need(1);
        target.map.delete(keyAt(args[0], p));
        return null;
      }
    }
    throw rt(`O tipo ${typeName(target)} n\xE3o tem o m\xE9todo ${name}().`, p);
  }
  function* evalList(items) {
    const out2 = [];
    for (const it of items) out2.push(yield* evalExpr(it));
    return out2;
  }
  function* evalExpr(e2) {
    switch (e2.type) {
      case "Const":
        return e2.isFloat ? new PyFloat(e2.value) : e2.value;
      case "Name":
        return lookup2(e2.name, e2);
      case "BinOp": {
        const l = yield* evalExpr(e2.left);
        const r = yield* evalExpr(e2.right);
        pending += costs.op;
        return binop(e2.op, l, r, e2);
      }
      case "Unary": {
        const v = yield* evalExpr(e2.operand);
        pending += costs.op;
        if (e2.op === "not") return !truthy(v);
        const n = asNum(v);
        if (n === null) throw rt(`O operador '${e2.op}' n\xE3o funciona com ${typeName(v)}.`, e2);
        const r = e2.op === "-" ? -n : n;
        return v instanceof PyFloat ? new PyFloat(r) : r;
      }
      case "BoolOp": {
        const l = yield* evalExpr(e2.left);
        pending += costs.op;
        if (e2.op === "and" ? !truthy(l) : truthy(l)) return l;
        return yield* evalExpr(e2.right);
      }
      case "Compare": {
        let l = yield* evalExpr(e2.left);
        for (let i = 0; i < e2.ops.length; i++) {
          const r = yield* evalExpr(e2.rights[i]);
          pending += costs.op;
          if (!cmp(e2.ops[i], l, r, e2)) return false;
          l = r;
        }
        return true;
      }
      case "List":
        pending += costs.collectionOp;
        return limitList(new PyList(yield* evalList(e2.items)), e2);
      case "Tuple":
        pending += costs.collectionOp;
        return new PyTuple(yield* evalList(e2.items));
      case "Set": {
        pending += costs.collectionOp;
        const s2 = new PySet();
        for (const v of yield* evalList(e2.items)) s2.map.set(keyAt(v, e2), v);
        return s2;
      }
      case "Dict": {
        pending += costs.collectionOp;
        const d = new PyDict();
        for (let i = 0; i < e2.keys.length; i++) {
          const k = yield* evalExpr(e2.keys[i]);
          d.map.set(keyAt(k, e2), [k, yield* evalExpr(e2.values[i])]);
        }
        return d;
      }
      case "Index": {
        const t2 = yield* evalExpr(e2.target);
        const i = yield* evalExpr(e2.index);
        pending += costs.collectionOp;
        return index(t2, i, e2);
      }
      case "Attr": {
        if (e2.target.type === "Name") {
          const v = host.attr(e2.target.name, e2.name);
          if (v !== void 0) return v;
        }
        throw rt(`'${e2.name}' n\xE3o existe aqui.`, e2);
      }
      case "Method": {
        const t2 = yield* evalExpr(e2.target);
        const args = yield* evalList(e2.args);
        return method(t2, e2.name, args, e2);
      }
      case "Call":
        return yield* evalCall(e2);
    }
  }
  function* evalCall(e2) {
    const name = e2.func.type === "Name" ? e2.func.name : null;
    if (name && PURE_SET.has(name)) return pure(name, yield* evalList(e2.args), e2);
    if (name && NEW_SET.has(name) && !top().vars.has(name) && !globals.has(name))
      return pureNew(name, yield* evalList(e2.args), e2);
    if (name && host.isCallable(name)) {
      const args2 = yield* evalList(e2.args);
      if (meter) meter.apiCalls++;
      try {
        const r = host.call(name, args2);
        pending += r.ticks;
        if (meter) gameplay += r.ticks;
        if (r.wait) {
          yield { line: e2.line, column: e2.column, ticks: take(), wait: r.wait };
          return r.wait.finish();
        }
        return r.value;
      } catch (err) {
        throw err instanceof HostError ? fail2("action", err.message, e2) : err;
      }
    }
    const fn = yield* evalExpr(e2.func);
    if (!(fn instanceof PyFunc)) throw rt(`${repr(fn)} n\xE3o \xE9 uma fun\xE7\xE3o e n\xE3o pode ser chamado.`, e2);
    const args = yield* evalList(e2.args);
    if (args.length !== fn.params.length)
      throw rt(`${fn.name}() espera ${fn.params.length} argumento(s), mas recebeu ${args.length}.`, e2);
    const recursing = frames.some((f) => f.fn === fn);
    if (recursing && !host.recursion?.())
      throw rt(
        `${fn.name}() chamou a si mesma: a recurs\xE3o ainda n\xE3o est\xE1 dispon\xEDvel. Adquira o conhecimento Recurs\xE3o na \xC1rvore.`,
        e2
      );
    if (recursing && frames.length > LIMITS.recursionDepth)
      throw rt(
        `Recurs\xE3o profunda demais (m\xE1ximo de ${LIMITS.recursionDepth} chamadas aninhadas). Verifique o caso base: toda fun\xE7\xE3o recursiva precisa de uma condi\xE7\xE3o que pare.`,
        e2
      );
    const cap = frames.length > LIMITS.callDepth && host.recursion?.() ? LIMITS.recursionDepth : LIMITS.callDepth;
    if (!recursing && frames.length > cap)
      throw rt(`Chamadas de fun\xE7\xE3o aninhadas demais (m\xE1ximo de ${cap}).`, e2);
    pending += costs.call;
    stats.userCalls++;
    const vars = /* @__PURE__ */ new Map();
    fn.params.forEach((p, i) => vars.set(p, args[i]));
    frames.push({ fn, vars, line: e2.line });
    probe?.enter?.(fn.name, e2.line);
    try {
      const sig = yield* execBlock(fn.body);
      return sig && typeof sig === "object" ? sig.ret : null;
    } catch (err) {
      errStack ??= viewStack();
      throw err;
    } finally {
      frames.pop();
      probe?.leave?.(fn.name);
    }
  }
  function pureNew(name, args, p) {
    pending += costs.collectionOp;
    const need = (min, max = min) => {
      if (args.length < min || args.length > max)
        throw rt(
          `${name}() espera ${min === max ? min : `${min} a ${max}`} argumento(s), recebeu ${args.length}.`,
          p
        );
    };
    const items = (v) => {
      const out2 = [];
      for (const x of wrap(() => [...iterate(v)], p)) {
        if (out2.length >= LIMITS.collection) throw rt("A cole\xE7\xE3o ficou grande demais.", p);
        out2.push(x);
      }
      return out2;
    };
    return wrap(() => {
      switch (name) {
        case "abs": {
          need(1);
          const a = args[0];
          if (typeof a === "number") return Math.abs(a);
          if (a instanceof PyFloat) return new PyFloat(Math.abs(a.v));
          throw rt(`abs() s\xF3 aceita n\xFAmeros, n\xE3o ${typeName(a)}.`, p);
        }
        case "min":
        case "max": {
          need(1, LIMITS.collection);
          const xs = args.length === 1 ? items(args[0]) : args;
          if (!xs.length) throw rt(`${name}() de uma cole\xE7\xE3o vazia.`, p);
          pending += xs.length;
          let best = xs[0];
          for (const x of xs) if (name === "min" ? compare(x, best) < 0 : compare(x, best) > 0) best = x;
          return best;
        }
        case "sorted": {
          need(1);
          const xs = items(args[0]);
          pending += xs.length * Math.max(1, Math.ceil(Math.log2(xs.length + 1)));
          return new PyList(
            xs.map((v, i) => [v, i]).sort((a, b) => compare(a[0], b[0]) || a[1] - b[1]).map(([v]) => v)
          );
        }
        case "sum": {
          need(1, 2);
          const xs = items(args[0]);
          pending += xs.length;
          let acc = args.length > 1 ? args[1] : 0;
          for (const x of xs) acc = binop("+", acc, x, p);
          return acc;
        }
        case "list":
          need(0, 1);
          return new PyList(args.length ? items(args[0]) : []);
        case "tuple":
          need(0, 1);
          return new PyTuple(args.length ? items(args[0]) : []);
        default:
          need(1);
          return limitStr(str(args[0]), p);
      }
    }, p);
  }
  function pure(name, args, p) {
    pending += name === "print" ? costs.print : costs.collectionOp;
    const need = (min, max = min) => {
      if (args.length < min || args.length > max)
        throw rt(
          `${name}() espera ${min === max ? min : `${min} a ${max}`} argumento(s), recebeu ${args.length}.`,
          p
        );
    };
    return wrap(() => {
      if (name === "print") {
        host.print(args.map(str).join(" ").slice(0, 200));
        return null;
      }
      if (name === "len") {
        need(1);
        return length(args[0]);
      }
      if (name === "set") {
        need(0, 1);
        const s2 = new PySet();
        if (args.length)
          for (const v of iterate(args[0])) {
            if (s2.map.size >= LIMITS.collection) throw rt("O conjunto ficou grande demais.", p);
            s2.map.set(keyOf(v), v);
          }
        return s2;
      }
      need(1, 3);
      const ints = args.map((a) => {
        if (typeof a !== "number") throw rt(`range() s\xF3 aceita n\xFAmeros inteiros, n\xE3o ${typeName(a)}.`, p);
        return a;
      });
      const step2 = ints[2] ?? 1;
      if (step2 === 0) throw rt("O passo do range() n\xE3o pode ser zero.", p);
      return ints.length === 1 ? new PyRange(0, ints[0], 1) : new PyRange(ints[0], ints[1], step2);
    }, p);
  }
  function* execBlock(stmts) {
    for (const s2 of stmts) {
      const sig = yield* execStmt(s2);
      if (sig) return sig;
    }
    return void 0;
  }
  const halt = (s2) => ({ line: s2.line, column: s2.column, ticks: 0, pause: true });
  function* execStmt(s2) {
    top().line = s2.line;
    if (probe !== null && probe.before(s2.line, s2.column, frames.length)) yield halt(s2);
    switch (s2.type) {
      case "Expr":
        yield* evalExpr(s2.expr);
        yield { line: s2.line, column: s2.column, ticks: take() };
        return void 0;
      case "Assign": {
        const v = yield* evalExpr(s2.value);
        pending += costs.assign;
        for (const t2 of s2.targets) yield* assign(t2, v);
        yield { line: s2.line, column: s2.column, ticks: take() };
        return void 0;
      }
      case "AugAssign": {
        if (s2.target.type === "Tuple")
          throw rt("N\xE3o \xE9 poss\xEDvel usar += com v\xE1rias vari\xE1veis ao mesmo tempo.", s2);
        const cur = s2.target.type === "Name" ? lookup2(s2.target.name, s2) : index(yield* evalExpr(s2.target.target), yield* evalExpr(s2.target.index), s2);
        const r = yield* evalExpr(s2.value);
        pending += costs.op + costs.assign;
        if (cur instanceof PyList && s2.op === "+" && r instanceof PyList) {
          if (cur.items.length + r.items.length > LIMITS.collection)
            throw rt("A lista ficou grande demais.", s2);
          cur.items.push(...r.items);
        } else yield* assign(s2.target, binop(s2.op, cur, r, s2));
        yield { line: s2.line, column: s2.column, ticks: take() };
        return void 0;
      }
      case "If": {
        const yes = truthy(yield* evalExpr(s2.test));
        pending += costs.condition;
        yield { line: s2.line, column: s2.column, ticks: take() };
        return yield* execBlock(yes ? s2.body : s2.orelse);
      }
      case "While":
        for (let lap = 0; ; lap++) {
          if (lap > 0 && probe !== null) {
            top().line = s2.line;
            if (probe.before(s2.line, s2.column, frames.length)) yield halt(s2);
          }
          const yes = truthy(yield* evalExpr(s2.test));
          pending += costs.condition;
          yield { line: s2.line, column: s2.column, ticks: take() };
          if (!yes) return void 0;
          const sig = yield* execBlock(s2.body);
          if (sig === "break") return void 0;
          if (sig && sig !== "continue") return sig;
        }
      case "For": {
        const it = yield* evalExpr(s2.iter);
        const gen2 = iterate(it);
        for (let lap = 0; ; lap++) {
          if (lap > 0 && probe !== null) {
            top().line = s2.line;
            if (probe.before(s2.line, s2.column, frames.length)) yield halt(s2);
          }
          const next = wrap(() => gen2.next(), s2);
          pending += costs.iteration;
          if (next.done) {
            yield { line: s2.line, column: s2.column, ticks: take() };
            return void 0;
          }
          yield* assign(s2.target, next.value);
          yield { line: s2.line, column: s2.column, ticks: take() };
          const sig = yield* execBlock(s2.body);
          if (sig === "break") return void 0;
          if (sig && sig !== "continue") return sig;
        }
      }
      case "Def":
        setVar(s2.name, new PyFunc(s2.name, s2.params, s2.body), s2);
        pending += costs.statement;
        yield { line: s2.line, column: s2.column, ticks: take() };
        return void 0;
      case "Return": {
        const v = s2.value ? yield* evalExpr(s2.value) : null;
        pending += costs.return;
        yield { line: s2.line, column: s2.column, ticks: take() };
        return { ret: v };
      }
      default:
        pending += costs.statement;
        yield { line: s2.line, column: s2.column, ticks: take() };
        return s2.type === "Break" ? "break" : s2.type === "Continue" ? "continue" : void 0;
    }
  }
  function* assign(t2, v) {
    if (t2.type === "Name") return setVar(t2.name, v, t2);
    if (t2.type === "Tuple") {
      if (!(v instanceof PyTuple || v instanceof PyList))
        throw rt(`N\xE3o \xE9 poss\xEDvel desempacotar ${typeName(v)} em ${t2.items.length} vari\xE1veis.`, t2);
      if (v.items.length !== t2.items.length)
        throw rt(`Esperava ${t2.items.length} valores para desempacotar, mas recebeu ${v.items.length}.`, t2);
      for (let i = 0; i < t2.items.length; i++) yield* assign(t2.items[i], v.items[i]);
      return;
    }
    const container = yield* evalExpr(t2.target);
    const idx = yield* evalExpr(t2.index);
    pending += costs.collectionOp;
    if (container instanceof PyDict) {
      const k = keyAt(idx, t2);
      if (!container.map.has(k) && container.map.size >= LIMITS.collection)
        throw rt(`O dicion\xE1rio ficou grande demais (m\xE1ximo de ${LIMITS.collection} itens).`, t2);
      container.map.set(k, [idx, v]);
    } else if (container instanceof PyList) {
      if (typeof idx !== "number")
        throw rt(`O \xEDndice precisa ser um n\xFAmero inteiro, n\xE3o ${typeName(idx)}.`, t2);
      const i = idx < 0 ? container.items.length + idx : idx;
      if (i < 0 || i >= container.items.length)
        throw rt(`\xCDndice ${idx} fora da lista (tamanho ${container.items.length}).`, t2);
      container.items[i] = v;
    } else throw rt(`${typeName(container)} n\xE3o permite alterar itens (tuplas e textos s\xE3o imut\xE1veis).`, t2);
  }
  function viewStack() {
    return frames.map((f, i) => ({
      fn: f.fn ? f.fn.name : "<m\xF3dulo>",
      line: f.line,
      callLine: i === 0 ? 0 : frames[i - 1].line,
      args: (f.fn?.params ?? []).map((p) => [p, repr(f.vars.get(p) ?? null, { n: 80 })])
    }));
  }
  const gen = execBlock(program);
  return {
    cancel() {
      probe = null;
      gen.return(void 0);
    },
    next() {
      try {
        const result = gen.next();
        return result.done ? { done: true, value: void 0 } : result;
      } catch (error) {
        if (meter) take();
        throw error;
      }
    },
    stats,
    setMeter(next) {
      meter = next;
    },
    setProbe(p) {
      probe = p;
    },
    depth: () => frames.length,
    callNames: () => frames.map((f) => f.fn ? f.fn.name : "<m\xF3dulo>"),
    stack: viewStack,
    errorStack: () => errStack ?? viewStack(),
    frameVars: (i) => frames[i]?.vars,
    peek(name, i = frames.length - 1) {
      const f = frames[i];
      if (!f) return void 0;
      if (f.vars.has(name)) return f.vars.get(name);
      if (f.fn && globals.has(name)) return globals.get(name);
      return host.constant(name);
    },
    inspect() {
      return frames.map((f, i) => ({
        name: i === 0 ? "GLOBAL" : `LOCAL: ${f.fn?.name}`,
        vars: [...f.vars].slice(0, 40).map(([k, v]) => [k, repr(v, { n: 80 })])
      }));
    },
    storedPositions() {
      const found = /* @__PURE__ */ new Set();
      const isPos = (v) => v instanceof PyTuple && v.items.length === 2 && v.items.every((x) => typeof x === "number");
      const scan = (v) => {
        const items = v instanceof PyList ? v.items : v instanceof PySet ? [...v.map.values()] : v instanceof PyDict ? [...v.map.values()].map(([k]) => k) : [];
        for (const it of items) if (isPos(it)) found.add(repr(it));
      };
      for (const f of frames) for (const v of f.vars.values()) scan(v);
      return found;
    }
  };
}

// packages/scripting/src/tokenizer.ts
var MAX_SOURCE_CHARS = 2e4;
var MAX_LINES = 1e3;
var OPS = [
  "**=",
  "//=",
  ">>=",
  "<<=",
  "==",
  "!=",
  "<=",
  ">=",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "//",
  "**",
  "->",
  ":=",
  "<<",
  ">>"
];
var SINGLE = "()[]{}:,.;=+-*/%<>&|^~@!";
var ESCAPES = { n: "\n", t: "	", "\\": "\\", '"': '"', "'": "'" };
function tokenize(source) {
  const at2 = (line2, column = 1) => ({ line: line2, column });
  if (source.length > MAX_SOURCE_CHARS)
    throw fail2("syntax", `O c\xF3digo \xE9 longo demais (m\xE1ximo de ${MAX_SOURCE_CHARS} caracteres).`, at2(1));
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  if (lines.length > MAX_LINES)
    throw fail2("syntax", `O c\xF3digo tem linhas demais (m\xE1ximo de ${MAX_LINES}).`, at2(MAX_LINES));
  const tokens = [];
  const indents = [0];
  let depth = 0;
  lines.forEach((text, i) => {
    const line2 = i + 1;
    let pos = 0;
    if (depth === 0) {
      let width = 0;
      while (pos < text.length && (text[pos] === " " || text[pos] === "	")) {
        width = text[pos] === "	" ? width + 4 - width % 4 : width + 1;
        pos++;
      }
      const rest = text.slice(pos);
      if (rest === "" || rest.startsWith("#")) return;
      const top = indents[indents.length - 1];
      if (width > top) {
        indents.push(width);
        tokens.push({ type: "INDENT", value: "", line: line2, column: 1 });
      } else if (width < top) {
        while (width < indents[indents.length - 1]) {
          indents.pop();
          tokens.push({ type: "DEDENT", value: "", line: line2, column: 1 });
        }
        if (width !== indents[indents.length - 1])
          throw fail2("syntax", "A indenta\xE7\xE3o desta linha n\xE3o corresponde a nenhum bloco anterior.", at2(line2));
      }
    }
    while (pos < text.length) {
      const c2 = text[pos];
      const column = pos + 1;
      if (c2 === " " || c2 === "	") pos++;
      else if (c2 === "#") break;
      else if (/[0-9]/.test(c2)) {
        const m2 = /^[0-9][0-9_]*(\.[0-9]+)?/.exec(text.slice(pos));
        tokens.push({ type: m2[1] ? "FLOAT" : "INT", value: m2[0].replace(/_/g, ""), line: line2, column });
        pos += m2[0].length;
      } else if (/[A-Za-z_]/.test(c2) || c2.charCodeAt(0) > 127) {
        const m2 = /^[\p{L}\p{N}_]+/u.exec(text.slice(pos));
        if (!m2) throw fail2("syntax", `Caractere inesperado: '${c2}'.`, at2(line2, column));
        tokens.push({ type: "NAME", value: m2[0], line: line2, column });
        pos += m2[0].length;
      } else if (c2 === '"' || c2 === "'") {
        let out2 = "";
        let j = pos + 1;
        for (; j < text.length && text[j] !== c2; j++) {
          if (text[j] === "\\") {
            j++;
            const e2 = ESCAPES[text[j] ?? ""];
            if (e2 === void 0)
              throw fail2("syntax", `Sequ\xEAncia de escape inv\xE1lida: \\${text[j] ?? ""}.`, at2(line2, j));
            out2 += e2;
          } else out2 += text[j];
        }
        if (j >= text.length) throw fail2("syntax", "Texto sem aspas de fechamento.", at2(line2, column));
        tokens.push({ type: "STRING", value: out2, line: line2, column });
        pos = j + 1;
      } else {
        const op = OPS.find((o) => text.startsWith(o, pos)) ?? (SINGLE.includes(c2) ? c2 : null);
        if (!op) throw fail2("syntax", `Caractere inesperado: '${c2}'.`, at2(line2, column));
        if ("([{".includes(op)) depth++;
        if (")]}".includes(op)) depth = Math.max(0, depth - 1);
        tokens.push({ type: "OP", value: op, line: line2, column });
        pos += op.length;
      }
    }
    if (depth === 0) tokens.push({ type: "NEWLINE", value: "", line: line2, column: text.length + 1 });
  });
  const last = lines.length;
  if (depth > 0) throw fail2("syntax", "Falta fechar um par\xEAntese, colchete ou chave.", at2(last));
  if (tokens.length && tokens[tokens.length - 1].type !== "NEWLINE")
    tokens.push({ type: "NEWLINE", value: "", line: last, column: 1 });
  while (indents.length > 1) {
    indents.pop();
    tokens.push({ type: "DEDENT", value: "", line: last, column: 1 });
  }
  tokens.push({ type: "EOF", value: "", line: last, column: 1 });
  return tokens;
}

// packages/scripting/src/parser.ts
var MAX_STMT_DEPTH = 20;
var MAX_EXPR_DEPTH = 40;
var KEYWORDS = new Set(
  "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(
    " "
  )
);
var UNSUPPORTED_TABLE = {
  class: "A defini\xE7\xE3o de classes",
  import: "O comando import",
  from: "O comando from",
  try: "A estrutura try",
  except: "A estrutura except",
  finally: "A estrutura finally",
  with: "A estrutura with",
  lambda: "A express\xE3o lambda",
  global: "O comando global",
  nonlocal: "O comando nonlocal",
  assert: "O comando assert",
  del: "O comando del",
  yield: "O comando yield",
  async: "A palavra async",
  await: "A palavra await",
  raise: "O comando raise",
  is: "O operador is",
  as: "A palavra as",
  if: "A express\xE3o condicional (x if c else y)"
};
var UNSUPPORTED = new Map(Object.entries(UNSUPPORTED_TABLE));
var AUG_TABLE = {
  "+=": "+",
  "-=": "-",
  "*=": "*",
  "/=": "/",
  "//=": "//",
  "%=": "%",
  "**=": "**"
};
var AUG = new Map(Object.entries(AUG_TABLE));
var unsupported = (what, t2) => fail2(
  "unsupported",
  `${what} \xE9 v\xE1lido em Python, mas ainda n\xE3o est\xE1 dispon\xEDvel nesta vers\xE3o do Dungeon.exe.`,
  t2
);
function parse(source) {
  const tokens = tokenize(source);
  let i = 0;
  let exprDepth = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  const isOp = (v) => peek().type === "OP" && peek().value === v;
  const isKw = (v) => peek().type === "NAME" && peek().value === v;
  const pos = (t2) => ({ line: t2.line, column: t2.column });
  function parseBlockStatements(depth) {
    const out2 = [];
    while (peek().type !== "EOF" && peek().type !== "DEDENT") out2.push(parseStatement(depth));
    return out2;
  }
  function parseStatement(depth) {
    const t2 = peek();
    if (t2.type === "INDENT")
      throw fail2("syntax", "Indenta\xE7\xE3o inesperada: esta linha n\xE3o pertence a nenhum bloco.", t2);
    if (t2.type === "NAME") {
      if (t2.value === "while") return parseWhile(depth);
      if (t2.value === "if") return parseIf(depth);
      if (t2.value === "for") return parseFor(depth);
      if (t2.value === "def") return parseDef(depth);
      if (t2.value === "elif" || t2.value === "else")
        throw fail2(
          "syntax",
          `Este '${t2.value}' n\xE3o tem um 'if' correspondente logo acima, na mesma indenta\xE7\xE3o.`,
          t2
        );
    }
    return parseSimple();
  }
  function parseHeaderAndBlock(kw, depth) {
    if (depth >= MAX_STMT_DEPTH) throw fail2("syntax", "Blocos aninhados demais.", kw);
    return finishBlock(kw, depth);
  }
  function finishBlock(kw, depth) {
    if (!isOp(":"))
      throw fail2(
        "syntax",
        `Na linha ${kw.line}, falta o caractere ':' ao final da declara\xE7\xE3o ${kw.value}.`,
        kw
      );
    next();
    if (peek().type !== "NEWLINE") return [parseSimple()];
    next();
    if (peek().type !== "INDENT")
      throw fail2(
        "syntax",
        `As instru\xE7\xF5es que pertencem ao bloco ${kw.value} precisam estar indentadas.`,
        peek().type === "EOF" ? kw : peek()
      );
    next();
    const body = parseBlockStatements(depth + 1);
    if (peek().type === "DEDENT") next();
    return body;
  }
  function parseWhile(depth) {
    const kw = next();
    const test = parseExpr();
    return { type: "While", test, body: parseHeaderAndBlock(kw, depth), ...pos(kw) };
  }
  function parseIf(depth) {
    const kw = next();
    const test = parseExpr();
    const body = parseHeaderAndBlock(kw, depth);
    let orelse = [];
    let hasElse = false;
    if (isKw("elif")) {
      orelse = [parseIf(depth)];
      hasElse = true;
      orelse[0].isElif = true;
    } else if (isKw("else")) {
      const e2 = next();
      orelse = parseHeaderAndBlock(e2, depth);
      hasElse = true;
    }
    return { type: "If", test, body, orelse, hasElse, ...pos(kw) };
  }
  function parseFor(depth) {
    const kw = next();
    const target = parseForTarget();
    if (!isKw("in"))
      throw fail2("syntax", `Na linha ${kw.line}, falta a palavra 'in' no for (ex.: for i in range(5):).`, kw);
    next();
    const iter = parseExprList();
    return { type: "For", target, iter, body: parseHeaderAndBlock(kw, depth), ...pos(kw) };
  }
  function parseForTarget() {
    const t2 = peek();
    if (isOp("(")) {
      next();
      const items2 = [parseForTarget()];
      while (isOp(",")) {
        next();
        if (isOp(")")) break;
        items2.push(parseForTarget());
      }
      if (!isOp(")")) throw fail2("syntax", "Falta fechar o par\xEAntese ')'.", peek());
      next();
      return { type: "Tuple", items: items2, ...pos(t2) };
    }
    if (t2.type !== "NAME" || KEYWORDS.has(t2.value))
      throw fail2("syntax", "O for precisa de um nome de vari\xE1vel: for i in ...", t2);
    next();
    const first = { type: "Name", name: t2.value, ...pos(t2) };
    if (!isOp(",")) return first;
    const items = [first];
    while (isOp(",")) {
      next();
      if (isKw("in")) break;
      items.push(parseForTarget());
    }
    return { type: "Tuple", items, ...pos(t2) };
  }
  function parseDef(depth) {
    const kw = next();
    const name = next();
    if (name.type !== "NAME") throw fail2("syntax", "Depois de def escreva o nome da fun\xE7\xE3o.", name);
    if (!isOp("("))
      throw fail2(
        "syntax",
        `Depois do nome da fun\xE7\xE3o '${name.value}' faltam os par\xEAnteses: def ${name.value}():`,
        peek()
      );
    next();
    const params = [];
    while (!isOp(")")) {
      const p = next();
      if (p.type === "OP" && (p.value === "*" || p.value === "**"))
        throw unsupported("Par\xE2metros com * ou **", p);
      if (p.type !== "NAME") throw fail2("syntax", "Esperava o nome de um par\xE2metro.", p);
      if (isOp("=")) throw unsupported("Valores padr\xE3o de par\xE2metros", peek());
      if (isOp(":")) throw unsupported("Anota\xE7\xF5es de tipo", peek());
      params.push(p.value);
      if (isOp(",")) next();
      else if (!isOp(")"))
        throw fail2("syntax", "Par\xE2metros s\xE3o separados por v\xEDrgula e a lista termina com ')'.", peek());
    }
    next();
    if (isOp("->")) throw unsupported("Anota\xE7\xF5es de tipo", peek());
    return { type: "Def", name: name.value, params, body: parseHeaderAndBlock(kw, depth), ...pos(kw) };
  }
  function endOfLine() {
    const t2 = peek();
    if (t2.type === "NEWLINE") {
      next();
      return;
    }
    if (t2.type === "OP" && t2.value === ";") throw unsupported("V\xE1rias instru\xE7\xF5es na mesma linha com ;", t2);
    if (t2.type === "NAME" && UNSUPPORTED.has(t2.value)) throw unsupported(UNSUPPORTED.get(t2.value), t2);
    if (t2.type === "STRING" || t2.type === "INT" || t2.type === "FLOAT" || t2.type === "NAME")
      throw fail2(
        "syntax",
        "Esperava o fim da linha, mas encontrei outra instru\xE7\xE3o. Cada instru\xE7\xE3o fica em uma linha.",
        t2
      );
    throw fail2("syntax", `N\xE3o esperava '${t2.value || t2.type}' aqui.`, t2);
  }
  function toTarget(e2, at2) {
    if (e2.type === "Name") return { type: "Name", name: e2.name, line: e2.line, column: e2.column };
    if (e2.type === "Index")
      return { type: "Index", target: e2.target, index: e2.index, line: e2.line, column: e2.column };
    if (e2.type === "Tuple" || e2.type === "List")
      return { type: "Tuple", items: e2.items.map((x) => toTarget(x, at2)), line: e2.line, column: e2.column };
    throw fail2(
      "syntax",
      "S\xF3 \xE9 poss\xEDvel atribuir a uma vari\xE1vel, a um item de lista/dicion\xE1rio ou a um grupo de vari\xE1veis.",
      e2
    );
  }
  function parseSimple() {
    const first = peek();
    const p = pos(first);
    if (first.type === "NAME") {
      if (first.value === "break" || first.value === "continue" || first.value === "pass") {
        next();
        endOfLine();
        return {
          type: first.value === "break" ? "Break" : first.value === "continue" ? "Continue" : "Pass",
          ...p
        };
      }
      if (first.value === "return") {
        next();
        const value = peek().type === "NEWLINE" ? null : parseExprList();
        endOfLine();
        return { type: "Return", value, ...p };
      }
      if (UNSUPPORTED.has(first.value) && first.value !== "if")
        throw unsupported(UNSUPPORTED.get(first.value), first);
    }
    const e2 = parseExprList();
    const t2 = peek();
    if (t2.type === "OP" && t2.value === "=") {
      const targets = [toTarget(e2, t2)];
      let value = e2;
      while (isOp("=")) {
        next();
        value = parseExprList();
        if (isOp("=")) targets.push(toTarget(value, peek()));
      }
      endOfLine();
      return { type: "Assign", targets, value, ...p };
    }
    if (t2.type === "OP" && AUG.has(t2.value)) {
      next();
      const value = parseExprList();
      endOfLine();
      return { type: "AugAssign", target: toTarget(e2, t2), op: AUG.get(t2.value), value, ...p };
    }
    endOfLine();
    return { type: "Expr", expr: e2, ...p };
  }
  function parseExprList() {
    const t2 = peek();
    const first = parseExpr();
    if (!isOp(",")) return first;
    const items = [first];
    while (isOp(",")) {
      next();
      if (peek().type === "NEWLINE" || isOp("=") || isOp(":")) break;
      items.push(parseExpr());
    }
    return { type: "Tuple", items, ...pos(t2) };
  }
  function parseExpr() {
    if (++exprDepth > MAX_EXPR_DEPTH) throw fail2("syntax", "Express\xE3o aninhada demais.", peek());
    try {
      return parseOr();
    } finally {
      exprDepth--;
    }
  }
  function parseOr() {
    let left = parseAnd();
    while (isKw("or")) {
      const t2 = next();
      left = { type: "BoolOp", op: "or", left, right: parseAnd(), ...pos(t2) };
    }
    return left;
  }
  function parseAnd() {
    let left = parseNot();
    while (isKw("and")) {
      const t2 = next();
      left = { type: "BoolOp", op: "and", left, right: parseNot(), ...pos(t2) };
    }
    return left;
  }
  function parseNot() {
    if (isKw("not")) {
      const t2 = next();
      if (++exprDepth > MAX_EXPR_DEPTH) throw fail2("syntax", "Express\xE3o aninhada demais.", t2);
      try {
        return { type: "Unary", op: "not", operand: parseNot(), ...pos(t2) };
      } finally {
        exprDepth--;
      }
    }
    return parseCompare();
  }
  function cmpOp() {
    const t2 = peek();
    if (t2.type === "OP" && ["==", "!=", "<", ">", "<=", ">="].includes(t2.value)) return t2.value;
    if (t2.type === "NAME" && t2.value === "in") return "in";
    if (t2.type === "NAME" && t2.value === "not" && tokens[i + 1]?.value === "in") return "not in";
    if (t2.type === "NAME" && t2.value === "is") throw unsupported("O operador is", t2);
    return null;
  }
  function parseCompare() {
    const left = parseArith();
    const ops = [];
    const rights = [];
    let op;
    const start = peek();
    while (op = cmpOp()) {
      next();
      if (op === "not in") next();
      ops.push(op);
      rights.push(parseArith());
    }
    return ops.length ? { type: "Compare", left, ops, rights, ...pos(start) } : left;
  }
  function parseArith() {
    let left = parseTerm();
    while (isOp("+") || isOp("-")) {
      const t2 = next();
      left = { type: "BinOp", op: t2.value, left, right: parseTerm(), ...pos(t2) };
    }
    return left;
  }
  function parseTerm() {
    let left = parseFactor();
    while (isOp("*") || isOp("/") || isOp("//") || isOp("%")) {
      const t2 = next();
      left = { type: "BinOp", op: t2.value, left, right: parseFactor(), ...pos(t2) };
    }
    return left;
  }
  function parseFactor() {
    if (isOp("-") || isOp("+")) {
      const t2 = next();
      if (++exprDepth > MAX_EXPR_DEPTH) throw fail2("syntax", "Express\xE3o aninhada demais.", t2);
      try {
        const operand = parseFactor();
        if (t2.value === "-" && operand.type === "Const" && typeof operand.value === "number")
          return { ...operand, value: -operand.value };
        return { type: "Unary", op: t2.value, operand, ...pos(t2) };
      } finally {
        exprDepth--;
      }
    }
    return parsePower();
  }
  function parsePower() {
    const base = parsePostfix();
    if (isOp("**")) {
      const t2 = next();
      return { type: "BinOp", op: "**", left: base, right: parseFactor(), ...pos(t2) };
    }
    return base;
  }
  function parseArgs() {
    const args = [];
    while (!isOp(")")) {
      if (peek().type === "NEWLINE" || peek().type === "EOF")
        throw fail2("syntax", "Falta fechar o par\xEAntese ')'.", peek());
      if (isOp("*") || isOp("**")) throw unsupported("Desempacotar argumentos com * ou **", peek());
      args.push(parseExpr());
      if (peek().type === "NAME" && tokens[i + 1]?.value === "=")
        throw unsupported("Argumentos nomeados", peek());
      if (isOp("=")) throw unsupported("Argumentos nomeados", peek());
      if (isOp(",")) next();
      else if (!isOp(")"))
        throw fail2("syntax", "Argumentos s\xE3o separados por v\xEDrgula e a chamada termina com ')'.", peek());
    }
    next();
    return args;
  }
  function parsePostfix() {
    let e2 = parseAtom();
    for (; ; ) {
      const t2 = peek();
      if (t2.type !== "OP") return e2;
      if (t2.value === "(") {
        next();
        e2 = { type: "Call", func: e2, args: parseArgs(), line: e2.line, column: e2.column };
      } else if (t2.value === "[") {
        next();
        const index2 = parseExpr();
        if (isOp(":")) throw unsupported("Fatiamento (slices)", peek());
        if (!isOp("]")) throw fail2("syntax", "Falta fechar o colchete ']'.", peek());
        next();
        e2 = { type: "Index", target: e2, index: index2, line: e2.line, column: e2.column };
      } else if (t2.value === ".") {
        next();
        const name = next();
        if (name.type !== "NAME") throw fail2("syntax", "Depois do ponto escreva um nome.", name);
        if (isOp("(")) {
          next();
          e2 = {
            type: "Method",
            target: e2,
            name: name.value,
            args: parseArgs(),
            line: name.line,
            column: name.column
          };
        } else e2 = { type: "Attr", target: e2, name: name.value, line: name.line, column: name.column };
      } else return e2;
    }
  }
  function parseAtom() {
    const t2 = next();
    const p = pos(t2);
    switch (t2.type) {
      case "INT":
        return { type: "Const", value: Number(t2.value), ...p };
      case "FLOAT":
        return { type: "Const", value: Number(t2.value), isFloat: true, ...p };
      case "STRING":
        return { type: "Const", value: t2.value, ...p };
      case "NAME": {
        if (t2.value === "True") return { type: "Const", value: true, ...p };
        if (t2.value === "False") return { type: "Const", value: false, ...p };
        if (t2.value === "None") return { type: "Const", value: null, ...p };
        if (UNSUPPORTED.has(t2.value)) throw unsupported(UNSUPPORTED.get(t2.value), t2);
        if (KEYWORDS.has(t2.value)) throw fail2("syntax", `'${t2.value}' n\xE3o pode ser usado aqui.`, t2);
        if (peek().type === "STRING" && /^[fFrRbBuU]$/.test(t2.value))
          throw unsupported('Strings com prefixo (f"", r"", b"")', t2);
        return { type: "Name", name: t2.value, ...p };
      }
      case "OP":
        if (t2.value === "(") return parseParen(t2);
        if (t2.value === "[") {
          const items = [];
          while (!isOp("]")) {
            if (peek().type === "NEWLINE" || peek().type === "EOF")
              throw fail2("syntax", "Falta fechar o colchete ']'.", peek());
            items.push(parseExpr());
            if (isKw("for")) throw unsupported("Compreens\xE3o de listas", peek());
            if (isOp(",")) next();
            else if (!isOp("]")) throw fail2("syntax", "Itens de lista s\xE3o separados por v\xEDrgula.", peek());
          }
          next();
          return { type: "List", items, ...p };
        }
        if (t2.value === "{") return parseBrace(t2);
        throw unsupported(`O s\xEDmbolo '${t2.value}'`, t2);
      case "NEWLINE":
      case "EOF":
        throw fail2("syntax", "Esperava uma express\xE3o aqui, mas a linha terminou.", t2);
      default:
        throw fail2("syntax", `N\xE3o esperava '${t2.value || t2.type}' aqui.`, t2);
    }
  }
  function parseParen(open2) {
    if (isOp(")")) {
      next();
      return { type: "Tuple", items: [], ...pos(open2) };
    }
    const first = parseExpr();
    if (isKw("for")) throw unsupported("Express\xF5es geradoras", peek());
    if (isOp(",")) {
      const items = [first];
      while (isOp(",")) {
        next();
        if (isOp(")")) break;
        items.push(parseExpr());
      }
      if (!isOp(")")) throw fail2("syntax", "Falta fechar o par\xEAntese ')'.", peek());
      next();
      return { type: "Tuple", items, ...pos(open2) };
    }
    if (!isOp(")")) throw fail2("syntax", "Falta fechar o par\xEAntese ')'.", peek());
    next();
    return first;
  }
  function parseBrace(open2) {
    const p = pos(open2);
    if (isOp("}")) {
      next();
      return { type: "Dict", keys: [], values: [], ...p };
    }
    const first = parseExpr();
    if (isOp(":")) {
      const keys = [first];
      const values = [];
      next();
      values.push(parseExpr());
      while (isOp(",")) {
        next();
        if (isOp("}")) break;
        keys.push(parseExpr());
        if (!isOp(":")) throw fail2("syntax", "Dicion\xE1rios usam 'chave: valor'. Falta o ':'.", peek());
        next();
        values.push(parseExpr());
      }
      if (!isOp("}")) throw fail2("syntax", "Falta fechar a chave '}'.", peek());
      next();
      return { type: "Dict", keys, values, ...p };
    }
    const items = [first];
    while (isOp(",")) {
      next();
      if (isOp("}")) break;
      items.push(parseExpr());
    }
    if (!isOp("}")) throw fail2("syntax", "Falta fechar a chave '}'.", peek());
    next();
    return { type: "Set", items, ...p };
  }
  const program = parseBlockStatements(0);
  if (peek().type === "DEDENT") throw fail2("syntax", "Indenta\xE7\xE3o inconsistente.", peek());
  return program;
}

// packages/scripting/src/validate.ts
var FEATURE_NAMES = {
  while: "A estrutura while",
  if: "A estrutura if",
  else: "As estruturas else e elif",
  for: "A estrutura for",
  flow: "Os comandos break e continue",
  def: "A defini\xE7\xE3o de fun\xE7\xF5es (def)",
  params: "Os par\xE2metros de fun\xE7\xF5es",
  return: "O comando return",
  variables: "As vari\xE1veis",
  math: "Os operadores matem\xE1ticos",
  compare: "Os operadores de compara\xE7\xE3o",
  bool: "Os operadores booleanos (and, or, not)",
  list: "As listas",
  tuple: "As tuplas",
  dict: "Os dicion\xE1rios",
  set: "Os conjuntos",
  recursion: "A recurs\xE3o"
};
var METHODS_TABLE = {
  append: "list",
  pop: "list",
  insert: "list",
  extend: "list",
  index: "list",
  count: "list",
  sort: "list",
  reverse: "list",
  clear: "list",
  get: "dict",
  keys: "dict",
  values: "dict",
  items: "dict",
  add: "set",
  remove: "set",
  discard: "set"
};
var METHODS = new Map(Object.entries(METHODS_TABLE));
function validate2(program, caps, requirements) {
  const out2 = [];
  const seen = /* @__PURE__ */ new Set();
  const known = /* @__PURE__ */ new Set([...caps.knownFunctions, ...PURE_BUILTINS]);
  const unlockedFns = new Set(caps.unlockedFunctions);
  const syntax = new Set(caps.unlockedSyntax);
  const consts = new Set(caps.constants);
  const push = (kind, message, p) => {
    if (out2.length >= 20) return;
    const key2 = `${kind}|${message}`;
    if (kind === "locked" && seen.has(key2)) return;
    seen.add(key2);
    out2.push({ kind, message, line: p.line, column: p.column });
  };
  const feature = (f, p) => {
    requirements?.syntax.add(f);
    if (!syntax.has(f))
      push(
        "locked",
        `${FEATURE_NAMES[f]} ainda n\xE3o est\xE1 desbloqueado. Consulte a \xC1rvore do Conhecimento.`,
        p
      );
  };
  const defined = /* @__PURE__ */ new Set();
  const defs2 = /* @__PURE__ */ new Map();
  const addTarget = (t2) => {
    if (t2.type === "Name") defined.add(t2.name);
    else if (t2.type === "Tuple") t2.items.forEach(addTarget);
  };
  const collect = (stmts) => {
    for (const s2 of stmts) {
      if (s2.type === "Assign") s2.targets.forEach(addTarget);
      else if (s2.type === "AugAssign") addTarget(s2.target);
      else if (s2.type === "For") {
        addTarget(s2.target);
        collect(s2.body);
      } else if (s2.type === "Def") {
        defined.add(s2.name);
        s2.params.forEach((p) => defined.add(p));
        defs2.set(s2.name, s2.params.length);
        collect(s2.body);
      } else if (s2.type === "If") {
        collect(s2.body);
        collect(s2.orelse);
      } else if (s2.type === "While") collect(s2.body);
    }
  };
  collect(program);
  for (const n of NEW_BUILTINS)
    if (defined.has(n)) known.delete(n);
    else known.add(n);
  const reserved = (name, p) => {
    if (KEYWORDS.has(name) || known.has(name))
      push(
        "syntax",
        `O nome '${name}' \xE9 reservado pelo jogo/Python e n\xE3o pode ser usado como vari\xE1vel ou fun\xE7\xE3o.`,
        p
      );
  };
  const unknownName = (name, p, call) => push(
    "unknown-name",
    `${call ? "A fun\xE7\xE3o" : "O nome"} '${name}' n\xE3o existe no jogo.${suggest(name, [...known, ...defined], call ? "()" : "")}`,
    p
  );
  function checkTarget(t2, loopVar = false) {
    if (t2.type === "Name") {
      reserved(t2.name, t2);
      if (!loopVar) feature("variables", t2);
    } else if (t2.type === "Tuple") {
      feature("tuple", t2);
      t2.items.forEach((i) => checkTarget(i, loopVar));
    } else {
      feature("variables", t2);
      expr(t2.target);
      expr(t2.index);
    }
  }
  function expr(e2) {
    switch (e2.type) {
      case "Const":
        return;
      case "Name":
        if (known.has(e2.name)) {
          if (!consts.has(e2.name))
            push(
              "syntax",
              `'${e2.name}' \xE9 uma fun\xE7\xE3o: para execut\xE1-la escreva ${e2.name}() com par\xEAnteses.`,
              e2
            );
          else if (!unlockedFns.has(e2.name))
            push("locked", `${e2.name} ainda n\xE3o foi adquirido. Consulte a \xC1rvore do Conhecimento.`, e2);
        } else if (!defined.has(e2.name)) unknownName(e2.name, e2, false);
        return;
      case "BinOp":
        feature("math", e2);
        expr(e2.left);
        expr(e2.right);
        return;
      case "Unary":
        feature(e2.op === "not" ? "bool" : "math", e2);
        expr(e2.operand);
        return;
      case "BoolOp":
        feature("bool", e2);
        expr(e2.left);
        expr(e2.right);
        return;
      case "Compare":
        feature("compare", e2);
        expr(e2.left);
        e2.rights.forEach(expr);
        return;
      case "Call": {
        if (e2.func.type === "Name") {
          const n = e2.func.name;
          if (known.has(n)) {
            if (!consts.has(n)) requirements?.functions.add(n);
            if (consts.has(n)) push("syntax", `'${n}' \xE9 um valor, n\xE3o uma fun\xE7\xE3o: n\xE3o use par\xEAnteses.`, e2);
            else if (!unlockedFns.has(n))
              push(
                "locked",
                `A fun\xE7\xE3o ${n}() ainda n\xE3o foi adquirida. Consulte a \xC1rvore do Conhecimento.`,
                e2
              );
          } else if (defined.has(n)) {
            const arity = defs2.get(n);
            if (arity !== void 0 && arity !== e2.args.length)
              push("runtime", `${n}() espera ${arity} argumento(s), mas recebeu ${e2.args.length}.`, e2);
          } else unknownName(n, e2, true);
        } else expr(e2.func);
        e2.args.forEach(expr);
        return;
      }
      case "Method": {
        const f = METHODS.get(e2.name);
        if (!f)
          push(
            "unknown-name",
            `O m\xE9todo .${e2.name}() n\xE3o existe. Dispon\xEDveis: ${[...METHODS.keys()].join(", ")}.`,
            e2
          );
        else if (!(e2.name === "remove" && syntax.has("list"))) feature(f, e2);
        expr(e2.target);
        e2.args.forEach(expr);
        return;
      }
      case "Attr": {
        const ns = e2.target.type === "Name" && Object.hasOwn(caps.namespaces, e2.target.name) ? caps.namespaces[e2.target.name] : void 0;
        if (!ns || e2.target.type !== "Name") {
          push(
            "unsupported",
            "Acessar atributos com ponto s\xF3 funciona com Resource (ex.: Resource.Gelatin) e com m\xE9todos (lista.append(x)).",
            e2
          );
          return;
        }
        expr(e2.target);
        if (!ns.includes(e2.name))
          push("unknown-name", `${e2.target.name}.${e2.name} n\xE3o existe. Op\xE7\xF5es: ${ns.join(", ")}.`, e2);
        return;
      }
      case "Index":
        expr(e2.target);
        expr(e2.index);
        return;
      case "List":
        feature("list", e2);
        e2.items.forEach(expr);
        return;
      case "Tuple":
        feature("tuple", e2);
        e2.items.forEach(expr);
        return;
      case "Set":
        feature("set", e2);
        e2.items.forEach(expr);
        return;
      case "Dict":
        feature("dict", e2);
        e2.keys.forEach(expr);
        e2.values.forEach(expr);
        return;
    }
  }
  function walk(stmts, ctx) {
    for (const s2 of stmts) {
      switch (s2.type) {
        case "Expr":
          expr(s2.expr);
          break;
        case "Assign":
          s2.targets.forEach((t2) => checkTarget(t2));
          expr(s2.value);
          break;
        case "AugAssign":
          feature("math", s2);
          checkTarget(s2.target);
          expr(s2.value);
          break;
        case "If":
          feature("if", s2);
          if (s2.hasElse) feature("else", s2);
          expr(s2.test);
          walk(s2.body, ctx);
          walk(s2.orelse, ctx);
          break;
        case "While":
          feature("while", s2);
          expr(s2.test);
          walk(s2.body, { ...ctx, loop: true });
          break;
        case "For":
          feature("for", s2);
          checkTarget(s2.target, true);
          expr(s2.iter);
          walk(s2.body, { ...ctx, loop: true });
          break;
        case "Def":
          feature("def", s2);
          if (s2.params.length) feature("params", s2);
          reserved(s2.name, s2);
          s2.params.forEach((p) => reserved(p, s2));
          if (new Set(s2.params).size !== s2.params.length)
            push("syntax", "H\xE1 par\xE2metros com o mesmo nome.", s2);
          if (ctx.fn)
            push(
              "unsupported",
              "Definir uma fun\xE7\xE3o dentro de outra fun\xE7\xE3o \xE9 v\xE1lido em Python, mas ainda n\xE3o est\xE1 dispon\xEDvel nesta vers\xE3o.",
              s2
            );
          walk(s2.body, { loop: false, fn: s2.name });
          break;
        case "Return":
          feature("return", s2);
          if (!ctx.fn) push("syntax", "O comando return s\xF3 pode ser usado dentro de uma fun\xE7\xE3o (def).", s2);
          if (s2.value) expr(s2.value);
          break;
        case "Break":
        case "Continue":
          feature("flow", s2);
          if (!ctx.loop)
            push(
              "syntax",
              `O comando ${s2.type === "Break" ? "break" : "continue"} s\xF3 pode ser usado dentro de um while ou for.`,
              s2
            );
          break;
        case "Pass":
          break;
      }
    }
  }
  walk(program, { loop: false, fn: null });
  return out2;
}

// packages/scripting/src/inspect.ts
var DebugError = class extends Error {
};
var WATCH_LIMITS = { chars: 200, budget: 5e3 };
function parseWatch(src) {
  const text = src.trim();
  if (!text) throw new DebugError("Express\xE3o vazia.");
  if (text.length > WATCH_LIMITS.chars)
    throw new DebugError(`Express\xE3o longa demais (m\xE1ximo de ${WATCH_LIMITS.chars} caracteres).`);
  if (/[\n\r]/.test(text)) throw new DebugError("A express\xE3o precisa caber em uma linha.");
  let prog;
  try {
    prog = parse(text);
  } catch (e2) {
    if (e2 instanceof ScriptError) throw new DebugError(`Express\xE3o inv\xE1lida: ${e2.message}`);
    throw e2;
  }
  const s2 = prog[0];
  if (prog.length !== 1 || !s2 || s2.type !== "Expr")
    throw new DebugError("Use s\xF3 uma express\xE3o (sem atribui\xE7\xE3o, la\xE7o ou def).");
  return s2.expr;
}
var READ_CALLS = /* @__PURE__ */ new Set(["len", "abs", "min", "max", "sum", "sorted", "str", "list", "tuple", "set"]);
var READ_METHODS = /* @__PURE__ */ new Set(["get", "keys", "values", "items", "count", "index"]);
function evalReadonly(e2, env, budget = WATCH_LIMITS.budget) {
  let left = budget;
  const spend = (n = 1) => {
    left -= n;
    if (left < 0) throw new DebugError("A express\xE3o ficou cara demais para inspe\xE7\xE3o (or\xE7amento esgotado).");
  };
  const items = (v) => {
    const n = v instanceof PyRange ? rangeLen(v) : length(v);
    if (n > LIMITS.collection) throw new DebugError("Cole\xE7\xE3o grande demais para inspe\xE7\xE3o.");
    spend(n);
    return [...iterate(v)];
  };
  const ev = (x) => {
    spend();
    switch (x.type) {
      case "Const":
        return x.isFloat ? new PyFloat(x.value) : x.value;
      case "Name": {
        const v = env.lookup(x.name);
        if (v === void 0) throw new DebugError(`'${x.name}' n\xE3o existe neste escopo agora.`);
        return v;
      }
      case "BinOp":
        return binop(x.op, ev(x.left), ev(x.right), x);
      case "Unary": {
        const v = ev(x.operand);
        if (x.op === "not") return !truthy(v);
        const n = asNum(v);
        if (n === null) throw new DebugError(`O operador '${x.op}' n\xE3o funciona com ${typeName(v)}.`);
        const r = x.op === "-" ? -n : n;
        return v instanceof PyFloat ? new PyFloat(r) : r;
      }
      case "BoolOp": {
        const l = ev(x.left);
        if (x.op === "and" ? !truthy(l) : truthy(l)) return l;
        return ev(x.right);
      }
      case "Compare": {
        let l = ev(x.left);
        for (let i = 0; i < x.ops.length; i++) {
          const r = ev(x.rights[i]);
          if (!cmp(x.ops[i], l, r, x)) return false;
          l = r;
        }
        return true;
      }
      case "List":
        return new PyList(x.items.map(ev));
      case "Tuple":
        return new PyTuple(x.items.map(ev));
      case "Set":
      case "Dict":
        throw new DebugError("Literais de set/dict n\xE3o s\xE3o aceitos em inspe\xE7\xE3o.");
      case "Index":
        return index(ev(x.target), ev(x.index), x);
      case "Attr": {
        if (x.target.type === "Name") {
          const v = env.attr(x.target.name, x.name);
          if (v !== void 0) return v;
        }
        throw new DebugError(`'${x.name}' n\xE3o existe aqui.`);
      }
      case "Method": {
        if (!READ_METHODS.has(x.name))
          throw new DebugError(`${x.name}() pode alterar dados: n\xE3o \xE9 permitido em inspe\xE7\xE3o.`);
        const t2 = ev(x.target);
        const args = x.args.map(ev);
        if (t2 instanceof PyDict) {
          spend(t2.map.size);
          if (x.name === "get") return t2.map.get(keyFor(args[0] ?? null))?.[1] ?? args[1] ?? null;
          const es = [...t2.map.values()];
          if (x.name === "keys") return new PyList(es.map(([k]) => k));
          if (x.name === "values") return new PyList(es.map(([, v]) => v));
          if (x.name === "items") return new PyList(es.map(([k, v]) => new PyTuple([k, v])));
        }
        if (t2 instanceof PyList && (x.name === "count" || x.name === "index")) {
          spend(t2.items.length);
          const i = t2.items.findIndex((y) => cmp("==", y, args[0] ?? null, x));
          if (x.name === "count") return t2.items.filter((y) => cmp("==", y, args[0] ?? null, x)).length;
          if (i < 0) throw new DebugError(`${repr(args[0] ?? null)} n\xE3o est\xE1 na lista.`);
          return i;
        }
        throw new DebugError(`O tipo ${typeName(t2)} n\xE3o tem o m\xE9todo ${x.name}() em inspe\xE7\xE3o.`);
      }
      case "Call": {
        const name = x.func.type === "Name" ? x.func.name : "";
        if (!READ_CALLS.has(name) || env.lookup(name) instanceof PyFunc)
          throw new DebugError(
            `Chamar ${name || "fun\xE7\xF5es"}() n\xE3o \xE9 permitido em inspe\xE7\xE3o: s\xF3 len, abs, min, max, sum, sorted, str, list, tuple e set.`
          );
        const args = x.args.map(ev);
        const a = args[0] ?? null;
        if (args.length !== 1 && !(name === "min" || name === "max" || name === "sum"))
          throw new DebugError(`${name}() espera 1 argumento em inspe\xE7\xE3o.`);
        switch (name) {
          case "len":
            return length(a);
          case "abs": {
            const n = asNum(a);
            if (n === null) throw new DebugError("abs() s\xF3 aceita n\xFAmeros.");
            return a instanceof PyFloat ? new PyFloat(Math.abs(n)) : Math.abs(n);
          }
          case "str":
            return str(a).slice(0, LIMITS.string);
          case "list":
            return new PyList(items(a));
          case "tuple":
            return new PyTuple(items(a));
          case "set": {
            const s2 = new PySet();
            for (const v of items(a)) s2.map.set(keyFor(v), v);
            return s2;
          }
          case "sorted": {
            const xs = items(a);
            spend(xs.length * 4);
            return new PyList([...xs].sort(compare));
          }
          default: {
            const xs = args.length === 1 ? items(a) : args;
            if (name === "sum") return xs.reduce((acc, v) => binop("+", acc, v, x), 0);
            if (!xs.length) throw new DebugError(`${name}() de uma cole\xE7\xE3o vazia.`);
            return xs.reduce((b, v) => (name === "min" ? compare(v, b) < 0 : compare(v, b) > 0) ? v : b);
          }
        }
      }
    }
  };
  try {
    return ev(e2);
  } catch (err) {
    if (err instanceof DebugError) throw err;
    if (err instanceof ScriptError || err instanceof ValueError) throw new DebugError(err.message);
    throw err;
  }
}
function keyFor(v) {
  try {
    return keyOf(v);
  } catch (e2) {
    throw new DebugError(e2 instanceof Error ? e2.message : "Chave inv\xE1lida.");
  }
}
var VIEW_LIMITS = { depth: 3, items: 50, text: 120, nodes: 400 };
function describeValue(v, limits = VIEW_LIMITS) {
  let nodes = limits.nodes;
  const walk = (x, depth, parents) => {
    nodes--;
    const type = typeName(x);
    const text = repr(x, { n: limits.text });
    const node = {
      type,
      text: text.length > limits.text ? text.slice(0, limits.text) + "\u2026" : text
    };
    let entries = null;
    if (x instanceof PyList || x instanceof PyTuple) entries = x.items.map((y, i) => [String(i), y]);
    else if (x instanceof PyDict) entries = [...x.map.values()].map(([k, y]) => [repr(k, { n: 40 }), y]);
    else if (x instanceof PySet) entries = [...x.map.values()].map((y, i) => [String(i), y]);
    else if (typeof x === "string" && x.length > limits.text) node.size = x.length;
    if (!entries) return node;
    node.size = entries.length;
    if (parents.includes(x)) return { ...node, cycle: true };
    if (depth >= limits.depth || nodes <= 0) return { ...node, truncated: entries.length > 0 };
    const shown = entries.slice(0, limits.items);
    node.children = shown.map(([k, y]) => [k, walk(y, depth + 1, [...parents, x])]);
    if (entries.length > shown.length) node.truncated = true;
    return node;
  };
  return walk(v, 0, []);
}

// packages/scripting/src/pythonRuntime.ts
function compile(source, caps, requirements) {
  try {
    const program = parse(source);
    const diagnostics = validate2(program, caps, requirements);
    return diagnostics.length ? { ok: false, diagnostics } : { ok: true, program };
  } catch (e2) {
    if (e2 instanceof ScriptError) return { ok: false, diagnostics: [e2.diagnostic] };
    throw e2;
  }
}
var semanticVersion = "python-1";
var programs = /* @__PURE__ */ new WeakMap();
var expressions = /* @__PURE__ */ new WeakMap();
function literal(input) {
  if (input === null) return "None";
  if (typeof input === "boolean") return input ? "True" : "False";
  if (Array.isArray(input)) return "[" + input.map(literal).join(", ") + "]";
  if (typeof input === "object")
    return "{" + Object.entries(input).map(([key2, value]) => literal(key2) + ": " + literal(value)).join(", ") + "}";
  return JSON.stringify(input);
}
var pythonRuntime = {
  language: "python",
  semanticVersion,
  costModel: "python-ticks-1",
  capabilities: Object.freeze(Object.keys(FEATURE_NAMES)),
  prepare(document, context) {
    if (document.language !== this.language)
      return {
        ok: false,
        diagnostics: [
          { kind: "unsupported", message: "C\xF3digo incompat\xEDvel com a campanha Python.", line: 1, column: 1 }
        ]
      };
    const requirements = { syntax: /* @__PURE__ */ new Set(), functions: /* @__PURE__ */ new Set() };
    const result = compile(document.code, context, requirements);
    if (!result.ok) return result;
    const program = Object.freeze({
      language: this.language,
      hash: codeHash(document.code),
      semanticVersion,
      diagnostics: Object.freeze([]),
      requirements: Object.freeze({
        syntax: Object.freeze([...requirements.syntax]),
        functions: Object.freeze([...requirements.functions])
      }),
      sourceLines: document.code.split("\n").length
    });
    programs.set(program, result.program);
    return { ok: true, program };
  },
  createExecution(program, host, meter) {
    const ast = programs.get(program);
    if (!ast || program.language !== this.language || program.semanticVersion !== semanticVersion)
      throw new Error("Programa preparado incompat\xEDvel com o runtime Python.");
    return createRunner(ast, host, meter);
  },
  parseWatch(source) {
    const expression = Object.freeze({ source });
    try {
      expressions.set(expression, parseWatch(source));
    } catch (error) {
      if (error instanceof DebugError) throw new ObservationError(error.message);
      throw error;
    }
    return expression;
  },
  observe(execution, host) {
    const evaluate2 = (expression, budget) => {
      const ast = expressions.get(expression);
      if (!ast) throw new ObservationError("Express\xE3o observacional incompat\xEDvel.");
      try {
        return evalReadonly(ast, { lookup: (name) => execution.peek(name), attr: host.attr }, budget);
      } catch (error) {
        if (error instanceof DebugError) throw new ObservationError(error.message);
        throw error;
      }
    };
    return {
      frame(index2) {
        const vars = execution.frameVars(index2);
        return vars && [...vars].slice(0, 60).map(([name, value]) => [name, describeValue(value)]);
      },
      evaluate: (expression) => describeValue(evaluate2(expression)),
      condition: (expression, budget) => truthy(evaluate2(expression, budget))
    };
  },
  discoverTests(source) {
    try {
      return {
        names: parse(source).flatMap(
          (statement) => statement.type === "Def" && statement.name.startsWith("test_") ? [statement.name] : []
        ).slice(0, 200)
      };
    } catch (error) {
      return { names: [], error: error instanceof Error ? error.message : String(error) };
    }
  },
  testSource(source, name) {
    const lines = source.split("\n");
    const keep = /* @__PURE__ */ new Set();
    const statements = parse(source);
    statements.forEach((statement, index2) => {
      if (statement.type !== "Def" && statement.type !== "Assign") return;
      const end = statements[index2 + 1]?.line ?? lines.length + 1;
      for (let line2 = statement.line; line2 < end; line2++) keep.add(line2);
    });
    return lines.map((text, index2) => keep.has(index2 + 1) ? text : "").join("\n") + `
${name}()
`;
  },
  callSource(source, args, output, preferred) {
    const definitions = parse(source).filter((statement) => statement.type === "Def");
    const selected = definitions.find((statement) => statement.name === preferred) ?? definitions.at(-1);
    if (!selected || !args)
      throw new ScriptError({
        kind: "syntax",
        message: "Defina uma fun\xE7\xE3o para calcular o resultado.",
        line: 1,
        column: 1
      });
    return source + "\n" + output + " = " + selected.name + "(" + args.map(literal).join(", ") + ")\n";
  }
};

// packages/scripting/src/runtimeRegistry.ts
var runtimes = Object.freeze({ python: Object.freeze(pythonRuntime) });
var registeredRuntimes = Object.freeze(Object.keys(runtimes));
function runtimeFor(id) {
  const language = languageDefinition(id);
  if (language?.availability !== "available")
    throw new Error(`Runtime indispon\xEDvel: ${language?.name ?? "linguagem desconhecida"}.`);
  return runtimes[language.id];
}

// apps/game/src/runtime/guildHost.ts
var GUILD_ARITIES = [
  ["get_available_resource", [1, 1]],
  ["get_reserved_resource", [1, 1]],
  ["reserve_resource", [2, 3]],
  ["release_reservation", [1, 1]],
  ["get_reservation_state", [1, 1]],
  ["send_message", [2, 2]],
  ["receive_message", [0, 0]],
  ["has_message", [0, 0]],
  ["broadcast_message", [1, 1]],
  ["wait_message", [1, 1]],
  ["shared_get", [1, 1]],
  ["shared_set", [2, 2]],
  ["atomic_add", [2, 2]],
  ["compare_and_set", [3, 3]],
  ["acquire_lock", [2, 2]],
  ["release_lock", [1, 1]],
  ["acquire_semaphore", [2, 3]],
  ["release_semaphore", [1, 1]],
  ["enqueue_task", [2, 2]],
  ["claim_task", [1, 1]],
  ["complete_task", [1, 1]],
  ["fail_task", [1, 1]],
  ["reserve_tile", [3, 3]],
  ["release_tile", [2, 2]],
  ["join_ally_encounter", [1, 1]],
  ["get_allies", [0, 0]],
  ["get_ally_health", [1, 1]],
  ["get_ally_position", [1, 1]],
  ["heal_ally", [1, 1]]
];
function payload(value) {
  let budget = 256;
  const copy = (v, depth) => {
    if (--budget < 0 || depth > 6) throw new HostError("Valor compartilhado grande ou profundo demais.");
    if (v === null || typeof v === "boolean" || typeof v === "number" || typeof v === "string") return v;
    if (v instanceof PyFloat) return { kind: "float", value: v.v };
    if (v instanceof PyList || v instanceof PyTuple) {
      if (v.items.length > 64) throw new HostError("A mensagem aceita at\xE9 64 elementos por cole\xE7\xE3o.");
      return {
        kind: v instanceof PyList ? "list" : "tuple",
        items: v.items.map((item) => copy(item, depth + 1))
      };
    }
    if (v instanceof PyDict && v.map.size <= 64) {
      return {
        kind: "dict",
        items: [...v.map.values()].map(([k, x]) => {
          if (typeof k !== "string")
            throw new HostError("Use chaves de texto nos dicion\xE1rios compartilhados.");
          return [k, copy(x, depth + 1)];
        })
      };
    }
    throw new HostError("Envie n\xFAmeros, booleanos, texto, listas, tuplas ou dicion\xE1rios limitados.");
  };
  const data = copy(value, 0);
  if (!validPayload(data)) throw new HostError("O valor compartilhado excede o limite permitido.");
  return data;
}
function python(value) {
  if (value === void 0 || value === null || typeof value !== "object") return value ?? null;
  if (value.kind === "float") return new PyFloat(value.value);
  if (value.kind === "tuple") return new PyTuple(value.items.map(python));
  if (value.kind === "list") return new PyList(value.items.map(python));
  const result = new PyDict();
  for (const [key2, item] of value.items)
    result.map.set(hashKey(key2), [key2, python(item)]);
  return result;
}
function guildCall(world, name, args, resource) {
  const g2 = world.guildServices;
  const actor = world.adventurerId;
  const tick2 = world.state.tick;
  const result = (value, ticks = 1) => ({ value, ticks });
  const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => {
    if (typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max) return n;
    throw new HostError(`${name}() espera um inteiro entre ${min} e ${max}.`);
  };
  const key2 = (s2) => {
    if (typeof s2 === "string" && s2.length > 0 && s2.length <= 48) return s2;
    throw new HostError(`${name}() espera um nome de 1 a 48 caracteres.`);
  };
  const read = () => {
    const message = g2.receive(actor);
    return message ? new PyTuple([message.from, python(message.value)]) : null;
  };
  switch (name) {
    case "get_available_resource": {
      const id = resource(args[0]);
      return result(world.stock(id) - g2.reserved(id));
    }
    case "get_reserved_resource":
      return result(g2.reserved(resource(args[0])));
    case "reserve_resource":
      return result(
        g2.reserve(resource(args[0]), integer(args[1], 1), integer(args[2] ?? 1e3, 1, GUILD_LIMITS.wait)),
        3
      );
    case "release_reservation":
      return result(g2.release(integer(args[0], 1)), 2);
    case "get_reservation_state":
      return result(g2.reservation(integer(args[0], 1))?.state ?? null);
    case "send_message":
      return result(g2.send([integer(args[0], 1, 32)], payload(args[1])), 3);
    case "broadcast_message": {
      const to = [1, ...world.state.guild?.members.map((member) => member.id) ?? []].filter(
        (id) => id !== actor
      );
      return result(g2.send(to, payload(args[0])), 2 + to.length);
    }
    case "receive_message":
      return result(read(), 2);
    case "has_message":
      return result(g2.hasMessage(actor));
    case "wait_message": {
      const timeout = integer(args[0], 0, GUILD_LIMITS.wait);
      const ready = () => g2.hasMessage(actor);
      if (ready() || timeout === 0 || !g2.state) return result(read(), 2);
      return { value: null, ticks: 1, wait: { kind: "message", until: tick2 + timeout, ready, finish: read } };
    }
    case "shared_get":
      return result(python(g2.read(key2(args[0]))));
    case "shared_set":
      return result(g2.write(key2(args[0]), payload(args[1])), 2);
    case "atomic_add":
      return result(g2.add(key2(args[0]), integer(args[1], -Number.MAX_SAFE_INTEGER)), 2);
    case "compare_and_set": {
      const name2 = key2(args[0]);
      const expected = payload(args[1]);
      const replacement = payload(args[2]);
      return result(eq(python(g2.read(name2)), python(expected)) && g2.write(name2, replacement), 2);
    }
    case "acquire_lock":
    case "acquire_semaphore": {
      const limit = name === "acquire_semaphore" ? integer(args[2] ?? 2, 1, 8) : 1;
      const timeout = integer(args[1], 0, GUILD_LIMITS.wait);
      const label = key2(args[0]);
      const entry = g2.queueLock(`${name === "acquire_lock" ? "L" : "S"}:${label}`, limit, timeout);
      if (!entry) return result(false, 2);
      if (entry.ready() || !timeout) return result(entry.finish(), 2);
      return {
        value: null,
        ticks: 1,
        wait: { kind: "lock", label, until: tick2 + timeout, ready: entry.ready, finish: entry.finish }
      };
    }
    case "release_lock":
    case "release_semaphore":
      return result(g2.unlock(`${name === "release_lock" ? "L" : "S"}:${key2(args[0])}`), 2);
    case "enqueue_task":
      return result(g2.enqueue(key2(args[0]), payload(args[1])), 3);
    case "claim_task": {
      const task = g2.claim(key2(args[0]));
      return result(task ? new PyTuple([task.id, python(task.value), task.attempts]) : null, 3);
    }
    case "complete_task":
    case "fail_task":
      return result(g2.resolveTask(integer(args[0], 1), name === "complete_task"), 3);
    case "reserve_tile":
    case "release_tile": {
      const { w, h, dun, enc: enc2, training } = world.state;
      if (dun.active || enc2?.active || training.active) return result(false);
      const x = integer(args[0], 0, w - 1);
      const y = integer(args[1], 0, h - 1);
      return name === "reserve_tile" ? result(g2.reserveTile(x, y, integer(args[2], 1, GUILD_LIMITS.wait)), 3) : result(g2.releaseTile(x, y), 2);
    }
    case "join_ally_encounter": {
      const { ok, ticks } = world.joinPrimaryEncounter(integer(args[0], 1, 32));
      return result(ok, ticks);
    }
    case "get_allies":
      return result(new PyList(world.encounterParty().filter((id) => id !== actor)));
    case "get_ally_health":
      return result(world.encounterAlly(integer(args[0], 1, 32))?.hp ?? null);
    case "get_ally_position": {
      const ally = world.encounterAlly(integer(args[0], 1, 32));
      return result(ally ? new PyTuple([ally.x, ally.y]) : null);
    }
    case "heal_ally": {
      const { ok, ticks } = world.healAlly(integer(args[0], 1, 32));
      return result(ok, ticks);
    }
  }
  return void 0;
}

// apps/game/src/runtime/adminHost.ts
var ADMIN_ARITIES = [
  ["has_tech", [1, 1]],
  ["can_learn_tech", [1, 1]],
  ["learn_tech", [1, 1]],
  ["recruit_adventurer", [1, 1]],
  ["get_registered_scripts", [0, 0]],
  ["run_registered", [2, 2]],
  ["get_script_state", [1, 1]],
  ["stop_adventurer", [1, 1]]
];
var ADMIN_SET = new Set(ADMIN_ARITIES.map(([name]) => name));
var solo = (world) => ({
  canLearn: (id) => !world.state.techs.includes(id) && !world.buyBlock(id),
  learn: (id) => world.buy(id).ok,
  adminRecruit: () => false,
  scripts: () => [],
  runRegistered: () => false,
  scriptState: () => null,
  stopAdventurer: () => false
});
function adminCall(host, world, name, args) {
  const admin = host ?? solo(world);
  const text = (v, max) => {
    if (typeof v === "string" && v.trim().length > 0 && v.length <= max) return v.trim();
    throw new HostError(`${name}() espera um texto de 1 a ${max} caracteres.`);
  };
  const member = (v) => {
    if (typeof v === "number" && Number.isInteger(v) && v >= 2 && v <= 32) return v;
    throw new HostError(`${name}() espera o ID de outro aventureiro (2 a 32).`);
  };
  const leader = () => {
    if (world.adventurerId !== FIRST_ADVENTURER)
      throw new HostError(`${name}() \xE9 uma a\xE7\xE3o administrativa: s\xF3 o l\xEDder (ID 1) a executa.`);
  };
  const tech = (v) => {
    const id = text(v, 40);
    if (!techById(id)) throw new HostError(`Conhecimento desconhecido: "${id}".`);
    return id;
  };
  switch (name) {
    case "has_tech":
      return { value: world.state.techs.includes(tech(args[0])), ticks: 1 };
    case "can_learn_tech":
      return { value: admin.canLearn(tech(args[0])), ticks: 1 };
    case "learn_tech":
      leader();
      return { value: admin.learn(tech(args[0]), "script"), ticks: 10 };
    case "recruit_adventurer":
      leader();
      return { value: admin.adminRecruit(text(args[0], 60), "script"), ticks: 50 };
    case "get_registered_scripts":
      return { value: new PyList(admin.scripts()), ticks: 1 };
    case "run_registered":
      leader();
      return { value: admin.runRegistered(member(args[0]), text(args[1], 36), "script"), ticks: 10 };
    case "get_script_state": {
      const id = args[0];
      if (typeof id !== "number" || !Number.isInteger(id) || id < 1 || id > 32)
        throw new HostError(`${name}() espera um ID de 1 a 32.`);
      return { value: admin.scriptState(id), ticks: 1 };
    }
    case "stop_adventurer":
      leader();
      return { value: admin.stopAdventurer(member(args[0]), "script"), ticks: 5 };
  }
  throw new HostError(`${name}() desconhecida.`);
}

// apps/game/src/runtime/baseHost.ts
var BASE_ARITIES = [
  ["get_base_width", [0, 0]],
  ["get_base_height", [0, 0]],
  ["get_facilities", [0, 0]],
  ["can_build", [3, 4]],
  ["build", [3, 4]],
  ["get_facility_type", [1, 1]],
  ["get_facility_level", [1, 1]],
  ["get_facility_state", [1, 1]],
  ["can_upgrade_facility", [1, 1]],
  ["upgrade_facility", [1, 1]],
  ["move_facility", [3, 4]],
  ["dismantle_facility", [1, 1]],
  ["expand_base", [0, 0]],
  ["get_build_cost", [1, 1]],
  ["get_production_queue", [1, 1]],
  ["get_queue_capacity", [1, 1]],
  ["can_enqueue_production", [3, 3]],
  ["enqueue_production", [3, 4]],
  ["get_job_state", [1, 1]],
  ["get_job_progress", [1, 1]],
  ["set_job_priority", [2, 2]],
  ["cancel_job", [1, 1]],
  ["collect_production", [1, 1]],
  ["get_industrial_cost", [1, 1]],
  ["get_material_stock", [1, 1]],
  ["get_material_capacity", [1, 1]],
  ["set_material_limit", [2, 2]],
  ["set_facility_priority", [2, 2]],
  ["pause_facility", [1, 1]],
  ["resume_facility", [1, 1]],
  ["get_production_rate", [1, 1]],
  ["get_consumption_rate", [1, 1]],
  ["get_energy_supply", [0, 0]],
  ["get_energy_demand", [0, 0]],
  ["set_industrial_reserve", [1, 1]],
  ["set_facility_energy_limit", [2, 2]],
  ["research_at", [2, 2]],
  ["train_at", [2, 2]],
  ["recover_at", [1, 1]],
  ["prepare_expedition", [3, 3]],
  ["travel_from_base", [2, 2]],
  ["workshop_upgrade", [2, 2]],
  ["workshop_recycle", [2, 2]],
  ["workshop_enchant", [3, 3]],
  ["get_market_stock", [1, 1]],
  ["get_buy_price", [1, 2]],
  ["get_sell_price", [1, 2]],
  ["market_buy", [3, 4]],
  ["market_sell", [3, 3]],
  ["set_budget", [2, 2]],
  ["get_budget", [1, 1]],
  ["reserve_budget", [3, 3]]
];
function baseCall(world, name, args, resource) {
  const base = world.base;
  const result = (value, ticks = 1) => ({ value, ticks });
  const integer = (n, min = 0, max = Number.MAX_SAFE_INTEGER) => {
    if (typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max) return n;
    throw new HostError(`${name}() espera um inteiro entre ${min} e ${max}.`);
  };
  const building = (v) => {
    if (v instanceof PyEnum && v.type === "Building" && FACILITY_IDS.includes(v.name))
      return v.name;
    throw new HostError(`${name}() espera uma instala\xE7\xE3o, como Building.Headquarters.`);
  };
  const rotated = (v) => {
    if (v === void 0 || typeof v === "boolean") return v ?? false;
    throw new HostError(`${name}() espera True ou False na orienta\xE7\xE3o.`);
  };
  const recipe = (v) => {
    const id = v instanceof PyEnum && (v.type === "Recipe" || v.type === "IndustrialRecipe") ? industryConstant(v.name) : void 0;
    if (!id) throw new HostError(`${name}() espera uma receita industrial.`);
    return id;
  };
  const material2 = (v) => {
    if (v instanceof PyEnum && v.type === "Material" && Object.hasOwn(MATERIALS, v.name))
      return v.name;
    throw new HostError("Use um material refinado, como Material.gel.");
  };
  const destination = (v) => {
    if (v instanceof PyEnum) {
      if (v.type === "Dungeon" && ["Crypt", "Crystal", "Maze"].includes(v.name))
        return { kind: "dungeon", id: v.name.toLowerCase() };
      const encounter = v.type === "Encounter" ? encounterByConstant(v.name) : void 0;
      if (encounter) return { kind: "encounter", id: encounter.id };
    }
    throw new HostError(`${name}() espera uma masmorra ou encontro conhecido.`);
  };
  const label = (v) => {
    if (typeof v === "string" && v.length >= 1 && v.length <= 32) return v;
    throw new HostError(`${name}() espera um nome de 1 a 32 caracteres.`);
  };
  switch (name) {
    case "get_base_width":
    case "get_base_height":
      return result(base.size);
    case "get_facilities":
      return result(new PyList(base.state?.facilities.map((site) => site.id) ?? []));
    case "can_build":
    case "build": {
      const type = building(args[0]);
      const x = integer(args[1], 0, 31);
      const y = integer(args[2], 0, 31);
      const turn = rotated(args[3]);
      return name === "can_build" ? result(base.buildBlock(type, x, y, turn) === null) : result(base.build(type, x, y, turn), 4);
    }
    case "get_facility_type": {
      const type = base.facility(integer(args[0], 1))?.type;
      return result(type ? new PyEnum("Building", type) : null);
    }
    case "get_facility_level":
      return result(base.facility(integer(args[0], 1))?.level ?? null);
    case "get_facility_state": {
      const site = base.facility(integer(args[0], 1));
      if (!site) return result(null);
      if (site.due || site.paused)
        return result(site.due ? site.level ? "UPGRADING" : "UNDER_CONSTRUCTION" : "PAUSED");
      const jobs = base.jobs(site.id);
      if (jobs.some((job) => job.state === "RUNNING")) return result("WORKING");
      return result(jobs.find((job) => job.state.startsWith("WAITING"))?.state ?? "IDLE");
    }
    case "can_upgrade_facility":
      return result(base.canUpgrade(integer(args[0], 1)));
    case "upgrade_facility":
      return result(base.upgrade(integer(args[0], 1)), 4);
    case "move_facility":
      return result(
        base.move(integer(args[0], 1), integer(args[1], 0, 31), integer(args[2], 0, 31), rotated(args[3])),
        4
      );
    case "dismantle_facility":
      return result(base.dismantle(integer(args[0], 1)), 4);
    case "expand_base":
      return result(base.expand(), 4);
    case "get_build_cost": {
      const def = facilityDef(building(args[0]));
      return result(
        new PyList(
          Object.entries({ ...def.cost, ...def.refined }).map(([id, count]) => new PyTuple([id, count]))
        )
      );
    }
    case "get_production_queue":
      return result(
        new PyList(
          base.jobs(integer(args[0], 1)).filter((job) => !["CANCELLED", "COMPLETED"].includes(job.state)).map((job) => job.id)
        )
      );
    case "get_queue_capacity": {
      const site = base.facility(integer(args[0], 1));
      return result(site ? base.queueCapacity(site) : null);
    }
    case "can_enqueue_production":
    case "enqueue_production": {
      const site = integer(args[0], 1);
      const key2 = recipe(args[1]);
      const count = integer(args[2], 1, 50);
      return name === "can_enqueue_production" ? result(base.canEnqueue(site, key2, count)) : result(base.enqueue(site, key2, count, integer(args[3] ?? 0, -9, 9)), 3);
    }
    case "get_job_state":
      return result(base.job(integer(args[0], 1))?.state ?? null);
    case "get_job_progress": {
      const job = base.job(integer(args[0], 1));
      return result(job ? base.progress(job) : null);
    }
    case "set_job_priority":
      return result(base.prioritizeJob(integer(args[0], 1), integer(args[1], -9, 9)), 2);
    case "cancel_job":
      return result(base.cancel(integer(args[0], 1)), 3);
    case "collect_production":
      return result(base.claim(integer(args[0], 1)), 3);
    case "get_industrial_cost": {
      const def = industryRecipe(recipe(args[0]));
      return result(
        new PyList(
          Object.entries({ ...def.cost, ...def.material, ...def.energy ? { energy: def.energy } : {} }).map(
            ([id, count]) => new PyTuple([id, count])
          )
        )
      );
    }
    case "get_material_stock":
      return result(base.material(material2(args[0])));
    case "get_material_capacity":
      return result(base.materialCapacity(material2(args[0])));
    case "set_material_limit":
      return result(base.setMaterialLimit(material2(args[0]), integer(args[1])));
    case "set_facility_priority":
      return result(base.prioritize(integer(args[0], 1), integer(args[1], -9, 9)), 2);
    case "pause_facility":
    case "resume_facility":
      return result(base.pause(integer(args[0], 1), name === "pause_facility"), 2);
    case "get_production_rate":
    case "get_consumption_rate": {
      const data = windowStat(
        world.state.eco.ledger,
        world.state.tick,
        resource(args[0]),
        WINDOW_TICKS.minute
      );
      return result(
        new PyTuple([name === "get_production_rate" ? data.produced : data.consumed, data.observed])
      );
    }
    case "get_energy_supply":
      return result(base.energySupply());
    case "get_energy_demand":
      return result(base.energyDemand());
    case "set_industrial_reserve":
      return result(base.energyReserve(integer(args[0])), 2);
    case "set_facility_energy_limit":
      return result(base.energyLimit(integer(args[0], 1), integer(args[1], 0, 1e3)), 2);
    case "research_at": {
      const arg = args[1];
      const tech = arg instanceof PyEnum && arg.type === "Technology" ? techFromConstant(arg.name) : void 0;
      if (!tech) throw new HostError("Use um conhecimento como Technology.Crafting.");
      const r = base.research(integer(args[0], 1), tech);
      return result(r.ok, r.ticks);
    }
    case "train_at": {
      const arg = args[1];
      if (!(arg instanceof PyEnum) || arg.type !== "Enemy" || !ENEMY_IDS.includes(arg.name))
        throw new HostError("Use uma criatura como Enemy.Slime.");
      const r = base.train(integer(args[0], 1), arg.name);
      return result(r.ok, r.ticks);
    }
    case "recover_at": {
      const r = base.recover(integer(args[0], 1));
      return result(r.ok, r.ticks);
    }
    case "prepare_expedition":
      return result(
        base.prepareExpedition(integer(args[0], 1), destination(args[1]).id, integer(args[2], 0, 30)),
        4
      );
    case "travel_from_base": {
      const target = destination(args[1]);
      const r = base.travel(integer(args[0], 1), target.kind, target.id);
      return result(r.ok, r.ticks);
    }
    case "workshop_upgrade":
    case "workshop_recycle":
    case "workshop_enchant": {
      const arg = args[2];
      const enchant = arg instanceof PyEnum && arg.type === "Enchant" ? enchantByConstant(arg.name)?.id : void 0;
      if (name === "workshop_enchant" && !enchant)
        throw new HostError("Use um encantamento como Enchant.Dynamo.");
      const mode = name === "workshop_upgrade" ? "upgrade" : name === "workshop_recycle" ? "recycle" : "enchant";
      const r = base.equipment(integer(args[0], 1), integer(args[1], 1), mode, enchant);
      return result(r.ok, r.ticks);
    }
    case "get_market_stock":
    case "get_buy_price":
    case "get_sell_price":
    case "market_buy":
    case "market_sell": {
      const good = resource(args[0]);
      if (!MARKET_IDS.includes(good)) return result(null);
      const item = good;
      if (name === "get_market_stock")
        return result(base.available("Market") ? base.state?.market?.stock[item] ?? null : null);
      const count = integer(args[1] ?? 1, 1, 30);
      const side = name === "get_buy_price" || name === "market_buy" ? "buy" : "sell";
      if (name === "get_buy_price" || name === "get_sell_price") return result(base.quote(item, count, side));
      return result(
        base.trade(item, count, side, integer(args[2]), args[3] === void 0 ? void 0 : label(args[3])),
        4
      );
    }
    case "set_budget":
      return result(base.budget(label(args[0]), integer(args[1])), 3);
    case "get_budget": {
      const key2 = label(args[0]);
      const b = base.state?.budgets?.find((record2) => record2.name === key2);
      return result(b ? new PyTuple([b.limit, b.used]) : null);
    }
    case "reserve_budget": {
      const key2 = label(args[0]);
      const value = integer(args[1], 1);
      const ttl = integer(args[2], 1, 1e4);
      const b = base.state?.budgets?.find((record2) => record2.name === key2);
      return result(
        base.available("Treasury") && b && value <= b.limit - b.used ? world.guildServices.reserve("coins", value, ttl) : null,
        3
      );
    }
  }
  return void 0;
}

// apps/game/src/runtime/challengeHost.ts
function toPlain(v) {
  if (v instanceof PyEnum) return v.name;
  if (v instanceof PyFloat) return v.v;
  if (v instanceof PyTuple) return { t: v.items.map(toPlain) };
  if (v instanceof PyList) return v.items.map(toPlain);
  if (typeof v === "number" || typeof v === "string" || typeof v === "boolean" || v === null) return v;
  throw new HostError("Os desafios aceitam n\xFAmeros, textos, booleanos, listas, tuplas e constantes.");
}
function toValue(p) {
  if (Array.isArray(p)) return new PyList(p.map(toValue));
  if (p !== null && typeof p === "object")
    return "t" in p ? new PyTuple(p.t.map(toValue)) : new PyEnum(p.e[0], p.e[1]);
  return p;
}
function challengeCall(world, name, args, meta) {
  try {
    const r = world.chal.call(name, args.map(toPlain), meta);
    return r && { value: toValue(r.value), ticks: Math.max(1, r.ticks) };
  } catch (e2) {
    if (e2 instanceof ChallengeError) throw new HostError(e2.message);
    throw e2;
  }
}
function silenceCost(world) {
  try {
    return world.chal.messageCost();
  } catch (e2) {
    if (e2 instanceof ChallengeError) throw new HostError(e2.message);
    throw e2;
  }
}

// apps/game/src/runtime/gameplayApi.ts
var categories = {
  a\u00E7\u00E3o: "action",
  movimento: "movement",
  "sensor de posi\xE7\xE3o": "position",
  "sensor de ambiente": "observation",
  combate: "combat",
  recursos: "resources",
  tempo: "time",
  diagn\u00F3stico: "diagnostics",
  estrutura: "language",
  constante: "constant",
  invoca\u00E7\u00E3o: "summoning",
  criaturas: "creatures",
  encontro: "encounter",
  masmorra: "dungeon",
  guilda: "guild",
  base: "base",
  algoritmo: "algorithm",
  desafio: "challenge"
};
var operationNames = {
  attack: "combat.attack",
  collect: "resources.collect",
  move: "movement.move",
  get_position: "position.read"
};
var docs = new Map(API.map((entry) => [entry.name, entry]));
var suspension = /* @__PURE__ */ new Set(["wait_message", "acquire_lock", "acquire_semaphore"]);
function catalogGameplay(entries) {
  return Array.from(entries, ([name, arity]) => {
    const doc = docs.get(name);
    return {
      id: operationNames[name] ?? `${doc ? categories[doc.category] : "gameplay"}.${name}`,
      python: name,
      arity,
      doc,
      knowledge: TECHS.filter((tech) => tech.unlocksFunctions.includes(name)).map((tech) => tech.id),
      canBlock: suspension.has(name)
    };
  });
}
function python2(input) {
  if (input === null || typeof input !== "object") return input;
  switch (input.kind) {
    case "float":
      return new PyFloat(input.value);
    case "coordinate":
      return new PyTuple([input.x, input.y]);
    case "enum": {
      const { namespace, name } = input;
      const values = namespace === "Direction" ? ["North", "East", "South", "West"] : Object.hasOwn(NAMESPACES, namespace) ? NAMESPACES[namespace] : void 0;
      if (!values?.includes(name)) throw new HostError("Constante de gameplay desconhecida.");
      return namespace === "Enemy" ? name : new PyEnum(namespace, name);
    }
    case "list":
      return new PyList(input.items.map(python2));
    case "tuple":
      return new PyTuple(input.items.map(python2));
    case "map": {
      const result = new PyDict();
      for (const [key2, value] of input.items) {
        const converted = python2(key2);
        const hash = hashKey(converted);
        if (hash === null || result.map.has(hash))
          throw new HostError("Chave de mapa inv\xE1lida ou duplicada.");
        result.map.set(hash, [converted, python2(value)]);
      }
      return result;
    }
    case "set": {
      const result = new PySet();
      for (const item of input.items) {
        const converted = python2(item);
        const hash = hashKey(converted);
        if (hash === null) throw new HostError("Elemento inv\xE1lido no conjunto.");
        result.map.set(hash, converted);
      }
      return result;
    }
  }
}
function boundary(value) {
  const invalid2 = () => new HostError("O gameplay retornou um valor n\xE3o transport\xE1vel.");
  const ancestors = /* @__PURE__ */ new Set();
  let budget = 16384;
  const encode = (v, depth) => {
    if (--budget < 0 || depth > 32 || ancestors.has(v)) throw invalid2();
    if (v === null || typeof v !== "object") return v;
    if (v instanceof PyFloat) return { kind: "float", value: v.v };
    if (v instanceof PyEnum) return { kind: "enum", namespace: v.type, name: v.name };
    ancestors.add(v);
    try {
      if (v instanceof PyList || v instanceof PyTuple)
        return {
          kind: v instanceof PyList ? "list" : "tuple",
          items: v.items.map((item) => encode(item, depth + 1))
        };
      if (v instanceof PySet)
        return { kind: "set", items: [...v.map.values()].map((item) => encode(item, depth + 1)) };
      if (v instanceof PyDict)
        return {
          kind: "map",
          items: [...v.map.values()].map(([k, item]) => [encode(k, depth + 1), encode(item, depth + 1)])
        };
      throw invalid2();
    } finally {
      ancestors.delete(v);
    }
  };
  return copyBoundaryValue(encode(value, 0));
}
function bindGameplay(host, operations) {
  return (operation, args) => {
    const descriptor = operations.get(operation);
    if (!descriptor) throw new HostError("Opera\xE7\xE3o de gameplay desconhecida.");
    if (args.length < descriptor.arity[0] || args.length > descriptor.arity[1])
      throw new HostError("Quantidade de argumentos inv\xE1lida.");
    const converted = args.map((value) => python2(copyBoundaryValue(value)));
    const reply = host.call(descriptor.python, converted);
    if (!reply.wait) return { value: boundary(reply.value), ticks: reply.ticks };
    return {
      value: boundary(reply.value),
      ticks: reply.ticks,
      wait: {
        ...reply.wait,
        finish: () => boundary(reply.wait.finish())
      }
    };
  };
}

// apps/game/src/runtime/hostApi.ts
var DIRS3 = ["North", "East", "South", "West"];
var DIR_VEC = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0]
];
var CHAL_NAMES = /* @__PURE__ */ new Set([...CHALLENGE_ARITIES.map(([n]) => n), "move", "can_move"]);
var CALLABLE = new Map([
  ...ADMIN_ARITIES,
  ...GUILD_ARITIES,
  ...BASE_ARITIES,
  ...CHALLENGE_ARITIES,
  ...ABYSS_ARITIES,
  ...ENDGAME_COMBAT_ARITIES,
  ["get_self_id", [0, 0]],
  ["get_self_name", [0, 0]],
  ["get_adventurers", [0, 0]],
  ["get_adventurer_state", [1, 1]],
  ["attack", [0, 1]],
  ["collect", [0, 0]],
  ["move", [1, 1]],
  ["can_move", [1, 1]],
  ["get_position", [0, 0]],
  ["get_pos_x", [0, 0]],
  ["get_pos_y", [0, 0]],
  ["get_width", [0, 0]],
  ["get_height", [0, 0]],
  ["enemy_nearby", [0, 0]],
  ["get_enemy_type", [0, 1]],
  ["can_attack", [0, 0]],
  ["can_collect", [0, 0]],
  ["get_enemy_health", [0, 1]],
  ["get_health", [0, 0]],
  ["get_max_health", [0, 0]],
  ["is_alive", [0, 0]],
  ["get_mana", [0, 0]],
  ["get_max_mana", [0, 0]],
  ["get_stat", [1, 1]],
  ["equip", [1, 1]],
  ["unequip", [1, 1]],
  ["get_equipped", [1, 1]],
  ["get_equipment", [0, 0]],
  ["get_items", [0, 1]],
  ["get_item_type", [1, 1]],
  ["get_item_stat", [2, 2]],
  ["enter_training", [1, 1]],
  ["leave_training", [0, 0]],
  ["is_training", [0, 0]],
  ["rest", [0, 0]],
  ["craft", [1, 2]],
  ["can_craft", [1, 2]],
  ["get_recipe_cost", [2, 2]],
  ["get_item_count", [1, 1]],
  ["can_use_item", [1, 1]],
  ["use_item", [1, 1]],
  ["upgrade_item", [1, 1]],
  ["get_item_level", [1, 1]],
  ["recycle_item", [1, 1]],
  ["enchant", [2, 2]],
  ["cast", [1, 2]],
  ["can_cast", [1, 2]],
  ["get_cooldown", [1, 1]],
  ["has_effect", [1, 1]],
  ["get_effect_duration", [1, 1]],
  ["get_enemy_max_health", [0, 1]],
  ["get_enemy_attack", [0, 1]],
  ["get_enemy_resistance", [1, 2]],
  ["enter_encounter", [1, 1]],
  ["leave_encounter", [0, 0]],
  ["get_encounter_state", [0, 0]],
  ["get_enemies", [0, 0]],
  ["get_enemy_position", [1, 1]],
  ["get_enemy_distance", [1, 1]],
  ["get_enemy_behavior", [1, 1]],
  ["dodge", [1, 1]],
  ["get_incoming_attacks", [0, 0]],
  ["get_attack_cells", [1, 1]],
  ["get_attack_impact_tick", [1, 1]],
  ["get_recent_actions", [0, 0]],
  ["get_damage_taken", [0, 0]],
  ["get_boss_phase", [0, 0]],
  ["get_boss_health", [0, 0]],
  ["get_boss_parts", [0, 0]],
  ["get_gold", [0, 0]],
  ["get_resource", [1, 1]],
  ["get_level", [0, 0]],
  ["get_experience", [0, 0]],
  ["get_tick", [0, 0]],
  ["wait", [1, 1]],
  ["prepare_circle", [0, 0]],
  ["summon", [1, 1]],
  ["can_summon", [1, 1]],
  ["clear_tile", [0, 0]],
  ["get_tile_type", [0, 1]],
  ["get_enemy_state", [0, 0]],
  ["measure", [0, 1]],
  ["swap", [1, 1]],
  ["get_synergy", [0, 0]],
  ["is_fused", [0, 0]],
  ["get_fusion_size", [0, 0]],
  ["get_cost", [1, 1]],
  ["set_energy_mode", [1, 1]],
  ["set_energy_reserve", [1, 1]],
  ["is_energy_active", [0, 0]],
  ["get_capacity", [1, 1]],
  ["use_holy_water", [0, 0]],
  ["get_blessing", [0, 0]],
  ["is_unlocked", [1, 1]],
  ["can_unlock", [1, 1]],
  ["get_unlock_cost", [1, 1]],
  ["unlock", [1, 1]],
  ["craft_catalyst", [1, 1]],
  ["use_catalyst", [0, 0]],
  ["is_corrupted", [0, 0]],
  ["get_corruption", [0, 0]],
  ["enter_dungeon", [1, 1]],
  ["leave_dungeon", [0, 0]],
  ["get_world_type", [0, 0]],
  ["get_dungeon_id", [0, 0]],
  ["get_visible_tiles", [0, 0]],
  ["is_visible", [2, 2]],
  ["is_discovered", [2, 2]],
  ["get_move_cost", [1, 1]],
  ["get_exit_position", [0, 0]],
  ["get_exploration_progress", [0, 0]],
  ["get_objects", [0, 0]],
  ["get_object_type", [1, 1]],
  ["get_object_position", [1, 1]],
  ["get_object_info", [1, 1]],
  ["interact", [1, 1]],
  ["get_keys", [0, 0]],
  ["get_traps", [0, 0]],
  ["get_trap_state", [1, 1]],
  ["get_trap_next_activation", [1, 1]],
  ["get_trap_cells", [1, 1]],
  ["create_maze", [1, 1]],
  ["reuse_maze", [0, 0]]
]);
var GAMEPLAY_OPERATIONS = catalogGameplay(CALLABLE);
var SEMANTIC_OPERATIONS = new Map(GAMEPLAY_OPERATIONS.map((op) => [op.id, op]));
var OPERATIONS_BY_PYTHON = new Map(GAMEPLAY_OPERATIONS.map((op) => [op.python, op]));
var costsFromConfig = () => ({
  condition: CONFIG.costs.condition,
  iteration: CONFIG.costs.iteration,
  assign: CONFIG.costs.assign,
  op: CONFIG.costs.op,
  call: CONFIG.costs.call,
  return: CONFIG.costs.return,
  statement: CONFIG.costs.statement,
  collectionOp: CONFIG.costs.collectionOp,
  print: CONFIG.costs.print
});
var key = (x, y) => `${x},${y}`;
function createHost(world, stats, print, meta = () => ({ instructions: 0, script: "" })) {
  const s2 = world.state;
  const allowed = /* @__PURE__ */ new Map();
  for (const name of unlockedFunctions(s2.techs)) {
    const operation = OPERATIONS_BY_PYTHON.get(name);
    if (operation) allowed.set(name, operation);
  }
  const sense = (value) => {
    stats.senses++;
    return { value, ticks: CONFIG.costs.sense };
  };
  const resArg = (name, r) => {
    const id = r instanceof PyEnum && r.type === "Resource" ? RESOURCE_IDS.find((k) => RESOURCE_ENUM[k] === r.name) : void 0;
    if (!id) throw new HostError(`${name}() espera um recurso, como Resource.Coins ou Resource.Gelatin.`);
    return id;
  };
  const techArg = (name, v) => {
    const id = v instanceof PyEnum && v.type === "Technology" ? techFromConstant(v.name) : void 0;
    if (!id) throw new HostError(`${name}() espera um conhecimento, como Technology.Skeleton.`);
    return id;
  };
  const enemyArg = (name, v) => {
    if (typeof v === "string" && isEnemyId(v)) return v;
    throw new HostError(`${name}() espera uma criatura, como Enemy.Skeleton.`);
  };
  const act = (r) => {
    if (!r.ok) stats.idleTicks += r.ticks;
    return { value: r.ok, ticks: r.ticks };
  };
  const recipeArg = (name, v) => {
    const d = v instanceof PyEnum && v.type === "Recipe" ? recipeByConstant(v.name) : void 0;
    if (!d) throw new HostError(`${name}() espera uma receita, como Recipe.BoneSword.`);
    return d.id;
  };
  const recipeArgs = (name, a) => {
    const n = a.length > 1 ? a[1] : 1;
    if (typeof n !== "number" || !Number.isInteger(n))
      throw new HostError(`${name}() espera a quantidade como inteiro.`);
    return [recipeArg(name, a[0]), n];
  };
  const itemArg = (name, v) => {
    const d = v instanceof PyEnum && v.type === "Item" ? itemByConstant(v.name) : void 0;
    if (!d) throw new HostError(`${name}() espera um item, como Item.MinorHealthPotion.`);
    return d.id;
  };
  const enchantArg = (name, v) => {
    const d = v instanceof PyEnum && v.type === "Enchant" ? enchantByConstant(v.name) : void 0;
    if (!d) throw new HostError(`${name}() espera um encantamento, como Enchant.Power.`);
    return d.id;
  };
  const uidArg = (name, v) => {
    if (typeof v !== "number" || !Number.isInteger(v))
      throw new HostError(`${name}() espera o id (inteiro) de uma pe\xE7a, como os de get_items().`);
    return v;
  };
  const skillArg = (name, v) => {
    const d = v instanceof PyEnum && v.type === "Skill" ? skillByConstant(v.name) : void 0;
    if (!d) throw new HostError(`${name}() espera uma habilidade, como Skill.PowerStrike.`);
    return d.id;
  };
  const effectArg = (name, v) => {
    const d = v instanceof PyEnum && v.type === "Effect" ? effectByConstant(v.name) : void 0;
    if (!d) throw new HostError(`${name}() espera um efeito, como Effect.Burning.`);
    return d.id;
  };
  const slotArg = (name, v) => {
    const d = v instanceof PyEnum && v.type === "Slot" ? slotByName(v.name) : void 0;
    if (!d) throw new HostError(`${name}() espera um slot, como Slot.Weapon.`);
    return d.id;
  };
  const dirArg2 = (name, v) => {
    if (v instanceof PyEnum && v.type === "Direction" && DIRS3.includes(v.name))
      return v.name;
    throw new HostError(`${name}() espera uma dire\xE7\xE3o: North, South, East ou West.`);
  };
  const enc2 = () => world.state.enc?.active === true;
  const dun = () => world.state.dun.active !== null;
  const D = () => world.dunSys;
  const intArg = (name, v, what) => {
    if (typeof v !== "number" || !Number.isInteger(v))
      throw new HostError(`${name}() espera ${what} (inteiro).`);
    return v;
  };
  const infoDict = (info) => {
    const d = new PyDict();
    for (const [k, v] of Object.entries(info)) {
      const val = Array.isArray(v) ? Array.isArray(v[0]) ? new PyList(v.map((c2) => new PyTuple(c2))) : new PyTuple(v) : v;
      d.map.set(hashKey(k), [k, val]);
    }
    return d;
  };
  const dunKinds = Object.fromEntries(DUNGEON_ENUM.map((k) => [k.toLowerCase(), k]));
  void dunKinds;
  const mino = () => {
    const m2 = D().site?.mino;
    return m2 && D().minoVisible() ? m2 : null;
  };
  const minoArg = (name, v) => {
    if (typeof v !== "number" || !Number.isInteger(v))
      throw new HostError(`${name}() espera o id (inteiro) de um inimigo, como os de get_enemies().`);
    if (!world.has("target_sense")) throw new HostError(`${name}(id) exige o conhecimento Sele\xE7\xE3o de alvos.`);
    return v === 1 ? mino() : null;
  };
  const foeArg = (name, v) => {
    if (typeof v !== "number" || !Number.isInteger(v))
      throw new HostError(`${name}() espera o id (inteiro) de um inimigo, como os de get_enemies().`);
    if (!world.has("target_sense")) throw new HostError(`${name}(id) exige o conhecimento Sele\xE7\xE3o de alvos.`);
    return enc2() ? world.encSys.foe(v) : void 0;
  };
  const foeOpt = (name, a, i) => a.length > i ? foeArg(name, a[i]) : enc2() ? world.encSys.pick(99) ?? void 0 : void 0;
  const pos = () => {
    const p = world.heroPos();
    return [p.x, p.y];
  };
  const visit = () => {
    if (enc2() || dun()) return;
    const k = key(s2.x, s2.y);
    if (!stats.visited.includes(k)) stats.visited.push(k);
    stats.arena = Math.max(stats.arena, s2.w);
  };
  const host = {
    costs: costsFromConfig(),
    recursion: () => world.has("recursion"),
    isCallable: (n) => CALLABLE.has(n),
    constant: (n) => DIRS3.includes(n) ? new PyEnum("Direction", n) : void 0,
    attr: (ns, n) => Object.hasOwn(NAMESPACES, ns) && NAMESPACES[ns].includes(n) ? ns === "Enemy" ? n : new PyEnum(ns, n) : void 0,
    print,
    call(name, args) {
      let operation = allowed.get(name);
      if (!operation) {
        operation = OPERATIONS_BY_PYTHON.get(name);
        if (!operation) throw new HostError(`A fun\xE7\xE3o ${name}() n\xE3o existe no jogo.`);
        if (!operation.knowledge.some((tech) => world.has(tech)))
          throw new HostError(`A fun\xE7\xE3o ${name}() ainda n\xE3o foi adquirida.`);
        allowed.set(name, operation);
      }
      const { arity } = operation;
      if (args.length < arity[0] || args.length > arity[1]) {
        const n = arity[0];
        throw new HostError(
          `${name}() ${n === 0 ? "n\xE3o recebe argumentos" : `espera ${n} argumento${n > 1 ? "s" : ""}`}, mas recebeu ${args.length}.`
        );
      }
      if (CHAL_NAMES.has(name) && (world.chal.inside() || name !== "move" && name !== "can_move")) {
        const r = challengeCall(world, name, args, meta());
        if (r) return r;
      }
      if ((name === "attack" || name === "collect") && world.chal.inside())
        throw new HostError(
          `${name}() n\xE3o vale dentro de um desafio. Use leave_challenge() para voltar \xE0 arena.`
        );
      switch (name) {
        case "enter_abyss":
        case "enter_boss_rush":
        case "enter_arcane_arena": {
          const difficulty = ENDGAME_DIFFICULTIES.find((d) => d === (args[0] ?? "classic"));
          if (!difficulty) throw new HostError("Escolha classic, endurance ou master.");
          const value = name === "enter_abyss" ? world.endgame.startAbyss(difficulty) : world.endgame.startCombat(name === "enter_boss_rush" ? "rush" : "arena", difficulty);
          return { value, ticks: value ? CONFIG.costs.enterTraining : CONFIG.costs.invalid };
        }
        case "get_endgame_stage":
          return { value: world.endgame.attempt?.stage ?? null, ticks: CONFIG.costs.sense };
        case "get_endgame_supplies_left":
          return { value: world.endgame.suppliesLeft(), ticks: CONFIG.costs.sense };
        case "get_active_events":
          return {
            value: new PyList(world.endgame.event ? [world.endgame.event.id] : []),
            ticks: CONFIG.costs.sense
          };
        case "get_event_type":
        case "get_event_duration":
        case "get_event_modifiers": {
          const event = world.endgame.event;
          const value = !event || event.id !== args[0] ? null : name === "get_event_type" ? event.type : name === "get_event_duration" ? event.ends - s2.tick : new PyList([ENDGAME_EVENTS[event.type].effect]);
          return { value, ticks: CONFIG.costs.sense };
        }
        case "forecast_event": {
          const p = s2.endgame;
          const event = p?.events;
          const value = p?.equipped === "oracle" && event?.due && !event.active ? new PyTuple([world.endgame.eventKind(event.next), event.due]) : null;
          return { value, ticks: CONFIG.costs.sense };
        }
        case "get_abyss_depth":
          return {
            value: world.endgame.attempt?.mode === "abyss" ? world.endgame.attempt.stage : null,
            ticks: CONFIG.costs.sense
          };
        case "get_abyss_modifiers":
          return {
            value: new PyList(
              world.endgame.attempt?.mode === "abyss" ? [...world.endgame.attempt.modifiers] : []
            ),
            ticks: CONFIG.costs.sense
          };
        case "get_abyss_objective": {
          const attempt = world.endgame.attempt;
          return {
            value: attempt?.mode === "abyss" ? abyssFloor(attempt).objective : null,
            ticks: CONFIG.costs.sense
          };
        }
        case "get_extraction_state":
          return {
            value: world.endgame.attempt?.mode === "abyss" ? world.endgame.attempt.status : null,
            ticks: CONFIG.costs.sense
          };
        case "can_descend":
          return { value: world.endgame.canDescend(), ticks: CONFIG.costs.sense };
        case "descend":
        case "extract":
        case "continue_endgame": {
          const value = name === "descend" ? world.endgame.descend() : name === "extract" ? world.endgame.extract() : world.endgame.nextFight();
          return { value, ticks: value ? CONFIG.costs.enterTraining : CONFIG.costs.invalid };
        }
        case "get_self_id":
          return sense(world.adventurerId);
        case "get_self_name":
          return sense(
            world.adventurerId === FIRST_ADVENTURER ? s2.guild?.primaryName ?? "Aventureiro" : s2.guild?.members[world.adventurerId - 2]?.name ?? null
          );
        case "get_adventurers":
          return sense(
            new PyList([FIRST_ADVENTURER, ...s2.guild?.members.map((member) => member.id) ?? []])
          );
        case "get_adventurer_state": {
          const id = args[0];
          if (typeof id !== "number" || !Number.isInteger(id) || id < 1)
            throw new HostError(`${name}() espera um ID inteiro positivo.`);
          const health = world.adventurerHealth(id);
          return sense(health === void 0 ? null : health > 0 ? "dispon\xEDvel" : "em recupera\xE7\xE3o");
        }
        case "attack": {
          if (dun()) {
            if (args.length) minoArg(name, args[0]);
            const r2 = world.attack();
            if (r2.ok) stats.validAttacks++;
            else {
              stats.invalidAttacks++;
              stats.idleTicks += r2.ticks;
            }
            return { value: null, ticks: r2.ticks };
          }
          const tgt = args.length ? foeArg(name, args[0])?.id ?? -1 : void 0;
          if (enc2()) {
            const r2 = world.attack(tgt);
            if (r2.ok) stats.validAttacks++;
            else {
              stats.invalidAttacks++;
              stats.idleTicks += r2.ticks;
            }
            return { value: null, ticks: r2.ticks };
          }
          const wasAlive = world.cell.alive;
          const r = world.attack();
          if (r.ok) {
            stats.validAttacks++;
            if (wasAlive && !world.cell.alive) {
              stats.kills++;
              stats.killedAt.push(key(s2.x, s2.y));
            }
          } else {
            stats.invalidAttacks++;
            stats.idleTicks += r.ticks;
          }
          return { value: null, ticks: r.ticks };
        }
        case "collect": {
          const r = world.collect();
          if (r.ok) stats.validCollects++;
          else {
            stats.invalidCollects++;
            stats.idleTicks += r.ticks;
          }
          return { value: null, ticks: r.ticks };
        }
        case "move": {
          const r = world.move(dirArg2(name, args[0]));
          if (r.ok) {
            stats.moves++;
            visit();
          }
          return { value: null, ticks: r.ticks };
        }
        case "wait": {
          const n = args[0];
          if (typeof n !== "number") throw new HostError("wait() espera um n\xFAmero inteiro de ticks.");
          if (n < 1 || n > 1e3) throw new HostError("wait() aceita de 1 a 1000 ticks por chamada.");
          stats.idleTicks += n;
          return { value: null, ticks: n };
        }
        case "prepare_circle":
          return act(world.prepareCircle());
        case "clear_tile":
          return act(world.clearTile());
        case "use_holy_water":
          return act(world.useHolyWater());
        case "is_unlocked":
          return sense(s2.techs.includes(techArg(name, args[0])));
        case "can_unlock":
          return sense(world.buyBlock(techArg(name, args[0])) === null);
        case "get_unlock_cost":
          return sense(techById(techArg(name, args[0])).cost.coins);
        case "unlock": {
          const r = world.buy(techArg(name, args[0]));
          if (r.ok) stats.codeUnlocks++;
          return act({ ok: r.ok, ticks: r.ok ? CONFIG.costs.unlock : CONFIG.costs.invalid });
        }
        case "craft_catalyst": {
          const n = args[0];
          if (typeof n !== "number" || !Number.isInteger(n))
            throw new HostError("craft_catalyst() espera um n\xFAmero inteiro de fabrica\xE7\xF5es.");
          return act(world.craftCatalyst(n));
        }
        case "use_catalyst":
          return act(world.useCatalyst());
        case "is_corrupted":
          return sense(!!world.cell.mon?.corrupt);
        case "get_corruption":
          return sense(s2.eco.corruption);
        case "get_blessing":
          return sense(new PyFloat(world.cell.bless / 1e3));
        case "summon": {
          const r = world.summon(enemyArg(name, args[0]));
          if (r.ok) visit();
          return act(r);
        }
        case "can_summon":
          return sense(world.canSummon(enemyArg(name, args[0])));
        case "get_tile_type": {
          if (dun()) {
            const t2 = args.length ? (() => {
              const di = DIRS3.indexOf(dirArg2(name, args[0]));
              const [dx, dy] = DIR_VEC[di];
              const p = world.heroPos();
              return D().knownTerrain(p.x + dx, p.y + dy);
            })() : D().knownTerrain(world.heroPos().x, world.heroPos().y);
            return sense(t2 ? new PyEnum("Tile", TERRAIN_ENUM[t2]) : null);
          }
          if (args.length) throw new HostError("get_tile_type(dire\xE7\xE3o) s\xF3 funciona dentro de masmorras.");
          return sense(new PyEnum("Tile", world.tileType() === "circle" ? "Circle" : "Stone"));
        }
        case "get_enemy_state":
          return { value: new PyEnum("EnemyState", world.enemyState()), ticks: CONFIG.costs.enemyState };
        case "measure": {
          stats.senses++;
          if (args.length) {
            if (!world.has("measure_adjacent"))
              throw new HostError("measure(dire\xE7\xE3o) exige o conhecimento Medi\xE7\xE3o adjacente.");
            return { value: world.measure(dirArg2(name, args[0])), ticks: CONFIG.costs.measure };
          }
          return { value: world.measure(), ticks: CONFIG.costs.measure };
        }
        case "swap":
          return act(world.swap(dirArg2(name, args[0])));
        case "get_synergy": {
          stats.senses++;
          const g2 = world.synergy();
          return {
            value: g2 ? new PyTuple([g2.type, new PyTuple([g2.x, g2.y])]) : null,
            ticks: CONFIG.costs.synergy
          };
        }
        case "is_fused":
          return sense(world.isFused());
        case "get_fusion_size":
          return sense(world.fusionSize());
        case "get_cost": {
          stats.senses++;
          const e2 = enemyArg(name, args[0]);
          const d = new PyDict();
          const cost = enemyDef(e2)?.summonCost ?? {};
          for (const k of RESOURCE_IDS) {
            const v = cost[k];
            if (!v) continue;
            const key2 = new PyEnum("Resource", RESOURCE_ENUM[k]);
            d.map.set(hashKey(key2), [key2, v]);
          }
          return { value: d, ticks: CONFIG.costs.getCost };
        }
        case "can_move":
          return sense(world.canMove(dirArg2(name, args[0])));
        case "enter_dungeon": {
          const a = args[0];
          const kind = a instanceof PyEnum && a.type === "Dungeon" ? a.name.toLowerCase() : void 0;
          if (!kind) throw new HostError("enter_dungeon() espera uma masmorra, como Dungeon.Crypt.");
          const r = D().enter(kind);
          return act(r);
        }
        case "leave_dungeon":
          return act(D().leave("abandon"));
        case "get_world_type":
          return sense(new PyEnum("WorldType", dun() ? "Dungeon" : enc2() ? "Combat" : "Production"));
        case "get_dungeon_id":
          return sense(D().site?.kind ?? null);
        case "get_visible_tiles":
          return sense(
            new PyList(
              D().visibleList().map((c2) => new PyTuple(c2))
            )
          );
        case "is_visible":
          return sense(D().isVisible(intArg(name, args[0], "x"), intArg(name, args[1], "y")));
        case "is_discovered":
          return sense(D().isDiscovered(intArg(name, args[0], "x"), intArg(name, args[1], "y")));
        case "get_move_cost":
          return sense(D().moveCostAt(DIRS3.indexOf(dirArg2(name, args[0]))));
        case "get_exit_position": {
          const e2 = D().exitPos();
          return sense(e2 ? new PyTuple(e2) : null);
        }
        case "get_exploration_progress":
          return sense(dun() ? D().progress() : 0);
        case "get_objects":
          return sense(new PyList(D().objectIds()));
        case "get_object_type": {
          const o = D().known(intArg(name, args[0], "o id"));
          return sense(o ? new PyEnum("Object", D().info(o)["kind"]) : null);
        }
        case "get_object_position": {
          const o = D().known(intArg(name, args[0], "o id"));
          return sense(o ? new PyTuple([o.x, o.y]) : null);
        }
        case "get_object_info": {
          const o = D().known(intArg(name, args[0], "o id"));
          return sense(o ? infoDict(D().info(o)) : null);
        }
        case "interact": {
          const id = intArg(name, args[0], "o id");
          const r = D().interact(id);
          if (!r.ok) stats.idleTicks += r.ticks;
          return { value: r.ok, ticks: r.ticks };
        }
        case "get_keys":
          return sense(new PyList(dun() ? [...D().site.keys] : []));
        case "get_traps":
          return sense(new PyList(D().objectIds((o) => o.kind === "trap")));
        case "get_trap_state": {
          const o = D().known(intArg(name, args[0], "o id"));
          const st = o && o.kind === "trap" ? D().trapState(o) : null;
          return sense(
            st ? new PyEnum("TrapState", TRAP_STATE_NAMES[["idle", "warn", "active"].indexOf(st)]) : null
          );
        }
        case "get_trap_next_activation": {
          const o = D().known(intArg(name, args[0], "o id"));
          if (!o || o.kind !== "trap" || o.sub === "crumble" || o.p["off"] === 1 || !D().trapState(o))
            return sense(null);
          const n = nextActivation(o, s2.tick);
          return sense(Number.isFinite(n) ? n : null);
        }
        case "get_trap_cells": {
          const o = D().known(intArg(name, args[0], "o id"));
          if (!o || o.kind !== "trap" || !D().trapState(o) || o.sub === "crumble") return sense(null);
          return sense(new PyList(trapCells(D().site, o).map((c2) => new PyTuple(c2))));
        }
        case "create_maze": {
          const n = intArg(name, args[0], "o tamanho");
          const r = D().createMaze(n);
          if (!r.ok) stats.idleTicks += r.ticks;
          return { value: r.ok, ticks: r.ticks };
        }
        case "reuse_maze":
          return act(D().reuse());
        case "get_position":
          return sense(new PyTuple(pos()));
        case "get_pos_x":
          return sense(pos()[0]);
        case "get_pos_y":
          return sense(pos()[1]);
        case "get_width":
          return sense(world.arenaDims().w);
        case "get_height":
          return sense(world.arenaDims().h);
        case "enemy_nearby":
          return sense(world.enemyNearby());
        case "get_enemy_type": {
          if (dun()) {
            if (args.length) minoArg(name, args[0]);
            return sense(null);
          }
          if (args.length && !enc2()) {
            foeArg(name, args[0]);
            return sense(null);
          }
          if (enc2()) return sense(foeOpt(name, args, 0)?.type ?? null);
          const t2 = world.enemyType();
          return sense(t2 ?? null);
        }
        case "can_attack":
          return sense(world.canAttack());
        case "can_collect":
          return sense(world.canCollect());
        case "get_enemy_health":
          if (dun()) {
            const m2 = args.length ? minoArg(name, args[0]) : mino();
            return sense(m2 ? m2.hp : null);
          }
          if (args.length && !enc2()) {
            foeArg(name, args[0]);
            return sense(null);
          }
          return sense(enc2() ? foeOpt(name, args, 0)?.hp ?? null : world.enemyHealth());
        case "get_health":
          return sense(world.health());
        case "get_max_health":
          return sense(world.stat("maxHealth"));
        case "is_alive":
          return sense(world.isAlive());
        case "get_mana":
          return sense(world.mana());
        case "get_max_mana":
          return sense(world.stat("maxMana"));
        case "enter_training":
          return act(world.enterTraining(enemyArg(name, args[0])));
        case "leave_training":
          return act(world.leaveTraining());
        case "is_training":
          return sense(s2.training.active);
        case "rest":
          return act(world.rest());
        case "craft": {
          const [id, n] = recipeArgs(name, args);
          return act(world.craft(id, n));
        }
        case "can_craft": {
          const [id, n] = recipeArgs(name, args);
          return sense(world.craftBlock(id, n) === null);
        }
        case "get_recipe_cost": {
          const key2 = resArg(name, args[1]);
          const c2 = world.recipeCost(recipeArg(name, args[0]));
          return sense(key2 && c2 ? c2[key2] ?? 0 : 0);
        }
        case "get_item_count":
          return sense(world.itemCount(itemArg(name, args[0])));
        case "can_use_item":
          return sense(world.itemUseBlock(itemArg(name, args[0])) === null);
        case "use_item":
          return act(world.useItem(itemArg(name, args[0])));
        case "upgrade_item":
          return act(world.upgradeItem(uidArg(name, args[0])));
        case "get_item_level": {
          const inst = world.item(uidArg(name, args[0]));
          return sense(inst ? inst.level : null);
        }
        case "recycle_item":
          return act(world.recycleItem(uidArg(name, args[0])));
        case "enchant":
          return act(world.enchantItem(uidArg(name, args[0]), enchantArg(name, args[1])));
        case "cast": {
          const tid = args.length > 1 ? foeArg(name, args[1])?.id ?? -1 : void 0;
          return act(world.cast(skillArg(name, args[0]), tid));
        }
        case "can_cast": {
          const tid = args.length > 1 ? foeArg(name, args[1])?.id ?? -1 : void 0;
          return sense(world.castBlock(skillArg(name, args[0]), tid) === null);
        }
        case "get_cooldown":
          return sense(world.cooldownLeft(skillArg(name, args[0])));
        case "has_effect":
          return sense(world.effectLeft(effectArg(name, args[0])) > 0);
        case "get_effect_duration":
          return sense(world.effectLeft(effectArg(name, args[0])));
        case "get_enemy_max_health":
          if (dun()) {
            const m2 = args.length ? minoArg(name, args[0]) : mino();
            return sense(m2 ? m2.maxHp : null);
          }
          if (args.length && !enc2()) {
            foeArg(name, args[0]);
            return sense(null);
          }
          return sense(enc2() ? foeOpt(name, args, 0)?.maxHp ?? null : world.enemyMaxHealth());
        case "get_enemy_attack": {
          if (args.length && !enc2()) {
            foeArg(name, args[0]);
            return sense(null);
          }
          if (!enc2()) return sense(world.enemyAttackPower());
          const f = foeOpt(name, args, 0);
          return sense(f ? monsterDef(f.type)?.damage ?? null : null);
        }
        case "get_enemy_resistance": {
          const a = args[0];
          const type = a instanceof PyEnum && a.type === "DamageType" ? damageFromEnum(a.name) : void 0;
          if (!type)
            throw new HostError("get_enemy_resistance() espera um tipo de dano, como DamageType.Fire.");
          if (enc2()) {
            const f = foeOpt(name, args, 1);
            return sense(f ? new PyFloat(world.encSys.resistance(f, type) / 1e3) : null);
          }
          const r = world.enemyResistance(type);
          return sense(r === null ? null : new PyFloat(r / 1e3));
        }
        case "enter_encounter": {
          const a = args[0];
          const d = a instanceof PyEnum && a.type === "Encounter" ? encounterByConstant(a.name) : void 0;
          if (!d) throw new HostError("enter_encounter() espera um encontro, como Encounter.Skirmish.");
          return act(world.encSys.enter(d.id));
        }
        case "leave_encounter":
          return act(world.encSys.leave());
        case "get_encounter_state": {
          const e2 = s2.enc;
          const st = e2 ? e2.status : "NOT_STARTED";
          return sense(new PyEnum("EncounterState", ENC_STATUS_NAMES[st]));
        }
        case "get_enemies":
          if (dun()) return sense(new PyList(world.has("target_sense") && mino() ? [1] : []));
          return sense(new PyList(enc2() ? world.encSys.ids() : []));
        case "get_enemy_position": {
          if (dun()) {
            const m2 = minoArg(name, args[0]);
            return sense(m2 ? new PyTuple([m2.x, m2.y]) : null);
          }
          const f = foeArg(name, args[0]);
          return sense(f ? new PyTuple([f.x, f.y]) : null);
        }
        case "get_enemy_distance": {
          if (dun()) {
            const m2 = minoArg(name, args[0]);
            const p = world.heroPos();
            return sense(m2 ? Math.abs(m2.x - p.x) + Math.abs(m2.y - p.y) : null);
          }
          const f = foeArg(name, args[0]);
          return sense(f ? world.encSys.dist(f) : null);
        }
        case "get_enemy_behavior": {
          if (dun()) {
            const m2 = minoArg(name, args[0]);
            const nm = { INVESTIGATING: "Investigating" };
            return sense(
              m2 ? new PyEnum(
                "Behavior",
                nm[m2.state] ?? BEHAVIOR_NAMES[m2.state]
              ) : null
            );
          }
          const f = foeArg(name, args[0]);
          return sense(f ? new PyEnum("Behavior", BEHAVIOR_NAMES[f.state]) : null);
        }
        case "dodge": {
          if (dun()) return act(D().dodge(DIRS3.indexOf(dirArg2(name, args[0]))));
          return act(world.encSys.dodge(dirArg2(name, args[0])));
        }
        case "get_incoming_attacks":
          if (dun()) {
            const m2 = mino();
            return sense(new PyList(m2 && m2.state === "TELEGRAPHING" ? [1] : []));
          }
          return sense(new PyList(enc2() ? world.encSys.incoming().map((t2) => t2.id) : []));
        case "get_attack_cells": {
          if (dun()) {
            const m2 = mino();
            return sense(
              m2 && m2.state === "TELEGRAPHING" && args[0] === 1 ? new PyList(m2.atk.map((c2) => new PyTuple(c2))) : null
            );
          }
          const t2 = enc2() ? world.encSys.incoming().find((x) => x.id === args[0]) : void 0;
          return sense(t2 ? new PyList(t2.cells.map(([x, y]) => new PyTuple([x, y]))) : null);
        }
        case "get_attack_impact_tick": {
          if (dun()) {
            const m2 = mino();
            return sense(m2 && m2.state === "TELEGRAPHING" && args[0] === 1 ? m2.impact : null);
          }
          const t2 = enc2() ? world.encSys.incoming().find((x) => x.id === args[0]) : void 0;
          return sense(t2 ? t2.impact : null);
        }
        case "get_recent_actions":
          return sense(new PyList(enc2() ? [...s2.enc.hist] : []));
        case "get_damage_taken":
          return sense(enc2() ? s2.enc.run.taken : 0);
        case "get_boss_phase":
          return sense(enc2() && world.encSys.bossFoe() ? s2.enc.phase : null);
        case "get_boss_health":
          return sense(enc2() ? world.encSys.bossHealth() : null);
        case "get_boss_parts":
          return sense(new PyList(enc2() ? world.encSys.heads().map((f) => f.id) : []));
        case "equip": {
          const id = args[0];
          if (typeof id !== "number" || !Number.isInteger(id))
            throw new HostError("equip() espera o id (inteiro) de uma pe\xE7a, como os de get_items().");
          return act(world.equip(id));
        }
        case "unequip":
          return act(world.unequip(slotArg(name, args[0])));
        case "get_equipped":
          return sense(s2.inv.equipped[slotArg(name, args[0])] ?? null);
        case "get_equipment": {
          stats.senses++;
          const d = new PyDict();
          for (const sl of SLOTS) {
            const uid = s2.inv.equipped[sl.id];
            if (uid === void 0) continue;
            const k = new PyEnum("Slot", sl.name);
            d.map.set(hashKey(k), [k, uid]);
          }
          return { value: d, ticks: CONFIG.costs.sense };
        }
        case "get_items": {
          stats.senses++;
          const slot = args.length ? slotArg(name, args[0]) : null;
          const ids = s2.inv.items.filter((i) => slot === null || gearDef(i.def)?.slot === slot).map((i) => i.uid);
          return { value: new PyList(ids), ticks: CONFIG.costs.sense };
        }
        case "get_item_type": {
          const inst = typeof args[0] === "number" ? world.item(args[0]) : void 0;
          const d = inst && gearDef(inst.def);
          return sense(d ? new PyEnum("Gear", d.constant) : null);
        }
        case "get_item_stat": {
          world.rpgTouch();
          const a = args[1];
          const def = a instanceof PyEnum && a.type === "Stat" ? statByName(a.name) : void 0;
          if (!def) throw new HostError("get_item_stat() espera um atributo, como Stat.Attack.");
          const inst = typeof args[0] === "number" ? world.item(args[0]) : void 0;
          if (!inst) return sense(null);
          const v = itemStats(inst)[def.id] ?? 0;
          return sense(def.ratio ? new PyFloat(v / 1e3) : v);
        }
        case "get_stat": {
          const a = args[0];
          const def = a instanceof PyEnum && a.type === "Stat" ? statByName(a.name) : void 0;
          if (!def) throw new HostError("get_stat() espera um atributo, como Stat.Attack.");
          const v = world.stat(def.id);
          return sense(def.ratio ? new PyFloat(v / 1e3) : v);
        }
        case "get_gold":
          return sense(s2.coins);
        case "get_resource":
          return sense(s2[resArg(name, args[0])]);
        case "get_capacity": {
          const cap = world.capacity(resArg(name, args[0]));
          return sense(Number.isFinite(cap) ? cap : null);
        }
        case "is_energy_active":
          return sense(s2.eco.energyActive);
        case "set_energy_mode": {
          const m2 = args[0];
          const mode = m2 instanceof PyEnum && m2.type === "EnergyMode" ? { Off: "off", Auto: "auto", Reserve: "reserve" }[m2.name] : void 0;
          if (!mode) throw new HostError("set_energy_mode() espera um modo, como EnergyMode.Auto.");
          world.setEnergyMode(mode);
          return sense(null);
        }
        case "set_energy_reserve": {
          const n = args[0];
          if (typeof n !== "number" || !world.setEnergyReserve(n))
            throw new HostError("set_energy_reserve() espera um inteiro maior ou igual a zero.");
          return sense(null);
        }
        case "get_level":
          return sense(s2.level);
        case "get_experience":
          return sense(s2.xp);
        case "get_tick":
          return sense(s2.tick);
      }
      const hush = (name === "send_message" || name === "broadcast_message") && world.chal.inside() ? silenceCost(world) : 0;
      const response = guildCall(world, name, args, (arg) => resArg(name, arg));
      if (response) return hush ? { ...response, ticks: response.ticks + hush } : response;
      const base = baseCall(world, name, args, (arg) => resArg(name, arg));
      if (base) return base;
      throw new HostError(`A fun\xE7\xE3o ${name}() n\xE3o existe no jogo.`);
    }
  };
  return Object.assign(host, { invoke: bindGameplay(host, SEMANTIC_OPERATIONS) });
}
var visitCurrent = (world, stats) => {
  const k = key(world.state.x, world.state.y);
  if (!stats.visited.includes(k)) stats.visited.push(k);
  stats.arena = Math.max(stats.arena, world.state.w);
};

// apps/game/src/runtime/knowledge.ts
function validationContext(language, techs, extraFunctions, allowExtras) {
  const runtime = runtimeFor(language);
  const functions = unlockedFunctions(techs);
  return {
    knownFunctions: [...ALL_FUNCTIONS, ...extraFunctions],
    constants: CONSTANTS,
    unlockedFunctions: allowExtras ? [...functions, ...extraFunctions] : functions,
    unlockedSyntax: unlockedSyntax(techs).filter((feature) => runtime.capabilities.includes(feature)),
    namespaces: NAMESPACES
  };
}

// apps/game/src/runtime/debugger.ts
var DEBUG_LIMITS = { breakpoints: 64, watches: 16, conditionBudget: 2e3 };
var Debugger = class {
  constructor(parseWatch2) {
    this.parseWatch = parseWatch2;
  }
  parseWatch;
  runner = null;
  observer = null;
  bps = /* @__PURE__ */ new Map();
  bpHash = null;
  hash = null;
  stepMode = null;
  reason = null;
  watches = [];
  errors = [];
  lastVals = /* @__PURE__ */ new Map();
  changed = /* @__PURE__ */ new Set();
  profiler = null;
  /** a parada mais recente ainda não foi consumida pela sessão */
  hit = false;
  attach(runner, hash, observer) {
    this.runner = runner;
    this.observer = observer;
    this.hash = hash;
    this.stepMode = null;
    this.reason = null;
    this.hit = false;
    this.lastVals.clear();
    this.changed.clear();
    this.sync();
  }
  /** Só breakpoints da versão em execução valem; os demais esperam o próximo início. */
  get armed() {
    return this.bps.size > 0 && this.bpHash !== null && this.bpHash === this.hash;
  }
  /** Instala a sonda só quando há algo a observar: sem ferramentas, o runner segue no caminho rápido. */
  sync() {
    const r = this.runner;
    if (!r) return;
    const prof = this.profiler?.on ? this.profiler : null;
    if (!this.armed && !this.stepMode && !prof) return r.setProbe(null);
    const probe = {
      before: (line2, _column, depth) => this.before(line2, depth)
    };
    if (prof) {
      probe.enter = (fn) => prof.enter(fn);
      probe.leave = (fn) => prof.leave(fn);
    }
    r.setProbe(probe);
  }
  setBreakpoints(hash, list) {
    this.bpHash = hash;
    this.bps.clear();
    for (const b of list.slice(0, DEBUG_LIMITS.breakpoints)) {
      if (!Number.isInteger(b.line) || b.line < 1 || b.line > 1e3) continue;
      const c2 = { line: b.line, enabled: !!b.enabled };
      const cond = typeof b.condition === "string" ? b.condition.trim() : "";
      if (cond) {
        c2.condition = cond.slice(0, 200);
        try {
          c2.expr = this.parseWatch(cond);
        } catch (e2) {
          c2.error = e2 instanceof Error ? e2.message : String(e2);
        }
      }
      this.bps.set(b.line, c2);
    }
    this.sync();
  }
  setWatches(list) {
    this.watches = list.filter((w) => typeof w === "string").map((w) => w.slice(0, 1e3)).slice(0, DEBUG_LIMITS.watches);
  }
  /** Step Into/Over/Out a partir da parada atual. */
  step(kind) {
    if (!this.runner) return;
    this.stepMode = { kind, depth: this.runner.depth() };
    this.reason = null;
    this.sync();
  }
  resume() {
    this.stepMode = null;
    this.reason = null;
    this.sync();
  }
  before(line2, depth) {
    const s2 = this.stepMode;
    if (s2 && (s2.kind === "into" || (s2.kind === "over" ? depth <= s2.depth : depth < s2.depth))) {
      this.stop({ kind: "step", step: s2.kind, line: line2 });
      return true;
    }
    if (!this.armed) return false;
    const bp = this.bps.get(line2);
    if (!bp?.enabled) return false;
    if (bp.error || bp.expr) {
      let msg = bp.error;
      if (!msg) {
        try {
          if (!this.observer?.condition(bp.expr, DEBUG_LIMITS.conditionBudget)) return false;
        } catch (e2) {
          msg = e2 instanceof Error ? e2.message : String(e2);
        }
      }
      if (msg) {
        const text = `Condi\xE7\xE3o do breakpoint da linha ${line2} inv\xE1lida: ${msg}`;
        if (!this.errors.includes(text)) this.errors = [...this.errors, text].slice(-8);
        this.stop({ kind: "condition-error", line: line2, message: msg });
        return true;
      }
    }
    this.stop({ kind: "breakpoint", line: line2, ...bp.condition ? { condition: bp.condition } : {} });
    return true;
  }
  stop(reason) {
    this.stepMode = null;
    this.reason = reason;
    this.hit = true;
    this.sync();
  }
  /** Visão para a interface (cópias em texto; nada vivo atravessa o Worker). */
  view() {
    const r = this.runner;
    const stack = r ? r.stack() : [];
    const scopes = [];
    if (r) {
      this.changed.clear();
      stack.forEach((f, i) => {
        const vars = this.observer?.frame(i);
        if (!vars) return;
        const params = new Set(f.args.map(([p]) => p));
        const list = [];
        for (const [name, value] of vars) {
          const key2 = `${i}:${f.fn}:${name}`;
          const prev = this.lastVals.get(key2);
          if (prev !== void 0 && prev !== value.text) this.changed.add(key2);
          this.lastVals.set(key2, value.text);
          list.push({ name, value, param: params.has(name), changed: this.changed.has(key2) });
        }
        scopes.push({ name: i === 0 ? "GLOBAL" : `LOCAL: ${f.fn}`, frame: i, vars: list });
      });
    }
    const watches = this.watches.map((expr) => {
      if (!this.observer) return { expr, error: "Sem execu\xE7\xE3o ativa." };
      try {
        const value = this.observer.evaluate(this.parseWatch(expr));
        return { expr, value, type: value.type };
      } catch (e2) {
        if (e2 instanceof ObservationError) return { expr, error: e2.message };
        return { expr, error: "Indispon\xEDvel." };
      }
    });
    return {
      hash: this.hash,
      bpHash: this.bpHash,
      breakpoints: [...this.bps.values()].map(({ line: line2, enabled, condition }) => ({
        line: line2,
        enabled,
        ...condition ? { condition } : {}
      })),
      reason: this.reason,
      stack,
      scopes,
      watches,
      errors: this.errors
    };
  }
};

// apps/game/src/runtime/profiler.ts
var PROFILE_LIMITS = { lines: 1e3, fns: 200, api: 120 };
var OPPOSITE = { North: "South", South: "North", East: "West", West: "East" };
function apiCategory(name) {
  if (/^(move|step_toward|dodge|leave|enter_)/.test(name)) return "movimento";
  if (/^(attack|strike)/.test(name)) return "ataque";
  if (/^cast|skill/.test(name)) return "habilidade";
  if (/^collect/.test(name)) return "coleta";
  if (/summon|prepare_circle|clear_tile|swap|use_catalyst|use_holy/.test(name)) return "invoca\xE7\xE3o";
  if (/^(craft|upgrade_gear|recycle|enchant|equip|use_item|queue_job|build)/.test(name)) return "fabrica\xE7\xE3o";
  if (/^(send|receive|broadcast|wait_message|has_message)/.test(name)) return "mensagens";
  if (/^(lock|unlock|acquire|release|reserve|claim|enqueue|complete_task|fail_task|atomic)/.test(name))
    return "sincroniza\xE7\xE3o";
  if (/^(get_|is_|can_|measure|scan|count_|has_|sense)/.test(name)) return "sensor";
  return "outros";
}
var Profiler = class {
  on = false;
  hash = null;
  lines = /* @__PURE__ */ new Map();
  fns = /* @__PURE__ */ new Map();
  api = /* @__PURE__ */ new Map();
  calls = [];
  stepAction = 0;
  acc = 0;
  instructions = 0;
  compute = 0;
  action = 0;
  wait = { message: 0, lock: 0, other: 0 };
  lastCall = "";
  reset(hash) {
    this.hash = hash;
    this.lines.clear();
    this.fns.clear();
    this.api.clear();
    this.calls = [];
    this.stepAction = this.acc = this.instructions = this.compute = this.action = 0;
    this.wait = { message: 0, lock: 0, other: 0 };
    this.lastCall = "";
  }
  fn(name) {
    let s2 = this.fns.get(name);
    if (!s2) {
      if (this.fns.size >= PROFILE_LIMITS.fns)
        return { fn: name, calls: 0, inclusive: 0, exclusive: 0, instructions: 0, maxCall: 0 };
      s2 = { fn: name, calls: 0, inclusive: 0, exclusive: 0, instructions: 0, maxCall: 0 };
      this.fns.set(name, s2);
    }
    return s2;
  }
  enter(fn) {
    this.fn(fn).calls++;
    this.calls.push({ fn, at: this.acc });
  }
  leave(fn) {
    const c2 = this.calls.pop();
    if (c2 && c2.fn === fn) {
      const s2 = this.fn(fn);
      s2.maxCall = Math.max(s2.maxCall, this.acc - c2.at);
    }
  }
  /** Antes da chamada ao jogo: devolve o que comparar depois. */
  apiBefore(stats) {
    return { bad: stats.invalidAttacks + stats.invalidCollects, energy: stats.energySpent };
  }
  apiAfter(name, args, ticks, failed, before, stats) {
    let s2 = this.api.get(name);
    if (!s2) {
      if (this.api.size >= PROFILE_LIMITS.api) return;
      s2 = {
        name,
        category: apiCategory(name),
        calls: 0,
        ticks: 0,
        fails: 0,
        repeats: 0,
        undone: 0,
        energy: 0
      };
      this.api.set(name, s2);
    }
    s2.calls++;
    s2.ticks += ticks;
    if (failed || stats.invalidAttacks + stats.invalidCollects > before.bad) s2.fails++;
    s2.energy += Math.max(0, stats.energySpent - before.energy);
    const key2 = name + "(" + args.map((a) => repr(a, { n: 40 })).join(",") + ")";
    if (s2.category === "sensor" && key2 === this.lastCall) s2.repeats++;
    if (name === "move" && this.lastCall.startsWith("move(")) {
      const prev = /(North|South|East|West)/.exec(this.lastCall)?.[1];
      const cur = /(North|South|East|West)/.exec(key2)?.[1];
      if (prev && cur && OPPOSITE[prev] === cur) s2.undone++;
    }
    this.lastCall = key2;
    this.stepAction += ticks;
  }
  /** Um passo do interpretador terminou: atribui seus ticks à linha e às funções da pilha. */
  step(line2, ticks, names) {
    const action = Math.min(this.stepAction, ticks);
    this.stepAction = 0;
    const compute = ticks - action;
    this.acc += ticks;
    this.instructions++;
    this.compute += compute;
    this.action += action;
    let l = this.lines.get(line2);
    if (!l && this.lines.size < PROFILE_LIMITS.lines) {
      l = { line: line2, instructions: 0, ticks: 0, compute: 0, action: 0 };
      this.lines.set(line2, l);
    }
    if (l) {
      l.instructions++;
      l.ticks += ticks;
      l.compute += compute;
      l.action += action;
    }
    const topName = names[names.length - 1] ?? "<m\xF3dulo>";
    const top = this.fn(topName);
    top.exclusive += ticks;
    top.instructions++;
    const seen = /* @__PURE__ */ new Set();
    for (const n of names) {
      if (seen.has(n)) continue;
      seen.add(n);
      this.fn(n).inclusive += ticks;
    }
  }
  waited(kind, ticks) {
    if (ticks <= 0) return;
    this.wait[kind ?? "other"] += ticks;
  }
  summary() {
    const calls = {};
    for (const a of this.api.values()) calls[a.category] = (calls[a.category] ?? 0) + a.calls;
    return {
      instructions: this.instructions,
      compute: this.compute,
      action: this.action,
      wait: this.wait.message + this.wait.lock + this.wait.other,
      blocked: this.wait.message + this.wait.lock,
      calls
    };
  }
  view() {
    return {
      hash: this.hash,
      instructions: this.instructions,
      ticks: this.compute + this.action,
      compute: this.compute,
      action: this.action,
      wait: { ...this.wait },
      lines: [...this.lines.values()].map((l) => ({ ...l })),
      fns: [...this.fns.values()].map((f) => ({ ...f })),
      api: [...this.api.values()].map((a) => ({ ...a }))
    };
  }
};

// apps/game/src/runtime/session.ts
var LOG_LIMITS = { perSnapshot: 200, printsPerRun: 2e3 };
var LAB_FUNCTIONS = [
  "assert_equal",
  "assert_not_equal",
  "assert_true",
  "assert_false",
  "lab_param",
  "trace_value"
];
var LAB_SET = new Set(LAB_FUNCTIONS);
var SPECIAL = /* @__PURE__ */ new Set([...LAB_FUNCTIONS, ...ADMIN_SET]);
var Session = class _Session {
  /** Worker liga: falhas internas do motor viram relato 'internal' em vez de derrubar a simulação. */
  static containInternal = false;
  world;
  runState = "IDLE";
  line = null;
  diagnostics = [];
  stats = emptyStats();
  rev = 0;
  runner = null;
  gen = null;
  waitUntil = 0;
  waiting = null;
  generation = 0;
  startTick = 0;
  stepActive = false;
  stepDone = false;
  logs = [];
  events = [];
  scopes = [];
  prints = 0;
  steps = 0;
  executionMetrics = {
    instructions: 0,
    computeTicks: 0,
    gameplayTicks: 0,
    apiCalls: 0
  };
  measureAll = false;
  /** instruções (passos do interpretador) executadas desde a criação; usado por benchmarks */
  get stepCount() {
    return this.steps;
  }
  snaps = 0;
  /** impl. 10: ferramentas de desenvolvimento (desligadas = runner no caminho rápido) */
  dbg;
  prof = new Profiler();
  hash = null;
  errorReport;
  /** tick em que o passo anterior deveria liberar o agente (medir espera) */
  dueAt = 0;
  waitKind;
  /** contador de instruções do laboratório; true = parar o lote aqui (sem efeito nas regras) */
  onPulse = null;
  /** observador de diagnóstico (timeline); nunca altera os eventos */
  onEvents = null;
  onCompleted = null;
  rejectSource(message) {
    this.log("error", message);
  }
  onLabCall = null;
  /** tick desde o qual a execução espera (mensagem/lock) */
  get waitSince() {
    return this.waiting ? this.dueAt : void 0;
  }
  /** contagem de paradas de depuração consumidas (para o agendador da guilda) */
  halts = 0;
  sessionBase;
  runtime;
  get language() {
    return this.runtime.language;
  }
  constructor(state, seed = 1, language = LEGACY_LANGUAGE) {
    this.runtime = runtimeFor(language);
    this.dbg = new Debugger(this.runtime.parseWatch.bind(this.runtime));
    this.world = state instanceof World ? state : state ? new World(structuredClone(state)) : World.create(seed);
    const l = this.world.state.eco.ledger;
    this.sessionBase = {
      startTick: this.world.state.tick,
      produced: { ...l.produced },
      consumed: { ...l.consumed },
      wasted: { ...l.wasted }
    };
  }
  /** Sessões do laboratório recebem as funções de teste/medição; a campanha nunca (null). */
  lab = null;
  /** Ações administrativas da guilda (learn_tech, recruit_adventurer...); a GuildSession liga. */
  admin = null;
  caps() {
    const t2 = this.world.state.techs;
    return validationContext(this.language, t2, LAB_FUNCTIONS, !!this.lab || t2.includes("laboratory"));
  }
  fail(d) {
    this.errorReport = {
      ...d,
      tick: this.world.state.tick,
      hash: this.hash,
      adventurer: this.world.adventurerId,
      stack: this.runner ? this.runner.errorStack().slice(-12) : []
    };
    this.endExecution();
    this.runState = "ERROR";
    this.gen = null;
    this.runner = null;
    this.stepActive = false;
    this.line = null;
    this.diagnostics = [d];
    this.log("error", `Linha ${d.line}, coluna ${d.column}: ${d.message}`);
    this.world.emit({
      type: "SCRIPT_ERROR",
      tick: this.world.state.tick,
      message: d.message,
      line: d.line,
      column: d.column
    });
  }
  /** Compila e prepara o gerador. Retorna false e marca ERROR se o código for inválido. */
  start(code) {
    this.runner?.cancel();
    this.endExecution();
    this.generation++;
    const r = this.runtime.prepare({ code, language: this.language }, this.caps());
    this.hash = r.ok ? r.program.hash : codeHash(code);
    this.gen = null;
    this.runner = null;
    this.stepActive = this.stepDone = false;
    this.scopes = [];
    if (!r.ok) {
      for (const d of r.diagnostics)
        if (d.kind === "unknown-name" && LAB_FUNCTIONS.some((f) => d.message.includes(`'${f}'`)))
          d.message = `Esta fun\xE7\xE3o s\xF3 existe no Laborat\xF3rio (testes e medi\xE7\xF5es n\xE3o rodam na campanha). ${d.message}`;
      const [first, ...rest] = r.diagnostics;
      this.fail(first);
      this.diagnostics = r.diagnostics;
      for (const d of rest) this.log("error", `Linha ${d.line}, coluna ${d.column}: ${d.message}`);
      return false;
    }
    this.diagnostics = [];
    this.stats = emptyStats();
    this.prints = 0;
    this.steps = 0;
    this.world.stats = this.stats;
    visitCurrent(this.world, this.stats);
    this.startTick = this.world.state.tick;
    this.waitUntil = this.startTick;
    const host = createHost(
      this.world,
      this.stats,
      (t2) => this.print(t2),
      () => ({ instructions: this.steps, script: code })
    );
    const lab = this.lab;
    const known = host.isCallable.bind(host);
    host.isCallable = (n) => LAB_FUNCTIONS.includes(n) || known(n);
    const raw = host.call.bind(host);
    const call = (name, args) => {
      if (ADMIN_SET.has(name)) return adminCall(this.admin, this.world, name, args);
      if (!LAB_SET.has(name)) return raw(name, args);
      if (!lab)
        throw new HostError(
          `${name}() s\xF3 existe no Laborat\xF3rio (testes e medi\xE7\xF5es n\xE3o rodam na campanha). Rode as fun\xE7\xF5es test_ pela tela Laborat\xF3rio.`
        );
      return lab.call(name, args);
    };
    const prof = this.prof;
    const world = this.world;
    const observe = this.onLabCall;
    host.call = (name, args) => {
      world.objDirty = true;
      if (observe) {
        const reply2 = call(name, args);
        const wait = reply2.wait;
        if (wait) {
          const finish = wait.finish;
          return {
            ...reply2,
            wait: {
              ...wait,
              finish: () => {
                const value = finish();
                observe(name, args, { value, ticks: reply2.ticks });
                return value;
              }
            }
          };
        }
        observe(name, args, reply2);
        return reply2;
      }
      if (!prof.on) return SPECIAL.has(name) ? call(name, args) : raw(name, args);
      const before = this.prof.apiBefore(this.stats);
      let reply;
      try {
        reply = call(name, args);
      } catch (e2) {
        this.prof.apiAfter(name, args, 0, true, before, this.stats);
        throw e2;
      }
      this.prof.apiAfter(name, args, reply.ticks, false, before, this.stats);
      return reply;
    };
    this.world.objDirty = true;
    const attempt = world.state.chal?.active[String(world.adventurerId)];
    if (attempt?.measurement && !attempt.done && attempt.measurement.runs++) attempt.measurement.restarts++;
    this.runner = this.runtime.createExecution(
      r.program,
      host,
      this.measureAll || this.lab || attempt?.measurement ? this.executionMetrics : void 0
    );
    this.gen = this.runner;
    this.errorReport = void 0;
    this.prof.reset(this.hash);
    this.dbg.profiler = this.prof;
    this.dbg.attach(this.runner, this.hash, this.runtime.observe(this.runner, host));
    this.dueAt = this.world.state.tick;
    this.waitKind = void 0;
    return true;
  }
  print(text) {
    this.prints++;
    if (this.prints === LOG_LIMITS.printsPerRun + 1)
      this.log(
        "info",
        `Limite de ${LOG_LIMITS.printsPerRun} prints por execu\xE7\xE3o atingido; o restante foi descartado.`
      );
    else if (this.prints <= LOG_LIMITS.printsPerRun) this.log("print", text);
  }
  /** Run: inicia do começo (IDLE/COMPLETED/ERROR) ou continua (PAUSED). */
  runCode(code, language = this.language) {
    assertLanguage(this.language, language);
    if (this.runState === "RUNNING") return;
    if (this.runState === "PAUSED" && this.gen) {
      this.dbg.resume();
      this.dueAt = Math.max(this.dueAt, this.world.state.tick);
      this.runState = "RUNNING";
      this.log("info", "Execu\xE7\xE3o retomada.");
      return;
    }
    if (this.start(code)) {
      this.runState = "RUNNING";
      this.log("info", "Executando o script\u2026");
    }
  }
  pause() {
    if (this.runState !== "RUNNING") return;
    this.runState = "PAUSED";
    this.stepActive = false;
    this.refreshScopes();
    this.log("info", "Execu\xE7\xE3o pausada.");
  }
  stop() {
    if (this.runState === "IDLE") return;
    this.runner?.cancel();
    this.endExecution();
    this.gen = null;
    this.runner = null;
    this.stepActive = false;
    this.runState = "IDLE";
    this.line = null;
    this.scopes = [];
    this.log("info", "Execu\xE7\xE3o interrompida.");
  }
  /** Executa uma instrução e deixa o tempo simulado dela passar. */
  step(code, language = this.language) {
    assertLanguage(this.language, language);
    if (this.runState === "RUNNING") return;
    if (this.runState !== "PAUSED" || !this.gen) {
      if (!this.start(code)) return;
      this.log("info", "Modo passo a passo.");
    }
    this.runState = "PAUSED";
    this.stepActive = true;
    this.stepDone = false;
  }
  /** Debugger visível: parado por ele, com watches ou com breakpoints. */
  get debugging() {
    return !!this.runner && (this.runState === "PAUSED" || this.watching);
  }
  watching = false;
  setBreakpoints(hash, list) {
    this.dbg.setBreakpoints(hash, list);
  }
  setWatches(list) {
    this.dbg.setWatches(list);
    this.watching = list.length > 0;
  }
  setProfiling(on) {
    this.prof.on = on;
    this.dbg.sync();
  }
  /** Step Into/Over/Out: parado continua até a próxima parada que satisfaz o modo; parado-sem-execução inicia e para na 1ª linha. */
  debugStep(kind, code) {
    if (this.runState === "RUNNING") return false;
    if (this.runState !== "PAUSED" || !this.gen) {
      if (!this.start(code)) return false;
      this.dbg.step("into");
      this.log("info", "Depura\xE7\xE3o iniciada: parando na primeira linha.");
    } else this.dbg.step(kind);
    this.dueAt = Math.max(this.dueAt, this.world.state.tick);
    this.stepActive = false;
    this.runState = "RUNNING";
    return true;
  }
  /** Continuar depois de uma parada (mesma execução, mesma versão). */
  resumeDebug() {
    if (this.runState !== "PAUSED" || !this.gen) return;
    this.dbg.resume();
    this.dueAt = Math.max(this.dueAt, this.world.state.tick);
    this.runState = "RUNNING";
    this.log("info", "Execu\xE7\xE3o retomada.");
  }
  buy(id) {
    const r = this.world.buy(id);
    const name = techById(id)?.name ?? id;
    if (r.ok) this.log("success", `Conhecimento adquirido: ${name}.`);
    else
      this.log(
        "error",
        {
          poor: `Moedas insuficientes para ${name}.`,
          jelly: `Gelatina insuficiente para ${name}.`,
          level: `${name} exige um n\xEDvel maior.`,
          locked: `${name} exige outro conhecimento antes.`,
          materials: `Faltam materiais (ossos, cristais ou n\xFAcleos) para ${name}.`,
          owned: `${name} j\xE1 foi adquirido.`,
          unknown: "Conhecimento desconhecido."
        }[r.reason]
      );
    return r;
  }
  upgrade(id) {
    const r = this.world.upgrade(id);
    const name = upgradeDef(id)?.name ?? id;
    if (r.ok) this.log("success", `Melhoria ${name}: n\xEDvel ${r.level}.`);
    else
      this.log(
        "error",
        {
          unknown: "Melhoria desconhecida.",
          locked: `${name} exige outro conhecimento antes.`,
          max: `${name} j\xE1 est\xE1 no n\xEDvel m\xE1ximo.`,
          poor: `Faltam recursos para ${name}.`
        }[r.reason ?? "unknown"] ?? "Melhoria indispon\xEDvel."
      );
    return r;
  }
  /** Configuração pela interface (a mesma do código): só vale com Controle de energia adquirido. */
  setEnergy(mode, reserve) {
    if (!this.world.has("energy_control")) return;
    if (mode) this.world.setEnergyMode(mode);
    if (reserve !== void 0) this.world.setEnergyReserve(reserve);
  }
  refreshScopes() {
    this.scopes = this.runner ? this.runner.inspect() : [];
    if (this.runner) this.noteStored(this.runner.storedPositions().size);
  }
  noteStored(n) {
    if (n > this.stats.storedPositions) {
      this.stats.storedPositions = n;
      this.world.objDirty = true;
    }
  }
  get nextTick() {
    if (!this.gen || this.runState !== "RUNNING" && !this.stepActive) return Infinity;
    if (this.waiting && !this.waiting.ready()) return Math.max(this.waitUntil, this.waiting.until);
    return this.waitUntil;
  }
  get waitingFor() {
    return this.waiting?.kind;
  }
  get waitLabel() {
    return this.waiting?.label;
  }
  get actionUntil() {
    return this.waitUntil;
  }
  endExecution() {
    this.waiting = null;
    if (this.world.guildServices.state)
      this.world.guildServices.end({ actor: this.world.adventurerId, run: this.generation });
  }
  /** Despacha uma execução elegível, sem avançar o relógio. */
  pulse() {
    const w = this.world;
    const previous = w.executionId;
    w.executionId = this.generation;
    try {
      return this.pulseInstruction();
    } finally {
      w.executionId = previous;
    }
  }
  pulseInstruction() {
    const w = this.world;
    if (this.stepActive && this.stepDone) {
      this.stepActive = false;
      this.refreshScopes();
      return false;
    }
    let r;
    try {
      this.waiting = null;
      r = w.state.chal || w.state.endgame?.active ? this.nextMeasured() : this.gen.next();
    } catch (e2) {
      if (!(e2 instanceof ScriptError)) {
        if (!_Session.containInternal) throw e2;
        console.error(e2);
        this.refreshScopes();
        this.fail({
          kind: "internal",
          message: `Erro interno do motor (n\xE3o \xE9 um erro do seu c\xF3digo): ${e2 instanceof Error ? e2.message : String(e2)}`,
          line: this.line ?? 1,
          column: 1
        });
        return false;
      }
      this.refreshScopes();
      this.finishStats();
      this.fail(e2.diagnostic);
      return false;
    }
    if (r.done) {
      this.endExecution();
      this.finishStats();
      this.refreshScopes();
      if (this.runner) this.onCompleted?.(this.runner);
      this.gen = null;
      this.runner = null;
      this.stepActive = false;
      this.runState = "COMPLETED";
      this.line = null;
      if (this.prof.on) this.world.devObjective("dev_profile");
      this.log("success", "Script conclu\xEDdo.");
      return false;
    }
    if (r.value.pause) {
      this.line = r.value.line;
      this.runState = "PAUSED";
      this.stepActive = false;
      this.halts++;
      this.refreshScopes();
      const why = this.dbg.reason;
      if (why?.kind !== "condition-error")
        this.world.devObjective(why?.kind === "step" ? "dev_step" : "dev_first_break");
      this.log(
        "info",
        why?.kind === "step" ? `Parado antes da linha ${r.value.line}.` : why?.kind === "condition-error" ? `Debugger: condi\xE7\xE3o inv\xE1lida na linha ${r.value.line} (${why.message}).` : `Breakpoint: parado antes da linha ${r.value.line}.`
      );
      return false;
    }
    if (this.prof.on) {
      this.prof.waited(this.waitKind, w.state.tick - this.dueAt);
      this.prof.step(r.value.line, r.value.ticks, this.runner.callNames());
    }
    this.line = r.value.line;
    this.waitUntil = w.state.tick + r.value.ticks;
    this.dueAt = this.waitUntil;
    this.waitKind = r.value.wait?.kind;
    this.waiting = r.value.wait ?? null;
    if (this.stepActive) this.stepDone = true;
    if (++this.steps % 16 === 0) this.refreshScopes();
    const uc = this.runner?.stats.userCalls ?? this.stats.userCalls;
    if (uc !== this.stats.userCalls) {
      this.stats.userCalls = uc;
      w.objDirty = true;
    }
    this.stats.ticks = w.state.tick - this.startTick;
    w.checkObjectivesIfDirty(this.stats);
    return true;
  }
  nextMeasured() {
    const attempt = this.world.chal.active();
    const meter = attempt && !attempt.done ? attempt.measurement : void 0;
    const endgame = this.world.endgame.attempt;
    if (!meter && !endgame) return this.gen.next();
    const total = this.executionMetrics;
    this.runner?.setMeter(total);
    const { instructions, computeTicks, gameplayTicks, apiCalls } = total;
    try {
      return this.gen.next();
    } finally {
      if (endgame) this.world.endgame.countInstructions(endgame, total.instructions - instructions);
      if (meter) {
        meter.instructions += total.instructions - instructions;
        meter.computeTicks += total.computeTicks - computeTicks;
        meter.gameplayTicks += total.gameplayTicks - gameplayTicks;
        meter.apiCalls += total.apiCalls - apiCalls;
      }
      if (attempt?.done && meter) {
        this.world.chal.finalizeMeasurement(attempt);
      }
      if (!this.measureAll && !this.lab && (!attempt || attempt.done) && !this.world.endgame.attempt)
        this.runner?.setMeter();
    }
  }
  /** Avança até `budget` ticks de tempo simulado. Só avança enquanto há execução ativa. */
  advance(budget) {
    const w = this.world;
    const coordinated = !!w.state.guild?.services;
    for (let n = 0; n < budget; n++) {
      const active = this.runState === "RUNNING" || this.runState === "PAUSED" && this.stepActive;
      if (!active || !this.gen) break;
      const due = coordinated ? this.nextTick : this.waitUntil;
      if (due - w.state.tick >= 3) {
        const k = w.skipIdle(Math.min(due - w.state.tick, budget - n));
        if (k > 0) {
          n += k - 1;
          continue;
        }
      }
      if (w.state.tick >= due) {
        if (!(coordinated ? this.pulse() : this.pulseInstruction())) break;
        if (this.onPulse !== null && this.onPulse()) break;
      }
      w.tick();
    }
    this.stats.ticks = w.state.tick - this.startTick;
    this.collectEvents();
  }
  finishStats() {
    if (this.runner) {
      this.stats.userCalls = this.runner.stats.userCalls;
      this.noteStored(this.runner.storedPositions().size);
    }
    this.world.checkObjectives(this.stats);
  }
  /** Entrega (e limpa) o que mudou desde o último snapshot. */
  snapshot() {
    this.collectEvents();
    if (this.runState !== "RUNNING" && this.runner && this.snaps % 4 === 0) this.refreshScopes();
    else if (this.runState === "RUNNING" && this.snaps % 6 === 0) this.refreshScopes();
    this.snaps++;
    const logs = this.drainLogs();
    const snap = {
      runState: this.runState,
      line: this.line,
      world: publicWorld(this.world.state),
      events: this.events,
      logs,
      diagnostics: this.diagnostics,
      scopes: this.scopes,
      stats: this.stats,
      session: this.sessionBase,
      rev: ++this.rev,
      code: { hash: this.hash, ...this.errorReport ? { error: this.errorReport } : {} }
    };
    if (this.world.state.chal) {
      const v = this.world.chal.view(this.world.adventurerId);
      if (v) snap.challenge = v;
    }
    if (this.debugging) snap.debug = this.dbg.view();
    if (this.prof.on && (this.runState !== "RUNNING" || this.snaps % 8 === 1))
      snap.profile = this.prof.view();
    this.events = [];
    return snap;
  }
  drainLogs() {
    const logs = this.logs.length > LOG_LIMITS.perSnapshot ? this.logs.slice(-LOG_LIMITS.perSnapshot) : this.logs;
    this.logs = [];
    return logs;
  }
  log(kind, text, adventurerId, category) {
    this.logs.push(adventurerId === void 0 ? { kind, text } : { kind, text, adventurerId, category });
  }
  /**
   * Eventos autoritativos seguem inteiros para a interface (animações, estatísticas). O texto do console é diagnóstico:
   * só as últimas `perSnapshot` linhas chegam à tela, então não se gasta formatação com o resto do lote
   * (erros de script e objetivos concluídos são sempre formatados).
   */
  collectEvents() {
    const batch = this.world.drainEvents();
    if (this.onEvents && batch.length) this.onEvents(batch);
    const textFrom = batch.length - LOG_LIMITS.perSnapshot;
    for (let i = 0; i < batch.length; i++) {
      const e2 = batch[i];
      this.events.push(e2);
      const key2 = e2.type === "SCRIPT_ERROR" || e2.type === "OBJECTIVE_COMPLETED";
      if (i < textFrom && !key2) continue;
      const text = describe(e2);
      if (text)
        this.log(
          e2.type === "SCRIPT_ERROR" ? "error" : e2.type === "OBJECTIVE_COMPLETED" ? "success" : "event",
          text,
          e2.adventurerId,
          e2.type === "GUILD_ACTIVITY" ? e2.category : e2.contextId?.startsWith("encounter:") || e2.contextId?.startsWith("training:") ? "combate" : e2.contextId === "production" ? "economia" : void 0
        );
    }
  }
};
var at = (x, y) => `(${x}, ${y})`;
var extraText = (x) => Object.entries(x ?? {}).filter(([, v]) => v).map(([k, v]) => `, ${v} ${RESOURCE_NAMES[k]?.toLowerCase() ?? k}`).join("");
var DUN_TEXT = {
  enter: "Voc\xEA entrou na masmorra.",
  leave: "Voc\xEA abandonou a masmorra.",
  complete: "Masmorra conclu\xEDda!",
  chest: "Tesouro recolhido.",
  trap: "Uma armadilha foi acionada!",
  mino_windup: "O Minotauro prepara um golpe!",
  maze: "Um labirinto corrompido foi criado.",
  reuse: "O labirinto foi reutilizado.",
  plate: "Uma placa foi pressionada."
};
function describe(e2) {
  switch (e2.type) {
    case "BASE_CHANGED":
      return e2.kind === "facility_ready" ? `Instala\xE7\xE3o #${e2.id} pronta.` : null;
    case "GUILD_ACTIVITY":
      return e2.text;
    case "GUILD_JOINED_ENCOUNTER":
      return "Entrou no encontro da guilda.";
    case "DUN":
      return DUN_TEXT[e2.kind] ?? null;
    case "CHALLENGE":
      return `Desafio encerrado: ${e2.result === "VICTORY" ? "vit\xF3ria" : e2.result === "DEFEAT" ? "derrota" : "abandono"} \xB7 ${e2.score} pontos${e2.rewards ? " \xB7 " + e2.rewards : ""}.`;
    case "ENC_STARTED":
      return `Encontro iniciado: ${encounterDef(e2.id)?.name ?? e2.id}.`;
    case "ENC_ENDED":
      return `Encontro encerrado (${e2.result === "VICTORY" ? "vit\xF3ria" : e2.result === "DEFEAT" ? "derrota" : "sa\xEDda"}) em ${e2.ticks} ticks.`;
    case "FOE_SPAWN":
      return `${monsterDef(e2.kind)?.name ?? e2.kind} #${e2.foe} surgiu em ${at(e2.x, e2.y)}.`;
    case "FOE_DEFEATED":
      return `${monsterDef(e2.kind)?.name ?? e2.kind} #${e2.foe} derrotado.`;
    case "TELEGRAPH":
      return `#${e2.foe} anuncia ${e2.name}: impacto no tick ${e2.impact}.`;
    case "TELEGRAPH_RESOLVED":
      return e2.avoided ? `Golpe de #${e2.foe} evitado.` : e2.hit ? `Golpe de #${e2.foe} acertou: ${e2.damage} de dano.` : null;
    case "PHASE_CHANGED":
      return `${monsterDef(e2.boss)?.name ?? e2.boss} entra na fase ${e2.phase}!`;
    case "STOLEN":
      return `Goblin #${e2.foe} roubou ${e2.amount} moeda(s)!`;
    case "FOE_SPLIT":
      return `Slime #${e2.foe} se dividiu.`;
    case "FOE_FORM":
      return `Camale\xE3o #${e2.foe} mudou de forma: ${e2.form}.`;
    case "FOE_ADAPT":
      return `Espelho #${e2.foe} ${e2.on ? "adaptou-se a" : "esqueceu"} ${e2.adapt}.`;
    case "FOE_ESCAPED":
      return `#${e2.foe} escapou.`;
    case "FOE_HIT":
    case "FOE_HEAL":
    case "FOE_MOVED":
    case "FOE_STATE":
    case "HERO_MOVED":
    case "HERO_STRIKE":
      return null;
    case "ENTITY_ATTACKED":
      return `Guerreiro atacou em ${at(e2.x, e2.y)}: ${e2.damage} de dano.`;
    case "ATTACK_FAILED":
      return `attack() falhou em ${at(e2.x, e2.y)}: n\xE3o h\xE1 nada atac\xE1vel aqui agora.`;
    case "ENEMY_DEFEATED":
      return `Slime derrotado em ${at(e2.x, e2.y)}!`;
    case "LOOT_DROPPED":
      return `Recompensa no ch\xE3o de ${at(e2.x, e2.y)}: ${e2.coins} moeda(s), ${e2.jelly} gelatina(s)${extraText(e2.extra)}. Use collect().`;
    case "RESOURCE_COLLECTED":
      return `Coletou ${e2.coins} moeda(s)${e2.jelly ? ` e ${e2.jelly} gelatina(s)` : ""}${extraText(e2.extra)}.`;
    case "MOVED":
      return null;
    case "CIRCLE_PREPARED":
      return `C\xEDrculo m\xE1gico preparado em ${at(e2.x, e2.y)}.`;
    case "SUMMON_STARTED":
      return `Invocando ${enemyDef(e2.enemy)?.name ?? e2.enemy} em ${at(e2.x, e2.y)}\u2026`;
    case "MATERIALIZED":
      return e2.ok ? `${enemyDef(e2.enemy)?.name} materializou em ${at(e2.x, e2.y)}.` : `A invoca\xE7\xE3o em ${at(e2.x, e2.y)} falhou: criatura defeituosa. Limpe a c\xE9lula e invoque de novo.`;
    case "TILE_CLEARED":
      return e2.toSlime ? `C\xE9lula ${at(e2.x, e2.y)} devolvida aos slimes (eles renascem em breve).` : `C\xE9lula ${at(e2.x, e2.y)} limpa: pronta para invoca\xE7\xF5es.`;
    case "MONSTER_DEFEATED":
      return `${enemyDef(e2.enemy)?.name} derrotado em ${at(e2.x, e2.y)}${e2.bonus === "energy" ? " \u2014 b\xF4nus de energia \xD74!" : e2.bonus === "resonance" ? " \u2014 resson\xE2ncia \xD73!" : ""}.`;
    case "SWAPPED":
      return `Guardi\xF5es trocados: ${at(e2.a.x, e2.a.y)} \u21C4 ${at(e2.b.x, e2.b.y)}.`;
    case "FUSION_FORMED":
      return `Fus\xE3o formada: Golem Colossal ${e2.size}\xD7${e2.size} a partir de ${at(e2.ax, e2.ay)}.`;
    case "FUSION_DEFEATED":
      return `Golem Colossal ${e2.size}\xD7${e2.size} derrotado! ${e2.cores} n\xFAcleos em ${at(e2.ax, e2.ay)}.`;
    case "CHAIN_REACTION":
      return `Rea\xE7\xE3o em cadeia! ${e2.guardians} guardi\xF5es ordenados renderam ${e2.runes} runas.`;
    case "ARENA_EXPANDED":
      return `A arena agora \xE9 ${e2.w}\xD7${e2.h}.`;
    case "EXPERIENCE_GAINED":
      return `+${e2.amount} XP.`;
    case "LEVEL_UP":
      return `N\xEDvel ${e2.level} alcan\xE7ado!`;
    case "OBJECTIVE_COMPLETED":
      return `Objetivo conclu\xEDdo: ${OBJECTIVES.find((o) => o.id === e2.id)?.title ?? GUILD_OBJECTIVES[e2.id]?.title ?? BASE_OBJECTIVES[e2.id]?.title ?? DEV_OBJECTIVES[e2.id]?.title ?? ENDGAME_OBJECTIVES[e2.id]?.title ?? e2.id}${e2.reward ? ` (+${e2.reward} moedas)` : ""}.`;
    case "TRAINING_STARTED":
      return `Campo de treinamento: ${enemyDef(e2.enemy)?.name ?? e2.enemy}. Aqui o inimigo ataca de volta.`;
    case "TRAINING_ENDED":
      return "Voc\xEA saiu do campo de treinamento.";
    case "TRAINING_SPAWN":
      return `${enemyDef(e2.enemy)?.name ?? e2.enemy} de treino apareceu (${e2.hp} de vida).`;
    case "ENEMY_HIT":
      return `Golpe${e2.crit ? " CR\xCDTICO" : ""}: ${e2.damage} de dano (${e2.damageType}). Vida do inimigo: ${e2.hp}.`;
    case "TRAINING_KILL":
      return `${enemyDef(e2.enemy)?.name ?? e2.enemy} de treino derrotado: +${e2.xp} XP.`;
    case "HERO_HIT":
      return `Voc\xEA recebeu ${e2.damage} de dano (${e2.damageType}). Vida: ${e2.hp}.`;
    case "HERO_DEFEATED":
      return "Voc\xEA foi derrotado! O treino acabou e voc\xEA precisa se recuperar na arena.";
    case "HERO_RECOVERED":
      return `Recuperado na arena com ${e2.hp} de vida.`;
    case "HERO_RESTED":
      return `Descansou: vida ${e2.hp}, mana ${e2.mana}.`;
    case "SKILL_CAST":
      return `Habilidade lan\xE7ada: ${skillDef(e2.skill)?.name ?? e2.skill}.`;
    case "EFFECT_APPLIED":
      return `Efeito ativo: ${effectDef(e2.effect)?.name ?? e2.effect} (at\xE9 o tick ${e2.until}).`;
    case "ITEM_CRAFTED":
      return `Fabricado: ${e2.count}\xD7 ${e2.item}.`;
    case "ITEM_USED":
      return `Item usado: ${e2.item}.`;
    case "GEAR_UPGRADED":
      return `Pe\xE7a #${e2.uid} aprimorada para +${e2.level}.`;
    case "GEAR_RECYCLED":
      return `Pe\xE7a #${e2.uid} reciclada.`;
    case "ENEMY_RESPAWNED":
    case "COLLECT_FAILED":
    case "TECHNOLOGY_UNLOCKED":
    case "UPGRADE_BOUGHT":
    case "WATER_APPLIED":
    case "CATALYST_USED":
    case "CATALYST_CRAFTED":
    case "SCRIPT_ERROR":
      return null;
  }
}

// apps/game/src/bench/scenarios.ts
var RICH = { jelly: 5e3, bones: 500, crystals: 500, cores: 100, runes: 100, coins: 5e4, energy: 200 };
var SCRIPTS = {
  cpu_loop_1x1: { code: "x = 0\nwhile True:\n    x = x + 1\n", arena: 1 },
  slime_1x1: { code: "while True:\n    attack()\n    collect()\n", arena: 1 },
  patrol_3x3: {
    code: "while True:\n    for y in range(3):\n        for x in range(3):\n            if enemy_nearby():\n                attack()\n            if can_collect():\n                collect()\n            move(East)\n        move(North)\n",
    arena: 3
  },
  patrol_8x8: {
    code: "def work():\n    if enemy_nearby():\n        attack()\n    if can_collect():\n        collect()\n\nwhile True:\n    for y in range(8):\n        for x in range(8):\n            work()\n            move(East)\n        move(North)\n",
    arena: 8
  },
  collections_8x8: {
    code: "seen = set()\nxs = []\nwhile True:\n    for y in range(8):\n        for x in range(8):\n            seen.add(get_position())\n            xs.append(x * y)\n            if len(xs) > 50:\n                xs = []\n            move(East)\n        move(North)\n",
    arena: 8
  },
  economia_agua_1x1: {
    code: "while True:\n    wait(200)\n    if get_resource(Resource.HolyWater) > 0:\n        use_holy_water()\n    attack()\n    collect()\n",
    arena: 1
  },
  economia_energia_3x3: {
    code: "set_energy_mode(EnergyMode.Auto)\nwhile True:\n    for y in range(3):\n        for x in range(3):\n            attack()\n            collect()\n            move(East)\n        move(North)\n",
    arena: 3,
    res: { energy: 200 }
  },
  economia_criaturas_2x2: {
    code: "while True:\n    if get_enemy_type() == Enemy.Slime:\n        clear_tile()\n    if get_tile_type() == Tile.Stone:\n        prepare_circle()\n    if can_summon(Enemy.Skeleton):\n        summon(Enemy.Skeleton)\n    while get_enemy_state() == EnemyState.Materializing:\n        wait(10)\n    while can_attack():\n        attack()\n    collect()\n    move(East)\n    if get_pos_x() == 0:\n        move(North)\n",
    arena: 2,
    res: RICH
  },
  // --- implementação 05 (sem referência pré-05: comparados só entre execuções do mesmo bundle) ---
  treino_slime: {
    code: "enter_training(Enemy.Slime)\nwhile True:\n    if get_health() < 30:\n        rest()\n    attack()\n",
    arena: 1
  },
  habilidades_treino: {
    code: "enter_training(Enemy.Skeleton)\nwhile True:\n    if get_health() < 40 and can_cast(Skill.Heal):\n        cast(Skill.Heal)\n    if can_cast(Skill.FireBurst):\n        cast(Skill.FireBurst)\n    elif can_cast(Skill.Guard):\n        cast(Skill.Guard)\n    else:\n        attack()\n",
    arena: 1
  },
  efeitos_periodicos: {
    code: "enter_training(Enemy.Skeleton)\nwhile True:\n    if can_cast(Skill.FireBurst):\n        cast(Skill.FireBurst)\n    wait(50)\n    attack()\n",
    arena: 1
  },
  crafting_ciclo: {
    code: "while True:\n    if can_craft(Recipe.MinorHealthPotion, 5):\n        craft(Recipe.MinorHealthPotion, 5)\n    if can_craft(Recipe.StoneHelm):\n        craft(Recipe.StoneHelm)\n    items = get_items(Slot.Helm)\n    if len(items) > 1:\n        recycle_item(items[1])\n    wait(5)\n",
    arena: 1,
    res: {
      jelly: 5e6,
      bones: 5e5,
      crystals: 5e5,
      cores: 1e4,
      runes: 1e4,
      coins: 5e4,
      essence: 1e3
    }
  }
};

// apps/game/src/bench/standalone.ts
var which = process.argv[2] ?? "all";
var REPEAT = Number(process.argv[3] ?? 7);
var MS = Number(process.argv[4] ?? 600);
var sorted = (xs) => [...xs].sort((a, b) => a - b);
function once(name, ms) {
  const sc = SCRIPTS[name];
  const w = createWorldState(1);
  w.techs = TECHS.filter((t2) => !/^arena[2-8]$/.test(t2.id) || Number(t2.id.slice(5)) <= sc.arena).map(
    (t2) => t2.id
  );
  Object.assign(w, sc.res ?? {});
  const s2 = new Session(w, 1);
  if (sc.arena > 1) s2.world.expand(sc.arena);
  s2.runCode(sc.code);
  if (s2.runState === "ERROR") throw new Error(name + ": " + s2.diagnostics[0]?.message);
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    s2.advance(2e3);
    s2.snapshot();
  }
  const dt = (performance.now() - t0) / 1e3;
  return { tps: s2.world.state.tick / dt, ips: s2.stepCount / dt };
}
var out = {};
for (const name of which === "all" ? Object.keys(SCRIPTS) : [which]) {
  once(name, 300);
  const runs = Array.from({ length: REPEAT }, () => once(name, MS));
  const t2 = sorted(runs.map((r) => r.tps));
  const i = sorted(runs.map((r) => r.ips));
  out[name] = {
    ticksPerSec: Math.round(t2[Math.floor(t2.length / 2)]),
    min: Math.round(t2[0]),
    max: Math.round(t2.at(-1)),
    instrPerSec: Math.round(i[Math.floor(i.length / 2)])
  };
}
console.log(JSON.stringify(out));
