import { API, NAMESPACES, TECHS } from '@dungeon/engine';
import {
  HostError,
  PyDict,
  PyEnum,
  PyFloat,
  PyList,
  PySet,
  PyTuple,
  copyBoundaryValue,
  hashKey,
  type ActionReply,
  type BoundaryValue,
  type Host,
  type Value,
} from '@dungeon/scripting';

const categories = {
  ação: 'action',
  movimento: 'movement',
  'sensor de posição': 'position',
  'sensor de ambiente': 'observation',
  combate: 'combat',
  recursos: 'resources',
  tempo: 'time',
  diagnóstico: 'diagnostics',
  estrutura: 'language',
  constante: 'constant',
  invocação: 'summoning',
  criaturas: 'creatures',
  encontro: 'encounter',
  masmorra: 'dungeon',
  guilda: 'guild',
  base: 'base',
  algoritmo: 'algorithm',
  desafio: 'challenge',
} as const;
const operationNames: Record<string, string> = {
  attack: 'combat.attack',
  collect: 'resources.collect',
  move: 'movement.move',
  get_position: 'position.read',
};
const docs = new Map(API.map((entry) => [entry.name, entry]));
const suspension = new Set(['wait_message', 'acquire_lock', 'acquire_semaphore']);

export function catalogGameplay(entries: ReadonlyMap<string, [number, number]>) {
  return Array.from(entries, ([name, arity]) => {
    const doc = docs.get(name);
    return {
      id: operationNames[name] ?? `${doc ? categories[doc.category] : 'gameplay'}.${name}`,
      python: name,
      arity,
      doc,
      knowledge: TECHS.filter((tech) => tech.unlocksFunctions.includes(name)).map((tech) => tech.id),
      canBlock: suspension.has(name),
    };
  });
}

/** Conversão explícita entre dados de gameplay e valores do adaptador Python. */
export function python(input: BoundaryValue): Value {
  if (input === null || typeof input !== 'object') return input;
  switch (input.kind) {
    case 'float':
      return new PyFloat(input.value);
    case 'coordinate':
      return new PyTuple([input.x, input.y]);
    case 'enum': {
      const { namespace, name } = input;
      const values =
        namespace === 'Direction'
          ? ['North', 'East', 'South', 'West']
          : Object.hasOwn(NAMESPACES, namespace)
            ? NAMESPACES[namespace]
            : undefined;
      if (!values?.includes(name)) throw new HostError('Constante de gameplay desconhecida.');
      return namespace === 'Enemy' ? name : new PyEnum(namespace, name);
    }
    case 'list':
      return new PyList(input.items.map(python));
    case 'tuple':
      return new PyTuple(input.items.map(python));
    case 'map': {
      const result = new PyDict();
      for (const [key, value] of input.items) {
        const converted = python(key);
        const hash = hashKey(converted);
        if (hash === null || result.map.has(hash))
          throw new HostError('Chave de mapa inválida ou duplicada.');
        result.map.set(hash, [converted, python(value)]);
      }
      return result;
    }
    case 'set': {
      const result = new PySet();
      for (const item of input.items) {
        const converted = python(item);
        const hash = hashKey(converted);
        if (hash === null) throw new HostError('Elemento inválido no conjunto.');
        result.map.set(hash, converted);
      }
      return result;
    }
  }
}

export function boundary(value: Value): BoundaryValue {
  const invalid = () => new HostError('O gameplay retornou um valor não transportável.');
  const ancestors = new Set<Value>();
  let budget = 16_384;
  const encode = (v: Value, depth: number): BoundaryValue => {
    if (--budget < 0 || depth > 32 || ancestors.has(v)) throw invalid();
    if (v === null || typeof v !== 'object') return v;
    if (v instanceof PyFloat) return { kind: 'float', value: v.v };
    if (v instanceof PyEnum) return { kind: 'enum', namespace: v.type, name: v.name };
    ancestors.add(v);
    try {
      if (v instanceof PyList || v instanceof PyTuple)
        return {
          kind: v instanceof PyList ? 'list' : 'tuple',
          items: v.items.map((item) => encode(item, depth + 1)),
        };
      if (v instanceof PySet)
        return { kind: 'set', items: [...v.map.values()].map((item) => encode(item, depth + 1)) };
      if (v instanceof PyDict)
        return {
          kind: 'map',
          items: [...v.map.values()].map(([k, item]) => [encode(k, depth + 1), encode(item, depth + 1)]),
        };
      throw invalid();
    } finally {
      ancestors.delete(v);
    }
  };
  return copyBoundaryValue(encode(value, 0));
}

/** A porta recebe dados validados e deixa contexto, custos e efeitos a cargo do mesmo host. */
export function bindGameplay(
  host: Host,
  operations: ReadonlyMap<string, ReturnType<typeof catalogGameplay>[number]>,
) {
  return (operation: string, args: unknown[]): ActionReply<BoundaryValue> => {
    const descriptor = operations.get(operation);
    if (!descriptor) throw new HostError('Operação de gameplay desconhecida.');
    if (args.length < descriptor.arity[0] || args.length > descriptor.arity[1])
      throw new HostError('Quantidade de argumentos inválida.');
    const converted = args.map((value) => python(copyBoundaryValue(value)));
    const reply = host.call(descriptor.python, converted);
    if (!reply.wait) return { value: boundary(reply.value), ticks: reply.ticks };
    return {
      value: boundary(reply.value),
      ticks: reply.ticks,
      wait: {
        ...reply.wait,
        finish: () => boundary(reply.wait!.finish()),
      },
    };
  };
}
