import { NAMESPACES } from '@dungeon/engine';
import { rustEnumerator, rustSource } from '@dungeon/scripting';
import type { JavaPage } from './lessonsJava';

const catalogs = new Set([...Object.keys(NAMESPACES), 'Direction', 'Object']);

/** Traduz documentação da API (originalmente Python) para termos idiomáticos de Rust. */
export const rustDoc = (text: string) =>
  text
    .replace(/\b([A-Z]\w*)\.([A-Z]\w*)\b/g, (whole, ns: string, member: string) =>
      catalogs.has(ns) ? rustEnumerator(ns, member) : whole,
    )
    .replace(/\bNone\b/g, 'Option::None')
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/tupla \(([^)]*)\)/g, 'Vec [$1]')
    .replace(/\btuplas\b/g, 'vetores');

const shared: Readonly<Record<string, Pick<JavaPage, 'title' | 'why' | 'inGame' | 'realWorld' | 'params'>>> =
  {
    while: {
      title: 'Laço while e loop',
      inGame:
        'Com while true { ... } ou loop { ... } o Cavaleiro Rúnico trabalha sozinho. Use 1x a 16x para acelerar.',
      params: 'condição: expressão do tipo bool (sem parênteses obrigatórios)',
    },
    else_elif: {
      title: 'else, else if e match',
      realWorld:
        'Classificações e máquinas de estado em Rust usam cadeias else if ou pattern matching com match.',
      params: 'condição bool no else if, ou padrões nos braços de match',
    },
    variables: { title: 'Variáveis, let, let mut e ownership' },
    for_range: {
      title: 'Laço for e intervalos (0..n)',
      inGame: 'Patrulhar três células: for _ in 0..3 { attack(); move(East); }.',
      params: 'padrão in iterador (intervalo 0..n, 0..=n ou referência &colecao)',
    },
    bool_ops: { title: '&&, || e !' },
    functions: { title: 'Funções, módulos, structs e traits' },
    params: {
      title: 'Parâmetros, borrowing (&T, &mut T) e lifetimes',
      inGame: 'fn andar(dir: Direction, passos: i32) reaproveita a mesma lógica; &Vec<T> empresta sem mover.',
    },
    returns: {
      title: 'Retorno, Option<T> e lifetimes',
      inGame: 'Crie suas próprias perguntas: fn alvo() -> bool { enemy_nearby() }.',
    },
    lists: {
      title: 'Vec<T>, arrays e slices (&[T])',
      why: 'Sequências guardam rotas, histórico e itens. Vec<T> tem dono único e libera memória ao sair do escopo.',
      inGame: 'Uma rota em Vec<Direction> vira o roteiro da patrulha; &rota[0..2] cria uma fatia sem copiar.',
    },
    tuples: {
      title: 'Tuplas, structs, enums e pattern matching',
      why: 'Structs nomeiam dados; enums representam estados distintos tratados com segurança em match.',
      inGame: 'let pos = get_position(); guarda x em pos[0] e y em pos[1].',
    },
    dicts: {
      title: 'HashMap<K, V> e BTreeMap<K, V>',
      why: 'Mapas associam chaves a valores. Na VM do jogo, a ordem é determinística.',
      params: 'chave e valor tipados; use .get(&chave) para receber Option<&V>',
    },
    sets: { title: 'HashSet<T> e BTreeSet<T>' },
    print_tech: {
      title: 'println! e format!',
      realWorld:
        'Macros de formatação como println!("{}", valor) registram diagnósticos com verificação de tipos.',
    },
    debugger: { title: 'Depurador, Result<T, E>, ? e assert!' },
    laboratory: { title: 'Laboratório, testes, generics e traits' },
    numeric_tools: {
      title: 'Métodos numéricos (abs, min, max, clamp)',
      inGame: 'Em masmorras, (x - sx).abs() + (y - sy).abs() estima a distância até a saída.',
    },
    list_tools: {
      params: 'iteradores, closures, Box<T> e Drop determinístico',
      title: 'Iteradores, closures, Box<T> e Drop',
      inGame:
        'Cadeias .iter().filter().map().collect() e impl Drop gerenciam coleções e recursos com clareza.',
    },
    recursion: { title: 'Recursão' },
  };

const indent = (text: string) => text.replace(/^(?=.)/gm, '    ');

const page = (
  id: string,
  syntax: string,
  what: string | string[],
  exercise: string,
  example = rustSource(indent(syntax)),
  mistakes?: [code: string, why: string][],
): JavaPage => ({
  ...shared[id],
  id,
  syntax,
  what: [what].flat(),
  example,
  returns: 'Conforme a expressão final ou a assinatura da função.',
  exercise,
  mistakes: mistakes?.map(([code, why]) => ({ code, why })) ?? [
    { code: 'attack(1, 2);', why: 'A chamada deve respeitar a assinatura da função.' },
  ],
});

