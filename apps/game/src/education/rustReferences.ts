import { rustSource } from '@dungeon/scripting';
import { exploreRust, fightRust } from '../balance/rustStrategies';
import { RUST_CHALLENGE_REFERENCES } from '../challenges/rustStrategies';

export const RUST_TARIFF = `fn custo(qtd: i32) -> i32 {
    if qtd <= 5 { return qtd * 3; }
    qtd * 2 + 5
}`;

export const RUST_TARIFF_MUTANTS = [
  'fn custo(qtd: i32) -> i32 { qtd * 3 }',
  'fn custo(qtd: i32) -> i32 {\n    if qtd < 5 { return qtd * 3; }\n    qtd * 2 + 4\n}',
  'fn custo(qtd: i32) -> i32 {\n    if qtd == 0 { return 1; }\n    if qtd <= 5 { return qtd * 3; }\n    qtd * 2 + 5\n}',
];

const PARAM = `fn param(name: &str) -> i32 {
    lab_param(name).unwrap_or(0)
}`;

const indent = (code: string) => code.replace(/^(?=.)/gm, '    ');
const run = (...bodies: string[]) => bodies.map((body) => rustSource(indent(body), PARAM));
const fn = (source: string) => [rustSource('', source)];

const patrol = 'for _ in 0..3 {\n    for _ in 0..3 { move(East); }\n    move(North);\n}';

const harvest = `let initial = get_resource(Resource::Gelatin);
while get_gold() < (param("saldo") as i64) || get_resource(Resource::Gelatin) <= initial {
    if enemy_nearby() {
        attack();
    } else {
        collect();
        wait(12);
    }
}`;

const refine = (n: string, recipe = 'ConcentratedGel', site = 2) => `{
    let total = ${n};
    let mut i = 0;
    while i < total {
        let lot = match enqueue_production(${site}, IndustrialRecipe::${recipe}, 1) {
            Some(id) => id,
            None => { wait(12); continue; }
        };
        while get_job_state(lot) != "READY" { wait(8); }
        collect_production(lot);
        i += 1;
    }
}`;

const signal = `if acquire_lock("forja", 400) {
    atomic_add("protegido", 1);
    wait(20);
    release_lock("forja");
}`;

const farm = `loop {
    if enemy_nearby() {
        attack();
        if !enemy_nearby() { collect(); }
    }
    wait(40);
}`;

const summonAt = (distance: number, enemy: string, resource: string, limit: number) =>
  rustSource(`    for _ in 0..${distance} { move(East); }
    clear_tile();
    ${distance > 1 ? 'prepare_circle();' : ''}
    loop {
        match get_enemy_state() {
            EnemyState::Ready => { attack(); }
            EnemyState::Defeated => { collect(); }
            EnemyState::Failed => {
                clear_tile();
                ${distance > 1 ? 'if get_tile_type() == Tile::Stone { prepare_circle(); }' : ''}
            }
            EnemyState::Empty => {
                if get_resource(Resource::${resource}) >= ${limit} {
                    wait(240);
                    continue;
                }
                if can_summon(Enemy::${enemy}) { summon(Enemy::${enemy}); }
            }
            _ => {}
        }
        wait(${enemy === 'CrystalElemental' ? 40 : 65});
    }`);

const operate = (building: string, recipe: string, condition: string, pause: string) =>
  rustSource(`    let mut site = -1;
    for id in get_facilities() {
        if get_facility_type(id) == Some(Building::${building}) { site = id; }
    }
    loop {
        if ${condition} {
            if let Some(job) = enqueue_production(site, IndustrialRecipe::${recipe}, 1) {
                while !collect_production(job) { wait(35); }
            }
        }
        ${pause}
    }`);

