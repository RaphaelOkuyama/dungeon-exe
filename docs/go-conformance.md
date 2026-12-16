# Conformidade Go

`packages/scripting/src/go/go.diff.test.ts` reúne 104 programas executáveis e 4 programas válidos fora do perfil. Os programas cobrem inteiros com estouro, deslocamentos, floats, conversões, texto, `strings.Builder`, `strconv`, slices e crescimento de `append`, `copy`, arrays, maps, structs, métodos, interfaces, `Stringer`, embedding, erros, closures, `defer`, `recover`, rótulos, `switch`, ordenação, `math`, goroutines, canais com buffer, `select`, `WaitGroup`, três `panic` e um deadlock.

- **Sem toolchain.** A suíte sempre confere que a VM executa os 104 programas sem erro interno e que os 4 de fora são recusados como `unsupported` (genéricos, `fmt.Fprint`, expressão de método e `goto`).
- **Com toolchain.** `GO_BIN=<caminho do go> npx vitest run go.diff` roda cada programa com `go run` e compara a saída padrão e o tipo de término (normal, `panic` ou deadlock).

Esta máquina não tinha Go instalado durante a 14.4, então a comparação com o toolchain real **não foi executada**. As saídas esperadas foram conferidas à mão contra a especificação do Go 1.22. A primeira execução com `GO_BIN` é pendência da 14.4.

Diferenças aceitas e documentadas em [go-subset.md](go-subset.md#diferenças-documentadas): ordem de `range` em maps, enums da API como `int` e intercalação de goroutines.
