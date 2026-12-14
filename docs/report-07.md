# Relatório final — implementação 07/15 (masmorras, exploração, labirintos e algoritmos)

Data: 2026-12-10. Todos os números vêm dos arquivos citados; nada estimado.

## Contrato temporal do combate em masmorra (decisão de design)

Medido no código e instrumentado em `apps/game/src/balance/mino07.ts`:

1. O efeito de uma ação aplica-se no início da chamada; o aventureiro fica ocupado pela duração (ataque 100 ticks, habilidades 30–40, esquiva 15, passo ~12).
2. O telégrafo é observável a partir do tick em que começa (`get_enemy_behavior`, `get_attack_cells`, `get_attack_impact_tick`).
3. A esquiva protege imediatamente (`inv = tick + 40`, alcance 2, recarga 120).
4. Não há reação automática: cada instrução do jogador custa 1 tick, chamada 2, sensor 1. Uma decisão Python razoável custa 50–170 ticks; a latência medida entre ver o aviso e pedir a esquiva foi mediana 70–110 e p90 ~190 ticks.

Por isso o aviso do Minotauro de 50 ticks era impossível de reagir por código (falhas classificadas `nao_observou`/`sem_reacao`). Varredura de aviso 50/150/250/350/450 e recuperação 90/150/200/300 (sementes 1–5): aviso longo sozinho deixava o ingênuo vencer (aviso 250 + recuperação 90: ingênuo 5/5). Ajuste conjunto final em `config.ts` (`CONFIG.dungeon.minotaur`): vida 260→380, dano 38→75, aviso 50→250, recuperação 90→200.

## 34 pontos

