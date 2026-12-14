import { TECHS, closureOf } from '@dungeon/engine';
import { stratH } from '../balance/strategies06';
import { strategy07 } from '../balance/strategies07';
import type { GenesisManifest } from './genesis';

/**
 * Soluções de referência do Projeto Gênesis (impl. 13). Tudo é decidido por scripts Python ou pelo manifesto:
 * o manifesto só faz o bootstrap (antes de existir `learn_tech`) e troca de coordenador quando o anterior termina.
 * Cada coordenador referencia apenas funções que a campanha já possui no momento da ativação.
 */
type Script = GenesisManifest['scripts'][number];
type Stage = GenesisManifest['stages'][number];

const q = (ids: readonly string[]) => '[' + ids.map((id) => `"${id}"`).join(', ') + ']';
const indent = (code: string, n = 4) =>
  code
    .split('\n')
    .map((line) => (line ? ' '.repeat(n) + line : line))
    .join('\n');

/** Antes de existir listas e funções: compra em ordem fixa entre colheitas. */
function firstCoordinator(order: string[], gate: [string, string]) {
  const buys = order.map((id) => `    if can_learn_tech("${id}"):\n        learn_tech("${id}")`).join('\n');
  return `while True:\n    attack()\n    collect()\n${buys}\n    if has_tech("${gate[0]}"):\n        if can_learn_tech("${gate[1]}"):\n            learn_tech("${gate[1]}")`;
}

/**
 * Coordenador genérico: compra o plano conforme pode e produz o que falta. `produce` é o corpo de produzir();
 * `ready` é uma condição extra de término (além de ter o plano inteiro).
 */
function coordinator(plan: string[], produce: string, ready = 'True', prelude = '') {
  return `PLANO = ${q(plan)}
${prelude}
def comprar():
    for t in PLANO:
        if can_learn_tech(t):
            learn_tech(t)

def pronto():
    for t in PLANO:
        if not has_tech(t):
            return False
    return ${ready}

def colher(n):
    for k in range(n):
        attack()
        collect()

def produzir():
${indent(produce)}

while not pronto():
    comprar()
    produzir()
`;
}

const R = (id: string) => `get_resource(Resource.${id})`;

/** Invocação (mesma rotina das jornadas 07/09). Só cita prepare_circle/use_catalyst quando já existem. */
const summoner = (circle: boolean, catalyst: boolean) => `
def invocar(tipo, n${catalyst ? ', catalisar' : ''}):
    for k in range(n):
        if not can_summon(tipo):
            clear_tile()
${circle ? '        if tipo != Enemy.Skeleton:\n            prepare_circle()\n' : ''}        if summon(tipo):
${catalyst ? '            if catalisar:\n                use_catalyst()\n' : ''}            wait(220)
            attack()
            attack()
            attack()
            attack()
            collect()
    if can_summon(tipo):
        clear_tile()
`;

/** Script dos membros: cada um vai para a própria célula (pelo ID) e colhe slimes. */
const FIELD = `eu = get_self_id() - 1
alvo_x = eu % get_width()
alvo_y = (eu // get_width()) % get_height()
while get_pos_x() != alvo_x:
    move(East)
while get_pos_y() != alvo_y:
    move(North)
while True:
    attack()
    collect()`;

const GUILD_UP = `
def guilda(alvo):
    n = len(get_adventurers())
    if n < alvo:
        if recruit_adventurer("Agente"):
            run_registered(n + 1, "campo")
    for a in get_adventurers():
        if a > 1:
            estado = get_script_state(a)
            if estado == "ERROR" or estado == "IDLE" or estado == "COMPLETED":
                run_registered(a, "campo")
`;

/** Fecho de pré-requisitos em ordem da árvore: o plano que o jogador montaria lendo a Árvore. */
const plan = (...goals: string[]) => {
  const need = new Set(goals.flatMap((g) => closureOf(g)));
  return TECHS.map((t) => t.id).filter((id) => need.has(id));
};

const COMBAT_GEAR = [
  'arena2',
  'maze_craft',
  'vision_range',
  'trap_sense',
  'boss_sense',
  'position_sense',
  'weakness_sense',
  'behavior_sense',
  'charge',
  'skill_magic',
  'skill_support',
  'antidote',
  'item_sense',
  'gear_upgrade',
  'for_range',
  'else_elif',
  'bool_ops',
  'time_sense',
  'flow',
];

