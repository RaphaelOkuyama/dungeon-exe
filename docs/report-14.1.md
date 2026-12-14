# Relatório da implementação 14.1 — JavaScript e Assassino

Documentos: [subconjunto](javascript-subset.md) · [runtime](javascript-runtime.md) · [API](javascript-api.md) · [equivalência](javascript-equivalence.md) · [balanceamento](balance-14.1.md) · [benchmarks](benchmarks-14.1.md) · [Java](java-readiness.md).

## 1. Estado dos incrementos

| Letra                          | Estado                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| A — auditoria e prova vertical | Concluído                                                                                              |
| B — runtime e semântica        | Concluído no subconjunto documentado                                                                   |
| C — API de gameplay            | Concluído: 339/339 alcançáveis, 130 exercitadas por scripts JS reais                                   |
| D — ferramentas                | Concluído: depurador, watch, profiler, Laboratório, testes, replays, biblioteca                        |
| E — campanha e educação        | Concluído com lacunas: grimório JS cobre 23 páginas centrais, não as 141                               |
| F — endgame e Gênesis          | Gênesis concluído (5 modalidades); Abismo, Rush, Arena e editor de desafios sem estratégia JS dedicada |
| G — interface e persistência   | Concluído                                                                                              |
| H — validação                  | Concluído, com as medições não feitas listadas no item 78                                              |

## 2–6. Baseline, parser, ECMAScript, subconjunto

2. Baseline `tools/ref/pre-14.1.cjs`, seis estados canônicos (`benchmarks/pre-14.1-behavior.json`) e Vitest pré-14.1 com 1.118 aprovados (`benchmarks/pre-14.1-vitest.txt`). Não alterados.
3. Acorn 8.19.0, MIT, local. Só parsing.
4. ECMAScript 2024, script, modo estrito sempre.
5. Ver tabela em `javascript-subset.md`: variáveis, operadores, coerção, controle de fluxo, funções, arrow, closures, recursão, arrays, objetos, `Map`, `Set`, strings, desestruturação em declarações, spread, exceções.
6. Não suportados (recusados com `unsupported`, nunca como erro de sintaxe): classes, `this`, getters/setters, métodos abreviados, `delete`, `?.`, regex, BigInt, Symbol, `async`, generators, módulos, labels, desestruturação em atribuição. Indisponíveis: DOM, Node, rede, `eval`, `Function`, `Date`, timers, `Math.random`, `Proxy`, `Reflect`.

## 7–30. Runtime

7. `packages/scripting/src/javascript/`: `frontend.ts` (parsing e validação), `runtime.ts` (contrato), `execution.ts` (VM por geradores), `values.ts` (valores e fronteira).
8. Valores privados por `kind`; nada do navegador ou do motor é exposto. Fronteira por `BoundaryValue`.
9. `Number` de dupla precisão com `NaN`, `±Infinity`, `-0`. O host recusa valores não finitos e frações onde exige inteiros.
10. `let`, `const`, `var`, reatribuição, shadowing; `const` não congela objetos.
11. Hoisting de `var` (undefined) e `function` (valor).
12. TDZ: `ReferenceError` antes da declaração; distinto de não declarado e de `undefined`.
13. Escopo de bloco, de função e por iteração de `for (let ...)`.
14. Aritmética, exponenciação, bit a bit, pré/pós-incremento, compostas, ternário, precedência e ordem de avaliação do Acorn.
15. `===`, `==` com conversões abstratas, truthiness de JS, `SameValueZero` em coleções. Conferido contra Node.
16. `if/else`, `switch` com fall-through, `while`, `do...while`, `for`, `for...of`, `for...in`, `break`, `continue`, `return`.
17. Declarações e expressões de função, argumentos ausentes e extras, funções como valor e de ordem superior.
18. Arrow functions com corpo de expressão e bloco.
19. Closures com ambientes distintos por chamada (diferencial `factory` e `tasks`).
20. Recursão com limite de 48 frames; estouro vira erro pedagógico.
21. Arrays reais com buracos distintos de `undefined`, 20 métodos, `sort` textual e com comparador, limite de 1.000 itens.
22. Objetos literais, ponto e colchete, ordem de propriedades da especificação, `Object.keys/values/entries/hasOwn`. Sem `delete`.
23. `Map` sem conversão de chaves, `NaN` como chave, ordem de inserção.
24. `Set` com SameValueZero e reinserção ao fim.
25. Strings UTF-16 com `for...of` por ponto de código, 14 métodos, template literals, limite de 2.000.
26. `Math` (12 funções e 2 constantes), `Number`, `String`, `Boolean`, `Array.isArray/from`, `Number.isNaN/isFinite/isInteger/isSafeInteger`. Sem `Math.random`.
27. Callbacks rodam na VM; uma ação de gameplay dentro de `map`/`forEach`/`sort` suspende e retoma do mesmo item. Documentado como extensão do ambiente.
28. `throw`, `try`, `catch`, `finally`, `Error`/`TypeError`/`RangeError`. Limites e cancelamento não são capturáveis. **Corrigido nesta rodada:** um `finally` com `return` engolia erros do host; agora só sobrepõe exceções do jogador (teste "limite capturado por finally").
29. Memória lógica incremental com recontagem por alcançabilidade; ciclos não causam laço.
30. Fonte 20.000, AST 6.000 nós e profundidade 100, 48 frames, memória 80.000/40.000, coleção 1.000, string 2.000, orçamento próprio de watch.

