# Determinismo Java

`npx vitest run Determinism` roda 17 cenários por linguagem. Cada cenário passa por seis variantes: lotes de 1, 7, 50 e 997 ticks, instrumentação (profiler e instantâneo a cada lote) e replay no Laboratório. Todas precisam chegar ao mesmo estado de mundo no mesmo tick.

Resultado: 17/17 em Java e 17/17 em JavaScript. Os números JavaScript são idênticos aos gravados antes da 14.2 (`pre-14.2-determinism.json`).

| Cenário            | Java: tick | Java: passos | JavaScript: tick | JavaScript: passos |
| ------------------ | ---------- | ------------ | ---------------- | ------------------ |
| Produção           | 12.000     | 523          | 12.000           | 648                |
| Criaturas          | 3.506      | 111          | 3.519            | 124                |
| Fabricação         | 12.000     | 521          | 12.000           | 644                |
| Rei, magia         | 1.710      | 1.243        | 1.933            | 1.420              |
| Imperador, magia   | 2.308      | 1.705        | 3.024            | 2.293              |
| Hidra, magia       | 2.245      | 1.784        | 2.501            | 1.853              |
| Rei, defesa        | 1.701      | 843          | 2.188            | 1.274              |
| Imperador, defesa  | 2.694      | 1.434        | 3.138            | 1.946              |
| Hidra, híbrido     | 3.740      | 2.346        | 2.924            | 1.924              |
| Labirinto          | 12.000     | 10.531       | 12.000           | 11.028             |
| Cripta             | 12.000     | 10.832       | 12.000           | 11.248             |
| Caverna de Cristal | 341        | 303          | 261              | 223                |
| Abismo             | 1.076.573  | 10.268       | 1.076.573        | 10.543             |
| Arena              | 319        | 241          | 408              | 286                |
| Boss Rush          | 6.303      | 4.789        | 7.191            | 5.318              |
| Guilda, mensagens  | 1.962      | 259          | 1.981            | 292                |
| Guilda, tarefas    | 12.000     | 1.344        | 12.000           | 1.661              |

O Abismo parte do relógio da campanha da 09.

## Fontes de variação eliminadas

- Sem relógio, sorteio ou identidade do sistema: `Math.random`, `currentTimeMillis` e `nanoTime` não existem.
- Coleções baseadas em hash percorrem a ordem de inserção.
- `hashCode` de identidade é um contador da execução.
- `Arrays.sort` e `List.sort` são estáveis. `PriorityQueue` usa um heap próprio, com a mesma ordem em qualquer lote.
- Uma pausa do depurador custa zero ticks e acontece antes do comando.

Dados: `docs/benchmarks/determinism-java-14.2.json`.
