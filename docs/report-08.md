# Dungeon.exe · Implementação 08/15

A guilda executa até 32 programas Python num mundo determinístico. A jornada headless partiu de uma campanha nova e colocou 32 aventureiros em execução no tick **605.146**, depois de produzir os materiais, concluir um labirinto e pagar os recrutamentos. A campanha individual continua offline e abre saves legados.

## A–C · Arquitetura e progressão

- **Baseline.** Os benchmarks legados do solo e as medições de contextos foram registrados antes das mudanças. O comparativo intercalado final ficou entre −3,3% e +0,3% para as 12 medianas de throughput. [Benchmarks](benchmarks-08.md)
- **Estado.** Um `World` é autoridade sobre recursos, células, agenda, conhecimento, ledger e RNG da campanha. Cada aventureiro mantém identidade estável, posição, nível, XP, treino, vida, mana, inventário, mochila e efeitos próprios. O índice de inventário é local ao personagem. [Contrato](concurrency-08.md)
- **Agendador.** Um interpretador por aventureiro. A ordem dos despachos alterna de forma determinística sob disputa. `skipIdle` respeita os eventos do motor e os prazos de cada agente. Pausa global congela o relógio. A pausa individual suspende o interpretador selecionado e preserva a agenda do mundo. [Agendador](../apps/game/src/runtime/guildSession.ts)
- **Recrutamento.** Companhia, Grupo, Esquadrão, Ordem Arcana e Grande Guilda disponibilizam 2, 4, 8, 16 e 32 vagas. Nome e função são editáveis. Tecnologia compartilhada e requisitos individuais permitem treinar, fabricar e equipar separadamente. [Catálogo](../packages/engine/src/tech.ts)

## D–E · Economia e comunicação

- A mesma transação confere estoque livre, debita reservas próprias e atualiza o ledger. Coleta retira o espólio da célula dentro do despacho. Invocação, fabricação, upgrades e compra de tecnologia validam saldo antes da mutação. [Economia](../packages/engine/src/world.ts)
- Mensagens entregam uma cópia no tick seguinte. Esperas retomam em entrega ou prazo. Memória usa valores copiados. A soma e a comparação condicional são operações indivisíveis. Limites de payload e buffers restringem o custo por script. A comparação de dicionários ignora a ordem de inserção.
- Locks e semáforos mantêm ordem FIFO. O painel aponta ciclos e o deadline permite o script recuperar o controle. O motor libera permissões, reservas e tarefas abandonadas ao encerrar a execução. Uma tarefa reivindicada tem 1.000 ticks e até três tentativas. [Serviços](../packages/engine/src/guildServices.ts)
- Testes adversariais exercitam disputa por estoque e coletas, mensagens cíclicas e lotadas, espera circular, rejeição de configurações e recuperação de tarefas. A inspeção de valores Python ganhou limites de profundidade para impedir que ciclos no script encerrem o Worker. [Testes de integração](../apps/game/src/runtime/guildSession.test.ts)

## F · Contextos

- Células de produção podem ser reservadas com prazo. A dupla pode trabalhar em setores diferentes e o painel mostra reservas por coordenada. Respawn e produção passiva usam a agenda comum.
- Cripta e Santuário de Cristal podem ser explorados ao mesmo tempo. Cada mapa tem um único estado de descoberta, mecanismos e tesouro. A entrada simultânea no mesmo sítio é recusada.
- Encontros do líder aceitam até três convidados. A IA tem um alvo direto, o líder. Ataques em área alcançam membros nas células afetadas. Convidados têm posição, esquiva, mana e vida próprias e podem cair separadamente. O último golpe efetiva a vitória uma vez para todo o encontro. O registro compartilhado protege receitas e recompensas de primeira vitória. O suporte pode curar em alcance de duas células com o custo e a recarga de Cura.
- Os testes de equipe comprovam entrada, ataque, cura e recompensa única na Escaramuça. Na seed 7, dois scripts derrotaram cada um dos três chefes com equipamento semeado e contribuição de dano dos dois membros. A jornada da 07 preserva a vitória solo contra o Rei Slime.

## G · Interface e ensino

O painel lista contexto, estado, próximo tick, tempo de espera, nome da trava, tarefas e linha de erro. Mostra reserva, caixa de entrada, produção, consumo e espera circular. O console pode filtrar personagem, erro, combate, economia, mensagens e sincronização. O Monaco usa um editor com modelos e histórico separados. A cópia de código é explícita. A interface preserva o painel de escopos e o atalho para abrir cada editor.

A árvore ganhou 13 conhecimentos de guilda, 13 páginas do grimório e 15 objetivos opcionais, acionados por mudanças reais. Os objetivos de campanha continuam a usar `objDirty` e os gatilhos de RPG e masmorras existentes. As novas funções estão documentadas no catálogo usado pelo autocompletar.

## H · Evidências e validação

