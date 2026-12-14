import type { Lesson } from './lessons';

/** Implementação 04: economia, energia, água, catalisadores, corrupção e automação. */
export const LESSONS_04: Lesson[] = [
  {
    id: 'energy_control',
    title: 'Energia arcana: consumo e velocidade',
    what: [
      'Energia arcana é um recurso que o guerreiro gasta para agir mais rápido. Com o modo ligado, cada ação elegível (atacar, coletar, mover, limpar, trocar) dura metade do tempo e custa 1 unidade de energia a cada 100 ticks nominais.',
      'set_energy_mode(EnergyMode.Auto) liga o consumo; EnergyMode.Off desliga; EnergyMode.Reserve respeita uma reserva mínima. is_energy_active() diz se a última ação foi energizada. get_capacity(Resource.Energy) devolve o limite de armazenamento.',
      'A cobrança acontece no início da ação. Sem energia suficiente a ação roda na velocidade normal: o algoritmo nunca para por falta de energia. Sensores e contas do programa não gastam energia.',
    ],
    why: 'Energia não é de graça: alguém precisa invocar, medir e derrotar elementais para repô-la. É a primeira lição de sustentabilidade: o que você gasta precisa ser reposto.',
    syntax: 'set_energy_mode(EnergyMode.Auto)\nis_energy_active()\nget_capacity(Resource.Energy)',
    params: 'modo: EnergyMode.Off, EnergyMode.Auto ou EnergyMode.Reserve; recurso: Resource.Energy',
    returns: 'None / bool / int',
    example:
      'set_energy_mode(EnergyMode.Auto)\ncap = get_capacity(Resource.Energy)\nif is_energy_active():\n    attack()',
    inGame:
      'A energia que passa da capacidade é desperdiçada e aparece no painel econômico. Melhorias de armazenamento, eficiência e velocidade são repetíveis e ficam cada vez mais caras.',
    realWorld:
      'Baterias, orçamentos e limites de taxa: gastar mais rápido só vale enquanto houver o que gastar.',
    mistakes: [
      { code: 'set_energy_mode(1)', why: 'O modo deve ser uma constante, como EnergyMode.Auto.' },
      {
        code: 'set_energy_mode(EnergyMode.Fast)',
        why: 'EnergyMode.Fast não existe. Use Off, Auto ou Reserve.',
      },
      { code: 'get_capacity(1)', why: 'get_capacity() espera um recurso, como Resource.Energy.' },
    ],
    relations: ['energy', 'energy_reserve'],
    exercise:
      'Escreva um laço que liga a energia só quando houver mais de 50 unidades e desliga abaixo disso. O que acontece com a produção?',
  },
  {
    id: 'energy_reserve',
    title: 'Reserva de energia',
    what: [
      'set_energy_reserve(n) define quantas unidades de energia nunca serão gastas pelo modo EnergyMode.Reserve. O motor só energiza uma ação quando o estoque, depois do gasto, continuaria acima da reserva.',
      'A reserva não impede você de usar a energia por outros meios: é uma regra do consumo automático. Estoque, capacidade, consumo e reserva são coisas diferentes.',
    ],
    why: 'Estoque mínimo é um padrão clássico de automação: guarde o suficiente para emergências e use apenas o excedente.',
    syntax: 'set_energy_reserve(100)',
    params: 'quantidade: inteiro maior ou igual a zero',
    returns: 'None',
    example: 'set_energy_mode(EnergyMode.Reserve)\nset_energy_reserve(100)',
    inGame:
      'Reserva alta deixa o guerreiro mais lento, mas protege energia para tarefas importantes. O limite máximo é a capacidade de armazenamento.',
    realWorld: 'Fundos de emergência, limites de estoque de segurança e watermarks de filas.',
    mistakes: [
      { code: 'set_energy_reserve(-5)', why: 'A reserva não pode ser negativa.' },
      { code: 'set_energy_reserve("cem")', why: 'A reserva deve ser um número inteiro.' },
    ],
    relations: ['energy_control'],
    exercise:
      'Descubra qual reserva mantém o guerreiro energizado a maior parte do tempo sem zerar o estoque.',
  },
  {
    id: 'econ_stats',
    title: 'Painel de Economia: produção, consumo e saldo',
    what: [
      'O painel de Economia mostra, para cada recurso, o estoque, a produção, o consumo e o saldo líquido por minuto simulado, calculados a partir das transações reais do motor.',
      'Há duas janelas: último minuto e últimos cinco minutos. Quando o jogo ainda não observou o intervalo inteiro, o painel mostra quantos segundos foram de fato observados.',
      'Se o saldo é negativo, o painel estima em quantos minutos o estoque acaba, mantido o ritmo recente. É uma estimativa, não uma garantia.',
    ],
    why: 'Automação sustentável exige medir: produzir muito de um material não adianta se aquilo que você gasta para produzi-lo não é reposto.',
    syntax: 'get_resource(Resource.Energy)',
    params: 'recurso: Resource.*',
    returns: 'int',
    example: 'e = get_resource(Resource.Energy)\nif e < 20:\n    attack()',
    inGame: 'Use o saldo para decidir o que produzir em seguida e quando parar de gastar.',
    realWorld:
      'Painéis de métricas e alertas de capacidade seguem a mesma lógica: taxa de entrada menos taxa de saída.',
    mistakes: [
      { code: 'get_resource(Resource.Mana)', why: 'Resource.Mana não existe. Veja a lista de recursos.' },
      { code: 'get_resource()', why: 'get_resource() precisa de um recurso.' },
    ],
    relations: ['energy_control', 'resource_sense'],
    exercise:
      'Escreva um laço que só gasta um recurso quando o estoque passa de um mínimo definido por você.',
  },
  {
    id: 'holy_spring',
    title: 'Fonte sagrada: produção passiva e capacidade',
    what: [
      'A fonte sagrada gera 1 unidade de água sagrada a cada 200 ticks simulados, sem você fazer nada. A reserva tem capacidade 100: o que passa do limite é desperdiçado.',
      'A produção só avança enquanto o tempo simulado corre: pausar congela a fonte e fechar o jogo não gera água. get_capacity(Resource.HolyWater) mostra o limite.',
    ],
    why: 'Produção passiva é um recurso que você não controla diretamente: o que dá para controlar é quando e onde gastá-lo. Deixar o reservatório encher é perder produção.',
    syntax: 'get_resource(Resource.HolyWater)\nget_capacity(Resource.HolyWater)',
    params: 'recurso: Resource.HolyWater',
    returns: 'int',
    example: 'w = get_resource(Resource.HolyWater)\ncap = get_capacity(Resource.HolyWater)',
    inGame: 'Melhorias repetíveis aumentam a capacidade e aceleram a fonte, com custos crescentes.',
    realWorld: 'Filas com capacidade e geradores contínuos: se ninguém consome, a produção é perdida.',
    mistakes: [
      {
        code: 'get_resource(Resource.Water)',
        why: 'Resource.Water não existe. O nome é Resource.HolyWater.',
      },
      { code: 'get_capacity(2)', why: 'get_capacity() espera um recurso, como Resource.HolyWater.' },
    ],
    relations: ['holy_apply', 'energy_control'],
    exercise: 'Calcule em quantos ticks o reservatório vazio enche sem consumo.',
  },
  {
    id: 'holy_apply',
    title: 'use_holy_water(): aplicar bênção',
    what: [
      'use_holy_water() gasta 1 água sagrada e aumenta em 25% a bênção da célula atual (máximo 100%). Custa 30 ticks. Falha, sem custo, se não houver água ou se a célula já estiver em 100%.',
      'Bênção acelera a materialização de criaturas: 0% = velocidade 1×, 100% = 5×. A bênção diminui devagar com o tempo, então aplique pouco antes de invocar criaturas demoradas.',
    ],
    why: 'Recursos limitados pedem prioridades: aplique onde o ganho de tempo é maior e evite desperdício.',
    syntax: 'use_holy_water()',
    params: 'nenhum',
    returns: 'bool',
    example: 'if get_resource(Resource.HolyWater) > 0:\n    use_holy_water()',
    inGame: 'Criaturas lentas (Elemental de Cristal, 200 ticks) ganham mais com a bênção do que as rápidas.',
    realWorld: 'Alocar um recurso escasso onde ele reduz mais tempo: priorização.',
    mistakes: [
      { code: 'use_holy_water(1)', why: 'use_holy_water() não recebe argumentos.' },
      { code: 'use_holy_water', why: 'Sem parênteses é só o nome. Escreva use_holy_water().' },
    ],
    relations: ['holy_spring', 'blessing_sense'],
    exercise: 'Aplique água só quando a materialização mais demorada acabar de começar.',
  },
  {
    id: 'blessing_sense',
    title: 'get_blessing(): controle por limiar',
    what: [
      'get_blessing() devolve a bênção da célula atual como número de 0.0 a 1.0. Compare com um limiar para decidir se vale gastar mais água.',
      'Como a bênção decai, um limiar (por exemplo, manter acima de 0.5) evita tanto o desperdício quanto a espera.',
    ],
    why: 'Controle por limiar é a base de termostatos e de qualquer regra do tipo "mantenha acima de X".',
    syntax: 'get_blessing()',
    params: 'nenhum',
    returns: 'float',
    example: 'if get_blessing() < 0.5:\n    use_holy_water()',
    inGame: 'Aplicar sempre antes de cada invocação gasta mais água do que manter um nível mínimo.',
    realWorld: 'Termostatos, escalonadores e alertas funcionam por limiares.',
    mistakes: [
      { code: 'get_blessing(0.5)', why: 'get_blessing() não recebe argumentos.' },
      { code: 'if get_blessing() < None:\n    attack()', why: 'Não dá para comparar um número com None.' },
    ],
    relations: ['holy_apply'],
    exercise: 'Mantenha a bênção entre 0.5 e 0.75 gastando o mínimo de água.',
  },
  {
    id: 'catalysts',
    title: 'Catalisadores: fabricar e usar',
    what: [
      'craft_catalyst(n) faz n fabricações: cada uma gasta 4 gelatinas, 2 ossos e 1 cristal e rende 3 catalisadores. Leva 100 ticks por fabricação. A conta é atômica: sem material suficiente nada é gasto e a função devolve False.',
      'use_catalyst() gasta 1 catalisador na criatura que está materializando na célula atual e remove 20% do trabalho base da materialização. Só vale uma vez por criatura: não empilha. Com água sagrada, o catalisador corta trabalho e a bênção acelera o que sobra.',
      'Cada uso acumula corrupção. Ao chegar a 5, a criatura tratada fica corrompida e o contador zera.',
      'Para saber quantos catalisadores você tem use a consulta genérica get_resource(Resource.Catalyst), a mesma dos outros recursos (não existe um get_catalyst() separado).',
    ],
    why: 'Toda otimização tem um custo escondido. Aqui, ganhar tempo agora aumenta o risco de uma criatura que rende menos material.',
    syntax: 'craft_catalyst(quantidade)\nuse_catalyst()',
    params: 'quantidade: inteiro de 1 a 20',
    returns: 'bool',
    example:
      'craft_catalyst(1)\nclear_tile()\nprepare_circle()\nsummon(Enemy.CrystalElemental)\nuse_catalyst()',
    inGame:
      'A invocação e as instruções seguintes também gastam ticks: criaturas rápidas, como o Esqueleto, terminam antes de use_catalyst() rodar. Use em criaturas lentas, como o Elemental de Cristal, e só quando o tempo economizado compensar a corrupção acumulada.',
    realWorld: 'Dívida técnica: um atalho que acelera hoje e cobra juros depois.',
    mistakes: [
      { code: 'craft_catalyst()', why: 'craft_catalyst() precisa da quantidade de fabricações.' },
      { code: 'craft_catalyst("dois")', why: 'A quantidade deve ser um número inteiro.' },
      { code: 'use_catalyst(1)', why: 'use_catalyst() não recebe argumentos.' },
    ],
    relations: ['holy_apply', 'corruption_sense'],
    exercise:
      'Fabrique 6 catalisadores e use um por esqueleto até ver a primeira corrupção. Quantos usos foram?',
  },
  {
    id: 'corruption_sense',
    title: 'Corrupção: is_corrupted() e get_corruption()',
    what: [
      'is_corrupted() diz se a criatura da célula atual está corrompida. get_corruption() devolve a corrupção acumulada (0 a 4); ao chegar a 5, a próxima criatura tratada se corrompe e o contador zera.',
      'Criatura corrompida rende metade do material (arredondado para baixo) e ainda gera essência corrompida. Ela não funde, não vale como guardião do tabuleiro, nem como máxima de energia, nem como parceira de ressonância.',
    ],
    why: 'Medir antes de agir evita surpresas: o sensor deixa o programa decidir se vale arriscar mais um uso.',
    syntax: 'is_corrupted()\nget_corruption()',
    params: 'nenhum',
    returns: 'bool / int',
    example: 'if get_corruption() < 4:\n    attack()',
    inGame: 'Essência é útil, mas custa o material da criatura. Planeje quais criaturas valem corromper.',
    realWorld: 'Contadores de erro e orçamentos de risco funcionam como esse limiar.',
    mistakes: [
      { code: 'is_corrupted(1)', why: 'is_corrupted() não recebe argumentos.' },
      { code: 'get_corruption(1)', why: 'get_corruption() não recebe argumentos.' },
    ],
    relations: ['catalysts'],
    exercise: 'Escreva um laço que usa catalisadores só enquanto get_corruption() for menor que 4.',
  },
  {
    id: 'auto_research',
    title: 'Pesquisa automatizada: unlock() pelo código',
    what: [
      'is_unlocked(Technology.X) diz se o conhecimento já foi adquirido. can_unlock(Technology.X) diz se dá para comprar agora (pré-requisitos, nível e todos os custos). get_unlock_cost(Technology.X) devolve o custo em moedas. unlock(Technology.X) compra, com a mesma validação e o mesmo custo da Árvore do Conhecimento.',
      'O nome da constante é o id em PascalCase: energy_control vira Technology.EnergyControl. Se não for possível comprar, unlock() devolve False e não gasta nada.',
      'Conhecimento comprado durante a execução vale só para códigos validados depois: o programa em andamento já foi checado com o que você tinha ao apertar Executar.',
    ],
    why: 'Automatizar decisões de investimento é o passo final da automação econômica: o programa passa a decidir quando evoluir.',
    syntax:
      'is_unlocked(Technology.X)\ncan_unlock(Technology.X)\nget_unlock_cost(Technology.X)\nunlock(Technology.X)',
    params: 'tecnologia: Technology.NomeEmPascalCase',
    returns: 'bool / int',
    example: 'if can_unlock(Technology.HolySpring):\n    unlock(Technology.HolySpring)',
    inGame: 'Combine com get_resource() para só gastar moedas acima de uma reserva.',
    realWorld: 'Autoscaling e pipelines de implantação decidem sozinhos quando investir mais recursos.',
    mistakes: [
      { code: 'unlock("skeleton")', why: 'unlock() espera uma constante, como Technology.Skeleton.' },
      { code: 'is_unlocked(Technology.Inexistente)', why: 'Essa tecnologia não existe.' },
      { code: 'can_unlock()', why: 'can_unlock() precisa de uma tecnologia.' },
    ],
    relations: ['econ_stats'],
    exercise: 'Escreva um programa que só compra a próxima tecnologia se sobrar pelo menos 100 moedas.',
  },
];
