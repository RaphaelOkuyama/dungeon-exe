import type { JavaHostSignature, ValidationContext } from '../runtime';
import { reject, type Site } from '../java/syntax';
import { instantiate } from './generics';
import { nativeSignatures, type Signature } from './library';
import {
  LIMITS,
  parseCSharp,
  type Decl,
  type Expr,
  type Field,
  type Method,
  type Mode,
  type Slot,
  type Stmt,
  type TypeParam,
  type Unit,
} from './syntax';
import {
  calc,
  component,
  families,
  fits,
  genericArgs,
  head,
  implicitNumber,
  integer,
  javaToCSharp,
  literal,
  neededType,
  normalized,
  numeric,
  promote,
  rank,
  exceptionBase,
  floating,
  unaryNumber,
  wrap,
  type Scalar,
} from './types';

export type Local = Slot | { name: string; type: string; readonly: boolean; mode?: Mode };
export type Resolution =
  | { kind: 'local'; slot: Local }
  | { kind: 'field'; field: Field; owner: Decl }
  | { kind: 'type'; name: string }
  | { kind: 'constant'; value: Scalar }
  | { kind: 'enum'; type: string; name: string }
  | { kind: 'group'; call: Call }
  | { kind: 'this' | 'property' | 'hole' };
export type Call = Signature &
  (
    | { kind: 'host' | 'native'; name: string; owner: string }
    | { kind: 'user'; method: Method; owner: Decl }
    | { kind: 'lambda'; through: boolean }
  );
export type Model = {
  unit: Unit;
  entry: Method | null;
  entryOwner: Decl | null;
  declarations: Map<string, Decl>;
  types: Map<Expr, string>;
  slots: Map<Local, string>;
  links: Map<Expr, Resolution>;
  calls: Map<Expr, Call>;
  /** Construtor encadeado por `: base(...)` ou `: this(...)`. */
  chains: Map<Method, Call>;
  /** Receptores struct que não são variáveis: o método age sobre uma cópia. */
  detached: ReadonlySet<Expr>;
  shapes: ReadonlyMap<Expr, { shape: number[]; items: Expr[] }>;
  enumValues: ReadonlyMap<string, ReadonlyMap<string, bigint>>;
  delegateOf(type: string): Signature | undefined;
  enums: ReadonlyMap<string, readonly string[]>;
  constants: Map<Expr, Scalar>;
  bindings: Map<Lambda, Local[]>;
  syntax: string[];
  functions: string[];
  canAssign(from: string, to: string): boolean;
  methods(type: string, name: string): { owner: Decl; method: Method }[];
};
export type Lambda = Extract<Expr, { tag: 'lambda' }>;
/** Tipos de biblioteca com forma declarável em C#. Os corpos ficam no runtime. */
const prelude = parseCSharp(`
interface IComparable<T> { int CompareTo(T other); }
interface IEquatable<T> { bool Equals(T other); }
interface IComparer<T> { int Compare(T x, T y); }
struct KeyValuePair<K, V> { public K Key { get; } public V Value { get; } }
`).declarations;
const MAX_INSTANCES = 128;
const fallback: Record<string, JavaHostSignature[]> = {
  attack: [{ params: [], result: 'void' }],
  wait: [{ params: ['int'], result: 'void' }],
  collect: [{ params: [], result: 'void' }],
  print: [{ params: ['object'], result: 'void' }],
};
const apiEnums = { Direction: ['North', 'South', 'East', 'West'] };
const comparisons = new Set(['==', '!=', '<', '<=', '>', '>=']);
const shifts = new Set(['<<', '>>', '>>>']);
const binaryMath = new Set(['+', '-', '*', '/', '%', '&', '|', '^', ...shifts]);
const builtins = new Set([
  'object',
  'string',
  'bool',
  'void',
  'Type',
  'Math',
  'Console',
  'Game',
  'Array',
  ...Object.keys(exceptionBase),
]);
const isStatic = (member: Method | Field) =>
  member.modifiers.includes('static') || member.modifiers.includes('const');
const scope = (env: Env): Env => ({ ...env, scopes: [...env.scopes, new Map()] });
type Env = {
  scopes: Map<string, Local>[];
  /** Primeiro escopo da lambda ou função local atual. Abaixo dele, o nome é capturado. */
  boundary: number;
  inner?: 'lambda' | 'static';
  breakTo: State[];
  continueTo: State[];
  /** Parâmetros `out` que precisam de valor antes do retorno. */
  outs: Local[];
  /** Coleta os tipos de retorno durante a inferência de uma lambda. */
  inferred?: string[];
  owner: Decl | null;
  method: Method | null;
  loops: number;
  breaks: number;
  check?: boolean;
  inCatch: boolean;
  result: string;
  cleanup?: { loops: number; breaks: number };
};
type State = Set<Local>;
/** Estados depois de uma condição. `null` marca um caminho que não existe. */
type Paths = { yes: State | null; no: State | null };
const OPEN = '?';
const base = (owner: Decl | null, method: Method | null): Env => ({
  scopes: [new Map()],
  boundary: 0,
  breakTo: [],
  continueTo: [],
  outs: [],
  owner,
  method,
  loops: 0,
  breaks: 0,
  inCatch: false,
  result: method?.result ?? 'void',
});
const intersect = (state: State, ...all: (State | null)[]) => {
  const paths = all.filter((path) => path !== null),
    kept = [...(paths[0] ?? [])].filter((slot) => paths.every((path) => path.has(slot)));
  state.clear();
  for (const slot of kept) state.add(slot);
};
const visibility = (modifiers: readonly string[]) =>
  ['public', 'internal', 'protected'].find((word) => modifiers.includes(word)) ?? 'private';

