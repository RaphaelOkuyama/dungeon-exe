import { goSource } from '@dungeon/scripting';
import { GO_ABYSS_PLANNER } from './goDungeonPlanner';

const directions = `var dirs = []Direction{East, North, West, South}
var dx = []int{1, 0, -1, 0}
var dy = []int{0, 1, 0, -1}

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}`;

export const GO_COMBAT = `${directions}

func covers(cells [][]int, x, y int) bool {
	for _, c := range cells {
		if c[0] == x && c[1] == y {
			return true
		}
	}
	return false
}

func evade() bool {
	threats := get_incoming_attacks()
	if len(threats) == 0 {
		return false
	}
	here := get_position()
	for _, threat := range threats {
		cells := get_attack_cells(threat)
		if cells == nil || !covers(cells, here[0], here[1]) {
			continue
		}
		if len(cells) > 2 && can_cast(Skill.Guard) {
			cast(Skill.Guard)
			return true
		}
		possible := -1
		for d := range 4 {
			if !can_move(dirs[d]) {
				continue
			}
			if !covers(cells, here[0]+dx[d], here[1]+dy[d]) {
				move(dirs[d])
				return true
			}
			possible = d
		}
		if possible >= 0 && dodge(dirs[possible]) {
			return true
		}
	}
	return false
}

func walk(goal []int) bool {
	if goal == nil {
		return false
	}
	here := get_position()
	for d := range 4 {
		if (goal[0]-here[0])*dx[d]+(goal[1]-here[1])*dy[d] > 0 && can_move(dirs[d]) {
			move(dirs[d])
			return true
		}
	}
	for d := range 4 {
		if can_move(dirs[d]) {
			move(dirs[d])
			return true
		}
	}
	return false
}

func pick() int {
	target, best := -1, math.MaxInt
	for _, id := range get_enemies() {
		gap, ok := get_enemy_distance(id)
		if !ok {
			continue
		}
		switch get_enemy_type(id) {
		case "archer":
			gap -= 8
		case "slime_king":
			gap -= 4
		}
		if gap < best {
			target, best = id, gap
		}
	}
	return target
}

func spell(target int) (Skill, bool) {
	spells := []Skill{Skill.FireBurst, Skill.FrostStrike, Skill.Shock, Skill.ArcaneSlash}
	types := []DamageType{DamageType.Fire, DamageType.Ice, DamageType.Lightning, DamageType.Arcane}
	var best Skill
	found, score := false, 2.0
	for i, s := range spells {
		resistance, ok := get_enemy_resistance(types[i], target)
		if ok && resistance < score && can_cast(s, target) {
			score, best, found = resistance, s, true
		}
	}
	return best, found
}

func fight(magic, defense, hybrid bool) {
	target := -1
	max := get_max_health()
	for get_world_type() == WorldType.Combat && is_alive() {
		if evade() {
			continue
		}
		if has_effect(Effect.Poisoned) && can_use_item(Item.Antidote) {
			use_item(Item.Antidote)
			continue
		}
		if get_health()*2 < max {
			if can_use_item(Item.GreaterHealthPotion) {
				use_item(Item.GreaterHealthPotion)
				continue
			}
			if defense && can_cast(Skill.Heal) {
				cast(Skill.Heal)
				continue
			}
		}
		if magic && get_mana() < 10 && can_use_item(Item.GreaterManaPotion) {
			use_item(Item.GreaterManaPotion)
			continue
		}
		gap, ok := 0, false
		if target >= 0 {
			gap, ok = get_enemy_distance(target)
		}
		if !ok || gap > 1 {
			target = pick()
			if target >= 0 {
				gap, ok = get_enemy_distance(target)
			}
		}
		if !ok {
			wait(8)
			continue
		}
		if magic && (!hybrid || gap > 1) {
			if skill, found := spell(target); found {
				cast(skill, target)
				continue
			}
		}
		if gap <= 1 {
			if can_cast(Skill.PowerStrike, target) {
				cast(Skill.PowerStrike, target)
			} else {
				attack(target)
			}
			continue
		}
		if gap <= 3 && can_cast(Skill.Charge, target) {
			cast(Skill.Charge, target)
			continue
		}
		if !walk(get_enemy_position(target)) {
			wait(5)
		}
	}
}`;

export const fightGo = (encounter: string, magic = true, defense = true, hybrid = false) =>
  goSource(`\tenter_encounter(Encounter.${encounter})\n\tfight(${magic}, ${defense}, ${hybrid})`, GO_COMBAT);

export const goEndgameProgram = (open: string) =>
  goSource(
    `\t${open}\n\tfor {\n\t\tfight(true, true, false)\n\t\tif _, ok := get_endgame_stage(); !ok || !continue_endgame() {\n\t\t\tbreak\n\t\t}\n\t}`,
    GO_COMBAT,
  );
