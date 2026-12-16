import { expect, it } from 'vitest';
import { ARTIFACTS, TECHS, World } from '@dungeon/engine';
import { CSHARP_STARTER, codeHash, csharpApiType, csharpSource, runtimeFor } from '@dungeon/scripting';
import { CONTRACTS } from '../education/catalog';
import { CSHARP_REFERENCES } from '../education/csharpReferences';
import { evaluateContract, recordSubmission } from '../education/judge';
import { evaluateGenesis, GENESIS_BOOTSTRAPS } from '../endgame/genesis';
import { LabRun, replayRun } from '../lab/labRun';
import { newCampaign } from '../persistence/db';
import { EDU_SAVE_VERSION, parseSave } from '../persistence/schema';
import { validationContext } from './knowledge';
import { GAMEPLAY_OPERATIONS } from './hostApi';
import { JAVA_HOST_SIGNATURES } from './javaSignatures';
import { Session } from './session';

const techs = TECHS.map((t) => t.id);
function play(code: string, steps = 2_000) {
  const world = World.create(7);
  world.state.techs = techs;
  const session = new Session(world.state, 7, 'csharp');
  session.runCode(code);
  session.advance(steps);
  return session;
}
it('executa o primeiro ataque do Feiticeiro pelo host real e conserva a linguagem do save', () => {
  const save = newCampaign('Feiticeiro', undefined, 7, 'csharp');
  expect(save.code.trim()).toBe(CSHARP_STARTER);
  const s = new Session(save.world, 7, 'csharp');
  s.runCode(save.code);
  s.advance(300);
  expect(s.diagnostics).toEqual([]);
  expect(s.world.state.introDone).toBe(true);
  expect(parseSave({ ...save, world: s.world.state }).ok).toBe(true);
});
it('suspende e cancela um script sem despachar finally do jogador', () => {
  const s = play(csharpSource('try { wait(200); attack(); } finally { collect(); }'), 20);
  expect(s.runState).toBe('RUNNING');
  s.stop();
  const before = structuredClone(s.world.state);
  s.advance(400);
  expect(s.world.state).toEqual(before);
  expect(s.diagnostics).toEqual([]);
});
it('registra e reproduz a execução C# no laboratório', () => {
  const lab = new LabRun(World.create(7).state, {}, 'csharp');
  lab.command({ kind: 'run', agent: 1, code: CSHARP_STARTER });
  lab.runTo(500, 100);
  lab.checkpoint();
  const replay = lab.replay();
  expect(replay).toMatchObject({ language: 'csharp', runtimeVersion: 'csharp-2', costModel: 'csharp-ast-1' });
  expect(replayRun(replay).check.ok).toBe(true);
});
it.each([
  ['tipagem', 'attack(); int erro = "texto";'],
  ['inicialização', 'int x; Console.WriteLine(x);'],
  ['reflexão', 'Console.WriteLine(typeof(int).GetMethods());'],
  ['arquivo', 'System.IO.File.Delete("a");'],
  ['processo', 'System.Diagnostics.Process.Start("a");'],
  ['rede', 'new System.Net.Http.HttpClient();'],
])('recusa %s antes de qualquer ação', (name, body) => {
  const s = play(csharpSource(body));
  expect(s.runState, name).toBe('ERROR');
  expect(s.world.state.introDone).toBe(false);
});
it('usa os valores do .NET para cópia de struct, referência interna, reificação, captura e boxing', () => {
  const s = play(
    csharpSource(`
Pair p = new Pair() { Number = 3, Items = new List<int>() };
Pair q = p;
q.Number = 7;
q.Items.Add(9);
Console.WriteLine(p.Number + ":" + q.Number + ":" + p.Items[0]);
Console.WriteLine(typeof(List<int>) != typeof(List<string>));
List<Pair> pairs = new List<Pair>();
pairs.Add(p);
p.Number = 8;
Console.WriteLine(pairs[0].Number);
int n = 1;
Func<int> read = () => n;
n = 10;
Console.WriteLine(read());
List<Func<int>> fs = new List<Func<int>>();
foreach (int i in new int[] { 1, 2 }) { Func<int> f = () => i; fs.Add(f); }
Console.WriteLine(fs[0]() + ":" + fs[1]());
object a = 9;
object b = 9;
Console.WriteLine(Object.ReferenceEquals(a,b));
struct Pair { public int Number; public List<int> Items; }
`),
  );
  expect(s.diagnostics).toEqual([]);
  expect(
    s
      .snapshot()
      .logs.filter((log) => log.kind === 'print')
      .map((log) => log.text),
  ).toEqual(['3:7:9', 'True', '3', '10', '1:2', 'False']);
});
it.each(CONTRACTS)(
  'aprova o contrato C# $id em casos públicos e ocultos',
  async (contract) => {
    const sources = [...(CSHARP_REFERENCES[contract.id] ?? [])];
    expect(sources).toHaveLength(contract.agents);
    const report = await evaluateContract(contract, sources, {
      language: 'csharp',
      yieldControl: async () => {},
    });
    expect(report.verdict, JSON.stringify(report)).toBe('APPROVED');
    expect(report.hidden.total).toBeGreaterThan(0);
    expect(report.hidden.passed).toBe(report.hidden.total);
  },
  90_000,
);

