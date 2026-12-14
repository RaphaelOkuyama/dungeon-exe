import type { Mode } from './syntax';
import { component, genericArgs, head, numeric, rank } from './types';

export type Signature = {
  readonly params: readonly string[];
  readonly result: string;
  readonly modes?: readonly (Mode | undefined)[];
};
const sig = (params: readonly string[], result: string, modes?: Signature['modes']): Signature => ({
  params,
  result,
  ...(modes && { modes }),
});
const parsable = ['int', 'uint', 'long', 'ulong', 'double'];

/** Operações de biblioteca acrescentadas ao núcleo. Uma lista vazia significa fora do perfil. */
export function nativeSignatures(
  owner: string,
  name: string,
  actual: readonly string[],
  statically: boolean,
  itemOf: (type: string) => string | undefined,
): Signature[] {
  const root = head(owner),
    [item = 'object', value = 'object'] = genericArgs(owner),
    sequence = `IEnumerable<${item}>`,
    key = `${statically ? 'static ' : ''}${root}.${name}`;
  if (statically && parsable.includes(owner)) {
    if (name === 'Parse') return [sig(['string'], owner)];
    if (name === 'TryParse') return [sig(['string', owner], 'bool', [undefined, 'out'])];
  }
  if (name === 'CompareTo' && !statically && (numeric(owner) || owner === 'string' || owner === 'bool'))
    return [sig([owner], 'int')];
  if (name === 'Equals' && !statically && (numeric(owner) || owner === 'string' || owner === 'bool'))
    return [sig([owner], 'bool'), sig(['object'], 'bool')];
  if (!statically && rank(owner) && name === 'GetLength') return [sig(['int'], 'int')];
  switch (key) {
    case 'static string.IsNullOrEmpty':
    case 'static string.IsNullOrWhiteSpace':
      return [sig(['string'], 'bool')];
    case 'static string.Join':
      return actual[1] && itemOf(actual[1]) ? [sig(['string', actual[1]], 'string')] : [];
    case 'static char.IsDigit':
    case 'static char.IsLetter':
    case 'static char.IsWhiteSpace':
      return [sig(['char'], 'bool')];
    case 'static Math.Round':
      return [sig(['double'], 'double')];
    case 'static Math.Sign':
      return actual[0] && numeric(actual[0]) ? [sig([actual[0]], 'int')] : [];
    case 'static Math.Clamp':
      return ['int', 'long', 'double'].map((type) => sig([type, type, type], type));
    case 'static Comparer.Create':
      return [sig([`Comparison<${item}>`], `IComparer<${item}>`)];
    case 'static Array.Sort':
    case 'static Array.Reverse':
    case 'static Array.IndexOf':
    case 'static Array.Fill': {
      const array = actual[0] ?? '',
        elem = rank(array) === 1 && component(array);
      if (!elem) return [];
      if (name === 'Sort')
        return [
          sig([array], 'void'),
          sig([array, `Comparison<${elem}>`], 'void'),
          sig([array, `IComparer<${elem}>`], 'void'),
        ];
      if (name === 'Reverse') return [sig([array], 'void')];
      return [sig([array, elem], name === 'IndexOf' ? 'int' : 'void')];
    }
    case 'string.IndexOf':
      return [sig(['char'], 'int'), sig(['string'], 'int')];
    case 'string.Replace':
      return [sig(['string', 'string'], 'string'), sig(['char', 'char'], 'string')];
    case 'string.Split':
      return [sig(['char'], 'string[]'), sig(['string'], 'string[]')];
    case 'string.PadLeft':
    case 'string.PadRight':
      return [sig(['int'], 'string'), sig(['int', 'char'], 'string')];
    case 'string.ToCharArray':
      return [sig([], 'char[]')];
    case 'string.ToUpper':
    case 'string.ToLower':
      return [sig([], 'string')];
    case 'List.Sort':
      return [sig([], 'void'), sig([`Comparison<${item}>`], 'void'), sig([`IComparer<${item}>`], 'void')];
    case 'List.Reverse':
      return [sig([], 'void')];
    case 'List.Insert':
      return [sig(['int', item], 'void')];
    case 'List.AddRange':
      return [sig([sequence], 'void')];
    case 'List.GetRange':
      return [sig(['int', 'int'], owner)];
    case 'List.RemoveAll':
    case 'List.FindIndex':
      return [sig([`Predicate<${item}>`], 'int')];
    case 'List.Exists':
      return [sig([`Predicate<${item}>`], 'bool')];
    case 'List.Find':
      return [sig([`Predicate<${item}>`], item)];
    case 'List.FindAll':
      return [sig([`Predicate<${item}>`], owner)];
    case 'List.ForEach':
      return [sig([`Action<${item}>`], 'void')];
    case 'Dictionary.TryGetValue':
      return [sig([item, value], 'bool', [undefined, 'out'])];
    case 'Dictionary.GetValueOrDefault':
      return [sig([item], value), sig([item, value], value)];
    case 'Dictionary.TryAdd':
      return [sig([item, value], 'bool')];
    case 'Dictionary.ContainsValue':
      return [sig([value], 'bool')];
    case 'HashSet.UnionWith':
    case 'HashSet.IntersectWith':
    case 'HashSet.ExceptWith':
      return [sig([sequence], 'void')];
    case 'HashSet.SetEquals':
    case 'HashSet.IsSubsetOf':
    case 'HashSet.IsSupersetOf':
    case 'HashSet.Overlaps':
      return [sig([sequence], 'bool')];
    case 'Queue.ToArray':
    case 'Stack.ToArray':
      return [sig([], item + '[]')];
    case 'Queue.TryDequeue':
    case 'Queue.TryPeek':
    case 'Stack.TryPop':
    case 'Stack.TryPeek':
      return [sig([item], 'bool', ['out'])];
    case 'PriorityQueue.TryDequeue':
    case 'PriorityQueue.TryPeek':
      return [sig([item, value], 'bool', ['out', 'out'])];
  }
  return [];
}