1. **Estado A–H.** Todos entregues, com limitações nos itens 4, 15 e 25. Rastreabilidade: tabela de requisitos em `docs/PROGRESS.md` (blocos "Feito até aqui" e "Finalização 07").
2. **Auditoria da 06.** Encontros e chefes funcionam; a garantia de balanceamento da 06 continua passando (`encounters.balance.test.ts`, `docs/balance-06.md` regenerado com valores inalterados). Não havia estratégia corpo a corpo viável contra nenhum chefe.
3. **Correções.** Ver item 31.
4. **Estratégias contra chefes** (`docs/balance-07-bosses.md`, kit raro +2/+3, sementes 1–5, níveis 8/10/12). Rei dos Slimes: híbrido Y 5/5 e mágico H 5/5 em todos os níveis. Imperador Esqueleto: só H (5/5 no nível 8, 0/5 no 10, 5/5 no 12: a vitória depende do nível de forma não monótona, não investigado). Hidra Ancestral: H 5/5 em todos; Y 5/5 só no 10; S (corpo a corpo sincronizado) 5/5 só no 12. G (corpo a corpo tático da 06) 0/5 contra todos. Varredura do aviso dos chefes (×2/×2,5/×3) revertida: ×3 quebrava a garantia da magia no Rei (nível 6) e não salvava o Imperador. **Meta "≥2 famílias por chefe" não atendida para o Imperador** (só magia) e parcialmente para a Hidra.
5. **Progressão legítima.** `session.journey.test.ts` (06: campanha nova até vitória no treino) e novo `session.journey07.test.ts`: campanha nova, 24 ciclos de produção, fecho de `dungeon_entry` comprado pela árvore, cripta explorada por um script só com as techs adquiridas (900 passos, 48 células descobertas, nenhum objetivo de mapa). Não chega a chefe nem ao labirinto (lacuna).
6. **Geradores.** Determinísticos por semente, `genVersion` 2; cripta (salas+corredores, portas/chaves, runas), cristal (terreno ponderado, placas, espelhos), labirinto (DFS iterativo, árvore perfeita). Validador por espaço de estados.
7. **Tamanhos.** Labirinto 5/7 com `maze_craft`; 9 e 11 exigem `maze_large`, 15 exige `maze_huge` (as duas custam ouro ancestral). Cripta/cavernas 21×15.
8. **Biomas.** 3, com regras diferentes (item 6).
9. **Terrenos.** Pedra, parede, entulho (2×), gelo, veneno, lava, água rasa, ponte, porta, portal.
10. **Mecânicas espaciais.** Portas e chaves (`interact(id)`), placas, portais, armadilhas (espinhos, fogo, runa anunciada, dardos, piso instável, barreira temporizada), enigmas (circuito de runas, câmara das placas, espelhos), Minotauro. Testes em `dungeonMech.test.ts`.
11. **Névoa.** Desconhecido/descoberto/visível; paredes bloqueiam a visão. Verificada no navegador: células não vistas ficam pretas (`docs/screenshots/impl07-01-cripta-nevoa.png`, `impl07-03-cavernas-exploracao.png`).
12. **Sensores.** Só devolvem células vistas/descobertas e cópias; `None` fora da masmorra. Mapa real nunca vai ao interpretador nem à UI.
13. **Funções.** API de exploração documentada em `api.ts`; nenhuma das proibidas existe (`solve_maze`, `find_shortest_path`, `auto_explore`, `find_hidden_treasure`, `avoid_all_traps`, `solve_puzzle`). Doc de `attack/collect/move` corrigida (devolvem `None`).
14. **Estruturas Python.** Builtins `min/max/abs/sum/sorted/list/tuple/str`, métodos de lista, recursão com tech própria (limite 128). Recursão mútua, DFS recursiva e helper profundo comparados com Python 3.14 real (`python-diff.test.ts`).
15. **Minotauro.** Contrato e ajuste acima. Duelo nível 8 peças básicas, sementes de validação 11–20 (`docs/balance-07-minotaur.md`): ingênuo I 2/10 (morre 7), corpo a corpo J 9/10 (0 mortes, ~98% dos avisos evitados), defensivo K 7/10, mágico L 1–2/10 (8/10 no nível 12), híbrido N 5/10. Labirinto completo (sementes 21–30): N 8/10 nível 8 básico, 10/10 nos níveis 10 e 12. **Fuga M 0/10** (morre 10/10): o labirinto é árvore perfeita e o Minotauro fica no único caminho. A meta de ~80% para a estratégia integrada foi atingida no labirinto (N 8/10), não no duelo isolado (5/10).
16. **Ouro ancestral.** Recurso do tesouro do labirinto; usado nas techs de labirintos maiores.
17. **Economia dos labirintos.** `create_maze` consome essência corrompida (atômico, sem rerrolar via save/load); reuso com custo, limite 3, mesma topologia, tesouro novo uma vez.
18. **Equipamentos.** 5 de exploração (`arcane_lantern`, `explorer_boots`, `cartographer_amulet`, `labyrinth_armor`, `minotaur_ring`), nos slots existentes, com receitas.
19. **Tecnologias.** 13 novas (categorias algoritmos e masmorras).
20. **Lições.** 13 (`lessons07.ts`), cada exemplo roda com o fecho de pré-requisitos.
21. **Objetivos.** 15 de masmorra (`dun: true`), por resultado.
22. **Resultados de busca** (`docs/balance-07.md`, 40 sementes, custo real × oráculo Dijkstra do motor): Cripta E/F/G ótimas 24/28, 24/26, 24/26. Cristal (ponderado) BFS 11/22, Dijkstra 19/22, A* 20/22. Heurística do A* (Manhattan × menor custo conhecido) é admissível no grafo 4-vizinhos do script; não seria com portais, que nenhuma das três estratégias usa. Por que Dijkstra/A* não batem sempre o oráculo não foi isolado.
23. **Validação de sementes.** 1000 sementes (cripta 300, cristal 300, labirinto 5/7/9/11/15 × 80): 0 falhas, 0,66 s.
24. **Balanceamento de exploração** (10 sementes, nível 8): H conclui Cripta 9/10, Cavernas 8/10, Labirinto 7/10. A–G não concluem quase nada (morrem para o Minotauro ou não acham o objetivo); isso é intencional, pois busca sem interação com o mundo não basta.
25. **Benchmarks** (`docs/benchmarks-07.md`). Exploração 0,13–0,29 milhão de instruções/s; pior expedição 160 ms. Geração 1362–6793/s. Legado: −0,1% a −10,5% contra a 06 (pior: habilidades em treino); causa do resíduo não isolada.
26. **Determinismo.** `session.skip.test.ts`: cripta e labirinto com Minotauro, sementes 1–3, lotes 1/8/100/5000 com salto × tick a tick: estado idêntico; teste extra garante que os scripts se movem na janela.
27. **Saves.** v9 (`migrateV8`), cadeia v1→v9 coberta; `dungeons.persist.test.ts` (migração, expedição em andamento sem rerrolar, saves adulterados recusados).
28. **Testes.** Ver o bloco "Execução final" abaixo.
29. **Lint, typecheck e build.** Ver o bloco "Execução final" abaixo.
30. **Evidência visual.** `docs/screenshots/impl07-01..03` (SHOTS=1 em `tests/e2e/dungeons.spec.ts`), todas de **save semeado** (todas as techs, nível 8), não de progressão legítima. Labirinto e Minotauro sem captura.
31. **Bugs corrigidos.** `get_objects()` escondia saída/entrada; labirinto concluía sem o tesouro; helper dentro de recursão travava em 40; armadilha podia cobrir a entrada; `dodge()` não funcionava em masmorra; `reuseBlock` checava tech inexistente; objetivos de masmorra avaliados a cada passo (regressão de até −24%); doc de retorno de `move/attack/collect`.
32. **Limitações.** Imperador só por magia; Hidra viável por outras famílias só em níveis isolados; fuga inviável no labirinto; duelo do híbrido 5/10; resíduo de performance; jornada legítima não chega ao labirinto/chefe; capturas de save semeado; o painel de masmorras fica abaixo da dobra na tela 1440×860.
33. **Pendências.** Decisão pendente sobre os itens de 32; isolar o resíduo de −10%; captura do labirinto.
34. **Recomendação para a 08.** Antes de começar: decidir a viabilidade corpo a corpo dos chefes (provavelmente um aviso maior só para golpes de área, medido com `bosses07.balance.test.ts`) e fechar o resíduo de performance, porque mais um contexto de jogo pioraria os dois.

