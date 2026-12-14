import { describe, expect, it } from 'vitest';
import { TECHS } from '@dungeon/engine';
import { Session } from './session';

/** Scripts de jogador reais (interpretador + host + motor) para cada criatura. */
const rich = (n: number, seed = 1, stock: Partial<Record<string, number>> = {}) => {
  const s = new Session(undefined, seed);
  const w = s.world;
  w.state.techs = TECHS.map((t) => t.id);
  w.state.introDone = true;
  Object.assign(w.state, { jelly: 100, bones: 50, crystals: 50, cores: 20, ...stock });
  if (n > 1) w.expand(n);
  return s;
};
const run = (s: Session, code: string, budget = 400_000) => {
  s.runCode(code);
  s.advance(budget);
  return s;
};
const L = (...l: string[]) => l.join('\n');
const cellMon = (s: Session, x: number, y: number) => s.world.cellAt(x, y)!.mon;

describe('scripts reais com criaturas', () => {
  it('xadrez de esqueletos (x + y) % 2 == 0 forma 5 esqueletos isolados em 3×3 e conclui 2 objetivos', () => {
    const s = run(
      rich(3),
      L(
        'for y in range(3):',
        '    for x in range(3):',
        '        if (x + y) % 2 == 0:',
        '            clear_tile()',
        '            if can_summon(Enemy.Skeleton):',
        '                summon(Enemy.Skeleton)',
        '        move(East)',
        '    move(North)',
        'while True:',
        '    for y in range(3):',
        '        for x in range(3):',
        '            if can_attack():',
        '                if get_enemy_type() == Enemy.Skeleton:',
        '                    attack()',
        '            if can_collect():',
        '                collect()',
        '            move(East)',
        '        move(North)',
      ),
      60_000,
    );
    expect(s.runState).toBe('RUNNING');
    expect(s.stats.isolatedSkeletons).toBe(5);
    expect(s.world.state.objectives).toEqual(expect.arrayContaining(['ritual', 'smart_formation']));
    expect(s.world.state.bones).toBeGreaterThan(50);
  });

  it('cadeia: slimes → gelatina, esqueletos → ossos, elemental → cristais (1×1, sem planejamento prévio)', () => {
    const s = run(
      rich(1, 1, { crystals: 0, bones: 0 }),
      L(
        'clear_tile()',
        'prepare_circle()',
        'for i in range(2):',
        '    summon(Enemy.Skeleton)',
        '    while get_enemy_state() != EnemyState.Ready:',
        '        wait(10)',
        '    while can_attack():',
        '        attack()',
        '    collect()',
        'summon(Enemy.CrystalElemental)',
        'while get_enemy_state() != EnemyState.Ready:',
        '    wait(10)',
        'while can_attack():',
        '    attack()',
        'collect()',
      ),
    );
    expect(s.runState).toBe('COMPLETED');
    expect(s.world.state).toMatchObject({ crystals: 3, bones: 6 - 2 });
    expect(s.world.state.objectives).toContain('production_chain');
  });

  it('get_cost devolve dicionário; can_summon respeita materiais sem cobrar', () => {
    const s = run(
      rich(1, 1, { jelly: 1 }),
      L(
        'c = get_cost(Enemy.Skeleton)',
        'print(c[Resource.Gelatin])',
        'clear_tile()',
        'print(can_summon(Enemy.Skeleton))',
        'print(summon(Enemy.Skeleton))',
      ),
    );
    const prints = s
      .snapshot()
      .logs.filter((l) => l.kind === 'print')
      .map((l) => l.text);
    expect(prints).toEqual(['2', 'False', 'False']);
    expect(s.world.state.jelly).toBe(1);
  });

  it.each([1, 2, 3, 4, 5, 6])(
    'quatro golens viram um colosso 2×2 (com recuperação de falhas), seed %i',
    (seed) => {
      const s = run(
        rich(2, seed),
        L(
          'for y in range(2):',
          '    for x in range(2):',
          '        clear_tile()',
          '        prepare_circle()',
          '        summon(Enemy.Golem)',
          '        move(East)',
          '    move(North)',
          'for y in range(2):',
          '    for x in range(2):',
          '        while get_enemy_state() == EnemyState.Materializing:',
          '            wait(10)',
          '        while get_enemy_state() == EnemyState.Failed:',
          '            clear_tile()',
          '            summon(Enemy.Golem)',
          '            while get_enemy_state() == EnemyState.Materializing:',
          '                wait(10)',
          '        move(East)',
          '    move(North)',
          'while can_attack():',
          '    attack()',
          'print(is_fused())',
          'collect()',
        ),
      );
      expect(s.runState).toBe('COMPLETED');
      expect(s.world.state.cores).toBe(20 + 8);
      expect(s.stats.maxFusionDefeated).toBe(2);
      expect(s.world.state.objectives).toContain('colossus');
      if (s.stats.replacedFailed > 0) expect(s.world.state.objectives).toContain('recovery');
    },
  );

  it('elementais de energia: medir todos, guardar o máximo e derrotá-lo primeiro rende ×4', () => {
    const s = run(
      rich(2, 5),
      L(
        'for y in range(2):',
        '    for x in range(2):',
        '        clear_tile()',
        '        prepare_circle()',
        '        summon(Enemy.EnergyElemental)',
        '        move(East)',
        '    move(North)',
        'wait(300)',
        'best = -1',
        'bx = 0',
        'by = 0',
        'for y in range(2):',
        '    for x in range(2):',
        '        v = measure()',
        '        if v != None:',
        '            if v > best:',
        '                best = v',
        '                bx = x',
        '                by = y',
        '        move(East)',
        '    move(North)',
        'for i in range(bx):',
        '    move(East)',
        'for i in range(by):',
        '    move(North)',
        'attack()',
        'collect()',
        'print(best)',
      ),
    );
    expect(s.runState).toBe('COMPLETED');
    const best = Number(
      s
        .snapshot()
        .logs.filter((l) => l.kind === 'print')
        .at(-1)!.text,
    );
    expect(s.world.state.energy).toBe(best * 4);
    expect(s.stats.energyBonuses).toBe(1);
  });

  it('guardiões 2×2 ordenados com measure() e swap() disparam a reação em cadeia', () => {
    let reactions = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = run(
        rich(2, seed),
        L(
          'for y in range(2):',
          '    for x in range(2):',
          '        clear_tile()',
          '        prepare_circle()',
          '        summon(Enemy.RuneGuardian)',
          '        move(East)',
          '    move(North)',
          'wait(300)',
          'for y in range(2):',
          '    a = measure()',
          '    b = measure(East)',
          '    if a > b:',
          '        swap(East)',
          '    move(North)',
          'for x in range(2):',
          '    a = measure()',
          '    b = measure(North)',
          '    if a > b:',
          '        swap(North)',
          '    move(East)',
          'attack()',
          'collect()',
        ),
      );
      expect(s.runState, `seed ${seed}: ${JSON.stringify(s.diagnostics)}`).toBe('COMPLETED');
      expect(s.stats.chainReactions).toBe(1);
      expect(s.world.state.runes).toBe(8);
      reactions++;
    }
    expect(reactions).toBe(8);
  });

  it('ressonância: ler get_synergy(), posicionar o esqueleto e triplicar os cristais', () => {
    const s = run(
      rich(2, 3, { crystals: 0 }),
      L(
        'clear_tile()',
        'prepare_circle()',
        'summon(Enemy.CrystalElemental)',
        's = get_synergy()',
        'kind, pos = s',
        'x, y = pos',
        'if x == 1:',
        '    move(East)',
        'if y == 1:',
        '    move(North)',
        'clear_tile()',
        'summon(Enemy.Skeleton)',
        'wait(300)',
        'if x == 1:',
        '    move(West)',
        'if y == 1:',
        '    move(South)',
        'attack()',
        'while can_attack():',
        '    attack()',
        'collect()',
      ),
    );
    expect(s.runState, JSON.stringify(s.diagnostics)).toBe('COMPLETED');
    expect(s.world.state.crystals).toBe(9);
    expect(s.world.state.objectives).toContain('resonance');
  });

  it('segurança: valores inválidos viram erros pedagógicos e nada é cobrado', () => {
    for (const [code, msg] of [
      ['summon(1)', 'espera uma criatura'],
      ['summon(North)', 'espera uma criatura'],
      ['summon(Enemy.Dragon)', 'não existe'],
      ['swap(Up)', 'não existe'],
      ['swap(Enemy.Golem)', 'espera uma direção'],
      ['x = get_cost(2)', 'espera uma criatura'],
      ['get_resource(Enemy.Golem)', 'espera um recurso'],
      ['Enemy.Golem = 3', ''],
    ] as const) {
      const s = run(rich(2), code, 5000);
      expect(s.runState, code).toBe('ERROR');
      if (msg) expect(s.diagnostics[0]!.message, code).toContain(msg);
      expect(s.world.state.jelly, code).toBe(100);
    }
  });

  it('funções novas continuam bloqueadas sem a tecnologia (inclusive por alias)', () => {
    const s = new Session(undefined, 1);
    s.runCode('s = summon\ns(Enemy.Skeleton)');
    expect(s.runState).toBe('ERROR');
    const t = new Session(undefined, 1);
    t.runCode('clear_tile()');
    expect(t.runState).toBe('ERROR');
    expect(t.diagnostics[0]!.kind).toBe('locked');
  });

  it('loop de ações inválidas avança o relógio (nunca trava) e velocidade não altera o resultado', () => {
    const code = L('clear_tile()', 'for i in range(500):', '    summon(Enemy.Golem)', '    attack()');
    const a = run(rich(1, 9), code, 300_000);
    expect(a.runState).toBe('COMPLETED');
    expect(a.world.state.tick).toBeGreaterThan(500);
    const b = rich(1, 9);
    b.runCode(code);
    for (let i = 0; i < 3000; i++) b.advance(7); // fatias pequenas, como em outra velocidade
    expect(JSON.stringify(b.world.state)).toBe(JSON.stringify(a.world.state));
  });

  it('save no meio da invocação: restaurar e continuar dá o mesmo resultado', () => {
    const code = L(
      'clear_tile()',
      'prepare_circle()',
      'summon(Enemy.Golem)',
      'wait(500)',
      'print(get_enemy_state() == EnemyState.Ready)',
    );
    const a = rich(1, 4);
    a.runCode(code);
    a.advance(300); // no meio da materialização
    const state = structuredClone(a.world.state);
    a.advance(100_000);
    const b = new Session(state);
    b.runCode(code); // scripts voltam parados; o jogador roda de novo, o mundo já tem a criatura
    expect(cellMon(b, 0, 0)).toMatchObject({ type: 'Golem' });
    expect(cellMon(b, 0, 0)!.willFail).toBe(cellMon(a, 0, 0)!.willFail);
  });
});

