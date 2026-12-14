import { bossY } from './boss07';
import { LIB } from './strategies06';

/** Script físico para aproveitar janelas curtas sem reexecutar a busca de alvos entre golpes. */
export function tacticalBoss(enc: string, style: 'melee' | 'defensive' | 'hybrid'): string {
  if (enc === 'SlimeKing' && style === 'hybrid') return bossY(enc);
  return `${LIB}
def approach(t):
    x, y = get_position()
    p = get_enemy_position(t)
    if p == None:
        return
    ex, ey = p
    if ex > x and can_move(East):
        move(East)
    elif ex < x and can_move(West):
        move(West)
    elif ey > y and can_move(North):
        move(North)
    elif ey < y and can_move(South):
        move(South)
    else:
        for d in [North, East, South, West]:
            if can_move(d):
                move(d)
                break

def sidestep(t):
    cells = danger_cells()
    here = get_position()
    if here not in cells:
        return False
    p = get_enemy_position(t)
    best = None
    gap = 999
    for d in [East, North, South, West]:
        if can_move(d):
            x, y = after(d)
            if (x, y) not in cells:
                if p == None:
                    move(d)
                    return True
                delta = abs(x - p[0]) + abs(y - p[1])
                if delta < gap:
                    best = d
                    gap = delta
                if gap == 1:
                    break
    if best != None:
        move(best)
        return True
    return escape()

enter_encounter(Encounter.${enc})
t = -1
while active():
    if len(get_incoming_attacks()) > 0:
        ${style === 'defensive' ? 'if can_cast(Skill.Guard):\n            cast(Skill.Guard)\n        elif sidestep(t):' : 'if sidestep(t):'}
            continue
    if get_health() * 10 <= get_max_health() * 5:
        if can_use_item(Item.GreaterHealthPotion):
            use_item(Item.GreaterHealthPotion)
        elif can_cast(Skill.Heal):
            cast(Skill.Heal)
${
  enc === 'SkeletonEmperor'
    ? `    elif get_mana() < 10 and can_use_item(Item.GreaterManaPotion):
        use_item(Item.GreaterManaPotion)
    if len(get_enemies()) > 1 and get_enemy_type(t) == "skeleton_emperor":
        t = pick_target()
`
    : ''
}    d = get_enemy_distance(t)
    if d == None:
        t = pick_target()
        if t < 0:
            wait(10)
            continue
        d = get_enemy_distance(t)
    if d == None:
        continue
    if d <= 1:
        if can_cast(Skill.PowerStrike, t):
            cast(Skill.PowerStrike, t)
        else:
            attack(t)
    elif can_cast(Skill.Charge, t):
        cast(Skill.Charge, t)
${
  style === 'hybrid'
    ? `    elif can_cast(Skill.${enc === 'AncientHydra' ? 'FrostStrike' : 'FireBurst'}, t):
        cast(Skill.${enc === 'AncientHydra' ? 'FrostStrike' : 'FireBurst'}, t)
`
    : ''
}    else:
        approach(t)
`;
}
