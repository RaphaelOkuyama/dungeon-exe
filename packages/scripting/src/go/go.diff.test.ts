import { describe, expect, it } from 'vitest';
import { runGo } from './harness';

/**
 * Oráculo diferencial: cada programa roda na VM Go do jogo e no toolchain Go real (só dev).
 * GO_BIN=<caminho do executável go> habilita a comparação; sem ele só conferimos que a VM executa os casos.
 */
type NodeApis = {
  'node:child_process': {
    spawnSync(
      file: string,
      args: string[],
      options: { cwd: string; encoding: 'utf8'; timeout: number; env: Record<string, string | undefined> },
    ): { status: number | null; stdout: string; stderr: string };
  };
  'node:fs': {
    mkdtempSync(prefix: string): string;
    writeFileSync(file: string, data: string): void;
    rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
  };
  'node:os': { tmpdir(): string };
};
// O pacote de scripting não depende dos tipos do Node; o teste pede só estes módulos.
const node = <K extends keyof NodeApis>(name: K) =>
  (process as unknown as { getBuiltinModule(name: K): NodeApis[K] }).getBuiltinModule(name);

const main = (body: string, members = '', imports = ['fmt']) =>
  `package main\n\nimport (\n${imports.map((name) => `\t"${name}"`).join('\n')}\n)\n\n${members}\n\nfunc main() {\n${body}\n}\n`;

