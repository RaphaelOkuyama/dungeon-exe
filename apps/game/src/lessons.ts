/** Grimório: uma página por conhecimento. O id é o id da tecnologia que a revela. */
export interface Lesson {
  id: string;
  title: string;
  /** O que é. */
  what: string[];
  /** Por que existe / para que serve. */
  why: string;
  syntax: string;
  params: string;
  returns: string;
  /** Exemplo que usa SOMENTE o que já foi liberado até esta página (testado). */
  example: string;
  inGame: string;
  realWorld: string;
  /** Cada erro comum realmente falha ao rodar (testado). */
  mistakes: { code: string; why: string }[];
  relations: string[];
  exercise: string;
}

import { LEGACY_LANGUAGE, type AvailableLanguage } from '@dungeon/scripting';
import { LESSONS_03 } from './lessons03';
import { JAVASCRIPT_PAGES, type JavaScriptPage } from './lessonsJavaScript';
import { JAVASCRIPT_GAMEPLAY_PAGES } from './lessonsJavaScriptGameplay';
import { JAVA_PAGES } from './lessonsJava';
import { JAVA_GAMEPLAY_PAGES } from './lessonsJavaGameplay';
import { CSHARP_PAGES } from './lessonsCSharp';
import { CSHARP_GAMEPLAY_PAGES } from './lessonsCSharpGameplay';
import { GO_PAGES } from './lessonsGo';
import { GO_GAMEPLAY_PAGES } from './lessonsGoGameplay';
import { C_PAGES } from './lessonsC';
import { C_GAMEPLAY_PAGES } from './lessonsCGameplay';
import { CPP_PAGES } from './lessonsCpp';
import { CPP_GAMEPLAY_PAGES } from './lessonsCppGameplay';
import { RUST_PAGES } from './lessonsRust';
import { RUST_GAMEPLAY_PAGES } from './lessonsRustGameplay';
import { LESSONS_04 } from './lessons04';
import { LESSONS_05 } from './lessons05';
import { LESSONS_06 } from './lessons06';
import { LESSONS_07 } from './lessons07';
import { LESSONS_08 } from './lessons08';
import { LESSONS_09 } from './lessons09';
import { LESSONS_10 } from './lessons10';
import { LESSONS_11 } from './lessons11';
import { LESSONS_13 } from './lessons13';

