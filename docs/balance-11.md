# Balanceamento dos desafios da implementação 11

Os 48 casos de referência executaram programas Python pelo interpretador do jogo, em seeds 7 e 29. O cenário começou com tecnologias e insumos preparados para medir a estratégia. Cada par abaixo mostra os resultados na ordem 7 e 29. Pontuação é local ao desafio. O ganho de moedas na planilha inclui objetivos educacionais e efeitos da campanha durante o ensaio.

| Desafio            | Estratégia que venceu nas duas seeds |        Pontos |           Ticks |      Instruções |
| ------------------ | ------------------------------------ | ------------: | --------------: | --------------: |
| Serpente Aprendiz  | Ciclo hamiltoniano                   |       16 / 16 |   1.749 / 2.135 |       529 / 648 |
| Sokoban Aprendiz 2 | BFS por empurrões                    |     932 / 932 | 77.711 / 77.711 | 23.727 / 23.727 |
| Tetraminós         | Heurística de alturas                |     500 / 400 | 58.614 / 58.179 | 17.732 / 17.589 |
| Runas              | Inferência local                     |       22 / 22 |  17.954 / 4.992 |   6.864 / 1.886 |
| Cerco              | Cobertura gulosa                     | 1.130 / 1.130 |   6.212 / 6.212 |   1.591 / 1.591 |
| Circuitos          | Porta inversora                      |     465 / 465 |         48 / 48 |           7 / 7 |
| Sudoku             | Backtracking                         | 1.000 / 1.000 |   2.146 / 3.026 |     788 / 1.078 |
| Xadrez             | Busca por tentativas                 |     100 / 100 |       527 / 527 |       122 / 122 |
| Autômatos          | Padrão estável                       |     199 / 199 |         72 / 72 |         15 / 15 |
| Espelhos           | Busca de giros                       |     480 / 480 |         77 / 77 |         27 / 27 |

Na Serpente, a reta colidiu em quatro ações. A busca direta chegou aos comprimentos oito e três. O BFS chegou a 11 nas duas seeds e também colidiu. Uma rota curta até o orbe pode deixar a cabeça sem saída depois de crescer. O planejamento da cauda permaneceu ativo até 500.000 ticks, com seis e dez segmentos. A híbrida venceu a seed 29 em 42 movimentos, ante 77 do ciclo, e ficou em seis segmentos na seed 7. O ciclo hamiltoniano preencheu as duas grades pares. As tentativas não concluídas também tiveram pontuação. No circuito, o fio direto marcou 490 e o inversor válido marcou 465.

## Solucionabilidade e economia

Os testes internos cobrem as doze câmaras de Sokoban, todas as seis salas de espelhos, 1.000 Sudokus 4 × 4, 50 Sudokus 9 × 9, 1.000 campos de runas Aprendiz, 300 Especialista e os problemas de xadrez com mate no número exato de lances. Também há provas de montagem para os circuitos e de padrões vencedores para cada nível de autômatos. Tetraminós e Cerco têm vitórias por Python nos três patamares testados.

Na campanha legítima, a primeira Câmara deu os fragmentos da Coroa. O ciclo completo da Serpente deu 15 escamas. A Ampulheta consumiu seis. Custos de entrada valem zero, dez e 25 moedas em Aprendiz, Especialista e Mestre. A primeira vitória paga 150, 400 ou 900 moedas e três, quatro ou seis fragmentos. Repetir uma vitória paga cinco, 30 ou 80 moedas. O teste de persistência verificou a diferença entre primeira vitória, repetição e abandono. Os controles de repetição foram verificados para tentativas concluídas. O ensaio não mede toda política possível de farm de vitórias curtas.

As seis famílias da Serpente foram comparadas. Nos demais jogos, a matriz compara duas estratégias por jogo. A comparação de xadrez usa reexecução de lances legais e deixa em aberto a medição de um jogador próprio com minimax ou poda. [Programas de referência](../apps/game/src/challenges/strategies11.ts) · [Resultados brutos](benchmarks/strategies-11.json) · [Jornada legítima](benchmarks/journey-11.txt)
