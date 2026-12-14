# Relatório da implementação 12/15

| Incremento      | Resultado                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| A — Auditoria   | Referência pré-12 congelada. Baseline de 988 testes e auditoria dos recordes, desempenho e dependências industriais da 11.          |
| B — Academia    | Dez trilhas, lições do Grimório, exemplos executáveis, exercícios, modos de estudo e competências associadas a evidências.          |
| C — Mentor      | Diagnóstico offline solicitado pelo jogador, evidência do caso público, cinco níveis de dica e preferência persistida por campanha. |
| D — Juiz        | Oito modalidades, VM real, casos públicos e ocultos isolados, limites, invariantes, vereditos, nota e medalhas.                     |
| E — Contratos   | 40 contratos, incluindo os dez minijogos e um cenário industrial renovável com estoque inicial reduzido.                            |
| F — Torre       | 30 andares jogáveis, seis provas, reapresentação, histórico e checkpoint cumulativo.                                                |
| G — Interface   | Academia, Mentor, contratos, torre, comparação de resultados, restauração de fontes e prática no Laboratório. Save v13.             |
| H — Verificação | Referências executadas, jornada legítima até o andar 30, testes diferenciais, validação offline e medições independentes.           |

## Auditoria, execução e determinismo

Na 11, os recordes podiam usar o contador de chamadas de um script desde o reinício. A VM da 12 mede passos efetivos, computação, custos da API e chamadas. A tentativa mantém acrescido o trabalho do aventureiro depois de restart ou save. A equipe soma métricas das VMs. O relógio global, ações válidas, inválidas e reinícios têm contadores independentes. Os recordes antigos permanecem disponíveis com a marca de medição parcial e não substituem os recordes medidos. O teste de execução reproduz o resultado de duas VMs com um reinício no mesmo relógio e compara a contagem depois da reprodução.

A auditoria pré-12 encontrou o resíduo de performance histórico da 10 registrado na 11 e reproduziu a suíte de 988 testes. A triagem A/B desta mudança apontou −6,3% em coleções e −5,9% em treino de slime. A repetição isolada mostrou +4,0% e −0,7%, respectivamente. A comparação usa os mesmos cenários no motor pré-12 e no atual. [Benchmarks](benchmarks-12.md) · [Implementação 11](report-11.md)

## Academia e Mentor

As trilhas vão de primeiros comandos a engenharia de software. Seus módulos referenciam as lições existentes e mostram objetivo, sintaxe, parâmetros, retorno, pré-requisitos, exemplos e exercícios. Modo guiado revela mais explicações. Modo independente reduz o apoio. Modo avaliação prioriza o exercício. Os links de contrato ligam os conteúdos aos casos de prática.

As competências aparecem como introduzidas, praticadas, demonstradas ou consolidadas. Tentativas, aprovações e ouro fornecem evidência crescente por trilha. O Mentor usa erros de recuo, nome, desbloqueio, divisão, índice e argumento, além de limites, ações recusadas, objetivos e saídas incorretas. O jogador pode pedir a pergunta inicial, o foco no objetivo, a explicação contextual, uma técnica para depurar ou um exemplo. O diagnóstico usa mensagens da VM e métricas, e o histórico dos recibos permite rever as evidências. [Currículo](education-12.md)

## Juiz, pontuação e recompensas

O Worker usa um LabRun novo para cada caso e o mesmo interpretador Python da campanha. Ele executa função isolada, script individual, guilda, desafio espacial, combate, produção, indústria e testes de mutação. Os casos públicos informam entrada, resultado ou objetivo, e podem abrir uma sessão experimental. A avaliação oculta usa fronteiras, sementes, alvos diferentes e etapas. Só o Worker importa os casos ocultos. Os relatórios ocultam entradas, sementes, locais, saídas, mensagens e traces dos casos privados.

