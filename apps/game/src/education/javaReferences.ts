import { javaSource } from '@dungeon/scripting';
import { JAVA_CHALLENGE_REFERENCES } from '../challenges/javaStrategies';
import { javaMagic } from '../balance/javaBosses';
import { exploreJava } from '../balance/javaStrategies';

const resolver = (method: string) => javaSource('', method);
const scripts = (...bodies: string[]) => bodies.map((body) => javaSource(body));

export const JAVA_TARIFF = 'static int custo(int q) { return q <= 5 ? 3 * q : 2 * q + 5; }';
export const JAVA_TARIFF_MUTANTS = [
  'static int custo(int q) { return 3 * q; }',
  'static int custo(int q) { return q <= 4 ? 3 * q : 2 * q + 4; }',
  'static int custo(int q) { return q == 0 ? 1 : q <= 5 ? 3 * q : 2 * q + 5; }',
];

const harvest = `long gelInicial = get_resource(Resource.Gelatin);
while (get_gold() < lab_param("saldo") || get_resource(Resource.Gelatin) <= gelInicial) {
    if (enemy_nearby()) attack();
    else { collect(); wait(12); }
}`;
const patrol = `for (int linha = 0; linha < 3; linha++) {
    for (int coluna = 0; coluna < 3; coluna++) move(East);
    move(North);
}`;
const refine = (count: string, recipe = 'ConcentratedGel', station = 2) => `
{
    for (int i = 0; i < ${count}; i++) {
        Integer lote = enqueue_production(${station}, IndustrialRecipe.${recipe}, 1);
        if (lote == null) { wait(12); i--; continue; }
        while (!"READY".equals(get_job_state(lote))) wait(8);
        collect_production(lote);
    }
}`;
const circuit = javaSource(
  `int[] entradas = get_inputs();
int a = entradas[0];
int saida;
if (entradas.length == 1) saida = porta(Component.Not, new int[]{a});
else {
    int b = entradas[1];
    if (entradas.length == 2) {
        int inversor = porta(Component.Not, new int[]{b});
        saida = porta(Component.And, new int[]{a, inversor});
    } else {
        int c = entradas[2];
        int dupla = porta(Component.And, new int[]{a, b});
        int algum = porta(Component.Or, new int[]{a, b});
        int outro = porta(Component.And, new int[]{c, algum});
        saida = porta(Component.Or, new int[]{dupla, outro});
    }
}
connect_components(saida, get_outputs()[0]);
submit_circuit();`,
  `static int porta(Component tipo, int[] entradas) {
    int id = place_component(tipo);
    for (int p = 0; p < entradas.length; p++) connect_components(entradas[p], id, p);
    return id;
}`,
);

const FARM = `        while (true) {
            if (enemy_nearby()) {
                attack();
                if (!enemy_nearby()) collect();
            }
            wait(30);
        }`;
const summoner = (distance: number, kind: string, resource: string, cap: number, circle: boolean) =>
  javaSource(`        for (int i = 0; i < ${distance}; i++) move(East);
        clear_tile();
        ${circle ? 'prepare_circle();' : ''}
        while (true) {
            EnemyState state = get_enemy_state();
            if (state == EnemyState.Ready) attack();
            else if (state == EnemyState.Defeated) collect();
            else if (state == EnemyState.Failed) {
                clear_tile();
                ${circle ? 'if (get_tile_type() == Tile.Stone) prepare_circle();' : ''}
            } else if (state == EnemyState.Empty) {
                // Estoque cheio: esperar mais poupa instruções sem perder a reposição.
                if (get_resource(Resource.${resource}) >= ${cap}) { wait(100); continue; }
                if (can_summon(Enemy.${kind})) summon(Enemy.${kind});
            }
            wait(25);
        }`);
const operator = (building: string, recipe: string, condition: string, pause: string) =>
  javaSource(`        int site = -1;
        for (int id : get_facilities()) if (get_facility_type(id) == Building.${building}) site = id;
        while (true) {
            if (${condition}) {
                Integer job = enqueue_production(site, IndustrialRecipe.${recipe}, 1);
                if (job != null) while (!collect_production(job)) wait(35);
            }
            ${pause}
        }`);

