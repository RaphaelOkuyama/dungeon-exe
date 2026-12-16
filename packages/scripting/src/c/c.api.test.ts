import { beforeAll, describe, expect, it } from 'vitest';
import type { BoundaryValue } from '../boundaryValue';
import type { JavaHostSignature, ValidationContext } from '../runtime';
import { runC } from './harness';
import { cApiType, cEnumerator, cOutResult, cPrototype, dungeonTypes, VALUE_KINDS } from './headers';
import { cRuntime } from './runtime';

// Tabela compartilhada e catálogos vêm do jogo e do motor; o caminho dinâmico mantém o tsc deste pacote isolado.
const SIGNATURES = '../../../../apps/game/src/runtime/javaSignatures';
const TECH = '../../../engine/src/tech';
let table: Record<string, readonly JavaHostSignature[]>;
let namespaces: Record<string, string[]>;
let context: ValidationContext;
beforeAll(async () => {
  table = ((await import(/* @vite-ignore */ SIGNATURES)) as { JAVA_HOST_SIGNATURES: typeof table })
    .JAVA_HOST_SIGNATURES;
  namespaces = ((await import(/* @vite-ignore */ TECH)) as { NAMESPACES: typeof namespaces }).NAMESPACES;
  const names = Object.keys(table);
  context = {
    knownFunctions: [...names, 'print'],
    constants: ['North', 'East', 'South', 'West'],
    unlockedFunctions: [...names, 'print'],
    unlockedSyntax: [...cRuntime.capabilities],
    namespaces,
    javaSignatures: table,
  };
}, 60_000);

/** Argumento de exemplo para um parâmetro C. */
function sample(type: string, decls: string[], i: number): string {
  switch (type) {
    case 'int':
    case 'long':
      return '1';
    case 'double':
      return '1.5';
    case 'bool':
      return 'true';
    case 'const char *':
      return '"x"';
    case 'const int *':
      return 'NULL';
    case 'Value':
      return 'value_int(1)';
  }
  if (type.endsWith('Array') || type.endsWith('Grid') || type === 'ValueMap') {
    decls.push(`${type} a${i} = {0};`);
    return `a${i}`;
  }
  return `(${type})0`;
}

