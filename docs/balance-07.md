# Balanceamento 07 — exploração, busca e masmorras

Gerado por `BALANCE=1 npx vitest run apps/game/src/balance/dungeons.balance.test.ts`. Estratégias A–H são programas Python reais executados pelo interpretador do jogo (`apps/game/src/balance/strategies07.ts`). Cenário **semeado**: todos os conhecimentos, nível 8, sem peças, mochila vazia (exceto onde indicado). **Não é progressão legítima.** Labirinto: `create_maze(7)`. 10 sementes por célula. Mediana (mín–máx).

Custos: _ticks_ = tempo total de jogo (movimento + instruções + sensores + esperas); _custo de terreno_ = soma dos custos de movimento; _instr._ = passos do interpretador.

## Crypt

| Estratégia                        | Concluiu | Morreu | Ticks  | Movimentos | Inválidos | Custo de terreno | Dano | Descoberto % | Instr. | ms  | Motivos de falha       |
| --------------------------------- | -------- | ------ | ------ | ---------- | --------- | ---------------- | ---- | ------------ | ------ | --- | ---------------------- |
| A — Movimento ingênuo             | 0/10     | 4/10   | 76310  | 2142       | 0         | 25704            | 29   | 61           | 27011  | 39  | armadilhas 4, portas 6 |
| B — Seguir a parede (mão direita) | 0/10     | 0/10   | 108032 | 3000       | 0         | 36000            | 0    | 48           | 36011  | 54  | portas 10              |
| C — DFS iterativo (pilha)         | 1/10     | 4/10   | 10283  | 104        | 0         | 1248             | 110  | 80           | 4293   | 15  | armadilhas 4, portas 5 |
| D — DFS recursivo                 | 1/10     | 4/10   | 9634   | 104        | 0         | 1248             | 98   | 80           | 3346   | 27  | armadilhas 4, portas 5 |
| E — DFS + BFS de volta            | 0/10     | 4/10   | 15628  | 114        | 0         | 1368             | 131  | 80           | 6128   | 22  | armadilhas 4, portas 6 |
| F — DFS + Dijkstra de volta       | 0/10     | 4/10   | 18056  | 114        | 0         | 1368             | 138  | 80           | 6929   | 26  | armadilhas 4, portas 6 |
| G — DFS + A* de volta             | 0/10     | 4/10   | 18761  | 114        | 0         | 1368             | 106  | 80           | 7009   | 26  | armadilhas 4, portas 6 |
| H — Exploração adaptativa         | 9/10     | 1/10   | 48809  | 144        | 1         | 1728             | 72   | 100          | 22007  | 111 | armadilhas 1           |

## Crystal

| Estratégia                        | Concluiu | Morreu | Ticks  | Movimentos | Inválidos | Custo de terreno | Dano | Descoberto % | Instr. | ms  | Motivos de falha                                     |
| --------------------------------- | -------- | ------ | ------ | ---------- | --------- | ---------------- | ---- | ------------ | ------ | --- | ---------------------------------------------------- |
| A — Movimento ingênuo             | 0/10     | 7/10   | 57400  | 38         | 0         | 462              | 157  | 39           | 27011  | 23  | lava 5, objetivo_nao_encontrado 3, armadilhas 2      |
| B — Seguir a parede (mão direita) | 1/10     | 1/10   | 108032 | 3000       | 0         | 36000            | 0    | 25           | 36011  | 47  | lava 1, objetivo_nao_encontrado 8                    |
| C — DFS iterativo (pilha)         | 3/10     | 2/10   | 8435   | 51         | 1         | 636              | 93   | 83           | 3469   | 10  | objetivo_nao_encontrado 4, armadilhas 2, navegacao 1 |
| D — DFS recursivo                 | 1/10     | 0/10   | 5910   | 63         | 2         | 846              | 62   | 72           | 2007   | 13  | objetivo_nao_encontrado 8, navegacao 1               |
| E — DFS + BFS de volta            | 0/10     | 5/10   | 13180  | 102        | 1         | 1350             | 155  | 83           | 5160   | 17  | objetivo_nao_encontrado 4, armadilhas 5, navegacao 1 |
| F — DFS + Dijkstra de volta       | 0/10     | 5/10   | 14356  | 102        | 1         | 1332             | 155  | 83           | 5338   | 19  | objetivo_nao_encontrado 4, armadilhas 5, navegacao 1 |
| G — DFS + A* de volta             | 0/10     | 5/10   | 14430  | 102        | 1         | 1332             | 155  | 83           | 5339   | 19  | objetivo_nao_encontrado 4, armadilhas 5, navegacao 1 |
| H — Exploração adaptativa         | 8/10     | 1/10   | 27572  | 88         | 0         | 1164             | 93   | 96           | 11558  | 42  | armadilhas 1, limite_ticks 1                         |

