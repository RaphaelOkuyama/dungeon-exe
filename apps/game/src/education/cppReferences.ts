import { cppSource } from '@dungeon/scripting';
import { exploreCpp, fightCpp } from '../balance/cppStrategies';
import { CPP_CHALLENGE_REFERENCES } from '../challenges/cppStrategies';

export const CPP_TARIFF = `int custo(int qtd) {
    if (qtd <= 5) return qtd * 3;
    return qtd * 2 + 5;
}`;
export const CPP_TARIFF_MUTANTS = [
  'int custo(int qtd) { return qtd * 3; }',
  'int custo(int qtd) {\n    if (qtd < 5) return qtd * 3;\n    return qtd * 2 + 4;\n}',
  'int custo(int qtd) {\n    if (qtd == 0) return 1;\n    if (qtd <= 5) return qtd * 3;\n    return qtd * 2 + 5;\n}',
];

/** Parâmetro do cenário do Laboratório; ausente vale 0. */
const PARAM = `int param(const std::string& name) {
    return lab_param(name).value_or(0);
}`;
const indent = (code: string) => code.replace(/^(?=.)/gm, '    ');
const run = (...bodies: string[]) => bodies.map((body) => cppSource(indent(body), PARAM));
const fn = (source: string) => [cppSource('', source)];
const patrol =
  'for (int i = 0; i < 3; i++) {\n    for (int j = 0; j < 3; j++) move(East);\n    move(North);\n}';
const harvest = `long initial = get_resource(Resource::Gelatin);
while (get_gold() < param("saldo") || get_resource(Resource::Gelatin) <= initial) {
    if (enemy_nearby()) {
        attack();
    } else {
        collect();
        wait(12);
    }
}`;
const refine = (n: string, recipe = 'ConcentratedGel', site = 2) => `{
    int total = ${n};
    for (int i = 0; i < total; i++) {
        auto lot = enqueue_production(${site}, IndustrialRecipe::${recipe}, 1);
        if (!lot) {
            wait(12);
            i--;
            continue;
        }
        while (get_job_state(*lot) != "READY") wait(8);
        collect_production(*lot);
    }
}`;
const signal = `if (acquire_lock("forja", 400)) {
    atomic_add("protegido", 1);
    wait(20);
    release_lock("forja");
}`;
const farm = `while (true) {
    if (enemy_nearby()) {
        attack();
        if (!enemy_nearby()) collect();
    }
    wait(40);
}`;
const summonAt = (distance: number, enemy: string, resource: string, limit: number) =>
  cppSource(`    for (int i = 0; i < ${distance}; i++) move(East);
    clear_tile();
    ${distance > 1 ? 'prepare_circle();' : ''}
    while (true) {
        switch (get_enemy_state()) {
        case EnemyState::Ready:
            attack();
            break;
        case EnemyState::Defeated:
            collect();
            break;
        case EnemyState::Failed:
            clear_tile();
            ${distance > 1 ? 'if (get_tile_type() == Tile::Stone) prepare_circle();' : ''}
            break;
        case EnemyState::Empty:
            if (get_resource(Resource::${resource}) >= ${limit}) {
                wait(240);
                continue;
            }
            if (can_summon(Enemy::${enemy})) summon(Enemy::${enemy});
            break;
        default:
            break;
        }
        wait(${enemy === 'CrystalElemental' ? 40 : 65});
    }`);
const operate = (building: string, recipe: string, condition: string, pause: string) =>
  cppSource(`    int site = -1;
    for (int id : get_facilities())
        if (get_facility_type(id) == Building::${building}) site = id;
    while (true) {
        if (${condition}) {
            if (auto job = enqueue_production(site, IndustrialRecipe::${recipe}, 1))
                while (!collect_production(*job)) wait(35);
        }
        ${pause}
    }`);

