import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { parseJava } from '../../../../packages/scripting/src/java/parser';
import { Session } from './session';

declare module 'node:fs' {
  function mkdtempSync(prefix: string): string;
  function realpathSync(path: string): string;
  function rmSync(path: string, options: { recursive: true }): void;
}
declare module 'node:os' {
  function tmpdir(): string;
}
const { spawnSync } = (
  process as typeof process & {
    getBuiltinModule(module: 'node:child_process'): {
      spawnSync(
        command: string,
        args: string[],
        options: {
          cwd?: string;
          encoding: 'utf8';
          timeout: number;
          maxBuffer: number;
          env: Record<string, string | undefined>;
          windowsHide: boolean;
        },
      ): { status: number | null; stdout: string; stderr: string; error?: Error };
    };
  }
).getBuiltinModule('node:child_process');

type Program = { id: string; main: string; members?: string; imports?: string; types?: string };
type Phase = 'execução' | 'sintaxe' | 'tipagem' | 'fora do perfil';
type Case = Program & { phase: Phase; className: string };

const arithmetic: [string, string][] = [
  ['7', '3'],
  ['-7', '3'],
  ['7', '-3'],
  ['-7', '-3'],
  ['2147483647', '2'],
  ['-2147483648', '-1'],
  ['65536', '65536'],
  ['0', '1'],
];
const longArithmetic: [string, string][] = [
  ['17L', '5L'],
  ['-17L', '5L'],
  ['17L', '-5L'],
  ['-17L', '-5L'],
  ['9223372036854775807L', '2L'],
  ['-9223372036854775808L', '-1L'],
  ['4294967296L', '4294967296L'],
  ['9007199254740993L', '1L'],
];
const print = (expression: string) => `System.out.println(${expression});`;
const numericCases = (type: 'int' | 'long', pairs: [string, string][]): Program[] => {
  const families: [string, string[], number[]][] = [
    ['aritmética', ['a + b', 'a - b', 'a * b'], [0, 4, 5, 6, 7]],
    ['divisão e restos', ['a / b', 'a % b', 'a / b * b + a % b == a'], [0, 1, 2, 3, 5, 7]],
    ['bit a bit', ['a & b', 'a | b', 'a ^ b', '~a'], [0, 1, 4, 5, 6]],
    ['deslocamento', ['a << b', 'a >> b', 'a >>> b'], [0, 2, 4, 5, 6]],
    ['ordenação', ['a < b', 'a <= b', 'a == b', 'a != b', 'a >= b', 'a > b'], [0, 1, 4, 5, 7]],
  ];
  return families.flatMap(([topic, expressions, inputs]) =>
    inputs.map((index) => {
      const [a, b] = pairs[index]!;
      return {
        id: `${type} · ${topic} · ${index + 1}`,
        main: `${type} a = ${a}; ${type} b = ${b}; ${expressions.map(print).join(' ')}`,
      };
    }),
  );
};

const expressions: [string, string][] = [
  ['decimal int positivo', 'int n = 1_000; ' + print('n')],
  ['literal octal', print('0777')],
  ['literal binário', print('0b1101_0000')],
  ['literal hexadecimal int assinado', print('0xFFFF_FFFF')],
  ['literal hexadecimal long assinado', print('0xFFFF_FFFF_FFFF_FFFFL')],
  ['overflow de incremento', 'int n = 2147483647; ' + print('n++') + print('n')],
  ['underflow de decremento', 'int n = -2147483648; ' + print('--n')],
  ['narrowing constante byte', 'byte n = 127; ' + print('n')],
  ['narrowing composto byte', 'byte n = 127; n += 1; ' + print('n')],
  ['narrowing explícito short', 'int n = 65535; ' + print('(short)n')],
  ['promoção byte e short para int', 'byte a = 127; short b = 32767; ' + print('a + b')],
  ['promoção int e long para long', 'int a = 2147483647; long b = 1L; ' + print('a + b')],
  ['promoção de char', "char a = 'A'; " + print('a + 1')],
  ['char como caractere', "char a = '\\n'; " + print('(int)a') + print("'Ç'")],
  ['cast para char módulo 65536', 'int a = 65601; ' + print('(char)a')],
  ['cast long para int preserva bits baixos', print('(int)4294967297L')],
  ['float arredonda em cada operação', 'float a = 16777216f; ' + print('a + 1f == a')],
  ['double conserva precisão além de float', 'double a = 16777216d; ' + print('a + 1d != a')],
  ['float negativo convertido truncando para zero', print('(int)-2.75f')],
  ['double convertido truncando para zero', print('(long)100.75')],
  ['promoção numérica na comparação double/long', print('9007199254740993L == 9007199254740992d')],
  ['precedência multiplicativa', print('2 + 3 * 4 - 5') + print('(2 + 3) * (4 - 5)')],
  ['precedência de deslocamento', print('2 + 3 << 1 + 1')],
  ['associatividade da divisão', print('100 / 5 / 2')],
  ['conversão para int satura no máximo', print('(int)1e30')],
  ['conversão para byte via int', print('(byte)1e30')],
  ['NaN não é igual a si', 'double x = 0.0 / 0.0; ' + print('x == x') + print('(int)x')],
  ['zero negativo e infinidade IEEE', 'double x = -0.0; ' + print('x == 0.0') + print('1.0 / x < 0.0')],
  ['operadores booleanos sem curto-circuito', 'int x = 0; ' + print('false & (++x == 1)') + print('x')],
  ['curto-circuito de &&', 'int x = 0; ' + print('false && (++x == 1)') + print('x')],
  ['curto-circuito de ||', 'int x = 0; ' + print('true || (++x == 1)') + print('x')],
  ['operadores de atribuição associativos', 'int a; int b; a = b = 4; ' + print('a + b')],
  ['pré e pós em ordem esquerda-direita', 'int a = 1; ' + print('a++ * 100 + ++a') + print('a')],
  ['ternário não executa ramo descartado', 'int n = 1; ' + print('true ? ++n : n++') + print('n')],
  ['ternário numérico promove int para long', 'long n = false ? 1 : 9007199254740993L; ' + print('n')],
  ['associação de String e números', print('1 + 2 + "a" + 3 + 4')],
  ['String e null', 'String n = null; ' + print('"resultado=" + n')],
  ['String e boolean', print('"resultado=" + true')],
];

