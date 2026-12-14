/** Estratégias de referência em Python real (rodam no interpretador do jogo). Nenhuma usa função que resolva o problema. */
/** BFS por empurrões: o estado é (região alcançável do guardião, blocos); andar sem empurrar não cria estado */
export const SOKOBAN_BFS = `
enter_challenge(Challenge.Sokoban, DIFF, LEVEL)
s = get_board_size()
W = s[0]
H = s[1]
paredes = set()
for y in range(H):
    for x in range(W):
        if get_board_cell(x, y) == BoardCell.Wall:
            paredes.add((x, y))
destinos = set(get_goals())
morto = set()
for y in range(H):
    for x in range(W):
        v = (x, y - 1) in paredes or (x, y + 1) in paredes
        h = (x - 1, y) in paredes or (x + 1, y) in paredes
        if v and h and not ((x, y) in destinos):
            morto.add((x, y))
DIRS = [(North, 0, -1), (South, 0, 1), (East, 1, 0), (West, -1, 0)]

def alcance(k, caixas):
    arv = {k: None}
    fila = [k]
    j = 0
    while j < len(fila):
        c = fila[j]
        j += 1
        for d in DIRS:
            p = (c[0] + d[1], c[1] + d[2])
            if p in paredes or p in caixas or p in arv:
                continue
            arv[p] = (c, d[0])
            fila.append(p)
    return arv

def trilha(arv, alvo):
    passos = []
    c = alvo
    while arv[c] != None:
        passos.append(arv[c][1])
        c = arv[c][0]
    passos.reverse()
    return passos

def chave(arv, caixas):
    menor = None
    for c in arv:
        if menor == None or c < menor:
            menor = c
    return (menor, caixas)

inicio = (get_keeper_position(), tuple(sorted(get_blocks())))
arv0 = alcance(inicio[0], set(inicio[1]))
anterior = {chave(arv0, inicio[1]): None}
fila = [inicio]
i = 0
fim = None
while i < len(fila) and fim == None:
    no = fila[i]
    i += 1
    caixas = no[1]
    conj = set(caixas)
    arv = alcance(no[0], conj)
    k0 = chave(arv, caixas)
    for b in caixas:
        for d in DIRS:
            de = (b[0] - d[1], b[1] - d[2])
            para = (b[0] + d[1], b[1] + d[2])
            if not (de in arv) or para in paredes or para in conj or para in morto:
                continue
            nova = []
            for c in caixas:
                if c == b:
                    nova.append(para)
                else:
                    nova.append(c)
            nova = tuple(sorted(nova))
            k = chave(alcance(b, set(nova)), nova)
            if k in anterior:
                continue
            passos = trilha(arv, de)
            passos.append(d[0])
            anterior[k] = (k0, passos)
            prox = (b, nova)
            fila.append(prox)
            pronto = True
            for c in nova:
                if not (c in destinos):
                    pronto = False
            if pronto:
                fim = k
                break
        if fim != None:
            break
blocos = []
atual = fim
while anterior[atual] != None:
    blocos.append(anterior[atual][1])
    atual = anterior[atual][0]
blocos.reverse()
for passos in blocos:
    for d in passos:
        move(d)
`;

