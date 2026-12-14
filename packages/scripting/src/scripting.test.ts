import { describe, expect, it } from 'vitest';
import { compile } from './index';
import { ALL_SYNTAX, caps, execute } from './testkit';

const out = (src: string) => {
  const r = execute(src);
  if (r.error) throw new Error(`${r.error.kind}: ${r.error.message} (linha ${r.error.line})`);
  return r.out;
};
const err = (src: string, c = caps()) => {
  const r = compile(src, c);
  if (!r.ok) return r.diagnostics[0]!;
  return execute(src, 50_000, c).error;
};

describe('compilação e mensagens pedagógicas (preservadas)', () => {
  it('aceita comentários e instruções sequenciais', () => {
    expect(compile('# oi\nattack()\n\ncollect()  # fim\n', caps()).ok).toBe(true);
  });
  it('dois-pontos ausentes', () => {
    expect(err('while True\n    attack()')).toMatchObject({
      kind: 'syntax',
      message: "Na linha 1, falta o caractere ':' ao final da declaração while.",
      line: 1,
    });
    expect(err('if True\n    attack()')?.message).toBe(
      "Na linha 1, falta o caractere ':' ao final da declaração if.",
    );
  });
  it('indentação ausente', () => {
    expect(err('while True:\nattack()')).toMatchObject({
      kind: 'syntax',
      message: 'As instruções que pertencem ao bloco while precisam estar indentadas.',
      line: 2,
    });
  });
  it('indentação inesperada e dedent inconsistente', () => {
    expect(err('attack()\n    attack()')?.kind).toBe('syntax');
    expect(err('while True:\n        attack()\n    collect()')?.kind).toBe('syntax');
  });
  it('função bloqueada', () => {
    expect(err('collect()', caps({ unlockedFunctions: ['attack'] }))).toMatchObject({
      kind: 'locked',
      message: 'A função collect() ainda não foi adquirida. Consulte a Árvore do Conhecimento.',
    });
  });
  it('função inexistente sugere correção', () => {
    const d = err('atack()');
    expect(d?.kind).toBe('unknown-name');
    expect(d?.message).toContain('attack()');
  });
  it('nome sem parênteses', () => {
    expect(err('attack')?.message).toContain('attack()');
  });
  it('construções válidas em Python mas fora do subconjunto', () => {
    for (const src of [
      'import os',
      'class A:\n    pass',
      'x = [i for i in range(3)]',
      'f"a"',
      'x = lambda: 1',
      'try:\n    pass',
      'x = 1 if True else 2',
      'a[1:2]',
    ])
      expect(err(src)?.kind, src).toBe('unsupported');
  });
  it('não expõe funções do navegador nem objetos internos', () => {
    for (const src of [
      'fetch()',
      'eval("1")',
      'window()',
      '__import__("os")',
      'document',
      'constructor()',
      'x = toString()',
    ])
      expect(['unknown-name', 'unsupported', 'syntax'], src).toContain(err(src)?.kind);
  });
  it('limites de tamanho', () => {
    expect(err('attack()\n'.repeat(2000))?.kind).toBe('syntax');
  });
  it('erro tem linha e coluna', () => {
    expect(err('attack()\n  \natack()')).toMatchObject({ line: 3, column: 1 });
  });
});

