# Dívida de balanceamento entre linguagens para a 14.8

Python, JavaScript, Java, C, C++, Go, Rust e C# usam o mesmo motor autoritativo por desenho. Cada runtime pode cobrar ticks computacionais diferentes para decidir quando chamar uma operação. O custo físico da operação e os atributos da classe são compartilhados.

## Diferenças observadas na estabilização

- **Rei dos Slimes.** O porte literal perdeu 20/20 no JavaScript e venceu 20/20 no Python, com o mesmo kit e as mesmas seeds. A tática JavaScript que prioriza ameaças e consulta cada área anunciada sob demanda venceu 20/20 usando dano físico. Na seed 41, a primeira janela normal tinha 90 ticks. Após perceber a ameaça, o porte JS levou 105 ticks até o primeiro movimento, dos quais 93 computacionais. A tática nova respondeu em 27 ticks, dos quais 23 computacionais. O total de dano baixou de 567 para 59. A estratégia nova prova viabilidade, enquanto o porte literal continua como controle temporal. [Traço completo](benchmarks/slime-melee-14.1-stabilization.json)
- **Abismo D.** O JavaScript melhora de 3/10 para 6/10 na clássica e 7/10 na resistência nas seeds 1–10. Nas seeds independentes 101–110, o JavaScript alcança 4/10 e 5/10, contra 7/10 e 7/10 em Python. Abandono em andares com mecanismos e dano de armadilhas são resultados observáveis. A comparação envolve implementações manuais e ordem de percepção diferente. Os dados ainda não isolam a contribuição do custo simulado nesses abandonos. [Resultados por dificuldade](balance-14.1.md)
- **Arena Mestre solo e Boss Rush.** A assimetria histórica da Arena Mestre solo e as dificuldades de Boss Rush resistência e mestre permanecem na matriz da 14.1. Preservar os casos solo e de equipe ao testar a 14.8. [Matriz anterior](report-14.1.md)
- **Tempo real.** O benchmark de callbacks da VM mede custo de computador. O valor histórico aproximado de 10 µs por callback é dependente do cenário e do hardware. Os ticks computacionais, os ticks da API e a latência real precisam de colunas separadas. [Medições](benchmarks-14.1.md)

## Critérios da comparação na 14.8

1. Fixar seed, conhecimentos, equipamentos, nível, atributos, recursos, escalonamento, versão do motor e janela máxima. Comparar um porte literal e uma estratégia idiomática em cada linguagem. Separar seeds de ajuste e avaliação.
2. Medir em cada ataque o anúncio, a primeira percepção, a decisão, o impacto, o cooldown restante, a posição, o dano e a origem da derrota. Guardar a ordem dos sensores e a contabilidade de ticks computacionais e físicos em separado.
3. No Abismo, registrar dificuldade, andares, objetivo, extração, sobrevivência, modificadores, recursos e estado de resolução dos mecanismos, além de tempo e instruções. Comparar contagem de instruções dentro da mesma família de runtime e ticks entre runtimes.
4. Reexecutar em diferentes lotes e por replay. Pode haver diferença de decisão entre linguagens. A mesma fonte, seed, versão e modelo de custo devem reproduzir a execução dentro da linguagem.
5. Preservar a semântica de cada linguagem, a API compartilhada, as restrições de percepção e os atributos das classes durante as comparações. A avaliação de qualquer mudança global de custos pertence à 14.8.

## Medições da 14.2 (Java)

Nada foi ajustado. Os números estão em [balance-14.2.md](balance-14.2.md).

- **Rei, corpo a corpo.** Java vence 20/20 com o mesmo desenho que perde 20/20 no porte literal JavaScript. O programa Java confere só a área sobre o herói e responde em 46 a 97 ticks dentro de uma janela de 90.
- **Boss Rush mestre solo.** Java vence 10/10; Python e JavaScript, 0/10. A luta é determinística e depende do instante de cada decisão. Comparar na 14.8 com o mesmo algoritmo nas três linguagens e com atrasos artificiais de decisão, antes de mexer em qualquer custo.
- **Boss Rush resistência solo.** 0/10 nas três linguagens, sempre na segunda etapa. Pode ser limite do conteúdo, e não da linguagem.
- **Arena mestre solo.** Python 0/10; JavaScript e Java 10/10.
- **Abismo D, sementes 101–110.** Alvo na clássica: Python 7, JavaScript 4, Java 8. Na resistência: 7, 5 e 9. O programa Java tem três regras a mais (abrigo, estado das placas e lava em último caso). Portá-las para Python e JavaScript é condição para comparar linguagens.
- **Chamada de método.** Uma chamada custa perto de 4 ticks em Java. Programas com muitos métodos pequenos pagam mais que os escritos em linha. Codificar células como inteiros compensou; um jogador iniciante não fará isso.
- **Hidra, híbrida.** Java é a mais lenta das três (3.740 ticks), embora seja a mais rápida nas outras famílias contra a Hidra.