const controlCases: Program[] = [0, 1, 5].flatMap((count) => [
  { id: `while · ${count}`, main: `int i = 0, s = 0; while (i < ${count}) { s += ++i; } ${print('s')}` },
  { id: `do-while · ${count}`, main: `int i = 0; do { i++; } while (i < ${count}); ${print('i')}` },
  {
    id: `for com escopo · ${count}`,
    main: `int s = 0; for (int i = 0; i < ${count}; i++) { s += i; } int i = 10; ${print('s + i')}`,
  },
  {
    id: `for com continue e break · ${count}`,
    main: `int s = 0; for (int i = 0; i <= ${count}; i++) { if (i == 2) continue; if (i == 4) break; s += i; } ${print('s')}`,
  },
  {
    id: `ramificação · ${count}`,
    main: `int n = ${count}; int s; if (n == 0) s = 1; else if (n == 1) s = 2; else s = 7; ${print('s')}`,
  },
  {
    id: `switch e fallthrough · ${count}`,
    main: `int n = ${count}; int s = 0; switch (n) { case 0: s++; case 1: s += 4; break; default: s += 10; } ${print('s')}`,
  },
]);

const references: [string, string][] = [
  ['array inicializado com zeros', 'int[] a = new int[3]; ' + print('a[0] + a[2] + a.length')],
  ['array com inicializador', 'int[] a = {1, 2, 8}; ' + print('a[0] * a[2]')],
  ['array com inicializador explícito', 'int[] a = new int[]{1, 2, 8}; ' + print('a.length')],
  ['alias de array', 'int[] a = new int[2]; int[] b = a; b[0] = 9; ' + print('a[0]') + print('a == b')],
  ['identidade de arrays distintos', 'int[] a = {1}; int[] b = {1}; ' + print('a == b')],
  ['array de referências começa com null', 'String[] a = new String[2]; ' + print('a[0] == null')],
  ['array boolean começa com false', 'boolean[] a = new boolean[2]; ' + print('a[1]')],
  [
    'mudanças de array observadas no enhanced for',
    'int[] a = {2, 4, 8}; int s=0; for (int x : a) { s += x; a[2]=16; } ' + print('s'),
  ],
  ['matriz retangular', 'int[][] a = new int[2][3]; a[1][2] = 9; ' + print('a[0].length * 10 + a[1][2]')],
  [
    'matriz irregular',
    'int[][] a = new int[2][]; a[1] = new int[3]; ' + print('a[0] == null') + print('a[1].length'),
  ],
  ['alias da segunda dimensão', 'int[][] a = new int[2][2]; int[] b = a[1]; b[0] = 22; ' + print('a[1][0]')],
  ['ordem de avaliação do índice', 'int[] a = {6, 9}; int i = 0; a[i++] += i; ' + print('a[0]') + print('i')],
  ['String literal internada', 'String a = "abc"; String b = "abc"; ' + print('a == b')],
  ['concatenação constante e interning', 'String a = "ab" + "c"; ' + print('a == "abc"')],
  [
    'concatenação de variável e identidade',
    'String a = "ab"; String b = a + "c"; ' + print('b == "abc"') + print('b.equals("abc")'),
  ],
  ['String UTF-16', 'String a = "a😀ç"; ' + print('a.length()') + print('(int)a.charAt(1)')],
  ['substring', 'String a = "abcde"; ' + print('a.substring(1,4)')],
  ['indexOf e busca ausente', 'String a = "banana"; ' + print('a.indexOf("ana")') + print('a.indexOf("x")')],
];

const methods: Program[] = [
  {
    id: 'parâmetros primitivos por valor',
    main: 'int x = 7; ' + print('change(x)') + print('x'),
    members: 'static int change(int x) { x = 9; return x; }',
  },
  {
    id: 'referência por valor com reatribuição',
    main: 'int[] a = {4}; change(a); ' + print('a[0]'),
    members: 'static void change(int[] p) { p = new int[]{9}; p[0] = 11; }',
  },
  {
    id: 'mutação visível em parâmetro array',
    main: 'int[] a = {4}; change(a); ' + print('a[0]'),
    members: 'static void change(int[] p) { p[0] = 11; }',
  },
  {
    id: 'ordem dos argumentos',
    main: 'int x = 1; ' + print('combine(x++, ++x)') + print('x'),
    members: 'static int combine(int a,int b) { return a*10+b; }',
  },
  {
    id: 'chamada de método antes da declaração',
    main: print('outer(4)'),
    members: 'static int outer(int x) { return inner(x+1); } static int inner(int x) { return x*2; }',
  },
  {
    id: 'sobrecarga por tipo estático',
    main: print('f(1)') + print('f(1L)'),
    members: 'static int f(int i) {return 1;} static int f(long i) {return 2;}',
  },
  {
    id: 'promoção na chamada de método',
    main: 'byte a = 3; ' + print('f(a)'),
    members: 'static long f(long x) { return x + 4L; }',
  },
  {
    id: 'recursão com retorno early',
    main: print('factorial(7)'),
    members: 'static int factorial(int n) { if(n < 2) return 1; return n * factorial(n-1); }',
  },
  {
    id: 'recursão mútua',
    main: print('even(7)') + print('even(8)'),
    members:
      'static boolean even(int n) { return n==0 || odd(n-1); } static boolean odd(int n) { return n!=0 && even(n-1); }',
  },
  {
    id: 'método void com retorno antecipado',
    main: 'f(true); f(false);',
    members: 'static void f(boolean stop) { if(stop) return; System.out.println(7); }',
  },
  {
    id: 'reuso de nomes em blocos irmãos',
    main: '{ int x = 4; ' + print('x') + ' } { int x = 7; ' + print('x') + ' }',
  },
  { id: 'constante com promoção e narrowing', main: 'final int n = 127; byte b = n; ' + print('b') },
  {
    id: 'atribuição definitiva de final',
    main: 'final int x; boolean b = true; if (b) x = 3; else x = 4; ' + print('x'),
  },
];

