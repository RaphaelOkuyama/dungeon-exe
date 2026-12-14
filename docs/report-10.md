# Relatório da implementação 10/15

O jogador ganha depurador, profiler, diagnóstico, Laboratório isolado, replays determinísticos e uma biblioteca de scripts com versões. Os três desbloqueios novos não dão poder no mundo. Uma campanha nova, semente 7, chegou às três ferramentas no tick **141 600** só jogando. Nenhuma ferramenta escreve vida, recursos, posição ou tecnologias. A exceção é a lista de objetivos, que ganha três entradas com recompensa 0. Há duas pendências reais: uma regressão de 2–4% com as ferramentas desligadas, que chega a 6% em um cenário, e partes da interface mais simples do que o pedido (itens 26, 31–32 e 47–49).

## 1. Estado dos incrementos A–H

| Incremento                               | Estado                                                                                                                                              |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Auditoria e instrumentação           | Feito. Baseline de 824 testes, referência `pre-10.cjs`, sonda opcional e avaliação somente leitura.                                                 |
| B · Depurador                            | Feito: breakpoints, condições, passos, watches, escopos, pilha, modo global e individual. A interface está no painel Depurar e na margem do Monaco. |
| C · Profiler e diagnóstico               | Feito. Profiler por linha, função e API; monitor industrial; grafo de espera; timeline. A timeline e o grafo aparecem só como texto (item 16).      |
| D · Laboratório e testes                 | Feito: 9 cenários, unitários, integração, concorrência e cancelamento.                                                                              |
| E · Benchmarks e análise                 | Feito: comparação por sementes, estatística, crescimento, trace e desafio de autossuficiência. A visualização de algoritmos é mínima (item 26).     |
| F · Replays                              | Feito no motor e na tela: gravar, verificar, divergência, busca e exportar/importar. A ramificação existe só no motor (item 32).                    |
| G · Interface, persistência e progressão | Feito: worker próprio do Laboratório, tela sob demanda, Biblioteca no IndexedDB v2, 3 techs, 3 lições e 3 objetivos.                                |
| H · Validação                            | Feito: A/B, custo por modo, jornada, 12 testes Playwright novos em série e em paralelo, capturas em três resoluções e documentos.                   |

## 2. Auditoria do interpretador

O interpretador já produzia um `Step` por comando, com ticks pendentes. Isso foi mantido. Foram acrescentados:

- uma sonda opcional chamada antes de cada comando e de cada nova volta de laço;
- `enter/leave` em chamadas de função do jogador;
- leitura de frames sem cópia mutável;
- captura da pilha no frame mais interno de um erro.

Os erros do host passaram de "runtime" para "action". Exceções do motor no worker viram `internal`, com o texto "não é um erro do seu código". `binop/cmp/index` foram levados ao escopo do módulo para o avaliador somente leitura reaproveitá-los.

## 3. Arquitetura de instrumentação

`Runner.setProbe(Probe | null)`. Com `null`, o custo é um teste de nulo por comando. `Debugger` é a sonda quando há breakpoint ativo, passo pendente ou profiler ligado. Fora disso, a sonda é removida (`Debugger.sync`). O profiler recebe o custo de cada passo e as chamadas ao host. [Ferramentas](developer-tools-10.md)

## 4. Identidade de scripts e execuções

`codeHash` (FNV-1a) identifica a versão do código. Ele aparece no editor como hash dos breakpoints, nos resultados do Laboratório e nas revisões da Biblioteca. Relatos de erro carregam hash, tick, aventureiro e pilha.

## 5. Breakpoints

A parada acontece antes da linha, com 0 ticks e sem executar o comando. Continuar não para de novo na mesma linha. Em laços, a parada acontece a cada volta. São no máximo 64 por aventureiro. A parada só vale se o hash do editor for igual ao da execução; editar o código mostra um aviso. Teste: `debugger.test.ts` e e2e "editar o código invalida os breakpoints".

## 6. Breakpoints condicionais

A condição é uma expressão somente leitura de até 200 caracteres, com orçamento de 2 000 nós. Chamadas ao host, funções do jogador, métodos que mutam e literais `dict`/`set` são recusados. Nesse caso a execução para com o motivo "condição inválida" e nada é executado. Teste com `attack()` como condição no e2e.

