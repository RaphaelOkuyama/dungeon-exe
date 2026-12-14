# Contrato do Juiz de Código

O juiz executa Python no interpretador existente. Cada caso recebe um LabRun e um World independentes. A definição pública contém o objetivo, os limites e os casos de prática. O Worker mantém a escolha dos casos ocultos e publica um resultado agregado sem sementes, entradas, saídas esperadas, logs ou cópias de mundos.

O Worker da campanha recebe o código e o identificador do contrato. Ele conduz a avaliação e aplica o recibo no mesmo World autoritativo. Uma avaliação pública não pode gerar recompensa. A primeira aprovação e cada melhoria de medalha são aplicadas uma vez. O cancelamento e a troca de campanha invalidam um resultado ainda pendente.

O orçamento simulado de ticks e passos da VM é independente do profiler e do tempo real. O tempo real pode interromper uma execução operacionalmente. Aprovação exige cumprir regras e invariantes. Os níveis de medalha comparam somente resultados corretos do mesmo contrato e versão.

A assinatura inclui Python, versão do contrato, versão do motor e hashes dos scripts enviados. Cada veredito pode ser reproduzido internamente com as mesmas definições e casos. Conteúdo oculto existe no dispositivo em uma instalação offline.

O medidor da VM registra um passo por despacho efetivo, inclusive o passo que falha, sem incluir pausas do depurador. Custos do interpretador, custos retornados pela API e ticks globais são valores separados. Os contadores por agente são acumulados nas execuções do Laboratório. As tentativas de minijogo da campanha conservam o acumulado após a entrada, contagem de reinícios, ações, autor e duração. A chamada de entrada pertence à execução anterior à tentativa. Recordes legados têm uma indicação de medição parcial.

O save v13 contém recibos, recompensas já reivindicadas e o checkpoint da Torre. O histórico tem até 80 recibos e 640.000 unidades UTF-16 de código somado. A remoção dos recibos mais antigos por capacidade preserva o direito de recompensa já registrado. Os saves v9–v12 continuam aceitos. A preferência de exibição do Mentor fica no IndexedDB da campanha.
