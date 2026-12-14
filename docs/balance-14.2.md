# Balanceamento da 14.2

## O que não mudou

`config.ts`, `tech.ts`, catálogos, custos físicos, recompensas e limites da guilda são os da 14.1. O Paladino não tem atributo, bônus nem resistência própria. Os modelos `python-ast-1` e `javascript-ast-1` não mudaram. O oráculo de comportamento Python dá zero diferença em 6 cenários, e as 15 execuções Gênesis de Python e as 15 de JavaScript repetem os ticks anteriores.

Todas as tabelas comparam programas escritos para cada linguagem. Elas medem viabilidade e tempo simulado; não isolam o efeito do modelo de custo.

## Chefes

Mesmo kit, bolsa e nível da 14.1, sementes 41–50. `BOSS_JAVA=1 npx vitest run bossesJava` → `benchmarks/bosses-14.2.json`.

| Chefe     | Família       | Python       | JavaScript   | Java         |
| --------- | ------------- | ------------ | ------------ | ------------ |
| Rei       | corpo a corpo | 10/10, 2.497 | 0/10, 4.261  | 10/10, 3.643 |
| Rei       | escudo        | 10/10, 3.525 | 10/10, 2.782 | 10/10, 3.033 |
| Rei       | magia         | 10/10, 1.940 | 10/10, 1.588 | 10/10, 1.193 |
| Rei       | híbrida       | 10/10, 2.087 | 10/10, 1.758 | 10/10, 2.000 |
| Imperador | corpo a corpo | 10/10, 4.912 | 10/10, 3.447 | 10/10, 3.718 |
| Imperador | escudo        | 10/10, 3.109 | 10/10, 3.138 | 10/10, 2.694 |
| Imperador | magia         | 10/10, 3.442 | 10/10, 3.024 | 10/10, 2.308 |
| Imperador | híbrida       | 10/10, 2.938 | 10/10, 2.564 | 10/10, 2.213 |
| Hidra     | corpo a corpo | 10/10, 5.743 | 10/10, 3.307 | 10/10, 3.052 |
| Hidra     | escudo        | 10/10, 4.832 | 10/10, 3.380 | 10/10, 2.893 |
| Hidra     | magia         | 10/10, 3.539 | 10/10, 2.501 | 10/10, 2.245 |
| Hidra     | híbrida       | 10/10, 3.317 | 10/10, 2.924 | 10/10, 3.740 |

Cada célula traz vitórias e média de ticks. O 0/10 do JavaScript é o porte literal, mantido como controle; a tática revisada da 14.1 vence. As sementes 201–203 são conferidas em toda execução do Vitest.

### Janela de reação

`SLIME_MELEE=1 npx vitest run slimeMelee` → `benchmarks/slime-melee-14.2.json`. Rei, corpo a corpo, semente 41. A janela normal tem 90 ticks entre anúncio e impacto.

| Programa                  | Vitórias (20 sementes) | Anúncio até o primeiro movimento, nos oito primeiros avisos |
| ------------------------- | ---------------------- | ----------------------------------------------------------- |
| JavaScript, porte literal | 0                      | 86 a 142 ticks nos sete avisos com resposta                 |
| JavaScript, tática 14.1   | 20                     | 27 a 81 ticks                                               |
| Java                      | 20                     | 46 a 97 ticks                                               |

O programa Java ainda chega tarde em parte dos avisos e recebe 394 de dano por luta. A medição antecipada definiu o desenho: o reflexo confere só a área que cobre o herói, em vez de montar o conjunto de todas as áreas.

## Minotauro e masmorras

`explorersJava.test.ts` sai da Cripta, mapeia as Cavernas e volta, e busca o baú do Labirinto do Minotauro em seis sementes fixas, com DFS, BFS e as regras D. `exploreWeightedJava` herda o explorador e troca só a busca:

| Bioma, semente | Dijkstra: expansões | A\*: expansões | Dijkstra: ticks | A\*: ticks |
| -------------- | ------------------- | -------------- | --------------- | ---------- |
| Cripta 1       | 19                  | 19             | 6.329           | 6.353      |
| Cripta 2       | 1.240               | 968            | 125.516         | 115.920    |
| Cripta 3       | 55                  | 55             | 18.490          | 18.558     |
| Cristal 1      | 380                 | 314            | 46.725          | 46.135     |
| Cristal 2      | 60                  | 60             | 21.300          | 21.375     |
| Cristal 3      | 144                 | 133            | 22.309          | 22.411     |

## Abismo, estratégia D

| Sementes | Dificuldade     | Alvo  | Derrota                | Abandono      |
| -------- | --------------- | ----- | ---------------------- | ------------- |
| 1–10     | Clássica (8)    | 9/10  | 1 (semente 5, andar 8) | 0             |
| 1–10     | Resistência (6) | 10/10 | 0                      | 0             |
| 101–110  | Clássica (8)    | 8/10  | 0                      | 2 (101 e 110) |
| 101–110  | Resistência (6) | 9/10  | 0                      | 1 (110)       |

Nas sementes 101–110, a 14.1 mediu 7/10 e 7/10 em Python e 4/10 e 5/10 em JavaScript. O programa Java tem regras que os outros não têm: abrigo antes de planejar, estado real das placas e lava só como último recurso. A vantagem vem dessas regras, não da classe.

## Arena e Boss Rush, família H, sementes 1–10

| Cenário                | Python | JavaScript | Java  |
| ---------------------- | ------ | ---------- | ----- |
| Arena clássica         | 10/10  | 10/10      | 10/10 |
| Arena resistência      | 10/10  | 10/10      | 10/10 |
| Arena mestre           | 0/10   | 10/10      | 10/10 |
| Boss Rush clássico     | 10/10  | 10/10      | 10/10 |
| Boss Rush resistência  | 0/10   | 0/10       | 0/10  |
| Boss Rush mestre       | 0/10   | 0/10       | 10/10 |
| Arena mestre, equipe 4 | 10/10  | 10/10      | 10/10 |
| Rush mestre, equipe 4  | 10/10  | 10/10      | 10/10 |

O Rush mestre solo só foi vencido em Java. Como as lutas são determinísticas e sensíveis ao instante da decisão, dez sementes com o mesmo resultado não provam superioridade geral. O caso foi registrado em [cross-language-balance-debt.md](cross-language-balance-debt.md) para a 14.8, sem ajuste.

## Gênesis

| Modalidade   | Semente 7 | Semente 11 | Semente 13 |
| ------------ | --------- | ---------- | ---------- |
| Aprendiz     | 23.621    | 23.621     | 23.621     |
| Especialista | 720.049   | 713.649    | 718.049    |
| Mestre       | 738.449   | 731.649    | 736.049    |
| Absoluto     | 1.107.649 | 1.093.649  | 1.102.449  |
| Resistência  | 1.379.433 | 1.367.833  | 1.364.633  |

Absoluto 101–110: 1.102.049, 1.112.449, 1.094.849, 1.105.649, 1.101.649, 1.094.849, 1.091.249, 1.107.649, 1.092.449 e 1.090.849 ticks. As 25 execuções foram aprovadas, com zero intervenções. No Absoluto e na Resistência, 32 agentes ficaram ativos nas janelas de 180 mil e 360 mil ticks, sem compras tardias, com a falha injetada recuperada. Os ticks ficam entre os de Python e os de JavaScript. Dados em `benchmarks/genesis-java-14.2.jsonl`.