export const RUNES_LOGIC = `
enter_challenge(Challenge.RuneField, DIFF, 1)
n = get_board_size()[0]
def viz(x, y):
    r = []
    for dy in range(-1, 2):
        for dx in range(-1, 2):
            if dx != 0 or dy != 0:
                X = x + dx
                Y = y + dy
                if X >= 0 and Y >= 0 and X < n and Y < n:
                    r.append((X, Y))
    return r
reveal_tile(n // 2, n // 2)
marcadas = set()
progresso = True
while progresso and get_challenge_state() == ChallengeState.Active:
    progresso = False
    restricoes = []
    for y in range(n):
        for x in range(n):
            if get_cell_state(x, y) != CellState.Revealed:
                continue
            k = get_adjacent_count(x, y)
            ocultas = []
            m = 0
            for p in viz(x, y):
                if p in marcadas:
                    m += 1
                elif get_cell_state(p[0], p[1]) == CellState.Hidden:
                    ocultas.append(p)
            if len(ocultas) == 0:
                continue
            if k - m == 0:
                for p in ocultas:
                    if get_challenge_state() == ChallengeState.Active:
                        reveal_tile(p[0], p[1])
                progresso = True
            elif k - m == len(ocultas):
                for p in ocultas:
                    marcadas.add(p)
                    flag_tile(p[0], p[1])
                progresso = True
            else:
                restricoes.append((ocultas, k - m))
    # regra do subconjunto: A dentro de B => B sem A tem k(B) - k(A) runas
    if not progresso:
        for ra in restricoes:
            for rb in restricoes:
                if progresso or len(ra[0]) >= len(rb[0]):
                    continue
                dentro = True
                for p in ra[0]:
                    if not (p in rb[0]):
                        dentro = False
                if not dentro:
                    continue
                resto = []
                for p in rb[0]:
                    if not (p in ra[0]):
                        resto.append(p)
                kk = rb[1] - ra[1]
                if kk == 0:
                    for p in resto:
                        if get_challenge_state() == ChallengeState.Active and get_cell_state(p[0], p[1]) == CellState.Hidden:
                            reveal_tile(p[0], p[1])
                    progresso = True
                elif kk == len(resto):
                    for p in resto:
                        if not (p in marcadas):
                            marcadas.add(p)
                            flag_tile(p[0], p[1])
                    progresso = True
`;

export const SUDOKU_BACKTRACK = `
enter_challenge(Challenge.Sudoku, DIFF, 1)
n = get_puzzle_size()
b = 2
if n == 9:
    b = 3
g = []
for y in range(n):
    linha = []
    for x in range(n):
        linha.append(get_puzzle_cell(x, y))
    g.append(linha)
def ok(x, y, v):
    for i in range(n):
        if g[y][i] == v or g[i][x] == v:
            return False
    bx = (x // b) * b
    by = (y // b) * b
    for yy in range(by, by + b):
        for xx in range(bx, bx + b):
            if g[yy][xx] == v:
                return False
    return True
def resolve():
    for y in range(n):
        for x in range(n):
            if g[y][x] == 0:
                for v in range(1, n + 1):
                    if ok(x, y, v):
                        g[y][x] = v
                        if resolve():
                            return True
                        g[y][x] = 0
                return False
    return True
resolve()
for y in range(n):
    for x in range(n):
        if not is_fixed_cell(x, y):
            set_puzzle_cell(x, y, g[y][x])
`;

export const MIRRORS_BRUTE = `
enter_challenge(Challenge.Mirrors, DIFF, LEVEL)
ms = get_mirrors()
rs = get_receivers()
def todos():
    for r in rs:
        if not get_receiver_state(r):
            return False
    return True
def busca(i):
    if todos():
        return True
    if i == len(ms):
        return False
    if busca(i + 1):
        return True
    rotate_mirror(ms[i])
    if busca(i + 1):
        return True
    rotate_mirror(ms[i])
    return False
busca(0)
`;

export const CIRCUIT_NOT = `
enter_challenge(Challenge.Circuits, Difficulty.Apprentice, 1)
i = get_inputs()[0]
o = get_outputs()[0]
n = place_component(Component.Not)
connect_components(i, n)
connect_components(n, o)
r = submit_circuit()
`;

export const LIFE_SHAPES = `
enter_challenge(Challenge.Automaton, Difficulty.Apprentice, LEVEL)
forma = [(4, 4), (5, 4), (4, 5), (5, 5)]
if LEVEL == 2:
    forma = [(4, 5), (5, 5), (6, 5)]
for p in forma:
    set_cell(p[0], p[1], True)
while get_challenge_state() == ChallengeState.Active:
    advance_generation()
`;

/** busca exaustiva por experimento: o adversário é determinístico, então reiniciar e tentar outro lance é legítimo */
export const CHESS_SEARCH = `
enter_challenge(Challenge.Chess, DIFF, LEVEL)
def tenta(prefixo):
    for m in prefixo:
        play_chess_move(m[0], m[1])
    return get_challenge_state() == ChallengeState.Victory
achou = False
for m1 in get_legal_moves():
    if achou:
        break
    if tenta([m1]):
        achou = True
        break
    if get_moves_left() > 0 and get_challenge_state() == ChallengeState.Active:
        for m2 in get_legal_moves():
            if tenta([m2]):
                achou = True
                break
            restart_challenge()
            tenta([m1])
    if not achou:
        restart_challenge()
`;

