import { rustSource } from '@dungeon/scripting';
import { RUST_ABYSS_PLANNER } from './rustDungeonPlanner';

const directions = `fn dir_of(d: i32) -> Direction {
    if d == 0 { East } else if d == 1 { North } else if d == 2 { West } else { South }
}
fn dx_of(d: i32) -> i32 { if d == 0 { 1 } else if d == 2 { -1 } else { 0 } }
fn dy_of(d: i32) -> i32 { if d == 1 { 1 } else if d == 3 { -1 } else { 0 } }

fn covers(cells: &Vec<Vec<i32>>, x: i32, y: i32) -> bool {
    for c in cells {
        if c[0] == x && c[1] == y { return true; }
    }
    false
}`;

/** Mesmo combate tático das demais linguagens: esquiva, cura, magia pela menor resistência e corpo a corpo. */
export const RUST_COMBAT = `${directions}

fn evade() -> bool {
    let threats = get_incoming_attacks();
    if threats.is_empty() { return false; }
    let here = get_position();
    for t in threats {
        let cells = get_attack_cells(t);
        if cells.is_empty() || !covers(&cells, here[0], here[1]) { continue; }
        if cells.len() > 2 && can_cast(Skill::Guard) {
            cast(Skill::Guard);
            return true;
        }
        let mut possible: i32 = -1;
        for d in 0..4 {
            if !can_move(dir_of(d)) { continue; }
            if !covers(&cells, here[0] + dx_of(d), here[1] + dy_of(d)) {
                move(dir_of(d));
                return true;
            }
            possible = d as i32;
        }
        if possible >= 0 && dodge(dir_of(possible)) { return true; }
    }
    false
}

fn walk_to(goal: &Vec<i32>) -> bool {
    if goal.is_empty() { return false; }
    let here = get_position();
    for d in 0..4 {
        if (goal[0] - here[0]) * dx_of(d) + (goal[1] - here[1]) * dy_of(d) > 0 && can_move(dir_of(d)) {
            move(dir_of(d));
            return true;
        }
    }
    for d in 0..4 {
        if can_move(dir_of(d)) {
            move(dir_of(d));
            return true;
        }
    }
    false
}

fn pick() -> i32 {
    let mut target = -1;
    let mut best = i32::MAX;
    for id in get_enemies() {
        let mut gap = match get_enemy_distance(id) { Some(d) => d, None => continue };
        let kind = get_enemy_type(id);
        if kind == "archer" { gap -= 8; }
        else if kind == "slime_king" { gap -= 4; }
        if gap < best {
            target = id;
            best = gap;
        }
    }
    target
}

fn pick_spell(target: i32) -> Option<Skill> {
    let spells = [Skill::FireBurst, Skill::FrostStrike, Skill::Shock, Skill::ArcaneSlash];
    let types = [DamageType::Fire, DamageType::Ice, DamageType::Lightning, DamageType::Arcane];
    let mut best: Option<Skill> = None;
    let mut score = 2.0;
    for i in 0..4 {
        if let Some(res) = get_enemy_resistance(types[i], target) {
            if res < score && can_cast(spells[i], target) {
                score = res;
                best = Some(spells[i]);
            }
        }
    }
    best
}

fn fight(magic: bool, defense: bool, hybrid: bool) {
    let mut target = -1;
    let max_hp = get_max_health();
    while get_world_type() == WorldType::Combat && is_alive() {
        if evade() { continue; }
        if has_effect(Effect::Poisoned) && can_use_item(Item::Antidote) {
            use_item(Item::Antidote);
            continue;
        }
        if get_health() * 2 < max_hp {
            if can_use_item(Item::GreaterHealthPotion) {
                use_item(Item::GreaterHealthPotion);
                continue;
            }
            if defense && can_cast(Skill::Heal) {
                cast(Skill::Heal);
                continue;
            }
        }
        if magic && get_mana() < 10 && can_use_item(Item::GreaterManaPotion) {
            use_item(Item::GreaterManaPotion);
            continue;
        }
        let mut gap = if target >= 0 { get_enemy_distance(target) } else { None };
        if gap.is_none() || gap.unwrap() > 1 {
            target = pick();
            gap = if target >= 0 { get_enemy_distance(target) } else { None };
        }
        let g = match gap {
            Some(v) => v,
            None => { wait(8); continue; }
        };
        if magic && (!hybrid || g > 1) {
            if let Some(sp) = pick_spell(target) {
                cast(sp, target);
                continue;
            }
        }
        if g <= 1 {
            if can_cast(Skill::PowerStrike, target) { cast(Skill::PowerStrike, target); }
            else { attack(target); }
            continue;
        }
        if g <= 3 && can_cast(Skill::Charge, target) {
            cast(Skill::Charge, target);
            continue;
        }
        if !walk_to(&get_enemy_position(target)) { wait(5); }
    }
}`;

