# Balanceamento 13

Todos os números vêm de execuções reais do interpretador Python. Nenhuma jornada de campanha recebeu recursos injetados. Fixtures estão identificadas como tal.

## Abismo

Todas as medições usam o herói, o equipamento e os recursos da campanha legítima da 09 (nível 39, `docs/benchmarks/journey-09-world.json`). A fixture `portalWorld` marca as vitórias e o Portal. Todo o resto é Python real.

### Linha de base (medição anterior, preservada)

| Configuração                                                       | Estratégia | Seeds                                    | Extrações   |
| ------------------------------------------------------------------ | ---------- | ---------------------------------------- | ----------- |
| A0: explorador H da 07, sem preparo; conhecimentos `JOURNEY_TECHS` | H          | 1–10 clássica (8) e 1–10 resistência (6) | 1/10 e 5/10 |

Dados: `docs/benchmarks/abyss-13.jsonl`.

### Estratégias (`apps/game/src/balance/abyss13.ts`)

- **A — legado.** O H da 07 sem alterações. Todas as estratégias partem do mesmo preparo: fabricam até 4 antídotos, 6 poções superiores e 10 menores com os recursos da campanha.
- **B — preventivo.** Antídoto e poção por limiar antes de cada passo; não desce sem poções.
- **C — adaptativo.** B, mais a reação aos modificadores públicos (`get_abyss_modifiers`): janela de armadilha de 120 ticks e limiar de cura de 65%. Também não espera portão parado numa célula de armadilha ativa.
- **D — integrado.** C, mais combate híbrido contra o Minotauro (N da 07), Cura por habilidade e um resolvedor de espelhos (força bruta sobre até 2⁴ orientações).
- **E — especialista em profundidade.** D, mais a regra de parada no checkpoint: só desce com ≥ 90% de vida, ≥ 2 poções superiores e ≥ 1 antídoto.

O código passa a ser recuado com 1 espaço para caber no limite de 20.000 caracteres. Continua sendo Python válido.

### Investigação

O dano veio de armadilhas (≈ 80%) e de veneno (≈ 15%). O motivo não era a curva de dificuldade:

- O andar 1 do Abismo é uma Cripta comum, gerada pelo mesmo gerador da 07.
- Com o herói da 07 (todos os conhecimentos, nível 8), o H conclui 9/10 Criptas.
- Com o conjunto `JOURNEY_TECHS`, o mesmo H não conclui nenhuma das 4 seeds testadas (1, 2, 8 e 9) na Cripta comum.
- A diferença é `trap_disarm`. O H tenta desarmar com `interact`, que falha em silêncio sem o conhecimento.

O "conhecimento" é, portanto, um eixo da comparação justa. A versão de conhecimentos ficou explícita:

- **v1:** `JOURNEY_TECHS`.
- **v2:** `ABYSS_TECHS`, isto é, v1 + `trap_disarm` (140 moedas) + `swift2` (150 + 400 moedas).

A estratégia A não muda entre v1 e v2, então ela isola o efeito do conhecimento. Os resultados de B–E em v1 vêm de uma versão anterior dos scripts, que tratava veneno como lava e não tinha espelhos nem a regra do portão. Na v1, essa versão abandonava andares sem rota fora do veneno.

### Comparação (mesmas seeds 1–10, mesmo herói, recursos e limites)

Sucesso por andar = andares concluídos ÷ andares tentados, agrupados por nível (andar + 3 na resistência). Dano = % de armadilha/veneno/lava/Minotauro.

| Config. | Estratégia | Dificuldade | N   | Alvo | Conservadora | Derrota | Abandono | Níveis 1–5  | Níveis 6–11 | Dano A/V/L/M |
| ------- | ---------- | ----------- | --- | ---- | ------------ | ------- | -------- | ----------- | ----------- | ------------ |
| v1      | A          | Clássica    | 10  | 1    | 0            | 9       | 0        | 15/24 (63%) | 3/3         | 79/21/0/0    |
| v1      | A          | Resistência | 10  | 4    | 0            | 5       | 1        | 12/16 (75%) | 18/20 (90%) | 77/13/1/9    |
| v1      | E          | Clássica    | 10  | 4    | 0            | 5       | 1        | 27/33 (82%) | 12/12       | 81/18/1/0    |
| v1      | E          | Resistência | 10  | 5    | 0            | 4       | 1        | 12/16 (75%) | 20/21 (95%) | 87/10/3/0    |
| v2      | A          | Clássica    | 10  | 7    | 0            | 0       | 3        | 46/48 (96%) | 23/24 (96%) | 81/13/3/3    |
| v2      | A          | Resistência | 10  | 6    | 0            | 2       | 2        | 18/19 (95%) | 28/31 (90%) | 57/9/4/30    |
| v2      | B          | Clássica    | 10  | 7    | 0            | 1       | 2        | 46/48 (96%) | 23/24 (96%) | 81/10/3/6    |
| v2      | B          | Resistência | 10  | 7    | 0            | 1       | 2        | 17/19 (89%) | 30/31 (97%) | 67/7/5/21    |
| v2      | C          | Clássica    | 10  | 7    | 0            | 2       | 1        | 46/48 (96%) | 23/24 (96%) | 85/11/3/1    |
| v2      | C          | Resistência | 10  | 8    | 0            | 0       | 2        | 18/19 (95%) | 34/35 (97%) | 53/8/4/35    |
| v2      | D          | Clássica    | 10  | 7    | 0            | 3       | 0        | 46/47 (98%) | 25/27 (93%) | 88/10/3/0    |
| v2      | D          | Resistência | 10  | 8    | 0            | 0       | 2        | 18/19 (95%) | 34/35 (97%) | 81/10/5/4    |
| v2      | E          | Clássica    | 10  | 7    | 0            | 2       | 1        | 42/44 (95%) | 23/24 (96%) | 88/9/3/0     |
| v2      | E          | Resistência | 10  | 8    | 0            | 0       | 2        | 18/19 (95%) | 34/35 (97%) | 78/11/6/5    |

