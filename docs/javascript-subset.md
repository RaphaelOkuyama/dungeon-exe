# Subconjunto JavaScript da 14.1

## Referência

- Parser: Acorn 8.19.0 (`packages/scripting/package.json`), licença MIT, empacotado localmente.
- Edição: ECMAScript 2024 (`ecmaVersion: 2024`), `sourceType: 'script'`.
- Modo: estrito sempre. O runtime prefixa `"use strict";` antes do parsing e desconta a linha nas posições.
- Referência diferencial: Node.js 24.13.1, `vm.runInNewContext('"use strict";\n' + código)`, só em teste (`apps/game/src/runtime/javascript.diff.test.ts`). O jogo não depende do Node.

O parser só produz a AST. A execução é a VM própria de `packages/scripting/src/javascript/execution.ts`. Nada é traduzido para Python e nada usa `eval`, `new Function` ou o motor JavaScript do navegador para rodar o código do jogador.

## Quatro camadas

1. **Sintaxe válida.** Tudo que o Acorn aceita em ES2024 estrito. Um erro de parsing vira `SyntaxError` pedagógico com linha e coluna.
2. **Implementado pelo runtime.** Construções da tabela abaixo. Uma construção válida fora dela é recusada com `kind: 'unsupported'` ("Construção JavaScript indisponível neste perfil"), nunca como erro de sintaxe.
3. **Liberado por conhecimento.** Cada nó da AST tem uma competência (`syntaxByNode` em `frontend.ts`). Sem o conhecimento, a recusa é `kind: 'locked'` com a posição do nó.
4. **API do Dungeon.exe.** Funções e constantes do catálogo compartilhado, revalidadas no host a cada chamada.

## Construções

| Construção                                                                                                                    | Estado                               | Conhecimento                                   |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------- |
| Chamada de função, membro, literais, blocos                                                                                   | Implementada                         | nenhum (`attack();` roda na primeira campanha) |
| `let`, `const`, `var`, atribuição, compostas, template literal                                                                | Implementada                         | `variables`                                    |
| Hoisting de `var` e `function`, zona morta temporal de `let`/`const`                                                          | Implementada                         | —                                              |
| `+ - * / % **`, unários, `++`/`--` pré e pós, bit a bit                                                                       | Implementada                         | `math`                                         |
| `== != === !== < <= > >= in`                                                                                                  | Implementada                         | `compare`                                      |
| `&&                                                                                                                           |                                      | ?? !`, curto-circuito                          | Implementada | `bool` |
| `if`, `else if`, `else`, ternário, `switch` com fall-through                                                                  | Implementada                         | `if` / `else`                                  |
| `while`, `do...while`                                                                                                         | Implementada                         | `while`                                        |
| `for`, `for...of`, `for...in`                                                                                                 | Implementada                         | `for`                                          |
| `break`, `continue`                                                                                                           | Implementada                         | `flow`                                         |
| Declaração, expressão e arrow function; closures; funções como valor                                                          | Implementada                         | `def`                                          |
| Parâmetros                                                                                                                    | Implementada                         | `params`                                       |
| `return`                                                                                                                      | Implementada                         | `return`                                       |
| Recursão                                                                                                                      | Implementada com limite de 48 frames | `recursion`                                    |
| Arrays, spread em arrays e chamadas                                                                                           | Implementada com limites             | `list`                                         |
| Desestruturação em declarações (`const [a, b] = ...`)                                                                         | Implementada                         | `tuple`                                        |
| Desestruturação em atribuição (`[a, b] = [b, a]`)                                                                             | Ainda não suportada                  | —                                              |
| Objetos literais (`{ chave: valor }`, chaves computadas)                                                                      | Implementada                         | `dict`                                         |
| `new Map`, `new Set`, `new Array`, `new Error`/`TypeError`/`RangeError`                                                       | Implementada                         | `dict` / `set` / `list`                        |
| `throw`, `try`, `catch`, `finally`                                                                                            | Implementada                         | `exceptions` (conhecimento `debugger`)         |
| Métodos abreviados, getters, setters em objetos                                                                               | Ainda não suportada                  | —                                              |
| `delete`                                                                                                                      | Ainda não suportada                  | —                                              |
| `this`, `class`, herança, protótipos customizados                                                                             | Ainda não suportada                  | —                                              |
| Optional chaining (`?.`)                                                                                                      | Ainda não suportada                  | —                                              |
| Expressões regulares, BigInt, Symbol                                                                                          | Ainda não suportada                  | —                                              |
| `async`/`await`, Promises, generators, módulos, `import()`                                                                    | Ainda não suportada                  | —                                              |
| `label:`                                                                                                                      | Ainda não suportada                  | —                                              |
| DOM, `window`, `document`, `globalThis`, `self`, `fetch`, `XMLHttpRequest`, `WebSocket`                                       | Indisponível (navegador)             | —                                              |
| `process`, `require`, módulos npm                                                                                             | Indisponível (Node.js)               | —                                              |
| `eval`, `Function`, `Date`, timers, `Math.random`, `Proxy`, `Reflect`, `WeakRef`, `FinalizationRegistry`, WebAssembly, Worker | Indisponível                         | —                                              |

