import { GUILD_LIMITS, validPayload, type Payload, type ResourceId, type World } from '@dungeon/engine';
import {
  HostError,
  PyDict,
  PyFloat,
  PyList,
  PyTuple,
  eq,
  hashKey,
  type HostReply,
  type Value,
} from '@dungeon/scripting';

export const GUILD_ARITIES: [string, [number, number]][] = [
  ['get_available_resource', [1, 1]],
  ['get_reserved_resource', [1, 1]],
  ['reserve_resource', [2, 3]],
  ['release_reservation', [1, 1]],
  ['get_reservation_state', [1, 1]],
  ['send_message', [2, 2]],
  ['receive_message', [0, 0]],
  ['has_message', [0, 0]],
  ['broadcast_message', [1, 1]],
  ['wait_message', [1, 1]],
  ['shared_get', [1, 1]],
  ['shared_set', [2, 2]],
  ['atomic_add', [2, 2]],
  ['compare_and_set', [3, 3]],
  ['acquire_lock', [2, 2]],
  ['release_lock', [1, 1]],
  ['acquire_semaphore', [2, 3]],
  ['release_semaphore', [1, 1]],
  ['enqueue_task', [2, 2]],
  ['claim_task', [1, 1]],
  ['complete_task', [1, 1]],
  ['fail_task', [1, 1]],
  ['reserve_tile', [3, 3]],
  ['release_tile', [2, 2]],
  ['join_ally_encounter', [1, 1]],
  ['get_allies', [0, 0]],
  ['get_ally_health', [1, 1]],
  ['get_ally_position', [1, 1]],
  ['heal_ally', [1, 1]],
];

