import { numeric, primitive, widens } from './numbers';
import type { JavaType } from './syntax';

export const boxes: Readonly<Record<string, string>> = {
  boolean: 'Boolean',
  byte: 'Byte',
  short: 'Short',
  char: 'Character',
  int: 'Integer',
  long: 'Long',
  float: 'Float',
  double: 'Double',
};
export const unbox = new Map(Object.entries(boxes).map(([key, value]) => [value, key]));
export const unboxed = (type: JavaType) => unbox.get(type) ?? type;
export const elementOf = (type: JavaType) => (type.endsWith('[]') ? type.slice(0, -2) : undefined);
export const rawType = (type: JavaType) => type.split('<', 1)[0]!;
export const aliases: Readonly<Record<string, string>> = { DungeonObject: 'Object' };

export function typeArguments(type: JavaType): JavaType[] {
  const open = type.indexOf('<');
  if (open < 0 || type[open + 1] === '>') return [];
  const args: JavaType[] = [];
  let start = open + 1,
    depth = 0;
  for (let i = start; i < type.length; i++) {
    const ch = type[i];
    if (ch === '<') depth++;
    if ((ch === ',' || ch === '>') && depth === 0) {
      args.push(type.slice(start, i));
      if (ch === '>') break;
      start = i + 1;
    }
    if (ch === '>') depth--;
  }
  return args;
}

export const libraryParents: Readonly<Record<string, readonly JavaType[]>> = {
  Object: [],
  String: ['Object', 'Comparable<String>'],
  StringBuilder: ['Object'],
  Number: ['Object'],
  Boolean: ['Object', 'Comparable<Boolean>'],
  Character: ['Object', 'Comparable<Character>'],
  Byte: ['Number', 'Comparable<Byte>'],
  Short: ['Number', 'Comparable<Short>'],
  Integer: ['Number', 'Comparable<Integer>'],
  Long: ['Number', 'Comparable<Long>'],
  Float: ['Number', 'Comparable<Float>'],
  Double: ['Number', 'Comparable<Double>'],
  Iterable: ['Object'],
  Collection: ['Iterable'],
  List: ['Collection'],
  ArrayList: ['List'],
  Set: ['Collection'],
  HashSet: ['Set'],
  Queue: ['Collection'],
  Deque: ['Queue'],
  ArrayDeque: ['Deque'],
  PriorityQueue: ['Queue'],
  Map: ['Object'],
  HashMap: ['Map'],
  LinkedHashMap: ['HashMap'],
  'Map.Entry': ['Object'],
  Enum: ['Object'],
  Comparable: ['Object'],
  Comparator: ['Object'],
  Throwable: ['Object'],
  Error: ['Throwable'],
  ExceptionInInitializerError: ['Error'],
  NoClassDefFoundError: ['Error'],
  Exception: ['Throwable'],
  RuntimeException: ['Exception'],
  IllegalArgumentException: ['RuntimeException'],
  IllegalStateException: ['RuntimeException'],
  ArithmeticException: ['RuntimeException'],
  NullPointerException: ['RuntimeException'],
  IndexOutOfBoundsException: ['RuntimeException'],
  ArrayIndexOutOfBoundsException: ['IndexOutOfBoundsException'],
  NegativeArraySizeException: ['RuntimeException'],
  ClassCastException: ['RuntimeException'],
  NumberFormatException: ['IllegalArgumentException'],
  ArrayStoreException: ['RuntimeException'],
  UnsupportedOperationException: ['RuntimeException'],
  NoSuchElementException: ['RuntimeException'],
  ConcurrentModificationException: ['RuntimeException'],
};

export const genericCounts: Readonly<Record<string, number>> = {
  Iterable: 1,
  Collection: 1,
  List: 1,
  ArrayList: 1,
  Set: 1,
  HashSet: 1,
  Queue: 1,
  Deque: 1,
  ArrayDeque: 1,
  PriorityQueue: 1,
  Map: 2,
  HashMap: 2,
  LinkedHashMap: 2,
  'Map.Entry': 2,
  Comparable: 1,
  Comparator: 1,
};

export const utilityTypes = new Set(['Math', 'Arrays', 'Objects', 'System', 'Game', 'PrintStream']);
export const collectionFamily = (type: JavaType) => {
  const raw = rawType(type);
  if (['Map', 'HashMap', 'LinkedHashMap'].includes(raw)) return 'map';
  if (['List', 'ArrayList'].includes(raw)) return 'list';
  if (['HashSet', 'Set'].includes(raw)) return 'set';
  if (['Queue', 'Deque', 'ArrayDeque', 'PriorityQueue'].includes(raw)) return 'queue';
  if (['Iterable', 'Collection'].includes(raw)) return 'collection';
  return undefined;
};

const shortNames = new Set([...Object.keys(libraryParents), ...utilityTypes]);
export const javaUtil = new Set([
  ...Object.keys(genericCounts).filter((name) => !['Comparable', 'Iterable', 'Map.Entry'].includes(name)),
  'Arrays',
  'Objects',
  'NoSuchElementException',
  'ConcurrentModificationException',
]);

