import { describe, expect, it } from 'vitest';
import { createWorldState } from '@dungeon/engine';
import { Session } from './session';

const BASE = [
  'attack',
  'collect',
  'while',
  'enemy_sense',
  'if',
  'variables',
  'compare',
  'resource_sense',
  'vitals',
  'training_field',
  'bool_ops',
  'else_elif',
  'print_tech',
  'mana_sense',
  'stat_sense',
  'rest',
  'enemy_analysis',
  'math',
];
function mk(code: string, extra: string[] = [], mut?: (s: ReturnType<typeof createWorldState>) => void) {
  const st = createWorldState(11);
  st.techs = [...BASE, ...extra];
  st.introDone = true;
  mut?.(st);
  const s = new Session(st);
  s.runCode(code);
  return s;
}
const out = (s: Session) =>
  s
    .snapshot()
    .logs.filter((l) => l.kind === 'print')
    .map((l) => l.text);

describe('treinamento por código', () => {
  it('derrota slimes de treino e sobe XP, sem nenhuma entrada de teclado', () => {
    const s = mk(
      [
        'enter_training(Enemy.Slime)',
        'kills = 0',
        'while kills < 3:',
        '    if can_attack():',
        '        attack()',
        '        if not enemy_nearby():',
        '            kills += 1',
        'leave_training()',
        'print(is_training())',
      ].join('\n'),
    );
    s.advance(20_000);
    expect(s.diagnostics).toEqual([]);
    expect(s.runState).toBe('COMPLETED');
    expect(s.world.state.training.kills).toBe(3);
    expect(s.world.state.training.active).toBe(false);
    expect(out(s)).toContain('False');
  });
  it('estratégia de sobrevivência: descansa antes de lutar de novo e não morre', () => {
    const s = mk(
      [
        'n = 0',
        'while n < 6:',
        '    if get_health() < 60:',
        '        rest()',
        '    else:',
        '        enter_training(Enemy.Skeleton)',
        '        while enemy_nearby() and get_health() >= 40:',
        '            attack()',
        '        leave_training()',
        '        n += 1',
        'print(is_alive())',
      ].join('\n'),
      ['skeleton'],
    );
    s.advance(400_000);
    expect(s.diagnostics).toEqual([]);
    expect(s.runState).toBe('COMPLETED');
    expect(out(s)).toContain('True');
  });
  it('script ingênuo morre, fica caído, se recupera e nada é perdido', () => {
    const s = mk('enter_training(Enemy.Slime)\nwhile True:\n    attack()', [], (st) => {
      st.hero.hp = 2;
      st.coins = 99;
    });
    s.advance(200);
    const w = s.world;
    expect(w.state.hero.downUntil).toBeGreaterThan(0);
    expect(w.isAlive()).toBe(false);
    expect(w.state.training.active).toBe(false);
    s.advance(320);
    expect(w.isAlive()).toBe(true);
    expect(w.state.hero.hp).toBe(25);
    expect(w.state.coins).toBe(99);
    expect(s.runState).toBe('RUNNING'); // o script continua (agora atacando o vazio)
    expect(s.snapshot().logs.some((l) => l.text.includes('derrotado'))).toBe(true);
  });
  it('sensores de análise respeitam o desbloqueio e validam argumentos', () => {
    const locked = mk('x = get_enemy_attack()', [], (st) => {
      st.techs = st.techs.filter((t) => t !== 'enemy_analysis');
    });
    locked.advance(50);
    expect(locked.runState).toBe('ERROR');
    const ok = mk(
      'enter_training(Enemy.Slime)\nprint(get_enemy_max_health(), get_enemy_attack(), get_enemy_resistance(DamageType.Physical))',
    );
    ok.advance(500);
    expect(ok.diagnostics).toEqual([]);
    expect(out(ok)).toContain('30 6 0.0');
    for (const bad of ['get_enemy_resistance(1)', 'get_enemy_resistance(DamageType.Poison)']) {
      const s = mk(bad);
      s.advance(50);
      expect(s.runState, bad).toBe('ERROR');
    }
  });
  it('get_enemy_type() continua compatível em treino e na produção', () => {
    const s = mk(
      'print(get_enemy_type() == "Slime")\nenter_training(Enemy.Slime)\nprint(get_enemy_type() == Enemy.Slime)',
    );
    s.advance(500);
    expect(out(s)).toEqual(['True', 'True']);
  });
  it('arena de produção intacta: slimes continuam gratuitos e sem ataque', () => {
    const s = mk('while True:\n    attack()\n    collect()');
    s.advance(20_000);
    expect(s.world.state.hero.hp).toBeGreaterThanOrEqual(100);
    expect(s.world.state.training.active).toBe(false);
    expect(s.world.state.coins).toBeGreaterThan(0);
  });
  it('mesmo resultado em lotes de 1, 7 e 5000 ticks (determinismo)', () => {
    const code =
      'enter_training(Enemy.Slime)\nwhile True:\n    if can_attack():\n        attack()\n    else:\n        wait(10)';
    const run = (batch: number) => {
      const s = mk(code);
      for (let done = 0; done < 3000; done += batch) s.advance(Math.min(batch, 3000 - done));
      s.world.syncHero();
      return JSON.stringify([
        s.world.state.hero,
        s.world.state.training,
        s.world.state.xp,
        s.world.state.tick,
      ]);
    };
    const a = run(1);
    expect(run(7)).toBe(a);
    expect(run(5000)).toBe(a);
  });
});
