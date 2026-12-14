# Conformidade C# 12

A referência é o .NET SDK 8.0.428. O oráculo só existe nos testes de desenvolvimento. Cada caso compila e executa no .NET e no jogo, e o teste compara as saídas. [Registro por caso](benchmarks/dotnet-14.3-differential.json) · [Execução](benchmarks/csharp-14.3-oracle.txt)

| Grupo                    |   Casos | Critério                                                               |
| ------------------------ | ------: | ---------------------------------------------------------------------- |
| Programas executados     |     478 | Saída ou exceção igual.                                                |
| Erros estáticos          |     114 | O .NET recusa com um código CS e o jogo recusa antes da primeira ação. |
| C# válido fora do perfil |      22 | O .NET executa e o jogo recusa com `unsupported`.                      |
| **Total**                | **614** | 614 iguais.                                                            |

## Divergências

| Classe                   | Conteúdo                                                                                                                                                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Corrigidas nesta revisão | `++` e unários em `int?`, `this = ...` em struct, despacho com `new virtual` no meio da hierarquia e por interface, tipo da exceção do índice de `List`, ordem de `Stack` e `PriorityQueue`, formatação numérica. |
| Restritas pelo perfil    | A lista completa está em [csharp-subset.md](csharp-subset.md).                                                                                                                                                    |
| Específicas do jogo      | Limites de instruções, memória, texto, profundidade e coleção encerram o programa e não são capturáveis. Diagnósticos são em português e o teste compara a recusa, não o texto nem o código CS.                   |
| Não comparadas           | Mensagens de exceções, `GetHashCode`, ordem de `Dictionary` e `HashSet` depois de remoções, avisos do compilador e regras de nulabilidade de referências.                                                         |

Os seis valores de fundação foram obtidos no .NET antes da VM. [Fundação](benchmarks/dotnet-14.3-foundation.txt)

Para repetir: defina `CSHARP_SDK` com o executável `dotnet` e `CSHARP_ORACLE=8.0.428`, e rode `npx vitest run csharp.diff`. Sem o SDK, os casos são ignorados.