/** guloso por cobertura: constrói onde a torre alcança mais células do caminho */
export const TOWERS_GREEDY = `
enter_challenge(Challenge.Siege, DIFF, 1)
caminho = get_path()
no_caminho = set(caminho)
s = get_board_size()
cands = []
for y in range(s[1]):
    for x in range(s[0]):
        if (x, y) in no_caminho:
            continue
        c = 0
        for p in caminho:
            if abs(p[0] - x) <= 2 and abs(p[1] - y) <= 2:
                c += 1
        if c > 0:
            cands.append((c, x, y))
cands = sorted(cands)
cands.reverse()
i = 0
while i < len(cands) and get_siege_gold() >= get_tower_cost(Tower.Physical):
    build_tower(Tower.Physical, cands[i][1], cands[i][2])
    i += 1
start_siege()
while get_challenge_state() == ChallengeState.Active:
    if i < len(cands) and get_siege_gold() >= get_tower_cost(Tower.Physical):
        build_tower(Tower.Physical, cands[i][1], cands[i][2])
        i += 1
    else:
        wait(20)
`;

/** heurística por alturas de coluna: soma das alturas + 4 × buracos novos + irregularidade − 8 × linhas */
export const TETRO_HEURISTIC = `
enter_challenge(Challenge.Tetromino, DIFF, 1)
s = get_board_size()
W = s[0]
H = s[1]
formas = {}
while get_challenge_state() == ChallengeState.Active:
    g = get_board()
    p = get_current_piece()
    topo = []
    for x in range(W):
        t = H
        for y in range(H):
            if t == H and g[y][x] != 0:
                t = y
        topo.append(t)
    cheio = []
    for y in range(H):
        cheio.append(sum(g[y]))
    melhor = None
    for r in range(4):
        if not ((p, r) in formas):
            formas[(p, r)] = get_piece_shape(p, r)
        forma = formas[(p, r)]
        minx = 9
        maxx = 0
        for c in forma:
            minx = min(minx, c[0])
            maxx = max(maxx, c[0])
        for x in range(-minx, W - maxx):
            y = H
            for c in forma:
                y = min(y, topo[c[0] + x] - 1 - c[1])
            if y < 0:
                continue
            alt = list(topo)
            novos = 0
            linhas = {}
            for c in forma:
                col = c[0] + x
                lin = c[1] + y
                alt[col] = min(alt[col], lin)
                linhas[lin] = linhas.get(lin, 0) + 1
            baixo = {}
            for c in forma:
                col = c[0] + x
                baixo[col] = max(baixo.get(col, -1), c[1] + y)
            for col in baixo:
                novos += topo[col] - 1 - baixo[col]
            k = 0
            for lin in linhas:
                if cheio[lin] + linhas[lin] == W:
                    k += 1
            soma = 0
            irreg = 0
            for col in range(W):
                soma += H - alt[col]
                if col > 0:
                    irreg += abs(alt[col] - alt[col - 1])
            v = soma + 4 * novos + irreg - 8 * k
            if melhor == None or v < melhor[0]:
                melhor = (v, r, x)
    if melhor == None:
        drop_piece()
        continue
    vivo = True
    for k in range(melhor[1]):
        vivo = vivo and get_challenge_state() == ChallengeState.Active and get_current_piece() == p
        if vivo:
            rotate_piece()
    atual = get_piece_position()[0]
    while vivo and atual < melhor[2] and get_current_piece() == p and move_piece(East):
        atual += 1
    while vivo and atual > melhor[2] and get_current_piece() == p and move_piece(West):
        atual -= 1
    if vivo and get_challenge_state() == ChallengeState.Active and get_current_piece() == p:
        drop_piece()
`;

export const fill = (code: string, d: string, level = 1) =>
  code.replaceAll('DIFF', `Difficulty.${d}`).replaceAll('LEVEL', String(level));

