# Subconjunto Rust da 14.7

Referência: **Rust 2021** (validado contra `rustc 1.100.0`). O runtime do jogo é próprio (`rust-1`, custos `rust-ast-1`) e roda o **Cavaleiro Rúnico**. Código Rust válido que o perfil não implementa é recusado antes da primeira ação com diagnóstico `unsupported`. Código inválido recebe `syntax`, `type` ou erro de ownership/borrowing/lifetime com linha e coluna, em português. Memória é 100% virtual e `unsafe` é proibido. Não há compilador nativo, WebAssembly gerado, `eval` nem `new Function`.

## Programa

- `fn main()` é obrigatório.
- O prelúdio do jogo (`dungeon::*`) é **implícito**: as 339 funções da API, `Value`, `Direction` (`North`, `East`, `South`, `West` e `Direction::North`), os catálogos (`Resource::Gelatin`, `Enemy::Slime`, etc.) e os tipos padrão (`Option`, `Some`, `None`, `Result`, `Ok`, `Err`, `Vec`, `String`, `Box`, `HashMap`, `HashSet`, `BTreeMap`, `BTreeSet`, `Drop`, `Clone`, `Copy`, `Default`, `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Debug`, `Display`) estão sempre disponíveis.
- `use std::collections::{HashMap, HashSet, BTreeMap, BTreeSet};` e `use dungeon::*;` são aceitos sem custo extra.

## Ownership, borrowing e lifetimes

Verificados estaticamente **antes** da execução:

1. **Ownership e moves.** Cada valor tem um único dono. Atribuir, passar por valor ou retornar tipo não-`Copy` (`String`, `Vec`, `HashMap`, `HashSet`, `BTreeMap`, `BTreeSet`, `Box`, `struct`/`enum` sem `Copy`) transfere a posse (move). Ler ou mover uma variável após move é erro estático (`use-after-move`).
2. **Semântica `Copy`.** Tipos primitivos (`bool`, `char`, inteiros, floats, `()`), referências imutáveis `&T`, enums de catálogo do jogo, tuplas/arrays de `Copy`, e `struct`/`enum` com `#[derive(Copy, Clone)]` (cujos campos sejam `Copy`) copiam sem invalidar a origem.
3. **Mutabilidade explícita.** Variáveis `let x = ...` são imutáveis por padrão. Reatribuição, mutação de campo ou empréstimo `&mut x` exigem `let mut x`.
4. **Regras de borrowing.**
   - Múltiplas referências compartilhadas (`&T`) simultâneas são válidas.
   - Apenas uma referência mutável (`&mut T`) exclusiva pode estar ativa por vez — nunca combinada com outra `&mut T` nem com `&T`.
   - É proibido mover ou reatribuir uma variável enquanto houver empréstimo ativo sobre ela.
   - Empréstimos temporários em expressões/chamadas encerram ao fim da instrução; referências nomeadas (`let r = &x`) permanecem ativas até o último uso no escopo (análise NLL controlada por bloco) ou fim do escopo.
5. **Lifetimes (`'a`, `'_`, `'static`).**
   - Suportados em assinaturas de funções (`fn maior<'a>(a: &'a str, b: &'a str) -> &'a str`), structs (`struct Vista<'a> { dados: &'a [i32] }`) e blocos `impl<'a>`.
   - Regras de elisão padrão (uma referência de entrada ou `&self`/`&mut self` vincula automaticamente ao retorno).
   - Retornar referência para variável local ou parâmetro por valor (referência pendente / _dangling_) é recusado estaticamente.
   - Struct contendo referência `'a` não pode sobreviver ao valor emprestado.
6. **`Drop` determinístico.**
   - `impl Drop for T { fn drop(&mut self) { ... } }` roda em ordem inversa de declaração (LIFO) ao sair do escopo, em `return` antecipado, `break`/`continue`, reatribuição de variável inicializada e chamada explícita `drop(x)`.
   - Valores movidos transferem a obrigação de `Drop` para o novo dono e não são destruídos na origem.

## Recursos suportados

