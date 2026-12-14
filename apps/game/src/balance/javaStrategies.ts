import { CONFIG } from '@dungeon/engine';
import { javaSource } from '@dungeon/scripting';

const MINOTAUR = CONFIG.dungeon.minotaur;
type Goal = 'exit' | 'map' | 'chest' | 'abyss';

/**
 * Explorador do Paladino. Um objeto `Explorer` guarda o mapa conhecido: DFS com pilha de retorno para o
 * desconhecido, BFS sobre células vistas para chaves, portas, fronteiras e retorno, placas por paridade,
 * runas por glifo, espelhos por máscara e duelo com o Minotauro só nas janelas seguras.
 * `goal`: sair pela saída, mapear 35 células e voltar, buscar o baú e voltar, ou descer um andar do Abismo.
 */
const explorer = (goal: Goal) => {
  const abyss = goal === 'abyss';
  const exits = goal === 'exit' || abyss;
  return `class Explorer {
    static final int REC = ${MINOTAUR.recover + 5};
    static final int WIND = ${MINOTAUR.windup};
    static final int REACT = 80;
    static final int LIMIT = ${abyss ? 4000 : 3000};
    static final Direction[] DIRS = {North, East, South, West};
    static final int[] DX = {0, 1, 0, -1};
    static final int[] DY = {1, 0, -1, 0};
    // Célula codificada como x * 100 + y: vizinho é uma soma, sem criar vetor.
    static final int[] STEP = {1, 100, -1, -100};
    static final Skill[] SPELLS = {Skill.Shock, Skill.ArcaneSlash, Skill.FireBurst, Skill.FrostStrike};
    static final Item[] POTIONS = {Item.GreaterHealthPotion, Item.MinorHealthPotion};

    final Set<Integer> seen = new HashSet<>();
    final Set<Integer> walls = new HashSet<>();
    final Set<Integer> held = new HashSet<>();
    final Set<Integer> gone = new HashSet<>();
    final Set<Integer> lava = new HashSet<>();
    final Set<Integer> known = new HashSet<>();
    final Map<Integer, DungeonObject> kinds = new LinkedHashMap<>();
    final Map<Integer, int[]> places = new HashMap<>();
    final Map<Integer, List<Integer>> at = new HashMap<>();
    final Map<Integer, List<Integer>> trapAt = new HashMap<>();
${goal === 'map' ? '    final Set<Integer> mapped = new HashSet<>();\n' : ''}    boolean chest;
    boolean out;
${goal === 'exit' ? '    boolean found;\n' : ''}    boolean crossLava;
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
    static int distance(int[] a, int[] b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]); }

    static void put(Map<Integer, List<Integer>> index, int cell, int id) {
        List<Integer> ids = index.get(cell);
        if (ids == null) { ids = new ArrayList<>(); index.put(cell, ids); }
        ids.add(id);
    }

    Explorer() {
        int[] start = get_position();
        seen.add(key(start));
        known.add(key(start));
${
  abyss
    ? `        String[] rules = get_abyss_modifiers();
        if (rules != null) for (String rule : rules) {
            if (rule.equals("Armadilhas afiadas") || rule.equals("Pressão crescente")) trapWindow = 120;
            if (rule.equals("Veneno persistente") || rule.equals("Chão incandescente") || rule.equals("Pressão crescente")) healAt = 65;
        }
`
    : ''
}        refresh();
    }

    void refresh() {
        for (int id : get_objects()) {
            if (kinds.containsKey(id)) continue;
            int[] p = get_object_position(id);
            DungeonObject kind = get_object_type(id);
            kinds.put(id, kind);
            if (p == null) continue;
            places.put(id, p);
            put(at, key(p), id);
${goal === 'exit' ? '            if (kind == DungeonObject.Exit) found = true;\n' : ''}            if (kind != DungeonObject.Trap) continue;
            int[][] cells = get_trap_cells(id);
            if (cells != null) for (int[] cell : cells) put(trapAt, key(cell), id);
        }
    }

    int find(int cell, DungeonObject kind) {
        List<Integer> ids = at.get(cell);
        if (ids != null) for (int id : ids) if (kinds.get(id) == kind && !gone.contains(id)) return id;
        return -1;
    }

    boolean risky(int cell) {
        List<Integer> traps = trapAt.get(cell);
        if (traps == null) return false;
        for (int trap : traps) {
            if (gone.contains(trap)) continue;
            TrapState status = get_trap_state(trap);
            if (status == null) continue;
            if (status != TrapState.Idle) return true;
            Long next = get_trap_next_activation(trap);
            if (next != null && next - get_tick() < trapWindow) return true;
        }
        return false;
    }

    void remember(int[] p) {
        int cell = key(p);
        known.add(cell);
        seen.add(cell);
    }

    // --- duelo ---
    boolean chase(int[] target) {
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
    boolean escape() {
        int[] here = get_position();
        int[] enemy = get_enemy_position(1);
        if (enemy == null) return false;
        int away = -1;
        for (int d = 0; d < 4; d++) if (enemy[0] + DX[d] == here[0] && enemy[1] + DY[d] == here[1]) away = d;
        if (away < 0) return false;
        int[][] area = get_attack_cells(1);
        int[] order = {away, (away + 1) % 4, (away + 3) % 4};
        for (int d : order) {
            if (!can_move(DIRS[d])) continue;
            if (!dodge(DIRS[d])) return false;
            remember(step(here, d));
            int[] p = get_position();
            remember(p);
            if (area != null) for (int[] cell : area) if (cell[0] == p[0] && cell[1] == p[1]) {
                int[] sides = {(d + 1) % 4, (d + 3) % 4, d};
                for (int side : sides) if (can_move(DIRS[side])) {
                    move(DIRS[side]);
                    remember(get_position());
                    return true;
                }
            }
            return true;
        }
        return false;
    }

    boolean punish() {
        Long impact = get_attack_impact_tick(1);
        Integer gap = get_enemy_distance(1);
        if (impact == null || gap == null || gap != 1) return false;
        long left = impact - get_tick();
        if (left >= 40 + REACT && can_cast(Skill.PowerStrike)) { cast(Skill.PowerStrike); return true; }
        if (left >= 100 + REACT) { attack(); return true; }
        return false;
    }

    boolean heal(int percent) {
        if (get_health() * 100 >= get_max_health() * percent) return false;
        for (Item item : POTIONS) if (can_use_item(item)) { use_item(item); return true; }
        return false;
    }

    static boolean safe(long recovery, int duration) {
        return recovery >= 0 && recovery + REC + WIND - get_tick() >= duration + REACT;
    }

    boolean strike(long recovery, Integer gap) {
        if (safe(recovery, 40)) {
            for (Skill spell : SPELLS) if (can_cast(spell)) { cast(spell); return true; }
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
            Behavior behavior = get_enemy_behavior(1);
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
            Integer gap = get_enemy_distance(1);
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

    // --- exploração ---
    void care() {
        if (has_effect(Effect.Poisoned) && can_use_item(Item.Antidote)) use_item(Item.Antidote);
        else if (!heal(healAt) && get_health() * 100 < get_max_health() * healAt && can_cast(Skill.Heal)) cast(Skill.Heal);
    }

    /** Sai da linha de uma armadilha antes de planejar: pensar também gasta ticks. */
    void shelter() {
        if (trapAt.containsKey(key(get_position()))) reach(null);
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
        if (cell == here) { held.add(next); return p; }
        if (!seen.contains(cell)) refresh();
        remember(p);
        return p;
    }

    boolean use(int id) {
        if (!interact(id)) return false;
        DungeonObject kind = kinds.get(id);
        if (kind == DungeonObject.Key || kind == DungeonObject.Chest) gone.add(id);
${goal === 'chest' ? '        if (kind == DungeonObject.Chest) chest = true;\n' : ''}        if (kind == DungeonObject.Entry || kind == DungeonObject.Exit) out = true;
        held.clear();
        return true;
    }

    void handle() {
        if (get_enemies().length > 0) fight();
        int here = key(get_position());
        for (int d = -1; d < 4; d++) {
            List<Integer> ids = at.get(d < 0 ? here : here + STEP[d]);
            if (ids == null) continue;
            for (int id : ids) {
                if (gone.contains(id)) continue;
                DungeonObject kind = kinds.get(id);
                if (kind == DungeonObject.Key || kind == DungeonObject.Chest) use(id);
${exits ? '                else if (kind == DungeonObject.Exit && use(id)) return;\n' : ''}                else if (kind == DungeonObject.Trap && get_trap_state(id) == TrapState.Idle) { interact(id); gone.add(id); }
            }
        }
    }

    boolean openWay(int d, int next) {
        int door = find(next, DungeonObject.Door);
        if (door >= 0) {
            Map<String, Object> info = get_object_info(door);
            if (info != null && info.get("open").equals(false) && (info.get("locked").equals(false) || get_keys().length > 0)) use(door);
            return can_move(DIRS[d]);
        }
        if (find(next, DungeonObject.Gate) < 0) return false;
        for (int k = 0; k < 12 && !can_move(DIRS[d]) && !risky(key(get_position())); k++) wait(15);
        return can_move(DIRS[d]);
    }

    void explore() {
        ArrayDeque<Integer> back = new ArrayDeque<>();
        while (turns++ < LIMIT && !out) {
            if (get_world_type() != WorldType.Dungeon) { out = true; return; }
${goal === 'map' ? '            for (int[] tile : get_visible_tiles()) mapped.add(key(tile));\n            if (mapped.size() >= 35) { leave_dungeon(); out = true; return; }\n' : ''}            handle();
            if (out) return;
${goal === 'exit' ? '            if (found) { found = false; return; }\n' : ''}
            int here = key(get_position());
            boolean moved = false;
            for (int d = 0; d < 4 && !moved; d++) {
                int next = here + STEP[d];
                if (seen.contains(next) || walls.contains(next)) continue;
                boolean open = can_move(DIRS[d]);
                if (!open && at.containsKey(next)) open = openWay(d, next);
                if (get_world_type() != WorldType.Dungeon) { out = true; return; }
                if (!open) {
                    // Parede só quando o terreno confirma; um bloqueio temporário fica em held.
                    if (at.containsKey(next) || get_tile_type(DIRS[d]) != Tile.Wall) held.add(next);
                    else walls.add(next);
                    continue;
                }
                if (!crossLava && get_tile_type(DIRS[d]) == Tile.Lava) { seen.add(next); lava.add(next); continue; }
                int cell = key(go(d));
                if (cell == here) continue;
                seen.add(next);
                // Um portal não tem volta pelo mesmo passo.
                back.push(cell == next ? (d + 2) % 4 : -1);
                moved = true;
            }
            if (moved) continue;
            if (back.isEmpty()) return;
            int d = back.pop();
            if (d >= 0) go(d);
        }
    }

    /** Sem alvos, qualquer célula fora das armadilhas serve de abrigo. */
    boolean arrived(Set<Integer> targets, int cell) {
        return targets == null ? !trapAt.containsKey(cell) : targets.contains(cell);
    }

    /** BFS sobre o mapa conhecido. Devolve de onde cada célula foi alcançada e para em hit, se houver alvo. */
    Map<Integer, Integer> flood(Set<Integer> targets) {
        int start = key(get_position());
        Map<Integer, Integer> previous = new HashMap<>();
        ArrayDeque<Integer> queue = new ArrayDeque<>();
        previous.put(start, start);
        queue.add(start);
        hit = -1;
        while (!queue.isEmpty()) {
            int current = queue.poll();
            if (arrived(targets, current)) { hit = current; break; }
            for (int delta : STEP) {
                int cell = current + delta;
                if (!known.contains(cell) || previous.containsKey(cell) || held.contains(cell)) continue;
                previous.put(cell, current);
                queue.add(cell);
            }
        }
        return previous;
    }

    List<Integer> route(Set<Integer> targets) {
        Map<Integer, Integer> previous = flood(targets);
        if (hit < 0) return null;
        List<Integer> path = new ArrayList<>();
        int cell = hit;
        while (true) {
            int before = previous.get(cell);
            if (before == cell) return path;
            path.add(0, cell);
            cell = before;
        }
    }

    boolean reach(Set<Integer> targets) {
        for (int k = 0; k < 6; k++) {
            if (arrived(targets, key(get_position()))) return true;
            List<Integer> path = route(targets);
            if (path == null) return false;
            int here = key(get_position());
            for (int next : path) {
                int d = 0;
                while (d < 4 && here + STEP[d] != next) d++;
                if (d == 4 || key(go(d)) != next) break;
                here = next;
            }
        }
        return arrived(targets, key(get_position()));
    }

    Set<Integer> near(int[] p) {
        Set<Integer> cells = new HashSet<>();
        int cell = key(p);
        if (known.contains(cell)) cells.add(cell);
        for (int delta : STEP) if (known.contains(cell + delta)) cells.add(cell + delta);
        return cells;
    }

    Set<Integer> frontier() {
        Set<Integer> cells = new HashSet<>();
        for (int cell : known) for (int delta : STEP) {
            int next = cell + delta;
            if (!seen.contains(next) && !walls.contains(next) && !held.contains(next)) { cells.add(cell); break; }
        }
        return cells;
    }

    List<Integer> all(DungeonObject kind) {
        List<Integer> ids = new ArrayList<>();
        for (int id : kinds.keySet()) if (kinds.get(id) == kind) ids.add(id);
        return ids;
    }

    boolean pressed(int plate) {
        Map<String, Object> info = get_object_info(plate);
        return info != null && info.get("pressed").equals(true);
    }

    /** Tenta cada combinação duas vezes: o caminho até uma placa pode pisar em outra. */
    boolean pressPlates() {
        List<Integer> plates = all(DungeonObject.Plate);
        int n = plates.size();
        if (n == 0 || n > 4 || plateMask >= 2 << n) return false;
        plateMask++;
        boolean wrong = true;
        for (int k = 0; k < 3 && wrong; k++) {
            wrong = false;
            for (int i = 0; i < n; i++) {
                int id = plates.get(i);
                if (pressed(id) == ((plateMask >> i & 1) == 1)) continue;
                wrong = true;
                int[] p = places.get(id);
                if (key(get_position()) == key(p)) {
                    for (int d = 0; d < 4; d++) {
                        int cell = key(p) + STEP[d];
                        if (known.contains(cell) && !at.containsKey(cell)) { go(d); break; }
                    }
                }
                Set<Integer> spot = new HashSet<>();
                spot.add(key(p));
                reach(spot);
            }
        }
        held.clear();
        return true;
    }

    boolean solveRunes() {
        List<Integer> runes = all(DungeonObject.Rune);
        if (runes.size() < 3 || runeTries >= 2) return false;
        runeTries++;
        for (int glyph = 1; glyph <= runes.size(); glyph++) for (int id : runes) {
            Map<String, Object> info = get_object_info(id);
            if (info != null && info.get("glyph").equals(glyph) && info.get("active").equals(false) && reach(near(places.get(id)))) interact(id);
        }
        held.clear();
        return true;
    }

    boolean solveMirrors() {
        for (int id : all(DungeonObject.Receiver)) {
            Map<String, Object> info = get_object_info(id);
            if (info != null && info.get("lit").equals(true)) return false;
        }
        List<Integer> mirrors = all(DungeonObject.Mirror);
        int n = mirrors.size();
        if (n == 0 || n > 4 || mirrorMask + 1 >= 1 << n) return false;
        mirrorMask++;
        for (int i = 0; i < n; i++) {
            int id = mirrors.get(i);
            Map<String, Object> info = get_object_info(id);
            if (info != null && !info.get("angle").equals(mirrorMask >> i & 1) && reach(near(places.get(id)))) interact(id);
        }
        held.clear();
        return true;
    }

    boolean errand() {
        // Uma busca só decide quais objetos têm vizinho alcançável.
        Map<Integer, Integer> reached = flood(new HashSet<>());
        for (int id : new ArrayList<Integer>(kinds.keySet())) {
            int[] p = places.get(id);
            if (gone.contains(id) || p == null) continue;
            DungeonObject kind = kinds.get(id);
            if (kind != DungeonObject.Key && kind != DungeonObject.Door${exits ? ' && kind != DungeonObject.Exit' : ''}) continue;
            int cell = key(p);
            boolean close = reached.containsKey(cell);
            for (int d = 0; d < 4 && !close; d++) close = reached.containsKey(cell + STEP[d]);
            if (!close) continue;
            if ((kind == DungeonObject.Key${exits ? ' || kind == DungeonObject.Exit' : ''}) && reach(near(p)) && use(id)) return true;
            if (kind == DungeonObject.Door && get_keys().length > 0 && reach(near(p))) { held.clear(); return true; }
        }
        return false;
    }

    void run() {
        for (int round = 0; round < 40 && !out; round++) {
            explore();
            if (out || get_world_type() != WorldType.Dungeon) return;
            shelter();
            if (chest) {
                for (int id : all(DungeonObject.Entry)) if (places.containsKey(id) && reach(near(places.get(id)))) use(id);
                if (!out) { wait(50); held.clear(); }
                continue;
            }
            if (errand()) continue;
            Set<Integer> open = frontier();
            if (!open.isEmpty() && reach(open)) continue;
            if (solveMirrors() || solveRunes() || pressPlates()) continue;
            if (!held.isEmpty()) { wait(50); held.clear(); }
            else if (!crossLava && !lava.isEmpty()) {
                // Sem outro caminho: atravessa a lava curando pelo trajeto.
                crossLava = true;
                for (int cell : lava) seen.remove(cell);
            } else return;
        }
    }
}`.replace(/^ +/gm, (indent) => indent.slice(indent.length / 2)); // recuo de 2: cabe nos 20.000 caracteres
};