const objects: Program[] = [
  {
    id: 'construtor, this e encapsulamento',
    main: 'Counter c = new Counter(5); ' + print('c.add(4)'),
    types:
      'class Counter { private int value; Counter(int value) { this.value = value; } int add(int n) { value += n; return value; } }',
  },
  {
    id: 'campo static compartilhado e observável',
    main: 'Counter a = new Counter(); Counter b = new Counter(); ' + print('Counter.total'),
    types: 'class Counter { static int total; Counter() { total++; } }',
  },
  {
    id: 'referências de instâncias distintas',
    main:
      'Counter a = new Counter(); Counter b = new Counter(); Counter c = a; ' +
      print('a == c') +
      print('a == b'),
    types: 'class Counter {}',
  },
  {
    id: 'super, sobrescrita e despacho virtual',
    main: 'Base b = new Child(7); ' + print('b.value()'),
    types:
      'class Base { int n; Base(int n) { this.n = n; } int value() { return n; } } class Child extends Base { Child(int n) { super(n); } int value() { return super.value() + 2; } }',
  },
  {
    id: 'interface e polimorfismo',
    main: 'Value v = new Counter(); ' + print('v.value()'),
    types:
      'interface Value { int value(); } class Counter implements Value { public int value() { return 7; } }',
  },
  {
    id: 'cast de referência e instanceof',
    main: 'Object o = new Counter(); ' + print('o instanceof Counter') + print('((Counter)o).value'),
    types: 'class Counter { int value = 8; }',
  },
  { id: 'null não é instância do tipo', main: 'Object o = null; ' + print('o instanceof String') },
  {
    id: 'exceção explícita e finally',
    main:
      'try { throw new IllegalArgumentException("entrada"); } catch (IllegalArgumentException e) { ' +
      print('e.getMessage()') +
      ' } finally { ' +
      print('7') +
      ' }',
  },
  {
    id: 'divisão por zero produz ArithmeticException',
    main: 'int z = 0; try { ' + print('1 / z') + ' } catch (ArithmeticException e) { ' + print('17') + ' }',
  },
  {
    id: 'finally executa antes de concluir return',
    main: print('f()'),
    members: 'static int f() { try { return 3; } finally { System.out.println(4); } }',
  },
  {
    id: 'array negativo é capturável',
    main:
      'int n = -1; try { int[] a = new int[n]; } catch (NegativeArraySizeException e) { ' + print('7') + ' }',
  },
];

const library: Program[] = [
  { id: 'Math abs, max e min', main: print('Math.max(Math.abs(-4), Math.min(15, 9))') },
  { id: 'Math abs de mínimo int', main: 'int n = -2147483648; ' + print('Math.abs(n)') },
  { id: 'Math arredondamento de empate', main: print('Math.round(-1.5)') + print('Math.round(2.5f)') },
  {
    id: 'Arrays sort e comparação estrutural',
    main: 'int[] a = {4, 1, 2}; Arrays.sort(a); ' + print('Arrays.equals(a, new int[]{1,2,4})'),
    imports: 'import java.util.Arrays;',
  },
  {
    id: 'Arrays cópia isolada',
    main: 'int[] a = {3, 9}; int[] b = Arrays.copyOf(a, 3); b[0] = 0; ' + print('a[0]') + print('b[2]'),
    imports: 'import java.util.Arrays;',
  },
  {
    id: 'Objects.equals é seguro para null',
    main: print('Objects.equals(null, null)') + print('Objects.equals(null, "x")'),
    imports: 'import java.util.Objects;',
  },
  { id: 'wrapper com boxing e unboxing', main: 'Integer n = 127; int b = n; ' + print('b + 1') },
  { id: 'parsing de inteiro wrapper', main: print('Integer.parseInt("-17")') },
  {
    id: 'StringBuilder mutável',
    main: 'StringBuilder a = new StringBuilder(); a.append("x").append(7); ' + print('a.toString()'),
  },
  {
    id: 'List tipada e enhanced for',
    main:
      'List<Integer> l = new ArrayList<Integer>(); l.add(2); l.add(5); int s = 0; for (int x : l) s += x; ' +
      print('s'),
    imports: 'import java.util.List; import java.util.ArrayList;',
  },
  {
    id: 'Map encontra e sobrescreve chaves',
    main:
      'Map<String,Integer> m = new HashMap<String,Integer>(); m.put("a", 1); m.put("a", 3); ' +
      print('m.get("a")') +
      print('m.size()'),
    imports: 'import java.util.Map; import java.util.HashMap;',
  },
  {
    id: 'Set reconhece duplicatas',
    main: 'Set<String> s = new HashSet<String>(); s.add("a"); s.add("a"); ' + print('s.size()'),
    imports: 'import java.util.Set; import java.util.HashSet;',
  },
  {
    id: 'Queue FIFO',
    main:
      'Queue<Integer> q = new ArrayDeque<Integer>(); q.add(4); q.add(1); ' +
      print('q.remove()') +
      print('q.remove()'),
    imports: 'import java.util.Queue; import java.util.ArrayDeque;',
  },
  {
    id: 'PriorityQueue ordenação natural',
    main:
      'PriorityQueue<Integer> q = new PriorityQueue<Integer>(); q.add(4); q.add(1); q.add(7); ' +
      print('q.poll()') +
      print('q.poll()'),
    imports: 'import java.util.PriorityQueue;',
  },
];

