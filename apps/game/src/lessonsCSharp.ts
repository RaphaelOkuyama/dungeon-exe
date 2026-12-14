import { csharpSource } from '@dungeon/scripting';
import type { JavaPage } from './lessonsJava';

/** A documentação da API é escrita para Python. Estes são os termos equivalentes em C#. */
export const csharpDoc = (text: string) =>
  text
    .replace(/\bNone\b/g, 'null')
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/tupla \(([^)]*)\)/g, 'array [$1]')
    .replace(/\btuplas\b/g, 'arrays');

/** Textos da página compartilhada que citam Python e precisam de redação própria. */
const shared: Readonly<Record<string, Pick<JavaPage, 'title' | 'why' | 'inGame' | 'realWorld' | 'params'>>> =
  {
    while: {
      inGame: 'Com while (true) o Feiticeiro trabalha sozinho. Use 1x a 16x para acelerar.',
      params: 'condição: uma expressão bool (true repete sempre)',
    },
    else_elif: {
      title: 'else e else if',
      realWorld: 'Classificações e menus são cadeias de condições: "nota ≥ 7 aprovado, senão recuperação".',
      params: 'condição (no else if)',
    },
    variables: { title: 'Variáveis, tipos e var' },
    for_range: {
      title: 'for e foreach',
      inGame: 'Patrulhar três células: for (int i = 0; i < 3; i++) { attack(); move(East); }.',
      params: 'inicialização; condição; atualização',
    },
    bool_ops: { title: '&&, || e !' },
    functions: { title: 'Métodos e classes' },
    params: {
      title: 'Parâmetros, ref, out e genéricos',
      inGame: 'void Andar(Direction d, int passos) reaproveita a mesma lógica em qualquer direção.',
    },
    returns: {
      title: 'Retorno, propriedades e lambdas',
      inGame: 'Crie suas próprias perguntas: bool Alvo() => enemy_nearby() && can_attack();.',
    },
    lists: {
      title: 'Arrays e List<T>',
      why: 'Sequências guardam rotas, histórico e itens. Arrays e List<T> são as estruturas mais usadas em C#.',
      inGame: 'Uma rota guardada numa List<Direction> vira o roteiro da patrulha.',
    },
    tuples: {
      title: 'Structs e tipos de valor',
      why: 'Uma posição é um par de coordenadas. Um array de dois itens ou uma struct pequena a guarda.',
      inGame: 'int[] p = get_position(); deixa x em p[0] e y em p[1].',
    },
    dicts: {
      title: 'Dictionary, interfaces e herança',
      why: 'Quando você precisa achar algo pelo nome, e não pela posição, um Dictionary é a resposta.',
      params: 'TKey e TValue: qualquer tipo do perfil. Structs servem como chave.',
    },
    sets: { title: 'HashSet<T>' },
    print_tech: {
      title: 'Console.WriteLine',
      realWorld: 'Programas registram eventos em logs para facilitar a investigação de falhas.',
    },
    debugger: { title: 'Depurador e exceções' },
    numeric_tools: {
      title: 'Math.Min, Math.Max e Math.Abs',
      inGame: 'Em masmorras, Math.Abs(x - sx) + Math.Abs(y - sy) estima a distância até a saída.',
    },
    list_tools: {
      params: 'coleções do tipo indicado entre < >',
      title: 'Ordenação, filas, pilhas e texto',
      inGame: 'Uma Queue de células por visitar e um HashSet de células vistas formam a base da exploração.',
    },
    recursion: { title: 'Recursão' },
  };

const page = (
  id: string,
  syntax: string,
  what: string | string[],
  exercise: string,
  example = csharpSource(syntax),
  mistakes?: [code: string, why: string][],
): JavaPage => ({
  ...shared[id],
  id,
  syntax,
  what: [what].flat(),
  example,
  returns: 'Conforme a instrução ou a assinatura do método.',
  exercise,
  mistakes: mistakes?.map(([code, why]) => ({ code, why })) ?? [
    syntax.endsWith(';') && !syntax.startsWith('static')
      ? { code: syntax.slice(0, -1), why: 'Termine a instrução com ponto e vírgula.' }
      : { code: 'attack(1, 2);', why: 'A chamada deve respeitar a lista de argumentos do método.' },
  ],
});

