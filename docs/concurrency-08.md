# Contrato de concorrência da 08

## Autoridade e propriedade

| Escopo      | Autoridade e estado                                                                                                                                                                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campanha    | Um `World` no Worker, com `tick`, seed, tecnologias, objetivos, RNG da produção e recompensas únicas de `encMeta`. Configuração, código inicial e nome vêm do save.                                                                                                                 |
| Guilda      | Produção, moedas e materiais são compartilhados. `deposit` e `spend` aplicam as transações e atualizam o ledger. Coordenação usa mensagens, reservas, memória e filas com limites explícitos.                                                                                       |
| Aventureiro | Identidade estável, nome, função, posição, atributos, equipamentos, níveis, mochila, efeitos, cooldowns, estado de treino e disponibilidade. O herói inicial conserva os campos históricos. A regra existente recebe os campos do aventureiro ativo durante cada operação síncrona. |
| Contexto    | Arena econômica compartilhada. Células, monstros, fusões, água e respawns são processados uma vez. Encontros e masmorras têm estado próprio e eventos qualificados pelo contexto.                                                                                                   |
| Execução    | Um `Session` e um `Runner` lógico por aventureiro, sobre o mesmo `World`. Código, pilha, escopos, instruções e falhas ficam isolados. O Worker controla a velocidade de apresentação e publica snapshots em pontos seguros.                                                         |

## Relógio e ordem

O tick é da campanha. O agendador considera cada prazo individual e o próximo evento do motor. O efeito inicial de uma ação ocorre no tick da chamada. A duração determina quando o aventureiro volta a executar. Dois custos simultâneos de 100 ticks normalmente ocupam o mesmo intervalo global.

1. Ao avançar para um tick, processar água, agenda de RPG e células na ordem histórica. Eventos locais vencidos respeitam a ordem interna de cada contexto. Entre agendas individuais simultâneas, a ordem é a identidade estável, começando pelo herói inicial.
2. Antes de despachar instruções, resolver expirações de reservas, prazos e entregas de coordenação vencidas. A instrução seguinte só pode rodar após a disponibilidade e a resolução de suas esperas.
3. Despachar no máximo uma instrução por aventureiro elegível em cada tick, em ordem determinística com início rotativo. Cada chamada de host valida e efetiva sua mutação antes de entregar controle. Uma leitura anterior de estoque não reserva o valor. Uma coleta esvazia o espólio dentro da mesma operação que o credita.
4. Saltar somente até o mínimo entre a próxima execução, o próximo evento do motor, mensagens ou prazos. Locks, filas e créditos regem as disponibilidades lógicas, sem depender da velocidade do Worker.

Em campanha individual, conservar o laço anterior de `Session`, inclusive término, passo, tempo restante das ações, eventos e resultados do RNG. Pausa global congela o tick. Pausa individual congela o interpretador e deixa o mundo e as ações já efetivadas seguirem. Passo com o mundo pausado usa a mesma linha temporal e mantém os demais interpretadores congelados durante o passo.

## Ações, reservas e restauração

- Ações legadas validam e aplicam efeitos no início, sem duplicá-los na liberação do interpretador. `move`, `attack` e `collect` retornam `None`. Interromper o script não devolve recursos nem adianta a disponibilidade física.
- A disponibilidade econômica é o estoque total menos as reservas alheias. A reserva vincula aventureiro e execução, possui prazo e é consumida atomicamente pelo gasto do proprietário. O fim de uma execução libera a parcela ainda reservada. O ledger registra apenas o gasto efetivo.
- Saves mantêm o relógio, os prazos de ações físicas iniciadas e os estados de campanha. Os interpretadores carregam inativos. Efeitos iniciais já gravados não são reaplicados. Locks e reservas de execuções que não serão retomadas são liberados e tarefas reivindicadas voltam à fila conforme a política de tentativas. Mensagens persistidas mantêm ordem e conteúdo. Nenhum tick passa durante a leitura do save.
- Dados compartilhados passam por cópia com limites de tamanho e profundidade. Um script não recebe a pilha, as variáveis ou as referências mutáveis de outro. O Worker não é a barreira de segurança. A validação estática e o host fechado permanecem autoritativos.

## Prova antes de expandir

Com dois agentes, provar sobreposição de ações, relógio único, isolamento de variáveis, falha individual, contenção de coleta e equivalência entre lotes. Com um, preservar a suíte da campanha anterior. Os dados de referência estão em `docs/benchmarks/pre-08-*.json` e `tools/ref/pre-08.cjs`.

## Coordenação e limites

- IDs estáveis de 1 a 32. A capacidade deriva das tecnologias. O estoque e o ledger pertencem à campanha. Equipamentos, UID dentro do inventário, consumíveis e recargas pertencem ao aventureiro. A política de energia é individual e a fração de consumo é contabilizada em um único acumulador do estoque.
- Mensagens FIFO por chegada, com entrega no tick seguinte, máximo de 32 pendentes por destinatário e 256 no total. Envio coletivo cabe inteiro ou falha. Valores aceitos incluem None, booleanos, números, texto, listas, tuplas e dicionários com chaves de texto. O limite é de 256 valores, profundidade 6, 64 elementos por coleção e texto de até 256 caracteres.
- Memória de 64 chaves. Leitura e escrita copiam o valor. Soma usa inteiros seguros. A comparação condicional usa igualdade do subconjunto Python no mesmo despacho da escrita.
- Locks exclusivos e semáforos entre 1 e 8 permissões têm fila FIFO por nome. O prazo faz parte do pedido. Um ciclo aparece no painel e o resto da guilda continua elegível. Quem acaba, falha, é derrotado ou recebe comando de interrupção libera posses da execução.
- Filas FIFO por nome. A reivindicação dura 1.000 ticks e tem até três tentativas. O script precisa tornar seus efeitos repetíveis quando houver nova tentativa. O motor invalida a posse anterior.
- Uma reserva espacial restringe ataque, coleta, invocação, limpeza, bênção, catalisador, troca rúnica e formação de mecanismos coletivos da arena. A movimentação, o respawn e os eventos do mundo seguem normalmente.

## Contextos

Cada sítio da masmorra tem um registro autoritativo na campanha. A entrada é exclusiva por sítio. Dois aventureiros podem explorar mapas distintos simultaneamente. Baús e recompensas continuam únicos no próprio mapa.

Um encontro do líder recebe até três convidados. Golpes diretos dos inimigos priorizam o líder. Áreas anunciadas também atingem convidados em células afetadas, com defesa e esquiva de cada participante. Um convidado derrotado deixa o encontro. A derrota do líder encerra a tentativa. Os atributos dos inimigos seguem o catálogo. A primeira vitória credita recursos e receita à campanha uma vez. XP de ações e de vitória vai para quem as efetivou. Cura direcionada usa o custo e o cooldown de Cura e alcança aliados vivos até duas células no mesmo encontro.

## Save v10

Campanhas com guilda persistem cursor rotativo, prazos físicos, serviços e referências aos contextos. Campanhas carregadas ficam em repouso até o jogador iniciar um script ou dar um passo. A campanha individual v9 representa o integrante inicial e pode abrir diretamente. O primeiro recrutamento cria o registro expandido da guilda. Estatísticas de execução, pilhas, consoles e objetos Python são reconstruídos a cada execução. O ledger, os objetivos, o RNG e o progresso do mundo são persistentes.
