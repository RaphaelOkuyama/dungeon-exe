import { CONFIG } from '@dungeon/engine';

const MINOTAUR = CONFIG.dungeon.minotaur;

/**
 * Exploração do Abismo por DFS e BFS com memória de rotas, abrigo e solução de mecanismos (porte do planejador Go).
 * Chave de célula = x*100 + y + 101 (como no Go, deslocada para índice de array). Os conjuntos do explorador valem
 * enquanto o carimbo for o do andar (gen); held usa carimbo próprio porque é limpo com frequência.
 */
export const C_ABYSS_PLANNER = `#define REC ${MINOTAUR.recover + 5}
#define WIND ${MINOTAUR.windup}
#define REACT 80
#define LIMIT 4000
#define K 3600
#define IDS 512

static const Direction DIRS[] = {NORTH, EAST, SOUTH, WEST};
static const int DX[] = {0, 1, 0, -1};
static const int DY[] = {1, 0, -1, 0};
static const int STEP[] = {1, 100, -1, -100};
static const Skill SPELLS[] = {SKILL_SHOCK, SKILL_ARCANE_SLASH, SKILL_FIRE_BURST, SKILL_FROST_STRIKE};
static const Item POTIONS[] = {ITEM_GREATER_HEALTH_POTION, ITEM_MINOR_HEALTH_POTION};

typedef struct { int stamp[K], head[K], tail[K]; } Lists;
static Lists at, trapAt;
static int nodeId[8192], nodeNext[8192], nodes;
static int gen, seen[K], walls[K], lava[K], known[K], held[K], heldGen, heldCount;
static int knownList[K], knownCount, lavaList[K], lavaCount;
static int typed[IDS], gone[IDS], placed[IDS], px[IDS], py[IDS], objectIds[IDS], objectCount, ids[IDS];
static DungeonObject kinds[IDS];
static bool finished, crossLava, hasLastSeen;
static int turns, plateMask, mirrorMask, runeTries, lost, hit, lastX, lastY, trapWindow, healAt;
static int tgt[K], tgtGen, prevAt[K], prev[K], prevGen, queue[K], queued, trail[K], reachedAt[K], reachedGen, back[LIMIT];
static bool tgtNil;

static int keyXY(int x, int y) { return x * 100 + y + 101; }
static int key(IntArray p) { return keyXY(p.items[0], p.items[1]); }
static int here(void) { return key(get_position()); }
static int place(int id) { return keyXY(px[id], py[id]); }
static int distance(int ax, int ay, int bx, int by) { return abs(ax - bx) + abs(ay - by); }

static Value field(ValueMap info, const char *name) {
    for (int i = 0; i < info.len; i++)
        if (info.keys[i].kind == VALUE_STRING && strcmp(info.keys[i].s, name) == 0) return info.values[i];
    return value_null();
}
static bool flag(ValueMap info, const char *name) {
    Value v = field(info, name);
    return v.kind == VALUE_BOOL && v.b;
}
static int number(ValueMap info, const char *name) {
    Value v = field(info, name);
    return v.kind == VALUE_INT ? (int)v.i : 0;
}

static int first(Lists *l, int c) { return l->stamp[c] == gen ? l->head[c] : 0; }
static void add(Lists *l, int c, int id) {
    int n = ++nodes;
    nodeId[n] = id;
    nodeNext[n] = 0;
    if (l->stamp[c] != gen) {
        l->stamp[c] = gen;
        l->head[c] = n;
    } else nodeNext[l->tail[c]] = n;
    l->tail[c] = n;
}
static bool isHeld(int c) { return held[c] == heldGen; }
static void hold(int c) {
    if (held[c] == heldGen) return;
    held[c] = heldGen;
    heldCount++;
}
static void clearHeld(void) {
    heldGen++;
    heldCount = 0;
}
static void targets(bool nil) {
    tgtNil = nil;
    tgtGen++;
}

static void refresh(void) {
    IntArray objects = get_objects();
    for (int i = 0; i < objects.len; i++) {
        int id = objects.items[i];
        if (typed[id] == gen) continue;
        IntArray p = get_object_position(id);
        DungeonObject kind;
        if (!get_object_type(id, &kind)) continue;
        typed[id] = gen;
        kinds[id] = kind;
        objectIds[objectCount++] = id;
        if (p.len == 0) continue;
        placed[id] = gen;
        px[id] = p.items[0];
        py[id] = p.items[1];
        add(&at, key(p), id);
        if (kind != OBJECT_TRAP) continue;
        IntGrid cells = get_trap_cells(id);
        for (int j = 0; j < cells.len; j++) add(&trapAt, key(cells.items[j]), id);
    }
}

static void remember(int c) {
    if (known[c] != gen) {
        known[c] = gen;
        knownList[knownCount++] = c;
    }
    seen[c] = gen;
}

static void newExplorer(void) {
    gen++;
    clearHeld();
    nodes = objectCount = knownCount = lavaCount = 0;
    finished = crossLava = hasLastSeen = false;
    turns = plateMask = mirrorMask = runeTries = lost = hit = 0;
    trapWindow = 60;
    healAt = 50;
    remember(here());
    StringArray rules = get_abyss_modifiers();
    for (int i = 0; i < rules.len; i++) {
        const char *rule = rules.items[i];
        if (strcmp(rule, "Armadilhas afiadas") == 0 || strcmp(rule, "Pressão crescente") == 0) trapWindow = 120;
        if (strcmp(rule, "Veneno persistente") == 0 || strcmp(rule, "Chão incandescente") == 0 ||
            strcmp(rule, "Pressão crescente") == 0)
            healAt = 65;
    }
    refresh();
}

static int find(int cell, DungeonObject kind) {
    for (int n = first(&at, cell); n != 0; n = nodeNext[n])
        if (kinds[nodeId[n]] == kind && gone[nodeId[n]] != gen) return nodeId[n];
    return -1;
}

static bool risky(int cell) {
    for (int n = first(&trapAt, cell); n != 0; n = nodeNext[n]) {
        int trap = nodeId[n];
        TrapState status;
        long next;
        if (gone[trap] == gen || !get_trap_state(trap, &status)) continue;
        if (status != TRAP_STATE_IDLE) return true;
        if (get_trap_next_activation(trap, &next) && next - get_tick() < trapWindow) return true;
    }
    return false;
}

static bool chase(int tx, int ty) {
    IntArray h = get_position();
    for (int d = 0; d < 4; d++)
        if (distance(h.items[0] + DX[d], h.items[1] + DY[d], tx, ty) < distance(h.items[0], h.items[1], tx, ty) &&
            can_move(DIRS[d])) {
            move(DIRS[d]);
            remember(here());
            return true;
        }
    return false;
}

static bool escape(void) {
    IntArray h = get_position();
    IntArray enemy = get_enemy_position(1);
    if (enemy.len == 0) return false;
    int away = -1;
    for (int d = 0; d < 4; d++)
        if (enemy.items[0] + DX[d] == h.items[0] && enemy.items[1] + DY[d] == h.items[1]) away = d;
    if (away < 0) return false;
    IntGrid area = get_attack_cells(1);
    int order[3] = {away, (away + 1) % 4, (away + 3) % 4};
    for (int i = 0; i < 3; i++) {
        int d = order[i];
        if (!can_move(DIRS[d])) continue;
        if (!dodge(DIRS[d])) return false;
        remember(keyXY(h.items[0] + DX[d], h.items[1] + DY[d]));
        IntArray p = get_position();
        remember(key(p));
        for (int c = 0; c < area.len; c++) {
            if (area.items[c].items[0] != p.items[0] || area.items[c].items[1] != p.items[1]) continue;
            int sides[3] = {(d + 1) % 4, (d + 3) % 4, d};
            for (int j = 0; j < 3; j++)
                if (can_move(DIRS[sides[j]])) {
                    move(DIRS[sides[j]]);
                    remember(here());
                    return true;
                }
        }
        return true;
    }
    return false;
}

static bool punish(void) {
    long impact;
    int gap;
    bool ok = get_attack_impact_tick(1, &impact);
    bool near = get_enemy_distance(1, &gap);
    if (!ok || !near || gap != 1) return false;
    long left = impact - get_tick();
    if (left >= 40 + REACT && can_cast(SKILL_POWER_STRIKE)) { cast(SKILL_POWER_STRIKE); return true; }
    if (left >= 100 + REACT) { attack(); return true; }
    return false;
}

static bool heal(int percent) {
    if (get_health() * 100 >= get_max_health() * percent) return false;
    for (int i = 0; i < 2; i++)
        if (can_use_item(POTIONS[i])) { use_item(POTIONS[i]); return true; }
    return false;
}

static bool safe(long recovery, int duration) {
    return recovery >= 0 && recovery + REC + WIND - get_tick() >= duration + REACT;
}

static bool strike(long recovery, int gap, bool known) {
    if (!safe(recovery, 40)) return false;
    for (int i = 0; i < 4; i++)
        if (can_cast(SPELLS[i])) { cast(SPELLS[i]); return true; }
    if (known && gap <= 1) {
        if (can_cast(SKILL_POWER_STRIKE)) { cast(SKILL_POWER_STRIKE); return true; }
        if (safe(recovery, 100)) { attack(); return true; }
    }
    return false;
}

static void fight(void) {
    long recovery = -1;
    while (true) {
        Behavior behavior;
        bool ok = get_enemy_behavior(1, &behavior);
        if (ok && behavior == BEHAVIOR_DEFEATED) return;
        if (!ok) {
            if (++lost > 12) return;
            if (!hasLastSeen) wait(20);
            else if (!chase(lastX, lastY)) wait(10);
            continue;
        }
        IntArray last = get_enemy_position(1);
        hasLastSeen = last.len > 0;
        if (hasLastSeen) {
            lastX = last.items[0];
            lastY = last.items[1];
        }
        lost = 0;
        if (behavior == BEHAVIOR_TELEGRAPHING) {
            recovery = -1;
            if (!punish() && !escape() && can_cast(SKILL_GUARD)) cast(SKILL_GUARD);
            continue;
        }
        int gap = 0;
        bool known = get_enemy_distance(1, &gap);
        if (behavior == BEHAVIOR_RECOVERING && recovery < 0) recovery = get_tick();
        if (heal(45)) continue;
        if (behavior == BEHAVIOR_RECOVERING && strike(recovery, gap, known)) continue;
        if (known && gap > 1) {
            IntArray enemy = get_enemy_position(1);
            if (enemy.len > 0 && chase(enemy.items[0], enemy.items[1])) continue;
        }
        wait(2);
    }
}

static void care(void) {
    if (has_effect(EFFECT_POISONED) && can_use_item(ITEM_ANTIDOTE)) use_item(ITEM_ANTIDOTE);
    else if (!heal(healAt) && get_health() * 100 < get_max_health() * healAt && can_cast(SKILL_HEAL))
        cast(SKILL_HEAL);
}

static bool reach(void);

static void shelter(void) {
    if (first(&trapAt, here()) != 0) {
        targets(true);
        reach();
    }
    care();
}

static int walk(int d) {
    care();
    int h = here(), next = h + STEP[d];
    for (int k = 0; k < 40 && risky(next) && !risky(h); k++) wait(5);
    move(DIRS[d]);
    int cell = here();
    if (cell == h) { hold(next); return cell; }
    if (seen[cell] != gen) refresh();
    remember(cell);
    return cell;
}

static bool use(int id) {
    if (!interact(id)) return false;
    switch (kinds[id]) {
    case OBJECT_KEY:
    case OBJECT_CHEST:
        gone[id] = gen;
        break;
    case OBJECT_ENTRY:
    case OBJECT_EXIT:
        finished = true;
        break;
    default:
        break;
    }
    clearHeld();
    return true;
}

static void handle(void) {
    if (get_enemies().len > 0) fight();
    int h = here();
    for (int d = -1; d < 4; d++) {
        int cell = d >= 0 ? h + STEP[d] : h;
        for (int n = first(&at, cell); n != 0; n = nodeNext[n]) {
            int id = nodeId[n];
            TrapState state = 0;
            if (gone[id] == gen) continue;
            switch (kinds[id]) {
            case OBJECT_KEY:
            case OBJECT_CHEST:
                use(id);
                break;
            case OBJECT_EXIT:
                if (use(id)) return;
                break;
            case OBJECT_TRAP:
                get_trap_state(id, &state);
                if (state == TRAP_STATE_IDLE) {
                    interact(id);
                    gone[id] = gen;
                }
                break;
            default:
                break;
            }
        }
    }
}

static bool openWay(int d, int next) {
    int door = find(next, OBJECT_DOOR);
    if (door >= 0) {
        ValueMap info = get_object_info(door);
        if (info.len > 0 && !flag(info, "open") && (!flag(info, "locked") || get_keys().len > 0)) use(door);
        return can_move(DIRS[d]);
    }
    if (find(next, OBJECT_GATE) < 0) return false;
    for (int k = 0; k < 12 && !can_move(DIRS[d]) && !risky(here()); k++) wait(15);
    return can_move(DIRS[d]);
}

static void explore(void) {
    int backLen = 0;
    while (turns < LIMIT && !finished) {
        turns++;
        if (get_world_type() != WORLD_TYPE_DUNGEON) {
            finished = true;
            return;
        }
        handle();
        if (finished) return;
        int h = here();
        bool moved = false;
        for (int d = 0; d < 4 && !moved; d++) {
            int next = h + STEP[d];
            if (seen[next] == gen || walls[next] == gen) continue;
            bool open = can_move(DIRS[d]);
            if (!open && first(&at, next) != 0) open = openWay(d, next);
            if (get_world_type() != WORLD_TYPE_DUNGEON) {
                finished = true;
                return;
            }
            if (!open) {
                if (first(&at, next) != 0 || get_tile_type(DIRS[d]) != TILE_WALL) hold(next);
                else walls[next] = gen;
                continue;
            }
            if (!crossLava && get_tile_type(DIRS[d]) == TILE_LAVA) {
                seen[next] = gen;
                if (lava[next] != gen) {
                    lava[next] = gen;
                    lavaList[lavaCount++] = next;
                }
                continue;
            }
            int cell = walk(d);
            if (cell == h) continue;
            seen[next] = gen;
            back[backLen++] = cell == next ? (d + 2) % 4 : -1;
            moved = true;
        }
        if (moved) continue;
        if (backLen == 0) return;
        int d = back[--backLen];
        if (d >= 0) walk(d);
    }
}

static bool arrived(int cell) { return tgtNil ? first(&trapAt, cell) == 0 : tgt[cell] == tgtGen; }

static void flood(void) {
    int start = here(), head = 0;
    prevGen++;
    prevAt[start] = prevGen;
    prev[start] = start;
    queued = 0;
    queue[queued++] = start;
    hit = -1;
    while (head < queued) {
        int current = queue[head++];
        if (arrived(current)) {
            hit = current;
            break;
        }
        for (int d = 0; d < 4; d++) {
            int cell = current + STEP[d];
            if (known[cell] != gen || prevAt[cell] == prevGen || isHeld(cell)) continue;
            prevAt[cell] = prevGen;
            prev[cell] = current;
            queue[queued++] = cell;
        }
    }
}

static int route(void) {
    flood();
    if (hit < 0) return 0;
    int n = 0;
    for (int cell = hit; prev[cell] != cell; cell = prev[cell]) trail[n++] = cell;
    return n;
}

static bool reach(void) {
    for (int r = 0; r < 6; r++) {
        if (arrived(here())) return true;
        int n = route();
        if (n == 0) return false;
        int h = here();
        for (int i = n - 1; i >= 0; i--) {
            int next = trail[i], d = 0;
            while (d < 4 && h + STEP[d] != next) d++;
            if (d == 4 || walk(d) != next) break;
            h = next;
        }
    }
    return arrived(here());
}

static bool reachNear(int id) {
    int cell = place(id);
    targets(false);
    if (known[cell] == gen) tgt[cell] = tgtGen;
    for (int d = 0; d < 4; d++)
        if (known[cell + STEP[d]] == gen) tgt[cell + STEP[d]] = tgtGen;
    return reach();
}

static int frontier(void) {
    int n = 0;
    targets(false);
    for (int i = 0; i < knownCount; i++) {
        int cell = knownList[i];
        for (int d = 0; d < 4; d++) {
            int next = cell + STEP[d];
            if (seen[next] != gen && walls[next] != gen && !isHeld(next)) {
                tgt[cell] = tgtGen;
                n++;
                break;
            }
        }
    }
    return n;
}

static int all(DungeonObject kind) {
    int n = 0;
    for (int i = 0; i < objectCount; i++)
        if (kinds[objectIds[i]] == kind) ids[n++] = objectIds[i];
    return n;
}

static bool pressPlates(void) {
    int n = all(OBJECT_PLATE);
    if (n == 0 || n > 4 || plateMask >= 2 << n) return false;
    plateMask++;
    bool wrong = true;
    for (int k = 0; k < 3 && wrong; k++) {
        wrong = false;
        for (int i = 0; i < n; i++) {
            int id = ids[i];
            if (flag(get_object_info(id), "pressed") == (((plateMask >> i) & 1) == 1)) continue;
            wrong = true;
            int p = place(id);
            if (here() == p)
                for (int d = 0; d < 4; d++) {
                    int cell = p + STEP[d];
                    if (known[cell] == gen && first(&at, cell) == 0) {
                        walk(d);
                        break;
                    }
                }
            targets(false);
            tgt[p] = tgtGen;
            reach();
        }
    }
    clearHeld();
    return true;
}

static bool solveRunes(void) {
    int n = all(OBJECT_RUNE);
    if (n < 3 || runeTries >= 2) return false;
    runeTries++;
    for (int glyph = 1; glyph <= n; glyph++)
        for (int i = 0; i < n; i++) {
            ValueMap info = get_object_info(ids[i]);
            if (info.len > 0 && number(info, "glyph") == glyph && !flag(info, "active") && reachNear(ids[i]))
                interact(ids[i]);
        }
    clearHeld();
    return true;
}

static bool solveMirrors(void) {
    int n = all(OBJECT_RECEIVER);
    for (int i = 0; i < n; i++)
        if (flag(get_object_info(ids[i]), "lit")) return false;
    n = all(OBJECT_MIRROR);
    if (n == 0 || n > 4 || mirrorMask + 1 >= 1 << n) return false;
    mirrorMask++;
    for (int i = 0; i < n; i++) {
        ValueMap info = get_object_info(ids[i]);
        if (info.len > 0 && number(info, "angle") != ((mirrorMask >> i) & 1) && reachNear(ids[i])) interact(ids[i]);
    }
    clearHeld();
    return true;
}

static bool errand(void) {
    targets(false);
    flood();
    reachedGen++;
    for (int i = 0; i < queued; i++) reachedAt[queue[i]] = reachedGen;
    int count = objectCount;
    for (int i = 0; i < count; i++) {
        int id = objectIds[i];
        if (gone[id] == gen || placed[id] != gen) continue;
        DungeonObject kind = kinds[id];
        if (kind != OBJECT_KEY && kind != OBJECT_DOOR && kind != OBJECT_EXIT) continue;
        int cell = place(id);
        bool close = reachedAt[cell] == reachedGen;
        for (int d = 0; d < 4 && !close; d++) close = reachedAt[cell + STEP[d]] == reachedGen;
        if (!close) continue;
        if ((kind == OBJECT_KEY || kind == OBJECT_EXIT) && reachNear(id) && use(id)) return true;
        if (kind == OBJECT_DOOR && get_keys().len > 0 && reachNear(id)) { clearHeld(); return true; }
    }
    return false;
}

static void run(void) {
    for (int r = 0; r < 40 && !finished; r++) {
        explore();
        if (finished || get_world_type() != WORLD_TYPE_DUNGEON) return;
        shelter();
        if (errand()) continue;
        if (frontier() > 0 && reach()) continue;
        if (solveMirrors() || solveRunes() || pressPlates()) continue;
        if (heldCount > 0) {
            wait(50);
            clearHeld();
        } else if (!crossLava && lavaCount > 0) {
            crossLava = true;
            for (int i = 0; i < lavaCount; i++) seen[lavaList[i]] = 0;
        } else return;
    }
}`;
