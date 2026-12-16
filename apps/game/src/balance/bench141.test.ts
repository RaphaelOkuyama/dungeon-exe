import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { cSource, cppSource, goSource, javaSource, runtimeFor, rustSource } from '@dungeon/scripting';
import { Session } from '../runtime/session';
import { validationContext } from '../runtime/knowledge';
import { exploreGo } from './goStrategies';
import { exploreC } from './cStrategies';
import { exploreCpp } from './cppStrategies';
import { exploreRust } from './rustStrategies';
import { exploreJava } from './javaStrategies';
import { exploreJavaScript } from './javascriptStrategies';

// BENCH141=1: mede o runtime JavaScript separadamente. Instruções de runtimes diferentes não são comparáveis.
const run = it.runIf(!!process.env['BENCH141']);
const ALL = TECHS.map((tech) => tech.id);

const scenarios: Record<string, [python: string | null, javascript: string]> = {
  cpu: [
    'n = 0\nfor i in range(20000):\n    n = (n + i * 3) % 1009',
    'let n = 0;\nfor (let i = 0; i < 20000; i++) n = (n + i * 3) % 1009;',
  ],
  funcoes: [
    'def f(x):\n    return x + 1\nn = 0\nfor i in range(5000):\n    n = f(n)',
    'function f(x) { return x + 1; }\nlet n = 0;\nfor (let i = 0; i < 5000; i++) n = f(n);',
  ],
  recursao: [
    'def fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\nx = fib(16)',
    'function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }\nconst x = fib(16);',
  ],
  closures: [
    null,
    'const fs = [];\nfor (let i = 0; i < 500; i++) fs.push(() => i);\nlet s = 0;\nfor (let k = 0; k < 10; k++) for (const f of fs) s += f();',
  ],
  arrays: [
    'a = []\nfor i in range(900):\n    a.append(i)\nb = sorted(a)',
    'const a = [];\nfor (let i = 0; i < 900; i++) a.push((i * 7919) % 900);\nconst b = a.slice().sort((x, y) => x - y);',
  ],
  objetos: [
    null,
    'const o = {};\nfor (let i = 0; i < 900; i++) o["k" + i] = i;\nlet s = 0;\nfor (const k of Object.keys(o)) s += o[k];',
  ],
  map_set: [
    'm = {}\ns = set()\nfor i in range(900):\n    m[i] = i\n    s.add(i % 50)',
    'const m = new Map(), s = new Set();\nfor (let i = 0; i < 900; i++) { m.set(i, i); s.add(i % 50); }',
  ],
  callbacks: [
    null,
    'const a = [];\nfor (let i = 0; i < 900; i++) a.push(i);\nfor (let k = 0; k < 5; k++) a.map((x) => x * 2).filter((x) => x % 3 === 0).reduce((p, x) => p + x, 0);',
  ],
  slime: ['while True:\n    attack()\n    collect()', 'while (true) { attack(); collect(); }'],
};

const JAVA: Record<string, string> = {
  cpu: javaSource('int n = 0;\nfor (int i = 0; i < 20000; i++) n = (n + i * 3) % 1009;'),
  funcoes: javaSource(
    'int n = 0;\nfor (int i = 0; i < 5000; i++) n = f(n);',
    'static int f(int x) { return x + 1; }',
  ),
  recursao: javaSource(
    'int x = fib(16);',
    'static int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }',
  ),
  objetos: javaSource(
    'int s = 0;\nList<Box> all = new ArrayList<>();\nfor (int i = 0; i < 900; i++) all.add(new Box(i));\nfor (Box b : all) s += b.read();',
  ).concat('class Box { private final int v; Box(int v) { this.v = v; } int read() { return v; } }'),
  heranca: javaSource(
    'int s = 0;\nBase[] all = {new A(), new B()};\nfor (int i = 0; i < 5000; i++) s += all[i % 2].value();',
  ).concat(
    'abstract class Base { abstract int value(); }\nclass A extends Base { int value() { return 1; } }\nclass B extends Base { int value() { return 2; } }',
  ),
  arrays: javaSource(
    'int[] a = new int[900];\nfor (int i = 0; i < 900; i++) a[i] = (i * 7919) % 900;\nint[] b = Arrays.copyOf(a, a.length);\nArrays.sort(b);',
  ),
  map_set: javaSource(
    'Map<Integer, Integer> m = new HashMap<>();\nSet<Integer> s = new HashSet<>();\nfor (int i = 0; i < 900; i++) { m.put(i, i); s.add(i % 50); }',
  ),
  excecoes: javaSource(
    'int n = 0;\nfor (int i = 0; i < 2000; i++) try { throw new IllegalStateException("x"); } catch (IllegalStateException e) { n++; }',
  ),
  slime: javaSource('while (true) { attack(); collect(); }'),
};

