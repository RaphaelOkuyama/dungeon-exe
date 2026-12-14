import { csharpSource } from '@dungeon/scripting';

const playing = `    static bool playing() { return get_challenge_state() == ChallengeState.Active; }`;
const program = (main: string, members = '') =>
  csharpSource(main, members ? `${playing}\n\n${members}` : playing);

/** Resoluções próprias em C# para os minijogos; todas passam só pela API pública do desafio. */
export const CSHARP_CHALLENGE_REFERENCES: Readonly<Record<string, string>> = {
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
        for (int mask = 1; playing() && mask < 1 << mirrors.Length; mask++) {
            int bit = 0;
            while ((mask & 1 << bit) == 0) bit++;
            rotate_mirror(mirrors[bit]);
        }`),
  life: program(`        int[][] block = new int[][]{new int[]{4, 4}, new int[]{5, 4}, new int[]{4, 5}, new int[]{5, 5}};
        foreach (int[] cell in block) set_cell(cell[0], cell[1], true);
        while (playing()) advance_generation();`),
  chess: program(`        foreach (int[][] option in get_legal_moves()) {
            play_chess_move(option[0], option[1]);
            if (get_challenge_state() == ChallengeState.Victory) break;
            restart_challenge();
        }`),
  sudoku: program(
    `        n = get_puzzle_size();
        while (side * side < n) side++;
        grid = new int[n,n];
        rows = new int[n];
        columns = new int[n];
        boxes = new int[n];
        for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
            int v = get_puzzle_cell(x, y);
            if (v == 0) holes.Add(new int[]{x, y});
            else toggle(x, y, v);
        }
        if (fill(0)) foreach (int[] hole in holes) set_puzzle_cell(hole[0], hole[1], grid[hole[1],hole[0]]);`,
    `    static int n, side = 1;
    static int[,] grid;
    static int[] rows, columns, boxes;
    static readonly List<int[]> holes = new List<int[]>();

    /** Cada linha, coluna e caixa guarda seus números nos bits de um int. */
    static void toggle(int x, int y, int v) {
        int bit = 1 << v;
        rows[y] ^= bit;
        columns[x] ^= bit;
        boxes[y / side * side + x / side] ^= bit;
        grid[y,x] = v;
    }

    static bool fill(int i) {
        if (i == holes.Count) return true;
        int x = holes[i][0], y = holes[i][1];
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
        HashSet<int> blocked = new HashSet<int>();
        foreach (int[] p in route) blocked.Add(p[0] * 100 + p[1]);
        for (int y = board[1] - 1; y >= 0; y--) for (int x = board[0] - 1; x >= 0; x--) {
            if (blocked.Contains(x * 100 + y)) continue;
            int hits = 0;
            foreach (int[] p in route) if (Math.Abs(p[0] - x) <= 2 && Math.Abs(p[1] - y) <= 2) hits++;
            if (hits > 0) plans.Enqueue(new int[]{x, y}, -(hits * 10000 + y * 100 + x));
        }
        price = get_tower_cost(Tower.Physical);
        spend();
        start_siege();
        while (playing()) { spend(); wait(12); }`,
    `    static readonly PriorityQueue<int[], int> plans = new PriorityQueue<int[], int>();
    static int price;

    static void spend() {
        while (plans.Count > 0 && get_siege_gold() >= price) {
            int[] plan = plans.Dequeue();
            build_tower(Tower.Physical, plan[0], plan[1]);
        }
    }`,
  ),
  runes: program(
    `        int[] board = get_board_size();
        w = board[0];
        h = board[1];
        reveal_tile(w / 2, h / 2);
        bool more = true;
        while (more && playing() && get_challenge_score() < 12) {
            more = false;
            List<HashSet<int>> groups = new List<HashSet<int>>();
            List<int> counts = new List<int>();
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
                if (!playing() || get_cell_state(x, y) != CellState.Revealed) continue;
                int n = get_adjacent_count(x, y) ?? 0;
                HashSet<int> hidden = new HashSet<int>();
                for (int j = Math.Max(0, y - 1); j <= Math.Min(h - 1, y + 1); j++)
                    for (int i = Math.Max(0, x - 1); i <= Math.Min(w - 1, x + 1); i++) {
                        if (flags.Contains(j * w + i)) n--;
                        else if (get_cell_state(i, j) == CellState.Hidden) hidden.Add(j * w + i);
                    }
                if (hidden.Count == 0) continue;
                groups.Add(hidden);
                counts.Add(n);
            }
            for (int a = 0; a < groups.Count; a++) if (apply(groups[a], counts[a])) more = true;
            if (more) continue;
            // Um grupo contido em outro revela o que sobra do maior.
            for (int a = 0; a < groups.Count; a++) for (int b = 0; b < groups.Count; b++) {
                if (groups[a].Count >= groups[b].Count) continue;
                bool subset = true;
                foreach (int cell in groups[a]) if (!groups[b].Contains(cell)) { subset = false; break; }
                if (!subset) continue;
                HashSet<int> rest = new HashSet<int>();
                foreach (int cell in groups[b]) if (!groups[a].Contains(cell)) rest.Add(cell);
                if (apply(rest, counts[b] - counts[a])) more = true;
            }
        }`,
    `    static int w, h;
    static readonly HashSet<int> flags = new HashSet<int>();

    static bool apply(HashSet<int> cells, int n) {
        if (n != 0 && n != cells.Count) return false;
        bool changed = false;
        foreach (int cell in cells) {
            int x = cell % w, y = cell / w;
            if (!playing() || get_cell_state(x, y) != CellState.Hidden) continue;
            if (n == 0) reveal_tile(x, y);
            else { flags.Add(cell); flag_tile(x, y); }
            changed = true;
        }
        return changed;
    }`,
  ),
  sokoban: program(
    `        int[] board = get_board_size();
        w = board[0];
        int h = board[1];
        walls = new bool[w * h];
        goals = new bool[w * h];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) walls[y * w + x] = get_board_cell(x, y) == BoardCell.Wall;
        foreach (int[] goal in get_goals()) {
            int cell = goal[1] * w + goal[0];
            goals[cell] = true;
            goalCells.Add(cell);
        }
        int[][] boxes = get_blocks();
        int[] blocks = new int[boxes.Length];
        for (int i = 0; i < boxes.Length; i++) blocks[i] = boxes[i][1] * w + boxes[i][0];
        Sort(blocks);
        int[] keeper = get_keeper_position();
        PriorityQueue<State, int> queue = new PriorityQueue<State, int>();
        HashSet<string> seen = new HashSet<string>();
        State start = new State(keeper[1] * w + keeper[0], blocks, null, -1);
        queue.Enqueue(start, start.remaining());
        seen.Add(start.key());
        while (queue.Count > 0) {
            State state = queue.Dequeue();
            if (state.solved()) {
                Stack<int> moves = new Stack<int>();
                while (state.previous != null) { moves.Push(state.step); state = state.previous; }
                while (moves.Count > 0) move(DIRS[moves.Pop()]);
                break;
            }
            for (int d = 0; d < 4; d++) {
                State next = state.walk(d);
                if (next != null && seen.Add(next.key())) queue.Enqueue(next, next.remaining());
            }
        }`,
    `    static readonly Direction[] DIRS = new Direction[]{North, South, West, East};
    public static int w;
    public static bool[] walls, goals;
    public static readonly List<int> goalCells = new List<int>();
    public static void Sort(int[] items) {
        for (int i = 1; i < items.Length; i++) for (int j = i; j > 0 && items[j] < items[j-1]; j--) {
            int temp = items[j]; items[j] = items[j-1]; items[j-1] = temp;
        }
    }`,
  ).concat(`
