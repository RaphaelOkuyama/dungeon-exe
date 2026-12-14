# Conclusão da implementação 14.1 — JavaScript

Este documento fecha a 14.1. Ele lista o que estava pendente em `report-14.1.md` (item 78), a evidência de cada entrega e as limitações aceitas. A implementação 14.2 (Java) não foi iniciada. Não houve commit nem push.

## Pendências da 14.1 e estado final

| Pendência                                    | Estado                        | Evidência                                                                                                                                          |
| -------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remover `instanceof PyTuple` do juiz         | Feito                         | `education/judgeCases.ts` (`sentBy` sobre `boundary()`), `education/returnedValue.ts`, `returnedValue.test.ts`                                     |
| Contrato neutro de comparação                | Feito                         | `returnedValue.ts`: número/float por valor, -0 = 0, `NaN` nunca, lista ordenada sem tupla, mapa por chaves; `===` não mudou                        |
| Auditoria de dependências de tipos Python    | Feito                         | Tipos Python só em adaptadores de host e no runtime Python. O JS converte por `boundary`/`python`. Ver `java-readiness.md`                         |
| Divergência 50/51 contratos                  | Resolvida                     | O catálogo tem 50. "51" (14.0) contava a cadeia renovável duas vezes. Nenhum contrato artificial foi criado.                                       |
| Auditoria das 339 operações por família      | Feito                         | `runtime/operationMatrix.test.ts`: 12 famílias Python × JS, mesmas chamadas, respostas, erros e mundo                                              |
| Páginas JS das 118 tecnologias restantes     | Feito                         | `lessonsJavaScriptGameplay.ts`; `lessons.javascript.test.ts`: 141/141, sem marcadores Python, exemplos com `closureOf`                             |
| Textos compartilhados com instruções Python  | Feito                         | `what` sobrescrito onde citava Python; enunciado de frequência de runas neutro; `multilingual-education.md`                                        |
| Estratégias JS: Imperador e Hidra            | Feito                         | `balance/javascriptBosses.ts`; 4 famílias × 10 sementes, 10/10 em JS (`bosses-14.1.json`)                                                          |
| Revalidar Rei e Minotauro                    | Feito, com resultado negativo | Rei: defensiva, magia e híbrida 10/10; **corpo a corpo 0/10 em JS** (10/10 em Python). Minotauro: labirinto da jornada JS e matriz de determinismo |
| Abismo JS                                    | Feito, abaixo do Python       | 3/10 no alvo, 0 derrotas, 7 abandonos nas duas dificuldades. O Python C chega a 7–8/10 no alvo (`balance-14.1.md`)                                 |
| Boss Rush e Arena JS (solo e equipe)         | Feito                         | 6 modos solo e 2 em equipe, 10 sementes, lado a lado com o Python (`arena-14.1-*.jsonl`)                                                           |
| Jornada JS de 25 etapas até o New Game+      | Feito                         | `session.journeyJavaScript.test.ts`: campanha nova seed 7, sem injeção, 25 etapas (`journey-js-14.1.json`)                                         |
| Minijogos com solução JS real                | Feito                         | 10/10: 9 `desafio-*` e `rocket` (circuitos), todos aprovados pelo juiz                                                                             |
| Test262                                      | Feito                         | 250 casos, rev. 022c08cb: 107 aprovados, 51 reprovados, 92 excluídos (`javascript-conformance.md`)                                                 |
| Diferencial Node ampliado                    | Feito                         | 37 programas idênticos e 22 escapes recusados (`javascript.diff.test.ts`)                                                                          |
| `finally`, limites e cancelamento sem órfãos | Feito                         | `javascriptCleanup.test.ts`: parada, limite capturado por `try/finally` e fim normal                                                               |
| Matriz de determinismo JS                    | Feito                         | 17 cenários × 6 variantes idênticos (`javascript-determinism.md`)                                                                                  |
| Guilda JS prolongada (32 agentes)            | Feito                         | 600.000 ticks sem erros; produção estável por janela (`guild-js-prolonged-14.1.json`)                                                              |
| Gênesis JS: 5 modos e Absoluto 101–110       | Feito                         | 15/15 (seeds 7, 11, 13) e 10/10, sem intervenção manual (`genesis-js-14.1-*.txt`)                                                                  |
| E2E e capturas                               | Feito                         | `tests/e2e/javascript141.spec.ts`; capturas `docs/screenshots/14.1-fixture-*`                                                                      |

