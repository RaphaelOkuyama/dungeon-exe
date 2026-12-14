# API de gameplay em JavaScript

## Convenção de nomes

JavaScript usa **os mesmos identificadores** do catálogo compartilhado: `attack()`, `collect()`, `move(North)`, `get_position()`, `get_resource(Resource.Gel)`. Não há aliases em camelCase. As constantes (`North`, `Resource.*`, `Enemy.*`, `Object.*`, `Skill.*`, `IndustrialRecipe.*`...) também são as mesmas.

A documentação de cada função continua em `packages/engine/src/api.ts`; o editor JavaScript mostra a assinatura com `;` e `null` onde o Python mostra `None`.

## Inventário

- 339 operações em `GAMEPLAY_OPERATIONS` (`apps/game/src/runtime/hostApi.ts`), o mesmo número da 14.0.
- Todas passam por `javaScriptHost` → `host.invoke(id, args)`, o mesmo despacho semântico do Python. Não existe segunda implementação das regras.
- `javascript.test.ts` chama cada uma das 339 a partir de JavaScript e confirma que nenhuma é desconhecida, bloqueada pelo perfil ou ausente com todos os conhecimentos.
- 130 são usadas por scripts JavaScript reais executados em teste (contratos, Gênesis, lições, E2E). Matriz completa: [`benchmarks/javascript-operations-14.1.md`](benchmarks/javascript-operations-14.1.md).
- Funções de Laboratório (`LAB_FUNCTIONS`) usam um caminho à parte: o argumento JavaScript vira `BoundaryValue`, depois valor Python temporário só para o handler legado, e volta como `BoundaryValue`.

## Conversão de valores

| Valor de gameplay                                                                               | JavaScript                       |
| ----------------------------------------------------------------------------------------------- | -------------------------------- |
| Sem retorno útil (`attack`, `collect`, `move`, `wait`, `set_energy_mode`, `set_energy_reserve`) | `undefined`                      |
| Ausência em sensores (Python `None`)                                                            | `null`                           |
| Inteiro, float                                                                                  | `number`                         |
| Texto                                                                                           | `string`                         |
| Booleano                                                                                        | `boolean`                        |
| Coordenada, tupla, lista                                                                        | array novo                       |
| Dicionário com chaves de texto                                                                  | objeto novo                      |
| Dicionário com outras chaves                                                                    | `Map` novo                       |
| Conjunto                                                                                        | `Set` novo                       |
| Constante (`Enemy.Slime`, `Object.Door`...)                                                     | valor opaco comparável com `===` |

Cada retorno é uma cópia. Alterar o array devolvido por `get_enemies()` não altera o mundo.

Do JavaScript para o jogo: `undefined` vale como argumento ausente; `NaN`, `Infinity`, frações onde se exige inteiro, negativos onde se exige quantidade, ciclos e coleções acima do limite de fronteira são recusados no host com erro `action`.

## Autorização

- Estática: `validateJavaScript` recusa identificadores de funções não adquiridas, inclusive em `const f = attack;` ou dentro de arrays.
- Dinâmica: o host revalida o conhecimento a cada chamada. Funções do jogo não podem ser obtidas por propriedade computada (`globalThis["attack"]` não existe; `globalThis` não existe).
- Testes: `javascript.test.ts` ("recusa artefato forjado e aliases bloqueados") e `javascript.diff.test.ts` (12 tentativas de escape).

## Suspensão

`wait_message`, `acquire_lock` e `acquire_semaphore` podem bloquear. Qualquer ação física pode suspender até o relógio chegar ao tick devido. Se a chamada estiver num callback de `map`, `forEach`, `sort` etc., a iteração continua do mesmo ponto ao retomar.

## Guilda

Cada aventureiro tem sua execução e seus ambientes. Mensagens, memória compartilhada e filas transportam `BoundaryValue` (cópias). Uma campanha tem uma única linguagem; o save recusa misturar.

## Testes do jogador

`assert_equal`, `assert_true` e as demais funções de Laboratório estão disponíveis. `assert_equal` compara estrutura de dados (igualdade do juiz), o que não muda a semântica de `===`, que continua comparando objetos por identidade.
