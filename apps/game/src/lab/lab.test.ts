import { describe, expect, it } from 'vitest';
import { TECHS, createWorldState } from '@dungeon/engine';
import { GuildSession } from '../runtime/guildSession';
import { Session } from '../runtime/session';
import { codeHash } from '../runtime/debugger';
import { SCENARIOS, buildScenario, copyCampaign } from './scenarios';
import { LabRun, replayRun, stateHash, validReplay, ENGINE_TAG } from './labRun';
import {
  compareVariants,
  discoverTests,
  growth,
  runIntegration,
  runUnitTests,
  stats,
  testSource,
} from './testing';

const L = (...l: string[]) => l.join('\n');

describe('cenários', () => {
  it('todos constroem mundos válidos e independentes', () => {
    for (const sc of SCENARIOS) {
      const a = buildScenario(sc.id, { seed: 3 });
      const b = buildScenario(sc.id, { seed: 3 });
      expect(a).not.toBe(b);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b)); // mesma semente, mesmo estado
      const g = new GuildSession(a);
      expect(g.world.state.tick).toBe(a.tick);
    }
  });
  it('parâmetros fora dos limites são cortados', () => {
    const w = buildScenario('concurrency', { seed: 1, agents: 999, arena: 99 });
    expect(w.guild!.members.length).toBe(31);
  });
});

describe('isolamento', () => {
  const campaign = () => {
    const st = createWorldState(5);
    st.techs = TECHS.map((t) => t.id);
    st.introDone = true;
    st.coins = 100;
    return st;
  };
  it('laboratório não altera o estado, o RNG nem o save da campanha', () => {
    const real = new GuildSession(campaign());
    const before = JSON.stringify(real.world.state);
    const copy = copyCampaign(real.world.state, 77);
    expect(copy.ok).toBe(true);
    if (!copy.ok) return;
    expect(copy.state.rng).not.toBe(real.world.state.rng); // sem oráculo de sorteios
    const run = new LabRun(copy.state);
    run.command({ kind: 'run', agent: 1, code: 'while True:\n    attack()\n    collect()' });
    run.runTo(run.tick + 20_000);
    expect(run.world.state.coins).toBeGreaterThan(100);
    expect(JSON.stringify(real.world.state)).toBe(before);
    expect(run.world.state).not.toBe(real.world.state);
    // nenhuma referência compartilhada: mexer na cópia não toca o original
    run.world.state.hero.hp = 1;
    expect(real.world.state.hero.hp).not.toBe(1);
  });
  it('recusa copiar a campanha com alguém na masmorra', () => {
    const st = campaign();
    st.dun = { ...st.dun, active: 'crypt-1' } as typeof st.dun;
    expect(copyCampaign(st, 1).ok).toBe(false);
  });
  it('funções do laboratório não existem na campanha', () => {
    const s = new Session(campaign());
    // um script com test_* valida e roda; só a CHAMADA falha, com mensagem clara
    s.runCode('def test_x():\n    assert_equal(1, 1)\nattack()');
    s.advance(500);
    expect(s.runState).toBe('COMPLETED');
    s.runCode('assert_equal(1, 1)');
    s.advance(10);
    expect(s.runState).toBe('ERROR');
    expect(s.diagnostics[0]!.message).toMatch(/só existe no Laboratório/);
  });
});

const CALC = L(
  'def dano(ataque, defesa):',
  '    return ataque - defesa',
  'def test_dano():',
  '    assert_equal(dano(20, 5), 15)',
  'def test_minimo():',
  '    assert_true(dano(3, 5) >= 0)',
  'def test_quebra():',
  '    x = 1 / 0',
  'def test_infinito():',
  '    while True:',
  '        pass',
  'while True:',
  '    attack()',
);

