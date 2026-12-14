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
