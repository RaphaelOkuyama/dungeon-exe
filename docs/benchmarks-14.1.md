# Benchmarks da 14.1

Máquina de desenvolvimento Windows 11, Node 24.13.1. Medições com a máquina ociosa, exceto onde indicado.

## Regressão Python (A/B pré × pós-14.1)

`node tools/ab-compare.mjs tools/ref/pre-14.1.cjs tools/ref/post-14.1.cjs 4 docs/benchmarks/ab-14.1.json 5 300` → [`ab-14.1.txt`](benchmarks/ab-14.1.txt)

| Cenário                | Pré   | Pós   | Δ     |
| ---------------------- | ----- | ----- | ----- |
| cpu_loop_1x1           | 6,15  | 6,12  | −0,6% |
| slime_1x1              | 31,23 | 31,02 | −0,6% |
| patrol_3x3             | 11,32 | 11,61 | +2,6% |
| patrol_8x8             | 8,67  | 8,67  | 0%    |
| collections_8x8        | 2,09  | 2,09  | 0%    |
| economia_agua_1x1      | 45,77 | 47,07 | +2,8% |
| economia_energia_3x3   | 15,22 | 15,47 | +1,7% |
| economia_criaturas_2x2 | 6,04  | 6,02  | −0,3% |
| treino_slime           | 15,63 | 15,85 | +1,4% |
| habilidades_treino     | 9,18  | 9,30  | +1,4% |
| efeitos_periodicos     | 27,84 | 27,19 | −2,3% |
| crafting_ciclo         | 16,32 | 16,13 | −1,2% |

Faixa −2,3% a +2,8%. Nenhum cenário passou de 5%.

Oráculo de comportamento: `node tools/compare-runtime-behavior.mjs tools/ref/pre-14.1.cjs tools/ref/post-14.1.cjs docs/benchmarks/behavior-14.1.json` → 6 cenários, zero diferença.

## Runtime JavaScript

`BENCH141=1 npx vitest run apps/game/src/balance/bench141.test.ts` → [`bench-14.1.json`](benchmarks/bench-14.1.json). Tempo de parede de uma `Session` completa (preparo, execução e motor), após aquecimento. Os programas Python e JavaScript de cada linha fazem trabalho parecido, não idêntico; ticks e milissegundos não são índice de superioridade.

| Cenário                                              | JS ms               | JS ticks | Python ms                  | Python ticks |
| ---------------------------------------------------- | ------------------- | -------- | -------------------------- | ------------ |
| CPU (20.000 iterações)                               | 67,9                | 70.002   | 36,6                       | 100.003      |
| Funções (5.000 chamadas)                             | 34,5                | 18.753   | 15,0                       | 30.004       |
| Recursão (`fib(16)`)                                 | 52,2                | 9.579    | 21,2                       | 20.755       |
| Closures (5.000 chamadas)                            | 55,6                | 10.272   | —                          | —            |
| Arrays (900 itens + `sort` com comparador)           | 102,7               | 13.587   | 4,9 (`sorted` já ordenado) | 10.806       |
| Objetos (900 chaves)                                 | 17,1                | 4.279    | —                          | —            |
| Map e Set (900 inserções)                            | 16,7                | 4.504    | 13,0                       | 4.506        |
| Callbacks (`map`/`filter`/`reduce`, 13.500 chamadas) | 146,1               | 18.104   | —                          | —            |
| Slime, 200.000 ticks                                 | 21,9                | 200.000  | 12,7                       | 200.000      |
| Preparo do explorador de criptas (5.374 caracteres)  | 1,35 ms por preparo |          |                            |              |

A VM JavaScript é 1,3× a 2,5× mais lenta em parede que o interpretador Python nos casos comparáveis. Callbacks custam cerca de 10 µs cada. Não afeta resultados, só velocidade de simulação.

## Contratos e Gênesis

