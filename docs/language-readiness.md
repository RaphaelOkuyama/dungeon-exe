# Preparação para outras linguagens

## Situação após a 14.0

| Classificação        | Dependências e responsabilidade                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Linguagem            | Tokenizador, parser, AST, valores, escopos, frames, pilha de chamadas, recursão, coleções, sintaxe limitada, parsing de Watch e forma de descobrir `test_*` ficam no adaptador Python             |
| Compartilhável       | Identidade, diagnósticos de execução, artefato opaco, medição, sonda, ciclo de vida, relógio da guilda, formato de replay, regras de experimento, objetivos educacionais e avaliação de critérios |
| Gameplay             | World, RNG, custos físicos, observação com visibilidade, inventário, administração, construção, filas, locks, reservas, concessão de medalhas e prêmios                                           |
| Apresentação         | Catálogo de classes, Monaco, completação, Grimório, trilhas e exemplos, UI do debugger e textos pedagógicos do Mentor                                                                             |
| Persistência         | Save e histórico, revisão de fonte, proteção de campanhas experimentais, versão semântica e de custos de replays, versão de contrato e recibos                                                    |
| Dependência removida | Session deixou de compilar AST diretamente, debugger deixou de importar AST/valores Python, Laboratório deixou de analisar testes Python e os fluxos passam pelo registro                         |

O Python é o runtime disponível. A API legada ainda usa conversores Python em handlers especializados. O Juiz ainda associa retornos das funções e casos ocultos ao modelo Python. Esses pontos precisam de adaptação ao adicionar o próximo runtime. [Contrato](runtime-contract.md) · [Preparação para JavaScript](javascript-readiness.md)

## Registro histórico da auditoria 13

As tabelas seguintes registram o ponto de partida da 14.0.

## Onde o Python está

| Camada                    | Arquivos                                                                                                                                              | Dependência de Python                                                                                            | Tipo                   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------- |
| Tokenizador, parser, AST  | `packages/scripting/src/tokenizer.ts`, `parser.ts`, `types.ts`                                                                                        | Gramática Python (indentação, `def`, `elif`, `for in range`, fatias, tuplas)                                     | Sintaxe                |
| Validação de desbloqueios | `packages/scripting/src/validate.ts`                                                                                                                  | Associa cada nó da AST à tecnologia que o libera (`while`, `bool_ops`, `dicts`, `sets`…)                         | Sintaxe → conhecimento |
| Interpretador             | `packages/scripting/src/interp.ts`                                                                                                                    | Semântica Python: veracidade, divisão inteira, list/tuple/dict/set, escopos, geradores como executor cooperativo | Semântica              |
| Valores                   | `packages/scripting/src/values.ts`                                                                                                                    | `PyEnum`, `PyTuple`, `PyList`, `PyDict`, formatação de `str()` e `repr`                                          | Modelo de valores      |
| Inspeção                  | `packages/scripting/src/inspect.ts`                                                                                                                   | Exibição de variáveis no depurador e no painel lateral                                                           | Apresentação           |
| API do hospedeiro         | `apps/game/src/runtime/hostApi.ts`, `baseHost.ts`, `guildHost.ts`, `challengeHost.ts`, `adminHost.ts`, `packages/engine/src/endgame.ts` (`*_ARITIES`) | Aridade por nome, retorno `None`, enums como `PyEnum` (`Enemy.Slime`, `Building.Refinery`), tuplas como posição  | Ligação                |
| Documentação da API       | `packages/engine/src/api.ts` (165 exemplos)                                                                                                           | Assinaturas e exemplos em sintaxe Python                                                                         | Texto                  |
| Lições e Grimório         | `apps/game/src/lessons*.ts`                                                                                                                           | Exemplos, erros comuns e sintaxe em Python; o teste executa cada exemplo no interpretador                        | Texto + execução       |
| Academia e juiz           | `apps/game/src/education/*.ts`                                                                                                                        | Referências e casos ocultos são programas Python                                                                 | Conteúdo               |
| Estratégias e benchmarks  | `apps/game/src/balance/*.ts`, `endgame/genesisRefs.ts`                                                                                                | Programas Python em texto                                                                                        | Conteúdo               |
| Editor                    | `apps/game/src/components/Editor.tsx`                                                                                                                 | Monaco `language: 'python'`, tokens e completação locais                                                         | Interface              |
| Persistência              | `apps/game/src/persistence/schema.ts`, `db.ts`                                                                                                        | `language: z.literal('python')` no save e no New Game+                                                           | Dados                  |
| Gênesis e Sandbox         | `endgame/genesis.ts`, `endgame/sandbox.ts`                                                                                                            | `language: z.literal('python')` no manifesto e no cenário                                                        | Dados                  |
| Diferencial CPython       | `packages/scripting/src/python-diff.test.ts`                                                                                                          | Compara o interpretador com Python real (só em desenvolvimento)                                                  | Verificação            |