describe('A — tipos, variáveis, operadores', () => {
  it('literais e atribuição', () => {
    expect(
      out('gold = 10\nname = "Warrior"\nactive = True\nposition = None\nprint(gold, name, active, position)'),
    ).toEqual(['10 Warrior True None']);
  });
  it('reatribuição e +=', () => {
    expect(out('c = 0\nc = c + 1\nc += 1\nc *= 5\nprint(c)')).toEqual(['10']);
  });
  it('precedência e associatividade', () => {
    expect(
      out(
        'print(2 + 3 * 4)\nprint((2 + 3) * 4)\nprint(2 ** 3 ** 2)\nprint(10 - 4 - 3)\nprint(-2 ** 2)\nprint(2 ** -1)\nprint(100 // 7 // 2)',
      ),
    ).toEqual(['14', '20', '512', '3', '-4', '0.5', '7']);
  });
  it('divisão, divisão inteira e módulo seguem Python em negativos', () => {
    expect(out('print(7 / 2, 7 // 2, -7 // 2, 7 // -2, -7 % 3, 7 % -3, 6 / 3)')).toEqual([
      '3.5 3 -4 -4 2 -2 2.0',
    ]);
  });
  it('unários', () => {
    expect(out('x = 5\nprint(-x, +x, not x, - -x)')).toEqual(['-5 5 False 5']);
  });
  it('floats e mistura int/float', () => {
    expect(out('print(1.5 + 1, 2 * 0.5, 0.1 + 0.2, 3.0)')).toEqual(['2.5 1.0 0.30000000000000004 3.0']);
  });
  it('True/False participam da aritmética como em Python', () => {
    expect(out('print(True + True, True * 5)')).toEqual(['2 5']);
  });
  it('strings: concatenação, repetição, comparação, índice', () => {
    expect(out('s = "ab" + "cd"\nprint(s, s * 2, "a" < "b", s[0], s[-1], "bc" in s)')).toEqual([
      'abcd abcdabcd True a d True',
    ]);
  });
  it('comparações, inclusive encadeadas', () => {
    expect(out('x = 5\nprint(x == 5, x != 5, x < 6, x > 5, x <= 5, x >= 6, 1 < x < 10, 1 < x < 3)')).toEqual([
      'True False True False True False True False',
    ]);
    expect(out('print(1 == 1.0, True == 1, "a" == "a", None == None, [1] == [1], (1,) == [1])')).toEqual([
      'True True True True True False',
    ]);
  });
  it('and/or retornam operandos, não booleanos, e fazem curto-circuito', () => {
    expect(out('print(0 or 5, 3 and 7, 0 and 7, "" or "x", None or 0, 2 or 1 / 0, 0 and 1 / 0)')).toEqual([
      '5 7 0 x 0 2 0',
    ]);
    expect(out('print(not 0, not [], not [0], not "a")')).toEqual(['True True False False']);
  });
  it('truthiness', () => {
    const src = [
      'xs = [0, 0.0, "", None, [], (), {}, set(), 1, "a", [0]]',
      'for v in xs:',
      '    if v:',
      '        print("T")',
      '    else:',
      '        print("F")',
    ].join('\n');
    expect(out(src)).toEqual(['F', 'F', 'F', 'F', 'F', 'F', 'F', 'F', 'T', 'T', 'T']);
  });
  it('erros: nome inexistente, divisão por zero, tipos', () => {
    expect(err('print(y)\ny = 1')).toMatchObject({ kind: 'runtime' });
    expect(err('print(zzz)')?.kind).toBe('unknown-name');
    expect(err('print(1 / 0)')?.message).toBe('Divisão por zero.');
    expect(err('print(1 // 0)')?.message).toContain('zero');
    expect(err('print(1 % 0)')?.message).toContain('zero');
    expect(err('print(1 + "a")')?.message).toContain('int e str');
    expect(err('print(1 < "a")')?.message).toContain('comparar');
    expect(err('print(-"a")')?.message).toContain('não funciona');
  });
  it('limites numéricos e de potência', () => {
    expect(err('print(2 ** 100)')?.message).toContain('limite');
    expect(err('print(9007199254740991 + 1)')?.message).toContain('limite');
    expect(err('print(2 ** 100000)')?.message).toContain('grande demais');
    expect(err('print(10 ** 400 // 3)')).toBeDefined();
    expect(err('print(0 ** -1)')?.message).toContain('Zero');
    expect(err('print("a" * 100000)')?.message).toContain('grande');
  });
  it('identificadores válidos e palavras reservadas', () => {
    expect(out('_a1 = 1\nnão_ascii = 2\nprint(_a1 + não_ascii)')).toEqual(['3']);
    for (const src of ['if = 1', 'class = 1', 'None = 1', 'True = 3', 'while = 2'])
      expect(['syntax', 'unsupported'], src).toContain(err(src)?.kind);
  });
  it('não deixa sobrescrever funções e constantes do jogo', () => {
    for (const src of [
      'attack = 1',
      'print = 2',
      'North = 1',
      'def attack():\n    pass',
      'def f(len):\n    pass',
      'for set in [1]:\n    pass',
    ])
      expect(err(src)?.message, src).toContain('reservado');
  });
  it('limite de variáveis', () => {
    const src = Array.from({ length: 201 }, (_, i) => `v${i} = ${i}`).join('\n');
    expect(err(src)?.message).toContain('Variáveis demais');
  });
});