| Execução                            | Resultado | Arquivo                                                                   |
| ----------------------------------- | --------- | ------------------------------------------------------------------------- |
| 50 contratos JS + Torre 1–30        | 51/51     | `education/javascript.test.ts`                                            |
| Gênesis JS, 4 modos × seeds 7/11/13 | 12/12     | [`genesis-js-dev-seeds.txt`](benchmarks/genesis-js-dev-seeds.txt)         |
| Gênesis JS Absoluto, seeds 101–110  | 10/10     | [`genesis-js-absolute-eval.txt`](benchmarks/genesis-js-absolute-eval.txt) |

## Testes

| Suíte                            | Resultado                               | Arquivo                                                       |
| -------------------------------- | --------------------------------------- | ------------------------------------------------------------- |
| Vitest completo                  | 1.259 aprovados, 30 ignorados, 0 falhas | [`vitest-14.1.txt`](benchmarks/vitest-14.1.txt)               |
| CPython 3.14.3                   | 59/59                                   | idem                                                          |
| Node 24.13.1 diferencial         | 23 programas + 12 isolamentos           | idem                                                          |
| Playwright, 1 worker, 0 retries  | 85 aprovados, 7 ignorados, 4,6 min      | [`playwright-14.1-w1.txt`](benchmarks/playwright-14.1-w1.txt) |
| Playwright, 4 workers, 0 retries | 85 aprovados, 7 ignorados, 1,5 min      | [`playwright-14.1-w4.txt`](benchmarks/playwright-14.1-w4.txt) |

## Bundle

| Versão         | `index-*.js` | gzip        |
| -------------- | ------------ | ----------- |
| 14.0           | 6.706,84 kB  | 1.819,55 kB |
| 14.1           | 6.881,99 kB  | 1.873,48 kB |
| 14.1 concluída | 6.937,54 kB  | 1.887,80 kB |

+175,2 kB (+2,6%), +53,9 kB gzip: Acorn, VM JavaScript, referências e páginas do grimório. Monaco continua sendo a maior parte. Build: [`build-14.1.txt`](benchmarks/build-14.1.txt). A conclusão soma +55,6 kB (+0,8%), vindos das 118 páginas JS de gameplay ([`build-14.1c.txt`](benchmarks/build-14.1c.txt)).

## Conclusão da 14.1

### Regressão Python (A/B `pre-14.1c` × `post-14.1c`, intercalado, 4 rodadas, máquina ociosa)

`node tools/ab-compare.mjs tools/ref/pre-14.1c.cjs tools/ref/post-14.1c.cjs 4 docs/benchmarks/ab-14.1c.json 5 300` → [`ab-14.1c.json`](benchmarks/ab-14.1c.json). Variação por cenário de −2,4% a +2,6%. Nenhum cenário passou de 5%.

| Cenário                | pré (ms) | pós (ms) | Δ     |
| ---------------------- | -------- | -------- | ----- |
| cpu_loop_1x1           | 6,17     | 6,03     | −2,4% |
| slime_1x1              | 31,37    | 31,90    | +1,7% |
| patrol_3x3             | 11,41    | 11,47    | +0,6% |
| patrol_8x8             | 8,61     | 8,65     | +0,4% |
| collections_8x8        | 2,09     | 2,14     | +2,3% |
| economia_agua_1x1      | 47,52    | 47,53    | 0%    |
| economia_energia_3x3   | 15,56    | 15,80    | +1,6% |
| economia_criaturas_2x2 | 6,19     | 6,17     | −0,3% |
| treino_slime           | 16,04    | 16,10    | +0,4% |
| habilidades_treino     | 9,46     | 9,62     | +1,7% |
| efeitos_periodicos     | 28,05    | 28,77    | +2,6% |
| crafting_ciclo         | 16,97    | 16,94    | −0,1% |

Oráculo de comportamento (`behavior-14.1c.json`): o mundo, os ticks e as recompensas são iguais nos 6 cenários. Só o cenário `coleta` difere, e só no campo `stats.killedAt`, por causa da correção descrita abaixo.

### Correção de desempenho: `RunStats.killedAt`