export const RUST_REFERENCES: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    Object.entries(RUST_CHALLENGE_REFERENCES).map(([challenge, code]) => ['desafio-' + challenge, [code]]),
  ),
  'cartografia-criptas': [exploreRust('Crypt')],
  'cavernas-ponderadas': [exploreRust('Crystal')],
  'escaramuca-tatica': [fightRust('Skirmish')],
  'capturar-ladrao': [fightRust('GoblinRaid')],
  'cadeia-renovavel': [
    rustSource(indent(farm)),
    summonAt(1, 'Skeleton', 'Bones', 24),
    summonAt(2, 'CrystalElemental', 'Crystals', 31),
    summonAt(3, 'Golem', 'Cores', 12),
    operate('ArcaneTower', 'ArcaneCharge', 'get_resource(Resource::Energy) < 18', 'wait(240);'),
    operate('Refinery', 'ConcentratedGel', 'get_material_stock(Material::gel) < 2', 'wait(240);'),
    operate(
      'ExpeditionHall',
      'TravelRations',
      'get_resource(Resource::Energy) >= 8 && get_material_stock(Material::gel) >= 1',
      'wait(750);\n        wait(750);\n        wait(750);',
    ),
    rustSource(indent('move(North);\n' + farm)),
  ],
  dobro: fn('fn resolver(n: i32) -> i32 { n + n }'),
  sinal: fn(`fn resolver(n: i32) -> i32 {
    if n == 0 { return 0; }
    if n < 0 { return -1; }
    1
}`),
  'soma-ate': fn('fn resolver(n: i64) -> i64 { n * (n + 1) / 2 }'),
  custo: fn(RUST_TARIFF),
  'prova-fundamentos': fn(`fn resolver(n: i32, mut saldo: i32) -> i32 {
    let mut i = 1;
    while i <= n && i <= saldo {
        saldo -= i;
        i += 1;
    }
    i - 1
}`),
  positivos: fn(`fn resolver(dados: Vec<i32>) -> Vec<i32> {
    let mut saida: Vec<i32> = Vec::new();
    for x in dados {
        if x > 0 { saida.push(x); }
    }
    saida
}`),
  frequencias: fn(`use std::collections::HashMap;
fn resolver(dados: Vec<String>) -> HashMap<String, i32> {
    let mut contagem: HashMap<String, i32> = HashMap::new();
    for d in dados {
        let n = match contagem.get(&d) { Some(v) => *v, None => 0 };
        contagem.insert(d, n + 1);
    }
    contagem
}`),
  distintos: fn(`use std::collections::HashSet;
fn resolver(dados: Vec<i32>) -> i32 {
    let mut unicos: HashSet<i32> = HashSet::new();
    for x in dados { unicos.insert(x); }
    unicos.len() as i32
}`),
  pilha: fn(`fn resolver(codigo: String) -> bool {
    let mut pilha: Vec<char> = Vec::new();
    for c in codigo.chars() {
        if c == '(' || c == '[' {
            pilha.push(c);
            continue;
        }
        let abre = if c == ']' { '[' } else { '(' };
        if pilha.is_empty() || *pilha.last().unwrap() != abre { return false; }
        pilha.pop();
    }
    pilha.is_empty()
}`),
  'prova-estruturas': fn(`use std::collections::HashSet;
fn resolver(dados: Vec<String>, n: i32) -> Vec<String> {
    let mut fila: Vec<String> = Vec::new();
    let mut vistos: HashSet<String> = HashSet::new();
    for d in dados {
        if (fila.len() as i32) >= n { break; }
        if vistos.insert(d.clone()) { fila.push(d); }
    }
    fila
}`),
  ordenar: fn(`fn resolver(mut dados: Vec<i32>) -> Vec<i32> {
    dados.sort();
    dados
}`),
  busca: fn(`fn resolver(dados: Vec<i32>, alvo: i32) -> i32 {
    let mut a: usize = 0;
    let mut b: usize = dados.len();
    while a < b {
        let meio = a + (b - a) / 2;
        if dados[meio] < alvo { a = meio + 1; }
        else { b = meio; }
    }
    if a < dados.len() && dados[a] == alvo { return a as i32; }
    -1
}`),
  alcance: fn(`fn resolver(grafo: Vec<Vec<i32>>, inicio: i32) -> i32 {
    let mut visto = vec![false; grafo.len()];
    let mut fila = vec![inicio];
    visto[inicio as usize] = true;
    let mut i: usize = 0;
    while i < fila.len() {
        let no = fila[i] as usize;
        for filho in &grafo[no] {
            if !visto[*filho as usize] {
                visto[*filho as usize] = true;
                fila.push(*filho);
            }
        }
        i += 1;
    }
    fila.len() as i32
}`),
  distancia: fn(`fn resolver(grafo: Vec<Vec<i32>>, inicio: i32, alvo: i32) -> i32 {
    let mut dist = vec![-1; grafo.len()];
    let mut fila = vec![inicio];
    dist[inicio as usize] = 0;
    let mut i: usize = 0;
    while i < fila.len() {
        let no = fila[i];
        if no == alvo { return dist[no as usize]; }
        for filho in &grafo[no as usize] {
            if dist[*filho as usize] < 0 {
                dist[*filho as usize] = dist[no as usize] + 1;
                fila.push(*filho);
            }
        }
        i += 1;
    }
    -1
}`),
  'prova-algoritmos': fn(`fn resolver(grafo: Vec<Vec<Vec<i32>>>, inicio: i32, alvo: i32) -> i32 {
    let inf = i32::MAX;
    let mut dist = vec![inf; grafo.len()];
    dist[inicio as usize] = 0;
    for _ in 1..grafo.len() {
        for no in 0..grafo.len() {
            if dist[no] == inf { continue; }
            for par in &grafo[no] {
                let to = par[0] as usize;
                if dist[no] + par[1] < dist[to] { dist[to] = dist[no] + par[1]; }
            }
        }
    }
    if dist[alvo as usize] == inf { -1 } else { dist[alvo as usize] }
}`),
  'estado-slime': run(harvest),
  'combate-limpo': run(`let mut n = param("lotes");
while n > 0 {
    if !enemy_nearby() {
        wait(15);
        continue;
    }
    attack();
    if !enemy_nearby() { n -= 1; }
}`),
  priorizar: fn(`fn resolver(lotes: Vec<Vec<i32>>) -> i32 {
    if lotes.is_empty() { return -1; }
    let mut best_id = lotes[0][0];
    let mut best_val = lotes[0][1];
    for l in &lotes {
        if l[1] > best_val {
            best_val = l[1];
            best_id = l[0];
        }
    }
    best_id
}`),
  patrulha: run(patrol),
  'prova-estrategia': run(harvest),
  contador: run(...Array<string>(2).fill('for _ in 0..param("lotes") { atomic_add("lotes", 1); }')),
  'sinal-guilda': run(
    'let n = param("lotes");\nsend_message(2, n);\nshared_set("enviado", n);',
    'let dado = wait_message(200);\nif !dado.is_empty() { shared_set("recebido", dado[1].clone()); }',
  ),
  'fila-guilda': run(
    'for i in 0..param("lotes") { enqueue_task("lote", i); }',
    `let mut n = 0;
while n < param("lotes") {
    let tarefa = claim_task("lote");
    if tarefa.is_empty() { wait(4); }
    else if complete_task(tarefa[0].as_i64()) { n += 1; }
}`,
  ),
  refinaria: run(refine('param("lotes")')),
  'prova-sistemas': run(refine('1'), refine('1')),
  'testes-custo': fn(
    'fn test_tarifa() {\n    assert_equal(custo(0), 0);\n    assert_equal(custo(5), 15);\n    assert_equal(custo(7), 19);\n}',
  ),
  corrigir: fn(`fn resolver(xs: Vec<i32>) -> i32 {
    let mut soma = 0;
    for x in xs {
        if x % 2 == 0 { soma += x; }
    }
    soma
}`),
  otimizar: fn('fn resolver(n: i64) -> i64 { n * (n + 1) / 2 }'),
  rocket: [
    rustSource(
      `    let inputs = get_inputs();
    let a = inputs[0];
    let output = if inputs.len() == 1 {
        gate(Component::Not, a, -1)
    } else if inputs.len() == 2 {
        gate(Component::And, a, gate(Component::Not, inputs[1], -1))
    } else {
        let b = inputs[1];
        let c = inputs[2];
        let left = gate(Component::And, a, b);
        let right = gate(Component::And, c, gate(Component::Or, a, b));
        gate(Component::Or, left, right)
    };
    connect_components(output, get_outputs()[0]);
    submit_circuit();`,
      `fn gate(kind: Component, first: i32, second: i32) -> i32 {
    let id = place_component(kind);
    connect_components(first, id, 0);
    if second >= 0 { connect_components(second, id, 1); }
    id
}`,
    ),
  ],
  'prova-engenharia': run(
    `match param("etapa") {
    1 => {
${indent(indent(harvest))}
    }
    2 => {
${indent(indent(patrol))}
    }
    _ => {
        let n = param("lotes");
        shared_set("soma", n * (n + 1) / 2);
    }
}`,
    `match param("etapa") {
    1 => {
${indent(indent(refine('param("lotes")')))}
    }
    2 => {
${indent(indent(patrol))}
    }
    _ => {
        let mut soma = shared_get("soma");
        while soma.is_null() {
            wait(5);
            soma = shared_get("soma");
        }
        assert_true(soma.as_i64() >= (param("lotes") as i64));
        shared_set("validado", soma);
    }
}`,
  ),
  'vez-da-guilda': run(signal, signal),
  'mapa-cooperativo': run(patrol, patrol),
  'carga-hidraulica': run(refine('1', 'ArcaneCharge', 5)),
  'refino-em-cascata': run(refine('1') + '\n' + refine('1', 'BoneAlloy')),
  'repor-pocoes': run('craft(Recipe::MinorHealthPotion, param("lotes"));'),
  'orcamento-de-lotes': fn(`fn resolver(mut custos: Vec<i32>, mut saldo: i32) -> i32 {
    custos.sort();
    let mut total = 0;
    for c in custos {
        if c > saldo { break; }
        saldo -= c;
        total += 1;
    }
    total
}`),
};