describe('A — condicionais', () => {
  it('if/elif/else', () => {
    const f = (x: number) =>
      out(`x = ${x}\nif x < 0:\n    print("neg")\nelif x == 0:\n    print("zero")\nelse:\n    print("pos")`);
    expect([f(-1), f(0), f(5)]).toEqual([['neg'], ['zero'], ['pos']]);
  });
  it('aninhados e inline', () => {
    expect(
      out(
        'x = 5\nif x > 1:\n    if x > 4:\n        print("a")\n    else:\n        print("b")\nelse:\n    print("c")\nif x: print("inline")',
      ),
    ).toEqual(['a', 'inline']);
  });
  it('else sem if é erro', () => {
    expect(err('else:\n    pass')?.message).toContain("'if'");
  });
  it('ramo não executado também é validado', () => {
    expect(err('if False:\n    collect()', caps({ unlockedFunctions: ['attack'] }))?.kind).toBe('locked');
  });
  it('contagem de ticks: condição custa 1 + operadores', () => {
    const r = execute('if 1 < 2:\n    pass');
    expect(r.ticks).toBe(1 + 1 + 1); // comparação (1) + condição (1) + pass (1)
  });
});

describe('C — loops', () => {
  it('while com condição dinâmica reavalia', () => {
    expect(out('c = 0\nwhile c < 3:\n    print(c)\n    c += 1')).toEqual(['0', '1', '2']);
  });
  it('while aninhado e condição falsa', () => {
    expect(
      out(
        'while False:\n    print("x")\ni = 0\nwhile i < 2:\n    j = 0\n    while j < 2:\n        print(i, j)\n        j += 1\n    i += 1',
      ),
    ).toEqual(['0 0', '0 1', '1 0', '1 1']);
  });
  it('range: positivo, início/fim, negativo', () => {
    expect(out('for i in range(3):\n    print(i)')).toEqual(['0', '1', '2']);
    expect(out('for i in range(2, 5):\n    print(i)')).toEqual(['2', '3', '4']);
    expect(out('for i in range(10, 0, -3):\n    print(i)')).toEqual(['10', '7', '4', '1']);
    expect(out('for i in range(5, 5):\n    print(i)\nprint("fim")')).toEqual(['fim']);
    expect(out('for i in range(0, 10, 4):\n    print(i)')).toEqual(['0', '4', '8']);
  });
  it('range com passo zero é erro; range não materializa intervalos gigantes', () => {
    expect(err('for i in range(0, 5, 0):\n    pass')?.message).toContain('zero');
    const r = execute('for i in range(10 ** 12):\n    break', 1000);
    expect(r.error).toBeUndefined();
    expect(execute('print(len(range(10 ** 12)))').out).toEqual(['1000000000000']);
  });
  it('loops aninhados', () => {
    expect(out('for i in range(2):\n    for j in range(2):\n        print(i, j)')).toEqual([
      '0 0',
      '0 1',
      '1 0',
      '1 1',
    ]);
  });
  it('break e continue', () => {
    expect(
      out(
        'for i in range(10):\n    if i % 2 == 0:\n        continue\n    if i > 6:\n        break\n    print(i)',
      ),
    ).toEqual(['1', '3', '5']);
    expect(out('i = 0\nwhile True:\n    i += 1\n    if i == 3:\n        break\nprint(i)')).toEqual(['3']);
  });
  it('break/continue só valem em loops', () => {
    expect(err('break')?.message).toContain('dentro de um while ou for');
    expect(err('continue')?.message).toContain('dentro de um while ou for');
    expect(err('def f():\n    break')?.kind).toBe('syntax');
  });
  it('for sobre coleções', () => {
    expect(out('for c in "ab":\n    print(c)\nfor x, y in [(1, 2), (3, 4)]:\n    print(x + y)')).toEqual([
      'a',
      'b',
      '3',
      '7',
    ]);
  });
  it('cada iteração custa ticks: loop sem ações progride', () => {
    const r = execute('while True:\n    pass', 1000);
    expect(r.ticks).toBeGreaterThanOrEqual(1000);
    expect(r.error).toBeUndefined();
  });
  it('while True: attack() collect() mantém custo 151 por volta (compatível com a v1)', () => {
    const r = execute('while True:\n    attack()\n    collect()', 3 * 3 + 1);
    expect(r.ticks).toBe(1 + 100 + 50 + 1 + 100 + 50 + 1 + 100 + 50 + 1);
  });
});

