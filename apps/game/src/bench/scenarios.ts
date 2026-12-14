/** Cenários de benchmark compartilhados pelo teste (vitest) e pelo executável independente (tools/bench-ab.mjs). */
const RICH = { jelly: 5000, bones: 500, crystals: 500, cores: 100, runes: 100, coins: 50000, energy: 200 };
export const SCRIPTS: Record<string, { code: string; arena: number; res?: Record<string, number> }> = {
  cpu_loop_1x1: { code: 'x = 0\nwhile True:\n    x = x + 1\n', arena: 1 },
  slime_1x1: { code: 'while True:\n    attack()\n    collect()\n', arena: 1 },
  patrol_3x3: {
    code: 'while True:\n    for y in range(3):\n        for x in range(3):\n            if enemy_nearby():\n                attack()\n            if can_collect():\n                collect()\n            move(East)\n        move(North)\n',
    arena: 3,
  },
  patrol_8x8: {
    code: 'def work():\n    if enemy_nearby():\n        attack()\n    if can_collect():\n        collect()\n\nwhile True:\n    for y in range(8):\n        for x in range(8):\n            work()\n            move(East)\n        move(North)\n',
    arena: 8,
  },
  collections_8x8: {
    code: 'seen = set()\nxs = []\nwhile True:\n    for y in range(8):\n        for x in range(8):\n            seen.add(get_position())\n            xs.append(x * y)\n            if len(xs) > 50:\n                xs = []\n            move(East)\n        move(North)\n',
    arena: 8,
  },
  economia_agua_1x1: {
    code: 'while True:\n    wait(200)\n    if get_resource(Resource.HolyWater) > 0:\n        use_holy_water()\n    attack()\n    collect()\n',
    arena: 1,
  },
  economia_energia_3x3: {
    code: 'set_energy_mode(EnergyMode.Auto)\nwhile True:\n    for y in range(3):\n        for x in range(3):\n            attack()\n            collect()\n            move(East)\n        move(North)\n',
    arena: 3,
    res: { energy: 200 },
  },
  economia_criaturas_2x2: {
    code: 'while True:\n    if get_enemy_type() == Enemy.Slime:\n        clear_tile()\n    if get_tile_type() == Tile.Stone:\n        prepare_circle()\n    if can_summon(Enemy.Skeleton):\n        summon(Enemy.Skeleton)\n    while get_enemy_state() == EnemyState.Materializing:\n        wait(10)\n    while can_attack():\n        attack()\n    collect()\n    move(East)\n    if get_pos_x() == 0:\n        move(North)\n',
    arena: 2,
    res: RICH,
  },
  // --- implementação 05 (sem referência pré-05: comparados só entre execuções do mesmo bundle) ---
  treino_slime: {
    code: 'enter_training(Enemy.Slime)\nwhile True:\n    if get_health() < 30:\n        rest()\n    attack()\n',
    arena: 1,
  },
  habilidades_treino: {
    code: 'enter_training(Enemy.Skeleton)\nwhile True:\n    if get_health() < 40 and can_cast(Skill.Heal):\n        cast(Skill.Heal)\n    if can_cast(Skill.FireBurst):\n        cast(Skill.FireBurst)\n    elif can_cast(Skill.Guard):\n        cast(Skill.Guard)\n    else:\n        attack()\n',
    arena: 1,
  },
  efeitos_periodicos: {
    code: 'enter_training(Enemy.Skeleton)\nwhile True:\n    if can_cast(Skill.FireBurst):\n        cast(Skill.FireBurst)\n    wait(50)\n    attack()\n',
    arena: 1,
  },
  crafting_ciclo: {
    code: 'while True:\n    if can_craft(Recipe.MinorHealthPotion, 5):\n        craft(Recipe.MinorHealthPotion, 5)\n    if can_craft(Recipe.StoneHelm):\n        craft(Recipe.StoneHelm)\n    items = get_items(Slot.Helm)\n    if len(items) > 1:\n        recycle_item(items[1])\n    wait(5)\n',
    arena: 1,
    res: {
      jelly: 5_000_000,
      bones: 500_000,
      crystals: 500_000,
      cores: 10_000,
      runes: 10_000,
      coins: 50_000,
      essence: 1000,
    },
  },
};
