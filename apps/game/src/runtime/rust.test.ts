import { expect, it } from 'vitest';
import { ARTIFACTS, TECHS, World } from '@dungeon/engine';
import {
  RUST_STARTER,
  codeHash,
  runtimeFor,
  rustApiType,
  rustEnumerator,
  rustSource,
} from '@dungeon/scripting';
import { CONTRACTS } from '../education/catalog';
import { evaluateContract, recordSubmission } from '../education/judge';
import { RUST_REFERENCES } from '../education/rustReferences';
import { GENESIS_BOOTSTRAPS, evaluateGenesis } from '../endgame/genesis';
import { LabRun, replayRun } from '../lab/labRun';
import { newCampaign } from '../persistence/db';
import { EDU_SAVE_VERSION, parseSave } from '../persistence/schema';
import { GAMEPLAY_OPERATIONS } from './hostApi';
import { JAVA_HOST_SIGNATURES } from './javaSignatures';
import { validationContext } from './knowledge';
import { Session } from './session';

const techs = TECHS.map((t) => t.id);

function play(code: string, steps = 2_000) {
  const world = World.create(7);
  world.state.techs = techs;
  const session = new Session(world.state, 7, 'rust');
  session.runCode(code);
  session.advance(steps);
  return session;
}

const prints = (s: Session) =>
  s
    .snapshot()
    .logs.filter((l) => l.kind === 'print')
    .map((l) => l.text);

it('executa o primeiro ataque do Cavaleiro Rúnico pelo host real e conserva a linguagem do save', () => {
  const save = newCampaign('Cavaleiro', undefined, 7, 'rust');
  expect(save.language).toBe('rust');
  expect(save.code.trim()).toBe(RUST_STARTER.trim());
  const s = new Session(save.world, 7, 'rust');
  s.runCode(save.code);
  s.advance(300);
  expect(s.diagnostics).toEqual([]);
  expect(s.world.state.introDone).toBe(true);
  const parsed = parseSave({ ...save, world: s.world.state });
  expect(parsed.ok).toBe(true);
  if (parsed.ok) expect(parsed.save.language).toBe('rust');
});

it('registra e reproduz a execução Rust no laboratório', () => {
  const lab = new LabRun(World.create(7).state, {}, 'rust');
  lab.command({ kind: 'run', agent: 1, code: RUST_STARTER });
  lab.runTo(500, 100);
  lab.checkpoint();
  const replay = lab.replay();
  expect(replay).toMatchObject({ language: 'rust', runtimeVersion: 'rust-1', costModel: 'rust-ast-1' });
  expect(replayRun(replay).check.ok).toBe(true);
  expect(replayRun({ ...replay, costModel: 'rust-ast-0' }).check.ok).toBe(false);
});

it('usa sensores, enums, Option e coordenadas da API', () => {
  const s = play(
    rustSource(`    let pos = get_position();
    println!("{} {}", pos.len(), get_gold() >= 0);
    let hp = get_ally_health(9);
    println!("aliado {} {}", hp.unwrap_or(-1), hp.is_some());
    let x = pos[0];
    move(East);
    println!("{} {}", get_position()[0] != x, get_resource(Resource::Gelatin) >= 0);
    attack();
    collect();`),
  );
  expect(s.diagnostics).toEqual([]);
  expect(prints(s)).toEqual(expect.arrayContaining(['2 true', 'aliado -1 false', 'false true']));
});

it.each([
  ['tipagem', '    attack();\n    let _x: i32 = "texto";'],
  [
    'use-after-move',
    '    attack();\n    let s = String::from("a");\n    let t = s;\n    println!("{} {}", s, t);',
  ],
  [
    'alias mutável duplo',
    '    attack();\n    let mut x = 1;\n    let a = &mut x;\n    let b = &mut x;\n    *a += 1;\n    *b += 1;',
  ],
  ['unsafe', '    attack();\n    unsafe { let _x = 1; }'],
  ['texto como direção', '    attack();\n    move("leste");'],
])('recusa %s antes de qualquer ação', (name, body) => {
  const s = play(rustSource(body));
  expect(s.runState, name).toBe('ERROR');
  expect(s.world.state.introDone).toBe(false);
});

