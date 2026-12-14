import { NAMESPACES, type World } from '@dungeon/engine';
import { HostError, type JavaScriptHost } from '@dungeon/scripting';
import { boundary, python } from './gameplayApi';
import { createHost, GAMEPLAY_OPERATIONS } from './hostApi';

const names = new Map(GAMEPLAY_OPERATIONS.map((item) => [item.python, item.id]));
const commandOnly = new Set(['attack', 'collect', 'move', 'wait', 'set_energy_mode', 'set_energy_reserve']);

export function javaScriptHost(
  host: ReturnType<typeof createHost>,
  world: World,
  labFunctions: ReadonlySet<string>,
): JavaScriptHost {
  return {
    costs: host.costs,
    recursion: host.recursion,
    feature: (feature) => feature === 'print' && world.has('print_tech'),
    namespace: (name) => Object.hasOwn(NAMESPACES, name),
    isCallable: host.isCallable,
    constant(name) {
      const value = host.constant(name);
      return value === undefined ? undefined : boundary(value);
    },
    attr(namespace, name) {
      const value = host.attr(namespace, name);
      return value === undefined ? undefined : boundary(value);
    },
    print: host.print,
    call(name, args) {
      const operation = names.get(name);
      if (operation) {
        const result = host.invoke(operation, args);
        return commandOnly.has(name) && result.value === null ? { ...result, value: undefined } : result;
      }
      if (labFunctions.has(name)) {
        const reply = host.call(
          name,
          args.map((value) => python(value ?? null)),
        );
        return { value: boundary(reply.value), ticks: reply.ticks };
      }
      throw new HostError(`A função ${name}() não existe no jogo.`);
    },
  };
}
