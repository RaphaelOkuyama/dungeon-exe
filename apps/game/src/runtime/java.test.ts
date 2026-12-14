import { describe, expect, it } from 'vitest';
import {
  ARTIFACTS,
  CAMPAIGN_BOSSES,
  TECHS,
  World,
  closureOf,
  createWorldState,
  emptyStats,
  generateValid,
  newGuildServices,
} from '@dungeon/engine';
import { codeHash, javaSource, runtimeFor } from '@dungeon/scripting';
import { SANDBOX_PRESET, runSandbox } from '../endgame/sandbox';
import { LabRun, replayRun, validReplay } from '../lab/labRun';
import { GuildSession } from './guildSession';
import { GAMEPLAY_OPERATIONS, createHost } from './hostApi';
import { javaScriptHost } from './javascriptHost';
import { JAVA_HOST_SIGNATURES } from './javaSignatures';
import { validationContext } from './knowledge';
import { Session } from './session';

const ALL = TECHS.map((tech) => tech.id);
const everything = (seed = 7) => {
  const state = World.create(seed).state;
  state.techs = ALL;
  return state;
};
const settle = (session: Session) => {
  for (let i = 0; i < 200 && session.runState === 'RUNNING'; i++) session.advance(50);
};

describe('Paladino no contrato real do motor', () => {
  it('repete o efeito físico do primeiro ataque Python e distingue a computação', () => {
    const run = (language: 'java' | 'python', source: string) => {
      const session = new Session(undefined, 7, language);
      session.measureAll = true;
      session.runCode(source);
      session.advance(500);
      const snapshot = session.snapshot();
      expect(snapshot.diagnostics).toEqual([]);
      expect(snapshot.runState).toBe('COMPLETED');
      return { session, snapshot };
    };
    const py = run('python', 'attack()');
    const java = run('java', javaSource('attack();', '', 'import static dungeon.Game.*;'));
    expect(java.session.executionMetrics.gameplayTicks).toBe(py.session.executionMetrics.gameplayTicks);
    expect(java.session.executionMetrics.computeTicks).toBeGreaterThan(0);
    expect(java.snapshot.world).toMatchObject({
      introDone: true,
      coins: py.snapshot.world.coins,
      jelly: py.snapshot.world.jelly,
      rng: py.snapshot.world.rng,
    });
    expect(java.session.world.cell.hp).toBe(py.session.world.cell.hp);
    expect(java.snapshot.events.map(({ type }) => type)).toEqual(py.snapshot.events.map(({ type }) => type));
  });

  const DEBUG = [
    'import static dungeon.Game.*;', //                        1
    'public class Main {', //                                  2
    '    static int dobro(int x) {', //                        3
    '        return x * 2;', //                                4
    '    }', //                                                5
    '    static int soma(int n) {', //                         6
    '        int total = 0;', //                               7
    '        for (int i = 0; i < n; i++) {', //                8
    '            total += dobro(i);', //                       9
    '        }', //                                           10
    '        return total;', //                               11
    '    }', //                                               12
    '    public static void main(String[] args) {', //        13
    '        int r = soma(3);', //                            14
    '        attack();', //                                   15
    '    }', //                                               16
    '}', //                                                   17
  ].join('\n');

  it('para em breakpoint condicional, entra, passa e sai de métodos', () => {
    const session = new Session(everything(), 7, 'java');
    session.setBreakpoints(codeHash(DEBUG), [{ line: 9, enabled: true, condition: 'i == 1' }]);
    session.runCode(DEBUG);
    settle(session);
    expect(session.runState).toBe('PAUSED');
    expect(session.line).toBe(9);
    const names = () => session.snapshot().debug!.stack.map((frame) => frame.fn);
    expect(names()).toEqual(['main', 'soma']);
    session.setBreakpoints(codeHash(DEBUG), []);
    const go = (kind: 'into' | 'over' | 'out') => {
      session.debugStep(kind, DEBUG);
      settle(session);
      return session.line;
    };
    expect(go('into')).toBe(4);
    expect(names()).toEqual(['main', 'soma', 'dobro']);
    expect(go('out')).toBe(9);
    expect(go('over')).toBe(11);
    expect(go('out')).toBe(15);
    expect(session.world.state.introDone).toBe(false);
    go('over');
    expect(session.runState).toBe('COMPLETED');
    expect(session.world.state.introDone).toBe(true);
  });

  it('cancela uma ação suspensa sem reaplicar dano', () => {
    const session = new Session(undefined, 7, 'java');
    session.runCode(javaSource('attack();\nattack();', '', 'import static dungeon.Game.*;'));
    for (let i = 0; i < 20 && !session.world.state.introDone; i++) session.advance(1);
    expect(session.world.state.introDone).toBe(true);
    expect(session.actionUntil).toBeGreaterThan(session.world.state.tick);
    session.stop();
    const world = structuredClone(session.world.state);
    session.advance(2000);
    expect(session.world.state).toEqual(world);
  });

  it('reproduz um replay Java e recusa outra versão do runtime', () => {
    const run = new LabRun(World.create(7).state, {}, 'java');
    run.command({
      kind: 'run',
      agent: 1,
      code: javaSource('attack();', '', 'import static dungeon.Game.*;'),
    });
    run.runTo(500, 50);
    run.checkpoint();
    const replay = run.replay();
    expect(validReplay(replay)).toBe(true);
    expect(replay).toMatchObject({ language: 'java', runtimeVersion: 'java-1', costModel: 'java-ast-1' });
    expect(replayRun(replay).check.ok).toBe(true);
    expect(replayRun({ ...replay, runtimeVersion: 'java-0' }).check).toMatchObject({
      ok: false,
      reason: 'incompatível',
    });
    expect(replayRun(replay).run.world.state).toEqual(run.world.state);
  });

  it('recusa programa forjado e técnicas bloqueadas antes de agir', () => {
    const runtime = runtimeFor('java');
    const context = validationContext('java', ['attack', 'variables'], [], false);
    expect(
      runtime.prepare(
        { code: javaSource('collect();', '', 'import static dungeon.Game.*;'), language: 'java' },
        context,
      ),
    ).toMatchObject({ ok: false, diagnostics: [{ kind: 'locked' }] });
    const prepared = runtime.prepare(
      { code: javaSource('attack();', '', 'import static dungeon.Game.*;'), language: 'java' },
      context,
    );
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    const world = World.create(7);
    const host = javaScriptHost(
      createHost(world, emptyStats(), () => undefined),
      world,
      new Set(),
    );
    expect(() => runtime.createExecution({ ...prepared.program }, host)).toThrow(/incompatível/);
    expect(runtime.createExecution(prepared.program, host).next()).toMatchObject({ done: false });
  });

  it('mexer num array devolvido pela API não altera o mundo', () => {
    const run = new LabRun(everything(), {}, 'java');
    run.command({
      kind: 'run',
      agent: 1,
      code: javaSource(
        'int[] p = get_position();\np[0] = 99;\nassert_equal(get_position()[0], 0);\nassert_true(get_position() != get_position());',
      ),
    });
    run.runTo(2000);
    expect(run.guild.primary.diagnostics).toEqual([]);
    expect(run.asserts.map((entry) => entry.ok)).toEqual([true, true]);
    expect(run.world.state.x).toBe(0);
  });

  it('memória da guilda devolve Integer, Long, Double e cópias de sequências', () => {
    const state = everything();
    state.guild = {
      name: 'Companhia',
      primaryName: 'A',
      primaryRole: '',
      primaryBusyUntil: 0,
      members: [],
      services: newGuildServices(),
    };
    const guild = new GuildSession(state, 'Aventureiro', 'java');
    guild.run(
      1,
      javaSource(`shared_set("a", 5); print(shared_get("a") instanceof Integer);
shared_set("b", 5000000000L); print(shared_get("b") instanceof Long);
shared_set("c", 1.5); print(shared_get("c") instanceof Double);
int[] par = {1, 2}; shared_set("d", par); par[0] = 9;
List<Object> lido = (List<Object>) shared_get("d"); print(lido.get(0));`),
    );
    guild.advance(2000);
    const { primary } = guild;
    expect(primary.diagnostics).toEqual([]);
    const printed = primary.snapshot().logs.filter((log) => log.kind === 'print');
    expect(printed.map((log) => log.text)).toEqual(['true', 'true', 'true', '1']);
  });

  it('erro de tipo na última linha impede a primeira ação', () => {
    const session = new Session(everything(), 7, 'java');
    session.runCode(javaSource('attack();\nint n = "texto";'));
    session.advance(500);
    expect(session.diagnostics[0]?.line).toBe(7);
    expect(session.world.state.introDone).toBe(false);
  });
});

