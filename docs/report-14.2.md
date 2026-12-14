# Relatório da implementação 14.2 — Java, classe Paladino

## 1. Estado A–H

Todos os incrementos foram concluídos. Tabela com evidências em [completion-14.2.md](completion-14.2.md).

## 2. Arquitetura e subconjunto

Java SE 21, com lexer, parser, compilador de tipos e VM próprios em `packages/scripting/src/java/`. O programa é analisado por inteiro e só executa se tipos, fluxo e conhecimento estiverem corretos. Não há JVM, tradução para outra linguagem nem dependência nova. O agendador, o host e o motor são os mesmos.

Classes, herança, interfaces, polimorfismo, sobrecarga, genéricos, boxing, coleções, lambdas para interfaces funcionais e exceções não verificadas fazem parte do perfil. Detalhes em [java-subset.md](java-subset.md), [java-runtime.md](java-runtime.md) e [java-type-system.md](java-type-system.md).

## 3. Cobertura semântica

290 casos comparados com o JDK 21.0.13: 207 de execução, 52 de tipagem, 12 de sintaxe e 19 fora do perfil. Todos coincidem. Quatro divergências encontradas durante a validação foram classificadas e corrigidas ([java-conformance.md](java-conformance.md)). A amostra não é uma certificação de conformidade.

## 4. Operações e ferramentas

- 339 operações registradas, com assinatura e alcançáveis por programa Java.
- 12 famílias comparadas em efeito com Python e JavaScript. As demais têm uso real em contratos, minijogos, chefes, Gênesis ou jornada, mas não uma comparação individual.
- Breakpoint condicional, Step Into/Over/Out, Watch, profiler, linha do tempo, grafo de espera, laboratório, juiz e replay funcionam com Java.

## 5. Educação

141 tecnologias com página Java e exemplo executado só com os pré-requisitos. 50 contratos aprovados com casos ocultos. Torre concluída até o andar 30 a partir de uma campanha nova. Mentor com diagnósticos próprios. Nenhuma tecnologia nova foi criada.

## 6. Combate, exploração, minijogos e endgame

- Três chefes em quatro famílias: 12/12 combinações com 10/10 vitórias.
- Criptas, cavernas e labirinto com DFS e BFS; rotas ponderadas com Dijkstra e A\*.
- Abismo D: 9/10 e 10/10 nas sementes 1–10; 8/10 e 9/10 nas sementes 101–110.
- Arena: 10/10 nas três dificuldades. Boss Rush: 10/10 no clássico e no mestre, 0/10 na resistência solo.
- Dez minijogos resolvidos e dez artefatos forjados por código.
- Provas do editor de desafios executadas com agentes Java.

Comparação completa em [balance-14.2.md](balance-14.2.md).

## 7. Gênesis

| Modalidade   | Sementes  | Aprovadas | Ticks                 |
| ------------ | --------- | --------- | --------------------- |
| Aprendiz     | 7, 11, 13 | 3/3       | 23.621                |
| Especialista | 7, 11, 13 | 3/3       | 713.649 a 720.049     |
| Mestre       | 7, 11, 13 | 3/3       | 731.649 a 738.449     |
| Absoluto     | 7, 11, 13 | 3/3       | 1.093.649 a 1.107.649 |
| Resistência  | 7, 11, 13 | 3/3       | 1.364.633 a 1.379.433 |
| Absoluto     | 101 a 110 | 10/10     | 1.090.849 a 1.112.449 |

Zero intervenções manuais em todas. Valores por semente em [balance-14.2.md](balance-14.2.md#gênesis).

## 8. Jornada tradicional

Semente 7, 25 etapas, do primeiro slime ao New Game+, só com código Java e sem injeção de recursos ou conhecimentos: 1.434.193 ticks, nível 81, três andares extraídos do Abismo e vitória na Arena. Dados em `benchmarks/journey-java-14.2.json`.

## 9. Segurança e determinismo

O código é dado interpretado. Reflexão, rede, arquivos, processos e relógio não existem na biblioteca. Limites, erros da API e cancelamento não são capturáveis. 17 cenários com seis variantes cada chegam ao mesmo estado ([java-determinism.md](java-determinism.md)).

## 10. Performance, memória e regressões

A/B contra a pré-14.2 em [benchmarks-14.2.md](benchmarks-14.2.md): de −1,3% a +3,9% em Python e de −2,7% a +1,1% em JavaScript, abaixo do limite de 5%. Gênesis Python e JavaScript (15 + 15) e o determinismo JavaScript repetem os ticks anteriores. A guilda Java de 32 agentes rodou 600 mil ticks sem erro, entre 65 e 159 MiB e sem recurso preso ao parar.

## 11. Testes

| Suíte                 | Aprovados | Reprovados | Ignorados |
| --------------------- | --------- | ---------- | --------- |
| Vitest                | 2.264     | 0          | 45        |
| Playwright, 1 worker  | 95        | 0          | 7         |
| Playwright, 4 workers | 95        | 0          | 7         |

Lint, typecheck, Prettier e build passam. Playwright roda com zero retries e rede externa bloqueada.

Os ignorados do Vitest são matrizes longas ligadas por variável de ambiente: balanceamento, benchmarks, Gênesis, jornadas e guilda prolongada. As de Java foram executadas à parte e estão nas seções 6 a 10. As matrizes de etapas anteriores (07 a 13) não foram refeitas, pois o motor não mudou. Os sete ignorados do Playwright são galerias antigas e uma medição de latência, também opcionais.

Duas falhas apareceram no caminho. O contrato `cartografia-criptas` estourou 5 s sob carga, primeiro em Java e depois em JavaScript. A causa era trabalho descartado na inspeção de variáveis; foi corrigida nas duas VMs, sem alterar o prazo.

## 12. Evidências visuais

27 imagens em `docs/screenshots/14.2-*`, em 1366×768, 1440×860 e 1920×1080.

| Origem                                    | Imagens                                                                                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Campanha criada do zero pela interface    | `criacao`, `paladino`, `saves`                                                                                                                  |
| Fixture: save preparado para abrir a tela | `fixture-academia-java`, `fixture-arena-java`, `fixture-depurador-java`, `fixture-editor-java`, `fixture-genesis-java`, `fixture-grimorio-java` |

A jornada até o New Game+ foi executada pelo motor, sem interface, e não tem capturas.

## 13. Limitações e pendências

- Recursos fora do perfil: [java-subset.md](java-subset.md).
- Boss Rush resistência solo sem vitória em nenhuma linguagem.
- Abandonos no Abismo nas sementes 101 e 110.
- As vantagens Java no Rush mestre e no Abismo vêm de programas diferentes e ficam para a 14.8 ([dívida](cross-language-balance-debt.md)).
- O explorador Java usa 17.016 dos 20.000 caracteres permitidos.

## 14. C#

Recomendação: seguir com C# na 14.3 por fatia vertical, com structs, genéricos reificados e captura de variáveis provados contra o .NET antes da VM. Reaproveitar a tabela de assinaturas e a aritmética de Java. Plano em [csharp-readiness.md](csharp-readiness.md).