const BASE_LESSONS: Lesson[] = [
  {
    id: 'attack',
    title: 'attack()',
    what: [
      'Uma chamada de função é um pedido: você escreve o nome da função seguido de parênteses e o computador executa aquele comportamento.',
      'attack() manda o guerreiro golpear o inimigo da célula onde ele está. A espada causa 10 de dano e o slime tem 10 de vida.',
      'O código roda de cima para baixo, uma instrução por vez, e cada ação gasta tempo: o ataque leva 100 ticks (1 segundo a 1x). Atacar onde não há ninguém gasta 40 ticks e não rende nada.',
    ],
    why: 'É a sua primeira ferramenta: derrotar slimes gera moedas, gelatina e experiência, que pagam todo o resto da Árvore.',
    syntax: 'attack()',
    params: 'nenhum',
    returns: 'None',
    example: 'attack()',
    inGame:
      'A primeira vitória rende 1 moeda na hora. Depois, o slime deixa o prêmio no chão e é preciso coletar.',
    realWorld:
      'Chamar funções é a base de qualquer programa: enviar um e-mail, desenhar na tela, tocar um som.',
    mistakes: [
      {
        code: 'attack',
        why: 'Sem parênteses o computador só enxerga o nome, não a chamada. Escreva attack().',
      },
      { code: 'atack()', why: 'Erro de digitação: a função atack não existe. O jogo sugere attack().' },
      { code: 'attack(1, 2)', why: 'attack() recebe no máximo o id de um alvo.' },
    ],
    relations: ['collect', 'while'],
    exercise:
      'Escreva attack() duas vezes seguidas. O que acontece com o segundo golpe se o slime ainda não renasceu?',
  },
  {
    id: 'collect',
    title: 'collect()',
    what: [
      'Depois de derrotado, o slime deixa moedas e gelatina no chão da célula. collect() recolhe tudo o que estiver lá, de uma vez.',
      'As instruções executam na ordem em que estão escritas: primeiro o golpe, depois a coleta. Se não houver nada no chão, collect() custa só 1 tick e não faz nada.',
    ],
    why: 'Sem coletar, o prêmio fica no chão. Coletar transforma vitórias em moedas para comprar conhecimento.',
    syntax: 'collect()',
    params: 'nenhum',
    returns: 'None',
    example: 'attack()\ncollect()',
    inGame: 'Cada ciclo na célula inicial rende 1 moeda e 1 gelatina. Coletar leva 50 ticks.',
    realWorld:
      'Em programas reais, "pegar o resultado" de uma operação é um passo separado de "executar a operação".',
    mistakes: [
      { code: 'attack() collect()', why: 'Cada instrução precisa ficar em sua própria linha.' },
      { code: 'collect(1)', why: 'collect() não recebe argumentos.' },
    ],
    relations: ['attack', 'while'],
    exercise: 'Rode attack() e collect() cinco vezes e junte 5 moedas para comprar while.',
  },
  {
    id: 'while',
    title: 'while',
    what: [
      'Repetição é fazer a mesma coisa várias vezes sem reescrever o código. while repete um bloco enquanto a condição for verdadeira.',
      'True significa "verdadeiro". Uma condição sempre verdadeira nunca termina: o guerreiro trabalha até você pausar ou interromper.',
      'Os dois-pontos (:) no fim da linha abrem um bloco; as linhas do bloco ficam indentadas (4 espaços). É a indentação que diz o que pertence ao while.',
      'Cada volta confere a condição, o que custa 1 tick, então um loop sem ações não congela o jogo.',
    ],
    why: 'Automatiza o trabalho repetitivo. É o primeiro passo para o computador trabalhar por você.',
    syntax: 'while condição:\n    instruções',
    params: 'condição: qualquer expressão (True repete sempre)',
    returns: '-',
    example: 'while True:\n    attack()\n    collect()',
    inGame:
      'Com while True o guerreiro farma sozinho; observe moedas e gelatina crescendo e use 1x–16x para acelerar.',
    realWorld:
      'Servidores web, jogos e sistemas de monitoramento rodam em um loop que só termina quando o programa é fechado.',
    mistakes: [
      { code: 'while True\n    attack()', why: "Faltam os dois-pontos ':' no fim da linha do while." },
      { code: 'while True:\nattack()', why: 'As instruções do bloco precisam estar indentadas.' },
    ],
    relations: ['attack', 'collect', 'for_range'],
    exercise: 'Deixe o loop rodando por 30 segundos a 4x e compare as moedas com o que você faria à mão.',
  },
  {
    id: 'enemy_sense',
    title: 'Sensor de inimigo',
    what: [
      'Sensores são funções que apenas perguntam algo ao mundo, sem agir. Elas custam 1 tick, bem menos que uma ação.',
      'enemy_nearby() responde True se há um slime vivo na célula atual. can_attack() e can_collect() respondem se a ação renderia algo. get_enemy_type() devolve Enemy.Slime (ou None, ou outra criatura quando houver) e get_enemy_health() devolve a vida do inimigo (ou None).',
      'Uma condição pode ser a chamada de um sensor: while enemy_nearby(): repete enquanto houver inimigo.',
    ],
    why: 'Atacar o vazio custa 40 ticks. Perguntar custa 1. Quem pergunta antes de agir desperdiça menos tempo.',
    syntax: 'enemy_nearby()\ncan_attack()\ncan_collect()\nget_enemy_type()\nget_enemy_health()',
    params: 'nenhum',
    returns: 'bool (os dois primeiros), texto ou None, inteiro ou None',
    example: 'while enemy_nearby():\n    attack()\n    collect()',
    inGame: 'O laço acima termina assim que o slime morre, sem nunca atacar o vazio.',
    realWorld:
      'Programas leem sensores o tempo todo: temperatura, GPS, estoque, saldo — e decidem com base neles.',
    mistakes: [
      {
        code: 'while enemy_nearby:\n    attack()',
        why: 'Sem parênteses, enemy_nearby é só o nome da função, não a pergunta.',
      },
      { code: 'enemy_nearby(1)', why: 'Os sensores não recebem argumentos.' },
    ],
    relations: ['if', 'while'],
    exercise: 'Escreva um laço que ataque só enquanto houver slime e conte quantas moedas isso rende.',
  },
  {
    id: 'if',
    title: 'if',
    what: [
      'if executa um bloco somente se a condição for verdadeira. É a primeira decisão do seu programa.',
      'A condição é qualquer expressão. Em Python, 0, None, texto vazio e coleções vazias contam como falso; quase todo o resto conta como verdadeiro.',
      'A condição custa 1 tick avaliada, mais o custo de qualquer sensor dentro dela.',
    ],
    why: 'Sem decisões o código faz sempre a mesma coisa. Com if ele reage ao mundo.',
    syntax: 'if condição:\n    instruções',
    params: 'condição',
    returns: '-',
    example: 'while True:\n    if enemy_nearby():\n        attack()\n        collect()',
    inGame:
      'Objetivo "Primeira decisão": use um sensor, ataque só quando houver inimigo e nunca ataque o vazio.',
    realWorld: 'Todo "se o usuário clicar", "se o pagamento falhar" ou "se a bateria acabar" é um if.',
    mistakes: [
      { code: 'if enemy_nearby()\n    attack()', why: "Faltam os dois-pontos ':' no fim da linha do if." },
      { code: 'if enemy_nearby():\nattack()', why: 'O bloco do if precisa estar indentado.' },
    ],
    relations: ['enemy_sense', 'else_elif', 'compare', 'bool_ops'],
    exercise: 'Faça o guerreiro coletar somente quando can_collect() for verdadeiro.',
  },
  {
    id: 'movement',
    title: 'move() e direções',
    what: [
      'A arena é uma grade de células. A célula inicial é (0, 0); East aumenta x e North aumenta y. West e South diminuem.',
      'move(direção) leva o guerreiro uma célula naquela direção e custa 20 ticks. As bordas são circulares: sair pela direita faz reaparecer na esquerda.',
      'Cada célula tem seu próprio slime, com respawn e prêmio próprios. attack() e collect() sempre agem na célula atual.',
      'can_move(direção) pergunta se aquele passo levaria a outra célula (em arena 1×1 não leva).',
    ],
    why: 'Células diferentes pagam mais (2 moedas fora da origem) e têm slimes em momentos diferentes. Explorar compensa.',
    syntax: 'move(North)\nmove(South)\nmove(East)\nmove(West)\ncan_move(direção)',
    params: 'direção: North, South, East ou West',
    returns: 'None (can_move: bool)',
    example: 'while True:\n    attack()\n    collect()\n    move(East)',
    inGame: 'Compre a Arena 2×2 para ter 4 células. Em 1×1 mover volta para a mesma célula.',
    realWorld:
      'Robôs, drones e jogos usam coordenadas e direções. Mapas que "dão a volta" aparecem em jogos clássicos como Pac-Man.',
    mistakes: [
      { code: 'move(1)', why: 'move() espera uma direção: North, South, East ou West.' },
      { code: 'move()', why: 'move() precisa de uma direção.' },
      { code: 'move(Leste)', why: 'O nome é East, em inglês e com inicial maiúscula.' },
    ],
    relations: ['arena2', 'pos_sense', 'variables'],
    exercise: 'Compre a Arena 2×2 e escreva um laço que ande em quadrado pelas 4 células.',
  },
  {
    id: 'else_elif',
    title: 'else e elif',
    what: [
      'else executa um bloco quando o if anterior não rodou. elif ("senão, se") testa uma nova condição quando a anterior falhou.',
      'Apenas um dos blocos de uma cadeia if/elif/else executa.',
    ],
    why: 'Evita escrever duas condições opostas e garante que exatamente um caminho seja seguido.',
    syntax: 'if condição:\n    ...\nelif outra:\n    ...\nelse:\n    ...',
    params: 'condição (no elif)',
    returns: '-',
    example:
      'while True:\n    if enemy_nearby():\n        attack()\n    elif can_collect():\n        collect()\n    else:\n        move(East)',
    inGame:
      'Ataca se há inimigo, coleta se há prêmio e, caso contrário, segue em frente: nenhuma ação é desperdiçada.',
    realWorld: 'Classificações e menus são cadeias de if/elif/else: "nota ≥ 7 aprovado, senão recuperação".',
    mistakes: [
      { code: 'else:\n    attack()', why: 'O else precisa vir logo depois de um if (ou elif).' },
      {
        code: 'while True:\n    if enemy_nearby():\n        attack()\n    else\n        collect()',
        why: "Faltam os dois-pontos ':' depois do else.",
      },
    ],
    relations: ['if', 'compare'],
    exercise: 'Acrescente um segundo elif que só rode se can_attack() for verdadeiro.',
  },
  {
    id: 'arena2',
    title: 'Arena 2×2',
    what: [
      'A arena passa a ter 4 células: (0,0), (1,0), (0,1) e (1,1). Seus recursos, tecnologias e a célula inicial continuam como estavam.',
      'As células novas nascem com um slime cada, sem prêmio extra: expandir não dá recompensa duplicada.',
    ],
    why: 'Mais células significam mais slimes disponíveis ao mesmo tempo e um motivo real para programar movimento.',
    syntax: 'get_width() e get_height() informam o tamanho (com Sensores de posição)',
    params: '-',
    returns: '-',
    example:
      'while True:\n    attack()\n    collect()\n    move(East)\n    attack()\n    collect()\n    move(North)\n    attack()\n    collect()\n    move(West)\n    attack()\n    collect()\n    move(South)',
    inGame:
      'Objetivo "Explorador": visite as 4 células em uma única execução. Ative "Coordenadas" sobre a arena para ver (x, y).',
    realWorld: 'Grades 2D representam tabuleiros, planilhas, imagens (pixels) e mapas de jogos.',
    mistakes: [
      { code: 'move(Up)', why: 'Up não existe; use North, South, East ou West.' },
      { code: 'move(North, East)', why: 'move() recebe só uma direção por vez.' },
    ],
    relations: ['movement', 'arena3'],
    exercise: 'Faça o guerreiro visitar as 4 células em ordem diferente da do exemplo.',
  },
  {
    id: 'variables',
    title: 'Variáveis',
    what: [
      'Uma variável é um nome que guarda um valor. Você cria com =: heading = East.',
      'O valor pode mudar depois: escrever de novo o nome com outro valor troca o que está guardado. Ler o nome devolve o valor atual.',
      'Variáveis guardam números, textos, True/False, None, direções e (mais tarde) coleções. Cada leitura, escrita e conta custa 1 tick.',
      'Você não pode usar nomes reservados do jogo (attack, move, North, print...) como nome de variável.',
    ],
    why: 'Variáveis dão memória ao programa: guardar uma direção, uma contagem ou uma posição para usar mais tarde.',
    syntax: 'nome = valor',
    params: 'nome: letras, números e _ (não começa com número)',
    returns: '-',
    example: 'heading = East\nwhile True:\n    attack()\n    collect()\n    move(heading)',
    inGame: 'Para trocar a direção da patrulha, basta mudar uma linha: heading = North.',
    realWorld: 'Todo programa guarda estado: pontuação, nome do usuário, itens do carrinho de compras.',
    mistakes: [
      { code: 'move(x)\nx = East', why: 'Usar uma variável antes de dar um valor a ela.' },
      {
        code: 'heading = East\nmove(headng)',
        why: 'Erro de digitação: headng não existe; o jogo sugere heading.',
      },
      { code: 'attack = 3', why: 'attack é reservado pelo jogo e não pode virar variável.' },
    ],
    relations: ['math', 'compare', 'functions', 'lists'],
    exercise: 'Guarde uma direção em uma variável, ande nela e depois troque a variável no meio do loop.',
  },
  {
    id: 'compare',
    title: 'Comparações',
    what: [
      'Uma comparação produz True ou False: == (igual), != (diferente), < > <= >= (ordem) e in (pertence).',
      'Não confunda = (guarda um valor) com == (pergunta se são iguais).',
      'Comparações podem ser encadeadas, como em Python: 0 < x < 3.',
    ],
    why: 'Conditions de if e while quase sempre são comparações: "a vida é menor que 5?", "x chegou ao fim?".',
    syntax: 'a == b   a != b   a < b   a > b   a <= b   a >= b   item in coleção',
    params: 'dois valores do mesmo tipo (números, textos...)',
    returns: 'bool',
    example:
      'heading = East\nwhile True:\n    if enemy_nearby():\n        attack()\n        collect()\n    if heading == East:\n        move(heading)',
    inGame: 'Comparar posições permite parar em um limite: while get_pos_x() < 2.',
    realWorld: 'Filtros de busca, validação de senhas e regras de preço são comparações.',
    mistakes: [
      {
        code: 'x = 1\nif x = 1:\n    attack()',
        why: 'Dentro de um if use == para comparar; = guarda valores.',
      },
      { code: 'if 1 < "a":\n    attack()', why: 'Não dá para comparar números com textos.' },
    ],
    relations: ['if', 'bool_ops', 'variables'],
    exercise: 'Faça o guerreiro só mover quando heading for diferente de West.',
  },
  {
    id: 'for_range',
    title: 'for e range',
    what: [
      'for repete um bloco uma vez para cada item de uma sequência. range(n) gera 0, 1, ..., n-1 sob demanda, sem criar uma lista gigante.',
      'range(início, fim) e range(início, fim, passo) também existem; o passo pode ser negativo, mas nunca zero.',
      'for i in range(3): roda o bloco 3 vezes e a variável i recebe 0, 1 e 2. Cada volta custa 1 tick.',
    ],
    why: 'Quando você sabe quantas vezes repetir, for é mais claro e seguro que while.',
    syntax: 'for i in range(n):\n    instruções',
    params: 'n: quantidade de voltas',
    returns: '-',
    example: 'for i in range(5):\n    attack()\n    collect()',
    inGame: 'Patrulhar uma linha de 3 células: for i in range(3): attack(); move(East).',
    realWorld: 'Processar cada linha de um arquivo, cada produto de uma loja, cada pixel de uma imagem.',
    mistakes: [
      { code: 'for i in range(0, 5, 0):\n    attack()', why: 'O passo do range não pode ser zero.' },
      { code: 'for i in range(3)\n    attack()', why: "Faltam os dois-pontos ':' no fim do for." },
      { code: 'for i in 5:\n    attack()', why: 'Um número não pode ser percorrido; use range(5).' },
    ],
    relations: ['while', 'flow', 'lists'],
    exercise: 'Use range(10, 0, -3) e descubra quais valores i recebe.',
  },
  {
    id: 'math',
    title: 'Matemática básica',
    what: [
      'Operadores: + - * / // % **. / divide e devolve decimal; // divide e arredonda para baixo; % é o resto; ** é potência.',
      'Parênteses mudam a ordem. Sem eles: ** antes de * / // %, e estes antes de + e -. Operadores unários (-x) valem como em Python.',
      'Cada operação custa 1 tick. Divisão por zero e resultados gigantes são erros com mensagem clara.',
    ],
    why: 'Contas permitem calcular quantas voltas, qual célula é a próxima e se uma posição é par ou ímpar.',
    syntax: 'a + b   a - b   a * b   a / b   a // b   a % b   a ** b',
    params: 'números',
    returns: 'int ou float',
    example: 'for i in range(2 * 3):\n    attack()\n    collect()',
    inGame: 'O objetivo "Tabuleiro" depende de (x + y) % 2, que é 0 nas casas pares.',
    realWorld: 'Preços, juros, estatísticas, física de jogos e animações são feitos de contas.',
    mistakes: [
      { code: 'x = 1 / 0', why: 'Divisão por zero.' },
      { code: 'x = 1 + "a"', why: 'Não dá para somar número e texto.' },
      { code: 'x = 2 ** 100', why: 'Número grande demais para o jogo.' },
    ],
    relations: ['variables', 'compare', 'pos_sense'],
    exercise: 'Calcule (7 // 2) e (7 % 2) à mão e confira com print() quando liberar o diagnóstico.',
  },
  {
    id: 'pos_sense',
    title: 'Sensores de posição',
    what: [
      'get_position() devolve a posição como uma tupla (x, y). get_pos_x() e get_pos_y() devolvem cada coordenada. get_width() e get_height() devolvem o tamanho da arena.',
      'A origem é (0, 0), East é +x e North é +y. As bordas são circulares.',
      'Cada sensor custa 1 tick.',
    ],
    why: 'Saber onde você está permite andar até uma borda, patrulhar sem se perder e decidir por posição.',
    syntax: 'get_position()   get_pos_x()   get_pos_y()   get_width()   get_height()',
    params: 'nenhum',
    returns: 'tupla (x, y) / int',
    example: 'while get_pos_x() < 1:\n    attack()\n    collect()\n    move(East)',
    inGame: 'Com a arena 3×3, "x < get_width() - 1" evita dar a volta sem querer.',
    realWorld: 'GPS, mapas e coordenadas de mouse são o mesmo conceito.',
    mistakes: [
      {
        code: 'x = get_pos_x\nif x < 1:\n    attack()',
        why: 'Sem parênteses x guarda a função, não a posição.',
      },
      { code: 'get_pos_x(1)', why: 'Os sensores não recebem argumentos.' },
    ],
    relations: ['movement', 'tuples', 'sets', 'arena3'],
    exercise: 'Ande para o leste até chegar na última coluna da arena.',
  },
  {
    id: 'arena3',
    title: 'Arena 3×3',
    what: [
      'A arena tem 9 células. O guerreiro e tudo o que você já tinha continuam onde estavam.',
      'Um laço dentro de outro laço percorre uma grade inteira: o de fora anda nas linhas e o de dentro, nas colunas.',
    ],
    why: 'A arena 3×3 é o primeiro lugar onde patrulhar à mão deixa de valer a pena e laços aninhados ganham sentido.',
    syntax: 'for y in range(3):\n    for x in range(3):\n        ...',
    params: '-',
    returns: '-',
    example:
      'for y in range(3):\n    for x in range(3):\n        attack()\n        collect()\n        move(East)\n    move(North)',
    inGame: 'Objetivo "Patrulha 3×3": derrote um slime em cada uma das 9 células em uma única execução.',
    realWorld:
      'Imagens são grades de pixels; planilhas, grades de células; processá-las exige laços aninhados.',
    mistakes: [
      {
        code: 'for y in range(3):\nfor x in range(3):\n    attack()',
        why: 'O segundo for precisa ficar indentado dentro do primeiro.',
      },
      { code: 'for x in range(3):\n    move(East, North)', why: 'move() recebe uma direção só.' },
    ],
    relations: ['arena2', 'for_range', 'arena4'],
    exercise: 'Faça a patrulha sem atacar o vazio: só ataque se enemy_nearby().',
  },
  {
    id: 'bool_ops',
    title: 'and, or e not',
    what: [
      'and exige que as duas condições sejam verdadeiras; or exige ao menos uma; not inverte.',
      'Como em Python, and/or fazem curto-circuito (a segunda parte só é avaliada se necessário) e devolvem um dos operandos, não necessariamente True/False.',
      'Sensores dentro de uma condição só custam se forem de fato avaliados.',
    ],
    why: 'Regras reais combinam condições: "há inimigo E posso atacar", "não há nada para coletar OU a arena acabou".',
    syntax: 'a and b   a or b   not a',
    params: 'quaisquer valores',
    returns: 'o valor decisivo (ou bool, no not)',
    example:
      'while True:\n    if enemy_nearby() and can_attack():\n        attack()\n    if can_collect():\n        collect()',
    inGame: 'Combine sensores para nunca desperdiçar um golpe.',
    realWorld: 'Filtros de busca ("preço baixo E frete grátis") e regras de acesso usam lógica booleana.',
    mistakes: [
      {
        code: 'if enemy_nearby() && can_attack():\n    attack()',
        why: 'Em Python o "e" é a palavra and, não &&.',
      },
      { code: 'if enemy_nearby() and:\n    attack()', why: 'Falta a segunda condição depois do and.' },
    ],
    relations: ['if', 'compare'],
    exercise:
      'Escreva uma condição que seja verdadeira quando NÃO houver inimigo e houver algo para coletar.',
  },
  {
    id: 'flow',
    title: 'break e continue',
    what: [
      'break sai do loop imediatamente. continue pula o resto da volta e passa à próxima.',
      'Os dois só fazem sentido dentro de um while ou for; fora deles são erro.',
    ],
    why: 'Permitem encerrar uma busca assim que o objetivo for atingido, ou ignorar casos sem interesse.',
    syntax: 'break\ncontinue',
    params: '-',
    returns: '-',
    example:
      'for i in range(10):\n    if enemy_nearby():\n        attack()\n        collect()\n        continue\n    break',
    inGame: 'Pare a patrulha no primeiro slime que não renascer a tempo.',
    realWorld: 'Procurar um item e parar ao achar; pular linhas inválidas em um arquivo.',
    mistakes: [
      { code: 'break', why: 'break só pode ser usado dentro de um while ou for.' },
      {
        code: 'if enemy_nearby():\n    continue',
        why: 'continue só pode ser usado dentro de um while ou for.',
      },
    ],
    relations: ['for_range', 'while', 'if'],
    exercise: 'Faça um loop que ataque até o slime morrer e então saia com break.',
  },
  {
    id: 'functions',
    title: 'Funções (def)',
    what: [
      'def dá nome a um bloco de código para reutilizá-lo. O corpo só roda quando você chama a função pelo nome.',
      'Variáveis criadas dentro de uma função são locais: não existem fora dela. Variáveis globais podem ser lidas lá dentro.',
      'Cada chamada custa 2 ticks e empilha um novo escopo. Existe um limite de profundidade de chamadas, e recursão (uma função chamando a si mesma) está bloqueada nesta versão.',
      'O painel Variáveis mostra a pilha de chamadas e as variáveis locais em tempo real.',
    ],
    why: 'Dar nome a um pedaço de código deixa o programa legível e evita copiar e colar. É o coração da modularização.',
    syntax: 'def nome():\n    instruções',
    params: 'nenhum nesta página',
    returns: 'None',
    example: 'def farm():\n    attack()\n    collect()\n\nwhile True:\n    farm()',
    inGame:
      'Objetivo "Modularização": use funções suas ao menos 3 vezes em uma execução com ataques e movimentos reais.',
    realWorld: 'Bibliotecas inteiras são funções reutilizáveis: print, sort, abrir arquivo...',
    mistakes: [
      { code: 'def farm()\n    attack()', why: "Faltam os dois-pontos ':' no fim do def." },
      { code: 'def farm():\n    farm()\nfarm()', why: 'Recursão está bloqueada nesta versão.' },
      { code: 'def attack():\n    pass', why: 'attack é reservado pelo jogo; escolha outro nome.' },
    ],
    relations: ['params', 'returns', 'variables'],
    exercise: 'Escreva uma função patrol() que ataque, colete e ande para o leste, e chame-a em um loop.',
  },
  {
    id: 'params',
    title: 'Parâmetros',
    what: [
      'Parâmetros são variáveis que a função recebe quando é chamada. Os valores que você passa na chamada são os argumentos.',
      'A quantidade de argumentos precisa bater com a de parâmetros. Valores padrão e *args ainda não existem.',
    ],
    why: 'Uma função com parâmetros faz coisas diferentes a cada chamada, sem copiar o código.',
    syntax: 'def nome(a, b):\n    ...\nnome(1, 2)',
    params: 'a, b: nomes locais',
    returns: 'None',
    example: 'def hit(times):\n    for i in range(times):\n        attack()\n\nhit(3)\ncollect()',
    inGame: 'def walk(direction, steps) reaproveita a mesma lógica em qualquer direção.',
    realWorld: 'Toda função útil recebe dados: calcular_total(preço, desconto).',
    mistakes: [
      { code: 'def hit(times):\n    attack()\nhit()', why: 'hit() espera 1 argumento, mas recebeu 0.' },
      { code: 'def hit(times):\n    attack()\nhit(1, 2)', why: 'hit() espera 1 argumento.' },
      { code: 'def hit(a, a):\n    attack()', why: 'Dois parâmetros não podem ter o mesmo nome.' },
    ],
    relations: ['functions', 'returns'],
    exercise: 'Escreva walk(direction, steps) que ande steps vezes naquela direção.',
  },
  {
    id: 'returns',
    title: 'Retorno (return)',
    what: [
      'return devolve um resultado da função e a encerra na hora. Sem return a função devolve None.',
      'O valor devolvido pode ser usado em uma condição, guardado em uma variável ou passado a outra função.',
      'return só pode ser usado dentro de uma função.',
    ],
    why: 'Funções que respondem perguntas (devolvem valores) deixam o código principal curto e fácil de ler.',
    syntax: 'return valor',
    params: '-',
    returns: 'o valor dado',
    example: 'def ready():\n    return enemy_nearby()\n\nwhile ready():\n    attack()\n    collect()',
    inGame: 'Crie suas próprias "perguntas", como def enemy_here(): return enemy_nearby() and can_attack().',
    realWorld: 'Funções de cálculo (imposto, distância, média) devolvem resultados.',
    mistakes: [
      { code: 'return 1', why: 'return só pode ser usado dentro de uma função.' },
      {
        code: 'def f():\n    return 1\nattack(f)',
        why: 'f é uma função, não um valor: use f() para chamar.',
      },
    ],
    relations: ['functions', 'params'],
    exercise: 'Escreva def worth_it(): que devolva True se há inimigo e há algo para coletar na célula.',
  },
  {
    id: 'arena4',
    title: 'Arena 4×4',
    what: [
      'A arena tem 16 células. Exige nível 3 e gelatina para ser aberta.',
      'Quanto maior a grade, mais importante é não repetir código: use funções e laços.',
    ],
    why: 'Arenas maiores recompensam programas bem estruturados, não código copiado.',
    syntax: 'get_width() e get_height() dão o tamanho; use-os em vez de números fixos',
    params: '-',
    returns: '-',
    example:
      'for y in range(4):\n    for x in range(4):\n        attack()\n        collect()\n        move(East)\n    move(North)',
    inGame: 'Com 16 células, o primeiro slime já terá renascido quando você voltar.',
    realWorld: 'Programas reais ajustam-se ao tamanho dos dados em vez de fixar números no código.',
    mistakes: [{ code: 'for y in range(4):\n    move(Norte)', why: 'O nome da direção é North.' }],
    relations: ['arena3', 'arena5'],
    exercise: 'Reescreva a patrulha usando get_width() e get_height() no lugar do 4.',
  },
  {
    id: 'lists',
    title: 'Listas',
    what: [
      'Uma lista guarda vários valores em ordem: [East, North]. O primeiro item tem índice 0; índices negativos contam do fim (-1 é o último).',
      'Operações: xs[i] (ler), xs[i] = v (trocar), xs.append(v) (acrescentar), xs.pop() (remover o último) ou xs.pop(i), len(xs), v in xs, e for v in xs: para percorrer.',
      'Listas são mutáveis: duas variáveis podem apontar para a mesma lista. Há um limite de tamanho para proteger o jogo.',
    ],
    why: 'Listas guardam sequências: rotas, histórico, itens. É a estrutura mais usada em Python.',
    syntax: 'xs = [a, b, c]\nxs[0]   xs.append(v)   xs.pop()   len(xs)   for v in xs:',
    params: '-',
    returns: 'lista',
    example: 'route = [East, North, West, South]\nfor d in route:\n    attack()\n    collect()\n    move(d)',
    inGame: 'Uma rota em lista vira o roteiro da patrulha; basta editar a lista para mudar o caminho.',
    realWorld: 'Listas de compras, de mensagens, de usuários.',
    mistakes: [
      { code: 'xs = [1]\nxs[5]', why: 'Índice fora da lista.' },
      { code: 'xs = []\nxs.pop()', why: 'pop() de uma lista vazia.' },
      {
        code: 'xs = [1]\nxs.shuffle()',
        why: 'shuffle() não existe: a lista só tem os métodos documentados.',
      },
    ],
    relations: ['for_range', 'tuples', 'dicts', 'sets'],
    exercise: 'Faça uma lista de 4 direções e percorra-a duas vezes seguidas.',
  },
  {
    id: 'tuples',
    title: 'Tuplas',
    what: [
      'Uma tupla agrupa valores que não mudam: (2, 3). Não dá para trocar um item depois de criada.',
      'Desempacotamento distribui uma tupla em variáveis: x, y = (2, 3). Tuplas podem ser chaves de dicionário e itens de conjunto.',
    ],
    why: 'Uma posição é naturalmente um par (x, y). Tuplas são o jeito certo de guardá-las.',
    syntax: 'p = (x, y)\nx, y = p',
    params: '-',
    returns: 'tupla',
    example:
      'first, second = East, North\nattack()\ncollect()\nmove(first)\nattack()\ncollect()\nmove(second)',
    inGame: 'get_position() devolve uma tupla; use x, y = get_position().',
    realWorld: 'Coordenadas, cores RGB, datas (dia, mês, ano).',
    mistakes: [
      { code: 'p = (1, 2)\np[0] = 5', why: 'Tuplas são imutáveis.' },
      { code: 'a, b = (1, 2, 3)', why: 'Quantidade de variáveis diferente da de valores.' },
    ],
    relations: ['lists', 'sets', 'dicts', 'pos_sense'],
    exercise: 'Troque dois valores sem variável auxiliar: a, b = b, a.',
  },
  {
    id: 'dicts',
    title: 'Dicionários',
    what: [
      'Um dicionário associa chaves a valores: {"ouro": 10}. Leia com d["ouro"], escreva com d["ouro"] = 11.',
      'Operações: d.get(chave) (devolve None se não existe) ou d.get(chave, padrão), d.keys(), d.values(), d.items(), len(d), chave in d, for chave in d:.',
      'Ler uma chave que não existe com d[chave] é um erro. A ordem de iteração é a da inserção.',
    ],
    why: 'Quando você precisa achar algo pelo nome (e não pela posição), dicionários são a resposta.',
    syntax: 'd = {k: v}\nd[k]   d[k] = v   d.get(k)   k in d',
    params: 'chaves imutáveis: números, textos, tuplas, True/False, None',
    returns: 'dict',
    example:
      'moves = {"go": East, "back": West}\nattack()\ncollect()\nmove(moves["go"])\nattack()\ncollect()\nmove(moves["back"])',
    inGame: 'Mapeie nomes de passos a direções para escrever rotas legíveis.',
    realWorld: 'Registros de usuário, configurações, JSON.',
    mistakes: [
      { code: 'd = {}\nd["x"]', why: 'A chave "x" não existe no dicionário.' },
      { code: 'd = {[1]: 2}', why: 'Listas não podem ser chaves (são mutáveis).' },
    ],
    relations: ['lists', 'tuples', 'sets'],
    exercise: 'Conte quantas vezes cada direção aparece em uma rota usando d.get(chave, 0) + 1.',
  },
  {
    id: 'sets',
    title: 'Conjuntos',
    what: [
      'Um conjunto guarda itens únicos: set() cria um vazio. add(v) acrescenta, remove(v) tira (erro se não existe), discard(v) tira sem erro, v in s pergunta se existe, len(s) conta.',
      'Adicionar um item que já existe não muda nada. Itens precisam ser imutáveis (números, textos, tuplas).',
      'A ordem de iteração é a da inserção, de forma determinística: o mesmo programa sempre percorre na mesma ordem.',
    ],
    why: 'Conjuntos respondem rápido "já vi isto?". Perfeitos para lembrar células visitadas.',
    syntax: 'seen = set()\nseen.add(v)   v in seen   len(seen)',
    params: '-',
    returns: 'set',
    example:
      'seen = set()\nfor i in range(3):\n    seen.add(get_position())\n    attack()\n    collect()\n    move(East)',
    inGame: 'Objetivo "Registro de posições": guarde 4 ou mais posições (x, y) distintas enquanto explora.',
    realWorld: 'Remover duplicatas, rastrear usuários já atendidos, páginas já visitadas.',
    mistakes: [
      { code: 'v = set()\nv.remove(1)', why: 'remove() falha se o item não existe; discard() não.' },
      { code: 'v = set()\nv.add([1])', why: 'Listas são mutáveis e não podem entrar em conjuntos.' },
    ],
    relations: ['lists', 'tuples', 'pos_sense'],
    exercise: 'Visite células até len(seen) chegar a 4 e então pare com break.',
  },
  {
    id: 'arena5',
    title: 'Arena 5×5',
    what: [
      'A arena tem 25 células. Exige nível 4.',
      'Patrulhas longas pedem estruturas: funções para o que se repete e coleções para lembrar o que foi feito.',
    ],
    why: 'É a escala em que código descuidado perde tempo e código bem pensado rende muito mais.',
    syntax: 'use get_width() e get_height()',
    params: '-',
    returns: '-',
    example:
      'for y in range(5):\n    for x in range(5):\n        attack()\n        collect()\n        move(East)\n    move(North)',
    inGame: 'O custo de andar (20 ticks) passa a pesar mais que o de sensores (1 tick).',
    realWorld: 'Algoritmos de varredura de mapas e de grades.',
    mistakes: [{ code: 'for x in range(5):\n    move(East', why: "Falta fechar o parêntese ')'." }],
    relations: ['arena4', 'arena8'],
    exercise: 'Meça quantas moedas por minuto sua patrulha rende e tente melhorar.',
  },
  {
    id: 'arena8',
    title: 'Arena 8×8',
    what: ['A arena tem 64 células, o maior mundo desta versão. Exige nível 6.'],
    why: 'Para o jogador que já domina laços, funções e coleções: escalar um programa sem reescrevê-lo.',
    syntax: 'use get_width() e get_height()',
    params: '-',
    returns: '-',
    example:
      'for y in range(8):\n    for x in range(8):\n        attack()\n        collect()\n        move(East)\n    move(North)',
    inGame: 'Um programa bem escrito funciona igual em 2×2 e em 8×8, trocando só um número.',
    realWorld: 'Código que escala sem mudar é o objetivo de toda boa engenharia.',
    mistakes: [
      {
        code: 'for x in range(8):\n    move(East West)',
        why: 'Argumentos são separados por vírgula, e move() recebe só uma direção.',
      },
    ],
    relations: ['arena5'],
    exercise: 'Reescreva a patrulha para usar get_width() e get_height(), sem nenhum 8 escrito.',
  },
  {
    id: 'print_tech',
    title: 'print()',
    what: [
      'print(valor, ...) escreve no console, com valores separados por espaço. Cada print custa 1 tick.',
      'O console guarda um número limitado de linhas, e cada linha tem tamanho máximo, para proteger o jogo.',
    ],
    why: 'Ver o que o seu código está fazendo é o primeiro passo para achar erros.',
    syntax: 'print(valor)',
    params: 'um ou mais valores',
    returns: 'None',
    example: 'while True:\n    attack()\n    print("ataquei")\n    collect()',
    inGame: 'Imprima posições e contagens para entender patrulhas complicadas.',
    realWorld: 'Todo programador usa print (ou logs) para depurar.',
    mistakes: [{ code: 'print(x)', why: 'A variável x ainda não existe.' }],
    relations: ['variables'],
    exercise: 'Imprima uma frase a cada ataque e observe o console.',
  },
  {
    id: 'resource_sense',
    title: 'Sensores de recursos',
    what: [
      'get_gold() devolve suas moedas. get_resource(Resource.Gelatin) devolve gelatina (Resource.Coins, moedas). get_level() e get_experience() informam nível e XP. get_health() e get_max_health() informam a vida do guerreiro.',
      'Cada sensor custa 1 tick.',
    ],
    why: 'Seu programa pode decidir olhando para o próprio progresso: parar ao juntar o suficiente, por exemplo.',
    syntax:
      'get_gold()   get_resource(Resource.Gelatin)   get_level()   get_experience()   get_health()   get_max_health()',
    params: 'recurso (só get_resource)',
    returns: 'int',
    example: 'while get_gold() < 10:\n    attack()\n    collect()',
    inGame: 'Junte moedas até o custo do próximo conhecimento e pare sozinho.',
    realWorld: 'Aplicativos monitoram saldo, bateria e cotas e agem ao atingir limites.',
    mistakes: [
      {
        code: 'x = get_resource(5)\nattack()',
        why: 'get_resource() espera Resource.Coins ou Resource.Gelatin.',
      },
      { code: 'x = get_resource(Resource.Ouro)\nattack()', why: 'Resource.Ouro não existe.' },
    ],
    relations: ['compare', 'variables'],
    exercise: 'Pare o loop assim que tiver 5 gelatinas.',
  },
  {
    id: 'time_sense',
    title: 'Tempo: get_tick() e wait()',
    what: [
      'get_tick() devolve o relógio simulado em ticks (100 ticks = 1 segundo). Ele não depende da velocidade da animação: 1x e 16x dão o mesmo resultado.',
      'wait(n) espera n ticks (de 1 a 1000) sem fazer nada.',
    ],
    why: 'Esperar o slime renascer, em vez de atacar o vazio, economiza tempo de execução.',
    syntax: 'get_tick()\nwait(n)',
    params: 'n: inteiro de 1 a 1000',
    returns: 'int (get_tick) / None',
    example: 'while True:\n    attack()\n    wait(40)\n    collect()',
    inGame: 'O respawn da célula inicial leva 90 ticks; as demais, de 100 a 499.',
    realWorld: 'Timers, intervalos de atualização e limites de taxa usam o relógio e a espera.',
    mistakes: [
      { code: 'wait(0)', why: 'wait() aceita de 1 a 1000 ticks por chamada.' },
      { code: 'wait("a")', why: 'wait() espera um número inteiro de ticks.' },
    ],
    relations: ['while'],
    exercise: 'Ajuste o valor do wait até nunca atacar o vazio na célula inicial.',
  },
  {
    id: 'swift1',
    title: 'Reflexos I',
    what: [
      'Ataque, coleta e movimento ficam 20% mais rápidos. Sensores e instruções continuam custando o mesmo.',
    ],
    why: 'Mais ações por segundo significam mais moedas por minuto com o mesmo código.',
    syntax: '-',
    params: '-',
    returns: '-',
    example: 'while True:\n    attack()\n    collect()',
    inGame: 'Um attack() passa de 100 para 80 ticks.',
    realWorld: 'Otimização de desempenho: o mesmo programa, em uma máquina mais rápida.',
    mistakes: [{ code: 'attack(fast)', why: 'attack() não recebe argumentos.' }],
    relations: ['swift2'],
    exercise: 'Compare as moedas por minuto antes e depois da melhoria.',
  },
  {
    id: 'swift2',
    title: 'Reflexos II',
    what: ['Ataque, coleta e movimento ficam 40% mais rápidos no total. Exige nível 3.'],
    why: 'Acelera todo o seu código sem uma linha a mais.',
    syntax: '-',
    params: '-',
    returns: '-',
    example: 'while True:\n    attack()\n    collect()',
    inGame: 'Um attack() passa de 100 para 60 ticks e um move() de 20 para 12.',
    realWorld: 'Ganhos de desempenho são multiplicadores sobre o que você já escreveu.',
    mistakes: [{ code: 'collect(1)', why: 'collect() não recebe argumentos.' }],
    relations: ['swift1'],
    exercise: 'Calcule quanto dura uma volta de attack() + collect() agora.',
  },
];

