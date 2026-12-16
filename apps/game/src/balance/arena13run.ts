import { newGuildServices, type GameEvent } from '@dungeon/engine';
import { GuildSession } from '../runtime/guildSession';
import { KIT } from './enc06';
import { Session } from '../runtime/session';
import { combatWorld } from '../endgame/fixtures';
import { allyProgram, combatProgram, type Combat13 } from './arena13';
import { javaEndgameAlly, javaEndgameProgram } from './javaBosses';
import { jsEndgameAlly, jsEndgameProgram } from './javascriptBosses';
import { csharpEndgameAlly, csharpEndgameProgram } from './csharpStrategies';
import { goEndgameAlly, goEndgameProgram } from './goStrategies';
import { cEndgameAlly, cEndgameProgram } from './cStrategies';
import { cppEndgameAlly, cppEndgameProgram } from './cppStrategies';
import { rustEndgameAlly, rustEndgameProgram } from './rustStrategies';

/** JavaScript e Java só portam a família H (magia por resistência); as demais seguem só em Python. */
const LANGUAGES = {
  python: { program: combatProgram, ally: allyProgram },
  javascript: { program: (_: Combat13, open: string) => jsEndgameProgram(open), ally: () => jsEndgameAlly() },
  java: { program: (_: Combat13, open: string) => javaEndgameProgram(open), ally: () => javaEndgameAlly() },
  csharp: { program: (_: Combat13, open: string) => csharpEndgameProgram(open), ally: csharpEndgameAlly },
  go: { program: (_: Combat13, open: string) => goEndgameProgram(open), ally: goEndgameAlly },
  c: { program: (_: Combat13, open: string) => cEndgameProgram(open), ally: cEndgameAlly },
  cpp: { program: (_: Combat13, open: string) => cppEndgameProgram(open), ally: cppEndgameAlly },
  rust: { program: (_: Combat13, open: string) => rustEndgameProgram(open), ally: rustEndgameAlly },
};
const LANGUAGE = (process.env['ARENA13_LANGUAGE'] ?? 'python') as keyof typeof LANGUAGES;
const { program, ally } = LANGUAGES[LANGUAGE];

/**
 * Arena Mestre e Boss Rush (13, incremento C). Mesmo cenário da linha de base genérica (`endgame.combat.test.ts`):
 * kit raro +2/+3 da 06, 4 poções de vida superiores, 4 de mana superiores e 2 antídotos, nível 10 na Arena e 14 no
 * Rush. O orçamento de suprimentos por sequência é o do motor (clássica 9, resistência 5, mestre 3).
 *
 * ARENA13=H,PD,MA,HY ARENA13_MODES=arcane_arena:master,boss_rush:endurance ARENA13_SEEDS=1,..,10
 */
export type CombatRun = {
  strategy: Combat13;
  mode: string;
  difficulty: string;
  seed: number;
  level: number;
  result: string;
  cleared: number;
  ticks: number;
  supplies: number;
  stages: { id: string; result: string; ticks: number; taken: number; hpEnd: number; manaEnd: number }[];
  damageBy: Record<string, number>;
  casts: Record<string, number>;
  items: Record<string, number>;
  telegraphs: number;
  hitByTelegraph: number;
  failedAttacks: number;
  party?: number;
  diag?: string;
};

