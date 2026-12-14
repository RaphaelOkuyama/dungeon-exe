# Balanceamento da implementação 03

Gerado por `BALANCE=1 npx vitest run apps/game/src/balance/creatures`. Interpretador real, 10 sementes (1, 2, 3, 4, 5, 6, 7, 8, 9, 10), 12000 ticks (2 min simulados) por execução, estoque inicial folgado (gelatina 5000, ossos 500, cristais 500).
Valores = variação **líquida** por minuto simulado (recompensas menos materiais consumidos), média das sementes. Moedas mostram (mín–máx) entre sementes.

| Criatura  | Estratégia                        | Moedas/min      | Gelatina/min | Ossos/min | Cristais/min | Núcleos/min | Energia/min | Runas/min | Invocações | Derrotas | Movimentos | Ataques inválidos |
| --------- | --------------------------------- | --------------- | ------------ | --------- | ------------ | ----------- | ----------- | --------- | ---------- | -------- | ---------- | ----------------- |
| Slime     | patrulha 2×2 (referência)         | 130.2 (129–134) | 50.5         | 0.0       | 0.0          | 0.0         | 0.0         | 0.0       | 0.0        | 0.0      | 169        | 12.4              |
| Esqueleto | cheio 3×3 (9 esqueletos vizinhos) | 48.5 (49–49)    | -27.0        | 31.5      | 0.0          | 0.0         | 0.0         | 0.0       | 27.0       | 22.0     | 100        | 0.0               |
| Esqueleto | xadrez 3×3 (5 isolados)           | 105.0 (105–105) | -16.5        | 33.0      | 0.0          | 0.0         | 0.0         | 0.0       | 25.0       | 22.0     | 170        | 0.0               |
| Esqueleto | único 1×1                         | 51.5 (52–52)    | -29.0        | 43.5      | 0.0          | 0.0         | 0.0         | 0.0       | 29.0       | 29.0     | 172        | 0.0               |
| Cristal   | elementais 2×2                    | 88.5 (89–89)    | -42.0        | -28.0     | 36.0         | 0.0         | 0.0         | 0.0       | 28.0       | 24.0     | 112        | 0.0               |
| Cristal   | ressonância 2×2 (sem esqueleto)   | 83.5 (84–84)    | -37.5        | -25.0     | 36.0         | 0.0         | 0.0         | 0.0       | 25.0       | 24.0     | 0          | 0.0               |
| Cristal   | ressonância 2×2 (com esqueleto)   | 183.0 (183–183) | -9.5         | -2.0      | 34.5         | 0.0         | 0.0         | 0.0       | 17.0       | 17.0     | 44         | 0.0               |
| Golem     | individual 1×1                    | 30.4 (29–32)    | -34.5        | 0.0       | -17.3        | 13.9        | 0.0         | 0.0       | 34.5       | 27.9     | 114        | 0.0               |
| Golem     | fusão 2×2                         | 170.9 (167–175) | -37.0        | 0.0       | -18.5        | 28.4        | 0.0         | 0.0       | 37.0       | 7.2      | 93         | 0.0               |
| Golem     | fusão 3×3                         | 168.6 (161–170) | -38.1        | 0.0       | -19.1        | 39.1        | 0.0         | 0.0       | 38.1       | 2.9      | 79         | 0.0               |
| Energia   | ordem do percurso 2×2             | 75.5 (76–76)    | -36.0        | 0.0       | -36.0        | 0.0         | 243.7       | 0.0       | 36.0       | 34.0     | 157        | 0.0               |
| Energia   | maior primeiro 2×2                | 68.7 (68–70)    | -32.0        | 0.0       | -32.0        | 0.0         | 330.1       | 0.0       | 32.0       | 31.2     | 204        | 0.0               |
| Runa      | sem ordenar 2×2                   | 85.1 (25–126)   | -37.0        | 0.0       | -37.0        | 0.0         | 0.0         | 19.8      | 37.0       | 35.2     | 161        | 0.0               |
| Runa      | ordenado 2×2                      | 125.5 (126–126) | -39.2        | 0.0       | -39.2        | 0.0         | 0.0         | 36.0      | 39.2       | 36.0     | 202        | 0.0               |