export const LESSONS: Lesson[] = [
  ...BASE_LESSONS,
  ...LESSONS_03,
  ...LESSONS_04,
  ...LESSONS_05,
  ...LESSONS_06,
  ...LESSONS_07,
  ...LESSONS_08,
  ...LESSONS_09,
  ...LESSONS_10,
  ...LESSONS_11,
  ...LESSONS_13,
  {
    id: 'arcane_academy',
    title: 'Academia Arcana',
    what: [
      'A Academia reúne exercícios, contratos e as provas da Torre. A prática usa cenários públicos do Laboratório.',
    ],
    why: 'Comparar o resultado do programa com um objetivo ajuda a encontrar erros e medir melhorias.',
    syntax: 'Na Academia, abra Contratos e escolha Executar caso público.',
    params: 'Cada contrato descreve as entradas, os agentes e os objetivos.',
    returns: 'Veredito e métricas da execução. Uma submissão aprovada pode render medalha e moedas.',
    example: 'attack()\ncollect()',
    inGame: 'Use o caso público para verificar seu raciocínio antes de submeter o código.',
    realWorld: 'Verifique o comportamento com exemplos conhecidos e entradas novas.',
    mistakes: [{ code: 'attack(1, 2)', why: 'attack() não aceita dois argumentos.' }],
    relations: ['while', 'laboratory'],
    exercise: 'Abra o contrato Dobrar a carga e teste o retorno para a entrada pública.',
  },
];