## 7. Step Into, Over e Out

As regras usam a profundidade da pilha: Entrar para no próximo comando, Pular quando a profundidade fica `<= d` e Sair quando fica `< d`. Funcionam com recursão. Entrar a partir de IDLE inicia a execução e para na linha 1. Um laço infinito não trava a interface.

## 8. Watch

Até 16 expressões somente leitura com orçamento de 5 000 nós. Valores grandes e cíclicos são cortados e marcados.

## 9. Inspeção de escopos

Os escopos aparecem em árvore expansível por frame. Variáveis alteradas desde a última parada são destacadas e parâmetros identificados. Limites da visualização: profundidade 3, 50 itens, 120 caracteres e 400 nós.

## 10. Call Stack

A pilha vem de `Runner.stack()` em `<módulo>` → funções, com a linha atual de cada frame. Erros guardam a pilha do ponto de falha.

## 11. Depuração de múltiplos agentes

- No modo global, a parada congela o relógio. A rodada do agendador é retomada no mesmo índice, e o teste prova estado idêntico com e sem a parada.
- No modo individual, só aquela sessão para.
- Um passo no modo global despacha só aquele agente. Essa mudança de agendamento é documentada e vale apenas durante a depuração.

## 12. Profiler de código

Por linha, mostra instruções e ticks (cálculo e ação). Por função, mostra chamadas, tempo inclusivo, exclusivo e a chamada mais cara. As esperas são separadas por tipo. As linhas quentes aparecem em quatro níveis no editor. Teste: soma das linhas igual ao total.

## 13. Profiler de gameplay

Por função da API, mostra categoria, chamadas, ticks, falhas, sensores repetidos idênticos, movimentos desfeitos e energia.

## 14. Métricas industriais

`IndustryMonitor` registra ticks por estado de cada instalação, entregas, cancelamentos, buffers, energia e comércio. Um bug foi corrigido durante a medição: o histórico do mercado desliza (128 registros) e o monitor contava a partir de um índice. Agora ele conta a partir do último registro visto.

## 15. Diagnóstico de concorrência

O grafo agente → trava → dono tem ciclos por DFS e oito classes de achado, sempre com evidência. O teste confirma um deadlock real e a recuperação pelo prazo da trava, e o contador sem atomicidade perde atualizações enquanto `atomic_add` não perde.

## 16. Timeline

Anel de 5 000 eventos com agregação. A interface mostra só a contagem e os descartes. **Não há linha do tempo gráfica.**

## 17. Arquitetura do laboratório

`LabRun` executa o `GuildSession` real sobre um clone, dentro de `workers/lab.worker.ts`. A tela `LabScreen` é carregada sob demanda e tem identidade visual própria (papel quadriculado claro).

## 18. Garantias de isolamento

- O Laboratório roda em outro worker e recebe a campanha só como cópia estruturada.
- `copyCampaign` troca a semente do RNG e recusa copiar se alguém estiver numa masmorra.
- Testes provam que o estado e o save da campanha ficam byte a byte iguais. O e2e confere moedas.
- Funções de laboratório chamadas na campanha dão erro claro.

## 19. Cenários configuráveis

Nove cenários com semente, número de agentes, arena e instalações, todos limitados (`LAB_LIMITS`). Há também a cópia da campanha.

## 20. Testes unitários

Cada `test_*` roda em mundo e interpretador novos. O programa principal vira linhas em branco para preservar a numeração. Resultados: PASSED, FAILED (com esperado e obtido), ERROR (com linha), TIMEOUT e CANCELLED. SKIPPED existe no tipo, mas nada o produz.

## 21. Testes de integração

Asserções sobre 16 métricas autoritativas e sobre a memória compartilhada (`shared:nome`). A interface permite adicionar e remover asserções.

## 22. Testes concorrentes

Contador com corrida, contador atômico e deadlock com recuperação são cobertos em `lab.test.ts`. Na tela, o mesmo código roda em N aventureiros.

## 23. Testes parametrizados

Há `lab_param` e casos com identificador por semente e variante. **A tela não tem matriz de parâmetros arbitrários.** O parâmetro é só a semente, mais `n` no crescimento.

## 24. Benchmarks comparativos

