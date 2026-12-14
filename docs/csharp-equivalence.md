# Equivalência do Feiticeiro

Python, JavaScript, Java e C# compartilham motor, regras de mundo, atributos, recompensas e ações físicas. Cada VM contabiliza a própria computação antes de chamar o host. Dois scripts que decidem em instantes diferentes podem ter desfechos diferentes na mesma seed.

| Medida                   | Resultado                                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Alcançáveis              | 339/339 operações compilam em C#.                                                                                      |
| Exercitadas e comparadas | 339/339 operações executadas nas quatro linguagens, com argumentos, retorno, ticks físicos, erro e mundo final iguais. |
| Com retorno normal       | 242 das 339 chamadas da varredura. As outras 97 comparam o erro de contexto ou de argumento.                           |
| Casos por família        | Doze famílias combinam chamadas em sequência, com argumentos válidos e inválidos.                                      |

`get_production_rate` e `get_consumption_rate` devolvem também os ticks observados, que dependem do custo de cada linguagem. A varredura compara a chamada e ignora esse par.

Uma chamada comparada por seu erro de contexto prova a fronteira, não o efeito. Os efeitos dessas operações são exercitados em C# por contratos, Torre, minijogos, masmorras, endgame, Gênesis e guilda.

[Inventário por operação e linguagem](benchmarks/operations-csharp-14.3.json) · [Custos](language-cost-model.md) · [Jornada](benchmarks/journey-csharp-14.3.json)
