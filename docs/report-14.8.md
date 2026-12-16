# Relatório 14.8 — Calibração das 8 Linguagens e Evolução TFWR (Fases 1–3)

Este documento registra a calibração da Fase 14.8 nas oito linguagens jogáveis (Python, JavaScript, Java, C#, Go, C, C++ e Rust) e a evolução estrutural do Dungeon.exe inspirada em _The Farmer Was Replaced_.

## 1. Calibração multilinguagem (Fase 14.8)

- **Ajuste em `rust-ast-1` (`packages/scripting/src/rust/vm.ts`):** `for` passa a cobrar 4 unidades por iteração (1 tick) e chamadas de função do usuário cobram +2 unidades, alinhando Rust ao centro da faixa dos demais runtimes sem alterar custos físicos do motor.
- **Microbenchmarks após calibração (`BENCH147=1`):**
  - `cpu`: Rust **55.000** vs Go 65.002 · C/JS/Java 70.002 · C++ 80.002 · Python 100.003
  - `funcoes`: Rust **15.000** vs Go 13.752 · C/Java 16.252 · C++/JS 18.752 · Python 30.004
  - `recursao`: Rust **7.184** vs C/C++/Java 7.983 · JS 9.579 · Go 11.574 · Python 20.755
  - `objetos`: Rust **4.276** vs C++ 4.278 · JS 4.279 · Java 4.728 · Go 3.828
  - `arrays`: Rust **4.910** vs Go 3.313 · C++ 5.567 · Java 8.230
  - `map_set`: Rust **2.926** vs Go 2.702 · C 3.378 · Java 4.053 · JS/Python 4.504
- **Equivalência das 8 linguagens (`apps/game/src/balance/equivalence148.test.ts`):** a mesma patrulha 2×2 na economia v2 (seed 7) conclui com 0 erros, resultados idênticos e espalhamento `< 1,25×` entre todas as 8 linguagens.

## 2. Evolução TFWR implementada (Fases 1–3)

1. **Economia v2 (`ECONOMY_VERSION = 2`) padrão para novas campanhas (saves antigos preservam v1):**
   - Slimes deixam de dar moedas fora da origem e após desbloquear `skeleton`; Arena de Produção para de conceder XP no nível 5; curva de XP quadrática `round(18 * level^1.6)`.
   - Materialização crescente (`Esqueleto 220`, `Runa 280`, `Energia 300`, `Golem 360`, `Cristal 450` ticks), desaceleração $2^n$ para Esqueletos adjacentes, Cristal 2× mais lento sem Água Sagrada, Golem 22% de falha, Energia exige `>= 8` prontos, desgaste de Círculo Mágico após 3 abates, Ressonância `5×`, golpe no vazio `65` ticks.
   - Custos escalados via `techCost(def, economyVersion)` (`arena4` exige ossos, `arena5` cristais, `arena8` núcleos); recompensas de objetivos em 30% e 1ª vitória de desafios em 35% moedas.
2. **Telemetria de Gargalos, Grade Viva e Áudio Procedural:**
   - Barra de breakdown de ticks, alertas acionáveis de gargalo e comparador Execução Atual vs Anterior em `EconomyPanel.tsx`.
   - Arco radial de materialização, linha vermelha de adjacência em Esqueletos, cargas restantes no Círculo Mágico, Colosso $N \times N$ com coroa rúnica, coroa flutuante de relíquia/artefato no herói e síntese Web Audio offline (`apps/game/src/audio/sfx.ts`).
3. **Multi-Arquivo e Multi-Agente estilo `spawn_drone` (348 operações nas 8 linguagens):**
   - Abas de arquivo no Terminal (`Save.files`) e resolução determinística local (`modules.ts`) em Python, JS, Rust, C/C++ e Go/Java/C#.
   - `spawn_agent(arquivo)`, `wait_for(id)`, `has_finished(id)`, `agent_count()`, `max_agents()` + sprites animados de agentes simultâneos na mesma grade (`ArenaScene.ts`).
4. **Endgame TFWR e Tutorial Guiado:**
   - **Modo Serpente (Rastro Rúnico):** `start_serpent()`, `stop_serpent()`, `get_serpent_apple()`, `get_serpent_length()` com recompensa $L^2$ em runas e visualização ao vivo na arena.
   - **Simulação Turbo (`simulate()`) e Corrida do Zero:** `simulator.ts` + aba `Simulação` em `EndgamePanel.tsx` com execução headless de 50.000 ticks e Leaderboard local das 8 linguagens.
   - **Tutorial Guiado (`OnboardingTour.tsx`):** tour interativo em 6 passos com spotlight não bloqueante destacando Arena, Terminal/Abas, Recursos, Árvore, Menus/Gargalos e Simulação Turbo ao iniciar uma nova campanha.
