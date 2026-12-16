import { expect, it } from 'vitest';
import { ARTIFACTS, TECHS, World } from '@dungeon/engine';
import { GO_STARTER, codeHash, goApiType, goSource, runtimeFor } from '@dungeon/scripting';
import { CONTRACTS } from '../education/catalog';
import { GO_REFERENCES } from '../education/goReferences';
import { evaluateContract, recordSubmission } from '../education/judge';
import { evaluateGenesis, GENESIS_BOOTSTRAPS } from '../endgame/genesis';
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
  const session = new Session(world.state, 7, 'go');
  session.runCode(code);
  session.advance(steps);
  return session;
}
it('executa o primeiro ataque do Necromante pelo host real e conserva a linguagem do save', () => {
  const save = newCampaign('Necromante', undefined, 7, 'go');
  expect(save.code.trim()).toBe(GO_STARTER);
  const s = new Session(save.world, 7, 'go');
  s.runCode(save.code);
  s.advance(300);
  expect(s.diagnostics).toEqual([]);
  expect(s.world.state.introDone).toBe(true);
  expect(parseSave({ ...save, world: s.world.state }).ok).toBe(true);
});
it('registra e reproduz a execução Go no laboratório', () => {
  const lab = new LabRun(World.create(7).state, {}, 'go');
  lab.command({ kind: 'run', agent: 1, code: GO_STARTER });
  lab.runTo(500, 100);
  lab.checkpoint();
  const replay = lab.replay();
  expect(replay).toMatchObject({ language: 'go', runtimeVersion: 'go-1', costModel: 'go-ast-1' });
  expect(replayRun(replay).check.ok).toBe(true);
});
it('usa sensores, enums, comma-ok e coordenadas da API', () => {
  const s = play(
    goSource(`
\tpos := get_position()
\tfmt.Println(len(pos), get_gold() >= 0)
\thp, ok := get_ally_health(9)
\tfmt.Println("aliado", hp, ok)
\tfmt.Println("inimigo:" + get_enemy_type())
\tmove(East)
\tfmt.Println(get_position()[0] != pos[0], Direction.North, North)
\tattack()
\tcollect()`),
  );
  expect(s.diagnostics).toEqual([]);
  expect(s.drainLogs().map((l) => l.text)).toEqual(
    expect.arrayContaining(['2 true', 'aliado 0 false', 'false North North']),
  );
});
it.each([
  ['tipagem', 'attack()\n\tvar x int = "texto"\n\t_ = x'],
  ['pacote os', 'os.Exit(1)'],
  ['import inexistente', 'attack()\n\tnet.Dial("a")'],
  ['goroutine com API', 'go attack()'],
])('recusa %s antes de qualquer ação', (name, body) => {
  const s = play(goSource(body));
  expect(s.runState, name).toBe('ERROR');
  expect(s.world.state.introDone).toBe(false);
});

const zeroOf = (t: string) =>
  t === 'int' || t === '(int, bool)'
    ? '0'
    : t === 'float64'
      ? '0.0'
      : t === 'bool'
        ? 'false'
        : t === 'string'
          ? '""'
          : t === 'any'
            ? 'nil'
            : /^(\[\]|map)/.test(t)
              ? `${t}(nil)`
              : `${t}(0)`;