export const fightRust = (encounter: string, magic = true, defense = true, hybrid = false) =>
  rustSource(
    `    enter_encounter(Encounter::${encounter});\n    fight(${magic}, ${defense}, ${hybrid});`,
    RUST_COMBAT,
  );

export const rustEndgameProgram = (open: string) =>
  rustSource(
    `    ${open};\n    loop {\n        fight(true, true, false);\n        if get_endgame_stage().is_none() || !continue_endgame() { break; }\n    }`,
    RUST_COMBAT,
  );

export const rustEndgameAlly = () =>
  rustSource(
    '    for _ in 0..600 {\n        if join_ally_encounter(1) { fight(true, true, false); }\n        else { wait(50); }\n    }',
    RUST_COMBAT,
  );

const EXPLORER = `${directions}

fn cell_of(x: i32, y: i32) -> usize { ((x + 1) * 64 + y + 1) as usize }

fn recover_health() {
    if has_effect(Effect::Poisoned) && can_use_item(Item::Antidote) { use_item(Item::Antidote); }
    if get_health() * 2 < get_max_health() {
        if can_use_item(Item::GreaterHealthPotion) { use_item(Item::GreaterHealthPotion); }
        else if can_cast(Skill::Heal) { cast(Skill::Heal); }
    }
}

fn step_toward(p: &Vec<i32>) -> bool {
    let h = get_position();
    for d in 0..4 {
        if (p[0] - h[0]) * dx_of(d) + (p[1] - h[1]) * dy_of(d) > 0 && can_move(dir_of(d)) {
            move(dir_of(d));
            return true;
        }
    }
    false
}

fn duel() {
    for _ in 0..180 {
        let enemies = get_enemies();
        if enemies.is_empty() { break; }
        recover_health();
        let enemy = enemies[0];
        let gap = get_enemy_distance(enemy).unwrap_or(0);
        let behavior = get_enemy_behavior(enemy);
        if behavior == Some(Behavior::Telegraphing) {
            let here = get_position();
            let cells = get_attack_cells(1);
            let mut moved = false;
            for d in 0..4 {
                if can_move(dir_of(d)) && !covers(&cells, here[0] + dx_of(d), here[1] + dy_of(d)) {
                    move(dir_of(d));
                    moved = true;
                    break;
                }
            }
            if !moved && can_cast(Skill::Guard) { cast(Skill::Guard); }
            continue;
        }
        if behavior == Some(Behavior::Recovering) {
            if can_cast(Skill::Shock) { cast(Skill::Shock); continue; }
            if can_cast(Skill::ArcaneSlash) { cast(Skill::ArcaneSlash); continue; }
            if gap <= 1 && can_cast(Skill::PowerStrike) { cast(Skill::PowerStrike); continue; }
            if gap <= 1 { attack(); continue; }
        }
        if gap > 1 {
            let p = get_enemy_position(enemy);
            if !p.is_empty() && step_toward(&p) { continue; }
        }
        wait(10);
    }
}

fn near(obj: i32, x: i32, y: i32) -> bool {
    let p = get_object_position(obj);
    !p.is_empty() && (p[0] - x).abs() + (p[1] - y).abs() <= 1
}

struct Explorer {
    seen_at: Vec<i32>,
    route: Vec<i32>,
    mapped: Vec<bool>,
    used: Vec<bool>,
    scanned: Vec<bool>,
    hazards: HashMap<usize, Vec<i32>>,
    seen_gen: i32,
    mapped_count: i32,
}

impl Explorer {
    fn new() -> Explorer {
        Explorer {
            seen_at: vec![0; 4096],
            route: Vec::new(),
            mapped: vec![false; 4096],
            used: vec![false; 512],
            scanned: vec![false; 512],
            hazards: HashMap::new(),
            seen_gen: 1,
            mapped_count: 0,
        }
    }
    fn dangerous(&self, c: usize) -> bool {
        if let Some(traps) = self.hazards.get(&c) {
            for trap in traps {
                let state = match get_trap_state(*trap) { Some(s) => s, None => continue };
                if state != TrapState::Idle { return true; }
                if let Some(next) = get_trap_next_activation(*trap) {
                    if next - get_tick() < 70 { return true; }
                }
            }
        }
        false
    }
    fn forget(&mut self) {
        self.seen_gen += 1;
        self.route.clear();
    }
    fn explore(&mut self, goal: i32) {
        let mut chest = false;
        let mut restarts = 0;
        for _ in 0..3200 {
            if get_world_type() != WorldType::Dungeon || !is_alive() { break; }
            let at = get_position();
            let x = at[0];
            let y = at[1];
            self.seen_at[cell_of(x, y)] = self.seen_gen;
            if goal == 2 {
                for t in get_visible_tiles() {
                    let c = cell_of(t[0], t[1]);
                    if !self.mapped[c] {
                        self.mapped[c] = true;
                        self.mapped_count += 1;
                    }
                }
                if self.mapped_count >= 35 {
                    leave_dungeon();
                    return;
                }
            }
            for trap in get_traps() {
                if self.scanned[trap as usize] { continue; }
                let cells = get_trap_cells(trap);
                if cells.is_empty() { continue; }
                self.scanned[trap as usize] = true;
                for c in cells {
                    let k = cell_of(c[0], c[1]);
                    let mut list = match self.hazards.get(&k) { Some(v) => v.clone(), None => Vec::new() };
                    list.push(trap);
                    self.hazards.insert(k, list);
                }
            }
            let mut changed = false;
            for obj in get_objects() {
                if !near(obj, x, y) { continue; }
                let kind = match get_object_type(obj) { Some(k) => k, None => continue };
                let target = if goal == 1 { DungeonObject::Entry } else { DungeonObject::Exit };
                if kind == target && (goal != 1 || chest) && interact(obj) { return; }
                if self.used[obj as usize] { continue; }
                match kind {
                    DungeonObject::Trap => {
                        if get_trap_state(obj) == Some(TrapState::Idle) && interact(obj) { self.used[obj as usize] = true; }
                    }
                    DungeonObject::Chest => {
                        if interact(obj) { self.used[obj as usize] = true; chest = true; changed = true; }
                    }
                    DungeonObject::Door | DungeonObject::Key | DungeonObject::Plate => {
                        if interact(obj) { self.used[obj as usize] = true; changed = true; }
                    }
                    _ => {}
                }
            }
            if goal == 1 && !get_enemies().is_empty() {
                duel();
                changed = true;
            }
            if changed { self.forget(); continue; }
            if goal == 1 || goal == 3 { recover_health(); }
            let mut move_dir: i32 = -1;
            let mut risk = false;
            for d in 0..4 {
                let n = cell_of(x + dx_of(d), y + dy_of(d));
                if self.seen_at[n] == self.seen_gen || !can_move(dir_of(d)) || get_tile_type(dir_of(d)) == Tile::Lava { continue; }
                if self.dangerous(n) { risk = true; continue; }
                move_dir = d as i32;
                self.route.push((d + 2) % 4);
                break;
            }
            if move_dir < 0 && risk && !self.dangerous(cell_of(x, y)) {
                wait(20);
                continue;
            }
            if move_dir < 0 && !self.route.is_empty() {
                let next = *self.route.last().unwrap();
                if self.dangerous(cell_of(x + dx_of(next), y + dy_of(next))) {
                    wait(15);
                    continue;
                }
                move_dir = next;
                self.route.pop();
            }
            if move_dir >= 0 && can_move(dir_of(move_dir)) {
                move(dir_of(move_dir));
                continue;
            }
            restarts += 1;
            if restarts > 9 { return; }
            for obj in get_objects() {
                if !near(obj, x, y) { continue; }
                let kind = get_object_type(obj);
                if kind == Some(DungeonObject::Plate) || kind == Some(DungeonObject::Mirror) || kind == Some(DungeonObject::Rune) {
                    interact(obj);
                }
            }
            self.forget();
            wait(30);
        }
    }
}`;

