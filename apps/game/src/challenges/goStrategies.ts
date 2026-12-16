import { goSource } from '@dungeon/scripting';

const playing = `func playing() bool {
	return get_challenge_state() == ChallengeState.Active
}`;
const program = (main: string, members = '') =>
  goSource(main, members ? `${playing}\n\n${members}` : playing);

/** Resoluções próprias em Go para os minijogos; todas passam só pela API pública do desafio. */
export const GO_CHALLENGE_REFERENCES: Readonly<Record<string, string>> = {
  snake: program(`	board := get_board_size()
	w, h := board[0], board[1]
	// Ciclo hamiltoniano: sobe pela coluna 0 e desce em zigue-zague pelas demais.
	for playing() {
		head := get_snake_head()
		x, y := head[0], head[1]
		next := South
		switch {
		case y == 0:
			if x < w-1 {
				next = East
			}
		case x == 0:
			next = North
		case y == h-1:
			next = West
		case y%2 == 0:
			if x < w-1 {
				next = East
			}
		case x > 1:
			next = West
		}
		move(next)
	}`),
  mirrors: program(`	mirrors := get_mirrors()
	// Código de Gray: cada combinação muda um só espelho.
	for mask := 1; playing() && mask < 1<<len(mirrors); mask++ {
		bit := 0
		for mask&(1<<bit) == 0 {
			bit++
		}
		rotate_mirror(mirrors[bit])
	}`),
  life: program(`	for _, c := range [][2]int{{4, 4}, {5, 4}, {4, 5}, {5, 5}} {
		set_cell(c[0], c[1], true)
	}
	for playing() {
		advance_generation()
	}`),
  chess: program(`	for _, option := range get_legal_moves() {
		play_chess_move(option[0], option[1])
		if get_challenge_state() == ChallengeState.Victory {
			break
		}
		restart_challenge()
	}`),
  sudoku: program(
    `	n = get_puzzle_size()
	for side*side < n {
		side++
	}
	grid = make([][]int, n)
	for y := range n {
		grid[y] = make([]int, n)
	}
	rows, columns, boxes = make([]int, n), make([]int, n), make([]int, n)
	for y := range n {
		for x := range n {
			if v := get_puzzle_cell(x, y); v == 0 {
				holes = append(holes, [2]int{x, y})
			} else {
				toggle(x, y, v)
			}
		}
	}
	if fill(0) {
		for _, hole := range holes {
			set_puzzle_cell(hole[0], hole[1], grid[hole[1]][hole[0]])
		}
	}`,
    `var n, side = 0, 1
var grid [][]int
var rows, columns, boxes []int
var holes [][2]int

// Cada linha, coluna e caixa guarda seus números nos bits de um int.
func toggle(x, y, v int) {
	bit := 1 << v
	rows[y] ^= bit
	columns[x] ^= bit
	boxes[y/side*side+x/side] ^= bit
	grid[y][x] = v
}

func fill(i int) bool {
	if i == len(holes) {
		return true
	}
	x, y := holes[i][0], holes[i][1]
	used := rows[y] | columns[x] | boxes[y/side*side+x/side]
	for v := 1; v <= n; v++ {
		if used&(1<<v) != 0 {
			continue
		}
		toggle(x, y, v)
		if fill(i + 1) {
			return true
		}
		toggle(x, y, v)
	}
	return false
}`,
  ),
  towers: program(
    `	route := get_path()
	board := get_board_size()
	w, h := board[0], board[1]
	blocked, hits := make([]bool, w*h), make([]int, w*h)
	for _, p := range route {
		blocked[p[1]*w+p[0]] = true
	}
	// Cada casa do caminho soma um no quadrado 5×5 ao redor: mesma contagem, sem varrer o tabuleiro inteiro por casa.
	for _, p := range route {
		for y := max(0, p[1]-2); y <= min(h-1, p[1]+2); y++ {
			for x := max(0, p[0]-2); x <= min(w-1, p[0]+2); x++ {
				hits[y*w+x]++
			}
		}
	}
	for y := h - 1; y >= 0; y-- {
		for x := w - 1; x >= 0; x-- {
			if c := y*w + x; !blocked[c] && hits[c] > 0 {
				plans = append(plans, plan{x, y, hits[c]*10000 + y*100 + x})
			}
		}
	}
	sort.SliceStable(plans, func(i, j int) bool { return plans[i].score > plans[j].score })
	price = get_tower_cost(Tower.Physical)
	spend()
	start_siege()
	for playing() {
		spend()
		wait(12)
	}`,
    `type plan struct{ x, y, score int }

var plans []plan
var price int

func spend() {
	for len(plans) > 0 && playing() && get_siege_gold() >= price {
		build_tower(Tower.Physical, plans[0].x, plans[0].y)
		plans = plans[1:]
	}
}`,
  ),
  runes: program(
    `	board := get_board_size()
	w, h = board[0], board[1]
	reveal_tile(w/2, h/2)
	for more := true; more && playing() && score() < 12; {
		more = false
		var groups []map[int]bool
		var counts []int
		for y := range h {
			for x := range w {
				if !playing() || get_cell_state(x, y) != CellState.Revealed {
					continue
				}
				n, _ := get_adjacent_count(x, y)
				hidden := map[int]bool{}
				for j := max(0, y-1); j <= min(h-1, y+1); j++ {
					for i := max(0, x-1); i <= min(w-1, x+1); i++ {
						if flags[j*w+i] {
							n--
						} else if get_cell_state(i, j) == CellState.Hidden {
							hidden[j*w+i] = true
						}
					}
				}
				if len(hidden) > 0 {
					groups = append(groups, hidden)
					counts = append(counts, n)
				}
			}
		}
		for a := range groups {
			if apply(groups[a], counts[a]) {
				more = true
			}
		}
		if more {
			continue
		}
		// Um grupo contido em outro revela o que sobra do maior.
		for a := range groups {
			for b := range groups {
				if len(groups[a]) >= len(groups[b]) || !subset(groups[a], groups[b]) {
					continue
				}
				rest := map[int]bool{}
				for c := range groups[b] {
					if !groups[a][c] {
						rest[c] = true
					}
				}
				if apply(rest, counts[b]-counts[a]) {
					more = true
				}
			}
		}
	}`,
    `var w, h int
var flags = map[int]bool{}

func score() int {
	s, _ := get_challenge_score()
	return s
}

func subset(a, b map[int]bool) bool {
	for c := range a {
		if !b[c] {
			return false
		}
	}
	return true
}

func apply(cells map[int]bool, n int) bool {
	if n != 0 && n != len(cells) {
		return false
	}
	changed := false
	for c := range cells {
		x, y := c%w, c/w
		if !playing() || get_cell_state(x, y) != CellState.Hidden {
			continue
		}
		if n == 0 {
			reveal_tile(x, y)
		} else {
			flags[c] = true
			flag_tile(x, y)
		}
		changed = true
	}
	return changed
}`,
  ),
  sokoban: program(
    `	board := get_board_size()
	w = board[0]
	h := board[1]
	walls, goals = make([]bool, w*h), make([]bool, w*h)
	for y := range h {
		for x := range w {
			walls[y*w+x] = get_board_cell(x, y) == BoardCell.Wall
		}
	}
	for _, g := range get_goals() {
		goals[g[1]*w+g[0]] = true
		goalCells = append(goalCells, g[1]*w+g[0])
	}
	var blocks []int
	for _, b := range get_blocks() {
		blocks = append(blocks, b[1]*w+b[0])
	}
	sort.Ints(blocks)
	keeper := get_keeper_position()
	start := newState(keeper[1]*w+keeper[0], blocks, nil, -1)
	push(start)
	seen := map[string]bool{start.key: true}
	for len(heap) > 0 {
		s := pop()
		if s.solved() {
			var moves []int
			for ; s.previous != nil; s = s.previous {
				moves = append(moves, s.step)
			}
			for i := len(moves) - 1; i >= 0; i-- {
				move(DIRS[moves[i]])
			}
			break
		}
		for d := range 4 {
			if next := s.walk(d); next != nil && !seen[next.key] {
				seen[next.key] = true
				push(next)
			}
		}
	}`,
    `var DIRS = []Direction{North, South, West, East}
var w int
var walls, goals []bool
var goalCells []int

type state struct {
	keeper   int
	blocks   []int
	previous *state
	step     int
	cost     int
	order    int
	key      string
}

var heap []*state
var created int

func newState(keeper int, blocks []int, previous *state, step int) *state {
	created++
	s := &state{keeper: keeper, blocks: blocks, previous: previous, step: step, order: created}
	s.cost = s.remaining()
	var b strings.Builder
	b.WriteString(strconv.Itoa(keeper))
	for _, block := range blocks {
		b.WriteString(":" + strconv.Itoa(block))
	}
	s.key = b.String()
	return s
}

func less(a, b *state) bool {
	return a.cost < b.cost || a.cost == b.cost && a.order < b.order
}

// Heap binário: o estado mais perto das metas sai primeiro; empate pela ordem de criação.
func push(s *state) {
	heap = append(heap, s)
	for i := len(heap) - 1; i > 0; {
		p := (i - 1) / 2
		if !less(heap[i], heap[p]) {
			break
		}
		heap[i], heap[p] = heap[p], heap[i]
		i = p
	}
}

func pop() *state {
	top := heap[0]
	last := len(heap) - 1
	heap[0] = heap[last]
	heap = heap[:last]
	for i := 0; ; {
		l, r, m := 2*i+1, 2*i+2, i
		if l < len(heap) && less(heap[l], heap[m]) {
			m = l
		}
		if r < len(heap) && less(heap[r], heap[m]) {
			m = r
		}
		if m == i {
			break
		}
		heap[i], heap[m] = heap[m], heap[i]
		i = m
	}
	return top
}

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}

func (s *state) solved() bool {
	for _, block := range s.blocks {
		if !goals[block] {
			return false
		}
	}
	return true
}

func (s *state) remaining() int {
	total := 0
	for _, block := range s.blocks {
		best := 100
		for _, t := range goalCells {
			best = min(best, abs(t/w-block/w)+abs(t%w-block%w))
		}
		total += best
	}
	return total
}

// Estado depois de um passo, ou nil quando parede, bloco ou canto morto impede.
func (s *state) walk(d int) *state {
	delta := []int{-w, w, -1, 1}[d]
	next := s.keeper + delta
	if walls[next] {
		return nil
	}
	pushed := slices.Index(s.blocks, next)
	if pushed < 0 {
		return newState(next, s.blocks, s, d)
	}
	target := next + delta
	if walls[target] || slices.Contains(s.blocks, target) {
		return nil
	}
	if !goals[target] && (walls[target-1] || walls[target+1]) && (walls[target-w] || walls[target+w]) {
		return nil
	}
	moved := append([]int(nil), s.blocks...)
	moved[pushed] = target
	sort.Ints(moved)
	return newState(next, moved, s, d)
}`,
  ),
  tetromino: program(`	board := get_board_size()
	w, h := board[0], board[1]
	shapes := map[string][][]int{}
	for playing() && get_lines_cleared() == 0 {
		grid := get_board()
		piece := get_current_piece()
		count, heights := make([]int, h), make([]int, w)
		for y := range h {
			for _, c := range grid[y] {
				count[y] += c
			}
		}
		for x := range w {
			for heights[x] < h && grid[heights[x]][x] == 0 {
				heights[x]++
			}
		}
		best, rotation, column := math.MaxInt, 0, 0
		for r := range 4 {
			key := fmt.Sprint(piece, ":", r)
			if _, ok := shapes[key]; !ok {
				shapes[key] = get_piece_shape(piece, r)
			}
			shape := shapes[key]
			left, right := w, 0
			for _, c := range shape {
				left, right = min(left, c[0]), max(right, c[0])
			}
			for x := -left; x < w-right; x++ {
				y, cost := h, 0
				for _, c := range shape {
					y = min(y, heights[x+c[0]]-1-c[1])
				}
				if y < 0 {
					continue
				}
				filled := make([]int, 4)
				for _, c := range shape {
					cost += heights[x+c[0]] - 1 - y - c[1]
					filled[c[1]]++
					// Linha completa vale mais que qualquer buraco de uma peça.
					if filled[c[1]]+count[y+c[1]] == w {
						cost -= 22
					}
				}
				if cost < best {
					best, rotation, column = cost, r, x
				}
			}
		}
		for r := 0; r < rotation && get_current_piece() == piece; r++ {
			rotate_piece()
		}
		if !playing() || get_current_piece() != piece {
			continue
		}
		x := get_piece_position()[0]
		for x < column && move_piece(East) {
			x++
		}
		for x > column && move_piece(West) {
			x--
		}
		if playing() && get_current_piece() == piece {
			drop_piece()
		}
	}`),
};
