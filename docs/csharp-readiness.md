# Preparação para C# — registro da 14.2

O relatório da implementação C# e as evidências da etapa atual estão em [14.3](report-14.3.md).

Registro histórico, escrito antes da 14.3. O C# está implementado desde então, e o estado atual das decisões abaixo está em [csharp-subset.md](csharp-subset.md).

## O que pode ser reaproveitado

| Peça                                                    | Uso em C#                                                                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `LanguageRuntime`, agendador, replay, laboratório, juiz | sem mudança de forma                                                                                                    |
| `javaSignatures.ts`                                     | a tabela de tipos da API serve aos dois; os nomes de tipo precisam de um mapa (`Integer` → `int?`, `String` → `string`) |
| `numbers.ts`                                            | larguras de 8 a 64 bits, estouro e conversões; faltam `uint`, `ulong`, `ushort`, `sbyte`, `decimal` e `checked`         |
| Verificação de fluxo e sobrecarga em `compiler.ts`      | o desenho; as regras de melhor conversão e os parâmetros opcionais são outros                                           |
| Testes parametrizados por linguagem                     | matriz de operações, determinismo, limpeza, jornada, guilda, benchmark e Arena                                          |
| Estratégias Java                                        | base para porte manual, pela proximidade de sintaxe                                                                     |

## O que é diferente de Java e precisa de projeto próprio

- **Structs**: cópia por valor em atribuição, parâmetro e coleção. É o maior risco, porque a VM Java só conhece referências e primitivos.
- **Genéricos reificados**: `List<int>` sem boxing e `typeof(T)` distinto por argumento. O apagamento usado em Java daria semântica errada.
- **Nulos**: `int?`, `?.`, `??` e o aviso de referência anulável.
- **Propriedades, indexadores, `ref`/`out`, parâmetros opcionais e nomeados, sobrecarga de operadores.**
- **Delegates, eventos e lambdas com captura por variável**, e não por valor.
- **`virtual`/`override`/`new`**: o despacho não é virtual por padrão.
- **`foreach`, `yield return`, LINQ e `async`**: decidir cedo. Recomendação: `foreach` e um conjunto pequeno de LINQ; sem `async`, para não confundir com o agendador do jogo.
- **Exceções**: sem exceções verificadas; `when` em `catch`.

## Riscos medidos na 14.2 que se repetem

1. O custo de chamada de método (perto de 4 ticks) desloca reações em combate. Medir a janela do Rei antes de portar os chefes.
2. O limite de 20.000 caracteres aperta em linguagens com tipos declarados. O explorador Java usa 17.016.
3. A inspeção de variáveis custou mais que a execução até ser resumida. Reusar a forma de uma linha desde o início.
4. A contagem de instruções precisa ter a mesma definição desde o primeiro teste.
5. Um teste diferencial só encontra o que foi escrito. Três dos defeitos da 14.2 apareceram ao conferir a documentação contra o runtime.

## Recomendação

Seguir com C# na 14.3 em três passos:

1. Extrair de Java somente o que C# usar de fato: a tabela de assinaturas e a aritmética. Não criar um frontend genérico antes de existir o segundo usuário.
2. Escolher o oráculo (.NET SDK portátil, fora do repositório) e escrever os casos de structs, genéricos e captura antes da VM.
3. Fazer uma fatia vertical com o primeiro ataque, uma struct, uma lista genérica e um contrato da Academia. Prosseguir só se a matriz de operações passar sem mudar o host.
