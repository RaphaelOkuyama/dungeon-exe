# Relatório da implementação 14.7 — Rust, classe Cavaleiro Rúnico

O Cavaleiro Rúnico é a oitava e última classe jogável da Fase 14. A campanha usa o runtime próprio `rust-1`, com custos `rust-ast-1`, e compartilha motor, guilda, atributos e progressão com as outras sete linguagens. Não há compilador em runtime, código nativo, `eval` nem rede no jogo. A memória é 100% virtual, `unsafe` é proibido, e ownership, borrowing e lifetimes são verificados estaticamente antes da execução. A Fase 14.8 (equivalência multilinguagem) não foi iniciada.

## 1. Estado A–H

| Incremento | Estado                                                                                                                                                                                                                                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A          | Perfil Rust 2021, regras explícitas de ownership, borrowing, lifetimes, `Drop`, mapeamento da API e recusas `unsupported`. [Subconjunto](rust-subset.md)                                                                                                                                                                                        |
| B          | Lexer, parser, verificador semântico/de tipos, borrow checker e VM próprios em `packages/scripting/src/rust/`: structs, enums, traits, generics com bounds, `impl`, `match`, `Option`/`Result`/`?`, closures, iteradores, módulos, `Vec`/`String`/`HashMap`/`HashSet`/`BTreeMap`/`BTreeSet`/`Box` e `Drop`.                                     |
| C          | Verificação estática de ownership, moves, `Copy`, `let mut`, empréstimos `&T`/`&mut T` (exclusividade + NLL por bloco) e lifetimes (sem referências pendentes) antes da execução. Memória virtual isolada, `Drop` LIFO determinístico, proibição de `unsafe`, limites de recursão/memória/instruções e cancelamento. [Runtime](rust-runtime.md) |
| D          | Registro, saves, Worker, depurador, Watch, profiler, replay, Laboratório, guilda, editor (autocompletar, hover, assinaturas) e Academia. Sprite próprio do Cavaleiro Rúnico. Todas as 8 linguagens jogáveis no menu.                                                                                                                            |
| E          | Grimório com 141 páginas, Mentor com 15 dicas de Rust, 50 contratos e nove minijogos em Rust.                                                                                                                                                                                                                                                   |
| F          | 339 operações, 141 techs, 50 contratos, Torre 30/30, dez artefatos, chefes, Arena, Rush, Abismo, economia, jornada até New Game+ e guilda medidos. Nenhum custo do motor nem dificuldade mudou.                                                                                                                                                 |
| G          | Oráculo diferencial executado contra **`rustc 1.100.0`** real (12/12 idênticos + 18/18 `unsupported`). Determinismo (17/17), Gênesis nos cinco modos (25/25, Absoluto 101–110 incluso), jornada de 25 marcos, guilda de 32 agentes por 600.000 ticks e microbenchmarks.                                                                         |
| H          | Documentação, Vitest, Playwright, ESLint, Prettier, typecheck e build verdes (seção 8).                                                                                                                                                                                                                                                         |

## 2. Linguagem e oráculo `rustc`

Rust 2021 com `fn main()`, prelúdio implícito (`dungeon::*`), primitivos `Copy`, referências `&T`/`&mut T`/`&'a T`, tuplas, arrays, fatias `&[T]`, `Vec<T>`, `String`/`&str`, `Box<T>`, `HashMap`/`BTreeMap`, `HashSet`/`BTreeSet`, `Option<T>`, `Result<T, E>`, `struct`, `enum`, `trait`, `impl`, `impl Drop`, generics `<T: Trait>` com `where`, `match`/`if let`/`while let`, closures, iteradores, módulos inline `mod`, e macros nativas (`println!`, `print!`, `format!`, `vec!`, `assert!`, `assert_eq!`, `assert_ne!`, `panic!`, `matches!`, `dbg!`). `unsafe`, ponteiros brutos, `extern`, `union`, `static mut`, `async`/`await`, `macro_rules!`, `dyn Trait`, `impl Trait` opaco e bibliotecas de host (`std::thread`, `std::fs`, `std::net`, `std::process`, `std::time`, `Rc`/`Arc`/`RefCell`) são recusados com `unsupported`. [Subconjunto](rust-subset.md)

