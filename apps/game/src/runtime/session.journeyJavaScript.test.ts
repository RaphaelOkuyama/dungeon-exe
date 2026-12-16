import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { RELICS, TECHS, blockReason, closureOf, createWorldState } from '@dungeon/engine';
import {
  cEnumerator,
  cSource,
  cppEnumerator,
  cppSource,
  rustEnumerator,
  rustSource,
  csharpSource,
  goSource,
  javaSource,
} from '@dungeon/scripting';
import { abyssCSharp, csharpEndgameProgram, exploreCSharp, fightCSharp } from '../balance/csharpStrategies';
import { abyssGo, exploreGo, fightGo, goEndgameProgram } from '../balance/goStrategies';
import { abyssC, cEndgameProgram, exploreC, fightC } from '../balance/cStrategies';
import { abyssCpp, cppEndgameProgram, exploreCpp, fightCpp } from '../balance/cppStrategies';
import { abyssRust, exploreRust, fightRust, rustEndgameProgram } from '../balance/rustStrategies';
import { javaEndgameProgram, javaMagic } from '../balance/javaBosses';
import { abyssJava, mazeJava } from '../balance/javaStrategies';
import { jsEndgameProgram, jsMagic } from '../balance/javascriptBosses';
import { abyssJavaScript, mazeJavaScript } from '../balance/javascriptStrategies';
import { newCampaign, newGamePlus } from '../persistence/db';
import { ENDGAME_SAVE_VERSION, parseSave } from '../persistence/schema';
import { Session } from './session';

/**
 * Jornada tradicional do Assassino e do Paladino: campanha nova (seed 7) até o New Game+, só com código da linguagem
 * pelo interpretador e compras na árvore pagas com a economia da campanha. Nada é injetado (moedas, itens,
 * conhecimentos ou chefes). Mesmo roteiro das jornadas Python 07 e 13.
 * JOURNEY_JS=1 e JOURNEY_JAVA=1 escolhem a linguagem; *_OUT grava o relatório.
 */
/** Traduz os comandos curtos do roteiro (só as formas que ele usa) para o corpo de main em Go. */
function goBody(body: string) {
  const lines: string[] = [];
  const statements = (text: string) =>
    text
      .split(';')
      .map((x) => x.trim())
      .filter(Boolean)
      .forEach((x) => lines.push(x));
  for (let line of body
    .replace(/while \(true\) \{ (.*?) \}/g, (_, inner: string) => `for {\n${inner}\n}`)
    .split('\n')) {
    line = line.trim();
    const loop = /^for \(let (\w+) = ([^;]+); ([^;]+); \w+\+\+\) (.*)$/.exec(line);
    const branch = /^if \((.*)\) (.*)$/.exec(line);
    if (loop) {
      lines.push(`for ${loop[1]} := ${loop[2]}; ${loop[3]}; ${loop[1]}++ {`);
      if (loop[4] !== '{') {
        statements(loop[4]!);
        lines.push('}');
      }
    } else if (branch) {
      lines.push(`if ${branch[1]} {`);
      if (branch[2] !== '{') {
        statements(branch[2]!);
        lines.push('}');
      }
    } else statements(line);
  }
  return lines.map((line) => '\t' + line).join('\n');
}

/** O roteiro já é C quase literal: só os enums viram enumeradores e os arrays da API expõem .items. */
const cBody = (body: string) =>
  body
    .replaceAll('let ', 'int ')
    .replace(/\b(Enemy|Recipe|Slot)\.(\w+)/g, (_, ns: string, member: string) => cEnumerator(ns, member))
    .replace(/\)\[(\d+)\]/g, ').items[$1]')
    .replace(/\b(North|East|South|West)\b/g, (d: string) => d.toUpperCase())
    .replace(/^(?=.)/gm, '    ');

const cppBody = (body: string) =>
  body
    .replaceAll('let ', 'int ')
    .replace(/\b(Enemy|Recipe|Slot)\.(\w+)/g, (_, ns: string, member: string) => cppEnumerator(ns, member))
    .replace(/^(?=.)/gm, '    ');