it('alcança cada uma das 339 operações com argumentos do tipo declarado', () => {
  /** Valor sintaticamente válido para cada tipo da assinatura; o host decide se a ação cabe no contexto. */
  const sample = (type: string): string => {
    if (['int', 'long', 'Integer', 'Long', 'Object'].includes(type)) return '1';
    if (type === 'double' || type === 'Number') return '1.0';
    if (type === 'boolean') return 'true';
    if (type === 'String') return '"a"';
    return `(${type}) null`;
  };
  const rejected: string[] = [];
  for (const op of GAMEPLAY_OPERATIONS) {
    const session = new Session(everything(), 7, 'java');
    const overloads = JAVA_HOST_SIGNATURES[op.python]!;
    const params = overloads[0]!.params;
    session.runCode(javaSource(`${op.python}(${params.map(sample).join(', ')});`));
    session.advance(50);
    // Só recusas do host (contexto, recurso, argumento) são aceitas; as demais são do compilador.
    const problem = session.diagnostics[0];
    if (
      problem &&
      (problem.kind !== 'action' || /não existe no jogo|indisponível neste perfil/.test(problem.message))
    )
      rejected.push(`${op.python}: ${problem.kind} ${problem.message}`);
  }
  expect(GAMEPLAY_OPERATIONS.length).toBe(339);
  expect(rejected).toEqual([]);
});

