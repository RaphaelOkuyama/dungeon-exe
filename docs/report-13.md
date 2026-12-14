# Relatório final — implementação 13/15

Este relatório segue a lista de itens da implementação 13. Todos os números vêm de execuções registradas em `docs/benchmarks/` ou de comandos citados. A matriz de conclusão está em `completion-13.md`.

## 1. Estado dos incrementos A–H

| Incremento                  | Estado                                                          |
| --------------------------- | --------------------------------------------------------------- |
| A. Auditoria e baseline     | Entregue (`pre-13.cjs`, `pre-13.json`, `pre-13-vitest.txt`)     |
| B. Abismo                   | Entregue: 12 modificadores, 6 elites, extração, estratégias A–E |
| C. Rush e Arena             | Entregue. Modos Mestre comprovados em equipe de 4               |
| D. Eventos, relíquias, NG+  | Entregue: 8 eventos, 8 relíquias, 6 regras                      |
| E. Sandbox e contratos      | Entregue: editor espacial, 11 contratos                         |
| F. Gênesis                  | Entregue: cinco modalidades aprovadas                           |
| G. Techs, lições, objetivos | Entregue: 5 techs, 5 lições, 9 objetivos, 41 conquistas         |
| H. Validação e documentos   | Entregue nesta rodada (itens 47–60)                             |

## 2. Auditoria da implementação 12

A baseline Vitest antes da 13 era 1.040 aprovados e 22 ignorados (`docs/benchmarks/pre-13-vitest.txt`). Nenhum teste da 12 foi removido. Dois testes iteravam todos os encontros, inclusive os `arcane_*`, que só entram pelo Portal; eles passaram a filtrar `endgameOnly`.

## 3. Baseline

- `tools/ref/pre-13.cjs` é o bundle executável do motor antes da 13.
- `docs/benchmarks/pre-13.json` guarda os ticks por segundo de referência.
- O Playwright antes das mudanças desta rodada, com 0 retries, deu 78 aprovados e 7 ignorados tanto com 1 worker (4,3 min) quanto com 4 workers (1,5 min).

## 4. Encerramento da campanha

O "Portal das Três Marcas" exige o Rei dos Slimes, o Imperador Esqueleto, a Hidra Ancestral e uma expedição concluída. A Torre não é exigida. A campanha continua jogável depois do Portal (`endgame.ts`, `campaignRequirements`/`conclude`).

## 5. Requisitos de endgame

O Portal libera o Abismo, o Rush, a Arena, os eventos, as relíquias e o Legado. As techs `abyss_portal`, `endgame_combat` e `dynamic_events` (categoria `endgame`) liberam as APIs correspondentes.

## 6. Arquitetura

`EndgameSystem` fica dentro do `World` e reusa `DungeonSystem` e `EncounterSystem`. O save é o v14. Detalhes em `ARCHITECTURE.md` (seção "Implementação 13") e `endgame-13.md`.

## 7. Abismo

A recompensa fica pendente até a extração e se perde na derrota. Há checkpoint com recuperação a cada andar, e os mapas são persistidos. As estratégias A–E e os resultados estão no item 47.

## 8. Geração procedural

Cada andar é gerado por `generateValid` com o bioma e o nível do andar. Foram gerados 3.000 andares de 1.000 seeds, com 100% validados (`abyss.test.ts`).

## 9. Profundidade

A profundidade vai até 1.000.000. O nível do andar é o próprio andar na clássica, andar + 3 na resistência e andar + 8 na mestre.

## 10. Modificadores

São 12 em `ABYSS_MODIFIERS`, cada um com nível mínimo, pré-requisito, exclusões e bioma. A compatibilidade foi conferida em 9.600 andares, e os 12 aparecem.

## 11. Criaturas de elite

São 6 elites (`elite_*`) e 6 encontros `abyss_*`. Elas aparecem com nível ≥ 11 em andares múltiplos de 5, e a vitória paga pendente +20. `endgame.combat.test.ts` abre e termina cada uma.

## 12. Extração

`extract()` só funciona no checkpoint e credita o pendente. A estratégia E decide descer ou parar pela vida e pelos suprimentos. A extração conservadora, antes do alvo, não ocorreu em nenhuma amostra (item 47).

## 13. Boss Rush

O Rush reúne os três chefes em três dificuldades. Os suprimentos são compartilhados (9/5/3), e só a clássica recupera parte da vida e da mana. **Correção desta rodada:** `rest()` e `craft()` ficam bloqueados durante a sequência. Antes, o descanso no checkpoint restaurava tudo de graça.

## 14. Arena

