# Balanceamento da 14.1

## O que não mudou

- `packages/engine/src/config.ts`, `tech.ts` e `api.ts` não foram alterados desde a baseline `tools/ref/pre-14.1.cjs`. Dano, vida, mana, energia, custos físicos, recompensas, limites da guilda e conteúdo são os mesmos para Guerreiro e Assassino.
- A única mudança no motor é o campo `language` dos registros de educação (`engine/src/education.ts`), aditivo.
- O modelo de custo Python (`python-ast-1`) não mudou. O A/B e o oráculo de comportamento confirmam (`benchmarks-14.1.md`).
- A classe Assassino só muda a aparência (sprite, cores) e o nome no log.

## Modelo de custo JavaScript (`javascript-ast-1`)

| Item                                            | Custo                                  |
| ----------------------------------------------- | -------------------------------------- |
| Avaliação de um nó                              | 1 unidade de trabalho                  |
| Tick computacional                              | 4 unidades                             |
| `slice`, `concat`, `splice`, spread             | itens copiados                         |
| `includes`, `indexOf`, `find`, `some`, `every`  | itens percorridos                      |
| `sort`                                          | comparações feitas                     |
| `map`, `filter`, `reduce`, `forEach`            | itens + custo do callback              |
| Strings (`split`, `repeat`, concatenação longa) | 1 por bloco de 16 unidades UTF-16      |
| `Map`/`Set` iteração e cópia                    | itens                                  |
| Chamada de gameplay                             | custo físico do host (igual ao Python) |

Não há custo por linha. Uma comparação simples custa 1 unidade; `sort()` de 1.000 itens custa milhares.

## Efeito medido

| Cenário                                            | Python                    | JavaScript                |
| -------------------------------------------------- | ------------------------- | ------------------------- |
| Gênesis Absoluto, Autonomia (seeds 101–110)        | 1.064.818–1.088.818 ticks | 1.113.301–1.152.101 ticks |
| Gênesis Absoluto, entregas no último terço         | 139 (seed 101)            | 144–147                   |
| `cadeia-renovavel` (limite 40.000 instruções/caso) | 67.405 nos 3 casos        | 81.171 nos 3 casos        |
| `cartografia-criptas` (limite 125.000/caso)        | 86.613                    | 156.259                   |

Nenhum contrato ou modalidade ficou inviável em JavaScript. As referências que estouravam limites foram corrigidas no algoritmo (índice de objetos por célula, espera maior com estoque cheio), não nos limites nem no modelo de custo.

## Conhecimentos

As 141 tecnologias são compartilhadas. O JavaScript usa as mesmas competências (`variables`, `compare`, `for`, `def`, `list`, `dict`, `set`...) mapeadas por nó da AST em `frontend.ts`. `range` não é exigido: `for` libera `for`, `for...of` e `for...in`. `try/catch/throw` usam o conhecimento `debugger`. Não há tecnologias exclusivas de JavaScript nesta versão; closures, coerção, `Map` e `Set` são ensinados nas páginas compartilhadas do grimório.

## Conclusão da 14.1: chefes, Abismo, Arena e Boss Rush em JavaScript

Nenhum número de `CONFIG` mudou. O Assassino não recebeu nenhum bônus. As estratégias JS são portes manuais das referências Python, com a mesma percepção, as mesmas decisões e a mesma ordem de sensores (`balance/javascriptBosses.ts`, `abyssJavaScript` em `balance/javascriptStrategies.ts`).

### Chefes (kit pré-chefe da 07, mochila 3 vida, 2 antídotos e 2 mana, sementes 41–50)

`BOSS_JS=1 npx vitest run apps/game/src/balance/bossesJavaScript.balance.test.ts` → `docs/benchmarks/bosses-14.1.json`.

| Chefe     | Família       | Python: vitórias | Python: ticks (média) | JS: vitórias | JS: ticks (média) |
| --------- | ------------- | ---------------- | --------------------- | ------------ | ----------------- |
| Rei       | corpo a corpo | 10/10            | 2.497                 | **0/10**     | 4.261             |
| Rei       | defensiva     | 10/10            | 3.525                 | 10/10        | 2.782             |
| Rei       | magia         | 10/10            | 1.940                 | 10/10        | 1.588             |
| Rei       | híbrida¹      | 10/10            | 2.087                 | 10/10        | 1.758             |
| Imperador | corpo a corpo | 10/10            | 4.912                 | 10/10        | 3.447             |
| Imperador | defensiva     | 10/10            | 3.109                 | 10/10        | 3.138             |
| Imperador | magia         | 10/10            | 3.442                 | 10/10        | 3.024             |
| Imperador | híbrida       | 10/10            | 2.938                 | 10/10        | 2.564             |
| Hidra     | corpo a corpo | 10/10            | 5.743                 | 10/10        | 3.307             |
| Hidra     | defensiva     | 10/10            | 4.832                 | 10/10        | 3.380             |
| Hidra     | magia         | 10/10            | 3.539                 | 10/10        | 2.501             |
| Hidra     | híbrida       | 10/10            | 3.317                 | 10/10        | 2.924             |