`Math.random` não existe nesta versão. Não há fonte de aleatoriedade no runtime JavaScript; os sorteios do mundo continuam no RNG do motor.

## Biblioteca padrão

- `Math`: `abs ceil floor round trunc min max sqrt pow sign log hypot`, `PI`, `E`.
- `Number(x)`, `String(x)`, `Boolean(x)`, `Number.isNaN`, `Number.isFinite`, `Number.isInteger`, `Number.isSafeInteger`. Constantes `EPSILON`, `MAX_SAFE_INTEGER`, `MIN_SAFE_INTEGER`, `MAX_VALUE`, `MIN_VALUE`, `NaN`, `NEGATIVE_INFINITY` e `POSITIVE_INFINITY` em `Number`.
- `Array.isArray`, `Array.from`.
- `Object.keys`, `Object.values`, `Object.entries`, `Object.hasOwn`. O identificador `Object` também expõe as constantes de objeto do jogo (`Object.Door`, `Object.Chest`...).
- Arrays: `push pop shift unshift slice splice includes indexOf concat reverse sort join map filter reduce forEach find some every`, `length`.
- Strings: `length`, indexação, `slice substring includes indexOf startsWith endsWith split trim toUpperCase toLowerCase charAt charCodeAt repeat concat`.
- `Map`: `set get has delete clear size keys values entries forEach`, iteração.
- `Set`: `add has delete clear size keys values entries forEach`, iteração.
- `typeof`, `void`, `print(...)` (com o conhecimento `print_tech`).

## Semântica

- **Números**: `Number` de dupla precisão, com `NaN`, `±Infinity` e `-0`. `1 / -0` é `-Infinity`. As operações do jogo recusam `NaN`, `Infinity` e frações onde exigem inteiros (erro `action`).
- **Igualdade**: `===` e `SameValueZero` em `Map`/`Set`/`includes` seguem a especificação. `==` aplica as conversões abstratas para primitivos; quando uma conversão exigiria `valueOf`/`toString` de objeto do jogador, a VM usa as conversões padrão de array e objeto sem chamar código do jogador.
- **Truthiness**: `0`, `-0`, `""`, `null`, `undefined`, `NaN` e `false` são falsos; arrays e objetos são verdadeiros. Não há reaproveitamento das regras do Python.
- **Arrays esparsos**: suportados. Buracos são distintos de `undefined` (`1 in [1,,3]` é `false`). `length` acima de 1.000 é recusado.
- **Objetos**: ordem de propriedades da especificação (índices inteiros em ordem crescente, depois textos na ordem de inserção). Propriedade ausente devolve `undefined`. `constructor`, `prototype`, `__proto__`, `caller`, `callee` e `arguments` são recusados como propriedades.
- **Strings**: UTF-16. `"😀".length` é 2; `for...of` percorre pontos de código.
- **Ordenação**: `sort()` sem comparador ordena por texto, como a especificação; com comparador, chama a função do jogador dentro da VM.
- **Escopos dos laços**: a declaração lexical do cabeçalho de `for...of` e `for...in` está na TDZ durante a avaliação do operando. `for (let ...)` cria um ambiente para o inicializador e outro para cada iteração. A desestruturação lê do iterador apenas os elementos pedidos pelo padrão, incluindo buracos.
- **Identidade e receptor**: globais e funções nativas mantêm identidade dentro da execução. Métodos de coleções recebem o objeto usado na chamada. Se o método é separado do objeto e chamado diretamente, o receptor ausente gera `TypeError`. O perfil de biblioteca aceita `Array.from` sobre iteráveis implementados e limita métodos de coleções ao tipo de receptor documentado.

## Extensão do Dungeon.exe

Uma chamada de gameplay pode suspender a execução síncrona do jogador até o relógio do mundo avançar. Isso inclui chamadas dentro de callbacks de `map`, `forEach`, `sort` e semelhantes: a posição da iteração, o ambiente léxico e o resultado parcial são preservados. JavaScript convencional não suspende funções síncronas dessa forma. É uma propriedade do ambiente do jogo, não da linguagem.

## Limites

Ver `javascript-runtime.md`.
