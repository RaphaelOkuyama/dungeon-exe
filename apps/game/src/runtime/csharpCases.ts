/**
 * Casos semânticos do oráculo C#. Cada `body` vira um bloco do mesmo programa .NET, portanto os tipos
 * declarados em `types` têm nomes únicos no arquivo inteiro.
 */
export type CSharpCase = { id: string; body: string; types?: string };
const p = (value: string) => `Console.WriteLine(${value});`;
const one = (id: string, body: string, types?: string): CSharpCase => ({ id, body, ...(types && { types }) });

export const CSHARP_CASES: readonly CSharpCase[] = [
  // Texto de números reais
  one(
    'formatação de double',
    ['0.1', '1e16', '1e17', '1.5e300', '0.0001', '0.00001', '-0.0', '1.0/3', '100.0', '5e-324']
      .map(p)
      .join(''),
  ),
  one(
    'formatação de float',
    ['0.1f', '1f/3', '16777216f', '1e8f', '1e9f', '3.4e38f', '1e-5f'].map(p).join('') +
      p('double.NaN') +
      p('-1/0.0'),
  ),
  one('real em texto', 'double d=2.50; float f=1.1f; Console.WriteLine("d="+d+" f="+f+" c="+\'x\'+1);'),
  one(
    'interpolação',
    'int n=3; string s="ok"; Console.WriteLine($"{n + 1}:{s}:{(n > 2 ? "a" : "b")} {{x}} {1.5f}");',
  ),
  one('interpolação com null', 'string s=null; object o=null; Console.WriteLine($"[{s}{o}]");'),

  // Flags e conversões numéricas
  one(
    'byte em contexto unchecked',
    'int n=300; byte b=(byte)n; Console.WriteLine(b); b+=10; Console.WriteLine(b);',
  ),
  one(
    'conversão checked',
    'int n=300; try { byte b=checked((byte)n); Console.WriteLine(b); } catch(OverflowException){ Console.WriteLine("ov"); }',
  ),
  one(
    'promoção de byte',
    'byte a=200, b=100; int c=a+b; Console.WriteLine(c); a+=b; Console.WriteLine(a); a++; Console.WriteLine(a);',
  ),
  one(
    'char aritmético',
    "char c='a'; c++; Console.WriteLine(c); Console.WriteLine(c+1); Console.WriteLine((char)(c+1));",
  ),
  one(
    'uint com int',
    'uint u=1; int i=-1; Console.WriteLine(u+i); Console.WriteLine(u*2); Console.WriteLine(-u);',
  ),
  one(
    'const dobrada',
    'const double g=2*1.5; const int k=3*4; const string s="a"+"b"; Console.WriteLine(g+":"+k+":"+s);',
  ),
  one(
    'divisão por zero',
    'int z=0; try { Console.WriteLine(1/z); } catch(DivideByZeroException){ Console.WriteLine("zero"); } Console.WriteLine(1.0/z);',
  ),
  one('resto com sinal', 'Console.WriteLine(-7%3); Console.WriteLine(7%-3); Console.WriteLine(-7.5%2);'),
  one(
    'parse',
    'Console.WriteLine(int.Parse("-42")); int v; Console.WriteLine(int.TryParse("x1", out v)); Console.WriteLine(v); Console.WriteLine(double.Parse("2.5")+1);',
  ),
  one(
    'parse inválido',
    'try { int.Parse("9x"); } catch(FormatException){ Console.WriteLine("formato"); } try { int.Parse("99999999999"); } catch(OverflowException){ Console.WriteLine("estouro"); }',
  ),
  one(
    'arredondamento bancário',
    [2.5, 3.5, -2.5, 0.5, 2.4, 2.6].map((n) => p(`Math.Round(${n.toFixed(1)})`)).join(''),
  ),
  one(
    'Math',
    'Console.WriteLine(Math.Sign(-3)); Console.WriteLine(Math.Clamp(15,0,10)); Console.WriteLine(Math.Max(2,3.5)); Console.WriteLine(Math.Abs(-7));',
  ),

  // Structs e referências
  one(
    'struct com construtor e método',
    'PontoA a=new PontoA(1,2); PontoA b=a; b.Mover(); Console.WriteLine(a.X+":"+b.X); PontoA c=new PontoA(); Console.WriteLine(c.X);',
    'struct PontoA { public int X, Y; public PontoA(int x,int y){X=x;Y=y;} public void Mover(){X+=10;} }',
  ),
  one(
    'struct em array e em List',
    'CelB[] a=new CelB[2]; a[0].V=5; a[0].Inc(); Console.WriteLine(a[0].V); List<CelB> l=new List<CelB>(); l.Add(a[0]); l[0].Inc(); Console.WriteLine(l[0].V); CelB t=l[0]; t.V=9; l[0]=t; Console.WriteLine(l[0].V+":"+a[0].V);',
    'struct CelB { public int V; public void Inc(){V++;} }',
  ),
  one(
    'struct em propriedade devolve cópia',
    'CaixaC c=new CaixaC(); c.P=new ItemC(){N=1}; c.P.Inc(); Console.WriteLine(c.P.N);',
    'struct ItemC { public int N; public void Inc(){N++;} } class CaixaC { public ItemC P { get; set; } }',
  ),
  one(
    'struct passado por valor e por ref',
    'ParD p=new ParD(){A=1}; OpD.Valor(p); Console.WriteLine(p.A); OpD.Ref(ref p); Console.WriteLine(p.A);',
    'struct ParD { public int A; } static class OpD { public static void Valor(ParD x){x.A=50;} public static void Ref(ref ParD x){x.A=60;} }',
  ),
  one(
    'struct aninhado copia fundo e referência compartilha',
    'ForaE a=new ForaE(); a.In.N=1; a.Lista=new List<int>(); ForaE b=a; b.In.N=2; b.Lista.Add(7); Console.WriteLine(a.In.N+":"+b.In.N+":"+a.Lista.Count);',
    'struct DentroE { public int N; } struct ForaE { public DentroE In; public List<int> Lista; }',
  ),
  one(
    'boxing de struct por interface',
    'ContF s=new ContF(); IContF i=s; i.Inc(); i.Inc(); Console.WriteLine(s.N+":"+i.N); IContF j=i; j.Inc(); Console.WriteLine(i.N); ContF u=(ContF)i; u.Inc(); Console.WriteLine(i.N+":"+u.N);',
    'interface IContF { int N { get; } void Inc(); } struct ContF : IContF { public int N { get; private set; } public void Inc(){N++;} }',
  ),
  one(
    'unboxing exige o tipo exato',
    'object o=5; try { long n=(long)o; Console.WriteLine(n); } catch(InvalidCastException){ Console.WriteLine("cast"); } Console.WriteLine((long)(int)o);',
  ),
  one(
    'igualdade em object',
    'object a=3, b=3; Console.WriteLine(a==b); Console.WriteLine(a.Equals(b)); Console.WriteLine(a.Equals(3L)); Console.WriteLine("x".Equals("x"));',
  ),
  one(
    'struct como chave',
    'Dictionary<ChaveG,int> d=new Dictionary<ChaveG,int>(); d[new ChaveG(1,2)]=5; Console.WriteLine(d[new ChaveG(1,2)]); Console.WriteLine(d.ContainsKey(new ChaveG(2,1)));',
    'struct ChaveG { public int L,C; public ChaveG(int l,int c){L=l;C=c;} }',
  ),
  one(
    'array é referência',
    'int[] a={1,2}; void Troca(int[] x){x[0]=9; x=new int[]{7};} Troca(a); Console.WriteLine(a[0]);',
  ),
  one(
    'retorno de struct é cópia',
    'FonteH f=new FonteH(); ValH v=f.Ler(); v.N=8; Console.WriteLine(f.Ler().N);',
    'struct ValH { public int N; } class FonteH { ValH v; public ValH Ler(){return v;} }',
  ),

  // ref, out, in
  one(
    'ref em local',
    'void Dobra(ref int n){n*=2;} int a=4; Dobra(ref a); Dobra(ref a); Console.WriteLine(a);',
  ),
  one(
    'out declarado na chamada',
    'bool Div(int a,int b,out int q){ q=0; if(b==0) return false; q=a/b; return true; } if(Div(9,2,out int r)) Console.WriteLine(r); Console.WriteLine(Div(1,0,out _));',
  ),
  one(
    'ref em posição de array e campo',
    'void Soma(ref int n){n+=5;} int[] a={1,2}; Soma(ref a[1]); Console.WriteLine(a[1]); NoI x=new NoI(); Soma(ref x.V); Console.WriteLine(x.V);',
    'class NoI { public int V; }',
  ),
  one(
    'troca com ref genérico',
    'int a=1,b=2; UtilJ.Troca(ref a, ref b); Console.WriteLine(a+":"+b); string s="x",t="y"; UtilJ.Troca<string>(ref s, ref t); Console.WriteLine(s+t);',
    'static class UtilJ { public static void Troca<T>(ref T a, ref T b){ T c=a; a=b; b=c; } }',
  ),
  one(
    'dois ref para a mesma variável',
    'void F(ref int a, ref int b){ a=1; b+=10; Console.WriteLine(a); } int n=5; F(ref n, ref n); Console.WriteLine(n);',
  ),
  one(
    'in lê sem copiar de volta',
    'int Le(in int n){return n+1;} int a=3; Console.WriteLine(Le(a)); Console.WriteLine(Le(in a));',
  ),

  // Classes
  one(
    'encadeamento base e this',
    'FilhoK f=new FilhoK(); Console.WriteLine(f.N+":"+f.T);',
    'class PaiK { public int N; public PaiK(int n){Console.WriteLine("pai "+n);N=n;} } class FilhoK : PaiK { public string T="campo"; public FilhoK():this(7){Console.WriteLine("vazio");} public FilhoK(int n):base(n*2){Console.WriteLine("filho "+T);} }',
  ),
  one(
    'ordem de inicialização',
    'new BL();',
    'class AL { int a=RegL.D("campo A"); public AL(){RegL.D("ctor A");V();} public virtual void V(){RegL.D("V A");} } class BL : AL { int b=RegL.D("campo B"); public BL(){RegL.D("ctor B");} public override void V(){RegL.D("V B "+b);} } static class RegL { public static int D(string s){Console.WriteLine(s);return 4;} }',
  ),
  one(
    'protected e private',
    'Console.WriteLine(new SubM().Ler());',
    'class SupM { protected int x=3; private int y=4; protected int Y(){return y;} } class SubM : SupM { public int Ler(){return x*10+Y();} }',
  ),
  one(
    'propriedade virtual',
    'AnM a=new CaoM(); Console.WriteLine(a.Som); Console.WriteLine(a.Duas()); a.Vida=5; Console.WriteLine(a.Vida);',
    'abstract class AnM { public abstract string Som { get; } public virtual int Vida { get; set; } public string Duas(){return Som+Som;} } class CaoM : AnM { public override string Som => "au"; int v; public override int Vida { get { return v; } set { v=value*2; } } }',
  ),
  one(
    'propriedade de interface',
    'INomN i=new NomN("z"); Console.WriteLine(i.Nome);',
    'interface INomN { string Nome { get; } } class NomN : INomN { public string Nome { get; } public NomN(string n){Nome=n;} }',
  ),
  one(
    'private set e init',
    'ContaO c=new ContaO(){Dono="eu"}; c.Dep(5); Console.WriteLine(c.Dono+c.Saldo);',
    'class ContaO { public string Dono { get; init; } public int Saldo { get; private set; } public void Dep(int n){Saldo+=n;} }',
  ),
  one(
    'base.Metodo e override em três níveis',
    'A1P a=new C1P(); Console.WriteLine(a.F()); Console.WriteLine(((B1P)a).F());',
    'class A1P { public virtual string F(){return "A";} } class B1P : A1P { public override string F(){return "B"+base.F();} } class C1P : B1P { public override string F(){return "C"+base.F();} }',
  ),
  one(
    'new oculta sem despacho virtual',
    'OcQ a=new OdQ(); Console.WriteLine(a.F()); Console.WriteLine(new OdQ().F());',
    'class OcQ { public virtual int F(){return 1;} } class OdQ : OcQ { public new int F(){return 2;} }',
  ),
  one(
    'ToString do jogador',
    'PeçaR x=new PeçaR(3); Console.WriteLine(x); Console.WriteLine("p="+x); Console.WriteLine($"{x}"); object o=x; Console.WriteLine(o.ToString());',
    'class PeçaR { int n; public PeçaR(int n){this.n=n;} public override string ToString(){return "peça "+n;} }',
  ),
  one(
    'ToString padrão',
    'Console.WriteLine(new SemS()); Console.WriteLine(new List<int>()); Console.WriteLine(new int[2,3]); Console.WriteLine(new CxS<string>());',
    'class SemS {} class CxS<T> {}',
  ),
  one(
    'static e construtor static',
    'Console.WriteLine(GlT.N); GlT.N++; Console.WriteLine(GlT.N);',
    'static class GlT { public static int N=2; public const int K=5; static GlT(){N=N*K;} }',
  ),
  one(
    'sobrecarga',
    'Console.WriteLine(SbU.F(1)); Console.WriteLine(SbU.F(1L)); Console.WriteLine(SbU.F(1.0)); Console.WriteLine(SbU.F("a")); Console.WriteLine(SbU.F((object)1)); byte b=1; Console.WriteLine(SbU.F(b));',
    'static class SbU { public static string F(int x)=>"int"; public static string F(long x)=>"long"; public static string F(double x)=>"double"; public static string F(object x)=>"object"; public static string F(string x)=>"string"; }',
  ),
  one(
    'operadores do usuário',
    'VetV a=new VetV(1,2), b=new VetV(3,4); VetV c=a+b*2; c+=a; Console.WriteLine(c.X+":"+c.Y); Console.WriteLine((-c).X); Console.WriteLine(a==new VetV(1,2)); Console.WriteLine(a!=b);',
    'struct VetV { public int X,Y; public VetV(int x,int y){X=x;Y=y;} public static VetV operator +(VetV a,VetV b)=>new VetV(a.X+b.X,a.Y+b.Y); public static VetV operator *(VetV a,int k)=>new VetV(a.X*k,a.Y*k); public static VetV operator -(VetV a)=>new VetV(-a.X,-a.Y); public static bool operator ==(VetV a,VetV b)=>a.X==b.X&&a.Y==b.Y; public static bool operator !=(VetV a,VetV b)=>!(a==b); }',
  ),
  one(
    'enum com valores',
    'NivW n=NivW.Alto; Console.WriteLine(n); Console.WriteLine((int)n); Console.WriteLine((NivW)1); Console.WriteLine((NivW)42); Console.WriteLine(NivW.Baixo<n); Console.WriteLine((int)NivW.Max); Console.WriteLine(default(NivW));',
    'enum NivW { Baixo=1, Medio, Alto=5, Max }',
  ),
  one(
    'enum em switch',
    'CorX c=CorX.Azul; switch(c){ case CorX.Verde: Console.WriteLine("v"); break; case CorX.Azul: case CorX.Roxo: Console.WriteLine("a"); break; }',
    'enum CorX { Verde, Azul, Roxo }',
  ),
  one(
    'is, as e padrão',
    'object o="texto"; if(o is string s) Console.WriteLine(s.Length); Console.WriteLine(o is int); Console.WriteLine((o as List<int>)==null); object k=7; if(k is int n && n>5) Console.WriteLine(n); Console.WriteLine(k is long); Console.WriteLine(o is not null);',
  ),
  one(
    'is em negação',
    'object o=3; int F(object x){ if(!(x is int n)) return -1; return n*2; } Console.WriteLine(F(o)); Console.WriteLine(F("a"));',
  ),
  one(
    'cast de classe',
    'BsY b=new DvY(); Console.WriteLine(((DvY)b).Z); try { DvY d=(DvY)new BsY(); Console.WriteLine(d.Z); } catch(InvalidCastException){ Console.WriteLine("cast"); }',
    'class BsY {} class DvY : BsY { public int Z=6; }',
  ),
  one(
    'GetType e typeof',
    'object o=1; Console.WriteLine(o.GetType()==typeof(int)); Console.WriteLine(o.GetType().Name); Console.WriteLine(typeof(Dictionary<string,int[]>)); Console.WriteLine(new List<string>().GetType());',
  ),

  // Genéricos reificados
  one(
    'classe genérica',
    'PilhaZ<int> p=new PilhaZ<int>(); p.Push(1); p.Push(2); Console.WriteLine(p.Pop()+p.Pop()); PilhaZ<string> q=new PilhaZ<string>(); q.Push("a"); Console.WriteLine(q.Pop()); Console.WriteLine(q.Tipo());',
    'class PilhaZ<T> { List<T> l=new List<T>(); public void Push(T x){l.Add(x);} public T Pop(){T x=l[l.Count-1]; l.RemoveAt(l.Count-1); return x;} public string Tipo(){return typeof(T).Name;} }',
  ),
  one(
    'static por instância genérica',
    'CntA<int>.N++; CntA<int>.N++; CntA<string>.N++; Console.WriteLine(CntA<int>.N+":"+CntA<string>.N);',
    'class CntA<T> { public static int N; }',
  ),
  one(
    'default(T)',
    'Console.WriteLine(DfB.V<int>()); Console.WriteLine(DfB.V<string>()==null); Console.WriteLine(DfB.V<bool>());',
    'static class DfB { public static T V<T>(){return default(T);} }',
  ),
  one(
    'inferência e restrição IComparable',
    'Console.WriteLine(MxC.Max(3,9)); Console.WriteLine(MxC.Max("b","a")); Console.WriteLine(MxC.Max(1.5,0.5));',
    'static class MxC { public static T Max<T>(T a,T b) where T : IComparable<T> { return a.CompareTo(b)>=0?a:b; } }',
  ),
  one(
    'inferência por lambda',
    'List<string> r=MpD.Map(new List<int>{1,2,3}, x=>"n"+x*2); Console.WriteLine(string.Join(",", r)); Console.WriteLine(MpD.Red(new int[]{1,2,3}, 10, (a,x)=>a+x));',
    'static class MpD { public static List<R> Map<T,R>(List<T> l, Func<T,R> f){ List<R> r=new List<R>(); foreach(T x in l) r.Add(f(x)); return r; } public static A Red<T,A>(T[] l, A s, Func<A,T,A> f){ foreach(T x in l) s=f(s,x); return s; } }',
  ),
  one(
    'interface genérica e restrição new()',
    'IRepE<PtE> r=new RepE<PtE>(); Console.WriteLine(r.Novo().N);',
    'interface IRepE<T> { T Novo(); } class RepE<T> : IRepE<T> where T : new() { public T Novo(){return new T();} } class PtE { public int N=12; }',
  ),
  one(
    'genérico aninhado e recursivo',
    'NoF<int> n=new NoF<int>(1,new NoF<int>(2,null)); Console.WriteLine(n.Soma(x=>x)); Console.WriteLine(typeof(NoF<NoF<int>>));',
    'class NoF<T> { T v; NoF<T> p; public NoF(T v,NoF<T> p){this.v=v;this.p=p;} public int Soma(Func<T,int> f){return f(v)+(p==null?0:p.Soma(f));} }',
  ),
  one(
    'struct genérico copia',
    'ParG<int,string> a=new ParG<int,string>(){A=1,B="x"}; ParG<int,string> b=a; b.A=2; Console.WriteLine(a.A+b.A+a.B);',
    'struct ParG<X,Y> { public X A; public Y B; }',
  ),
  one(
    'IComparable do jogador em Sort',
    'List<HrH> l=new List<HrH>(){new HrH(3),new HrH(1),new HrH(2)}; l.Sort(); foreach(HrH h in l) Console.WriteLine(h.N);',
    'class HrH : IComparable<HrH> { public int N; public HrH(int n){N=n;} public int CompareTo(HrH o){return N.CompareTo(o.N);} }',
  ),

  // Delegates e closures
  one(
    'delegate declarado',
    'OpI s=(a,b)=>a+b; OpI m=Vezes; int Vezes(int a,int b)=>a*b; Console.WriteLine(s(2,3)); Console.WriteLine(m(2,3)); Console.WriteLine(s.Invoke(1,1));',
    'delegate int OpI(int a,int b);',
  ),
  one(
    'delegate genérico',
    'ConvJ<int,string> c=n=>"v"+n; Console.WriteLine(c(4));',
    'delegate R ConvJ<T,R>(T x);',
  ),
  one(
    'Action e bloco',
    'int t=0; Action<int> add=n=>{ t+=n; if(n>5) return; t+=100; }; add(1); add(10); Console.WriteLine(t); Action z=()=>Console.WriteLine("fim"); z();',
  ),
  one(
    'grupo de métodos com instância',
    'CtK c=new CtK(); Action a=c.Inc; a(); a(); Console.WriteLine(c.N); Func<int,int> f=CtK.Dobro; Console.WriteLine(f(21));',
    'class CtK { public int N; public void Inc(){N++;} public static int Dobro(int x){return x*2;} }',
  ),
  one(
    'captura compartilhada',
    'int n=0; Action i=()=>n++; Func<int> g=()=>n; i(); i(); Console.WriteLine(g()); n=40; i(); Console.WriteLine(g());',
  ),
  one(
    'captura no for e no corpo',
    'List<Func<int>> a=new List<Func<int>>(), b=new List<Func<int>>(); for(int i=0;i<3;i++){ int j=i; a.Add(()=>i); b.Add(()=>j); } Console.WriteLine(a[0]()+":"+a[2]()+":"+b[0]()+":"+b[2]());',
  ),
  one(
    'closure devolvida',
    'Func<int> Conta(int s){ int n=s; return ()=>++n; } Func<int> a=Conta(0), b=Conta(10); a(); a(); Console.WriteLine(a()+":"+b());',
  ),
  one(
    'função local recursiva e uso antes da declaração',
    'Console.WriteLine(Fat(5)); int Fat(int n)=>n<2?1:n*Fat(n-1);',
  ),
  one('função local captura variável posterior', 'int n=1; int L(){return n;} n=6; Console.WriteLine(L());'),
  one('lambda recursiva', 'Func<int,int> f=null; f=n=>n==0?0:n+f(n-1); Console.WriteLine(f(4));'),
  one(
    'delegate nulo',
    'Action a=null; a?.Invoke(); try { a(); } catch(NullReferenceException){ Console.WriteLine("nulo"); }',
  ),
  one(
    'lambda em campo',
    'BtL b=new BtL(); b.Ao=x=>x+1; Console.WriteLine(b.Ao(1)); Console.WriteLine(b.Usa(5));',
    'class BtL { public Func<int,int> Ao; public int Usa(int n){return Ao(n);} }',
  ),

  // Coleções e comparadores
  one(
    'inicializadores',
    'int[] a={1,2}; var b=new[]{3,4}; int[,] m={{1,2,3},{4,5,6}}; List<int> l=new List<int>{5,6}; Dictionary<string,int> d=new Dictionary<string,int>{{"a",1},{"b",2}}; Dictionary<string,int> e=new(){["c"]=3}; Console.WriteLine(a[1]+b[0]+m[1,2]+l[1]+d["b"]+e["c"]); Console.WriteLine(m.GetLength(0)+":"+m.GetLength(1));',
  ),
  one(
    'foreach em Dictionary',
    'Dictionary<string,int> d=new Dictionary<string,int>(); d["x"]=1; d["y"]=2; foreach(KeyValuePair<string,int> k in d) Console.WriteLine(k.Key+k.Value); foreach(var k in d) Console.WriteLine(k); foreach(string s in d.Keys) d[s]=d[s]*10; foreach(int v in d.Values) Console.WriteLine(v);',
  ),
  one(
    'Remove durante foreach em Dictionary',
    'Dictionary<int,int> d=new Dictionary<int,int>{{1,1},{2,2},{3,3}}; foreach(var k in d){ if(k.Key==1) d.Remove(2); Console.WriteLine(k.Key); }',
  ),
  one(
    'mudança durante foreach',
    'List<int> l=new List<int>{1,2}; try { foreach(int x in l) l.Add(x); } catch(InvalidOperationException){ Console.WriteLine("inv"); } try { foreach(int x in l) l[0]=0; } catch(InvalidOperationException){ Console.WriteLine("inv2"); } Dictionary<int,int> d=new Dictionary<int,int>{{1,1}}; try { foreach(var k in d) d.Add(9,9); } catch(InvalidOperationException){ Console.WriteLine("inv3"); }',
  ),
  one(
    'new virtual abre outra posição',
    'PvA a=new PvC(); PvB b=new PvC(); Console.WriteLine(a.N+":"+b.N+":"+a.M()+":"+b.M()); a=new PvB(); Console.WriteLine(a.N+":"+a.M());',
    'class PvA { public virtual int N=>1; public virtual int M()=>1; } class PvB : PvA { public new virtual int N=>2; public new virtual int M()=>2; } class PvC : PvB { public override int N=>3; public override int M()=>3; }',
  ),
  one(
    'interface parte da classe que a declara',
    'IvP p=new IvC(); Console.WriteLine(p.N+":"+p.M()); p=new IvD(); Console.WriteLine(p.N+":"+p.M()); p=new IvE(); Console.WriteLine(p.N+":"+p.M()); p=new IvF(); Console.WriteLine(p.N+":"+p.M());',
    'interface IvP { int N { get; } int M(); } class IvB : IvP { public virtual int N=>1; public virtual int M()=>1; } class IvC : IvB { public new int N=>2; public new int M()=>2; } class IvD : IvB { public override int N=>3; public override int M()=>3; } class IvE : IvC, IvP { } class IvF : IvD, IvP { }',
  ),
  one(
    'CompareTo escondido e IComparer por interface própria',
    'List<CvB> l=new List<CvB>{new CvB(1),new CvB(3),new CvB(2)}; l.Sort(); foreach(CvB x in l) Console.Write(x.V+" "); l.Sort(new CvO()); foreach(CvB x in l) Console.Write(x.V+" "); Console.WriteLine();',
    'class CvA : IComparable<CvA> { public int V; public int CompareTo(CvA o)=>V-o.V; } class CvB : CvA { public CvB(int v){V=v;} public new int CompareTo(CvA o)=>o.V-V; } interface IvO : IComparer<CvB> { } class CvO : IvO { public int Compare(CvB a, CvB b)=>b.V-a.V; }',
  ),
  one(
    'TryGetValue e GetValueOrDefault',
    'Dictionary<string,int> d=new Dictionary<string,int>{{"a",1}}; if(d.TryGetValue("a",out int v)) Console.WriteLine(v); Console.WriteLine(d.TryGetValue("b",out v)); Console.WriteLine(v); Console.WriteLine(d.GetValueOrDefault("z",7)); Console.WriteLine(d.TryAdd("a",3));',
  ),
  one(
    'chave ausente',
    'Dictionary<string,int> d=new Dictionary<string,int>(); try { Console.WriteLine(d["k"]); } catch(KeyNotFoundException){ Console.WriteLine("ausente"); } try { d.Add("a",1); d.Add("a",2); } catch(ArgumentException){ Console.WriteLine("dup"); }',
  ),
  one(
    'ordem de Stack e Queue',
    'Stack<int> s=new Stack<int>(); Queue<int> q=new Queue<int>(); for(int i=0;i<3;i++){s.Push(i);q.Enqueue(i);} foreach(int x in s) Console.WriteLine(x); foreach(int x in q) Console.WriteLine(x); Console.WriteLine(s.ToArray()[0]+":"+q.ToArray()[0]); Console.WriteLine(s.Contains(1)); Stack<int> t=new Stack<int>(s); Console.WriteLine(t.Pop());',
  ),
  one(
    'TryPop e TryDequeue',
    'Stack<int> s=new Stack<int>(); Console.WriteLine(s.TryPop(out int a)); s.Push(4); Console.WriteLine(s.TryPop(out a)); Console.WriteLine(a); Queue<string> q=new Queue<string>(); Console.WriteLine(q.TryDequeue(out string t)); Console.WriteLine(t==null);',
  ),
  one(
    'PriorityQueue por texto e por comparador',
    'PriorityQueue<int,string> q=new PriorityQueue<int,string>(); q.Enqueue(1,"b"); q.Enqueue(2,"a"); q.Enqueue(3,"c"); Console.WriteLine(q.Dequeue()); var r=new PriorityQueue<string,int>(Comparer<int>.Create((a,b)=>b.CompareTo(a))); r.Enqueue("x",1); r.Enqueue("y",5); Console.WriteLine(r.Peek()); while(r.TryDequeue(out string e,out int p)) Console.WriteLine(e+p);',
  ),
  one(
    'Sort com Comparison e IComparer',
    'List<string> l=new List<string>{"bbb","a","cc"}; l.Sort((a,b)=>a.Length-b.Length); Console.WriteLine(string.Join(",",l)); l.Sort(new InvM()); Console.WriteLine(string.Join(",",l)); int[] v={3,1,2}; Array.Sort(v); Console.WriteLine(string.Join(" ",v)); Array.Reverse(v); Console.WriteLine(v[0]); l.Sort(); Console.WriteLine(l[0]);',
    'class InvM : IComparer<string> { public int Compare(string a,string b){return b.CompareTo(a);} }',
  ),
  one(
    'Sort sem IComparable',
    'List<SemN> l=new List<SemN>{new SemN(),new SemN()}; try { l.Sort(); } catch(InvalidOperationException){ Console.WriteLine("sem ordem"); }',
    'class SemN {}',
  ),
  one(
    'operações de List',
    'List<int> l=new List<int>{5,3,8,3}; l.Insert(1,9); l.AddRange(new int[]{1,1}); Console.WriteLine(l.IndexOf(3)); Console.WriteLine(l.RemoveAll(x=>x==1)); Console.WriteLine(l.Find(x=>x>5)+":"+l.FindIndex(x=>x==8)+":"+l.Exists(x=>x==100)); l.Reverse(); Console.WriteLine(string.Join(",",l)); Console.WriteLine(l.GetRange(1,2).Count); l.ForEach(x=>Console.WriteLine(x)); Console.WriteLine(l.FindAll(x=>x>4).Count);',
  ),
  one(
    'conjuntos',
    'HashSet<int> a=new HashSet<int>{1,2,3}, b=new HashSet<int>{2,3,4}; a.IntersectWith(b); Console.WriteLine(a.Count); a.UnionWith(new int[]{9}); Console.WriteLine(a.Contains(9)); a.ExceptWith(b); Console.WriteLine(a.Count); Console.WriteLine(a.SetEquals(new List<int>{9})); Console.WriteLine(b.Overlaps(a)); Console.WriteLine(b.Add(4));',
  ),
  one(
    'cópia de coleção',
    'List<int> a=new List<int>{1,2}; List<int> b=new List<int>(a); b.Add(3); Console.WriteLine(a.Count+":"+b.Count); HashSet<int> h=new HashSet<int>(new int[]{1,1,2}); Console.WriteLine(h.Count); Dictionary<int,int> d=new Dictionary<int,int>{{1,2}}; Dictionary<int,int> e=new Dictionary<int,int>(d); e[1]=3; Console.WriteLine(d[1]);',
  ),
  one(
    'IEnumerable como parâmetro',
    'int S(IEnumerable<int> x){int t=0; foreach(int n in x) t+=n; return t;} Console.WriteLine(S(new int[]{1,2})); Console.WriteLine(S(new List<int>{3})); Console.WriteLine(S(new HashSet<int>{4,5})); Console.WriteLine(S(new Dictionary<string,int>{{"a",6}}.Values));',
  ),
  one(
    'matriz por foreach',
    'int[,] m=new int[2,2]{{1,2},{3,4}}; foreach(int x in m) Console.WriteLine(x); int[][] j={new int[]{1},new[]{2,3}}; Console.WriteLine(j[1].Length); Console.WriteLine(m.Rank);',
  ),
  one(
    'texto',
    'string s=" Água,fogo ,terra "; string[] p=s.Trim().Split(\',\'); Console.WriteLine(p.Length+p[1].Trim()); Console.WriteLine("abc".Replace("b","--")+"abc".IndexOf("c")+"abc".IndexOf(\'z\')); Console.WriteLine("7".PadLeft(3,\'0\')+"|"+"x".PadRight(3)+"|"); Console.WriteLine("aBc".ToUpper()+"aBc".ToLower()); Console.WriteLine(string.IsNullOrEmpty("")); foreach(char c in "oi") Console.WriteLine(c); Console.WriteLine("b"[0]==\'b\');',
  ),
  one(
    'comparação ordinal',
    'Console.WriteLine("a".CompareTo("b")<0); Console.WriteLine("B".CompareTo("a")<0); Console.WriteLine("a".CompareTo("a")); Console.WriteLine(3.CompareTo(5)); Console.WriteLine(true.CompareTo(false));',
  ),
  one(
    'array covariante',
    'object[] a=new string[]{"x"}; try { a[0]=1; } catch(ArrayTypeMismatchException){ Console.WriteLine("tipo"); } Console.WriteLine(a[0]);',
  ),

  // Nullable
  one(
    'acesso condicional',
    'string s=null; Console.WriteLine(s?.Length==null); Console.WriteLine(s?.Length ?? -1); s="abc"; Console.WriteLine(s?.Length); NoO n=new NoO(); Console.WriteLine(n.P?.P?.V ?? 4); n.P=new NoO(){V=8}; Console.WriteLine(n.P?.V);',
    'class NoO { public int V; public NoO P; }',
  ),
  one(
    'operadores elevados',
    'int? a=null,b=3; Console.WriteLine((a+b)==null); Console.WriteLine(a<b); Console.WriteLine(b+1); Console.WriteLine(a==null); b??=9; a??=7; Console.WriteLine(a+b); Console.WriteLine(a.HasValue); b+=1; b++; Console.WriteLine(b);',
  ),
  one(
    'nullable sem valor',
    'int? a=null; try { Console.WriteLine(a.Value); } catch(InvalidOperationException){ Console.WriteLine("vazio"); } object o=a; Console.WriteLine(o==null); int? c=5; object q=c; Console.WriteLine(q is int);',
  ),

  // Controle e atribuição definitiva
  one(
    'while(true) sem retorno final',
    'int F(){ int i=0; while(true){ if(++i>3) return i; } } Console.WriteLine(F());',
  ),
  one(
    'switch exaustivo com retorno',
    'int F(int n){ switch(n){ case 1: return 10; default: return 20; } } Console.WriteLine(F(1)+F(2));',
  ),
  one(
    'atribuição definitiva por ramos',
    'int x; bool b=1<2; if(b) x=1; else x=2; int y; do { y=5; } while(false); int z; while(true){ z=3; break; } Console.WriteLine(x+y+z);',
  ),
  one(
    'continue em for e do',
    'int t=0; for(int i=0;i<5;i++){ if(i%2==0) continue; t+=i; } int k=0; do { k++; if(k==2) continue; t+=10; } while(k<3); Console.WriteLine(t);',
  ),
  one(
    'switch com goto do fluxo em laço',
    'for(int i=0;i<3;i++){ switch(i){ case 1: continue; default: break; } Console.WriteLine(i); }',
  ),
  one(
    'switch por texto e null',
    'string s=null; switch(s){ case null: Console.WriteLine("n"); break; case "a": Console.WriteLine("a"); break; }',
  ),
  one(
    'ordem de avaliação',
    'int i=0; int[] a=new int[3]; a[i++]=i++; Console.WriteLine(a[0]+":"+i); int n=1; n+=n++ + ++n; Console.WriteLine(n);',
  ),

  // Exceções
  one(
    'exceção do jogador',
    'try { throw new ErrP("ruim",7); } catch(ErrP e) when(e.Cod>5) { Console.WriteLine(e.Message+e.Cod); } try { throw new ErrP("outro",1); } catch(ErrP e) when(e.Cod>5) { Console.WriteLine("não"); } catch(Exception e) { Console.WriteLine(e.GetType().Name+e.Message); }',
    'class ErrP : Exception { public int Cod; public ErrP(string m,int c):base(m){Cod=c;} }',
  ),
  one(
    'mensagem padrão e InnerException',
    'Console.WriteLine(new Exception().Message); Console.WriteLine(new SmQ().Message); try { try { int z=0; z=1/z; } catch(Exception e) { throw new InvalidOperationException("fora",e); } } catch(Exception e) { Console.WriteLine(e.Message+":"+(e.InnerException is DivideByZeroException)); }',
    'class SmQ : Exception {}',
  ),
  one(
    'finally em retorno e relançamento',
    'int F(){ try { return 1; } finally { Console.WriteLine("f"); } } Console.WriteLine(F()); try { try { throw new ArgumentException("a"); } catch { Console.WriteLine("c"); throw; } finally { Console.WriteLine("g"); } } catch(ArgumentException e){ Console.WriteLine(e.Message); }',
  ),
  one(
    'finally em break',
    'for(int i=0;i<3;i++){ try { if(i==1) break; Console.WriteLine(i); } finally { Console.WriteLine("f"+i); } }',
  ),
  one(
    'finally troca a exceção',
    'try { try { throw new Exception("a"); } finally { int z=0; z=1/z; } } catch(DivideByZeroException){ Console.WriteLine("div"); }',
  ),
  one(
    'IEquatable e Equals',
    'Console.WriteLine(new IdR(3).Equals(new IdR(3)));',
    'class IdR : IEquatable<IdR> { int n; public IdR(int n){this.n=n;} public bool Equals(IdR o){return o!=null&&o.n==n;} }',
  ),

  one(
    'lado direito antes da falha do destino',
    'int F(){Console.WriteLine("F"); return 1;} int[] a=new int[1]; try { a[3]=F(); } catch(IndexOutOfRangeException){ Console.WriteLine("i"); } try { a[3]+=F(); } catch(IndexOutOfRangeException){ Console.WriteLine("i"); } int[] n=null; try { n[0]=F(); } catch(NullReferenceException){ Console.WriteLine("n"); } NlO o=null; try { o.V=F(); } catch(NullReferenceException){ Console.WriteLine("o"); }',
    'class NlO { public int V; }',
  ),
  one(
    'unários elevados',
    'int? a=3, b=null; Console.WriteLine(-a); Console.WriteLine((-b)==null); b++; Console.WriteLine(b==null); Console.WriteLine(~a); a--; Console.WriteLine(a);',
  ),
  // Programas que combinam recursos
  one(
    'atribuição com deslocamento',
    'int a=5; a<<=2; Console.WriteLine(a); a>>=1; Console.WriteLine(a); a=-8; a>>>=28; Console.WriteLine(a); uint u=1; u<<=33; Console.WriteLine(u);',
  ),
  one(
    '??= e curto-circuito',
    'string s=null; int n=0; string F(){n++; return "v";} s??=F(); s??=F(); Console.WriteLine(s+n); int? a=null; int b=(a??=4)+1; Console.WriteLine(b);',
  ),
  one(
    'struct com propriedade automática e this',
    'TmA t=new TmA(2); t.Dobra(); Console.WriteLine(t.V); t.Troca(); Console.WriteLine(t.V);',
    'struct TmA { public int V { get; set; } public TmA(int v){V=v;} public void Dobra(){V*=2;} public void Troca(){this=new TmA(99);} }',
  ),
  one(
    'struct dentro de classe por campo',
    'AgB a=new AgB(); a.P.X=3; a.P.Anda(); AgB b=a; b.P.X++; Console.WriteLine(a.P.X);',
    'struct PsB { public int X; public void Anda(){X+=10;} } class AgB { public PsB P; }',
  ),
  one(
    'struct readonly em campo não muda',
    'RoC r=new RoC(); r.Tenta(); Console.WriteLine(r.Ler());',
    'struct CnC { public int N; public void Inc(){N++;} } class RoC { readonly CnC c=new CnC(); public void Tenta(){c.Inc();c.Inc();} public int Ler(){return c.N;} }',
  ),
  one(
    'foreach de struct não muda a origem',
    'ItD[] a=new ItD[]{new ItD(){N=1}}; foreach(ItD i in a) i.Inc(); Console.WriteLine(a[0].N); for(int k=0;k<a.Length;k++) a[k].Inc(); Console.WriteLine(a[0].N);',
    'struct ItD { public int N; public void Inc(){N++;} }',
  ),
  one(
    'captura de struct compartilha a variável',
    'PtF p=new PtF(); Action a=()=>p.X++; a(); a(); Console.WriteLine(p.X); PtF q=p; a(); Console.WriteLine(q.X+":"+p.X);',
    'struct PtF { public int X; }',
  ),
  one(
    'struct por interface genérica sem boxing',
    'CtG c=new CtG(); UsG.Dois(ref c); Console.WriteLine(c.N);',
    'interface IIncG { void Inc(); } struct CtG : IIncG { public int N; public void Inc(){N++;} } static class UsG { public static void Dois<T>(ref T x) where T : IIncG { x.Inc(); x.Inc(); } }',
  ),
  one(
    'array de arrays e cópia rasa',
    'int[][] a=new int[2][]; a[0]=new int[]{1}; a[1]=a[0]; a[1][0]++; Console.WriteLine(a[0][0]); Console.WriteLine(a.Length); try { int[][] b=new int[1][]; b[0][0]=1; } catch(NullReferenceException){ Console.WriteLine("nulo"); }',
  ),
  one(
    'índice fora',
    'int[] a=new int[2]; try { a[2]=1; } catch(IndexOutOfRangeException){ Console.WriteLine("array"); } List<int> l=new List<int>(); try { l[0]=1; } catch(ArgumentOutOfRangeException){ Console.WriteLine("lista"); } try { Console.WriteLine("ab"[5]); } catch(IndexOutOfRangeException){ Console.WriteLine("texto"); }',
  ),
  one(
    'coleções vazias',
    'try { new Stack<int>().Pop(); } catch(InvalidOperationException){ Console.WriteLine("pilha"); } try { new Queue<int>().Dequeue(); } catch(InvalidOperationException){ Console.WriteLine("fila"); } try { new PriorityQueue<int,int>().Peek(); } catch(InvalidOperationException){ Console.WriteLine("prioridade"); }',
  ),
  one(
    'RemoveAt e Remove',
    'List<string> l=new List<string>{"a","b","a"}; Console.WriteLine(l.Remove("a")); Console.WriteLine(string.Join("",l)); l.RemoveAt(0); Console.WriteLine(l[0]); Console.WriteLine(l.Remove("z")); Console.WriteLine(l.Contains("a"));',
  ),
  one(
    'interface como parâmetro e lista polimórfica',
    'List<IForH> l=new List<IForH>{new QdH(2),new CrH(1)}; double t=0; foreach(IForH f in l) t+=f.Area(); Console.WriteLine(t);',
    'interface IForH { double Area(); } class QdH : IForH { double l; public QdH(double l){this.l=l;} public double Area(){return l*l;} } class CrH : IForH { double r; public CrH(double r){this.r=r;} public double Area(){return 3*r*r;} }',
  ),
  one(
    'classe abstrata com construtor',
    'BsI b=new FlI("x"); Console.WriteLine(b.Diz());',
    'abstract class BsI { protected readonly string nome; protected BsI(string n){nome=n;} public abstract int Cod(); public string Diz(){return nome+Cod();} } class FlI : BsI { public FlI(string n):base(n+"!"){} public override int Cod()=>nome.Length; }',
  ),
  one(
    'campo static compartilhado e instância',
    'new InJ(); new InJ(); Console.WriteLine(InJ.Total+":"+new InJ().Id);',
    'class InJ { public static int Total; public readonly int Id; public InJ(){Total++; Id=Total;} }',
  ),
  one(
    'interface herdada',
    'IbK b=new XK(); Console.WriteLine(b.A()+b.B()); IaK a=b; Console.WriteLine(a.A());',
    'interface IaK { int A(); } interface IbK : IaK { int B(); } class XK : IbK { public int A()=>1; public int B()=>2; }',
  ),
  one(
    'propriedade calculada e set com validação',
    'VdL v=new VdL(); v.Hp=150; Console.WriteLine(v.Hp); v.Hp-=200; Console.WriteLine(v.Hp+":"+v.Morto);',
    'class VdL { int hp; public int Hp { get => hp; set => hp = Math.Max(0, Math.Min(100, value)); } public bool Morto => hp==0; }',
  ),
  one(
    'incremento em propriedade e índice',
    'CoM c=new CoM(); Console.WriteLine(c.N++); Console.WriteLine(++c.N); c.N+=5; Console.WriteLine(c.N); int[] a={1}; Console.WriteLine(a[0]++ + a[0]); Dictionary<string,int> d=new Dictionary<string,int>(); d["k"]=1; d["k"]++; d["k"]+=2; Console.WriteLine(d["k"]);',
    'class CoM { public int N { get; set; } }',
  ),
  one(
    'lambda que captura this',
    'EvN e=new EvN(); e.Liga(); e.Roda(); e.Roda(); Console.WriteLine(e.N);',
    'class EvN { public int N; Action a; public void Liga(){ a=()=>N+=3; } public void Roda(){a();} }',
  ),
  one(
    'lista de ações',
    'List<Action> l=new List<Action>(); string s=""; foreach(string x in new[]{"a","b"}) l.Add(()=>{ s+=x; }); foreach(Action a in l) a(); Console.WriteLine(s);',
  ),
  one(
    'função de ordem superior',
    'Func<int,Func<int,int>> soma=a=>b=>a+b; Console.WriteLine(soma(2)(3)); Func<Func<int,int>,int> ap=f=>f(10); Console.WriteLine(ap(x=>x*x)); Console.WriteLine(ap(soma(1)));',
  ),
  one(
    'delegate como parâmetro genérico',
    'Console.WriteLine(FlO.Conta(new List<int>{1,2,3,4}, x=>x%2==0)); Console.WriteLine(FlO.Conta(new List<string>{"a","bb"}, s=>s.Length>1));',
    'static class FlO { public static int Conta<T>(IEnumerable<T> l, Predicate<T> p){ int n=0; foreach(T x in l) if(p(x)) n++; return n; } }',
  ),
  one(
    'função local com ref e captura',
    'int total=0; void Soma(ref int x,int n){ x+=n; total+=n; } int a=1; Soma(ref a,4); Soma(ref a,5); Console.WriteLine(a+":"+total);',
  ),
  one(
    'funções locais mutuamente recursivas',
    'bool Par(int n)=>n==0||Impar(n-1); bool Impar(int n)=>n!=0&&Par(n-1); Console.WriteLine(Par(10)); Console.WriteLine(Par(7));',
  ),
  one(
    'out em método de classe e estrutura',
    'if(!ReP.Acha(new int[]{4,7},7,out int i, out string m)) Console.WriteLine("erro"); Console.WriteLine(i+m);',
    'static class ReP { public static bool Acha(int[] a,int v,out int i,out string m){ for(i=0;i<a.Length;i++) if(a[i]==v){ m="achou"; return true; } m="não"; return false; } }',
  ),
  one(
    'classe genérica com duas restrições',
    'CfQ<PcQ> c=new CfQ<PcQ>(); c.Add(new PcQ{P=3}); c.Add(new PcQ{P=9}); Console.WriteLine(c.Maior().P);',
    'interface IPsQ { int P { get; } } class PcQ : IPsQ { public int P { get; set; } } class CfQ<T> where T : class, IPsQ { List<T> l=new List<T>(); public void Add(T x){l.Add(x);} public T Maior(){ T m=null; foreach(T x in l) if(m==null||x.P>m.P) m=x; return m; } }',
  ),
  one(
    'herança de classe genérica',
    'LsR l=new LsR(); l.Por("a"); l.Por("b"); Console.WriteLine(l.Tudo()); BxR<string> b=l; b.Por("c"); Console.WriteLine(l.N);',
    'class BxR<T> { protected List<T> i=new List<T>(); public virtual void Por(T x){i.Add(x);} public int N => i.Count; } class LsR : BxR<string> { public override void Por(string x){base.Por(x+"!");} public string Tudo(){return string.Join(",",i);} }',
  ),
  one(
    'Nullable genérico e struct default',
    'Console.WriteLine(OpS.Ou<int>(null,5)); Console.WriteLine(OpS.Ou<int>(2,5)); DateS d=default; Console.WriteLine(d.A==0&&d.S==null);',
    'static class OpS { public static T Ou<T>(T? x,T y) where T : struct { return x.HasValue?x.Value:y; } } struct DateS { public int A; public string S; }',
  ),
  one(
    'IComparer de struct e ordenação estável por chave',
    'List<PdT> l=new List<PdT>{new PdT(2,"b"),new PdT(1,"a"),new PdT(3,"c")}; l.Sort((x,y)=>y.P.CompareTo(x.P)); foreach(PdT p in l) Console.WriteLine(p.N);',
    'struct PdT { public int P; public string N; public PdT(int p,string n){P=p;N=n;} }',
  ),
  one(
    'comparador que lança',
    'List<int> l=new List<int>{2,1}; try { l.Sort((a,b)=>throw2U.F()); } catch(InvalidOperationException e){ Console.WriteLine(e.InnerException is ArgumentException); }',
    'static class throw2U { public static int F(){ throw new ArgumentException("x"); } }',
  ),
  one(
    'exceção atravessa métodos e finally',
    'try { ExV.A(); } catch(Exception e){ Console.WriteLine(e.Message); }',
    'static class ExV { public static void A(){ try { B(); } finally { Console.WriteLine("fA"); } } static void B(){ try { throw new Exception("B"); } catch(ArgumentException){ Console.WriteLine("não"); } finally { Console.WriteLine("fB"); } } }',
  ),
  one(
    'retorno em finally aninhado preserva valor',
    'int F(){ int x=1; try { return x; } finally { x=2; } } Console.WriteLine(F());',
  ),
  one(
    'exceção em construtor static de campo',
    'try { Console.WriteLine(1/ZrW.Z); } catch(DivideByZeroException){ Console.WriteLine("d"); }',
    'static class ZrW { public static int Z=0; }',
  ),
  one(
    'switch com enum, retorno e laço',
    'string N(DrX d){ switch(d){ case DrX.N: return "norte"; case DrX.S: return "sul"; default: return "?"; } } foreach(DrX d in new[]{DrX.N,DrX.L}) Console.WriteLine(N(d));',
    'enum DrX { N, S, L, O }',
  ),
  one(
    'enum como chave e comparação',
    'Dictionary<ElY,int> d=new Dictionary<ElY,int>{{ElY.Fogo,2}}; d[ElY.Gelo]=3; foreach(var k in d) Console.WriteLine(k.Key+"="+k.Value); object o=ElY.Gelo; Console.WriteLine(o.Equals(ElY.Gelo)); Console.WriteLine((ElY)o==ElY.Gelo); ElY e=ElY.Fogo; Console.WriteLine(e.ToString()+(int)e);',
    'enum ElY { Fogo, Gelo }',
  ),
  one(
    'conversões em chamadas',
    "long F(long x)=>x; double G(double x)=>x/2; Console.WriteLine(F(3)); Console.WriteLine(G(3)); Console.WriteLine(F('a')); byte b=7; Console.WriteLine(G(b)); float f=3; Console.WriteLine(f/2);",
  ),
  one(
    'ternário numérico',
    'int i=1; long l=2; Console.WriteLine(i>0?i:l); object o=i>0?(object)i:"s"; Console.WriteLine(o); int? n=i>5?1:null; Console.WriteLine(n==null);',
  ),
  one(
    'operadores lógicos sem curto',
    'int n=0; bool F(){n++; return true;} bool a=false&F(); bool b=true|F(); bool c=true^F(); Console.WriteLine(a+":"+b+":"+c+":"+n);',
  ),
  one(
    'laços aninhados com break e continue',
    'for(int i=0;i<3;i++){ for(int j=0;j<3;j++){ if(j==2) break; if(i==1) continue; Console.WriteLine(i*10+j); } }',
  ),
  one('for com várias variáveis', 'for(int i=0,j=5;i<j;i++,j--) Console.WriteLine(i+":"+j);'),
  one(
    'sombreamento de campo por parâmetro',
    'Console.WriteLine(new ShZ(5).V());',
    'class ShZ { int x=1; public ShZ(int x){this.x=x+this.x;} public int V(){ int y=x; { int z=y+1; y=z; } return y; } }',
  ),
  one(
    'texto imutável e índices',
    'string s="água"; string t=s; t+="!"; Console.WriteLine(s+t+s.Length+s[1]); Console.WriteLine("a\\tb\\\\c\\"d\\u0041"); Console.WriteLine(\'\\n\'==10);',
  ),
  one(
    'concatenação com tipos',
    'Console.WriteLine(1+2+"a"+1+2); Console.WriteLine(true+"|"+null+"|"+\'c\'); Console.WriteLine("v"+1.0+2.5f+3L); string n=null; Console.WriteLine((n+"x").Length);',
  ),
  one(
    'is com null e tipo valor anulável',
    'object o=null; Console.WriteLine(o is string); Console.WriteLine(o is null); int? n=3; Console.WriteLine(n is int v ? v+1 : 0); n=null; Console.WriteLine(n is int);',
  ),
  one(
    'igualdade de referência e string',
    'string a="ab", b="a"; b+="b"; Console.WriteLine(a==b); object x=a, y=b; Console.WriteLine(x.Equals(y)); RfA p=new RfA(), q=p; Console.WriteLine(p==q); Console.WriteLine(p==new RfA()); Console.WriteLine(p.Equals(q));',
    'class RfA {}',
  ),
  one(
    'matriz de struct e por ref',
    'ClB[,] g=new ClB[2,2]; g[1,0].V=4; g[1,0].Add(2); void Z(ref ClB c){c.V=0;} Console.WriteLine(g[1,0].V); Z(ref g[1,0]); Console.WriteLine(g[1,0].V);',
    'struct ClB { public int V; public void Add(int n){V+=n;} }',
  ),
  one(
    'ponto flutuante especial',
    'double z=0; Console.WriteLine(1/z); Console.WriteLine(z/z==z/z); Console.WriteLine((int)3.99); Console.WriteLine((int)-3.99); Console.WriteLine(0.1+0.2); Console.WriteLine(1e3); Console.WriteLine(Math.Sqrt(2)); Console.WriteLine(Math.Floor(-1.5)); Console.WriteLine(Math.Pow(2,10));',
  ),
  one(
    'inteiros no limite',
    'Console.WriteLine(int.MaxValue); Console.WriteLine(long.MinValue); int m=int.MinValue; Console.WriteLine(-m); try { Console.WriteLine(Math.Abs(m)); } catch(OverflowException){ Console.WriteLine("abs"); } int u=-1; try { Console.WriteLine(m/u); } catch(OverflowException){ Console.WriteLine("div"); }',
  ),
  one(
    'checked em expressão e bloco',
    'int a=int.MaxValue; try { Console.WriteLine(checked(a+1)); } catch(OverflowException){ Console.WriteLine("1"); } checked { try { a*=2; } catch(OverflowException){ Console.WriteLine("2"); } Console.WriteLine(unchecked(a+1)); }',
  ),
  one(
    'lista de listas',
    'List<List<int>> g=new List<List<int>>{new List<int>{1},new(){2,3}}; g[1].Add(4); int t=0; foreach(var l in g) foreach(var x in l) t+=x; Console.WriteLine(t+":"+g[1].Count);',
  ),
  one(
    'dicionário de listas',
    'var d=new Dictionary<string,List<int>>(); foreach(int n in new[]{1,2,3}){ string k=n%2==0?"par":"impar"; if(!d.TryGetValue(k,out var l)){ l=new List<int>(); d[k]=l; } l.Add(n); } Console.WriteLine(d["impar"].Count+":"+d["par"][0]);',
  ),
  one(
    'busca em largura',
    'int[,] m={{0,0,1},{1,0,0},{0,0,0}}; var q=new Queue<PsC>(); var v=new HashSet<PsC>(); q.Enqueue(new PsC(0,0,0)); while(q.Count>0){ PsC p=q.Dequeue(); if(p.L==2&&p.C==2){ Console.WriteLine(p.D); break; } int[] dl={0,1,0,-1}, dc={1,0,-1,0}; for(int k=0;k<4;k++){ int l=p.L+dl[k], c=p.C+dc[k]; if(l<0||c<0||l>2||c>2||m[l,c]==1) continue; if(v.Add(new PsC(l,c,0))) q.Enqueue(new PsC(l,c,p.D+1)); } }',
    'struct PsC { public int L,C,D; public PsC(int l,int c,int d){L=l;C=c;D=d;} }',
  ),
];

