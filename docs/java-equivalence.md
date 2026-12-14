# Equivalência Python × JavaScript × Java

O mesmo motor, catálogo, economia e recompensas atendem às três classes. O Paladino muda aparência, textos de log e linguagem; não tem atributo próprio.

| Nível | O que é comparado                                                                | Prova                                                 | Resultado                                          |
| ----- | -------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------- |
| A     | Efeito do primeiro ataque, eventos e RNG                                         | `java.test.ts`                                        | idêntico ao Python                                 |
| A     | 12 famílias de operações, com respostas, erros e mundo                           | `operationMatrix.test.ts`                             | idêntico, fora os carimbos de tempo                |
| A     | 339 operações alcançáveis                                                        | `java.test.ts`                                        | 339/339                                            |
| B     | 50 contratos com casos ocultos, Torre até o andar 30                             | `education/java.test.ts`                              | 50/50 e andar 30                                   |
| B     | Dez minijogos (nove em `javaStrategies.ts`; circuitos na referência do contrato) | `education/java.test.ts`                              | 10/10                                              |
| B     | Cinco modalidades Gênesis                                                        | `genesisJava.test.ts`                                 | 25/25                                              |
| B     | Jornada tradicional, seed 7                                                      | `session.journeyJavaScript.test.ts`, `JOURNEY_JAVA=1` | 25 etapas, New Game+                               |
| C     | Eficiência                                                                       | [balance-14.2.md](balance-14.2.md)                    | difere pelo modelo de custo e pela forma do código |

## Diferenças esperadas

- **Recusa antecipada.** Seis chamadas com tipo errado da matriz falham na compilação em Java e ao executar nas outras. Em nenhuma há efeito.
- **Ticks.** O mesmo algoritmo termina em ticks diferentes, porque cada linguagem cobra a decisão de um jeito. O custo físico é o mesmo.
- **Sem retorno.** Ações devolvem `None`, `undefined` ou `void`.
- **Tuplas.** Java recebe array tipado; `Object[]` quando os campos têm tipos diferentes.

Não comparamos contagem de instruções entre Python e as demais: a unidade é outra. Entre JavaScript e Java a definição é a mesma.
