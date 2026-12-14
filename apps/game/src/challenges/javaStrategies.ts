import { javaSource } from '@dungeon/scripting';

const playing = `    static boolean playing() { return get_challenge_state() == ChallengeState.Active; }`;
const program = (main: string, members = '') =>
  javaSource(main, members ? `${playing}\n\n${members}` : playing);

/** Resoluções próprias em Java para os minijogos; todas passam só pela API pública do desafio. */
export const JAVA_CHALLENGE_REFERENCES: Readonly<Record<string, string>> = {
  snake: program(`        int[] board = get_board_size();
        int w = board[0], h = board[1];
        // Ciclo hamiltoniano: sobe pela coluna 0 e desce em zigue-zague pelas demais.
        while (playing()) {
            int[] head = get_snake_head();
            int x = head[0], y = head[1];
            Direction next = South;
            if (y == 0) next = x < w - 1 ? East : South;
            else if (x == 0) next = North;
            else if (y == h - 1) next = West;
            else if (y % 2 == 0) next = x < w - 1 ? East : South;
            else if (x > 1) next = West;
            move(next);
        }`),
  mirrors: program(`        int[] mirrors = get_mirrors();
        // Código de Gray: cada combinação muda um só espelho.
        for (int mask = 1; playing() && mask < 1 << mirrors.length; mask++) {
            int bit = 0;
            while ((mask & 1 << bit) == 0) bit++;
            rotate_mirror(mirrors[bit]);
        }`),
  life: program(`        int[][] block = {{4, 4}, {5, 4}, {4, 5}, {5, 5}};
        for (int[] cell : block) set_cell(cell[0], cell[1], true);
        while (playing()) advance_generation();`),
  chess: program(`        for (int[][] option : get_legal_moves()) {
            play_chess_move(option[0], option[1]);
            if (get_challenge_state() == ChallengeState.Victory) break;
            restart_challenge();
        }`),
  sudoku: program(
    `        n = get_puzzle_size();
        while (side * side < n) side++;
        grid = new int[n][n];
        rows = new int[n];
        columns = new int[n];
        boxes = new int[n];
        for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
            int v = get_puzzle_cell(x, y);
            if (v == 0) holes.add(new int[]{x, y});
            else toggle(x, y, v);
        }
        if (fill(0)) for (int[] hole : holes) set_puzzle_cell(hole[0], hole[1], grid[hole[1]][hole[0]]);`,
    `    static int n, side = 1;
    static int[][] grid;
    static int[] rows, columns, boxes;
    static final List<int[]> holes = new ArrayList<>();

    /** Cada linha, coluna e caixa guarda seus números nos bits de um int. */
    static void toggle(int x, int y, int v) {
        int bit = 1 << v;
        rows[y] ^= bit;
        columns[x] ^= bit;
        boxes[y / side * side + x / side] ^= bit;
        grid[y][x] = v;
    }

    static boolean fill(int i) {
        if (i == holes.size()) return true;
        int x = holes.get(i)[0], y = holes.get(i)[1];
        int used = rows[y] | columns[x] | boxes[y / side * side + x / side];
        for (int v = 1; v <= n; v++) {
            if ((used & 1 << v) != 0) continue;
            toggle(x, y, v);
            if (fill(i + 1)) return true;
            toggle(x, y, v);
        }
        return false;
    }`,
  ),
  towers: program(
    `        int[][] route = get_path();
        int[] board = get_board_size();
        Set<Integer> blocked = new HashSet<>();
        for (int[] p : route) blocked.add(p[0] * 100 + p[1]);
        for (int y = board[1] - 1; y >= 0; y--) for (int x = board[0] - 1; x >= 0; x--) {
            if (blocked.contains(x * 100 + y)) continue;
            int hits = 0;
            for (int[] p : route) if (Math.abs(p[0] - x) <= 2 && Math.abs(p[1] - y) <= 2) hits++;
            if (hits > 0) plans.add(new Plan(hits, x, y));
        }
        price = get_tower_cost(Tower.Physical);
        spend();
        start_siege();
        while (playing()) { spend(); wait(12); }`,
    `    static final PriorityQueue<Plan> plans = new PriorityQueue<>();
    static int price;

    static void spend() {
        while (!plans.isEmpty() && get_siege_gold() >= price) {
            Plan plan = plans.poll();
            build_tower(Tower.Physical, plan.x, plan.y);
        }
    }`,
  ).concat(`
class Plan implements Comparable<Plan> {
    final int hits, x, y;
    Plan(int hits, int x, int y) { this.hits = hits; this.x = x; this.y = y; }
    public int compareTo(Plan other) {
        if (hits != other.hits) return other.hits - hits;
        return y != other.y ? other.y - y : other.x - x;
    }
}
`),
  runes: program(
    `        int[] board = get_board_size();
        w = board[0];
        h = board[1];
        reveal_tile(w / 2, h / 2);
        boolean more = true;
        while (more && playing()) {
            more = false;
            List<Set<Integer>> groups = new ArrayList<>();
            List<Integer> counts = new ArrayList<>();
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
                if (!playing() || get_cell_state(x, y) != CellState.Revealed) continue;
                int n = get_adjacent_count(x, y);
                Set<Integer> hidden = new HashSet<>();
                for (int j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++)
                    for (int i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) {
                        if (flags.contains(j * w + i)) n--;
                        else if (get_cell_state(i, j) == CellState.Hidden) hidden.add(j * w + i);
                    }
                if (hidden.isEmpty()) continue;
                groups.add(hidden);
                counts.add(n);
            }
            for (int a = 0; a < groups.size(); a++) more |= apply(groups.get(a), counts.get(a));
            if (more) continue;
            // Um grupo contido em outro revela o que sobra do maior.
            for (int a = 0; a < groups.size(); a++) for (int b = 0; b < groups.size(); b++) {
                if (groups.get(a).size() >= groups.get(b).size() || !groups.get(b).containsAll(groups.get(a))) continue;
                Set<Integer> rest = new HashSet<>();
                for (int cell : groups.get(b)) if (!groups.get(a).contains(cell)) rest.add(cell);
                more |= apply(rest, counts.get(b) - counts.get(a));
            }
        }`,
    `    static int w, h;
    static final Set<Integer> flags = new HashSet<>();

    static boolean apply(Set<Integer> cells, int n) {
        if (n != 0 && n != cells.size()) return false;
        boolean changed = false;
        for (int cell : cells) {
            int x = cell % w, y = cell / w;
            if (!playing() || get_cell_state(x, y) != CellState.Hidden) continue;
            if (n == 0) reveal_tile(x, y);
            else { flags.add(cell); flag_tile(x, y); }
            changed = true;
        }
        return changed;
    }`,
  ),
  sokoban: program(
    `        int[] board = get_board_size();
        w = board[0];
        int h = board[1];
        walls = new boolean[w * h];
        goals = new boolean[w * h];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) walls[y * w + x] = get_board_cell(x, y) == BoardCell.Wall;
        for (int[] goal : get_goals()) goals[goal[1] * w + goal[0]] = true;
        int[][] boxes = get_blocks();
        int[] blocks = new int[boxes.length];
        for (int i = 0; i < boxes.length; i++) blocks[i] = boxes[i][1] * w + boxes[i][0];
        Arrays.sort(blocks);
        int[] keeper = get_keeper_position();
        ArrayDeque<State> queue = new ArrayDeque<>();
        Set<String> seen = new HashSet<>();
        queue.add(new State(keeper[1] * w + keeper[0], blocks, null, -1));
        while (!queue.isEmpty()) {
            State state = queue.poll();
            if (state.solved()) { state.play(); break; }
            for (int d = 0; d < 4; d++) {
                State next = state.walk(d);
                if (next != null && seen.add(next.key())) queue.add(next);
            }
        }`,
    `    static final Direction[] DIRS = {North, South, West, East};
    static int w;
    static boolean[] walls, goals;`,
  ).concat(`
class State {
    final int keeper;
    final int[] blocks;
    final State previous;
    final int step;

    State(int keeper, int[] blocks, State previous, int step) {
        this.keeper = keeper;
        this.blocks = blocks;
        this.previous = previous;
        this.step = step;
    }

    String key() { return keeper + Arrays.toString(blocks); }

    boolean solved() {
        for (int block : blocks) if (!Main.goals[block]) return false;
        return true;
    }

    int find(int cell) {
        for (int i = 0; i < blocks.length; i++) if (blocks[i] == cell) return i;
        return -1;
    }

    /** Estado depois de um passo, ou null quando parede, bloco ou canto morto impede. */
    State walk(int d) {
        int delta = d == 0 ? -Main.w : d == 1 ? Main.w : d == 2 ? -1 : 1;
        int next = keeper + delta;
        if (Main.walls[next]) return null;
        int pushed = find(next);
        if (pushed < 0) return new State(next, blocks, this, d);
        int target = next + delta;
        boolean[] walls = Main.walls;
        if (walls[target] || find(target) >= 0) return null;
        if (!Main.goals[target] && (walls[target - 1] || walls[target + 1]) && (walls[target - Main.w] || walls[target + Main.w])) return null;
        int[] moved = Arrays.copyOf(blocks, blocks.length);
        moved[pushed] = target;
        Arrays.sort(moved);
        return new State(next, moved, this, d);
    }

    void play() {
        if (previous == null) return;
        previous.play();
        move(Main.DIRS[step]);
    }
}
`),
  tetromino: program(`        int[] board = get_board_size();
        int w = board[0], h = board[1];
        Map<String, int[][]> shapes = new HashMap<>();
        while (playing()) {
            int[][] grid = get_board();
            Piece piece = get_current_piece();
            int[] count = new int[h];
            int[] heights = new int[w];
            for (int y = 0; y < h; y++) for (int cell : grid[y]) count[y] += cell;
            for (int x = 0; x < w; x++) while (heights[x] < h && grid[heights[x]][x] == 0) heights[x]++;
            int best = Integer.MAX_VALUE, rotation = 0, column = 0;
            for (int r = 0; r < 4; r++) {
                String key = piece + ":" + r;
                if (!shapes.containsKey(key)) shapes.put(key, get_piece_shape(piece, r));
                int[][] shape = shapes.get(key);
                int left = w, right = 0;
                for (int[] cell : shape) {
                    left = Math.min(left, cell[0]);
                    right = Math.max(right, cell[0]);
                }
                for (int x = -left; x < w - right; x++) {
                    int y = h, cost = 0;
                    for (int[] cell : shape) y = Math.min(y, heights[x + cell[0]] - 1 - cell[1]);
                    if (y < 0) continue;
                    int[] filled = new int[4];
                    for (int[] cell : shape) {
                        cost += heights[x + cell[0]] - 1 - y - cell[1];
                        // Linha completa vale mais que qualquer buraco de uma peça.
                        if (++filled[cell[1]] + count[y + cell[1]] == w) cost -= 22;
                    }
                    if (cost < best) { best = cost; rotation = r; column = x; }
                }
            }
            for (int r = 0; r < rotation && get_current_piece() == piece; r++) rotate_piece();
            if (!playing() || get_current_piece() != piece) continue;
            int x = get_piece_position()[0];
            while (x < column && move_piece(East)) x++;
            while (x > column && move_piece(West)) x--;
            if (playing() && get_current_piece() == piece) drop_piece();
        }`),
};
