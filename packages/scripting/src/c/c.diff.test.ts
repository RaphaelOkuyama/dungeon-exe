import { describe, expect, it } from 'vitest';
import { runC } from './harness';

/**
 * Oráculo diferencial: cada programa roda na VM C do jogo e, com C_CC=<gcc|clang|tcc>, num compilador real (só dev).
 * Sem compilador, a saída esperada de cada caso (calculada à mão) confere a VM.
 * Casos 'ub …' têm comportamento indefinido: a VM precisa falhar com erro de execução; o compilador real é ignorado.
 */
type NodeApis = {
  'node:child_process': {
    spawnSync(
      file: string,
      args: string[],
      options: { cwd: string; encoding: 'utf8'; timeout: number },
    ): { status: number | null; stdout: string; stderr: string };
  };
  'node:fs': {
    mkdtempSync(prefix: string): string;
    writeFileSync(file: string, data: string): void;
    rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
  };
  'node:os': { tmpdir(): string };
};
const node = <K extends keyof NodeApis>(name: K) =>
  (process as unknown as { getBuiltinModule(name: K): NodeApis[K] }).getBuiltinModule(name);

const HEAD =
  '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <limits.h>\n#include <stdbool.h>\n';
const main = (body: string, members = '') =>
  `${HEAD}${members ? '\n' + members + '\n' : ''}\nint main(void) {\n${body}\n    return 0;\n}\n`;

interface Case {
  code: string;
  /** Saída esperada (stdout sem o \n final) ou, para 'ub', trecho da mensagem de erro. */
  out: string;
}

// ---------- casos gerados: aritmética inteira ----------
const INT_MIN = -(2n ** 31n),
  INT_MAX = 2n ** 31n - 1n;
const tdiv = (a: bigint, b: bigint) => a / b; // BigInt trunca em direção a zero, como C
function intCase(a: bigint, b: bigint, op: string): string | null {
  switch (op) {
    case '+':
      return String(a + b);
    case '-':
      return String(a - b);
    case '*':
      return String(a * b);
    case '/':
      return String(tdiv(a, b));
    case '%':
      return String(a % b);
    case '&':
      return String(BigInt.asIntN(32, a & b));
    case '|':
      return String(BigInt.asIntN(32, a | b));
    case '^':
      return String(BigInt.asIntN(32, a ^ b));
    case '<':
      return a < b ? '1' : '0';
    case '==':
      return a === b ? '1' : '0';
    case '>=':
      return a >= b ? '1' : '0';
  }
  return null;
}
const generated: Record<string, Case> = {};
for (const [a, b] of [
  [7n, 3n],
  [-7n, 3n],
  [7n, -3n],
  [-7n, -3n],
  [INT_MAX, 2n],
  [INT_MIN, 3n],
] as const)
  for (const op of ['+', '-', '*', '/', '%', '&', '|', '^', '<', '==', '>=']) {
    const expected = intCase(a, b, op)!;
    const overflow =
      !['<', '==', '>='].includes(op) && (BigInt(expected) > INT_MAX || BigInt(expected) < INT_MIN);
    const lit = (v: bigint) => (v === INT_MIN ? '(-2147483647 - 1)' : String(v));
    generated[`${overflow ? 'ub ' : ''}int ${a} ${op} ${b}`] = {
      code: main(`    int a = ${lit(a)}, b = ${lit(b)};\n    printf("%d\\n", a ${op} b);`),
      out: overflow ? 'Estouro de int' : expected,
    };
  }
const U32 = 2n ** 32n;
for (const [a, b] of [
  [7n, 3n],
  [3n, 7n],
  [U32 - 1n, 2n],
] as const)
  for (const op of ['+', '-', '*', '/', '%', '>>', '<']) {
    const r =
      op === '+'
        ? a + b
        : op === '-'
          ? a - b
          : op === '*'
            ? a * b
            : op === '/'
              ? a / b
              : op === '%'
                ? a % b
                : op === '>>'
                  ? a >> b
                  : a < b
                    ? 1n
                    : 0n;
    generated[`unsigned ${a} ${op} ${b}`] = {
      code: main(`    unsigned a = ${a}u, b = ${b}u;\n    printf("%u\\n", a ${op} b);`),
      out: String(((r % U32) + U32) % U32),
    };
  }

