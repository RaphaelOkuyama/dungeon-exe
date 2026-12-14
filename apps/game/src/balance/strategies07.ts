import { CONFIG } from '@dungeon/engine';
import { FIGHTS, FIGHT_LIB, timings } from './fight07';
/**
 * Estratégias de exploração (07-G) como código Python do jogador. Rodam no interpretador real e só usam a API pública
 * (sensores, can_move, move, interact, wait). Ferramentas internas de validação: não são distribuídas ao jogador.
 * A–D e H exploram o desconhecido; E–G navegam num mapa que o próprio script mapeou (fase 1 idêntica: DFS) e
 * imprimem marcadores `P2 <tick>` / `END <tick> <custo> <passos> <expansões>` para a comparação justa da fase 2.
 */
const LIB = `
DIRS = [North, East, South, West]
def step(p, d):
    x, y = p
    if d == North:
        return (x, y + 1)
    if d == East:
        return (x + 1, y)
    if d == South:
        return (x, y - 1)
    return (x - 1, y)

def opposite(d):
    if d == North:
        return South
    if d == South:
        return North
    if d == East:
        return West
    return East

def dir_to(a, b):
    for d in DIRS:
        if step(a, d) == b:
            return d
    return None

def obj_of(kind):
    out = []
    for o in get_objects():
        if get_object_type(o) == kind:
            out.append(o)
    return out

def try_exit():
    ex = get_exit_position()
    if ex == None:
        return False
    x, y = get_position()
    if abs(ex[0] - x) + abs(ex[1] - y) > 1:
        return False
    for o in obj_of(Object.Exit):
        if interact(o):
            return True
    return False
`;

const enter = (biome: string, size: number) =>
  biome === 'Maze'
    ? `create_maze(${size})\nenter_dungeon(Dungeon.Maze)\n`
    : `enter_dungeon(Dungeon.${biome})\n`;

/** Fase 1 comum (C, E, F, G): DFS iterativo com pilha; `known[pos]` = custo de entrar na célula. */
const DFS_ITER = `
seen = set()
known = {}
here = get_position()
seen.add(here)
known[here] = 1
stack = []
n = 0
while n < LIMIT:
    n = n + 1
    if try_exit():
        break
    here = get_position()
    moved = False
    for d in DIRS:
        nxt = step(here, d)
        if nxt not in seen and can_move(d) and get_tile_type(d) != Tile.Lava:
            c = get_move_cost(d)
            move(d)
            seen.add(nxt)
            p = get_position()
            if p == nxt:
                known[nxt] = c
                stack.append(d)
                moved = True
                break
            if p != here:
                seen.add(p)
                known[p] = c
                stack.append(None)
                moved = True
                break
    if not moved:
        if len(stack) == 0:
            break
        d = stack.pop()
        if d != None:
            move(opposite(d))
`;

/** Planejadores sobre o mapa conhecido. Contam expansões (custo computacional) em S['exp']. */
const PLANNERS: Record<string, string> = {
  BFS: `
def plan(start, goal):
    prev = {}
    prev[start] = start
    queue = [start]
    i = 0
    while i < len(queue):
        cur = queue[i]
        i = i + 1
        S['exp'] = S['exp'] + 1
        if cur == goal:
            break
        for d in DIRS:
            nb = step(cur, d)
            if nb in known and nb not in prev:
                prev[nb] = cur
                queue.append(nb)
    return prev
`,
  DIJKSTRA: `
def plan(start, goal):
    prev = {}
    dist = {}
    dist[start] = 0
    prev[start] = start
    open_list = [(0, start)]
    done = set()
    while len(open_list) > 0:
        best = 0
        for j in range(len(open_list)):
            if open_list[j][0] < open_list[best][0]:
                best = j
        g, cur = open_list.pop(best)
        if cur in done:
            continue
        done.add(cur)
        S['exp'] = S['exp'] + 1
        if cur == goal:
            break
        for d in DIRS:
            nb = step(cur, d)
            if nb in known:
                ng = g + known[nb]
                if nb not in dist or ng < dist[nb]:
                    dist[nb] = ng
                    prev[nb] = cur
                    open_list.append((ng, nb))
    return prev
`,
  ASTAR: `
def plan(start, goal):
    low = min(list(known.values()))
    prev = {}
    dist = {}
    dist[start] = 0
    prev[start] = start
    open_list = [(0, 0, start)]
    done = set()
    while len(open_list) > 0:
        best = 0
        for j in range(len(open_list)):
            if open_list[j][0] < open_list[best][0]:
                best = j
        f, g, cur = open_list.pop(best)
        if cur in done:
            continue
        done.add(cur)
        S['exp'] = S['exp'] + 1
        if cur == goal:
            break
        for d in DIRS:
            nb = step(cur, d)
            if nb in known:
                ng = g + known[nb]
                if nb not in dist or ng < dist[nb]:
                    dist[nb] = ng
                    prev[nb] = cur
                    h = (abs(nb[0] - goal[0]) + abs(nb[1] - goal[1])) * low
                    open_list.append((ng + h, ng, nb))
    return prev
`,
};