export function compileCSharp(unit: Unit, context: ValidationContext): Model {
  const source = { start: 0, end: 0, line: 1, column: 1 };
  const nullableEnums = new Set([
    'get_enemy_behavior',
    'get_trap_state',
    'get_object_type',
    'get_facility_type',
    'get_equipped_slot',
    'get_enemy_damage_type',
    'get_active_artifact',
    'get_challenge_type',
  ]);
  const api = {
    ...fallback,
    ...Object.fromEntries(
      Object.entries(context.javaSignatures ?? {}).map(([name, signatures]) => [
        name,
        signatures.map((s) => ({
          params: s.params.map((type) => javaToCSharp(type)),
          result:
            javaToCSharp(s.result) +
            (nullableEnums.has(name) &&
            Object.hasOwn({ ...context.namespaces, DungeonObject: [] }, javaToCSharp(s.result))
              ? '?'
              : ''),
          varargs: s.varargs,
        })),
      ]),
    ),
  };
  const enums = new Map(
    Object.entries({ ...context.namespaces, ...apiEnums }).map(([name, entries]) => [
      name === 'Object' ? 'DungeonObject' : name,
      entries,
    ]),
  );
  const declarations = new Map<string, Decl>(),
    types = new Map<Expr, string>(),
    slots = new Map<Local, string>(),
    links = new Map<Expr, Resolution>(),
    calls = new Map<Expr, Call>(),
    constants = new Map<Expr, Scalar>(),
    bindings = new Map<Lambda, Local[]>(),
    chains = new Map<Method, Call>(),
    detached = new Set<Expr>(),
    shapes = new Map<Expr, { shape: number[]; items: Expr[] }>(),
    enumValues = new Map<string, Map<string, bigint>>(),
    templates = new Map<string, Decl>(),
    localFunctions = new Map<string, Signature>(),
    specialized = new Map<Method, Map<string, Method>>();
  /** Declarações e métodos que ainda precisam de verificação, inclusive instâncias genéricas. */
  const pendingDecls: Decl[] = [],
    pendingMethods: { owner: Decl; method: Method }[] = [];
  /** Constantes usadas só na compilação. A execução avalia a expressão e cobra o custo dela. */
  const folded = new Set<Expr>();
  let instances = 0;
  const fold = (node: Expr, value: Scalar) => {
    if (constants.has(node) && !folded.has(node)) return;
    constants.set(node, value);
    folded.add(node);
  };
  const seenSyntax = new Set<string>(),
    usedOperations = new Set<string>();
  const constantSlots = new Map<Local, Scalar>();
  const enable = (site: Site, what: string) => {
    seenSyntax.add(what);
    if (!context.unlockedSyntax.includes(what))
      reject(site, `Conhecimento bloqueado para ${what} em C#.`, 'locked');
  };
  function permit(node: Site, name: string) {
    usedOperations.add(name);
    if (!context.unlockedFunctions.includes(name))
      reject(node, `A operação ${name}() está bloqueada.`, 'locked');
  }
  function valueType(type: string) {
    const decl = declarations.get(type);
    return (
      numeric(type) ||
      type === 'bool' ||
      enums.has(type) ||
      ['struct', 'enum'].includes(decl?.kind ?? '') ||
      (decl?.kind === 'opaque' && decl.modifiers.includes('struct')) ||
      type.endsWith('?')
    );
  }
  function refType(type: string) {
    const decl = declarations.get(type);
    if (
      decl?.kind === 'opaque' &&
      !decl.modifiers.includes('class') &&
      !decl.bases.some((name) => declarations.get(name)?.kind === 'class')
    )
      return false;
    return type !== 'void' && !type.startsWith('@') && !valueType(type);
  }
  const userEnum = (type: string) => declarations.get(type)?.kind === 'enum';
  const isInterface = (type: string) => declarations.get(type)?.kind === 'interface';
  /** Sobe a cadeia declarada pelo jogador até uma exceção conhecida. */
  function isException(type: string): boolean {
    for (let next: string | undefined = type; next; next = normalized(declarations.get(next)?.bases[0] ?? ''))
      if (Object.hasOwn(exceptionBase, next)) return true;
    return false;
  }
  function delegateOf(type: string): Signature | undefined {
    const local = localFunctions.get(type);
    if (local) return local;
    const decl = declarations.get(type);
    if (decl) {
      if (decl.kind !== 'delegate') return undefined;
      const { params, result } = decl.methods[0]!;
      return {
        params: params.map((param) => normalized(param.type)),
        modes: params.map((param) => param.mode),
        result: normalized(result),
      };
    }
    const args = genericArgs(type),
      [item = 'object'] = args;
    switch (head(type)) {
      case 'Func':
        return { params: args.slice(0, -1), result: args.at(-1)! };
      case 'Action':
        return { params: args, result: 'void' };
      case 'Predicate':
        return { params: [item], result: 'bool' };
      case 'Comparison':
        return { params: [item, item], result: 'int' };
    }
    return undefined;
  }
  /** Tipo percorrido por foreach e aceito por IEnumerable<T>. */
  function itemOf(type: string): string | undefined {
    if (component(type)) return component(type);
    const args = genericArgs(type);
    switch (head(type)) {
      case 'string':
        return 'char';
      case 'List':
      case 'HashSet':
      case 'Queue':
      case 'Stack':
      case 'IEnumerable':
      case 'KeyCollection':
        return args[0];
      case 'ValueCollection':
        return args[1];
      case 'Dictionary':
        return valid(source, `KeyValuePair<${args.join(',')}>`);
    }
    return undefined;
  }
  function assignable(from: string, to: string, value?: Scalar): boolean {
    if (from === to) return true;
    if (from === 'void' || to === 'void' || from.startsWith('@') || from === OPEN) return false;
    if (localFunctions.has(from)) {
      const a = delegateOf(from)!,
        b = delegateOf(to);
      return (
        !!b &&
        a.result === b.result &&
        a.params.join() === b.params.join() &&
        a.params.every((_type, i) => a.modes?.[i] === b.modes?.[i])
      );
    }
    if (from === 'null') return to.endsWith('?') || refType(to);
    if (to.endsWith('?')) return assignable(neededType(from), neededType(to), value);
    if (to === 'object') return true;
    if (from.endsWith('?')) return false;
    if (numeric(from) && numeric(to)) return implicitNumber(from, to, value);
    const a = component(from),
      b = component(to);
    if (a && b && rank(from) === rank(to) && refType(a) && refType(b)) return assignable(a, b);
    if (head(to) === 'IEnumerable') {
      const item = itemOf(from),
        wanted = genericArgs(to)[0]!;
      return !!item && (item === wanted || (refType(item) && refType(wanted) && assignable(item, wanted)));
    }
    if (['IComparable', 'IEquatable'].includes(head(to)) && genericArgs(to)[0] === from)
      if (numeric(from) || from === 'string' || from === 'bool') return true;
    const visited = new Set<string>(),
      queue = [from];
    for (const next of queue) {
      if (next === to) return true;
      if (visited.has(next)) continue;
      visited.add(next);
      queue.push(...(declarations.get(next)?.bases.map(normalized) ?? []));
      if (Object.hasOwn(exceptionBase, next)) queue.push(exceptionBase[next] ?? 'object');
    }
    return false;
  }
  const bind = (params: readonly TypeParam[], args: readonly string[]) =>
    new Map(params.map((param, i) => [param.name, args[i]!]));
  function satisfy(site: Site, params: readonly TypeParam[], args: readonly string[]) {
    const bound = bind(params, args);
    for (const [i, param] of params.entries())
      for (const rule of param.constraints) {
        const arg = args[i]!,
          decl = declarations.get(arg),
          flags = decl?.kind === 'opaque' ? decl.modifiers : [];
        const constructible =
          valueType(arg) ||
          flags.includes('new') ||
          (decl?.kind === 'class' &&
            !decl.modifiers.includes('abstract') &&
            (!decl.methods.some((m) => m.constructor && !isStatic(m)) ||
              decl.methods.some(
                (m) => m.constructor && !m.params.length && visibility(m.modifiers) === 'public',
              )));
        const ok =
          rule === 'class'
            ? refType(arg)
            : rule === 'struct'
              ? valueType(arg) && !arg.endsWith('?')
              : rule === 'new'
                ? constructible
                : assignable(arg, valid(site, instantiate(rule, bound)));
        if (!ok) reject(site, `${arg} não atende à restrição ${rule} de ${param.name}.`);
      }
  }
  /** Parâmetros de tipo sem valor concreto. Servem para verificar o código genérico uma vez, como o C# faz. */
  function opaque(site: Site, params: readonly TypeParam[], owner: string): string[] {
    const names = params.map((param) => `${param.name}@${owner}`),
      bound = bind(params, names);
    params.forEach((param, i) => {
      const keywords = param.constraints.filter((rule) => ['class', 'struct', 'new'].includes(rule));
      declarations.set(names[i]!, {
        ...site,
        start: 0,
        end: 0,
        kind: 'opaque',
        name: names[i]!,
        members: [],
        methods: [],
        generics: [],
        modifiers: keywords,
        bases: param.constraints
          .filter((rule) => !keywords.includes(rule))
          .map((rule) => instantiate(rule, bound)),
      });
    });
    for (const name of names) for (const type of declarations.get(name)!.bases) valid(site, type);
    return names;
  }
  function instanceOf(site: Site, root: string, args: string[]): string {
    const type = `${root}<${args.join(',')}>`,
      template = templates.get(`${root}\`${args.length}`);
    if (declarations.has(type)) return type;
    if (!template) return reject(site, `Tipo C# desconhecido ou fora do perfil: ${type}.`, 'unknown-name');
    if (++instances > MAX_INSTANCES || type.length > LIMITS.text)
      return reject(site, 'Instâncias genéricas demais para o perfil C#.', 'unsupported');
    const decl = { ...instantiate(template, bind(template.generics, args)), name: type, generics: [] };
    declarations.set(type, decl);
    satisfy(site, template.generics, args);
    for (const name of decl.bases) valid(decl, name);
    if (!prelude.includes(template)) pendingDecls.push(decl);
    return type;
  }
  function specialize(site: Site, owner: Decl, method: Method, args: string[]): Method {
    const known = specialized.get(method) ?? new Map<string, Method>(),
      key = args.join();
    specialized.set(method, known);
    const prior = known.get(key);
    if (prior) return prior;
    if (++instances > MAX_INSTANCES || key.length > LIMITS.text)
      return reject(site, 'Instâncias genéricas demais para o perfil C#.', 'unsupported');
    satisfy(site, method.generics, args);
    const made = { ...instantiate(method, bind(method.generics, args)), generics: [] };
    known.set(key, made);
    pendingMethods.push({ owner, method: made });
    return made;
  }
  function valid(site: Site, written: string): string {
    const type = normalized(written),
      base = neededType(type),
      item = component(base);
    if (item) {
      if (item === 'void' || type.endsWith('?')) reject(site, 'Tipo de array C# inválido.');
      valid(site, item);
      return type;
    }
    if (base === 'decimal') return reject(site, 'decimal fica fora deste perfil.', 'unsupported');
    const root = head(base),
      args = genericArgs(base),
      count = families[root];
    const declared = declarations.has(base) && base === root;
    if (!declared && args.length && templates.has(`${root}\`${args.length}`)) {
      for (const arg of args) if (valid(site, arg) === 'void') reject(site, 'void não é argumento genérico.');
      instanceOf(site, root, args);
    } else if (!declared && Object.hasOwn(families, root)) {
      if ((count !== -1 && args.length !== count) || (root === 'Func' && !args.length) || args.length > 8)
        reject(site, `Aridade genérica inválida para ${root}.`);
      for (const arg of args) if (valid(site, arg) === 'void') reject(site, 'void não é argumento genérico.');
    } else if (
      args.length ||
      (!numeric(root) && !builtins.has(root) && !declarations.has(root) && !enums.has(root))
    )
      reject(site, `Tipo C# desconhecido ou fora do perfil: ${type}.`, 'unknown-name');
    if (type.endsWith('?') && (!valueType(base) || base === 'void'))
      reject(site, 'Somente nullable de tipos de valor está disponível.', 'unsupported');
    return type;
  }
  function assign(node: Site, actual: string, expected: string, value?: Scalar) {
    if (!assignable(actual, expected, value))
      reject(node, `Não é possível converter ${actual} para ${expected}.`);
  }
  function gate(site: Site, type: string) {
    if (component(type) || ['List', 'Queue', 'Stack', 'PriorityQueue'].includes(head(type)))
      enable(site, 'list');
    if (head(type) === 'Dictionary') enable(site, 'dict');
    if (head(type) === 'HashSet') enable(site, 'set');
  }
  for (const decl of prelude) templates.set(`${decl.name}\`${decl.generics.length}`, decl);
  for (const decl of unit.declarations) {
    const key = `${decl.name}\`${decl.generics.length}`,
      known = templates.get(key);
    if (
      builtins.has(decl.name) ||
      enums.has(decl.name) ||
      (decl.generics.length ? !!known && !prelude.includes(known) : declarations.has(decl.name))
    )
      reject(decl, `Tipo duplicado: ${decl.name}.`);
    if (decl.generics.length) templates.set(key, decl);
    else declarations.set(decl.name, decl);
  }
  const possible = [...declarations.values()].flatMap((owner) =>
    owner.methods
      .filter(
        (method) =>
          method.name === 'Main' &&
          isStatic(method) &&
          method.result === 'void' &&
          (method.params.length === 0 ||
            (method.params.length === 1 && method.params[0]!.type === 'string[]')),
      )
      .map((method) => ({ owner, method })),
  );
  if (!unit.top.length && possible.length !== 1)
    reject(source, 'Use instruções de nível superior ou um único static void Main().');
  const entry = unit.top.length ? null : possible[0]!.method,
    entryOwner = unit.top.length ? null : possible[0]!.owner;
  function register(slot: Local, type: string, env: Env, state: State, initialized: boolean, site: Site) {
    if (env.scopes.slice(env.boundary).some((layer) => layer.has(slot.name)) && slot.name !== '_')
      reject(site, `Variável ${slot.name} já declarada no escopo.`);
    slots.set(slot, type);
    env.scopes.at(-1)!.set(slot.name, slot);
    if (initialized) state.add(slot);
  }
  function fields(type: string, name: string): { field: Field; owner: Decl } | undefined {
    const visited = new Set<string>(),
      queue = [type];
    for (const next of queue) {
      if (visited.has(next)) continue;
      visited.add(next);
      const owner = declarations.get(next);
      if (!owner) continue;
      const field = owner.members.find((field) => field.name === name);
      if (field) return { field, owner };
      queue.push(...owner.bases.map(normalized));
    }
  }
  function methods(type: string, name: string): { owner: Decl; method: Method }[] {
    const visited = new Set<string>(),
      queue = [type],
      result: { owner: Decl; method: Method }[] = [];
    for (const next of queue) {
      if (visited.has(next)) continue;
      visited.add(next);
      const owner = declarations.get(next);
      if (!owner) continue;
      for (const method of owner.methods)
        if (
          method.name === name &&
          !method.constructor &&
          !result.some((item) => signature(item.method) === signature(method))
        )
          result.push({ owner, method });
      queue.push(...owner.bases.map(normalized));
    }
    return result;
  }
  function derives(type: Decl | null, from: string): boolean {
    for (let next = type; next; next = declarations.get(normalized(next.bases[0] ?? '')) ?? null)
      if (head(next.name) === head(from)) return true;
    return false;
  }
  function accessible(modifiers: readonly string[], owner: Decl, env: Env): boolean {
    const word = visibility(modifiers);
    return (
      owner.kind === 'interface' ||
      word === 'public' ||
      word === 'internal' ||
      head(owner.name) === head(env.owner?.name ?? '') ||
      (word === 'protected' && derives(env.owner, owner.name))
    );
  }
  const signatureOf = ({ owner, method }: { owner: Decl; method: Method }): Call => ({
    kind: 'user',
    owner,
    method,
    params: method.params.map((param) => valid(param, param.type)),
    modes: method.params.map((param) => param.mode),
    result: valid(method, method.result),
  });
  function access(
    node: Expr,
    lookup: { field: Field; owner: Decl },
    env: Env,
    want: boolean,
    asStatic = false,
  ) {
    const { field, owner } = lookup;
    if (!accessible(field.modifiers, owner, env))
      reject(
        node,
        `Campo ${field.name} é ${visibility(field.modifiers) === 'private' ? 'privado' : 'protegido'}.`,
      );
    const getAccess = field.property?.access.get;
    if (want && getAccess && !accessible([getAccess], owner, env))
      reject(node, `Leitura de ${field.name} é restrita.`);
    if (asStatic !== isStatic(field))
      reject(node, `Acesso ${asStatic ? 'estático' : 'de instância'} inválido para ${field.name}.`);
    if (want && field.property && !field.property.get) reject(node, 'Propriedade sem get.');
    links.set(node, { kind: 'field', ...lookup });
    const type = valid(node, field.type);
    if (field.modifiers.includes('const') && field.init) {
      const value = constantField(field, owner, type);
      if (value !== undefined) fold(node, value);
    }
    return type;
  }
  const evaluating = new Set<Field>();
  function constantField(field: Field, owner: Decl, type: string): Scalar | undefined {
    if (!constants.has(field.init!)) {
      if (evaluating.has(field)) reject(field, 'Constante circular.');
      evaluating.add(field);
      read(field.init!, base(owner, null), new Set(), type);
      evaluating.delete(field);
    }
    return coerce(constants.get(field.init!), type);
  }
  const coerce = (value: Scalar | undefined, type: string): Scalar | undefined =>
    typeof value === 'bigint' && floating(type)
      ? type === 'float'
        ? Math.fround(Number(value))
        : Number(value)
      : value;
  function accepts(arg: Expr, actual: string, wanted: string, mode: Mode | undefined): boolean {
    if (arg.tag === 'ref') return arg.mode === mode && (actual === wanted || actual === 'var');
    if (mode && mode !== 'in') return false;
    if (actual !== OPEN) return assignable(actual, wanted, constants.get(arg));
    if (arg.tag === 'lambda') return delegateOf(wanted)?.params.length === arg.params.length;
    return arg.tag === 'new' || arg.tag === 'default' ? wanted !== 'void' : !!delegateOf(wanted);
  }
  function choose<T extends Signature>(
    site: Site,
    name: string,
    candidates: readonly T[],
    args: Expr[],
    actual: string[],
  ): T {
    const matches = candidates.filter(
      (item) =>
        item.params.length === actual.length &&
        item.params.every((type, i) => accepts(args[i]!, actual[i]!, type, item.modes?.[i])),
    );
    const winners = matches.filter((a) =>
      matches.every(
        (b) =>
          a === b ||
          a.params.every(
            (param, i) =>
              param === actual[i] || (b.params[i] !== actual[i] && assignable(param, b.params[i]!)),
          ),
      ),
    );
    if (winners.length === 1) return winners[0]!;
    const plain = winners.filter((item) => !('method' in item && specializedFrom.has(item.method as Method)));
    if (plain.length === 1) return plain[0]!;
    return reject(
      site,
      matches.length
        ? `Chamada C# ambígua de ${name}.`
        : `Nenhuma assinatura de ${name} aceita (${actual.join(', ')}).`,
    );
  }
  const specializedFrom = new Set<Method>();

  /** Argumentos cujo tipo depende do parâmetro: lambda, grupo de método, new() e default. */
  function isOpen(arg: Expr, env: Env, state: State): boolean {
    if (arg.tag === 'lambda') return true;
    if (arg.tag === 'new' || arg.tag === 'default') return arg.type === 'var';
    return !!groupCandidates(arg, env, state);
  }
  function groupCandidates(node: Expr, env: Env, state: State): Call[] | undefined {
    if (node.tag === 'name') {
      if (env.scopes.some((layer) => layer.has(node.name))) return;
      if (env.owner && fields(env.owner.name, node.name)) return;
      const found = env.owner ? methods(env.owner.name, node.name) : [];
      const usable = found.filter(
        (entry) => isStatic(entry.method) || (!!env.method && !isStatic(env.method)),
      );
      if (usable.length) return usable.filter((entry) => !entry.method.generics.length).map(signatureOf);
      if (unit.imports.has('static Dungeon.Game') && Object.hasOwn(api, node.name))
        return hostCalls(node.name);
    } else if (node.tag === 'member') {
      const known = node.receiver.tag === 'name' && node.receiver.name === 'System';
      if (known) return;
      const type = read(node.receiver, env, state),
        statically = type.startsWith('@'),
        owner = statically ? type.slice(1) : type;
      if (owner === 'Game' && statically && Object.hasOwn(api, node.name)) return hostCalls(node.name);
      if (!declarations.has(owner) || fields(owner, node.name)) return;
      const found = methods(owner, node.name).filter(
        (entry) =>
          statically === isStatic(entry.method) &&
          !entry.method.generics.length &&
          accessible(entry.method.modifiers, entry.owner, env),
      );
      if (found.length) return found.map(signatureOf);
    }
    return undefined;
  }
  const hostCalls = (name: string): Call[] =>
    api[name]!.map((found) => ({ ...found, kind: 'host', owner: 'Game', name }));
  function methodGroup(node: Expr, expected: string, env: Env, state: State): string | undefined {
    const wanted = delegateOf(expected),
      candidates = wanted && groupCandidates(node, env, state);
    if (!wanted || !candidates) return;
    const found = candidates.filter(
      (call) =>
        call.params.length === wanted.params.length &&
        call.params.every((type, i) => !call.modes?.[i] && assignable(wanted.params[i]!, type)) &&
        (call.result === wanted.result ||
          (call.result !== 'void' && refType(call.result) && assignable(call.result, wanted.result))),
    );
    if (found.length !== 1) return reject(node, `Nenhum método compatível com ${expected}.`);
    const [call] = found;
    if (call!.kind === 'host') permit(node, call!.name);
    if (node.tag === 'member') detach(node.receiver);
    links.set(node, { kind: 'group', call: call! });
    return expected;
  }
  function declareOut(arg: Extract<Expr, { tag: 'ref' }>, type: string, env: Env, state: State) {
    register(arg.slot!, type, env, state, true, arg.slot!);
    gate(arg, type);
  }
  function argumentTypes(args: Expr[], env: Env, state: State): string[] {
    return args.map((arg) => {
      if (arg.tag !== 'ref') return isOpen(arg, env, state) ? OPEN : read(arg, env, state);
      if (arg.slot) {
        if (arg.slot.type === 'var') return 'var';
        const type = valid(arg.slot, arg.slot.type);
        declareOut(arg, type, env, state);
        return type;
      }
      const operand = arg.operand!;
      if (arg.mode === 'in') return read(operand, env, state);
      const type = fieldTarget(operand, env, state, arg.mode === 'ref'),
        link = links.get(operand);
      if (
        (link?.kind === 'field' && link.field.property) ||
        (operand.tag === 'index' && !component(get(operand.receiver)))
      )
        reject(arg, `${arg.mode} exige variável, campo ou posição de array.`);
      if (link?.kind === 'local') state.add(link.slot);
      return type;
    });
  }
  /** Conclui os argumentos que dependiam da assinatura escolhida. */
  function settle(call: Signature, args: Expr[], actual: string[], env: Env, state: State) {
    for (const [i, arg] of args.entries()) {
      const wanted = call.params[i]!;
      if (arg.tag === 'ref') {
        if (actual[i] === 'var') declareOut(arg, wanted, env, state);
        types.set(arg, wanted);
      } else if (actual[i] === OPEN) assign(arg, read(arg, env, state, wanted), wanted);
    }
  }
  function unify(pattern: string, actual: string, bound: Map<string, string>, names: ReadonlySet<string>) {
    if (actual === 'null' || actual === OPEN || actual === 'var') return;
    if (names.has(pattern)) {
      const prior = bound.get(pattern);
      if (!prior || (prior !== actual && assignable(prior, actual))) bound.set(pattern, actual);
      return;
    }
    if (pattern.endsWith('?')) return unify(neededType(pattern), neededType(actual), bound, names);
    const item = component(pattern);
    if (item) {
      if (component(actual) && rank(pattern) === rank(actual)) unify(item, component(actual)!, bound, names);
      return;
    }
    const args = genericArgs(pattern);
    if (!args.length) return;
    if (head(pattern) === 'IEnumerable') {
      const found = itemOf(actual);
      if (found) unify(args[0]!, found, bound, names);
      return;
    }
    const queue = [actual];
    for (const type of queue) {
      if (head(type) === head(pattern)) {
        genericArgs(type).forEach((arg, i) => args[i] && unify(args[i], arg, bound, names));
        return;
      }
      queue.push(...(declarations.get(type)?.bases.map(normalized) ?? []));
    }
  }
  /** Infere ou aplica os argumentos de tipo. Devolve undefined quando o método não serve para a chamada. */
  function closeMethod(
    entry: { owner: Decl; method: Method },
    node: Extract<Expr, { tag: 'call' }>,
    actual: string[],
    env: Env,
    state: State,
  ): { owner: Decl; method: Method } | undefined {
    const { owner, method } = entry;
    if (!method.generics.length) return node.targs ? undefined : entry;
    const names = new Set(method.generics.map((param) => param.name)),
      bound = new Map<string, string>();
    if (node.targs) {
      if (node.targs.length !== names.size) return;
      method.generics.forEach((param, i) => bound.set(param.name, valid(node, node.targs![i]!)));
    } else if (method.params.length !== actual.length) return;
    const params = method.params.map((param) => normalized(param.type));
    if (!node.targs) {
      params.forEach((type, i) => unify(type, actual[i]!, bound, names));
      node.args.forEach((arg, i) => {
        const wanted = actual[i] === OPEN && !declarations.has(params[i]!) && delegateOf(params[i]!);
        if (!wanted) return;
        const known = wanted.params.map((type) => instantiate(type, bound));
        if (arg.tag !== 'lambda') {
          const candidates = groupCandidates(arg, env, state) ?? [];
          if (candidates.length !== 1) return;
          wanted.params.forEach((type, at) => unify(type, candidates[0]!.params[at] ?? OPEN, bound, names));
          return unify(wanted.result, candidates[0]!.result, bound, names);
        }
        if (known.length !== arg.params.length) return;
        arg.types.forEach((type, at) => unify(wanted.params[at]!, valid(arg, type), bound, names));
        const ready = wanted.params.map((type) => instantiate(type, bound));
        if (wanted.result === 'void' || ready.some((type) => mentions(type, names))) return;
        unify(wanted.result, lambdaResult(arg, ready, env, state), bound, names);
      });
    }
    if (method.generics.some((param) => !bound.has(param.name))) return;
    const args = method.generics.map((param) => bound.get(param.name)!);
    if (args.includes('void')) return;
    const made = specialize(node, owner, method, args);
    specializedFrom.add(made);
    return { owner, method: made };
  }
  const mentions = (type: string, names: ReadonlySet<string>) =>
    (type.match(/[_\p{L}][_\p{L}\p{Nd}@]*/gu) ?? []).some((word) => names.has(word));
  function innerEnv(env: Env, result: string, inner: Env['inner']): Env {
    return {
      ...scope(env),
      boundary: env.scopes.length,
      inner: env.inner === 'static' ? 'static' : inner,
      loops: 0,
      breaks: 0,
      breakTo: [],
      continueTo: [],
      outs: [],
      inCatch: false,
      cleanup: undefined,
      inferred: undefined,
      result,
    };
  }
  function lambdaResult(node: Lambda, params: string[], env: Env, state: State): string {
    const inner = innerEnv(env, 'void', 'lambda'),
      path = new Set(state);
    node.params.forEach((name, i) =>
      register({ name, type: params[i]!, readonly: false }, params[i]!, inner, path, true, node),
    );
    if (node.body) return read(node.body, inner, path);
    const found: string[] = [];
    statement(node.block!, { ...inner, inferred: found }, path);
    return found.find((type) => found.every((other) => assignable(other, type))) ?? 'void';
  }
  function lambda(node: Lambda, expected: string, env: Env, state: State): string {
    const wanted = delegateOf(expected);
    if (!wanted || wanted.params.length !== node.params.length || wanted.modes?.some(Boolean))
      return reject(node, 'Lambda precisa de um tipo delegate explícito e compatível.');
    const inner = innerEnv(env, wanted.result, 'lambda'),
      path = new Set(state),
      params = node.params.map((name, i) => ({ name, type: wanted.params[i]!, readonly: false }));
    for (const [i, param] of params.entries()) {
      const written = node.types[i];
      if (written && valid(node, written) !== param.type)
        reject(node, `O parâmetro ${param.name} deve ser ${param.type}.`);
      register(param, param.type, inner, path, true, node);
    }
    bindings.set(node, params);
    if (node.block) {
      if (statement(node.block, inner, path) && wanted.result !== 'void')
        reject(node, 'Existe caminho sem retorno na lambda.');
    } else if (wanted.result === 'void') {
      effect(node.body!);
      read(node.body!, inner, path);
    } else
      assign(node, read(node.body!, inner, path, wanted.result), wanted.result, constants.get(node.body!));
    return expected;
  }
  function effect(node: Expr) {
    const action = node.tag === 'safe' ? node.access : node;
    if (
      !['assignment', 'call', 'new'].includes(action.tag) &&
      !(action.tag === 'unary' && ['++', '--'].includes(action.op))
    )
      reject(node, 'Expressão não permitida como instrução C#.');
  }
  const isStruct = (type: string) => declarations.get(type)?.kind === 'struct';
  /** Uma posição de memória do jogador. Propriedades e List<T> entregam cópias de struct. */
  function isVariable(node: Expr): boolean {
    const link = links.get(node);
    if (link?.kind === 'this') return true;
    if (link?.kind === 'local') return !link.slot.readonly;
    if (link?.kind === 'field')
      return (
        !link.field.property &&
        !link.field.readonly &&
        (node.tag !== 'member' ||
          isStatic(link.field) ||
          !isStruct(get(node.receiver)) ||
          isVariable(node.receiver))
      );
    return node.tag === 'index' && !!component(get(node.receiver));
  }
  function detach(receiver: Expr) {
    if (isStruct(get(receiver)) && !isVariable(receiver)) detached.add(receiver);
  }
  function userOperator(node: Expr, op: string, args: Expr[], actual: string[]): Call | undefined {
    const name = 'operator ' + op,
      owners = new Set(actual.map(neededType));
    const found = [...owners].flatMap((type) => methods(type, name)).map(signatureOf);
    const usable = found.filter((call) => call.params.length === actual.length);
    if (!usable.length) return;
    const call = choose(node, name, usable, args, actual);
    calls.set(node, call);
    return call;
  }
  const castable = (from: string, to: string): boolean => {
    const a = neededType(from),
      b = neededType(to);
    if (numeric(a) && numeric(b)) return true;
    if ((userEnum(a) && numeric(b)) || (numeric(a) && userEnum(b))) return true;
    if (assignable(from, to) || assignable(to, from) || assignable(a, b)) return true;
    const open = (type: string) => refType(type) && !declarations.get(type)?.modifiers.includes('sealed');
    return (isInterface(a) && open(b)) || (isInterface(b) && open(a));
  };
  /** Itens de um inicializador de array, achatados na ordem de linha. */
  function arrayItems(node: Expr, list: Expr[], type: string, env: Env, state: State) {
    const item = component(type)!,
      shape: number[] = [],
      items: Expr[] = [];
    const visit = (entries: Expr[], depth: number, site: Expr) => {
      shape[depth] ??= entries.length;
      if (shape[depth] !== entries.length) reject(site, 'As linhas da matriz precisam ter o mesmo tamanho.');
      for (const entry of entries) {
        if (depth + 1 < rank(type)) {
          if (entry.tag !== 'group' || entry.indexed)
            return reject(entry, 'Esperada uma linha entre chaves.');
          visit(entry.items, depth + 1, entry);
        } else {
          assign(entry, read(entry, env, state, item), item, constants.get(entry));
          items.push(entry);
        }
      }
    };
    visit(list, 0, node);
    while (shape.length < rank(type)) shape.push(0);
    shapes.set(node, { shape, items });
  }
  function fieldTarget(node: Expr, env: Env, state: State, initialized: boolean): string {
    const type = read(node, env, state, undefined, initialized),
      entry = links.get(node);
    if (node.tag === 'member' && entry?.kind === 'field' && !isStatic(entry.field))
      if (isStruct(get(node.receiver)) && !isVariable(node.receiver))
        reject(node, 'O valor struct é uma cópia temporária. Guarde-o numa variável antes de alterar.');
    if (entry?.kind === 'local' && !entry.slot.readonly) return type;
    if (entry?.kind === 'this' && isStruct(type)) return type;
    if (entry?.kind === 'field') {
      const { property } = entry.field;
      const setAccess = property?.access.set;
      if (setAccess && !accessible([setAccess], entry.owner, env))
        reject(node, `Escrita de ${entry.field.name} é restrita.`);
      const sameInstance =
        node.tag === 'name' ||
        (node.tag === 'member' && node.receiver.tag === 'name' && node.receiver.name === 'this');
      const constructing =
        env.owner === entry.owner &&
        !!env.method?.constructor &&
        !env.inner &&
        isStatic(env.method) === isStatic(entry.field) &&
        (sameInstance || isStatic(entry.field)) &&
        !entry.field.modifiers.includes('const');
      const automatic = !!property && !property.getter && !property.setter;
      if (
        (!entry.field.readonly || constructing) &&
        (!property || (property.set && (!property.init || constructing)) || (automatic && constructing))
      )
        return type;
    }
    if (node.tag === 'index' && get(node.receiver) !== 'string') {
      if (component(get(node.receiver)) || ['List', 'Dictionary'].includes(head(get(node.receiver))))
        return type;
    }
    return reject(node, 'O destino não pode receber atribuição.');
  }
  function operated(
    node: Expr,
    op: string,
    a: string,
    b: string,
    args: [Expr, Expr],
    left?: Scalar,
    right?: Scalar,
  ): string {
    if (op !== '??' && a !== 'void' && b !== 'void') {
      const user = userOperator(node, op, args, [a, b]);
      if (user) return user.result;
    }
    if (op === '??') {
      if (a === 'null') return b;
      if (valueType(a) && !a.endsWith('?'))
        return reject(node, 'O operando esquerdo de ?? precisa aceitar null.');
      if (assignable(b, neededType(a), right)) return neededType(a);
      if (assignable(b, a, right)) return a;
      if (assignable(neededType(a), b, left)) return b;
      return reject(node, 'Operandos incompatíveis de ??.');
    }
    if (op === '+' && (a === 'string' || b === 'string') && a !== 'void' && b !== 'void') return 'string';
    if (a === 'bool' && b === 'bool' && ['&&', '||', '&', '|', '^', '==', '!='].includes(op)) return 'bool';
    const t = neededType(a),
      u = neededType(b),
      lifted = t !== a || u !== b;
    if (numeric(t) && numeric(u)) {
      if (shifts.has(op)) {
        if (!integer(t) || !implicitNumber(u, 'int', right))
          reject(node, 'Shift exige inteiro e deslocamento int.');
        return unaryNumber(t) + (lifted ? '?' : '');
      }
      if (!comparisons.has(op) && !binaryMath.has(op)) return reject(node, `Operador ${op} exige booleanos.`);
      if (['|', '&', '^'].includes(op) && (!integer(t) || !integer(u)))
        reject(node, 'Operação bit a bit exige tipos inteiros.');
      const result = promote(t, u, node, left, right);
      return comparisons.has(op) ? 'bool' : result + (lifted ? '?' : '');
    }
    if (userEnum(t) && t === u && comparisons.has(op)) return 'bool';
    if ((op === '==' || op === '!=') && (assignable(a, b, left) || assignable(b, a, right))) {
      const plain = (type: string) => type !== 'null' && !refType(type) && !enums.has(neededType(type));
      if (!plain(a) || !plain(b) || (t === 'bool' && u === 'bool')) return 'bool';
    }
    return reject(node, `Operador ${op} não aceita ${a} e ${b}.`);
  }
  const get = (expr: Expr) => types.get(expr)!;
  function native(
    owner: string,
    name: string,
    actual: string[],
    node: Expr,
    statically: boolean,
  ): Signature | Signature[] | undefined {
    const generic = genericArgs(owner),
      type = head(owner),
      elem = generic[0] ?? 'object';
    const extra = nativeSignatures(owner, name, actual, statically, itemOf);
    if (extra.length) return extra;
    if (owner === 'Console' && ['WriteLine', 'Write'].includes(name) && actual.length <= 1) {
      permit(node, 'print');
      return { params: actual, result: 'void' };
    }
    if (owner === 'object' && statically && name === 'ReferenceEquals')
      return { params: ['object', 'object'], result: 'bool' };
    if (name === 'GetType' && !statically && !actual.length) return { params: [], result: 'Type' };
    if (name === 'Equals' && !statically && actual.length === 1)
      return { params: ['object'], result: 'bool' };
    if (name === 'ToString' && actual.length === 0 && !statically) return { params: [], result: 'string' };
    if (owner === 'string') {
      if (['Contains', 'StartsWith', 'EndsWith'].includes(name))
        return { params: ['string'], result: 'bool' };
      if (name === 'Substring')
        return { params: actual.length === 1 ? ['int'] : ['int', 'int'], result: 'string' };
      if (['ToUpperInvariant', 'ToLowerInvariant', 'Trim'].includes(name))
        return { params: [], result: 'string' };
    }
    if (owner === 'Math') {
      enable(node, 'math');
      if (['Sqrt', 'Floor', 'Ceiling', 'Truncate'].includes(name))
        return { params: ['double'], result: 'double' };
      if (name === 'Pow') return { params: ['double', 'double'], result: 'double' };
      if (['Abs', 'Min', 'Max'].includes(name)) {
        const number =
          actual.length === 1
            ? unaryNumber(actual[0]!)
            : actual.length === 2
              ? promote(actual[0]!, actual[1]!, node)
              : 'double';
        if (numeric(number) && (!['uint', 'ulong'].includes(number) || name !== 'Abs'))
          return { params: Array<string>(name === 'Abs' ? 1 : 2).fill(number), result: number };
      }
    }
    if (!['List', 'Dictionary', 'HashSet', 'Queue', 'Stack', 'PriorityQueue'].includes(type)) return;
    if (name === 'Clear') return { params: [], result: 'void' };
    if (name === 'Contains' && ['List', 'HashSet', 'Queue', 'Stack'].includes(type))
      return { params: [elem], result: 'bool' };
    if (name === 'Add')
      return type === 'List'
        ? { params: [elem], result: 'void' }
        : type === 'HashSet'
          ? { params: [elem], result: 'bool' }
          : type === 'Dictionary'
            ? { params: [elem, generic[1]!], result: 'void' }
            : undefined;
    if (name === 'Remove' && ['List', 'HashSet', 'Dictionary'].includes(type))
      return { params: [elem], result: 'bool' };
    if (type === 'List' && name === 'RemoveAt') return { params: ['int'], result: 'void' };
    if (type === 'List' && name === 'IndexOf') return { params: [elem], result: 'int' };
    if (type === 'List' && name === 'ToArray') return { params: [], result: elem + '[]' };
    if (type === 'Dictionary' && name === 'ContainsKey') return { params: [elem], result: 'bool' };
    if (name === 'Enqueue' && (type === 'Queue' || type === 'PriorityQueue'))
      return { params: type === 'Queue' ? [elem] : [elem, generic[1]!], result: 'void' };
    if (type === 'Stack' && name === 'Push') return { params: [elem], result: 'void' };
    if (
      (name === 'Peek' && ['Stack', 'Queue', 'PriorityQueue'].includes(type)) ||
      (name === 'Pop' && type === 'Stack') ||
      (name === 'Dequeue' && ['Queue', 'PriorityQueue'].includes(type))
    )
      return { params: [], result: elem };
  }

  function read(node: Expr, env: Env, state: State, expected?: string, want = true): string {
    const type =
      (expected && methodGroup(node, expected, env, state)) || expression(node, env, state, expected, want);
    types.set(node, type);
    return type;
  }
  /** Analisa uma condição e separa o que cada resultado garante. */
  function test(node: Expr, env: Env, state: State): Paths {
    let paths: Paths | undefined;
    if (node.tag === 'binary' && (node.op === '&&' || node.op === '||')) {
      enable(node, 'bool');
      const both = node.op === '&&',
        left = test(node.left, env, state),
        right = test(node.right, env, (both ? left.yes : left.no) ?? new Set(state));
      const a = get(node.left),
        b = get(node.right);
      if (a !== 'bool' || b !== 'bool') reject(node, `Operador ${node.op} não aceita ${a} e ${b}.`);
      const x = constants.get(node.left),
        y = constants.get(node.right);
      if (typeof x === 'boolean' && typeof y === 'boolean') fold(node, both ? x && y : x || y);
      const merge = (one: State | null, two: State | null) => {
        if (!one || !two) return one ?? two;
        const merged = new Set<Local>();
        intersect(merged, one, two);
        return merged;
      };
      paths = both
        ? { yes: left.yes && right.yes, no: merge(left.no, left.yes && right.no) }
        : { no: left.no && right.no, yes: merge(left.yes, left.no && right.yes) };
    } else if (node.tag === 'unary' && node.op === '!') {
      enable(node, 'bool');
      const inner = test(node.operand, env, state),
        type = get(node.operand);
      if (type !== 'bool') {
        const user = userOperator(node, '!', [node.operand], [type]);
        if (user?.result !== 'bool') reject(node, '! exige bool.');
      }
      const value = constants.get(node.operand);
      if (typeof value === 'boolean') fold(node, !value);
      paths = { yes: inner.no, no: inner.yes };
    } else if (node.tag === 'is') {
      enable(node, 'compare');
      const from = read(node.operand, env, state);
      if (from === 'void' || from.startsWith('@') || from === 'null') reject(node, 'is exige um valor.');
      if (node.value) {
        const type = read(node.value, env, state);
        if (!constants.has(node.value)) reject(node.value, 'is exige tipo ou constante.');
        if (!castable(type, from) && type !== 'null') reject(node, `${from} não pode ser ${type}.`);
        if (type === 'null' && valueType(from) && !from.endsWith('?'))
          reject(node, `${from} não aceita null.`);
      } else {
        const type = valid(node, node.type);
        if (!castable(from, type)) reject(node, `Um valor ${from} nunca é ${type}.`);
      }
      const yes = new Set(state);
      if (node.slot) {
        const type = valid(node, node.type);
        register(node.slot, type, env, state, false, node.slot);
        yes.add(node.slot);
      }
      paths = node.negate ? { yes: new Set(state), no: yes } : { yes, no: new Set(state) };
    }
    if (paths) types.set(node, 'bool');
    else {
      read(node, env, state);
      paths = { yes: new Set(state), no: new Set(state) };
    }
    const value = constants.get(node);
    return value === true ? { ...paths, no: null } : value === false ? { ...paths, yes: null } : paths;
  }
  function expression(node: Expr, env: Env, state: State, expected?: string, want = true): string {
    switch (node.tag) {
      case 'literal': {
        const result = literal(node);
        if (typeof result.value === 'string' && result.value.length > LIMITS.text)
          reject(node, 'Texto excede o limite.');
        constants.set(node, result.value);
        return result.type;
      }
      case 'name': {
        for (let i = env.scopes.length - 1; i >= 0; i--) {
          const slot = env.scopes[i]!.get(node.name);
          if (!slot) continue;
          if (want && !state.has(slot)) reject(node, `A variável ${node.name} pode estar sem inicialização.`);
          if (i < env.boundary) {
            if (slot.mode) reject(node, `Parâmetro ${slot.mode} não pode ser capturado.`);
            if (env.inner === 'static' && !constantSlots.has(slot) && !localFunctions.has(slots.get(slot)!))
              reject(node, 'Função local static não captura variáveis.');
          }
          links.set(node, { kind: 'local', slot });
          if (constantSlots.has(slot)) constants.set(node, constantSlots.get(slot)!);
          return slots.get(slot)!;
        }
        if (node.name === '?') {
          links.set(node, { kind: 'hole' });
          return neededType(types.get(node)!);
        }
        const instance = () => {
          if (env.inner && (env.owner!.kind === 'struct' || env.inner === 'static'))
            reject(node, 'Copie o valor de this para uma variável antes de capturar.');
        };
        if (node.name === 'this' || node.name === 'base') {
          if (!env.owner || !env.method || isStatic(env.method))
            return reject(node, `${node.name} exige uma instância.`);
          instance();
          links.set(node, { kind: 'this' });
          if (node.name === 'this') return env.owner.name;
          const parent = normalized(env.owner.bases[0] ?? 'object');
          return isInterface(parent) ? 'object' : parent;
        }
        const field = env.owner && fields(env.owner.name, node.name);
        if (field) {
          if (env.method && isStatic(env.method) && !isStatic(field.field))
            reject(node, 'Campo de instância em método static.');
          if (!env.method && !isStatic(field.field))
            reject(node, 'Inicializador não lê membros da instância.');
          if (!isStatic(field.field)) instance();
          return access(node, field, env, want, isStatic(field.field));
        }
        const type = normalized(node.name);
        if (type.includes('<')) {
          valid(node, type);
          links.set(node, { kind: 'type', name: type });
          return '@' + type;
        }
        if (declarations.has(type) || builtins.has(type) || numeric(type) || enums.has(type)) {
          links.set(node, { kind: 'type', name: type });
          return '@' + type;
        }
        if (apiEnums.Direction.includes(node.name) && unit.imports.has('static Dungeon.Game')) {
          links.set(node, { kind: 'enum', type: 'Direction', name: node.name });
          return 'Direction';
        }
        return reject(node, `Nome C# desconhecido: ${node.name}.`, 'unknown-name');
      }
      case 'member': {
        if (
          node.receiver.tag === 'name' &&
          ((node.receiver.name === 'System' && ['Console', 'Math', 'Array', 'Object'].includes(node.name)) ||
            (node.receiver.name === 'Dungeon' && node.name === 'Game'))
        ) {
          const name = normalized(node.name);
          links.set(node, { kind: 'type', name });
          return '@' + name;
        }
        const r = read(node.receiver, env, state),
          statically = r.startsWith('@'),
          owner = statically ? r.slice(1) : r;
        const decl = declarations.get(owner);
        if (
          statically &&
          (enums.get(owner)?.includes(node.name) ||
            (decl?.kind === 'enum' && decl.members.some((field) => field.name === node.name)))
        ) {
          links.set(node, { kind: 'enum', type: owner, name: node.name });
          return owner;
        }
        if (
          statically &&
          numeric(owner) &&
          ['MinValue', 'MaxValue', 'NaN', 'PositiveInfinity', 'NegativeInfinity'].includes(node.name)
        ) {
          let value: Scalar;
          if (integer(owner)) {
            const all =
              owner === 'ulong'
                ? 64
                : owner === 'long'
                  ? 63
                  : owner === 'uint'
                    ? 32
                    : owner === 'int'
                      ? 31
                      : ['char', 'ushort', 'short'].includes(owner)
                        ? owner === 'short'
                          ? 15
                          : 16
                        : owner === 'sbyte'
                          ? 7
                          : 8;
            if (node.name !== 'MinValue' && node.name !== 'MaxValue')
              return reject(node, 'Constante inteira indisponível.');
            value =
              node.name === 'MaxValue'
                ? (1n << BigInt(all)) - 1n
                : ['char', 'ushort', 'uint', 'ulong', 'byte'].includes(owner)
                  ? 0n
                  : -(1n << BigInt(all));
          } else {
            const max = owner === 'float' ? 3.4028234663852886e38 : Number.MAX_VALUE;
            value =
              node.name === 'MaxValue'
                ? max
                : node.name === 'MinValue'
                  ? -max
                  : node.name === 'NaN'
                    ? NaN
                    : node.name === 'PositiveInfinity'
                      ? Infinity
                      : -Infinity;
          }
          constants.set(node, value);
          return owner;
        }
        const field = fields(owner, node.name);
        if (field) return access(node, field, env, want, statically);
        if (
          !statically &&
          ((node.name === 'Length' && (component(owner) || owner === 'string')) ||
            (node.name === 'Rank' && component(owner)) ||
            (node.name === 'Count' &&
              ['List', 'Dictionary', 'HashSet', 'Queue', 'Stack', 'PriorityQueue']
                .concat('KeyCollection', 'ValueCollection')
                .includes(head(owner))) ||
            (['Keys', 'Values'].includes(node.name) && head(owner) === 'Dictionary') ||
            (node.name === 'Name' && owner === 'Type') ||
            (node.name === 'InnerException' && isException(owner)) ||
            (node.name === 'HasValue' && owner.endsWith('?')) ||
            (node.name === 'Value' && owner.endsWith('?')) ||
            (node.name === 'Message' && isException(owner)))
        ) {
          links.set(node, { kind: 'property' });
          if (node.name === 'Keys' || node.name === 'Values')
            return `${node.name.slice(0, -1)}Collection<${genericArgs(owner).join(',')}>`;
          if (node.name === 'Name') return 'string';
          if (node.name === 'InnerException') return 'Exception';
          return node.name === 'HasValue'
            ? 'bool'
            : node.name === 'Value'
              ? neededType(owner)
              : node.name === 'Message'
                ? 'string'
                : 'int';
        }
        return reject(node, `Membro ${owner}.${node.name} fora do perfil C#.`, 'unknown-name');
      }
      case 'index': {
        const type = read(node.receiver, env, state),
          item = component(type),
          map = head(type) === 'Dictionary';
        if (!item && type !== 'string' && head(type) !== 'List' && !map)
          return reject(node, 'O valor não admite indexação C#.');
        if (node.indices.length !== (item ? rank(type) : 1)) reject(node, 'Número de índices C# incorreto.');
        for (const index of node.indices)
          assign(index, read(index, env, state), map ? genericArgs(type)[0]! : 'int', constants.get(index));
        return item ?? (type === 'string' ? 'char' : genericArgs(type)[map ? 1 : 0]!);
      }
      case 'typeof':
        valid(node, node.type);
        return 'Type';
      case 'default':
        if (node.type === 'var') return expected ?? reject(node, 'default precisa de um tipo conhecido.');
        return valid(node, node.type);
      case 'checked':
        return read(node.operand, { ...env, check: node.active }, state, expected);
      case 'cast': {
        const type = valid(node, node.type),
          open = isOpen(node.operand!, env, state),
          from = read(node.operand!, env, state, open ? type : undefined);
        if (!castable(from, type)) reject(node, `Cast C# inválido de ${from} para ${type}.`);
        if (enums.has(neededType(from)) !== enums.has(neededType(type)) && numeric(neededType(from)))
          reject(node, 'Enums do jogo não têm valor numérico.', 'unsupported');
        const value = constants.get(node.operand!);
        if (typeof value === 'bigint' && integer(type) && !fits(value, type) && env.check !== false)
          reject(node, 'Estouro em conversão constante.');
        if (value !== undefined && (type === from || (typeof value === 'bigint' && numeric(type))))
          fold(node, typeof value === 'bigint' && integer(type) ? wrap(value, type) : coerce(value, type)!);
        return type;
      }
      case 'lambda':
        enable(node, 'def');
        return lambda(node, expected ?? '', env, state);
      case 'is': {
        const paths = test(node, env, state);
        intersect(state, paths.yes, paths.no);
        return 'bool';
      }
      case 'as': {
        const type = valid(node, node.type),
          from = read(node.operand, env, state);
        if (!refType(type) && !type.endsWith('?')) reject(node, 'as exige tipo de referência ou nullable.');
        if (!castable(from, type)) reject(node, `Um valor ${from} nunca é ${type}.`);
        return type;
      }
      case 'ref':
        return reject(node, `${node.mode} só aparece em argumentos.`);
      case 'group':
        if (!expected || !component(expected) || node.indexed)
          return reject(node, 'Chaves sem new só inicializam arrays.');
        gate(node, expected);
        arrayItems(node, node.items, expected, env, state);
        return expected;
      case 'interpolation':
        for (const part of node.parts)
          if (
            typeof part !== 'string' &&
            ['void', '@'].some((kind) => read(part, env, state).startsWith(kind))
          )
            reject(part, 'A interpolação exige um valor.');
        return 'string';
      case 'safe': {
        const type = read(node.receiver, env, state);
        if (type.startsWith('@') || (valueType(type) && !type.endsWith('?')))
          return reject(node, 'O operando de ?. precisa aceitar null.');
        types.set(node.hole, type);
        const result = read(node.access, env, new Set(state));
        return valueType(result) && !result.endsWith('?') ? result + '?' : result;
      }
      case 'new': {
        let written = node.type;
        if (written === 'var')
          written = neededType(expected ?? reject(node, 'new() precisa de um tipo conhecido.'));
        if (written === 'var[]') {
          const found = (node.items ?? []).map((item) => read(item, env, state));
          const best = found.find((type) =>
            found.every((other, i) => assignable(other, type, constants.get(node.items![i]!))),
          );
          if (!best || best === 'null' || best === 'void')
            return reject(node, 'new[] precisa de itens com um tipo comum.');
          written = best + '[]';
        }
        const type = valid(node, written);
        gate(node, type);
        if (component(type)) {
          if (node.args.length || node.size === null || (!node.size.length && !node.items))
            reject(node, 'Array precisa de dimensão ou itens.');
          for (const size of node.size) {
            const sizeType = read(size, env, state),
              value = constants.get(size);
            assign(size, sizeType, 'int', value);
            if (typeof value === 'bigint' && value < 0n)
              reject(size, 'Dimensão constante de array não pode ser negativa.');
          }
          if (node.items) {
            arrayItems(node, node.items, type, env, state);
            const { shape } = shapes.get(node)!;
            node.size.forEach((size, i) => {
              const value = constants.get(size);
              if (value === undefined) reject(size, 'Com inicializador, a dimensão precisa ser constante.');
              if (value !== BigInt(shape[i]!)) reject(size, 'Dimensão e inicializador incompatíveis.');
            });
          }
        } else if (
          declarations.get(type)?.kind === 'opaque' ||
          numeric(type) ||
          type === 'bool' ||
          enums.has(type)
        ) {
          const flags = declarations.get(type)?.modifiers;
          if (
            node.args.length ||
            node.items ||
            (flags && !flags.some((rule) => rule === 'new' || rule === 'struct'))
          )
            reject(node, `${type} não garante construtor sem parâmetros.`);
        } else {
          const decl = declarations.get(type);
          if (decl) {
            if (
              decl.kind === 'interface' ||
              decl.kind === 'delegate' ||
              decl.modifiers.some((m) => m === 'abstract' || m === 'static')
            )
              reject(node, `O tipo ${type} não pode ser instanciado.`);
            const constructors = decl.methods.filter((method) => method.constructor && !isStatic(method)),
              implied = decl.kind === 'struct' && !constructors.some((method) => !method.params.length);
            if ((constructors.length || node.args.length) && !(implied && !node.args.length)) {
              const overloads = constructors
                .filter((method) => accessible(method.modifiers, decl, env))
                .map((method) => ({ ...signatureOf({ owner: decl, method }), result: type }));
              const actual = argumentTypes(node.args, env, state),
                found = choose(node, type, overloads, node.args, actual);
              settle(found, node.args, actual, env, state);
              calls.set(node, found);
            }
            for (const item of node.items ?? []) {
              if (item.tag !== 'assignment' || item.op !== '=' || item.left.tag !== 'name')
                reject(item, 'Inicializador de objeto exige nome de campo.');
              const field = fields(type, item.left.name);
              const setAccess = field?.field.property?.access.set;
              if (
                !field ||
                field.field.readonly ||
                (field.field.property && !field.field.property.set) ||
                (setAccess && !accessible([setAccess], field.owner, env))
              )
                return reject(item, 'Campo indisponível para inicialização.');
              if (item.right.tag === 'group')
                reject(item.right, 'Inicializador aninhado fica fora do perfil C#. Use new.', 'unsupported');
              const fieldType = access(item.left, field, env, false);
              assign(item, read(item.right, env, state, fieldType), fieldType, constants.get(item.right));
            }
          } else if (type === 'object' || isException(type)) {
            if (node.args.length > 2 * Number(isException(type)) || node.items)
              reject(node, 'Construtor fora deste perfil.');
            node.args.forEach((arg, i) => assign(arg, read(arg, env, state), i ? 'Exception' : 'string'));
          } else {
            const root = head(type),
              [key, value] = genericArgs(type);
            if (!['List', 'Dictionary', 'HashSet', 'Stack', 'Queue', 'PriorityQueue'].includes(root))
              reject(node, 'Construtor de biblioteca fora deste perfil.', 'unsupported');
            if (node.args.length) {
              const only = (...params: string[]): Call[] =>
                params.map((param) => ({
                  kind: 'native',
                  owner: type,
                  name: 'new',
                  params: [param],
                  result: type,
                }));
              const overloads =
                root === 'PriorityQueue'
                  ? only(valid(node, `IComparer<${value}>`))
                  : root === 'Dictionary'
                    ? only(type, 'int')
                    : only(`IEnumerable<${key}>`, 'int');
              const actual = argumentTypes(node.args, env, state),
                found = choose(node, type, overloads, node.args, actual);
              settle(found, node.args, actual, env, state);
              calls.set(node, found);
            }
            if (node.items && !['List', 'HashSet', 'Dictionary'].includes(root))
              reject(node, `${root} não aceita inicializador. Use ${root === 'Stack' ? 'Push' : 'Enqueue'}.`);
            for (const item of node.items ?? []) {
              if (root !== 'Dictionary') {
                assign(item, read(item, env, state, key), key!, constants.get(item));
                continue;
              }
              if (item.tag !== 'group' || item.items.length !== 2)
                return reject(item, 'Use { chave, valor } ou [chave] = valor.');
              item.items.forEach((part, i) => {
                const wanted = i ? value! : key!;
                assign(part, read(part, env, state, wanted), wanted, constants.get(part));
              });
              types.set(item, type);
            }
          }
        }
        return type;
      }
      case 'call': {
        const callee = node.callee;
        let name = '',
          owner = env.owner?.name ?? '',
          statically = false,
          receiverType = '';
        if (callee.tag === 'name') {
          name = callee.name;
          if (env.scopes.some((scope) => scope.has(name))) receiverType = read(callee, env, state);
        } else if (callee.tag === 'member') {
          name = callee.name;
          receiverType = read(callee.receiver, env, state);
          statically = receiverType.startsWith('@');
          owner = statically ? receiverType.slice(1) : receiverType;
        } else receiverType = read(callee, env, state);
        let target = callee.tag === 'member' && name !== 'Invoke' ? undefined : delegateOf(receiverType);
        const held = callee.tag === 'member' && !target && fields(owner, name);
        if (held && !methods(owner, name).length) target = delegateOf(read(callee, env, state));
        if (callee.tag === 'name' && !receiverType && env.owner && !methods(owner, name).length)
          if (fields(owner, name)) target = delegateOf(read(callee, env, state));
        if (target) {
          const call: Call = { ...target, kind: 'lambda', through: callee.tag === 'member' && !held };
          const actual = argumentTypes(node.args, env, state);
          choose(node, 'delegate', [call], node.args, actual);
          settle(call, node.args, actual, env, state);
          calls.set(node, call);
          return call.result;
        }
        const declared = methods(owner, name).filter(
          (e) =>
            accessible(e.method.modifiers, e.owner, env) &&
            (callee.tag === 'name'
              ? isStatic(e.method) || (!!env.method && !isStatic(env.method))
              : statically === isStatic(e.method)),
        );
        const actual = argumentTypes(node.args, env, state);
        if (declared.length) {
          const overloads = declared.flatMap((entry) => {
            const closed = closeMethod(entry, node, actual, env, state);
            return closed ? [signatureOf(closed)] : [];
          });
          const found = choose(node, name, overloads, node.args, actual);
          settle(found, node.args, actual, env, state);
          calls.set(node, found);
          if (callee.tag === 'member' && !statically) detach(callee.receiver);
          if (found.kind === 'user' && callee.tag === 'name' && !isStatic(found.method) && env.inner)
            if (env.owner?.kind === 'struct' || env.inner === 'static')
              reject(node, 'Copie o valor de this para uma variável antes de capturar.');
          if (
            found.kind === 'user' &&
            found.method.modifiers.includes('abstract') &&
            callee.tag === 'member' &&
            callee.receiver.tag === 'name' &&
            callee.receiver.name === 'base'
          )
            reject(node, 'O método da base é abstrato.');
          return found.result;
        }
        if (
          (owner === 'Game' && statically) ||
          (callee.tag === 'name' && unit.imports.has('static Dungeon.Game') && Object.hasOwn(api, name))
        ) {
          const signatures = api[name];
          if (!signatures || (name !== 'print' && !context.knownFunctions.includes(name)))
            return reject(node, `Operação ${name} não existe no jogo.`, 'unknown-name');
          permit(node, name);
          const found = choose<Signature>(node, name, signatures, node.args, actual);
          settle(found, node.args, actual, env, state);
          calls.set(node, { ...found, kind: 'host', owner: 'Game', name });
          return found.result;
        }
        const lib =
          callee.tag === 'member' && !node.targs ? native(owner, name, actual, node, statically) : undefined;
        if (!lib) return reject(node, `Método C# fora do perfil: ${name}.`, 'unknown-name');
        const found = choose<Signature>(node, name, Array.isArray(lib) ? lib : [lib], node.args, actual);
        for (const type of found.params) if (type.includes('<')) valid(node, type);
        settle(found, node.args, actual, env, state);
        calls.set(node, { ...found, kind: 'native', owner, name });
        return found.result;
      }
      case 'unary': {
        if (
          node.op === '-' &&
          node.operand.tag === 'literal' &&
          /^(2147483648|9223372036854775808[Ll]?)$/.test(node.operand.raw.replaceAll('_', ''))
        ) {
          const big = node.operand.raw.replace(/[_lL]/g, '');
          constants.set(node, -BigInt(big));
          return big.length === 10 ? 'int' : 'long';
        }
        const update = node.op === '++' || node.op === '--';
        if (node.op === '!') {
          const paths = test(node, env, state);
          intersect(state, paths.yes, paths.no);
          return 'bool';
        }
        enable(node, 'math');
        const type = update ? fieldTarget(node.operand, env, state, true) : read(node.operand, env, state);
        const user = !update && userOperator(node, node.op, [node.operand], [type]);
        if (user) return user.result;
        const base = neededType(type),
          lifted = type.endsWith('?') ? '?' : '';
        if (!numeric(base) || (node.op === '~' && !integer(base)) || (node.op === '-' && base === 'ulong'))
          reject(node, `Operador ${node.op} incompatível com ${type}.`);
        if (update) return type;
        const result = (node.op === '-' && base === 'uint' ? 'long' : unaryNumber(base)) + lifted;
        const value = constants.get(node.operand);
        if (typeof value === 'bigint' && ['+', '-', '~'].includes(node.op))
          constants.set(node, node.op === '-' ? -value : node.op === '~' ? ~value : value);
        if (typeof value === 'number' && node.op !== '~') fold(node, node.op === '-' ? -value : value);
        return result;
      }
      case 'binary': {
        if (node.op === '&&' || node.op === '||') {
          const paths = test(node, env, state);
          intersect(state, paths.yes, paths.no);
          return 'bool';
        }
        enable(node, comparisons.has(node.op) ? 'compare' : node.op === '??' ? 'bool' : 'math');
        const a = read(node.left, env, state),
          branch = node.op === '??' ? new Set(state) : state;
        const b = read(node.right, env, branch),
          x = constants.get(node.left),
          y = constants.get(node.right);
        const type = operated(node, node.op, a, b, [node.left, node.right], x, y);
        if (calls.has(node)) return type;
        if (typeof x === 'bigint' && typeof y === 'bigint' && numeric(type) && integer(type)) {
          const exact = ['+', '-', '*'].includes(node.op)
            ? node.op === '+'
              ? x + y
              : node.op === '-'
                ? x - y
                : x * y
            : null;
          if (exact !== null && !fits(exact, type) && env.check !== false)
            reject(node, 'Estouro em expressão constante C#. Use unchecked para conversão explícita.');
          constants.set(
            node,
            calc(node.op, x, y, type, env.check !== false, (_name, message) => reject(node, message)),
          );
        } else if (x !== undefined && y !== undefined && node.op !== '??') {
          const value = constantBinary(node, a, b, type, x, y);
          if (value !== undefined) fold(node, value);
        }
        return type;
      }
      case 'assignment': {
        enable(node, 'variables');
        const type = fieldTarget(node.left, env, state, node.op !== '=');
        if (node.op === '??=') {
          if (valueType(type) && !type.endsWith('?')) reject(node, `${type} nunca é null.`);
          // Com T? à esquerda e T à direita, o resultado já é T.
          const wanted = neededType(type),
            actual = read(node.right, env, new Set(state), type),
            value = constants.get(node.right);
          if (type.endsWith('?') && assignable(actual, wanted, value)) return wanted;
          assign(node, actual, type, value);
          return type;
        }
        const actual = read(node.right, env, state, type);
        if (node.op === '=') assign(node, actual, type, constants.get(node.right));
        else {
          const right = constants.get(node.right),
            result = operated(
              node,
              node.op.slice(0, -1),
              type,
              actual,
              [node.left, node.right],
              undefined,
              right,
            ),
            [t, u] = [neededType(type), neededType(actual)];
          const narrowing = numeric(t) && numeric(neededType(result));
          if (!narrowing) assign(node, result, type);
          else if (!shifts.has(node.op.slice(0, -1)) && !calls.has(node) && !assignable(u, t, right))
            reject(node, `Não é possível converter ${actual} para ${type}.`);
        }
        const entry = links.get(node.left);
        if (entry?.kind === 'local') state.add(entry.slot);
        return type;
      }
      case 'conditional': {
        enable(node, 'if');
        const paths = condition(node.test, env, state),
          yes = paths.yes ?? new Set(state),
          no = paths.no ?? new Set(state);
        const a = read(node.yes, env, yes, expected),
          b = read(node.no, env, no, expected);
        intersect(state, paths.yes && yes, paths.no && no);
        if (a === b) return a;
        if (assignable(a, b, constants.get(node.yes))) return b;
        if (assignable(b, a, constants.get(node.no))) return a;
        if (expected && assignable(a, expected) && assignable(b, expected)) return expected;
        return reject(node, 'Ramos de expressão condicional incompatíveis.');
      }
    }
  }
  function constantBinary(
    node: Extract<Expr, { tag: 'binary' | 'assignment' }>,
    a: string,
    b: string,
    type: string,
    x: Scalar,
    y: Scalar,
  ): Scalar | undefined {
    if (type === 'string' && a === 'string' && b === 'string') return String(x ?? '') + String(y ?? '');
    const same = node.op === '==' || node.op === '!=';
    if (same && a === b && ['string', 'bool'].includes(a)) return (x === y) === (node.op === '==');
    if (!['number', 'bigint'].includes(typeof x) || !['number', 'bigint'].includes(typeof y))
      return undefined;
    if (shifts.has(node.op)) return undefined;
    const common = promote(a, b, node, x, y),
      p = coerce(x, common) as number | bigint,
      q = coerce(y, common) as number | bigint;
    return calc(node.op, p, q, common, false, (_name, message) => reject(node, message));
  }
  function condition(node: Expr, env: Env, state: State): Paths {
    const paths = test(node, env, state);
    if (get(node) !== 'bool') reject(node, 'A condição C# deve ser bool.');
    return paths;
  }
  function statement(stmt: Stmt, env: Env, state: State): boolean {
    switch (stmt.tag) {
      case 'empty':
        return true;
      case 'expr':
        effect(stmt.expr);
        read(stmt.expr, env, state);
        return true;
      case 'function': {
        const { method, slot } = stmt;
        enable(stmt, 'def');
        if (method.params.length) enable(stmt, 'params');
        const inner = innerEnv(env, normalized(method.result), isStatic(method) ? 'static' : 'lambda');
        checkBody(method, inner, new Set(state));
        state.add(slot);
        return true;
      }
      case 'local':
        enable(stmt, 'variables');
        for (const slot of stmt.slots) {
          let type = slot.type === 'var' ? '' : valid(slot, slot.type);
          register(slot, type, env, state, false, slot);
          if (slot.init) {
            const actual = read(slot.init, env, state, type || undefined);
            if (type) assign(slot, actual, type, constants.get(slot.init));
            else {
              if (
                actual === 'null' ||
                actual === 'void' ||
                actual.startsWith('@') ||
                localFunctions.has(actual)
              )
                reject(slot, 'var exige inicializador com valor.');
              type = actual;
              slots.set(slot, type);
            }
            if (slot.readonly) {
              if (!constants.has(slot.init)) reject(slot, 'const exige expressão constante.');
              constantSlots.set(slot, coerce(constants.get(slot.init), type)!);
            }
            state.add(slot);
          } else if (!type || slot.readonly) reject(slot, 'A declaração requer inicializador.');
          gate(slot, type);
        }
        return true;
      case 'block':
        return statements(stmt.body, scope(env), state);
      case 'return':
        enable(stmt, 'return');
        if (env.cleanup) reject(stmt, 'Não se pode retornar de um finally.');
        if (env.inferred) {
          if (stmt.value) env.inferred.push(read(stmt.value, env, state));
          return false;
        }
        for (const slot of env.outs)
          if (!state.has(slot))
            reject(stmt, `O parâmetro out ${slot.name} precisa de valor antes do retorno.`);
        if (stmt.value) {
          if (env.result === 'void') reject(stmt, 'Método void não pode retornar expressão.');
          assign(stmt, read(stmt.value, env, state, env.result), env.result, constants.get(stmt.value));
        } else if (env.result !== 'void') reject(stmt, 'O método exige retorno.');
        return false;
      case 'throw':
        enable(stmt, 'exceptions');
        if (stmt.value) {
          const type = read(stmt.value, env, state);
          if (type !== 'null' && !isException(type)) reject(stmt, 'throw exige exceção.');
        } else if (!env.inCatch) reject(stmt, 'throw sem valor exige catch.');
        return false;
      case 'break':
      case 'continue': {
        enable(stmt, 'flow');
        const depth = stmt.tag === 'break' ? 'breaks' : 'loops';
        if (!env[depth]) reject(stmt, `${stmt.tag} fora de um laço ou switch.`);
        if (env.cleanup && env[depth] <= env.cleanup[depth]) reject(stmt, 'Não se pode sair de um finally.');
        (stmt.tag === 'break' ? env.breakTo : env.continueTo).push(new Set(state));
        return false;
      }
      case 'checked':
        return statement(stmt.body, { ...env, check: stmt.active }, state);
      case 'if': {
        enable(stmt, 'if');
        if (stmt.no) enable(stmt, 'else');
        const paths = condition(stmt.test, env, state),
          yes = paths.yes ?? new Set(state),
          no = paths.no ?? new Set(state),
          a = statement(stmt.yes, scope(env), yes),
          b = stmt.no ? statement(stmt.no, scope(env), no) : true;
        // O C# considera os dois ramos de if alcançáveis, mesmo com condição constante, exceto no fluxo do valor.
        intersect(state, a && paths.yes ? yes : null, b && paths.no ? no : null);
        return (a && !!paths.yes) || (b && !!paths.no);
      }
      case 'for':
      case 'foreach':
      case 'while':
      case 'do': {
        enable(stmt, stmt.tag === 'for' || stmt.tag === 'foreach' ? 'for' : 'while');
        const breakTo: State[] = [],
          continueTo: State[] = [];
        const child = scope({ ...env, loops: env.loops + 1, breaks: env.breaks + 1, breakTo, continueTo }),
          path = new Set(state);
        let after: State | null = state;
        if (stmt.tag === 'for') for (const init of stmt.init) statement(init, child, path);
        if (stmt.tag === 'foreach') {
          const type = read(stmt.source, env, state),
            item = itemOf(type);
          if (!item) return reject(stmt.source, 'Tipo não iterável no perfil.');
          const declared = stmt.slot.type === 'var' ? item : valid(stmt.slot, stmt.slot.type);
          if (!castable(item, declared)) assign(stmt.slot, item, declared);
          for (const slot of state) path.add(slot);
          register(stmt.slot, declared, child, path, true, stmt.slot);
        } else if (stmt.tag === 'for' && !stmt.test) after = null;
        else if (stmt.tag !== 'do') {
          const paths = condition(stmt.test!, child, path);
          after = paths.no;
          if (paths.yes) intersect(path, paths.yes);
        }
        const proceeds = statement(stmt.body, scope(child), path);
        if (proceeds || continueTo.length) intersect(path, proceeds ? path : null, ...continueTo);
        if (stmt.tag === 'do') {
          const paths = condition(stmt.test, child, path);
          after = proceeds || continueTo.length ? paths.no : null;
        }
        if (stmt.tag === 'for')
          for (const update of stmt.updates) {
            effect(update);
            read(update, child, path);
          }
        intersect(state, after, ...breakTo);
        return !!after || breakTo.length > 0;
      }
      case 'switch': {
        enable(stmt, 'if');
        const actual = read(stmt.value, env, state),
          labels = new Set<Scalar>();
        const breakTo: State[] = [],
          child = scope({ ...env, breaks: env.breaks + 1, breakTo });
        for (const section of stmt.sections) {
          for (const label of section.labels) {
            const value = label ? constants.get(label) : null;
            let name: string | undefined;
            if (label) {
              if (label.tag === 'name' && declarations.has(label.name))
                reject(label, 'Padrão de tipo em case fica fora do perfil C#. Use is.', 'unsupported');
              assign(label, read(label, env, state), actual, constants.get(label));
              const link = links.get(label);
              if (link?.kind === 'enum') name = `enum ${link.name}`;
              else if (!constants.has(label)) reject(label, 'case exige valor constante.');
            }
            const key = name ?? (label ? (constants.get(label) ?? 'null') : value);
            if (labels.has(key!)) reject(stmt, 'Rótulo de switch duplicado.');
            labels.add(key!);
          }
          if (statements(section.body, child, new Set(state)))
            reject(stmt, 'Seção de switch precisa terminar explicitamente.');
        }
        const open = !stmt.sections.some((section) => section.labels.includes(null));
        intersect(state, open ? new Set(state) : null, ...breakTo);
        return open || breakTo.length > 0;
      }
      case 'try': {
        enable(stmt, 'exceptions');
        const paths: State[] = [];
        const normal = new Set(state);
        if (statement(stmt.body, env, normal)) paths.push(normal);
        const caught: string[] = [];
        for (const handler of stmt.handlers) {
          const wanted = valid(stmt, handler.type);
          if (!isException(wanted)) reject(stmt, 'catch exige exceção.');
          if (caught.some((type) => assignable(wanted, type)))
            reject(handler.body, `${wanted} já foi capturada por um catch anterior.`);
          if (!handler.filter) caught.push(wanted);
          const child = scope({ ...env, inCatch: true }),
            next = new Set(state);
          if (handler.slot) register(handler.slot, wanted, child, next, true, handler.slot);
          if (handler.filter) condition(handler.filter, child, next);
          if (statement(handler.body, child, next)) paths.push(next);
        }
        if (stmt.cleanup) {
          const finalized = new Set(state);
          if (
            !statement(stmt.cleanup, { ...env, cleanup: { loops: env.loops, breaks: env.breaks } }, finalized)
          )
            return false;
          for (const path of paths) for (const slot of finalized) path.add(slot);
        }
        intersect(state, ...paths);
        return paths.length > 0;
      }
    }
  }
  function statements(list: Stmt[], env: Env, state: State) {
    let open = true;
    for (const stmt of list)
      if (stmt.tag === 'function') {
        const type = `$${stmt.method.name}#${localFunctions.size}`;
        localFunctions.set(type, {
          params: stmt.method.params.map((param) => valid(param, param.type)),
          modes: stmt.method.params.map((param) => param.mode),
          result: valid(stmt.method, stmt.method.result),
        });
        register(stmt.slot, type, env, state, true, stmt.slot);
      }
    for (const stmt of list) {
      const next = statement(stmt, env, state);
      open &&= next;
    }
    return open;
  }

  function checkBody(method: Method, env: Env, state: State) {
    for (const param of method.params) {
      register(param, valid(param, param.type), env, state, param.mode !== 'out', param);
      if (param.mode === 'out') env.outs = [...env.outs, param];
    }
    if (!statement(method.body, env, state)) return;
    if (env.result !== 'void') reject(method, 'Existe caminho sem retorno.');
    for (const slot of env.outs)
      if (!state.has(slot)) reject(method, `O parâmetro out ${slot.name} precisa de valor.`);
  }

  const validatedRelations = new Set<Decl>();
  function validateRelation(decl: Decl, trail: Set<string>) {
    if (validatedRelations.has(decl)) return;
    if (trail.has(decl.name)) reject(decl, 'Herança circular.');
    if (decl.kind === 'enum') reject(decl, 'Tipo base de enum fica fora do perfil C#.', 'unsupported');
    const family = new Set(trail).add(decl.name);
    for (const [i, written] of decl.bases.entries()) {
      const name = valid(decl, written),
        parent = declarations.get(name);
      if (!parent && i === 0 && decl.kind === 'class' && isException(name)) continue;
      if (
        !parent ||
        (parent.kind !== 'interface' &&
          (decl.kind !== 'class' ||
            i !== 0 ||
            parent.kind !== 'class' ||
            parent.modifiers.some((m) => m === 'sealed' || m === 'static')))
      )
        reject(decl, `Base ${name} incompatível com ${decl.name}.`);
      validateRelation(parent, family);
    }
    validatedRelations.add(decl);
  }
  const layouts = new Map<Decl, number>();
  function validateLayout(type: Decl, active: Set<Decl>): number {
    const known = layouts.get(type);
    if (known !== undefined) return known;
    if (active.has(type)) reject(type, 'Layout circular de struct C#.');
    const next = new Set(active).add(type);
    let size = 1;
    for (const field of type.members) {
      if (isStatic(field) || field.property?.getter || field.property?.setter) continue;
      const nested = declarations.get(neededType(normalized(field.type)));
      size += nested?.kind === 'struct' ? validateLayout(nested, next) : 1;
      if (size > LIMITS.collection) reject(field, 'Layout de struct excede o limite de valores C#.');
    }
    layouts.set(type, size);
    return size;
  }
  function signature(method: Method): string {
    const params = method.params.map((param) => (param.mode ? 'ref ' : '') + normalized(param.type)),
      prefix = method.constructor && isStatic(method) ? 'static ' : '',
      arity = method.generics.length ? `\`${method.generics.length}` : '';
    return `${prefix}${method.name}${arity}(${params.join(',')})`;
  }
  const baseClass = (decl: Decl): Decl | undefined => {
    const parent = decl.bases[0] && declarations.get(normalized(decl.bases[0]));
    return parent && parent.kind === 'class' ? parent : undefined;
  };
  /** Resolve `: this(...)`, `: base(...)` e o encadeamento implícito com a base. */
  function checkChain(decl: Decl, method: Method | null, env: Env, state: State) {
    const chain = method?.chain,
      site = method ?? decl,
      parent = baseClass(decl),
      target = chain?.to === 'this' ? decl : parent,
      name = chain?.to === 'this' ? decl.name : normalized(decl.bases[0] ?? 'object');
    if (decl.kind === 'struct' && chain?.to === 'base') reject(site, 'struct não encadeia base().');
    const args = chain?.args ?? [],
      context = { ...env, method: env.method && { ...env.method, modifiers: ['static'] } },
      actual = argumentTypes(args, context, state);
    if (!target) {
      if (!args.length) return;
      if (!Object.hasOwn(exceptionBase, name)) return reject(site, 'A base não recebe argumentos.');
      const overloads = [['string'], ['string', 'Exception']].map((params): Call => ({
        kind: 'native',
        owner: name,
        name: 'new',
        params,
        result: name,
      }));
      const found = choose(site, name, overloads, args, actual);
      settle(found, args, actual, context, state);
      chains.set(method!, found);
      return;
    }
    const constructors = target.methods.filter((m) => m.constructor && !isStatic(m));
    if (!constructors.length && !args.length) return;
    const overloads = constructors
      .filter((m) => accessible(m.modifiers, target, env))
      .map((m) => ({ ...signatureOf({ owner: target, method: m }), result: target.name }));
    const found = choose(site, target.name, overloads, args, actual);
    if (found.kind === 'user' && found.method === method) reject(site, 'Construtor chama a si mesmo.');
    settle(found, args, actual, context, state);
    if (method) chains.set(method, found);
  }
  /** Confere override, interface e abstract de uma propriedade. */
  function checkProperty(decl: Decl, field: Field) {
    const { property } = field;
    const word = ['virtual', 'override', 'abstract'].find((mod) => field.modifiers.includes(mod));
    if (!property) {
      if (word) reject(field, 'Campo não é virtual.');
      return;
    }
    if (word && isStatic(field)) reject(field, 'Despacho virtual exige membro de instância.');
    if (word === 'abstract' && (!decl.modifiers.includes('abstract') || property.getter || property.setter))
      reject(field, 'Propriedade abstrata exige classe abstrata e não tem corpo.');
    if (decl.kind === 'interface' && (property.getter || property.setter))
      reject(field, 'Corpo em interface fica fora do perfil C#.', 'unsupported');
    if (!property.get && !property.setter && decl.kind !== 'interface')
      reject(field, 'Propriedade automática precisa de get.');
    if (word !== 'override') return;
    const parent = baseClass(decl),
      found = parent && fields(parent.name, field.name);
    if (
      !found?.field.property ||
      !found.field.modifiers.some((mod) => ['virtual', 'override', 'abstract'].includes(mod)) ||
      found.field.modifiers.includes('sealed') ||
      normalized(found.field.type) !== normalized(field.type) ||
      visibility(found.field.modifiers) !== visibility(field.modifiers) ||
      (property.get && !found.field.property.get) ||
      (property.set && !found.field.property.set)
    )
      reject(field, 'Nenhuma propriedade virtual herdada compatível para override.');
  }
  function checkMethod(decl: Decl, method: Method) {
    if (method !== entry) enable(method, 'def');
    if (method.name.startsWith('operator ') && method.name.length) {
      const count = method.params.length,
        op = method.name.slice(9),
        unary = ['!', '~'].includes(op);
      if (unary ? count !== 1 : count !== 2 && !(count === 1 && ['+', '-'].includes(op)))
        reject(method, `${method.name} recebeu ${count} parâmetros.`);
      if (!method.params.some((param) => neededType(normalized(param.type)) === decl.name))
        reject(method, 'Um parâmetro do operador precisa ser do próprio tipo.');
      const pair = { '==': '!=', '!=': '==', '<': '>', '>': '<', '<=': '>=', '>=': '<=' }[op];
      if (pair && !decl.methods.some((other) => other.name === 'operator ' + pair))
        reject(method, `Declare também operator ${pair}.`);
    }
    const env = base(decl, method),
      state: State = new Set();
    env.result = valid(method, method.result);
    if (method.params.length && method !== entry && !method.name.startsWith('$')) enable(method, 'params');
    if (method.constructor && !isStatic(method)) {
      const chained = base(decl, method),
        ready: State = new Set();
      for (const param of method.params)
        register(param, valid(param, param.type), chained, ready, param.mode !== 'out', param);
      checkChain(decl, method, chained, ready);
    }
    if (method.body.tag === 'empty') for (const param of method.params) valid(param, param.type);
    else checkBody(method, env, state);
  }
  function checkDecl(decl: Decl) {
    if (decl.kind === 'opaque') return;
    if (decl !== entryOwner || decl.methods.some((method) => method !== entry)) enable(decl, 'def');
    if (decl.kind === 'delegate') {
      signatureOf({ owner: decl, method: decl.methods[0]! });
      return;
    }
    if (decl.bases.length) {
      enable(decl, 'dict');
      validateRelation(decl, new Set());
    }
    if (decl.kind === 'struct') validateLayout(decl, new Set());
    const names = new Set<string>();
    for (const field of decl.members) {
      if (names.has(field.name)) reject(field, 'Campo duplicado.');
      names.add(field.name);
      if (decl.kind === 'enum') continue;
      if (decl.kind === 'interface' && !field.property) reject(field, 'Interface não declara campos.');
      if (decl.modifiers.includes('static') && !isStatic(field))
        reject(field, 'Classe static só tem membros static.');
      const type = valid(field, field.type);
      gate(field, type);
      checkProperty(decl, field);
      if (field.init) {
        assign(field, read(field.init, base(decl, null), new Set(), type), type, constants.get(field.init));
        if (field.modifiers.includes('const') && !constants.has(field.init))
          reject(field, 'const exige expressão constante.');
      } else if (field.modifiers.includes('const')) reject(field, 'const exige valor.');
    }
    const signatures = new Set<string>();
    if (decl.kind === 'class' && !decl.methods.some((m) => m.constructor && !isStatic(m)))
      checkChain(decl, null, base(decl, null), new Set());
    for (const method of decl.methods) {
      const key = signature(method);
      if (signatures.has(key)) reject(method, 'Método C# duplicado.');
      signatures.add(key);
      if (method.name.startsWith('$')) {
        checkMethod(decl, method);
        continue;
      }
      if (decl.kind === 'interface' && method.body.tag !== 'empty')
        reject(method, 'Corpo em interface fica fora do perfil C#.', 'unsupported');
      if (decl.modifiers.includes('static') && !isStatic(method))
        reject(method, 'Classe static só tem membros static.');
      if (method.constructor && isStatic(method) && method.params.length)
        reject(method, 'Construtor static não recebe parâmetros.');
      const bodyless = decl.kind === 'interface' || method.modifiers.includes('abstract');
      if (
        bodyless !== (method.body.tag === 'empty') ||
        (method.modifiers.includes('abstract') && !decl.modifiers.includes('abstract'))
      )
        reject(method, 'Corpo e modificadores de método incompatíveis.');
      if (method.modifiers.some((m) => ['virtual', 'override', 'abstract'].includes(m)) && isStatic(method))
        reject(method, 'Despacho virtual exige método de instância.');
      if (
        method.generics.length &&
        (decl.kind === 'interface' ||
          method.modifiers.some((m) => m === 'virtual' || m === 'override' || m === 'abstract'))
      )
        reject(method, 'Método genérico virtual fica fora do perfil C#.', 'unsupported');
      if (method.modifiers.includes('override') && ['Equals', 'GetHashCode'].includes(method.name))
        reject(
          method,
          `override de ${method.name} fica fora do perfil C#. Use IEquatable ou um método próprio.`,
          'unsupported',
        );
      const textual =
        key === 'ToString()' &&
        normalized(method.result) === 'string' &&
        visibility(method.modifiers) === 'public';
      const inheritsText = !baseClass(decl) || !methods(baseClass(decl)!.name, 'ToString').length;
      if (method.modifiers.includes('override') && !(textual && inheritsText)) {
        const direct = decl.bases[0],
          parent = direct ? declarations.get(normalized(direct)) : undefined;
        const base =
          parent?.kind === 'class'
            ? methods(parent.name, method.name).find((entry) => signature(entry.method) === key)
            : undefined;
        if (
          !base ||
          !base.method.modifiers.some((m) => ['virtual', 'override', 'abstract'].includes(m)) ||
          base.method.modifiers.includes('sealed') ||
          normalized(base.method.result) !== normalized(method.result) ||
          visibility(base.method.modifiers) !== visibility(method.modifiers)
        )
          reject(method, 'Nenhum método virtual herdado compatível para override.');
      }
      if (method.generics.length)
        specialize(method, decl, method, opaque(method, method.generics, `${decl.name}.${method.name}`));
      else checkMethod(decl, method);
    }
    if (decl.kind !== 'interface' && !decl.modifiers.includes('abstract')) {
      const queue = decl.bases.map(normalized),
        visited = new Set<string>();
      for (const type of queue) {
        if (visited.has(type)) continue;
        visited.add(type);
        const parent = declarations.get(type);
        if (!parent) continue;
        queue.push(...parent.bases.map(normalized));
        for (const required of parent.members.filter(
          (field) => field.property && (parent.kind === 'interface' || field.modifiers.includes('abstract')),
        )) {
          const found = fields(decl.name, required.name)?.field,
            made = found?.property;
          if (
            !made ||
            found === required ||
            found.modifiers.includes('abstract') ||
            isStatic(found) ||
            normalized(found.type) !== normalized(required.type) ||
            (required.property!.get && !made.get) ||
            (required.property!.set && !made.set) ||
            (parent.kind === 'interface' && visibility(found.modifiers) !== 'public')
          )
            reject(decl, `Implemente a propriedade ${required.name}.`);
        }
        for (const required of parent.methods.filter((m) => m.body.tag === 'empty')) {
          const concrete = methods(decl.name, required.name).find(
            ({ method }) => signature(method) === signature(required) && method.body.tag !== 'empty',
          );
          if (
            !concrete ||
            normalized(concrete.method.result) !== normalized(required.result) ||
            (parent.kind === 'interface' &&
              (!concrete.method.modifiers.includes('public') || isStatic(concrete.method)))
          )
            reject(decl, `Implemente ${signature(required)}.`);
        }
      }
    }
  }
  for (const decl of unit.declarations) {
    if (decl.kind !== 'enum') continue;
    const values = new Map<string, bigint>();
    let next = 0n;
    for (const field of decl.members) {
      if (field.init) {
        const prior = new Map(
          [...values].map(([name, value]) => [name, { name, type: 'int', readonly: true, value }]),
        );
        const env = base(null, null);
        for (const slot of prior.values()) {
          register(slot, 'int', env, new Set(), true, field);
          constantSlots.set(slot, slot.value);
        }
        const type = read(field.init, env, new Set(prior.values())),
          value = constants.get(field.init);
        if (typeof value !== 'bigint' || !implicitNumber(type, 'int', value))
          return reject(field, 'O valor do enum precisa ser uma constante int.');
        next = value;
      }
      values.set(field.name, next++);
    }
    enumValues.set(decl.name, values);
  }
  for (const decl of unit.declarations) {
    if (!decl.generics.length) checkDecl(decl);
    else {
      enable(decl, 'def');
      instanceOf(decl, decl.name, opaque(decl, decl.generics, decl.name));
    }
  }
  statements(unit.top, base(null, null), new Set());
  while (pendingDecls.length || pendingMethods.length) {
    const decl = pendingDecls.shift();
    if (decl) checkDecl(decl);
    const next = decl ? undefined : pendingMethods.shift();
    if (next) checkMethod(next.owner, next.method);
  }
  for (const node of folded) constants.delete(node);
  return {
    unit,
    entry,
    entryOwner,
    declarations,
    types,
    slots,
    links,
    calls,
    chains,
    detached,
    shapes,
    enumValues,
    delegateOf,
    constants,
    bindings,
    enums,
    syntax: [...seenSyntax],
    functions: [...usedOperations],
    canAssign: assignable,
    methods,
  };
}
