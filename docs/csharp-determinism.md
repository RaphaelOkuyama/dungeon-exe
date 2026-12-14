# Determinismo C#

A matriz cobre 17 cenários em seis modos. Lotes de 5.000 ticks servem de referência. Lotes de 1, 7, 50 e 997 repetem a partida; o de 50 liga profiler e snapshots como na interface. A sexta variante grava e reexecuta no Laboratório. O teste exige tick e mundo iguais entre as seis, e por isso o registro guarda uma linha por cenário. [17 cenários × 6 modos](benchmarks/determinism-csharp-14.3.json)

A guilda executou 32 agentes por 600.000 ticks. As doze janelas mantiveram 32 ativos, zero erros e zero tarefas pendentes. A parada deixou zero locks, tarefas, casas e reservas. O heap após GC foi de 38,97 MB na primeira janela a 39,08 MB na quarta e ficou nesse valor até o fim. [Guilda](benchmarks/csharp-14.3-guild.json)

A troca de `csharp-1` por `csharp-2` não mudou ticks: determinismo, jornada, guilda, chefes, Slime, Abismo e Gênesis repetem os mesmos valores com a mesma fonte.
