import { expect, it } from 'vitest';
import { ARTIFACTS, TECHS, World } from '@dungeon/engine';
import {
  C_STARTER,
  cApiType,
  cEnumerator,
  cPrototype,
  cSource,
  codeHash,
  runtimeFor,
} from '@dungeon/scripting';
import { CONTRACTS } from '../education/catalog';
import { C_REFERENCES } from '../education/cReferences';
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
  const session = new Session(world.state, 7, 'c');
  session.runCode(code);
  session.advance(steps);
  return session;
}
const prints = (s: Session) =>
  s
    .snapshot()
    .logs.filter((l) => l.kind === 'print')
    .map((l) => l.text);

it('executa o primeiro ataque do Guardião pelo host real e conserva a linguagem do save', () => {
  const save = newCampaign('Guardião', undefined, 7, 'c');
  expect(save.language).toBe('c');
  expect(save.code.trim()).toBe(C_STARTER.trim());
  const s = new Session(save.world, 7, 'c');
  s.runCode(save.code);
  s.advance(300);
  expect(s.diagnostics).toEqual([]);
  expect(s.world.state.introDone).toBe(true);
  const parsed = parseSave({ ...save, world: s.world.state });
  expect(parsed.ok).toBe(true);
  if (parsed.ok) expect(parsed.save.language).toBe('c');
});
it('registra e reproduz a execução C no laboratório', () => {
  const lab = new LabRun(World.create(7).state, {}, 'c');
  lab.command({ kind: 'run', agent: 1, code: C_STARTER });
  lab.runTo(500, 100);
  lab.checkpoint();
  const replay = lab.replay();
  expect(replay).toMatchObject({ language: 'c', runtimeVersion: 'c-1', costModel: 'c-ast-1' });
  expect(replayRun(replay).check.ok).toBe(true);
  expect(replayRun({ ...replay, costModel: 'c-ast-0' }).check.ok).toBe(false);
});
it('usa sensores, enumeradores, ponteiro de saída e coordenadas da API', () => {
  const s = play(
    cSource(`    IntArray pos = get_position();
    printf("%d %d\\n", pos.len, get_gold() >= 0);
    int hp = -1;
    bool ok = get_ally_health(9, &hp);
    printf("aliado %d %d\\n", hp, ok);
    int x = pos.items[0];
    move(EAST);
    printf("%d %d\\n", get_position().items[0] != x, NORTH == 0);
    attack();
    collect();`),
  );
  expect(s.diagnostics).toEqual([]);
  expect(prints(s)).toEqual(expect.arrayContaining(['2 1', 'aliado -1 0', '0 1']));
});
it.each([
  ['tipagem', '    attack();\n    int x = "texto";'],
  ['cabeçalho fora do perfil', '    attack();\n    system("ls");'],
  ['função inexistente', '    attack();\n    socket(1, 2, 3);'],
  ['texto como direção', '    attack();\n    move("leste");'],
])('recusa %s antes de qualquer ação', (name, body) => {
  const s = play(cSource(body));
  expect(s.runState, name).toBe('ERROR');
  expect(s.world.state.introDone).toBe(false);
});