const util = 'import java.util.*;';
/** Genéricos, lambdas, hash, exceções próprias, fluxo e visões de mapa. */
const profile: Program[] = [
  {
    id: 'cast não verificado para List<Object> e Map<Object, Object>',
    main:
      'Object o = new ArrayList<Object>(Arrays.asList(1, "b")); List<Object> l = (List<Object>) o; int n = (int) l.get(0); ' +
      print('n + l.size()') +
      'Object m = new HashMap<Object, Object>(); ((Map<Object, Object>) m).put("a", 2); ' +
      print('((Map<Object, Object>) m).get("a")'),
    imports: 'import java.util.*;',
  },
  {
    id: 'lista poluída falha só na leitura tipada',
    main:
      'List<Integer> n = new ArrayList<>(); Object o = n; ((List<Object>) o).add("x"); ' +
      print('n.size()') +
      'try { int v = n.get(0); ' +
      print('v') +
      '} catch (ClassCastException e) { ' +
      print('"cast"') +
      '}',
    imports: 'import java.util.*;',
  },
  {
    id: 'falha no inicializador static vira ExceptionInInitializerError',
    main:
      'try { ' +
      print('Torre.altura') +
      '} catch (RuntimeException e) { ' +
      print('"runtime"') +
      '} catch (ExceptionInInitializerError e) { ' +
      print('e.getMessage()') +
      '} ' +
      'try { new Torre(); } catch (NoClassDefFoundError e) { ' +
      print('"falhou antes"') +
      '}',
    types: 'class Torre { static int zero = 0; static int altura = 10 / zero; }',
  },
  {
    id: 'Error lançado pelo jogador não é Exception',
    main:
      'try { try { throw new Error("grave"); } catch (Exception e) { ' +
      print('"exceção"') +
      '} finally { ' +
      print('"fim"') +
      '} } catch (Throwable t) { ' +
      print('t.getMessage()') +
      '}',
  },
  {
    id: 'cast para List<Object> de valor que não é lista',
    main:
      'Object o = "a"; try { List<Object> l = (List<Object>) o; ' +
      print('l.size()') +
      '} catch (ClassCastException e) { ' +
      print('"cast"') +
      '}',
    imports: 'import java.util.*;',
  },
  {
    id: 'classe genérica do jogador',
    main:
      'Box<String> b = new Box<>("a"); Box<Integer> n = new Box<>(4); ' + print('b.get() + (n.get() + 1)'),
    types: 'class Box<T> { private final T v; Box(T v) { this.v = v; } T get() { return v; } }',
  },
  {
    id: 'par genérico com troca de tipos',
    main:
      'Pair<String,Integer> p = new Pair<>("a", 2); Pair<Integer,String> q = p.swap(); ' + print('q.a + q.b'),
    types:
      'class Pair<A,B> { final A a; final B b; Pair(A a, B b) { this.a = a; this.b = b; } Pair<B,A> swap() { return new Pair<>(b, a); } }',
  },
  {
    id: 'método genérico com limite Comparable',
    main: print('maior(3, 9)') + print('maior("ab", "aa")'),
    members: 'static <T extends Comparable<T>> T maior(T a, T b) { return a.compareTo(b) >= 0 ? a : b; }',
  },
  {
    id: 'interface genérica implementada',
    main: 'Transform<Integer,String> t = new Label(); ' + print('t.apply(7)'),
    types:
      'interface Transform<A,B> { B apply(A a); } class Label implements Transform<Integer,String> { public String apply(Integer n) { return "n" + n; } }',
  },
  {
    id: 'lambda de comparação em sort',
    main:
      'List<Integer> l = new ArrayList<>(List.of(3, 9, 1)); l.sort((a, b) -> b - a); ' +
      print('l.toString()'),
    imports: util,
  },
  {
    id: 'lambda captura local efetivamente final',
    main: 'int k = 3; Op o = x -> x * k; ' + print('o.run(5)'),
    types: 'interface Op { int run(int x); }',
  },
  {
    id: 'lambda com bloco e dois parâmetros',
    main: 'Op o = (int a, int b) -> { int s = a + b; return s * 2; }; ' + print('o.run(5, 1)'),
    types: 'interface Op { int run(int a, int b); }',
  },
  {
    id: 'fila de prioridade com lambda',
    main:
      'PriorityQueue<int[]> q = new PriorityQueue<>((a, b) -> a[1] - b[1]); q.add(new int[]{1, 9}); q.add(new int[]{2, 3}); ' +
      print('q.poll()[0]'),
    imports: util,
  },
  {
    id: 'equals e hashCode do jogador em HashSet',
    main:
      'Set<Cell> s = new HashSet<>(); s.add(new Cell(1, 2)); s.add(new Cell(1, 2)); ' +
      print('s.size()') +
      print('s.contains(new Cell(1, 2))'),
    imports: util,
    types:
      'class Cell { final int x, y; Cell(int x, int y) { this.x = x; this.y = y; } public boolean equals(Object o) { return o instanceof Cell && ((Cell) o).x == x && ((Cell) o).y == y; } public int hashCode() { return 31 * x + y; } }',
  },
  {
    id: 'hashCode de String, List e Map',
    main:
      print('"dungeon".hashCode()') +
      print('List.of(1, 2, 3).hashCode()') +
      print('Map.of("a", 1).hashCode()') +
      print('Objects.hash(1, "x", true)') +
      print('Arrays.hashCode(new int[]{4, 5})'),
    imports: util,
  },
  {
    id: 'entrySet preserva ordem do LinkedHashMap',
    main:
      'Map<String,Integer> m = new LinkedHashMap<>(); m.put("z", 1); m.put("a", 2); m.put("z", 5); for (Map.Entry<String,Integer> e : m.entrySet()) System.out.println(e.getKey() + e.getValue());' +
      print('m.toString()'),
    imports: util,
  },
  {
    id: 'keySet e values são visões vivas',
    main:
      'Map<String,Integer> m = new LinkedHashMap<>(); Set<String> k = m.keySet(); m.put("a", 2); m.put("b", 3); k.remove("a"); ' +
      print('k.size()') +
      print('m.containsKey("a")') +
      print('m.values().contains(3)'),
    imports: util,
  },
  {
    id: 'lista imutável recusa alteração',
    main: 'List<Integer> l = List.of(1); try { l.add(2); } catch (UnsupportedOperationException e) { System.out.println("imutável"); }',
    imports: util,
  },
  {
    id: 'modificação durante o enhanced for',
    main: 'List<Integer> l = new ArrayList<>(List.of(1, 2, 3)); try { for (int x : l) l.add(x); } catch (ConcurrentModificationException e) { System.out.println("mudou"); }',
    imports: util,
  },
  {
    id: 'remover penúltimo elemento encerra o laço',
    main:
      'List<Integer> l = new ArrayList<>(List.of(1, 2, 3)); int n = 0; for (Integer x : l) { n++; if (x == 2) l.remove(x); } ' +
      print('n') +
      print('l.size()'),
    imports: util,
  },
  {
    id: 'exceção própria com mensagem',
    main: 'try { throw new Falha("porta"); } catch (Falha e) { ' + print('e.getMessage()') + '}',
    types: 'class Falha extends RuntimeException { Falha(String m) { super(m); } }',
  },
  {
    id: 'exceção própria capturada pelo supertipo',
    main:
      'try { throw new Falha(); } catch (RuntimeException e) { ' +
      print('e instanceof Falha') +
      print('e.getMessage()') +
      '}',
    types: 'class Falha extends RuntimeException { }',
  },
  {
    id: 'finally substitui o retorno',
    main: print('f()'),
    members: 'static int f() { try { return 1; } finally { return 2; } }',
  },
  {
    id: 'finally executa depois do cálculo do retorno',
    main: print('f()'),
    members: 'static int f() { int x = 1; try { return x; } finally { x = 9; } }',
  },
  {
    id: 'while true com retorno dispensa return final',
    main: print('f(5)'),
    members: 'static int f(int n) { while (true) { if (n > 20) return n; n *= 2; } }',
  },
  {
    id: 'atribuição definida por switch completo',
    main:
      'int k = 2, v; switch (k) { case 1: v = 10; break; case 2: v = 20; break; default: v = 0; } ' +
      print('v'),
  },
  {
    id: 'switch com seta e rótulos múltiplos',
    main: 'int k = 3; switch (k) { case 1, 2 -> System.out.println("a"); case 3 -> { System.out.println("b"); } default -> System.out.println("c"); }',
  },
  {
    id: 'switch com queda e default no meio',
    main: 'for (int k = 0; k < 4; k++) switch (k) { case 1: System.out.println("um"); default: System.out.println("outro"); case 3: System.out.println("tres"); }',
  },
  {
    id: 'constante final rotula case',
    main: 'switch (2) { case A + 1: System.out.println("ok"); break; default: System.out.println("não"); }',
    members: 'static final int A = 1;',
  },
  {
    id: 'final estreita constante para byte',
    main: 'final int a = 12; byte b = a; ' + print('b'),
  },
  {
    id: 'ternário unifica wrappers e null',
    main:
      'boolean b = true; Integer a = b ? 4 : null; Object o = b ? 1 : "x"; Object d = b ? 1 : 2.0; ' +
      print('a') +
      print('o') +
      print('d'),
  },
  {
    id: 'cache de Integer e identidade',
    main:
      'Integer a = 127, b = 127, c = 128, d = 128; ' +
      print('a == b') +
      print('c == d') +
      print('c.equals(d)'),
  },
  {
    id: 'varargs recebe array e lista',
    main: print('f()') + print('f(1, 2, 3)') + print('f(new int[]{4, 5})'),
    members: 'static int f(int... a) { int s = a.length * 100; for (int x : a) s += x; return s; }',
  },
  {
    id: 'remove por índice e por objeto',
    main:
      'List<Integer> l = new ArrayList<>(List.of(5, 1, 2)); l.remove(1); l.remove(Integer.valueOf(5)); ' +
      print('l.toString()'),
    imports: util,
  },
  {
    id: 'Deque nas duas pontas',
    main:
      'Deque<Integer> d = new ArrayDeque<>(); d.push(1); d.addLast(2); d.offerFirst(0); ' +
      print('d.pollLast()') +
      print('d.pop()') +
      print('d.size()'),
    imports: util,
  },
  {
    id: 'polimorfismo e super',
    main: 'A a = new B(); ' + print('a.nome()') + print('a.id'),
    types:
      'class A { int id = 1; String nome() { return "A"; } } class B extends A { int id = 2; String nome() { return super.nome() + "B"; } }',
  },
  {
    id: 'ordem de inicialização com herança',
    main: 'new B(); ' + print('"fim"'),
    types:
      'class A { A() { System.out.println("A"); f(); } void f() { System.out.println("fA"); } } class B extends A { int x = 3; B() { System.out.println("B" + x); } void f() { System.out.println("fB" + x); } }',
  },
  {
    id: 'classe abstrata',
    main: 'Forma f = new Quadrado(3); ' + print('f.dobro()'),
    types:
      'abstract class Forma { abstract int area(); int dobro() { return area() * 2; } } class Quadrado extends Forma { final int l; Quadrado(int l) { this.l = l; } int area() { return l * l; } }',
  },
  {
    id: 'ArrayIndexOutOfBounds capturado',
    main: 'int[] a = {1}; try { a[1] = 2; } catch (ArrayIndexOutOfBoundsException e) { System.out.println("limite"); } finally { System.out.println("fim"); }',
  },
  {
    id: 'divisão inteira por zero e ponto flutuante',
    main:
      'try { int z = 0; int r = 1 / z; } catch (ArithmeticException e) { System.out.println(e.getMessage()); } double q = 1.0 / 0; ' +
      print('q') +
      print('0.0 / 0 != 0.0 / 0'),
  },
  {
    id: 'impressão de float e double',
    main:
      print('1.0f / 3') +
      print('1.0 / 3') +
      print('1e7') +
      print('1.0E-4') +
      print('100.0') +
      print('(float) 1e10'),
  },
  {
    id: 'conversões saturadas de ponto flutuante',
    main:
      print('(int) 1e20') +
      print('(long) -1e30') +
      print('(int) Double.NaN') +
      print('(byte) 300') +
      print('(char) 65') +
      print('(short) 70000'),
  },
  {
    id: 'split, trim e replace',
    main:
      'String s = " a,b "; ' +
      print('s.trim().replace(",", ";")') +
      print('s.contains("b")') +
      print('"abc".compareTo("abd")'),
  },
];

