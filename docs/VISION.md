# Dungeon.exe — visão (resumo provisório)

> **Resumo provisório.** Este arquivo condensa as regras fundamentais e o roteiro de 15 implementações conforme o que já foi especificado. Não substitui a visão completa do projeto; ajuste quando a visão definitiva estiver disponível.

## Regras fundamentais

- Jogo de programação para um jogador, 100% offline, sem contas, sem serviços externos, sem IA generativa em tempo de execução.
- Linguagem do jogador: Python (subconjunto), interpretado por um interpretador próprio. Nunca `eval` nem execução arbitrária de JS.
- Motor determinístico em ticks (100 ticks = 1 s simulado); a velocidade da interface não altera o resultado.
- O progresso vem de escrever código melhor: conhecimentos (árvore de tecnologias) liberam funções, sintaxe e arenas; nada se automatiza por clique.
- Saves locais (IndexedDB) com migração entre versões; nenhuma versão antiga de save é abandonada.
- Evoluir, nunca reconstruir: testes e jornadas existentes são preservados.
- Nenhum ativo ou código copiado do jogo de referência.

## Roteiro (15 implementações)

| #     | Tema                                                                 | Estado             |
| ----- | -------------------------------------------------------------------- | ------------------ |
| 01    | Núcleo: guerreiro, slime, `attack`/`collect`, árvore, grimório, save | feito              |
| 02    | Arena em grade, laços, funções, coleções, objetivos                  | feito              |
| 03    | Criaturas algorítmicas, invocações, recursos e ressonâncias          | feito              |
| 04    | Economia, energia arcana, água, catalisadores e automação econômica  | feito (este ciclo) |
| 05–15 | Ainda não especificadas neste resumo (a definir na visão completa)   | pendente           |

Fora do escopo até aqui (previstos para etapas futuras): Minotauro e labirintos, modo Snake, chefes, água benta, consumo automático de energia, equipamentos, mercado, guilda, vários aventureiros, novas linguagens.