## Medições da 14.3 (C#)

- **Rei, corpo a corpo.** C# venceu 20/20 nas duas faixas de seeds. Da leitura da primeira área até o movimento foram 24 ticks na seed 41, dos quais 22 computacionais. A janela de 90 ticks abriu no 419.
- **Chefes.** C# venceu as 120 combinações de chefe, família tática e seed. Na Hidra, corpo a corpo e defesa deixaram 103 PV no menor resultado, enquanto magia e híbrido deixaram 198 PV.
- **Boss Rush Resistência solo.** C# venceu 10/10 com a política por resistências, reação e suprimentos da 14.3. Com a família H, as outras três linguagens ficam em 0/10. A família MA de Python vence 10/10, então o modo não depende da linguagem. A comparação justa exige portar a mesma política. A diferença observada combina algoritmos e relógios de computação. [Medições](balance-14.3.md)

## Medições da 14.4 (Go)

Nenhum custo do motor ou dificuldade mudou. As políticas Go são portes das C# (`fightGo`, planejador do Abismo, Gênesis).

- **Chefes.** Go venceu 120/120 combinações nas seeds 41–50. Corpo a corpo e defesa tiveram resultados idênticos: a única diferença entre as duas políticas (cura por magia abaixo de metade da vida, depois das poções) não foi acionada.
- **Arena e Boss Rush solo, família H.** Go venceu 10/10 em Arena mestre, Boss Rush mestre e Boss Rush resistência. Com a mesma família, Python, JavaScript e Java ficavam em 0/10 no Boss Rush resistência. A diferença vem do porte da política C#, não da linguagem.
- **Abismo D.** Seeds 1–10: 9/10 na clássica e 10/10 na resistência. Seeds 101–110: 8/10 e 9/10. O explorador genérico sem planejador extraía só 4/40; o porte do planejador C# resolveu a diferença.
- **Custo de CPU.** `go-ast-1` ficou entre 0,93× (laço) e 1,45× (recursão) dos ticks de Java e C#. Uma versão anterior cobrava só por instrução e deixava Go 2,8× mais barato; foi corrigida antes das matrizes finais.

## Medições da 14.5 (C)

Nenhum custo do motor ou dificuldade mudou. As políticas C são portes fiéis das Go. [Relatório](report-14.5.md)

- **Rei e Imperador, corpo a corpo e defesa.** C perdeu 0/10 nas quatro combinações nas seeds 41–50; Go venceu 10/10 com o mesmo desenho. A escolha de alvo compara o tipo com `type != NULL && strcmp(type, …) == 0`. Em `c-ast-1`, essa leitura custa cerca de 14 ticks por inimigo, contra cerca de 5 em Go (medição do autor das estratégias). Com uma checagem de `NULL` em vez de duas, o Rei passa a 10/10; o Imperador continua perdendo. A estratégia ficou fiel à Go e nada foi ajustado. É a mesma família de dívida do Rei em JavaScript na 14.1: o mesmo comportamento cai em ticks diferentes. [Chefes](benchmarks/bosses-c-14.5.json)
- **Boss Rush mestre solo.** C 0/10, Go 10/10. A etapa do Imperador levou 6.920 ticks e 234 de dano em C, contra 2.466 e 56 em Go; o herói morre depois para a Hidra. Arena mestre e Rush resistência solo: 10/10. Em grupo de quatro, 20/20, com 1.500 e 4.000 ticks (Go: média de 1.050 e 3.500). [Solo](benchmarks/arena-rush-c-14.5.jsonl) · [Grupo](benchmarks/arena-party-c-14.5.jsonl)
- **Abismo D.** 36/40, o mesmo resultado de Go por faixa de seeds, com 9,4% menos ticks na clássica e 10,5% menos na resistência. [Abismo](benchmarks/abyss-c-14.5.jsonl)
- **Gênesis.** 25/25. Os ticks de C ficaram entre 0,8% abaixo e 2,9% acima dos de Go na mesma seed e modo. [Gênesis](benchmarks/genesis-c-14.5.txt)
- **Coleções.** No benchmark `arrays`, C gastou 21.714 ticks, contra 3.313 em Go, 8.230 em Java e 13.587 em JavaScript; o `qsort` roda o comparador do jogador na VM. Em `objetos`, 5.407 contra 3.828 em Go. Comparar com o mesmo algoritmo na 14.8 antes de mexer em custos. [Benchmark](benchmarks/bench-14.5.json)