¹ A híbrida Python do Rei usa `bossY` (07); a JS usa a tática híbrida comum.

**Resultado negativo:** o corpo a corpo contra o Rei dos Slimes perde as 10 lutas em JS. O rastreamento das chamadas mostra as mesmas decisões nos dois runtimes. O que muda é o momento de cada decisão, porque os modelos de custo (`python-ast-1` × `javascript-ast-1`) põem o mesmo passo em ticks diferentes. O Rei se move e telegrafa em outros instantes, e essa família recebe os golpes que a versão Python evitava. A correção não foi feita: exigiria bônus ou mudança de custo, que o pedido proíbe. Defensiva, magia e híbrida vencem o Rei por 10/10.

Durante o porte foi corrigida uma diferença na ordem dos sensores de `threatened()`: o JS lia `get_incoming_attacks()` antes de `get_position()`, enquanto o Python lê a posição primeiro. Antes da correção, o Rush clássico JS perdia a primeira etapa nas 10 sementes.

### Abismo (campanha legítima da 09, configuração v2, sementes 1–10)

`ABYSS13=C ABYSS13_LANGUAGE=javascript ABYSS13_OUT=... abyss13.balance.test.ts` → `docs/benchmarks/abyss-js-14.1.jsonl`.

| Dificuldade     | Alvo | Conservadora | Derrota | Abandono | Andares concluídos | Python C (balance-13)           |
| --------------- | ---- | ------------ | ------- | -------- | ------------------ | ------------------------------- |
| Clássica (8)    | 3    | 0            | 0       | 7        | 59                 | 7 alvo, 2 derrotas, 1 abandono  |
| Resistência (6) | 3    | 0            | 0       | 7        | 33                 | 8 alvo, 0 derrotas, 2 abandonos |

O explorador JS reaproveita o explorador de criptas da 14.1 (DFS + BFS, chaves, portas, placas, runas, espelhos). Ele não tem as regras de portão, espelhos por enumeração e espera adaptativa das estratégias C/D do Python. Por isso abandona mais andares, mas não perde o herói. Na resistência, o Minotauro causa 1.083 de dano: o explorador JS não tem o duelo da estratégia D.

Duas correções no algoritmo vieram desta medição:

- Um passo recusado (portão ou porta) deixava de empilhar retorno, porque a pilha crescia até o limite de 1.000 itens.
- O destino de cada passo passou a ser marcado como visitado já na escolha, porque um portal teletransporta e a célula de entrada nunca seria visitada.

Pendente: portar a estratégia D (portões, espelhos e duelo com o Minotauro) para igualar a taxa de alvo.

### Arena e Boss Rush (família H, sementes 1–10, cenário de `arena13run.ts`)

`ARENA13=H ARENA13_LANGUAGE=javascript` e `ARENA13_PARTY=H` → `docs/benchmarks/arena-14.1-{python,javascript}{,-party}.jsonl`.

| Modo                   | Python: vitórias | Python: etapas (média) | JS: vitórias | JS: etapas (média) |
| ---------------------- | ---------------- | ---------------------- | ------------ | ------------------ |
| Arena clássica         | 10/10            | 1,0                    | 10/10        | 1,0                |
| Arena resistência      | 10/10            | 2,0                    | 10/10        | 2,0                |
| Arena mestre           | 0/10             | 2,0                    | 10/10        | 3,0                |
| Boss Rush clássico     | 10/10            | 3,0                    | 10/10        | 3,0                |
| Boss Rush resistência  | 0/10             | 2,0                    | 0/10         | 2,0                |
| Boss Rush mestre       | 0/10             | 2,0                    | 0/10         | 1,0                |
| Arena mestre, equipe 4 | 10/10            | 3,0                    | 10/10        | 3,0                |
| Rush mestre, equipe 4  | 10/10            | 3,0                    | 10/10        | 3,0                |

Os limites do Mestre solo, aceitos na 13, também valem em JS. Nenhum bônus foi concedido. A diferença na Arena Mestre solo, a favor do JS, vem da mesma defasagem temporal descrita para o Rei e não foi corrigida em nenhum dos dois sentidos.

## Estabilização da 14.1

### Rei dos Slimes