/** Cripta: sai pela saída. Cavernas: mapeia 35 células e volta. */
export const exploreJava = (biome: 'Crypt' | 'Crystal') =>
  javaSource(`        enter_dungeon(Dungeon.${biome});
        new Explorer().run();
        if (get_world_type() == WorldType.Dungeon) leave_dungeon();`) +
  explorer(biome === 'Crystal' ? 'map' : 'exit');

/**
 * Rotas ponderadas: `Planner` herda o explorador e troca só a busca. Aprende o custo de cada terreno ao pisar e
 * planeja com Dijkstra ou, com a heurística de Manhattan, com A*. `get_move_cost` nunca é menor que a menor
 * leitura guardada em `cheapest`, então a heurística é admissível no mapa conhecido.
 */
export const exploreWeightedJava = (biome: 'Crypt' | 'Crystal', astar: boolean) =>
  javaSource(`        enter_dungeon(Dungeon.${biome});
        Planner planner = new Planner(${astar});
        planner.run();
        if (get_world_type() == WorldType.Dungeon) leave_dungeon();
        print(planner.expanded);`) +
  `class Node implements Comparable<Node> {
  final int cell, cost, rank;
  Node(int cell, int cost, int rank) { this.cell = cell; this.cost = cost; this.rank = rank; }
  public int compareTo(Node other) { return rank != other.rank ? rank - other.rank : cell - other.cell; }
}
class Planner extends Explorer {
  final boolean astar;
  final Map<Integer, Integer> costs = new HashMap<>();
  int cheapest = 1000;
  int expanded;

  Planner(boolean astar) { super(); this.astar = astar; }

  int[] go(int d) {
    int next = key(get_position()) + STEP[d];
    Integer price = get_move_cost(DIRS[d]);
    if (price != null) { costs.put(next, price); cheapest = Math.min(cheapest, price); }
    return super.go(d);
  }

  int estimate(int cell, Set<Integer> targets) {
    if (!astar || targets == null || targets.isEmpty()) return 0;
    int best = 1000000;
    for (int target : targets) best = Math.min(best, Math.abs(target / 100 - cell / 100) + Math.abs(target % 100 - cell % 100));
    return best * cheapest;
  }

  Map<Integer, Integer> flood(Set<Integer> targets) {
    int start = key(get_position());
    Map<Integer, Integer> previous = new HashMap<>();
    Map<Integer, Integer> paid = new HashMap<>();
    Set<Integer> closed = new HashSet<>();
    PriorityQueue<Node> open = new PriorityQueue<>();
    previous.put(start, start);
    paid.put(start, 0);
    open.add(new Node(start, 0, estimate(start, targets)));
    hit = -1;
    while (!open.isEmpty()) {
      Node node = open.poll();
      if (!closed.add(node.cell)) continue;
      expanded++;
      if (arrived(targets, node.cell)) { hit = node.cell; break; }
      for (int delta : STEP) {
        int cell = node.cell + delta;
        if (!known.contains(cell) || held.contains(cell) || closed.contains(cell)) continue;
        int cost = node.cost + costs.getOrDefault(cell, cheapest);
        if (paid.containsKey(cell) && paid.get(cell) <= cost) continue;
        paid.put(cell, cost);
        previous.put(cell, node.cell);
        open.add(new Node(cell, cost, cost + estimate(cell, targets)));
      }
    }
    return previous;
  }
}
` +
  explorer('exit');

