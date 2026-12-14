import { writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { NAMESPACES, TECHS, World } from '@dungeon/engine';
import { csharpSource, javaSource, type Value } from '@dungeon/scripting';
import { boundary } from './gameplayApi';
import { GAMEPLAY_OPERATIONS } from './hostApi';
import { JAVA_HOST_SIGNATURES } from './javaSignatures';
import { Session } from './session';

/**
 * Matriz diferencial de operações: o mesmo programa, escrito com a sintaxe comum às linguagens
 * (chamadas, constantes, listas, textos e números), roda nas quatro linguagens sobre mundos idênticos.
 * Comparamos cada chamada observada pelo host (argumentos e retorno na fronteira neutra, ticks), o
 * erro e o estado final do mundo. Isso cobre argumentos reais, contexto, suspensão e erros.
 */
const FAMILIES: Record<string, string[][]> = {
  recursos: [
    ['get_gold()', 'get_resource(Resource.Bones)', 'get_capacity(Resource.Gelatin)', 'collect()'],
    ['set_energy_mode(EnergyMode.Off)', 'set_energy_reserve(5)', 'is_energy_active()'],
    [
      'get_unlock_cost(Technology.Variables)',
      'can_unlock(Technology.Variables)',
      'is_unlocked(Technology.Attack)',
    ],
    ['get_resource(7)'],
    ['set_energy_reserve(-1)'],
  ],
  equipamento: [
    ['get_equipment()', 'get_items()', 'get_equipped(Slot.Weapon)', 'get_stat(Stat.Attack)'],
    ['can_craft(Recipe.MinorHealthPotion)', 'get_recipe_cost(Recipe.BoneSword, Resource.Bones)'],
    ['craft(Recipe.MinorHealthPotion)', 'get_item_count(Item.MinorHealthPotion)'],
    ['equip(999)'],
    ['use_item(Item.Antidote)'],
  ],
  coordenadas: [
    ['get_position()', 'get_pos_x()', 'get_pos_y()', 'get_width()', 'get_height()'],
    ['can_move(North)', 'move(North)', 'get_position()', 'get_tile_type()'],
    ['move(4)'],
  ],
  entidades: [
    ['enemy_nearby()', 'get_enemy_type()', 'get_enemy_health()', 'get_enemy_max_health()', 'attack()'],
    ['prepare_circle()', 'can_summon(Enemy.Skeleton)', 'get_cost(Enemy.Skeleton)', 'get_enemy_state()'],
    [
      'enter_encounter(Encounter.Skirmish)',
      'get_enemies()',
      'get_incoming_attacks()',
      'get_encounter_state()',
    ],
  ],
  colecoes: [
    ['get_items()', 'get_facilities()', 'get_challenges()', 'get_artifacts()', 'get_adventurers()'],
    ['get_visible_tiles()', 'get_objects()', 'get_keys()', 'get_traps()'],
  ],
  mensagens: [
    ['send_message(2, [1, 2])'],
    ['receive_message()'],
    ['has_message()'],
    ['broadcast_message({"a": 1})'],
  ],
  memoria: [
    ['shared_set("k", 1)'],
    ['atomic_add("k", 1)'],
    ['acquire_lock("m", 10)'],
    ['enqueue_task("q", 3)'],
  ],
  suspensao: [
    ['wait(25)', 'get_tick()'],
    ['rest()', 'get_health()'],
    ['enter_training(Enemy.Slime)', 'attack()', 'is_training()', 'leave_training()'],
    ['wait(0)'],
  ],
  recompensas: [
    ['attack()', 'collect()', 'get_experience()', 'get_level()', 'get_gold()'],
    ['use_holy_water()', 'get_blessing()'],
  ],
  conhecimento: [
    ['has_tech(Technology.While)'],
    ['has_tech("while")', 'can_learn_tech("while")', 'learn_tech("while")'],
    ['can_learn_tech(Technology.While)'],
    ['learn_tech(Technology.While)'],
  ],
  base: [
    ['get_base_width()', 'get_build_cost(Building.Refinery)', 'can_build(Building.Refinery, 1, 1)'],
    ['get_market_stock(Material.gel)', 'get_buy_price(Material.gel)', 'get_energy_supply()'],
    ['get_market_stock(Resource.Gelatin)', 'get_buy_price(Resource.Gelatin)', 'get_energy_supply()'],
  ],
  endgame: [
    ['get_endgame_stage()', 'get_active_events()', 'forecast_event()'],
    ['enter_abyss()', 'get_abyss_depth()', 'get_abyss_modifiers()', 'get_extraction_state()', 'extract()'],
    ['enter_boss_rush()'],
    ['enter_arcane_arena()'],
    [
      'enter_challenge(Challenge.Sudoku)',
      'get_puzzle_size()',
      'get_puzzle_cell(0, 0)',
      'get_challenge_state()',
    ],
    ['enter_dungeon(Dungeon.Crypt)', 'get_world_type()', 'get_exit_position()', 'get_exploration_progress()'],
  ],
};

type Call = [string, unknown[], unknown, number];

/**
 * Os modelos de custo computacional diferem (python-ast-1, javascript-ast-1, java-ast-1), então o mesmo efeito
 * acontece em ticks absolutos diferentes. Retiramos só os carimbos de tempo e a medição do runtime;
 * todo o resto do estado tem de ser idêntico.
 */
const TEMPORAL = new Set([
  'clock',
  'nextAttack',
  'spawnAt',
  'tick',
  'waterProgress',
  'since',
  'start',
  'next',
  'act',
  'instr0',
  'instr',
  'measurement',
  'script',
]);
const timeless = (state: object): unknown =>
  JSON.parse(JSON.stringify(state, (key, value: unknown) => (TEMPORAL.has(key) ? undefined : value)));

const written = {
  python: (lines: string[]) =>
    lines
      .join('\n')
      .replace(/\btrue\b/g, 'True')
      .replaceAll('PAR', '[1, 2]'),
  javascript: (lines: string[]) => lines.map((line) => `${line.replaceAll('PAR', '[1, 2]')};`).join('\n'),
  java: (lines: string[]) =>
    javaSource(
      lines
        .map(
          (line) =>
            `${line.replaceAll('PAR', 'new int[] { 1, 2 }').replace('[1, 2]', 'List.of(1, 2)').replace('{"a": 1}', 'Map.of("a", 1)')};`,
        )
        .join('\n'),
    ),
  csharp: (lines: string[]) =>
    csharpSource(
      lines
        .map((line) =>
          line.includes('{"a": 1}')
            ? 'Dictionary<string,int> data=new Dictionary<string,int>(); data["a"]=1; broadcast_message(data);'
            : line.replace(/\[1, 2\]|PAR/g, 'new int[] { 1, 2 }') + ';',
        )
        .join('\n'),
    ),
};
/** Java recusa estes argumentos na compilação, antes de qualquer efeito; as outras, na chamada. */
const STATICALLY_REJECTED = new Set([
  'get_resource(7)',
  'move(4)',
  'has_tech(Technology.While)',
  'can_learn_tech(Technology.While)',
  'learn_tech(Technology.While)',
  'get_market_stock(Material.gel); get_buy_price(Material.gel); get_energy_supply()',
]);

function run(language: keyof typeof written, lines: string[]) {
  const state = World.create(11).state;
  state.techs = TECHS.map((tech) => tech.id);
  Object.assign(state, { coins: 400, bones: 30, crystals: 20, cores: 6, runes: 10, energy: 60 });
  const session = new Session(state, 11, language);
  const calls: Call[] = [];
  const portable = (value: Value) => {
    try {
      return boundary(value);
    } catch {
      return '<não transportável>';
    }
  };
  session.onLabCall = (name, args, reply) =>
    calls.push([
      name,
      args.map(portable),
      name === 'get_tick' || reply.value === undefined ? null : portable(reply.value),
      reply.ticks,
    ]);
  const code = written[language](lines);
  const offset =
    language === 'java' || language === 'csharp'
      ? code.slice(0, code.indexOf(lines[0]!.slice(0, 8))).split('\n').length - 1
      : 0;
  session.runCode(code);
  session.advance(4000);
  const error = session.diagnostics[0];
  return {
    calls,
    error: error && { kind: error.kind, message: error.message, line: error.line - offset },
    state: session.runState,
    world: timeless(session.world.state),
  };
}

/** Valor de amostra escrito igual nas quatro linguagens. */
function sample(type: string): string | undefined {
  if (['int', 'long', 'Integer', 'Object'].includes(type)) return '1';
  if (type === 'boolean') return 'true';
  if (type === 'int[]') return 'PAR';
  if (type === 'String') return '"attack"';
  if (type === 'Direction') return 'East';
  const space = type === 'DungeonObject' ? 'Object' : type;
  return NAMESPACES[space]?.[0] && `${space}.${NAMESPACES[space]![0]}`;
}
const sweep = GAMEPLAY_OPERATIONS.flatMap(({ python }) => {
  const overload = JAVA_HOST_SIGNATURES[python]?.find(({ params }) => params.every((type) => sample(type)));
  return overload ? [[python, `${python}(${overload.params.map(sample).join(', ')})`] as const] : [];
});

describe('matriz de operações Python × JavaScript × Java × C#', () => {
  const audit: Record<string, { cases: number; compared: string[]; invoked: string[] }> = {};
  for (const [family, cases] of Object.entries(FAMILIES))
    it(family, () => {
      const invoked = new Set<string>(),
        compared = new Set<string>();
      for (const lines of cases) {
        const label = lines.join('; ');
        const py = run('python', lines);
        for (const language of ['javascript', 'java', 'csharp'] as const) {
          const other = run(language, lines);
          if (language === 'csharp') for (const [name] of other.calls) invoked.add(name as string);
          if (language !== 'javascript' && STATICALLY_REJECTED.has(label)) {
            expect(py.error, label).toBeDefined();
            expect(other.error, label).toBeDefined();
            expect(other.calls, label).toEqual([]);
            continue;
          }
          expect(other.calls, `${language}: ${label}`).toEqual(py.calls);
          expect(other.error, `${language}: ${label}`).toEqual(py.error);
          expect(other.state, `${language}: ${label}`).toBe(py.state);
          expect(other.world, `${language}: ${label}`).toEqual(py.world);
          if (language === 'csharp') for (const [name] of other.calls) compared.add(name as string);
        }
      }
      audit[family] = { cases: cases.length, compared: [...compared].sort(), invoked: [...invoked].sort() };
    });
  const swept: Record<string, { call: string; equal: string[]; outcome: string }> = {};
  /** Devolvem [quantidade, ticks observados]: o segundo valor depende do custo de cada linguagem. */
  const observed = new Set(['get_production_rate', 'get_consumption_rate']);
  it('varre uma chamada válida de cada operação nas quatro linguagens', () => {
    const different: unknown[] = [];
    for (const [name, call] of sweep) {
      const py = run('python', [call]),
        equal = ['python'];
      for (const language of ['javascript', 'java', 'csharp'] as const) {
        const other = run(language, [call]);
        if (observed.has(name))
          for (const { calls } of [py, other])
            calls.forEach((found) => (found[2] = { ...(found[2] as object), items: 'observado' }));
        if (JSON.stringify(other) === JSON.stringify(py)) equal.push(language);
        else different.push({ call, language, py: [py.calls, py.error], other: [other.calls, other.error] });
      }
      swept[name] = { call, equal, outcome: py.error ? 'erro' : 'retorno' };
    }
    expect(different).toEqual([]);
  }, 120_000);
  afterAll(() => {
    const output = process.env['CSHARP_OP_MATRIX_OUT'];
    if (!output) return;
    const operationNames = new Set([
      ...Object.values(audit).flatMap((family) => family.compared),
      ...Object.keys(swept).filter((name) => swept[name]!.equal.length === 4),
    ]);
    writeFileSync(
      output,
      JSON.stringify(
        {
          catalogue: GAMEPLAY_OPERATIONS.length,
          compared: operationNames.size,
          languages: ['python', 'javascript', 'java', 'csharp'],
          families: audit,
          sweep: swept,
          inventory: GAMEPLAY_OPERATIONS.map(({ id, python }) => ({
            id,
            operation: python,
            compared: operationNames.has(python),
          })),
        },
        null,
        2,
      ) + '\n',
    );
  });
});