Comparação com o kit e a mochila da 14.1, nível 8, scripts reais. Seeds 41–50 para desenvolvimento e 201–210 para avaliação independente. O porte físico Python venceu 20/20. O porte físico literal JavaScript perdeu 20/20. A nova tática JavaScript `JS_SLIME_MELEE` venceu **20/20**, sempre com dano físico. O script consulta as ameaças antes de cura e seleção de alvo, reaproveita alvo e vida máxima e escolhe a primeira casa transitável fora do ataque. `dodge()` funciona como saída de reserva quando a área cobre as casas adjacentes. Atributos, custos, drops e recompensas são os mesmos.

| Seed 41          | Anúncio | Percepção | Impacto | Primeiro deslocamento após percepção | Instruções no intervalo | Ticks computacionais no intervalo | Primeiro `PowerStrike` | Dano total |
| ---------------- | ------: | --------: | ------: | -----------------------------------: | ----------------------: | --------------------------------: | ---------------------: | ---------: |
| Python original  |     354 |       416 |     444 |                                  555 |                      60 |                               127 |                    370 |        392 |
| JS porte literal |     275 |       301 |     365 |                                  406 |                     105 |                                93 |                    767 |        567 |
| JS tática nova   |     342 |       348 |     432 |                                  375 |                      27 |                                23 |                    576 |         59 |

O primeiro anúncio tem a janela de 90 ticks nos três casos. O traço distingue aviso, sensor, decisão no host, movimento, esquiva, golpe e impacto. Na tática nova, houve movimentos nos ticks 375, 400 e 425 e o impacto inicial ainda causou 48 de dano, após o retorno à área. No porte JS, a derrota ocorreu no tick 4189, por um Slime menor. O traço grava o prazo absoluto de cada cooldown, por exemplo `charge` até o tick 613 na primeira resposta da tática nova, o que equivale a 238 ticks restantes. [Traços e resultados por seed](benchmarks/slime-melee-14.1-stabilization.json)

Na rodada instrumentada, o tempo de computador na seed 41 foi de aproximadamente 7,5 ms no Python, 22,3 ms no porte JS e 7,9 ms na tática nova. Os totais de ticks computacionais foram 1.490, 2.867 e 1.469. Cada unidade mede algo diferente. As quatro famílias JS do Imperador e da Hidra mantiveram 10/10. [Matriz de chefes](benchmarks/bosses-14.1-stabilization.json)

### Estratégia D do Abismo

`adaptiveExplorer` é compartilhado com o labirinto JS. Usa DFS e BFS sobre casas observadas, replaneja bloqueios temporários, abre portas com chaves, testa combinações de placas e espelhos, aciona runas por glifo e usa o duelo híbrido do Minotauro. O jogador lê modificadores públicos antes de ajustar cura e espera de armadilhas. O script usa poções, antídoto e `Skill.Heal`, refaz suprimentos no checkpoint e extrai ao completar a meta ou escolher parar em checkpoint. Abandono durante um andar permanece um resultado distinto.

| Seeds   | Dificuldade            | Runtime    | Alvo e extração | Sobreviveram | Derrotas | Abandonos | Andares concluídos |
| ------- | ---------------------- | ---------- | --------------: | -----------: | -------: | --------: | -----------------: |
| 1–10    | Clássica, 8 andares    | Python     |               7 |            7 |        3 |         0 |                 71 |
| 1–10    | Clássica, 8 andares    | JavaScript |               6 |            8 |        2 |         2 |                 69 |
| 1–10    | Resistência, 6 andares | Python     |               8 |           10 |        0 |         2 |                 52 |
| 1–10    | Resistência, 6 andares | JavaScript |               7 |           10 |        0 |         3 |                 49 |
| 101–110 | Clássica, 8 andares    | Python     |               7 |            9 |        1 |         2 |                 67 |
| 101–110 | Clássica, 8 andares    | JavaScript |               4 |            8 |        2 |         4 |                 58 |
| 101–110 | Resistência, 6 andares | Python     |               7 |            8 |        2 |         1 |                 48 |
| 101–110 | Resistência, 6 andares | JavaScript |               5 |           10 |        0 |         5 |                 49 |

As extrações da tabela atingiram o alvo. Nenhuma extração conservadora ocorreu na matriz. Cada JSONL registra os ticks, instruções, poções, dano por origem e tipo do andar não resolvido. Armadilhas causaram as derrotas clássicas JS. Na resistência independente, o JS concluiu 49 andares contra 48 em Python, mas abandonou mais tentativas e extraiu menos. A dívida de equivalência e o plano de medição estão na [dívida de balanceamento](cross-language-balance-debt.md). [JavaScript 1–10](benchmarks/abyss-14.1-stable-js-dev-final.jsonl) · [Python 1–10](benchmarks/abyss-14.1-stable-py-dev-final.jsonl) · [JavaScript 101–110](benchmarks/abyss-14.1-stable-js-eval.jsonl) · [Python 101–110](benchmarks/abyss-14.1-stable-py-eval.jsonl)
