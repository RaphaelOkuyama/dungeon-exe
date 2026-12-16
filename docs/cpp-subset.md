# Subconjunto C++ da 14.6

Referência: **C++17** (ISO/IEC 14882:2017), modelo de dados **LP64**. O runtime do jogo é próprio (`cpp-1`, custos `cpp-ast-1`) e roda o Arquimago. Código C++ válido que o perfil não implementa é recusado antes da primeira ação com diagnóstico `unsupported`. Código inválido recebe `syntax`, com linha e coluna, em português. Todo comportamento indefinido que a VM detecta vira erro de execução controlado, nunca um resultado arbitrário. Não há compilador, código nativo, `eval` nem `new Function`.

## Programa

- `int main()` é obrigatório. Chegar ao fim de `main` equivale a `return 0;`.
- `dungeon.hpp` é **implícito**: a API do jogo, `Value`, os catálogos e os cabeçalhos `<string>`, `<vector>`, `<map>`, `<optional>` e `<utility>` estão sempre disponíveis. `#include "dungeon.hpp"` é aceito e não muda nada.
- Outros cabeçalhos da biblioteca exigem `#include`: `<iostream>`, `<cstdio>`, `<algorithm>`, `<numeric>`, `<cmath>`, `<set>`, `<array>`, `<stdexcept>`, `<cassert>`, `<climits>`, `<cstdint>`, `<cstdlib>`, `<cstring>` e `<exception>`.
- Pré-processador: só `#include` e `#pragma once`. Macros, `#if` e `#define` são `unsupported`. Use `constexpr`.

## Compatibilidade com C

A compatibilidade com C é controlada. Valem os tipos aritméticos LP64 do C (char com sinal, int de 32 bits, long de 64 bits), arrays, ponteiros, aritmética de ponteiros, `struct`, `enum`, `printf` e a biblioteca de `<cstring>` e `<cmath>`. Ficam fora: `malloc`/`free` (use `new`/`delete` ou `std::vector`), `union`, `goto`, VLA, `char*` mutável apontando para literal e `long double`. Um texto entre aspas é `const char*` e compara endereços. Use `std::string` para comparar conteúdo.

## Recursos

| Área       | Disponível                                                                                                                                                                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tipos      | `bool`, `char`, `short`, `int`, `long`, `long long`, `unsigned`, `float`, `double`, `auto`, `const`, `constexpr`, referências `&`, ponteiros, `nullptr`, `enum` e `enum class`, `using` e `typedef`.                                                             |
| Funções    | Sobrecarga, argumentos padrão, recursão, `static` local (inicializado na primeira passagem), `inline`, `namespace`, `using namespace`, lambdas com captura por valor, referência, `[=]` e `[&]`.                                                                 |
| Classes    | `class`/`struct`, `public`/`private`/`protected`, construtores com lista de inicialização, construtor de cópia, `operator=`, destrutores, membros `static inline`, `explicit`, `this`, `= default`, `= delete`.                                                  |
| Herança    | Herança simples pública, `virtual`, `override`, `final`, classes abstratas, destrutor virtual, `dynamic_cast` em ponteiros e referências, fatiamento na cópia.                                                                                                   |
| Operadores | Sobrecarga como membro ou função livre: aritméticos, comparação, `[]`, `()`, `<<` para `std::ostream`, `+=`, `++` prefixo e pós-fixo.                                                                                                                            |
| Templates  | Funções e classes com parâmetros de tipo e de valor inteiro, dedução de argumentos, argumentos explícitos. Instanciados na compilação.                                                                                                                           |
| Exceções   | `throw`, `try`/`catch` por tipo e por referência, `catch (...)`, `throw;`, hierarquia `std::exception` (`runtime_error`, `logic_error`, `out_of_range`, `invalid_argument` e outras), desempilhamento com destrutores.                                           |
| Memória    | `new`/`delete`, `new[]`/`delete[]`, RAII.                                                                                                                                                                                                                        |
| Biblioteca | `std::string`, `std::vector`, `std::array`, `std::map`, `std::set`, `std::pair`, `std::optional`, iteradores, `std::sort`, `std::find`, `std::count_if`, `std::any_of`, `std::min`/`max`, `std::accumulate`, `std::to_string`, `std::stoi` e afins, `std::cout`. |

## Fora do perfil (`unsupported`)

Herança múltipla e virtual, `friend`, `union`, `goto`, `mutable`, referências rvalue e `std::move` (o C++ do jogo copia valores), templates variádicos, `reinterpret_cast`, ponteiros inteligentes, `std::function`, `std::thread`, contêineres não ordenados (a ordem das chaves faz parte do determinismo), `std::list`, `std::deque`, `std::queue`, `std::stack`, `std::priority_queue`, `std::variant`, `std::any`, `std::tuple`, `std::string_view`, `std::stringstream`, `std::map::contains` (C++20), declarador de ponteiro de função (use `auto` ou `using`), definição fora da classe de membro estático (use `static inline`), `std::cin`, `rand`/`srand`, `exit` e `abort`. A lista testada fica em `CPP_OUTSIDE` (`packages/scripting/src/cpp/cpp.diff.test.ts`).

## API do jogo

As assinaturas vêm de `runtime/javaSignatures.ts` traduzidas por `cppApiType` e `cppPrototype`:

- Texto vira `const std::string&` na entrada e `std::string` na saída. `Object` vira `const Value&`. Listas viram `std::vector<T>`. Mapas viram `std::map<K, V>`.
- Um resultado que pode faltar vira `std::optional<T>`; um parâmetro `Integer` opcional também.
- Catálogos são `enum class` (`Resource::Gelatin`, `Enemy::Slime`, `Material::gel`). `Direction` não tem escopo (`North`, `East`), como nas outras linguagens.
- Recusa do host é erro `action`, nunca exceção C++ capturável.

## Divergências conhecidas

- Inteiros de 64 bits são exatos até 2⁵³. Uma conta além disso para com erro em vez de perder precisão.
- `std::sort` é estável (merge sort). O padrão não exige estabilidade, então a ordem de empates pode diferir de um compilador.
- Parâmetros são destruídos na saída da função chamada.
- Sem semântica de movimento: retornos e `push_back` copiam (NRVO é aplicado no retorno de uma variável local).
- `const char*` guarda uma cópia dos bytes do texto.
- Variáveis globais e `static` de classe sem construtor do jogador começam zeradas. Com construtor do jogador, os campos que ele não inicializa ficam sem valor.