function stages(): { scripts: Script[]; stages: Stage[] } {
  const scripts: Script[] = [
    { id: 'ataque', version: 1, requires: [], source: 'attack()' },
    {
      id: 'coleta',
      version: 1,
      requires: ['collect'],
      source: Array(10).fill('attack()\ncollect()').join('\n'),
    },
    { id: 'repeticao', version: 1, requires: ['while'], source: 'while True:\n    attack()\n    collect()' },
    {
      id: 'fundacao',
      version: 1,
      requires: ['admin_automation'],
      source: firstCoordinator(
        [
          'movement',
          'variables',
          'compare',
          'for_range',
          'else_elif',
          'bool_ops',
          'resource_sense',
          'math',
          'pos_sense',
          'functions',
          'params',
          'returns',
        ],
        ['returns', 'lists'],
      ),
    },
    {
      id: 'invocacao',
      version: 1,
      requires: ['lists', 'returns', 'resource_sense'],
      source: coordinator(
        ['time_sense', 'arena2', 'tile_clear', 'summon_basic', 'skeleton', 'print_tech'],
        'colher(12)',
      ),
    },
    {
      id: 'materiais',
      version: 1,
      requires: ['skeleton', 'time_sense'],
      source: coordinator(
        ['circle', 'crystal', 'guild_company', 'tuples', 'arena3'],
        `if ${R('Gelatin')} < 60:\n    colher(12)\nelif ${R('Bones')} < 35:\n    invocar(Enemy.Skeleton, 8)\nelse:\n    colher(12)`,
        'True',
        summoner(false, false),
      ),
    },
    {
      id: 'economia',
      version: 1,
      requires: ['crystal', 'guild_company'],
      source: coordinator(
        ['creature_state', 'golem', 'measure', 'energy', 'catalysts', 'orchestration', 'guild_group'],
        `if ${R('Gelatin')} < 80:\n    colher(12)\nelif ${R('Bones')} < 40:\n    invocar(Enemy.Skeleton, 8)\nelif ${R('Crystals')} < 45:\n    invocar(Enemy.CrystalElemental, 8)\nelse:\n    colher(12)`,
        'True',
        summoner(true, false),
      ),
    },
    {
      id: 'guilda',
      version: 1,
      requires: ['orchestration', 'guild_group', 'golem', 'energy', 'catalysts'],
      source: coordinator(
        [
          'guild_squad',
          'vitals',
          'equipment',
          'crafting',
          'base_construction',
          'base_industry',
          'base_refining',
        ],
        `guilda(8)
if ${R('Gelatin')} < 100:
    colher(12)
elif ${R('Bones')} < 40:
    invocar(Enemy.Skeleton, 8, False)
elif ${R('Crystals')} < 45:
    invocar(Enemy.CrystalElemental, 8, False)
elif ${R('Cores')} < 12:
    invocar(Enemy.Golem, 6, False)
elif ${R('Energy')} < 20:
    invocar(Enemy.EnergyElemental, 6, False)
elif ${R('Catalyst')} < 3:
    craft_catalyst(3)
elif ${R('Essence')} < 3:
    invocar(Enemy.CrystalElemental, 5, True)
else:
    colher(12)`,
        `len(get_adventurers()) >= 8 and ${R('Essence')} > 0 and ${R('Energy')} > 0`,
        summoner(true, true) + GUILD_UP,
      ),
    },
    {
      id: 'base',
      version: 1,
      requires: ['base_refining', 'base_industry'],
      source: `def colher(n):
    for k in range(n):
        attack()
        collect()

def obra(tipo, x, y):
    while not can_build(tipo, x, y):
        colher(6)
    i = build(tipo, x, y)
    while get_facility_level(i) < 1:
        wait(50)
    return i

obra(Building.Headquarters, 1, 1)
expand_base()
refinaria = obra(Building.Refinery, 3, 1)
obra(Building.Alchemist, 3, 3)
for k in range(2):
    j = enqueue_production(refinaria, IndustrialRecipe.ConcentratedGel, 1)
    while get_job_state(j) != "READY":
        wait(20)
    collect_production(j)`,
    },
    {
      id: 'preparo',
      version: 1,
      requires: ['crafting', 'catalysts', 'orchestration'],
      source: coordinator(
        plan(...COMBAT_GEAR, 'rune'),
        `guilda(8)
if ${R('Gelatin')} < 170:
    colher(12)
elif ${R('Bones')} < 65:
    invocar(Enemy.Skeleton, 8, False)
elif ${R('Crystals')} < 55:
    invocar(Enemy.CrystalElemental, 8, False)
elif ${R('Cores')} < 17:
    invocar(Enemy.Golem, 6, False)
elif has_tech("rune") and ${R('Runes')} < 6:
    invocar(Enemy.RuneGuardian, 6, False)
else:
    colher(12)`,
        `${R('Runes')} >= 5 and ${R('Bones')} >= 65 and ${R('Crystals')} >= 49 and ${R('Gelatin')} >= 170`,
        summoner(true, true) + GUILD_UP,
      ),
    },
    {
      id: 'equipar',
      version: 1,
      requires: ['gear_upgrade', 'antidote', 'item_sense'],
      source: [
        'craft(Recipe.ArcaneStaff)',
        'equip(get_items(Slot.Weapon)[1])',
        'craft(Recipe.CrystalArmor)',
        'equip(get_items(Slot.Armor)[0])',
        'craft(Recipe.RunicShield)',
        'equip(get_items(Slot.Offhand)[0])',
        'craft(Recipe.GreaterHealthPotion, 3)',
        'craft(Recipe.GreaterManaPotion, 2)',
        'craft(Recipe.Antidote, 2)',
      ].join('\n'),
    },
  ];
  const stages: Stage[] = [
    {
      kind: 'run',
      id: 'primeiro_slime',
      actor: 1,
      script: 'ataque',
      until: { kind: 'completed' },
      ticks: 1000,
    },
    { kind: 'buy', id: 'estudar_coleta', tech: 'collect' },
    {
      kind: 'run',
      id: 'lote_inicial',
      actor: 1,
      script: 'coleta',
      until: { kind: 'completed' },
      ticks: 4000,
    },
    { kind: 'buy', id: 'estudar_repeticao', tech: 'while' },
    {
      kind: 'run',
      id: 'renda_inicial',
      actor: 1,
      script: 'repeticao',
      until: { kind: 'resource', resource: 'coins', atLeast: 60 },
      ticks: 60_000,
    },
    { kind: 'buy', id: 'estudar_sensor', tech: 'enemy_sense' },
    { kind: 'buy', id: 'estudar_condicao', tech: 'if' },
    { kind: 'buy', id: 'estudar_administracao', tech: 'admin_automation' },
    {
      kind: 'run',
      id: 'fundacao',
      actor: 1,
      script: 'fundacao',
      until: { kind: 'knowledge', tech: 'lists' },
      ticks: 400_000,
    },
    {
      kind: 'run',
      id: 'invocacao',
      actor: 1,
      script: 'invocacao',
      until: { kind: 'completed' },
      ticks: 400_000,
    },
    {
      kind: 'run',
      id: 'materiais',
      actor: 1,
      script: 'materiais',
      until: { kind: 'completed' },
      ticks: 600_000,
    },
    {
      kind: 'run',
      id: 'economia',
      actor: 1,
      script: 'economia',
      until: { kind: 'completed' },
      ticks: 800_000,
    },
    { kind: 'run', id: 'guilda', actor: 1, script: 'guilda', until: { kind: 'completed' }, ticks: 1_000_000 },
    { kind: 'run', id: 'base', actor: 1, script: 'base', until: { kind: 'completed' }, ticks: 300_000 },
    {
      kind: 'run',
      id: 'preparo',
      actor: 1,
      script: 'preparo',
      until: { kind: 'completed' },
      ticks: 1_000_000,
    },
    { kind: 'run', id: 'equipar', actor: 1, script: 'equipar', until: { kind: 'completed' }, ticks: 20_000 },
    {
      kind: 'run',
      id: 'rei',
      actor: 1,
      script: 'rei',
      until: { kind: 'boss', id: 'slime_king' },
      ticks: 60_000,
      retries: 2,
    },
  ];
  return { scripts, stages };
}

