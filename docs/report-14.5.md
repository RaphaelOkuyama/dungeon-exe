# Relatório da implementação 14.5 — C, classe Guardião

O Guardião é a sexta classe jogável. A campanha usa o runtime próprio `c-1`, com custos `c-ast-1`, e compartilha motor, guilda, atributos e progressão com as outras cinco. Não há compilador C, `eval` nem rede no jogo; a memória é virtual e cada comportamento indefinido detectado vira erro pedagógico.

## 1. Estado A–H

| Incremento | Estado                                                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| A          | Subconjunto, modelo LP64, comportamento indefinido e mapeamento da API definidos. [Subconjunto](c-subset.md)                                          |
| B          | Lexer com pré-processador, parser, verificador de tipos e VM próprios em `packages/scripting/src/c/`. [Runtime](c-runtime.md)                         |
| C          | Memória virtual com blocos, ponteiros `{bloco, deslocamento}`, mapa-sombra, mapa de inicialização e coletor dos dados do jogo. [Memória](c-memory.md) |
| D          | Registro, saves, Worker, depurador, Watch, profiler, replay, Laboratório, guilda e editor.                                                            |
| E          | Grimório com 141 páginas, exemplos, Mentor, 50 contratos e minijogos em C.                                                                            |
| F          | Operações, techs, contratos, Torre, chefes, Arena, Rush, Abismo, artefatos, jornada e guilda medidos. Nenhum custo do motor nem dificuldade mudou.    |
| G          | Oráculo pronto, mas **nunca executado** contra um compilador real (sem gcc ou clang nesta máquina). Determinismo, Gênesis, jornada e guilda.          |
| H          | Documentação e gates: Vitest 3.043/0 falhas, Playwright 105/0, build, lint e typecheck verdes (seção 8).                                              |

## 2. Linguagem

