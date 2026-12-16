import { describe, expect, it } from 'vitest';
import type { ExecutionMeter, ValidationContext } from '../runtime';
import { ObservationError } from '../runtime';
import { registeredRuntimes, runtimeFor } from '../runtimeRegistry';
import { OPEN_CONTEXT, runC } from './harness';
import { appendCMain, C_STARTER, cRuntime, cSource, insertCMembers } from './runtime';
import type { CExecution, CHost } from './vm';

const H = '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n';
const prep = (code: string, context: ValidationContext = OPEN_CONTEXT) => {
  const r = cRuntime.prepare({ language: 'c', code }, context);
  return r.ok ? null : r.diagnostics[0]!;
};
function exec(
  code: string,
  host: Partial<CHost> = {},
  meter?: ExecutionMeter,
): { run: CExecution; lines: string[] } {
  const prepared = cRuntime.prepare({ language: 'c', code }, OPEN_CONTEXT);
  if (!prepared.ok) throw new Error(prepared.diagnostics[0]!.message);
  const lines: string[] = [];
  const run = cRuntime.createExecution(
    prepared.program,
    {
      costs: {
        condition: 1,
        iteration: 1,
        assign: 1,
        op: 1,
        call: 1,
        return: 1,
        statement: 1,
        collectionOp: 1,
        print: 1,
      },
      recursion: () => true,
      isCallable: () => true,
      constant: () => undefined,
      attr: () => undefined,
      call: () => ({ value: null, ticks: 1 }),
      print: (t) => lines.push(t),
      ...host,
    },
    meter,
  );
  return { run, lines };
}

describe('registro do runtime C', () => {
  it('está disponível no registro com versão e modelo de custo próprios', () => {
    const r = runtimeFor('c');
    expect(registeredRuntimes).toContain('c');
    expect(r.language).toBe('c');
    expect(r.semanticVersion).toBe('c-1');
    expect(r.costModel).toBe('c-ast-1');
    expect(r.capabilities).toEqual(runtimeFor('go').capabilities);
  });
  it('o programa inicial compila', () => {
    expect(
      prep(C_STARTER, { ...OPEN_CONTEXT, knownFunctions: ['attack'], unlockedFunctions: ['attack'] }),
    ).toBeNull();
  });
});

describe('desbloqueios pela árvore de conhecimento', () => {
  const only = (...syntax: string[]): ValidationContext => ({ ...OPEN_CONTEXT, unlockedSyntax: syntax });
  it.each([
    ['int main(void) { int x = 1; }', 'variables'],
    ['int main(void) { int x = 1; x = x + 2; }', 'math'],
    ['int main(void) { int x = 1; if (x) { } }', 'if'],
    ['int main(void) { int x = 1; while (x < 3) x++; }', 'while'],
    ['int main(void) { for (int i = 0; i < 2; i++) { } }', 'for'],
    ['int f(int a) { return a; }\nint main(void) { return f(1); }', 'def'],
    ['int main(void) { int a[2] = {0}; }', 'list'],
    ['struct P { int x; };\nint main(void) { struct P p = {1}; }', 'tuple'],
    ['#include <assert.h>\nint main(void) { assert(1); }', 'exceptions'],
  ])('%s exige %s', (code, feature) => {
    const all = [...cRuntime.capabilities];
    expect(prep(code, only(...all.filter((f) => f !== feature)))?.kind).toBe('locked');
    expect(prep(code, only(...all))).toBeNull();
  });
  it('o cabeçalho de contagem do for só exige for, como o range() do Python', () => {
    expect(prep('int main(void) { for (int i = 0; i < 3; i++) { } }', only('for'))).toBeNull();
    expect(prep('int main(void) { for (int i = 0; i < 3; i += 1) { } }', only('for'))).toBeNull();
    expect(prep('int main(void) { for (int i = 0; i < 3; i++) { int x = i; } }', only('for'))?.kind).toBe(
      'locked',
    );
  });
  it('printf exige a função print desbloqueada', () => {
    const ctx = { ...OPEN_CONTEXT, unlockedFunctions: [] };
    expect(prep(`${H}int main(void) { printf("x\\n"); }`, ctx)?.kind).toBe('locked');
  });
  it('a primeira lição (só ações) não exige nada além do jogo', () => {
    const ctx: ValidationContext = {
      ...OPEN_CONTEXT,
      knownFunctions: ['attack'],
      unlockedFunctions: ['attack'],
      unlockedSyntax: [],
    };
    expect(prep('int main(void) {\n    attack();\n    attack();\n    return 0;\n}\n', ctx)).toBeNull();
  });
});

