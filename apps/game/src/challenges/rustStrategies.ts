import { rustSource } from '@dungeon/scripting';

const playing = `fn playing() -> bool { get_challenge_state() == ChallengeState::Active }`;
const program = (main: string, members = '') =>
  rustSource(main, members ? `${playing}\n\n${members}` : playing);

/** Resoluções próprias em Rust para os 9 minijogos; passam só pela API pública do desafio. */
export const RUST_CHALLENGE_REFERENCES: Readonly<Record<string, string>> = {
  snake: program(`    let board = get_board_size();
    let w = board[0];
    let h = board[1];
    while playing() {
        let head = get_snake_head();
        let x = head[0];
        let y = head[1];
        let mut next = South;
        if y == 0 {
            if x < w - 1 { next = East; }
        } else if x == 0 {
            next = North;
        } else if y == h - 1 {
            next = West;
        } else if y % 2 == 0 {
            if x < w - 1 { next = East; }
        } else if x > 1 {
            next = West;
        }
        move(next);
    }`),
  mirrors: program(`    let mirrors = get_mirrors();
    let total = 1 << (mirrors.len() as i32);
    let mut mask = 1;
    while playing() && mask < total {
        let mut bit = 0;
        while (mask & (1 << bit)) == 0 { bit += 1; }
        rotate_mirror(mirrors[bit as usize]);
        mask += 1;
    }`),
  life: program(`    let cells = vec![(4, 4), (5, 4), (4, 5), (5, 5)];
    for (x, y) in cells {
        set_cell(x, y, true);
    }
    while playing() {
        advance_generation();
    }`),
  chess: program(`    for option in get_legal_moves() {
        play_chess_move(option[0], option[1]);
        if get_challenge_state() == ChallengeState::Victory { break; }
        restart_challenge();
    }`),
  sudoku: program(
    `    let mut s = Sudoku::new(get_puzzle_size());
    for y in 0..s.n {
        for x in 0..s.n {
            let v = get_puzzle_cell(x, y);
            if v == 0 {
                s.holes.push((x, y));
            } else {
                s.toggle(x, y, v);
            }
        }
    }
    if s.fill(0) {
        for (x, y) in &s.holes {
            set_puzzle_cell(*x, *y, s.grid[*y as usize][*x as usize]);
        }
    }`,
    `struct Sudoku {
    n: i32,
    side: i32,
    grid: Vec<Vec<i32>>,
    rows: Vec<i32>,
    columns: Vec<i32>,
    boxes: Vec<i32>,
    holes: Vec<(i32, i32)>,
}

impl Sudoku {
    fn new(size: i32) -> Sudoku {
        let mut side = 1;
        while side * side < size { side += 1; }
        let mut grid: Vec<Vec<i32>> = Vec::new();
        for _ in 0..size {
            grid.push(vec![0; size as usize]);
        }
        Sudoku {
            n: size,
            side,
            grid,
            rows: vec![0; size as usize],
            columns: vec![0; size as usize],
            boxes: vec![0; size as usize],
            holes: Vec::new(),
        }
    }
    fn toggle(&mut self, x: i32, y: i32, v: i32) {
        let bit = 1 << v;
        let b = (y / self.side) * self.side + (x / self.side);
        self.rows[y as usize] ^= bit;
        self.columns[x as usize] ^= bit;
        self.boxes[b as usize] ^= bit;
        self.grid[y as usize][x as usize] = v;
    }
    fn fill(&mut self, i: usize) -> bool {
        if i == self.holes.len() { return true; }
        let (x, y) = self.holes[i];
        let b = (y / self.side) * self.side + (x / self.side);
        let used = self.rows[y as usize] | self.columns[x as usize] | self.boxes[b as usize];
        for v in 1..=self.n {
            if (used & (1 << v)) != 0 { continue; }
            self.toggle(x, y, v);
            if self.fill(i + 1) { return true; }
            self.toggle(x, y, v);
        }
        false
    }
}`,
  ),
  towers: program(
    `    let route = get_path();
    let board = get_board_size();
    let w = board[0];
    let h = board[1];
    let mut blocked = vec![false; (w * h) as usize];
    let mut hits = vec![0; (w * h) as usize];
    for c in &route {
        blocked[(c[1] * w + c[0]) as usize] = true;
    }
    for c in &route {
        let y0 = (c[1] - 2).max(0);
        let y1 = (c[1] + 2).min(h - 1);
        let x0 = (c[0] - 2).max(0);
        let x1 = (c[0] + 2).min(w - 1);
        for y in y0..=y1 {
            for x in x0..=x1 {
                hits[(y * w + x) as usize] += 1;
            }
        }
    }
    let mut plans: Vec<Plan> = Vec::new();
    let mut y = h - 1;
    while y >= 0 {
        let mut x = w - 1;
        while x >= 0 {
            let c = (y * w + x) as usize;
            if !blocked[c] && hits[c] > 0 {
                plans.push(Plan { x, y, score: hits[c] * 10000 + y * 100 + x });
            }
            x -= 1;
        }
        y -= 1;
    }
    // Ordena por maior pontuação mantendo estabilidade.
    let mut i: usize = 1;
    while i < plans.len() {
        let mut j: usize = i;
        while j > 0 && plans[j].score > plans[j - 1].score {
            plans.swap(j, j - 1);
            j -= 1;
        }
        i += 1;
    }
    let mut builder = Builder { plans, price: get_tower_cost(Tower::Physical), next: 0 };
    builder.spend();
    start_siege();
    while playing() {
        builder.spend();
        wait(12);
    }`,
    `struct Plan {
    x: i32,
    y: i32,
    score: i32,
}

struct Builder {
    plans: Vec<Plan>,
    price: i32,
    next: usize,
}

impl Builder {
    fn spend(&mut self) {
        while self.next < self.plans.len() && playing() && get_siege_gold() >= self.price {
            build_tower(Tower::Physical, self.plans[self.next].x, self.plans[self.next].y);
            self.next += 1;
        }
    }
}`,
  ),
  runes: program(
    `    let board = get_board_size();
    let mut f = Field { w: board[0], h: board[1], flags: HashSet::new() };
    reveal_tile(f.w / 2, f.h / 2);
    let mut more = true;
    while more && playing() && get_challenge_score().unwrap_or(0) < 12 {
        more = false;
        let mut groups: Vec<Vec<i32>> = Vec::new();
        let mut counts: Vec<i32> = Vec::new();
        for y in 0..f.h {
            for x in 0..f.w {
                if !playing() || get_cell_state(x, y) != CellState::Revealed { continue; }
                let mut n = get_adjacent_count(x, y).unwrap_or(0);
                let mut hidden: Vec<i32> = Vec::new();
                for j in (y - 1).max(0)..=(y + 1).min(f.h - 1) {
                    for i in (x - 1).max(0)..=(x + 1).min(f.w - 1) {
                        let cell = j * f.w + i;
                        if f.flags.contains(&cell) {
                            n -= 1;
                        } else if get_cell_state(i, j) == CellState::Hidden {
                            hidden.push(cell);
                        }
                    }
                }
                if !hidden.is_empty() {
                    groups.push(hidden);
                    counts.push(n);
                }
            }
        }
        for a in 0..groups.len() {
            if f.apply(&groups[a], counts[a]) { more = true; }
        }
        if more { continue; }
        for a in 0..groups.len() {
            for b in 0..groups.len() {
                if groups[a].len() >= groups[b].len() || !subset(&groups[a], &groups[b]) { continue; }
                let mut rest: Vec<i32> = Vec::new();
                for c in &groups[b] {
                    if !groups[a].contains(c) { rest.push(*c); }
                }
                if f.apply(&rest, counts[b] - counts[a]) { more = true; }
            }
        }
    }`,
    `fn subset(a: &Vec<i32>, b: &Vec<i32>) -> bool {
    for c in a {
        if !b.contains(c) { return false; }
    }
    true
}

struct Field {
    w: i32,
    h: i32,
    flags: HashSet<i32>,
}

impl Field {
    fn apply(&mut self, cells: &Vec<i32>, n: i32) -> bool {
        if n != 0 && n != (cells.len() as i32) { return false; }
        let mut changed = false;
        for c in cells {
            let x = *c % self.w;
            let y = *c / self.w;
            if !playing() || get_cell_state(x, y) != CellState::Hidden { continue; }
            if n == 0 {
                reveal_tile(x, y);
            } else {
                self.flags.insert(*c);
                flag_tile(x, y);
            }
            changed = true;
        }
        changed
    }
}`,
  ),
  sokoban: program(
    `    let board = get_board_size();
    let mut s = Solver::new(board[0], board[1]);
    let mut blocks: Vec<i32> = Vec::new();
    for b in get_blocks() {
        blocks.push(b[1] * s.w + b[0]);
    }
    blocks.sort();
    let keeper = get_keeper_position();
    s.add(keeper[1] * s.w + keeper[0], blocks, -1, -1);
    while !s.heap.is_empty() {
        let at = s.pop();
        if s.solved(at) {
            let mut moves: Vec<i32> = Vec::new();
            let mut k = at;
            while s.states[k as usize].previous >= 0 {
                moves.push(s.states[k as usize].step);
                k = s.states[k as usize].previous;
            }
            moves.reverse();
            let dirs = [North, South, West, East];
            for d in moves { move(dirs[d as usize]); }
            break;
        }
        for d in 0..4 { s.walk(at, d); }
    }`,
    `struct State {
    keeper: i32,
    previous: i32,
    step: i32,
    cost: i32,
    order: i32,
    blocks: Vec<i32>,
}

struct Solver {
    w: i32,
    h: i32,
    walls: Vec<bool>,
    goals: Vec<bool>,
    goal_cells: Vec<i32>,
    heap: Vec<i32>,
    states: Vec<State>,
    seen: HashSet<Vec<i32>>,
}

impl Solver {
    fn new(w: i32, h: i32) -> Solver {
        let mut walls = vec![false; (w * h) as usize];
        let mut goals = vec![false; (w * h) as usize];
        let mut goal_cells: Vec<i32> = Vec::new();
        for y in 0..h {
            for x in 0..w {
                walls[(y * w + x) as usize] = get_board_cell(x, y) == BoardCell::Wall;
            }
        }
        for g in get_goals() {
            let idx = g[1] * w + g[0];
            goals[idx as usize] = true;
            goal_cells.push(idx);
        }
        Solver { w, h, walls, goals, goal_cells, heap: Vec::new(), states: Vec::new(), seen: HashSet::new() }
    }
    fn remaining(&self, blocks: &Vec<i32>) -> i32 {
        let mut total = 0;
        for b in blocks {
            let mut best = 100;
            for t in &self.goal_cells {
                let d = (*t / self.w - *b / self.w).abs() + (*t % self.w - *b % self.w).abs();
                if d < best { best = d; }
            }
            total += best;
        }
        total
    }
    fn add(&mut self, keeper: i32, blocks: Vec<i32>, previous: i32, step: i32) {
        let mut key = blocks.clone();
        key.push(keeper);
        if !self.seen.insert(key) { return; }
        let order = self.states.len() as i32;
        let cost = self.remaining(&blocks);
        self.states.push(State { keeper, previous, step, cost, order, blocks });
        self.push_heap(order);
    }
    fn less(&self, a: i32, b: i32) -> bool {
        let sa = &self.states[a as usize];
        let sb = &self.states[b as usize];
        sa.cost < sb.cost || (sa.cost == sb.cost && sa.order < sb.order)
    }
    fn push_heap(&mut self, s: i32) {
        self.heap.push(s);
        let mut i = self.heap.len() - 1;
        while i > 0 {
            let p = (i - 1) / 2;
            if !self.less(self.heap[i], self.heap[p]) { break; }
            self.heap.swap(i, p);
            i = p;
        }
    }
    fn pop(&mut self) -> i32 {
        let top = self.heap[0];
        let last = self.heap.pop().unwrap();
        if !self.heap.is_empty() {
            self.heap[0] = last;
            let mut i: usize = 0;
            loop {
                let l = 2 * i + 1;
                let r = 2 * i + 2;
                let mut m = i;
                if l < self.heap.len() && self.less(self.heap[l], self.heap[m]) { m = l; }
                if r < self.heap.len() && self.less(self.heap[r], self.heap[m]) { m = r; }
                if m == i { break; }
                self.heap.swap(i, m);
                i = m;
            }
        }
        top
    }
    fn solved(&self, s: i32) -> bool {
        for b in &self.states[s as usize].blocks {
            if !self.goals[*b as usize] { return false; }
        }
        true
    }
    fn walk(&mut self, s: i32, d: i32) {
        let delta = if d == 0 { -self.w } else if d == 1 { self.w } else if d == 2 { -1 } else { 1 };
        let next = self.states[s as usize].keeper + delta;
        let target = next + delta;
        if self.walls[next as usize] { return; }
        let mut moved = self.states[s as usize].blocks.clone();
        let mut found: i32 = -1;
        for i in 0..moved.len() {
            if moved[i] == next {
                found = i as i32;
                break;
            }
        }
        if found >= 0 {
            if self.walls[target as usize] || moved.contains(&target) { return; }
            if !self.goals[target as usize]
                && (self.walls[(target - 1) as usize] || self.walls[(target + 1) as usize])
                && (self.walls[(target - self.w) as usize] || self.walls[(target + self.w) as usize])
            {
                return;
            }
            moved[found as usize] = target;
            moved.sort();
        }
        self.add(next, moved, s, d);
    }
}`,
  ),
  tetromino: program(`    let board = get_board_size();
    let w = board[0];
    let h = board[1];
    let mut shapes: HashMap<i32, Vec<Vec<i32>>> = HashMap::new();
    while playing() && get_lines_cleared() == 0 {
        let grid = get_board();
        let piece = get_current_piece();
        let mut count = vec![0; h as usize];
        let mut heights = vec![0; w as usize];
        for y in 0..h {
            for cell in &grid[y as usize] {
                count[y as usize] += *cell;
            }
        }
        for x in 0..w {
            while heights[x as usize] < h && grid[heights[x as usize] as usize][x as usize] == 0 {
                heights[x as usize] += 1;
            }
        }
        let mut best = i32::MAX;
        let mut rotation = 0;
        let mut column = 0;
        for r in 0..4 {
            let key = (piece as i32) * 4 + r;
            if !shapes.contains_key(&key) {
                shapes.insert(key, get_piece_shape(piece, r));
            }
            let shape = shapes.get(&key).unwrap().clone();
            let mut left = w;
            let mut right = 0;
            for c in &shape {
                if c[0] < left { left = c[0]; }
                if c[0] > right { right = c[0]; }
            }
            let mut x = -left;
            while x < w - right {
                let mut y = h;
                let mut cost = 0;
                let mut filled = [0; 4];
                for c in &shape {
                    let cand = heights[(x + c[0]) as usize] - 1 - c[1];
                    if cand < y { y = cand; }
                }
                if y >= 0 {
                    for c in &shape {
                        cost += heights[(x + c[0]) as usize] - 1 - y - c[1];
                        filled[c[1] as usize] += 1;
                        if filled[c[1] as usize] + count[(y + c[1]) as usize] == w {
                            cost -= 22;
                        }
                    }
                    if cost < best {
                        best = cost;
                        rotation = r;
                        column = x;
                    }
                }
                x += 1;
            }
        }
        let mut r = 0;
        while r < rotation && get_current_piece() == piece {
            rotate_piece();
            r += 1;
        }
        if !playing() || get_current_piece() != piece { continue; }
        let mut x = get_piece_position()[0];
        while x < column && move_piece(East) { x += 1; }
        while x > column && move_piece(West) { x -= 1; }
        if playing() && get_current_piece() == piece { drop_piece(); }
    }`),
};
