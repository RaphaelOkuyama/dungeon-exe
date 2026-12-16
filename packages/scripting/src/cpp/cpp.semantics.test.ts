import { describe, expect, it } from 'vitest';
import type { ExecutionMeter, ValidationContext } from '../runtime';
import { ObservationError } from '../runtime';
import { registeredRuntimes, runtimeFor } from '../runtimeRegistry';
import { OPEN_CONTEXT, runCpp, TEST_COSTS } from './harness';
import { appendCppMain, CPP_STARTER, cppRuntime, cppSource, insertCppMembers } from './runtime';
import type { CppHost } from './vm';

const H = '#include <iostream>\n#include <string>\n#include <vector>\n';
const prep = (code: string, context: ValidationContext = OPEN_CONTEXT) => {
  const r = cppRuntime.prepare({ language: 'cpp', code }, context);
  return r.ok ? null : r.diagnostics[0]!;
};
function exec(code: string, host: Partial<CppHost> = {}, meter?: ExecutionMeter) {
  const prepared = cppRuntime.prepare({ language: 'cpp', code }, OPEN_CONTEXT);
  if (!prepared.ok) throw new Error(prepared.diagnostics[0]!.message);
  const lines: string[] = [];
  const run = cppRuntime.createExecution(
    prepared.program,
    {
      costs: TEST_COSTS,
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
const pauseAt = (run: ReturnType<typeof exec>['run'], line: number) => {
  run.setProbe({ before: (l) => l === line });
  let step = run.next();
  while (!step.done && !step.value.pause) step = run.next();
  return step;
};

describe('registro do runtime C++', () => {
  it('está disponível com versão e modelo de custo próprios', () => {
    const r = runtimeFor('cpp');
    expect(registeredRuntimes).toContain('cpp');
    expect(r.semanticVersion).toBe('cpp-1');
    expect(r.costModel).toBe('cpp-ast-1');
    expect(r.capabilities).toEqual(runtimeFor('c').capabilities);
  });
  it('o programa inicial compila só com attack', () => {
    const ctx = {
      ...OPEN_CONTEXT,
      knownFunctions: ['attack'],
      unlockedFunctions: ['attack'],
      unlockedSyntax: [],
    };
    expect(prep(CPP_STARTER, ctx)).toBeNull();
  });
});

describe('desbloqueios pela árvore de conhecimento', () => {
  const only = (...syntax: string[]): ValidationContext => ({ ...OPEN_CONTEXT, unlockedSyntax: syntax });
  it.each([
    ['int main() { int x = 1; }', 'variables'],
    ['int main() { int x = 1; if (x) { } }', 'if'],
    ['int main() { int x = 1; while (x < 3) x++; }', 'while'],
    ['int f(int a) { return a; }\nint main() { return f(1); }', 'def'],
    [`${H}int main() { std::vector<int> v; }`, 'list'],
    ['struct P { int x; };\nint main() { P p{1}; }', 'tuple'],
    ['int main() { try { throw 1; } catch (...) { } }', 'exceptions'],
  ])('%s exige %s', (code, feature) => {
    const all = [...cppRuntime.capabilities];
    expect(prep(code, only(...all.filter((f) => f !== feature)))?.kind).toBe('locked');
    expect(prep(code, only(...all))).toBeNull();
  });
  it('std::cout exige a função print desbloqueada', () => {
    expect(prep(`${H}int main() { std::cout << 1; }`, { ...OPEN_CONTEXT, unlockedFunctions: [] })?.kind).toBe(
      'locked',
    );
  });
});

describe('diagnósticos de compilação', () => {
  it.each([
    ['int main() { int x = ; }', 'syntax', 1],
    ['int main() {\n  y = 1;\n}', 'syntax', 2],
    ['struct A { virtual void f() = 0; };\nint main() { A a; }', 'syntax', 2],
    ['class A { int v; };\nint main() { A a; a.v = 1; }', 'syntax', 2],
    ['int main() { const int k = 1; k = 2; }', 'syntax', 1],
    ['struct B { void f() {} };\nint main() { const B b; b.f(); }', 'syntax', 2],
  ])('%s → %s', (code, kind, line) => {
    const d = prep(code)!;
    expect(d.kind, d.message).toBe(kind);
    expect(d.line).toBe(line);
  });
  it('fonte acima do limite é recusada', () => {
    expect(prep(`int main() { }\n/*${'x'.repeat(24_001)}*/`)?.kind).toBe('limit');
  });
});

describe('execução', () => {
  it('é determinística: mesma saída e mesmos ticks', () => {
    const code = `${H}int main() { std::vector<int> v; for (int i = 0; i < 50; i++) v.push_back(i % 7); for (int x : v) std::cout << x; }`;
    const a = runCpp(code),
      b = runCpp(code);
    expect(a.error).toBeNull();
    expect([a.out, a.ticks]).toEqual([b.out, b.ticks]);
  });
  it('cada 4 unidades viram 1 tick e o meter conta instruções', () => {
    const meter: ExecutionMeter = { instructions: 0, computeTicks: 0, gameplayTicks: 0, apiCalls: 0 };
    const { run } = exec('int main() { int s = 0; for (int i = 0; i < 100; i++) s += i; }', {}, meter);
    let ticks = 0;
    for (let s = run.next(); !s.done; s = run.next()) ticks += s.value.ticks;
    expect(ticks).toBeGreaterThan(100);
    expect(meter.computeTicks).toBe(ticks);
    expect(meter.instructions).toBeGreaterThanOrEqual(ticks - 1);
  });
  it('laço infinito progride em ticks e pode ser cancelado sem rodar destrutores', () => {
    const { run, lines } = exec(
      `${H}struct G { ~G() { std::cout << "dtor\\n"; } };\nint main() { G g; for (;;) { } }`,
    );
    for (let i = 0; i < 1000; i++) expect(run.next().done).toBe(false);
    run.cancel();
    expect(run.next().done).toBe(true);
    expect(lines).toEqual([]);
  });
  it('recusa do host vira erro de ação, não exceção capturável', () => {
    const ctx = { ...OPEN_CONTEXT, knownFunctions: ['attack'], unlockedFunctions: ['attack'] };
    const r = runCpp('int main() { try { attack(); } catch (...) { } }', ctx, 1000, {
      isCallable: () => false,
    });
    expect(r.error?.kind).toBe('action');
  });
  it('recursão bloqueada pelo host e profundidade limitada', () => {
    const code = 'int f(int n) { return n ? f(n - 1) : 0; }\nint main() { return f(3); }';
    expect(runCpp(code, OPEN_CONTEXT, 1000, { recursion: () => false }).error?.message).toMatch(/recursão/);
    expect(
      runCpp('int f(int n) { return f(n + 1) + 1; }\nint main() { return f(0); }').error?.message,
    ).toMatch(/profundidade/);
  });
  it('limita o heap virtual e conta vazamentos', () => {
    expect(runCpp('int main() { for (int i = 0; i < 20000; i++) new int(1); }').error?.message).toMatch(
      /limite|Alocações/i,
    );
    const r = runCpp(
      `${H}int main() { for (int i = 0; i < 100; i++) delete new int(i); int* keep = new int(2); }`,
    );
    expect(r.error).toBeNull();
    expect(r.execution!.stats.allocations).toBe(101);
    expect(r.execution!.stats.leaks).toBe(1);
    expect(r.out).toMatch(/vazamento/);
  });
  it('destrói globais em ordem inversa depois de main', () => {
    const code = `${H}struct G { std::string n; G(std::string s) : n(s) {} ~G() { std::cout << "~" << n << "\\n"; } };\nG a("a");\nG b("b");\nint main() { std::cout << "main\\n"; }`;
    expect(runCpp(code).out).toBe('main\n~b\n~a');
  });
  it('erros de execução trazem linha e pilha', () => {
    const r = runCpp(
      `${H}int dv(int a, int b) {\n    return a / b;\n}\nint main() {\n    return dv(1, 0);\n}`,
    );
    expect(r.error).toMatchObject({ kind: 'runtime' });
    expect(r.error!.line).toBeGreaterThan(0);
    expect(r.execution!.errorStack().map((f) => f.fn)).toEqual(['main', 'dv']);
  });
});

describe('depuração', () => {
  it('a sonda para antes do comando sem custo', () => {
    const { run, lines } = exec(`${H}int main() {\n    std::cout << "a\\n";\n    std::cout << "b\\n";\n}`);
    const step = pauseAt(run, 6);
    expect(step.done).toBe(false);
    if (!step.done) expect(step.value).toMatchObject({ line: 6, ticks: 0, pause: true });
    expect(lines).toEqual(['a']);
    run.setProbe(null);
    while (!run.next().done);
    expect(lines).toEqual(['a', 'b']);
  });
  it('inspeciona variáveis e expressões vigiadas', () => {
    const { run } = exec(
      `${H}int main() {\n    int hp = 30;\n    double rate = 0.5;\n    std::vector<int> v{7, 8};\n    hp = hp + 1;\n}`,
    );
    pauseAt(run, 8);
    const names = run.inspect().flatMap((s) => s.vars.map(([name]) => name));
    expect(names).toEqual(expect.arrayContaining(['hp', 'rate', 'v']));
    const observer = cppRuntime.observe(run, { attr: () => undefined });
    expect(observer.evaluate(cppRuntime.parseWatch('hp * 2 + 1'))).toEqual({ type: 'int', text: '61' });
    expect(observer.condition(cppRuntime.parseWatch('hp > 10 && rate < 1'), 1000)).toBe(true);
    expect(() => cppRuntime.parseWatch('f(1)')).toThrow(ObservationError);
    expect(() => cppRuntime.parseWatch('hp = 2')).toThrow(ObservationError);
    expect(() => observer.evaluate(cppRuntime.parseWatch('missing + 1'))).toThrow(ObservationError);
  });
  it('a pilha lista funções e métodos do jogador', () => {
    const { run } = exec(
      'struct A {\n    int g(int x) {\n        return x + 1;\n    }\n};\nint main() {\n    A a;\n    return a.g(1);\n}',
    );
    pauseAt(run, 3);
    expect(run.stack().map((f) => f.fn)).toEqual(['main', 'A::g']);
    expect(run.depth()).toBe(2);
  });
});

describe('ferramentas de texto', () => {
  const program = 'int main() {\n    attack();\n}\n';
  it('cppSource monta o programa com os cabeçalhos usados', () => {
    const src = cppSource('    std::cout << twice(2) << "\\n";', 'int twice(int x) { return 2 * x; }');
    expect(src).toContain('#include <iostream>');
    expect(runCpp(src).out).toBe('4');
  });
  it('appendCppMain e insertCppMembers', () => {
    expect(appendCppMain(program, '    move(North);')).toMatch(/attack\(\);\n\n {4}move\(North\);\n\n?}/);
    const out = insertCppMembers('#include <iostream>\n' + program, 'int pick() { return std::max(1, 2); }');
    expect(out).toContain('#include <algorithm>');
    expect(out.indexOf('int pick')).toBeLessThan(out.indexOf('int main'));
  });
  it('descobre testes void test_*() e gera a fonte de cada um', () => {
    const src = `${H}void test_soma() { std::cout << "ok\\n"; }\nvoid test_bad(int x) { }\nint main() { return 0; }\n`;
    expect(cppRuntime.discoverTests(src).names).toEqual(['test_soma']);
    expect(runCpp(cppRuntime.testSource(src, 'test_soma')).out).toBe('ok');
    expect(() => cppRuntime.testSource(src, 'test_bad')).toThrow();
  });
  it('callSource chama a função do contrato com vetores, textos e números', () => {
    const src =
      `${H}int total(const std::vector<int>& xs) { int s = 0; for (int x : xs) s += x; return s; }\n` +
      `double half(double x) { return x / 2; }\nint size(const std::string& s) { return static_cast<int>(s.size()); }\n` +
      `int edges(const std::vector<std::vector<int>>& g, int from) { return static_cast<int>(g.size() * 100 + g[from].size()); }\nint main() { return 0; }\n`;
    const call = (args: Parameters<typeof cppRuntime.callSource>[1], fn: string) => {
      const code = cppRuntime.callSource(src, args, 'result', fn);
      const r = runCpp(code);
      expect(r.error, code).toBeNull();
      return r.execution!.result('result');
    };
    expect(call([[1, 2, 3, 4]], 'total')).toBe(10);
    expect(call([5], 'half')).toEqual({ kind: 'float', value: 2.5 });
    expect(call(['guarda'], 'size')).toBe(6);
    expect(call([[[1], [0, 2], [], []], 1], 'edges')).toBe(402);
  });
});
