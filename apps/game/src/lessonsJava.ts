import type { Lesson } from './lessons';

/** Camada da linguagem: conceito, uso no jogo e relações vêm da página compartilhada do mesmo id. */
export type JavaPage = Pick<Lesson, 'id' | 'syntax' | 'returns' | 'example' | 'mistakes' | 'exercise'> &
  Partial<Pick<Lesson, 'title' | 'params' | 'what' | 'why' | 'inGame' | 'realWorld'>>;

const indent = (text: string, spaces: number) => text.replace(/^(?=.)/gm, ' '.repeat(spaces));

/** Programa completo, pronto para colar no editor. `members` fica na classe Main; `types`, fora dela. */
export function programa(main: string, members = '', types = ''): string {
  const util =
    /\b(?:List|ArrayList|Map|HashMap|LinkedHashMap|Set|HashSet|Deque|ArrayDeque|Queue|PriorityQueue|Arrays)\b/;
  return [
    util.test(main + members + types) ? 'import java.util.*;\n' : '',
    'import static dungeon.Game.*;\n\n',
    'public class Main {\n',
    members ? `${indent(members, 4)}\n\n` : '',
    `    public static void main(String[] args) {\n${indent(main, 8)}\n    }\n}\n`,
    types ? `\n${types}\n` : '',
  ].join('');
}

/** Os trechos de erro são fragmentos: instruções do main ou, quando começam por `static`, membros de Main. */
export const erros = (...items: [code: string, why: string][]) => items.map(([code, why]) => ({ code, why }));

/**
 * Páginas Java do grimório. Propósito, uso no jogo e relações vêm da página compartilhada; sintaxe,
 * exemplos, erros e exercícios são escritos em Java e executados pelo teste.
 */
