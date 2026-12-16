import { describe, expect, it } from 'vitest';
import { runCpp } from './harness';

/**
 * Oráculo diferencial: cada programa roda na VM C++ do jogo e, com CPP_CXX=<g++|clang++>, num compilador real (só dev).
 * Sem compilador, a saída esperada de cada caso (calculada à mão) confere a VM.
 * Casos 'ub …' têm comportamento indefinido ou erro de memória: a VM precisa falhar com erro de execução.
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

const HEAD = [
  'iostream',
  'string',
  'vector',
  'map',
  'set',
  'array',
  'optional',
  'algorithm',
  'numeric',
  'utility',
  'stdexcept',
  'cmath',
  'cstdio',
  'cstring',
]
  .map((h) => `#include <${h}>`)
  .join('\n');
const main = (body: string, members = '') =>
  `${HEAD}\n${members ? '\n' + members + '\n' : ''}\nint main() {\n${body}\n    return 0;\n}\n`;

interface Case {
  code: string;
  /** Saída esperada (stdout sem o \n final) ou, para 'ub', trecho da mensagem de erro. */
  out: string;
}
const c = (code: string, out: string): Case => ({ code, out });

const TRACE = `struct T {
    std::string n;
    T(std::string s) : n(s) { std::cout << "+" << n << "\\n"; }
    T(const T& o) : n(o.n + "'") { std::cout << "c" << n << "\\n"; }
    ~T() { std::cout << "-" << n << "\\n"; }
};`;

