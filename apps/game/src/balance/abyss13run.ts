import { closureOf, type GameEvent, type WorldState } from '@dungeon/engine';
import type { AvailableLanguage } from '@dungeon/scripting';
import { Session } from '../runtime/session';
import { ABYSS_TECHS, JOURNEY_TECHS, portalWorld } from '../endgame/fixtures';
import journey09 from '../../../../docs/benchmarks/journey-09-world.json';
import { abyssProgram, type AbyssStrategy } from './abyss13';
import { abyssJavaScript } from './javascriptStrategies';
import { abyssJava } from './javaStrategies';
import { abyssCSharp } from './csharpStrategies';
import { abyssGo } from './goStrategies';
import { abyssC } from './cStrategies';
import { abyssCpp } from './cppStrategies';
import { abyssRust } from './rustStrategies';

/**
 * Comparação justa das estratégias A–E do Abismo: mesmo herói (campanha legítima da 09, nível 39), mesmo equipamento,
 * mesmos recursos de partida, mesmas seeds, mesmos conhecimentos e mesmos limites. Cada derrota é instrumentada a partir
 * dos eventos autoritativos (dano por origem, poções, andar, modificadores).
 *
 * ABYSS13=A,B,C,D,E ABYSS13_SEEDS=1,2,...  ABYSS13_OUT=docs/benchmarks/abyss-strategies-13.jsonl
 */
export type AbyssRun = {
  config: string;
  strategy: AbyssStrategy;
  seed: number;
  difficulty: string;
  result: string;
  outcome: 'target' | 'conservative' | 'defeat' | 'abandon';
  cleared: number;
  stage: number;
  coins: number;
  ticks: number;
  instructions: number;
  hpBeforeReset: number | null;
  hpStart: number;
  hpEnd: number;
  damage: Record<string, number>;
  items: Record<string, number>;
  mods: string[][];
  deathFloor: number | null;
  deathCause: string | null;
  diag?: string;
  stuck?: string;
  open?: number;
};

const source = (enemy: string) =>
  enemy.startsWith('Armadilha') ? 'trap' : enemy === 'Veneno' ? 'poison' : enemy === 'Lava' ? 'lava' : enemy;

export function runAbyss(
  strategy: AbyssStrategy,
  seed: number,
  difficulty: string,
  floors: number,
  config = 'v2',
  language: AvailableLanguage = 'python',
): AbyssRun {
  const world = portalWorld(
    seed,
    (config === 'v1' ? JOURNEY_TECHS : ABYSS_TECHS).flatMap((t) => closureOf(t)),
    journey09 as unknown as WorldState,
  );
  const s = new Session(world.state, 1, language);
  const w = s.world.state;
  const hpStart = w.hero.hp;
  const t0 = w.tick;
  const damage: Record<string, number> = {};
  const items: Record<string, number> = {};
  let deathCause: string | null = null;
  let lastSite: WorldState['dun']['sites'][string] | undefined;
  s.onLabCall = (api) => {
    if (api === 'get_position' || api === 'get_world_type') lastSite = w.dun.sites['abyss'] ?? lastSite;
  };
  const take = (events: GameEvent[]) => {
    for (const e of events) {
      if (e.type === 'HERO_HIT') {
        const k = source(e.enemy);
        damage[k] = (damage[k] ?? 0) + e.damage;
      } else if (e.type === 'ITEM_USED') items[e.item] = (items[e.item] ?? 0) + 1;
      else if (e.type === 'HERO_DEFEATED' && deathCause === null) {
        deathCause = source(e.enemy);
      }
    }
  };
  s.runCode(
    language === 'javascript'
      ? abyssJavaScript(difficulty, floors)
      : language === 'java'
        ? abyssJava(difficulty, floors)
        : language === 'csharp'
          ? abyssCSharp(difficulty, floors)
          : language === 'go'
            ? abyssGo(difficulty, floors)
            : language === 'c'
              ? abyssC(difficulty, floors)
              : language === 'cpp'
                ? abyssCpp(difficulty, floors)
                : language === 'rust'
                  ? abyssRust(difficulty, floors)
                  : abyssProgram(strategy, difficulty, floors),
  );
  for (let i = 0; i < 400 && s.runState === 'RUNNING'; i++) {
    s.advance(20_000);
    take(s.snapshot().events);
  }
  const snap = s.snapshot();
  take(snap.events);
  const last = snap.world.endgame?.history[0];
  const open = snap.world.endgame?.active;
  // Andar não resolvido: registra o tipo e os mecanismos presentes (motivo do abandono).
  const site = w.dun.sites['abyss'] ?? lastSite;
  const stuck =
    last?.result === 'abandoned' || open
      ? `${site?.kind ?? '?'}:${[...new Set((site?.objs ?? []).map((o) => o.kind))].sort().join('+')}`
      : undefined;
  const result = last?.result ?? 'none';
  const cleared = last?.cleared ?? 0;
  const outcome =
    result === 'extracted'
      ? cleared >= floors
        ? 'target'
        : 'conservative'
      : result === 'defeat'
        ? 'defeat'
        : 'abandon';
  const run: AbyssRun = {
    config,
    strategy,
    seed,
    difficulty,
    result,
    outcome,
    cleared,
    stage: last?.stage ?? 0,
    coins: last?.coins ?? 0,
    ticks: w.tick - t0,
    instructions: s.stepCount,
    hpBeforeReset: result === 'defeat' ? 0 : null,
    hpStart,
    hpEnd: w.hero.hp,
    damage,
    items,
    mods: (snap.world.endgame?.history ?? []).map((h) => h.modifiers ?? []),
    deathFloor: result === 'defeat' ? (last?.stage ?? null) : null,
    deathCause,
  };
  if (snap.diagnostics[0]) run.diag = `${snap.diagnostics[0].message} (linha ${snap.diagnostics[0].line})`;
  if (stuck) run.stuck = stuck;
  if (open) run.open = open.stage;
  return run;
}
