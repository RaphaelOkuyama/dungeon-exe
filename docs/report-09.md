# Relatório da implementação 09/15

A base industrial funciona na mesma campanha e no mesmo relógio da guilda. A jornada em uma campanha nova, seed 7, chegou ao tick **1.064.573** com **32 aventureiros, nove instalações e 12 lotes entregues**. Produziu intermediários, carga arcana, equipamento e poções. Um aventureiro recebeu suprimentos industriais e concluiu a tarefa de expedição. [Jornada](benchmarks/journey-09.txt) · [Estado da campanha](benchmarks/journey-09-world.json)

## Incrementos A–H

| Incremento     | Entrega                                                                                                                                              |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Auditoria  | Baseline pré-mudança, contrato temporal, auditoria da fila da 08 e nove cenários cooperativos dos três chefes.                                       |
| B · Construção | Planta, colisão, rotação, custo, obras, níveis, expansão, reposicionamento e desmontagem.                                                            |
| C · Indústria  | Catálogo compartilhado, processos de refino, equipamento, alquimia, filas por prioridade, cancelamento e retirada de saídas.                         |
| D · Logística  | Armazém, buffers, limites de estoque, energia, reservas, bloqueios e retomada.                                                                       |
| E · Serviços   | Pesquisa, treino, recuperação, suprimentos, expedição, viagem, orçamento e manutenção de equipamento.                                                |
| F · Comércio   | Mercado local, cotação marginal por estoque, reposição, venda, compra atômica e histórico.                                                           |
| G · Interface  | Planta, grafo, monitoramento, 52 funções Python, três famílias de constantes, dez tecnologias, dez lições e 14 objetivos.                            |
| H · Validação  | Jornada legítima, estratégias A–H em duas seeds, escala até 80 instalações, persistência, regressão e navegador. Os limites da medição estão abaixo. |

## Auditoria da guilda

A fila da 08 completou 4.091 tarefas com oito agentes e 4.089 com 32. A espera subiu de 1.022.062 para 4.644.121 ticks agregados. Um publicador criava trabalho aproximadamente a cada 44 ticks. As instalações da 09 aceitam ordens próprias e a decisão sobre distribuição fica com os scripts.

Rei dos Slimes, Imperador Esqueleto e Hidra Ancestral foram vencidos com dois aventureiros na seed 7 e com quatro nas seeds 41 e 42. A seed 41 usou ataques físicos e defesa. As outras usaram papéis mágicos ou mistos. Cada caso registrou dano de ao menos um convidado e uma única vitória com recompensa. Os três defensores executaram entre três e cinco guardas. A cura direcionada teve validação própria com aliado ferido e fora de alcance. A matriz de chefes manteve zero curas registradas. O log mostra dano recebido concentrado no líder e vitórias com mais de uma estratégia. O alvo padrão da IA foi preservado. A amostra usa equipamentos preparados e dá evidência limitada sobre estratégias dominantes. [Contabilidade por aventureiro](benchmarks/vitest-09.txt)

## Planta, produção e serviços

As plantas de 5 × 5, 8 × 8, 12 × 12, 16 × 16 e 32 × 32 compartilham a grade de terreno e os marcos do Quartel-general. Obras ocupam a área desde o aceite. Níveis até cinco, taxas, custos e geometria dependem do catálogo. Reposicionar custa moedas e desmontar devolve 40% dos recursos brutos de construção. Instalações ocupadas e o Quartel-general têm restrições próprias.

| Instalação          | Operação                                                                     |
| ------------------- | ---------------------------------------------------------------------------- |
| Quartel-general     | Autoriza obras e ampliação da planta.                                        |
| Ferreiro            | Equipamentos em lote, aprimoramento e reciclagem pela economia do RPG.       |
| Alquimista          | Consumíveis e catalisadores em lote.                                         |
| Refinaria           | Gel concentrado, liga óssea, cristal refinado e núcleo estabilizado.         |
| Oficina de Runas    | Essência purificada e encantamento de equipamentos.                          |
| Armazém             | Maior espaço para materiais, buffers, água e energia.                        |
| Torre Arcana        | Conversão de cristais e núcleos em energia e expansão do estoque arcano.     |
| Biblioteca          | Aquisição de tecnologias quando os pré-requisitos e o saldo permitem.        |
| Academia            | Acesso pago a treino e uso das regras de progressão existentes.              |
| Santuário           | Recuperação de vida e mana por uso de vaga, moedas e água.                   |
| Câmara de Invocação | Produção de catalisadores com reagentes refinados.                           |
| Sala de Expedições  | Lotes de poções com retirada pelo autor e tarefas com destino e suprimentos. |
| Portal              | Entrada em masmorras e encontros pelas regras de acesso da campanha.         |
| Tesouraria          | Tetos de compra, controle de gastos e reservas de moedas.                    |
| Mercado             | Compra, venda e reposição de quatro insumos renováveis.                      |

O Ferreiro e o Alquimista usam custos e desbloqueios das receitas portáteis. Na indústria, níveis alteram paralelismo, tempo e eficiência energética. Ao iniciar, o lote adquire saldo e energia atomicamente. Se o buffer lota, o lote espera sem consumir nova energia. Recolher libera a vaga e equipamentos ganham UID na entrega. Cancelar após o início consome o custo já debitado. O mercado recompõe escassez e absorve excesso em períodos de 600 ticks. Compra e venda descontam o saldo real, com preços marginais e limites definidos pelo script. A margem foi verificada em todos os estoques possíveis dos quatro materiais. [Contrato](production-09.md) · [Catálogo de instalações](../packages/engine/src/facilities.ts) · [Receitas](../packages/engine/src/industryCatalog.ts) · [Mercado](../packages/engine/src/market.ts)

## API, ensino e interface

