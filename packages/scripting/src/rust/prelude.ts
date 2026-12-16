/** Prelúdio Rust (dungeon::*): tradução da tabela compartilhada de assinaturas para Rust 2021. */
import type { JavaHostSignature } from '../runtime';
import { cEnumName, DIRECTIONS, FALLBACK, NULLABLE_ENUMS } from '../c/headers';
import { mapOf, optOf, refOf, sliceOf, strRef, T, vecOf, type EnumDef, type Ty } from './types';

export { DIRECTIONS, FALLBACK };

const NULLABLE_BOXES: Record<string, string> = {
  Integer: 'i32',
  Long: 'i64',
  Double: 'f64',
  Boolean: 'bool',
};

/** Enumerador Rust de um membro de catálogo: Resource::Gelatin; Direction aceita North ou Direction::North. */
export const rustEnumerator = (ns: string, member: string) =>
  ns === 'Direction' ? member : `${cEnumName(ns)}::${member}`;

/** O resultado pode ser ausente (Option<T>)? */
export const rustOptional = (name: string, result: string) =>
  !!NULLABLE_BOXES[result] ||
  (NULLABLE_ENUMS.has(name) &&
    /^[A-Z]/.test(result) &&
    !result.endsWith('[]') &&
    result !== 'String' &&
    result !== 'Object' &&
    !result.startsWith('Map<'));

/** Tipo Rust (texto) correspondente a um tipo da tabela compartilhada. */
export function rustApiType(java: string, role: 'param' | 'result' = 'result', name = ''): string {
  const j = java.replace(/\s+/g, '');
  if (j.endsWith('[]')) {
    const inner = rustApiType(j.slice(0, -2), 'result');
    return role === 'param' ? `&[${inner}]` : `Vec<${inner}>`;
  }
  const map = /^Map<(.+),(.+)>$/.exec(j);
  if (map) return `HashMap<${rustApiType(map[1]!)}, ${rustApiType(map[2]!)}>`;
  if (role === 'result' && rustOptional(name, j)) return `Option<${NULLABLE_BOXES[j] ?? rustApiType(j)}>`;
  if (role === 'param' && j === 'Integer') return 'Option<i32>';
  switch (j) {
    case 'int':
      return 'i32';
    case 'long':
      return 'i64';
    case 'double':
      return 'f64';
    case 'boolean':
      return 'bool';
    case 'void':
      return '()';
    case 'String':
      return role === 'param' ? '&str' : 'String';
    case 'Object':
      return role === 'param' ? '&Value' : 'Value';
  }
  if (NULLABLE_BOXES[j]) return NULLABLE_BOXES[j]!;
  return cEnumName(j);
}

/** Protótipo Rust: `fn get_ally_health(p1: i32) -> Option<i32>`. */
export function rustPrototype(name: string, sig: JavaHostSignature, names?: readonly string[]): string {
  const params = sig.params.map((p, i) => `${names?.[i] ?? `p${i + 1}`}: ${rustApiType(p, 'param')}`);
  const ret = rustApiType(sig.result, 'result', name);
  return `fn ${name}(${params.join(', ')})${ret === '()' ? '' : ` -> ${ret}`}`;
}

/** Catálogos da API como enums Copy em Rust. */
export function apiEnums(namespaces: Readonly<Record<string, readonly string[]>>): Map<string, EnumDef> {
  const out = new Map<string, EnumDef>();
  for (const [ns, members] of Object.entries({ ...namespaces, Direction: DIRECTIONS })) {
    const name = cEnumName(ns);
    out.set(ns, {
      name,
      variants: members.map((m, i) => ({ name: m, kind: 'unit', fields: [], discriminant: i })),
      derives: new Set(['Copy', 'Clone', 'Debug', 'PartialEq', 'Eq', 'PartialOrd', 'Ord']),
      hasDrop: false,
      api: ns,
      typeParams: [],
    });
  }
  return out;
}

