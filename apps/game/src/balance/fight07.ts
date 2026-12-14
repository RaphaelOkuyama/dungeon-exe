/**
 * Estratégias de referência contra o Minotauro (07, bloco B), em Python real. Marcadores de instrumentação:
 * `print("S")` quando o script identifica o golpe anunciado e `print("D", ok)` quando pede a defesa.
 * O laço de combate é a função `fight()`; o duelo chama `fight()` direto e a exploração integrada (N) a chama
 * quando o Minotauro aparece.
 */
export const FIGHT_LIB = `
DIRS = [North, East, South, West]
def step(p, d):
    x, y = p
    if d == North:
        return (x, y + 1)
    if d == East:
        return (x + 1, y)
    if d == South:
        return (x, y - 1)
    return (x - 1, y)

def on_moved(cells):
    # gancho: a exploração integrada redefine para manter o mapa do script em dia
    return None

AWAY = {(0, 1): North, (1, 0): East, (0, -1): South, (-1, 0): West}
SIDES = {North: [East, West], South: [East, West], East: [North, South], West: [North, South]}
def escape():
    # esquiva barata: para longe do Minotauro (2 células saem das duas células anunciadas); senão para o lado
    here = get_position()
    pe = get_enemy_position(1)
    if pe == None:
        return False
    away = AWAY.get((here[0] - pe[0], here[1] - pe[1]))
    if away == None:
        return False
    cells = get_attack_cells(1)
    for d in [away] + SIDES[away]:
        if can_move(d):
            print("D")
            ok = dodge(d)
            print("O", ok)
            if ok:
                on_moved([step(here, d), get_position()])
            if ok and cells != None and get_position() in cells:
                # esquiva curta (parede na 2ª célula): mais um passo para fora da área anunciada
                for d2 in SIDES[d] + [d]:
                    if can_move(d2):
                        move(d2)
                        on_moved([get_position()])
                        return True
            return ok
    return False

REACT = 80
def safe(rec, dur):
    # recuperação começou em rec; próximo aviso em rec + REC; impacto WIND depois. Margem REACT para reagir.
    return rec >= 0 and rec + REC + WIND - get_tick() >= dur + REACT

def punish():
    # no começo do aviso o Minotauro fica parado: golpeia se ainda sobra tempo para esquivar depois
    imp = get_attack_impact_tick(1)
    if imp == None or get_enemy_distance(1) != 1:
        return False
    left = imp - get_tick()
    if left >= 40 + REACT and can_cast(Skill.PowerStrike):
        cast(Skill.PowerStrike)
        return True
    if left >= 100 + REACT:
        attack()
        return True
    return False

LAST = {'p': None, 'lost': 0}
def seek():
    # sem visão: vai até a última posição vista; desiste depois de algumas tentativas
    LAST['lost'] = LAST['lost'] + 1
    if LAST['lost'] > 12:
        return False
    if LAST['p'] == None:
        wait(20)
        return True
    here = get_position()
    p = LAST['p']
    for d in DIRS:
        nb = step(here, d)
        if abs(nb[0] - p[0]) + abs(nb[1] - p[1]) < abs(here[0] - p[0]) + abs(here[1] - p[1]) and can_move(d):
            move(d)
            on_moved([get_position()])
            return True
    wait(10)
    return True

def look_enemy():
    b = get_enemy_behavior(1)
    if b != None:
        LAST['p'] = get_enemy_position(1)
        LAST['lost'] = 0
    return b

def approach():
    pe = get_enemy_position(1)
    if pe == None:
        return False
    here = get_position()
    for d in DIRS:
        nb = step(here, d)
        if abs(nb[0] - pe[0]) + abs(nb[1] - pe[1]) < abs(here[0] - pe[0]) + abs(here[1] - pe[1]) and can_move(d):
            move(d)
            on_moved([get_position()])
            return True
    return False

def retreat():
    pe = get_enemy_position(1)
    here = get_position()
    if pe == None:
        return False
    for d in DIRS:
        nb = step(here, d)
        if abs(nb[0] - pe[0]) + abs(nb[1] - pe[1]) > abs(here[0] - pe[0]) + abs(here[1] - pe[1]) and can_move(d):
            move(d)
            on_moved([get_position()])
            return True
    return False

def heal_if(frac):
    if get_health() * 100 < get_max_health() * frac:
        if can_use_item(Item.GreaterHealthPotion):
            use_item(Item.GreaterHealthPotion)
            return True
        if can_use_item(Item.MinorHealthPotion):
            use_item(Item.MinorHealthPotion)
            return True
    return False
`;

/** I — ingênuo: aproxima e ataca sem olhar o aviso. */
const NAIVE = `
def fight():
    while True:
        b = look_enemy()
        if b == Behavior.Defeated:
            return
        if b == None:
            if not seek():
                return
            continue
        dd = get_enemy_distance(1)
        if dd == None or dd > 1:
            if not approach():
                wait(5)
        else:
            attack()
`;

/**
 * J — corpo a corpo inteligente: reage ao aviso primeiro; na recuperação só começa uma ação se ela termina com folga
 * antes do próximo aviso (tempo medido pelo próprio script com get_tick()).
 */
const MELEE = `
def fight():
    rec = -1
    while True:
        b = look_enemy()
        if b == Behavior.Defeated:
            return
        if b == None:
            if not seek():
                return
            continue
        if b == Behavior.Telegraphing:
            rec = -1
            if punish():
                continue
            print("S")
            if not escape() and can_cast(Skill.Guard):
                cast(Skill.Guard)
            continue
        dd = get_enemy_distance(1)
        if dd == None or dd > 1:
            if not approach():
                wait(3)
            continue
        if b == Behavior.Recovering:
            now = get_tick()
            if rec < 0:
                rec = now
            if heal_if(45):
                continue
            if safe(rec, 40) and can_cast(Skill.PowerStrike):
                cast(Skill.PowerStrike)
            elif safe(rec, 100):
                attack()
            else:
                wait(2)
        else:
            wait(2)
`;

