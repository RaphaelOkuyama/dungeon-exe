import { JAVASCRIPT_CHALLENGE_REFERENCES } from '../challenges/javascriptStrategies';
import { exploreJavaScript, fightJavaScript } from '../balance/javascriptStrategies';

export const JAVASCRIPT_TARIFF = 'function custo(q) { return q < 6 ? q * 3 : 2 * q + 5; }';
export const JAVASCRIPT_TARIFF_MUTANTS = [
  'function custo(q) { return 3 * q; }',
  'function custo(q) { return q < 5 ? 3 * q : 2 * q + 4; }',
  'function custo(q) { return q === 0 ? 1 : q < 6 ? 3 * q : 2 * q + 5; }',
];

const renewableFarm = `while (true) {
  if (enemy_nearby()) {
    attack();
    if (!enemy_nearby()) collect();
  }
  wait(30);
}`;
const renewableSummon = (
  distance: number,
  kind: string,
  resource: string,
  cap: number,
  circle: boolean,
) => `for (let i = 0; i < ${distance}; i++) move(East);
clear_tile();
${circle ? 'prepare_circle();' : ''}
while (true) {
  const state = get_enemy_state();
  if (state === EnemyState.Ready) attack();
  else if (state === EnemyState.Defeated) collect();
  else if (state === EnemyState.Failed) {
    clear_tile();
    ${circle ? 'if (get_tile_type() === Tile.Stone) prepare_circle();' : ''}
  } else if (state === EnemyState.Empty) {
    // estoque cheio: espera mais longa poupa instruções sem perder reposição
    if (get_resource(Resource.${resource}) >= ${cap}) { wait(100); continue; }
    if (can_summon(Enemy.${kind})) summon(Enemy.${kind});
  }
  wait(25);
}`;
const renewableOperator = (
  building: string,
  recipe: string,
  condition: string,
  pause: string,
) => `function facility(type) {
  for (const id of get_facilities()) if (get_facility_type(id) === type) return id;
  return null;
}
function produce(site, recipe) {
  const job = enqueue_production(site, recipe, 1);
  if (job !== null) while (!collect_production(job)) wait(35);
}
const site = facility(Building.${building});
while (true) {
  if (${condition}) produce(site, IndustrialRecipe.${recipe});
  ${pause}
}`;
const harvest = `const initialGel = get_resource(Resource.Gelatin);
while (get_gold() < lab_param("saldo") || get_resource(Resource.Gelatin) <= initialGel) {
  if (enemy_nearby()) attack();
  else { collect(); wait(12); }
}`;
const patrol = `for (let row = 0; row < 3; row++) {
  move(East); move(East); move(East); move(North);
}`;
const refine = (
  count: string,
  recipe = 'ConcentratedGel',
  station = 2,
) => `for (let i = 0; i < ${count}; i++) {
  const job = enqueue_production(${station}, IndustrialRecipe.${recipe}, 1);
  while (get_job_state(job) !== "READY") wait(8);
  collect_production(job);
}`;
const circuit = `function gate(kind, inputs) {
  const id = place_component(kind);
  for (let port = 0; port < inputs.length; port++) connect_components(inputs[port], id, port);
  return id;
}
const input = get_inputs();
const a = input[0], b = input[1], c = input[2];
let output;
switch (input.length) {
  case 1: output = gate(Component.Not, [a]); break;
  case 2: output = gate(Component.And, [a, gate(Component.Not, [b])]); break;
  default:
    const ab = gate(Component.And, [a,b]);
    const withC = gate(Component.And, [c, gate(Component.Or, [a,b])]);
    output = gate(Component.Or, [ab, withC]);
}
connect_components(output, get_outputs()[0]);
submit_circuit();`;

