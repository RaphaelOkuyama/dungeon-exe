# Runtime Rust do Cavaleiro Rúnico

O Cavaleiro Rúnico roda Rust 2021 no runtime próprio `rust-1`, com modelo de custos `rust-ast-1`. O código fica em `packages/scripting/src/rust/`. Não há compilador nativo, WebAssembly gerado, `eval` nem `new Function`: o programa é interpretado por uma VM geradora com verificação estática prévia de tipos, ownership, borrowing e lifetimes.

## Etapas

1. **Léxico** (`lexer.ts`): tokens com linha e coluna, literais numéricos com sufixos (`10i64`, `1_000`, `0xff`), lifetimes (`'a`, `'_`, `'static`), strings normais e brutas (`r#"..."#`), comentários aninhados `/* /* */ */`.
2. **Sintaxe** (`parser.ts`): AST própria (`ast.ts`) com resolução da ambiguidade de struct literals em cabeçalhos de `if`/`while`/`for`/`match`, turbofish `::<T>`, padrões compostos e macros nativas.
3. **Verificação semântica, de tipos e borrow checker** (`checker.ts` + `borrow.ts`):
   - Resolução de módulos, `use`, structs, enums, traits, `impl`, generics (monomorfização estática) e trait bounds.
   - Verificação de conhecimentos desbloqueados (`unlockedSyntax`, `unlockedFunctions`) e recusas `unsupported`.
   - **Borrow checker estático**: ownership, moves, `Copy` vs não-`Copy`, mutabilidade, empréstimos exclusivos (`&mut T`) e compartilhados (`&T`), lifetimes e referências pendentes. Nada executa se a análise falhar.
4. **Execução** (`vm.ts`): gerador cooperativo que cede um passo por ação do jogo e a cada 4 unidades de custo.

A API vem de `prelude.ts` (`rustApiType`, `rustPrototype`, `rustEnumerator`), traduzida de `javaSignatures.ts`. `runtime.ts` implementa `LanguageRuntime` (preparo, execução, Watch, testes do Laboratório e chamadas da Academia).

## Memória virtual e `Drop` determinístico

Cada variável, `Box<T>`, coleção e struct vive em slots isolados da VM — nunca há acesso à memória do host ou do navegador. Referências (`&T`, `&mut T`) armazenam o endereço virtual do slot (e índice/campo quando aplicável) com marcação de tempo de vida como defesa em profundidade.

- **Destruição determinística (`Drop`):** valores inicializados que não foram movidos executam `Drop::drop(&mut self)` em ordem LIFO ao sair do bloco, em `return`, `break`, `continue`, reatribuição ou `drop(x)`.
- **Sem `unsafe`:** qualquer bloco `unsafe`, função `unsafe fn` ou ponteiro bruto é rejeitado antes da execução com `unsupported`.
- **Segurança de memória garantida estaticamente e em runtime:** use-after-move, alias mutável simultâneo, mutação durante empréstimo, referência pendente, índice fora dos limites e divisão por zero viram diagnósticos pedagógicos em português com linha e coluna.

## Custos

`rust-ast-1` segue a mesma base de `c-ast-1` e `cpp-ast-1`: 1 unidade por instrução e por nó de expressão avaliado (parênteses e coerções implícitas não cobram); 4 unidades = 1 tick. Métodos de coleção e iteradores cobram por elemento processado. Nenhum custo do motor foi alterado para favorecer Rust.

| Cenário (200.000 ticks)  |   Rust |    C++ |      C |     Go | JavaScript |  Python |
| ------------------------ | -----: | -----: | -----: | -----: | ---------: | ------: |
| Laço de 20.000 iterações | 40.000 | 80.002 | 70.003 | 65.002 |     70.002 | 100.003 |
| 5.000 chamadas de função |  8.750 | 18.752 | 16.253 | 13.752 |     18.753 |  30.004 |
| `fib(16)` recursivo      |  5.587 |  7.983 |  7.983 | 11.574 |      9.579 |  20.755 |
| 900 objetos              |  2.476 |  4.278 |  5.407 |  3.828 |      4.279 |       — |
| Ordenar 900 inteiros     |  4.235 |  5.567 | 21.714 |  3.313 |     13.587 |  10.806 |
| `map` e `set` com 900    |  2.251 |  7.096 |  3.378 |  2.702 |      4.504 |   4.506 |

Preparo do explorador da Cripta (8.383 caracteres): 1,92 ms. [Benchmark](benchmarks/bench-14.7.json) · [Modelo de custos](language-cost-model.md)

## Limites

| Limite                       |                            Valor |
| ---------------------------- | -------------------------------: |
| Profundidade de frames       |                               48 |
| Itens por coleção ou array   |                          100.000 |
| Alocações vivas (`Box`/heap) |                           10.000 |
| Comprimento de string        |                            2.000 |
| Tamanho do código-fonte      | 20.000 caracteres / 1.000 linhas |

Recursão exige a tecnologia `recursion`. Limites, cancelamento e erros da API são `HostError` não capturáveis.

## Ferramentas

- **Depurador:** sonda opcional (`setProbe`); pausa de 0 ticks antes da instrução. Locais, parâmetros, structs, enums e coleções aparecem na inspeção.
- **Watch:** avalia expressões sem chamadas ou mutação, com orçamento próprio.
- **Profiler:** contabiliza chamadas do jogador, instruções, ticks e alocações.
- **Replay:** grava `runtimeVersion` (`rust-1`) e `costModel` (`rust-ast-1`); incompatibilidades são recusadas.
- **Determinismo:** sem relógio real, sem aleatoriedade própria, `HashMap`/`HashSet` em ordem determinística de inserção e ordenação estável.

[Subconjunto](rust-subset.md) · [Relatório](report-14.7.md)
