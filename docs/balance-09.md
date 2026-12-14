# Balanceamento industrial da implementação 09

## Estratégias A–H

O interpretador executou cada estratégia por 180.000 ticks, equivalentes a 30 minutos simulados, com oito aventureiros e seeds 29 e 71. A estratégia portátil usou a arena sem instalações. As industriais partiram da mesma base semeada com 15 instalações e nenhum intermediário em estoque. O ensaio mede o comportamento dos scripts sob essa carga. Os saldos iniciais permitem comparar estratégias e a jornada de progressão usa uma campanha nova.

| Estratégia                              | Lotes prontos | Lotes entregues | Produção portátil | Energia consumida | Moedas líquidas em 30 min, seeds 29 / 71 |
| --------------------------------------- | ------------: | --------------: | ----------------: | ----------------: | ---------------------------------------: |
| A · Portátil                            |             0 |               0 |                20 |                 0 |                          13.176 / 13.183 |
| B · Sem coordenação                     |            15 |               0 |                 0 |                 0 |                                205 / 205 |
| C · Lotes                               |             9 |               3 |                 0 |                 0 |                                225 / 225 |
| D · Estoque mínimo                      |            18 |               3 |                 0 |                 0 |                                225 / 225 |
| E · Dependências                        |            53 |              37 |                 0 |                30 |                          11.572 / 11.666 |
| F · Demanda e reservas                  |            60 |              42 |                 0 |                 0 |                          11.565 / 11.705 |
| G · Energia e prioridade                |           311 |             303 |                 0 |               510 |                          11.626 / 11.773 |
| H · Base integrada e comércio intensivo |           337 |             324 |                 0 |               510 |                          −9.688 / −9.688 |

Em E, 37 entregas correspondem a 1,23 lotes por minuto. O setor esgotou a carga inicial de energia. F entregou 1,40 lotes de gel por minuto sem energia, com uma fila de pedidos e reservas curtas. G entregou 10,10 lotes por minuto com forja, alquimia e conversão de energia. H entregou 10,80 lotes por minuto e acrescentou refino, comércio, combate e exploração. A tabela conta lotes e cada lote pode conter várias unidades. A produção portátil é contada pelo contador de fabricação do interpretador.

As estratégias G e H produziram 488 de energia, consumiram 510 e terminaram com oito graças ao piso do script e ao saldo inicial de 30. As duas consumiram 201 cristais e 67 núcleos. O ensaio começou com esses insumos disponíveis. A produção de nenhum dos dois chegou ao trecho final de dez minutos, por saturação de saídas e estoques. Na seed 29, G consumiu 4.860 gelatinas, 1.880 ossos e descartou 832 de água. H consumiu 8.424 gelatinas, incluindo vendas, e teve o mesmo descarte de água. Nenhuma das duas descartou energia.

O custo de preparação registrado foi de 560 moedas para A e 2.334 para B–H. Inclui recrutamento, obras e expansões conforme o cenário. O ensaio de 15 instalações também partiu com área ampliada. O saldo de operação da tabela começa após a preparação. A estratégia H registrou 8.652 moedas brutas por 30 minutos e 18.340 em compras. B–D ficaram muito abaixo do investimento. A receita da arena integrou E–H, portanto estes dados não isolam o retorno incremental nem o prazo de recuperação de uma instalação.

## Fornecimento, saturação e divisão de trabalho

Na 08, o intervalo de cerca de 44 ticks do publicador limitou a produção a aproximadamente 4.090 entregas em configurações de 8 e 32 agentes. Na 09, B concluiu 15 lotes sem retirar nenhum e manteve cerca de três lotes bloqueados por amostra. Em D a meta de estoque ajudou a limitar demanda, mas ordens em voo e a saída sem coleta confiável ainda foram suficientes para parar a cadeia. Em F, agentes reclamaram pedidos e retiraram os resultados. O número de bloqueios observados caiu para zero e houve 42 entregas antes de o estoque de gel lotar.

A variação com cinco instalações usou um refinador, sete coletores e um lote unitário por ciclo. Nas duas seeds houve 30 lotes prontos, 24 entregues e quatro entregas nos dez minutos finais. A produção de gelatina foi de 4.744 e 4.759, com 180 usadas em cada rodada. Isso demonstra fornecimento de gel renovável por meia hora. As seis últimas saídas ficaram limitadas pelos 24 espaços disponíveis para o intermediário. Uma cadeia que consuma todo o gel, mantenha produção de núcleos e escoe produtos durante períodos maiores ainda precisa de medição.

O benchmark de escala mantém o código constante para cada papel e distribui lotes entre instalações conforme a planta. Com 32 aventureiros, 15 instalações completaram cerca de 823 trabalhos por segundo real e 30 completaram 1.049 na carga curta. Em 80, o ganho foi pequeno porque o número de produtores permaneceu fixo. [Medições de carga](benchmarks-09.md)

## Comércio

O mercado vende insumos renováveis com lotes de até 30. O teste de concorrência esgotou estoques sob compras simultâneas sem saldo negativo. O teste de preços enumerou cada estoque possível dos quatro bens e confirmou que a maior cotação de venda ficou abaixo da menor cotação de compra. O teste de reposição excedente verificou que o mercado só volta a aceitar vendas no prazo simulado.

Em H, o histórico manteve as últimas 128 transações por seed. A janela retida contém 56 compras de 672 ossos por 4.776 moedas e 72 vendas de 864 gelatinas por 864 moedas. A despesa total do ensaio em compras foi de 18.340 moedas. A jornada legítima vendeu dez gelatinas por dez moedas e o navegador comprou e vendeu pelo código a partir da mesma campanha. Equipamentos, poções e intermediários ficam fora do catálogo de NPCs. Seus custos podem ser comparados com a compra dos insumos, mas fabricar para revenda desses itens não é uma operação do mercado atual.

Dados completos de estoque, consumo, desperdício, esperas, instruções e atividade por amostra. [Dados brutos](benchmarks/bench-09.json)
