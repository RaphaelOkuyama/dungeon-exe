import type { Lesson } from './lessons';

/** Camada da linguagem: conceito, uso no jogo e relações vêm da página compartilhada do mesmo id. */
export type JavaScriptPage = Pick<Lesson, 'id' | 'syntax' | 'returns' | 'example' | 'mistakes' | 'exercise'> &
  Partial<Pick<Lesson, 'title' | 'params' | 'what'>>;
type Page = JavaScriptPage;

/**
 * Páginas JavaScript do grimório. Cada uma reaproveita o propósito, o uso no jogo e as relações da página
 * compartilhada do mesmo conhecimento; sintaxe, exemplos, erros e exercícios são escritos em JavaScript.
 */
export const JAVASCRIPT_PAGES: readonly Page[] = [
  {
    id: 'attack',
    what: [
      'Uma instrução JavaScript termina em ponto e vírgula. attack(); pede ao aventureiro um golpe no alvo à frente.',
    ],
    syntax: 'attack();',
    returns: 'undefined',
    example: 'attack();',
    mistakes: [{ code: 'atack();', why: 'Nomes são exatos: atack não existe (ReferenceError).' }],
    exercise: 'Escreva attack(); e rode. Depois escreva duas linhas de ataque.',
  },
  {
    id: 'collect',
    what: ['collect(); recolhe o que o inimigo derrotado deixou. Instruções rodam de cima para baixo.'],
    syntax: 'collect();',
    returns: 'undefined',
    example: 'attack();\ncollect();',
    mistakes: [{ code: 'collect(1);', why: 'A coleta não recebe argumentos.' }],
    exercise: 'Alterne attack(); e collect(); três vezes.',
  },
  {
    id: 'while',
    params: 'condição: qualquer expressão (true repete sempre)',
    what: [
      'while (condição) { ... } repete o bloco enquanto a condição for verdadeira. A condição fica entre parênteses e o bloco entre chaves.',
      'while (true) repete para sempre; cada ação gasta ticks, então o relógio do mundo avança.',
    ],
    syntax: 'while (true) {\n  attack();\n  collect();\n}',
    returns: '—',
    example: 'while (true) {\n  attack();\n  collect();\n}',
    mistakes: [{ code: 'while true { attack(); }', why: 'A condição de while precisa de parênteses.' }],
    exercise: 'Faça um laço infinito que ataca e coleta.',
  },
  {
    id: 'enemy_sense',
    what: ['enemy_nearby() devolve true ou false. Use o resultado como condição do laço.'],
    syntax: 'enemy_nearby()',
    returns: 'boolean (true ou false)',
    example: 'while (enemy_nearby()) {\n  attack();\n}\ncollect();',
    mistakes: [{ code: 'enemy_nearby(1);', why: 'O sensor não recebe argumentos.' }],
    exercise: 'Ataque enquanto houver inimigo e colete no fim.',
  },
  {
    id: 'movement',
    what: ['move(direção); anda uma célula. As direções North, East, South e West são constantes do jogo.'],
    syntax: 'move(North);',
    returns: 'undefined',
    example: 'move(North);\nmove(East);\nattack();',
    mistakes: [{ code: 'move(Norte);', why: 'Norte não foi declarado: ReferenceError. Use North.' }],
    exercise: 'Ande para o leste e ataque.',
  },
  {
    id: 'if',
    what: [
      'if (condição) instrução; roda a instrução só quando a condição é verdadeira.',
      'JavaScript converte a condição para boolean: 0, "", null, undefined e NaN viram false; arrays e objetos, mesmo vazios, viram true.',
    ],
    syntax: 'if (condição) {\n  ...\n}',
    returns: '—',
    example: 'while (true) {\n  if (enemy_nearby()) attack();\n  collect();\n}',
    mistakes: [{ code: 'if enemy_nearby() { attack(); }', why: 'A condição de if precisa de parênteses.' }],
    exercise: 'Só ataque quando houver inimigo.',
  },
  {
    id: 'else_elif',
    params: 'condição (no else if)',
    what: [
      'else roda quando o if falha. else if encadeia outra condição; não há palavra-chave própria para isso.',
    ],
    syntax: 'if (a) {\n  ...\n} else if (b) {\n  ...\n} else {\n  ...\n}',
    returns: '—',
    example:
      'while (true) {\n  if (enemy_nearby()) attack();\n  else if (false) collect();\n  else move(East);\n}',
    mistakes: [
      { code: 'if (enemy_nearby()) attack() else collect();', why: 'Falta o ponto e vírgula antes de else.' },
    ],
    exercise: 'Ataque se houver inimigo; senão ande.',
  },
  {
    id: 'variables',
    title: 'Variáveis: let, const e var',
    what: [
      'let cria uma variável de bloco que pode mudar. const cria uma ligação que não pode ser reatribuída, mas um array ou objeto em const continua mutável.',
      'var tem escopo de função e é içada (hoisting): existe desde o início da função, valendo undefined. let e const também são içadas, mas ficam na zona morta temporal (TDZ) até a declaração.',
      'undefined significa "sem valor atribuído"; null é um valor vazio escolhido pelo programador. São valores diferentes.',
    ],
    syntax: 'let passos = 0;\nconst direcao = North;\npassos += 1;',
    returns: '—',
    example: 'let alvo;\nconst direcao = North;\nalvo = direcao;\nlet passos = 0;\npassos += 1;\nmove(alvo);',
    mistakes: [
      { code: 'const direcao = North;\ndirecao = East;', why: 'const não aceita reatribuição (TypeError).' },
      {
        code: 'move(direcao);\nlet direcao = North;',
        why: 'direcao está na zona morta temporal antes do let (ReferenceError).',
      },
      { code: 'passos = 2;', why: 'No modo estrito, atribuir a um nome não declarado é ReferenceError.' },
    ],
    exercise: 'Guarde uma direção em const e conte passos com let.',
  },
  {
    id: 'compare',
    title: 'Comparação, igualdade e coerção',
    what: [
      '=== compara tipo e valor; !== é o contrário. Prefira estes.',
      '== converte os tipos antes de comparar: 0 == false e null == undefined são true, mas 0 === false é false.',
      '<, <=, > e >= comparam números; com textos, comparam por unidade de código.',
    ],
    syntax: 'a === b\na !== b\na < b',
    returns: 'boolean',
    example:
      'const vida = 10;\nif (vida === 10) attack();\nif (0 == false) collect();\nif (vida >= 5) attack();',
    mistakes: [
      {
        code: 'const vida = 10;\nif (vida = 5) attack();',
        why: 'const não aceita reatribuição: = atribui, === compara.',
      },
    ],
    exercise: 'Compare 0 == false e 0 === false e explique a diferença.',
  },
  {
    id: 'bool_ops',
    what: [
      '&& (e), || (ou) e ! (não). && e || param assim que sabem a resposta (curto-circuito) e devolvem um dos operandos, não necessariamente true ou false.',
    ],
    syntax: 'a && b\na || b\n!a',
    returns: 'o último operando avaliado',
    example:
      'const pronto = enemy_nearby();\nif (pronto && pronto === true) attack();\nif (!pronto || false) collect();',
    mistakes: [{ code: 'if (enemy_nearby() and true) attack();', why: 'JavaScript usa &&, não and.' }],
    exercise: 'Ataque só se houver inimigo e a variável pronto for true.',
  },
  {
    id: 'for_range',
    title: 'Laço for',
    what: [
      'for (início; condição; passo) { ... } junta inicialização, teste e atualização. for (;;) sem partes repete para sempre.',
      'for (const item of coleção) percorre arrays, strings, Map e Set em ordem. Contar exige comparação e aritmética, aprendidas depois.',
    ],
    syntax: 'for (let i = 0; i < 3; i++) {\n  ...\n}',
    returns: '—',
    example: 'for (;;) {\n  attack();\n  collect();\n}',
    mistakes: [{ code: 'for (;;) attack(1, 2);', why: 'attack() não aceita dois argumentos.' }],
    exercise: 'Escreva um for (;;) que ataca e coleta.',
  },
  {
    id: 'math',
    what: [
      '+, -, *, /, % e ** com números de ponto flutuante: 7 / 2 é 3.5. Math.floor(x) arredonda para baixo.',
      'Divisão por zero dá Infinity ou NaN, não erro. NaN nunca é igual a si mesmo. Operações do jogo recusam NaN e Infinity.',
      '++ e -- somam ou subtraem 1; i++ devolve o valor antigo, ++i o novo.',
    ],
    syntax: 'a + b\na % b\na ** b\ni++',
    returns: 'number',
    example:
      'let golpes = 0;\nconst metade = Math.floor(7 / 2);\ngolpes = metade * 2 + 7 % 3;\ngolpes++;\nfor (;;) { attack(); golpes += 1; }',
    mistakes: [
      {
        code: 'move(1 / 0);',
        why: 'Infinity não é uma direção: operações do jogo recusam números inválidos.',
      },
    ],
    exercise: 'Calcule 2 ** 3 e o resto de 10 por 4.',
  },
  {
    id: 'flow',
    what: [
      'break sai do laço; continue pula para a próxima volta. Fora de um laço, os dois são erro de sintaxe.',
    ],
    syntax: 'break;\ncontinue;',
    returns: '—',
    example: 'for (;;) {\n  if (enemy_nearby()) { attack(); continue; }\n  break;\n}\ncollect();',
    mistakes: [{ code: 'break;', why: 'break só existe dentro de laço ou switch.' }],
    exercise: 'Ataque até não haver inimigo e então pare o laço.',
  },
  {
    id: 'functions',
    title: 'Funções e arrow functions',
    what: [
      'function nome() { ... } declara uma função içada: dá para chamá-la antes da declaração.',
      'const nome = () => expressão; cria uma arrow function. Ela não é içada: a const fica na zona morta temporal até a linha da declaração.',
      'Funções são valores: podem ir para variáveis, arrays e argumentos.',
    ],
    syntax: 'function ciclo() {\n  attack();\n}\nconst golpe = () => attack();',
    returns: 'undefined sem return',
    example:
      'ciclo();\nfunction ciclo() {\n  attack();\n  collect();\n}\nconst golpe = () => attack();\nfor (;;) {\n  ciclo();\n  golpe();\n}',
    mistakes: [
      {
        code: 'golpe();\nconst golpe = () => attack();',
        why: 'A arrow function só existe depois da linha da const (TDZ).',
      },
    ],
    exercise: 'Crie uma função ciclo e uma arrow golpe e use as duas.',
  },
  {
    id: 'params',
    what: ['Parâmetros recebem os argumentos. Argumento ausente vira undefined; argumento extra é ignorado.'],
    syntax: 'function mover(direcao) {\n  move(direcao);\n}\nconst ir = (d) => move(d);',
    returns: '—',
    example:
      'function mover(direcao) {\n  move(direcao);\n}\nconst ir = (d) => move(d);\nmover(North);\nir(East);',
    mistakes: [{ code: 'const f = (a) => a();\nf(1);', why: '1 não é função (TypeError).' }],
    exercise: 'Escreva mover(direcao) e chame com duas direções.',
  },
  {
    id: 'returns',
    title: 'Retorno e closures',
    what: [
      'return devolve um valor e encerra a função.',
      'Uma closure é uma função que lembra as variáveis do lugar onde nasceu. Cada chamada de contador() cria um ambiente novo.',
    ],
    syntax: 'function contador() {\n  let n = 0;\n  return () => {\n    n += 1;\n    return n;\n  };\n}',
    returns: 'o valor do return, ou undefined',
    example:
      'function direcao() {\n  return North;\n}\nfunction contador() {\n  let n = 0;\n  return () => {\n    n += 1;\n    return n;\n  };\n}\nconst proximo = contador();\nproximo();\nconst segundo = proximo();\nmove(direcao());',
    mistakes: [
      {
        code: 'function f() {\n  return;\n}\nf().x;',
        why: 'f() devolve undefined, e undefined não tem propriedades (TypeError).',
      },
    ],
    exercise: 'Crie dois contadores independentes e confira que um não altera o outro.',
  },
  {
    id: 'lists',
    title: 'Arrays',
    what: [
      'Um array guarda valores em ordem: [North, East]. length é o tamanho; índices começam em 0; índice fora do fim devolve undefined.',
      'push, pop, shift, unshift, splice, sort e reverse alteram o array. slice, concat, map e filter devolvem um novo.',
      'Arrays são passados por referência: duas variáveis podem apontar para o mesmo array.',
    ],
    syntax: 'const rota = [North, East];\nrota.push(South);\nrota.length',
    returns: '—',
    example:
      'const rota = [North, East];\nrota.push(South);\nconst copia = rota.slice();\ncopia.pop();\nfor (const d of rota) move(d);',
    mistakes: [
      { code: 'const rota = [North];\nrota.mover();', why: 'Arrays não têm o método mover (TypeError).' },
    ],
    exercise: 'Monte uma rota quadrada e percorra com for...of.',
  },
  {
    id: 'tuples',
    title: 'Desestruturação',
    what: [
      'const [a, b] = valor; tira itens de qualquer iterável: arrays, strings, Map e Set. Itens que faltam viram undefined.',
    ],
    syntax: 'const [x, y] = get_position();',
    returns: '—',
    example: 'const [primeira, segunda] = "NE";\nmove(North);',
    mistakes: [{ code: 'const [a, b] = null;', why: 'null não é iterável (TypeError).' }],
    exercise: 'Desestruture get_position() quando aprender sensores de posição.',
  },
  {
    id: 'dicts',
    params: 'chaves de objeto viram texto; num Map qualquer valor é chave, sem conversão',
    title: 'Objetos e Map',
    what: [
      'Objeto: { chave: valor }. Leia com ponto (plano.passos) ou colchetes (plano["passos"]). Chave ausente devolve undefined; Object.keys lista as próprias chaves.',
      'Map guarda pares com qualquer tipo de chave, sem converter para texto, na ordem de inserção: set, get, has, delete, size.',
    ],
    syntax: 'const plano = { passos: 2 };\nconst mapa = new Map();\nmapa.set(chave, valor);',
    returns: '—',
    example:
      'const plano = { direcao: East, passos: 2 };\nplano.passos = 3;\nconst visitas = new Map();\nvisitas.set(1, "um");\nvisitas.set("1", "texto");\nfor (const chave of Object.keys(plano)) visitas.set(chave, plano[chave]);\nmove(plano.direcao);',
    mistakes: [
      { code: 'const plano = {};\nplano.rota.push(North);', why: 'plano.rota é undefined (TypeError).' },
    ],
    exercise: 'Conte visitas por célula com um Map.',
  },
  {
    id: 'sets',
    title: 'Set',
    what: [
      'Set guarda valores sem repetição, na ordem de inserção: add, has, delete, size. NaN é igual a NaN dentro de um Set; objetos diferentes são elementos diferentes.',
    ],
    syntax: 'const vistos = new Set();\nvistos.add("0,0");',
    returns: '—',
    example:
      'const vistos = new Set();\nvistos.add(get_position().join(","));\nvistos.add(get_position().join(","));\nif (vistos.size === 1) attack();',
    mistakes: [{ code: 'const s = new Set();\ns.push(1);', why: 'Set usa add, não push (TypeError).' }],
    exercise: 'Guarde as células visitadas numa ronda e conte quantas são distintas.',
  },
  {
    id: 'print_tech',
    what: ['print(a, b) escreve no console do jogo, separando os valores por espaço.'],
    syntax: 'print(valor);',
    returns: 'undefined',
    example: 'print("olá", 1);\nattack();',
    mistakes: [{ code: 'print("a";', why: 'Falta fechar o parêntese.' }],
    exercise: 'Imprima uma mensagem antes de atacar.',
  },
  {
    id: 'debugger',
    title: 'Depurador e erros',
    what: [
      'Breakpoints param antes da linha; o painel mostra escopos e a pilha de funções JavaScript.',
      'throw lança um erro; try { } catch (erro) { } trata; finally sempre roda. Limites do jogo (memória, instruções, cancelamento) não podem ser capturados.',
    ],
    syntax: 'try {\n  ...\n} catch (erro) {\n  ...\n} finally {\n  ...\n}',
    returns: '—',
    example: 'try {\n  throw "sem alvo";\n} catch (motivo) {\n  collect();\n} finally {\n  attack();\n}',
    mistakes: [{ code: 'try {\n  attack();\n}', why: 'try precisa de catch ou finally.' }],
    exercise: 'Lance um erro e trate no catch.',
  },
  {
    id: 'recursion',
    title: 'Recursão e callbacks',
    what: [
      'Uma função recursiva chama a si mesma com um problema menor até o caso base. O jogo limita a profundidade de chamadas.',
      'map, filter, reduce, find, some, every e forEach recebem uma função (callback) e a chamam para cada item, sempre dentro do runtime do jogo.',
    ],
    syntax: 'function fatorial(n) {\n  return n <= 1 ? 1 : n * fatorial(n - 1);\n}',
    returns: '—',
    example:
      'function fatorial(n) {\n  return n <= 1 ? 1 : n * fatorial(n - 1);\n}\nconst dobro = [1, 2, 3].map((x) => x * 2);\nif (fatorial(5) === 120) attack();\nif (dobro[2] === 6) collect();',
    mistakes: [
      {
        code: 'function f(n) {\n  return f(n + 1);\n}\nf(0);',
        why: 'Sem caso base a pilha estoura o limite.',
      },
    ],
    exercise: 'Some uma lista com reduce e confira com uma função recursiva.',
  },
];
