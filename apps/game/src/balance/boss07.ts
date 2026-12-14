import { LIB } from './strategies06';

/**
 * Estratégias alternativas contra chefes (07, bloco D), em Python real, sobre a mesma biblioteca da 06.
 * S — corpo a corpo sincronizado: só começa uma ação se nenhum golpe anunciado que cobre a célula do aventureiro cai
 *     antes do fim dela (+ margem de reação); senão sai da área. Sem magia de dano.
 * Y — híbrido: magia da fraqueza quando há mana; corpo a corpo sincronizado quando não há.
 */
const SYNC = `
REACT = 60
def hit_window(dur):
    # tempo até o primeiro impacto que cobre a célula atual
    here = get_position()
    for a in get_incoming_attacks():
        cells = get_attack_cells(a)
        imp = get_attack_impact_tick(a)
        if cells != None and imp != None and here in cells and imp - get_tick() < dur + REACT:
            return False
    return True

def melee(t):
    if can_cast(Skill.PowerStrike, t) and hit_window(40):
        cast(Skill.PowerStrike, t)
    elif hit_window(100):
        attack(t)
    elif threatened():
        escape()
    else:
        wait(5)
`;

const HEAD = `while active():
    if has_effect(Effect.Poisoned) and can_use_item(Item.Antidote):
        use_item(Item.Antidote)
    elif get_health() * 100 < get_max_health() * 40 and can_use_item(Item.GreaterHealthPotion):
        use_item(Item.GreaterHealthPotion)
    elif threatened():
        if not escape():
            if can_cast(Skill.Guard):
                cast(Skill.Guard)
    elif get_health() * 100 < get_max_health() * 45 and can_cast(Skill.Heal):
        cast(Skill.Heal)
    else:
        t = pick_target()
        if t < 0:
            wait(10)
            continue
        d = get_enemy_distance(t)
`;

export const bossS = (enc: string) =>
  `${LIB}${SYNC}\nenter_encounter(Encounter.${enc})\n${HEAD}        if d == None:
            wait(5)
        elif d <= 1:
            melee(t)
        elif d <= 3 and can_cast(Skill.Charge, t) and hit_window(30):
            cast(Skill.Charge, t)
        else:
            step_toward(t)
`;

export const bossY = (enc: string) =>
  `${LIB}${SYNC}
SPELLS = [(Skill.FireBurst, DamageType.Fire), (Skill.ArcaneSlash, DamageType.Arcane), (Skill.Shock, DamageType.Lightning), (Skill.FrostStrike, DamageType.Ice)]
def best_spell(t):
    best = None
    best_r = 2.0
    for p in SPELLS:
        r = get_enemy_resistance(p[1], t)
        if r != None and r < best_r and can_cast(p[0], t):
            best = p[0]
            best_r = r
    return best
enter_encounter(Encounter.${enc})
${HEAD}        sp = best_spell(t)
        if d == None:
            wait(5)
        elif sp != None and hit_window(40):
            cast(sp, t)
        elif d <= 1:
            melee(t)
        elif d <= 3 and can_cast(Skill.Charge, t) and hit_window(30):
            cast(Skill.Charge, t)
        else:
            step_toward(t)
`;
