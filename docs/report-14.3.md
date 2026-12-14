# Relatório da implementação 14.3 — C#, classe Feiticeiro

O Feiticeiro é a quarta classe jogável. A campanha usa o runtime próprio `csharp-2`, com custos `csharp-ast-1`, e compartilha motor, guilda e atributos com as outras três. Não há CLR, `eval` nem rede no jogo.

## 1. Estado A–H

Os oito incrementos estão concluídos, com `decimal` fora do perfil. [Conclusão e pendências](completion-14.3.md)

## 2. Linguagem

A revisão de 2026-12-14 completou o que a primeira entrega deixava de fora: genéricos do jogador, delegates, lambdas com bloco, funções locais, `ref`/`out`/`in`, operadores, propriedades virtuais e de interface, padrões com `is`, `?.`, interpolação, `catch when`, exceções próprias e comparadores. [Subconjunto](csharp-subset.md) · [Tipos](csharp-type-system.md)

| Oráculo .NET 8.0.428                                  | Casos | Iguais |
| ----------------------------------------------------- | ----: | -----: |
| Programas executados                                  |   478 |    478 |
| Erros estáticos                                       |   114 |    114 |
| C# válido fora do perfil, recusado como `unsupported` |    22 |     22 |

As divergências encontradas e corrigidas estão em [csharp-conformance.md](csharp-conformance.md).

## 3. Segurança e limites

Getter, setter, operador, `ToString`, comparador, predicado, construtor static e filtro `when` do jogador gastam o mesmo orçamento de um método. Nenhum `catch` captura limite ou cancelamento. Nomes hostis como `constructor` e `__proto__`, genéricos em expansão infinita e construtores recursivos têm teste em `csharp.limits.test.ts`.

## 4. Operações e ferramentas

As 339 operações foram executadas nas quatro linguagens com argumentos, retorno, ticks físicos, erro e mundo iguais. Em 242 a chamada retorna normalmente e em 97 o resultado comparado é o erro de contexto. [Inventário](benchmarks/operations-csharp-14.3.json)

## 5. Campanha, combate e Gênesis

- Jornada tradicional: 25 marcos, 1.691.243 ticks até New Game+ na seed 7, sem injeção. [Registro](benchmarks/journey-csharp-14.3.json)
- Gênesis: 25/25, nos cinco modos com seeds 7, 11 e 13 e Absoluto em 101–110, com zero intervenção manual.
- Chefes: 120/120. Abismo: 36/40. Arena e Rush solo: 60/60 nos seis modos. Grupo de quatro: 20/20. [Balanceamento](balance-14.3.md)

## 6. Determinismo e desempenho

- 17 cenários iguais em seis variantes. Guilda de 32 por 600.000 ticks com heap estável em 39 MB.
- Python, JavaScript e Java ficaram entre −1,1% e +1,4% da pré-14.3, sem mudança de comportamento. [Benchmarks](benchmarks-14.3.md)

## 7. Testes

| Suíte                 | Aprovados | Reprovados | Ignorados |
| --------------------- | --------: | ---------: | --------: |
| Vitest com .NET e JDK |     3.146 |          0 |        47 |
| Playwright, 1 worker  |       101 |          0 |         7 |
| Playwright, 4 workers |       101 |          0 |         7 |

O Playwright roda com zero repetições e rede externa bloqueada. Os ignorados são matrizes que só rodam com variável de ambiente. TypeScript, ESLint, Prettier e build passaram. [Vitest](benchmarks/vitest-14.3.txt) · [1 worker](benchmarks/playwright-14.3-w1.txt) · [4 workers](benchmarks/playwright-14.3-w4-final.txt) · [Build](benchmarks/build-14.3.txt)

Capturas: [1366×768](screenshots/14.3-feiticeiro-1366x768.png) · [1440×860](screenshots/14.3-feiticeiro-1440x860.png) · [1920×1080](screenshots/14.3-feiticeiro-1920x1080.png)

## 8. Limitações

- `decimal`, LINQ, eventos, tuplas, `switch` como expressão, indexadores do jogador, iteradores e `async` são recusados com aviso.
- Diagnósticos são próprios, em português. O teste compara a recusa, não o texto nem o código CS.
- As políticas de combate C# são mais completas que as das outras linguagens. As vitórias não provam vantagem da linguagem.

## 9. Go

Recomendação: seguir para a 14.4. O contrato de runtime, o oráculo diferencial e a varredura de operações podem ser reaproveitados. O maior risco são goroutines e channels sobre o agendador determinístico, então o escopo deles deve ser decidido primeiro. [Preparação](go-readiness.md)
