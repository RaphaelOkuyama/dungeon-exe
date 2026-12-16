# Runtime Go do Necromante

O `RuntimeRegistry` seleciona `go` e identifica artefatos pelo par `go-1` e `go-ast-1`. Código em `packages/scripting/src/go/`: lexer com inserção automática de `;`, parser, verificador de tipos (`checker.ts`) e VM cooperativa (`vm.ts`). O verificador resolve tipos, métodos, conversões, conhecimento desbloqueado e chamadas da API antes do primeiro efeito. Nada usa `eval` ou `new Function`.

## API do jogo

Os nomes são os mesmos das outras linguagens (`attack()`, `get_position()`). As assinaturas vêm de `runtime/javaSignatures.ts`, traduzidas por `goApiType`:

| Java                                     | Go                                                    |
| ---------------------------------------- | ----------------------------------------------------- |
| `int`, `long`                            | `int`                                                 |
| `Integer`, `Long`, `Double`, `Boolean`   | resultado comma-ok: `v, ok := get_enemy_distance(id)` |
| enum que pode faltar (`get_object_type`) | comma-ok: `kind, ok := get_object_type(id)`           |
| `String`, `Object`, `X[]`, `Map<K,V>`    | `string`, `any`, `[]X`, `map[K]V`                     |
| `DungeonObject`                          | `Object`                                              |
| `void`                                   | sem resultado                                         |

Enums são tipos nomeados de `int` com seletor `Enum.Valor`. `North`, `East`, `South` e `West` são constantes. Recusa do jogo (argumento fora da faixa, contexto errado) é erro de ação, como nas outras linguagens; não vira `panic` recuperável.

## Custos

`go-ast-1` cobra uma unidade por instrução e uma por nó de expressão avaliado. Quatro unidades fazem um tick, como em `java-ast-1` e `csharp-ast-1`. Antes de cada chamada da API, o resto pendente vira um tick. A contagem de instruções é uma por passo entregue ao agendador, igual ao Java.

| Cenário (200.000 ticks)  |     Go |   Java |     C# | JavaScript |
| ------------------------ | -----: | -----: | -----: | ---------: |
| Laço de 20.000 iterações | 65.002 | 70.002 | 70.002 |     70.002 |
| 5.000 chamadas de função | 13.752 | 16.252 | 16.252 |     18.753 |
| `fib(16)` recursivo      | 11.574 |  7.983 |  7.983 |      9.579 |

## Limites

48 frames, 64 goroutines, heap de 48.000 unidades, 1.000 itens por coleção e 2.000 caracteres por texto. Limites, cancelamento e erros da API nunca são capturados por `recover`.

## Concorrência

- **Agendador.** Fila FIFO dentro da execução do aventureiro. A goroutine corrente cede ao bloquear em canal, `WaitGroup` ou `Mutex`, e a cada 200 unidades de trabalho (preempção determinística).
- **Canais.** Com e sem buffer, `close`, `range`, comma-ok. `select` escolhe o primeiro caso pronto na ordem do código; com `default`, nunca bloqueia.
- **Deadlock.** Se todas as goroutines estão bloqueadas, a execução termina com `fatal error: all goroutines are asleep - deadlock!`.
- **Mundo.** Só a goroutine principal chama a API do jogo. O verificador recusa `go attack()`, e uma chamada indireta dentro de goroutine é erro de execução. Assim toda ação passa pelo mesmo agendador de guilda das outras linguagens e custa pelo menos um tick.
- **Fim.** Quando `main` retorna, as outras goroutines param, como em Go.

## Ferramentas

Breakpoints, passo, pilha, variáveis, profiler, Laboratório, replays, Academia, Juiz e testes (`func test_*()`) usam a interface compartilhada. Watch aceita variáveis, literais e operadores, sem chamadas, campos ou índices. Saves guardam a linguagem da campanha; scripts carregam parados.

[Subconjunto](go-subset.md) · [Relatório](report-14.4.md)
