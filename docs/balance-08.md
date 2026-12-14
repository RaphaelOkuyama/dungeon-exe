# Balanceamento da guilda

## Produção em 30 minutos simulados

A medição usa 180.000 ticks, seed 23 e arena 8×8. O estoque e as tecnologias de partida vêm de uma fixture. A jornada em campanha nova é medida separadamente. A tabela mostra variação líquida de moedas, gelatina produzida e tentativas de coleta em vazio. Os pagamentos de contratação ocorreram antes da janela.

| Aventureiros | Moedas na mesma célula | Moedas por setores | Moedas por agente em setores | Gelatina por setores | Coletas vazias na mesma célula | Coletas vazias por setores |
| -----------: | ---------------------: | -----------------: | ---------------------------: | -------------------: | -----------------------------: | -------------------------: |
|            1 |                  2.178 |              2.178 |                      2.178,0 |                1.977 |                              1 |                          1 |
|            2 |                  2.052 |              3.890 |                      1.945,0 |                2.546 |                          7.383 |                      4.930 |
|            4 |                  2.103 |              7.392 |                      1.848,0 |                3.710 |                         21.052 |                     14.699 |
|            8 |                  2.148 |             14.364 |                      1.795,5 |                6.014 |                         48.584 |                     34.316 |
|           16 |                  2.123 |             28.269 |                      1.766,8 |               10.649 |                        104.049 |                     73.454 |
|           32 |                  2.153 |             56.133 |                      1.754,2 |               19.927 |                        214.802 |                    151.688 |

Oito agentes em setores produziram 6,7 vezes as moedas de 32 agentes na mesma célula. Com outra seed, o total em setores mudou de 14.364 para 14.292 moedas com 8 agentes e de 56.133 para 55.947 com 32 agentes. A contagem de coletas em vazio inclui respawn e disputa.

## Energia arcana

Com 70 unidades iniciais e consumo em setores, o consumo foi de 69 unidades em todas as capacidades. De 1 a 32 aventureiros, as ações aceleradas subiram de 155 a 272 e a diferença em moedas ficou entre −5 e +206. O modo Reserva conserva o piso configurado quando aquele personagem decide acelerar. Outro personagem em Auto continua podendo usar o saldo comum. Uma reserva de material oferece exclusividade para uma execução.

Para medir produção contínua, o líder invocou elementais por 30 minutos na seed 71. Os demais agentes cuidaram de setores. O estoque começou zerado e comportava 200 unidades. Cada variante com anel ou encantamento fabrica e equipa as peças antes do relógio. A coluna de cristais inclui as peças e as invocações.

| Aventureiros | Equipamento   | Energia produzida | Energia usada | Desperdiçada | Ações aceleradas | Cristais gastos |
| -----------: | ------------- | ----------------: | ------------: | -----------: | ---------------: | --------------: |
|            1 | Base          |             3.840 |           308 |        3.333 |              686 |             688 |
|            1 | Anel          |             3.840 |           277 |        3.363 |              686 |             696 |
|            1 | Anel e Dínamo |             3.840 |           262 |        3.379 |              686 |             696 |
|            4 | Base          |             3.748 |         1.851 |        1.702 |            4.113 |             688 |
|            4 | Anel          |             3.645 |         1.722 |        1.827 |            4.332 |             700 |
|            4 | Anel e Dínamo |             3.645 |         1.626 |        1.917 |            4.332 |             700 |
|           16 | Base          |             3.752 |         3.747 |            0 |            8.367 |             696 |
|           16 | Anel          |             3.036 |         3.035 |            0 |            7.523 |             700 |
|           16 | Anel e Dínamo |             3.124 |         3.123 |            0 |            8.220 |             700 |
|           32 | Base          |             3.492 |         3.491 |            0 |            8.018 |             680 |
|           32 | Anel          |             2.336 |         2.335 |            0 |            5.950 |             700 |
|           32 | Anel e Dínamo |             2.404 |         2.403 |            0 |            6.472 |             700 |