it('sobe a Torre com um Feiticeiro novo e persiste as recompensas dos 30 andares', async () => {
  const campaign = newCampaign('Torre do Feiticeiro', undefined, 7, 'csharp');
  const session = new Session(campaign.world, 7, campaign.language);
  const play = (code: string, ticks: number) => {
    session.runCode(csharpSource(code));
    session.advance(ticks);
    expect(session.diagnostics).toEqual([]);
    session.stop();
  };
  play('attack();', 500);
  expect(session.buy('collect').ok).toBe(true);
  play('attack();\ncollect();\n'.repeat(12), 4000);
  expect(session.buy('while').ok).toBe(true);
  play('while (true) { attack(); collect(); }', 4000);
  expect(session.buy('arcane_academy').ok).toBe(true);
  const floors = CONTRACTS.filter((contract) => contract.floor);
  expect(floors).toHaveLength(30);
  for (const contract of floors) {
    const sources = [...CSHARP_REFERENCES[contract.id]!];
    const verdict = await evaluateContract(contract, sources, {
      language: 'csharp',
      yieldControl: async () => {},
    });
    expect(verdict.verdict, JSON.stringify(verdict)).toBe('APPROVED');
    expect(
      recordSubmission(session.world, contract, verdict, sources, campaign.language)?.reward,
    ).toBeGreaterThan(0);
  }
  const saved = parseSave({ ...campaign, saveVersion: EDU_SAVE_VERSION, world: session.snapshot().world });
  expect(saved.ok, JSON.stringify(saved)).toBe(true);
  if (!saved.ok) return;
  expect(saved.save.world.education?.tower).toBe(30);
  expect(saved.save.language).toBe('csharp');
  expect(saved.save.world.education?.history.every((record) => record.language === 'csharp')).toBe(true);
}, 90_000);
it.each([7, 11, 13])('aprova o Gênesis Aprendiz no mundo real, seed %s', async (seed) => {
  const manifest = { ...GENESIS_BOOTSTRAPS.csharp, seed };
  const result = await evaluateGenesis(JSON.stringify(manifest), {
    language: 'csharp',
    yieldControl: async () => {},
  });
  expect(result.approved, JSON.stringify(result.steps)).toBe(true);
  expect(result.manualInterventions).toBe(0);
});
it('valida e associa o código C# com os conhecimentos iniciais', () => {
  const context = validationContext('csharp', ['attack'], [], false);
  expect(runtimeFor('csharp').prepare({ language: 'csharp', code: CSHARP_STARTER }, context).ok).toBe(true);
  expect(
    runtimeFor('csharp').prepare({ language: 'csharp', code: csharpSource('collect();') }, context),
  ).toMatchObject({ ok: false, diagnostics: [{ kind: 'locked' }] });
});
it('oferece as 339 operações no compilador tipado da campanha', () => {
  const runtime = runtimeFor('csharp'),
    context = validationContext('csharp', techs, [], false);
  expect(GAMEPLAY_OPERATIONS).toHaveLength(348);
  const misses = GAMEPLAY_OPERATIONS.flatMap(({ python: name }) => {
    const signature = JAVA_HOST_SIGNATURES[name]?.[0];
    if (!signature) return [name + ' sem assinatura'];
    const args = signature.params.map((type) => `default(${csharpApiType(type)})`).join(', ');
    const result = runtime.prepare({ language: 'csharp', code: csharpSource(`${name}(${args});`) }, context);
    return result.ok ? [] : [`${name}: ${result.diagnostics.map((d) => d.message).join(', ')}`];
  });
  expect(misses).toEqual([]);
});
it('despacha membros pelo slot virtual e pela interface em valores separados', () => {
  const s = play(
    csharpSource(`
Base b = new Child(); IValue i = new Child();
Console.WriteLine(b.Read()); Console.WriteLine(i.Read()); Console.WriteLine(b.Direct());
interface IValue { int Read(); }
class Base { public int Direct() => 1; public virtual int Read() => 2; }
class Child : Base, IValue { public int Direct() => 3; public override int Read() => 4; }
`),
  );
  expect(s.diagnostics).toEqual([]);
  expect(
    s
      .snapshot()
      .logs.filter((log) => log.kind === 'print')
      .map((log) => log.text),
  ).toEqual(['4', '4', '1']);
});

