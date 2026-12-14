import { javaSource } from '@dungeon/scripting';

/**
 * Combate do Paladino escrito para Java: métodos estáticos, coordenadas inteiras e nenhuma coleção no
 * caminho de reação. As decisões seguem as famílias de chefes das outras classes (`bossFinal.ts`,
 * `strategies06.ts`); cada programa é Java próprio, sem tradução.
 */
export const JAVA_COMBAT = `    static final Direction[] DIRS = {North, East, South, West};
    static final int[] DX = {0, 1, 0, -1};
    static final int[] DY = {1, 0, -1, 0};
    static final Skill[] SPELLS = {Skill.FireBurst, Skill.ArcaneSlash, Skill.Shock, Skill.FrostStrike};
    static final DamageType[] ELEMENTS = {DamageType.Fire, DamageType.Arcane, DamageType.Lightning, DamageType.Ice};

    static int key(int x, int y) { return x * 100 + y; }

    static Set<Integer> danger() {
        Set<Integer> cells = new HashSet<>();
        for (int strike : get_incoming_attacks()) {
            int[][] area = get_attack_cells(strike);
            if (area != null) for (int[] cell : area) cells.add(key(cell[0], cell[1]));
        }
        return cells;
    }

    /** Sai da área marcada em um passo; sem saída direta, atravessa com dois. */
    static boolean escape(Set<Integer> cells) {
        int[] p = get_position();
        int exit = -1;
        for (int d = 0; d < 4; d++) {
            if (!can_move(DIRS[d])) continue;
            if (!cells.contains(key(p[0] + DX[d], p[1] + DY[d]))) { move(DIRS[d]); return true; }
            if (exit < 0) exit = d;
        }
        if (exit < 0) return false;
        move(DIRS[exit]);
        p = get_position();
        for (int d = 0; d < 4; d++) {
            if (can_move(DIRS[d]) && !cells.contains(key(p[0] + DX[d], p[1] + DY[d]))) { move(DIRS[d]); return true; }
        }
        return false;
    }

    static int priority(String kind) {
        switch (kind) {
            case "archer": return 0;
            case "goblin": return 1;
            case "vampire": return 2;
            case "spider": return 3;
            case "skeleton_guard": return 4;
            case "slime_king":
            case "skeleton_emperor": return 8;
            default: return 5;
        }
    }

    static int pickTarget() {
        int best = -1, rank = Integer.MAX_VALUE;
        for (int id : get_enemies()) {
            Integer distance = get_enemy_distance(id);
            String kind = get_enemy_type(id);
            if (distance == null || kind == null) continue;
            int value = priority(kind) * 100 + distance;
            if (value < rank) { best = id; rank = value; }
        }
        return best;
    }

    static void approach(int target) {
        int[] goal = get_enemy_position(target);
        if (goal == null) return;
        int[] p = get_position();
        int free = -1;
        for (int d = 0; d < 4; d++) {
            if (!can_move(DIRS[d])) continue;
            if ((goal[0] - p[0]) * DX[d] + (goal[1] - p[1]) * DY[d] > 0) { move(DIRS[d]); return; }
            if (free < 0) free = d;
        }
        if (free >= 0) move(DIRS[free]);
        else wait(5);
    }`;

const magic = (active: string) => `
    static Skill bestSpell(int target) {
        Skill best = null;
        double weakest = 2;
        for (int i = 0; i < SPELLS.length; i++) {
            Double resistance = get_enemy_resistance(ELEMENTS[i], target);
            if (resistance != null && resistance < weakest && can_cast(SPELLS[i], target)) {
                best = SPELLS[i];
                weakest = resistance;
            }
        }
        return best;
    }

    static void battle() {
        while (${active}) {
            if (has_effect(Effect.Poisoned) && can_use_item(Item.Antidote)) { use_item(Item.Antidote); continue; }
            int life = get_health() * 100 / get_max_health();
            if (life < 40 && can_use_item(Item.GreaterHealthPotion)) { use_item(Item.GreaterHealthPotion); continue; }
            if (get_mana() < 10 && can_use_item(Item.GreaterManaPotion)) { use_item(Item.GreaterManaPotion); continue; }
            if (get_incoming_attacks().length > 0) {
                Set<Integer> cells = danger();
                int[] p = get_position();
                if (cells.contains(key(p[0], p[1]))) { escape(cells); continue; }
            }
            if (life < 45 && can_cast(Skill.Heal)) { cast(Skill.Heal); continue; }
            int target = pickTarget();
            if (target < 0) { wait(10); continue; }
            Integer distance = get_enemy_distance(target);
            if (distance == null) { wait(5); continue; }
            Skill spell = bestSpell(target);
            if (spell != null) cast(spell, target);
            else if (distance <= 1) attack(target);
            else if (distance <= 3 && can_cast(Skill.Charge, target)) cast(Skill.Charge, target);
            else if (get_mana() < 10 && distance > 2) wait(30);
            else approach(target);
        }
    }`;
const inEncounter = 'get_encounter_state() != EncounterState.NotStarted';

export const javaMagic = (encounter: string) =>
  javaSource(
    `        enter_encounter(Encounter.${encounter});\n        battle();`,
    JAVA_COMBAT + magic(inEncounter),
  );