/** Programas que o compilador .NET recusa. A VM precisa recusar antes de qualquer ação. */
export const CSHARP_REJECTED: readonly { body: string; types?: string }[] = [
  { body: 'List<RjA> l=new List<RjA>(); l.Add(new RjA()); l[0].X=1;', types: 'struct RjA { public int X; }' },
  { body: 'RjB b=new RjB(); b.x=1;', types: 'class RjB { int x; }' },
  { body: 'RjC c=new RjC(); c.x=1;', types: 'class RjC { protected int x; }' },
  { body: 'RjD.M("a");', types: 'static class RjD { public static void M<T>(T x) where T : struct {} }' },
  {
    body: 'RjE.S(new object(),new object());',
    types: 'static class RjE { public static void S<T>(T a,T b) where T : IComparable<T> {} }',
  },
  { body: 'RjF<int> f=new RjF<string>();', types: 'class RjF<T> {}' },
  { body: 'void M(out int n){} M(out int x);' },
  { body: 'void M(ref int n){n=1;} int x=0; M(x);' },
  { body: 'void M(ref int n){n=1;} int x; M(ref x);' },
  { body: 'bool b=true; int x; if(b) x=1; Console.WriteLine(x);' },
  { body: 'int F(bool b){ if(b) return 1; } F(true);' },
  { body: 'foreach(int i in new int[]{1}) i=2;' },
  { body: 'new RjG();', types: 'abstract class RjG {}' },
  { body: 'RjI i=new RjI();', types: 'interface IRjI { int P { get; } } class RjI : IRjI {}' },
  { body: 'new RjJ();', types: 'class RjJb { public RjJb(int n){} } class RjJ : RjJb {}' },
  { body: 'new RjK().P=3;', types: 'class RjK { public int P { get; private set; } }' },
  { body: 'RjL a=new RjL(), b=a; Console.WriteLine(a==b);', types: 'struct RjL {}' },
  { body: 'Func<int> f=()=>"a";' },
  { body: 'Func<int,int> f=()=>1;' },
  { body: 'Action<int> f=(string s)=>{};' },
  { body: 'switch(1){ case 1: Console.WriteLine(1); }' },
  { body: 'switch(1){ case 1: break; case 1: break; }' },
  { body: 'try {} catch(Exception){} catch(ArgumentException){}' },
  { body: 'try { } finally { return; }' },
  { body: 'int n=1; byte b=n;' },
  { body: 'byte b=1; b=b+1;' },
  { body: 'string s="a"; s-="b";' },
  { body: 'object o=1; int n=o;' },
  { body: 'var v=null;' },
  { body: 'var f=x=>x;' },
  { body: 'break;' },
  { body: 'int[,] m={{1,2},{3}};' },
  { body: 'PriorityQueue<int,int> q=new PriorityQueue<int,int>(); foreach(int x in q){}' },
  { body: 'Dictionary<string,int> d=new Dictionary<string,int>(); foreach(int x in d){}' },
  { body: 'RjM m=RjM.A; int n=m;', types: 'enum RjM { A }' },
  {
    body: 'new RjN().F();',
    types: 'class RjNb { public int F(){return 1;} } class RjN : RjNb { public override int F(){return 2;} }',
  },
  { body: 'RjO.X=2;', types: 'static class RjO { public const int X=1; }' },
  { body: 'RjP p=new RjP(); p.N=2;', types: 'class RjP { public readonly int N=1; }' },
  { body: 'void M(ref int n){ Func<int> f=()=>n; } int x=1; M(ref x);' },
  { body: 'RjQ.G(1);', types: 'static class RjQ { public static T G<T>(T x){ return x+x; } }' },
  { body: 'int n=5; Console.WriteLine(n?.ToString());' },
  { body: 'if(new object() is string s){} Console.WriteLine(s);' },
  { body: 'int a=5; a??=3;' },
  { body: 'Action a=()=>1;' },
  { body: 'Func<int> f=()=>{};' },
  { body: 'int F(){ } F();' },
  { body: 'RkA a=new RkA(); a.M();', types: 'class RkA { private void M(){} }' },
  { body: 'RkB.N();', types: 'class RkB { public void N(){} }' },
  { body: 'new RkC().M();', types: 'class RkC { public static void M(){} }' },
  { body: 'new RkD(1);', types: 'class RkD {}' },
  { body: 'IRkE e=new RkE();', types: 'interface IRkE { void M(); } class RkE : IRkE { void M(){} }' },
  { body: 'string s="a"; s.X();' },
  { body: 'int n="a".Length; n.Foo=1;' },
  { body: 'RkF a=null;', types: 'struct RkF {}' },
  { body: 'RkG<string> a;', types: 'class RkG<T> where T : struct {}' },
  { body: 'T x;' },
  { body: 'object o=new object(); o.Foo();' },
  { body: 'List<int> l=new List<int>{"a"};' },
  { body: 'Dictionary<string,int> d=new Dictionary<string,int>{{1,1}};' },
  { body: 'int x=1; switch(x){ case 1: int y=1; case 2: break; }' },
  { body: 'throw new object();' },
  { body: 'throw;' },
  { body: 'try {} catch(string s){}' },
  { body: 'int x=1; x.ToString=null;' },
  { body: '1+1;' },
  { body: 'Func<int,int> f=x=>x; f("a");' },
  { body: 'Func<int,int> f=x=>x; f();' },
  { body: 'new RkH().P=1;', types: 'class RkH { public int P { get; } }' },
  {
    body: 'class2I.F(1,2);',
    types:
      'static class class2I { public static void F(int a,long b){} public static void F(long a,int b){} }',
  },
  { body: 'string s=null+1;' },
  { body: 'int i=(int)"a";' },
  { body: 'bool b=(bool)1;' },
  { body: 'RkJ a=RkJ.A|1;', types: 'enum RkJ { A }' },
  { body: 'RkK x=RkK.Z;', types: 'enum RkK { A }' },
  { body: 'for(int i=0;i<2;i++){} Console.WriteLine(i);' },
  { body: 'int i=0; { int i=1; }' },
  { body: 'Action a=()=>{ break; };' },
  { body: 'continue;' },
  { body: 'const int n=F(); int F()=>1;' },
  { body: 'new RkL().M();', types: 'class RkL { public int M(){ return "a"; } }' },
  { body: 'RkM.V=1;', types: 'class RkM { public int V; }' },
  { body: 'object o=1; o++;' },
  { body: 'int? a=1; int b=a+1;' },
  { body: 'float f=1.5;' },
  { body: 'int n=1L;' },
  { body: 'short s=1; s=s*2;' },
  { body: "string s='a';" },
  { body: 'new RkN();', types: 'class RkN : RkNb {} sealed class RkNb {}' },
  { body: 'new RkO();', types: 'class RkO { RkO(){} }' },
];

