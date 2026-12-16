# Subconjunto Go da 14.4

Referência: Go 1.22. O runtime do jogo é próprio (`go-1`, custos `go-ast-1`). Código Go válido que o perfil não implementa é recusado antes da primeira ação com diagnóstico `unsupported`. Código inválido recebe `syntax`, com linha e coluna, em português.

## Disponível

| Área             | Recursos                                                                                                                                                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Programa         | `package main`, `func main()`, `import` de `fmt`, `strings`, `strconv`, `math`, `sort`, `slices`, `errors`, `unicode` e `sync`. A API do jogo não precisa de import.                                                                                                                                                                 |
| Valores          | `int` (64 bits, com estouro como em Go), `int8`…`uint64`, `byte`, `rune`, `float64`, `float32`, `bool`, `string`, `any`, `error`. Constantes sem tipo, `iota`, literais com `_`, hexadecimal e binário.                                                                                                                              |
| Variáveis        | `var`, `:=`, `const`, atribuição múltipla, descarte `_`. Variável local não usada e import não usado são erros, como no compilador.                                                                                                                                                                                                  |
| Controle         | `if` com inicialização, `for` de três cláusulas, `for cond`, `for {}`, `for range` sobre slice, array, string, map, canal e inteiro, `switch` com e sem expressão, `fallthrough`, rótulos com `break`/`continue`.                                                                                                                    |
| Funções          | Múltiplos retornos, resultados nomeados, variádicas com `...`, funções literais com captura, recursão, `defer`, `panic` e `recover`.                                                                                                                                                                                                 |
| Tipos do jogador | `struct` com embedding, tipos nomeados, métodos com receptor de valor e ponteiro, `interface` com satisfação implícita, type assertion e type switch, `String()` e `Error()` usados por `fmt`.                                                                                                                                       |
| Coleções         | Arrays, slices (aliasing, `append` com crescimento do Go, `copy`, fatias de três índices), maps, `make`, `new`, `len`, `cap`, `delete`, `clear`, `min`, `max`.                                                                                                                                                                       |
| Concorrência     | `go`, canais com e sem buffer, `close`, `range` em canal, `select` com `default`, `sync.WaitGroup` e `sync.Mutex`. Detalhes em [go-runtime.md](go-runtime.md#concorrência).                                                                                                                                                          |
| Biblioteca       | `fmt.Print*`, `Sprint*`, `Printf` e `Errorf` (verbos `v d x X o b c q U f e g s t T`, `%+v`, `%#v`, largura e precisão), `strings.*` usuais, `strings.Builder`, `strconv.Itoa/Atoi/FormatInt/Quote`, `math.*`, `sort.Ints/Strings/Float64s/Slice/SliceStable`, `slices.Sort/Contains/Index/Reverse/Max/Min`, `errors.New/Is/Unwrap`. |

## Fora do perfil

| Recurso                                                    | Motivo ou alternativa                                                   |
| ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| Genéricos (type parameters, restrições, instanciação)      | Escopo da 14.4. Use `any` com type switch ou funções por tipo.          |
| `goto`, alias de tipo, `init()`, imports com apelido       | Raros no conteúdo do jogo. Chame a inicialização em `main`.             |
| Expressões de método (`T.M`), `range` sobre função         | Use uma função literal que chame o método.                              |
| Tags de struct, `unsafe`, `reflect`, `os`, `net`, `time`   | Sem sistema, rede ou relógio: o jogo é offline e determinístico.        |
| `fmt.Fprint*`, `println` embutido                          | Use `fmt.Println` ou `strings.Builder`.                                 |
| Chamada da API do jogo dentro de goroutine (`go attack()`) | Só a goroutine principal age no mundo. Goroutines calculam e comunicam. |

## Diferenças documentadas

- **Maps.** `for range` percorre a ordem de inserção. Go real embaralha a ordem; o jogo precisa ser determinístico. `fmt` imprime maps com chaves ordenadas, como o Go real.
- **Enums da API.** `Resource`, `Direction`, `Enemy` e os demais catálogos são tipos nomeados de `int`. Por isso `get_resource(7)` compila e usa a constante de índice 7, enquanto Python e Java recusam o argumento.
- **Escalonamento.** Goroutines trocam de vez em pontos fixos de trabalho, não por tempo real. O resultado é sempre o mesmo, mas a intercalação pode diferir da de um programa Go nativo.

[Runtime](go-runtime.md) · [Relatório](report-14.4.md)