Duas versões rodam nas mesmas sementes (1, 10, 100 ou 1000). Cada versão mostra média ± desvio e mediana, e percentis com n ≥ 10. Erros e tempo esgotado são contados à parte. O resultado repetido é idêntico.

## 25. Análise de complexidade

Instruções e ticks de cálculo são medidos para n = 10…160, com inclinação log-log. No teste, o linear deu inclinação entre 0,8 e 1,2 e o quadrático acima de 1,7. O texto avisa que a amostra não prova complexidade assintótica.

## 26. Visualização de algoritmos

`trace_value` grava até 2 000 valores reais (`describeValue`), mostrados como lista por tick. **Não há animação nem gráfico de estruturas.**

## 27. Resultados de autossuficiência industrial

Nenhuma das seis políticas é sustentável numa janela de 30 minutos. As causas foram medidas: falta de energia (lotes em `WAITING_ENERGY` a partir de cerca de 60 000 ticks) e material refinado saturado em 42/42 sem consumidor. Os números da 09 se reproduzem. [Benchmarks §3](benchmarks-10.md)

## 28. Registro de replays

Formato 1 com estado inicial, parâmetros, comandos em (tick, instruções, seq), checkpoints com hash por chave e fim. `ENGINE_TAG` assina `CONFIG`, techs e instalações.

## 29. Reprodução determinística

O replay reexecuta pelo motor real e confere todos os checkpoints. Um checkpoint adulterado é localizado (número e chaves). Regras diferentes resultam em "incompatível". Um arquivo inválido é recusado antes de executar.

## 30. Checkpoints

Um a cada N ticks, configurável (a tela usa 1 000), com no máximo 400. Cada um tem hash global e hashes por chave de topo do estado.

## 31. Depuração temporal

A busca reconstrói o estado exato depois da instrução N, reexecutando do início, com as variáveis históricas. Continuar dali chega ao mesmo final. **A tela mostra o resumo e os agentes, mas não abre o painel Depurar sobre o estado histórico.**

## 32. Ramificações

Um `LabRun` novo a partir do estado buscado, com scripts reiniciados; o original não muda (teste). **Não há botão de ramificar na tela.**

## 33. Limites de histórico

2 000 comandos, 400 checkpoints, 8 MB por arquivo e 20 000 caracteres por código. Timeline de 5 000 eventos, trace de 2 000 e 5 000 asserções. Os limites foram aplicados; o pior caso de memória não foi medido.

## 34. Biblioteca de scripts

Fica no IndexedDB, fora do save: 200 scripts e 100 revisões por script. Inclui nome, nota, apagar com confirmação e restaurar como edição que pode ser desfeita.

## 35. Versionamento

Uma revisão nova só é criada se o código mudou. Ela é imutável, tem hash e pai, e o mesmo hash aparece no Laboratório.

## 36. Diff

Diff por linhas (LCS), com fallback acima de cerca de 2 000 × 2 000 linhas. Testado.

## 37. Novas tecnologias, lições e objetivos

- Tecnologias: `debugger` (150 moedas, exige `functions`), `profiler` (200, exige `debugger` e `time_sense`) e `laboratory` (250, exige `debugger` e `returns`).
- O `profiler` exigia `measure` no início. A jornada mostrou que isso prendia a ferramenta atrás da cadeia de criaturas, e a dependência foi trocada por `time_sense`.
- `lessons10.ts`: o exemplo de cada lição roda só com o fecho de pré-requisitos e os erros comuns falham de verdade.
- Objetivos `dev_first_break`, `dev_step` e `dev_profile`, com recompensa 0.

## 38. Progressão legítima

`session.journey10.test.ts` parte de uma campanha nova e compra o fecho na árvore. Chega às três ferramentas no tick 141 600, com nível 27 e 14 techs. Depois usa breakpoint e profiler e roda um teste no Laboratório sobre uma cópia, sem mudar a campanha.

## 39. Performance com ferramentas desativadas

A/B rigoroso (3 × 7 × 600 ms): −1,8% a −6,0% em ticks/s. Onze cenários ficaram até −4,4% e `treino_slime` em −6,0%. O A/A variou de −1,9% a +4,2%. A bisecção mostrou que os ganchos custam 1–2% e que cerca de 3% vêm de mudanças estruturais não isoladas. **Pendente.** [Benchmarks §1](benchmarks-10.md)

