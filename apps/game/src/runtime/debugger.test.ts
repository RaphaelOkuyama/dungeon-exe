import { describe, expect, it } from 'vitest';
import { TECHS, createWorldState, newGuildServices } from '@dungeon/engine';
import { Session } from './session';
import { GuildSession } from './guildSession';
import { codeHash } from './debugger';

const L = (...l: string[]) => l.join('\n');

function solo(code: string, seed = 3) {
  const st = createWorldState(seed);
  st.techs = TECHS.map((t) => t.id);
  st.introDone = true;
  const s = new Session(st, seed);
  return { s, code, hash: codeHash(code) };
}

/** Avança até parar (ou acabar), com teto de segurança. */
function settle(s: Session, max = 200_000) {
  for (let i = 0; i < 400 && s.runState === 'RUNNING' && s.world.state.tick < max; i++) s.advance(500);
}

const FUNCS = L(
  'def dobro(x):', //            1
  '    y = x * 2', //             2
  '    return y', //              3
  'def soma(n):', //              4
  '    t = 0', //                 5
  '    for i in range(n):', //    6
  '        t = t + dobro(i)', //  7
  '    return t', //              8
  'r = soma(3)', //               9
  'print(r)', //                 10
);

describe('breakpoints', () => {
  it('para ANTES da linha, sem gastar ticks, e não repete sem progresso', () => {
    const { s, code, hash } = solo(FUNCS);
    s.setBreakpoints(hash, [{ line: 2, enabled: true }]);
    s.runCode(code);
    settle(s);
    expect(s.runState).toBe('PAUSED');
    expect(s.line).toBe(2);
    const v = s.snapshot().debug!;
    expect(v.reason).toMatchObject({ kind: 'breakpoint', line: 2 });
    // x ainda é 0 e y ainda não existe: a linha 2 não rodou
    const local = v.scopes.find((sc) => sc.name === 'LOCAL: dobro')!;
    expect(local.vars.map((x) => x.name)).toEqual(['x']);
    const tick = s.world.state.tick;
    s.advance(1000); // parado: nada anda
    expect(s.world.state.tick).toBe(tick);
    s.resumeDebug();
    settle(s);
    // próxima chamada de dobro (i = 1)
    expect(s.line).toBe(2);
    expect(
      s
        .snapshot()
        .debug!.scopes.at(-1)!
        .vars.find((x) => x.name === 'x')!.value.text,
    ).toBe('1');
  });

  it('breakpoint de outra versão não vale (identidade do código)', () => {
    const { s, code } = solo(FUNCS);
    s.setBreakpoints(codeHash(code + '\n# editado'), [{ line: 2, enabled: true }]);
    s.runCode(code);
    settle(s);
    expect(s.runState).toBe('COMPLETED');
  });

  it('desabilitado não para; linha de laço para a cada volta', () => {
    const code = L('n = 0', 'while n < 3:', '    n += 1', 'print(n)');
    const { s, hash } = solo(code);
    s.setBreakpoints(hash, [
      { line: 1, enabled: false },
      { line: 2, enabled: true },
    ]);
    s.runCode(code);
    const seen: number[] = [];
    for (let k = 0; k < 10; k++) {
      settle(s);
      if (s.runState !== 'PAUSED') break;
      seen.push(s.line!);
      s.resumeDebug();
    }
    expect(seen).toEqual([2, 2, 2, 2]);
    expect(s.runState).toBe('COMPLETED');
  });
});