function payload(value: Value): Payload {
  let budget = 256;
  const copy = (v: Value, depth: number): Payload => {
    if (--budget < 0 || depth > 6) throw new HostError('Valor compartilhado grande ou profundo demais.');
    if (v === null || typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return v;
    if (v instanceof PyFloat) return { kind: 'float', value: v.v };
    if (v instanceof PyList || v instanceof PyTuple) {
      if (v.items.length > 64) throw new HostError('A mensagem aceita até 64 elementos por coleção.');
      return {
        kind: v instanceof PyList ? 'list' : 'tuple',
        items: v.items.map((item) => copy(item, depth + 1)),
      };
    }
    if (v instanceof PyDict && v.map.size <= 64) {
      return {
        kind: 'dict',
        items: [...v.map.values()].map(([k, x]) => {
          if (typeof k !== 'string')
            throw new HostError('Use chaves de texto nos dicionários compartilhados.');
          return [k, copy(x, depth + 1)];
        }),
      };
    }
    throw new HostError('Envie números, booleanos, texto, listas, tuplas ou dicionários limitados.');
  };
  const data = copy(value, 0);
  if (!validPayload(data)) throw new HostError('O valor compartilhado excede o limite permitido.');
  return data;
}

function python(value: Payload | undefined): Value {
  if (value === undefined || value === null || typeof value !== 'object') return value ?? null;
  if (value.kind === 'float') return new PyFloat(value.value);
  if (value.kind === 'tuple') return new PyTuple(value.items.map(python));
  if (value.kind === 'list') return new PyList(value.items.map(python));
  const result = new PyDict();
  for (const [key, item] of value.items as [string, Payload][])
    result.map.set(hashKey(key)!, [key, python(item)]);
  return result;
}

export function guildCall(
  world: World,
  name: string,
  args: Value[],
  resource: (v: Value) => ResourceId,
): HostReply | undefined {
  const g = world.guildServices;
  const actor = world.adventurerId;
  const tick = world.state.tick;
  const result = (value: Value, ticks = 1): HostReply => ({ value, ticks });
  const integer = (n: Value | undefined, min: number, max = Number.MAX_SAFE_INTEGER): number => {
    if (typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max) return n;
    throw new HostError(`${name}() espera um inteiro entre ${min} e ${max}.`);
  };
  const key = (s: Value | undefined): string => {
    if (typeof s === 'string' && s.length > 0 && s.length <= 48) return s;
    throw new HostError(`${name}() espera um nome de 1 a 48 caracteres.`);
  };
  const read = () => {
    const message = g.receive(actor);
    return message ? new PyTuple([message.from, python(message.value)]) : null;
  };
  switch (name) {
    case 'get_available_resource': {
      const id = resource(args[0]!);
      return result(world.stock(id) - g.reserved(id));
    }
    case 'get_reserved_resource':
      return result(g.reserved(resource(args[0]!)));
    case 'reserve_resource':
      return result(
        g.reserve(resource(args[0]!), integer(args[1], 1), integer(args[2] ?? 1_000, 1, GUILD_LIMITS.wait)),
        3,
      );
    case 'release_reservation':
      return result(g.release(integer(args[0], 1)), 2);
    case 'get_reservation_state':
      return result(g.reservation(integer(args[0], 1))?.state ?? null);
    case 'send_message':
      return result(g.send([integer(args[0], 1, 32)], payload(args[1]!)), 3);
    case 'broadcast_message': {
      const to = [1, ...(world.state.guild?.members.map((member) => member.id) ?? [])].filter(
        (id) => id !== actor,
      );
      return result(g.send(to, payload(args[0]!)), 2 + to.length);
    }
    case 'receive_message':
      return result(read(), 2);
    case 'has_message':
      return result(g.hasMessage(actor));
    case 'wait_message': {
      const timeout = integer(args[0], 0, GUILD_LIMITS.wait);
      const ready = () => g.hasMessage(actor);
      if (ready() || timeout === 0 || !g.state) return result(read(), 2);
      return { value: null, ticks: 1, wait: { kind: 'message', until: tick + timeout, ready, finish: read } };
    }
    case 'shared_get':
      return result(python(g.read(key(args[0]))));
    case 'shared_set':
      return result(g.write(key(args[0]), payload(args[1]!)), 2);
    case 'atomic_add':
      return result(g.add(key(args[0]), integer(args[1], -Number.MAX_SAFE_INTEGER)), 2);
    case 'compare_and_set': {
      const name = key(args[0]);
      const expected = payload(args[1]!);
      const replacement = payload(args[2]!);
      return result(eq(python(g.read(name)), python(expected)) && g.write(name, replacement), 2);
    }
    case 'acquire_lock':
    case 'acquire_semaphore': {
      const limit = name === 'acquire_semaphore' ? integer(args[2] ?? 2, 1, 8) : 1;
      const timeout = integer(args[1], 0, GUILD_LIMITS.wait);
      const label = key(args[0]);
      const entry = g.queueLock(`${name === 'acquire_lock' ? 'L' : 'S'}:${label}`, limit, timeout);
      if (!entry) return result(false, 2);
      if (entry.ready() || !timeout) return result(entry.finish(), 2);
      return {
        value: null,
        ticks: 1,
        wait: { kind: 'lock', label, until: tick + timeout, ready: entry.ready, finish: entry.finish },
      };
    }
    case 'release_lock':
    case 'release_semaphore':
      return result(g.unlock(`${name === 'release_lock' ? 'L' : 'S'}:${key(args[0])}`), 2);
    case 'enqueue_task':
      return result(g.enqueue(key(args[0]), payload(args[1]!)), 3);
    case 'claim_task': {
      const task = g.claim(key(args[0]));
      return result(task ? new PyTuple([task.id, python(task.value), task.attempts]) : null, 3);
    }
    case 'complete_task':
    case 'fail_task':
      return result(g.resolveTask(integer(args[0], 1), name === 'complete_task'), 3);
    case 'reserve_tile':
    case 'release_tile': {
      const { w, h, dun, enc, training } = world.state;
      if (dun.active || enc?.active || training.active) return result(false);
      const x = integer(args[0], 0, w - 1);
      const y = integer(args[1], 0, h - 1);
      return name === 'reserve_tile'
        ? result(g.reserveTile(x, y, integer(args[2], 1, GUILD_LIMITS.wait)), 3)
        : result(g.releaseTile(x, y), 2);
    }
    case 'join_ally_encounter': {
      const { ok, ticks } = world.joinPrimaryEncounter(integer(args[0], 1, 32));
      return result(ok, ticks);
    }
    case 'get_allies':
      return result(new PyList(world.encounterParty().filter((id) => id !== actor)));
    case 'get_ally_health':
      return result(world.encounterAlly(integer(args[0], 1, 32))?.hp ?? null);
    case 'get_ally_position': {
      const ally = world.encounterAlly(integer(args[0], 1, 32));
      return result(ally ? new PyTuple([ally.x, ally.y]) : null);
    }
    case 'heal_ally': {
      const { ok, ticks } = world.healAlly(integer(args[0], 1, 32));
      return result(ok, ticks);
    }
  }
  return undefined;
}
