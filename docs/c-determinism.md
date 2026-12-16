# Determinismo C

A matriz C cobre 18 cenários: os 17 das outras linguagens e `ponteiros`. Nele, o programa monta uma lista ligada de 30 nós com `malloc`, percorre e libera cada nó com `free`, atacando e coletando entre as liberações, e publica a soma com `shared_set`. Cada cenário roda até 12.000 ticks em lotes de 5.000 como referência. Lotes de 1, 7 e 997, um lote de 50 com instrumentação de interface e a reexecução no Laboratório têm de repetir tick e mundo. [18 cenários × 6 variantes](benchmarks/determinism-c-14.5.json)

A matriz completa de `runtime/javascriptDeterminism.test.ts` passou 87/87: 17 cenários em JavaScript, Java e C# e 18 em Go e C.

A memória virtual é parte do estado da execução. Os ids dos blocos são sequenciais, os pseudo-endereços derivam deles e nada lê relógio ou endereço real. O mesmo programa produz os mesmos ponteiros, a mesma saída de `%p` e o mesmo heap em qualquer lote. [Memória](c-memory.md#alocação-e-determinismo)

A guilda executou 32 agentes C por 600.000 ticks. As doze janelas mantiveram 32 ativos, zero erros e zero tarefas pendentes. A parada deixou zero locks, tarefas, casas e reservas. O heap após GC oscilou entre 73 e 190 MB sem tendência de crescimento: o pico foi na quinta janela e a última ficou em 136 MB. [Guilda](benchmarks/guild-c-prolonged-14.5.json)
