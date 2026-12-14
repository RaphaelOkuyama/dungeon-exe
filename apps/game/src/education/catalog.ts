import type { EducationProgress } from '@dungeon/engine';
import type { LiteralInput } from '@dungeon/scripting';
import { stratB, stratH } from '../balance/strategies06';
import { strategy07 } from '../balance/strategies07';

export type Input = LiteralInput;
export type Modality =
  'Função' | 'Script' | 'Guilda' | 'Espacial' | 'Combate' | 'Produção' | 'Indústria' | 'Testes';
export interface PublicCase {
  label: string;
  scenario: string;
  seed: number;
  args?: Input[];
  output?: Input;
  params?: Record<string, number>;
}
export interface Contract {
  id: string;
  version: number;
  title: string;
  description: string;
  modality: Modality;
  floor?: number;
  lessons: string[];
  hints: [string, string];
  example: string;
  cases: PublicCase[];
  agents: number;
  limits: { ticks: number; instructions: number; events: number };
  targets: [number, number];
  reward: number;
}
export const SECTORS = ['Fundamentos', 'Estruturas', 'Algoritmos', 'Estratégia', 'Sistemas', 'Engenharia'];

export const TRACKS = [
  { title: 'Primeiros comandos', lessons: ['attack', 'collect', 'while', 'enemy_sense'] },
  { title: 'Lógica e controle', lessons: ['variables', 'if', 'compare', 'for_range', 'bool_ops', 'flow'] },
  { title: 'Funções e módulos', lessons: ['functions', 'params', 'returns', 'recursion'] },
  { title: 'Estruturas de dados', lessons: ['lists', 'tuples', 'dicts', 'sets'] },
  { title: 'Algoritmos', lessons: ['math', 'movement', 'pos_sense', 'laboratory'] },
  { title: 'Estratégia e modelos', lessons: ['energy_control', 'resource_sense', 'encounters'] },
  { title: 'Guilda e concorrência', lessons: ['guild_company', 'guild_memory', 'guild_sync', 'guild_tasks'] },
  {
    title: 'Automação industrial',
    lessons: [
      'base_construction',
      'base_industry',
      'base_energy',
      'base_refining',
      'golem',
      'base_expeditions',
    ],
  },
  {
    title: 'Exploração e desafios',
    lessons: [
      'challenge_hall',
      'rune_blocks',
      'serpent_crown',
      'tetrominoes',
      'inference',
      'mirror_optics',
      'siege_towers',
      'arcane_circuits',
      'constraints',
      'arcane_chess',
      'automata',
    ],
  },
  { title: 'Engenharia de software', lessons: ['arcane_academy', 'laboratory', 'profiler', 'debugger'] },
] satisfies { title: string; lessons: string[] }[];

function fn(
  floor: number,
  id: string,
  title: string,
  description: string,
  lessons: string[],
  args: Input[],
  output: Input,
  example: string,
  targets: [number, number] = [800, 350],
): Contract {
  return {
    floor,
    id,
    title,
    description,
    lessons,
    example,
    targets,
    version: 1,
    modality: 'Função',
    agents: 1,
    reward: 2 + Math.floor(floor / 5),
    hints: [
      'Quais entradas e saídas a regra descreve?',
      'Escreva a regra para o menor caso antes de generalizar.',
    ],
    cases: [{ label: 'Entrada do manual', scenario: 'collections', seed: 7, args, output }],
    limits: { ticks: 5000, instructions: 5000, events: 160 },
  };
}

function sim(
  floor: number | undefined,
  id: string,
  title: string,
  description: string,
  modality: Modality,
  scenario: string,
  lessons: string[],
  example: string,
  agents = 1,
  params: Record<string, number> = {},
  targets: [number, number] = [3500, 1800],
): Contract {
  return {
    floor,
    id,
    title,
    description,
    modality,
    lessons,
    example,
    agents,
    targets,
    version: 1,
    reward: 3 + Math.floor((floor ?? 0) / 5),
    hints: [
      'Qual mudança comprova que o objetivo aconteceu?',
      'Observe os sensores antes da ação e confira o estado depois.',
    ],
    cases: [{ label: 'Cenário de treino', scenario, seed: 7, params }],
    limits: { ticks: 16000, instructions: 12000, events: 4096 },
  };
}

