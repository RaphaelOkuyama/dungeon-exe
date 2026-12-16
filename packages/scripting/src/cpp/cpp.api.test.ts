import { beforeAll, describe, expect, it } from 'vitest';
import type { BoundaryValue } from '../boundaryValue';
import type { JavaHostSignature, ValidationContext } from '../runtime';
import { runCpp } from './harness';
import { cppApiType, cppEnumerator, cppPrototype } from './headers';
import { cppRuntime } from './runtime';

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
    unlockedSyntax: [...cppRuntime.capabilities],
    namespaces,
    javaSignatures: table,
  };
}, 60_000);

/** Argumento de exemplo para um parâmetro (tipo Java da tabela). */
function sample(java: string): string {
  const t = cppApiType(java, 'param');
  if (t.startsWith('std::vector') || t.startsWith('std::map')) return '{}';
  if (t.startsWith('std::optional')) return 'std::nullopt';
  switch (t) {
    case 'int':
    case 'long':
      return '1';
    case 'double':
      return '1.5';
    case 'bool':
      return 'true';
    case 'const std::string&':
      return '"x"';
    case 'const Value&':
      return '1';
  }
  const ns = java === 'Direction' ? 'Direction' : java;
  return cppEnumerator(ns, ns === 'Direction' ? 'North' : namespaces[ns]![0]!);
}

describe('API do jogo em C++', () => {
  it('traduz cada assinatura da tabela compartilhada para uma chamada C++ válida', () => {
    const failures: string[] = [];
    let calls = 0;
    for (const [name, overloads] of Object.entries(table))
      for (const sig of overloads) {
        const code = `int main() {\n    ${name}(${sig.params.map(sample).join(', ')});\n}\n`;
        const prepared = cppRuntime.prepare({ language: 'cpp', code }, context);
        if (!prepared.ok)
          failures.push(`${cppPrototype(name, sig)}: ${prepared.diagnostics[0]!.message}\n${code}`);
        calls++;
      }
    expect(failures).toEqual([]);
    expect(calls).toBeGreaterThan(339);
  });

  it('documenta os protótipos representativos', () => {
    const p = (name: string, i = 0) => cppPrototype(name, table[name]![i]!);
    expect(p('attack')).toBe('void attack()');
    expect(p('attack', 1)).toBe('void attack(int p1)');
    expect(p('move')).toBe('void move(Direction p1)');
    expect(p('get_position')).toBe('std::vector<int> get_position()');
    expect(p('get_ally_health')).toBe('std::optional<int> get_ally_health(int p1)');
    expect(p('get_resource')).toBe('long get_resource(Resource p1)');
    expect(p('shared_set')).toBe('bool shared_set(const std::string& p1, const Value& p2)');
    expect(p('set_tower_target')).toBe('bool set_tower_target(int p1, std::optional<int> p2)');
    expect(p('get_equipment')).toBe('std::map<Slot, std::optional<int>> get_equipment()');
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
      get_self_name: 'Arquimaga',
      get_trap_state: { kind: 'enum', namespace: 'TrapState', name: 'Active' },
    };
    const code = `#include <iostream>
#include <vector>
int main() {
    attack();
    attack(3);
    move(North);
    std::vector<int> p = get_position();
    std::cout << p.size() << " " << p[0] << " " << p[1] << "\\n";
    auto hp = get_ally_health(7);
    std::cout << hp.has_value() << " " << *hp << "\\n";
    std::cout << get_resource(Resource::Coins) << "\\n";
    std::cout << shared_set("k", 3) << "\\n";
    send_message(2, std::vector<Value>{"a", true});
    send_message(2, Resource::Bones);
    std::vector<Value> m = receive_message();
    std::cout << m.size() << m[0].is_int() << m[0].as_int() << m[1].as_string() << m[2].as_double() << m[3].enum_name() << "\\n";
    std::cout << get_self_name() << "\\n";
    if (auto st = get_trap_state(4)) std::cout << (*st == TrapState::Active) << "\\n";
    set_tower_target(1, std::nullopt);
    set_tower_target(1, 9);
    travel_from_base(1, Dungeon::Maze);
}
`;
    const r = runCpp(code, context, 100_000, {
      call: (name, args) => {
        calls.push([name, args as BoundaryValue[]]);
        return { value: replies[name] ?? null, ticks: 1 };
      },
    });
    expect(r.error).toBeNull();
    expect(r.out).toBe(['2 2 5', '1 40', '120', '1', '413oi1.5Bones', 'Arquimaga', '1'].join('\n'));
    const byName = (n: string) => calls.filter(([c]) => c === n).map(([, a]) => a);
    expect(byName('attack')).toEqual([[], [3]]);
    expect(byName('move')).toEqual([[{ kind: 'enum', namespace: 'Direction', name: 'North' }]]);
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
    expect(byName('travel_from_base')).toEqual([[1, { kind: 'enum', namespace: 'Dungeon', name: 'Maze' }]]);
  });

  it('std::optional vazio quando o jogo responde nulo', () => {
    const r = runCpp(
      '#include <iostream>\nint main() { auto hp = get_ally_health(1); std::cout << hp.has_value() << hp.value_or(5) << "\\n"; }',
      context,
      10_000,
      { call: () => ({ value: null, ticks: 1 }) },
    );
    expect(r.error).toBeNull();
    expect(r.out).toBe('05');
  });

  it('recusa sobrecarga inexistente e operação bloqueada', () => {
    const prep = (code: string, ctx = context) => {
      const r = cppRuntime.prepare({ language: 'cpp', code }, ctx);
      return r.ok ? null : r.diagnostics[0]!;
    };
    expect(prep('int main() { attack(1, 2); }')?.kind).toBe('syntax');
    expect(prep('int main() { move(North); }', { ...context, unlockedFunctions: ['attack'] })?.kind).toBe(
      'locked',
    );
    expect(prep('int main() { move(North); }', { ...context, constants: [] })?.kind).toBe('locked');
    expect(prep('void attack() { }\nint main() { }')?.message).toMatch(/nome da API do jogo/);
  });
});
