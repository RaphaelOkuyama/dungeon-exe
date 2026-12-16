import { cSource } from '@dungeon/scripting';
import { C_ABYSS_PLANNER } from './cDungeonPlanner';

const directions = `static const Direction dirs[] = {EAST, NORTH, WEST, SOUTH};
static const int dx[] = {1, 0, -1, 0};
static const int dy[] = {0, 1, 0, -1};

static bool covers(IntGrid cells, int x, int y) {
    for (int i = 0; i < cells.len; i++)
        if (cells.items[i].items[0] == x && cells.items[i].items[1] == y) return true;
    return false;
}`;

/** Mesmo combate tático do Necromante: esquiva, cura, magia pela menor resistência e corpo a corpo. */
export const C_COMBAT = `${directions}

static bool evade(void) {
    IntArray threats = get_incoming_attacks();
    if (threats.len == 0) return false;
    IntArray here = get_position();
    for (int t = 0; t < threats.len; t++) {
        IntGrid cells = get_attack_cells(threats.items[t]);
        if (cells.len == 0 || !covers(cells, here.items[0], here.items[1])) continue;
        if (cells.len > 2 && can_cast(SKILL_GUARD)) {
            cast(SKILL_GUARD);
            return true;
        }
        int possible = -1;
        for (int d = 0; d < 4; d++) {
            if (!can_move(dirs[d])) continue;
            if (!covers(cells, here.items[0] + dx[d], here.items[1] + dy[d])) {
                move(dirs[d]);
                return true;
            }
            possible = d;
        }
        if (possible >= 0 && dodge(dirs[possible])) return true;
    }
    return false;
}

static bool walk(IntArray goal) {
    if (goal.len == 0) return false;
    IntArray here = get_position();
    for (int d = 0; d < 4; d++)
        if ((goal.items[0] - here.items[0]) * dx[d] + (goal.items[1] - here.items[1]) * dy[d] > 0 && can_move(dirs[d])) {
            move(dirs[d]);
            return true;
        }
    for (int d = 0; d < 4; d++)
        if (can_move(dirs[d])) {
            move(dirs[d]);
            return true;
        }
    return false;
}

static int pick(void) {
    int target = -1, best = INT_MAX;
    IntArray enemies = get_enemies();
    for (int i = 0; i < enemies.len; i++) {
        int id = enemies.items[i], gap;
        if (!get_enemy_distance(id, &gap)) continue;
        const char *type = get_enemy_type(id);
        if (type != NULL && strcmp(type, "archer") == 0) gap -= 8;
        else if (type != NULL && strcmp(type, "slime_king") == 0) gap -= 4;
        if (gap < best) {
            target = id;
            best = gap;
        }
    }
    return target;
}

static bool spell(int target, Skill *best) {
    static const Skill spells[] = {SKILL_FIRE_BURST, SKILL_FROST_STRIKE, SKILL_SHOCK, SKILL_ARCANE_SLASH};
    static const DamageType types[] = {DAMAGE_TYPE_FIRE, DAMAGE_TYPE_ICE, DAMAGE_TYPE_LIGHTNING, DAMAGE_TYPE_ARCANE};
    bool found = false;
    double score = 2.0;
    for (int i = 0; i < 4; i++) {
        double resistance;
        if (get_enemy_resistance(types[i], target, &resistance) && resistance < score && can_cast(spells[i], target)) {
            score = resistance;
            *best = spells[i];
            found = true;
        }
    }
    return found;
}

static void fight(bool magic, bool defense, bool hybrid) {
    int target = -1;
    int max = get_max_health();
    while (get_world_type() == WORLD_TYPE_COMBAT && is_alive()) {
        if (evade()) continue;
        if (has_effect(EFFECT_POISONED) && can_use_item(ITEM_ANTIDOTE)) {
            use_item(ITEM_ANTIDOTE);
            continue;
        }
        if (get_health() * 2 < max) {
            if (can_use_item(ITEM_GREATER_HEALTH_POTION)) {
                use_item(ITEM_GREATER_HEALTH_POTION);
                continue;
            }
            if (defense && can_cast(SKILL_HEAL)) {
                cast(SKILL_HEAL);
                continue;
            }
        }
        if (magic && get_mana() < 10 && can_use_item(ITEM_GREATER_MANA_POTION)) {
            use_item(ITEM_GREATER_MANA_POTION);
            continue;
        }
        int gap = 0;
        bool ok = false;
        if (target >= 0) ok = get_enemy_distance(target, &gap);
        if (!ok || gap > 1) {
            target = pick();
            if (target >= 0) ok = get_enemy_distance(target, &gap);
        }
        if (!ok) {
            wait(8);
            continue;
        }
        Skill skill;
        if (magic && (!hybrid || gap > 1) && spell(target, &skill)) {
            cast(skill, target);
            continue;
        }
        if (gap <= 1) {
            if (can_cast(SKILL_POWER_STRIKE, target)) cast(SKILL_POWER_STRIKE, target);
            else attack(target);
            continue;
        }
        if (gap <= 3 && can_cast(SKILL_CHARGE, target)) {
            cast(SKILL_CHARGE, target);
            continue;
        }
        if (!walk(get_enemy_position(target))) wait(5);
    }
}`;