describe('compatibilidade de get_enemy_type()', () => {
  const prints = (s: Session) =>
    s
      .snapshot()
      .logs.filter((l) => l.kind === 'print')
      .map((l) => l.text);
  it('string antiga e constante nova coincidem; impressão, coleções e tipo', () => {
    const s = run(
      rich(1),
      L(
        'if get_enemy_type() == "Slime":',
        '    print("antigo")',
        'if get_enemy_type() == Enemy.Slime:',
        '    print("novo")',
        'print(get_enemy_type())',
        'print(Enemy.Skeleton)',
        'd = {Enemy.Slime: 1}',
        'print(d["Slime"])',
        'print(get_enemy_type() in ["Slime", "Golem"])',
        'print(get_enemy_type() != "Golem")',
        'print(Enemy.Slime == "Skeleton")',
      ),
      5000,
    );
    expect(s.runState, JSON.stringify(s.diagnostics)).toBe('COMPLETED');
    expect(prints(s)).toEqual(['antigo', 'novo', 'Slime', 'Skeleton', '1', 'True', 'True', 'False']);
  });
  it('sem coerção global: string comum continua diferente de número e None', () => {
    const s = run(rich(1), L('print("Slime" == 1)', 'print(get_enemy_type() == None)'), 5000);
    expect(prints(s)).toEqual(['False', 'False']);
  });
  it('get_enemy_type continua bloqueado sem o conhecimento', () => {
    const s = new Session(undefined, 1);
    s.runCode('x = get_enemy_type()');
    expect(s.diagnostics[0]?.kind).toBe('locked');
  });
  it('invocar por string válida funciona; inválida dá erro pedagógico', () => {
    const ok = run(rich(1), L('clear_tile()', 'print(can_summon("Skeleton"))'), 5000);
    expect(prints(ok)).toEqual(['True']);
    const bad = run(rich(1), 'summon("Dragon")', 5000);
    expect(bad.runState).toBe('ERROR');
  });
});
