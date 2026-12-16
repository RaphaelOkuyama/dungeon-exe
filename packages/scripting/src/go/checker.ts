import type { JavaHostSignature, ValidationContext } from '../runtime';
import type {
  Block,
  CaseClause,
  CommClause,
  Expr,
  FuncDecl,
  Pos,
  Signature,
  SourceFile,
  Stmt,
  TypeCase,
  TypeExpr,
  ValueSpec,
} from './ast';
import { syntaxError } from './lexer';
import {
  array as arrayType,
  basicName,
  chan,
  comparable,
  defaultType,
  display,
  ERROR,
  fitsInt,
  func,
  iface,
  ifaceMethods,
  INT_BITS,
  isBool,
  isFloat,
  isInteger,
  isInterface,
  isNumeric,
  isString,
  isUntyped,
  mapOf,
  named,
  ptr,
  slice,
  struct as structType,
  T,
  tuple,
  under,
  type FuncType,
  type MethodInfo,
  type NamedType,
  type StructType,
  type Type,
} from './types';

export interface Var {
  name: string;
  type: Type;
  global: boolean;
  pos: Pos;
  used: boolean;
  /** Função (declaração ou literal) que declarou a variável. */
  owner: object | null;
}
export type ConstValue = bigint | number | string | boolean;
export interface Const {
  value: ConstValue;
  type: Type;
}
export type Ref =
  | { k: 'var'; v: Var }
  | { k: 'const'; c: Const }
  | { k: 'func'; decl: FuncDecl }
  | { k: 'builtin'; name: string }
  | { k: 'host'; name: string }
  | { k: 'pkg'; name: string }
  | { k: 'type'; type: Type }
  | { k: 'nil' }
  | { k: 'enumns'; type: NamedType };
/** Caminho por campos embutidos: índices de campo e se cada passo desreferencia ponteiro. */
export interface Path {
  index: number[];
  deref: boolean[];
}
export type Sel =
  | { k: 'field'; path: Path; derefBase: boolean }
  | {
      k: 'method';
      path: Path;
      derefBase: boolean;
      method: MethodInfo;
      recv: NamedType;
      addr: boolean;
      deref: boolean;
    }
  | { k: 'iface'; name: string }
  | { k: 'native'; pkg: string; name: string }
  | { k: 'const'; c: Const };
export type CallInfo =
  | { k: 'conv'; to: Type }
  | { k: 'builtin'; name: string }
  | { k: 'host'; name: string; result: Type | null; ok: boolean; params: Type[] }
  | { k: 'native'; pkg: string; name: string }
  | { k: 'func'; decl: FuncDecl }
  | { k: 'method' }
  | { k: 'value' };
export interface FuncInfo {
  type: FuncType;
  recv: Var | null;
  params: (Var | null)[];
  results: (Var | null)[];
  named: boolean;
}
export interface HostSig {
  overloads: Type[][];
  result: Type | null;
  ok: boolean;
}

export interface Model {
  file: SourceFile;
  types: Map<Expr, Type>;
  consts: Map<Expr, Const>;
  refs: Map<Expr, Ref>;
  sels: Map<Expr, Sel>;
  calls: Map<Expr, CallInfo>;
  want: Map<Expr, Type>;
  funcs: Map<string, FuncDecl>;
  info: Map<object, FuncInfo>;
  vars: Map<object, (Var | null)[]>;
  captures: Map<Expr, Var[]>;
  typeCaseVars: Map<TypeCase, Var | null>;
  /** Tipo resolvido de cada TypeExpr usado em tempo de execução. */
  typeOf: Map<TypeExpr, Type>;
  enums: Map<string, NamedType>;
  globals: { spec: ValueSpec; vars: (Var | null)[] }[];
  main: FuncDecl;
  syntax: string[];
  functions: string[];
  named: Map<string, NamedType>;
}

const UNSUPPORTED_PKGS: Record<string, string> = {
  os: 'acesso ao sistema operacional',
  io: 'entrada e saída',
  net: 'rede',
  'net/http': 'rede',
  time: 'relógio do sistema',
  'math/rand': 'aleatoriedade fora do motor',
  reflect: 'reflexão',
  unsafe: 'memória insegura',
  runtime: 'controle do runtime',
  bufio: 'entrada e saída',
  'os/exec': 'processos',
  syscall: 'chamadas de sistema',
  context: 'contextos',
};
export const PACKAGES = ['fmt', 'errors', 'strings', 'strconv', 'math', 'sort', 'slices', 'sync', 'unicode'];
const BUILTINS = new Set([
  'len',
  'cap',
  'append',
  'make',
  'new',
  'delete',
  'copy',
  'panic',
  'recover',
  'print',
  'println',
  'min',
  'max',
  'clear',
  'close',
]);
const COMPARE = new Set(['==', '!=', '<', '<=', '>', '>=']);
const NULLABLE_ENUMS = new Set([
  'get_enemy_behavior',
  'get_trap_state',
  'get_object_type',
  'get_facility_type',
  'get_equipped_slot',
  'get_enemy_damage_type',
  'get_active_artifact',
  'get_challenge_type',
]);
const FALLBACK: Record<string, JavaHostSignature[]> = {
  attack: [{ params: [], result: 'void' }],
  wait: [{ params: ['int'], result: 'void' }],
  collect: [{ params: [], result: 'void' }],
};
export const DIRECTIONS = ['North', 'East', 'South', 'West'];

/** Tipos nativos de biblioteca (strings.Builder, sync.WaitGroup, sync.Mutex, erros). */
export const NATIVE_TYPES = (() => {
  const make = (name: string, fields: StructType['fields'], methods: [string, FuncType][]) => {
    const t = named(name, structType(fields));
    for (const [m, sig] of methods) t.methods.set(m, { name: m, pointer: true, sig, native: `${name}.${m}` });
    return t;
  };
  const errorString = make(
    'errors.errorString',
    [{ name: 's', type: T.string, embedded: false }],
    [['Error', func([], [T.string])]],
  );
  const wrapError = make(
    'fmt.wrapError',
    [
      { name: 'msg', type: T.string, embedded: false },
      { name: 'err', type: ERROR, embedded: false },
    ],
    [
      ['Error', func([], [T.string])],
      ['Unwrap', func([], [ERROR])],
    ],
  );
  const builder = make(
    'strings.Builder',
    [{ name: 'buf', type: T.string, embedded: false }],
    [
      ['WriteString', func([T.string], [T.int, ERROR])],
      ['WriteByte', func([T.uint8], [ERROR])],
      ['WriteRune', func([T.int32], [T.int, ERROR])],
      ['String', func([], [T.string])],
      ['Len', func([], [T.int])],
      ['Reset', func([], [])],
    ],
  );
  const waitGroup = make(
    'sync.WaitGroup',
    [{ name: 'n', type: T.int, embedded: false }],
    [
      ['Add', func([T.int], [])],
      ['Done', func([], [])],
      ['Wait', func([], [])],
    ],
  );
  const mutex = make(
    'sync.Mutex',
    [{ name: 'locked', type: T.bool, embedded: false }],
    [
      ['Lock', func([], [])],
      ['Unlock', func([], [])],
    ],
  );
  return { errorString, wrapError, builder, waitGroup, mutex };
})();

const anySlice = slice(T.any);
const s = T.string,
  i = T.int,
  b = T.bool,
  f = T.float64,
  r = T.int32;
/** Assinaturas fixas de funções de pacote; as genéricas (slices, sort.Slice, fmt) são tratadas à parte. */
const NATIVE_FUNCS: Record<string, FuncType> = {
  'fmt.Println': func([anySlice], [], true),
  'fmt.Print': func([anySlice], [], true),
  'fmt.Printf': func([s, anySlice], [], true),
  'fmt.Sprintf': func([s, anySlice], [s], true),
  'fmt.Sprint': func([anySlice], [s], true),
  'fmt.Sprintln': func([anySlice], [s], true),
  'fmt.Errorf': func([s, anySlice], [ERROR], true),
  'errors.New': func([s], [ERROR]),
  'errors.Is': func([ERROR, ERROR], [b]),
  'errors.Unwrap': func([ERROR], [ERROR]),
  'strings.Contains': func([s, s], [b]),
  'strings.ContainsRune': func([s, r], [b]),
  'strings.HasPrefix': func([s, s], [b]),
  'strings.HasSuffix': func([s, s], [b]),
  'strings.Index': func([s, s], [i]),
  'strings.LastIndex': func([s, s], [i]),
  'strings.Count': func([s, s], [i]),
  'strings.Split': func([s, s], [slice(s)]),
  'strings.Join': func([slice(s), s], [s]),
  'strings.Repeat': func([s, i], [s]),
  'strings.ToUpper': func([s], [s]),
  'strings.ToLower': func([s], [s]),
  'strings.TrimSpace': func([s], [s]),
  'strings.Trim': func([s, s], [s]),
  'strings.TrimPrefix': func([s, s], [s]),
  'strings.TrimSuffix': func([s, s], [s]),
  'strings.Fields': func([s], [slice(s)]),
  'strings.Replace': func([s, s, s, i], [s]),
  'strings.ReplaceAll': func([s, s, s], [s]),
  'strconv.Itoa': func([i], [s]),
  'strconv.Atoi': func([s], [i, ERROR]),
  'strconv.FormatInt': func([T.int64, i], [s]),
  'strconv.Quote': func([s], [s]),
  'math.Abs': func([f], [f]),
  'math.Sqrt': func([f], [f]),
  'math.Floor': func([f], [f]),
  'math.Ceil': func([f], [f]),
  'math.Round': func([f], [f]),
  'math.Trunc': func([f], [f]),
  'math.Pow': func([f, f], [f]),
  'math.Max': func([f, f], [f]),
  'math.Min': func([f, f], [f]),
  'math.Mod': func([f, f], [f]),
  'math.Hypot': func([f, f], [f]),
  'math.Log': func([f], [f]),
  'math.Exp': func([f], [f]),
  'math.Inf': func([i], [f]),
  'math.IsNaN': func([f], [b]),
  'math.IsInf': func([f, i], [b]),
  'sort.Ints': func([slice(i)], []),
  'sort.Strings': func([slice(s)], []),
  'sort.Float64s': func([slice(f)], []),
  'unicode.IsLetter': func([r], [b]),
  'unicode.IsDigit': func([r], [b]),
  'unicode.IsSpace': func([r], [b]),
  'unicode.IsUpper': func([r], [b]),
  'unicode.IsLower': func([r], [b]),
  'unicode.ToUpper': func([r], [r]),
  'unicode.ToLower': func([r], [r]),
};
const NATIVE_CONSTS: Record<string, Const> = {
  'math.Pi': { value: Math.PI, type: T.uFloat },
  'math.E': { value: Math.E, type: T.uFloat },
  'math.MaxInt': { value: 2n ** 63n - 1n, type: T.uInt },
  'math.MinInt': { value: -(2n ** 63n), type: T.uInt },
  'math.MaxInt64': { value: 2n ** 63n - 1n, type: T.uInt },
  'math.MinInt64': { value: -(2n ** 63n), type: T.uInt },
  'math.MaxInt32': { value: 2n ** 31n - 1n, type: T.uInt },
  'math.MinInt32': { value: -(2n ** 31n), type: T.uInt },
  'math.MaxInt8': { value: 127n, type: T.uInt },
  'math.MaxUint8': { value: 255n, type: T.uInt },
  'math.MaxFloat64': { value: Number.MAX_VALUE, type: T.uFloat },
  'math.SmallestNonzeroFloat64': { value: Number.MIN_VALUE, type: T.uFloat },
};
const GENERIC_FUNCS = new Set([
  'sort.Slice',
  'sort.SliceStable',
  'slices.Contains',
  'slices.Index',
  'slices.Sort',
  'slices.Reverse',
  'slices.Max',
  'slices.Min',
]);

type Scope = Map<string, Ref>;
interface Env {
  scopes: Scope[];
  fn: object;
  fns: object[];
  results: Type[];
  namedResults: boolean;
  loops: number;
  breaks: number;
  labels: Map<string, 'loop' | 'other'>;
}

