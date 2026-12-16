# Arquitetura

## Camadas

- **engine** (puro TS): `World` guarda `WorldState` serializável, avança 1 tick por vez, aplica ações, emite eventos tipados. RNG mulberry32 com estado salvo → mesma seed + ações = mesmo resultado.
- **scripting** (puro TS): `tokenize → parse (AST) → validate → run`. O `run` é um **gerador**: cada `yield` entrega `{linha, ticks}` e devolve o controle. O gerador é o estado explícito (cursor+pilha); parar = descartá-lo; pausar = não chamar `next()`.
- **runtime** (`apps/game/src/runtime/session.ts`): agenda. Chama `next()` só quando o tempo simulado da instrução anterior passou, e só avança o mundo enquanto há execução (RUNNING ou passo ativo). Estados: IDLE/RUNNING/PAUSED/COMPLETED/ERROR.
- **UI** (React + Phaser): só lê snapshots e eventos. Nenhuma regra de gameplay no Phaser.

## Fluxo

Editor (Monaco) → store (Zustand) → postMessage → **Worker** (`Session`) → snapshot (estado + eventos + logs) a ~30 Hz → store → React/Phaser.
O worker decide só _quantos ticks por quadro_ (velocidade × 100 t/s); as regras ficam no motor. Todo passo custa >= 1 tick, logo `while True` nunca fica sem avançar o tempo e nunca trava um lote.

## Segurança

Código do jogador nunca vira JS executável. A API é uma lista fechada (`ALL_FUNCTIONS`); nomes desconhecidos (`fetch`, `eval`, `window`, `__import__`…) são erro estático. Limites: 20 000 caracteres, 1 000 linhas, 20 níveis de bloco. O Worker melhora responsividade/isolamento, mas não é a barreira de segurança.

## Persistência

IndexedDB `dungeon-exe` (`campaigns`, `kv`). Save validado por Zod (`SAVE_VERSION = 2`): id, nome, linguagem, código, configurações e `world` (recursos, nível, XP, techs, arena w×h com células, posição, objetivos, seed, RNG, tick). Refinamentos Zod: células = w·h, posição dentro da arena, techs conhecidas. Saves v1 migram (slime único → célula (0,0) de arena 1×1). Autosave a cada 4 s quando há mudança + salvar manual. Saves inválidos aparecem na lista com o erro e podem ser apagados.
**Decisão:** ao carregar, o script não é restaurado (estado interno do interpretador não é serializado); o jogo abre em IDLE com o código preservado.

## Decisões

- Parser próprio (subconjunto pequeno, mensagens pedagógicas exatas) em vez de dependência externa.
- Efeito da ação aplicado no início da instrução; o tempo (custo em ticks) passa depois. Simples e determinístico.
- Phaser em modo CANVAS (funciona sem WebGL, inclusive em testes headless).
- Monaco completo (todas as linguagens) para evitar configuração frágil de ESM; bundle grande (~5,9 MB), tudo local.

## Implementação 02 (resumo)

- **Interpretador**: tokenizer → parser → validação estática (desbloqueio checado em cada nó) → gerador. Valores `PyFloat/PyList/PyTuple/PyDict/PySet/PyRange`; protótipos protegidos com Map/`hasOwn`. O host (`runtime/hostApi.ts`) valida aridade e tipos e devolve `{value, ticks}`.
- **Mundo em grade** (`index = y·w + x`, bordas circulares). Expansão de arena emite `ARENA_EXPANDED`; objetivos são julgados por `RunStats` (resultado real, não texto do código).
- **Sessão**: snapshot inclui escopos (global/local, pilha) e stats; impressão limitada; objetivos checados a cada passo.
- **Interface** com árvore vertical por pré-requisitos, grimório com inserção confirmada, missões recolhíveis, painel de variáveis, câmera com zoom e editor com sugestões contextuais.
- **Balanceamento**: `apps/game/src/balance` roda 4 estratégias no interpretador e motor reais.

## Persistência consistente (implementação 03)

`Snapshot.rev` é monotônico; `SaveTracker` (`apps/game/src/persistence/tracker.ts`) decide o que está sujo e `saveOrdered` serializa as gravações e descarta as dominadas. Schema v3 com migração em cadeia v1→v2→v3.