## Maze

| Estratégia                        | Concluiu | Morreu | Ticks  | Movimentos | Inválidos | Custo de terreno | Dano | Descoberto % | Instr. | ms  | Motivos de falha                     |
| --------------------------------- | -------- | ------ | ------ | ---------- | --------- | ---------------- | ---- | ------------ | ------ | --- | ------------------------------------ |
| A — Movimento ingênuo             | 0/10     | 10/10  | 64419  | 278        | 2         | 3336             | 160  | 15           | 28256  | 29  | combate 10                           |
| B — Seguir a parede (mão direita) | 0/10     | 10/10  | 127731 | 104        | 8         | 1248             | 160  | 68           | 57017  | 49  | combate 10                           |
| C — DFS iterativo (pilha)         | 0/10     | 2/10   | 3239   | 28         | 4         | 336              | 0    | 20           | 1253   | 4   | combate 2, objetivo_nao_encontrado 8 |
| D — DFS recursivo                 | 0/10     | 2/10   | 8084   | 41         | 8         | 492              | 0    | 39           | 2637   | 20  | objetivo_nao_encontrado 8, combate 2 |
| E — DFS + BFS de volta            | 0/10     | 6/10   | 8068   | 52         | 11        | 624              | 160  | 40           | 3239   | 12  | combate 6, objetivo_nao_encontrado 4 |
| F — DFS + Dijkstra de volta       | 0/10     | 6/10   | 8068   | 52         | 11        | 624              | 160  | 40           | 3239   | 12  | combate 6, objetivo_nao_encontrado 4 |
| G — DFS + A* de volta             | 0/10     | 6/10   | 8068   | 52         | 11        | 624              | 160  | 40           | 3239   | 12  | combate 6, objetivo_nao_encontrado 4 |
| H — Exploração adaptativa         | 7/10     | 3/10   | 64579  | 272        | 8         | 2964             | 140  | 100          | 26593  | 145 | combate 3                            |

## Navegação em mapa conhecido (fase 2 de E–G)

Fase 1 idêntica (DFS iterativo, evita lava). Fase 2: do ponto onde o DFS termina até a saída (se descoberta) ou a célula mapeada mais distante, planejando só sobre o mapa que o próprio script construiu. Oráculo = Dijkstra do motor sobre as células descobertas (ignora portais e escorregões, como o modelo dos scripts). Heurística do A*: Manhattan × menor custo conhecido — admissível no grafo 4-vizinhos do script; **não** seria admissível com portais (teletransporte barato) nem modela escorregões no gelo, por isso nenhum dos três os usa. 40 sementes por bioma; só as que tiveram fase 2.

| Bioma   | Estratégia                  | Execuções | Custo real (mediana) | Oráculo (mediana) | Real = ótimo | Expansões (mediana) | Ticks da fase 2 (mediana) |
| ------- | --------------------------- | --------- | -------------------- | ----------------- | ------------ | ------------------- | ------------------------- |
| Crypt   | E — DFS + BFS de volta      | 28        | 120                  | 132               | 24/28        | 53                  | 5034                      |
| Crypt   | F — DFS + Dijkstra de volta | 26        | 120                  | 132               | 24/26        | 49                  | 8392                      |
| Crypt   | G — DFS + A* de volta       | 26        | 120                  | 132               | 24/26        | 49                  | 9097                      |
| Crystal | E — DFS + BFS de volta      | 22        | 108                  | 150               | 11/22        | 38                  | 3901                      |
| Crystal | F — DFS + Dijkstra de volta | 22        | 108                  | 150               | 19/22        | 38                  | 5598                      |
| Crystal | G — DFS + A* de volta       | 22        | 120                  | 150               | 20/22        | 38                  | 6106                      |

