# Equivalência de gameplay

Compare programas com mesma seed, estado inicial e comando de entrada. Registre operação semântica, argumentos validados, custo físico, eventos, relógio, RNG, estado final e recompensas. Compare custo computacional separadamente por versão. A equivalência entre runtimes exige a mesma sequência de ações observáveis quando os programas oferecem o mesmo trabalho ao motor e executam em intervalos equivalentes. Regras dependentes do tempo podem produzir efeitos diferentes para programas com custo computacional diferente.

Na implementação 14.0 a referência é a própria campanha Python antes da refatoração. Os oráculos incluem fixtures de teste, uma referência de performance empacotada, resultados por seed do Gênesis, a jornada da Torre e as soluções de referência do Juiz. `runtimeContract.test.ts` compara o despacho Python com o despacho semântico e confere o agendador com dois tamanhos de lote. Replays com checkpoints repetem os mesmos comandos e acusam diferenças por parte do mundo.

Uma futura matriz pode comparar ataque, coleta, movimento, impulso de mana, crafting, retorno de masmorra, mensagem, lock e reserva em sequência, com casos de erro e de acesso parcial pela percepção. Casos educacionais ficam indexados por contrato e versão. Fontes de referência e testes sintáticos são específicos da linguagem. Registros de uma linguagem só podem ser reproduzidos no runtime compatível.

## Python × JavaScript (14.1)

A primeira comparação real entre duas linguagens está em [javascript-equivalence.md](javascript-equivalence.md): nível A pelo primeiro ataque e pelas 339 operações, nível B por 50 contratos, Torre e cinco modalidades Gênesis, nível C pelas métricas de contrato e do Absoluto.

Conclusão da 14.1: matriz de operações por família (`operationMatrix.test.ts`), chefes, Abismo, Arena e Rush lado a lado (`balance-14.1.md`), jornada JS completa até o New Game+ (`session.journeyJavaScript.test.ts`) e grimório JS para as 141 tecnologias (`multilingual-education.md`).

## Java (14.2)

As três linguagens passam pela mesma matriz de operações, pelos mesmos 50 contratos, pela Torre, pelas cinco modalidades Gênesis e pela jornada tradicional. Tabela em [java-equivalence.md](java-equivalence.md). Há uma diferença de momento: o compilador Java recusa antes da execução parte das chamadas que Python e JavaScript recusam ao executar. Nenhum dos casos tem efeito no mundo.

## C# (14.3)

A matriz de 12 famílias e a varredura das 339 operações comparam os quatro runtimes. Os cenários separam custo da VM, tempo físico do jogo e tempo real medido. [Equivalência C#](csharp-equivalence.md) · [Balanceamento 14.3](balance-14.3.md)
