import { ChallengeError, type CallMeta, type Plain, type World } from '@dungeon/engine';
import { HostError, PyEnum, PyFloat, PyList, PyTuple, type HostReply, type Value } from '@dungeon/scripting';

/* Ponte Python ↔ desafios: converte valores, traduz erros e nada mais. As regras ficam no motor. */

function toPlain(v: Value): Plain {
  if (v instanceof PyEnum) return v.name;
  if (v instanceof PyFloat) return v.v;
  if (v instanceof PyTuple) return { t: v.items.map(toPlain) };
  if (v instanceof PyList) return v.items.map(toPlain);
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' || v === null) return v;
  throw new HostError('Os desafios aceitam números, textos, booleanos, listas, tuplas e constantes.');
}
function toValue(p: Plain): Value {
  if (Array.isArray(p)) return new PyList(p.map(toValue));
  if (p !== null && typeof p === 'object')
    return 't' in p ? new PyTuple(p.t.map(toValue)) : new PyEnum(p.e[0], p.e[1]);
  return p;
}

export function challengeCall(
  world: World,
  name: string,
  args: Value[],
  meta: CallMeta,
): HostReply | undefined {
  try {
    const r = world.chal.call(name, args.map(toPlain), meta);
    return r && { value: toValue(r.value), ticks: Math.max(1, r.ticks) };
  } catch (e) {
    if (e instanceof ChallengeError) throw new HostError(e.message);
    throw e;
  }
}

/** Selo do Silêncio: ticks extras de uma mensagem (ou erro pedagógico). */
export function silenceCost(world: World): number {
  try {
    return world.chal.messageCost();
  } catch (e) {
    if (e instanceof ChallengeError) throw new HostError(e.message);
    throw e;
  }
}
