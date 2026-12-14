# Contrato de runtime 14.0

`runtimeFor` consulta a implementação instalada. `languages.ts` mantém a identidade de produto, classe, extensão e modo de editor. O registro retorna apenas `python`. A identidade autoritativa vem do save e acompanha o Worker, a guilda e os scripts executados. O cabeçalho da guilda fornece a identidade dos membros quando o texto aparece embutido no save.

| Fronteira    | Contrato em uso                                                                                                                                                                                |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preparação   | `prepare(SourceDocument, ValidationContext)` retorna diagnóstico com linha e coluna ou `PreparedProgram` imutável com hash, versão, extensão do mapa de origem e requisitos encontrados na AST |
| Artefato     | Um `WeakMap` interno do adaptador liga o artefato autenticado à AST. Um clone ou objeto estruturado com campos iguais não dá acesso à representação privada                                    |
| Execução     | `createExecution` constrói o executor. `next` cede um passo de tempo simulado, espera cooperativa, parada de debugger ou conclusão. Erros carregam diagnóstico. `cancel` abandona o gerador    |
| Agendamento  | `Session` mantém geração, relógio de elegibilidade, pausa, orçamento e ação pendente. `GuildSession` mantém um relógio, justiça e liberação de recursos por execução                           |
| API          | `GAMEPLAY_OPERATIONS` vincula a operação à aridade, ao conhecimento, à documentação e ao nome Python. A porta `invoke` aceita valores transportáveis e delega ao mesmo despacho de gameplay    |
| Observação   | `RuntimeObserver` prepara expressões na linguagem do runtime, aplica orçamento e expõe cópias textuais. A sonda envia linha, coluna e profundidade, com entrada/saída de função                |
| Laboratório  | O Worker valida o cenário, cria uma guilda isolada e aciona o adaptador registrado. Descoberta e preparação de `test_*` pertencem ao adaptador Python                                          |
| Persistência | Saves mantêm a versão 14. Biblioteca grava a linguagem. Replay acrescenta linguagem, versão semântica e modelo de custos aos checkpoints anteriores                                            |

Uma chamada de ação valida argumentos, altera o estado segundo o motor e devolve o custo. O agendador impede o próximo passo até a conclusão do custo. Locks e mensagens podem produzir `PendingAction`, resolvida somente quando a condição ou o timeout se torna elegível. Cancelar libera a posse associada à geração. Uma ação física já aplicada conserva seu efeito, e o relógio de ocupação ainda limita o próximo script.

O Python usa seus próprios valores dentro do adaptador e seus handlers legados de guilda, base e desafios. O caminho Python consulta o mesmo registro de operações e preserva o caminho direto para valores que já pertencem ao seu runtime. `invoke` normaliza dados para consumidores da fronteira semântica. `World` nunca recebe uma AST, frame do debugger ou referência à memória de uma linguagem. A autorização do Laboratório e das ações administrativas é definida pela sessão.

## Inventário verificável

O [inventário gerado](benchmarks/api-14.0.json) acompanha as 339 entradas de despacho e 141 tecnologias. Cada entrada carrega nome Python, ID semântico, aridade, conhecimentos, suspensão condicional e os parâmetros, resultado, custo, exemplo e descrição existentes. `writeFileSync` roda apenas no teste com `WRITE_API_INVENTORY=1`.

As categorias históricas do catálogo são usadas como namespace, com identificadores explícitos para ataque, coleta, movimento e leitura de posição. O ID passa a ser uma chave de compatibilidade. O inventário registra os tempos dinâmicos de acordo com o catálogo. Observação, contexto, efeitos e limites são detalhados nos metadados quando disponíveis e permanecem autoritativos no handler e no motor. Os testes em `runtime`, `persistence`, `education`, `lab` e `endgame` cobrem esses caminhos. Falta uma associação individual, validada por máquina, entre cada operação e todos os contextos, erros possíveis e testes.

## Segundo runtime (14.1)

O contrato foi usado sem mudanças de forma pelo runtime JavaScript (`runtimeFor('javascript')`). As 339 operações passam pelo mesmo despacho; o mapeamento de valores está em [javascript-api.md](javascript-api.md). Erros de limite e cancelamento não são capturáveis por `try/catch/finally` do jogador.

### Conclusão da 14.1

- O juiz não depende mais de tipos Python. Retornos são comparados pelo contrato estrutural de `education/returnedValue.ts`, sobre `BoundaryValue`, e respostas do host por `boundary()` (`judgeCases.sentBy`).
- A matriz `runtime/operationMatrix.test.ts` compara 12 famílias de operações em Python e JavaScript (chamadas, argumentos, respostas, erros e mundo sem os campos de relógio).
- O determinismo JS foi provado em 17 cenários × 6 variantes (`javascript-determinism.md`). O cancelamento não deixa travas, reservas, células nem tarefas presas (`javascriptCleanup.test.ts`).

## Terceiro runtime (14.2)

Java usa o mesmo `LanguageRuntime`. O contexto de validação ganhou um campo opcional, `javaSignatures`, com os tipos da API; os outros runtimes o ignoram. O adaptador de host é o mesmo do JavaScript, porque só lida com valores de fronteira. Programas inválidos são recusados em `prepare`, com linha e coluna, antes do primeiro passo. Veja [java-runtime.md](java-runtime.md) e [java-type-system.md](java-type-system.md).

## Quarto runtime (14.3)

C# implementa o mesmo contrato por meio da AST própria. A tabela tipada compartilhada entra no compilador como dados de declaração. A sessão entrega valores pela fronteira comum. A implantação offline inclui somente o runtime embutido. A validação diferencial usa C# 12 e .NET SDK 8.0.428 em desenvolvimento. [Perfil C#](csharp-subset.md) · [API](csharp-api.md)
