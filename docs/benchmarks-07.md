# Benchmarks — implementação 07

Mesma máquina (Windows 11, Node do repositório), uma execução por vez. Números são medidos; nada estimado.

## 1. A/B dos cenários legados (antes × depois da 07)

`tools/ref/post-06.cjs` (referência da 06) × bundle atual, `node tools/ab-compare.mjs`, 3 rodadas intercaladas, mediana em milhões de ticks/s. Dados: `docs/benchmarks/ab-07-legacy.json`. A referência pré-finalização ficou congelada em `tools/ref/pre-07fin.cjs`.

| Cenário                | 06    | 07    | Variação |
| ---------------------- | ----- | ----- | -------- |
| cpu_loop_1x1           | 6.47  | 6.68  | +3.2%    |
| slime_1x1              | 35.21 | 35.17 | −0.1%    |
| patrol_3x3             | 11.98 | 11.85 | −1.1%    |
| patrol_8x8             | 8.81  | 8.79  | −0.2%    |
| collections_8x8        | 2.28  | 2.22  | −2.8%    |
| economia_agua_1x1      | 49.81 | 48.38 | −2.9%    |
| economia_energia_3x3   | 15.98 | 15.47 | −3.2%    |
| economia_criaturas_2x2 | 5.29  | 5.04  | −4.8%    |
| treino_slime           | 16.29 | 14.84 | −8.9%    |
| habilidades_treino     | 9.71  | 8.69  | −10.5%   |
| efeitos_periodicos     | 28.60 | 26.57 | −7.1%    |
| crafting_ciclo         | 17.15 | 15.75 | −8.2%    |

Antes da correção a regressão era de −10% a −24%: os 15 objetivos de masmorra eram avaliados a cada passo de script. Correção: categoria `dun` em `Objective` + `World.dunTouch()` (só reavaliados quando um contador de masmorra muda), `host.recursion()` consultado só além do limite comum, builtins em `Set`. **Resíduo de −7% a −10,5% nos cenários de RPG (treino/habilidades/efeitos/crafting) não foi isolado**: o profile não mostra ponto quente; ruído medido entre rodadas ±3%. Fica como pendência.

## 2. Cenários novos (07)

`BENCH07=1 npx vitest run apps/game/src/balance/bench07.test.ts` → `docs/benchmarks/bench-07.json`. Aquecimento 1 + 5 repetições; mediana (mín–máx). Exploração e interpretador são execuções completas de Python real em `Session` (sem worker, sem render). Combate: estratégia H da 06 com o kit; nesses cenários o harness não expõe contagem de instruções (coluna 0).

| Cenário                  | Ticks/s (milhões) | Instruções/s (milhões) | ms por execução     | Ticks |
| ------------------------ | ----------------- | ---------------------- | ------------------- | ----- |
| cripta_H                 | 0.28 (0.21–0.34)  | 0.13 (0.10–0.16)       | 25.0 (21.0–34.0)    | 7110  |
| cavernas_H               | 0.49 (0.45–0.52)  | 0.21 (0.20–0.23)       | 138.0 (129.0–148.0) | 66980 |
| cavernas_E_bfs           | 0.69 (0.63–0.82)  | 0.27 (0.25–0.32)       | 19.0 (16.0–21.0)    | 13180 |
| cavernas_F_dijkstra      | 0.75 (0.63–0.79)  | 0.29 (0.24–0.31)       | 20.0 (19.0–24.0)    | 15005 |
| cavernas_G_astar         | 0.78 (0.47–0.82)  | 0.29 (0.18–0.31)       | 20.0 (19.0–33.0)    | 15563 |
| labirinto_N_minotauro    | 0.47 (0.44–0.48)  | 0.20 (0.19–0.21)       | 160.0 (157.0–171.0) | 75160 |
| encontro_um_inimigo      | 0.51 (0.37–0.66)  | —                      | 4.1 (3.1–5.6)       | 2087  |
| encontro_varios_inimigos | 0.53 (0.41–0.59)  | —                      | 2.5 (2.2–3.3)       | 1333  |
| rei_dos_slimes           | 0.55 (0.50–0.79)  | —                      | 2.7 (1.9–2.9)       | 1473  |
| imperador_esqueleto      | 0.88 (0.66–1.19)  | —                      | 6.4 (4.8–8.5)       | 5658  |
| hidra_ancestral          | 0.85 (0.83–1.11)  | —                      | 5.0 (3.8–5.1)       | 4213  |
| algoritmo_dfs_iter       | 0.93 (0.82–0.94)  | 0.29 (0.26–0.29)       | 21.0 (20.9–23.9)    | 19617 |
| algoritmo_dfs_rec        | 0.36 (0.34–0.37)  | 0.10 (0.09–0.10)       | 45.9 (45.1–49.5)    | 16674 |
| algoritmo_bfs            | 0.96 (0.94–1.00)  | 0.27 (0.26–0.28)       | 19.6 (18.8–20.1)    | 18864 |
| algoritmo_dijkstra       | 0.83 (0.78–0.84)  | 0.26 (0.24–0.26)       | 45.2 (44.6–48.2)    | 37590 |
| algoritmo_astar          | 1.12 (0.95–1.23)  | 0.26 (0.22–0.28)       | 23.6 (21.4–27.7)    | 26353 |
| algoritmo_colecoes       | 1.17 (1.04–1.17)  | 0.25 (0.22–0.25)       | 45.2 (45.1–50.5)    | 52653 |

