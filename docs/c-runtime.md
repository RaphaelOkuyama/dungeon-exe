# Runtime C do Guardião

O `RuntimeRegistry` seleciona `c` e identifica artefatos pelo par `c-1` (versão semântica) e `c-ast-1` (modelo de custos). Código em `packages/scripting/src/c/`: lexer com pré-processador, parser, verificador de tipos (`checker.ts`), VM cooperativa (`vm.ts`) e memória virtual (`memory.ts`). Nada usa `eval`, `new Function` ou um compilador C. [Subconjunto](c-subset.md) · [Memória](c-memory.md)

## Etapas

| Etapa           | Arquivo                  | Papel                                                                                                                                                                                                                                                                                                               |
| --------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pré-processador | `lexer.ts`               | `#include` de dez cabeçalhos padrão (`stdio.h`, `stdlib.h`, `string.h`, `stdbool.h`, `stdint.h`, `stddef.h`, `limits.h`, `math.h`, `ctype.h`, `assert.h`) e de `"dungeon.h"`; `#define`/`#undef` só de objeto. Macro com parâmetros, `#`/`##` e outras diretivas são `unsupported`. Fonte de até 20.000 caracteres. |
| Parser          | `parser.ts`, `ast.ts`    | Unidade de tradução com declarações, `typedef`, structs, unions, enums e funções. `goto`, rótulos, campos de bits, literais compostos, designadores de faixa e definições K&R são recusados.                                                                                                                        |
| Verificador     | `checker.ts`, `types.ts` | Modelo LP64, promoções e conversões usuais, `const`, ponteiros, arrays, ponteiros de função. Resolve nomes, conhecimentos desbloqueados e protótipos da API antes do primeiro efeito. Os rótulos `case` precisam estar diretamente no bloco do `switch`.                                                            |
| VM              | `vm.ts`                  | Gerador (`Generator<Step>`) que entrega um passo por instrução ao agendador da guilda. A memória é a de `memory.ts`; os erros de comportamento indefinido viram erro `runtime` em português com linha e coluna.                                                                                                     |
| Contrato        | `runtime.ts`             | `prepare`, `createExecution`, Watch, observação de variáveis, descoberta de testes `void test_*(void)` e geração de chamadas de contrato (`callSource`).                                                                                                                                                            |

`dungeon.h` é implícito: o verificador sempre declara os tipos da fronteira (`IntArray`, `Value`, `ValueMap`…), os enumeradores, os construtores `value_*` e as funções do jogo. `bool`, `true`, `false`, `NULL`, `size_t` e `ptrdiff_t` estão sempre visíveis.

## API do jogo

Os nomes são os das outras linguagens (`attack()`, `get_position()`). As assinaturas vêm de `runtime/javaSignatures.ts`, entram pelo contexto de validação (`runtime/knowledge.ts`) e são traduzidas por `cApiType` e `cPrototype` (`headers.ts`):

| Java                                   | C                                                                |
| -------------------------------------- | ---------------------------------------------------------------- |
| `int`, `long`, `double`, `boolean`     | `int`, `long`, `double`, `bool`                                  |
| `Integer`, `Long`, `Double`, `Boolean` | ponteiro de saída: `bool get_ally_health(int id, int *out)`      |
| enum que pode faltar                   | ponteiro de saída: `bool get_trap_state(int id, TrapState *out)` |
| `Integer` como parâmetro               | `const int *` (`NULL` = nulo)                                    |
| `String`                               | `const char *` (`NULL` quando ausente)                           |
| `X[]`, `X[][]`, `Map<K,V>`             | `IntArray`, `IntGrid`, `ValueMap` e equivalentes                 |
| `Object`, `DungeonObject`              | `Value`, `DungeonObject`                                         |

Enumeradores seguem `PREFIXO_MEMBRO` (`cEnumerator`: `RESOURCE_GOLD`, `ENEMY_CRYSTAL_ELEMENTAL`); as direções são `NORTH`, `EAST`, `SOUTH`, `WEST`. O valor é o índice no catálogo, e enumeradores são `int`, então conversões entre catálogos compilam, como em Go. Quando o jogo responde nulo, a função com ponteiro de saída devolve `false` e não escreve. Recusa do jogo é erro `action`, como nas outras linguagens.

Na chamada, a VM codifica os argumentos, cobra os nós da codificação, converte o resto pendente em um tick e chama `host.call`. O jogo usa o mesmo adaptador semântico de Java, C# e Go (`runtime/javascriptHost.ts`); não existe host específico de C. Os dados devolvidos viram blocos `host` somente leitura. Um coletor de alcance descarta os inalcançáveis quando passam de metade do orçamento de 262.144 bytes. [Memória](c-memory.md#dados-do-jogo)

## Biblioteca