describe('testes unitários', () => {
  const world = () => buildScenario('collections', { seed: 1 });
  it('descobre test_* e ignora o programa principal', () => {
    expect(discoverTests(CALC).names).toEqual(['test_dano', 'test_minimo', 'test_quebra', 'test_infinito']);
    const src = testSource(CALC, 'test_dano');
    expect(src.split('\n')[11]).toBe(''); // while True do nível superior foi apagado
    expect(src.split('\n')[1]).toBe('    return ataque - defesa'); // numeração preservada
  });
  it('classifica PASSED, FAILED, ERROR e TIMEOUT', () => {
    const r = runUnitTests(CALC, world, { budget: { ticks: 5000, instructions: 5000 } });
    const by = Object.fromEntries(r.results.map((x) => [x.name, x]));
    expect(by['test_dano']!.status).toBe('PASSED');
    expect(by['test_minimo']).toMatchObject({
      status: 'FAILED',
      line: 6,
      expected: 'verdadeiro',
      actual: 'False',
    });
    expect(by['test_quebra']).toMatchObject({ status: 'ERROR', line: 8 });
    expect(by['test_infinito']!.status).toBe('TIMEOUT');
    expect(r.version).toBe(codeHash(CALC));
  });
  it('corrigir a função faz o teste passar (regressão)', () => {
    const fixed = CALC.replace('    return ataque - defesa', '    return max(0, ataque - defesa)');
    const r = runUnitTests(fixed, world, { budget: { ticks: 5000, instructions: 5000 } });
    expect(r.results.find((x) => x.name === 'test_minimo')!.status).toBe('PASSED');
  });
  it('cada teste tem estado próprio (globais não vazam)', () => {
    const code = L(
      'lista = []',
      'def test_a():',
      '    lista.append(1)',
      '    assert_equal(len(lista), 1)',
      'def test_b():',
      '    lista.append(2)',
      '    assert_equal(len(lista), 1)',
    );
    const r = runUnitTests(code, world);
    expect(r.results.map((x) => x.status)).toEqual(['PASSED', 'PASSED']);
  });
  it('cancelamento', () => {
    const r = runUnitTests(CALC, world, { isCancelled: () => true });
    expect(r.results.every((x) => x.status === 'CANCELLED')).toBe(true);
  });
});

describe('integração e concorrência', () => {
  it('asserções sobre métricas autoritativas', () => {
    const farm = 'while True:\n    attack()\n    collect()';
    const ok = runIntegration(
      { id: 'f', seed: 2, world: () => buildScenario('slime', { seed: 2 }) },
      [farm],
      [
        { metric: 'coinsGained', op: '>=', value: 10 },
        { metric: 'errors', op: '==', value: 0 },
      ],
      { budget: { ticks: 30_000 } },
    );
    expect(ok.status).toBe('PASSED');
    const bad = runIntegration(
      { id: 'f', seed: 2, world: () => buildScenario('slime', { seed: 2 }) },
      [farm],
      [{ metric: 'coinsGained', op: '>=', value: 1e9 }],
      { budget: { ticks: 30_000 } },
    );
    expect(bad.status).toBe('FAILED');
    expect(bad.checks[0]!.ok).toBe(false);
  });

  const world2 = () => buildScenario('concurrency', { seed: 4, agents: 2 });
  it('contador: leitura+escrita perde atualizações; atômico não', () => {
    const racy = L(
      'for i in range(50):',
      '    v = shared_get("c")',
      '    if v == None:',
      '        v = 0',
      '    wait(3)',
      '    shared_set("c", v + 1)',
    );
    const atomic = L('for i in range(50):', '    atomic_add("c", 1)', '    wait(3)');
    const r1 = runIntegration(
      { id: 'racy', seed: 4, world: world2 },
      [racy, racy],
      [{ metric: 'shared:c', op: '==', value: 100 }],
      { until: 'done' },
    );
    const r2 = runIntegration(
      { id: 'atomic', seed: 4, world: world2 },
      [atomic, atomic],
      [{ metric: 'shared:c', op: '==', value: 100 }],
      { until: 'done' },
    );
    expect(r1.status).toBe('FAILED');
    expect(r1.checks[0]!.actual).toBeLessThan(100);
    expect(r2.status).toBe('PASSED');
  });
  it('deadlock: ciclo confirmado e prazo de espera recupera', () => {
    const a = L('acquire_lock("ossos", 400)', 'wait(40)', 'print(acquire_lock("cristal", 200))');
    const b = L('acquire_lock("cristal", 400)', 'wait(40)', 'print(acquire_lock("ossos", 200))');
    const run = new LabRun(world2());
    run.command({ kind: 'run', agent: 1, code: a });
    run.command({ kind: 'run', agent: 2, code: b });
    run.guild.setDiagnostics(true);
    run.runTo(run.tick + 80);
    const d = run.guild.diagnose();
    expect(d.waits.cycles.length).toBe(1);
    expect(d.waits.findings.filter((f) => f.kind === 'deadlock').length).toBe(2);
    run.runTo(run.tick + 1000);
    expect(run.guild.members.every((m) => m.session.runState === 'COMPLETED')).toBe(true);
    expect(run.guild.diagnose().waits.cycles.length).toBe(0);
  });
});