## 31–38. Segurança, registro, API, agendador, custos

31. Capacidades: o runtime só enxerga o que o host entrega. Testes de escape: DOM, Node, rede, `Date`, `eval`, `import()`, `async`, `constructor`, ciclos, `Infinity`, `length` gigante, limite em `finally` (`javascript.diff.test.ts`), aliases bloqueados e artefato forjado (`javascript.test.ts`).
32. `runtimeFor('javascript')` no `RuntimeRegistry` da 14.0.
33. 339 operações; matriz em `benchmarks/javascript-operations-14.1.md`.
34. 339 integradas e alcançáveis (teste novo). 130 com script JS real; 209 só pelo adaptador compartilhado, sem script dedicado.
35. Execução, valores, truthiness, igualdade e inspeção JS não dependem do Python. Restam: funções de Laboratório com conversão temporária para valores Python e `judgeCases.ts` com `instanceof PyTuple` (item 78).
36. Mesmo agendador cooperativo; a VM nunca avança o relógio.
37. Guilda com até 32 execuções JavaScript independentes (Absoluto e Resistência com 32 agentes ativos).
38. `javascript-ast-1`: 4 unidades por tick, coleções por tamanho; custos físicos do host. Python inalterado.

## 39–46. Ferramentas

39. Depurador: breakpoint antes da linha, pilha com nomes JS, escopos, Entrar/Pular/Sair (E2E `depura, observa, perfila e testa`).
40. Watch observacional: atribuição recusada no E2E; validador recusa chamadas, `++`, `new`.
41. Profiler: funções JS na tabela e linhas quentes (mesmo E2E).
42. Laboratório: replay fiel e testes JS (`registra replay ...`).
43. Testes do jogador: `test_*` descobertos e aprovados no Laboratório.
44. Juiz executa JS diretamente; comparação estrutural neutra (`returnedValue.ts`).
45. Replays registram linguagem, `javascript-1`, `javascript-ast-1`, código, seed e checkpoints (`javascript.test.ts`).
46. Biblioteca e revisões com identidade de linguagem; restauração incompatível bloqueada (`language14.spec.ts`).

## 47–53. Educação

