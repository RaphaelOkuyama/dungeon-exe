import { cppSource } from '@dungeon/scripting';

const playing = `bool playing() { return get_challenge_state() == ChallengeState::Active; }`;
const program = (main: string, members = '') =>
  cppSource(main, members ? `${playing}\n\n${members}` : playing);

/** Resoluções próprias em C++ para os minijogos; todas passam só pela API pública do desafio. */
export const CPP_CHALLENGE_REFERENCES: Readonly<Record<string, string>> = {
  snake: program(`    std::vector<int> board = get_board_size();
    int w = board[0], h = board[1];
    // Ciclo hamiltoniano: sobe pela coluna 0 e desce em zigue-zague pelas demais.
    while (playing()) {
        std::vector<int> head = get_snake_head();
        int x = head[0], y = head[1];
        Direction next = South;
        if (y == 0) {
            if (x < w - 1) next = East;
        } else if (x == 0) {
            next = North;
        } else if (y == h - 1) {
            next = West;
        } else if (y % 2 == 0) {
            if (x < w - 1) next = East;
        } else if (x > 1) {
            next = West;
        }
        move(next);
    }`),
  mirrors: program(`    std::vector<int> mirrors = get_mirrors();
    // Código de Gray: cada combinação muda um só espelho.
    for (int mask = 1; playing() && mask < 1 << mirrors.size(); mask++) {
        int bit = 0;
        while ((mask & (1 << bit)) == 0) bit++;
        rotate_mirror(mirrors[bit]);
    }`),
  life: program(`    const std::vector<std::pair<int, int>> cells{{4, 4}, {5, 4}, {4, 5}, {5, 5}};
    for (const auto& [x, y] : cells) set_cell(x, y, true);
    while (playing()) advance_generation();`),
  chess: program(`    for (const auto& option : get_legal_moves()) {
        play_chess_move(option[0], option[1]);
        if (get_challenge_state() == ChallengeState::Victory) break;
        restart_challenge();
    }`),
  sudoku: program(
    `    Sudoku s(get_puzzle_size());
    for (int y = 0; y < s.n; y++)
        for (int x = 0; x < s.n; x++) {
            int v = get_puzzle_cell(x, y);
            if (v == 0) s.holes.push_back({x, y});
            else s.toggle(x, y, v);
        }
    if (s.fill(0))
        for (const auto& [x, y] : s.holes) set_puzzle_cell(x, y, s.grid[y][x]);`,
    `// Cada linha, coluna e caixa guarda seus números nos bits de um int.
class Sudoku {
public:
    int n, side = 1;
    std::vector<std::vector<int>> grid;
    std::vector<int> rows, columns, boxes;
    std::vector<std::pair<int, int>> holes;

    explicit Sudoku(int size) : n(size), grid(size, std::vector<int>(size, 0)), rows(size, 0), columns(size, 0), boxes(size, 0) {
        while (side * side < n) side++;
    }
    void toggle(int x, int y, int v) {
        int bit = 1 << v;
        rows[y] ^= bit;
        columns[x] ^= bit;
        boxes[y / side * side + x / side] ^= bit;
        grid[y][x] = v;
    }
    bool fill(std::size_t i) {
        if (i == holes.size()) return true;
        auto [x, y] = holes[i];
        int used = rows[y] | columns[x] | boxes[y / side * side + x / side];
        for (int v = 1; v <= n; v++) {
            if (used & (1 << v)) continue;
            toggle(x, y, v);
            if (fill(i + 1)) return true;
            toggle(x, y, v);
        }
        return false;
    }
};`,
  ),
  towers: program(
    `    std::vector<std::vector<int>> route = get_path();
    std::vector<int> board = get_board_size();
    int w = board[0], h = board[1];
    std::vector<bool> blocked(w * h, false);
    std::vector<int> hits(w * h, 0);
    for (const auto& c : route) blocked[c[1] * w + c[0]] = true;
    // Cada casa do caminho soma um no quadrado 5×5 ao redor.
    for (const auto& c : route)
        for (int y = std::max(0, c[1] - 2); y <= std::min(h - 1, c[1] + 2); y++)
            for (int x = std::max(0, c[0] - 2); x <= std::min(w - 1, c[0] + 2); x++) hits[y * w + x]++;
    std::vector<Plan> plans;
    for (int y = h - 1; y >= 0; y--)
        for (int x = w - 1; x >= 0; x--) {
            int c = y * w + x;
            if (!blocked[c] && hits[c] > 0) plans.push_back({x, y, hits[c] * 10000 + y * 100 + x});
        }
    // Maior pontuação primeiro; o empate mantém a ordem da varredura.
    std::sort(plans.begin(), plans.end(), [](const Plan& a, const Plan& b) { return a.score > b.score; });
    Builder builder{plans, get_tower_cost(Tower::Physical)};
    builder.spend();
    start_siege();
    while (playing()) {
        builder.spend();
        wait(12);
    }`,
    `struct Plan {
    int x, y, score;
};

struct Builder {
    std::vector<Plan> plans;
    int price;
    std::size_t next = 0;
    void spend() {
        while (next < plans.size() && playing() && get_siege_gold() >= price) {
            build_tower(Tower::Physical, plans[next].x, plans[next].y);
            next++;
        }
    }
};`,
  ),
  runes: program(
    `    std::vector<int> board = get_board_size();
    Field f(board[0], board[1]);
    reveal_tile(f.w / 2, f.h / 2);
    for (bool more = true; more && playing() && get_challenge_score().value_or(0) < 12;) {
        more = false;
        std::vector<std::vector<int>> groups;
        std::vector<int> counts;
        for (int y = 0; y < f.h; y++)
            for (int x = 0; x < f.w; x++) {
                if (!playing() || get_cell_state(x, y) != CellState::Revealed) continue;
                int n = get_adjacent_count(x, y).value_or(0);
                std::vector<int> hidden;
                for (int j = std::max(0, y - 1); j <= std::min(f.h - 1, y + 1); j++)
                    for (int i = std::max(0, x - 1); i <= std::min(f.w - 1, x + 1); i++) {
                        if (f.flags.count(j * f.w + i)) n--;
                        else if (get_cell_state(i, j) == CellState::Hidden) hidden.push_back(j * f.w + i);
                    }
                if (!hidden.empty()) {
                    groups.push_back(hidden);
                    counts.push_back(n);
                }
            }
        for (std::size_t a = 0; a < groups.size(); a++)
            if (f.apply(groups[a], counts[a])) more = true;
        if (more) continue;
        // Um grupo contido em outro revela o que sobra do maior.
        for (std::size_t a = 0; a < groups.size(); a++)
            for (std::size_t b = 0; b < groups.size(); b++) {
                if (groups[a].size() >= groups[b].size() || !subset(groups[a], groups[b])) continue;
                std::vector<int> rest;
                for (int c : groups[b])
                    if (std::find(groups[a].begin(), groups[a].end(), c) == groups[a].end()) rest.push_back(c);
                if (f.apply(rest, counts[b] - counts[a])) more = true;
            }
    }`,
    `bool subset(const std::vector<int>& a, const std::vector<int>& b) {
    return std::all_of(a.begin(), a.end(), [&b](int c) { return std::find(b.begin(), b.end(), c) != b.end(); });
}

struct Field {
    int w, h;
    std::set<int> flags;
    Field(int width, int height) : w(width), h(height) {}
    bool apply(const std::vector<int>& cells, int n) {
        if (n != 0 && n != static_cast<int>(cells.size())) return false;
        bool changed = false;
        for (int c : cells) {
            int x = c % w, y = c / w;
            if (!playing() || get_cell_state(x, y) != CellState::Hidden) continue;
            if (n == 0) {
                reveal_tile(x, y);
            } else {
                flags.insert(c);
                flag_tile(x, y);
            }
            changed = true;
        }
        return changed;
    }
};`,
  ),
  sokoban: program(
    `    std::vector<int> board = get_board_size();
    Solver s(board[0], board[1]);
    std::vector<int> blocks;
    for (const auto& b : get_blocks()) blocks.push_back(b[1] * s.w + b[0]);
    std::sort(blocks.begin(), blocks.end());
    std::vector<int> keeper = get_keeper_position();
    s.add(keeper[1] * s.w + keeper[0], blocks, -1, -1);
    while (!s.heap.empty()) {
        int at = s.pop();
        if (s.solved(at)) {
            std::vector<int> moves;
            for (int k = at; s.states[k].previous >= 0; k = s.states[k].previous) moves.push_back(s.states[k].step);
            std::reverse(moves.begin(), moves.end());
            const Direction dirs[4] = {North, South, West, East};
            for (int d : moves) move(dirs[d]);
            break;
        }
        for (int d = 0; d < 4; d++) s.walk(at, d);
    }`,
    `struct State {
    int keeper, previous, step, cost, order;
    std::vector<int> blocks;
};

class Solver {
public:
    int w, h;
    std::vector<bool> walls, goals;
    std::vector<int> goalCells, heap;
    std::vector<State> states;
    std::set<std::vector<int>> seen;

    Solver(int width, int height) : w(width), h(height), walls(width * height, false), goals(width * height, false) {
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++) walls[y * w + x] = get_board_cell(x, y) == BoardCell::Wall;
        for (const auto& g : get_goals()) {
            goals[g[1] * w + g[0]] = true;
            goalCells.push_back(g[1] * w + g[0]);
        }
    }
    int remaining(const std::vector<int>& blocks) const {
        int total = 0;
        for (int b : blocks) {
            int best = 100;
            for (int t : goalCells) best = std::min(best, std::abs(t / w - b / w) + std::abs(t % w - b % w));
            total += best;
        }
        return total;
    }
    // Estado novo, a menos que guardião e blocos já tenham sido vistos.
    void add(int keeper, const std::vector<int>& blocks, int previous, int step) {
        std::vector<int> key = blocks;
        key.push_back(keeper);
        if (!seen.insert(key).second) return;
        int order = static_cast<int>(states.size());
        states.push_back({keeper, previous, step, remaining(blocks), order, blocks});
        push(order);
    }
    bool less(int a, int b) const {
        return states[a].cost < states[b].cost || (states[a].cost == states[b].cost && states[a].order < states[b].order);
    }
    // Heap binário: o estado mais perto das metas sai primeiro; empate pela ordem de criação.
    void push(int s) {
        heap.push_back(s);
        for (std::size_t i = heap.size() - 1; i > 0;) {
            std::size_t p = (i - 1) / 2;
            if (!less(heap[i], heap[p])) break;
            std::swap(heap[i], heap[p]);
            i = p;
        }
    }
    int pop() {
        int top = heap[0];
        heap[0] = heap.back();
        heap.pop_back();
        for (std::size_t i = 0;;) {
            std::size_t l = 2 * i + 1, r = 2 * i + 2, m = i;
            if (l < heap.size() && less(heap[l], heap[m])) m = l;
            if (r < heap.size() && less(heap[r], heap[m])) m = r;
            if (m == i) break;
            std::swap(heap[i], heap[m]);
            i = m;
        }
        return top;
    }
    bool solved(int s) const {
        for (int b : states[s].blocks)
            if (!goals[b]) return false;
        return true;
    }
    // Passo do guardião; parede, bloco duplo ou canto morto impedem.
    void walk(int s, int d) {
        int delta = d == 0 ? -w : d == 1 ? w : d == 2 ? -1 : 1;
        int next = states[s].keeper + delta, target = next + delta;
        if (walls[next]) return;
        std::vector<int> moved = states[s].blocks;
        auto pushed = std::find(moved.begin(), moved.end(), next);
        if (pushed != moved.end()) {
            if (walls[target] || std::find(moved.begin(), moved.end(), target) != moved.end()) return;
            if (!goals[target] && (walls[target - 1] || walls[target + 1]) && (walls[target - w] || walls[target + w])) return;
            *pushed = target;
            std::sort(moved.begin(), moved.end());
        }
        add(next, moved, s, d);
    }
};`,
  ),
  tetromino: program(
    `    std::vector<int> board = get_board_size();
    int w = board[0], h = board[1];
    std::map<int, std::vector<std::vector<int>>> shapes;
    while (playing() && get_lines_cleared() == 0) {
        std::vector<std::vector<int>> grid = get_board();
        Piece piece = get_current_piece();
        std::vector<int> count(h, 0), heights(w, 0);
        for (int y = 0; y < h; y++)
            for (int cell : grid[y]) count[y] += cell;
        for (int x = 0; x < w; x++)
            while (heights[x] < h && grid[heights[x]][x] == 0) heights[x]++;
        int best = INT_MAX, rotation = 0, column = 0;
        for (int r = 0; r < 4; r++) {
            int key = static_cast<int>(piece) * 4 + r;
            if (!shapes.count(key)) shapes[key] = get_piece_shape(piece, r);
            const auto& shape = shapes[key];
            int left = w, right = 0;
            for (const auto& c : shape) {
                left = std::min(left, c[0]);
                right = std::max(right, c[0]);
            }
            for (int x = -left; x < w - right; x++) {
                int y = h, cost = 0;
                std::array<int, 4> filled{};
                for (const auto& c : shape) y = std::min(y, heights[x + c[0]] - 1 - c[1]);
                if (y < 0) continue;
                for (const auto& c : shape) {
                    cost += heights[x + c[0]] - 1 - y - c[1];
                    filled[c[1]]++;
                    // Linha completa vale mais que qualquer buraco de uma peça.
                    if (filled[c[1]] + count[y + c[1]] == w) cost -= 22;
                }
                if (cost < best) {
                    best = cost;
                    rotation = r;
                    column = x;
                }
            }
        }
        for (int r = 0; r < rotation && get_current_piece() == piece; r++) rotate_piece();
        if (!playing() || get_current_piece() != piece) continue;
        int x = get_piece_position()[0];
        while (x < column && move_piece(East)) x++;
        while (x > column && move_piece(West)) x--;
        if (playing() && get_current_piece() == piece) drop_piece();
    }`,
  ),
};