Leitura: a exploração roda a ~0,2–0,3 milhão de instruções/s, ~2–3× abaixo dos cenários legados de produção, porque quase toda instrução é sensor ou estrutura de dados. A DFS recursiva custa ~2,7× a iterativa por instrução (frames). Pior caso medido de uma expedição completa: 160 ms (labirinto com Minotauro, 75 mil ticks).

### Motor da masmorra

| Masmorra | Gerações válidas/s | Validações/s        |
| -------- | ------------------ | ------------------- |
| crypt    | 1362 (1185–1440)   | 9998 (8036–10280)   |
| crystal  | 2267 (1858–2349)   | 3296 (3267–3319)    |
| maze 7   | 6793 (5969–8516)   | 16562 (16208–16824) |
| maze 15  | 2053 (2029–2073)   | 3355 (2913–3391)    |

`look()` (visibilidade) na masmorra ativa: 5,47 milhões/s (3,54–5,54). Heap ao fim do benchmark: 84 MB (processo Vitest inteiro, não só o jogo). 1000 sementes de geração + validação: 0,66 s (`dungeon.test.ts`).

## 3. Equivalência

`apps/game/src/runtime/session.skip.test.ts`: cripta (H) e labirinto com Minotauro (N), sementes 1–3, lotes 1/8/100/5000 com salto × tick a tick sem salto, 10 000 ticks: estado serializado idêntico. Um teste extra confirma que esses scripts de fato se movem na masmorra dentro da janela (cripta: 17 passos; a equivalência não é vazia).

## Estabilização final da 07

Node v24.13.1, Windows. O harness anterior rodou antes das alterações com um aquecimento e cinco medições. A [saída original](benchmarks/bench-07-final-baseline.json) e a referência executável `tools/ref/pre-07-final.cjs` foram preservadas. O primeiro [A/B da referência](benchmarks/bench-07-final-history.json) também ficou arquivado.

O comparativo legado final usou cinco rodadas alternando a ordem, três amostras de 200 ms por cenário e aquecimento de 300 ms. A 06 (`tools/ref/post-06.cjs`) rodou nas mesmas rodadas. As sementes, scripts e configurações são os de `apps/game/src/bench/scenarios.ts`. Dispersão, instruções/s e tempo real de cada processo estão no [JSON legado](benchmarks/bench-07-final-legacy-ab.json). Os processos completos levaram cerca de 10,9 s cada.

