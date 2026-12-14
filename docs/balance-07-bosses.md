# Balanceamento 07 — famílias de estratégia contra chefes

Gerado por `BALANCE=1 npx vitest run apps/game/src/balance/bosses07.balance.test.ts`. Kit raro +2/+3 da 06 (nenhuma peça de chefe), 3 poções de vida superiores, 2 de mana, 2 antídotos. Sementes 1–5; limite 30 000 ticks. Cenário semeado (não é progressão). Avisos dos chefes com os valores da 06 (a varredura ×2/×2,5/×3 está em docs/balance-07.md).

| Chefe               | Nível | Estratégia                     | Vitórias | Vida restante (mediana, %) | Dano causado | Dano recebido | Ticks | Desfechos |
| ------------------- | ----- | ------------------------------ | -------- | -------------------------- | ------------ | ------------- | ----- | --------- |
| Rei dos Slimes      | 8     | G — corpo a corpo tático (06)  | 0/5      | —                          | 238          | 603           | 4424  | DEFEAT 5  |
| Rei dos Slimes      | 8     | S — corpo a corpo sincronizado | 0/5      | —                          | 280          | 519           | 3759  | DEFEAT 5  |
| Rei dos Slimes      | 8     | Y — híbrido                    | 5/5      | 59                         | 363          | 176           | 2087  | VICTORY 5 |
| Rei dos Slimes      | 8     | H — mágico (06)                | 5/5      | 58                         | 366          | 176           | 1940  | VICTORY 5 |
| Rei dos Slimes      | 10    | G — corpo a corpo tático (06)  | 0/5      | —                          | 200          | 590           | 3575  | DEFEAT 5  |
| Rei dos Slimes      | 10    | S — corpo a corpo sincronizado | 0/5      | —                          | 354          | 552           | 4481  | DEFEAT 5  |
| Rei dos Slimes      | 10    | Y — híbrido                    | 5/5      | 85                         | 363          | 268           | 2571  | VICTORY 5 |
| Rei dos Slimes      | 10    | H — mágico (06)                | 5/5      | 37                         | 373          | 152           | 1473  | VICTORY 5 |
| Rei dos Slimes      | 12    | G — corpo a corpo tático (06)  | 0/5      | —                          | 281          | 615           | 3912  | DEFEAT 5  |
| Rei dos Slimes      | 12    | S — corpo a corpo sincronizado | 0/5      | —                          | 252          | 540           | 3844  | DEFEAT 5  |
| Rei dos Slimes      | 12    | Y — híbrido                    | 5/5      | 76                         | 378          | 152           | 1874  | VICTORY 5 |
| Rei dos Slimes      | 12    | H — mágico (06)                | 5/5      | 27                         | 373          | 152           | 1367  | VICTORY 5 |
| Imperador Esqueleto | 8     | G — corpo a corpo tático (06)  | 0/5      | —                          | 236          | 596           | 4102  | DEFEAT 5  |
| Imperador Esqueleto | 8     | S — corpo a corpo sincronizado | 0/5      | —                          | 221          | 598           | 6087  | DEFEAT 5  |
| Imperador Esqueleto | 8     | Y — híbrido                    | 0/5      | —                          | 439          | 508           | 3893  | DEFEAT 5  |
| Imperador Esqueleto | 8     | H — mágico (06)                | 0/5      | —                          | 825          | 548           | 5645  | DEFEAT 5  |
| Imperador Esqueleto | 10    | G — corpo a corpo tático (06)  | 0/5      | —                          | 258          | 560           | 4111  | DEFEAT 5  |
| Imperador Esqueleto | 10    | S — corpo a corpo sincronizado | 0/5      | —                          | 221          | 503           | 4157  | DEFEAT 5  |
| Imperador Esqueleto | 10    | Y — híbrido                    | 0/5      | —                          | 538          | 560           | 4754  | DEFEAT 5  |
| Imperador Esqueleto | 10    | H — mágico (06)                | 5/5      | 50                         | 867          | 337           | 5658  | VICTORY 5 |
| Imperador Esqueleto | 12    | G — corpo a corpo tático (06)  | 0/5      | —                          | 261          | 580           | 4331  | DEFEAT 5  |
| Imperador Esqueleto | 12    | S — corpo a corpo sincronizado | 0/5      | —                          | 257          | 684           | 6033  | DEFEAT 5  |
| Imperador Esqueleto | 12    | Y — híbrido                    | 0/5      | —                          | 486          | 596           | 4154  | DEFEAT 5  |
| Imperador Esqueleto | 12    | H — mágico (06)                | 0/5      | —                          | 962          | 866           | 11822 | DEFEAT 5  |
| Hidra Ancestral     | 8     | G — corpo a corpo tático (06)  | 0/5      | —                          | 31           | 630           | 6659  | DEFEAT 5  |
| Hidra Ancestral     | 8     | S — corpo a corpo sincronizado | 0/5      | —                          | 73           | 504           | 4250  | DEFEAT 5  |
| Hidra Ancestral     | 8     | Y — híbrido                    | 0/5      | —                          | 387          | 504           | 6239  | DEFEAT 5  |
| Hidra Ancestral     | 8     | H — mágico (06)                | 5/5      | 66                         | 692          | 41            | 5158  | VICTORY 5 |
| Hidra Ancestral     | 10    | G — corpo a corpo tático (06)  | 0/5      | —                          | 34           | 656           | 9333  | DEFEAT 5  |
| Hidra Ancestral     | 10    | S — corpo a corpo sincronizado | 0/5      | —                          | 34           | 820           | 11183 | DEFEAT 5  |
| Hidra Ancestral     | 10    | Y — híbrido                    | 0/5      | —                          | 417          | 574           | 6798  | DEFEAT 5  |
| Hidra Ancestral     | 10    | H — mágico (06)                | 5/5      | 83                         | 601          | 0             | 4213  | VICTORY 5 |
| Hidra Ancestral     | 12    | G — corpo a corpo tático (06)  | 0/5      | —                          | 37           | 697           | 9502  | DEFEAT 5  |
| Hidra Ancestral     | 12    | S — corpo a corpo sincronizado | 0/5      | —                          | 62           | 779           | 7794  | DEFEAT 5  |
| Hidra Ancestral     | 12    | Y — híbrido                    | 0/5      | —                          | 625          | 520           | 6607  | DEFEAT 5  |
| Hidra Ancestral     | 12    | H — mágico (06)                | 5/5      | 87                         | 631          | 0             | 3954  | VICTORY 5 |