47. 141 tecnologias compartilhadas; competências por nó da AST; sem `range` obrigatório; `try/catch` via `debugger`.
48. Grimório JS com 23 páginas (`lessonsJavaScript.ts`): primeira instrução, coleta, laço, sensores, movimento, condições, `else if`, `let/const/var` e TDZ, igualdade e coerção, lógicos, `for`, aritmética e `NaN`, `break/continue`, funções e arrow, parâmetros, retorno e closures, arrays, desestruturação, objetos e `Map`, `Set`, `print`, erros, recursão e callbacks. 47 testes executam cada exemplo só com o fecho de pré-requisitos e confirmam que cada erro comum falha sem ser bloqueio. As outras 118 páginas (criaturas, guilda, base, endgame...) não têm versão JS: na Academia JS aparecem só pelo identificador, sem página. Conclusão: as outras 118 páginas ganharam camada JS (`lessonsJavaScriptGameplay.ts`); o grimório JS cobre 141/141 sem marcadores Python (`multilingual-education.md`).
49. Academia: as mesmas dez trilhas; exemplos e contratos mudam pela linguagem.
50. Mentor: tabela própria de JS para TDZ, `const`, não declarado, `null`/`undefined`, função inexistente, recursão, bloqueio, memória, `NaN`/`Infinity`, tipos e `==`. Offline e determinístico.
51. Contratos: **o catálogo tem 50, não 51**. 50/50 aprovados com referência JS, incluindo casos ocultos.
52. Torre: andares 1–30 a partir do primeiro slime do Assassino, recompensas creditadas, save válido.
53. Dez minijogos aprovados por estratégia JS: Serpente (ciclo hamiltoniano em zigue-zague), Sokoban (BFS de estados), Tetraminós, Runas, Espelhos (máscara de bits), Torres, Sudoku (backtracking), Xadrez (lances legais com reinício), Autômatos.

## 54–61. Gameplay, endgame e Gênesis

54. Combate: `escaramuca-tatica` e `capturar-ladrao`. Chefes: Rei dos Slimes (Especialista) e Minotauro (Mestre). Imperador e Hidra sem estratégia JS dedicada. Conclusão: Imperador e Hidra com 4 famílias JS, 10/10 em 10 sementes; o corpo a corpo JS contra o Rei perde 10/10 (resultado negativo, `balance-14.1.md`).
55. Exploração: Cripta e Cavernas por contrato; labirinto com chave, portas, placas, runas, armadilhas e Minotauro por `mazeJavaScript`, porte manual do explorador adaptativo (DFS + BFS sobre o mapa conhecido).
56. Indústria: `refinaria`, `carga-hidraulica`, `refino-em-cascata`, `cadeia-renovavel` (8 agentes, sem estoque finito) e a base do Absoluto.
57. Endgame: Portal e New Game+ pela interface; Abismo, Boss Rush, Arena e editor de desafios aceitam JS pelo caminho comum, mas não têm estratégia JS medida. Conclusão: Abismo (3/10 no alvo, 0 derrotas), Arena e Boss Rush (6 modos solo e 2 em equipe) medidos em JS lado a lado com o Python (`balance-14.1.md`).
58. Gênesis: Aprendiz (`genesis.test.ts`), Especialista, Mestre, Absoluto e Resistência nas seeds 7/11/13 (12/12) e Absoluto 101–110 (10/10).
59. Autonomia: zero intervenções manuais em todas as 22 execuções avançadas.
60. Sustentabilidade: 32 agentes ativos no último terço; 144–147 entregas na janela de 180.000 ticks do Absoluto e 215 na de 360.000 da Resistência. Não se afirma sustentabilidade indefinida.
61. Progressão legítima: `attack();` → compra `collect` → `while` → Academia → Torre 30, sem injeção (`javascript.test.ts`); E2E cria o Assassino e aprende a coleta pela árvore. A jornada completa de 25 passos (RPG, base, chefes, Abismo, NG+) não foi refeita em JS. Conclusão: a jornada JS de 25 etapas, de uma campanha nova ao NG+, passa sem injeção (`session.journeyJavaScript.test.ts`).

## 62–63. Interface e persistência

