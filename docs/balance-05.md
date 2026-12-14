# Balanceamento 05 (A+B)

Fonte de verdade dos números: `CONFIG.hero`, `CONFIG.training` (`packages/engine/src/config.ts`) e `hero.ts`.

## Atributos (nível 1)

Vida 100, mana 30, ataque 10, poder mágico 5, defesas 0, regen vida 5 / mana 10 por 1000 ticks, crítico 0% (multiplicador 1,5×), resistências 0.
Por nível (até 30 níveis de bônus): +8 vida, +2 mana, +1 ataque, +1 poder, +1 defesa física, +1 defesa mágica. Limites: vida 5000, mana 2000, poder/ataque 500, defesa 400, regen 100, crítico 75%, multiplicador 3×, resistência −50%..+75%.
Ordem: base → nível → aditivos (equipamentos, encantamentos, efeitos) → limites. Nível alto **não** muda o dano da arena de produção (fixo em 10).

## Dano (centralizado em `combat.ts`)

`bruto → ×crítico → ×100/(100+defesa) → ×(1000−resistência)/1000 → floor uma vez; mínimo 1; resistência ≥100% = 0`. Física usa defesa física; os demais tipos, defesa mágica e a resistência do tipo. Vulnerabilidade tem teto de −100%. Defesa negativa vira 0. Crítico: só consome RNG se a chance for > 0.

## Treino

| Variante             | Vida | Dano (tipo) | Intervalo | XP  | Resistências            |
| -------------------- | ---- | ----------- | --------- | --- | ----------------------- |
| Slime                | 30   | 6 físico    | 150       | 6   | —                       |
| Esqueleto            | 50   | 9 físico    | 200       | 9   | físico 25%              |
| Elemental de Cristal | 60   | 8 arcano    | 220       | 12  | arcano 50%, físico −25% |
| Elemental de Energia | 45   | 7 elétrico  | 180       | 10  | elétrico 75%, gelo −50% |

Reaparição 160 ticks após a derrota (maior que a duração do ataque, 100, para o script ver o inimigo ausente). Derrota: 300 ticks caído, volta com 25% da vida. `rest()`: 100 ticks, +10% vida e mana.
Ordem de eventos no mesmo tick: recuperação, aparição, ataque do inimigo; só depois a próxima instrução do jogador (inimigo "ataca primeiro").

## Estimativas (cálculo exato, ataque 10, sem equipamento)

Slime: 3 golpes (300 ticks) → ~12 de dano recebido por abate. Esqueleto: 8 golpes de 7 (800 ticks) → ~36. Elemental de Cristal: 5 golpes de 12 (500 ticks) → ~16. Regeneração (~4 por 800 ticks) é desprezível: o jogador precisa de `rest()`, poções ou habilidades. A simulação multi-semente de estratégias está na seção "Balanceamento medido (F)".

## Migração v4 → v5

Aventureiro com vida e mana cheias para o nível; treino inativo, RNG do treino derivado da seed. Recursos, techs, script, criaturas, energia, água, corrupção, ledger e RNG intactos. Script segue carregado inativo.

## Equipamentos, habilidades, crafting (C–E): fórmulas e números

- **Atributos**: `equipmentTotals(inv)` soma base aprimorada (+12% por nível, arredondado para cima) e encantamentos; `World.recomputeEquipment` os entrega à pipeline de `hero.ts` (base → nível → mods → limites). A vida/mana atuais nunca passam do novo máximo e a regeneração é contabilizada com os atributos antigos antes da troca.
- **Produção**: dano fixo 10 (`CONFIG.warrior.damage`) + bônus de peças especializadas (`prodDamage`, teto `CONFIG.gear.maxProdDamage` = 5); cortes de duração de mover/limpar/trocar/invocar/coletar em milésimos com piso de 1 tick; eficiência de energia soma ao `energy_efficiency` (piso de consumo mantido). Sem peças, a economia é idêntica à anterior (o ataque total do nível 1 continua 10: punhos 4 + Espada do Aprendiz 6).
- **Habilidades** (`skills.ts`): custo de mana 6–14, recarga 150–500 ticks, ação 20–40 ticks. Dano = atributo × multiplicador, depois defesa/resistência (`combat.ts`). Efeitos: no máximo UMA instância por id; reaplicar renova a duração e usa o maior `power` (nunca acumula). Eventos periódicos e expirações vivem em `rpgDue`, então `skipIdle` pára exatamente neles (teste de equivalência tick a tick × `skipIdle`).
- **Poções**: recarga compartilhada de 100 ticks, 15 ticks para usar, estoque limitado por item (10–30), nunca curam acima do máximo, só por `use_item()`.
- **Aprimoramento** +0..+5: custos 20+5 ossos, 40+10, 60+10+5 cristais, 90+15+10, 130+20+15 gelatina/ossos/cristais. **Reciclagem** devolve 50% do custo de fabricação e 30% dos custos de melhoria; encantamentos não são devolvidos; peças equipadas ficam protegidas. Teste: fabricar + reciclar todas as peças sempre perde material.
- **Encantamentos**: 5 opções, máximo 2 por peça, sem repetição; custos em runas + essência.
- Recompensas da reciclagem entram por `deposit` e, portanto, contam como "produzido" no ledger (limitação conhecida).

