# Subconjunto Java da 14.2

## Referência

- Edição: Java SE 21, uma única unidade de compilação, sem recursos de prévia.
- Frontend próprio em `packages/scripting/src/java/` (`lexer.ts`, `parser.ts`, `compiler.ts`). Nenhuma dependência nova.
- Oráculo: JDK 21.0.13 (`javac --release 21` e `java`), só em teste (`apps/game/src/runtime/java.diff.test.ts`). O jogo não usa JVM.
- Nada é traduzido para Python ou JavaScript. O programa é uma árvore tipada, percorrida por um gerador.

## Quatro camadas

1. **Sintaxe.** Um erro léxico ou gramatical vira `kind: 'syntax'` com linha e coluna.
2. **Perfil.** Uma construção válida em Java que o jogo não implementa é recusada com `kind: 'unsupported'`, sempre antes da execução.
3. **Tipos e fluxo.** Nomes, tipos, sobrecarga, atribuição definitiva, alcance, retorno e acesso são verificados por inteiro antes da primeira ação. Ver [java-type-system.md](java-type-system.md).
4. **Conhecimento.** Cada construção e função exige a tecnologia correspondente (`kind: 'locked'`).

## Forma do programa

```java
import static dungeon.Game.*;

public class Main {
    public static void main(String[] args) {
        attack();
    }
}
```

`Main` e `main(String[])` são obrigatórios. Outras classes e interfaces de topo podem ficar no mesmo arquivo. `import java.util.*;` (ou por nome) é necessário para as coleções. A estrutura mínima e `class` não exigem conhecimento; variáveis, métodos, parâmetros e laços exigem.

## Construções

| Construção                                                                                            | Conhecimento             |
| ----------------------------------------------------------------------------------------------------- | ------------------------ |
| Chamadas, literais (decimal, hexadecimal, binário, octal, `_`, `char`, `String`), blocos              | nenhum                   |
| Variáveis locais, campos, `final`, `var`, atribuição simples e composta                               | `variables`              |
| `+ - * / %`, `++`/`--`, bit a bit, deslocamentos `<< >> >>>`, conversões numéricas                    | `math`                   |
| `== != < <= > >=`, `instanceof`                                                                       | `compare`                |
| `&& \|\| !`, curto-circuito                                                                           | `bool`                   |
| `if`/`else`, ternário, `switch` de instrução com queda ou com `->`                                    | `if`, `else`             |
| `while`, `do`...`while`                                                                               | `while`                  |
| `for` de contagem e `for (T x : xs)`                                                                  | `for`                    |
| `break`, `continue`                                                                                   | `flow`                   |
| Métodos estáticos e de instância, sobrecarga, varargs, métodos genéricos                              | `def`, `params`          |
| `return`                                                                                              | `return`                 |
| Recursão até 48 quadros                                                                               | `recursion`              |
| Arrays, inicializadores, arrays de arrays; `List`, `Queue`, `Deque`, `PriorityQueue`                  | `lists` ou `tuples`      |
| `Map`, `HashMap`, `LinkedHashMap`                                                                     | `dicts`                  |
| `Set`, `HashSet`                                                                                      | `sets`                   |
| `throw`, `try`/`catch`/`finally`, `catch` múltiplo, exceções próprias derivadas de `RuntimeException` | competência `exceptions` |

Também funcionam: classes, campos, construtores, `this(...)`, `super(...)`, `super.metodo()`, `static`, `private`/`protected`/`public`/pacote, `abstract`, `final`, herança simples, interfaces, polimorfismo, genéricos com um limite, métodos `static` em interface, boxing, `Comparable`, `Comparator` e lambdas para `Comparator` ou para uma interface funcional do jogador.

## Fora do perfil

| Recurso                                                                                                    | Alternativa no jogo                              |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `enum`, `record`, `sealed`, anotações, tipos aninhados, locais e anônimos, blocos inicializadores          | classe de topo com campos `static final`         |
| `package`, módulos, mais de um arquivo                                                                     | uma unidade por script                           |
| `switch` como expressão, `yield`, padrões em `instanceof`                                                  | `switch` de instrução e cast                     |
| Referências de método (`::`), `Runnable`, `Function` e demais interfaces de `java.util.function`           | interface própria e lambda                       |
| Curingas (`? extends T`), tipos brutos (`List` sem argumentos), limites múltiplos, arrays de tipo genérico | parâmetro de tipo próprio; `List<Object>`        |
| Métodos `default` ou campos em interface                                                                   | classe abstrata                                  |
| Exceções verificadas, `throws`, `try` com recursos, `assert`                                               | `RuntimeException`; `assert_true` no Laboratório |
| Rótulos, blocos de texto, `static final` sem inicializador                                                 | método com `return`; concatenação; inicializador |
| `Collections.*`, streams, `Iterator` explícito, `forEach`, `String.format`                                 | laços e `Arrays`/`List.sort`                     |
| Reflexão, `Class`, `ClassLoader`, `System.exit`, `getenv`, `getProperty`                                   | indisponível                                     |
| `java.io`, `java.nio`, `java.net`, processos, threads, `synchronized`, `native`                            | indisponível; coordenação pela API da guilda     |
| `Math.random`, `Random`, `System.currentTimeMillis`, `nanoTime`                                            | indisponível; o sorteio pertence ao motor        |

A recusa é pelo fechamento da lista: só existem os tipos e métodos registrados em `library.ts` e `typesystem.ts`. Um tipo desconhecido não chega ao host.

## Biblioteca

- `String` (comparação, busca, recorte, substituição, espaços, caixa, `toCharArray`, pontos de código), `StringBuilder`, `String.valueOf`/`copyValueOf`.
- `Math`: funções básicas, trigonométricas e hiperbólicas, `floorDiv`, `floorMod`, `round`, `rint`, `*Exact`, `toIntExact`.
- Invólucros: `valueOf`, `parse*` com base, `compare`, `toString`, `hashCode`, limites `MIN_VALUE`/`MAX_VALUE`, `isNaN`, consultas de `Character`.
- `Arrays`: `sort`, `fill`, `equals`, `deepEquals`, `copyOf`, `copyOfRange`, `asList`, `hashCode`, `toString`, `binarySearch`.
- `Objects`: `equals`, `hash`, `hashCode`, `toString`, `isNull`, `nonNull`, `requireNonNull`, `deepEquals`.
- `List.of`, `Set.of`, `Map.of` (imutáveis), `ArrayList`, `ArrayDeque`, `PriorityQueue`, `HashSet`, `HashMap`, `LinkedHashMap`, `Map.Entry`.
- `System.out.print` e `println` (conhecimento `print_tech`) e o `print` do jogo.

## Diferenças conhecidas em relação ao JDK

Estas são escolhas documentadas e visíveis ao jogador:

- `HashMap`, `HashSet`, `Set.of` e `Map.of` percorrem os itens na ordem de inserção. A especificação Java não promete ordem; o jogo fixa uma para ser determinístico. Os casos diferenciais não dependem da ordem desses tipos.
- O `hashCode` de identidade é um contador da execução. No JDK ele varia entre execuções.
- `move`, `attack` e outras ações suspendem um método síncrono até o relógio do mundo avançar, inclusive dentro de construtores, comparadores e lambdas. É uma propriedade do jogo.
- Erros da API do jogo, limites e cancelamento não são exceções Java. Nenhum `catch` ou `finally` os intercepta.

Limites em [java-runtime.md](java-runtime.md). Resultados do oráculo em [java-conformance.md](java-conformance.md).
