# GDD — Dungeon.exe (implementações 01–02)

## Loop principal

Escrever código → Executar → ver o guerreiro agir → ganhar recursos → comprar conhecimento → escrever código mais poderoso.

## Arena

Uma laje 1×1 com o guerreiro e um slime. Tempo é simulado em **ticks** (100 ticks = 1 s na velocidade 1x).

| Ação                                     |     Custo |
| ---------------------------------------- | --------: |
| `attack()`                               | 100 ticks |
| `collect()`                              |  50 ticks |
| condição de `while`                      |    1 tick |
| instrução simples                        |    1 tick |
| ação inválida (sem slime / nada no chão) |    1 tick |

## Slime

Vida 10; espada causa 10 (1 golpe). Ao morrer reaparece após 30 ticks. Cada derrota dá 4 XP.

## Economia

- 1ª derrota: 1 moeda direto (recompensa introdutória, evita beco sem saída).
- Demais derrotas: 1 moeda + 1 gelatina **no chão**; `collect()` recolhe (sem collect, acumulam e não se perdem).
- XP necessário para sair do nível N: 10·N.

## Desbloqueios

`attack` (inicial) → `collect` (1 moeda) → `while` (5 moedas). Cada compra é atômica e libera a função/sintaxe de verdade e revela a página do grimório.

## Requisitos educacionais

- Grimório com 3 lições (`attack()`, `collect()`, `while`): explicação, sintaxe, exemplo, prática, erros comuns, inserir/copiar, demonstração isolada.
- Erros específicos (`:` ausente, indentação, função bloqueada/inexistente com sugestão, construção Python válida mas ainda não suportada).
- Meta: primeira automação em 2–5 min.

## Implementação 02 — exploração e programação

Arena cresce 1×1 → 2×2 → 3×3 → 4×4 → 5×5 → 8×8 (cada célula com seu slime). Novos ticks: `move` 20, golpe no vazio 40, sensor 1. Células fora da origem pagam 3 moedas + 1 gelatina; origem renasce em 90 ticks. Sensores evitam golpes no vazio; patrulhar rende ~2,4× mais que ficar parado (simulação).

Árvore (custo em moedas): Ataque 0, Coleta 1, While 5, Sensor inimigo 8, If 12, Movimentação 15, Else/elif 20, Arena 2×2 25, Variáveis 30, Comparações 35, For/range 45, Matemática 50, Sensores de posição 60, Arena 3×3 75, Booleanos 85, Break/continue 100, Funções 120, Parâmetros 150, Retornos 180, Arena 4×4 200, Listas 220, Tuplas 250, Dicionários 300, Conjuntos 350, Arena 5×5 400, Arena 8×8 800 (+ print, tempo, recurso, velocidades). Arenas grandes exigem também gelatina e nível.

Objetivos (julgados por resultado): primeira decisão, explorador 2×2, patrulha 3×3, modularização, tabuleiro `(x+y)%2`, registro de posições em coleção.

## Criaturas (implementação 03)

Slimes continuam sendo a fonte gratuita de gelatina. `clear_tile()` alterna uma célula entre modo slime e modo invocação; `summon(Enemy.X)` cobra materiais de uma vez e a criatura materializa antes de poder ser atacada. Esqueleto (ossos, adjacência), Elemental de Cristal (cristais, ressonância ×3), Golem de Fusão (núcleos, quadrados n×n), Elemental de Energia (prioridade pelo maior valor medido), Guardião Rúnico (ordenação bidimensional). Detalhes em `docs/PROGRESS.md` e `docs/balance-03.md`.

## Economia (04.1)

Estatísticas ganham a janela "Sessão atual" (tempo simulado desde que o jogo foi aberto ou carregado). O painel mostra a cadeia de produção em SVG com gargalos (⚠) e processos bloqueados (🔒). O estoque de catalisador consulta-se com `get_resource(Resource.Catalyst)`. Custo de energia mantido (ver `docs/balance-04.1.md`).

## RPG (implementação 05)

O aventureiro tem vida, mana e 14 atributos; tudo é controlado por código. **Campo de treinamento** (`enter_training`) é um combate de risco separado da produção: o inimigo ataca por tempo, o aventureiro pode cair (300 ticks, sem perdas) e `rest()` recupera 10%. **Equipamentos** (7 slots, 18 peças fabricadas, instâncias únicas, aprimoramento +0..+5, 2 encantamentos por peça, reciclagem com perda) alteram atributos e algumas ações da produção de forma limitada (dano fixo 10 + até 5; cortes de tempo com piso de 1 tick). **Habilidades** gastam mana e têm recarga em ticks (9 habilidades, 9 efeitos temporários sem acúmulo). **Alquimia**: poções e elixires com recarga compartilhada, só usados por código. Um script iniciante (`attack()` em laço) continua funcionando; sobreviver por mais tempo exige ler sensores (`get_health`, `get_enemy_resistance`) e decidir (`can_cast`, `can_use_item`). Ver `docs/balance-05.md`.

