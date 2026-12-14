import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWorldState, type GameEvent } from '@dungeon/engine';
import { Session } from '../runtime/session';

/**
 * Balanceamento do RPG (05-F): estratégias A–F no interpretador real, 10 sementes × 4 inimigos de treino, 6000 ticks.
 * Cenário semeado: nível 6 com todos os conhecimentos de RPG e materiais fixos (NÃO é progressão legítima).
 * Só roda com BALANCE=1 e grava docs/balance-05-rpg.md.
 */
const RUN = !!process.env['BALANCE'];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const KINDS = ['Slime', 'Skeleton', 'CrystalElemental', 'EnergyElemental'] as const;
const HORIZON = 6000;
const LEVEL = Number(process.env['BALANCE_LEVEL'] ?? 6);
const L = (...l: string[]) => l.join('\n');
const TECHS = [
  'attack',
  'collect',
  'variables',
  'compare',
  'if',
  'else_elif',
  'while',
  'math',
  'movement',
  'lists',
  'resource_sense',
  'enemy_sense',
  'vitals',
  'mana_sense',
  'stat_sense',
  'training_field',
  'rest',
  'enemy_analysis',
  'skill_basics',
  'skill_magic',
  'skill_support',
  'effect_sense',
  'equipment',
  'item_sense',
  'crafting',
  'alchemy',
  'gear_upgrade',
  'recycling',
  'enchanting',
  'rune',
  'skeleton',
  'crystal',
  'energy',
  'bool_ops',
];

const head = (k: string) => `enter_training(Enemy.${k})`;
const A = (k: string) => L(head(k), 'while True:', '    attack()');
const C = (k: string) =>
  L(
    head(k),
    'while True:',
    '    if can_cast(Skill.PowerStrike):',
    '        cast(Skill.PowerStrike)',
    '    else:',
    '        attack()',
  );
const D = (k: string) =>
  L(
    head(k),
    'while True:',
    '    if get_health() < 40:',
    '        if can_use_item(Item.MinorHealthPotion):',
    '            use_item(Item.MinorHealthPotion)',
    '        elif can_cast(Skill.Heal):',
    '            cast(Skill.Heal)',
    '    if get_health() < 70 and can_cast(Skill.Guard):',
    '        cast(Skill.Guard)',
    '    if can_cast(Skill.PowerStrike):',
    '        cast(Skill.PowerStrike)',
    '    else:',
    '        attack()',
  );
const E = (k: string) =>
  L(
    head(k),
    'while True:',
    '    if get_health() < 40 and can_cast(Skill.Heal):',
    '        cast(Skill.Heal)',
    '    if enemy_nearby():',
    '        f = get_enemy_resistance(DamageType.Fire)',
    '        i = get_enemy_resistance(DamageType.Ice)',
    '        l = get_enemy_resistance(DamageType.Lightning)',
    '        if i <= f and i <= l and can_cast(Skill.FrostStrike):',
    '            cast(Skill.FrostStrike)',
    '        elif f <= l and can_cast(Skill.FireBurst):',
    '            cast(Skill.FireBurst)',
    '        elif can_cast(Skill.Shock):',
    '            cast(Skill.Shock)',
    '        else:',
    '            attack()',
    '    else:',
    '        attack()',
  );
const F = (k: string) =>
  L(
    'if can_craft(Recipe.MinorHealthPotion, 3):',
    '    craft(Recipe.MinorHealthPotion, 3)',
    ...D(k).split('\n'),
  );

interface Row {
  name: string;
  setup: (w: Session) => void;
  script: (k: string) => string;
}
const upgraded = (s: Session) => {
  const w = s.world;
  const uid = w.grantItem('bone_sword');
  w.equip(uid);
  for (let i = 0; i < 3; i++) w.upgradeItem(uid);
  w.enchantItem(uid, 'power');
  const armor = w.grantItem('bone_armor');
  w.equip(armor);
};
const stocked = (s: Session) => {
  s.world.state.bag = { minor_health: 3 };
};
const ROWS: Row[] = [
  { name: 'A — ataque básico', setup: () => {}, script: A },
  { name: 'B — equipamento aprimorado, ataque básico', setup: upgraded, script: A },
  { name: 'C — Golpe Poderoso + ataque', setup: () => {}, script: C },
  { name: 'D — sobrevivência (poção, cura, guarda)', setup: stocked, script: D },
  { name: 'E — elemental por resistência', setup: () => {}, script: E },
  {
    name: 'F — integrada (fabrica poções + D)',
    setup: (s) => {
      upgraded(s);
    },
    script: F,
  },
];