function zeroCall(name: string, params: readonly string[], namespaces: Record<string, readonly string[]>) {
  const args = params.map((type) => {
    const t = rustApiType(type, 'param');
    if (t.startsWith('&[')) return '&[]';
    if (t.startsWith('HashMap')) return 'HashMap::new()';
    if (t.startsWith('Option')) return 'None';
    if (t === '&str') return '""';
    if (t === '&Value') return 'Value::null()';
    if (t === 'bool') return 'false';
    if (t === 'f64') return '0.0';
    if (t === 'i32' || t === 'i64') return '0';
    const ns = type === 'Direction' ? 'Direction' : type;
    return rustEnumerator(ns, ns === 'Direction' ? 'North' : namespaces[ns]![0]!);
  });
  return `    ${name}(${args.join(', ')});`;
}

it('oferece as 339 operações no verificador tipado da campanha', () => {
  const runtime = runtimeFor('rust');
  const context = validationContext('rust', techs, [], false);
  expect(GAMEPLAY_OPERATIONS).toHaveLength(348);
  const misses = GAMEPLAY_OPERATIONS.flatMap(({ python: name }) => {
    const signature = JAVA_HOST_SIGNATURES[name]?.[0];
    if (!signature) return [name + ' sem assinatura'];
    const code = rustSource(zeroCall(name, signature.params, context.namespaces));
    const result = runtime.prepare({ language: 'rust', code }, context);
    return result.ok ? [] : [`${name}: ${result.diagnostics.map((d) => d.message).join(', ')}`];
  });
  expect(misses).toEqual([]);
});

it('valida e associa o código Rust com os conhecimentos iniciais', () => {
  const context = validationContext('rust', ['attack'], [], false);
  expect(runtimeFor('rust').prepare({ language: 'rust', code: RUST_STARTER }, context).ok).toBe(true);
  expect(
    runtimeFor('rust').prepare({ language: 'rust', code: rustSource('    collect();') }, context),
  ).toMatchObject({
    ok: false,
    diagnostics: [{ kind: 'locked' }],
  });
});

it('forja os dez artefatos e equipa os modificadores pelo host Rust', () => {
  const world = World.create(7).state;
  Object.assign(world, { techs, coins: 5000, introDone: true });
  const session = new Session(world, 7, 'rust');
  Object.assign(session.world.chal.state, { scales: 100, fragments: 40 });
  const calls = ARTIFACTS.map(({ constant, modifier }) => {
    const id = rustEnumerator('Artifact', constant);
    return (
      `    craft_artifact(${id});` +
      (modifier
        ? `\n    equip_artifact(${id});\n    if let Some(ativo) = get_active_artifact() { usados.insert(ativo as i32); }`
        : '')
    );
  });
  session.runCode(
    rustSource(
      `    let mut usados: HashSet<i32> = HashSet::new();\n${calls.join('\n')}\n    println!("{}", usados.len());`,
    ),
  );
  session.advance(20_000);
  expect(session.diagnostics).toEqual([]);
  expect([...session.world.chal.state.artifacts].sort()).toEqual(ARTIFACTS.map((entry) => entry.id).sort());
  expect(prints(session).at(-1)).toBe(String(ARTIFACTS.filter((entry) => entry.modifier).length));
});