## Encontros e chefes (implementação 06)

O aventureiro entra em arenas de combate (`enter_encounter`) com vários inimigos de comportamento próprio: ladrão que foge, arqueiro que mantém distância, lobo alfa que convoca, slime que se divide, camaleão que muda de resistência, vampiro que drena, aranha que envenena (cura: Antídoto), espelho que se adapta ao que o jogador repete e hidra que regenera cabeças. Ataques perigosos são anunciados (telégrafo com células e tick de impacto); o código decide quando esquivar (`dodge`), investir (`Skill.Charge`) ou focar um alvo. Três chefes (Rei dos Slimes, Imperador Esqueleto, Hidra Ancestral) têm 3 fases, recompensa única e liberam receitas de peças lendárias na primeira vitória. Tudo é vencido só por código.

## Masmorras, exploração e algoritmos (implementação 07)

Terceiro contexto de jogo, ao lado da produção circular e dos encontros: o aventureiro entra numa masmorra (`enter_dungeon(Dungeon.Crypt)`) gerada por semente, com névoa (desconhecido/descoberto/visível) e terrenos com custo e efeito próprios (entulho, gelo, veneno, lava, água rasa, ponte, porta, portal). Três biomas: **Cripta Abandonada** (salas, portas e chaves, circuito de runas), **Cavernas de Cristal** (terreno ponderado, placas, espelhos) e **Labirinto Corrompido** (criado com essência por `create_maze(tamanho)`, perfeito, com o **Minotauro** e um tesouro; reutilizável com custo e limite, mesma topologia). O mapa real nunca chega ao código do jogador: só o que foi visto. Não há função que resolva nada sozinha; o jogador aprende a guardar memória em listas/conjuntos/dicionários, recursão controlada, DFS, BFS, Dijkstra e A* e replanejamento, porque cada abordagem rende de forma diferente nos três biomas. O Minotauro anuncia o golpe com 250 ticks de antecedência e fica 200 ticks se recuperando: o script que observa e reage vence; o que só bate morre. Recompensa nova: **ouro ancestral**, usado em tecnologias de labirintos maiores. Ver `docs/balance-07.md` e `docs/report-07.md`.

### Estabilização da 07

- O gerador clássico continua produzindo uma árvore por DFS. O Labirinto Corrompido v3 abre algumas ligações entre corredores. A topologia, tesouros e mecanismos dos mapas existentes vêm do save.
- O Minotauro continua sendo um risco. Em mapas com rota de evasão validada, patrulha uma área limitada, reage a contato visual, investiga a última posição observada e retorna à patrulha caminhando. O script decide entre recuar, desviar, replanejar e lutar. A recompensa específica de combate exige derrotá-lo. O tesouro principal e a saída seguem as regras da expedição.
- O Imperador tem uma abertura física durante a recuperação. Os guardiões ainda protegem o Imperador enquanto estiverem de pé. A Hidra mantém três cabeças com temporizadores independentes, agora com alcance de mordida menor e mais tempo para alcançar a próxima cabeça. O Rei manteve seus parâmetros.
- O painel prioriza a expedição ou encontro ativo na aba Personagem. O topo mantém vida, mana e navegação acessíveis. O painel exibe os detalhes do Minotauro enquanto ele estiver à vista.

## Guilda e concorrência (implementação 08)

Companhia, Grupo, Esquadrão, Ordem Arcana e Grande Guilda aumentam a capacidade de dois a 32 aventureiros. Cada recruta tem código, equipamentos, função e contexto próprios. Os scripts dividem o mesmo relógio e estoque. Dividir a arena em setores e planejar a aquisição de recursos melhora a produção com o mesmo número de aventureiros.

A árvore e o grimório ensinam prazo de mensagem, atomicidade, trava, semáforo, fila e recuperação de tarefas. O painel mostra contexto, próximo tick e esperas. O console permite acompanhar a guilda inteira ou o aventureiro no editor.

Expedições em sítios distintos podem coexistir. Em combate, até quatro aventureiros coordenam posições, ataques e cura no encontro do líder. A recompensa única é registrada na campanha.

O contrato está em [concurrency-08.md](concurrency-08.md) e a jornada de 32 integrantes está em [guildSession.journey.test.ts](../apps/game/src/runtime/guildSession.journey.test.ts).

## Base da guilda (implementação 09)

Pesquisa de construção abre a planta de 5 × 5. O jogador escolhe posição e orientação, constrói um Quartel-general e amplia a planta para 8, 12, 16 ou 32 células por lado. Paredes e caminhos exigem planejamento. Aprimorar instalações aumenta capacidade, melhora o tempo e reduz o custo energético dos lotes. Ordens podem vir do painel administrativo ou do código.