const counter = 'for i in range(lab_param("lotes")):\n    atomic_add("lotes", 1)';
const hunt =
  'while get_gold() < lab_param("saldo") or get_resource(Resource.Gelatin) <= gel:\n    if enemy_nearby():\n        attack()\n    else:\n        collect()\n        wait(20)';
export const HUNT_EXAMPLE = 'gel = get_resource(Resource.Gelatin)\n' + hunt;
export const REFINERY_EXAMPLE =
  'for i in range(lab_param("lotes")):\n    id = enqueue_production(2, IndustrialRecipe.ConcentratedGel, 1)\n    while get_job_state(id) != "READY":\n        wait(10)\n    collect_production(id)';
export const CIRCUIT_EXAMPLE =
  'def porta(tipo, a, b):\n    n = place_component(tipo)\n    connect_components(a, n, 0)\n    if b != None:\n        connect_components(b, n, 1)\n    return n\n\nentradas = get_inputs()\na = entradas[0]\nif len(entradas) == 1:\n    resultado = porta(Component.Not, a, None)\nif len(entradas) == 2:\n    b = porta(Component.Not, entradas[1], None)\n    resultado = porta(Component.And, a, b)\nif len(entradas) == 3:\n    b = entradas[1]\n    c = entradas[2]\n    ab = porta(Component.And, a, b)\n    ac = porta(Component.And, a, c)\n    bc = porta(Component.And, b, c)\n    parcial = porta(Component.Or, ab, ac)\n    resultado = porta(Component.Or, parcial, bc)\nconnect_components(resultado, get_outputs()[0])\nsubmit_circuit()';
export const TESTED_TARIFF =
  'def custo(q):\n    if q <= 5:\n        return 3 * q\n    return 15 + 2 * (q - 5)';
const PATROL_EXAMPLE = 'for y in range(3):\n    for x in range(3):\n        move(East)\n    move(North)';

function stageProgram(stage1: string, stage3: string) {
  const indent = (code: string) =>
    code
      .split('\n')
      .map((line) => '    ' + line)
      .join('\n');
  return (
    'etapa = lab_param("etapa")\nif etapa == 1:\n' +
    indent(stage1) +
    '\nelif etapa == 2:\n' +
    indent(PATROL_EXAMPLE) +
    '\nelse:\n' +
    indent(stage3)
  );
}

export const FINAL_EXAMPLES = [
  stageProgram(HUNT_EXAMPLE, 'n = lab_param("lotes")\nshared_set("soma", n * (n + 1) // 2)'),
  stageProgram(
    REFINERY_EXAMPLE,
    'n = lab_param("lotes")\nwhile shared_get("soma") == None:\n    wait(5)\nresultado = shared_get("soma")\nassert_true(resultado >= n)\nshared_set("validado", resultado)',
  ),
];
const finalExam = sim(
  30,
  'prova-engenharia',
  'Prova Integrada da Torre',
  'Leia lab_param("etapa"). Na primeira etapa, o agente 1 obtém moedas e gelatina e o agente 2 entrega a produção. Na segunda, ambos visitam as posições pedidas de uma arena 3×3. Na terceira, o agente 1 publica a soma de 1 a lab_param("lotes") na chave "soma". O agente 2 verifica o resultado com uma asserção e registra o valor em "validado". Limite de 350 instruções para a terceira etapa.',
  'Indústria',
  'industry',
  ['collect', 'base_industry', 'movement', 'guild_memory', 'laboratory'],
  FINAL_EXAMPLES.join('\n\n# Script 2\n'),
  2,
  { etapa: 1, saldo: 9001, lotes: 1 },
  [3000, 1200],
);
finalExam.cases[0]!.label = 'Etapa 1 · produção coordenada';
finalExam.cases.push(
  { label: 'Etapa 2 · mapeamento', seed: 7, scenario: 'concurrency', params: { etapa: 2, lotes: 5 } },
  { label: 'Etapa 3 · verificação', seed: 7, scenario: 'concurrency', params: { etapa: 3, lotes: 80 } },
);

