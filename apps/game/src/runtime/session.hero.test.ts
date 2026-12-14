import { describe, expect, it } from 'vitest';
import { createWorldState } from '@dungeon/engine';
import { Session } from './session';

function run(code: string, techs: string[]) {
  const st = createWorldState(7);
  st.techs = [
    'attack',
    'collect',
    'variables',
    'compare',
    'if',
    'resource_sense',
    'while',
    'print_tech',
    ...techs,
  ];
  st.introDone = true;
  const s = new Session(st);
  s.runCode(code);
  s.advance(2000);
  return s;
}

describe('API de atributos', () => {
  it('get_health / get_max_health / is_alive refletem o aventureiro', () => {
    const s = run('a = get_health()\nb = get_max_health()\nc = is_alive()\nprint(a, b, c)', ['vitals']);
    expect(s.diagnostics.map((d) => d.message)).toEqual([]);
    expect(s.runState).toBe('COMPLETED');
    expect(s.world.state.hero.hp).toBe(100);
    expect(s.snapshot().logs.some((l) => l.text.includes('100 100 True'))).toBe(true);
  });
  it('get_mana, get_max_mana e get_stat respeitam o desbloqueio', () => {
    const locked = run('x = get_mana()', ['vitals']);
    expect(locked.runState).toBe('ERROR');
    const s = run('print(get_mana(), get_max_mana(), get_stat(Stat.Attack), get_stat(Stat.FireResistance))', [
      'vitals',
      'mana_sense',
      'stat_sense',
    ]);
    expect(s.diagnostics.map((d) => d.message)).toEqual([]);
    expect(s.runState).toBe('COMPLETED');
    expect(s.snapshot().logs.some((l) => l.text.includes('30 30 10 0.0'))).toBe(true);
  });
  it('atributo inexistente ou argumento inválido é erro pedagógico', () => {
    for (const code of ['get_stat(1)', 'get_stat(Stat.Luck)', 'get_stat("Attack")']) {
      const s = run(code, ['vitals', 'stat_sense']);
      expect(s.runState, code).toBe('ERROR');
    }
  });
  it('sensores não alteram o estado autoritativo além da contabilização preguiçosa', () => {
    const s = run('x = get_health()\ny = get_mana()', ['vitals', 'mana_sense']);
    expect(s.world.state.hero.hp).toBe(100);
    expect(s.world.state.hero.mana).toBe(30);
  });
});