| Cabeçalho  | Funções                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `stdio.h`  | `printf`, `sprintf`, `snprintf`, `puts`, `putchar`                                                                                   |
| `stdlib.h` | `malloc`, `calloc`, `realloc`, `free`, `abs`, `labs`, `llabs`, `atoi`, `qsort`                                                       |
| `string.h` | `strlen`, `strcmp`, `strncmp`, `strcpy`, `strncpy`, `strcat`, `strncat`, `strchr`, `strstr`, `memcpy`, `memmove`, `memset`, `memcmp` |
| `math.h`   | `sqrt`, `pow`, `fabs`, `floor`, `ceil`, `fmin`, `fmax`, `round`                                                                      |
| `ctype.h`  | `isdigit`, `isalpha`, `isalnum`, `isspace`, `isupper`, `islower`, `toupper`, `tolower`                                               |
| `assert.h` | `assert` (exige o conhecimento de exceções)                                                                                          |

`rand`, `srand`, `scanf`, `getchar`, `gets`, `fgets`, `fopen`, `fprintf`, `fputs`, `exit`, `abort`, `time`, `clock`, `system`, `bsearch`, `strtol`, `atof`, `strdup` e `offsetof` são recusados com o motivo. `qsort` é um merge sort estável de baixo para cima: o comparador do jogador roda na VM, recebe ponteiros para os dois elementos e paga o próprio corpo. `malloc` e família exigem o conhecimento de listas; `printf`, o de saída.

## Custos

`c-ast-1` segue o esquema de `go-ast-1`: uma unidade por instrução e uma por nó de expressão avaliado; quatro unidades fazem um tick. C acrescenta uma unidade por volta de laço (no teste da condição), então `for (;;) {}` também cede ao agendador. Funções da biblioteca cobram 1 unidade mais 1 por 8 bytes percorridos ou produzidos; cada linha enviada ao console cobra o resto pendente como um tick e mais 4 unidades. `qsort` cobra 1 unidade por comparação e 1 por 8 bytes em cada passada de mescla. A VM não lê `CONFIG.costs`.

| Cenário (200.000 ticks)  |      C |     Go |   Java | JavaScript |  Python |
| ------------------------ | -----: | -----: | -----: | ---------: | ------: |
| Laço de 20.000 iterações | 70.003 | 65.002 | 70.002 |     70.002 | 100.003 |
| 5.000 chamadas de função | 16.253 | 13.752 | 16.252 |     18.753 |  30.004 |
| `fib(16)` recursivo      |  7.983 | 11.574 |  7.983 |      9.579 |  20.755 |

[Benchmark](benchmarks/bench-14.5.json) · [Modelo de custos](language-cost-model.md#c-145)

## Limites

| Limite                           |                   Valor |
| -------------------------------- | ----------------------: |
| Frames                           |                      48 |
| Heap dinâmico                    |         1.048.576 bytes |
| Blocos vivos do `malloc`         |                  10.000 |
| Pilha                            |           262.144 bytes |
| Um objeto                        |         1.048.576 bytes |
| Dados do jogo retidos            |           262.144 bytes |
| Texto e saída pendente           | 2.000 × 4 = 8.000 bytes |
| Orçamento de uma expressão Watch |          2.000 unidades |

Recursão só roda com o conhecimento `recursion`. Limites, cancelamento e erros da API são `HostError` e encerram o script; o jogador não tem `setjmp` nem outro meio de capturá-los.

## Ferramentas

- **Depurador.** A sonda (`Runner.setProbe`) só é instalada com breakpoint, passo ou profiler ativos. A VM chama `before` a cada instrução e `enter`/`leave` em cada chamada de função do jogador. A pausa é um passo de 0 ticks antes da instrução.
- **Watch.** Aceita literais, identificadores, `-`/`!` unários, operadores binários, lógicos e parênteses. Não avalia chamadas, campos nem índices. Variáveis locais e globais aparecem na inspeção.
- **Profiler e estatísticas.** Chamadas do jogador, alocações, vazamentos (blocos do heap vivos) e bytes no heap.
- **Replay.** O registro guarda linguagem, `runtimeVersion` (`c-1`) e `costModel` (`c-ast-1`). Um registro com outra versão é recusado, como `runtime/c.test.ts` confere. `ENGINE_TAG` continua independente da linguagem.
- **Cancelamento.** `cancel()` remove a sonda, fecha o gerador e libera os frames. A saída pendente é enviada antes de um erro.

Laboratório, Academia, Juiz, Grimório, saves e guilda usam a interface compartilhada. Saves guardam a linguagem da campanha; scripts carregam parados.

[Subconjunto](c-subset.md) · [Memória](c-memory.md) · [Conformidade](c-conformance.md) · [Relatório](report-14.5.md)
