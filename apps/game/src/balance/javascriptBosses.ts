/**
 * Porte manual, para JavaScript, das referências Python de chefes (`strategies06.ts` LIB, `stratH` e
 * `bossFinal.ts`). Mesma percepção, mesmas decisões e mesma ordem de sensores; nada é traduzido em
 * tempo de execução.
 */
export const JS_COMBAT_LIB = `
const key = (x, y) => x + "," + y;
function dangerCells() {
  const cells = new Set();
  for (const a of get_incoming_attacks()) {
    const got = get_attack_cells(a);
    if (got !== null) for (const [x, y] of got) cells.add(key(x, y));
  }
  return cells;
}
function after(d) {
  const [x, y] = get_position();
  if (d === North) return [x, y + 1];
  if (d === East) return [x + 1, y];
  if (d === South) return [x, y - 1];
  return [x - 1, y];
}
function stepToward(e) {
  const [x, y] = get_position();
  const pe = get_enemy_position(e);
  if (pe === null) return false;
  const [ex, ey] = pe;
  if (ex > x && move(East)) return true;
  if (ex < x && move(West)) return true;
  if (ey > y && move(North)) return true;
  if (ey < y && move(South)) return true;
  for (const d of [East, North, West, South]) if (move(d)) return true;
  return false;
}
function escape() {
  const cells = dangerCells();
  for (const d of [North, East, South, West]) {
    if (can_move(d) && !cells.has(key(...after(d)))) { move(d); return true; }
  }
  for (const d of [North, East, South, West]) {
    if (can_move(d)) {
      move(d);
      for (const d2 of [North, East, South, West]) {
        if (can_move(d2) && !cells.has(key(...after(d2)))) { move(d2); return true; }
      }
    }
  }
  return false;
}
function threatened() {
  // Mesma ordem de sensores do Python (\`get_position() in danger_cells()\`).
  const here = get_position();
  return dangerCells().has(key(...here));
}
function prio(t) {
  if (t === "archer") return 0;
  if (t === "goblin") return 1;
  if (t === "vampire") return 2;
  if (t === "spider") return 3;
  if (t === "skeleton_guard") return 4;
  if (t === "slime_king" || t === "skeleton_emperor") return 8;
  return 5;
}
function pickTarget() {
  let best = -1, bestP = 99, bestD = 99;
  for (const e of get_enemies()) {
    const d = get_enemy_distance(e);
    const t = get_enemy_type(e);
    if (d !== null && t !== null) {
      const p = prio(t);
      if (p < bestP || (p === bestP && d < bestD)) { best = e; bestP = p; bestD = d; }
    }
  }
  return best;
}
const active = () => get_encounter_state() !== EncounterState.NotStarted;
`;

/** Mágica por resistência, como `stratH` (H_BODY). */
export const JS_MAGIC_BODY = `
const SPELLS = [[Skill.FireBurst, DamageType.Fire], [Skill.ArcaneSlash, DamageType.Arcane],
  [Skill.Shock, DamageType.Lightning], [Skill.FrostStrike, DamageType.Ice]];
function bestSpell(t) {
  let best = null, bestR = 2.0;
  for (const [skill, element] of SPELLS) {
    const r = get_enemy_resistance(element, t);
    if (r !== null && r < bestR && can_cast(skill, t)) { best = skill; bestR = r; }
  }
  return best;
}
while (active()) {
  if (has_effect(Effect.Poisoned) && can_use_item(Item.Antidote)) use_item(Item.Antidote);
  else if (get_health() * 100 < get_max_health() * 40 && can_use_item(Item.GreaterHealthPotion))
    use_item(Item.GreaterHealthPotion);
  else if (get_mana() < 10 && can_use_item(Item.GreaterManaPotion)) use_item(Item.GreaterManaPotion);
  else if (threatened()) escape();
  else if (get_health() * 100 < get_max_health() * 45 && can_cast(Skill.Heal)) cast(Skill.Heal);
  else {
    const t = pickTarget();
    if (t < 0) wait(10);
    else {
      const d = get_enemy_distance(t);
      const sp = bestSpell(t);
      if (d === null) wait(5);
      else if (sp !== null) cast(sp, t);
      else if (d <= 1) attack(t);
      else if (d <= 3 && can_cast(Skill.Charge, t)) cast(Skill.Charge, t);
      else if (get_mana() < 10 && d > 2) wait(30);
      else stepToward(t);
    }
  }
}
`;

export const jsMagic = (enc: string) =>
  `${JS_COMBAT_LIB}\nenter_encounter(Encounter.${enc});\n${JS_MAGIC_BODY}`;