export const goEndgameAlly = () =>
  goSource(
    '\tfor range 600 {\n\t\tif join_ally_encounter(1) {\n\t\t\tfight(true, true, false)\n\t\t} else {\n\t\t\twait(50)\n\t\t}\n\t}',
    GO_COMBAT,
  );

const EXPLORER = `${directions}

type cell struct{ x, y int }

func dangerous(c cell, hazards map[cell][]int) bool {
	for _, trap := range hazards[c] {
		state, ok := get_trap_state(trap)
		if !ok {
			continue
		}
		if state != TrapState.Idle {
			return true
		}
		if next, ok := get_trap_next_activation(trap); ok && next-get_tick() < 70 {
			return true
		}
	}
	return false
}

func recover_health() {
	if has_effect(Effect.Poisoned) && can_use_item(Item.Antidote) {
		use_item(Item.Antidote)
	}
	if get_health()*2 < get_max_health() {
		if can_use_item(Item.GreaterHealthPotion) {
			use_item(Item.GreaterHealthPotion)
		} else if can_cast(Skill.Heal) {
			cast(Skill.Heal)
		}
	}
}

func step_toward(p []int) bool {
	h := get_position()
	for d := range 4 {
		if (p[0]-h[0])*dx[d]+(p[1]-h[1])*dy[d] > 0 && can_move(dirs[d]) {
			move(dirs[d])
			return true
		}
	}
	return false
}

func duel() {
	for turn := 0; turn < 180 && len(get_enemies()) > 0; turn++ {
		recover_health()
		enemies := get_enemies()
		if len(enemies) == 0 {
			break
		}
		enemy := enemies[0]
		gap, _ := get_enemy_distance(enemy)
		behavior, _ := get_enemy_behavior(enemy)
		if behavior == Behavior.Telegraphing {
			here, cells := get_position(), get_attack_cells(1)
			moved := false
			for d := range 4 {
				if can_move(dirs[d]) && !covers(cells, here[0]+dx[d], here[1]+dy[d]) {
					move(dirs[d])
					moved = true
					break
				}
			}
			if !moved && can_cast(Skill.Guard) {
				cast(Skill.Guard)
			}
			continue
		}
		if behavior == Behavior.Recovering {
			switch {
			case can_cast(Skill.Shock):
				cast(Skill.Shock)
				continue
			case can_cast(Skill.ArcaneSlash):
				cast(Skill.ArcaneSlash)
				continue
			case gap <= 1 && can_cast(Skill.PowerStrike):
				cast(Skill.PowerStrike)
				continue
			case gap <= 1:
				attack()
				continue
			}
		}
		if gap > 1 {
			if p := get_enemy_position(enemy); p != nil && step_toward(p) {
				continue
			}
		}
		wait(10)
	}
}

func covers(cells [][]int, x, y int) bool {
	for _, c := range cells {
		if c[0] == x && c[1] == y {
			return true
		}
	}
	return false
}

func near(obj, x, y int) bool {
	p := get_object_position(obj)
	return p != nil && abs(p[0]-x)+abs(p[1]-y) <= 1
}

func explore(goal int) {
	seen, mapped := map[cell]bool{}, map[cell]bool{}
	used, scanned := map[int]bool{}, map[int]bool{}
	var route []int
	hazards := map[cell][]int{}
	chest, restarts := false, 0
	for round := 0; round < 3200 && get_world_type() == WorldType.Dungeon && is_alive(); round++ {
		at := get_position()
		x, y := at[0], at[1]
		seen[cell{x, y}] = true
		if goal == 2 {
			for _, c := range get_visible_tiles() {
				mapped[cell{c[0], c[1]}] = true
			}
			if len(mapped) >= 35 {
				leave_dungeon()
				return
			}
		}
		for _, trap := range get_traps() {
			if scanned[trap] {
				continue
			}
			if cells := get_trap_cells(trap); cells != nil {
				scanned[trap] = true
				for _, c := range cells {
					k := cell{c[0], c[1]}
					hazards[k] = append(hazards[k], trap)
				}
			}
		}
		changed := false
		for _, obj := range get_objects() {
			if !near(obj, x, y) {
				continue
			}
			kind, _ := get_object_type(obj)
			target := Object.Exit
			if goal == 1 {
				target = Object.Entry
			}
			if kind == target && (goal != 1 || chest) && interact(obj) {
				return
			}
			if used[obj] {
				continue
			}
			switch kind {
			case Object.Trap:
				if state, _ := get_trap_state(obj); state == TrapState.Idle && interact(obj) {
					used[obj] = true
				}
			case Object.Chest:
				if interact(obj) {
					used[obj], chest, changed = true, true, true
				}
			case Object.Door, Object.Key, Object.Plate:
				if interact(obj) {
					used[obj], changed = true, true
				}
			}
		}
		if goal == 1 && len(get_enemies()) > 0 {
			duel()
			changed = true
		}
		if changed {
			clear(seen)
			route = route[:0]
			continue
		}
		if goal == 1 || goal == 3 {
			recover_health()
		}
		moveDir, risk := -1, false
		for d := range 4 {
			n := cell{x + dx[d], y + dy[d]}
			if seen[n] || !can_move(dirs[d]) || get_tile_type(dirs[d]) == Tile.Lava {
				continue
			}
			if dangerous(n, hazards) {
				risk = true
				continue
			}
			moveDir = d
			route = append(route, (d+2)%4)
			break
		}
		if moveDir < 0 && risk && !dangerous(cell{x, y}, hazards) {
			wait(20)
			continue
		}
		if moveDir < 0 && len(route) > 0 {
			next := route[len(route)-1]
			if dangerous(cell{x + dx[next], y + dy[next]}, hazards) {
				wait(15)
				continue
			}
			moveDir = next
			route = route[:len(route)-1]
		}
		if moveDir >= 0 && can_move(dirs[moveDir]) {
			move(dirs[moveDir])
			continue
		}
		restarts++
		if restarts > 9 {
			return
		}
		for _, obj := range get_objects() {
			if !near(obj, x, y) {
				continue
			}
			if kind, _ := get_object_type(obj); kind == Object.Plate || kind == Object.Mirror || kind == Object.Rune {
				interact(obj)
			}
		}
		clear(seen)
		route = route[:0]
		wait(30)
	}
}`;

