import { cppSource } from '@dungeon/scripting';
import { CPP_ABYSS_PLANNER } from './cppDungeonPlanner';

const directions = `const Direction dirs[4] = {East, North, West, South};
const int dx[4] = {1, 0, -1, 0};
const int dy[4] = {0, 1, 0, -1};

bool covers(const std::vector<std::vector<int>>& cells, int x, int y) {
    for (const auto& c : cells)
        if (c[0] == x && c[1] == y) return true;
    return false;
}`;

/** Mesmo combate tático do Guardião: esquiva, cura, magia pela menor resistência e corpo a corpo. */
export const CPP_COMBAT = `${directions}

bool evade() {
    std::vector<int> threats = get_incoming_attacks();
    if (threats.empty()) return false;
    std::vector<int> here = get_position();
    for (int t : threats) {
        auto cells = get_attack_cells(t);
        if (cells.empty() || !covers(cells, here[0], here[1])) continue;
        if (cells.size() > 2 && can_cast(Skill::Guard)) {
            cast(Skill::Guard);
            return true;
        }
        int possible = -1;
        for (int d = 0; d < 4; d++) {
            if (!can_move(dirs[d])) continue;
            if (!covers(cells, here[0] + dx[d], here[1] + dy[d])) {
                move(dirs[d]);
                return true;
            }
            possible = d;
        }
        if (possible >= 0 && dodge(dirs[possible])) return true;
    }
    return false;
}

bool walk(const std::vector<int>& goal) {
    if (goal.empty()) return false;
    std::vector<int> here = get_position();
    for (int d = 0; d < 4; d++)
        if ((goal[0] - here[0]) * dx[d] + (goal[1] - here[1]) * dy[d] > 0 && can_move(dirs[d])) {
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

int pick() {
    int target = -1, best = INT_MAX;
    for (int id : get_enemies()) {
        auto distance = get_enemy_distance(id);
        if (!distance) continue;
        int gap = *distance;
        std::string type = get_enemy_type(id);
        if (type == "archer") gap -= 8;
        else if (type == "slime_king") gap -= 4;
        if (gap < best) {
            target = id;
            best = gap;
        }
    }
    return target;
}

std::optional<Skill> spell(int target) {
    const Skill spells[4] = {Skill::FireBurst, Skill::FrostStrike, Skill::Shock, Skill::ArcaneSlash};
    const DamageType types[4] = {DamageType::Fire, DamageType::Ice, DamageType::Lightning, DamageType::Arcane};
    std::optional<Skill> best;
    double score = 2.0;
    for (int i = 0; i < 4; i++) {
        auto resistance = get_enemy_resistance(types[i], target);
        if (resistance && *resistance < score && can_cast(spells[i], target)) {
            score = *resistance;
            best = spells[i];
        }
    }
    return best;
}

void fight(bool magic, bool defense, bool hybrid) {
    int target = -1;
    int max = get_max_health();
    while (get_world_type() == WorldType::Combat && is_alive()) {
        if (evade()) continue;
        if (has_effect(Effect::Poisoned) && can_use_item(Item::Antidote)) {
            use_item(Item::Antidote);
            continue;
        }
        if (get_health() * 2 < max) {
            if (can_use_item(Item::GreaterHealthPotion)) {
                use_item(Item::GreaterHealthPotion);
                continue;
            }
            if (defense && can_cast(Skill::Heal)) {
                cast(Skill::Heal);
                continue;
            }
        }
        if (magic && get_mana() < 10 && can_use_item(Item::GreaterManaPotion)) {
            use_item(Item::GreaterManaPotion);
            continue;
        }
        std::optional<int> gap;
        if (target >= 0) gap = get_enemy_distance(target);
        if (!gap || *gap > 1) {
            target = pick();
            if (target >= 0) gap = get_enemy_distance(target);
        }
        if (!gap) {
            wait(8);
            continue;
        }
        if (magic && (!hybrid || *gap > 1)) {
            if (auto skill = spell(target)) {
                cast(*skill, target);
                continue;
            }
        }
        if (*gap <= 1) {
            if (can_cast(Skill::PowerStrike, target)) cast(Skill::PowerStrike, target);
            else attack(target);
            continue;
        }
        if (*gap <= 3 && can_cast(Skill::Charge, target)) {
            cast(Skill::Charge, target);
            continue;
        }
        if (!walk(get_enemy_position(target))) wait(5);
    }
}`;