describe('estatística e benchmarks', () => {
  it('média, mediana, desvio e percentis só com n ≥ 10', () => {
    expect(stats([1, 2, 3, 4])).toMatchObject({ n: 4, mean: 2.5, median: 2.5, min: 1, max: 4 });
    expect(stats([1, 2, 3, 4])!.p90).toBeUndefined();
    expect(stats(Array.from({ length: 10 }, (_, i) => i))!.p90).toBeCloseTo(8.1);
    expect(stats([])).toBeNull();
  });
  it('compara versões nas mesmas sementes e conta falhas', () => {
    const simple = 'while True:\n    attack()\n    collect()\n    move(East)';
    const sensors = 'while True:\n    if enemy_nearby():\n        attack()\n    collect()\n    move(East)';
    const broken = 'x = 1 / 0';
    const rep = compareVariants(
      'patrol',
      (seed) => buildScenario('patrol', { seed }),
      [
        { label: 'simples', code: simple },
        { label: 'sensores', code: sensors },
        { label: 'quebrado', code: broken },
      ],
      [1, 2, 3],
      20_000,
      ['coinsGained', 'emptyAttacks'],
    );
    expect(rep.rows).toHaveLength(9);
    const q = rep.summary.find((s) => s.variant === 'quebrado')!;
    expect(q.errors).toBe(3);
    expect(q.stats['coinsGained']).toBeNull();
    const s = rep.summary.find((x) => x.variant === 'sensores')!;
    expect(s.ok).toBe(3);
    expect(s.stats['emptyAttacks']!.max).toBe(0);
    // mesmas sementes: repetir dá o mesmo resultado
    const again = compareVariants(
      'patrol',
      (seed) => buildScenario('patrol', { seed }),
      [{ label: 'simples', code: simple }],
      [1, 2, 3],
      20_000,
      ['coinsGained'],
    );
    expect(again.rows.map((r) => r.metrics['coinsGained'])).toEqual(
      rep.rows.filter((r) => r.variant === 'simples').map((r) => r.metrics['coinsGained']),
    );
  });
  it('crescimento medido: linear x quadrático', () => {
    const lin = L('n = lab_param("n")', 's = 0', 'for i in range(n):', '    s += i');
    const quad = L(
      'n = lab_param("n")',
      's = 0',
      'for i in range(n):',
      '    for j in range(n):',
      '        s += 1',
    );
    const w = () => buildScenario('collections', { seed: 1 });
    const a = growth(lin, w, [10, 20, 40, 80]);
    const b = growth(quad, w, [10, 20, 40, 80]);
    expect(a.points.every((p) => p.status === 'PASSED')).toBe(true);
    expect(a.slope!).toBeGreaterThan(0.8);
    expect(a.slope!).toBeLessThan(1.2);
    expect(b.slope!).toBeGreaterThan(1.7);
    expect(b.reading).toMatch(/não prova/);
  });
  it('trace_value guarda valores reais e limitados', () => {
    const run = new LabRun(buildScenario('collections', { seed: 1 }));
    run.command({
      kind: 'run',
      agent: 1,
      code: L('fila = []', 'for i in range(5):', '    fila.append(i)', '    trace_value("fila", fila)'),
    });
    run.runTo(run.tick + 1000);
    expect(run.trace).toHaveLength(5);
    expect(run.trace[4]!.value.text).toBe('[0, 1, 2, 3, 4]');
  });
});