// ---------- casos escritos à mão ----------
const handwritten: Record<string, Case> = {
  'conversões e promoções': {
    code: main(`    char c = 200;
    unsigned char uc = 200;
    printf("%d %d\\n", c, uc);
    printf("%d %d\\n", -1 < 0u, -1L < 0u);
    printf("%zu %zu %zu %zu %zu %zu\\n", sizeof(char), sizeof(short), sizeof(int), sizeof(long), sizeof(long long), sizeof(void *));
    unsigned int x = 4294967295u;
    x++;
    printf("%u\\n", x);
    printf("%d %d\\n", (int)3.99, (int)-3.99);
    short s = 40000;
    printf("%d\\n", s);
    unsigned long ul = -1;
    printf("%lu\\n", ul);
    printf("%d %u\\n", 'A' + 1, 1u - 2u);`),
    out: '-56 200\n0 1\n1 2 4 8 8 8\n0\n3 -3\n-25536\n18446744073709551615\n66 4294967295',
  },
  'usual arithmetic conversions': {
    code: main(`    long l = -1;
    unsigned int u = 1;
    printf("%d\\n", l < u);
    unsigned long ul = 1;
    printf("%d\\n", -1 < ul);
    long long ll = -1;
    printf("%d\\n", ll < ul);
    unsigned short us = 65535;
    printf("%d\\n", (unsigned)us * us > 0);
    printf("%d %d\\n", (unsigned char)255 + 1, (signed char)127 + 1);`),
    out: '1\n0\n0\n1\n256 128',
  },
  'truncamento com sinal': {
    code: main(`    int big = 300;
    signed char sc = big;
    short sh = 70000;
    int i = 4294967295u;
    long l = 18446744073709551615ul;
    printf("%d %d %d %ld\\n", sc, sh, i, l);`),
    out: '44 4464 -1 -1',
  },
  deslocamentos: {
    code: main(`    int x = -16;
    unsigned u = 0x80000000u;
    printf("%d %d %u %u\\n", x >> 2, 1 << 30, u >> 31, u << 1);
    long l = 1L << 40;
    printf("%ld %lx\\n", l, l);`),
    out: '-4 1073741824 1 0\n1099511627776 10000000000',
  },
  bits: {
    code: main(`    unsigned v = 0xF0F0u;
    printf("%x %x %x %x\\n", v & 0xFF, v | 1, v ^ 0xFFFF, ~v);
    int n = 0;
    for (unsigned t = 0xB5u; t; t &= t - 1) n++;
    printf("%d\\n", n);`),
    out: 'f0 f0f1 f0f ffff0f0f\n5',
  },
  'ponto flutuante': {
    code: main(`    double d = 0.1 + 0.2;
    float f = 0.1f;
    printf("%.17g %.10f %d\\n", d, f, d == 0.3);
    printf("%f %f\\n", 7.0 / 2, (double)(7 / 2));
    float third = 1.0f / 3;
    printf("%.9g %.17g\\n", third, 1.0 / 3);
    printf("%g %g %g\\n", 1e308 * 10, -1e308 * 10, 0.0 / 1);`),
    out: '0.30000000000000004 0.1000000015 0\n3.500000 3.000000\n0.333333343 0.33333333333333331\ninf -inf 0',
  },
  'printf inteiros': {
    code: main(`    printf("[%5d|%-5d|%05d|%+d|% d|%x|%#o|%#X|%.3d|%5.2d]\\n", 42, 42, 42, 42, 42, 255, 8, 255, 7, 3);
    printf("[%ld|%lld|%lu|%hhd|%hu|%zu|%c|%5c|%-3c|]\\n", -5L, 123456789012LL, 4000000000UL, 300, 70000, sizeof(int), 'x', 'y', 'z');
    printf("[%*d|%-*d|%.*f]\\n", 4, 7, 3, 8, 2, 3.14159);`),
    out: '[   42|42   |00042|+42| 42|ff|010|0XFF|007|   03]\n[-5|123456789012|4000000000|44|4464|4|x|    y|z  |]\n[   7|8  |3.14]',
  },
  'printf ponto flutuante': {
    code: main(`    printf("%.2f %.0f %.0f %.0f %e %g %g %g\\n", 0.125, 0.5, 1.5, 2.5, 0.0, 100000.0, 1000000.0, 1e-5);
    printf("%f %.3e %G %.10g %g\\n", 1.0 / 3, 123456.789, 1e-10, 2.0 / 3, 123456789.0);
    printf("%8.3f|%-8.2f|%+.1f|%08.2f|%#.0f|%#g\\n", 3.14159, 2.5, 1.25, -1.5, 3.0, 1.5);
    printf("%g %g %g %g\\n", 0.0001, 0.00001234, 123.456, 1e15);
    printf("%.3g %.0e %e\\n", 0.0009999, 15.0, -123.456);`),
    out:
      '0.12 0 2 2 0.000000e+00 100000 1e+06 1e-05\n' +
      '0.333333 1.235e+05 1E-10 0.6666666667 1.23457e+08\n' +
      '   3.142|2.50    |+1.2|-0001.50|3.|1.50000\n' +
      '0.0001 1.234e-05 123.456 1e+15\n' +
      '0.001 2e+01 -1.234560e+02',
  },
  'printf textos': {
    code: main(`    printf("[%s|%10s|%-4s|%.2s|%c|%%]\\n", "ab", "cd", "e", "xyz", 'Q');
    char buf[32];
    int n = sprintf(buf, "%d-%s-%.1f", 12, "ab", 0.25);
    printf("%s %d\\n", buf, n);
    char small[5];
    int m = snprintf(small, sizeof small, "%s", "abcdefgh");
    printf("%s %d\\n", small, m);
    puts("linha");
    putchar('o');
    putchar('k');
    putchar('\\n');
    printf("acentuação: %s\\n", "olá");`),
    out: '[ab|        cd|e   |xy|Q|%]\n12-ab-0.2 9\nabcd 8\nlinha\nok\nacentuação: olá',
  },
  'arrays e ponteiros': {
    code: main(
      `    printf("%d %d %td\\n", *pg, pg[1], pg - g);
    int a[5] = {1, 2, 3};
    int *p = a;
    p += 2;
    *p = 30;
    printf("%d %d %d %d\\n", a[2], *(a + 1), p[-1], a[4]);
    printf("%zu %zu\\n", sizeof a, sizeof p);
    int *end = a + 5;
    int sum = 0;
    for (int *q = a; q < end; q++) sum += *q;
    printf("%d %d\\n", sum, (int)(end - a));
    int x = 5;
    int *px = &x;
    int **ppx = &px;
    **ppx = 9;
    printf("%d\\n", x);`,
      'int g[3] = {1, 2, 3};\nint *pg = &g[1];',
    ),
    out: '2 3 1\n30 2 2 0\n20 8\n33 5\n9',
  },
  'arrays multidimensionais': {
    code: main(`    int m[2][3] = {{1, 2, 3}, {4, 5, 6}};
    int flat[2][2] = {1, 2, 3, 4};
    printf("%d %d %zu %zu\\n", m[1][2], flat[1][0], sizeof m, sizeof m[0]);
    int sum = 0;
    for (int i = 0; i < 2; i++)
        for (int j = 0; j < 3; j++) sum += m[i][j] * (i + 1);
    int (*row)[3] = m + 1;
    printf("%d %d %d\\n", sum, (*row)[0], row[0][2]);
    char grid[3][4] = {"abc", "de", "f"};
    printf("%s %s %s %d\\n", grid[0], grid[1], grid[2], grid[1][3]);`),
    out: '6 3 24 12\n36 4 6\nabc de f 0',
  },
  structs: {
    code: main(
      `    struct P p = {1, 2};
    struct P q = p;
    q.x = 10;
    struct P *pp = &p;
    pp->y += 5;
    printf("%d %d %d %d\\n", p.x, p.y, q.x, q.y);
    struct R r = {{0, 0}, {3, 4}};
    printf("%d %zu %zu\\n", area(r), sizeof(struct P), sizeof(struct R));
    struct Mixed m = {'a', 1.5, 7};
    printf("%zu %c %.1f %d\\n", sizeof m, m.c, m.d, m.i);
    struct P arr[3] = {{1, 1}, [2] = {.y = 9}};
    printf("%d %d %d\\n", arr[0].x, arr[1].x, arr[2].y);
    struct P moved = shift(p, 3);
    printf("%d %d\\n", moved.x, moved.y);`,
      `struct P { int x, y; };
struct R { struct P a, b; };
struct Mixed { char c; double d; int i; };
int area(struct R r) { return (r.b.x - r.a.x) * (r.b.y - r.a.y); }
struct P shift(struct P p, int d) { p.x += d; p.y += d; return p; }`,
    ),
    out: '1 7 10 2\n12 8 16\n24 a 1.5 7\n1 0 9\n4 10',
  },
  'unions e enums': {
    code: main(
      `    union U u;
    u.i = 0x01020304;
    printf("%d %d %zu\\n", u.b[0], u.b[3], sizeof u);
    enum Color c = BLUE;
    printf("%d %d %d %d\\n", RED, GREEN, c, c == 6);
    enum Color all[] = {RED, GREEN, BLUE};
    printf("%zu\\n", sizeof all / sizeof all[0]);`,
      'union U { int i; unsigned char b[4]; };\nenum Color { RED, GREEN = 5, BLUE };',
    ),
    out: '4 1 4\n0 5 6 1\n3',
  },
  typedef: {
    code: main(
      `    Point p = {3, 4};
    Vec v = {p, p};
    Op f = add;
    printf("%d %d %d\\n", p.x + p.y, v.a.y, f(2, 3));
    Byte b = 255;
    b++;
    printf("%d\\n", b);`,
      `typedef struct { int x, y; } Point;
typedef struct { Point a, b; } Vec;
typedef int (*Op)(int, int);
typedef unsigned char Byte;
int add(int a, int b) { return a + b; }`,
    ),
    out: '7 4 5\n0',
  },
  strings: {
    code: main(`    char s[] = "hello";
    s[0] = 'H';
    printf("%s %zu %zu\\n", s, sizeof s, strlen(s));
    char buf[32];
    strcpy(buf, "abc");
    strcat(buf, "def");
    strncat(buf, "ghijk", 2);
    printf("%s %zu\\n", buf, strlen(buf));
    printf("%d %d %d\\n", strcmp("abc", "abd") < 0, strcmp("b", "a") > 0, strcmp("x", "x"));
    printf("%d %d\\n", strncmp("abcx", "abcy", 3), strncmp("abcx", "abcy", 4) < 0);
    printf("%s %s\\n", strchr("banana", 'n'), strstr("banana", "nan"));
    printf("%d\\n", strchr("abc", 'z') == NULL);
    char t[8];
    strncpy(t, "hi", sizeof t);
    printf("%s %d\\n", t, t[7]);
    const char *w = "texto";
    int n = 0;
    while (*w++) n++;
    printf("%d\\n", n);`),
    out: 'Hello 6 5\nabcdefgh 8\n1 1 0\n0 1\nnana nana\n1\nhi 0\n5',
  },
  memória: {
    code: main(`    int src[4] = {1, 2, 3, 4};
    int dst[4];
    memcpy(dst, src, sizeof src);
    memmove(src + 1, src, 3 * sizeof(int));
    printf("%d %d %d %d | %d\\n", src[0], src[1], src[2], src[3], dst[3]);
    char z[6];
    memset(z, 'x', 5);
    z[5] = 0;
    printf("%s %d\\n", z, memcmp("abc", "abd", 3) < 0);
    int *h = malloc(4 * sizeof *h);
    for (int i = 0; i < 4; i++) h[i] = i * i;
    h = realloc(h, 8 * sizeof *h);
    for (int i = 4; i < 8; i++) h[i] = -i;
    printf("%d %d\\n", h[3], h[7]);
    free(h);
    int *c = calloc(3, sizeof(int));
    printf("%d %d %d\\n", c[0], c[1], c[2]);
    free(c);
    void *nothing = malloc(0);
    printf("%d\\n", nothing != NULL);
    free(nothing);
    free(NULL);`),
    out: '1 1 2 3 | 4\nxxxxx 1\n9 -7\n0 0 0\n1',
  },
  'lista ligada': {
    code: main(
      `    Node *head = NULL;
    for (int i = 1; i <= 4; i++) head = push(head, i * 10);
    printf("%d\\n", length(head));
    for (Node *n = head; n != NULL; n = n->next) printf("%d ", n->value);
    printf("\\n");
    while (head) {
        Node *next = head->next;
        free(head);
        head = next;
    }`,
      `typedef struct Node { int value; struct Node *next; } Node;
Node *push(Node *head, int v) {
    Node *n = malloc(sizeof(Node));
    n->value = v;
    n->next = head;
    return n;
}
int length(const Node *n) { return n ? 1 + length(n->next) : 0; }`,
    ),
    out: '4\n40 30 20 10 ',
  },
  qsort: {
    code: main(
      `    int a[7] = {5, -2, 9, 0, 3, 3, -8};
    qsort(a, 7, sizeof a[0], asc);
    for (int i = 0; i < 7; i++) printf("%d ", a[i]);
    printf("\\n");
    const char *names[] = {"pera", "uva", "abacaxi", "kiwi"};
    qsort(names, 4, sizeof names[0], by_name);
    for (int i = 0; i < 4; i++) printf("%s ", names[i]);
    printf("\\n");
    struct Item items[3] = {{"b", 2}, {"a", 3}, {"c", 1}};
    qsort(items, 3, sizeof items[0], by_weight);
    printf("%s%s%s\\n", items[0].name, items[1].name, items[2].name);`,
      `struct Item { const char *name; int weight; };
int asc(const void *x, const void *y) {
    int a = *(const int *)x, b = *(const int *)y;
    return (a > b) - (a < b);
}
int by_name(const void *x, const void *y) { return strcmp(*(const char *const *)x, *(const char *const *)y); }
int by_weight(const void *x, const void *y) {
    return ((const struct Item *)x)->weight - ((const struct Item *)y)->weight;
}`,
    ),
    out: '-8 -2 0 3 3 5 9 \nabacaxi kiwi pera uva \ncba',
  },
  controle: {
    code: main(`    int k = 3;
    switch (k) {
    case 1:
        printf("um\\n");
    case 3:
        printf("tres\\n");
    case 4:
        printf("quatro\\n");
        break;
    default:
        printf("outro\\n");
    }
    switch (9) {
    case 1:
        break;
    default:
        printf("padrao\\n");
    }
    int i = 0;
    do {
        i += 2;
    } while (i < 7);
    printf("%d\\n", i);
    int found = -1;
    for (int j = 0; j < 10; j++) {
        if (j % 2 == 0) continue;
        if (j * j > 20) {
            found = j;
            break;
        }
    }
    printf("%d\\n", found);
    int n = 0;
    while (1) {
        if (++n == 4) break;
    }
    printf("%d %d\\n", n, n > 3 ? 10 : 20);`),
    out: 'tres\nquatro\npadrao\n8\n5\n4 10',
  },
  operadores: {
    code: main(`    int x = 5;
    int y = (x++, x * 2);
    printf("%d %d\\n", x, y);
    int a = 10;
    a += 3;
    a -= 1;
    a *= 2;
    a /= 5;
    a %= 3;
    a <<= 4;
    a |= 1;
    a ^= 3;
    a >>= 1;
    printf("%d\\n", a);
    int i = 1;
    int j = i++ + ++i;
    printf("%d %d\\n", i, j);
    printf("%d %d %d\\n", !0, !5, 3 && 0 || 1);
    int calls = 0;
    if (0 && ++calls) {}
    if (1 || ++calls) {}
    printf("%d\\n", calls);`),
    out: '6 12\n9\n3 4\n1 0 1\n0',
  },
  recursão: {
    code: main(
      `    printf("%d %ld %d\\n", fib(15), fact(20), gcd(84, 36));
    printf("%d\\n", hanoi(10));`,
      `int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
long fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }
int gcd(int a, int b) { return b == 0 ? a : gcd(b, a % b); }
int hanoi(int n) { return n == 0 ? 0 : 2 * hanoi(n - 1) + 1; }`,
    ),
    out: '610 2432902008176640000 12\n1023',
  },
  'static e globais': {
    code: main(
      `    for (int i = 0; i < 3; i++) printf("%d ", counter());
    printf("%d %d %s\\n", total, limit, label);`,
      `int total;
static const int limit = 7;
const char *label = "fim";
int counter(void) {
    static int calls = 0;
    total += 10;
    return ++calls;
}`,
    ),
    out: '1 2 3 30 7 fim',
  },
  'ponteiros de função': {
    code: main(
      `    int (*ops[3])(int, int) = {add, sub, mul};
    for (int i = 0; i < 3; i++) printf("%d ", ops[i](7, 3));
    printf("%d\\n", apply(mul, 4, 5));
    int (*f)(int, int) = &add;
    printf("%d %d\\n", (*f)(1, 2), f == add);`,
      `int add(int a, int b) { return a + b; }
int sub(int a, int b) { return a - b; }
int mul(int a, int b) { return a * b; }
int apply(int (*op)(int, int), int a, int b) { return op(a, b); }`,
    ),
    out: '10 4 21 20\n3 1',
  },
  limites: {
    code: main(`    printf("%d %d %u\\n", INT_MAX, INT_MIN, UINT_MAX);
    printf("%ld %ld %lu\\n", LONG_MAX, LONG_MIN, ULONG_MAX);
    printf("%d %d %d %d\\n", CHAR_BIT, SCHAR_MIN, UCHAR_MAX, SHRT_MAX);
    printf("%lld\\n", LLONG_MIN);`),
    out: '2147483647 -2147483648 4294967295\n9223372036854775807 -9223372036854775808 18446744073709551615\n8 -128 255 32767\n-9223372036854775808',
  },
  'define e const': {
    code: main(
      `    int grid[N][N] = {0};
    grid[N - 1][N - 1] = SCALE * 2;
    printf("%d %zu %s %d\\n", grid[2][2], sizeof grid, NAME, AREA);`,
      `#define N 3
#define SCALE 21
#define NAME "guardiao"
#define AREA (N * N)`,
    ),
    out: '42 36 guardiao 9',
  },
  'atoi e abs': {
    code: main(`    printf("%d %d %d %d\\n", atoi("42"), atoi("  -17abc"), atoi("+5"), atoi("x"));
    printf("%d %ld %lld\\n", abs(-3), labs(-40000000000L), llabs(7LL));`),
    out: '42 -17 5 0\n3 40000000000 7',
  },
  bool: {
    code: main(`    bool a = true, b = 5;
    bool c = 0.0;
    printf("%d %d %d %zu\\n", a, b, c, sizeof(bool));
    _Bool d = a && !c;
    printf("%d\\n", d + d);`),
    out: '1 1 0 1\n2',
  },
  'sombras de escopo': {
    code: main(`    int x = 1;
    {
        int x = 2;
        printf("%d ", x);
        {
            int x = 3;
            printf("%d ", x);
        }
    }
    for (int x = 10; x < 11; x++) printf("%d ", x);
    printf("%d\\n", x);`),
    out: '2 3 10 1',
  },
  'matriz dinâmica': {
    code: main(`    int rows = 3, cols = 4;
    int **m = malloc(rows * sizeof *m);
    for (int i = 0; i < rows; i++) {
        m[i] = malloc(cols * sizeof **m);
        for (int j = 0; j < cols; j++) m[i][j] = i * cols + j;
    }
    long total = 0;
    for (int i = 0; i < rows; i++)
        for (int j = 0; j < cols; j++) total += m[i][j];
    printf("%ld %d\\n", total, m[2][3]);
    for (int i = 0; i < rows; i++) free(m[i]);
    free(m);`),
    out: '66 11',
  },
  'texto reverso': {
    code: main(
      `    char s[] = "Dungeon";
    reverse(s);
    printf("%s\\n", s);
    char up[16];
    upper(up, "c guardiao");
    printf("%s\\n", up);`,
      `void reverse(char *s) {
    size_t n = strlen(s);
    for (size_t i = 0; i < n / 2; i++) {
        char t = s[i];
        s[i] = s[n - 1 - i];
        s[n - 1 - i] = t;
    }
}
void upper(char *dst, const char *src) {
    while ((*dst++ = (*src >= 'a' && *src <= 'z') ? *src - 32 : *src)) src++;
}`,
    ),
    out: 'noegnuD\nC GUARDIAO',
  },
  'busca binária': {
    code: main(
      `    int xs[] = {1, 3, 5, 7, 9, 11, 13};
    int n = sizeof xs / sizeof xs[0];
    printf("%d %d %d\\n", find(xs, n, 7), find(xs, n, 1), find(xs, n, 4));`,
      `int find(const int *xs, int n, int target) {
    int lo = 0, hi = n - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (xs[mid] == target) return mid;
        if (xs[mid] < target) lo = mid + 1;
        else hi = mid - 1;
    }
    return -1;
}`,
    ),
    out: '3 0 -1',
  },
  'pilha em array': {
    code: main(
      `    struct Stack s = {.top = 0};
    for (int i = 1; i <= 5; i++) push(&s, i * i);
    int out = 0;
    while (s.top > 0) out = out * 10 + pop(&s) % 10;
    printf("%d\\n", out);`,
      `struct Stack { int items[8]; int top; };
void push(struct Stack *s, int v) { s->items[s->top++] = v; }
int pop(struct Stack *s) { return s->items[--s->top]; }`,
    ),
    out: '56941',
  },
  crivo: {
    code: main(`    enum { MAX = 50 };
    bool composite[MAX + 1] = {false};
    int count = 0, last = 0;
    for (int i = 2; i <= MAX; i++) {
        if (composite[i]) continue;
        count++;
        last = i;
        for (int j = i * i; j <= MAX; j += i) composite[j] = true;
    }
    printf("%d %d\\n", count, last);`),
    out: '15 47',
  },
  'char e aritmética': {
    code: main(`    char c = 'a';
    c += 2;
    int diff = 'z' - 'a';
    unsigned char wrap = 250;
    wrap += 10;
    printf("%c %d %d %c\\n", c, diff, wrap, 'A' + 25);
    char digits[] = "8051";
    int v = 0;
    for (int i = 0; digits[i]; i++) v = v * 10 + (digits[i] - '0');
    printf("%d\\n", v + 1);`),
    out: 'c 25 4 Z\n8052',
  },
  'ternário com ponteiros': {
    code: main(`    int a = 3, b = 8;
    int *big = a > b ? &a : &b;
    *big = 0;
    const char *s = a ? "sim" : "nao";
    printf("%d %d %s\\n", a, b, s);
    int *none = b ? NULL : &a;
    printf("%d\\n", none == NULL);`),
    out: '3 0 sim\n0',
  },
  'acumulador de struct por ponteiro': {
    code: main(
      `    struct Stats st = {0, INT_MIN, INT_MAX};
    int data[] = {4, -2, 17, 8};
    for (int i = 0; i < 4; i++) add(&st, data[i]);
    printf("%d %d %d\\n", st.sum, st.max, st.min);`,
      `struct Stats { int sum, max, min; };
void add(struct Stats *s, int v) {
    s->sum += v;
    if (v > s->max) s->max = v;
    if (v < s->min) s->min = v;
}`,
    ),
    out: '27 17 -2',
  },
  'void ponteiro genérico': {
    code: main(
      `    int i = 5;
    double d = 2.5;
    show(&i, 'i');
    show(&d, 'd');
    unsigned char *bytes = (unsigned char *)&i;
    printf("%d %d\\n", bytes[0], bytes[1]);`,
      `void show(const void *p, char kind) {
    if (kind == 'i') printf("%d\\n", *(const int *)p);
    else printf("%.2f\\n", *(const double *)p);
}`,
    ),
    out: '5\n2.50\n5 0',
  },
  'ctype e math': {
    code: `#include <stdio.h>\n#include <ctype.h>\n#include <math.h>\n\nint main(void) {
    const char *s = "Ab3 x!";
    int letters = 0, digits = 0, spaces = 0;
    for (const char *p = s; *p; p++) {
        if (isalpha((unsigned char)*p)) letters++;
        if (isdigit((unsigned char)*p)) digits++;
        if (isspace((unsigned char)*p)) spaces++;
    }
    printf("%d %d %d %c%c\\n", letters, digits, spaces, toupper('q'), tolower('Q'));
    printf("%.4f %.1f %.1f %.1f %.1f\\n", sqrt(2.0), pow(2, 10), fabs(-3.5), floor(-2.5), ceil(-2.5));
    printf("%.1f %.1f %.1f %.1f\\n", round(2.5), round(-2.5), fmin(3, 1), fmax(3, 1));
    return 0;
}\n`,
    out: '3 1 1 Qq\n1.4142 1024.0 3.5 -3.0 -2.0\n3.0 -3.0 1.0 3.0',
  },
  stdint: {
    code: `#include <stdio.h>\n#include <stdint.h>\n\nint main(void) {
    uint8_t b = 255;
    b++;
    int16_t s = -1;
    uint32_t u = s;
    int64_t big = INT64_MAX;
    printf("%d %u %ld %zu\\n", b, u, big, sizeof(uint64_t));
    return 0;
}\n`,
    out: '0 4294967295 9223372036854775807 8',
  },
  'sizeof diverso': {
    code: main(
      `    struct A a;
    printf("%zu %zu %zu %zu\\n", sizeof(struct A), sizeof a.c, sizeof(int[3][4]), sizeof(char *[5]));
    printf("%zu %zu %zu\\n", sizeof(union V), sizeof 1.0f, sizeof 'x');`,
      `struct A { char c; short s; int i; char d; long l; };
union V { char c[9]; long l; };`,
    ),
    out: '24 1 48 40\n16 4 4',
  },
  'inicializadores aninhados': {
    code: main(
      `    struct Team t = {"azul", {{1, 2}, {3, 4}}, 2};
    printf("%s %d %d %d\\n", t.name, t.members[1].y, t.size, t.members[0].x);
    struct Team u = {.size = 1, .members[1].x = 8};
    printf("%d %d %d\\n", u.size, u.members[1].x, u.name[0]);`,
      `struct Pt { int x, y; };
struct Team { char name[8]; struct Pt members[2]; int size; };`,
    ),
    out: 'azul 4 2 1\n1 8 0',
  },
  'laço com unsigned': {
    code: main(`    unsigned n = 3;
    int steps = 0;
    for (unsigned i = n; i-- > 0;) steps++;
    size_t len = strlen("abc");
    printf("%d %zu %d\\n", steps, len - 4 > 0 ? len : 0, (int)(len - 4));`),
    out: '3 3 -1',
  },
  collatz: {
    code: main(
      `    int best = 0, arg = 0;
    for (int i = 1; i < 30; i++) {
        int s = steps(i);
        if (s > best) {
            best = s;
            arg = i;
        }
    }
    printf("%d %d\\n", arg, best);`,
      `int steps(long n) {
    int s = 0;
    while (n != 1) {
        n = n % 2 ? 3 * n + 1 : n / 2;
        s++;
    }
    return s;
}`,
    ),
    out: '27 111',
  },
  'fila circular': {
    code: main(
      `    struct Ring r = {{0}, 0, 0};
    for (int i = 1; i <= 6; i++) {
        put(&r, i);
        if (i % 2 == 0) printf("%d ", take(&r));
    }
    printf("| %d\\n", r.count);`,
      `#define CAP 4
struct Ring { int data[CAP]; int head, count; };
void put(struct Ring *r, int v) { r->data[(r->head + r->count++) % CAP] = v; }
int take(struct Ring *r) {
    int v = r->data[r->head];
    r->head = (r->head + 1) % CAP;
    r->count--;
    return v;
}`,
    ),
    out: '1 2 3 | 3',
  },
  'contagem de palavras': {
    code: main(
      `    printf("%d %d %d\\n", words("o guardiao   protege"), words(""), words("  um "));`,
      `int words(const char *s) {
    int n = 0, inside = 0;
    for (; *s; s++) {
        if (*s == ' ') inside = 0;
        else if (!inside) {
            inside = 1;
            n++;
        }
    }
    return n;
}`,
    ),
    out: '3 0 1',
  },
  'ub estouro de int': {
    code: main('    int x = INT_MAX;\n    x++;\n    printf("%d\\n", x);'),
    out: 'Estouro de int',
  },
  'ub divisão por zero': {
    code: main('    int z = 0;\n    printf("%d\\n", 1 / z);'),
    out: 'Divisão inteira por zero',
  },
  'ub deslocamento': {
    code: main('    int s = 40;\n    printf("%d\\n", 1 << s);'),
    out: 'Deslocamento de 40 bits',
  },
  'ub NULL': { code: main('    int *p = NULL;\n    printf("%d\\n", *p);'), out: 'NULL' },
  'ub fora dos limites': {
    code: main('    int a[2] = {0};\n    int i = 2;\n    printf("%d\\n", a[i]);'),
    out: 'fora dos limites',
  },
  'ub uso após free': {
    code: main('    char *p = malloc(2);\n    free(p);\n    p[0] = 1;'),
    out: 'já liberada',
  },
  'ub free duplo': {
    code: main('    char *p = malloc(2);\n    free(p);\n    free(p);'),
    out: 'free() duplo',
  },
  'ub não inicializada': { code: main('    int x;\n    printf("%d\\n", x + 1);'), out: 'sem valor inicial' },
  'ub ponteiro pendente': {
    code: main(
      '    int *p = leak();\n    printf("%d\\n", *p);',
      'int *leak(void) {\n    int local = 7;\n    return &local;\n}',
    ),
    out: 'saiu de escopo',
  },
  'ub literal': { code: main('    char *s = "abc";\n    s[1] = 0;'), out: 'literal de texto' },
  'ub double para int': {
    code: main('    double big = 3e9;\n    int i = big;\n    printf("%d\\n", i);'),
    out: 'não cabe em int',
  },
  'ub comparação entre blocos': {
    code: main('    int a = 0, b = 0;\n    printf("%d\\n", &a < &b);'),
    out: 'blocos diferentes',
  },
};

