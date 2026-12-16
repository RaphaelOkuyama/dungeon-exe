import { CONFIG } from '@dungeon/engine';

const MINOTAUR = CONFIG.dungeon.minotaur;

/** Exploração do Abismo por DFS e BFS com memória de rotas, abrigo e solução de mecanismos (porte do planejador C#). */
export const GO_ABYSS_PLANNER = `const (
	REC   = ${MINOTAUR.recover + 5}
	WIND  = ${MINOTAUR.windup}
	REACT = 80
	LIMIT = 4000
)

var DIRS = []Direction{North, East, South, West}
var DX = []int{0, 1, 0, -1}
var DY = []int{1, 0, -1, 0}
var STEP = []int{1, 100, -1, -100}
var SPELLS = []Skill{Skill.Shock, Skill.ArcaneSlash, Skill.FireBurst, Skill.FrostStrike}
var POTIONS = []Item{Item.GreaterHealthPotion, Item.MinorHealthPotion}

type explorer struct {
	objectIds                             []int
	seen, walls, held, gone, lava, known  map[int]bool
	kinds                                 map[int]Object
	places                                map[int][]int
	at, trapAt                            map[int][]int
	finished, crossLava                   bool
	turns, plateMask, mirrorMask, runeTries, lost, hit int
	lastSeen                              []int
	trapWindow, healAt                    int
}

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}

func key(p []int) int { return p[0]*100 + p[1] }

func step(p []int, d int) []int { return []int{p[0] + DX[d], p[1] + DY[d]} }

func distance(a, b []int) int { return abs(a[0]-b[0]) + abs(a[1]-b[1]) }

func flag(info map[string]any, name string) bool {
	v, _ := info[name].(bool)
	return v
}

func number(info map[string]any, name string) int {
	v, _ := info[name].(int)
	return v
}

func newExplorer() *explorer {
	e := &explorer{
		seen: map[int]bool{}, walls: map[int]bool{}, held: map[int]bool{}, gone: map[int]bool{},
		lava: map[int]bool{}, known: map[int]bool{}, kinds: map[int]Object{}, places: map[int][]int{},
		at: map[int][]int{}, trapAt: map[int][]int{}, trapWindow: 60, healAt: 50,
	}
	start := get_position()
	e.seen[key(start)] = true
	e.known[key(start)] = true
	for _, rule := range get_abyss_modifiers() {
		if rule == "Armadilhas afiadas" || rule == "Pressão crescente" {
			e.trapWindow = 120
		}
		if rule == "Veneno persistente" || rule == "Chão incandescente" || rule == "Pressão crescente" {
			e.healAt = 65
		}
	}
	e.refresh()
	return e
}

func (e *explorer) refresh() {
	for _, id := range get_objects() {
		if _, ok := e.kinds[id]; ok {
			continue
		}
		p := get_object_position(id)
		kind, ok := get_object_type(id)
		if !ok {
			continue
		}
		e.kinds[id] = kind
		e.objectIds = append(e.objectIds, id)
		if p == nil {
			continue
		}
		e.places[id] = p
		e.at[key(p)] = append(e.at[key(p)], id)
		if kind != Object.Trap {
			continue
		}
		for _, cell := range get_trap_cells(id) {
			e.trapAt[key(cell)] = append(e.trapAt[key(cell)], id)
		}
	}
}

func (e *explorer) find(cell int, kind Object) int {
	for _, id := range e.at[cell] {
		if e.kinds[id] == kind && !e.gone[id] {
			return id
		}
	}
	return -1
}

func (e *explorer) risky(cell int) bool {
	for _, trap := range e.trapAt[cell] {
		if e.gone[trap] {
			continue
		}
		status, ok := get_trap_state(trap)
		if !ok {
			continue
		}
		if status != TrapState.Idle {
			return true
		}
		if next, ok := get_trap_next_activation(trap); ok && next-get_tick() < e.trapWindow {
			return true
		}
	}
	return false
}

func (e *explorer) remember(p []int) {
	e.known[key(p)] = true
	e.seen[key(p)] = true
}

func (e *explorer) chase(target []int) bool {
	here := get_position()
	for d := range 4 {
		if distance(step(here, d), target) < distance(here, target) && can_move(DIRS[d]) {
			move(DIRS[d])
			e.remember(get_position())
			return true
		}
	}
	return false
}

// Foge na direção oposta ao golpe; se a esquiva parar em área marcada, completa com um passo lateral.
func (e *explorer) escape() bool {
	here := get_position()
	enemy := get_enemy_position(1)
	if enemy == nil {
		return false
	}
	away := -1
	for d := range 4 {
		if enemy[0]+DX[d] == here[0] && enemy[1]+DY[d] == here[1] {
			away = d
		}
	}
	if away < 0 {
		return false
	}
	area := get_attack_cells(1)
	for _, d := range []int{away, (away + 1) % 4, (away + 3) % 4} {
		if !can_move(DIRS[d]) {
			continue
		}
		if !dodge(DIRS[d]) {
			return false
		}
		e.remember(step(here, d))
		p := get_position()
		e.remember(p)
		for _, cell := range area {
			if cell[0] != p[0] || cell[1] != p[1] {
				continue
			}
			for _, side := range []int{(d + 1) % 4, (d + 3) % 4, d} {
				if can_move(DIRS[side]) {
					move(DIRS[side])
					e.remember(get_position())
					return true
				}
			}
		}
		return true
	}
	return false
}

func punish() bool {
	impact, ok := get_attack_impact_tick(1)
	gap, near := get_enemy_distance(1)
	if !ok || !near || gap != 1 {
		return false
	}
	left := impact - get_tick()
	if left >= 40+REACT && can_cast(Skill.PowerStrike) {
		cast(Skill.PowerStrike)
		return true
	}
	if left >= 100+REACT {
		attack()
		return true
	}
	return false
}

func heal(percent int) bool {
	if get_health()*100 >= get_max_health()*percent {
		return false
	}
	for _, item := range POTIONS {
		if can_use_item(item) {
			use_item(item)
			return true
		}
	}
	return false
}

func safe(recovery, duration int) bool {
	return recovery >= 0 && recovery+REC+WIND-get_tick() >= duration+REACT
}

func strike(recovery, gap int, known bool) bool {
	if !safe(recovery, 40) {
		return false
	}
	for _, spell := range SPELLS {
		if can_cast(spell) {
			cast(spell)
			return true
		}
	}
	if known && gap <= 1 {
		if can_cast(Skill.PowerStrike) {
			cast(Skill.PowerStrike)
			return true
		}
		if safe(recovery, 100) {
			attack()
			return true
		}
	}
	return false
}

func (e *explorer) fight() {
	recovery := -1
	for {
		behavior, ok := get_enemy_behavior(1)
		if ok && behavior == Behavior.Defeated {
			return
		}
		if !ok {
			e.lost++
			if e.lost > 12 {
				return
			}
			if e.lastSeen == nil {
				wait(20)
			} else if !e.chase(e.lastSeen) {
				wait(10)
			}
			continue
		}
		e.lastSeen = get_enemy_position(1)
		e.lost = 0
		if behavior == Behavior.Telegraphing {
			recovery = -1
			if !punish() && !e.escape() && can_cast(Skill.Guard) {
				cast(Skill.Guard)
			}
			continue
		}
		gap, known := get_enemy_distance(1)
		if behavior == Behavior.Recovering && recovery < 0 {
			recovery = get_tick()
		}
		if heal(45) {
			continue
		}
		if behavior == Behavior.Recovering && strike(recovery, gap, known) {
			continue
		}
		if known && gap > 1 {
			if enemy := get_enemy_position(1); enemy != nil && e.chase(enemy) {
				continue
			}
		}
		wait(2)
	}
}

func (e *explorer) care() {
	if has_effect(Effect.Poisoned) && can_use_item(Item.Antidote) {
		use_item(Item.Antidote)
	} else if !heal(e.healAt) && get_health()*100 < get_max_health()*e.healAt && can_cast(Skill.Heal) {
		cast(Skill.Heal)
	}
}

// Sai da linha de uma armadilha antes de planejar: pensar também gasta ticks.
func (e *explorer) shelter() {
	if len(e.trapAt[key(get_position())]) > 0 {
		e.reach(nil)
	}
	e.care()
}

func (e *explorer) walk(d int) []int {
	e.care()
	here := key(get_position())
	next := here + STEP[d]
	for k := 0; k < 40 && e.risky(next) && !e.risky(here); k++ {
		wait(5)
	}
	move(DIRS[d])
	p := get_position()
	cell := key(p)
	if cell == here {
		e.held[next] = true
		return p
	}
	if !e.seen[cell] {
		e.refresh()
	}
	e.remember(p)
	return p
}

func (e *explorer) use(id int) bool {
	if !interact(id) {
		return false
	}
	switch e.kinds[id] {
	case Object.Key, Object.Chest:
		e.gone[id] = true
	case Object.Entry, Object.Exit:
		e.finished = true
	}
	clear(e.held)
	return true
}

func (e *explorer) handle() {
	if len(get_enemies()) > 0 {
		e.fight()
	}
	here := key(get_position())
	for d := -1; d < 4; d++ {
		cell := here
		if d >= 0 {
			cell += STEP[d]
		}
		for _, id := range e.at[cell] {
			if e.gone[id] {
				continue
			}
			switch e.kinds[id] {
			case Object.Key, Object.Chest:
				e.use(id)
			case Object.Exit:
				if e.use(id) {
					return
				}
			case Object.Trap:
				if state, _ := get_trap_state(id); state == TrapState.Idle {
					interact(id)
					e.gone[id] = true
				}
			}
		}
	}
}

func (e *explorer) openWay(d, next int) bool {
	if door := e.find(next, Object.Door); door >= 0 {
		info := get_object_info(door)
		if info != nil && !flag(info, "open") && (!flag(info, "locked") || len(get_keys()) > 0) {
			e.use(door)
		}
		return can_move(DIRS[d])
	}
	if e.find(next, Object.Gate) < 0 {
		return false
	}
	for k := 0; k < 12 && !can_move(DIRS[d]) && !e.risky(key(get_position())); k++ {
		wait(15)
	}
	return can_move(DIRS[d])
}

func (e *explorer) explore() {
	var back []int
	for e.turns < LIMIT && !e.finished {
		e.turns++
		if get_world_type() != WorldType.Dungeon {
			e.finished = true
			return
		}
		e.handle()
		if e.finished {
			return
		}
		here := key(get_position())
		moved := false
		for d := 0; d < 4 && !moved; d++ {
			next := here + STEP[d]
			if e.seen[next] || e.walls[next] {
				continue
			}
			open := can_move(DIRS[d])
			if !open && len(e.at[next]) > 0 {
				open = e.openWay(d, next)
			}
			if get_world_type() != WorldType.Dungeon {
				e.finished = true
				return
			}
			if !open {
				if len(e.at[next]) > 0 || get_tile_type(DIRS[d]) != Tile.Wall {
					e.held[next] = true
				} else {
					e.walls[next] = true
				}
				continue
			}
			if !e.crossLava && get_tile_type(DIRS[d]) == Tile.Lava {
				e.seen[next] = true
				e.lava[next] = true
				continue
			}
			cell := key(e.walk(d))
			if cell == here {
				continue
			}
			e.seen[next] = true
			if cell == next {
				back = append(back, (d+2)%4)
			} else {
				back = append(back, -1)
			}
			moved = true
		}
		if moved {
			continue
		}
		if len(back) == 0 {
			return
		}
		d := back[len(back)-1]
		back = back[:len(back)-1]
		if d >= 0 {
			e.walk(d)
		}
	}
}

// Sem alvos, qualquer célula fora das armadilhas serve de abrigo.
func (e *explorer) arrived(targets map[int]bool, cell int) bool {
	if targets == nil {
		return len(e.trapAt[cell]) == 0
	}
	return targets[cell]
}

// BFS sobre o mapa conhecido. Devolve de onde cada célula foi alcançada e para em hit, se houver alvo.
func (e *explorer) flood(targets map[int]bool) map[int]int {
	start := key(get_position())
	previous := map[int]int{start: start}
	queue := []int{start}
	e.hit = -1
	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]
		if e.arrived(targets, current) {
			e.hit = current
			break
		}
		for _, delta := range STEP {
			cell := current + delta
			if _, done := previous[cell]; !e.known[cell] || done || e.held[cell] {
				continue
			}
			previous[cell] = current
			queue = append(queue, cell)
		}
	}
	return previous
}

func (e *explorer) route(targets map[int]bool) []int {
	previous := e.flood(targets)
	if e.hit < 0 {
		return nil
	}
	var trail []int
	for cell := e.hit; previous[cell] != cell; cell = previous[cell] {
		trail = append(trail, cell)
	}
	slices.Reverse(trail)
	return trail
}

func (e *explorer) reach(targets map[int]bool) bool {
	for range 6 {
		if e.arrived(targets, key(get_position())) {
			return true
		}
		path := e.route(targets)
		if path == nil {
			return false
		}
		here := key(get_position())
		for _, next := range path {
			d := 0
			for d < 4 && here+STEP[d] != next {
				d++
			}
			if d == 4 || key(e.walk(d)) != next {
				break
			}
			here = next
		}
	}
	return e.arrived(targets, key(get_position()))
}

func (e *explorer) near(p []int) map[int]bool {
	cells := map[int]bool{}
	cell := key(p)
	if e.known[cell] {
		cells[cell] = true
	}
	for _, delta := range STEP {
		if e.known[cell+delta] {
			cells[cell+delta] = true
		}
	}
	return cells
}

func (e *explorer) frontier() map[int]bool {
	cells := map[int]bool{}
	for cell := range e.known {
		for _, delta := range STEP {
			if next := cell + delta; !e.seen[next] && !e.walls[next] && !e.held[next] {
				cells[cell] = true
				break
			}
		}
	}
	return cells
}

func (e *explorer) all(kind Object) []int {
	var ids []int
	for _, id := range e.objectIds {
		if e.kinds[id] == kind {
			ids = append(ids, id)
		}
	}
	return ids
}

// Tenta cada combinação duas vezes: o caminho até uma placa pode pisar em outra.
func (e *explorer) pressPlates() bool {
	plates := e.all(Object.Plate)
	n := len(plates)
	if n == 0 || n > 4 || e.plateMask >= 2<<n {
		return false
	}
	e.plateMask++
	wrong := true
	for k := 0; k < 3 && wrong; k++ {
		wrong = false
		for i, id := range plates {
			if flag(get_object_info(id), "pressed") == (e.plateMask>>i&1 == 1) {
				continue
			}
			wrong = true
			p := e.places[id]
			if key(get_position()) == key(p) {
				for d := range 4 {
					if cell := key(p) + STEP[d]; e.known[cell] && len(e.at[cell]) == 0 {
						e.walk(d)
						break
					}
				}
			}
			e.reach(map[int]bool{key(p): true})
		}
	}
	clear(e.held)
	return true
}

func (e *explorer) solveRunes() bool {
	runes := e.all(Object.Rune)
	if len(runes) < 3 || e.runeTries >= 2 {
		return false
	}
	e.runeTries++
	for glyph := 1; glyph <= len(runes); glyph++ {
		for _, id := range runes {
			info := get_object_info(id)
			if info != nil && number(info, "glyph") == glyph && !flag(info, "active") && e.reach(e.near(e.places[id])) {
				interact(id)
			}
		}
	}
	clear(e.held)
	return true
}

func (e *explorer) solveMirrors() bool {
	for _, id := range e.all(Object.Receiver) {
		if flag(get_object_info(id), "lit") {
			return false
		}
	}
	mirrors := e.all(Object.Mirror)
	n := len(mirrors)
	if n == 0 || n > 4 || e.mirrorMask+1 >= 1<<n {
		return false
	}
	e.mirrorMask++
	for i, id := range mirrors {
		info := get_object_info(id)
		if info != nil && number(info, "angle") != e.mirrorMask>>i&1 && e.reach(e.near(e.places[id])) {
			interact(id)
		}
	}
	clear(e.held)
	return true
}

func (e *explorer) errand() bool {
	reached := e.flood(map[int]bool{})
	for _, id := range e.objectIds {
		p := e.places[id]
		if e.gone[id] || p == nil {
			continue
		}
		kind := e.kinds[id]
		if kind != Object.Key && kind != Object.Door && kind != Object.Exit {
			continue
		}
		cell := key(p)
		_, close := reached[cell]
		for d := 0; d < 4 && !close; d++ {
			_, close = reached[cell+STEP[d]]
		}
		if !close {
			continue
		}
		if (kind == Object.Key || kind == Object.Exit) && e.reach(e.near(p)) && e.use(id) {
			return true
		}
		if kind == Object.Door && len(get_keys()) > 0 && e.reach(e.near(p)) {
			clear(e.held)
			return true
		}
	}
	return false
}

func (e *explorer) run() {
	for round := 0; round < 40 && !e.finished; round++ {
		e.explore()
		if e.finished || get_world_type() != WorldType.Dungeon {
			return
		}
		e.shelter()
		if e.errand() {
			continue
		}
		if open := e.frontier(); len(open) > 0 && e.reach(open) {
			continue
		}
		if e.solveMirrors() || e.solveRunes() || e.pressPlates() {
			continue
		}
		switch {
		case len(e.held) > 0:
			wait(50)
			clear(e.held)
		case !e.crossLava && len(e.lava) > 0:
			e.crossLava = true
			for cell := range e.lava {
				delete(e.seen, cell)
			}
		default:
			return
		}
	}
}`;
