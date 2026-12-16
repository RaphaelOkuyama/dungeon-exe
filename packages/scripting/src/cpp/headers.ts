/** dungeon.hpp: API do jogo traduzida da tabela compartilhada (escrita em Java) para C++17. */
import type { JavaHostSignature } from '../runtime';
import { cEnumName, DIRECTIONS, FALLBACK, NULLABLE_ENUMS } from '../c/headers';
import { lib, T, VALUE, STRING, type EnumInfo, type Ty } from './types';

export { DIRECTIONS, FALLBACK };
const NULLABLE_BOXES: Record<string, string> = {
  Integer: 'int',
  Long: 'long',
  Double: 'double',
  Boolean: 'bool',
};

/** Enumerador C++ de um membro de catálogo: Resource::Gold; direções sem qualificação (North). */
export const cppEnumerator = (ns: string, member: string) =>
  ns === 'Direction' ? member : `${cEnumName(ns)}::${member}`;

/** O resultado é anulável (std::optional<T>)? */
export const cppOptional = (name: string, result: string) =>
  !!NULLABLE_BOXES[result] ||
  (NULLABLE_ENUMS.has(name) &&
    /^[A-Z]/.test(result) &&
    !result.endsWith('[]') &&
    result !== 'String' &&
    result !== 'Object' &&
    !result.startsWith('Map<'));

/** Tipo C++ (texto) de um tipo da assinatura compartilhada. */
export function cppApiType(java: string, role: 'param' | 'result' = 'result', name = ''): string {
  const j = java.replace(/\s+/g, '');
  if (j.endsWith('[]')) return `std::vector<${cppApiType(j.slice(0, -2), 'result')}>`;
  const map = /^Map<(.+),(.+)>$/.exec(j);
  if (map) return `std::map<${cppApiType(map[1]!)}, ${cppApiType(map[2]!)}>`;
  if (role === 'result' && cppOptional(name, j))
    return `std::optional<${NULLABLE_BOXES[j] ?? cppApiType(j)}>`;
  if (role === 'param' && j === 'Integer') return 'std::optional<int>';
  switch (j) {
    case 'int':
    case 'long':
    case 'double':
    case 'void':
      return j;
    case 'boolean':
      return 'bool';
    case 'String':
      return role === 'param' ? 'const std::string&' : 'std::string';
    case 'Object':
      return role === 'param' ? 'const Value&' : 'Value';
  }
  if (NULLABLE_BOXES[j]) return NULLABLE_BOXES[j]!;
  return cEnumName(j);
}
/** Protótipo C++: `std::optional<int> get_ally_health(int id)`. */
export function cppPrototype(name: string, sig: JavaHostSignature, names?: readonly string[]): string {
  const params = sig.params.map((p, i) => `${cppApiType(p, 'param')} ${names?.[i] ?? `p${i + 1}`}`);
  return `${cppApiType(sig.result, 'result', name)} ${name}(${params.join(', ')})`;
}

/** Catálogos da API como enums C++ (Direction sem escopo; os demais enum class). */
export function apiEnums(namespaces: Readonly<Record<string, readonly string[]>>): Map<string, EnumInfo> {
  const out = new Map<string, EnumInfo>();
  for (const [ns, members] of Object.entries({ ...namespaces, Direction: DIRECTIONS })) {
    const name = cEnumName(ns);
    out.set(ns, {
      name,
      scoped: ns !== 'Direction',
      names: [...members],
      values: members.map((_, i) => i),
      api: ns,
    });
  }
  return out;
}

/** Tipo C++ de um tipo Java da API. */
export function apiTy(java: string, role: 'param' | 'result', enums: Map<string, EnumInfo>, name = ''): Ty {
  const j = java.replace(/\s+/g, '');
  if (j.endsWith('[]')) return lib('vector', [apiTy(j.slice(0, -2), 'result', enums)]);
  const map = /^Map<(.+),(.+)>$/.exec(j);
  if (map) return lib('map', [apiTy(map[1]!, 'result', enums), apiTy(map[2]!, 'result', enums)]);
  if (role === 'result' && cppOptional(name, j))
    return lib('optional', [
      apiTy(NULLABLE_BOXES[j] ? (j === 'Boolean' ? 'boolean' : NULLABLE_BOXES[j]!) : j, 'param', enums),
    ]);
  if (role === 'param' && j === 'Integer') return lib('optional', [T.int]);
  switch (j) {
    case 'int':
    case 'Integer':
      return T.int;
    case 'long':
    case 'Long':
      return T.long;
    case 'double':
    case 'Double':
      return T.double;
    case 'boolean':
    case 'Boolean':
      return T.bool;
    case 'void':
      return T.void;
    case 'String':
      return STRING;
    case 'Object':
      return VALUE;
  }
  const e = enums.get(j === 'DungeonObject' ? 'Object' : j);
  if (!e) throw new Error(`Tipo da API sem tradução C++: ${java}`);
  return { k: 'enum', e };
}