export const C_CASES: Record<string, Case> = { ...generated, ...handwritten };

/** C válido fora do perfil: a VM recusa com 'unsupported' (ver docs/c-subset.md). */
export const C_OUTSIDE: Record<string, string> = {
  goto: main('    int i = 0;\nagain:\n    if (++i < 3) goto again;'),
  'macro com parâmetros': '#define SQ(x) ((x) * (x))\nint main(void) { return SQ(2); }\n',
  ifdef: '#ifdef X\n#endif\nint main(void) { return 0; }\n',
  'cabeçalho desconhecido': '#include <time.h>\nint main(void) { return 0; }\n',
  rand: main('    printf("%d\\n", rand());'),
  vla: main('    int n = 3;\n    int a[n];\n    a[0] = 1;'),
  'literal composto': main('    int *p = (int[]){1, 2};\n    printf("%d\\n", p[0]);'),
  variádica: '#include <stdio.h>\nint sum(int n, ...) { return n; }\nint main(void) { return sum(1, 2); }\n',
  'campo de bits': 'struct F { unsigned a : 3; };\nint main(void) { return 0; }\n',
  'long double': 'int main(void) { long double x = 1.0L; return (int)x; }\n',
  extern: 'extern int x;\nint main(void) { return 0; }\n',
  'K&R': 'int f(a) int a; { return a; }\nint main(void) { return f(1); }\n',
  'inteiro para ponteiro': main(
    '    long addr = 4096;\n    int *p = (int *)addr;\n    printf("%p\\n", (void *)p);',
  ),
  argv: 'int main(int argc, char **argv) { return argc; }\n',
  'printf %n': main('    int n;\n    printf("abc%n\\n", &n);'),
  exit: main('    exit(1);'),
};

