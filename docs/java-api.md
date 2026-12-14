# API do Dungeon.exe em Java

- `import static dungeon.Game.*;` expõe as 339 operações e os catálogos. Também é possível importar por nome ou escrever `Game.attack()`.
- Nomes iguais aos das outras linguagens (`get_position()`). Manter o nome dispensa uma segunda documentação e deixa o grimório comparável entre classes.
- A fonte dos tipos é `apps/game/src/runtime/javaSignatures.ts`. `javaSignatures.test.ts` confere que cada operação do registro e cada aridade autorizada têm assinatura.
- O despacho é o mesmo `host.invoke` usado por Python e JavaScript. Desbloqueio, percepção, permissão e custo continuam no host.

## Retornos

| Situação                                | Java                                | Exemplo                                       |
| --------------------------------------- | ----------------------------------- | --------------------------------------------- |
| Ação sem resposta                       | `void`                              | `attack();`                                   |
| Ação que pode não caber no estado atual | `boolean`                           | `boolean ok = enter_dungeon(Dungeon.Crypt);`  |
| Sensor sempre disponível                | primitivo                           | `int n = get_width();`                        |
| Sensor que pode não ter resposta        | invólucro ou referência, com `null` | `Integer vida = get_ally_health(2);`          |
| Quantidade que pode passar de 32 bits   | `long`                              | `long moedas = get_resource(Resource.Coins);` |
| Sequência homogênea                     | array tipado                        | `int[] p = get_position();`                   |
| Registro com campos de tipos diferentes | `Object[]`, com cast por campo      | `Object[] t = claim_task("lote");`            |
| Constante de catálogo                   | tipo nominal                        | `Enemy e = get_enemy_type();`                 |

Mensagens, memória compartilhada e cargas de tarefa têm tipo `Object`. Números inteiros chegam como `Integer` quando cabem em `int` e como `Long` caso contrário; frações chegam como `Double`. Um array ou uma lista enviados voltam como `List<Object>`, e um `Map`, como `Map<Object, Object>` (`java.test.ts`).

## Entrada

Argumentos opcionais do motor viram sobrecargas. A fronteira aceita `null`, `boolean`, números finitos, `String`, constantes do jogo, arrays e coleções. Objetos do jogador, lambdas, ciclos, `NaN` e `Infinity` são recusados. As entradas viram cópias: alterar o array depois da chamada não altera o que foi enviado.

## Três estados de cobertura

| Estado                                            | Quantidade  | Prova                                                                               |
| ------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------- |
| Registradas no catálogo, com assinatura           | 339         | `javaSignatures.test.ts`                                                            |
| Alcançáveis: o programa compila e o host responde | 339         | `java.test.ts`: cada operação é chamada com argumentos do tipo declarado            |
| Comparadas em efeito com Python e JavaScript      | 12 famílias | `operationMatrix.test.ts`: chamadas, argumentos, respostas, erros e estado do mundo |

Alcançável não significa testada em todos os seus estados. Na segunda linha, muitas respostas são recusas legítimas do host por falta de contexto (fora de masmorra, sem receita). O uso com efeito vem da matriz, dos 50 contratos, dos minijogos, dos chefes, do Gênesis e da jornada.

## Laboratório e testes

`static void test_*()` sem parâmetros é descoberto como teste. `assert_true`, `assert_false`, `assert_equal` e as demais funções de laboratório compilam na campanha e falham ao serem chamadas nela, como nas outras linguagens. Nos contratos, o juiz chama o método estático com retorno e parâmetros compatíveis.
