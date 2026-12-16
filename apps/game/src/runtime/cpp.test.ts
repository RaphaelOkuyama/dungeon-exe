import { expect, it } from 'vitest';
import { ARTIFACTS, TECHS, World } from '@dungeon/engine';
import { CPP_STARTER, cppApiType, cppEnumerator, cppSource, codeHash, runtimeFor } from '@dungeon/scripting';
import { CONTRACTS } from '../education/catalog';
import { CPP_REFERENCES } from '../education/cppReferences';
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
  const session = new Session(world.state, 7, 'cpp');
  session.runCode(code);
  session.advance(steps);
  return session;
}
const prints = (s: Session) =>
  s
    .snapshot()
    .logs.filter((l) => l.kind === 'print')
    .map((l) => l.text);

it('executa o primeiro ataque do Arquimago pelo host real e conserva a linguagem do save', () => {
  const save = newCampaign('Arquimago', undefined, 7, 'cpp');
  expect(save.language).toBe('cpp');
  expect(save.code.trim()).toBe(CPP_STARTER.trim());
  const s = new Session(save.world, 7, 'cpp');
  s.runCode(save.code);
  s.advance(300);
  expect(s.diagnostics).toEqual([]);
  expect(s.world.state.introDone).toBe(true);
  const parsed = parseSave({ ...save, world: s.world.state });
  expect(parsed.ok).toBe(true);
  if (parsed.ok) expect(parsed.save.language).toBe('cpp');
});
it('registra e reproduz a execução C++ no laboratório', () => {
  const lab = new LabRun(World.create(7).state, {}, 'cpp');
  lab.command({ kind: 'run', agent: 1, code: CPP_STARTER });
  lab.runTo(500, 100);
  lab.checkpoint();
  const replay = lab.replay();
  expect(replay).toMatchObject({ language: 'cpp', runtimeVersion: 'cpp-1', costModel: 'cpp-ast-1' });
  expect(replayRun(replay).check.ok).toBe(true);
  expect(replayRun({ ...replay, costModel: 'cpp-ast-0' }).check.ok).toBe(false);
});
it('usa sensores, enum class, std::optional e coordenadas da API', () => {
  const s = play(
    cppSource(`    std::vector<int> pos = get_position();
    std::cout << pos.size() << " " << (get_gold() >= 0) << "\\n";
    auto hp = get_ally_health(9);
    std::cout << "aliado " << hp.value_or(-1) << " " << hp.has_value() << "\\n";
    int x = pos[0];
    move(East);
    std::cout << (get_position()[0] != x) << " " << (get_resource(Resource::Gelatin) >= 0) << "\\n";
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
  const s = play(cppSource(body));
  expect(s.runState, name).toBe('ERROR');
  expect(s.world.state.introDone).toBe(false);
});

/** Argumentos neutros de cada tipo C++ da API. */
function zeroCall(name: string, params: readonly string[]) {
  const args = params.map((type) => {
    const t = cppApiType(type, 'param');
    if (t.startsWith('std::vector') || t.startsWith('std::map')) return '{}';
    if (t.startsWith('std::optional')) return 'std::nullopt';
    if (t === 'const std::string&') return '""';
    if (t === 'const Value&') return 'Value()';
    return t === 'bool'
      ? 'false'
      : t === 'double'
        ? '0.0'
        : t === 'int' || t === 'long'
          ? '0'
          : `static_cast<${t}>(0)`;
  });
  return `    ${name}(${args.join(', ')});`;
}
it('oferece as 339 operações no verificador tipado da campanha', () => {
  const runtime = runtimeFor('cpp'),
    context = validationContext('cpp', techs, [], false);
  expect(GAMEPLAY_OPERATIONS).toHaveLength(339);
  const misses = GAMEPLAY_OPERATIONS.flatMap(({ python: name }) => {
    const signature = JAVA_HOST_SIGNATURES[name]?.[0];
    if (!signature) return [name + ' sem assinatura'];
    const code = cppSource(zeroCall(name, signature.params));
    const result = runtime.prepare({ language: 'cpp', code }, context);
    return result.ok ? [] : [`${name}: ${result.diagnostics.map((d) => d.message).join(', ')}`];
  });
  expect(misses).toEqual([]);
});
it('valida e associa o código C++ com os conhecimentos iniciais', () => {
  const context = validationContext('cpp', ['attack'], [], false);
  expect(runtimeFor('cpp').prepare({ language: 'cpp', code: CPP_STARTER }, context).ok).toBe(true);
  expect(
    runtimeFor('cpp').prepare({ language: 'cpp', code: cppSource('    collect();') }, context),
  ).toMatchObject({
    ok: false,
    diagnostics: [{ kind: 'locked' }],
  });
});
it('forja os dez artefatos e equipa os modificadores pelo host C++', () => {
  const world = World.create(7).state;
  Object.assign(world, { techs, coins: 5000, introDone: true });
  const session = new Session(world, 7, 'cpp');
  Object.assign(session.world.chal.state, { scales: 100, fragments: 40 });
  const calls = ARTIFACTS.map(({ constant, modifier }) => {
    const id = cppEnumerator('Artifact', constant);
    return (
      `    craft_artifact(${id});` +
      (modifier
        ? `\n    equip_artifact(${id});\n    if (auto ativo = get_active_artifact()) usados.insert(static_cast<int>(*ativo));`
        : '')
    );
  });
  session.runCode(
    cppSource(`    std::set<int> usados;\n${calls.join('\n')}\n    std::cout << usados.size() << "\\n";`),
  );
  session.advance(20_000);
  expect(session.diagnostics).toEqual([]);
  expect([...session.world.chal.state.artifacts].sort()).toEqual(ARTIFACTS.map((entry) => entry.id).sort());
  expect(prints(session).at(-1)).toBe(String(ARTIFACTS.filter((entry) => entry.modifier).length));
});
it('observa locais no breakpoint sem executar chamadas pelo Watch', () => {
  const world = World.create(7).state;
  world.techs = techs;
  const session = new Session(world, 7, 'cpp');
  const code = cppSource('    int carga = 4;\n    attack();');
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
it('detecta delete duplo antes de qualquer efeito seguinte', () => {
  const s = play(cppSource('    int* p = new int(1);\n    delete p;\n    delete p;\n    attack();'));
  expect(s.runState).toBe('ERROR');
  expect(s.diagnostics[0]?.message).toMatch(/delete duplo/);
  expect(s.stats.validAttacks).toBe(0);
});
it('mantém objetos, heap e destrutores reprodutíveis entre execuções', () => {
  const code = cppSource(
    `    No* lista = nullptr;
    for (int i = 0; i < 5; i++) lista = new No{i * i, lista};
    int soma = 0;
    while (lista != nullptr) {
        No* n = lista;
        soma = soma * 3 + n->v;
        lista = n->prox;
        delete n;
    }
    {
        Guarda g;
    }
    std::cout << soma << "\\n";
    attack();`,
    'struct No {\n    int v;\n    No* prox;\n};\n\nstruct Guarda {\n    ~Guarda() { std::cout << "liberado\\n"; }\n};',
  );
  const runs = [play(code), play(code)].map(prints);
  expect(runs[0]).toEqual(runs[1]);
  expect(runs[0]).toHaveLength(2);
});
it.each(CONTRACTS)(
  'aprova o contrato C++ $id em casos públicos e ocultos',
  async (contract) => {
    const sources = [...(CPP_REFERENCES[contract.id] ?? [])];
    expect(sources).toHaveLength(contract.agents);
    const report = await evaluateContract(contract, sources, {
      language: 'cpp',
      yieldControl: async () => {},
    });
    expect(report.verdict, JSON.stringify(report).slice(0, 1500)).toBe('APPROVED');
    expect(report.hidden.total).toBeGreaterThan(0);
    expect(report.hidden.passed).toBe(report.hidden.total);
  },
  120_000,
);
it('sobe a Torre com um Arquimago novo e persiste as recompensas dos 30 andares', async () => {
  const campaign = newCampaign('Torre do Arquimago', undefined, 7, 'cpp');
  const session = new Session(campaign.world, 7, campaign.language);
  const run = (body: string, ticks: number) => {
    session.runCode(cppSource(body));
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
    const sources = [...CPP_REFERENCES[contract.id]!];
    const verdict = await evaluateContract(contract, sources, {
      language: 'cpp',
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
  expect(saved.save.language).toBe('cpp');
  expect(saved.save.world.education?.history.every((record) => record.language === 'cpp')).toBe(true);
}, 180_000);
it.each([7, 11, 13])(
  'aprova o Gênesis Aprendiz no mundo real, seed %s',
  async (seed) => {
    const manifest = { ...GENESIS_BOOTSTRAPS.cpp, seed };
    const result = await evaluateGenesis(JSON.stringify(manifest), {
      language: 'cpp',
      yieldControl: async () => {},
    });
    expect(result.approved, JSON.stringify(result.steps)).toBe(true);
  },
  120_000,
);
