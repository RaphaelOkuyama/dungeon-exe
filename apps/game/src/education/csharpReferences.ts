import { csharpSource } from '@dungeon/scripting';
import { exploreCSharp, fightCSharp } from '../balance/csharpStrategies';
import { CSHARP_CHALLENGE_REFERENCES } from '../challenges/csharpStrategies';

export const CSHARP_TARIFF = 'static int custo(int qtd) { return qtd <= 5 ? qtd * 3 : qtd * 2 + 5; }';
export const CSHARP_TARIFF_MUTANTS = [
  'static int custo(int qtd) => qtd * 3;',
  'static int custo(int qtd) => qtd < 5 ? qtd * 3 : qtd * 2 + 4;',
  'static int custo(int qtd) => qtd == 0 ? 1 : qtd <= 5 ? qtd * 3 : qtd * 2 + 5;',
];

const run = (...bodies: string[]) => bodies.map((body) => csharpSource(body));
const fn = (source: string) => [csharpSource('', source)];
const patrol =
  'for (int row = 0; row < 3; row++) { for (int col = 0; col < 3; col++) move(East); move(North); }';
const harvest = `long initial = get_resource(Resource.Gelatin);
while (get_gold() < lab_param("saldo").Value || get_resource(Resource.Gelatin) <= initial) {
    if (enemy_nearby()) attack(); else { collect(); wait(12); }
}`;
const refine = (n: string, name = 'ConcentratedGel', site = 2) => `{
    for (int i = 0; i < ${n}; i++) {
        int? lot = enqueue_production(${site}, IndustrialRecipe.${name}, 1);
        if (lot == null) { wait(12); i--; continue; }
        while (get_job_state(lot.Value) != "READY") wait(8);
        collect_production(lot.Value);
    }
}`;
const SELECTION_SORT = `static void Ordene(int[] valores) {
    for (int i = 1; i < valores.Length; i++) {
        int atual = valores[i], j = i - 1;
        while (j >= 0 && valores[j] > atual) { valores[j + 1] = valores[j]; j--; }
        valores[j + 1] = atual;
    }
}`;
const signal = `if (acquire_lock("forja", 400)) { atomic_add("protegido", 1); wait(20); release_lock("forja"); }`;
const farm = `while (true) {
    if (enemy_nearby()) { attack(); if (!enemy_nearby()) collect(); }
    wait(65);
}`;
const summonAt = (distance: number, enemy: string, resource: string, limit: number) =>
  csharpSource(`
    for (int step = 0; step < ${distance}; step++) move(East);
    clear_tile();
    ${distance > 1 ? 'prepare_circle();' : ''}
    while (true) {
        EnemyState state = get_enemy_state();
        if (state == EnemyState.Ready) attack();
        else if (state == EnemyState.Defeated) collect();
        else if (state == EnemyState.Failed) {
            clear_tile();
            ${distance > 1 ? 'if (get_tile_type() == Tile.Stone) prepare_circle();' : ''}
        } else if (state == EnemyState.Empty) {
            if (get_resource(Resource.${resource}) >= ${limit}) { wait(240); continue; }
            if (can_summon(Enemy.${enemy})) summon(Enemy.${enemy});
        }
        wait(${enemy === 'CrystalElemental' ? 40 : 65});
    }
`);
const operate = (building: string, recipe: string, condition: string, pause: string) =>
  csharpSource(`
    int site = -1;
    foreach (int id in get_facilities()) if (get_facility_type(id) == Building.${building}) site = id;
    while (true) {
        if (${condition}) {
            int? job = enqueue_production(site, IndustrialRecipe.${recipe}, 1);
            if (job != null) while (!collect_production(job.Value)) wait(35);
        }
        ${pause}
    }
`);