Ferreiro, Alquimista, Refinaria e Oficina de Runas transformam recursos da arena. Torres carregam a reserva arcana e Armazéns ampliam buffers e estoques. Um lote pago ocupa a máquina até ter espaço na saída. Scripts escolhem estoques mínimos, prioridades, reservas e quando recolher. Equipamentos e consumíveis chegam ao aventureiro responsável. Materiais brutos e intermediários abastecem a guilda.

Biblioteca, Academia, Santuário, Câmara de Invocação, Sala de Expedições, Portal e Tesouraria conectam a base à progressão da campanha. O Mercado negocia materiais renováveis com NPCs locais. A cotação varia por unidade e pelo estoque do comerciante. Os scripts escolhem quando comprar, vender ou produzir.

O grimório ensina a construir cadeias, calcular lotes, preservar energia, evitar saídas bloqueadas e negociar sob orçamento. A planta, o grafo e a fila mostram as consequências da estratégia no mundo. [Contrato de produção](production-09.md)

## Ferramentas do programador (implementação 10)

Três conhecimentos novos não dão poder no mundo, mas mudam como o jogador trabalha. O Depurador marca linhas na margem do editor e para o script antes delas, sem gastar ticks. Com ele o jogador avança uma instrução por vez, entrando, pulando ou saindo de funções, e observa variáveis e expressões somente leitura. Numa guilda, a parada pode congelar o mundo inteiro ou só aquele aventureiro. O Profiler mostra onde o tempo vai: cálculo, ação ou espera, por linha, função e chamada da API, com as linhas quentes destacadas no editor. O diagnóstico aponta deadlocks, esperas longas e gargalos industriais com evidência.

O Laboratório é um mundo de testes isolado, com visual próprio de papel quadriculado claro. Lá o jogador escreve funções `test_*` com `assert_equal`, confere métricas do mundo e compara duas versões do código nas mesmas sementes, com média, mediana e desvio. Também mede como o custo cresce com o tamanho da entrada, grava replays que o motor reproduz exatamente e volta no tempo até uma instrução. Nada do Laboratório volta para a campanha. A Biblioteca guarda versões do código com diferenças e restauração. [Ferramentas](developer-tools-10.md)

## Salão dos Desafios (implementação 11)

Os aventureiros podem entrar em dez tipos de tabuleiro, com dificuldade, custo, condição de vitória e recorde próprios. Código Python conduz Serpente, Guardiões, Tetraminós, Runas, Espelhos, Cerco, Circuitos, Sudoku, Xadrez e Autômatos. As lições conectam esses contextos a busca em grafos, planejamento, restrições, simulação e avaliação de estados. A interface permite ler as regras, escolher a tentativa e acompanhar o tabuleiro, o editor e as ferramentas da guilda.

Fragmentos de primeiras vitórias permitem forjar a Coroa. Escamas vêm de superar o comprimento já pago da Serpente e financiam modificadores. Artefatos alteram limites, direções ou as próprias regras do desafio. Os cenários do Laboratório permitem repetir a configuração e comparar estratégias sem alterar a campanha. [Regras e APIs](challenges-11.md)

## Implementação 12

A Academia Arcana fica disponível após o conhecimento de repetição. Dez trilhas ligam o Grimório a exercícios executáveis, aos contratos e às evidências de competência. O Mentor oferece ajuda por solicitação durante o estudo. O caso público pode ser praticado ou depurado no Laboratório. A submissão oficial recebe o resultado que combina casos públicos e ocultos.

A Torre da Computação tem 30 andares com seis provas. Cada aprovação abre o próximo andar e conserva o checkpoint. O Juiz usa o motor do jogo em mundos experimentais. A campanha recebe as moedas e medalhas elegíveis uma vez por versão do contrato. Contratos adicionais incluem minijogos e a cadeia industrial que repõe os próprios insumos durante a janela avaliada. [Academia e Torre](education-12.md) · [Balanceamento](balance-12.md)

## Implementação 13 — Portal das Três Marcas e endgame

A campanha tradicional termina quando o Rei dos Slimes, o Imperador Esqueleto e a Hidra Ancestral são vencidos e uma expedição é concluída. A Torre continua como trajetória educacional e não é exigida. O Portal das Três Marcas abre o endgame, e a campanha segue jogável depois dele.

