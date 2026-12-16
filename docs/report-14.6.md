# Relatório da implementação 14.6 — C++, classe Arquimago

O Arquimago é a sétima classe jogável. A campanha usa o runtime próprio `cpp-1`, com custos `cpp-ast-1`, e compartilha motor, guilda, atributos e progressão com as outras seis. Não há compilador C++, código nativo, `eval` nem rede no jogo. A memória é virtual, e cada comportamento indefinido detectado vira erro pedagógico. Rust (14.7) não foi iniciado.

## 1. Estado A–H

| Incremento | Estado                                                                                                                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A          | Perfil C++17, compatibilidade controlada com C, mapeamento da API e recusas `unsupported`. [Subconjunto](cpp-subset.md)                                                                              |
| B          | Lexer, parser, verificador e VM próprios em `packages/scripting/src/cpp/`: classes, herança, polimorfismo, referências, ponteiros, `const`, sobrecarga, templates, namespaces, exceções, biblioteca. |
| C          | Memória virtual com RAII. Uso depois de destruir, acesso inválido, `delete` duplo e vazamento são detectados. Limites de recursão, memória, instruções e cancelamento. [Runtime](cpp-runtime.md)     |
| D          | Registro, saves, Worker, depurador, Watch, profiler, replay, Laboratório, guilda, editor (autocompletar, hover, assinaturas) e Academia. Sprite próprio do Arquimago.                                |
| E          | Grimório com 141 páginas, Mentor com dicas de C++, 50 contratos e nove minijogos em C++.                                                                                                             |
| F          | 339 operações, 141 techs, 50 contratos, Torre 30/30, artefatos, chefes, Arena, Rush, Abismo, economia, jornada até New Game+ e guilda medidos. Nenhum custo do motor nem dificuldade mudou.          |
| G          | Oráculo pronto, mas **não executado** contra um compilador real (sem g++ nem clang nesta máquina). Determinismo, Gênesis nos cinco modos, jornada, guilda de 32 agentes e desempenho.                |
| H          | Documentação, Vitest, Playwright, ESLint, Prettier, typecheck e build verdes (seção 8).                                                                                                              |

## 2. Linguagem

Tipos LP64 do C, `auto`, `constexpr`, referências, ponteiros, `nullptr`, `enum class`, sobrecarga, argumentos padrão, `namespace`, lambdas, classes com construtores, cópia, destrutores e operadores, herança simples com `virtual`/`override`/`final` e `dynamic_cast`, templates de função e de classe (instanciados na compilação), exceções da hierarquia `std::exception`, `new`/`delete` e a biblioteca usual (`string`, `vector`, `array`, `map`, `set`, `pair`, `optional`, algoritmos e `cout`). `dungeon.hpp` é implícito. Herança múltipla, `friend`, `union`, `goto`, semântica de movimento, ponteiros inteligentes, `std::function`, contêineres não ordenados e macros são recusados com `unsupported`. [Subconjunto](cpp-subset.md)

| Oráculo (`cpp.diff.test.ts`)                      | Casos | Situação                                                                 |
| ------------------------------------------------- | ----: | ------------------------------------------------------------------------ |
| Programas com saída definida                      |    93 | Rodam na VM com a saída esperada; comparação com g++/clang não executada |
| Comportamento indefinido                          |    14 | 14/14 terminam com erro de execução e a mensagem esperada                |
| C++ válido fora do perfil, recusado `unsupported` |    18 | 18/18                                                                    |

Divergências documentadas: inteiros de 64 bits exatos até 2⁵³; `std::sort` estável; sem movimento (cópias); parâmetros destruídos na saída da função chamada; `const char*` guarda cópia dos bytes.

## 3. Memória e segurança

Objetos, contêineres e alocações são blocos da VM com estado de vida. Ponteiros e referências apontam para bloco e índice. Destrutores rodam no fim do escopo, no `return` antecipado, no desempilhamento de exceção e para globais ao fim de `main`. Variáveis globais de classe sem construtor do jogador começam zeradas. Limites (48 frames, 100.000 itens por contêiner, 10.000 alocações vivas), cancelamento e erros da API encerram o script e não são capturáveis por `try`/`catch`.

## 4. Custos

`cpp-ast-1` segue `c-ast-1`. Nenhum custo foi ajustado a favor do C++.

| Cenário            |    C++ |      C |     Go |   Java | JavaScript |  Python |
| ------------------ | -----: | -----: | -----: | -----: | ---------: | ------: |
| Laço (`cpu`)       | 80.002 | 70.003 | 65.002 | 70.002 |     70.002 | 100.003 |
| Funções            | 18.752 | 16.253 | 13.752 | 16.252 |     18.753 |  30.004 |
| Recursão `fib(16)` |  7.983 |  7.983 | 11.574 |  7.983 |      9.579 |  20.755 |
| Objetos            |  4.278 |  5.407 |  3.828 |  4.728 |      4.279 |       — |
| Arrays (ordenação) |  5.567 | 21.714 |  3.313 |  8.230 |     13.587 |  10.806 |
| `map_set`          |  7.096 |  3.378 |  2.702 |  4.053 |      4.504 |   4.506 |

Preparo do explorador da Cripta (7.675 caracteres): 5,7 ms. [Benchmark](benchmarks/bench-14.6.json)

## 5. Operações, Academia e Torre