describe('breakpoints condicionais e watches (somente leitura)', () => {
  it('para quando a condição é verdadeira', () => {
    const { s, code, hash } = solo(FUNCS);
    s.setBreakpoints(hash, [{ line: 2, enabled: true, condition: 'x >= 2' }]);
    s.runCode(code);
    settle(s);
    expect(s.line).toBe(2);
    expect(
      s
        .snapshot()
        .debug!.scopes.at(-1)!
        .vars.find((x) => x.name === 'x')!.value.text,
    ).toBe('2');
  });

  it('condição com efeito colateral é recusada sem executar nada', () => {
    const code = L('xs = [1]', 'n = 0', 'while n < 2:', '    n += 1');
    for (const cond of ['attack()', 'xs.append(9)', 'move(East)', 'dobro(1)', 'acquire_lock("a", 9)']) {
      const { s, hash } = solo(code);
      s.setBreakpoints(hash, [{ line: 4, enabled: true, condition: cond }]);
      s.runCode(code);
      settle(s);
      const d = s.snapshot().debug!;
      expect(d.reason?.kind).toBe('condition-error');
      expect(s.runState).toBe('PAUSED');
      expect(s.stats.validAttacks + s.stats.invalidAttacks + s.stats.moves).toBe(0);
      expect(d.scopes[0]!.vars.find((v) => v.name === 'xs')!.value.text).toBe('[1]');
      s.resumeDebug(); // erro do debugger não mata a execução
      settle(s);
      expect(['PAUSED', 'COMPLETED']).toContain(s.runState);
    }
  });

  it('expressão gigante esgota o orçamento; texto enorme é recusado', () => {
    const code = L('xs = list(range(1000))', 'pass');
    const { s, hash } = solo(code);
    s.setBreakpoints(hash, [{ line: 2, enabled: true }]);
    s.runCode(code);
    settle(s);
    s.setWatches(['sorted(xs) + sorted(xs) + sorted(xs)', 'x'.repeat(500), 'len(xs)', 'xs[3] * 2', 'nada']);
    const w = s.snapshot().debug!.watches;
    expect(w[0]!.error).toMatch(/orçamento/);
    expect(w[1]!.error).toMatch(/longa/);
    expect(w[2]).toMatchObject({ type: 'int' });
    expect(w[2]!.value!.text).toBe('1000');
    expect(w[3]!.value!.text).toBe('6');
    expect(w[4]!.error).toMatch(/não existe/);
  });

  it('coleções cíclicas e grandes aparecem limitadas', () => {
    const code = L('a = [1, 2]', 'a.append(a)', 'big = list(range(300))', 'pass');
    const { s, hash } = solo(code);
    s.setBreakpoints(hash, [{ line: 4, enabled: true }]);
    s.runCode(code);
    settle(s);
    const g = s.snapshot().debug!.scopes[0]!.vars;
    const a = g.find((v) => v.name === 'a')!.value;
    expect(a.children![2]![1].cycle).toBe(true);
    const big = g.find((v) => v.name === 'big')!.value;
    expect(big.size).toBe(300);
    expect(big.children!.length).toBe(50);
    expect(big.truncated).toBe(true);
  });
});

describe('Step Into / Over / Out', () => {
  const start = () => {
    const { s, code, hash } = solo(FUNCS);
    s.setBreakpoints(hash, [{ line: 9, enabled: true }]);
    s.runCode(code);
    settle(s);
    expect(s.line).toBe(9);
    return { s, code };
  };
  it('Into entra na função; Over passa por cima; Out volta ao chamador', () => {
    const { s, code } = start();
    s.debugStep('into', code);
    settle(s);
    expect(s.line).toBe(5); // dentro de soma
    s.debugStep('over', code);
    settle(s);
    expect(s.line).toBe(6);
    s.debugStep('over', code);
    settle(s);
    expect(s.line).toBe(7);
    s.debugStep('into', code);
    settle(s);
    expect(s.line).toBe(2); // dentro de dobro
    expect(s.snapshot().debug!.stack.map((f) => f.fn)).toEqual(['<módulo>', 'soma', 'dobro']);
    expect(s.snapshot().debug!.stack[2]).toMatchObject({ callLine: 7, args: [['x', '0']] });
    s.debugStep('out', code);
    settle(s);
    expect(s.line).toBe(6); // de volta em soma: próxima volta do for
    expect(s.snapshot().debug!.stack.map((f) => f.fn)).toEqual(['<módulo>', 'soma']);
    s.debugStep('out', code);
    settle(s);
    expect(s.line).toBe(10);
    s.debugStep('over', code);
    settle(s);
    expect(s.runState).toBe('COMPLETED');
  });

  it('Over sobre recursão não entra nas chamadas aninhadas; retorno antecipado volta ao chamador', () => {
    const code = L(
      'def fat(n):', //           1
      '    if n <= 1:', //        2
      '        return 1', //      3
      '    return n * fat(n - 1)', // 4
      'v = fat(5)', //            5
      'print(v)', //              6
    );
    const { s, hash } = solo(code);
    s.setBreakpoints(hash, [{ line: 4, enabled: true }]);
    s.runCode(code);
    settle(s);
    expect(s.snapshot().debug!.stack.length).toBe(2);
    s.setBreakpoints(hash, []);
    s.debugStep('over', code);
    settle(s);
    expect(s.line).toBe(6); // fat(4..1) inteiras e o retorno: volta ao módulo
    expect(s.snapshot().debug!.scopes[0]!.vars.find((v) => v.name === 'v')!.value.text).toBe('120');
  });

  it('Step Out com ação suspensa e espera respeita o relógio real', () => {
    const code = L('def f():', '    attack()', '    wait(50)', '    return 1', 'f()', 'print(1)');
    const { s, hash } = solo(code);
    s.setBreakpoints(hash, [{ line: 2, enabled: true }]);
    s.runCode(code);
    settle(s);
    const t0 = s.world.state.tick;
    s.debugStep('out', code);
    settle(s);
    expect(s.line).toBe(6);
    expect(s.world.state.tick - t0).toBeGreaterThanOrEqual(90); // golpe (≥ 40) + espera (50) aconteceram de verdade
  });

  it('Step Into sem execução inicia e para na primeira linha', () => {
    const { s, code } = solo(FUNCS);
    s.debugStep('into', code);
    settle(s);
    expect(s.runState).toBe('PAUSED');
    expect(s.line).toBe(1);
  });

  it('laço infinito com Step Over não trava: o lote devolve o controle', () => {
    const code = L('def gira():', '    while True:', '        pass', 'gira()');
    const { s, hash } = solo(code);
    s.setBreakpoints(hash, [{ line: 4, enabled: true }]);
    s.runCode(code);
    settle(s);
    s.debugStep('over', code);
    s.advance(2000); // devolve depois do orçamento
    expect(s.runState).toBe('RUNNING');
    s.pause();
    expect(s.runState).toBe('PAUSED');
  });
});