O host usa `Building`, `IndustrialRecipe` e `Material`. Comandos como `can_build`, `enqueue_production`, `collect_production`, `set_industrial_reserve` e `market_buy` expõem as decisões centrais. O grimório ensina plantas e lotes, cadeias de refino e runas, controle de fluxo, energia, serviços, expedições, comércio e oficinas. Os 14 objetivos são concedidos por operações que deram resultado, entre elas liberar uma saída bloqueada, recolher uma etapa de refino e negociar pelo mercado. O grafo deriva insumos e saídas dos catálogos. A inspeção mostra ocupação, espera e inatividade dos lotes ainda registrados. O fluxo de insumos mostra produção, consumo, desperdício e saldo do ledger compartilhado. [API](../packages/engine/src/api.ts) · [Tecnologias](../packages/engine/src/tech.ts) · [Lições](../apps/game/src/lessons09.ts)

## Balanceamento e escala

O ensaio de meia hora em duas seeds comparou as estratégias A–H com o interpretador real. A base sem coordenação deixou 15 lotes prontos e entregou zero. A operação com demanda e reservas entregou 42. A operação com prioridades e conversão de energia entregou 303. A base integrada entregou 324 e gastou 9.688 moedas a mais do que arrecadou, sob compra intensiva. Uma refinaria alimentada por sete coletores continuou entregando no último terço da meia hora nas duas seeds. As cadeias integradas de maior débito saturaram estoques no ensaio. [Balanceamento](balance-09.md)

O A/B dos 12 cenários legados variou de −2,4% a +2,0%. Em 80 instalações e 32 agentes, o ensaio curto mediu 45.136 ticks/s, 196.126 instruções/s, 1.074 trabalhos/s e 80.401 bytes no save de mundo. O maior snapshot nesse cenário mediu 3,16 ms. Um avanço de 500 ticks chegou a 11,06 ms. A variação de heap inclui alocações temporárias e coleta. [Benchmarks](benchmarks-09.md)

## Determinismo, persistência e falhas

O relógio agendado aplica obras, conclusões, saídas e reposição antes do próximo despacho Python. Um save de trabalho ativo foi restaurado com fragmentos de um e 13 ticks e produziu o mesmo estado completo. O ensaio de contenção de 32 aventureiros limitou os débitos ao saldo e rejeitou entregas repetidas. Ordens aceitas persistiram depois de erro no autor. A versão 11 preserva o relógio, os prazos, filas, estados de espera, recursos, orçamento e mercado. Os scripts carregam inativos. A versão 9 solo e a 10 da guilda continuam válidas e carregam sem planta construída. O navegador verificou migração, autosave, carregamento e retomada. [Testes do motor e Worker](../apps/game/src/runtime/base09.test.ts) · [Jornadas de navegador](../tests/e2e/base09.spec.ts)

## Validação

- Vitest com CPython real. **824 passaram**. Outros 14 são suítes opcionais condicionadas por ambiente. O benchmark industrial, cuja execução padrão é ignorada, passou em execução própria. [Vitest](benchmarks/vitest-09.txt) · [Benchmark](benchmarks/scale-09.txt)
- Playwright com Chrome e zero tentativas extras. **47 passaram** na série e **47** em quatro workers. As jornadas da base bloquearam requisições externas. Sete cenários opcionais de galeria e medição legada foram ignorados por configuração. [Série](benchmarks/e2e-09-serial.txt) · [Paralelo](benchmarks/e2e-09-parallel.txt)
- ESLint, TypeScript, Prettier e build passaram. O build avisou sobre o bundle principal de cerca de 6,5 MB e anotações do Zod interpretadas pelo Rollup. [Log do build](benchmarks/build-09.txt) · [Formato](benchmarks/format-09.txt)

## Evidência visual

| Resolução e origem                                         | Capturas                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1366 × 768 · Save semeado, obras executadas pela UI        | [Base inicial](screenshots/09-base-inicial.png)                                                                                                                                                                                                                                                                                                                                                                                       |
| 1440 × 860 · Fixture industrial, scripts reais             | [Produção simultânea](screenshots/09-producao-simultanea.png), [fila e backpressure](screenshots/09-fila-e-backpressure.png), [falta de energia](screenshots/09-falta-energia.png), [grafo](screenshots/09-grafo.png)                                                                                                                                                                                                                 |
| 1440 × 860 · Campanha legítima e continuação no navegador  | [Base intermediária e guilda](screenshots/09-guilda-industrial-legitima.png), [mercado](screenshots/09-mercado.png)                                                                                                                                                                                                                                                                                                                   |
| 1920 × 1080 · Save semeado com obras concluídas pelo motor | [Base avançada](screenshots/09-base-avancada.png), [ferreiro](screenshots/09-blacksmith.png), [alquimista](screenshots/09-alchemist.png), [refinaria](screenshots/09-refinery.png), [torre](screenshots/09-arcanetower.png), [armazém](screenshots/09-warehouse.png), [academia](screenshots/09-academy.png), [santuário](screenshots/09-sanctuary.png), [árvore](screenshots/09-arvore.png), [grimório](screenshots/09-grimorio.png) |

## Limites e recomendação

A campanha legítima validou nove instalações em 8 × 8. A planta com as quinze classes usou um save semeado e o limite de 80 foi exercitado pelo benchmark. A fila e a análise de atividade mostram uma janela limitada pelo histórico. O mercado opera sobre quatro insumos renováveis. A revenda de equipamento, consumíveis e intermediários está fora do catálogo atual. A estabilidade de uma cadeia completamente autossuficiente de alta vazão e a recuperação do investimento por instalação ficaram sem medição isolada. A integração da base permite começar a 10 quando autorizada. Use os cenários de contenção, estoque cheio e save durante produção como alvos para o futuro depurador.
