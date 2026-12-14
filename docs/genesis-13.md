# Projeto Gênesis

O Executor Gênesis começa numa campanha nova, marcada como experimental, com um slime e os conhecimentos iniciais. Cada etapa é compilada pelo mesmo `Session` da campanha, só com os conhecimentos que o aventureiro tem no momento da ativação.

O manifesto é um arquivo de dados versionado e validado por Zod (`endgame/genesis.ts`). Ele tem scripts registrados e etapas `run`, `buy`, `recruit`, `build`, `upgrade`, `stop` e `wait`, com gatilhos `completed`, `resource`, `knowledge`, `party`, `objective`, `boss`, `delivered`, `dungeon` e `duration`. O manifesto não tem condicionais nem laços. As decisões recorrentes (recrutar, reiniciar, produzir, comprar conhecimento) ficam no Python dos coordenadores, através das funções de administração (`admin_automation`, `orchestration`).

## Modalidades e marcos

| Modalidade   | Marcos exigidos                                                                | Agentes | Janela de sustentabilidade       |
| ------------ | ------------------------------------------------------------------------------ | ------- | -------------------------------- |
| Aprendiz     | Origem, Automação                                                              | 1       | —                                |
| Especialista | + Economia avançada, Guilda, Infraestrutura, Combate                           | 8       | —                                |
| Mestre       | + Exploração (labirinto concluído)                                             | 8       | —                                |
| Absoluto     | + Autonomia                                                                    | 32      | 180.000 ticks (30 min simulados) |
| Resistência  | + Autonomia, com as regras `slow_respawn`, `closed_market` e `unstable_energy` | 32      | 360.000 ticks (60 min simulados) |

A janela começa quando há 32 membros, base ativa, labirinto concluído e núcleos produzidos. No último terço, a Autonomia exige todas as condições abaixo:

- os 32 agentes executaram instruções;
- houve entregas de lotes e colheitas de núcleos;
- energia foi produzida e consumida, com mínimo de 8;
- não houve compras no mercado;
- as moedas não caíram abaixo do início da janela;
- pelo menos uma falha controlada (`stop` pelo manifesto) foi recuperada por um script com `run_registered`.

## Soluções de referência (`endgame/genesisRefs.ts`)

- **Especialista**: um coordenador por fase. Cada um só cita funções que o aventureiro já possui ao ser ativado. Juntos, eles compram a árvore em ordem, recrutam 8 agentes, erguem a base (Refinaria, Alquimista) e vencem o Rei dos Slimes.
- **Mestre**: acrescenta o labirinto com a estratégia N da 07.
- **Absoluto**: acrescenta o coordenador `autonomia`. Ele recruta até 32 e atribui papéis por ID: 4 ossos, 4 cristais, 4 núcleos, carga arcana, gel, rações e 16 colhedores. Também ergue Torre Arcana e Posto de Expedições e reinicia quem parar. O operador de rações bebe as poções no Campo de Treino, que é o consumidor terminal da cadeia.

## Resultados (seed sem ajuste por caso)

| Modalidade           | Seeds     | Aprovadas | Ticks (faixa)       | Intervenções manuais |
| -------------------- | --------- | --------- | ------------------- | -------------------- |
| Aprendiz             | 7, 11, 13 | 3/3       | 23.600              | 0                    |
| Especialista         | 7, 11, 13 | 3/3       | 661.618–680.018     | 0                    |
| Mestre               | 7, 11, 13 | 3/3       | 689.218–708.818     | 0                    |
| Absoluto             | 7, 11, 13 | 3/3       | 1.060.818–1.078.818 | 0                    |
| Absoluto (avaliação) | 101–110   | 10/10     | 1.064.818–1.088.818 | 0                    |
| Resistência          | 7, 11, 13 | 3/3       | 1.339.029–1.361.829 | 0                    |

No Absoluto (avaliação), os 32 agentes ficaram ativos no último terço, com 138–147 entregas e uma falha recuperada por tentativa. Dados: `docs/benchmarks/genesis-*.jsonl`.

Comandos:

```
GENESIS=1 npx vitest run apps/game/src/endgame/genesis.refs.test.ts
GENESIS=1 GENESIS_MODE=absolute GENESIS_SEEDS=101,102 npx vitest run apps/game/src/endgame/genesis.refs.test.ts -t seed
```

## Auditoria final (validação da 13)

**Execuções reais.** Os 25 resultados vêm de logs `GENESIS_SEED` gravados em `docs/benchmarks/genesis-*.jsonl`. Os 10 do Absoluto (101–110) foram repetidos depois das mudanças desta rodada, com 10/10 aprovados e tempos entre 1.064.818 e 1.088.818 ticks.

Em cada tentativa:

- o estado inicial é `createWorldState(seed)` experimental, com um slime e os conhecimentos iniciais;
- o manifesto passa pela validação Zod, que rejeita campos de estado e regras desconhecidas;
- os scripts são registrados com hash;
- há 0 intervenções manuais e 0 reinícios forçados.

**Último terço, por seed (101–110):**

| Indicador           | Faixa                                    |
| ------------------- | ---------------------------------------- |
| Agentes ativos      | 32                                       |
| Entregas totais     | 138–147                                  |
| Concentrado de gel  | 65–69                                    |
| Rações de viagem    | 65–69                                    |
| Carga arcana        | 8–9                                      |
| Coletas de campo    | 7.181–7.276                              |
| Colheitas de núcleo | 6–10                                     |
| Energia             | +64 a +72 produzida, −65 a −68 consumida |

Também em todas as seeds: 0 compras e 1 falha recuperada.

**Consumo de poções no Campo de Treino (seed 7, com contadores novos):**

- O operador de rações entra no treino e bebe uma poção menor sempre que a vida cai abaixo de 70%.
- No último terço ele recebeu 2.370 de dano real do slime de treino e bebeu 65 poções (65 × 40 = 2.600 de cura). O consumo corresponde a dano realmente sofrido: não há descarte sem efeito nem duplicação.
- Esse consumidor **não é treinamento ativo**: o operador não ataca (0 golpes, 0 abates). Testamos uma variante que atacava: ela matava o slime, deixava de receber dano, parava de beber, enchia a bolsa e travava a cadeia (0 entregas). A solução aprovada foi mantida e o limite fica registrado.
- Por isso o consumo de poções não prova, sozinho, a sustentabilidade da guilda. O critério exige também entregas das três receitas, colheitas de núcleo, energia produzida e consumida, nenhuma compra e moedas sem queda.

## Persistência e isolamento

A tentativa roda num mundo experimental descartável. A campanha recebe só o recibo (`recordGenesis`): modalidade, hash do manifesto, hashes dos scripts e evidências. Ela credita moedas uma vez por modalidade aprovada e conclui o objetivo `endgame_genesis`. O mundo da tentativa nunca é salvo, e nada dele volta à campanha.

## Manipulação

`genesis.test.ts` rejeita estes casos:

- campos extras de estado (`coins`, `state`, `techs`);
- regra desconhecida;
- script inexistente;
- código bloqueado pelo conhecimento.

Uma variável Python chamada `coins` não altera o mundo. Mutações administrativas por membros que não são o líder falham (`adminHost.test.ts`).
