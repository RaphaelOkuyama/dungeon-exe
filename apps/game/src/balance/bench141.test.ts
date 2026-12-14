import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { javaSource, runtimeFor } from '@dungeon/scripting';
import { Session } from '../runtime/session';
import { validationContext } from '../runtime/knowledge';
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

function measure(language: 'python' | 'javascript' | 'java', code: string) {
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
