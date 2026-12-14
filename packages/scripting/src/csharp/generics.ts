import type { Expr } from './syntax';

/** Encontra, em `a?.b.c()`, o nó que representa o valor já testado. */
function holeOf(node: Expr): Expr {
  let next = node;
  while (next.tag !== 'name') {
    if (next.tag === 'call') next = next.callee;
    else if (next.tag === 'unary') next = next.operand;
    else if (next.tag === 'member' || next.tag === 'index' || next.tag === 'safe') next = next.receiver;
    else break;
  }
  return next;
}

/** Campos da AST cujo texto é um tipo C#. Os demais textos nunca mudam com a substituição. */
const typeFields = new Set(['type', 'result', 'bases', 'types', 'targs', 'constraints']);

const swap = (text: string, bound: ReadonlyMap<string, string>) =>
  text.replace(/[_\p{L}][_\p{L}\p{Nd}@.]*/gu, (word) => bound.get(word) ?? word);

/**
 * Copia uma declaração trocando os parâmetros de tipo pelos argumentos. Cada tipo fechado ganha nós
 * próprios, portanto `typeof(T)`, `default(T)` e os campos static são distintos por instância, como na CLR.
 */
export function instantiate<T>(node: T, bound: ReadonlyMap<string, string>, typed = true): T {
  if (typeof node === 'string') return (typed ? swap(node, bound) : node) as T;
  if (Array.isArray(node)) return node.map((item: unknown) => instantiate(item, bound, typed)) as T;
  if (node === null || typeof node !== 'object') return node;
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    const name = key === 'name' && typeof value === 'string' && value.includes('<');
    copy[key] = instantiate(value, bound, name || typeFields.has(key));
  }
  if (copy.tag === 'safe') copy.hole = holeOf(copy.access as Expr);
  // Um acessor aparece em `methods` e em `property`. Os dois precisam ser o mesmo objeto.
  const { members, methods } = copy as {
    members?: { property?: { getter?: object; setter?: object } }[];
    methods?: { name: string }[];
  };
  if (members && methods)
    for (const [index, member] of members.entries()) {
      const label = (node as unknown as { members: { name: string }[] }).members[index]!.name;
      const { property } = member;
      if (property?.getter) property.getter = methods.find((method) => method.name === '$get_' + label)!;
      if (property?.setter) property.setter = methods.find((method) => method.name === '$set_' + label)!;
    }
  return copy as T;
}
