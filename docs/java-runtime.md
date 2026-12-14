# Runtime Java

Versão semântica `java-1`, custos `java-ast-1`. Arquivos em `packages/scripting/src/java/`:

| Arquivo                              | Papel                                                                            |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `lexer.ts`, `parser.ts`, `syntax.ts` | Símbolos, gramática, árvore com linha e coluna, limites de fonte                 |
| `typesystem.ts`, `numbers.ts`        | Hierarquia, boxing, conversões, aritmética com largura fixa                      |
| `library.ts`                         | Assinaturas da biblioteca permitida                                              |
| `compiler.ts`                        | Nomes, tipos, sobrecarga, fluxo, constantes e conhecimento; produz o `JavaModel` |
| `execution.ts`                       | VM: quadros, despacho, exceções, orçamentos, fronteira com o host, inspeção      |
| `libraryRuntime.ts`, `values.ts`     | Comportamento da biblioteca e representação dos valores                          |
| `runtime.ts`                         | Implementa `LanguageRuntime`: preparo, execução, observação, testes e contratos  |

## Ciclo

1. `prepare` analisa e compila. O resultado é um `PreparedProgram` congelado; o modelo fica num `WeakMap` privado, e um objeto forjado é recusado.
2. `createExecution` devolve um gerador. Cada passo entrega linha, coluna e ticks ao agendador da 14.0. A VM nunca avança o relógio.
3. Uma chamada do jogo termina em `host.invoke`. O host revalida conhecimento, argumentos e contexto e aplica o efeito no `World`.

Campos estáticos são inicializados no primeiro uso da classe, na ordem do texto. Uma exceção nesse momento vira `ExceptionInInitializerError` para o jogador e encerra o script.

O adaptador do host é o mesmo do JavaScript (`javascriptHost.ts`), já que ele só converte valores de fronteira; a conversão para o tipo Java declarado fica em `execution.ts` (`wireIn`, `wireOut`).

## Limites (`JAVA_LIMITS`)

| Limite                     | Valor                       |
| -------------------------- | --------------------------- |
| Fonte                      | 20.000 caracteres           |
| Nós da árvore              | 6.000                       |
| Profundidade da sintaxe    | 80                          |
| Quadros de chamada         | 48                          |
| Memória lógica             | 65.536 unidades             |
| Itens por array ou coleção | 1.000                       |
| Texto                      | 2.000 caracteres            |
| Expressão observada        | orçamento próprio, sem tick |

Os limites de quadros e memória não são `StackOverflowError` nem `OutOfMemoryError` capturáveis. Um erro de limite, um erro da API ou um cancelamento encerra o script sem executar `catch` nem `finally` do jogador.

## Custos (`java-ast-1`)

Uma unidade por nó avaliado e quatro unidades por tick computacional, como em `javascript-ast-1`. Operações de biblioteca cobram pelo número de elementos ou caracteres percorridos; comparadores e lambdas cobram o próprio corpo. O custo físico (atacar, mover, esperar) vem do motor e é igual nas três linguagens. `instructions` conta os passos entregues ao agendador, com a mesma definição do JavaScript.

Compilar não gasta ticks de campanha.

## Ferramentas

- **Depurador**: a sonda para antes do comando. Breakpoints, condições (`boolean` obrigatório), Step Into/Over/Out e pilha usam os quadros da VM.
- **Watch**: só nomes, literais, operadores, índices, campos e ternário. Chamada, alocação e escrita são recusadas.
- **Inspeção**: cópias textuais com até 60 variáveis, 20 itens por coleção e 3 níveis; ciclos são marcados. As variáveis do painel usam só o resumo de uma linha.
- **Profiler, diagnóstico, linha do tempo e grafo de espera**: os mesmos do agendador.
- **Laboratório, juiz e replay**: `discoverTests`, `testSource` e `callSource`. Um replay guarda linguagem, `java-1` e `java-ast-1` e é recusado em outra versão.