function one(row: Row, kind: string, seed: number) {
  const st = createWorldState(seed);
  st.techs = [...TECHS];
  st.level = LEVEL;
  st.introDone = true;
  Object.assign(st, { jelly: 200, bones: 60, crystals: 40, cores: 4, runes: 20, essence: 6 });
  const s = new Session(st);
  s.world.heal(10_000);
  s.world.restoreMana(10_000);
  row.setup(s);
  s.world.heal(10_000);
  s.world.restoreMana(10_000);
  let dealt = 0;
  let taken = 0;
  let mana = 0;
  const w = s.world;
  const orig = w.emit.bind(w);
  w.emit = (e: GameEvent) => {
    if (e.type === 'ENEMY_HIT') dealt += e.damage;
    if (e.type === 'HERO_HIT') taken += e.damage;
    if (e.type === 'SKILL_CAST') mana++;
    orig(e);
  };
  const mats0 = ['jelly', 'bones', 'crystals', 'cores', 'runes', 'essence'].reduce(
    (a, k) => a + (w.state as never as Record<string, number>)[k]!,
    0,
  );
  s.runCode(row.script(kind));
  s.advance(HORIZON);
  const mats1 = ['jelly', 'bones', 'crystals', 'cores', 'runes', 'essence'].reduce(
    (a, k) => a + (w.state as never as Record<string, number>)[k]!,
    0,
  );
  return {
    error: s.runState === 'ERROR' ? s.diagnostics[0]?.message : undefined,
    kills: w.stats.trainingKills,
    defeats: w.stats.heroDefeats,
    dealt,
    taken,
    casts: mana,
    potions: w.stats.potionsUsed,
    mats: mats0 - mats1,
    xp: w.state.xp,
  };
}

describe.skipIf(!RUN)('balanceamento do RPG', () => {
  it('estratégias A–F', () => {
    const out: string[] = [
      `# Balanceamento do RPG (05-F, medido) — nível ${LEVEL}`,
      '',
      `Interpretador real; ${SEEDS.length} sementes × ${KINDS.length} inimigos de treino × ${HORIZON} ticks; nível ${LEVEL} semeado com todos os conhecimentos de RPG e materiais fixos (**cenário semeado, não progressão legítima**). Valores: média por execução.`,
      '',
      '| Estratégia | Abates | Derrotas | Sobreviveu (%) | Dano causado/tick | Dano recebido/tick | Habilidades | Poções | Materiais gastos | Erros |',
      '|---|---|---|---|---|---|---|---|---|---|',
    ];
    for (const row of ROWS) {
      const rs = SEEDS.flatMap((sd) => KINDS.map((k) => one(row, k, sd)));
      const m = (f: (r: (typeof rs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
      const errs = rs.filter((r) => r.error);
      out.push(
        `| ${row.name} | ${m((r) => r.kills).toFixed(1)} | ${m((r) => r.defeats).toFixed(2)} | ${((100 * rs.filter((r) => r.defeats === 0).length) / rs.length).toFixed(0)} | ${(m((r) => r.dealt) / HORIZON).toFixed(3)} | ${(m((r) => r.taken) / HORIZON).toFixed(3)} | ${m((r) => r.casts).toFixed(1)} | ${m((r) => r.potions).toFixed(1)} | ${m((r) => r.mats).toFixed(1)} | ${errs.length}${errs[0] ? ` (${errs[0].error})` : ''} |`,
      );
      expect(errs.length, `${row.name}: ${errs[0]?.error}`).toBe(0);
    }
    writeFileSync(`docs/balance-05-rpg-n${LEVEL}.md`, out.join('\n') + '\n');
  }, 600_000);
});
