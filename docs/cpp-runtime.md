# Runtime C++ do Arquimago

O Arquimago roda C++17 no runtime próprio `cpp-1`, com o modelo de custos `cpp-ast-1`. O código fica em `packages/scripting/src/cpp/`. Não há compilador, código nativo, WebAssembly gerado, `eval` nem `new Function`: o programa é dado interpretado por uma VM geradora, como nas outras seis linguagens.

## Etapas

1. **Léxico** (`lexer.ts`): tokens com linha e coluna, `#include` e `#pragma once`. Outras diretivas são `unsupported`.
2. **Sintaxe** (`parser.ts`): AST própria (`ast.ts`). Ambiguidades de C++ (declaração versus expressão, `>>` em templates) são resolvidas com retrocesso controlado.
3. **Verificação** (`checker.ts`): tipos, sobrecarga, conversões, acesso, `const`, templates instanciados na compilação, cabeçalhos exigidos, conhecimentos bloqueados e recusas `unsupported`. Nada roda antes de a verificação terminar.
4. **Execução** (`vm.ts`): gerador que cede um passo por ação do jogo e a cada 4 unidades de custo.

A API vem de `headers.ts` (`cppApiType`, `cppPrototype`, `cppEnumerator`), traduzida das assinaturas Java. `runtime.ts` expõe o contrato `LanguageRuntime` (preparo, execução, Watch, testes do Laboratório, chamadas da Academia).

## Memória virtual e RAII

Cada objeto, contêiner e alocação é um bloco da VM com estado de vida. Ponteiros e referências guardam o bloco e o índice, nunca memória do navegador. A VM detecta e converte em erro pedagógico:

| Situação                                                    | Mensagem                                                          |
| ----------------------------------------------------------- | ----------------------------------------------------------------- |
| Uso depois de destruir (escopo encerrado ou `delete`)       | `Acesso a memória já destruída (ponteiro ou referência pendente)` |
| `delete` duplo, `delete` em `new[]` e o inverso             | `delete duplo`, `use delete[]`                                    |
| `delete` de memória que não veio de `new`                   | `delete de memória que não veio de new`                           |
| Ponteiro nulo, índice fora do objeto, `std::optional` vazio | Erro com linha e coluna                                           |
| Valor lido sem inicialização                                | `Valor lido sem valor inicializado`                               |
| Estouro de inteiro com sinal                                | `signed overflow é comportamento indefinido`                      |
| Exceção que sai de `main` ou de um destrutor                | `não capturada` / `std::terminate`                                |
| Memória de `new` viva ao fim do programa                    | Aviso de vazamento no console                                     |

Destrutores rodam em ordem inversa de construção, no fim do escopo, no `return` antecipado, no desempilhamento de exceção e para as variáveis globais ao fim de `main`. Temporários morrem no fim da expressão completa.

## Custos

`cpp-ast-1` segue o esquema de `c-ast-1`: uma unidade por instrução e por nó de expressão avaliado (conversões implícitas e parênteses não contam); quatro unidades fazem um tick. Funções da biblioteca cobram por elemento percorrido ou produzido. A VM não lê `CONFIG.costs`. Nenhum custo do motor mudou para favorecer o C++.

| Cenário (200.000 ticks)  |    C++ |      C |     Go | JavaScript |  Python |
| ------------------------ | -----: | -----: | -----: | ---------: | ------: |
| Laço de 20.000 iterações | 80.002 | 70.003 | 65.002 |     70.002 | 100.003 |
| 5.000 chamadas de função | 18.752 | 16.253 | 13.752 |     18.753 |  30.004 |
| `fib(16)` recursivo      |  7.983 |  7.983 | 11.574 |      9.579 |  20.755 |
| 900 objetos              |  4.278 |  5.407 |  3.828 |      4.279 |       — |
| Ordenar 900 inteiros     |  5.567 | 21.714 |  3.313 |     13.587 |  10.806 |
| `map` e `set` com 900    |  7.096 |  3.378 |  2.702 |      4.504 |   4.506 |

[Benchmark](benchmarks/bench-14.6.json) · [Modelo de custos](language-cost-model.md)

## Limites

| Limite                         |   Valor |
| ------------------------------ | ------: |
| Frames                         |      48 |
| Itens de um contêiner ou array | 100.000 |
| Alocações vivas de `new`       |  10.000 |
| Texto                          |   2.000 |

Recursão só roda com o conhecimento `recursion`. Limites, cancelamento e erros da API são `HostError`: encerram o script e não são capturáveis por `try`/`catch` do jogador.

## Ferramentas

- **Depurador.** A sonda é opcional; a pausa é um passo de 0 ticks antes da instrução. Locais, globais, campos e contêineres aparecem na inspeção.
- **Watch.** Avalia expressões sem chamadas, dentro de um orçamento próprio.
- **Profiler.** Chamadas do jogador, alocações e vazamentos.
- **Replay.** O registro guarda `runtimeVersion` (`cpp-1`) e `costModel` (`cpp-ast-1`); outra versão é recusada.
- **Determinismo.** Sem relógio real, sem `rand`, contêineres ordenados e `std::sort` estável. A matriz `DETERMINISM_CPP_OUT` compara execução em lotes, com instrumentação e replay em 18 cenários.

Laboratório, Academia, Juiz, Grimório, Mentor, saves, guilda e Gênesis usam a interface compartilhada. O Arquimago tem os mesmos atributos e a mesma progressão das outras classes.

[Subconjunto](cpp-subset.md) · [Relatório](report-14.6.md)