/** Programas com saída só em stdout. Os que terminam em pânico comparam a primeira linha de stderr. */
export const GO_CASES: Record<string, string> = {
  ...Object.fromEntries(
    [
      ['7', '3'],
      ['-7', '3'],
      ['7', '-3'],
      ['-7', '-3'],
      ['9223372036854775807', '2'],
      ['-9223372036854775808', '3'],
    ].flatMap(([a, b]) =>
      ['+', '-', '*', '/', '%', '&', '|', '^', '&^', '<', '==', '>='].map((op) => [
        `int ${a} ${op} ${b}`,
        main(`\ta, b := ${a}, ${b}\n\tfmt.Println(a ${op} b)`),
      ]),
    ),
  ),
  shifts: main('\tx := -219\n\tfor _, s := range []uint{0, 2, 63, 64} {\n\t\tfmt.Println(x<<s, x>>s)\n\t}'),
  floats: main(
    '\tfmt.Println(1.0/3, 2.5, 1e21, 1e-7, float64(7)/2)\n\tfmt.Printf("%.2f %6.1f %e %g %v\\n", 3.14159, 2.0, 123456.0, 0.000012, 10.0)',
  ),
  conversions: main('\tf := -3.9\n\tfmt.Println(int(f), float64(7)/2, 7/2)'),
  strings: main(
    '\ts := "olá, mundo"\n\tfmt.Println(len(s), s[1], s[0:3], strings.ToUpper(s))\n\tfor i, r := range "aé" {\n\t\tfmt.Println(i, r, string(r))\n\t}\n\tfmt.Println(strings.Split("a,b,,c", ","), strings.Repeat("ab", 3), strings.Index(s, "mundo"))',
    '',
    ['fmt', 'strings'],
  ),
  builder: main(
    '\tvar b strings.Builder\n\tfor i := range 3 {\n\t\tb.WriteString(strconv.Itoa(i))\n\t\tb.WriteString("-")\n\t}\n\tfmt.Println(b.String(), b.Len())',
    '',
    ['fmt', 'strconv', 'strings'],
  ),
  strconv: main(
    '\tn, err := strconv.Atoi("42")\n\tfmt.Println(n, err)\n\t_, err = strconv.Atoi("x")\n\tfmt.Println(err != nil, strconv.Itoa(-5), strconv.Quote("a\\"b"))',
    '',
    ['fmt', 'strconv'],
  ),
  slices: main(
    '\ta := []int{1, 2, 3}\n\tb := a[:2]\n\tb = append(b, 9)\n\tfmt.Println(a, b, len(b), cap(b))\n\tb = append(b, 10)\n\tb[0] = 0\n\tfmt.Println(a, b)\n\tvar n []int\n\tfmt.Println(n == nil, len(n), n)',
  ),
  growth: main(
    '\tvar s []int\n\tfor i := range 10 {\n\t\ts = append(s, i)\n\t\tfmt.Print(cap(s), " ")\n\t}\n\tfmt.Println()',
  ),
  copy: main('\ta := []int{1, 2, 3, 4}\n\tn := copy(a[1:], a)\n\tfmt.Println(n, a)'),
  arrays: main('\ta := [3]int{1, 2, 3}\n\tb := a\n\tb[0] = 9\n\tfmt.Println(a, b, a == [3]int{1, 2, 3})'),
  maps: main(
    '\tm := map[string]int{"b": 2, "a": 1}\n\tm["c"]++\n\tv, ok := m["z"]\n\tfmt.Println(m, len(m), v, ok)\n\tdelete(m, "a")\n\tfmt.Println(m)',
  ),
  structs: main(
    '\tp := Point{1, 2}\n\tq := &p\n\tq.X = 5\n\tfmt.Println(p, *q, p == Point{5, 2})\n\tfmt.Printf("%v %+v\\n", p, p)',
    'type Point struct{ X, Y int }',
  ),
  methods: main(
    '\tc := Counter{}\n\tc.Inc()\n\tc.Inc()\n\tfmt.Println(c.n, c.Value())',
    'type Counter struct{ n int }\n\nfunc (c *Counter) Inc() { c.n++ }\n\nfunc (c Counter) Value() int { return c.n * 10 }',
  ),
  interfaces: main(
    '\tshapes := []Shape{Square{2}, Circle{1}}\n\tfor _, s := range shapes {\n\t\tfmt.Printf("%T %.2f\\n", s, s.Area())\n\t}\n\tvar x any = 3\n\tswitch v := x.(type) {\n\tcase string:\n\t\tfmt.Println("texto", v)\n\tcase int:\n\t\tfmt.Println("inteiro", v+1)\n\t}',
    'type Shape interface{ Area() float64 }\ntype Square struct{ s float64 }\ntype Circle struct{ r float64 }\n\nfunc (q Square) Area() float64 { return q.s * q.s }\nfunc (c Circle) Area() float64 { return 3 * c.r * c.r }',
  ),
  stringer: main(
    '\tfmt.Println(Level(2), []Level{1, 3})\n\tfmt.Printf("%v %d\\n", Level(1), Level(1))',
    'type Level int\n\nfunc (l Level) String() string { return fmt.Sprint("N", int(l)) }',
  ),
  embedding: main(
    '\tw := Wolf{Animal{"lobo"}, 4}\n\tfmt.Println(w.Name, w.Speak(), w.legs)',
    'type Animal struct{ Name string }\n\nfunc (a Animal) Speak() string { return a.Name + "!" }\n\ntype Wolf struct {\n\tAnimal\n\tlegs int\n}',
  ),
  errors: main(
    '\tbase := errors.New("base")\n\twrapped := fmt.Errorf("camada: %w", base)\n\tfmt.Println(wrapped, errors.Is(wrapped, base), errors.Unwrap(wrapped) == base)',
    '',
    ['errors', 'fmt'],
  ),
  closures: main(
    '\tvar fs []func() int\n\tfor i := range 3 {\n\t\tfs = append(fs, func() int { return i * i })\n\t}\n\tfor _, f := range fs {\n\t\tfmt.Print(f(), " ")\n\t}\n\tfmt.Println(counter()(), counter()())',
    'func counter() func() int {\n\tn := 0\n\treturn func() int {\n\t\tn++\n\t\treturn n\n\t}\n}',
  ),
  defer: main(
    '\tfmt.Println(named())\n\tfor i := range 3 {\n\t\tdefer fmt.Print(i, " ")\n\t}',
    'func named() (r int) {\n\tdefer func() { r *= 2 }()\n\treturn 5\n}',
  ),
  recover: main(
    '\tfmt.Println(safe(0), safe(2))',
    'func safe(d int) (out int) {\n\tdefer func() {\n\t\tif r := recover(); r != nil {\n\t\t\tout = -1\n\t\t}\n\t}()\n\treturn 10 / d\n}',
  ),
  labels: main(
    '\touter:\n\tfor i := range 3 {\n\t\tfor j := range 3 {\n\t\t\tif j == 2 {\n\t\t\t\tcontinue outer\n\t\t\t}\n\t\t\tif i == 2 {\n\t\t\t\tbreak outer\n\t\t\t}\n\t\t\tfmt.Print(i, j, " ")\n\t\t}\n\t}\n\tfmt.Println()',
  ),
  switches: main(
    '\tfor i := range 4 {\n\t\tswitch {\n\t\tcase i == 0:\n\t\t\tfmt.Print("zero ")\n\t\t\tfallthrough\n\t\tcase i < 2:\n\t\t\tfmt.Print("pequeno ")\n\t\tdefault:\n\t\t\tfmt.Print("grande ")\n\t\t}\n\t}\n\tfmt.Println()',
  ),
  sorting: main(
    '\txs := []int{5, 2, 8, 1}\n\tsort.Ints(xs)\n\tps := []string{"pera", "uva", "kiwi"}\n\tsort.Slice(ps, func(i, j int) bool { return len(ps[i]) < len(ps[j]) })\n\tfmt.Println(xs, ps, slices.Contains(xs, 8), slices.Index(xs, 5), slices.Max(xs))',
    '',
    ['fmt', 'slices', 'sort'],
  ),
  math: main(
    '\tfmt.Println(math.Sqrt(16), math.Floor(-1.5), math.Abs(-2), math.MaxInt64, math.Pow(2, 10), min(3, 1, 2), max(2.5, 1))',
    '',
    ['fmt', 'math'],
  ),
  goroutines: main(
    '\tch := make(chan int)\n\tdone := make(chan bool)\n\tgo func() {\n\t\tsum := 0\n\t\tfor v := range ch {\n\t\t\tsum += v\n\t\t}\n\t\tfmt.Println("soma", sum)\n\t\tdone <- true\n\t}()\n\tfor i := range 5 {\n\t\tch <- i\n\t}\n\tclose(ch)\n\t<-done',
  ),
  buffered: main(
    '\tch := make(chan string, 2)\n\tch <- "a"\n\tch <- "b"\n\tfmt.Println(len(ch), cap(ch), <-ch, <-ch)\n\tclose(ch)\n\tv, ok := <-ch\n\tfmt.Printf("%q %v\\n", v, ok)',
  ),
  select: main(
    '\tch := make(chan int, 1)\n\tselect {\n\tcase v := <-ch:\n\t\tfmt.Println("recebeu", v)\n\tdefault:\n\t\tfmt.Println("vazio")\n\t}\n\tch <- 4\n\tselect {\n\tcase v := <-ch:\n\t\tfmt.Println("recebeu", v)\n\tdefault:\n\t\tfmt.Println("vazio")\n\t}',
  ),
  waitgroup: main(
    '\tvar wg sync.WaitGroup\n\tvar mu sync.Mutex\n\ttotal := 0\n\tfor i := 1; i <= 4; i++ {\n\t\twg.Add(1)\n\t\tgo func() {\n\t\t\tdefer wg.Done()\n\t\t\tmu.Lock()\n\t\t\ttotal += i\n\t\t\tmu.Unlock()\n\t\t}()\n\t}\n\twg.Wait()\n\tfmt.Println(total)',
    '',
    ['fmt', 'sync'],
  ),
  'panic index': main('\ta := []int{1}\n\ti := 3\n\tfmt.Println(a[i])'),
  'panic nil map': main('\tvar m map[string]int\n\tm["a"] = 1', '', []),
  'panic custom': main('\tpanic("boom")', '', []),
  deadlock: main('\tch := make(chan int)\n\tch <- 1\n\tfmt.Println("nunca")'),
};

