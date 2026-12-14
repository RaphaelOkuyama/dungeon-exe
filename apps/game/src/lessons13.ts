import type { Lesson } from './lessons';

/** Portal e endgame (impl. 13). Os exemplos funcionam mesmo antes do Portal: as funções devolvem False ou None. */
export const LESSONS_13: Lesson[] = [
  {
    id: 'abyss_portal',
    title: 'Abismo: enter_abyss(), descend() e extract()',
    what: [
      'Depois do Portal das Três Marcas, enter_abyss() abre o primeiro andar de uma expedição. Cada andar é uma masmorra gerada com objetivo e modificadores públicos.',
      'Ao concluir um andar, a tentativa entra em checkpoint. Daí você decide: descend() abre o próximo andar, extract() credita o tesouro pendente e encerra.',
      'Derrota perde o tesouro pendente, nunca o equipamento. get_abyss_modifiers() e get_extraction_state() dizem o que vale agora.',
    ],
    why: 'Risco contra recompensa é uma decisão de parada: continuar enquanto o ganho esperado supera a perda possível.',
    syntax: 'enter_abyss()\nget_abyss_depth()\nget_abyss_modifiers()\ncan_descend()\ndescend()\nextract()',
    params: 'enter_abyss aceita "classic", "endurance" ou "master"; as demais não recebem argumentos.',
    returns: 'bool / int ou None / lista de textos / bool / bool / bool',
    example:
      'if enter_abyss():\n    profundidade = get_abyss_depth()\n    regras = get_abyss_modifiers()\nif can_descend():\n    descend()',
    inGame:
      'O andar reutiliza a exploração das masmorras: névoa, portas, armadilhas e o Minotauro em andares com Caçada.',
    realWorld:
      'Políticas de parada aparecem em leilões, apostas de investimento e no problema da secretária.',
    mistakes: [
      { code: 'descend(2)', why: 'descend() não recebe argumentos: desce um andar por vez.' },
      { code: 'extract(True)', why: 'extract() não recebe argumentos.' },
    ],
    relations: ['dungeon_entry', 'vision'],
    exercise: 'Desça enquanto a vida estiver acima da metade e extraia caso contrário.',
  },
  {
    id: 'endgame_combat',
    title: 'Boss Rush e Arena: enter_boss_rush(), continue_endgame()',
    what: [
      'enter_boss_rush() enfrenta os três chefes em sequência; enter_arcane_arena() enfrenta adversários locais com regras conhecidas. Nenhum dos dois é PvP.',
      'Entre encontros a tentativa fica em checkpoint: continue_endgame() abre o próximo. Só a modalidade clássica recupera parte da vida e da mana.',
      'get_endgame_supplies_left() informa as doses restantes da sequência; elas não voltam entre chefes.',
    ],
    why: 'Uma sequência de combates obriga a planejar recursos para o conjunto, não para o primeiro inimigo.',
    syntax:
      'enter_boss_rush("classic")\nenter_arcane_arena("endurance")\ncontinue_endgame()\nget_endgame_stage()\nget_endgame_supplies_left()',
    params: 'Dificuldade: "classic", "endurance" ou "master".',
    returns: 'bool / bool / bool / int ou None / int ou None',
    example:
      'if enter_arcane_arena("classic"):\n    etapa = get_endgame_stage()\n    doses = get_endgame_supplies_left()',
    inGame: 'Endurance compartilha suprimentos e a Mestre acrescenta um encontro com quatro adversários.',
    realWorld: 'Orçamento de recursos em várias etapas: estoque para uma temporada, bateria para uma missão.',
    mistakes: [
      { code: 'continue_endgame(1)', why: 'continue_endgame() não recebe argumentos.' },
      { code: 'get_endgame_stage(0)', why: 'get_endgame_stage() não recebe argumentos.' },
    ],
    relations: ['abyss_portal', 'encounters'],
    exercise: 'Na Arena, só continue quando restar pelo menos uma dose.',
  },
  {
    id: 'dynamic_events',
    title: 'Eventos dinâmicos: get_active_events() e get_event_type()',
    what: [
      'Eventos só acontecem quando a guilda os aceita no painel do Portal. Usam o relógio da campanha: nada acontece com o jogo fechado.',
      'get_active_events() lista os IDs ativos. get_event_type(id), get_event_duration(id) e get_event_modifiers(id) descrevem cada um.',
      'Cumprir a meta do evento antes do fim rende recompensa. Eventos futuros só aparecem com a Relíquia da Antecipação equipada.',
    ],
    why: 'Automação robusta percebe mudanças no ambiente e troca de estratégia, em vez de repetir o mesmo plano.',
    syntax: 'get_active_events()\nget_event_type(id)\nget_event_duration(id)\nget_event_modifiers(id)',
    params: 'id: inteiro devolvido por get_active_events()',
    returns: 'lista de int / texto ou None / int ou None / lista ou None',
    example:
      'efeitos = {}\neventos = get_active_events()\nif eventos:\n    primeiro = eventos[0]\n    efeitos[primeiro] = get_event_duration(primeiro)',
    inGame:
      'A Migração atrasa o respawn; a Sobrecarga encarece ações físicas; a Feira interrompida suspende o mercado.',
    realWorld:
      'Sistemas de produção reagem a alertas: falta de insumo, pico de carga, manutenção programada.',
    mistakes: [
      { code: 'get_event_type()', why: 'get_event_type() precisa do ID do evento.' },
      { code: 'get_active_events(1)', why: 'get_active_events() não recebe argumentos.' },
    ],
    relations: ['abyss_portal', 'dicts'],
    exercise: 'Guarde num dicionário quantos ticks faltam para cada evento ativo.',
  },
];

