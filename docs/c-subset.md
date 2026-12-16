# Subconjunto C da 14.5

Referência: **C11** (ISO/IEC 9899:2011), modelo de dados **LP64**. O runtime do jogo é próprio (`c-1`, custos `c-ast-1`) e roda o Guardião. Código C válido que o perfil não implementa é recusado antes da primeira ação com diagnóstico `unsupported`. Código inválido recebe `syntax`, com linha e coluna, em português. Todo comportamento indefinido que a VM consegue detectar vira erro de execução controlado (`runtime`), nunca um resultado arbitrário.

A memória do programa é virtual e pertence à VM: nenhum ponteiro do jogador aponta para memória do navegador ou do motor.

## Programa

- `int main(void)` ou `int main()` é obrigatório. Chegar ao fim de `main` equivale a `return 0;`. `argc`/`argv` estão fora do perfil.
- `dungeon.h` é **implícito**: a API do jogo, os tipos `IntArray`, `Value` etc., `bool`/`true`/`false` (`<stdbool.h>`) e `NULL`/`size_t` (`<stddef.h>`) estão sempre disponíveis, como nas outras linguagens, que não precisam de import para a API. `#include "dungeon.h"` é aceito e não muda nada.
- As funções da biblioteca padrão exigem o cabeçalho, como no compilador: `printf` sem `#include <stdio.h>` é erro `syntax`.

## Pré-processador

| Diretiva                                                        | Situação                                                                                                                                             |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `#include <h>`                                                  | `stdio.h`, `stdlib.h`, `string.h`, `stdbool.h`, `stdint.h`, `stddef.h`, `limits.h`, `math.h`, `ctype.h`, `assert.h`. Outro cabeçalho: `unsupported`. |
| `#include "dungeon.h"`                                          | Aceito (já implícito).                                                                                                                               |
| `#define NOME texto`                                            | Macro de objeto, expandida por token a partir da linha seguinte. Redefinir com texto diferente é erro. `#undef NOME` remove.                         |
| `#define F(x) ...`, `#if`, `#ifdef`, `#ifndef`, `#pragma`, `##` | `unsupported`. Use `static const`, `enum` ou funções.                                                                                                |

## Tipos e modelo de dados (LP64)

