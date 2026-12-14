import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TECHS, World, closureOf, newGuildServices, type WorldState } from '@dungeon/engine';
import journey09 from '../../../../docs/benchmarks/journey-09-world.json';
import { KIT, encounterSession } from '../balance/enc06';
import { csharpSource, javaSource } from '@dungeon/scripting';
import { abyssCSharp, csharpEndgameProgram, exploreCSharp, fightCSharp } from '../balance/csharpStrategies';
import { javaEndgameProgram, javaMagic, javaTacticalBoss } from '../balance/javaBosses';
import { abyssJava, exploreJava, mazeJava } from '../balance/javaStrategies';
import { jsEndgameProgram, jsMagic, jsTacticalBoss } from '../balance/javascriptBosses';
import { abyssJavaScript, exploreJavaScript, mazeJavaScript } from '../balance/javascriptStrategies';
import { ABYSS_TECHS, combatWorld, portalWorld } from '../endgame/fixtures';
import { LabRun, replayRun } from '../lab/labRun';
import { GuildSession } from './guildSession';

/**
 * Matriz de determinismo de JavaScript e Java: 17 cenários × (lotes de 1, 7, 50 e 997 ticks; instrumentação com profiler e
 * instantâneos a cada lote, como a interface; replay do Laboratório). Todas as variantes têm de chegar ao mesmo
 * estado de mundo no mesmo tick. Os objetivos de ferramenta (recompensa 0) são ignorados.
 */
const ALL = TECHS.map((t) => t.id);
const T = 12_000;
type Scenario = { state: WorldState; codes: string[] };

const PACKS = {
  javascript: {
    out: 'DETERMINISM_OUT',
    magic: jsMagic,
    tactical: jsTacticalBoss,
    maze: mazeJavaScript,
    explore: exploreJavaScript,
    abyss: abyssJavaScript,
    endgame: jsEndgameProgram,
    write: (body: string) => body,
    listener:
      'let soma = 0; for (let i = 0; i < 20; i++) { const m = wait_message(40); if (m !== null) soma += m[1]; } shared_set("soma", soma);',
    worker: (open: string, close: string, pause: number) =>
      `for (let k = 0; k < 30; k++) { if (${open}) { const t = claim_task("lote"); if (t !== null) { atomic_add("feito", 1); complete_task(t[0]); } ${close} } wait(${pause}); }`,
  },
  java: {
    out: 'DETERMINISM_JAVA_OUT',
    magic: javaMagic,
    tactical: javaTacticalBoss,
    maze: mazeJava,
    explore: exploreJava,
    abyss: abyssJava,
    endgame: javaEndgameProgram,
    write: (body: string) => javaSource(body.replaceAll('let ', 'int ')),
    listener: javaSource(
      'int soma = 0; for (int i = 0; i < 20; i++) { Object[] m = wait_message(40); if (m != null) soma += (int) m[1]; } shared_set("soma", soma);',
    ),
    worker: (open: string, close: string, pause: number) =>
      javaSource(
        `for (int k = 0; k < 30; k++) { if (${open}) { Object[] t = claim_task("lote"); if (t != null) { atomic_add("feito", 1); complete_task((int) t[0]); } ${close} } wait(${pause}); }`,
      ),
  },
  csharp: {
    out: 'DETERMINISM_CSHARP_OUT',
    magic: fightCSharp,
    tactical: (encounter: string, style: 'defensive' | 'hybrid') =>
      fightCSharp(encounter, style === 'hybrid', true, style === 'hybrid'),
    maze: (size: number) => exploreCSharp('Maze', size),
    explore: exploreCSharp,
    abyss: abyssCSharp,
    endgame: csharpEndgameProgram,
    write: (body: string) => csharpSource(body.replaceAll('let ', 'int ')),
    listener: csharpSource(
      'int soma = 0; for (int i = 0; i < 20; i++) { object[] m = wait_message(40); if (m != null) soma += (int) m[1]; } shared_set("soma", soma);',
    ),
    worker: (open: string, close: string, pause: number) =>
      csharpSource(
        `for (int k = 0; k < 30; k++) { if (${open}) { object[] t = claim_task("lote"); if (t != null) { atomic_add("feito", 1); complete_task((int)t[0]); } ${close} } wait(${pause}); }`,
      ),
  },
};
type Language = keyof typeof PACKS;