export function genesisSpecialist(seed = 7): GenesisManifest {
  const { scripts, stages: list } = stages();
  scripts.push({ id: 'campo', version: 1, requires: ['pos_sense', 'guild_company'], source: FIELD });
  scripts.push({ id: 'rei', version: 1, requires: ['boss_sense'], source: stratH('SlimeKing') });
  return {
    formatVersion: 1,
    name: 'Gênesis Especialista',
    language: 'python',
    seed,
    mode: 'specialist',
    scripts,
    stages: list,
    limits: { ticks: 6_000_000, instructions: 20_000_000 },
  };
}

/** Mestre: o Especialista e mais uma expedição ao labirinto, com ouro ancestral e retorno. */
export function genesisMaster(seed = 7): GenesisManifest {
  const base = genesisSpecialist(seed);
  base.scripts.push({
    id: 'labirinto',
    version: 1,
    requires: ['maze_craft'],
    source: strategy07('N', 'Maze', { size: 5 }),
  });
  base.stages.push({
    kind: 'run',
    id: 'labirinto',
    actor: 1,
    script: 'labirinto',
    until: { kind: 'dungeon' },
    ticks: 400_000,
    retries: 2,
  });
  return { ...base, name: 'Gênesis Mestre', mode: 'master' };
}

/** Cada membro vai à própria célula (pelo ID), sem coordenadas fixas do mapa. */
const GO_HOME = `eu = get_self_id() - 1
alvo_x = eu % get_width()
alvo_y = (eu // get_width()) % get_height()
while get_pos_x() != alvo_x:
    move(East)
while get_pos_y() != alvo_y:
    move(North)
`;