/** K — defensivo: guarda/barreira/cura e poções cedo; ataca só com folga grande. */
const DEFENSIVE = `
def fight():
    rec = -1
    while True:
        b = look_enemy()
        if b == Behavior.Defeated:
            return
        if b == None:
            if not seek():
                return
            continue
        if b == Behavior.Telegraphing:
            print("S")
            rec = -1
            if not escape():
                if can_cast(Skill.ArcaneBarrier):
                    cast(Skill.ArcaneBarrier)
                elif can_cast(Skill.Guard):
                    cast(Skill.Guard)
            continue
        dd = get_enemy_distance(1)
        if dd == None or dd > 1:
            if not approach():
                wait(3)
            continue
        if b == Behavior.Recovering:
            now = get_tick()
            if rec < 0:
                rec = now
            if get_health() * 100 < get_max_health() * 60 and safe(rec, 30) and can_cast(Skill.Heal):
                cast(Skill.Heal)
            elif heal_if(55):
                pass
            elif safe(rec, 40) and can_cast(Skill.PowerStrike):
                cast(Skill.PowerStrike)
            elif safe(rec, 130):
                attack()
            else:
                wait(2)
        else:
            wait(2)
`;

/** L — mágico: mantém 2–4 células, lança magias com linha de visão, recua quando colado; esquiva no aviso. */
const MAGIC = `
SPELLS = [Skill.Shock, Skill.ArcaneSlash, Skill.FireBurst, Skill.FrostStrike]
def fight():
    while True:
        b = look_enemy()
        if b == Behavior.Defeated:
            return
        if b == None:
            if not seek():
                return
            continue
        if b == Behavior.Telegraphing:
            print("S")
            escape()
            continue
        heal_if(40)
        cast_ok = False
        for sp in SPELLS:
            if not cast_ok and can_cast(sp):
                cast(sp)
                cast_ok = True
        if cast_ok:
            continue
        dd = get_enemy_distance(1)
        if dd != None and dd <= 1 and b == Behavior.Recovering:
            if can_cast(Skill.PowerStrike):
                cast(Skill.PowerStrike)
            else:
                attack()
        elif dd != None and dd <= 2:
            if not retreat():
                wait(2)
        elif dd != None and dd > 4:
            if not approach():
                wait(3)
        else:
            wait(3)
`;

/** Híbrido (usado por N): magia quando pronta e segura, corpo a corpo sincronizado, defesa no aviso. */
const HYBRID = `
SPELLS = [Skill.Shock, Skill.ArcaneSlash, Skill.FireBurst, Skill.FrostStrike]
def fight():
    rec = -1
    while True:
        b = look_enemy()
        if b == Behavior.Defeated:
            return
        if b == None:
            if not seek():
                return
            continue
        if b == Behavior.Telegraphing:
            rec = -1
            if punish():
                continue
            print("S")
            if not escape() and can_cast(Skill.Guard):
                cast(Skill.Guard)
            continue
        dd = get_enemy_distance(1)
        now = get_tick()
        if b == Behavior.Recovering and rec < 0:
            rec = now
        if heal_if(45):
            continue
        if b == Behavior.Recovering and safe(rec, 40):
            done = False
            for sp in SPELLS:
                if not done and can_cast(sp):
                    cast(sp)
                    done = True
            if done:
                continue
            if dd != None and dd <= 1 and can_cast(Skill.PowerStrike):
                cast(Skill.PowerStrike)
                continue
            if dd != None and dd <= 1 and safe(rec, 100):
                attack()
                continue
        if dd == None:
            wait(3)
            continue
        if dd > 1:
            if not approach():
                wait(3)
            continue
        wait(2)
`;

export const FIGHTS: Record<string, string> = { I: NAIVE, J: MELEE, K: DEFENSIVE, L: MAGIC, N: HYBRID };
export const FIGHT_NAMES: Record<string, string> = {
  I: 'I — Combate ingênuo',
  J: 'J — Corpo a corpo sincronizado',
  K: 'K — Defensivo',
  L: 'L — Mágico (distância)',
  M: 'M — Fuga e evasão',
  N: 'N — Exploração integrada (híbrido)',
};

/** Tempos documentados no grimório (o jogador pode lê-los): recuperação até o próximo aviso e duração do aviso. */
export const timings = (t: { recover: number; windup: number }) =>
  `REC = ${t.recover + 5}\nWIND = ${t.windup}\n`;
/** Programa do duelo: tempos documentados + biblioteca + estratégia + `fight()`. */
export const duel = (id: string, t: { recover: number; windup: number }) =>
  timings(t) + FIGHT_LIB + FIGHTS[id]! + '\nfight()\n';

/** peças comuns/incomuns fabricáveis cedo (05), sem aprimoramento alto */
export const BASIC = ['bone_sword:1', 'runic_shield:0', 'stone_helm:0', 'bone_armor:1', 'traveler_boots:0'];
/** peças de exploração da 07 (sem o anel do Minotauro, que exige derrotá-lo) + arma básica */
export const EXPLORER = [
  'bone_sword:1',
  'arcane_lantern:0',
  'explorer_boots:0',
  'cartographer_amulet:0',
  'labyrinth_armor:0',
];
