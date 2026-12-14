# API C# do Dungeon.exe

Importe `using static Dungeon.Game;` para chamar as operações sem o prefixo `Game.`. Os nomes de campanha seguem o inventário compartilhado. As assinaturas tipadas expõem valores escalares, enums, arrays e genéricos do perfil.

| Chamada                  | Tipo ou resultado                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `attack()`               | Ação de combate. A chamada do primeiro programa descarta o resultado.              |
| `get_position()`         | `int[]`, índices 0 e 1.                                                            |
| `get_enemy_distance(id)` | `int?`. Verifique `HasValue` antes de acessar `Value`.                             |
| `get_object_type(id)`    | `DungeonObject?`. A ausência é `null`.                                             |
| `wait_message(ticks)`    | `object[]` ou `null`. Leia os campos na ordem do contrato da guilda.               |
| `get_object_info(id)`    | `Dictionary<string, object>` ou `null`. Converta campos conhecidos após a leitura. |

A passagem pelo host usa `BoundaryValue`. Structs, instâncias e delegates ficam no heap local. As **339 operações** compilam e foram executadas e comparadas nas quatro linguagens. Campanha, contratos, Gênesis e guilda exercitam operações complementares. [Equivalência](csharp-equivalence.md)
