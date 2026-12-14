import type { Lesson } from './lessons';

/** Implementação 05: atributos, vida, mana e sobrevivência. */
export const LESSONS_05: Lesson[] = [
  {
    id: 'vitals',
    title: 'Sinais vitais: vida e is_alive()',
    what: [
      'O aventureiro tem vida. get_health() devolve a vida atual, get_max_health() o limite e is_alive() diz se a vida ainda é maior que zero.',
      'A vida regenera devagar com o tempo simulado (pausar congela; não existe regeneração por tempo real). Salvar e carregar nunca cura: a vida volta exatamente como estava.',
      'Na arena de produção nada machuca o aventureiro, então a vida fica cheia. Ela passa a importar no campo de treinamento de combate.',
    ],
    why: 'Todo laço de longa duração precisa de uma condição de parada segura. is_alive() é a primeira: o programa deve parar de lutar quando não pode mais lutar.',
    syntax: 'is_alive()\nget_health()\nget_max_health()',
    params: 'nenhum',
    returns: 'bool / int / int',
    example: 'alive = is_alive()\nhp = get_health()\ntop = get_max_health()',
    inGame:
      'Compare vida com um limiar (por exemplo, abaixo de 30%) para decidir o momento de se curar ou recuar.',
    realWorld:
      'Health checks e watchdogs: um serviço verifica se está saudável antes de aceitar mais trabalho.',
    mistakes: [
      { code: 'is_alive(1)', why: 'is_alive() não recebe argumentos.' },
      { code: 'x = is_alive', why: 'is_alive é uma função: use is_alive() com parênteses.' },
    ],
    relations: ['resource_sense', 'mana_sense'],
    exercise: 'Calcule a porcentagem de vida atual: get_health() * 100 // get_max_health().',
  },
  {
    id: 'mana_sense',
    title: 'Mana: get_mana() e get_max_mana()',
    what: [
      'Mana é o combustível das habilidades. get_mana() devolve a mana atual e get_max_mana() o limite. Ela regenera com o tempo simulado e nunca fica negativa.',
      'Mana não é energia arcana: energia acelera as ações da economia; mana é gasta por habilidades de combate.',
    ],
    why: 'Gerenciar um recurso que regenera com o tempo ensina limiares, reservas e prioridades: gastar tudo agora ou guardar para depois.',
    syntax: 'get_mana()\nget_max_mana()',
    params: 'nenhum',
    returns: 'int',
    example: 'if get_mana() >= 10:\n    attack()',
    inGame: 'Mantenha uma reserva: só use uma habilidade cara se sobrar mana para a cura de emergência.',
    realWorld: 'Rate limiters e token buckets: um orçamento que se recompõe com o tempo.',
    mistakes: [
      { code: 'get_mana(5)', why: 'get_mana() não recebe argumentos.' },
      { code: 'get_max_mana(1)', why: 'get_max_mana() não recebe argumentos.' },
    ],
    relations: ['vitals', 'if'],
    exercise: 'Escreva uma condição que só ataca quando a mana atual for pelo menos metade da máxima.',
  },
  {
    id: 'stat_sense',
    title: 'Atributos: get_stat()',
    what: [
      'get_stat(Stat.Attack) devolve o valor efetivo de um atributo: base + bônus de nível (e, mais tarde, equipamentos e efeitos), respeitando limites.',
      'Chance crítica, multiplicador crítico e resistências são frações: 0.25 significa 25%. Os demais são inteiros. Atributos: Attack, MagicPower, Defense, MagicDefense, MaxHealth, MaxMana, HealthRegen, ManaRegen, CritChance, CritMultiplier, FireResistance, IceResistance, LightningResistance, ArcaneResistance.',
    ],
    why: 'Decidir com base em números medidos, e não em suposições, é a base da otimização: compare valores antes de escolher uma estratégia.',
    syntax: 'get_stat(Stat.Defense)',
    params: 'atributo: Stat.*',
    returns: 'int ou float',
    example: 'atk = get_stat(Stat.Attack)\ncrit = get_stat(Stat.CritChance)',
    inGame: 'Defesa reduz dano por 100 / (100 + defesa); resistência reduz o dano elemental correspondente.',
    realWorld: 'Telemetria: ler métricas antes de ajustar parâmetros.',
    mistakes: [
      { code: 'get_stat(1)', why: 'get_stat() espera um atributo, como Stat.Attack.' },
      { code: 'get_stat()', why: 'get_stat() espera 1 argumento, mas recebeu 0.' },
    ],
    relations: ['vitals', 'if'],
    exercise: 'Compare get_stat(Stat.Attack) e get_stat(Stat.MagicPower) e imprima qual é maior.',
  },
  {
    id: 'training_field',
    title: 'Campo de treinamento: combate de risco',
    what: [
      'enter_training(Enemy.Skeleton) leva você a um campo onde a criatura ataca de volta, em intervalos fixos do relógio simulado. leave_training() volta à arena de produção; is_training() diz onde você está.',
      'Dentro do treino, attack() acerta o inimigo de treino e collect(), move() e as demais ações da produção ficam bloqueadas (falham em 1 tick). A produção continua existindo: nada que você construiu se perde.',
      'Se a vida chegar a zero você é derrotado: fica caído por 300 ticks (ações falham, is_alive() é False), depois se recupera na arena com 25% da vida. Nenhum equipamento ou conhecimento é perdido.',
    ],
    why: 'Código que lida com risco precisa de condição de parada, de recuperação e de tratamento de falha. O treino é o lugar para praticar isso sem destruir a economia.',
    syntax: 'enter_training(Enemy.Slime)\nleave_training()\nis_training()',
    params:
      'criatura: Enemy.Slime, Enemy.Skeleton, Enemy.CrystalElemental ou Enemy.EnergyElemental (as três últimas exigem a criatura conhecida)',
    returns: 'bool',
    example:
      'if enter_training(Enemy.Slime):\n    while enemy_nearby():\n        attack()\n    leave_training()',
    inGame:
      'Cada derrota de treino rende XP. O inimigo reaparece 160 ticks depois. Quem ataca primeiro no mesmo tick é o inimigo: reaja com folga.',
    realWorld: 'Ambientes de teste e simulação: arriscar em um lugar seguro antes de ir para produção.',
    mistakes: [
      { code: 'enter_training(1)', why: 'enter_training() espera uma criatura, como Enemy.Skeleton.' },
      { code: 'leave_training(1)', why: 'leave_training() não recebe argumentos.' },
    ],
    relations: ['vitals', 'enemy_sense'],
    exercise: 'Derrote 3 slimes de treino seguidos e saia do treino se a vida cair abaixo de 40.',
  },
  {
    id: 'rest',
    title: 'Descanso: rest()',
    what: [
      'rest() só funciona fora do treino. Gasta 100 ticks e recupera 10% da vida máxima e da mana máxima (arredondado para cima), sem passar do limite.',
      'Descansar custa tempo: a regeneração normal é lenta. Decidir quando vale esperar e quando continuar é parte do algoritmo.',
    ],
    why: 'Todo recurso que se recupera com tempo cria uma troca entre esperar e agir. Aqui o tempo é o preço da segurança.',
    syntax: 'rest()',
    params: 'nenhum',
    returns: 'bool',
    example: 'if get_health() < get_max_health():\n    rest()',
    inGame:
      'Descansar no meio de um combate não é possível: saia do treino antes. Num laço, pare quando a vida estiver cheia, senão você desperdiça tempo.',
    realWorld: 'Backoff e resfriamento: esperar um pouco para o sistema se recompor.',
    mistakes: [{ code: 'rest(1)', why: 'rest() não recebe argumentos.' }],
    relations: ['training_field'],
    exercise: 'Descanse até a vida passar de 90% e conte quantas vezes foi preciso.',
  },
  {
    id: 'enemy_analysis',
    title: 'Análise de inimigo: resistências',
    what: [
      'get_enemy_max_health() e get_enemy_attack() descrevem o inimigo. get_enemy_resistance(DamageType.Physical) devolve a resistência a um tipo de dano: 0.25 reduz o dano em 25%; valor negativo é vulnerabilidade; 1.0 é imunidade.',
      'O dano que chega ao alvo segue sempre a mesma ordem: dano bruto, defesa (100 / (100 + defesa)), resistência, arredondamento para baixo, mínimo 1 (exceto imunidade).',
    ],
    why: 'Escolher a ação certa a partir de dados medidos é o coração da automação inteligente.',
    syntax: 'get_enemy_resistance(DamageType.Fire)\nget_enemy_max_health()\nget_enemy_attack()',
    params: 'tipo: DamageType.Physical, Arcane, Fire, Ice ou Lightning',
    returns: 'float / int',
    example:
      'if enter_training(Enemy.Skeleton):\n    r = get_enemy_resistance(DamageType.Physical)\n    top = get_enemy_max_health()\n    leave_training()',
    inGame:
      'O Esqueleto resiste a ataques físicos; o Elemental de Cristal é vulnerável a eles. Habilidades de outros tipos chegam depois.',
    realWorld: 'Profiling: medir antes de escolher a otimização.',
    mistakes: [
      {
        code: 'get_enemy_resistance(1)',
        why: 'get_enemy_resistance() espera um tipo de dano, como DamageType.Fire.',
      },
      { code: 'get_enemy_resistance()', why: 'get_enemy_resistance() espera 1 argumento, mas recebeu 0.' },
    ],
    relations: ['training_field', 'stat_sense'],
    exercise: 'Escreva uma função que devolve o tipo de dano ao qual o inimigo atual é mais vulnerável.',
  },
  {
    id: 'equipment',
    title: 'Equipamentos: equip() e slots',
    what: [
      'Você possui peças com identidade própria: cada uma tem um id inteiro único. Há 7 slots (Slot.Weapon, Offhand, Helm, Armor, Boots, Ring, Amulet) e um item por slot. equip(id) coloca a peça; a antiga volta ao inventário. unequip(Slot.X) tira a peça.',
      'equip() falha (e custa só 1 tick) se o nível for baixo, se a peça já estiver equipada ou se houver conflito: arma de duas mãos (como o Cajado Arcano) não convive com escudo. Equipar com sucesso custa 50 ticks.',
      'Os atributos mudam na hora e de verdade, inclusive na vida e mana máximas (a vida atual nunca passa do novo máximo). Alguns itens alteram o custo de ações do seu algoritmo, como mover ou coletar, mas nunca abaixo de 1 tick.',
    ],
    why: 'Escolher entre alternativas medindo números é o centro da otimização: o melhor item depende do inimigo e do objetivo.',
    syntax: 'equip(item_id)\nunequip(Slot.Weapon)\nget_equipped(Slot.Weapon)\nget_equipment()',
    params: 'item_id: inteiro; slot: Slot.*',
    returns: 'bool / bool / int ou None / dicionário',
    example: 'w = get_equipped(Slot.Weapon)\nif w != None:\n    unequip(Slot.Weapon)\n    equip(w)',
    inGame:
      'Arma de duas mãos e escudo disputam a mão secundária. Equipe o escudo só depois de tirar o cajado.',
    realWorld: 'Gerenciamento de configuração: trocar uma peça e verificar o efeito antes de seguir.',
    mistakes: [
      { code: 'equip("espada")', why: 'equip() espera o id (inteiro) de uma peça, como os de get_items().' },
      { code: 'unequip(1)', why: 'unequip() espera um slot, como Slot.Weapon.' },
      { code: 'get_equipped(Slot.Hat)', why: 'Slot.Hat não existe.' },
    ],
    relations: ['vitals', 'item_sense'],
    exercise:
      'Escreva um programa que tira o elmo e o equipa de novo, e confira se a vida máxima voltou ao valor original.',
  },
  {
    id: 'item_sense',
    title: 'Consulta de itens: get_items() e get_item_stat()',
    what: [
      'get_items() devolve a lista de ids das suas peças; get_items(Slot.Weapon) filtra por slot. get_item_type(id) diz qual é a peça (Gear.BoneSword…) e get_item_stat(id, Stat.Attack) diz quanto ela soma àquele atributo.',
      'Com isso dá para escrever um algoritmo que compara todas as armas e equipa a melhor para o inimigo, em vez de um número fixo escrito à mão.',
    ],
    why: 'Percorrer uma coleção guardando o melhor candidato é um algoritmo clássico (máximo de uma lista).',
    syntax: 'get_items(Slot.Weapon)\nget_item_type(item_id)\nget_item_stat(item_id, Stat.Attack)',
    params: 'slot opcional; item_id: inteiro; atributo: Stat.*',
    returns: 'lista de int / Gear ou None / int ou float',
    example: 'items = get_items(Slot.Weapon)\nbest = items[0]\natk = get_item_stat(best, Stat.Attack)',
    inGame:
      'get_item_stat mostra só a contribuição da peça, não o total do personagem: some, compare e decida.',
    realWorld: 'Seleção do melhor candidato: máximo/mínimo sobre uma lista, com um critério de comparação.',
    mistakes: [
      { code: 'get_items(1)', why: 'get_items() espera um slot, como Slot.Weapon.' },
      { code: 'get_item_stat(1)', why: 'get_item_stat() espera 2 argumentos, mas recebeu 1.' },
    ],
    relations: ['equipment', 'stat_sense'],
    exercise: 'Escreva uma função melhor_arma() que devolve o id da arma com mais ataque.',
  },
  {
    id: 'skill_basics',
    title: 'Habilidades: cast(), can_cast() e get_cooldown()',
    what: [
      'Uma habilidade gasta mana e depois fica em recarga por alguns ticks. cast(Skill.PowerStrike) lança; can_cast() diz se daria certo agora sem gastar nada; get_cooldown() diz quantos ticks faltam.',
      'Golpe Poderoso causa 220% do ataque e exige inimigo no treino. Guarda reduz à metade o dano recebido por 150 ticks e pode ser usada a qualquer momento. Se cast() falhar, nada é gasto e a ação custa só 1 tick.',
    ],
    why: 'Decidir QUANDO usar um recurso limitado é o centro de um algoritmo de combate: mana e recarga são orçamentos.',
    syntax: 'cast(Skill.PowerStrike)\ncan_cast(Skill.Guard)\nget_cooldown(Skill.PowerStrike)',
    params: 'habilidade: Skill.*',
    returns: 'bool / bool / int',
    example: 'if can_cast(Skill.Guard):\n    cast(Skill.Guard)',
    inGame:
      'A recarga corre em ticks simulados e continua mesmo se você salvar e recarregar. Depois de uma derrota os efeitos somem, mas as recargas seguem correndo.',
    realWorld: 'Filas com limite de taxa: uma operação cara só pode ser repetida depois de um intervalo.',
    mistakes: [
      { code: 'cast("golpe")', why: 'cast() espera uma habilidade, como Skill.PowerStrike.' },
      { code: 'cast()', why: 'cast() espera 1 argumento, mas recebeu 0.' },
      { code: 'get_cooldown(5)', why: 'get_cooldown() espera uma habilidade, como Skill.PowerStrike.' },
    ],
    relations: ['mana_sense', 'training_field', 'skill_magic', 'skill_support'],
    exercise: 'Use Guarda sempre que ela estiver pronta e a vida estiver abaixo de 60.',
  },
  {
    id: 'skill_magic',
    title: 'Habilidades mágicas e resistências',
    what: [
      'Corte Arcano, Impacto de Fogo, Golpe Congelante e Descarga Elétrica escalam com a magia, não com o ataque. O dano passa pela resistência do inimigo ao tipo: um inimigo com 75% de resistência elétrica quase ignora a Descarga.',
      'Impacto de Fogo ainda queima o inimigo (dano periódico) e Golpe Congelante o deixa lento. Escolher a habilidade certa para cada inimigo é o ganho de eficiência.',
    ],
    why: 'Dados antes de decisões: ler a resistência e só então escolher a ação.',
    syntax: 'cast(Skill.FireBurst)\ncast(Skill.Shock)',
    params: 'habilidade: Skill.*',
    returns: 'bool',
    example:
      'if enemy_nearby():\n    if get_enemy_resistance(DamageType.Fire) < 0.3:\n        cast(Skill.FireBurst)',
    inGame:
      'O Elemental de Energia resiste a raio (75%) e é frágil ao gelo; o de Cristal resiste a arcano. Cada habilidade custa 10 de mana, e o aventureiro começa com 30.',
    realWorld: 'Seleção de estratégia por medição, como escolher um algoritmo conforme o tipo de entrada.',
    mistakes: [{ code: 'cast(Skill.Inexistente)', why: 'Skill.Inexistente não existe.' }],
    relations: ['skill_basics', 'enemy_analysis'],
    exercise: 'Escolha entre fogo e gelo pela menor resistência do inimigo.',
  },
  {
    id: 'skill_support',
    title: 'Habilidades de apoio: Cura, Fúria e Barreira',
    what: [
      'Cura recupera 30 de vida (falha se a vida já estiver cheia). Fúria soma 8 de ataque por 300 ticks. Barreira Arcana absorve 25 pontos de dano por 400 ticks. Reusar um efeito ativo renova a duração, mas nunca o soma duas vezes.',
      'Os três gastam mana, que regenera devagar: um algoritmo sustentável cura só quando precisa.',
    ],
    why: 'Condições de segurança: agir antes de o recurso crítico (vida) acabar, não depois.',
    syntax: 'cast(Skill.Heal)\ncast(Skill.Fury)\ncast(Skill.ArcaneBarrier)',
    params: 'habilidade: Skill.*',
    returns: 'bool',
    example: 'if get_health() < 40:\n    if can_cast(Skill.Heal):\n        cast(Skill.Heal)',
    inGame:
      'Curar com a vida cheia falha e não gasta mana. A Barreira some quando os pontos acabam, antes do prazo.',
    realWorld: 'Circuit breakers e margens de segurança: agir quando o limite se aproxima.',
    mistakes: [{ code: 'cast(Skill.Heal, 1)', why: 'cast() espera 1 argumento, mas recebeu 2.' }],
    relations: ['skill_basics', 'rest'],
    exercise: 'Escreva um laço que cura quando a vida cai abaixo de 40% do máximo.',
  },
  {
    id: 'effect_sense',
    title: 'Efeitos: has_effect() e get_effect_duration()',
    what: [
      'has_effect(Effect.Guard) diz se um efeito está ativo; get_effect_duration() diz quantos ticks restam. Há efeitos seus (Guard, Fury, Barrier, Regeneration, DefenseUp, StrengthUp) e do inimigo (Burning, Slow, Vulnerable).',
      'Reaplicar renova a duração, sem empilhar. Verificar antes evita gastar mana à toa.',
    ],
    why: 'Consultar estado antes de agir evita trabalho repetido (idempotência).',
    syntax: 'has_effect(Effect.Burning)\nget_effect_duration(Effect.Fury)',
    params: 'efeito: Effect.*',
    returns: 'bool / int',
    example: 'if has_effect(Effect.Guard):\n    attack()',
    inGame:
      'Efeitos do inimigo somem quando ele morre ou você sai do treino. Uma derrota apaga todos os efeitos.',
    realWorld: 'Flags de estado e TTL (tempo de vida) em caches.',
    mistakes: [
      { code: 'has_effect(Skill.Heal)', why: 'has_effect() espera um efeito, como Effect.Burning.' },
    ],
    relations: ['skill_basics', 'stat_sense'],
    exercise: 'Só lance Fúria se ela não estiver ativa.',
  },
  {
    id: 'crafting',
    title: 'Fabricação: craft() e get_recipe_cost()',
    what: [
      'craft(Recipe.StoneHelm) transforma materiais em uma peça nova. Antes de pagar, can_craft() diz se vai dar certo e get_recipe_cost(receita, recurso) mostra o preço de cada material.',
      'A fabricação é atômica: ou paga tudo e entrega a peça, ou não gasta nada. Cada peça fabricada é única, com seu próprio id (veja get_items()).',
    ],
    why: 'Verificar pré-condições antes de uma operação cara evita erros e desperdício.',
    syntax:
      'craft(Recipe.StoneHelm)\ncan_craft(Recipe.StoneHelm, 1)\nget_recipe_cost(Recipe.StoneHelm, Resource.Gelatin)',
    params: 'receita: Recipe.*; quantidade opcional',
    returns: 'bool / bool / int',
    example: 'if can_craft(Recipe.StoneHelm):\n    craft(Recipe.StoneHelm)',
    inGame:
      'Fabricar não é possível durante o treino. Equipamentos são só fabricados, nunca comprados: planeje a coleta de ossos, cristais e núcleos.',
    realWorld: 'Transações atômicas em bancos de dados: tudo ou nada.',
    mistakes: [
      { code: 'craft("elmo")', why: 'craft() espera uma receita, como Recipe.BoneSword.' },
      { code: 'craft(Recipe.StoneHelm, "a")', why: 'craft() espera a quantidade como inteiro.' },
      {
        code: 'get_recipe_cost(Recipe.StoneHelm)',
        why: 'get_recipe_cost() espera 2 argumentos, mas recebeu 1.',
      },
    ],
    relations: ['equipment', 'alchemy', 'gear_upgrade'],
    exercise: 'Fabrique o elmo só se sobrar gelatina suficiente para uma poção depois.',
  },
  {
    id: 'alchemy',
    title: 'Alquimia: poções e elixires',
    what: [
      'Poções e elixires são receitas (Recipe.MinorHealthPotion…) que viram unidades na mochila. get_item_count(Item.X) conta; can_use_item() verifica; use_item() consome uma.',
      'Todas compartilham uma recarga de 100 ticks e nunca curam acima do máximo (usar com a vida cheia falha e não consome). O jogo nunca usa uma poção sozinho: só quando o seu código mandar.',
    ],
    why: 'Um recurso de emergência só vale se a regra que o dispara estiver bem escrita: o limite certo, no momento certo.',
    syntax:
      'get_item_count(Item.MinorHealthPotion)\ncan_use_item(Item.MinorHealthPotion)\nuse_item(Item.MinorHealthPotion)',
    params: 'item: Item.*',
    returns: 'int / bool / bool',
    example:
      'if get_health() < 40:\n    if can_use_item(Item.MinorHealthPotion):\n        use_item(Item.MinorHealthPotion)',
    inGame:
      'Poção de vida cura 40 (menor) ou 100 (superior). Elixires dão +6 de defesa ou ataque por 600 ticks.',
    realWorld: 'Alertas com limiar: agir quando uma métrica cruza um valor crítico.',
    mistakes: [
      { code: 'use_item(Item.Banana)', why: 'Item.Banana não existe.' },
      { code: 'use_item(1)', why: 'use_item() espera um item, como Item.MinorHealthPotion.' },
      { code: 'get_item_count()', why: 'get_item_count() espera 1 argumento, mas recebeu 0.' },
    ],
    relations: ['crafting', 'mana_sense'],
    exercise: 'Escreva um laço que usa poção de mana só se a mana cair abaixo de 10.',
  },
  {
    id: 'gear_upgrade',
    title: 'Aprimoramento: upgrade_item()',
    what: [
      'upgrade_item(id) sobe a peça de +0 até +5. Cada nível custa mais materiais que o anterior e dá +12% em cada atributo da peça (arredondado para cima). get_item_level(id) mostra o nível atual.',
      'Não há chance de falha: o custo é o único risco. Decidir qual peça merece o investimento é parte do algoritmo.',
    ],
    why: 'Retornos decrescentes: o custo cresce mais rápido que o ganho, então há um ponto em que parar.',
    syntax: 'upgrade_item(item_id)\nget_item_level(item_id)',
    params: 'item_id: inteiro',
    returns: 'bool / int ou None',
    example: 'items = get_items(Slot.Weapon)\nupgrade_item(items[0])',
    inGame: 'Se faltar material, upgrade_item() falha em 1 tick sem gastar nada.',
    realWorld: 'Otimização com orçamento: onde o próximo recurso rende mais?',
    mistakes: [
      {
        code: 'upgrade_item("espada")',
        why: 'upgrade_item() espera o id (inteiro) de uma peça, como os de get_items().',
      },
      { code: 'get_item_level(1, 2)', why: 'get_item_level() espera 1 argumento, mas recebeu 2.' },
    ],
    relations: ['crafting', 'item_sense', 'enchanting'],
    exercise: 'Aprimore a arma até +2 só se tiver mais de 100 de gelatina.',
  },
  {
    id: 'recycling',
    title: 'Reciclagem: recycle_item()',
    what: [
      'recycle_item(id) desmonta uma peça fora de uso e devolve metade do custo de fabricação (e 30% do que foi gasto em melhorias). A instância deixa de existir. Peças equipadas são protegidas.',
      'Reciclar sempre perde material: não existe ciclo de lucro. Serve para trocar uma peça obsoleta por recursos.',
    ],
    why: 'Liberar recursos presos em algo que você não usa mais, sabendo que há perda.',
    syntax: 'recycle_item(item_id)',
    params: 'item_id: inteiro',
    returns: 'bool',
    example: 'items = get_items(Slot.Helm)\nif len(items) > 1:\n    recycle_item(items[1])',
    inGame: 'A peça inicial não tem receita: reciclá-la devolve nada.',
    realWorld: 'Coleta de lixo: liberar memória de objetos que ninguém mais referencia.',
    mistakes: [
      {
        code: 'recycle_item("a")',
        why: 'recycle_item() espera o id (inteiro) de uma peça, como os de get_items().',
      },
    ],
    relations: ['crafting', 'item_sense'],
    exercise: 'Recicle todas as peças de elmo menos a equipada.',
  },
  {
    id: 'enchanting',
    title: 'Encantamentos: enchant()',
    what: [
      'enchant(id, Enchant.Power) adiciona um encantamento permanente à peça, pagando runas e essência corrompida. Cada peça aceita no máximo 2, sem repetir. Poder dá ataque e magia; Proteção, resistências; Regeneração, vida e mana; Foco, menos mana nas habilidades; Dínamo, menos energia.',
      'Encantar uma peça equipada muda seus atributos na hora.',
    ],
    why: 'Combinar poucas opções com limites cria decisões reais sem explosão de casos.',
    syntax: 'enchant(item_id, Enchant.Power)',
    params: 'item_id: inteiro; encantamento: Enchant.*',
    returns: 'bool',
    example: 'enchant(get_equipped(Slot.Weapon), Enchant.Power)',
    inGame: 'Sem runas ou essência, falha em 1 tick. Reciclar a peça não devolve o custo do encantamento.',
    realWorld: 'Configuração com limites: poucas opções por componente.',
    mistakes: [
      { code: 'enchant(1)', why: 'enchant() espera 2 argumentos, mas recebeu 1.' },
      { code: 'enchant(1, Enchant.Magia)', why: 'Enchant.Magia não existe.' },
    ],
    relations: ['gear_upgrade', 'rune'],
    exercise: 'Escolha o encantamento pela resistência do inimigo do dia.',
  },
];
