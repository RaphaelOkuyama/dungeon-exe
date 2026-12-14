# Ferramentas de desenvolvimento — implementação 10

Como funcionam no código o depurador, o profiler, o diagnóstico, o Laboratório, os replays e a biblioteca de scripts. Serve para quem for mexer neles. Todo número aqui vem de um teste ou de uma medição em `docs/benchmarks-10.md`.

## 1. Instrumentação do interpretador

- `packages/scripting/src/interp.ts` aceita uma sonda opcional (`Runner.setProbe(Probe | null)`). Sem sonda, o caminho quente é o da 09: um teste `probe !== null` por comando.
- `Probe.before(line, col, depth)` roda **antes** de cada comando e no início de cada volta de `while`/`for` (volta > 0). Se devolver `true`, o gerador produz `Step { pause: true }` com 0 ticks: nada foi executado, nenhum tick passou.
- Continuar retoma o mesmo gerador depois da parada, então a mesma linha não para de novo.
- `enter(fn, line)` e `leave(fn)` alimentam o profiler. `Runner.stack()`, `frameVars(i)`, `peek(name)` e `errorStack()` leem frames sem alterá-los.
- `packages/scripting/src/inspect.ts`: `parseWatch` aceita uma única expressão de até 200 caracteres. `evalReadonly` avalia com orçamento (5 000 nós; 2 000 em condições de breakpoint). Ela recusa chamadas ao host, funções do jogador, métodos que mutam e literais `dict`/`set`. `describeValue` limita profundidade 3, 50 itens, 120 caracteres e 400 nós, e marca ciclos.
- Erros do host viram diagnóstico `action`. No worker, uma exceção que não é do jogador vira `internal`, com o texto "Erro interno do motor (não é um erro do seu código)".

## 2. Depurador (`apps/game/src/runtime/debugger.ts`)

- Identidade: `codeHash` (FNV-1a) do texto. Breakpoints são enviados com o hash do código no editor. O motor só os arma se esse hash for igual ao da execução em curso. Se você editar o código, o painel avisa que precisa executar de novo.
- Os breakpoints podem estar ativos, desativados ou ter uma condição somente leitura. Uma condição inválida ou com efeito colateral para a execução com o motivo `condition-error`, sem executar nada.
- Passos: Entrar para no próximo comando. Pular para quando a profundidade da pilha volta a ser `<= d`. Sair para quando ela fica `< d`. O valor de `d` é o número de frames, e o nível do módulo conta como 1. Entrar a partir de IDLE inicia a execução e para na primeira linha.
- Limites: 64 breakpoints e 16 watches por aventureiro.
- Guilda: no modo **global** (padrão), uma parada congela o relógio do mundo. A rodada do agendador fica salva em `{tick, index, dispatched}`, e retomar continua do mesmo índice. O teste "global: relógio congela na parada e o resultado é idêntico sem breakpoint" prova a mesma ordem. Um passo global despacha só aquele agente, e os outros ficam congelados. Essa é uma mudança documentada de agendamento que vale apenas enquanto se depura. No modo **individual**, só aquela sessão para.
- Objetivos: `dev_first_break`, `dev_step` e `dev_profile` dão recompensa 0. Eles só entram na lista `objectives` do save. Os testes de determinismo comparam o resto do estado byte a byte.

## 3. Profiler (`runtime/profiler.ts`)

- Os ticks de cada passo se dividem em cálculo (1 por comando) e ação (custo da API), atribuídos à linha. Por função distinta da pilha, a conta é inclusiva; a exclusiva vai para o topo.
- As esperas ficam separadas por tipo: mensagem, trava ou outro. Por chamada da API são registrados chamadas, ticks, falhas (pelas deltas de `invalidAttacks`/`invalidCollects`), sensores repetidos idênticos, movimentos desfeitos e energia.
- Limites: 1 000 linhas, 200 funções e 120 nomes de API. A visão é enviada a cada 8 snapshots enquanto roda, e sempre quando a execução para.

## 4. Diagnóstico (`runtime/diagnostics.ts`)

- `IndustryMonitor`: conta ticks por instalação em cada estado (rodando, esperando recursos, energia ou saída, ociosa). Também registra entregas, cancelamentos, moedas e comércio. O comércio é lido do histórico do mercado, que desliza e guarda só 128 itens, e o monitor guarda o último registro já contado.
- `waitGraph`: monta o grafo agente → trava → dono e procura ciclos por DFS. Classifica cada caso como deadlock, contenção, espera longa (> 2 000 ticks), espera normal, sem produtor, falta de recursos, falta de energia ou backpressure. Toda leitura mostra a evidência, nunca uma causa presumida.
- `Timeline`: anel de 5 000 eventos e agregação em faixas.

