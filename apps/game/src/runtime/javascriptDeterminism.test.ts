import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TECHS, World, closureOf, newGuildServices, type WorldState } from '@dungeon/engine';
import journey09 from '../../../../docs/benchmarks/journey-09-world.json';
import { KIT, encounterSession } from '../balance/enc06';
import { cSource, cppSource, csharpSource, goSource, javaSource, rustSource } from '@dungeon/scripting';
import { abyssCSharp, csharpEndgameProgram, exploreCSharp, fightCSharp } from '../balance/csharpStrategies';
import { abyssGo, exploreGo, fightGo, goEndgameProgram } from '../balance/goStrategies';
import { abyssC, cEndgameProgram, exploreC, fightC } from '../balance/cStrategies';
import { abyssCpp, cppEndgameProgram, exploreCpp, fightCpp } from '../balance/cppStrategies';
import { abyssRust, exploreRust, fightRust, rustEndgameProgram } from '../balance/rustStrategies';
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

/** Os mesmos corpos dos cenários, escritos à mão em Go (comma-ok e blocos obrigatórios). */
const GO_BODIES: Record<string, string> = {
  'while (true) { attack(); collect(); }': 'for {\n\tattack()\n\tcollect()\n}',
  'for (let i = 0; i < 6; i++) { if (!can_summon(Enemy.Skeleton)) clear_tile(); if (summon(Enemy.Skeleton)) { wait(220); attack(); attack(); attack(); attack(); collect(); } }':
    'for range 6 {\n\tif !can_summon(Enemy.Skeleton) {\n\t\tclear_tile()\n\t}\n\tif summon(Enemy.Skeleton) {\n\t\twait(220)\n\t\tfor range 4 {\n\t\t\tattack()\n\t\t}\n\t\tcollect()\n\t}\n}',
  'craft(Recipe.GreaterHealthPotion, 2); craft(Recipe.Antidote); while (true) { attack(); collect(); }':
    'craft(Recipe.GreaterHealthPotion, 2)\ncraft(Recipe.Antidote)\nfor {\n\tattack()\n\tcollect()\n}',
  'for (let i = 0; i < 20; i++) { attack(); collect(); send_message(2, i); }':
    'for i := range 20 {\n\tattack()\n\tcollect()\n\tsend_message(2, i)\n}',
  'for (let i = 0; i < 12; i++) enqueue_task("lote", i); while (true) { attack(); collect(); }':
    'for i := range 12 {\n\tenqueue_task("lote", i)\n}\nfor {\n\tattack()\n\tcollect()\n}',
  // Só Go: goroutines e canais entre comandos de jogo no mesmo agendamento.
  goroutines: `results := make(chan int)
for i := range 3 {
	go func() {
		total := 0
		for k := range 40 * (i + 1) {
			total += k % 7
		}
		results <- total
	}()
}
sum := 0
for range 3 {
	select {
	case v := <-results:
		sum += v
		attack()
		collect()
	}
}
shared_set("soma", sum)
for {
	attack()
	collect()
}`,
};
const goWrite = (body: string) => goSource(GO_BODIES[body]!.replace(/^(?=.)/gm, '\t'));

/** Os mesmos corpos em C: enumeradores em maiúsculas, Value explícito e ponteiro de saída. */
const C_BODIES: Record<string, string> = {
  'while (true) { attack(); collect(); }': 'while (true) { attack(); collect(); }',
  'for (let i = 0; i < 6; i++) { if (!can_summon(Enemy.Skeleton)) clear_tile(); if (summon(Enemy.Skeleton)) { wait(220); attack(); attack(); attack(); attack(); collect(); } }':
    'for (int i = 0; i < 6; i++) { if (!can_summon(ENEMY_SKELETON)) clear_tile(); if (summon(ENEMY_SKELETON)) { wait(220); attack(); attack(); attack(); attack(); collect(); } }',
  'craft(Recipe.GreaterHealthPotion, 2); craft(Recipe.Antidote); while (true) { attack(); collect(); }':
    'craft(RECIPE_GREATER_HEALTH_POTION, 2); craft(RECIPE_ANTIDOTE); while (true) { attack(); collect(); }',
  'for (let i = 0; i < 20; i++) { attack(); collect(); send_message(2, i); }':
    'for (int i = 0; i < 20; i++) { attack(); collect(); send_message(2, value_int(i)); }',
  'for (let i = 0; i < 12; i++) enqueue_task("lote", i); while (true) { attack(); collect(); }':
    'long id; for (int i = 0; i < 12; i++) enqueue_task("lote", value_int(i), &id); while (true) { attack(); collect(); }',
  // Só C: lista ligada no heap (malloc/free) entre comandos de jogo.
  ponteiros:
    'No *lista = NULL; for (int i = 0; i < 30; i++) { No *n = malloc(sizeof(No)); n->v = i % 7; n->prox = lista; lista = n; } int soma = 0; while (lista != NULL) { No *n = lista; soma += n->v; lista = n->prox; free(n); attack(); collect(); } shared_set("soma", value_int(soma)); while (true) { attack(); collect(); }',
};
const cWrite = (body: string) =>
  cSource(
    '    ' + C_BODIES[body]!,
    body === 'ponteiros' ? 'typedef struct No { int v; struct No *prox; } No;' : '',
  );

