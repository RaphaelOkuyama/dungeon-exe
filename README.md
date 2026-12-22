# Dungeon.exe

RPG incremental em que você controla aventureiros só com código. Escreva um programa, execute e veja o herói lutar, coletar e explorar a masmorra.

**Jogue em [dungeon-exe.vercel.app](https://dungeon-exe.vercel.app)**

![Campanha do Feiticeiro, com o editor C# aberto](docs/screenshots/14.3-feiticeiro-1440x860.png)

## Como funciona

Cada classe usa uma linguagem real. A escolha vale para toda a campanha.

| Classe           | Linguagem  |
| ---------------- | ---------- |
| Guerreiro        | Python     |
| Assassino        | JavaScript |
| Paladino         | Java       |
| Feiticeiro       | C#         |
| Necromante       | Go         |
| Guardião         | C          |
| Arquimago        | C++        |
| Cavaleiro Rúnico | Rust       |

O primeiro programa tem uma linha:

```python
attack()
```

Moedas e recursos compram conhecimento. Com o tempo você libera laços, funções, coleções, sensores e magia, e automatiza o que antes fazia passo a passo.

- 141 tecnologias, cada uma com uma página no Grimório
- Academia com 50 contratos de programação e uma Torre de 30 andares
- Chefes, labirintos, minijogos, base, indústria e guilda de até 32 aventureiros
- Depurador, profiler, laboratório e replays dentro do jogo

O jogo roda inteiro no navegador. Não tem conta nem servidor, e os saves ficam no seu computador.

## Rodar localmente

Requer Node.js e [pnpm](https://pnpm.io).

```
pnpm install
pnpm dev
```

Abra http://localhost:5173.

| Comando          | O que faz                                                                          |
| ---------------- | ---------------------------------------------------------------------------------- |
| `pnpm build`     | Gera a versão final em `apps/game/dist`                                            |
| `pnpm test`      | Testes de unidade                                                                  |
| `pnpm test:e2e`  | Testes no navegador. Na primeira vez, rode `pnpm exec playwright install chromium` |
| `pnpm typecheck` | Verifica os tipos                                                                  |
| `pnpm lint`      | ESLint e Prettier                                                                  |

## Por dentro

- `packages/engine`: mundo, combate, economia e regras. É determinístico e não depende da interface.
- `packages/scripting`: os interpretadores das oito linguagens. O código do jogador nunca passa por `eval`.
- `apps/game`: interface em React, cena em Phaser, editor Monaco e salvamento local.
- `tests/e2e`: testes com Playwright.

Os interpretadores cobrem um subconjunto de cada linguagem. Java e C# são comparados com o JDK 21 e o .NET 8 reais, e Go e C têm oráculo pronto para o toolchain Go e para gcc/clang. O que fica de fora é recusado com aviso. Veja os limites de [JavaScript](docs/javascript-subset.md), [Java](docs/java-subset.md), [C#](docs/csharp-subset.md), [Go](docs/go-subset.md), [C](docs/c-subset.md), [C++](docs/cpp-subset.md) e [Rust](docs/rust-subset.md).

O histórico está em [docs/PROGRESS.md](docs/PROGRESS.md) e o desenho do jogo em [docs/GDD.md](docs/GDD.md).

Feito com TypeScript, React, Vite, Phaser, Monaco, Zustand e Zod.

## Licença

[MIT](LICENSE), © 2026 Raphael Okuyama. Os casos de `tests/test262` têm [licença própria](tests/test262/LICENSE).
