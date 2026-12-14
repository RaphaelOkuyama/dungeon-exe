import type { Lesson } from './lessons';

/** Implementação 03: invocações, criaturas algorítmicas e seus sensores. Cada exemplo roda no interpretador real (lessons.test.ts). */
export const LESSONS_03: Lesson[] = [
  {
    id: 'tile_clear',
    title: 'clear_tile()',
    what: [
      'Cada célula da arena tem um modo: de slime (o slime renasce sozinho) ou de invocação (só aceita criaturas que você invocar).',
      'clear_tile() alterna entre os dois: em uma célula com slime, remove o slime e abre espaço; em uma célula de invocação vazia, devolve a célula aos slimes. Se houver uma criatura invocada, ela é removida.',
      'Limpar custa 50 ticks, não devolve materiais e não gera recompensas. O que já estava no chão continua lá.',
    ],
    why: 'Sem clear_tile() não há onde invocar. Ele também é a sua rede de segurança: limpar uma célula vazia a devolve aos slimes, que dão gelatina de graça. Você nunca fica sem recursos para recomeçar.',
    syntax: 'clear_tile()',
    params: 'nenhum',
    returns: 'bool',
    example: 'clear_tile()  # abre espaço para invocar\nclear_tile()  # devolve a célula aos slimes',
    inGame:
      'Membros de uma fusão de golens não podem ser limpos: derrote o colosso. Fora isso, qualquer célula pode ser limpa.',
    realWorld:
      'É a ideia de liberar memória ou reiniciar um recurso: antes de reutilizar um espaço, você precisa limpá-lo.',
    mistakes: [
      { code: 'clear_tile', why: 'Sem parênteses é só o nome da função. Escreva clear_tile().' },
      { code: 'clear_tile(1)', why: 'clear_tile() não recebe argumentos.' },
    ],
    relations: ['summon_basic', 'attack'],
    exercise:
      'Limpe uma célula, espere um pouco e limpe de novo. O que aconteceu com o slime? Quanto tempo gastou?',
  },
  {
    id: 'summon_basic',
    title: 'summon() e can_summon()',
    what: [
      'summon(criatura) invoca uma criatura na célula atual. O argumento é uma constante como Enemy.Skeleton. Os materiais são cobrados de uma vez, só se tudo estiver certo.',
      'can_summon(criatura) responde True ou False sem gastar nada além de 1 tick: há tecnologia, superfície certa, espaço livre e materiais suficientes?',
      'Se a invocação não for possível, summon() devolve False, não cobra nada e custa só 1 tick. Se for possível, devolve True e leva 150 ticks.',
    ],
    why: 'É a porta para as criaturas com regras próprias. Cada uma exige um raciocínio diferente para render bem.',
    syntax: 'summon(Enemy.Skeleton)\ncan_summon(Enemy.Skeleton)',
    params:
      'criatura: Enemy.Skeleton, Enemy.CrystalElemental, Enemy.Golem, Enemy.EnergyElemental ou Enemy.RuneGuardian',
    returns: 'bool',
    example: 'clear_tile()\nif can_summon(Enemy.Skeleton):\n    summon(Enemy.Skeleton)',
    inGame:
      'Slimes não podem ser invocados. A criatura invocada passa por MATERIALIZING e só depois pode ser atacada.',
    realWorld:
      'Verificar antes de agir (pré-condições) evita erros: é como checar se há saldo antes de pagar.',
    mistakes: [
      { code: 'summon(Skeleton)', why: 'Skeleton sozinho não existe. A constante é Enemy.Skeleton.' },
      { code: 'summon()', why: 'summon() precisa saber qual criatura: summon(Enemy.Skeleton).' },
      { code: 'summon(1)', why: 'O argumento tem de ser uma criatura, como Enemy.Skeleton.' },
    ],
    relations: ['tile_clear', 'skeleton'],
    exercise: 'Chame can_summon() antes de summon() em um loop. O que muda quando faltam materiais?',
  },
  {
    id: 'skeleton',
    title: 'Esqueleto: adjacência',
    what: [
      'Esqueletos que ficam lado a lado compartilham energia necromântica: cada vizinho cardinal (norte, sul, leste, oeste) reduz o dano que o esqueleto sofre. Diagonais não contam.',
      'A vizinhança é física: a borda da arena não é "circular" para essa regra, mesmo que o guerreiro possa andar de um lado ao outro. O esqueleto de uma ponta não é vizinho do esqueleto da ponta oposta.',
      'A vida guardada de cada esqueleto nunca é recalculada. O que muda é o dano efetivo de cada golpe, conforme os vizinhos que existem naquele momento.',
      'Um esqueleto custa 2 gelatinas e rende 3 ossos e 2 moedas. Ossos pagam os próximos conhecimentos.',
    ],
    why: 'Mostra que o espaço importa: onde você coloca as coisas muda o custo de lidar com elas. Pense em como dispor esqueletos para que nenhum fortaleça o outro.',
    syntax: 'summon(Enemy.Skeleton)',
    params: 'nenhum além da criatura',
    returns: 'bool',
    example:
      'clear_tile()\nwhile True:\n    if can_summon(Enemy.Skeleton):\n        summon(Enemy.Skeleton)\n    if can_attack():\n        attack()\n    if can_collect():\n        collect()',
    inGame:
      'Quando um esqueleto tem 4 vizinhos ele aguenta bem mais golpes. Uma formação sem esqueletos adjacentes elimina o bônus de resistência.',
    realWorld:
      'Vizinhança em grade aparece em jogos de tabuleiro, planilhas, mapas e processamento de imagens.',
    mistakes: [
      { code: 'summon(Enemy.Skelton)', why: 'Enemy.Skelton não existe. Confira a grafia: Enemy.Skeleton.' },
      { code: 'summon(Enemy.Skeleton, 2)', why: 'summon() recebe uma única criatura.' },
    ],
    relations: ['summon_basic', 'circle'],
    exercise:
      'Invoque dois esqueletos lado a lado e conte quantos golpes cada um aguenta. Depois tente separá-los. Como arrumar vários sem que nenhum toque outro?',
  },
  {
    id: 'circle',
    title: 'prepare_circle()',
    what: [
      'Um círculo mágico é uma superfície especial. Elementais e construtos só podem ser invocados em células com círculo.',
      'prepare_circle() desenha o círculo na célula atual e leva 100 ticks. Repetir não faz nada e custa só 1 tick: o círculo não se acumula.',
      'O círculo fica na célula mesmo depois de limpá-la ou de a criatura ser derrotada.',
    ],
    why: 'Prepara o terreno: como arar o solo antes de plantar. Uma preparação cara só vale se for feita uma vez e reaproveitada.',
    syntax: 'prepare_circle()',
    params: 'nenhum',
    returns: 'None',
    example: 'clear_tile()\nprepare_circle()',
    inGame:
      'O conhecimento custa 10 ossos, que vêm dos esqueletos. Sem ele, só esqueletos podem ser invocados.',
    realWorld:
      'Configurar o ambiente antes de rodar o programa é um passo comum: instalar, preparar, só então executar.',
    mistakes: [
      { code: 'prepare_circle', why: 'Sem parênteses é só o nome. Escreva prepare_circle().' },
      { code: 'prepare_circle(1)', why: 'prepare_circle() não recebe argumentos.' },
    ],
    relations: ['crystal', 'skeleton'],
    exercise: 'Chame prepare_circle() duas vezes na mesma célula. Quanto tempo a segunda chamada levou?',
  },
  {
    id: 'tile_sense',
    title: 'get_tile_type()',
    what: [
      'get_tile_type() responde qual é a superfície da célula atual: Tile.Stone (pedra comum) ou Tile.Circle (círculo mágico).',
      'Com ela você só prepara o círculo quando ele ainda não existe, em vez de gastar 1 tick toda vez.',
    ],
    why: 'Sensores permitem decidir com informação, não por tentativa e erro.',
    syntax: 'get_tile_type()',
    params: 'nenhum',
    returns: 'Tile.Stone ou Tile.Circle',
    example: 'if get_tile_type() == Tile.Stone:\n    prepare_circle()',
    inGame: 'Útil ao percorrer a arena preparando só as células que faltam.',
    realWorld: 'Verificar o estado de um recurso antes de modificá-lo evita trabalho repetido.',
    mistakes: [
      {
        code: 'if get_tile_type() == Stone:\n    attack()',
        why: 'Stone sozinho não existe. A constante é Tile.Stone.',
      },
      { code: 'get_tile_type(1)', why: 'get_tile_type() não recebe argumentos.' },
    ],
    relations: ['circle'],
    exercise: 'Percorra a arena e prepare círculos apenas onde get_tile_type() == Tile.Stone.',
  },
  {
    id: 'cost_sense',
    title: 'get_cost()',
    what: [
      'get_cost(criatura) devolve um dicionário com o preço da invocação, por exemplo {Resource.Gelatin: 2}.',
      'Você pode consultar um recurso específico com cost[Resource.Gelatin] e comparar com o que tem.',
    ],
    why: 'Dicionários guardam pares chave-valor. Aqui a chave é o tipo de recurso e o valor é a quantidade.',
    syntax: 'cost = get_cost(Enemy.Skeleton)\ncost[Resource.Gelatin]',
    params: 'criatura: Enemy.*',
    returns: 'dicionário {Resource.*: quantidade}',
    example:
      'cost = get_cost(Enemy.Skeleton)\nneed = cost[Resource.Gelatin]\nif get_resource(Resource.Gelatin) >= need:\n    clear_tile()',
    inGame: 'Custa 2 ticks. Planeje a produção sabendo quanto cada etapa vai gastar.',
    realWorld: 'Tabelas de preços e inventários são dicionários em quase todo sistema real.',
    mistakes: [
      {
        code: 'cost = get_cost(Enemy.Skeleton)\nneed = cost[Resource.Bones]',
        why: 'Esqueletos não custam ossos: a chave não está no dicionário.',
      },
      { code: 'get_cost()', why: 'get_cost() precisa de uma criatura.' },
    ],
    relations: ['summon_basic', 'dicts'],
    exercise: 'Some o custo total de gelatina de quatro esqueletos usando get_cost().',
  },
  {
    id: 'crystal',
    title: 'Elemental de Cristal: dependências',
    what: [
      'O Elemental de Cristal exige um círculo mágico na célula e consome 3 gelatinas e 2 ossos. Os ossos vêm dos esqueletos e a gelatina dos slimes.',
      'Ele leva 200 ticks para materializar. Antes disso não pode ser atacado: um golpe cedo demais é um golpe no vazio.',
      'Rende 3 cristais e 3 moedas. Cristais pagam golens, elementais de energia, guardiões e vários sensores.',
      'Ele pode ter uma ressonância: se ao ser derrotado houver um esqueleto na posição pedida, os cristais triplicam.',
    ],
    why: 'Mostra cadeias de produção: para ter cristais você precisa de ossos, que precisam de gelatina. Quem planeja o estoque produz mais.',
    syntax: 'summon(Enemy.CrystalElemental)',
    params: 'criatura: Enemy.CrystalElemental',
    returns: 'bool',
    example:
      'clear_tile()\nprepare_circle()\nif can_summon(Enemy.CrystalElemental):\n    summon(Enemy.CrystalElemental)',
    inGame: 'Produzir em lotes, com estoque controlado, evita ficar parado esperando material.',
    realWorld: 'Linhas de produção, cadeias de suprimento e pipelines de dados são grafos de dependências.',
    mistakes: [
      { code: 'summon(Enemy.Crystal)', why: 'Enemy.Crystal não existe. O nome é Enemy.CrystalElemental.' },
      { code: 'prepare_circle(1)', why: 'prepare_circle() não recebe argumentos.' },
    ],
    relations: ['circle', 'skeleton', 'resonance'],
    exercise: 'Descubra quantos esqueletos precisa invocar para pagar um elemental. Que material sobra?',
  },
  {
    id: 'creature_state',
    title: 'get_enemy_state(): materialização',
    what: [
      'Toda criatura invocada passa por estados: Materializing (ainda se formando), Ready (pronta), Failed (a invocação deu errado), Defeated (derrotada, com recompensa no chão) e Empty (vazia).',
      'get_enemy_state() devolve um desses valores como EnemyState.Ready, EnemyState.Failed e assim por diante. Slimes vivos aparecem como Ready.',
      'Só criaturas Ready podem ser atacadas. Atacar enquanto materializa ou em uma criatura defeituosa é um golpe no vazio.',
    ],
    why: 'Estados e validação: antes de agir, confira em que situação o objeto está. É a base de máquinas de estados e tratamento de falhas.',
    syntax: 'get_enemy_state()',
    params: 'nenhum',
    returns: 'EnemyState.Empty | Materializing | Ready | Failed | Defeated | FusionMember',
    example:
      'if get_enemy_state() == EnemyState.Ready:\n    attack()\nif get_enemy_state() == EnemyState.Failed:\n    clear_tile()',
    inGame: 'Custa 1 tick. Use-o para esperar a materialização sem gastar golpes.',
    realWorld: 'Requisições de rede passam por estados parecidos: pendente, concluída, falhou.',
    mistakes: [
      {
        code: 'if get_enemy_state() == Ready:\n    attack()',
        why: 'Ready sozinho não existe. A constante é EnemyState.Ready.',
      },
      { code: 'get_enemy_state(1)', why: 'get_enemy_state() não recebe argumentos.' },
    ],
    relations: ['golem', 'crystal'],
    exercise:
      'Escreva um loop que espera (com wait ou sensores) até a criatura estar pronta e só então ataca.',
  },
  {
    id: 'golem',
    title: 'Golem de Fusão: matrizes e falhas',
    what: [
      'Golens custam 2 gelatinas e 1 cristal e exigem círculo. 15% das invocações saem defeituosas (estado Failed): o resultado é decidido no instante da invocação e não muda ao salvar e recarregar.',
      'Um golem defeituoso não pode ser atacado. Para substituí-lo, use clear_tile() e invoque outro: os materiais da primeira tentativa se perdem.',
      'Quando um quadrado completo (2×2 ou maior, até 6×6) de golens prontos existe e você ataca um deles, todos se fundem em um Golem Colossal. Ele tem vida compartilhada (20 por golem) e a recompensa é única: n³ núcleos de pedra na célula âncora (canto sudoeste).',
      'Se vários quadrados se sobrepõem, vence o maior que contém o golem atacado; em empate, o de menor (y, x). Quadrados não atravessam as bordas físicas da arena.',
    ],
    why: 'Mostra que organizar dados em matrizes e validar cada célula compensa: um quadrado 4×4 rende 64 núcleos, contra 16 de golens isolados.',
    syntax: 'summon(Enemy.Golem)',
    params: 'criatura: Enemy.Golem',
    returns: 'bool',
    example:
      'for i in range(4):\n    if get_enemy_state() == EnemyState.Failed:\n        clear_tile()\n    if can_summon(Enemy.Golem):\n        summon(Enemy.Golem)\n    move(East)',
    inGame:
      'Membros da fusão ficam no estado FusionMember e não podem ser limpos. Derrotar o colosso paga uma vez só.',
    realWorld: 'Validar uma região inteira de uma matriz é comum em imagens, jogos de tabuleiro e planilhas.',
    mistakes: [
      {
        code: 'summon(Enemy.Golem())',
        why: 'Enemy.Golem é uma constante, não uma função: não use parênteses nela.',
      },
      { code: 'for i in range(3)\n    summon(Enemy.Golem)', why: 'Falta o ":" depois de range(3).' },
    ],
    relations: ['creature_state', 'fusion_sense', 'for_range'],
    exercise: 'Monte um quadrado 2×2. Quantos núcleos rende fundido? E se você derrotar cada golem sozinho?',
  },
  {
    id: 'fusion_sense',
    title: 'is_fused() e get_fusion_size()',
    what: [
      'is_fused() responde se o golem da célula atual faz parte de uma fusão. get_fusion_size() devolve o lado do quadrado (2, 3...) ou 0.',
      'Eles não dizem onde formar a fusão: planejar o quadrado continua sendo problema seu.',
    ],
    why: 'Sensores específicos permitem confirmar o efeito de um algoritmo sem adivinhar.',
    syntax: 'is_fused()\nget_fusion_size()',
    params: 'nenhum',
    returns: 'bool / int',
    example: 'if is_fused():\n    n = get_fusion_size()\n    attack()',
    inGame: 'Custam 1 tick cada. A fusão só se forma quando um golem do quadrado é atacado.',
    realWorld: 'Depurar é medir: sensores e logs confirmam o que o programa realmente fez.',
    mistakes: [
      { code: 'is_fused(East)', why: 'is_fused() não recebe argumentos.' },
      { code: 'get_fusion_size(2)', why: 'get_fusion_size() não recebe argumentos.' },
    ],
    relations: ['golem'],
    exercise: 'Imprima o tamanho da fusão logo depois do primeiro ataque a um quadrado completo.',
  },
  {
    id: 'measure',
    title: 'measure(): medição',
    what: [
      'measure() mede uma propriedade especial da criatura da célula atual: a intensidade de um Elemental de Energia ou o valor rúnico (0 a 9) de um Guardião Rúnico, desde que esteja pronto.',
      'Em qualquer outro caso devolve None. Ele custa 2 ticks e não existe uma função que revele o maior valor da arena inteira: você precisa guardar o que mediu e comparar.',
    ],
    why: 'Medir, guardar e comparar é a base de busca pelo máximo, ordenação e quase todo algoritmo que processa dados.',
    syntax: 'valor = measure()',
    params: 'nenhum',
    returns: 'int ou None',
    example: 'v = measure()\nif v != None:\n    attack()',
    inGame: 'Compare o custo de medir tudo com o ganho de derrotar na ordem certa.',
    realWorld: 'Buscar o maior valor de uma lista é um dos problemas clássicos de programação.',
    mistakes: [
      {
        code: 'v = measure()\nif v > 5:\n    attack()',
        why: 'Se não há o que medir, measure() devolve None, e comparar None com um número é um erro. Teste v != None antes.',
      },
      { code: 'measure(1, 2)', why: 'measure() recebe no máximo uma direção.' },
    ],
    relations: ['energy', 'swap', 'measure_adjacent'],
    exercise: 'Meça todas as células e guarde a maior intensidade. Em quantos ticks você terminou?',
  },
  {
    id: 'measure_adjacent',
    title: 'measure(direção)',
    what: [
      'Com Medição adjacente, measure(East) mede a criatura da célula vizinha sem precisar andar até lá.',
      'A vizinhança é física: não atravessa a borda da arena. Se não há vizinho ou criatura pronta, devolve None.',
    ],
    why: 'Comparar dois vizinhos sem se mover reduz movimentos: é uma otimização típica.',
    syntax: 'measure(North)',
    params: 'direção: North, South, East ou West',
    returns: 'int ou None',
    example: 'a = measure()\nb = measure(East)\nif a != None:\n    attack()',
    inGame: 'Útil na ordenação dos guardiões: compare dois vizinhos antes de decidir trocar.',
    realWorld: 'Algoritmos de ordenação comparam elementos vizinhos repetidamente.',
    mistakes: [
      { code: 'measure(Left)', why: 'Left não existe. As direções são North, South, East e West.' },
      { code: 'measure(East, West)', why: 'measure() recebe no máximo uma direção.' },
    ],
    relations: ['measure', 'swap'],
    exercise: 'Compare o valor da célula atual com o do vizinho leste sem se mover.',
  },
  {
    id: 'energy',
    title: 'Elemental de Energia: prioridades',
    what: [
      'Cada Elemental de Energia tem uma intensidade arcana entre 7 e 15, sorteada na invocação e que nunca muda. Só measure() revela esse valor.',
      'Ele rende moedas e energia arcana igual à intensidade. Se houver pelo menos 4 elementais prontos na arena e você derrotar um com a intensidade máxima entre eles, a energia vale 4 vezes. Empates no máximo também recebem o bônus.',
      'Criaturas ainda materializando não contam. Derrotar fora de ordem só rende o valor normal e não prejudica o resto da campanha.',
    ],
    why: 'A ordem importa: quem encontra o máximo antes de agir ganha mais. Comparar custo de medir com ganho do bônus é parte do desafio.',
    syntax: 'summon(Enemy.EnergyElemental)',
    params: 'criatura: Enemy.EnergyElemental',
    returns: 'bool',
    example:
      'best = 0\nfor i in range(9):\n    v = measure()\n    if v != None:\n        if v > best:\n            best = v\n    move(East)',
    inGame:
      'Estratégias: derrotar na ordem do percurso, buscar o maior, guardar as medições em listas ou dicionários e reutilizá-las.',
    realWorld: 'Filas de prioridade e escalonadores sempre escolhem o próximo item pelo maior valor.',
    mistakes: [
      { code: 'summon(Enemy.Energy)', why: 'Enemy.Energy não existe. O nome é Enemy.EnergyElemental.' },
      {
        code: 'v = measure()\nif v < 3:\n    attack()',
        why: 'Se não há criatura, measure() devolve None e None < 3 não é permitido. Teste v != None primeiro.',
      },
    ],
    relations: ['measure', 'lists'],
    exercise:
      'Invoque cinco elementais, meça todos e derrote o mais intenso primeiro. Quanto a energia valeu?',
  },
  {
    id: 'swap',
    title: 'swap(): trocas',
    what: [
      'swap(direção) troca o Guardião Rúnico da célula atual com o da célula vizinha naquela direção. Os dois precisam estar prontos.',
      'A troca é atômica: as duas criaturas mantêm identidade e valor, só mudam de lugar. Não atravessa a borda da arena e custa 100 ticks. Trocas inválidas custam 1 tick e não fazem nada.',
    ],
    why: 'Ordenar com trocas de vizinhos é a ideia por trás da ordenação por bolha: compare dois elementos e, se estiverem na ordem errada, troque.',
    syntax: 'swap(East)',
    params: 'direção: North, South, East ou West',
    returns: 'None',
    example: 'if measure() != None:\n    swap(East)',
    inGame: 'Trocas demoram: planejar poucas e boas trocas economiza muito tempo.',
    realWorld: 'Trocar dois elementos é o passo básico de quase todo algoritmo de ordenação.',
    mistakes: [
      { code: 'swap()', why: 'swap() precisa de uma direção, como swap(East).' },
      { code: 'swap(Up)', why: 'Up não existe. As direções são North, South, East e West.' },
    ],
    relations: ['measure', 'rune'],
    exercise: 'Com dois guardiões lado a lado, coloque-os em ordem crescente usando measure() e swap().',
  },
  {
    id: 'rune',
    title: 'Guardião Rúnico: ordenação',
    what: [
      'Cada Guardião Rúnico carrega um valor de 0 a 9 sorteado na invocação. Um tabuleiro está ordenado quando os valores não decrescem do oeste para o leste e do sul para o norte, ao mesmo tempo. Repetidos são permitidos.',
      'Ordenar só cada linha não basta: as colunas também precisam estar em ordem. Uma estratégia clássica é ordenar todas as linhas e depois todas as colunas.',
      'Quando o tabuleiro completo (todas as células da arena, ao menos 2×2) está ordenado e todos os guardiões estão prontos, atacar um deles dispara uma reação em cadeia: uma única recompensa de runas igual ao número de guardiões vezes um multiplicador do tamanho da arena.',
      'Se o tabuleiro não estiver ordenado, o ataque derrota só um guardião e rende pouco.',
    ],
    why: 'Mostra o valor de ordenar dados: o mesmo conjunto de peças rende muito mais quando está organizado.',
    syntax: 'summon(Enemy.RuneGuardian)',
    params: 'criatura: Enemy.RuneGuardian',
    returns: 'bool',
    example:
      'a = measure()\nmove(East)\nb = measure()\nif a != None:\n    if b != None:\n        if a > b:\n            swap(West)',
    inGame:
      'Não existe função de ordenar tudo: você escreve o algoritmo. Guardar valores em listas e evitar medições repetidas reduz o tempo.',
    realWorld: 'Ordenação é a operação mais comum em bancos de dados, buscas e relatórios.',
    mistakes: [
      { code: 'summon(Enemy.Guardian)', why: 'Enemy.Guardian não existe. O nome é Enemy.RuneGuardian.' },
      { code: 'swap(West, East)', why: 'swap() recebe uma única direção.' },
    ],
    relations: ['swap', 'measure', 'golem'],
    exercise:
      'Ordene um tabuleiro 2×2 de guardiões e ative a reação em cadeia. Quantas trocas foram necessárias?',
  },
  {
    id: 'resonance',
    title: 'get_synergy(): ressonância',
    what: [
      'Alguns Elementais de Cristal pedem uma ressonância: uma criatura (hoje, um Esqueleto) em uma posição vizinha. get_synergy() devolve uma tupla (criatura, (x, y)) ou None se não houver.',
      'Se, no momento em que o elemental for derrotado, houver um esqueleto pronto naquela posição, os cristais triplicam. Cada ressonância só é consumida uma vez.',
      'Você pode desempacotar o resultado: kind, pos = get_synergy() e depois x, y = pos.',
    ],
    why: 'Uma tupla agrupa valores relacionados. Desempacotar extrai cada parte. Policultura: criaturas diferentes juntas rendem mais.',
    syntax: 's = get_synergy()\nkind, pos = s\nx, y = pos',
    params: 'nenhum',
    returns: '(Enemy.*, (x, y)) ou None',
    example:
      's = get_synergy()\nif s != None:\n    kind, pos = s\n    x, y = pos\n    if kind == Enemy.Skeleton:\n        attack()',
    inGame: 'A posição pedida é sempre um vizinho cardinal físico do elemental, dentro da arena.',
    realWorld:
      'Retornar vários valores como tupla é comum: coordenadas, pares chave-valor, resultados com status.',
    mistakes: [
      {
        code: 's = get_synergy()\nx, y = s',
        why: 'Se não há ressonância, s é None e não pode ser desempacotado; se há, é uma tupla de 2 itens (criatura, posição), mas desempacotar em x, y não é o formato certo.',
      },
      { code: 'get_synergy(East)', why: 'get_synergy() não recebe argumentos.' },
    ],
    relations: ['crystal', 'tuples'],
    exercise:
      'Descubra a posição pedida, invoque um esqueleto lá e derrote o elemental. Quantos cristais ganhou?',
  },
];