A Arena tem 4 encontros `arcane_*` exclusivos. O limite de equipe é 1, 2 ou 4, conforme a dificuldade.

## 15. Adversários locais

A IA é definida por dados (`monsters.ts`), com telégrafos e desempate por id. As estratégias leem só sensores públicos.

## 16. Combate coordenado

Os aliados entram com `join_ally_encounter`. **Correção desta rodada:** uma etapa vencida pelo golpe de um aliado agora fecha no Portal do líder (`flushDeferred`). Antes, a tentativa ficava presa em `active`. Coberto em `endgame.combat.test.ts` (equipe de 4 na Arena Mestre).

## 17. Eventos dinâmicos

São 8 eventos opcionais, desligados por padrão, que seguem o relógio da campanha. Os efeitos são multiplicadores sobre sistemas existentes (`endgame.rules.test.ts`).

## 18. New Game+

Há 6 regras. Regras desconhecidas são recusadas e repetições são descartadas. O NG+ usa slot, id e seed novos. O conhecimento volta a `attack`, e não há transferência econômica. A origem (nome, seed e regras) fica registrada. Nenhuma combinação de regras foi declarada incompatível.

## 19. Isolamento de campanhas

O NG+ é um save novo e independente. A jornada 13 confere que o mundo de origem fica idêntico e que os dois saves passam por `parseSave` e retomam em `Session`s separadas. O Sandbox, o Gênesis e o Laboratório usam mundos experimentais.

## 20. Relíquias

São 8 relíquias com compra única e elegibilidade (`endgame.rules.test.ts`). Na jornada, uma relíquia foi comprada e a segunda compra foi recusada.

## 21. Conquistas

São 41, derivadas do estado (`endgameAchievements`).

## 22. Recordes

Os recordes são separados por modo e dificuldade e mostrados no histórico do painel. Um slot de NG+ começa sem recordes.

## 23. Sandbox

O Sandbox roda em `sandbox.worker.ts` com uma definição Zod. Nada passa para a campanha.

## 24. Editor de desafios

O editor espacial é clicável e fica sincronizado com o JSON. A validação é a mesma do `parseSandbox` (`endgame13.spec.ts`).

## 25. Importação e exportação

A definição é importada e exportada em JSON validado. Campos desconhecidos são rejeitados.

## 26. Contratos avançados

São 11 contratos com solução de referência aprovada pelo juiz (`judge.test.ts`).

## 27. Autossuficiência prolongada

O Gênesis Absoluto usa uma janela de 180.000 ticks e a Resistência, de 360.000. Os critérios estão no item 37.

## 28. Arquitetura Gênesis

`endgame/genesis.ts` usa um mundo experimental, `GuildSession` e a automação administrativa (`adminHost.ts`). A campanha recebe só o recibo.

## 29. Manifesto

O manifesto é Zod e declarativo: etapas run/buy/recruit/build/upgrade/stop/wait, gatilhos declarativos e scripts com hash. Ele não tem laços nem condicionais próprios.

## 30. Bootstrap

O mundo começa com `createWorldState(seed)`, com um slime e os conhecimentos iniciais.

## 31. Desbloqueios

O Gênesis desbloqueia pelo mesmo `World.buy`, com custo real. Nada vem de graça.

## 32. Ativação de scripts

`run_registered` aceita só scripts registrados no manifesto. Reiniciar o mesmo agente exige 100 ticks.

## 33. Automação administrativa

São 8 funções. Só o líder administra, e cada ação entra em `adminLog` com a origem.

## 34. Recrutamento automático

`recruit_adventurer` passa por `GuildSession.recruit`, com custo e limite.

## 35. Construção automática

As etapas build e upgrade do manifesto usam `World.base` com custo e prazo reais.

## 36. Recuperação de falhas

O manifesto interrompe um agente de propósito, e o coordenador Python o reinicia. Houve 1 falha recuperada em cada seed.

## 37. Critérios de sustentabilidade

Todos valem no último terço da janela:

- os 32 agentes executam instruções;
- energia é produzida e consumida;
- há entregas das receitas e colheitas de núcleo;
- há ≥ 1 falha recuperada;
- não há compras;
- as moedas terminam ≥ início.

**Auditoria das poções:** o operador de rações bebe por dano real do slime de treino. Na seed 7: 2.370 de dano e 65 poções, sem atacar. O consumo de poções não é aceito sozinho como prova (`genesis-13.md`).

## 38. Resultados do Gênesis