## Medições da 14.6 (C++)

Nenhum custo do motor ou dificuldade mudou. As políticas C++ são portes das C, com contêineres da biblioteca onde o C usava arrays. [Relatório](report-14.6.md)

- **Rei dos Slimes, corpo a corpo e defesa.** C++ 0/10 nas duas combinações (seeds 41–50). O Imperador, que derrotava o C, venceu 10/10 em C++. Total 100/120, contra 80/120 em C e 120/120 em Go. [Chefes](benchmarks/bosses-cpp-14.6.json)
- **Boss Rush mestre solo.** 0/10, como C. Arena mestre e Rush resistência solo 10/10; grupo de quatro 20/20 com 1.050 e 3.500 ticks, iguais aos de Go. [Solo](benchmarks/arena-rush-cpp-14.6.jsonl) · [Grupo](benchmarks/arena-party-cpp-14.6.jsonl)
- **Abismo D.** 36/40, igual a C e Go. [Abismo](benchmarks/abyss-cpp-14.6.jsonl)
- **Gênesis.** 25/25. Os ticks ficaram entre 2,4% abaixo e 8,0% acima dos de C na mesma seed e modo. O primeiro porte do explorador usava `std::map` e `std::set` e perdia a janela do labirinto na seed Absoluto 104. Com vetores, como no C, passou. [Gênesis](benchmarks/genesis-cpp-14.6.txt)
- **Coleções.** `std::sort` ordena 900 inteiros em 5.567 ticks (C 21.714 com `qsort`). `std::map` mais `std::set` com 900 inserções custam 7.096 ticks, contra 3.378 em C com arrays e 2.702 em Go. [Benchmark](benchmarks/bench-14.6.json)

## Medições da 14.7 (Rust)

Nenhum custo do motor ou dificuldade mudou. As políticas Rust são portes seguros das políticas Go/C/C++ usando `struct` + `impl` com `&mut self` (sem estado global mutável). [Relatório](report-14.7.md)

- **Chefes.** Rust venceu 120/120 nas seeds 41–50 (10/10 em Rei dos Slimes, Imperador Esqueleto e Hidra Ancestral nos quatro estilos). [Chefes](benchmarks/bosses-rust-14.7.json)
- **Arena e Boss Rush.** Solo 30/30 (Arena mestre 10/10, Rush resistência 10/10, Rush mestre 10/10); grupo de quatro 20/20 (Rush mestre em 3.000 ticks). [Solo](benchmarks/arena-rush-rust-14.7.jsonl) · [Grupo](benchmarks/arena-party-rust-14.7.jsonl)
- **Abismo D.** 36/40 (clássica: 9/10 em 1–10 e 8/10 em 101–110; resistência: 10/10 em 1–10 e 9/10 em 101–110), igual a Go, C e C++. [Abismo](benchmarks/abyss-rust-14.7.jsonl)
- **Gênesis.** 25/25 (cinco modos nas seeds 7, 11 e 13 + Absoluto 101–110, zero intervenções manuais, 32 agentes sustentáveis). [Gênesis](benchmarks/genesis-rust-14.7.txt)
- **Custo de CPU (`rust-ast-1`).** Em `cpu` (40.000 ticks vs 65.002 Go / 70.003 C / 80.002 C++) e `funcoes` (8.750 vs 13.752–18.752), `for i in 0..n` cobra menos nós por iteração que laços de três cláusulas. Calibrar todos os oito modelos de custo lado a lado na 14.8. [Benchmark](benchmarks/bench-14.7.json)
