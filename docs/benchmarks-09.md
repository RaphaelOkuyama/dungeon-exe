# Benchmarks da implementação 09

## Referência da guilda e desempenho legado

Antes da mudança, 785 testes Vitest passaram. O registro da 08 preserva as cargas de 2, 4, 8, 16 e 32 aventureiros e as simulações de 30 minutos. O ensaio de publicador único fez 4.091 entregas com oito aventureiros e 4.089 com 32. O tempo agregado de espera e inatividade subiu de 1.022.062 para 4.644.121 ticks. A produção especializada, por sua vez, cresceu de 14.292 para 55.947 moedas.

A comparação solo usou os bundles locais `tools/ref/pre-09.cjs` e `tools/ref/post-09.cjs`, com cinco rodadas intercaladas e três amostras de 175 ms por cenário. A variação no débito foi de −2,4% a +2,0%. A patrulha 8 × 8 teve a menor variação e o caso de coleções teve a maior. Nenhum dos 12 cenários ficou além da tolerância de 5% em valor absoluto. A comparação cobre campanhas legadas sem base e o teste A/A de triagem teve dispersão maior em uma amostra menor. [A/B](benchmarks/ab-09-legacy.json) · [Escala anterior](benchmarks/pre-09-guild-reference.json) · [Baseline de testes](benchmarks/pre-09-vitest.txt)

## Escala industrial e resposta

Node v24.13.1 em AMD Ryzen 7 7700X. Para cada combinação de 0, 5, 15, 30 e 80 instalações com 1, 2, 8, 16 e 32 agentes, houve um aquecimento e três amostras de 5.000 ticks. A tabela usa a amostra mediana por duração, com taxas arredondadas. O ensaio clona snapshots a cada 500 ticks e mede as fases inclusive em cenários com mercado, masmorra, combate e indústria simultâneos. Com menos agentes, só um subconjunto das atividades cabe na configuração. A configuração sem instalações usa seus próprios scripts de referência. Compare as taxas como cargas do jogo com papéis diferentes.

| Instalações | Agentes | Ticks/s | Instruções/s | Eventos/s | Trabalhos/s | Maior avanço (ms) | Maior snapshot (ms) | Save do mundo (bytes) |
| ----------: | ------: | ------: | -----------: | --------: | ----------: | ----------------: | ------------------: | --------------------: |
|           0 |       1 | 561.766 |       26.965 |    37.863 |           0 |              0,41 |                1,04 |                23.218 |
|           0 |      32 |  35.493 |      231.800 |   112.152 |           0 |             12,56 |                3,77 |                46.518 |
|           5 |      32 |  51.345 |      241.086 |   107.445 |         575 |              8,71 |                2,41 |                61.131 |
|          15 |      32 |  49.588 |      226.864 |   104.402 |         823 |              9,84 |                2,44 |                68.034 |
|          30 |      32 |  48.136 |      212.558 |   102.683 |       1.049 |              9,28 |                2,71 |                74.661 |
|          80 |       1 | 899.944 |       18.179 |    16.019 |       3.600 |              0,15 |                0,70 |                36.415 |
|          80 |      32 |  45.136 |      196.126 |    96.528 |       1.074 |             11,06 |                3,16 |                80.401 |

Nas amostras medianas, o heap observado entre início e fim variou de −28,9 MB a +52,9 MB, sob o coletor normal do Node. A configuração de 80 instalações e 32 agentes variou +49,6 MB nessa amostra. O delta inclui objetos temporários e coleta. Ele mede atividade de alocação no ensaio e deixa o pico e o heap retido em aberto. Os tamanhos de save são o JSON de `WorldState` em UTF-8.

No Chrome, a confirmação visual de pausa com 32 agentes levou 1,9 ms no teste focado, 2,7 ms na suíte em série e 2,0 ms na suíte paralela. São observações do navegador local durante a execução dos scripts da campanha. [Escala de 25 configurações](benchmarks/bench-09.json) · [Execução](benchmarks/scale-09.txt) · [Navegador](benchmarks/e2e-09-focused.txt)

## Como reproduzir

```powershell
$env:BENCH09 = '1'
node node_modules/vitest/vitest.mjs run apps/game/src/balance/bench09.test.ts
Remove-Item Env:BENCH09
```