/** Busca em grade com memória, retorno pela pilha e resolução dos mecanismos já observados. */
const CRYPT = `var dirs = []Direction{East, North, South, West}
var offset = []int{24, 1, -1, -24}
var known = make([]bool, 576)
var oneAt = make([]int, 576)
var next = make([]int, 250)
var handled = make([]bool, 250)
var kinds = make([]Object, 250)
var typed = make([]bool, 250)
var runes = make([]int, 4)
var mirrors []int
var spot = make([]int, 250)
var receiver, glyph, mirrorMask, mappedObjects = 0, 1, 0, 0

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}

func cellOf(p []int) int { return p[0]*24 + p[1] }

func gap(a, b int) int { return abs(a/24-b/24) + abs(a%24-b%24) }

func valid(cell, direction int) bool {
	switch direction {
	case 0:
		return cell < 552
	case 3:
		return cell >= 24
	case 1:
		return cell%24 != 23
	}
	return cell%24 != 0
}

func mapObjects() {
	objects := get_objects()
	if len(objects) == mappedObjects {
		return
	}
	mappedObjects = len(objects)
	for _, id := range objects {
		if typed[id] {
			continue
		}
		point := get_object_position(id)
		if point == nil {
			continue
		}
		cell := cellOf(point)
		kind, ok := get_object_type(id)
		if !ok {
			continue
		}
		kinds[id], typed[id], spot[id] = kind, true, cell
		switch kind {
		case Object.Rune:
			if value, _ := get_object_info(id)["glyph"].(int); value > 0 && value < len(runes) {
				runes[value] = id
			}
		case Object.Mirror:
			if len(mirrors) < 4 {
				mirrors = append(mirrors, id)
			}
		case Object.Receiver:
			receiver = id
		case Object.Key, Object.Door, Object.Exit, Object.Trap:
			next[id], oneAt[cell] = oneAt[cell], id
		}
	}
}

func goNear(target int) bool {
	start := cellOf(get_position())
	if gap(start, target) <= 1 {
		return true
	}
	prev := make([]int, 576)
	queue := []int{start}
	prev[start] = start + 1
	goal := -1
	for len(queue) > 0 {
		cell := queue[0]
		queue = queue[1:]
		if gap(cell, target) <= 1 {
			goal = cell
			break
		}
		for d := range 4 {
			if n := cell + offset[d]; valid(cell, d) && known[n] && prev[n] == 0 {
				prev[n] = cell + 1
				queue = append(queue, n)
			}
		}
	}
	if goal < 0 {
		return false
	}
	var path []int
	for n := goal; n != start; n = prev[n] - 1 {
		path = append(path, n)
	}
	here := start
	for i := len(path) - 1; i >= 0; i-- {
		n := path[i]
		for d := range 4 {
			if here+offset[d] == n {
				if !can_move(dirs[d]) {
					return false
				}
				move(dirs[d])
				break
			}
		}
		here = n
	}
	return true
}

func lit() bool {
	v, _ := get_object_info(receiver)["lit"].(bool)
	return v
}

func mechanism() bool {
	if glyph <= 3 && runes[1] > 0 && runes[2] > 0 && runes[3] > 0 {
		progress := false
		for glyph <= 3 {
			id := runes[glyph]
			if !goNear(spot[id]) || !interact(id) {
				break
			}
			glyph++
			progress = true
		}
		if progress {
			return true
		}
	}
	if receiver == 0 || len(mirrors) != 3 || lit() {
		return false
	}
	for ; mirrorMask < 8; mirrorMask++ {
		for i, id := range mirrors {
			angle, _ := get_object_info(id)["angle"].(int)
			if angle != mirrorMask>>i&1 && goNear(spot[id]) {
				interact(id)
			}
		}
		if lit() {
			mirrorMask++
			return true
		}
	}
	return false
}

func explore() {
	visited := make([]bool, 576)
	var trail []int
	for turn := 0; turn < 600 && is_alive(); turn++ {
		here := cellOf(get_position())
		if !known[here] {
			known[here] = true
			mapObjects()
		}
		if turn%4 == 0 && get_health()*2 < get_max_health() {
			if can_use_item(Item.GreaterHealthPotion) {
				use_item(Item.GreaterHealthPotion)
			} else if can_cast(Skill.Heal) {
				cast(Skill.Heal)
			}
		}
		reset := false
		for d := -1; d < 4; d++ {
			cell := here
			if d >= 0 {
				if !valid(here, d) {
					continue
				}
				cell += offset[d]
			}
			for id := oneAt[cell]; id != 0; id = next[id] {
				if handled[id] {
					continue
				}
				switch kinds[id] {
				case Object.Exit:
					if interact(id) {
						return
					}
				case Object.Key:
					if interact(id) {
						handled[id], reset = true, true
					}
				case Object.Door:
					if len(get_keys()) > 0 && interact(id) {
						handled[id] = true
					}
				case Object.Trap:
					if state, _ := get_trap_state(id); state == TrapState.Idle && interact(id) {
						handled[id] = true
					}
				}
			}
		}
		if reset {
			visited = make([]bool, 576)
			trail = trail[:0]
		}
		visited[here] = true
		choice := -1
		for d := range 4 {
			if valid(here, d) && !visited[here+offset[d]] && can_move(dirs[d]) {
				choice = d
				break
			}
		}
		switch {
		case choice >= 0:
			move(dirs[choice])
			trail = append(trail, 3-choice)
		case len(trail) > 0:
			back := trail[len(trail)-1]
			trail = trail[:len(trail)-1]
			if can_move(dirs[back]) {
				move(dirs[back])
			}
		case mechanism():
			visited = make([]bool, 576)
		default:
			turn = 600
		}
	}
	if get_world_type() == WorldType.Dungeon {
		leave_dungeon()
	}
}`;

