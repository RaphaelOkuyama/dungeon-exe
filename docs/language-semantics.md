# Semântica de linguagens e valores de fronteira

O Python da campanha é dinâmico, com inteiros representados no intervalo seguro de 53 bits. `PyFloat` conserva a distinção entre `1` e `1.0`. O interpretador atual preserva a igualdade e veracidade do subconjunto Python, a divisão `/`, o arredondamento para baixo em `//` e as regras de resto em `%`. Os limites de fonte, coleção, profundidade e recursão pertencem ao interpretador. A suíte de referência usa CPython em desenvolvimento.

`BoundaryValue` aceita ausência (`null` no protocolo), booleano, inteiro seguro, texto limitado, ponto flutuante finito etiquetado, enumeração, coordenada, lista, tupla, conjunto e mapa. A fronteira rejeita ciclos, descritores de acesso, valores não finitos, estruturas não previstas, profundidade acima de 32 e mais de 16.384 nós. Strings chegam a 2.000 caracteres e coleções a 1.000 elementos. O adaptador valida os membros de enum contra o catálogo. Os validadores de gameplay ainda verificam IDs, faixas, quantidades, contexto e conhecimento.

Números usados como quantidade devem ser aceitos pelo contrato do comando. Um float finito continua sendo float mesmo quando tem valor integral. Quantidades negativas e IDs indevidos seguem o erro de argumento da operação. IDs são tokens de jogo, validados contra o contexto e a visibilidade atuais, sem relação com endereço de memória. `attack`, `collect` e `move` devolvem `None` em Python. Sensores retornam cópias ou identificadores e uma alteração em lista do jogador jamais modifica o inventário, mapa ou mensagens de outro aventureiro.

| Linguagem  | Decisões a preservar quando houver runtime                                                                                                                              |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JavaScript | `Number`, `NaN`, `Infinity`, `===`, coerções e distinção `null`/`undefined`. Planejar `BigInt` conforme o subconjunto aprovado                                          |
| Java e C#  | Larguras, conversões, regras de overflow, `null` e retorno `void` conforme a linguagem e o contexto                                                                     |
| Go         | Tipos inteiros e conversões explícitas, divisão truncada, retorno múltiplo e `nil` onde aplicável                                                                       |
| C e C++    | Larguras e plataformas escolhidas, divisão, overflow e tratamento determinístico de operações indefinidas. `void`, valores nulos e abstrações de C++ ficam na linguagem |
| Rust       | Tipos numéricos, contexto de overflow, `()`, `Option`, `Result`, ownership e borrowing conforme o runtime aprovado                                                      |

Cada adaptador decide como apresentar ausência, coordenadas, resultados e erros. Mapas e conjuntos retêm a identidade, ordem, igualdade e mutabilidade da linguagem de origem. Um futuro runtime com memória explícita precisará de memória própria limitada e referências verificadas pelo adaptador. A arquitetura atual utiliza cópias limitadas na fronteira e os limites da memória Python existente.

## JavaScript (14.1)

Implementado em perfil estrito ES2024: `undefined` para comandos sem retorno, `null` para ausência em sensores, `Number` único com `NaN`/`±Infinity`/`-0`, igualdade `===`/`==` e SameValueZero, truthiness própria, strings UTF-16, objetos com ordem de propriedades da especificação, `Map` sem conversão de chaves. Detalhes e limitações em [javascript-subset.md](javascript-subset.md).

Conclusão da 14.1: a variável do cabeçalho de `for...of`/`for...in` e os literais numéricos negativos não exigem conhecimentos próprios (`variables`, `math`), como no Python. Conformidade e escapes: `javascript-conformance.md`.

## Java (14.2)

Larguras fixas, `long` de 64 bits, divisão inteira, identidade de referências, apagamento de genéricos e exceções seguem Java SE 21. As escolhas próprias do jogo, como a ordem de iteração das coleções de hash, estão em [java-subset.md](java-subset.md). Regras de tipo em [java-type-system.md](java-type-system.md); resultados contra o JDK em [java-conformance.md](java-conformance.md).
