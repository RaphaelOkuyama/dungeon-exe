import { goSource } from '@dungeon/scripting';
import type { JavaPage } from './lessonsJava';

/** A documentação da API é escrita para Python. Estes são os termos equivalentes em Go. */
export const goDoc = (text: string) =>
  text
    .replace(/\bNone\b/g, 'nil')
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/tupla \(([^)]*)\)/g, 'slice [$1]')
    .replace(/\btuplas\b/g, 'slices');

/** Textos da página compartilhada que citam Python e precisam de redação própria. */
const shared: Readonly<Record<string, Pick<JavaPage, 'title' | 'why' | 'inGame' | 'realWorld' | 'params'>>> =
  {
    while: {
      title: 'for como while',
      inGame: 'Com for { ... } o Necromante trabalha sozinho. Use 1x a 16x para acelerar.',
      params: 'condição: uma expressão bool (sem condição, repete sempre)',
    },
    else_elif: {
      title: 'else e else if',
      realWorld: 'Classificações e menus são cadeias de condições: "nota ≥ 7 aprovado, senão recuperação".',
      params: 'condição (no else if)',
    },
    variables: { title: 'Variáveis, := e valores zero' },
    for_range: {
      title: 'for de três partes e for com intervalo',
      inGame: 'Patrulhar três células: for i := 0; i < 3; i++ { attack(); move(East) }.',
      params: 'inicialização; condição; atualização',
    },
    bool_ops: { title: '&&, || e !' },
    functions: { title: 'Funções, structs e métodos' },
    params: {
      title: 'Parâmetros, ponteiros e variádicas',
      inGame: 'func andar(d Direction, passos int) reaproveita a mesma lógica em qualquer direção.',
    },
    returns: {
      title: 'Múltiplos retornos, erros e funções como valor',
      inGame: 'Crie suas próprias perguntas: func alvo() bool { return enemy_nearby() }.',
    },
    lists: {
      title: 'Arrays e slices',
      why: 'Sequências guardam rotas, histórico e itens. Em Go, o slice é a estrutura mais usada.',
      inGame: 'Uma rota guardada num []Direction vira o roteiro da patrulha.',
    },
    tuples: {
      title: 'Structs e cópia de valores',
      why: 'Uma posição é um par de coordenadas. Um slice de dois itens ou uma struct pequena a guarda.',
      inGame: 'p := get_position() deixa x em p[0] e y em p[1].',
    },
    dicts: {
      title: 'Maps e interfaces',
      why: 'Quando você precisa achar algo pelo nome, e não pela posição, um map é a resposta.',
      params: 'map[K]V: K precisa ser comparável (números, strings, structs de comparáveis).',
    },
    sets: { title: 'Conjuntos com map[T]bool' },
    print_tech: {
      title: 'fmt.Println e fmt.Printf',
      realWorld: 'Programas registram eventos em logs para facilitar a investigação de falhas.',
    },
    debugger: { title: 'Depurador, defer, panic e recover' },
    laboratory: { title: 'Laboratório, closures e goroutines' },
    numeric_tools: {
      title: 'min, max e o pacote math',
      inGame: 'Em masmorras, abs(x-sx) + abs(y-sy) estima a distância até a saída.',
    },
    list_tools: {
      params: 'slices, strings e canais do tipo indicado',
      title: 'Ordenação, filas, pilhas, texto e canais',
      inGame: 'Um slice usado como fila e um map de células vistas formam a base da exploração.',
    },
    recursion: { title: 'Recursão' },
  };

const page = (
  id: string,
  syntax: string,
  what: string | string[],
  exercise: string,
  example = goSource('\t' + syntax.replace(/\n/g, '\n\t')),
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
    { code: 'attack(1, 2)', why: 'A chamada deve respeitar a lista de argumentos da função.' },
  ],
});

/** Corpo de main e declarações de pacote para o exemplo. */
const program = (body: string, members = '') => goSource(body.replace(/^\n/, ''), members);

