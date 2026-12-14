import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { ALL_SYNTAX, caps, execute } from './testkit';

/** Testes diferenciais: o mesmo programa roda no Python real (só em desenvolvimento) e no interpretador do jogo. */
const py = (() => {
  for (const exe of ['python', 'python3', 'py']) {
    const r = spawnSync(exe, ['--version']);
    if (r.status === 0) return exe;
  }
  return null;
})();

const PROGRAMS: Record<string, string> = {
  aritmetica:
    'print(1 + 2 * 3 - 4, 7 // 2, -7 // 2, 7 % 3, -7 % 3, 7 % -3, 2 ** 10, 2 ** -2, 10 / 4, 8 / 2, 5 // 2.0, 5.5 % 2)',
  precedencia: 'print(2 + 3 * 4 ** 2 / 8, -3 ** 2, (-3) ** 2, 2 ** 3 ** 2, 100 // 7 % 5, -2 * -3, - - 4)',
  comparacao:
    'print(1 < 2, 2 <= 2, 3 > 4, 1 == 1.0, 1 != 2, "a" < "b", [1, 2] < [1, 3], (1, 2) == (1, 2), 1 < 2 < 3, 3 > 2 > 2)',
  booleanos:
    'print(0 or 5, 3 and 7, 0 and 7, "" or "x", None or 0, not 0, not "a", 1 and 0 or 9, True + True, True * 7)',
  curto_circuito:
    'def boom():\n    print("boom")\n    return 1\nprint(0 and boom(), 1 or boom())\nprint(1 and boom())',
  strings:
    'print("ab" + "cd", "ab" * 3, 3 * "x", len("hello"), "l" in "hello", "hello"[1], "hello"[-1], "a" == "a", "b" > "a")',
  variaveis: 'a = 1\nb = a + 1\na = a * 10\nb += a\nb -= 1\nb *= 2\nprint(a, b)\nc = d = 5\nprint(c, d)',
  condicionais:
    'for x in [-3, 0, 5]:\n    if x < 0:\n        print("neg")\n    elif x == 0:\n        print("zero")\n    else:\n        print("pos")',
  while_dinamico: 'i = 0\ns = 0\nwhile i < 5:\n    s += i\n    i += 1\nprint(i, s)',
  range_variantes:
    'print(len(range(5)), len(range(2, 10, 3)), len(range(10, 0, -4)), 3 in range(5), 5 in range(5), 4 in range(0, 10, 2))\nfor i in range(10, 0, -3):\n    print(i)\nfor i in range(3, 3):\n    print("never")',
  break_continue:
    'for i in range(10):\n    if i % 2 == 0:\n        continue\n    if i > 6:\n        break\n    print(i)\nj = 0\nwhile True:\n    j += 1\n    if j == 4:\n        break\nprint(j)',
  aninhados:
    'for i in range(3):\n    for j in range(3):\n        if j > i:\n            break\n        print(i, j)',
  funcoes:
    'def add(a, b):\n    return a + b\ndef sq(x):\n    return x * x\ndef nothing():\n    pass\nprint(add(2, 3), sq(add(1, 2)), nothing())',
  escopo:
    'x = 10\ndef f():\n    x = 1\n    y = 2\n    return x + y\ndef g():\n    return x\nprint(f(), g(), x)',
  retorno_em_loop:
    'def first_big(xs):\n    for x in xs:\n        if x > 2:\n            return x\n    return None\nprint(first_big([1, 5, 3]), first_big([1, 2]))',
  listas:
    'xs = [1, 2, 3]\nxs.append(4)\nxs[0] = 9\nxs[-1] = 7\nprint(xs, len(xs), xs.pop(), xs.pop(0), xs, 2 in xs, 8 in xs, xs + [1], [0] * 3)\nys = xs\nys.append(5)\nprint(xs)\nxs += [6]\nprint(ys)',
  tuplas:
    'p = (2, 3)\nx, y = p\nprint(p, x, y, (1,), (), p[1], len(p), p + (4,), p == (2, 3), (1, 2) < (1, 3))\na, b = 1, 2\na, b = b, a\nprint(a, b)',
  dicionarios:
    'd = {"a": 1, "b": 2}\nd["c"] = 3\nd["a"] += 10\nprint(d, len(d), d.get("a"), d.get("z"), d.get("z", 0), "b" in d, "z" in d)\nfor k in d:\n    print(k, d[k])',
  chaves_dict:
    'd = {1: "a", "1": "b", (1, 2): "c", None: "n"}\nprint(d[1], d["1"], d[(1, 2)], d[None], len(d))\nd[1.0] = "z"\nd[True] = "t"\nprint(d[1], len(d))',
  conjuntos:
    's = set()\ns.add(1)\ns.add(2)\ns.add(1)\nprint(len(s), 1 in s, 3 in s, 3 not in s)\ns.discard(9)\ns.remove(1)\nprint(s, set([5]), set())',
  posicoes:
    'visited = set()\nfor x in range(2):\n    for y in range(2):\n        visited.add((x, y))\nprint(len(visited), (1, 1) in visited, (2, 0) in visited)',
  float_repr: 'print(0.1 + 0.2, 1.5, 2.0, 1 / 3, 10 / 5, 2.5 * 2, 1e0 if False else 7.25)',
  strings_escape: 'print("a\\tb", "q\\"q", \'it\\\'s\', "x\\\\y")\nprint(["a\'b", "c"], ("e",))',
  contagem:
    'counts = {}\nfor w in ["a", "b", "a", "c", "a"]:\n    counts[w] = counts.get(w, 0) + 1\nprint(counts)',
  fib: 'a, b = 0, 1\nxs = []\nfor i in range(10):\n    xs.append(a)\n    a, b = b, a + b\nprint(xs)',
  primos:
    'def is_prime(n):\n    if n < 2:\n        return False\n    for d in range(2, n):\n        if n % d == 0:\n            return False\n    return True\nps = []\nfor n in range(30):\n    if is_prime(n):\n        ps.append(n)\nprint(ps)',
  tabuleiro:
    'for y in range(3):\n    row = []\n    for x in range(3):\n        if (x + y) % 2 == 0:\n            row.append(1)\n        else:\n            row.append(0)\n    print(row)',
  builtins_07:
    'print(min(3, 1, 2), max([4, 9, 2]), min([(2, 1), (1, 5)]), max((1, 2), (1, 3)), abs(-4), abs(3), sorted([3, 1, 2]), sorted([(2, "b"), (1, "z"), (2, "a")]), sum([1, 2, 3]), sum([1, 2], 10), list((1, 2)), tuple([3, 4]), list(), str(12), str([1, "a"]), str(None))',
  metodos_lista_07:
    'xs = [5, 3, 9]\nxs.insert(1, 7)\nxs.insert(-1, 8)\nxs.insert(99, 1)\nprint(xs)\nxs.extend([4, 4])\nxs.sort()\nprint(xs, xs.index(4), xs.count(4))\nxs.remove(4)\nxs.reverse()\nprint(xs)\nd = {"a": 1, "b": 2}\nprint(d.pop("a"), d.pop("z", 0), d)\nd.clear()\nxs.clear()\nprint(d, xs)',
  fila_pilha_07:
    'q = [(0, 0)]\nseen = set([(0, 0)])\nwhile q:\n    x, y = q.pop(0)\n    for dx, dy in [(1, 0), (0, 1)]:\n        n = (x + dx, y + dy)\n        if n[0] < 3 and n[1] < 3 and n not in seen:\n            seen.add(n)\n            q.append(n)\nprint(len(seen), sorted(seen))\nst = [1, 2, 3]\nprint(st.pop(), st)',
  circular: 'x = 2\nW = 3\nx = (x + 1) % W\nprint(x, (0 - 1) % W)',
};