const program = (body: string, members = '') => rustSource(indent(body), members);

export const RUST_PAGES: readonly JavaPage[] = [
  page(
    'attack',
    'attack();',
    'Todo programa do Cavaleiro Rúnico é um arquivo Rust 2021 com fn main(). As funções do jogo e o prelúdio já estão disponíveis.',
    'Execute um ataque e observe o alvo.',
    undefined,
    [
      ['attack(;', 'Feche os parênteses da chamada.'],
      ['attack(1, 2);', 'attack() aceita no máximo o id de um alvo.'],
    ],
  ),
  page(
    'collect',
    'collect();',
    'Recolhe moedas e materiais da célula atual. Toda instrução de efeito termina com ponto e vírgula.',
    'Ataque e colete o espólio na sequência.',
    program('attack();\ncollect();'),
    [['collect(1);', 'collect() não recebe argumentos.']],
  ),
  page(
    'variables',
    'let mut golpes = 0;\ngolpes = 1;',
    [
      'Em Rust, variáveis são imutáveis por padrão (`let x = 1;`). Para reatribuir ou emprestar como mutável, declare `let mut`.',
      'Valores não-Copy (como `String` ou `Vec`) têm dono único (ownership): atribuir transfere a posse (move) e impede uso posterior da origem.',
    ],
    'Declare um contador com let mut e observe que let sem mut bloqueia reatribuição.',
    program('let mut golpes = 0;\ngolpes = 1;\nattack();'),
    [
      ['let x = 1;\nx = 2;', 'Variáveis sem mut são imutáveis em Rust.'],
      ['let s = String::from("runa");\nlet t = s;\nlet _ = s;', 'Use-after-move: String foi movida para t.'],
    ],
  ),
  page(
    'math',
    'let total = 2 + 3 * 4;',
    'Operadores aritméticos (+, -, *, /, %) exigem operandos numéricos compatíveis. Divisão entre inteiros trunca em direção a zero.',
    'Calcule a soma de duas parcelas e o resto da divisão.',
    program('let a = 10;\nlet b = 3;\nlet _q = a / b;\nlet _r = a % b;\nattack();'),
    [['let x = 1 + "a";', 'Rust não soma inteiro com texto.']],
  ),
  page(
    'compare',
    'let pronto = 3 >= 2;',
    'Comparações (==, !=, <, <=, >, >=) devolvem bool e exigem tipos compatíveis dos dois lados.',
    'Compare dois valores inteiros e guarde o bool.',
    program('let a = 5;\nlet _ok = a > 2;\nattack();'),
    [['let x = 1 == "1";', 'Não é possível comparar inteiro com &str.']],
  ),
  page(
    'bool_ops',
    'let ativo = true && !false;',
    'Operadores lógicos &&, || e ! atuam apenas sobre bool e usam curto-circuito.',
    'Combine duas condições com && e negue uma com !.',
    program('let a = true;\nlet b = false;\nlet _c = a && !b;\nattack();'),
    [['let x = 1 && 2;', '&& exige operandos bool em Rust.']],
  ),
  page(
    'if',
    'if enemy_nearby() {\n    attack();\n}',
    'if avalia uma expressão bool sem parênteses obrigatórios. Você também pode usar if let Some(v) = ... ou match para padrões.',
    'Só ataque quando houver inimigo na célula.',
    program('if enemy_nearby() {\n    attack();\n}'),
    [['if 1 { attack(); }', 'A condição do if em Rust precisa ser bool, não inteiro.']],
  ),
  page(
    'else_elif',
    'if enemy_nearby() {\n    attack();\n} else {\n    collect();\n}',
    'Encadeie decisões com else if e else, ou use match para testar múltiplos casos de forma legível.',
    'Ataque se houver inimigo; caso contrário, colete.',
    program('if enemy_nearby() {\n    attack();\n} else {\n    collect();\n}'),
    [['if true { attack(); } elif false { collect(); }', 'Em Rust usa-se else if, não elif.']],
  ),
  page(
    'while',
    'while enemy_nearby() {\n    attack();\n}',
    'while repete o bloco enquanto a condição for true. loop cria um laço infinito interrompido por break.',
    'Repita o ataque enquanto o inimigo permanecer próximo.',
    program('while false {\n    attack();\n}\nattack();'),
    [['while 1 { attack(); }', 'A condição do while exige bool.']],
  ),
  page(
    'for_range',
    'for _ in 0..3 {\n    attack();\n}',
    'for percorre intervalos (0..3 exclui 3; 0..=3 inclui 3) ou coleções sem risco de índice inválido.',
    'Execute três ataques seguidos com for _ in 0..3.',
    program('for _ in 0..3 {\n    attack();\n}'),
    [['for i in { attack(); }', 'Informe o iterador após in.']],
  ),
  page(
    'flow',
    'for i in 0..5 {\n    if i == 2 { break; }\n    attack();\n}',
    'break encerra o laço atual (podendo devolver valor em loop) e continue salta para a próxima iteração.',
    'Interrompa o laço ao atingir a condição desejada.',
    program('for _ in 0..3 {\n    if enemy_nearby() {\n        attack();\n        break;\n    }\n}'),
    [['break;', 'break só pode ser usado dentro de um laço.']],
  ),
  page(
    'functions',
    'fn golpear() {\n    attack();\n    collect();\n}',
    [
      'Funções organizam lógica reutilizável com `fn nome() { ... }`. Structs, enums, traits e blocos impl estruturam dados e comportamentos.',
      'Impls permitem definir métodos (&self, &mut self) e contratos (traits) verificados na compilação.',
    ],
    'Crie uma função auxiliar e chame-a dentro de main.',
    program('golpear();', 'fn golpear() {\n    attack();\n    collect();\n}'),
    [['fn golpear() { attack();', 'Feche o bloco da função com }.']],
  ),
  page(
    'params',
    'fn repetir(vezes: i32) {\n    for _ in 0..vezes { attack(); }\n}',
    [
      'Parâmetros em Rust exigem tipo explícito. Tipos não-Copy são movidos se passados por valor; passe &T para emprestar leitura ou &mut T para emprestar escrita exclusiva.',
      'Nunca existem duas referências &mut T simultâneas nem &T junto de &mut T ao mesmo dado.',
    ],
    'Escreva uma função que empresta uma referência &mut i32 para somar pontos.',
    program(
      'let mut d = East;\nandar(&mut d);\nattack();',
      'fn andar(dir: &mut Direction) {\n    *dir = North;\n}',
    ),
    [
      [
        'let mut x = 1;\nlet a = &mut x;\nlet b = &mut x;\n*a = 2;\n*b = 3;',
        'Não pode haver dois empréstimos mutáveis simultâneos.',
      ],
      ['fn f(x) {} fn main() {}', 'Todo parâmetro em Rust exige anotação de tipo.'],
    ],
  ),
  page(
    'returns',
    'fn dobrar(x: i32) -> i32 {\n    x * 2\n}',
    [
      'O tipo de retorno vai após `->`. A expressão final sem ponto e vírgula é retornada automaticamente, ou use `return`.',
      "Retornar referência exige lifetime válido (`'a`): o verificador impede referências pendentes (dangling) para locais.",
    ],
    "Crie uma função que devolve o dobro de um valor e outra que escolhe entre duas referências &'a str.",
    program('let _a = tem_alvo();\nattack();', 'fn tem_alvo() -> bool {\n    enemy_nearby()\n}'),
    [
      [
        'fn ruim() -> &String { let s = String::from("x"); &s }\nfn main() { let _ = ruim(); }',
        'Referência pendente: s morre ao fim da função.',
      ],
      [
        'fn f() -> i32 { "texto" }\nfn main() {}',
        'O valor retornado precisa coincidir com o tipo declarado.',
      ],
    ],
  ),
  page(
    'lists',
    'let mut rota = vec![North, East];\nrota.push(South);',
    'Vec<T> é um vetor dinâmico com dono único; arrays [T; N] têm tamanho fixo; fatias &[T] emprestam trechos sem copiar.',
    'Monte um Vec com direções e leia um elemento por índice.',
    program(
      'let mut nums = vec![1, 2, 3];\nnums.push(4);\nlet fatia = &nums[1..3];\nlet _n = fatia.len();\nattack();',
    ),
    [['let v = vec![1, "a"];', 'Todos os elementos de Vec<T> precisam ter o mesmo tipo.']],
  ),
  page(
    'tuples',
    'let par = (1, 2);\nlet x = par.0;',
    [
      'Tuplas agrupam valores heterogêneos acessados por .0, .1 ou desestruturação `let (x, y) = par;`.',
      'Structs e enums modelam domínios ricos; `match` desestrutura variantes com segurança.',
    ],
    'Crie um enum de ação e trate suas variantes com match.',
    program('let par = (1, 2);\nlet (x, _y) = par;\nlet _p = x;\nattack();'),
    [['let p = (1, 2);\nlet _z = p.5;', 'Índice de tupla fora dos limites.']],
  ),
  page(
    'dicts',
    'let mut mapa = HashMap::new();\nmapa.insert("ouro", 10);',
    'HashMap<K, V> e BTreeMap<K, V> guardam pares chave-valor. `.get(&chave)` devolve Option<&V>, evitando falhas por chave ausente.',
    'Insira duas chaves em um HashMap e consulte uma com .get().',
    program(
      'let mut m = HashMap::new();\nm.insert("slime", 10);\nlet _hp = m.get(&"slime").unwrap_or(&0);\nattack();',
    ),
    [
      [
        'let mut m: HashMap<i32, i32> = HashMap::new();\nm.insert("a", 1);',
        'Chave incompatível com o tipo do HashMap.',
      ],
    ],
  ),
  page(
    'sets',
    'let mut vistos = HashSet::new();\nvistos.insert(1);',
    'HashSet<T> e BTreeSet<T> mantêm elementos únicos com busca rápida e iteração determinística na VM.',
    'Registre células visitadas em um HashSet<i32>.',
    program('let mut s = HashSet::new();\ns.insert(1);\ns.insert(1);\nlet _ok = s.contains(&1);\nattack();'),
    [
      [
        'let mut s: HashSet<i32> = HashSet::new();\ns.insert("x");',
        'Elemento incompatível com HashSet<i32>.',
      ],
    ],
  ),
  page(
    'movement',
    'move(East);',
    'Move o Cavaleiro Rúnico uma célula em uma das quatro direções (North, East, South, West ou Direction::East).',
    'Ande para o leste e ataque.',
    program('move(East);\nattack();'),
    [['move("leste");', 'move() exige uma Direction, não texto.']],
  ),
  page(
    'print_tech',
    'println!("ouro: {}", 10);',
    'println! envia uma linha formatada ao console usando marcadores {} (Display) e {:?} (Debug).',
    'Imprima um valor no console sem mover a variável.',
    program('println!("Cavaleiro pronto: {}", 1);\nattack();'),
    [['println!(;', 'Feche os parênteses da macro println!.']],
  ),
  page(
    'debugger',
    'assert_eq!(2 + 2, 4);',
    [
      'Em Rust, falhas recuperáveis usam `Result<T, E>` e o operador `?` para propagar `Err`. `assert!` e `assert_eq!` verificam invariantes.',
      'Erros da API, limites de memória e cancelamento encerram a execução de forma controlada.',
    ],
    'Escreva uma função que retorna Result<i32, String> e propague o erro com ?.',
    program('assert!(true);\nattack();', ''),
    [['assert!();', 'assert! exige uma condição booleana.']],
  ),
  page(
    'laboratory',
    'fn test_exemplo() {\n    assert_eq!(1 + 1, 2);\n}',
    [
      'O Laboratório executa funções `fn test_nome()` sem parâmetros em um clone isolado da campanha.',
      'Generics `<T: Trait>` permitem escrever utilitários reutilizáveis verificados na compilação.',
    ],
    'Defina um trait e uma função genérica com bound <T: Trait>.',
    program('attack();'),
    [['attack(1, 2);', 'A chamada deve respeitar a assinatura da função.']],
  ),
  page(
    'numeric_tools',
    'let d = (-5_i32).abs();',
    'Métodos numéricos integrados (abs, min, max, clamp, pow, sqrt, floor, ceil, round) simplificam cálculos de distância e combate.',
    'Calcule a distância Manhattan entre duas coordenadas.',
    program('let d = (1 - 4_i32).abs() + (5 - 2_i32).abs();\nlet _c = d.clamp(0, 10);\nattack();'),
    [['let x = 10 / 0;\nlet _ = "a".abs();', 'Métodos numéricos só existem em tipos numéricos.']],
  ),
  page(
    'list_tools',
    'let soma: i32 = (1..=5).filter(|x| x % 2 == 0).sum();',
    [
      'Iteradores (.iter(), .filter(), .map(), .fold(), .sum(), .collect()) e closures (|x| ...) transformam coleções de forma expressiva.',
      '`Box<T>` aloca na memória virtual segura e `impl Drop` garante limpeza determinística (LIFO) ao sair do escopo.',
    ],
    'Some os elementos pares de um Vec usando iteradores e teste impl Drop.',
    program('let mut v = vec![3, 1, 2];\nv.sort();\nv.reverse();\nlet _b = Box::new(v);\nattack();'),
    [['unsafe { let _x = 1; }', 'Código unsafe é proibido no perfil seguro do jogo.']],
  ),
  page(
    'recursion',
    'fn fatorial(n: i32) -> i32 {\n    if n <= 1 { 1 } else { n * fatorial(n - 1) }\n}',
    'Funções recursivas chamam a si mesmas até atingir um caso base. A pilha virtual limita a profundidade a 48 frames.',
    'Calcule fatorial(5) com recursão e caso base explícito.',
    program(
      'let _f = fatorial(5);\nattack();',
      'fn fatorial(n: i32) -> i32 {\n    if n <= 1 {\n        return 1;\n    }\n    n * fatorial(n - 1)\n}',
    ),
    [['fn f(n: i32) -> i32 { f(n) } fn main() { f("x"); }', 'Argumento incompatível com o parâmetro i32.']],
  ),
];