## 40. Performance com ferramentas ativadas

Depurador armado +5,4%, watches +4,9%, profiler +12,4%, diagnóstico +4,2% e gravação +4,4%. Cerca de 4 pontos de cada linha são do snapshot. O estado final foi idêntico em todos os modos.

## 41. Impacto no bundle e armazenamento

Tela do Laboratório com ~30 kB e worker de ~378 kB, ambos sob demanda; Biblioteca com ~4,5 kB. O pacote principal continua em ~6,5 MB, como na 09. O IndexedDB v2 só acrescenta `scripts` e `revisions`. O formato do save não mudou. [Build](benchmarks/build-10.txt)

## 42. Determinismo

Com breakpoints, watches e profiler, 12 paradas deram o mesmo estado. A guilda com parada global e os seis modos do benchmark também deram estado idêntico. Replays conferem todos os checkpoints.

## 43. Persistência e migrações

O teste de upgrade do IndexedDB v1 → v2 preserva a campanha. Os seeds de teste passaram a abrir o banco sem versão. O formato do save continua v9/v10/v11; techs e objetivos novos são só identificadores.

## 44. Testes aprovados e ignorados

- Vitest: **878 passaram** e 16 foram ignorados (824 e 14 antes). Os dois ignorados novos são os benchmarks condicionados a `BENCH10`. [Vitest](benchmarks/vitest-10.txt)
- Playwright, zero tentativas extras, rede externa bloqueada: **59 passaram** em série e **59** em 4 workers; 7 ignorados por configuração, como na 09.
- Os 12 testes novos de `dev10.spec.ts` cobrem breakpoint, condição, passos, watch, profiler, testes no Laboratório, isolamento, replay com busca, comparação, cancelamento, biblioteca, aviso de breakpoint obsoleto, funções de laboratório na campanha, integração com crescimento, replay inválido e três resoluções.
- **Não há 25 jornadas Playwright separadas.** Os itens foram agrupados em 12 testes. [Série](benchmarks/e2e-10-serial.txt) · [Paralelo](benchmarks/e2e-10-parallel.txt)

## 45. Lint, typecheck e build

ESLint, TypeScript, Prettier (`--check .`) e build passaram. O build mantém o aviso de bundle grande da 09.

## 46. Evidências visuais

`docs/screenshots/10-*.png`: depurador, profiler, testes, replay, comparação e biblioteca, além do depurador e do Laboratório em 1366×768, 1440×860 e 1920×1080.

## 47. Bugs conhecidos

- Breakpoints guardam o número da linha. Inserir linhas acima não os move: eles ficam na mesma linha numérica, e o hash avisa que é preciso executar de novo.
- Na tela, "Aventureiros" vale só para o cenário de concorrência. Nos outros, comandos para agentes inexistentes são ignorados.
- Duas sementes dão resultados quase iguais no desafio industrial, porque a base preparada não depende da semente.

## 48. Limitações

- Timeline e grafo de espera aparecem só como texto.
- Não há visualização animada de algoritmos.
- Não há matriz de parâmetros arbitrários na tela.
- A ramificação e o painel do depurador sobre o estado histórico não estão na tela.
- Não há atalhos de teclado para o depurador.
- A busca temporal reexecuta do início: o custo cresce com N, e não há instantâneos intermediários.
- Replays não ficam guardados no IndexedDB, só em arquivos exportados.

## 49. Pendências reais

1. Regressão de 2–6% com as ferramentas desligadas: falta isolar o resíduo estrutural de ~3%.
2. Itens de interface: timeline gráfica, ramificar e inspecionar estado histórico na tela, matriz de parâmetros e atalhos de teclado.
3. Ajuste de balanceamento ou de estratégia para algum ciclo industrial sustentável, se esse for o objetivo do desafio.

## 50. Recomendação sobre a implementação 11

Recomendo **não iniciar a 11 antes de fechar a pendência 1**. A regressão é pequena, mas toca o motor que todas as fases usam. Enquanto ela não for isolada, qualquer medição futura herda uma linha de base contaminada. As pendências de interface do item 2 podem ser feitas em paralelo ou adiadas sem risco ao motor. A implementação 11 não foi iniciada.
