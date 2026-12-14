# Runtime JavaScript

Arquivos em `packages/scripting/src/javascript/`:

| Arquivo        | Papel                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `frontend.ts`  | Parsing (Acorn), limites de fonte e AST, validação de construções, conhecimento e funções do jogo.                                   |
| `runtime.ts`   | Implementa `LanguageRuntime` da 14.0: `prepare`, `createExecution`, watch, descoberta de testes. Registrado em `runtimeRegistry.ts`. |
| `execution.ts` | VM: ambientes léxicos, gerador cooperativo, coleções, biblioteca, erros, orçamentos, sonda do depurador e métricas.                  |
| `values.ts`    | Representação privada dos valores, conversão de fronteira e inspeção para o depurador.                                               |

Adaptador de gameplay: `apps/game/src/runtime/javascriptHost.ts`.

## Pipeline

1. `prepare` recusa documento de outra linguagem, faz o parsing estrito, valida e congela um `PreparedProgram` com hash, versão semântica `javascript-2` e requisitos (sintaxe e funções usadas). A AST fica num `WeakMap` privado. Replays JS `javascript-1` exibem incompatibilidade. O modelo `javascript-ast-1` permanece igual.
2. `createExecution` só aceita programas preparados por este runtime e com a mesma versão semântica.
3. A execução é um gerador. Cada passo devolve `{ line, column, ticks, wait?, pause? }` ao agendador compartilhado da 14.0. A VM nunca avança o relógio sozinha.
4. Chamadas de gameplay viram `host.invoke(operação, argumentos)`. O host revalida conhecimento e argumentos e aplica o efeito no `World` autoritativo.

## Valores

`JavaScriptValue` é `undefined | null | boolean | number | string` ou um registro privado com `kind`: `array`, `object`, `function`, `builtin`, `map`, `set`, `iterator`, `error`. Nenhum objeto do navegador, do Node ou do motor é exposto. Arrays e objetos guardam propriedades num `Map` próprio; `Map`/`Set` usam chave normalizada por SameValueZero.

Na fronteira (`values.ts`), valores do jogador viram `BoundaryValue` da 14.0 e respostas do host voltam como cópias novas. Alterar um array devolvido por sensor não altera o mundo (`javascript.test.ts`, "isola propriedades do motor").

## Ambientes e funções

- `Scope` com `bindings: Map<string, Cell>`; `Cell` guarda `ready` (TDZ) e `mutable` (`const`).
- Hoisting: antes de executar um corpo, `var` e `function` são declarados; `let`/`const` ficam com `ready = false` até a declaração.
- Funções capturam o `Scope` de criação. Cada iteração de `for (let ...)` cria um ambiente novo.
- Frames: pilha própria, com nome e linha, usada pelo depurador e pelo profiler. Limite de 48 frames.

## Erros

| Origem                                                                   | Tipo                                                                                         |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Parsing                                                                  | `kind: 'syntax'` com linha/coluna                                                            |
| Construção fora do perfil                                                | `kind: 'unsupported'`                                                                        |
| Conhecimento ausente                                                     | `kind: 'locked'`                                                                             |
| `ReferenceError`, `TypeError`, `RangeError`, `Error`, `throw` do jogador | Valor `Raised`, capturável por `try/catch`; sem captura vira `kind: 'runtime'` com a posição |
| Limites, cancelamento, memória                                           | `HostError`/`ScriptError`, **não** capturáveis. `finally` não roda nem sobrepõe esses erros  |
| Ação de jogo inválida                                                    | `kind: 'action'`                                                                             |

Mensagens em português. Stack traces do host nunca chegam ao jogador.

## Orçamentos (`JS_LIMITS`)

| Limite                         | Valor                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Fonte                          | 20.000 caracteres                                                                                     |
| Nós da AST                     | 6.000                                                                                                 |
| Profundidade da AST            | 100                                                                                                   |
| Frames                         | 48                                                                                                    |
| Memória lógica                 | 80.000 unidades alocadas; ao exceder, recontagem do que está vivo; falha se o retido passar de 40.000 |
| Coleção                        | 1.000 itens (arrays, `length`, Map, Set)                                                              |
| String                         | 2.000 caracteres                                                                                      |
| Watch e condição de breakpoint | orçamento próprio, sem avançar o relógio                                                              |

A memória é contabilizada de forma incremental em cada alocação. A recontagem percorre só o que é alcançável a partir dos ambientes vivos e marca visitados, então ciclos entre objetos e closures não geram laço nem serialização infinita. Execuções concluídas descartam frames e ambientes.

## Custo computacional (`javascript-ast-1`)

- Cada nó avaliado soma trabalho; 4 unidades de trabalho = 1 tick computacional (`workPerTick`). A métrica `instructions` conta passos que avançaram o relógio.
- Operações de biblioteca custam pelo tamanho: `slice`/`concat`/`splice` pelos itens copiados, `sort` pelo número de comparações, `includes`/`indexOf` pelos itens percorridos, strings por blocos de 16 unidades, spread pelos itens.
- Callbacks pagam o custo da função chamada, item a item.
- Custos físicos (ataque, movimento, espera) vêm do host e são os mesmos do Python. `meter.gameplayTicks` e `meter.computeTicks` ficam separados.

O modelo Python (`python-ast-1`) não foi alterado.

## Depurador, watch e profiler

- Sonda opcional (`Runner.setProbe` da 10): parada é um passo de 0 ticks **antes** da linha.
- Watch e condição de breakpoint passam por `parseWatch`: só literais, identificadores, membros e operadores puros. Chamadas, atribuições, `++`, `new` e funções são recusados antes de avaliar (`frontend.ts`, modo observacional). A avaliação usa orçamento de 2.000 e não altera o mundo.
- `frameValues` expõe os nomes visíveis de cada frame; o painel mostra a pilha com nomes de funções JavaScript.

## Testes do jogador

`discoverTests` lista funções de topo com prefixo `test_` (até 200). `testSource` monta um programa só com as declarações de topo e o teste, para rodar no Laboratório.