## Balanceamento medido (F)

`apps/game/src/balance/rpg.balance.test.ts` (`BALANCE=1 BALANCE_LEVEL=n`), interpretador real, 10 sementes × 4 inimigos de treino × 6000 ticks, **cenário semeado** (todos os conhecimentos, materiais fixos). Tabelas: `balance-05-rpg-n1.md`, `-n3.md`, `-n6.md`. Resumo (média de abates em 6000 ticks, sobrevivência):

| Estratégia                          | nível 1     | nível 3      | nível 6     |
| ----------------------------------- | ----------- | ------------ | ----------- |
| A ataque básico                     | 11,0 (75%)  | 12,0 (75%)   | 15,3 (100%) |
| B equipamento aprimorado            | 11,0 (75%)* | 18,5 (100%)  | 19,8 (100%) |
| C Golpe Poderoso + ataque           | 14,3 (100%) | 15,5 (100%)  | 18,5 (100%) |
| D sobrevivência (poção/cura/guarda) | 13,0 (100%) | 14,3 (100%)  | 16,8 (100%) |
| E elemental por resistência         | 9,3 (75%)** | 10,5 (75%)** | 14,3 (100%) |
| F integrada                         | 12,8 (100%) | 20,5 (100%)  | 21,5 (100%) |

\* no nível 1 a Espada de Osso (nível 2) não pode ser equipada: B = A.

Achados honestos: (1) a mana inicial (30–40) com regeneração de 0,01/tick limita a ~9–12 lançamentos em 6000 ticks, então habilidades são rajadas, não dano sustentado; (2) a estratégia elemental (E) ainda rende menos que o ataque básico em média: o ganho só aparece contra inimigos resistentes e depende de mana, e a variação por inimigo não foi detalhada; (3) no nível 6 ninguém cai (risco baixo): o treino só é arriscado em níveis baixos ou com scripts ingênuos; (4) poções quase não são usadas (a vida raramente cai abaixo de 40). Multiplicadores mágicos subiram de 120–200% para 200–280% após a primeira medição; nenhum outro ajuste foi feito. Sem simulação de retorno econômico por moeda/minuto dos equipamentos.

## Reavaliação da energia arcana (§33)

O harness `energy.balance.test.ts` do 04.1 foi reexecutado com as mesmas sementes após C–E: os números dos cenários são **idênticos** aos de `balance-04.1.md` (comparação numérica de todas as tabelas). Nada no RPG altera produção/consumo de energia sem o Anel da Energia ou o encantamento Dínamo, que o harness não usa. Custos e capacidades **não foram alterados**. O desperdício de 47–90% na cadeia integrada continua como em 04.1; o efeito do Anel/Dínamo sobre ele não foi medido.

## Desempenho (A/B intercalado contra `tools/ref/pre-05C.cjs`, 5 rodadas, mesma máquina; ticks/s em milhões)

`pre-05C.cjs` = estado após A+B, congelado antes do incremento C. Resultado em `docs/benchmarks-05.json`.

| Cenário                | pre-05C | pós-05G | Variação |
| ---------------------- | ------- | ------- | -------- |
| cpu_loop_1x1           | 4,60    | 4,67    | +1,6%    |
| slime_1x1              | 26,32   | 27,83   | +5,8%    |
| patrol_3x3             | 8,56    | 9,02    | +5,3%    |
| patrol_8x8             | 6,71    | 6,94    | +3,6%    |
| collections_8x8        | 1,71    | 1,73    | +1,4%    |
| economia_agua_1x1      | 38,58   | 38,65   | +0,2%    |
| economia_energia_3x3   | 11,79   | 12,32   | +4,4%    |
| economia_criaturas_2x2 | 4,17    | 4,41    | +5,6%    |

Diferenças dentro do ruído da máquina (uma primeira rodada com 3 repetições, antes de separar os objetivos de RPG em lista própria avaliada só quando um contador de RPG muda, mostrou −6% a −12%; as medições seguintes mostram o contrário, e a variância entre rodadas chega a ±15%). Cenários novos (mediana de 7 execuções, ticks/s): `treino_slime` 16,4 M, `habilidades_treino` 9,8 M, `efeitos_periodicos` 31,8 M, `crafting_ciclo` 16,7 M (sem referência anterior: só mostram que não há degradação grosseira).

## Limitações conhecidas

- Peças lendárias/ancestrais, a habilidade Investida e o antídoto não foram implementados (sem posicionamento em combate nem veneno).
- `craft_catalyst()` continua função própria (não migrou para o sistema genérico de receitas).
- O inimigo de treino não tem sprite na cena Phaser: o feedback é por números flutuantes, textos e painéis (nenhum combate manual).
- Reciclagem soma ao ledger de "produzido".
- Cenários de balanceamento e capturas partem de saves semeados; só a compra pela árvore de `vitals`/`equipment` tem teste de progressão pela interface.
- Dano de produção continua dominado pelo valor fixo: o bônus máximo é +5 sobre 10.
