# Conformidade C

`packages/scripting/src/c/c.diff.test.ts` reúne 129 programas (`C_CASES`) e 16 programas válidos fora do perfil (`C_OUTSIDE`).

| Grupo                                  | Programas | Conteúdo                                                                                                                                                                                                                         |
| -------------------------------------- | --------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aritmética gerada                      |        87 | 6 pares `int` × 11 operadores e 3 pares sem sinal × 7 operadores. Quatro estouram `int` e entram como `ub`.                                                                                                                      |
| Programas escritos à mão               |        30 | Conversões e promoções, `printf` de inteiros, ponto flutuante e texto, arrays e ponteiros, lista ligada, `static` e globais, ponteiros de função, matriz dinâmica, fila circular, contagem de palavras e outros.                 |
| Comportamento indefinido (`ub`)        |        12 | Estouro, divisão por zero, deslocamento, `NULL`, fora dos limites, uso após `free`, `free` duplo, variável não inicializada, ponteiro pendente, escrita em literal, `double` para `int` fora da faixa e comparação entre blocos. |
| Fora do perfil, recusado `unsupported` |        16 | `goto`, macro com parâmetros, `#ifdef`, `<time.h>`, `rand`, VLA, literal composto, função variádica, campo de bits, `long double`, `extern`, definição K&R, inteiro para ponteiro, `argv`, `printf %n` e `exit`.                 |

Os 16 casos `ub` (12 escritos e 4 gerados) precisam terminar com erro `runtime` que contenha o trecho esperado da mensagem. Os outros 113 precisam produzir a saída esperada.

- **Sem compilador.** A suíte sempre confere que há pelo menos 120 programas, que a VM executa os 113 com a saída esperada, que os 16 `ub` falham com a mensagem certa e que os 16 de fora são recusados como `unsupported`.
- **Com compilador.** `C_CC=<gcc|clang> npx vitest run c.diff` compila cada um dos 113 programas sem `ub` com `-std=c11 -O0 -lm`, executa o binário e compara a saída padrão com a da VM. Os casos `ub` ficam fora do oráculo, porque o compilador real não tem resultado definido para eles.

Esta máquina não tinha compilador C durante a 14.5, então **o oráculo real nunca foi executado**: os 113 testes de comparação ficaram ignorados. As saídas esperadas foram calculadas à mão (a aritmética gerada, por fórmula em BigInt com truncamento em direção a zero e máscara de 32 bits). Rodar o oráculo com gcc ou clang é pendência da 14.5.

Diferenças aceitas e documentadas em [c-subset.md](c-subset.md): a memória é virtual e detecta comportamento indefinido em vez de seguir o compilador; enumeradores da API são `int`; funções da API com argumentos opcionais aceitam mais de uma aridade; `switch` só aceita `case` diretamente no bloco; C não distingue lista ou mapa nulo de vazio (`len == 0` significa ausente).

[Subconjunto](c-subset.md) · [Runtime](c-runtime.md) · [Relatório](report-14.5.md)