Inteiros com e sem sinal do modelo LP64, `float` e `double`, structs, unions, enums, `typedef`, ponteiros, aritmética de ponteiros, ponteiros de função, arrays multidimensionais, `static`, `const`, `malloc`/`free` e a biblioteca usual de `stdio.h`, `stdlib.h`, `string.h`, `math.h` e `ctype.h`. `dungeon.h` é implícito. `goto`, macros com parâmetros, compilação condicional, VLA, literais compostos, funções variádicas do jogador, campos de bits, `long double`, `extern` e `exit` são recusados com `unsupported`. Lista completa em [c-subset.md](c-subset.md#fora-do-perfil-unsupported).

| Oráculo (`c.diff.test.ts`)                      | Casos | Situação                                                                   |
| ----------------------------------------------- | ----: | -------------------------------------------------------------------------- |
| Programas com saída definida                    |   113 | Rodam na VM com a saída esperada; comparação com gcc/clang nunca executada |
| Comportamento indefinido                        |    16 | 16/16 terminam com erro `runtime` e a mensagem esperada                    |
| C válido fora do perfil, recusado `unsupported` |    16 | 16/16                                                                      |

Diferenças documentadas: a memória detecta comportamento indefinido em vez de imitar o compilador; enumeradores da API são `int`; `switch` só aceita `case` diretamente no bloco; C não distingue lista ou mapa nulo de vazio (`len == 0` = ausente). [Conformidade](c-conformance.md)

## 3. Memória e segurança

Cada objeto é um bloco com bytes, mapa de inicialização e sombra de ponteiros. `NULL`, fora dos limites, uso após `free`, `free` duplo, ponteiro pendente, leitura não inicializada, escrita em literal ou em dado do jogo, estouro com sinal, divisão por zero e deslocamentos inválidos param o script com a linha e a coluna. Os dados devolvidos pelo jogo são somente leitura e só são descartados quando ficam inalcançáveis. Limites (48 frames, heap de 1.048.576 bytes, 10.000 blocos vivos, pilha de 262.144 bytes), cancelamento e erros da API encerram o script e não são capturáveis. [Memória](c-memory.md)

## 4. Custos

`c-ast-1` usa o esquema de `go-ast-1` (1 unidade por instrução e por nó de expressão, 4 unidades = 1 tick) e cobra também 1 unidade por volta de laço, para que `for (;;) {}` ceda ao agendador. A biblioteca cobra por 8 bytes percorridos, cada linha impressa cobra 4 unidades além do resto pendente, e `qsort` cobra cada comparação e roda o comparador do jogador na VM.

| Cenário            |      C |     Go |   Java | JavaScript |     Python |
| ------------------ | -----: | -----: | -----: | ---------: | ---------: |
| Laço (`cpu`)       | 70.003 | 65.002 | 70.002 |     70.002 |    100.003 |
| Funções            | 16.253 | 13.752 | 16.252 |     18.753 |     30.004 |
| Recursão `fib(16)` |  7.983 | 11.574 |  7.983 |      9.579 |     20.755 |
| Objetos            |  5.407 |  3.828 |  4.728 |      4.279 | não medido |
| Arrays             | 21.714 |  3.313 |  8.230 |     13.587 |     10.806 |
| `map_set`          |  3.378 |  2.702 |  4.053 |      4.504 |      4.506 |

C# não está no benchmark da 14.5; o relatório da 14.4 registrou os mesmos ticks de Java em laço, funções e recursão. Em `arrays`, o `qsort` roda o comparador do jogador em cada comparação. [Modelo de custos](language-cost-model.md#c-145) · [Benchmark](benchmarks/bench-14.5.json)

## 5. Operações, Academia e Torre

- 339 operações comparadas nas seis linguagens (`operationMatrix.test.ts`). Enumeradores são `int`, então conversões entre catálogos compilam, como em Go.
- 141 tecnologias com página C no Grimório (25 de linguagem e 116 de gameplay). 50 contratos do Juiz com referências em `education/cReferences.ts`, incluindo os desafios. Torre 30/30 com save. Dez artefatos forjados e equipados pelo host C (`runtime/c.test.ts`).
- Correções de integração no runtime: o verificador passou a contar os nós do cabeçalho `for (int i = a; i < b; i++)` como parte do laço, como o `range()` do Python, para as checagens das lições; `callSource` passou a gerar chamadas de contrato com listas de texto e listas aninhadas, usadas pelas estratégias.

## 6. Campanha, combate e Gênesis

- Jornada tradicional: 25 marcos, New Game+ em 1.453.409 ticks na seed 7, nível 81, sem injeção. Go levou 1.463.604 e C# 1.691.243. [Registro](benchmarks/journey-c-14.5.json)
- Gênesis: 25/25. Cinco modos nas seeds 7, 11 e 13 e Absoluto nas seeds 101–110, com zero intervenção manual. Absoluto e Resistência terminaram com 32 agentes sustentáveis. Os ticks de C ficaram entre 0,8% abaixo e 2,9% acima dos de Go na mesma seed e modo; Aprendiz empatou em 23.621. [Evidência](benchmarks/genesis-c-14.5.txt)
- Chefes (seeds 41–50): magia e híbrido 10/10 nos três chefes; Hidra 10/10 em todos os estilos; Rei dos Slimes e Imperador Esqueleto 0/10 em corpo a corpo e defesa (Go: 10/10). Total 80/120. [Registro](benchmarks/bosses-c-14.5.json)
- Arena e Boss Rush solo: 20/30. Arena mestre 10/10 e Rush resistência 10/10; Rush mestre 0/10. Grupo de quatro: 20/20, com 1.500 ticks na Arena e 4.000 no Rush (Go: média de 1.050 e 3.500). [Solo](benchmarks/arena-rush-c-14.5.jsonl) · [Grupo](benchmarks/arena-party-c-14.5.jsonl)
- Abismo: 36/40, igual a Go. Seeds 1–10: clássica 9/10, resistência 10/10. Seeds 101–110: 8/10 e 9/10. C gastou 9,4% menos ticks em média na clássica e 10,5% menos na resistência. [Registro](benchmarks/abyss-c-14.5.jsonl)

### Derrotas medidas

- **Rei e Imperador, corpo a corpo e defesa.** A política C é porte fiel da Go. A escolha de alvo usa `type != NULL && strcmp(type, …) == 0` por tipo, e essa leitura custa cerca de 14 ticks por inimigo em `c-ast-1`, contra cerca de 5 em Go (medição do autor das estratégias). Com uma checagem de `NULL` em vez de duas, o Rei passa a 10/10; o Imperador não. A estratégia ficou fiel à Go e o balanceamento não mudou.
- **Rush mestre.** A etapa do Imperador levou 6.920 ticks e 234 de dano, contra 2.466 e 56 em Go. O herói chega à Hidra com 160 PV e morre para a Cabeça da Hidra Ancestral após 3.054 ticks.

As políticas C são portes das Go. As vitórias e derrotas não provam vantagem ou desvantagem da linguagem. [Dívida entre linguagens](cross-language-balance-debt.md#medições-da-145-c)

## 7. Determinismo e guilda

- 18 cenários iguais em seis variantes, incluindo `ponteiros` (lista ligada com `malloc`/`free`). Matriz das cinco linguagens: 87/87. [Determinismo](c-determinism.md)
- Guilda de 32 agentes por 600.000 ticks: zero erros, zero tarefas pendentes e zero locks ou reservas após a parada. Heap entre 73 e 190 MB, sem tendência de alta. [Guilda](benchmarks/guild-c-prolonged-14.5.json)

## 8. Testes (incremento H)

Resultados finais (máquina local, 16 núcleos):

- Vitest (`pnpm test`): 109 arquivos aprovados, 23 ignorados; 3.043 testes aprovados, 0 falhas, 1.191 ignorados (suítes pesadas atrás de variáveis de ambiente e o oráculo `C_CC`). Saída em `docs/benchmarks/vitest-14.5.txt`.
- Playwright (`pnpm test:e2e`): 105 aprovados, 0 falhas, 7 ignorados (as mesmas capturas opcionais da 14.4). Saída em `docs/benchmarks/playwright-14.5.txt`.
- `pnpm build`: concluído; aviso de chunk do editor acima de 4.000 kB, já presente antes. Saída em `docs/benchmarks/build-14.5.txt`.
- `pnpm lint` (ESLint + Prettier) e `pnpm typecheck`: sem erros.

Correções de testes feitas nesta rodada, nenhuma em regra de jogo:

- `tests/e2e/java142.spec.ts`: `gutter()` espera dois quadros antes de medir. A corrida existia desde a 14.2: o painel do editor só se reposiciona depois do `resize` e o clique caía duas linhas abaixo.
- `tests/e2e/academy12.spec.ts`: o clique em "Cancelar avaliação" tolera a avaliação terminar entre a checagem e o clique.
- Quatro testes pesados que já levavam 3,9–4,4 s na 14.4 passaram de 5 s com a suíte maior em paralelo; ganharam limite explícito de 30 s: `education/java.test.ts` e `education/javascript.test.ts` (contratos), `balance/explorersJava.test.ts` (Dijkstra/A*) e `endgame/abyss.test.ts` (1000 seeds). Isolados, passam abaixo de 5 s.

O E2E `tests/e2e/c145.spec.ts` cria uma campanha do Guardião, salva, recarrega, grava e confere um replay no Laboratório e aprova um contrato C na Academia. As matrizes da seção 6 foram rodadas à parte.

Capturas: [1366×768](screenshots/14.5-guardiao-1366x768.png) · [1440×860](screenshots/14.5-guardiao-1440x860.png) · [1920×1080](screenshots/14.5-guardiao-1920x1080.png)

## 9. Limitações e pendências

- **Oráculo real nunca executado.** Não havia compilador C nesta máquina. Rodar `C_CC=<gcc|clang> npx vitest run c.diff` e corrigir divergências.
- **Corpo a corpo e defesa contra Rei e Imperador: 0/10.** Dívida entre linguagens para a 14.8, como a do Rei em JavaScript na 14.1. Medir a escolha de alvo com o mesmo algoritmo em todas as linguagens antes de mexer em custos.
- **Rush mestre solo: 0/10.** Mesma causa provável (etapa do Imperador 2,8× mais longa que em Go).
- **Arrays.** C gastou 21.714 ticks, contra 3.313 em Go e 13.587 em JavaScript. O comparador do `qsort` roda na VM e paga o corpo; os programas são idiomáticos, não literais.
- **Tempo real.** A jornada C levou 12.951 ms, contra 1.015 ms da Go; a soma das janelas da guilda, 25.797 ms contra 10.209 ms. O pico de heap da guilda (190 MB) é o maior entre as linguagens. Métricas de engenharia, fora da pontuação; medir na 14.8.
- `switch` só encontra rótulos `case` diretamente no bloco; C não distingue lista ou mapa nulo de vazio.
- Watch não avalia campos, índices nem chamadas.
- A/B das outras linguagens contra uma referência `pre-14.5.cjs`: não medido.

## 10. C++

A 14.6 não foi iniciada.
