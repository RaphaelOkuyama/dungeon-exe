# Progresso

## Implementação 01 (fases 0–3) — concluída

Workspace, motor determinístico, ticks, interpretador Python (subconjunto), Monaco, execução/pausa/passo, árvore (attack→collect→while), grimório, IndexedDB, menu, testes.

## Implementação 02/15 — Programação, exploração e árvore tecnológica — concluída

Incrementos:

- **A** variáveis, operadores aritméticos/comparação/booleanos, `if/elif/else`, `while cond` — feito.
- **B** grade, `move`, sensores (inimigo, posição, recurso), expansão de arena 1×1→2×2→3×3→4×4→5×5→8×8 — feito.
- **C** `for/range`, `break/continue` — feito.
- **D** `def`, parâmetros, `return`, limite de profundidade de chamadas — feito.
- **E** `list`, `tuple`, `dict`, `set` (+ métodos, indexação, fatiamento, desempacotamento) — feito.
- **F** árvore em grafo (31 techs, busca, zoom, motivo de bloqueio), grimório completo (31 lições), painel de variáveis/pilha, 6 objetivos, autocompletar/hover no editor, saves v2 com migração v1, simulação de balanceamento, testes, validação visual — feito.

Pendente (nada deste escopo): **Step Into / Step Over** ficam para a implementação 10 (hoje só existe "Passo" linha a linha).

Observação: `docs/VISION.md` **não existe** no repositório; as decisões vieram do enunciado da implementação 02.

### Modelo de valores e limites

- int = número JS (inteiros seguros); float = `PyFloat`; `/` sempre float; `//` e `%` seguem Python (piso). Divisão por zero é erro pedagógico.
- Coleções com semântica Python (referência, aliasing). `set` mantém ordem de inserção (Python real não garante ordem; aqui é determinística e documentada). Elementos de `set`/chaves de `dict` precisam ser hasháveis (int, float, str, bool, None, tuple).
- Limites: 20 000 caracteres, 1 000 linhas, 20 níveis de bloco, profundidade de chamadas, tamanho de coleções/strings, `range` e saída de `print` (200 linhas/snapshot, 2000/execução).

### Custos (ticks)

ataque 100 · golpe no vazio 40 · coleta 50 · movimento 20 · sensor 1 · ação inválida 1 · instrução 1 · chamada de função 2. `swift1` ×0,8, `swift2` ×0,6 nas ações.

### Arena

Origem (0,0) no canto inferior esquerdo, Leste = +x, Norte = +y. Bordas **circulares** (sair pela direita volta pela esquerda). Cada célula tem seu slime. Respawn: 1ª morte na origem 30 ticks (1 moeda direta); origem depois 90 ticks (1 moeda + 1 gelatina); demais células 100–499 ticks (RNG determinístico), 3 moedas + 1 gelatina.

### Saves

`SAVE_VERSION = 2` (arena w×h, células, posição, objetivos, stats). v1 migra: o slime único vira a célula (0,0) de uma arena 1×1. Scripts sempre carregam parados. Save inválido aparece na lista com o erro.

### Balanceamento (simulação real, seed 1; `pnpm vitest run apps/game/src/balance`)

30 min simulados: A parado 58 moedas/min · B sensores 55 · C patrulha 139 · D patrulha modular 131. Patrulha chega a 8×8 em ~17–19 min; nenhuma estratégia trava; ataques no vazio ≈ 0 com sensores.

### Testes (última execução)

Vitest: 233 passando (8 arquivos: scripting 68, diferencial vs Python real 42, engine, sessão, persistência, lições, balanceamento). Playwright: jornada 01, passo a passo/erros, jornada 02 de 20 passos, estruturas de dados/grimório, capturas. Todos com bloqueio de rede externa.

Evidência visual: `docs/screenshots/*.png` (geradas por `tests/e2e/visual.spec.ts`).

## Problemas reais / limitações

- Caminho longo no Windows quebra o Vite; projeto em `C:\dev\dungeon-exe`.
- Monaco indenta após `:`; E2E cola o código pela área de transferência.
- Bundle principal ~5,9 MB (Monaco completo).
- Grafo da árvore: arestas longas cruzam cartões (legível, mas não otimizado).
- Teste diferencial exige `python` no PATH (só dev; o jogo não usa).

## Implementação 03 — monstros algorítmicos, invocações e ressonâncias

### Incremento A — estabilização

- **Causa raiz do autosave instável:** `save()` zerava `dirty` incondicionalmente depois do `await`, então um snapshot novo que chegasse durante a gravação era marcado como salvo; além disso, gravações concorrentes abriam conexões independentes e podiam terminar fora de ordem. Correção em `apps/game/src/persistence/tracker.ts` (revisão monotônica `rev` no snapshot, `SaveTracker`, fila serial, gravação dominada descartada) + `pagehide` salva se sujo. 6 testes de regressão em `tracker.test.ts`.
- Benchmarks antes/depois em `docs/benchmarks/` (ver abaixo).

### Incrementos B–F — criaturas

- Catálogo orientado a dados (`packages/engine/src/creatures.ts`), números centralizados em `CONFIG.enemies`.
- Recursos novos: ossos, cristais, núcleos de pedra, energia arcana, runas.
- Células: modo `slime`/`summon`, superfície `stone`/`circle`, criatura com estados `MATERIALIZING/READY/FAILED/DEFEATED/FUSION_MEMBER`. Resultados ocultos (falha de golem, intensidade, valor rúnico, ressonância) são sorteados na invocação e persistidos.
- Criaturas: Esqueleto (adjacência cardinal reduz dano), Elemental de Cristal (círculo, ressonância ×3), Golem de Fusão (15% de falha, quadrado completo n×n funde, n³ núcleos), Elemental de Energia (intensidade 7–15, bônus ×4 ao derrotar o maior com ≥4 prontos), Guardião Rúnico (tabuleiro ordenado em linhas e colunas dispara reação em cadeia).
- Funções novas: `clear_tile`, `summon`, `can_summon`, `prepare_circle`, `get_tile_type`, `get_cost`, `get_enemy_state`, `is_fused`, `get_fusion_size`, `measure([dir])`, `swap`, `get_synergy`. Constantes `Enemy`, `EnemyState`, `Tile`, `Resource` completo.
- 17 conhecimentos novos (48 no total, categoria "Invocação e criaturas"), 17 lições novas no grimório, 8 objetivos novos (14 no total).
- UI: criaturas vetoriais distintas por tipo, círculos mágicos, linha de ressonância, recursos no topo, custos de material na árvore, Bestiário (só leitura), arestas longas da árvore roteadas pelos corredores entre colunas/linhas.

### Saves

`SAVE_VERSION = 3`. v1 → v2 → v3 em cadeia; recursos novos zerados, células viram `slime/stone/sem criatura`. Schema valida: criatura só em célula de invocação, ids únicos < `nextId`, fusão consistente (quadrado completo de membros).

### Quebra de compatibilidade de linguagem

`get_enemy_type()` agora devolve `Enemy.Slime` (ou `None`) em vez da string `"Slime"`. Scripts antigos que comparam com a string deixam de ser verdadeiros; o grimório foi atualizado.

### Balanceamento 03 (interpretador real, 10 sementes, 2 min simulados; tabela completa em `docs/balance-03.md`)

- Estratégias A–D de slime inalteradas: 58 / 55 / 139 / 131 moedas/min (30 min, seed 1).
- Esqueleto: xadrez 3×3 (105 moedas/min) > cheio 3×3 (48,5); ossos ≈ 31–33/min nos dois.
- Golem: individual 13,9 núcleos/min; fusão 2×2 28,4; 3×3 39,1.
- Energia: maior-primeiro 330 energia/min vs 244 na ordem do percurso.
- Runas: ordenado 36/min vs 19,8 sem ordenar.
- Ressonância 2×2: mesmos cristais/min, mas ossos líquidos −2 vs −25/min e 183 vs 84 moedas/min.
- Estratégias simples continuam viáveis (patrulha de slimes segue sendo a base da economia inicial).

### Benchmarks (`docs/benchmarks/baseline-impl02.json` → `final-impl03.json`; Node 24, 16 CPUs, mediana de 5 rodadas)

| Script          | antes (ticks/s) | depois     | variação |
| --------------- | --------------- | ---------- | -------- |
| cpu_loop_1x1    | 3 497 004       | 3 079 140  | −12%     |
| slime_1x1       | 31 108 958      | 21 662 758 | −30%     |
| patrol_3x3      | 8 391 817       | 7 401 789  | −12%     |
| patrol_8x8      | 3 744 710       | 3 650 565  | −3%      |
| collections_8x8 | 1 368 461       | 1 473 146  | +8%      |

UI (Chromium headless, 8×8, 16x): 1597 ticks/s exibidos (esperado 1600), latência de pausa 51–67 ms (antes 50–73), 0 tarefas longas > 50 ms.
O laço de ticks foi otimizado (caminho quente sem cálculo de coordenadas); a perda restante em `slime_1x1` vem do custo extra por ataque (estatísticas, loot com 7 recursos).

### Testes (última execução)

Vitest: 351 passando, 2 ignorados (benchmarks sob demanda): engine 88, sessão/criaturas 16, persistência 17, lições 97, demais suítes anteriores. Playwright: 14 passando, 2 ignorados (perf e galeria sob variável de ambiente) — 5 jornadas anteriores + 9 novas em `tests/e2e/creatures.spec.ts`. `pnpm lint`, `pnpm -r typecheck` e `pnpm build` limpos.

Evidência visual: `docs/screenshots/impl03-*.png` (13 imagens; `SHOTS=1 npx playwright test creatures -g galeria`).

### Limitações conhecidas (honestas)

- A seleção de criatura na arena para inspeção (clique) **não foi implementada**; a consulta é pelo Bestiário (só leitura) e pelo código.
- O Golem fundido é desenhado como blocos com contorno dourado (sem silhueta única maior).
- As capturas de golem falho/fundido, energia e ressonância partem de saves semeados com criaturas prontas, não de partidas jogadas.
- Arestas longas da árvore agora evitam cartões, mas sobrepõem-se entre si em corredores compartilhados.
- 17 conhecimentos novos (o spec listava 12; 5 sensores/etapas foram acrescentados).
- Regressão de ~30% em `slime_1x1` do motor (ver benchmarks).

# Implementação 04 — Economia, recursos, energia arcana e automação

Estado: **A–G entregues**, com limitações listadas abaixo. Implementação 05 não iniciada.

## Incrementos