const tab = (code: string) => code.replace(/^(?=.)/gm, '\t');
const GO: Record<string, string> = {
  cpu: goSource(tab('n := 0\nfor i := range 20000 {\n\tn = (n + i*3) % 1009\n}\n_ = n')),
  funcoes: goSource(
    tab('n := 0\nfor range 5000 {\n\tn = f(n)\n}\n_ = n'),
    'func f(x int) int { return x + 1 }',
  ),
  recursao: goSource(
    '\t_ = fib(16)',
    'func fib(n int) int {\n\tif n < 2 {\n\t\treturn n\n\t}\n\treturn fib(n-1) + fib(n-2)\n}',
  ),
  closures: goSource(
    tab(
      'var fs []func() int\nfor i := range 500 {\n\tfs = append(fs, func() int { return i })\n}\ns := 0\nfor range 10 {\n\tfor _, f := range fs {\n\t\ts += f()\n\t}\n}\n_ = s',
    ),
  ),
  objetos: goSource(
    tab(
      'var all []Box\nfor i := range 900 {\n\tall = append(all, Box{i})\n}\ns := 0\nfor _, b := range all {\n\ts += b.read()\n}\n_ = s',
    ),
    'type Box struct{ v int }\n\nfunc (b Box) read() int { return b.v }',
  ),
  arrays: goSource(
    tab(
      'a := make([]int, 900)\nfor i := range 900 {\n\ta[i] = (i * 7919) % 900\n}\nb := append([]int(nil), a...)\nsort.Ints(b)',
    ),
  ),
  map_set: goSource(
    tab('m, s := map[int]int{}, map[int]bool{}\nfor i := range 900 {\n\tm[i] = i\n\ts[i%50] = true\n}'),
  ),
  goroutines: goSource(
    tab(
      'c := make(chan int)\nfor w := range 8 {\n\tgo func() {\n\t\tfor k := range 200 {\n\t\t\tc <- w*k\n\t\t}\n\t}()\n}\ns := 0\nfor range 1600 {\n\ts += <-c\n}\n_ = s',
    ),
  ),
  slime: goSource(tab('for {\n\tattack()\n\tcollect()\n}')),
};

const pad = (code: string) => code.replace(/^(?=.)/gm, '    ');
/** C não tem closures, maps nem goroutines: map_set usa tabela por índice; os outros dois ficam sem par. */
const C: Record<string, string> = {
  cpu: cSource(pad('int n = 0;\nfor (int i = 0; i < 20000; i++) n = (n + i * 3) % 1009;\n(void)n;')),
  funcoes: cSource(
    pad('int n = 0;\nfor (int i = 0; i < 5000; i++) n = f(n);\n(void)n;'),
    'static int f(int x) { return x + 1; }',
  ),
  recursao: cSource(
    '    (void)fib(16);',
    'static int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }',
  ),
  objetos: cSource(
    pad(
      'Box *all = malloc(900 * sizeof(Box));\nfor (int i = 0; i < 900; i++) all[i].v = i;\nint s = 0;\nfor (int i = 0; i < 900; i++) s += read(&all[i]);\nfree(all);\n(void)s;',
    ),
    'typedef struct { int v; } Box;\n\nstatic int read(const Box *b) { return b->v; }',
  ),
  arrays: cSource(
    pad(
      'int *a = malloc(900 * sizeof(int)), *b = malloc(900 * sizeof(int));\nfor (int i = 0; i < 900; i++) a[i] = (i * 7919) % 900;\nmemcpy(b, a, 900 * sizeof(int));\nqsort(b, 900, sizeof(int), ascending);',
    ),
    'static int ascending(const void *x, const void *y) { return *(const int *)x - *(const int *)y; }',
  ),
  map_set: cSource(
    pad(
      'static int m[900];\nstatic bool s[50];\nfor (int i = 0; i < 900; i++) {\n    m[i] = i;\n    s[i % 50] = true;\n}',
    ),
  ),
  slime: cSource(pad('while (true) {\n    attack();\n    collect();\n}')),
};