## Implementação 04.1 (resumo)

- `World.skipIdle(max)` salta k ticks se nenhum deles contém evento (respawn, fim de materialização, múltiplo de 100 com bênção > 0, produção de água). Os eventos continuam acontecendo em `tick()`.
- `World.checkObjectivesIfDirty` só avalia quando uma chamada de host, `tick()` ou contador do interpretador pode ter mudado as estatísticas; `checkObjectives` (completo) segue como referência.
- Classes de evento: autoritativo (muda estado/animação/estatística), apresentação (linhas do console), diagnóstico (erros, conclusões). A interface consome snapshots; a frequência dela não afeta o estado do motor.
- `chain.ts` deriva a cadeia de produção do catálogo (criaturas, receita de catalisador, fonte) para o grafo SVG.
- Janela "Sessão atual": `Snapshot.session` guarda a base do ledger na abertura/carga do jogo.

## Implementação 05 (A e B)

- `hero.ts` guarda `HeroState {hp, mana, hpAcc, manaAcc, clock, downUntil}`; a regeneração é contabilizada sob demanda por `syncHero` (função de `tick − clock`), então não há trabalho por tick e `skipIdle`/lotes são equivalentes por construção. A interface lê com `heroAt` (cópia, sem mutar).
- Eventos do RPG (ataque do inimigo de treino, aparição, recuperação) usam `World.rpgDue` (próximo tick com evento, ou Infinity): `tick()` faz uma única comparação; `skipIdle` limita o salto a `rpgDue`.
- Treino usa RNG próprio (`training.rng`) e nunca toca `state.rng` da produção. Ordem em empate no mesmo tick: recuperação, aparição, ataque do inimigo; eventos do tick vêm antes da próxima instrução do script.
- Save v5 = v4 + `hero` + `training` (refinamentos Zod: derrota ⇔ `downUntil`, treino ativo exige aventureiro vivo, vida do inimigo ≤ máximo).

## Implementação 05 (C–G): equipamentos, habilidades, crafting

- `equipment.ts` (slots, raridades, catálogo, instâncias, `equipmentTotals`, encantamentos), `skills.ts` (habilidades, efeitos, estado de recargas/efeitos), `recipes.ts` (receitas, consumíveis, custos de melhoria e reciclagem). Todos são dados + funções puras; as regras que mudam estado ficam em `World` (`equip`, `cast`, `craft`, `useItem`, `upgradeItem`, `enchantItem`, `recycleItem`).
- **Atributos**: `World.recomputeEquipment` calcula `gearMods` (de `equipmentTotals`); `combineMods` soma `extraMods` e os efeitos ativos (fúria, defesa/força); o cache de `derived()` só é invalidado por essas duas portas. A UI usa `equipmentTotals`/`computeStats` do motor, nunca recalcula regras.
- **Agenda**: `rpgDue` = próximo evento entre recuperação, aparição/ataque do inimigo de treino e, agora, disparo periódico ou expiração de efeitos (`fxEvents`). `skipIdle` pára em `rpgDue`; ordem no mesmo tick: recuperação, aparição, efeitos, ataque do inimigo, instrução do jogador.
- **Estado persistido (save v7)**: `inv` (instâncias, slots, próximo uid), `skills` (`cd` por habilidade + chave `potion`, `fx` com no máximo um efeito por id), `bag` (consumíveis). Validação Zod rejeita uid repetido, slot incompatível, duas mãos + escudo, efeitos repetidos/expirados, encantamentos fora do limite.
- **Objetivos de RPG** têm `rpg: true`: só são reavaliados quando `World.rpgTouch()` marca um contador de RPG (além de `objDirty`), para não custar nada nos cenários sem RPG.
- Fabricação, melhoria, encantamento e reciclagem são bloqueadas durante o treino ou a queda (`blocked()`), e todas são atômicas.

## Implementação 06 (encontros)

