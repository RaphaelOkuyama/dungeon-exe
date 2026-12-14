# Conclusão da 14.3

| Incremento                 | Estado                      | Evidência                                                                                                                                     |
| -------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| A — Fundação               | Concluído                   | Baseline `pre-14.3.cjs`, oráculo .NET, primeiro ataque, suspensão, cancelamento, replay e Juiz.                                               |
| B — Runtime e tipos        | Concluído, exceto `decimal` | Inteiros exatos, `float` e `double`, `T?`, enums, arrays, fluxo e overflow. [Tipos](csharp-type-system.md)                                    |
| C — Objetos e biblioteca   | Concluído no perfil         | Classes, structs, propriedades, genéricos, delegates, operadores, coleções, comparadores e exceções. [Perfil](csharp-subset.md)               |
| D — Gameplay e ferramentas | Concluído                   | 339/339 operações executadas e comparadas nas quatro linguagens. Guilda de 32. [Equivalência](csharp-equivalence.md)                          |
| E — Educação               | Concluído                   | 141 tecnologias, 50 contratos com casos ocultos, 30 andares, Mentor em C#.                                                                    |
| F — Campanha e endgame     | Concluído                   | Jornada de 25 marcos, 25 Gênesis, 120 vitórias de chefe, dez minijogos, dez artefatos, Abismo, Arena e Rush. [Balanceamento](balance-14.3.md) |
| G — Interface              | Concluído                   | `csharp143.spec.ts` e capturas em três resoluções.                                                                                            |
| H — Validação              | Concluído                   | 614 casos contra o .NET, A/B ocioso e suítes completas. [Relatório](report-14.3.md)                                                           |

## Pendências reais

Nenhuma impede o uso do Feiticeiro. Para a etapa de balanceamento (14.8):

- As políticas de Rush e Abismo em C# não existem nas outras linguagens. A comparação justa exige portá-las.
- O Abismo em C# alcança o alvo em 36 de 40 partidas; as outras são três abandonos e uma derrota.
- Das 339 operações, 97 foram comparadas na varredura só pelo erro de contexto.

Fora do subconjunto, por decisão: ver [csharp-subset.md](csharp-subset.md). `decimal`, LINQ, eventos, tuplas e `switch` como expressão são as ausências que um jogador experiente mais sentirá.

## Não feito

Go, C, C++ e Rust continuam indisponíveis.