const tower: readonly Contract[] = [
  fn(
    1,
    'dobro',
    'Dobrar a carga',
    'Receba um número e devolva seu dobro.',
    ['variables', 'returns'],
    [4],
    8,
    'def dobrar(n):\n    return n * 2',
    [18, 10],
  ),
  fn(
    2,
    'sinal',
    'Escolher o rumo',
    'Retorne -1 para um número negativo, 1 para positivo ou 0 para zero.',
    ['if', 'compare'],
    [-7],
    -1,
    'def rumo(n):\n    if n < 0:\n        return -1\n    if n > 0:\n        return 1\n    return 0',
  ),
  fn(
    3,
    'soma-ate',
    'Somar os turnos',
    'Some os inteiros de 1 até n inclusive. Para n = 0, retorne 0.',
    ['for_range', 'variables'],
    [5],
    15,
    'def turnos(n):\n    total = 0\n    for i in range(1, n + 1):\n        total += i\n    return total',
  ),
  fn(
    4,
    'custo',
    'Orçamento por faixa',
    'O lote custa 3 por unidade nas primeiras cinco e 2 em cada unidade adicional.',
    ['math', 'params'],
    [8],
    21,
    'def custo(n):\n    if n <= 5:\n        return 3 * n\n    return 15 + 2 * (n - 5)',
  ),
  fn(
    5,
    'prova-fundamentos',
    'Prova de Fundamentos',
    'Receba n e uma reserva. Distribua a reserva entre os turnos de 1 a n, pagando o número do turno. Retorne quantos turnos completos pode pagar.',
    ['for_range', 'flow', 'returns'],
    [6, 7],
    3,
    'def pagar(n, reserva):\n    feitos = 0\n    for turno in range(1, n + 1):\n        if turno > reserva:\n            break\n        reserva -= turno\n        feitos += 1\n    return feitos',
  ),
  fn(
    6,
    'positivos',
    'Filtrar o inventário',
    'Retorne os valores estritamente positivos da lista, preservando ordem e repetição.',
    ['lists', 'for_range'],
    [[0, -1, 2, 2]],
    [2, 2],
    'def filtrar(xs):\n    saida = []\n    for x in xs:\n        if x > 0:\n            saida.append(x)\n    return saida',
  ),
  fn(
    7,
    'frequencias',
    'Contar as runas',
    'Retorne um mapa (dicionário em Python; objeto ou Map em JavaScript; Map em Java) que associe cada runa da lista à sua frequência.',
    ['dicts', 'lists'],
    [['a', 'b', 'a']],
    { a: 2, b: 1 },
    'def contar(xs):\n    total = {}\n    for x in xs:\n        if x not in total:\n            total[x] = 0\n        total[x] += 1\n    return total',
  ),
  fn(
    8,
    'distintos',
    'Contar inscrições distintas',
    'Retorne a quantidade de valores diferentes na coleção.',
    ['sets', 'lists'],
    [[1, 2, 1, 4]],
    3,
    'def distintos(xs):\n    return len(set(xs))',
  ),
  fn(
    9,
    'pilha',
    'Validar cancelas',
    'Retorne se os parênteses e colchetes estão balanceados e fecham na ordem correta.',
    ['lists', 'dicts'],
    ['([])'],
    true,
    'def validas(texto):\n    pilha = []\n    for c in texto:\n        if c in "([":\n            pilha.append(c)\n        else:\n            if not pilha:\n                return False\n            if {"}": "{", ")": "(", "]": "["}[c] != pilha.pop():\n                return False\n    return not pilha',
  ),
  fn(
    10,
    'prova-estruturas',
    'Prova de Estruturas',
    'Receba a fila de runas e a capacidade. Devolva, em ordem de chegada, até essa capacidade de runas distintas. Repetições não ocupam vaga.',
    ['lists', 'sets', 'flow'],
    [['a', 'b', 'a', 'c'], 2],
    ['a', 'b'],
    'def selecionar(xs, vagas):\n    fila = []\n    vistos = set()\n    for x in xs:\n        if len(fila) == vagas:\n            break\n        if x not in vistos:\n            vistos.add(x)\n            fila.append(x)\n    return fila',
  ),
  fn(
    11,
    'ordenar',
    'Ordenar as runas',
    'Retorne os números em ordem crescente, com as repetições.',
    ['lists', 'math'],
    [[5, 2, 5, 1]],
    [1, 2, 5, 5],
    'def ordenar(xs):\n    return sorted(xs)',
  ),
  fn(
    12,
    'busca',
    'Encontrar o primeiro índice',
    'Receba uma lista ordenada e um alvo. Devolva a primeira posição do alvo, a partir de 0, ou -1 se ausente.',
    ['lists', 'compare'],
    [[2, 3, 3, 7], 3],
    1,
    'def buscar(xs, alvo):\n    inicio = 0\n    fim = len(xs)\n    while inicio < fim:\n        meio = (inicio + fim) // 2\n        if xs[meio] < alvo:\n            inicio = meio + 1\n        else:\n            fim = meio\n    if inicio < len(xs) and xs[inicio] == alvo:\n        return inicio\n    return -1',
  ),
  fn(
    13,
    'alcance',
    'Explorar sem revisitar',
    'Receba um grafo como tabela de vizinhos e a origem. Retorne o número de nós alcançáveis incluindo a origem.',
    ['sets', 'lists'],
    [[[1], [0, 2], [], []], 0],
    3,
    'def alcance(grafo, inicio):\n    vistos = set()\n    pilha = [inicio]\n    while pilha:\n        no = pilha.pop()\n        if no not in vistos:\n            vistos.add(no)\n            for vizinho in grafo[no]:\n                pilha.append(vizinho)\n    return len(vistos)',
  ),
  fn(
    14,
    'distancia',
    'Menor rota sem peso',
    'Receba tabela de vizinhos, origem e alvo. Retorne o menor número de arestas ou -1 se inalcançável.',
    ['lists', 'sets', 'tuples'],
    [[[1, 2], [3], [], []], 0, 3],
    2,
    'def distancia(g, inicio, alvo):\n    fila = [(inicio, 0)]\n    vistos = set([inicio])\n    i = 0\n    while i < len(fila):\n        no, d = fila[i]\n        i += 1\n        if no == alvo:\n            return d\n        for v in g[no]:\n            if v not in vistos:\n                vistos.add(v)\n                fila.append((v, d + 1))\n    return -1',
  ),
  fn(
    15,
    'prova-algoritmos',
    'Prova de Algoritmos',
    'Receba tabela de vizinhos com pares [destino, custo positivo], origem e alvo. Retorne o menor custo ou -1 se inalcançável.',
    ['dicts', 'lists', 'tuples'],
    [
      [
        [
          [1, 5],
          [2, 1],
        ],
        [],
        [[1, 1]],
      ],
      0,
      1,
    ],
    2,
    'def rota(g, inicio, alvo):\n    custos = {inicio: 0}\n    visitados = set()\n    while True:\n        proximo = -1\n        for no in custos:\n            if no not in visitados and (proximo == -1 or custos[no] < custos[proximo]):\n                proximo = no\n        if proximo == -1:\n            return -1\n        if proximo == alvo:\n            return custos[proximo]\n        visitados.add(proximo)\n        for v, peso in g[proximo]:\n            candidato = custos[proximo] + peso\n            if v not in custos or candidato < custos[v]:\n                custos[v] = candidato',
    [2500, 1000],
  ),
  sim(
    16,
    'estado-slime',
    'Patrulha de dois estados',
    'Derrote pelo menos um slime e recolha gelatina. Ações no vazio são permitidas, mas impedem o ouro.',
    'Script',
    'slime',
    ['while', 'attack', 'collect'],
    HUNT_EXAMPLE,
    1,
    { saldo: 9001 },
  ),
  sim(
    17,
    'combate-limpo',
    'Combate preciso',
    'Consiga os abates indicados por lab_param("lotes") sem atacar posições vazias e termine vivo.',
    'Combate',
    'combat',
    ['enemy_sense', 'if', 'attack'],
    'abates = 0\nwhile abates < lab_param("lotes"):\n    if enemy_nearby():\n        attack()\n        if not enemy_nearby():\n            abates += 1\n    else:\n        wait(20)',
    1,
    { lotes: 2 },
  ),
  fn(
    18,
    'priorizar',
    'Prioridade de entregas',
    'Receba pares [id, prioridade]. Devolva a id de maior prioridade. No empate escolha a primeira. Retorne -1 se a lista estiver vazia.',
    ['lists', 'compare'],
    [
      [
        [7, 1],
        [5, 3],
        [9, 3],
      ],
    ],
    5,
    'def priorizar(xs):\n    if not xs:\n        return -1\n    melhor = xs[0]\n    for x in xs:\n        if x[1] > melhor[1]:\n            melhor = x\n    return melhor[0]',
  ),
  sim(
    19,
    'patrulha',
    'Mapa de posições',
    'Visite pelo menos lab_param("lotes") posições de uma arena toroidal. A largura e a altura sempre são 3, mas o ponto de partida varia.',
    'Espacial',
    'patrol',
    ['movement', 'pos_sense', 'for_range'],
    PATROL_EXAMPLE,
    1,
    { lotes: 5 },
  ),
  sim(
    20,
    'prova-estrategia',
    'Prova de Estratégia',
    'Alcance lab_param("saldo") moedas, recolha gelatina e termine vivo. A quantidade de moedas varia.',
    'Produção',
    'slime',
    ['enemy_sense', 'collect', 'resource_sense'],
    HUNT_EXAMPLE,
    1,
    { saldo: 9002 },
  ),
  sim(
    21,
    'contador',
    'Contador da guilda',
    'Cada um dos dois agentes precisa incrementar a chave compartilhada "lotes" o número de vezes indicado por lab_param("lotes").',
    'Guilda',
    'concurrency',
    ['guild_memory'],
    counter,
    2,
    { lotes: 3 },
  ),
  sim(
    22,
    'sinal-guilda',
    'Sinal de partida',
    'O primeiro agente envia ao segundo a quantidade de lotes. O segundo recebe a mensagem, grava a quantidade em "recebido" e o primeiro confirma em "enviado".',
    'Guilda',
    'concurrency',
    ['guild_messages', 'guild_memory'],
    'q = lab_param("lotes")\nsend_message(2, q)\nshared_set("enviado", q)',
    2,
    { lotes: 5 },
  ),
  sim(
    23,
    'fila-guilda',
    'Produtor e consumidor',
    'O primeiro agente cria lab_param("lotes") tarefas do tipo "lote". O segundo deve reivindicar e completar todas.',
    'Guilda',
    'concurrency',
    ['guild_tasks'],
    'for i in range(lab_param("lotes")):\n    enqueue_task("lote", i)',
    2,
    { lotes: 3 },
  ),
  sim(
    24,
    'refinaria',
    'Lotes da refinaria',
    'Enfileire, aguarde e recolha lab_param("lotes") lotes de gel concentrado. O cenário fornece estoque inicial.',
    'Indústria',
    'industry',
    ['base_industry', 'base_refining'],
    REFINERY_EXAMPLE,
    1,
    { lotes: 1 },
  ),
  sim(
    25,
    'prova-sistemas',
    'Prova de Sistemas',
    'Entregue lotes de gel concentrado em dois agentes. Cada agente deve concluir ao menos um lote e manter a reserva de 20 de energia.',
    'Indústria',
    'industry',
    ['base_industry', 'base_energy', 'guild_memory'],
    REFINERY_EXAMPLE.replace('lab_param("lotes")', '1'),
    2,
    { lotes: 2 },
  ),
  sim(
    26,
    'testes-custo',
    'Testes de tarifa',
    'Escreva funções test_* que testem custo(q). Até cinco unidades custam três moedas cada, as seguintes custam duas. Seus testes devem aceitar a implementação correta e detectar erros de faixa e de borda.',
    'Testes',
    'collections',
    ['laboratory', 'params'],
    'def test_limite():\n    assert_equal(custo(5), 15)\n    assert_equal(custo(6), 17)\n    assert_equal(custo(0), 0)',
  ),
  fn(
    27,
    'corrigir',
    'Diagnosticar perda de valores',
    'Retorne a soma dos pares da lista, contabilizando cada ocorrência. Caso vazio, retorne zero.',
    ['compare', 'for_range', 'laboratory'],
    [[2, 4, 5, 4]],
    10,
    'def pares(xs):\n    total = 0\n    for x in xs:\n        if x % 2 == 0:\n            total += x\n    return total',
  ),
  fn(
    28,
    'otimizar',
    'Somar sem percorrer toda a série',
    'Retorne a soma de 0 a n inclusive. Algumas entradas são grandes e exigem respeitar o orçamento de instruções.',
    ['math', 'profiler'],
    [4],
    10,
    'def soma(n):\n    return n * (n + 1) // 2',
    [20, 12],
  ),
  sim(
    29,
    'rocket',
    'Circuito verificado',
    'Complete o tabuleiro Aprendiz. Uma entrada pede NOT, duas pedem A e não B, três pedem a maioria das três. Descubra as entradas por get_inputs().',
    'Espacial',
    'challenge-circuits',
    ['arcane_circuits', 'pos_sense'],
    CIRCUIT_EXAMPLE,
    1,
    { sala: 1 },
  ),
  finalExam,
];