const CPP_BODIES: Record<string, string> = {
  'while (true) { attack(); collect(); }': 'while (true) { attack(); collect(); }',
  'for (let i = 0; i < 6; i++) { if (!can_summon(Enemy.Skeleton)) clear_tile(); if (summon(Enemy.Skeleton)) { wait(220); attack(); attack(); attack(); attack(); collect(); } }':
    'for (int i = 0; i < 6; i++) { if (!can_summon(Enemy::Skeleton)) clear_tile(); if (summon(Enemy::Skeleton)) { wait(220); attack(); attack(); attack(); attack(); collect(); } }',
  'craft(Recipe.GreaterHealthPotion, 2); craft(Recipe.Antidote); while (true) { attack(); collect(); }':
    'craft(Recipe::GreaterHealthPotion, 2); craft(Recipe::Antidote); while (true) { attack(); collect(); }',
  'for (let i = 0; i < 20; i++) { attack(); collect(); send_message(2, i); }':
    'for (int i = 0; i < 20; i++) { attack(); collect(); send_message(2, Value(i)); }',
  'for (let i = 0; i < 12; i++) enqueue_task("lote", i); while (true) { attack(); collect(); }':
    'for (int i = 0; i < 12; i++) enqueue_task("lote", Value(i)); while (true) { attack(); collect(); }',
  // Só C++: lista ligada com new/delete e um objeto RAII entre comandos de jogo.
  objetos:
    'No* lista = nullptr; for (int i = 0; i < 30; i++) lista = new No{i % 7, lista}; int soma = 0; while (lista != nullptr) { Guarda g; No* n = lista; soma += n->v; lista = n->prox; delete n; attack(); collect(); } shared_set("soma", Value(soma)); while (true) { attack(); collect(); }',
};
const cppWrite = (body: string) =>
  cppSource(
    '    ' + CPP_BODIES[body]!,
    body === 'objetos'
      ? 'struct No {\n    int v;\n    No* prox;\n};\n\nstruct Guarda {\n    ~Guarda() { wait(1); }\n};'
      : '',
  );