| Modalidade                                  | Seeds     | Aprovadas |
| ------------------------------------------- | --------- | --------- |
| Aprendiz                                    | 7, 11, 13 | 3/3       |
| Especialista                                | 7, 11, 13 | 3/3       |
| Mestre                                      | 7, 11, 13 | 3/3       |
| Absoluto (desenvolvimento)                  | 7, 11, 13 | 3/3       |
| Absoluto (avaliação, repetida nesta rodada) | 101–110   | 10/10     |
| Resistência (360.000 ticks + 3 regras)      | 3 seeds   | 3/3       |

Dados em `docs/benchmarks/genesis-*.jsonl`.

## 39. Intervenções manuais observadas

0 em todas as tentativas. O campo `manualInterventions` do relatório confere.

## 40. Tempo até cada marco

Absoluto, seeds 101–110:

| Marco             | Faixa de ticks      |
| ----------------- | ------------------- |
| Origem            | 2.400               |
| Automação         | 166.400             |
| Economia avançada | 529.218–533.218     |
| Guilda            | 555.218–559.218     |
| Infraestrutura    | 559.218–563.218     |
| Combate           | 667.218–685.218     |
| Exploração        | 695.218–715.218     |
| Autonomia         | 1.064.818–1.088.818 |

## 41. Novas APIs

- Abismo: `enter_abyss`, `get_abyss_depth`, `get_abyss_modifiers`, `get_abyss_objective`, `get_extraction_state`, `can_descend`, `descend`, `extract`.
- Combate de endgame: `enter_boss_rush`, `enter_arcane_arena`, `continue_endgame`, `get_endgame_stage`, `get_endgame_supplies_left`.
- Eventos: `get_active_events`, `get_event_type`, `get_event_duration`, `get_event_modifiers`, `forecast_event`.
- Administração: 8 funções (item 33).

A documentação está em `api.ts`. O resumo de `rest` agora diz que ele fica indisponível no Rush e na Arena.

## 42. Tecnologias

São 5 novas: `abyss_portal`, `endgame_combat`, `dynamic_events`, `admin_automation`, `orchestration`. O total é 140.

## 43. Lições

Há 5 lições em `lessons13.ts`, uma por tech. Cada exemplo roda só com o fecho de pré-requisitos.

## 44. Objetivos

São 9 em `ENDGAME_OBJECTIVES`. Mundos experimentais não recebem crédito. A jornada 13 credita 5: Portal, andar 5, extração, Arena e relíquia.

## 45. Progressão legítima

`session.journey13.test.ts` parte do mundo da jornada legítima da 07: campanha nova, todo o caminho em Python, nível 79. A origem fica gravada em `docs/benchmarks/journey-07-world.json`, gerado por `JOURNEY07_WORLD=... session.journey-final.test.ts`.

A jornada:

1. vence o Imperador (tick 1.265.271) e a Hidra (1.268.505);
2. conclui o Portal;
3. compra as techs com moedas ganhas;
4. extrai do Abismo com 5 andares e 109 moedas;
5. vence a Arena clássica;
6. compra a relíquia Lanterna;
7. cria o NG+ com seed 113 e as regras `scarce_resources` + `complex_expeditions`;
8. recarrega e joga os dois slots.

Relatório em `docs/benchmarks/journey-13.json`.

## 46. Estratégias de referência

- Abismo A–E: `balance/abyss13.ts`.
- Combate PD, MA e HY, mais a H da 06: `balance/arena13.ts`.
- Gênesis: `endgame/genesisRefs.ts`.

Todas são Python real interpretado e nenhuma lê estado privado.

## 47. Balanceamento

Detalhes em `balance-13.md`.

- **Abismo.**
  - A causa das derrotas era a falta de `trap_disarm`/`swift2` no conjunto de conhecimentos, não a curva.
  - Com a v2 e a estratégia E, na avaliação 101–120: 95–98% de sucesso nos níveis 1–5 (meta 85–95%) e 94–96% nos níveis 6–11 (meta 70–85%, portanto mais fácil que o desenho).
  - Não há amostras nos níveis 12–20.
  - `CONFIG` não foi alterado.
- **Combate.**
  - Rush resistência solo: MA 10/10.
  - Arena Mestre e Rush Mestre: 0/10 solo para todas as famílias; 10/10 em equipe de 4 para 3 e 4 famílias.
  - Nenhum número de chefe mudou.

## 48. Testes prolongados

- **Executado:**
  - Gênesis com até 1.088.818 ticks e 853.760 instruções por tentativa.
  - Janela de 180.000 ticks (Absoluto) e de 360.000 ticks (Resistência).
  - Jornada 13 de 1,27M ticks.
- **Não executado:** a janela isolada de 3.600.000 ticks. Uma tentativa Absoluta leva cerca de 2–3 minutos para ~1,1M ticks; 3,6M ticks com 32 agentes não coube nesta rodada.

## 49. Performance