/** Fase 2: volta à entrada pelo plano; replaneja se escorregar ou for bloqueado. */
const NAVIGATE = `
goal = get_exit_position()
here = get_position()
if goal == None or goal not in known:
    goal = here
    for c in known:
        if abs(c[0] - here[0]) + abs(c[1] - here[1]) > abs(goal[0] - here[0]) + abs(goal[1] - here[1]):
            goal = c
print("P2 " + str(get_tick()) + " " + str(here[0]) + " " + str(here[1]) + " " + str(goal[0]) + " " + str(goal[1]))
spent = 0
moves = 0
tries = 0
while get_position() != goal and tries < 60:
    tries = tries + 1
    prev = plan(get_position(), goal)
    if goal not in prev:
        break
    route = []
    c = goal
    while prev[c] != c:
        route.append(c)
        c = prev[c]
    if c != get_position():
        break
    route.reverse()
    for nxt in route:
        d = dir_to(get_position(), nxt)
        if d == None:
            break
        spent = spent + known[nxt]
        moves = moves + 1
        move(d)
        if get_position() != nxt:
            break
print("END " + str(get_tick()) + " " + str(spent) + " " + str(moves) + " " + str(S['exp']))
`;

/**
 * H: exploração adaptativa por fronteira. Mapa próprio (`known`/`walls`/`closed`), planejador Dijkstra sobre o mapa,
 * chaves e portas, placas (tenta paridades), portões temporizados (espera e repensa), armadilhas (espera ficarem inativas),
 * baú do labirinto e retorno. Replaneja a cada passo que não sai como previsto.
 */