## Limitações aceitas

- **Corpo a corpo contra o Rei dos Slimes em JS (0/10).** As decisões são as mesmas do Python. O resultado muda porque o modelo de custo põe cada decisão em outro tick. Igualar exigiria bônus ou outro modelo de custo, e o pedido proíbe os dois. Outras três famílias vencem o Rei.
- **Abismo JS abandona mais andares que o Python** (3/10 contra 7–8/10 no alvo). O explorador JS não tem a regra de portões, os espelhos por enumeração nem o duelo com o Minotauro da estratégia D. Não morre nas 20 execuções. Portar a estratégia D fica como trabalho futuro.
- **Mestre solo:** Boss Rush resistência e mestre perdem nos dois runtimes, como já registrado na 13. A Arena Mestre solo vence em JS e perde em Python, pela mesma defasagem temporal. Nada foi ajustado.
- **Test262:** a amostra não prova conformidade integral. As 51 reprovações vêm de lacunas de biblioteca documentadas (`Math.*` fora da lista, `Number.*` constantes) e da conversão `valueOf`, que a VM não executa por desenho.
- **Host em modelo Python:** o JS passa por `boundary`/`python` em cada chamada. Não é bloqueio, só custo de conversão.
- **Capturas:** as capturas novas usam saves preparados (fixtures) e levam `fixture` no nome. A prova de progressão é a jornada em Vitest, não as capturas.

## Validação final

| Verificação                       | Resultado                                                                 |
| --------------------------------- | ------------------------------------------------------------------------- |
| Vitest                            | 1.559 aprovados, 34 ignorados, 0 falhas (`benchmarks/vitest-14.1c.txt`)   |
| Playwright, 1 worker, 0 retries   | 87 aprovados, 7 ignorados, 4,7 min (`benchmarks/playwright-14.1c-w1.txt`) |
| Playwright, 4 workers, 0 retries  | 87 aprovados, 7 ignorados, 1,5 min (`benchmarks/playwright-14.1c-w4.txt`) |
| Lint, typecheck, Prettier e build | aprovados; bundle de 6.937,54 kB (+0,8%)                                  |
| A/B Python                        | −2,4% a +2,6%                                                             |
| Oráculo Python                    | só `stats.killedAt` difere (correção intencional)                         |

Correção de desempenho fora do JS: `RunStats.killedAt` crescia a cada abate, e os objetivos de patrulha e xadrez varriam a lista inteira a cada checagem. Guildas longas ficavam mais lentas a cada janela, tanto em Python quanto em JS. A lista agora para de repetir células depois de 5 entradas. Os objetivos continuam com o mesmo resultado (`benchmarks-14.1.md`).

## Estado após a estabilização

- **Conformidade.** `javascript-2` corrige escopos de laço, consumo de iteradores, validação de callbacks, identidade e receptor de funções nativas. A mesma amostra Test262 agora tem 110 aprovações, 48 falhas documentadas e 92 exclusões. [Auditoria dos 51 casos históricos](test262-audit-14.1.md)
- **Combate.** Tática física JS vence 10/10 nas seeds de comparação e 10/10 nas independentes. A referência histórica literal fica no traço temporal. Imperador e Hidra mantêm quatro famílias aprovadas. [Resultados](balance-14.1.md)
- **Abismo.** Estratégia D em JavaScript completa e verificada. Resultados independentes ainda favorecem Python. As diferenças de decisão e de tempo entram no trabalho da 14.8. [Dívida de balanceamento](cross-language-balance-debt.md)
- **Segurança.** A fixture Playwright bloqueia HTTP externo e WebSocket em todos os specs. O cancelamento encerra geradores, frames e closures sem executar `catch` ou `finally` do jogador. A projeção de `killedAt` tem teto global de 14 entradas por sessão. [Relatório da estabilização](report-14.1.md#estabilização-da-141)
- **Arquitetura.** O juiz compara valores de fronteira, 50 contratos permanecem no catálogo, e são 141 tecnologias com exemplos JavaScript executáveis. O adaptador legado de gameplay continua encapsulado. [Prontidão para Java](java-readiness.md)
