/** Verificador estático do C++ do jogo: nomes, tipos, sobrecarga, templates, classes e conhecimento. */
import type { JavaHostSignature, ValidationContext } from '../runtime';
import { splitFormat, type Spec } from '../c/format';
import type {
  Block,
  ClassDecl,
  EnumDecl,
  Expr,
  FuncDecl,
  Init,
  NamePart,
  Param,
  Pos,
  Stmt,
  TArg,
  TemplateParam,
  TopLevel,
  TypeSyn,
  UsingDecl,
  VarDecl,
} from './ast';
import { apiEnums, apiTy, FALLBACK } from './headers';
import { syntaxError } from './lexer';
import { parseCpp } from './parser';
import {
  cstr,
  isArith,
  isCstr,
  isDerived,
  isInt,
  isIntegral,
  isLib,
  lib,
  needsDtor,
  newClass,
  nextId,
  OSTREAM,
  promote,
  ptr,
  range,
  ref,
  same,
  STRING,
  T,
  typeString,
  unqual,
  usual,
  VALUE,
  withConst,
  type ClassInfo,
  type CompiledInit,
  type EnumInfo,
  type FieldInfo,
  type FuncInfo,
  type IntName,
  type LambdaInfo,
  type Plan,
  type Ty,
  type Var,
} from './types';

export const PRELUDE = `namespace std {
class exception { public: exception() {} virtual ~exception() {} virtual const char* what() const { return "std::exception"; } };
class runtime_error : public exception { std::string m_; public: explicit runtime_error(const std::string& m) : m_(m) {} explicit runtime_error(const char* m) : m_(m) {} const char* what() const override { return m_.c_str(); } };
class logic_error : public exception { std::string m_; public: explicit logic_error(const std::string& m) : m_(m) {} explicit logic_error(const char* m) : m_(m) {} const char* what() const override { return m_.c_str(); } };
class out_of_range : public logic_error { public: explicit out_of_range(const std::string& m) : logic_error(m) {} explicit out_of_range(const char* m) : logic_error(m) {} };
class invalid_argument : public logic_error { public: explicit invalid_argument(const std::string& m) : logic_error(m) {} explicit invalid_argument(const char* m) : logic_error(m) {} };
class length_error : public logic_error { public: explicit length_error(const std::string& m) : logic_error(m) {} explicit length_error(const char* m) : logic_error(m) {} };
class overflow_error : public runtime_error { public: explicit overflow_error(const std::string& m) : runtime_error(m) {} explicit overflow_error(const char* m) : runtime_error(m) {} };
class range_error : public runtime_error { public: explicit range_error(const std::string& m) : runtime_error(m) {} explicit range_error(const char* m) : runtime_error(m) {} };
class bad_optional_access : public exception { public: bad_optional_access() {} const char* what() const override { return "bad optional access"; } };
class bad_cast : public exception { public: bad_cast() {} const char* what() const override { return "std::bad_cast"; } };
}
`;

export interface Model {
  source: string;
  main: FuncInfo;
  /** Globais (e estáticos de classe) na ordem de inicialização. */
  globals: VarDecl[];
  syntax: string[];
  functions: string[];
  enums: Map<string, EnumInfo>;
  std: Map<string, ClassInfo>;
  funcs: FuncInfo[];
}

type Sym =
  | { k: 'var'; v: Var }
  | { k: 'type'; t: Ty }
  | { k: 'fns'; fns: FuncInfo[]; tmpl: TDecl[] }
  | { k: 'tcls'; decl: ClassDecl; inst: Map<string, Ty>; ns: Ns }
  | { k: 'talias'; decl: UsingDecl; ns: Ns }
  | { k: 'ns'; ns: Ns }
  | { k: 'const'; value: number; t: Ty }
  | { k: 'host'; name: string }
  | { k: 'lib'; name: string };
interface TDecl {
  decl: FuncDecl;
  ns: Ns;
  cls: ClassInfo | null;
  inst: Map<string, FuncInfo>;
  prelude: boolean;
}
interface Ns {
  name: string;
  scope: Map<string, Sym>;
  parent: Ns | null;
  uses: Ns[];
}
interface LambdaCtx {
  info: LambdaInfo;
  depth: number;
  all: 'val' | 'ref' | null;
  explicit: Map<string, boolean>;
  self: boolean;
  outer: Ctx;
}
interface Ctx {
  ns: Ns;
  cls: ClassInfo | null;
  fn: FuncInfo | null;
  scopes: Map<string, Sym>[];
  loops: number;
  switches: number;
  lambda: LambdaCtx | null;
  /** Tipo de retorno deduzido (auto). */
  deduced: boolean;
  prelude: boolean;
}

function fail(at: { line: number; column: number }, message: string, kind = 'syntax'): never {
  return syntaxError(message, at.line, at.column, kind);
}

const LIB_FUNCS = new Set([
  'sort',
  'reverse',
  'find',
  'find_if',
  'count',
  'count_if',
  'min',
  'max',
  'swap',
  'min_element',
  'max_element',
  'fill',
  'accumulate',
  'any_of',
  'all_of',
  'none_of',
  'to_string',
  'stoi',
  'stol',
  'stod',
  'abs',
  'sqrt',
  'pow',
  'floor',
  'ceil',
  'round',
  'fabs',
  'make_pair',
  'printf',
  'strlen',
  'strcmp',
]);
const LIB_HEADER: Record<string, string> = {
  sort: 'algorithm',
  reverse: 'algorithm',
  find: 'algorithm',
  find_if: 'algorithm',
  count: 'algorithm',
  count_if: 'algorithm',
  min: 'algorithm',
  max: 'algorithm',
  swap: 'utility',
  min_element: 'algorithm',
  max_element: 'algorithm',
  fill: 'algorithm',
  accumulate: 'numeric',
  any_of: 'algorithm',
  all_of: 'algorithm',
  none_of: 'algorithm',
  to_string: 'string',
  stoi: 'string',
  stol: 'string',
  stod: 'string',
  abs: 'cmath',
  sqrt: 'cmath',
  pow: 'cmath',
  floor: 'cmath',
  ceil: 'cmath',
  round: 'cmath',
  fabs: 'cmath',
  make_pair: 'utility',
  printf: 'cstdio',
  strlen: 'cstring',
  strcmp: 'cstring',
  string: 'string',
  vector: 'vector',
  map: 'map',
  set: 'set',
  optional: 'optional',
  pair: 'utility',
  array: 'array',
  cout: 'iostream',
  endl: 'iostream',
  ostream: 'iostream',
  nullopt: 'optional',
};
const LIB_OUTSIDE: Record<string, string> = {
  rand: 'rand() é proibido: a aleatoriedade do jogo pertence ao motor determinístico.',
  srand: 'srand() é proibido: a aleatoriedade do jogo pertence ao motor determinístico.',
  cin: 'std::cin não existe: o programa não lê entrada.',
  cerr: 'std::cerr está fora do perfil; use std::cout.',
  scanf: 'scanf() não existe: o programa não lê entrada.',
  exit: 'exit() está fora do perfil: retorne de main.',
  abort: 'abort() está fora do perfil: use assert ou uma exceção.',
  malloc: 'malloc() está fora do perfil C++: use new/delete ou std::vector.',
  free: 'free() está fora do perfil C++: use delete.',
  move: 'std::move está fora do perfil: o C++ do jogo copia valores.',
  unique_ptr: 'std::unique_ptr está fora do perfil: escreva a classe RAII com new/delete.',
  shared_ptr: 'std::shared_ptr está fora do perfil: escreva a classe RAII com new/delete.',
  make_unique: 'std::make_unique está fora do perfil: escreva a classe RAII com new/delete.',
  make_shared: 'std::make_shared está fora do perfil: escreva a classe RAII com new/delete.',
  function: 'std::function está fora do perfil: use um template ou um ponteiro de função.',
  unordered_map: 'Use std::map: a ordem determinística das chaves faz parte do jogo.',
  unordered_set: 'Use std::set: a ordem determinística das chaves faz parte do jogo.',
  list: 'std::list está fora do perfil; use std::vector.',
  deque: 'std::deque está fora do perfil; use std::vector.',
  queue: 'std::queue está fora do perfil; use std::vector.',
  stack: 'std::stack está fora do perfil; use std::vector.',
  priority_queue: 'std::priority_queue está fora do perfil; use std::vector e std::sort.',
  variant: 'std::variant está fora do perfil; use Value ou uma hierarquia de classes.',
  any: 'std::any está fora do perfil; use Value.',
  tuple: 'std::tuple está fora do perfil; use std::pair ou uma struct.',
  string_view: 'std::string_view está fora do perfil; use const std::string&.',
  stringstream: 'std::stringstream está fora do perfil; use std::to_string e +.',
};
/** Tamanhos de sizeof no modelo LP64 do libstdc++. */
function sizeOf(t: Ty): number {
  switch (t.k) {
    case 'bool':
      return 1;
    case 'int':
      return range(t.n)[1] < 256
        ? 1
        : t.n === 'short' || t.n === 'ushort'
          ? 2
          : t.n === 'int' || t.n === 'uint'
            ? 4
            : 8;
    case 'float':
      return t.n === 'float' ? 4 : 8;
    case 'enum':
      return 4;
    case 'arr':
      return t.len * sizeOf(t.of);
    case 'class': {
      let size = t.cls.polymorphic ? 8 : 0,
        align = t.cls.polymorphic ? 8 : 1;
      for (const f of t.cls.fields) {
        const s = sizeOf(f.type),
          a = Math.min(8, Math.max(1, f.type.k === 'arr' ? sizeOf(f.type.of) : s > 8 ? 8 : s));
        size = Math.ceil(size / a) * a + s;
        align = Math.max(align, a);
      }
      return Math.max(1, Math.ceil(size / align) * align);
    }
    case 'lib':
      return (
        { string: 32, vector: 24, map: 48, set: 48, Value: 48, ostream: 272, iter: 8, nullopt: 1, endl: 8 }[
          t.name as string
        ] ??
        (t.name === 'optional'
          ? sizeOf(t.args[0]!) + 8
          : t.name === 'pair'
            ? sizeOf(t.args[0]!) + sizeOf(t.args[1]!)
            : t.name === 'array'
              ? (t.n ?? 0) * sizeOf(t.args[0]!)
              : 8)
      );
    default:
      return 8;
  }
}
export const sizeOfType = sizeOf;

/** Chave estável de tipo para instâncias de template. */
export const typeKey = (t: Ty): string => typeString(t);