export const CPP_REFERENCES: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    Object.entries(CPP_CHALLENGE_REFERENCES).map(([challenge, code]) => ['desafio-' + challenge, [code]]),
  ),
  'cartografia-criptas': [exploreCpp('Crypt')],
  'cavernas-ponderadas': [exploreCpp('Crystal')],
  'escaramuca-tatica': [fightCpp('Skirmish')],
  'capturar-ladrao': [fightCpp('GoblinRaid')],
  'cadeia-renovavel': [
    cppSource(indent(farm)),
    summonAt(1, 'Skeleton', 'Bones', 24),
    summonAt(2, 'CrystalElemental', 'Crystals', 31),
    summonAt(3, 'Golem', 'Cores', 12),
    operate('ArcaneTower', 'ArcaneCharge', 'get_resource(Resource::Energy) < 18', 'wait(240);'),
    // Poucos lotes bastam (uma entrega por terço); estoque de gel baixo poupa a gelatina da janela final.
    operate('Refinery', 'ConcentratedGel', 'get_material_stock(Material::gel) < 2', 'wait(240);'),
    operate(
      'ExpeditionHall',
      'TravelRations',
      'get_resource(Resource::Energy) >= 8 && get_material_stock(Material::gel) >= 1',
      'wait(750);\n        wait(750);\n        wait(750);',
    ),
    cppSource(indent('move(North);\n' + farm)),
  ],
  dobro: fn('int resolver(int n) { return n + n; }'),
  sinal: fn(`int resolver(int n) {
    if (n == 0) return 0;
    if (n < 0) return -1;
    return 1;
}`),
  'soma-ate': fn('long resolver(long n) { return n * (n + 1) / 2; }'),
  custo: fn(CPP_TARIFF),
  'prova-fundamentos': fn(`int resolver(int n, int saldo) {
    int i = 1;
    while (i <= n && i <= saldo) {
        saldo -= i;
        i++;
    }
    return i - 1;
}`),
  positivos: fn(`std::vector<int> resolver(const std::vector<int>& dados) {
    std::vector<int> saida;
    for (int x : dados)
        if (x > 0) saida.push_back(x);
    return saida;
}`),
  frequencias: fn(`std::map<std::string, int> resolver(const std::vector<std::string>& dados) {
    std::map<std::string, int> contagem;
    for (const auto& d : dados) contagem[d]++;
    return contagem;
}`),
  distintos: fn(`int resolver(const std::vector<int>& dados) {
    std::set<int> unicos(dados.begin(), dados.end());
    return static_cast<int>(unicos.size());
}`),
  pilha: fn(`bool resolver(const std::string& codigo) {
    std::vector<char> pilha;
    for (char c : codigo) {
        if (c == '(' || c == '[') {
            pilha.push_back(c);
            continue;
        }
        char abre = c == ']' ? '[' : '(';
        if (pilha.empty() || pilha.back() != abre) return false;
        pilha.pop_back();
    }
    return pilha.empty();
}`),
  'prova-estruturas': fn(`std::vector<std::string> resolver(const std::vector<std::string>& dados, int n) {
    std::vector<std::string> fila;
    std::set<std::string> vistos;
    for (const auto& d : dados) {
        if (static_cast<int>(fila.size()) >= n) break;
        if (vistos.insert(d).second) fila.push_back(d);
    }
    return fila;
}`),
  ordenar: fn(`std::vector<int> resolver(std::vector<int> dados) {
    std::sort(dados.begin(), dados.end());
    return dados;
}`),
  busca: fn(`int resolver(const std::vector<int>& dados, int alvo) {
    int a = 0, b = static_cast<int>(dados.size());
    while (a < b) {
        int meio = a + (b - a) / 2;
        if (dados[meio] < alvo) a = meio + 1;
        else b = meio;
    }
    if (a < static_cast<int>(dados.size()) && dados[a] == alvo) return a;
    return -1;
}`),
  alcance: fn(`int resolver(const std::vector<std::vector<int>>& grafo, int inicio) {
    std::vector<bool> visto(grafo.size(), false);
    std::vector<int> fila{inicio};
    visto[inicio] = true;
    for (std::size_t i = 0; i < fila.size(); i++)
        for (int filho : grafo[fila[i]])
            if (!visto[filho]) {
                visto[filho] = true;
                fila.push_back(filho);
            }
    return static_cast<int>(fila.size());
}`),
  distancia: fn(`int resolver(const std::vector<std::vector<int>>& grafo, int inicio, int alvo) {
    std::vector<int> dist(grafo.size(), -1);
    std::vector<int> fila{inicio};
    dist[inicio] = 0;
    for (std::size_t i = 0; i < fila.size(); i++) {
        int no = fila[i];
        if (no == alvo) return dist[no];
        for (int filho : grafo[no])
            if (dist[filho] < 0) {
                dist[filho] = dist[no] + 1;
                fila.push_back(filho);
            }
    }
    return -1;
}`),
  'prova-algoritmos':
    fn(`int resolver(const std::vector<std::vector<std::vector<int>>>& grafo, int inicio, int alvo) {
    const int INF = INT_MAX;
    std::vector<int> dist(grafo.size(), INF);
    dist[inicio] = 0;
    for (std::size_t passo = 1; passo < grafo.size(); passo++)
        for (std::size_t no = 0; no < grafo.size(); no++) {
            if (dist[no] == INF) continue;
            for (const auto& par : grafo[no])
                if (dist[no] + par[1] < dist[par[0]]) dist[par[0]] = dist[no] + par[1];
        }
    return dist[alvo] == INF ? -1 : dist[alvo];
}`),
  'estado-slime': run(harvest),
  'combate-limpo': run(`int n = param("lotes");
while (n > 0) {
    if (!enemy_nearby()) {
        wait(15);
        continue;
    }
    attack();
    if (!enemy_nearby()) n--;
}`),
  priorizar: fn(`int resolver(const std::vector<std::vector<int>>& lotes) {
    auto melhor = std::max_element(lotes.begin(), lotes.end(),
        [](const std::vector<int>& a, const std::vector<int>& b) { return a[1] < b[1]; });
    return melhor == lotes.end() ? -1 : (*melhor)[0];
}`),
  patrulha: run(patrol),
  'prova-estrategia': run(harvest),
  contador: run(...Array<string>(2).fill('for (int i = 0; i < param("lotes"); i++) atomic_add("lotes", 1);')),
  'sinal-guilda': run(
    'int n = param("lotes");\nsend_message(2, n);\nshared_set("enviado", n);',
    'std::vector<Value> dado = wait_message(200);\nif (!dado.empty()) shared_set("recebido", dado[1]);',
  ),
  'fila-guilda': run(
    'for (int i = 0; i < param("lotes"); i++) enqueue_task("lote", i);',
    `for (int n = 0; n < param("lotes");) {
    std::vector<Value> tarefa = claim_task("lote");
    if (tarefa.empty()) wait(4);
    else if (complete_task(tarefa[0].as_long())) n++;
}`,
  ),
  refinaria: run(refine('param("lotes")')),
  'prova-sistemas': run(refine('1'), refine('1')),
  'testes-custo': fn(
    'void test_tarifa() {\n    assert_equal(custo(0), 0);\n    assert_equal(custo(5), 15);\n    assert_equal(custo(7), 19);\n}',
  ),
  corrigir: fn(`int resolver(const std::vector<int>& xs) {
    int soma = 0;
    for (int x : xs)
        if (x % 2 == 0) soma += x;
    return soma;
}`),
  otimizar: fn('long resolver(long n) { return n * (n + 1) / 2; }'),
  rocket: [
    cppSource(
      `    std::vector<int> inputs = get_inputs();
    int a = inputs[0], output;
    if (inputs.size() == 1) {
        output = gate(Component::Not, a);
    } else if (inputs.size() == 2) {
        output = gate(Component::And, a, gate(Component::Not, inputs[1]));
    } else {
        int b = inputs[1], c = inputs[2];
        int left = gate(Component::And, a, b);
        int right = gate(Component::And, c, gate(Component::Or, a, b));
        output = gate(Component::Or, left, right);
    }
    connect_components(output, get_outputs()[0]);
    submit_circuit();`,
      `// Porta com uma ou duas entradas (second < 0 = só a primeira).
int gate(Component kind, int first, int second = -1) {
    int id = place_component(kind);
    connect_components(first, id, 0);
    if (second >= 0) connect_components(second, id, 1);
    return id;
}`,
    ),
  ],
  'prova-engenharia': run(
    `switch (param("etapa")) {
case 1: {
${indent(harvest)}
    break;
}
case 2: {
${indent(patrol)}
    break;
}
default: {
    int n = param("lotes");
    shared_set("soma", n * (n + 1) / 2);
}
}`,
    `switch (param("etapa")) {
case 1:
${indent(refine('param("lotes")'))}
    break;
case 2: {
${indent(patrol)}
    break;
}
default: {
    Value soma = shared_get("soma");
    while (soma.is_null()) {
        wait(5);
        soma = shared_get("soma");
    }
    assert_true(soma.as_long() >= param("lotes"));
    shared_set("validado", soma);
}
}`,
  ),
  'vez-da-guilda': run(signal, signal),
  'mapa-cooperativo': run(patrol, patrol),
  'carga-hidraulica': run(refine('1', 'ArcaneCharge', 5)),
  'refino-em-cascata': run(refine('1') + '\n' + refine('1', 'BoneAlloy')),
  'repor-pocoes': run('craft(Recipe::MinorHealthPotion, param("lotes"));'),
  'orcamento-de-lotes': fn(`int resolver(std::vector<int> custos, int saldo) {
    std::sort(custos.begin(), custos.end());
    int total = 0;
    for (int c : custos) {
        if (c > saldo) break;
        saldo -= c;
        total++;
    }
    return total;
}`),
};
