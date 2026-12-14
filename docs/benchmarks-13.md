# Benchmarks — implementação 13

As medições rodaram em 2026-12-11, no Windows 11, com Node.js v24.13.1 e a máquina ociosa, sem suíte pesada em paralelo. A medição iniciada durante a auditoria foi descartada porque disputava CPU com o Abismo.

## A/B do motor (pré-13 × pós-13)

- Referência: `tools/ref/pre-13.cjs`, o bundle do motor antes da 13.
- Novo: `tools/ref/post-13.cjs`, regenerado depois das correções de `sequenceLocked` e `flushDeferred`.
- Comando: `node tools/ab-compare.mjs tools/ref/pre-13.cjs tools/ref/post-13.cjs 4 docs/benchmarks/ab-13.json`.
- Protocolo: 4 rodadas intercaladas (ABBA). Cada processo faz aquecimento, 7 repetições e janelas de 600 ms. O resultado é a mediana; a dispersão é o mínimo–máximo das amostras.

| Cenário                | pré-13 (M ticks/s) | pós-13 (M ticks/s) | Variação | Faixa pré-13 | Faixa pós-13 |
| ---------------------- | ------------------ | ------------------ | -------- | ------------ | ------------ |
| cpu_loop_1x1           | 6,31               | 6,17               | −2,2%    | 4,86–6,56    | 5,48–6,56    |
| slime_1x1              | 33,64              | 31,56              | −6,2%    | 23,95–34,46  | 27,11–32,87  |
| patrol_3x3             | 12,02              | 11,52              | −4,1%    | 8,84–12,22   | 9,41–11,85   |
| patrol_8x8             | 8,93               | 8,75               | −2,0%    | 7,08–8,99    | 6,12–8,89    |
| collections_8x8        | 2,15               | 2,10               | −2,3%    | 1,69–2,19    | 1,57–2,16    |
| economia_agua_1x1      | 49,10              | 48,02              | −2,2%    | 47,16–50,72  | 33,04–48,81  |
| economia_energia_3x3   | 16,10              | 15,71              | −2,4%    | 15,21–16,34  | 12,54–16,02  |
| economia_criaturas_2x2 | 5,21               | 5,08               | −2,5%    | 4,79–5,34    | 4,50–5,18    |
| treino_slime           | 16,73              | 16,09              | −3,8%    | 16,27–17,05  | 15,36–16,71  |
| habilidades_treino     | 9,90               | 9,59               | −3,2%    | 9,49–10,14   | 8,33–9,74    |
| efeitos_periodicos     | 29,06              | 28,36              | −2,4%    | 28,14–29,70  | 27,41–28,86  |
| crafting_ciclo         | 17,59              | 17,21              | −2,2%    | 16,56–17,90  | 16,49–17,43  |

**Investigação de `slime_1x1` (−6,2%, acima de 5%):**

- As faixas se sobrepõem quase por inteiro.
- Foi repetido isoladamente em 6 pares intercalados (`slime_1x1 7 600`):
  - pré-13: 33,52–34,25M, mediana ≈ 33,8M;
  - pós-13: 32,60–33,95M, mediana ≈ 33,1M;
  - diferença: −2,1%.
- O −6,2% era ruído de uma rodada.
- O custo restante, de 2–4% em todos os cenários, vem das verificações de endgame no laço do mundo: estado opcional `endgame`, modificadores do Abismo em `act` e eventos.

## Modos novos (sem equivalente na pré-13)

Não há percentual contra a pré-13 porque esses modos não existem lá. Os valores são tempo de parede de um `vitest run` focado, menos a inicialização do Vitest vazio (≈ 2,2 s, medida com a suíte de arena sem variáveis de ambiente).

| Medida           | Execução                                        | Trabalho simulado                               | Tempo de parede líquido       |
| ---------------- | ----------------------------------------------- | ----------------------------------------------- | ----------------------------- |
| Abismo           | Estratégia E, v2, seeds 1–3, clássica 8 andares | 1.468.932 ticks                                 | ≈ 3,4 s                       |
| Boss Rush        | MA resistência, seeds 1–3                       | 3 × 7.538 ticks                                 | < 0,1 s (abaixo da resolução) |
| Arena            | MA clássica, seeds 1–3                          | 3 × 950 ticks                                   | < 0,1 s (abaixo da resolução) |
| Eventos          | `endgame.rules.test.ts` (12 testes)             | regras, eventos e relíquias                     | < 0,1 s (abaixo da resolução) |
| Gênesis Absoluto | seed 101                                        | 1.080.818 ticks, 838.674 instruções, 32 agentes | ≈ 5,6 s                       |

## Testes prolongados

| Execução                   | Ticks                                      |
| -------------------------- | ------------------------------------------ |
| Gênesis Absoluto, 10 seeds | 1,06–1,09M cada                            |
| Janela de sustentabilidade | 180.000 (Absoluto) e 360.000 (Resistência) |
| Jornada 13                 | ≈ 1,27M                                    |
| Abismo, avaliação          | 80 tentativas, até 650.672 ticks cada      |

A janela isolada de 3.600.000 ticks não foi executada.

## Suítes

| Suíte                                                               | Resultado                                                                         |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Vitest completo (com diferencial CPython; Python 3.14.3 disponível) | 75 arquivos aprovados, 15 ignorados; 1.112 testes aprovados, 25 ignorados; 33,7 s |
| Baseline pré-13                                                     | 1.040 aprovados, 22 ignorados                                                     |
| `pnpm lint` (ESLint + Prettier)                                     | limpo                                                                             |
| `pnpm typecheck`                                                    | limpo                                                                             |
| `pnpm build`                                                        | concluído (15,3 s); só o aviso de tamanho de bloco, já existente                  |
| Playwright, 1 worker, 0 retries                                     | 79 aprovados, 7 ignorados, 4,3 min                                                |
| Playwright, 4 workers, 0 retries                                    | 79 aprovados, 7 ignorados, 1,5 min                                                |

O Playwright bloqueia toda requisição fora de `localhost`/`127.0.0.1`/`blob:`/`data:` no spec do endgame. Os 7 ignorados são galerias e capturas condicionadas por variável de ambiente, mais a medição de latência `perf.spec`. O 79º teste é o de capturas da validação final (Arena Mestre, Legado, Gênesis).