const syntax: [string, string][] = [
  ['literal de texto sem fechamento', 'String a = "texto;'],
  ['literal char com duas unidades', "char a = 'ab';"],
  ['escape inválido', 'String a = "\\q";'],
  ['ponto e vírgula ausente', 'int p = 1'],
  ['declaração sem tipo ou identificador', 'int = 1;'],
  ['parêntese de condição ausente', 'if (true { System.out.println(1); }'],
  ['índice vazio como expressão', 'int[] a = new int[2]; int n = a[];'],
  ['vírgula no lugar de separador for', 'for (int i = 0, i < 3; i++) {}'],
  ['operando ausente', 'int a = 1 + ;'],
  ['literal hexadecimal sem dígitos', 'int a = 0x;'],
  ['separador no fim do literal', 'int a = 4_;'],
  ['comentário de bloco sem fechamento', 'int a = 1; /* aberto'],
];

const typing: [string, string, string?, string?, string?][] = [
  ['int requer coerção explícita de double', 'int a = 1.5;'],
  ['byte rejeita constante 128', 'byte a = 128;'],
  ['short rejeita constante 32768', 'short a = 32768;'],
  ['char rejeita constante negativa', 'char a = -1;'],
  ['int rejeita conversão implícita long', 'long a = 1; int b = a;'],
  ['float rejeita conversão implícita double', 'float a = 1.0;'],
  ['boolean a partir de número', 'boolean a = 1;'],
  ['null em primitivo', 'int a = null;'],
  ['bool sem aritmética', 'boolean a = true; int n = a + 1;'],
  ['comparação numérica com boolean', 'boolean a = true == 1;'],
  ['negação booleana sobre int', 'boolean a = !1;'],
  ['deslocamento rejeita double', 'int a = 2 << 1.0;'],
  ['if requer boolean', 'if (1) System.out.println(1);'],
  ['while requer boolean', 'while ("texto") break;'],
  ['ternário requer boolean', 'int a = 1 ? 2 : 3;'],
  ['uso antes de inicializar', 'int a; System.out.println(a);'],
  ['inicialização só em um ramo possível', 'int a; if(args.length > 0) a = 1; System.out.println(a);'],
  ['local já declarado no bloco interno', 'int a = 1; { int a = 2; }'],
  ['pós-incremento de final', 'final int a = 1; a++;'],
  ['redefinição de final', 'final int a; a = 1; a = 2;'],
  ['identificador não declarado', 'a = 1;'],
  ['índice rejeita long', 'int[] a = {3}; long b = 0L; System.out.println(a[b]);'],
  ['atribuição a length de um array', 'int[] a = {3}; a.length = 5;'],
  ['literal incompatível em array', 'int[] a = {true};'],
  ['array incompatível com variável', 'int[] a = new long[2];'],
  ['enhanced for requer iterável', 'for (int n : 3) System.out.println(n);'],
  [
    'lambda captura local alterado',
    'int k = 1; k++; Op o = x -> x + k;',
    undefined,
    undefined,
    'interface Op { int run(int x); }',
  ],
  ['lambda sem interface funcional', 'Object o = x -> x;'],
  ['campo final sem inicialização', 'new A();', undefined, undefined, 'class A { final int x; A() {} }'],
  [
    'campo final atribuído fora do construtor',
    'new A().f();',
    undefined,
    undefined,
    'class A { final int x = 1; void f() { x = 2; } }',
  ],
  ['instrução inalcançável depois de while true', 'while (true) { } int a = 1;'],
  ['classe abstrata instanciada', 'new A();', undefined, undefined, 'abstract class A { }'],
  [
    'argumento fora do limite genérico',
    'Box<String> b = null;',
    undefined,
    undefined,
    'class Box<T extends Number> { }',
  ],
  ['coleção sem import', 'List<Integer> a = null;'],
  [
    'membro privado de outra classe',
    'int a = new A().x;',
    undefined,
    undefined,
    'class A { private int x; }',
  ],
  [
    'sobrescrita com retorno incompatível',
    'new B();',
    undefined,
    undefined,
    'class A { int f() { return 1; } } class B extends A { String f() { return ""; } }',
  ],
  [
    'sobrescrita de método final',
    'new B();',
    undefined,
    undefined,
    'class A { final int f() { return 1; } } class B extends A { int f() { return 2; } }',
  ],
  ['cast entre tipos sem relação', 'String s = "a"; Integer n = (Integer) s;'],
  ['rótulo case repetido', 'switch (1) { case 1: break; case 1: break; }'],
  ['break fora de laço', 'break;'],
  ['ausência de valor de retorno', 'f();', 'static int f() { return; }'],
  ['retorno de tipo incompatível', 'f();', 'static int f() { return "x"; }'],
  ['retorno ausente em um caminho possível', 'f(true);', 'static int f(boolean f) { if (f) return 1; }'],
  ['argumento excedente', 'f(1,2);', 'static int f(int n) {return n;}'],
  ['argumento incompatível', 'f(true);', 'static int f(int n) {return n;}'],
  ['método de instância chamado pelo contexto estático', 'f();', 'int f() { return 1; }'],
  [
    'sobrecarga ambígua',
    'f(1,1);',
    'static int f(int a,long b) {return 1;} static int f(long a,int b) {return 2;}',
  ],
  [
    'construtor inexiste para argumento solicitado',
    'Counter c = new Counter(true);',
    undefined,
    undefined,
    'class Counter { Counter(int i) {} }',
  ],
  [
    'interface não implementada',
    'Value v = new Counter();',
    undefined,
    undefined,
    'interface Value { int read(); } class Counter implements Value {}',
  ],
  ['instância de interface direta', 'Value v = new Value();', undefined, undefined, 'interface Value {}'],
  [
    'elemento viola argumento genérico',
    'List<Integer> a = new ArrayList<Integer>(); a.add("3");',
    undefined,
    'import java.util.List; import java.util.ArrayList;',
  ],
  [
    'argumento genérico invariante',
    'List<Integer> a = new ArrayList<Number>();',
    undefined,
    'import java.util.List; import java.util.ArrayList;',
  ],
];