export const fightCpp = (encounter: string, magic = true, defense = true, hybrid = false) =>
  cppSource(
    `    enter_encounter(Encounter::${encounter});\n    fight(${magic}, ${defense}, ${hybrid});`,
    CPP_COMBAT,
  );

export const cppEndgameProgram = (open: string) =>
  cppSource(
    `    ${open};\n    while (true) {\n        fight(true, true, false);\n        if (!get_endgame_stage() || !continue_endgame()) break;\n    }`,
    CPP_COMBAT,
  );
export const cppEndgameAlly = () =>
  cppSource(
    '    for (int i = 0; i < 600; i++) {\n        if (join_ally_encounter(1)) fight(true, true, false);\n        else wait(50);\n    }',
    CPP_COMBAT,
  );

/** Coordenadas viram índice (x+1)*64 + (y+1); conjuntos usam carimbo de geração em vez de limpar vetores. */
const EXPLORER = `${directions}

int cellOf(int x, int y) { return (x + 1) * 64 + y + 1; }

void recover_health() {
    if (has_effect(Effect::Poisoned) && can_use_item(Item::Antidote)) use_item(Item::Antidote);
    if (get_health() * 2 < get_max_health()) {
        if (can_use_item(Item::GreaterHealthPotion)) use_item(Item::GreaterHealthPotion);
        else if (can_cast(Skill::Heal)) cast(Skill::Heal);
    }
}

bool step_toward(const std::vector<int>& p) {
    std::vector<int> h = get_position();
    for (int d = 0; d < 4; d++)
        if ((p[0] - h[0]) * dx[d] + (p[1] - h[1]) * dy[d] > 0 && can_move(dirs[d])) {
            move(dirs[d]);
            return true;
        }
    return false;
}

void duel() {
    for (int turn = 0; turn < 180 && !get_enemies().empty(); turn++) {
        recover_health();
        std::vector<int> enemies = get_enemies();
        if (enemies.empty()) break;
        int enemy = enemies[0];
        int gap = get_enemy_distance(enemy).value_or(0);
        auto behavior = get_enemy_behavior(enemy);
        if (behavior == Behavior::Telegraphing) {
            std::vector<int> here = get_position();
            auto cells = get_attack_cells(1);
            bool moved = false;
            for (int d = 0; d < 4; d++)
                if (can_move(dirs[d]) && !covers(cells, here[0] + dx[d], here[1] + dy[d])) {
                    move(dirs[d]);
                    moved = true;
                    break;
                }
            if (!moved && can_cast(Skill::Guard)) cast(Skill::Guard);
            continue;
        }
        if (behavior == Behavior::Recovering) {
            if (can_cast(Skill::Shock)) {
                cast(Skill::Shock);
                continue;
            }
            if (can_cast(Skill::ArcaneSlash)) {
                cast(Skill::ArcaneSlash);
                continue;
            }
            if (gap <= 1 && can_cast(Skill::PowerStrike)) {
                cast(Skill::PowerStrike);
                continue;
            }
            if (gap <= 1) {
                attack();
                continue;
            }
        }
        if (gap > 1) {
            std::vector<int> p = get_enemy_position(enemy);
            if (!p.empty() && step_toward(p)) continue;
        }
        wait(10);
    }
}

bool near(int obj, int x, int y) {
    std::vector<int> p = get_object_position(obj);
    return !p.empty() && std::abs(p[0] - x) + std::abs(p[1] - y) <= 1;
}

class Explorer {
    std::vector<int> seenAt = std::vector<int>(4096, 0), route;
    std::vector<bool> mapped = std::vector<bool>(4096, false), used = std::vector<bool>(512, false),
                      scanned = std::vector<bool>(512, false);
    std::vector<std::vector<int>> hazards = std::vector<std::vector<int>>(4096);
    int seenGen = 1, mappedCount = 0;

    bool dangerous(int c) const {
        for (int trap : hazards[c]) {
            auto state = get_trap_state(trap);
            if (!state) continue;
            if (*state != TrapState::Idle) return true;
            auto next = get_trap_next_activation(trap);
            if (next && *next - get_tick() < 70) return true;
        }
        return false;
    }
    void forget() {
        seenGen++;
        route.clear();
    }

public:
    void explore(int goal) {
        bool chest = false;
        int restarts = 0;
        for (int lap = 0; lap < 3200 && get_world_type() == WorldType::Dungeon && is_alive(); lap++) {
            std::vector<int> at = get_position();
            int x = at[0], y = at[1];
            seenAt[cellOf(x, y)] = seenGen;
            if (goal == 2) {
                for (const auto& t : get_visible_tiles()) {
                    int c = cellOf(t[0], t[1]);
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
            for (int trap : get_traps()) {
                if (scanned[trap]) continue;
                auto cells = get_trap_cells(trap);
                if (cells.empty()) continue;
                scanned[trap] = true;
                for (const auto& c : cells) hazards[cellOf(c[0], c[1])].push_back(trap);
            }
            bool changed = false;
            for (int obj : get_objects()) {
                if (!near(obj, x, y)) continue;
                auto kind = get_object_type(obj);
                DungeonObject target = goal == 1 ? DungeonObject::Entry : DungeonObject::Exit;
                if (kind == target && (goal != 1 || chest) && interact(obj)) return;
                if (used[obj] || !kind) continue;
                switch (*kind) {
                case DungeonObject::Trap:
                    if (get_trap_state(obj) == TrapState::Idle && interact(obj)) used[obj] = true;
                    break;
                case DungeonObject::Chest:
                    if (interact(obj)) {
                        used[obj] = true;
                        chest = changed = true;
                    }
                    break;
                case DungeonObject::Door:
                case DungeonObject::Key:
                case DungeonObject::Plate:
                    if (interact(obj)) {
                        used[obj] = true;
                        changed = true;
                    }
                    break;
                default:
                    break;
                }
            }
            if (goal == 1 && !get_enemies().empty()) {
                duel();
                changed = true;
            }
            if (changed) {
                forget();
                continue;
            }
            if (goal == 1 || goal == 3) recover_health();
            int moveDir = -1;
            bool risk = false;
            for (int d = 0; d < 4; d++) {
                int n = cellOf(x + dx[d], y + dy[d]);
                if (seenAt[n] == seenGen || !can_move(dirs[d]) || get_tile_type(dirs[d]) == Tile::Lava) continue;
                if (dangerous(n)) {
                    risk = true;
                    continue;
                }
                moveDir = d;
                route.push_back((d + 2) % 4);
                break;
            }
            if (moveDir < 0 && risk && !dangerous(cellOf(x, y))) {
                wait(20);
                continue;
            }
            if (moveDir < 0 && !route.empty()) {
                int next = route.back();
                if (dangerous(cellOf(x + dx[next], y + dy[next]))) {
                    wait(15);
                    continue;
                }
                moveDir = next;
                route.pop_back();
            }
            if (moveDir >= 0 && can_move(dirs[moveDir])) {
                move(dirs[moveDir]);
                continue;
            }
            if (++restarts > 9) return;
            for (int obj : get_objects()) {
                if (!near(obj, x, y)) continue;
                auto kind = get_object_type(obj);
                if (kind == DungeonObject::Plate || kind == DungeonObject::Mirror || kind == DungeonObject::Rune) interact(obj);
            }
            forget();
            wait(30);
        }
    }
};`;

