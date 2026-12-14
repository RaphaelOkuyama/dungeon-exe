import type { Lesson } from './lessons';

/** Implementação 06: combate espacial, inteligência dos monstros e chefes. */
export const LESSONS_06: Lesson[] = [
  {
    id: 'encounters',
    title: 'Encontros: enter_encounter() e get_encounter_state()',
    what: [
      'Um encontro é uma arena pequena, com paredes, onde vários inimigos agem sozinhos. Dentro dela o aventureiro anda sem dar a volta no mapa: bordas bloqueiam o movimento.',
      'enter_encounter(Encounter.Skirmish) entra; leave_encounter() sai sem prêmio nem derrota; get_encounter_state() diz se o encontro está ativo. Enquanto durar, produção, fabricação e treino ficam bloqueados.',
      'A primeira vitória em cada encontro paga uma recompensa única. Repetir serve para praticar e bater recordes.',
    ],
    why: 'Combate real não é uma fila de golpes: há posição, distância e tempo. Um encontro é um problema de estado compartilhado que seu código precisa ler e reagir.',
    syntax: 'enter_encounter(Encounter.Skirmish)\nleave_encounter()\nget_encounter_state()',
    params: 'encontro: Encounter.*',
    returns: 'bool / bool / EncounterState',
    example:
      'if get_encounter_state() == EncounterState.NotStarted:\n    enter_encounter(Encounter.Skirmish)\nleave_encounter()',
    inGame:
      'Comece pela Escaramuça (arena 5×5, três slimes). Se a vida cair muito, leave_encounter() é sempre uma saída segura.',
    realWorld: 'Máquinas de estado e ciclos de vida: iniciar, observar, reagir e encerrar uma sessão.',
    mistakes: [
      { code: 'enter_encounter(1)', why: 'enter_encounter() espera um encontro, como Encounter.Skirmish.' },
      { code: 'leave_encounter(1)', why: 'leave_encounter() não recebe argumentos.' },
    ],
    relations: ['training_field', 'target_sense'],
    exercise: 'Entre na Escaramuça, ataque até não haver mais ninguém ao lado e saia com leave_encounter().',
  },
  {
    id: 'target_sense',
    title: 'Alvos: get_enemies() e attack(id)',
    what: [
      'Cada inimigo do encontro tem um id inteiro estável. get_enemies() devolve a lista dos vivos em ordem crescente.',
      'attack(id) e cast(habilidade, id) escolhem o alvo. Sem id, o ataque vai para o mais próximo. Um id que não existe (ou está longe demais) apenas falha.',
      'get_enemy_health(id), get_enemy_max_health(id), get_enemy_type(id) e get_enemy_attack(id) consultam um alvo específico.',
    ],
    why: 'Escolher o alvo certo é a decisão central do combate em grupo. Listas de ids são o jeito natural de percorrer vários objetos.',
    syntax: 'get_enemies()\nattack(id)\nget_enemy_health(id)',
    params: 'id: inteiro de get_enemies()',
    returns: 'lista / bool / int ou None',
    example:
      'best = -1\nbest_hp = 999999\nfor e in get_enemies():\n    hp = get_enemy_health(e)\n    if hp < best_hp:\n        best = e\n        best_hp = hp\nif best >= 0:\n    attack(best)',
    inGame:
      'Acabar primeiro com o inimigo de menos vida reduz o dano que você recebe. Arqueiros e vampiros costumam valer mais a pena como primeiro alvo.',
    realWorld: 'Filas de prioridade: processar primeiro o item mais urgente de uma lista.',
    mistakes: [
      { code: 'get_enemies(1)', why: 'get_enemies() não recebe argumentos.' },
      { code: 'get_enemy_health(1, 2)', why: 'get_enemy_health() recebe no máximo um id.' },
    ],
    relations: ['encounters', 'lists'],
    exercise: 'Escolha o inimigo com mais vida em vez do com menos vida.',
  },
  {
    id: 'position_sense',
    title: 'Posição inimiga: get_enemy_position() e get_enemy_distance()',
    what: [
      'get_enemy_position(id) devolve a tupla (x, y). get_enemy_distance(id) devolve a distância de Manhattan: |dx| + |dy|, sem diagonais.',
      'Golpes corpo a corpo só alcançam distância 1; magias, até 4. A sua própria posição continua em get_position().',
    ],
    why: 'Distância e direção transformam "onde está?" em decisões: aproximar, manter distância ou fugir.',
    syntax: 'get_enemy_position(id)\nget_enemy_distance(id)',
    params: 'id: inteiro de get_enemies()',
    returns: 'tupla (x, y) / int',
    example:
      'for e in get_enemies():\n    x, y = get_enemy_position(e)\n    d = get_enemy_distance(e)\n    if d <= 1:\n        attack(e)',
    inGame:
      'Compare a posição do inimigo com a sua para escolher a direção de move(). Lembre-se: aqui as paredes são sólidas.',
    realWorld: 'Distância de Manhattan aparece em mapas de cidades, grades de jogos e busca de caminhos.',
    mistakes: [
      { code: 'get_enemy_distance()', why: 'get_enemy_distance() precisa do id do inimigo.' },
      { code: 'get_enemy_position(1, 2)', why: 'get_enemy_position() recebe apenas um id.' },
    ],
    relations: ['target_sense', 'pos_sense'],
    exercise: 'Escreva uma função que devolva o id do inimigo mais próximo.',
  },
  {
    id: 'dodge',
    title: 'Esquiva: dodge(direção)',
    what: [
      'dodge(East) desloca até 2 células, parando antes de paredes ou ocupantes, e protege por 40 ticks: ataques que acertariam nesse intervalo são evitados.',
      'Tem recarga de 120 ticks (guardada no save). Falha em 1 tick se estiver em recarga, fora de encontros ou sem lugar para ir.',
    ],
    why: 'Evitar dano custa menos recursos do que curar. Mas a esquiva é escassa: usá-la na hora certa é a habilidade.',
    syntax: 'dodge(direção)',
    params: 'direção: North, South, East ou West',
    returns: 'bool',
    example: 'dodge(East)',
    inGame:
      'Esquive depois que o golpe for anunciado e antes do impacto. Se esquivar cedo demais, a recarga pode faltar quando mais precisar.',
    realWorld: 'Limites de taxa e recargas: uma capacidade que não pode ser usada o tempo todo.',
    mistakes: [
      { code: 'dodge()', why: 'dodge() precisa de uma direção.' },
      { code: 'dodge(East, 2)', why: 'dodge() recebe só uma direção.' },
    ],
    relations: ['movement', 'encounters'],
    exercise: 'Esquive apenas quando houver um ataque anunciado que atinja a sua célula.',
  },
  {
    id: 'charge',
    title: 'Investida: cast(Skill.Charge, id)',
    what: [
      'Investida avança em linha reta (2 a 3 células) até ficar ao lado do alvo e o golpeia com 150% do ataque.',
      'Exige alvo alinhado na linha ou coluna, caminho livre e mana. Recarga de 300 ticks. can_cast(Skill.Charge, id) diz se vale tentar.',
    ],
    why: 'Fecha distância e causa dano numa única ação. Combina posição, sensores e recursos em uma condição.',
    syntax: 'cast(Skill.Charge, id)\ncan_cast(Skill.Charge, id)',
    params: 'id: inteiro de get_enemies()',
    returns: 'bool',
    example: 'for e in get_enemies():\n    if can_cast(Skill.Charge, e):\n        cast(Skill.Charge, e)',
    inGame:
      'Boa para alcançar arqueiros e magos que ficam longe. Se a linha estiver bloqueada, mova-se primeiro.',
    realWorld: 'Pré-condições: verificar se uma operação é possível antes de tentar e falhar.',
    mistakes: [
      { code: 'cast(Skill.Charge, 1, 2)', why: 'cast() recebe a habilidade e, opcionalmente, um id.' },
      {
        code: 'cast(Skill.Charge, East)',
        why: 'o segundo argumento é o id (inteiro) do inimigo, não uma direção.',
      },
    ],
    relations: ['skill_basics', 'dodge', 'position_sense'],
    exercise: 'Use Investida apenas em alvos a pelo menos 2 células.',
  },
  {
    id: 'behavior_sense',
    title: 'Comportamento: get_enemy_behavior()',
    what: [
      'Cada monstro tem um estado: Idle, Patrolling, Alert, Chasing, Attacking, Telegraphing, Recovering, Defending, Retreating, Casting, Summoning, Stunned ou Defeated.',
      'Eles decidem a intervalos fixos, não a cada instrução do seu código. Telegraphing significa "golpe anunciado"; Recovering, "acabou de golpear: é a sua janela".',
    ],
    why: 'Prever o outro lado a partir do estado visível é a base de qualquer IA, teste de protocolo e depuração de sistemas.',
    syntax: 'get_enemy_behavior(id)',
    params: 'id: inteiro de get_enemies()',
    returns: 'Behavior ou None',
    example:
      'for e in get_enemies():\n    if get_enemy_behavior(e) == Behavior.Recovering:\n        attack(e)',
    inGame: 'Ataque quem está em Recovering (não pode reagir) e afaste-se de quem está em Telegraphing.',
    realWorld: 'Máquinas de estado finitas modelam semáforos, protocolos de rede e fluxos de pedidos.',
    mistakes: [
      { code: 'get_enemy_behavior()', why: 'get_enemy_behavior() precisa do id do inimigo.' },
      { code: 'x = get_enemy_behavior(1, 2)', why: 'get_enemy_behavior() recebe só um id.' },
    ],
    relations: ['target_sense', 'threat_sense'],
    exercise: 'Conte quantos inimigos estão em Chasing.',
  },
  {
    id: 'threat_sense',
    title: 'Ameaças: get_incoming_attacks()',
    what: [
      'Todo golpe forte é anunciado antes de acontecer (50 a 240 ticks). get_incoming_attacks() lista os ids; get_attack_cells(a) dá as células atingidas; get_attack_impact_tick(a) dá o tick do impacto.',
      'Comparar o tick do impacto com get_tick() diz quanto tempo você tem. Mover custa 20 ticks e um sensor, 1: sempre dá para reagir a golpes longos.',
    ],
    why: 'Planejar com prazos é o que separa um script que reage de um que sobrevive: calcule o custo da resposta antes de se comprometer.',
    syntax: 'get_incoming_attacks()\nget_attack_cells(a)\nget_attack_impact_tick(a)',
    params: 'a: id de get_incoming_attacks()',
    returns: 'lista / lista de tuplas / int',
    example:
      'for a in get_incoming_attacks():\n    cells = get_attack_cells(a)\n    when = get_attack_impact_tick(a)',
    inGame: 'Saia da área anunciada ou esquive. Ficar parado dentro dela é o erro mais comum e mais caro.',
    realWorld: 'Deadlines e SLAs: saber o prazo e o custo da resposta antes de decidir.',
    mistakes: [
      { code: 'get_attack_cells()', why: 'get_attack_cells() precisa do id de um ataque.' },
      { code: 'get_incoming_attacks(1)', why: 'get_incoming_attacks() não recebe argumentos.' },
    ],
    relations: ['encounters', 'tuples', 'dodge'],
    exercise:
      'Depois de aprender get_position() e operadores, verifique se alguma célula anunciada coincide com a sua posição e esquive.',
  },
  {
    id: 'weakness_sense',
    title: 'Vulnerabilidades por alvo: get_enemy_resistance(tipo, id)',
    what: [
      'Com Análise de vulnerabilidades você consulta a resistência de um alvo específico: get_enemy_resistance(DamageType.Fire, id). Negativa significa que ele sofre mais dano.',
      'Algumas criaturas mudam: o Camaleão Arcano troca de forma; o Espelho Sombrio se adapta ao que você mais usa; o Imperador fica exposto em certos momentos.',
    ],
    why: 'Medir antes de agir. Reexaminar a cada decisão evita agir com informação velha.',
    syntax: 'get_enemy_resistance(DamageType.Fire, id)',
    params: 'tipo: DamageType.*; id: inteiro de get_enemies()',
    returns: 'float ou None',
    example: 'for e in get_enemies():\n    r = get_enemy_resistance(DamageType.Fire, e)',
    inGame: 'Troque de tipo de dano quando a resistência do alvo mudar.',
    realWorld: 'Monitoramento contínuo: métricas mudam e uma decisão boa hoje pode ser ruim amanhã.',
    mistakes: [
      {
        code: 'get_enemy_resistance(1)',
        why: 'o primeiro argumento é um tipo de dano, como DamageType.Fire.',
      },
      { code: 'get_enemy_resistance(DamageType.Fire, 1, 2)', why: 'recebe um tipo e, no máximo, um id.' },
    ],
    relations: ['target_sense', 'enemy_analysis'],
    exercise: 'Descubra qual tipo de dano mais fere o Camaleão Arcano a cada momento.',
  },
  {
    id: 'combat_memory',
    title: 'Memória de combate: get_recent_actions() e get_damage_taken()',
    what: [
      'get_recent_actions() lista suas últimas 8 ações no encontro ("attack", "move", "dodge", "item" ou o id de uma habilidade). get_damage_taken() soma o dano sofrido.',
      'O Espelho Sombrio lê só essa mesma lista. Se você repetir um padrão, ele se adapta; variar o suficiente o faz esquecer.',
    ],
    why: 'Quem registra o próprio histórico pode medir o próprio desempenho e percebe quando está previsível.',
    syntax: 'get_recent_actions()\nget_damage_taken()',
    params: 'nenhum',
    returns: 'lista de str / int',
    example: 'recent = get_recent_actions()\ntaken = get_damage_taken()',
    inGame: 'Alterne ataque físico e magia para impedir que o Espelho Sombrio se adapte.',
    realWorld: 'Logs e telemetria: o histórico recente explica o estado atual.',
    mistakes: [
      { code: 'get_recent_actions(1)', why: 'get_recent_actions() não recebe argumentos.' },
      { code: 'get_damage_taken(1)', why: 'get_damage_taken() não recebe argumentos.' },
    ],
    relations: ['behavior_sense', 'lists'],
    exercise: 'Conte quantas das últimas ações foram "attack".',
  },
  {
    id: 'boss_sense',
    title: 'Chefes: get_boss_phase(), get_boss_health(), get_boss_parts()',
    what: [
      'Chefes têm três fases. Entre uma e outra há uma transição de 60 ticks em que ele não sofre dano. get_boss_phase() informa a fase; get_boss_health() a vida; get_boss_parts() os ids das partes atacáveis (as cabeças da Hidra).',
      'O Rei dos Slimes, o Imperador Esqueleto e a Hidra Ancestral exigem esta análise. Cada um libera uma receita lendária na primeira vitória.',
    ],
    why: 'Um chefe é um problema com fases: o que funcionava antes deixa de funcionar. Seu código precisa detectar a mudança e trocar de estratégia.',
    syntax: 'get_boss_phase()\nget_boss_health()\nget_boss_parts()',
    params: 'nenhum',
    returns: 'int ou None / int ou None / lista',
    example: 'phase = get_boss_phase()\nhp = get_boss_health()\nparts = get_boss_parts()',
    inGame:
      'Prepare-se antes da transição: cure-se, reabasteça a mana e use a imunidade da transição para se reposicionar.',
    realWorld: 'Estágios de pipelines e migrações: cada fase tem regras e riscos próprios.',
    mistakes: [
      { code: 'get_boss_phase(1)', why: 'get_boss_phase() não recebe argumentos.' },
      { code: 'get_boss_parts(1)', why: 'get_boss_parts() não recebe argumentos.' },
    ],
    relations: ['threat_sense', 'behavior_sense', 'target_sense'],
    exercise: 'Mude de estratégia assim que get_boss_phase() passar de 1.',
  },
  {
    id: 'antidote',
    title: 'Antídoto: Item.Antidote',
    what: [
      'A Aranha Venenosa aplica Effect.Poisoned: dano periódico que ignora a defesa por cerca de 500 ticks. Item.Antidote remove o veneno.',
      'Fabrique com craft(Recipe.Antidote). Use com use_item(Item.Antidote) quando has_effect(Effect.Poisoned) for verdadeiro. O antídoto só pode ser usado quando há veneno.',
    ],
    why: 'Aprender a reagir a um estado negativo específico em vez de gastar recursos às cegas.',
    syntax: 'craft(Recipe.Antidote)\nuse_item(Item.Antidote)\nhas_effect(Effect.Poisoned)',
    params: 'nenhum extra',
    returns: 'bool',
    example: 'if has_effect(Effect.Poisoned):\n    use_item(Item.Antidote)',
    inGame: 'Leve alguns antídotos antes de enfrentar a Aranha. Eles também curam o veneno no treino.',
    realWorld: 'Tratamento de erros específicos: aplicar a correção certa para o tipo certo de falha.',
    mistakes: [
      { code: 'use_item(Item.Antidote, 2)', why: 'use_item() recebe só um item.' },
      { code: 'use_item(Effect.Poisoned)', why: 'use_item() espera um item, como Item.Antidote.' },
    ],
    relations: ['crafting', 'effect_sense'],
    exercise: 'Fabrique 3 antídotos e use um apenas quando houver veneno.',
  },
];