const cc = process.env['C_CC'];
describe.runIf(!!cc)('oráculo C real', () => {
  const { mkdtempSync, rmSync, writeFileSync } = node('node:fs');
  const { spawnSync } = node('node:child_process');
  const dir = mkdtempSync(`${node('node:os').tmpdir()}/dungeon-c-`);
  for (const [name, c] of Object.entries(C_CASES).filter(([n]) => !n.startsWith('ub ')))
    it(
      name,
      () => {
        const base = `${dir}/${name.replace(/\W+/g, '_')}`;
        writeFileSync(`${base}.c`, c.code);
        const built = spawnSync(cc!, ['-std=c11', '-O0', '-o', `${base}.exe`, `${base}.c`, '-lm'], {
          cwd: dir,
          encoding: 'utf8',
          timeout: 120_000,
        });
        expect(built.status, built.stderr).toBe(0);
        const real = spawnSync(`${base}.exe`, [], { cwd: dir, encoding: 'utf8', timeout: 30_000 });
        expect(real.status, name).toBe(0);
        const ours = runC(c.code);
        expect(ours.error ?? undefined, name).toBeUndefined();
        expect(ours.out, name).toBe(real.stdout.replace(/\r\n/g, '\n').replace(/\n$/, ''));
      },
      130_000,
    );
  it('limpa o diretório temporário', () => rmSync(dir, { recursive: true, force: true }));
});

describe('casos do oráculo na VM do jogo', () => {
  it('tem pelo menos 120 programas', () => expect(Object.keys(C_CASES).length).toBeGreaterThanOrEqual(120));
  it.each(Object.entries(C_CASES))('%s', (name, c) => {
    const ours = runC(c.code);
    if (name.startsWith('ub ')) {
      expect(ours.error?.kind, `${name}: ${ours.error?.message}`).toBe('runtime');
      expect(ours.error?.message).toContain(c.out);
    } else {
      expect(ours.error ?? undefined, `${name}: ${ours.error?.message}`).toBeUndefined();
      expect(ours.out).toBe(c.out);
    }
  });
  it.each(Object.entries(C_OUTSIDE))('%s fica fora do subconjunto', (name, code) => {
    expect(runC(code).error?.kind, name).toBe('unsupported');
  });
});
