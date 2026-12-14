import type { JavaScriptPage } from './lessonsJavaScript';

/**
 * Apresentação JavaScript das tecnologias de jogo. O conceito, o uso no jogo e as relações vêm da página
 * compartilhada do mesmo id; aqui ficam só sintaxe, tipos, exemplos e erros em JavaScript, cada um
 * executado pelo teste com o fecho de pré-requisitos da tecnologia.
 */
export const JAVASCRIPT_GAMEPLAY_PAGES: readonly JavaScriptPage[] = [
  {
    id: 'arcane_academy',
    syntax: 'Na Academia, abra Contratos e escolha Executar caso público.',
    returns: 'Veredito e métricas da execução.',
    example: 'attack();\ncollect();',
    mistakes: [{ code: 'attack(1, 2);', why: 'attack() não aceita dois argumentos.' }],
    exercise: 'Abra o contrato Dobrar a carga e devolva o dobro com return.',
  },
  {
    id: 'arena2',
    syntax: 'move(East);  move(North);  move(West);  move(South);',
    returns: '—',
    example:
      'while (true) {\n  attack();\n  collect();\n  move(East);\n  attack();\n  collect();\n  move(North);\n  attack();\n  collect();\n  move(West);\n  attack();\n  collect();\n  move(South);\n}',
    mistakes: [
      { code: 'move(Up);', why: 'Up não existe; use North, South, East ou West (ReferenceError).' },
      { code: 'move(North, East);', why: 'move() recebe uma direção por vez.' },
    ],
    exercise: 'Visite as 4 células em outra ordem.',
  },
  {
    id: 'pos_sense',
    what: [
      'get_position() devolve um array novo [x, y]. get_pos_x() e get_pos_y() devolvem cada coordenada; get_width() e get_height(), o tamanho da arena.',
      'A origem é [0, 0], East é +x e North é +y. As bordas são circulares. Cada sensor custa 1 tick.',
    ],
    syntax: 'get_position();  get_pos_x();  get_pos_y();  get_width();  get_height();',
    returns: 'array [x, y] / number',
    example: 'while (get_pos_x() < 1) {\n  attack();\n  collect();\n  move(East);\n}',
    mistakes: [
      { code: 'get_pos_x(1);', why: 'Os sensores não recebem argumentos.' },
      {
        code: 'while (get_pos_x < 1) move(East);',
        why: 'Sem parênteses é a função, não a posição: o laço nunca anda.',
      },
    ],
    exercise: 'Ande para o leste até chegar na última coluna.',
  },
  {
    id: 'arena3',
    what: [
      'A arena tem 9 células. Um laço dentro de outro percorre a grade: o de fora anda nas linhas e o de dentro, nas colunas.',
      'for...of também percorre textos, um caractere por volta: "abc" dá três voltas. Contar com i++ exige aritmética e comparação, aprendidas depois.',
    ],
    syntax: 'for (const y of "abc") {\n  for (const x of "abc") {\n    ...\n  }\n}',
    returns: '—',
    example:
      'for (const y of "abc") {\n  for (const x of "abc") {\n    attack();\n    collect();\n    move(East);\n  }\n  move(North);\n}',
    mistakes: [{ code: 'for (const x of "abc") move(East, North);', why: 'move() recebe uma direção só.' }],
    exercise: 'Faça a patrulha atacando só se enemy_nearby().',
  },
  {
    id: 'arena4',
    syntax: 'for (let y = 0; y < get_height(); y++) { ... }',
    returns: '—',
    example:
      'for (const y of "abcd") {\n  for (const x of "abcd") {\n    attack();\n    collect();\n    move(East);\n  }\n  move(North);\n}',
    mistakes: [{ code: 'move(Norte);', why: 'O nome da direção é North (ReferenceError).' }],
    exercise: 'Escreva a patrulha sem nenhum 4 no código.',
  },
  {
    id: 'arena5',
    syntax: 'for (let y = 0; y < get_height(); y++) { ... }',
    returns: '—',
    example:
      'for (const y of "abcde") {\n  for (const x of "abcde") {\n    attack();\n    collect();\n    move(East);\n  }\n  move(North);\n}',
    mistakes: [{ code: 'move(East;', why: 'Falta fechar o parêntese (SyntaxError).' }],
    exercise: 'Meça quantas moedas por minuto sua patrulha rende e tente melhorar.',
  },
  {
    id: 'arena8',
    syntax: 'for (let y = 0; y < get_height(); y++) { ... }',
    returns: '—',
    example:
      'for (const y of "abcdefgh") {\n  for (const x of "abcdefgh") {\n    attack();\n    collect();\n    move(East);\n  }\n  move(North);\n}',
    mistakes: [{ code: 'move(East West);', why: 'Argumentos são separados por vírgula (SyntaxError).' }],
    exercise: 'Patrulhe a arena inteira sem nenhum 8 escrito.',
  },
  {
    id: 'resource_sense',
    syntax: 'get_gold();  get_resource(Resource.Gelatin);  get_level();  get_experience();',
    returns: 'number',
    example: 'while (get_gold() < 10) {\n  attack();\n  collect();\n}',
    mistakes: [
      { code: 'get_resource(5);', why: 'get_resource() espera uma constante, como Resource.Gelatin.' },
      { code: 'get_resource(Resource.Ouro);', why: 'Resource.Ouro não existe.' },
    ],
    exercise: 'Pare o laço assim que tiver 5 gelatinas.',
  },
  {
    id: 'time_sense',
    what: [
      'get_tick() devolve o relógio simulado em ticks (100 ticks = 1 segundo). Ele não depende da velocidade da animação.',
      'wait(n) espera n ticks (de 1 a 1000) e devolve undefined.',
    ],
    syntax: 'get_tick();\nwait(n);',
    returns: 'number / undefined',
    example: 'while (true) {\n  attack();\n  wait(40);\n  collect();\n}',
    mistakes: [
      { code: 'wait(0);', why: 'wait() aceita de 1 a 1000 ticks por chamada.' },
      { code: 'wait("a");', why: 'wait() espera um número inteiro; o texto não é convertido.' },
    ],
    exercise: 'Ajuste o wait até nunca atacar o vazio na célula inicial.',
  },
  {
    id: 'swift1',
    syntax: '—',
    returns: '—',
    example: 'while (true) {\n  attack();\n  collect();\n}',
    mistakes: [{ code: 'attack(fast);', why: 'fast não está declarado (ReferenceError).' }],
    exercise: 'Compare as moedas por minuto antes e depois da melhoria.',
  },
  {
    id: 'swift2',
    syntax: '—',
    returns: '—',
    example: 'while (true) {\n  attack();\n  collect();\n}',
    mistakes: [{ code: 'collect(1);', why: 'collect() não recebe argumentos.' }],
    exercise: 'Calcule quanto dura uma volta de attack() e collect() agora.',
  },
  {
    id: 'tile_clear',
    syntax: 'clear_tile();',
    returns: 'boolean',
    example: 'clear_tile(); // abre espaço para invocar\nclear_tile(); // devolve a célula aos slimes',
    mistakes: [{ code: 'clear_tile(1);', why: 'clear_tile() não recebe argumentos.' }],
    exercise: 'Limpe uma célula, espere e limpe de novo. O que aconteceu com o slime?',
  },
  {
    id: 'summon_basic',
    what: [
      'summon(criatura) invoca uma criatura na célula atual. O argumento é uma constante como Enemy.Skeleton.',
      'can_summon(criatura) responde true ou false sem gastar materiais. Se a invocação não for possível, summon() devolve false e custa 1 tick; se for, devolve true e leva 150 ticks.',
    ],
    syntax: 'summon(Enemy.Skeleton);\ncan_summon(Enemy.Skeleton);',
    returns: 'boolean',
    example: 'clear_tile();\nif (can_summon(Enemy.Skeleton)) {\n  summon(Enemy.Skeleton);\n}',
    mistakes: [
      { code: 'summon(Skeleton);', why: 'Skeleton sozinho não existe; a constante é Enemy.Skeleton.' },
      { code: 'summon(1);', why: 'O argumento tem de ser uma criatura, como Enemy.Skeleton.' },
    ],
    exercise: 'Chame can_summon() antes de summon() num laço. O que muda quando faltam materiais?',
  },
  {
    id: 'skeleton',
    syntax: 'summon(Enemy.Skeleton);',
    returns: 'boolean',
    example:
      'clear_tile();\nwhile (true) {\n  if (can_summon(Enemy.Skeleton)) summon(Enemy.Skeleton);\n  if (can_attack()) attack();\n  if (can_collect()) collect();\n}',
    mistakes: [
      { code: 'summon(Enemy.Skelton);', why: 'Enemy.Skelton não existe. Confira a grafia: Enemy.Skeleton.' },
      { code: 'summon(Enemy.Skeleton, 2);', why: 'summon() recebe uma única criatura.' },
    ],
    exercise: 'Invoque dois esqueletos lado a lado e conte os golpes que cada um aguenta.',
  },
  {
    id: 'circle',
    syntax: 'prepare_circle();',
    returns: 'null',
    example: 'clear_tile();\nprepare_circle();',
    mistakes: [{ code: 'prepare_circle(1);', why: 'prepare_circle() não recebe argumentos.' }],
    exercise: 'Chame prepare_circle() duas vezes. Quanto tempo a segunda levou?',
  },
  {
    id: 'tile_sense',
    syntax: 'get_tile_type();',
    returns: 'Tile.Stone ou Tile.Circle',
    example: 'if (get_tile_type() === Tile.Stone) {\n  prepare_circle();\n}',
    mistakes: [
      {
        code: 'if (get_tile_type() === Stone) attack();',
        why: 'Stone sozinho não existe; a constante é Tile.Stone.',
      },
      { code: 'get_tile_type(1);', why: 'get_tile_type() não recebe argumentos fora das masmorras.' },
    ],
    exercise: 'Prepare círculos apenas onde get_tile_type() === Tile.Stone.',
  },
  {
    id: 'cost_sense',
    what: [
      'get_cost(criatura) devolve um Map novo do recurso para a quantidade, por exemplo Map { Resource.Gelatin => 2 }.',
      'As chaves são constantes, não textos; por isso é um Map, e você lê com cost.get(Resource.Gelatin). Uma chave ausente devolve undefined.',
    ],
    syntax: 'const cost = get_cost(Enemy.Skeleton);\ncost.get(Resource.Gelatin);',
    returns: 'Map de Resource para number',
    example:
      'const cost = get_cost(Enemy.Skeleton);\nconst need = cost.get(Resource.Gelatin);\nif (get_resource(Resource.Gelatin) >= need) {\n  clear_tile();\n}',
    mistakes: [
      {
        code: 'const cost = get_cost(Enemy.Skeleton);\ncost[Resource.Gelatin].toFixed();',
        why: 'Map não guarda itens como propriedades: cost[...] é undefined. Use cost.get().',
      },
      { code: 'get_cost();', why: 'get_cost() precisa de uma criatura.' },
    ],
    exercise: 'Some o custo de gelatina de quatro esqueletos usando get_cost().',
  },
  {
    id: 'crystal',
    syntax: 'summon(Enemy.CrystalElemental);',
    returns: 'boolean',
    example:
      'clear_tile();\nprepare_circle();\nif (can_summon(Enemy.CrystalElemental)) {\n  summon(Enemy.CrystalElemental);\n}',
    mistakes: [
      { code: 'summon(Enemy.Crystal);', why: 'Enemy.Crystal não existe. O nome é Enemy.CrystalElemental.' },
    ],
    exercise: 'Quantos esqueletos pagam um elemental? Que material sobra?',
  },
  {
    id: 'creature_state',
    syntax: 'get_enemy_state();',
    returns: 'EnemyState.Empty | Materializing | Ready | Failed | Defeated | FusionMember',
    example:
      'if (get_enemy_state() === EnemyState.Ready) {\n  attack();\n}\nif (get_enemy_state() === EnemyState.Failed) {\n  clear_tile();\n}',
    mistakes: [
      {
        code: 'if (get_enemy_state() === Ready) attack();',
        why: 'Ready sozinho não existe; a constante é EnemyState.Ready.',
      },
      { code: 'get_enemy_state(1);', why: 'get_enemy_state() não recebe argumentos.' },
    ],
    exercise: 'Espere até a criatura estar pronta e só então ataque.',
  },
  {
    id: 'golem',
    what: [
      'Golens custam 2 gelatinas e 1 cristal e exigem círculo. 15% das invocações saem defeituosas (EnemyState.Failed), decidido no instante da invocação.',
      'Quando um quadrado completo (2×2 até 6×6) de golens prontos existe e você ataca um deles, todos se fundem num Golem Colossal com recompensa única de n³ núcleos.',
    ],
    syntax: 'summon(Enemy.Golem);',
    returns: 'boolean',
    example:
      'for (const passo of "abcd") {\n  if (get_enemy_state() === EnemyState.Failed) clear_tile();\n  if (can_summon(Enemy.Golem)) summon(Enemy.Golem);\n  move(East);\n}',
    mistakes: [
      { code: 'summon(Enemy.Golem());', why: 'Enemy.Golem é uma constante, não uma função (TypeError).' },
      { code: 'for (const i of "ab") summon(Enemy.Golem', why: 'Falta fechar o parêntese (SyntaxError).' },
    ],
    exercise: 'Monte um quadrado 2×2. Quantos núcleos rende fundido?',
  },
  {
    id: 'fusion_sense',
    what: [
      'is_fused() responde true se o golem da célula atual faz parte de uma fusão. get_fusion_size() devolve o lado do quadrado (2, 3...) ou 0.',
    ],
    syntax: 'is_fused();\nget_fusion_size();',
    returns: 'boolean / number',
    example: 'if (is_fused()) {\n  const n = get_fusion_size();\n  attack();\n}',
    mistakes: [{ code: 'is_fused(East);', why: 'is_fused() não recebe argumentos.' }],
    exercise: 'Guarde o tamanho da fusão logo depois do primeiro ataque a um quadrado completo.',
  },
  {
    id: 'measure',
    what: [
      'measure() mede a intensidade de um Elemental de Energia ou o valor rúnico de um Guardião pronto na célula atual. Em qualquer outro caso devolve null.',
      'Cuidado: null < 5 é true em JavaScript, porque null vira 0 na comparação. Teste v !== null antes de comparar.',
    ],
    syntax: 'const valor = measure();',
    returns: 'number ou null',
    example: 'const v = measure();\nif (v !== null) {\n  attack();\n}',
    mistakes: [
      { code: 'measure(1, 2);', why: 'measure() recebe no máximo uma direção.' },
      {
        code: 'const v = measure();\nv.toFixed();',
        why: 'Sem criatura medida, v é null e não tem métodos (TypeError).',
      },
    ],
    exercise: 'Meça todas as células e guarde a maior intensidade.',
  },
  {
    id: 'measure_adjacent',
    what: [
      'Com Medição adjacente, measure(East) mede a criatura da célula vizinha sem andar até lá.',
      'A vizinhança é física: não atravessa a borda da arena. Sem vizinho ou criatura pronta, devolve null.',
    ],
    syntax: 'measure(North);',
    returns: 'number ou null',
    example: 'const a = measure();\nconst b = measure(East);\nif (a !== null) {\n  attack();\n}',
    mistakes: [
      { code: 'measure(Left);', why: 'Left não existe; as direções são North, South, East e West.' },
      { code: 'measure(East, West);', why: 'measure() recebe no máximo uma direção.' },
    ],
    exercise: 'Compare a célula atual com a vizinha a leste sem se mover.',
  },
  {
    id: 'energy',
    syntax: 'summon(Enemy.EnergyElemental);',
    returns: 'boolean',
    example:
      'let best = 0;\nfor (const celula of "abcdefghi") {\n  const v = measure();\n  if (v !== null) {\n    if (v > best) best = v;\n  }\n  move(East);\n}',
    mistakes: [
      { code: 'summon(Enemy.Energy);', why: 'Enemy.Energy não existe. O nome é Enemy.EnergyElemental.' },
    ],
    exercise: 'Invoque cinco elementais, meça todos e derrote o mais intenso primeiro.',
  },
  {
    id: 'swap',
    syntax: 'swap(East);',
    returns: 'null',
    example: 'if (measure() !== null) {\n  swap(East);\n}',
    mistakes: [
      { code: 'swap();', why: 'swap() precisa de uma direção, como swap(East).' },
      { code: 'swap(Up);', why: 'Up não existe.' },
    ],
    exercise: 'Coloque dois guardiões em ordem crescente usando measure() e swap().',
  },
  {
    id: 'rune',
    syntax: 'summon(Enemy.RuneGuardian);',
    returns: 'boolean',
    example:
      'const a = measure();\nmove(East);\nconst b = measure();\nif (a !== null) {\n  if (b !== null) {\n    if (a > b) swap(West);\n  }\n}',
    mistakes: [
      { code: 'summon(Enemy.Guardian);', why: 'Enemy.Guardian não existe. O nome é Enemy.RuneGuardian.' },
      { code: 'swap(West, East);', why: 'swap() recebe uma única direção.' },
    ],
    exercise: 'Ordene um tabuleiro 2×2 de guardiões e ative a reação em cadeia.',
  },
  {
    id: 'resonance',
    what: [
      'get_synergy() devolve um array [criatura, [x, y]] ou null se não houver ressonância.',
      'Se, quando o elemental cair, houver um esqueleto pronto naquela posição, os cristais triplicam. Desestruture com const [kind, [x, y]] = s depois de testar s !== null.',
    ],
    syntax: 'const s = get_synergy();\nconst [kind, [x, y]] = s;',
    returns: '[Enemy.*, [x, y]] ou null',
    example:
      'const s = get_synergy();\nif (s !== null) {\n  const [kind, [x, y]] = s;\n  if (kind === Enemy.Skeleton) {\n    attack();\n  }\n}',
    mistakes: [
      {
        code: 'const [kind, pos] = get_synergy();',
        why: 'Sem ressonância o valor é null e não pode ser desestruturado (TypeError).',
      },
      { code: 'get_synergy(East);', why: 'get_synergy() não recebe argumentos.' },
    ],
    exercise: 'Invoque um esqueleto na posição pedida e derrote o elemental.',
  },
  {
    id: 'energy_control',
    syntax: 'set_energy_mode(EnergyMode.Auto);\nis_energy_active();\nget_capacity(Resource.Energy);',
    returns: 'undefined / boolean / number',
    example:
      'set_energy_mode(EnergyMode.Auto);\nconst cap = get_capacity(Resource.Energy);\nif (is_energy_active()) {\n  attack();\n}',
    mistakes: [
      { code: 'set_energy_mode(1);', why: 'O modo deve ser uma constante, como EnergyMode.Auto.' },
      {
        code: 'set_energy_mode(EnergyMode.Fast);',
        why: 'EnergyMode.Fast não existe. Use Off, Auto ou Reserve.',
      },
    ],
    exercise: 'Ligue a energia só acima de 50 unidades e desligue abaixo disso.',
  },
  {
    id: 'energy_reserve',
    syntax: 'set_energy_reserve(100);',
    returns: 'undefined',
    example: 'set_energy_mode(EnergyMode.Reserve);\nset_energy_reserve(100);',
    mistakes: [
      { code: 'set_energy_reserve(-5);', why: 'A reserva não pode ser negativa.' },
      { code: 'set_energy_reserve("cem");', why: 'A reserva deve ser um número inteiro.' },
    ],
    exercise: 'Descubra a reserva que mantém o aventureiro energizado sem zerar o estoque.',
  },
  {
    id: 'econ_stats',
    syntax: 'get_resource(Resource.Energy);',
    returns: 'number',
    example: 'const e = get_resource(Resource.Energy);\nif (e < 20) {\n  attack();\n}',
    mistakes: [{ code: 'get_resource(Resource.Mana);', why: 'Resource.Mana não existe.' }],
    exercise: 'Gaste um recurso só quando o estoque passar de um mínimo seu.',
  },
  {
    id: 'holy_spring',
    syntax: 'get_resource(Resource.HolyWater);\nget_capacity(Resource.HolyWater);',
    returns: 'number',
    example: 'const w = get_resource(Resource.HolyWater);\nconst cap = get_capacity(Resource.HolyWater);',
    mistakes: [
      {
        code: 'get_resource(Resource.Water);',
        why: 'Resource.Water não existe. O nome é Resource.HolyWater.',
      },
    ],
    exercise: 'Calcule em quantos ticks o reservatório vazio enche.',
  },
  {
    id: 'holy_apply',
    what: [
      'use_holy_water() gasta 1 água sagrada e aumenta em 25% a bênção da célula atual (máximo 100%). Devolve false, sem custo, se não houver água ou a bênção já estiver cheia.',
    ],
    syntax: 'use_holy_water();',
    returns: 'boolean',
    example: 'if (get_resource(Resource.HolyWater) > 0) {\n  use_holy_water();\n}',
    mistakes: [{ code: 'use_holy_water(1);', why: 'use_holy_water() não recebe argumentos.' }],
    exercise: 'Aplique água só quando a materialização mais demorada começar.',
  },
  {
    id: 'blessing_sense',
    syntax: 'get_blessing();',
    returns: 'number de 0 a 1',
    example: 'if (get_blessing() < 0.5) {\n  use_holy_water();\n}',
    mistakes: [{ code: 'get_blessing(0.5);', why: 'get_blessing() não recebe argumentos.' }],
    exercise: 'Mantenha a bênção entre 0.5 e 0.75 gastando o mínimo de água.',
  },
  {
    id: 'catalysts',
    what: [
      'craft_catalyst(n) faz n fabricações de 4 gelatinas, 2 ossos e 1 cristal cada, rendendo 3 catalisadores por fabricação. Sem material, nada é gasto e devolve false.',
      'use_catalyst() remove 20% do trabalho de materialização da criatura atual, uma vez por criatura. Cada uso acumula corrupção. Para contar, use get_resource(Resource.Catalyst).',
    ],
    syntax: 'craft_catalyst(quantidade);\nuse_catalyst();',
    returns: 'boolean',
    example:
      'craft_catalyst(1);\nclear_tile();\nprepare_circle();\nsummon(Enemy.CrystalElemental);\nuse_catalyst();',
    mistakes: [
      { code: 'craft_catalyst();', why: 'craft_catalyst() precisa da quantidade de fabricações.' },
      { code: 'craft_catalyst("dois");', why: 'A quantidade deve ser um número inteiro.' },
    ],
    exercise: 'Fabrique 6 catalisadores e use um por esqueleto até a primeira corrupção.',
  },
  {
    id: 'corruption_sense',
    syntax: 'is_corrupted();\nget_corruption();',
    returns: 'boolean / number',
    example: 'if (get_corruption() < 4) {\n  attack();\n}',
    mistakes: [{ code: 'get_corruption(1);', why: 'get_corruption() não recebe argumentos.' }],
    exercise: 'Use catalisadores só enquanto get_corruption() for menor que 4.',
  },
  {
    id: 'auto_research',
    what: [
      'is_unlocked(Technology.X), can_unlock(Technology.X), get_unlock_cost(Technology.X) e unlock(Technology.X) consultam e compram conhecimentos com a mesma validação da Árvore.',
      'Se não for possível comprar, unlock() devolve false e não gasta nada. O conhecimento novo vale para códigos validados depois.',
    ],
    syntax: 'can_unlock(Technology.HolySpring);\nunlock(Technology.HolySpring);',
    returns: 'boolean / number',
    example: 'if (can_unlock(Technology.HolySpring)) {\n  unlock(Technology.HolySpring);\n}',
    mistakes: [
      { code: 'unlock("skeleton");', why: 'unlock() espera uma constante, como Technology.Skeleton.' },
      { code: 'is_unlocked(Technology.Inexistente);', why: 'Essa tecnologia não existe.' },
    ],
    exercise: 'Compre a próxima tecnologia só se sobrarem 100 moedas.',
  },
  {
    id: 'vitals',
    syntax: 'is_alive();\nget_health();\nget_max_health();',
    returns: 'boolean / number / number',
    example: 'const alive = is_alive();\nconst hp = get_health();\nconst top = get_max_health();',
    mistakes: [{ code: 'is_alive(1);', why: 'is_alive() não recebe argumentos.' }],
    exercise: 'Calcule a porcentagem de vida com Math.floor(get_health() * 100 / get_max_health()).',
  },
  {
    id: 'mana_sense',
    syntax: 'get_mana();\nget_max_mana();',
    returns: 'number',
    example: 'if (get_mana() >= 10) {\n  attack();\n}',
    mistakes: [{ code: 'get_mana(5);', why: 'get_mana() não recebe argumentos.' }],
    exercise: 'Ataque só com a mana em pelo menos metade da máxima.',
  },
  {
    id: 'stat_sense',
    syntax: 'get_stat(Stat.Defense);',
    returns: 'number',
    example: 'const atk = get_stat(Stat.Attack);\nconst crit = get_stat(Stat.CritChance);',
    mistakes: [
      { code: 'get_stat(1);', why: 'get_stat() espera um atributo, como Stat.Attack.' },
      { code: 'get_stat();', why: 'get_stat() espera 1 argumento.' },
    ],
    exercise: 'Compare ataque e magia e guarde o maior.',
  },
  {
    id: 'training_field',
    what: [
      'enter_training(Enemy.Skeleton) leva você a um campo onde a criatura ataca de volta em intervalos fixos. leave_training() volta à produção; is_training() diz onde você está.',
      'No treino, attack() acerta o inimigo de treino; collect(), move() e as outras ações da produção falham em 1 tick.',
      'Com vida zero você fica caído por 300 ticks (is_alive() devolve false) e volta com 25% da vida. Nada se perde.',
    ],
    syntax: 'enter_training(Enemy.Slime);\nleave_training();\nis_training();',
    returns: 'boolean',
    example:
      'if (enter_training(Enemy.Slime)) {\n  while (enemy_nearby()) {\n    attack();\n  }\n  leave_training();\n}',
    mistakes: [
      { code: 'enter_training(1);', why: 'enter_training() espera uma criatura, como Enemy.Skeleton.' },
      { code: 'leave_training(1);', why: 'leave_training() não recebe argumentos.' },
    ],
    exercise: 'Derrote 3 slimes de treino e saia se a vida cair abaixo de 40.',
  },
  {
    id: 'rest',
    syntax: 'rest();',
    returns: 'boolean',
    example: 'if (get_health() < get_max_health()) {\n  rest();\n}',
    mistakes: [{ code: 'rest(1);', why: 'rest() não recebe argumentos.' }],
    exercise: 'Descanse até passar de 90% da vida e conte as vezes.',
  },
  {
    id: 'enemy_analysis',
    syntax: 'get_enemy_resistance(DamageType.Fire);\nget_enemy_max_health();\nget_enemy_attack();',
    returns: 'number',
    example:
      'if (enter_training(Enemy.Skeleton)) {\n  const r = get_enemy_resistance(DamageType.Physical);\n  const top = get_enemy_max_health();\n  leave_training();\n}',
    mistakes: [{ code: 'get_enemy_resistance(1);', why: 'Espera um tipo de dano, como DamageType.Fire.' }],
    exercise: 'Escreva uma função que devolve o tipo de dano mais eficaz contra o inimigo atual.',
  },
  {
    id: 'equipment',
    what: [
      'Cada peça tem um id inteiro único. Há 7 slots (Slot.Weapon, Offhand, Helm, Armor, Boots, Ring, Amulet). equip(id) coloca a peça; unequip(Slot.X) tira.',
      'get_equipped(Slot.X) devolve o id ou null. get_equipment() devolve um Map novo de Slot para id (as chaves são constantes, não textos).',
    ],
    syntax: 'equip(itemId);\nunequip(Slot.Weapon);\nget_equipped(Slot.Weapon);\nget_equipment();',
    returns: 'boolean / boolean / number ou null / Map',
    example:
      'const w = get_equipped(Slot.Weapon);\nif (w !== null) {\n  unequip(Slot.Weapon);\n  equip(w);\n}',
    mistakes: [
      { code: 'equip("espada");', why: 'equip() espera o id (inteiro) de uma peça.' },
      { code: 'get_equipped(Slot.Hat);', why: 'Slot.Hat não existe.' },
    ],
    exercise: 'Tire o elmo, equipe de novo e confira a vida máxima.',
  },
  {
    id: 'skill_basics',
    syntax: 'cast(Skill.PowerStrike);\ncan_cast(Skill.Guard);\nget_cooldown(Skill.PowerStrike);',
    returns: 'boolean / boolean / number',
    example: 'if (can_cast(Skill.Guard)) {\n  cast(Skill.Guard);\n}',
    mistakes: [
      { code: 'cast("golpe");', why: 'cast() espera uma habilidade, como Skill.PowerStrike.' },
      { code: 'cast();', why: 'cast() espera ao menos 1 argumento.' },
    ],
    exercise: 'Use Guarda sempre que estiver pronta e a vida abaixo de 60.',
  },
  {
    id: 'skill_magic',
    syntax: 'cast(Skill.FireBurst);\ncast(Skill.Shock);',
    returns: 'boolean',
    example:
      'if (enemy_nearby()) {\n  if (get_enemy_resistance(DamageType.Fire) < 0.3) {\n    cast(Skill.FireBurst);\n  }\n}',
    mistakes: [{ code: 'cast(Skill.Inexistente);', why: 'Skill.Inexistente não existe.' }],
    exercise: 'Escolha entre fogo e gelo pela menor resistência do inimigo.',
  },
  {
    id: 'skill_support',
    syntax: 'cast(Skill.Heal);\ncast(Skill.Fury);\ncast(Skill.ArcaneBarrier);',
    returns: 'boolean',
    example: 'if (get_health() < 40) {\n  if (can_cast(Skill.Heal)) cast(Skill.Heal);\n}',
    mistakes: [{ code: 'cast(Skill.Heal, 1, 2);', why: 'cast() recebe a habilidade e no máximo um alvo.' }],
    exercise: 'Cure quando a vida cair abaixo de 40% do máximo.',
  },
  {
    id: 'effect_sense',
    syntax: 'has_effect(Effect.Burning);\nget_effect_duration(Effect.Fury);',
    returns: 'boolean / number',
    example: 'if (has_effect(Effect.Guard)) {\n  attack();\n}',
    mistakes: [
      { code: 'has_effect(Skill.Heal);', why: 'has_effect() espera um efeito, como Effect.Burning.' },
    ],
    exercise: 'Lance Fúria só se ela não estiver ativa.',
  },
  {
    id: 'crafting',
    syntax:
      'craft(Recipe.StoneHelm);\ncan_craft(Recipe.StoneHelm, 1);\nget_recipe_cost(Recipe.StoneHelm, Resource.Gelatin);',
    returns: 'boolean / boolean / number',
    example: 'if (can_craft(Recipe.StoneHelm)) {\n  craft(Recipe.StoneHelm);\n}',
    mistakes: [
      { code: 'craft("elmo");', why: 'craft() espera uma receita, como Recipe.BoneSword.' },
      { code: 'get_recipe_cost(Recipe.StoneHelm);', why: 'get_recipe_cost() espera 2 argumentos.' },
    ],
    exercise: 'Fabrique o elmo só se sobrar gelatina para uma poção.',
  },
  {
    id: 'alchemy',
    syntax:
      'get_item_count(Item.MinorHealthPotion);\ncan_use_item(Item.MinorHealthPotion);\nuse_item(Item.MinorHealthPotion);',
    returns: 'number / boolean / boolean',
    example:
      'if (get_health() < 40) {\n  if (can_use_item(Item.MinorHealthPotion)) use_item(Item.MinorHealthPotion);\n}',
    mistakes: [
      { code: 'use_item(Item.Banana);', why: 'Item.Banana não existe.' },
      { code: 'get_item_count();', why: 'get_item_count() espera 1 argumento.' },
    ],
    exercise: 'Use poção de mana só se a mana cair abaixo de 10.',
  },
  {
    id: 'gear_upgrade',
    syntax: 'upgrade_item(itemId);\nget_item_level(itemId);',
    returns: 'boolean / number ou null',
    example: 'const items = get_items(Slot.Weapon);\nif (items.length > 0) {\n  upgrade_item(items[0]);\n}',
    mistakes: [{ code: 'upgrade_item("espada");', why: 'upgrade_item() espera o id (inteiro) de uma peça.' }],
    exercise: 'Aprimore a arma até +2 só com mais de 100 de gelatina.',
  },
  {
    id: 'recycling',
    syntax: 'recycle_item(itemId);',
    returns: 'boolean',
    example: 'const items = get_items(Slot.Helm);\nif (items.length > 1) {\n  recycle_item(items[1]);\n}',
    mistakes: [{ code: 'recycle_item("a");', why: 'recycle_item() espera o id (inteiro) de uma peça.' }],
    exercise: 'Recicle todos os elmos menos o equipado.',
  },
  {
    id: 'enchanting',
    syntax: 'enchant(itemId, Enchant.Power);',
    returns: 'boolean',
    example: 'const w = get_equipped(Slot.Weapon);\nif (w !== null) {\n  enchant(w, Enchant.Power);\n}',
    mistakes: [
      { code: 'enchant(1);', why: 'enchant() espera 2 argumentos.' },
      { code: 'enchant(1, Enchant.Magia);', why: 'Enchant.Magia não existe.' },
    ],
    exercise: 'Escolha o encantamento pela resistência do inimigo do dia.',
  },
  {
    id: 'item_sense',
    what: [
      'get_items() devolve um array novo com os ids das suas peças; get_items(Slot.Weapon) filtra por slot. get_item_type(id) devolve Gear.* ou null e get_item_stat(id, Stat.Attack) o bônus da peça.',
    ],
    syntax: 'get_items(Slot.Weapon);\nget_item_type(itemId);\nget_item_stat(itemId, Stat.Attack);',
    returns: 'array de number / Gear ou null / number',
    example:
      'const items = get_items(Slot.Weapon);\nif (items.length > 0) {\n  const best = items[0];\n  const atk = get_item_stat(best, Stat.Attack);\n}',
    mistakes: [
      { code: 'get_items(1);', why: 'get_items() espera um slot, como Slot.Weapon.' },
      { code: 'get_item_stat(1);', why: 'get_item_stat() espera 2 argumentos.' },
    ],
    exercise: 'Escreva melhorArma() que devolve o id da arma com mais ataque.',
  },
  {
    id: 'encounters',
    syntax: 'enter_encounter(Encounter.Skirmish);\nleave_encounter();\nget_encounter_state();',
    returns: 'boolean / boolean / EncounterState',
    example:
      'if (get_encounter_state() === EncounterState.NotStarted) {\n  enter_encounter(Encounter.Skirmish);\n}\nleave_encounter();',
    mistakes: [
      { code: 'enter_encounter(1);', why: 'enter_encounter() espera um encontro, como Encounter.Skirmish.' },
      { code: 'leave_encounter(1);', why: 'leave_encounter() não recebe argumentos.' },
    ],
    exercise: 'Entre na Escaramuça, ataque até não haver ninguém ao lado e saia.',
  },
  {
    id: 'target_sense',
    what: [
      'Cada inimigo do encontro tem um id inteiro estável. get_enemies() devolve um array novo dos vivos, em ordem crescente.',
      'attack(id) escolhe o alvo. get_enemy_health(id) devolve a vida ou null se o alvo sumiu: teste !== null, porque o alvo pode morrer entre dois sensores.',
    ],
    syntax: 'get_enemies();\nattack(id);\nget_enemy_health(id);',
    returns: 'array / undefined / number ou null',
    example:
      'let best = -1;\nlet bestHp = 999999;\nfor (const e of get_enemies()) {\n  const hp = get_enemy_health(e);\n  if (hp !== null) {\n    if (hp < bestHp) {\n      best = e;\n      bestHp = hp;\n    }\n  }\n}\nif (best >= 0) {\n  attack(best);\n}',
    mistakes: [
      { code: 'get_enemies(1);', why: 'get_enemies() não recebe argumentos.' },
      { code: 'get_enemy_health(1, 2);', why: 'get_enemy_health() recebe no máximo um id.' },
    ],
    exercise: 'Escolha o inimigo com mais vida em vez do com menos.',
  },
  {
    id: 'position_sense',
    what: [
      'get_enemy_position(id) devolve um array [x, y] (ou null se o alvo sumiu). get_enemy_distance(id) devolve a distância de Manhattan |dx| + |dy|.',
    ],
    syntax: 'const [x, y] = get_enemy_position(id);\nget_enemy_distance(id);',
    returns: 'array [x, y] ou null / number ou null',
    example:
      'for (const e of get_enemies()) {\n  const p = get_enemy_position(e);\n  const d = get_enemy_distance(e);\n  if (d !== null) {\n    if (d <= 1) attack(e);\n  }\n}',
    mistakes: [
      { code: 'get_enemy_distance();', why: 'get_enemy_distance() precisa do id do inimigo.' },
      { code: 'get_enemy_position(1, 2);', why: 'get_enemy_position() recebe apenas um id.' },
    ],
    exercise: 'Escreva uma função que devolve o id do inimigo mais próximo.',
  },
  {
    id: 'dodge',
    syntax: 'dodge(direção);',
    returns: 'boolean',
    example: 'dodge(East);',
    mistakes: [
      { code: 'dodge();', why: 'dodge() precisa de uma direção.' },
      { code: 'dodge(East, 2);', why: 'dodge() recebe só uma direção.' },
    ],
    exercise: 'Esquive só quando um ataque anunciado atingir a sua célula.',
  },
  {
    id: 'charge',
    syntax: 'cast(Skill.Charge, id);\ncan_cast(Skill.Charge, id);',
    returns: 'boolean',
    example:
      'for (const e of get_enemies()) {\n  if (can_cast(Skill.Charge, e)) {\n    cast(Skill.Charge, e);\n  }\n}',
    mistakes: [
      { code: 'cast(Skill.Charge, 1, 2);', why: 'cast() recebe a habilidade e, opcionalmente, um id.' },
    ],
    exercise: 'Use Investida só em alvos a pelo menos 2 células.',
  },
  {
    id: 'behavior_sense',
    syntax: 'get_enemy_behavior(id);',
    returns: 'Behavior ou null',
    example:
      'for (const e of get_enemies()) {\n  if (get_enemy_behavior(e) === Behavior.Recovering) {\n    attack(e);\n  }\n}',
    mistakes: [{ code: 'get_enemy_behavior();', why: 'get_enemy_behavior() precisa do id do inimigo.' }],
    exercise: 'Conte quantos inimigos estão em Behavior.Chasing.',
  },
  {
    id: 'combat_memory',
    what: [
      'get_recent_actions() devolve um array novo com suas últimas 8 ações no encontro ("attack", "move", "dodge", "item" ou o id de uma habilidade). get_damage_taken() soma o dano sofrido.',
    ],
    syntax: 'get_recent_actions();\nget_damage_taken();',
    returns: 'array de string / number',
    example: 'const recent = get_recent_actions();\nconst taken = get_damage_taken();',
    mistakes: [{ code: 'get_damage_taken(1);', why: 'get_damage_taken() não recebe argumentos.' }],
    exercise: 'Conte quantas das últimas ações foram "attack".',
  },
  {
    id: 'threat_sense',
    what: [
      'Todo golpe forte é anunciado antes (50 a 240 ticks). get_incoming_attacks() devolve os ids; get_attack_cells(a) devolve um array de arrays [x, y]; get_attack_impact_tick(a), o tick do impacto.',
    ],
    syntax: 'get_incoming_attacks();\nget_attack_cells(a);\nget_attack_impact_tick(a);',
    returns: 'array / array de [x, y] / number',
    example:
      'for (const a of get_incoming_attacks()) {\n  const cells = get_attack_cells(a);\n  const when = get_attack_impact_tick(a);\n}',
    mistakes: [
      { code: 'get_attack_cells();', why: 'get_attack_cells() precisa do id de um ataque.' },
      { code: 'get_incoming_attacks(1);', why: 'get_incoming_attacks() não recebe argumentos.' },
    ],
    exercise: 'Compare as células anunciadas com get_position() e esquive.',
  },
  {
    id: 'weakness_sense',
    syntax: 'get_enemy_resistance(DamageType.Fire, id);',
    returns: 'number ou null',
    example: 'for (const e of get_enemies()) {\n  const r = get_enemy_resistance(DamageType.Fire, e);\n}',
    mistakes: [
      { code: 'get_enemy_resistance(DamageType.Fire, 1, 2);', why: 'Recebe um tipo e, no máximo, um id.' },
    ],
    exercise: 'Descubra o tipo de dano que mais fere o Camaleão Arcano a cada momento.',
  },
  {
    id: 'boss_sense',
    what: [
      'Chefes têm três fases, separadas por 60 ticks sem dano. get_boss_phase() e get_boss_health() devolvem número ou null fora de um chefe; get_boss_parts() devolve um array com os ids das partes atacáveis.',
    ],
    syntax: 'get_boss_phase();\nget_boss_health();\nget_boss_parts();',
    returns: 'number ou null / number ou null / array',
    example:
      'const phase = get_boss_phase();\nconst hp = get_boss_health();\nconst parts = get_boss_parts();',
    mistakes: [{ code: 'get_boss_phase(1);', why: 'get_boss_phase() não recebe argumentos.' }],
    exercise: 'Mude de estratégia assim que a fase passar de 1.',
  },
  {
    id: 'antidote',
    syntax: 'craft(Recipe.Antidote);\nuse_item(Item.Antidote);\nhas_effect(Effect.Poisoned);',
    returns: 'boolean',
    example: 'if (has_effect(Effect.Poisoned)) {\n  use_item(Item.Antidote);\n}',
    mistakes: [{ code: 'use_item(Effect.Poisoned);', why: 'use_item() espera um item, como Item.Antidote.' }],
    exercise: 'Fabrique 3 antídotos e use um só quando houver veneno.',
  },
  {
    id: 'numeric_tools',
    what: [
      'Em JavaScript as funções numéricas ficam no objeto Math: Math.min(a, b), Math.max(a, b), Math.abs(x). Com um array, espalhe os itens: Math.max(...lista). Não existe sum(): some com um laço.',
      'Math.max() sem argumentos devolve -Infinity em vez de falhar. Cada item visto custa trabalho, como num laço.',
    ],
    syntax: 'Math.min(a, b);\nMath.max(...lista);\nMath.abs(x);',
    returns: 'number',
    example:
      'const a = Math.max(3, 7);\nconst b = Math.min(...[4, 2, 9]);\nlet total = 0;\nfor (const n of [1, 2, 3]) {\n  total += n;\n}\nconst c = Math.abs(b - a) + total;',
    mistakes: [
      { code: 'sum([1, 2]);', why: 'sum não existe em JavaScript (ReferenceError).' },
      { code: 'Math.max(...7);', why: 'Só coleções podem ser espalhadas com ... (TypeError).' },
    ],
    exercise: 'Calcule a distância de Manhattan entre [1, 2] e [4, 6] com Math.abs.',
  },
  {
    id: 'list_tools',
    what: [
      'Métodos de array: push e pop no fim, unshift e shift no começo, slice copia um trecho, splice insere ou remove, indexOf e includes procuram, reverse inverte. Com push e pop você tem uma pilha (DFS); com push e shift, uma fila (BFS).',
      'sort() sem comparador ordena como texto: [10, 9, 2].sort() dá [10, 2, 9]. Para números use sort((a, b) => a - b), e copie antes com slice() se não quiser mexer no original. Array.from(x) e String(x) convertem.',
    ],
    syntax: 'xs.slice().sort();\nxs.unshift(x);\nxs.shift();',
    params: 'arrays, textos, Map e Set',
    returns: 'array / number / string',
    example:
      'const xs = [3, 1, 2].slice();\nxs.sort();\nxs.unshift(9);\nxs.reverse();\nconst fila = [1, 2, 3];\nconst primeiro = fila.shift();\nconst n = String(5);',
    mistakes: [
      {
        code: 'const xs = [1];\nxs.remove(5);',
        why: 'Arrays não têm remove(); use splice(i, 1) (TypeError).',
      },
      {
        code: 'const xs = [1];\nxs.insert(0, 9);',
        why: 'Arrays não têm insert(); use unshift ou splice (TypeError).',
      },
    ],
    exercise: 'Simule uma fila: push(1), push(2), push(3) e retire na mesma ordem com shift().',
  },
  {
    id: 'dungeon_entry',
    syntax: 'enter_dungeon(Dungeon.Crypt);\nleave_dungeon();\nget_world_type();\nget_dungeon_id();',
    returns: 'boolean / boolean / WorldType / string ou null',
    example:
      'if (get_world_type() === WorldType.Production) {\n  enter_dungeon(Dungeon.Crypt);\n}\nconst where = get_dungeon_id();\nleave_dungeon();',
    mistakes: [
      { code: 'enter_dungeon(1);', why: 'enter_dungeon() espera uma masmorra, como Dungeon.Crypt.' },
      { code: 'enter_dungeon();', why: 'enter_dungeon() precisa de uma masmorra.' },
    ],
    exercise: 'Entre na Cripta, guarde o id da masmorra e saia.',
  },
  {
    id: 'vision',
    what: [
      'Cada célula pode estar desconhecida, descoberta (já vista) ou visível agora. is_visible(x, y) e get_visible_tiles() olham o presente; is_discovered(x, y) consulta a memória.',
      'get_move_cost(direção) devolve o custo ou null se a célula for desconhecida ou bloqueada. get_exit_position() devolve null até a saída ser descoberta.',
    ],
    syntax: 'is_visible(x, y);\nis_discovered(x, y);\nget_visible_tiles();\nget_exploration_progress();',
    returns: 'boolean / array de [x, y] / number',
    example:
      'enter_dungeon(Dungeon.Crypt);\nconst p = get_exploration_progress();\nconst d = is_discovered(1, 1);\nconst v = is_visible(1, 1);\nconst n = get_visible_tiles().length;\nleave_dungeon();',
    mistakes: [
      { code: 'is_visible(1);', why: 'is_visible() precisa de x e y.' },
      { code: 'get_move_cost();', why: 'get_move_cost() precisa de uma direção.' },
    ],
    exercise: 'Guarde quantas células você vê ao entrar e o progresso de exploração.',
  },
  {
    id: 'object_sense',
    what: [
      'Portas, chaves, placas, portais, baús e armadilhas são objetos com id estável. get_objects() devolve os ids das células descobertas.',
      'get_object_info(id) devolve um objeto com o estado; fora da visão, mostra o último estado visto e visible: false.',
    ],
    syntax: 'get_objects();\nget_object_type(id);\nget_object_info(id);',
    returns: 'array / Object / objeto com o estado',
    example:
      'enter_dungeon(Dungeon.Crypt);\nfor (const o of get_objects()) {\n  const t = get_object_type(o);\n  const p = get_object_position(o);\n}\nleave_dungeon();',
    mistakes: [
      { code: 'get_object_type();', why: 'get_object_type() precisa do id de um objeto.' },
      { code: 'get_object_info("a");', why: 'O id de um objeto é um número inteiro.' },
    ],
    exercise: 'Conte quantas portas existem entre os objetos descobertos.',
  },
  {
    id: 'mechanisms',
    syntax: 'interact(id);\nget_keys();',
    returns: 'boolean / array',
    example:
      'enter_dungeon(Dungeon.Crypt);\nfor (const o of get_objects()) {\n  if (get_object_type(o) === Object.Key) {\n    interact(o);\n  }\n}\nconst keys = get_keys();\nleave_dungeon();',
    mistakes: [
      { code: 'interact();', why: 'interact() precisa do id de um objeto.' },
      { code: 'interact("a");', why: 'O id de um objeto é um número inteiro.' },
    ],
    exercise: 'Ande até uma chave visível, pegue-a e confira get_keys().',
  },
  {
    id: 'trap_sense',
    syntax: 'get_traps();\nget_trap_state(id);\nget_trap_next_activation(id);',
    returns: 'array / TrapState / number',
    example:
      'enter_dungeon(Dungeon.Crypt);\nfor (const t of get_traps()) {\n  const s = get_trap_state(t);\n  const n = get_trap_next_activation(t);\n  const c = get_trap_cells(t);\n}\nleave_dungeon();',
    mistakes: [
      { code: 'get_traps(1);', why: 'get_traps() não recebe argumentos.' },
      { code: 'get_trap_state();', why: 'get_trap_state() precisa do id de uma armadilha.' },
    ],
    exercise: 'Calcule quantos ticks faltam para a próxima ativação da primeira armadilha visível.',
  },
  {
    id: 'trap_disarm',
    syntax: 'interact(idDaArmadilha);',
    returns: 'boolean',
    example:
      'enter_dungeon(Dungeon.Crypt);\nfor (const t of get_traps()) {\n  interact(t);\n}\nleave_dungeon();',
    mistakes: [{ code: 'interact();', why: 'interact() precisa do id de um objeto.' }],
    exercise: 'Desarme a armadilha à sua frente quando ela estiver em TrapState.Idle.',
  },
  {
    id: 'vision_range',
    syntax: 'get_visible_tiles();',
    returns: 'array de [x, y]',
    example: 'enter_dungeon(Dungeon.Crypt);\nconst n = get_visible_tiles().length;\nleave_dungeon();',
    mistakes: [{ code: 'get_visible_tiles(3);', why: 'get_visible_tiles() não recebe argumentos.' }],
    exercise: 'Compare quantas células você vê ao entrar antes e depois da melhoria.',
  },
  {
    id: 'maze_craft',
    syntax: 'create_maze(5);\nreuse_maze();',
    returns: 'boolean',
    example: 'if (create_maze(5)) {\n  enter_dungeon(Dungeon.Maze);\n  leave_dungeon();\n}',
    mistakes: [
      { code: 'create_maze();', why: 'create_maze() precisa de um tamanho.' },
      { code: 'create_maze("a");', why: 'O tamanho do labirinto é um número inteiro.' },
    ],
    exercise: 'Crie um labirinto de 5 quando tiver essência e entre nele.',
  },
  {
    id: 'maze_large',
    what: [
      'create_maze(9) e create_maze(11) geram corredores mais longos, com terrenos de custo diferente: a rota com menos passos nem sempre é a mais barata.',
      'Dijkstra expande sempre a célula de menor custo acumulado. Guarde os custos num Map com chave "x,y" e escolha a fronteira mais barata a cada passo.',
    ],
    syntax: 'create_maze(9);',
    returns: 'boolean',
    example: 'const ok = create_maze(9);',
    mistakes: [{ code: 'create_maze(9, 1);', why: 'create_maze() recebe só o tamanho.' }],
    exercise: 'Compare o custo de duas rotas usando get_move_cost().',
  },
  {
    id: 'maze_huge',
    syntax: 'create_maze(15);',
    returns: 'boolean',
    example: 'const ok = create_maze(15);',
    mistakes: [{ code: 'create_maze(15, 1);', why: 'create_maze() recebe só o tamanho.' }],
    exercise: 'Escreva manhattan(a, b) com Math.abs para usar como heurística do A*.',
  },
  {
    id: 'guild_company',
    syntax: 'get_self_id();  get_self_name();  get_adventurers();  get_adventurer_state(id);',
    returns: 'number / string / array / objeto ou null',
    example: 'const quem = get_self_id();\nwait(100);\nattack();',
    mistakes: [{ code: 'get_self_id(1);', why: 'O próprio ID não exige argumentos.' }],
    exercise: 'Faça um aventureiro esperar 100 ticks enquanto o outro ataca e coleta.',
  },
  ...['guild_group', 'guild_squad', 'guild_order', 'guild_grand'].map((id) => ({
    id,
    syntax: 'get_adventurers();',
    returns: 'array de ids, em ordem de recrutamento',
    example: 'const equipe = get_adventurers();',
    mistakes: [{ code: 'get_adventurers(1);', why: 'A listagem não precisa de um ID.' }],
    exercise: 'Compare dois scripts na mesma célula com os mesmos scripts em setores diferentes.',
  })),
  {
    id: 'guild_reservations',
    syntax: 'reserve_resource(Resource.Gelatin, 2, 300);',
    returns: 'number da reserva ou null',
    example: 'reserve_resource(Resource.Gelatin, 2, 300);',
    mistakes: [
      { code: 'reserve_resource(Resource.Gelatin, -2);', why: 'A quantidade precisa ser positiva.' },
    ],
    exercise: 'Reserve gelatina e compare o saldo disponível antes e depois.',
  },
  {
    id: 'guild_messages',
    what: [
      'send_message(id, valor) copia o valor para a caixa do destinatário. wait_message(prazo) espera até o prazo e devolve [remetente, valor] ou null; enquanto espera, os outros scripts avançam.',
    ],
    syntax: 'send_message(1, "pronto");\nwait_message(10);',
    returns: 'boolean / [remetente, valor] ou null',
    example: 'send_message(1, "pronto");\nconst m = wait_message(10);',
    mistakes: [{ code: 'send_message(0, "pronto");', why: 'IDs de aventureiro começam em 1.' }],
    exercise: 'Faça dois aventureiros trocarem uma confirmação e observe o timeout.',
  },
  {
    id: 'guild_memory',
    syntax: 'shared_set("lotes", 0);\natomic_add("lotes", 1);',
    returns: 'undefined / number',
    example: 'shared_set("lotes", 0);\natomic_add("lotes", 1);',
    mistakes: [{ code: 'atomic_add("lotes", "um");', why: 'atomic_add() soma um número inteiro.' }],
    exercise: 'Conte lotes com dois produtores e compare leitura seguida de escrita com atomic_add.',
  },
  {
    id: 'guild_sync',
    syntax: 'acquire_lock("oficina", 100);\nrelease_lock("oficina");',
    returns: 'boolean',
    example: 'acquire_lock("oficina", 100);\nrelease_lock("oficina");',
    mistakes: [
      {
        code: 'acquire_semaphore("oficina", 100, 0);',
        why: 'A capacidade do semáforo precisa ser positiva.',
      },
    ],
    exercise: 'Adquira duas travas em ordem oposta, observe o prazo e repita com a mesma ordem.',
  },
  {
    id: 'guild_tasks',
    syntax: 'enqueue_task("oficina", "preparar");\nclaim_task("oficina");',
    returns: 'number / [id, valor] ou null',
    example: 'enqueue_task("oficina", "preparar");\nclaim_task("oficina");',
    mistakes: [{ code: 'complete_task(-1);', why: 'O id da tarefa é positivo.' }],
    exercise: 'Interrompa quem reivindicou uma tarefa e deixe outro tentar de novo.',
  },
  {
    id: 'guild_sectors',
    syntax: 'reserve_tile(0, 0, 100);\nrelease_tile(0, 0);',
    returns: 'boolean',
    example: 'reserve_tile(0, 0, 100);\nrelease_tile(0, 0);',
    mistakes: [{ code: 'reserve_tile(-1, 0, 100);', why: 'A célula precisa estar dentro da arena.' }],
    exercise: 'Use uma reserva para evitar que dois aventureiros trabalhem na mesma célula.',
  },
  {
    id: 'guild_party',
    syntax: 'join_ally_encounter(1);\nconst aliados = get_allies();',
    returns: 'boolean / array',
    example: 'join_ally_encounter(1);\nconst aliados = get_allies();',
    mistakes: [{ code: 'join_ally_encounter(0);', why: 'IDs de aventureiro começam em 1.' }],
    exercise: 'Faça o líder entrar num encontro e avise os aliados por mensagem.',
  },
  {
    id: 'guild_aid',
    syntax: 'heal_ally(1);',
    returns: 'boolean',
    example: 'heal_ally(1);',
    mistakes: [{ code: 'heal_ally(-1);', why: 'O id do aliado é positivo.' }],
    exercise: 'Aproxime-se do líder e cure-o depois de um pedido de ajuda.',
  },
  {
    id: 'base_construction',
    what: [
      'Cada instalação ocupa um retângulo da planta. build(tipo, x, y) devolve o id do projeto ou null quando ele não cabe ou não pode ser pago; passe true como quarto argumento para girar um edifício retangular.',
    ],
    syntax: 'build(Building.Headquarters, 1, 1);',
    params: 'Instalação e coordenadas x, y; opcionalmente true para girar.',
    returns: 'number ou null',
    example: 'const projeto = build(Building.Headquarters, 1, 1);',
    mistakes: [
      { code: 'build(Building.Headquarters, -1, 1);', why: 'Coordenadas precisam estar dentro da planta.' },
    ],
    exercise: 'Construa o Quartel e use get_facility_level para detectar a conclusão.',
  },
  {
    id: 'base_industry',
    syntax: 'enqueue_production(2, IndustrialRecipe.MinorHealthPotion, 3);',
    returns: 'number da ordem ou null',
    example: 'const lote = enqueue_production(2, IndustrialRecipe.MinorHealthPotion, 3);',
    mistakes: [{ code: 'get_job_state(0);', why: 'O id da ordem é positivo.' }],
    exercise: 'Execute dois trabalhos em instalações diferentes e compare as durações.',
  },
  {
    id: 'base_refining',
    syntax: 'get_material_stock(Material.gel);',
    returns: 'number',
    example: 'const gel = get_material_stock(Material.gel);',
    mistakes: [{ code: 'get_material_stock(0);', why: 'Passe um material, como Material.gel.' }],
    exercise: 'Produza o insumo antes do intermediário e compare os estoques.',
  },
  {
    id: 'base_runes',
    syntax: 'enqueue_production(2, IndustrialRecipe.PurifiedEssence, 1);',
    returns: 'number da ordem ou null',
    example: 'const lote = enqueue_production(2, IndustrialRecipe.PurifiedEssence, 1);',
    mistakes: [{ code: 'get_job_progress(-1);', why: 'O id da ordem é positivo.' }],
    exercise: 'Purifique uma essência e acompanhe o progresso da ordem.',
  },
  {
    id: 'base_logistics',
    syntax: 'get_material_capacity(Material.gel);',
    returns: 'number',
    example: 'const saldo = get_material_capacity(Material.gel);',
    mistakes: [{ code: 'pause_facility(0);', why: 'O id da instalação é positivo.' }],
    exercise: 'Recolha lotes antes de encomendar mais quando a saída estiver cheia.',
  },
  {
    id: 'base_energy',
    syntax: 'get_energy_demand();\nget_energy_supply();',
    returns: 'number',
    example: 'const demanda = get_energy_demand();\nconst saldo = get_energy_supply();',
    mistakes: [{ code: 'set_industrial_reserve(-1);', why: 'A reserva industrial não pode ser negativa.' }],
    exercise: 'Dê prioridade a uma instalação e compare quem recebe energia primeiro.',
  },
  {
    id: 'base_services',
    syntax: 'recover_at(2);',
    returns: 'boolean',
    example: 'const recuperou = recover_at(2);',
    mistakes: [{ code: 'recover_at(0);', why: 'O id da instalação é positivo.' }],
    exercise: 'Use o Santuário para recuperar e compare com rest().',
  },
  {
    id: 'base_expeditions',
    syntax: 'prepare_expedition(2, Dungeon.Crypt, 3);',
    returns: 'number ou null',
    example: 'const plano = prepare_expedition(2, Dungeon.Crypt, 3);',
    mistakes: [
      { code: 'travel_from_base(2, 3);', why: 'O segundo argumento é uma masmorra, como Dungeon.Crypt.' },
    ],
    exercise: 'Prepare suprimentos e publique uma tarefa de expedição.',
  },
  {
    id: 'base_trade',
    syntax: 'get_buy_price(Resource.Bones, 4);\nmarket_buy(Resource.Bones, 4, 25);',
    returns: 'number / boolean',
    example:
      'const preco = get_buy_price(Resource.Bones, 4);\nconst compra = market_buy(Resource.Bones, 4, 25);',
    mistakes: [{ code: 'market_sell(Resource.Bones, 0, 1);', why: 'A quantidade precisa ser positiva.' }],
    exercise: 'Compre só quando a cotação ficar abaixo do seu limite.',
  },
  {
    id: 'base_equipment',
    syntax: 'workshop_upgrade(2, 1);',
    returns: 'boolean',
    example: 'const melhorou = workshop_upgrade(2, 1);',
    mistakes: [{ code: 'workshop_recycle(0, 1);', why: 'O id da instalação é positivo.' }],
    exercise: 'Compare o custo de aprimorar na oficina e com upgrade_item().',
  },
  {
    id: 'profiler',
    syntax: 'Ligue o profiler no painel Depurar e execute.',
    returns: 'Tabelas por linha, função e chamada da API.',
    example: 'for (const volta of "abcde") {\n  attack();\n  collect();\n}',
    mistakes: [
      {
        code: 'for (let i = 0; i < 5; i++ {\n  attack();\n}',
        why: 'Falta fechar o parêntese do for: o profiler só mede código que roda.',
      },
    ],
    exercise: 'Ache a linha mais cara do seu script de produção e reduza o custo dela.',
  },
  {
    id: 'laboratory',
    what: [
      'Mundos de teste isolados: nada do que acontece lá volta para a campanha.',
      'Funções test_* viram testes com assert_equal, assert_true e similares. Comparações rodam versões do código nas mesmas sementes.',
    ],
    syntax: 'function test_dano() {\n  assert_equal(dano(20, 5), 15);\n}',
    returns: 'PASSED, FAILED, ERROR, TIMEOUT ou CANCELLED por teste.',
    example: 'function golpes() {\n  return 3;\n}\nconst n = golpes();',
    mistakes: [{ code: 'lab_param("n");', why: 'lab_param só funciona dentro do Laboratório.' }],
    exercise: 'Escreva um teste que falhe, corrija a função e veja o teste passar.',
  },
  {
    id: 'challenge_hall',
    what: [
      'Cada desafio é um minijogo controlado só por código. enter_challenge(desafio, dificuldade, nível) abre uma tentativa; leave_challenge() encerra.',
      'get_challenges() devolve um array de arrays [desafio, liberado]. Vitórias dão moedas e fragmentos de artefato.',
    ],
    syntax: 'enter_challenge(Challenge.Sokoban, Difficulty.Apprentice, 1);',
    returns: 'Sensores devolvem números, arrays ou constantes; ações devolvem se deram certo.',
    example: 'const lista = get_challenges();\nconst estado = get_challenge_state();',
    mistakes: [
      {
        code: 'enter_challenge(Difficulty.Apprentice);',
        why: 'O primeiro argumento é o desafio, não a dificuldade.',
      },
    ],
    exercise: 'Liste os desafios liberados e entre no primeiro.',
  },
  {
    id: 'rune_blocks',
    syntax: 'move(East); // dentro da Câmara dos Guardiões',
    returns: 'Sensores devolvem arrays de [x, y].',
    example:
      'enter_challenge(Challenge.Sokoban, Difficulty.Apprentice, 1);\nconst blocos = get_blocks();\nconst destinos = get_goals();\nleave_challenge();',
    mistakes: [{ code: 'get_blocks();', why: 'Os sensores da câmara só existem dentro do desafio.' }],
    exercise: 'Escreva uma BFS sobre estados (guardião, blocos) até todos os blocos ficarem nos destinos.',
  },
  {
    id: 'serpent_crown',
    syntax: 'craft_artifact(Artifact.SnakeCrown);',
    returns: 'boolean',
    example:
      'let liberado = false;\nfor (const c of get_challenges()) {\n  if (c[0] === Challenge.Snake) {\n    liberado = c[1];\n  }\n}',
    mistakes: [
      { code: 'enter_challenge(Challenge.Snake);', why: 'Sem a Coroa forjada, a Serpente recusa a entrada.' },
    ],
    exercise: 'Monte um ciclo hamiltoniano para um tabuleiro de lado par.',
  },
  {
    id: 'artifact_binding',
    syntax: 'equip_artifact(Artifact.InverseMirror);',
    returns: 'boolean',
    example: 'const ativo = get_active_artifact();\nconst real = get_direction_transform(North);',
    mistakes: [
      { code: 'get_direction_transform(5);', why: 'A transformação recebe uma direção, como North.' },
    ],
    exercise: 'Escreva moveLogico(d) que compense o Espelho do Inverso.',
  },
  {
    id: 'tetrominoes',
    syntax: 'move_piece(West);',
    returns: 'boolean',
    example:
      'enter_challenge(Challenge.Tetromino);\nrotate_piece();\nmove_piece(West);\ndrop_piece();\nleave_challenge();',
    mistakes: [
      {
        code: 'enter_challenge(Challenge.Tetromino);\nmove_piece(North);',
        why: 'A peça só vai para Leste, Oeste ou Sul.',
      },
    ],
    exercise: 'Simule as 4 rotações em todas as colunas e solte onde ficarem menos buracos.',
  },
  {
    id: 'inference',
    syntax: 'reveal_tile(x, y);',
    returns: 'number',
    example: 'enter_challenge(Challenge.RuneField);\nconst n = reveal_tile(2, 2);\nleave_challenge();',
    mistakes: [
      {
        code: 'enter_challenge(Challenge.RuneField);\nreveal_tile(9, 9);',
        why: 'A célula está fora do campo 5×5.',
      },
    ],
    exercise: 'Implemente as duas regras locais e revele tudo o que elas garantem.',
  },
  {
    id: 'mirror_optics',
    syntax: 'rotate_mirror(id);',
    returns: 'boolean',
    example:
      'enter_challenge(Challenge.Mirrors);\nfor (const m of get_mirrors()) {\n  rotate_mirror(m);\n}\nleave_challenge();',
    mistakes: [
      {
        code: 'enter_challenge(Challenge.Mirrors);\nrotate_mirror(999);',
        why: 'Esse espelho não existe nesta sala.',
      },
    ],
    exercise: 'Simule os feixes e gire só os espelhos necessários.',
  },
  {
    id: 'siege_towers',
    syntax: 'build_tower(Tower.Physical, x, y);',
    returns: 'number ou null',
    example:
      'enter_challenge(Challenge.Siege);\nconst caminho = get_path();\nconst ouro = get_siege_gold();\nleave_challenge();',
    mistakes: [
      { code: 'enter_challenge(Challenge.Siege);\nupgrade_tower(42);', why: 'Não existe torre com esse id.' },
    ],
    exercise: 'Construa primeiro nas células que cobrem mais trechos do caminho.',
  },
  {
    id: 'arcane_circuits',
    syntax: 'connect_components(origem, destino, entrada);',
    returns: 'boolean',
    example:
      'enter_challenge(Challenge.Circuits);\nconst entradas = get_inputs();\nconst saidas = get_outputs();\nleave_challenge();',
    mistakes: [
      {
        code: 'enter_challenge(Challenge.Circuits);\nconnect_components(1, 99);',
        why: 'O destino 99 não existe no circuito.',
      },
    ],
    exercise: 'Monte um XOR só com AND, OR e NOT e confira com submit_circuit().',
  },
  {
    id: 'constraints',
    syntax: 'set_puzzle_cell(x, y, valor);',
    returns: 'boolean',
    example:
      'enter_challenge(Challenge.Sudoku);\nconst n = get_puzzle_size();\nconst v = get_puzzle_cell(0, 0);\nleave_challenge();',
    mistakes: [
      {
        code: 'enter_challenge(Challenge.Sudoku);\nset_puzzle_cell(0, 0, 9);',
        why: 'A grade 4×4 só aceita valores de 1 a 4.',
      },
    ],
    exercise: 'Escreva candidatos(x, y) e um resolvedor recursivo.',
  },
  {
    id: 'arcane_chess',
    syntax: 'play_chess_move([0, 0], [0, 7]);',
    returns: 'boolean',
    example: 'enter_challenge(Challenge.Chess);\nconst lances = get_legal_moves();\nleave_challenge();',
    mistakes: [
      { code: 'enter_challenge(Challenge.Chess);\nget_piece(8, 8);', why: 'O tabuleiro vai de 0 a 7.' },
    ],
    exercise: 'Para mate em um: teste cada lance legal numa cópia do tabuleiro.',
  },
  {
    id: 'automata',
    syntax: 'set_cell(x, y, true);',
    returns: 'boolean',
    example:
      'enter_challenge(Challenge.Automaton);\nset_cell(1, 1, true);\nconst g = advance_generation();\nleave_challenge();',
    mistakes: [
      {
        code: 'enter_challenge(Challenge.Automaton);\nset_cell(-1, 0, true);',
        why: 'A célula está fora do jardim.',
      },
    ],
    exercise: 'Desenhe um bloco 2×2 e confira que ele não muda entre gerações.',
  },
  {
    id: 'admin_automation',
    syntax: 'can_learn_tech("for_range");\nlearn_tech("for_range");',
    returns: 'boolean',
    example: 'if (can_learn_tech("print_tech")) {\n  learn_tech("print_tech");\n}',
    mistakes: [
      { code: 'learn_tech();', why: 'learn_tech() precisa do id do conhecimento.' },
      { code: 'learn_tech("voar");', why: 'O id precisa existir na Árvore do Conhecimento.' },
    ],
    exercise: 'Compre a coleta assim que ela ficar disponível.',
  },
  {
    id: 'orchestration',
    what: [
      'recruit_adventurer("nome") paga o custo normal. run_registered(id, "script") reinicia outro aventureiro com um script registrado.',
      'get_script_state(id) devolve "IDLE", "RUNNING", "COMPLETED", "ERROR" ou null: percorra get_adventurers() e chame run_registered() para quem estiver parado ou com erro.',
    ],
    syntax:
      'recruit_adventurer("Bia");\nrun_registered(2, "coleta");\nget_script_state(2);\nstop_adventurer(2);',
    returns: 'boolean / boolean / string ou null / boolean',
    example:
      'const scripts = get_registered_scripts();\nconst estado = get_script_state(2);\nif (estado) {\n  run_registered(2, "coleta");\n}',
    mistakes: [
      {
        code: 'run_registered(1, "coleta");',
        why: 'O líder não troca o próprio script: atribua a outro aventureiro.',
      },
      { code: 'get_script_state();', why: 'get_script_state() precisa de um ID.' },
    ],
    exercise: 'Reinicie cada aventureiro cujo script terminou com erro.',
  },
  {
    id: 'abyss_portal',
    syntax:
      'enter_abyss();\nget_abyss_depth();\nget_abyss_modifiers();\ncan_descend();\ndescend();\nextract();',
    returns: 'boolean / number ou null / array de string / boolean',
    example:
      'if (enter_abyss()) {\n  const profundidade = get_abyss_depth();\n  const regras = get_abyss_modifiers();\n}\nif (can_descend()) {\n  descend();\n}',
    mistakes: [
      { code: 'descend(2);', why: 'descend() não recebe argumentos: desce um andar por vez.' },
      { code: 'extract(true);', why: 'extract() não recebe argumentos.' },
    ],
    exercise: 'Desça enquanto a vida estiver acima da metade e extraia caso contrário.',
  },
  {
    id: 'endgame_combat',
    syntax:
      'enter_boss_rush("classic");\nenter_arcane_arena("endurance");\ncontinue_endgame();\nget_endgame_stage();',
    returns: 'boolean / number ou null',
    example:
      'if (enter_arcane_arena("classic")) {\n  const etapa = get_endgame_stage();\n  const doses = get_endgame_supplies_left();\n}',
    mistakes: [
      { code: 'continue_endgame(1);', why: 'continue_endgame() não recebe argumentos.' },
      { code: 'get_endgame_stage(0);', why: 'get_endgame_stage() não recebe argumentos.' },
    ],
    exercise: 'Na Arena, só continue quando restar pelo menos uma dose.',
  },
  {
    id: 'dynamic_events',
    what: [
      'Eventos só acontecem quando a guilda os aceita no painel do Portal. get_active_events() devolve os ids ativos; get_event_type, get_event_duration e get_event_modifiers devolvem dados ou null.',
      'Para guardar dados por id numérico, use um Map: as chaves continuam números.',
    ],
    syntax: 'get_active_events();\nget_event_type(id);\nget_event_duration(id);\nget_event_modifiers(id);',
    returns: 'array de number / string ou null / number ou null / array ou null',
    example:
      'const efeitos = new Map();\nconst eventos = get_active_events();\nif (eventos.length > 0) {\n  const primeiro = eventos[0];\n  efeitos.set(primeiro, get_event_duration(primeiro));\n}',
    mistakes: [
      { code: 'get_event_type();', why: 'get_event_type() precisa do ID do evento.' },
      { code: 'get_active_events(1);', why: 'get_active_events() não recebe argumentos.' },
    ],
    exercise: 'Guarde num Map quantos ticks faltam para cada evento ativo.',
  },
];
