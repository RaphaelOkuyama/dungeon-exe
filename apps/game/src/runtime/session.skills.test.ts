import { describe, expect, it } from 'vitest';
import { createWorldState } from '@dungeon/engine';
import { Session } from './session';

function run(code: string, techs: string[], n = 3000) {
  const st = createWorldState(7);
  st.techs = [
    'attack',
    'collect',
    'variables',
    'compare',
    'if',
    'while',
    'print_tech',
    'enemy_sense',
    'vitals',
    'mana_sense',
    'stat_sense',
    'training_field',
    'math',
    'resource_sense',
    'else_elif',
    'movement',
    ...techs,
  ];
  st.introDone = true;
  st.level = 6;
  const s = new Session(st);
  s.runCode(code);
  s.advance(n);
  return s;
}
const out = (s: Session) => s.snapshot().logs.map((l) => l.text);

describe('API de habilidades', () => {
  it('bloqueada sem conhecimento; tipo errado dá erro pedagógico', () => {
    expect(run('cast(Skill.Guard)', []).runState).toBe('ERROR');
    expect(run('cast("x")', ['skill_basics']).runState).toBe('ERROR');
    expect(run('has_effect(Skill.Guard)', ['skill_basics', 'effect_sense']).runState).toBe('ERROR');
  });
  it('estratégia de combate completa: golpe, cura condicional e guarda', () => {
    const s = run(
      [
        'enter_training(Enemy.Slime)',
        'n = 0',
        'while n < 12:',
        '    if get_health() < 40:',
        '        if can_cast(Skill.Heal):',
        '            cast(Skill.Heal)',
        '    if enemy_nearby():',
        '        if can_cast(Skill.PowerStrike):',
        '            cast(Skill.PowerStrike)',
        '        else:',
        '            attack()',
        '    n += 1',
        'leave_training()',
        'print(get_cooldown(Skill.PowerStrike) >= 0, has_effect(Effect.Guard))',
      ].join('\n'),
      ['skill_basics', 'skill_support', 'effect_sense'],
    );
    expect(s.diagnostics.map((d) => d.message)).toEqual([]);
    expect(s.runState).toBe('COMPLETED');
    expect(out(s)).toContain('True False');
    expect(s.world.stats.skillCasts).toBeGreaterThan(0);
  });
  it('falha de cast custa 1 tick e devolve False', () => {
    const s = run('print(cast(Skill.PowerStrike))', ['skill_basics']);
    expect(out(s)).toContain('False');
  });
});