- 339 operações compilam no verificador tipado (`runtime/cpp.test.ts`) e a matriz compartilhada passou a comparar C++ com Python nas 12 famílias e na varredura de cada operação (`operationMatrix.test.ts`).
- 141 tecnologias com página C++ (25 de linguagem e 116 de gameplay). Cada exemplo roda só com as techs do fecho de pré-requisitos, e cada erro comum falha na verificação (`lessons.cpp.test.ts`). Mentor com 15 dicas específicas.
- 50 contratos aprovados em casos públicos e ocultos (`education/cppReferences.ts`), Torre 30/30 com save, dez artefatos forjados e equipados.
- Correções no verificador durante a integração: o cabeçalho `for (int i = a; i < b; i++)` não exige `variables`/`compare`/`math`, como no C; chamadas da biblioteca, `std::cout` e classes de exceção do prelúdio não exigem `def`, `variables` nem `tuple`; construtor por intervalo de `std::vector`/`std::set`; `operator<` de `vector`, `array` e `optional` para chaves; `Value` construído a partir de `std::map`.

## 6. Campanha, combate e Gênesis

- Jornada tradicional: 25 marcos, New Game+ em 1.480.820 ticks na seed 7, nível 81, sem injeção (C: 1.453.409). [Registro](benchmarks/journey-cpp-14.6.json)
- Gênesis: 25/25. Cinco modos nas seeds 7, 11 e 13 e Absoluto nas seeds 101–110, com zero intervenção manual. Absoluto e Resistência terminaram com 32 agentes. Ticks entre 2,4% abaixo e 8,0% acima de C. [Evidência](benchmarks/genesis-cpp-14.6.txt)
- Chefes (seeds 41–50): 100/120. Magia e híbrido 10/10 nos três chefes; Imperador e Hidra 10/10 em todos os estilos; Rei dos Slimes 0/10 em corpo a corpo e defesa. [Registro](benchmarks/bosses-cpp-14.6.json)
- Arena e Boss Rush solo: 20/30 (Rush mestre 0/10, como C). Grupo de quatro: 20/20, com 1.050 ticks na Arena e 3.500 no Rush. [Solo](benchmarks/arena-rush-cpp-14.6.jsonl) · [Grupo](benchmarks/arena-party-cpp-14.6.jsonl)
- Abismo D: 36/40, igual a C e Go. Seeds 1–10: clássica 9/10, resistência 10/10. Seeds 101–110: 8/10 e 9/10. [Registro](benchmarks/abyss-cpp-14.6.jsonl)

As políticas C++ são portes das C. As vitórias e derrotas não provam vantagem ou desvantagem da linguagem. [Dívida entre linguagens](cross-language-balance-debt.md#medições-da-146-c)

## 7. Determinismo e guilda

- 18 cenários iguais em lotes, com instrumentação e em replay, incluindo `objetos` (lista ligada com `new`/`delete` e destrutor RAII). [Determinismo](benchmarks/determinism-cpp-14.6.json)
- Guilda de 32 agentes por 600.000 ticks: zero erros. Heap entre 87 e 199 MB; soma das janelas 13.080 ms (C: 25.797 ms). [Guilda](benchmarks/guild-cpp-prolonged-14.6.json)

## 8. Testes (incremento H)

- Vitest (`pnpm test`): 3.448 aprovados e 1 falha antes da correção final. A falha era `runtimeContract.test.ts`, que usava C++ como linguagem indisponível e passou a usar Rust. Os arquivos alterados depois foram reexecutados: 407 aprovados, 0 falhas.
- Playwright (`pnpm test:e2e`): 106 aprovados, 1 falha, 7 ignorados. A falha era `language14.spec.ts`, que esperava duas linguagens planejadas; agora espera uma (Rust) e passa. `tests/e2e/cpp146.spec.ts` cria, salva e restaura uma campanha do Arquimago, grava e confere um replay e aprova um contrato C++ na Academia.
- `pnpm build`: concluído; o aviso de chunk do editor acima de 4.000 kB já existia.
- `pnpm lint` (ESLint + Prettier) e `pnpm typecheck`: sem erros.

Capturas: [1366×768](screenshots/14.6-arquimago-1366x768.png) · [1440×860](screenshots/14.6-arquimago-1440x860.png) · [1920×1080](screenshots/14.6-arquimago-1920x1080.png)

## 9. Limitações e pendências

- **Oráculo real não executado.** Rodar `CPP_CXX=<g++|clang++> npx vitest run cpp.diff` e corrigir divergências.
- **Rei dos Slimes em corpo a corpo e defesa: 0/10; Rush mestre solo: 0/10.** Dívida entre linguagens para a 14.8, a mesma família da de C.
- **Laço e funções** custam de 14% a 15% mais ticks que em C. A causa não foi isolada. `std::map` e `std::set` custam o dobro dos arrays do C. Medir com o mesmo algoritmo na 14.8 antes de mexer em custos.
- **Tempo real.** O microbenchmark rodou com as matrizes em paralelo na mesma máquina. Os milissegundos servem como indicação, não como medição.
- Watch não avalia chamadas. Iteradores reversos (`rbegin`), `std::move`, ponteiros inteligentes e herança múltipla ficam fora do perfil.
- A/B das outras linguagens contra uma referência `pre-14.6.cjs`: não medido.
