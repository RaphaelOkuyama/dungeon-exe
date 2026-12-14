import { CONFIG } from '@dungeon/engine';
const DIRECTIONS = 'const axes = [[East,1,0,West],[North,0,1,South],[West,-1,0,East],[South,0,-1,North]];';

/** Tática por distância e resistência, usando somente a percepção do aventureiro. */
export const ASSASSIN_COMBAT = `${DIRECTIONS}
const powers = [[Skill.FireBurst,DamageType.Fire],[Skill.ArcaneSlash,DamageType.Arcane],
  [Skill.Shock,DamageType.Lightning],[Skill.FrostStrike,DamageType.Ice]];
function target() {
  let chosen = null, score = Infinity;
  for (const id of get_enemies()) {
    const distance = get_enemy_distance(id);
    if (distance === null) continue;
    const kind = get_enemy_type(id);
    const rank = distance + (kind === "archer" ? -4 : kind === "goblin" ? -3 : 0);
    if (rank < score) { score = rank; chosen = id; }
  }
  return chosen;
}
function reposition(coordinate, retreat) {
  const [x,y] = get_position();
  const danger = new Set();
  for (const strike of get_incoming_attacks()) {
    const footprint = get_attack_cells(strike);
    if (footprint !== null) for (const [i,j] of footprint) danger.add(i + "," + j);
  }
  if (retreat && !danger.has(x + "," + y)) return false;
  let direction = null, score = Infinity;
  for (const [dir, dx, dy] of axes) {
    if (!can_move(dir)) continue;
    const cost = (danger.has((x+dx) + "," + (y+dy)) ? 100 : 0) +
      (coordinate === null ? 0 : Math.abs(coordinate[0]-x-dx) + Math.abs(coordinate[1]-y-dy));
    if (cost < score) { score = cost; direction = dir; }
  }
  if (direction === null) return false;
  move(direction);
  return true;
}
function cast_best(id) {
  let spell = null, defense = 2;
  for (const [skill, element] of powers) {
    const resistance = get_enemy_resistance(element,id);
    if (resistance !== null && resistance < defense && can_cast(skill,id)) {
      defense = resistance; spell = skill;
    }
  }
  if (spell === null) return false;
  cast(spell,id);
  return true;
}
while (get_world_type() === WorldType.Combat && is_alive()) {
  if (has_effect(Effect.Poisoned) && can_use_item(Item.Antidote)) { use_item(Item.Antidote); continue; }
  const hp = get_health() / get_max_health();
  if (hp < 0.5 && can_use_item(Item.GreaterHealthPotion)) { use_item(Item.GreaterHealthPotion); continue; }
  if (hp < 0.55 && can_cast(Skill.Heal)) { cast(Skill.Heal); continue; }
  if (get_mana() < 10 && can_use_item(Item.GreaterManaPotion)) { use_item(Item.GreaterManaPotion); continue; }
  if (reposition(null,true)) continue;
  const id = target();
  if (id === null) { wait(10); continue; }
  const dist = get_enemy_distance(id);
  if (dist === null) { wait(5); continue; }
  if (dist <= 4 && cast_best(id)) continue;
  if (dist <= 1) { attack(id); continue; }
  if (dist <= 3 && can_cast(Skill.Charge,id)) { cast(Skill.Charge,id); continue; }
  if (!reposition(get_enemy_position(id),false)) wait(10);
}`;

export const fightJavaScript = (encounter: string) =>
  `enter_encounter(Encounter.${encounter});\n${ASSASSIN_COMBAT}`;