it('observa locais no breakpoint sem executar chamadas pelo Watch', () => {
  const world = World.create(7).state;
  world.techs = techs;
  const session = new Session(world, 7, 'rust');
  const code = rustSource('    let carga = 4;\n    attack();');
  session.setBreakpoints(codeHash(code), [{ line: 3, enabled: true }]);
  session.setWatches(['carga + 1', 'attack()']);
  session.setProfiling(true);
  session.runCode(code);
  session.advance(800);
  expect(session.runState).toBe('PAUSED');
  const watches = session.snapshot().debug?.watches;
  expect(watches?.[0]?.value?.text).toBe('5');
  expect(watches?.[1]?.error).toMatch(/chamadas/);
  expect(session.stats.validAttacks).toBe(0);
  session.resumeDebug();
  session.advance(800);
  expect(session.runState).toBe('COMPLETED');
  expect(session.stats.validAttacks).toBe(1);
  expect(session.snapshot().profile).toBeDefined();
});

it('mantém Box, structs e Drop determinísticos entre execuções', () => {
  const code = rustSource(
    `    let b = Box::new(21);
    {
        let _g = Guarda { id: 1 };
    }
    println!("{}", *b * 2);
    attack();`,
    'struct Guarda { id: i32 }\nimpl Drop for Guarda { fn drop(&mut self) { println!("liberado {}", self.id); } }',
  );
  const runs = [play(code), play(code)].map(prints);
  expect(runs[0]).toEqual(runs[1]);
  expect(runs[0]).toEqual(['liberado 1', '42']);
});

it.each(CONTRACTS)(
  'aprova o contrato Rust $id em casos públicos e ocultos',
  async (contract) => {
    const sources = [...(RUST_REFERENCES[contract.id] ?? [])];
    expect(sources).toHaveLength(contract.agents);
    const report = await evaluateContract(contract, sources, {
      language: 'rust',
      yieldControl: async () => {},
    });
    expect(report.verdict, JSON.stringify(report).slice(0, 1500)).toBe('APPROVED');
    expect(report.hidden.total).toBeGreaterThan(0);
    expect(report.hidden.passed).toBe(report.hidden.total);
  },
  120_000,
);

it('sobe a Torre com um Cavaleiro Rúnico novo e persiste as recompensas dos 30 andares', async () => {
  const campaign = newCampaign('Torre do Cavaleiro', undefined, 7, 'rust');
  const session = new Session(campaign.world, 7, campaign.language);
  const run = (body: string, ticks: number) => {
    session.runCode(rustSource(body));
    session.advance(ticks);
    expect(session.diagnostics).toEqual([]);
    session.stop();
  };
  run('    attack();', 500);
  expect(session.buy('collect').ok).toBe(true);
  run('    attack();\n    collect();\n'.repeat(12), 4000);
  expect(session.buy('while').ok).toBe(true);
  run('    loop {\n        attack();\n        collect();\n    }', 4000);
  expect(session.buy('arcane_academy').ok).toBe(true);
  const floors = CONTRACTS.filter((contract) => contract.floor);
  expect(floors).toHaveLength(30);
  for (const contract of floors) {
    const sources = [...RUST_REFERENCES[contract.id]!];
    const verdict = await evaluateContract(contract, sources, {
      language: 'rust',
      yieldControl: async () => {},
    });
    expect(verdict.verdict, contract.id).toBe('APPROVED');
    expect(
      recordSubmission(session.world, contract, verdict, sources, campaign.language)?.reward,
    ).toBeGreaterThan(0);
  }
  const saved = parseSave({ ...campaign, saveVersion: EDU_SAVE_VERSION, world: session.snapshot().world });
  expect(saved.ok).toBe(true);
  if (!saved.ok) return;
  expect(saved.save.world.education?.tower).toBe(30);
  expect(saved.save.language).toBe('rust');
  expect(saved.save.world.education?.history.every((record) => record.language === 'rust')).toBe(true);
}, 180_000);

it.each([7, 11, 13])(
  'aprova o Gênesis Aprendiz no mundo real, seed %s',
  async (seed) => {
    const manifest = { ...GENESIS_BOOTSTRAPS.rust, seed };
    const result = await evaluateGenesis(JSON.stringify(manifest), {
      language: 'rust',
      yieldControl: async () => {},
    });
    expect(result.approved, JSON.stringify(result.steps)).toBe(true);
  },
  120_000,
);