O custo individual cai com anel e Dínamo. A partir de 16 agentes o excedente acabou nesta configuração. Com 32, equipar a guilda inteira concorreu pelos cristais da cadeia energética e reduziu o número total de ações aceleradas. A medição registra consumo por aventureiro, ações em Reserva e saldo final. A água chegou ao teto de 100 sem scripts que a aplicassem. Os custos históricos de energia e água foram preservados. [Dados brutos](benchmarks/bench-08.json)

## Estratégias de referência

| Estratégia                | Configuração reproduzível                                                                            | Evidência                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------- |
| A · Solo                  | `while True` com `attack()` e `collect()`                                                            | 30 min                            |
| B · Disputa               | Execute A em todos sem mover do ponto inicial                                                        | 30 min                            |
| C · Setores               | Cada agente caminha a uma coordenada distinta antes de executar A                                    | 30 min em duas seeds para 8 e 32  |
| D · Especialização        | Um invocador produz energia, os demais trabalham nos próprios setores                                | 30 min e variantes de equipamento |
| E · Produtor e consumidor | Um produtor transmite a próxima rodada. Trabalhadores esperam a mensagem com prazo                   | 30 min e jornada de quatro        |
| F · Reservas e trava      | Cada trabalhador adquire a trava de suprimentos, reserva gelatina e libera a trava antes de produzir | 30 min e testes adversariais      |
| G · Fila recuperável      | Um coordenador publica tarefas. Cada trabalhador reivindica o próximo lote e registra a entrega      | 30 min e teste de reatribuição    |
| H · Guilda integrada      | Um coordenador publica tarefas enquanto três equipes executam combate e duas explorações             | 30 min e jornada legítima         |

### Coordenação em 30 minutos

Nas quatro estratégias coordenadas, 8 e 32 agentes executaram scripts na seed 101. A coluna de ociosidade soma os ticks contabilizados pelos scripts, inclusive esperas programadas e tentativas inválidas. Os scripts de trabalho contabilizam entregas concluídas por soma atômica.

| Agentes | Estratégia       | Moedas líquidas | Gelatina produzida | Coletas vazias | Ticks ociosos | Entregas |
| ------: | ---------------- | --------------: | -----------------: | -------------: | ------------: | -------: |
|       8 | Mensagens        |          10.778 |              3.496 |          7.961 |       171.661 |        — |
|       8 | Reservas e trava |          13.539 |              5.384 |         22.660 |       443.290 |        — |
|       8 | Fila de tarefas  |           7.337 |              2.349 |          1.742 |     1.022.062 |    4.091 |
|       8 | Integrada        |           5.678 |              1.727 |          2.367 |       601.783 |    4.090 |
|      32 | Mensagens        |          45.716 |             15.132 |         26.521 |       160.921 |        — |
|      32 | Reservas e trava |          46.532 |             15.941 |         16.833 |       516.963 |        — |
|      32 | Fila de tarefas  |          12.467 |              4.049 |             41 |     4.644.121 |    4.089 |
|      32 | Integrada        |          13.742 |              4.405 |            164 |     4.197.412 |    4.089 |

A fila com um coordenador manteve cerca de 4.090 entregas em ambos os tamanhos. Essa capacidade do produtor limitou a utilização dos trabalhadores extras. Mensagens e reservas reduziram o número de coletas vazias em relação aos setores com ataque e coleta incondicionais. [Dados brutos](benchmarks/bench-08.json)

## Progressão sem estoque injetado

Na seed 7, a nova campanha chegou a quatro aventureiros no tick 179.600. A guilda completou tarefas, reservou gelatina, produziu ossos, cristais, núcleos e essência, concluiu o labirinto, pagou dois ouros ancestrais pelo conhecimento de Grande Guilda e colocou 32 scripts em execução no tick 605.146.

[Jornada de 32 aventureiros](../apps/game/src/runtime/guildSession.journey.test.ts) · [Log Vitest](benchmarks/vitest-08.txt)