- **A (estabilização de 03).** `Enemy.X` agora vale a string `"X"`: `get_enemy_type() == "Slime"` (antigo) e `== Enemy.Slime` (novo) funcionam; testes de regressão em `session.creatures.test.ts`. Inspeção por clique na arena (somente leitura, campos liberados por sensores adquiridos: `Inspector.tsx`, E2E `inspect.spec.ts`). Golem Colossal desenhado como uma silhueta integrada (`drawColossus`). Testes diferenciais contra Python real: Python 3.14.3, 42 casos executados, 0 ignorados, todos passando (`packages/scripting/src/python-diff.test.ts`).
- **B (infraestrutura econômica).** `World.deposit/spend/canAfford/capacity` são a única via de mudança de estoque (coleta, invocação, compra, recompensa de objetivo, melhorias). Valores inteiros seguros (0..1e9), gasto atômico, estoque nunca negativo. Ledger: totais acumulados + anel de 60 baldes × 600 ticks (produzido, consumido, desperdiçado). Catálogo de recursos em `resources.ts` (id, nome, constante, descrição, categoria, ícone, origem, unidade, desbloqueio, se tem capacidade). Novos: água sagrada, catalisador arcano, essência corrompida. Schema de save **v4** e cadeia v1→v2→v3→v4 (sem recursos grátis ao recarregar; `work` da materialização derivado de `readyAt`).
- **C (energia arcana).** Ação elegível (atacar, coletar, mover, limpar, trocar) energizada dura 0,5× e custa 1 energia por 100 ticks nominais, cobrada atomicamente no início da ação, em milésimos (`energyFrac`). Sem energia suficiente a ação roda normal. Modos Off/Auto/Reserve. Melhorias repetíveis: capacidade (+100 por nível), eficiência (−8% consumo, mín. 60%), velocidade (×0,92 por nível, piso 0,3; duração nunca 0). API: `set_energy_mode`, `set_energy_reserve`, `is_energy_active`, `get_capacity` (energia pelo `get_resource`, sem duplicar).
- **D (água sagrada).** Reservatório (capacidade 100) enche 1 por 200 ticks **simulados** (sem progresso offline; pausar congela). Bênção por célula em milésimos (+25% por aplicação, decai 1% a cada 100 ticks). Materialização por trabalho acumulado: ritmo por tick = 1 + 4 × bênção (0%→1×, 100%→5×), então qualquer tamanho de lote dá o mesmo resultado (testado). API: `use_holy_water()`, `get_blessing()`. Melhorias: reservatório (+50) e fonte (−12% do intervalo, mín. 40).
- **E (catalisadores e corrupção).** Receita 4 gelatina + 2 ossos + 1 cristal → 3 catalisadores por fabricação (`craft_catalyst(n)`, n de 1 a 20, 100 ticks por fabricação, atômico). `use_catalyst()` remove 20% do trabalho **base** de materialização, no máximo uma vez por criatura (sem empilhar). Corrupção determinística (sem RNG): cada uso soma 1; no 5º a criatura tratada é corrompida e o contador zera. Corrompida: recompensa material pela metade (piso; moedas inalteradas) + essência pela tabela (Esqueleto 1, Cristal 2, Golem 3, Energia 2, Runa 2); não funde, não vale como guardião do tabuleiro, não conta como "mais intensa" nem como parceira de ressonância. Recompensa calculada uma vez, depois partida. API: `is_corrupted()`, `get_corruption()`; catalisador via `get_resource(Resource.Catalyst)`.
- **F (automação).** Pesquisa por código: `is_unlocked/can_unlock/get_unlock_cost/unlock(Technology.X)` (constante = id em PascalCase), mesma validação (`buyBlock`) e custo da Árvore; a validação estática do código acontece antes da execução, então conhecimento comprado no meio **não** habilita código já rejeitado (teste). Painel de Economia (estoque/capacidade, produção, consumo, saldo, desperdício, total, janelas de 1 e 5 min, estimativa de esgotamento rotulada como estimativa, controles de energia, melhorias repetíveis, cadeias de produção derivadas do catálogo). 9 objetivos novos por simulação real (total 23). 12 técnicas novas e lições do Grimório para todas.
- **G (integração).** Balanceamento em `docs/balance-04.md`; migração testada; segurança testada; E2E e capturas; benchmark final.

## Fórmulas e custos

| Item                    | Regra                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| Duração energizada      | `max(1, round(duração_após_swift × max(0,3; 0,5 × 0,92^nível_velocidade)))`                   |
| Consumo                 | `round(duração_após_swift × 10 × max(0,6; 1 − 0,08 × nível_eficiência))` milésimos de energia |
| Capacidade de energia   | 200 + 100 × nível_armazenamento                                                               |
| Capacidade de água      | 100 + 50 × nível_reservatório                                                                 |
| Intervalo da fonte      | `max(40, round(200 × 0,88^nível_fonte))` ticks                                                |
| Ritmo de materialização | `1000 + 4 × bênção_milésimos` por tick (trabalho = ticks × 1000)                              |
| Catalisador             | trabalho −= 20% do trabalho base, 1× por criatura                                             |
| Custo de melhoria       | `ceil(base × fator^nível)`, fatores 1,5–1,8 (`upgrades.ts`)                                   |

Técnicas novas (moedas + materiais): Controle de energia 200+30 energia, Reserva de energia 150+5 runas, Fonte sagrada 180+15 cristais, Aplicação de água 100+5 cristais, Sensor de bênção 120+5 núcleos, Catalisadores 250+20 gelatina+10 ossos, Detecção de corrupção 200+10 cristais, Estatísticas econômicas 150+5 cristais, Pesquisa automatizada 500+20 runas.

## Compatibilidade entre multiplicadores

Ordem fixa, aplicada uma vez: (1) duração base → (2) `swift` (arredonda) → (3) energia (arredonda, piso 1 tick) com melhoria de velocidade. Materialização é independente: catalisador (aditivo, sobre o trabalho base, único) e bênção (multiplicativa sobre o ritmo). Cada fator tem teto/piso: duração ≥ 1 tick; consumo ≥ 60%; bênção ≤ 100% (5×); catalisador ≤ 1 por criatura. Nenhuma recompensa é duplicada (corrupção parte a recompensa já calculada).

## Desempenho (Node 24, Session real, seed 1, mediana de 3 execuções; ticks/s)

| Cenário         | impl 02 (base) | impl 03    | impl 04    | vs base |
| --------------- | -------------- | ---------- | ---------- | ------- |
| cpu_loop_1x1    | 3 500 000      | 3 080 000  | 2 550 000  | −27%    |
| slime_1x1       | 31 110 000     | 21 660 000 | 17 490 000 | −44%    |
| patrol_3x3      | 8 390 000      | 7 400 000  | 7 030 000  | −16%    |
| patrol_8x8      | 3 740 000      | 3 650 000  | 3 490 000  | −7%     |
| collections_8x8 | 1 370 000      | 1 470 000  | 1 440 000  | +5%     |

Variabilidade dentro de uma sessão: ±2%. Entre sessões a mesma máquina variou 13–18 M em `slime_1x1` (carga do sistema), então compare só rodadas consecutivas. UI (Chromium, 8×8, 16x): 1601 ticks/s exibidos, latência de pausa 52–65 ms, 0 tarefas longas.

Investigação da queda em `slime_1x1` (experimentos de remoção sobre o laço `attack(); collect()`): verificação de objetivos a cada passo do script (23 em vez de 14) ≈ 20%; emissão de eventos ≈ 10%; geração passiva de água por tick ≈ 5–10% do `World.tick` isolado (43 vs 72 M ticks/s). Já aplicado: lista de objetivos pendentes em cache, `balanced_economy` sem alocação, intervalo da fonte em cache, loot sem alocar. Não aplicado (próximo passo): objetivos com marca de sujeira (só reavaliar quando as estatísticas mudam) e geração de água orientada a evento. Custos de ação não foram alterados.

## Testes (última execução)

Vitest: 421 passando, 3 ignorados (benchmark, balance-03, balance-04, sob variável de ambiente). Playwright: 22 passando, 3 ignorados (perf, duas galerias). `pnpm lint`, `pnpm -r typecheck` e `pnpm build` limpos. Novos: `energy.test.ts`, `holy.test.ts`, `catalyst.test.ts`, `economy.test.ts` (engine); `session.economy.test.ts` (API, segurança, objetivos, lote); migração v3→v4 em `db.test.ts`; E2E `economy.spec.ts` (energia, reserva, salvar/restaurar, água, catalisador, corrupção, pesquisa por código, melhorias, painel) e `inspect.spec.ts`; jornada de progressão legítima e bloqueio de rede externa mantidos em `creatures.spec.ts`.

## Evidência visual (`docs/screenshots/impl04-*.png`, `SHOTS=1 npx playwright test economy.shots`)

Todas partem de save semeado (`save3`, todas as técnicas) e usam **scripts** do jogador no interpretador real; nenhuma é progressão legítima. 01 energia ativa, 02 reservatório de água, 03 célula abençoada (anéis), 04 catalisador, 05 criatura corrompida (aura + X), 06 essência, 07 painel de Economia, 08 melhorias, 09 Grimório. A inspeção e o Golem Colossal têm cobertura de teste (`inspect.spec.ts`, `creatures.spec.ts`) mas **sem captura nova**.

## Resultados do balanceamento (detalhes em `docs/balance-04.md`)

- Energia automática num laço de slimes rende só ~+3% de moedas/min: a taxa de respawn limita, não a velocidade do guerreiro. Energia vale mais onde a ação é o gargalo.
- Cadeia sustentável (Elementais de Energia → modo Auto): produção ~2200 contra ~415 gasto em 30 min, 83% desperdiçados pelo teto de 200. O consumo de 1 energia por 100 ticks (fixado pelo spec) é barato demais frente à produção: recomendável reavaliar na 05 (consumo ou teto).
- Água: 900 produzidas em 30 min, 800 desperdiçadas se ninguém usa; usar 1 por invocação aproveita 200.
- Catalisador: só ajuda criaturas lentas (a invocação custa 150 ticks e o Esqueleto materializa em 50); Cristal tem janela de ~50 ticks. Bênção alta fecha essa janela. 30 usos geraram 12 essências em 30 min.

## Limitações conhecidas

- Regressão de desempenho do motor (acima) não eliminada.
- Janela "sessão" do painel econômico não implementada (só 1 e 5 min). Sem painel separado de capacidade de inventário nem `get_catalyst()` (usa-se `get_resource`).
- Efeito do catalisador é pequeno na prática (ver acima); corrupção por contador global, não por célula.
- Cadeia de produção é uma lista textual derivada do catálogo, não um grafo desenhado.
- Balanceamento usa estoque inicial folgado e não mede escassez nem dezenas de estratégias.
- Salvar/restaurar preserva modo, reserva e melhorias (teste E2E), mas a água acumulada de fonte e o contador de corrupção só são verificados no motor, não por E2E.

## Próxima etapa

Implementação 05 (não iniciada).

## Implementação 04.1 — estabilização, performance e economia