export const CSHARP_REFERENCES: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    Object.entries(CSHARP_CHALLENGE_REFERENCES).map(([challenge, code]) => ['desafio-' + challenge, [code]]),
  ),
  'cartografia-criptas': [exploreCSharp('Crypt')],
  'cavernas-ponderadas': [exploreCSharp('Crystal')],
  'escaramuca-tatica': [fightCSharp('Skirmish')],
  'capturar-ladrao': [fightCSharp('GoblinRaid')],
  'cadeia-renovavel': [
    csharpSource(farm),
    summonAt(1, 'Skeleton', 'Bones', 24),
    summonAt(2, 'CrystalElemental', 'Crystals', 31),
    summonAt(3, 'Golem', 'Cores', 12),
    operate('ArcaneTower', 'ArcaneCharge', 'get_resource(Resource.Energy) < 18', 'wait(240);'),
    operate('Refinery', 'ConcentratedGel', 'get_material_stock(Material.gel) < 6', 'wait(240);'),
    operate(
      'ExpeditionHall',
      'TravelRations',
      'get_resource(Resource.Energy) >= 8 && get_material_stock(Material.gel) >= 1',
      'wait(750); wait(750);',
    ),
    csharpSource('move(North);\n' + farm),
  ],
  dobro: fn('static int resolver(int n) => n + n;'),
  sinal: fn('static int resolver(int n) => n == 0 ? 0 : n < 0 ? -1 : 1;'),
  'soma-ate': fn('static int resolver(int n) => n * (n + 1) / 2;'),
  custo: fn(CSHARP_TARIFF),
  'prova-fundamentos': fn(`static int resolver(int n,int saldo) {
      int i=1; while (i<=n && i<=saldo) { saldo-=i; i++; } return i-1;
  }`),
  positivos: fn(`static List<int> resolver(int[] dados) {
      List<int> resultado=new List<int>(); foreach (int n in dados) if (n>0) resultado.Add(n);
      return resultado;
  }`),
  frequencias: fn(`static Dictionary<string,int> resolver(string[] dados) {
      Dictionary<string,int> mapa=new Dictionary<string,int>();
      foreach(string x in dados) { if(mapa.ContainsKey(x)) mapa[x]++; else mapa[x]=1; }
      return mapa;
  }`),
  distintos: fn(
    'static int resolver(int[] dados) { HashSet<int> itens=new HashSet<int>(); foreach(int n in dados) itens.Add(n); return itens.Count; }',
  ),
  pilha: fn(`static bool resolver(string codigo) {
      Stack<char> pilha=new Stack<char>();
      foreach(char c in codigo){ if(c=='(' || c=='[') pilha.Push(c);
          else if(pilha.Count==0 || pilha.Pop()!=(c==')'?'(':'[')) return false; }
      return pilha.Count==0;
  }`),
  'prova-estruturas': fn(`static List<string> resolver(string[] dados,int n) {
      List<string> fila=new List<string>(); HashSet<string> visto=new HashSet<string>();
      foreach(string x in dados){ if(fila.Count==n)break; if(visto.Add(x))fila.Add(x); }
      return fila;
  }`),
  ordenar: fn(`${SELECTION_SORT}\nstatic int[] resolver(int[] dados) { Ordene(dados); return dados; }`),
  busca: fn(`static int resolver(int[] dados,int alvo){int a=0,b=dados.Length;
      while(a<b){int meio=a+(b-a)/2;if(dados[meio]<alvo)a=meio+1;else b=meio;}
      return a<dados.Length && dados[a]==alvo ? a : -1; }`),
  alcance: fn(`static int resolver(int[][] grafo,int inicio) {
      bool[] visto=new bool[grafo.Length]; Queue<int> fila=new Queue<int>(); int total=1;
      visto[inicio]=true; fila.Enqueue(inicio);
      while(fila.Count>0){int no=fila.Dequeue();foreach(int filho in grafo[no])if(!visto[filho]){visto[filho]=true;fila.Enqueue(filho);total++;}}
      return total;
  }`),
  distancia: fn(`static int resolver(int[][] grafo,int inicio,int alvo) {
      int[] dist=new int[grafo.Length]; for(int i=0;i<dist.Length;i++)dist[i]=-1;
      Queue<int> fila=new Queue<int>();fila.Enqueue(inicio);dist[inicio]=0;
      while(fila.Count>0){int no=fila.Dequeue();if(no==alvo)return dist[no];
          foreach(int filho in grafo[no])if(dist[filho]<0){dist[filho]=dist[no]+1;fila.Enqueue(filho);}}
      return -1;
  }`),
  'prova-algoritmos': fn(`static int resolver(int[][][] grafo,int inicio,int alvo) {
      long[] dist=new long[grafo.Length];for(int i=0;i<dist.Length;i++) dist[i]=long.MaxValue;
      dist[inicio]=0;
      for(int passo=1;passo<grafo.Length;passo++)
          for(int no=0;no<grafo.Length;no++) if(dist[no]!=long.MaxValue)
              foreach(int[] par in grafo[no]) if(dist[no]+par[1]<dist[par[0]])dist[par[0]]=dist[no]+par[1];
      return dist[alvo]==long.MaxValue ? -1 : (int)dist[alvo];
  }`),
  'estado-slime': run(harvest),
  'combate-limpo': run(
    'int n=lab_param("lotes").Value; while(n>0) { if(!enemy_nearby()){wait(15);continue;} attack(); if(!enemy_nearby())n--; }',
  ),
  priorizar: fn(`static int resolver(int[][] lotes) { int id=-1, melhor=int.MinValue;
      foreach(int[] lote in lotes) if(lote[1]>melhor){melhor=lote[1];id=lote[0];} return id; }`),
  patrulha: run(patrol),
  'prova-estrategia': run(harvest),
  contador: run(
    ...Array<string>(2).fill('for(int i=0;i<lab_param("lotes").Value;i++) atomic_add("lotes",1);'),
  ),
  'sinal-guilda': run(
    'int n=lab_param("lotes").Value; send_message(2,n); shared_set("enviado",n);',
    'object[] dado=wait_message(200); if(dado!=null)shared_set("recebido",dado[1]);',
  ),
  'fila-guilda': run(
    'for(int i=0;i<lab_param("lotes").Value;i++)enqueue_task("lote",i);',
    `int n=0;while(n<lab_param("lotes").Value){object[] tarefa=claim_task("lote");if(tarefa==null)wait(4);else if(complete_task((int)tarefa[0])) n++;}`,
  ),
  refinaria: run(refine('lab_param("lotes").Value')),
  'prova-sistemas': run(refine('1'), refine('1')),
  'testes-custo': fn(
    'static void test_tarifa() { assert_equal(custo(0),0); assert_equal(custo(5),15); assert_equal(custo(7),19); }',
  ),
  corrigir: fn(
    'static int resolver(int[] xs) { int soma=0;foreach(int n in xs) if(n%2==0)soma+=n;return soma; }',
  ),
  otimizar: fn('static int resolver(int n) => (int)((long)n * (n + 1L) / 2L);'),
  rocket: [
    csharpSource(
      `int[] inputs=get_inputs(); int a=inputs[0]; int output;
      if(inputs.Length==1)output=Gate(Component.Not,new int[]{a});
      else {int b=inputs[1];if(inputs.Length==2)output=Gate(Component.And,new int[]{a,Gate(Component.Not,new int[]{b})});
      else {int c=inputs[2];int left=Gate(Component.And,new int[]{a,b});int right=Gate(Component.And,new int[]{c,Gate(Component.Or,new int[]{a,b})});output=Gate(Component.Or,new int[]{left,right});}}
      connect_components(output,get_outputs()[0]); submit_circuit();`,
      'static int Gate(Component kind,int[] inputs){int id=place_component(kind);for(int i=0;i<inputs.Length;i++)connect_components(inputs[i],id,i);return id;}',
    ),
  ],
  'prova-engenharia': run(
    `int etapa=lab_param("etapa").Value;if(etapa==1){${harvest}}
    else if(etapa==2){${patrol}}else{int n=lab_param("lotes").Value;shared_set("soma",n*(n+1)/2);}`,
    `int etapa=lab_param("etapa").Value;if(etapa==1)${refine('lab_param("lotes").Value')}
    else if(etapa==2){${patrol}}else{object soma=shared_get("soma");while(soma==null){wait(5);soma=shared_get("soma");}
    assert_true((int)soma>=lab_param("lotes").Value);shared_set("validado",soma);}`,
  ),
  'vez-da-guilda': run(signal, signal),
  'mapa-cooperativo': run(patrol, patrol),
  'carga-hidraulica': run(refine('1', 'ArcaneCharge', 5)),
  'refino-em-cascata': run(refine('1') + refine('1', 'BoneAlloy')),
  'repor-pocoes': run('craft(Recipe.MinorHealthPotion, lab_param("lotes").Value);'),
  'orcamento-de-lotes':
    fn(`${SELECTION_SORT}\nstatic int resolver(int[] custos,int saldo){Ordene(custos);int n=0;
    foreach(int custo in custos){if(custo>saldo)break;saldo-=custo;n++;}return n;}`),
};
