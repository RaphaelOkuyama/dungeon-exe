import { CONFIG } from '@dungeon/engine';

const MINOTAUR = CONFIG.dungeon.minotaur;

/** Exploração do Abismo por DFS e BFS com memória de rotas, abrigo e solução de mecanismos. */
export const CSHARP_ABYSS_PLANNER = `class Explorer {
  static readonly int REC = ${MINOTAUR.recover + 5};
  static readonly int WIND = ${MINOTAUR.windup};
  static readonly int REACT = 80;
  static readonly int LIMIT = 4000;
  static readonly Direction[] DIRS = new Direction[]{North, East, South, West};
  static readonly int[] DX = new int[]{0, 1, 0, -1};
  static readonly int[] DY = new int[]{1, 0, -1, 0};
  static readonly int[] STEP = new int[]{1, 100, -1, -100};
  static readonly Skill[] SPELLS = new Skill[]{Skill.Shock, Skill.ArcaneSlash, Skill.FireBurst, Skill.FrostStrike};
  static readonly Item[] POTIONS = new Item[]{Item.GreaterHealthPotion, Item.MinorHealthPotion};

  readonly List<int> objectIds = new List<int>();
  readonly HashSet<int> seen = new HashSet<int>();
  readonly HashSet<int> walls = new HashSet<int>();
  readonly HashSet<int> held = new HashSet<int>();
  readonly HashSet<int> gone = new HashSet<int>();
  readonly HashSet<int> lava = new HashSet<int>();
  readonly HashSet<int> known = new HashSet<int>();

  readonly Dictionary<int, DungeonObject> kinds = new Dictionary<int, DungeonObject>();
  readonly Dictionary<int, int[]> places = new Dictionary<int, int[]>();
  readonly Dictionary<int, List<int>> at = new Dictionary<int, List<int>>();
  readonly Dictionary<int, List<int>> trapAt = new Dictionary<int, List<int>>();
  bool finished;
  bool crossLava;
  int turns;
  int plateMask;
  int mirrorMask;
  int runeTries;
  int lost;
  int[] lastSeen;
  int hit;
  int trapWindow = 60;
  int healAt = 50;

  static int key(int[] p) { return p[0] * 100 + p[1]; }
  static int[] step(int[] p, int d) { return new int[]{p[0] + DX[d], p[1] + DY[d]}; }
  static int distance(int[] a, int[] b) { return Math.Abs(a[0] - b[0]) + Math.Abs(a[1] - b[1]); }

  static void put(Dictionary<int, List<int>> index, int cell, int id) {
    if (!index.ContainsKey(cell)) index[cell] = new List<int>();
    List<int> ids = index[cell];
    ids.Add(id);
  }

  public Explorer() {
    int[] start = get_position();
    seen.Add(key(start));
    known.Add(key(start));
    string[] rules = get_abyss_modifiers();
    if (rules != null) foreach (string rule in rules) {
      if (rule == "Armadilhas afiadas" || rule == "Pressão crescente") trapWindow = 120;
      if (rule == "Veneno persistente" || rule == "Chão incandescente" || rule == "Pressão crescente") healAt = 65;
    }
    refresh();
  }

  void refresh() {
    foreach (int id in get_objects()) {
      if (kinds.ContainsKey(id)) continue;
      int[] p = get_object_position(id);
      DungeonObject? kind = get_object_type(id);
      if (kind == null) continue;
      kinds[id] = kind.Value;
      objectIds.Add(id);
      if (p == null) continue;
      places[id] = p;
      put(at, key(p), id);
      if (kind != DungeonObject.Trap) continue;
      int[][] cells = get_trap_cells(id);
      if (cells != null) foreach (int[] cell in cells) put(trapAt, key(cell), id);
    }
  }

  int find(int cell, DungeonObject kind) {
    List<int> ids = at.ContainsKey(cell) ? at[cell] : null;
    if (ids != null) foreach (int id in ids) if (kinds[id] == kind && !gone.Contains(id)) return id;
    return -1;
  }

  bool risky(int cell) {
    List<int> traps = trapAt.ContainsKey(cell) ? trapAt[cell] : null;
    if (traps == null) return false;
    foreach (int trap in traps) {
      if (gone.Contains(trap)) continue;
      TrapState? status = get_trap_state(trap);
      if (status == null) continue;
      if (status != TrapState.Idle) return true;
      long? next = get_trap_next_activation(trap);
      if (next != null && next - get_tick() < trapWindow) return true;
    }
    return false;
  }

  void remember(int[] p) {
    int cell = key(p);
    known.Add(cell);
    seen.Add(cell);
  }

  bool chase(int[] target) {
    int[] here = get_position();
    for (int d = 0; d < 4; d++) {
      if (distance(step(here, d), target) < distance(here, target) && can_move(DIRS[d])) {
        move(DIRS[d]);
        remember(get_position());
        return true;
      }
    }
    return false;
  }

  /** Foge na direção oposta ao golpe; se a esquiva parar em área marcada, completa com um passo lateral. */
  bool escape() {
    int[] here = get_position();
    int[] enemy = get_enemy_position(1);
    if (enemy == null) return false;
    int away = -1;
    for (int d = 0; d < 4; d++) if (enemy[0] + DX[d] == here[0] && enemy[1] + DY[d] == here[1]) away = d;
    if (away < 0) return false;
    int[][] area = get_attack_cells(1);
    int[] order = new int[]{away, (away + 1) % 4, (away + 3) % 4};
    foreach (int d in order) {
      if (!can_move(DIRS[d])) continue;
      if (!dodge(DIRS[d])) return false;
      remember(step(here, d));
      int[] p = get_position();
      remember(p);
      if (area != null) foreach (int[] cell in area) if (cell[0] == p[0] && cell[1] == p[1]) {
        int[] sides = new int[]{(d + 1) % 4, (d + 3) % 4, d};
        foreach (int side in sides) if (can_move(DIRS[side])) {
          move(DIRS[side]);
          remember(get_position());
          return true;
        }
      }
      return true;
    }
    return false;
  }

  bool punish() {
    long? impact = get_attack_impact_tick(1);
    int? gap = get_enemy_distance(1);
    if (impact == null || gap == null || gap != 1) return false;
    long left = impact.Value - get_tick();
    if (left >= 40 + REACT && can_cast(Skill.PowerStrike)) { cast(Skill.PowerStrike); return true; }
    if (left >= 100 + REACT) { attack(); return true; }
    return false;
  }

  bool heal(int percent) {
    if (get_health() * 100 >= get_max_health() * percent) return false;
    foreach (Item item in POTIONS) if (can_use_item(item)) { use_item(item); return true; }
    return false;
  }

  static bool safe(long recovery, int duration) {
    return recovery >= 0 && recovery + REC + WIND - get_tick() >= duration + REACT;
  }

  bool strike(long recovery, int? gap) {
    if (safe(recovery, 40)) {
      foreach (Skill spell in SPELLS) if (can_cast(spell)) { cast(spell); return true; }
      if (gap != null && gap <= 1) {
        if (can_cast(Skill.PowerStrike)) { cast(Skill.PowerStrike); return true; }
        if (safe(recovery, 100)) { attack(); return true; }
      }
    }
    return false;
  }

  void fight() {
    long recovery = -1;
    while (true) {
      Behavior? behavior = get_enemy_behavior(1);
      if (behavior == Behavior.Defeated) return;
      if (behavior == null) {
        if (++lost > 12) return;
        if (lastSeen == null) wait(20);
        else if (!chase(lastSeen)) wait(10);
        continue;
      }
      lastSeen = get_enemy_position(1);
      lost = 0;
      if (behavior == Behavior.Telegraphing) {
        recovery = -1;
        if (!punish() && !escape() && can_cast(Skill.Guard)) cast(Skill.Guard);
        continue;
      }
      int? gap = get_enemy_distance(1);
      if (behavior == Behavior.Recovering && recovery < 0) recovery = get_tick();
      if (heal(45)) continue;
      if (behavior == Behavior.Recovering && strike(recovery, gap)) continue;
      if (gap != null && gap > 1) {
        int[] enemy = get_enemy_position(1);
        if (enemy != null && chase(enemy)) continue;
      }
      wait(2);
    }
  }

  void care() {
    if (has_effect(Effect.Poisoned) && can_use_item(Item.Antidote)) use_item(Item.Antidote);
    else if (!heal(healAt) && get_health() * 100 < get_max_health() * healAt && can_cast(Skill.Heal)) cast(Skill.Heal);
  }

  /** Sai da linha de uma armadilha antes de planejar: pensar também gasta ticks. */
  void shelter() {
    if (trapAt.ContainsKey(key(get_position()))) reach(null);
    care();
  }

  int[] go(int d) {
    care();
    int here = key(get_position());
    int next = here + STEP[d];
    for (int k = 0; k < 40 && risky(next) && !risky(here); k++) wait(5);
    move(DIRS[d]);
    int[] p = get_position();
    int cell = key(p);
    if (cell == here) { held.Add(next); return p; }
    if (!seen.Contains(cell)) refresh();
    remember(p);
    return p;
  }

  bool use(int id) {
    if (!interact(id)) return false;
    DungeonObject kind = kinds[id];
    if (kind == DungeonObject.Key || kind == DungeonObject.Chest) gone.Add(id);
    if (kind == DungeonObject.Entry || kind == DungeonObject.Exit) finished = true;
    held.Clear();
    return true;
  }

  void handle() {
    if (get_enemies().Length > 0) fight();
    int here = key(get_position());
    for (int d = -1; d < 4; d++) {
      int cell = d < 0 ? here : here + STEP[d];
      List<int> ids = at.ContainsKey(cell) ? at[cell] : null;
      if (ids == null) continue;
      foreach (int id in ids) {
        if (gone.Contains(id)) continue;
        DungeonObject kind = kinds[id];
        if (kind == DungeonObject.Key || kind == DungeonObject.Chest) use(id);
        else if (kind == DungeonObject.Exit && use(id)) return;
        else if (kind == DungeonObject.Trap && get_trap_state(id) == TrapState.Idle) { interact(id); gone.Add(id); }
      }
    }
  }

  bool openWay(int d, int next) {
    int door = find(next, DungeonObject.Door);
    if (door >= 0) {
      Dictionary<string, object> info = get_object_info(door);
      if (info != null && ((bool)info["open"] == (false)) && (((bool)info["locked"] == (false)) || get_keys().Length > 0)) use(door);
      return can_move(DIRS[d]);
    }
    if (find(next, DungeonObject.Gate) < 0) return false;
    for (int k = 0; k < 12 && !can_move(DIRS[d]) && !risky(key(get_position())); k++) wait(15);
    return can_move(DIRS[d]);
  }

  void explore() {
    Stack<int> back = new Stack<int>();
    while (turns++ < LIMIT && !finished) {
      if (get_world_type() != WorldType.Dungeon) { finished = true; return; }
      handle();
      if (finished) return;

      int here = key(get_position());
      bool moved = false;
      for (int d = 0; d < 4 && !moved; d++) {
        int next = here + STEP[d];
        if (seen.Contains(next) || walls.Contains(next)) continue;
        bool open = can_move(DIRS[d]);
        if (!open && at.ContainsKey(next)) open = openWay(d, next);
        if (get_world_type() != WorldType.Dungeon) { finished = true; return; }
        if (!open) {
          if (at.ContainsKey(next) || get_tile_type(DIRS[d]) != Tile.Wall) held.Add(next);
          else walls.Add(next);
          continue;
        }
        if (!crossLava && get_tile_type(DIRS[d]) == Tile.Lava) { seen.Add(next); lava.Add(next); continue; }
        int cell = key(go(d));
        if (cell == here) continue;
        seen.Add(next);
        back.Push(cell == next ? (d + 2) % 4 : -1);
        moved = true;
      }
      if (moved) continue;
      if (back.Count == 0) return;
      int d = back.Pop();
      if (d >= 0) go(d);
    }
  }

  /** Sem alvos, qualquer célula fora das armadilhas serve de abrigo. */
  bool arrived(HashSet<int> targets, int cell) {
    return targets == null ? !trapAt.ContainsKey(cell) : targets.Contains(cell);
  }

  /** BFS sobre o mapa conhecido. Devolve de onde cada célula foi alcançada e para em hit, se houver alvo. */
Dictionary<int, int> flood(HashSet<int> targets) {
    int start = key(get_position());
    Dictionary<int,int> previous = new Dictionary<int,int>();
    Queue<int> queue = new Queue<int>();
    previous[start] = start;
    queue.Enqueue(start);
    hit = -1;
    while (queue.Count > 0) {
      int current = queue.Dequeue();
      if (arrived(targets, current)) { hit = current; break; }
      foreach (int delta in STEP) {
        int cell = current + delta;
        if (!known.Contains(cell) || previous.ContainsKey(cell) || held.Contains(cell)) continue;
        previous[cell] = current;
        queue.Enqueue(cell);
      }
    }
    return previous;
  }

  List<int> route(HashSet<int> targets) {
    Dictionary<int,int> previous = flood(targets);
    if (hit < 0) return null;
    List<int> path = new List<int>();
    Stack<int> trail = new Stack<int>();
    int cell = hit;
    while (previous[cell] != cell) {
      trail.Push(cell);
      cell = previous[cell];
    }
    while (trail.Count > 0) path.Add(trail.Pop());
    return path;
  }

  bool reach(HashSet<int> targets) {
    for (int k = 0; k < 6; k++) {
      if (arrived(targets, key(get_position()))) return true;
      List<int> path = route(targets);
      if (path == null) return false;
      int here = key(get_position());
      foreach (int next in path) {
        int d = 0;
        while (d < 4 && here + STEP[d] != next) d++;
        if (d == 4 || key(go(d)) != next) break;
        here = next;
      }
    }
    return arrived(targets, key(get_position()));
  }

  HashSet<int> near(int[] p) {
    HashSet<int> cells = new HashSet<int>();
    int cell = key(p);
    if (known.Contains(cell)) cells.Add(cell);
    foreach (int delta in STEP) if (known.Contains(cell + delta)) cells.Add(cell + delta);
    return cells;
  }

  HashSet<int> frontier() {
    HashSet<int> cells = new HashSet<int>();
    foreach (int cell in known) foreach (int delta in STEP) {
      int next = cell + delta;
      if (!seen.Contains(next) && !walls.Contains(next) && !held.Contains(next)) { cells.Add(cell); break; }
    }
    return cells;
  }

  List<int> all(DungeonObject kind) {
    List<int> ids = new List<int>();
    foreach (int id in objectIds) if (kinds[id] == kind) ids.Add(id);
    return ids;
  }

  bool pressed(int plate) {
    Dictionary<string, object> info = get_object_info(plate);
    return info != null && ((bool)info["pressed"] == (true));
  }

  /** Tenta cada combinação duas vezes: o caminho até uma placa pode pisar em outra. */
  bool pressPlates() {
    List<int> plates = all(DungeonObject.Plate);
    int n = plates.Count;
    if (n == 0 || n > 4 || plateMask >= 2 << n) return false;
    plateMask++;
    bool wrong = true;
    for (int k = 0; k < 3 && wrong; k++) {
      wrong = false;
      for (int i = 0; i < n; i++) {
        int id = plates[i];
        if (pressed(id) == ((plateMask >> i & 1) == 1)) continue;
        wrong = true;
        int[] p = places[id];
        if (key(get_position()) == key(p)) {
          for (int d = 0; d < 4; d++) {
            int cell = key(p) + STEP[d];
            if (known.Contains(cell) && !at.ContainsKey(cell)) { go(d); break; }
          }
        }
        HashSet<int> spot = new HashSet<int>();
        spot.Add(key(p));
        reach(spot);
      }
    }
    held.Clear();
    return true;
  }

  bool solveRunes() {
    List<int> runes = all(DungeonObject.Rune);
    if (runes.Count < 3 || runeTries >= 2) return false;
    runeTries++;
    for (int glyph = 1; glyph <= runes.Count; glyph++) foreach (int id in runes) {
      Dictionary<string, object> info = get_object_info(id);
      if (info != null && ((int)info["glyph"] == (glyph)) && ((bool)info["active"] == (false)) && reach(near(places[id]))) interact(id);
    }
    held.Clear();
    return true;
  }

  bool solveMirrors() {
    foreach (int id in all(DungeonObject.Receiver)) {
      Dictionary<string, object> info = get_object_info(id);
      if (info != null && ((bool)info["lit"] == (true))) return false;
    }
    List<int> mirrors = all(DungeonObject.Mirror);
    int n = mirrors.Count;
    if (n == 0 || n > 4 || mirrorMask + 1 >= 1 << n) return false;
    mirrorMask++;
    for (int i = 0; i < n; i++) {
      int id = mirrors[i];
      Dictionary<string, object> info = get_object_info(id);
      if (info != null && !((int)info["angle"] == (mirrorMask >> i & 1)) && reach(near(places[id]))) interact(id);
    }
    held.Clear();
    return true;
  }

  bool errand() {
    Dictionary<int,int> reached = flood(new HashSet<int>());
    foreach (int id in objectIds) {
      int[] p = places.ContainsKey(id) ? places[id] : null;
      if (gone.Contains(id) || p == null) continue;
      DungeonObject kind = kinds[id];
      if (kind != DungeonObject.Key && kind != DungeonObject.Door && kind != DungeonObject.Exit) continue;
      int cell = key(p);
      bool close = reached.ContainsKey(cell);
      for (int d = 0; d < 4 && !close; d++) close = reached.ContainsKey(cell + STEP[d]);
      if (!close) continue;
      if ((kind == DungeonObject.Key || kind == DungeonObject.Exit) && reach(near(p)) && use(id)) return true;
      if (kind == DungeonObject.Door && get_keys().Length > 0 && reach(near(p))) { held.Clear(); return true; }
    }
    return false;
  }

  public void run() {
    for (int round = 0; round < 40 && !finished; round++) {
      explore();
      if (finished || get_world_type() != WorldType.Dungeon) return;
      shelter();
      if (errand()) continue;
      HashSet<int> open = frontier();
      if (open.Count > 0 && reach(open)) continue;
      if (solveMirrors() || solveRunes() || pressPlates()) continue;
      if (held.Count > 0) { wait(50); held.Clear(); }
      else if (!crossLava && lava.Count > 0) {
        crossLava = true;
        foreach (int cell in lava) seen.Remove(cell);
      } else return;
    }
  }
}`;