export const CPP_CASES: Record<string, Case> = {
  // ---------- básico ----------
  'olá cout': c(main('    std::cout << "ola " << 42 << \' \' << 3.5 << std::endl;'), 'ola 42 3.5'),
  'double padrão %g': c(
    main('    std::cout << 1.0 / 3 << " " << 100000.0 << " " << 1e6 << " " << 2.0 << "\\n";'),
    '0.333333 100000 1e+06 2',
  ),
  'bool e char no cout': c(
    main("    bool b = true; char ch = 'z';\n    std::cout << b << ' ' << ch << ' ' << (int)ch << '\\n';"),
    '1 z 122',
  ),
  'divisão e resto truncam': c(
    main('    std::cout << -7 / 2 << " " << -7 % 2 << " " << 7 / -2 << "\\n";'),
    '-3 -1 -3',
  ),
  'promoção char': c(
    main("    char a = 'a';\n    std::cout << a + 1 << ' ' << char(a + 1) << '\\n';"),
    '98 b',
  ),
  'unsigned dá a volta': c(
    main('    unsigned int u = 0;\n    u = u - 1;\n    std::cout << u << "\\n";'),
    '4294967295',
  ),
  'conversão para int trunca': c(
    main('    double d = -2.7;\n    int i = static_cast<int>(d);\n    std::cout << i << "\\n";'),
    '-2',
  ),
  'long de 64 bits': c(main('    long x = 3000000000L;\n    std::cout << x * 2 << "\\n";'), '6000000000'),
  'auto deduz tipos': c(
    main(
      '    auto a = 5; auto b = 2.5; auto s = std::string("x");\n    std::cout << a * 2 << " " << b * 2 << " " << s + "y" << "\\n";',
    ),
    '10 5 xy',
  ),
  'operadores de bits': c(
    main(
      '    int a = 12, b = 10;\n    std::cout << (a & b) << " " << (a | b) << " " << (a ^ b) << " " << (~a) << " " << (a << 2) << " " << (a >> 1) << "\\n";',
    ),
    '8 14 6 -13 48 6',
  ),
  'switch com queda': c(
    main(
      '    for (int i = 0; i < 4; i++) {\n        switch (i) {\n        case 0: std::cout << "z"; break;\n        case 1:\n        case 2: std::cout << "u"; break;\n        default: std::cout << "d";\n        }\n    }\n    std::cout << "\\n";',
    ),
    'zuud',
  ),
  'do while e continue': c(
    main(
      '    int i = 0, s = 0;\n    do { i++; if (i % 2) continue; s += i; } while (i < 10);\n    std::cout << s << "\\n";',
    ),
    '30',
  ),
  'ternário e vírgula': c(
    main(
      '    int a = 3, b;\n    b = (a++, a * 2);\n    std::cout << (b > 7 ? "big" : "small") << " " << b << "\\n";',
    ),
    'big 8',
  ),
  'printf formatado': c(
    main('    printf("%5d|%-4s|%.2f|%x\\n", 42, "ab", 3.14159, 255);'),
    '   42|ab  |3.14|ff',
  ),
  cmath: c(
    main(
      '    std::cout << std::sqrt(16.0) << " " << std::pow(2.0, 10) << " " << std::floor(-1.5) << " " << std::round(2.5) << " " << std::abs(-3) << "\\n";',
    ),
    '4 1024 -2 3 3',
  ),
  // ---------- funções ----------
  'sobrecarga por tipo': c(
    main(
      '    std::cout << f(1) << f(1.5) << f("x") << "\\n";',
      'std::string f(int) { return "i"; }\nstd::string f(double) { return "d"; }\nstd::string f(const char*) { return "s"; }',
    ),
    'ids',
  ),
  'argumento padrão': c(
    main(
      '    std::cout << soma(1) << " " << soma(1, 5) << "\\n";',
      'int soma(int a, int b = 10) { return a + b; }',
    ),
    '11 6',
  ),
  'referência altera': c(
    main(
      '    int x = 1;\n    dobra(x);\n    dobra(x);\n    std::cout << x << "\\n";',
      'void dobra(int& v) { v *= 2; }',
    ),
    '4',
  ),
  'ponteiro altera': c(
    main('    int x = 5;\n    int* p = &x;\n    *p += 1;\n    std::cout << x << " " << (p == &x) << "\\n";'),
    '6 1',
  ),
  recursão: c(
    main(
      '    std::cout << fib(15) << "\\n";',
      'int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }',
    ),
    '610',
  ),
  'const ref em temporário': c(
    main(
      '    const std::string& s = std::string("tmp") + "!";\n    std::cout << s << " " << s.size() << "\\n";',
    ),
    'tmp! 4',
  ),
  'namespace e using': c(
    main(
      '    std::cout << geo::area(3) << " " << geo::PI << "\\n";',
      'namespace geo {\nconst double PI = 3.5;\ndouble area(double r) { return PI * r * r; }\n}',
    ),
    '31.5 3.5',
  ),
  'static local': c(
    main(
      '    for (int i = 0; i < 3; i++) std::cout << conta();\n    std::cout << "\\n";',
      'int conta() { static int n = 0; return ++n; }',
    ),
    '123',
  ),
  'ponteiro de função': c(
    main(
      '    auto op = soma;\n    std::cout << op(2, 3) << "\\n";',
      'int soma(int a, int b) { return a + b; }',
    ),
    '5',
  ),
  // ---------- classes ----------
  'classe com construtor e método const': c(
    main(
      '    Ponto p(3, 4);\n    std::cout << p.dist2() << "\\n";',
      'class Ponto {\n    int x, y;\npublic:\n    Ponto(int a, int b) : x(a), y(b) {}\n    int dist2() const { return x * x + y * y; }\n};',
    ),
    '25',
  ),
  'struct agregada': c(
    main(
      '    P a{1, 2};\n    P b{5};\n    std::cout << a.x << a.y << b.x << b.y << "\\n";',
      'struct P { int x; int y; };',
    ),
    '1250',
  ),
  'inicializador de membro': c(
    main('    C c;\n    std::cout << c.a << " " << c.b << "\\n";', 'struct C { int a = 7; int b = a * 2; };'),
    '7 14',
  ),
  'membro estático': c(
    main(
      '    C a, b;\n    std::cout << C::n << "\\n";',
      'struct C { static inline int n = 0; C() { n++; } };',
    ),
    '2',
  ),
  'this e encadeamento': c(
    main(
      '    Conta c;\n    c.add(2).add(3);\n    std::cout << c.v << "\\n";',
      'struct Conta { int v = 0; Conta& add(int x) { v += x; return *this; } };',
    ),
    '5',
  ),
  'encapsulamento com getter': c(
    main(
      '    Caixa c(9);\n    c.set(c.get() + 1);\n    std::cout << c.get() << "\\n";',
      'class Caixa {\n    int v_;\npublic:\n    explicit Caixa(int v) : v_(v) {}\n    int get() const { return v_; }\n    void set(int v) { v_ = v; }\n};',
    ),
    '10',
  ),
  // ---------- ciclo de vida e RAII ----------
  'destrutores em ordem inversa': c(
    main('    T a("a");\n    {\n        T b("b");\n        T c("c");\n    }\n    T d("d");', TRACE),
    '+a\n+b\n+c\n-c\n-b\n+d\n-d\n-a',
  ),
  'cópia chama construtor de cópia': c(
    main('    T a("a");\n    T b = a;\n    std::cout << b.n << "\\n";', TRACE),
    "+a\nca'\na'\n-a'\n-a",
  ),
  'retorno sem cópia (NRVO)': c(
    main('    T x = faz();\n    std::cout << x.n << "\\n";', TRACE + '\nT faz() { T t("t"); return t; }'),
    '+t\nt\n-t',
  ),
  'temporário destruído no fim da expressão': c(
    main('    std::cout << T("x").n.size() << "\\n";\n    std::cout << "fim\\n";', TRACE),
    '+x\n1\n-x\nfim',
  ),
  'membros destruídos depois do corpo': c(
    main(
      '    Dono d;',
      TRACE + '\nstruct Dono {\n    T a{"m1"};\n    T b{"m2"};\n    ~Dono() { std::cout << "~Dono\\n"; }\n};',
    ),
    '+m1\n+m2\n~Dono\n-m2\n-m1',
  ),
  'base antes da derivada': c(
    main(
      '    D d;',
      'struct B { B() { std::cout << "B"; } ~B() { std::cout << "~B\\n"; } };\nstruct D : B { D() { std::cout << "D\\n"; } ~D() { std::cout << "~D "; } };',
    ),
    'BD\n~D ~B',
  ),
  'RAII libera com return antecipado': c(
    main(
      '    usa(true);\n    usa(false);',
      TRACE + '\nvoid usa(bool cedo) {\n    T g("g");\n    if (cedo) return;\n    std::cout << "meio\\n";\n}',
    ),
    '+g\n-g\n+g\nmeio\n-g',
  ),
  'vector de objetos': c(
    main(
      '    std::vector<T> v;\n    v.reserve(2);\n    v.push_back(T("p"));\n    std::cout << v.size() << "\\n";',
      TRACE,
    ),
    "+p\ncp'\n-p\n1\n-p'",
  ),
  'guarda RAII com new e delete': c(
    main(
      '    {\n        Buf b(3);\n        b.put(1, 7);\n        std::cout << b.get(1) << "\\n";\n    }\n    std::cout << "ok\\n";',
      'class Buf {\n    int* d;\n    int n;\npublic:\n    Buf(int k) : d(new int[k]), n(k) { for (int i = 0; i < n; i++) d[i] = 0; }\n    ~Buf() { delete[] d; std::cout << "liberado\\n"; }\n    Buf(const Buf&) = delete;\n    Buf& operator=(const Buf&) = delete;\n    void put(int i, int v) { d[i] = v; }\n    int get(int i) const { return d[i]; }\n};',
    ),
    '7\nliberado\nok',
  ),
  // ---------- herança e polimorfismo ----------
  'virtual e override': c(
    main(
      '    std::vector<Forma*> fs{new Q(2), new Circ(1)};\n    for (Forma* f : fs) std::cout << f->nome() << " " << f->area() << "\\n";\n    for (Forma* f : fs) delete f;',
      'struct Forma { virtual ~Forma() {} virtual double area() const = 0; virtual std::string nome() const { return "forma"; } };\nstruct Q : Forma { double l; Q(double v) : l(v) {} double area() const override { return l * l; } std::string nome() const override { return "q"; } };\nstruct Circ : Forma { double r; Circ(double v) : r(v) {} double area() const override { return 3 * r * r; } };',
    ),
    'q 4\nforma 3',
  ),
  'chamada qualificada da base': c(
    main(
      '    D d;\n    std::cout << d.f() << "\\n";',
      'struct B { virtual std::string f() const { return "B"; } };\nstruct D : B { std::string f() const override { return "D" + B::f(); } };',
    ),
    'DB',
  ),
  'virtual no construtor usa a classe atual': c(
    main(
      '    D d;',
      'struct B { B() { std::cout << quem() << "\\n"; } virtual std::string quem() const { return "B"; } virtual ~B() {} };\nstruct D : B { D() { std::cout << quem() << "\\n"; } std::string quem() const override { return "D"; } };',
    ),
    'B\nD',
  ),
  'destrutor virtual por ponteiro da base': c(
    main(
      '    B* p = new D;\n    delete p;',
      'struct B { virtual ~B() { std::cout << "~B\\n"; } };\nstruct D : B { ~D() override { std::cout << "~D\\n"; } };',
    ),
    '~D\n~B',
  ),
  dynamic_cast: c(
    main(
      '    B* a = new D;\n    B* b = new B;\n    std::cout << (dynamic_cast<D*>(a) != nullptr) << (dynamic_cast<D*>(b) != nullptr) << "\\n";\n    delete a;\n    delete b;',
      'struct B { virtual ~B() {} };\nstruct D : B {};',
    ),
    '10',
  ),
  'fatiamento na cópia': c(
    main(
      '    D d;\n    B b = d;\n    std::cout << b.f() << d.f() << "\\n";',
      'struct B { virtual std::string f() const { return "B"; } };\nstruct D : B { std::string f() const override { return "D"; } };',
    ),
    'BD',
  ),
  'referência polimórfica': c(
    main(
      '    D d;\n    mostra(d);',
      'struct B { virtual void f() const { std::cout << "B\\n"; } };\nstruct D : B { void f() const override { std::cout << "D\\n"; } };\nvoid mostra(const B& b) { b.f(); }',
    ),
    'D',
  ),
  'protected acessível na derivada': c(
    main(
      '    D d;\n    std::cout << d.dobro() << "\\n";',
      'class B { protected: int v = 21; };\nclass D : public B { public: int dobro() const { return v * 2; } };',
    ),
    '42',
  ),
  // ---------- operadores ----------
  'operator+ e operator<<': c(
    main(
      '    V a{1, 2}, b{3, 4};\n    std::cout << a + b << "\\n";',
      'struct V { int x, y; };\nV operator+(const V& a, const V& b) { return {a.x + b.x, a.y + b.y}; }\nstd::ostream& operator<<(std::ostream& o, const V& v) { return o << "(" << v.x << "," << v.y << ")"; }',
    ),
    '(4,6)',
  ),
  'operator== e operator< membros': c(
    main(
      '    std::vector<P> v{{3}, {1}, {2}};\n    std::sort(v.begin(), v.end());\n    for (const P& p : v) std::cout << p.k;\n    std::cout << (v[0] == P{1}) << "\\n";',
      'struct P {\n    int k;\n    bool operator<(const P& o) const { return k < o.k; }\n    bool operator==(const P& o) const { return k == o.k; }\n};',
    ),
    '1231',
  ),
  'operator[] e operator()': c(
    main(
      '    Grade g;\n    g[2] = 5;\n    Mult m{3};\n    std::cout << g[2] << " " << m(4) << "\\n";',
      'struct Grade { int d[4] = {0, 0, 0, 0}; int& operator[](int i) { return d[i]; } };\nstruct Mult { int k; int operator()(int x) const { return k * x; } };',
    ),
    '5 12',
  ),
  'operator+= e ++ prefixo': c(
    main(
      '    Cont c;\n    c += 5;\n    ++c;\n    std::cout << c.v << "\\n";',
      'struct Cont { int v = 0; Cont& operator+=(int k) { v += k; return *this; } Cont& operator++() { ++v; return *this; } };',
    ),
    '6',
  ),
  'operator= definido pelo jogador': c(
    main(
      '    A a, b;\n    a.v = 3;\n    b = a;\n    std::cout << b.v << "\\n";',
      'struct A { int v = 0; A& operator=(const A& o) { std::cout << "atribui\\n"; v = o.v * 10; return *this; } };',
    ),
    'atribui\n30',
  ),
  // ---------- templates ----------
  'template de função com dedução': c(
    main(
      '    std::cout << maior(3, 9) << maior(std::string("a"), std::string("b")) << "\\n";',
      'template <typename T>\nT maior(T a, T b) { return a < b ? b : a; }',
    ),
    '9b',
  ),
  'template de classe': c(
    main(
      '    Pilha<int> p;\n    p.push(1);\n    p.push(2);\n    std::cout << p.top() << p.size() << "\\n";',
      'template <typename T>\nclass Pilha {\n    std::vector<T> d;\npublic:\n    void push(const T& x) { d.push_back(x); }\n    T top() const { return d.back(); }\n    int size() const { return static_cast<int>(d.size()); }\n};',
    ),
    '22',
  ),
  'template com valor': c(
    main(
      '    Arr<int, 3> a;\n    std::cout << a.tamanho() << "\\n";',
      'template <typename T, int N>\nstruct Arr { T d[N]; int tamanho() const { return N; } };',
    ),
    '3',
  ),
  'argumento explícito converte': c(
    main(
      '    std::cout << soma<double>(1, 2.5) << "\\n";',
      'template <typename T>\nT soma(T a, T b) { return a + b; }',
    ),
    '3.5',
  ),
  'lambda genérica': c(
    main(
      '    auto dobro = [](auto x) { return x + x; };\n    std::cout << dobro(2) << dobro(std::string("ab")) << "\\n";',
    ),
    '4abab',
  ),
  // ---------- lambdas ----------
  'lambda captura por valor e referência': c(
    main(
      '    int a = 1, b = 1;\n    auto f = [a, &b]() { b += a; return a + b; };\n    a = 100;\n    std::cout << f() << " " << b << "\\n";',
    ),
    '3 2',
  ),
  'lambda no sort': c(
    main(
      '    std::vector<int> v{5, 1, 4};\n    std::sort(v.begin(), v.end(), [](int x, int y) { return x > y; });\n    for (int x : v) std::cout << x;\n    std::cout << "\\n";',
    ),
    '541',
  ),
  'lambda com [&] acumula': c(
    main(
      '    int total = 0;\n    std::vector<int> v{1, 2, 3};\n    auto add = [&](int x) { total += x; };\n    for (int x : v) add(x);\n    std::cout << total << "\\n";',
    ),
    '6',
  ),
  'count_if e any_of': c(
    main(
      '    std::vector<int> v{1, 2, 3, 4, 5};\n    std::cout << std::count_if(v.begin(), v.end(), [](int x) { return x % 2 == 0; })\n              << std::any_of(v.begin(), v.end(), [](int x) { return x > 4; }) << "\\n";',
    ),
    '21',
  ),
  // ---------- exceções ----------
  'throw e catch por referência': c(
    main(
      '    try {\n        throw std::runtime_error("falhou");\n    } catch (const std::exception& e) {\n        std::cout << e.what() << "\\n";\n    }',
    ),
    'falhou',
  ),
  'catch escolhe o primeiro compatível': c(
    main(
      '    try { throw std::out_of_range("x"); }\n    catch (const std::invalid_argument&) { std::cout << "inv\\n"; }\n    catch (const std::logic_error& e) { std::cout << "logic " << e.what() << "\\n"; }',
    ),
    'logic x',
  ),
  'exceção do jogador': c(
    main(
      '    try { throw Erro(7); } catch (const Erro& e) { std::cout << e.code << "\\n"; }',
      'struct Erro { int code; Erro(int c) : code(c) {} };',
    ),
    '7',
  ),
  'throw de int e catch(...)': c(
    main(
      '    try { throw 5; } catch (int x) { std::cout << "int " << x << "\\n"; }\n    try { throw 2.5; } catch (...) { std::cout << "outro\\n"; }',
    ),
    'int 5\noutro',
  ),
  'desempilha destruindo': c(
    main(
      '    try {\n        T a("a");\n        f();\n    } catch (const std::exception& e) {\n        std::cout << e.what() << "\\n";\n    }',
      TRACE + '\nvoid f() { T b("b"); throw std::runtime_error("boom"); }',
    ),
    '+a\n+b\n-b\n-a\nboom',
  ),
  'relança com throw;': c(
    main(
      '    try {\n        try { throw std::runtime_error("r"); }\n        catch (...) { std::cout << "1"; throw; }\n    } catch (const std::runtime_error& e) { std::cout << "2" << e.what() << "\\n"; }',
    ),
    '12r',
  ),
  'vector::at lança out_of_range': c(
    main(
      '    std::vector<int> v(2);\n    try { v.at(5) = 1; } catch (const std::out_of_range& e) { std::cout << "fora\\n"; }',
    ),
    'fora',
  ),
  'stoi inválido lança': c(
    main(
      '    try { std::stoi("abc"); } catch (const std::invalid_argument& e) { std::cout << "inv " << e.what() << "\\n"; }\n    std::cout << std::stoi("  42x") << "\\n";',
    ),
    'inv stoi\n42',
  ),
  'exceção no construtor destrói membros prontos': c(
    main(
      '    try { Par p; } catch (const std::exception& e) { std::cout << e.what() << "\\n"; }',
      TRACE + '\nstruct Par {\n    T a{"a"};\n    Par() { throw std::runtime_error("ctor"); }\n};',
    ),
    '+a\n-a\nctor',
  ),
  // ---------- std::string ----------
  'string básico': c(
    main(
      '    std::string s = "abc";\n    s += "de";\n    s.push_back(\'f\');\n    std::cout << s << " " << s.size() << " " << s[1] << " " << s.substr(2, 2) << " " << s.find("cd") << "\\n";',
    ),
    'abcdef 6 b cd 2',
  ),
  'string comparações': c(
    main(
      '    std::string a = "abc", b = "abd";\n    std::cout << (a < b) << (a == "abc") << (b.compare_ok) << "\\n";'.replace(
        ' << (b.compare_ok)',
        '',
      ),
    ),
    '11',
  ),
  'to_string e stod': c(
    main(
      '    std::cout << std::to_string(42) + "!" << " " << std::to_string(1.5) << " " << std::stod("2.25") * 2 << "\\n";',
    ),
    '42! 1.500000 4.5',
  ),
  'string::npos': c(
    main('    std::string s = "xyz";\n    std::cout << (s.find(\'q\') == std::string::npos) << "\\n";'),
    '1',
  ),
  'percorre string': c(
    main(
      "    std::string s = \"a1b2\";\n    int d = 0;\n    for (char ch : s) if (ch >= '0' && ch <= '9') d += ch - '0';\n    std::cout << d << \"\\n\";",
    ),
    '3',
  ),
  // ---------- contêineres ----------
  'vector básico': c(
    main(
      '    std::vector<int> v;\n    for (int i = 0; i < 5; i++) v.push_back(i * i);\n    v.pop_back();\n    std::cout << v.size() << " " << v.front() << " " << v.back() << " " << v[2] << "\\n";',
    ),
    '4 0 9 4',
  ),
  'vector 2D': c(
    main(
      '    std::vector<std::vector<int>> g(3, std::vector<int>(2, 1));\n    g[1][1] = 5;\n    int s = 0;\n    for (const auto& row : g) for (int x : row) s += x;\n    std::cout << s << "\\n";',
    ),
    '10',
  ),
  'vector cópia é independente': c(
    main(
      '    std::vector<int> a{1, 2};\n    std::vector<int> b = a;\n    b[0] = 9;\n    std::cout << a[0] << b[0] << "\\n";',
    ),
    '19',
  ),
  'erase e insert': c(
    main(
      '    std::vector<int> v{1, 2, 3, 4};\n    v.erase(v.begin() + 1);\n    v.insert(v.begin(), 0);\n    for (int x : v) std::cout << x;\n    std::cout << "\\n";',
    ),
    '0134',
  ),
  'map ordena chaves': c(
    main(
      '    std::map<std::string, int> m;\n    m["pera"] = 3;\n    m["abacaxi"] = 1;\n    m["uva"]++;\n    for (const auto& [k, v] : m) std::cout << k << "=" << v << " ";\n    std::cout << m.count("uva") << m.count("kiwi") << "\\n";',
    ),
    'abacaxi=1 pera=3 uva=1 10',
  ),
  'map find e erase': c(
    main(
      '    std::map<int, std::string> m{{2, "b"}, {1, "a"}};\n    auto it = m.find(2);\n    if (it != m.end()) std::cout << it->second;\n    m.erase(1);\n    std::cout << m.size() << m.begin()->first << "\\n";',
    ),
    'b12',
  ),
  'set sem repetição': c(
    main(
      '    std::set<int> s{3, 1, 3, 2};\n    s.insert(1);\n    for (int x : s) std::cout << x;\n    std::cout << s.size() << "\\n";',
    ),
    '1233',
  ),
  'array e fill': c(
    main(
      '    std::array<int, 4> a{};\n    a.fill(2);\n    a[3] = 7;\n    std::cout << std::accumulate(a.begin(), a.end(), 0) << a.size() << "\\n";',
    ),
    '134',
  ),
  'pair e make_pair': c(
    main(
      '    auto p = std::make_pair(3, std::string("x"));\n    std::pair<int, int> q{1, 2};\n    std::cout << p.first << p.second << q.first + q.second << "\\n";',
    ),
    '3x3',
  ),
  optional: c(
    main(
      '    std::cout << acha(4).value_or(-1) << " " << acha(3).has_value() << "\\n";\n    if (auto r = acha(2)) std::cout << *r << "\\n";'.replace(
        '    if (auto r = acha(2)) std::cout << *r << "\\n";',
        '    std::optional<int> r = acha(2);\n    if (r) std::cout << *r << "\\n";',
      ),
      'std::optional<int> acha(int x) { if (x % 2 == 0) return x * 10; return std::nullopt; }',
    ),
    '40 0\n20',
  ),
  'min max e min_element': c(
    main(
      '    std::vector<int> v{4, 2, 8};\n    std::cout << std::min(3, 5) << std::max(3, 5) << *std::min_element(v.begin(), v.end()) << *std::max_element(v.begin(), v.end()) << "\\n";',
    ),
    '3528',
  ),
  'find e reverse': c(
    main(
      '    std::vector<int> v{1, 2, 3};\n    std::reverse(v.begin(), v.end());\n    auto it = std::find(v.begin(), v.end(), 2);\n    std::cout << (it - v.begin()) << v[0] << "\\n";',
    ),
    '13',
  ),
  'iteradores explícitos': c(
    main(
      '    std::vector<int> v{1, 2, 3};\n    for (auto it = v.begin(); it != v.end(); ++it) *it *= 2;\n    for (std::vector<int>::iterator it = v.begin(); it != v.end(); it++) std::cout << *it;\n    std::cout << "\\n";',
    ),
    '246',
  ),
  swap: c(main('    int a = 1, b = 2;\n    std::swap(a, b);\n    std::cout << a << b << "\\n";'), '21'),
  // ---------- memória ----------
  'new e delete escalar': c(
    main('    int* p = new int(4);\n    *p += 1;\n    std::cout << *p << "\\n";\n    delete p;'),
    '5',
  ),
  'new[] e delete[]': c(
    main(
      '    int n = 4;\n    int* a = new int[n];\n    for (int i = 0; i < n; i++) a[i] = i * 3;\n    std::cout << a[3] << *(a + 2) << "\\n";\n    delete[] a;',
    ),
    '96',
  ),
  'ponteiro para objeto': c(
    main(
      '    P* p = new P{1, 2};\n    p->x += 10;\n    std::cout << p->x << (*p).y << "\\n";\n    delete p;',
      'struct P { int x, y; };',
    ),
    '112',
  ),
  'lista ligada': c(
    main(
      '    No* cab = nullptr;\n    for (int i = 1; i <= 3; i++) cab = new No{i, cab};\n    int s = 0;\n    while (cab) { s = s * 10 + cab->v; No* prox = cab->prox; delete cab; cab = prox; }\n    std::cout << s << "\\n";',
      'struct No { int v; No* prox; };',
    ),
    '321',
  ),
  'nullptr testa falso': c(main('    int* p = nullptr;\n    if (!p) std::cout << "nulo\\n";'), 'nulo'),
  'array C e ponteiros': c(
    main(
      '    int a[5] = {1, 2, 3};\n    int* p = a;\n    int s = 0;\n    for (int i = 0; i < 5; i++) s += p[i];\n    std::cout << s << sizeof(a) / sizeof(a[0]) << "\\n";',
    ),
    '65',
  ),
  // ---------- enums ----------
  'enum class e switch': c(
    main(
      '    Cor c = Cor::Verde;\n    switch (c) {\n    case Cor::Vermelho: std::cout << "r"; break;\n    case Cor::Verde: std::cout << "g"; break;\n    }\n    std::cout << static_cast<int>(c) << "\\n";',
      'enum class Cor { Vermelho, Verde = 5 };',
    ),
    'g5',
  ),
  'enum sem escopo vira int': c(
    main('    int x = B + 1;\n    std::cout << x << "\\n";', 'enum E { A, B, C };'),
    '2',
  ),
  'structured binding de struct': c(
    main('    P p{3, 4};\n    auto [a, b] = p;\n    std::cout << a + b << "\\n";', 'struct P { int x, y; };'),
    '7',
  ),
  // ---------- erros de memória e indefinidos ----------
  'ub delete duplo': c(main('    int* p = new int(1);\n    delete p;\n    delete p;'), 'delete duplo'),
  'ub uso depois de delete': c(
    main('    int* p = new int(1);\n    delete p;\n    std::cout << *p;'),
    'já destruída',
  ),
  'ub referência pendente': c(
    main('    int* p;\n    {\n        int x = 3;\n        p = &x;\n    }\n    std::cout << *p;'),
    'pendente',
  ),
  'ub índice fora do vector': c(
    main('    std::vector<int> v(3);\n    std::cout << v[3];'),
    'fora dos limites',
  ),
  'ub ponteiro nulo': c(main('    int* p = nullptr;\n    std::cout << *p;'), 'nulo'),
  'ub delete[] errado': c(main('    int* p = new int[3];\n    delete p;'), 'use delete[]'),
  'ub delete sem destrutor virtual': c(
    main('    B* p = new D;\n    delete p;', 'struct B { ~B() {} };\nstruct D : B { int x = 0; };'),
    'sem destrutor virtual',
  ),
  'ub estouro de int': c(main('    int x = 2147483647;\n    x = x + 1;'), 'Estouro'),
  'ub divisão por zero': c(main('    int z = 0;\n    std::cout << 1 / z;'), 'Divisão inteira por zero'),
  'ub variável sem valor': c(main('    int x;\n    std::cout << x;'), 'sem valor'),
  'ub exceção não capturada': c(main('    throw std::runtime_error("solta");'), 'solta'),
  'ub destrutor lança': c(
    main(
      '    try { R r; throw 1; } catch (...) {}',
      'struct R { ~R() noexcept_placeholder { throw 2; } };'.replace(' noexcept_placeholder', ''),
    ),
    'std::terminate',
  ),
  'ub assert': c(
    `#include <cassert>\nint main() {\n    int x = 1;\n    assert(x == 2);\n}\n`,
    'assert falhou',
  ),
  'ub optional vazio': c(
    main(
      '    std::optional<int> o;\n    try { std::cout << o.value(); } catch (const std::exception& e) { throw; }',
    ),
    'bad optional access',
  ),
};