const rustBody = (body: string) =>
  body
    .replaceAll('while (true)', 'loop')
    .replace(/for \(let (\w+) = 0; \1 < (\d+); \1\+\+\)/g, 'for _ in 0..$2')
    .replace(
      /for \(let (\w+) = 0; \1 < (\d+) && ([^;]+); \1\+\+\) ([^;]+);/g,
      'for _ in 0..$2 { if !($3) { break; } $4; }',
    )
    .replace(/if \((.+)\) ([^;{]+);/g, 'if $1 { $2; }')
    .replace(/if \((.+)\) \{/g, 'if $1 {')
    .replace(/\b(Enemy|Recipe|Slot)\.(\w+)/g, (_, ns: string, member: string) => rustEnumerator(ns, member))
    .replace(/^(?=.)/gm, '    ');

const LANGUAGES = [
  {
    language: 'javascript',
    env: 'JOURNEY_JS',
    className: 'Assassino',
    write: (body: string) => body,
    magic: jsMagic,
    maze: mazeJavaScript,
    abyss: abyssJavaScript,
    endgame: jsEndgameProgram,
  },
  {
    language: 'java',
    env: 'JOURNEY_JAVA',
    className: 'Paladino',
    // A sintaxe de comando é a mesma; o Paladino declara tipos e escreve dentro de main.
    write: (body: string) => javaSource(body.replaceAll('let ', 'int ')),
    magic: javaMagic,
    maze: mazeJava,
    abyss: abyssJava,
    endgame: javaEndgameProgram,
  },
  {
    language: 'csharp',
    env: 'JOURNEY_CSHARP',
    className: 'Feiticeiro',
    write: (body: string) => csharpSource(body.replaceAll('let ', 'int ')),
    magic: fightCSharp,
    maze: (size: number) => exploreCSharp('Maze', size),
    abyss: abyssCSharp,
    endgame: csharpEndgameProgram,
  },
  {
    language: 'go',
    env: 'JOURNEY_GO',
    className: 'Necromante',
    write: (body: string) => goSource(goBody(body)),
    magic: fightGo,
    maze: (size: number) => exploreGo('Maze', size),
    abyss: abyssGo,
    endgame: goEndgameProgram,
  },
  {
    language: 'c',
    env: 'JOURNEY_C',
    className: 'Guardião',
    write: (body: string) => cSource(cBody(body)),
    magic: fightC,
    maze: (size: number) => exploreC('Maze', size),
    abyss: abyssC,
    endgame: cEndgameProgram,
  },
  {
    language: 'cpp',
    env: 'JOURNEY_CPP',
    className: 'Arquimago',
    write: (body: string) => cppSource(cppBody(body)),
    magic: fightCpp,
    maze: (size: number) => exploreCpp('Maze', size),
    abyss: abyssCpp,
    endgame: cppEndgameProgram,
  },
  {
    language: 'rust',
    env: 'JOURNEY_RUST',
    className: 'Cavaleiro Rúnico',
    write: (body: string) => rustSource(rustBody(body)),
    magic: fightRust,
    maze: (size: number) => exploreRust('Maze', size),
    abyss: abyssRust,
    endgame: rustEndgameProgram,
  },
] as const;
const FARM = 'while (true) { attack(); collect(); }';
const REST = 'for (let n = 0; n < 40 && get_health() < get_max_health(); n++) rest();';
const WANT = [
  'arena2',
  'rune',
  'maze_craft',
  'vision_range',
  'trap_sense',
  'boss_sense',
  'position_sense',
  'weakness_sense',
  'behavior_sense',
  'charge',
  'skill_magic',
  'skill_support',
  'antidote',
  'item_sense',
  'gear_upgrade',
  'movement',
  'for_range',
  'else_elif',
  'bool_ops',
  'returns',
  'params',
  'time_sense',
  'flow',
  // Construções usadas pelas estratégias: arrays, desestruturação, mapas e conjuntos.
  'lists',
  'tuples',
  'dicts',
  'sets',
];

const creatures = (kind: string, amount: number, corrupted = false) =>
  `for (let i = 0; i < ${amount}; i++) {
  if (!can_summon(Enemy.${kind})) clear_tile();
  ${kind === 'Skeleton' ? '' : 'prepare_circle();'}
  if (summon(Enemy.${kind})) {
    ${corrupted ? 'use_catalyst();' : ''}
    wait(220);
    attack(); attack(); attack(); attack();
    collect();
  }
}
if (can_summon(Enemy.${kind})) clear_tile();`;

for (const {
  language,
  env,
  className,
  write,
  magic,
  maze: mazeProgram,
  abyss: abyssProgram,
  endgame,
} of LANGUAGES)
  it.runIf(!!process.env[env])(
    `campanha nova do ${className}: produção, Rei, labirinto, Imperador, Hidra, Portal, Abismo, Arena, relíquia e NG+`,
    () => {
      const started = performance.now();
      const s = new Session(createWorldState(7), 1, language);
      const w = s.world.state;
      const steps: Record<string, number> = {};
      const mark = (name: string) => (steps[name] = w.tick);
      const launch = (code: string, cap = 50_000, bounded = false) => {
        s.runCode(code);
        for (let t = 0; t < cap && s.runState === 'RUNNING'; t += 5000) s.advance(Math.min(5000, cap - t));
        const snap = s.snapshot();
        expect(
          snap.diagnostics.map((d) => `${d.message} (linha ${d.line})`),
          code.slice(0, 120),
        ).toEqual([]);
        expect(bounded || snap.runState === 'COMPLETED', `tick ${w.tick}, linha ${snap.line}`).toBe(true);
        s.stop();
        return snap;
      };
      const run = (body: string, cap?: number, bounded?: boolean) => launch(write(body), cap, bounded);
      const spent: Record<string, number> = {};
      const acquire = (...goals: string[]) => {
        const required = new Set(goals.flatMap((goal) => closureOf(goal)));
        for (const t of TECHS) {
          if (!required.has(t.id) || w.techs.includes(t.id)) continue;
          const block = blockReason(w.techs, w.level, w.coins, w.jelly, t.id, {
            bones: w.bones,
            crystals: w.crystals,
            cores: w.cores,
            runes: w.runes,
            ancient: w.ancient,
          });
          if (block) continue;
          const coins = w.coins;
          expect(s.buy(t.id).ok, t.id).toBe(true);
          spent[t.id] = coins - w.coins;
        }
      };

      run('attack();');
      expect(w.introDone).toBe(true);
      mark('primeiro ataque');
      acquire('collect');
      run(Array(10).fill('attack();\ncollect();').join('\n'));
      expect(w.jelly).toBeGreaterThan(0);
      mark('primeira coleta');
      acquire('while');
      run(FARM, 12_000, true);
      mark('automação');

      for (let i = 0; i < 200; i++) {
        acquire(...WANT);
        if (w.techs.includes('arena2') && !steps['arena 2×2']) mark('arena 2×2');
        if (
          WANT.every((id) => w.techs.includes(id)) &&
          w.bones >= 65 &&
          w.crystals >= 49 &&
          w.jelly >= 170 &&
          w.runes >= 5
        )
          break;
        if (w.jelly < 110 || !w.techs.includes('for_range')) run(FARM, 24_000, true);
        else if (w.techs.includes('skeleton') && w.bones < 65) run(creatures('Skeleton', 16));
        else if (w.techs.includes('crystal') && w.crystals < 55 && w.bones >= 40)
          run(creatures('CrystalElemental', 16));
        else if (w.techs.includes('golem') && w.cores < 17) run(creatures('Golem', 12));
        else if (w.techs.includes('rune') && w.runes < 6) run(creatures('RuneGuardian', 8));
        else run(FARM, 32_000, true);
        if (!steps['ossos'] && w.bones > 0) mark('ossos');
        if (!steps['cristais'] && w.crystals > 0) mark('cristais');
        if (!steps['núcleos'] && w.cores > 0) mark('núcleos');
        if (!steps['runas'] && w.runes > 0) mark('runas');
      }
      expect(WANT.filter((id) => !w.techs.includes(id))).toEqual([]);

      run(
        [
          'craft(Recipe.ArcaneStaff);',
          'equip(get_items(Slot.Weapon)[1]);',
          'craft(Recipe.CrystalArmor);',
          'equip(get_items(Slot.Armor)[0]);',
          'craft(Recipe.RunicShield);',
          'equip(get_items(Slot.Offhand)[0]);',
          'craft(Recipe.GreaterHealthPotion, 3);',
          'craft(Recipe.GreaterManaPotion, 2);',
          'craft(Recipe.Antidote, 2);',
        ].join('\n'),
      );
      expect(w.inv.items.map((item) => item.def)).toEqual(
        expect.arrayContaining(['arcane_staff', 'crystal_armor', 'runic_shield']),
      );
      mark('equipamentos e consumíveis');
      expect(s.world.encSys.enterBlock('slime_king')).toBeNull();
      mark('acesso ao Rei');
      run(REST, 10_000);
      launch(magic('SlimeKing'), 45_000);
      expect(w.encMeta.done['slime_king']).toMatchObject({ wins: 1, claimed: true });
      mark('vitória e recompensa do Rei');

      run('craft_catalyst(5);');
      mark('catalisadores');
      run(creatures('CrystalElemental', 15, true));
      expect(w.essence).toBeGreaterThanOrEqual(3);
      mark('essência');

      run(REST, 10_000);
      launch(mazeProgram(5), 400_000, true);
      const maze = w.dun.sites['maze'];
      expect(maze?.completed).toBe(1);
      expect(w.ancient).toBeGreaterThan(0);
      expect(w.dun.active).toBeNull();
      mark('labirinto e ouro ancestral');
      const produced = w.eco.ledger.produced.jelly;
      run(`move(East);\n${FARM}`, 10_000, true);
      expect(w.eco.ledger.produced.jelly).toBeGreaterThan(produced);
      mark('retorno à produção');
      run('reuse_maze();');
      expect(maze?.reuse).toBe(1);
      mark('reuso do mapa');

      run(REST, 10_000);
      launch(magic('SkeletonEmperor'), 60_000);
      expect(w.encMeta.done['skeleton_emperor']?.wins).toBe(1);
      mark('Imperador Esqueleto');
      run(REST, 10_000);
      launch(magic('AncientHydra'), 60_000);
      expect(w.encMeta.done['ancient_hydra']?.wins).toBe(1);
      mark('Hidra Ancestral');

      expect(s.world.endgame.conclude()).toBe(true);
      mark('Portal das Três Marcas');
      for (let i = 0; i < 40; i++) {
        const goals = [
          'abyss_portal',
          'endgame_combat',
          'trap_disarm',
          'swift2',
          'effect_sense',
          'print_tech',
        ];
        acquire(...goals);
        if (goals.every((id) => w.techs.includes(id))) break;
        run(FARM, 32_000, true);
      }
      mark('conhecimentos de endgame');

      launch(abyssProgram('classic', 3), 2_000_000, true);
      const abyss = w.endgame!.history[0]!;
      expect(abyss.mode).toBe('abyss');
      expect(abyss.result).toBe('extracted');
      expect(abyss.cleared).toBeGreaterThanOrEqual(1);
      mark('extração do Abismo');

      run(REST, 10_000);
      launch(endgame('enter_arcane_arena("classic")'), 100_000);
      const arena = w.endgame!.history[0]!;
      expect(arena).toMatchObject({ mode: 'arena', result: 'victory' });
      mark('vitória na Arena');

      const relic =
        RELICS.find((r) => r.requirement !== 'portal' && s.world.endgame.eligibleRelic(r.id)) ??
        RELICS.find((r) => s.world.endgame.eligibleRelic(r.id))!;
      expect(s.world.endgame.buyRelic(relic.id)).toBe(true);
      mark('relíquia');

      const origin = newCampaign(`Jornada do ${className}`, undefined, 7, language);
      const source = parseSave({ ...origin, world: structuredClone(w), saveVersion: ENDGAME_SAVE_VERSION });
      expect(source.ok).toBe(true);
      if (!source.ok) return;
      const before = JSON.stringify(source.save.world);
      const plus = newGamePlus(source.save, ['scarce_resources'], 113)!;
      expect(plus).not.toBeNull();
      expect(JSON.stringify(source.save.world)).toBe(before);
      expect(plus.language).toBe(language);
      expect(plus.world.techs).toEqual(['attack']);
      expect([plus.world.coins, plus.world.level]).toEqual([0, 1]);
      mark('New Game+');

      const reload = (save: unknown) => {
        const r = parseSave(JSON.parse(JSON.stringify(save)));
        expect(r.ok).toBe(true);
        return r.ok ? r.save : null;
      };
      const a = reload(source.save)!;
      const b = reload(plus)!;
      const sa = new Session(a.world, 1, language);
      const sb = new Session(b.world, 1, language);
      sa.runCode(write('attack();\ncollect();'));
      sb.runCode(write('attack();\nattack();\nattack();'));
      sa.advance(5000);
      sb.advance(20_000);
      expect(sa.snapshot().diagnostics).toEqual([]);
      expect(sb.snapshot().diagnostics).toEqual([]);
      expect(sb.world.stats.validAttacks + sb.world.stats.invalidAttacks).toBe(3);
      mark('dois slots retomados');

      const report = {
        seed: w.seed,
        steps,
        level: w.level,
        coins: w.coins,
        spent,
        abyss: { result: abyss.result, cleared: abyss.cleared, coins: abyss.coins },
        arena: { result: arena.result, cleared: arena.cleared },
        relic: relic.id,
        ms: Math.round(performance.now() - started),
      };
      console.log(env, JSON.stringify(report));
      const out = process.env[`${env}_OUT`];
      if (out) writeFileSync(out, JSON.stringify(report, null, 1));
    },
    1_200_000,
  );
