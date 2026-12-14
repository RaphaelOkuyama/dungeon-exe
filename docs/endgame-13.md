# Endgame 13

O Portal das Três Marcas reconhece as vitórias persistidas sobre o Rei dos Slimes, o Imperador Esqueleto e a Hidra Ancestral, mais a conclusão de uma expedição à Cripta, à Caverna ou ao Labirinto. A Torre é uma trajetória educacional independente.

O estado do Portal pertence à campanha. Cada tentativa tem identidade, versão, seed, configuração, autor, relógio, medidas e histórico. Os modos de exploração e combate usam os contextos existentes de masmorra e encontro. A campanha continua disponível após o encerramento.

O save v14 acrescenta o estado opcional do Portal. Saves anteriores continuam legíveis. Uma nova campanha mantém o formato anterior até registrar progresso de endgame.

## Abismo Infinito

- Andares procedurais por `abyssFloor(seed, stage, difficulty)`, com mapas do gerador validado da 07. A profundidade máxima representável é `MAX_ABYSS_DEPTH` (1.000.000); o tamanho do labirinto é limitado a 15.
- **12 modificadores** (`ABYSS_MODIFIERS`), cada um com nível mínimo, pré-requisito e exclusões declarados. São consultáveis por `get_abyss_modifiers()` e aparecem com descrição no painel.

  | Modificador            | Efeito                                                                  |
  | ---------------------- | ----------------------------------------------------------------------- |
  | Névoa profunda         | Visão −2                                                                |
  | Rotas ponderadas       | Entulho e água +40%                                                     |
  | Caçada                 | Minotauro no labirinto                                                  |
  | Armadilhas afiadas     | Armadilhas +50%                                                         |
  | Chão incandescente     | Lava ×2                                                                 |
  | Veneno persistente     | Veneno +2                                                               |
  | Energia instável       | Ações +15%                                                              |
  | Carga limitada         | 3 consumíveis                                                           |
  | Passos pesados         | Movimento +25%; exclui Rotas ponderadas                                 |
  | Pressão crescente      | Dano ambiental +10% a cada 40 movimentos                                |
  | Guarda arcana          | Minotauro só sofre dano integral em recuperação; exige Caçada           |
  | Resistência adaptativa | Repetir o tipo de dano rende metade; exige Caçada; exclui Guarda arcana |

- **6 elites** (`ABYSS_ELITES`, monstros `elite_*`). Reutilizam a IA do monstro base com parâmetros próprios: guardião que alterna defesa, predador interceptor, líder que protege a matilha, vulnerabilidade periódica, tecelã que fecha rotas e espelho que reage a repetição. O andar de elite aparece com dificuldade ≥ 11, em andares múltiplos de 5. Vencer paga o pendente +20.
- Extração: o pendente só é creditado em `extract()`. Derrota ou abandono perdem o pendente, nunca o equipamento.

## Boss Rush e Arena Arcana

O Boss Rush reaproveita os três chefes. A Arena usa `arcane_duel/pair/crossfire/wave`, exclusivos do endgame. As regras da sequência:

- Os suprimentos são compartilhados por toda a sequência (9/5/3).
- Descansar e fabricar ficam bloqueados enquanto a tentativa está aberta.
- Só o Rush clássico recupera parte da vida e da mana entre lutas.
- A Arena aceita equipe de 1, 2 ou 4 aventureiros conforme a dificuldade; o Rush aceita até 4. Os aliados entram com `join_ally_encounter(1)`, e uma etapa vencida por um aliado fecha no Portal do líder.

A Arena Mestre e o Rush Mestre são conteúdo de equipe: nenhuma estratégia de referência vence sozinha, e três ou quatro famílias vencem em equipe de 4 (`balance-13.md`).

## Eventos dinâmicos (opcionais)

São oito: Migração, Sobrecarga arcana, Feira interrompida, Instabilidade subterrânea, Escassez de insumos, Alteração comercial, Interrupção industrial e Instabilidade de portal. Usam seed, tick global, duração de 1.800 ticks e intervalo de 2.400–3.399 ticks, com meta e sinal declarados. Só rodam depois de ativados pelo jogador e nunca com o jogo fechado. A previsão existe apenas com a relíquia Oráculo.

## New Game+

Abre um slot novo com o primeiro slime, a seed escolhida e a origem registrada (nome, seed e regras). Regras desconhecidas são recusadas e repetições são descartadas. Nenhuma combinação das 6 regras foi declarada incompatível. A campanha original permanece intacta. Nada de recursos, níveis, tecnologias ou ouro ancestral é transferido. Há 6 regras opcionais (`NG_RULE_INFO`), cada uma com efeito, impacto, desbloqueio e incompatibilidades: Migração lenta, Mercado indisponível, Energia instável, Guilda enxuta (8 aventureiros), Recursos escassos (gelatina −25%) e Expedições complexas (labirinto +2).

## Relíquias, conquistas e objetivos

- 8 relíquias com requisito e efeito real: Oráculo, Lanterna, Botas, Bolsa, Âncora, Égide, Prisma e Coração.
- 41 conquistas (`endgameAchievements`).
- 9 objetivos de endgame (`ENDGAME_OBJECTIVES`), concluídos por eventos do motor e nunca em mundos experimentais.

## Sandbox e editor

O Sandbox roda cenários do Laboratório ou um mapa editável num Worker isolado, sempre como experimental. O editor espacial é uma grade clicável que grava no JSON. A validação estrutural usa o validador da masmorra. Importação e exportação são locais.
