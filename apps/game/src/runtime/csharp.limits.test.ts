import { describe, expect, it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { codeHash, csharpSource } from '@dungeon/scripting';
import { Session } from './session';

function play(body: string, types = '', steps = 2_000) {
  const world = World.create(7);
  world.state.techs = TECHS.map((tech) => tech.id);
  const session = new Session(world.state, 7, 'csharp');
  session.runCode(csharpSource(body) + types);
  session.advance(steps);
  return session;
}
const printed = (session: Session) =>
  session
    .snapshot()
    .logs.filter((log) => log.kind === 'print')
    .map((log) => log.text);

describe('código do jogador chamado de forma implícita consome o orçamento', () => {
  it.each([
    ['getter', 'Console.WriteLine(new L().P);', 'class L { public int P { get { while (true) { } } } }'],
    ['setter', 'new L().P = 1;', 'class L { public int P { get { return 1; } set { while (true) { } } } }'],
    [
      'operador',
      'Console.WriteLine(new L() + new L());',
      'class L { public static int operator +(L a, L b) { while (true) { } } }',
    ],
    [
      'ToString',
      'Console.WriteLine($"{new L()}");',
      'class L { public override string ToString() { while (true) { } } }',
    ],
    ['lambda', 'Action a = () => { while (true) { } }; a();', ''],
    ['função local', 'void F() { while (true) { } } F();', ''],
    ['comparador', 'new List<int> { 2, 1 }.Sort((a, b) => { while (true) { } });', ''],
    ['predicado', 'new List<int> { 1 }.Find(x => { while (true) { } });', ''],
    [
      'IComparable',
      'var q = new PriorityQueue<int, L>(); q.Enqueue(1, new L()); q.Enqueue(2, new L());',
      'class L : IComparable<L> { public int CompareTo(L o) { while (true) { } } }',
    ],
    [
      'construtor static',
      'Console.WriteLine(L.N);',
      'class L { public static int N = 1; static L() { while (N > 0) { } } }',
    ],
    ['construtor base', 'new M();', 'class L { public L() { while (true) { } } } class M : L { }'],
    [
      'filtro de catch',
      'try { throw new Exception(); } catch (Exception) when (L.F()) { }',
      'static class L { public static bool F() { while (true) { } } }',
    ],
  ])('%s', (_name, body, types) => {
    const session = play(`${body}\nattack();`, types);
    expect(session.diagnostics).toEqual([]);
    expect(session.runState).toBe('RUNNING');
    expect(session.world.state.introDone).toBe(false);
    session.stop();
    const before = structuredClone(session.world.state);
    session.advance(200);
    expect(session.world.state).toEqual(before);
  });
});

describe('limites não são capturáveis', () => {
  it.each([
    ['recursão de lambda', 'Func<int, int> f = null; f = n => f(n + 1); f(0);', ''],
    ['recursão de função local', 'int F(int n) => F(n + 1); F(0);', ''],
    ['recursão de getter', 'Console.WriteLine(new L().P);', 'class L { public int P => P; }'],
    [
      'recursão de operador',
      'Console.WriteLine(new L() + new L());',
      'class L { public static int operator +(L a, L b) => a + b; }',
    ],
    [
      'recursão de ToString',
      'Console.WriteLine(new L());',
      'class L { public override string ToString() => "" + this; }',
    ],
    ['recursão de construtor', 'new L();', 'class L { L o = new L(); }'],
    ['coleção', 'var l = new List<int>(); while (true) l.Add(1);', ''],
    ['coleção por AddRange', 'var l = new List<int> { 1 }; while (true) l.AddRange(new List<int>(l));', ''],
    ['texto', 'string s = "abcdefgh"; while (true) s = $"{s}{s}";', ''],
    ['texto por PadLeft', 'Console.WriteLine("a".PadLeft(2000000000));', ''],
    [
      'memória por closures',
      'Func<int> f = () => 1; while (true) { var g = f; int[] a = new int[500]; f = () => g == null ? a.Length : 1; }',
      '',
    ],
    ['matriz', 'var l = new List<int[,]>(); while (true) l.Add(new int[30, 30]);', ''],
  ])('%s', (_name, body, types) => {
    const session = play(
      `try { ${body} } catch (Exception) { attack(); } finally { attack(); }`,
      types,
      60_000,
    );
    expect(session.runState).toBe('ERROR');
    expect(session.diagnostics[0]!.message).not.toContain('interno');
    expect(session.world.state.introDone).toBe(false);
  });
});

it('recusa a expansão genérica infinita antes de qualquer ação', () => {
  const session = play(
    'attack(); G.F<int>(9);',
    'class B<T> { } static class G { public static void F<T>(int n) { if (n > 0) F<B<T>>(n - 1); } }',
  );
  expect(session.diagnostics[0]).toMatchObject({ kind: 'unsupported' });
  expect(session.world.state.introDone).toBe(false);
});

it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf', 'prototype'])(
  'trata %s como identificador comum',
  (name) => {
    const session = play(
      `var a = new ${name}(); a.${name}2 = 4; int ${name}1 = 2; Console.WriteLine(a.${name}2 + ${name}1); Console.WriteLine(a); object o = a; Console.WriteLine(o is ${name}); Console.WriteLine(new Caixa<${name}>().V == null);`,
      `class ${name} { public int ${name}2; } class Caixa<T> { public T V; }`,
    );
    expect(session.diagnostics).toEqual([]);
    expect(printed(session)).toEqual(['6', name, 'True', 'True']);
    for (const body of [
      `${name}();`,
      `Console.WriteLine(${name});`,
      `"a".${name}();`,
      `new List<int>().${name}();`,
    ])
      expect(play(body).diagnostics, body).toHaveLength(1);
  },
);

it('a campanha chama a API do jogo por grupo de método e por lambda com o mesmo custo de ação', () => {
  const direct = play('attack();', '', 400),
    grouped = play('Action a = attack; a();', '', 400),
    wrapped = play('Action a = () => attack(); a();', '', 400);
  for (const session of [direct, grouped, wrapped]) {
    expect(session.diagnostics).toEqual([]);
    expect(session.world.state.introDone).toBe(true);
  }
});

it('a interface do jogo não fica acessível por membros desconhecidos do delegate', () => {
  for (const body of ['Action a = attack; a.Method.Invoke();', 'Action a = attack; a.Target.ToString();'])
    expect(play(body).world.state.introDone).toBe(false);
});

it('mostra no depurador campos e closures sem executar código do jogador', () => {
  const world = World.create(7);
  world.state.techs = TECHS.map((tech) => tech.id);
  const session = new Session(world.state, 7, 'csharp');
  const source =
    csharpSource('L a = new L(); Func<int> f = () => a.P;\nint fim = 1;\nConsole.WriteLine(L.N);') +
    'class L { public static int N; public int P { get { N++; return N; } } public override string ToString() { N++; return "x"; } }';
  const line = source.split('\n').findIndex((text) => text.startsWith('int fim')) + 1;
  session.setBreakpoints(codeHash(source), [{ line, enabled: true }]);
  session.setWatches(['a', 'f', 'f()', '$"{a}"', 'a?.P', 'a is L']);
  session.runCode(source);
  session.advance(200);
  expect(session.runState).toBe('PAUSED');
  expect(session.snapshot().debug?.watches.map((watch) => !!watch.error)).toEqual([
    false,
    false,
    true,
    true,
    true,
    true,
  ]);
  session.resumeDebug();
  session.advance(200);
  expect(printed(session)).toEqual(['0']);
});
