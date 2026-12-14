# Preparação para Java (após a 14.1)

Nada de Java foi implementado, nem na 14.1 nem na sua conclusão. Este documento registra o que a 14.1 ensinou. A implementação 14.2 (Java) não foi iniciada.

## Contratos reutilizados sem mudança

- `LanguageRuntime` (`prepare`, `createExecution`, `parseWatch`, `observe`, `discoverTests`, `testSource`) e `RuntimeRegistry`.
- `PreparedProgram` congelado com hash, versão semântica e requisitos.
- Passo cooperativo `{ line, column, ticks, wait?, pause? }` e o agendador da guilda.
- `BoundaryValue` como única moeda entre runtime e host.
- `host.invoke(id, args)` com revalidação de conhecimento por chamada.
- Identidade de linguagem no save v14, na biblioteca, nos replays, no Juiz e nos manifestos Gênesis.

## Adaptadores: o que deu trabalho

- Funções de Laboratório ainda convertem `BoundaryValue` → valor Python temporário (`javascriptHost.ts`). Java vai precisar do mesmo atalho ou da extração desses handlers para valores neutros.
- Resolvido na conclusão da 14.1: `judgeCases.ts` não testa mais `instanceof PyTuple`. `sentBy` converte a resposta por `boundary()` e confere `kind: 'tuple'`. O juiz compara retornos pelo contrato estrutural neutro de `returnedValue.ts`.
- Continua: o host semântico (hostApi, guildHost, baseHost, challengeHost, adminHost) representa valores internamente no modelo Python. O JavaScript entra e sai só por `boundary`/`python` (`gameplayApi.ts`), com limites de profundidade, nós, coleção e texto. Não bloqueia Java, mas um terceiro runtime vai pagar a mesma conversão em cada chamada.
- O mapeamento de dicionário depende do tipo das chaves (objeto × `Map`). Java precisará de regra explícita (`Map<K,V>` sempre, ou records).

## Dependências

- Removidas do caminho JavaScript: execução, truthiness, igualdade, coleções, erros e inspeção não usam nada de `values.ts` do Python.
- Introduzidas: Acorn 8.19.0 (só parsing). Node.js só em teste diferencial.

## Generalizações já feitas

- Juiz: comparação estrutural neutra (`returnedValue.ts`) e descoberta de testes por runtime.
- Depurador: frames, escopos e watch vêm do runtime; a interface não conhece a linguagem.
- Persistência: scripts, revisões e replays carregam `language`, `runtimeVersion` e `costModel`.
- Custos: cada runtime tem seu modelo (`python-ast-1`, `javascript-ast-1`); custos físicos ficam no host.

## Tipos de fronteira

`BoundaryValue` tem os tipos null, boolean, number (inteiro seguro), float, string, enum, coordinate, list, tuple, set e map. Ciclos, funções, `undefined` e valores grandes demais são recusados na fronteira. Para Java, a correspondência natural é:

- `null` → `null`; boolean → `boolean`.
- number → `int`/`long`, com a restrição de inteiro seguro.
- float → `double`; string → `String`.
- enum → constantes de uma classe de fachada.
- coordinate/tuple → `record`.
- list → `List`; set → `Set`; map → `Map`.

A distinção tupla × lista, que o juiz preserva, precisa de tipo próprio em Java.

## Educação compartilhada

O grimório separa conceito compartilhado, apresentação por linguagem e validação (`multilingual-education.md`). Uma linguagem nova precisa da própria camada para as 141 tecnologias e do mesmo teste: cobertura total, nenhum marcador de outra linguagem, exemplos executados com o fecho de pré-requisitos e erros comuns que falham pelo motivo ensinado. Os 50 contratos precisam de referências na linguagem nova, mas o juiz e os enunciados já são neutros.

## Necessidades específicas de Java

- **Lexer e parser próprios**: não há parser Java nas dependências e nada deve ser executado por JVM; a gramática tem de produzir uma AST interpretável como dado.
- **Tipagem estática e análise semântica antes de executar**: tabela de símbolos, verificação de tipos, erros de compilação com posição. O `prepare` atual só valida construções.
- **Declarações obrigatórias**: classe com `main` ou equivalente; decidir se scripts podem ser corpo de método implícito.
- **Classes, métodos, construtores, `this`, herança e interfaces**: a VM JavaScript não tem nada disso; precisa de modelo de objetos próprio.
- **Sobrecarga**: resolução por tipos estáticos dos argumentos.
- **Genéricos**: `List<T>`, `Map<K,V>` e `Set<T>`, com verificação na compilação e apagamento de tipo, ou não, a decidir.
- **Arrays tipados de tamanho fixo** e `ArrayList`/`HashMap`/`HashSet`.
- **Inteiros de 32 e 64 bits com overflow**, `char`, divisão inteira: diferente de JavaScript e de Python.
- **Exceções verificadas** (`throws`) e hierarquia de exceções.
- **Mapeamento da API**: nomes `snake_case` em Java ferem a convenção; decidir entre manter os nomes (como JS) ou expor uma classe de fachada sem duplicar regras.
- **Custos**: um modelo `java-*` próprio; compilação não deve custar ticks de campanha.

## Segurança

O princípio continua: o runtime só enxerga capacidades que o host entrega. Nenhum código Java seria executado por JVM; seria interpretado como dado, como Python e JavaScript.

## Resultado da estabilização

Há base para autorizar uma prova vertical Java em uma etapa posterior. O juiz tem um contrato estrutural neutro, os valores internos ficam nos adaptadores, a integração usa o host compartilhado e a regra offline é exigida por todos os E2E. Na prova vertical, usar a mesma operação, um retorno que inclua booleano e coleção, cancelamento suspensivo e um replay versionado. O resultado do Abismo D continua menor no JS e a diferença de tick do porte literal do Rei permanece mensurada. Essas comparações entram na matriz de oito linguagens da 14.8. [Dívida de balanceamento](cross-language-balance-debt.md) · [Relatório da estabilização](report-14.1.md#estabilização-da-141)

## Situação após a 14.2

Java foi implementado. Este documento fica como registro do planejamento. O estado atual está em [report-14.2.md](report-14.2.md), e a preparação da linguagem seguinte, em [csharp-readiness.md](csharp-readiness.md).