- **Performance**: salto de ticks ociosos (`World.skipIdle`), objetivos incrementais (`objDirty`), console lazy. A/B intercalado: de +6% (criaturas) a +109% (patrulha 8×8). Ver `docs/benchmarks-04.1.md`.
- **Equivalência**: `session.skip.test.ts` (14) e `session.objectives.test.ts` (10) comparam com o caminho tick a tick e com o avaliador completo: mesmos ticks de conclusão, estatísticas, recompensas e estado, em lotes de 1/8/100/125/5000/6000 ticks, com atualização de fonte no meio da execução, save/load e execução com e sem tela.
- **Água passiva**: produção é fronteira de evento tratada por `tick()`; no mesmo tick, a produção ocorre antes do consumo do script (que roda no início da iteração seguinte). Sem água offline.
- **Eventos**: autoritativos (estado/animação/estatística) sempre inteiros; apresentação (console) formatada só para as últimas 200 linhas do lote; diagnósticos (`SCRIPT_ERROR`, objetivos) sempre formatados.
- **Pendências da 04**: janela "Sessão atual" (tempo simulado, reinicia ao recarregar; o total acumulado não), grafo SVG da cadeia derivado do catálogo (`packages/engine/src/chain.ts`), decisão do catalisador, capturas `impl04-10…13`.
- **Catalisador**: sem `get_catalyst()`. Documentado no grimório que o estoque se consulta com `get_resource(Resource.Catalyst)`. (O nome pedido na especificação, `ArcaneCatalyst`, não existe; a constante real é `Catalyst`.)
- **Energia**: `docs/balance-04.1.md` (custos de 1, 2, 3 e 5 por 100 ticks, 10 sementes, 30 min, interpretador real). **Nenhuma configuração alterada.**
- **Pendente/limitações**: golens e guardiões rúnicos não ganham valor com energia (ações sem custo de tempo relevante nesses ciclos); a cadeia integrada desperdiça 47–90% da energia produzida com capacidade 200/400; decaimento de bênção e materialização já usam o mesmo salto, sem reescrita.

Implementação 05: em andamento (ver abaixo).

# Implementação 05 — RPG, combate, equipamentos, habilidades, crafting (A–G ENTREGUES)

Estado: **incrementos A–G entregues**, com as limitações listadas abaixo. Implementação 06 não iniciada. Fórmulas, números e medições em `docs/balance-05.md` (+ `balance-05-rpg-n{1,3,6}.md`).

## Entregue

- **A — Atributos.** `hero.ts`: 14 atributos, vida/mana com regeneração preguiçosa, pipeline base → nível → aditivos → limites. API `get_health/get_max_health/is_alive/get_mana/get_max_mana/get_stat`. Techs `vitals`, `mana_sense`, `stat_sense`.
- **B — Combate e treino.** `combat.ts` (5 tipos de dano, crítico com RNG próprio do treino), `enter_training/leave_training/is_training/rest`, sensores do inimigo, derrota (300 ticks) e recuperação, `rpgDue` + `skipIdle`. Techs `training_field`, `rest`, `enemy_analysis`.
- **C — Equipamentos.** `equipment.ts`: 7 slots, 6 raridades, 18 peças (instâncias com uid), `equipmentTotals` única fonte, propriedades especiais com efeito real, dano de produção fixo 10 + bônus limitado (+5). API `equip/unequip/get_equipped/get_equipment/get_items/get_item_type/get_item_stat`. Techs `equipment`, `item_sense`.
- **D — Habilidades e efeitos.** `skills.ts`: 9 habilidades (Golpe Poderoso, Guarda, Corte Arcano, Impacto de Fogo, Golpe Congelante, Descarga Elétrica, Cura, Fúria, Barreira Arcana) e 9 efeitos (guarda, fúria, barreira, regeneração, defesa/força elevadas, queimadura, lentidão, vulnerabilidade). Recargas em ticks persistidas; efeitos sem acúmulo; eventos periódicos agendados em `rpgDue`. API `cast/can_cast/get_cooldown/has_effect/get_effect_duration`. Techs `skill_basics`, `skill_magic`, `skill_support`, `effect_sense`.
- **E — Crafting e alquimia.** `recipes.ts`: 17 receitas de peças + 6 consumíveis, fabricação atômica, aprimoramento +0..+5, reciclagem (50%/30%), 5 encantamentos (máx. 2/peça). API `craft/can_craft/get_recipe_cost/get_item_count/can_use_item/use_item/upgrade_item/get_item_level/recycle_item/enchant`. Techs `crafting`, `alchemy`, `gear_upgrade`, `recycling`, `enchanting`.
- **F — Integração.** 11 conhecimentos de RPG novos na árvore (17 na categoria `rpg`; 73 techs no total), 11 lições novas nesta etapa (17 da 05 no total) (todas com exemplo executado no interpretador real e erros que realmente falham), 10 objetivos novos (33 no total; os 23 anteriores intactos; avaliados só quando um contador de RPG muda), painéis Personagem/Habilidades/Oficina/Equipamentos, feedback Phaser por números flutuantes coloridos e textos, balanceamento medido, reavaliação da energia.
- **G — Validação.** Save **v7** (v5→v6 inventário, v6→v7 habilidades/efeitos/mochila; cadeia v1→v7), testes, E2E, benchmarks A/B, capturas, ESLint passou a cobrir `tools/*.mjs` (só `tools/ref/**`, bundles gerados, ficam excluídos), documentação.

## Testes (última execução)

Vitest: 576 passando, 5 ignorados (benchmarks/balanceamento sob variável de ambiente). Playwright: 29 passando com `--workers=1` e 29 em duas execuções paralelas (~40 s); 6 ignorados (capturas e outros sob `SHOTS=1`). Lint, typecheck e build limpos. A corrida do helper `runToEnd` foi corrigida (exige avanço do tick após o clique); paralelismo estável nas 3 execuções seguintes, mas isso não prova ausência de outras corridas.

## Evidência visual (`docs/screenshots/impl05-*`, `SHOTS=1 npx playwright test rpg.shots`)

Todas partem de saves **semeados** (save3 + todos os conhecimentos + materiais fixos) e scripts do jogador; nenhuma é progressão legítima: 01 personagem, 02 equipamentos/oficina após fabricar e equipar por código, 03 treino com Impacto de Fogo/Guarda, 04 árvore, 05 grimório, 06 derrota (nível 1). A compra pela árvore de `vitals`/`equipment` é testada em `rpg-gear.spec.ts` (progressão pela interface a partir de um ponto semeado); não há teste E2E de progressão integral até Encantamentos.

## Limitações conhecidas (honestas)

- Sem peças lendárias/ancestrais, Investida e antídoto. `craft_catalyst()` não migrou para o sistema genérico.
- O inimigo de treino não tem sprite no Phaser (feedback por números/textos/painéis).
- Estratégia elemental (E) rende menos que o ataque básico em média (mana limita lançamentos); poções quase não são usadas nas simulações; no nível 6 ninguém cai.
- Sem medição do retorno econômico dos equipamentos (moedas/min) nem do efeito do Anel da Energia/Dínamo sobre o desperdício de energia; custos de energia mantidos.
- O E2E de encantamento não existe (fixture v3 migrado zera essência); coberto por testes de motor e de sessão.
- Reciclagem soma ao ledger de produção.
- Benchmarks: variância entre rodadas até ±15%; diferenças de até ~6% não são conclusivas.

## Próxima etapa

Implementação 06 (não iniciada).

# Implementação 06 — Inteligência dos monstros, combate estratégico e chefes (A–H entregues)

Balanceamento em `docs/balance-06.md`, benchmarks em `docs/benchmarks-06.md`. **A 07 não foi iniciada.**

## Estado por incremento

- **A — Estabilização da 05: feita.** Inimigo de treino no Phaser (eventos reais), E2E de encantamento, jornada legítima headless, persistência v4→v7, baseline `tools/ref/pre-06.cjs` e A/B intercalado (ver `benchmarks-06.md`).
- **B — IA: feita.** `monsters.ts` (catálogo), `encounters.ts` (13 encontros), `encounter.ts` (`EncounterSystem`, FSM de 13 estados, decisões por intervalo, desempate por id, integrado a `rpgDue`/`skipIdle`). Teste de equivalência tick-a-tick × `skipIdle`.
- **C — Combate espacial: feito.** Arenas 5×5/7×7/8×8, ids estáveis, Manhattan, `attack(id)`, `cast(skill,id)`, ataques anunciados, `dodge`, Investida.
- **D — Nove monstros + Antídoto: feito.**
- **E — Três chefes: feito.** 3 fases, transição de 60 ticks, recompensa única, 3 lendários liberados pela 1ª vitória. Números finais: Rei dos Slimes 420 HP, Imperador 650 HP, Cabeça da Hidra 190 HP (regenera em 1500 ticks).
- **F — API/árvore/lições/UI: feito.** 12 techs, 19 docs de API, 11 lições validadas, 13 objetivos novos (33 antigos intactos), bestiário com monstros, painel de combate, silhuetas e telégrafos com hachura no Phaser, barra de chefe com fase.
- **G — Balanceamento: feito.** Estratégias A–H como Python real; 10 sementes; os três chefes são vencidos pela estratégia H (kite com magia) e perdidos por A–G sem kit/magia. Teste de garantia em `encounters.balance.test.ts`; relatório com `BALANCE=1`.
- **H — Persistência/validação: feito.** Save v8, testes de persistência/segurança em `persistence/encounters.persist.test.ts`, E2E `encounters.spec.ts`.

## Testes (última execução)

Vitest: 644 passando, 6 ignorados (relatórios de balanceamento/benchmark sob variável de ambiente). Playwright: 32 passando. Lint, typecheck e build limpos.

## Limitações conhecidas (honestas)

- **Capturas de tela da 06 não foram geradas** (só verificação por E2E/DOM). Nenhuma imagem é anexada.
- A/B de performance não tem cenário de encontro (o bench padrão não entra em encontros); mostra só que o motor sem encontro não regrediu (variação dentro do ruído, pior caso −5,2% em `crafting_ciclo`).
- Balanceamento é cenário semeado (nível, kit e mochila fixos); não prova a progressão legítima até lá. Imperador só cai com nível ≥ 10 + kit; Rei e Hidra no nível 6 + kit.
- Estratégias G (corpo a corpo tático) perdem os chefes; só a H com magia vence. Isso é intencional, mas o balanceamento fino dos chefes para outras construções não foi explorado.
- Teste serial/paralelo do Playwright: só a execução padrão do projeto (workers padrão) foi rodada.
- Energia: Anel da Energia/Dínamo só reduzem consumo; sem fonte de energia ativa o ganho medido é nulo.

## Próxima tarefa exata

Possíveis próximos passos: capturas visuais da 06, cenário de encontro no benchmark, ajuste fino de chefes para builds corpo a corpo.

# Implementação 07 — Masmorras, exploração, labirintos e algoritmos (A–H entregues, com limitações)

## Feito até aqui (registro de continuidade)