describe('diagnósticos de compilação', () => {
  it.each([
    ['int main(void) { int x = ; }', 'syntax', 1],
    ['int main(void) { y = 1; }', 'unknown-name', 1],
    ['int main(void) {\n  printf("x");\n}', 'syntax', 2],
    [`${H}int main(void) { printf("%d\\n", "texto"); }`, 'syntax', 4],
    ['int main(void) { int *p = 5; }', 'syntax', 1],
    ['int main(void) { struct Q q; }', 'syntax', 1],
    ['int f(void);\nint main(void) { return f(); }', 'syntax', 2],
    ['int main(void) { break; }', 'syntax', 1],
    ['void main(void) { }', 'syntax', 1],
    ['int main(void) { int a[2] = {1, 2, 3}; }', 'syntax', 1],
    ['int main(void) { const int k = 1; k = 2; }', 'syntax', 1],
  ])('%s → %s', (code, kind, line) => {
    const d = prep(code)!;
    expect(d.kind, d.message).toBe(kind);
    expect(d.line).toBe(line);
    expect(d.message).toMatch(/[a-zà-ú]/);
  });
  it('fonte acima de 20.000 caracteres é recusada', () => {
    expect(prep(`int main(void) { }\n/*${'x'.repeat(20_001)}*/`)?.message).toMatch(/20\.?000/);
  });
});

describe('execução', () => {
  it('é determinística: mesma saída, mesmos ticks e mesmos endereços', () => {
    const code = `${H}int main(void) { int *a = malloc(8); int b; printf("%p %p\\n", (void *)a, (void *)&b); for (int i = 0; i < 50; i++) printf("%d", i % 7); free(a); }`;
    const a = runC(code),
      b = runC(code);
    expect(a.error).toBeNull();
    expect([a.out, a.ticks]).toEqual([b.out, b.ticks]);
    expect(a.out).toMatch(/^0x[0-9a-f]+ 0x[0-9a-f]+\n/);
  });
  it('cada 4 unidades viram 1 tick e o meter conta instruções', () => {
    const meter: ExecutionMeter = { instructions: 0, computeTicks: 0, gameplayTicks: 0, apiCalls: 0 };
    const { run } = exec('int main(void) { int s = 0; for (int i = 0; i < 100; i++) s += i; }', {}, meter);
    let ticks = 0;
    for (let s = run.next(); !s.done; s = run.next()) ticks += s.value.ticks;
    expect(ticks).toBeGreaterThan(100);
    expect(meter.computeTicks).toBe(ticks);
    expect(meter.instructions).toBeGreaterThanOrEqual(ticks - 1);
  });
  it('ações do jogo custam o tick devolvido pelo host', () => {
    const meter: ExecutionMeter = { instructions: 0, computeTicks: 0, gameplayTicks: 0, apiCalls: 0 };
    const ctx: ValidationContext = {
      ...OPEN_CONTEXT,
      knownFunctions: ['attack'],
      unlockedFunctions: ['attack'],
    };
    const prepared = cRuntime.prepare({ language: 'c', code: 'int main(void) { attack(); attack(); }' }, ctx);
    if (!prepared.ok) throw new Error('prep');
    const run = cRuntime.createExecution(
      prepared.program,
      {
        costs: {
          condition: 1,
          iteration: 1,
          assign: 1,
          op: 1,
          call: 1,
          return: 1,
          statement: 1,
          collectionOp: 1,
          print: 1,
        },
        isCallable: () => true,
        constant: () => undefined,
        attr: () => undefined,
        call: () => ({ value: null, ticks: 3 }),
        print: () => {},
      },
      meter,
    );
    while (!run.next().done);
    expect(meter.apiCalls).toBe(2);
    expect(meter.gameplayTicks).toBe(6);
  });
  it('laço infinito sem ação progride em ticks e pode ser cancelado', () => {
    const { run } = exec('int main(void) { for (;;) { } }');
    for (let i = 0; i < 1000; i++) expect(run.next().done).toBe(false);
    run.cancel();
    expect(run.next().done).toBe(true);
  });
  it('recusa do host vira erro de ação, não erro capturável', () => {
    const ctx: ValidationContext = {
      ...OPEN_CONTEXT,
      knownFunctions: ['attack'],
      unlockedFunctions: ['attack'],
    };
    const r = runC('int main(void) { attack(); }', ctx, 1000, { isCallable: () => false });
    expect(r.error?.kind).toBe('action');
  });
  it('recursão bloqueada pelo host', () => {
    const r = runC(
      'int f(int n) { return n ? f(n - 1) : 0; }\nint main(void) { return f(3); }',
      OPEN_CONTEXT,
      1000,
      { recursion: () => false },
    );
    expect(r.error?.message).toMatch(/recursão/);
  });
  it('profundidade, heap e alocações têm limites', () => {
    expect(
      runC('int f(int n) { return f(n + 1) + 1; }\nint main(void) { return f(0); }').error?.message,
    ).toMatch(/profundidade/);
    expect(runC(`${H}int main(void) { malloc(2000000); }`).error?.message).toMatch(/limite/);
    expect(runC(`${H}int main(void) { for (int i = 0; i < 20000; i++) malloc(1); }`).error?.message).toMatch(
      /Alocações/,
    );
    expect(runC('int main(void) { char big[300000]; big[0] = 1; }').error?.message).toMatch(
      /pilha|grande|limite/i,
    );
  });
  it('free devolve o orçamento e estatísticas contam vazamentos', () => {
    const r = runC(
      `${H}int main(void) { for (int i = 0; i < 20000; i++) free(malloc(64)); char *keep = malloc(10); keep[0] = 0; }`,
    );
    expect(r.error).toBeNull();
    expect(r.execution!.stats.leaks).toBe(1);
    expect(r.execution!.stats.allocations).toBe(20001);
  });
  it('saída sem \\n é entregue no fim e antes de um erro', () => {
    expect(runC(`${H}int main(void) { printf("a"); printf("b"); }`).out).toBe('ab');
    const r = runC(`${H}int main(void) { printf("antes"); int *p = NULL; *p = 1; }`);
    expect(r.out).toBe('antes');
    expect(r.error?.kind).toBe('runtime');
  });
  it('erros de execução trazem linha, coluna e pilha', () => {
    const r = runC(
      `${H}int div(int a, int b) {\n    return a / b;\n}\nint main(void) {\n    return div(1, 0);\n}`,
    );
    expect(r.error).toMatchObject({ kind: 'runtime', line: 5 });
    expect(r.error!.column).toBeGreaterThan(0);
    expect(r.execution!.errorStack().map((f) => f.fn)).toEqual(['main', 'div']);
  });
});

