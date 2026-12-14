import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { csharpSource } from '@dungeon/scripting';
import { CSHARP_CASES, CSHARP_OUTSIDE, CSHARP_REJECTED } from './csharpCases';
import { Session } from './session';

const { spawnSync } = (
  process as typeof process & {
    getBuiltinModule(name: 'node:child_process'): {
      spawnSync(
        file: string,
        args: string[],
        options: {
          cwd: string;
          encoding: 'utf8';
          timeout: number;
          maxBuffer: number;
          env: Record<string, string | undefined>;
        },
      ): { status: number | null; stdout: string; stderr: string };
    };
  }
).getBuiltinModule('node:child_process');

const version = process.env['CSHARP_ORACLE'];
const sdk = process.env['CSHARP_SDK'];
const numbers = [
  ['int', '13', '7'],
  ['int', '-13', '7'],
  ['int', '13', '-7'],
  ['int', '-13', '-7'],
  ['int', '2147483647', '19'],
  ['int', '-2147483648', '2'],
  ['int', '0', '2'],
  ['int', '1073741824', '3'],
  ['uint', '13U', '7U'],
  ['uint', '4294967295U', '127U'],
  ['uint', '2147483648U', '39U'],
  ['uint', '0U', '2U'],
  ['long', '13L', '7L'],
  ['long', '-9223372036854775808L', '2L'],
  ['long', '9223372036854775807L', '31L'],
  ['long', '9007199254740993L', '5L'],
  ['ulong', '13UL', '7UL'],
  ['ulong', '18446744073709551615UL', '3UL'],
  ['ulong', '9223372036854775808UL', '63UL'],
  ['ulong', '0UL', '2UL'],
];
const operators = ['+', '-', '*', '/', '%', '&', '|', '^', '==', '!=', '<', '>', '>=', '<='];
const positive = [
  ...numbers.flatMap(([type, a, b]) =>
    operators.map((operator) => ({
      id: `${type} ${a} ${operator} ${b}`,
      body: `${type} a=${a}; ${type} b=${b}; Console.WriteLine(a ${operator} b);`,
    })),
  ),
  ...['<<', '>>', '>>>'].flatMap((operator) =>
    [-35, 0, 2, 32, 75].map((shift) => ({
      id: `shift ${operator} ${shift}`,
      body: `long a=-219L; int b=${shift}; Console.WriteLine(a ${operator} b);`,
    })),
  ),
  {
    id: 'matriz',
    body: 'int[,] a=new int[2,3]; a[1,2]=7; Console.WriteLine(a.Length); Console.WriteLine(a[1,2]);',
  },
  {
    id: 'array jagged',
    body: 'int[][] a=new int[][] { new int[] {1,2}, new int[] {3} }; Console.WriteLine(a[1][0]);',
  },
  { id: 'nullable', body: 'int? a=null; int b=a??7; a=4; Console.WriteLine(a.Value+b);' },
  {
    id: 'checked',
    body: 'int a=int.MaxValue; try { checked { a++; } } catch(OverflowException) { Console.WriteLine("overflow"); } finally { Console.WriteLine(a); }',
  },
  { id: 'unchecked', body: 'int a=int.MaxValue; unchecked { a++; } Console.WriteLine(a);' },
  {
    id: 'boxing',
    body: 'object a=9; object b=9; Console.WriteLine(object.ReferenceEquals(a,b)); Console.WriteLine((int)a);',
  },
  {
    id: 'referência de array',
    body: 'int[] a=new int[]{1}; int[] b=a; b[0]=5; Console.WriteLine(a[0]); Console.WriteLine(a==b);',
  },
  { id: 'captura de local', body: 'int n=5; Func<int> f=()=>n; n=8; Console.WriteLine(f());' },
  {
    id: 'captura de foreach',
    body: 'List<Func<int>> r=new List<Func<int>>(); foreach(int x in new int[]{1,2,3}){Func<int> f=()=>x;r.Add(f);} Console.WriteLine(r[0]()+r[1]()*10+r[2]()*100);',
  },
  {
    id: 'tipos genéricos reificados',
    body: 'Console.WriteLine(typeof(List<int>) != typeof(List<string>)); Console.WriteLine(typeof(List<int>) == typeof(List<int>));',
  },
  {
    id: 'fila e pilha',
    body: 'Stack<int> s=new Stack<int>(); Queue<int> q=new Queue<int>(); s.Push(1); s.Push(2); q.Enqueue(3); q.Enqueue(4); Console.WriteLine(s.Pop()+":"+q.Dequeue());',
  },
  {
    id: 'switch',
    body: 'int a=7; switch(a) { case 7: Console.WriteLine("caso"); break; default: Console.WriteLine("outro"); break; }',
  },
  {
    id: 'não captura bloco lógico',
    body: 'int n=2; if(false && ++n==3) Console.WriteLine("erro"); Console.WriteLine(n);',
  },
  {
    id: 'code units de char',
    body: 'char a=\'A\'; Console.WriteLine((int)a); Console.WriteLine("água".Length);',
  },
  {
    id: 'cópia de struct com referência',
    body: 'Par a=new Par(){ Valor=1, Dados=new int[]{2} }; Par b=a; b.Valor=3; b.Dados[0]=4; Console.WriteLine(a.Valor+":"+b.Valor+":"+a.Dados[0]);',
    types: 'struct Par { public int Valor; public int[] Dados; }',
  },
  {
    id: 'propriedade com acessores',
    body: 'Arcana a=new Arcana(){ Carga=3 }; a.Carga += 2; Console.WriteLine(a.Carga); Console.WriteLine(a.Leituras);',
    types:
      'class Arcana { int carga; public int Leituras { get; set; } public int Carga { get { Leituras++; return carga; } set { carga = value * 2; } } }',
  },
  {
    id: 'arredondamento float antes da soma',
    body: 'float x=16_777_216f; Console.WriteLine(x+1f==x); double y=x; Console.WriteLine(y+1d==y);',
  },
  ...CSHARP_CASES,
];
const rejected: readonly { body: string; types?: string }[] = [
  ...[
    'int n = "texto";',
    'int n; Console.WriteLine(n);',
    'bool b = 1;',
    'if (1) Console.WriteLine(1);',
    'int x = 1.2;',
    'uint n = -1;',
    'long n = 1UL;',
    'char c = 1;',
    'int n = null;',
    'List<int> n = new List<string>();',
    'int[] n = new string[1];',
    'int[] a = new int[] {true};',
    'const int n=1; n=2;',
    'return 1.0;',
    'Console.WriteLine(1 + true);',
    'Console.WriteLine(true < false);',
    'Console.WriteLine(2UL + -1L);',
    'int n = 1; int n=2;',
    'int n = 1; { int n=2; }',
    'Console.WriteLine(noSuchVariable);',
    'int? n=null; int a=n;',
    'int[] a=new int[1]; a[true]=1;',
    'bool b=true; Console.WriteLine(b<<1);',
    'new int[-1];',
    'const int a=int.MaxValue+1;',
  ].map((body) => ({ body })),
  ...CSHARP_REJECTED,
];
/** O .NET executa também os casos fora do perfil, para provar que são C# válido. */
const executable: readonly { id: string; body: string; types?: string }[] = [...positive, ...CSHARP_OUTSIDE];
const PROJ =
  '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework><LangVersion>12</LangVersion><NuGetAudit>false</NuGetAudit><ImplicitUsings>disable</ImplicitUsings><InvariantGlobalization>true</InvariantGlobalization></PropertyGroup></Project>';