/** Recursos válidos em C++ que o perfil do jogo recusa com 'unsupported'. */
export const CPP_OUTSIDE: Record<string, string> = {
  'herança múltipla': main('', 'struct A {};\nstruct B {};\nstruct C : A, B {};'),
  'herança virtual': main('', 'struct A {};\nstruct B : virtual A {};'),
  unique_ptr: '#include <memory>\nint main() { return 0; }\n',
  'std::function': '#include <functional>\nint main() { return 0; }\n',
  threads: '#include <thread>\nint main() { return 0; }\n',
  'rvalue ref': main('', 'void f(int&& x) {}'),
  goto: main('    goto fim;\n    fim:;'),
  union: main('', 'union U { int a; float b; };'),
  friend: main('', 'class A { friend class B; };'),
  reinterpret_cast: main('    int x = 1;\n    long y = reinterpret_cast<long>(x);'),
  variádico: main('', 'template <typename... Ts> void f(Ts... xs) {}'),
  unordered_map: '#include <unordered_map>\nint main() { return 0; }\n',
  'map::contains': main('    std::map<int, int> m;\n    bool b = m.contains(1);'),
  'declarador de ponteiro de função': main('    int (*op)(int, int) = nullptr;'),
  'char* mutável': main('    char* p = nullptr;'),
  'std::move': main('    std::string a = "x";\n    std::string b = std::move(a);'),
  'long double': main('    long double x = 1.0L;'),
  mutable: main('', 'struct A { mutable int x; };'),
};

