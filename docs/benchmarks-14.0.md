# Benchmarks e regressões 14.0

## Referência e comandos

| Evidência                 | Método                                                                                                                                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Baseline de comportamento | `node tools/compare-runtime-behavior.mjs tools/ref/pre-14.0.cjs tools/ref/post-14.0.cjs docs/benchmarks/behavior-14.0.json`                                                                                             |
| Benchmark intercalado     | `node tools/ab-compare.mjs tools/ref/pre-14.0.cjs tools/ref/post-14.0.cjs 4 docs/benchmarks/ab-14.0-final.json 5 300`                                                                                                   |
| Testes                    | `node node_modules/vitest/vitest.mjs run` com CPython 3.14.3                                                                                                                                                            |
| Gênesis                   | `GENESIS=1 GENESIS_MODE=absolute GENESIS_SEEDS=101,102,103,104,105,106,107,108,109,110` e `vitest run apps/game/src/endgame/genesis.refs.test.ts -t seed`. As demais modalidades foram reavaliadas nas seeds 7, 11 e 13 |
| Playwright                | Chrome local em HTTP de loopback com `--workers=1` e `--workers=4`, zero retries. O resolvedor foi limitado a localhost e os testes novos também interceptam requisições externas                                       |

A referência `pre-14.0.cjs` foi empacotada antes das mudanças da 14.0. Os seis cenários canônicos repetiram mundo, RNG, registros de eventos, diagnóstico, estado do executor e contadores. [Evidência canônica](benchmarks/behavior-14.0.json)

## Vazão do Python

O A/B final alternou quatro rodadas em Node v24.13.1, com cinco amostras de 300 ms por cenário e processo. As diferenças entre medianas nos doze cenários ficaram entre −5,1% e +4,1%. Na repetição dedicada, com cinco amostras de 360 ms em cada uma de quatro rodadas, a patrulha 3×3 passou de −5,1% para −3,0% e o ciclo de slime de −4,9% para −1,99%. A triagem anterior motivou a troca da consulta dupla por uma tabela de operações autorizadas, montada uma vez por execução. [Triagem](benchmarks/ab-14.0.json) · [A/B final](benchmarks/ab-14.0-final.json) · [Repetição](benchmarks/ab-14.0-followup.json)

## Preparação e despacho

| Caso                                    | Mediana anterior | Mediana atual |
| --------------------------------------- | ---------------- | ------------- |
| Criar sessão, validar e iniciar script  | 135,93 µs        | 168,22 µs     |
| Leitura de posição pela ligação Python  | 0,054 µs         | 0,066 µs      |
| Leitura de posição pela porta semântica | —                | 1,470 µs      |

Foram 15 amostras por linha, em três processos de cada lado. A preparação acumulou cerca de 32 µs, com coleta de requisitos, verificação de identidade, montagem de permissões e observador do runtime. A porta semântica valida e copia os valores para integrar adaptadores. O Python instalado usa o despacho direto do mesmo registro, preservando os próprios valores no caminho quente. [Amostras por processo](benchmarks/runtime-start-14.0.json)

## Projeto Gênesis

| Modalidade   | Seeds comparadas | Aprovadas | Intervenções |
| ------------ | ---------------- | --------- | ------------ |
| Aprendiz     | 7, 11, 13        | 3/3       | 0            |
| Especialista | 7, 11, 13        | 3/3       | 0            |
| Mestre       | 7, 11, 13        | 3/3       | 0            |
| Resistência  | 7, 11, 13        | 3/3       | 0            |
| Absoluto     | 101–110          | 10/10     | 0            |

As 22 execuções repetiram todos os campos comparáveis, como ticks, instruções, marcos, agentes, entregas, reservas de energia e recuperação. As capturas novas também registram `lateTrainingTaken` e `lateTrainingKills`. Esses contadores não estavam publicados nos JSONL antigos. [Comparação por seed](benchmarks/genesis-comparison-14.0.json)

## Academia e escala de guilda

A matriz opcional do Juiz reproduziu os vereditos e as métricas simuladas das 40 combinações históricas. Exclui-se da igualdade o tempo real. Na rodada local, a mediana de uma avaliação pública leve ficou em 0,80 ms no lote de 1.000. O cenário de 32 agentes e 15 instalações mediu entre 29.048 e 37.097 ticks/s em três amostras, incluindo snapshots. O cancelamento do caso instrumentado levou 3,45 ms. Esses tempos isolados descrevem a máquina desta rodada. [Matriz do Juiz](benchmarks/judge-seeds-14.0.json) · [Escala e cancelamento](benchmarks/education-scale-14.0.json)

## Playwright e medições reais

As sete exclusões da suíte padrão correspondem a seis galerias acionadas por `SHOTS=1` e um benchmark interativo acionado por `BENCH=<rótulo>`. As galerias não participam da passagem padrão de regressão.

| Suíte                      | Aprovados | Ignorados | Tempo   |
| -------------------------- | --------- | --------- | ------- |
| Vitest com CPython 3.14.3  | 1.118     | 25        | 39,18 s |
| Playwright, um worker      | 82        | 7         | 4,4 min |
| Playwright, quatro workers | 82        | 7         | 1,3 min |

[Vitest](benchmarks/post-14.0-vitest.txt) · [Playwright serial](benchmarks/playwright-14.0-serial-verified.txt) · [Playwright paralelo](benchmarks/playwright-14.0-parallel-verified.txt)

A baseline paralela teve uma falha na medição de energia. Em rodadas pós-refatoração, a captura revelou que o teste podia ler o estado antes do término do script. A espera passou a ler relógio e estado terminal na mesma consulta. O editor recebe um evento de colagem local, e os testes verificam o hash de origem com quebras de linha LF ou CRLF. [Baseline Playwright](benchmarks/pre-14.0-e2e.txt) · [Rodada serial inicial](benchmarks/playwright-14.0-serial-initial.txt)
