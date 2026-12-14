# Conclusão da 14.2

| Incremento                 | Estado    | Evidência                                                                                                    |
| -------------------------- | --------- | ------------------------------------------------------------------------------------------------------------ |
| A — Fundação               | Concluído | runtime registrado, save, biblioteca, replay e manifesto com identidade Java                                 |
| B — Runtime e tipos        | Concluído | 290 casos contra o JDK 21                                                                                    |
| C — Objetos e coleções     | Concluído | os mesmos 290 casos; [java-type-system.md](java-type-system.md)                                              |
| D — Gameplay e ferramentas | Concluído | 339 operações com assinatura e alcançáveis; matriz de 12 famílias; depurador, perfil, laboratório e replay   |
| E — Educação               | Concluído | 141 tecnologias, 50 contratos com casos ocultos, Torre até o andar 30                                        |
| F — Endgame e Gênesis      | Concluído | 12 combinações de chefe, dez minijogos, dez artefatos, Abismo, Arena, Rush, 25 Gênesis, jornada de 25 etapas |
| G — Interface              | Concluído | `java142.spec.ts`, 27 capturas                                                                               |
| H — Validação              | Concluído | [report-14.2.md](report-14.2.md)                                                                             |

## Pendências reais

Nenhuma impede o uso do Paladino. Para a etapa de balanceamento (14.8):

- Boss Rush resistência solo: 0/10 nas três linguagens.
- Abismo clássico, sementes 101 e 110, e resistência, semente 110: o programa Java abandona em andares com mecanismos que ele não resolve. Semente 5 clássica: derrota por armadilha no andar 8.
- As vitórias Java no Rush mestre solo e no Abismo usam programas com regras que Python e JavaScript não têm. A comparação justa exige portar essas regras.

Fora do subconjunto, por decisão: ver [java-subset.md](java-subset.md).

## Não feito

As outras cinco linguagens continuam indisponíveis.