describe.runIf(!!sdk && !!version)('referência executável C# 12 (.NET 8)', () => {
  let temp: string;
  const values = new Map<number, string[]>(),
    results: { id: string; equal: boolean; outside?: true; dotnet?: string; reason?: string }[] = [];
  const diagnostics = new Map<number, string>();
  function invoke(args: string[]) {
    return spawnSync(sdk!, args, {
      cwd: temp,
      encoding: 'utf8',
      timeout: 90_000,
      maxBuffer: 4_000_000,
      env: {
        ...process.env,
        DOTNET_CLI_HOME: temp,
        DOTNET_CLI_TELEMETRY_OPTOUT: '1',
        DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
        DOTNET_ADD_GLOBAL_TOOLS_TO_PATH: 'false',
        DOTNET_GENERATE_ASPNET_CERTIFICATE: 'false',
      },
    });
  }
  beforeAll(() => {
    temp = mkdtempSync(tmpdir() + '/dungeon-csharp-diff-');
    writeFileSync(temp + '/Oracle.csproj', PROJ);
    writeFileSync(
      temp + '/Program.cs',
      'using System; using System.Collections.Generic;\n' +
        executable.map((_item, i) => `Case${i}.Run();`).join('\n') +
        executable
          .map(
            ({ body, types }, i) =>
              `\nstatic class Case${i} { public static void Run() { Console.WriteLine("CASE ${i}"); ${body} } } ${types ?? ''}`,
          )
          .join(''),
    );
    const run = invoke(['run', '--project', 'Oracle.csproj', '--configuration', 'Release']);
    expect(run.status, run.stdout + '\n' + run.stderr).toBe(0);
    let active = -1;
    for (const line of run.stdout.trimEnd().split(/\r?\n/)) {
      const match = /^CASE (\d+)$/.exec(line);
      if (match) {
        active = Number(match[1]);
        values.set(active, []);
      } else if (active >= 0) values.get(active)!.push(line);
    }
    // O csc para na primeira etapa com erro. Cada rodada retira os casos já diagnosticados.
    for (let before = -1; before !== diagnostics.size && diagnostics.size < rejected.length;) {
      before = diagnostics.size;
      writeFileSync(
        temp + '/Program.cs',
        'using System; using System.Collections.Generic;\n' +
          rejected
            .map(({ body, types }, i) =>
              diagnostics.has(i)
                ? '\n'
                : `\nstatic class Err${i} { public static void Exec() { ${body} } } ${types ?? ''}`,
            )
            .join('') +
          '\nclass Boot {static void Main(){}}',
      );
      const compile = invoke(['build', '--no-restore', '--nologo', '-v:q']);
      for (const found of compile.stdout.matchAll(/Program\.cs\((\d+),\d+\): error (CS\d+)/g))
        diagnostics.set(Number(found[1]) - 3, found[2]!);
    }
  }, 600_000);

  it.each(positive.map((item, index) => ({ ...item, index })))('$id', (item) => {
    const world = World.create(7).state;
    world.techs = TECHS.map((t) => t.id);
    const run = new Session(world, 7, 'csharp');
    run.runCode(csharpSource(item.body) + ('types' in item ? '\n' + item.types : ''));
    run.advance(12_000);
    const actual = run
      .snapshot()
      .logs.filter((log) => log.kind === 'print')
      .map((log) => log.text);
    const equal =
      run.runState === 'COMPLETED' && JSON.stringify(actual) === JSON.stringify(values.get(item.index));
    results.push({
      id: item.id,
      equal,
      ...(equal
        ? {}
        : {
            reason: JSON.stringify({
              expected: values.get(item.index),
              actual,
              diagnostics: run.diagnostics,
            }),
          }),
    });
    expect(run.diagnostics).toEqual([]);
    expect(actual).toEqual(values.get(item.index));
  });
  it.each(CSHARP_OUTSIDE.map((item, at) => ({ ...item, index: positive.length + at })))(
    'fora do perfil: $id',
    ({ id, body, types, index }) => {
      const world = World.create(7).state;
      world.techs = TECHS.map((t) => t.id);
      const run = new Session(world, 7, 'csharp');
      run.runCode(csharpSource(body) + (types ?? ''));
      const equal = !!values.get(index) && run.diagnostics[0]?.kind === 'unsupported';
      results.push({ id: `fora do perfil: ${id}`, equal, outside: true });
      expect(values.get(index)).toBeDefined();
      expect(run.runState).toBe('ERROR');
      expect(run.diagnostics[0]).toMatchObject({ kind: 'unsupported' });
    },
  );
  it.each(rejected.map((item, index) => ({ ...item, index })))(
    'erro estático $index',
    ({ body, types, index }) => {
      const world = World.create(7).state;
      world.techs = TECHS.map((t) => t.id);
      const run = new Session(world, 7, 'csharp');
      run.runCode(csharpSource(body) + (types ?? ''));
      const equal = diagnostics.has(index) && run.runState === 'ERROR';
      results.push({
        id: `estático ${index}`,
        equal,
        dotnet: diagnostics.get(index) ?? 'aceito',
        ...(equal
          ? {}
          : { reason: JSON.stringify({ dotnet: diagnostics.has(index), local: run.diagnostics }) }),
      });
      expect(diagnostics.has(index)).toBe(true);
      expect(run.runState).toBe('ERROR');
    },
  );
  afterAll(() => {
    if (process.env['CSHARP_DIFF_OUT'])
      writeFileSync(
        process.env['CSHARP_DIFF_OUT'],
        JSON.stringify(
          {
            sdk: version,
            approved: results.filter((r) => r.equal).length,
            rejected: results.filter((r) => !r.equal).length,
            cases: results,
          },
          null,
          2,
        ) + '\n',
      );
    if (!temp) return;
    const parent = realpathSync(tmpdir()).replaceAll('\\', '/').replace(/\/$/, '').toLowerCase();
    const actual = realpathSync(temp).replaceAll('\\', '/').toLowerCase();
    if (actual.startsWith(parent + '/dungeon-csharp-diff-')) rmSync(temp, { recursive: true });
  });
});