A/B contra a pré-13 com 4 rodadas intercaladas: variação de −2,0% a −4,1% em 11 cenários. `slime_1x1` deu −6,2% na rodada, mas a repetição isolada mostrou −2,1%, então era ruído. Gênesis Absoluto: ≈ 5,6 s para 1,08M ticks. Abismo: ≈ 3,4 s para 1,47M ticks. Detalhes em `benchmarks-13.md`.

## 50. Determinismo

- O Gênesis repetido nas seeds 101–110, depois das mudanças desta rodada, reproduz exatamente os ticks finais e as entregas da execução anterior nas 10 seeds (`genesis-absolute-eval.jsonl` × `genesis-absolute-eval-final.jsonl`).
- As seeds de mapa e a escolha de modificadores são estáveis (`abyss.test.ts`).
- Não há `Math.random`/`Date.now` no motor; as regras de lint continuam valendo.
- Os encontros são praticamente determinísticos por seed: 1 a 4 resultados distintos em 10 seeds.

## 51. Segurança

- O interpretador continua sem `eval`/`new Function`.
- Os testes de manipulação do Gênesis passam: estado injetado, script inexistente, regra desconhecida e variável `coins`.
- As estratégias não leem variáveis privadas dos adversários.
- Os E2E bloqueiam requisições externas (`context.route`).

## 52. Persistência e migrações

O save v14 (`ENDGAME_SAVE_VERSION`) mantém a cadeia v1→v14. O endgame é opcional, e saves anteriores continuam válidos. A jornada faz o round-trip dos dois slots.

## 53. Testes aprovados e ignorados

Vitest completo: 75 arquivos aprovados e 15 ignorados; 1.112 testes aprovados e 25 ignorados. Os ignorados são suítes condicionadas por variável de ambiente (balanceamento, benchmarks, Gênesis longo). Playwright com 0 retries: 79 aprovados e 7 ignorados, tanto com 1 worker (4,3 min) quanto com 4 workers (1,5 min).

## 54. Lint, typecheck e build

`pnpm lint` (ESLint + Prettier) e `pnpm typecheck` estão limpos. `pnpm build` concluído.

## 55. Evidências visuais

Em `docs/screenshots/13-*`, todas com save fixture semeado (marcado como fixture): Portal, Abismo, Sandbox, Arena Mestre, Legado e Gênesis, cada uma em 1366×768, 1440×860 e 1920×1080. Não há capturas de Rush em andamento, extração concluída nem do slot NG+ criado pela interface.

## 56. Bugs conhecidos

Nenhum bug aberto conhecido. Os dois bugs de motor encontrados nesta rodada foram corrigidos (itens 13 e 16).

## 57. Limitações

- Arena Mestre e Rush Mestre são conteúdo de equipe; solo, nenhuma estratégia de referência vence.
- Rush resistência solo tem uma família viável (MA), não duas.
- Os níveis 6–11 do Abismo ficaram acima da meta de dificuldade e os níveis 12–20 não foram medidos.
- Andares com mecanismos combinados (chave atrás de barreira) ainda provocam abandono em 10–15% das tentativas.
- O consumidor de poções do Gênesis é passivo (o operador não treina).
- Nenhuma incompatibilidade entre as regras do NG+ foi declarada.
- O limite de 20.000 caracteres força o recuo de 1 espaço nas estratégias D/E.

## 58. Pendências reais

- Medir os níveis 12–20 do Abismo e decidir se os níveis 6–10 devem endurecer.
- Rodar a janela de 3,6M ticks.
- Fazer as capturas de Rush, extração e NG+.

Nenhuma delas bloqueia a 14.

## 59. Preparação para múltiplas linguagens

`language-readiness.md` mapeia a dependência de Python em cada subsistema: parser, runtime, tipos, registro de APIs, agendador, custos, depurador, profiler, Laboratório, juiz, contratos, replays, biblioteca, Gênesis, conteúdo e persistência. O motor não importa `@dungeon/scripting`. Nenhuma linguagem nova nem abstração foi criada.

## 60. Recomendação sobre iniciar a implementação 14

**Recomendação: pode iniciar.** A campanha Python fecha de ponta a ponta com jornada legítima até o NG+. O Gênesis prova que o sistema inteiro é dirigível por Python. As suítes completas passam.

As limitações do item 57 são de balanceamento e de evidência, não de arquitetura. A fronteira motor ↔ linguagem já está isolada em `Session`/`Step` e nos hosts.

O primeiro passo da 14 deveria ser extrair a tabela de assinaturas neutra e o `HostValue` (`language-readiness.md`). Nenhuma linguagem nova deve entrar antes disso.
