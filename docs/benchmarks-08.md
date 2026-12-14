# Benchmarks da implementação 08

## Método

Node v24.13.1 e AMD Ryzen 7 7700X. Em cada capacidade e cenário, um aquecimento de 1.000 ticks e três medições de 5.000 ticks. A carga exercita o motor e o interpretador. A fixture libera os conhecimentos e recruta pelo mesmo método do jogo. Scripts, seus custos e a evolução dos ticks seguem as regras da campanha.

| Agentes |   CPU | Produção | Mensagens | Locks | Masmorras | Combate | Misto |
| ------: | ----: | -------: | --------: | ----: | --------: | ------: | ----: |
|       1 |   4,0 |      1,7 |       3,2 |   2,8 |       7,6 |     1,2 |   0,8 |
|       2 |   7,7 |      2,7 |      11,2 |  10,9 |      10,5 |     2,2 |   1,8 |
|       4 |  15,5 |      6,6 |      19,9 |  15,5 |      11,3 |     3,7 |  13,2 |
|       8 |  26,4 |     15,7 |      38,5 |  18,0 |      24,5 |    10,1 |  19,7 |
|      16 |  54,5 |     34,7 |      76,4 |  26,4 |      39,6 |    29,6 |  42,6 |
|      32 | 112,1 |     72,6 |     157,2 |  38,5 |      79,5 |    68,9 |  76,3 |

Valores em ms, mediana por cenário. O teste CPU de 32 registrou 80.032 fronteiras do interpretador com todos os scripts ativos. O cenário de mensagens registrou 68.608 fronteiras. A linha de um agente mede o custo da chamada no caminho individual. Entregas e travas exigem uma guilda constituída. O cenário de masmorras explora sítios distintos enquanto os demais agentes produzem. O combate do líder recebe até três convidados.

| Medida de carga                               |     1 agente |    8 agentes |   32 agentes |
| --------------------------------------------- | -----------: | -----------: | -----------: |
| Maior lote de 528 ticks nas amostras medianas |      2,99 ms |      4,78 ms |     18,75 ms |
| Maior cópia de snapshot nas amostras medianas |      0,85 ms |      9,76 ms |     48,90 ms |
| Maior estado JSON nas amostras medianas       | 25.766 bytes | 32.771 bytes | 57.736 bytes |
| Maior tempo de serialização JSON              |      0,12 ms |      0,17 ms |      0,23 ms |
| Maior tempo de leitura e validação JSON       |      0,72 ms |      1,37 ms |      1,17 ms |

A cópia headless acumula eventos de 5.000 ticks antes do snapshot. O Worker publica ao fim de um lote, com intervalo nominal de 33 ms em atividade. O delta de heap no JSON inclui alocações temporárias e comportamento do coletor. Entre os cenários de 32 agentes, o maior delta na amostra mediana foi 59,0 MB. Os tempos de leitura e serialização medem o JSON e o validador em processo.

Com 32 aventureiros no navegador, três medições ficaram entre **2,9 e 5,8 ms** para confirmar a pausa e entre **2,5 e 12,0 ms** do pedido de gravação no IndexedDB até a confirmação visual. [Playwright focado](benchmarks/e2e-08-focused.txt) · [Série](benchmarks/e2e-08-serial.txt) · [Paralelo](benchmarks/e2e-08-parallel.txt)

[Escala e métricas completas](benchmarks/bench-08.json) · [Execução do benchmark](benchmarks/scale-08.txt)

## Referências solo

A baseline pre-08 registra os cenários de exploração da 07 e congela os benchmarks legados em `tools/ref/pre-08.cjs`. O A/A de cinco rodadas foi de −1,3% a +1,7% nas medianas. O primeiro A/B de cinco rodadas registrou quatro medianas abaixo de −5%. As faixas de amostras se sobrepuseram. Um perfil de CPU de fabricação mostrou os maiores custos na execução do AST, chamadas de host, fabricação e avaliação de objetivos nos dois lados. O caminho solo ganhou uma passagem direta pelo despachante e a consulta do estoque ganhou retorno rápido para a lista vazia.

[Baseline de contextos](benchmarks/pre-08-contexts.json) · [Controle A/A](benchmarks/pre-08-legacy.json) · [Primeiro A/B](benchmarks/ab-08-legacy.json)

O A/B repetido intercalou cinco rodadas, com três medições de 180 ms por cenário. As 12 medianas ficaram entre −3,3% e +0,3%. Patrulha 8×8 ficou em −2,1%, habilidades em −1,7%, efeitos periódicos em +0,3% e fabricação em −0,3%. [A/B repetido](benchmarks/ab-08-legacy-repeat.json)

## Reproduzir

```powershell
$env:BENCH08 = '1'
node node_modules/vitest/vitest.mjs run apps/game/src/balance/bench08.test.ts
node tools/bench-ab.mjs tools/ref/post-08.cjs
node tools/ab-compare.mjs tools/ref/pre-08.cjs tools/ref/post-08.cjs 5 docs/benchmarks/ab-08-legacy-repeat.json 3 180
```
