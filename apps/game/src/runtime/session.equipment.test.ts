import { describe, expect, it } from 'vitest';
import { createWorldState } from '@dungeon/engine';
import { Session } from './session';

function run(code: string, extra: string[] = [], setup?: (s: Session) => void) {
  const st = createWorldState(7);
  st.techs = [
    'attack',
    'collect',
    'variables',
    'compare',
    'if',
    'while',
    'print_tech',
    'vitals',
    'stat_sense',
    ...extra,
  ];
  st.introDone = true;
  st.level = 10;
  const s = new Session(st);
  setup?.(s);
  s.runCode(code);
  s.advance(3000);
  return s;
}
const out = (s: Session) => s.snapshot().logs.map((l) => l.text);

describe('API de equipamentos', () => {
  it('bloqueada sem o conhecimento', () => {
    const s = run('equip(1)');
    expect(s.runState).toBe('ERROR');
  });
  it('equip/unequip/get_equipped/get_equipment e consulta de itens', () => {
    const s = run(
      [
        'id = get_equipped(Slot.Weapon)',
        'print(id, get_item_type(id) == Gear.ApprenticeSword, get_item_stat(id, Stat.Attack))',
        'print(unequip(Slot.Weapon), get_equipped(Slot.Weapon), equip(id))',
        'print(len(get_items()), get_items(Slot.Helm), get_equipment()[Slot.Weapon])',
      ].join('\n'),
      ['equipment', 'item_sense', 'lists', 'len_tech'],
    );
    expect(s.diagnostics.map((d) => d.message)).toEqual([]);
    expect(out(s)).toEqual(expect.arrayContaining(['1 True 6', 'True None True']));
  });
  it('tipos errados dão erro pedagógico; equip inexistente só devolve False', () => {
    const bad = run('equip("espada")', ['equipment']);
    expect(bad.runState).toBe('ERROR');
    const none = run('print(equip(99))', ['equipment']);
    expect(out(none)).toContain('False');
  });
  it('equipar muda o ataque que o script enxerga', () => {
    const s = run(
      'a = get_stat(Stat.Attack)\nequip(get_items(Slot.Weapon)[1])\nprint(a, get_stat(Stat.Attack))',
      ['equipment', 'item_sense', 'lists'],
      (se) => {
        se.world.grantItem('bone_sword');
      },
    );
    expect([out(s), s.diagnostics.map((d) => d.message)]).toEqual([expect.arrayContaining(['19 22']), []]);
  });
});
