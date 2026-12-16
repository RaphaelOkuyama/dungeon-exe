import { goSource } from '@dungeon/scripting';
import { exploreGo, fightGo } from '../balance/goStrategies';
import { GO_CHALLENGE_REFERENCES } from '../challenges/goStrategies';

export const GO_TARIFF = `func custo(qtd int) int {
	if qtd <= 5 {
		return qtd * 3
	}
	return qtd*2 + 5
}`;
export const GO_TARIFF_MUTANTS = [
  'func custo(qtd int) int { return qtd * 3 }',
  'func custo(qtd int) int {\n\tif qtd < 5 {\n\t\treturn qtd * 3\n\t}\n\treturn qtd*2 + 4\n}',
  'func custo(qtd int) int {\n\tif qtd == 0 {\n\t\treturn 1\n\t}\n\tif qtd <= 5 {\n\t\treturn qtd * 3\n\t}\n\treturn qtd*2 + 5\n}',
];

/** Parâmetro do cenário do Laboratório; ausente vale 0. */
const PARAM = `func param(name string) int {
	v, _ := lab_param(name)
	return v
}`;
const run = (...bodies: string[]) => bodies.map((body) => goSource(body, PARAM));
const fn = (source: string) => [goSource('', source)];
const patrol = 'for range 3 {\n\tfor range 3 {\n\t\tmove(East)\n\t}\n\tmove(North)\n}';
const harvest = `initial := get_resource(Resource.Gelatin)
for get_gold() < param("saldo") || get_resource(Resource.Gelatin) <= initial {
	if enemy_nearby() {
		attack()
	} else {
		collect()
		wait(12)
	}
}`;
const refine = (n: string, name = 'ConcentratedGel', site = 2) => `{
	for i, total := 0, ${n}; i < total; i++ {
		lot, ok := enqueue_production(${site}, IndustrialRecipe.${name}, 1)
		if !ok {
			wait(12)
			i--
			continue
		}
		for get_job_state(lot) != "READY" {
			wait(8)
		}
		collect_production(lot)
	}
}`;
const SORT = `func ordene(valores []int) {
	for i := 1; i < len(valores); i++ {
		atual, j := valores[i], i-1
		for j >= 0 && valores[j] > atual {
			valores[j+1] = valores[j]
			j--
		}
		valores[j+1] = atual
	}
}`;
const signal = `if acquire_lock("forja", 400) {
	atomic_add("protegido", 1)
	wait(20)
	release_lock("forja")
}`;
const farm = `for {
	if enemy_nearby() {
		attack()
		if !enemy_nearby() {
			collect()
		}
	}
	wait(40)
}`;
const summonAt = (distance: number, enemy: string, resource: string, limit: number) =>
  goSource(`	for range ${distance} {
		move(East)
	}
	clear_tile()
	${distance > 1 ? 'prepare_circle()' : ''}
	for {
		switch get_enemy_state() {
		case EnemyState.Ready:
			attack()
		case EnemyState.Defeated:
			collect()
		case EnemyState.Failed:
			clear_tile()
			${distance > 1 ? 'if get_tile_type() == Tile.Stone {\n\t\t\t\tprepare_circle()\n\t\t\t}' : ''}
		case EnemyState.Empty:
			if get_resource(Resource.${resource}) >= ${limit} {
				wait(240)
				continue
			}
			if can_summon(Enemy.${enemy}) {
				summon(Enemy.${enemy})
			}
		}
		wait(${enemy === 'CrystalElemental' ? 40 : 65})
	}`);
const operate = (building: string, recipe: string, condition: string, pause: string) =>
  goSource(`	site := -1
	for _, id := range get_facilities() {
		if t, _ := get_facility_type(id); t == Building.${building} {
			site = id
		}
	}
	for {
		if ${condition} {
			if job, ok := enqueue_production(site, IndustrialRecipe.${recipe}, 1); ok {
				for !collect_production(job) {
					wait(35)
				}
			}
		}
		${pause}
	}`);

