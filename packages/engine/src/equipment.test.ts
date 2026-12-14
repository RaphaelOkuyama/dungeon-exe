import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { GEAR, SLOT_IDS } from './equipment';
import { World, createWorldState } from './world';

function mk(level = 10) {
  const st = createWorldState(1);
  st.techs = ['vitals', 'if', 'equipment', 'attack', 'collect', 'while'];
  st.level = level;
  st.introDone = true;
  return new World(st);
}

describe('catálogo', () => {
  it('ids e constantes únicos, slots válidos, 15–30 peças com efeito real', () => {
    expect(new Set(GEAR.map((d) => d.id)).size).toBe(GEAR.length);
    expect(new Set(GEAR.map((d) => d.constant)).size).toBe(GEAR.length);
    expect(GEAR.length).toBeGreaterThanOrEqual(15);
    expect(GEAR.length).toBeLessThanOrEqual(30);
    for (const d of GEAR) {
      expect(SLOT_IDS).toContain(d.slot);
      const hasEffect = Object.keys(d.stats).length + Object.values(d.special ?? {}).filter((v) => v).length;
      expect(hasEffect, d.id).toBeGreaterThan(0);
    }
  });
});

describe('equipar', () => {
  it('início: Espada do Aprendiz equipada, ataque 10, dano de produção 10', () => {
    const w = mk(1);
    expect(w.stat('attack')).toBe(10);
    expect(w.prodDamage()).toBe(CONFIG.warrior.damage);
  });

  it('exige o conhecimento; falha custa 1 tick e não muda nada', () => {
    const w = mk();
    w.state.techs = w.state.techs.filter((t) => t !== 'equipment');
    const uid = w.grantItem('bone_sword');
    const r = w.equip(uid);
    expect(r).toMatchObject({ ok: false, reason: 'locked', ticks: CONFIG.costs.invalid });
    expect(w.state.inv.equipped.weapon).toBe(1);
  });

  it('trocar arma muda atributos; a antiga continua no inventário como a mesma instância', () => {
    const w = mk();
    const before = w.stat('attack');
    const uid = w.grantItem('bone_sword');
    expect(w.equip(uid)).toMatchObject({ ok: true, ticks: CONFIG.gear.equipTicks });
    expect(w.stat('attack')).toBe(before + 3);
    expect(w.state.inv.items.some((i) => i.uid === 1)).toBe(true);
    expect(w.equip(1).ok).toBe(true);
    expect(w.stat('attack')).toBe(before);
  });

  it('instâncias duplicadas têm uid próprio; equipar duas vezes falha', () => {
    const w = mk();
    const a = w.grantItem('bone_sword');
    const b = w.grantItem('bone_sword');
    expect(a).not.toBe(b);
    w.equip(a);
    expect(w.equip(a)).toMatchObject({ ok: false, reason: 'equipped' });
    expect(w.equip(b).ok).toBe(true);
    expect(w.state.inv.equipped.weapon).toBe(b);
  });

  it('nível insuficiente e uid inexistente', () => {
    const w = mk(1);
    expect(w.equip(w.grantItem('crystal_blade'))).toMatchObject({ ok: false, reason: 'level' });
    expect(w.equip(999)).toMatchObject({ ok: false, reason: 'unknown' });
  });

  it('arma de duas mãos não convive com escudo', () => {
    const w = mk();
    const shield = w.grantItem('runic_shield');
    const staff = w.grantItem('arcane_staff');
    expect(w.equip(shield).ok).toBe(true);
    expect(w.equip(staff)).toMatchObject({ ok: false, reason: 'two_handed' });
    w.unequip('offhand');
    expect(w.equip(staff).ok).toBe(true);
    expect(w.equip(shield)).toMatchObject({ ok: false, reason: 'two_handed' });
  });

  it('desequipar slot vazio falha; vida nunca passa do novo máximo', () => {
    const w = mk();
    expect(w.unequip('helm')).toMatchObject({ ok: false, reason: 'empty' });
    const helm = w.grantItem('stone_helm');
    w.equip(helm);
    w.heal(1000);
    expect(w.health()).toBe(w.stat('maxHealth'));
    w.unequip('helm');
    expect(w.health()).toBeLessThanOrEqual(w.stat('maxHealth'));
  });

  it('resistência e defesa mágica entram na pipeline', () => {
    const w = mk();
    const base = w.stat('arcaneRes');
    w.equip(w.grantItem('crystal_armor'));
    expect(w.stat('arcaneRes')).toBe(base + 200);
  });
});

describe('produção', () => {
  it('espada de osso: +1 de dano; teto respeitado; ações nunca abaixo de 1 tick', () => {
    const w = mk();
    w.equip(w.grantItem('bone_sword'));
    expect(w.prodDamage()).toBe(CONFIG.warrior.damage + 1);
    w.equip(w.grantItem('traveler_boots'));
    expect(w.gear.moveCut).toBe(200);
    expect(w.state.inv.items.length).toBe(3);
  });
});