/** Busca em grade com memória, retorno pela pilha e resolução dos mecanismos já observados. */
const CRYPT = `const Direction dirs[4] = {East, North, South, West};
const int offset[4] = {24, 1, -1, -24};

int cellOf(const std::vector<int>& p) { return p[0] * 24 + p[1]; }
int gap(int a, int b) { return std::abs(a / 24 - b / 24) + std::abs(a % 24 - b % 24); }

bool valid(int cell, int direction) {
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

/** Campo do mapa de informações; ausente vira Value nulo. */
Value field(int id, const std::string& name) {
    auto info = get_object_info(id);
    auto it = info.find(name);
    return it == info.end() ? Value() : it->second;
}
int number(int id, const std::string& name) {
    Value v = field(id, name);
    return v.is_int() ? v.as_int() : 0;
}

class Crypt {
    std::vector<bool> known = std::vector<bool>(576, false);
    std::set<int> handled, typed;
    std::map<int, std::vector<int>> at;
    std::map<int, DungeonObject> kinds;
    std::map<int, int> spot;
    std::vector<int> runes = std::vector<int>(4, 0), mirrors;
    std::vector<int> visitedAt = std::vector<int>(576, 0);
    int receiver = 0, glyph = 1, mirrorMask = 0, visitGen = 1;
    std::size_t mappedObjects = 0;

    void mapObjects() {
        std::vector<int> objects = get_objects();
        if (objects.size() == mappedObjects) return;
        mappedObjects = objects.size();
        for (int id : objects) {
            if (typed.count(id)) continue;
            std::vector<int> point = get_object_position(id);
            if (point.empty()) continue;
            auto kind = get_object_type(id);
            if (!kind) continue;
            int cell = cellOf(point);
            kinds[id] = *kind;
            typed.insert(id);
            spot[id] = cell;
            switch (*kind) {
            case DungeonObject::Rune: {
                int value = number(id, "glyph");
                if (value > 0 && value < 4) runes[value] = id;
                break;
            }
            case DungeonObject::Mirror:
                if (mirrors.size() < 4) mirrors.push_back(id);
                break;
            case DungeonObject::Receiver:
                receiver = id;
                break;
            case DungeonObject::Key:
            case DungeonObject::Door:
            case DungeonObject::Exit:
            case DungeonObject::Trap:
                at[cell].insert(at[cell].begin(), id);
                break;
            default:
                break;
            }
        }
    }
    bool goNear(int target) {
        int start = cellOf(get_position());
        if (gap(start, target) <= 1) return true;
        std::map<int, int> prev{{start, start}};
        std::vector<int> queue{start};
        int goal = -1;
        for (std::size_t head = 0; head < queue.size(); head++) {
            int cell = queue[head];
            if (gap(cell, target) <= 1) {
                goal = cell;
                break;
            }
            for (int d = 0; d < 4; d++) {
                int n = cell + offset[d];
                if (valid(cell, d) && known[n] && !prev.count(n)) {
                    prev[n] = cell;
                    queue.push_back(n);
                }
            }
        }
        if (goal < 0) return false;
        std::vector<int> path;
        for (int n = goal; n != start; n = prev[n]) path.push_back(n);
        int here = start;
        std::reverse(path.begin(), path.end());
        for (int next : path) {
            for (int d = 0; d < 4; d++)
                if (here + offset[d] == next) {
                    if (!can_move(dirs[d])) return false;
                    move(dirs[d]);
                    break;
                }
            here = next;
        }
        return true;
    }
    bool lit() {
        Value v = field(receiver, "lit");
        return v.is_bool() && v.as_bool();
    }
    bool mechanism() {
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
        if (receiver == 0 || mirrors.size() != 3 || lit()) return false;
        for (; mirrorMask < 8; mirrorMask++) {
            for (std::size_t i = 0; i < mirrors.size(); i++) {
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

public:
    void explore() {
        std::vector<int> trail;
        for (int turn = 0; turn < 600 && is_alive(); turn++) {
            int here = cellOf(get_position());
            if (!known[here]) {
                known[here] = true;
                mapObjects();
            }
            if (turn % 4 == 0 && get_health() * 2 < get_max_health()) {
                if (can_use_item(Item::GreaterHealthPotion)) use_item(Item::GreaterHealthPotion);
                else if (can_cast(Skill::Heal)) cast(Skill::Heal);
            }
            bool reset = false;
            for (int d = -1; d < 4; d++) {
                int cell = here;
                if (d >= 0) {
                    if (!valid(here, d)) continue;
                    cell += offset[d];
                }
                auto found = at.find(cell);
                if (found == at.end()) continue;
                for (int id : found->second) {
                    if (handled.count(id)) continue;
                    switch (kinds[id]) {
                    case DungeonObject::Exit:
                        if (interact(id)) return;
                        break;
                    case DungeonObject::Key:
                        if (interact(id)) {
                            handled.insert(id);
                            reset = true;
                        }
                        break;
                    case DungeonObject::Door:
                        if (!get_keys().empty() && interact(id)) handled.insert(id);
                        break;
                    case DungeonObject::Trap:
                        if (get_trap_state(id) == TrapState::Idle && interact(id)) handled.insert(id);
                        break;
                    default:
                        break;
                    }
                }
            }
            if (reset) {
                visitGen++;
                trail.clear();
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
                trail.push_back(3 - choice);
            } else if (!trail.empty()) {
                int back = trail.back();
                trail.pop_back();
                if (can_move(dirs[back])) move(dirs[back]);
            } else if (mechanism()) {
                visitGen++;
            } else {
                turn = 600;
            }
        }
        if (get_world_type() == WorldType::Dungeon) leave_dungeon();
    }
};`;

