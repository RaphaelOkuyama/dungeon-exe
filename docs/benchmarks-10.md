# Benchmarks da implementação 10

Todas as medições foram feitas na mesma máquina Windows com Node, sem outro trabalho pesado em paralelo. Os arquivos brutos estão em `docs/benchmarks/`.

## 1. Ferramentas desligadas: A/B contra a 09

Os bundles `tools/ref/pre-10.cjs` (congelado antes de qualquer mudança) e `tools/ref/post-10.cjs` (código final) rodaram com `tools/ab-compare.mjs`: 3 rodadas intercaladas, 7 amostras de 600 ms por cenário. A unidade é milhões de ticks simulados por segundo. [Saída](benchmarks/ab-10.txt) · [JSON](benchmarks/ab-10.json)

| Cenário                | pré-10 | pós-10 | Variação |
| ---------------------- | -----: | -----: | -------: |
| cpu_loop_1x1           |   6,09 |   5,98 |    −1,8% |
| slime_1x1              |  33,13 |  31,79 |    −4,0% |
| patrol_3x3             |  11,84 |  11,52 |    −2,7% |
| patrol_8x8             |   8,74 |   8,53 |    −2,4% |
| collections_8x8        |   2,14 |   2,05 |    −4,4% |
| economia_agua_1x1      |  50,18 |  48,34 |    −3,7% |
| economia_energia_3x3   |  16,17 |  15,75 |    −2,6% |
| economia_criaturas_2x2 |   5,31 |   5,18 |    −2,5% |
| treino_slime           |  17,31 |  16,27 |    −6,0% |
| habilidades_treino     |  10,11 |   9,71 |    −4,0% |
| efeitos_periodicos     |  29,52 |  28,51 |    −3,4% |
| crafting_ciclo         |  17,41 |  16,86 |    −3,2% |

Há uma regressão real de 2–4%, e `treino_slime` chegou a 6,0% nesta rodada. Um A/A (`pre-10` contra ele mesmo, 2 × 5 × 400 ms) variou entre −1,9% e +4,2%.

Investigação por bisecção, com bundles temporários já apagados:

| Variante                                                                                           | Faixa contra pré-10                                     |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Código final antes do ajuste                                                                       | −1,7% a −6,4%                                           |
| Chamada ao host em caminho direto (aplicado: `Set` para os nomes do laboratório, sem camada extra) | sem efeito mensurável (−2,2% a +4,2% contra a anterior) |
| Sem as verificações da sonda (`probe !== null`)                                                    | −1,6% a −5,5%                                           |
| Sem nenhum gancho (sonda, `enter/leave`, captura da pilha de erro, verificação de pausa)           | −2,7% a −6,0%                                           |

Conclusão: os ganchos do depurador custam no máximo 1–2%. O resto (~3%) vem de mudanças estruturais que a bisecção não isolou. As candidatas são `binop/cmp/index` levadas ao escopo do módulo, os campos novos da `Session` e o tamanho do bundle. Isso continua como pendência: o desvio passa de 5% em 1 dos 12 cenários.

## 2. Custo por modo com ferramentas ligadas

`BENCH10=1 npx vitest run apps/game/src/balance/bench10.test.ts`: 4 aventureiros, 60 000 ticks, 76 868 instruções, mediana de 7 repetições intercaladas. O estado final, sem a lista de objetivos, foi **idêntico** nos seis modos. [Tabela](benchmarks/modes-10.md)

| Modo                                                | Mediana (ms) | Ticks/s | vs. desligado |
| --------------------------------------------------- | -----------: | ------: | ------------: |
| ferramentas desligadas                              |        158,6 | 378 411 |            0% |
| depurador armado (condição falsa em toda instrução) |        167,2 | 358 956 |         +5,4% |
| watches (3 expressões)                              |        166,3 | 360 875 |         +4,9% |
| profiler                                            |        178,3 | 336 519 |        +12,4% |
| diagnóstico                                         |        165,3 | 363 012 |         +4,2% |
| gravação + checkpoints a cada 1 000 ticks           |        165,5 | 362 510 |         +4,4% |

Ressalva: todos os modos, menos "desligado", montam um snapshot a cada 500 ticks, como faz o worker. Cerca de 4 pontos percentuais de cada linha vêm desse snapshot, não da ferramenta.

## 3. Autossuficiência industrial

`BENCH10=1 npx vitest run apps/game/src/balance/selfsuff10.test.ts`: 8 aventureiros, 15 instalações, 30 minutos de jogo (180 000 ticks) e as sementes 29 e 71. As estratégias B/F/G/H são as da 09; "despesas limitadas" e "autossuficiente" são novas. A economia não foi alterada.

Uma política é sustentável quando há entregas no último terço da janela e os estoques de gelatina, ossos e cristais e o saldo de moedas não caem nesse terço. [Tabela](benchmarks/selfsuff-10.md) · [JSON](benchmarks/selfsuff-10.json)

| Política            | Entregues | No último terço | Δ moedas | Lotes no fim                         | Sustentável |
| ------------------- | --------: | --------------: | -------: | ------------------------------------ | :---------: |
| sem coordenação     |         0 |               0 |     +205 | READY 15, WAITING_OUTPUT 3, QUEUED 9 |     não     |
| demanda e reservas  |        42 |               0 |  +11 565 | READY 18                             |     não     |
| controle de energia |       303 |               0 |  +11 626 | WAITING_ENERGY 9, QUEUED 9           |     não     |
| compra intensiva    |       324 |               0 |   −9 688 | WAITING_ENERGY 9, QUEUED 12          |     não     |
| despesas limitadas  |       324 |               0 |   +8 240 | WAITING_ENERGY 9, QUEUED 12          |     não     |
| autossuficiente     |        42 |               0 |  +12 031 | READY 2                              |     não     |

Nenhuma das seis políticas é sustentável com as regras atuais. As causas foram medidas, não presumidas:

- **Energia**: nas políticas G/H a energia chega a 8 e nove lotes ficam em `WAITING_ENERGY` desde ~60 000 ticks. Uma sonda de 40 000 ticks com a estratégia G mostrou isso.
- **Saturação do material refinado**: o gel concentrado para em 42/42 (`get_material_capacity(Material.gel)`). Sem consumidor, a refinaria para. Isso explica as 42 entregas de "demanda e reservas" e de "autossuficiente".
- As duas sementes deram resultados quase iguais, porque a base preparada é a mesma e a semente só muda o mundo de combate.

A medição reproduz os números da 09 (0 / 42 / 303 / 324 / −9 688). Fechar o ciclo exige consumir o intermediário e repor energia. Isso é tarefa de estratégia ou de balanceamento futuro e não foi feito aqui.

## 4. Jornada legítima

`runtime/session.journey10.test.ts`, semente 7: a campanha nova chegou a Depurador, Profiler e Laboratório no tick **141 600**, com 14 techs, nível 27 e moedas obtidas só por código. Nesse ponto houve a primeira parada sem custo, o profiler terminou e um teste unitário rodou numa cópia da campanha. O estado da campanha ficou byte a byte igual depois do Laboratório.

## 5. Bundle

Ver `benchmarks/build-10.txt`. O Laboratório é carregado sob demanda: tela de ~30 kB, CSS de ~1,8 kB e worker próprio de ~378 kB. A Biblioteca tem ~4,5 kB. O pacote principal continua em ~6,5 MB, o mesmo aviso da 09, dominado pelo Monaco.
