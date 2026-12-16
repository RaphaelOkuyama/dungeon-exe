import { CONFIG } from '@dungeon/engine';

const MINOTAUR = CONFIG.dungeon.minotaur;

/**
 * Planejador do Abismo em Rust seguro (struct Planner com &mut self, sem estado global mutável).
 * Porte fiel do planejador Go/C/C++ com a mesma lógica de DFS/BFS, abrigo e mecanismos.
 */
export const RUST_ABYSS_PLANNER = `const REC: i64 = ${MINOTAUR.recover + 5};
const WIND: i64 = ${MINOTAUR.windup};
const REACT: i64 = 80;
const LIMIT: i32 = 4000;
const K: usize = 3600;
const IDS: usize = 512;

fn dir_of(d: i32) -> Direction {
    if d == 0 { North } else if d == 1 { East } else if d == 2 { South } else { West }
}
fn dx_of(d: i32) -> i32 {
    if d == 1 { 1 } else if d == 3 { -1 } else { 0 }
}
fn dy_of(d: i32) -> i32 {
    if d == 0 { 1 } else if d == 2 { -1 } else { 0 }
}
fn step_of(d: i32) -> i32 {
    if d == 0 { 1 } else if d == 1 { 100 } else if d == 2 { -1 } else { -100 }
}
fn key_xy(x: i32, y: i32) -> usize { (x * 100 + y + 101) as usize }
fn key_pt(p: &Vec<i32>) -> usize { key_xy(p[0], p[1]) }
fn here_cell() -> usize { key_pt(&get_position()) }
fn dist(ax: i32, ay: i32, bx: i32, by: i32) -> i32 { (ax - bx).abs() + (ay - by).abs() }

fn flag_of(info: &HashMap<String, Value>, name: &str) -> bool {
    if let Some(v) = info.get(&name.to_string()) {
        return v.is_bool() && v.as_bool();
    }
    false
}
fn num_of(info: &HashMap<String, Value>, name: &str) -> i32 {
    if let Some(v) = info.get(&name.to_string()) {
        return if v.is_int() { v.as_int() } else { 0 };
    }
    0
}

struct Planner {
    gen: i32,
    at: HashMap<usize, Vec<i32>>,
    trap_at: HashMap<usize, Vec<i32>>,
    seen: Vec<i32>,
    walls: Vec<i32>,
    lava: Vec<i32>,
    known: Vec<i32>,
    held: Vec<i32>,
    held_gen: i32,
    held_count: i32,
    known_list: Vec<usize>,
    lava_list: Vec<usize>,
    typed: Vec<i32>,
    gone: Vec<i32>,
    placed: Vec<i32>,
    px: Vec<i32>,
    py: Vec<i32>,
    object_ids: Vec<i32>,
    kinds: Vec<DungeonObject>,
    finished: bool,
    cross_lava: bool,
    has_last_seen: bool,
    turns: i32,
    plate_mask: i32,
    mirror_mask: i32,
    rune_tries: i32,
    lost: i32,
    hit: i32,
    last_x: i32,
    last_y: i32,
    trap_window: i64,
    heal_at: i32,
    tgt: Vec<i32>,
    tgt_gen: i32,
    tgt_nil: bool,
    prev_at: Vec<i32>,
    prev: Vec<usize>,
    prev_gen: i32,
    queue: Vec<usize>,
    reached_at: Vec<i32>,
    reached_gen: i32,
}

impl Planner {
    fn new() -> Planner {
        Planner {
            gen: 0,
            at: HashMap::new(),
            trap_at: HashMap::new(),
            seen: vec![0; K],
            walls: vec![0; K],
            lava: vec![0; K],
            known: vec![0; K],
            held: vec![0; K],
            held_gen: 1,
            held_count: 0,
            known_list: Vec::new(),
            lava_list: Vec::new(),
            typed: vec![0; IDS],
            gone: vec![0; IDS],
            placed: vec![0; IDS],
            px: vec![0; IDS],
            py: vec![0; IDS],
            object_ids: Vec::new(),
            kinds: vec![DungeonObject::Exit; IDS],
            finished: false,
            cross_lava: false,
            has_last_seen: false,
            turns: 0,
            plate_mask: 0,
            mirror_mask: 0,
            rune_tries: 0,
            lost: 0,
            hit: -1,
            last_x: 0,
            last_y: 0,
            trap_window: 60,
            heal_at: 50,
            tgt: vec![0; K],
            tgt_gen: 1,
            tgt_nil: false,
            prev_at: vec![0; K],
            prev: vec![0; K],
            prev_gen: 1,
            queue: Vec::new(),
            reached_at: vec![0; K],
            reached_gen: 1,
        }
    }

    fn reset_floor(&mut self) {
        self.gen += 1;
        self.clear_held();
        self.at.clear();
        self.trap_at.clear();
        self.object_ids.clear();
        self.known_list.clear();
        self.lava_list.clear();
        self.finished = false;
        self.cross_lava = false;
        self.has_last_seen = false;
        self.turns = 0;
        self.plate_mask = 0;
        self.mirror_mask = 0;
        self.rune_tries = 0;
        self.lost = 0;
        self.hit = -1;
        self.trap_window = 60;
        self.heal_at = 50;
        self.remember(here_cell());
        for rule in get_abyss_modifiers() {
            if rule == "Armadilhas afiadas" || rule == "Pressão crescente" { self.trap_window = 120; }
            if rule == "Veneno persistente" || rule == "Chão incandescente" || rule == "Pressão crescente" { self.heal_at = 65; }
        }
        self.refresh();
    }

    fn is_held(&self, c: usize) -> bool { self.held[c] == self.held_gen }
    fn hold(&mut self, c: usize) {
        if self.held[c] == self.held_gen { return; }
        self.held[c] = self.held_gen;
        self.held_count += 1;
    }
    fn clear_held(&mut self) {
        self.held_gen += 1;
        self.held_count = 0;
    }
    fn targets(&mut self, nil: bool) {
        self.tgt_nil = nil;
        self.tgt_gen += 1;
    }
    fn place(&self, id: i32) -> usize { key_xy(self.px[id as usize], self.py[id as usize]) }

    fn add_at(&mut self, c: usize, id: i32) {
        if let Some(v) = self.at.get(&c) {
            let mut list = v.clone();
            list.push(id);
            self.at.insert(c, list);
        } else {
            self.at.insert(c, vec![id]);
        }
    }
    fn add_trap(&mut self, c: usize, id: i32) {
        if let Some(v) = self.trap_at.get(&c) {
            let mut list = v.clone();
            list.push(id);
            self.trap_at.insert(c, list);
        } else {
            self.trap_at.insert(c, vec![id]);
        }
    }

    fn refresh(&mut self) {
        for id in get_objects() {
            if self.typed[id as usize] == self.gen { continue; }
            let p = get_object_position(id);
            let kind = match get_object_type(id) {
                Some(k) => k,
                None => continue,
            };
            self.typed[id as usize] = self.gen;
            self.kinds[id as usize] = kind;
            self.object_ids.push(id);
            if p.is_empty() { continue; }
            self.placed[id as usize] = self.gen;
            self.px[id as usize] = p[0];
            self.py[id as usize] = p[1];
            self.add_at(key_pt(&p), id);
            if kind != DungeonObject::Trap { continue; }
            for cell in get_trap_cells(id) {
                self.add_trap(key_pt(&cell), id);
            }
        }
    }

    fn remember(&mut self, c: usize) {
        if self.known[c] != self.gen {
            self.known[c] = self.gen;
            self.known_list.push(c);
        }
        self.seen[c] = self.gen;
    }

    fn find_kind(&self, cell: usize, kind: DungeonObject) -> i32 {
        if let Some(list) = self.at.get(&cell) {
            for id in list {
                if self.kinds[*id as usize] == kind && self.gone[*id as usize] != self.gen {
                    return *id;
                }
            }
        }
        -1
    }

    fn risky(&self, cell: usize) -> bool {
        if let Some(list) = self.trap_at.get(&cell) {
            for trap in list {
                if self.gone[*trap as usize] == self.gen { continue; }
                let status = match get_trap_state(*trap) {
                    Some(s) => s,
                    None => continue,
                };
                if status != TrapState::Idle { return true; }
                if let Some(next) = get_trap_next_activation(*trap) {
                    if next - get_tick() < self.trap_window { return true; }
                }
            }
        }
        false
    }

    fn chase(&mut self, tx: i32, ty: i32) -> bool {
        let h = get_position();
        for d in 0..4 {
            if dist(h[0] + dx_of(d), h[1] + dy_of(d), tx, ty) < dist(h[0], h[1], tx, ty) && can_move(dir_of(d)) {
                move(dir_of(d));
                self.remember(here_cell());
                return true;
            }
        }
        false
    }

    fn escape(&mut self) -> bool {
        let h = get_position();
        let enemy = get_enemy_position(1);
        if enemy.is_empty() { return false; }
        let mut away: i32 = -1;
        for d in 0..4 {
            if enemy[0] + dx_of(d) == h[0] && enemy[1] + dy_of(d) == h[1] { away = d as i32; }
        }
        if away < 0 { return false; }
        let area = get_attack_cells(1);
        let order = [away, (away + 1) % 4, (away + 3) % 4];
        for d in order {
            if !can_move(dir_of(d)) { continue; }
            if !dodge(dir_of(d)) { return false; }
            self.remember(key_xy(h[0] + dx_of(d), h[1] + dy_of(d)));
            let p = get_position();
            self.remember(key_pt(&p));
            for c in &area {
                if c[0] != p[0] || c[1] != p[1] { continue; }
                let sides = [(d + 1) % 4, (d + 3) % 4, d];
                for s in sides {
                    if can_move(dir_of(s)) {
                        move(dir_of(s));
                        self.remember(here_cell());
                        return true;
                    }
                }
            }
            return true;
        }
        false
    }

    fn punish(&self) -> bool {
        let impact = match get_attack_impact_tick(1) { Some(v) => v, None => return false };
        let gap = match get_enemy_distance(1) { Some(v) => v, None => return false };
        if gap != 1 { return false; }
        let left = impact - get_tick();
        if left >= 40 + REACT && can_cast(Skill::PowerStrike) { cast(Skill::PowerStrike); return true; }
        if left >= 100 + REACT { attack(); return true; }
        false
    }

    fn heal_pot(&self, percent: i32) -> bool {
        if get_health() * 100 >= get_max_health() * percent { return false; }
        if can_use_item(Item::GreaterHealthPotion) { use_item(Item::GreaterHealthPotion); return true; }
        if can_use_item(Item::MinorHealthPotion) { use_item(Item::MinorHealthPotion); return true; }
        false
    }

    fn safe_window(&self, recovery: i64, duration: i64) -> bool {
        recovery >= 0 && recovery + REC + WIND - get_tick() >= duration + REACT
    }

    fn strike(&self, recovery: i64, gap: i32, known: bool) -> bool {
        if !self.safe_window(recovery, 40) { return false; }
        let spells = [Skill::Shock, Skill::ArcaneSlash, Skill::FireBurst, Skill::FrostStrike];
        for sp in spells {
            if can_cast(sp) { cast(sp); return true; }
        }
        if known && gap <= 1 {
            if can_cast(Skill::PowerStrike) { cast(Skill::PowerStrike); return true; }
            if self.safe_window(recovery, 100) { attack(); return true; }
        }
        false
    }

    fn fight(&mut self) {
        let mut recovery: i64 = -1;
        loop {
            let seen = get_enemy_behavior(1);
            let ok = seen.is_some();
            let behavior = seen.unwrap_or(Behavior::Defeated);
            if ok && behavior == Behavior::Defeated { return; }
            if !ok {
                self.lost += 1;
                if self.lost > 12 { return; }
                if !self.has_last_seen { wait(20); }
                else if !self.chase(self.last_x, self.last_y) { wait(10); }
                continue;
            }
            let last = get_enemy_position(1);
            self.has_last_seen = !last.is_empty();
            if self.has_last_seen {
                self.last_x = last[0];
                self.last_y = last[1];
            }
            self.lost = 0;
            if behavior == Behavior::Telegraphing {
                recovery = -1;
                if !self.punish() && !self.escape() && can_cast(Skill::Guard) { cast(Skill::Guard); }
                continue;
            }
            let measured = get_enemy_distance(1);
            let known = measured.is_some();
            let gap = measured.unwrap_or(0);
            if behavior == Behavior::Recovering && recovery < 0 { recovery = get_tick(); }
            if self.heal_pot(45) { continue; }
            if behavior == Behavior::Recovering && self.strike(recovery, gap, known) { continue; }
            if known && gap > 1 {
                let enemy = get_enemy_position(1);
                if !enemy.is_empty() && self.chase(enemy[0], enemy[1]) { continue; }
            }
            wait(2);
        }
    }

    fn care(&self) {
        if has_effect(Effect::Poisoned) && can_use_item(Item::Antidote) {
            use_item(Item::Antidote);
        } else if !self.heal_pot(self.heal_at) && get_health() * 100 < get_max_health() * self.heal_at && can_cast(Skill::Heal) {
            cast(Skill::Heal);
        }
    }

    fn shelter(&mut self) {
        if self.trap_at.contains_key(&here_cell()) {
            self.targets(true);
            self.reach();
        }
        self.care();
    }

    fn walk(&mut self, d: i32) -> usize {
        self.care();
        let h = here_cell();
        let next = (h as i32 + step_of(d)) as usize;
        let mut k = 0;
        while k < 40 && self.risky(next) && !self.risky(h) {
            wait(5);
            k += 1;
        }
        move(dir_of(d));
        let cell = here_cell();
        if cell == h {
            self.hold(next);
            return cell;
        }
        if self.seen[cell] != self.gen { self.refresh(); }
        self.remember(cell);
        cell
    }

    fn use_obj(&mut self, id: i32) -> bool {
        if !interact(id) { return false; }
        match self.kinds[id as usize] {
            DungeonObject::Key | DungeonObject::Chest => { self.gone[id as usize] = self.gen; }
            DungeonObject::Entry | DungeonObject::Exit => { self.finished = true; }
            _ => {}
        }
        self.clear_held();
        true
    }

    fn handle(&mut self) {
        if !get_enemies().is_empty() { self.fight(); }
        let h = here_cell();
        for d in -1..4_i32 {
            let cell = if d >= 0 { (h as i32 + step_of(d)) as usize } else { h };
            let list = match self.at.get(&cell) {
                Some(v) => v.clone(),
                None => continue,
            };
            for id in list {
                if self.gone[id as usize] == self.gen { continue; }
                match self.kinds[id as usize] {
                    DungeonObject::Key | DungeonObject::Chest => { self.use_obj(id); }
                    DungeonObject::Exit => { if self.use_obj(id) { return; } }
                    DungeonObject::Trap => {
                        if get_trap_state(id) == Some(TrapState::Idle) {
                            interact(id);
                            self.gone[id as usize] = self.gen;
                        }
                    }
                    _ => {}
                }
            }
        }
    }

    fn open_way(&mut self, d: i32, next: usize) -> bool {
        let door = self.find_kind(next, DungeonObject::Door);
        if door >= 0 {
            let info = get_object_info(door);
            if !info.is_empty() && !flag_of(&info, "open") && (!flag_of(&info, "locked") || !get_keys().is_empty()) {
                self.use_obj(door);
            }
            return can_move(dir_of(d));
        }
        if self.find_kind(next, DungeonObject::Gate) < 0 { return false; }
        let mut k = 0;
        while k < 12 && !can_move(dir_of(d)) && !self.risky(here_cell()) {
            wait(15);
            k += 1;
        }
        can_move(dir_of(d))
    }

    fn explore(&mut self) {
        let mut back: Vec<i32> = Vec::new();
        while self.turns < LIMIT && !self.finished {
            self.turns += 1;
            if get_world_type() != WorldType::Dungeon {
                self.finished = true;
                return;
            }
            self.handle();
            if self.finished { return; }
            let h = here_cell();
            let mut moved = false;
            for d in 0..4 {
                if moved { break; }
                let next = (h as i32 + step_of(d)) as usize;
                if self.seen[next] == self.gen || self.walls[next] == self.gen { continue; }
                let mut open = can_move(dir_of(d));
                if !open && self.at.contains_key(&next) { open = self.open_way(d, next); }
                if get_world_type() != WorldType::Dungeon {
                    self.finished = true;
                    return;
                }
                if !open {
                    if self.at.contains_key(&next) || get_tile_type(dir_of(d)) != Tile::Wall { self.hold(next); }
                    else { self.walls[next] = self.gen; }
                    continue;
                }
                if !self.cross_lava && get_tile_type(dir_of(d)) == Tile::Lava {
                    self.seen[next] = self.gen;
                    if self.lava[next] != self.gen {
                        self.lava[next] = self.gen;
                        self.lava_list.push(next);
                    }
                    continue;
                }
                let cell = self.walk(d);
                if cell == h { continue; }
                self.seen[next] = self.gen;
                back.push(if cell == next { ((d + 2) % 4) as i32 } else { -1 });
                moved = true;
            }
            if moved { continue; }
            if back.is_empty() { return; }
            let d = back.pop().unwrap();
            if d >= 0 { self.walk(d); }
        }
    }

    fn arrived(&self, cell: usize) -> bool {
        if self.tgt_nil { !self.trap_at.contains_key(&cell) } else { self.tgt[cell] == self.tgt_gen }
    }

    fn flood(&mut self) {
        let start = here_cell();
        self.prev_gen += 1;
        self.prev_at[start] = self.prev_gen;
        self.prev[start] = start;
        self.queue.clear();
        self.queue.push(start);
        self.hit = -1;
        let mut head: usize = 0;
        while head < self.queue.len() {
            let current = self.queue[head];
            head += 1;
            if self.arrived(current) {
                self.hit = current as i32;
                break;
            }
            for d in 0..4 {
                let cell = (current as i32 + step_of(d)) as usize;
                if self.known[cell] != self.gen || self.prev_at[cell] == self.prev_gen || self.is_held(cell) { continue; }
                self.prev_at[cell] = self.prev_gen;
                self.prev[cell] = current;
                self.queue.push(cell);
            }
        }
    }

    fn reach(&mut self) -> bool {
        for _ in 0..6 {
            if self.arrived(here_cell()) { return true; }
            self.flood();
            if self.hit < 0 { return false; }
            let mut trail: Vec<usize> = Vec::new();
            let mut cell = self.hit as usize;
            while self.prev[cell] != cell {
                trail.push(cell);
                cell = self.prev[cell];
            }
            if trail.is_empty() { return false; }
            let mut h = here_cell();
            let mut i = trail.len();
            while i > 0 {
                i -= 1;
                let next = trail[i];
                let mut d = 0;
                while d < 4 && (h as i32 + step_of(d)) as usize != next { d += 1; }
                if d == 4 || self.walk(d) != next { break; }
                h = next;
            }
        }
        self.arrived(here_cell())
    }

    fn reach_near(&mut self, id: i32) -> bool {
        let cell = self.place(id);
        self.targets(false);
        if self.known[cell] == self.gen { self.tgt[cell] = self.tgt_gen; }
        for d in 0..4 {
            let n = (cell as i32 + step_of(d)) as usize;
            if self.known[n] == self.gen { self.tgt[n] = self.tgt_gen; }
        }
        self.reach()
    }

    fn frontier(&mut self) -> i32 {
        let mut n = 0;
        self.targets(false);
        for i in 0..self.known_list.len() {
            let cell = self.known_list[i];
            for d in 0..4 {
                let next = (cell as i32 + step_of(d)) as usize;
                if self.seen[next] != self.gen && self.walls[next] != self.gen && !self.is_held(next) {
                    self.tgt[cell] = self.tgt_gen;
                    n += 1;
                    break;
                }
            }
        }
        n
    }

    fn all_kind(&self, kind: DungeonObject) -> Vec<i32> {
        let mut out: Vec<i32> = Vec::new();
        for id in &self.object_ids {
            if self.kinds[*id as usize] == kind { out.push(*id); }
        }
        out
    }

    fn press_plates(&mut self) -> bool {
        let ids = self.all_kind(DungeonObject::Plate);
        let n = ids.len();
        if n == 0 || n > 4 || self.plate_mask >= (2 << n) { return false; }
        self.plate_mask += 1;
        let mut wrong = true;
        let mut k = 0;
        while k < 3 && wrong {
            k += 1;
            wrong = false;
            for i in 0..n {
                let id = ids[i];
                if flag_of(&get_object_info(id), "pressed") == (((self.plate_mask >> (i as i32)) & 1) == 1) { continue; }
                wrong = true;
                let p = self.place(id);
                if here_cell() == p {
                    for d in 0..4 {
                        let cell = (p as i32 + step_of(d)) as usize;
                        if self.known[cell] == self.gen && !self.at.contains_key(&cell) {
                            self.walk(d);
                            break;
                        }
                    }
                }
                self.targets(false);
                self.tgt[p] = self.tgt_gen;
                self.reach();
            }
        }
        self.clear_held();
        true
    }

    fn solve_runes(&mut self) -> bool {
        let ids = self.all_kind(DungeonObject::Rune);
        let n = ids.len() as i32;
        if n < 3 || self.rune_tries >= 2 { return false; }
        self.rune_tries += 1;
        for glyph in 1..=n {
            for id in &ids {
                let info = get_object_info(*id);
                if !info.is_empty() && num_of(&info, "glyph") == glyph && !flag_of(&info, "active") && self.reach_near(*id) {
                    interact(*id);
                }
            }
        }
        self.clear_held();
        true
    }

    fn solve_mirrors(&mut self) -> bool {
        for id in self.all_kind(DungeonObject::Receiver) {
            if flag_of(&get_object_info(id), "lit") { return false; }
        }
        let ids = self.all_kind(DungeonObject::Mirror);
        let n = ids.len();
        if n == 0 || n > 4 || self.mirror_mask + 1 >= (1 << n) { return false; }
        self.mirror_mask += 1;
        for i in 0..n {
            let id = ids[i];
            let info = get_object_info(id);
            if !info.is_empty() && num_of(&info, "angle") != ((self.mirror_mask >> (i as i32)) & 1) && self.reach_near(id) {
                interact(id);
            }
        }
        self.clear_held();
        true
    }

    fn errand(&mut self) -> bool {
        self.targets(false);
        self.flood();
        self.reached_gen += 1;
        for c in &self.queue { self.reached_at[*c] = self.reached_gen; }
        let ids = self.object_ids.clone();
        for id in ids {
            if self.gone[id as usize] == self.gen || self.placed[id as usize] != self.gen { continue; }
            let kind = self.kinds[id as usize];
            if kind != DungeonObject::Key && kind != DungeonObject::Door && kind != DungeonObject::Exit { continue; }
            let cell = self.place(id);
            let mut close = self.reached_at[cell] == self.reached_gen;
            for d in 0..4 {
                if close { break; }
                let n = (cell as i32 + step_of(d)) as usize;
                close = self.reached_at[n] == self.reached_gen;
            }
            if !close { continue; }
            if (kind == DungeonObject::Key || kind == DungeonObject::Exit) && self.reach_near(id) && self.use_obj(id) { return true; }
            if kind == DungeonObject::Door && !get_keys().is_empty() && self.reach_near(id) { self.clear_held(); return true; }
        }
        false
    }

    fn run(&mut self) {
        for _ in 0..40 {
            if self.finished { break; }
            self.explore();
            if self.finished || get_world_type() != WorldType::Dungeon { return; }
            self.shelter();
            if self.errand() { continue; }
            if self.frontier() > 0 && self.reach() { continue; }
            if self.solve_mirrors() || self.solve_runes() || self.press_plates() { continue; }
            if self.held_count > 0 {
                wait(50);
                self.clear_held();
            } else if !self.cross_lava && !self.lava_list.is_empty() {
                self.cross_lava = true;
                for i in 0..self.lava_list.len() { self.seen[self.lava_list[i]] = 0; }
            } else {
                return;
            }
        }
    }
}`;