## Execução final

Saída real, 2026-12-10:

- `pnpm test`: 45 arquivos passando, 6 ignorados; 730 testes passando, 10 ignorados. Os ignorados dependem de variável de ambiente não ativada nesta execução (`BALANCE`, `BENCH`, `BENCH07`) e **não contam como aprovados**. O diferencial contra Python real rodou (Python 3.14.3 presente).
- Relatórios com `BALANCE=1`/`BENCH07=1` rodados à parte nesta etapa (geraram `balance-06`, `balance-07`, `balance-07-minotaur`, `balance-07-bosses` e `bench-07.json`).
- `pnpm -r typecheck`: limpo nos 3 pacotes. `pnpm lint`: limpo (depois de corrigir um `no-useless-assignment` em `mino07.ts` e formatar 7 arquivos).
- `pnpm build`: ok (aviso de chunk > 4000 kB, já existente).
- Playwright serial (`--workers=1`): 34 passando, 6 ignorados (perf e galerias, sob variável de ambiente), 2,6 min. Paralelo (`--workers=4 --fully-parallel`): 34 passando, 6 ignorados, 1,1 min. Sem retries, rede externa bloqueada e verificada vazia em `dungeons.spec.ts`.

## Estabilização final da 07

As tabelas A–H acima registram a entrega anterior. A intervenção A–G veio depois.