export const exploreCpp = (site: 'Crypt' | 'Crystal' | 'Maze', size = 5) =>
  site === 'Crypt'
    ? cppSource('    if (enter_dungeon(Dungeon::Crypt)) Crypt().explore();', CRYPT)
    : cppSource(
        `${site === 'Maze' ? `    create_maze(${size});\n` : ''}    enter_dungeon(Dungeon::${site});\n    Explorer().explore(${site === 'Maze' ? 1 : site === 'Crystal' ? 2 : 0});`,
        EXPLORER,
      );

export const abyssCpp = (difficulty: string, floors: number) =>
  cppSource(
    `    prepare();
    enter_abyss("${difficulty}");
    for (int level = 0; level < ${floors}; level++) {
        newExplorer();
        run();
        if (get_world_type() == WorldType::Dungeon || !is_alive()) break;
        if (level + 1 < ${floors}) {
            for (int i = 0; i < 30 && get_health() < get_max_health(); i++) rest();
            prepare();
            if (!can_descend() || get_health() * 2 <= get_max_health() ||
                get_item_count(Item::GreaterHealthPotion) + get_item_count(Item::MinorHealthPotion) == 0)
                break;
            descend();
        }
    }
    if (get_world_type() == WorldType::Dungeon) leave_dungeon();
    else extract();`,
    `${CPP_ABYSS_PLANNER}

void brew(Recipe recipe, Item item, int cap) {
    for (int i = 0; i < 10 && get_item_count(item) < cap && can_craft(recipe); i++) craft(recipe);
}

void prepare() {
    brew(Recipe::GreaterHealthPotion, Item::GreaterHealthPotion, 6);
    brew(Recipe::MinorHealthPotion, Item::MinorHealthPotion, 10);
    brew(Recipe::Antidote, Item::Antidote, 4);
}`,
  );