Cada execução tem limites de ticks, instruções, eventos, agentes e tamanho de script. O interpretador mantém os limites lógicos de coleções, valores e chamadas. O Worker cede controle entre lotes e interrompe avaliações operacionalmente longas. Os invariantes leem recursos, origem de ações, condição de vida, estoque e energia onde aplicável. Erro de código, ação inválida, caso errado, objetivo pendente, limite, violação, cancelamento e erro interno têm vereditos distintos.

A nota mostra a taxa de casos aprovados. Bronze exige correção integral, prata exige eficiência intermediária, e ouro exige a melhor faixa de instruções e zero ações inválidas acompanhadas. Recompensas concedidas são moedas, medalhas, registros de competência e acesso aos andares seguintes. As melhorias pagam apenas faixas ainda não concedidas. A aprovação, o recibo e o desbloqueio entram juntos na campanha. Prática, erro interno e cancelamento não concedem recursos. [Contrato técnico](judge-12.md)

## Catálogo, Torre e indústria

Os fundamentos incluem aritmética, condição, iteração, função, lista, dicionário, conjunto, pilha e fila. Busca, ordenação, alcance, menor caminho e menor custo cobrem algoritmos. Patrulha, abates, coleta e sobrevivência cobrem movimento, combate e estratégia. Os contratos de guilda incluem contador cooperativo, troca de mensagens e fila com produtor e consumidor.

O repertório industrial inclui produção local, dois operadores, reserva de energia e a Cadeia Autossuficiente. Em dez sementes independentes, a cadeia entregou 7–8 poções no último terço, com energia observada de pelo menos 15, sem usar compras ou núcleos iniciais. A planta usa os custos existentes e a duração de 36.000 ticks. O contrato avalia coleta real de núcleo, gel, carga, faixa de estoque e entregas em ambas as janelas. [Balanceamento](balance-12.md)

Os minijogos são Serpente, Sokoban, Tetraminós, Campo de Runas Aprendiz, Espelhos, Cerco, Circuitos, Sudoku, Xadrez e Autômatos. Campo de Runas usa o cenário dedutível e o objetivo parcial de revelação segura. O benchmark independente aprovou 40 de 40 casos em Serpente, Tetraminós, Runas e Sudoku. Engenharia de software inclui testes de mutação, diagnóstico de resultado, otimização e prova integrada. [Matriz de sementes](benchmarks/judge-seeds-12.json)

A Torre usa 30 objetivos e seis provas. A prova integrada combina coleta e produção coordenadas, mapeamento em dois agentes e verificação de uma soma com asserção e orçamento. Testes internos executaram uma referência para cada contrato. Entradas públicas fixadas, efeitos colaterais em funções, autoria cooperativa forjada, testes vazios, exceções e código fora do orçamento exercitaram caminhos de reprovação.

## Laboratório, versão e migração

Um caso público abre o cenário no Laboratório, com os scripts correspondentes, parâmetros e replay. O jogador pode alterar o experimento, ver escopos, usar testes e criar outra execução. O editor da Academia conserva o rascunho enquanto a campanha está aberta. O recibo preserva Python, hash, código exato, versão do contrato, assinatura do motor e métricas. O histórico permite revisar duas versões e restaurar a fonte.

O save v13 só é aplicado quando existe progresso da Academia. Os formatos legados continuam válidos. A leitura valida medalhas, autoria, tamanho e ordem dos recibos. As instalações, aventureiros, artefatos e progresso educacional podem coexistir. A cópia experimental exclui os dados da Academia. A assinatura usada para reprodução ainda identifica o formato do Laboratório e invalida execuções com regras incompatíveis. As interfaces do catálogo, dos scripts e dos relatórios têm a linguagem como parte do contrato. Python é a única linguagem operante.

## Jornada legítima