- **Interpretador:** builtins `min/max/abs/sum/sorted/list/tuple/str` (gated por techs `numeric_tools`/`list_tools`, sombreáveis por variáveis do jogador), métodos de lista novos, recursão (tech `recursion`, limite 128, `Host.recursion`), testes diferenciais contra Python real.
- **Motor:** `dungeon.ts` (geradores determinísticos crypt/crystal/maze + validador por espaço de estados), `dungeonSys.ts` (`DungeonSystem`: enter/leave/move/interact/armadilhas/Minotauro/recompensas/create+reuse maze/névoa), `World.state.dun` + `ancient`, hooks em `blocked/move/attack/cast/refreshRpg/defeatHero/heroPos`, evento `DUN`, `RunStats` novos, 5 equipamentos de exploração + receitas, recurso Ouro ancestral, 13 techs (categorias `algoritmos`, `masmorras`), docs de API, 13 lições (`lessons07.ts`), host API completa, save **v9** com migração v8→v9 e validação de sítios.
- **Testes novos:** `dungeon.test.ts`, `dungeonSys.test.ts`, `session.dungeon.test.ts`, `persistence/dungeons.persist.test.ts`.

- **UI e objetivos (feitos):** `apps/game/src/scenes/dungeonView.ts` (vista, névoa, minimapa) ligado em `ArenaScene.drawDungeon`; objetivos de 07 em `objectives.ts` (`dun*` em `RunStats`, ex. `maze_reuse`). UI **não verificada no navegador**.
- **Testes de mecânicas:** `dungeonMech.test.ts` (portas/chaves, placas, portais, armadilhas, terrenos, Minotauro, reuso do labirinto).
- **Bug corrigido (2026-12-10):** `DungeonSystem.reuseBlock` checava tech inexistente `maze_reuse` (é id de objetivo); `reuse_maze` vem de `maze_craft`. Reuso estava sempre bloqueado no jogo. Gate trocado para `maze_craft`; teste de reuso cobre inside/locked/custo/topologia estável/novo tesouro/pagamento único/poor/limite.
- **Verificação 2026-12-10:** Vitest 711 ok + 6 skipped (46 arquivos), typecheck ok, lint ok.

- **G parcial (2026-12-10):** estratégias A–H em Python real (`apps/game/src/balance/strategies07.ts`), harness `dun07.ts` (métricas + oráculo Dijkstra do motor sobre células descobertas, mesma escala de velocidade), `dungeons.balance.test.ts` (4 garantias sempre; `BALANCE=1` gera `docs/balance-07.md`, 10 sementes × 3 biomas × 8 estratégias + fase 2 de E–G + labirinto com kit). 1000 sementes em `dungeon.test.ts` (0 falhas, 0,66 s).
- **Bugs achados pelas estratégias e corrigidos (com teste):**
  1. `get_objects()` escondia saída/entrada → nenhuma expedição concluível por script (`interact(id)` precisa do id). Agora inclui quando descobertas.
  2. Labirinto concluía via saída/entrada **sem o tesouro** (stub `void ch`) — exploit de `dunClears`/objetivos. Agora falha com mensagem até recolher o baú.
  3. Interpretador: helper chamado de dentro de recursão profunda batia no limite de 40 chamadas (recursão útil travava em ~40). Com tech `recursion`, limite de aninhamento = 128 (teste diferencial `helper_fundo`).
  4. Gerador: área de armadilha (dardo/fogo/runa) podia cobrir a **entrada** (dano no spawn). Validador rejeita; `genVersion` 1→2 (sítios salvos mantêm topologia).
  5. `dodge()` só existia em encontros; agora funciona na masmorra (mesmo contrato, protege do golpe do Minotauro, `DunSite.inv` persistido no schema).
- **Achados de balanceamento (medidos, não ajustados ainda):** ver `docs/balance-07.md`. Nível 8 sem peças: H conclui Cripta 5/10, Cavernas 8/10, Labirinto 0/10 (Minotauro mata 10/10). Com kit da 06: nível 8 0/10, nível 12 3/10. Causas: aviso do Minotauro 50 ticks (06: 50–110) e laço Python de combate custa 40–380 ticks/volta (instrução = 1 tick); ataque básico 100 ticks > recuperação 90. Armadilhas: passo com sensores custa centenas de ticks; parar em espinho mata. BFS (E) acha custo ótimo só 3/5 no Cristal; Dijkstra/A* 5/5 (evidência didática de pesos).

- **Finalização 07 (2026-12-10), em andamento:**
  - Referência de performance congelada antes de mexer: `tools/ref/pre-07fin.cjs`. A/B legado `post-06.cjs` × atual mostrou regressão de −10% a −24% fora de masmorras. Causa: os 15 objetivos de masmorra eram avaliados a cada passo do script. Correção: categoria `dun` em `Objective` + `World.dunTouch()` (todas as mudanças de contador em `dungeonSys` usam `dunTouch`, que também marca RPG). Também: `host.recursion()` só é consultado além do limite comum; builtins em `Set`. Resíduo medido −0% a −9% (pior: treino/habilidades), ruído ±3%: `docs/benchmarks/ab-07-legacy.json`. Garantia: `objMissing` vazio em `dungeons.balance.test.ts`/`minotaur.balance.test.ts`.
  - Minotauro: instrumentação tick a tick em `apps/game/src/balance/mino07.ts` (duelo de referência, fixture só posiciona) + estratégias I–L/N em `fight07.ts` (Python real). Causa medida: um script razoável leva 70–190 ticks entre ver o aviso e pedir a esquiva (1 tick por operação); aviso 50 era inviável (falhas `nao_observou`/`sem_reacao`). Aviso longo sozinho baixou o DPS e o ingênuo passou a vencer → ajuste conjunto. **Config nova:** vida 260→380, dano 38→75, aviso 50→250, recuperação 90→200 (`config.ts`, comentário). Duelo nível 8 peças básicas (sementes de validação 11–20): ingênuo 2/10 (morre 7), J corpo a corpo 9/10 (0 mortes, ~98% dos avisos evitados), K 7/10, L mágico 1–2/10 (viável só nível 12: 8/10), N híbrido 5/10. Tabelas: `docs/balance-07-minotaur.md`.
  - Estratégias M (fuga) e N (híbrido integrado) em `strategies07.ts`. **M inviável** no labirinto 7 (árvore perfeita: Minotauro no único caminho, persegue a 26 ticks/célula): 0/10, morre 10/10 — limitação a documentar.
  - Cripta H 5/10 → 9/10: barreira do circuito rúnico (que guarda o baú) cai num gargalo que também corta chave/porta; H passou a resolver runas (`solve_runes`). Falhas classificadas por `failReason` (`dun07.ts`).
  - Gancho `on_moved` mantém o mapa do script após movimentos do combate (N perdia a rota).

  - Correções finais do ADAPTIVE/N: célula bloqueada só vira parede se o terreno diz parede (o Minotauro não vira parede permanente); retorno com o baú limpa `held` quando não acha rota; guarda após derrota (`get_world_type`). Resultados finais em `docs/balance-07.md`: Cripta H 9/10, Cavernas H 8/10; labirinto (sementes de validação 21–30) N 8/10 nível 8 peças básicas, 10/10 nível 10 e 12; H 4/10, 4/10, 9/10; M 0/10.
  - Navegação ponderada (40 sementes): Cripta E/F/G ótimas 24/28, 24/26, 24/26; Cristal BFS 11/22, Dijkstra 19/22, A* 20/22. Por que Dijkstra/A* às vezes não batem o oráculo não foi isolado (hipótese: replanejamento sobre mapa parcial, o oráculo conhece todas as células descobertas no fim).
  - Chefes da 06 (`docs/balance-07-bosses.md`, `bosses07.balance.test.ts`, estratégias S/Y em `boss07.ts`): Rei dos Slimes cai por híbrido (Y) e mágico (H) nos níveis 8–12; Imperador e Hidra só pelo mágico H. Corpo a corpo (G e S sincronizado) perde para os três. Varredura de aviso ×2/×2,5/×3 nos chefes: ×3 viabiliza corpo a corpo no Rei/Hidra, mas faz H perder o Rei no nível 6 (garantia da 06) e não salva o Imperador; ×2 piora tudo. **Valores da 06 mantidos**; a meta "≥2 famílias por chefe" fica **não atendida** para Imperador e Hidra.
  - Jornada legítima até a masmorra: `apps/game/src/runtime/session.journey07.test.ts` (campanha nova, 24 ciclos de farm, fecho de `dungeon_entry` comprado pela árvore, cripta explorada por regra da mão direita só com techs adquiridas: 900 passos, 48 células, nenhum objetivo de mapa). Não chega a chefe nem ao labirinto.
  - Bug de documentação achado pela jornada: `attack/collect/move` sempre devolveram `None` (desde a 01), mas a doc dizia `bool`. Doc corrigida (mudar o retorno alteraria todos os balanceamentos medidos); `step_toward` das estratégias 06 roda pelo caminho `None`.
  - Benchmarks 07: `apps/game/src/balance/bench07.test.ts` (`BENCH07=1`) → `docs/benchmarks/bench-07.json` e `docs/benchmarks-07.md`.
  - E2E: `tests/e2e/dungeons.spec.ts` (cripta por código até concluir + salvar/recarregar; cavernas parcial + parar). Capturas `docs/screenshots/impl07-*` (SHOTS=1), todas de save semeado.

## Pendente

Ver "Limitações" em `docs/report-07.md`. Nada da 08 iniciado.

## Próxima tarefa exata

Decisão pendente sobre: (1) chefes Imperador/Hidra só vencíveis por magia; (2) fuga (M) inviável no labirinto; (3) resíduo de −0% a −9% nos benchmarks legados.

## Estabilização final da implementação 07