/** Argumentos zero de cada tipo C da API: estruturas por variável zerada, ponteiros nulos. */
function zeroCall(name: string, params: readonly string[], result: string) {
  const decls: string[] = [];
  const args = params.map((type, i) => {
    const t = cApiType(type, 'param');
    if (t.endsWith('*')) return 'NULL';
    if (/Array$|Grid3?$|^Value(Map)?$/.test(t)) {
      decls.push(`${t} z${i} = {0};`);
      return `z${i}`;
    }
    return t === 'bool' ? 'false' : t === 'double' ? '0.0' : t === 'int' || t === 'long' ? '0' : `(${t})0`;
  });
  const out = /(\w[\w ]*?) \*out\)$/.exec(cPrototype(name, { params, result }))?.[1];
  if (out) {
    decls.push(`${out} r;`);
    args.push('&r');
  }
  return `    ${decls.join(' ')} ${name}(${args.join(', ')});`;
}
it('oferece as 339 operações no verificador tipado da campanha', () => {
  const runtime = runtimeFor('c'),
    context = validationContext('c', techs, [], false);
  expect(GAMEPLAY_OPERATIONS).toHaveLength(348);
  const misses = GAMEPLAY_OPERATIONS.flatMap(({ python: name }) => {
    const signature = JAVA_HOST_SIGNATURES[name]?.[0];
    if (!signature) return [name + ' sem assinatura'];
    const code = cSource(zeroCall(name, signature.params, signature.result));
    const result = runtime.prepare({ language: 'c', code }, context);
    return result.ok ? [] : [`${name}: ${result.diagnostics.map((d) => d.message).join(', ')}`];
  });
  expect(misses).toEqual([]);
});
it('valida e associa o código C com os conhecimentos iniciais', () => {
  const context = validationContext('c', ['attack'], [], false);
  expect(runtimeFor('c').prepare({ language: 'c', code: C_STARTER }, context).ok).toBe(true);
  expect(runtimeFor('c').prepare({ language: 'c', code: cSource('    collect();') }, context)).toMatchObject({
    ok: false,
    diagnostics: [{ kind: 'locked' }],
  });
});
it('forja os dez artefatos e equipa os modificadores pelo host C', () => {
  const world = World.create(7).state;
  Object.assign(world, { techs, coins: 5000, introDone: true });
  const session = new Session(world, 7, 'c');
  Object.assign(session.world.chal.state, { scales: 100, fragments: 40 });
  const calls = ARTIFACTS.map(({ constant, modifier }) => {
    const id = cEnumerator('Artifact', constant);
    return (
      `    craft_artifact(${id});` +
      (modifier
        ? `\n    equip_artifact(${id});\n    if (get_active_artifact(&ativo)) usados[ativo] = true;`
        : '')
    );
  });
  session.runCode(
    cSource(
      `    bool usados[64] = {false};\n    Artifact ativo;\n${calls.join('\n')}\n    int n = 0;\n    for (int i = 0; i < 64; i++) n += usados[i];\n    printf("%d\\n", n);`,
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
  const session = new Session(world, 7, 'c');
  const code = cSource('    int carga = 4;\n    attack();');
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
it('interrompe uma alocação acima do orçamento antes de qualquer efeito', () => {
  const s = play(cSource('    char *demasiado = malloc(2000000);\n    demasiado[0] = 1;\n    attack();'));
  expect(s.runState).toBe('ERROR');
  expect(s.diagnostics[0]?.message).toMatch(/memória|limite/i);
  expect(s.stats.validAttacks).toBe(0);
});
it('mantém ponteiros e heap reprodutíveis entre execuções', () => {
  const code = cSource(
    `    No *lista = NULL;
    for (int i = 0; i < 5; i++) {
        No *n = malloc(sizeof(No));
        n->v = i * i;
        n->prox = lista;
        lista = n;
    }
    int soma = 0;
    while (lista != NULL) {
        No *n = lista;
        soma = soma * 3 + n->v;
        lista = n->prox;
        free(n);
    }
    printf("%d\\n", soma);
    attack();`,
    'typedef struct No {\n    int v;\n    struct No *prox;\n} No;',
  );
  const runs = [play(code), play(code)].map(prints);
  expect(runs[0]).toEqual(runs[1]);
  expect(runs[0]).toHaveLength(1);
});
it.each(CONTRACTS)(
  'aprova o contrato C $id em casos públicos e ocultos',
  async (contract) => {
    const sources = [...(C_REFERENCES[contract.id] ?? [])];
    expect(sources).toHaveLength(contract.agents);
    const report = await evaluateContract(contract, sources, {
      language: 'c',
      yieldControl: async () => {},
    });
    expect(report.verdict, JSON.stringify(report).slice(0, 1500)).toBe('APPROVED');
    expect(report.hidden.total).toBeGreaterThan(0);
    expect(report.hidden.passed).toBe(report.hidden.total);
  },
  120_000,
);
it('sobe a Torre com um Guardião novo e persiste as recompensas dos 30 andares', async () => {
  const campaign = newCampaign('Torre do Guardião', undefined, 7, 'c');
  const session = new Session(campaign.world, 7, campaign.language);
  const run = (body: string, ticks: number) => {
    session.runCode(cSource(body));
    session.advance(ticks);
    expect(session.diagnostics).toEqual([]);
    session.stop();
  };
  run('    attack();', 500);
  expect(session.buy('collect').ok).toBe(true);
  run('    attack();\n    collect();\n'.repeat(12), 4000);
  expect(session.buy('while').ok).toBe(true);
  run('    while (true) {\n        attack();\n        collect();\n    }', 4000);
  expect(session.buy('arcane_academy').ok).toBe(true);
  const floors = CONTRACTS.filter((contract) => contract.floor);
  expect(floors).toHaveLength(30);
  for (const contract of floors) {
    const sources = [...C_REFERENCES[contract.id]!];
    const verdict = await evaluateContract(contract, sources, {
      language: 'c',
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
  expect(saved.save.language).toBe('c');
  expect(saved.save.world.education?.history.every((record) => record.language === 'c')).toBe(true);
}, 180_000);
it.each([7, 11, 13])('aprova o Gênesis Aprendiz no mundo real, seed %s', async (seed) => {
  const manifest = { ...GENESIS_BOOTSTRAPS.c, seed };
  const result = await evaluateGenesis(JSON.stringify(manifest), {
    language: 'c',
    yieldControl: async () => {},
  });
  expect(result.approved, JSON.stringify(result.steps)).toBe(true);
  expect(result.manualInterventions).toBe(0);
});