export function checkCpp(source: string, context: ValidationContext): Model {
  const signatures: Record<string, readonly JavaHostSignature[]> = {
    ...FALLBACK,
    ...(context.javaSignatures ?? {}),
  };
  const namespaces: Record<string, readonly string[]> = { ...context.namespaces };
  for (const list of Object.values(signatures))
    for (const sig of list)
      for (const j of [...sig.params, sig.result])
        for (const part of j.replace(/Map<|>|\[\]|\s/g, '').split(',')) {
          if (/^[A-Z]/.test(part) && !/^(String|Object|Integer|Long|Double|Boolean)$/.test(part)) {
            const ns = part === 'DungeonObject' ? 'Object' : part;
            if (ns !== 'Direction' && !Object.hasOwn(namespaces, ns)) namespaces[ns] = [];
          }
        }
  const enums = apiEnums(namespaces);
  const unit = parseCpp(source, { types: [...[...enums.values()].map((e) => e.name), 'DungeonObject'] });
  const headers = unit.headers;
  const seenSyntax = new Set<string>(),
    usedOps = new Set<string>();
  const globals: VarDecl[] = [];
  const funcs: FuncInfo[] = [];
  const std = new Map<string, ClassInfo>();
  let cx: Ctx;

  /** Nós do cabeçalho `for (int i = a; i < b; i++)`: fazem parte do laço, como no C e no range() do Python. */
  const counting = new Set<Pos>();
  const counters = new Set<Var>();
  const enable = (at: Pos, what: string) => {
    if (cx.prelude || counting.has(at)) return;
    seenSyntax.add(what);
    if (!context.unlockedSyntax.includes(what))
      fail(at, `Conhecimento bloqueado para ${what} em C++.`, 'locked');
  };
  const permit = (at: Pos, name: string) => {
    usedOps.add(name);
    if (!context.unlockedFunctions.includes(name)) fail(at, `A operação ${name}() está bloqueada.`, 'locked');
  };
  const DUNGEON_HPP = new Set(['string', 'vector', 'map', 'optional', 'utility']);
  const needHeader = (at: Pos, name: string) => {
    const h = LIB_HEADER[name];
    const ok =
      headers.has(h ?? '') ||
      // dungeon.hpp (implícito) inclui o que a API usa nas assinaturas.
      DUNGEON_HPP.has(h ?? '') ||
      (h === 'utility' && ['map', 'algorithm', 'vector', 'set'].some((x) => headers.has(x))) ||
      (h === 'string' && headers.has('iostream')) ||
      (name === 'abs' && headers.has('cstdlib')) ||
      (h === 'cmath' && headers.has('cstdlib') && name === 'abs');
    if (h && !cx.prelude && !ok) fail(at, `${name} requer #include <${h}>.`);
  };

  // ---------- namespaces ----------
  const mkNs = (name: string, parent: Ns | null): Ns => ({ name, scope: new Map(), parent, uses: [] });
  const globalNs = mkNs('', null);
  const stdNs = mkNs('std', globalNs);
  globalNs.scope.set('std', { k: 'ns', ns: stdNs });
  const libType = (name: string): Ty | null => {
    switch (name) {
      case 'string':
        return STRING;
      case 'ostream':
        return OSTREAM;
      case 'size_t':
        return T.ulong;
      case 'nullopt_t':
        return lib('nullopt');
    }
    return null;
  };
  for (const n of ['string', 'ostream', 'size_t']) stdNs.scope.set(n, { k: 'type', t: libType(n)! });
  for (const n of ['cout', 'endl', 'nullopt']) stdNs.scope.set(n, { k: 'lib', name: n });
  for (const n of LIB_FUNCS) stdNs.scope.set(n, { k: 'lib', name: n });
  for (const n of [
    'printf',
    'strlen',
    'strcmp',
    'sqrt',
    'pow',
    'floor',
    'ceil',
    'round',
    'fabs',
    'abs',
    'assert',
  ])
    globalNs.scope.set(n, { k: 'lib', name: n });
  const INTS: Record<string, IntName> = {
    int8_t: 'schar',
    int16_t: 'short',
    int32_t: 'int',
    int64_t: 'long',
    uint8_t: 'uchar',
    uint16_t: 'ushort',
    uint32_t: 'uint',
    uint64_t: 'ulong',
  };
  globalNs.scope.set('size_t', { k: 'type', t: T.ulong });
  for (const [n, i] of Object.entries(INTS)) {
    globalNs.scope.set(n, { k: 'type', t: { k: 'int', n: i } });
    stdNs.scope.set(n, { k: 'type', t: { k: 'int', n: i } });
  }
  globalNs.scope.set('Value', { k: 'type', t: VALUE });
  for (const [ns, e] of enums) {
    globalNs.scope.set(e.name, { k: 'type', t: { k: 'enum', e } });
    if (ns === 'Direction')
      e.names.forEach((m, i) => {
        globalNs.scope.set(m, { k: 'const', value: i, t: { k: 'enum', e } });
      });
  }
  const hostNames = new Set(
    [...context.knownFunctions, ...Object.keys(FALLBACK)].filter((n) => signatures[n]),
  );
  for (const name of hostNames) globalNs.scope.set(name, { k: 'host', name });

  // ---------- escopos ----------
  const freshCtx = (
    ns: Ns,
    cls: ClassInfo | null,
    fn: FuncInfo | null,
    scopes: Map<string, Sym>[],
    prelude: boolean,
  ): Ctx => ({
    ns,
    cls,
    fn,
    scopes,
    loops: 0,
    switches: 0,
    lambda: null,
    deduced: false,
    prelude,
  });
  cx = freshCtx(globalNs, null, null, [], false);
  const within = <R>(next: Ctx, fn: () => R): R => {
    const saved = cx;
    cx = next;
    try {
      return fn();
    } finally {
      cx = saved;
    }
  };
  const push = () => cx.scopes.push(new Map());
  const pop = () => cx.scopes.pop();
  let varIds = 0;
  const newVar = (name: string, type: Ty, at: Pos, global = false): Var => ({
    name,
    type,
    id: ++varIds,
    global,
    pos: at,
  });
  const declare = (name: string, sym: Sym, at: Pos) => {
    const scope = cx.scopes.at(-1) ?? cx.ns.scope;
    const prior = scope.get(name);
    if (prior && !(prior.k === 'fns' && sym.k === 'fns')) {
      if (prior.k === 'host' || prior.k === 'lib')
        fail(at, `${name} já é um nome da API do jogo ou da biblioteca; escolha outro nome.`);
      fail(at, `${name} redeclarado neste escopo.`);
    }
    if (!cx.scopes.length && cx.ns === globalNs) {
      const api = globalNs.scope.get(name);
      if (api?.k === 'host') fail(at, `${name} já é um nome da API do jogo; escolha outro nome.`);
    }
    scope.set(name, sym);
  };

  /** Membro de classe (campo, métodos, estático ou tipo) com ocultação por classe derivada. */
  function classMember(
    c: ClassInfo,
    name: string,
  ): { f?: FieldInfo; fns?: FuncInfo[]; v?: Var; t?: Ty; owner: ClassInfo } | null {
    for (let k: ClassInfo | null = c; k; k = k.base) {
      const f = k.fields.find((x) => x.name === name && x.owner === k);
      if (f) return { f, owner: k };
      const fns = k.methods.get(name);
      if (fns?.length) return { fns, owner: k };
      const v = k.statics.get(name);
      if (v) return { v, owner: k };
      const t = k.types.get(name);
      if (t) return { t, owner: k };
    }
    return null;
  }
  const nsLookup = (ns: Ns, name: string, seen = new Set<Ns>()): Sym | undefined => {
    if (seen.has(ns)) return undefined;
    seen.add(ns);
    const s = ns.scope.get(name);
    if (s) return s;
    for (const u of ns.uses) {
      const r = u.scope.get(name);
      if (r) return r;
    }
    return undefined;
  };
  type Found = Sym | { k: 'member'; m: NonNullable<ReturnType<typeof classMember>>; cls: ClassInfo };
  function lookup(name: string, at: Pos): Found | undefined {
    for (let i = cx.scopes.length - 1; i >= 0; i--) {
      const s = cx.scopes[i]!.get(name);
      if (s) {
        if (s.k === 'var' && cx.lambda && i < cx.lambda.depth && !s.v.global)
          return { k: 'var', v: capture(s.v, at) };
        return s;
      }
    }
    if (cx.lambda) {
      const r = within(cx.lambda.outer, () => lookup(name, at));
      if (r && r.k === 'member' && r.m.f && !cx.lambda.self)
        fail(at, `Capture this para usar o campo ${name} na lambda.`);
      if (r && r.k === 'var' && !r.v.global) return { k: 'var', v: capture(r.v, at) };
      return r;
    }
    for (let c = cx.cls; c; c = null) {
      const m = classMember(c, name);
      if (m) return { k: 'member', m, cls: c };
    }
    for (let ns: Ns | null = cx.ns; ns; ns = ns.parent) {
      const s = nsLookup(ns, name);
      if (s) return s;
    }
    return undefined;
  }
  /** Variável externa usada numa lambda: precisa estar capturada. */
  function capture(v: Var, at: Pos): Var {
    const l = cx.lambda!;
    const known = l.info.captures.find((c) => c.v === v);
    if (known) return known.inner;
    const byRef = l.explicit.has(v.name)
      ? l.explicit.get(v.name)!
      : l.all === 'ref'
        ? true
        : l.all === 'val'
          ? false
          : null;
    if (byRef === null)
      return fail(at, `A lambda usa ${v.name} sem capturá-la; escreva [${v.name}] ou [&${v.name}].`);
    const base = v.type.k === 'ref' ? v.type.to : v.type;
    const inner = newVar(v.name, byRef ? ref(base) : withConst(base), at);
    l.info.captures.push({ v, byRef, inner });
    return inner;
  }

  // ---------- tipos ----------
  function primType(words: string[], at: Pos): Ty {
    const w = [...words].sort().join(' ');
    const map: Record<string, Ty> = {
      void: T.void,
      bool: T.bool,
      char: T.char,
      'char signed': { k: 'int', n: 'schar' },
      'char unsigned': T.uchar,
      short: T.short,
      'int short': T.short,
      'short unsigned': { k: 'int', n: 'ushort' },
      'int short unsigned': { k: 'int', n: 'ushort' },
      int: T.int,
      signed: T.int,
      'int signed': T.int,
      unsigned: T.uint,
      'int unsigned': T.uint,
      long: T.long,
      'int long': T.long,
      'long unsigned': T.ulong,
      'int long unsigned': T.ulong,
      'long long': T.llong,
      'int long long': T.llong,
      'long long unsigned': { k: 'int', n: 'ullong' },
      'int long long unsigned': { k: 'int', n: 'ullong' },
      float: T.float,
      double: T.double,
      'long signed': T.long,
      'double long': T.double,
    };
    if (w === 'double long') fail(at, 'long double está fora do perfil C++ do jogo.', 'unsupported');
    const t = map[w];
    if (!t) return fail(at, `Combinação de tipo inválida: ${words.join(' ')}.`);
    return t;
  }
  function resolveType(syn: TypeSyn, allowAuto = false): Ty {
    if (syn.t) return syn.t;
    let t: Ty;
    if (syn.base.k === 'prim') t = primType(syn.base.words, syn);
    else if (syn.base.k === 'auto') {
      if (!allowAuto) fail(syn, 'auto não pode ser usado aqui.');
      t = { k: 'void', auto: true } as unknown as Ty;
    } else t = namedType(syn.base.path, syn, syn.base.global ?? false);
    if (syn.isConst) t = withConst(t);
    for (const op of syn.ops) {
      if (op.k === 'ptr') {
        if (t.k === 'ref') fail(syn, 'Ponteiro para referência não existe.');
        if (t.k === 'int' && t.n === 'char' && !t.c)
          fail(syn, 'char* sem const está fora do perfil: use std::string ou const char*.', 'unsupported');
        t = ptr(t);
        if (op.isConst) t = withConst(t);
      } else {
        if (t.k === 'ref') fail(syn, 'Referência para referência não existe.');
        if (t.k === 'void' && !isAuto(t)) fail(syn, 'Referência para void não existe.');
        t = ref(t);
      }
    }
    return t;
  }
  const isAuto = (t: Ty) => t.k === 'void' && (t as { auto?: boolean }).auto === true;
  const autoOf = (t: Ty): boolean => isAuto(t) || ((t.k === 'ref' || t.k === 'ptr') && autoOf(t.to));
  function targTypes(args: TArg[]): (Ty | number)[] {
    return args.map((a) =>
      a.tag === 'type' ? resolveType(a) : constValue(a, 'O argumento de template precisa ser constante.'),
    );
  }
  function namedType(path: NamePart[], at: Pos, global: boolean): Ty {
    const tail = path.at(-1)!.name;
    if (path.length >= 2 && (tail === 'iterator' || tail === 'const_iterator')) {
      const owner = unqual(namedType(path.slice(0, -1), at, global));
      if (!isLib(owner) || !['vector', 'string', 'array', 'map', 'set'].includes(owner.name))
        fail(at, `${typeString(owner)} não tem ${tail}.`);
      return lib('iter', [tail === 'const_iterator' ? withConst(owner) : owner]);
    }
    const sym = qualified(path, at, global);
    if (sym && 'k' in sym) {
      if (sym.k === 'type') {
        if (path.at(-1)!.args) fail(at, `${path.at(-1)!.name} não é um template.`);
        return sym.t;
      }
      if (sym.k === 'tcls') {
        const last = path.at(-1)!;
        if (!last.args) {
          // nome injetado da classe dentro do próprio template
          for (let c = cx.cls; c; c = c.base) if (c.tmpl?.decl === sym.decl) return { k: 'class', cls: c };
          fail(at, `${last.name} é um template: informe os argumentos (${last.name}<...>).`);
        }
        return instClass(sym, targTypes(last.args!), at);
      }
      if (sym.k === 'talias') {
        const last = path.at(-1)!;
        const d = sym.decl;
        if (!last.args) return fail(at, `${last.name} é um template.`);
        const args = targTypes(last.args);
        const scope = new Map<string, Sym>();
        d.template!.forEach((p, i) => bindTParam(scope, p, args[i], at));
        return within(freshCtx(sym.ns, null, null, [scope], cx.prelude), () =>
          resolveType(structuredClone(d.type!)),
        );
      }
    }
    // biblioteca
    const name = path.at(-1)!.name;
    const isStd = path.length === 2 && path[0]!.name === 'std';
    const usingStd =
      path.length === 1 &&
      (cx.ns.uses.includes(stdNs) || globalNs.uses.includes(stdNs) || stdUsing.has(name));
    if (isStd || usingStd || cx.prelude) {
      if (LIB_OUTSIDE[name]) fail(at, LIB_OUTSIDE[name]!, 'unsupported');
      const args = path.at(-1)!.args;
      const fixed = libType(name);
      if (fixed) {
        needHeader(at, name);
        return fixed;
      }
      if (['vector', 'map', 'set', 'optional', 'pair', 'array'].includes(name)) {
        needHeader(at, name);
        if (!args) return fail(at, `std::${name} precisa dos argumentos de template.`);
        const ts = targTypes(args);
        const want = { vector: 1, set: 1, optional: 1, map: 2, pair: 2, array: 2 }[name]!;
        if (ts.length !== want) fail(at, `std::${name} recebe ${want} argumento(s) de template.`);
        if (name === 'array') {
          if (typeof ts[0] === 'number' || typeof ts[1] !== 'number') fail(at, 'Use std::array<Tipo, N>.');
          if ((ts[1] as number) < 0 || (ts[1] as number) > 1000)
            fail(at, 'Tamanho de std::array fora do limite de 1000.', 'limit');
          return lib('array', [ts[0] as Ty], ts[1] as number);
        }
        if (ts.some((x) => typeof x === 'number')) fail(at, `std::${name} recebe tipos.`);
        for (const x of ts as Ty[]) {
          if (x.k === 'ref') fail(at, `std::${name} não guarda referências.`);
          if (x.k === 'void') fail(at, `std::${name}<void> não existe.`);
        }
        if ((name === 'map' || name === 'set') && !orderable(ts[0] as Ty))
          fail(at, `A chave de std::${name} precisa de operator<: ${typeString(ts[0] as Ty)}.`);
        return lib(name as 'vector', ts as Ty[]);
      }
    }
    return fail(at, `Tipo desconhecido ${path.map((p) => p.name).join('::')}.`);
  }
  const stdUsing = new Set<string>();
  const orderable = (t: Ty): boolean =>
    isArith(t) ||
    t.k === 'enum' ||
    isLib(t, 'string') ||
    ((isLib(t, 'pair') || isLib(t, 'vector') || isLib(t, 'array') || isLib(t, 'optional')) &&
      t.args.every(orderable)) ||
    (t.k === 'class' && !!opLookup('<', t, t));

  /** Resolve um nome qualificado (a::b::c) sem avaliar. */
  function qualified(path: NamePart[], at: Pos, global: boolean): Found | undefined {
    if (path.length === 1 && !global) return lookup(path[0]!.name, at);
    let cur: Found | undefined = global ? { k: 'ns', ns: globalNs } : lookup(path[0]!.name, at);
    if (!global && !cur && path[0]!.name === 'std') cur = { k: 'ns', ns: stdNs };
    for (let i = global ? 0 : 1; i < path.length; i++) {
      const part = path[i]!;
      if (!cur) return undefined;
      if (cur.k === 'ns') {
        const ns: Ns = cur.ns;
        cur = ns.scope.get(part.name);
        if (!cur && ns === stdNs) return undefined;
        if (!cur) fail(at, `${part.name} não existe em ${ns.name || 'escopo global'}.`);
        continue;
      }
      let t: Ty | null = null;
      if (cur.k === 'type') t = cur.t;
      else if (cur.k === 'tcls')
        t = path[i - 1]!.args ? instClass(cur, targTypes(path[i - 1]!.args!), at) : null;
      if (t?.k === 'enum') {
        const idx = t.e.names.indexOf(part.name);
        if (idx < 0) fail(at, `${part.name} não pertence a ${t.e.name}.`);
        if (t.e.api === 'Direction' && !context.constants.includes(part.name))
          fail(at, `${part.name} está bloqueado.`, 'locked');
        cur = { k: 'const', value: t.e.values[idx]!, t };
        continue;
      }
      if (t?.k === 'class') {
        const m = classMember(t.cls, part.name)!;
        if (!m) fail(at, `${part.name} não é membro de ${t.cls.name}.`);
        if (m.t) cur = { k: 'type', t: m.t };
        else cur = { k: 'member', m, cls: t.cls };
        continue;
      }
      if (t && isLib(t) && part.name === 'npos' && isLib(t, 'string')) {
        cur = { k: 'const', value: Number.MAX_SAFE_INTEGER, t: T.ulong };
        continue;
      }
      if (t && isLib(t) && part.name === 'iterator') {
        cur = { k: 'type', t: lib('iter', [unqual(t)]) };
        continue;
      }
      fail(at, `${path[i - 1]!.name} não tem membros acessíveis com ::.`);
    }
    return cur;
  }
  function bindTParam(scope: Map<string, Sym>, p: TemplateParam, arg: Ty | number | undefined, at: Pos) {
    if (arg === undefined) fail(at, `Argumento ${p.name} do template não deduzido.`);
    if (p.k === 'type') {
      if (typeof arg === 'number') fail(at, `${p.name} espera um tipo.`);
      scope.set(p.name, { k: 'type', t: arg as Ty });
    } else {
      if (typeof arg !== 'number') fail(at, `${p.name} espera uma constante.`);
      scope.set(p.name, { k: 'const', value: arg as number, t: resolveType(p.type!) });
    }
  }

  // ---------- constantes ----------
  function constValue(e: Expr, message: string): number {
    const v = tryConst(e);
    if (v === undefined) return fail(e, message);
    return v;
  }
  function tryConst(e: Expr): number | undefined {
    if (!e.t) expr(e);
    switch (e.tag) {
      case 'int':
        return Number(intLiteral(e.raw, e).value);
      case 'char':
        return e.value > 127 ? e.value - 256 : e.value;
      case 'bool':
        return e.value ? 1 : 0;
      case 'paren':
        return tryConst(e.x);
      case 'conv':
        return isIntegral(e.to) || e.to.k === 'enum' ? tryConst(e.x) : undefined;
      case 'name':
        if (e.r?.k === 'const') return e.r.value;
        if (e.r?.k === 'var' && (e.r.v as Var & { cv?: number }).cv !== undefined)
          return (e.r.v as Var & { cv?: number }).cv;
        return undefined;
      case 'sizeof':
        return Number((e as { value?: number }).value);
      case 'unary': {
        const x = tryConst(e.x);
        if (x === undefined) return undefined;
        return e.op === '-'
          ? -x
          : e.op === '+'
            ? x
            : e.op === '!'
              ? x
                ? 0
                : 1
              : e.op === '~'
                ? ~x
                : undefined;
      }
      case 'binary': {
        const a = tryConst(e.l),
          b = tryConst(e.r2);
        if (a === undefined || b === undefined || e.r) return undefined;
        switch (e.op) {
          case '+':
            return a + b;
          case '-':
            return a - b;
          case '*':
            return a * b;
          case '/':
            return b ? Math.trunc(a / b) : undefined;
          case '%':
            return b ? a % b : undefined;
          case '<<':
            return a * 2 ** b;
          case '>>':
            return Math.floor(a / 2 ** b);
          case '&':
            return a & b;
          case '|':
            return a | b;
          case '^':
            return a ^ b;
          case '<':
            return +(a < b);
          case '>':
            return +(a > b);
          case '<=':
            return +(a <= b);
          case '>=':
            return +(a >= b);
          case '==':
            return +(a === b);
          case '!=':
            return +(a !== b);
        }
        return undefined;
      }
      case 'cond': {
        const c = tryConst(e.c);
        return c === undefined ? undefined : c ? tryConst(e.a) : tryConst(e.b);
      }
    }
    return undefined;
  }
  function intLiteral(raw: string, at: Pos): { value: bigint; t: Ty } {
    const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|0[0-7]*|[1-9][0-9]*)([uUlL]*)$/.exec(raw);
    if (!m) return fail(at, `Literal inteiro inválido ${raw}.`);
    const digits = m[1]!;
    const value = /^0[0-7]+$/.test(digits) ? BigInt('0o' + digits.slice(1)) : BigInt(digits);
    const suf = m[2]!.toLowerCase();
    const u = suf.includes('u'),
      l = suf.includes('l');
    if (value > BigInt(Number.MAX_SAFE_INTEGER))
      fail(
        at,
        `Literal ${raw} passa de 2^53-1: o C++ do jogo guarda inteiros de 64 bits com exatidão até esse limite.`,
        'limit',
      );
    const t: Ty = l
      ? u
        ? T.ulong
        : T.long
      : u
        ? value <= 0xffffffffn
          ? T.uint
          : T.ulong
        : value <= 0x7fffffffn
          ? T.int
          : T.long;
    return { value, t };
  }

  // ---------- classes ----------
  function instClass(sym: Extract<Sym, { k: 'tcls' }>, args: (Ty | number)[], at: Pos): Ty {
    const d = sym.decl;
    const params = d.template!;
    while (args.length < params.length && params[args.length]!.def) {
      const def = params[args.length]!.def!;
      args.push(def.tag === 'type' ? resolveType(def) : constValue(def, 'Padrão de template não constante.'));
    }
    if (args.length !== params.length)
      fail(at, `${d.name} espera ${params.length} argumento(s) de template.`);
    const key = args.map((a) => (typeof a === 'number' ? String(a) : typeKey(a))).join(',');
    const known = sym.inst.get(key);
    if (known) return known;
    const name = `${d.name}<${args.map((a) => (typeof a === 'number' ? String(a) : typeString(a))).join(', ')}>`;
    const clone = structuredClone(d);
    const info = newClass(name, clone.kind, clone);
    info.tmpl = { decl: d, args: args.filter((a): a is Ty => typeof a !== 'number') };
    const t: Ty = { k: 'class', cls: info };
    sym.inst.set(key, t);
    const scope = new Map<string, Sym>();
    params.forEach((p, i) => bindTParam(scope, p, args[i], at));
    within(freshCtx(sym.ns, null, null, [scope], cx.prelude), () => defineClass(clone, info));
    return t;
  }
  function declareClass(d: ClassDecl, local = false): void {
    if (d.template) {
      const prior = cx.ns.scope.get(d.name);
      if (prior?.k === 'tcls' && !prior.decl.members && d.members) prior.decl = d;
      else declare(d.name, { k: 'tcls', decl: d, inst: new Map(), ns: cx.ns }, d);
      return;
    }
    const scope = cx.scopes.at(-1) ?? cx.ns.scope;
    const prior = scope.get(d.name);
    let info: ClassInfo;
    if (prior?.k === 'type' && prior.t.k === 'class' && !prior.t.cls.complete) info = prior.t.cls;
    else {
      info = newClass(d.name, d.kind, d);
      if (cx.prelude) info.prelude = true;
      declare(d.name, { k: 'type', t: { k: 'class', cls: info } }, d);
      if (cx.prelude && cx.ns === stdNs) std.set(d.name, info);
    }
    if (!d.members) return;
    if (info.complete) fail(d, `Classe ${d.name} redefinida.`);
    info.decl = d;
    info.kind = d.kind;
    if (!local) enable(d, 'tuple');
    defineClass(d, info);
  }
  /** Processa uma classe completa no contexto atual (namespace ou instância de template). */
  function defineClass(d: ClassDecl, info: ClassInfo) {
    const outer = cx;
    const classCtx = freshCtx(cx.ns, info, null, cx.scopes.slice(), cx.prelude);
    if (d.bases.length > 1)
      fail(d.bases[1]!, 'Herança múltipla está fora do perfil C++ do jogo.', 'unsupported');
    for (const b of d.bases) {
      if (b.virtual) fail(b, 'Herança virtual está fora do perfil C++ do jogo.', 'unsupported');
      if (b.access !== 'public') fail(b, 'Só herança public faz parte do perfil C++ do jogo.', 'unsupported');
      const bt = within(classCtx, () => resolveType(b.type));
      if (bt.k !== 'class') fail(b, `A base ${typeString(bt)} não é uma classe.`);
      const base = (bt as Extract<Ty, { k: 'class' }>).cls;
      if (!base.complete) fail(b, `A base ${base.name} ainda está incompleta.`);
      if (base.final) fail(b, `${base.name} é final e não pode ser herdada.`);
      info.base = base;
      info.fields.push(...base.fields);
      info.aggregate = false;
      if (!cx.prelude) enable(b, 'def');
    }
    info.final = d.final;
    const pending: { f: FuncInfo; decl: FuncDecl }[] = [];
    within(classCtx, () => {
      for (const m of d.members!) {
        const decl = m.decl;
        if (decl.tag === 'class') {
          const nested = newClass(`${info.name}::${decl.name}`, decl.kind, decl);
          info.types.set(decl.name, { k: 'class', cls: nested });
          if (decl.template) fail(decl, 'Templates aninhados estão fora do perfil.', 'unsupported');
          if (decl.members)
            within(freshCtx(cx.ns, null, null, cx.scopes.slice(), cx.prelude), () => {
              cx.scopes.push(new Map([...info.types].map(([n, t]) => [n, { k: 'type' as const, t }])));
              defineClass(decl, nested);
            });
        } else if (decl.tag === 'enum') {
          const e = enumInfo(decl);
          if (e.name) info.types.set(decl.name!, { k: 'enum', e });
          if (!decl.scoped)
            e.names.forEach((n, i) => info.statics.set(n, constVar(n, e.values[i]!, { k: 'enum', e }, decl)));
        } else if (decl.tag === 'using') {
          if (decl.k !== 'alias')
            fail(decl, 'Só using Nome = Tipo; é aceito dentro de classes.', 'unsupported');
          info.types.set(decl.alias!, resolveType(decl.type!));
        } else if (decl.tag === 'var') {
          if (decl.binding) fail(decl, 'Vínculo estruturado não pode ser membro.');
          if (m.access !== 'public') info.aggregate = false;
          let t = resolveType(decl.type, decl.isStatic);
          t = arrayOf(t, decl.dims, decl);
          if (decl.isStatic) {
            if (autoOf(t)) t = deduceAuto(t, decl.init, decl);
            const v = newVar(decl.name, t, decl, true);
            info.statics.set(decl.name, v);
            decl.v = v;
            staticMembers.push({ decl, v, info });
            continue;
          }
          if (autoOf(t)) fail(decl, 'Campos não podem ser auto.');
          if (t.k === 'ref')
            fail(decl, 'Campos referência estão fora do perfil; use um ponteiro.', 'unsupported');
          if (t.k === 'class' && !t.cls.complete)
            fail(decl, `Campo de tipo incompleto ${t.cls.name}; use um ponteiro.`);
          if (t.k === 'class' && t.cls === info)
            fail(decl, 'Uma classe não pode conter a si mesma; use um ponteiro.');
          if (info.fields.some((f) => f.name === decl.name && f.owner === info))
            fail(decl, `Campo ${decl.name} repetido.`);
          info.fields.push({
            name: decl.name,
            type: t,
            index: info.fields.length,
            access: m.access,
            owner: info,
            init: decl.init,
            pos: decl,
          });
        } else {
          if (decl.template) {
            if (decl.virtual) fail(decl, 'Métodos template não podem ser virtuais.');
            const list = templates.get(info) ?? [];
            list.push({ decl, ns: cx.ns, cls: info, inst: new Map(), prelude: cx.prelude });
            templates.set(info, list);
            const fns = info.methods.get(decl.name) ?? [];
            info.methods.set(decl.name, fns);
            continue;
          }
          const f = declareFunc(decl, info, m.access);
          if (decl.body) pending.push({ f, decl });
          else if (!decl.pure && !decl.isDefault && !decl.isDelete) outOfClass.add(f);
        }
      }
    });
    // virtuais
    const vt = new Map(info.base?.vtable ?? []);
    info.polymorphic = !!info.base?.polymorphic;
    const all = [...info.methods.values()].flat();
    if (info.dtor) all.push(info.dtor);
    for (const f of all) {
      const inherited = vt.get(f.sig);
      if (inherited) {
        if ((inherited.decl as FuncDecl | null)?.final)
          fail(f.decl!, `${f.name} é final em ${inherited.owner!.name}.`);
        if (
          !same(inherited.ret, f.ret) &&
          !(inherited.ret.k === 'ptr' && f.ret.k === 'ptr') &&
          !(inherited.ret.k === 'ref' && f.ret.k === 'ref')
        )
          fail(f.decl!, `O tipo de retorno de ${f.name} difere do método virtual da base.`);
        f.virtual = true;
      } else if (f.decl?.override)
        fail(f.decl, `${f.name} marcado override, mas nenhuma base tem um método virtual igual.`);
      if (f.virtual) {
        vt.set(f.sig, f);
        info.polymorphic = true;
        if (!cx.prelude) enable(f.decl ?? d, 'def');
      }
    }
    if (info.base?.dtor?.virtual && !info.dtor) info.polymorphic = true;
    info.vtable = vt;
    info.abstract = [...vt.values()].some((f) => f.pure);
    if (info.polymorphic || info.ctors.some((c) => !c.isDefault)) info.aggregate = false;
    info.needsDtor =
      (!!info.dtor && !info.dtor.isDefault) ||
      !!info.base?.needsDtor ||
      info.fields.some((f) => needsDtor(f.type));
    if (info.dtor?.virtual || info.base?.dtor?.virtual) info.needsDtor = info.needsDtor || info.polymorphic;
    for (const c of info.ctors) {
      const p = c.params[0]?.type;
      if (c.params.length === 1 && p?.k === 'ref' && p.to.k === 'class' && p.to.cls === info) {
        if (c.isDelete) info.noCopy = true;
        else if (!c.isDefault) info.copyCtor = c;
      }
    }
    for (const f of info.methods.get('operator=') ?? []) {
      const p = f.params[0]?.type;
      if (
        f.params.length === 1 &&
        ((p?.k === 'ref' && p.to.k === 'class' && p.to.cls === info) || (p?.k === 'class' && p.cls === info))
      ) {
        if (f.isDelete) info.noCopy = true;
        else if (!f.isDefault) info.copyAssign = f;
      }
    }
    if (info.base?.noCopy || info.fields.some((f) => f.type.k === 'class' && f.type.cls.noCopy))
      info.noCopy = true;
    info.complete = true;
    // corpos
    within(classCtx, () => {
      for (const f of info.fields)
        if (f.owner === info) {
          if (f.init) {
            // Inicializador padrão de membro enxerga this, como dentro de um construtor.
            const prev = cx.fn;
            cx.fn = {
              owner: info,
              isStatic: false,
              isConst: false,
              name: info.name,
              params: [],
            } as unknown as FuncInfo;
            try {
              f.plan = initPlan(f.type, f.init, f.pos);
            } finally {
              cx.fn = prev;
            }
          } else if (unqual(f.type).k !== 'class' && f.type.c && !isLib(unqual(f.type)))
            f.plan = { k: 'none' };
          else
            try {
              f.plan = defaultPlan(f.type, f.pos, false);
            } catch {
              f.plan = undefined;
            }
        }
      for (const { f, decl } of pending) checkBody(f, decl);
    });
    for (const s of staticMembers.filter((s) => s.info === info && !s.done)) {
      s.done = true;
      const decl = s.decl;
      within(classCtx, () => {
        const plan = decl.init ? initPlan(s.v.type, decl.init, decl) : defaultPlan(s.v.type, decl, true);
        (decl as VarDecl & { plan?: Plan }).plan = plan;
        const cv = s.v.type.c && isIntegral(s.v.type) && plan.k === 'expr' ? tryConst(plan.x) : undefined;
        if (cv !== undefined) (s.v as Var & { cv?: number }).cv = cv;
      });
      globals.push(decl);
    }
    void outer;
  }
  const staticMembers: { decl: VarDecl; v: Var; info: ClassInfo; done?: boolean }[] = [];
  const outOfClass = new Set<FuncInfo>();
  const templates = new Map<ClassInfo, TDecl[]>();
  const constVar = (name: string, value: number, t: Ty, at: Pos): Var => {
    const v = newVar(name, withConst(t), at, true) as Var & { cv?: number };
    v.cv = value;
    return v;
  };
  function enumInfo(d: EnumDecl): EnumInfo {
    const e: EnumInfo = { name: d.name ?? '<anônimo>', scoped: d.scoped, names: [], values: [] };
    let next = 0;
    for (const m of d.members) {
      const v = m.value ? constValue(m.value, `O valor de ${m.name} precisa ser constante.`) : next;
      e.names.push(m.name);
      e.values.push(v);
      next = v + 1;
    }
    return e;
  }
  function declareEnum(d: EnumDecl) {
    const e = enumInfo(d);
    const t: Ty = { k: 'enum', e };
    if (d.name) declare(d.name, { k: 'type', t }, d);
    if (!d.scoped)
      e.names.forEach((n, i) => declare(n, { k: 'const', value: e.values[i]!, t }, d.members[i]!.pos));
  }
  function arrayOf(t: Ty, dims: (Expr | null)[], at: Pos, init?: Init | null): Ty {
    for (let k = dims.length - 1; k >= 0; k--) {
      const d = dims[k];
      let len: number;
      if (d) {
        len = constValue(d, 'O tamanho do array precisa ser constante (VLA está fora do perfil).');
        if (len <= 0) fail(d, 'O tamanho do array precisa ser positivo.');
      } else if (k === 0 && init?.k === 'brace') len = init.items.length;
      else if (k === 0 && init?.k === 'expr' && init.x.tag === 'str' && t.k === 'int')
        len = init.x.bytes.length + 1;
      else return fail(at, 'Informe o tamanho do array.');
      if (len > 100_000) fail(at, 'Array grande demais para a memória do jogo.', 'limit');
      t = { k: 'arr', of: t, len };
    }
    return t;
  }

  // ---------- funções ----------
  const sigOf = (name: string, params: Ty[], isConst: boolean) =>
    `${name.startsWith('~') ? '~' : name}(${params.map((p) => typeKey(p)).join(',')})${isConst ? 'c' : ''}`;
  function declareFunc(decl: FuncDecl, owner: ClassInfo | null, access: FuncInfo['access']): FuncInfo {
    const kind: FuncInfo['kind'] = !owner
      ? 'fn'
      : decl.name === owner.name.replace(/<.*$/, '') || decl.name === owner.decl?.name
        ? 'ctor'
        : decl.name.startsWith('~')
          ? 'dtor'
          : 'method';
    if (decl.variadic) fail(decl, 'Funções variádicas estão fora do perfil.', 'unsupported');
    if (kind === 'dtor' && decl.name.slice(1) !== (owner!.decl?.name ?? owner!.name))
      fail(decl, 'Nome de destrutor diferente da classe.');
    if (!owner && (decl.isConst || decl.virtual || decl.override || decl.pure))
      fail(decl, 'const, virtual e override só valem para métodos.');
    if (decl.virtual && kind === 'ctor') fail(decl, 'Construtores não podem ser virtuais.');
    if (decl.isStatic && owner && (decl.virtual || decl.isConst))
      fail(decl, 'Métodos static não podem ser virtuais nem const.');
    const params: Var[] = [];
    const defaults: (Expr | null)[] = [];
    for (const p of decl.params) {
      let t = resolveType(p.type, true);
      if (autoOf(t))
        fail(p, 'Parâmetros auto só existem em lambdas genéricas; use template<typename T>.', 'unsupported');
      if (p.dims.length) t = ptr(arrayOf(t, p.dims.slice(1), p));
      if (t.k === 'void') fail(p, 'Parâmetro void.');
      if (t.k === 'class' && t.cls.abstract) fail(p, `${t.cls.name} é abstrata; receba por referência.`);
      params.push(newVar(p.name ?? `#${params.length}`, t, p));
      defaults.push(p.def);
    }
    let ret = decl.ret ? resolveType(decl.ret, true) : T.void;
    if (kind === 'ctor' || kind === 'dtor') {
      if (decl.ret) fail(decl, 'Construtores e destrutores não têm tipo de retorno.');
      ret = T.void;
    }
    if (ret.k === 'arr') fail(decl, 'Funções não devolvem arrays; use std::vector ou std::array.');
    if (ret.k === 'class' && ret.cls.abstract)
      fail(decl, `${ret.cls.name} é abstrata e não pode ser devolvida por valor.`);
    if (decl.name.startsWith('operator') && decl.name !== 'operator' && !owner && params.length === 0)
      fail(decl, `${decl.name} precisa de parâmetros.`);
    const sig = sigOf(
      decl.name,
      params.map((p) => p.type),
      decl.isConst,
    );
    const display = owner ? `${owner.name}::${decl.name}` : nsPrefix(cx.ns) + decl.name;
    const f: FuncInfo = {
      id: nextId(),
      name: decl.name,
      display,
      owner,
      kind,
      params,
      ret,
      body: null,
      decl,
      isConst: decl.isConst,
      isStatic: decl.isStatic,
      virtual: decl.virtual || decl.pure,
      pure: decl.pure,
      explicit: decl.explicit,
      access,
      defaults: [],
      inits: [],
      isDefault: decl.isDefault,
      isDelete: decl.isDelete,
      sig,
      ...(cx.prelude && { prelude: true }),
    };
    if (decl.pure && !decl.virtual) fail(decl, '= 0 exige virtual.');
    // padrões checados no contexto da declaração
    let seenDefault = false;
    defaults.forEach((d, i) => {
      if (d) {
        seenDefault = true;
        f.defaults[i] = coerce(d, params[i]!.type, 'init');
      } else {
        if (seenDefault)
          fail(decl.params[i]!, 'Depois de um parâmetro com valor padrão, todos precisam ter padrão.');
        f.defaults[i] = null;
      }
    });
    if (owner) {
      if (kind === 'ctor') owner.ctors.push(f);
      else if (kind === 'dtor') {
        if (owner.dtor) fail(decl, 'Destrutor repetido.');
        if (params.length) fail(decl, 'Destrutores não têm parâmetros.');
        owner.dtor = f;
      } else {
        const list = owner.methods.get(decl.name) ?? [];
        if (list.some((g) => g.sig === sig)) fail(decl, `${decl.name} redeclarado com a mesma assinatura.`);
        list.push(f);
        owner.methods.set(decl.name, list);
      }
    }
    funcs.push(f);
    return f;
  }
  const nsPrefix = (ns: Ns) => {
    const parts: string[] = [];
    for (let n: Ns | null = ns; n && n.name; n = n.parent) parts.unshift(n.name);
    return parts.length ? parts.join('::') + '::' : '';
  };
  function checkBody(f: FuncInfo, decl: FuncDecl) {
    if (!decl.body) return;
    if (f.body) fail(decl, `${f.display} já foi definida.`);
    f.body = decl.body;
    const scope = new Map<string, Sym>();
    for (const p of f.params) if (!p.name.startsWith('#')) scope.set(p.name, { k: 'var', v: p });
    const scopes = [...cx.scopes, scope];
    within({ ...freshCtx(cx.ns, f.owner, f, scopes, cx.prelude), deduced: isAuto(f.ret) }, () => {
      if (f.kind === 'ctor') f.inits = ctorInits(f, decl);
      else if (decl.inits.length) fail(decl, 'Lista de inicialização só existe em construtores.');
      if (f.name === 'main' && !f.owner) {
        if (f.params.length) fail(decl, 'Use int main() sem parâmetros.');
      } else if (!cx.prelude) {
        enable(decl, 'def');
        if (f.params.length) enable(decl, 'params');
      }
      block(decl.body!, false);
      if (isAuto(f.ret)) f.ret = T.void;
    });
  }
  function ctorInits(f: FuncInfo, decl: FuncDecl): CompiledInit[] {
    const cls = f.owner!;
    const out: CompiledInit[] = [];
    const seen = new Set<string>();
    for (const mi of decl.inits) {
      const name = mi.name.at(-1)!.name;
      const baseName = cls.base?.tmpl?.decl.name ?? cls.base?.decl?.name ?? cls.base?.name;
      if (cls.base && (name === baseName || name === cls.base.name)) {
        if (seen.has('#base')) fail(mi, 'Base inicializada duas vezes.');
        seen.add('#base');
        const items = mi.args;
        const fBase = pickCtor(cls.base, items, mi, mi.brace, true, true);
        out.unshift({ base: { f: fBase, args: items } });
        continue;
      }
      if (name === cls.decl?.name && mi.name.length === 1) {
        // construtor delegado
        fail(mi, 'Construtores delegados estão fora do perfil.', 'unsupported');
      }
      const field = cls.fields.find((x) => x.name === name && x.owner === cls);
      if (!field) fail(mi, `${name} não é campo de ${cls.name} nem a base.`);
      if (seen.has(name)) fail(mi, `${name} inicializado duas vezes.`);
      seen.add(name);
      const init: Init = mi.brace
        ? { k: 'brace', items: mi.args, eq: false }
        : mi.args.length === 1 && field!.type.k !== 'class' && !isLib(field!.type)
          ? { k: 'expr', x: mi.args[0]! }
          : { k: 'paren', args: mi.args };
      out.push({ field: { f: field!, plan: initPlan(field!.type, init, mi) } });
    }
    if (cls.base && !seen.has('#base'))
      out.unshift({ base: { f: pickCtor(cls.base, [], decl, false, true, true), args: [] } });
    for (const field of cls.fields)
      if (field.owner === cls && field.plan === undefined && !seen.has(field.name))
        fail(decl, `O construtor precisa inicializar ${field.name} na lista de inicialização.`);
    return out;
  }
  /** Construtor escolhido para os argumentos (null = implícito: padrão, cópia ou agregado). */
  function pickCtor(
    c: ClassInfo,
    args: Expr[],
    at: Pos,
    brace: boolean,
    allowExplicit = true,
    asBase = false,
  ): FuncInfo | null {
    if (c.abstract && !asBase) fail(at, `${c.name} é abstrata e não pode ser instanciada.`);
    const users = c.ctors.filter((k) => !k.isDefault || k.params.length);
    const implicitDefault = () => {
      const missing = c.fields.find((f) => f.plan === undefined && c.complete);
      if (missing)
        fail(at, `${c.name} não tem construtor padrão: o campo ${missing.name} precisa de inicializador.`);
      return null;
    };
    if (args.length === 0 && c.ctors.some((k) => k.isDefault && !k.params.length)) return implicitDefault();
    if (args.length === 1 && derivedOf(unqual(argType(args[0]!)), c) && !c.copyCtor) {
      if (c.noCopy) fail(at, `${c.name} não pode ser copiada (construtor de cópia deletado).`);
      args[0] = coerce(args[0]!, ref(withConst({ k: 'class', cls: c })), 'init');
      return null;
    }
    if (!users.length) {
      if (args.length === 0) {
        if (c.ctors.length) fail(at, `${c.name} não tem construtor padrão.`);
        return implicitDefault();
      }
      if (!c.aggregate || !brace)
        fail(at, `Nenhum construtor de ${c.name} recebe ${args.length} argumento(s).`);
      if (args.length > c.fields.length) fail(at, `Inicializadores demais para ${c.name}.`);
      args.forEach((a, i) => (args[i] = coerce(a, c.fields[i]!.type, 'init')));
      return null;
    }
    const f = pick(users, args, at, c.name, null, allowExplicit);
    return f;
  }
  const sameClass = (t: Ty, c: ClassInfo) => t.k === 'class' && t.cls === c;
  const derivedOf = (t: Ty, c: ClassInfo) => t.k === 'class' && isDerived(t.cls, c);
  const argType = (e: Expr): Ty => e.t ?? expr(e);

  /** Instancia um template de função para tipos deduzidos ou explícitos. */
  function instFunc(
    td: TDecl,
    explicit: (Ty | number)[] | null,
    args: Expr[],
    at: Pos,
    quiet: boolean,
  ): FuncInfo | null {
    const params = td.decl.template!;
    const map = new Map<string, Ty | number>();
    (explicit ?? []).forEach((a, i) => params[i] && map.set(params[i]!.name, a));
    const fixedNames = new Set(map.keys());
    const names = new Set(params.map((p) => p.name));
    const deduce = (syn: TypeSyn, t: Ty): boolean => {
      let s = syn;
      let at2 = t.k === 'ref' ? t.to : t;
      const ops = s.ops.filter((o) => o.k === 'ptr');
      for (let k = ops.length - 1; k >= 0; k--) {
        if (at2.k === 'arr') at2 = ptr(at2.of);
        if (at2.k !== 'ptr') return false;
        at2 = at2.to;
      }
      s = { ...s, ops: [] };
      if (
        s.base.k === 'name' &&
        s.base.path.length === 1 &&
        names.has(s.base.path[0]!.name) &&
        !s.base.path[0]!.args
      ) {
        const n = s.base.path[0]!.name;
        let v: Ty = unqual(at2);
        if (v.k === 'arr' && !ops.length) v = ptr(v.of);
        const prior = map.get(n);
        if (fixedNames.has(n)) return true;
        if (prior !== undefined) return typeof prior !== 'number' && same(prior, v);
        if (isLib(v, 'braced' as never)) return false;
        map.set(n, v);
        return true;
      }
      if (s.base.k === 'name') {
        const last = s.base.path.at(-1)!;
        if (!last.args) return true;
        const targs =
          at2.k === 'lib'
            ? [...at2.args, ...(at2.n !== undefined ? [at2.n] : [])]
            : at2.k === 'class' && at2.cls.tmpl
              ? at2.cls.tmpl.args
              : null;
        if (!targs) return true;
        return last.args.every((a, i) => {
          const sub = targs[i];
          if (sub === undefined) return false;
          if (a.tag === 'type') return typeof sub === 'number' ? false : deduce(a, sub);
          if (a.tag === 'name' && a.path.length === 1 && names.has(a.path[0]!.name)) {
            map.set(a.path[0]!.name, sub as number);
            return true;
          }
          return true;
        });
      }
      return true;
    };
    for (let i = 0; i < args.length && i < td.decl.params.length; i++) {
      const a = args[i]!;
      const t = argType(a);
      if (t.k === 'braced') continue;
      if (!deduce(td.decl.params[i]!.type, t)) {
        if (quiet) return null;
        fail(at, `Não foi possível deduzir os tipos de ${td.decl.name} para ${typeString(t)}.`);
      }
    }
    for (const p of params)
      if (!map.has(p.name) && p.def)
        within(freshCtx(td.ns, td.cls, null, [templateScope(params, map)], td.prelude), () =>
          map.set(
            p.name,
            p.def!.tag === 'type'
              ? resolveType(p.def as TypeSyn)
              : constValue(p.def as Expr, 'Padrão não constante.'),
          ),
        );
    if (params.some((p) => !map.has(p.name))) {
      if (quiet) return null;
      fail(at, `Informe os argumentos de template de ${td.decl.name} (${td.decl.name}<...>).`);
    }
    const key = params
      .map((p) => {
        const v = map.get(p.name)!;
        return typeof v === 'number' ? String(v) : typeKey(v);
      })
      .join(',');
    const known = td.inst.get(key);
    if (known) return known;
    const clone = structuredClone(td.decl);
    clone.template = null;
    let f!: FuncInfo;
    within(freshCtx(td.ns, td.cls, null, [templateScope(params, map)], td.prelude), () => {
      f = declareFunc(clone, null, 'public');
      f.owner = td.cls;
      if (td.cls) f.kind = 'method';
      f.display += `<${params
        .map((p) => {
          const v = map.get(p.name)!;
          return typeof v === 'number' ? String(v) : typeString(v);
        })
        .join(', ')}>`;
      td.inst.set(key, f);
      if (!clone.body) fail(clone, 'Templates precisam do corpo na declaração.');
      checkBody(f, clone);
    });
    return f;
  }
  function templateScope(params: TemplateParam[], map: Map<string, Ty | number>) {
    const scope = new Map<string, Sym>();
    for (const p of params) if (map.has(p.name)) bindTParam(scope, p, map.get(p.name), p);
    return scope;
  }

  // ---------- conversões ----------
  const isNullLit = (e: Expr): boolean =>
    (e.tag === 'int' && /^0+[uUlL]*$/.test(e.raw)) || (e.tag === 'paren' && isNullLit(e.x));
  const valueable = (t: Ty): boolean =>
    isArith(t) ||
    t.k === 'enum' ||
    isStringLike(t) ||
    t.k === 'nullptr' ||
    isLib(t, 'Value') ||
    (isLib(t, 'vector') && valueable(t.args[0]!)) ||
    (isLib(t, 'map') && valueable(t.args[0]!) && valueable(t.args[1]!));
  /** Custo de converter e (tipo from) em to: 0 exata, 1 promoção, 2 conversão, 3 do usuário, null impossível. */
  let inUserConv = false;
  function rank(e: Expr, to: Ty): number | null {
    const from = argType(e);
    if (to.k === 'ref') {
      const target = to.to;
      if (e.lv && from.k !== 'braced') {
        if (
          same(unqual(from), unqual(target)) ||
          (from.k === 'class' && target.k === 'class' && isDerived(from.cls, target.cls))
        ) {
          if (from.c && !target.c) return null;
          return same(unqual(from), unqual(target)) ? 0 : 2;
        }
      }
      if (!target.c) return null;
      const r = rank(e, unqual(target));
      return r === null ? null : r;
    }
    if (from.k === 'braced') return listRank(e, to);
    if (from.k === 'ref') return rank({ ...e, t: from.to }, to);
    const f = unqual(from),
      t = unqual(to);
    if (same(f, t)) return 0;
    if (t.k === 'bool' && (isArith(f) || f.k === 'ptr' || (f.k === 'enum' && !f.e.scoped))) return 2;
    if (isArith(t) && isArith(f)) return same(promote(f), t) || (f.k === 'float' && t.k === 'float') ? 1 : 2;
    if (t.k === 'ptr') {
      if (f.k === 'nullptr' || isNullLit(e)) return 2;
      if (f.k === 'arr' && same(f.of, t.to, false) && (!f.of.c || t.to.c)) return 0;
      if (f.k === 'ptr') {
        if (same(unqual(f.to), unqual(t.to))) return f.to.c && !t.to.c ? null : 1;
        if (f.to.k === 'class' && t.to.k === 'class' && isDerived(f.to.cls, t.to.cls) && (!f.to.c || t.to.c))
          return 2;
        if (t.to.k === 'void' && (!f.to.c || t.to.c)) return 2;
      }
      if (t.to.k === 'fn' && e.r?.k === 'fn' && same(fnType(e.r.f), t.to)) return 0;
      return null;
    }
    if (isLib(t, 'string') && isCstr(f)) return 3;
    if (isLib(t, 'optional')) {
      if (isLib(f, 'nullopt')) return 1;
      const r = rank({ ...e, t: from }, t.args[0]!);
      return r === null || r > 2 ? null : 3;
    }
    if (isLib(t, 'Value') && valueable(f)) return 3;
    if (t.k === 'class' && f.k === 'class' && isDerived(f.cls, t.cls)) return 2;
    if (t.k === 'class' && !inUserConv) {
      // Só uma conversão do usuário por argumento: o construtor de cópia não reabre a busca.
      const c = t.cls.ctors.filter(
        (k) => !k.explicit && !k.isDelete && minArgs(k) <= 1 && k.params.length >= 1,
      );
      inUserConv = true;
      try {
        for (const k of c) {
          const r = rank({ ...e, t: from }, k.params[0]!.type);
          if (r !== null && r < 3) return 3;
        }
      } finally {
        inUserConv = false;
      }
    }
    return null;
  }
  const minArgs = (f: FuncInfo) => {
    let n = f.params.length;
    while (n > 0 && f.defaults[n - 1]) n--;
    return n;
  };
  function listRank(e: Expr, to: Ty): number | null {
    const items = (e as Extract<Expr, { tag: 'list' }>).items;
    const t = unqual(to.k === 'ref' ? to.to : to);
    const all = (want: Ty) => items.every((x) => rank(x, want) !== null);
    if (isLib(t, 'vector') || isLib(t, 'set')) return all(t.args[0]!) ? 3 : null;
    if (isLib(t, 'array')) return items.length <= t.n! && all(t.args[0]!) ? 3 : null;
    if (t.k === 'arr') return items.length <= t.len && all(t.of) ? 3 : null;
    if (isLib(t, 'map')) return items.every((x) => x.tag === 'list' && x.items.length === 2) ? 3 : null;
    if (isLib(t, 'pair'))
      return items.length === 2 &&
        rank(items[0]!, t.args[0]!) !== null &&
        rank(items[1]!, t.args[1]!) !== null
        ? 3
        : null;
    if (isLib(t, 'string'))
      return items.length === 0 || (items.length === 1 && rank(items[0]!, t) !== null) ? 3 : null;
    if (isLib(t, 'optional'))
      return items.length === 0 ? 1 : items.length === 1 && rank(items[0]!, t.args[0]!) !== null ? 3 : null;
    if (t.k === 'class') {
      if (t.cls.aggregate && !t.cls.ctors.some((c) => !c.isDefault))
        return items.length <= t.cls.fields.length &&
          items.every((x, i) => rank(x, t.cls.fields[i]!.type) !== null)
          ? 3
          : null;
      return t.cls.ctors.some(
        (c) =>
          !c.isDelete &&
          c.params.length >= items.length &&
          minArgs(c) <= items.length &&
          items.every((x, i) => rank(x, c.params[i]!.type) !== null),
      )
        ? 3
        : null;
    }
    if (isScalarT(t))
      return items.length === 0 ? 2 : items.length === 1 && rank(items[0]!, t) !== null ? 2 : null;
    return null;
  }
  const isScalarT = (t: Ty) => isArith(t) || t.k === 'ptr' || t.k === 'enum';
  const fnType = (f: FuncInfo): Ty => ({ k: 'fn', ret: f.ret, params: f.params.map((p) => p.type) });
  const conv = (x: Expr, to: Ty, how: string, via?: unknown): Expr => ({
    line: x.line,
    column: x.column,
    start: x.start,
    end: x.end,
    tag: 'conv',
    x,
    to,
    how,
    ...(via !== undefined && { via }),
    t: unqual(to.k === 'ref' ? to.to : to),
    lv: how === 'bind',
  });
  function coerce(e: Expr, to: Ty, why: 'init' | 'arg' | 'return' | 'assign'): Expr {
    const from = argType(e);
    if (from.k === 'void' && !(e.tag === 'throw')) fail(e, 'Expressão void não tem valor.');
    if (e.tag === 'throw') return e;
    if (to.k === 'ref') {
      const target = to.to;
      if (
        e.lv &&
        from.k !== 'braced' &&
        (same(unqual(from), unqual(target)) ||
          (from.k === 'class' && target.k === 'class' && isDerived(from.cls, target.cls)))
      ) {
        if (from.c && !target.c) fail(e, `Não é possível ligar ${typeString(target)}& a um objeto const.`);
        return conv(e, to, 'bind');
      }
      if (!target.c) {
        if (!e.lv)
          fail(
            e,
            `Referência não const ${typeString(target)}& precisa de uma variável (lvalue), não de um valor temporário.`,
          );
        fail(e, `Não é possível ligar ${typeString(target)}& a ${typeString(from)}.`);
      }
      return conv(coerce(e, unqual(target), why), to, 'tmp');
    }
    if (from.k === 'braced') return listConv(e as Extract<Expr, { tag: 'list' }>, to);
    const f = unqual(from),
      t = unqual(to);
    if (t.k === 'void') return e;
    if (same(f, t)) {
      if (f.k === 'class' && f.cls.noCopy && e.lv) fail(e, `${f.cls.name} não pode ser copiada.`);
      if (f.k === 'class' && f.cls.abstract) fail(e, `${f.cls.name} é abstrata.`);
      return e;
    }
    const r = rank(e, to);
    if (r === null) {
      if (t.k === 'enum' && isInt(f))
        fail(e, `int não converte implicitamente em ${t.e.name}; use static_cast<${t.e.name}>(...).`);
      if (f.k === 'enum' && f.e.scoped && isArith(t))
        fail(
          e,
          `${f.e.name} (enum class) não converte implicitamente em ${typeString(t)}; use static_cast<int>(...).`,
        );
      if (t.k === 'class' && isLib(f, 'braced' as never)) fail(e, 'Lista incompatível.');
      return fail(
        e,
        `Não é possível converter ${typeString(from)} em ${typeString(to)}${why === 'arg' ? ' no argumento' : why === 'return' ? ' no retorno' : ''}.`,
      );
    }
    if (t.k === 'bool') return conv(e, t, 'bool');
    if (isArith(t)) {
      const cv = tryConst(e);
      if (cv !== undefined && t.k === 'int') {
        const [lo, hi] = range(t.n);
        if ((cv < lo || cv > hi) && isIntegral(f) && why !== 'arg' && range(t.n)[1] < 2 ** 31) {
          // conversão de constante fora da faixa é definida (módulo) para sem sinal; mantém
        }
      }
      return conv(e, t, 'num');
    }
    if (t.k === 'ptr') {
      if (f.k === 'arr') return conv(e, t, 'decay');
      if (e.r?.k === 'fn') return conv(e, t, 'fnptr');
      return conv(e, t, f.k === 'ptr' ? 'ptr' : 'null');
    }
    if (isLib(t, 'string')) return conv(e, t, 'str');
    if (isLib(t, 'optional'))
      return isLib(f, 'nullopt') ? conv(e, t, 'nullopt') : conv(coerce(e, t.args[0]!, why), t, 'opt');
    if (isLib(t, 'Value')) return conv(e, t, 'val', f);
    if (t.k === 'class' && f.k === 'class' && isDerived(f.cls, t.cls)) {
      if (t.cls.noCopy) fail(e, `${t.cls.name} não pode ser copiada.`);
      return conv(e, t, 'slice');
    }
    if (t.k === 'class') {
      const k = t.cls.ctors.filter(
        (c) => !c.explicit && !c.isDelete && minArgs(c) <= 1 && c.params.length >= 1,
      );
      const best = pick(k, [e], e, t.cls.name, null, false);
      return conv({ ...e }, t, 'ctor', best);
    }
    return fail(e, `Não é possível converter ${typeString(from)} em ${typeString(to)}.`);
  }
  function listConv(e: Extract<Expr, { tag: 'list' }>, to: Ty): Expr {
    const t = unqual(to);
    const items = e.items;
    const each = (want: Ty) => items.forEach((x, i) => (items[i] = coerce(x, want, 'init')));
    enable(e, 'list');
    if (isLib(t, 'vector') || isLib(t, 'set')) each(t.args[0]!);
    else if (isLib(t, 'array')) {
      if (items.length > t.n!) fail(e, `Itens demais para ${typeString(t)}.`);
      each(t.args[0]!);
    } else if (t.k === 'arr') {
      if (items.length > t.len) fail(e, `Itens demais para ${typeString(t)}.`);
      each(t.of);
    } else if (isLib(t, 'map')) {
      const pt = lib('pair', [t.args[0]!, t.args[1]!]);
      each(pt);
    } else if (isLib(t, 'pair')) {
      if (items.length !== 2) fail(e, 'std::pair precisa de dois itens.');
      items[0] = coerce(items[0]!, t.args[0]!, 'init');
      items[1] = coerce(items[1]!, t.args[1]!, 'init');
    } else if (isLib(t, 'string')) {
      if (items.length > 1) fail(e, 'std::string{...} recebe no máximo um texto.');
      each(t);
    } else if (isLib(t, 'optional')) {
      if (items.length > 1) fail(e, 'std::optional{...} recebe no máximo um valor.');
      each(t.args[0]!);
    } else if (t.k === 'class') {
      const f = pickCtor(t.cls, items, e, true, true);
      return conv(e, t, 'list', f ?? null);
    } else if (isScalarT(t)) {
      if (items.length > 1) fail(e, 'Escalar inicializado com mais de um item.');
      each(t);
      if (
        items.length &&
        isArith(t) &&
        isArith(argType(items[0]!.tag === 'conv' ? items[0]!.x : items[0]!))
      ) {
        const src = unqual(argType(items[0]!.tag === 'conv' ? items[0]!.x : items[0]!));
        const cv = tryConst(items[0]!);
        const narrowing =
          (src.k === 'float' && t.k !== 'float') ||
          (t.k === 'int' &&
            src.k === 'int' &&
            range(src.n)[1] > range(t.n)[1] &&
            (cv === undefined || cv > range(t.n)[1] || cv < range(t.n)[0]));
        if (narrowing)
          fail(e, `Conversão com perda (${typeString(src)} para ${typeString(t)}) dentro de { }.`);
      }
    } else fail(e, `Lista entre chaves não inicializa ${typeString(t)}.`);
    return conv(e, t, 'list');
  }

  /** Escolhe a melhor sobrecarga e converte os argumentos. */
  function pick(
    cands: FuncInfo[],
    args: Expr[],
    at: Pos,
    name: string,
    self: { t: Ty; lv: boolean } | null,
    allowExplicit = true,
    tmpls: TDecl[] = [],
    explicit: (Ty | number)[] | null = null,
  ): FuncInfo {
    for (const a of args) argType(a);
    const all = [...cands];
    for (const td of tmpls) {
      const f = instFunc(td, explicit, args, at, true);
      if (f) all.push(f);
    }
    if (!all.length && tmpls.length) instFunc(tmpls[0]!, explicit, args, at, false);
    let best: { f: FuncInfo; ranks: number[] } | null = null,
      ambiguous = false;
    const viable: { f: FuncInfo; ranks: number[] }[] = [];
    for (const f of all) {
      if (!allowExplicit && f.explicit) continue;
      if (args.length > f.params.length || args.length < minArgs(f)) continue;
      const ranks: number[] = [];
      let ok = true;
      if (self) {
        const method = f.kind !== 'fn' && !f.isStatic;
        if (method && self.t.c && !f.isConst) ok = false;
        ranks.push(method && f.isConst && !self.t.c ? 1 : 0);
      }
      for (let i = 0; ok && i < args.length; i++) {
        const r = rank(args[i]!, f.params[i]!.type);
        if (r === null) ok = false;
        else ranks.push(r);
      }
      if (!ok) continue;
      if (tmpls.length && !cands.includes(f)) ranks.push(0.5);
      else ranks.push(0);
      viable.push({ f, ranks });
    }
    for (const v of viable) {
      if (!best) {
        best = v;
        continue;
      }
      const better =
        v.ranks.every((r, i) => r <= best!.ranks[i]!) && v.ranks.some((r, i) => r < best!.ranks[i]!);
      const worse =
        best.ranks.every((r, i) => r <= v.ranks[i]!) && best.ranks.some((r, i) => r < v.ranks[i]!);
      if (better) {
        best = v;
        ambiguous = false;
      } else if (!worse) ambiguous = true;
    }
    if (!best) {
      const types = args.map((a) => typeString(argType(a))).join(', ');
      if (self?.t.c && all.some((f) => !f.isConst && f.kind !== 'fn'))
        fail(at, `${name} não é const e não pode ser chamado num objeto const.`);
      return fail(at, `Nenhuma sobrecarga de ${name} aceita (${types}).`);
    }
    if (ambiguous) fail(at, `Chamada ambígua de ${name}.`);
    const f = best.f;
    if (f.isDelete) fail(at, `${name} foi deletada (= delete).`);
    args.forEach((a, i) => (args[i] = coerce(a, f.params[i]!.type, 'arg')));
    checkAccess(f.access, f.owner, at, name);
    f.used ??= at;
    return f;
  }
  function checkAccess(access: FieldInfo['access'], owner: ClassInfo | null, at: Pos, name: string) {
    if (access === 'public' || !owner || cx.prelude) return;
    let c: ClassInfo | null = cx.cls ?? cx.lambda?.outer.cls ?? null;
    if (!c && cx.fn?.owner) c = cx.fn.owner;
    if (c === owner) return;
    if (access === 'protected' && c && isDerived(c, owner)) return;
    fail(at, `${name} é ${access === 'private' ? 'privado' : 'protegido'} em ${owner.name}.`);
  }

  // ---------- operadores do jogador ----------
  function opLookup(op: string, l: Ty, r: Ty | null): FuncInfo[] | null {
    const name = 'operator' + op;
    const out: FuncInfo[] = [];
    const lc = unqual(l.k === 'ref' ? l.to : l);
    if (lc.k === 'class') {
      const m = classMember(lc.cls, name);
      if (m?.fns) out.push(...m.fns);
    }
    const free = (ns: Ns | null) => {
      for (let n = ns; n; n = n.parent) {
        const s = nsLookup(n, name);
        if (s?.k === 'fns') out.push(...s.fns.filter((f) => !out.includes(f)));
      }
    };
    free(cx.ns);
    if (cx.lambda) free(cx.lambda.outer.ns);
    for (const t of [lc, r && unqual(r)])
      if (t?.k === 'class') {
        const decl = t.cls.tmpl?.decl ?? t.cls.decl;
        void decl;
      }
    return out.length ? out : null;
  }
  /** operator< do jogador para ordenar elementos de classe (membro ou livre). */
  function lessPick(el: Ty, e: Expr): FuncInfo {
    const ops = opLookup('<', el, el) ?? [];
    const arg = () => ({ ...e, tag: 'int', raw: '0', t: withConst(el), lv: true }) as Expr;
    const members = ops.filter((f) => f.owner && f.kind !== 'fn' && f.params.length === 1);
    if (members.length) return pick(members, [arg()], e, 'operator<', { t: withConst(el), lv: true });
    return pick(
      ops.filter((f) => f.params.length === 2),
      [arg(), arg()],
      e,
      'operator<',
      null,
    );
  }
  function userOp(e: Expr, op: string, operands: Expr[]): Ty | null {
    const types = operands.map(argType);
    if (
      !types.some(
        (t) =>
          unqual(t).k === 'class' ||
          (unqual(t).k === 'enum' && op !== '==' && op !== '!=' && !['<', '>', '<=', '>='].includes(op)),
      )
    )
      return null;
    if (!types.some((t) => unqual(t).k === 'class')) return null;
    const cands = opLookup(op, types[0]!, types[1] ?? null);
    if (!cands) return null;
    const members = cands.filter(
      (f) => f.owner && f.kind !== 'fn' && f.params.length === operands.length - 1,
    );
    const frees = cands
      .filter((f) => !f.owner || f.kind === 'fn')
      .filter((f) => f.params.length === operands.length);
    // membro: o primeiro operando é o objeto
    const tryPick = (list: FuncInfo[], args: Expr[], self: { t: Ty; lv: boolean } | null) => {
      try {
        return pick(list, args, e, 'operator' + op, self);
      } catch {
        return null;
      }
    };
    const l0 = unqual(types[0]!);
    let f: FuncInfo | null = null,
      member = false;
    if (members.length && l0.k === 'class') {
      const rest = operands.slice(1);
      f = tryPick(members, rest, { t: types[0]!, lv: !!operands[0]!.lv });
      if (f) {
        member = true;
        operands.splice(1, rest.length, ...rest);
        if (types[0]!.c && !f.isConst) f = null;
      }
    }
    if (!f && frees.length) f = tryPick(frees, operands, null);
    if (!f) {
      const l = types.map(typeString).join(' e ');
      return fail(e, `Nenhum operator${op} para ${l}.`);
    }
    if (member && !operands[0]!.lv) operands[0] = conv(operands[0]!, ref(withConst(types[0]!)), 'tmp');
    e.r = { k: 'op', f, member, virt: f.virtual };
    (e as { ops?: Expr[] }).ops = operands;
    if (!cx.prelude) enable(e, 'def');
    return retType(f, e);
  }
  function retType(f: FuncInfo, e: Expr): Ty {
    if (isAuto(f.ret)) fail(e, `O tipo de retorno de ${f.display} ainda não foi deduzido.`);
    if (f.ret.k === 'ref') {
      e.lv = true;
      return f.ret.to;
    }
    return f.ret;
  }

  // ---------- expressões ----------
  function expr(e: Expr): Ty {
    if (e.t) return e.t;
    const t = exprInner(e);
    e.t = t;
    return t;
  }
  function rv(e: Expr): Ty {
    const t = expr(e);
    if (t.k === 'void' && e.tag !== 'throw') fail(e, 'Expressão void não tem valor.');
    return t;
  }
  function boolCond(e: Expr): Expr {
    const t = unqual(rv(e));
    if (t.k === 'bool') return e;
    if (isArith(t) || t.k === 'ptr' || (t.k === 'enum' && !t.e.scoped)) return conv(e, T.bool, 'bool');
    if (isLib(t, 'optional')) return conv(e, T.bool, 'optbool');
    if (t.k === 'class') {
      const ops = opLookup('!', t, null);
      if (ops)
        fail(
          e,
          'Conversão de classe para bool está fora do perfil; use um método como is_valid().',
          'unsupported',
        );
    }
    return fail(e, `${typeString(t)} não pode ser usado como condição.`);
  }
  function mustLvalue(e: Expr, what: string) {
    if (!e.lv) fail(e, `${what} precisa de uma variável, campo ou elemento (lvalue).`);
    if (e.t!.c) fail(e, `Não é possível modificar ${exprText(e)}: é const.`);
  }
  const exprText = (e: Expr) => source.slice(e.start, e.end) || 'a expressão';

  function exprInner(e: Expr): Ty {
    switch (e.tag) {
      case 'int': {
        const { t } = intLiteral(e.raw, e);
        return t;
      }
      case 'float': {
        if (/[lL]$/.test(e.raw)) fail(e, 'long double está fora do perfil.', 'unsupported');
        if (!Number.isFinite(Number(e.raw.replace(/[fF]$/, ''))))
          fail(e, 'Literal de ponto flutuante fora da faixa.');
        return /[fF]$/.test(e.raw) ? T.float : T.double;
      }
      case 'char':
        return T.char;
      case 'str':
        return cstr();
      case 'bool':
        return T.bool;
      case 'nullptr':
        return T.nullptr;
      case 'this': {
        const fn = cx.lambda ? (cx.lambda.self ? cx.lambda.outer.fn : null) : cx.fn;
        if (cx.lambda && !cx.lambda.self) fail(e, 'Capture this ([this] ou [&]) para usá-lo na lambda.');
        if (!fn?.owner || fn.isStatic) fail(e, 'this só existe dentro de métodos não static.');
        const ct: Ty = { k: 'class', cls: fn!.owner! };
        return ptr(fn!.isConst ? withConst(ct) : ct);
      }
      case 'paren': {
        const t = expr(e.x);
        e.lv = e.x.lv;
        e.r = e.x.r?.k === 'fn' ? e.x.r : undefined;
        return t;
      }
      case 'name':
        return nameExpr(e);
      case 'unary':
        return unaryExpr(e);
      case 'incdec': {
        const t = unqual(rv(e.x));
        if (t.k === 'class') {
          const ops = opLookup(e.op, t, null);
          if (!ops) fail(e, `${t.cls.name} não tem operator${e.op}.`);
          const args: Expr[] = [e.x];
          if (!e.prefix) args.push({ ...e, tag: 'int', raw: '0', t: T.int } as Expr);
          const r = userOp(e, e.op, args);
          return r!;
        }
        mustLvalue(e.x, e.op);
        if (isLib(t, 'iter')) {
          e.r = { k: 'libop', name: 'it' + e.op };
          e.lv = e.prefix;
          return e.x.t!;
        }
        if (!isArith(t) && t.k !== 'ptr') fail(e, `${e.op} precisa de número ou ponteiro.`);
        if (t.k === 'bool') fail(e, `${e.op} em bool não existe em C++17.`);
        enable(e, 'math');
        e.lv = e.prefix;
        return e.x.t!;
      }
      case 'binary':
        return binaryExpr(e);
      case 'logical':
        e.l = boolCond(e.l);
        e.r2 = boolCond(e.r2);
        enable(e, 'bool');
        return T.bool;
      case 'assign':
        return assignExpr(e);
      case 'cond': {
        e.c = boolCond(e.c);
        enable(e, 'if');
        const a = e.a.tag === 'throw' ? null : unqual(rv(e.a));
        const b = e.b.tag === 'throw' ? null : unqual(rv(e.b));
        if (e.a.tag === 'throw') expr(e.a);
        if (e.b.tag === 'throw') expr(e.b);
        if (!a && !b) return T.void;
        if (!a || !b) return (a ?? b)!;
        if (same(a, b)) {
          e.lv = !!e.a.lv && !!e.b.lv;
          return e.lv && (e.a.t!.c || e.b.t!.c) ? withConst(a) : a;
        }
        let t: Ty;
        if (isArith(a) && isArith(b)) t = usual(a, b);
        else if (a.k === 'ptr' && (b.k === 'nullptr' || isNullLit(e.b))) t = a;
        else if (b.k === 'ptr' && (a.k === 'nullptr' || isNullLit(e.a))) t = b;
        else if (isStringLike(a) && isStringLike(b)) t = STRING;
        else if (a.k === 'class' && b.k === 'class' && isDerived(a.cls, b.cls)) t = b;
        else if (a.k === 'class' && b.k === 'class' && isDerived(b.cls, a.cls)) t = a;
        else if (isLib(a, 'optional') && isLib(b, 'nullopt')) t = a;
        else if (isLib(b, 'optional') && isLib(a, 'nullopt')) t = b;
        else return fail(e, `Os ramos de ?: têm tipos incompatíveis: ${typeString(a)} e ${typeString(b)}.`);
        e.a = coerce(e.a, t, 'init');
        e.b = coerce(e.b, t, 'init');
        return t;
      }
      case 'comma':
        expr(e.l);
        e.lv = !!e.r2.lv;
        return expr(e.r2);
      case 'call':
        return callExpr(e);
      case 'index':
        return indexExpr(e);
      case 'member':
        return memberExpr(e, false);
      case 'cast':
        return castExpr(e);
      case 'construct':
        return constructExpr(e);
      case 'new': {
        let t = resolveType(e.type, true);
        if (autoOf(t)) fail(e, 'new auto está fora do perfil.', 'unsupported');
        if (t.k === 'class' && t.cls.abstract)
          fail(e, `${t.cls.name} é abstrata e não pode ser instanciada.`);
        if (t.k === 'class' && !t.cls.complete) fail(e, `${t.cls.name} ainda está incompleta.`);
        t = unqual(t);
        if (e.count) {
          e.count = coerce(e.count, T.long, 'init');
          enable(e, 'list');
          if (e.args?.length && !e.brace) fail(e, 'new T[n](...) só aceita () vazio.');
          const plan: Plan = e.args
            ? e.brace
              ? { k: 'items', items: e.args.map((a) => initPlan(t, { k: 'expr', x: a }, a)) }
              : { k: 'zero' }
            : defaultPlan(t, e, false);
          e.r = { k: 'plan', plan };
          return ptr(t);
        }
        const init: Init | null =
          e.args === null
            ? null
            : e.brace
              ? { k: 'brace', items: e.args, eq: false }
              : { k: 'paren', args: e.args };
        e.r = { k: 'plan', plan: init ? initPlan(t, init, e) : defaultPlan(t, e, false) };
        return ptr(t);
      }
      case 'delete': {
        const t = unqual(rv(e.x));
        if (t.k !== 'ptr' || t.to.k === 'void') fail(e, 'delete precisa de um ponteiro para objeto.');
        if (
          (t as Extract<Ty, { k: 'ptr' }>).to.k === 'class' &&
          !((t as Extract<Ty, { k: 'ptr' }>).to as Extract<Ty, { k: 'class' }>).cls.complete
        )
          fail(e, 'delete de tipo incompleto.');
        return T.void;
      }
      case 'sizeof': {
        const t = e.type
          ? resolveType(e.type)
          : e.x!.tag === 'str'
            ? { k: 'arr' as const, of: T.char, len: e.x!.bytes.length + 1 }
            : rv(e.x!);
        if (e.x && e.x.tag === 'name' && e.x.r?.k === 'var' && e.x.r.v.type.k === 'arr')
          (e as { value?: number }).value = sizeOf(e.x.r.v.type);
        else (e as { value?: number }).value = sizeOf(t.k === 'ref' ? t.to : t);
        return T.ulong;
      }
      case 'lambda':
        return lambdaExpr(e);
      case 'list':
        return T.braced;
      case 'throw': {
        enable(e, 'exceptions');
        if (e.x) {
          const t = unqual(rv(e.x));
          if (t.k === 'class' && t.cls.abstract) fail(e, `${t.cls.name} é abstrata.`);
          if (t.k === 'ptr' || t.k === 'nullptr')
            fail(e, 'Lance objetos por valor (throw Erro(...)), não ponteiros.');
          e.x = coerce(e.x, isCstr(t) ? t : t, 'init');
        } else if (!catchDepth) fail(e, 'throw; sem exceção ativa: use dentro de um catch.');
        return T.void;
      }
      case 'conv':
        return e.t!;
    }
  }
  let catchDepth = 0;

  function nameExpr(e: Extract<Expr, { tag: 'name' }>): Ty {
    const last = e.path.at(-1)!;
    const sym = qualified(e.path, e, e.global ?? false);
    const name = e.path.map((p) => p.name).join('::');
    if (!sym) {
      const n = last.name;
      if (LIB_OUTSIDE[n]) fail(e, LIB_OUTSIDE[n]!, 'unsupported');
      if (e.path.length === 2 && e.path[0]!.name === 'std')
        fail(e, `std::${n} não existe no C++ do jogo.`, 'unsupported');
      if (globalNs.scope.has(n) || stdNs.scope.has(n))
        fail(e, `${n} precisa de std:: (ou using namespace std;).`);
      if (context.knownFunctions.includes(n) || signatures[n])
        fail(e, `A operação ${n}() não existe neste momento.`, 'locked');
      return fail(e, `${name} não foi declarado.`);
    }
    switch (sym.k) {
      case 'var': {
        e.r = { k: 'var', v: sym.v };
        e.lv = true;
        if (!sym.v.global && !cx.prelude && !counters.has(sym.v)) enable(e, 'variables');
        const t = sym.v.type;
        return t.k === 'ref' ? t.to : t;
      }
      case 'const':
        e.r = { k: 'const', value: sym.value };
        if (
          sym.t.k === 'enum' &&
          sym.t.e.api === 'Direction' &&
          e.path.length === 1 &&
          !context.constants.includes(last.name)
        )
          fail(e, `${last.name} está bloqueado.`, 'locked');
        return sym.t;
      case 'member': {
        const m = sym.m;
        if (m.f) {
          const fn = cx.lambda ? cx.lambda.outer.fn : cx.fn;
          if (!fn?.owner || fn.isStatic || !isDerived(fn.owner, m.owner))
            fail(e, `O campo ${last.name} precisa de um objeto.`);
          checkAccess(m.f.access, m.f.owner, e, last.name);
          e.r = { k: 'field', f: m.f };
          e.lv = true;
          return fn!.isConst ? withConst(m.f.type) : m.f.type;
        }
        if (m.v) {
          const cv = (m.v as Var & { cv?: number }).cv;
          if (cv !== undefined && m.v.type.k === 'enum') {
            e.r = { k: 'const', value: cv };
            return m.v.type;
          }
          e.r = { k: 'var', v: m.v };
          e.lv = true;
          return m.v.type;
        }
        return fail(e, `${name} é uma função: chame-a com ( ).`);
      }
      case 'fns': {
        if (sym.fns.length === 1 && !sym.tmpl.length) {
          e.r = { k: 'fn', f: sym.fns[0]! };
          return ptr(fnType(sym.fns[0]!));
        }
        return fail(e, `${name} é uma função: chame-a com ( ).`);
      }
      case 'host':
        return fail(e, `${name} é uma operação do jogo: chame-a com ( ).`);
      case 'lib':
        if (sym.name === 'cout') {
          needHeader(e, 'cout');
          e.lv = true;
          e.r = { k: 'lib', name: 'cout' };
          return OSTREAM;
        }
        if (sym.name === 'endl') {
          needHeader(e, 'endl');
          return lib('endl');
        }
        if (sym.name === 'nullopt') {
          needHeader(e, 'nullopt');
          e.r = { k: 'lib', name: 'nullopt' };
          return lib('nullopt');
        }
        return fail(e, `${name} é uma função: chame-a com ( ).`);
      default:
        return fail(e, `${name} não é um valor.`);
    }
  }

  function unaryExpr(e: Extract<Expr, { tag: 'unary' }>): Ty {
    const t = unqual(rv(e.x));
    if (t.k === 'class' && e.op !== '&') {
      const r = userOp(e, e.op, [e.x]);
      if (r) return r;
    }
    switch (e.op) {
      case '-':
      case '+':
      case '~':
        if (!isArith(t) || (e.op === '~' && t.k === 'float')) fail(e, `${e.op} precisa de número.`);
        if (!(e.op === '-' && (e.x.tag === 'int' || e.x.tag === 'float'))) enable(e, 'math');
        e.x = coerce(e.x, promote(t), 'init');
        return promote(t);
      case '!':
        e.x = boolCond(e.x);
        enable(e, 'bool');
        return T.bool;
      case '*': {
        if (isLib(t, 'iter')) {
          e.r = { k: 'libop', name: 'it*' };
          e.lv = true;
          return iterElem(t);
        }
        if (isLib(t, 'optional')) {
          e.r = { k: 'libop', name: 'opt*' };
          e.lv = true;
          return e.x.t!.c ? withConst(t.args[0]!) : t.args[0]!;
        }
        if (t.k !== 'ptr') fail(e, `* precisa de ponteiro, recebeu ${typeString(t)}.`);
        const to = (t as Extract<Ty, { k: 'ptr' }>).to;
        if (to.k === 'void') fail(e, 'Não é possível desreferenciar void*.');
        e.lv = true;
        return to;
      }
      case '&': {
        if (e.x.r?.k === 'fn') return ptr(fnType(e.x.r.f));
        if (!e.x.lv) fail(e, '& precisa de uma variável (lvalue).');
        if (e.x.tag === 'name' && e.x.r?.k === 'lib')
          fail(e, 'Endereço de std::cout está fora do perfil.', 'unsupported');
        enable(e, 'list');
        return ptr(e.x.t!);
      }
    }
  }
  const iterElem = (t: Extract<Ty, { k: 'lib' }>): Ty => {
    const c = unqual(t.args[0]!) as Extract<Ty, { k: 'lib' }>;
    const isConst = !!t.args[0]!.c;
    if (c.name === 'map')
      return lib('pair', [withConst(c.args[0]!), isConst ? withConst(c.args[1]!) : c.args[1]!]);
    if (c.name === 'set') return withConst(c.args[0]!);
    if (c.name === 'string') return isConst ? withConst(T.char) : T.char;
    return isConst ? withConst(c.args[0]!) : c.args[0]!;
  };

  function binaryExpr(e: Extract<Expr, { tag: 'binary' }>): Ty {
    const op = e.op;
    const lt = unqual(rv(e.l)),
      rt0 = e.r2.tag === 'list' ? T.braced : unqual(rv(e.r2));
    const rt = rt0;
    // ostream
    if (isLib(lt, 'ostream') && op === '<<') {
      permit(e, 'print');
      if (isLib(rt, 'endl')) {
        e.r = { k: 'libop', name: 'os<<endl' };
        e.lv = true;
        return OSTREAM;
      }
      if (rt.k === 'class') {
        const r = userOp(e, '<<', [e.l, e.r2]);
        if (r) return r;
      }
      if (rt.k === 'enum' && rt.e.scoped)
        fail(e, `${rt.e.name} (enum class) não tem operator<<; converta com static_cast<int>(...).`);
      if (!(isArith(rt) || isStringLike(rt) || rt.k === 'enum' || rt.k === 'ptr' || isLib(rt, 'Value')))
        fail(e, `std::cout não imprime ${typeString(rt)}.`);
      e.r = { k: 'libop', name: 'os<<' };
      e.lv = true;
      return OSTREAM;
    }
    if (lt.k === 'class' || rt.k === 'class') {
      const r = userOp(e, op, [e.l, e.r2]);
      if (r) return r;
    }
    const cmp = ['==', '!=', '<', '>', '<=', '>='].includes(op);
    // biblioteca
    if (isStringLike(lt) && isStringLike(rt) && (isLib(lt, 'string') || isLib(rt, 'string'))) {
      if (op === '+') {
        e.l = coerce(e.l, STRING, 'init');
        e.r2 = coerce(e.r2, STRING, 'init');
        e.r = { k: 'libop', name: 'str+' };
        enable(e, 'math');
        return STRING;
      }
      if (cmp) {
        e.l = coerce(e.l, STRING, 'init');
        e.r2 = coerce(e.r2, STRING, 'init');
        e.r = { k: 'libop', name: 'str' + op };
        enable(e, 'compare');
        return T.bool;
      }
    }
    if (isLib(lt, 'string') && rt.k === 'int' && rt.n === 'char' && op === '+') {
      e.r = { k: 'libop', name: 'str+c' };
      return STRING;
    }
    if (isLib(rt, 'string') && lt.k === 'int' && lt.n === 'char' && op === '+') {
      e.r = { k: 'libop', name: 'c+str' };
      return STRING;
    }
    if (isLib(lt, 'iter') || isLib(rt, 'iter')) {
      if (cmp && same(lt, rt)) {
        e.r = { k: 'libop', name: 'it' + op };
        return T.bool;
      }
      if (isLib(lt, 'iter') && (op === '+' || op === '-') && isInt(rt)) {
        e.r = { k: 'libop', name: 'it' + op + 'n' };
        return lt;
      }
      if (op === '-' && same(lt, rt)) {
        e.r = { k: 'libop', name: 'it-it' };
        return T.long;
      }
      fail(e, `Operação ${op} inválida com iteradores.`);
    }
    if (isLib(lt, 'optional') || isLib(rt, 'optional')) {
      if (op === '==' || op === '!=') {
        const [o, other] = isLib(lt, 'optional') ? [lt, e.r2] : [rt, e.l];
        const ot = unqual(argType(other));
        if (!isLib(ot, 'nullopt')) {
          if (isLib(lt, 'optional')) e.r2 = coerce(e.r2, (o as Extract<Ty, { k: 'lib' }>).args[0]!, 'init');
          else e.l = coerce(e.l, (o as Extract<Ty, { k: 'lib' }>).args[0]!, 'init');
        }
        e.r = { k: 'libop', name: 'opt' + op };
        enable(e, 'compare');
        return T.bool;
      }
      fail(e, `Operação ${op} inválida com std::optional.`);
    }
    if ((isLib(lt, 'pair') || isLib(lt, 'vector') || isLib(lt, 'array')) && same(lt, rt) && cmp) {
      if (!orderable(lt) && op !== '==' && op !== '!=') fail(e, `${typeString(lt)} não tem operator${op}.`);
      e.r = { k: 'libop', name: 'cmp' + op };
      enable(e, 'compare');
      return T.bool;
    }
    if ((lt.k === 'enum' && lt.e.scoped) || (rt.k === 'enum' && rt.k === 'enum' && rt.e.scoped)) {
      if (cmp && same(lt, rt)) {
        enable(e, 'compare');
        return T.bool;
      }
      fail(e, `${typeString(lt.k === 'enum' ? lt : rt)} é enum class: só compara com o mesmo enum.`);
    }
    // ponteiros
    if (
      lt.k === 'ptr' ||
      rt.k === 'ptr' ||
      lt.k === 'nullptr' ||
      rt.k === 'nullptr' ||
      lt.k === 'arr' ||
      rt.k === 'arr'
    ) {
      const lp = lt.k === 'arr' ? ptr(lt.of) : lt,
        rp = rt.k === 'arr' ? ptr(rt.of) : rt;
      if (lt.k === 'arr') e.l = conv(e.l, lp, 'decay');
      if (rt.k === 'arr') e.r2 = conv(e.r2, rp, 'decay');
      if ((op === '+' || op === '-') && lp.k === 'ptr' && isInt(rp)) {
        enable(e, 'list');
        if (isCstr(lp)) e.r = { k: 'libop', name: 'cstr' + op };
        return lp;
      }
      if (op === '+' && rp.k === 'ptr' && isInt(lp)) {
        enable(e, 'list');
        if (isCstr(rp)) fail(e, 'Escreva ponteiro + n.');
        return rp;
      }
      if (op === '-' && lp.k === 'ptr' && rp.k === 'ptr') {
        if (!same(unqual(lp.to), unqual(rp.to))) fail(e, 'Subtração de ponteiros de tipos diferentes.');
        return T.long;
      }
      if (cmp) {
        const ok =
          (lp.k === 'ptr' &&
            rp.k === 'ptr' &&
            (same(unqual(lp.to), unqual(rp.to)) ||
              (lp.to.k === 'class' &&
                rp.to.k === 'class' &&
                (isDerived(lp.to.cls, rp.to.cls) || isDerived(rp.to.cls, lp.to.cls))))) ||
          ((op === '==' || op === '!=') &&
            ((lp.k === 'ptr' && (rp.k === 'nullptr' || isNullLit(e.r2))) ||
              (rp.k === 'ptr' && (lp.k === 'nullptr' || isNullLit(e.l))) ||
              (lp.k === 'nullptr' && rp.k === 'nullptr')));
        if (!ok) fail(e, `Comparação inválida entre ${typeString(lt)} e ${typeString(rt)}.`);
        if (isCstr(lp) && isCstr(rp) && (e.l.tag === 'str' || e.r2.tag === 'str'))
          fail(e, 'Comparar const char* compara endereços; use std::string ou strcmp.');
        enable(e, 'compare');
        return T.bool;
      }
      fail(e, `Operação ${op} inválida com ponteiros.`);
    }
    if (!isArith(lt) || !isArith(rt))
      fail(e, `Operação ${op} inválida entre ${typeString(lt)} e ${typeString(rt)}.`);
    if (['%', '<<', '>>', '&', '|', '^'].includes(op) && (lt.k === 'float' || rt.k === 'float'))
      fail(e, `${op} precisa de inteiros.`);
    const isLit = (x: Expr) => x.tag === 'int' || x.tag === 'float' || x.tag === 'char';
    if (cmp) enable(e, 'compare');
    else if (!(isLit(e.l) && isLit(e.r2))) enable(e, 'math');
    if (op === '<<' || op === '>>') {
      const t = promote(lt);
      e.l = coerce(e.l, t, 'init');
      e.r2 = coerce(e.r2, promote(rt), 'init');
      return t;
    }
    const ct = usual(lt, rt);
    e.l = coerce(e.l, ct, 'init');
    e.r2 = coerce(e.r2, ct, 'init');
    (e as { ct?: Ty }).ct = ct;
    return cmp ? T.bool : ct;
  }

  function assignExpr(e: Extract<Expr, { tag: 'assign' }>): Ty {
    const lt0 = rv(e.l);
    const lt = unqual(lt0);
    const op = e.op;
    enable(e, 'variables');
    if (lt.k === 'class') {
      if (op === '=') {
        const rt = e.r2.tag === 'list' ? T.braced : unqual(rv(e.r2));
        if (lt.cls.copyAssign || (rt.k !== 'braced' && !sameClass(rt, lt.cls) && opLookup('=', lt, rt))) {
          const r = userOp(e, '=', [e.l, e.r2]);
          if (r) return r;
        }
        mustLvalue(e.l, '=');
        if (lt.cls.noCopy) fail(e, `${lt.cls.name} não pode ser copiada (operator= deletado).`);
        e.r2 = coerce(e.r2, lt, 'assign');
        e.lv = true;
        return lt0;
      }
      const r = userOp(e, op, [e.l, e.r2]);
      if (r) return r;
    }
    mustLvalue(e.l, op);
    if (op === '=') {
      if (e.l.t?.k === 'arr') fail(e, 'Arrays não são atribuíveis; copie item por item ou use std::array.');
      e.r2 = coerce(e.r2, lt, 'assign');
      e.lv = true;
      return lt0;
    }
    const rt = unqual(rv(e.r2));
    const bop = op.slice(0, -1);
    if (isLib(lt, 'string') && bop === '+') {
      if (rt.k === 'int' && rt.n === 'char') e.r = { k: 'libop', name: 'str+=c' };
      else {
        e.r2 = coerce(e.r2, STRING, 'init');
        e.r = { k: 'libop', name: 'str+=' };
      }
      e.lv = true;
      enable(e, 'math');
      return lt0;
    }
    if (lt.k === 'ptr' && (bop === '+' || bop === '-') && isInt(rt)) {
      e.r2 = coerce(e.r2, T.long, 'init');
      e.lv = true;
      return lt0;
    }
    if (isLib(lt, 'iter') && (bop === '+' || bop === '-') && isInt(rt)) {
      e.r = { k: 'libop', name: 'it' + bop + '=' };
      e.lv = true;
      return lt0;
    }
    if (!isArith(lt) || !isArith(rt)) fail(e, `${op} precisa de números.`);
    if (['%', '<<', '>>', '&', '|', '^'].includes(bop) && (lt.k === 'float' || rt.k === 'float'))
      fail(e, `${op} precisa de inteiros.`);
    const ct = bop === '<<' || bop === '>>' ? promote(lt) : usual(lt, rt);
    e.r2 = coerce(e.r2, bop === '<<' || bop === '>>' ? promote(rt) : ct, 'init');
    (e as { ct?: Ty }).ct = ct;
    enable(e, 'math');
    e.lv = true;
    return lt0;
  }

  function indexExpr(e: Extract<Expr, { tag: 'index' }>): Ty {
    const t0 = rv(e.x);
    const t = unqual(t0);
    if (t.k === 'class') {
      const r = userOp(e, '[]', [e.x, e.i]);
      if (r) return r;
    }
    enable(e, 'list');
    if (isLib(t, 'map')) {
      if (t0.c)
        fail(e, 'operator[] de std::map insere chaves e não existe em map const; use at() ou find().');
      e.i = coerce(e.i, t.args[0]!, 'init');
      if (!e.x.lv) fail(e, 'Indexe um std::map guardado em variável.');
      e.r = { k: 'libop', name: 'map[]' };
      e.lv = true;
      enable(e, 'dict');
      return t.args[1]!;
    }
    const it = unqual(rv(e.i));
    if (!isInt(it)) fail(e.i, `O índice precisa ser inteiro, recebeu ${typeString(it)}.`);
    e.i = coerce(e.i, T.long, 'init');
    if (isLib(t, 'vector') || isLib(t, 'array') || isLib(t, 'string')) {
      e.r = { k: 'libop', name: 'seq[]' };
      e.lv = true;
      const el = isLib(t, 'string') ? T.char : t.args[0]!;
      return t0.c ? withConst(el) : el;
    }
    if (t.k === 'arr') {
      e.lv = true;
      return t0.c ? withConst(t.of) : t.of;
    }
    if (t.k === 'ptr') {
      if (t.to.k === 'void') fail(e, 'Não é possível indexar void*.');
      e.lv = true;
      if (isCstr(t)) e.r = { k: 'libop', name: 'cstr[]' };
      return t.to;
    }
    return fail(e, `${typeString(t)} não pode ser indexado.`);
  }

  function objectOf(e: Extract<Expr, { tag: 'member' }>): { t: Ty; lv: boolean } {
    const t0 = rv(e.x);
    const t = unqual(t0);
    if (e.arrow) {
      if (isLib(t, 'iter')) {
        e.r = undefined;
        return { t: iterElem(t), lv: true };
      }
      if (isLib(t, 'optional')) return { t: t0.c ? withConst(t.args[0]!) : t.args[0]!, lv: true };
      if (t.k !== 'ptr') {
        if (t.k === 'class' && opLookup('->', t, null))
          fail(e, 'operator-> sobrecarregado está fora do perfil.', 'unsupported');
        fail(e, `-> precisa de ponteiro; use . com ${typeString(t)}.`);
      }
      return { t: (t as Extract<Ty, { k: 'ptr' }>).to, lv: true };
    }
    if (t.k === 'ptr') fail(e, `${exprText(e.x)} é ponteiro: use -> em vez de .`);
    return { t: t0, lv: !!e.x.lv };
  }
  function memberExpr(e: Extract<Expr, { tag: 'member' }>, callee: boolean): Ty {
    const { t: ot } = objectOf(e);
    const o = unqual(ot);
    if (o.k === 'class') {
      const m = classMember(o.cls, e.name);
      if (!m) fail(e, `${o.cls.name} não tem o membro ${e.name}.`);
      if (m.fns) {
        if (!callee) fail(e, `${e.name} é um método: chame-o com ( ).`);
        return T.void;
      }
      if (m.v) {
        e.r = { k: 'var', v: m.v };
        e.lv = true;
        return m.v.type;
      }
      if (!m.f) fail(e, `${e.name} é um tipo.`);
      checkAccess(m.f!.access, m.f!.owner, e, e.name);
      e.r = { k: 'field', f: m.f! };
      e.lv = true;
      enable(e, 'tuple');
      return ot.c ? withConst(m.f!.type) : m.f!.type;
    }
    if (isLib(o, 'pair') && (e.name === 'first' || e.name === 'second')) {
      e.r = { k: 'lib', name: e.name };
      e.lv = true;
      enable(e, 'tuple');
      const el = o.args[e.name === 'first' ? 0 : 1]!;
      return ot.c ? withConst(el) : el;
    }
    if (isLib(o) && callee) return T.void;
    return fail(e, `${typeString(o)} não tem o campo ${e.name}.`);
  }

  function castExpr(e: Extract<Expr, { tag: 'cast' }>): Ty {
    const to = resolveType(e.type);
    const from = unqual(rv(e.x));
    const t = unqual(to);
    if (e.kind === 'dynamic') {
      enable(e, 'def');
      if (t.k === 'ref')
        fail(
          e,
          'dynamic_cast para referência está fora do perfil; use ponteiro e teste nullptr.',
          'unsupported',
        );
      if (t.k !== 'ptr' || t.to.k !== 'class' || from.k !== 'ptr' || from.to.k !== 'class')
        fail(e, 'dynamic_cast precisa de ponteiros para classes.');
      if (
        !(from as Extract<Ty, { k: 'ptr' }>).to.k ||
        !(from as { to: Extract<Ty, { k: 'class' }> }).to.cls.polymorphic
      )
        fail(e, `dynamic_cast precisa de uma classe polimórfica (com método virtual).`);
      e.r = { k: 'libop', name: 'dyncast' };
      return t;
    }
    if (to.k === 'ref') {
      if (!e.x.lv) fail(e, 'Cast para referência precisa de lvalue.');
      if (
        from.k === 'class' &&
        to.to.k === 'class' &&
        (isDerived(to.to.cls, from.cls) || isDerived(from.cls, to.to.cls))
      ) {
        e.lv = true;
        e.r = { k: 'libop', name: 'refcast' };
        return to.to;
      }
      fail(e, 'Cast de referência inválido.');
    }
    if (isArith(t) && (isArith(from) || from.k === 'enum')) {
      e.x = conv(e.x, t, t.k === 'bool' ? 'bool' : 'num');
      return t;
    }
    if (t.k === 'enum' && (isInt(from) || from.k === 'enum')) {
      e.x = conv(e.x, t, 'enum');
      return t;
    }
    if (t.k === 'void') return T.void;
    if (t.k === 'ptr' && from.k === 'ptr') {
      if (
        t.to.k === 'class' &&
        from.to.k === 'class' &&
        (isDerived(t.to.cls, from.to.cls) || isDerived(from.to.cls, t.to.cls))
      ) {
        if (!same(unqual(t.to), unqual(from.to)) && isDerived(t.to.cls, from.to.cls))
          e.r = { k: 'libop', name: 'downcast' };
        return t;
      }
      if (same(unqual(t.to), unqual(from.to))) {
        if (from.to.c && !t.to.c) fail(e, 'Cast removendo const está fora do perfil.', 'unsupported');
        return t;
      }
      if (from.to.k === 'void' || t.to.k === 'void') {
        e.r = { k: 'libop', name: 'voidcast' };
        return t;
      }
      return fail(
        e,
        'Cast entre ponteiros de tipos não relacionados está fora do perfil: a memória do jogo é tipada.',
        'unsupported',
      );
    }
    if (t.k === 'ptr' && (from.k === 'nullptr' || isNullLit(e.x))) return t;
    if (t.k === 'ptr' || from.k === 'ptr')
      fail(e, 'Cast entre ponteiro e inteiro está fora do perfil.', 'unsupported');
    e.x = coerce(e.x, t, 'init');
    return t;
  }

  function constructExpr(e: Extract<Expr, { tag: 'construct' }>): Ty {
    const t = unqual(resolveType(e.type));
    if (t.k === 'ref') fail(e, 'Construção de referência.');
    if (isAuto(t)) fail(e, 'auto(...) não existe.');
    const init: Init = e.brace ? { k: 'brace', items: e.args, eq: false } : { k: 'paren', args: e.args };
    if (isArith(t) || t.k === 'enum' || t.k === 'ptr') {
      if (e.args.length > 1) fail(e, `${typeString(t)}(...) recebe um valor.`);
      if (e.args.length === 1 && !e.brace) {
        const from = unqual(rv(e.args[0]!));
        if (t.k === 'enum' && isInt(from)) e.args[0] = conv(e.args[0]!, t, 'enum');
        else if (isArith(t) && (isArith(from) || from.k === 'enum'))
          e.args[0] = conv(e.args[0]!, t, t.k === 'bool' ? 'bool' : 'num');
        else e.args[0] = coerce(e.args[0]!, t, 'init');
        e.r = { k: 'plan', plan: { k: 'expr', x: e.args[0]! } };
        return t;
      }
    }
    if (t.k === 'class' && t.cls.abstract) fail(e, `${t.cls.name} é abstrata e não pode ser instanciada.`);
    const plan = initPlan(t, init, e, true);
    if (plan.k === 'ctor' && !e.args.length) plan.brace = true;
    e.r = { k: 'plan', plan };
    if (t.k === 'class' && !t.cls.prelude) enable(e, 'tuple');
    return t;
  }

  /** Plano de inicialização de um objeto do tipo t. */
  function initPlan(t: Ty, init: Init, at: Pos, functional = false): Plan {
    if (t.k === 'ref') {
      if ((init.k === 'paren' && init.args.length !== 1) || (init.k === 'brace' && init.items.length !== 1))
        fail(at, 'Referências precisam de exatamente um valor.');
      const x = init.k === 'expr' ? init.x : init.k === 'brace' ? init.items[0]! : init.args[0]!;
      return { k: 'bind', x: coerce(x, t, 'init') };
    }
    const u = unqual(t);
    if (init.k === 'expr') {
      if (u.k === 'arr' && init.x.tag === 'str' && u.of.k === 'int') {
        if (init.x.bytes.length + 1 > u.len) fail(at, 'Texto maior que o array.');
        return { k: 'expr', x: conv(init.x, u, 'strarr') };
      }
      if (u.k === 'arr') fail(at, 'Arrays são inicializados com { ... }.');
      return { k: 'expr', x: coerce(init.x, u, 'init') };
    }
    if (init.k === 'brace') {
      if (u.k === 'class' && !(u.cls.aggregate && !u.cls.ctors.some((c) => !c.isDefault))) {
        const f = pickCtor(u.cls, init.items, at, true, !init.eq);
        return { k: 'ctor', f, cls: u.cls, args: init.items, brace: true };
      }
      if (!init.items.length && (isArith(u) || u.k === 'enum' || u.k === 'ptr')) return { k: 'zero' };
      if (u.k === 'class' && !init.items.length)
        return { k: 'ctor', f: pickCtor(u.cls, [], at, true), cls: u.cls, args: [], brace: true };
      const list: Expr = { ...at, tag: 'list', items: init.items, t: T.braced };
      return { k: 'expr', x: listConv(list as Extract<Expr, { tag: 'list' }>, u) };
    }
    // ( ... )
    const args = init.args;
    if (u.k === 'class') {
      const f = pickCtor(u.cls, args, at, false);
      return { k: 'ctor', f, cls: u.cls, args };
    }
    if (isLib(u)) return libCtor(u, args, at);
    if (!args.length) return functional ? { k: 'zero' } : fail(at, 'Inicialização vazia com ( ).');
    if (args.length > 1) fail(at, `${typeString(u)} recebe um valor.`);
    if (u.k === 'arr') fail(at, 'Arrays são inicializados com { ... }.');
    return { k: 'expr', x: coerce(args[0]!, u, 'init') };
  }
  function defaultPlan(t: Ty, at: Pos, global: boolean): Plan {
    const u = unqual(t);
    if (t.k === 'ref') return fail(at, 'Referência precisa de inicializador.');
    if (u.k === 'class') {
      if (u.cls.abstract) fail(at, `${u.cls.name} é abstrata.`);
      if (!u.cls.complete) fail(at, `${u.cls.name} ainda está incompleta.`);
      const f = pickCtor(u.cls, [], at, false);
      // Armazenamento estático começa zerado: sem construtor do jogador, equivale a T x{}.
      return { k: 'ctor', f, cls: u.cls, args: [], ...(global && !f ? { brace: true } : {}) };
    }
    if (t.c && !isLib(u) && !global) fail(at, 'Variável const precisa de inicializador.');
    if (isLib(u)) {
      if (u.name === 'ostream') fail(at, 'Objetos std::ostream não podem ser criados.');
      return { k: 'lib', name: 'default', args: [] };
    }
    if (u.k === 'arr') {
      const inner = defaultPlan(u.of, at, global);
      return inner.k === 'none'
        ? global
          ? { k: 'zero' }
          : { k: 'none' }
        : { k: 'items', items: [inner], each: true };
    }
    return global ? { k: 'zero' } : { k: 'none' };
  }
  function libCtor(t: Extract<Ty, { k: 'lib' }>, args: Expr[], at: Pos): Plan {
    if (!args.length) return { k: 'lib', name: 'default', args };
    if (args.length === 1 && same(unqual(argType(args[0]!)), t))
      return { k: 'expr', x: coerce(args[0]!, t, 'init') };
    // Construtor por intervalo [first, last) de vector, string ou set com o mesmo tipo de elemento.
    if (args.length === 2 && (t.name === 'vector' || t.name === 'set')) {
      const [f, l] = args.map((x) => unqual(argType(x)));
      const src = isLib(f!, 'iter') && same(f!, l!) ? unqual(f.args[0]!) : null;
      const el =
        src && isLib(src)
          ? src.name === 'string'
            ? T.char
            : ['vector', 'array', 'set'].includes(src.name)
              ? src.args[0]
              : undefined
          : undefined;
      if (el && same(unqual(el), unqual(t.args[0]!))) return { k: 'lib', name: 'range', args };
    }
    switch (t.name) {
      case 'vector':
        args[0] = coerce(args[0]!, T.long, 'arg');
        if (args[1]) args[1] = coerce(args[1], t.args[0]!, 'arg');
        if (args.length > 2) break;
        return { k: 'lib', name: 'vector(n)', args };
      case 'string':
        if (args.length === 1) return { k: 'expr', x: coerce(args[0]!, t, 'init') };
        if (args.length === 2) {
          args[0] = coerce(args[0]!, T.long, 'arg');
          args[1] = coerce(args[1]!, T.char, 'arg');
          return { k: 'lib', name: 'string(n,c)', args };
        }
        break;
      case 'pair':
        if (args.length === 2) {
          args[0] = coerce(args[0]!, t.args[0]!, 'arg');
          args[1] = coerce(args[1]!, t.args[1]!, 'arg');
          return { k: 'lib', name: 'pair', args };
        }
        break;
      case 'optional':
      case 'Value':
        if (args.length === 1) return { k: 'expr', x: coerce(args[0]!, t, 'init') };
        break;
    }
    return fail(at, `Nenhum construtor de ${typeString(t)} recebe esses argumentos.`);
  }

  // ---------- lambdas ----------
  function lambdaExpr(e: Extract<Expr, { tag: 'lambda' }>): Ty {
    enable(e, 'def');
    const generic = e.params.some((p) => p.type.base.k === 'auto');
    const info: LambdaInfo = { id: nextId(), call: null!, captures: [], self: false };
    const explicit = new Map<string, boolean>();
    let all: LambdaCtx['all'] = null;
    for (const c of e.captures) {
      if (c.all) all = c.byRef ? 'ref' : 'val';
      else if (c.self) info.self = true;
      else explicit.set(c.name!, c.byRef);
    }
    if (all && (cx.fn?.owner || cx.lambda?.self) && !cx.fn?.isStatic) info.self = info.self || true;
    const lctx = (outer: Ctx): LambdaCtx => ({ info, depth: 0, all, explicit, self: info.self, outer });
    // capturas explícitas são resolvidas na criação
    for (const [name] of explicit) {
      const r = lookup(name, e);
      if (!r || r.k !== 'var' || r.v.global) fail(e, `${name} não é uma variável local para capturar.`);
    }
    const outer = { ...cx, scopes: cx.scopes.slice() };
    const build = (paramTypes: Ty[] | null): FuncInfo => {
      const decl: FuncDecl = {
        ...e,
        tag: 'func',
        name: 'lambda',
        qual: [],
        ret: e.ret,
        params: generic ? structuredClone(e.params) : e.params,
        body: generic ? structuredClone(e.body) : e.body,
        isConst: false,
        virtual: false,
        override: false,
        final: false,
        pure: false,
        isStatic: false,
        explicit: false,
        isDefault: false,
        isDelete: false,
        inits: [],
        template: null,
        variadic: false,
      };
      const params: Var[] = decl.params.map((p, i) => {
        let t: Ty;
        if (p.type.base.k === 'auto') {
          const a = paramTypes![i]!;
          t = p.type.ops.some((o) => o.k === 'ref')
            ? ref(p.type.isConst ? withConst(a) : a)
            : p.type.isConst
              ? withConst(a)
              : a;
        } else t = within(outer, () => resolveType(p.type));
        return newVar(p.name ?? `#${i}`, t, p);
      });
      const f: FuncInfo = {
        id: nextId(),
        name: 'lambda',
        display: 'lambda',
        owner: null,
        kind: 'fn',
        params,
        ret: e.ret ? within(outer, () => resolveType(e.ret!)) : ({ k: 'void', auto: true } as unknown as Ty),
        body: decl.body,
        decl,
        isConst: true,
        isStatic: false,
        virtual: false,
        pure: false,
        explicit: false,
        access: 'public',
        defaults: params.map(() => null),
        inits: [],
        isDefault: false,
        isDelete: false,
        sig: 'lambda',
        lambda: info,
      };
      const scope = new Map<string, Sym>();
      for (const p of params) scope.set(p.name, { k: 'var', v: p });
      const inner: Ctx = { ...freshCtx(outer.ns, null, f, [scope], outer.prelude), deduced: !e.ret };
      inner.lambda = { ...lctx(outer), depth: 0 };
      within(inner, () => block(decl.body!, false));
      if (isAuto(f.ret)) f.ret = T.void;
      funcs.push(f);
      return f;
    };
    if (generic) {
      (info as LambdaInfo & { build?: (p: Ty[]) => FuncInfo; insts?: Map<string, FuncInfo> }).build = build;
      (info as LambdaInfo & { insts?: Map<string, FuncInfo> }).insts = new Map();
      info.call = null!;
    } else info.call = build(null);
    // capturas explícitas sempre entram, mesmo sem uso
    for (const [name] of explicit) {
      const r = lookup(name, e) as { k: 'var'; v: Var };
      if (!info.captures.some((c) => c.v === r.v)) {
        const byRef = explicit.get(name)!;
        const base = r.v.type.k === 'ref' ? r.v.type.to : r.v.type;
        info.captures.push({ v: r.v, byRef, inner: newVar(name, byRef ? ref(base) : withConst(base), e) });
      }
    }
    return { k: 'lambda', l: info };
  }
  function lambdaCall(info: LambdaInfo, args: Expr[], at: Pos): FuncInfo {
    const g = info as LambdaInfo & { build?: (p: Ty[]) => FuncInfo; insts?: Map<string, FuncInfo> };
    if (!g.build) return info.call;
    const types = args.map((a) => unqual(argType(a)));
    const key = types.map(typeKey).join(',');
    let f = g.insts!.get(key);
    if (!f) {
      f = g.build(types);
      g.insts!.set(key, f);
    }
    if (!info.call) info.call = f;
    void at;
    return f;
  }

  // ---------- chamadas ----------
  function callExpr(e: Extract<Expr, { tag: 'call' }>): Ty {
    const fn = e.fn;
    if (fn.tag === 'member') return methodCall(e, fn);
    if (fn.tag === 'name') {
      const sym = qualified(fn.path, fn, fn.global ?? false);
      const last = fn.path.at(-1)!;
      const name = fn.path.map((p) => p.name).join('::');
      if (!sym) {
        if (LIB_OUTSIDE[last.name]) fail(fn, LIB_OUTSIDE[last.name]!, 'unsupported');
        if (fn.path.length === 2 && fn.path[0]!.name === 'std')
          fail(fn, `std::${last.name} não existe no C++ do jogo.`, 'unsupported');
        if (stdNs.scope.has(last.name)) fail(fn, `${last.name} precisa de std:: (ou using namespace std;).`);
        if (signatures[last.name]) fail(fn, `A operação ${last.name}() não existe neste momento.`, 'locked');
        return fail(fn, `${name} não foi declarada.`);
      }
      if (sym.k === 'fns' || (sym.k === 'member' && (sym.m.fns || (sym.cls && templates.get(sym.m.owner))))) {
        const explicit = last.args ? targTypes(last.args) : null;
        if (sym.k === 'fns') {
          const f = pick(sym.fns, e.args, e, name, null, true, sym.tmpl, explicit);
          if (f.owner && !f.isStatic && f.kind !== 'fn') fail(e, `${name} precisa de um objeto.`);
          return userCall(e, f, false, 'none');
        }
        const m = sym.m;
        const fnCtx = cx.lambda ? cx.lambda.outer.fn : cx.fn;
        const inMember = !!fnCtx?.owner && !fnCtx.isStatic && isDerived(fnCtx.owner, m.owner);
        const selfT: Ty = { k: 'class', cls: fnCtx?.owner ?? m.owner };
        const tm = (templates.get(m.owner) ?? []).filter((t) => t.decl.name === last.name);
        const f = pick(
          m.fns ?? [],
          e.args,
          e,
          last.name,
          inMember ? { t: fnCtx!.isConst ? withConst(selfT) : selfT, lv: true } : null,
          true,
          tm,
          explicit,
        );
        if (!f.isStatic && !inMember) fail(e, `${last.name} precisa de um objeto.`);
        if (cx.lambda && !f.isStatic && !cx.lambda.self)
          fail(e, `Capture this para chamar ${last.name} na lambda.`);
        const qualifiedCall = fn.path.length > 1;
        return userCall(e, f, f.virtual && !qualifiedCall, f.isStatic ? 'none' : 'this');
      }
      if (sym.k === 'host') return hostCall(e, sym.name);
      if (sym.k === 'lib') {
        if (
          fn.path.length === 1 &&
          stdNs.scope.get(sym.name) === sym &&
          !cx.ns.uses.includes(stdNs) &&
          !globalNs.uses.includes(stdNs) &&
          !cx.prelude
        )
          fail(fn, `${sym.name} precisa de std::.`);
        return libCall(e, sym.name, last.args ? targTypes(last.args) : null);
      }
      if (sym.k === 'type' || sym.k === 'tcls') fail(fn, `Tipo ${name} usado como função.`);
    }
    // chamada de valor: lambda, ponteiro de função, objeto com operator()
    const t = unqual(rv(fn));
    if (t.k === 'lambda') {
      const f = lambdaCall(t.l, e.args, e);
      pickFixed(f, e.args, e, 'lambda');
      e.r = { k: 'callv' };
      (e as { lam?: FuncInfo }).lam = f;
      return retType(f, e);
    }
    if (t.k === 'ptr' && t.to.k === 'fn') {
      const ft = t.to;
      if (e.args.length !== ft.params.length) fail(e, `A função espera ${ft.params.length} argumento(s).`);
      e.args.forEach((a, i) => (e.args[i] = coerce(a, ft.params[i]!, 'arg')));
      e.r = { k: 'callv' };
      if (ft.ret.k === 'ref') {
        e.lv = true;
        return ft.ret.to;
      }
      return ft.ret;
    }
    if (t.k === 'class') {
      const r = userOp(e, '()', [fn, ...e.args]);
      if (r) {
        const spliced = [fn, ...e.args];
        void spliced;
        return r;
      }
    }
    return fail(e, `${typeString(t)} não pode ser chamado.`);
  }
  function pickFixed(f: FuncInfo, args: Expr[], at: Pos, name: string) {
    if (args.length > f.params.length || args.length < minArgs(f))
      fail(at, `${name} espera ${f.params.length} argumento(s).`);
    args.forEach((a, i) => (args[i] = coerce(a, f.params[i]!.type, 'arg')));
  }
  function userCall(
    e: Extract<Expr, { tag: 'call' }>,
    f: FuncInfo,
    virt: boolean,
    self: 'none' | 'this' | 'obj' | 'ptr',
  ): Ty {
    e.r = { k: 'call', f, virt, self };
    if (cx.fn && f === cx.fn && !cx.prelude) enable(e, 'recursion');
    return retType(f, e);
  }
  function methodCall(e: Extract<Expr, { tag: 'call' }>, fn: Extract<Expr, { tag: 'member' }>): Ty {
    const { t: ot, lv } = objectOf(fn);
    const o = unqual(ot);
    if (o.k === 'class') {
      const m = classMember(o.cls, fn.name);
      const tm = (templates.get(m?.owner ?? o.cls) ?? []).filter((t) => t.decl.name === fn.name);
      if (!m?.fns && !tm.length)
        fail(
          fn,
          m ? `${fn.name} não é um método de ${o.cls.name}.` : `${o.cls.name} não tem o método ${fn.name}.`,
        );
      const f = pick(
        m?.fns ?? [],
        e.args,
        e,
        fn.name,
        { t: ot, lv },
        true,
        tm,
        fn.targs ? targTypes(fn.targs) : null,
      );
      if (!fn.arrow && !fn.x.lv) fn.x = conv(fn.x, ref(withConst(ot)), 'tmp');
      if (!o.cls.prelude) enable(e, 'tuple');
      return userCall(e, f, f.virtual, fn.arrow ? 'ptr' : 'obj');
    }
    if (isLib(o)) return libMethod(e, fn, o, ot);
    return fail(fn, `${typeString(o)} não tem métodos.`);
  }

  function hostCall(e: Extract<Expr, { tag: 'call' }>, name: string): Ty {
    permit(e, name);
    const sigs = signatures[name] ?? [];
    let chosen: JavaHostSignature | null = null,
      best = Infinity;
    for (const s of sigs) {
      if (s.params.length !== e.args.length) continue;
      let total = 0;
      let ok = true;
      s.params.forEach((p, i) => {
        const r = rank(e.args[i]!, apiTy(p, 'param', enums));
        if (r === null) ok = false;
        else total += r;
      });
      if (ok && total < best) {
        best = total;
        chosen = s;
      }
    }
    if (!chosen) {
      const forms = sigs
        .map((s) => `${name}(${s.params.map((p) => typeString(apiTy(p, 'param', enums))).join(', ')})`)
        .join(' ou ');
      return fail(e, `${name} espera ${forms || 'outros argumentos'}.`);
    }
    const params = chosen.params.map((p) => apiTy(p, 'param', enums));
    e.args.forEach((a, i) => (e.args[i] = coerce(a, params[i]!, 'arg')));
    const result = apiTy(chosen.result, 'result', enums, name);
    e.r = {
      k: 'host',
      name,
      params,
      java: [...chosen.params],
      result: chosen.result,
      opt: isLib(result, 'optional'),
    };
    return result;
  }

  /** Comparador: lambda, ponteiro de função ou objeto função recebendo (T, T). */
  function callable(x: Expr, args: Ty[], want: Ty | null, at: Pos): Expr {
    const t = unqual(rv(x));
    const probes = args.map((a): Expr => ({ ...at, tag: 'int', raw: '0', t: a, lv: true }));
    let ret: Ty;
    if (t.k === 'lambda') {
      const f = lambdaCall(t.l, probes, at);
      pickFixed(f, probes, at, 'lambda');
      ret = f.ret.k === 'ref' ? f.ret.to : f.ret;
      (x as { call?: FuncInfo }).call = f;
    } else if (t.k === 'ptr' && t.to.k === 'fn') {
      if (t.to.params.length !== args.length)
        fail(at, `A função passada espera ${t.to.params.length} argumento(s).`);
      ret = t.to.ret;
    } else if (x.r?.k === 'fn') {
      const f = x.r.f;
      pickFixed(f, probes, at, f.name);
      ret = f.ret;
    } else if (t.k === 'class') {
      const ops = opLookup('()', t, null);
      if (!ops) fail(at, `${t.cls.name} não tem operator().`);
      const f = pick(ops!, probes, at, 'operator()', { t: withConst(t), lv: true });
      ret = f.ret;
      (x as { call?: FuncInfo }).call = f;
    } else return fail(at, `${typeString(t)} não pode ser chamado.`);
    if (want && rank({ ...at, tag: 'int', raw: '0', t: ret }, want) === null)
      fail(at, `A função passada precisa devolver ${typeString(want)}.`);
    return x;
  }
  const seqElem = (t: Ty): Ty | null => {
    const u = unqual(t);
    if (isLib(u, 'iter')) return unqual(iterElem(u));
    if (u.k === 'ptr') return unqual(u.to);
    return null;
  };
  function libCall(e: Extract<Expr, { tag: 'call' }>, name: string, targs: (Ty | number)[] | null): Ty {
    needHeader(e, name);
    const a = e.args;
    const argc = (n: number, m = n) => {
      if (a.length < n || a.length > m)
        fail(e, `${name} espera ${n === m ? n : `${n} a ${m}`} argumento(s).`);
    };
    const r = (n: string) => (e.r = { k: 'lib', name: n });
    const range2 = () => {
      const t0 = rv(a[0]!),
        t1 = rv(a[1]!);
      if (!same(unqual(t0), unqual(t1))) fail(e, `${name} precisa de dois iteradores do mesmo tipo.`);
      const el = seqElem(t0);
      if (!el) fail(e, `${name} precisa de iteradores (begin() e end()) ou ponteiros.`);
      return el!;
    };
    switch (name) {
      case 'sort':
      case 'reverse':
      case 'min_element':
      case 'max_element': {
        argc(2, name === 'reverse' ? 2 : 3);
        const el = range2();
        if (unqual(rv(a[0]!)).k === 'lib' && isLib(unqual(a[0]!.t!), 'iter')) {
          const c = unqual((unqual(a[0]!.t!) as Extract<Ty, { k: 'lib' }>).args[0]!);
          if (isLib(c, 'map') || isLib(c, 'set'))
            fail(e, `${name} precisa de acesso aleatório (vector, array, string).`);
        }
        if (a[2]) callable(a[2], [withConst(el), withConst(el)], T.bool, e);
        else if (name !== 'reverse' && !orderable(el)) fail(e, `${typeString(el)} não tem operator<.`);
        if (name !== 'reverse' && el.k === 'class' && !a[2]) {
          (e as { less?: FuncInfo }).less = lessPick(el, e);
        }
        enable(e, 'list');
        r(name);
        return name === 'sort' || name === 'reverse' ? T.void : unqual(a[0]!.t!);
      }
      case 'fill':
      case 'find':
      case 'count': {
        argc(3);
        const el = range2();
        a[2] = coerce(a[2]!, withConst(el), 'arg');
        enable(e, 'list');
        r(name);
        return name === 'fill' ? T.void : name === 'find' ? unqual(a[0]!.t!) : T.long;
      }
      case 'find_if':
      case 'count_if':
      case 'any_of':
      case 'all_of':
      case 'none_of': {
        argc(3);
        const el = range2();
        callable(a[2]!, [withConst(el)], T.bool, e);
        enable(e, 'list');
        r(name);
        return name === 'find_if' ? unqual(a[0]!.t!) : name === 'count_if' ? T.long : T.bool;
      }
      case 'accumulate': {
        argc(3, 4);
        const el = range2();
        const acc = unqual(rv(a[2]!));
        if (a[3]) callable(a[3], [acc, withConst(el)], acc, e);
        else if (!(isArith(acc) && isArith(el)) && !(isLib(acc, 'string') && isStringLike(el)))
          fail(e, `accumulate não soma ${typeString(el)} em ${typeString(acc)}.`);
        enable(e, 'list');
        r(name);
        return acc;
      }
      case 'min':
      case 'max': {
        if (a.length === 1 && a[0]!.tag === 'list') {
          const items = a[0]!.items;
          if (!items.length) fail(e, `${name}({}) precisa de itens.`);
          const t = unqual(rv(items[0]!));
          items.forEach((x, i) => {
            if (!same(unqual(rv(x)), t))
              fail(x, `std::${name} com tipos diferentes (${typeString(t)} e ${typeString(unqual(x.t!))}).`);
            items[i] = coerce(x, t, 'arg');
          });
          r(name + '{}');
          return t;
        }
        argc(2, 3);
        let t = targs?.[0] as Ty | undefined;
        const lt = unqual(rv(a[0]!)),
          rt = unqual(rv(a[1]!));
        if (!t) {
          if (!same(lt, rt))
            fail(
              e,
              `std::${name} com tipos diferentes (${typeString(lt)} e ${typeString(rt)}); use std::${name}<${typeString(usual(lt.k === 'enum' ? T.int : lt, rt.k === 'enum' ? T.int : rt))}>(...).`,
            );
          t = lt;
        }
        a[0] = coerce(a[0]!, t, 'arg');
        a[1] = coerce(a[1]!, t, 'arg');
        if (a[2]) callable(a[2], [withConst(t), withConst(t)], T.bool, e);
        else if (!orderable(t)) fail(e, `${typeString(t)} não tem operator<.`);
        if (!a[2] && t.k === 'class') {
          (e as { less?: FuncInfo }).less = lessPick(t, e);
        }
        r(name);
        return t;
      }
      case 'swap': {
        argc(2);
        const lt = rv(a[0]!),
          rt = rv(a[1]!);
        mustLvalue(a[0]!, 'swap');
        mustLvalue(a[1]!, 'swap');
        if (!same(unqual(lt), unqual(rt))) fail(e, 'swap precisa de dois valores do mesmo tipo.');
        r(name);
        return T.void;
      }
      case 'to_string': {
        argc(1);
        const t = unqual(rv(a[0]!));
        if (!isArith(t)) fail(e, 'to_string recebe um número.');
        a[0] = coerce(
          a[0]!,
          t.k === 'float'
            ? T.double
            : t.k === 'bool' || (t.k === 'int' && range(t.n)[1] < 2 ** 31)
              ? T.int
              : t,
          'arg',
        );
        r(name);
        return STRING;
      }
      case 'stoi':
      case 'stol':
      case 'stod':
        argc(1);
        a[0] = coerce(a[0]!, ref(withConst(STRING)), 'arg');
        r(name);
        return name === 'stoi' ? T.int : name === 'stol' ? T.long : T.double;
      case 'abs':
      case 'fabs': {
        argc(1);
        const t = unqual(rv(a[0]!));
        if (!isArith(t)) fail(e, `${name} recebe um número.`);
        const rt = name === 'fabs' ? T.double : t.k === 'float' ? t : promote(t);
        a[0] = coerce(a[0]!, rt, 'arg');
        r(name);
        return rt;
      }
      case 'sqrt':
      case 'floor':
      case 'ceil':
      case 'round':
        argc(1);
        a[0] = coerce(a[0]!, T.double, 'arg');
        r(name);
        enable(e, 'math');
        return T.double;
      case 'pow':
        argc(2);
        a[0] = coerce(a[0]!, T.double, 'arg');
        a[1] = coerce(a[1]!, T.double, 'arg');
        r(name);
        enable(e, 'math');
        return T.double;
      case 'make_pair': {
        argc(2);
        const decay = (t: Ty): Ty => {
          const u = unqual(t);
          return u.k === 'arr' ? ptr(u.of) : u;
        };
        const lt = decay(rv(a[0]!)),
          rt = decay(rv(a[1]!));
        a[0] = coerce(a[0]!, lt, 'arg');
        a[1] = coerce(a[1]!, rt, 'arg');
        r('pair');
        enable(e, 'tuple');
        return lib('pair', [lt, rt]);
      }
      case 'strlen':
        argc(1);
        a[0] = coerce(a[0]!, cstr(), 'arg');
        r(name);
        return T.ulong;
      case 'strcmp':
        argc(2);
        a[0] = coerce(a[0]!, cstr(), 'arg');
        a[1] = coerce(a[1]!, cstr(), 'arg');
        r(name);
        return T.int;
      case 'assert':
        if (!headers.has('cassert')) fail(e, 'assert requer #include <cassert>.');
        argc(1);
        a[0] = boolCond(a[0]!);
        enable(e, 'exceptions');
        r(name);
        (e as { text?: string }).text = exprText(a[0]!);
        return T.void;
      case 'printf':
        return printfCall(e);
    }
    return fail(e, `${name} não pode ser chamada assim.`);
  }
  function printfCall(e: Extract<Expr, { tag: 'call' }>): Ty {
    const a = e.args;
    if (!a.length || a[0]!.tag !== 'str') fail(e, 'printf precisa de um formato literal entre aspas.');
    const pieces = splitFormat((a[0] as Extract<Expr, { tag: 'str' }>).bytes);
    const specs = pieces.filter((p): p is Spec => !Array.isArray(p));
    a[0] = coerce(a[0]!, cstr(), 'arg');
    const want: string[] = [];
    for (const s of specs) {
      if (s.width === '*') want.push('int');
      if (s.prec === '*') want.push('int');
      if ('diouxXc'.includes(s.conv))
        want.push(['l', 'll', 'z', 't', 'j'].includes(s.length) ? 'long' : 'int');
      else if ('fFeEgG'.includes(s.conv)) want.push('double');
      else if (s.conv === 's') want.push('str');
      else if (s.conv === 'p') want.push('ptr');
      else fail(e, `Conversão %${s.conv} fora do perfil.`, 'unsupported');
    }
    if (a.length - 1 !== want.length)
      fail(e, `O formato pede ${want.length} argumento(s), recebeu ${a.length - 1}.`);
    want.forEach((w, i) => {
      const x = a[i + 1]!;
      const t = unqual(rv(x));
      const bad = () =>
        fail(
          x,
          `${['int', 'long'].includes(w) ? `%d espera ${w}` : w === 'double' ? '%f espera double' : w === 'str' ? '%s espera const char*' : '%p espera ponteiro'}, recebeu ${typeString(t)}${isLib(t, 'string') ? ' (use .c_str())' : ''}.`,
        );
      if (w === 'int' || w === 'long') {
        if (!isInt(t) && !(t.k === 'enum' && !t.e.scoped)) bad();
        const p = promote(t);
        if ((w === 'long') !== (p.k === 'int' && range(p.n)[1] > 2 ** 32)) bad();
        a[i + 1] = coerce(x, p, 'arg');
      } else if (w === 'double') {
        if (t.k !== 'float') bad();
        a[i + 1] = coerce(x, T.double, 'arg');
      } else if (w === 'str') {
        if (!isCstr(t) && !(t.k === 'arr' && t.of.k === 'int')) bad();
        if (t.k === 'arr') a[i + 1] = conv(x, cstr(), 'arrstr');
      } else if (t.k !== 'ptr' && t.k !== 'nullptr') bad();
    });
    e.r = { k: 'lib', name: 'printf' };
    return T.int;
  }
  function libMethod(
    e: Extract<Expr, { tag: 'call' }>,
    fn: Extract<Expr, { tag: 'member' }>,
    o: Extract<Ty, { k: 'lib' }>,
    ot: Ty,
  ): Ty {
    const a = e.args;
    const name = fn.name;
    const isConst = !!ot.c;
    const argc = (n: number, m = n) => {
      if (a.length < n || a.length > m)
        fail(e, `${name} espera ${n === m ? n : `${n} a ${m}`} argumento(s).`);
    };
    const mut = () => {
      if (isConst) fail(e, `${name} modifica o objeto e não pode ser chamado num ${typeString(o)} const.`);
      if (!fn.arrow && !fn.x.lv) fail(e, `${name} precisa de um objeto guardado em variável.`);
    };
    const r = (n: string, t: Ty, lv = false) => {
      e.r = { k: 'lib', name: `${o.name}.${n}` };
      if (lv) e.lv = true;
      if (!fn.arrow && !fn.x.lv) fn.x = conv(fn.x, ref(withConst(ot)), 'tmp');
      return t;
    };
    const elem = o.args[0] ?? T.char;
    const cel = isConst ? withConst(elem) : elem;
    const iter = lib('iter', [ot.c ? withConst(o) : o]);
    switch (o.name) {
      case 'string':
        switch (name) {
          case 'size':
          case 'length':
            argc(0);
            return r('size', T.ulong);
          case 'empty':
            argc(0);
            return r('empty', T.bool);
          case 'clear':
          case 'pop_back':
            argc(0);
            mut();
            return r(name, T.void);
          case 'push_back':
            argc(1);
            mut();
            a[0] = coerce(a[0]!, T.char, 'arg');
            return r(name, T.void);
          case 'append':
            argc(1);
            mut();
            a[0] = coerce(a[0]!, STRING, 'arg');
            return r(name, STRING, true);
          case 'front':
          case 'back':
          case 'at':
            argc(name === 'at' ? 1 : 0);
            if (a[0]) a[0] = coerce(a[0], T.long, 'arg');
            return r(name, isConst ? withConst(T.char) : T.char, true);
          case 'substr':
            argc(0, 2);
            a.forEach((x, i) => (a[i] = coerce(x, T.long, 'arg')));
            return r(name, STRING);
          case 'find':
          case 'rfind': {
            argc(1, 2);
            const t = unqual(rv(a[0]!));
            if (t.k === 'int' && t.n === 'char') r(name + 'c', T.ulong);
            else {
              a[0] = coerce(a[0]!, STRING, 'arg');
              r(name, T.ulong);
            }
            if (a[1]) a[1] = coerce(a[1], T.long, 'arg');
            return T.ulong;
          }
          case 'c_str':
          case 'data':
            argc(0);
            return r('c_str', cstr());
          case 'begin':
          case 'end':
            argc(0);
            return r(name, iter);
        }
        break;
      case 'vector':
      case 'array':
        switch (name) {
          case 'size':
            argc(0);
            return r('size', T.ulong);
          case 'empty':
            argc(0);
            return r('empty', T.bool);
          case 'capacity':
            argc(0);
            if (o.name === 'array') break;
            return r('size', T.ulong);
          case 'clear':
          case 'pop_back':
            if (o.name === 'array') break;
            argc(0);
            mut();
            return r(name, T.void);
          case 'push_back':
            if (o.name === 'array') break;
            argc(1);
            mut();
            a[0] = coerce(a[0]!, withConst(elem), 'arg');
            enable(e, 'list');
            return r(name, T.void);
          case 'emplace_back': {
            if (o.name === 'array') break;
            mut();
            const plan =
              elem.k === 'class' || isLib(elem)
                ? initPlan(elem, { k: 'paren', args: a }, e)
                : initPlan(
                    elem,
                    a.length ? { k: 'expr', x: a[0]! } : { k: 'brace', items: [], eq: false },
                    e,
                  );
            if (elem.k !== 'class' && a.length > 1) fail(e, 'emplace_back recebe um valor.');
            e.r = { k: 'lib', name: 'vector.emplace_back' };
            (e as { plan?: Plan }).plan = plan;
            enable(e, 'list');
            return T.void;
          }
          case 'front':
          case 'back':
          case 'at':
            argc(name === 'at' ? 1 : 0);
            if (a[0]) a[0] = coerce(a[0], T.long, 'arg');
            return r(name, cel, true);
          case 'begin':
          case 'end':
            argc(0);
            return r(name, iter);
          case 'resize':
            if (o.name === 'array') break;
            argc(1, 2);
            mut();
            a[0] = coerce(a[0]!, T.long, 'arg');
            if (a[1]) a[1] = coerce(a[1], withConst(elem), 'arg');
            return r(name, T.void);
          case 'reserve':
            if (o.name === 'array') break;
            argc(1);
            a[0] = coerce(a[0]!, T.long, 'arg');
            return r(name, T.void);
          case 'insert':
            if (o.name === 'array') break;
            argc(2);
            mut();
            a[0] = coerce(a[0]!, lib('iter', [o]), 'arg');
            a[1] = coerce(a[1]!, withConst(elem), 'arg');
            return r(name, lib('iter', [o]));
          case 'erase':
            if (o.name === 'array') break;
            argc(1, 2);
            mut();
            a.forEach((x, i) => (a[i] = coerce(x, lib('iter', [o]), 'arg')));
            return r(name, lib('iter', [o]));
          case 'fill':
            if (o.name !== 'array') break;
            argc(1);
            mut();
            a[0] = coerce(a[0]!, withConst(elem), 'arg');
            return r(name, T.void);
        }
        break;
      case 'map':
      case 'set': {
        const key = o.args[0]!;
        enable(e, o.name === 'map' ? 'dict' : 'set');
        switch (name) {
          case 'size':
            argc(0);
            return r('size', T.ulong);
          case 'empty':
            argc(0);
            return r('empty', T.bool);
          case 'clear':
            argc(0);
            mut();
            return r(name, T.void);
          case 'count':
            argc(1);
            a[0] = coerce(a[0]!, withConst(key), 'arg');
            return r(name, T.ulong);
          case 'find':
            argc(1);
            a[0] = coerce(a[0]!, withConst(key), 'arg');
            return r(name, iter);
          case 'begin':
          case 'end':
            argc(0);
            return r(name, iter);
          case 'at':
            if (o.name === 'set') break;
            argc(1);
            a[0] = coerce(a[0]!, withConst(key), 'arg');
            return r(name, isConst ? withConst(o.args[1]!) : o.args[1]!, true);
          case 'erase': {
            argc(1);
            mut();
            const t = unqual(rv(a[0]!));
            if (isLib(t, 'iter')) {
              a[0] = coerce(a[0]!, lib('iter', [o]), 'arg');
              return r('eraseit', lib('iter', [o]));
            }
            a[0] = coerce(a[0]!, withConst(key), 'arg');
            return r(name, T.ulong);
          }
          case 'insert': {
            argc(1);
            mut();
            const item = o.name === 'map' ? lib('pair', [key, o.args[1]!]) : key;
            a[0] = coerce(a[0]!, item, 'arg');
            return r(name, lib('pair', [lib('iter', [o]), T.bool]));
          }
          case 'contains':
            return fail(e, 'contains é C++20; use count(chave) > 0.', 'unsupported');
        }
        break;
      }
      case 'optional':
        switch (name) {
          case 'has_value':
            argc(0);
            return r(name, T.bool);
          case 'value':
            argc(0);
            return r(name, cel, true);
          case 'value_or':
            argc(1);
            a[0] = coerce(a[0]!, elem, 'arg');
            return r(name, elem);
          case 'reset':
            argc(0);
            mut();
            return r(name, T.void);
        }
        break;
      case 'Value': {
        const bools = [
          'is_null',
          'is_bool',
          'is_int',
          'is_double',
          'is_string',
          'is_enum',
          'is_list',
          'is_map',
        ];
        if (bools.includes(name)) {
          argc(0);
          return r(name, T.bool);
        }
        const outs: Record<string, Ty> = {
          as_bool: T.bool,
          as_int: T.int,
          as_long: T.long,
          as_double: T.double,
          as_string: STRING,
          enum_name: STRING,
          as_list: lib('vector', [VALUE]),
          as_map: lib('map', [STRING, VALUE]),
        };
        if (outs[name]) {
          argc(0);
          return r(name, outs[name]!);
        }
        break;
      }
    }
    if (o.name === 'map' && ['emplace', 'try_emplace', 'insert_or_assign'].includes(name))
      fail(e, `${name} está fora do perfil; use m[chave] = valor.`, 'unsupported');
    return fail(fn, `${typeString(o)} não tem o método ${name} no C++ do jogo.`);
  }

  // ---------- comandos ----------
  function deduceAuto(t: Ty, init: Init | null, at: Pos): Ty {
    if (!init) return fail(at, 'auto precisa de inicializador.');
    const x =
      init.k === 'expr'
        ? init.x
        : init.k === 'paren' && init.args.length === 1
          ? init.args[0]!
          : init.k === 'brace' && init.items.length === 1 && !init.eq
            ? init.items[0]!
            : null;
    if (!x)
      return fail(
        at,
        'auto precisa de um único valor (listas {a, b} viram initializer_list, fora do perfil).',
      );
    const it = rv(x);
    if (it.k === 'braced') fail(at, 'auto com lista entre chaves está fora do perfil.', 'unsupported');
    if (it.k === 'nullptr') fail(at, 'auto com nullptr deduz nullptr_t; declare o tipo do ponteiro.');
    const build = (pattern: Ty, actual: Ty): Ty => {
      if (isAuto(pattern)) {
        let u = unqual(actual);
        if (u.k === 'arr') u = ptr(u.of);
        return pattern.c ? withConst(u) : u;
      }
      if (pattern.k === 'ref') {
        if (!x.lv && !pattern.to.c)
          fail(at, 'auto& precisa de uma variável (lvalue); use const auto& ou auto.');
        const inner = isAuto(pattern.to)
          ? pattern.to.c
            ? withConst(actual)
            : actual
          : build(pattern.to, actual);
        return ref(inner);
      }
      if (pattern.k === 'ptr') {
        const u = unqual(actual);
        if (u.k !== 'ptr') fail(at, 'auto* precisa de um ponteiro.');
        return ptr(build(pattern.to, (u as Extract<Ty, { k: 'ptr' }>).to));
      }
      return pattern;
    };
    return build(t, it);
  }
  function varDecl(d: VarDecl, global: boolean) {
    let t = resolveType(d.type, true);
    if (d.binding) return bindingDecl(d, t, global);
    t = arrayOf(t, d.dims, d, d.init);
    if (autoOf(t)) t = deduceAuto(t, d.init, d);
    if (t.k === 'void') fail(d, 'Variável void não existe.');
    if (t.k === 'class' && !t.cls.complete) fail(d, `${t.cls.name} ainda está incompleta.`);
    if (t.k === 'class' && t.cls.abstract) fail(d, `${t.cls.name} é abstrata e não pode ser instanciada.`);
    if (d.constexpr) t = withConst(t);
    const v = newVar(d.name, t, d, global || d.isStatic);
    if (d.isStatic && !global) v.staticLocal = true;
    const plan = d.init ? initPlan(t, d.init, d) : defaultPlan(t, d, global || d.isStatic);
    (d as VarDecl & { plan?: Plan }).plan = plan;
    if (t.c && (isIntegral(t) || t.k === 'enum') && plan.k === 'expr') {
      const cv = tryConst(plan.x);
      if (cv !== undefined) (v as Var & { cv?: number }).cv = cv;
      else if (d.constexpr) fail(d, 'constexpr precisa de valor constante.');
    }
    d.v = v;
    declare(d.name, { k: 'var', v }, d);
    if (global || d.isStatic) globals.push(d);
    if (!global) enable(d, 'variables');
    if (t.k === 'arr' || isLib(t, 'vector') || isLib(t, 'array')) enable(d, 'list');
    if (isLib(t, 'map')) enable(d, 'dict');
    if (isLib(t, 'set')) enable(d, 'set');
  }
  function bindingDecl(d: VarDecl, pattern: Ty, global: boolean) {
    enable(d, 'tuple');
    if (global) fail(d, 'Vínculo estruturado global está fora do perfil.', 'unsupported');
    const t = deduceAuto(pattern, d.init, d);
    const whole = newVar(`[${d.binding!.join(', ')}]`, t, d);
    (d as VarDecl & { plan?: Plan }).plan = initPlan(t, d.init!, d);
    d.v = whole;
    const u = unqual(t.k === 'ref' ? t.to : t);
    const parts = bindingParts(u, d.binding!.length, d);
    const isRef = t.k === 'ref';
    (d as VarDecl & { parts?: Var[] }).parts = d.binding!.map((n, i) => {
      const pt = parts[i]!;
      const v = newVar(n, ref(t.c || (isRef && t.to.c) ? withConst(pt) : pt), d);
      declare(n, { k: 'var', v }, d);
      return v;
    });
  }
  function bindingParts(u: Ty, n: number, at: Pos): Ty[] {
    if (isLib(u, 'pair')) {
      if (n !== 2) fail(at, 'Um std::pair tem 2 partes.');
      return u.args;
    }
    if (u.k === 'class' && u.cls.aggregate) {
      const pub = u.cls.fields;
      if (pub.length !== n) fail(at, `${u.cls.name} tem ${pub.length} campos.`);
      return pub.map((f) => f.type);
    }
    if (isLib(u, 'array')) {
      if (u.n !== n) fail(at, `O std::array tem ${u.n} itens.`);
      return Array.from({ length: n }, () => u.args[0]!);
    }
    if (u.k === 'arr') {
      if (u.len !== n) fail(at, `O array tem ${u.len} itens.`);
      return Array.from({ length: n }, () => u.of);
    }
    return fail(at, `Vínculo estruturado não decompõe ${typeString(u)}.`);
  }
  function block(b: Block, scoped = true) {
    if (scoped) push();
    for (const st of b.body) stmt(st);
    if (scoped) pop();
  }
  function stmt(st: Stmt): void {
    switch (st.tag) {
      case 'block':
        return block(st);
      case 'decl':
        for (const d of st.vars) varDecl(d, false);
        return;
      case 'expr':
        expr(st.x);
        if (st.x.t?.k === 'braced') fail(st, 'Lista entre chaves solta.');
        return;
      case 'empty':
        return;
      case 'if':
        enable(st, 'if');
        st.c = boolCond(st.c);
        push();
        stmt(st.a);
        pop();
        if (st.b) {
          enable(st.b, 'else');
          push();
          stmt(st.b);
          pop();
        }
        return;
      case 'while':
        enable(st, 'while');
        st.c = boolCond(st.c);
        loop(() => stmt(st.body));
        return;
      case 'do':
        enable(st, 'while');
        loop(() => stmt(st.body));
        st.c = boolCond(st.c);
        return;
      case 'for':
        enable(st, 'for');
        if (st.init?.tag === 'decl' && st.init.vars.length === 1) counting.add(st.init.vars[0]!);
        if (st.c?.tag === 'binary' && ['==', '!=', '<', '<=', '>', '>='].includes(st.c.op))
          counting.add(st.c);
        if (st.step && (st.step.tag === 'incdec' || st.step.tag === 'assign')) counting.add(st.step);
        push();
        if (st.init) stmt(st.init);
        if (st.init?.tag === 'decl' && st.init.vars.length === 1 && st.init.vars[0]!.v)
          counters.add(st.init.vars[0]!.v);
        if (st.c) st.c = boolCond(st.c);
        if (st.step) expr(st.step);
        loop(() => stmt(st.body));
        pop();
        return;
      case 'range': {
        enable(st, 'for');
        push();
        const ct = rv(st.x);
        const u = unqual(ct);
        let el: Ty;
        if (u.k === 'arr') el = ct.c ? withConst(u.of) : u.of;
        else if (
          isLib(u, 'vector') ||
          isLib(u, 'array') ||
          isLib(u, 'string') ||
          isLib(u, 'map') ||
          isLib(u, 'set')
        )
          el = iterElem(lib('iter', [ct.c ? withConst(u) : u]) as Extract<Ty, { k: 'lib' }>);
        else if (st.x.tag === 'list')
          return fail(
            st.x,
            'for sobre lista entre chaves está fora do perfil; use um std::vector.',
            'unsupported',
          );
        else return fail(st.x, `for (: ) não percorre ${typeString(u)}.`);
        if (isLib(u, 'map')) enable(st, 'dict');
        else if (isLib(u, 'set')) enable(st, 'set');
        else enable(st, 'list');
        if (!st.x.lv) st.x = conv(st.x, ref(withConst(ct)), 'tmp');
        const d = st.decl;
        let t = resolveType(d.type, true);
        const probe: Expr = { ...d, tag: 'int', raw: '0', t: el, lv: true };
        if (autoOf(t)) t = deduceAuto(t, { k: 'expr', x: probe }, d);
        if (t.k === 'ref' && !t.to.c && el.c && !d.binding)
          fail(d, 'Use const auto& para percorrer um contêiner const.');
        const init = coerce(probe, t, 'init');
        void init;
        if (d.binding) {
          const whole = newVar('[]', t, d);
          d.v = whole;
          const parts = bindingParts(unqual(t.k === 'ref' ? t.to : t), d.binding.length, d);
          (d as VarDecl & { parts?: Var[] }).parts = d.binding.map((n, i) => {
            const pt = parts[i]!;
            const v = newVar(
              n,
              ref(t.c || (t.k === 'ref' && t.to.c) || (isLib(u, 'map') && i === 0) ? withConst(pt) : pt),
              d,
            );
            declare(n, { k: 'var', v }, d);
            return v;
          });
        } else {
          const v = newVar(d.name, t, d);
          d.v = v;
          declare(d.name, { k: 'var', v }, d);
        }
        loop(() => stmt(st.body));
        pop();
        return;
      }
      case 'switch': {
        enable(st, 'if');
        const t = unqual(rv(st.x));
        if (!isInt(t) && t.k !== 'enum') fail(st.x, 'switch precisa de inteiro, char ou enum.');
        st.x = t.k === 'enum' ? st.x : coerce(st.x, promote(t), 'init');
        st.cases = [];
        const seen = new Set<number | null>();
        cx.switches++;
        push();
        st.body.body.forEach((s, index) => {
          if (s.tag === 'case') {
            const ct = unqual(rv(s.x));
            if (t.k === 'enum' && !same(ct, t)) fail(s, `case precisa de um valor de ${t.e.name}.`);
            const v = constValue(s.x, 'case precisa de um valor constante.');
            if (seen.has(v)) fail(s, `case ${v} repetido.`);
            seen.add(v);
            s.value = v;
            st.cases!.push({ value: v, index });
          } else if (s.tag === 'default') {
            if (seen.has(null)) fail(s, 'default repetido.');
            seen.add(null);
            st.cases!.push({ value: null, index });
          } else stmt(s);
        });
        pop();
        cx.switches--;
        return;
      }
      case 'case':
      case 'default':
        return fail(
          st,
          `${st.tag} só pode aparecer diretamente dentro do bloco de um switch.`,
          cx.switches ? 'unsupported' : 'syntax',
        );
      case 'break':
        if (!cx.loops && !cx.switches) fail(st, 'break fora de laço ou switch.');
        enable(st, 'flow');
        return;
      case 'continue':
        if (!cx.loops) fail(st, 'continue fora de laço.');
        enable(st, 'flow');
        return;
      case 'return': {
        const f = cx.fn!;
        if (!f) fail(st, 'return fora de função.');
        const isMain = f.name === 'main' && !f.owner && !cx.lambda;
        if (!isMain) enable(st, 'return');
        if (cx.deduced && isAuto(f.ret)) {
          if (!st.x) f.ret = T.void;
          else {
            const t = unqual(rv(st.x));
            if (t.k === 'braced') fail(st, 'Não é possível deduzir o retorno de uma lista entre chaves.');
            f.ret = t.k === 'arr' ? ptr(t.of) : t;
          }
        }
        if (!st.x) {
          if (f.ret.k !== 'void' && !(isMain && f.ret.k === 'int'))
            fail(st, `${f.display} precisa devolver ${typeString(f.ret)}.`);
          return;
        }
        if (f.ret.k === 'void') {
          if (rv(st.x).k !== 'void') fail(st, `${f.display} é void e não devolve valor.`);
          return;
        }
        if (f.kind === 'ctor' || f.kind === 'dtor')
          fail(st, 'Construtores e destrutores não devolvem valor.');
        if (f.ret.k === 'ref') {
          const x = st.x;
          expr(x);
          if (
            x.tag === 'name' &&
            x.r?.k === 'var' &&
            !x.r.v.global &&
            x.r.v.type.k !== 'ref' &&
            !x.r.v.staticLocal
          )
            fail(
              st,
              `Devolver referência para a variável local ${x.r.v.name} deixa uma referência pendente.`,
            );
        }
        st.x = coerce(st.x, f.ret, 'return');
        return;
      }
      case 'try': {
        enable(st, 'exceptions');
        block(st.body);
        for (const c of st.catches) {
          push();
          if (c.type) {
            const t = resolveType(c.type);
            const base = unqual(t.k === 'ref' ? t.to : t);
            if (base.k === 'class' && t.k !== 'ref')
              fail(c, 'Capture exceções de classe por referência: catch (const Tipo& e).');
            const v = newVar(c.name ?? '#e', t.k === 'ref' ? t : t, c);
            c.v = v;
            if (c.name) declare(c.name, { k: 'var', v }, c);
          }
          catchDepth++;
          block(c.body, false);
          catchDepth--;
          pop();
        }
        if (st.catches.slice(0, -1).some((c) => !c.type)) fail(st, 'catch (...) precisa ser o último.');
        return;
      }
      case 'local': {
        const d = st.d;
        if (d.tag === 'class') {
          if (d.template) fail(d, 'Templates locais não existem.');
          declareClass(d, true);
          enable(d, 'tuple');
        } else if (d.tag === 'enum') declareEnum(d);
        else usingDecl(d);
        return;
      }
    }
  }
  function loop(body: () => void) {
    cx.loops++;
    const sw = cx.switches;
    cx.switches = 0;
    push();
    body();
    pop();
    cx.switches = sw;
    cx.loops--;
  }
  function usingDecl(d: UsingDecl) {
    if (d.k === 'namespace') {
      const sym = qualified(d.path, d, false);
      const isStd = d.path.length === 1 && d.path[0]!.name === 'std';
      if (!isStd && sym?.k !== 'ns') fail(d, `${d.path.map((p) => p.name).join('::')} não é um namespace.`);
      const ns = isStd ? stdNs : (sym as Extract<Sym, { k: 'ns' }>).ns;
      if (cx.scopes.length) cx.scopes.at(-1)!.set(`#using${ns.name}`, { k: 'ns', ns });
      if (!cx.ns.uses.includes(ns)) cx.ns.uses.push(ns);
      return;
    }
    if (d.k === 'alias') {
      if (d.template) {
        declare(d.alias!, { k: 'talias', decl: d, ns: cx.ns }, d);
        return;
      }
      declare(d.alias!, { k: 'type', t: resolveType(d.type!) }, d);
      return;
    }
    const last = d.path.at(-1)!.name;
    if (d.path[0]?.name === 'std') {
      if (LIB_OUTSIDE[last]) fail(d, LIB_OUTSIDE[last]!, 'unsupported');
      const s = stdNs.scope.get(last);
      stdUsing.add(last);
      if (s) (cx.scopes.at(-1) ?? cx.ns.scope).set(last, s);
      else if (!['vector', 'map', 'set', 'optional', 'pair', 'array'].includes(last))
        fail(d, `std::${last} não existe no C++ do jogo.`, 'unsupported');
      return;
    }
    const sym = qualified(d.path, d, false);
    if (!sym || sym.k === 'member')
      return fail(d, `${d.path.map((p) => p.name).join('::')} não pode ser importado.`);
    (cx.scopes.at(-1) ?? cx.ns.scope).set(last, sym as Sym);
  }

  // ---------- topo ----------
  function topLevel(items: TopLevel[]) {
    for (const item of items) {
      switch (item.tag) {
        case 'decls':
          for (const d of item.vars) varDecl(d, true);
          break;
        case 'class':
          declareClass(item);
          break;
        case 'enum':
          declareEnum(item);
          break;
        case 'using':
          usingDecl(item);
          break;
        case 'namespace': {
          let ns: Ns;
          const prior = cx.ns.scope.get(item.name);
          if (prior?.k === 'ns') ns = prior.ns;
          else {
            if (item.name === 'std' && !cx.prelude) fail(item, 'Não acrescente nomes ao namespace std.');
            ns = item.name === 'std' ? stdNs : mkNs(item.name, cx.ns);
            if (item.name !== 'std') declare(item.name, { k: 'ns', ns }, item);
          }
          within(freshCtx(ns, null, null, [], cx.prelude), () => topLevel(item.items));
          if (!cx.prelude) enable(item, 'def');
          break;
        }
        case 'func':
          funcDef(item);
          break;
      }
    }
  }
  function funcDef(d: FuncDecl) {
    if (d.qual.length) {
      // Classe::metodo fora da classe
      const owner = qualified(d.qual, d, false);
      const t = owner?.k === 'type' ? owner.t : null;
      if (!t || t.k !== 'class') return fail(d, `${d.qual.map((p) => p.name).join('::')} não é uma classe.`);
      const c = t.cls;
      if (d.template) fail(d, 'Defina métodos de templates dentro da classe.', 'unsupported');
      const probe = within(freshCtx(cx.ns, c, null, cx.scopes.slice(), cx.prelude), () => {
        const params = d.params.map((p) => {
          let pt = resolveType(p.type);
          if (p.dims.length) pt = ptr(arrayOf(pt, p.dims.slice(1), p));
          return pt;
        });
        return sigOf(d.name, params, d.isConst);
      });
      const cands =
        d.name === c.decl?.name
          ? c.ctors
          : d.name.startsWith('~')
            ? c.dtor
              ? [c.dtor]
              : []
            : (c.methods.get(d.name) ?? []);
      const f = cands.find((x) => x.sig === probe || (x.kind === 'dtor' && d.name.startsWith('~')));
      if (!f) return fail(d, `${c.name} não declara ${d.name} com essa assinatura.`);
      if (f.body) fail(d, `${f.display} já foi definida.`);
      outOfClass.delete(f);
      // nomes de parâmetro da definição valem
      f.params = f.params.map((p, i) => ({ ...p, name: d.params[i]!.name ?? p.name }));
      within(freshCtx(cx.ns, c, null, cx.scopes.slice(), cx.prelude), () => {
        if (d.params.some((p) => p.def)) fail(d, 'Valores padrão ficam só na declaração dentro da classe.');
        f.decl = { ...f.decl!, inits: d.inits, body: d.body };
        checkBody(f, d);
      });
      return;
    }
    if (d.template) {
      const prior = (cx.scopes.at(-1) ?? cx.ns.scope).get(d.name);
      const td: TDecl = { decl: d, ns: cx.ns, cls: null, inst: new Map(), prelude: cx.prelude };
      if (prior?.k === 'fns') prior.tmpl.push(td);
      else declare(d.name, { k: 'fns', fns: [], tmpl: [td] }, d);
      enable(d, 'def');
      return;
    }
    if (d.name === 'main' && cx.ns !== globalNs) fail(d, 'main fica no escopo global.');
    const scope = cx.ns.scope;
    const prior = scope.get(d.name);
    if (prior && prior.k !== 'fns') declare(d.name, { k: 'fns', fns: [], tmpl: [] }, d);
    const sym: Extract<Sym, { k: 'fns' }> = prior?.k === 'fns' ? prior : { k: 'fns', fns: [], tmpl: [] };
    if (!prior) scope.set(d.name, sym);
    // declaração anterior (protótipo) com a mesma assinatura
    const params = d.params.map((p) => {
      let pt = resolveType(p.type);
      if (p.dims.length) pt = ptr(arrayOf(pt, p.dims.slice(1), p));
      return pt;
    });
    const sig = sigOf(d.name, params, false);
    let f = sym.fns.find((x) => x.sig === sig);
    if (f) {
      if (d.body && f.body) fail(d, `${d.name} já foi definida.`);
      if (d.params.some((p) => p.def) && f.defaults.some((x) => x)) fail(d, 'Valores padrão repetidos.');
      f.params = f.params.map((p, i) => ({ ...p, name: d.params[i]!.name ?? p.name }));
    } else {
      f = declareFunc(d, null, 'public');
      sym.fns.push(f);
      if (d.name === 'main') {
        if (f.ret.k !== 'int') fail(d, 'main precisa devolver int.');
        mainFn = f;
      }
    }
    if (d.body) {
      f.decl = d;
      checkBody(f, d);
    } else declared.add(f);
  }
  let mainFn: FuncInfo | null = null;
  const declared = new Set<FuncInfo>();

  // prelúdio da biblioteca
  const prelude = parseCpp(PRELUDE, { types: [] });
  cx = freshCtx(globalNs, null, null, [], true);
  topLevel(prelude.items);
  cx = freshCtx(globalNs, null, null, [], false);
  topLevel(unit.items);
  if (!mainFn) return fail({ line: 1, column: 1 }, 'Declare int main() { ... }.');
  for (const f of [...declared, ...outOfClass])
    if (f.used && !f.body && !f.isDelete) fail(f.used, `${f.display} foi declarada mas não definida.`);
  for (const f of outOfClass)
    if (!f.body && f.kind === 'ctor' && f.used) fail(f.used, `${f.display} foi declarado mas não definido.`);
  return {
    source,
    main: mainFn,
    globals,
    syntax: [...seenSyntax],
    functions: [...usedOps],
    enums,
    std,
    funcs,
  };
}
const isStringLike = (t: Ty) => isLib(t, 'string') || isCstr(t);
export type { Param };
