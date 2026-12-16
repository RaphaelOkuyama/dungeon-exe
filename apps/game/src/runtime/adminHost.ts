import { FIRST_ADVENTURER, techById, type World } from '@dungeon/engine';
import { HostError, PyList, type HostReply, type Value } from '@dungeon/scripting';

/** Automação administrativa (impl. 13): os mesmos comandos da interface, chamados pelo script do líder. */
export const ADMIN_ARITIES: [string, [number, number]][] = [
  ['has_tech', [1, 1]],
  ['can_learn_tech', [1, 1]],
  ['learn_tech', [1, 1]],
  ['recruit_adventurer', [1, 1]],
  ['get_registered_scripts', [0, 0]],
  ['run_registered', [2, 2]],
  ['get_script_state', [1, 1]],
  ['stop_adventurer', [1, 1]],
  ['spawn_agent', [1, 1]],
  ['wait_for', [1, 1]],
  ['has_finished', [1, 1]],
  ['agent_count', [0, 0]],
  ['max_agents', [0, 0]],
];
export const ADMIN_SET: ReadonlySet<string> = new Set(ADMIN_ARITIES.map(([name]) => name));
/** Intervalo mínimo entre partidas do mesmo aventureiro: reinício nunca é de graça. */
export const RESTART_GAP = 100;

export type AdminOrigin = 'script' | 'manifest' | 'interface';
export interface AdminEntry {
  tick: number;
  origin: AdminOrigin;
  actor: number;
  action: string;
  target: string;
  ok: boolean;
}

/** Implementado pela GuildSession. Cada operação passa pelas regras normais (custos, techs, capacidade). */
export interface AdminHost {
  canLearn(id: string): boolean;
  learn(id: string, origin: AdminOrigin): boolean;
  adminRecruit(name: string, origin: AdminOrigin): boolean;
  scripts(): string[];
  runRegistered(actor: number, script: string, origin: AdminOrigin): boolean;
  scriptState(actor: number): string | null;
  stopAdventurer(actor: number, origin: AdminOrigin): boolean;
  spawnAgent(script: string, origin: AdminOrigin): number;
  agentCount(): number;
  maxAgents(): number;
}

/** Sessão sem guilda (testes, Grimório): só o estudo funciona; não há quem recrutar ou coordenar. */
const solo = (world: World): AdminHost => ({
  canLearn: (id) => !world.state.techs.includes(id) && !world.buyBlock(id),
  learn: (id) => world.buy(id).ok,
  adminRecruit: () => false,
  scripts: () => [],
  runRegistered: () => false,
  scriptState: () => null,
  stopAdventurer: () => false,
  spawnAgent: () => 0,
  agentCount: () => 1,
  maxAgents: () => 1,
});

export function adminCall(host: AdminHost | null, world: World, name: string, args: Value[]): HostReply {
  const admin = host ?? solo(world);
  const text = (v: Value | undefined, max: number) => {
    if (typeof v === 'string' && v.trim().length > 0 && v.length <= max) return v.trim();
    throw new HostError(`${name}() espera um texto de 1 a ${max} caracteres.`);
  };
  const member = (v: Value | undefined) => {
    if (typeof v === 'number' && Number.isInteger(v) && v >= 2 && v <= 32) return v;
    throw new HostError(`${name}() espera o ID de outro aventureiro (2 a 32).`);
  };
  const leader = () => {
    if (world.adventurerId !== FIRST_ADVENTURER)
      throw new HostError(`${name}() é uma ação administrativa: só o líder (ID 1) a executa.`);
  };
  const tech = (v: Value | undefined) => {
    const id = text(v, 40);
    if (!techById(id)) throw new HostError(`Conhecimento desconhecido: "${id}".`);
    return id;
  };
  switch (name) {
    case 'has_tech':
      return { value: world.state.techs.includes(tech(args[0])), ticks: 1 };
    case 'can_learn_tech':
      return { value: admin.canLearn(tech(args[0])), ticks: 1 };
    case 'learn_tech':
      leader();
      return { value: admin.learn(tech(args[0]), 'script'), ticks: 10 };
    case 'recruit_adventurer':
      leader();
      return { value: admin.adminRecruit(text(args[0], 60), 'script'), ticks: 50 };
    case 'get_registered_scripts':
      return { value: new PyList(admin.scripts()), ticks: 1 };
    case 'run_registered':
      leader();
      return { value: admin.runRegistered(member(args[0]), text(args[1], 36), 'script'), ticks: 10 };
    case 'get_script_state': {
      const id = args[0];
      if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > 32)
        throw new HostError(`${name}() espera um ID de 1 a 32.`);
      return { value: admin.scriptState(id), ticks: 1 };
    }
    case 'stop_adventurer':
      leader();
      return { value: admin.stopAdventurer(member(args[0]), 'script'), ticks: 5 };
    case 'spawn_agent':
      leader();
      return { value: admin.spawnAgent(text(args[0], 60), 'script'), ticks: 10 };
    case 'wait_for': {
      const st = admin.scriptState(member(args[0]));
      return { value: st !== 'RUNNING', ticks: 10 };
    }
    case 'has_finished': {
      const st = admin.scriptState(member(args[0]));
      return { value: st !== 'RUNNING', ticks: 1 };
    }
    case 'agent_count':
      return { value: admin.agentCount(), ticks: 1 };
    case 'max_agents':
      return { value: admin.maxAgents(), ticks: 1 };
  }
  throw new HostError(`${name}() desconhecida.`);
}