const enumName = (member: string) => member.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();

export const fightC = (encounter: string, magic = true, defense = true, hybrid = false) =>
  cSource(
    `    enter_encounter(ENCOUNTER_${enumName(encounter)});\n    fight(${magic}, ${defense}, ${hybrid});`,
    C_COMBAT,
  );

export const cEndgameProgram = (open: string) =>
  cSource(
    `    ${open};\n    int stage;\n    while (true) {\n        fight(true, true, false);\n        if (!get_endgame_stage(&stage) || !continue_endgame()) break;\n    }`,
    C_COMBAT,
  );
export const cEndgameAlly = () =>
  cSource(
    '    for (int i = 0; i < 600; i++) {\n        if (join_ally_encounter(1)) fight(true, true, false);\n        else wait(50);\n    }',
    C_COMBAT,
  );

/** Coordenadas viram índice (x+1)*64 + (y+1); conjuntos usam carimbo de geração em vez de limpar arrays. */
const EXPLORER = `${directions}

#define CELLS 4096
#define IDS 512

static int seenAt[CELLS], seenGen = 1, mappedCount, route[CELLS], routeLen;
static bool mapped[CELLS], used[IDS], scanned[IDS];
static int hazardHead[CELLS], hazardTail[CELLS], hazardNext[CELLS], hazardTrap[CELLS], hazards;

static int cellOf(int x, int y) { return (x + 1) * 64 + y + 1; }

static void addHazard(int c, int trap) {
    hazardTrap[++hazards] = trap;
    if (hazardHead[c] == 0) hazardHead[c] = hazards;
    else hazardNext[hazardTail[c]] = hazards;
    hazardTail[c] = hazards;
}

static bool dangerous(int c) {
    for (int k = hazardHead[c]; k != 0; k = hazardNext[k]) {
        int trap = hazardTrap[k];
        TrapState state;
        long next;
        if (!get_trap_state(trap, &state)) continue;
        if (state != TRAP_STATE_IDLE) return true;
        if (get_trap_next_activation(trap, &next) && next - get_tick() < 70) return true;
    }
    return false;
}

static void recover_health(void) {
    if (has_effect(EFFECT_POISONED) && can_use_item(ITEM_ANTIDOTE)) use_item(ITEM_ANTIDOTE);
    if (get_health() * 2 < get_max_health()) {
        if (can_use_item(ITEM_GREATER_HEALTH_POTION)) use_item(ITEM_GREATER_HEALTH_POTION);
        else if (can_cast(SKILL_HEAL)) cast(SKILL_HEAL);
    }
}

static bool step_toward(IntArray p) {
    IntArray h = get_position();
    for (int d = 0; d < 4; d++)
        if ((p.items[0] - h.items[0]) * dx[d] + (p.items[1] - h.items[1]) * dy[d] > 0 && can_move(dirs[d])) {
            move(dirs[d]);
            return true;
        }
    return false;
}

static void duel(void) {
    for (int turn = 0; turn < 180 && get_enemies().len > 0; turn++) {
        recover_health();
        IntArray enemies = get_enemies();
        if (enemies.len == 0) break;
        int enemy = enemies.items[0], gap = 0;
        Behavior behavior = 0;
        get_enemy_distance(enemy, &gap);
        get_enemy_behavior(enemy, &behavior);
        if (behavior == BEHAVIOR_TELEGRAPHING) {
            IntArray here = get_position();
            IntGrid cells = get_attack_cells(1);
            bool moved = false;
            for (int d = 0; d < 4; d++)
                if (can_move(dirs[d]) && !covers(cells, here.items[0] + dx[d], here.items[1] + dy[d])) {
                    move(dirs[d]);
                    moved = true;
                    break;
                }
            if (!moved && can_cast(SKILL_GUARD)) cast(SKILL_GUARD);
            continue;
        }
        if (behavior == BEHAVIOR_RECOVERING) {
            if (can_cast(SKILL_SHOCK)) {
                cast(SKILL_SHOCK);
                continue;
            }
            if (can_cast(SKILL_ARCANE_SLASH)) {
                cast(SKILL_ARCANE_SLASH);
                continue;
            }
            if (gap <= 1 && can_cast(SKILL_POWER_STRIKE)) {
                cast(SKILL_POWER_STRIKE);
                continue;
            }
            if (gap <= 1) {
                attack();
                continue;
            }
        }
        if (gap > 1) {
            IntArray p = get_enemy_position(enemy);
            if (p.len > 0 && step_toward(p)) continue;
        }
        wait(10);
    }
}

static bool near(int obj, int x, int y) {
    IntArray p = get_object_position(obj);
    return p.len > 0 && abs(p.items[0] - x) + abs(p.items[1] - y) <= 1;
}

static void explore(int goal) {
    bool chest = false;
    int restarts = 0;
    for (int lap = 0; lap < 3200 && get_world_type() == WORLD_TYPE_DUNGEON && is_alive(); lap++) {
        IntArray at = get_position();
        int x = at.items[0], y = at.items[1];
        seenAt[cellOf(x, y)] = seenGen;
        if (goal == 2) {
            IntGrid tiles = get_visible_tiles();
            for (int i = 0; i < tiles.len; i++) {
                int c = cellOf(tiles.items[i].items[0], tiles.items[i].items[1]);
                if (!mapped[c]) {
                    mapped[c] = true;
                    mappedCount++;
                }
            }
            if (mappedCount >= 35) {
                leave_dungeon();
                return;
            }
        }
        IntArray traps = get_traps();
        for (int i = 0; i < traps.len; i++) {
            int trap = traps.items[i];
            if (scanned[trap]) continue;
            IntGrid cells = get_trap_cells(trap);
            if (cells.len == 0) continue;
            scanned[trap] = true;
            for (int j = 0; j < cells.len; j++) addHazard(cellOf(cells.items[j].items[0], cells.items[j].items[1]), trap);
        }
        bool changed = false;
        IntArray objects = get_objects();
        for (int i = 0; i < objects.len; i++) {
            int obj = objects.items[i];
            if (!near(obj, x, y)) continue;
            DungeonObject kind = 0;
            TrapState state = 0;
            get_object_type(obj, &kind);
            DungeonObject target = goal == 1 ? OBJECT_ENTRY : OBJECT_EXIT;
            if (kind == target && (goal != 1 || chest) && interact(obj)) return;
            if (used[obj]) continue;
            switch (kind) {
            case OBJECT_TRAP:
                get_trap_state(obj, &state);
                if (state == TRAP_STATE_IDLE && interact(obj)) used[obj] = true;
                break;
            case OBJECT_CHEST:
                if (interact(obj)) used[obj] = chest = changed = true;
                break;
            case OBJECT_DOOR:
            case OBJECT_KEY:
            case OBJECT_PLATE:
                if (interact(obj)) used[obj] = changed = true;
                break;
            default:
                break;
            }
        }
        if (goal == 1 && get_enemies().len > 0) {
            duel();
            changed = true;
        }
        if (changed) {
            seenGen++;
            routeLen = 0;
            continue;
        }
        if (goal == 1 || goal == 3) recover_health();
        int moveDir = -1;
        bool risk = false;
        for (int d = 0; d < 4; d++) {
            int n = cellOf(x + dx[d], y + dy[d]);
            if (seenAt[n] == seenGen || !can_move(dirs[d]) || get_tile_type(dirs[d]) == TILE_LAVA) continue;
            if (dangerous(n)) {
                risk = true;
                continue;
            }
            moveDir = d;
            route[routeLen++] = (d + 2) % 4;
            break;
        }
        if (moveDir < 0 && risk && !dangerous(cellOf(x, y))) {
            wait(20);
            continue;
        }
        if (moveDir < 0 && routeLen > 0) {
            int next = route[routeLen - 1];
            if (dangerous(cellOf(x + dx[next], y + dy[next]))) {
                wait(15);
                continue;
            }
            moveDir = next;
            routeLen--;
        }
        if (moveDir >= 0 && can_move(dirs[moveDir])) {
            move(dirs[moveDir]);
            continue;
        }
        if (++restarts > 9) return;
        objects = get_objects();
        for (int i = 0; i < objects.len; i++) {
            int obj = objects.items[i];
            if (!near(obj, x, y)) continue;
            DungeonObject kind = 0;
            get_object_type(obj, &kind);
            if (kind == OBJECT_PLATE || kind == OBJECT_MIRROR || kind == OBJECT_RUNE) interact(obj);
        }
        seenGen++;
        routeLen = 0;
        wait(30);
    }
}`;