As linhas v1 de B, C e D e as demais estão em `docs/benchmarks/abyss-strategies-13-v1.jsonl`; as v2, em `abyss-strategies-13-v2.jsonl`.

As estratégias D e E eliminam as mortes pelo Minotauro (C/A perdem 30–35% do dano para ele na resistência). O abandono restante vem de andares que o explorador não resolve: chave atrás de barreira com mecanismos combinados. Nesses casos o script sai com `leave_dungeon()` e perde o pendente.

### Avaliação independente (seeds 101–120, scripts sem ajuste por seed)

| Estratégia | Dificuldade     | N   | Alvo | Derrota | Abandono | Níveis 1–5  | Níveis 6–11 |
| ---------- | --------------- | --- | ---- | ------- | -------- | ----------- | ----------- |
| D          | Clássica (8)    | 20  | 15   | 3       | 2        | 94/96 (98%) | 49/52 (94%) |
| D          | Resistência (6) | 20  | 14   | 3       | 3        | 36/38 (95%) | 61/65 (94%) |
| E          | Clássica (8)    | 20  | 16   | 2       | 2        | 94/96 (98%) | 50/52 (96%) |
| E          | Resistência (6) | 20  | 14   | 3       | 3        | 36/38 (95%) | 63/67 (94%) |

Dados: `docs/benchmarks/abyss-strategies-13-eval.jsonl`.

### Leitura frente às metas de design

- **Níveis 1–5 (meta 85–95%).** O resultado ficou em 95–98% com estratégia adaptativa e conhecimentos v2. Os andares iniciais são introdutórios.
- **Níveis 6–10 (meta 70–85%).** O resultado ficou em 94–97%, acima da meta: com a estratégia integrada, os andares intermediários estão mais fáceis que o desenho.
- **Níveis 11–20.** As amostras não passaram do nível 11, então não há meta medida para essa faixa.
- **Nenhum parâmetro do `CONFIG` foi alterado.** O spec manda não enfraquecer o Abismo sem antes investigar o algoritmo. Endurecer os andares 6–10 fica registrado como pendência, sem dados suficientes nesta rodada.
- **A extração conservadora não ocorreu (0 em todas as linhas).** A regra de parada de E nunca escolheu sair antes do alvo, porque o checkpoint permite recuperar a vida antes de descer.

Estrutura: 3.000 andares de 1.000 seeds foram gerados e validados (100%). A compatibilidade foi conferida em 9.600 andares, com os 12 modificadores presentes. Nada mudou no gerador nesta rodada (`abyss.test.ts` aprovado).

## Arena Arcana e Boss Rush

### Linha de base genérica (medição anterior, preservada)

Estratégia: H genérica da 06 (magia, poções, fuga), conduzida por `enter_*` e `continue_endgame()`.

Fixture:

- kit da 06 (raros +2/+3);
- 4 poções de vida superiores, 4 de mana superiores e 2 antídotos;
- herói nível 10 na Arena e 14 no Rush;
- dez seeds.

| Modo      | Dificuldade | Vitórias | Etapas (mediana) | Dano recebido (mediana) | Ticks (mediana) |
| --------- | ----------- | -------- | ---------------- | ----------------------- | --------------- |
| Arena     | Clássica    | 10/10    | 1                | 42                      | 777             |
| Arena     | Resistência | 10/10    | 2                | 205                     | 2.695           |
| Arena     | Mestre      | 0/10     | 2                | 520                     | 3.781           |
| Boss Rush | Clássica    | 10/10    | 3                | 294                     | 7.931           |
| Boss Rush | Resistência | 0/10     | 2                | 564                     | 13.093          |
| Boss Rush | Mestre      | 0/10     | 2                | 500                     | 11.047          |

A estratégia genérica vence os modos introdutórios. Mestre e o Rush difícil exigem estratégias específicas de chefe, como na 07. `CONFIG` não foi alterado. Dados: `docs/benchmarks/endgame-combat-13.jsonl`.

### Correções de motor encontradas na análise

