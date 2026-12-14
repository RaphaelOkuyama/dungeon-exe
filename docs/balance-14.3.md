# Balanceamento da 14.3

A matriz de chefes usa os mesmos níveis, equipamentos, consumíveis e seeds 41–50 nas quatro linguagens. Os programas seguem quatro famílias com decisões próprias de cada runtime. A versão C# ganhou as 120 tentativas somadas.

| Chefe               | Físico | Defensivo | Mágico | Híbrido |
| ------------------- | -----: | --------: | -----: | ------: |
| Rei dos Slimes      |  10/10 |     10/10 |  10/10 |   10/10 |
| Imperador Esqueleto |  10/10 |     10/10 |  10/10 |   10/10 |
| Hidra Ancestral     |  10/10 |     10/10 |  10/10 |   10/10 |

O primeiro ataque anunciado do Rei na seed 41 ofereceu 90 ticks. No Feiticeiro, o anúncio ocorreu no tick 419, a primeira leitura da área no 425 e o movimento no 449. Da leitura ao movimento passaram 24 ticks, dos quais 22 eram computacionais. O impacto estava previsto para o tick 509. [Matriz de chefes](benchmarks/bosses-csharp-14.3.json) · [Traços da reação](benchmarks/slime-melee-14.3.json)

A tabela abaixo usa a família mágica (H), a única portada para as quatro linguagens. São dez seeds por célula, jogo solo. [Execuções](benchmarks/arena-rush-families-14.3.jsonl)

| Modo              | Python | JavaScript |  Java |    C# |
| ----------------- | -----: | ---------: | ----: | ----: |
| Arena Clássica    |  10/10 |      10/10 | 10/10 | 10/10 |
| Arena Resistência |  10/10 |      10/10 | 10/10 | 10/10 |
| Arena Mestre      |   0/10 |      10/10 | 10/10 | 10/10 |
| Rush Clássico     |  10/10 |      10/10 | 10/10 | 10/10 |
| Rush Mestre       |   0/10 |       0/10 | 10/10 | 10/10 |
| Rush Resistência  |   0/10 |       0/10 |  0/10 | 10/10 |

A política C# consulta a resistência elemental, as áreas anunciadas e a cura em prioridades próprias. Ela não é a mesma política das outras linguagens, então a tabela não mede a linguagem isolada. A família mágica alternativa de Python (MA) vence o Rush Resistência em 10/10, o que confirma que o modo é vencível e que a diferença vem da estratégia. C# também venceu 20/20 em grupo de quatro na Arena Mestre e no Rush Mestre. [Arena e Rush em C#](benchmarks/arena-rush-csharp-14.3.jsonl)

A Estratégia D do Abismo usa DFS e BFS, solução de mecanismos, busca de abrigo, reposição de poções e decisão de descer. Na jornada tradicional da seed 7, extraiu após três andares com 54 moedas. [Jornada](benchmarks/journey-csharp-14.3.json)

| Abismo D                  | Alvo nas seeds 1–10 | Alvo nas seeds 101–110 |
| ------------------------- | ------------------: | ---------------------: |
| Clássica, oito andares    |                9/10 |                   8/10 |
| Resistência, seis andares |               10/10 |                   9/10 |

O conjunto de 40 partidas teve 36 extrações com alvo, três abandonos e uma derrota. [Resultados por seed](benchmarks/abyss-csharp-14.3.jsonl)

Os ticks físicos, os atributos e as regras de encontro seguem os do motor compartilhado. As diferenças entre políticas devem ser isoladas antes de alterar custos. [Dívida entre linguagens](cross-language-balance-debt.md)