/** Busca em grade com memória, retorno pela pilha e resolução dos mecanismos já observados. */
const CRYPT = `static const Direction dirs[] = {EAST, NORTH, SOUTH, WEST};
static const int offset[] = {24, 1, -1, -24};
static bool known[576], handled[250], typed[250];
static int oneAt[576], next[250], spot[250], runes[4], mirrors[4], mirrorCount;
static DungeonObject kinds[250];
static int receiver = 0, glyph = 1, mirrorMask = 0, mappedObjects = 0;
static int prevAt[576], prev[576], prevGen, queue[576], path[576], visitedAt[576], visitGen = 1, trail[4096];

static int cellOf(IntArray p) { return p.items[0] * 24 + p.items[1]; }

static int gap(int a, int b) { return abs(a / 24 - b / 24) + abs(a % 24 - b % 24); }

static bool valid(int cell, int direction) {
    switch (direction) {
    case 0:
        return cell < 552;
    case 3:
        return cell >= 24;
    case 1:
        return cell % 24 != 23;
    }
    return cell % 24 != 0;
}

/** Campo do mapa de informações; ausente vira VALUE_NULL. */
static Value field(int id, const char *name) {
    ValueMap info = get_object_info(id);
    for (int i = 0; i < info.len; i++)
        if (info.keys[i].kind == VALUE_STRING && strcmp(info.keys[i].s, name) == 0) return info.values[i];
    return value_null();
}

static int number(int id, const char *name) {
    Value v = field(id, name);
    return v.kind == VALUE_INT ? (int)v.i : 0;
}

static void mapObjects(void) {
    IntArray objects = get_objects();
    if (objects.len == mappedObjects) return;
    mappedObjects = objects.len;
    for (int i = 0; i < objects.len; i++) {
        int id = objects.items[i];
        if (typed[id]) continue;
        IntArray point = get_object_position(id);
        if (point.len == 0) continue;
        int cell = cellOf(point);
        DungeonObject kind;
        if (!get_object_type(id, &kind)) continue;
        kinds[id] = kind;
        typed[id] = true;
        spot[id] = cell;
        switch (kind) {
        case OBJECT_RUNE: {
            int value = number(id, "glyph");
            if (value > 0 && value < 4) runes[value] = id;
            break;
        }
        case OBJECT_MIRROR:
            if (mirrorCount < 4) mirrors[mirrorCount++] = id;
            break;
        case OBJECT_RECEIVER:
            receiver = id;
            break;
        case OBJECT_KEY:
        case OBJECT_DOOR:
        case OBJECT_EXIT:
        case OBJECT_TRAP:
            next[id] = oneAt[cell];
            oneAt[cell] = id;
            break;
        default:
            break;
        }
    }
}

static bool goNear(int target) {
    int start = cellOf(get_position());
    if (gap(start, target) <= 1) return true;
    int head = 0, tail = 0, goal = -1;
    prevGen++;
    queue[tail++] = start;
    prevAt[start] = prevGen;
    prev[start] = start;
    while (head < tail) {
        int cell = queue[head++];
        if (gap(cell, target) <= 1) {
            goal = cell;
            break;
        }
        for (int d = 0; d < 4; d++) {
            int n = cell + offset[d];
            if (valid(cell, d) && known[n] && prevAt[n] != prevGen) {
                prevAt[n] = prevGen;
                prev[n] = cell;
                queue[tail++] = n;
            }
        }
    }
    if (goal < 0) return false;
    int length = 0;
    for (int n = goal; n != start; n = prev[n]) path[length++] = n;
    int here = start;
    for (int i = length - 1; i >= 0; i--) {
        int n = path[i];
        for (int d = 0; d < 4; d++)
            if (here + offset[d] == n) {
                if (!can_move(dirs[d])) return false;
                move(dirs[d]);
                break;
            }
        here = n;
    }
    return true;
}

static bool lit(void) {
    Value v = field(receiver, "lit");
    return v.kind == VALUE_BOOL && v.b;
}

static bool mechanism(void) {
    if (glyph <= 3 && runes[1] > 0 && runes[2] > 0 && runes[3] > 0) {
        bool progress = false;
        while (glyph <= 3) {
            int id = runes[glyph];
            if (!goNear(spot[id]) || !interact(id)) break;
            glyph++;
            progress = true;
        }
        if (progress) return true;
    }
    if (receiver == 0 || mirrorCount != 3 || lit()) return false;
    for (; mirrorMask < 8; mirrorMask++) {
        for (int i = 0; i < mirrorCount; i++) {
            int id = mirrors[i];
            if (number(id, "angle") != ((mirrorMask >> i) & 1) && goNear(spot[id])) interact(id);
        }
        if (lit()) {
            mirrorMask++;
            return true;
        }
    }
    return false;
}

static void explore(void) {
    int trailLen = 0;
    for (int turn = 0; turn < 600 && is_alive(); turn++) {
        int here = cellOf(get_position());
        if (!known[here]) {
            known[here] = true;
            mapObjects();
        }
        if (turn % 4 == 0 && get_health() * 2 < get_max_health()) {
            if (can_use_item(ITEM_GREATER_HEALTH_POTION)) use_item(ITEM_GREATER_HEALTH_POTION);
            else if (can_cast(SKILL_HEAL)) cast(SKILL_HEAL);
        }
        bool reset = false;
        for (int d = -1; d < 4; d++) {
            int cell = here;
            if (d >= 0) {
                if (!valid(here, d)) continue;
                cell += offset[d];
            }
            for (int id = oneAt[cell]; id != 0; id = next[id]) {
                if (handled[id]) continue;
                TrapState state = 0;
                switch (kinds[id]) {
                case OBJECT_EXIT:
                    if (interact(id)) return;
                    break;
                case OBJECT_KEY:
                    if (interact(id)) handled[id] = reset = true;
                    break;
                case OBJECT_DOOR:
                    if (get_keys().len > 0 && interact(id)) handled[id] = true;
                    break;
                case OBJECT_TRAP:
                    get_trap_state(id, &state);
                    if (state == TRAP_STATE_IDLE && interact(id)) handled[id] = true;
                    break;
                default:
                    break;
                }
            }
        }
        if (reset) {
            visitGen++;
            trailLen = 0;
        }
        visitedAt[here] = visitGen;
        int choice = -1;
        for (int d = 0; d < 4; d++)
            if (valid(here, d) && visitedAt[here + offset[d]] != visitGen && can_move(dirs[d])) {
                choice = d;
                break;
            }
        if (choice >= 0) {
            move(dirs[choice]);
            trail[trailLen++] = 3 - choice;
        } else if (trailLen > 0) {
            int back = trail[--trailLen];
            if (can_move(dirs[back])) move(dirs[back]);
        } else if (mechanism()) {
            visitGen++;
        } else {
            turn = 600;
        }
    }
    if (get_world_type() == WORLD_TYPE_DUNGEON) leave_dungeon();
}`;