describe('erros com contexto', () => {
  it('separa falha de ação, erro de execução e guarda a pilha', () => {
    const code = L('def f(d):', '    return 10 / d', 'f(0)');
    const { s } = solo(code);
    s.runCode(code);
    settle(s);
    const e = s.snapshot().code!.error!;
    expect(e).toMatchObject({ kind: 'runtime', line: 2, adventurer: 1, hash: codeHash(code) });
    expect(e.stack.map((f) => f.fn)).toEqual(['<módulo>', 'f']);
    const { s: s2 } = solo('enter_training(Enemy.Slime)\nenter_training(Enemy.Slime)');
    s2.runCode('enter_training(Enemy.Slime)\nenter_training(Enemy.Slime)');
    settle(s2);
    const k = s2.snapshot().code?.error?.kind;
    expect(k === 'action' || s2.runState === 'COMPLETED').toBe(true);
  });
});

/** Estado canônico do mundo para comparar execuções. */
// a lista de objetivos registra o uso das ferramentas (recompensa 0); o resto do mundo tem de ser idêntico
const canon = (s: { world: { state: object } }) => JSON.stringify({ ...s.world.state, objectives: null });

describe('determinismo com ferramentas', () => {
  const PATROL = L(
    'def volta():',
    '    for i in range(3):',
    '        attack()',
    '        collect()',
    '        move(East)',
    'k = 0',
    'while k < 6:',
    '    volta()',
    '    k += 1',
  );
  const mk = () => {
    const st = createWorldState(11);
    st.techs = TECHS.map((t) => t.id);
    st.introDone = true;
    const s = new Session(st, 11);
    s.world.expand(3);
    return s;
  };
  it('breakpoints (com continuar), watches e profiler não mudam o resultado', () => {
    const a = mk();
    a.runCode(PATROL);
    settle(a);
    const b = mk();
    b.setProfiling(true);
    b.setWatches(['k', 'len(str(k))']);
    b.setBreakpoints(codeHash(PATROL), [
      { line: 5, enabled: true, condition: 'i == 1' },
      { line: 9, enabled: true },
    ]);
    b.runCode(PATROL);
    let stops = 0;
    for (let i = 0; i < 100; i++) {
      for (const n of [7, 333, 50]) b.advance(n);
      if (b.runState === 'PAUSED') {
        stops++;
        b.snapshot();
        b.resumeDebug();
      }
      if (b.runState === 'COMPLETED') break;
    }
    expect(stops).toBe(12);
    expect(b.runState).toBe('COMPLETED');
    expect(canon(b)).toBe(canon(a));
  });
});

