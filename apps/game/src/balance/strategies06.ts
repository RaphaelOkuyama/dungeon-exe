/**
 * Estratégias de combate espacial (06-G) como código Python do jogador. Rodam no interpretador real: nenhuma usa atalhos do motor.
 * Cada função devolve o programa completo para um encontro (`Encounter.X`).
 */
export const LIB = `
def danger_cells():
    cells = []
    for a in get_incoming_attacks():
        got = get_attack_cells(a)
        if got != None:
            for c in got:
                cells.append(c)
    return cells

def after(d):
    x, y = get_position()
    if d == North:
        return (x, y + 1)
    if d == East:
        return (x + 1, y)
    if d == South:
        return (x, y - 1)
    return (x - 1, y)

def nearest():
    best = -1
    best_d = 999
    for e in get_enemies():
        d = get_enemy_distance(e)
        if d != None and d < best_d:
            best = e
            best_d = d
    return best

def weakest():
    best = -1
    best_hp = 999999
    for e in get_enemies():
        d = get_enemy_distance(e)
        if d != None and d <= 1:
            hp = get_enemy_health(e)
            if hp != None and hp < best_hp:
                best = e
                best_hp = hp
    return best

def step_toward(e):
    x, y = get_position()
    pe = get_enemy_position(e)
    if pe == None:
        return False
    ex, ey = pe
    if ex > x and move(East):
        return True
    if ex < x and move(West):
        return True
    if ey > y and move(North):
        return True
    if ey < y and move(South):
        return True
    for d in [East, North, West, South]:
        if move(d):
            return True
    return False

def flee():
    cells = danger_cells()
    for d in [North, East, South, West]:
        if can_move(d) and not (after(d) in cells):
            move(d)
            return True
    return False

def threatened():
    return get_position() in danger_cells()

def escape():
    cells = danger_cells()
    for d in [North, East, South, West]:
        if can_move(d) and not (after(d) in cells):
            move(d)
            return True
    for d in [North, East, South, West]:
        if can_move(d):
            move(d)
            for d2 in [North, East, South, West]:
                if can_move(d2) and not (after(d2) in cells):
                    move(d2)
                    return True
    return False

def prio(t):
    if t == "archer":
        return 0
    if t == "goblin":
        return 1
    if t == "vampire":
        return 2
    if t == "spider":
        return 3
    if t == "skeleton_guard":
        return 4
    if t == "slime_king" or t == "skeleton_emperor":
        return 8
    return 5

def pick_target():
    best = -1
    best_p = 99
    best_d = 99
    for e in get_enemies():
        d = get_enemy_distance(e)
        t = get_enemy_type(e)
        if d != None and t != None:
            p = prio(t)
            if p < best_p or (p == best_p and d < best_d):
                best = e
                best_p = p
                best_d = d
    return best

def ready_to_hit(e):
    b = get_enemy_behavior(e)
    return b == Behavior.Recovering or b == Behavior.Stunned or b == Behavior.Idle or b == Behavior.Retreating

def active():
    return get_encounter_state() != EncounterState.NotStarted
`;

const wrap = (enc: string, body: string) => `${LIB}\nenter_encounter(Encounter.${enc})\n${body}`;

/** A — parado: entra e não faz nada além de esperar. */
export const stratA = (enc: string) =>
  wrap(
    enc,
    `while active():
    wait(50)
`,
  );

/** B — ingênuo: persegue o mais próximo e ataca. */
export const stratB = (enc: string) =>
  wrap(
    enc,
    `while active():
    e = nearest()
    if e < 0:
        wait(10)
    elif get_enemy_distance(e) != None and get_enemy_distance(e) <= 1:
        attack(e)
    else:
        step_toward(e)
`,
  );

/** C — como B, mas ataca o adjacente de menor vida. */
export const stratC = (enc: string) =>
  wrap(
    enc,
    `while active():
    w = weakest()
    if w >= 0:
        attack(w)
    else:
        e = nearest()
        if e < 0:
            wait(10)
        else:
            step_toward(e)
`,
  );

/** D — leitor de golpes anunciados: sai da área antes do impacto. */
export const stratD = (enc: string) =>
  wrap(
    enc,
    `while active():
    if threatened():
        flee()
    else:
        w = weakest()
        if w >= 0:
            attack(w)
        else:
            e = nearest()
            if e < 0:
                wait(10)
            else:
                step_toward(e)
`,
  );

/** E — D + esquiva, Investida, Golpe Poderoso e Cura. */
export const stratE = (enc: string) =>
  wrap(
    enc,
    `while active():
    if threatened():
        if not dodge(East):
            if not dodge(North):
                flee()
    elif get_health() * 100 < get_max_health() * 40 and can_cast(Skill.Heal):
        cast(Skill.Heal)
    else:
        w = weakest()
        if w >= 0:
            if can_cast(Skill.PowerStrike, w):
                cast(Skill.PowerStrike, w)
            else:
                attack(w)
        else:
            e = nearest()
            if e < 0:
                wait(10)
            elif can_cast(Skill.Charge, e):
                cast(Skill.Charge, e)
            else:
                step_toward(e)
`,
  );