## Labirinto com Minotauro (sementes de validação 21–30)

Minotauro: vida 380, dano 75, aviso 250, recuperação 200 (duelos em docs/balance-07-minotaur.md). Peças básicas = comuns/incomuns da 05 + 3 poções menores; avançado = kit raro +2/+3 da 06 + 2 poções superiores.

| Nível | Peças    | Estratégia                           | Concluiu | Morreu | Minotauro derrotado | Ticks | Dano | Descoberto % | Ouro ancestral (soma) | Poções | Mana | Motivos de falha |
| ----- | -------- | ------------------------------------ | -------- | ------ | ------------------- | ----- | ---- | ------------ | --------------------- | ------ | ---- | ---------------- |
| 8     | básicas  | H — Exploração adaptativa            | 4/10     | 6/10   | 4/10                | 13225 | 182  | 44           | 16                    | 0      | 48   | combate 6        |
| 8     | básicas  | M — Adaptativa com fuga do Minotauro | 0/10     | 10/10  | 0/10                | 17130 | 309  | 43           | 0                     | 3      | 0    | combate 10       |
| 8     | básicas  | N — Adaptativa com combate híbrido   | 8/10     | 2/10   | 8/10                | 81137 | 145  | 100          | 32                    | 1      | 76   | combate 2        |
| 10    | básicas  | H — Exploração adaptativa            | 4/10     | 6/10   | 4/10                | 13218 | 198  | 44           | 16                    | 0      | 52   | combate 6        |
| 10    | básicas  | M — Adaptativa com fuga do Minotauro | 0/10     | 10/10  | 0/10                | 17162 | 354  | 43           | 0                     | 3      | 0    | combate 10       |
| 10    | básicas  | N — Adaptativa com combate híbrido   | 10/10    | 0/10   | 10/10               | 70346 | 85   | 100          | 40                    | 0      | 76   | —                |
| 12    | avançado | H — Exploração adaptativa            | 9/10     | 1/10   | 9/10                | 55160 | 236  | 100          | 36                    | 1      | 61   | combate 1        |
| 12    | avançado | M — Adaptativa com fuga do Minotauro | 0/10     | 10/10  | 0/10                | 20882 | 468  | 43           | 4                     | 2      | 0    | combate 10       |
| 12    | avançado | N — Adaptativa com combate híbrido   | 10/10    | 0/10   | 10/10               | 58861 | 29   | 100          | 40                    | 0      | 61   | —                |

## Estabilização final — chefes e evasão

A tabela compara os mesmos scripts Python no motor anterior e no motor final. Chefes ajustados nas sementes 6–10 e validados nas 41–50. A matriz com os scripts originais também foi preservada em [dados pré-ajuste](benchmarks/boss-07-final-baseline-validate.json).

| Chefe e nível           | Ingênuo  | Corpo a corpo inteligente | Corpo a corpo defensivo | Mágico     | Híbrido    |
| ----------------------- | -------- | ------------------------- | ----------------------- | ---------- | ---------- |
| Rei dos Slimes, 8       | 0 → 0/10 | 10 → 10/10                | 10 → 10/10              | 10 → 10/10 | 10 → 10/10 |
| Imperador Esqueleto, 10 | 0 → 0/10 | 0 → 10/10                 | 0 → 10/10               | 10 → 10/10 | 0 → 10/10  |
| Hidra Ancestral, 10     | 0 → 0/10 | 0 → 10/10                 | 0 → 10/10               | 10 → 10/10 | 0 → 10/10  |

Kit fixo sem encantamentos. Espada de Cristal +3, Escudo Rúnico +2, Elmo do Vigia +2, Armadura de Cristal +3, Botas Arcanas +2 e Anel da Regeneração +2. Três poções de vida superiores, duas de mana e dois antídotos. Todos os conhecimentos disponíveis no cenário semeado, incluindo sensores, Guarda, Cura, Investida e magia. O harness concede as vitórias prévias exigidas para entrar e apaga qualquer vitória do chefe em teste. Limite de 30.000 ticks. As peças e materiais vêm de invocações, corrupção, fabricação e melhorias disponíveis antes da primeira vitória. Nenhum depende da recompensa do chefe.