/** Mapeamento reativo. Escolhe fronteiras, desbloqueia chaves e conserva o retorno. */
export const exploreJavaScript = (biome: 'Crypt' | 'Crystal' | 'Maze', open = true) => `${
  open
    ? biome === 'Maze'
      ? 'create_maze(5); enter_dungeon(Dungeon.Maze);'
      : `enter_dungeon(Dungeon.${biome});`
    : ''
}
${DIRECTIONS}
let visited = new Set();
const mapped = new Set();
const collected = new Set();
let route = [];
let stalls = 0;
let chestTaken = false;
const key = (x,y) => x + "," + y;
const hazards = new Map();
const scanned = new Set();
const territory = new Map();
const sightings = new Map();
const byCell = new Map();
const entered = new Set();
function refresh() {
  for (const id of get_traps()) {
    if (scanned.has(id)) continue;
    const cells = get_trap_cells(id);
    if (cells === null) continue;
    scanned.add(id);
    for (const [i,j] of cells) {
      const k=key(i,j);
      if (!hazards.has(k)) hazards.set(k,new Set());
      hazards.get(k).add(id);
    }
  }
  for (const id of get_objects()) {
    if (sightings.has(id)) continue;
    const where = get_object_position(id);
    if (where === null) continue;
    sightings.set(id, get_object_type(id));
    const k = key(where[0],where[1]);
    if (!byCell.has(k)) byCell.set(k, []);
    byCell.get(k).push(id);
  }
}
let solvedRunes = 0;
let beamMask = 0;
function blocked(x,y) {
  const threats = hazards.get(key(x,y));
  if (threats === undefined) return false;
  for (const trap of threats) {
    const status=get_trap_state(trap);
    if (status === null) continue;
    if (status !== TrapState.Idle) return true;
    const next=get_trap_next_activation(trap);
    if (next!==null && next-get_tick()<75) return true;
  }
  return false;
}
function walkNear(wanted) {
  const begin=get_position(), start=key(begin[0],begin[1]);
  const queue=[begin], before=new Map([[start,null]]);
  let arrived=null;
  for (let i=0;i<queue.length;i++) {
    const [x,y]=queue[i];
    if (Math.abs(x-wanted[0])+Math.abs(y-wanted[1])<=1) { arrived=key(x,y); break; }
    for (const [dir,dx,dy] of axes) {
      const location=key(x+dx,y+dy);
      if (!territory.has(location) || before.has(location)) continue;
      before.set(location,[key(x,y),dir,x+dx,y+dy]); queue.push([x+dx,y+dy]);
    }
  }
  if (arrived===null) return false;
  const path=[];
  while (arrived!==start) { const data=before.get(arrived); path.push(data); arrived=data[0]; }
  for (const [previous,dir,x,y] of path.reverse()) {
    if (!can_move(dir)) return false;
    for (let i=0;i<60 && blocked(x,y);i++) wait(10);
    if (blocked(x,y)) return false;
    move(dir);
  }
  return true;
}
function mechanisms() {
  const runes=[], mirrors=[];
  for (const id of get_objects()) {
    const kind=get_object_type(id);
    if (kind===Object.Rune && solvedRunes<2) {
      const info=get_object_info(id);
      if (info!==null) runes.push([info.glyph,id]);
    }
    if (kind===Object.Mirror) mirrors.push(id);
  }
  if (runes.length>=3 && solvedRunes<2) {
    solvedRunes++;
    runes.sort((a,b)=>a[0]-b[0]);
    for (const [glyph,id] of runes) if (walkNear(get_object_position(id))) interact(id);
    return true;
  }
  if (mirrors.length && beamMask+1 < 2**mirrors.length) {
    beamMask++;
    let bit=0;
    while ((beamMask & (1<<bit))===0) bit++;
    if (walkNear(get_object_position(mirrors[bit]))) { interact(mirrors[bit]); return true; }
  }
  return false;
}
while (get_world_type() === WorldType.Dungeon && is_alive() && stalls < 8) {
  const [x,y] = get_position();
  territory.set(key(x,y),[x,y]);
  visited.add(key(x,y));
  mapped.add(key(x,y));
  ${biome === 'Crystal' ? 'for (const [i,j] of get_visible_tiles()) mapped.add(key(i,j));' : ''}
  ${biome === 'Crystal' ? 'if (mapped.size >= 35) { leave_dungeon(); break; }' : ''}
  refresh();
  let restart = false;
  let left = false;
  for (const [cx,cy] of [[x,y],[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
    const ids = byCell.get(key(cx,cy));
    if (ids === undefined || left) continue;
    for (const id of ids) {
      const kind = sightings.get(id);
      if (kind === Object.Trap && !collected.has(id) && get_trap_state(id) === TrapState.Idle && interact(id)) collected.add(id);
      if (kind === Object.Key && !collected.has(id) && interact(id)) {
        collected.add(id); restart = true;
      } else if ((kind === Object.Door || kind === Object.Plate || kind === Object.Chest) && !collected.has(id) && interact(id)) {
        collected.add(id); if (kind !== Object.Chest) restart = true;
        if (kind === Object.Chest) chestTaken = true;
      }
      if (kind === ${biome === 'Maze' ? 'Object.Entry' : 'Object.Exit'} && ${biome === 'Crystal' ? 'mapped.size >= 35' : biome === 'Maze' ? 'chestTaken' : 'true'}) {
        if (interact(id)) { left = true; break; }
      }
    }
  }
  if (get_world_type() !== WorldType.Dungeon) break;
  if (restart) { refresh(); visited = new Set([key(x,y)]); route = []; stalls = 0; }
  if (get_health() < get_max_health() / 2 && can_use_item(Item.GreaterHealthPotion)) use_item(Item.GreaterHealthPotion);
  if (get_world_type() !== WorldType.Dungeon) break;
  let step = null;
  let waiting = false;
  for (const [dir,dx,dy,back] of axes) {
    if (visited.has(key(x+dx,y+dy)) || !can_move(dir) || get_tile_type(dir) === Tile.Lava) continue;
    if (blocked(x+dx,y+dy)) { waiting=true; continue; }
    // Marca o destino já na escolha: um portal teletransporta e a célula de entrada nunca seria visitada.
    step = dir; visited.add(key(x+dx,y+dy)); route.push(back); break;
  }
  if (step === null && waiting && !blocked(x,y)) { wait(25); continue; }
  if (step === null && route.length) {
    const back=route[route.length-1];
    const entry=axes.find(axis=>axis[0]===back);
    if (entry && blocked(x+entry[1],y+entry[2])) { wait(15); continue; }
    step=route.pop();
  }
  if (step === null || !can_move(step)) {
    if (mechanisms()) { route=[]; visited=new Set(); continue; }
    stalls++; visited = new Set(); route = []; wait(15);
  } else {
    move(step);
    // Passo recusado (portão, armadilha, porta): não empilha retorno para uma célula onde não entrou.
    const [nx,ny] = get_position();
    if (nx === x && ny === y && route.length && !visited.has(key(x,y)+"!")) { route.pop(); stalls++; }
  }
}
${biome === 'Crystal' ? 'if (get_world_type() === WorldType.Dungeon) leave_dungeon();' : ''}`;