describe('API do jogo em C', () => {
  it('traduz cada assinatura da tabela compartilhada para um protótipo C chamável', () => {
    const d = dungeonTypes(namespaces);
    const failures: string[] = [];
    let calls = 0;
    for (const [name, overloads] of Object.entries(table)) {
      for (const sig of overloads) {
        const proto = cPrototype(name, sig);
        expect(proto, name).toMatch(new RegExp(`\\b${name}\\(`));
        for (const t of [...sig.params.map((p) => cApiType(p, 'param')), cApiType(sig.result)])
          if (
            !['int', 'long', 'double', 'bool', 'void', 'const char *', 'const int *'].includes(t) &&
            !d.typedefs.has(t)
          )
            failures.push(`${name}: tipo ${t} sem declaração em dungeon.h`);
        const decls: string[] = [];
        const args = sig.params.map((p, i) => sample(cApiType(p, 'param'), decls, i));
        const out = cOutResult(name, sig.result);
        if (out) {
          decls.push(`${cApiType(sig.result)} out;`);
          args.push('&out');
        }
        const code = `int main(void) {\n${decls.join('\n')}\n${name}(${args.join(', ')});\n}\n`;
        const prepared = cRuntime.prepare({ language: 'c', code }, context);
        if (!prepared.ok) failures.push(`${proto}: ${prepared.diagnostics[0]!.message}\n${code}`);
        calls++;
      }
    }
    expect(failures).toEqual([]);
    expect(calls).toBeGreaterThan(339);
  });

  it('documenta os protótipos representativos', () => {
    const p = (name: string, i = 0) => cPrototype(name, table[name]![i]!);
    expect(p('attack')).toBe('void attack(void)');
    expect(p('attack', 1)).toBe('void attack(int p1)');
    expect(p('move')).toBe('void move(Direction p1)');
    expect(p('get_position')).toBe('IntArray get_position(void)');
    expect(p('get_allies')).toBe('IntArray get_allies(void)');
    expect(p('get_ally_health')).toBe('bool get_ally_health(int p1, int *out)');
    expect(p('get_resource')).toBe('long get_resource(Resource p1)');
    expect(p('shared_set')).toBe('bool shared_set(const char *p1, Value p2)');
    expect(p('receive_message')).toBe('ValueArray receive_message(void)');
    expect(p('get_trap_state')).toBe('bool get_trap_state(int p1, TrapState *out)');
    expect(p('get_object_type')).toBe('bool get_object_type(int p1, DungeonObject *out)');
    expect(p('set_tower_target')).toBe('bool set_tower_target(int p1, const int *p2)');
    expect(p('get_legal_moves')).toBe('IntGrid3 get_legal_moves(void)');
    expect(p('get_equipment')).toBe('ValueMap get_equipment(void)');
    expect(p('get_artifacts')).toBe('ArtifactArray get_artifacts(void)');
  });

  it('gera enumeradores sem colisões', () => {
    const seen = new Map<string, string>();
    for (const [ns, members] of Object.entries({
      ...namespaces,
      Direction: ['North', 'East', 'South', 'West'],
    }))
      for (const m of members) {
        const name = cEnumerator(ns, m);
        expect(seen.get(name), `${ns}.${m} × ${seen.get(name)}`).toBeUndefined();
        expect(name).toMatch(/^[A-Z][A-Z0-9_]*$/);
        seen.set(name, `${ns}.${m}`);
      }
    expect(cEnumerator('Resource', 'HolyWater')).toBe('RESOURCE_HOLY_WATER');
    expect(cEnumerator('Enemy', 'CrystalElemental')).toBe('ENEMY_CRYSTAL_ELEMENTAL');
    expect(cEnumerator('Object', 'Door')).toBe('OBJECT_DOOR');
    expect(cEnumerator('Direction', 'North')).toBe('NORTH');
    for (const k of VALUE_KINDS) expect(seen.has(k)).toBe(false);
  });

  it('codifica argumentos e decodifica resultados pela fronteira', () => {
    const calls: [string, BoundaryValue[]][] = [];
    const replies: Record<string, BoundaryValue> = {
      get_position: { kind: 'coordinate', x: 2, y: 5 },
      get_ally_health: 40,
      get_resource: 120,
      shared_set: true,
      receive_message: {
        kind: 'list',
        items: [
          3,
          'oi',
          { kind: 'float', value: 1.5 },
          { kind: 'enum', namespace: 'Resource', name: 'Bones' },
        ],
      },
      get_object_info: {
        kind: 'map',
        items: [
          ['tipo', 'porta'],
          ['aberta', false],
        ],
      },
      get_self_name: 'Guardiã',
      get_legal_moves: { kind: 'list', items: [{ kind: 'list', items: [{ kind: 'list', items: [1, 2] }] }] },
      get_trap_state: { kind: 'enum', namespace: 'TrapState', name: 'Active' },
    };
    const code = `#include <stdio.h>
int main(void) {
  attack();
  attack(3);
  move(NORTH);
  IntArray p = get_position();
  printf("%d %d %d\\n", p.len, p.items[0], p.items[1]);
  int hp = -1;
  bool ok = get_ally_health(7, &hp);
  printf("%d %d\\n", ok, hp);
  printf("%ld\\n", get_resource(RESOURCE_COINS));
  printf("%d\\n", shared_set("k", value_int(3)));
  Value items[2] = {value_str("a"), value_bool(true)};
  send_message(2, value_list(items, 2));
  send_message(2, value_enum("Resource", RESOURCE_BONES));
  ValueArray m = receive_message();
  printf("%d %d %ld %s %.1f %s %ld\\n", m.len, m.items[0].kind == VALUE_INT, m.items[0].i, m.items[1].s, m.items[2].d, m.items[3].type, m.items[3].i);
  ValueMap info = get_object_info(1);
  printf("%d %s %d\\n", info.len, info.keys[0].s, info.values[1].kind == VALUE_BOOL);
  printf("%s\\n", get_self_name());
  IntGrid3 lm = get_legal_moves();
  printf("%d %d\\n", lm.items[0].items[0].len, lm.items[0].items[0].items[1]);
  TrapState st;
  if (get_trap_state(4, &st)) printf("%d\\n", st == TRAP_STATE_ACTIVE);
  set_tower_target(1, NULL);
  int target = 9;
  set_tower_target(1, &target);
  travel_from_base(1, DUNGEON_MAZE);
  travel_from_base(1, ENCOUNTER_SKIRMISH);
  int from[2] = {1, 2}, to[2] = {3, 4};
  IntArray a = {2, from}, b = {2, to};
  play_chess_move(a, b);
}
`;
    const r = runC(code, context, 100_000, {
      call: (name, args) => {
        calls.push([name, args as BoundaryValue[]]);
        return { value: replies[name] ?? null, ticks: 1 };
      },
    });
    expect(r.error).toBeNull();
    expect(r.out).toBe(
      ['2 2 5', '1 40', '120', '1', '4 1 3 oi 1.5 Resource 2', '2 tipo 1', 'Guardiã', '2 2', '1'].join('\n'),
    );
    const byName = (n: string) => calls.filter(([c]) => c === n).map(([, a]) => a);
    expect(byName('attack')).toEqual([[], [3]]);
    expect(byName('move')).toEqual([[{ kind: 'enum', namespace: 'Direction', name: 'North' }]]);
    expect(byName('get_ally_health')).toEqual([[7]]);
    expect(byName('get_resource')).toEqual([[{ kind: 'enum', namespace: 'Resource', name: 'Coins' }]]);
    expect(byName('shared_set')).toEqual([['k', 3]]);
    expect(byName('send_message')).toEqual([
      [2, { kind: 'list', items: ['a', true] }],
      [2, { kind: 'enum', namespace: 'Resource', name: 'Bones' }],
    ]);
    expect(byName('set_tower_target')).toEqual([
      [1, null],
      [1, 9],
    ]);
    expect(byName('travel_from_base')).toEqual([
      [1, { kind: 'enum', namespace: 'Dungeon', name: 'Maze' }],
      [1, { kind: 'enum', namespace: 'Encounter', name: 'Skirmish' }],
    ]);
    expect(byName('play_chess_move')).toEqual([
      [
        { kind: 'list', items: [1, 2] },
        { kind: 'list', items: [3, 4] },
      ],
    ]);
  });

  it('devolve false sem escrever quando o jogo responde nulo', () => {
    const r = runC(
      '#include <stdio.h>\nint main(void) { int hp = 5; bool ok = get_ally_health(1, &hp); printf("%d %d\\n", ok, hp); }',
      context,
      10_000,
      { call: () => ({ value: null, ticks: 1 }) },
    );
    expect(r.out).toBe('0 5');
  });

  it('protege os dados do jogo e recolhe os inalcançáveis', () => {
    const allies = { kind: 'list', items: Array.from({ length: 50 }, (_, i) => i) } as BoundaryValue;
    const host = { call: () => ({ value: allies, ticks: 0 }) };
    expect(
      runC(
        'int main(void) { IntArray a = get_allies(); int *p = (int *)a.items; p[0] = 1; }',
        context,
        10_000,
        host,
      ).error?.message,
    ).toMatch(/somente leitura/);
    const loop = runC(
      'int main(void) { long s = 0; for (int i = 0; i < 3000; i++) { IntArray a = get_allies(); s += a.items[i % 50]; } }',
      context,
      1_000_000,
      host,
    );
    expect(loop.error).toBeNull();
    const kept = runC(
      '#include <stdlib.h>\nint main(void) { IntArray *all = malloc(3000 * sizeof(IntArray)); for (int i = 0; i < 3000; i++) all[i] = get_allies(); }',
      context,
      1_000_000,
      host,
    );
    expect(kept.error?.message).toMatch(/Dados do jogo retidos demais/);
  });

  it('recusa sobrecarga inexistente, ponteiro de saída errado e operação bloqueada', () => {
    const prep = (code: string, ctx = context) => {
      const r = cRuntime.prepare({ language: 'c', code }, ctx);
      return r.ok ? null : r.diagnostics[0]!;
    };
    expect(prep('int main(void) { attack(1, 2); }')?.message).toMatch(/attack\(\) recebe 0 ou 1/);
    expect(prep('int main(void) { long hp; get_ally_health(1, &hp); }')?.message).toMatch(
      /Ponteiro de saída/,
    );
    expect(prep('int main(void) { move(NORTH); }', { ...context, unlockedFunctions: ['attack'] })?.kind).toBe(
      'locked',
    );
    expect(prep('int main(void) { move(NORTH); }', { ...context, constants: [] })?.kind).toBe('locked');
    expect(prep('int main(void) { int attack = 1; }')).toBeNull();
    expect(prep('void attack(void) { }\nint main(void) { }')?.message).toMatch(/operação do jogo/);
  });
});