62. Seleção Guerreiro/Assassino, editor Monaco JS com conclusões próprias (sugestões, hovers e diagnósticos do TypeScript desligados, então nada de DOM ou Node), tabulação 2, Assassino com capuz grafite, adagas douradas e sombra violeta, log "Assassino atacou".
63. Save v14 com `language`; saves sem identidade continuam Python; identidade incompatível falha sem fallback; Python e JS coexistem; manifestos e experimentos validados por linguagem.

## 64–70. Validação

64. Diferencial Node 24.13.1 estrito: 23 programas com saída idêntica e 12 tentativas de escape recusadas. Test262 não foi usado. Conclusão: 37 programas e 22 escapes; amostra Test262 de 250 casos com 107 aprovados, 51 reprovados e 92 excluídos (`javascript-conformance.md`).
65. Regressões Python: CPython 59/59; oráculo de 6 cenários sem diferença; Gênesis Python sem mudança de script.
66. Equivalência em três níveis: `javascript-equivalence.md`.
67. Determinismo: Gênesis JS repete ticks por seed entre as rodadas desta sessão (seed 7 Especialista 742.501 em três execuções); lotes diferentes da guilda em `runtimeContract.test.ts`. Não houve matriz explícita de velocidades e instrumentação para JS. Conclusão: matriz de 17 cenários × 6 variantes idêntica (`javascript-determinism.md`).
68. Performance: A/B Python −2,3% a +2,8%. VM JS 1,3× a 2,5× mais lenta em parede nos casos comparáveis.
69. Testes prolongados: Absoluto e Resistência JS com 32 agentes por até 1,43 milhão de ticks sem estouro. Não houve teste de horas com profiler e autosave. Conclusão: guilda JS de 32 agentes por 600.000 ticks, sem erros e com tempo por janela estável após corrigir o crescimento de `RunStats.killedAt` (`benchmarks-14.1.md`).
70. Bundle: 6.881,99 kB (+175 kB, +2,6% sobre a 14.0), gzip 1.873,48 kB.

## 71–75. Testes e evidências

71. Vitest: 1.259 aprovados, 30 ignorados, 0 falhas (80 arquivos). Antes: 1.118. Conclusão: 1.559 aprovados, 34 ignorados, 0 falhas (86 arquivos executados, 19 condicionados) em `vitest-14.1c.txt`.
72. Playwright, 0 retries e rede externa bloqueada: 85 aprovados e 7 ignorados com 1 worker e com 4 workers (antes: 82). Novos: 3 testes JS em `javascript14.spec.ts`. Conclusão: 87 aprovados e 7 ignorados, com 1 worker (4,7 min) e com 4 workers (1,5 min), sem retries (`playwright-14.1c-w{1,4}.txt`). Os 2 testes novos estão em `javascript141.spec.ts`. O bloqueio de rede é feito por spec, em 13 dos 23 arquivos, incluindo os dois de JavaScript. Não há bloqueio global na configuração.
73. Ignorados: 30 no Vitest (benchmarks e jornadas por variável de ambiente, inclusive os 4 do Gênesis JS); 7 no Playwright (galerias e capturas condicionadas e `perf.spec`).
74. Lint, typecheck, Prettier e build aprovados. Na conclusão, os casos vendorizados do Test262 (`tests/test262/cases`) ficam fora do lint e do Prettier.
75. Capturas: `docs/screenshots/14.1-assassino-{1366x768,1440x860,1920x1080}.png` (jornada legítima do E2E: campanha nova, `attack(); collect();`) e `14.1-depurador-js.png` (fixture `saveCurrent` com todos os conhecimentos). As demais capturas pedidas (árvore, grimório, guilda, base, Serpente, masmorra, contrato, Torre, endgame, console Gênesis, biblioteca mista) não foram produzidas. Conclusão: capturas `14.1-fixture-*` do grimório, Portal, Abismo, Arena e NG+ em JS, rotuladas como fixture.

## 76–80. Pendências e recomendação