O registro acima descreve a entrega anterior. O resultado da estabilização está no [relatório 07](report-07.md#estabilização-final-da-07), com as matrizes em [balance-07.md](balance-07.md#estabilização-final-chefes-e-evasão) e os benchmarks em [benchmarks-07.md](benchmarks-07.md#estabilização-final-da-07).

- A referência executável anterior ficou em `tools/ref/pre-07-final.cjs`. As medições pré-ajuste, os dados brutos e a jornada ficam em `docs/benchmarks/`.
- Os três chefes aceitaram dano exclusivamente físico e magia em 10/10 nas sementes reservadas. O usuário pode aproveitar janelas do Imperador e administrar as cabeças da Hidra com posicionamento físico.
- O gerador v3 preserva DFS e abre ciclos controlados. Dos 30 labirintos 7 avaliados, 20 receberam a classificação de evasão. A estratégia M e a fuga simples completaram 16/20 sem matar o Minotauro. A estratégia N concluiu 26/30 no conjunto completo.
- A campanha headless saiu da criação até dois de ouro ancestral e um reuso do mesmo mapa. A aba Personagem prioriza o conteúdo ativo e a arena se adapta ao tamanho do painel.
- A auditoria de propriedade do estado e agendamento está em [ARCHITECTURE.md](ARCHITECTURE.md#auditoria-para-múltiplos-aventureiros).

## Implementação 08/15

- A–B. Contrato de relógio, estado e restauração. `GuildSession` e `World.asAdventurer` mantêm um mundo com execução isolada por aventureiro. A ordem rotativa foi validada com dois membros antes da expansão.
- C–E. Recrutamento de 2 a 32, persistência v10, economia compartilhada e serviços de coordenação no host Python. A jornada legítima alcançou 32 agentes no tick 605.146.
- F–G. Reservas espaciais, mapas simultâneos, encontros do líder em equipe, cura direcionada, painel da guilda, modelos de Monaco e objetivos opcionais. Dois scripts venceram cada um dos três chefes com fixture de equipamentos.
- H. A/B solo repetido entre −3,3% e +0,3%. Escala e economia em `bench08.test.ts`. Evidências de interface em três resoluções. Acompanhe contagens de testes, métricas e limites no [relatório](report-08.md).

[Contrato](concurrency-08.md) · [Balanceamento](balance-08.md) · [Benchmarks](benchmarks-08.md)

## Implementação 09/15 — concluída

- A. Contrato em `docs/production-09.md`. Referência solo congelada em `tools/ref/pre-09.cjs` e números de guilda preservados em `docs/benchmarks/pre-09-guild-reference.json`.
- A. Baseline com 785 Vitest e 9 cenários de chefes com dois e quatro agentes. O gargalo da fila da 08 foi a cadência de um publicador.
- B–D. `facilities.ts`, `industryCatalog.ts` e `base.ts` integram planta, lotes, reservas, buffers e energia ao `World`, Worker e save v11. Construção e produção em paralelo, cobrança única e saída bloqueada já passaram nos testes direcionados.
- E–F. Serviços, tesouraria e mercado ligados ao motor e ao host. Testes direcionados de energia, preços, margem, atendimento e restauração passaram.
- G. Painel de planta, filas, estoque, mercado e grafo disponíveis. Objetivos por evento, árvore, grimório e API integram as capacidades industriais.
- H. Jornada legítima chegou a 32 aventureiros, nove instalações e doze lotes entregues no tick 1.064.573. A escala cobriu até 80 instalações e 32 agentes. O A/B legado variou de −2,4% a +2,0%. Passaram 824 testes Vitest, a matriz industrial e 47 testes Playwright tanto em série quanto em paralelo. Lint, TypeScript, Prettier e build passaram. As 17 capturas foram inspecionadas nas três resoluções.
- Próxima tarefa autorizável. Usar as jornadas de produção e contenção como cenários do depurador da 10 após novo pedido. Os limites da medição de sustentabilidade e retorno industrial estão no relatório.

[Contrato](production-09.md) · [Balanceamento](balance-09.md) · [Benchmarks](benchmarks-09.md) · [Relatório](report-09.md)

## Implementação 10/15 — concluída (A–H)

Relatório em `docs/report-10.md`, ferramentas em `docs/developer-tools-10.md`, medições em `docs/benchmarks-10.md`. Vitest 878 aprovados e 16 ignorados; Playwright 59 em série e 59 em paralelo. Nada foi commitado.

- Pendências reais: regressão de 2–6% com as ferramentas desligadas (resíduo de ~3% não isolado; ver benchmarks §1); itens de interface listados no relatório (§48–49).
- A auditoria complementar e a decisão sobre os gargalos estão registradas na implementação 11 abaixo.

## Implementação 11/15 — entrega funcional e validação

**Concluído**

- A (pendências da 10): timeline visual e grafo de espera (`components/DiagViews.tsx`); breakpoints que seguem edições e persistem em `kv` (`bp:<campanha>`); matriz de parâmetros (`lab/testing.ts` `planMatrix`/`runMatrix`, aba "Matriz"); ramificação de replay e inspeção anterior/próximo (`lab.worker` `branch`, `marks`). Desempenho: regressão de −4 a −6% (pre-10 contra pre-11). A sonda explica cerca de 4% do laço de CPU; o resto não foi isolado (`docs/benchmarks/ab-11-*.txt`). Autossuficiência: a política "demanda coordenada" para corretamente, mas o veredito continua NÃO autossuficiente (energia vem de núcleos finitos e não há consumidor terminal).
- B–E (motor): `packages/engine/src/challenges/`.
  - `core.ts`: tipos, RNG próprio, validadores e transformação de direção.
  - Um módulo por minijogo: snake, sokoban, tetromino, runes, mirrors, towers, circuits, sudoku, chess, life.
  - `artifacts.ts`: os 10 artefatos.
  - `system.ts`: `ChallengeSystem` (ciclo de vida, recompensas, recordes, histórico ≤ 50, Selo do Silêncio, `publicWorld` que oculta as runas).
  - Xadrez: perft confere (8902, 2039/97862, 43238). Os problemas são mate em exatamente 1, 2 e 3 lances.
- Integração:
  - `World.chal` e `WorldState.chal` (opcional).
  - `CONFIG.challenges`.
  - Evento `CHALLENGE`.
  - `CHAL_OBJECTIVES` + `world.chalObjective`.
  - 12 techs (categoria `desafios`).
  - Namespaces.
  - Documentação de toda a API em `api.ts`.
  - Ponte `runtime/challengeHost.ts`: move/can_move são roteados quando o aventureiro está num desafio; attack/collect são recusados lá dentro.
  - Save v12 (`CHAL_SAVE_VERSION`), gravado quando `world.chal` existe.
  - `snapshot.challenge` (visão segura).
  - `copyCampaign` remove as tentativas ativas.

**Retomada**

- Especificação integral restaurada. As 12 lições e as primeiras estratégias já existiam. Foram corrigidas quatro falhas da baseline, incluindo documentação de APIs e testes de restauração. Os eventos temporais de Tetraminós, Cerco e Ampulheta agora entram na agenda global.
- O Salão, os dez tabuleiros e o catálogo de artefatos usam comando autoritativo de campanha e dados do snapshot. Os cenários experimentais receberam seleção de seed, dificuldade, tabuleiro, artefato e limites. A trajetória desenhada pelo replay vem do `trace_value` do script.
- A jornada legítima saiu de campanha nova e venceu Câmara, Serpente, Circuitos e Cerco na seed 7. Chegou ao tick 549.948 com Coroa, Ampulheta, nove escamas e comparação isolada do ciclo hamiltoniano. A bateria de referência executou 48 casos em duas seeds, incluindo as seis famílias da Serpente.
- As 71 jornadas Playwright passaram em série e em quatro workers. O ajuste final da ramificação passou na suíte focada de 12 jornadas. A suíte com CPython teve 988 testes aprovados. Lint, TypeScript, formato e build passaram. As 21 capturas foram inspecionadas em três resoluções.
- A repetição isolada dos três casos legados que ultrapassaram 5% na triagem ficou entre −3,6% e −1,1%. A escala executou 32 agentes com 15 instalações e oito desafios ativos. Permanecem em aberto o resíduo histórico da 10, a autossuficiência industrial e variantes algorítmicas além da matriz medida.

**Próxima tarefa exata de validação:** comparar busca informada em Sokoban sob as mesmas câmaras e contrastar minimax próprio com a busca por tentativas no Xadrez. Manter a referência pré-11 para isolar o resíduo anterior. A implementação 12 depende de novo pedido.

[Contrato dos desafios](challenges-11.md) · [Balanceamento](balance-11.md) · [Benchmarks](benchmarks-11.md) · [Relatório](report-11.md)

## Implementação 12/15 — Academia Arcana

- A. Referência `tools/ref/pre-12.cjs` congelada e 988 testes com CPython reproduzidos antes de editar o motor.
- A VM mede passos, trabalho computacional e custos de API. Tentativas novas acumulam por aventureiro e guardam a contagem ao salvar. Registros anteriores conservam a marca de medição parcial.
- A Academia usa as lições do Grimório e o Juiz usa o mundo isolado do Laboratório. Estão implementados 40 contratos, 30 andares, seis provas, casos públicos depuráveis e recibos com fontes exatas no save v13. A jornada headless nova na seed 7 concluiu a Torre inteira.
- A cadeia renovável demonstrou carga arcana produzida a partir de zero núcleos iniciais e entregas no último terço de 36.000 ticks. A matriz independente cobre dez sementes.
- Validação de motor com CPython real, 1.040 testes aprovados. Playwright aprovado nas 75 jornadas com um worker e com quatro workers. Os 53 testes dedicados incluem a matriz de sementes e medições da Academia.
- Pendências de pesquisa. Medir aprendizagem com iniciantes, ampliar variações avançadas do catálogo e testar a cadeia acima da janela de 36.000 ticks.

[Academia](education-12.md) · [Juiz](judge-12.md) · [Balanceamento](balance-12.md) · [Benchmarks](benchmarks-12.md) · [Relatório](report-12.md)

## Implementação 13/15 — concluída (campanha Python encerrada)

Resumos em `docs/endgame-13.md` e `docs/genesis-13.md`.

**Feito (auditado em 2026-12-11)**

- A. Referência `tools/ref/pre-13.cjs`, `docs/benchmarks/pre-13.json` e baseline Vitest `pre-13-vitest.txt` (1.040 aprovados, 22 ignorados). Encerramento "Portal das Três Marcas" (`endgame.ts` `campaignRequirements`/`conclude`): três chefes + uma expedição concluída; Torre não é barreira. 11 contratos avançados em `education/catalog.ts` (`advancedContracts`).
- B. Abismo: `abyssFloor` reutiliza `generateValid`/`DungeonSystem` (`enterGenerated`), profundidade até 1.000.000, extração com recompensa pendente, derrota perde o pendente. Modificadores atuais: Névoa profunda, Rotas ponderadas, Caçada (3 de ~12).
- C. Boss Rush (três chefes) e Arena (4 encontros `arcane_*` em `encounters.ts`), dificuldades classic/endurance/master com suprimentos 9/5/3, recuperação parcial só na clássica, limite de equipe 1/2/4.
- D. Eventos (4 tipos, opt-in, relógio da campanha), 8 relíquias, ~45 conquistas derivadas do estado (`endgameAchievements`), New Game+ com 3 regras (`NG_RULES`, `origin`).
- E. Sandbox/editor (`apps/game/src/endgame/sandbox.ts`, Zod, mapa ASCII validado, `sandbox.worker.ts`).
- F. Gênesis (`apps/game/src/endgame/genesis.ts`): manifesto Zod, etapas run/buy/recruit/build/upgrade/stop/wait, gatilhos declarativos, scripts com hash, reinícios limitados, marcos I–VIII, janela de sustentabilidade. Referência só do modo Aprendiz (`GENESIS_BOOTSTRAP`).
- Save v14 (`ENDGAME_SAVE_VERSION`). UI: `EndgamePanel.tsx`, `EndgameExperiments.tsx`.
- G (parcial, 2026-12-11). Categoria `endgame` com 3 techs (`abyss_portal`, `endgame_combat`, `dynamic_events`) que antes vinham de graça com `dungeon_entry`; lições em `lessons13.ts`. Testes de interpretador real em `endgame/endgame.python.test.ts` (bloqueio, Abismo, Arena). Árvore conferida no navegador.
- Correção: `monsters.test.ts` e `encounters.balance.test.ts` iteravam os encontros `arcane_*` (só entram pelo Portal) e falhavam; agora filtram `endgameOnly`. Prettier aplicado em 28 arquivos.
- Validação: Vitest 1.071 aprovados, 22 ignorados; lint e typecheck limpos.

**Pendente**

- G. Objetivos de endgame e Playwright do endgame ainda faltam.
- B. Mais modificadores e elites.
- F. Referências Especialista/Mestre/Absoluto e prova integral.
- H. E2E, balanceamento, benchmarks, `balance-13.md`, `benchmarks-13.md`, `report-13.md`, `language-readiness.md`.

**Continuação (pedido "CONCLUSÃO DA IMPLEMENTAÇÃO 13/15")**

- Automação administrativa em Python: `runtime/adminHost.ts` (`has_tech`, `can_learn_tech`, `learn_tech`, `recruit_adventurer`, `get_registered_scripts`, `run_registered`, `get_script_state`, `stop_adventurer`). Só o líder administra; reinício do mesmo agente exige 100 ticks; tudo passa por `World.buy`/`GuildSession.recruit`/`run`. Registro `adminLog` (≤2000) com origem script/manifest/interface. Techs `admin_automation` (economia, 40) e `orchestration` (guilda, 120); lições em `lessons13.ts`; testes `adminHost.test.ts` (3).
- `genesis.ts`: scripts do manifesto entram em `guild.registry`; compras/recrutamentos do manifesto vão pelo host com origem `manifest`; relatório com tick por marco, contagens administrativas e `manualInterventions`. Profundidade: Especialista 6 marcos (até Combate), Mestre 7, Absoluto/Resistência 8. Limites até 20M ticks/50M instruções.

- Gênesis integral, seed 7, campanha nova, 0 intervenções (`endgame/genesisRefs.ts`, `GENESIS=1 npx vitest run apps/game/src/endgame/genesis.refs.test.ts`):
  - Especialista aprovado, tick 674.818, 8 agentes, Rei dos Slimes vencido pelo `stratH`.
  - Mestre aprovado, tick 682.818, labirinto (`evadeMaze`), 2 ouro ancestral.
  - Absoluto aprovado, tick 1.057.218: 32 agentes (ossos 4, cristais 4, núcleos 4, carga 1, gel 1, rações 1, colheita 16), todos ativos no último terço; janela de 180.000 ticks (30 min); 146 entregas, 7 colheitas de núcleos, energia +64/−68, mínimo 39, 0 compras; falha controlada (stop do agente 14 pelo manifesto) recuperada pelo coordenador. Marcos: Origem 2.400, Automação 166.400, Economia 533.218, Guilda 557.218, Infraestrutura 559.218, Combate 675.218, Exploração 683.218, Autonomia 1.057.218.
  - Achado: rações vão para a bolsa do operador (teto do item) e travavam a coleta; o operador agora bebe as poções no Campo de Treino (consumidor terminal legítimo).
- Critério de sustentabilidade novo em `genesis.ts`: janela 180k (Resistência 360k), 32 agentes com instruções no último terço, energia produzida e consumida, entregas, núcleos, ≥1 falha recuperada, sem compras, moedas ≥ início.

- Multi-seed (sem ajuste por seed; `GENESIS_MODE=<modo> GENESIS_SEEDS=... npx vitest run apps/game/src/endgame/genesis.refs.test.ts -t seed`):
  - Desenvolvimento 7/11/13: Aprendiz 3/3, Especialista 3/3, Mestre 3/3, Absoluto 3/3 (`docs/benchmarks/genesis-*-dev.jsonl`).
  - Avaliação 101–110 (Absoluto): 10/10 aprovadas, 32 agentes ativos no último terço, 138–147 entregas (`docs/benchmarks/genesis-absolute-eval.jsonl`).
  - Resistência (janela 360.000 ticks + regras `slow_respawn`, `closed_market`, `unstable_energy`): 3/3 (`docs/benchmarks/genesis-endurance.jsonl`).
  - Correções: script `COMPLETED` não interrompe mais gatilhos que outros agentes cumprem (`duration/resource/delivered/party`); labirinto usa a estratégia N da 07 (a fuga pura falhava na seed 11).
- Testes de manipulação em `genesis.test.ts`: estado injetado, script inexistente, regra desconhecida e variável `coins` não alteram o mundo.

- B (Abismo):
  - `ABYSS_MODIFIERS` (12, `endgame.ts`) com nível mínimo, pré-requisito (`needs`), exclusões e bioma; `pickAbyssModifiers` preserva os três sorteios originais. Efeitos em `dungeonSys.ts` (armadilhas, lava, veneno, passos, pressão, guarda arcana, resistência adaptativa), `world.act` (energia instável) e `suppliesLeft` (carga limitada).
  - 6 elites (`monsters.ts`, `elite_*`, IA do monstro base com parâmetros próprios) e 6 encontros `abyss_*` (endgameOnly). Andar de elite: dificuldade ≥ 11 e andar múltiplo de 5; vitória paga pendente +20 e volta ao checkpoint.
  - `abyss.test.ts`: compatibilidade em 9.600 andares (os 12 aparecem), 3.000 andares estruturais de 1.000 seeds (todos validados), efeitos observáveis, fluxo de elite.
  - `abyss.strategy.test.ts`: explorador H da 07 em Python decide descansar/descer/extrair. Medição (`ABYSS_SEEDS=1..10`, herói legítimo da 09 nível 39): 6/20 extrações (clássico 1/10, resistência 5/10); mortes por veneno e armadilhas nos andares 1–4. Achado de balanceamento pendente: estratégia dedicada com antídoto/poções ou ajuste dos primeiros andares. Dados em `docs/benchmarks/abyss-13.jsonl`.

- C (Arena/Boss Rush):
  - `endgame.combat.test.ts` substitui a cobertura removida dos testes comuns: a Arena clássica e a mestre percorrem `arcane_duel/pair/crossfire/wave` pelo Python (`enter_arcane_arena`, `continue_endgame`); cada uma das 6 elites abre no andar de elite e termina.
  - Medição em 10 seeds (`ENDGAME_SEEDS=1..10`, estratégia H genérica da 06, kit do `enc06.ts`, nível 10 na Arena e 14 no Rush): Arena clássica 10/10, resistência 10/10, mestre 0/10 (para na 3ª etapa); Boss Rush clássico 10/10, resistência 0/10, mestre 0/10 (para no 2º/3º chefe). Os modos difíceis exigem estratégias específicas de chefe, como na 07. Dados em `docs/benchmarks/endgame-combat-13.jsonl`.

- E:
  - Eventos: 8 (`ENDGAME_EVENTS`), com 4 novos e efeitos reais: escassez (insumos ×1,5 em `base.batchCost`), alteração comercial (venda −25%/compra +25% em `base.quote`), interrupção industrial (lotes ×1,5 em `job.due`), instabilidade de portal (descer exige 75% da vida). Continuam opcionais (`toggleEvents`).
  - NG+: 6 regras (`NG_RULES` + `NG_RULE_INFO` com efeito, impacto, desbloqueio e incompatibilidades). Novas: `guild_cap` (8 aventureiros), `scarce_resources` (gelatina −25%), `complex_expeditions` (labirinto +2). A UI do Legado mostra a ficha.
  - Relíquias: 8, auditadas (`endgame.rules.test.ts`: compra, elegibilidade, Lanterna, Âncora).
  - Contratos: 11 avançados com referência aprovada pelo juiz (`judge.test.ts`, 50 contratos).
  - Sandbox: editor espacial clicável (`MapEditor` em `EndgameExperiments.tsx`), sincronizado com o JSON e validado por `parseSandbox`.

- F:
  - `ENDGAME_OBJECTIVES` (9) em `objectives.ts`, concluídos por eventos do motor (`World.endgameObjective`): Portal, extração, andar 5, elite, Arena, Boss Rush, evento, relíquia, Gênesis. Mundos experimentais não recebem crédito. Painel lateral e log exibem os títulos.
  - Conquistas: 41 em `endgameAchievements` (faixa 30–50 do spec).
  - Console Gênesis: marcos com tick, contadores de administração e bloco de sustentabilidade (agentes ativos, entregas, núcleos, energia, compras, falhas recuperadas).
  - Lição `orchestration` ganhou bootstrap do manifesto e o padrão de resiliência.
  - Vitest completo: 74 arquivos, 1106 aprovados, 25 ignorados.

**Validação final (pedido "VALIDAÇÃO FINAL, BALANCEAMENTO DO ENDGAME E ENCERRAMENTO"), incrementos A–F**

- A. Auditoria:
  - Playwright completo antes das mudanças desta rodada, sem retries: 1 worker com 78 aprovados e 7 ignorados em 4,3 min; 4 workers com 78/7 em 1,5 min. Os 7 ignorados são galerias e capturas condicionadas por variável de ambiente, mais o teste de latência `perf.spec`.
  - O A/B iniciado em paralelo foi interrompido, porque a medição do Abismo disputava CPU. Precisa ser refeito com a máquina ociosa.
  - Gênesis ganhou contadores do último terço: entregas por receita, poções consumidas, golpes no Campo de Treino e coletas.
- B. Abismo:
  - Estratégias A–E estão em `balance/abyss13.ts`; harness em `abyss13run.ts` e `abyss13.balance.test.ts` (`ABYSS13=A,B,C,D,E`).
  - Instrumentação: dano por origem, itens, andar e causa da derrota, e o andar onde o explorador travou.
  - Causa-raiz das derrotas: o conjunto de conhecimentos da fixture não tinha `trap_disarm` nem `swift2`. Sem eles, o H da 07 não desarma armadilhas (o `interact` falha em silêncio).
  - Configurações de conhecimento comparadas:

    | Config.            | Conhecimentos                 | Sucesso por andar, níveis 1–5 |
    | ------------------ | ----------------------------- | ----------------------------- |
    | v1                 | `JOURNEY_TECHS`               | 68–80%                        |
    | v2 (`ABYSS_TECHS`) | v1 + `trap_disarm` + `swift2` | 94–97%                        |

  - O resolvedor de espelhos (D/E) cobre a maior parte das travas restantes.
  - Avaliação independente da estratégia E, seeds 101–120: alvo em 16/20 na clássica (8 andares) e 14/20 na resistência (6). Por andar: 97% nos níveis 1–5 e 95% nos níveis 6–11.
  - Nenhum ajuste em `CONFIG`.
  - Dados: `docs/benchmarks/abyss-strategies-13-{v1,v2,eval}.jsonl`.
- C. Arena e Rush:
  - Correção do motor 1: `rest()` e `craft` ficam bloqueados durante uma tentativa de Rush ou Arena (`World.sequenceLocked`), conforme o §20 do spec: recursos compartilhados por toda a sequência.
  - Correção do motor 2: quando o golpe final de um aliado encerra a luta, a etapa agora fecha no Portal do líder (`EndgameSystem.flushDeferred`). Antes, a tentativa ficava presa em `active`.
  - Famílias PD, MA e HY em `balance/arena13.ts`; harness em `arena13run.ts` e `arena13.balance.test.ts` (`ARENA13`, `ARENA13_PARTY`).
  - Resultado solo:
    - Rush resistência: MA 10/10.
    - Arena Mestre e Rush Mestre: todas as famílias perdem. A Arena cai na `arcane_wave` (4 inimigos) até no nível 18, com cerca de 75% dos telégrafos acertando.
  - Com equipe de 4 (o limite do modo):
    - Arena Mestre: H, MA e HY vencem 10/10; PD perde.
    - Rush Mestre: H, PD, MA e HY vencem 10/10.
  - Os encontros são praticamente determinísticos por seed: 1 resultado distinto em 10 seeds, como já se via na 06.
  - Dados: `docs/benchmarks/arena-13-{solo,party}.jsonl`.

- D. Jornada tradicional:
  - `session.journey13.test.ts` parte de `docs/benchmarks/journey-07-world.json`, gerado pela jornada legítima da 07 numa campanha nova.
  - Percurso: Imperador e Hidra, Portal, techs compradas, Abismo extraído (5 andares), Arena clássica, relíquia, NG+ (seed 113, duas regras) e os dois slots recarregados.
  - Relatório: `docs/benchmarks/journey-13.json`.
- E. Validação:
  - Gênesis Absoluto 101–110 repetido, 10/10, idêntico por seed (`genesis-absolute-eval-final.jsonl`).
  - Auditoria das poções: 2.370 de dano real e 65 poções na seed 7. A variante que ataca trava a cadeia e foi descartada.
  - Vitest: 1.112 aprovados e 25 ignorados. Diferencial CPython incluído.
  - Lint e typecheck limpos. A/B e Playwright em `benchmarks-13.md`.
- F. Documentos: `completion-13.md`, `report-13.md` (60 itens), `benchmarks-13.md`, `balance-13.md`, `endgame-13.md`, `genesis-13.md`, `language-readiness.md`, GDD, ARCHITECTURE.

**Próxima tarefa exata:** nenhuma dentro da 13. Pendências não bloqueantes estão em `report-13.md`, item 58.

## Implementação 14.0/15 — Arquitetura compartilhada

- A. Baseline congelada em `tools/ref/pre-14.0.cjs` antes do primeiro patch. 1.112 testes e 59 casos diferenciais aprovados com CPython 3.14.3.
- B–C. Catálogo em `packages/scripting/src/languages.ts`. O registro entrega o adaptador Python real. Save, Worker, guilda e editor recebem a identidade da campanha. O gerador anterior agora implementa o contrato cooperativo.
- D–E. O host usa o registro semântico e revalida conhecimento. A porta `invoke` faz conversão limitada. O inventário gerado contém 339 operações e 141 tecnologias. Custos e equivalência documentados.
- F–G. Watch, breakpoints, testes do Laboratório, biblioteca e replays passam pelos contratos. Save v14 continua válido. A interface mostra Guerreiro Python e as classes planejadas. Academia e Gênesis rejeitam incompatibilidades na entrada.
- H. 1.118 testes Vitest aprovados. Playwright aprovou 82 testes em série e em quatro workers, com sete exclusões e zero retries. Oráculo pré/pós sem diferença em seis cenários. As 22 execuções comparadas do Gênesis aprovam sem intervenção e repetem todos os campos disponíveis na referência. A/B, repetição dos casos limítrofes, preparação e escala têm registros próprios. Lint, typecheck, Prettier e build aprovados.

**Próxima tarefa autorizável:** definir o subconjunto JavaScript e a semântica de observação conforme `javascript-readiness.md`, após um novo pedido para a 14.1.

[Contrato](runtime-contract.md) · [Benchmarks](benchmarks-14.0.md) · [Relatório](report-14.0.md)

## Implementação 14.1/15 — JavaScript e Assassino

- A. Baseline `tools/ref/pre-14.1.cjs` e seis estados canônicos congelados antes do primeiro patch. Vitest pré-14.1 com 1.118 aprovações e CPython 3.14.3. O catálogo real do Juiz tem 50 contratos, segundo `education/catalog.ts` e `judge.test.ts`.
- A–C. Acorn 8.19.0 com perfil estrito ECMAScript 2024. VM em `packages/scripting/src/javascript/` com ambientes léxicos, gerador cooperativo, coleções privadas e controle de recursos. Primeira ação, pausa, cancelamento, conversões e replay JavaScript validados. As 339 entradas usam o adaptador de gameplay compartilhado.
- D–G. Sessão, Worker, classe Assassino, Monaco, biblioteca, save, Juiz, Sandbox, manifesto, depurador, watch, profiler e testes do Laboratório têm caminho JavaScript. E2E `javascript14.spec.ts` cobre criação, coleta, save/load, replay, Academia, breakpoint, watch observacional, step over, profiler, testes e erro de `const`.
- E–F. 50/50 contratos com referência JavaScript aprovada pelo juiz e Torre legítima até o andar 30 (`education/javascript.test.ts`). Correções desta rodada: explorador de criptas indexa objetos por célula (antes estourava instruções); cadeia renovável segue os tempos da referência Python; labirinto usa `mazeJavaScript` (porte manual do explorador adaptativo com duelo contra o Minotauro). Gênesis JavaScript: 4 modos × seeds 7/11/13 = 12/12, Absoluto 101–110 = 10/10, Aprendiz em `genesis.test.ts`.
- H. Vitest 1.210 aprovados, 29 ignorados (79 arquivos). CPython 59/59, Node 24.13.1 com 23 diferenciais + 12 isolamentos. Oráculo Python pré/pós-14.1: 6 cenários, zero diferença. Lint, typecheck, Prettier e build aprovados. Corrigido: `finally` com `return` engolia limites do host (`execution.ts`).
- Grimório JS (23 páginas, `lessonsJavaScript.ts`, 47 testes), Mentor JS (`mentor.ts`), aparência do Assassino (`ArenaScene.drawAssassin`) e log com a classe da campanha. 339/339 operações alcançáveis por JS (teste em `javascript.test.ts`). A/B Python −2,3% a +2,8%. Vitest final: 1.259 aprovados, 30 ignorados.
- Documentos: `javascript-{subset,runtime,api,equivalence}.md`, `balance-14.1.md`, `benchmarks-14.1.md`, `report-14.1.md`, `java-readiness.md`; seções 14.1 em GDD, ARCHITECTURE, runtime-contract, language-*.
- Pendências (relatório, item 78): estratégias JS de Imperador, Hidra, Abismo, Rush e Arena; jornada JS de 25 passos; páginas JS das 118 tecnologias restantes; `instanceof PyTuple` em `judgeCases.ts`; matriz de determinismo JS; Test262; capturas restantes.
- Próxima tarefa exata. Nenhuma dentro do pedido atual além das pendências acima. A 14.2 permanece fora do escopo.

[Relatório](report-14.1.md) · [Benchmarks](benchmarks-14.1.md)

## Conclusão da 14.1 — concluída

Pedido: completar a 14.1 (A→H) sem iniciar a 14.2.

- A. Feito. O juiz usa um contrato estrutural neutro (`education/returnedValue.ts`) e não depende mais de `PyTuple` (`judgeCases.sentBy`). A matriz de 339 operações está em `runtime/operationMatrix.test.ts`: 12 famílias, Python × JS, comparadas sem os campos de relógio. O número 51 nos documentos 13/14.0 contava a cadeia renovável duas vezes; o catálogo real tem 50 contratos.
- B. Feito. O grimório JS cobre as 141 tecnologias (`lessonsJavaScript.ts` + `lessonsJavaScriptGameplay.ts`). O teste exige cobertura total e ausência de marcadores Python. A validação de conhecimentos JS passou a tratar a variável do cabeçalho de `for...of` e os literais negativos como o Python trata (`frontend.ts`).
- C. Chefes JS em `balance/javascriptBosses.ts`, com a matriz em `docs/benchmarks/bosses-14.1.json`. O Slime corpo a corpo vence 0/10 em JS contra 10/10 em Python: as decisões são iguais, mas a temporização difere. O Abismo JS está em `abyssJavaScript`, com dados em `docs/benchmarks/abyss-js-14.1.jsonl` (3/10 alvo, sem derrota na clássica). A matriz de Arena e Rush é gerada em `docs/benchmarks/arena-14.1-*.jsonl`.
- Arena e Rush (família H, 10 sementes, `arena-14.1-*.jsonl`): o JS acompanha o Python, exceto na Arena Mestre solo (JS 10/10 contra Python 0/10) e no Rush Mestre (JS com média de 1,0 etapa contra 2,0 do Python). Em equipe, os dois vencem 10/10.
- D. A jornada `session.journeyJavaScript.test.ts` (`JOURNEY_JS=1`) parte de uma campanha nova e vai até o NG+, em 25 etapas aprovadas (`journey-js-14.1.json`). Os 10 minijogos têm referência JS aprovada pelo juiz (9 `desafio-*` + `rocket`).
- E. Test262 rev. 022c08cbd30f, 250 casos em `tests/test262`: 107 aprovados, 51 reprovados e 92 excluídos. O diferencial Node tem 37 programas e 22 recusas. `javascriptCleanup.test.ts` não deixa recursos órfãos.
- Determinismo: 17 cenários × 6 variantes iguais (`javascriptDeterminism.test.ts`, `determinism-js-14.1.json`).
- F (parcial): a guilda JS de 32 membros rodou 600 mil ticks sem erros (`guild-js-prolonged-14.1.json`); repetir a medição com a máquina ociosa. Gênesis JS dev: 15/15.
- G (parcial): `tests/e2e/javascript141.spec.ts` aprovado (2/2), com capturas `14.1-fixture-*`.
- F: Gênesis Absoluto 101–110 JS 10/10. A/B Python de −2,4% a +2,6%. Corrigido o crescimento de `RunStats.killedAt`; a guilda prolongada ficou estável.
- G: Vitest 1.559/0 falhas; Playwright 87 aprovados com 1 e 4 workers, 0 retries; lint, typecheck e Prettier limpos.
- H: `completion-14.1.md` e documentos atualizados.
- Estado: **14.1 concluída.**

## Estabilização final da 14.1

- A. Mesma amostra Test262, 110 aprovados, 48 reprovados e 92 excluídos. Os 51 casos originais têm decisão individual. Runtime `javascript-2` com o mesmo modelo `javascript-ast-1`.
- B. Tática JS física para o Rei validada em 20/20, incluindo dez seeds independentes. A diferença temporal do porte literal foi medida. Imperador e Hidra preservados.
- C. D do Abismo com planejamento público, mecanismos, duelo, consumíveis e extração. Melhora nas seeds de comparação. A distância na taxa de extração das seeds independentes entra na 14.8.
- D. Rede externa bloqueada em todos os E2E, com teste negativo. `killedAt` limitado por execução e com os objetivos preservados. Juiz neutro, catálogo de 50 contratos e 141 tecnologias em JS revalidados.
- E. 1.576 aprovações Vitest, 59 diferenciais CPython, 44 programas Node, 17 cenários de determinismo × 6 variantes, 15 aprovações Gênesis e Absoluto 101–110 aprovado. Jornada JavaScript até NG+ repetida. Playwright e medições no relatório.

[Relatório](report-14.1.md#estabilização-da-141) · [Dívida entre linguagens](cross-language-balance-debt.md)

## Implementação 14.2 — Java (classe Paladino) — concluída

- Runtime próprio em `packages/scripting/src/java/` (`java-1`, `java-ast-1`), com tipos estáticos, objetos, genéricos, coleções e exceções. 290 casos iguais ao JDK 21.
- 339 operações tipadas e alcançáveis; 141 tecnologias, 50 contratos, 30 andares, dez minijogos e dez artefatos em Java.
- Chefes 12/12 combinações, Gênesis 25/25, jornada de 25 etapas até o New Game+, guilda de 32 agentes por 600 mil ticks.
- Python e JavaScript preservados: A/B com variação máxima de +3,9%, dentro do ruído, Gênesis e determinismo com ticks idênticos.
- Decisões: nomes da API iguais aos das outras linguagens; contagem de instruções igual à do JavaScript; `HashMap`/`HashSet` em ordem de inserção; lista recebida em `Object` lida por `(List<Object>)`.

[Conclusão](completion-14.2.md) · [Relatório](report-14.2.md) · [Balanceamento](balance-14.2.md) · [Benchmarks](benchmarks-14.2.md) · [Preparação C#](csharp-readiness.md)

## Implementação 14.3 — C# (Feiticeiro) — concluída

- A. Baseline executável em `tools/ref/pre-14.3.cjs`, SHA-256 `a5cf0b8e200af343215b0b8c786e3a930613bb993d308c5d04071321ffa4623f`. Os seis casos do oráculo Python coincidem com `post-14.2.cjs`.
- A interface recebe apenas as integrações C# pedidas na especificação.
- A. Oráculo portátil C# 12 / .NET SDK 8.0.428 validou seis comportamentos de tipos de valor, reificação e captura antes da VM. Primeiro ataque, suspensão, cancelamento, replay e Juiz executados na sessão real.
- B/C parciais. Parser e compilador tipado próprios, custos `csharp-ast-1`, números inteiros exatos, matrizes, classes e structs, coleções e `Func` com captura de variáveis. O primeiro diferencial encontrou uma divergência de dimensão negativa constante, corrigida no compilador. E, F e H continuam em validação.
- 387 testes focados aprovados, incluindo 335 casos contra .NET, as 339 operações alcançáveis pelo compilador, contratos C# e despacho virtual. As cinco modalidades Gênesis passaram na seed 7. Absoluto e Resistência terminaram com 32 agentes, uma falha recuperada e zero intervenções. Novas seeds e suites completas aguardam evidência.
- Gênesis 25/25 nas seeds pedidas. Guilda 32/32 por 600 mil ticks. Matriz C# com 17 cenários e seis modos. Matriz de operações compartilhada com 12 famílias e compilação de 339/339 chamadas.
- Jornada tradicional com 25 etapas e New Game+ na seed 7. Abismo com três andares extraídos, Arena, relíquia e dois saves retomados. Três chefes em quatro estratégias somaram 120/120 vitórias C# nas seeds 41–50.
- Grimório 141/141. Torre 30/30 com recompensas e save. Playwright offline com quatro workers aprovou 101 testes e gerou três capturas do Feiticeiro.
- O Juiz aprovou todos os 50 contratos com casos ocultos, incluindo os dez minijogos. A forja validou dez artefatos. Sandbox, eventos, Watch puro e orçamento de memória foram verificados.
- O diferencial final teve 337 casos iguais ao .NET real. Vitest completo: 2.835 aprovados, 45 condicionais ignorados e zero falhas. TypeScript, ESLint e build aprovados.
- Revisão de 2026-12-14. A VM passou a `csharp-2` com custos `csharp-ast-1` iguais. Entraram genéricos do jogador, delegates, lambdas com bloco, funções locais, `ref`/`out`/`in`, operadores do jogador, propriedades virtuais, `is`/`as`, `?.`, interpolação, `catch when` e comparadores. Grimório e Mentor em C# próprio.
- Evidência final: 614/614 casos contra o .NET, 339/339 operações comparadas nas quatro linguagens, matrizes repetidas com os mesmos ticks, A/B ocioso entre −1,1% e +1,4%, Vitest com 3.146 aprovados e zero falhas, Playwright com 1 e 4 workers.

[Conclusão](completion-14.3.md) · [Relatório](report-14.3.md) · [Balanceamento](balance-14.3.md) · [Benchmarks](benchmarks-14.3.md) · [Preparação Go](go-readiness.md)

## Implementação 14.4 — Go (Necromante) — concluída

- Runtime próprio em `packages/scripting/src/go/` (`go-1`, `go-ast-1`): lexer, parser, verificador de tipos e VM cooperativa. Goroutines, canais, `select`, `WaitGroup`, `Mutex` e deadlock num agendador determinístico; só a goroutine principal age no mundo.
- 339 operações comparadas nas cinco linguagens, 141 páginas de Grimório, 50 contratos, Torre 30/30, dez artefatos.
- Gênesis 25/25 (Absoluto 101–110 incluso), chefes 120/120, Arena e Rush 50/50, Abismo 36/40, jornada até New Game+ em 1.463.604 ticks, guilda de 32 agentes por 600 mil ticks, determinismo 18 cenários × 6 variantes.
- Decisões: custo por instrução e por nó de expressão (a versão só por instrução deixava Go 2,8× mais barato e foi corrigida antes das matrizes); enums da API como `int`; maps em ordem de inserção.
- Pendente: comparação com o toolchain Go real (`GO_BIN`), que não estava instalado.

[Relatório](report-14.4.md) · [Subconjunto](go-subset.md) · [Runtime](go-runtime.md)

## Implementação 14.5 — C (Guardião) — concluída

- Runtime próprio em `packages/scripting/src/c/` (`c-1`, `c-ast-1`): pré-processador (`#include` e `#define` de objeto), parser, verificador de tipos LP64 e VM cooperativa. Memória virtual com blocos, ponteiros `{bloco, deslocamento}`, mapa-sombra e mapa de inicialização; comportamento indefinido detectado vira erro em português.
- 339 operações comparadas nas seis linguagens, 141 páginas de Grimório, 50 contratos, Torre 30/30, dez artefatos.
- Gênesis 25/25 (Absoluto 101–110 incluso), Abismo 36/40, jornada até New Game+ em 1.453.409 ticks no nível 81, guilda de 32 agentes por 600 mil ticks com zero erros, determinismo 18 cenários × 6 variantes (matriz das cinco linguagens 87/87).
- Chefes 80/120: Rei dos Slimes e Imperador Esqueleto 0/10 em corpo a corpo e defesa. Arena e Rush solo 20/30 (Rush mestre 0/10); grupo 20/20. Estratégias fiéis às Go; balanceamento não alterado. Registrado como dívida da 14.8.
- Decisões: `c-ast-1` = esquema de `go-ast-1` mais 1 unidade por volta de laço, biblioteca por 8 bytes e 4 unidades por linha impressa; enumeradores `PREFIXO_MEMBRO` como `int`; resultado anulável por ponteiro de saída (`bool f(..., T *out)`).
- Pendente: oráculo com compilador real (`C_CC`), que nunca rodou por falta de gcc ou clang nesta máquina.

[Relatório](report-14.5.md) · [Subconjunto](c-subset.md) · [Runtime](c-runtime.md) · [Memória](c-memory.md)

## Implementação 14.6 — C++ (Arquimago) — concluída

- Runtime próprio em `packages/scripting/src/cpp/` (`cpp-1`, `cpp-ast-1`): lexer, parser, verificador com templates instanciados na compilação e VM geradora. Classes, herança, polimorfismo, referências, ponteiros, sobrecarga, namespaces, exceções, `new`/`delete` e biblioteca padrão. Memória virtual com RAII; uso depois de destruir, `delete` duplo e vazamento detectados.
- 339 operações na matriz das sete linguagens, 141 páginas de Grimório, Mentor, 50 contratos, Torre 30/30, dez artefatos, nove minijogos.
- Gênesis 25/25 (Absoluto 101–110 incluso), Abismo 36/40, jornada até New Game+ em 1.480.820 ticks no nível 81, guilda de 32 agentes por 600 mil ticks com zero erros, determinismo 18 cenários.
- Chefes 100/120 (Rei dos Slimes 0/10 em corpo a corpo e defesa). Arena e Rush solo 20/30 (Rush mestre 0/10); grupo 20/20. Estratégias portadas das C; balanceamento não alterado. Dívida da 14.8.
- Pendente: oráculo com compilador real (`CPP_CXX`), que não rodou por falta de g++ ou clang.

[Relatório](report-14.6.md) · [Subconjunto](cpp-subset.md) · [Runtime](cpp-runtime.md)

## Implementação 14.7 — Rust (Cavaleiro Rúnico) — concluída

- Runtime próprio em `packages/scripting/src/rust/` (`rust-1`, `rust-ast-1`): lexer, parser, verificador semântico/de tipos, borrow checker estático (`borrow.ts`) e VM cooperativa. Ownership, moves, `Copy`, `let mut`, empréstimos `&T`/`&mut T` (exclusividade + NLL por bloco), lifetimes (sem referências pendentes), structs, enums, traits, generics com bounds, `match`, `Option`/`Result`/`?`, closures, iteradores, `Box<T>` e `Drop` LIFO determinístico. `unsafe` e APIs de host recusados com `unsupported`.
- Oráculo diferencial validado contra `rustc 1.100.0` real (12/12 idênticos + 18/18 `unsupported`).
- 339 operações na matriz das oito linguagens, 141 páginas de Grimório, Mentor (15 dicas), 50 contratos, Torre 30/30, dez artefatos, nove minijogos.
- Gênesis 25/25 (Absoluto 101–110 incluso), Abismo 36/40, chefes 120/120, Arena e Rush 50/50, jornada até New Game+ em 1.469.056 ticks no nível 82, guilda de 32 agentes por 600 mil ticks com zero erros (11,96 s), determinismo 17 cenários.
- Dívida de calibração de ticks computacionais (`rust-ast-1` em laços/funções) e todas as pendências anteriores preservadas para a 14.8.

[Relatório](report-14.7.md) · [Subconjunto](rust-subset.md) · [Runtime](rust-runtime.md)
