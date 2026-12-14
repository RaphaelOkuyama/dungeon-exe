# Conformidade Java

## Oráculo

`JAVA_HOME=<JDK 21> npx vitest run java.diff`. O JDK (Microsoft Build of OpenJDK 21.0.13) fica fora do repositório e só serve aos testes. Sem JDK os casos são ignorados; `JAVA_DIFF_REQUIRE_JDK=1` transforma a ausência em falha.

Cada fonte é a mesma nos dois lados. Os casos válidos são compilados e executados pelo JDK e a saída é comparada linha a linha. Nos casos inválidos, `javac` precisa recusar a fonte e o runtime também, sem produzir saída.

| Fase           | Casos | O que precisa coincidir                                        | Resultado |
| -------------- | ----- | -------------------------------------------------------------- | --------- |
| Execução       | 207   | saída completa                                                 | 207/207   |
| Tipagem        | 52    | recusa pelo `javac` e pelo compilador, antes da primeira ação  | 52/52     |
| Sintaxe        | 12    | recusa pelos dois                                              | 12/12     |
| Fora do perfil | 19    | o JDK aceita; o jogo recusa com diagnóstico, sem executar nada | 19/19     |
| Total          | 290   |                                                                | 290/290   |

A execução cobre aritmética de `int` e `long`, ponto flutuante, conversões, controle, arrays, métodos, objetos, biblioteca, genéricos, lambdas, coleções, igualdade, hash e exceções.

## Classificação das divergências encontradas

| Classe                 | Achado                                                                                             | Destino                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Semântica, corrigida   | Falha em inicializador `static` chegava ao jogador como a exceção original                         | `ExceptionInInitializerError` e depois `NoClassDefFoundError` |
| Semântica, corrigida   | Classe iniciada ao calcular o endereço de um campo estático, antes de avaliar o lado direito       | inicialização no primeiro acesso                              |
| Perfil, corrigida      | `(List<Object>) valor` era recusado; uma lista recebida pela guilda não podia ser lida             | cast aceito com argumentos `Object`                           |
| Diagnóstico, corrigido | Padrão em `instanceof`, `switch` como expressão, classe local e anônima saíam como erro de sintaxe | `unsupported`, com a alternativa                              |
| Escolha do jogo        | Ordem de iteração de `HashMap`/`HashSet`/`Set.of`/`Map.of`; valor do hash de identidade            | [java-subset.md](java-subset.md)                              |
| Escolha do jogo        | Limites e erros da API não capturáveis                                                             | [java-runtime.md](java-runtime.md)                            |
| Fora do perfil         | Lista em [java-subset.md](java-subset.md)                                                          | recusa estática                                               |

Nenhum caso executado diverge do JDK. A amostra tem cerca de 200 programas válidos e não equivale ao JCK; não afirmamos conformidade com Java SE.

## Segurança

| Tentativa                                                                     | Defesa                                               | Prova                         |
| ----------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------- |
| Reflexão, `Class`, `ClassLoader`, arquivo, rede, processo, thread, ambiente   | nome inexistente na biblioteca fechada; nada executa | `java.diff`, "fora do perfil" |
| Programa preparado forjado ou clonado                                         | `WeakMap` privado                                    | `java.test.ts`                |
| Função ou técnica bloqueada                                                   | compilador e, de novo, host                          | `java.test.ts`                |
| `catch (Throwable t)` ou `finally` contra limite, erro da API ou cancelamento | esses erros não são `Thrown`                         | `javascriptCleanup.test.ts`   |
| Recursão, laço alocador, texto ou coleção gigante                             | limites de quadros, memória, itens e texto           | `javascriptCleanup.test.ts`   |
| Alterar o mundo por um array devolvido                                        | cópia na fronteira                                   | `java.test.ts`                |
| Enviar objeto, lambda, ciclo ou `NaN` ao host                                 | recusa na fronteira                                  | `execution.ts` (`wireOut`)    |
| Rede no navegador                                                             | bloqueio global no Playwright                        | `offline.spec.ts`             |