LESSONS_13.push(
  {
    id: 'admin_automation',
    title: 'Automação administrativa: learn_tech()',
    what: [
      'learn_tech("id") compra um conhecimento pelo mesmo preço e com os mesmos pré-requisitos da Árvore. can_learn_tech("id") pergunta antes, sem gastar.',
      'Só o líder (ID 1) administra. Comprar não libera nada no script que já está rodando: o próximo script é validado com o que a campanha possui.',
    ],
    why: 'Um sistema que se instala sozinho precisa decidir a ordem das dependências: é o problema do bootstrap.',
    syntax: 'can_learn_tech("for_range")\nlearn_tech("for_range")',
    params: 'id do conhecimento, como aparece no Grimório.',
    returns: 'bool / bool',
    example: 'if can_learn_tech("print_tech"):\n    learn_tech("print_tech")',
    inGame:
      'No Projeto Gênesis, o coordenador do líder compra os conhecimentos da sua estratégia sem cliques.',
    realWorld:
      'Gerenciadores de pacotes e infraestrutura como código instalam dependências na ordem do grafo.',
    mistakes: [
      { code: 'learn_tech()', why: 'learn_tech() precisa do id do conhecimento.' },
      { code: 'learn_tech("voar")', why: 'O id precisa existir na Árvore do Conhecimento.' },
    ],
    relations: ['while', 'if'],
    exercise: 'Compre a coleta assim que ela ficar disponível.',
  },
  {
    id: 'orchestration',
    title: 'Orquestração: recruit_adventurer() e run_registered()',
    what: [
      'recruit_adventurer("nome") paga o custo normal e respeita a capacidade da guilda. run_registered(id, "script") reinicia outro aventureiro com um script registrado.',
      'get_script_state(id) devolve IDLE, RUNNING, COMPLETED ou ERROR: é assim que o coordenador percebe uma falha e reinicia o trabalho. Partidas do mesmo aventureiro exigem 100 ticks de intervalo.',
      'Os scripts registrados são fixos: no Gênesis vêm do manifesto. Ninguém lê as variáveis de outro aventureiro.',
      'Bootstrap no Gênesis: o manifesto só liga etapas (comprar, rodar, esperar um gatilho). Toda decisão recorrente, como recrutar, reiniciar ou escolher o que produzir, fica no Python do coordenador.',
      'Resiliência: percorra get_adventurers() em laço, compare get_script_state() com o estado desejado e chame run_registered() para quem estiver em ERROR, IDLE ou COMPLETED. A avaliação Absoluta derruba um agente de propósito e exige que o coordenador o recupere.',
    ],
    why: 'Orquestradores mantêm o estado desejado: observam, comparam e corrigem, sem saber como cada tarefa funciona por dentro.',
    syntax: 'recruit_adventurer("Bia")\nrun_registered(2, "coleta")\nget_script_state(2)\nstop_adventurer(2)',
    params: 'id do aventureiro (2 a 32) e id do script registrado.',
    returns: 'bool / bool / texto ou None / bool',
    example:
      'scripts = get_registered_scripts()\nestado = get_script_state(2)\nif estado:\n    run_registered(2, "coleta")',
    inGame: 'Um líder coordenador pode manter 31 produtores trabalhando e reiniciar quem parar.',
    realWorld: 'Kubernetes, systemd e supervisores de processos reiniciam serviços que falham.',
    mistakes: [
      {
        code: 'run_registered(1, "coleta")',
        why: 'O líder não troca o próprio script: atribua a outro aventureiro (2 a 32).',
      },
      { code: 'get_script_state()', why: 'get_script_state() precisa de um ID.' },
    ],
    relations: ['admin_automation', 'guild_company'],
    exercise: 'Reinicie cada aventureiro cujo script terminou com erro.',
  },
);
