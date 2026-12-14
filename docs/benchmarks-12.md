# Benchmarks da implementação 12

O executável pré-12 foi congelado antes das alterações. O mesmo Node executa os dois bundles. O código mede ticks simulados por segundo, instruções despachadas por segundo e extremos das amostras. O teste A/B faz warmup por cenário e alterna a ordem entre as rodadas.

Três rodadas e três amostras de 175 ms por cenário produziram variações de −6,3% a +1,5%. No reteste isolado em três rodadas e cinco amostras de 250 ms por rodada, coleções passou de 1.906.409 para 1.982.573 ticks/s (+4,0%) e treino de slime passou de 16.577.754 para 16.462.749 ticks/s (−0,7%). [Triagem](benchmarks/ab-12.txt) · [Amostras da triagem](benchmarks/ab-12.json) · [Amostras isoladas](benchmarks/ab-12-isolated.json)

O experimento industrial usa 36.000 ticks e dez sementes separadas dos casos oficiais. As amostras guardam instruções, estoque no último terço, entregas e piso de energia. O teste de minijogos usa dez sementes para cada uma das quatro famílias estocásticas selecionadas. [Indústria](benchmarks/sustainability-12.json) · [Minijogos](benchmarks/judge-seeds-12.json)

## Escala e tamanho

| Agentes | Instalações | Ticks/s | Instruções/s | Eventos/s | Snapshot mediano | Estado serializado |
| ------: | ----------: | ------: | -----------: | --------: | ---------------: | -----------------: |
|       1 |           0 | 547.309 |       26.161 |    36.834 |          0,62 ms |       23.450 bytes |
|      32 |           0 |  38.281 |      270.195 |   141.326 |          2,40 ms |       43.122 bytes |
|      32 |          15 |  34.796 |      164.505 |    73.402 |          2,10 ms |       75.925 bytes |

Cada linha usa a amostra mediana em ticks/s de três execuções de 10.000 ticks com snapshots a cada 500 ticks. Avaliar 10, 100 e 1.000 casos públicos leves levou 11,18 ms, 74,15 ms e 716,02 ms, respectivamente. O cancelamento cooperativo medido levou 2,74 ms. O mundo mínimo cresceu de 5.856 para 54.338 bytes com 80 recibos curtos, e sua cópia levou 0,55 ms. São medições no Node, incluindo a VM. Os deltas de heap registrados incluem a coleta do Node. [Escala, latência e heap](benchmarks/education-scale-12.json)

O JS principal passou de 6.644,17 kB para 6.650,15 kB (+5,98 kB). Em gzip, passou de 1.797,10 para 1.799,41 kB (+2,31 kB). A Academia carrega 31,86 kB (11,76 kB gzip) sob demanda. O módulo do juiz tem 24,56 kB e só entra pelo Worker em submissões. [Build 11](benchmarks/build-11.txt) · [Build 12](benchmarks/build-12.txt)

No Chrome headless, a patrulha 8×8 a 16× mostrou 1.598 ticks/s. Cinco pausas responderam entre 22 e 32 ms. A janela observada teve zero tarefas acima de 50 ms na thread da interface. [Medição no Chrome](benchmarks/ui-post-12.json)