/** Invocador contínuo (mesma lógica da Cadeia Autossuficiente da 12), com teto pelo estoque. */
const keeper = (entity: string, resource: string, cap: number, circle: boolean) =>
  GO_HOME +
  `clear_tile()
${circle ? 'prepare_circle()\n' : ''}while True:
    estado = get_enemy_state()
    if estado == EnemyState.Ready:
        attack()
    elif estado == EnemyState.Defeated:
        collect()
    elif estado == EnemyState.Failed:
        clear_tile()
${circle ? '        if get_tile_type() == Tile.Stone:\n            prepare_circle()\n' : ''}    elif estado == EnemyState.Empty and get_resource(Resource.${resource}) < ${cap}:
        if can_summon(Enemy.${entity}):
            summon(Enemy.${entity})
    wait(25)`;

/** Operador de instalação: procura a instalação pelo tipo a cada ciclo (não conhece IDs de antemão). */
const operator = (building: string, recipe: string, condition: string, pause: number) => `def local(tipo):
    for f in get_facilities():
        if get_facility_type(f) == tipo:
            return f
    return None

def produzir(estrutura, receita):
    lote = enqueue_production(estrutura, receita, 1)
    if lote != None:
        while not collect_production(lote):
            wait(35)

while True:
    f = local(Building.${building})
    if f != None and ${condition}:
        produzir(f, IndustrialRecipe.${recipe})
    wait(${pause})`;

/** Papel de cada ID (2..32). */
const ROLES: string[] = [
  ...Array<string>(4).fill('ossos'),
  ...Array<string>(4).fill('cristais'),
  ...Array<string>(4).fill('nucleos'),
  'carga',
  'gel',
  'racoes',
  ...Array<string>(16).fill('campo'),
];