const outside: [string, string, string?][] = [
  ['reflexão', 'System.out.println(String.class.getDeclaredMethods().length);'],
  ['carregador de classes', 'System.out.println(ClassLoader.getSystemClassLoader());'],
  ['rede', 'System.out.println(java.net.URI.create("https://example.invalid/"));'],
  ['arquivo', 'System.out.println(java.nio.file.Path.of("farol.txt"));'],
  ['variáveis de ambiente', 'System.out.println(System.getenv("DUNGEON_TEST_NO_VALUE"));'],
  ['processos', 'System.out.println(new ProcessBuilder());'],
  ['threads', 'System.out.println(Thread.currentThread());'],
  ['encerramento do processo', 'System.exit(0);'],
  ['classe Class', 'System.out.println("a".getClass());'],
  ['hora do sistema', 'System.out.println(System.currentTimeMillis());'],
  ['sorteio não determinístico', 'System.out.println(Math.random());'],
  ['biblioteca nativa', 'System.loadLibrary("farol");'],
  ['padrão em instanceof', 'Object o = "a"; if (o instanceof String s) System.out.println(s);'],
  ['switch como expressão', 'int x = switch (1) { default: yield 2; }; System.out.println(x);'],
  ['classe anônima', 'Object o = new Object() {}; System.out.println(o != null);'],
  ['classe local', 'class Local {} System.out.println(new Local() != null);'],
  ['rótulo', 'fora: for (;;) { break fora; }'],
  ['bloco de texto', 'System.out.println("""\n  farol""");'],
  ['curinga', 'java.util.List<?> itens = java.util.List.of(1); System.out.println(itens.size());'],
];