const base = (extra: Partial<WorldState> = {}) => {
  const state = World.create(7).state;
  state.techs = ALL;
  state.introDone = true;
  return Object.assign(state, {
    level: 20,
    coins: 400,
    jelly: 200,
    bones: 60,
    crystals: 60,
    essence: 10,
    ...extra,
  });
};
const encounter = (enc: string, language: Language) =>
  structuredClone(
    encounterSession(enc, {
      seed: 41,
      level: 10,
      gear: KIT,
      bag: { greater_health: 3, antidote: 2, greater_mana: 2 },
      language,
    }).world.state,
  );
const withGuild = (state: WorldState, size: number, language: Language) => {
  state.guild = {
    name: 'Companhia',
    primaryName: 'A',
    primaryRole: '',
    primaryBusyUntil: 0,
    members: [],
    services: newGuildServices(),
  };
  const g = new GuildSession(state, 'Aventureiro', language);
  for (let id = 2; id <= size; id++) g.world.addAdventurer(id, `Aliado ${id}`);
  return structuredClone(g.world.state);
};

const scenarios = (language: Language): Record<string, () => Scenario> => {
  const pack = PACKS[language];
  return {
    producao: () => ({ state: base(), codes: [pack.write('while (true) { attack(); collect(); }')] }),
    criaturas: () => ({
      state: base(),
      codes: [
        pack.write(
          'for (let i = 0; i < 6; i++) { if (!can_summon(Enemy.Skeleton)) clear_tile(); if (summon(Enemy.Skeleton)) { wait(220); attack(); attack(); attack(); attack(); collect(); } }',
        ),
      ],
    }),
    fabricacao: () => ({
      state: base({ cores: 20, runes: 10 }),
      codes: [
        pack.write(
          'craft(Recipe.GreaterHealthPotion, 2); craft(Recipe.Antidote); while (true) { attack(); collect(); }',
        ),
      ],
    }),
    magia_rei: () => ({ state: encounter('slime_king', language), codes: [pack.magic('SlimeKing')] }),
    magia_imperador: () => ({
      state: encounter('skeleton_emperor', language),
      codes: [pack.magic('SkeletonEmperor')],
    }),
    magia_hidra: () => ({ state: encounter('ancient_hydra', language), codes: [pack.magic('AncientHydra')] }),
    defesa_rei: () => ({
      state: encounter('slime_king', language),
      codes: [pack.tactical('SlimeKing', 'defensive')],
    }),
    defesa_imperador: () => ({
      state: encounter('skeleton_emperor', language),
      codes: [pack.tactical('SkeletonEmperor', 'defensive')],
    }),
    hibrido_hidra: () => ({
      state: encounter('ancient_hydra', language),
      codes: [pack.tactical('AncientHydra', 'hybrid')],
    }),
    labirinto: () => ({ state: base(), codes: [pack.maze(5)] }),
    cripta: () => ({ state: base(), codes: [pack.explore('Crypt')] }),
    cristal: () => ({ state: base(), codes: [pack.explore('Crystal')] }),
    abismo: () => ({
      // Campanha da 09 sem a guilda de 31 membros: o cenário mede só o script do líder.
      state: {
        ...portalWorld(
          3,
          ABYSS_TECHS.flatMap((t) => closureOf(t)),
          journey09 as unknown as WorldState,
        ).state,
        guild: undefined,
      },
      codes: [pack.abyss('classic', 2)],
    }),
    arena: () => ({
      state: combatWorld(2, 10).state,
      codes: [pack.endgame('enter_arcane_arena("classic")')],
    }),
    rush: () => ({ state: combatWorld(2, 14).state, codes: [pack.endgame('enter_boss_rush("classic")')] }),
    guilda_mensagens: () => ({
      state: withGuild(base(), 2, language),
      codes: [
        pack.write('for (let i = 0; i < 20; i++) { attack(); collect(); send_message(2, i); }'),
        pack.listener,
      ],
    }),
    guilda_tarefas: () => ({
      state: withGuild(base(), 3, language),
      codes: [
        pack.write(
          'for (let i = 0; i < 12; i++) enqueue_task("lote", i); while (true) { attack(); collect(); }',
        ),
        pack.worker('acquire_lock("oficina", 30)', 'release_lock("oficina");', 10),
        pack.worker('reserve_tile(0, 0, 40)', 'release_tile(0, 0);', 13),
      ],
    }),
  };
};

