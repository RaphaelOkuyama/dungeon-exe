# Memória virtual do C

O C do Guardião não usa memória real. `packages/scripting/src/c/memory.ts` simula endereços com blocos de bytes e confere cada acesso. Todo comportamento indefinido detectado vira erro `runtime` em português, com linha e coluna, em vez de corromper o estado. [Subconjunto](c-subset.md#memória) · [Runtime](c-runtime.md)

## Blocos

Cada objeto ocupa um `Block` com `id`, tipo, tamanho e nome:

| Tipo      | Origem                                                  |
| --------- | ------------------------------------------------------- |
| `stack`   | variáveis locais e parâmetros; morrem ao sair do escopo |
| `global`  | variáveis globais e `static`; começam zeradas           |
| `heap`    | `malloc`, `calloc`, `realloc`                           |
| `literal` | literais de texto, somente leitura                      |
| `host`    | dados devolvidos pelo jogo, somente leitura             |
| `temp`    | valores temporários de structs (id 0)                   |

O bloco guarda os bytes (`Uint8Array` com `DataView` little-endian), um mapa de inicialização com um byte por byte e um mapa-sombra de ponteiros. Um bloco liberado fica com `alive = false` e não é reaproveitado.

## Ponteiros

Um ponteiro é o par `{bloco, deslocamento}` (`Ptr`), ou uma função. `NULL` não tem bloco nem função. A aritmética só pode ir de 0 até um além do fim do bloco. `==` e `!=` comparam bloco e deslocamento; `<`, `>` e subtração exigem o mesmo bloco.

Gravar um ponteiro grava os 8 bytes do pseudo-endereço e registra o `Ptr` no mapa-sombra daquele deslocamento. Ler um ponteiro devolve o `Ptr` da sombra. Se não há sombra e os 8 bytes não são zero, os bytes foram gravados como outro tipo e a leitura é erro. Gravar qualquer outro valor por cima apaga a sombra. `memcpy` e `memmove` copiam bytes, mapa de inicialização e sombra juntos.

O pseudo-endereço de `%p` e das conversões para inteiro é `0x10000000 + id × 0x200000 + deslocamento` para dados e `0x400000 + n × 16` para funções. Inteiro diferente de 0 não vira ponteiro.

## Inicialização

Globais, `calloc` e inicializadores com chaves marcam os bytes como inicializados. `malloc` e locais sem inicializador não. Ler um byte não marcado é erro; `memcmp` e as funções de texto também conferem os bytes que percorrem.

## Erros detectados

Mensagens exatas de `memory.ts` e `vm.ts` (os trechos entre `${}` são preenchidos na execução):

| Situação                     | Mensagem                                                                                                                                             |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NULL`                       | `Desreferência de ponteiro NULL (leitura)` ou `(escrita)`                                                                                            |
| Ponteiro de função como dado | `Ponteiro de função usado como dado.`                                                                                                                |
| Uso após `free`              | `Uso de memória já liberada com free() (bloco de N bytes do …).`                                                                                     |
| Ponteiro pendente            | `Ponteiro pendente: ${nome} já saiu de escopo (a função ou o bloco terminou).`                                                                       |
| Fora dos limites             | `Acesso fora dos limites: leitura de ${n} byte(s) no deslocamento ${o} (…, ${tamanho} bytes).`                                                       |
| Literal                      | `Escrita em literal de texto: copie para um array char antes de alterar.`                                                                            |
| Dado do jogo                 | `Os dados devolvidos pelo jogo são somente leitura.`                                                                                                 |
| `const`                      | `Escrita em objeto const (${nome}).`                                                                                                                 |
| Heap não inicializado        | `Leitura de memória não inicializada (valor; …): o malloc não zera os bytes.`                                                                        |
| Local não inicializado       | `Leitura de valor sem valor inicial (${nome}, deslocamento ${o}).` e `Variável ${nome} usada sem valor inicial.`                                     |
| Tipo trocado                 | `Estes bytes não guardam um ponteiro válido (foram gravados como outro tipo).`                                                                       |
| `free` duplo                 | `free() duplo: … já foi liberado.`                                                                                                                   |
| `free` no meio               | `free() recebeu um ponteiro para o meio do bloco (deslocamento ${o}); passe o ponteiro devolvido pelo malloc.`                                       |
| `free` fora do heap          | `free() só libera memória do malloc; este ponteiro aponta para …`                                                                                    |
| `free` de função             | `free() recebeu um ponteiro de função.`                                                                                                              |
| Aritmética fora do bloco     | `Aritmética de ponteiro saiu do bloco: deslocamento ${o} (…; vale de 0 até um além do fim).`                                                         |
| Aritmética com `NULL`        | `Aritmética com ponteiro NULL.`                                                                                                                      |
| Blocos diferentes            | `Comparação < > entre ponteiros de blocos diferentes (só vale dentro do mesmo array ou bloco).` e `Subtração entre ponteiros de blocos diferentes.`  |
| Inteiro para ponteiro        | `Inteiro diferente de 0 não vira ponteiro na memória virtual do jogo.`                                                                               |
| `memcpy` sobreposto          | `memcpy com regiões sobrepostas; use memmove.`                                                                                                       |
| Texto sem fim                | `${função}: texto sem terminador \0 (${nome}).`                                                                                                      |
| Estouro com sinal            | `Estouro de ${tipo}: ${x} ${op} ${y} = ${r} não cabe (comportamento indefinido em C).`                                                               |
| Divisão                      | `Divisão inteira por zero.` e `Resto de divisão por zero.`                                                                                           |
| Deslocamento                 | `Deslocamento negativo (${n}).`, `Deslocamento de ${n} bits em ${tipo}, que tem ${bits} bits.` e `Deslocamento à esquerda de valor negativo (${x}).` |
| Ponto flutuante para inteiro | `O valor ${v} não cabe em ${tipo} (conversão de ponto flutuante fora da faixa).`                                                                     |
| Chamada por `NULL`           | `Chamada por ponteiro de função NULL.`                                                                                                               |
| Retorno ausente              | `${função} terminou sem return, mas o valor foi usado.`                                                                                              |

Aritmética sem sinal dá a volta, como em C. O Mentor lê essas mensagens reais da VM.

## Alocação e determinismo

- Os ids dos blocos são sequenciais por execução (`nextId`). O mesmo programa produz os mesmos ids, endereços e saída de `%p` em qualquer lote, replay ou Laboratório (`runtime/c.test.ts`, "mantém ponteiros e heap reprodutíveis entre execuções").
- `free` só aceita o ponteiro devolvido pelo `malloc`, vivo e no deslocamento 0. O bloco morto continua existindo para que um uso posterior seja detectado.
- Ao sair de um escopo, os blocos `stack` do escopo morrem. Um ponteiro guardado para eles vira pendente.
- Vazamentos não são erro. `stats.leaks` conta os blocos do heap ainda vivos, e `stats.heapBytes` os bytes.

## Dados do jogo

Textos, arrays e `Value` devolvidos pelo jogo são blocos `host` somente leitura, contados com 16 bytes extras cada. Quando passam de metade de 262.144 bytes, um coletor de marcação percorre as raízes (pilha, globais, heap), as variáveis dos frames e os valores em uso pela expressão corrente, seguindo os mapas-sombra. Só descarta os blocos `host` inalcançáveis, então nunca cria ponteiro pendente. Se o limite estoura mesmo depois da coleta, o script para com `Dados do jogo retidos demais (libere referências antigas).`

## Limites

| Limite                   |           Valor | Mensagem                                                     |
| ------------------------ | --------------: | ------------------------------------------------------------ |
| Heap                     | 1.048.576 bytes | `Orçamento de memória dinâmica excedido.`                    |
| Blocos vivos do `malloc` |          10.000 | `Alocações vivas demais (limite de blocos do malloc).`       |
| Pilha                    |   262.144 bytes | `Pilha C esgotada.`                                          |
| Um objeto                | 1.048.576 bytes | `Objeto C de ${n} bytes passa do limite de 1048576.`         |
| Dados do jogo            |   262.144 bytes | `Dados do jogo retidos demais (libere referências antigas).` |

Esses limites são `HostError`: param o script e não são capturáveis. Uma alocação acima do orçamento é interrompida antes de qualquer efeito no mundo (`runtime/c.test.ts`).

[Subconjunto](c-subset.md) · [Runtime](c-runtime.md) · [Relatório](report-14.5.md)