const RUST_BODIES: Record<string, string> = {
  'while (true) { attack(); collect(); }': 'loop { attack(); collect(); }',
  'for (let i = 0; i < 6; i++) { if (!can_summon(Enemy.Skeleton)) clear_tile(); if (summon(Enemy.Skeleton)) { wait(220); attack(); attack(); attack(); attack(); collect(); } }':
    'for _ in 0..6 { if !can_summon(Enemy::Skeleton) { clear_tile(); } if summon(Enemy::Skeleton) { wait(220); attack(); attack(); attack(); attack(); collect(); } }',
  'craft(Recipe.GreaterHealthPotion, 2); craft(Recipe.Antidote); while (true) { attack(); collect(); }':
    'craft(Recipe::GreaterHealthPotion, 2); craft(Recipe::Antidote); loop { attack(); collect(); }',
  'for (let i = 0; i < 20; i++) { attack(); collect(); send_message(2, i); }':
    'for i in 0..20 { attack(); collect(); send_message(2, Value::from(i)); }',
  'for (let i = 0; i < 12; i++) enqueue_task("lote", i); while (true) { attack(); collect(); }':
    'for i in 0..12 { enqueue_task("lote", Value::from(i)); } loop { attack(); collect(); }',
  objetos:
    'let mut soma = 0; for i in 0..30 { let b = Box::new(i % 7); { let _g = Guarda; soma += *b; } attack(); collect(); } shared_set("soma", Value::from(soma)); loop { attack(); collect(); }',
};
const rustWrite = (body: string) =>
  rustSource(
    '    ' + RUST_BODIES[body]!,
    body === 'objetos' ? 'struct Guarda;\nimpl Drop for Guarda { fn drop(&mut self) { wait(1); } }' : '',
  );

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
  go: {
    out: 'DETERMINISM_GO_OUT',
    magic: fightGo,
    tactical: (encounter: string, style: 'defensive' | 'hybrid') =>
      fightGo(encounter, style === 'hybrid', true, style === 'hybrid'),
    maze: (size: number) => exploreGo('Maze', size),
    explore: exploreGo,
    abyss: abyssGo,
    endgame: goEndgameProgram,
    write: goWrite,
    listener: goSource(
      '\tsoma := 0\n\tfor range 20 {\n\t\tif m := wait_message(40); m != nil {\n\t\t\tsoma += m[1].(int)\n\t\t}\n\t}\n\tshared_set("soma", soma)',
    ),
    worker: (open: string, close: string, pause: number) =>
      goSource(
        `\tfor range 30 {\n\t\tif ${open} {\n\t\t\tif t := claim_task("lote"); t != nil {\n\t\t\t\tatomic_add("feito", 1)\n\t\t\t\tcomplete_task(t[0].(int))\n\t\t\t}\n\t\t\t${close.replace(';', '')}\n\t\t}\n\t\twait(${pause})\n\t}`,
      ),
  },
  c: {
    out: 'DETERMINISM_C_OUT',
    magic: fightC,
    tactical: (encounter: string, style: 'defensive' | 'hybrid') =>
      fightC(encounter, style === 'hybrid', true, style === 'hybrid'),
    maze: (size: number) => exploreC('Maze', size),
    explore: exploreC,
    abyss: abyssC,
    endgame: cEndgameProgram,
    write: cWrite,
    listener: cSource(
      '    int soma = 0; for (int i = 0; i < 20; i++) { ValueArray m = wait_message(40); if (m.items != NULL) soma += m.items[1].i; } shared_set("soma", value_int(soma));',
    ),
    worker: (open: string, close: string, pause: number) =>
      cSource(
        `    long n; for (int k = 0; k < 30; k++) { if (${open}) { ValueArray t = claim_task("lote"); if (t.items != NULL) { atomic_add("feito", 1, &n); complete_task(t.items[0].i); } ${close} } wait(${pause}); }`,
      ),
  },
  cpp: {
    out: 'DETERMINISM_CPP_OUT',
    magic: fightCpp,
    tactical: (encounter: string, style: 'defensive' | 'hybrid') =>
      fightCpp(encounter, style === 'hybrid', true, style === 'hybrid'),
    maze: (size: number) => exploreCpp('Maze', size),
    explore: exploreCpp,
    abyss: abyssCpp,
    endgame: cppEndgameProgram,
    write: cppWrite,
    listener: cppSource(
      '    int soma = 0; for (int i = 0; i < 20; i++) { auto m = wait_message(40); if (!m.empty()) soma += m[1].as_int(); } shared_set("soma", Value(soma));',
    ),
    worker: (open: string, close: string, pause: number) =>
      cppSource(
        `    for (int k = 0; k < 30; k++) { if (${open}) { auto t = claim_task("lote"); if (!t.empty()) { atomic_add("feito", 1); complete_task(t[0].as_int()); } ${close} } wait(${pause}); }`,
      ),
  },
  rust: {
    out: 'DETERMINISM_RUST_OUT',
    magic: fightRust,
    tactical: (encounter: string, style: 'defensive' | 'hybrid') =>
      fightRust(encounter, style === 'hybrid', true, style === 'hybrid'),
    maze: (size: number) => exploreRust('Maze', size),
    explore: exploreRust,
    abyss: abyssRust,
    endgame: rustEndgameProgram,
    write: rustWrite,
    listener: rustSource(
      '    let mut soma = 0; for _ in 0..20 { let m = wait_message(40); if !m.is_empty() { soma += m[1].as_int(); } } shared_set("soma", Value::from(soma));',
    ),
    worker: (open: string, close: string, pause: number) =>
      rustSource(
        `    for _ in 0..30 { if ${open} { let t = claim_task("lote"); if !t.is_empty() { atomic_add("feito", 1); complete_task(t[0].as_i64()); } ${close} } wait(${pause}); }`,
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
    ...(language === 'go' ? { goroutines: () => ({ state: base(), codes: [goWrite('goroutines')] }) } : {}),
    ...(language === 'c' ? { ponteiros: () => ({ state: base(), codes: [cWrite('ponteiros')] }) } : {}),
    ...(language === 'cpp' ? { objetos: () => ({ state: base(), codes: [cppWrite('objetos')] }) } : {}),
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

describe.each(['javascript', 'java', 'csharp', 'go', 'c', 'cpp', 'rust'] as const)(
  'matriz de determinismo %s',
  (language) => {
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
  },
);