- **Abismo Infinito.** Os andares são procedurais e têm 12 modificadores e 6 elites. A recompensa fica pendente até a extração e se perde na derrota. Cada decisão de descer, recuperar ou extrair é escrita em Python.
- **Boss Rush e Arena Arcana.** São três dificuldades. Os suprimentos são compartilhados por toda a sequência, e não é possível descansar nem fabricar dentro dela. A Arena Mestre e o Rush aceitam equipe de até 4 aventureiros da guilda.
- **Eventos dinâmicos opcionais.** São 8 e começam desligados.
- **Relíquias, conquistas e objetivos.** Há 8 relíquias, 41 conquistas e 9 objetivos de endgame.
- **Sandbox e editor de mapas.** Ambos são experimentais e não afetam a campanha.
- **New Game+.** Cria outro slot com 6 regras opcionais. A campanha original fica intacta, e nada de economia é transferido.
- **Projeto Gênesis.** Uma campanha experimental é conduzida do primeiro slime até 32 agentes autônomos apenas por manifesto e scripts Python. Há cinco modalidades.

[Endgame](endgame-13.md) · [Gênesis](genesis-13.md) · [Balanceamento](balance-13.md)

## Implementação 14.0 — Linguagem da campanha

Toda campanha tem uma identidade de linguagem definida na criação. Python é a opção ativa e corresponde à classe Guerreiro. As sete classes futuras aparecem como planejadas. A identidade não altera combate, economia, custos físicos ou recompensas. Toda a guilda usa a mesma linguagem e o New Game+ herda a origem.

O editor e a biblioteca acompanham a campanha. A biblioteca permite consultar revisões e bloqueia a restauração de código com identidade incompatível. Manifestos, replays e experimentos são validados na entrada. A Academia, o Grimório e o Mentor preservam as trilhas e os exemplos Python.

## JavaScript e Assassino (14.1)

O Assassino é a segunda classe jogável e usa JavaScript. Ele acessa o mesmo mundo, economia, guilda, base, minijogos, Academia, Torre, endgame e Gênesis do Guerreiro, com os mesmos números. A classe muda a linguagem, a aparência (capuz grafite, adagas douradas, sombra violeta) e o nome no log. As outras seis classes continuam planejadas. Subconjunto em [javascript-subset.md](javascript-subset.md).

### Conclusão da 14.1

O Assassino tem o mesmo conteúdo do Guerreiro: grimório completo em JavaScript, estratégias de referência para os três chefes, Abismo, Arena e Boss Rush, e uma campanha nova comprovada até o New Game+ só com código JavaScript. A classe continua sem bônus. As diferenças medidas vêm só do modelo de custo e estão em `balance-14.1.md`.

A estabilização validou uma tática de dano físico do Assassino contra o Rei dos Slimes e integrou a exploração adaptativa do Abismo D. O jogador controla esquiva, mecanismos, cura e extração por código e pela percepção disponível. Tempos de reação e taxas de extração medidos nas duas linguagens estão em [balance-14.1.md](balance-14.1.md).

## Java e Paladino (14.2)

O Paladino é a terceira classe jogável e usa Java. Armadura prateada, azul profundo, escudo e detalhes dourados identificam a classe, que não tem bônus de atributo. O conteúdo é o mesmo das outras classes: 141 tecnologias, Academia, Torre, dez minijogos, dez artefatos, guilda, base, endgame e Gênesis.

O programa começa com uma classe `Main` completa já escrita. A estrutura não custa conhecimento; variáveis, laços, métodos e coleções são desbloqueados como nas outras classes. O compilador aponta erros de tipo antes de o herói agir, e isso é parte da identidade da classe: o Paladino erra no papel, não na arena.

Campanhas das três linguagens convivem na lista de saves, que mostra a linguagem de cada uma. Go, C, C++ e Rust continuam indisponíveis.

## C# e Feiticeiro (14.3)

O Feiticeiro é a quarta classe jogável. Usa chapéu e manto vermelhos, cachecol e detalhes dourados e uma chama na mão. Seus atributos e regras são os mesmos do Guerreiro, Assassino e Paladino. A campanha C# tem editor local, Grimório, Academia, Torre, guilda, indústria, artefatos e endgame. [Subconjunto C#](csharp-subset.md)

## Go e Necromante (14.4)

O Necromante é a quinta classe jogável e usa Go. Atributos e regras são os mesmos das outras classes, e o conteúdo também: 141 tecnologias, Academia, Torre, minijogos, artefatos, guilda, base, endgame e Gênesis. Goroutines e canais rodam num agendador determinístico, mas só a goroutine principal age no mundo. [Subconjunto Go](go-subset.md)

## C e Guardião (14.5)

O Guardião é a sexta classe jogável e usa C. Atributos, regras e conteúdo são os mesmos das outras classes. O jogador gerencia memória com `malloc` e `free` numa memória virtual: ponteiro `NULL`, acesso fora dos limites, uso após `free` e leitura não inicializada param o script com uma explicação em português, em vez de corromper o jogo. Campanhas das seis linguagens convivem na lista de saves; C++ e Rust continuam indisponíveis. [Subconjunto C](c-subset.md)
