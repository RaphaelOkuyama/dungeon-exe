import { NAMESPACES } from '@dungeon/engine';
import { cEnumerator, cSource } from '@dungeon/scripting';
import type { JavaPage } from './lessonsJava';

const catalogs = new Set([...Object.keys(NAMESPACES), 'Direction', 'Object']);

/** A documentação da API é escrita para Python. Estes são os termos equivalentes em C. */
export const cDoc = (text: string) =>
  text
    .replace(/\b([A-Z]\w*)\.([A-Z]\w*)\b/g, (whole, ns: string, member: string) =>
      catalogs.has(ns) ? cEnumerator(ns, member) : whole,
    )
    .replace(/\b(North|East|South|West)\b/g, (d: string) => d.toUpperCase())
    .replace(/\bNone\b/g, 'NULL')
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/tupla \(([^)]*)\)/g, 'array {$1}')
    .replace(/\btuplas\b/g, 'arrays');

/** Textos da página compartilhada que citam Python e precisam de redação própria. */
const shared: Readonly<Record<string, Pick<JavaPage, 'title' | 'why' | 'inGame' | 'realWorld' | 'params'>>> =
  {
    while: {
      title: 'Laço while',
      inGame: 'Com while (true) { ... } o Guardião trabalha sozinho. Use 1x a 16x para acelerar.',
      params: 'condição: uma expressão escalar (zero é falso, qualquer outro valor é verdadeiro)',
    },
    else_elif: {
      title: 'else e else if',
      realWorld: 'Classificações e menus são cadeias de condições: "nota ≥ 7 aprovado, senão recuperação".',
      params: 'condição (no else if)',
    },
    variables: { title: 'Variáveis, tipos e inicialização' },
    for_range: {
      title: 'Laço for',
      inGame: 'Patrulhar três células: for (int i = 0; i < 3; i++) { attack(); move(EAST); }.',
      params: 'início; condição; passo',
    },
    bool_ops: { title: '&&, || e !' },
    functions: { title: 'Funções, typedef e enum' },
    params: {
      title: 'Parâmetros e passagem por valor',
      inGame: 'void andar(Direction d, int passos) reaproveita a mesma lógica em qualquer direção.',
    },
    returns: {
      title: 'Retorno e códigos de erro',
      inGame: 'Crie suas próprias perguntas: bool alvo(void) { return enemy_nearby(); }.',
    },
    lists: {
      title: 'Arrays e ponteiros',
      why: 'Sequências guardam rotas, histórico e itens. Em C, o array e o ponteiro são a base de todas as estruturas.',
      inGame: 'Uma rota guardada num Direction rota[4] vira o roteiro da patrulha.',
    },
    tuples: {
      title: 'Structs',
      why: 'Uma posição é um par de coordenadas. Uma struct com campos x e y dá nome a cada parte.',
      inGame: 'IntArray pos = get_position(); deixa x em pos.items[0] e y em pos.items[1].',
    },
    dicts: {
      title: 'Tabelas de busca e ValueMap',
      why: 'Quando você precisa achar algo por uma chave, e não pela posição, uma tabela de busca é a resposta.',
      params: 'chave: índice inteiro ou enum; para texto, arrays paralelos com strcmp',
    },
    sets: { title: 'Conjuntos com arrays de bool' },
    print_tech: {
      title: 'printf e puts',
      realWorld: 'Programas registram eventos em logs para facilitar a investigação de falhas.',
    },
    debugger: { title: 'Depurador, assert e códigos de erro' },
    laboratory: { title: 'Laboratório, testes e static' },
    numeric_tools: {
      title: 'abs, math.h e o operador ternário',
      inGame: 'Em masmorras, abs(x - sx) + abs(y - sy) estima a distância até a saída.',
    },
    list_tools: {
      params: 'ponteiros, tamanhos em bytes (size_t) e textos terminados em \\0',
      title: 'Memória dinâmica, filas e textos',
      inGame:
        'Um array usado como fila e um array de bool com as células vistas formam a base da exploração.',
    },
    recursion: { title: 'Recursão' },
  };

const indent = (text: string) => text.replace(/^(?=.)/gm, '    ');

