import { NAMESPACES } from '@dungeon/engine';
import { cppEnumerator, cppSource } from '@dungeon/scripting';
import type { JavaPage } from './lessonsJava';

const catalogs = new Set([...Object.keys(NAMESPACES), 'Direction', 'Object']);

/** A documentação da API é escrita para Python. Estes são os termos equivalentes em C++. */
export const cppDoc = (text: string) =>
  text
    .replace(/\b([A-Z]\w*)\.([A-Z]\w*)\b/g, (whole, ns: string, member: string) =>
      catalogs.has(ns) ? cppEnumerator(ns, member) : whole,
    )
    .replace(/\bNone\b/g, 'std::nullopt')
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/tupla \(([^)]*)\)/g, 'std::vector {$1}')
    .replace(/\btuplas\b/g, 'vetores');

const shared: Readonly<Record<string, Pick<JavaPage, 'title' | 'why' | 'inGame' | 'realWorld' | 'params'>>> =
  {
    while: {
      title: 'Laço while',
      inGame: 'Com while (true) { ... } o Arquimago trabalha sozinho. Use 1x a 16x para acelerar.',
      params: 'condição: uma expressão convertível para bool',
    },
    else_elif: {
      title: 'else e else if',
      realWorld: 'Classificações e menus são cadeias de condições: "nota ≥ 7 aprovado, senão recuperação".',
      params: 'condição (no else if)',
    },
    variables: { title: 'Variáveis, tipos, auto e const' },
    for_range: {
      title: 'Laço for e for de intervalo',
      inGame: 'Patrulhar três células: for (int i = 0; i < 3; i++) { attack(); move(East); }.',
      params: 'início; condição; passo — ou for (const auto& item : contêiner)',
    },
    bool_ops: { title: '&&, || e !' },
    functions: { title: 'Funções, sobrecarga e namespaces' },
    params: {
      title: 'Parâmetros por valor e por referência',
      inGame: 'void andar(Direction d, int passos) reaproveita a mesma lógica em qualquer direção.',
    },
    returns: {
      title: 'Retorno e std::optional',
      inGame: 'Crie suas próprias perguntas: bool alvo() { return enemy_nearby(); }.',
    },
    lists: {
      title: 'std::vector e std::array',
      why: 'Sequências guardam rotas, histórico e itens. std::vector cresce sozinho e libera a memória no destrutor.',
      inGame: 'Uma rota guardada num std::vector<Direction> vira o roteiro da patrulha.',
    },
    tuples: {
      title: 'Classes, structs e construtores',
      why: 'Uma posição é um par de coordenadas. Uma struct com campos x e y dá nome a cada parte; uma classe protege seus invariantes.',
      inGame: 'auto pos = get_position(); deixa x em pos[0] e y em pos[1].',
    },
    dicts: {
      title: 'std::map',
      why: 'Quando você precisa achar algo por uma chave, e não pela posição, um mapa ordenado é a resposta.',
      params: 'chave com operator< (int, std::string, enum ou classe sua)',
    },
    sets: { title: 'std::set' },
    print_tech: {
      title: 'std::cout e printf',
      realWorld: 'Programas registram eventos em logs para facilitar a investigação de falhas.',
    },
    debugger: { title: 'Depurador, exceções e assert' },
    laboratory: { title: 'Laboratório, testes e templates' },
    numeric_tools: {
      title: '<cmath>, <algorithm> e o operador ternário',
      inGame: 'Em masmorras, std::abs(x - sx) + std::abs(y - sy) estima a distância até a saída.',
    },
    list_tools: {
      params: 'iteradores, lambdas e algoritmos da biblioteca padrão',
      title: 'Algoritmos, lambdas, new/delete e RAII',
      inGame:
        'Um std::vector usado como fila e um std::set com as células vistas formam a base da exploração.',
    },
    recursion: { title: 'Recursão' },
  };

const indent = (text: string) => text.replace(/^(?=.)/gm, '    ');