export function runCombat(
  strategy: Combat13,
  mode: string,
  difficulty: string,
  seed: number,
  level = mode === 'boss_rush' ? 14 : 10,
): CombatRun {
  const world = combatWorld(seed, level);
  const s = new Session(world.state, 1, LANGUAGE);
  const w = s.world.state;
  const t0 = w.tick;
  const run: CombatRun = {
    strategy,
    mode,
    difficulty,
    seed,
    level,
    result: 'none',
    cleared: 0,
    ticks: 0,
    supplies: 0,
    stages: [],
    damageBy: {},
    casts: {},
    items: {},
    telegraphs: 0,
    hitByTelegraph: 0,
    failedAttacks: 0,
  };
  let taken = 0;
  let started = t0;
  let lastTelegraph = -1;
  const take = (events: GameEvent[]) => {
    for (const e of events) {
      if (e.type === 'HERO_HIT') {
        run.damageBy[e.enemy] = (run.damageBy[e.enemy] ?? 0) + e.damage;
        taken += e.damage;
        if (lastTelegraph >= 0 && e.tick - lastTelegraph <= 5) run.hitByTelegraph++;
      } else if (e.type === 'SKILL_CAST') run.casts[e.skill] = (run.casts[e.skill] ?? 0) + 1;
      else if (e.type === 'ITEM_USED') run.items[e.item] = (run.items[e.item] ?? 0) + 1;
      else if (e.type === 'TELEGRAPH_RESOLVED') {
        run.telegraphs++;
        lastTelegraph = e.tick;
      } else if (e.type === 'ATTACK_FAILED') run.failedAttacks++;
      else if (e.type === 'ENC_STARTED') {
        started = e.tick;
        taken = 0;
      } else if (e.type === 'ENC_ENDED')
        run.stages.push({
          id: e.id,
          result: e.result,
          ticks: e.tick - started,
          taken,
          hpEnd: w.hero.hp,
          manaEnd: w.hero.mana,
        });
    }
  };
  const open = `enter_${mode}("${difficulty}")`;
  s.runCode(program(strategy, open));
  for (let t = 0; t < 400_000 && s.runState === 'RUNNING'; t += 50) {
    s.advance(50);
    take(s.snapshot().events);
  }
  const snap = s.snapshot();
  take(snap.events);
  const last = w.endgame?.history[0];
  run.result = last?.result ?? 'none';
  run.cleared = last?.cleared ?? 0;
  run.supplies = last?.supplies ?? 0;
  run.ticks = w.tick - t0;
  if (snap.diagnostics[0]) run.diag = snap.diagnostics[0].message;
  return run;
}

/**
 * Mesmo cenário com equipe: o líder roda a família escolhida e `size - 1` aliados do mesmo nível, kit e mochila
 * entram em cada etapa. O orçamento de suprimentos da tentativa continua o do motor.
 */
export function runParty(strategy: Combat13, mode: string, difficulty: string, seed: number, size: number) {
  const level = mode === 'boss_rush' ? 14 : 10;
  const state = combatWorld(seed, level).state;
  state.guild = {
    name: 'Companhia',
    primaryName: 'A',
    primaryRole: '',
    primaryBusyUntil: 0,
    members: [],
    services: newGuildServices(),
  };
  const g = new GuildSession(state, 'Aventureiro', LANGUAGE);
  const w = g.world;
  for (let id = 2; id <= size; id++) {
    w.addAdventurer(id, `Aliado ${id}`);
    g.register(id);
    w.asAdventurer(id, () => {
      w.state.level = level;
      for (const piece of KIT) {
        const [def, lv] = piece.split(':');
        const uid = w.grantItem(def!);
        w.item(uid)!.level = Number(lv);
        w.equip(uid);
      }
      w.state.hero.hp = w.stat('maxHealth');
      w.state.hero.mana = w.stat('maxMana');
      w.state.bag = { greater_health: 4, greater_mana: 4, antidote: 2 };
    });
  }
  const t0 = w.state.tick;
  const open = `enter_${mode}("${difficulty}")`;
  g.run(1, program(strategy, open));
  for (let id = 2; id <= size; id++) g.run(id, ally(strategy));
  for (let t = 0; t < 400_000 && !w.state.endgame?.history.length; t += 500) g.advance(500);
  const last = w.state.endgame?.history[0];
  const events = g.snapshot().events;
  return {
    strategy,
    mode,
    difficulty,
    seed,
    level,
    party: size,
    result: last?.result ?? 'none',
    cleared: last?.cleared ?? 0,
    supplies: last?.supplies ?? 0,
    participants: last?.participants ?? [],
    ticks: w.state.tick - t0,
    joins: events.filter((e) => e.type === 'GUILD_JOINED_ENCOUNTER').length,
    open: w.state.endgame?.active ? `${w.state.endgame.active.status}:${w.state.endgame.active.stage}` : null,
    ends: events
      .filter((e) => e.type === 'ENC_ENDED')
      .map((e) => (e.type === 'ENC_ENDED' ? `${e.id}:${e.result}` : '')),
    states: [1, 2, 3, 4].slice(0, size).map((id) => g.execution(id)?.runState),
    diag: [1, 2, 3, 4].slice(0, size).flatMap(
      (id) =>
        g
          .execution(id)
          ?.snapshot()
          .diagnostics.map((d) => `${id}: ${d.message}`) ?? [],
    )[0],
  };
}
