# Relatório da implementação 11/15

Uma campanha nova chegou ao tick **549.948**, com **31 tecnologias adquiridas**, quatro desafios vencidos, Coroa da Serpente, Ampulheta Arcana, nove escamas e nove fragmentos. O roteiro começou com automação e compra pela árvore. Venceu a Câmara, completou a Serpente, usou suas escamas para forjar a Ampulheta, montou um circuito e repeliu o Cerco. Comparou duas estratégias no Laboratório e restaurou a campanha com o mesmo estado de desafios. [Jornada](benchmarks/journey-11.txt) · [Save legítimo](benchmarks/journey-11-world.json)

## A–H

| Incremento                  | Estado verificado                                                                                                                                                                                                                                                                        |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Ferramentas e auditoria | Timeline, grafo de espera, breakpoints que acompanham inserção, matriz, inspeção de replay e ramificação existem no jogo. O navegador verificou os dois gráficos e a edição. A causa de parte do custo da sonda foi encontrada. A base industrial segue sem autossuficiência comprovada. |
| B · Infraestrutura          | Catálogo, ciclo de vida, RNG por tentativa, estado por aventureiro, validação de conteúdo e recordes locais compartilham o motor.                                                                                                                                                        |
| C · Serpente                | Tabuleiros em cinco tamanhos, colisões, orbes, corpo, liberação da cauda e escamas com aplicação demonstrada na campanha.                                                                                                                                                                |
| D · Espaço                  | Sokoban, Tetraminós, Campo de Runas e Espelhos responderam a código e foram renderizados no navegador.                                                                                                                                                                                   |
| E · Estratégia e simulação  | Cerco, Circuitos, Sudoku, Xadrez e Autômatos passaram por estratégias de referência e visualização a partir do estado.                                                                                                                                                                   |
| F · Artefatos               | Dez regras alternativas e custos definidos em catálogo. Coroa e Ampulheta na jornada legítima.                                                                                                                                                                                           |
| G · Integração              | Salão, 12 tecnologias e lições, objetivos por evento, tabuleiros, recordes, replay visual e dez cenários experimentais.                                                                                                                                                                  |
| H · Validação               | Duas seeds para 48 execuções de estratégias, geração e solucionabilidade, progressão, saves v12, auditoria legada e E2E. A cobertura comparativa tem os recortes abaixo.                                                                                                                 |

## Auditoria da 10

A retomada encontrou o motor e as lições prontos, quatro falhas nos testes e as integrações de campanha e Laboratório pendentes. Foram corrigidas documentação de API, prova de recomposição das runas, verificação direcional do artefato e divisão dos ensaios das câmaras. Na interface, faltava registrar a faixa de Desafios na árvore. O grafo e a timeline sumiam entre snapshots do diagnóstico. A versão atual retém o último diagnóstico até receber o próximo.

A timeline marca eventos reais por aventureiro e categoria. O grafo mostra os donos e dependentes de travas. A edição no Monaco desloca o breakpoint associado; o script antigo fica marcado até nova execução. A matriz expande e valida os eixos antes de executar. A inspeção retorna a uma instrução por replay e a ramificação executa o código atual do editor a partir da situação reconstruída.

No industrial, a política de demanda coordenada entregou 48 lotes em cada seed e parou no trecho final. O piso deixou oito de energia. Um núcleo inicial foi consumido. Um consumidor terminal e uma fonte renovável de núcleos faltam no roteiro medido. A auditoria não alterou a economia industrial para encobrir o gargalo. [Dados industriais](benchmarks/selfsuff-11.md) · [Auditoria de desempenho](benchmarks-11.md)

## Motor, aprendizado e economia

A tentativa guarda configuração, seed, tick, estado, pontuação, ações, artefato e regra selecionada. A agenda global resolve gravidade, ondas e prazos. A movimentação de outros aventureiros continua na mesma ordem do agendador. As regras e comandos dos dez tabuleiros, efeitos dos dez artefatos, interfaces, limites de histórico e origens de moedas, fragmentos e escamas estão no contrato. [Contrato](challenges-11.md)

A árvore acrescenta Salão, Blocos Rúnicos, Coroa, Vínculo de Artefatos, Tetraminós, Inferência, Espelhos, Cerco, Circuitos, Restrições, Xadrez e Autômatos. O Grimório usa exemplos executáveis e os objetivos são ligados à conclusão e a marcos observados. O Salão mostra requisitos, custos, recordes por configuração e as últimas tentativas. Pontos do script registrados com `trace_value` desenham trajetórias no replay. A árvore de valores permite abrir coleções, filas e matrizes registradas. [Lições](../apps/game/src/lessons11.ts) · [Objetivos](../packages/engine/src/objectives.ts)

