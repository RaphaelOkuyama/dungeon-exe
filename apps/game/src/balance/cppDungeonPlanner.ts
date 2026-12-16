import { CONFIG } from '@dungeon/engine';

const MINOTAUR = CONFIG.dungeon.minotaur;

/**
 * Exploração do Abismo por DFS e BFS com memória de rotas, abrigo e solução de mecanismos (porte do planejador Go).
 * Chave de célula = x*100 + y + 101 (como no Go, deslocada para índice de array). Os conjuntos do explorador valem
 * enquanto o carimbo for o do andar (gen); held usa carimbo próprio porque é limpo com frequência.
 */
export const CPP_ABYSS_PLANNER = `constexpr int REC = ${MINOTAUR.recover + 5};
constexpr int WIND = ${MINOTAUR.windup};
constexpr int REACT = 80;
constexpr int LIMIT = 4000;
constexpr int K = 3600;
constexpr int IDS = 512;

const Direction DIRS[] = {North, East, South, West};
const int DX[] = {0, 1, 0, -1};
const int DY[] = {1, 0, -1, 0};
const int STEP[] = {1, 100, -1, -100};
const Skill SPELLS[] = {Skill::Shock, Skill::ArcaneSlash, Skill::FireBurst, Skill::FrostStrike};
const Item POTIONS[] = {Item::GreaterHealthPotion, Item::MinorHealthPotion};

struct Lists {
    int stamp[K], head[K], tail[K];
};
Lists at, trapAt;
int nodeId[8192], nodeNext[8192], nodes;
int gen, seen[K], walls[K], lava[K], known[K], held[K], heldGen, heldCount;
int knownList[K], knownCount, lavaList[K], lavaCount;
int typed[IDS], gone[IDS], placed[IDS], px[IDS], py[IDS], objectIds[IDS], objectCount, ids[IDS];
DungeonObject kinds[IDS];
bool finished, crossLava, hasLastSeen;
int turns, plateMask, mirrorMask, runeTries, lost, hit, lastX, lastY, trapWindow, healAt;
int tgt[K], tgtGen, prevAt[K], prev[K], prevGen, queue[K], queued, trail[K], reachedAt[K], reachedGen, back[LIMIT];
bool tgtNil;

int keyXY(int x, int y) { return x * 100 + y + 101; }
int key(std::vector<int> p) { return keyXY(p[0], p[1]); }
int here() { return key(get_position()); }
int place(int id) { return keyXY(px[id], py[id]); }
int distance(int ax, int ay, int bx, int by) { return std::abs(ax - bx) + std::abs(ay - by); }

Value field(const std::map<std::string, Value>& info, const std::string& name) {
    auto it = info.find(name);
    return it == info.end() ? Value() : it->second;
}
bool flag(const std::map<std::string, Value>& info, const std::string& name) {
    Value v = field(info, name);
    return v.is_bool() && v.as_bool();
}
int number(const std::map<std::string, Value>& info, const std::string& name) {
    Value v = field(info, name);
    return v.is_int() ? v.as_int() : 0;
}

int first(Lists *l, int c) { return l->stamp[c] == gen ? l->head[c] : 0; }
void add(Lists *l, int c, int id) {
    int n = ++nodes;
    nodeId[n] = id;
    nodeNext[n] = 0;
    if (l->stamp[c] != gen) {
        l->stamp[c] = gen;
        l->head[c] = n;
    } else nodeNext[l->tail[c]] = n;
    l->tail[c] = n;
}
bool isHeld(int c) { return held[c] == heldGen; }
void hold(int c) {
    if (held[c] == heldGen) return;
    held[c] = heldGen;
    heldCount++;
}
void clearHeld() {
    heldGen++;
    heldCount = 0;
}
void targets(bool nil) {
    tgtNil = nil;
    tgtGen++;
}

void refresh() {
    std::vector<int> objects = get_objects();
    for (int i = 0; i < objects.size(); i++) {
        int id = objects[i];
        if (typed[id] == gen) continue;
        std::vector<int> p = get_object_position(id);
        auto type = get_object_type(id);
        if (!type) continue;
        DungeonObject kind = *type;
        typed[id] = gen;
        kinds[id] = kind;
        objectIds[objectCount++] = id;
        if (p.size() == 0) continue;
        placed[id] = gen;
        px[id] = p[0];
        py[id] = p[1];
        add(&at, key(p), id);
        if (kind != DungeonObject::Trap) continue;
        std::vector<std::vector<int>> cells = get_trap_cells(id);
        for (int j = 0; j < cells.size(); j++) add(&trapAt, key(cells[j]), id);
    }
}

void remember(int c) {
    if (known[c] != gen) {
        known[c] = gen;
        knownList[knownCount++] = c;
    }
    seen[c] = gen;
}

void newExplorer() {
    gen++;
    clearHeld();
    nodes = objectCount = knownCount = lavaCount = 0;
    finished = crossLava = hasLastSeen = false;
    turns = plateMask = mirrorMask = runeTries = lost = hit = 0;
    trapWindow = 60;
    healAt = 50;
    remember(here());
    std::vector<std::string> rules = get_abyss_modifiers();
    for (int i = 0; i < rules.size(); i++) {
        const std::string& rule = rules[i];
        if (rule == "Armadilhas afiadas" || rule == "Pressão crescente") trapWindow = 120;
        if (rule == "Veneno persistente" || rule == "Chão incandescente" || rule == "Pressão crescente")
            healAt = 65;
    }
    refresh();
}

int find(int cell, DungeonObject kind) {
    for (int n = first(&at, cell); n != 0; n = nodeNext[n])
        if (kinds[nodeId[n]] == kind && gone[nodeId[n]] != gen) return nodeId[n];
    return -1;
}

bool risky(int cell) {
    for (int n = first(&trapAt, cell); n != 0; n = nodeNext[n]) {
        int trap = nodeId[n];
        if (gone[trap] == gen) continue;
        auto status = get_trap_state(trap);
        if (!status) continue;
        if (*status != TrapState::Idle) return true;
        auto next = get_trap_next_activation(trap);
        if (next && *next - get_tick() < trapWindow) return true;
    }
    return false;
}

bool chase(int tx, int ty) {
    std::vector<int> h = get_position();
    for (int d = 0; d < 4; d++)
        if (distance(h[0] + DX[d], h[1] + DY[d], tx, ty) < distance(h[0], h[1], tx, ty) &&
            can_move(DIRS[d])) {
            move(DIRS[d]);
            remember(here());
            return true;
        }
    return false;
}

bool escape() {
    std::vector<int> h = get_position();
    std::vector<int> enemy = get_enemy_position(1);
    if (enemy.size() == 0) return false;
    int away = -1;
    for (int d = 0; d < 4; d++)
        if (enemy[0] + DX[d] == h[0] && enemy[1] + DY[d] == h[1]) away = d;
    if (away < 0) return false;
    std::vector<std::vector<int>> area = get_attack_cells(1);
    int order[3] = {away, (away + 1) % 4, (away + 3) % 4};
    for (int i = 0; i < 3; i++) {
        int d = order[i];
        if (!can_move(DIRS[d])) continue;
        if (!dodge(DIRS[d])) return false;
        remember(keyXY(h[0] + DX[d], h[1] + DY[d]));
        std::vector<int> p = get_position();
        remember(key(p));
        for (int c = 0; c < area.size(); c++) {
            if (area[c][0] != p[0] || area[c][1] != p[1]) continue;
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

bool punish() {
    auto impact = get_attack_impact_tick(1);
    auto gap = get_enemy_distance(1);
    if (!impact || !gap || *gap != 1) return false;
    long left = *impact - get_tick();
    if (left >= 40 + REACT && can_cast(Skill::PowerStrike)) { cast(Skill::PowerStrike); return true; }
    if (left >= 100 + REACT) { attack(); return true; }
    return false;
}

bool heal(int percent) {
    if (get_health() * 100 >= get_max_health() * percent) return false;
    for (int i = 0; i < 2; i++)
        if (can_use_item(POTIONS[i])) { use_item(POTIONS[i]); return true; }
    return false;
}

bool safe(long recovery, int duration) {
    return recovery >= 0 && recovery + REC + WIND - get_tick() >= duration + REACT;
}

bool strike(long recovery, int gap, bool known) {
    if (!safe(recovery, 40)) return false;
    for (int i = 0; i < 4; i++)
        if (can_cast(SPELLS[i])) { cast(SPELLS[i]); return true; }
    if (known && gap <= 1) {
        if (can_cast(Skill::PowerStrike)) { cast(Skill::PowerStrike); return true; }
        if (safe(recovery, 100)) { attack(); return true; }
    }
    return false;
}

void fight() {
    long recovery = -1;
    while (true) {
        auto seen = get_enemy_behavior(1);
        bool ok = seen.has_value();
        Behavior behavior = seen.value_or(Behavior::Defeated);
        if (ok && behavior == Behavior::Defeated) return;
        if (!ok) {
            if (++lost > 12) return;
            if (!hasLastSeen) wait(20);
            else if (!chase(lastX, lastY)) wait(10);
            continue;
        }
        std::vector<int> last = get_enemy_position(1);
        hasLastSeen = last.size() > 0;
        if (hasLastSeen) {
            lastX = last[0];
            lastY = last[1];
        }
        lost = 0;
        if (behavior == Behavior::Telegraphing) {
            recovery = -1;
            if (!punish() && !escape() && can_cast(Skill::Guard)) cast(Skill::Guard);
            continue;
        }
        auto measured = get_enemy_distance(1);
        bool known = measured.has_value();
        int gap = measured.value_or(0);
        if (behavior == Behavior::Recovering && recovery < 0) recovery = get_tick();
        if (heal(45)) continue;
        if (behavior == Behavior::Recovering && strike(recovery, gap, known)) continue;
        if (known && gap > 1) {
            std::vector<int> enemy = get_enemy_position(1);
            if (enemy.size() > 0 && chase(enemy[0], enemy[1])) continue;
        }
        wait(2);
    }
}

void care() {
    if (has_effect(Effect::Poisoned) && can_use_item(Item::Antidote)) use_item(Item::Antidote);
    else if (!heal(healAt) && get_health() * 100 < get_max_health() * healAt && can_cast(Skill::Heal))
        cast(Skill::Heal);
}

bool reach();

void shelter() {
    if (first(&trapAt, here()) != 0) {
        targets(true);
        reach();
    }
    care();
}

int walk(int d) {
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

bool use(int id) {
    if (!interact(id)) return false;
    switch (kinds[id]) {
    case DungeonObject::Key:
    case DungeonObject::Chest:
        gone[id] = gen;
        break;
    case DungeonObject::Entry:
    case DungeonObject::Exit:
        finished = true;
        break;
    default:
        break;
    }
    clearHeld();
    return true;
}

void handle() {
    if (get_enemies().size() > 0) fight();
    int h = here();
    for (int d = -1; d < 4; d++) {
        int cell = d >= 0 ? h + STEP[d] : h;
        for (int n = first(&at, cell); n != 0; n = nodeNext[n]) {
            int id = nodeId[n];

            if (gone[id] == gen) continue;
            switch (kinds[id]) {
            case DungeonObject::Key:
            case DungeonObject::Chest:
                use(id);
                break;
            case DungeonObject::Exit:
                if (use(id)) return;
                break;
            case DungeonObject::Trap:
                if (get_trap_state(id) == TrapState::Idle) {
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

bool openWay(int d, int next) {
    int door = find(next, DungeonObject::Door);
    if (door >= 0) {
        std::map<std::string, Value> info = get_object_info(door);
        if (info.size() > 0 && !flag(info, "open") && (!flag(info, "locked") || get_keys().size() > 0)) use(door);
        return can_move(DIRS[d]);
    }
    if (find(next, DungeonObject::Gate) < 0) return false;
    for (int k = 0; k < 12 && !can_move(DIRS[d]) && !risky(here()); k++) wait(15);
    return can_move(DIRS[d]);
}

void explore() {
    int backLen = 0;
    while (turns < LIMIT && !finished) {
        turns++;
        if (get_world_type() != WorldType::Dungeon) {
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
            if (get_world_type() != WorldType::Dungeon) {
                finished = true;
                return;
            }
            if (!open) {
                if (first(&at, next) != 0 || get_tile_type(DIRS[d]) != Tile::Wall) hold(next);
                else walls[next] = gen;
                continue;
            }
            if (!crossLava && get_tile_type(DIRS[d]) == Tile::Lava) {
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

bool arrived(int cell) { return tgtNil ? first(&trapAt, cell) == 0 : tgt[cell] == tgtGen; }

void flood() {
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

int route() {
    flood();
    if (hit < 0) return 0;
    int n = 0;
    for (int cell = hit; prev[cell] != cell; cell = prev[cell]) trail[n++] = cell;
    return n;
}

bool reach() {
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

bool reachNear(int id) {
    int cell = place(id);
    targets(false);
    if (known[cell] == gen) tgt[cell] = tgtGen;
    for (int d = 0; d < 4; d++)
        if (known[cell + STEP[d]] == gen) tgt[cell + STEP[d]] = tgtGen;
    return reach();
}

int frontier() {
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

int all(DungeonObject kind) {
    int n = 0;
    for (int i = 0; i < objectCount; i++)
        if (kinds[objectIds[i]] == kind) ids[n++] = objectIds[i];
    return n;
}

bool pressPlates() {
    int n = all(DungeonObject::Plate);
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

bool solveRunes() {
    int n = all(DungeonObject::Rune);
    if (n < 3 || runeTries >= 2) return false;
    runeTries++;
    for (int glyph = 1; glyph <= n; glyph++)
        for (int i = 0; i < n; i++) {
            std::map<std::string, Value> info = get_object_info(ids[i]);
            if (info.size() > 0 && number(info, "glyph") == glyph && !flag(info, "active") && reachNear(ids[i]))
                interact(ids[i]);
        }
    clearHeld();
    return true;
}

bool solveMirrors() {
    int n = all(DungeonObject::Receiver);
    for (int i = 0; i < n; i++)
        if (flag(get_object_info(ids[i]), "lit")) return false;
    n = all(DungeonObject::Mirror);
    if (n == 0 || n > 4 || mirrorMask + 1 >= 1 << n) return false;
    mirrorMask++;
    for (int i = 0; i < n; i++) {
        std::map<std::string, Value> info = get_object_info(ids[i]);
        if (info.size() > 0 && number(info, "angle") != ((mirrorMask >> i) & 1) && reachNear(ids[i])) interact(ids[i]);
    }
    clearHeld();
    return true;
}

bool errand() {
    targets(false);
    flood();
    reachedGen++;
    for (int i = 0; i < queued; i++) reachedAt[queue[i]] = reachedGen;
    int count = objectCount;
    for (int i = 0; i < count; i++) {
        int id = objectIds[i];
        if (gone[id] == gen || placed[id] != gen) continue;
        DungeonObject kind = kinds[id];
        if (kind != DungeonObject::Key && kind != DungeonObject::Door && kind != DungeonObject::Exit) continue;
        int cell = place(id);
        bool close = reachedAt[cell] == reachedGen;
        for (int d = 0; d < 4 && !close; d++) close = reachedAt[cell + STEP[d]] == reachedGen;
        if (!close) continue;
        if ((kind == DungeonObject::Key || kind == DungeonObject::Exit) && reachNear(id) && use(id)) return true;
        if (kind == DungeonObject::Door && get_keys().size() > 0 && reachNear(id)) { clearHeld(); return true; }
    }
    return false;
}

void run() {
    for (int r = 0; r < 40 && !finished; r++) {
        explore();
        if (finished || get_world_type() != WorldType::Dungeon) return;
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