it('oferece as 339 operações no compilador tipado da campanha', () => {
  const runtime = runtimeFor('go'),
    context = validationContext('go', techs, [], false);
  expect(GAMEPLAY_OPERATIONS).toHaveLength(348);
  const misses = GAMEPLAY_OPERATIONS.flatMap(({ python: name }) => {
    const signature = JAVA_HOST_SIGNATURES[name]?.[0];
    if (!signature) return [name + ' sem assinatura'];
    const args = signature.params.map((type) => zeroOf(goApiType(type))).join(', ');
    const result = runtime.prepare({ language: 'go', code: goSource(`\t${name}(${args})`) }, context);
    return result.ok ? [] : [`${name}: ${result.diagnostics.map((d) => d.message).join(', ')}`];
  });
  expect(misses).toEqual([]);
});
it('valida e associa o código Go com os conhecimentos iniciais', () => {
  const context = validationContext('go', ['attack'], [], false);
  expect(runtimeFor('go').prepare({ language: 'go', code: GO_STARTER }, context).ok).toBe(true);
  expect(runtimeFor('go').prepare({ language: 'go', code: goSource('\tcollect()') }, context)).toMatchObject({
    ok: false,
    diagnostics: [{ kind: 'locked' }],
  });
});
it('forja os dez artefatos e equipa os modificadores pelo host Go', () => {
  const world = World.create(7).state;
  Object.assign(world, { techs, coins: 5000, introDone: true });
  const session = new Session(world, 7, 'go');
  Object.assign(session.world.chal.state, { scales: 100, fragments: 40 });
  const calls = ARTIFACTS.map(
    ({ constant, modifier }) =>
      `\tcraft_artifact(Artifact.${constant})` +
      (modifier
        ? `\n\tequip_artifact(Artifact.${constant})\n\tif a, ok := get_active_artifact(); ok {\n\t\tusados[a] = true\n\t}`
        : ''),
  );
  session.runCode(
    goSource(`\tusados := map[Artifact]bool{}\n${calls.join('\n')}\n\tfmt.Println(len(usados))`),
  );
  session.advance(20_000);
  expect(session.diagnostics).toEqual([]);
  expect([...session.world.chal.state.artifacts].sort()).toEqual(ARTIFACTS.map((entry) => entry.id).sort());
  expect(
    session
      .snapshot()
      .logs.filter((log) => log.kind === 'print')
      .at(-1)?.text,
  ).toBe(String(ARTIFACTS.filter((entry) => entry.modifier).length));
});
it('observa locais no breakpoint sem executar chamadas pelo Watch', () => {
  const world = World.create(7).state;
  world.techs = techs;
  const session = new Session(world, 7, 'go');
  const code = goSource('\tcarga := 4\n\t_ = carga\n\tattack()');
  session.setBreakpoints(codeHash(code), [{ line: 6, enabled: true }]);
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
});
it('interrompe um slice acima do limite antes de qualquer efeito', () => {
  const s = play(
    goSource(
      '\tdefer func() {\n\t\trecover()\n\t\tattack()\n\t}()\n\tdemasiado := make([]int, 1001)\n\t_ = demasiado',
    ),
  );
  expect(s.runState).toBe('ERROR');
  expect(s.diagnostics[0]?.message).toMatch(/limite|Slice/i);
  expect(s.stats.validAttacks).toBe(0);
});
it('mantém goroutines, canais e select reprodutíveis entre execuções', () => {
  const code = goSource(`\tc := make(chan int, 2)
\tdone := make(chan bool)
\tfor i := range 3 {
\t\tgo func() {
\t\t\tc <- i
\t\t\tdone <- true
\t\t}()
\t}
\tsoma := 0
\tfor range 3 {
\t\tselect {
\t\tcase v := <-c:
\t\t\tsoma = soma*10 + v
\t\t\t<-done
\t\tcase <-done:
\t\t\tsoma = soma*10 + <-c
\t\t}
\t}
\tfmt.Println(soma)
\tattack()`);
  const runs = [play(code), play(code)].map((s) =>
    s
      .snapshot()
      .logs.filter((l) => l.kind === 'print')
      .map((l) => l.text),
  );
  expect(runs[0]).toEqual(runs[1]);
  expect(runs[0]).toHaveLength(1);
});
it.each(CONTRACTS)(
  'aprova o contrato Go $id em casos públicos e ocultos',
  async (contract) => {
    const sources = [...(GO_REFERENCES[contract.id] ?? [])];
    expect(sources).toHaveLength(contract.agents);
    const report = await evaluateContract(contract, sources, {
      language: 'go',
      yieldControl: async () => {},
    });
    expect(report.verdict, JSON.stringify(report).slice(0, 1500)).toBe('APPROVED');
    expect(report.hidden.total).toBeGreaterThan(0);
    expect(report.hidden.passed).toBe(report.hidden.total);
  },
  120_000,
);
it('sobe a Torre com um Necromante novo e persiste as recompensas dos 30 andares', async () => {
  const campaign = newCampaign('Torre do Necromante', undefined, 7, 'go');
  const session = new Session(campaign.world, 7, campaign.language);
  const run = (body: string, ticks: number) => {
    session.runCode(goSource(body));
    session.advance(ticks);
    expect(session.diagnostics).toEqual([]);
    session.stop();
  };
  run('\tattack()', 500);
  expect(session.buy('collect').ok).toBe(true);
  run('\tattack()\n\tcollect()\n'.repeat(12), 4000);
  expect(session.buy('while').ok).toBe(true);
  run('\tfor {\n\t\tattack()\n\t\tcollect()\n\t}', 4000);
  expect(session.buy('arcane_academy').ok).toBe(true);
  const floors = CONTRACTS.filter((contract) => contract.floor);
  expect(floors).toHaveLength(30);
  for (const contract of floors) {
    const sources = [...GO_REFERENCES[contract.id]!];
    const verdict = await evaluateContract(contract, sources, {
      language: 'go',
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
  expect(saved.save.language).toBe('go');
  expect(saved.save.world.education?.history.every((record) => record.language === 'go')).toBe(true);
}, 180_000);
it.each([7, 11, 13])('aprova o Gênesis Aprendiz no mundo real, seed %s', async (seed) => {
  const manifest = { ...GENESIS_BOOTSTRAPS.go, seed };
  const result = await evaluateGenesis(JSON.stringify(manifest), {
    language: 'go',
    yieldControl: async () => {},
  });
  expect(result.approved, JSON.stringify(result.steps)).toBe(true);
  expect(result.manualInterventions).toBe(0);
});
it('recusa a API do jogo dentro de goroutine, mesmo por chamada indireta', () => {
  const world = World.create(7).state;
  Object.assign(world, { techs, introDone: true });
  const session = new Session(world, 7, 'go');
  session.runCode(
    goSource('\tdone := make(chan bool)\n\tgo func() {\n\t\tattack()\n\t\tdone <- true\n\t}()\n\t<-done'),
  );
  session.advance(2000);
  expect(session.diagnostics[0]).toMatchObject({
    kind: 'runtime',
    message: 'attack() só roda na goroutine principal; envie o pedido por um canal.',
  });
  expect(session.world.stats.validAttacks + session.world.stats.invalidAttacks).toBe(0);
});