const CPP: Record<string, string> = {
  cpu: cppSource(pad('int n = 0;\nfor (int i = 0; i < 20000; i++) n = (n + i * 3) % 1009;')),
  funcoes: cppSource(
    pad('int n = 0;\nfor (int i = 0; i < 5000; i++) n = f(n);'),
    'int f(int x) { return x + 1; }',
  ),
  recursao: cppSource('    fib(16);', 'int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }'),
  objetos: cppSource(
    pad(
      'std::vector<Box> all;\nfor (int i = 0; i < 900; i++) all.push_back(Box{i});\nint s = 0;\nfor (const Box& b : all) s += b.read();',
    ),
    'struct Box {\n    int v;\n    int read() const { return v; }\n};',
  ),
  arrays: cppSource(
    pad(
      'std::vector<int> a(900);\nfor (int i = 0; i < 900; i++) a[i] = (i * 7919) % 900;\nstd::vector<int> b = a;\nstd::sort(b.begin(), b.end());',
    ),
  ),
  map_set: cppSource(
    pad(
      'std::map<int, int> m;\nstd::set<int> s;\nfor (int i = 0; i < 900; i++) {\n    m[i] = i;\n    s.insert(i % 50);\n}',
    ),
  ),
  slime: cppSource(pad('while (true) {\n    attack();\n    collect();\n}')),
};

const RUST: Record<string, string> = {
  cpu: rustSource(pad('let mut n = 0;\nfor i in 0..20000 { n = (n + i * 3) % 1009; }')),
  funcoes: rustSource(pad('let mut n = 0;\nfor _ in 0..5000 { n = f(n); }'), 'fn f(x: i32) -> i32 { x + 1 }'),
  recursao: rustSource(
    '    fib(16);',
    'fn fib(n: i32) -> i32 { if n < 2 { n } else { fib(n - 1) + fib(n - 2) } }',
  ),
  objetos: rustSource(
    pad(
      'let mut all: Vec<Item> = Vec::new();\nfor i in 0..900 { all.push(Item { v: i }); }\nlet mut s = 0;\nfor b in &all { s += b.read(); }',
    ),
    'struct Item { v: i32 }\nimpl Item { fn read(&self) -> i32 { self.v } }',
  ),
  arrays: rustSource(
    pad(
      'let mut a = vec![0; 900];\nfor i in 0..900_usize { a[i] = ((i as i32) * 7919) % 900; }\nlet mut b = a.clone();\nb.sort();',
    ),
  ),
  map_set: rustSource(
    pad(
      'let mut m: HashMap<i32, i32> = HashMap::new();\nlet mut s: HashSet<i32> = HashSet::new();\nfor i in 0..900 {\n    m.insert(i, i);\n    s.insert(i % 50);\n}',
    ),
  ),
  slime: rustSource(pad('loop {\n    attack();\n    collect();\n}')),
};

