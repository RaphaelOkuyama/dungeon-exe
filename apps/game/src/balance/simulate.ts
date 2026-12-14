import { CONFIG, OBJECTIVES, TECHS, arenaSize, blockReason, techById } from '@dungeon/engine';
import { Session } from '../runtime/session';

/** Simulação de economia: quatro estratégias reais de jogador, rodando o interpretador de verdade (nada é estimado por fórmula). */
export type StrategyId = 'A' | 'B' | 'C' | 'D';

export interface StrategyDef {
  id: StrategyId;
  name: string;
  /** Ordem de compra (só compra o que está disponível e pago). */
  buys: string[];
  code: (techs: string[]) => string;
}

const has = (t: string[], id: string) => t.includes(id);
const common = ['collect', 'while'];
const patrolBuys = [
  ...common,
  'enemy_sense',
  'if',
  'movement',
  'arena2',
  'for_range',
  'arena3',
  'swift1',
  'arena4',
  'swift2',
  'arena5',
  'arena8',
];

function patrolCode(techs: string[]): string {
  const n = arenaSize(techs);
  const step = 'if enemy_nearby():\n    attack()\nif can_collect():\n    collect()';
  const ind = (s: string, k: number) =>
    s
      .split('\n')
      .map((l) => ' '.repeat(k) + l)
      .join('\n');
  if (!has(techs, 'if')) return 'while True:\n    attack()\n    collect()';
  if (!has(techs, 'movement') || n === 1)
    return `while True:\n${ind(step, 4)}${has(techs, 'movement') ? '\n    move(East)' : ''}`;
  if (!has(techs, 'for_range')) return `while True:\n${ind(step, 4)}\n    move(East)\n    move(North)`;
  return `while True:\n    for y in range(${n}):\n        for x in range(${n}):\n${ind(step, 12)}\n            move(East)\n        move(North)`;
}

function modularCode(techs: string[]): string {
  if (!has(techs, 'functions') || !has(techs, 'for_range') || arenaSize(techs) === 1)
    return patrolCode(techs);
  const n = arenaSize(techs);
  return [
    'def work():',
    '    if enemy_nearby():',
    '        attack()',
    '    if can_collect():',
    '        collect()',
    '',
    'def row():',
    `    for x in range(${n}):`,
    '        work()',
    '        move(East)',
    '',
    'while True:',
    `    for y in range(${n}):`,
    '        row()',
    '        move(North)',
  ].join('\n');
}

export const STRATEGIES: StrategyDef[] = [
  {
    id: 'A',
    name: 'Parado na origem',
    buys: [...common, 'swift1', 'swift2'],
    code: (t) =>
      has(t, 'while')
        ? 'while True:\n    attack()\n    collect()'
        : has(t, 'collect')
          ? 'attack()\ncollect()'
          : 'attack()',
  },
  {
    id: 'B',
    name: 'Condicional com sensores',
    buys: [...common, 'enemy_sense', 'if', 'swift1', 'swift2'],
    code: (t) =>
      has(t, 'if')
        ? 'while True:\n    if enemy_nearby():\n        attack()\n    if can_collect():\n        collect()'
        : has(t, 'while')
          ? 'while True:\n    attack()\n    collect()'
          : has(t, 'collect')
            ? 'attack()\ncollect()'
            : 'attack()',
  },
  {
    id: 'C',
    name: 'Patrulha',
    buys: patrolBuys,
    code: (t) => (has(t, 'while') ? patrolCode(t) : has(t, 'collect') ? 'attack()\ncollect()' : 'attack()'),
  },
  {
    id: 'D',
    name: 'Patrulha modular',
    buys: [
      ...common,
      'enemy_sense',
      'if',
      'movement',
      'arena2',
      'for_range',
      'variables',
      'functions',
      'arena3',
      'swift1',
      'arena4',
      'swift2',
      'arena5',
      'arena8',
    ],
    code: (t) => (has(t, 'while') ? modularCode(t) : has(t, 'collect') ? 'attack()\ncollect()' : 'attack()'),
  },
];

