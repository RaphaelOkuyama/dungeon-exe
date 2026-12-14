# Determinismo JavaScript (14.1)

`apps/game/src/runtime/javascriptDeterminism.test.ts` roda 17 cenários JavaScript em seis variantes e exige que todas cheguem ao mesmo estado de mundo, no mesmo tick. Os objetivos de ferramenta ficam de fora da comparação porque têm recompensa 0. O tick de chegada é o primeiro entre: fim do script, ou 12.000 ticks depois do tick inicial do cenário. Os dados estão em `docs/benchmarks/determinism-js-14.1.json`.

## Variantes

| Variante   | O que muda                                                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| referência | `GuildSession.advance` em lotes de 5.000 ticks                                                                                           |
| lote1      | um tick por chamada (velocidade mínima)                                                                                                  |
| lote7      | lotes de 7 ticks (desalinhados com ações e telégrafos)                                                                                   |
| lote50_ui  | lotes de 50, profiler ligado e `snapshot()` a cada lote, como o Worker faz para a interface                                              |
| lote997    | lotes grandes e primos                                                                                                                   |
| replay     | `LabRun` grava comandos e checkpoints a cada 1.000 ticks; `replayRun` reexecuta; o mundo final é igual ao do registro e ao da referência |

A variante `lote50_ui` cobre o modo com interface: a interface só pede instantâneos ao Worker, e o Worker avança o mesmo `GuildSession`. A interface não interfere na simulação. Ela só lê instantâneos, e a matriz compara exatamente a sessão que o Worker executa.

## Cenários

| Cenário                            | Membros | Ticks (até o fim ou 12.000) | Instruções            |
| ---------------------------------- | ------- | --------------------------- | --------------------- |
| produção                           | 1       | 12.000                      | 648                   |
| criaturas (esqueletos)             | 1       | 3.519                       | 124                   |
| fabricação                         | 1       | 12.000                      | 644                   |
| magia contra Rei, Imperador, Hidra | 1       | 1.933 / 3.024 / 2.501       | 1.420 / 2.293 / 1.853 |
| defesa contra Rei, Imperador       | 1       | 2.188 / 3.138               | 1.274 / 1.946         |
| híbrido contra Hidra               | 1       | 2.924                       | 1.924                 |
| labirinto (Minotauro)              | 1       | 12.000                      | 11.028                |
| Cripta, Cavernas de cristal        | 1       | 12.000 / 261                | 11.248 / 223          |
| Abismo (campanha da 09)            | 1       | +12.000                     | 10.521                |
| Arena clássica, Boss Rush clássico | 1       | 408 / 7.191                 | 286 / 5.318           |
| guilda: mensagens                  | 2       | 1.981                       | 292                   |
| guilda: tarefas sob trava e célula | 3       | 12.000                      | 1.661                 |

Resultado: **17 de 17 cenários idênticos nas 6 variantes.** O teste também exige que cada cenário termine sem diagnóstico e faça trabalho real (mais de 20 instruções).

## Garantias relacionadas

- Nenhum `Date.now()` ou `Math.random()` participa da execução: a VM não expõe nenhum dos dois (`javascript-subset.md`), e os sorteios usam o RNG do mundo.
- Breakpoints, watches, profiler e sonda só observam. `javascript.test.ts` e `debugger.test.ts` cobrem a parada antes do comando.
- Os replays registram `runtimeVersion` e `costModel`. Se algum dos dois mudar, o replay passa a ser "incompatível", e isso é o comportamento esperado.
- A mesma seed do Gênesis JS repete os ticks entre execuções (`report-14.1.md`).

## Estabilização

Os 17 cenários passaram nas mesmas seis variantes em `javascript-2`, incluindo o Abismo com a estratégia D. O replay produzido pela matriz usa a nova versão semântica e `javascript-ast-1`. O teste de compatibilidade recusa um replay marcado com `javascript-1`. A projeção de `killedAt` não entra nos hashes autoritativos gravados em replay. [Matriz atual](benchmarks/determinism-js-14.1-stabilization.json)