const MINIGAMES = [
  [
    'snake',
    'Serpente até o limite',
    'Preencha o tabuleiro da Serpente na dificuldade Aprendiz.',
    'serpent_crown',
    1,
    30000,
    10000,
  ],
  [
    'sokoban',
    'Câmara dos dois blocos',
    'Leve todos os blocos aos destinos no segundo tabuleiro Aprendiz.',
    'rune_blocks',
    2,
    120000,
    40000,
  ],
  [
    'tetromino',
    'Primeira linha arcana',
    'Complete ao menos uma linha em Tetraminós antes de encerrar a execução.',
    'tetrominoes',
    1,
    160000,
    45000,
  ],
  [
    'runes',
    'Abertura lógica das runas',
    'Revele ao menos 12 células seguras após a primeira abertura. A partida precisa permanecer ativa ou terminar em vitória.',
    'inference',
    1,
    60000,
    25000,
  ],
  [
    'mirrors',
    'Feixe refletido',
    'Acione os receptores da sala Aprendiz de Espelhos.',
    'mirror_optics',
    1,
    16000,
    5000,
  ],
  [
    'towers',
    'Cerco sob orçamento',
    'Defenda a fortaleza no primeiro Cerco. Use apenas o ouro da partida.',
    'siege_towers',
    1,
    18000,
    12000,
  ],
  [
    'sudoku',
    'Grade de pistas',
    'Complete a grade de Sudoku com as pistas do cenário.',
    'constraints',
    1,
    60000,
    24000,
  ],
  [
    'chess',
    'Mate em um',
    'Encontre e execute um mate em um. Pode reiniciar o tabuleiro até 48 vezes.',
    'arcane_chess',
    1,
    40000,
    16000,
  ],
  [
    'life',
    'Padrão estável',
    'Produza o padrão estável no primeiro tabuleiro de Autômatos e confirme a evolução.',
    'automata',
    1,
    12000,
    5000,
  ],
] as const;