const ADAPTIVE = `
seen = set()
walls = set()
known = {}
objs = {}
at = {}
trap_at = {}
gone = set()
held = set()
par = {}
S = {'chest': False, 'mask': 0, 'out': False, 'exp': 0, 'n': 0, 'runes': 0}
START = get_position()
IS_MAZE = get_dungeon_id() == "maze"
seen.add(START)
known[START] = 1

def refresh():
    for o in get_objects():
        if o not in objs:
            p = get_object_position(o)
            t = get_object_type(o)
            objs[o] = (t, p)
            if p not in at:
                at[p] = []
            at[p].append(o)
            if t == Object.Trap:
                cells = get_trap_cells(o)
                if cells != None:
                    for c in cells:
                        if c not in trap_at:
                            trap_at[c] = []
                        trap_at[c].append(o)

def kind_at(p, kind):
    if p not in at:
        return None
    for o in at[p]:
        if objs[o][0] == kind and o not in gone:
            return o
    return None

def risky(p):
    if p not in trap_at:
        return False
    for t in trap_at[p]:
        if t in gone:
            continue
        st = get_trap_state(t)
        if st == None:
            continue
        if st != TrapState.Idle:
            return True
        n = get_trap_next_activation(t)
        if n != None and n - get_tick() < 60:
            return True
    return False

def toward(e):
    pe = get_enemy_position(e)
    if pe == None:
        return False
    here = get_position()
    for d in DIRS:
        nb = step(here, d)
        if nb in known and abs(nb[0] - pe[0]) + abs(nb[1] - pe[1]) < abs(here[0] - pe[0]) + abs(here[1] - pe[1]) and can_move(d):
            move(d)
            return True
    return False

def evade(cells):
    here = get_position()
    pe = get_enemy_position(1)
    for d in DIRS:
        nb = step(here, d)
        if nb in known and nb not in cells and nb != pe:
            move(d)
            return True
    for d in DIRS:
        nb = step(here, d)
        if nb in known and nb != pe:
            move(d)
            for d2 in DIRS:
                nb2 = step(nb, d2)
                if nb2 in known and nb2 != here and nb2 not in cells:
                    move(d2)
                    return True
            return get_position() not in cells
    return False

def fight():
    # janela de punição: esquiva (ou guarda) no aviso; golpes rápidos (40 ticks) só na recuperação
    k = 0
    while k < 300 and len(get_enemies()) > 0 and get_world_type() == WorldType.Dungeon:
        k = k + 1
        if get_health() * 100 < get_max_health() * 40 and can_use_item(Item.GreaterHealthPotion):
            use_item(Item.GreaterHealthPotion)
            continue
        b = get_enemy_behavior(1)
        dd = get_enemy_distance(1)
        if dd == None or b == Behavior.Defeated:
            return
        if b == Behavior.Telegraphing:
            cells = get_attack_cells(1)
            if cells != None and get_position() in cells:
                ok = False
                pe = get_enemy_position(1)
                for d in DIRS:
                    if not ok and step(get_position(), d) != pe and step(get_position(), d) in known:
                        ok = dodge(d)
                if not ok and not evade(cells) and can_cast(Skill.Guard):
                    cast(Skill.Guard)
            else:
                wait(5)
            continue
        if dd > 1:
            if dd > 3 or not toward(1):
                return
            continue
        if b == Behavior.Recovering:
            if can_cast(Skill.PowerStrike):
                cast(Skill.PowerStrike)
            elif can_cast(Skill.ArcaneSlash):
                cast(Skill.ArcaneSlash)
            else:
                attack()
        else:
            wait(5)

def go(d):
    here = get_position()
    nxt = step(here, d)
    k = 0
    while k < 40 and risky(nxt) and not risky(here):
        wait(5)
        k = k + 1
    c = get_move_cost(d)
    move(d)
    p = get_position()
    if p == here:
        held.add(nxt)
    if p != here and p in at:
        for o in at[p]:
            if objs[o][0] == Object.Plate:
                par[o] = 1 - par.get(o, 0)
    if p != here:
        if p not in known:
            known[p] = c
        if p not in seen:
            seen.add(p)
            refresh()
    return p

def use(o):
    if interact(o):
        t = objs[o][0]
        if t == Object.Key or t == Object.Chest:
            gone.add(o)
        if t == Object.Chest and get_dungeon_id() == "maze":
            S['chest'] = True
        if t == Object.Exit or t == Object.Entry:
            S['out'] = True
        held.clear()
        return True
    return False

def handle():
    if IS_MAZE and len(get_enemies()) > 0:
        fight()
    here = get_position()
    for c in [here, step(here, North), step(here, East), step(here, South), step(here, West)]:
        if c not in at:
            continue
        for o in at[c]:
            if o in gone:
                continue
            t = objs[o][0]
            if t == Object.Key or t == Object.Chest:
                use(o)
            elif t == Object.Exit and not IS_MAZE:
                if use(o):
                    return
            elif t == Object.Trap and get_trap_state(o) == TrapState.Idle:
                interact(o)
                gone.add(o)

def open_way(d, nxt):
    o = kind_at(nxt, Object.Door)
    if o != None:
        info = get_object_info(o)
        if info != None and not info['open'] and (not info['locked'] or len(get_keys()) > 0):
            use(o)
        return can_move(d)
    if kind_at(nxt, Object.Gate) != None:
        k = 0
        while k < 12 and not can_move(d):
            wait(15)
            k = k + 1
        return can_move(d)
    return False

def explore():
    stack = []
    while S['n'] < LIMIT and not S['out']:
        S['n'] = S['n'] + 1
        if get_world_type() != WorldType.Dungeon:
            S['out'] = True
            return
        handle()
        if S['out']:
            return
        here = get_position()
        moved = False
        for d in DIRS:
            nxt = step(here, d)
            if nxt in seen or nxt in walls:
                continue
            ok = can_move(d)
            if not ok and nxt in at:
                ok = open_way(d, nxt)
            if not ok and get_world_type() != WorldType.Dungeon:
                S['out'] = True
                return
            if not ok:
                # só é parede se o terreno diz parede; bloqueio temporário (Minotauro, portão) fica em held
                if nxt in at or get_tile_type(d) != Tile.Wall:
                    held.add(nxt)
                else:
                    walls.add(nxt)
                continue
            if get_tile_type(d) == Tile.Lava:
                seen.add(nxt)
                continue
            p = go(d)
            if p != here:
                seen.add(nxt)
                if p == nxt:
                    stack.append(d)
                else:
                    stack.append(None)
                moved = True
                break
        if not moved:
            if len(stack) == 0:
                return
            d = stack.pop()
            if d != None:
                go(opposite(d))

def route_to(targets):
    start = get_position()
    prev = {}
    prev[start] = start
    q = [start]
    i = 0
    hit = None
    while i < len(q):
        cur = q[i]
        i = i + 1
        S['exp'] = S['exp'] + 1
        if cur in targets:
            hit = cur
            break
        for d in DIRS:
            nb = step(cur, d)
            if nb in known and nb not in prev and nb not in held:
                prev[nb] = cur
                q.append(nb)
    if hit == None:
        return None
    r = []
    c = hit
    while c != start:
        r.append(c)
        c = prev[c]
    r.reverse()
    return r

def goto(targets):
    k = 0
    while k < 6:
        k = k + 1
        if get_position() in targets:
            return True
        r = route_to(targets)
        if r == None:
            return False
        for nxt in r:
            d = dir_to(get_position(), nxt)
            if d == None or go(d) != nxt:
                break
    return get_position() in targets

def near_cells(p):
    out = set()
    if p in known:
        out.add(p)
    for d in DIRS:
        nb = step(p, d)
        if nb in known:
            out.add(nb)
    return out

def frontier():
    out = set()
    for c in known:
        for d in DIRS:
            nb = step(c, d)
            if nb not in seen and nb not in walls and nb not in held:
                out.add(c)
    return out

def press_plates():
    plates = []
    for o in objs:
        if objs[o][0] == Object.Plate:
            plates.append(o)
    n = len(plates)
    if n == 0 or n > 4 or S['mask'] >= 2 ** n - 1:
        return False
    # enumera combinações de paridade (cada placa pisada um número par ou ímpar de vezes)
    S['mask'] = S['mask'] + 1
    k = 0
    while k < 3:
        k = k + 1
        fix = None
        for i in range(n):
            want = (S['mask'] // (2 ** i)) % 2
            if par.get(plates[i], 0) != want:
                fix = plates[i]
                break
        if fix == None:
            break
        p = objs[fix][1]
        if get_position() == p:
            for d in DIRS:
                if step(p, d) in known and step(p, d) not in at:
                    go(d)
                    break
        goto(set([p]))
    held.clear()
    return True

def solve_runes():
    # circuito rúnico: ativar as runas na ordem dos glifos (1, 2, 3); erro reinicia o grupo
    runes = []
    for o in objs:
        if objs[o][0] == Object.Rune:
            runes.append(o)
    if len(runes) < 3 or S['runes'] >= 2:
        return False
    S['runes'] = S['runes'] + 1
    for g in range(1, len(runes) + 1):
        for o in runes:
            info = get_object_info(o)
            if info != None and info['glyph'] == g and not info['active'] and goto(near_cells(objs[o][1])):
                interact(o)
    held.clear()
    return True

refresh()
rounds = 0
while rounds < 40 and not S['out']:
    rounds = rounds + 1
    explore()
    if S['out'] or get_world_type() != WorldType.Dungeon:
        break
    if S['chest']:
        back = False
        for o in objs:
            if objs[o][0] == Object.Entry and goto(near_cells(objs[o][1])):
                back = use(o)
        if not back:
            wait(50)
            held.clear()
        continue
    moved = False
    for o in objs:
        t, p = objs[o]
        if o in gone:
            continue
        if t == Object.Exit and get_dungeon_id() != "maze" and goto(near_cells(p)):
            use(o)
            moved = True
            break
        if t == Object.Key and goto(near_cells(p)):
            use(o)
            moved = True
            break
        if t == Object.Door and len(get_keys()) > 0 and goto(near_cells(p)):
            held.clear()
            moved = True
            break
    if moved:
        continue
    f = frontier()
    if len(f) > 0 and goto(f):
        continue
    if solve_runes():
        continue
    if press_plates():
        continue
    if len(held) > 0:
        wait(50)
        held.clear()
        continue
    break
print("END " + str(get_tick()) + " 0 0 " + str(S['exp']))
`;