describe.skipIf(!py)('conformidade com Python real (subconjunto suportado)', () => {
  for (const [name, src] of Object.entries(PROGRAMS)) {
    it(name, () => {
      const real = spawnSync(py!, ['-I', '-c', src], {
        encoding: 'utf8',
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
      expect(real.status, real.stderr).toBe(0);
      const mine = execute(src.replace('1e0 if False else ', ''));
      expect(mine.error, JSON.stringify(mine.error)).toBeUndefined();
      expect(mine.out.join('\n') + '\n').toBe(real.stdout.replace(/\r\n/g, '\n'));
    });
  }
});

const REC: Record<string, string> = {
  fatorial: 'def f(n):\n    if n <= 1:\n        return 1\n    return n * f(n - 1)\nprint(f(1), f(5), f(10))',
  fibonacci:
    'def fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\nprint(fib(10))'.replace(
      '[fib(i) for_ in []] if False else ',
      '',
    ),
  contagem:
    'def countdown(n):\n    if n <= 0:\n        return\n    print(n)\n    countdown(n - 1)\ncountdown(4)\nprint("fim")',
  dfs: 'g = {1: [2, 3], 2: [4], 3: [4], 4: []}\nseen = set()\norder = []\ndef dfs(n):\n    if n in seen:\n        return\n    seen.add(n)\n    order.append(n)\n    for m in g[n]:\n        dfs(m)\ndfs(1)\nprint(order)',
  mutua:
    'def even(n):\n    if n == 0:\n        return True\n    return odd(n - 1)\ndef odd(n):\n    if n == 0:\n        return False\n    return even(n - 1)\nprint(even(10), odd(7), even(3))',
  // recursão profunda que chama um helper (DFS em labirinto): o helper não pode bater no limite de 40 chamadas
  helper_fundo:
    'def inc(n):\n    return n + 1\ndef down(n):\n    if n >= 100:\n        return n\n    return down(inc(n))\nprint(down(0))',
};
describe.skipIf(!py)('recursão conforme Python real', () => {
  for (const [name, src] of Object.entries(REC)) {
    it(name, () => {
      const real = spawnSync(py!, ['-I', '-c', src], {
        encoding: 'utf8',
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
      expect(real.status, real.stderr).toBe(0);
      const mine = execute(src, 200_000, caps({ unlockedSyntax: [...ALL_SYNTAX, 'recursion'] }));
      expect(mine.error, JSON.stringify(mine.error)).toBeUndefined();
      expect(mine.out.join('\n') + '\n').toBe(real.stdout.replace(/\r\n/g, '\n'));
    });
  }
  it('sem o conhecimento, a recursão é recusada; sem caso base, o limite de profundidade pára', () => {
    expect(execute(REC['contagem']!).error?.message).toContain('Recursão');
    const r = execute(
      'def f(n):\n    f(n + 1)\nf(0)',
      200_000,
      caps({ unlockedSyntax: [...ALL_SYNTAX, 'recursion'] }),
    );
    expect(r.error?.message).toContain('Recursão profunda demais');
  });
  it('scripts antigos com variáveis chamadas max/sum/min continuam válidos', () => {
    const r = execute('max = 3\nsum = max + 1\nprint(sum)');
    expect(r.error).toBeUndefined();
    expect(r.out).toEqual(['4']);
  });
});

describe.skipIf(!py)('erros: Python também falha onde o jogo falha', () => {
  const BAD = [
    'print(1 / 0)',
    'print(1 // 0)',
    'print(1 % 0)',
    'xs = [1]\nprint(xs[3])',
    'd = {}\nprint(d["x"])',
    'print(1 + "a")',
    'print(1 < "a")',
    'a, b = (1, 2, 3)',
    'p = (1, 2)\np[0] = 1',
    'd = {[1]: 2}',
    's = set()\ns.remove(1)',
    'print(undefined_name)',
    'for i in range(0, 5, 0):\n    pass',
    'xs = []\nxs.pop()',
    'print(min([]))',
    'print(max())',
    'print(sorted([1, "a"]))',
    'xs = [1]\nxs.remove(5)',
    'xs = [1]\nprint(xs.index(5))',
    'print(abs("a"))',
  ];
  for (const src of BAD) {
    it(JSON.stringify(src), () => {
      expect(
        spawnSync(py!, ['-I', '-c', src], {
          encoding: 'utf8',
          env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        }).status,
      ).not.toBe(0);
      expect(execute(src).error).toBeDefined();
    });
  }
});