const expeditionLimits = { ticks: 180_000, instructions: 125_000, events: 10_000 };
const advancedContracts: Contract[] = [
  {
    ...sim(
      undefined,
      'cartografia-criptas',
      'Cartografia de criptas',
      'Encontre e use a saída da Cripta. O mapa muda entre casos. Use apenas sensores de exploração.',
      'Espacial',
      'maze',
      ['dungeon_entry', 'vision', 'mechanisms'],
      strategy07('H', 'Crypt'),
    ),
    limits: expeditionLimits,
  },
  {
    ...sim(
      undefined,
      'cavernas-ponderadas',
      'Rotas nas Cavernas',
      'Mapeie pelo menos 35 células nas Cavernas de Cristal e volte vivo à superfície.',
      'Espacial',
      'maze',
      ['vision', 'trap_sense'],
      strategy07('F', 'Crystal') + '\nif get_world_type() == WorldType.Dungeon:\n    leave_dungeon()',
    ),
    limits: expeditionLimits,
  },
  {
    ...sim(
      undefined,
      'escaramuca-tatica',
      'Escaramuça tática',
      'Vença os três adversários de uma Escaramuça. Use a posição dos alvos e termine vivo.',
      'Combate',
      'combat',
      ['encounters', 'target_sense'],
      stratB('Skirmish'),
    ),
    limits: { ticks: 45000, instructions: 24000, events: 4500 },
  },
  {
    ...sim(
      undefined,
      'capturar-ladrao',
      'Intercepte o ladrão',
      'Vença o Goblin Ladrão antes que escape. Termine com vida e recupere as moedas roubadas no encontro.',
      'Combate',
      'combat',
      ['encounters', 'position_sense'],
      stratH('GoblinRaid'),
    ),
    limits: { ticks: 45000, instructions: 24000, events: 4500 },
  },
  sim(
    undefined,
    'vez-da-guilda',
    'Seção crítica',
    'Cada agente deve somar uma vez em "protegido" enquanto possui a trava "forja". Libere a trava antes de sair.',
    'Guilda',
    'concurrency',
    ['guild_sync', 'guild_memory'],
    'if acquire_lock("forja", 400):\n    atomic_add("protegido", 1)\n    wait(30)\n    release_lock("forja")',
    2,
  ),
  sim(
    undefined,
    'mapa-cooperativo',
    'Cobertura cooperativa',
    'Cada agente deve visitar pelo menos cinco posições da arena 3×3 e encerrar com vida.',
    'Guilda',
    'concurrency',
    ['guild_company', 'movement'],
    PATROL_EXAMPLE,
    2,
  ),
  sim(
    undefined,
    'carga-hidraulica',
    'Reserva de carga arcana',
    'Aumente o estoque de energia em pelo menos 8 com um lote real de Carga Arcana na Torre 5.',
    'Indústria',
    'industry',
    ['base_energy', 'base_industry'],
    'id = enqueue_production(5, IndustrialRecipe.ArcaneCharge, 1)\nwhile get_job_state(id) != "READY":\n    wait(10)\ncollect_production(id)',
  ),
  sim(
    undefined,
    'refino-em-cascata',
    'Refino em cascata',
    'Produza gel concentrado e use o gel na liga óssea. Recolha a liga e deixe os buffers sem lotes aguardando coleta.',
    'Indústria',
    'industry',
    ['base_refining', 'base_logistics'],
    'def lote(receita):\n    id = enqueue_production(2, receita, 1)\n    while get_job_state(id) != "READY":\n        wait(10)\n    collect_production(id)\nlote(IndustrialRecipe.ConcentratedGel)\nlote(IndustrialRecipe.BoneAlloy)',
  ),
  sim(
    undefined,
    'repor-pocoes',
    'Reposição de consumíveis',
    'Fabrique lab_param("lotes") poções menores, conservando pelo menos 100 gelatinas.',
    'Produção',
    'economy',
    ['crafting', 'alchemy'],
    'craft(Recipe.MinorHealthPotion, lab_param("lotes"))',
    1,
    { lotes: 2 },
  ),
  {
    ...fn(
      1,
      'orcamento-de-lotes',
      'Orçamento de lotes',
      'Receba custos positivos e um orçamento. Retorne a maior quantidade de lotes que pode pagar sem exceder o orçamento.',
      ['lists', 'flow', 'math'],
      [[6, 3, 8, 1, 2], 6],
      3,
      'def planejar(custos, saldo):\n    n = 0\n    for custo in sorted(custos):\n        if custo > saldo:\n            break\n        saldo -= custo\n        n += 1\n    return n',
    ),
    floor: undefined,
  },
];