| Área                  | Disponível                                                                                                                                                                                                                                                                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tipos                 | `bool`, `char`, `i8`, `i16`, `i32`, `i64`, `isize`, `u8`, `u16`, `u32`, `u64`, `usize`, `f32`, `f64`, `()`, `&str`, `String`, `&T`, `&mut T`, `&'a T`, `&'a mut T`, `[T; N]`, `&[T]`, `&mut [T]`, tuplas `(A, B)`, `Box<T>`, `Option<T>`, `Result<T, E>`, `Vec<T>`, `HashMap<K, V>`, `BTreeMap<K, V>`, `HashSet<T>`, `BTreeSet<T>`, `Value`. |
| Controle              | `if`/`else`, `if let`, `while`, `while let`, `loop` (com `break valor`), `for x in iter`, `match` (literais, wildcards `_`, bindings, tuplas, structs, enums, `A \| B`, intervalos `1..=5`, guardas `if`), `return`, `break`, `continue`, operador `?`.                                                                                      |
| Tipos compostos       | `struct` (campos nomeados, tupla, unidade), `enum` (unidade, tupla, struct), `type` alias, `const`, `mod` inline, `use`, `#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Default)]`.                                                                                                                                           |
| Traits e generics     | `trait`, `impl Type`, `impl Trait for Type`, `impl Drop for Type`, funções/structs/enums/impls genéricos `<T: Clone + PartialOrd>`, cláusulas `where`, turbofish `::<T>`. Instanciados na compilação.                                                                                                                                        |
| Closures e iteradores | `\|a, b\| expr`, `move \|...\| { ... }`, `.iter()`, `.into_iter()`, `.iter_mut()`, `.map()`, `.filter()`, `.enumerate()`, `.zip()`, `.take()`, `.skip()`, `.rev()`, `.sum()`, `.count()`, `.any()`, `.all()`, `.find()`, `.fold()`, `.min()`, `.max()`, `.collect()`.                                                                        |
| Macros nativas        | `println!`, `print!`, `format!`, `vec!`, `assert!`, `assert_eq!`, `assert_ne!`, `panic!`, `matches!`, `dbg!`.                                                                                                                                                                                                                                |

## Fora do perfil (`unsupported`)

`unsafe`, ponteiros brutos (`*const T`, `*mut T`), `extern`, `union`, `static mut`, `async`/`await`, `macro_rules!`, macros procedurais, `dyn Trait`, `impl Trait` em posição de retorno opaco, const generics avançados, `Rc`, `Arc`, `RefCell`, `Cell`, `Mutex`, `RwLock`, `std::thread`, `std::fs`, `std::net`, `std::process`, `std::time`, `std::env`, `std::io::stdin`, `#[no_mangle]`, `asm!`, `std::mem::transmute`, `std::mem::forget`. A lista testada fica em `RUST_OUTSIDE` (`packages/scripting/src/rust/rust.diff.test.ts`).

## API do jogo

As assinaturas vêm de `runtime/javaSignatures.ts` traduzidas por `rustApiType` e `rustPrototype`:

- `int` → `i32`; `long` → `i64`; `double` → `f64`; `boolean` → `bool`; `void` → `()`.
- `String` → `&str` na entrada (aceita `&String` por deref coercion) e `String` na saída.
- `Object` → `Value` (na entrada aceita `Value`, `&Value` e valores primitivos/enums/coleções via conversão de fronteira).
- Listas `T[]` → `Vec<T>` na saída e `&[T]` (ou `Vec<T>`) na entrada. Mapas `Map<K, V>` → `HashMap<K, V>`.
- Resultados ou parâmetros anuláveis → `Option<T>`.
- Catálogos são enums `Copy` (`Resource::Gelatin`, `Enemy::Slime`). `Direction` aceita `North`/`East`/`South`/`West` e `Direction::North`.
- Recusa do host é erro `action`, nunca `panic!` ou `Result::Err` capturável.

## Divergências conhecidas

- Inteiros de 64 bits são exatos até 2⁵³ (precisão segura de número JS). Estouro fora da faixa do tipo encerra com erro controlado.
- `HashMap` e `HashSet` preservam ordem determinística de inserção na VM (em Rust real a ordem é aleatorizada por `RandomState`).
- `slice::sort` é estável (merge sort), igual ao padrão Rust.
- `panic!` encerra o script de forma limpa (sem unwinding capturável por `catch_unwind`), executando `Drop` pendentes antes de finalizar.
