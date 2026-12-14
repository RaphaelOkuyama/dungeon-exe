# Equivalência Python × JavaScript (14.1)

Três níveis, conforme `language-equivalence.md`. Ticks de linguagem não precisam coincidir; efeitos físicos e objetivos sim.

## Nível A — operação

| Caso                                                                | Evidência                                                              | Resultado                                                                                 |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Primeiro ataque (`attack()` × `attack();`) na campanha inicial real | `runtime/javascript.test.ts`, primeiro teste                           | Mesmo dano, custo físico, recompensa, eventos e estado do mundo; só `computeTicks` difere |
| Cancelamento durante ação                                           | `javascript.test.ts` ("pausa no breakpoint e cancela")                 | Dano não é reaplicado                                                                     |
| 339 operações                                                       | `javascript.test.ts` ("alcança cada uma")                              | Todas pelo mesmo `host.invoke`                                                            |
| Valores inválidos (`NaN`, `Infinity`, frações, ciclos)              | `runtimeContract.test.ts`, `javascript.diff.test.ts`                   | Recusados no host nas duas linguagens                                                     |
| Comportamento Python pré/pós-14.1                                   | `tools/compare-runtime-behavior.mjs` → `benchmarks/behavior-14.1.json` | 6 cenários, zero diferença                                                                |

## Nível B — objetivo

| Área                                                               | Python                                                                               | JavaScript                                                                                                                                                                                                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contratos do Juiz (50 no catálogo)                                 | 50/50 (`judge.test.ts`)                                                              | 50/50 (`education/javascript.test.ts`)                                                                                                                                                                             |
| Torre, andares 1–30                                                | aprovada                                                                             | aprovada a partir do primeiro slime do Assassino                                                                                                                                                                   |
| Minijogos (10 desafios)                                            | aprovados                                                                            | `desafio-*`: Serpente (ciclo hamiltoniano), Sokoban (busca de estados), Tetraminós, Runas, Espelhos, Torres, Sudoku (backtracking com máscaras de bits), Xadrez (lances legais com reinício autorizado), Autômatos |
| Combate                                                            | `escaramuca-tatica`, `capturar-ladrao`                                               | aprovados                                                                                                                                                                                                          |
| Exploração                                                         | `cartografia-criptas`, `cavernas-ponderadas`                                         | aprovados                                                                                                                                                                                                          |
| Guilda e concorrência                                              | `contador`, `sinal-guilda`, `fila-guilda`, `vez-da-guilda`, `mapa-cooperativo`       | aprovados                                                                                                                                                                                                          |
| Indústria                                                          | `refinaria`, `carga-hidraulica`, `refino-em-cascata`, `cadeia-renovavel` (8 agentes) | aprovados                                                                                                                                                                                                          |
| Gênesis Aprendiz                                                   | aprovado                                                                             | aprovado (`genesis.test.ts`)                                                                                                                                                                                       |
| Gênesis Especialista, Mestre, Absoluto, Resistência, seeds 7/11/13 | aprovados na 14.0 (`genesis-comparison-14.0.json`)                                   | 12/12                                                                                                                                                                                                              |
| Gênesis Absoluto, seeds 101–110                                    | 10/10                                                                                | 10/10                                                                                                                                                                                                              |

Chefes: o Rei dos Slimes entra no Especialista e o Minotauro no Mestre (labirinto); os dois são vencidos por JavaScript nas seeds testadas. Imperador Esqueleto e Hidra não têm estratégia JavaScript dedicada nesta entrega.

## Nível C — eficiência

| Cenário                                       | Python                                   | JavaScript                          | Observação                                                                  |
| --------------------------------------------- | ---------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------- |
| `cartografia-criptas`, 3 casos                | 86.613 instruções, 5.293 chamadas de API | 156.259 instruções, 11.412 chamadas | Algoritmos diferentes (DFS com índice por célula × explorador adaptativo H) |
| `cadeia-renovavel`, 3 casos                   | 67.405 instruções                        | 81.171 instruções                   | Mesma estrutura; o script JS espera 100 ticks quando o estoque está cheio   |
| Gênesis Absoluto 101–110, ticks até Autonomia | 1.064.818–1.088.818                      | 1.113.301–1.152.101 (+4% a +6%)     | Primeiras etapas mais lentas: custo JS por nó e scripts próprios            |
| Gênesis Absoluto 101–110, instruções          | 832.783–853.760                          | 1.064.615–1.108.832                 | Unidades de runtimes diferentes: não comparar como superioridade            |
| Absoluto, último terço (180.000 ticks)        | 32 ativos, 139 entregas (seed 101)       | 32 ativos, 144–147 entregas         | Equivalente                                                                 |

Uma instrução JavaScript não é uma instrução Python. O modelo `javascript-ast-1` cobra 4 unidades de trabalho por tick e cobra operações de coleção pelo tamanho; o Python cobra por nó. A diferença de ticks não vem de vantagem física: custos de ação, dano e recompensas são do host compartilhado.

## Diferenças legítimas registradas

- `null` × `undefined`: comandos sem retorno devolvem `undefined`; sensores sem resultado devolvem `null`. Python devolve `None` nos dois.
- Números: JavaScript não distingue inteiro de float. `7 / 2` é `3.5` nas duas linguagens, mas `7 // 2` não existe em JS (`Math.floor`).
- Coleções: dicionários com chaves de texto chegam como objetos; outros, como `Map`. Conjuntos mantêm ordem de inserção nas duas linguagens.
- Ordenação padrão: `sort()` em JS compara texto (`[10, 9].sort()` é `[10, 9]`); `sorted()` em Python compara números.
- O Juiz compara dados com igualdade estrutural (`returnedValue.ts`) nas duas linguagens; isso não altera `===`.

## Conclusão da 14.1

- Juiz neutro: um retorno JS e um retorno Python só são aprovados se tiverem a mesma estrutura de fronteira. A comparação aceita número inteiro ou float de mesmo valor (e trata -0 como 0); exige lista na mesma ordem, recusando tupla e coordenada; e exige mapa com as mesmas chaves de texto, em qualquer ordem. `NaN` nunca é igual. Valores fora da fronteira (`undefined`, funções, ciclos, grandes demais) contam como resposta errada (`returnedValue.test.ts`).
- Operações: `operationMatrix.test.ts` compara 12 famílias com a mesma sequência de chamadas, respostas e erros, e o mesmo mundo, descontados os campos de relógio.
- Chefes, Abismo, Arena e Rush: `balance-14.1.md` registra a matriz histórica, a tática física JS validada e o porte D do Abismo.

## Estabilização

Com o mesmo kit, o Rei é vencível com dano físico em ambas as linguagens. A ordem de percepção e os ticks acumulados continuam produzindo resultados diferentes no porte literal. O Abismo D tem as mesmas famílias de decisões disponíveis sobre percepção pública e ainda apresenta diferença no número de extrações. O oráculo Python compara os seis estados canônicos, preservando mundo, eventos, objetivos, relógio e demais estatísticas. Em `killedAt` compara os três fatos usados pelos objetivos. [Comparação canônica](benchmarks/behavior-14.1-stabilization.json) · [Dívida entre linguagens](cross-language-balance-debt.md)

- Conformidade: `javascript-conformance.md`. Determinismo: `javascript-determinism.md`.