const page = (
  id: string,
  syntax: string,
  what: string | string[],
  exercise: string,
  example = cppSource(indent(syntax)),
  mistakes?: [code: string, why: string][],
): JavaPage => ({
  ...shared[id],
  id,
  syntax,
  what: [what].flat(),
  example,
  returns: 'Conforme a instrução ou a assinatura da função.',
  exercise,
  mistakes: mistakes?.map(([code, why]) => ({ code, why })) ?? [
    { code: 'attack(1, 2);', why: 'A chamada deve respeitar a lista de argumentos da função.' },
  ],
});

/** Corpo de main (sem recuo) e declarações globais para o exemplo. */
const program = (body: string, members = '') => cppSource(indent(body), members);

export const CPP_PAGES: readonly JavaPage[] = [
  page(
    'attack',
    'attack();',
    'Todo programa do Arquimago é um arquivo C++17 com int main(). As funções do jogo vêm de dungeon.hpp, que já está incluído.',
    'Execute um ataque e observe o alvo.',
    undefined,
    [
      ['attack()', 'Toda instrução em C++ termina com ponto e vírgula.'],
      ['attack(;', 'Feche os parênteses da chamada.'],
    ],
  ),
  page(
    'collect',
    'attack();\ncollect();',
    'Cada instrução termina com ponto e vírgula. `collect()` recolhe o material deixado pelo inimigo.',
    'Alterne ataque e coleta.',
    undefined,
    [['attack() collect();', 'Falta o ponto e vírgula entre as duas instruções.']],
  ),
  page(
    'variables',
    'int tentativas = 3;\nconst double taxa = 0.5;\nauto total = tentativas * taxa;',
    [
      'Toda variável tem um tipo: int, long, double, bool, char ou std::string. auto deduz o tipo pelo valor inicial; const proíbe mudanças.',
      'Uma variável local sem valor inicial não tem valor definido. No jogo, ler essa variável é um erro de execução. Inicialize sempre: int x = 0; ou int x{};.',
    ],
    'Declare `double carga = 2.5;` e compare com uma variável int.',
    program('int tentativas = 3;\nconst double taxa = 0.5;\nauto total = taxa;\ntentativas = 4;\nattack();'),
    [
      ['x = 1;', 'x não foi declarada. Declare com o tipo: int x = 1;'],
      ['int x = "texto";', 'Um texto não cabe numa variável int.'],
      ['const int k = 1;\nk = 2;', 'k é const e não pode mudar.'],
    ],
  ),
  page(
    'math',
    'int golpes = 7 / 2;\nint resto = 7 % 2;\nint total = golpes + resto;',
    [
      'Divisão entre inteiros trunca em direção a zero: 7 / 2 vale 3. Com um double (7.0 / 2) a conta guarda a fração.',
      'int tem 32 bits e long tem 64. Estourar um inteiro com sinal é comportamento indefinido em C++: o jogo para o programa com um erro.',
    ],
    'Compare `7 / 2` com `7.0 / 2`.',
    program(
      'int golpes = 7 / 2;\nint resto = 7 % 2;\nint total = golpes + resto;\nfor (int i = 0; i < total; i++) attack();',
    ),
    [
      ['double d = 7.5;\nint r = d % 2;', 'O operador % só aceita inteiros.'],
      ['int x = 2 + ;', 'Falta o segundo operando da soma.'],
    ],
  ),
  page(
    'compare',
    'bool pronto = 2 < 3;',
    'Comparações devolvem bool. std::string compara conteúdo com ==, <, >; textos entre aspas sozinhos são ponteiros const char*.',
    'Experimente `<=`, `==` e `!=`.',
    program('bool pronto = 2 < 3;\nif (pronto) {\n    attack();\n}'),
    [['bool p = 1 < "a";', 'Um número não se compara com um texto.']],
  ),
  page(
    'bool_ops',
    'bool agir = true && !false;',
    '`&&` e `||` avaliam o segundo lado somente quando necessário. `!` inverte.',
    'Monte a condição inversa com `||`.',
    program('bool agir = true && !false;\nif (agir) {\n    attack();\n}'),
    [['bool a = true &&;', 'Falta o segundo operando de &&.']],
  ),
  page(
    'if',
    'if (enemy_nearby()) {\n    attack();\n}',
    'A condição fica entre parênteses. As chaves agrupam as instruções. if (auto x = f()) declara x só para o if e o else.',
    'Troque o sensor por outro que você já conhece.',
    undefined,
    [
      ['if enemy_nearby() {\n    attack();\n}', 'A condição do if precisa de parênteses.'],
      ['if (enemy_nearby()) {\n    attack()\n}', 'Falta o ponto e vírgula depois de attack().'],
    ],
  ),
  page(
    'else_elif',
    'if (enemy_nearby()) {\n    attack();\n} else {\n    move(East);\n}',
    '`else` executa quando a condição é falsa. `else if (...)` testa outra condição em seguida.',
    'Teste os dois caminhos.',
    undefined,
    [['else {\n    attack();\n}', 'else precisa vir logo depois do bloco de um if.']],
  ),
  page(
    'while',
    'while (true) {\n    attack();\n    collect();\n}',
    [
      'while (condição) { ... } repete enquanto a condição for verdadeira.',
      'do { ... } while (condição); roda o corpo pelo menos uma vez antes do teste.',
    ],
    'Controle a produção com os botões de execução e pausa.',
    undefined,
    [['while true {\n    attack();\n}', 'A condição do while precisa de parênteses.']],
  ),
  page(
    'for_range',
    'for (int i = 0; i < 3; i++) {\n    attack();\n}',
    [
      'for (início; condição; passo) junta a contagem num só lugar.',
      'for (const auto& x : v) percorre todos os itens de um contêiner sem índice.',
    ],
    'Ataque cinco vezes com um for.',
    undefined,
    [
      [
        'for (int i = 0, i < 3, i++) {\n    attack();\n}',
        'As partes do for são separadas por ponto e vírgula.',
      ],
    ],
  ),
  page(
    'flow',
    'for (int i = 0; i < 10; i++) {\n    if (i == 2) continue;\n    if (i == 5) break;\n    attack();\n}',
    '`break` sai do laço mais interno; `continue` pula para a próxima volta. Num switch, break encerra o case.',
    'Pare o laço quando não houver inimigo por perto.',
    program(
      'for (int i = 0; i < 3; i++) {\n    switch (i) {\n    case 0:\n        attack();\n        break;\n    default:\n        collect();\n    }\n}\nwhile (true) {\n    attack();\n    break;\n}',
    ),
    [['break;', 'break só existe dentro de um laço ou de um switch.']],
  ),
  page(
    'functions',
    'void golpe() {\n    attack();\n}',
    [
      'Uma função tem tipo de retorno, nome, parâmetros e corpo. Funções com o mesmo nome e parâmetros diferentes são sobrecargas.',
      'namespace agrupa nomes: namespace tatica { void golpe(); } se chama como tatica::golpe().',
    ],
    'Crie uma função que ataca e coleta.',
    program('golpe();', 'void golpe() {\n    attack();\n}'),
    [
      [
        'void golpe() {\n    attack();\n}\nvoid golpe() {\n    collect();\n}\nint main() {\n    golpe();\n}',
        'golpe() já foi definida com os mesmos parâmetros.',
      ],
    ],
  ),
  page(
    'params',
    'void andar(Direction d, int passos) {\n    for (int i = 0; i < passos; i++) move(d);\n}',
    'Parâmetros por valor recebem cópias. Com & o parâmetro é uma referência: alterar o parâmetro altera a variável de quem chamou. const T& evita cópias sem permitir alterações.',
    'Escreva void dobra(int& x) e observe a variável depois da chamada.',
    program(
      'andar(East, 2);',
      'void andar(Direction d, int passos) {\n    for (int i = 0; i < passos; i++) move(d);\n}',
    ),
    [
      [
        'void f(int& x) {\n}\nint main() {\n    f(3);\n}',
        'Uma referência não const precisa de uma variável, não de um literal.',
      ],
    ],
  ),
  page(
    'returns',
    'int dobro(int x) {\n    return x * 2;\n}',
    'return devolve o valor e encerra a função. std::optional<T> representa "talvez um valor": teste com if (r) ou r.has_value() e leia com *r.',
    'Crie uma função que devolve se há inimigo por perto.',
    program(
      'if (pronto()) {\n    attack();\n}\nint c = carga();\nif (c) {\n    collect();\n}',
      'bool pronto() {\n    return enemy_nearby();\n}\n\nint carga() {\n    return 3;\n}',
    ),
    [
      [
        'int f() {\n    return "x";\n}\nint main() {\n    f();\n}',
        'O retorno precisa combinar com o tipo da função.',
      ],
    ],
  ),
  page(
    'lists',
    'std::vector<int> v{1, 2, 3};\nv.push_back(4);\nint primeiro = v[0];',
    [
      'std::vector<T> guarda itens em sequência e cresce com push_back. size() conta os itens; at(i) verifica o índice e lança std::out_of_range.',
      'v[i] fora dos limites é comportamento indefinido; o jogo para com erro. std::array<T, N> tem tamanho fixo.',
    ],
    'Guarde uma rota num vetor e percorra com for de intervalo.',
    program('std::vector<int> v{1, 2, 3};\nv.push_back(4);\nfor (int i = 0; i < v[0]; i++) attack();'),
    [['std::vector<int> v;\nv.push(1);', 'O método de std::vector se chama push_back.']],
  ),
  page(
    'tuples',
    'struct Ponto {\n    int x;\n    int y;\n};',
    [
      'struct e class definem tipos com campos e métodos. Em class os membros começam private; em struct, public.',
      'Construtores inicializam o objeto (Ponto(int a, int b) : x(a), y(b) {}). O destrutor ~Ponto() roda quando o objeto sai de escopo: é o RAII.',
    ],
    'Crie uma struct Ponto e leia get_position() para dentro dela.',
    program(
      'Ponto a;\na.x = 1;\na.y = 2;\nPonto b = a;\nb.x = 9;\nattack();',
      'struct Ponto {\n    int x;\n    int y;\n};',
    ),
    [['struct P {\n    int x;\n}\nint main() {\n}', 'Falta ponto e vírgula depois da chave da struct.']],
  ),
  page(
    'dicts',
    'std::map<std::string, int> golpes;\ngolpes["slime"] = 3;\ngolpes["slime"]++;',
    'std::map<K, V> guarda pares em ordem de chave. m[k] cria a chave se faltar; find e count consultam sem criar.',
    'Conte quantas vezes cada inimigo apareceu.',
    program(
      'std::map<std::string, int> golpes;\ngolpes["slime"] = 2;\nfor (int i = 0; i < golpes["slime"]; i++) attack();',
    ),
    [['std::map<int> m;', 'std::map recebe dois argumentos de template: chave e valor.']],
  ),
  page(
    'sets',
    'std::set<int> vistos;\nvistos.insert(3);\nbool achou = vistos.count(3) > 0;',
    'std::set<T> guarda valores únicos em ordem. insert ignora repetidos; count devolve 0 ou 1.',
    'Marque as células visitadas num std::set.',
    program('std::set<int> vistos;\nvistos.insert(3);\nif (vistos.count(3) > 0) {\n    attack();\n}'),
    [['std::set<int> s;\ns.push_back(1);', 'std::set usa insert, não push_back.']],
  ),
  page(
    'movement',
    'move(East);\nmove(North);',
    'Direction é um enum com North, East, South e West. A arena é circular: sair por um lado volta pelo outro.',
    'Faça uma volta completa na arena.',
    undefined,
    [['move(east);', 'Os nomes das direções começam com maiúscula: East.']],
  ),
  page(
    'print_tech',
    'std::cout << "vida: " << get_health() << "\\n";',
    'std::cout << valor escreve no console; encadeie vários << na mesma linha. "\\n" ou std::endl quebra a linha. printf também está disponível.',
    'Mostre a vida e o ouro no console.',
    program('std::cout << "Pronto\\n";\nattack();'),
    [['std::cout < "x";', 'O operador de saída é <<.']],
  ),
  page(
    'debugger',
    'try {\n    throw std::runtime_error("falhou");\n} catch (const std::exception& e) {\n    std::cout << e.what() << "\\n";\n}',
    [
      'throw lança uma exceção; try/catch a captura pelo tipo. Capture por referência const: catch (const std::exception& e). Durante o desempilhamento, os destrutores dos objetos locais rodam.',
      'Erros do jogo (limites, recusa de ação, cancelamento) não são exceções C++ e não podem ser capturados.',
    ],
    'Lance e capture um std::out_of_range com vector::at.',
    program(
      'try {\n    throw std::runtime_error("falhou");\n} catch (const std::exception& e) {\n    attack();\n}\nbool pronto = true;\nassert(pronto);',
    ),
    [['try {\n    attack();\n}', 'Todo try precisa de pelo menos um catch.']],
  ),
  page(
    'laboratory',
    'template <typename T>\nT maior(T a, T b) {\n    return a < b ? b : a;\n}',
    'Templates escrevem uma função ou classe para vários tipos; o compilador deduz T pelos argumentos. No Laboratório, funções void test_nome() viram testes.',
    'Escreva um teste void test_maior() que confira maior(2, 3).',
    program(
      'if (um<int>()) {\n    attack();\n}',
      'template <typename T>\nT um() {\n    return 1;\n}\n\nvoid test_um() {\n    assert(um<int>());\n}',
    ),
    [
      [
        'template <typename T>\nT f() {\n    return 1;\n}\nint main() {\n    f();\n}',
        'Sem argumentos, T não pode ser deduzido: escreva f<int>().',
      ],
    ],
  ),
  page(
    'numeric_tools',
    'int d = std::abs(-3);\nint m = std::max(2, 5);\nint r = d > m ? d : m;',
    '<cmath> traz std::sqrt, std::pow e std::abs; <algorithm> traz std::min, std::max, std::sort e std::find. O ternário c ? a : b escolhe um valor.',
    'Calcule a distância de Manhattan até um ponto.',
    program(
      'int d = std::abs(-3);\nint m = std::max(2, 5);\nint r = d > m ? d : m;\nif (r == 5) {\n    attack();\n}',
    ),
    [['int m = std::max(2, 5.0);', 'std::max precisa de dois argumentos do mesmo tipo.']],
  ),
  page(
    'list_tools',
    'std::vector<int> v{3, 1, 2};\nstd::sort(v.begin(), v.end());\nauto pares = std::count_if(v.begin(), v.end(), [](int x) { return x % 2 == 0; });',
    [
      'Algoritmos recebem iteradores (begin(), end()) e, às vezes, uma lambda: [captura](parâmetros) { corpo }.',
      'new cria um objeto no heap e delete o destrói. Prefira objetos locais e contêineres: o destrutor libera tudo sozinho (RAII). O jogo detecta delete duplo, uso depois de delete e vazamentos.',
    ],
    'Ordene os inimigos por vida com std::sort e uma lambda.',
    program(
      'std::vector<int> v{3, 1, 2};\nstd::sort(v.begin(), v.end());\nif (v[0] == 1) {\n    attack();\n}',
    ),
    [
      [
        'int* p = new int(1);\ndelete *p;',
        'delete recebe o ponteiro devolvido por new, não o valor apontado.',
      ],
      [
        'std::vector<int> v{3, 1};\nstd::sort(v);',
        'std::sort recebe um intervalo de iteradores: std::sort(v.begin(), v.end()).',
      ],
    ],
  ),
  page(
    'recursion',
    'int fat(int n) {\n    return n <= 1 ? 1 : n * fat(n - 1);\n}',
    'Uma função recursiva chama a si mesma com um problema menor até chegar ao caso base. A pilha do Arquimago tem limite de profundidade.',
    'Calcule fib(10) recursivamente.',
    program(
      'if (fat(4) == 24) {\n    attack();\n}',
      'int fat(int n) {\n    return n <= 1 ? 1 : n * fat(n - 1);\n}',
    ),
    [
      [
        'int f(int n) {\n    return f(n);\n}\nint main() {\n    f(1)\n}',
        'Falta o ponto e vírgula depois da chamada.',
      ],
    ],
  ),
];