const CRYPT = `fn dir_of(d: i32) -> Direction {
    if d == 0 { East } else if d == 1 { North } else if d == 2 { South } else { West }
}
fn off_of(d: i32) -> i32 {
    if d == 0 { 24 } else if d == 1 { 1 } else if d == 2 { -1 } else { -24 }
}
fn cell_of(p: &Vec<i32>) -> i32 { p[0] * 24 + p[1] }
fn gap(a: i32, b: i32) -> i32 { (a / 24 - b / 24).abs() + (a % 24 - b % 24).abs() }
fn valid(cell: i32, d: i32) -> bool {
    if d == 0 { return cell < 552; }
    if d == 3 { return cell >= 24; }
    if d == 1 { return cell % 24 != 23; }
    cell % 24 != 0
}
fn field(id: i32, name: &str) -> Value {
    let info = get_object_info(id);
    if let Some(v) = info.get(&name.to_string()) { return v.clone(); }
    Value::null()
}
fn number(id: i32, name: &str) -> i32 {
    let v = field(id, name);
    if v.is_int() { v.as_int() } else { 0 }
}

struct Crypt {
    known: Vec<bool>,
    handled: HashSet<i32>,
    typed: HashSet<i32>,
    at: HashMap<i32, Vec<i32>>,
    kinds: HashMap<i32, DungeonObject>,
    spot: HashMap<i32, i32>,
    runes: Vec<i32>,
    mirrors: Vec<i32>,
    visited_at: Vec<i32>,
    receiver: i32,
    glyph: usize,
    mirror_mask: i32,
    visit_gen: i32,
    mapped_objects: usize,
}

impl Crypt {
    fn new() -> Crypt {
        Crypt {
            known: vec![false; 576],
            handled: HashSet::new(),
            typed: HashSet::new(),
            at: HashMap::new(),
            kinds: HashMap::new(),
            spot: HashMap::new(),
            runes: vec![0; 4],
            mirrors: Vec::new(),
            visited_at: vec![0; 576],
            receiver: 0,
            glyph: 1,
            mirror_mask: 0,
            visit_gen: 1,
            mapped_objects: 0,
        }
    }
    fn map_objects(&mut self) {
        let objects = get_objects();
        if objects.len() == self.mapped_objects { return; }
        self.mapped_objects = objects.len();
        for id in objects {
            if self.typed.contains(&id) { continue; }
            let point = get_object_position(id);
            if point.is_empty() { continue; }
            let kind = match get_object_type(id) { Some(k) => k, None => continue };
            let cell = cell_of(&point);
            self.kinds.insert(id, kind);
            self.typed.insert(id);
            self.spot.insert(id, cell);
            match kind {
                DungeonObject::Rune => {
                    let val = number(id, "glyph");
                    if val > 0 && val < 4 { self.runes[val as usize] = id; }
                }
                DungeonObject::Mirror => {
                    if self.mirrors.len() < 4 { self.mirrors.push(id); }
                }
                DungeonObject::Receiver => { self.receiver = id; }
                DungeonObject::Key | DungeonObject::Door | DungeonObject::Exit | DungeonObject::Trap => {
                    let mut list = match self.at.get(&cell) { Some(v) => v.clone(), None => Vec::new() };
                    list.insert(0, id);
                    self.at.insert(cell, list);
                }
                _ => {}
            }
        }
    }
    fn go_near(&self, target: i32) -> bool {
        let start = cell_of(&get_position());
        if gap(start, target) <= 1 { return true; }
        let mut prev: HashMap<i32, i32> = HashMap::new();
        prev.insert(start, start);
        let mut queue = vec![start];
        let mut goal = -1;
        let mut head: usize = 0;
        while head < queue.len() {
            let cell = queue[head];
            head += 1;
            if gap(cell, target) <= 1 { goal = cell; break; }
            for d in 0..4 {
                let n = cell + off_of(d);
                if valid(cell, d) && self.known[n as usize] && !prev.contains_key(&n) {
                    prev.insert(n, cell);
                    queue.push(n);
                }
            }
        }
        if goal < 0 { return false; }
        let mut path: Vec<i32> = Vec::new();
        let mut n = goal;
        while n != start {
            path.push(n);
            n = *prev.get(&n).unwrap();
        }
        path.reverse();
        let mut here = start;
        for next in path {
            for d in 0..4 {
                if here + off_of(d) == next {
                    if !can_move(dir_of(d)) { return false; }
                    move(dir_of(d));
                    break;
                }
            }
            here = next;
        }
        true
    }
    fn lit(&self) -> bool {
        let v = field(self.receiver, "lit");
        v.is_bool() && v.as_bool()
    }
    fn mechanism(&mut self) -> bool {
        if self.glyph <= 3 && self.runes[1] > 0 && self.runes[2] > 0 && self.runes[3] > 0 {
            let mut progress = false;
            while self.glyph <= 3 {
                let id = self.runes[self.glyph];
                let sp = *self.spot.get(&id).unwrap();
                if !self.go_near(sp) || !interact(id) { break; }
                self.glyph += 1;
                progress = true;
            }
            if progress { return true; }
        }
        if self.receiver == 0 || self.mirrors.len() != 3 || self.lit() { return false; }
        while self.mirror_mask < 8 {
            for i in 0..self.mirrors.len() {
                let id = self.mirrors[i];
                let sp = *self.spot.get(&id).unwrap();
                if number(id, "angle") != ((self.mirror_mask >> (i as i32)) & 1) && self.go_near(sp) {
                    interact(id);
                }
            }
            if self.lit() {
                self.mirror_mask += 1;
                return true;
            }
            self.mirror_mask += 1;
        }
        false
    }
    fn explore(&mut self) {
        let mut trail: Vec<i32> = Vec::new();
        let mut turn = 0;
        while turn < 600 && is_alive() {
            turn += 1;
            let here = cell_of(&get_position());
            if !self.known[here as usize] {
                self.known[here as usize] = true;
                self.map_objects();
            }
            if turn % 4 == 0 && get_health() * 2 < get_max_health() {
                if can_use_item(Item::GreaterHealthPotion) { use_item(Item::GreaterHealthPotion); }
                else if can_cast(Skill::Heal) { cast(Skill::Heal); }
            }
            let mut reset = false;
            for d in -1..4_i32 {
                let mut cell = here;
                if d >= 0 {
                    if !valid(here, d) { continue; }
                    cell += off_of(d);
                }
                let list = match self.at.get(&cell) { Some(v) => v.clone(), None => continue };
                for id in list {
                    if self.handled.contains(&id) { continue; }
                    match *self.kinds.get(&id).unwrap() {
                        DungeonObject::Exit => { if interact(id) { return; } }
                        DungeonObject::Key => { if interact(id) { self.handled.insert(id); reset = true; } }
                        DungeonObject::Door => { if !get_keys().is_empty() && interact(id) { self.handled.insert(id); } }
                        DungeonObject::Trap => { if get_trap_state(id) == Some(TrapState::Idle) && interact(id) { self.handled.insert(id); } }
                        _ => {}
                    }
                }
            }
            if reset {
                self.visit_gen += 1;
                trail.clear();
            }
            self.visited_at[here as usize] = self.visit_gen;
            let mut choice: i32 = -1;
            for d in 0..4 {
                if valid(here, d) && self.visited_at[(here + off_of(d)) as usize] != self.visit_gen && can_move(dir_of(d)) {
                    choice = d as i32;
                    break;
                }
            }
            if choice >= 0 {
                move(dir_of(choice));
                trail.push(3 - choice);
            } else if !trail.is_empty() {
                let back = trail.pop().unwrap();
                if can_move(dir_of(back)) { move(dir_of(back)); }
            } else if self.mechanism() {
                self.visit_gen += 1;
            } else {
                break;
            }
        }
        if get_world_type() == WorldType::Dungeon { leave_dungeon(); }
    }
}`;

