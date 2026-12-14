# Benchmarks da 14.3

Windows 11, Node 24.13.1, .NET SDK 8.0.428, medidos em 2026-12-14 com a VM `csharp-2`. Tempo real varia com a máquina; ticks não.

| Cenário           | Resultado                                                                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Estados canônicos | Seis cenários iguais entre `pre-14.3.cjs` e `post-14.3.cjs`. [Resultado](benchmarks/canonical-14.3.txt)                                                                              |
| Oráculo .NET      | 614/614 casos iguais. [Casos](benchmarks/dotnet-14.3-differential.json)                                                                                                              |
| Guilda            | 32 agentes por 600.000 ticks, heap após GC de 38,97 a 39,08 MB. [Janelas](benchmarks/csharp-14.3-guild.json)                                                                         |
| Determinismo      | 17 cenários iguais em seis variantes. [Matriz](benchmarks/determinism-csharp-14.3.json)                                                                                              |
| Jornada           | 25 marcos e 1.691.243 ticks até New Game+ na seed 7. [Jornada](benchmarks/journey-csharp-14.3.json)                                                                                  |
| Gênesis           | 25/25 execuções, zero intervenção manual. [Cinco modos, seeds 7, 11 e 13](benchmarks/genesis-csharp-14.3-dev.txt) · [Absoluto, 101–110](benchmarks/genesis-csharp-14.3-absolute.txt) |

Aprendiz usa um agente, Especialista e Mestre usam oito, Absoluto e Resistência usam 32. São os tamanhos usados pelas soluções de referência. A sustentabilidade dura 180 mil ticks no Absoluto e 360 mil na Resistência.

## Regressão contra a pré-14.3

Execuções intercaladas com a máquina ociosa: oito rodadas em Python, dez em JavaScript e Java. Nenhum cenário passa de 5% e o comportamento é igual em todos.

Python mede milhões de ticks por segundo; positivo é mais rápido.

| Cenário Python         |   Pré |   Pós | Variação |
| ---------------------- | ----: | ----: | -------: |
| cpu_loop_1x1           |  6,25 |  6,32 |    +1,1% |
| slime_1x1              | 32,71 | 32,36 |    −1,1% |
| patrol_3x3             | 11,59 | 11,67 |    +0,7% |
| patrol_8x8             |  8,46 |  8,45 |    −0,1% |
| collections_8x8        |  2,15 |  2,15 |    −0,2% |
| economia_agua_1x1      | 48,56 | 48,66 |    +0,2% |
| economia_energia_3x3   | 15,87 | 15,90 |    +0,1% |
| economia_criaturas_2x2 |  6,21 |  6,19 |    −0,4% |
| treino_slime           | 16,31 | 16,25 |    −0,4% |
| habilidades_treino     |  9,73 |  9,67 |    −0,6% |
| efeitos_periodicos     | 28,70 | 28,77 |    +0,2% |
| crafting_ciclo         | 17,09 | 17,09 |     0,0% |

JavaScript e Java medem milissegundos por execução; positivo é mais lento.

| Cenário              | JavaScript pré |    pós | Variação | Java pré |    pós | Variação |
| -------------------- | -------------: | -----: | -------: | -------: | -----: | -------: |
| preparo              |          0,283 |  0,281 |    −0,4% |    0,394 |  0,394 |    +0,1% |
| cpu                  |         26,603 | 26,568 |    −0,1% |   33,255 | 33,090 |    −0,5% |
| callbacks / coleções |         66,203 | 66,294 |    +0,1% |   13,928 | 13,952 |    +0,2% |
| patrulha             |         16,595 | 16,597 |     0,0% |   14,183 | 14,231 |    +0,3% |
| economia             |          7,103 |  7,193 |    +1,3% |    5,202 |  5,276 |    +1,4% |

[Python](benchmarks/ab-python-14.3-final.json) · [JavaScript](benchmarks/ab-javascript-14.3-final.json) · [Java](benchmarks/ab-java-14.3.json)

## Registros substituídos

- Uma rodada de 2026-12-12 mostrou −11,4% em `cpu_loop_1x1` (Python), +9,37% em `cpu` (JavaScript) e +6,41% e +7,05% em `preparo` e `patrulha` (Java). A repetição ociosa não reproduziu nenhuma dessas variações, que foram tratadas como ruído da máquina.
- `ab-14.3.txt` é uma execução intermediária que falhou ao iniciar o JavaScript. Não serve de evidência.
- `genesis-csharp-14.3-101-105.txt` e `106-110.txt` são anteriores ao último ajuste de `genesisCSharp.ts` e diferem em até 13.600 ticks. O registro atual é `genesis-csharp-14.3-absolute.txt`.
- `csharp-14.3-supply-tuning.txt` registra um ajuste feito com um teste temporário que não foi mantido.