export const JAVA_REFERENCES: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    Object.entries(JAVA_CHALLENGE_REFERENCES).map(([kind, source]) => [`desafio-${kind}`, [source]]),
  ),
  'cartografia-criptas': [exploreJava('Crypt')],
  'cavernas-ponderadas': [exploreJava('Crystal')],
  'escaramuca-tatica': [javaMagic('Skirmish')],
  'capturar-ladrao': [javaMagic('GoblinRaid')],
  'cadeia-renovavel': [
    javaSource(FARM),
    summoner(1, 'Skeleton', 'Bones', 24, false),
    summoner(2, 'CrystalElemental', 'Crystals', 30, true),
    summoner(3, 'Golem', 'Cores', 12, true),
    operator('ArcaneTower', 'ArcaneCharge', 'get_resource(Resource.Energy) < 18', 'wait(180);'),
    operator('Refinery', 'ConcentratedGel', 'get_material_stock(Material.gel) < 6', 'wait(170);'),
    operator(
      'ExpeditionHall',
      'TravelRations',
      'get_resource(Resource.Energy) >= 8 && get_material_stock(Material.gel) >= 1',
      'wait(750); wait(750);',
    ),
    javaSource('        move(North);\n' + FARM),
  ],
  dobro: [resolver('static int resolver(int n) { return n + n; }')],
  sinal: [resolver('static int resolver(int n) { return n < 0 ? -1 : n > 0 ? 1 : 0; }')],
  'soma-ate': [resolver('static int resolver(int n) { return n * (n + 1) / 2; }')],
  custo: [resolver(JAVA_TARIFF)],
  'prova-fundamentos': [
    resolver(`static int resolver(int n, int reserva) {
    int turno = 1;
    while (turno <= n && turno <= reserva) reserva -= turno++;
    return turno - 1;
}`),
  ],
  positivos: [
    resolver(`static int[] resolver(int[] xs) {
    int[] resultado = new int[xs.length];
    int n = 0;
    for (int x : xs) if (x > 0) resultado[n++] = x;
    return Arrays.copyOf(resultado, n);
}`),
  ],
  frequencias: [
    resolver(`static Map<String,Integer> resolver(String[] runas) {
    Map<String,Integer> frequencias = new LinkedHashMap<String,Integer>();
    for (String runa : runas) frequencias.put(runa, frequencias.getOrDefault(runa, 0) + 1);
    return frequencias;
}`),
  ],
  distintos: [
    resolver(`static int resolver(int[] xs) {
    Set<Integer> vistos = new HashSet<Integer>();
    for (int x : xs) vistos.add(x);
    return vistos.size();
}`),
  ],
  pilha: [
    resolver(`static boolean resolver(String codigo) {
    char[] pilha = new char[codigo.length()];
    int topo = 0;
    for (int i = 0; i < codigo.length(); i++) {
        char c = codigo.charAt(i);
        if (c == '(' || c == '[') pilha[topo++] = c;
        else {
            if (topo == 0) return false;
            char esperado = c == ')' ? '(' : '[';
            if (pilha[--topo] != esperado) return false;
        }
    }
    return topo == 0;
}`),
  ],
  'prova-estruturas': [
    resolver(`static List<String> resolver(String[] runas, int vagas) {
    List<String> fila = new ArrayList<String>();
    Set<String> vistos = new HashSet<String>();
    for (String runa : runas) {
        if (fila.size() == vagas) break;
        if (vistos.add(runa)) fila.add(runa);
    }
    return fila;
}`),
  ],
  ordenar: [
    resolver(`static int[] resolver(int[] xs) {
    int[] ordenados = Arrays.copyOf(xs, xs.length);
    Arrays.sort(ordenados);
    return ordenados;
}`),
  ],
  busca: [
    resolver(`static int resolver(int[] xs, int alvo) {
    int inicio = 0, fim = xs.length;
    while (inicio < fim) {
        int meio = inicio + (fim - inicio) / 2;
        if (xs[meio] < alvo) inicio = meio + 1;
        else fim = meio;
    }
    return inicio < xs.length && xs[inicio] == alvo ? inicio : -1;
}`),
  ],
  alcance: [
    resolver(`static int resolver(int[][] grafo, int origem) {
    boolean[] visto = new boolean[grafo.length];
    int[] fila = new int[grafo.length];
    visto[origem] = true;
    fila[0] = origem;
    int fim = 1;
    for (int i = 0; i < fim; i++) {
        for (int v : grafo[fila[i]]) {
            if (visto[v]) continue;
            visto[v] = true;
            fila[fim++] = v;
        }
    }
    return fim;
}`),
  ],
  distancia: [
    resolver(`static int resolver(int[][] grafo, int origem, int alvo) {
    int[] distancia = new int[grafo.length];
    Arrays.fill(distancia, -1);
    int[] fila = new int[grafo.length];
    distancia[origem] = 0;
    fila[0] = origem;
    int fim = 1;
    for (int i = 0; i < fim; i++) {
        int atual = fila[i];
        if (atual == alvo) return distancia[atual];
        for (int v : grafo[atual]) {
            if (distancia[v] >= 0) continue;
            distancia[v] = distancia[atual] + 1;
            fila[fim++] = v;
        }
    }
    return -1;
}`),
  ],
  'prova-algoritmos': [
    resolver(`static int resolver(int[][][] grafo, int origem, int alvo) {
    long[] distancia = new long[grafo.length];
    boolean[] concluido = new boolean[grafo.length];
    Arrays.fill(distancia, Long.MAX_VALUE);
    distancia[origem] = 0;
    for (int i = 0; i < grafo.length; i++) {
        int atual = -1;
        for (int j = 0; j < grafo.length; j++) {
            if (!concluido[j] && (atual == -1 || distancia[j] < distancia[atual])) atual = j;
        }
        if (atual == -1 || distancia[atual] == Long.MAX_VALUE) return -1;
        if (atual == alvo) return (int) distancia[atual];
        concluido[atual] = true;
        for (int[] par : grafo[atual]) {
            long candidato = distancia[atual] + par[1];
            if (candidato < distancia[par[0]]) distancia[par[0]] = candidato;
        }
    }
    return -1;
}`),
  ],
  'estado-slime': scripts(harvest),
  'combate-limpo': scripts(`int restantes = lab_param("lotes");
while (restantes > 0) {
    if (!enemy_nearby()) { wait(15); continue; }
    attack();
    if (!enemy_nearby()) restantes--;
}`),
  priorizar: [
    resolver(`static int resolver(int[][] lotes) {
    if (lotes.length == 0) return -1;
    int[] melhor = lotes[0];
    for (int[] lote : lotes) if (lote[1] > melhor[1]) melhor = lote;
    return melhor[0];
}`),
  ],
  patrulha: scripts(patrol),
  'prova-estrategia': scripts(harvest),
  contador: Array<string>(2).fill(
    javaSource(`for (int i = 0; i < lab_param("lotes"); i++) atomic_add("lotes", 1);`),
  ),
  'sinal-guilda': scripts(
    'int n = lab_param("lotes"); send_message(2, n); shared_set("enviado", n);',
    'Object[] mensagem = wait_message(200); if (mensagem != null) shared_set("recebido", mensagem[1]);',
  ),
  'fila-guilda': scripts(
    'for (int i = 0; i < lab_param("lotes"); i++) enqueue_task("lote", i);',
    `int feitas = 0;
while (feitas < lab_param("lotes")) {
    Object[] tarefa = claim_task("lote");
    if (tarefa == null) wait(4);
    else if (complete_task(((Number) tarefa[0]).longValue())) feitas++;
}`,
  ),
  refinaria: scripts(refine('lab_param("lotes")')),
  'prova-sistemas': scripts(refine('1'), refine('1')),
  'testes-custo': [
    resolver(`static void test_tarifa() {
    assert_equal(custo(0), 0);
    assert_equal(custo(5), 15);
    assert_equal(custo(7), 19);
}`),
  ],
  corrigir: [
    resolver(`static int resolver(int[] xs) {
    int soma = 0;
    for (int x : xs) if (x % 2 == 0) soma += x;
    return soma;
}`),
  ],
  otimizar: [resolver('static int resolver(int n) { return (int) ((long) n * (n + 1L) / 2L); }')],
  rocket: [circuit],
  'prova-engenharia': scripts(
    `int etapa = lab_param("etapa");
if (etapa == 1) { ${harvest} }
else if (etapa == 2) { ${patrol} }
else { int lotes = lab_param("lotes"); shared_set("soma", lotes * (lotes + 1) / 2); }`,
    `int etapa = lab_param("etapa");
if (etapa == 1) ${refine('lab_param("lotes")')}
else if (etapa == 2) { ${patrol} }
else {
    Object soma = shared_get("soma");
    while (soma == null) { wait(5); soma = shared_get("soma"); }
    assert_true(((Number) soma).longValue() >= lab_param("lotes"));
    shared_set("validado", soma);
}`,
  ),
  'vez-da-guilda': Array<string>(2).fill(
    javaSource(`if (acquire_lock("forja", 400)) {
    atomic_add("protegido", 1); wait(20); release_lock("forja");
}`),
  ),
  'mapa-cooperativo': scripts(patrol, patrol),
  'carga-hidraulica': scripts(refine('1', 'ArcaneCharge', 5)),
  'refino-em-cascata': scripts(refine('1') + refine('1', 'BoneAlloy')),
  'repor-pocoes': scripts('craft(Recipe.MinorHealthPotion, lab_param("lotes"));'),
  'orcamento-de-lotes': [
    resolver(`static int resolver(int[] custos, int saldo) {
    int[] ordem = Arrays.copyOf(custos, custos.length);
    Arrays.sort(ordem);
    int pagos = 0;
    for (int custo : ordem) {
        if (custo > saldo) break;
        saldo -= custo;
        pagos++;
    }
    return pagos;
}`),
  ],
};