- `EncounterSystem` (engine) é um subsistema do `World`: FSM por inimigo, percepção, decisões em intervalos, telégrafos e fases, agendado como mais um evento de `rpgEvents` (`due()`/`step()`), então `skipIdle` pula ticks ociosos e para no próximo evento do encontro. Equivalência com tick-a-tick coberta por teste.
- Dados em `monsters.ts`/`encounters.ts`; regras no motor; Phaser só desenha a partir de eventos (`FOE_*`, `TELEGRAPH*`, `PHASE_CHANGED`) e do estado.
- API de jogador em `hostApi.ts`: ids de alvo validados, `target_sense` exigido, sensores devolvem `None` fora de encontro.
- Persistência v8: Zod valida `enc` (ids únicos, grade, tipos conhecidos, vida ≤ máx.) e `encMeta` (recompensa só com vitória); migração `migrateV7`.

## Implementação 07 (masmorras)

- `dungeon.ts` (engine, puro): geradores determinísticos por bioma (`generateValid(id, kind, seed, size)`, `genVersion` 2), validador por espaço de estados (alcançabilidade com portas/chaves/placas), catálogo de terrenos e objetos. `dungeonSys.ts`: `DungeonSystem` dentro do `World` (entrar/sair, mover, interagir, armadilhas, Minotauro, névoa, recompensas, criar/reusar labirinto). Estado em `World.state.dun` (sítios persistidos com terreno, objetos e progresso) + `ancient`.
- Mapa real fica no motor; `hostApi.ts` só expõe células visíveis/descobertas e cópias. Sensores de masmorra devolvem `None` fora dela.
- Objetivos de masmorra têm `dun: true` e só são reavaliados após `World.dunTouch()` (custo zero fora de masmorras).
- Interpretador: recursão com tech própria (limite 128 com `Host.recursion`), builtins de coleções.
- Persistência v9: `migrateV8` (ouro ancestral 0, nenhuma masmorra). Zod valida sítios (dimensões, terreno, objetos, chaves, Minotauro).
- Render: `scenes/dungeonView.ts` desenha só o que o estado de descoberta permite; minimapa no canto.

## Estabilização da 07

- O gerador v3 conserva o DFS clássico e acrescenta ciclos no labirinto corrompido. Em mapa com `mino.home`, o motor exclui as células que o Minotauro pode perceber de qualquer ponto da patrulha e verifica alcance do tesouro e retorno. Portões temporizados da rota podem ser aguardados em segurança. A verificação é interna e não devolve caminho ao Python.
- Save v9 permanece. `mino.home` é opcional. O carregamento lê `terr`, objetos, progresso, IDs, RNG e temporizadores do save. O reuso preserva a topologia e, nos mapas classificados, escolhe o novo tesouro dentro da região alcançável fora da patrulha. O teste usa uma fixture produzida pelo gerador v2 arquivado.
- O cache de objetivos percorre os grupos pendentes em ordem global, RPG e masmorra. Os grupos RPG e masmorra continuam condicionados às marcas de atividade. A verificação evita montar listas e procurar conquistas a cada avaliação.
- `Snapshot.world` atravessa o worker para renderização e gravação no IndexedDB. Hoje contém o mundo completo, inclusive topologia ainda encoberta. A interface e os sensores aplicam as regras de visibilidade. O isolamento real do código é a API fechada do interpretador.

### Auditoria para múltiplos aventureiros

| Escopo                 | Estruturas atuais e pontos a desacoplar                                                                                                                                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campanha               | `WorldState.seed`, `tick`, tecnologias, objetivos, progressão do tutorial, receitas e recompensas únicas de `encMeta`. `SaveTracker` ordena gravações por revisão de sessão. Definir o que vira conquista da campanha e de cada aventureiro.                                          |
| Economia compartilhada | Moedas, materiais, energia, água, capacidades, `eco.ledger`, melhorias e reserva de energia. `World.spend` verifica e cobra de um estoque único. O saldo disponível deve descontar também reservas de recursos prometidos a ações em andamento.                                       |
| Aventureiro            | `level`, `xp`, `hero` (vida, mana, regeneração e queda), `inv` (UIDs e slots), `bag`, `skills` (efeitos e cooldowns), `x/y`, contexto ativo e caches de atributos. O treino ativo e `dun.active` hoje pressupõem um único aventureiro.                                                |
| Arena ou masmorra      | Dimensões, células, criaturas, fusões, geração, RNG de contexto, `foes`, IA, telégrafos, fases, temporizadores e objetos. `EncState.hx/hy` e `DunSite.hx/hy` guardam uma única posição. Decidir se descoberta, chaves e histórico da expedição são compartilhados ou individuais.     |
| Execução do script     | `Session` tem um único `Runner`, gerador, `waitUntil`, estado de pausa/passo, variáveis, pilha de frames, estatísticas, diagnósticos e logs. A pilha de chamadas e os objetos Python hoje vivem em memória e o save volta parado. `ToWorker` e `Snapshot` têm uma execução implícita. |