export function canonicalType(type: JavaType): JavaType {
  const element = elementOf(type);
  if (element) return canonicalType(element) + '[]';
  const head = rawType(type);
  const dot = head.lastIndexOf('.');
  const short = head.slice(dot + 1);
  const allowed =
    (head.startsWith('java.lang.') &&
      head === `java.lang.${short}` &&
      shortNames.has(short) &&
      !javaUtil.has(short) &&
      !['Game', 'PrintStream'].includes(short)) ||
    (head.startsWith('java.util.') && head === `java.util.${short}` && javaUtil.has(short)) ||
    head === 'dungeon.Game';
  const raw = allowed ? short : head;
  return type.includes('<') ? `${raw}<${typeArguments(type).map(canonicalType).join(',')}>` : raw;
}

export function allowedImport(
  name: string,
  statically: boolean,
  enums: Readonly<Record<string, readonly string[]>>,
  functions: readonly string[],
) {
  if (statically) {
    if (name.startsWith('dungeon.Game.')) {
      const member = name.slice('dungeon.Game.'.length);
      return member === '*' || functions.includes(member) || member === 'print';
    }
    if (name.startsWith('dungeon.')) {
      const [owner, member, deeper] = name.slice('dungeon.'.length).split('.');
      return (
        deeper === undefined &&
        !!owner &&
        !!member &&
        !!enums[aliases[owner] ?? owner]?.some((value) => value === member || member === '*')
      );
    }
    return false;
  }
  if (name === 'java.util.*' || name === 'java.lang.*' || name === 'dungeon.Game') return true;
  if (canonicalType(name) !== name) return true;
  if (name.startsWith('dungeon.')) {
    const owner = name.slice('dungeon.'.length);
    return owner !== 'Object' && !!enums[aliases[owner] ?? owner];
  }
  return false;
}

/** Supertipos diretos, já com os argumentos genéricos do subtipo aplicados. */
export type Parents = (type: JavaType) => readonly JavaType[];

export function substitute(type: JavaType, bindings: ReadonlyMap<string, JavaType>): JavaType {
  return bindings.size ? type.replace(/[\w$.]+/g, (name) => bindings.get(name) ?? name) : type;
}

export function librarySupertypes(type: JavaType): readonly JavaType[] {
  const args = typeArguments(type);
  const parents = libraryParents[rawType(type)] ?? [];
  return args.length
    ? parents.map((parent) =>
        genericCounts[parent] === args.length ? `${parent}<${args.join(',')}>` : parent,
      )
    : parents;
}

/** Vista do supertipo `wanted` (nome sem argumentos) a partir de `from`, ou undefined. */
export function asSuper(from: JavaType, wanted: string, parents: Parents): JavaType | undefined {
  const queue = [from],
    visited = new Set<JavaType>();
  for (const next of queue) {
    if (rawType(next) === wanted) return next;
    if (visited.has(next)) continue;
    visited.add(next);
    queue.push(...parents(next));
  }
  return undefined;
}

export function referenceAssignable(from: JavaType, to: JavaType, parents: Parents): boolean {
  if (from === to) return true;
  if (primitive(from) || primitive(to) || to === 'null') return false;
  if (to === 'Object' || from === 'null') return true;
  const fromElement = elementOf(from),
    toElement = elementOf(to);
  if (fromElement || toElement)
    return !!fromElement && !!toElement && referenceAssignable(fromElement, toElement, parents);
  const view = asSuper(from, rawType(to), parents);
  // Um destino sem argumentos só aparece em assinaturas da biblioteca e em instanceof.
  return view !== undefined && (view === to || !typeArguments(to).length);
}

export function assignable(from: JavaType, to: JavaType, parents: Parents, loose = true): boolean {
  if (from === to || widens(from, to) || referenceAssignable(from, to, parents)) return true;
  if (!loose) return false;
  const boxed = boxes[from];
  if (boxed) return referenceAssignable(boxed, to, parents);
  const scalar = unbox.get(from);
  return !!scalar && (scalar === to || widens(scalar, to));
}

export function numericConstantFits(value: unknown, from: JavaType, to: JavaType): boolean {
  if (from !== 'int' || typeof value !== 'number' || !Number.isInteger(value)) return false;
  if (to === 'byte') return value >= -128 && value <= 127;
  if (to === 'short') return value >= -32768 && value <= 32767;
  return to === 'char' && value >= 0 && value <= 65535;
}

export function castable(from: JavaType, to: JavaType, parents: Parents): boolean {
  if (from === to) return true;
  if (numeric(from) && numeric(to)) return true;
  if (primitive(from) || primitive(to)) {
    const unboxedFrom = unbox.get(from);
    return (
      (unboxedFrom !== undefined && (unboxedFrom === to || (numeric(unboxedFrom) && numeric(to)))) ||
      (!!boxes[from] && referenceAssignable(boxes[from], to, parents)) ||
      (!!boxes[to] && referenceAssignable(boxes[to], from, parents))
    );
  }
  return referenceAssignable(from, to, parents) || referenceAssignable(to, from, parents);
}