| Incremento                   | Resultado                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A · Referência               | Código anterior congelado em `tools/ref/pre-07-final.cjs` para os cenários legados. Duelo, exploração adaptativa, fuga, busca, produção, treino, habilidades e crafting foram repetidos em harnesses de referência. Cenários semeados e campanha nova têm registros independentes.                                                                                                                           |
| B · Chefes                   | Corpo a corpo inteligente, corpo a corpo defensivo, magia e híbrido venceram 10/10 por chefe no kit pré-chefe, níveis 8, 10 e 10. O ingênuo venceu 0/10. O Imperador ganhou recuperação vulnerável e tempo para tratar guardiões. A Hidra ganhou alcance menor e melhor distribuição das cabeças, com regeneração mais lenta e independente. O Rei manteve o balanceamento e ganhou um script físico viável. |
| C · Evasão                   | M e fuga simples venceram 16/20 mapas classificados sem abates, nível 8. N concluiu 26/30 no total. O gerador v3 mantém corredores e inclui ciclos, patrulha local e um oráculo de ida e volta fora da percepção. Validador estrutural passou em 1.000 sementes. Save v9 e mapas v2 sobreviveram à carga e ao reuso pela topologia salva.                                                                    |
| D · Performance              | Otimização dos objetivos pendentes, gargalo observado nos perfis de treino, habilidades, efeitos e crafting. Os quatro ganharam 20% a 27% contra o início desta estabilização. CPU e Slime ficaram ~7% abaixo da 06 no mesmo A/B. Labirinto N ficou ~25 ms mais lento por expedição medida. A geração de um labirinto 7 passou de ~0,12 a ~0,29 ms.                                                          |
| E · Progressão               | Campanha íntegra desde o primeiro ataque até a vitória e recompensa do Rei, catalisadores, essência, criação e conclusão de labirinto por evasão, ouro ancestral, volta à produção e reuso. Scripts Python e compras por `Session.buy`.                                                                                                                                                                      |
| F · Interface                | Painel de combate/expedição começa na área visível da aba Personagem. A arena acompanha o tamanho disponível. Navegação superior quebra linha quando necessário, vida e mana continuam no topo e o carregamento aguarda o primeiro snapshot. O detalhe do Minotauro segue a linha de visão. Layout verificado nas três resoluções solicitadas.                                                               |
| G · Arquitetura e regressões | Contrato de `move`, `attack` e `collect` confirmado como `None`. Testes cobrem recuperação, regeneração, percepção, busca, retorno à patrulha, persistência, progressão, layout e equivalência de saltos. Auditoria de estado, relógio, concorrência, reservas, memória e IDs em [ARCHITECTURE.md](ARCHITECTURE.md#auditoria-para-múltiplos-aventureiros).                                                   |

Kits, parâmetros antes/depois, resultados por semente, limites e taxas de cada estratégia em [balance-07.md](balance-07.md#estabilização-final-chefes-e-evasão). Profiling, dispersão e benchmarks no mesmo ambiente em [benchmarks-07.md](benchmarks-07.md#estabilização-final-da-07).

### Jornada sem injeções

Semente de campanha 7, 100 ticks/s. Marcos do ledger em [journey-07-final.json](benchmarks/journey-07-final.json). A sessão terminou no nível 79. O roteiro usa produção repetida para financiar 70 conhecimentos. O nível alto e os tempos medidos descrevem este roteiro, sem prescrever um estágio de progressão para o jogador.

| Marco                                | Tick                  | Tempo simulado                    |
| ------------------------------------ | --------------------- | --------------------------------- |
| Primeiro ataque / primeira coleta    | 100 / 1.600           | 1 s / 16 s                        |
| Automação e arena 2×2                | 13.600                | 2 min 16 s                        |
| Primeiros ossos / cristais           | 177.016 / 232.907     | 29 min 30 s / 38 min 49 s         |
| Primeiros núcleos / runas            | 340.227 / 1.166.613   | 56 min 42 s / 3 h 14 min 26 s     |
| Kit fabricado e acesso ao Rei        | 1.231.410             | 3 h 25 min 14 s                   |
| Vitória e receita da Coroa           | 1.232.646             | 3 h 25 min 26 s                   |
| Catalisadores / essência             | 1.233.146 / 1.245.140 | 3 h 25 min 31 s / 3 h 27 min 31 s |
| Entrada no labirinto                 | 1.245.200             | 3 h 27 min 32 s                   |
| Primeiro ouro ancestral              | 1.250.266             | 3 h 28 min 23 s                   |
| Retorno à arena / retorno à produção | 1.252.766 / 1.262.766 | 3 h 28 min 48 s / 3 h 30 min 28 s |
| Reutilização                         | 1.262.826             | 3 h 30 min 28 s                   |

O roteiro fabricou e equipou Cajado Arcano, Armadura de Cristal e Escudo Rúnico, todos +0. Fabricou três poções de vida superiores, duas de mana e dois antídotos. Produziu 11.105 moedas, 7.358 gelatinas, 240 ossos, 241 cristais, 30 núcleos, 8 runas, 15 catalisadores, 6 essências e 2 de ouro ancestral. Consumiu 7.981 moedas, 726 gelatinas, 239 ossos, 157 cristais, 10 núcleos, 3 runas, 15 catalisadores e 3 essências entre criação e reuso. A expedição terminou sem abater o Minotauro. O headless levou cerca de 0,15 s de execução da simulação nesse computador. O tempo real de aprendizado e jogo humano não foi estimado.

### Evidências visuais

Capturas reais do navegador em 1440×860. Chefes com posição inicial semeada. O golpe físico e o telégrafo resultam do motor e do script executado. Minotauro em fixture especializada de posicionamento. Aviso e fuga foram executados pelo motor. As três capturas da jornada exibem estados de save do roteiro headless legítimo.

- [Rei dos Slimes](screenshots/impl07-final-rei-dos-slimes.png), [Imperador Esqueleto](screenshots/impl07-final-imperador-esqueleto.png) e [Hidra Ancestral](screenshots/impl07-final-hidra-ancestral.png). Combate adjacente e aviso em andamento.
- [Minotauro anunciado](screenshots/impl07-final-minotauro-aviso.png) e [evasão](screenshots/impl07-final-minotauro-evasao.png). Após dois movimentos do script, o painel indica que o Minotauro está fora de vista.
- [Entrada e painel corrigido](screenshots/impl07-final-labirinto-entrada.png), [tesouro e ouro ancestral](screenshots/impl07-final-labirinto-tesouro.png) e [retorno à produção](screenshots/impl07-final-labirinto-retorno.png).

### Limites remanescentes

A meta de 80% vale para os mapas classificados e para o kit avaliado. Dois terços dos mapas 7 da amostra receberam classificação. As variantes com memória e replanejamento terminaram menos expedições do que M. O duelo mudou com a topologia. J mantém 8/10, ante 9/10. K caiu a 3/10. A jornada mede um caminho até o primeiro chefe e o primeiro labirinto. Os chefes posteriores permanecem demonstrados em cenários semeados com equipamentos acessíveis. O custo extra de geração fica abaixo de 1 ms por mapa na mediana do maior tamanho medido. CPU puro e slime ainda merecem observação no orçamento de performance da etapa seguinte.

A especificação da 08 pode partir desta base quando solicitada. Antes de implementar concorrência, definir a autoridade do estoque, o desempate de eventos no relógio global e o contrato de persistência. Duplicar `World` para cada aventureiro multiplicaria relógios, snapshots e fontes de verdade.

### Validação executada

- Vitest: 738 aprovados, incluindo 59 diferenciais com Python 3.14.3. Os 12 casos opcionais usam variáveis de ambiente e foram executados em separado com `BALANCE`, `BALANCE_FINAL`, `BENCH` e `BENCH07`. Na rodada opcional combinada de balanceamento e benchmark legado, 31 testes passaram. O benchmark estendido passou nas dez execuções A/B.
- Playwright: 35 aprovados em série e 35 em paralelo com quatro workers, sete opcionais fora da execução padrão e zero retries. A galeria final passou em execução própria. O teste de latência a 16× registrou 1.600 ticks/s, pausa entre 17 e 27 ms e nenhuma tarefa principal acima de 50 ms. Os cenários offline bloqueiam requisições externas e verificam que o jogo não as tentou.
- TypeScript nos três pacotes e build Vite aprovados. O build mantém o aviso de tamanho do bundle principal. No ambiente de execução, usei os binários locais de Node diretamente, pois o pnpm do host tentava reinstalar a árvore de dependências.
- Lint ESLint e verificação Prettier executados sobre a árvore final.