const page = (
  id: string,
  syntax: string,
  what: string | string[],
  exercise: string,
  example = cSource(indent(syntax)),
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
const program = (body: string, members = '') => cSource(indent(body), members);

export const C_PAGES: readonly JavaPage[] = [
  page(
    'attack',
    'attack();',
    'Todo programa do Guardião é um arquivo C com int main(void). As funções do jogo vêm de dungeon.h, que já está incluído.',
    'Execute um ataque e observe o alvo.',
    undefined,
    [
      ['attack()', 'Toda instrução em C termina com ponto e vírgula.'],
      ['attack(;', 'Feche os parênteses da chamada.'],
    ],
  ),
  page(
    'collect',
    'attack();\ncollect();',
    'Cada instrução termina com ponto e vírgula. Quebras de linha e espaços só organizam o texto. `collect()` recolhe o material deixado pelo inimigo.',
    'Alterne ataque e coleta.',
    undefined,
    [['attack() collect();', 'Falta o ponto e vírgula entre as duas instruções.']],
  ),
  page(
    'variables',
    'int tentativas = 3;\ntentativas = 4;',
    [
      'Toda variável tem um tipo escrito antes do nome: int, long, double, bool ou char. O tipo define quantos bytes ela ocupa e quais valores cabem nela.',
      'Uma variável local sem valor inicial guarda lixo. No jogo, ler essa variável antes de gravar é um erro de execução. Inicialize na declaração: int x = 0;.',
    ],
    'Declare `double carga = 2.5;` e compare com uma variável int.',
    program('int tentativas = 3;\ntentativas = 4;\nattack();'),
    [
      ['x = 1;', 'x não foi declarada. Declare com o tipo: int x = 1;'],
      ['int x = "texto";', 'Um texto (const char *) não cabe numa variável int.'],
      ['int x = 1;\nint x = 2;', 'x já foi declarada neste bloco.'],
    ],
  ),
  page(
    'math',
    'int golpes = 7 / 2;\nint resto = 7 % 2;\nint total = golpes + resto;',
    [
      'Divisão entre inteiros trunca em direção a zero: 7 / 2 vale 3. Com um double (7.0 / 2) a conta guarda a fração.',
      'int tem 32 bits (até 2147483647) e long tem 64. Estourar um inteiro com sinal é comportamento indefinido em C: o jogo para o programa com um erro em vez de inventar um valor.',
    ],
    'Compare `7 / 2` com `7.0 / 2`.',
    program('int golpes = 7 / 2;\nint resto = 7 % 2;\nint total = golpes + resto;\nattack();'),
    [
      ['double d = 7.5;\nint r = d % 2;', 'O operador % só aceita inteiros.'],
      ['int x = 2 + ;', 'Falta o segundo operando da soma.'],
    ],
  ),
  page(
    'compare',
    'bool pronto = 2 < 3;',
    'Comparações devolvem 1 (verdadeiro) ou 0 (falso). bool guarda true ou false. Textos não se comparam com ==, que compararia endereços: use strcmp.',
    'Experimente `<=`, `==` e `!=`.',
    program('bool pronto = 2 < 3;\nif (pronto) {\n    attack();\n}'),
    [['bool p = 1 < "a";', 'Um número não se compara com um texto.']],
  ),
  page(
    'bool_ops',
    'bool agir = true && !false;',
    '`&&` e `||` avaliam o segundo lado somente quando necessário. `!` inverte. Em C, qualquer valor diferente de zero conta como verdadeiro.',
    'Monte a condição inversa com `||`.',
    program('bool agir = true && !false;\nif (agir) {\n    attack();\n}'),
    [['bool a = true and false;', 'C escreve o E lógico como &&.']],
  ),
  page(
    'if',
    'if (enemy_nearby()) {\n    attack();\n}',
    'A condição fica entre parênteses. As chaves agrupam as instruções; sem chaves, só a primeira instrução fica dentro do if.',
    'Troque o sensor por outro que você já conhece.',
    undefined,
    [
      ['if enemy_nearby() {\n    attack();\n}', 'A condição do if precisa de parênteses.'],
      ['if (enemy_nearby()) {\n    attack()\n}', 'Falta o ponto e vírgula depois de attack().'],
    ],
  ),
  page(
    'else_elif',
    'if (enemy_nearby()) {\n    attack();\n} else {\n    move(EAST);\n}',
    '`else` executa quando a condição é falsa. `else if (...)` testa outra condição em seguida.',
    'Teste os dois caminhos.',
    undefined,
    [['else {\n    attack();\n}', 'else precisa vir logo depois do bloco de um if.']],
  ),
  page(
    'while',
    'while (true) {\n    attack();\n    collect();\n}',
    [
      'while (condição) { ... } repete enquanto a condição for verdadeira. while (true) repete sempre.',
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
      'for (início; condição; passo) junta contador, teste e passo. O corpo roda com i valendo 0, 1 e 2.',
      'A variável declarada no cabeçalho só existe dentro do laço. Contar no cabeçalho já está liberado; aritmética fora dele é aprendida depois.',
    ],
    'Conte até 5 e ataque em cada volta.',
    undefined,
    [
      [
        'for (int i = 0, i < 3, i++) {\n    attack();\n}',
        'As três partes são separadas por ponto e vírgula.',
      ],
    ],
  ),
  page(
    'flow',
    'while (true) {\n    attack();\n    break;\n}',
    [
      '`break` encerra o laço mais interno. `continue` segue para a próxima volta.',
      'switch (valor) { case 0: ... break; default: ... } escolhe um caso por número. Sem break, a execução continua no caso seguinte.',
    ],
    'Posicione a saída após duas passagens.',
    program(
      'for (int i = 0; i < 3; i++) {\n    switch (i) {\n    case 0:\n        attack();\n        break;\n    default:\n        collect();\n    }\n}\nwhile (true) {\n    attack();\n    break;\n}',
    ),
    [['break;', 'break só existe dentro de um laço ou de um switch.']],
  ),
  page(
    'functions',
    'void ciclo(void) {\n    attack();\n    collect();\n}',
    [
      'void nome(void) { ... } declara uma função fora de main. O void da frente diz que ela não devolve valor; o (void), que não recebe parâmetros.',
      'Em C, a função precisa estar declarada antes do uso: escreva-a acima de main ou declare antes um protótipo, void ciclo(void);.',
      'typedef dá nome a um tipo. enum cria constantes inteiras com nome: typedef enum { MODO_ATAQUE, MODO_COLETA } Modo;.',
    ],
    'Crie uma função para cada modo e escolha uma com switch.',
    program(
      'ciclo();\nagir();',
      'typedef enum { MODO_ATAQUE, MODO_COLETA } Modo;\n\nstatic Modo modo = MODO_COLETA;\n\nvoid ciclo(void) {\n    attack();\n    collect();\n}\n\nvoid agir(void) {\n    switch (modo) {\n    case MODO_COLETA:\n        collect();\n    }\n}',
    ),
    [
      ['ronda();', 'ronda não foi declarada nem existe no jogo.'],
      [
        'void f(void) {\n    attack();\n}\nf();',
        'Funções não podem ser declaradas dentro de outra função; declare fora de main.',
      ],
    ],
  ),
  page(
    'params',
    'void golpe(bool ativo) {\n    if (ativo) {\n        attack();\n    }\n}',
    [
      'Cada parâmetro tem tipo e nome: void andar(Direction d, int passos).',
      'C passa argumentos por valor: a função recebe uma cópia, e mudar o parâmetro não muda a variável de quem chamou. Para alterar o original, a função recebe o endereço dela, um ponteiro (página Arrays e ponteiros).',
      'Uma struct passada por valor também é copiada inteira.',
    ],
    'Escreva andar(Direction d, int passos) e chame com duas direções.',
    program(
      'golpe(true);\nandar(EAST, 1);\nint vida = 3;\nzerar(vida);\nif (vida) {\n    attack();\n}',
      'void golpe(bool ativo) {\n    if (ativo) {\n        attack();\n    }\n}\n\nvoid andar(Direction d, int passos) {\n    for (int i = 0; i < passos; i++) {\n        move(d);\n    }\n}\n\nvoid zerar(int n) {\n    n = 0;\n}',
    ),
    [
      ['move();', 'move recebe uma Direction; falta o argumento.'],
      ['move("EAST");', 'move recebe uma Direction, não um texto.'],
    ],
  ),
  page(
    'returns',
    'bool pronto(void) {\n    return enemy_nearby();\n}',
    [
      'O tipo antes do nome é o tipo devolvido. return entrega o valor e encerra a função.',
      'Uma função C devolve um único valor. Para informar falha, devolva um código (0 para sucesso, -1 para erro) ou um bool e grave o resultado por um ponteiro de saída, como bool get_ally_health(int id, int *out) da API.',
      'Usar o valor de uma função que terminou sem return é erro de execução no jogo.',
    ],
    'Devolva -1 quando não houver alvo e trate o código em main.',
    program(
      'if (pronto()) {\n    attack();\n}\nint c = carga();\nif (c) {\n    collect();\n}',
      'bool pronto(void) {\n    return enemy_nearby();\n}\n\nint carga(void) {\n    return 3;\n}',
    ),
    [
      ['int x = attack();', 'attack devolve void: não há valor para guardar.'],
      ['return "ok";', 'main devolve int, não um texto.'],
    ],
  ),
  page(
    'lists',
    'Direction rota[3] = {EAST, NORTH, WEST};\nmove(rota[0]);',
    [
      'Um array guarda N valores do mesmo tipo, lado a lado, com tamanho fixo: int v[3]. Os índices vão de 0 a N - 1, e sizeof(v) / sizeof(v[0]) dá N.',
      'Um ponteiro guarda um endereço. &x é o endereço de x e *p lê ou grava o valor apontado. O nome de um array vira ponteiro para o primeiro item: p[i] e *(p + i) são a mesma coisa.',
      'Ler ou gravar fora do array é comportamento indefinido em C. No jogo, o programa para com "Acesso fora dos limites"; desreferenciar NULL também para.',
      'A API devolve sequências em structs somente leitura, como IntArray: len diz o tamanho e items aponta para os valores.',
    ],
    'Percorra a rota com um for e mova em cada direção.',
    program(
      'Direction rota[3] = {EAST, NORTH, WEST};\nfor (int i = 0; i < 3; i++) {\n    move(rota[i]);\n}\nint golpes = 0;\nint *p = &golpes;\n*p = 2;\nfor (int i = 0; i < golpes; i++) {\n    attack();\n}',
    ),
    [
      ['int a[2] = {1, 2, 3};', 'O array tem 2 posições e recebeu 3 valores.'],
      ['int a[2] = {0};\na = 0;', 'Um array não recebe atribuição inteira; grave item por item.'],
      ['int n = 1;\nint p = &n;', 'O endereço de n é um int *, não um int.'],
    ],
  ),
  page(
    'tuples',
    'struct Ponto {\n    int x;\n    int y;\n};',
    [
      'Uma struct agrupa campos com nome: struct Ponto a = {1, 2}; a.x lê o campo x.',
      'Atribuir ou passar uma struct copia todos os campos. Para mexer no original, use um ponteiro: p->x é o mesmo que (*p).x.',
      'Os resultados da API chegam em structs: IntArray pos = get_position(); deixa x em pos.items[0] e y em pos.items[1].',
    ],
    'Copie um Ponto, mude a cópia e compare os campos.',
    program(
      'struct Ponto a = {1, 2};\nstruct Ponto b = a;\nb.x = 9;\nattack();',
      'struct Ponto {\n    int x;\n    int y;\n};',
    ),
    [
      ['struct P {\n    int x;\n};\nstruct P p = {1};\np.z = 1;', 'struct P não tem o campo z.'],
      [
        'struct P {\n    int x;\n};\nstruct P p = {1};\nint n = p;',
        'Uma struct inteira não cabe num int; leia o campo: p.x.',
      ],
    ],
  ),
  page(
    'dicts',
    'int passos[4] = {0};\npassos[EAST] = 2;',
    [
      'C não tem dicionário embutido. Quando a chave é um enum ou um número pequeno, um array indexado pela chave é a tabela mais rápida: passos[EAST].',
      'Para chaves de texto, guarde dois arrays paralelos, nomes e valores, e procure com strcmp(a, b) == 0. strcmp compara o conteúdo; == compararia endereços.',
      'Quando a API devolve um mapa, ele chega como ValueMap: len, keys e values, com keys[i] ligado a values[i].',
    ],
    'Conte quantas vezes cada direção aparece numa rota.',
    program(
      'const char *nome[4] = {[NORTH] = "norte", [EAST] = "leste", [SOUTH] = "sul", [WEST] = "oeste"};\nint passos[4] = {0};\npassos[EAST] = 2;\nfor (int i = 0; i < passos[EAST]; i++) {\n    move(EAST);\n}',
    ),
    [
      [
        'int t[4] = {0};\nt["leste"] = 1;',
        'O índice de um array precisa ser inteiro; para chaves de texto use strcmp numa tabela.',
      ],
      ['int t[2] = {[5] = 1};', 'A chave 5 passa do tamanho da tabela.'],
    ],
  ),
  page(
    'sets',
    'bool visto[16] = {false};\nvisto[3] = true;',
    [
      'C não tem conjunto. Para chaves pequenas, um array de bool marca os membros: visto[x] = true adiciona e visto[x] testa.',
      'Uma célula (x, y) vira um índice único: y * largura + x.',
      'Os bits de um unsigned long também guardam até 64 membros: marcas |= 1ul << x.',
    ],
    'Marque as células visitadas e evite repetir passos.',
    program('bool visto[16] = {false};\nvisto[3] = true;\nif (visto[3]) {\n    attack();\n}'),
    [['bool visto[4] = {false};\nvisto.add(3);', 'Um array não tem métodos; grave com visto[3] = true.']],
  ),
  page(
    'movement',
    'move(EAST);',
    'Direções são constantes do tipo Direction, em maiúsculas: NORTH, EAST, SOUTH e WEST.',
    'Experimente NORTH e WEST.',
    undefined,
    [
      ['move(East);', 'Em C as direções são escritas em maiúsculas: EAST.'],
      ['move("EAST");', 'move recebe uma Direction, não um texto.'],
    ],
  ),
  page(
    'print_tech',
    'printf("Pronto\\n");',
    [
      'printf, de <stdio.h>, envia texto ao console do jogo. %d mostra um int, %ld um long, %f um double, %s um texto e %c um caractere; \\n termina a linha.',
      'puts(texto) imprime e já quebra a linha. O #include <stdio.h> no topo é obrigatório.',
    ],
    'Mostre uma mensagem depois do ataque.',
    undefined,
    [
      ['printf("%d\\n");', 'O formato pede um valor (%d), mas nenhum foi passado.'],
      ['printf("%d\\n", "texto");', '%d espera um int, não um texto.'],
    ],
  ),
  page(
    'debugger',
    'assert(pronto);',
    [
      'O breakpoint para antes da linha. O Watch avalia variáveis e expressões sem chamadas, ponteiros nem campos.',
      'C não tem exceções. Uma função informa falha pelo valor devolvido ou por uma variável de estado, e quem chama testa logo depois. assert(condição), de <assert.h>, para o programa quando a condição é falsa e mostra o texto dela.',
      'Comportamento indefinido (NULL, acesso fora dos limites, uso após free, estouro) para o programa com mensagem e linha. Limites do jogo e cancelamento também param o programa.',
    ],
    'Pause antes do ataque e observe a variável erro.',
    program(
      'tentar();\nbool pronto = true;\nassert(pronto);\nif (erro) {\n    collect();\n}',
      'static int erro = 0;\n\nvoid tentar(void) {\n    erro = 1;\n    if (enemy_nearby()) {\n        attack();\n        erro = 0;\n    }\n}',
    ),
    [
      ['assert();', 'assert recebe uma condição.'],
      ['try {\n    attack();\n} catch (e) {\n}', 'C não tem try/catch; teste o código de erro devolvido.'],
    ],
  ),
  page(
    'laboratory',
    'void test_pronto(void) {\n    assert(pronto());\n}',
    [
      'O Laboratório roda numa cópia da campanha. Nada do que acontece ali muda o progresso.',
      'Cada função void test_nome(void) vira um teste: o Laboratório chama uma por vez, e um assert falso reprova o teste.',
      'Uma variável static dentro da função guarda o valor entre chamadas. É o jeito C de lembrar estado sem expor uma global.',
    ],
    'Escreva um teste para cada função de decisão do seu programa.',
    program(
      'test_pronto();\nif (primeira_vez()) {\n    attack();\n}',
      'bool pronto(void) {\n    return true;\n}\n\nbool primeira_vez(void) {\n    static bool primeira = true;\n    if (primeira) {\n        primeira = false;\n        return true;\n    }\n    return false;\n}\n\nvoid test_pronto(void) {\n    assert(pronto());\n}',
    ),
    [
      ['assert(attack());', 'attack devolve void; assert precisa de uma condição.'],
      ['assert(true, false);', 'assert recebe uma única condição.'],
    ],
  ),
  page(
    'numeric_tools',
    'int menor = 3 < 8 ? 3 : 8;\ndouble raiz = sqrt(9.0);',
    [
      'C não tem min nem max para int: a < b ? a : b escolhe o menor. fmin e fmax trabalham com double.',
      'abs, de <stdlib.h>, dá o valor absoluto de um int. sqrt, floor, ceil, round e fabs, de <math.h>, trabalham com double.',
      'Converter double para int com (int)x descarta a fração: (int)2.9 vale 2. Um valor que não cabe no int para o programa.',
    ],
    'Calcule a distância de Manhattan entre duas coordenadas.',
    program(
      'int menor = 3 < 8 ? 3 : 8;\ndouble raiz = sqrt(9.0);\nif ((int)raiz == menor) {\n    attack();\n}\nif (abs(-4) == 4) {\n    collect();\n}',
    ),
    [
      ['int x = abs(1, 2);', 'abs recebe um único argumento.'],
      ['double r = sqrt("9");', 'sqrt recebe um double, não um texto.'],
    ],
  ),
  page(
    'list_tools',
    'int *fila = malloc(3 * sizeof(int));\nfree(fila);',
    [
      'malloc(n), de <stdlib.h>, reserva n bytes e devolve um ponteiro; calloc também zera os bytes e realloc muda o tamanho. Toda memória reservada volta com free(p), uma única vez.',
      'Depois do free o ponteiro fica pendente: usá-lo de novo é erro (uso após free). O malloc não zera os bytes, então grave antes de ler.',
      'Um array vira fila com um índice de início e pilha com um topo que sobe e desce. qsort(base, n, sizeof base[0], comparar) ordena com uma função que compara dois itens.',
      'Texto em C é um array de char terminado em \\0. strlen mede, strcpy copia, strcmp compara e strcat concatena; o destino precisa de espaço para o \\0.',
    ],
    'Percorra células usando o array como fila e depois como pilha. Compare a ordem.',
    program(
      'int *fila = malloc(3 * sizeof(int));\nfila[0] = 3;\nfila[1] = 1;\nfila[2] = 2;\nint inicio = 0;\nint primeiro = fila[inicio];\ninicio++;\nfree(fila);\nchar texto[8];\nstrcpy(texto, "fim");\nif (strlen(texto) == 3) {\n    if (primeiro == 3) {\n        attack();\n    }\n}',
    ),
    [
      ['int *p = malloc(4);\nfree(p, 4);', 'free recebe só o ponteiro.'],
      [
        'const char *t = "abc";\nt[0] = \'b\';',
        'Um literal de texto é somente leitura; copie para um array char antes de alterar.',
      ],
      ['char s[3] = "abcd";', 'O texto não cabe no array.'],
    ],
  ),
  page(
    'recursion',
    'int fatorial(int n) {\n    if (n <= 1) {\n        return 1;\n    }\n    return n * fatorial(n - 1);\n}',
    [
      'Uma função recursiva chama a si mesma com um problema menor até o caso base. O jogo limita a profundidade a 48 chamadas.',
      'Cada chamada ganha suas próprias variáveis locais na pilha. int tem 32 bits: 13! já não cabe, e o estouro para o programa. long vai até 20!.',
    ],
    'Some um array com recursão e confira com um laço.',
    program(
      'if (fatorial(5) == 120) {\n    attack();\n}',
      'int fatorial(int n) {\n    if (n <= 1) {\n        return 1;\n    }\n    return n * fatorial(n - 1);\n}',
    ),
    [
      [
        'int fatorial(int n) {\n    return n * fatorial(n - 1)\n}\n\nint main(void) {\n    fatorial(3);\n}',
        'Falta o ponto e vírgula depois do return.',
      ],
    ],
  ),
];