/** Camada de uma linguagem sobre as páginas compartilhadas, na mesma ordem. */
const inLanguage = (...pages: readonly JavaScriptPage[]) =>
  LESSONS.flatMap((lesson) => {
    const page = pages.find((p) => p.id === lesson.id);
    return page ? [{ ...lesson, ...page }] : [];
  });

const lessonsByLanguage: Record<AvailableLanguage, readonly Lesson[]> = {
  python: LESSONS,
  javascript: inLanguage(...JAVASCRIPT_PAGES, ...JAVASCRIPT_GAMEPLAY_PAGES),
  java: inLanguage(...JAVA_PAGES, ...JAVA_GAMEPLAY_PAGES),
  csharp: inLanguage(...CSHARP_PAGES, ...CSHARP_GAMEPLAY_PAGES),
  go: inLanguage(...GO_PAGES, ...GO_GAMEPLAY_PAGES),
  c: inLanguage(...C_PAGES, ...C_GAMEPLAY_PAGES),
  cpp: inLanguage(...CPP_PAGES, ...CPP_GAMEPLAY_PAGES),
  rust: inLanguage(...RUST_PAGES, ...RUST_GAMEPLAY_PAGES),
};

export const lessonsFor = (language: AvailableLanguage) => lessonsByLanguage[language];
export const lessonFor = (id: string, language: AvailableLanguage = LEGACY_LANGUAGE) =>
  lessonsFor(language).find((l) => l.id === id);