class State {
    public readonly int keeper;
    public readonly int[] blocks;
    public readonly State previous;
    public readonly int step;

    public State(int keeper, int[] blocks, State previous, int step) {
        this.keeper = keeper;
        this.blocks = blocks;
        this.previous = previous;
        this.step = step;
    }

    public string key() {
        string value = "" + keeper;
        foreach (int block in blocks) value += ":" + block;
        return value;
    }

    public bool solved() {
        foreach (int block in blocks) if (!Program.goals[block]) return false;
        return true;
    }

    public int remaining() {
        int total = 0;
        foreach (int block in blocks) {
            int best = 100;
            foreach (int target in Program.goalCells) {
                int n = Math.Abs(target / Program.w - block / Program.w) + Math.Abs(target % Program.w - block % Program.w);
                if (n < best) best = n;
            }
            total += best;
        }
        return total;
    }

    int find(int cell) {
        for (int i = 0; i < blocks.Length; i++) if (blocks[i] == cell) return i;
        return -1;
    }

    /** Estado depois de um passo, ou null quando parede, bloco ou canto morto impede. */
    public State walk(int d) {
        int delta = d == 0 ? -Program.w : d == 1 ? Program.w : d == 2 ? -1 : 1;
        int next = keeper + delta;
        if (Program.walls[next]) return null;
        int pushed = find(next);
        if (pushed < 0) return new State(next, blocks, this, d);
        int target = next + delta;
        bool[] walls = Program.walls;
        if (walls[target] || find(target) >= 0) return null;
        if (!Program.goals[target] && (walls[target - 1] || walls[target + 1]) && (walls[target - Program.w] || walls[target + Program.w])) return null;
        int[] moved = new int[blocks.Length];
        for (int i = 0; i < moved.Length; i++) moved[i] = blocks[i];
        moved[pushed] = target;
        Program.Sort(moved);
        return new State(next, moved, this, d);
    }

}
`),
  tetromino: program(`        int[] board = get_board_size();
        int w = board[0], h = board[1];
        Dictionary<string, int[][]> shapes = new Dictionary<string, int[][]>();
        while (playing() && get_lines_cleared() == 0) {
            int[][] grid = get_board();
            Piece piece = get_current_piece();
            int[] count = new int[h];
            int[] heights = new int[w];
            for (int y = 0; y < h; y++) foreach (int cell in grid[y]) count[y] += cell;
            for (int x = 0; x < w; x++) while (heights[x] < h && grid[heights[x]][x] == 0) heights[x]++;
            int best = int.MaxValue, rotation = 0, column = 0;
            for (int r = 0; r < 4; r++) {
                string key = "" + piece + ":" + r;
                if (!shapes.ContainsKey(key)) shapes[key] = get_piece_shape(piece, r);
                int[][] shape = shapes[key];
                int left = w, right = 0;
                foreach (int[] cell in shape) {
                    left = Math.Min(left, cell[0]);
                    right = Math.Max(right, cell[0]);
                }
                for (int x = -left; x < w - right; x++) {
                    int y = h, cost = 0;
                    foreach (int[] cell in shape) y = Math.Min(y, heights[x + cell[0]] - 1 - cell[1]);
                    if (y < 0) continue;
                    int[] filled = new int[4];
                    foreach (int[] cell in shape) {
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
