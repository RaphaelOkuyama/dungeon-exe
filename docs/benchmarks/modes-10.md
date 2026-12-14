4 aventureiros, 60000 ticks, 76868 instruções, mediana de 7 repetições intercaladas. Estado final idêntico em todos os modos.

| Modo                   | Mediana (ms) | Mínimo (ms) | Ticks/s | vs. desligado |
| ---------------------- | -----------: | ----------: | ------: | ------------: |
| ferramentas desligadas |        158.6 |         155 |  378411 |            0% |
| depurador armado       |        167.2 |         163 |  358956 |         +5.4% |
| watches                |        166.3 |       164.1 |  360875 |         +4.9% |
| profiler               |        178.3 |       174.2 |  336519 |        +12.4% |
| diagnóstico            |        165.3 |       161.1 |  363012 |         +4.2% |
| gravação + checkpoints |        165.5 |       159.8 |  362510 |         +4.4% |