| Cenário legado | Antes (M ticks/s) | Depois (M ticks/s) | Antes → depois | Depois × 06 |
| -------------- | ----------------- | ------------------ | -------------- | ----------- |
| CPU 1×1        | 4,07              | 4,85               | +19,2%         | −7,9%       |
| Slime 1×1      | 23,79             | 27,12              | +14,0%         | −7,2%       |
| Patrulha 3×3   | 9,58              | 10,13              | +5,8%          | −3,0%       |
| Patrulha 8×8   | 7,41              | 7,84               | +5,8%          | +8,6%       |
| Coleções       | 1,73              | 1,82               | +4,9%          | +1,3%       |
| Água           | 41,20             | 45,04              | +9,3%          | +5,7%       |
| Energia        | 11,39             | 14,67              | +28,8%         | +14,9%      |
| Criaturas      | 6,96              | 6,95               | −0,1%          | +3,3%       |
| Treino         | 13,14             | 16,52              | +25,7%         | +63,7%      |
| Habilidades    | 7,48              | 9,12               | +22,0%         | +47,2%      |
| Efeitos        | 23,19             | 29,54              | +27,4%         | +54,0%      |
| Crafting       | 13,40             | 16,09              | +20,1%         | +47,6%      |

Nos perfis de CPU de treino, habilidades, efeitos e crafting, `checkObjectives` e `checkObjectivesIfDirty` somaram cerca de 11% a 19% das amostras de execução. GC ficou entre 5% e 6%. Revisamos `World.skipIdle`, contexto inativo, agenda do RPG, efeitos, atributos e snapshots. A atualização de masmorra já era guardada por `s.dun.active`. O motor passou a percorrer os grupos pendentes diretamente, sem unir arrays ou procurar conquistas já excluídas. Conserva a ordem dos critérios e das recompensas. A rodada atual não reproduziu a regressão histórica nos quatro casos prioritários. CPU puro e slime ainda ficaram cerca de 7% abaixo da 06 na mesma rodada, apesar do ganho contra a versão imediatamente anterior. A causa dessa diferença com a 06 continua aberta.

### Exploração, combate e geração

Cinco processos por lado, alternando a ordem. Cada processo aqueceu uma vez e mediu cinco vezes cada cenário do mesmo `bench07.test.ts`. O harness também conta instruções dos encontros. Medianas das medianas abaixo. [Tempos, ticks/s, instruções/s, mínimos e máximos](benchmarks/bench-07-final-extended-ab.json).

| Cenário completo              | Antes (ms)         | Depois (ms)        | Antes → depois (M instruções/s)         |
| ----------------------------- | ------------------ | ------------------ | --------------------------------------- |
| Cripta H                      | 19                 | 19                 | 0,17 → 0,17                             |
| Cavernas H                    | 123                | 123                | 0,24 → 0,24                             |
| Cavernas BFS / Dijkstra / A*  | 16 / 19 / 19       | 16 / 18 / 19       | 0,32 / 0,31 / 0,31 → 0,32 / 0,32 / 0,31 |
| Labirinto N com Minotauro     | 148                | 173                | 0,22 → 0,20                             |
| Labirinto, fuga por distância | 11                 | 8                  | 0,34 → 0,46                             |
| Encontro unitário / múltiplo  | 3,01 / 2,02        | 3,07 / 1,85        | 0,29 / 0,25 → 0,28 / 0,27               |
| Rei / Imperador / Hidra       | 1,76 / 5,15 / 3,29 | 1,70 / 3,40 / 2,78 | 0,26 / 0,40 / 0,42 → 0,27 / 0,36 / 0,42 |

O Labirinto N passou de 75.160 a 79.182 ticks, de 148 a 173 ms e perdeu ~10% de vazão. A carga simulada mudou com a topologia e a IA. O desempenho por execução do Imperador e da Hidra melhorou com menos ticks até a vitória. As rotas validadas adicionam trabalho à criação de labirintos 7 (8.403 → 3.448/s, cerca de 0,12 → 0,29 ms por mapa) e 15 (2.093 → 1.037/s, cerca de 0,48 → 0,96 ms). A geração de Cripta e Cristal ficou próxima do nível anterior. `look()` ficou em 5,90 → 5,84 M/s (−1,0%). Passaram 1.000 sementes estruturais e os testes de equivalência de `World.skipIdle` com avanço tick a tick.