export const GO_PAGES: readonly JavaPage[] = [
  page(
    'attack',
    'attack()',
    'Todo programa do Necromante é um pacote main com func main(). As funções do jogo já estão disponíveis sem import.',
    'Execute um ataque e observe o alvo.',
    undefined,
    [['attack(', 'Feche os parênteses da chamada.']],
  ),
  page(
    'collect',
    'attack()\ncollect()',
    'Uma instrução por linha; o ponto e vírgula é opcional. `collect()` recolhe o material deixado pelo inimigo.',
    'Alterne ataque e coleta.',
    undefined,
    [['attack() collect()', 'Duas instruções na mesma linha precisam de ponto e vírgula entre elas.']],
  ),
  page(
    'variables',
    'tentativas := 3\ntentativas = 4\n_ = tentativas',
    [
      '`:=` declara e inicializa, com o tipo inferido do valor. `var x int` declara com o valor zero do tipo: 0, "", false ou nil.',
      'Go recusa variável declarada e não usada. `_ = x` descarta o valor de propósito.',
    ],
    'Troque `:=` por `var tentativas int = 3` e compare.',
    program('\ttentativas := 3\n\ttentativas = 4\n\t_ = tentativas\n\tattack()'),
    [
      ['x := 1', 'x foi declarado e nunca usado.'],
      ['var x int = "texto"\n\t_ = x', 'Uma string não cabe numa variável int.'],
    ],
  ),
  page(
    'math',
    'golpes := 7 / 2\nresto := 7 % 2\n_ = golpes + resto',
    [
      'Divisão entre inteiros trunca em direção a zero: 7 / 2 vale 3. int tem 64 bits e dá a volta em silêncio quando estoura.',
      'Go não mistura int e float64: converta com float64(n) ou int(x).',
    ],
    'Compare `7 / 2` com `7.0 / 2`.',
    program('\tgolpes := 7 / 2\n\tresto := 7 % 2\n\t_ = golpes + resto\n\tattack()'),
    [
      ['x := 1 / 0\n\t_ = x', 'Divisão por zero constante é erro de compilação.'],
      ['a := 1\n\tb := 2.5\n\t_ = a + b', 'int e float64 não se misturam sem conversão.'],
    ],
  ),
  page(
    'compare',
    'pronto := 2 < 3\n_ = pronto',
    'Comparações devolvem `bool`. Strings comparam por conteúdo; structs comparam campo a campo.',
    'Experimente `<=`, `==` e `!=`.',
    program('\tpronto := 2 < 3\n\t_ = pronto\n\tattack()'),
    [['p := 1 < "a"\n\t_ = p', 'Só valores de tipos compatíveis podem ser comparados.']],
  ),
  page(
    'bool_ops',
    'agir := true && !false\n_ = agir',
    '`&&` e `||` avaliam o segundo lado somente quando necessário.',
    'Monte a condição inversa com `||`.',
    program('\tagir := true && !false\n\t_ = agir\n\tattack()'),
    [['a := 1 && true\n\t_ = a', '&& exige dois valores bool.']],
  ),
  page(
    'if',
    'if true {\n\tattack()\n}',
    'A condição não tem parênteses, precisa ter tipo `bool` e as chaves são obrigatórias.',
    'Substitua `true` por um sensor que você já conhece.',
    undefined,
    [
      ['if true attack()', 'O corpo do if precisa de chaves.'],
      ['if 1 { attack() }', 'A condição precisa ser bool; Go não converte números.'],
    ],
  ),
  page(
    'else_elif',
    'if true {\n\tattack()\n} else {\n\tattack()\n}',
    '`else` executa quando a condição é falsa. `else if` testa outra condição. O else fica na mesma linha da chave que fecha.',
    'Teste os dois caminhos.',
    undefined,
    [
      [
        'if true { attack() }\n\telse { attack() }',
        'else precisa ficar na mesma linha que a chave de fechamento.',
      ],
    ],
  ),
  page(
    'while',
    'for {\n\tattack()\n\tcollect()\n}',
    'Go só tem o laço `for`. `for condição { }` funciona como while e `for { }` repete sem parar.',
    'Controle a produção com os botões de execução e pausa.',
    undefined,
    [['while true { attack() }', 'Go não tem while. Use for.']],
  ),
  page(
    'for_range',
    'for i := 0; i < 3; i++ {\n\tattack()\n}',
    [
      'O cabeçalho organiza inicialização, condição e atualização, sem parênteses.',
      'Desde o Go 1.22, `for i := range 3` também conta de 0 a 2, e cada volta tem a sua própria variável i.',
    ],
    'Troque o cabeçalho por `for i := range 3` e compare.',
    program('\tfor range 3 {\n\t\tattack()\n\t}'),
    [['for (i := 0; i < 3; i++) { attack() }', 'O cabeçalho do for não leva parênteses.']],
  ),
  page(
    'flow',
    'for {\n\tattack()\n\tbreak\n}',
    '`break` encerra o laço. `continue` segue para a próxima volta. Rótulos (`fora:`) escolhem qual laço interromper.',
    'Posicione a saída após duas passagens.',
    undefined,
    [['break', 'break só existe dentro de for, switch ou select.']],
  ),
  page(
    'functions',
    'func ciclo() {\n\tattack()\n}',
    [
      'func nome() { ... } declara uma função no nível do pacote, fora de main.',
      'type cria um tipo nomeado. Um método tem receptor: func (g Guardiao) Golpe() { ... }. Structs agrupam campos (veja Structs).',
      'Structs são valores: b := a copia todos os campos. Para compartilhar, use ponteiro: b := &a.',
    ],
    'Copie um Guardiao para outra variável, altere a cópia e compare.',
    program(
      '\tciclo()\n\taliado := Guardiao(true)\n\taliado.Golpe()',
      'func ciclo() {\n\tattack()\n\tcollect()\n}\n\ntype Guardiao bool\n\nfunc (g Guardiao) Golpe() {\n\tif g {\n\t\tattack()\n\t}\n}',
    ),
    [
      ['ronda()', 'ronda não foi declarada nem existe no jogo.'],
      ['func f() { attack() }\n\tf()', 'Funções nomeadas não podem ser declaradas dentro de outra função.'],
    ],
  ),
  page(
    'params',
    'func golpe(ativo bool) {\n\tif ativo {\n\t\tattack()\n\t}\n}',
    [
      'Cada parâmetro tem um tipo depois do nome. Parâmetros vizinhos do mesmo tipo podem compartilhá-lo: (a, b int).',
      'Os argumentos são copiados. Para alterar a variável de quem chamou, passe um ponteiro: func contar(total *int) { *total++ } e chame contar(&n).',
      'Um receptor ponteiro (func (o *Ordem) Marcar()) altera a struct original. Go pega o endereço sozinho quando a variável é endereçável.',
      '`...int` aceita qualquer número de argumentos, que chegam como um []int.',
    ],
    'Escreva contar(total *int) e chame duas vezes.',
    program(
      '\tgolpe(true)\n\tpronto := false\n\tmarcar(&pronto)\n\tif pronto {\n\t\tattack()\n\t}',
      'func golpe(ativo bool) {\n\tif ativo {\n\t\tattack()\n\t}\n}\n\nfunc marcar(pronto *bool) {\n\t*pronto = true\n}',
    ),
    [
      ['g := func(a int) { _ = a }\n\tg("x")', 'Uma string não serve como argumento int.'],
      ['g := func(a int) { _ = a }\n\tg()', 'Faltam argumentos na chamada.'],
    ],
  ),
  page(
    'returns',
    'func pronto() bool {\n\treturn true\n}',
    [
      'O tipo de retorno vem depois dos parâmetros. Uma função pode devolver vários valores: func dividir(a, b int) (int, error).',
      'O padrão de Go é devolver um error por último e testar `if err != nil` logo depois da chamada.',
      'Funções são valores: f := func() int { return n } captura n e lê o valor no momento da chamada.',
    ],
    'Devolva um erro quando a carga for zero e trate-o em main.',
    program(
      '\tif pronto() {\n\t\tattack()\n\t}\n\tif ok, err := estado(); ok {\n\t\t_ = err\n\t\tcollect()\n\t}\n\tsensor := func() bool {\n\t\treturn true\n\t}\n\tif sensor() {\n\t\tattack()\n\t}',
      'func pronto() bool {\n\treturn true\n}\n\nfunc estado() (bool, error) {\n\treturn true, nil\n}',
    ),
    [
      ['f := func() int { attack() }\n\t_ = f()', 'A função promete int e precisa terminar com return.'],
      [
        'f := func() (int, bool) { return 1, true }\n\tx := f()\n\t_ = x',
        'f devolve dois valores; receba os dois.',
      ],
    ],
  ),
  page(
    'lists',
    'rota := []Direction{East, North}\nrota = append(rota, West)',
    [
      'Um array tem tamanho fixo no tipo: [3]int. Um slice ([]int) é uma janela sobre um array e cresce com append.',
      'append pode devolver um slice novo: sempre guarde o resultado. len(s) dá o tamanho e s[i] lê um item; fora dos limites, o programa entra em pânico.',
      'Dois slices podem dividir o mesmo array: alterar s[1:3] altera s.',
    ],
    'Percorra a rota com `for _, d := range rota`.',
    program(
      '\trota := []Direction{East, North}\n\trota = append(rota, West)\n\tfor range rota {\n\t\tattack()\n\t}',
    ),
    [
      ['s := []int{1}\n\tappend(s, 2)', 'O resultado de append precisa ser guardado.'],
      ['var a [2]int\n\ta[5] = 1', 'Índice constante fora do array é erro de compilação.'],
    ],
  ),
  page(
    'tuples',
    'type Ponto struct {\n\tX, Y int\n}',
    [
      'Uma struct agrupa valores e dá nome a cada parte: Ponto{1, 2} ou Ponto{X: 1, Y: 2}.',
      'Atribuir ou passar uma struct copia todos os campos. Arrays também são copiados; slices e maps não.',
    ],
    'Copie um Ponto, mude a cópia e compare com ==.',
    program(
      '\ta := Ponto{X: 1, Y: 2}\n\tb := a\n\tb.X = 9\n\t_ = b\n\tattack()',
      'type Ponto struct {\n\tX, Y int\n}',
    ),
    [['type P struct { X int }\n\tp := P{Z: 1}\n\t_ = p', 'P não tem o campo Z.']],
  ),
  page(
    'dicts',
    'estoque := map[string]int{"gel": 2}\nestoque["osso"]++',
    [
      'map[K]V associa chaves a valores. Ler uma chave ausente devolve o valor zero; `v, ok := m[k]` informa se ela existe.',
      'Um map declarado com var é nil: ler funciona, gravar entra em pânico. Crie com make(map[K]V) ou com um literal.',
      'Uma interface lista métodos. Qualquer tipo com esses métodos a satisfaz, sem declarar nada. A ordem de um range sobre map no jogo é a de inserção; em Go real ela é aleatória.',
    ],
    'Conte quantas vezes cada direção aparece numa rota.',
    program(
      '\testoque := map[string]int{"gel": 2}\n\testoque["osso"] = 1\n\t_, ok := estoque["osso"]\n\tvar qualquer any = ok\n\t_ = qualquer\n\tfor range estoque {\n\t\tattack()\n\t}',
    ),
    [
      ['var m map[string]int\n\tm = 1', 'Um int não serve como map.'],
      ['m := map[[]int]int{}\n\t_ = m', 'Slices não são comparáveis e não servem como chave.'],
    ],
  ),
  page(
    'sets',
    'visto := map[int]bool{}\nvisto[3] = true',
    [
      'Go não tem tipo conjunto. map[T]bool guarda os membros: visto[x] = true adiciona e visto[x] testa.',
      'delete(visto, x) remove. len(visto) conta os membros.',
    ],
    'Marque as células visitadas e evite repetir passos.',
    program('\tvisto := map[int]bool{}\n\tvisto[3] = true\n\tif visto[3] {\n\t\tattack()\n\t}'),
    [['visto := map[int]bool{}\n\tvisto.Add(3)', 'map não tem métodos; grave com visto[3] = true.']],
  ),
  page(
    'movement',
    'move(East)',
    'Direções são constantes tipadas do jogo: North, East, South e West, também escritas Direction.North.',
    'Experimente North e West.',
    undefined,
    [['move("East")', 'move recebe uma Direction, não uma string.']],
  ),
  page(
    'print_tech',
    'fmt.Println("Pronto")',
    'fmt.Println envia texto ao console do jogo, separando os valores por espaço. fmt.Printf formata com verbos como %d, %s e %v.',
    'Mostre uma mensagem depois do ataque.',
    undefined,
    [['fmt.Println("a"', 'Feche os parênteses da chamada.']],
  ),
  page(
    'debugger',
    'defer func() {\n\tif r := recover(); r != nil {\n\t\tattack()\n\t}\n}()',
    [
      'O breakpoint para antes da linha. O Watch avalia variáveis e expressões puras: chamadas não executam ali.',
      'defer agenda uma chamada para o fim da função, em ordem inversa. panic interrompe a função; recover, dentro de um defer, recupera o valor e o programa continua.',
      'Erros comuns em Go são valores do tipo error, não pânico. Limites do jogo, cancelamento e erros das funções do jogo não são recuperáveis.',
    ],
    'Pause antes do ataque e observe o valor recuperado.',
    program('\tdefer collect()\n\tdefer func() {\n\t\trecover()\n\t\tattack()\n\t}()\n\tpanic("treino")'),
    [
      ['defer attack', 'defer precisa de uma chamada de função.'],
      ['r := recover\n\t_ = r', 'recover é chamado com parênteses.'],
    ],
  ),
  page(
    'laboratory',
    'go func() {\n\tc <- 1\n}()',
    [
      'O Laboratório roda numa cópia da campanha. Nada do que acontece ali muda o progresso.',
      '`go f()` inicia uma goroutine. No jogo elas são tarefas cooperativas: trocam de vez em pontos fixos, na mesma ordem a cada execução.',
      'Um canal (make(chan int)) entrega valores entre goroutines. Sem buffer, quem envia espera quem recebe. select escolhe o primeiro caso pronto, na ordem do código.',
      'Só a goroutine main chama as funções do jogo. Quando todas esperam para sempre, o programa para com deadlock.',
    ],
    'Calcule dois valores em goroutines e some os resultados recebidos pelo canal.',
    program('\tc := make(chan bool)\n\tgo func() {\n\t\tc <- true\n\t}()\n\tif <-c {\n\t\tattack()\n\t}'),
    [
      ['c := make(chan bool)\n\tc <- 1', 'Um canal de bool não recebe int.'],
      ['go attack()', 'Funções do jogo só podem ser chamadas pela goroutine main.'],
    ],
  ),
  page(
    'numeric_tools',
    'menor := min(3, 8)\nraiz := math.Sqrt(9)\n_ = raiz',
    [
      'min e max são embutidos desde o Go 1.22 e conservam o tipo. O pacote math trabalha com float64: math.Sqrt, math.Floor, math.Abs.',
      'Converter float64 para int descarta a fração: int(2.9) vale 2. math.Round(2.5) vale 3.',
    ],
    'Calcule a distância de Manhattan entre duas coordenadas.',
    program('\tmenor := min(3, 8)\n\traiz := math.Sqrt(9)\n\tif int(raiz) == menor {\n\t\tattack()\n\t}'),
    [
      ['n := math.Sqrt(9)\n\tvar k int = n\n\t_ = k', 'math.Sqrt devolve float64. Converta com int(...).'],
      ['x := min("a", 1)\n\t_ = x', 'min precisa de valores do mesmo tipo ordenável.'],
    ],
  ),
  page(
    'list_tools',
    'fila := []int{1, 2}\nprimeiro := fila[0]\nfila = fila[1:]',
    [
      'Um slice vira fila com fila = fila[1:] e pilha com p = p[:len(p)-1]. sort.Ints e slices.Sort ordenam no lugar.',
      'strings.Split, strings.Join, strings.Contains e strings.Builder trabalham com texto. Strings são bytes UTF-8 imutáveis; range sobre string devolve runas.',
      'strconv.Itoa e strconv.Atoi convertem entre número e texto; Atoi devolve também um error.',
    ],
    'Percorra células usando o slice como fila e depois como pilha. Compare a ordem.',
    program(
      '\tfila := []int{3, 1, 2}\n\tsort.Ints(fila)\n\tprimeiro := fila[0]\n\tfila = fila[1:]\n\ttexto := strings.Join([]string{strconv.Itoa(primeiro), "fim"}, " ")\n\tif len(fila) == 2 {\n\t\tif strings.HasPrefix(texto, "1") {\n\t\t\tattack()\n\t\t}\n\t}',
    ),
    [
      ['s := "abc"\n\ts[0] = \'b\'', 'string é imutável.'],
      ['n := strconv.Atoi("1")\n\t_ = n', 'Atoi devolve dois valores: o número e o error.'],
    ],
  ),
  page(
    'recursion',
    'func fatorial(n int) int {\n\tif n <= 1 {\n\t\treturn 1\n\t}\n\treturn n * fatorial(n-1)\n}',
    [
      'Uma função recursiva chama a si mesma com um problema menor até o caso base. O jogo limita a profundidade a 48 chamadas.',
      'int tem 64 bits: 21! já não cabe e o valor dá a volta em silêncio.',
    ],
    'Some um slice com recursão e confira com um laço.',
    program(
      '\tif fatorial(5) == 120 {\n\t\tattack()\n\t}',
      'func fatorial(n int) int {\n\tif n <= 1 {\n\t\treturn 1\n\t}\n\treturn n * fatorial(n-1)\n}',
    ),
    [
      [
        'f := func(n int) int { attack() }\n\t_ = f(1)',
        'A função promete int e precisa terminar com return.',
      ],
    ],
  ),
];