Ambos os físicos causaram 100% de dano físico. O híbrido causou mediana de 62% de dano físico no Imperador e 67% na Hidra. O híbrido histórico do Rei causou 6% de dano físico e segue principalmente mágico. As duas estratégias de corpo a corpo mostram a alternativa física contra o Rei. [Baseline pareada](benchmarks/boss-07-final-matched-baseline.json) · [Matriz final com dano e tempo](benchmarks/boss-07-final-validation.json).

- **Rei.** Parâmetros preservados. O script antigo testava `move()` como condição. O retorno `None` já fazia parte do contrato. O novo script guarda o alvo, testa `can_move` e prioriza um desvio que mantém a proximidade.
- **Imperador.** Recuperação normal 90 → 225 ticks, raio 120 → 330. Resistência física de 40% fora da abertura. Na janela, resistência física de 0% → −35% e o bônus de escudo deixa de se aplicar ao dano físico. Os guardiões vivos continuam reduzindo dano em 50%. Aviso dos guardiões 80 → 150, intervalo de convocação 1.100 → 1.600. Avisos do Imperador permanecem em 90 e 220 ticks.
- **Hidra.** Mordida com alcance 3 → 2. Duas cabeças saíram de (7, 2) e (7, 6) para (6, 3) e (6, 5). Cada cabeça mantém 190 HP e aviso de 110 ticks. Regeneração 1.500 → 2.400 por cabeça. A estratégia ainda precisa derrotar as três antes que a primeira volte.

### Labirinto e Minotauro

Ajuste em 31–35. Validação no labirinto 7 em 81–110, nível 8, Espada de Osso +1, Escudo Rúnico, Elmo de Pedra, Armadura de Osso +1, Botas de Viajante, três poções menores, sem encantamentos. Limite de 400.000 ticks. Todos os conhecimentos semeados para executar os scripts de análise. Os 20 mapas classificados vieram dos 30 casos consecutivos, sem filtrar pela vitória de nenhum script.

| Estratégia                      | Motor anterior | v3 total | v3 fuga em mapas classificados |
| ------------------------------- | -------------- | -------- | ------------------------------ |
| M, fuga adaptativa              | 0/30           | 16/30    | 16/20                          |
| Fuga simples, DFS               | 0/30           | 16/30    | 16/20                          |
| Fuga por distância              | 0/30           | 13/30    | 13/20                          |
| Fuga com memória                | 1/30           | 10/30    | 10/20                          |
| P, recuo e replanejamento       | 0/30           | 13/30    | 13/20                          |
| N, exploração e combate híbrido | 24/30          | 26/30    | 1/20 sem abate                 |

Na matriz antiga de expedições, sementes 21–30, N foi de 8, 10 e 10 vitórias para 10, 9 e 10 nos níveis 8, 10 e 12. M ganhou 4/10 em cada nível nessa matriz sem filtro de classificação, ante 0/10. Nos duelos 11–20, nível 8 com kit básico e sem poções, J sincronizado foi de 9/10 a 8/10, I ingênuo de 2/10 a 3/10, K defensivo de 7/10 a 3/10. O duelo depende do corredor inicial e da posição, que mudaram com o v3. Os valores centrais permanecem 380 HP, 75 de dano, 250 ticks de aviso e 200 de recuperação. Nos mapas classificados, o Minotauro percebe até três células durante a patrulha e até cinco na perseguição. Deslocamentos distantes e busca levam 75 ticks por célula comum. A perseguição próxima mantém 26 ticks.

O oráculo exclui todo ponto percebido de qualquer célula da patrulha inicial e prova ida e volta ao tesouro. Portões periódicos desse caminho podem ser aguardados em segurança. Após contato, o Minotauro investiga a última posição conhecida e volta a pé à patrulha. O jogador ainda pode perder o caminho, escolher uma fronteira perigosa ou sofrer dano. A variante com memória restringiu mais a busca e completou menos expedições. Os dez mapas sem classificação continuam sujeitos às regras normais de exploração. [Evasão antes](benchmarks/evasion-07-final-matched-baseline.json) · [Evasão depois](benchmarks/evasion-07-final-validation.json) · [Duelos depois](benchmarks/minotaur-07-final.md).