describe('profiler', () => {
  it('separa computação de ação e não conta duas vezes', () => {
    const { s, code } = solo(FUNCS);
    s.setProfiling(true);
    s.runCode(code);
    settle(s);
    const p = s.snapshot().profile!;
    const total = p.compute + p.action;
    expect(p.fns.reduce((n, f) => n + f.exclusive, 0)).toBe(total);
    expect(p.lines.reduce((n, l) => n + l.ticks, 0)).toBe(total);
    const mod = p.fns.find((f) => f.fn === '<módulo>')!;
    expect(mod.inclusive).toBe(total);
    const dobro = p.fns.find((f) => f.fn === 'dobro')!;
    const soma = p.fns.find((f) => f.fn === 'soma')!;
    expect(dobro.calls).toBe(3);
    expect(soma.calls).toBe(1);
    expect(soma.inclusive).toBeGreaterThanOrEqual(soma.exclusive + dobro.inclusive);
    expect(p.instructions).toBe(s.stepCount);
  });

  it('mede ações de jogo, falhas e repetições', () => {
    const code = L(
      'for i in range(4):',
      '    attack()',
      'get_position()',
      'get_position()',
      'move(East)',
      'move(West)',
    );
    const { s } = solo(code);
    s.world.state.cells.forEach((c) => (c.alive = false));
    s.setProfiling(true);
    s.runCode(code);
    settle(s);
    const p = s.snapshot().profile!;
    const atk = p.api.find((a) => a.name === 'attack')!;
    expect(atk.calls).toBe(4);
    expect(atk.fails).toBe(s.stats.invalidAttacks);
    expect(atk.ticks).toBeGreaterThan(0);
    expect(p.api.find((a) => a.name === 'get_position')!.repeats).toBe(1);
    expect(p.api.find((a) => a.name === 'move')!.undone).toBe(1);
    expect(p.action).toBe(p.api.reduce((n, a) => n + a.ticks, 0));
  });

  it('recursão: inclusivo não dobra', () => {
    const code = L('def f(n):', '    if n == 0:', '        return 0', '    return f(n - 1)', 'f(6)');
    const { s } = solo(code);
    s.setProfiling(true);
    s.runCode(code);
    settle(s);
    const p = s.snapshot().profile!;
    const f = p.fns.find((x) => x.fn === 'f')!;
    expect(f.calls).toBe(7);
    expect(f.inclusive).toBeLessThanOrEqual(p.compute + p.action);
  });
});

function pair(seed = 5) {
  const state = createWorldState(seed);
  state.techs = TECHS.map((t) => t.id);
  state.introDone = true;
  state.guild = {
    name: 'C',
    primaryName: 'A',
    primaryRole: '',
    primaryBusyUntil: 0,
    members: [],
    services: newGuildServices(),
  };
  const g = new GuildSession(state);
  g.world.addAdventurer(2, 'B');
  g.register(2);
  return g;
}

describe('depuração com vários aventureiros', () => {
  const A = L('n = 0', 'while n < 8:', '    atomic_add("c", 1)', '    wait(13)', '    n += 1');
  const B = L('m = 0', 'while m < 8:', '    atomic_add("c", 10)', '    wait(7)', '    m += 1');

  it('global: relógio congela na parada e o resultado é idêntico sem breakpoint', () => {
    const ref = pair();
    ref.run(1, A);
    ref.run(2, B);
    for (let i = 0; i < 50 && ref.active; i++) ref.advance(97);

    const g = pair();
    g.setBreakpoints(2, codeHash(B), [{ line: 3, enabled: true }]);
    g.run(1, A);
    g.run(2, B);
    let stops = 0;
    for (let i = 0; i < 400; i++) {
      g.advance(97);
      if (g.paused) {
        stops++;
        const t = g.world.state.tick;
        g.advance(500);
        expect(g.world.state.tick).toBe(t); // nada anda durante a parada global
        expect(g.execution(1)!.runState).toBe('RUNNING');
        g.resume(2);
      }
      if (!g.active) break;
    }
    expect(stops).toBe(8);
    expect(canon(g)).toBe(canon(ref));
  });

  it('individual: só o selecionado para; o mundo e o outro agente seguem', () => {
    const g = pair();
    g.debugMode = 'individual';
    g.setBreakpoints(2, codeHash(B), [{ line: 3, enabled: true }]);
    g.run(1, A);
    g.run(2, B);
    g.advance(5);
    expect(g.execution(2)!.runState).toBe('PAUSED');
    const t = g.world.state.tick;
    g.advance(60);
    expect(g.world.state.tick).toBeGreaterThan(t);
    expect(g.paused).toBe(false);
    expect(g.execution(1)!.runState).toBe('RUNNING');
  });

  it('step global despacha só o agente depurado pelo agendador real', () => {
    const g = pair();
    g.setBreakpoints(2, codeHash(B), [{ line: 3, enabled: true }]);
    g.run(1, A);
    g.run(2, B);
    g.advance(5);
    expect(g.paused).toBe(true);
    const before = JSON.stringify(g.world.state.guild!.services!.memory);
    g.debugStep(2, 'over', B);
    for (let i = 0; i < 10 && g.execution(2)!.runState === 'RUNNING'; i++) g.advance(50);
    expect(g.execution(2)!.line).toBe(4);
    expect(g.paused).toBe(true);
    expect(JSON.stringify(g.world.state.guild!.services!.memory)).not.toBe(before);
  });
});