| Oráculo (`rust.diff.test.ts`, `rustc 1.100.0`)                                   | Casos | Situação                                  |
| -------------------------------------------------------------------------------- | ----: | ----------------------------------------- |
| Programas representativos comparados com `rustc` real                            |    12 | 12/12 saída idêntica à do `rustc 1.100.0` |
| Rust válido fora do perfil, recusado `unsupported`                               |    18 | 18/18                                     |
| Semântica, borrow checker, lifetimes, `Drop`, limites (`rust.semantics.test.ts`) |     8 | 8/8                                       |
| Assinaturas da API e fronteira (`rust.api.test.ts`, 339+ chamadas)               |     4 | 4/4                                       |

## 3. Memória, ownership e segurança

A análise em `packages/scripting/src/rust/borrow.ts` roda antes da execução: bloqueia `use-after-move`, atribuição ou `&mut` em variável imutável, empréstimos mutáveis simultâneos (`&mut` + `&mut` ou `&` + `&mut`), mutação/movimento durante empréstimo ativo, movimento de valor não-`Copy` dentro de laço, referências pendentes em retorno de função (_dangling_) e tempos de vida insuficientes entre escopos. Na VM, cada variável e `Box<T>` vive em slots virtuais isolados. `Drop::drop(&mut self)` executa em ordem LIFO determinística ao sair do escopo, em `return`/`break`/`continue`, reatribuição e `drop(x)`. Limites (48 frames, 100.000 itens por coleção, 10.000 `Box` vivos, 2.000 chars em string), cancelamento e erros da API encerram o script sem captura.

## 4. Custos e desempenho

`rust-ast-1` cobra 1 unidade por instrução e por nó de expressão avaliado (4 unidades = 1 tick). Nenhum custo do motor foi ajustado para favorecer Rust.

| Cenário            |   Rust |    C++ |      C |     Go |   Java | JavaScript |  Python |
| ------------------ | -----: | -----: | -----: | -----: | -----: | ---------: | ------: |
| Laço (`cpu`)       | 40.000 | 80.002 | 70.003 | 65.002 | 70.002 |     70.002 | 100.003 |
| Funções            |  8.750 | 18.752 | 16.253 | 13.752 | 16.252 |     18.753 |  30.004 |
| Recursão `fib(16)` |  5.587 |  7.983 |  7.983 | 11.574 |  7.983 |      9.579 |  20.755 |
| Objetos            |  2.476 |  4.278 |  5.407 |  3.828 |  4.728 |      4.279 |       — |
| Arrays (ordenação) |  4.235 |  5.567 | 21.714 |  3.313 |  8.230 |     13.587 |  10.806 |
| `map_set`          |  2.251 |  7.096 |  3.378 |  2.702 |  4.053 |      4.504 |   4.506 |

Preparo do explorador da Cripta (8.383 caracteres): **1,92 ms** (C++: 5,7 ms). [Benchmark](benchmarks/bench-14.7.json)

## 5. Operações, Academia e Torre

- 339 operações compilam no verificador tipado (`runtime/rust.test.ts`) e a matriz compartilhada compara todas as 8 linguagens nas 12 famílias e na varredura completa (`operationMatrix.test.ts`).
- 141 tecnologias com página Rust (25 de linguagem e 116 de gameplay). Todos os exemplos rodam apenas com o fecho de pré-requisitos, e todos os erros comuns falham na validação (`lessons.rust.test.ts`, 149/149). Mentor com 15 dicas específicas.
- 50 contratos aprovados em casos públicos e ocultos (`education/rustReferences.ts`), Torre 30/30 com save, dez artefatos forjados e equipados, nove minijogos aprovados.

## 6. Campanha, combate e Gênesis

