import { cSource } from '@dungeon/scripting';
import { exploreC, fightC } from '../balance/cStrategies';
import { C_CHALLENGE_REFERENCES } from '../challenges/cStrategies';

export const C_TARIFF = `int custo(int qtd) {
    if (qtd <= 5) return qtd * 3;
    return qtd * 2 + 5;
}`;
export const C_TARIFF_MUTANTS = [
  'int custo(int qtd) { return qtd * 3; }',
  'int custo(int qtd) {\n    if (qtd < 5) return qtd * 3;\n    return qtd * 2 + 4;\n}',
  'int custo(int qtd) {\n    if (qtd == 0) return 1;\n    if (qtd <= 5) return qtd * 3;\n    return qtd * 2 + 5;\n}',
];

/** Parâmetro do cenário do Laboratório; ausente vale 0. */
const PARAM = `static int param(const char *name) {
    int v = 0;
    lab_param(name, &v);
    return v;
}`;
const indent = (code: string) => code.replace(/^(?=.)/gm, '    ');
const run = (...bodies: string[]) => bodies.map((body) => cSource(indent(body), PARAM));
const fn = (source: string) => [cSource('', source)];
const patrol =
  'for (int i = 0; i < 3; i++) {\n    for (int j = 0; j < 3; j++) move(EAST);\n    move(NORTH);\n}';
