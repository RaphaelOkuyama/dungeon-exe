# Balanceamento da implementação 04

Gerado por `BALANCE=1 npx vitest run apps/game/src/balance/economy.balance.test.ts`. Interpretador completo, 10 sementes (1–10), 30 min simulados por execução. Células: mediana (mín–máx). Estoque inicial folgado: o que se mede é o fluxo, não a escassez.

## Laço simples, energia desligada

| Métrica                  | Valor         |
| ------------------------ | ------------- |
| moedas/min               | 118 (117–119) |
| energia produzida        | 0 (0–0)       |
| energia gasta            | 0 (0–0)       |
| energia desperdiçada     | 0 (0–0)       |
| ações energizadas        | 0 (0–0)       |
| água produzida           | 900 (900–900) |
| água gasta               | 0 (0–0)       |
| água desperdiçada        | 800 (800–800) |
| catalisadores usados     | 0 (0–0)       |
| essência                 | 0 (0–0)       |
| estoque final de energia | 200 (200–200) |
| criaturas derrotadas     | 0 (0–0)       |

## Laço simples, energia automática

| Métrica                  | Valor         |
| ------------------------ | ------------- |
| moedas/min               | 121 (120–122) |
| energia produzida        | 0 (0–0)       |
| energia gasta            | 199 (199–199) |
| energia desperdiçada     | 0 (0–0)       |
| ações energizadas        | 675 (667–676) |
| água produzida           | 900 (900–900) |
| água gasta               | 0 (0–0)       |
| água desperdiçada        | 800 (800–800) |
| catalisadores usados     | 0 (0–0)       |
| essência                 | 0 (0–0)       |
| estoque final de energia | 1 (1–1)       |
| criaturas derrotadas     | 0 (0–0)       |

## Laço simples, reserva 100

| Métrica                  | Valor         |
| ------------------------ | ------------- |
| moedas/min               | 124 (123–125) |
| energia produzida        | 0 (0–0)       |
| energia gasta            | 99 (99–99)    |
| energia desperdiçada     | 0 (0–0)       |
| ações energizadas        | 336 (332–339) |
| água produzida           | 900 (900–900) |
| água gasta               | 0 (0–0)       |
| água desperdiçada        | 800 (800–800) |
| catalisadores usados     | 0 (0–0)       |
| essência                 | 0 (0–0)       |
| estoque final de energia | 101 (101–101) |
| criaturas derrotadas     | 0 (0–0)       |

## Cadeia sustentável: elementais de energia alimentam o modo automático

| Métrica                  | Valor            |
| ------------------------ | ---------------- |
| moedas/min               | 42 (42–42)       |
| energia produzida        | 2209 (2154–2279) |
| energia gasta            | 415 (415–415)    |
| energia desperdiçada     | 1843 (1788–1913) |
| ações energizadas        | 2360 (2360–2360) |
| água produzida           | 900 (900–900)    |
| água gasta               | 0 (0–0)          |
| água desperdiçada        | 800 (800–800)    |
| catalisadores usados     | 0 (0–0)          |
| essência                 | 0 (0–0)          |
| estoque final de energia | 1 (1–1)          |
| criaturas derrotadas     | 200 (200–200)    |

## Fonte sem uso (desperdício)

| Métrica                  | Valor         |
| ------------------------ | ------------- |
| moedas/min               | 91 (90–92)    |
| energia produzida        | 0 (0–0)       |
| energia gasta            | 0 (0–0)       |
| energia desperdiçada     | 0 (0–0)       |
| ações energizadas        | 0 (0–0)       |
| água produzida           | 900 (900–900) |
| água gasta               | 0 (0–0)       |
| água desperdiçada        | 800 (800–800) |
| catalisadores usados     | 0 (0–0)       |
| essência                 | 0 (0–0)       |
| estoque final de energia | 0 (0–0)       |
| criaturas derrotadas     | 0 (0–0)       |

## Fonte com uso inteligente (bênção antes de cada invocação)

| Métrica                  | Valor         |
| ------------------------ | ------------- |
| moedas/min               | 37 (37–37)    |
| energia produzida        | 0 (0–0)       |
| energia gasta            | 0 (0–0)       |
| energia desperdiçada     | 0 (0–0)       |
| ações energizadas        | 0 (0–0)       |
| água produzida           | 900 (900–900) |
| água gasta               | 200 (200–200) |
| água desperdiçada        | 600 (600–600) |
| catalisadores usados     | 0 (0–0)       |
| essência                 | 0 (0–0)       |
| estoque final de energia | 0 (0–0)       |
| criaturas derrotadas     | 200 (200–200) |

## Catalisadores em criaturas lentas

| Métrica                  | Valor         |
| ------------------------ | ------------- |
| moedas/min               | 51 (51–51)    |
| energia produzida        | 0 (0–0)       |
| energia gasta            | 0 (0–0)       |
| energia desperdiçada     | 0 (0–0)       |
| ações energizadas        | 0 (0–0)       |
| água produzida           | 900 (900–900) |
| água gasta               | 0 (0–0)       |
| água desperdiçada        | 800 (800–800) |
| catalisadores usados     | 30 (30–30)    |
| essência                 | 12 (12–12)    |
| estoque final de energia | 0 (0–0)       |
| criaturas derrotadas     | 190 (190–190) |