// O uso de ferramentas marca objetivos de recompensa 0; o resto do mundo tem de ser idêntico.
const canon = (state: WorldState) => JSON.stringify({ ...state, objectives: null });

function batched(language: Language, s: Scenario, batch: number, instrumented: boolean) {
  const g = new GuildSession(structuredClone(s.state), 'Aventureiro', language);
  s.codes.forEach((code, i) => {
    if (i > 0) g.register(i + 1);
  });
  if (instrumented) for (const m of g.members) m.session.setProfiling(true);
  s.codes.forEach((code, i) => g.run(i + 1, code));
  let frames = 0;
  const end = g.world.state.tick + T;
  while (g.world.state.tick < end && g.active) {
    const before = g.world.state.tick;
    g.advance(Math.min(batch, end - before));
    if (instrumented) {
      g.snapshot();
      frames++;
    }
    if (g.world.state.tick === before) break;
  }
  const errors = g.members.flatMap((m) =>
    m.session.diagnostics.map((d) => `${m.id}: ${d.message} (linha ${d.line})`),
  );
  const instructions = g.members.reduce((n, m) => n + m.session.stepCount, 0);
  return { tick: g.world.state.tick, state: canon(g.world.state), frames, errors, instructions };
}

function replayed(language: Language, s: Scenario) {
  const run = new LabRun(s.state, {}, language);
  s.codes.forEach((code, i) => run.command({ kind: 'run', agent: i + 1, code }));
  run.runTo(run.tick + T, 1000);
  const replay = run.replay();
  const again = replayRun(replay);
  return {
    ok: again.check.ok,
    tick: again.run.world.state.tick,
    same: canon(again.run.world.state) === canon(run.world.state),
    state: canon(run.world.state),
    tickOriginal: run.world.state.tick,
  };
}

describe.each(['javascript', 'java', 'csharp'] as const)('matriz de determinismo %s', (language) => {
  const SCENARIOS = scenarios(language);
  const rows: Record<string, unknown> = {};
  for (const [name, make] of Object.entries(SCENARIOS))
    it(`${name}: lotes, instrumentação e replay chegam ao mesmo mundo`, () => {
      const s = make();
      const ref = batched(language, s, 5000, false);
      expect(ref.errors, name).toEqual([]);
      expect(ref.instructions, name).toBeGreaterThan(20);
      const variants = {
        lote1: batched(language, s, 1, false),
        lote7: batched(language, s, 7, false),
        lote50_ui: batched(language, s, 50, true),
        lote997: batched(language, s, 997, false),
      };
      for (const [label, v] of Object.entries(variants)) {
        expect(v.tick, `${name} ${label}`).toBe(ref.tick);
        expect(v.state === ref.state, `${name} ${label}`).toBe(true);
      }
      const r = replayed(language, s);
      expect(r.ok, `${name} replay`).toBe(true);
      expect(r.same, `${name} replay`).toBe(true);
      // O Laboratório usa o mesmo motor: mesmo mundo da execução direta no mesmo tick.
      expect(r.tickOriginal).toBe(ref.tick);
      expect(r.state === ref.state, `${name} laboratório`).toBe(true);
      rows[name] = {
        tick: ref.tick,
        members: s.codes.length,
        instructions: ref.instructions,
        frames: variants.lote50_ui.frames,
      };
      if (Object.keys(rows).length === Object.keys(SCENARIOS).length && process.env[PACKS[language].out])
        writeFileSync(
          process.env[PACKS[language].out]!,
          JSON.stringify({ T, variants: 6, rows }, null, 1) + '\n',
        );
    }, 300_000);
});