describe('D — funções', () => {
  it('declaração, chamada, parâmetros e retorno', () => {
    expect(out('def add(a, b):\n    return a + b\nprint(add(2, 3))')).toEqual(['5']);
    expect(out('def f():\n    pass\nprint(f())')).toEqual(['None']);
    expect(out('def is_even(n):\n    return n % 2 == 0\nprint(is_even(4), is_even(3))')).toEqual([
      'True False',
    ]);
  });
  it('escopo local não vaza e global é legível', () => {
    expect(out('x = 1\ndef f():\n    x = 99\n    y = 5\n    return x\nprint(f(), x)')).toEqual(['99 1']);
    expect(err('def f():\n    y = 5\nf()\nprint(y)')?.kind).toBe('runtime');
    expect(out('g = 7\ndef f():\n    return g + 1\nprint(f())')).toEqual(['8']);
  });
  it('return em meio a loops', () => {
    expect(
      out(
        'def first_big(xs):\n    for x in xs:\n        if x > 2:\n            return x\n    return None\nprint(first_big([1, 5, 3]), first_big([1]))',
      ),
    ).toEqual(['5 None']);
  });
  it('múltiplas funções e composição', () => {
    expect(out('def a(x):\n    return x + 1\ndef b(x):\n    return a(x) * 2\nprint(b(3))')).toEqual(['8']);
  });
  it('funções chamam ações do jogo e geram ticks', () => {
    const r = execute('def farm():\n    attack()\n    collect()\nfarm()');
    expect(r.calls).toEqual(['attack', 'collect']);
    expect(r.runner?.stats.userCalls).toBe(1);
  });
  it('erros: argumentos, return fora de função, recursão, aninhamento', () => {
    expect(err('def f(a):\n    pass\nf()')?.message).toContain('espera 1 argumento');
    expect(err('def f(a):\n    pass\nf(1, 2)')?.message).toContain('espera 1');
    expect(err('return 1')?.message).toContain('dentro de uma função');
    expect(err('def f():\n    f()\nf()')?.message).toContain('recursão');
    expect(err('def a():\n    b()\ndef b():\n    a()\na()')?.message).toContain('recursão');
    expect(err('def f():\n    def g():\n        pass')?.kind).toBe('unsupported');
    expect(err('def f(a, a):\n    pass')?.message).toContain('mesmo nome');
    expect(err('def f(a=1):\n    pass')?.kind).toBe('unsupported');
  });
  it('pilha e variáveis locais aparecem na inspeção', () => {
    const r = execute('def f(n):\n    m = n + 1\n    while True:\n        pass\nf(4)', 40);
    const scopes = r.runner!.inspect();
    expect(scopes.map((s) => s.name)).toEqual(['GLOBAL', 'LOCAL: f']);
    expect(scopes[1]!.vars).toEqual([
      ['n', '4'],
      ['m', '5'],
    ]);
  });
  it('limite de profundidade de chamadas', () => {
    const fns = Array.from(
      { length: 45 },
      (_, i) => `def f${i}():\n    ${i < 44 ? `f${i + 1}()` : 'pass'}`,
    ).join('\n');
    expect(err(`${fns}\nf0()`)?.message).toContain('aninhadas demais');
  });
});