/** Tática física de chefe, como `tacticalBoss` em `bossFinal.ts`. */
export function jsTacticalBoss(enc: string, style: 'melee' | 'defensive' | 'hybrid'): string {
  const spell = enc === 'AncientHydra' ? 'FrostStrike' : 'FireBurst';
  return `${JS_COMBAT_LIB}
function approach(t) {
  const [x, y] = get_position();
  const p = get_enemy_position(t);
  if (p === null) return;
  const [ex, ey] = p;
  if (ex > x && can_move(East)) move(East);
  else if (ex < x && can_move(West)) move(West);
  else if (ey > y && can_move(North)) move(North);
  else if (ey < y && can_move(South)) move(South);
  else for (const d of [North, East, South, West]) if (can_move(d)) { move(d); break; }
}

function sidestep(t) {
  const cells = dangerCells();
  const here = get_position();
  if (!cells.has(key(...here))) return false;
  const p = get_enemy_position(t);
  let best = null, gap = 999;
  for (const d of [East, North, South, West]) {
    if (can_move(d)) {
      const [x, y] = after(d);
      if (!cells.has(key(x, y))) {
        if (p === null) { move(d); return true; }
        const delta = Math.abs(x - p[0]) + Math.abs(y - p[1]);
        if (delta < gap) { best = d; gap = delta; }
        if (gap === 1) break;
      }
    }
  }
  if (best !== null) { move(best); return true; }
  return escape();
}
enter_encounter(Encounter.${enc});
let t = -1;
while (active()) {
  if (get_incoming_attacks().length > 0) {
    ${style === 'defensive' ? 'if (can_cast(Skill.Guard)) cast(Skill.Guard);\n    else if (sidestep(t)) continue;' : 'if (sidestep(t)) continue;'}
  }
  if (get_health() * 10 <= get_max_health() * 5) {
    if (can_use_item(Item.GreaterHealthPotion)) use_item(Item.GreaterHealthPotion);
    else if (can_cast(Skill.Heal)) cast(Skill.Heal);
  }${
    enc === 'SkeletonEmperor'
      ? ` else if (get_mana() < 10 && can_use_item(Item.GreaterManaPotion)) use_item(Item.GreaterManaPotion);
  if (get_enemies().length > 1 && get_enemy_type(t) === "skeleton_emperor") t = pickTarget();`
      : ''
  }
  let d = get_enemy_distance(t);
  if (d === null) {
    t = pickTarget();
    if (t < 0) { wait(10); continue; }
    d = get_enemy_distance(t);
  }
  if (d === null) continue;
  if (d <= 1) {
    if (can_cast(Skill.PowerStrike, t)) cast(Skill.PowerStrike, t);
    else attack(t);
  } else if (can_cast(Skill.Charge, t)) cast(Skill.Charge, t);
  ${style === 'hybrid' ? `else if (can_cast(Skill.${spell}, t)) cast(Skill.${spell}, t);` : ''}
  else approach(t);
}
`;
}

/** Golpe físico só com orçamento de reação. Consulta a ameaça antes de cura ou seleção de alvo. */
export const JS_SLIME_MELEE = `enter_encounter(Encounter.SlimeKing);
const dirs = [[East,1,0],[North,0,1],[South,0,-1],[West,-1,0]];
const maxHP = get_max_health();
let target = null;
while (get_world_type() === WorldType.Combat) {
  const threats = get_incoming_attacks();
  if (threats.length > 0) {
    const [x,y] = get_position();
    let moved = false;
    for (const id of threats) {
      const cells = get_attack_cells(id);
      if (cells === null || !cells.some(p => p[0] === x && p[1] === y)) continue;
      let exit = null;
      for (const [d,dx,dy] of dirs) {
        if (!can_move(d)) continue;
        if (exit === null) exit = d;
        if (!cells.some(p => p[0] === x+dx && p[1] === y+dy)) {
          moved = move(d);
          if (moved) break;
        }
      }
      if (!moved && exit !== null) moved = dodge(exit);
      if (moved) break;
    }
    if (moved) continue;
  }
  let gap = target === null ? null : get_enemy_distance(target);
  if (gap === null || gap > 1) {
    for (const id of get_enemies()) {
      const distance = get_enemy_distance(id);
      if (distance !== null && (gap === null || distance < gap)) { target = id; gap = distance; }
      if (gap === 1) break;
    }
  }
  if (get_health() * 2 < maxHP && can_use_item(Item.GreaterHealthPotion)) {
    use_item(Item.GreaterHealthPotion); continue;
  }
  if (gap === null) { wait(8); continue; }
  if (gap <= 1) {
    if (can_cast(Skill.PowerStrike, target)) cast(Skill.PowerStrike, target);
    else attack(target);
    continue;
  }
  if (gap <= 3 && can_cast(Skill.Charge, target)) { cast(Skill.Charge, target); continue; }
  const p = get_enemy_position(target);
  if (p === null) { wait(4); continue; }
  const [x,y] = get_position();
  let moved = false;
  for (const [d,dx,dy] of dirs) {
    if ((p[0]-x)*dx+(p[1]-y)*dy > 0 && can_move(d)) { moved = move(d); break; }
  }
  if (!moved) wait(5);
}`;
/** Arena e Boss Rush (família H da 13): abre a tentativa, luta cada etapa e decide seguir com `continue_endgame`. */
export const jsEndgameProgram = (open: string) => `${JS_COMBAT_LIB}
${open};
while (true) {
  {
${JS_MAGIC_BODY}
  }
  if (get_endgame_stage() === null || !continue_endgame()) break;
}
`;

/** Aliado da guilda: entra em cada etapa aberta pelo líder e luta enquanto houver aliados. */
export const jsEndgameAlly = () => {
  const body = JS_MAGIC_BODY.replace('while (active()) {', 'while (get_allies().length > 0) {');
  if (body === JS_MAGIC_BODY) throw new Error('corpo mágico mudou');
  return `${JS_COMBAT_LIB}
for (let tries = 0; tries < 600; tries++) {
  if (!join_ally_encounter(1)) { wait(50); continue; }
  {
${body}
  }
}
`;
};