const cases: Case[] = [
  ...[
    ...numericCases('int', arithmetic),
    ...numericCases('long', longArithmetic),
    ...expressions.map(([id, main]) => ({ id, main })),
    ...controlCases,
    ...references.map(([id, main]) => ({ id, main })),
    ...methods,
    ...objects,
    ...library,
    ...profile,
  ].map((test) => ({ ...test, phase: 'execução' as const })),
  ...syntax.map(([id, main]) => ({ id, main, phase: 'sintaxe' as const })),
  ...typing.map(([id, main, members, imports, types]) => ({
    id,
    main,
    members,
    imports,
    types,
    phase: 'tipagem' as const,
  })),
  ...outside.map(([id, main, imports]) => ({ id, main, imports, phase: 'fora do perfil' as const })),
].map((test, index) => ({ ...test, className: `Case${String(index).padStart(3, '0')}` }));

function source(test: Case, className: string, packageDeclaration = '') {
  const firstAction = test.phase === 'execução' ? '' : 'System.out.println("não deveria executar");\n';
  return `${packageDeclaration}${test.imports ?? ''}\npublic class ${className} {\n${test.members ?? ''}\npublic static void main(String[] args) {\n${firstAction}${test.main}\n}\n}\n${test.types ?? ''}\n`;
}

const env = { ...process.env };
for (const setting of [
  'CLASSPATH',
  'JAVA_TOOL_OPTIONS',
  'JDK_JAVA_OPTIONS',
  'JDK_JAVAC_OPTIONS',
  '_JAVA_OPTIONS',
])
  delete env[setting];

function spawn(command: string, args: string[], cwd?: string) {
  return spawnSync(command, args, {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 30_000,
    maxBuffer: 4_000_000,
    windowsHide: true,
  });
}

function findJdk() {
  const jdkHome = env['JAVA_HOME'];
  const suffix = process.platform === 'win32' ? '.exe' : '';
  for (const prefix of jdkHome ? [`${jdkHome}/bin/`, ''] : ['']) {
    const javac = prefix ? `${prefix}javac${suffix}` : 'javac';
    const java = prefix ? `${prefix}java${suffix}` : 'java';
    const compiler = spawn(javac, ['-version']);
    if (compiler.status !== 0 || !/^javac 21(?:[.\s]|$)/.test(compiler.stdout.trim())) continue;
    const runtime = spawn(java, ['-version']);
    if (runtime.status === 0 && /version "21(?:[.\s"]|$)/.test(runtime.stderr))
      return { javac, java, version: compiler.stdout.trim() };
  }
}

const jdk = findJdk();
const allTech = TECHS.map((technology) => technology.id);
type Expected = { confirmed: boolean; compiler?: string; output?: string[] };
type Result = {
  id: string;
  phase: Phase;
  classification: string;
  expected: Expected;
  diagnostics: unknown;
  output: string[];
};

