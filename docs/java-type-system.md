# Sistema de tipos Java

`compiler.ts` percorre a unidade inteira antes da execução e produz um `JavaModel`: tipo de cada expressão, variável ligada a cada nome, assinatura escolhida em cada chamada, constantes dobradas e tabela de despacho. `execution.ts` usa esse modelo e não volta a resolver nomes. Um erro estático impede qualquer ação de jogo (`java.test.ts`, "erro de tipo na última linha impede a primeira ação").

## Tipos

| Família                 | Tipos                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Primitivos              | `boolean byte short char int long float double`                                                                           |
| Referência da linguagem | `Object String Number`, invólucros, arrays, `StringBuilder`                                                               |
| Coleções                | `Iterable Collection List ArrayList Set HashSet Queue Deque ArrayDeque PriorityQueue Map HashMap LinkedHashMap Map.Entry` |
| Contratos               | `Comparable Comparator`                                                                                                   |
| Exceções                | `Throwable`, `Exception`, `RuntimeException` e as 13 derivadas que a biblioteca lança                                     |
| Domínio do jogo         | um tipo por catálogo: `Direction`, `Enemy`, `Dungeon`, `Recipe`, `Artifact`...                                            |
| Jogador                 | classes e interfaces de topo, parâmetros de tipo com um limite                                                            |

As constantes de domínio são valores nominais: `Direction d = Enemy.Slime;` é erro de tipo. O catálogo `Object` do jogo (porta, baú, saída) chama-se `DungeonObject` em Java, porque `Object` é a raiz da linguagem.

## Números

`long` é um `bigint` ajustado a 64 bits; `int`, `short`, `byte` e `char` são ajustados às suas larguras em cada operação; `float` passa por `Math.fround`. Estão cobertos: promoção numérica, estouro silencioso, divisão inteira com truncamento, resto com o sinal do dividendo, deslocamento mascarado, `>>>`, estreitamento implícito de constantes, cast que satura de ponto flutuante para inteiro e conversão implícita das atribuições compostas. `1 / 0` lança `ArithmeticException`; `1.0 / 0` é `Infinity`.

## Referências

- Passagem sempre por valor: o método recebe a referência e não altera a variável de quem chamou.
- `==` compara identidade; `equals` compara conteúdo conforme a classe. Constantes de texto são internadas; textos construídos em execução não são. `Integer.valueOf` reaproveita −128 a 127.
- `null` em desempacotamento, acesso ou chamada lança `NullPointerException`.
- Arrays são covariantes e conferem o tipo na escrita (`ArrayStoreException`). Genéricos são invariantes e apagados na execução.

## Sobrecarga e despacho

A resolução segue as três fases da linguagem: sem boxing, com boxing e com varargs. Em cada fase, vence a assinatura mais específica; um empate é erro de compilação. Métodos de instância usam a classe concreta; métodos estáticos e campos usam o tipo declarado. Sobrescrita confere retorno covariante, acesso e `final`. Classe concreta com método abstrato pendente é recusada.

## Genéricos

Há classes, interfaces e métodos genéricos, inferência pelos argumentos, operador diamante com tipo esperado, e limites simples (`T extends Comparable<T>`). Um cast não verificável é aceito quando todos os argumentos são `Object`, como `(List<Object>) valor`: a classe da coleção é conferida no cast e o tipo de cada item, na leitura. `new ArrayList<>(outra)` sem tipo esperado, curingas, tipos brutos e limites múltiplos ficam fora do perfil, com diagnóstico próprio.

## Fluxo

Atribuição definitiva de locais e campos `final`, código inalcançável, retorno ausente, `break`/`continue` fora de laço, `case` repetido, captura de local não efetivamente final e exceção já capturada por um `catch` anterior são erros de compilação, como no `javac`.

## Entrada e saída da API

`javaSignatures.ts` declara uma ou mais assinaturas para cada uma das 339 operações. Os argumentos são conferidos pelo compilador; as respostas do host são convertidas para o tipo declarado em cópias novas. Um sensor que pode não ter resposta devolve o invólucro (`Integer`, `Long`, `Boolean`), nunca o primitivo.

Parte das chamadas inválidas que Python e JavaScript só recusam ao executar é recusada aqui na compilação, como `get_resource(7)` ou `move(4)`. Nenhum efeito é aplicado em nenhum dos casos; `operationMatrix.test.ts` lista essas chamadas em `STATICALLY_REJECTED`.