O núcleo do interpretador tem cerca de 2.540 linhas. Quinze módulos de `apps/game` importam `@dungeon/scripting`.

## Mapa de classes para a futura abstração

| Hoje                           | Papel futuro (implementação 14)                                    | Observação                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `tokenize` + `parse`           | `LanguageFrontend.parse(source) → AST`                             | Cada linguagem terá seu frontend. Uma AST comum só vale se a semântica for de fato compartilhada.                                   |
| `validate` (AST → tecnologias) | `LanguageFrontend.requiredFeatures(ast)`                           | A árvore mantém ids genéricos (`while`, `functions`); cada linguagem associa seus nós a eles.                                       |
| `Runner` / `interp.ts`         | `LanguageRuntime` com `step()` e `pause`                           | O contrato de 1 tick por ação e a sonda `Step { pause }` devem valer para todas.                                                    |
| `PyEnum`, `PyTuple`…           | `HostValue` (enum, posição, lista, mapa) + conversor por linguagem | Hoje o hospedeiro devolve valores Python diretamente. É o principal ponto de acoplamento.                                           |
| `CALLABLE` / `*_ARITIES`       | Tabela de assinaturas neutra                                       | As aridades já são dados declarativos; só os nomes (snake_case) e `None` são específicos.                                           |
| Exemplos de `api.ts`           | Exemplos por linguagem, indexados pela função                      | O texto é conteúdo, não lógica do motor.                                                                                            |
| `lessons*.ts`                  | Lições por linguagem com o mesmo `id` (tecnologia)                 | O teste deve continuar executando cada exemplo com o fecho de pré-requisitos.                                                       |
| `Save.language`                | `Save.language` no conjunto de linguagens implementadas            | A regra continua: uma linguagem por campanha. O New Game+ herda a linguagem, salvo escolha explícita na criação (implementação 14). |
| Monaco `python`                | Modo Monaco local por linguagem                                    | Sem CDN.                                                                                                                            |

## Cobertura por subsistema (revisão final da 13)