describe('sistemas do endgame por código Java', () => {
  it('forja os dez artefatos e equipa cada modificador', () => {
    const state = everything();
    Object.assign(state, { coins: 5000, introDone: true });
    const session = new Session(state, 7, 'java');
    Object.assign(session.world.chal.state, { scales: 100, fragments: 40 });
    session.runCode(
      javaSource(
        ARTIFACTS.map(
          (artifact) =>
            `craft_artifact(Artifact.${artifact.constant});${artifact.modifier ? ` equip_artifact(Artifact.${artifact.constant}); ativos.add(get_active_artifact());` : ''}`,
        ).join('\n') + '\nprint(ativos.size());',
        '    static Set<Artifact> ativos = new HashSet<>();',
      ),
    );
    session.advance(20_000);
    expect(session.diagnostics).toEqual([]);
    expect(ARTIFACTS).toHaveLength(10);
    expect([...session.world.chal.state.artifacts].sort()).toEqual(ARTIFACTS.map((a) => a.id).sort());
    const printed = session.snapshot().logs.filter((log) => log.kind === 'print');
    expect(printed.at(-1)?.text).toBe(String(ARTIFACTS.filter((a) => a.modifier).length));
  });

  it('entra no Abismo, lê os modificadores e recua sem receber o pendente', () => {
    const state = createWorldState(7);
    state.introDone = true;
    state.techs = [...new Set([...closureOf('abyss_portal'), ...closureOf('lists')])];
    const crypt = generateValid('crypt', 'crypt', 7).site!;
    crypt.completed = 1;
    state.dun.sites['crypt'] = crypt;
    for (const id of CAMPAIGN_BOSSES)
      state.encMeta.done[id] = {
        state: 'VICTORY',
        wins: 1,
        defeats: 0,
        claimed: true,
        best: null,
        last: null,
      };
    const session = new Session(state, 7, 'java');
    expect(session.world.endgame.conclude()).toBe(true);
    const coins = session.world.state.coins;
    session.runCode(
      javaSource(
        'if (enter_abyss()) { Integer d = get_abyss_depth(); String[] m = get_abyss_modifiers(); leave_dungeon(); }',
      ),
    );
    settle(session);
    expect(session.diagnostics).toEqual([]);
    expect(session.world.state.endgame?.history[0]).toMatchObject({ mode: 'abyss', result: 'abandoned' });
    expect(session.world.state.coins).toBe(coins);
  });

  it('mede uma prova do editor com agentes Java e recusa a de outra linguagem', () => {
    const authoring = { ...SANDBOX_PRESET, language: 'java' };
    const code = javaSource('for (int n = 0; n < 3; n++) move(East);');
    expect(runSandbox(JSON.stringify(authoring), [code, code]).status).toBe('PASSED');
    expect(() => runSandbox(JSON.stringify(SANDBOX_PRESET), [code, code])).not.toThrow();
    expect(runSandbox(JSON.stringify(SANDBOX_PRESET), [code, code]).status).not.toBe('PASSED');
  });
});