describe('depuração', () => {
  it('a sonda para antes do comando sem custo', () => {
    const { run, lines } = exec(`${H}int main(void) {\n    printf("a\\n");\n    printf("b\\n");\n}`);
    const seen: number[] = [];
    run.setProbe({ before: (line) => (seen.push(line), line === 6) });
    let step = run.next();
    while (!step.done && !step.value.pause) step = run.next();
    expect(step.done).toBe(false);
    if (!step.done) {
      expect(step.value).toMatchObject({ line: 6, ticks: 0, pause: true });
    }
    expect(lines).toEqual(['a']);
    run.setProbe(null);
    while (!run.next().done);
    expect(lines).toEqual(['a', 'b']);
    expect(seen).toContain(5);
  });
  it('inspeciona variáveis locais e expressões vigiadas', () => {
    const { run } = exec(
      'int main(void) {\n    int hp = 30;\n    double rate = 0.5;\n    char tag = 65;\n    int arr[2] = {7, 8};\n    hp = hp + 1;\n}',
    );
    run.setProbe({ before: (line) => line === 6 });
    let step = run.next();
    while (!step.done && !step.value.pause) step = run.next();
    const names = run.inspect().flatMap((s) => s.vars.map(([name]) => name));
    expect(names).toEqual(expect.arrayContaining(['hp', 'rate', 'tag', 'arr']));
    const observer = cRuntime.observe(run, { attr: () => undefined });
    expect(observer.evaluate(cRuntime.parseWatch('hp * 2 + 1'))).toEqual({ type: 'int', text: '61' });
    expect(observer.condition(cRuntime.parseWatch('hp > 10 && rate < 1'), 1000)).toBe(true);
    expect(() => cRuntime.parseWatch('f(1)')).toThrow(ObservationError);
    expect(() => cRuntime.parseWatch('hp = 2')).toThrow(ObservationError);
    expect(() => observer.evaluate(cRuntime.parseWatch('missing + 1'))).toThrow(ObservationError);
  });
  it('a pilha lista funções do jogador', () => {
    const { run } = exec('int g(int x) {\n    return x + 1;\n}\nint main(void) {\n    return g(1);\n}');
    run.setProbe({ before: (line) => line === 2 });
    let step = run.next();
    while (!step.done && !step.value.pause) step = run.next();
    expect(run.stack().map((f) => f.fn)).toEqual(['main', 'g']);
    expect(run.depth()).toBe(2);
  });
});