Proposta para especificar na 08.

1. Um relógio simulado global e uma agenda determinística. O salto só pode ir até o primeiro compromisso de qualquer contexto. Preservar a resolução dos eventos vencidos antes da próxima instrução. Definir desempate estável entre ações simultâneas por fase, ID do aventureiro e sequência local, inclusive em mortes, recompensas e conflitos de célula.
2. Cada script tem escopos, pilha, progresso e orçamento de instruções/memória próprios. Limitar também memória e mensagens no agregado. Qualquer comunicação local precisa ter remetente, destinatário, alcance, ordem e entrega definidos pelo motor. Objetos Python mutáveis não devem atravessar execuções.
3. Resolver fabricação, coleta, compras e troca de equipamento em transações atômicas. Reservar antes de enfileirar ações concorrentes, confirmar no instante definido e liberar em cancelamento ou derrota. Equipamento pertence ao aventureiro que o usa. Definir transferência de propriedade explicitamente.
4. Qualificar IDs locais (`foe`, telégrafo, objeto e UID de item) pelo contexto ou proprietário. Eventos, comandos e snapshots precisam identificar campanha, contexto e execução. Registrar sequência e revisão para rejeitar mensagens atrasadas. Projetar snapshots de inspeção menores que o estado completo de persistência.
5. Definir se saves restauram scripts pausados ou apenas código e estado de jogo. No primeiro caso, frames, limites, versão do interpretador, ação pendente e reservas precisam de um formato serializável, ordenado e migrável.

Duplicar `World` 32 vezes multiplicaria grades, relógios, RNG, caches e snapshots e criaria economias concorrentes sem autoridade única. A opção a especificar é uma campanha com propriedade explícita do estado compartilhado e agendas de contexto e execução, preservando a semântica de uma campanha atual com um aventureiro.

## Implementação 08

O Worker hospeda `GuildSession`, uma coleção de sessões de interpretação sobre o mesmo `World`. Cada despacho projeta temporariamente os campos privados do aventureiro pelo escopo síncrono `World.asAdventurer`. O motor aplica crescimento de água, progresso de materialização e respawn uma vez por tick. A ordem rotativa resolve disputas e `skipIdle` respeita prazos individuais, de coordenação e do mundo.

O host Python em `guildHost.ts` valida e copia valores. `GuildServices` concentra operações atômicas, mensagens, reservas, locks e filas. O interpretador pode suspender uma chamada de host com prazo e condição de prontidão. O Worker publica o estado autoritativo para o save e a interface projeta o contexto do membro selecionado. O Monaco conserva um modelo e uma visualização por aventureiro em um editor.

A expansão para save v10 mantém os campos anteriores do primeiro aventureiro e centraliza os sítios de masmorra. O restaurador revalida consistência e libera as posses de execuções encerradas. O `SaveTracker` usa revisões do Worker e código para serializar escritas. Consulte [concurrency-08.md](concurrency-08.md).

## Implementação 09

- `WorldState.base` é opcional. `BaseSystem` controla terreno, instalações, materiais intermediários, ordens industriais, prazos, orçamentos e mercado. Os catálogos vivem em `facilities.ts`, `industryCatalog.ts` e `market.ts`. A indústria deriva as receitas portáteis de `recipes.ts`.
- `BaseSystem.nextDue()` guarda o próximo compromisso em cache. Alteração de disponibilidade, visita, agendamento e transferência invalidam o cache. `World.skipIdle` respeita o prazo. O despachante resolve eventos vencidos antes dos scripts. Instalações por prioridade e ID alternam o escoamento de buffers e a alocação de filas.
- `World.spend` e `World.deposit` mantêm a autoridade sobre os recursos legados e o ledger. Reservas interferem no saldo livre. O motor debita insumos e energia juntos no início e concede a saída uma vez. A cobrança de um lote aceito sobrevive ao encerramento do autor.
- `baseHost.ts` converte argumentos e cópias para valores Python. `BasePanel` projeta terreno, instalações, fila e mercado a partir do snapshot. Os comandos administrativos chegam ao mesmo motor pelo protocolo do Worker.
- O save v11 valida os cruzamentos entre planta, instalações, lotes, prazos e proprietários. O Worker restaura o estado do mundo com scripts inativos e agenda futura. O IndexedDB mantém o contrato de revisões do `SaveTracker`. Campanhas sem base preservam v9 ou v10. [Contrato de produção](production-09.md)