/** N/M: movimentos feitos no combate entram no mapa do script (senão a rota se perde depois da luta). */
const ON_MOVED = `
def on_moved(cells):
    for c in cells:
        if c not in known:
            known[c] = 1
        seen.add(c)
`;

/** M — fuga: no aviso esquiva; senão se afasta até perdê-lo de vista e evita a região onde foi visto. */
const FLEE = `
BACK = []
def fight():
    k = 0
    while k < 80:
        k = k + 1
        b = look_enemy()
        if b == None or b == Behavior.Defeated:
            break
        if b == Behavior.Telegraphing:
            print("S")
            escape()
            continue
        heal_if(40)
        if len(BACK) > 0 and b != Behavior.Recovering:
            # recuo barato: refaz o caminho ao contrário (direções guardadas em go), sem replanejar
            move(BACK.pop())
            on_moved([get_position()])
        elif len(BACK) > 0:
            # recuperação: o Minotauro fica parado; dois passos de vantagem
            move(BACK.pop())
            if len(BACK) > 0:
                move(BACK.pop())
        else:
            wait(5)
    if LAST['p'] != None:
        # fora de vista: espera o Minotauro esquecer e voltar a patrulhar antes de tentar de novo
        wait(150)
`;

const REPLAN = FLEE.replace(
  '        if b == Behavior.Telegraphing:\n',
  '        position = get_enemy_position(1)\n        if position != None:\n            held.add(position)\n        if b == Behavior.Telegraphing:\n',
).replace(
  '        wait(150)\n',
  '        wait(150)\n    # O próximo caminho usa a fronteira mapeada e evita as células bloqueadas durante o recuo.\n',
);

