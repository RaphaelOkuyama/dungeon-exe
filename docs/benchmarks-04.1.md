# Benchmarks 04.1

Todos os números abaixo foram medidos nesta máquina (Node v24.13.1, Windows 11, 16 CPUs). Nada vem de outras sessões, exceto onde marcado.

## Método

- **Executável independente** (`apps/game/src/bench/standalone.ts`, empacotado por `tools/bench-ab.mjs`): Session real, interpretador completo, sem Worker nem Phaser.
- **A/B intercalado** (`tools/ab-compare.mjs`): referência preservada (`tools/ref/pre-04.1.cjs`, código imediatamente anterior à 04.1) e versão final alternadas em 3 rodadas, cada uma com aquecimento + 7 repetições. Reprodução: `node tools/bench-ab.mjs tools/ref/novo.cjs && node tools/ab-compare.mjs tools/ref/pre-04.1.cjs tools/ref/novo.cjs 3`.
- **Harness vitest** (`BENCH=<rótulo> npx vitest run apps/game/src/balance/bench`): números absolutos menores (worker do vitest); só comparáveis dentro do mesmo harness.
- Custos de ação **não** foram alterados. Os ticks/s sobem porque ticks ociosos são saltados, não porque as ações ficaram mais baratas.

## Resultado headless (A/B intercalado, mediana, ticks/s em milhões)

| Cenário                | Antes | Depois | Variação |
| ---------------------- | ----- | ------ | -------- |
| cpu_loop_1x1           | 2,32  | 4,81   | +107,6%  |
| slime_1x1              | 20,31 | 27,78  | +36,8%   |
| patrol_3x3             | 6,83  | 9,26   | +35,6%   |
| patrol_8x8             | 3,30  | 6,90   | +108,8%  |
| collections_8x8        | 1,34  | 1,68   | +25,6%   |
| economia_agua_1x1      | 27,59 | 39,62  | +43,6%   |
| economia_energia_3x3   | 8,61  | 12,13  | +41,0%   |
| economia_criaturas_2x2 | 3,99  | 4,23   | +6,0%    |

Instruções/s, mín., máx. e dispersão por rodada: `docs/benchmarks/ab-final-04.1.json`. Harness vitest: `docs/benchmarks/final-04.1.json` (antes: `pre-04.1.json`) com ticks/s, min/max, CV, instruções/s, tempo real e variação de heap.

**cpu_loop**: o programa não espera; o ganho vem de `execStmt`/`checkObjectives` mais baratos (objetivos só avaliados quando algo mudou), não de salto de ticks. Em medidas intermediárias esse cenário chegou a regredir 5,6% quando o salto era tentado em esperas minúsculas; limite mínimo de 3 ticks de espera corrigiu.

## Meta de 80% do slime_1x1 da implementação 02

A referência da 02 (31,1 M ticks/s) veio do bench antigo do vitest, com execuções de 0,4 s, outro estado da máquina e menos tecnologias; **não é comparável** com os números atuais. No mesmo harness vitest o slime_1x1 mede 14,7 M (antes) → ver `final-04.1.json` (depois). No executável independente o slime_1x1 está em 27,8 M, 89% de 31,1 M, mas essa comparação cruza harnesses e deve ser lida só como indício. Gargalo residual: interpretador (~25% do tempo), `World.tick` (~17%) e laço de `advance` (~17%).

## Interface (Chromium, 16x, arena 8×8, 5 pausas)

|                             | impl04   | 04.1     |
| --------------------------- | -------- | -------- |
| ticks/s exibidos            | 1601     | 1599     |
| latência de pausa (min–máx) | 52–65 ms | 52–73 ms |
| tarefas longas > 50 ms      | 0        | 0        |

A interface é limitada pela velocidade 16x (1600 ticks/s simulados): o ganho de motor não aparece aqui, e a latência de pausa está dentro do ruído. Arquivos: `ui-final-impl04.json`, `ui-final-04.1.json`.

## Perfil (CPU profile, slime_1x1 standalone, antes das otimizações)

`tick` 17–19% · laço de `advance` 17% · interpretador ~25% · `collectEvents`+`describe`+`emit` 6–7% · `checkObjectives` 3% (slime) a 6–8% (cpu_loop) · `deposit`+`record` 5% · GC 2–4%. A hipótese inicial de ~20% em objetivos **não** se confirmou.

## Avaliações de objetivos evitadas (200 000 ticks por cenário)

Contagem em `docs/benchmarks/obj-evals-04.1.txt` (`avaliações` = passadas completas; `puladas` = chamadas que encontraram o estado limpo). Ex.: cpu_loop 1 001 avaliações contra 132 333 puladas.

## Otimizações

Feitas: (1) `World.skipIdle`, salto de ticks sem evento (respawn, materialização, decaimento de bênção, água passiva); (2) objetivos incrementais com flag `objDirty`, lista de pendentes em cache e `balanced_economy` sem alocação; (3) intervalo da fonte em cache; (4) texto do console só para as últimas 200 linhas de cada lote (erros e objetivos sempre formatados).
Descartadas: reescrever o interpretador (fora de escopo); cache de `describe` (ganho desprezível após o corte do item 4); chamar `skipIdle` em esperas < 3 ticks (regressão medida).
