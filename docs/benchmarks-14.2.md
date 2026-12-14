# Benchmarks da 14.2

Máquina de desenvolvimento, Windows 11, Node 24.13.1. Tempo real varia com a máquina; ticks não.

## Regressão contra a pré-14.2

`node tools/ab-compare.mjs tools/ref/pre-14.2.cjs tools/ref/post-14.2.cjs 4 docs/benchmarks/ab-14.2.json` e `ab-compare-javascript.mjs`, intercalados, com a máquina livre.

| Cenário Python         | Pré (ms) | Pós (ms) | Variação |
| ---------------------- | -------- | -------- | -------- |
| cpu_loop_1x1           | 5,74     | 5,97     | +3,9%    |
| slime_1x1              | 31,10    | 31,19    | +0,3%    |
| patrol_3x3             | 11,12    | 10,97    | −1,3%    |
| patrol_8x8             | 7,98     | 7,92     | −0,7%    |
| collections_8x8        | 2,07     | 2,05     | −0,8%    |
| economia_agua_1x1      | 45,91    | 46,02    | +0,2%    |
| economia_energia_3x3   | 15,21    | 15,21    | 0,0%     |
| economia_criaturas_2x2 | 4,87     | 4,86     | −0,3%    |
| treino_slime           | 15,63    | 15,58    | −0,4%    |
| habilidades_treino     | 9,26     | 9,25     | 0,0%     |
| efeitos_periodicos     | 27,67    | 27,80    | +0,5%    |
| crafting_ciclo         | 16,48    | 16,48    | 0,0%     |

| Cenário JavaScript | Pré (ms) | Pós (ms) | Variação |
| ------------------ | -------- | -------- | -------- |
| preparo            | 0,322    | 0,320    | −0,8%    |
| cpu                | 34,594   | 33,660   | −2,7%    |
| callbacks          | 73,473   | 73,841   | +0,5%    |
| patrulha           | 20,968   | 21,032   | +0,3%    |
| economia           | 9,064    | 9,169    | +1,1%    |

Nenhuma variação passa de 5%. A maior é `cpu_loop_1x1`, com +3,9%; uma rodada anterior, com o mesmo código Python, deu −2,9%, o que indica ruído. `compare-runtime-behavior.mjs` encontra zero diferença em 6 cenários.

## Java × JavaScript

`BENCH142=1 npx vitest run bench141` → `benchmarks/bench-14.2.json`.

| Cenário                 | Java: ms | Java: ticks | JavaScript: ms | JavaScript: ticks |
| ----------------------- | -------- | ----------- | -------------- | ----------------- |
| CPU, laço numérico      | 90,4     | 70.002      | 74,4           | 70.002            |
| Funções                 | 35,8     | 16.252      | 43,1           | 18.753            |
| Recursão                | 46,8     | 7.983       | 61,6           | 9.579             |
| Objetos                 | 28,2     | 4.728       | 28,1           | 4.279             |
| Herança                 | 46,9     | 18.753      | —              | —                 |
| Arrays                  | 27,7     | 8.230       | 115,0          | 13.587            |
| Map e Set               | 20,9     | 4.053       | 17,9           | 4.504             |
| Exceções                | 23,4     | 5.502       | —              | —                 |
| Produção, 200 mil ticks | 21,0     | 200.000     | 23,1           | 200.000           |

Preparar a Cripta (17.016 caracteres), com análise completa de tipos, leva 6,3 ms. JavaScript não tem classes no perfil, por isso duas linhas ficam sem par.

## Guilda de 32 agentes, 600 mil ticks

| Medida                                                | Valor                                  |
| ----------------------------------------------------- | -------------------------------------- |
| Erros                                                 | 0                                      |
| Agentes ativos em todas as 12 janelas                 | 32                                     |
| Gelatina por janela de 50 mil ticks                   | 297 a 316                              |
| Tempo por janela                                      | 826 a 1.072 ms                         |
| Memória do processo nas amostras                      | 65 a 159 MiB, sem crescimento contínuo |
| Travas, tarefas, células e reservas presas após parar | 0                                      |

## Otimizações feitas durante a validação

- A contagem de instruções somava trabalho interno e mostrava 3,5 vezes o valor do JavaScript. Passou a contar passos entregues ao agendador.
- Leitura de local, campo e índice, aritmética e cobrança de custo deixaram de criar geradores intermediários.
- O painel de variáveis montava a árvore de filhos de cada coleção e descartava o resultado. Agora monta só o resumo. Junto com a memória de nomes de tipo, o contrato `cartografia-criptas` caiu de 3.451 para 1.729 ms. A mesma correção na VM JavaScript levou o contrato de 2.205 para 1.122 ms. Os dois estouravam o prazo de 5 s do Vitest sob carga paralela; o prazo não foi alterado.