A campanha da seed 7 partiu do primeiro slime, comprou coleta, repetição e Academia com moedas ganhas pelo jogo. Um código fixo passou no caso de prática e foi reprovado pela avaliação secreta. A versão corrigida passou e o progresso continuou em ordem pelos seis setores. O teste gravou e restaurou o save no andar 30 e voltou a executar um comando normal de campanha. A jornada de navegador saiu de uma criação de campanha pela API do jogo, comprou os conhecimentos pela interface e confirmou o primeiro andar, a recompensa única e a recuperação ao recarregar. Cenários de treino e saves semeados ficam identificados nos testes. [Save da jornada](benchmarks/journey-12-world.json)

## Evidências e limites

O Vitest com CPython real aprovou 1.040 testes. Vinte e dois ensaios opcionais estavam desativados na rodada padrão. A execução dedicada da Academia aprovou 53 testes, incluindo os três ensaios opcionais desta fase. TypeScript, ESLint, Prettier e build passaram. O build conserva os avisos do Vite sobre anotações do Zod e o tamanho do pacote principal. [Vitest](benchmarks/post-12-vitest.txt) · [Matriz](benchmarks/education-matrix-12.txt) · [Formato](benchmarks/format-12.txt) · [Build](benchmarks/build-12.txt)

O Playwright aprovou 75 jornadas com um worker e 75 com quatro workers, com zero retries. Sete galerias ou medições opcionais ficaram desativadas nas rodadas completas. Duas verificações legadas foram sincronizadas com o quadro da interface e com as linhas de saída do script, mantendo os resultados esperados. Após ajustar a quebra de títulos longos, as quatro jornadas da Academia passaram de novo e a medição opcional de latência passou separadamente. [Série](benchmarks/playwright-12-serial.txt) · [Paralelo](benchmarks/playwright-12-parallel.txt) · [Academia](benchmarks/playwright-12-focused.txt) · [Latência](benchmarks/ui-post-12.json)

As imagens da Academia e da Torre foram geradas no navegador em 1366×768, 1440×860 e 1920×1080. Os testes de interface bloqueiam rede externa. As evidências registram trilha e exercício, mural, prática pública, Mentor, falha, medalha, histórico, comparação, competências, prova e prática no Laboratório. [Jornadas do navegador](../tests/e2e/academy12.spec.ts)

| Origem                                         | Evidência                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campanha legítima no navegador                 | [Academia](screenshots/12-1366-academia.png), [caso público](screenshots/12-1366-caso-publico.png), [recorde da Torre](screenshots/12-1366-torre-medalha.png)                                                                                                                                      |
| Campanha legada                                | [Trilha e exercício](screenshots/12-1440-trilha-exercicio.png), [exemplo no Laboratório](screenshots/12-1440-laboratorio-exemplo.png), [Mentor](screenshots/12-1440-mentor-reprovacao.png), [comparação](screenshots/12-1440-comparacao.png), [competências](screenshots/12-1440-competencias.png) |
| Campanha semeada                               | [Contrato avançado](screenshots/12-1920-contrato-avancado.png), [prática pública depurada](screenshots/12-1920-laboratorio-publico.png), [erro](screenshots/12-1920-erro-publico.png)                                                                                                              |
| Save da jornada legítima com a Torre concluída | [Prova integrada aprovada](screenshots/12-1920-prova-integrada-aprovada.png)                                                                                                                                                                                                                       |

O painel de competências registra evidência de tarefas no jogo. A avaliação com participantes humanos iniciantes segue pendente. Entre os exemplos da especificação, variações de exploração de masmorra, combate e logística ainda cabem no catálogo. A prova final opera em três cenários isolados, com objetivos progressivos. O cenário industrial comprova uma janela finita de funcionamento. A rubrica de ações do juiz cobre ataques, coletas, movimentos e minijogos. Saldos detalhados dos casos públicos ficam no Laboratório. O orçamento operacional pode interromper um computador muito lento. A proteção de casos ocultos vale para a interface e o host do jogo em um ambiente offline.

O resultado desta fase sustenta planejar a 13 após revisar os limites pedagógicos com iniciantes e decidir a cobertura esperada de cenários avançados. A implementação 13 depende de novo pedido.
