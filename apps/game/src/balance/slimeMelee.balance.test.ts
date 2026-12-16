import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { GameEvent } from '@dungeon/engine';
import { tacticalBoss } from './bossFinal';
import { fightCSharp } from './csharpStrategies';
import { fightCpp } from './cppStrategies';
import { encounterSession, KIT, runEncounter } from './enc06';
import { javaTacticalBoss } from './javaBosses';
import { JS_SLIME_MELEE, jsTacticalBoss } from './javascriptBosses';

const opts = {
  level: 8,
  gear: KIT,
  bag: { greater_health: 3, antidote: 2, greater_mana: 2 },
  maxTicks: 30_000,
};
const scripts = {
  python: tacticalBoss('SlimeKing', 'melee'),
  javascript: jsTacticalBoss('SlimeKing', 'melee'),
  candidate: JS_SLIME_MELEE,
  java: javaTacticalBoss('SlimeKing', 'melee'),
  csharp: fightCSharp('SlimeKing', false, false),
  cpp: fightCpp('SlimeKing', false, false),
};
const languageOf = (entry: keyof typeof scripts) => (entry === 'candidate' ? 'javascript' : entry);

function trace(seed: number, entry: keyof typeof scripts) {
  const s = encounterSession('slime_king', {
    ...opts,
    seed,
    language: languageOf(entry),
  });
  const events: GameEvent[] = [];
  const actions: object[] = [];
  const w = s.world.state;
  s.measureAll = true;
  s.onLabCall = (name, args, reply) => {
    if (
      [
        'get_incoming_attacks',
        'get_attack_cells',
        'get_attack_impact_tick',
        'move',
        'dodge',
        'cast',
        'attack',
      ].includes(name)
    ) {
      actions.push({
        tick: w.tick,
        name,
        args,
        reply: reply.value,
        ticks: reply.ticks,
        instructions: s.stepCount,
        compute: s.executionMetrics.computeTicks,
        cooldowns: { ...w.skills.cd },
      });
    }
  };
  const start = performance.now();
  s.runCode(scripts[entry]);
  while (s.runState === 'RUNNING' && w.tick < opts.maxTicks) {
    s.advance(40);
    events.push(
      ...s
        .snapshot()
        .events.filter((event) =>
          [
            'TELEGRAPH',
            'TELEGRAPH_RESOLVED',
            'HERO_MOVED',
            'HERO_STRIKE',
            'HERO_HIT',
            'HERO_DEFEATED',
            'ENCOUNTER_END',
          ].includes(event.type),
        ),
    );
  }
  return { entry, seed, ms: performance.now() - start, meter: s.executionMetrics, events, actions };
}

it.runIf(!!process.env['SLIME_MELEE'])(
  'compara corpo a corpo com relógio simulado e tempo real',
  () => {
    const dev = Array.from({ length: 10 }, (_, i) => 41 + i);
    const evaluation = Array.from({ length: 10 }, (_, i) => 201 + i);
    const rows = ([...Object.keys(scripts)] as (keyof typeof scripts)[]).map((entry) => {
      const results = [...dev, ...evaluation].map((seed) => ({
        seed,
        ...runEncounter('slime_king', scripts[entry], {
          ...opts,
          seed,
          language: languageOf(entry),
        }),
      }));
      expect(results.flatMap((result) => (result.error ? [result.error] : []))).toEqual([]);
      return { entry, results };
    });
    const traces = (Object.keys(scripts) as (keyof typeof scripts)[]).map((entry) => trace(dev[0]!, entry));
    if (process.env['SLIME_MELEE_OUT'])
      writeFileSync(
        process.env['SLIME_MELEE_OUT'],
        JSON.stringify({ dev, evaluation, rows, traces }, null, 1) + '\n',
      );
    console.log(
      rows.map(({ entry, results }) => ({
        entry,
        wins: results.filter((r) => r.result === 'VICTORY').length,
      })),
    );
  },
  120_000,
);