A guilda JS prolongada ficava mais lenta a cada janela (926 → 1.189 ms) com produção constante, e a guilda Python também (269 → 562 ms). O perfil de CPU apontou os objetivos `patrol3` e `chessboard`. Eles varrem `RunStats.killedAt` a cada checagem, e a lista ganhava uma entrada por abate, sem limite. O problema existia antes da 14.1.

A correção fica em `hostApi.ts`: depois de 5 entradas, só células novas entram na lista. Os dois objetivos só leem "pelo menos 5" e células distintas, então o resultado é o mesmo. Depois da correção, o tempo por janela ficou estável: Python em ~210 ms e JS em ~405 ms por 50.000 ticks na guilda de teste. O teste prolongado ficou entre 791 e 911 ms por janela.

### Guilda JS prolongada

`PROLONGED_JS=1 PROLONGED_JS_OUT=... guildJavaScript.prolonged.test.ts` → [`guild-js-prolonged-14.1.json`](benchmarks/guild-js-prolonged-14.1.json).

- Configuração: 32 agentes JS (líder, produtores, coletores e mensageiros) sobre a campanha legítima da 09, 600.000 ticks em janelas de 50.000.
- Resultado: 0 erros, 2.600 tarefas feitas e 61.885 mensagens entregues. A geleia por janela ficou entre 298 e 317.
- Recursos presos depois de `stopAll`: nenhuma trava, reserva, célula ou tarefa.
- Tempo por janela, depois da correção: 791–911 ms.

### Gênesis JS

| Execução                                 | Resultado | Arquivo                                                                   |
| ---------------------------------------- | --------- | ------------------------------------------------------------------------- |
| 5 modos (com Aprendiz) × seeds 7, 11, 13 | 15/15     | [`genesis-js-14.1-dev.txt`](benchmarks/genesis-js-14.1-dev.txt)           |
| Absoluto, seeds 101–110                  | 10/10     | [`genesis-js-14.1-absolute.txt`](benchmarks/genesis-js-14.1-absolute.txt) |

As 22 aprovações avançadas da 14.1 (Especialista, Mestre, Absoluto e Resistência nas seeds 7, 11 e 13, mais Absoluto 101–110) foram repetidas, agora com o Aprendiz incluído. Nenhuma teve intervenção manual. As janelas de 30 minutos do Absoluto e de 60 minutos da Resistência não mudaram.

### Perfil da VM JavaScript

`bench141` foi repetido com a máquina ociosa e regravou `bench-14.1.json`. O JS ficou entre −11% e +7% da tabela acima, e o Python entre −16% e −2%. A razão JS/Python nos casos comparáveis ficou entre 1,3× e 2,3×. O custo dominante continua sendo a chamada de callback (cerca de 10 µs): `sort` com comparador em 900 itens leva 103 ms, contra 4,8 ms do `sorted` Python sobre lista já ordenada. Nenhuma otimização da VM foi feita nesta conclusão. Reduzir o custo do callback mexe no gerador de quadros do interpretador e não é uma mudança pequena. Isso não altera resultados, só a velocidade de simulação.

### Outros

- Test262: 250 casos, 107 aprovados, 51 reprovados e 92 excluídos (`javascript-conformance.md`).
- Determinismo JS: 17 cenários × 6 variantes iguais ([`determinism-js-14.1.json`](benchmarks/determinism-js-14.1.json)).
- Chefes, Abismo, Arena e Rush: `balance-14.1.md`.
- Jornada JS: [`journey-js-14.1.json`](benchmarks/journey-js-14.1.json).

## Não medido

Memória real do processo, latência de pausa na interface, tempo de carregamento no navegador e teste prolongado de horas com 32 agentes JavaScript (a conclusão mediu 600.000 ticks, não horas). O Absoluto e a Resistência rodam 32 agentes por 1,1 a 1,4 milhão de ticks sem estouro de memória lógica.

## Estabilização

