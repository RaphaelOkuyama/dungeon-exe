# Matriz de conclusão — implementação 13

Status:

- **Atendido**: há evidência executável.
- **Parcial**: existe e funciona, mas falta parte do critério.
- **Limitação**: documentada e não central.

Cada linha aponta o teste ou o documento com a evidência.

## Critérios finais (pedido de validação final, §31)

| Critério                                                      | Status   | Evidência                                                                                                                                                                  |
| ------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gênesis funciona nas cinco modalidades                        | Atendido | Aprendiz, Especialista e Mestre 3/3 cada; Absoluto 13/13, com 101–110 repetidas nesta rodada (10/10); Resistência 3/3 (`genesis-13.md`, `docs/benchmarks/genesis-*.jsonl`) |
| Abismo introdutório com dificuldade coerente                  | Atendido | Níveis 1–5: 95–98% de sucesso por andar com estratégia adaptativa e conhecimentos v2. Avaliação independente 101–120 (`balance-13.md`)                                     |
| Estratégias especializadas comprovam as modalidades avançadas | Parcial  | Rush resistência solo: MA 10/10 (só uma família). Arena Mestre e Rush Mestre só em equipe de 4: 3 e 4 famílias 10/10. Solo, nenhuma família vence (`balance-13.md`)        |
| Jornada tradicional alcança o NG+ legitimamente               | Atendido | `session.journey13.test.ts` parte do mundo da jornada legítima da 07 (`docs/benchmarks/journey-07-world.json`); relatório em `docs/benchmarks/journey-13.json`             |
| Campanha original preservada                                  | Atendido | Mesma jornada: o mundo de origem é idêntico antes e depois do NG+, e os dois slots são recarregados e jogados                                                              |
| Benchmarks executados                                         | Atendido | A/B contra `pre-13` (`benchmarks-13.md`, `docs/benchmarks/ab-13.json`)                                                                                                     |
| Testes completos passam                                       | Atendido | Vitest, Playwright com 1 e com 4 workers (0 retries), lint, typecheck, Prettier, build (`report-13.md`, itens 53–54)                                                       |
| Determinismo e isolamento preservados                         | Atendido | Gênesis repetido com os mesmos números por seed; Sandbox, Gênesis e Laboratório em mundos experimentais; testes de manipulação (`genesis.test.ts`)                         |
| Documentação atualizada                                       | Atendido | Este arquivo, `report-13.md`, `benchmarks-13.md`, `balance-13.md`, `endgame-13.md`, `genesis-13.md`, `language-readiness.md`, GDD, ARCHITECTURE, PROGRESS                  |
| Dependências de Python mapeadas                               | Atendido | `language-readiness.md`, tabela por subsistema                                                                                                                             |
| Nenhum bloqueio central para a 14                             | Atendido | `report-13.md`, itens 58 e 60                                                                                                                                              |

## Requisitos centrais da especificação 13

| Requisito                                                            | Status    | Evidência                                                                                                                                                              |
| -------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Encerramento: três chefes + expedição; a Torre não é exigida         | Atendido  | `endgame.ts` `campaignRequirements`; jornada 13                                                                                                                        |
| Abismo procedural, profundidade até 1.000.000, extração com pendente | Atendido  | `abyss.test.ts`, `endgame.python.test.ts`                                                                                                                              |
| ~12 modificadores com compatibilidade                                | Atendido  | 12, em `ABYSS_MODIFIERS`; 9.600 andares conferidos                                                                                                                     |
| ~6 elites                                                            | Atendido  | 6 elites; `endgame.combat.test.ts` abre cada uma                                                                                                                       |
| 1000+ seeds estruturais                                              | Atendido  | 3.000 andares de 1.000 seeds, todos validados                                                                                                                          |
| Boss Rush (3 dificuldades, suprimentos, checkpoints, pontuação)      | Atendido  | Recursos compartilhados reforçados nesta rodada (`sequenceLocked`)                                                                                                     |
| Arena com adversários locais e equipe                                | Atendido  | 4 encontros `arcane_*`; equipe 1/2/4; correção do fechamento pelo aliado                                                                                               |
| Eventos dinâmicos opcionais                                          | Atendido  | 8 eventos (`endgame.rules.test.ts`)                                                                                                                                    |
| New Game+ com regras, novo slot e origem                             | Atendido  | 6 regras; recusa de regra desconhecida; jornada 13                                                                                                                     |
| Incompatibilidades de regras do NG+                                  | Limitação | Nenhuma combinação foi declarada incompatível (`incompatible: []` nas 6 regras); a validação cobre regra desconhecida e repetida                                       |
| Relíquias (8), conquistas (30–50), recordes                          | Atendido  | 8 relíquias, 41 conquistas, recordes por modo e dificuldade                                                                                                            |
| Sandbox e editor                                                     | Atendido  | `sandbox.test.ts`, `endgame13.spec.ts` (editor clicável)                                                                                                               |
| Contratos avançados                                                  | Atendido  | 11 contratos (`judge.test.ts`)                                                                                                                                         |
| Objetivos de endgame                                                 | Atendido  | 9 (`ENDGAME_OBJECTIVES`); a jornada credita 5                                                                                                                          |
| Projeto Gênesis integral                                             | Atendido  | Manifesto, bootstrap, automação administrativa, 32 agentes, recuperação de falha                                                                                       |
| Console Gênesis                                                      | Atendido  | `EndgameExperiments.tsx` (marcos, administração, sustentabilidade)                                                                                                     |
| Testes prolongados de 36.000/360.000/3.600.000 ticks                 | Parcial   | Gênesis com janelas de 180.000 e 360.000 ticks e tentativas de até 1,36M ticks; a janela de 3,6M não foi executada (`report-13.md`, item 48)                           |
| Evidências visuais nas três resoluções                               | Parcial   | Portal, Abismo/modificadores e Sandbox em 1366×768, 1440×860 e 1920×1080. Arena Mestre, Rush, extração, seleção de campanhas, NG+ e Gênesis sem captura nova (item 55) |
| Uma linguagem por campanha, sem outras linguagens                    | Atendido  | Só Python; nenhum adaptador                                                                                                                                            |