1. **Descanso e fabricação no checkpoint.** `rest()` e `craft()` funcionavam entre as etapas do Rush e da Arena. Isso restaurava todos os recursos, contra o §20 do spec ("recursos compartilhados durante toda a sequência"). Agora ficam bloqueados durante a tentativa (`World.sequenceLocked`). O Abismo mantém a recuperação no checkpoint.
2. **Etapa vencida por um aliado não fechava no Portal.** Quando o golpe final era de um aliado convidado, `fightEnded` rodava no contexto dele e não encontrava a tentativa do líder: a tentativa ficava `active` para sempre. Agora a luta é fechada no contexto do líder quando a fachada volta (`EndgameSystem.flushDeferred`).

### Diagnóstico da linha de base

- **Arena Mestre.** A H genérica perde sempre na `arcane_wave` (Lobo Alfa, Arqueiro, Lobo, Camaleão).
  - 27 de 37 telégrafos acertaram: a H consulta poções e cura antes de sair da área anunciada, ou seja, falta reação.
  - Termina com 11 de mana e 3/3 suprimentos gastos.
- **Rush resistência e mestre.** Perde na Hidra com 5 de mana: a mana acaba ao longo da sequência, porque não há recuperação entre os chefes.
- **Variação entre seeds.** Os encontros são praticamente determinísticos por seed: 10 seeds produzem 1 a 4 resultados distintos, e as faixas mín–máx da 06 já mostravam isso. Por isso "10/10" mede a robustez da estratégia contra pequenas variações, não contra mapas diferentes.

### Famílias especializadas (`apps/game/src/balance/arena13.ts`)

As três famílias dão prioridade à defesa: saem da área anunciada antes de qualquer outra ação e usam Guarda quando não há saída. Os consumíveis são usados por limiar, e o alvo é escolhido por papel (arqueiro, camaleão, lobo e, por último, o alfa, que perde força quando fica sozinho).

- **PD — física defensiva.** Golpe Poderoso na recuperação, Investida para fechar distância, sem magia.
- **MA — mágica adaptativa.** Elemento pela resistência pública, poção de mana abaixo de 12, Cura abaixo de 45%.
- **HY — híbrida.** Golpe físico na recuperação. Guarda 30% da mana durante a primeira luta e só gasta magia se a resistência do alvo for no máximo 0,5 enquanto a reserva não estiver livre.

Cenário: o mesmo da linha de base, com 10 seeds (`docs/benchmarks/arena-13-{solo,party}.jsonl`).

| Modo      | Dificuldade | Equipe | H         | PD        | MA        | HY        |
| --------- | ----------- | ------ | --------- | --------- | --------- | --------- |
| Arena     | Mestre      | 1      | 0/10      | 0/10      | 0/10      | 0/10      |
| Boss Rush | Resistência | 1      | 0/10      | 0/10      | **10/10** | 0/10      |
| Boss Rush | Mestre      | 1      | 0/10      | 0/10      | 0/10      | 0/10      |
| Arena     | Mestre      | 4      | **10/10** | 0/10      | **10/10** | **10/10** |
| Boss Rush | Mestre      | 4      | **10/10** | **10/10** | **10/10** | **10/10** |

Equipe de 4: o líder roda a família indicada. Os três aliados (mesmo nível, kit e mochila) entram por `join_ally_encounter(1)` em cada etapa e lutam com a mesma família. O limite de equipe desses modos é 4 (`teamLimit`).

Leitura:

- **Rush resistência solo.** A MA vence 10/10 só por reordenar a defesa e economizar mana. PD e HY perdem para o Imperador e para os Guardiões, coerente com a 07: lá só a magia vencia o Imperador e a Hidra. Há uma família viável, não duas.
- **Arena Mestre solo.** Nenhuma família vence a onda final de 4 inimigos, nem no nível 14 nem no 18 (H/MA/HY medidos na seed 1). O herói fica cercado num 7×7, e cerca de 75% dos telégrafos acertam. Com a equipe que o modo admite, três famílias vencem 10/10. A Arena Mestre fica classificada como conteúdo de equipe.
- **Rush Mestre.** Solo, nenhuma família vence; em equipe de 4, as quatro vencem 10/10. Também fica classificado como conteúdo de equipe.
- **Nenhum chefe tradicional e nenhum número de combate foram alterados.** O balanceamento da 07 continua o mesmo.

## Projeto Gênesis

Ver `genesis-13.md`. Repetido após as mudanças desta rodada: Absoluto nas seeds 101–110, 10/10 aprovadas, 32 agentes ativos e 138–147 entregas no último terço. A janela de sustentabilidade foi fixada em 180.000 ticks (30 minutos simulados) depois de medir a solução de referência: o Absoluto foi aprovado em 13/13 seeds. A Resistência dobra a janela, ativa três regras do New Game+ e foi aprovada em 3/3.

## Eventos e New Game+

Os novos efeitos são multiplicadores sobre sistemas existentes:

- insumos ×1,5;
- mercado −25% na venda e +25% na compra;
- lotes ×1,5;
- descer exige 75% da vida;
- gelatina −25%;
- labirinto +2;
- guilda limitada a 8.

Nenhum deles cria recursos de base. Cada um tem teste em `endgame.rules.test.ts`.