describe('E — coleções', () => {
  it('listas: índice, negativo, atribuição, append, pop, len, in, iteração', () => {
    expect(
      out(
        'xs = [1, 2, 3]\nxs.append(4)\nxs[0] = 9\nprint(xs, xs[-1], len(xs), xs.pop(), xs.pop(0), xs, 2 in xs, 7 in xs)',
      ),
    ).toEqual(['[2, 3] 4 4 4 9 [2, 3] True False']);
    expect(out('s = 0\nfor x in [1, 2, 3]:\n    s += x\nprint(s)')).toEqual(['6']);
    expect(out('a = [1]\nb = a\nb.append(2)\nprint(a)\na += [3]\nprint(b, [1] + [2], [0] * 3)')).toEqual([
      '[1, 2]',
      '[1, 2, 3] [1, 2] [0, 0, 0]',
    ]);
  });
  it('listas: erros', () => {
    expect(err('xs = [1]\nprint(xs[5])')?.message).toContain('fora');
    expect(err('xs = []\nxs.pop()')?.message).toContain('vazia');
    expect(err('xs = [1]\nxs["a"]')?.message).toContain('inteiro');
    expect(err('xs = [1]\nxs[3] = 1')?.message).toContain('fora');
  });
  it('tuplas: criação, imutabilidade, desempacotamento, chave', () => {
    expect(out('p = (2, 3)\nx, y = p\nprint(p, x, y, (1,), (), p[1], len(p), p + (4,))')).toEqual([
      '(2, 3) 2 3 (1,) () 3 2 (2, 3, 4)',
    ]);
    expect(err('p = (1, 2)\np[0] = 5')?.message).toContain('imutáveis');
    expect(err('a, b = (1, 2, 3)')?.message).toContain('Esperava 2');
    expect(err('a, b = 5')?.message).toContain('desempacotar');
    expect(out('a, b = b_ = 1, 2\nprint(a, b)')).toEqual(['1 2']);
    expect(out('d = {(1, 2): "p"}\nprint(d[(1, 2)])')).toEqual(['p']);
  });
  it('dicionários: criação, leitura, escrita, get, keys, values, items, len, in, iteração', () => {
    expect(
      out(
        'r = {"gold": 10, "gel": 20}\nr["gold"] = 11\nr["x"] = 1\nprint(r["gold"], r.get("gel"), r.get("no"), r.get("no", 0), len(r), "gel" in r, "no" in r)\nprint(r.keys(), r.values(), r.items())\nfor k in r:\n    print(k)',
      ),
    ).toEqual([
      '11 20 None 0 3 True False',
      "['gold', 'gel', 'x'] [11, 20, 1] [('gold', 11), ('gel', 20), ('x', 1)]",
      'gold',
      'gel',
      'x',
    ]);
  });
  it('dicionários: chaves de vários tipos e erros', () => {
    expect(
      out('d = {1: "a", "1": "b", (1, 2): "c", None: "n", True: "t"}\nprint(len(d), d[1], d["1"], d[None])'),
    ).toEqual(['4 t b n']);
    expect(err('d = {}\nprint(d["x"])')?.message).toContain('não existe');
    expect(err('d = {[1]: 2}')?.message).toContain('imutável');
    expect(err('d = {}\nd[[1]] = 2')?.message).toContain('imutável');
  });
  it('conjuntos: add, remove, discard, in, len, iteração em ordem de inserção', () => {
    expect(
      out(
        'v = set()\nv.add((0, 0))\nv.add((1, 0))\nv.add((0, 0))\nprint(len(v), (1, 0) in v, (2, 2) in v, (2, 2) not in v)\nv.discard((9, 9))\nv.remove((1, 0))\nprint(v)\nfor p in {3, 1, 2}:\n    print(p)',
      ),
    ).toEqual(['2 True False True', '{(0, 0)}', '3', '1', '2']);
    expect(err('v = set()\nv.remove(1)')?.message).toContain('discard');
    expect(err('v = set()\nv.add([1])')?.message).toContain('imutável');
    expect(out('print(set([1, 1, 2]), set())')).toEqual(['{1, 2} set()']);
  });
  it('métodos desconhecidos e tipos errados', () => {
    expect(err('x = 1\nx.append(2)')?.message).toContain('não tem o método');
    expect(err('xs = [1]\nxs.shuffle()')?.kind).toBe('unknown-name');
    expect(err('len(5)')?.message).toContain('não funciona');
    expect(err('for x in 5:\n    pass')?.message).toContain('não pode ser percorrido');
  });
  it('limites de memória: coleções e strings', () => {
    expect(err('xs = []\nwhile True:\n    xs.append(1)')?.message).toContain('grande demais');
    expect(err('xs = [0] * 100000')?.message).toContain('grande demais');
    expect(err('s = "ab"\nwhile True:\n    s = s + s')?.message).toContain('grande demais');
    expect(err('v = set()\ni = 0\nwhile True:\n    v.add(i)\n    i += 1')?.message).toContain(
      'grande demais',
    );
  });
  it('posições guardadas são detectadas', () => {
    const r = execute('seen = set()\nseen.add((0, 0))\nseen.add((1, 1))\nxs = [(2, 2), (0, 0)]');
    expect([...r.runner!.storedPositions()].sort()).toEqual(['(0, 0)', '(1, 1)', '(2, 2)']);
  });
});