/** Reflexo: confere só a área que cobre o herói. Montar um conjunto de todas custaria a janela de reação. */
const COVERS = `    static boolean covers(int[][] area, int x, int y) {
        for (int[] cell : area) if (cell[0] == x && cell[1] == y) return true;
        return false;
    }`;

const footwork = (sweep: string) => `${COVERS}

    /** Sai da área sem perder o alcance: a diagonal do alvo ainda permite o próximo golpe. */
    static boolean evade(int[] strikes, int target) {
        int[] p = get_position();
        for (int strike : strikes) {
            int[][] area = get_attack_cells(strike);
            if (area == null || !covers(area, p[0], p[1])) continue;
            int[] goal = get_enemy_position(target);
            int best = -1, gap = Integer.MAX_VALUE;
            for (${sweep}) {
                int x = p[0] + DX[d], y = p[1] + DY[d];
                int distance = goal == null ? 0 : Math.abs(x - goal[0]) + Math.abs(y - goal[1]);
                if (distance >= gap || covers(area, x, y) || !can_move(DIRS[d])) continue;
                best = d;
                gap = distance;
                if (gap <= 2) break;
            }
            if (best < 0) return escape(danger());
            move(DIRS[best]);
            return true;
        }
        return false;
    }`;

const SHIELD = `${COVERS}

    static boolean evade(int[] strikes, int target) {
        int[] p = get_position();
        for (int strike : strikes) {
            int[][] area = get_attack_cells(strike);
            if (area == null || !covers(area, p[0], p[1])) continue;
            int through = -1;
            for (int d = 0; d < 4; d++) {
                if (!can_move(DIRS[d])) continue;
                if (!covers(area, p[0] + DX[d], p[1] + DY[d])) { move(DIRS[d]); return true; }
                through = d;
            }
            return through >= 0 && dodge(DIRS[through]);
        }
        return false;
    }`;

// O Rei persegue pelo canto oeste; contra os outros chefes, recuar para oeste e sul mantém um só alvo perto.
/** Espada e escudo: responde ao aviso antes de curar ou bater. `hybrid` acrescenta uma magia à distância. */
export function javaTacticalBoss(encounter: string, style: 'melee' | 'defensive' | 'hybrid'): string {
  const spell = encounter === 'AncientHydra' ? 'FrostStrike' : 'FireBurst';
  const timed = style !== 'defensive';
  return javaSource(
    `        enter_encounter(Encounter.${encounter});
        int target = -1;${timed ? '\n        long dodged = -1000;\n        int blows = 0;' : ''}
        while (${inEncounter}) {
            int[] strikes = get_incoming_attacks();
            if (strikes.length > 0) {
                ${style === 'defensive' ? 'if (can_cast(Skill.Guard)) cast(Skill.Guard);\n                else {' : '{'}
                    if (evade(strikes, target)) ${timed ? '{ dodged = get_tick(); blows = 1; continue; }' : 'continue;'}
                }
            }
            if (get_health() * 2 <= get_max_health()) {
                if (can_use_item(Item.GreaterHealthPotion)) { use_item(Item.GreaterHealthPotion); continue; }
                if (can_cast(Skill.Heal)) { cast(Skill.Heal); continue; }
            }
            ${
              encounter === 'SkeletonEmperor'
                ? `if (get_mana() < 10 && can_use_item(Item.GreaterManaPotion)) { use_item(Item.GreaterManaPotion); continue; }
            if (get_enemies().length > 1 && "skeleton_emperor".equals(get_enemy_type(target))) target = pickTarget();`
                : ''
            }
            Integer distance = get_enemy_distance(target);
            if (distance == null) {
                target = pickTarget();
                if (target < 0) { wait(10); continue; }
                distance = get_enemy_distance(target);
                if (distance == null) continue;
            }
            if (distance <= 1) {
                ${timed ? '// Bater tarde prende o herói no próximo aviso: espera e desvia primeiro.\n                if (blows <= 0 && get_tick() - dodged < 250) { wait(4); continue; }\n                blows--;' : ''}
                if (can_cast(Skill.PowerStrike, target)) cast(Skill.PowerStrike, target);
                else attack(target);
            } else if (can_cast(Skill.Charge, target)) cast(Skill.Charge, target);
            ${style === 'hybrid' ? `else if (can_cast(Skill.${spell}, target)) cast(Skill.${spell}, target);` : ''}
            else approach(target);
        }`,
    `${JAVA_COMBAT}

${style === 'defensive' ? SHIELD : footwork(encounter === 'SlimeKing' ? 'int d = 0; d < 4; d++' : 'int d = 3; d >= 0; d--')}`,
  );
}

/** Arena e Boss Rush: luta cada etapa e decide seguir com `continue_endgame`. */
export const javaEndgameProgram = (open: string) =>
  javaSource(
    `        ${open};
        do battle(); while (get_endgame_stage() != null && continue_endgame());`,
    JAVA_COMBAT + magic(inEncounter),
  );

/** Aliado da guilda: entra em cada etapa aberta pelo líder e luta enquanto houver aliados. */
export const javaEndgameAlly = () =>
  javaSource(
    `        for (int tries = 0; tries < 600; tries++) {
            if (join_ally_encounter(1)) battle();
            else wait(50);
        }`,
    JAVA_COMBAT + magic('get_allies().length > 0'),
  );