export const CONTRACTS: readonly Contract[] = [
  ...tower,
  ...advancedContracts,
  {
    ...sim(
      undefined,
      'cadeia-renovavel',
      'Cadeia Autossuficiente',
      'Opere a planta por 36.000 ticks sem comprar insumos. Obtenha núcleos por coleta, produza carga arcana e gel concentrado e entregue poções de expedição tanto no primeiro quanto no último terço. Preserve no último terço pelo menos 12 gelatinas, 8 ossos, 10 cristais, 4 núcleos e 8 energias. A variação final tolera somente oscilações de um lote pequeno.',
      'Indústria',
      'industry-cycle',
      ['golem', 'base_industry', 'base_energy', 'base_expeditions'],
      '# Distribua a coleta, a invocação e os lotes entre os agentes.\nprint(get_facilities())',
      8,
      {},
      [29000, 19000],
    ),
    limits: { ticks: 36_000, instructions: 40_000, events: 8_000 },
    reward: 8,
  },
  ...MINIGAMES.map(([kind, title, description, lesson, sala, ticks, instructions]) => {
    const contract = sim(
      undefined,
      'desafio-' + kind,
      title,
      description,
      'Espacial',
      'challenge-' + kind,
      [lesson],
      '# Consulte a lição do tabuleiro.\nprint(get_board_size())',
      1,
      { sala },
      [Math.round(instructions / 2), Math.round(instructions / 5)],
    );
    return { ...contract, limits: { ...contract.limits, ticks, instructions } };
  }),
];

export function contractById(id: string): Contract | undefined {
  return CONTRACTS.find((contract) => contract.id === id);
}

export function contractKey(contract: Contract) {
  return contract.id + '@' + contract.version;
}

export function floorReady(contract: Contract, progress?: EducationProgress) {
  return contract.floor === undefined || contract.floor <= (progress?.tower ?? 0) + 1;
}

export const isExam = (contract: Contract) => contract.floor !== undefined && contract.floor % 5 === 0;