export interface SimResult {
  id: StrategyId;
  name: string;
  minutes: number;
  coinsPerMin: number;
  resourcesPerMin: number;
  ticks: number;
  moves: number;
  validAttacks: number;
  invalidAttacks: number;
  validCollects: number;
  idleTicks: number;
  idlePct: number;
  level: number;
  arena: number;
  errors: string[];
  /** tick em que cada conhecimento foi adquirido */
  unlockTick: Record<string, number>;
}

/** Roda uma estratégia por `minutes` minutos simulados (1 min = 6000 ticks). */
export function simulate(def: StrategyDef, minutes: number, seed = 1): SimResult {
  const s = new Session(undefined, seed);
  const total = minutes * 60 * CONFIG.ticksPerSecond;
  const unlockTick: Record<string, number> = {};
  const errors: string[] = [];
  const sum = { moves: 0, validAttacks: 0, invalidAttacks: 0, validCollects: 0, idleTicks: 0 };
  let spentCoins = 0;
  let spentJelly = 0;
  const bank = () => {
    sum.moves += s.stats.moves;
    sum.validAttacks += s.stats.validAttacks;
    sum.invalidAttacks += s.stats.invalidAttacks;
    sum.validCollects += s.stats.validCollects;
    sum.idleTicks += s.stats.idleTicks;
  };
  const restart = () => {
    bank();
    s.stats = { ...s.stats, moves: 0, validAttacks: 0, invalidAttacks: 0, validCollects: 0, idleTicks: 0 };
    s.stop();
    s.runCode(def.code(s.world.state.techs));
    if (s.runState === 'ERROR') errors.push(`${s.diagnostics[0]?.message ?? '?'}`);
  };
  s.runCode('attack()');
  const w = s.world;
  let started = false;
  while (w.state.tick < total) {
    s.advance(100);
    if (s.runState === 'COMPLETED' && !started) {
      started = true;
      restart();
      continue;
    }
    if (s.runState === 'ERROR') {
      errors.push(s.diagnostics[0]?.message ?? 'erro');
      break;
    }
    if (!started) continue;
    if (s.runState === 'COMPLETED' || s.runState === 'IDLE') restart(); // sem while o jogador reexecuta à mão
    for (const id of def.buys) {
      if (w.state.techs.includes(id)) continue;
      const t = techById(id)!;
      if (blockReason(w.state.techs, w.state.level, w.state.coins, w.state.jelly, id) !== null) break; // respeita a ordem
      spentCoins += t.cost.coins;
      spentJelly += t.cost.jelly ?? 0;
      s.buy(id);
      unlockTick[id] = w.state.tick;
      restart();
      break;
    }
  }
  s.snapshot();
  bank(); // última rodada
  const rewards = w.state.objectives.reduce(
    (a, id) => a + (OBJECTIVES.find((o) => o.id === id)?.reward ?? 0),
    0,
  );
  const coins = w.state.coins + spentCoins - rewards;
  const jelly = w.state.jelly + spentJelly;
  const mins = w.state.tick / (60 * CONFIG.ticksPerSecond);
  return {
    id: def.id,
    name: def.name,
    minutes: +mins.toFixed(1),
    coinsPerMin: +(coins / mins).toFixed(1),
    resourcesPerMin: +((coins + jelly) / mins).toFixed(1),
    ticks: w.state.tick,
    ...sum,
    idlePct: +((sum.idleTicks / w.state.tick) * 100).toFixed(1),
    level: w.state.level,
    arena: w.state.w,
    errors,
    unlockTick,
  };
}

export const KEY_UNLOCKS = TECHS.filter((t) =>
  [
    'collect',
    'while',
    'enemy_sense',
    'if',
    'movement',
    'arena2',
    'for_range',
    'arena3',
    'functions',
    'arena4',
    'arena5',
    'arena8',
  ].includes(t.id),
).map((t) => t.id);
