# Determinismo Go

A matriz cobre 18 cenários em seis modos: os 17 das outras linguagens e `goroutines`: três goroutines calculam somas e as entregam por um canal sem buffer; a principal recebe com `select` e ataca e coleta entre as entregas. Lotes de 12.000 ticks servem de referência; lotes de 1, 7, 50 e 997 e a reexecução no Laboratório têm de repetir tick e mundo. [18 cenários × 6 modos](benchmarks/determinism-go-14.4.json)

O agendador de goroutines é parte do estado da execução: fila FIFO, preempção a cada 200 unidades de trabalho e nenhum relógio real. O mesmo programa produz sempre a mesma intercalação, em qualquer lote.

A guilda executou 32 agentes Go por 600.000 ticks. As doze janelas mantiveram 32 ativos, zero erros e zero tarefas pendentes. A parada deixou zero locks, tarefas, casas e reservas. O heap após GC oscilou entre 72 e 180 MB sem tendência de crescimento: a última janela ficou em 131 MB, abaixo do pico da sétima. [Guilda](benchmarks/guild-go-prolonged-14.4.json)