76. Bugs conhecidos: nenhum aberto nos testes. Na conclusão foram corrigidos três problemas. `RunStats.killedAt` crescia sem limite e deixava guildas longas mais lentas, em Python e em JS. O explorador JS estourava o limite de array em andares com portal. `threatened()` lia os sensores em ordem diferente da do Python. Corrigidos: `finally` engolindo limites; referências JS de cripta, cadeia renovável e labirinto que estouravam limites ou dependiam da seed; seletor errado no E2E; log "Guerreiro atacou" em campanha JS.
77. Limitações: item 6; grimório JS parcial; VM mais lenta que o Python.
78. (Conclusão: as pendências abaixo foram fechadas; o estado de cada uma está em `completion-14.1.md`. Restam o corpo a corpo JS contra o Rei, o porte da estratégia D do Abismo e a velocidade dos callbacks.) Pendências originais: estratégias JS para Imperador, Hidra, Abismo, Boss Rush e Arena; jornada JS completa de 25 passos; páginas JS das 118 tecnologias restantes; remover `instanceof PyTuple` de `judgeCases.ts` e a conversão Python das funções de Laboratório; matriz de determinismo JS; Test262; capturas restantes.
79. Java: `java-readiness.md`.
80. Recomendação: o núcleo pedido está provado (runtime autêntico e isolado, 339 operações, contratos, Torre, dez minijogos, cinco modalidades Gênesis, Python sem regressão). Antes da 14.2, fechar as pendências do item 78 que afetam conteúdo obrigatório, em especial as estratégias de endgame e as páginas restantes do grimório, para que um jogador JS tenha o mesmo material de estudo que o Python.

## Conclusão da 14.1: os 40 itens obrigatórios

1. Baseline da conclusão: `pre-14.1c-vitest.txt`, `pre-14.1c-playwright-w4.txt` e o bundle `tools/ref/pre-14.1c.cjs`.
2. Juiz sem `PyTuple`: `judgeCases.sentBy` passa por `boundary()`.
3. Contrato neutro de comparação: `education/returnedValue.ts`, com `returnedValue.test.ts`.
4. `===` não mudou. A conversão para JSON não é feita de forma indiscriminada: só valores de fronteira são comparados.
5. Auditoria das dependências de tipos Python: `java-readiness.md`, seção "Adaptadores".
6. 50/51: o catálogo tem 50. O número 51 contava a cadeia renovável duas vezes. Nenhum contrato artificial foi criado.
7. 339 operações por família: `operationMatrix.test.ts` (12 famílias) e `javascript-operations-14.1.md`.
8. Grimório JS: 141/141 páginas.
9. Nenhuma página Python aparece numa campanha JS: `lessonsFor` não faz fallback.
10. Exemplos JS rodam só com o fecho de pré-requisitos.
11. Cada erro comum falha pelo motivo que ensina.
12. Academia e Mentor por linguagem; enunciados neutros.
13. `multilingual-education.md`.
14. Imperador JS: 4 famílias, 10/10.
15. Hidra JS: 4 famílias, 10/10.
16. Rei revalidado: defensiva, magia e híbrida 10/10. **Corpo a corpo 0/10.**
17. Minotauro revalidado: labirinto da jornada JS e da matriz de determinismo.
18. Abismo JS: 3/10 no alvo e 0 derrotas nas duas dificuldades. Fica abaixo do Python.
19. Boss Rush JS nas 3 dificuldades: clássico 10/10; resistência e mestre 0/10, como no Python.
20. Arena JS clássica, resistência e mestre, solo e em equipe.
21. Matriz Python × JS com 10 sementes: chefes 41–50; Abismo e Arena 1–10.
22. Jornada JS de 25 etapas até o NG+, sem injeção.
23. Verificações de NG+: espaço JS, relíquia e Portal.
24. 10 minijogos com solução JS real.
25. Test262: amostra de 250 casos com revisão, seleção e resultados registrados.
26. Adaptador limitado, sem reconhecimento de casos.
27. Diferencial Node: 37 programas.
28. Escapes: 22 recusas construídas em tempo de execução.
29. `finally`, limites e cancelamento sem órfãos.
30. Determinismo JS: 17 cenários × 6 variantes.
31. Perfil da VM: callbacks são o custo dominante. Nenhuma otimização foi aplicada.
32. Guilda JS prolongada: 32 agentes, 600.000 ticks.
33. A/B Python intercalado: −2,4% a +2,6%, sem cenário acima de 5%.
34. Oráculo Python: só `stats.killedAt` mudou, de forma intencional.
35. Gênesis: 22 aprovações repetidas, 5 modos JS × 3 seeds (15/15) e Absoluto 101–110 (10/10).
36. Janelas de 30 e 60 minutos preservadas. Não se declara sustentabilidade indefinida.
37. Verificação da UI e E2E JS: `javascript141.spec.ts`.
38. Suíte completa com 1 e 4 workers, 0 retries.
39. Capturas em 1366×768, 1440×860 e 1920×1080, com a origem no nome (`fixture`).
40. Documentação: `completion-14.1.md`, `javascript-conformance.md`, `javascript-determinism.md`, `multilingual-education.md` e as atualizações dos demais documentos.

