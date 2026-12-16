import { beforeAll, describe, expect, it } from 'vitest';
import type { BoundaryValue } from '../boundaryValue';
import type { JavaHostSignature, ValidationContext } from '../runtime';
import { runRust } from './harness';
import { rustApiType, rustEnumerator, rustPrototype } from './prelude';
import { rustRuntime } from './runtime';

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
    unlockedSyntax: [...rustRuntime.capabilities],
    namespaces,
    javaSignatures: table,
  };
}, 60_000);

function sample(java: string): string {
  const t = rustApiType(java, 'param');
  if (t.startsWith('&[')) return '&[]';
  if (t.startsWith('HashMap')) return 'HashMap::new()';
  if (t.startsWith('Option')) return 'None';
  switch (t) {
    case 'i32':
    case 'i64':
      return '1';
    case 'f64':
      return '1.5';
    case 'bool':
      return 'true';
    case '&str':
      return '"x"';
    case '&Value':
      return '1';
  }
  const ns = java === 'Direction' ? 'Direction' : java;
  return rustEnumerator(ns, ns === 'Direction' ? 'North' : namespaces[ns]![0]!);
}

describe('API do jogo em Rust', () => {
  it('traduz cada assinatura da tabela compartilhada para uma chamada Rust válida', () => {
    const failures: string[] = [];
    let calls = 0;
    for (const [name, overloads] of Object.entries(table)) {
      for (const sig of overloads) {
        const code = `fn main() {\n    ${name}(${sig.params.map(sample).join(', ')});\n}\n`;
        const prepared = rustRuntime.prepare({ language: 'rust', code }, context);
        if (!prepared.ok)
          failures.push(`${rustPrototype(name, sig)}: ${prepared.diagnostics[0]!.message}\n${code}`);
        calls++;
      }
    }
    expect(failures).toEqual([]);
    expect(calls).toBeGreaterThan(339);
  });

  it('documenta os protótipos representativos', () => {
    const p = (name: string, i = 0) => rustPrototype(name, table[name]![i]!);
    expect(p('attack')).toBe('fn attack()');
    expect(p('attack', 1)).toBe('fn attack(p1: i32)');
    expect(p('move')).toBe('fn move(p1: Direction)');
    expect(p('get_position')).toBe('fn get_position() -> Vec<i32>');
    expect(p('get_ally_health')).toBe('fn get_ally_health(p1: i32) -> Option<i32>');
    expect(p('get_resource')).toBe('fn get_resource(p1: Resource) -> i64');
    expect(p('shared_set')).toBe('fn shared_set(p1: &str, p2: &Value) -> bool');
    expect(p('set_tower_target')).toBe('fn set_tower_target(p1: i32, p2: Option<i32>) -> bool');
    expect(p('get_equipment')).toBe('fn get_equipment() -> HashMap<Slot, Option<i32>>');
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
      get_self_name: 'Cavaleiro',
      get_trap_state: { kind: 'enum', namespace: 'TrapState', name: 'Active' },
    };
    const code = `
      fn main() {
        attack();
        attack(3);
        move(North);
        let p = get_position();
        println!("{} {} {}", p.len(), p[0], p[1]);
        let hp = get_ally_health(7);
        println!("{} {}", hp.is_some(), hp.unwrap());
        println!("{}", get_resource(Resource::Coins));
        println!("{}", shared_set("k", 3));
        send_message(2, vec![Value::from("a"), Value::from(true)]);
        send_message(2, Resource::Bones);
        let m = receive_message();
        println!("{}{}{}{}{}{}", m.len(), m[0].is_int(), m[0].as_int(), m[1].as_string(), m[2].as_float(), m[3].enum_name());
        println!("{}", get_self_name());
        if let Some(st) = get_trap_state(4) {
          println!("{}", st == TrapState::Active);
        }
        set_tower_target(1, None);
        set_tower_target(1, Some(9));
        travel_from_base(1, Dungeon::Maze);
      }
    `;
    const r = runRust(code, context, 100_000, {
      call: (name, args) => {
        calls.push([name, args as BoundaryValue[]]);
        return { value: replies[name] ?? null, ticks: 1 };
      },
    });
    expect(r.error).toBeNull();
    expect(r.out).toBe(
      ['2 2 5', 'true 40', '120', 'true', '4true3oi1.5Bones', 'Cavaleiro', 'true'].join('\n'),
    );
    const byName = (n: string) => calls.filter(([c]) => c === n).map(([, a]) => a);
    expect(byName('attack')).toEqual([[], [3]]);
    expect(byName('move')).toEqual([[{ kind: 'enum', namespace: 'Direction', name: 'North' }]]);
    expect(byName('get_resource')).toEqual([[{ kind: 'enum', namespace: 'Resource', name: 'Coins' }]]);
    expect(byName('shared_set')).toEqual([['k', 3]]);
    expect(byName('set_tower_target')).toEqual([
      [1, null],
      [1, 9],
    ]);
    expect(byName('travel_from_base')).toEqual([[1, { kind: 'enum', namespace: 'Dungeon', name: 'Maze' }]]);
  });

  it('devolve Option::None quando o jogo responde nulo', () => {
    const r = runRust(
      'fn main() { let hp = get_ally_health(1); println!("{} {}", hp.is_none(), hp.unwrap_or(5)); }',
      context,
      10_000,
      { call: () => ({ value: null, ticks: 1 }) },
    );
    expect(r.error).toBeNull();
    expect(r.out).toBe('true 5');
  });
});