## Implementação 10

- O interpretador aceita uma sonda opcional (`Runner.setProbe`). Sem sonda o custo é um teste de nulo por comando. Com ela, uma parada é um `Step` de 0 ticks antes do comando. `inspect.ts` avalia expressões somente leitura com orçamento e descreve valores com limites.
- `Session` hospeda `Debugger` e `Profiler`. `GuildSession` guarda a rodada do agendador (`round`) para retomar uma parada global no mesmo índice e conta instruções despachadas (`pulses`/`stopAfter`) para replays e buscas. `diagnostics.ts` deriva indústria, grafo de espera e timeline só do estado e dos eventos.
- O Laboratório (`apps/game/src/lab/`) usa o mesmo `GuildSession` sobre um clone do estado, num worker próprio (`workers/lab.worker.ts`) carregado sob demanda com a tela (`screens/LabScreen.tsx`). Funções de laboratório entram por `Session.lab`. Na campanha, chamá-las é um erro de ação.
- Replays guardam estado inicial, comandos em (tick, instruções) e checkpoints com hash por chave do estado. A reprodução e a busca reexecutam pelo motor real. A assinatura `ENGINE_TAG` recusa registros de outras regras.
- O IndexedDB v2 acrescenta `scripts` e `revisions`. Campanhas e saves não mudam de versão. [Ferramentas](developer-tools-10.md)

## Implementação 11

- `World.chal` é opcional no save e mantém uma tentativa por aventureiro. O catálogo de regras compartilha ciclo de vida, custos, RNG determinístico, API, visibilidade, recompensas e recordes. Cada novidade de regras fica no próprio módulo em `packages/engine/src/challenges/`.
- `ChallengeSystem.nextDue()` integra prazos, gravidade e ondas a `World.skipIdle`. As mudanças agendadas são processadas antes do próximo comando Python. A seleção de outro aventureiro no Worker muda o tabuleiro projetado.
- `challengeHost.ts` converte valores Python e erros pedagógicos. A interface recebe apenas a visão retornada pela regra. O Salão controla entrada, saída e artefatos pelos comandos administrativos. Editor, console, variáveis e depurador permanecem acessíveis durante a tentativa.
- O save v12 preserva tentativas e histórico. O Worker usa `publicWorld` para omitir coordenadas ocultas de runas. O Laboratório cria estados experimentais marcados e a importação de campanhas recusa essa marca. [Contrato dos desafios](challenges-11.md)

## Implementação 12

- O catálogo público da Academia referencia o Grimório e os cenários do Laboratório. O Worker carrega o juiz sob demanda. O módulo de casos ocultos entra apenas pelo juiz.
- Cada caso usa um LabRun próprio com o agendador e o interpretador da campanha. O juiz lê retornos e invariantes no Worker e publica diagnósticos públicos e resultados agregados de avaliação.
- O Worker valida a disponibilidade do contrato e, ao terminar a avaliação, aplica recibo, medalha, pagamento e checkpoint na mesma ação. Troca de campanha e cancelamento invalidam a avaliação em curso.
- A VM mede trabalho por execução. As tentativas dos minijogos conservam os seus contadores no mundo. O save v13 guarda progresso educacional e mantém as variantes anteriores válidas. [Contrato do juiz](judge-12.md)

## Implementação 13