export function checkGo(file: SourceFile, context: ValidationContext): Model {
  const model: Model = {
    file,
    types: new Map(),
    consts: new Map(),
    refs: new Map(),
    sels: new Map(),
    calls: new Map(),
    want: new Map(),
    funcs: new Map(),
    info: new Map(),
    vars: new Map(),
    captures: new Map(),
    typeCaseVars: new Map(),
    typeOf: new Map(),
    enums: new Map(),
    globals: [],
    main: null!,
    syntax: [],
    functions: [],
    named: new Map(),
  };
  const seenSyntax = new Set<string>(),
    usedOps = new Set<string>();
  /** Structs são ensinadas com tuplas, interfaces com dicionários; outros tipos nomeados com funções. */
  const typeFeature = (t: TypeExpr) => (t.k === 'struct' ? 'tuple' : t.k === 'interface' ? 'dict' : 'def');
  function fail(at: { line: number; column: number }, message: string, kind = 'syntax'): never {
    return syntaxError(message, at.line, at.column, kind);
  }
  const enable = (at: Pos, what: string) => {
    seenSyntax.add(what);
    if (!context.unlockedSyntax.includes(what))
      fail(at, `Conhecimento bloqueado para ${what} em Go.`, 'locked');
  };
  /** map[T]bool e map[T]struct{} são conjuntos: bastam dict ou set. */
  const enableMap = (at: Pos, value: Type) => {
    const set =
      value === T.bool ||
      (under(value).k === 'struct' && !(under(value) as { fields: unknown[] }).fields.length);
    if (set && context.unlockedSyntax.includes('set') && !context.unlockedSyntax.includes('dict'))
      enable(at, 'set');
    else enable(at, 'dict');
  };
  const permit = (at: Pos, name: string) => {
    usedOps.add(name);
    if (!context.unlockedFunctions.includes(name)) fail(at, `A operação ${name}() está bloqueada.`, 'locked');
  };

  // ---------- universo ----------
  const universe: Scope = new Map();
  const predeclared: Record<string, Type> = {
    bool: T.bool,
    int: T.int,
    int8: T.int8,
    int16: T.int16,
    int32: T.int32,
    rune: T.int32,
    int64: T.int64,
    uint: T.uint,
    uint8: T.uint8,
    byte: T.uint8,
    uint16: T.uint16,
    uint32: T.uint32,
    uint64: T.uint64,
    float32: T.float32,
    float64: T.float64,
    string: T.string,
    error: ERROR,
    any: T.any,
  };
  for (const [name, type] of Object.entries(predeclared)) universe.set(name, { k: 'type', type });
  universe.set('true', { k: 'const', c: { value: true, type: T.uBool } });
  universe.set('false', { k: 'const', c: { value: false, type: T.uBool } });
  universe.set('nil', { k: 'nil' });
  for (const name of BUILTINS) universe.set(name, { k: 'builtin', name });
  for (const name of ['complex', 'real', 'imag', 'complex64', 'complex128', 'uintptr'])
    universe.set(name, { k: 'builtin', name: `!${name}` });

  // API: enumerações e funções do jogo
  const apiEnum = (ns: string): NamedType => {
    let t = model.enums.get(ns);
    if (t) return t;
    const values = ns === 'Direction' ? DIRECTIONS : context.namespaces[ns];
    t = named(ns, T.int);
    t.enumOf = values ?? [];
    t.namespace = ns;
    t.methods.set('String', {
      name: 'String',
      pointer: false,
      sig: func([], [T.string]),
      native: 'enum.String',
    });
    model.enums.set(ns, t);
    return t;
  };
  const apiType = (j: string): { type: Type; nullable: boolean } => {
    if (j.endsWith('[]')) return { type: slice(apiType(j.slice(0, -2)).type), nullable: false };
    const m = /^Map<(\w+),(\w+)>$/.exec(j);
    if (m) return { type: mapOf(apiType(m[1]!).type, apiType(m[2]!).type), nullable: false };
    switch (j) {
      case 'int':
      case 'long':
        return { type: T.int, nullable: false };
      case 'Integer':
      case 'Long':
        return { type: T.int, nullable: true };
      case 'double':
        return { type: T.float64, nullable: false };
      case 'Double':
        return { type: T.float64, nullable: true };
      case 'boolean':
        return { type: T.bool, nullable: false };
      case 'Boolean':
        return { type: T.bool, nullable: true };
      case 'String':
        return { type: T.string, nullable: false };
      case 'Object':
        return { type: T.any, nullable: false };
      case 'DungeonObject':
        return { type: apiEnum('Object'), nullable: false };
    }
    if (j === 'Direction' || Object.hasOwn(context.namespaces, j))
      return { type: apiEnum(j), nullable: false };
    return { type: T.any, nullable: false };
  };
  const hostSigs = new Map<string, HostSig>();
  for (const [name, list] of Object.entries({ ...FALLBACK, ...(context.javaSignatures ?? {}) })) {
    const result = list[0]!.result === 'void' ? null : apiType(list[0]!.result);
    hostSigs.set(name, {
      overloads: list.map((sig) => sig.params.map((p) => apiType(p).type)),
      result: result?.type ?? null,
      ok: !!result && (result.nullable || (NULLABLE_ENUMS.has(name) && result.type.k === 'named')),
    });
  }
  const pkgScope: Scope = new Map();
  for (const ns of [...Object.keys(context.namespaces), 'Direction'])
    if (!universe.has(ns)) pkgScope.set(ns, { k: 'enumns', type: apiEnum(ns) });
  for (const [index, name] of DIRECTIONS.entries())
    if (context.constants.includes(name))
      pkgScope.set(name, { k: 'const', c: { value: BigInt(index), type: apiEnum('Direction') } });
  for (const name of new Set([...context.knownFunctions, ...Object.keys(FALLBACK)]))
    if (hostSigs.has(name) && !pkgScope.has(name)) pkgScope.set(name, { k: 'host', name });

  // ---------- imports ----------
  const imported = new Map<string, { path: string; pos: Pos; used: boolean }>();
  for (const imp of file.imports) {
    if (Object.hasOwn(UNSUPPORTED_PKGS, imp.path))
      fail(
        imp.pos,
        `O pacote "${imp.path}" (${UNSUPPORTED_PKGS[imp.path]}) não existe no Dungeon.exe.`,
        'unsupported',
      );
    if (!PACKAGES.includes(imp.path))
      fail(imp.pos, `Pacote "${imp.path}" indisponível no perfil Go do jogo.`, 'unsupported');
    if (imp.alias) fail(imp.pos, 'Imports com apelido ou ponto não são suportados.', 'unsupported');
    if (imported.has(imp.path)) fail(imp.pos, `"${imp.path}" importado duas vezes.`);
    imported.set(imp.path, { path: imp.path, pos: imp.pos, used: false });
    pkgScope.set(imp.path, { k: 'pkg', name: imp.path });
  }

  // ---------- declarações de pacote ----------
  const declare = (scope: Scope, name: string, ref: Ref, at: Pos) => {
    if (name === '_') return;
    if (scope.has(name)) {
      const prior = scope.get(name)!;
      if (prior.k === 'host' || prior.k === 'enumns' || prior.k === 'pkg')
        fail(at, `${name} já é um nome da API do jogo ou de pacote; escolha outro nome.`);
      fail(at, `${name} redeclarado neste bloco.`);
    }
    scope.set(name, ref);
  };
  const pendingNamed: { spec: { name: string; type: TypeExpr; alias: boolean; pos: Pos }; t: NamedType }[] =
    [];
  for (const spec of file.types) {
    if (spec.alias) fail(spec.pos, 'Alias de tipo (type A = B) não é suportado.', 'unsupported');
    const t = named(spec.name, null);
    model.named.set(spec.name, t);
    declare(pkgScope, spec.name, { k: 'type', type: t }, spec.pos);
    pendingNamed.push({ spec, t });
  }
  for (const fn of file.funcs) {
    if (fn.recv) continue;
    if (fn.name === 'init')
      fail(fn.pos, 'Funções init não são suportadas; chame a inicialização em main.', 'unsupported');
    if (fn.name === 'main' && (fn.sig.params.length || fn.sig.results.length))
      fail(fn.pos, 'func main não recebe parâmetros nem devolve valores.');
    declare(pkgScope, fn.name, { k: 'func', decl: fn }, fn.pos);
    model.funcs.set(fn.name, fn);
  }
  const main = model.funcs.get('main');
  if (!main) fail({ line: 1, column: 1 }, 'Declare func main() { ... }.');
  model.main = main;

  const baseEnv = (fn: object): Env => ({
    scopes: [universe, pkgScope],
    fn,
    fns: [fn],
    results: [],
    namedResults: false,
    loops: 0,
    breaks: 0,
    labels: new Map(),
  });
  const lookup = (env: Env, name: string): Ref | undefined => {
    for (let k = env.scopes.length - 1; k >= 0; k--) {
      const ref = env.scopes[k]!.get(name);
      if (ref) return ref;
    }
    return undefined;
  };

  // ---------- tipos ----------
  const resolving = new Set<NamedType>();
  function resolveType(t: TypeExpr, env: Env): Type {
    const out = resolveInner(t, env);
    model.typeOf.set(t, out);
    return out;
  }
  function resolveInner(t: TypeExpr, env: Env): Type {
    switch (t.k) {
      case 'name': {
        if (t.pkg) {
          const ref = lookup(env, t.pkg);
          if (ref?.k !== 'pkg') return fail(t, `Pacote ${t.pkg} não importado.`, 'unknown-name');
          imported.get(ref.name)!.used = true;
          const key = `${t.pkg}.${t.name}`;
          const native = {
            'strings.Builder': NATIVE_TYPES.builder,
            'sync.WaitGroup': NATIVE_TYPES.waitGroup,
            'sync.Mutex': NATIVE_TYPES.mutex,
          }[key];
          if (!native) return fail(t, `Tipo ${key} indisponível.`, 'unsupported');
          return native;
        }
        const ref = lookup(env, t.name);
        if (ref?.k === 'enumns') return ref.type;
        if (ref?.k !== 'type') {
          if (ref?.k === 'builtin' && ref.name.startsWith('!'))
            return fail(t, `Tipo ${t.name} não é suportado.`, 'unsupported');
          return fail(
            t,
            ref ? `${t.name} não é um tipo.` : `Tipo ${t.name} não declarado.`,
            ref ? 'syntax' : 'unknown-name',
          );
        }
        return ref.type;
      }
      case 'ptr':
        enable(t, 'variables');
        return ptr(resolveType(t.elem, env));
      case 'slice':
        enable(t, 'list');
        return slice(resolveType(t.elem, env));
      case 'array': {
        enable(t, 'list');
        if (!t.len) return fail(t, 'Use [...]T só em literais compostos.');
        const n = constInt(t.len, env, 'tamanho do array');
        if (n < 0n || n > 1_000_000n) fail(t, 'Tamanho de array inválido.');
        return arrayType(Number(n), resolveType(t.elem, env));
      }
      case 'map': {
        const key = resolveType(t.key, env);
        if (!comparable(key)) fail(t.key, `Tipo ${display(key)} não pode ser chave de map.`);
        const value = resolveType(t.value, env);
        enableMap(t, value);
        return mapOf(key, value);
      }
      case 'chan':
        enable(t, 'def');
        return chan(t.dir, resolveType(t.elem, env));
      case 'func':
        return sigType(t.sig, env);
      case 'struct': {
        const names = new Set<string>();
        const fields = t.fields.map((field) => {
          if (field.name !== '_' && names.has(field.name)) fail(field.pos, `Campo ${field.name} duplicado.`);
          names.add(field.name);
          return { name: field.name, type: resolveType(field.type, env), embedded: field.embedded };
        });
        for (const field of fields)
          if (field.embedded) {
            const base = field.type.k === 'ptr' ? field.type.elem : field.type;
            if (base.k !== 'named') fail(t, 'Campo embutido precisa ser um tipo nomeado.');
          }
        return structType(fields);
      }
      case 'interface': {
        const methods = new Map<string, FuncType>();
        for (const m of t.methods) {
          if (methods.has(m.name)) fail(m.pos, `Método ${m.name} duplicado na interface.`);
          methods.set(m.name, sigType(m.sig, env));
        }
        for (const e of t.embeds) {
          const inner = resolveType(e, env);
          if (!isInterface(inner)) fail(e, 'Só interfaces podem ser embutidas em interfaces.', 'unsupported');
          for (const [n, sig] of ifaceMethods(inner)) {
            const prior = methods.get(n);
            if (prior && prior !== sig) fail(e, `Método ${n} conflitante.`);
            methods.set(n, sig);
          }
        }
        return iface(methods);
      }
    }
  }
  function sigType(sig: Signature, env: Env): FuncType {
    const params = sig.params.map((p, k) => {
      const t = resolveType(p.type, env);
      return sig.variadic && k === sig.params.length - 1 ? slice(t) : t;
    });
    return func(
      params,
      sig.results.map((p) => resolveType(p.type, env)),
      sig.variadic,
    );
  }
  // tipos nomeados: subjacentes, depois métodos
  const pkgEnv = baseEnv(file);
  for (const { spec, t } of pendingNamed) {
    resolving.add(t);
    t.under = under(resolveType(spec.type, pkgEnv));
    resolving.delete(t);
  }
  for (const { spec, t } of pendingNamed) {
    if (!t.under) fail(spec.pos, `Tipo ${spec.name} definido em ciclo.`);
    const u = under(t);
    if (u.k === 'struct' && u.fields.some((field) => field.type === t))
      fail(spec.pos, `Struct ${spec.name} contém a si mesma sem ponteiro.`);
  }
  for (const spec of file.types) enable(spec.pos, typeFeature(spec.type));
  for (const fn of file.funcs) {
    if (!fn.recv) continue;
    enable(fn.pos, 'def');
    const rt = fn.recv.type;
    const pointer = rt.k === 'ptr';
    const base = pointer ? rt.elem : rt;
    if (base.k !== 'name' || base.pkg) fail(fn.pos, 'Receptor precisa ser um tipo nomeado do pacote.');
    const owner = model.named.get(base.name);
    if (!owner) fail(fn.pos, `Receptor ${base.name} não é um tipo declarado neste pacote.`);
    if (under(owner).k === 'interface' || under(owner).k === 'ptr')
      fail(fn.pos, `Tipo ${base.name} não pode ter métodos.`);
    if (owner.methods.has(fn.name)) fail(fn.pos, `Método ${base.name}.${fn.name} redeclarado.`);
    const u = under(owner);
    if (u.k === 'struct' && u.fields.some((field) => field.name === fn.name))
      fail(fn.pos, `Campo e método com o mesmo nome: ${fn.name}.`);
    owner.methods.set(fn.name, { name: fn.name, pointer, sig: sigType(fn.sig, pkgEnv), decl: fn });
    model.typeOf.set(rt, pointer ? ptr(owner) : owner);
  }

  // ---------- constantes ----------
  function constInt(e: Expr, env: Env, what: string): bigint {
    const t = expr(e, env);
    const c = model.consts.get(e);
    if (!c || !isNumeric(t)) return fail(e, `O ${what} precisa ser uma constante inteira.`);
    const v = toInt(c.value);
    if (v === null) return fail(e, `O ${what} precisa ser inteiro.`);
    return v;
  }
  const toInt = (v: ConstValue): bigint | null =>
    typeof v === 'bigint' ? v : typeof v === 'number' && Number.isInteger(v) ? BigInt(v) : null;
  /** Converte a constante para o tipo alvo, com checagem de representação. */
  function representable(c: Const, to: Type, at: Pos): ConstValue {
    const u = under(to);
    if (isInterface(to)) return representable(c, defaultType(c.type), at);
    if (u.k !== 'basic') return fail(at, `Constante não cabe em ${display(to)}.`);
    if (isInteger(to)) {
      const v = toInt(c.value);
      if (v === null || typeof c.value === 'string' || typeof c.value === 'boolean')
        return fail(
          at,
          typeof c.value === 'number'
            ? `Constante ${c.value} truncada em ${display(to)}.`
            : `Não é possível usar ${show(c)} como ${display(to)}.`,
        );
      if (!isUntyped(to) && !fitsInt(v, to)) return fail(at, `Constante ${v} transborda ${display(to)}.`);
      return v;
    }
    if (isFloat(to)) {
      if (typeof c.value === 'bigint') return Number(c.value);
      if (typeof c.value === 'number') {
        if (!Number.isFinite(c.value)) return fail(at, 'Constante de ponto flutuante transborda.');
        return basicName(to) === 'float32' ? Math.fround(c.value) : c.value;
      }
      return fail(at, `Não é possível usar ${show(c)} como ${display(to)}.`);
    }
    if (isString(to)) {
      if (typeof c.value !== 'string') return fail(at, `Não é possível usar ${show(c)} como ${display(to)}.`);
      return c.value;
    }
    if (isBool(to)) {
      if (typeof c.value !== 'boolean')
        return fail(at, `Não é possível usar ${show(c)} como ${display(to)}.`);
      return c.value;
    }
    return fail(at, `Constante incompatível com ${display(to)}.`);
  }
  const show = (c: Const) =>
    `${typeof c.value === 'string' ? JSON.stringify(c.value) : String(c.value)} (${isUntyped(c.type) ? display(c.type).replace('untyped ', 'constante ') : display(c.type)})`;

  // ---------- atribuição ----------
  function assignable(from: Type, to: Type): boolean {
    if (from === to) return true;
    if (from === T.nil) {
      const u = under(to);
      return ['ptr', 'slice', 'map', 'chan', 'func', 'interface'].includes(u.k);
    }
    if (isUntyped(from)) {
      if (isInterface(to)) return ifaceMethods(to).size === 0;
      if (isBool(from)) return isBool(to);
      if (isString(from)) return isString(to);
      return isNumeric(to);
    }
    if (isInterface(to)) return implementsI(from, to) === null;
    const fu = under(from),
      tu = under(to);
    if (fu === tu && (from.k !== 'named' || to.k !== 'named') && fu.k !== 'basic') return true;
    if (
      fu.k === 'chan' &&
      tu.k === 'chan' &&
      fu.dir === 'both' &&
      fu.elem === tu.elem &&
      (from.k !== 'named' || to.k !== 'named')
    )
      return true;
    return false;
  }
  /** Conjunto de métodos de um tipo (com promoção por campos embutidos). */
  function methodSet(t: Type): Map<string, { m: MethodInfo; owner: NamedType }> {
    const out = new Map<string, { m: MethodInfo; owner: NamedType }>();
    const isPtr = t.k === 'ptr';
    const base = isPtr ? t.elem : t;
    const visit = (nt: Type, addressable: boolean, depth: number) => {
      if (depth > 8) return;
      const pointer = nt.k === 'ptr';
      const target = pointer ? nt.elem : nt;
      if (target.k === 'named') {
        if (isInterface(target)) {
          for (const [name, sig] of ifaceMethods(target))
            if (!out.has(name)) out.set(name, { m: { name, pointer: false, sig }, owner: target });
          return;
        }
        for (const [name, m] of target.methods)
          if (!out.has(name) && (!m.pointer || addressable || pointer)) out.set(name, { m, owner: target });
      }
      const u = under(target);
      if (u.k === 'struct')
        for (const field of u.fields)
          if (field.embedded) visit(field.type, addressable || pointer, depth + 1);
    };
    visit(base, isPtr, 0);
    return out;
  }
  /** null quando implementa; senão, o motivo. */
  function implementsI(from: Type, to: Type): string | null {
    const need = ifaceMethods(to);
    if (isInterface(from)) {
      const have = ifaceMethods(from);
      for (const [name, sig] of need) if (have.get(name) !== sig) return `falta o método ${name}`;
      return null;
    }
    const set = methodSet(from);
    for (const [name, sig] of need) {
      const found = set.get(name);
      if (!found) {
        const withPtr = methodSet(ptr(from)).get(name);
        return withPtr ? `o método ${name} tem receptor ponteiro` : `falta o método ${name}`;
      }
      if (found.m.sig !== sig) return `o método ${name} tem assinatura diferente`;
    }
    return null;
  }
  /** Registra o valor que entra num contexto de tipo `to`. */
  function use(e: Expr, from: Type, to: Type, what: string) {
    if (from.k === 'tuple') fail(e, `Valor múltiplo em contexto de valor único (${what}).`);
    if (!assignable(from, to)) {
      const reason =
        isInterface(to) && !isUntyped(from) && from !== T.nil ? `: ${implementsI(from, to)}` : '';
      fail(e, `Não é possível usar ${describe(e, from)} como ${display(to)} em ${what}${reason}.`);
    }
    const c = model.consts.get(e);
    if (c && isUntyped(c.type)) {
      const target = isInterface(to) ? defaultType(c.type) : to;
      const value = representable(c, target, e);
      model.consts.set(e, { value, type: target });
      model.types.set(e, target);
      from = target;
    } else if (isUntyped(from) && from !== T.nil) {
      const target = isInterface(to) ? defaultType(from) : to;
      model.types.set(e, target);
      from = target;
    }
    if (isInterface(to) && !isInterface(from) && from !== T.nil) model.want.set(e, from);
  }
  const describe = (e: Expr, t: Type) => {
    const c = model.consts.get(e);
    if (c) return show(c);
    return `valor do tipo ${display(t)}`;
  };
  /** Valor que perde a forma sem tipo sem contexto (`x := 1`). */
  function settle(e: Expr, t: Type): Type {
    if (t === T.nil) fail(e, 'Uso de nil sem tipo.');
    if (t.k === 'tuple') fail(e, 'Valor múltiplo em contexto de valor único.');
    if (!isUntyped(t)) return t;
    const d = defaultType(t);
    use(e, t, d, 'declaração');
    return d;
  }

  // ---------- expressões ----------
  function single(e: Expr, env: Env, hint?: Type): Type {
    const t = expr(e, env, hint);
    if (t.k === 'tuple')
      fail(
        e,
        t.types.length
          ? `Chamada devolve ${t.types.length} valores onde se espera um.`
          : 'A chamada não devolve valor.',
      );
    return t;
  }
  function expr(e: Expr, env: Env, hint?: Type): Type {
    const t = exprInner(e, env, hint);
    if (!model.types.has(e) || !isUntyped(t)) model.types.set(e, t);
    return model.types.get(e)!;
  }
  function setConst(e: Expr, value: ConstValue, type: Type): Type {
    if (!isUntyped(type)) value = representable({ value, type }, type, e);
    model.consts.set(e, { value, type });
    model.types.set(e, type);
    return type;
  }
  function exprInner(e: Expr, env: Env, hint?: Type): Type {
    switch (e.tag) {
      case 'paren': {
        const t = expr(e.x, env, hint);
        const c = model.consts.get(e.x);
        if (c) model.consts.set(e, c);
        const ref = model.refs.get(e.x);
        if (ref) model.refs.set(e, ref);
        return t;
      }
      case 'lit':
        switch (e.kind) {
          case 'int': {
            const text = e.raw.replace(/_/g, '');
            const v = /^0[0-7]+$/.test(text)
              ? BigInt('0o' + text.slice(1))
              : BigInt(text.replace(/^0([oO])/, '0o'));
            return setConst(e, v, T.uInt);
          }
          case 'float':
            return setConst(e, Number(e.raw.replace(/_/g, '')), T.uFloat);
          case 'char':
            return setConst(e, BigInt(e.text!), T.uRune);
          case 'str':
            return setConst(e, e.text!, T.uString);
        }
        break;
      case 'ident': {
        if (e.name === '_') return fail(e, 'Não se pode ler _ (identificador vazio).');
        const ref = lookup(env, e.name);
        if (!ref) return fail(e, `${e.name} não foi declarado.`, 'unknown-name');
        model.refs.set(e, ref);
        switch (ref.k) {
          case 'var':
            ref.v.used = true;
            capture(env, ref.v);
            return ref.v.type;
          case 'const':
            return setConst(e, ref.c.value, ref.c.type);
          case 'func':
            return funcInfo(ref.decl).type;
          case 'nil':
            return T.nil;
          case 'type':
            return fail(e, `${e.name} é um tipo, não um valor.`);
          case 'builtin':
            return fail(
              e,
              ref.name.startsWith('!')
                ? `${ref.name.slice(1)} não é suportado.`
                : `${e.name} precisa ser chamado.`,
              ref.name.startsWith('!') ? 'unsupported' : 'syntax',
            );
          case 'host':
            return fail(e, `${e.name} é uma operação do jogo e precisa ser chamada.`);
          case 'pkg':
            return fail(e, `Use ${e.name}.Nome para acessar o pacote.`);
          case 'enumns':
            return fail(e, `Use ${e.name}.Valor para escolher uma constante.`);
        }
        break;
      }
      case 'funclit': {
        enable(e, 'def');
        if (e.sig.params.length) enable(e, 'params');
        const ft = sigType(e.sig, env);
        model.captures.set(e, []);
        funcBody(e, e.sig, ft, null, e.body, env);
        return ft;
      }
      case 'composite':
        return composite(e, e.type ? resolveType(e.type, env) : hint, env);
      case 'selector':
        return selector(e, env);
      case 'index':
        return index(e, env, false);
      case 'slice': {
        enable(e, 'list');
        const xt = single(e.x, env);
        let u = under(xt);
        let resultT: Type;
        if (u.k === 'ptr' && under(u.elem).k === 'array') u = under(u.elem);
        if (isString(xt)) {
          if (e.max) fail(e, 'Slice de 3 índices não vale para string.');
          resultT = isUntyped(xt) ? T.string : xt;
          if (isUntyped(xt)) use(e.x, xt, T.string, 'slice');
        } else if (u.k === 'slice') resultT = xt;
        else if (u.k === 'array') {
          if (u === under(xt) && !addressable(e.x)) fail(e, 'Só arrays endereçáveis podem ser fatiados.');
          resultT = slice(u.elem);
        } else return fail(e, `Não é possível fatiar ${display(xt)}.`);
        const bound = u.k === 'array' ? u.len : -1;
        for (const k of [e.lo, e.hi, e.max]) if (k) intIndex(k, env, bound, true);
        const nums = [e.lo, e.hi, e.max].map((k) =>
          k ? (model.consts.get(k)?.value as bigint | undefined) : undefined,
        );
        for (let a = 0; a < 3; a++)
          for (let z = a + 1; z < 3; z++)
            if (nums[a] !== undefined && nums[z] !== undefined && nums[a]! > nums[z]!)
              fail(e, `Índices de slice invertidos: ${nums[a]} > ${nums[z]}.`);
        return resultT;
      }
      case 'assert': {
        const xt = single(e.x, env);
        if (!isInterface(xt))
          return fail(e, `${display(xt)} não é interface; type assertion exige interface.`);
        if (!e.type) return fail(e, 'x.(type) só dentro de switch.');
        const to = resolveType(e.type, env);
        if (!isInterface(to)) {
          const why = implementsI(to, xt);
          if (why) fail(e, `Assertion impossível: ${display(to)} não implementa ${display(xt)} (${why}).`);
        }
        return to;
      }
      case 'call':
        return call(e, env, hint);
      case 'unary':
        return unary(e, env, hint);
      case 'binary':
        return binary(e, env, hint);
      case 'type':
        return fail(e, 'Tipo usado onde se espera um valor.');
    }
    return fail(e, 'Expressão não suportada.', 'unsupported');
  }

  function capture(env: Env, v: Var) {
    if (v.global || v.owner === env.fn) return;
    const at = env.fns.indexOf(v.owner!);
    for (let k = at + 1; k < env.fns.length; k++) {
      const fn = env.fns[k] as Expr;
      const list = model.captures.get(fn);
      if (list && !list.includes(v)) list.push(v);
    }
  }

  function addressable(e: Expr): boolean {
    if (e.tag === 'paren') return addressable(e.x);
    if (e.tag === 'ident') return model.refs.get(e)?.k === 'var';
    if (e.tag === 'unary' && e.op === '*') return true;
    if (e.tag === 'index') {
      const t = under(model.types.get(e.x)!);
      if (t.k === 'slice') return true;
      if (t.k === 'ptr') return true;
      if (t.k === 'array') return addressable(e.x);
      return false;
    }
    if (e.tag === 'selector') {
      const sel = model.sels.get(e);
      if (sel?.k !== 'field') return false;
      return sel.derefBase || sel.path.deref.some(Boolean) || addressable(e.x);
    }
    if (e.tag === 'composite') return false;
    return false;
  }

  function intIndex(e: Expr, env: Env, bound: number, inclusive: boolean) {
    const t = single(e, env);
    if (!isInteger(t) && !(isUntyped(t) && model.consts.get(e) && toInt(model.consts.get(e)!.value) !== null))
      fail(e, `Índice precisa ser inteiro, não ${display(t)}.`);
    if (isUntyped(t)) use(e, t, T.int, 'índice');
    const c = model.consts.get(e);
    if (c) {
      const v = toInt(c.value)!;
      if (v < 0n) fail(e, `Índice ${v} negativo.`);
      if (bound >= 0 && (inclusive ? v > BigInt(bound) : v >= BigInt(bound)))
        fail(e, `Índice ${v} fora do limite (${bound}).`);
    }
  }

  function index(e: Extract<Expr, { tag: 'index' }>, env: Env, commaOk: boolean): Type {
    const xt = single(e.x, env);
    let u = under(xt);
    if (u.k === 'ptr' && under(u.elem).k === 'array') u = under(u.elem);
    if (u.k === 'map') {
      const kt = single(e.index, env, u.key);
      use(e.index, kt, u.key, 'chave do map');
      return commaOk ? tuple([u.value, T.bool]) : u.value;
    }
    if (commaOk) fail(e, 'v, ok := x[i] só vale para map.');
    if (isString(xt)) {
      const c = model.consts.get(e.x);
      intIndex(e.index, env, c ? new TextEncoder().encode(String(c.value)).length : -1, false);
      return T.uint8;
    }
    if (u.k === 'slice') {
      enable(e, 'list');
      intIndex(e.index, env, -1, false);
      return u.elem;
    }
    if (u.k === 'array') {
      enable(e, 'list');
      intIndex(e.index, env, u.len, false);
      return u.elem;
    }
    return fail(e, `Não é possível indexar ${display(xt)}.`);
  }

  /** Busca campo ou método por nome, com promoção. */
  function findMember(
    t: Type,
    name: string,
  ): {
    field?: { path: Path; type: Type };
    method?: { path: Path; m: MethodInfo; owner: NamedType; recvType: Type };
  } | null {
    let level: { type: Type; path: Path }[] = [{ type: t, path: { index: [], deref: [] } }];
    for (let depth = 0; depth < 8 && level.length; depth++) {
      const hits: ReturnType<typeof findMember>[] = [];
      const next: { type: Type; path: Path }[] = [];
      for (const { type, path } of level) {
        const pointer = under(type).k === 'ptr' && type.k !== 'named';
        const base = pointer ? (type as { elem: Type }).elem : type;
        if (base.k === 'named' && !isInterface(base)) {
          const m = base.methods.get(name);
          if (m) hits.push({ method: { path, m, owner: base, recvType: type } });
        }
        const u = under(base);
        if (u.k === 'struct')
          u.fields.forEach((field, k) => {
            const p = { index: [...path.index, k], deref: [...path.deref, pointer && depth > 0] };
            if (field.name === name) hits.push({ field: { path: p, type: field.type } });
            if (field.embedded) next.push({ type: field.type, path: p });
          });
      }
      if (hits.length > 1) return null;
      if (hits.length === 1) return hits[0]!;
      level = next;
    }
    return null;
  }

  function selector(e: Extract<Expr, { tag: 'selector' }>, env: Env): Type {
    if (e.x.tag === 'ident') {
      const ref = lookup(env, e.x.name);
      if (ref?.k === 'pkg') {
        imported.get(ref.name)!.used = true;
        model.refs.set(e.x, ref);
        const key = `${ref.name}.${e.sel}`;
        const c = NATIVE_CONSTS[key];
        if (c) {
          model.sels.set(e, { k: 'const', c });
          return setConst(e, c.value, c.type);
        }
        if (NATIVE_FUNCS[key] || GENERIC_FUNCS.has(key)) {
          model.sels.set(e, { k: 'native', pkg: ref.name, name: e.sel });
          if (ref.name === 'math') enable(e, 'math');
          return NATIVE_FUNCS[key] ?? func([], []);
        }
        if (/^[a-z]/.test(e.sel)) return fail(e, `${key} não é exportado (nome começa com minúscula).`);
        return fail(e, `${key} não existe no perfil Go do jogo.`, 'unsupported');
      }
      if (ref?.k === 'enumns') {
        model.refs.set(e.x, ref);
        const at = ref.type.enumOf!.indexOf(e.sel);
        if (at < 0) return fail(e, `${e.x.name}.${e.sel} não existe.`, 'unknown-name');
        const c: Const = { value: BigInt(at), type: ref.type };
        model.sels.set(e, { k: 'const', c });
        return setConst(e, c.value, c.type);
      }
      if (ref?.k === 'type')
        return fail(e, 'Expressões de método (T.Metodo) não são suportadas.', 'unsupported');
    }
    const xt = single(e.x, env);
    if (isInterface(xt)) {
      const sig = ifaceMethods(xt).get(e.sel);
      if (!sig) return fail(e, `${display(xt)} não tem o método ${e.sel}.`);
      model.sels.set(e, { k: 'iface', name: e.sel });
      return sig;
    }
    const derefBase = under(xt).k === 'ptr' && xt.k !== 'named';
    if (derefBase && isInterface((xt as { elem: Type }).elem))
      return fail(e, 'Ponteiro para interface não tem métodos.');
    const found = findMember(xt, e.sel);
    if (!found) {
      return fail(e, `${display(xt)} não tem campo nem método ${e.sel}.`);
    }
    if (found!.field) {
      model.sels.set(e, { k: 'field', path: found!.field.path, derefBase });
      return found!.field.type;
    }
    const { path, m, owner, recvType } = found!.method!;
    // receptor efetivo: tipo no fim do caminho
    const atPtr = recvType.k === 'ptr' || (path.index.length === 0 && derefBase);
    const addr = m.pointer && !atPtr;
    if (addr && path.index.length === 0 && !addressable(e.x) && !derefBase)
      fail(e, `Não é possível chamar o método ponteiro ${e.sel} num valor não endereçável.`);
    model.sels.set(e, {
      k: 'method',
      path,
      derefBase,
      method: m,
      recv: owner,
      addr,
      deref: !m.pointer && atPtr,
    });
    return m.sig;
  }

  function composite(e: Extract<Expr, { tag: 'composite' }>, t: Type | undefined, env: Env): Type {
    if (!t) return fail(e, 'Literal composto sem tipo.');
    let lit = t;
    if (!e.type && under(t).k === 'ptr') {
      lit = (under(t) as { elem: Type }).elem;
      model.types.set(e, t);
    }
    if (e.type?.k === 'array' && !e.type.len) {
      // [...]T{...}
      const elem = resolveType(e.type.elem, env);
      let max = 0,
        cur = 0;
      for (const el of e.elts) {
        if (el.key) cur = Number(constInt(el.key, env, 'índice do literal'));
        cur++;
        max = Math.max(max, cur);
      }
      lit = arrayType(max, elem);
      model.typeOf.set(e.type, lit);
    }
    model.typeOf.set(e as unknown as TypeExpr, lit);
    const u = under(lit);
    if (u.k === 'struct') {
      enable(e, 'tuple');
      if (!e.elts.length) return t;
      const keyed = e.elts[0]!.key !== null;
      if (e.elts.some((el) => (el.key !== null) !== keyed))
        fail(e, 'Misture campos nomeados e posicionais não.');
      if (!keyed && e.elts.length !== u.fields.length)
        fail(e, `Literal de ${display(lit)} precisa de ${u.fields.length} valores.`);
      const seen = new Set<string>();
      e.elts.forEach((el, k) => {
        let field = u.fields[k]!;
        if (keyed) {
          if (el.key!.tag !== 'ident') fail(el.key!, 'Chave de struct precisa ser nome de campo.');
          const name = (el.key as { name: string }).name;
          const at = u.fields.findIndex((fl) => fl.name === name);
          if (at < 0) fail(el.key!, `${display(lit)} não tem o campo ${name}.`);
          if (seen.has(name)) fail(el.key!, `Campo ${name} repetido.`);
          seen.add(name);
          field = u.fields[at]!;
          model.refs.set(el.key!, { k: 'const', c: { value: BigInt(at), type: T.int } });
        }
        const vt = single(el.value, env, field.type);
        use(el.value, vt, field.type, `campo ${field.name}`);
      });
      return t;
    }
    if (u.k === 'slice' || u.k === 'array') {
      enable(e, 'list');
      let cur = 0n;
      const seen = new Set<bigint>();
      for (const el of e.elts) {
        if (el.key) cur = constInt(el.key, env, 'índice do literal');
        if (cur < 0n) fail(el.key ?? e, 'Índice negativo no literal.');
        if (u.k === 'array' && cur >= BigInt(u.len))
          fail(el.value, `Índice ${cur} fora do array de ${u.len}.`);
        if (seen.has(cur)) fail(el.value, `Índice ${cur} repetido no literal.`);
        seen.add(cur);
        const vt = single(el.value, env, u.elem);
        use(el.value, vt, u.elem, 'elemento');
        cur++;
      }
      return t;
    }
    if (u.k === 'map') {
      enableMap(e, u.value);
      const keys = new Set<string>();
      for (const el of e.elts) {
        if (!el.key) fail(el.value, 'Literal de map precisa de chave: valor.');
        const kt = single(el.key!, env, u.key);
        use(el.key!, kt, u.key, 'chave');
        const c = model.consts.get(el.key!);
        if (c) {
          const id = `${typeof c.value}:${String(c.value)}`;
          if (keys.has(id)) fail(el.key!, `Chave ${String(c.value)} duplicada no literal de map.`);
          keys.add(id);
        }
        const vt = single(el.value, env, u.value);
        use(el.value, vt, u.value, 'valor');
      }
      return t;
    }
    return fail(e, `Literal composto inválido para ${display(t)}.`);
  }

  function unary(e: Extract<Expr, { tag: 'unary' }>, env: Env, hint?: Type): Type {
    switch (e.op) {
      case '&': {
        enable(e, 'variables');
        const x = e.x.tag === 'paren' ? e.x.x : e.x;
        if (x.tag === 'composite') {
          const t = single(
            x,
            env,
            hint && under(hint).k === 'ptr' ? (under(hint) as { elem: Type }).elem : undefined,
          );
          return ptr(t);
        }
        const t = single(e.x, env);
        if (!addressable(e.x)) fail(e, 'Não é possível obter o endereço desse valor.');
        return ptr(t);
      }
      case '*': {
        const t = single(e.x, env);
        const u = under(t);
        if (t === T.nil) return fail(e, 'Desreferência de nil.');
        if (u.k !== 'ptr') return fail(e, `Não é possível desreferenciar ${display(t)}.`);
        return u.elem;
      }
      case '<-': {
        enable(e, 'def');
        const t = single(e.x, env);
        const u = under(t);
        if (u.k !== 'chan') return fail(e, `Recepção exige canal, não ${display(t)}.`);
        if (u.dir === 'send') return fail(e, 'Não se recebe de canal só de envio.');
        return u.elem;
      }
      case '!': {
        enable(e, 'bool');
        const t = single(e.x, env);
        if (!isBool(t)) return fail(e, `Operador ! exige bool, não ${display(t)}.`);
        const c = model.consts.get(e.x);
        if (c) return setConst(e, !c.value, t);
        return t;
      }
      default: {
        const t = single(e.x, env, hint);
        const c = model.consts.get(e.x);
        const literal = e.op === '-' && e.x.tag === 'lit';
        if (!literal) enable(e, 'math');
        if (e.op === '^') {
          if (!isInteger(t)) return fail(e, `Operador ^ exige inteiro, não ${display(t)}.`);
        } else if (!isNumeric(t)) return fail(e, `Operador ${e.op} exige número, não ${display(t)}.`);
        if (c) {
          let v: ConstValue = c.value;
          if (e.op === '-') v = typeof v === 'bigint' ? -v : -(v as number);
          if (e.op === '^') {
            const n = basicName(t);
            const bits = n && INT_BITS[n];
            v = bits && !bits[1] ? BigInt.asUintN(bits[0], ~(v as bigint)) : ~(v as bigint);
          }
          return setConst(e, v, t);
        }
        return t;
      }
    }
  }

  function binary(e: Extract<Expr, { tag: 'binary' }>, env: Env, hint?: Type): Type {
    const op = e.op;
    if (op === '&&' || op === '||') {
      enable(e, 'bool');
      const a = single(e.l, env),
        b2 = single(e.r, env);
      if (!isBool(a) || !isBool(b2)) return fail(e, `Operador ${op} exige bool.`);
      const ca = model.consts.get(e.l),
        cb = model.consts.get(e.r);
      const t = isUntyped(a) && isUntyped(b2) ? T.uBool : isUntyped(a) ? b2 : a;
      if (!isUntyped(a) && !isUntyped(b2) && a !== b2)
        fail(e, `Tipos diferentes em ${op}: ${display(a)} e ${display(b2)}.`);
      if (isUntyped(a) && !isUntyped(t)) use(e.l, a, t, op);
      if (isUntyped(b2) && !isUntyped(t)) use(e.r, b2, t, op);
      if (ca && cb) return setConst(e, op === '&&' ? !!ca.value && !!cb.value : !!ca.value || !!cb.value, t);
      return t;
    }
    if (op === '<<' || op === '>>') {
      enable(e, 'math');
      const a = single(e.l, env, hint),
        b2 = single(e.r, env);
      if (
        !isInteger(b2) &&
        !(isUntyped(b2) && model.consts.get(e.r) && toInt(model.consts.get(e.r)!.value) !== null)
      )
        return fail(e.r, 'Deslocamento exige inteiro.');
      if (isUntyped(b2)) use(e.r, b2, T.uint, 'deslocamento');
      const cb = model.consts.get(e.r);
      if (cb && toInt(cb.value)! < 0n) fail(e.r, 'Deslocamento negativo.');
      const ca = model.consts.get(e.l);
      if (ca && cb) {
        const x = toInt(ca.value);
        if (x === null) return fail(e, 'Deslocamento de constante não inteira.');
        const n = toInt(cb.value)!;
        if (n > 10_000n) return fail(e, 'Deslocamento grande demais.');
        return setConst(e, op === '<<' ? x << n : x >> n, isUntyped(a) ? T.uInt : a);
      }
      let lt = a;
      if (isUntyped(a)) {
        lt = hint && isInteger(hint) ? hint : T.int;
        use(e.l, a, lt, 'deslocamento');
      }
      if (!isInteger(lt)) return fail(e, `Deslocamento exige inteiro, não ${display(lt)}.`);
      return lt;
    }
    const cmp = COMPARE.has(op);
    enable(e, cmp ? 'compare' : 'math');
    const a = single(e.l, env),
      b2 = single(e.r, env);
    // unificação de tipos
    let t: Type;
    if (a === T.nil || b2 === T.nil) {
      if (!cmp || (op !== '==' && op !== '!=')) return fail(e, `Operador ${op} com nil.`);
      const other = a === T.nil ? b2 : a;
      if (other === T.nil) return fail(e, 'nil == nil não é permitido.');
      if (!['ptr', 'slice', 'map', 'chan', 'func', 'interface'].includes(under(other).k))
        return fail(e, `Não se compara ${display(other)} com nil.`);
      return T.bool;
    }
    if (isUntyped(a) && isUntyped(b2)) {
      const rank = (x: Type) => ['untyped int', 'untyped rune', 'untyped float'].indexOf(basicName(x)!);
      if (isNumeric(a) && isNumeric(b2)) t = rank(a) >= rank(b2) ? a : b2;
      else if (a !== b2) return fail(e, `Tipos incompatíveis em ${op}: ${display(a)} e ${display(b2)}.`);
      else t = a;
    } else if (isUntyped(a)) {
      use(e.l, a, b2, `operador ${op}`);
      t = b2;
    } else if (isUntyped(b2)) {
      use(e.r, b2, a, `operador ${op}`);
      t = a;
    } else if (a !== b2) {
      if (
        cmp &&
        (op === '==' || op === '!=') &&
        (isInterface(a) || isInterface(b2)) &&
        (assignable(a, b2) || assignable(b2, a))
      ) {
        if (!isInterface(a)) model.want.set(e.l, a);
        if (!isInterface(b2)) model.want.set(e.r, b2);
        return T.bool;
      }
      return fail(e, `Tipos diferentes em ${op}: ${display(a)} e ${display(b2)}.`);
    } else t = a;
    const u = under(t);
    if (cmp) {
      if (op === '==' || op === '!=') {
        if (!comparable(t)) return fail(e, `${display(t)} só pode ser comparado com nil.`);
      } else if (!isNumeric(t) && !isString(t)) return fail(e, `Operador ${op} não ordena ${display(t)}.`);
    } else if (op === '+') {
      if (!isNumeric(t) && !isString(t)) return fail(e, `Operador + não vale para ${display(t)}.`);
    } else if (['%', '&', '|', '^', '&^'].includes(op)) {
      if (!isInteger(t)) return fail(e, `Operador ${op} exige inteiro, não ${display(t)}.`);
    } else if (!isNumeric(t)) return fail(e, `Operador ${op} exige número, não ${display(t)}.`);
    void u;
    const ca = model.consts.get(e.l),
      cb = model.consts.get(e.r);
    if (ca && cb) {
      if ((op === '/' || op === '%') && (cb.value === 0n || cb.value === 0) && isInteger(t))
        return fail(e, 'Divisão de constante por zero.');
      if (op === '/' && cb.value === 0) return fail(e, 'Divisão de constante por zero.');
      const v = foldBinary(op, ca.value, cb.value, isInteger(t) && !(isUntyped(t) && isFloat(t)));
      if (cmp) return setConst(e, v, isUntyped(t) ? T.uBool : T.bool);
      return setConst(e, isInteger(t) && !isUntyped(t) ? v : v, t);
    }
    if ((op === '/' || op === '%') && cb && (cb.value === 0n || cb.value === 0) && isInteger(t))
      fail(e, 'Divisão inteira por zero.');
    return cmp ? T.bool : t;
  }
  function foldBinary(op: string, x: ConstValue, y: ConstValue, integer: boolean): ConstValue {
    if (typeof x === 'string' && typeof y === 'string') {
      if (op === '+') return x + y;
      return compareConst(op, x < y ? -1 : x > y ? 1 : 0);
    }
    if (typeof x === 'boolean') return op === '==' ? x === y : x !== y;
    if (integer && typeof x === 'bigint' && typeof y === 'bigint') {
      switch (op) {
        case '+':
          return x + y;
        case '-':
          return x - y;
        case '*':
          return x * y;
        case '/':
          return x / y;
        case '%':
          return x % y;
        case '&':
          return x & y;
        case '|':
          return x | y;
        case '^':
          return x ^ y;
        case '&^':
          return x & ~y;
      }
      return compareConst(op, x < y ? -1 : x > y ? 1 : 0);
    }
    const a = Number(x),
      c = Number(y);
    switch (op) {
      case '+':
        return a + c;
      case '-':
        return a - c;
      case '*':
        return a * c;
      case '/':
        return a / c;
    }
    return compareConst(op, a < c ? -1 : a > c ? 1 : 0);
  }
  const compareConst = (op: string, k: number) =>
    op === '=='
      ? k === 0
      : op === '!='
        ? k !== 0
        : op === '<'
          ? k < 0
          : op === '<='
            ? k <= 0
            : op === '>'
              ? k > 0
              : k >= 0;

  function typeArg(e: Expr, env: Env): Type {
    if (e.tag === 'type') return resolveType(e.type, env);
    if (e.tag === 'paren') return typeArg(e.x, env);
    if (e.tag === 'ident') {
      const ref = lookup(env, e.name);
      if (ref?.k === 'type') return ref.type;
      if (ref?.k === 'enumns') return ref.type;
    }
    if (e.tag === 'selector' && e.x.tag === 'ident' && lookup(env, e.x.name)?.k === 'pkg')
      return resolveType({ ...(e as Pos), k: 'name', pkg: e.x.name, name: e.sel }, env);
    if (e.tag === 'unary' && e.op === '*') return ptr(typeArg(e.x, env));
    return fail(e, 'Esperado um tipo.');
  }
  function isTypeExpr(e: Expr, env: Env): boolean {
    if (e.tag === 'type') return true;
    if (e.tag === 'paren') return isTypeExpr(e.x, env);
    if (e.tag === 'ident') {
      const k = lookup(env, e.name)?.k;
      return k === 'type' || k === 'enumns';
    }
    if (e.tag === 'selector' && e.x.tag === 'ident') {
      const ref = lookup(env, e.x.name);
      return (
        ref?.k === 'pkg' &&
        /^[A-Z]/.test(e.sel) &&
        !NATIVE_FUNCS[`${ref.name}.${e.sel}`] &&
        !NATIVE_CONSTS[`${ref.name}.${e.sel}`] &&
        !GENERIC_FUNCS.has(`${ref.name}.${e.sel}`)
      );
    }
    if (e.tag === 'unary' && e.op === '*') return isTypeExpr(e.x, env);
    return false;
  }

  function args(
    e: Extract<Expr, { tag: 'call' }>,
    env: Env,
    params: Type[],
    variadic: boolean,
    what: string,
  ) {
    // f(g()) com g multivalor
    if (e.args.length === 1 && e.args[0]!.tag === 'call' && !e.spread) {
      const t = expr(e.args[0]!, env, params[0]);
      if (t.k === 'tuple' && t.types.length !== 1) {
        const ok = variadic ? t.types.length >= params.length - 1 : t.types.length === params.length;
        if (!ok)
          fail(
            e,
            `${what} recebe ${params.length} argumentos, mas a chamada interna devolve ${t.types.length}.`,
          );
        t.types.forEach((tt, k) => {
          const p = variadic && k >= params.length - 1 ? (params.at(-1) as { elem: Type }).elem : params[k]!;
          if (!assignable(tt, p))
            fail(e, `Argumento ${k + 1} de ${what}: ${display(tt)} não serve como ${display(p)}.`);
        });
        model.want.set(e.args[0]!, t);
        return;
      }
    }
    if (e.spread) {
      if (!variadic) fail(e, `${what} não é variádica; ... não se aplica.`);
      if (e.args.length !== params.length) fail(e, `${what} espera ${params.length} argumentos com ...`);
    } else if (variadic ? e.args.length < params.length - 1 : e.args.length !== params.length)
      fail(
        e,
        `${what} espera ${variadic ? 'ao menos ' + (params.length - 1) : params.length} argumento(s), recebeu ${e.args.length}.`,
      );
    e.args.forEach((a, k) => {
      const p =
        variadic && k >= params.length - 1 && !e.spread ? (params.at(-1) as { elem: Type }).elem : params[k]!;
      const t = single(a, env, p);
      use(a, t, p, `argumento ${k + 1} de ${what}`);
    });
  }

  function call(e: Extract<Expr, { tag: 'call' }>, env: Env, hint?: Type): Type {
    const fn = e.fn.tag === 'paren' ? e.fn.x : e.fn;
    // conversão de tipo
    if (isTypeExpr(fn, env)) {
      const to = typeArg(fn, env);
      if (e.args.length !== 1 || e.spread) return fail(e, `Conversão para ${display(to)} exige um valor.`);
      const a = e.args[0]!;
      const from = single(a, env, to);
      model.calls.set(e, { k: 'conv', to });
      const c = model.consts.get(a);
      if (
        c &&
        (isNumeric(to) || isString(to) || isBool(to)) &&
        (isNumeric(from) || isString(from) || isBool(from))
      ) {
        if (isString(to) && isInteger(from)) {
          const cp = Number(toInt(c.value));
          return setConst(
            e,
            cp >= 0 && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff) ? String.fromCodePoint(cp) : '�',
            to,
          );
        }
        if (isInteger(to) && isFloat(from) && !isUntyped(from))
          return fail(e, 'Conversão de constante float tipada para inteiro truncaria.');
        if (isInteger(to) && typeof c.value === 'number' && !Number.isInteger(c.value))
          return fail(e, `Constante ${c.value} truncada em ${display(to)}.`);
        return setConst(e, representable(c, to, a), to);
      }
      if (!convertible(from, to))
        return fail(e, `Não é possível converter ${display(from)} para ${display(to)}.`);
      if (isUntyped(from))
        use(
          a,
          from,
          isInterface(to)
            ? defaultType(from)
            : isString(to) && isInteger(from)
              ? T.int32
              : isNumeric(to) && isNumeric(from)
                ? to
                : defaultType(from),
          'conversão',
        );
      if (isInterface(to) && !isInterface(from)) model.want.set(a, model.types.get(a)!);
      return to;
    }
    if (fn.tag === 'ident') {
      const ref = lookup(env, fn.name);
      if (ref?.k === 'builtin') {
        model.refs.set(fn, ref);
        model.calls.set(e, { k: 'builtin', name: ref.name });
        return builtin(e, ref.name, env, hint);
      }
      if (ref?.k === 'host') {
        model.refs.set(fn, ref);
        const sig = hostSigs.get(ref.name)!;
        if (!context.knownFunctions.includes(ref.name) && !FALLBACK[ref.name])
          return fail(fn, `Operação ${ref.name} não existe no jogo.`, 'unknown-name');
        permit(fn, ref.name);
        if (e.spread) fail(e, 'Operações do jogo não aceitam ...');
        const params = sig.overloads.find((p) => p.length === e.args.length);
        if (!params)
          return fail(
            e,
            `${ref.name}() aceita ${[...new Set(sig.overloads.map((p) => p.length))].join(' ou ')} argumento(s).`,
          );
        e.args.forEach((a, k) => {
          const t = single(a, env, params[k]);
          use(a, t, params[k]!, `argumento ${k + 1} de ${ref.name}()`);
        });
        model.calls.set(e, { k: 'host', name: ref.name, result: sig.result, ok: sig.ok, params });
        if (!sig.result) return tuple([]);
        return sig.ok ? tuple([sig.result, T.bool]) : sig.result;
      }
    }
    if (fn.tag === 'selector' && fn.x.tag === 'ident' && lookup(env, fn.x.name)?.k === 'pkg') {
      const pkg = (lookup(env, fn.x.name) as { name: string }).name;
      const key = `${pkg}.${fn.sel}`;
      if (GENERIC_FUNCS.has(key)) {
        selector(fn, env);
        model.calls.set(e, { k: 'native', pkg, name: fn.sel });
        return generic(e, key, env);
      }
      if (pkg === 'fmt' && fn.sel.startsWith('Print')) permit(fn, 'print');
    }
    const ft = single(e.fn, env);
    const u = under(ft);
    if (u.k !== 'func') return fail(e, `${display(ft)} não é função.`);
    const sel = model.sels.get(fn);
    const ref = model.refs.get(fn);
    const name =
      sel?.k === 'native'
        ? `${sel.pkg}.${sel.name}`
        : fn.tag === 'ident'
          ? fn.name
          : fn.tag === 'selector'
            ? fn.sel
            : 'função';
    args(e, env, u.params, u.variadic, `${name}()`);
    model.calls.set(
      e,
      sel?.k === 'native'
        ? { k: 'native', pkg: sel.pkg, name: sel.name }
        : ref?.k === 'func'
          ? { k: 'func', decl: ref.decl }
          : sel?.k === 'method' || sel?.k === 'iface'
            ? { k: 'method' }
            : { k: 'value' },
    );
    if (u.results.length === 1) return u.results[0]!;
    return tuple(u.results);
  }

  function convertible(from: Type, to: Type): boolean {
    if (assignable(from, to)) return true;
    const fu = under(from),
      tu = under(to);
    if (isUntyped(from) && isNumeric(from) && isNumeric(to)) return true;
    if (fu === tu) return true;
    if (fu.k === 'ptr' && tu.k === 'ptr' && under(fu.elem) === under(tu.elem)) return true;
    if (isNumeric(from) && isNumeric(to)) return true;
    if (isString(to) && isInteger(from)) return true;
    if (
      isString(to) &&
      fu.k === 'slice' &&
      (basicName(fu.elem) === 'uint8' || basicName(fu.elem) === 'int32')
    )
      return true;
    if (
      isString(from) &&
      tu.k === 'slice' &&
      (basicName(tu.elem) === 'uint8' || basicName(tu.elem) === 'int32')
    )
      return true;
    if (fu.k === 'slice' && tu.k === 'array' && fu.elem === tu.elem) return true;
    return false;
  }

  function generic(e: Extract<Expr, { tag: 'call' }>, key: string, env: Env): Type {
    const sliceArg = (k: number) => {
      const t = single(e.args[k]!, env);
      if (under(t).k !== 'slice') fail(e.args[k]!, `${key} espera um slice, não ${display(t)}.`);
      return t;
    };
    const ordered = (t: Type) => {
      const elem = (under(t) as { elem: Type }).elem;
      if (!isNumeric(elem) && !isString(elem))
        fail(e, `${key} exige elementos ordenáveis, não ${display(elem)}.`);
      return elem;
    };
    if (e.spread) fail(e, `${key} não aceita ...`);
    switch (key) {
      case 'sort.Slice':
      case 'sort.SliceStable': {
        if (e.args.length !== 2) return fail(e, `${key} recebe (slice, less).`);
        sliceArg(0);
        const less = single(e.args[1]!, env, func([T.int, T.int], [T.bool]));
        use(e.args[1]!, less, func([T.int, T.int], [T.bool]), key);
        return tuple([]);
      }
      case 'slices.Contains':
      case 'slices.Index': {
        if (e.args.length !== 2) return fail(e, `${key} recebe (slice, valor).`);
        const st = sliceArg(0);
        const elem = (under(st) as { elem: Type }).elem;
        if (!comparable(elem)) fail(e, `${key} exige elementos comparáveis.`);
        const vt = single(e.args[1]!, env, elem);
        use(e.args[1]!, vt, elem, key);
        return key === 'slices.Contains' ? T.bool : T.int;
      }
      case 'slices.Sort':
      case 'slices.Reverse': {
        if (e.args.length !== 1) return fail(e, `${key} recebe um slice.`);
        const st = sliceArg(0);
        if (key === 'slices.Sort') ordered(st);
        return tuple([]);
      }
      default: {
        if (e.args.length !== 1) return fail(e, `${key} recebe um slice.`);
        return ordered(sliceArg(0));
      }
    }
  }

  function builtin(e: Extract<Expr, { tag: 'call' }>, name: string, env: Env, hint?: Type): Type {
    if (name.startsWith('!'))
      return fail(e, `${name.slice(1)} não é suportado no perfil Go do jogo.`, 'unsupported');
    const n = e.args.length;
    const need = (min: number, max = min) => {
      if (n < min || n > max)
        fail(e, `${name}() espera ${min === max ? min : `${min} a ${max}`} argumento(s), recebeu ${n}.`);
    };
    if (e.spread && name !== 'append') fail(e, `${name}() não aceita ...`);
    switch (name) {
      case 'len':
      case 'cap': {
        need(1);
        const t = single(e.args[0]!, env);
        let u = under(t);
        if (u.k === 'ptr' && under(u.elem).k === 'array') u = under(u.elem);
        const ok =
          name === 'len'
            ? isString(t) || ['slice', 'array', 'map', 'chan'].includes(u.k)
            : ['slice', 'array', 'chan'].includes(u.k);
        if (!ok) return fail(e, `${name}() não vale para ${display(t)}.`);
        if (isUntyped(t)) use(e.args[0]!, t, T.string, name);
        const c = model.consts.get(e.args[0]!);
        if (c && typeof c.value === 'string')
          return setConst(e, BigInt(new TextEncoder().encode(c.value).length), T.int);
        if (u.k === 'array' && !hasCall(e.args[0]!)) return setConst(e, BigInt(u.len), T.int);
        return T.int;
      }
      case 'append': {
        enable(e, 'list');
        if (n < 1) return fail(e, 'append() precisa de um slice.');
        const st = single(e.args[0]!, env, hint);
        if (st === T.nil) return fail(e, 'append(nil, ...) precisa de tipo: use []T(nil).');
        const u = under(st);
        if (u.k !== 'slice') return fail(e, `append() exige slice, não ${display(st)}.`);
        if (e.spread) {
          if (n !== 2) fail(e, 'append(s, outro...) recebe dois argumentos.');
          const ot = single(e.args[1]!, env, st);
          if (isString(ot) && basicName(u.elem) === 'uint8') {
            if (isUntyped(ot)) use(e.args[1]!, ot, T.string, 'append');
          } else use(e.args[1]!, ot, slice(u.elem), 'append');
        } else
          e.args.slice(1).forEach((a, k) => {
            const t = single(a, env, u.elem);
            use(a, t, u.elem, `elemento ${k + 1} de append()`);
          });
        return st;
      }
      case 'make': {
        if (n < 1) return fail(e, 'make() precisa de um tipo.');
        const t = typeArg(e.args[0]!, env);
        model.types.set(e.args[0]!, t);
        const u = under(t);
        if (u.k === 'slice') {
          enable(e, 'list');
          need(2, 3);
        } else if (u.k === 'map') {
          enableMap(e, u.value);
          need(1, 2);
        } else if (u.k === 'chan') {
          enable(e, 'def');
          need(1, 2);
        } else return fail(e, `make() não cria ${display(t)}.`);
        for (const a of e.args.slice(1)) intIndex(a, env, -1, true);
        if (n === 3) {
          const l = model.consts.get(e.args[1]!),
            c = model.consts.get(e.args[2]!);
          if (l && c && (l.value as bigint) > (c.value as bigint)) fail(e, 'make: len maior que cap.');
        }
        return t;
      }
      case 'new': {
        need(1);
        enable(e, 'variables');
        const t = typeArg(e.args[0]!, env);
        model.types.set(e.args[0]!, t);
        return ptr(t);
      }
      case 'delete': {
        need(2);
        const t = single(e.args[0]!, env);
        const u = under(t);
        if (u.k !== 'map') return fail(e, `delete() exige map, não ${display(t)}.`);
        const kt = single(e.args[1]!, env, u.key);
        use(e.args[1]!, kt, u.key, 'delete');
        return tuple([]);
      }
      case 'copy': {
        need(2);
        const dt = single(e.args[0]!, env),
          st = single(e.args[1]!, env);
        const du = under(dt);
        if (du.k !== 'slice') return fail(e, 'copy() exige slice de destino.');
        if (isString(st) && basicName(du.elem) === 'uint8') {
          if (isUntyped(st)) use(e.args[1]!, st, T.string, 'copy');
        } else if (under(st).k !== 'slice' || (under(st) as { elem: Type }).elem !== du.elem)
          fail(e, 'copy() exige slices do mesmo tipo de elemento.');
        return T.int;
      }
      case 'panic': {
        need(1);
        enable(e, 'exceptions');
        const t = single(e.args[0]!, env);
        use(e.args[0]!, t, T.any, 'panic');
        return tuple([]);
      }
      case 'recover':
        need(0);
        enable(e, 'exceptions');
        return T.any;
      case 'print':
      case 'println':
        return fail(e, `${name}() escreve no stderr; use fmt.Println.`, 'unsupported');
      case 'min':
      case 'max': {
        if (n < 1) return fail(e, `${name}() precisa de argumentos.`);
        enable(e, 'math');
        const ts = e.args.map((a) => single(a, env));
        let t = ts.find((x) => !isUntyped(x));
        if (t) ts.forEach((x, k) => use(e.args[k]!, x, t!, name));
        else t = ts.reduce((acc, x) => (isFloat(x) ? x : acc));
        if (!isNumeric(t) && !isString(t)) return fail(e, `${name}() exige valores ordenáveis.`);
        if (ts.some((x) => isString(x) !== isString(t!)))
          return fail(e, `${name}() exige valores do mesmo tipo.`);
        const cs = e.args.map((a) => model.consts.get(a));
        if (cs.every(Boolean)) {
          const vals = cs.map((c) => c!.value);
          const best = vals.reduce((x, y) => ((name === 'min' ? y < x : y > x) ? y : x));
          return setConst(e, best, t);
        }
        return t;
      }
      case 'clear': {
        need(1);
        const t = single(e.args[0]!, env);
        if (!['map', 'slice'].includes(under(t).k)) return fail(e, 'clear() exige map ou slice.');
        return tuple([]);
      }
      case 'close': {
        need(1);
        const t = single(e.args[0]!, env);
        const u = under(t);
        if (u.k !== 'chan') return fail(e, 'close() exige canal.');
        if (u.dir === 'recv') return fail(e, 'Não se fecha canal só de recepção.');
        return tuple([]);
      }
    }
    return fail(e, `${name} não suportado.`, 'unsupported');
  }
  const hasCall = (e: Expr): boolean =>
    e.tag === 'call' ||
    (e.tag === 'unary' && e.op === '<-') ||
    ('x' in e && typeof e.x === 'object' && e.x !== null && 'tag' in e.x && hasCall(e.x as Expr)) ||
    (e.tag === 'index' && hasCall(e.index));

  // ---------- funções ----------
  const infos = new Map<object, FuncInfo>();
  function funcInfo(decl: FuncDecl): FuncInfo {
    let info = infos.get(decl);
    if (!info) {
      const type = sigType(decl.sig, pkgEnv);
      info = { type, recv: null, params: [], results: [], named: false };
      infos.set(decl, info);
    }
    return info;
  }
  function newVar(name: string, type: Type, at: Pos, env: Env | null): Var {
    return { name, type, global: !env, pos: at, used: false, owner: env?.fn ?? null };
  }
  function funcBody(
    node: object,
    sig: Signature,
    type: FuncType,
    recv: FuncDecl['recv'],
    body: Block,
    outer: Env,
  ) {
    const env: Env = {
      scopes: [...outer.scopes, new Map()],
      fn: node,
      fns: [...outer.fns, node],
      results: type.results,
      namedResults: sig.results.some((p) => p.name),
      loops: 0,
      breaks: 0,
      labels: new Map(),
    };
    const scope = env.scopes.at(-1)!;
    const info: FuncInfo = infos.get(node) ?? { type, recv: null, params: [], results: [], named: false };
    info.type = type;
    info.named = env.namedResults;
    if (recv) {
      const t = model.typeOf.get(recv.type)!;
      if (recv.name && recv.name !== '_') {
        info.recv = newVar(recv.name, t, recv.pos, env);
        info.recv.used = true;
        declare(scope, recv.name, { k: 'var', v: info.recv }, recv.pos);
      }
    }
    info.params = sig.params.map((p, k) => {
      if (!p.name || p.name === '_') return null;
      const v = newVar(p.name, type.params[k]!, p.pos, env);
      v.used = true;
      declare(scope, p.name, { k: 'var', v }, p.pos);
      return v;
    });
    if (sig.results.some((p) => p.name) && sig.results.some((p) => !p.name))
      fail(body, 'Misture resultados nomeados e sem nome não.');
    info.results = sig.results.map((p, k) => {
      if (!p.name || p.name === '_') return null;
      const v = newVar(p.name, type.results[k]!, p.pos, env);
      v.used = true;
      declare(scope, p.name, { k: 'var', v }, p.pos);
      return v;
    });
    infos.set(node, info);
    model.info.set(node, info);
    block(body.body, env, false);
    if (type.results.length && !terminates(body))
      fail({ line: endLine(body), column: 1 }, 'Falta return no fim da função.');
  }
  const endLine = (b: Block) => {
    const last = b.body.at(-1);
    return last ? last.line : b.line;
  };

  // ---------- declarações locais ----------
  function valueSpec(spec: ValueSpec, env: Env | null, kind: 'var' | 'const', scope: Scope) {
    const e = env ?? pkgEnv;
    if (kind === 'const') {
      const declared = spec.type ? resolveType(spec.type, e) : null;
      spec.names.forEach((n, k) => {
        const iotaScope: Scope = new Map([
          ['iota', { k: 'const', c: { value: BigInt(spec.iota), type: T.uInt } }],
        ]);
        const inner: Env = { ...e, scopes: [...e.scopes, iotaScope] };
        const value = spec.values[k]!;
        // cada uso de spec repetido reavalia a expressão (iota muda)
        model.consts.delete(value);
        model.types.delete(value);
        clearConsts(value);
        const t = single(value, inner);
        const c = model.consts.get(value);
        if (!c) fail(value, `O valor de ${n.name} não é constante.`);
        let out: Const = c!;
        if (declared) {
          if (!assignable(t, declared))
            fail(value, `Constante ${n.name}: ${display(t)} não serve como ${display(declared)}.`);
          out = { value: representable(c!, declared, value), type: declared };
        }
        declare(scope, n.name, { k: 'const', c: out }, n.pos);
      });
      return;
    }
    enable(spec.pos, 'variables');
    const declared = spec.type ? resolveType(spec.type, e) : null;
    let types: Type[];
    if (spec.values.length === 0) types = spec.names.map(() => declared!);
    else types = rhsTypes(spec.values, spec.names.length, e, declared, spec.pos, 'declaração');
    const vars = spec.names.map((n, k) => {
      const t = declared ?? types[k]!;
      if (n.name === '_') return null;
      const v = newVar(n.name, t, n.pos, env);
      if (!env) v.used = true;
      return v;
    });
    spec.names.forEach((n, k) => vars[k] && declare(scope, n.name, { k: 'var', v: vars[k]! }, n.pos));
    model.vars.set(spec, vars);
    if (!env) model.globals.push({ spec, vars });
    else localVars.push(...vars.filter((v): v is Var => !!v));
  }
  function clearConsts(e: Expr) {
    model.consts.delete(e);
    model.types.delete(e);
    for (const value of Object.values(e))
      if (value && typeof value === 'object' && 'tag' in value) clearConsts(value as Expr);
      else if (Array.isArray(value))
        for (const item of value)
          if (item && typeof item === 'object' && 'tag' in item) clearConsts(item as Expr);
  }
  /** Tipos do lado direito para n alvos (com multivalor e comma-ok). */
  function rhsTypes(
    values: Expr[],
    count: number,
    env: Env,
    declared: Type | null,
    at: Pos,
    what: string,
    targets?: (Type | null)[],
  ): Type[] {
    if (values.length === 1 && count === 2) {
      const v = values[0]!;
      const x = v.tag === 'paren' ? v.x : v;
      if (x.tag === 'index') {
        const t = index(x, env, true) as Extract<Type, { k: 'tuple' }>;
        model.types.set(v, t);
        model.types.set(x, t);
        model.want.set(v, t);
        if (declared && !assignable(t.types[0]!, declared))
          fail(v, `${display(t.types[0]!)} não serve como ${display(declared)}.`);
        return t.types;
      }
      if (x.tag === 'assert' && x.type) {
        const to = expr(x, env);
        const t = tuple([to, T.bool]);
        model.types.set(v, t);
        model.types.set(x, t);
        model.want.set(v, t);
        return t.types;
      }
      if (x.tag === 'unary' && x.op === '<-') {
        const elem = single(x, env);
        const t = tuple([elem, T.bool]);
        model.types.set(v, t);
        model.types.set(x, t);
        model.want.set(v, t);
        return t.types;
      }
    }
    if (values.length === 1 && count > 1) {
      const t = expr(values[0]!, env);
      if (t.k !== 'tuple' || t.types.length !== count)
        fail(
          at,
          `Atribuição incompatível: ${count} variáveis, mas ${t.k === 'tuple' ? t.types.length : 1} valor(es).`,
        );
      const tt = (t as Extract<Type, { k: 'tuple' }>).types;
      tt.forEach((x, k) => {
        const want = declared ?? targets?.[k];
        if (want && !assignable(x, want))
          fail(at, `Valor ${k + 1}: ${display(x)} não serve como ${display(want)}.`);
      });
      return tt;
    }
    if (values.length !== count)
      fail(at, `Atribuição incompatível: ${count} variáveis, mas ${values.length} valor(es).`);
    return values.map((v, k) => {
      const want = declared ?? targets?.[k] ?? undefined;
      const t = single(v, env, want ?? undefined);
      if (want) {
        use(v, t, want, what);
        return want;
      }
      return settle(v, t);
    });
  }

  let localVars: Var[] = [];

  // ---------- comandos ----------
  function block(stmts: Stmt[], env: Env, newScope = true) {
    const inner = newScope ? { ...env, scopes: [...env.scopes, new Map()] } : env;
    for (const st of stmts) stmt(st, inner);
  }
  function scoped(env: Env): Env {
    return { ...env, scopes: [...env.scopes, new Map()] };
  }
  function assignTarget(e: Expr, env: Env): Type {
    if (e.tag === 'ident' && e.name === '_') return T.any;
    // leitura do alvo sem marcar uso
    const prior = e.tag === 'ident' ? lookup(env, e.name) : undefined;
    const wasUsed = prior?.k === 'var' ? prior.v.used : true;
    const t = single(e, env);
    if (prior?.k === 'var') prior.v.used = wasUsed;
    if (e.tag === 'ident' && prior?.k !== 'var') fail(e, `Não é possível atribuir a ${e.name}.`);
    if (!addressable(e) && !(e.tag === 'index' && under(model.types.get(e.x)!).k === 'map'))
      fail(e, 'Não é possível atribuir a essa expressão.');
    if (e.tag === 'index' && isString(model.types.get(e.x)!)) fail(e, 'Strings são imutáveis.');
    return t;
  }

  function stmt(st: Stmt, env: Env) {
    switch (st.tag) {
      case 'empty':
        return;
      case 'block':
        return block(st.body, env);
      case 'expr': {
        const x = st.x.tag === 'paren' ? st.x.x : st.x;
        if (x.tag !== 'call' && !(x.tag === 'unary' && x.op === '<-'))
          fail(st, 'Expressão sem efeito: o valor não é usado.');
        expr(st.x, env);
        if (x.tag === 'call') {
          const info = model.calls.get(x);
          if (info?.k === 'conv') fail(st, 'Conversão sem uso.');
          if (
            info?.k === 'builtin' &&
            ['len', 'cap', 'append', 'make', 'new', 'min', 'max'].includes(info.name)
          )
            fail(st, `O resultado de ${info.name}() não é usado.`);
        }
        return;
      }
      case 'send': {
        enable(st, 'def');
        const ct = single(st.ch, env);
        const u = under(ct);
        if (u.k !== 'chan') return fail(st, `Envio exige canal, não ${display(ct)}.`);
        if (u.dir === 'recv') return fail(st, 'Não se envia para canal só de recepção.');
        const vt = single(st.value, env, u.elem);
        use(st.value, vt, u.elem, 'envio');
        return;
      }
      case 'incdec': {
        enable(st, 'math');
        const t = assignTarget(st.x, env);
        if (!isNumeric(t)) fail(st, `${st.op} exige número.`);
        return;
      }
      case 'assign': {
        enable(st, 'variables');
        if (st.op !== '=') {
          enable(st, 'math');
          const t = assignTarget(st.lhs[0]!, env);
          const op = st.op.slice(0, -1);
          const fake: Expr = { ...(st as Pos), tag: 'binary', op, l: st.lhs[0]!, r: st.rhs[0]! };
          const saved = model.types.get(st.lhs[0]!);
          const target = st.lhs[0]!.tag === 'ident' ? lookup(env, st.lhs[0]!.name) : undefined;
          const wasUsed = target?.k === 'var' ? target.v.used : true;
          binary(fake as Extract<Expr, { tag: 'binary' }>, env);
          if (target?.k === 'var') target.v.used = wasUsed;
          if (saved) model.types.set(st.lhs[0]!, saved);
          if (
            op !== '<<' &&
            op !== '>>' &&
            model.types.get(st.rhs[0]!) !== t &&
            !isUntyped(model.types.get(st.rhs[0]!)!)
          )
            fail(st, 'Tipos diferentes na atribuição composta.');
          if (isUntyped(model.types.get(st.rhs[0]!)!))
            use(st.rhs[0]!, model.types.get(st.rhs[0]!)!, op === '<<' || op === '>>' ? T.uint : t, st.op);
          return;
        }
        const targets = st.lhs.map((l) => assignTarget(l, env));
        rhsTypes(
          st.rhs,
          st.lhs.length,
          env,
          null,
          st,
          'atribuição',
          targets.map((t, k) => (isBlank(st.lhs[k]!) ? null : t)),
        );
        st.rhs.forEach((r, k) => {
          if (isBlank(st.lhs[k]!) && st.rhs.length === st.lhs.length) {
            const t = model.types.get(r)!;
            if (t === T.nil) fail(r, 'Uso de nil sem tipo.');
            if (isUntyped(t)) settle(r, t);
          }
        });
        return;
      }
      case 'define': {
        enable(st, 'variables');
        const scope = env.scopes.at(-1)!;
        const prior = st.lhs.map((l) => {
          const name = (l as { name: string }).name;
          const ref = scope.get(name);
          return name !== '_' && ref?.k === 'var' ? ref.v : null;
        });
        if (st.lhs.every((l, k) => (l as { name: string }).name === '_' || prior[k]))
          fail(st, 'Nenhuma variável nova à esquerda de :=.');
        const names = st.lhs.map((l) => (l as { name: string }).name);
        if (new Set(names.filter((n) => n !== '_')).size !== names.filter((n) => n !== '_').length)
          fail(st, 'Variável repetida em :=.');
        const types = rhsTypes(
          st.rhs,
          st.lhs.length,
          env,
          null,
          st,
          'declaração',
          prior.map((v) => v?.type ?? null),
        );
        const vars = st.lhs.map((l, k) => {
          const name = names[k]!;
          if (name === '_') return null;
          if (prior[k]) {
            model.refs.set(l, { k: 'var', v: prior[k]! });
            return null;
          }
          let t = types[k]!;
          if (isUntyped(t)) t = defaultType(t);
          if (t === T.nil) fail(l, 'Uso de nil sem tipo.');
          const v = newVar(name, t, l, env);
          localVars.push(v);
          return v;
        });
        st.lhs.forEach((l, k) => {
          const v = vars[k];
          if (v) {
            scope.set(v.name, { k: 'var', v });
            model.refs.set(l, { k: 'var', v });
          }
        });
        model.vars.set(st, vars);
        return;
      }
      case 'var':
        for (const spec of st.specs) valueSpec(spec, env, 'var', env.scopes.at(-1)!);
        return;
      case 'const':
        for (const spec of st.specs) valueSpec(spec, env, 'const', env.scopes.at(-1)!);
        return;
      case 'typedecl':
        for (const spec of st.specs) {
          enable(spec.pos, typeFeature(spec.type));
          if (spec.alias) fail(spec.pos, 'Alias de tipo não é suportado.', 'unsupported');
          const t = named(spec.name, null);
          declare(env.scopes.at(-1)!, spec.name, { k: 'type', type: t }, spec.pos);
          t.under = under(resolveType(spec.type, env));
        }
        return;
      case 'go':
      case 'defer': {
        enable(st, st.tag === 'go' ? 'def' : 'exceptions');
        const c = st.call as Extract<Expr, { tag: 'call' }>;
        const fnx = c.fn.tag === 'paren' ? c.fn.x : c.fn;
        if (isTypeExpr(fnx, env)) fail(st, `${st.tag} não aceita conversão de tipo.`);
        expr(c, env);
        const info = model.calls.get(c);
        if (
          info?.k === 'builtin' &&
          !['panic', 'close', 'delete', 'copy', 'clear', 'recover'].includes(info.name)
        )
          fail(st, `${st.tag} não pode chamar ${info.name}().`);
        if (st.tag === 'go' && info?.k === 'host')
          fail(st, 'Operações do jogo não rodam em goroutine; chame-as numa função.', 'unsupported');
        return;
      }
      case 'return': {
        enable(st, 'return');
        const want = env.results;
        if (!st.results.length) {
          if (want.length && !env.namedResults) fail(st, 'Faltam valores no return.');
          return;
        }
        if (!want.length) return fail(st, 'Esta função não devolve valores.');
        rhsTypes(st.results, want.length, env, null, st, 'return', want);
        return;
      }
      case 'branch': {
        if (st.op === 'fallthrough') return fail(st, 'fallthrough só como último comando de um case.');
        enable(st, 'flow');
        if (st.label) {
          const kind = env.labels.get(st.label);
          if (!kind) return fail(st, `Rótulo ${st.label} não envolve este comando.`);
          if (st.op === 'continue' && kind !== 'loop') fail(st, `continue ${st.label} exige um laço.`);
          return;
        }
        if (st.op === 'break' && !env.breaks) fail(st, 'break fora de laço, switch ou select.');
        if (st.op === 'continue' && !env.loops) fail(st, 'continue fora de laço.');
        return;
      }
      case 'labeled': {
        if (env.labels.has(st.label)) fail(st, `Rótulo ${st.label} repetido.`);
        const isLoop = st.stmt.tag === 'for' || st.stmt.tag === 'range';
        const inner = { ...env, labels: new Map(env.labels).set(st.label, isLoop ? 'loop' : 'other') };
        return stmt(st.stmt, inner);
      }
      case 'if': {
        enable(st, 'if');
        const inner = scoped(env);
        if (st.init) stmt(st.init, inner);
        cond(st.cond, inner, 'if');
        block(st.then.body, inner);
        if (st.else) {
          enable(st, 'else');
          stmt(st.else, inner);
        }
        return;
      }
      case 'for': {
        enable(st, st.init || st.post ? 'for' : 'while');
        const inner = scoped(env);
        if (st.init) stmt(st.init, inner);
        if (st.cond) cond(st.cond, inner, 'for');
        if (st.post) stmt(st.post, inner);
        block(st.body.body, { ...inner, loops: inner.loops + 1, breaks: inner.breaks + 1 });
        return;
      }
      case 'range':
        return range(st, env);
      case 'switch': {
        enable(st, 'if');
        const inner = scoped(env);
        if (st.init) stmt(st.init, inner);
        let vt: Type = T.bool;
        if (st.value) {
          vt = settle(st.value, single(st.value, inner));
          if (!comparable(vt)) fail(st.value, `switch não compara ${display(vt)}.`);
        }
        let defaults = 0;
        const seen = new Set<string>();
        st.cases.forEach((c, k) => {
          if (!c.exprs) defaults++;
          for (const x of c.exprs ?? []) {
            const t = single(x, inner, vt);
            if (st.value) {
              if (isUntyped(t) || assignable(t, vt)) use(x, t, vt, 'case');
              else if (!(isInterface(t) && assignable(vt, t)))
                fail(x, `case de tipo ${display(t)} não combina com ${display(vt)}.`);
            } else {
              if (!isBool(t)) fail(x, 'case de switch sem valor precisa ser bool.');
              if (isUntyped(t)) use(x, t, T.bool, 'case');
            }
            const cv = model.consts.get(x);
            if (cv && st.value) {
              const id = `${typeof cv.value}:${String(cv.value)}`;
              if (seen.has(id)) fail(x, `case ${String(cv.value)} duplicado.`);
              seen.add(id);
            }
          }
          clause(c, k === st.cases.length - 1, inner);
        });
        if (defaults > 1) fail(st, 'Mais de um default no switch.');
        return;
      }
      case 'typeswitch': {
        enable(st, 'if');
        const inner = scoped(env);
        if (st.init) stmt(st.init, inner);
        const xt = single(st.x, inner);
        if (!isInterface(xt)) return fail(st, `${display(xt)} não é interface; type switch exige interface.`);
        let defaults = 0;
        let anyUse = !st.bind;
        for (const c of st.cases) {
          if (!c.types) defaults++;
          const ts = (c.types ?? []).map((t) => (t ? resolveType(t, inner) : T.nil));
          for (const t of ts)
            if (t !== T.nil && !isInterface(t)) {
              const why = implementsI(t, xt);
              if (why) fail(c.pos, `case impossível: ${display(t)} não implementa ${display(xt)} (${why}).`);
            }
          const cs = scoped(inner);
          if (st.bind) {
            const bt = ts.length === 1 && ts[0] !== T.nil ? ts[0]! : xt;
            const v = newVar(st.bind, bt, c.pos, inner);
            v.used = false;
            cs.scopes.at(-1)!.set(st.bind, { k: 'var', v });
            model.typeCaseVars.set(c, v);
            block(c.body, { ...cs, breaks: cs.breaks + 1 }, false);
            if (v.used) anyUse = true;
          } else block(c.body, { ...cs, breaks: cs.breaks + 1 }, false);
          for (const s2 of c.body)
            if (s2.tag === 'branch' && s2.op === 'fallthrough')
              fail(s2, 'fallthrough não vale em type switch.');
        }
        if (defaults > 1) fail(st, 'Mais de um default no switch.');
        if (!anyUse) fail(st, `${st.bind} declarado e não usado.`);
        return;
      }
      case 'select': {
        enable(st, 'def');
        let defaults = 0;
        for (const c of st.cases) {
          if (!c.comm) defaults++;
          const inner = scoped(env);
          if (c.comm) commClause(c, inner);
          block(c.body, { ...inner, breaks: inner.breaks + 1 }, false);
        }
        if (defaults > 1) fail(st, 'Mais de um default no select.');
        return;
      }
    }
  }
  const isBlank = (e: Expr) => e.tag === 'ident' && e.name === '_';
  function commClause(c: CommClause, env: Env) {
    const comm = c.comm!;
    if (comm.tag === 'send') return stmt(comm, env);
    if (comm.tag === 'expr') {
      expr(comm.x, env);
      return;
    }
    if (comm.tag === 'define' || comm.tag === 'assign') {
      const recv = comm.rhs[0]!;
      const elem = single(recv, env);
      if (comm.lhs.length === 2) {
        const t = tuple([elem, T.bool]);
        model.types.set(recv, t);
        model.want.set(recv, t);
      }
      const types = comm.lhs.length === 2 ? [elem, T.bool] : [elem];
      if (comm.tag === 'define') {
        const vars = comm.lhs.map((l, k) => {
          const name = (l as { name: string }).name;
          if (name === '_') return null;
          const v = newVar(name, types[k]!, l, env);
          localVars.push(v);
          env.scopes.at(-1)!.set(name, { k: 'var', v });
          model.refs.set(l, { k: 'var', v });
          return v;
        });
        model.vars.set(comm, vars);
      } else
        comm.lhs.forEach((l, k) => {
          const t = assignTarget(l, env);
          if (!isBlank(l) && !assignable(types[k]!, t))
            fail(l, `${display(types[k]!)} não serve como ${display(t)}.`);
        });
    }
  }
  function clause(c: CaseClause, last: boolean, env: Env) {
    const inner = { ...scoped(env), breaks: env.breaks + 1 };
    c.body.forEach((s2, k) => {
      if (s2.tag === 'branch' && s2.op === 'fallthrough') {
        if (k !== c.body.length - 1) fail(s2, 'fallthrough só como último comando do case.');
        if (last) fail(s2, 'fallthrough no último case.');
        enable(s2, 'flow');
        return;
      }
      stmt(s2, inner);
    });
  }
  function cond(e: Expr, env: Env, what: string) {
    const t = single(e, env);
    if (!isBool(t)) fail(e, `A condição do ${what} precisa ser bool, não ${display(t)}.`);
    if (isUntyped(t)) use(e, t, T.bool, what);
  }
  function range(st: Extract<Stmt, { tag: 'range' }>, env: Env) {
    enable(st, 'for');
    const xt = single(st.x, env);
    let u = under(xt);
    if (u.k === 'ptr' && under(u.elem).k === 'array') u = under(u.elem);
    let kt: Type, vt: Type | null;
    if (isString(xt)) {
      kt = T.int;
      vt = T.int32;
      if (isUntyped(xt)) use(st.x, xt, T.string, 'range');
    } else if (isInteger(xt)) {
      // Go 1.22: range sobre inteiro
      if (isUntyped(xt)) use(st.x, xt, T.int, 'range');
      kt = isUntyped(xt) ? T.int : xt;
      vt = null;
    } else if (u.k === 'slice' || u.k === 'array') {
      enable(st, 'list');
      kt = T.int;
      vt = u.elem;
    } else if (u.k === 'map') {
      kt = u.key;
      vt = u.value;
    } else if (u.k === 'chan') {
      if (u.dir === 'send') fail(st, 'range não lê canal só de envio.');
      kt = u.elem;
      vt = null;
    } else if (u.k === 'func')
      return fail(st, 'range sobre função (iteradores) não é suportado.', 'unsupported');
    else return fail(st, `Não é possível usar range em ${display(xt)}.`);
    if (st.value && !vt) fail(st.value, `range sobre ${display(xt)} dá só uma variável.`);
    const inner = scoped(env);
    const types = [kt, vt];
    if (st.define) {
      const vars = [st.key, st.value].map((l, k) => {
        if (!l) return null;
        if (l.tag !== 'ident') fail(l, 'range com := exige nomes.');
        const name = (l as { name: string }).name;
        if (name === '_') return null;
        const v = newVar(name, types[k]!, l, inner);
        localVars.push(v);
        inner.scopes.at(-1)!.set(name, { k: 'var', v });
        model.refs.set(l, { k: 'var', v });
        return v;
      });
      model.vars.set(st, vars);
    } else
      [st.key, st.value].forEach((l, k) => {
        if (!l || isBlank(l)) return;
        enable(st, 'variables');
        const t = assignTarget(l, inner);
        if (!assignable(types[k]!, t)) fail(l, `${display(types[k]!)} não serve como ${display(t)}.`);
      });
    block(st.body.body, { ...inner, loops: inner.loops + 1, breaks: inner.breaks + 1 });
  }

  // ---------- término ----------
  function terminates(s2: Stmt | Block): boolean {
    switch (s2.tag) {
      case 'return':
        return true;
      case 'block':
        return !!s2.body.length && terminates(s2.body.at(-1)!);
      case 'expr': {
        const x = s2.x;
        return (
          x.tag === 'call' &&
          x.fn.tag === 'ident' &&
          model.refs.get(x.fn)?.k === 'builtin' &&
          x.fn.name === 'panic'
        );
      }
      case 'if':
        return !!s2.else && terminates(s2.then) && terminates(s2.else);
      case 'for':
        return !s2.cond && !hasBreak(s2.body, null, true);
      case 'labeled':
        if (s2.stmt.tag === 'for') return !s2.stmt.cond && !hasBreak(s2.stmt.body, s2.label, true);
        if (['switch', 'typeswitch', 'select'].includes(s2.stmt.tag))
          return (
            terminates(s2.stmt) && !JSON.stringify(s2.stmt).includes(`"op":"break","label":"${s2.label}"`)
          );
        return terminates(s2.stmt);
      case 'switch':
      case 'typeswitch':
      case 'select': {
        const cases = s2.cases as (CaseClause | TypeCase | CommClause)[];
        const hasDefault =
          s2.tag === 'select' ||
          cases.some((c) => ('exprs' in c ? !c.exprs : 'types' in c ? !c.types : true));
        if (!hasDefault) return false;
        return cases.every((c) => {
          const last = c.body.at(-1);
          if (!last) return false;
          if (hasBreak({ tag: 'block', body: c.body, line: 0, column: 0, start: 0, end: 0 }, null, false))
            return false;
          return (last.tag === 'branch' && last.op === 'fallthrough') || terminates(last);
        });
      }
    }
    return false;
  }
  function hasBreak(b: Block, label: string | null, loop: boolean): boolean {
    const walk = (s2: Stmt, nested: boolean): boolean => {
      switch (s2.tag) {
        case 'branch':
          return s2.op === 'break' && (s2.label ? s2.label === label : !nested);
        case 'block':
          return s2.body.some((x) => walk(x, nested));
        case 'if':
          return walk(s2.then, nested) || (!!s2.else && walk(s2.else, nested));
        case 'labeled':
          return walk(s2.stmt, nested);
        case 'for':
        case 'range':
          return walk(s2.body, true);
        case 'switch':
        case 'typeswitch':
        case 'select':
          return (s2.cases as { body: Stmt[] }[]).some((c) => c.body.some((x) => walk(x, true)));
      }
      return false;
    };
    void loop;
    return b.body.some((x) => walk(x, false));
  }

  // ---------- execução da checagem ----------
  // constantes e variáveis de pacote na ordem do código
  for (const item of file.order) valueSpec(item.spec, null, item.tag, pkgScope);
  for (const fn of file.funcs) {
    localVars = [];
    const ft = fn.recv
      ? model.named.get(baseName(fn.recv.type))!.methods.get(fn.name)!.sig
      : funcInfo(fn).type;
    if (fn !== main) {
      enable(fn.pos, 'def');
      if (fn.sig.params.length) enable(fn.pos, 'params');
    }
    funcBody(fn, fn.sig, ft, fn.recv, fn.body, pkgEnv);
    for (const v of localVars) if (!v.used) fail(v.pos, `${v.name} declarado e não usado.`);
  }
  for (const [path, imp] of imported) if (!imp.used) fail(imp.pos, `"${path}" importado e não usado.`);

  model.syntax = [...seenSyntax];
  model.functions = [...usedOps];
  return model;
}
const baseName = (t: TypeExpr): string => (t.k === 'ptr' ? baseName(t.elem) : t.k === 'name' ? t.name : '');
