/** DFS do jogador, usando apenas células observadas e posições lembradas do Minotauro. */
export function evadeMaze(mode: 'simple' | 'distance' | 'memory', size = 7): string {
  return `create_maze(${size})
enter_dungeon(Dungeon.Maze)
DIR = [North, East, South, West]
DX = [0, 1, 0, -1]
DY = [1, 0, -1, 0]
start = get_position()
route = []
visited = set([start])
entry = None
taken = False
last = None
since = 0
gates = set()

for attempt in range(1800):
    if get_world_type() != WorldType.Dungeon:
        break
    x, y = get_position()
    near = get_enemy_position(1)
    if near != None:
        last = near
        since = get_tick()
    for o in get_objects():
        kind = get_object_type(o)
        if kind == Object.Chest and not taken:
            p = get_object_position(o)
            if p != None and abs(x - p[0]) + abs(y - p[1]) <= 1 and interact(o):
                taken = True
        elif kind == Object.Entry:
            entry = o
        elif kind == Object.Gate:
            p = get_object_position(o)
            if p != None:
                gates.add(p)
    if taken and abs(x - start[0]) + abs(y - start[1]) <= 1 and entry != None:
        if interact(entry):
            break

    avoid = near
    ${mode === 'memory' ? 'if near == None and get_tick() - since < 420:\n        avoid = last' : 'pass'}
    danger = []
    if near != None and get_enemy_behavior(1) == Behavior.Telegraphing:
        a = get_attack_cells(1)
        if a != None:
            danger = a

    best = None
    best_score = -999
    if not taken:
        for i in range(4):
            p = (x + DX[i], y + DY[i])
            if p in visited or p in danger:
                continue
            score = 0
            ${
              mode !== 'simple'
                ? `if avoid != None:
                score = abs(p[0] - avoid[0]) + abs(p[1] - avoid[1])
                if score <= 2:
                    continue`
                : 'pass'
            }
            if score > best_score and can_move(DIR[i]):
                best = i
                best_score = score
        if best == None and near == None:
            for i in range(4):
                p = (x + DX[i], y + DY[i])
                if p not in visited and p in gates:
                    for retry in range(4):
                        if can_move(DIR[i]):
                            break
                        wait(20)
                    if can_move(DIR[i]):
                        best = i
                        break
    if best != None:
        if get_world_type() != WorldType.Dungeon:
            break
        move(DIR[best])
        p = get_position()
        if p != (x, y):
            route.append((best + 2) % 4)
            visited.add(p)
        continue
    if len(route) == 0:
        if near != None:
            wait(30)
        else:
            visited = set([start])
        continue
    back = route[-1]
    p = (x + DX[back], y + DY[back])
    if p in danger:
        wait(5)
    elif get_world_type() == WorldType.Dungeon and can_move(DIR[back]):
        move(DIR[back])
        if get_position() != (x, y):
            route.pop()
    else:
        wait(20)
`;
}