| Tipo                                | Tamanho | Faixa / representação                                               |
| ----------------------------------- | ------: | ------------------------------------------------------------------- |
| `char`, `signed char`               |       1 | −128…127 (`char` tem sinal, como no gcc x86-64)                     |
| `unsigned char`                     |       1 | 0…255                                                               |
| `short`, `unsigned short`           |       2 | −32 768…32 767 / 0…65 535                                           |
| `int`, `unsigned int`, `enum`       |       4 | −2³¹…2³¹−1 / 0…2³²−1                                                |
| `long`, `long long`, (e `unsigned`) |       8 | −2⁶³…2⁶³−1 / 0…2⁶⁴−1                                                |
| `size_t` (`unsigned long`)          |       8 | `ptrdiff_t` = `long`                                                |
| `_Bool` / `bool`                    |       1 | 0 ou 1; converter qualquer escalar diferente de zero dá 1           |
| `float`                             |       4 | IEEE 754 binário32 (arredondado com `Math.fround` em cada operação) |
| `double`                            |       8 | IEEE 754 binário64                                                  |
| ponteiros (dados e função)          |       8 | par (bloco, deslocamento); ver [Memória](#memória)                  |

- `int8_t`…`int64_t`, `uint8_t`…`uint64_t` (`<stdint.h>`) são apelidos desses tipos. Alinhamento natural (igual ao tamanho); structs recebem preenchimento como no gcc e `sizeof` é coerente com o leiaute. Bytes em ordem little-endian.
- `long double`, `_Complex`, campos de bits, `_Atomic`, `_Thread_local`, `_Alignas`, `_Generic`, `volatile`, `restrict`, `register`, `inline`, `auto` e VLAs: `unsupported`.
- `const` é verificado: atribuir a objeto `const` é erro de compilação; descartar `const` de um ponteiro sem cast também.

### Conversões

- **Promoções inteiras** e **conversões aritméticas usuais** exatamente como C11 6.3.1: `char`, `short`, `_Bool` e enum viram `int`; entre `long` e `unsigned int` vence `long`; entre `long long` e `unsigned long` vence `unsigned long long`; `int` com `unsigned` vira `unsigned`.
- Sem sinal: aritmética módulo 2ᴺ (`UINT_MAX + 1u == 0`, `-1u == 4294967295`).
- Conversão para inteiro com sinal mais estreito (definida pela implementação em C11): **truncamento em complemento de dois** (`(signed char)200 == -56`, `(int)4294967295u == -1`), como o gcc.
- `>>` de valor negativo com sinal (definido pela implementação): deslocamento aritmético.
- Ponto flutuante → inteiro trunca em direção a zero; valor fora da faixa do destino ou NaN é erro de execução. Conversões implícitas estreitas são permitidas, como em C.
- Ponteiro ↔ inteiro: só a constante `0` vira ponteiro nulo. Converter ponteiro para inteiro dá o pseudo-endereço determinístico de `%p`; inteiro diferente de 0 → ponteiro é `unsupported`.

### Comportamento indefinido detectado (erro `runtime`, em português)

1. Estouro em aritmética com sinal (`+ - * ++ -- unário -`, `<<` que não cabe), incluindo `INT_MIN / -1` e `INT_MIN % -1`.
2. Divisão ou resto por zero (inteiros).
3. Deslocamento negativo ou maior ou igual à largura do tipo promovido; `<<` de valor negativo.
4. Ponto flutuante → inteiro fora da faixa (ou NaN).
5. Desreferência de `NULL` (leitura, escrita, `->`, índice, chamada por ponteiro de função nulo).
6. Leitura ou escrita fora do bloco (`deslocamento + tamanho > tamanho do bloco`, ou deslocamento negativo).
7. Aritmética de ponteiro que sai de `[0, tamanho]` do bloco (um além do fim é permitido, mas não pode ser desreferenciado).
8. Comparação relacional (`< <= > >=`) ou subtração entre ponteiros de blocos diferentes.
9. Uso após `free` (uso de bloco liberado).
10. Ponteiro pendente para variável local cujo bloco ou função terminou.
11. `free` duplo, `free` de ponteiro que não veio de `malloc`/`calloc`/`realloc`, ou de ponteiro interior.
12. Escrita em literal de string ou em dados do jogo (somente leitura).
13. Leitura de bytes não inicializados (variável local sem inicializador, memória de `malloc`/`realloc` além do conteúdo antigo). Copiar structs com campos indeterminados (`=`, `memcpy`) é permitido; só a leitura escalar falha.
14. Bytes que não formam um ponteiro lidos como ponteiro (ex.: `int` gravado e relido como `int *`).
15. Chamada por ponteiro de função com tipo incompatível; função sem `return` cujo valor é usado.
16. `memcpy`/`strcpy`/`strcat` com regiões sobrepostas; funções de `string.h` sem terminador `\0` dentro do bloco.
17. `qsort` com tamanho de elemento 0 ou região fora do bloco; `abs(INT_MIN)`.
18. Asserção falsa (`assert`), com o texto da expressão.

Limites (não capturáveis; C não tem exceções): ver [Limites](#limites).

## Memória

- Cada objeto é um **bloco** `{id, bytes, mapa de inicialização, tipo: stack | global | heap | literal | host, vivo, somente leitura}`. Ids são monotônicos e nunca reutilizados.
- Um ponteiro é `(bloco, deslocamento)` ou `NULL`. Ponteiros gravados na memória ficam numa **sombra** por bloco (deslocamento → ponteiro). Ler como ponteiro bytes sem sombra só é válido se forem todos zero (`NULL`, ex.: `calloc`). Gravar dados não ponteiro por cima apaga a sombra.
- Variáveis locais escalares cujo endereço nunca é tomado vivem fora da memória (mesmo comportamento, mais rápido). As demais viram blocos `stack`, que morrem no fim do bloco `{}` ou da função.
- `malloc(n)` dá bloco novo com bytes não inicializados; `malloc(0)` dá bloco único de tamanho 0 (não nulo). `calloc` zera. `realloc(p, n)` copia para um bloco novo e libera o antigo; `realloc(NULL, n) == malloc(n)`; `realloc(p, 0)` libera e devolve `NULL`. `free(NULL)` não faz nada. Vazamentos no fim do programa não são erro; o total fica em `stats.leaks`.
- `%p` imprime um pseudo-endereço determinístico: `0x10000000 + id·0x200000 + deslocamento`, em hexadecimal.

## Limites

| Limite (`C_LIMITS`) |                 Valor | Erro                                    |
| ------------------- | --------------------: | --------------------------------------- |
| `frames`            |                    48 | Limite de profundidade C excedido.      |
| `heap`              | 1 048 576 bytes vivos | Orçamento de memória dinâmica excedido. |
| `allocations`       |   10 000 blocos vivos | Alocações vivas demais.                 |
| `stack`             |   262 144 bytes vivos | Pilha C esgotada.                       |
| `object`            |       1 048 576 bytes | Objeto grande demais.                   |
| `hostData`          |   262 144 bytes vivos | Dados do jogo retidos demais.           |
| `text`              |      2 000 caracteres | Texto C excede o limite.                |
| fonte               |     20 000 caracteres | (diagnóstico `limit`)                   |

Recursão também respeita `host.recursion()` (conhecimento de recursão).

## Disponível

| Área        | Recursos                                                                                                                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Declarações | Escopo de bloco, `typedef`, `const`, `static` local e global, globais (inicializadas com zero), protótipos, inicializadores com chaves (aninhados, parciais, elisão de chaves, designadores `.campo` e `[i]`), `char s[] = "..."`, tamanho de array deduzido. |
| Tipos       | `struct`, `union`, `enum` (valores explícitos), arrays multidimensionais, ponteiros (incluindo `**`, ponteiro para struct com `->`, `void *`), ponteiros de função (`int (*f)(int)`, comparadores de `qsort`).                                                |
| Expressões  | Todos os operadores de C11 exceto `_Generic`/`_Alignof`: aritméticos, bit a bit, lógicos com curto-circuito, comparação, atribuição composta, `++`/`--` prefixo e sufixo, ternário, vírgula, casts, `sizeof` de tipo e expressão, `&`, `*`, `[]`, `.`, `->`.  |
| Controle    | `if`/`else`, `while`, `do`/`while`, `for` (com declaração), `switch`/`case`/`default` com fallthrough (rótulos diretamente no bloco do `switch`), `break`, `continue`, `return`, recursão.                                                                    |
| Biblioteca  | Ver [Biblioteca](#biblioteca).                                                                                                                                                                                                                                |

## Fora do perfil (`unsupported`)

| Recurso                                                                 | Motivo ou alternativa                                  |
| ----------------------------------------------------------------------- | ------------------------------------------------------ |
| `goto` e rótulos                                                        | Use laços com `break`/`continue`.                      |
| Funções variádicas do jogador (`...`), definições K&R                   | Use arrays ou `Value`.                                 |
| Literais compostos `(T){...}`, `_Generic`, `_Static_assert`, `offsetof` | Declare uma variável.                                  |
| `extern`, VLAs, campos de bits, `long double`, `volatile`, `inline`     | Fora do escopo da 14.5.                                |
| `scanf`, `fprintf`, `FILE`, `getchar`, `exit`/`abort`, `time`, `errno`  | Sem entrada, arquivos ou relógio: o jogo é offline.    |
| `rand`/`srand`                                                          | Aleatoriedade fora do motor é proibida (determinismo). |
| Cabeçalhos fora da lista, macros com parâmetros, compilação condicional | Use `static const`, `enum` ou funções.                 |

## Biblioteca

Implementada em TypeScript, pura e determinística. Toda chamada consome orçamento (ver [Custos](#custos)).

- `<stdio.h>`: `printf`, `sprintf`, `snprintf`, `puts`, `putchar`. Conversões `d i u o x X c s p f F e E g G %`, flags `- + espaço # 0`, largura e precisão (inclusive `*`), modificadores `hh h l ll z t`. Argumentos variádicos passam pelas promoções padrão; tipo incompatível com a conversão é erro. A saída vai para o console do jogo uma linha completa por vez.
- `<stdlib.h>`: `malloc`, `calloc`, `realloc`, `free`, `abs`, `labs`, `llabs`, `atoi`, `qsort` (ordenação por intercalação, estável e determinística; o comparador do jogador roda na VM e paga seu custo).
- `<string.h>`: `strlen`, `strcmp`, `strncmp`, `strcpy`, `strncpy`, `strcat`, `strncat`, `strchr`, `strstr`, `memcpy`, `memmove`, `memset`, `memcmp`.
- `<math.h>`: `sqrt`, `pow`, `fabs`, `floor`, `ceil`, `fmin`, `fmax`, `round`.
- `<ctype.h>`: `isdigit`, `isalpha`, `isalnum`, `isspace`, `isupper`, `islower`, `toupper`, `tolower`.
- `<assert.h>`: `assert(expr)`.
- `<limits.h>`: `CHAR_BIT`, `SCHAR_MIN/MAX`, `CHAR_MIN/MAX`, `UCHAR_MAX`, `SHRT_MIN/MAX`, `USHRT_MAX`, `INT_MIN/MAX`, `UINT_MAX`, `LONG_MIN/MAX`, `ULONG_MAX`, `LLONG_MIN/MAX`, `ULLONG_MAX`.
- `<stdint.h>`: tipos de largura fixa, `INT8_MIN`…`UINT64_MAX`, `SIZE_MAX`. `<stddef.h>`: `size_t`, `ptrdiff_t`, `NULL`. `<stdbool.h>`: `bool`, `true`, `false`.

## API do jogo

Os nomes são os mesmos do Python e do Java (`attack();`, `get_position()`). As assinaturas vêm da tabela compartilhada (`javaSignatures.ts`) e são traduzidas por `cApiType`/`cPrototype`.

### Tipos

| Java                                            | C                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| `int` / `long` / `double`                       | `int` / `long` / `double`                                                            |
| `boolean`                                       | `bool`                                                                               |
| `String`                                        | `const char *` (resultado: bloco somente leitura do jogo; `NULL` quando ausente)     |
| `void`                                          | `void`                                                                               |
| enum `E` (ex.: `Resource`)                      | `enum` `E` (ex.: `Resource`); `DungeonObject` para o catálogo `Object`               |
| `Integer`/`Long`/`Double`/`Boolean` (resultado) | `bool f(args..., T *out)`: devolve `false` e não escreve quando o jogo responde nulo |
| enum anulável (resultado)                       | idem: `bool get_trap_state(int id, TrapState *out)`                                  |
| `Integer` (parâmetro)                           | `const int *` (`NULL` = nulo)                                                        |
| `int[]` / `long[]` / `String[]`                 | `IntArray` / `LongArray` / `StringArray`                                             |
| `int[][]` / `int[][][]`                         | `IntGrid` / `IntGrid3`                                                               |
| `E[]` (enum)                                    | `EArray` (ex.: `ArtifactArray`, `ComponentArray`)                                    |
| `Object` / `Object[]` / `Object[][]`            | `Value` / `ValueArray` / `ValueGrid`                                                 |
| `Map<K,V>`                                      | `ValueMap`                                                                           |

Funções com argumentos opcionais na tabela aceitam cada aridade listada (`attack()` e `attack(id)`), como em Go; é a única exceção à regra de C. Sobrecargas de tipo (`travel_from_base(int, Dungeon)` e `(int, Encounter)`) são escolhidas pelo tipo enum do argumento.

### Enumeradores

Tipo `E` = nome do catálogo; enumeradores `PREFIXO_MEMBRO` em maiúsculas com `_` (C idiomático e sem colisões, pois cada catálogo tem prefixo próprio): `Resource` → `RESOURCE_GOLD`, `Enemy.CrystalElemental` → `ENEMY_CRYSTAL_ELEMENTAL`, `Object.Door` → `OBJECT_DOOR` (tipo `DungeonObject`). O valor de cada enumerador é o índice no catálogo. A exceção são as quatro direções, `NORTH`, `EAST`, `SOUTH`, `WEST` (tipo `Direction`), liberadas pelo mesmo conhecimento das constantes do Python.

### `dungeon.h` (implícito)

```c
typedef struct { int len; const int *items; } IntArray;
typedef struct { int len; const long *items; } LongArray;
typedef struct { int len; const char *const *items; } StringArray;
typedef struct { int len; const IntArray *items; } IntGrid;
typedef struct { int len; const IntGrid *items; } IntGrid3;
typedef struct Value Value;
typedef struct { int len; const Value *items; } ValueArray;
typedef struct { int len; const ValueArray *items; } ValueGrid;
typedef struct { int len; const Value *keys; const Value *values; } ValueMap;
typedef enum { VALUE_NULL, VALUE_BOOL, VALUE_INT, VALUE_DOUBLE, VALUE_STRING,
               VALUE_ENUM, VALUE_LIST, VALUE_MAP } ValueKind;
struct Value {
  ValueKind kind;
  bool b;           /* VALUE_BOOL */
  long i;           /* VALUE_INT; VALUE_ENUM: valor do enumerador */
  double d;         /* VALUE_DOUBLE */
  const char *s;    /* VALUE_STRING */
  const char *type; /* VALUE_ENUM: nome do catálogo, ex. "Resource" */
  ValueArray list;  /* VALUE_LIST (listas, tuplas, conjuntos e coordenadas) */
  ValueMap map;     /* VALUE_MAP */
};
Value value_null(void);
Value value_bool(bool b);
Value value_int(long i);
Value value_double(double d);
Value value_str(const char *s);
Value value_enum(const char *type, int index);
Value value_list(const Value *items, int len);
Value value_map(const Value *keys, const Value *values, int len);
```

Os dados devolvidos pelo jogo (textos, arrays, `Value`) são blocos `host` somente leitura. Valem enquanto algum ponteiro do programa os alcança; o coletor do runtime só descarta dados inalcançáveis, então nunca há ponteiro pendente para eles. Escrever neles é erro.

### Exemplos de protótipos

```c
void attack(void);                       /* e attack(int target) */
void move(Direction d);
IntArray get_position(void);
IntArray get_allies(void);
bool get_ally_health(int id, int *out);
long get_resource(Resource r);
bool shared_set(const char *key, Value value);
ValueArray receive_message(void);        /* [id, carga útil] */
```

## Custos

`c-ast-1` segue `go-ast-1`: cada instrução executada, cada volta de laço (antes do teste) e cada nó de expressão avaliado contam 1 unidade; conversões implícitas inseridas pelo verificador não contam. Quatro unidades avançam um tick computacional; o resto pendente é cobrado antes de cada chamada da API. Funções da biblioteca cobram 1 unidade mais o trabalho: `strlen`, `strcmp`, `memcpy`, `memset` etc. cobram 1 unidade por 8 bytes percorridos; `printf` cobra 1 unidade por 8 caracteres produzidos e 4 por linha enviada ao console; `qsort` cobra 1 por comparação além do custo do comparador. Assim C não fica mais barato que as outras linguagens.

[Relatório da 14.4](report-14.4.md) · [Modelo de custos](language-cost-model.md)
