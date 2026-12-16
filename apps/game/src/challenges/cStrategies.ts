import { cSource } from '@dungeon/scripting';

const playing = `static bool playing(void) { return get_challenge_state() == CHALLENGE_STATE_ACTIVE; }`;
const minmax = `static int imin(int a, int b) { return a < b ? a : b; }
static int imax(int a, int b) { return a > b ? a : b; }`;
const program = (main: string, members = '') => cSource(main, members ? `${playing}\n\n${members}` : playing);

/** Resoluções próprias em C para os minijogos; todas passam só pela API pública do desafio. */
export const C_CHALLENGE_REFERENCES: Readonly<Record<string, string>> = {
  snake: program(`    IntArray board = get_board_size();
    int w = board.items[0], h = board.items[1];
    // Ciclo hamiltoniano: sobe pela coluna 0 e desce em zigue-zague pelas demais.
    while (playing()) {
        IntArray head = get_snake_head();
        int x = head.items[0], y = head.items[1];
        Direction next = SOUTH;
        if (y == 0) {
            if (x < w - 1) next = EAST;
        } else if (x == 0) {
            next = NORTH;
        } else if (y == h - 1) {
            next = WEST;
        } else if (y % 2 == 0) {
            if (x < w - 1) next = EAST;
        } else if (x > 1) {
            next = WEST;
        }
        move(next);
    }`),
  mirrors: program(`    IntArray mirrors = get_mirrors();
    // Código de Gray: cada combinação muda um só espelho.
    for (int mask = 1; playing() && mask < 1 << mirrors.len; mask++) {
        int bit = 0;
        while ((mask & (1 << bit)) == 0) bit++;
        rotate_mirror(mirrors.items[bit]);
    }`),
  life: program(`    static const int cells[4][2] = {{4, 4}, {5, 4}, {4, 5}, {5, 5}};
    for (int i = 0; i < 4; i++) set_cell(cells[i][0], cells[i][1], true);
    while (playing()) advance_generation();`),
  chess: program(`    IntGrid3 options = get_legal_moves();
    for (int i = 0; i < options.len; i++) {
        play_chess_move(options.items[i].items[0], options.items[i].items[1]);
        if (get_challenge_state() == CHALLENGE_STATE_VICTORY) break;
        restart_challenge();
    }`),
  sudoku: program(
    `    n = get_puzzle_size();
    while (side * side < n) side++;
    for (int y = 0; y < n; y++)
        for (int x = 0; x < n; x++) {
            int v = get_puzzle_cell(x, y);
            if (v == 0) {
                holes[holeCount][0] = x;
                holes[holeCount++][1] = y;
            } else {
                toggle(x, y, v);
            }
        }
    if (fill(0))
        for (int i = 0; i < holeCount; i++) set_puzzle_cell(holes[i][0], holes[i][1], grid[holes[i][1]][holes[i][0]]);`,
    `static int n, side = 1, grid[9][9], rows[9], columns[9], boxes[9], holes[81][2], holeCount;

// Cada linha, coluna e caixa guarda seus números nos bits de um int.
static void toggle(int x, int y, int v) {
    int bit = 1 << v;
    rows[y] ^= bit;
    columns[x] ^= bit;
    boxes[y / side * side + x / side] ^= bit;
    grid[y][x] = v;
}

static bool fill(int i) {
    if (i == holeCount) return true;
    int x = holes[i][0], y = holes[i][1];
    int used = rows[y] | columns[x] | boxes[y / side * side + x / side];
    for (int v = 1; v <= n; v++) {
        if (used & (1 << v)) continue;
        toggle(x, y, v);
        if (fill(i + 1)) return true;
        toggle(x, y, v);
    }
    return false;
}`,
  ),
  towers: program(
    `    IntGrid route = get_path();
    IntArray board = get_board_size();
    int w = board.items[0], h = board.items[1];
    bool *blocked = calloc(w * h, sizeof(bool));
    int *hits = calloc(w * h, sizeof(int));
    plans = malloc(w * h * sizeof(Plan));
    for (int i = 0; i < route.len; i++) blocked[route.items[i].items[1] * w + route.items[i].items[0]] = true;
    // Cada casa do caminho soma um no quadrado 5×5 ao redor: mesma contagem, sem varrer o tabuleiro inteiro por casa.
    for (int i = 0; i < route.len; i++) {
        int px = route.items[i].items[0], py = route.items[i].items[1];
        for (int y = imax(0, py - 2); y <= imin(h - 1, py + 2); y++)
            for (int x = imax(0, px - 2); x <= imin(w - 1, px + 2); x++) hits[y * w + x]++;
    }
    for (int y = h - 1; y >= 0; y--)
        for (int x = w - 1; x >= 0; x--) {
            int c = y * w + x;
            if (!blocked[c] && hits[c] > 0) {
                plans[planCount].x = x;
                plans[planCount].y = y;
                plans[planCount++].score = hits[c] * 10000 + y * 100 + x;
            }
        }
    qsort(plans, planCount, sizeof(Plan), byScore);
    price = get_tower_cost(TOWER_PHYSICAL);
    spend();
    start_siege();
    while (playing()) {
        spend();
        wait(12);
    }`,
    `${minmax}

typedef struct { int x, y, score; } Plan;

static Plan *plans;
static int planCount, planStart, price;

// Maior pontuação primeiro; qsort é estável, então o empate mantém a ordem da varredura.
static int byScore(const void *a, const void *b) {
    return ((const Plan *)b)->score - ((const Plan *)a)->score;
}

static void spend(void) {
    int id;
    while (planStart < planCount && playing() && get_siege_gold() >= price) {
        build_tower(TOWER_PHYSICAL, plans[planStart].x, plans[planStart].y, &id);
        planStart++;
    }
}`,
  ),
  runes: program(
    `    IntArray board = get_board_size();
    w = board.items[0];
    h = board.items[1];
    flags = calloc(w * h, sizeof(bool));
    Group *groups = malloc(w * h * sizeof(Group));
    int *counts = malloc(w * h * sizeof(int));
    reveal_tile(w / 2, h / 2);
    for (bool more = true; more && playing() && score() < 12;) {
        more = false;
        int total = 0;
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++) {
                if (!playing() || get_cell_state(x, y) != CELL_STATE_REVEALED) continue;
                int n = 0;
                get_adjacent_count(x, y, &n);
                Group hidden;
                hidden.len = 0;
                for (int j = imax(0, y - 1); j <= imin(h - 1, y + 1); j++)
                    for (int i = imax(0, x - 1); i <= imin(w - 1, x + 1); i++) {
                        if (flags[j * w + i]) n--;
                        else if (get_cell_state(i, j) == CELL_STATE_HIDDEN) hidden.cells[hidden.len++] = j * w + i;
                    }
                if (hidden.len > 0) {
                    groups[total] = hidden;
                    counts[total++] = n;
                }
            }
        for (int a = 0; a < total; a++)
            if (apply(&groups[a], counts[a])) more = true;
        if (more) continue;
        // Um grupo contido em outro revela o que sobra do maior.
        for (int a = 0; a < total; a++)
            for (int b = 0; b < total; b++) {
                if (groups[a].len >= groups[b].len || !subset(&groups[a], &groups[b])) continue;
                Group rest;
                rest.len = 0;
                for (int k = 0; k < groups[b].len; k++)
                    if (!contains(&groups[a], groups[b].cells[k])) rest.cells[rest.len++] = groups[b].cells[k];
                if (apply(&rest, counts[b] - counts[a])) more = true;
            }
    }`,
    `${minmax}

typedef struct { int len, cells[8]; } Group;

static int w, h;
static bool *flags;

static int score(void) {
    int s = 0;
    get_challenge_score(&s);
    return s;
}

static bool contains(const Group *g, int c) {
    for (int i = 0; i < g->len; i++)
        if (g->cells[i] == c) return true;
    return false;
}

static bool subset(const Group *a, const Group *b) {
    for (int i = 0; i < a->len; i++)
        if (!contains(b, a->cells[i])) return false;
    return true;
}

static bool apply(const Group *cells, int n) {
    if (n != 0 && n != cells->len) return false;
    bool changed = false;
    for (int i = 0; i < cells->len; i++) {
        int c = cells->cells[i], x = c % w, y = c / w;
        if (!playing() || get_cell_state(x, y) != CELL_STATE_HIDDEN) continue;
        if (n == 0) {
            reveal_tile(x, y);
        } else {
            flags[c] = true;
            flag_tile(x, y);
        }
        changed = true;
    }
    return changed;
}`,
  ),
  sokoban: program(
    `    IntArray board = get_board_size();
    w = board.items[0];
    int h = board.items[1];
    walls = calloc(w * h, sizeof(bool));
    goals = calloc(w * h, sizeof(bool));
    for (int y = 0; y < h; y++)
        for (int x = 0; x < w; x++) walls[y * w + x] = get_board_cell(x, y) == BOARD_CELL_WALL;
    IntGrid targets = get_goals();
    goalCells = malloc(targets.len * sizeof(int) + sizeof(int));
    for (int i = 0; i < targets.len; i++) {
        int c = targets.items[i].items[1] * w + targets.items[i].items[0];
        goals[c] = true;
        goalCells[goalCount++] = c;
    }
    IntGrid found = get_blocks();
    nb = found.len;
    for (int i = 0; i < nb; i++) moved[i] = found.items[i].items[1] * w + found.items[i].items[0];
    qsort(moved, nb, sizeof(int), ascending);
    IntArray keeper = get_keeper_position();
    int start = newState(keeper.items[1] * w + keeper.items[0], moved, -1, -1);
    push(start);
    remember(start);
    while (heapLen > 0) {
        int s = pop();
        if (solved(s)) {
            int count = 0;
            for (int at = s; states[at].previous >= 0; at = states[at].previous) count++;
            int *moves = malloc(count * sizeof(int) + sizeof(int));
            count = 0;
            for (int at = s; states[at].previous >= 0; at = states[at].previous) moves[count++] = states[at].step;
            for (int i = count - 1; i >= 0; i--) move(DIRS[moves[i]]);
            break;
        }
        for (int d = 0; d < 4; d++) {
            int next = walk(s, d);
            if (next < 0) continue;
            if (remember(next)) push(next);
            else created--;
        }
    }`,
    `#define TABLE 65536

static const Direction DIRS[] = {NORTH, SOUTH, WEST, EAST};
static int w, nb, goalCount, *goalCells, moved[64];
static bool *walls, *goals;

typedef struct { int keeper, previous, step, cost, order; } State;

static State *states;
static int *blocks, *heap, created, capacity, heapLen, orders, seen[TABLE];

static int ascending(const void *a, const void *b) { return *(const int *)a - *(const int *)b; }

static int remaining(const int *list) {
    int total = 0;
    for (int i = 0; i < nb; i++) {
        int best = 100;
        for (int k = 0; k < goalCount; k++) {
            int t = goalCells[k], gap = abs(t / w - list[i] / w) + abs(t % w - list[i] % w);
            if (gap < best) best = gap;
        }
        total += best;
    }
    return total;
}

// Estados num vetor que cresce; os blocos de cada estado ficam ordenados em blocks[id * nb ...].
static int newState(int keeper, const int *list, int previous, int step) {
    if (created == capacity) {
        capacity = capacity ? capacity * 2 : 256;
        states = realloc(states, capacity * sizeof(State));
        blocks = realloc(blocks, capacity * nb * sizeof(int) + sizeof(int));
        heap = realloc(heap, capacity * sizeof(int));
    }
    int id = created++;
    states[id].keeper = keeper;
    states[id].previous = previous;
    states[id].step = step;
    states[id].order = ++orders;
    for (int i = 0; i < nb; i++) blocks[id * nb + i] = list[i];
    states[id].cost = remaining(list);
    return id;
}

// Tabela de espalhamento dos estados já vistos (guardista + blocos); devolve false se o estado já existia.
static bool remember(int id) {
    unsigned hash = states[id].keeper;
    for (int i = 0; i < nb; i++) hash = hash * 31 + blocks[id * nb + i];
    for (unsigned slot = hash % TABLE;; slot = (slot + 1) % TABLE) {
        int other = seen[slot] - 1;
        if (other < 0) {
            seen[slot] = id + 1;
            return true;
        }
        if (states[other].keeper == states[id].keeper && memcmp(&blocks[other * nb], &blocks[id * nb], nb * sizeof(int)) == 0)
            return false;
    }
}

static bool less(int a, int b) {
    return states[a].cost < states[b].cost || (states[a].cost == states[b].cost && states[a].order < states[b].order);
}

// Heap binário: o estado mais perto das metas sai primeiro; empate pela ordem de criação.
static void push(int s) {
    int i = heapLen++;
    heap[i] = s;
    while (i > 0) {
        int p = (i - 1) / 2;
        if (!less(heap[i], heap[p])) break;
        int t = heap[i];
        heap[i] = heap[p];
        heap[p] = t;
        i = p;
    }
}

static int pop(void) {
    int top = heap[0];
    heap[0] = heap[--heapLen];
    for (int i = 0;;) {
        int l = 2 * i + 1, r = 2 * i + 2, m = i;
        if (l < heapLen && less(heap[l], heap[m])) m = l;
        if (r < heapLen && less(heap[r], heap[m])) m = r;
        if (m == i) break;
        int t = heap[i];
        heap[i] = heap[m];
        heap[m] = t;
        i = m;
    }
    return top;
}

static bool solved(int s) {
    for (int i = 0; i < nb; i++)
        if (!goals[blocks[s * nb + i]]) return false;
    return true;
}

// Estado depois de um passo, ou -1 quando parede, bloco ou canto morto impede.
static int walk(int s, int d) {
    int delta = d == 0 ? -w : d == 1 ? w : d == 2 ? -1 : 1;
    int next = states[s].keeper + delta, pushed = -1, target = next + delta;
    if (walls[next]) return -1;
    for (int i = 0; i < nb; i++) {
        moved[i] = blocks[s * nb + i];
        if (moved[i] == next) pushed = i;
    }
    if (pushed < 0) return newState(next, moved, s, d);
    if (walls[target]) return -1;
    for (int i = 0; i < nb; i++)
        if (moved[i] == target) return -1;
    if (!goals[target] && (walls[target - 1] || walls[target + 1]) && (walls[target - w] || walls[target + w])) return -1;
    moved[pushed] = target;
    qsort(moved, nb, sizeof(int), ascending);
    return newState(next, moved, s, d);
}`,
  ),
  tetromino: program(
    `    IntArray board = get_board_size();
    int w = board.items[0], h = board.items[1];
    int *count = malloc(h * sizeof(int)), *heights = malloc(w * sizeof(int));
    while (playing() && get_lines_cleared() == 0) {
        IntGrid grid = get_board();
        Piece piece = get_current_piece();
        for (int y = 0; y < h; y++) {
            count[y] = 0;
            for (int x = 0; x < grid.items[y].len; x++) count[y] += grid.items[y].items[x];
        }
        for (int x = 0; x < w; x++) {
            heights[x] = 0;
            while (heights[x] < h && grid.items[heights[x]].items[x] == 0) heights[x]++;
        }
        int best = INT_MAX, rotation = 0, column = 0;
        for (int r = 0; r < 4; r++) {
            if (!cached[piece][r]) {
                shapes[piece][r] = get_piece_shape(piece, r);
                cached[piece][r] = true;
            }
            IntGrid shape = shapes[piece][r];
            int left = w, right = 0;
            for (int i = 0; i < shape.len; i++) {
                left = imin(left, shape.items[i].items[0]);
                right = imax(right, shape.items[i].items[0]);
            }
            for (int x = -left; x < w - right; x++) {
                int y = h, cost = 0, filled[4] = {0, 0, 0, 0};
                for (int i = 0; i < shape.len; i++)
                    y = imin(y, heights[x + shape.items[i].items[0]] - 1 - shape.items[i].items[1]);
                if (y < 0) continue;
                for (int i = 0; i < shape.len; i++) {
                    int cx = shape.items[i].items[0], cy = shape.items[i].items[1];
                    cost += heights[x + cx] - 1 - y - cy;
                    filled[cy]++;
                    // Linha completa vale mais que qualquer buraco de uma peça.
                    if (filled[cy] + count[y + cy] == w) cost -= 22;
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
        int x = get_piece_position().items[0];
        while (x < column && move_piece(EAST)) x++;
        while (x > column && move_piece(WEST)) x--;
        if (playing() && get_current_piece() == piece) drop_piece();
    }`,
    `${minmax}

static IntGrid shapes[16][4];
static bool cached[16][4];`,
  ),
};
