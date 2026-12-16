# Modelo de custos 14.0

| Categoria           | Autoridade                     | Unidade                                                                                                                                  |
| ------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Ação física         | Motor e host de gameplay       | Ticks do mundo, incluindo custo dinâmico por estado, equipamento, contexto ou dificuldade                                                |
| Computação simulada | Adaptador e versão do modelo   | Ticks computacionais do runtime e contagem de passos. Python usa `python-ticks-1` com `CONFIG.costs` e a cobrança atual do interpretador |
| Execução real       | Benchmark, navegador e máquina | Tempo real, vazão e memória. Métricas de engenharia, fora da pontuação autoritativa                                                      |

O agendador preserva o relógio único. Python mantém custos de instrução, operação, iteração, chamada, coleção e `print`. Medidores acumulam `instructions`, `computeTicks`, `gameplayTicks` e `apiCalls`. O profiler acrescenta linha, pilha e espera observada. Uma pausa no breakpoint precede a instrução e custa zero ticks.

Para futuros runtimes, uma operação pequena pode cobrar uma unidade base. Ordenação, cópia, conversão, alocação e busca precisam contabilizar trabalho por elemento, tamanho ou comparação. O adaptador pode fracionar operações longas em passos cooperativos. A alternativa é aplicar limite estrito onde a operação é indivisível. O critério é o trabalho observável, com custos documentados e versionados. Contagens brutas de instruções fazem sentido dentro do próprio runtime e da mesma política de custos.

Os recibos da Academia e replays novos associam linguagem, versão do runtime e modelo. Os recordes de endgame herdam a linguagem do save. A versão de custos por recorde de endgame antigo ainda é inferida pelo contexto da campanha Python.

## JavaScript (14.1)

Modelo `javascript-ast-1`: 1 unidade por nó, 4 unidades por tick computacional, operações de coleção pelo tamanho e callbacks pelo custo da função. Custos físicos continuam no host. Tabela em [balance-14.1.md](balance-14.1.md).

Conclusão da 14.1: o mesmo comportamento cai em ticks diferentes em cada modelo de custo. Nas lutas, isso desloca o momento das decisões em relação ao inimigo. O corpo a corpo contra o Rei dos Slimes vence 10/10 em Python e 0/10 em JavaScript, com as mesmas decisões (`balance-14.1.md`). O modelo não foi ajustado para compensar.

## Java (14.2)

Modelo `java-ast-1`: 1 unidade por nó, 4 unidades por tick, biblioteca pelo número de elementos percorridos, comparadores e lambdas pelo próprio corpo. A compilação não cobra ticks. `instructions` conta passos entregues ao agendador, a mesma definição do JavaScript; com Python a contagem não é comparável. Os modelos Python e JavaScript não mudaram. Detalhes em [java-runtime.md](java-runtime.md).

## C# (14.3)

O identificador é `csharp-ast-1`. A execução contabiliza trabalho da AST e de operações nativas da biblioteca em unidades. Quatro unidades completas avançam um tick computacional. A fração acumulada é cobrada antes da suspensão no host ou do término quando resta trabalho. As ações e leituras usam as regras físicas do motor. A versão semântica é `csharp-2`. [Runtime](csharp-runtime.md) · [Balanceamento](balance-14.3.md)

## Go (14.4)

O identificador é `go-ast-1`. Cada instrução e cada nó de expressão avaliado contam uma unidade. Quatro unidades avançam um tick computacional, e o resto pendente é cobrado antes de cada chamada da API. A preempção entre goroutines acontece a cada 200 unidades e não cobra ticks extras. A versão semântica é `go-1`. [Runtime](go-runtime.md) · [Relatório](report-14.4.md)

## C (14.5)

O identificador é `c-ast-1`. Segue o esquema de `go-ast-1` (uma unidade por instrução e por nó de expressão avaliado, quatro unidades por tick, resto pendente cobrado antes de cada chamada da API) e acrescenta uma unidade por volta de laço, no teste da condição, para que `for (;;) {}` ceda ao agendador. Conversões implícitas inseridas pelo verificador não contam. A biblioteca cobra 1 unidade mais 1 por 8 bytes percorridos ou produzidos; cada linha enviada ao console cobra o resto pendente como um tick e mais 4 unidades; `qsort` cobra cada comparação e o corpo do comparador do jogador. A versão semântica é `c-1`. No benchmark, C ficou com 70.003 ticks no laço (Go 65.002), 16.253 em funções (13.752) e 7.983 em recursão (11.574). [Runtime](c-runtime.md) · [Relatório](report-14.5.md)

## C++ (14.6)

O identificador é `cpp-ast-1`. Segue o esquema de `c-ast-1`: uma unidade por instrução e por nó de expressão avaliado, quatro unidades por tick e resto pendente cobrado antes de cada chamada da API. Conversões implícitas e parênteses não contam. Construtores, destrutores, operadores sobrecarregados e lambdas do jogador pagam o próprio corpo. A biblioteca cobra por elemento percorrido ou produzido. A versão semântica é `cpp-1`. No benchmark, C++ ficou com 80.002 ticks no laço (C 70.003), 18.752 em funções (16.253), 7.983 em recursão (7.983) e 5.567 ao ordenar 900 inteiros (C 21.714, Go 3.313). [Runtime](cpp-runtime.md) · [Relatório](report-14.6.md)