describe('Segurança', () => {
  it('chaves especiais de objetos JS são só nomes comuns', () => {
    expect(out('__proto__ = 1\nconstructor = 2\nprint(__proto__ + constructor)')).toEqual(['3']);
    expect(
      out(
        'd = {"__proto__": 1, "constructor": 2, "toString": 3}\nprint(d["__proto__"], d["constructor"], d["toString"], len(d))',
      ),
    ).toEqual(['1 2 3 3']);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
  it('métodos só existem se implementados', () => {
    for (const src of [
      'xs = [1]\nxs.constructor()',
      'xs = [1]\nxs.__class__',
      'x = "a".upper()',
      'print.call()',
      'xs = [1]\nxs.length',
    ])
      expect(err(src), src).toBeDefined();
  });
  it('atributo só em namespaces conhecidos', () => {
    expect(err('x = Resource.Hack')?.kind).toBe('unknown-name');
    expect(err('x = North.name')?.kind).toBe('unsupported');
    expect(out('print(Resource.Gelatin)')).toEqual(['Resource.Gelatin']);
  });
  it('desbloqueios valem em qualquer nível: funções, loops, condições, ramos mortos, coleções, métodos', () => {
    const only = (syntax: string[]) => caps({ unlockedSyntax: syntax });
    const cases: [string, string[], string][] = [
      ['def f():\n    if True:\n        pass', ['def'], 'if'],
      ['while True:\n    for i in range(2):\n        pass', ['while'], 'for'],
      ['if False:\n    x = [1]', ['if', 'variables'], 'list'],
      ['x = 1\nx.add(1)', ['variables'], 'set'],
      ['def f():\n    return 1 + 2', ['def', 'return'], 'math'],
      ['if 1 == 1:\n    pass', ['if'], 'compare'],
      ['x = 1 and 2', ['variables'], 'bool'],
      ['x, y = 1, 2', ['variables'], 'tuple'],
      ['x = {1: 2}', ['variables'], 'dict'],
    ];
    for (const [src, syntax, missing] of cases) {
      const d = compile(src, only(syntax));
      expect(d.ok, src).toBe(false);
      if (!d.ok)
        expect(
          d.diagnostics.some((x) => x.kind === 'locked' && x.message.toLowerCase().includes('ainda não')),
          `${src} / ${missing}`,
        ).toBe(true);
    }
    expect(
      compile('def f():\n    attack()', caps({ unlockedFunctions: [], unlockedSyntax: ['def'] })).ok,
    ).toBe(false);
  });
  it('funções do jogador não contornam funções bloqueadas', () => {
    expect(err('def sneaky():\n    collect()\nsneaky()', caps({ unlockedFunctions: ['attack'] }))?.kind).toBe(
      'locked',
    );
  });
  it('constantes bloqueadas', () => {
    expect(err('move(North)', caps({ unlockedFunctions: ['move'] }))?.kind).toBe('locked');
  });
  it('limites de entrada: expressão e blocos profundos', () => {
    expect(err('x = ' + '('.repeat(200) + '1' + ')'.repeat(200))?.kind).toBe('syntax');
    const deep =
      Array.from({ length: 30 }, (_, i) => ' '.repeat(i * 4) + 'while True:').join('\n') +
      '\n' +
      ' '.repeat(120) +
      'pass';
    expect(err(deep)?.kind).toBe('syntax');
  });
  it('print limita tamanho da linha', () => {
    expect(out('print("a" * 1000)')[0]!.length).toBeLessThanOrEqual(200);
  });
  it('todas as features existem no conjunto padrão', () => {
    expect(ALL_SYNTAX.length).toBe(16);
  });
});
