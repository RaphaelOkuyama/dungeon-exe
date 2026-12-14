# Benchmarks 06

Medidos nesta máquina (Node v24.13.1, Windows 11). Nada vem de outras sessões.

## Método

Executável independente (`apps/game/src/bench/standalone.ts`), Session real com interpretador, sem Worker/Phaser. A/B intercalado com `tools/ab-compare.mjs` (3 rodadas, cada uma com aquecimento + 7 repetições, mediana). Referência: `tools/ref/pre-06.cjs` (código imediatamente anterior à 06). Novo: `tools/ref/post-06.cjs`. Reprodução: `node tools/bench-ab.mjs tools/ref/post-06.cjs && node tools/ab-compare.mjs tools/ref/pre-06.cjs tools/ref/post-06.cjs 3 docs/benchmarks/ab-06.json`. Mín., máx., instruções/s: `docs/benchmarks/ab-06.json`.

## Resultado (ticks/s em milhões, mediana)

| Cenário                | Antes | Depois | Variação |
| ---------------------- | ----- | ------ | -------- |
| cpu_loop_1x1           | 5,91  | 6,06   | +2,6%    |
| slime_1x1              | 34,00 | 33,54  | −1,4%    |
| patrol_3x3             | 11,57 | 11,23  | −2,9%    |
| patrol_8x8             | 8,56  | 8,40   | −1,9%    |
| collections_8x8        | 2,17  | 2,18   | +0,4%    |
| economia_agua_1x1      | 49,82 | 49,04  | −1,6%    |
| economia_energia_3x3   | 15,52 | 15,50  | −0,1%    |
| economia_criaturas_2x2 | 5,13  | 5,13   | −0,1%    |
| treino_slime           | 16,42 | 15,98  | −2,7%    |
| habilidades_treino     | 9,37  | 9,24   | −1,4%    |
| efeitos_periodicos     | 28,15 | 27,68  | −1,7%    |
| crafting_ciclo         | 17,15 | 16,26  | −5,2%    |

## Leitura

Fora de encontros o custo extra é um ramo `enc` nulo por tick: variação de 0 a −3% na maioria, dentro do ruído observado entre rodadas; `crafting_ciclo` (−5,2%) é o pior caso e não foi investigado a fundo (pode ser ruído ou a checagem adicional em `refreshRpg`). **Não há cenário de encontro neste benchmark**; o custo de encontros é coberto só por testes de término (todos os 13 encontros terminam) e pelo balanceamento (`docs/balance-06.md`, execuções de 1 000–10 000 ticks em milissegundos a segundos).