| Verificação           | Resultado                                                                                                       | Evidência                                                                                                                                                                                                                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vitest completo       | 1.576 aprovados, 35 ignorados, zero falhas. 87 arquivos aprovados. Os 59 casos CPython rodaram com 3.14.3.      | [Vitest](benchmarks/vitest-14.1-stabilization.txt)                                                                                                                                                                                                                                              |
| Playwright, 1 worker  | 88 aprovados, 7 ignorados, zero retries, 4,6 min. Bloqueio externo nos 24 specs.                                | [Execução serial](benchmarks/playwright-14.1-stabilization-final-w1.txt)                                                                                                                                                                                                                        |
| Playwright, 4 workers | 88 aprovados, 7 ignorados, zero retries, 1,3 min. Mesma política de rede.                                       | [Execução paralela](benchmarks/playwright-14.1-stabilization-final-w4.txt)                                                                                                                                                                                                                      |
| Determinismo e Python | 17 cenários JS × 6 variantes. Seis estados canônicos do Python iguais após projeção de `killedAt`.              | [Matriz](benchmarks/determinism-js-14.1-stabilization.json) · [Oráculo](benchmarks/behavior-14.1-stabilization.json)                                                                                                                                                                            |
| Build                 | Chunk principal de 6.939,16 kB, 1.888,38 kB gzip. Anterior 6.937,54 kB. ESLint, typecheck e Prettier aprovados. | [Build](benchmarks/build-14.1-stabilization.txt) · [Prettier](benchmarks/prettier-14.1-stabilization.txt)                                                                                                                                                                                       |
| Gênesis JS            | Cinco modalidades, 15 aprovações em seeds 7, 11, 13. Absoluto independente 10/10, repetido na semântica final.  | [Nove execuções](benchmarks/genesis-14.1-stabilization-dev-core.txt) · [Seis execuções](benchmarks/genesis-14.1-stabilization-dev-advanced.txt) · [101–105](benchmarks/genesis-14.1-stabilization-absolute-101-105.txt) · [106–110](benchmarks/genesis-14.1-stabilization-absolute-106-110.txt) |

O teste negativo em `offline.spec.ts` aguarda `requestfailed` para `https://offline-check.invalid/probe`, exige o código `ERR_BLOCKED_BY_CLIENT` e confere o registro do método e URL. A fixture anexa tentativas bloqueadas ao teste que as provocou. Os cenários de campanha, Monaco, Workers, assets, Laboratório e replay passaram sob a mesma fixture. Uma execução serial intermediária coincidiu com a reconstrução de `dist` e teve três navegações HTTP interrompidas. As duas execuções finais usaram um build fixo.

### Guilda por 600.000 ticks

32 agentes com JavaScript, 12 janelas de 50.000 ticks e zero erros. Cada janela produziu 298–317 unidades de gelatina. Na sessão de maior contagem, `killedAt` permaneceu em cinco entradas. Houve 128 registros de tarefas, 0–1 tarefa pendente, 30–32 mensagens e um registro de reserva. Ao parar, nenhum lock, tarefa reivindicada, reserva ativa ou célula reservada permaneceu. O teste consome as remessas de eventos a cada janela como a interface consome continuamente. O heap após coleta explícita ficou entre 30,70 e 30,84 MB e o avanço medido entre 838 e 1.032 ms por janela. O teste unitário de cancelamento confirma a remoção de frames, bindings e closures de callbacks suspensos. [Guilda](benchmarks/guild-js-prolonged-14.1-stabilization.json)

### Callback, medição direcionada

Com o mesmo programa de `map`, `filter` e `reduce`, quatro lotes alternados por bundle e duas repetições de aquecimento por lote, as medianas foram 225,72 ms antes e 224,58 ms depois (−0,50%). Os dois executaram 18.104 ticks computacionais, sem chamadas de gameplay. O valor histórico aproximado de 10 µs por callback permanece registrado como referência do perfil. A medição é de tempo real e não altera ticks de reação. [A/B de callbacks](benchmarks/callback-ab-14.1-stabilization.json)