- `EndgameSystem` (`packages/engine/src/endgame.ts`) fica dentro do `World`. Ele reusa `DungeonSystem.enterGenerated` para o Abismo e `EncounterSystem.enterEndgame` para Rush, Arena e elites. O estado opcional `WorldState.endgame` entra no save v14; saves anteriores continuam válidos.
- Uma luta encerrada por um aliado convidado é adiada (`flushDeferred`) e fecha a etapa no contexto do líder quando `asAdventurer` devolve a fachada. Nada pendente chega a ser salvo.
- Rush e Arena bloqueiam `rest` e fabricação durante a sequência (`World.sequenceLocked`). O Abismo mantém a recuperação no checkpoint.
- `apps/game/src/endgame/genesis.ts` executa o manifesto Zod num mundo experimental com `GuildSession`. A automação administrativa (`runtime/adminHost.ts`) só aceita o líder e passa por `World.buy`, `GuildSession.recruit` e `run`. A campanha recebe apenas o recibo (`recordGenesis`).
- O Sandbox roda em `sandbox.worker.ts`. O Gênesis roda no Worker da campanha (`sim.worker.ts`), com cancelamento e pausa cooperativos, sobre um mundo separado. Os dois usam mundos marcados como `experimental`, que não recebem objetivos nem recompensas.

## Implementação 14.0

- `packages/scripting/src/runtime.ts` define preparação, execução cooperativa, medição, espera e observação. `pythonRuntime.ts` usa o parser e o gerador anteriores. O registro é acionado por `Session` e pelos Worlds experimentais. A AST e as expressões observacionais ficam no adaptador.
- O save é a origem da identidade de linguagem do Worker. `GuildSession` fornece a mesma identidade a cada membro. O motor permanece sem dependência do pacote de scripting.
- `gameplayApi.ts` deriva a tabela semântica do despacho, catálogo e tecnologias. A porta tipada reaproveita as condições e o custo do host existente, com validação de valores antes da conversão. O metadado de replay registra o runtime e o modelo de custos.

[Contrato de runtime](runtime-contract.md) · [Semântica](language-semantics.md) · [Equivalência](language-equivalence.md)

## 14.1 — Runtime JavaScript

- `packages/scripting/src/javascript/` contém o segundo runtime registrado: Acorn para parsing, VM própria baseada em geradores, valores privados e conversão por `BoundaryValue`. Ver [javascript-runtime.md](javascript-runtime.md).
- `apps/game/src/runtime/javascriptHost.ts` liga a VM ao mesmo `host.invoke` do Python. Não há segunda implementação de regras.
- Referências JavaScript: `education/javascriptReferences.ts`, `balance/javascriptStrategies.ts`, `challenges/javascriptStrategies.ts`, `endgame/genesisJavaScript.ts`. Grimório: `lessonsJavaScript.ts`.

### Conclusão da 14.1

- `lessonsJavaScriptGameplay.ts`: camada JS das 118 páginas de gameplay; `lessonsFor('javascript')` só lista páginas com camada própria.
- `education/returnedValue.ts`: comparador estrutural neutro do juiz.
- `balance/javascriptBosses.ts` e `abyssJavaScript`: portes JS das estratégias de chefe, Arena, Rush e Abismo. `enc06.encounterSession` prepara encontros para qualquer linguagem.
- Testes: `operationMatrix`, `test262` (amostra em `tests/test262`), `javascriptDeterminism`, `javascriptCleanup`, `guildJavaScript.prolonged` (`PROLONGED_JS=1`), `session.journeyJavaScript` (`JOURNEY_JS=1`), `bossesJavaScript.balance` (`BOSS_JS=1`) e `tests/e2e/javascript141.spec.ts`.

### Estabilização da 14.1

- Semântica `javascript-2`, custos `javascript-ast-1`. Funções nativas têm identidade por execução e usam o receptor da chamada. Cancelamento limpa o gerador, escopos e caches sem entrar nos manipuladores do jogador.
- `RunStats.killedAt` guarda os primeiros cinco abates, testemunhas para nove células distintas e a primeira ocorrência de célula ímpar. São no máximo 14 entradas por execução. A identidade permanece a coordenada local usada pelos objetivos de arena. O oráculo compara a projeção e mantém o histórico bruto no artefato.
- `tests/e2e/fixtures.ts` fornece a política obrigatória de rede por contexto. Apenas a origem de teste em loopback continua para o servidor. HTTP externo e WebSocket são bloqueados e anexados ao resultado. Service workers ficam desabilitados no Playwright, enquanto os Workers dedicados do Monaco e do motor continuam locais.