## 5. Laboratório (`apps/game/src/lab/`)

- Isolamento:
  - O Laboratório roda num worker próprio (`workers/lab.worker.ts`), separado do worker da campanha. A campanha entra só como cópia, por `postMessage`, que faz clonagem estruturada.
  - `copyCampaign` troca a semente do RNG (sem oráculo de sorteios), descarta sítios de masmorra e recusa copiar se alguém estiver numa masmorra.
  - Nenhuma mensagem do Laboratório chega ao worker da campanha.
  - Cancelar encerra o worker e não guarda resultado parcial.
- `scenarios.ts`: 9 cenários (slime, patrulha, economia, coleções, combate, labirinto, concorrência, indústria, personalizado). Limites: 32 agentes, arena 8, 30 instalações, 2 000 000 ticks, 5 000 000 instruções, 1 000 casos.
- `labRun.ts`:
  - `LabRun` executa um `GuildSession` real com funções de laboratório: `assert_equal`, `assert_not_equal`, `assert_true`, `assert_false`, `lab_param` e `trace_value`, este com limite de 2 000 registros.
  - Na campanha, esses nomes **validam** para que um script com `test_*` rode. Chamar um deles lá é um erro claro.
  - O arquivo também define o catálogo de métricas autoritativas e `stateHash`, um hash por chave de topo do estado.
- `testing.ts`:
  - Testes unitários: só `def` e atribuições do nível superior rodam, o resto vira linha em branco para preservar a numeração, e `test_x()` é chamado em mundo novo. Os estados possíveis são PASSED, FAILED, ERROR, TIMEOUT, CANCELLED e SKIPPED.
  - Testes de integração fazem asserções sobre métricas.
  - `compareVariants` roda as variantes nas mesmas sementes. Erros e timeouts entram no relatório, mas não na estatística.
  - `stats` traz média, mediana, mínimo, máximo e desvio padrão amostral. Os percentis 10/90 só aparecem com n ≥ 10.
  - `growth` mede instruções e ticks de cálculo por n. Mostra a inclinação log-log com o aviso "não prova complexidade".

## 6. Replays e depuração temporal

- Formato 1: `{format, engine, initial, params, commands[{tick, pulses, seq, ...}], checkpoints[{tick, pulses, hash, parts}], end}`. `engine` é o hash de `CONFIG`, das techs e das instalações. Se diferir, o resultado é "incompatível", nunca "fiel".
- Os comandos são registrados no ponto exato (tick e instruções despachadas) e reaplicados no mesmo ponto pelo motor real (`GuildSession.pulses/stopAfter`).
- A divergência é localizada no primeiro checkpoint diferente, com as chaves do estado que mudaram.
- A busca temporal reexecuta do início até a instrução N (opção B: sem instantâneos intermediários). Isso dá o estado e as variáveis históricas exatas.
- Uma ramificação é um novo `LabRun` a partir do estado buscado, com scripts reiniciados. O original não muda.
- Limites: 2 000 comandos, 400 checkpoints, arquivo de 8 MB e código de 20 000 caracteres por comando. Importar valida a estrutura (`validReplay`) e nunca executa nada ao importar.

## 7. Biblioteca (`persistence/library.ts`)

- O IndexedDB sobe para a versão 2 só com as stores `scripts` e `revisions`. `campaigns` e `kv` ficam intocadas, como mostra o teste de upgrade v1 → v2.
- Uma revisão é imutável e tem hash, código, nota, data e pai. Ela só é gravada se o código mudou. Limites: 200 scripts e 100 revisões por script; as mais antigas saem primeiro.
- O diff é por linhas (LCS). Restaurar faz uma edição no editor, que pode ser desfeita. O hash mostrado é o mesmo dos resultados do Laboratório.

## 8. Protocolo do worker da campanha

`breakpoints`, `watches`, `debug-step`, `debug-resume`, `debug-mode`, `profiling` e `diagnostics`. Nenhum deles escreve vida, recursos, posição ou tecnologias.

## 9. Tecnologias, lições e objetivos

- `debugger` (150 moedas, exige `functions`), `profiler` (200, exige `debugger` e `time_sense`) e `laboratory` (250, exige `debugger` e `returns`). Nenhuma libera funções do mundo.
- As lições estão em `lessons10.ts`, validadas pelo teste do grimório. Os objetivos estão em `DEV_OBJECTIVES`.