/** Go válido fora do subconjunto: a VM recusa com 'unsupported' (ver docs/go-subset.md). */
export const GO_OUTSIDE: Record<string, string> = {
  generics: main(
    '\tfmt.Println(Sum([]int{1, 2, 3}))',
    'func Sum[T int | float64](xs []T) T {\n\tvar t T\n\tfor _, x := range xs {\n\t\tt += x\n\t}\n\treturn t\n}',
  ),
  fprint: main('\tvar b strings.Builder\n\tfmt.Fprint(&b, 1)\n\tfmt.Println(b.String())', '', [
    'fmt',
    'strings',
  ]),
  'method expression': main(
    '\tf := T.M\n\tfmt.Println(f(T{}))',
    'type T struct{}\n\nfunc (T) M() int { return 1 }',
  ),
  goto: main('\ti := 0\nloop:\n\tif i < 2 {\n\t\ti++\n\t\tgoto loop\n\t}\n\tfmt.Println(i)'),
};

const firstLine = (text: string) => text.split('\n').find((line) => line.trim()) ?? '';

const goBin = process.env['GO_BIN'];
describe.runIf(!!goBin)('oráculo Go real', () => {
  const { mkdtempSync, rmSync, writeFileSync } = node('node:fs');
  const { spawnSync } = node('node:child_process');
  const dir = mkdtempSync(`${node('node:os').tmpdir()}/dungeon-go-`);
  for (const [name, code] of Object.entries(GO_CASES))
    it(
      name,
      () => {
        const file = `${dir}/${name.replace(/\W+/g, '_')}.go`;
        writeFileSync(file, code);
        const real = spawnSync(goBin!, ['run', file], {
          cwd: dir,
          encoding: 'utf8',
          timeout: 120_000,
          env: { ...process.env, GOFLAGS: '-mod=mod', GO111MODULE: 'off' },
        });
        const ours = runGo(code);
        if (real.status === 0) {
          expect(ours.error ?? undefined, name).toBeUndefined();
          expect(ours.out, name).toBe(real.stdout);
        } else {
          expect(ours.error?.message.split('\n')[0], name).toBe(firstLine(real.stderr));
        }
      },
      130_000,
    );
  it('limpa o diretório temporário', () => rmSync(dir, { recursive: true, force: true }));
});

describe('casos do oráculo na VM do jogo', () => {
  it.each(Object.entries(GO_CASES))('%s executa ou falha com erro de execução', (name, code) => {
    const ours = runGo(code);
    if (name.startsWith('panic') || name === 'deadlock') expect(ours.error?.kind, name).toBe('runtime');
    else expect(ours.error ?? undefined, `${name}: ${ours.error?.message}`).toBeUndefined();
  });
  it.each(Object.entries(GO_OUTSIDE))('%s fica fora do subconjunto', (name, code) => {
    expect(runGo(code).error?.kind, name).toBe('unsupported');
  });
});