| Validação           | Evidência                                                                                                                                                                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Jornada nova até 32 | Seed 7, quatro integrantes no tick 179.600. Produção de 16.901 moedas, 282 ossos, 231 cristais, 44 núcleos, 6 essências e 2 ouros ancestrais até o tick 605.146. Recrutamento e tecnologia pagos com a economia da campanha.                                                  |
| Determinismo        | Mesma seed e scripts em lotes diferentes conservaram o mesmo estado. Disputas de coleta, estoque, filas e prêmio de encontro foram cobertas por testes.                                                                                                                       |
| Migração e autosave | Saves v1–v9 preservam o herói inicial. O primeiro recruta cria v10. Sítios, cooldowns, energia, estoque, cursor, RNG, mensagens, tarefas, reservas e dados econômicos são persistidos. O carregamento libera posse órfã e espera intervenção do jogador para mover o relógio. |
| Economia e energia  | 30 min com controles de contenção, 6 capacidades, mais de uma seed e comparação de anel e Dínamo. Oito aventureiros distribuídos produziram 6,7× as moedas de 32 na mesma célula.                                                                                             |
| Escala              | Sete cargas em 1, 2, 4, 8, 16 e 32. A matriz registra tempo de lote, snapshots, serialização, leitura, bytes de save, alocação de heap e trabalho executado.                                                                                                                  |
| Offline             | Os novos testes de navegador bloquearam requisições externas. Código, scripts, mensagens e IndexedDB são locais.                                                                                                                                                              |

[Jornada e contabilidade](benchmarks/vitest-08.txt) · [Economia](balance-08.md) · [Medições](benchmarks-08.md)

### Testes e build

- Vitest com 785 aprovados, incluindo os 59 diferenciais com Python instalado. Treze opcionais ficaram fora da suíte padrão, condicionados às variáveis de benchmark e balanceamento. A matriz específica da 08 rodou separadamente com `BENCH08=1`. [Vitest](benchmarks/vitest-08.txt) · [Matriz da 08](benchmarks/scale-08.txt)
- Playwright com 43 aprovados em série e em paralelo, incluindo as 35 jornadas anteriores. Sete opcionais da suíte legada dependem de `SHOTS` ou `BENCH`. A configuração manteve zero retries. [Série](benchmarks/e2e-08-serial.txt) · [Paralelo](benchmarks/e2e-08-parallel.txt)
- TypeScript de jogo, motor e interpretador, ESLint e Prettier aprovados. O Vite gerou a aplicação, com avisos de anotação em dependência quando presentes e de chunk principal acima de 4 MB na configuração de aviso. [Build](benchmarks/build-08.txt)

### Evidência visual

Os tamanhos de tela foram 1366×768, 1440×860 e 1920×1080. As imagens vieram de execução real do Worker em Chrome.

| Captura                                                                                                                                                                                                                     | Origem                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [2 aventureiros](screenshots/08-2-aventureiros.png) e [editor e console](screenshots/08-editor-console.png)                                                                                                                 | Campanha antiga semeada, recrutamento feito pela interface e dois scripts reais.                          |
| [4](screenshots/08-4-aventureiros.png), [8](screenshots/08-8-aventureiros.png), [16](screenshots/08-16-aventureiros.png) e [32](screenshots/08-32-aventureiros.png), com [fim da lista](screenshots/08-32-fim-da-lista.png) | Saves semeados e scripts executando.                                                                      |
| [Produção simultânea](screenshots/08-producao-simultanea.png) e [coordenação](screenshots/08-coordenacao.png)                                                                                                               | Scripts reais sobre fixtures. A coordenação mostra reservas, mensagens, locks, tarefas e espera circular. |
| [Expedições](screenshots/08-expedicoes.png) e [combate em equipe](screenshots/08-combate-em-equipe.png)                                                                                                                     | Scripts reais entram em dois mapas e depois em encontro compartilhado.                                    |
| [Árvore](screenshots/08-arvore.png) e [grimório](screenshots/08-grimorio.png)                                                                                                                                               | Catálogo real sobre campanha semeada.                                                                     |

### Limites registrados

- A comparação econômica de 30 min abrange as oito estratégias. As cadeias coordenadas E–H foram medidas com 8 e 32 agentes e uma seed.
- O save preserva a evolução do mundo e a contabilidade. Consoles, escopos, frames e contadores transitórios do interpretador reiniciam por execução. Isso segue a política histórica de abrir scripts inativos.
- As latências do navegador medem o comando até a confirmação pela interface. A medição de escrita no IndexedDB inclui o custo de processamento e atualização visual.
- A especialização usa funções organizacionais selecionadas pelo jogador. A equipe de combate se forma no encontro do líder, com no máximo quatro participantes. A validação cooperativa de chefes cobre uma seed e um kit.

### Decisão sobre a etapa seguinte

A regressão solo, a jornada legítima e o exercício de 30 minutos com cadeias coordenadas sustentam iniciar a etapa 09 quando autorizada. A matriz de economia registra o gargalo do produtor único para orientar esse trabalho.