function measure(language: 'python' | 'javascript' | 'java' | 'go' | 'c' | 'cpp' | 'rust', code: string) {
  const world = World.create(7).state;
  world.techs = ALL;
  const session = new Session(world, 7, language);
  const start = performance.now();
  session.runCode(code);
  session.advance(200_000);
  const ms = performance.now() - start;
  const snap = session.snapshot();
  return {
    ms: Math.round(ms * 10) / 10,
    ticks: snap.world.tick,
    state: snap.runState,
    diagnostics: snap.diagnostics.length,
  };
}

run(
  'benchmarks JavaScript 14.1',
  () => {
    const rows: Record<string, unknown> = {};
    for (const [name, [python, javascript]] of Object.entries(scenarios)) {
      measure('javascript', javascript);
      rows[name] = {
        javascript: measure('javascript', javascript),
        python: python ? measure('python', python) : null,
      };
    }
    const source = exploreJavaScript('Crypt');
    const runtime = runtimeFor('javascript');
    const context = validationContext('javascript', ALL, [], false);
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) runtime.prepare({ language: 'javascript', code: source }, context);
    rows['preparo_cripta'] = {
      ms: Math.round(((performance.now() - t0) / 50) * 100) / 100,
      chars: source.length,
    };
    writeFileSync(
      process.env['BENCH141_OUT'] ?? 'docs/benchmarks/bench-14.1.json',
      JSON.stringify(rows, null, 2),
    );
    console.log('BENCH141', JSON.stringify(rows));
  },
  600_000,
);

// BENCH142=1: mesmo formato para Java, com JavaScript ao lado quando o cenário existe nas duas.
it.runIf(!!process.env['BENCH142'])(
  'benchmarks Java 14.2',
  () => {
    const rows: Record<string, unknown> = {};
    for (const [name, code] of Object.entries(JAVA)) {
      const other = scenarios[name]?.[1];
      measure('java', code);
      if (other) measure('javascript', other);
      rows[name] = { java: measure('java', code), javascript: other ? measure('javascript', other) : null };
    }
    const source = exploreJava('Crypt');
    const runtime = runtimeFor('java');
    const context = validationContext('java', ALL, [], false);
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) runtime.prepare({ language: 'java', code: source }, context);
    rows['preparo_cripta'] = {
      ms: Math.round(((performance.now() - t0) / 50) * 100) / 100,
      chars: source.length,
    };
    writeFileSync(
      process.env['BENCH142_OUT'] ?? 'docs/benchmarks/bench-14.2.json',
      JSON.stringify(rows, null, 2),
    );
    console.log('BENCH142', JSON.stringify(rows));
  },
  600_000,
);

// BENCH144=1: Go ao lado de Python, JavaScript e Java nos cenários equivalentes.
it.runIf(!!process.env['BENCH144'])(
  'benchmarks Go 14.4',
  () => {
    const rows: Record<string, unknown> = {};
    for (const [name, code] of Object.entries(GO)) {
      const [python, javascript] = scenarios[name] ?? [null, null];
      measure('go', code);
      rows[name] = {
        go: measure('go', code),
        python: python ? measure('python', python) : null,
        javascript: javascript ? measure('javascript', javascript) : null,
        java: JAVA[name] ? measure('java', JAVA[name]) : null,
      };
    }
    const source = exploreGo('Crypt');
    const runtime = runtimeFor('go');
    const context = validationContext('go', ALL, [], false);
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) runtime.prepare({ language: 'go', code: source }, context);
    rows['preparo_cripta'] = {
      ms: Math.round(((performance.now() - t0) / 50) * 100) / 100,
      chars: source.length,
    };
    writeFileSync(
      process.env['BENCH144_OUT'] ?? 'docs/benchmarks/bench-14.4.json',
      JSON.stringify(rows, null, 2),
    );
    console.log('BENCH144', JSON.stringify(rows));
  },
  600_000,
);