export const exploreC = (site: 'Crypt' | 'Crystal' | 'Maze', size = 5) =>
  site === 'Crypt'
    ? cSource('    if (enter_dungeon(DUNGEON_CRYPT)) explore();', CRYPT)
    : cSource(
        `${site === 'Maze' ? `    create_maze(${size});\n` : ''}    enter_dungeon(DUNGEON_${site.toUpperCase()});\n    explore(${site === 'Maze' ? 1 : site === 'Crystal' ? 2 : 0});`,
        EXPLORER,
      );

/** Abismo em C com o mesmo planejador por andar do Feiticeiro e do Necromante. */
export const abyssC = (difficulty: string, floors: number) =>
  cSource(
    `    prepare();
    enter_abyss("${difficulty}");
    for (int level = 0; level < ${floors}; level++) {
        newExplorer();
        run();
        if (get_world_type() == WORLD_TYPE_DUNGEON || !is_alive()) break;
        if (level + 1 < ${floors}) {
            for (int i = 0; i < 30 && get_health() < get_max_health(); i++) rest();
            prepare();
            if (!can_descend() || get_health() * 2 <= get_max_health() ||
                get_item_count(ITEM_GREATER_HEALTH_POTION) + get_item_count(ITEM_MINOR_HEALTH_POTION) == 0)
                break;
            descend();
        }
    }
    if (get_world_type() == WORLD_TYPE_DUNGEON) leave_dungeon();
    else extract();`,
    `${C_ABYSS_PLANNER}

static void brew(Recipe recipe, Item item, int cap) {
    for (int i = 0; i < 10 && get_item_count(item) < cap && can_craft(recipe); i++) craft(recipe);
}

static void prepare(void) {
    brew(RECIPE_GREATER_HEALTH_POTION, ITEM_GREATER_HEALTH_POTION, 6);
    brew(RECIPE_MINOR_HEALTH_POTION, ITEM_MINOR_HEALTH_POTION, 10);
    brew(RECIPE_ANTIDOTE, ITEM_ANTIDOTE, 4);
}`,
  );
