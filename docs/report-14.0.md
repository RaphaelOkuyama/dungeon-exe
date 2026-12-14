# Relatório da implementação 14.0

## Auditoria e incrementos

| Etapa | Resultado                                                                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | Conferidos a jornada até New Game+, os registros de Gênesis e os testes da 13. A baseline local reproduziu 1.112 testes e 25 exclusões. Referência empacotada antes do primeiro patch |
| B     | Catálogo das oito classes e registro do único runtime disponível. Save, Worker, guilda e código compartilham a identidade de campanha                                                 |
| C     | Preparação, artefato opaco, execução, cancelamento, espera e diagnósticos usados pelo runtime Python no caminho real                                                                  |
| D     | Inventário derivado com 339 operações, validação de conhecimento no host e porta para dados neutros. Handlers antigos de gameplay seguem no adaptador Python                          |
| E     | Mapa de 141 tecnologias, capacidades oferecidas, IDs semânticos, separação de custos e protocolo de equivalência                                                                      |
| F     | Watch e breakpoint observacionais, profiler, Laboratório, Juiz, replays, versionamento e Gênesis integrados à arquitetura                                                             |
| G     | Criação de Guerreiro Python, Monaco local, lições vinculadas à linguagem, migração aditiva, biblioteca e versões                                                                      |
| H     | Regressões executadas com CPython, comparação canônica, contratos, Torre, Gênesis, lint, tipos, build e roteiro JavaScript. Evidências de navegador e A/B em documento próprio        |

A auditoria classificou o parser, AST, números, coleções, escopos, funções, recursão e Watch como responsabilidades de linguagem. `Session` consome o runtime, e `GuildSession` mantém a ordem e o relógio compartilhados. O depurador deixou de usar AST Python diretamente. A preparação de testes do Laboratório e chamadas de funções educacionais fica a cargo do runtime. Curvas de tempo, ações, visibilidade, RNG, economia, base e endgame permanecem no gameplay. Os valores Python nos handlers antigos e a comparação de objetos do Juiz ainda são dependências do adaptador. [Auditoria](language-readiness.md)

## Identidade, custo e segurança

O save v14 continua aplicável. O campo ausente em saves antigos assume Python. Valores explícitos incompatíveis são recusados. A biblioteca associa a linguagem a scripts e a revisões, enquanto o Gênesis usa a linguagem única do manifesto e valida etiquetas por script quando presentes. Replays novos levam a marca de linguagem, runtime, custo e motor. Replays antigos preservam a interpretação histórica. Scripts da guilda herdam a identidade do save e o Worker recusa o lote inteiro se algum deles declarar outra linguagem.

A campanha Python mantém o retorno `None` dos comandos históricos, as mesmas regras de números e coleções e os mesmos custos simulados. Identificadores de gameplay passam pelos validadores do motor. A porta aceita apenas valores transportáveis e evita entregar referências vivas do mundo. O teste de contrato cobre dados adulterados, árvores cíclicas, coleções grandes, versões incompatíveis, limites e cancelamento de uma espera. [Contrato](runtime-contract.md) · [Semântica](language-semantics.md) · [Custos](language-cost-model.md)

O mapa de conhecimento liga a tecnologia à competência, à construção Python e à operação semântica. Recompensas e recordes do mundo seguem as regras anteriores. Relatórios do Juiz e replay novos incluem runtime e modelo de custos. Recordes antigos continuam no escopo da campanha Python. As contagens de instruções permanecem comparáveis apenas sob o mesmo runtime e modelo.

## Validação

- **Vitest.** 1.118 aprovados e 25 ignorados na rodada completa. A suíte inclui 59 casos de conformidade com CPython 3.14.3. Os 25 ignorados são matrizes, balanceamentos e perfis opt-in.
- **Comportamento.** Seis cenários nos bundles pré/pós têm estado final, RNG, eventos, resultados, erros e contadores equivalentes. Os testes de contrato comparam também o agendador por tamanho de lote e o despacho semântico.
- **Educação.** O pacote `judge.test.ts` aprovou as referências dos 51 contratos, a jornada de 30 andares, casos ocultos, retomada da campanha e pagamentos únicos. A matriz opcional repetiu os vereditos e as métricas simuladas dos 40 casos históricos.
- **Gênesis.** 22 aprovações nas cinco modalidades. Absoluto repetiu as dez seeds independentes. Campos comparáveis idênticos, incluindo ticks, instruções, autonomia, recursos observados, entregas e recuperações. Nenhuma intervenção manual.
- **Performance.** O A/B de doze cenários ficou entre −5,1% e +4,1%. A repetição da patrulha 3×3 e do ciclo de slime mediu −3,0% e −1,99%. A preparação de um script mediu 32 µs a mais na mediana.
- **Infraestrutura.** Typecheck, ESLint, Prettier e build passaram. Playwright aprovou 82 testes com um worker e com quatro workers, sete ignorados e zero retries nas duas rodadas. O build reportou os avisos de tamanho dos chunks e anotações de dependências.

[Benchmarks e resultados](benchmarks-14.0.md)

## Limitações e 14.1

A documentação de cada operação deriva do catálogo, mas ele ainda usa descrições textuais para parte dos limites e contextos. Falta uma especificação executável completa de todas as entradas em cada contexto. O Gênesis comparou os campos publicados pela 13. Os campos de treino publicados apenas nesta rodada ficaram fora do comparativo. A escala e o tempo do Juiz foram medidos. Laboratório e Gênesis têm tempos das suítes e execuções, com comparação determinística de métricas e sem um microbenchmark pré/pós independente para cada componente.

A 14.1 deve começar por definir e testar o subconjunto JavaScript, a política de observação e o mapeamento de valores e custos. Os handlers legados e as referências do Juiz exigem adaptação nesses primeiros casos. A separação atual pode ser validada por uma operação, um teste de contrato e um replay no primeiro incremento autorizado. [Preparação para JavaScript](javascript-readiness.md)
