import { apiDoc, NAMESPACES, TECHS, closureOf, unlockedFunctions } from '@dungeon/engine';
import { goApiType, goSource } from '@dungeon/scripting';
import { JAVA_HOST_SIGNATURES } from './runtime/javaSignatures';
import { GO_PAGES, goDoc } from './lessonsGo';
import type { JavaPage } from './lessonsJava';

const conceptPages = new Set(GO_PAGES.map((page) => page.id));
const action = new Map<string, string>([
  ['summon_basic', 'summon(Enemy.Slime)'],
  ['skeleton', 'summon(Enemy.Skeleton)'],
  ['crystal', 'prepare_circle()\n\tsummon(Enemy.CrystalElemental)'],
  ['golem', 'prepare_circle()\n\tsummon(Enemy.Golem)'],
  ['circle', 'prepare_circle()'],
  ['tile_clear', 'clear_tile()'],
  ['swap', 'swap(East)'],
  ['enemy_sense', 'enemy_nearby()'],
  ['pos_sense', 'get_position()'],
  ['energy', 'get_resource(Resource.Energy)'],
  ['time_sense', 'get_tick()'],
  ['resource_sense', 'get_gold()'],
  ['vitals', 'get_health()'],
  ['mana_sense', 'get_mana()'],
  ['effect_sense', 'get_effects()'],
  ['crafting', 'can_craft(Recipe.MinorHealthPotion)'],
  ['equipment', 'get_items(Slot.Weapon)'],
  ['training_field', 'is_training()'],
  ['encounters', 'get_encounter_state()'],
  ['dungeon_entry', 'enter_dungeon(Dungeon.Crypt)'],
  ['vision', 'get_visible_tiles()'],
  ['object_sense', 'get_objects()'],
  ['trap_sense', 'get_traps()'],
  ['boss_sense', 'get_boss_phase()'],
  ['base_construction', 'get_base_width()'],
  ['base_industry', 'get_facilities()'],
  ['learning', 'get_self_id()'],
  ['arcane_academy', 'attack()'],
  ['laboratory', 'attack()'],
  ['serpent_crown', 'get_artifacts()'],
  ['artifact_binding', 'get_active_artifact()'],
]);
const rooms: Readonly<Record<string, string>> = {
  rune_blocks: 'Sokoban',
  tetrominoes: 'Tetromino',
  inference: 'RuneField',
  mirror_optics: 'Mirrors',
  siege_towers: 'Siege',
  arcane_circuits: 'Circuits',
  constraints: 'Sudoku',
  arcane_chess: 'Chess',
  automata: 'Automaton',
};

const shared: Readonly<Record<string, Pick<JavaPage, 'title' | 'why' | 'inGame' | 'realWorld'>>> = {
  cost_sense: {
    why: 'Um map guarda pares de chave e valor. Aqui a chave é o tipo de recurso e o valor é a quantidade.',
    realWorld: 'Tabelas de preços e inventários são dicionários em quase todo sistema real.',
  },
  resonance: {
    why: 'Uma resposta pode reunir valores relacionados. Policultura: criaturas diferentes juntas rendem mais.',
    realWorld:
      'Coordenadas, pares de chave e valor e resultados com status reúnem vários valores num retorno.',
  },
  vision: {
    inGame: 'Guarde as células visitadas num map[[2]int]bool para não andar em círculos.',
  },
};

const nominal: Readonly<Record<string, readonly string[]>> = {
  ...NAMESPACES,
  Direction: ['East'],
  Object: NAMESPACES['Object']!,
};
function sample(type: string): string | undefined {
  const kind = goApiType(type);
  if (kind === 'bool') return 'false';
  if (kind === 'int') return '1';
  if (kind === 'float64') return '1.0';
  if (kind === 'string') return '"attack"';
  if (nominal[kind]?.[0]) return `${kind}.${nominal[kind]![0]}`;
}
const isQuery = (name: string) => /^(get_|can_|has_|is_|enemy_nearby$)/.test(name);

export const GO_GAMEPLAY_PAGES: readonly JavaPage[] = TECHS.filter((tech) => !conceptPages.has(tech.id)).map(
  (tech) => {
    const known = unlockedFunctions(closureOf(tech.id)),
      owned = new Set(known);
    const candidates = tech.unlocksFunctions.filter((name) => owned.has(name) && JAVA_HOST_SIGNATURES[name]);
    const callable =
      candidates.find(
        (name) =>
          isQuery(name) &&
          JAVA_HOST_SIGNATURES[name]?.[0]?.params.every((type) => sample(type) !== undefined),
      ) ?? candidates[0];
    const signature = callable && JAVA_HOST_SIGNATURES[callable]?.[0];
    const metadata = callable && apiDoc(callable);
    const typed =
      signature &&
      `func ${callable}(${signature.params.map((type, i) => `p${i + 1} ${goApiType(type)}`).join(', ')}) ${goApiType(signature.result)}`.trimEnd();
    const chosen = action.get(tech.id);
    const demo =
      chosen && owned.has(chosen.split('(')[0]!)
        ? chosen
        : callable &&
            signature &&
            isQuery(callable) &&
            signature.params.every((type) => sample(type) !== undefined)
          ? `${rooms[tech.id] ? 'enter_challenge(Challenge.' + rooms[tech.id] + ')\n\t' : ''}${callable}(${signature.params.map(sample).join(', ')})`
          : 'attack()';
    const last = demo.split('\n').at(-1)!.trim();
    return {
      ...shared[tech.id],
      id: tech.id,
      syntax: typed || demo.replace(/\n\t/g, '\n'),
      returns: signature
        ? goApiType(signature.result) || 'Nada (instrução).'
        : 'O conhecimento se aplica à campanha ou à ferramenta.',
      params: metadata ? goDoc(metadata.params) : 'Consulte as funções liberadas na Árvore do Conhecimento.',
      example: goSource('\t' + demo),
      what: metadata
        ? [goDoc(metadata.summary)]
        : [
            'Compre o conhecimento para liberar o recurso descrito na árvore. Execute o exemplo para testar a campanha Go.',
          ],
      mistakes: [{ code: last.slice(0, -1), why: 'Feche os parênteses da chamada.' }],
      exercise: typed
        ? `Use ${callable} com os tipos indicados acima e observe o efeito no mundo ou no Laboratório.`
        : 'Observe o efeito do conhecimento na campanha e execute o programa pelo editor Go.',
    };
  },
);