export const GO_REFERENCES: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    Object.entries(GO_CHALLENGE_REFERENCES).map(([challenge, code]) => ['desafio-' + challenge, [code]]),
  ),
  'cartografia-criptas': [exploreGo('Crypt')],
  'cavernas-ponderadas': [exploreGo('Crystal')],
  'escaramuca-tatica': [fightGo('Skirmish')],
  'capturar-ladrao': [fightGo('GoblinRaid')],
  'cadeia-renovavel': [
    goSource(farm),
    summonAt(1, 'Skeleton', 'Bones', 24),
    summonAt(2, 'CrystalElemental', 'Crystals', 31),
    summonAt(3, 'Golem', 'Cores', 12),
    operate('ArcaneTower', 'ArcaneCharge', 'get_resource(Resource.Energy) < 18', 'wait(240)'),
    // Poucos lotes bastam (uma entrega por terço); estoque de gel baixo poupa a gelatina da janela final.
    operate('Refinery', 'ConcentratedGel', 'get_material_stock(Material.gel) < 2', 'wait(240)'),
    operate(
      'ExpeditionHall',
      'TravelRations',
      'get_resource(Resource.Energy) >= 8 && get_material_stock(Material.gel) >= 1',
      'wait(750)\n\t\twait(750)\n\t\twait(750)',
    ),
    goSource('move(North)\n' + farm),
  ],
  dobro: fn('func resolver(n int) int { return n + n }'),
  sinal: fn(`func resolver(n int) int {
	switch {
	case n == 0:
		return 0
	case n < 0:
		return -1
	}
	return 1
}`),
  'soma-ate': fn('func resolver(n int) int { return n * (n + 1) / 2 }'),
  custo: fn(GO_TARIFF),
  'prova-fundamentos': fn(`func resolver(n, saldo int) int {
	i := 1
	for i <= n && i <= saldo {
		saldo -= i
		i++
	}
	return i - 1
}`),
  positivos: fn(`func resolver(dados []int) []int {
	var resultado []int
	for _, n := range dados {
		if n > 0 {
			resultado = append(resultado, n)
		}
	}
	return resultado
}`),
  frequencias: fn(`func resolver(dados []string) map[string]int {
	mapa := map[string]int{}
	for _, x := range dados {
		mapa[x]++
	}
	return mapa
}`),
  distintos: fn(`func resolver(dados []int) int {
	itens := map[int]bool{}
	for _, n := range dados {
		itens[n] = true
	}
	return len(itens)
}`),
  pilha: fn(`func resolver(codigo string) bool {
	var pilha []rune
	for _, c := range codigo {
		switch c {
		case '(', '[':
			pilha = append(pilha, c)
		default:
			abre := '('
			if c == ']' {
				abre = '['
			}
			if len(pilha) == 0 || pilha[len(pilha)-1] != abre {
				return false
			}
			pilha = pilha[:len(pilha)-1]
		}
	}
	return len(pilha) == 0
}`),
  'prova-estruturas': fn(`func resolver(dados []string, n int) []string {
	var fila []string
	visto := map[string]bool{}
	for _, x := range dados {
		if len(fila) == n {
			break
		}
		if !visto[x] {
			visto[x] = true
			fila = append(fila, x)
		}
	}
	return fila
}`),
  ordenar: fn(`${SORT}\n\nfunc resolver(dados []int) []int {\n\tordene(dados)\n\treturn dados\n}`),
  busca: fn(`func resolver(dados []int, alvo int) int {
	a, b := 0, len(dados)
	for a < b {
		meio := a + (b-a)/2
		if dados[meio] < alvo {
			a = meio + 1
		} else {
			b = meio
		}
	}
	if a < len(dados) && dados[a] == alvo {
		return a
	}
	return -1
}`),
  alcance: fn(`func resolver(grafo [][]int, inicio int) int {
	visto := make([]bool, len(grafo))
	fila, total := []int{inicio}, 1
	visto[inicio] = true
	for len(fila) > 0 {
		no := fila[0]
		fila = fila[1:]
		for _, filho := range grafo[no] {
			if !visto[filho] {
				visto[filho] = true
				fila = append(fila, filho)
				total++
			}
		}
	}
	return total
}`),
  distancia: fn(`func resolver(grafo [][]int, inicio, alvo int) int {
	dist := make([]int, len(grafo))
	for i := range dist {
		dist[i] = -1
	}
	fila := []int{inicio}
	dist[inicio] = 0
	for len(fila) > 0 {
		no := fila[0]
		fila = fila[1:]
		if no == alvo {
			return dist[no]
		}
		for _, filho := range grafo[no] {
			if dist[filho] < 0 {
				dist[filho] = dist[no] + 1
				fila = append(fila, filho)
			}
		}
	}
	return -1
}`),
  'prova-algoritmos': fn(`func resolver(grafo [][][]int, inicio, alvo int) int {
	dist := make([]int, len(grafo))
	for i := range dist {
		dist[i] = math.MaxInt
	}
	dist[inicio] = 0
	for passo := 1; passo < len(grafo); passo++ {
		for no := range grafo {
			if dist[no] == math.MaxInt {
				continue
			}
			for _, par := range grafo[no] {
				if dist[no]+par[1] < dist[par[0]] {
					dist[par[0]] = dist[no] + par[1]
				}
			}
		}
	}
	if dist[alvo] == math.MaxInt {
		return -1
	}
	return dist[alvo]
}`),
  'estado-slime': run(harvest),
  'combate-limpo': run(`n := param("lotes")
for n > 0 {
	if !enemy_nearby() {
		wait(15)
		continue
	}
	attack()
	if !enemy_nearby() {
		n--
	}
}`),
  priorizar: fn(`func resolver(lotes [][]int) int {
	id, melhor := -1, math.MinInt
	for _, lote := range lotes {
		if lote[1] > melhor {
			melhor, id = lote[1], lote[0]
		}
	}
	return id
}`),
  patrulha: run(patrol),
  'prova-estrategia': run(harvest),
  contador: run(
    ...Array<string>(2).fill('for i := 0; i < param("lotes"); i++ {\n\tatomic_add("lotes", 1)\n}'),
  ),
  'sinal-guilda': run(
    'n := param("lotes")\nsend_message(2, n)\nshared_set("enviado", n)',
    'if dado := wait_message(200); dado != nil {\n\tshared_set("recebido", dado[1])\n}',
  ),
  'fila-guilda': run(
    'for i := 0; i < param("lotes"); i++ {\n\tenqueue_task("lote", i)\n}',
    `for n := 0; n < param("lotes"); {
	tarefa := claim_task("lote")
	if tarefa == nil {
		wait(4)
	} else if complete_task(tarefa[0].(int)) {
		n++
	}
}`,
  ),
  refinaria: run(refine('param("lotes")')),
  'prova-sistemas': run(refine('1'), refine('1')),
  'testes-custo': fn(
    'func test_tarifa() {\n\tassert_equal(custo(0), 0)\n\tassert_equal(custo(5), 15)\n\tassert_equal(custo(7), 19)\n}',
  ),
  corrigir: fn(`func resolver(xs []int) int {
	soma := 0
	for _, n := range xs {
		if n%2 == 0 {
			soma += n
		}
	}
	return soma
}`),
  otimizar: fn('func resolver(n int) int { return n * (n + 1) / 2 }'),
  rocket: [
    goSource(
      `	inputs := get_inputs()
	a := inputs[0]
	var output int
	switch len(inputs) {
	case 1:
		output = gate(Component.Not, a)
	case 2:
		output = gate(Component.And, a, gate(Component.Not, inputs[1]))
	default:
		b, c := inputs[1], inputs[2]
		left := gate(Component.And, a, b)
		right := gate(Component.And, c, gate(Component.Or, a, b))
		output = gate(Component.Or, left, right)
	}
	connect_components(output, get_outputs()[0])
	submit_circuit()`,
      `func gate(kind Component, inputs ...int) int {
	id := place_component(kind)
	for i, input := range inputs {
		connect_components(input, id, i)
	}
	return id
}`,
    ),
  ],
  'prova-engenharia': run(
    `switch param("etapa") {
case 1:
${harvest}
case 2:
${patrol}
default:
	n := param("lotes")
	shared_set("soma", n*(n+1)/2)
}`,
    `switch param("etapa") {
case 1:
${refine('param("lotes")')}
case 2:
${patrol}
default:
	soma := shared_get("soma")
	for soma == nil {
		wait(5)
		soma = shared_get("soma")
	}
	assert_true(soma.(int) >= param("lotes"))
	shared_set("validado", soma)
}`,
  ),
  'vez-da-guilda': run(signal, signal),
  'mapa-cooperativo': run(patrol, patrol),
  'carga-hidraulica': run(refine('1', 'ArcaneCharge', 5)),
  'refino-em-cascata': run(refine('1') + '\n' + refine('1', 'BoneAlloy')),
  'repor-pocoes': run('craft(Recipe.MinorHealthPotion, param("lotes"))'),
  'orcamento-de-lotes': fn(`${SORT}

func resolver(custos []int, saldo int) int {
	ordene(custos)
	n := 0
	for _, custo := range custos {
		if custo > saldo {
			break
		}
		saldo -= custo
		n++
	}
	return n
}`),
};