const HAMILTONIAN_STEP = `
def next_dir(x, y, w, h):
    if y == 0:
        if x < w - 1:
            return East
        return South
    if x == 0:
        return North
    if y == h - 1:
        return West
    if y % 2 == 1:
        if x > 1:
            return West
        return South
    if x < w - 1:
        return East
    return South
`;

export const SNAKE_CYCLE = `${HAMILTONIAN_STEP}
while get_challenge_state() == ChallengeState.Active:
    p = get_snake_head()
    s = get_board_size()
    move(next_dir(p[0], p[1], s[0], s[1]))
`;

export const SNAKE_DIRECT = `
while get_challenge_state() == ChallengeState.Active:
    cabeca = get_snake_head()
    orbe = get_orb_position()
    if cabeca[0] < orbe[0]:
        move(East)
    elif cabeca[0] > orbe[0]:
        move(West)
    elif cabeca[1] < orbe[1]:
        move(South)
    else:
        move(North)
`;

const SNAKE_PATH = `
vizinhos = [(East, 1, 0), (South, 0, 1), (West, -1, 0), (North, 0, -1)]
tamanho = get_board_size()

def vizinho(p, dir):
    for d in vizinhos:
        if dir == d[0]:
            return (p[0] + d[1], p[1] + d[2])

def caminho(inicio, fim, ocupadas):
    fila = [inicio]
    visitados = {inicio: None}
    i = 0
    while i < len(fila):
        atual = fila[i]
        i += 1
        for d in vizinhos:
            p = (atual[0] + d[1], atual[1] + d[2])
            if p[0] < 0 or p[0] >= tamanho[0] or p[1] < 0 or p[1] >= tamanho[1]:
                continue
            if p in ocupadas or p in visitados:
                continue
            primeira = d[0]
            if atual != inicio:
                primeira = visitados[atual]
            if p == fim:
                return primeira
            visitados[p] = primeira
            fila.append(p)
    return None

def defesa():
    for d in vizinhos:
        if can_move(d[0]):
            return d[0]
    return East

def ocupacao(corpo, fim):
    celulas = set()
    for i in range(1, fim):
        celulas.add(corpo[i])
    return celulas
`;

export const SNAKE_BFS = `${SNAKE_PATH}
while get_challenge_state() == ChallengeState.Active:
    corpo = get_snake_body()
    passo = caminho(corpo[0], get_orb_position(), ocupacao(corpo, len(corpo)))
    if passo == None:
        passo = defesa()
    move(passo)
`;

const SNAKE_TAIL = `
def atalho(corpo, orbe):
    passo = caminho(corpo[0], orbe, ocupacao(corpo, len(corpo) - 1))
    if passo == None or not can_move(passo):
        return None
    destino = vizinho(corpo[0], passo)
    proximo = [destino] + corpo
    if destino != orbe:
        proximo.pop()
    if len(proximo) <= 2 or caminho(destino, proximo[-1], ocupacao(proximo, len(proximo) - 1)) != None:
        return passo
    return None

def seguir_cauda(corpo):
    passo = caminho(corpo[0], corpo[-1], ocupacao(corpo, len(corpo) - 1))
    if passo != None and can_move(passo):
        return passo
    return defesa()
`;

export const SNAKE_TAIL_PLAN = `${SNAKE_PATH}${SNAKE_TAIL}
while get_challenge_state() == ChallengeState.Active:
    corpo = get_snake_body()
    passo = atalho(corpo, get_orb_position())
    if passo == None:
        passo = seguir_cauda(corpo)
    move(passo)
`;

export const SNAKE_HYBRID = `${SNAKE_PATH}${SNAKE_TAIL}${HAMILTONIAN_STEP}
while get_challenge_state() == ChallengeState.Active:
    corpo = get_snake_body()
    x, y = corpo[0]
    passo = None
    if len(corpo) * 2 < tamanho[0] * tamanho[1]:
        passo = atalho(corpo, get_orb_position())
    if passo == None:
        ciclo = next_dir(x, y, tamanho[0], tamanho[1])
        if can_move(ciclo):
            passo = ciclo
        else:
            passo = seguir_cauda(corpo)
    move(passo)
`;