/** Tipo semântico Rust de um tipo Java da tabela compartilhada. */
export function apiTy(java: string, role: 'param' | 'result', enums: Map<string, EnumDef>, name = ''): Ty {
  const j = java.replace(/\s+/g, '');
  if (j.endsWith('[]')) {
    const inner = apiTy(j.slice(0, -2), 'result', enums);
    return role === 'param' ? refOf(sliceOf(inner), false) : vecOf(inner);
  }
  const map = /^Map<(.+),(.+)>$/.exec(j);
  if (map) return mapOf(apiTy(map[1]!, 'result', enums), apiTy(map[2]!, 'result', enums));
  if (role === 'result' && rustOptional(name, j))
    return optOf(
      apiTy(
        NULLABLE_BOXES[j]
          ? j === 'Boolean'
            ? 'boolean'
            : j === 'Integer'
              ? 'int'
              : j === 'Long'
                ? 'long'
                : 'double'
          : j,
        'param',
        enums,
      ),
    );
  if (role === 'param' && j === 'Integer') return optOf(T.i32);
  switch (j) {
    case 'int':
    case 'Integer':
      return T.i32;
    case 'long':
    case 'Long':
      return T.i64;
    case 'double':
    case 'Double':
      return T.f64;
    case 'boolean':
    case 'Boolean':
      return T.bool;
    case 'void':
      return T.unit;
    case 'String':
      return role === 'param' ? strRef() : T.string;
    case 'Object':
      return T.value;
  }
  const e = enums.get(j === 'DungeonObject' ? 'Object' : j);
  if (!e) throw new Error(`Tipo da API sem tradução Rust: ${java}`);
  return { k: 'enum', def: e, args: [] };
}

/** Recursos Rust válidos fora do perfil, recusados com diagnóstico `unsupported`. */
export const UNSUPPORTED_PATHS: Record<string, string> = {
  'std::thread': 'std::thread está fora do perfil: concorrência externa viola o determinismo.',
  'std::fs': 'std::fs está fora do perfil: não há acesso a arquivos do sistema.',
  'std::net': 'std::net está fora do perfil: o jogo é 100% offline.',
  'std::process': 'std::process está fora do perfil: processos externos são proibidos.',
  'std::time': 'std::time está fora do perfil: use apenas o relógio determinístico do motor.',
  'std::env': 'std::env está fora do perfil: sem acesso ao ambiente do host.',
  'std::io': 'std::io está fora do perfil: use println! e print!.',
  'std::sync': 'std::sync (Arc/Mutex/RwLock) está fora do perfil Rust do jogo.',
  'std::rc': 'std::rc::Rc está fora do perfil Rust do jogo; use Box<T> ou referências.',
  'std::cell': 'std::cell (RefCell/Cell) está fora do perfil Rust do jogo.',
  'std::ptr': 'std::ptr (ponteiros brutos) é proibido no perfil seguro.',
  'std::mem::transmute': 'std::mem::transmute é unsafe e proibido no perfil.',
  'std::mem::forget': 'std::mem::forget está fora do perfil (destruição deve ser determinística).',
  'std::ffi': 'std::ffi está fora do perfil Rust do jogo.',
  'std::os': 'std::os está fora do perfil Rust do jogo.',
  Rc: 'Rc<T> está fora do perfil Rust do jogo; use ownership direto, referências ou Box<T>.',
  Arc: 'Arc<T> está fora do perfil Rust do jogo.',
  RefCell: 'RefCell<T> está fora do perfil Rust do jogo.',
  Cell: 'Cell<T> está fora do perfil Rust do jogo.',
  Mutex: 'Mutex<T> está fora do perfil Rust do jogo.',
  RwLock: 'RwLock<T> está fora do perfil Rust do jogo.',
};

export const BUILTIN_MACROS = new Set([
  'println',
  'print',
  'format',
  'vec',
  'assert',
  'assert_eq',
  'assert_ne',
  'panic',
  'matches',
  'dbg',
  'todo',
  'unimplemented',
  'unreachable',
]);