## Balanceamento, performance e segurança

O ciclo hamiltoniano completou a Serpente nas duas seeds. A reta colidiu em quatro ações. BFS e busca direta colidiram. O planejamento da cauda permaneceu ativo até o limite, e a estratégia híbrida venceu uma das duas seeds. Houve uma estratégia vitoriosa por desafio na matriz, além de validações internas de mapas, circuitos, Sudokus, lances e padrões celulares. [48 execuções e solucionabilidade](balance-11.md)

O motor impediu contextos físicos simultâneos no mesmo aventureiro, preservou informação oculta dos sensores e resolveu o prazo da Ampulheta no mesmo tick com lotes diferentes. O teste do Worker confirmou que o snapshot leva a tentativa do membro selecionado. O save v12 registra os novos dados e os saves v9–v11 continuam compatíveis. O Laboratório tem estado independente com marca experimental recusada pela importação de campanhas.

Os três cenários legados com perda acima de 5% na triagem foram repetidos isoladamente. As quedas ficaram entre 1,1% e 3,6% diante do pré-11. Em uma base de 15 instalações com 32 agentes e oito Sudokus ativos, foram observados 68.756 ticks/s, maior snapshot de 1,38 ms e save de 80.264 bytes. [Benchmarks](benchmarks-11.md)

## Testes e evidências

- Vitest com CPython. **988 passaram** e 19 foram ignorados por configuração dos ensaios opcionais. Os benchmarks novos rodaram separadamente. [Vitest](benchmarks/vitest-11.txt)
- Playwright com Chrome. **71 passaram** em série e **71** com quatro workers. Sete testes opcionais foram ignorados. Zero retries. O ajuste final do resultado da ramificação foi verificado nas 12 jornadas focadas. As jornadas novas bloqueiam rede externa. [Série](benchmarks/e2e-11-serial.txt) · [Paralelo](benchmarks/e2e-11-parallel.txt) · [Focados](benchmarks/e2e-11-focused.txt)
- ESLint, TypeScript, Prettier e build passaram. O Vite emitiu os avisos de tamanho do bundle e posição de anotações do Zod. [Build](benchmarks/build-11.txt) · [Formato](benchmarks/format-11.txt)

Foram inspecionadas 21 capturas em 1366 × 768, 1440 × 860 e 1920 × 1080.

| Origem                                       | Capturas                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Campanha legítima e continuação no navegador | [Salão](screenshots/11-salao.png), [recordes](screenshots/11-recordes.png), [artefatos](screenshots/11-artefatos.png), [Serpente pequena](screenshots/11-serpente-pequena.png)                                                                                                                                     |
| Save antigo semeado, ações por script        | [Sokoban](screenshots/11-sokoban.png), [Serpente avançada](screenshots/11-serpente-avancada.png)                                                                                                                                                                                                                   |
| Fixtures, ações por script                   | [Tetraminós](screenshots/11-tetromino.png), [Runas](screenshots/11-runes.png), [Espelhos](screenshots/11-mirrors.png), [Cerco](screenshots/11-towers.png), [Circuitos](screenshots/11-circuits.png), [Sudoku](screenshots/11-sudoku.png), [Xadrez](screenshots/11-chess.png), [Autômatos](screenshots/11-life.png) |
| Fixture de guilda e execução concorrente     | [Timeline](screenshots/11-timeline.png), [grafo](screenshots/11-grafo-espera.png), [árvore](screenshots/11-arvore.png), [Grimório](screenshots/11-grimorio.png)                                                                                                                                                    |
| Cenário experimental com Python              | [Matriz](screenshots/11-matriz.png), [replay e trajetória](screenshots/11-laboratorio-visualizacao.png), [ramificação](screenshots/11-ramificacao.png)                                                                                                                                                             |

## Limitações e etapa seguinte

A matriz compara duas estratégias por jogo, com seis para a Serpente. A varredura de solucionabilidade usa quantidades diferentes conforme o jogo. Mestre em Campo de Runas pode pedir palpite. No Laboratório, dimensão, obstáculos e objetivo são definidos pelo tabuleiro escolhido. A inspeção de replay reexecuta desde a origem, e a ramificação recomeça os interpretadores. O recorde usa contagem observada pelas chamadas de API. Entre scripts reiniciados, essa contagem é um limite parcial da execução total. A exploração de todas as alternativas algorítmicas, o custo estrutural legado e a autossuficiência da base permanecem pontos de medição.

A integração de desafios sustenta uma futura etapa educacional. Antes de usar a 11 como referência de desempenho para a 12, mantenha a linha de base pré-11 e preserve a distinção entre as perdas antigas da 10 e as da integração dos desafios.