describe('replays e depuração temporal', () => {
  const A = L(
    'n = 0',
    'while n < 30:',
    '    atomic_add("c", 1)',
    '    attack()',
    '    collect()',
    '    n += 1',
  );
  const B = L('m = 0', 'while m < 30:', '    atomic_add("c", 10)', '    move(East)', '    m += 1');
  const record = () => {
    const run = new LabRun(buildScenario('concurrency', { seed: 9, agents: 2 }));
    run.command({ kind: 'run', agent: 1, code: A });
    run.command({ kind: 'run', agent: 2, code: B });
    run.runTo(run.tick + 1500, 500);
    run.command({ kind: 'stop', agent: 2 }); // comando externo no meio
    run.runTo(run.tick + 20_000, 500);
    return run;
  };
  it('reprodução determinística confere todos os checkpoints', () => {
    const run = record();
    const rec = run.replay();
    expect(validReplay(rec)).toBe(true);
    expect(rec.checkpoints.length).toBeGreaterThan(3);
    const { run: again, check } = replayRun(JSON.parse(JSON.stringify(rec)));
    expect(check).toMatchObject({ ok: true, checked: rec.checkpoints.length });
    expect(stateHash(again.world.state).hash).toBe(stateHash(run.world.state).hash);
  });
  it('divergência é detectada e localizada', () => {
    const rec = record().replay();
    rec.checkpoints[1]!.parts['coins'] = 'xxxx';
    rec.checkpoints[1]!.hash = 'bad';
    const { check } = replayRun(rec);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.reason).toBe('divergência');
      expect(check.checkpoint).toBe(2);
      expect(check.categories).toContain('coins');
    }
  });
  it('registro de outras regras é incompatível, não "fiel"', () => {
    const rec = record().replay();
    const { check } = replayRun({ ...rec, engine: 'impl10:old' });
    expect(check).toMatchObject({ ok: false, reason: 'incompatível' });
    expect(ENGINE_TAG).toMatch(/^impl10:/);
  });
  it('replay corrompido é recusado na validação', () => {
    expect(validReplay(null)).toBe(false);
    expect(
      validReplay({
        format: 1,
        engine: 'x',
        initial: {},
        commands: [{ kind: 'eval', tick: 0, pulses: 0 }],
        checkpoints: [],
        end: { tick: 0 },
      }),
    ).toBe(false);
    expect(
      validReplay({
        format: 1,
        engine: 'x',
        initial: {},
        commands: [{ kind: 'run', tick: 0, pulses: 0, agent: 99, code: '' }],
        checkpoints: [],
        end: { tick: 0 },
      }),
    ).toBe(false);
  });
  it('busca temporal reconstrói o estado exato depois da instrução N', () => {
    const run = record();
    const rec = run.replay();
    const target = 37;
    const a = replayRun(rec, { stopAt: { pulses: target }, verify: false }).run;
    const b = replayRun(rec, { stopAt: { pulses: target }, verify: false }).run;
    expect(a.guild.pulses).toBe(target);
    expect(stateHash(a.world.state).hash).toBe(stateHash(b.world.state).hash);
    // variáveis históricas do agente 1
    const v = a.guild.execution(1)!.dbg.view();
    expect(v.scopes[0]!.vars.some((x) => x.name === 'n')).toBe(true);
    // continuar a partir da busca chega ao mesmo final
    a.guild.stopAfter = null;
    for (const c of rec.commands.filter((c) => c.pulses > target)) {
      a.runTo(c.tick);
      expect(a.guild.pulses).toBe(c.pulses);
      a.command(c);
    }
    a.runTo(rec.end.tick);
    expect(stateHash(a.world.state).hash).toBe(stateHash(run.world.state).hash);
  });
  it('ramificação parte do estado anterior com scripts reiniciados e não toca o original', () => {
    const run = record();
    const rec = run.replay();
    const at = replayRun(rec, { stopAt: { pulses: 20 }, verify: false }).run;
    const branch = new LabRun(at.world.state);
    expect(branch.initial.tick).toBe(at.tick);
    expect(branch.guild.members.every((m) => m.session.runState === 'IDLE')).toBe(true);
    branch.command({ kind: 'run', agent: 1, code: 'atomic_add("c", 1000)' });
    branch.runTo(branch.tick + 100);
    const c = branch.world.state.guild!.services!.memory.find((m) => m.key === 'c')!.value as number;
    expect(c).toBeGreaterThan(1000);
    expect(stateHash(run.world.state).hash).toBe(stateHash(replayRun(rec).run.world.state).hash);
  });
});