## Estabilização da 14.1

| Critério                 | Resultado                                                                                                                                                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Classificação Test262 | Os 51 casos originais foram classificados individualmente, com diagnóstico, causa, correção e resultado. [Matriz](test262-audit-14.1.md)                                                                                                                                                  |
| 2. Antes e depois        | Revisão `022c08cbd30f`, mesmos 250 casos. 107 aprovados, 51 reprovados e 92 excluídos no histórico. Agora 110, 48 e 92. [Conformidade](javascript-conformance.md)                                                                                                                         |
| 3. Semântica restante    | Falhas da amostra exigem membros de biblioteca fora do perfil, protótipos, wrappers ou coerção implícita executável. `javascript-2` corrige TDZ e captura de laços, desestruturação, identidade e receptor, e callbacks inválidos com entrada vazia. [Subconjunto](javascript-subset.md)  |
| 4. Rei dos Slimes        | Python físico 20/20, porte JS literal 0/20, JS físico com reação prioritária 20/20. Dez seeds independentes para avaliação. Imperador e Hidra continuam 10/10 em cada uma das quatro famílias. [Matriz de chefes](benchmarks/bosses-14.1-stabilization.json)                              |
| 5. Comparação temporal   | O primeiro aviso na seed 41 oferece 90 ticks. Após perceber o aviso, o porte JS leva 105 ticks até mover e a tática nova leva 27. O traço contém ticks de anúncio, impacto, ações, cooldowns e dano, além de tempo real separado. [Traço](benchmarks/slime-melee-14.1-stabilization.json) |
| 6. Estratégia D          | Explorador JS compartilhado com o labirinto. DFS, BFS, replanejamento, portas, chaves, placas, espelhos, runas, Minotauro, consumíveis, cura e extração usam sensores e ações públicos. [Estratégias](balance-14.1.md)                                                                    |
| 7. Comparação no Abismo  | Seeds 1–10, JS 6/10 clássica e 7/10 resistência, Python 7/10 e 8/10. Seeds 101–110, JS 4/10 e 5/10, Python 7/10 e 7/10. Os JSONL têm andares, recursos, ticks, instruções, mortes e abandonos. [Matriz do Abismo](balance-14.1.md#estratégia-d-do-abismo)                                 |
| 8. Bloqueio global       | Todos os specs E2E usam uma fixture automática. Permite recursos do preview em loopback, bloqueia HTTP externo e WebSocket, registra tentativas e desativa service workers. A tentativa controlada retorna `ERR_BLOCKED_BY_CLIENT`. [Validação](benchmarks-14.1.md#estabilização)         |
| 9. `killedAt`            | Limite de 14 entradas por execução. Mantém o mínimo de cinco, a presença de nove células distintas e a ocorrência de células ímpares. Testes com 20 mil células, repetições, coordenadas negativas e a primeira célula ímpar tardia. [Auditoria abaixo](#projeção-de-abates-e-replays)    |
| 10. Juiz                 | `judgeCases.ts` e `returnedValue.ts` usam `BoundaryValue`. Tipos Python ficam nos adaptadores legados, separados das estruturas da VM JS. A igualdade estrutural do Juiz continua compartilhada. [Educação multilíngue](multilingual-education.md)                                        |
| 11. Educação             | 141/141 tecnologias com exemplos JS executáveis, 50/50 contratos aprovados, Torre com 30 andares e 10 minijogos com soluções reais.                                                                                                                                                       |
| 12. Python               | 59/59 diferenciais com CPython 3.14.3 e seis cenários canônicos iguais pelo oráculo. O motor e a simulação compartilham os mesmos custos físicos. [Oráculo](benchmarks/behavior-14.1-stabilization.json)                                                                                  |
| 13. Gênesis              | 15/15 nas cinco modalidades, nas seeds 7, 11 e 13. Absoluto JS 10/10 nas seeds 101–110. Todas as aprovações sem intervenção manual. [Medições](benchmarks-14.1.md#estabilização)                                                                                                          |
| 14. Determinismo         | 17/17 cenários em seis variantes, incluindo replay, profiler e a estratégia D. [Matriz](benchmarks/determinism-js-14.1-stabilization.json)                                                                                                                                                |
| 15. Vitest               | 1.576 aprovados, 35 ignorados e zero falhas. 44 programas diferenciais no Node e 22 recusas da fronteira. [Log](benchmarks/vitest-14.1-stabilization.txt)                                                                                                                                 |
| 16. Playwright           | 88 aprovados e 7 ignorados em cada execução, com 1 e 4 workers e zero retries. [Medições](benchmarks-14.1.md#estabilização)                                                                                                                                                               |
| 17. Performance          | Perfil dirigido para callbacks, closures e coleções. Guilda com 32 membros por 600 mil ticks, produção em todas as janelas e serviços liberados ao parar. [Medições](benchmarks-14.1.md#estabilização)                                                                                    |
| 18. Segurança            | Limites e cancelamento fora de `catch`/`finally` do jogador. Callbacks executam sob orçamento. Ao cancelar um callback suspenso, frames e bindings são removidos e as reservas do host são liberadas. [Runtime](javascript-runtime.md)                                                    |
| 19. Limitações aceitas   | Perfil reduzido de ECMAScript, custo real de callbacks, diferença de extrações do Abismo e limites compartilhados de modos solo do Rush. [Dívida 14.8](cross-language-balance-debt.md)                                                                                                    |
| 20. Java                 | A prova vertical pode ser autorizada em etapa própria. O contrato compartilhado está validado por dois runtimes. [Prontidão](java-readiness.md)                                                                                                                                           |

### Projeção de abates e replays

O host registra `killedAt` apenas para abates da arena regular. Ataques em encontros e masmorras, incluindo masmorras procedurais, usam seus contadores próprios. A chave continua sendo a coordenada local que sempre alimentou os objetivos de arena. Como a projeção possui teto global, qualquer expansão ou troca de contexto também fica sob esse limite. O máximo de 14 vem de cinco abates iniciais repetidos, mais oito células novas e uma eventual primeira célula ímpar. Os objetivos só consultam esses fatos. Um novo objetivo dependente de contexto ou de ordem completa precisará de um contrato explícito de coleta de dados.

`RunStats` nasce a cada execução e não faz parte de `WorldState`, save ou replay. A regressão da migração testa uma lista histórica sintética de 20 mil células como campo extra de save. Outra regressão compara os objetivos avaliados no histórico bruto e na projeção compacta. A normalização do oráculo preserva os registros brutos e compara somente os fatos consumidos. Saves e replays Python mantêm seus formatos e regras. Replays JavaScript de `javascript-1` são identificados como incompatíveis na interface de replay porque a VM atual é `javascript-2`.

A jornada tradicional JavaScript foi repetida até o New Game+ em 25 etapas, com extração real de três andares no Abismo D. [Jornada](benchmarks/journey-js-14.1-stabilization.json)
