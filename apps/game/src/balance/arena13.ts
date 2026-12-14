import { H_BODY, LIB } from './strategies06';

/**
 * Famílias de referência para Arena Mestre e Boss Rush (13, incremento C). Programas Python reais; toda decisão (alvo,
 * defesa, magia, consumível, continuar) está no código do jogador e usa só sensores públicos.
 *
 * H  — genérica da 06 (linha de base).
 * PD — física defensiva: guarda/esquiva no aviso, golpes na recuperação, distância contra arqueiros.
 * MA — mágica adaptativa: elemento por resistência, orçamento de mana, controle de distância.
 * HY — híbrida: magia na abertura e contra alvos frágeis, físico na recuperação, cura racionada.
 */
export const COMBAT13 = ['H', 'PD', 'MA', 'HY'] as const;
export type Combat13 = (typeof COMBAT13)[number];

const indent = (code: string) =>
  code
    .split('\n')
    .map((l) => (l ? '    ' + l : l))
    .join('\n');

/** Comum a PD, MA e HY: defesa antes de tudo (o aviso tem prazo), consumíveis por limiar, alvo por papel. */
const COMMON = `SPELLS = [(Skill.FireBurst, DamageType.Fire), (Skill.ArcaneSlash, DamageType.Arcane), (Skill.Shock, DamageType.Lightning), (Skill.FrostStrike, DamageType.Ice)]

def best_spell(t, limit):
    best = None
    best_r = limit
    for p in SPELLS:
        r = get_enemy_resistance(p[1], t)
        if r != None and r <= best_r and can_cast(p[0], t):
            best = p[0]
            best_r = r
    return best

def defend():
    if not threatened():
        return False
    if not escape() and can_cast(Skill.Guard):
        cast(Skill.Guard)
    return True

def supplies(hp_limit, mana_limit):
    if has_effect(Effect.Poisoned) and can_use_item(Item.Antidote):
        return use_item(Item.Antidote)
    if get_health() * 100 < get_max_health() * hp_limit and can_use_item(Item.GreaterHealthPotion):
        return use_item(Item.GreaterHealthPotion)
    if get_mana() < mana_limit and can_use_item(Item.GreaterManaPotion):
        return use_item(Item.GreaterManaPotion)
    return False

def role(t):
    k = get_enemy_type(t)
    if k == "archer":
        return 0
    if k == "chameleon":
        return 1
    if k == "wolf":
        return 2
    if k == "alpha_wolf":
        return 3
    return 4

def target():
    best = -1
    best_p = 99
    best_d = 99
    for e in get_enemies():
        d = get_enemy_distance(e)
        if d != None:
            p = role(e)
            if p < best_p or (p == best_p and d < best_d):
                best = e
                best_p = p
                best_d = d
    return best

def reserve():
    # mana guardada para a última etapa: 30% só na primeira luta, nada depois
    s = get_endgame_stage()
    if s == None or s >= 2:
        return 0
    return get_max_mana() * 30 // 100
`;

const PD = `while active():
    if defend():
        continue
    if supplies(35, 0):
        continue
    t = target()
    if t < 0:
        wait(5)
        continue
    d = get_enemy_distance(t)
    if d == None:
        wait(5)
    elif d <= 1:
        if ready_to_hit(t) and can_cast(Skill.PowerStrike, t):
            cast(Skill.PowerStrike, t)
        else:
            attack(t)
    elif d <= 3 and can_cast(Skill.Charge, t):
        cast(Skill.Charge, t)
    else:
        step_toward(t)
`;

const MA = `while active():
    if defend():
        continue
    if supplies(40, 12):
        continue
    if get_health() * 100 < get_max_health() * 45 and can_cast(Skill.Heal):
        cast(Skill.Heal)
        continue
    t = target()
    if t < 0:
        wait(5)
        continue
    d = get_enemy_distance(t)
    sp = best_spell(t, 2.0)
    if d == None:
        wait(5)
    elif sp != None:
        cast(sp, t)
    elif d <= 1:
        attack(t)
    elif get_mana() < 10 and d > 2:
        wait(20)
    else:
        step_toward(t)
`;

const HY = `while active():
    if defend():
        continue
    floor = 0
    if get_endgame_stage() == None or get_endgame_stage() >= 3:
        floor = 12
    if supplies(40, floor):
        continue
    t = target()
    if t < 0:
        wait(5)
        continue
    d = get_enemy_distance(t)
    spare = get_mana() > reserve()
    limit = 0.5
    if spare:
        limit = 2.0
    sp = best_spell(t, limit)
    if d == None:
        wait(5)
    elif d <= 1 and ready_to_hit(t) and can_cast(Skill.PowerStrike, t):
        cast(Skill.PowerStrike, t)
    elif sp != None:
        cast(sp, t)
    elif d <= 1:
        attack(t)
    elif get_health() * 100 < get_max_health() * 45 and spare and can_cast(Skill.Heal):
        cast(Skill.Heal)
    else:
        step_toward(t)
`;

const BODY: Record<Combat13, string> = { H: H_BODY, PD: COMMON + PD, MA: COMMON + MA, HY: COMMON + HY };

/** Abre a tentativa e luta cada etapa; entre etapas o script decide seguir (`continue_endgame`) ou parar. */
export function combatProgram(kind: Combat13, open: string): string {
  return `${LIB}
${open}
while True:
${indent(BODY[kind])}
    if get_endgame_stage() == None or not continue_endgame():
        break
`;
}

/**
 * Aliado da guilda (modos com equipe): entra em cada etapa aberta pelo líder com `join_ally_encounter` e luta com a
 * família indicada enquanto houver aliados. Nenhuma informação privada: só sensores públicos.
 */
export function allyProgram(kind: Combat13): string {
  const body = BODY[kind].replace('while active():', 'while len(get_allies()) > 0:');
  return `${LIB}
tries = 0
while tries < 600:
    tries = tries + 1
    if not join_ally_encounter(1):
        wait(50)
        continue
${indent(body)}
`;
}