const harvest = `long initial = get_resource(RESOURCE_GELATIN);
while (get_gold() < param("saldo") || get_resource(RESOURCE_GELATIN) <= initial) {
    if (enemy_nearby()) {
        attack();
    } else {
        collect();
        wait(12);
    }
}`;
const refine = (n: string, recipe = 'CONCENTRATED_GEL', site = 2) => `{
    int total = ${n};
    for (int i = 0; i < total; i++) {
        int lot;
        if (!enqueue_production(${site}, INDUSTRIAL_RECIPE_${recipe}, 1, &lot)) {
            wait(12);
            i--;
            continue;
        }
        for (const char *s = get_job_state(lot); s == NULL || strcmp(s, "READY") != 0; s = get_job_state(lot)) wait(8);
        collect_production(lot);
    }
}`;
const SORT = `static void ordene(int *valores, int n) {
    for (int i = 1; i < n; i++) {
        int atual = valores[i], j = i - 1;
        while (j >= 0 && valores[j] > atual) {
            valores[j + 1] = valores[j];
            j--;
        }
        valores[j + 1] = atual;
    }
}`;
const signal = `if (acquire_lock("forja", 400)) {
    long total;
    atomic_add("protegido", 1, &total);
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
const upper = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
const summonAt = (distance: number, enemy: string, resource: string, limit: number) =>
  cSource(`    for (int i = 0; i < ${distance}; i++) move(EAST);
    clear_tile();
    ${distance > 1 ? 'prepare_circle();' : ''}
    while (true) {
        switch (get_enemy_state()) {
        case ENEMY_STATE_READY:
            attack();
            break;
        case ENEMY_STATE_DEFEATED:
            collect();
            break;
        case ENEMY_STATE_FAILED:
            clear_tile();
            ${distance > 1 ? 'if (get_tile_type() == TILE_STONE) prepare_circle();' : ''}
            break;
        case ENEMY_STATE_EMPTY:
            if (get_resource(RESOURCE_${upper(resource)}) >= ${limit}) {
                wait(240);
                continue;
            }
            if (can_summon(ENEMY_${upper(enemy)})) summon(ENEMY_${upper(enemy)});
            break;
        default:
            break;
        }
        wait(${enemy === 'CrystalElemental' ? 40 : 65});
    }`);
const operate = (building: string, recipe: string, condition: string, pause: string) =>
  cSource(`    int site = -1;
    IntArray facilities = get_facilities();
    for (int i = 0; i < facilities.len; i++) {
        Building type = 0;
        get_facility_type(facilities.items[i], &type);
        if (type == BUILDING_${upper(building)}) site = facilities.items[i];
    }
    while (true) {
        if (${condition}) {
            int job;
            if (enqueue_production(site, INDUSTRIAL_RECIPE_${upper(recipe)}, 1, &job))
                while (!collect_production(job)) wait(35);
        }
        ${pause}
    }`);

export const C_REFERENCES: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    Object.entries(C_CHALLENGE_REFERENCES).map(([challenge, code]) => ['desafio-' + challenge, [code]]),
  ),
  'cartografia-criptas': [exploreC('Crypt')],
  'cavernas-ponderadas': [exploreC('Crystal')],
  'escaramuca-tatica': [fightC('Skirmish')],
  'capturar-ladrao': [fightC('GoblinRaid')],
  'cadeia-renovavel': [
    cSource(indent(farm)),
    summonAt(1, 'Skeleton', 'Bones', 24),
    summonAt(2, 'CrystalElemental', 'Crystals', 31),
    summonAt(3, 'Golem', 'Cores', 12),
    operate('ArcaneTower', 'ArcaneCharge', 'get_resource(RESOURCE_ENERGY) < 18', 'wait(240);'),
    // Poucos lotes bastam (uma entrega por terço); estoque de gel baixo poupa a gelatina da janela final.
    operate('Refinery', 'ConcentratedGel', 'get_material_stock(MATERIAL_GEL) < 2', 'wait(240);'),
    operate(
      'ExpeditionHall',
      'TravelRations',
      'get_resource(RESOURCE_ENERGY) >= 8 && get_material_stock(MATERIAL_GEL) >= 1',
      'wait(750);\n        wait(750);\n        wait(750);',
    ),
    cSource(indent('move(NORTH);\n' + farm)),
  ],
  dobro: fn('int resolver(int n) { return n + n; }'),
  sinal: fn(`int resolver(int n) {
    if (n == 0) return 0;
    if (n < 0) return -1;
    return 1;
}`),
  'soma-ate': fn('long resolver(long n) { return n * (n + 1) / 2; }'),
  custo: fn(C_TARIFF),
  'prova-fundamentos': fn(`int resolver(int n, int saldo) {
    int i = 1;
    while (i <= n && i <= saldo) {
        saldo -= i;
        i++;
    }
    return i - 1;
}`),
  positivos: fn(`IntArray resolver(const int *dados, int n) {
    int *resultado = malloc(n * sizeof(int) + sizeof(int)), total = 0;
    for (int i = 0; i < n; i++)
        if (dados[i] > 0) resultado[total++] = dados[i];
    IntArray saida = {total, resultado};
    return saida;
}`),
  frequencias: fn(`Value resolver(const char **dados, int n) {
    Value *chaves = malloc(n * sizeof(Value) + sizeof(Value)), *valores = malloc(n * sizeof(Value) + sizeof(Value));
    int total = 0;
    for (int i = 0; i < n; i++) {
        int j = 0;
        while (j < total && strcmp(chaves[j].s, dados[i]) != 0) j++;
        if (j == total) {
            chaves[total] = value_str(dados[i]);
            valores[total++] = value_int(0);
        }
        valores[j].i++;
    }
    return value_map(chaves, valores, total);
}`),
  distintos: fn(`int resolver(const int *dados, int n) {
    int total = 0;
    for (int i = 0; i < n; i++) {
        int j = 0;
        while (j < i && dados[j] != dados[i]) j++;
        if (j == i) total++;
    }
    return total;
}`),
  pilha: fn(`bool resolver(const char *codigo) {
    char *pilha = malloc(strlen(codigo) + 1);
    int topo = 0;
    for (const char *c = codigo; *c != '\\0'; c++) {
        if (*c == '(' || *c == '[') {
            pilha[topo++] = *c;
            continue;
        }
        char abre = *c == ']' ? '[' : '(';
        if (topo == 0 || pilha[topo - 1] != abre) return false;
        topo--;
    }
    return topo == 0;
}`),
  'prova-estruturas': fn(`StringArray resolver(const char **dados, int total, int n) {
    const char **fila = malloc(total * sizeof(const char *) + sizeof(const char *));
    int k = 0;
    for (int i = 0; i < total && k < n; i++) {
        bool visto = false;
        for (int j = 0; j < k && !visto; j++) visto = strcmp(fila[j], dados[i]) == 0;
        if (!visto) fila[k++] = dados[i];
    }
    StringArray saida = {k, fila};
    return saida;
}`),
  ordenar: fn(
    `${SORT}\n\nIntArray resolver(int *dados, int n) {\n    ordene(dados, n);\n    IntArray saida = {n, dados};\n    return saida;\n}`,
  ),
  busca: fn(`int resolver(const int *dados, int n, int alvo) {
    int a = 0, b = n;
    while (a < b) {
        int meio = a + (b - a) / 2;
        if (dados[meio] < alvo) a = meio + 1;
        else b = meio;
    }
    if (a < n && dados[a] == alvo) return a;
    return -1;
}`),
  alcance: fn(`int resolver(IntGrid grafo, int inicio) {
    bool *visto = calloc(grafo.len, sizeof(bool));
    int *fila = malloc(grafo.len * sizeof(int)), inicioFila = 0, fim = 0, total = 1;
    visto[inicio] = true;
    fila[fim++] = inicio;
    while (inicioFila < fim) {
        IntArray filhos = grafo.items[fila[inicioFila++]];
        for (int i = 0; i < filhos.len; i++)
            if (!visto[filhos.items[i]]) {
                visto[filhos.items[i]] = true;
                fila[fim++] = filhos.items[i];
                total++;
            }
    }
    return total;
}`),
  distancia: fn(`int resolver(IntGrid grafo, int inicio, int alvo) {
    int *dist = malloc(grafo.len * sizeof(int)), *fila = malloc(grafo.len * sizeof(int)), a = 0, b = 0;
    for (int i = 0; i < grafo.len; i++) dist[i] = -1;
    fila[b++] = inicio;
    dist[inicio] = 0;
    while (a < b) {
        int no = fila[a++];
        if (no == alvo) return dist[no];
        IntArray filhos = grafo.items[no];
        for (int i = 0; i < filhos.len; i++)
            if (dist[filhos.items[i]] < 0) {
                dist[filhos.items[i]] = dist[no] + 1;
                fila[b++] = filhos.items[i];
            }
    }
    return -1;
}`),
  'prova-algoritmos': fn(`int resolver(IntGrid3 grafo, int inicio, int alvo) {
    int *dist = malloc(grafo.len * sizeof(int));
    for (int i = 0; i < grafo.len; i++) dist[i] = INT_MAX;
    dist[inicio] = 0;
    for (int passo = 1; passo < grafo.len; passo++)
        for (int no = 0; no < grafo.len; no++) {
            if (dist[no] == INT_MAX) continue;
            for (int i = 0; i < grafo.items[no].len; i++) {
                IntArray par = grafo.items[no].items[i];
                if (dist[no] + par.items[1] < dist[par.items[0]]) dist[par.items[0]] = dist[no] + par.items[1];
            }
        }
    if (dist[alvo] == INT_MAX) return -1;
    return dist[alvo];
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
  priorizar: fn(`int resolver(IntGrid lotes) {
    int id = -1, melhor = INT_MIN;
    for (int i = 0; i < lotes.len; i++)
        if (lotes.items[i].items[1] > melhor) {
            melhor = lotes.items[i].items[1];
            id = lotes.items[i].items[0];
        }
    return id;
}`),
  patrulha: run(patrol),
  'prova-estrategia': run(harvest),
  contador: run(
    ...Array<string>(2).fill(
      'for (int i = 0; i < param("lotes"); i++) {\n    long total;\n    atomic_add("lotes", 1, &total);\n}',
    ),
  ),
  'sinal-guilda': run(
    'int n = param("lotes");\nsend_message(2, value_int(n));\nshared_set("enviado", value_int(n));',
    'ValueArray dado = wait_message(200);\nif (dado.len > 0) shared_set("recebido", dado.items[1]);',
  ),
  'fila-guilda': run(
    'for (int i = 0; i < param("lotes"); i++) {\n    long id;\n    enqueue_task("lote", value_int(i), &id);\n}',
    `for (int n = 0; n < param("lotes");) {
    ValueArray tarefa = claim_task("lote");
    if (tarefa.len == 0) wait(4);
    else if (complete_task(tarefa.items[0].i)) n++;
}`,
  ),
  refinaria: run(refine('param("lotes")')),
  'prova-sistemas': run(refine('1'), refine('1')),
  'testes-custo': fn(
    'void test_tarifa(void) {\n    assert_equal(value_int(custo(0)), value_int(0));\n    assert_equal(value_int(custo(5)), value_int(15));\n    assert_equal(value_int(custo(7)), value_int(19));\n}',
  ),
  corrigir: fn(`int resolver(const int *xs, int n) {
    int soma = 0;
    for (int i = 0; i < n; i++)
        if (xs[i] % 2 == 0) soma += xs[i];
    return soma;
}`),
  otimizar: fn('long resolver(long n) { return n * (n + 1) / 2; }'),
  rocket: [
    cSource(
      `    IntArray inputs = get_inputs();
    int a = inputs.items[0], output;
    if (inputs.len == 1) {
        output = gate(COMPONENT_NOT, a, -1);
    } else if (inputs.len == 2) {
        output = gate(COMPONENT_AND, a, gate(COMPONENT_NOT, inputs.items[1], -1));
    } else {
        int b = inputs.items[1], c = inputs.items[2];
        int left = gate(COMPONENT_AND, a, b);
        int right = gate(COMPONENT_AND, c, gate(COMPONENT_OR, a, b));
        output = gate(COMPONENT_OR, left, right);
    }
    connect_components(output, get_outputs().items[0]);
    submit_circuit();`,
      `// Porta com uma ou duas entradas (second < 0 = só a primeira).
static int gate(Component kind, int first, int second) {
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
    shared_set("soma", value_int(n * (n + 1) / 2));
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
    while (soma.kind == VALUE_NULL) {
        wait(5);
        soma = shared_get("soma");
    }
    assert_true(soma.i >= param("lotes"));
    shared_set("validado", soma);
}
}`,
  ),
  'vez-da-guilda': run(signal, signal),
  'mapa-cooperativo': run(patrol, patrol),
  'carga-hidraulica': run(refine('1', 'ARCANE_CHARGE', 5)),
  'refino-em-cascata': run(refine('1') + '\n' + refine('1', 'BONE_ALLOY')),
  'repor-pocoes': run('craft(RECIPE_MINOR_HEALTH_POTION, param("lotes"));'),
  'orcamento-de-lotes': fn(`${SORT}

int resolver(int *custos, int n, int saldo) {
    ordene(custos, n);
    int total = 0;
    for (int i = 0; i < n; i++) {
        if (custos[i] > saldo) break;
        saldo -= custos[i];
        total++;
    }
    return total;
}`),
};