## 14.2 — Runtime Java

- `packages/scripting/src/java/`: lexer, parser, compilador com tipos estáticos e VM em gerador, sem dependência nova. O compilador produz um modelo tipado; a VM não resolve nomes. Papel de cada arquivo em [java-runtime.md](java-runtime.md).
- `apps/game/src/runtime/javaSignatures.ts` declara os tipos das 339 operações e entra no compilador pelo contexto de validação. O despacho continua em `host.invoke`, pelo mesmo adaptador do JavaScript.
- Referências Java: `education/javaReferences.ts`, `challenges/javaStrategies.ts`, `balance/{javaStrategies,javaBosses}.ts`, `endgame/genesisJava.ts`. Grimório: `lessonsJava.ts` e `lessonsJavaGameplay.ts`.
- Os testes comuns são parametrizados por linguagem: `operationMatrix`, `javascriptDeterminism`, `javascriptCleanup`, `guildJavaScript.prolonged`, `session.journeyJavaScript`, `bench141` e `arena13run`.

## Área de jogo

- `screens/Game.tsx` mantém a arena e o editor montados ao recolher o terminal ou ativar **Só arena**. O botão de foco e a tecla Esc restauram a interface. O botão **i** agrupa os painéis, a câmera, o salvamento manual e o retorno ao menu.
- `components/Terminal.tsx` limita a janela à área visível e guarda posição, tamanho e visibilidade do terminal e do console em `localStorage` por campanha. A barra de título aceita arraste, setas e clique duplo para restaurar. A disposição da tela é local e independente do arquivo da campanha.
- `components/Arena.tsx` distingue clique, arraste e pinça. `ArenaScene.inspectCell` projeta o ponto pela câmera do Phaser antes de consultar a célula. A porcentagem entre os controles de zoom restaura o enquadramento e o acompanhamento automático.
- `components/TechTree.tsx` agrupa conhecimentos pela profundidade do pré-requisito mais distante da raiz. A árvore conecta gerações consecutivas e o painel de detalhes permite saltar para qualquer requisito ou sucessor. A busca aceita termos sem acentos. Enter e Shift+Enter percorrem as correspondências. Em telas maiores, o minimapa também permite clicar e arrastar.
- `tests/e2e/expedition.spec.ts` cobre as interações e a adaptação a telas estreitas. Os fluxos de campanha usam os atalhos em `tests/e2e/hud.ts`.

## 14.3 — Runtime C#

- `packages/scripting/src/csharp/` reúne AST, compilação tipada, valores e execução cooperativa. Os auxiliares de diagnóstico usam a mesma infraestrutura de análise do Java.
- `RuntimeRegistry` seleciona C#. O compilador usa o catálogo compartilhado de assinaturas no contexto da campanha. O despacho continua pelo adaptador semântico de host e `BoundaryValue`.
- Monaco, Laboratório, Juiz, inventários de scripts e replays usam a identidade da campanha. O oráculo externo pertence aos testes. [Runtime C#](csharp-runtime.md)

## 14.4 — Runtime Go

- `packages/scripting/src/go/`: lexer com inserção de `;`, parser, verificador de tipos e VM cooperativa. Goroutines num agendador FIFO determinístico com preempção a cada 200 unidades; só a goroutine principal chama a API.
- As assinaturas de `runtime/javaSignatures.ts` são traduzidas por `goApiType`. O despacho continua pelo mesmo adaptador de host. [Runtime Go](go-runtime.md)

## 14.5 — Runtime C

- `packages/scripting/src/c/`: lexer com pré-processador, parser, verificador de tipos LP64, VM cooperativa e memória virtual (`memory.ts`) com blocos, ponteiros `{bloco, deslocamento}`, mapa-sombra e mapa de inicialização.
- As assinaturas de `runtime/javaSignatures.ts` são traduzidas por `cApiType`/`cPrototype`; resultados anuláveis usam ponteiro de saída. Os dados devolvidos pelo jogo são blocos somente leitura com coletor de alcance. O despacho continua pelo mesmo adaptador de host. [Runtime C](c-runtime.md) · [Memória C](c-memory.md)
