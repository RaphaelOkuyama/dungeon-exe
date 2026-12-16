import { apiDoc, NAMESPACES, TECHS, closureOf, unlockedFunctions, unlockedSyntax } from '@dungeon/engine';
import { rustApiType, rustEnumerator, rustPrototype, rustSource } from '@dungeon/scripting';
import { JAVA_HOST_SIGNATURES } from './runtime/javaSignatures';
import { RUST_PAGES, rustDoc } from './lessonsRust';
import type { JavaPage } from './lessonsJava';

const conceptPages = new Set(RUST_PAGES.map((page) => page.id));

const action = new Map<string, string>([
  ['summon_basic', 'summon(Enemy::Slime);'],
  ['skeleton', 'summon(Enemy::Skeleton);'],
  ['crystal', 'prepare_circle();\nsummon(Enemy::CrystalElemental);'],
  ['golem', 'prepare_circle();\nsummon(Enemy::Golem);'],
  ['circle', 'prepare_circle();'],
  ['tile_clear', 'clear_tile();'],
  ['swap', 'swap(East);'],
  ['enemy_sense', 'enemy_nearby();'],
  ['pos_sense', 'get_position();'],
  ['energy', 'get_resource(Resource::Energy);'],
  ['time_sense', 'get_tick();'],
  ['resource_sense', 'get_gold();'],
  ['vitals', 'get_health();'],
  ['mana_sense', 'get_mana();'],
  ['effect_sense', 'get_effects();'],
  ['crafting', 'can_craft(Recipe::MinorHealthPotion);'],
  ['equipment', 'get_items(Slot::Weapon);'],
  ['training_field', 'is_training();'],
  ['encounters', 'get_encounter_state();'],
  ['dungeon_entry', 'enter_dungeon(Dungeon::Crypt);'],
  ['vision', 'get_visible_tiles();'],
  ['object_sense', 'get_objects();'],
  ['trap_sense', 'get_traps();'],
  ['base_construction', 'get_base_width();'],
  ['base_industry', 'get_facilities();'],
  ['learning', 'get_self_id();'],
  ['arcane_academy', 'attack();'],
  ['laboratory', 'attack();'],
  ['serpent_crown', 'get_artifacts();'],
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
    why: 'Um HashMap<Resource, i64> guarda pares de chave e valor. Aqui a chave é o recurso e o valor é a quantidade.',
    realWorld: 'Tabelas de preços e inventários são mapas associativos em quase todo sistema real.',
  },
  resonance: {
    why: 'Uma resposta pode reunir valores relacionados. Policultura: criaturas diferentes juntas rendem mais.',
    realWorld: 'Coordenadas, pares chave-valor e resultados compostos reúnem vários dados em um retorno.',
  },
  vision: {
    inGame:
      'Marque as células visitadas num HashSet<i32>, com a chave y * largura + x, para não andar em círculos.',
  },
};

const nominal: Readonly<Record<string, readonly string[]>> = {
  ...NAMESPACES,
  Direction: ['East'],
  DungeonObject: NAMESPACES['Object']!,
};

function sample(type: string): string | undefined {
  const kind = rustApiType(type, 'param');
  if (kind === 'bool') return 'false';
  if (kind === 'i32' || kind === 'i64') return '1';
  if (kind === 'f64') return '1.0';
  if (kind === '&str') return '"attack"';
  if (kind === 'Option<i32>') return 'None';
  const ns = kind === 'DungeonObject' ? 'Object' : kind;
  if (nominal[kind]?.[0]) return rustEnumerator(ns, nominal[kind]![0]!);
  return undefined;
}

const isQuery = (name: string) => /^(get_|can_|has_|is_|enemy_nearby$)/.test(name);

export const RUST_GAMEPLAY_PAGES: readonly JavaPage[] = TECHS.filter(
  (tech) => !conceptPages.has(tech.id),
).map((tech) => {
  const closure = closureOf(tech.id);
  const known = unlockedFunctions(closure);
  const owned = new Set(known);
  const syntax = new Set(unlockedSyntax(closure));
  const vars = syntax.has('variables');
  const candidates = tech.unlocksFunctions.filter((name) => owned.has(name) && JAVA_HOST_SIGNATURES[name]);
  const usable = (name: string) => {
    const sig = JAVA_HOST_SIGNATURES[name]?.[0];
    return !!sig && isQuery(name) && sig.params.every((type) => sample(type) !== undefined);
  };
  const callable = candidates.find(usable) ?? candidates[0];
  const signature = callable && JAVA_HOST_SIGNATURES[callable]?.[0];
  const metadata = callable && apiDoc(callable);
  const typed = signature && `${rustPrototype(callable, signature)};`;
  const chosen = action.get(tech.id);
  let demo = 'attack();';
  if (chosen && owned.has(chosen.split('(')[0]!)) demo = chosen;
  else if (callable && signature && usable(callable)) {
    const args = signature.params.map(sample);
    const room = rooms[tech.id] ? `enter_challenge(${rustEnumerator('Challenge', rooms[tech.id]!)});\n` : '';
    const call = `${callable}(${args.join(', ')})`;
    const out = rustApiType(signature.result, 'result', callable);
    demo =
      vars && out !== '()' && !/^(Vec|HashMap|HashSet)</.test(out)
        ? `${room}let _valor = ${call};`
        : `${room}${call};`;
  }
  const last = demo.split('\n').at(-1)!.trim();
  return {
    ...shared[tech.id],
    id: tech.id,
    syntax: typed || demo,
    returns: signature
      ? rustApiType(signature.result, 'result', callable) === '()'
        ? 'Nada (()).'
        : rustApiType(signature.result, 'result', callable)
      : 'O conhecimento se aplica à campanha ou à ferramenta.',
    params: metadata ? rustDoc(metadata.params) : 'Consulte as funções liberadas na Árvore do Conhecimento.',
    example: rustSource(demo.replace(/^/gm, '    ')),
    what: metadata
      ? [rustDoc(metadata.summary)]
      : [
          'Compre o conhecimento para liberar o recurso descrito na árvore. Execute o exemplo para testar a campanha Rust.',
        ],
    mistakes: [
      { code: last.slice(0, -2), why: 'Feche os parênteses e termine a instrução com ponto e vírgula.' },
    ],
    exercise: typed
      ? `Use ${callable} com os tipos indicados acima e observe o efeito no mundo ou no Laboratório.`
      : 'Observe o efeito do conhecimento na campanha e execute o programa pelo editor Rust.',
  };
});