const MINOTAUR = CONFIG.dungeon.minotaur;

/**
 * Labirinto com Minotauro: DFS com pilha de retorno, BFS sobre o mapa conhecido para chaves, portas e fronteiras,
 * placas por paridade, runas por glifo e duelo com punição só na janela de recuperação. Mesmo comportamento do H/N da 07.
 */
export const mazeJavaScript = (size = 5) => `create_maze(${size});
enter_dungeon(Dungeon.Maze);
${adaptiveExplorer(false)}`;

function adaptiveExplorer(abyss: boolean) {
  const care = abyss
    ? `
const modifiers = get_abyss_modifiers() ?? [];
const trapWindow = modifiers.includes("Armadilhas afiadas") || modifiers.includes("Pressão crescente") ? 120 : 60;
const healThreshold = modifiers.some(name => ["Veneno persistente", "Chão incandescente", "Pressão crescente"].includes(name)) ? 65 : 50;
function care() {
  if (has_effect(Effect.Poisoned) && can_use_item(Item.Antidote)) use_item(Item.Antidote);
  else if (get_health() * 100 < get_max_health() * healThreshold) {
    if (can_use_item(Item.GreaterHealthPotion)) use_item(Item.GreaterHealthPotion);
    else if (can_use_item(Item.MinorHealthPotion)) use_item(Item.MinorHealthPotion);
  }
}`
    : '';
  return `const REC = ${MINOTAUR.recover + 5}, WIND = ${MINOTAUR.windup}, REACT = 80, LIMIT = ${abyss ? 4000 : 3000};
${care}
const DIRS = [North, East, South, West];
const DELTA = new Map([[North,[0,1]],[East,[1,0]],[South,[0,-1]],[West,[-1,0]]]);
const OPPOSITE = new Map([[North,South],[South,North],[East,West],[West,East]]);
const SIDES = new Map([[North,[East,West]],[South,[East,West]],[East,[North,South]],[West,[North,South]]]);
const key = (p) => p[0] + "," + p[1];
const step = (p, d) => { const [dx,dy] = DELTA.get(d); return [p[0]+dx, p[1]+dy]; };
const distance = (a, b) => Math.abs(a[0]-b[0]) + Math.abs(a[1]-b[1]);
function dirTo(a, b) {
  for (const d of DIRS) if (key(step(a,d)) === key(b)) return d;
  return null;
}
const seen = new Set(), walls = new Set(), held = new Set(), gone = new Set();
const known = new Map();      // célula -> [x,y]
const objs = new Map();       // id -> [tipo, posição]
const at = new Map();         // célula -> ids
const trapAt = new Map();     // célula -> armadilhas
const parity = new Map();
const state = { chest: false, mask: 0, out: false, n: 0, runes: 0 };
const START = get_position();
seen.add(key(START)); known.set(key(START), START);

function refresh() {
  for (const id of get_objects()) {
    if (objs.has(id)) continue;
    const p = get_object_position(id), kind = get_object_type(id);
    objs.set(id, [kind, p]);
    if (p === null) continue;
    if (!at.has(key(p))) at.set(key(p), []);
    at.get(key(p)).push(id);
    if (kind !== Object.Trap) continue;
    const cells = get_trap_cells(id);
    if (cells !== null) for (const c of cells) {
      if (!trapAt.has(key(c))) trapAt.set(key(c), []);
      trapAt.get(key(c)).push(id);
    }
  }
}
function kindAt(p, kind) {
  for (const id of at.get(key(p)) ?? []) if (objs.get(id)[0] === kind && !gone.has(id)) return id;
  return null;
}
function risky(p) {
  for (const trap of trapAt.get(key(p)) ?? []) {
    if (gone.has(trap)) continue;
    const status = get_trap_state(trap);
    if (status === null) continue;
    if (status !== TrapState.Idle) return true;
    const next = get_trap_next_activation(trap);
    if (next !== null && next - get_tick() < ${abyss ? 'trapWindow' : '60'}) return true;
  }
  return false;
}
function remember(cells) {
  for (const c of cells) { if (!known.has(key(c))) known.set(key(c), c); seen.add(key(c)); }
}

// --- duelo ---
const last = { p: null, lost: 0 };
function lookEnemy() {
  const behavior = get_enemy_behavior(1);
  if (behavior !== null) { last.p = get_enemy_position(1); last.lost = 0; }
  return behavior;
}
function stepCloser(target, farther) {
  const here = get_position();
  for (const d of DIRS) {
    const delta = distance(step(here,d), target) - distance(here, target);
    if ((farther ? delta > 0 : delta < 0) && can_move(d)) { move(d); remember([get_position()]); return true; }
  }
  return false;
}
function seek() {
  if (++last.lost > 12) return false;
  if (last.p === null) { wait(20); return true; }
  if (!stepCloser(last.p, false)) wait(10);
  return true;
}
function escape() {
  const here = get_position(), enemy = get_enemy_position(1);
  if (enemy === null) return false;
  let away = null;
  for (const d of DIRS) if (key(step(enemy, d)) === key(here)) away = d;
  if (away === null) return false;
  const cells = get_attack_cells(1);
  const danger = new Set((cells ?? []).map(key));
  for (const d of [away, ...SIDES.get(away)]) {
    if (!can_move(d)) continue;
    const ok = dodge(d);
    if (ok) remember([step(here,d), get_position()]);
    if (ok && danger.has(key(get_position()))) {
      for (const side of [...SIDES.get(d), d]) if (can_move(side)) { move(side); remember([get_position()]); return true; }
    }
    return ok;
  }
  return false;
}
const safe = (recovery, duration) => recovery >= 0 && recovery + REC + WIND - get_tick() >= duration + REACT;
function punish() {
  const impact = get_attack_impact_tick(1);
  if (impact === null || get_enemy_distance(1) !== 1) return false;
  const left = impact - get_tick();
  if (left >= 40 + REACT && can_cast(Skill.PowerStrike)) { cast(Skill.PowerStrike); return true; }
  if (left >= 100 + REACT) { attack(); return true; }
  return false;
}
function healBelow(percent) {
  if (get_health() * 100 >= get_max_health() * percent) return false;
  for (const item of [Item.GreaterHealthPotion, Item.MinorHealthPotion])
    if (can_use_item(item)) { use_item(item); return true; }
  return false;
}
const SPELLS = [Skill.Shock, Skill.ArcaneSlash, Skill.FireBurst, Skill.FrostStrike];
function fight() {
  let recovery = -1;
  while (true) {
    const behavior = lookEnemy();
    if (behavior === Behavior.Defeated) return;
    if (behavior === null) { if (!seek()) return; continue; }
    if (behavior === Behavior.Telegraphing) {
      recovery = -1;
      if (punish()) continue;
      if (!escape() && can_cast(Skill.Guard)) cast(Skill.Guard);
      continue;
    }
    const dist = get_enemy_distance(1);
    if (behavior === Behavior.Recovering && recovery < 0) recovery = get_tick();
    if (healBelow(45)) continue;
    if (behavior === Behavior.Recovering && safe(recovery, 40)) {
      const spell = SPELLS.find((s) => can_cast(s));
      if (spell !== undefined) { cast(spell); continue; }
      if (dist !== null && dist <= 1 && can_cast(Skill.PowerStrike)) { cast(Skill.PowerStrike); continue; }
      if (dist !== null && dist <= 1 && safe(recovery, 100)) { attack(); continue; }
    }
    if (dist === null) { wait(3); continue; }
    if (dist > 1) { const enemy = get_enemy_position(1); if (enemy === null || !stepCloser(enemy, false)) wait(3); continue; }
    wait(2);
  }
}

// --- exploração ---
function go(d) {
  ${abyss ? 'care();\n  if (get_health() * 100 < get_max_health() * healThreshold && can_cast(Skill.Heal)) cast(Skill.Heal);' : ''}
  const here = get_position(), next = step(here, d);
  for (let k = 0; k < 40 && risky(next) && !risky(here); k++) wait(5);
  const cost = get_move_cost(d);
  move(d);
  const p = get_position();
  if (key(p) === key(here)) { held.add(key(next)); return p; }
  for (const id of at.get(key(p)) ?? []) if (objs.get(id)[0] === Object.Plate) parity.set(id, 1 - (parity.get(id) ?? 0));
  if (!known.has(key(p))) known.set(key(p), p);
  if (!seen.has(key(p))) { seen.add(key(p)); refresh(); }
  return p;
}
function use(id) {
  if (!interact(id)) return false;
  const kind = objs.get(id)[0];
  if (kind === Object.Key || kind === Object.Chest) gone.add(id);
  ${abyss ? '' : 'if (kind === Object.Chest) state.chest = true;'}
  if (kind === Object.Entry || kind === Object.Exit) state.out = true;
  held.clear();
  return true;
}
function handle() {
  if (get_enemies().length > 0) fight();
  const here = get_position();
  for (const c of [here, ...DIRS.map((d) => step(here, d))]) {
    for (const id of at.get(key(c)) ?? []) {
      if (gone.has(id)) continue;
      const kind = objs.get(id)[0];
      if (kind === Object.Key || kind === Object.Chest) use(id);
      ${abyss ? 'else if (kind === Object.Exit && use(id)) return;' : ''}
      else if (kind === Object.Trap && get_trap_state(id) === TrapState.Idle) { interact(id); gone.add(id); }
    }
  }
}
function openWay(d, next) {
  const door = kindAt(next, Object.Door);
  if (door !== null) {
    const info = get_object_info(door);
    if (info !== null && !info.open && (!info.locked || get_keys().length > 0)) use(door);
    return can_move(d);
  }
  if (kindAt(next, Object.Gate) !== null) {
    for (let k = 0; k < 12 && !can_move(d)${abyss ? ' && !risky(get_position())' : ''}; k++) {
      ${abyss ? 'care();' : ''} wait(15);
    }
    return can_move(d);
  }
  return false;
}
function explore() {
  const stack = [];
  while (state.n < LIMIT && !state.out) {
    state.n++;
    if (get_world_type() !== WorldType.Dungeon) { state.out = true; return; }
    handle();
    if (state.out) return;
    const here = get_position();
    let moved = false;
    for (const d of DIRS) {
      const next = step(here, d);
      if (seen.has(key(next)) || walls.has(key(next))) continue;
      let ok = can_move(d);
      if (!ok && at.has(key(next))) ok = openWay(d, next);
      if (!ok && get_world_type() !== WorldType.Dungeon) { state.out = true; return; }
      if (!ok) {
        // parede só quando o terreno diz; bloqueio temporário (Minotauro, portão) fica em held
        if (at.has(key(next)) || get_tile_type(d) !== Tile.Wall) held.add(key(next)); else walls.add(key(next));
        continue;
      }
      if (get_tile_type(d) === Tile.Lava) { seen.add(key(next)); continue; }
      const p = go(d);
      if (key(p) !== key(here)) {
        seen.add(key(next));
        stack.push(key(p) === key(next) ? d : null);
        moved = true;
        break;
      }
    }
    if (!moved) {
      if (stack.length === 0) return;
      const d = stack.pop();
      if (d !== null) go(OPPOSITE.get(d));
    }
  }
}
function routeTo(targets) {
  const start = get_position();
  const previous = new Map([[key(start), null]]);
  const queue = [start];
  let hit = null;
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    if (targets.has(key(current))) { hit = current; break; }
    for (const d of DIRS) {
      const next = step(current, d);
      if (known.has(key(next)) && !previous.has(key(next)) && !held.has(key(next))) {
        previous.set(key(next), current); queue.push(next);
      }
    }
  }
  if (hit === null) return null;
  const route = [];
  for (let c = hit; key(c) !== key(start); c = previous.get(key(c))) route.push(c);
  return route.reverse();
}
function goto(targets) {
  for (let k = 0; k < 6; k++) {
    if (targets.has(key(get_position()))) return true;
    const route = routeTo(targets);
    if (route === null) return false;
    for (const next of route) {
      const d = dirTo(get_position(), next);
      if (d === null || key(go(d)) !== key(next)) break;
    }
  }
  return targets.has(key(get_position()));
}
function near(p) {
  const out = new Set();
  for (const c of [p, ...DIRS.map((d) => step(p, d))]) if (known.has(key(c))) out.add(key(c));
  return out;
}
function frontier() {
  const out = new Set();
  for (const [k, c] of known) for (const d of DIRS) {
    const next = key(step(c, d));
    if (!seen.has(next) && !walls.has(next) && !held.has(next)) out.add(k);
  }
  return out;
}
function pressPlates() {
  const plates = [...objs.keys()].filter((id) => objs.get(id)[0] === Object.Plate);
  const n = plates.length;
  if (n === 0 || n > 4 || state.mask >= 2 ** n - 1) return false;
  state.mask++;
  for (let k = 0; k < 3; k++) {
    const fix = plates.find((id, i) => (parity.get(id) ?? 0) !== (Math.floor(state.mask / 2 ** i) % 2));
    if (fix === undefined) break;
    const p = objs.get(fix)[1];
    if (key(get_position()) === key(p)) {
      const off = DIRS.find((d) => known.has(key(step(p, d))) && !at.has(key(step(p, d))));
      if (off !== undefined) go(off);
    }
    goto(new Set([key(p)]));
  }
  held.clear();
  return true;
}
function solveRunes() {
  const runes = [...objs.keys()].filter((id) => objs.get(id)[0] === Object.Rune);
  if (runes.length < 3 || state.runes >= 2) return false;
  state.runes++;
  for (let glyph = 1; glyph <= runes.length; glyph++) for (const id of runes) {
    const info = get_object_info(id);
    if (info !== null && info.glyph === glyph && !info.active && goto(near(objs.get(id)[1]))) interact(id);
  }
  held.clear();
  return true;
}
${
  abyss
    ? `
let mirrorMask = 0;
function solveMirrors() {
  const mirrors = [];
  for (const [id, [kind]] of objs) {
    if (kind === Object.Receiver && (get_object_info(id) ?? {}).lit) return false;
    if (kind === Object.Mirror) mirrors.push(id);
  }
  if (mirrors.length === 0 || mirrors.length > 4 || mirrorMask + 1 >= 2 ** mirrors.length) return false;
  mirrorMask++;
  for (let i = 0; i < mirrors.length; i++) {
    const id = mirrors[i];
    const info = get_object_info(id);
    const wanted = (mirrorMask >> i) & 1;
    if (info !== null && info.angle !== wanted && goto(near(objs.get(id)[1]))) interact(id);
  }
  held.clear();
  return true;
}`
    : ''
}

refresh();
for (let round = 0; round < 40 && !state.out; round++) {
  explore();
  if (state.out || get_world_type() !== WorldType.Dungeon) break;
  if (state.chest) {
    let back = false;
    for (const [id, [kind, p]] of objs) if (kind === Object.Entry && p !== null && goto(near(p))) back = use(id);
    if (!back) { wait(50); held.clear(); }
    continue;
  }
  let moved = false;
  for (const [id, [kind, p]] of objs) {
    if (gone.has(id) || p === null) continue;
    if ((kind === Object.Key${abyss ? ' || kind === Object.Exit' : ''}) && goto(near(p))) { use(id); moved = true; break; }
    if (kind === Object.Door && get_keys().length > 0 && goto(near(p))) { held.clear(); moved = true; break; }
  }
  if (moved) continue;
  const open = frontier();
  if (open.size > 0 && goto(open)) continue;
  if (${abyss ? 'solveMirrors() || ' : ''}solveRunes() || pressPlates()) continue;
  if (held.size > 0) { wait(50); held.clear(); continue; }
  break;
}`;
}