const AUTONOMY = coordinator(
  plan('arena8', 'guild_grand', 'base_energy', 'base_expeditions', 'energy_control'),
  `obras()
guilda32()
if ${R('Gelatin')} < 200:
    colher(12)
elif ${R('Bones')} < 40:
    invocar(Enemy.Skeleton, 6, False)
elif ${R('Crystals')} < 45:
    invocar(Enemy.CrystalElemental, 6, False)
elif ${R('Cores')} < 25:
    invocar(Enemy.Golem, 6, False)
else:
    colher(12)`,
  'False',
  summoner(true, true) +
    `
PAPEL = ${q(['', '', ...ROLES])}

def guilda32():
    n = len(get_adventurers())
    if n < 32 and has_tech("guild_grand"):
        if recruit_adventurer("Agente"):
            run_registered(n + 1, PAPEL[n + 1])
    for a in get_adventurers():
        if a > 1:
            estado = get_script_state(a)
            if estado != "RUNNING" and estado != "PAUSED":
                run_registered(a, PAPEL[a])

def tem(tipo):
    for f in get_facilities():
        if get_facility_type(f) == tipo:
            return True
    return False

def erguer(tipo):
    if tem(tipo):
        return True
    for y in range(1, 12):
        for x in range(1, 12):
            if can_build(tipo, x, y):
                build(tipo, x, y)
                return True
    expand_base()
    return False

def obras():
    if has_tech("base_energy"):
        erguer(Building.ArcaneTower)
    if has_tech("base_expeditions"):
        erguer(Building.ExpeditionHall)
`,
);

/** Absoluto: o Mestre, depois 32 aventureiros com papéis reais, uma falha controlada e 30 min de operação. */
export function genesisAbsolute(seed = 7, mode: 'absolute' | 'endurance' = 'absolute'): GenesisManifest {
  const base = genesisMaster(seed);
  const window = mode === 'endurance' ? 360_000 : 180_000;
  base.scripts.push(
    { id: 'autonomia', version: 1, requires: ['orchestration', 'base_construction'], source: AUTONOMY },
    {
      id: 'ossos',
      version: 1,
      requires: ['skeleton', 'creature_state'],
      source: keeper('Skeleton', 'Bones', 60, false),
    },
    {
      id: 'cristais',
      version: 1,
      requires: ['crystal', 'creature_state'],
      source: keeper('CrystalElemental', 'Crystals', 60, true),
    },
    {
      id: 'nucleos',
      version: 1,
      requires: ['golem', 'creature_state'],
      source: keeper('Golem', 'Cores', 30, true),
    },
    {
      id: 'carga',
      version: 1,
      requires: ['base_energy'],
      source: operator('ArcaneTower', 'ArcaneCharge', `${R('Energy')} < 40`, 180),
    },
    {
      id: 'gel',
      version: 1,
      requires: ['base_refining'],
      source: operator('Refinery', 'ConcentratedGel', 'get_material_stock(Material.gel) < 6', 170),
    },
    {
      id: 'racoes',
      version: 1,
      requires: ['base_expeditions', 'training_field', 'alchemy'],
      // Consumidor terminal: as poções vão para a bolsa do operador, que as bebe no Campo de Treino.
      source: operator(
        'ExpeditionHall',
        'TravelRations',
        `${R('Energy')} >= 12 and get_material_stock(Material.gel) >= 1`,
        750,
      ).replace(
        'while True:\n',
        `while True:
    if get_item_count(Item.MinorHealthPotion) >= 6:
        enter_training(Enemy.Slime)
        while get_item_count(Item.MinorHealthPotion) > 1:
            if get_health() * 100 < get_max_health() * 70 and can_use_item(Item.MinorHealthPotion):
                use_item(Item.MinorHealthPotion)
            else:
                wait(50)
        leave_training()
`,
      ),
    },
  );
  base.stages.push(
    {
      kind: 'run',
      id: 'autonomia',
      actor: 1,
      script: 'autonomia',
      until: { kind: 'duration', ticks: 1 },
      ticks: 1000,
      background: true,
    },
    { kind: 'wait', id: 'guilda_completa', until: { kind: 'party', count: 32 }, ticks: 1_000_000 },
    { kind: 'wait', id: 'aquecimento', until: { kind: 'duration', ticks: 60_000 }, ticks: 60_000 },
    { kind: 'stop', id: 'falha_controlada', actor: 14 },
    { kind: 'wait', id: 'janela_final', until: { kind: 'duration', ticks: window }, ticks: window },
  );
  return {
    ...base,
    name: mode === 'endurance' ? 'Gênesis de Resistência' : 'Gênesis Absoluto',
    mode,
    limits: { ticks: 8_000_000, instructions: 40_000_000 },
    ...(mode === 'endurance' && { rules: ['slow_respawn', 'closed_market', 'unstable_energy'] as const }),
  };
}