- **Jornada tradicional:** 25 marcos, New Game+ em **1.469.056 ticks** na seed 7, nível 82, sem injeção (C++: 1.480.820; C: 1.453.409; Go: 1.463.604). [Registro](benchmarks/journey-rust-14.7.json)
- **Gênesis:** **25/25** (zero intervenções manuais). Cinco modos nas seeds 7, 11 e 13 e Absoluto nas seeds 101–110. Absoluto e Resistência concluíram com 32 agentes e `sustainable: true`. [Evidência](benchmarks/genesis-rust-14.7.txt)
- **Chefes (seeds 41–50):** **120/120** (10/10 nos três chefes e nas quatro famílias: corpo a corpo, defesa, magia e híbrido). [Registro](benchmarks/bosses-rust-14.7.json)
- **Arena e Boss Rush:** solo **30/30** (Arena mestre 10/10, Rush resistência 10/10, Rush mestre 10/10); grupo de quatro **20/20** (Rush mestre em 3.000 ticks). [Solo](benchmarks/arena-rush-rust-14.7.jsonl) · [Grupo](benchmarks/arena-party-rust-14.7.jsonl)
- **Abismo D:** **36/40** (clássica: 9/10 nas seeds 1–10 e 8/10 nas 101–110, média 359.016 ticks; resistência: 10/10 nas 1–10 e 9/10 nas 101–110, média 262.873 ticks) — mesmo placar de Go, C e C++. [Registro](benchmarks/abyss-rust-14.7.jsonl)

## 7. Determinismo e guilda

- **Determinismo:** 17 cenários iguais em lotes, com instrumentação e em replay (`javascriptDeterminism.test.ts`). [Determinismo](benchmarks/determinism-rust-14.7.json)
- **Guilda prolongada:** 32 agentes por 600.000 ticks, **0 erros**, `feitos: 2.782`, `mensagens: 66.739`, heap entre 81 e 207 MB, duração total 11.960 ms (C++: 13.080 ms; C: 25.797 ms). [Guilda](benchmarks/guild-rust-prolonged-14.7.json)

## 8. Testes e validação final (incremento H)

- **Vitest (`pnpm test`):** 121 arquivos aprovados, **3.725 aprovados**, 0 falhas (1.296 condicionais/sob demanda ignorados).
- **Playwright (`npx playwright test --workers=4`):** **109 aprovados**, 7 ignorados (capturas/perf sob demanda), 0 falhas. `tests/e2e/rust147.spec.ts` cria, salva e restaura uma campanha do Cavaleiro Rúnico, verifica erro no console, grava e confere replay e aprova contrato Rust na Academia. Capturas revisadas visualmente sem sobreposição ou corte.
- **`pnpm typecheck`**, **`pnpm lint`** (ESLint + Prettier) e **`pnpm build`**: verdes sem erros.

Capturas: [1366×768](screenshots/14.7-cavaleiro-runico-1366x768.png) · [1440×860](screenshots/14.7-cavaleiro-runico-1440x860.png) · [1920×1080](screenshots/14.7-cavaleiro-runico-1920x1080.png)

## 9. Limitações e pendências

- **Custos computacionais (`rust-ast-1`):** em microbenchmarks de laço e chamadas de função, `rust-ast-1` cobra menos ticks que `c-ast-1`/`cpp-ast-1` (40.000 vs 70.003–80.002 no laço) porque `for i in 0..n` não avalia inicialização/condição/incremento como nós separados por volta. A calibração equitativa entre todas as oito linguagens pertence à Fase 14.8.
- **Divergências documentadas:** inteiros de 64 bits exatos até 2⁵³; `HashMap`/`HashSet` em ordem determinística de inserção; `panic!` encerra sem `catch_unwind`.
- **Recursos fora do perfil (`unsupported`):** `unsafe`, ponteiros brutos, `async`/`await`, `macro_rules!`, `dyn Trait`, `impl Trait` opaco, `Rc`/`Arc`/`RefCell`/`Mutex` e APIs de sistema operacional.
- **Watch:** avalia expressões puras sem chamadas nem mutação.
- **Pendências preservadas das fases anteriores:** mantidas integralmente em [cross-language-balance-debt.md](cross-language-balance-debt.md) para a Fase 14.8.