/** F — E + poções e antídoto (a mochila é semeada pelo cenário). */
export const stratF = (enc: string) =>
  wrap(
    enc,
    `while active():
    if has_effect(Effect.Poisoned) and can_use_item(Item.Antidote):
        use_item(Item.Antidote)
    elif get_health() * 100 < get_max_health() * 35 and can_use_item(Item.GreaterHealthPotion):
        use_item(Item.GreaterHealthPotion)
    elif threatened():
        if not dodge(East):
            if not dodge(North):
                flee()
    elif get_health() * 100 < get_max_health() * 40 and can_cast(Skill.Heal):
        cast(Skill.Heal)
    else:
        w = weakest()
        if w >= 0:
            if can_cast(Skill.PowerStrike, w):
                cast(Skill.PowerStrike, w)
            else:
                attack(w)
        else:
            e = nearest()
            if e < 0:
                wait(10)
            elif can_cast(Skill.Charge, e):
                cast(Skill.Charge, e)
            else:
                step_toward(e)
`,
  );

export const GENERIC: Record<string, (enc: string) => string> = {
  A: stratA,
  B: stratB,
  C: stratC,
  D: stratD,
  E: stratE,
  F: stratF,
};

/** H — tático: lança a magia à qual o alvo é mais vulnerável (alcance 4), sai da área anunciada, prioriza alvos, usa poções e antídoto. */
export const stratH = (enc: string) => wrap(enc, H_BODY);
/** Corpo da estratégia H (sem a entrada): reutilizado pelo endgame, que abre as lutas por `enter_*`. */
export const H_BODY = `SPELLS = [(Skill.FireBurst, DamageType.Fire), (Skill.ArcaneSlash, DamageType.Arcane), (Skill.Shock, DamageType.Lightning), (Skill.FrostStrike, DamageType.Ice)]

def best_spell(t):
    best = None
    best_r = 2.0
    for p in SPELLS:
        r = get_enemy_resistance(p[1], t)
        if r != None and r < best_r and can_cast(p[0], t):
            best = p[0]
            best_r = r
    return best

while active():
    if has_effect(Effect.Poisoned) and can_use_item(Item.Antidote):
        use_item(Item.Antidote)
    elif get_health() * 100 < get_max_health() * 40 and can_use_item(Item.GreaterHealthPotion):
        use_item(Item.GreaterHealthPotion)
    elif get_mana() < 10 and can_use_item(Item.GreaterManaPotion):
        use_item(Item.GreaterManaPotion)
    elif threatened():
        escape()
    elif get_health() * 100 < get_max_health() * 45 and can_cast(Skill.Heal):
        cast(Skill.Heal)
    else:
        t = pick_target()
        if t < 0:
            wait(10)
        else:
            d = get_enemy_distance(t)
            sp = best_spell(t)
            if d == None:
                wait(5)
            elif sp != None:
                cast(sp, t)
            elif d <= 1:
                attack(t)
            elif d <= 3 and can_cast(Skill.Charge, t):
                cast(Skill.Charge, t)
            elif get_mana() < 10 and d > 2:
                wait(30)
            else:
                step_toward(t)
`;

GENERIC['H'] = stratH;

/** G — tático corpo a corpo: prioriza alvos, sai da área anunciada, usa poções, Golpe Poderoso e Investida (sem magia). */
export const stratG = (enc: string) =>
  wrap(
    enc,
    `while active():
    if has_effect(Effect.Poisoned) and can_use_item(Item.Antidote):
        use_item(Item.Antidote)
    elif get_health() * 100 < get_max_health() * 40 and can_use_item(Item.GreaterHealthPotion):
        use_item(Item.GreaterHealthPotion)
    elif threatened():
        escape()
    elif get_health() * 100 < get_max_health() * 45 and can_cast(Skill.Heal):
        cast(Skill.Heal)
    else:
        t = pick_target()
        if t < 0:
            wait(10)
        else:
            d = get_enemy_distance(t)
            if d == None:
                wait(5)
            elif d <= 1:
                if ready_to_hit(t) or get_enemy_behavior(t) == Behavior.Chasing:
                    if can_cast(Skill.PowerStrike, t):
                        cast(Skill.PowerStrike, t)
                    else:
                        attack(t)
                else:
                    wait(10)
            elif d <= 3 and can_cast(Skill.Charge, t):
                cast(Skill.Charge, t)
            else:
                step_toward(t)
`,
  );

GENERIC['G'] = stratG;
