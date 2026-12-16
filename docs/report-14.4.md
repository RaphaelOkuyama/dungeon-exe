# Relatório da implementação 14.4 — Go, classe Necromante

O Necromante é a quinta classe jogável. A campanha usa o runtime próprio `go-1`, com custos `go-ast-1`, e compartilha motor, guilda, atributos e progressão com as outras quatro. Não há toolchain Go, `eval` nem rede no jogo.

## 1. Estado A–H

| Incremento | Estado                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ |
| A          | Subconjunto e semântica definidos. [Subconjunto](go-subset.md)                                                                 |
| B          | Lexer, parser, verificador de tipos e VM próprios em `packages/scripting/src/go/`.                                             |
| C          | Goroutines, canais, `select`, `WaitGroup`, `Mutex` e deadlock sobre agendador determinístico. [Runtime](go-runtime.md)         |
| D          | Registro, saves, Worker, depurador, Watch, profiler, replay, Laboratório, guilda e editor (completar e hover).                 |
| E          | Grimório com 141 páginas, exemplos, Mentor, 50 contratos e minijogos em Go.                                                    |
| F          | Operações, techs, contratos, Torre, chefes, Arena, Rush, Abismo, artefatos, jornada e guilda validados. Nenhum custo mudou.    |
| G          | Oráculo pronto, mas **não executado** contra o Go real (sem toolchain nesta máquina). Determinismo, Gênesis, jornada e guilda. |
| H          | Documentação, Vitest, Playwright, ESLint, TypeScript, Prettier e build.                                                        |

## 2. Linguagem

Inteiros de 64 bits com estouro, structs, métodos, interfaces implícitas, type switch, embedding, closures, `defer`/`panic`/`recover`, múltiplos retornos, slices com aliasing e crescimento do Go, maps e a biblioteca usual de `fmt`, `strings`, `strconv`, `math`, `sort`, `slices` e `errors`. Genéricos, `goto`, expressão de método, `init()` e `fmt.Fprint` são recusados com `unsupported`.

| Oráculo (`go.diff.test.ts`)                      | Casos | Situação                                      |
| ------------------------------------------------ | ----: | --------------------------------------------- |
| Programas executáveis                            |   104 | Rodam na VM; comparação com `go run` pendente |
| Go válido fora do perfil, recusado `unsupported` |     4 | 4/4                                           |

Diferenças documentadas: `range` em map segue a ordem de inserção; enums da API são `int` (então `get_resource(7)` compila); a intercalação de goroutines é fixa, não a do Go nativo. [Conformidade](go-conformance.md)

## 3. Concorrência e segurança

O agendador é FIFO, preempta a cada 200 unidades e não usa relógio. Só a goroutine principal age no mundo: `go attack()` é recusado na verificação, e uma chamada indireta dentro de goroutine é erro de execução. Limites (48 frames, 64 goroutines, heap, coleções, texto), cancelamento e erros da API nunca são capturados por `recover`.

## 4. Custos

A primeira versão do modelo cobrava só por instrução e deixava Go cerca de 2,8× mais barato que Java e C#. Isso favoreceria Go, então o modelo passou a cobrar também cada nó de expressão, como `java-ast-1`. Todas as matrizes abaixo foram refeitas depois da correção.

| Cenário            |     Go |   Java |     C# | JavaScript |  Python |
| ------------------ | -----: | -----: | -----: | ---------: | ------: |
| Laço (`cpu`)       | 65.002 | 70.002 | 70.002 |     70.002 | 100.003 |
| Funções            | 13.752 | 16.252 | 16.252 |     18.753 |  30.004 |
| Recursão `fib(16)` | 11.574 |  7.983 |  7.983 |      9.579 |  20.755 |