| Subsistema            | Dependência atual de Python                                                                                                                                         | Interface a definir na 14.0                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Parser e AST          | O tokenizador e o parser só aceitam a gramática Python; o AST (`types.ts`) tem nós próprios do Python, como `elif`, compreensão ausente e indentação significativa. | Um AST comum mínimo, ou um AST por linguagem com `requiredFeatures(ast)`.                          |
| Runtime               | O `Runner` é um gerador cooperativo que executa nós do AST Python e cobra 1 tick por instrução.                                                                     | `LanguageRuntime.step()`, que devolve `Step` com o mesmo contrato de custo e pausa.                |
| Tipos e coleções      | `PyList`, `PyTuple`, `PyDict`, `PySet` e `PyEnum` têm semântica Python: veracidade, divisão inteira, tuplas como chave.                                             | `HostValue` neutro, com um conversor por linguagem na fronteira do host.                           |
| Registro de APIs      | `CALLABLE` e `*_ARITIES` nos hosts (`hostApi`, `baseHost`, `guildHost`, `adminHost`, `challengeHost`) recebem valores Python.                                       | Tabela de assinaturas neutra (nome, aridade, tipos, custo), reaproveitada por todas as linguagens. |
| Agendador             | `GuildSession` só conhece `Session`/`Step`; já é neutro.                                                                                                            | Nenhuma mudança além de aceitar qualquer `LanguageRuntime`.                                        |
| Custos                | Instrução = 1 tick; ações e sensores cobram em `CONFIG.costs`, no motor.                                                                                            | Definir o que é uma "instrução" em cada linguagem, para manter a equivalência temporal.            |
| Depurador             | `Runner.setProbe` para antes do comando; linhas e variáveis vêm do escopo Python.                                                                                   | Sonda por runtime: linha, pilha e variáveis em formato neutro.                                     |
| Profiler              | Conta passos por linha e por função do AST Python.                                                                                                                  | Mesma sonda, com identificador de função neutro.                                                   |
| Laboratório           | Roda o mesmo `Session` sobre um clone (`lab.worker.ts`); as funções `LAB_FUNCTIONS` são Python.                                                                     | Funções de laboratório na tabela neutra.                                                           |
| Juiz                  | Fixtures ocultas e soluções de referência escritas em Python (`education/*`).                                                                                       | Referências por linguagem; casos e medidas permanecem os mesmos.                                   |
| Contratos             | Os 11 contratos avançados têm enunciado neutro e solução de referência em Python.                                                                                   | Solução de referência por linguagem.                                                               |
| Replays               | `ENGINE_TAG` depende de `CONFIG`, techs e instalações, não da linguagem; o código gravado é Python.                                                                 | Gravar `language` em cada replay.                                                                  |
| Biblioteca de scripts | IndexedDB `scripts`/`revisions` guarda texto sem marca de linguagem.                                                                                                | Campo `language` por script; a campanha continua com uma única linguagem.                          |
| Gênesis               | O manifesto é neutro; os scripts registrados e as soluções de referência (`genesisRefs.ts`) são Python.                                                             | Registro de scripts com `language`; o hash já cobre o texto.                                       |
| Conteúdo educacional  | `lessons*.ts`, os exemplos de `api.ts` e as mensagens de erro citam a sintaxe Python.                                                                               | Conteúdo indexado por linguagem e pelo mesmo `id` de tecnologia.                                   |
| Persistência          | `Save.language` já existe; só `python` é válido.                                                                                                                    | Ampliar o enum somente quando uma linguagem estiver completa.                                      |

## O que já é independente de linguagem

- O motor determinístico (`packages/engine`): mundo, combate, masmorras, base, mercado, endgame e Gênesis. Ele não importa `@dungeon/scripting`.
- O agendador (`GuildSession`), a sonda e o depurador no nível de `Step`.
- O manifesto do Gênesis, que é declarativo e validado por Zod. Decisões recorrentes ficam no código da linguagem; o manifesto não tem condicionais nem laços próprios.
- Conquistas, relíquias, eventos e regras do New Game+.

## Riscos para a implementação 14

1. Valores com semântica Python (divisão inteira, veracidade, tuplas como chave de dicionário) aparecem nas estratégias de referência. Portar exige reescrever as estratégias, não traduzi-las mecanicamente.
2. Mensagens de erro e a árvore de conhecimento citam construções Python (`elif`, `def`). Elas precisarão de versão por linguagem.
3. O diferencial CPython só cobre Python. Cada nova linguagem precisará do próprio oráculo diferencial, só em desenvolvimento e nunca em tempo de execução.

## Fora do escopo desta etapa

Nenhum adaptador, pasta ou seletor para JavaScript, Java, C#, Go, C, C++ ou Rust foi criado, conforme a especificação da implementação 13.