export const STRATEGY_NAMES: Record<string, string> = {
  A: 'A — Movimento ingênuo',
  B: 'B — Seguir a parede (mão direita)',
  C: 'C — DFS iterativo (pilha)',
  D: 'D — DFS recursivo',
  E: 'E — DFS + BFS de volta',
  F: 'F — DFS + Dijkstra de volta',
  G: 'G — DFS + A* de volta',
  H: 'H — Exploração adaptativa',
  M: 'M — Adaptativa com fuga do Minotauro',
  N: 'N — Adaptativa com combate híbrido',
  P: 'P — Fuga com recuo e replanejamento',
};

/** Programa completo da estratégia `id` para o bioma (`Crypt`/`Crystal`/`Maze`). */
export function strategy07(id: string, biome: string, opts: { size?: number; limit?: number } = {}): string {
  const head = `LIMIT = ${opts.limit ?? 3000}\n` + LIB + enter(biome, opts.size ?? 7);
  switch (id) {
    case 'A':
      return (
        head +
        `
i = 0
n = 0
while n < LIMIT:
    n = n + 1
    if try_exit():
        break
    d = DIRS[i]
    if can_move(d):
        move(d)
    else:
        i = (i + 1) % 4
`
      );
    case 'B':
      return (
        head +
        `
h = 0
n = 0
while n < LIMIT:
    n = n + 1
    if try_exit():
        break
    for t in [1, 0, 3, 2]:
        d = DIRS[(h + t) % 4]
        if can_move(d):
            move(d)
            h = (h + t) % 4
            break
`
      );
    case 'C':
      return head + DFS_ITER;
    case 'D':
      return (
        head +
        `
seen = set()
S = {'n': 0, 'out': False}
def dfs(here, depth):
    for d in DIRS:
        if S['out'] or S['n'] >= LIMIT:
            return
        S['n'] = S['n'] + 1
        if try_exit():
            S['out'] = True
            return
        nxt = step(here, d)
        if nxt not in seen and can_move(d) and get_tile_type(d) != Tile.Lava:
            move(d)
            seen.add(nxt)
            if get_position() == nxt and depth < 120:
                dfs(nxt, depth + 1)
                if S['out']:
                    return
                move(opposite(d))
            elif get_position() == nxt:
                move(opposite(d))
seen.add(get_position())
dfs(get_position(), 0)
`
      );
    case 'E':
    case 'F':
    case 'G': {
      const p = id === 'E' ? 'BFS' : id === 'F' ? 'DIJKSTRA' : 'ASTAR';
      // fase 1 sem sair pela saída: o objetivo é mapear e depois voltar à entrada
      return (
        head.replace('LIMIT = ', 'S = {"exp": 0}\nLIMIT = ') +
        'START = get_position()\n' +
        DFS_ITER.replace('    if try_exit():\n        break\n', '') +
        PLANNERS[p]! +
        NAVIGATE
      );
    }
    case 'H':
      return head + ADAPTIVE;
    case 'N':
    case 'P':
    case 'M': {
      // Mesmo explorador, com combate opcional ou evasão.
      const i = ADAPTIVE.indexOf('def fight():');
      const j = ADAPTIVE.indexOf('def go(d):');
      const M = CONFIG.dungeon.minotaur;
      let explore = ADAPTIVE.slice(j);
      if (id !== 'N') {
        explore = explore.replace(
          '    if p != here:\n        if p not in known:',
          '    if p != here:\n        BACK.append(opposite(d))\n        if p not in known:',
        );
      }
      if (id === 'P') {
        explore = explore.replace(
          "        handle()\n        if S['out']:",
          "        handle()\n        if S['out'] or S['chest']:",
        );
      }
      return (
        head +
        timings({ recover: M.recover, windup: M.windup }) +
        ADAPTIVE.slice(0, i) +
        FIGHT_LIB +
        (id === 'N' ? FIGHTS['N']! : id === 'P' ? REPLAN : FLEE) +
        ON_MOVED +
        explore
      );
    }
  }
  throw new Error(`estratégia desconhecida ${id}`);
}