export const exploreGo = (site: 'Crypt' | 'Crystal' | 'Maze', size = 5) =>
  site === 'Crypt'
    ? goSource('\tif enter_dungeon(Dungeon.Crypt) {\n\t\texplore()\n\t}', CRYPT)
    : goSource(
        `${site === 'Maze' ? `\tcreate_maze(${size})\n` : ''}\tenter_dungeon(Dungeon.${site})\n\texplore(${site === 'Maze' ? 1 : site === 'Crystal' ? 2 : 0})`,
        EXPLORER,
      );

/** Abismo em Go com o mesmo planejador por andar do Feiticeiro. */
export const abyssGo = (difficulty: string, floors: number) =>
  goSource(
    `\tprepare()
\tenter_abyss("${difficulty}")
\tfor floor := range ${floors} {
\t\tnewExplorer().run()
\t\tif get_world_type() == WorldType.Dungeon || !is_alive() {
\t\t\tbreak
\t\t}
\t\tif floor+1 < ${floors} {
\t\t\tfor i := 0; i < 30 && get_health() < get_max_health(); i++ {
\t\t\t\trest()
\t\t\t}
\t\t\tprepare()
\t\t\tif !can_descend() || get_health()*2 <= get_max_health() ||
\t\t\t\tget_item_count(Item.GreaterHealthPotion)+get_item_count(Item.MinorHealthPotion) == 0 {
\t\t\t\tbreak
\t\t\t}
\t\t\tdescend()
\t\t}
\t}
\tif get_world_type() == WorldType.Dungeon {
\t\tleave_dungeon()
\t} else {
\t\textract()
\t}`,
    `${GO_ABYSS_PLANNER}

func brew(recipe Recipe, item Item, cap int) {
	for i := 0; i < 10 && get_item_count(item) < cap && can_craft(recipe); i++ {
		craft(recipe)
	}
}

func prepare() {
	brew(Recipe.GreaterHealthPotion, Item.GreaterHealthPotion, 6)
	brew(Recipe.MinorHealthPotion, Item.MinorHealthPotion, 10)
	brew(Recipe.Antidote, Item.Antidote, 4)
}`,
  );