/**
 * Estratégia D. Estende o explorador adaptativo com os mecanismos e os modificadores públicos do Abismo.
 */
export const abyssJavaScript = (difficulty: string, floors: number) => {
  return `function prepare() {
  for (let n = 0; n < 4 && get_item_count(Item.Antidote) < 4 && can_craft(Recipe.Antidote); n++) craft(Recipe.Antidote);
  for (let n = 0; n < 8 && get_item_count(Item.GreaterHealthPotion) < 6 && can_craft(Recipe.GreaterHealthPotion); n++)
    craft(Recipe.GreaterHealthPotion);
  for (let n = 0; n < 10 && get_item_count(Item.MinorHealthPotion) < 10 && can_craft(Recipe.MinorHealthPotion); n++)
    craft(Recipe.MinorHealthPotion);
}
function recover() {
  for (let n = 0; n < 40 && get_health() < get_max_health(); n++) rest();
}
prepare();
recover();
enter_abyss("${difficulty}");
for (let floor = 1; floor <= ${floors}; floor++) {
  if (floor > 1) {
    recover();
    prepare();
    const potions = get_item_count(Item.MinorHealthPotion) + get_item_count(Item.GreaterHealthPotion);
    if (!can_descend() || get_health() * 2 <= get_max_health() || potions === 0) break;
    descend();
  }
  {
${adaptiveExplorer(true)}
  }
  if (get_world_type() === WorldType.Dungeon || get_health() <= 0) break;
}
if (get_world_type() === WorldType.Dungeon) leave_dungeon();
else extract();
`;
};