it('forja os dez artefatos e equipa os modificadores pelo host C#', () => {
  const world = World.create(7).state;
  Object.assign(world, { techs, coins: 5000, introDone: true });
  const session = new Session(world, 7, 'csharp');
  Object.assign(session.world.chal.state, { scales: 100, fragments: 40 });
  const calls = ARTIFACTS.map(
    ({ constant, modifier }) =>
      `craft_artifact(Artifact.${constant});` +
      (modifier ? ` equip_artifact(Artifact.${constant}); usados.Add(get_active_artifact().Value);` : ''),
  );
  session.runCode(
    csharpSource(
      `HashSet<Artifact> usados=new HashSet<Artifact>();\n${calls.join('\n')}\nConsole.WriteLine(usados.Count);`,
    ),
  );
  session.advance(20_000);
  expect(session.diagnostics).toEqual([]);
  expect([...session.world.chal.state.artifacts].sort()).toEqual(ARTIFACTS.map((entry) => entry.id).sort());
  expect(ARTIFACTS).toHaveLength(10);
  expect(
    session
      .snapshot()
      .logs.filter((log) => log.kind === 'print')
      .at(-1)?.text,
  ).toBe(String(ARTIFACTS.filter((entry) => entry.modifier).length));
});

it('observa locais no breakpoint sem disparar o getter nem chamadas pelo Watch', () => {
  const world = World.create(7).state;
  world.techs = techs;
  const session = new Session(world, 7, 'csharp');
  const code =
    'using static Dungeon.Game;\nSelo selo = new Selo();\nint carga = 4;\nattack();\nclass Selo { public int Carga { get { attack(); return 1; } } }';
  session.setBreakpoints(codeHash(code), [{ line: 4, enabled: true }]);
  session.setWatches(['carga + 1', 'selo.Carga', 'attack()']);
  session.setProfiling(true);
  session.runCode(code);
  session.advance(800);
  expect(session.runState).toBe('PAUSED');
  const watches = session.snapshot().debug?.watches;
  expect(watches?.[0]?.value?.text).toBe('5');
  expect(watches?.[1]?.error).toMatch(/propriedades/);
  expect(watches?.[2]?.error).toMatch(/chamadas/);
  expect(session.stats.validAttacks).toBe(0);
  session.resumeDebug();
  session.advance(800);
  expect(session.runState).toBe('COMPLETED');
  expect(session.stats.validAttacks).toBe(1);
});

it('interrompe uma alocação acima do limite antes de qualquer efeito do catch', () => {
  const session = play(
    csharpSource(`
    try { int[] demasiado=new int[1001]; }
    catch (Exception) { attack(); }
  `),
  );
  expect(session.runState).toBe('ERROR');
  expect(session.diagnostics[0]?.message).toMatch(/array|limite/i);
  expect(session.stats.validAttacks).toBe(0);
});