export const JAVASCRIPT_REFERENCES: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    Object.entries(JAVASCRIPT_CHALLENGE_REFERENCES).map(([kind, source]) => [`desafio-${kind}`, [source]]),
  ),
  dobro: ['function resolver(n) { return n + n; }'],
  sinal: ['function resolver(n) { return Math.sign(n); }'],
  'soma-ate': ['function resolver(n) { return n * (n + 1) / 2; }'],
  custo: [JAVASCRIPT_TARIFF],
  'prova-fundamentos': [
    `function resolver(n, saldo) {
  let turno = 1;
  while (turno <= n && turno <= saldo) { saldo -= turno; turno++; }
  return turno - 1;
}`,
  ],
  positivos: ['function resolver(xs) { return xs.filter(n => n > 0); }'],
  frequencias: [
    `function resolver(xs) {
  const frequencies = {};
  for (const rune of xs) frequencies[rune] = (frequencies[rune] ?? 0) + 1;
  return frequencies;
}`,
  ],
  distintos: ['function resolver(xs) { return new Set(xs).size; }'],
  pilha: [
    `function resolver(code) {
  const stack = [];
  for (const char of code) {
    if (char === "(" || char === "[") stack.push(char);
    else if (stack.pop() !== (char === ")" ? "(" : "[")) return false;
  }
  return stack.length === 0;
}`,
  ],
  'prova-estruturas': ['function resolver(xs, vagas) { return Array.from(new Set(xs)).slice(0, vagas); }'],
  ordenar: ['function resolver(xs) { return xs.slice().sort((a,b) => a-b); }'],
  busca: [
    `function resolver(xs, alvo) {
  let a = 0, b = xs.length;
  while (a < b) {
    const ponto = a + Math.floor((b - a) / 2);
    if (xs[ponto] >= alvo) b = ponto;
    else a = ponto + 1;
  }
  return xs[a] === alvo ? a : -1;
}`,
  ],
  alcance: [
    `function resolver(grafo, inicio) {
  const vistos = new Set([inicio]);
  for (const no of vistos) for (const vizinho of grafo[no]) vistos.add(vizinho);
  return vistos.size;
}`,
  ],
  distancia: [
    `function resolver(g, inicio, alvo) {
  const dist = new Map([[inicio, 0]]);
  for (const no of dist.keys()) {
    if (no === alvo) return dist.get(no);
    for (const filho of g[no]) if (!dist.has(filho)) dist.set(filho, dist.get(no) + 1);
  }
  return -1;
}`,
  ],
  'prova-algoritmos': [
    `function resolver(g, inicio, alvo) {
  const dist = g.map(() => Infinity);
  dist[inicio] = 0;
  for (let passo = 1; passo < g.length; passo++) {
    let mudou = false;
    for (let no = 0; no < g.length; no++) for (const [destino, peso] of g[no]) {
      const viagem = dist[no] + peso;
      if (viagem < dist[destino]) { dist[destino] = viagem; mudou = true; }
    }
    if (!mudou) break;
  }
  return Number.isFinite(dist[alvo]) ? dist[alvo] : -1;
}`,
  ],
  'estado-slime': [harvest],
  'combate-limpo': [
    `let remaining = lab_param("lotes");
while (remaining > 0) {
  if (!enemy_nearby()) { wait(15); continue; }
  attack();
  if (!enemy_nearby()) remaining--;
}`,
  ],
  priorizar: [
    `function resolver(xs) {
  let melhor = -1, prioridade = -Infinity;
  for (const [id, valor] of xs) if (valor > prioridade) { melhor = id; prioridade = valor; }
  return melhor;
}`,
  ],
  patrulha: [patrol],
  'prova-estrategia': [harvest],
  contador: Array<string>(2).fill('for (let i = 0; i < lab_param("lotes"); i++) atomic_add("lotes", 1);'),
  'sinal-guilda': [
    'const n = lab_param("lotes"); send_message(2, n); shared_set("enviado", n);',
    'const mensagem = wait_message(200); if (mensagem !== null) shared_set("recebido", mensagem[1]);',
  ],
  'fila-guilda': [
    'for (let i = 0; i < lab_param("lotes"); i++) enqueue_task("lote", i);',
    'let done = 0; while (done < lab_param("lotes")) { const tarefa = claim_task("lote"); if (tarefa === null) wait(4); else if (complete_task(tarefa[0])) done++; }',
  ],
  refinaria: [refine('lab_param("lotes")')],
  'prova-sistemas': [refine('1'), refine('1')],
  'testes-custo': [
    'function test_tarifa() { assert_equal(custo(0), 0); assert_equal(custo(5), 15); assert_equal(custo(7), 19); }',
  ],
  corrigir: ['function resolver(xs) { return xs.reduce((sum, n) => n % 2 === 0 ? sum + n : sum, 0); }'],
  otimizar: ['function resolver(n) { return n % 2 === 0 ? (n / 2) * (n + 1) : n * ((n + 1) / 2); }'],
  rocket: [circuit],
  'prova-engenharia': [
    `switch (lab_param("etapa")) {
      case 1: { ${harvest} break; }
      case 2: { ${patrol} break; }
      default: { const lotes = lab_param("lotes"); shared_set("soma", lotes * (lotes + 1) / 2); }
    }`,
    `switch (lab_param("etapa")) {
      case 1: { ${refine('lab_param("lotes")')} break; }
      case 2: { ${patrol} break; }
      default: {
        let sum = shared_get("soma");
        while (sum === null) { wait(5); sum = shared_get("soma"); }
        assert_true(sum >= lab_param("lotes")); shared_set("validado", sum);
      }
    }`,
  ],
  'vez-da-guilda': Array<string>(2).fill(
    'if (acquire_lock("forja", 400)) { atomic_add("protegido", 1); wait(20); release_lock("forja"); }',
  ),
  'mapa-cooperativo': [patrol, patrol],
  'cartografia-criptas': [exploreJavaScript('Crypt')],
  'cavernas-ponderadas': [exploreJavaScript('Crystal')],
  'escaramuca-tatica': [fightJavaScript('Skirmish')],
  'capturar-ladrao': [fightJavaScript('GoblinRaid')],
  'carga-hidraulica': [refine('1', 'ArcaneCharge', 5)],
  'refino-em-cascata': [refine('1') + '\n' + refine('1', 'BoneAlloy')],
  'cadeia-renovavel': [
    renewableFarm,
    renewableSummon(1, 'Skeleton', 'Bones', 24, false),
    renewableSummon(2, 'CrystalElemental', 'Crystals', 30, true),
    renewableSummon(3, 'Golem', 'Cores', 12, true),
    renewableOperator('ArcaneTower', 'ArcaneCharge', 'get_resource(Resource.Energy) < 18', 'wait(180);'),
    renewableOperator('Refinery', 'ConcentratedGel', 'get_material_stock(Material.gel) < 6', 'wait(170);'),
    renewableOperator(
      'ExpeditionHall',
      'TravelRations',
      'get_resource(Resource.Energy) >= 8 && get_material_stock(Material.gel) >= 1',
      'wait(750); wait(750);',
    ),
    'move(North);\n' + renewableFarm,
  ],
  'repor-pocoes': ['craft(Recipe.MinorHealthPotion, lab_param("lotes"));'],
  'orcamento-de-lotes': [
    `function resolver(custos, saldo) {
  const ordem = custos.slice().sort((a,b) => a-b);
  let pagos = 0;
  for (const custo of ordem) { if (custo > saldo) break; saldo -= custo; pagos++; }
  return pagos;
}`,
  ],
};
