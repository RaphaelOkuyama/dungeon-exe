import { describe, expect, it } from 'vitest';
import { Session } from './session';

const rich = () => {
  const s = new Session(undefined, 2);
  const w = s.world;
  w.state.techs = [
    ...w.state.techs,
    'collect',
    'while',
    'if',
    'else_elif',
    'variables',
    'compare',
    'math',
    'for_range',
    'flow',
    'movement',
    'enemy_sense',
    'pos_sense',
    'print_tech',
    'functions',
    'params',
    'returns',
    'lists',
    'tuples',
    'sets',
    'arena2',
    'arena3',
    'bool_ops',
    'resource_sense',
    'time_sense',
  ];
  w.expand(3);
  return s;
};
const lines = (...l: string[]) => l.join('\n');
const run = (s: Session, code: string, budget = 200_000) => {
  s.runCode(code);
  s.advance(budget);
  return s;
};

describe('Session — programação e grade', () => {
  it('erro de execução vira ERROR com linha e diagnóstico', () => {
    const s = run(rich(), lines('x = 1', 'print(x / 0)'));
    expect(s.runState).toBe('ERROR');
    const snap = s.snapshot();
    expect(snap.diagnostics[0]).toMatchObject({ kind: 'runtime', line: 2, message: 'Divisão por zero.' });
    expect(snap.logs.some((l) => l.kind === 'error')).toBe(true);
  });

  it('print vai ao console como kind print, limitado em quantidade', () => {
    const s = run(rich(), lines('for i in range(3000):', '    print(i)'));
    const snap = s.snapshot();
    expect(s.runState).toBe('COMPLETED');
    expect(snap.logs.length).toBeLessThanOrEqual(200);
    expect(snap.logs.some((l) => l.kind === 'print')).toBe(true);
  });

  it('patrulha 3×3 derrota 9 slimes e conclui objetivos por resultado', () => {
    const code = lines(
      'for y in range(3):',
      '    for x in range(3):',
      '        if enemy_nearby():',
      '            attack()',
      '        move(East)',
      '    move(North)',
    );
    const s = run(rich(), code);
    expect(s.runState).toBe('COMPLETED');
    expect(s.stats.kills).toBe(9);
    expect(s.stats.invalidAttacks).toBe(0);
    expect(s.world.state.objectives).toEqual(
      expect.arrayContaining(['first_decision', 'explorer', 'patrol3']),
    );
  });

  it('ataques no vazio não completam a primeira decisão; palavras-chave não bastam', () => {
    const s = run(rich(), lines('attack()', 'attack()', 'x = 0', 'if x:', '    print(1)'));
    expect(s.world.state.objectives).not.toContain('first_decision');
  });

  it('resultados não dependem de como o tempo é fatiado (velocidade da visualização)', () => {
    const code = lines(
      'move(East)',
      'x, y = get_position()',
      'move(North)',
      'print(x, y, get_pos_x(), get_pos_y(), get_width(), get_tick())',
    );
    const a = run(rich(), code);
    const b = rich();
    b.runCode(code);
    while (b.runState === 'RUNNING') b.advance(7);
    expect(JSON.stringify(b.world.state)).toBe(JSON.stringify(a.world.state));
    expect(a.snapshot().logs.find((l) => l.kind === 'print')?.text).toBe('1 0 1 1 3 42');
  });

  it('funções do usuário e coleções: escopos visíveis na pausa; posições guardadas contam', () => {
    const s = rich();
    s.runCode(
      lines(
        'seen = set()',
        'def visit(p):',
        '    seen.add(p)',
        '    move(East)',
        'for i in range(4):',
        '    visit(get_position())',
        'while True:',
        '    pass',
      ),
    );
    s.advance(600);
    s.pause();
    const snap = s.snapshot();
    expect(snap.scopes[0]?.name).toBe('GLOBAL');
    expect(snap.scopes[0]?.vars.map((v) => v[0])).toEqual(expect.arrayContaining(['seen', 'i']));
    expect(s.stats.userCalls).toBe(4);
    expect(s.stats.storedPositions).toBe(3);
  });

  it('comprar arena durante o jogo expande e emite evento', () => {
    const s = new Session(undefined, 4);
    s.world.state.techs = ['attack', 'collect', 'while', 'movement'];
    s.world.state.coins = 40;
    s.world.state.jelly = 9;
    expect(s.buy('arena2').ok).toBe(true);
    expect(s.world.state.cells).toHaveLength(4);
    expect(s.snapshot().events.map((e) => e.type)).toContain('ARENA_EXPANDED');
  });

  it('argumentos inválidos de comandos dão erro pedagógico', () => {
    for (const [code, part] of [
      ['move(1)', 'direção'],
      ['move()', 'espera 1 argumento'],
      ['attack(1, 2)', 'não recebe argumentos'],
      ['wait(0)', '1 a 1000'],
      ['wait("a")', 'inteiro'],
      ['get_resource(5)', 'Resource'],
    ] as const) {
      const s = run(rich(), code);
      expect(s.runState, code).toBe('ERROR');
      expect(s.snapshot().diagnostics[0]?.message, code).toContain(part);
    }
  });
});