export const CSHARP_PAGES: readonly JavaPage[] = [
  page(
    'attack',
    'attack();',
    'O Feiticeiro usa instruções de nível superior. `using static Dungeon.Game;` dá acesso aos métodos públicos do jogo.',
    'Execute um ataque e observe o alvo.',
  ),
  page(
    'collect',
    'attack();\ncollect();',
    'Cada instrução termina com ponto e vírgula. `collect()` recolhe o material deixado pelo inimigo.',
    'Alterne ataque e coleta.',
  ),
  page(
    'variables',
    'int tentativas = 3;\ntentativas = 4;',
    'Declare o tipo e inicialize a variável antes de ler. `var` infere um tipo estático do valor inicial.',
    'Troque o valor e compare com uma declaração `const int`.',
  ),
  page(
    'math',
    'int golpes = 7 / 2;\nlong preciso = 9_007_199_254_740_993L;',
    'Divisão entre inteiros trunca em direção a zero. `long` preserva inteiros assinados de 64 bits.',
    'Compare divisão de 7 por 2 com `7.0 / 2`.',
  ),
  page(
    'compare',
    'bool pronto = 2 < 3;',
    'Comparações retornam `bool`. Compare objetos por referência ou texto por conteúdo conforme os tipos estáticos.',
    'Experimente `<=`, `==` e `!=`.',
  ),
  page(
    'bool_ops',
    'bool agir = true && !false;',
    '`&&` e `||` avaliam o segundo lado somente quando necessário.',
    'Monte a condição inversa com `||`.',
  ),
  page(
    'if',
    'if (true) attack();',
    'A condição precisa ter tipo `bool`.',
    'Substitua `true` por um sensor que você já conhece.',
  ),
  page(
    'else_elif',
    'if (true) attack(); else attack();',
    '`else` executa quando a condição é falsa. `else if` testa outra condição.',
    'Teste os dois caminhos.',
  ),
  page(
    'while',
    'while (true) { attack(); collect(); }',
    '`while` testa a condição antes de cada repetição.',
    'Controle a produção com os botões de execução e pausa.',
  ),
  page(
    'for_range',
    'for (attack(); false;) attack();',
    'O cabeçalho organiza inicialização, condição e próxima iteração. Neste exemplo, só a ação de inicialização executa.',
    'Depois de adquirir Variáveis e Comparações, use um contador na condição.',
  ),
  page(
    'flow',
    'while (true) { attack(); break; }',
    '`break` encerra o laço. `continue` segue para a próxima iteração.',
    'Posicione a saída após duas passagens.',
  ),
  page(
    'functions',
    'static void Ciclo() {\n    attack();\n}',
    [
      'static void Nome() { ... } declara um método. Um arquivo com instruções de nível superior também aceita funções locais: void Ciclo() { ... } no próprio corpo.',
      'Uma classe agrupa campos e métodos. private esconde o campo das outras classes. Sem modificador, o membro já é privado.',
      'class é tipo de referência: depois de Guardiao b = a; as duas variáveis apontam para o mesmo objeto.',
    ],
    'Atribua aliado a outra variável e use a segunda referência.',
    csharpSource(`
Ciclo();
Guardiao aliado = new Guardiao();
aliado.Golpe();
void Ciclo() { attack(); collect(); }
class Guardiao {
    private bool pronto = true;
    public void Golpe() { if (pronto) attack(); }
}
`),
    [
      ['Ronda();', 'Ronda não foi declarada nem existe no jogo.'],
      ['void F() { attack(); } F(1);', 'F não declara parâmetros.'],
    ],
  ),
  page(
    'params',
    'void Golpe(bool ativo) {\n    if (ativo) attack();\n}',
    [
      'Cada parâmetro tem um tipo. Métodos com o mesmo nome e parâmetros diferentes são sobrecargas.',
      'O construtor tem o nome da classe e recebe os valores iniciais. this.ativo é o campo, ativo sozinho é o parâmetro. Uma subclasse repassa valores com : base(valor).',
      'Uma classe genérica recebe o tipo como parâmetro: class Cofre<T>. where T : ICarga exige que o tipo cumpra uma interface, e o compilador confere cada uso.',
      'Um argumento é copiado. Com ref, o método altera a variável de quem chamou. Com out, o método promete dar um valor a ela. Repita ref ou out na chamada.',
    ],
    'Escreva um método Contar(ref int total) e chame duas vezes.',
    csharpSource(`
Golpe(true);
new Ordem(true).Executar();
Preparar(out bool pronto);
Golpe(pronto);
Cofre<int> cofre = new Cofre<int>(5);
int energia = cofre.Item;
void Golpe(bool ativo) { if (ativo) attack(); }
void Preparar(out bool valor) { valor = true; }
class Ordem {
    private readonly bool ativa;
    public Ordem(bool ativa) { this.ativa = ativa; }
    public void Executar() { if (ativa) collect(); }
}
class Cofre<T> {
    public T Item { get; }
    public Cofre(T item) { Item = item; }
}
`),
    [
      ['void Golpe(bool ativo) { } Golpe(1);', 'Golpe espera bool, não int.'],
      ['void F(out int n) { } F(out int x);', 'Um parâmetro out precisa receber valor antes do retorno.'],
      ['void F(ref int n) { n = 1; } int x = 0; F(x);', 'Repita ref na chamada: F(ref x).'],
    ],
  ),
  page(
    'returns',
    'int Base() => 3;\npublic int Carga { get; private set; }\nFunc<int> leitura = () => Base();',
    [
      'return devolve um valor do tipo declarado. => abrevia um corpo com uma única expressão. Todo caminho precisa retornar.',
      'Uma propriedade parece um campo, mas executa código: get calcula a leitura e set recebe value. { get; set; } cria o armazenamento sozinho, e private set restringe a escrita à própria classe.',
      'Um delegate é um tipo de função. Func<int,int> recebe e devolve int, Action não devolve nada. Uma lambda n => n + 1 cria o valor, e o nome de um método também serve: Action golpe = attack;.',
      'A lambda captura a variável, não uma cópia: se a variável muda, a lambda enxerga o valor novo.',
    ],
    'Crie uma propriedade que limite a vida entre 0 e 100.',
    csharpSource(`
Selo selo = new Selo();
selo.Carga = 4;
Func<int> leitura = () => selo.Carga;
selo.Carga = 6;
int estoque = leitura();
Action golpe = attack;
golpe();
int Base() => 3;
int total = Base();
Celula origem = new Celula() { X = 2, Y = 4 };
Celula copia = origem;
copia.X = 9;
int x = origem.X;
struct Celula { public int X; public int Y; }
class Selo {
    private int carga;
    public int Carga { get => carga; set { carga = value; } }
}
`),
    [
      ['int F() { }', 'F promete int e termina sem return.'],
      ['Func<int,int> f = n => "a";', 'A lambda precisa devolver int.'],
      ['var f = n => n + 1;', 'A lambda precisa de um tipo delegate declarado.'],
    ],
  ),
  page(
    'lists',
    'int[] pontos = { 3, 5 };\nList<int> rota = new List<int>();\nrota.Add(7);',
    [
      'Array tem tamanho fixo, Length e índices de 0 a Length - 1. Fora disso ocorre IndexOutOfRangeException. int[,] é uma matriz retangular: m[linha, coluna].',
      'List<T> cresce com Add e informa Count. T é conferido pelo compilador, e List<int> guarda os números sem conversão.',
      'Arrays e listas são referências. Para copiar, use new List<int>(original).',
      'Sort() usa a ordem natural. Sort((a, b) => b - a) recebe um comparador: negativo coloca a antes de b. Não altere a lista dentro do foreach que a percorre.',
    ],
    'Monte uma rota, ordene em ordem decrescente e leia o segundo elemento.',
    csharpSource(`
int[] pontos = { 3, 5, 4 };
List<int> rota = new List<int>(pontos);
rota.Add(7);
rota.Sort();
int maior = rota[3];
foreach (int ponto in rota) attack();
`),
    [
      ['List<int> a = new List<int>(); a.Add("x");', 'A lista só aceita int.'],
      ['int[] a = { 1, "dois" };', 'Todos os itens têm o tipo do array.'],
      ['int[] a = { 1 }; a.Add(2);', 'Um array não cresce. Use List<int>.'],
    ],
  ),
  page(
    'tuples',
    'struct Celula {\n    public int X;\n    public int Y;\n}',
    [
      'struct é tipo de valor: a atribuição copia todos os campos. Mudar a cópia não muda o original. Um campo que guarda array ou classe copia só a referência.',
      'class é tipo de referência. Escolha struct para valores pequenos, como uma coordenada, e class para algo com identidade.',
      'lista[0].X = 3 não compila quando o item é struct, porque a lista entrega uma cópia. Guarde numa variável, altere e devolva à lista. Num array, a[0].X = 3 altera o item.',
      'Os sensores de posição entregam um int[] com x no índice 0 e y no índice 1. Tuplas (x, y) do C# ficam fora do perfil do jogo.',
    ],
    'Na página Retorno há uma struct completa. Troque struct por class e explique a diferença no painel de variáveis.',
    csharpSource(`
int x = 2;
int y = 4;
`),
    [
      ['var celula = (2, 4);', 'Tuplas ficam fora do perfil. Declare uma struct.'],
      ['int x; int y = x;', 'x precisa de valor antes da leitura.'],
    ],
  ),
  page(
    'dicts',
    'Dictionary<string,int> mapa = new Dictionary<string,int>();\nmapa["lotes"] = 2;\n\ninterface ICarga { int Energia(); }\nclass Cristal : ICarga { public int Energia() => 5; }',
    [
      'Dictionary<K,V> liga chave a valor. Ler uma chave ausente lança KeyNotFoundException. TryGetValue(chave, out int valor) consulta sem exceção.',
      'foreach entrega KeyValuePair<K,V>, com Key e Value. Keys e Values percorrem só um dos lados.',
      'Os genéricos do C# são reificados: typeof(List<int>) e typeof(List<string>) são tipos distintos em execução.',
      'Uma interface descreve o que um objeto faz. A classe implementa com : ICarga, e a chamada usa a versão da classe real do objeto. Herança e interfaces também pedem a página Métodos e classes.',
      'virtual permite que a subclasse troque o método com override, e abstract obriga. base.Metodo() chama a versão da classe base.',
    ],
    'Some os valores com foreach e compare com uma busca por chave.',
    csharpSource(`
Dictionary<string,int> mapa = new Dictionary<string,int>();
mapa["lotes"] = 2;
mapa["energia"] = 5;
foreach (KeyValuePair<string,int> par in mapa) attack();
`),
    [
      ['Dictionary<string,int> m = new Dictionary<string,int>(); m[1] = 1;', 'A chave precisa ser string.'],
      ['Dictionary<string,int> m = new Dictionary<string,int>(); string s = m["a"];', 'O valor é int.'],
    ],
  ),
  page(
    'sets',
    'HashSet<int> vistos = new HashSet<int>();\nvistos.Add(2);',
    [
      'HashSet<T> guarda cada valor uma vez. Add devolve false se o valor já existe. Contains consulta, UnionWith e ExceptWith combinam conjuntos.',
      'Uma struct é comparada pelos campos, portanto serve como célula visitada. Uma classe é comparada por referência.',
    ],
    'Adicione o mesmo número duas vezes e consulte Count.',
    csharpSource(`
HashSet<int> vistos = new HashSet<int>();
vistos.Add(2);
vistos.Add(2);
int distintos = vistos.Count;
`),
    [
      [
        'HashSet<int> s = new HashSet<int>(); int a = s[0];',
        'HashSet não tem posições. Use Contains ou foreach.',
      ],
    ],
  ),
  page('movement', 'move(East);', 'Direções são constantes tipadas do jogo.', 'Experimente North e West.'),
  page(
    'print_tech',
    'Console.WriteLine("Pronto");',
    'Console.WriteLine envia texto ao console do jogo.',
    'Mostre uma mensagem depois do ataque.',
  ),
  page(
    'debugger',
    'try {\n    ...\n} catch (Exception e) {\n    ...\n} finally {\n    ...\n}',
    [
      'O breakpoint para antes da linha. O Watch avalia locais e expressões puras: propriedades e métodos não executam ali.',
      'throw new Exception("motivo") interrompe o bloco. catch recebe o tipo indicado e as subclasses, when acrescenta uma condição e finally sempre executa. Derive de Exception para criar a sua.',
      'Limites do jogo, cancelamento e erros das funções do jogo não são capturados.',
    ],
    'Pause antes do ataque e observe o escopo do catch.',
    csharpSource(
      'try { throw new Exception("Treino"); } catch (Exception) { attack(); } finally { collect(); }',
    ),
    [
      ['try { attack(); }', 'try precisa de catch ou finally.'],
      ['throw "erro";', 'Só exceções podem ser lançadas.'],
    ],
  ),
  page(
    'laboratory',
    'int carga = 5;\nFunc<int> leitura = () => carga;\nAction golpe = () => attack();',
    [
      'O Laboratório roda numa cópia da campanha. Nada do que acontece ali muda o progresso.',
      'Func<int> representa um delegate que retorna int. A lambda captura a variável carga e lê o valor do momento da chamada.',
    ],
    'No Laboratório, compare a captura com a atribuição de carga a uma segunda variável.',
    csharpSource(`
int carga = 5;
Func<int> leitura = () => carga;
carga = 7;
int valor = leitura();
Action golpe = () => attack();
golpe();
`),
    [
      ['Func<int> f = () => attack();', 'attack() não devolve valor. Use Action.'],
      ['Action a = () => attack(); a(1);', 'Action sem tipos não recebe argumentos.'],
    ],
  ),
  page(
    'numeric_tools',
    'int menor = Math.Min(3, 8);\nint distancia = Math.Abs(-4);\ndouble raiz = Math.Sqrt(9);',
    [
      'Math.Min, Math.Max e Math.Abs conservam o tipo dos argumentos. Math.Sqrt, Math.Floor e Math.Round trabalham com double.',
      'Math.Round arredonda a metade para o par mais próximo: Math.Round(2.5) vale 2. O cast (int)2.9 descarta a fração.',
      'checked(a + b) lança OverflowException quando o resultado não cabe. Sem checked, o inteiro dá a volta.',
    ],
    'Calcule a distância de Manhattan entre duas coordenadas.',
    csharpSource(
      'int menor = Math.Min(3, 8);\nint distancia = Math.Abs(-4);\ndouble raiz = Math.Sqrt(9);\nif (distancia > menor) attack();',
    ),
    [
      ['int n = Math.Sqrt(9);', 'Math.Sqrt devolve double. Converta com (int).'],
      ['Math.Min("a", 1);', 'Math.Min recebe números.'],
    ],
  ),
  page(
    'list_tools',
    'Queue<int> fila = new Queue<int>();\nfila.Enqueue(1);\nint primeiro = fila.Dequeue();',
    [
      'Queue<T> atende na ordem de chegada com Enqueue e Dequeue. Stack<T> devolve o último com Push e Pop. TryDequeue e TryPop evitam a exceção da coleção vazia.',
      'PriorityQueue<T,P> devolve primeiro a menor prioridade. Ela não aceita foreach.',
      'List<T> tem Insert, Remove, RemoveAll, Find, IndexOf e Sort. string tem Split, Replace, Substring e Trim, e cada chamada devolve um texto novo.',
      '$"total: {n}" monta texto com valores. string.Join(", ", lista) junta os itens.',
    ],
    'Percorra células numa Queue e depois troque por Stack. Compare a ordem.',
    csharpSource(`
Queue<int> fila = new Queue<int>();
fila.Enqueue(1);
fila.Enqueue(2);
Stack<int> pilha = new Stack<int>();
pilha.Push(1);
pilha.Push(2);
int primeiro = fila.Dequeue();
int ultimo = pilha.Pop();
string texto = $"{primeiro} e {ultimo}";
attack();
`),
    [
      ['Queue<int> f = new Queue<int>(); f.Push(1);', 'Queue usa Enqueue. Push pertence a Stack.'],
      ['string s = "a"; s[0] = \'b\';', 'string é imutável.'],
    ],
  ),
  page(
    'recursion',
    'int Fatorial(int n) => n <= 1 ? 1 : n * Fatorial(n - 1);',
    [
      'Um método recursivo chama a si mesmo com um problema menor até o caso base. O jogo limita a profundidade a 48 chamadas.',
      'int dá a volta em silêncio: 13! não cabe em 32 bits. Use long ou checked.',
    ],
    'Some um array com recursão e confira com um laço.',
    csharpSource(
      'if (Fatorial(5) == 120) attack();\nint Fatorial(int n) => n <= 1 ? 1 : n * Fatorial(n - 1);',
    ),
    [['int F(int n) { F(n - 1); }', 'O método promete int e precisa de return.']],
  ),
];