export const exploreRust = (site: 'Crypt' | 'Crystal' | 'Maze', size = 5) =>
  site === 'Crypt'
    ? rustSource('    if enter_dungeon(Dungeon::Crypt) { let mut c = Crypt::new(); c.explore(); }', CRYPT)
    : rustSource(
        `${site === 'Maze' ? `    create_maze(${size});\n` : ''}    enter_dungeon(Dungeon::${site});\n    let mut ex = Explorer::new();\n    ex.explore(${site === 'Maze' ? 1 : site === 'Crystal' ? 2 : 0});`,
        EXPLORER,
      );

export const abyssRust = (difficulty: string, floors: number) =>
  rustSource(
    `    prepare();
    enter_abyss("${difficulty}");
    let mut planner = Planner::new();
    for level in 0..${floors} {
        planner.reset_floor();
        planner.run();
        if get_world_type() == WorldType::Dungeon || !is_alive() { break; }
        if level + 1 < ${floors} {
            for _ in 0..30 {
                if get_health() >= get_max_health() { break; }
                rest();
            }
            prepare();
            if !can_descend() || get_health() * 2 <= get_max_health() ||
                get_item_count(Item::GreaterHealthPotion) + get_item_count(Item::MinorHealthPotion) == 0 {
                break;
            }
            descend();
        }
    }
    if get_world_type() == WorldType::Dungeon { leave_dungeon(); }
    else { extract(); }`,
    `${RUST_ABYSS_PLANNER.replace(/^[ \t]+/gm, '')}

fn brew(recipe: Recipe, item: Item, cap: i32) {
    for _ in 0..10 {
        if get_item_count(item) >= cap || !can_craft(recipe) { break; }
        craft(recipe);
    }
}

fn prepare() {
    brew(Recipe::GreaterHealthPotion, Item::GreaterHealthPotion, 6);
    brew(Recipe::MinorHealthPotion, Item::MinorHealthPotion, 10);
    brew(Recipe::Antidote, Item::Antidote, 4);
}`,
  );