export const JAVA_PAGES: readonly JavaPage[] = [
  {
    id: 'attack',
    what: [
      'Todo programa Java vive numa classe. O jogo executa o método main da classe Main, entre as chaves.',
      'attack(); pede um golpe no alvo à frente. O import static no topo permite chamar as funções do jogo pelo nome. Cada instrução termina em ponto e vírgula.',
    ],
    syntax: 'attack();',
    returns: 'void (nenhum valor)',
    example: programa('attack();'),
    mistakes: erros(
      ['atack();', 'Nomes são exatos: atack não existe no catálogo do jogo.'],
      ['attack()', 'Falta o ponto e vírgula no fim da instrução.'],
    ),
    exercise: 'Escreva attack(); dentro de main e rode. Depois escreva duas linhas de ataque.',
  },
  {
    id: 'collect',
    what: ['collect(); recolhe o que o inimigo derrotado deixou. Instruções rodam de cima para baixo.'],
    syntax: 'collect();',
    returns: 'void',
    example: programa('attack();\ncollect();'),
    mistakes: erros(['collect(1);', 'A coleta não recebe argumentos.']),
    exercise: 'Alterne attack(); e collect(); três vezes.',
  },
  {
    id: 'while',
    inGame:
      'Com while (true) o aventureiro farma sozinho; observe moedas e gelatina crescendo e use 1x–16x para acelerar.',
    params: 'condição: uma expressão boolean (true repete sempre)',
    what: [
      'while (condição) { ... } repete o bloco enquanto a condição for true. A condição precisa ser boolean: Java não converte números.',
      'while (true) repete para sempre. O compilador sabe disso e recusa instruções escritas depois do laço, pois elas nunca rodariam.',
    ],
    syntax: 'while (true) {\n    attack();\n    collect();\n}',
    returns: '—',
    example: programa('while (true) {\n    attack();\n    collect();\n}'),
    mistakes: erros(
      ['while true { attack(); }', 'A condição de while precisa de parênteses.'],
      ['while (1) { attack(); }', '1 é int, e a condição exige boolean.'],
      ['while (true) { attack(); }\ncollect();', 'collect() é inalcançável: o laço nunca termina.'],
    ),
    exercise: 'Faça um laço infinito que ataca e coleta.',
  },
  {
    id: 'enemy_sense',
    what: ['enemy_nearby() devolve um boolean: true ou false. Use o resultado como condição do laço.'],
    syntax: 'enemy_nearby()',
    returns: 'boolean',
    example: programa('while (enemy_nearby()) {\n    attack();\n}\ncollect();'),
    mistakes: erros(['enemy_nearby(1);', 'O sensor não recebe argumentos.']),
    exercise: 'Ataque enquanto houver inimigo e colete no fim.',
  },
  {
    id: 'movement',
    what: ['move(direção); anda uma célula. North, East, South e West são constantes do tipo Direction.'],
    syntax: 'move(North);',
    returns: 'void',
    example: programa('move(North);\nmove(East);\nattack();'),
    mistakes: erros(
      ['move(Norte);', 'Norte não foi declarado. Use North.'],
      ['move("North");', 'move() exige uma Direction, e "North" é uma String.'],
    ),
    exercise: 'Ande para o leste e ataque.',
  },
  {
    id: 'if',
    what: [
      'if (condição) instrução; roda a instrução só quando a condição é true. A condição precisa ser boolean.',
    ],
    syntax: 'if (condição) {\n    ...\n}',
    returns: '—',
    example: programa('while (true) {\n    if (enemy_nearby()) attack();\n    collect();\n}'),
    mistakes: erros(
      ['if enemy_nearby() { attack(); }', 'A condição de if precisa de parênteses.'],
      ['if (0) attack();', 'Java não trata 0 como false: a condição precisa ser boolean.'],
    ),
    exercise: 'Só ataque quando houver inimigo.',
  },
  {
    id: 'else_elif',
    title: 'else e else if',
    realWorld: 'Classificações e menus são cadeias de condições: "nota ≥ 7 aprovado, senão recuperação".',
    params: 'condição (no else if)',
    what: ['else roda quando o if falha. else if encadeia outra condição.'],
    syntax: 'if (a) {\n    ...\n} else if (b) {\n    ...\n} else {\n    ...\n}',
    returns: '—',
    example: programa(
      'while (true) {\n    if (enemy_nearby()) attack();\n    else if (false) collect();\n    else move(East);\n}',
    ),
    mistakes: erros([
      'if (enemy_nearby()) attack() else collect();',
      'Falta o ponto e vírgula antes de else.',
    ]),
    exercise: 'Ataque se houver inimigo; senão ande.',
  },
  {
    id: 'variables',
    title: 'Variáveis e tipos',
    what: [
      'Toda variável tem um tipo fixo: int e long guardam inteiros, double guarda decimais, boolean guarda true ou false, char guarda um caractere e String guarda texto. var deduz o tipo pelo valor inicial.',
      'final cria uma variável que recebe valor uma única vez. O compilador recusa ler uma variável antes de ela receber um valor.',
      'Um int ocupa 32 bits e dá a volta quando passa de 2147483647. Converter para um tipo menor exige um cast, como (int) valor.',
    ],
    syntax: 'int passos = 0;\nfinal Direction direcao = North;\nvar outro = East;\npassos += 1;',
    returns: '—',
    example: programa(
      'Direction alvo;\nfinal Direction direcao = North;\nalvo = direcao;\nint passos = 0;\npassos += 1;\nmove(alvo);',
    ),
    mistakes: erros(
      ['final Direction direcao = North;\ndirecao = East;', 'final não aceita um segundo valor.'],
      ['int passos;\nint outro = passos;', 'passos é lida antes de receber um valor.'],
      ['int vida = "dez";', '"dez" é String e não cabe em int.'],
      ['passos = 2;', 'passos não foi declarada: escreva o tipo antes do nome.'],
    ),
    exercise: 'Guarde uma direção em uma variável final e conte passos com int.',
  },
  {
    id: 'compare',
    title: 'Comparação e igualdade',
    what: [
      '== e != comparam valores primitivos e constantes do jogo. <, <=, > e >= comparam números.',
      'Com objetos, == pergunta se são a mesma referência. Para comparar o conteúdo de textos, use a.equals(b).',
    ],
    syntax: 'a == b\na != b\na < b\ntexto.equals(outro)',
    returns: 'boolean',
    example: programa(
      'int vida = 10;\nif (vida == 10) attack();\nString nome = "slime";\nif (nome.equals("slime")) collect();\nif (vida >= 5) attack();',
    ),
    mistakes: erros(
      ['int vida = 10;\nif (vida = 5) attack();', '= atribui e produz um int; a comparação é ==.'],
      ['if ("a" == 1) attack();', 'Java recusa comparar String com int.'],
    ),
    exercise: 'Compare dois textos com == e com equals() e explique a diferença.',
  },
  {
    id: 'bool_ops',
    what: [
      '&& (e), || (ou) e ! (não) só aceitam boolean e produzem boolean. && e || param assim que sabem a resposta (curto-circuito).',
    ],
    syntax: 'a && b\na || b\n!a',
    returns: 'boolean',
    example: programa(
      'boolean pronto = enemy_nearby();\nif (pronto && !false) attack();\nif (!pronto || enemy_nearby()) collect();',
    ),
    mistakes: erros(
      ['boolean b = true && 1;', '1 é int: && exige boolean dos dois lados.'],
      ['boolean b = true and false;', 'Java escreve o "e" como &&.'],
    ),
    exercise: 'Ataque só se houver inimigo e a sua variável pronto for true.',
  },
  {
    id: 'for_range',
    title: 'Laço for',
    inGame: 'Patrulhar uma linha de 3 células: for (int i = 0; i < 3; i++) { attack(); move(East); }.',
    what: [
      'for (int i = 0; i < 3; i++) { ... } junta contador, teste e passo. O bloco roda com i valendo 0, 1 e 2. for (;;) sem partes repete para sempre.',
      'for (Tipo item : coleção) percorre arrays e coleções em ordem. Contar no cabeçalho do for já está liberado; aritmética fora dele é aprendida depois.',
    ],
    syntax: 'for (int i = 0; i < 3; i++) {\n    ...\n}',
    returns: '—',
    example: programa('for (int i = 0; i < 3; i++) {\n    attack();\n    collect();\n}'),
    mistakes: erros(
      ['for (int i = 0; i < 3; i++ {\n    attack();\n}', 'Falta fechar o parêntese do cabeçalho.'],
      ['for (int i = 0, i < 3, i++) attack();', 'As três partes são separadas por ponto e vírgula.'],
    ),
    exercise: 'Ataque e colete exatamente cinco vezes.',
  },
  {
    id: 'math',
    what: [
      '+, -, *, / e %. Entre inteiros, / descarta a fração: 7 / 2 é 3, e -7 / 2 é -3. Basta um double para a conta ser decimal: 7 / 2.0 é 3.5.',
      'Dividir um inteiro por zero lança ArithmeticException. Com double, o resultado é Infinity ou NaN, que o jogo recusa.',
      'i++ devolve o valor antigo e soma 1; ++i soma 1 e devolve o novo. Math.pow(2, 3) calcula potências em double.',
    ],
    syntax: 'a + b\na / b\na % b\ni++',
    returns: 'int, long ou double, conforme os operandos',
    example: programa(
      'int golpes = 0;\nint metade = 7 / 2;\ngolpes = metade * 2 + 7 % 3;\ngolpes++;\nfor (;;) {\n    attack();\n    golpes += 1;\n}',
    ),
    mistakes: erros(
      ['int x = 1 / 0;', 'Divisão inteira por zero lança ArithmeticException.'],
      ['int x = 7 / 2.0;', 'O resultado é double e não cabe em int sem cast.'],
    ),
    exercise: 'Calcule o resto de 10 por 4 e compare 7 / 2 com 7 / 2.0.',
  },
  {
    id: 'flow',
    what: [
      'break sai do laço; continue pula para a próxima volta. switch (valor) escolhe um ramo; com case X -> não há queda para o próximo caso.',
    ],
    syntax: 'break;\ncontinue;',
    returns: '—',
    example: programa(
      'for (;;) {\n    if (enemy_nearby()) {\n        attack();\n        continue;\n    }\n    break;\n}\ncollect();',
    ),
    mistakes: erros(['break;', 'break só existe dentro de laço ou switch.']),
    exercise: 'Ataque até não haver inimigo e então pare o laço.',
  },
  {
    id: 'functions',
    title: 'Métodos e classes',
    what: [
      'static void nome() { ... } declara um método na classe Main, ao lado de main. A ordem das declarações não importa.',
      'Uma classe pode ter estado próprio: new Contador() cria um objeto, e cada objeto guarda os seus campos. Métodos sem static pertencem ao objeto.',
      'private esconde um campo das outras classes: só os métodos da própria classe o alteram.',
    ],
    syntax: 'static void ciclo() {\n    attack();\n}',
    returns: 'void quando não há return com valor',
    example: programa(
      'Guarda guarda = new Guarda();\nfor (;;) {\n    ciclo();\n    guarda.golpear();\n}',
      'static void ciclo() {\n    attack();\n    collect();\n}',
      'class Guarda {\n    private boolean pronto = true;\n\n    void golpear() {\n        if (pronto) attack();\n    }\n}',
    ),
    mistakes: erros(
      ['ciclo();', 'ciclo não foi declarado em Main nem existe no jogo.'],
      ['void ciclo() { attack(); }', 'Um método não pode ser declarado dentro de main.'],
    ),
    exercise: 'Crie um método ciclo e uma classe com um método que ataca, e use os dois.',
  },
  {
    id: 'params',
    inGame: 'static void andar(Direction d, int passos) reaproveita a mesma lógica em qualquer direção.',
    what: [
      'Cada parâmetro tem um tipo. O compilador confere a quantidade e os tipos dos argumentos. Métodos com o mesmo nome e parâmetros diferentes são sobrecargas.',
      'O construtor tem o nome da classe e recebe os valores iniciais do objeto. this.x é o campo; x sozinho é o parâmetro.',
    ],
    syntax: 'static void mover(Direction d) {\n    move(d);\n}',
    returns: '—',
    example: programa(
      'mover(North);\nmover(East, West);\nnew Passo(South).andar();',
      'static void mover(Direction d) {\n    move(d);\n}\n\nstatic void mover(Direction a, Direction b) {\n    mover(a);\n    mover(b);\n}',
      'class Passo {\n    private final Direction direcao;\n\n    Passo(Direction direcao) {\n        this.direcao = direcao;\n    }\n\n    void andar() {\n        move(direcao);\n    }\n}',
    ),
    mistakes: erros(
      ['static void mover(d) { move(d); }', 'Falta o tipo do parâmetro: Direction d.'],
      ['static int f(int a) { return a; }\nstatic int b = f("x");', 'f() espera int, não String.'],
    ),
    exercise: 'Escreva mover(Direction d, int vezes) e chame com duas direções.',
  },
  {
    id: 'returns',
    title: 'Retorno e lambdas',
    inGame:
      'Crie suas próprias "perguntas", como static boolean alvo() { return enemy_nearby() && can_attack(); }.',
    what: [
      'return devolve um valor do tipo declarado. Todo caminho de um método com tipo de retorno precisa terminar em return, ou o programa não compila.',
      'Uma interface com um único método pode receber uma lambda: x -> x + 1. A lambda só usa variáveis locais que não mudam.',
    ],
    syntax: 'static int dobro(int n) {\n    return n + n;\n}',
    returns: 'o tipo escrito antes do nome do método',
    example: programa(
      'Escolha norte = () -> North;\nmove(norte.direcao());\nmove(leste());',
      'static Direction leste() {\n    return East;\n}',
      'interface Escolha {\n    Direction direcao();\n}',
    ),
    mistakes: erros(
      ['static Direction f() { }', 'f() promete uma Direction e termina sem return.'],
      ['static Direction f() { return "North"; }', 'O valor devolvido é String, não Direction.'],
    ),
    exercise: 'Escreva um método que devolve East se houver inimigo e North caso contrário.',
  },
  {
    id: 'lists',
    title: 'Arrays e ArrayList',
    why: 'Sequências guardam rotas, histórico e itens. Arrays e ArrayList são as estruturas mais usadas em Java.',
    what: [
      'Um array tem tamanho fixo: Direction[] rota = {North, East}; rota.length é o tamanho e os índices vão de 0 a length - 1. Fora disso, ArrayIndexOutOfBoundsException.',
      'ArrayList<Direction> cresce: add, get, set, remove e size(). Declare pela interface List e importe java.util.*. O tipo entre < > é conferido pelo compilador; para números use Integer.',
      'Arrays e listas são passados por referência: duas variáveis podem apontar para a mesma coleção.',
    ],
    syntax: 'Direction[] fixa = {North, East};\nList<Direction> rota = new ArrayList<>();\nrota.add(South);',
    returns: '—',
    example: programa(
      'Direction[] fixa = {North, East};\nList<Direction> rota = new ArrayList<>();\nfor (Direction d : fixa) rota.add(d);\nrota.add(South);\nfor (Direction d : rota) move(d);',
    ),
    mistakes: erros(
      ['int[] a = {1, 2};\nint b = a[2];', 'Só existem os índices 0 e 1.'],
      ['List<Direction> rota = new ArrayList<>();\nrota.add("North");', 'A lista só aceita Direction.'],
      ['List<int> a = new ArrayList<>();', 'Tipos genéricos exigem objetos: use Integer.'],
    ),
    exercise: 'Monte uma rota quadrada numa lista e percorra com for.',
  },
  {
    id: 'tuples',
    title: 'Arrays de tamanho fixo',
    why: 'Uma posição é naturalmente um par de coordenadas; um array de dois itens ou uma classe pequena a guarda.',
    inGame: 'int[] p = get_position(); deixa x em p[0] e y em p[1].',
    what: [
      'Java não tem tuplas. Um grupo pequeno e fixo de valores vai num array: int[] celula = {2, 3}. Seu tamanho nunca muda, mas cada posição pode receber outro valor.',
      'Os sensores do jogo devolvem arrays novos: get_position() é um int[] com x no índice 0 e y no índice 1. Para dar nome aos campos, escreva uma classe com campos final.',
    ],
    syntax: 'int[] celula = {2, 3};\nint x = celula[0];',
    returns: '—',
    example: programa(
      'Direction[] par = {North, East};\nDirection primeira = par[0];\nmove(primeira);\nmove(par[1]);',
    ),
    mistakes: erros(
      ['int[] a = {1, 2};\na.length = 3;', 'O tamanho de um array não muda.'],
      ['int[] a = {1, "dois"};', 'Todos os itens têm o tipo do array.'],
    ),
    exercise: 'Guarde duas direções num array e troque os itens de lugar.',
  },
  {
    id: 'dicts',
    title: 'Map, herança e polimorfismo',
    why: 'Quando você precisa achar algo pelo nome (e não pela posição), um Map é a resposta.',
    what: [
      'Map<K, V> guarda pares de chave e valor: put, get, containsKey, getOrDefault e size. get de uma chave ausente devolve null. No jogo, HashMap e LinkedHashMap percorrem as chaves na ordem de inserção.',
      'extends cria uma classe a partir de outra e implements promete os métodos de uma interface. A chamada usa sempre a versão da classe concreta do objeto.',
      'Herança serve para "é um". Para "tem um", use composição: guarde o outro objeto num campo, como um Guarda que tem uma Rota.',
    ],
    params: 'chaves e valores são objetos: use Integer, Long, String ou constantes do jogo',
    syntax: 'Map<Direction, Integer> passos = new HashMap<>();\npassos.put(North, 2);\npassos.get(North);',
    returns: '—',
    example: programa(
      'Map<Direction, Integer> passos = new LinkedHashMap<>();\npassos.put(East, 2);\npassos.put(North, 1);\nfor (Direction d : passos.keySet()) {\n    for (int i = 0; i < passos.get(d); i++) move(d);\n}',
    ),
    mistakes: erros(
      ['Map<String, Integer> m = new HashMap<>();\nint n = m.get("x");', 'A chave falta: null não vira int.'],
      ['Map<String, Integer> m = new HashMap<>();\nm.put(1, 1);', 'A chave precisa ser String.'],
    ),
    exercise: 'Conte visitas por direção com getOrDefault.',
  },
  {
    id: 'sets',
    title: 'Set',
    what: [
      'Set<T> guarda valores sem repetição: add devolve false se o valor já estava lá; contains, remove e size completam.',
      'A igualdade usa equals e hashCode. Textos e números já os têm; numa classe sua, sobrescreva os dois. Arrays comparam por referência: guarde x + "," + y em vez de um int[].',
    ],
    syntax: 'Set<String> vistos = new HashSet<>();\nvistos.add("0,0");',
    returns: '—',
    example: programa(
      'Set<String> vistos = new HashSet<>();\nvistos.add("0,0");\nvistos.add("0,0");\nif (vistos.size() == 1) attack();',
    ),
    mistakes: erros(['Set<Integer> s = new HashSet<>();\ns.get(0);', 'Set não tem posições: use contains.']),
    exercise: 'Guarde as células visitadas numa ronda e conte quantas são distintas.',
  },
  {
    id: 'print_tech',
    title: 'System.out.println',
    what: [
      'System.out.println(valor); escreve uma linha no console do jogo. O operador + junta textos e valores.',
    ],
    syntax: 'System.out.println(valor);',
    returns: 'void',
    example: programa('System.out.println("olá");\nattack();'),
    mistakes: erros(
      ['System.out.println("a";', 'Falta fechar o parêntese.'],
      ['system.out.println("a");', 'Maiúsculas importam: a classe se chama System.'],
    ),
    exercise: 'Imprima uma mensagem antes de atacar.',
  },
  {
    id: 'debugger',
    title: 'Depurador e exceções',
    what: [
      'Breakpoints param antes da linha; o painel mostra variáveis com seus tipos e a pilha de métodos.',
      'throw lança uma exceção; try { } catch (Tipo e) { } trata aquele tipo e seus subtipos; finally sempre roda. Estenda RuntimeException para criar a sua.',
      'Limites do jogo (memória, instruções, cancelamento) e erros das funções do jogo não podem ser capturados.',
    ],
    syntax: 'try {\n    ...\n} catch (RuntimeException e) {\n    ...\n} finally {\n    ...\n}',
    returns: '—',
    example: programa(
      'try {\n    throw new IllegalStateException("sem alvo");\n} catch (IllegalStateException e) {\n    collect();\n} finally {\n    attack();\n}',
    ),
    mistakes: erros(
      ['try {\n    attack();\n}', 'try precisa de catch ou finally.'],
      ['throw "erro";', 'Só exceções podem ser lançadas.'],
    ),
    exercise: 'Lance uma exceção e trate no catch.',
  },
  {
    id: 'recursion',
    title: 'Recursão',
    what: [
      'Um método recursivo chama a si mesmo com um problema menor até o caso base. O jogo limita a profundidade de chamadas.',
      'int dá a volta em silêncio: 13! já não cabe em 32 bits. Use long quando o valor crescer.',
    ],
    syntax: 'static int fatorial(int n) {\n    return n <= 1 ? 1 : n * fatorial(n - 1);\n}',
    returns: '—',
    example: programa(
      'if (fatorial(5) == 120) attack();',
      'static int fatorial(int n) {\n    return n <= 1 ? 1 : n * fatorial(n - 1);\n}',
    ),
    mistakes: erros([
      'static int f(int n) { return f(n + 1); }\nstatic int x = f(0);',
      'Sem caso base a pilha estoura o limite.',
    ]),
    exercise: 'Some um array com recursão e confira com um laço.',
  },
];