/** Labirinto com Minotauro: busca o baú e volta à entrada. */
export const mazeJava = (size = 5) =>
  javaSource(`        create_maze(${size});
        enter_dungeon(Dungeon.Maze);
        new Explorer().run();`) + explorer('chest');

/** Estratégia D do Abismo: repõe poções, recupera a vida e só desce com folga. */
export const abyssJava = (difficulty: string, floors: number) =>
  javaSource(
    `        prepare();
        recover();
        enter_abyss("${difficulty}");
        for (int floor = 1; floor <= ${floors}; floor++) {
            if (floor > 1) {
                recover();
                prepare();
                int potions = get_item_count(Item.MinorHealthPotion) + get_item_count(Item.GreaterHealthPotion);
                if (!can_descend() || get_health() * 2 <= get_max_health() || potions == 0) break;
                descend();
            }
            new Explorer().run();
            if (get_world_type() == WorldType.Dungeon || get_health() <= 0) break;
        }
        if (get_world_type() == WorldType.Dungeon) leave_dungeon();
        else extract();`,
    `    static void brew(Recipe recipe, Item item, int goal) {
        for (int n = 0; n < 10 && get_item_count(item) < goal && can_craft(recipe); n++) craft(recipe);
    }

    static void prepare() {
        brew(Recipe.Antidote, Item.Antidote, 4);
        brew(Recipe.GreaterHealthPotion, Item.GreaterHealthPotion, 6);
        brew(Recipe.MinorHealthPotion, Item.MinorHealthPotion, 10);
    }

    static void recover() {
        for (int n = 0; n < 40 && get_health() < get_max_health(); n++) rest();
    }`,
  ) + explorer('abyss');