[Modelo de custos](language-cost-model.md#go-144) · [Benchmark](benchmarks/bench-14.4.json)

## 5. Operações, Academia e Torre

- 339 operações comparadas nas cinco linguagens (argumentos, retorno, ticks, erro e mundo). A única diferença aceita é `get_resource(7)`, válido em Go por causa dos enums `int`.
- 141 tecnologias com página Go no Grimório. 50 contratos aprovados pelo Juiz com casos ocultos, incluindo os dez minijogos. Torre 30/30 com save. Dez artefatos forjados e equipados pelo host Go.
- A referência Go de `cadeia-renovavel` precisou de ajuste de limites (estoque de gelatina e rações) depois da mudança de custos.

## 6. Campanha, combate e Gênesis

- Jornada tradicional: 25 marcos, New Game+ em 1.463.604 ticks na seed 7, nível 81, sem injeção. C# levou 1.691.243. [Registro](benchmarks/journey-go-14.4.json)
- Gênesis: 25/25. Cinco modos nas seeds 7, 11 e 13 e Absoluto nas seeds 101–110, com zero intervenção manual. Absoluto e Resistência terminaram com 32 agentes sustentáveis. [Evidência](benchmarks/genesis-go-14.4.txt)
- Chefes: 120/120 (3 chefes × 4 estilos × seeds 41–50). [Registro](benchmarks/bosses-go-14.4.json)
- Arena mestre e Boss Rush mestre e resistência, solo: 30/30. Grupo de quatro: 20/20. [Solo](benchmarks/arena-rush-go-14.4.jsonl) · [Grupo](benchmarks/arena-party-go-14.4.jsonl)
- Abismo: 36/40. Seeds 1–10: clássica 9/10, resistência 10/10. Seeds 101–110: 8/10 e 9/10. [Registro](benchmarks/abyss-go-14.4.jsonl)

As políticas Go são portes das C#. As vitórias não provam vantagem da linguagem. [Dívida entre linguagens](cross-language-balance-debt.md#medições-da-144-go)

## 7. Determinismo e guilda

- 18 cenários iguais em seis variantes, incluindo um cenário só de goroutines. [Determinismo](go-determinism.md)
- Guilda de 32 agentes por 600.000 ticks: zero erros, zero tarefas pendentes e zero locks ou reservas após a parada. Heap entre 72 e 180 MB, sem tendência de alta. [Guilda](benchmarks/guild-go-prolonged-14.4.json)

## 8. Testes

| Suíte                          | Aprovados | Reprovados | Ignorados |
| ------------------------------ | --------: | ---------: | --------: |
| Vitest (sem JDK, .NET e Go)    |     2.592 |          0 |     1.059 |
| Playwright, offline, 0 retries |       103 |          0 |         7 |

Os ignorados são os diferenciais que dependem de JDK, .NET ou Go e as matrizes que só rodam com variável de ambiente. As matrizes Go da seção 6 foram rodadas à parte. TypeScript, ESLint, Prettier e build passaram. [Vitest](benchmarks/vitest-14.4.txt) · [Playwright](benchmarks/playwright-14.4.txt) · [Build](benchmarks/build-14.4.txt)

Capturas: [1366×768](screenshots/14.4-necromante-1366x768.png) · [1440×860](screenshots/14.4-necromante-1440x860.png) · [1920×1080](screenshots/14.4-necromante-1920x1080.png)

## 9. Limitações e pendências

- **Oráculo real não executado.** Rodar `GO_BIN=<go> npx vitest run go.diff` numa máquina com Go 1.22+ e corrigir divergências.
- Genéricos, `goto`, alias de tipo, `init()`, expressão de método, `range` sobre função, tags de struct e `fmt.Fprint` estão fora do perfil.
- `get_resource(7)` e chamadas parecidas com inteiros literais são aceitas em Go e recusadas em Python e Java.
- Watch não avalia campos, índices nem chamadas.
- O heap da guilda Go oscila mais que o da C# (39 MB estáveis). Não cresceu ao longo da execução, mas o pico de 180 MB merece medição dedicada na 14.8.
- Não houve A/B de Python, JavaScript, Java e C# contra uma referência `pre-14.4.cjs`. As suítes dessas linguagens passaram.
- Nos cenários `arrays` e `map_set` do benchmark, Go gastou 3.313 e 2.702 ticks, contra 8.230 e 4.053 no Java. Os programas são idiomáticos de cada linguagem, não literais, mas a diferença pode vir de operações de coleção baratas demais em `go-ast-1`. Medir com o mesmo algoritmo na 14.8 antes de mexer em custos.

## 10. C

A 14.5 não foi iniciada.