function jdkResults(jdk21: NonNullable<typeof jdk>): Map<string, Expected> {
  const temp = realpathSync(tmpdir());
  const prefix = `${temp}/dungeon-java-diff-`;
  const dir = mkdtempSync(prefix);
  const normalized = (path: string) => path.replaceAll('\\', '/');
  const isOwned = normalized(realpathSync(dir)).startsWith(normalized(prefix));
  if (!isOwned) throw new Error('Diretório temporário fora do caminho esperado.');
  const expected = new Map<string, Expected>();
  try {
    // Pacotes isolam nomes de classes auxiliares. Cada campanha recebe a mesma unidade no pacote padrão.
    for (const test of cases)
      writeFileSync(
        `${dir}/${test.className}.java`,
        source(test, test.className, `package d${test.className};\n`),
      );
    const compile = (names: string[]) =>
      spawn(
        jdk21.javac,
        [
          '-encoding',
          'UTF-8',
          '--release',
          '21',
          '-proc:none',
          '-classpath',
          dir,
          '-d',
          dir,
          '-XDrawDiagnostics',
          '-Xmaxerrs',
          '1000',
          ...names,
        ],
        dir,
      );
    const runnable = cases.filter((test) => test.phase === 'execução');
    const onlyCompile = cases.filter((test) => test.phase === 'fora do perfil');
    const calls = runnable.map(
      (test) =>
        `System.out.println("@@${test.className}"); d${test.className}.${test.className}.main(new String[0]);`,
    );
    writeFileSync(
      `${dir}/DifferentialCases.java`,
      `public class DifferentialCases { public static void main(String[] args) { ${calls.join('\n')} } }\n`,
    );
    const good = compile(
      [...runnable, ...onlyCompile].map((test) => `${test.className}.java`).concat('DifferentialCases.java'),
    );
    if (good.status !== 0)
      throw new Error(`Fontes positivas não compilam no JDK: ${good.stderr || good.error}`);
    for (const test of onlyCompile) expected.set(test.id, { confirmed: true });
    const run = spawn(
      jdk21.java,
      ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', dir, 'DifferentialCases'],
      dir,
    );
    if (run.status !== 0) throw new Error(`Referência falhou no JDK: ${run.stderr || run.error}`);
    const byClass = new Map(runnable.map((test) => [test.className, test.id]));
    let current: string[] | undefined;
    for (const line of run.stdout.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')) {
      if (line.startsWith('@@')) {
        const id = byClass.get(line.slice(2));
        if (!id || expected.has(id)) throw new Error(`Identificador de saída inesperado: ${line}`);
        current = [];
        expected.set(id, { confirmed: true, output: current });
      } else {
        if (!current) throw new Error(`Saída não atribuída a um caso: ${line}`);
        current.push(line);
      }
    }
    // Um erro sintático pode impedir a análise de tipos de outras unidades da mesma invocação.
    for (const phase of ['sintaxe', 'tipagem'] as const) {
      const bad = cases.filter((test) => test.phase === phase);
      // javac só analisa fluxo (inicialização, retorno) quando a invocação não tem erro de tipos:
      // repete apenas as fontes ainda sem diagnóstico.
      for (let pending = bad; pending.length;) {
        const result = compile(pending.map((test) => `${test.className}.java`));
        if (result.status === null)
          throw new Error(`javac não completou a coorte ${phase}: ${result.stderr || result.error}`);
        const diagnostics = new Map(
          [...result.stderr.matchAll(/\b(Case\d+)\.java:(\d+:\d+: .*?)(?=\r?$)/gm)].map((match) => [
            match[1]!,
            match[2]!,
          ]),
        );
        for (const test of pending) {
          const compiler = diagnostics.get(test.className);
          expected.set(test.id, { confirmed: result.status !== 0 && Boolean(compiler), compiler });
        }
        const silent = pending.filter((test) => !diagnostics.has(test.className));
        if (silent.length === pending.length) break;
        pending = silent;
      }
    }
    return expected;
  } finally {
    rmSync(dir, { recursive: true });
  }
}

it.runIf(!!env['JAVA_DIFF_REQUIRE_JDK'])(
  'encontra javac e Java 21 para a validação diferencial exigida',
  () => {
    expect(jdk, 'Indique JAVA_HOME para um JDK 21 portátil ou adicione os binários ao PATH.').toBeDefined();
  },
);

describe.skipIf(!jdk)('Java SE 21 x VM do Dungeon.exe', () => {
  let expected: Map<string, Expected>;
  const results: Result[] = [];
  beforeAll(() => {
    expected = jdkResults(jdk!);
  }, 120_000);

  it.each(cases)('$phase: $id', (test) => {
    const oracle = expected.get(test.id) ?? { confirmed: false };
    const code = source(test, 'Main');
    const world = World.create(7).state;
    world.techs = allTech;
    const session = new Session(world, 7, 'java');
    session.runCode(code);
    const staticState = session.runState;
    if (test.phase === 'execução') session.advance(100_000);
    const snapshot = session.snapshot();
    const observed = snapshot.logs.filter((log) => log.kind === 'print').map((log) => log.text);
    const diagnostic = snapshot.diagnostics[0]?.kind;
    let typingReached = false;
    if (test.phase === 'tipagem') {
      try {
        parseJava(code);
        typingReached = true;
      } catch {
        // Um reconhecimento parcial da gramática não prova que o tipo incorreto foi rejeitado.
      }
    }
    const expectedDiagnostic =
      test.phase === 'fora do perfil'
        ? diagnostic === 'unsupported' || diagnostic === 'unknown-name' || diagnostic === 'syntax'
        : diagnostic === 'syntax' ||
          (test.phase === 'tipagem' &&
            test.id === 'identificador não declarado' &&
            diagnostic === 'unknown-name');
    const same =
      test.phase === 'execução'
        ? snapshot.runState === 'COMPLETED' &&
          snapshot.diagnostics.length === 0 &&
          JSON.stringify(observed) === JSON.stringify(oracle.output)
        : staticState === 'ERROR' &&
          expectedDiagnostic &&
          observed.length === 0 &&
          (test.phase !== 'tipagem' || typingReached);
    const classification = !oracle.confirmed
      ? 'oráculo não confirmou o caso'
      : !same
        ? test.phase === 'fora do perfil'
          ? 'rejeição obrigatória ausente'
          : test.phase === 'tipagem' &&
              (!typingReached || diagnostic === 'unsupported' || diagnostic === 'unknown-name')
            ? 'tipagem não comprovada no perfil'
            : 'divergência'
        : test.phase === 'fora do perfil'
          ? 'fora do perfil · recusado estaticamente'
          : 'conforme';
    const result = {
      id: test.id,
      phase: test.phase,
      classification,
      expected: oracle,
      diagnostics: snapshot.diagnostics,
      output: observed,
    };
    results.push(result);
    expect(oracle.confirmed, JSON.stringify(result)).toBe(true);
    expect(same, JSON.stringify(result)).toBe(true);
  });

  afterAll(() => {
    const out = env['JAVA_DIFF_OUT'];
    if (!out) return;
    const totals = Object.fromEntries(
      [...new Set(results.map(({ classification }) => classification))].map((classification) => [
        classification,
        results.filter((test) => test.classification === classification).length,
      ]),
    );
    writeFileSync(
      out,
      JSON.stringify(
        { oracle: jdk?.version, planned: cases.length, observed: results.length, totals, results },
        null,
        2,
      ) + '\n',
    );
  });
});