// BENCH145=1: C ao lado de Python, JavaScript, Java e Go nos cenários equivalentes.
it.runIf(!!process.env['BENCH145'])(
  'benchmarks C 14.5',
  () => {
    const rows: Record<string, unknown> = {};
    for (const [name, code] of Object.entries(C)) {
      const [python, javascript] = scenarios[name] ?? [null, null];
      measure('c', code);
      rows[name] = {
        c: measure('c', code),
        go: GO[name] ? measure('go', GO[name]) : null,
        python: python ? measure('python', python) : null,
        javascript: javascript ? measure('javascript', javascript) : null,
        java: JAVA[name] ? measure('java', JAVA[name]) : null,
      };
    }
    const source = exploreC('Crypt');
    const runtime = runtimeFor('c');
    const context = validationContext('c', ALL, [], false);
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) runtime.prepare({ language: 'c', code: source }, context);
    rows['preparo_cripta'] = {
      ms: Math.round(((performance.now() - t0) / 50) * 100) / 100,
      chars: source.length,
    };
    writeFileSync(
      process.env['BENCH145_OUT'] ?? 'docs/benchmarks/bench-14.5.json',
      JSON.stringify(rows, null, 2),
    );
    console.log('BENCH145', JSON.stringify(rows));
  },
  600_000,
);

// BENCH146=1: C++ ao lado de C, Go, Python, JavaScript e Java nos cenários equivalentes.
it.runIf(!!process.env['BENCH146'])(
  'benchmarks C++ 14.6',
  () => {
    const rows: Record<string, unknown> = {};
    for (const [name, code] of Object.entries(CPP)) {
      const [python, javascript] = scenarios[name] ?? [null, null];
      measure('cpp', code);
      rows[name] = {
        cpp: measure('cpp', code),
        c: C[name] ? measure('c', C[name]) : null,
        go: GO[name] ? measure('go', GO[name]) : null,
        python: python ? measure('python', python) : null,
        javascript: javascript ? measure('javascript', javascript) : null,
        java: JAVA[name] ? measure('java', JAVA[name]) : null,
      };
    }
    const source = exploreCpp('Crypt');
    const runtime = runtimeFor('cpp');
    const context = validationContext('cpp', ALL, [], false);
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) runtime.prepare({ language: 'cpp', code: source }, context);
    rows['preparo_cripta'] = {
      ms: Math.round(((performance.now() - t0) / 50) * 100) / 100,
      chars: source.length,
    };
    writeFileSync(
      process.env['BENCH146_OUT'] ?? 'docs/benchmarks/bench-14.6.json',
      JSON.stringify(rows, null, 2),
    );
    console.log('BENCH146', JSON.stringify(rows));
  },
  600_000,
);

// BENCH147=1: Rust ao lado de C++, C, Go, Python, JavaScript e Java nos cenários equivalentes.
it.runIf(!!process.env['BENCH147'])(
  'benchmarks Rust 14.7',
  () => {
    const rows: Record<string, unknown> = {};
    for (const [name, code] of Object.entries(RUST)) {
      const [python, javascript] = scenarios[name] ?? [null, null];
      measure('rust', code);
      rows[name] = {
        rust: measure('rust', code),
        cpp: CPP[name] ? measure('cpp', CPP[name]) : null,
        c: C[name] ? measure('c', C[name]) : null,
        go: GO[name] ? measure('go', GO[name]) : null,
        python: python ? measure('python', python) : null,
        javascript: javascript ? measure('javascript', javascript) : null,
        java: JAVA[name] ? measure('java', JAVA[name]) : null,
      };
    }
    const source = exploreRust('Crypt');
    const runtime = runtimeFor('rust');
    const context = validationContext('rust', ALL, [], false);
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) runtime.prepare({ language: 'rust', code: source }, context);
    rows['preparo_cripta'] = {
      ms: Math.round(((performance.now() - t0) / 50) * 100) / 100,
      chars: source.length,
    };
    writeFileSync(
      process.env['BENCH147_OUT'] ?? 'docs/benchmarks/bench-14.7.json',
      JSON.stringify(rows, null, 2),
    );
    console.log('BENCH147', JSON.stringify(rows));
  },
  600_000,
);