const cxx = process.env['CPP_CXX'];
describe.runIf(!!cxx)('oráculo C++ real', () => {
  const { mkdtempSync, rmSync, writeFileSync } = node('node:fs');
  const { spawnSync } = node('node:child_process');
  const dir = mkdtempSync(`${node('node:os').tmpdir()}/dungeon-cpp-`);
  for (const [name, c] of Object.entries(CPP_CASES).filter(([n]) => !n.startsWith('ub ')))
    it(
      name,
      () => {
        const base = `${dir}/${name.replace(/\W+/g, '_')}`;
        writeFileSync(`${base}.cpp`, c.code);
        const built = spawnSync(cxx!, ['-std=c++17', '-O0', '-o', `${base}.exe`, `${base}.cpp`], {
          cwd: dir,
          encoding: 'utf8',
          timeout: 120_000,
        });
        expect(built.status, built.stderr).toBe(0);
        const real = spawnSync(`${base}.exe`, [], { cwd: dir, encoding: 'utf8', timeout: 30_000 });
        expect(real.status, name).toBe(0);
        const ours = runCpp(c.code);
        expect(ours.error ?? undefined, name).toBeUndefined();
        expect(ours.out, name).toBe(real.stdout.replace(/\r\n/g, '\n').replace(/\n$/, ''));
      },
      130_000,
    );
  it('limpa o diretório temporário', () => rmSync(dir, { recursive: true, force: true }));
});

describe('casos do oráculo na VM do jogo', () => {
  it('tem pelo menos 100 programas', () => expect(Object.keys(CPP_CASES).length).toBeGreaterThanOrEqual(100));
  it.each(Object.entries(CPP_CASES))('%s', (name, c) => {
    const ours = runCpp(c.code);
    if (name.startsWith('ub ')) {
      expect(ours.error?.kind, `${name}: ${ours.error?.message}`).toBe('runtime');
      expect(ours.error?.message).toContain(c.out);
    } else {
      expect(ours.error ?? undefined, `${name}: ${ours.error?.message}`).toBeUndefined();
      expect(ours.out).toBe(c.out);
    }
  });
  it.each(Object.entries(CPP_OUTSIDE))('%s fica fora do subconjunto', (name, code) => {
    expect(runCpp(code).error?.kind, `${name}: ${runCpp(code).error?.message}`).toBe('unsupported');
  });
});