/** C# válido que o perfil não implementa. O .NET aceita. A VM recusa com `unsupported`, sem chamar de erro de sintaxe. */
export const CSHARP_OUTSIDE: readonly { id: string; body: string; types?: string }[] = [
  { id: 'decimal', body: 'decimal d=1.5m; Console.WriteLine(d);' },
  { id: 'tupla', body: 'var t=(1,2); Console.WriteLine(t.Item1);' },
  {
    id: 'switch como expressão',
    body: 'int n=1; string s=n switch { 1=>"a", _=>"b" }; Console.WriteLine(s);',
  },
  {
    id: 'throw como expressão',
    body: 'string s="a"; string t=s ?? throw new Exception(); Console.WriteLine(t);',
  },
  { id: 'expressão de coleção', body: 'int[] a=[1,2]; Console.WriteLine(a.Length);' },
  { id: 'texto literal', body: 'Console.WriteLine(@"c:\\x");' },
  { id: 'formato na interpolação', body: 'Console.WriteLine($"{1.5:F2}");' },
  { id: 'goto', body: 'goto fim; fim: Console.WriteLine(1);' },
  { id: 'lock', body: 'object o=new object(); lock(o){}' },
  { id: 'parâmetro opcional', body: 'int F(int a=1)=>a; Console.WriteLine(F());' },
  { id: 'argumento nomeado', body: 'int F(int a)=>a; Console.WriteLine(F(a:1));' },
  { id: 'função local genérica', body: 'T F<T>(T x)=>x; Console.WriteLine(F(1));' },
  { id: 'padrão relacional', body: 'int n=3; Console.WriteLine(n is > 2);' },
  {
    id: 'evento',
    body: 'Console.WriteLine(new FpA()!=null);',
    types: 'class FpA { public event Action E; public void D(){E?.Invoke();} }',
  },
  {
    id: 'indexador do usuário',
    body: 'Console.WriteLine(new FpB()[2]);',
    types: 'class FpB { public int this[int i]=>i; }',
  },
  {
    id: 'método de extensão',
    body: 'Console.WriteLine(1.Dois());',
    types: 'static class FpC { public static int Dois(this int n)=>n*2; }',
  },
  { id: 'record', body: 'Console.WriteLine(new FpD(1).N);', types: 'record FpD(int N);' },
  {
    id: 'tipo aninhado',
    body: 'Console.WriteLine(new FpE.In().N);',
    types: 'class FpE { public class In { public int N=1; } }',
  },
  {
    id: 'construtor primário',
    body: 'Console.WriteLine(new FpF(1).N);',
    types: 'class FpF(int n) { public int N=n; }',
  },
  {
    id: 'conversão do usuário',
    body: 'int n=new FpG(); Console.WriteLine(n);',
    types: 'class FpG { public static implicit operator int(FpG x)=>1; }',
  },
  {
    id: 'params',
    body: 'Console.WriteLine(FpH.S(1,2));',
    types: 'static class FpH { public static int S(params int[] x)=>x.Length; }',
  },
  {
    id: 'iterador',
    body: 'foreach(int x in FpI.S()) Console.WriteLine(x);',
    types: 'static class FpI { public static IEnumerable<int> S(){ yield return 1; } }',
  },
];
