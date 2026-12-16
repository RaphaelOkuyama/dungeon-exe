import { apiDoc, NAMESPACES, TECHS, closureOf, unlockedFunctions, unlockedSyntax } from '@dungeon/engine';
import { cApiType, cEnumerator, cPrototype, cSource } from '@dungeon/scripting';
import { JAVA_HOST_SIGNATURES } from './runtime/javaSignatures';
import { C_PAGES, cDoc } from './lessonsC';
import type { JavaPage } from './lessonsJava';

const conceptPages = new Set(C_PAGES.map((page) => page.id));
const action = new Map<string, string>([
  ['summon_basic', 'summon(ENEMY_SLIME);'],
  ['skeleton', 'summon(ENEMY_SKELETON);'],
  ['crystal', 'prepare_circle();\nsummon(ENEMY_CRYSTAL_ELEMENTAL);'],
  ['golem', 'prepare_circle();\nsummon(ENEMY_GOLEM);'],
  ['circle', 'prepare_circle();'],
  ['tile_clear', 'clear_tile();'],
  ['swap', 'swap(EAST);'],
  ['enemy_sense', 'enemy_nearby();'],
  ['pos_sense', 'get_position();'],
  ['energy', 'get_resource(RESOURCE_ENERGY);'],
  ['time_sense', 'get_tick();'],
  ['resource_sense', 'get_gold();'],
  ['vitals', 'get_health();'],
  ['mana_sense', 'get_mana();'],
  ['effect_sense', 'get_effects();'],
  ['crafting', 'can_craft(RECIPE_MINOR_HEALTH_POTION);'],
  ['equipment', 'get_items(SLOT_WEAPON);'],
  ['training_field', 'is_training();'],
  ['encounters', 'get_encounter_state();'],
  ['dungeon_entry', 'enter_dungeon(DUNGEON_CRYPT);'],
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
    why: 'Um ValueMap guarda pares de chave e valor. Aqui a chave é o tipo de recurso e o valor é a quantidade.',
    realWorld: 'Tabelas de preços e inventários são tabelas de busca em quase todo sistema real.',
  },
  resonance: {
    why: 'Uma resposta pode reunir valores relacionados. Policultura: criaturas diferentes juntas rendem mais.',
    realWorld:
      'Coordenadas, pares de chave e valor e resultados com status reúnem vários valores num retorno.',
  },
  vision: {
    inGame:
      'Marque as células visitadas num array de bool, indexado por y * largura + x, para não andar em círculos.',
  },
};

const nominal: Readonly<Record<string, readonly string[]>> = {
  ...NAMESPACES,
  Direction: ['East'],
  DungeonObject: NAMESPACES['Object']!,
};
function sample(type: string): string | undefined {
  const kind = cApiType(type, 'param');
  if (kind === 'bool') return 'false';
  if (kind === 'int' || kind === 'long') return '1';
  if (kind === 'double') return '1.0';
  if (kind === 'const char *') return '"attack"';
  const ns = kind === 'DungeonObject' ? 'Object' : kind;
  if (nominal[kind]?.[0]) return cEnumerator(ns, nominal[kind]![0]!);
}
const isQuery = (name: string) => /^(get_|can_|has_|is_|enemy_nearby$)/.test(name);
/** Tipo do ponteiro de saída, quando o resultado volta por `T *out`. */
const outType = (prototype: string) => /,?\s*([\w ]+?)\s*\*out\)$/.exec(prototype)?.[1];

export const C_GAMEPLAY_PAGES: readonly JavaPage[] = TECHS.filter((tech) => !conceptPages.has(tech.id)).map(
  (tech) => {
    const closure = closureOf(tech.id);
    const known = unlockedFunctions(closure),
      owned = new Set(known),
      syntax = new Set(unlockedSyntax(closure));
    const pointers = syntax.has('list') && syntax.has('variables');
    const candidates = tech.unlocksFunctions.filter((name) => owned.has(name) && JAVA_HOST_SIGNATURES[name]);
    const usable = (name: string) => {
      const sig = JAVA_HOST_SIGNATURES[name]?.[0];
      return (
        !!sig &&
        isQuery(name) &&
        sig.params.every((type) => sample(type) !== undefined) &&
        (pointers || !outType(cPrototype(name, sig)))
      );
    };
    const callable = candidates.find(usable) ?? candidates[0];
    const signature = callable && JAVA_HOST_SIGNATURES[callable]?.[0];
    const metadata = callable && apiDoc(callable);
    const typed = signature && `${cPrototype(callable, signature)};`;
    const out = signature && outType(cPrototype(callable, signature));
    const chosen = action.get(tech.id);
    let demo = 'attack();';
    if (chosen && owned.has(chosen.split('(')[0]!)) demo = chosen;
    else if (callable && signature && usable(callable)) {
      const args = signature.params.map(sample);
      const room = rooms[tech.id] ? `enter_challenge(${cEnumerator('Challenge', rooms[tech.id]!)});\n` : '';
      demo = out
        ? `${room}${out} valor;\n${callable}(${[...args, '&valor'].join(', ')});`
        : `${room}${callable}(${args.join(', ')});`;
    }
    const last = demo.split('\n').at(-1)!.trim();
    return {
      ...shared[tech.id],
      id: tech.id,
      syntax: typed || demo,
      returns: signature
        ? out
          ? `bool: true quando há resposta, gravada em *out (${out}).`
          : cApiType(signature.result) === 'void'
            ? 'Nada (instrução).'
            : cApiType(signature.result)
        : 'O conhecimento se aplica à campanha ou à ferramenta.',
      params: metadata ? cDoc(metadata.params) : 'Consulte as funções liberadas na Árvore do Conhecimento.',
      example: cSource(demo.replace(/^/gm, '    ')),
      what: metadata
        ? [cDoc(metadata.summary)]
        : [
            'Compre o conhecimento para liberar o recurso descrito na árvore. Execute o exemplo para testar a campanha C.',
          ],
      mistakes: [
        { code: last.slice(0, -2), why: 'Feche os parênteses e termine a instrução com ponto e vírgula.' },
      ],
      exercise: typed
        ? `Use ${callable} com os tipos indicados acima e observe o efeito no mundo ou no Laboratório.`
        : 'Observe o efeito do conhecimento na campanha e execute o programa pelo editor C.',
    };
  },
);