describe('ferramentas de texto', () => {
  const program = '#include <stdio.h>\n\nint main(void) {\n    attack();\n}\n';
  it('cSource monta o programa e inclui cabeçalhos usados', () => {
    const src = cSource('    printf("%d\\n", strlen("ab") > 0);', 'int twice(int x) { return 2 * x; }');
    expect(src).toContain('#include <stdio.h>');
    expect(src).toContain('#include <string.h>');
    expect(src).toContain('int twice(int x)');
    expect(prep(src)).toBeNull();
    expect(runC(src).out).toBe('1');
  });
  it('appendCMain acrescenta ao fim de main', () => {
    const out = appendCMain(program, '    move(NORTH);');
    expect(out).toMatch(/attack\(\);\n\n {4}move\(NORTH\);\n\n?}/);
  });
  it('insertCMembers põe declarações depois dos #include e acrescenta cabeçalhos', () => {
    const out = insertCMembers(program, 'int pick(void) { return abs(-2); }');
    expect(out.indexOf('#include <stdlib.h>')).toBeGreaterThan(-1);
    expect(out.indexOf('int pick')).toBeGreaterThan(out.indexOf('#include <stdio.h>'));
    expect(out.indexOf('int pick')).toBeLessThan(out.indexOf('int main'));
  });
  it('descobre testes void test_*(void) e gera a fonte de cada um', () => {
    const src = `${H}void test_soma(void) { printf("ok\\n"); }\nvoid test_bad(int x) { }\nint helper(void) { return 1; }\nint main(void) { return 0; }\n`;
    expect(cRuntime.discoverTests(src).names).toEqual(['test_soma']);
    expect(runC(cRuntime.testSource(src, 'test_soma')).out).toBe('ok');
    expect(() => cRuntime.testSource(src, 'test_bad')).toThrow();
  });
  it('callSource chama a função do contrato com arrays, textos e números', () => {
    const src =
      `${H}int total(const int *xs, int n) { int s = 0; for (int i = 0; i < n; i++) s += xs[i]; return s; }\n` +
      `double half(double x) { return x / 2; }\nint size(const char *s) { return (int)strlen(s); }\nint main(void) { return 0; }\n`;
    const run = (args: Parameters<typeof cRuntime.callSource>[1], fn: string) => {
      const code = cRuntime.callSource(src, args, 'result', fn);
      const r = runC(code);
      expect(r.error, code).toBeNull();
      return r.execution!.result('result');
    };
    expect(run([[1, 2, 3, 4]], 'total')).toBe(10);
    expect(run([5], 'half')).toEqual({ kind: 'float', value: 2.5 });
    expect(run(['guarda'], 'size')).toBe(6);
  });
  it('callSource passa listas de textos e listas aninhadas (IntGrid, IntGrid3)', () => {
    const src =
      `${H}int letters(const char **xs, int n) { int s = 0; for (int i = 0; i < n; i++) s += (int)strlen(xs[i]); return s; }\n` +
      `int edges(IntGrid g, int from) { return g.len * 100 + g.items[from].len; }\n` +
      `int cost(IntGrid3 g, int at) { return g.items[at].len ? g.items[at].items[0].items[1] : -1; }\n` +
      `int main(void) { return 0; }\n`;
    const run = (args: Parameters<typeof cRuntime.callSource>[1], fn: string) => {
      const code = cRuntime.callSource(src, args, 'result', fn);
      const r = runC(code);
      expect(r.error, code).toBeNull();
      return r.execution!.result('result');
    };
    expect(run([['ab', 'c', 'def']], 'letters')).toBe(6);
    expect(run([[[1], [0, 2], [], []], 1], 'edges')).toBe(402);
    expect(
      run(
        [
          [
            [
              [1, 5],
              [2, 1],
            ],
            [],
            [[1, 7]],
          ],
          2,
        ],
        'cost',
      ),
    ).toBe(7);
    expect(run([[[[1, 5]], []], 1], 'cost')).toBe(-1);
  });
});
