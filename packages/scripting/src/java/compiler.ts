import type { JavaHostSignature, ValidationContext } from '../runtime';
import type { LibrarySignature } from './library';
import {
  convertNumber,
  floatingLiteral,
  integerLiteral,
  integral,
  javaNumberText,
  numeric,
  numericOperation,
  primitive,
  promoted,
  quotedLiteral,
  unaryType,
} from './numbers';
import { libraryConstant, libraryConstructors, libraryMethods } from './library';
import {
  allowedImport,
  asSuper,
  assignable,
  boxes,
  canonicalType,
  castable,
  collectionFamily,
  elementOf,
  genericCounts,
  javaUtil,
  libraryParents,
  librarySupertypes,
  numericConstantFits,
  rawType,
  referenceAssignable,
  substitute,
  typeArguments,
  unboxed,
  utilityTypes,
} from './typesystem';
import {
  JAVA_LIMITS,
  reject,
  type Block,
  type Expression,
  type JavaClass,
  type JavaField,
  type JavaMethod,
  type JavaType,
  type JavaUnit,
  type Site,
  type Statement,
  type TypeParameter,
  type Variable,
} from './syntax';
import type { JavaScalar } from './values';

export interface FieldRef {
  owner: JavaClass;
  field: JavaField;
  type: JavaType;
}
export interface MethodRef extends JavaHostSignature {
  owner: JavaClass;
  method: JavaMethod;
}
export type CallRef =
  | (JavaHostSignature & { kind: 'host'; name: string })
  | (JavaHostSignature & { kind: 'native'; name: string; owner: JavaType; static: boolean })
  | ({ kind: 'method'; direct: boolean } & MethodRef);
export type Lookup =
  | { kind: 'local'; variable: Variable }
  | ({ kind: 'field' } & FieldRef)
  | { kind: 'enum'; type: JavaType; name: string }
  | { kind: 'constant'; type: JavaType; value: JavaScalar }
  | { kind: 'class' | 'this' | 'super'; type: JavaType }
  | { kind: 'length' | 'console' };

export interface JavaModel {
  readonly unit: JavaUnit;
  readonly classes: ReadonlyMap<string, JavaClass>;
  readonly entry: MethodRef;
  readonly types: ReadonlyMap<Expression, JavaType>;
  readonly locals: ReadonlyMap<Variable, JavaType>;
  readonly values: ReadonlyMap<Expression, Lookup>;
  readonly calls: ReadonlyMap<Expression, CallRef>;
  readonly constants: ReadonlyMap<Expression, JavaScalar>;
  readonly lambdas: ReadonlyMap<Expression, MethodRef>;
  /** Despacho virtual: classe concreta → declaração chamada → implementação. */
  readonly dispatch: ReadonlyMap<string, ReadonlyMap<JavaMethod, MethodRef>>;
  readonly enums: ReadonlyMap<string, readonly string[]>;
  readonly requirements: { syntax: string[]; functions: string[] };
  parents(type: JavaType): readonly JavaType[];
  methods(type: JavaType, name: string): MethodRef[];
}

type Scope = Map<string, Variable>;
interface State {
  assigned: Set<Variable>;
  possible: Set<Variable>;
}
interface Env {
  owner: JavaClass;
  method: JavaMethod | null;
  static: boolean;
  scopes: Scope[];
  result: JavaType;
  loops: number;
  lambda: number;
  /** Estados nas saídas antecipadas do laço ou switch mais interno (null fora deles). */
  breakOut: State[] | null;
  continueOut: State[] | null;
}
type Flow = 'normal' | 'return' | 'throw' | 'break' | 'continue' | 'abrupt';
const fresh = (): State => ({ assigned: new Set(), possible: new Set() });
const copy = (state: State): State => ({
  assigned: new Set(state.assigned),
  possible: new Set(state.possible),
});
function merge(into: State, states: readonly State[]) {
  if (!states.length) return;
  into.assigned = new Set(
    [...states[0]!.assigned].filter((value) => states.every((s) => s.assigned.has(value))),
  );
  into.possible = new Set(states.flatMap((state) => [...state.possible]));
}
const nested = (env: Env): Env => ({ ...env, scopes: [...env.scopes, new Map()] });
const isStatic = (member: JavaMethod | JavaField) => member.modifiers.includes('static');
const equalParams = (a: JavaHostSignature, b: JavaHostSignature) =>
  !a.varargs === !b.varargs &&
  a.params.length === b.params.length &&
  a.params.every((type, i) => type === b.params[i]);
const directions = ['North', 'East', 'South', 'West'];
const comparisons = new Set(['==', '!=', '<', '<=', '>', '>=']);
const shifts = new Set(['<<', '>>', '>>>']);
const bitwise = new Set(['&', '|', '^']);
const arithmetic = new Set(['+', '-', '*', '/', '%']);
const fallbackApi: Readonly<Record<string, readonly JavaHostSignature[]>> = {
  attack: [{ params: [], result: 'void' }],
  collect: [{ params: [], result: 'void' }],
  wait: [{ params: ['int'], result: 'void' }],
  print: [{ params: ['Object'], result: 'void' }],
};

export function compileJava(unit: JavaUnit, context: ValidationContext): JavaModel {
  const root = unit.classes[0] ?? { line: 1, column: 1 };
  const classes = new Map<string, JavaClass>();
  const types = new Map<Expression, JavaType>();
  const locals = new Map<Variable, JavaType>();
  const values = new Map<Expression, Lookup>();
  const constants = new Map<Expression, JavaScalar>();
  const calls = new Map<Expression, CallRef>();
  const allMembers = new Map<JavaClass, { fields: Map<string, FieldRef>; methods: MethodRef[] }>();
  const lambdas = new Map<Expression, MethodRef>();
  const bindings = new Map<Variable, { loops: number; lambda: number }>();
  const reassigned = new Set<Variable>(),
    captured = new Map<Variable, Site>();
  /** Parâmetros de tipo visíveis no membro em análise, com seus limites. */
  let typeVars = new Map<string, JavaType>();
  const syntax = new Set<string>(),
    functions = new Set<string>();
  const abilities = new Set(context.unlockedSyntax),
    unlocked = new Set(context.unlockedFunctions);
  const knownFunctions = new Set([...context.knownFunctions, 'print']);
  const game = { ...fallbackApi, ...context.javaSignatures };
  const enums = new Map<string, readonly string[]>([['Direction', directions]]);
  for (const [name, entries] of Object.entries(context.namespaces))
    enums.set(name === 'Object' ? 'DungeonObject' : name, entries);
  const imports = new Set(unit.imports.filter((entry) => entry.static).map((entry) => entry.name));
  const typeImports = new Set(unit.imports.filter((entry) => !entry.static).map((entry) => entry.name));

  const selfType = (cls: JavaClass) =>
    cls.typeParams.length ? `${cls.name}<${cls.typeParams.map((param) => param.name).join(',')}>` : cls.name;
  const genericCount = (name: string) =>
    genericCounts[name] ?? (classes.get(name)?.typeParams.length || undefined);
  function useTypeVars(cls: JavaClass, member?: JavaMethod | JavaField) {
    const scope = [
      ...(member && isStatic(member) ? [] : cls.typeParams),
      ...(member?.kind === 'method' ? member.typeParams : []),
    ];
    typeVars = new Map(scope.map(({ name, bound }) => [name, canonicalType(bound)]));
    for (const { name, bound } of scope) {
      if (classes.has(name) || Object.hasOwn(libraryParents, name) || enums.has(name))
        reject(member ?? cls, `O parâmetro de tipo ${name} esconde um tipo existente.`, 'unsupported');
      validType(member ?? cls, bound);
    }
  }
  /** Nomes de java.util só existem depois do import, como no javac. */
  function requireImport(site: Site, written: string) {
    for (const [name] of written.matchAll(/(?<![\w$.])[A-Z]\w*/g))
      if (
        javaUtil.has(name) &&
        !classes.has(name) &&
        !typeImports.has('java.util.*') &&
        !typeImports.has(`java.util.${name}`)
      )
        reject(site, `Importe java.util.${name} para usar ${name}.`);
  }

  /** Nós do cabeçalho `for (int i = a; i < b; i++)`: fazem parte do laço, como o range() do Python. */
  const counting = new Set<Site>();
  function requireFeature(feature: string, site: Site) {
    if (counting.has(site)) return;
    syntax.add(feature);
    if (!abilities.has(feature))
      reject(site, `O conhecimento Java para ${feature} está bloqueado.`, 'locked');
  }
  /** Arrays têm tamanho fixo: chegam com as sequências fixas ou com as listas, o que vier primeiro. */
  const arrayFeature = abilities.has('tuple') && !abilities.has('list') ? 'tuple' : 'list';
  function permitted(site: Site, name: string) {
    functions.add(name);
    if (!unlocked.has(name)) reject(site, `A função ${name}() está bloqueada.`, 'locked');
  }

  for (const entry of unit.imports) {
    const namespaces = { ...context.namespaces, Direction: directions };
    if (!allowedImport(entry.name, entry.static, namespaces, [...knownFunctions]))
      reject(entry.site, `Importação fora do perfil Java: ${entry.name}.`, 'unsupported');
  }
  for (const cls of unit.classes) {
    if (
      classes.has(cls.name) ||
      Object.hasOwn(libraryParents, cls.name) ||
      utilityTypes.has(cls.name) ||
      enums.has(cls.name)
    )
      reject(cls, `Tipo duplicado ou nome reservado: ${cls.name}.`);
    if (cls.name !== 'Main') requireFeature('def', cls);
    if (cls.name !== 'Main' && cls.modifiers.includes('public'))
      reject(cls, 'A classe pública do arquivo deve ser Main.');
    classes.set(cls.name, cls);
  }

  function parents(type: JavaType): readonly JavaType[] {
    const name = rawType(type),
      bound = typeVars.get(name);
    if (bound) return [bound];
    const cls = classes.get(name);
    if (!cls) return enums.has(name) ? ['Enum'] : librarySupertypes(type);
    return [cls.parent ?? 'Object', ...cls.interfaces].map((parent) =>
      substitute(canonicalType(parent), applied(cls, type)),
    );
  }

  function applied(cls: JavaClass, type: JavaType) {
    const args = typeArguments(type);
    return new Map(cls.typeParams.flatMap((param, i) => (args[i] ? [[param.name, args[i]] as const] : [])));
  }

  function validType(site: Site, written: JavaType, opts: { void?: boolean; raw?: boolean } = {}): JavaType {
    requireImport(site, written);
    return knownType(site, canonicalType(written), opts);
  }

  function knownType(site: Site, type: JavaType, opts: { void?: boolean; raw?: boolean } = {}): JavaType {
    const element = elementOf(type);
    if (element) {
      knownType(site, element);
      return type;
    }
    if (type === 'void' && opts.void) return type;
    if (type === 'boolean' || numeric(type)) return type;
    const name = rawType(type);
    if (typeVars.has(type)) return type;
    if (!(
      classes.has(name) ||
      Object.hasOwn(libraryParents, name) ||
      enums.has(name) ||
      utilityTypes.has(name)
    ))
      reject(site, `Tipo Java desconhecido ou fora do perfil: ${type}.`, 'unknown-name');
    const args = typeArguments(type);
    if (args.length !== (genericCount(name) ?? 0) && !(opts.raw && !args.length))
      reject(site, `Informe os tipos genéricos de ${name}.`, args.length ? 'syntax' : 'unsupported');
    for (const arg of args) {
      if (primitive(arg)) reject(site, `O tipo genérico ${arg} precisa de um wrapper.`);
      knownType(site, arg);
    }
    const cls = args.length ? classes.get(name) : undefined;
    if (cls) {
      const bound = applied(cls, type);
      for (const [i, param] of cls.typeParams.entries())
        if (!referenceAssignable(args[i]!, substitute(canonicalType(param.bound), bound), parents))
          reject(site, `${args[i]} está fora do limite ${param.bound} de ${name}.`);
    }
    return type;
  }

  function gateType(site: Site, type: JavaType) {
    if (elementOf(type)) requireFeature(arrayFeature, site);
    const family = collectionFamily(type);
    if (family) requireFeature(family === 'map' ? 'dict' : family === 'set' ? 'set' : 'list', site);
  }

  const unchecked = (type: JavaType) =>
    ['RuntimeException', 'Error'].some((root) => referenceAssignable(type, root, parents));
  const throwableParent = (type: JavaType) =>
    asSuper(type, 'RuntimeException', librarySupertypes) !== undefined;

  for (const cls of unit.classes) {
    useTypeVars(cls);
    if (cls.parent) {
      requireFeature('dict', cls);
      const parent = validType(cls, cls.parent);
      const declared = classes.get(rawType(parent));
      if (
        (parent !== 'Object' && !declared && !throwableParent(parent)) ||
        declared?.interface ||
        declared?.modifiers.includes('final')
      )
        reject(cls, `A classe ${parent} não pode ser estendida neste perfil.`);
    }
    for (const iface of cls.interfaces) {
      requireFeature('dict', cls);
      const type = validType(cls, iface);
      if (!classes.get(rawType(type))?.interface && !['Comparable', 'Comparator'].includes(rawType(type)))
        reject(cls, `${type} não é uma interface de jogador neste perfil.`);
    }
    const active = new Set<string>(),
      complete = new Set<string>();
    const visit = (name: string) => {
      if (active.has(name)) reject(cls, 'Herança circular.');
      if (complete.has(name)) return;
      active.add(name);
      for (const parent of parents(name)) if (classes.has(rawType(parent))) visit(rawType(parent));
      active.delete(name);
      complete.add(name);
    };
    visit(cls.name);
  }
  // Os membros vêm depois: limites e sobrescritas dependem de a hierarquia inteira ser acíclica.
  for (const cls of unit.classes) {
    const fields = new Map<string, FieldRef>(),
      methods: MethodRef[] = [];
    for (const member of cls.members) {
      useTypeVars(cls, member);
      if (member.kind === 'field') {
        requireFeature('variables', member);
        if (fields.has(member.name)) reject(member, `Campo duplicado: ${member.name}.`);
        const type = validType(member, member.type);
        gateType(member, type);
        if (member.final && !member.init && isStatic(member))
          reject(member, 'Campo static final requer inicializador neste perfil.', 'unsupported');
        if (cls.interface) reject(member, 'Campos de interface ficam fora deste perfil.', 'unsupported');
        fields.set(member.name, { owner: cls, field: member, type });
      } else {
        const main = cls.name === 'Main' && member.name === 'main' && !member.constructorMethod;
        if (!main) {
          requireFeature('def', member);
          if (member.params.length) requireFeature('params', member);
        }
        const result = member.constructorMethod
          ? selfType(cls)
          : validType(member, member.type, { void: true });
        const params = member.params.map((parameter) => validType(parameter, parameter.type));
        if (!main) for (const type of [result, ...params]) gateType(member, type);
        if (member.constructorMethod && (cls.interface || member.name !== cls.name || isStatic(member)))
          reject(member, 'Declaração de construtor inválida.');
        if (!member.body && !cls.interface && !member.modifiers.includes('abstract'))
          reject(member, 'Método concreto exige corpo.');
        if (member.body && member.modifiers.includes('abstract'))
          reject(member, 'Método abstrato não possui corpo.');
        if (cls.interface && member.body && !isStatic(member))
          reject(member, 'Métodos default de interface ficam fora deste perfil.', 'unsupported');
        // Na assinatura, o último parâmetro variádico é o tipo de cada argumento.
        const varargs = member.params.at(-1)?.varargs;
        if (varargs) params.push(elementOf(params.pop()!)!);
        const ref: MethodRef = { owner: cls, method: member, result, params, ...(varargs && { varargs }) };
        if (methods.some((method) => method.method.name === member.name && equalParams(method, ref)))
          reject(member, `Assinatura duplicada em ${member.name}.`);
        methods.push(ref);
      }
    }
    allMembers.set(cls, { fields, methods });
  }

  /** Classes do jogador na hierarquia de `type`, da mais específica para a mais geral. */
  function inherited(type: JavaType) {
    const queue = [type],
      visited = new Set<string>(),
      result: { cls: JavaClass; bound: Map<string, JavaType> }[] = [];
    for (const next of queue) {
      const name = rawType(next);
      if (visited.has(name)) continue;
      visited.add(name);
      const cls = classes.get(name);
      if (!cls && !typeVars.has(name)) continue;
      if (cls) result.push({ cls, bound: applied(cls, next) });
      queue.push(...parents(next));
    }
    return result;
  }

  const applyTo = (ref: MethodRef, bound: ReadonlyMap<string, JavaType>): MethodRef =>
    bound.size
      ? {
          ...ref,
          params: ref.params.map((param) => substitute(param, bound)),
          result: substitute(ref.result, bound),
        }
      : ref;

  function methods(type: JavaType, name: string): MethodRef[] {
    const result: MethodRef[] = [];
    for (const { cls, bound } of inherited(type))
      for (const declared of allMembers.get(cls)!.methods) {
        if (declared.method.name !== name || declared.method.constructorMethod) continue;
        if (cls.name !== rawType(type) && declared.method.modifiers.includes('private')) continue;
        const method = applyTo(declared, bound);
        const prior = result.findIndex((other) => equalParams(other, method));
        if (prior < 0) result.push(method);
        else if (!result[prior]!.method.body && method.method.body) result[prior] = method;
      }
    return result;
  }

  function accessible(owner: JavaClass, member: JavaMethod | JavaField, env: Env) {
    return !member.modifiers.includes('private') || owner === env.owner;
  }

  function findField(type: JavaType, name: string): FieldRef | undefined {
    for (const { cls, bound } of inherited(type)) {
      const value = allMembers.get(cls)!.fields.get(name);
      if (value) return { ...value, type: substitute(value.type, bound) };
    }
    return;
  }

  function constructors(type: JavaType): MethodRef[] {
    const cls = classes.get(rawType(type));
    if (!cls) return [];
    const result = allMembers.get(cls)!.methods.filter((entry) => entry.method.constructorMethod);
    if (result.length) return result.map((entry) => applyTo(entry, applied(cls, type)));
    const method: JavaMethod = {
      ...cls,
      kind: 'method',
      name: cls.name,
      type: cls.name,
      typeParams: [],
      constructorMethod: true,
      params: [],
      body: { ...cls, kind: 'block', body: [] },
    };
    return [{ owner: cls, method, params: [], result: type }];
  }

  const mainClass = classes.get('Main');
  const entry =
    mainClass &&
    allMembers
      .get(mainClass)
      ?.methods.find(
        ({ params, method, result }) =>
          method.name === 'main' &&
          isStatic(method) &&
          method.modifiers.includes('public') &&
          result === 'void' &&
          params.length === 1 &&
          params[0] === 'String[]' &&
          method.body,
      );
  if (!entry) return reject(root, 'Defina public static void main(String[] args) na classe Main.');

  const dispatch = new Map<string, Map<JavaMethod, MethodRef>>();
  for (const cls of classes.values()) {
    useTypeVars(cls);
    const members = allMembers.get(cls)!,
      self = selfType(cls);
    for (const own of members.methods) {
      if (own.method.constructorMethod) continue;
      for (const parent of parents(self))
        for (const base of methods(parent, own.method.name)) {
          if (base.method.modifiers.includes('private') || !equalParams(base, own)) continue;
          if (base.method.modifiers.includes('final') || isStatic(base.method) !== isStatic(own.method))
            reject(own.method, 'Sobrescrita não permitida para este método.');
          if (!(own.result === base.result || referenceAssignable(own.result, base.result, parents)))
            reject(own.method, 'Tipo de retorno incompatível com o método herdado.');
          if (
            (base.method.modifiers.includes('public') || base.owner.interface) &&
            !own.method.modifiers.includes('public')
          )
            reject(own.method, 'A implementação precisa manter visibilidade public.');
        }
    }
    if (!cls.interface && !cls.modifiers.includes('abstract')) {
      const table = new Map<JavaMethod, MethodRef>();
      for (const { cls: owner, bound } of inherited(self))
        for (const declared of allMembers.get(owner)!.methods) {
          const { method } = declared;
          if (isStatic(method) || method.constructorMethod || method.modifiers.includes('private')) continue;
          const wanted = applyTo(declared, bound);
          const implementation = methods(self, method.name).find((entry) => equalParams(entry, wanted));
          if (!implementation?.method.body) return reject(cls, `Implemente o método ${method.name}().`);
          table.set(method, implementation);
        }
      dispatch.set(cls.name, table);
      for (const iface of cls.interfaces.map(canonicalType)) {
        const kind = rawType(iface),
          arg = typeArguments(iface)[0];
        if (kind !== 'Comparable' && kind !== 'Comparator') continue;
        const name = kind === 'Comparable' ? 'compareTo' : 'compare';
        const signature = { params: kind === 'Comparable' ? [arg!] : [arg!, arg!], result: 'int' };
        if (
          !methods(self, name).some(
            (method) =>
              equalParams(method, signature) &&
              method.result === 'int' &&
              method.method.modifiers.includes('public') &&
              !isStatic(method.method),
          )
        )
          reject(cls, `Implemente public int ${name}(${signature.params.join(', ')}).`);
      }
    }
  }

  function register(variable: Variable, env: Env, type: JavaType, state: State, assigned: boolean) {
    if (env.scopes.some((scope) => scope.has(variable.name)))
      reject(variable, `Variável local duplicada: ${variable.name}.`);
    env.scopes.at(-1)!.set(variable.name, variable);
    locals.set(variable, type);
    bindings.set(variable, { loops: env.loops, lambda: env.lambda });
    if (assigned) {
      state.assigned.add(variable);
      state.possible.add(variable);
    }
  }

  function checkAssignment(site: Site, from: JavaType, to: JavaType, scalar?: JavaScalar) {
    if (!assignable(from, to, parents) && !numericConstantFits(scalar, from, unboxed(to)))
      reject(site, `Não é possível atribuir ${from} a ${to}.`);
  }

  /** Campo final sem inicializador: o construtor da própria classe precisa atribuí-lo uma única vez. */
  const blankFinal = (field: FieldRef, env: Env) =>
    field.field.final &&
    !field.field.init &&
    !!env.method?.constructorMethod &&
    field.owner === env.owner &&
    env.lambda === 0;

  function targetField(node: Expression, field: FieldRef, env: Env, receiver?: 'class' | 'value') {
    if (!accessible(field.owner, field.field, env)) reject(node, `Campo ${field.field.name} é private.`);
    if (!isStatic(field.field) && (receiver === 'class' || (!receiver && env.static)))
      reject(node, 'Um campo de instância precisa de um objeto.');
    values.set(node, { kind: 'field', ...field });
    constantVariable(node, field.field, field.type);
    return field.type;
  }

  /** Variável constante (JLS 4.12.4): final, primitiva ou String, com inicializador constante. */
  function constantVariable(node: Expression, variable: Variable, type: JavaType) {
    if (!variable.final || !variable.init || !(primitive(type) || type === 'String')) return;
    const value = constants.get(variable.init);
    if (value === undefined || value === null) return;
    constants.set(
      node,
      typeof value === 'number' || typeof value === 'bigint'
        ? convertNumber(value, types.get(variable.init)!, type)
        : value,
    );
  }

  function localName(
    node: Extract<Expression, { kind: 'name' }>,
    env: Env,
    state: State,
    wantValue: boolean,
  ): JavaType {
    for (let i = env.scopes.length - 1; i >= 0; i--) {
      const variable = env.scopes[i]!.get(node.name);
      if (!variable) continue;
      if (wantValue && !state.assigned.has(variable))
        reject(node, `A variável ${node.name} pode estar sem inicialização.`);
      if (bindings.get(variable)!.lambda < env.lambda) {
        captured.set(variable, node);
        if (!wantValue) reassigned.add(variable);
      }
      values.set(node, { kind: 'local', variable });
      if (wantValue) constantVariable(node, variable, locals.get(variable)!);
      return locals.get(variable)!;
    }
    const field = findField(selfType(env.owner), node.name);
    if (field) {
      if (wantValue && blankFinal(field, env) && !state.assigned.has(field.field))
        reject(node, `O campo final ${node.name} pode estar sem inicialização.`);
      return targetField(node, field, env);
    }
    if (node.name === 'this' || node.name === 'super') {
      if (env.static) reject(node, `${node.name} não está disponível em método static.`);
      const self = selfType(env.owner),
        type = node.name === 'this' ? self : (parents(self)[0] ?? 'Object');
      values.set(node, { kind: node.name, type });
      return type;
    }
    const requested = canonicalType(node.name);
    requireImport(node, node.name);
    if (
      classes.has(requested) ||
      Object.hasOwn(libraryParents, requested) ||
      utilityTypes.has(requested) ||
      enums.has(requested)
    ) {
      values.set(node, { kind: 'class', type: requested });
      return '@' + requested;
    }
    for (const [name, entries] of enums) {
      if (
        entries.includes(node.name) &&
        (imports.has(`dungeon.${name}.*`) || imports.has(`dungeon.${name}.${node.name}`))
      ) {
        values.set(node, { kind: 'enum', type: name, name: node.name });
        return name;
      }
    }
    if (directions.includes(node.name) && imports.has('dungeon.Game.*')) {
      values.set(node, { kind: 'enum', type: 'Direction', name: node.name });
      return 'Direction';
    }
    return reject(node, `Nome Java desconhecido: ${node.name}.`, 'unknown-name');
  }

  function valueType(type: JavaType, site: Site) {
    if (type === 'void' || type.startsWith('@'))
      reject(site, 'É necessária uma expressão que produza um valor.');
    return type;
  }

  type Generic = JavaHostSignature & {
    typeParams?: readonly TypeParameter[];
    method?: JavaMethod;
    spread?: boolean;
  };
  /** Argumentos cujo tipo depende do parâmetro: lambdas e `new X<>()`. */
  const isPoly = (node: Expression) =>
    node.kind === 'lambda' || (node.kind === 'new' && node.type.endsWith('<>'));
  const unknown = '?';

  /** Interface funcional: um único método abstrato. */
  function functional(type: JavaType): (JavaHostSignature & { name: string }) | undefined {
    const name = rawType(type);
    if (name === 'Comparator') {
      const element = typeArguments(type)[0] ?? 'Object';
      return { name: 'compare', params: [element, element], result: 'int' };
    }
    if (!classes.get(name)?.interface) return undefined;
    const open = inherited(type).flatMap(({ cls, bound }) =>
      allMembers
        .get(cls)!
        .methods.filter(({ method }) => !method.body && !isStatic(method))
        .map((ref) => applyTo(ref, bound)),
    );
    const unique = open.filter(
      (ref, i) =>
        open.findIndex((other) => other.method.name === ref.method.name && equalParams(other, ref)) === i,
    );
    const only = unique.length === 1 ? unique[0] : undefined;
    return only && { name: only.method.name, params: only.params, result: only.result };
  }

  function infer(
    wanted: JavaType,
    actual: JavaType,
    found: Map<string, JavaType>,
    variables: ReadonlySet<string>,
  ) {
    if (actual === 'null' || actual === unknown) return;
    if (variables.has(wanted)) {
      const type = boxes[actual] ?? actual,
        prior = found.get(wanted);
      if (prior === undefined || referenceAssignable(prior, type, parents)) found.set(wanted, type);
      else if (!referenceAssignable(type, prior, parents))
        found.set(
          wanted,
          asSuper(type, 'Number', parents) && asSuper(prior, 'Number', parents) ? 'Number' : 'Object',
        );
      return;
    }
    const a = elementOf(wanted),
      b = elementOf(actual);
    if (a && b) {
      if (!primitive(b)) infer(a, b, found, variables);
      return;
    }
    const args = typeArguments(wanted),
      view = args.length ? asSuper(actual, rawType(wanted), parents) : undefined;
    if (view) typeArguments(view).forEach((arg, i) => infer(args[i]!, arg, found, variables));
  }

  /** Aplica os parâmetros de tipo do método, inferidos do destino e dos argumentos. */
  function instantiate<S extends Generic>(
    signature: S,
    actual: JavaType[],
    expected?: JavaType,
  ): S | undefined {
    const generics = signature.method?.typeParams ?? signature.typeParams ?? [];
    if (!generics.length) return signature;
    const variables = new Set(generics.map((param) => param.name)),
      found = new Map<string, JavaType>();
    actual.forEach((type, i) =>
      infer(signature.params[Math.min(i, signature.params.length - 1)]!, type, found, variables),
    );
    const view =
      expected && !primitive(expected) ? asSuper(signature.result, rawType(expected), parents) : undefined;
    if (view && expected) {
      const wanted = new Map<string, JavaType>();
      infer(view, expected, wanted, variables);
      // O destino prevalece quando aceita todos os argumentos: List<Object> xs = List.of("a").
      if (
        [...wanted].every(
          ([name, type]) => !found.has(name) || referenceAssignable(found.get(name)!, type, parents),
        )
      )
        for (const [name, type] of wanted) found.set(name, type);
    }
    for (const { name, bound } of generics) {
      const limit = substitute(canonicalType(bound), found);
      if (!found.has(name)) found.set(name, limit);
      else if (!referenceAssignable(found.get(name)!, limit, parents)) return undefined;
    }
    return {
      ...signature,
      params: signature.params.map((type) => substitute(type, found)),
      result: substitute(signature.result, found),
    };
  }

  function acceptsArgument(node: Expression, actual: JavaType, wanted: JavaType, loose: boolean) {
    if (actual !== unknown) return assignable(actual, wanted, parents, loose);
    if (node.kind === 'lambda') return functional(wanted)?.params.length === node.params.length;
    if (node.kind !== 'new' || !typeArguments(wanted).length) return false;
    const type = canonicalType(node.type).replace('<>', `<${typeArguments(wanted).join(',')}>`);
    return asSuper(type, rawType(wanted), parents) !== undefined;
  }

  /** Resolve a sobrecarga em três fases (JLS 15.12.2) e tipa os argumentos que dependem do parâmetro escolhido. */
  function match<S extends Generic>(
    site: Site,
    overloads: readonly S[],
    args: Expression[],
    name: string,
    env: Env,
    state: State,
    expected?: JavaType,
  ): S {
    const actual = args.map((arg) => (isPoly(arg) ? unknown : valueType(read(arg, env, state), arg)));
    const expanded = (signature: S) =>
      signature.varargs
        ? actual.map((_, i) => signature.params[Math.min(i, signature.params.length - 1)]!)
        : signature.params;
    const finish = (signature: S): S => {
      args.forEach((arg, i) => {
        if (actual[i] !== unknown) return;
        const wanted = expanded(signature)[i]!;
        checkAssignment(arg, read(arg, env, state, wanted), wanted);
      });
      return signature;
    };
    for (const phase of [0, 1, 2]) {
      const possible = overloads.flatMap((raw): S[] => {
        if (phase === 2 && !raw.varargs) return [];
        const signature: S =
          phase < 2 && raw.varargs
            ? {
                ...raw,
                varargs: false,
                spread: true,
                params: [...raw.params.slice(0, -1), `${raw.params.at(-1)}[]`],
              }
            : raw;
        if (
          signature.varargs
            ? actual.length < signature.params.length - 1
            : signature.params.length !== actual.length
        )
          return [];
        const ready = instantiate(signature, actual, expected);
        return ready &&
          expanded(ready).every((type, i) => acceptsArgument(args[i]!, actual[i]!, type, phase !== 0))
          ? [ready]
          : [];
      });
      if (!possible.length) continue;
      if (possible.length === 1) return finish(possible[0]!);
      const best = possible.filter((a) =>
        possible.every(
          (b) => a === b || expanded(a).every((type, i) => assignable(type, expanded(b)[i]!, parents, false)),
        ),
      );
      if (best.length === 1) return finish(best[0]!);
      return reject(site, `Chamada ambígua de ${name}(${actual.join(', ')}).`);
    }
    return reject(site, `Nenhuma assinatura de ${name} aceita (${actual.join(', ')}).`);
  }

  function readLambda(
    node: Extract<Expression, { kind: 'lambda' }>,
    env: Env,
    state: State,
    expected?: JavaType,
  ): JavaType {
    requireFeature('def', node);
    if (node.params.length) requireFeature('params', node);
    const target = expected && functional(expected);
    if (!expected || !target)
      return reject(
        node,
        'Uma lambda precisa de um destino com interface funcional (um único método abstrato).',
      );
    if (target.params.length !== node.params.length)
      reject(node, `A lambda precisa de ${target.params.length} parâmetro(s).`);
    const at = ({ line, column, start, end }: Site): Site => ({ line, column, start, end });
    const value = node.body;
    let body: Block;
    if (value.kind === 'block') body = value;
    else
      body = {
        ...at(value),
        kind: 'block',
        body: [
          target.result === 'void'
            ? { ...at(value), kind: 'expr', expression: value }
            : { ...at(value), kind: 'return', value },
        ],
      };
    const method: JavaMethod = {
      ...at(node),
      kind: 'method',
      name: `lambda ${target.name}`,
      type: target.result,
      constructorMethod: false,
      typeParams: [],
      modifiers: [],
      params: node.params,
      body,
    };
    const inner: Env = {
      ...env,
      method,
      result: target.result,
      lambda: env.lambda + 1,
      loops: 0,
      breakOut: null,
      continueOut: null,
      scopes: [...env.scopes, new Map()],
    };
    const local = copy(state);
    node.params.forEach((param, i) => {
      const type = target.params[i]!;
      if (param.type !== 'var' && validType(param, param.type) !== type)
        reject(param, `O parâmetro da lambda deve ter tipo ${type}.`);
      register(param, inner, type, local, true);
    });
    const flow = statements(body.body, nested(inner), local);
    if (flow === 'normal' && target.result !== 'void')
      reject(node, `Há caminho sem retorno de ${target.result}.`);
    lambdas.set(node, { owner: env.owner, method, params: target.params, result: target.result });
    return expected;
  }

  function resolveCall(
    node: Extract<Expression, { kind: 'call' }>,
    env: Env,
    state: State,
    expected?: JavaType,
  ): JavaType {
    let name: string,
      owner: JavaType,
      staticOnly: boolean,
      direct = false;
    let implicit = false;
    if (node.callee.kind === 'name') {
      name = node.callee.name;
      owner = selfType(env.owner);
      staticOnly = env.static;
      implicit = true;
    } else if (node.callee.kind === 'member') {
      const receiver = read(node.callee.object, env, state);
      name = node.callee.name;
      owner = receiver.startsWith('@') ? receiver.slice(1) : receiver;
      staticOnly = receiver.startsWith('@');
      direct = values.get(node.callee.object)?.kind === 'super';
    } else return reject(node, 'A chamada precisa nomear um método Java.');
    if (implicit && (name === 'this' || name === 'super')) {
      if (
        !env.method?.constructorMethod ||
        env.method.body?.body[0]?.kind !== 'expr' ||
        env.method.body.body[0].expression !== node
      )
        reject(node, `${name}() só é permitido como primeira instrução do construtor.`);
      const type = name === 'super' ? parents(owner)[0]! : owner;
      if (!classes.has(rawType(type))) {
        const chosen = match(node, libraryConstructors(type), node.args, name, env, state);
        calls.set(node, {
          kind: 'native',
          owner: type,
          name: '<super>',
          static: true,
          params: chosen.params,
          result: 'void',
        });
      } else {
        const chosen = match(
          node,
          constructors(type).filter((constructor) => accessible(constructor.owner, constructor.method, env)),
          node.args,
          name,
          env,
          state,
        );
        if (chosen.method === env.method) reject(node, 'Construtor não pode invocar a si mesmo.');
        calls.set(node, { ...chosen, kind: 'method', direct: true });
      }
      return 'void';
    }
    const declared = methods(owner, name).filter((ref) => accessible(ref.owner, ref.method, env));
    const candidates = declared.filter((ref) => !staticOnly || isStatic(ref.method));
    if (declared.length && !candidates.length)
      reject(node, `${name}() é um método de instância: crie um objeto para chamá-lo.`);
    if (candidates.length) {
      const chosen = match(node, candidates, node.args, name, env, state, expected);
      calls.set(node, {
        ...chosen,
        kind: 'method',
        direct: direct || chosen.method.modifiers.includes('private'),
      });
      return chosen.result;
    }
    if (
      (owner === 'Game' && staticOnly) ||
      (implicit && (imports.has('dungeon.Game.*') || imports.has(`dungeon.Game.${name}`)))
    ) {
      if (!knownFunctions.has(name) || !game[name])
        reject(node, `A função Java ${name} não existe no catálogo.`, 'unknown-name');
      permitted(node, name);
      const chosen = match(node, game[name] ?? [], node.args, name, env, state);
      calls.set(node, { ...chosen, kind: 'host', name });
      return chosen.result;
    }
    if (staticOnly && name === 'values' && enums.has(owner) && !node.args.length) {
      requireFeature(arrayFeature, node);
      calls.set(node, {
        kind: 'native',
        owner,
        name: 'values',
        static: true,
        params: [],
        result: `${owner}[]`,
      });
      return `${owner}[]`;
    }
    // O método pode vir de um supertipo da biblioteca: Object, Comparable<T>, RuntimeException…
    let declaring = owner,
      native: readonly LibrarySignature[] = libraryMethods(owner, name, staticOnly);
    const queue = staticOnly || primitive(owner) ? [] : [...parents(owner), 'Object'],
      visited = new Set<JavaType>();
    for (const next of queue) {
      if (native.length) break;
      if (visited.has(next)) continue;
      visited.add(next);
      native = libraryMethods(next, name, false);
      declaring = next;
      queue.push(...parents(next));
    }
    if (!native.length)
      return reject(node, `Método ${owner}.${name} indisponível no perfil Java.`, 'unknown-name');
    if (owner === 'PrintStream') permitted(node, 'print');
    if (owner === 'Math') requireFeature('math', node);
    const chosen = match<Generic>(node, native, node.args, name, env, state, expected);
    calls.set(node, {
      kind: 'native',
      owner: declaring,
      static: staticOnly,
      result: chosen.result,
      name: chosen.spread ? `${name}[]` : name,
      params: chosen.varargs
        ? node.args.map((_, i) => chosen.params[Math.min(i, chosen.params.length - 1)]!)
        : chosen.params,
    });
    if (staticOnly) gateType(node, chosen.result);
    return chosen.result;
  }

  function binaryType(site: Site, op: string, left: JavaType, right: JavaType) {
    const a = unboxed(left),
      b = unboxed(right);
    if (op === '+' && (left === 'String' || right === 'String')) return 'String';
    if (op === '&&' || op === '||' || (bitwise.has(op) && a === 'boolean' && b === 'boolean')) {
      if (a !== 'boolean' || b !== 'boolean') return reject(site, `O operador ${op} exige boolean.`);
      return 'boolean';
    }
    if (comparisons.has(op)) {
      const equality = op === '==' || op === '!=';
      if (numeric(a) && numeric(b) && (!equality || primitive(left) || primitive(right))) return 'boolean';
      if (
        equality &&
        ((a === 'boolean' && b === 'boolean') ||
          (!primitive(left) &&
            !primitive(right) &&
            (left === 'null' || right === 'null' || castable(left, right, parents))))
      )
        return 'boolean';
      return reject(site, `O operador ${op} não compara ${left} e ${right}.`);
    }
    if (!numeric(a) || !numeric(b)) return reject(site, `O operador ${op} exige operandos numéricos.`);
    if (shifts.has(op) || bitwise.has(op)) {
      if (!integral(a) || !integral(b)) return reject(site, `O operador ${op} exige números integrais.`);
      return shifts.has(op) ? unaryType(a) : promoted(a, b);
    }
    if (arithmetic.has(op)) return promoted(a, b);
    return reject(site, `Operador ${op} fora do perfil.`, 'unsupported');
  }

  function checkedTarget(node: Expression, env: Env, state: State, existing: boolean) {
    const type = read(node, env, state, undefined, existing);
    const ref = values.get(node);
    if (node.kind === 'index') return type;
    if (ref?.kind === 'field') {
      const own =
        node.kind === 'name' ||
        (node.kind === 'member' && node.object.kind === 'name' && node.object.name === 'this');
      if (
        ref.field.final &&
        (!own || !blankFinal(ref, env) || env.loops > 0 || state.possible.has(ref.field))
      )
        reject(node, `Campo final ${ref.field.name} não pode ser alterado aqui.`);
      return type;
    }
    if (ref?.kind === 'local') {
      if (
        ref.variable.final &&
        (state.possible.has(ref.variable) || bindings.get(ref.variable)!.loops < env.loops)
      )
        reject(node, `Variável final ${ref.variable.name} já pode ter recebido um valor.`);
      return type;
    }
    return reject(node, 'O lado esquerdo precisa ser uma variável, um campo ou uma posição de array.');
  }

  function markAssigned(node: Expression, env: Env, state: State) {
    const ref = values.get(node);
    if (ref?.kind === 'local') {
      if (state.possible.has(ref.variable) || bindings.get(ref.variable)!.loops < env.loops)
        reassigned.add(ref.variable);
      state.assigned.add(ref.variable);
      state.possible.add(ref.variable);
    } else if (ref?.kind === 'field' && blankFinal(ref, env)) {
      state.assigned.add(ref.field);
      state.possible.add(ref.field);
    }
  }

  function fold(node: Expression, type: JavaType, child?: Expression) {
    if (child && constants.has(child)) {
      const value = constants.get(child)!;
      if (typeof value === 'number' || typeof value === 'bigint') {
        if (node.kind === 'cast' && numeric(type))
          constants.set(node, convertNumber(value, types.get(child)!, type));
        if (node.kind === 'unary' && numeric(type)) {
          const promotedValue = convertNumber(value, types.get(child)!, type);
          const computed =
            node.op === '-' ? -promotedValue : node.op === '~' ? ~promotedValue : promotedValue;
          constants.set(node, convertNumber(computed, type, type));
        }
      } else if (node.kind === 'unary' && node.op === '!' && typeof value === 'boolean')
        constants.set(node, !value);
    }
    if (node.kind !== 'binary' || !constants.has(node.left) || !constants.has(node.right)) return;
    const a = constants.get(node.left)!,
      b = constants.get(node.right)!;
    const leftType = types.get(node.left)!,
      rightType = types.get(node.right)!;
    if (type === 'String' && a !== null && b !== null) {
      const text = (value: Exclude<JavaScalar, null>, valueType: JavaType) =>
        typeof value === 'number' || typeof value === 'bigint'
          ? javaNumberText(value, valueType)
          : String(value);
      const joined = text(a, leftType) + text(b, rightType);
      if (joined.length > JAVA_LIMITS.text) reject(node, 'Constante de texto Java excede o limite.');
      constants.set(node, joined);
    } else if (typeof a === 'boolean' && typeof b === 'boolean') {
      if (node.op === '&&' || node.op === '&') constants.set(node, a && b);
      if (node.op === '||' || node.op === '|') constants.set(node, a || b);
      if (node.op === '==' || node.op === '!=' || node.op === '^')
        constants.set(node, node.op === '==' ? a === b : a !== b);
    } else if (
      (typeof a === 'number' || typeof a === 'bigint') &&
      (typeof b === 'number' || typeof b === 'bigint')
    ) {
      const p = shifts.has(node.op) ? unaryType(leftType) : promoted(leftType, rightType);
      if ((node.op === '/' || node.op === '%') && integral(p) && (b === 0 || b === 0n)) return;
      const value = numericOperation(
        node.op,
        convertNumber(a, leftType, p),
        convertNumber(b, rightType, p),
        p,
      );
      constants.set(node, value);
    }
  }

  function qualified(node: Expression): string | undefined {
    if (node.kind === 'name') return node.name;
    if (node.kind !== 'member') return undefined;
    const path = qualified(node.object);
    return path && `${path}.${node.name}`;
  }

  function readCore(
    node: Expression,
    env: Env,
    state: State,
    expected?: JavaType,
    wantValue = true,
  ): JavaType {
    switch (node.kind) {
      case 'literal': {
        const kind = node.type;
        const value =
          kind === 'int' || kind === 'long'
            ? integerLiteral(node.raw, kind, node)
            : kind === 'float' || kind === 'double'
              ? floatingLiteral(node.raw, kind, node)
              : kind === 'null'
                ? null
                : kind === 'boolean'
                  ? node.raw === 'true'
                  : kind === 'char'
                    ? quotedLiteral(node).charCodeAt(0)
                    : quotedLiteral(node);
        if (typeof value === 'string' && value.length > JAVA_LIMITS.text)
          reject(node, 'Literal de texto Java excede o limite.');
        constants.set(node, value);
        return kind;
      }
      case 'name':
        return localName(node, env, state, wantValue);
      case 'member': {
        if (wantValue && node.object.kind === 'name' && node.object.name === 'this') {
          const own = findField(selfType(env.owner), node.name);
          if (own && blankFinal(own, env) && !state.assigned.has(own.field))
            reject(node, `O campo final ${node.name} pode estar sem inicialização.`);
        }
        const whole = qualified(node);
        const canonical = whole && canonicalType(whole);
        if (whole && canonical && canonical !== whole) {
          values.set(node, { kind: 'class', type: canonical });
          return '@' + canonical;
        }
        const actual = read(node.object, env, state);
        const statically = actual.startsWith('@'),
          owner = statically ? actual.slice(1) : actual;
        if (statically) {
          if (enums.get(owner)?.includes(node.name)) {
            values.set(node, { kind: 'enum', type: owner, name: node.name });
            return owner;
          }
          if (owner === 'Game' && enums.has(node.name)) {
            values.set(node, { kind: 'class', type: node.name });
            return '@' + node.name;
          }
          if (owner === 'Game' && directions.includes(node.name)) {
            values.set(node, { kind: 'enum', type: 'Direction', name: node.name });
            return 'Direction';
          }
          const constant = libraryConstant(owner, node.name);
          if (constant) {
            if (constant.type === 'PrintStream') values.set(node, { kind: 'console' });
            else {
              values.set(node, { kind: 'constant', ...constant });
              constants.set(node, constant.value);
            }
            return constant.type;
          }
        }
        if (node.name === 'length' && elementOf(owner) && !statically) {
          values.set(node, { kind: 'length' });
          return 'int';
        }
        const field = findField(owner, node.name);
        if (field) return targetField(node, field, env, statically ? 'class' : 'value');
        return reject(node, `Membro Java ${owner}.${node.name} desconhecido.`, 'unknown-name');
      }
      case 'index': {
        const object = read(node.object, env, state),
          element = elementOf(object);
        requireFeature(arrayFeature, node);
        if (!element) return reject(node, `A expressão ${object} não é um array.`);
        if (!assignable(read(node.index, env, state), 'int', parents))
          reject(node.index, 'O índice de array precisa ser int.');
        return element;
      }
      case 'call':
        return resolveCall(node, env, state, expected);
      case 'lambda':
        return readLambda(node, env, state, expected);
      case 'new': {
        let type = canonicalType(node.type);
        requireImport(node, node.type);
        if (type.endsWith('<>')) {
          const args = expected && typeArguments(expected);
          if (!args || args.length !== genericCount(rawType(type)))
            return reject(
              node,
              'O diamante exige tipo genérico declarado no destino neste perfil.',
              'unsupported',
            );
          type = `${rawType(type)}<${args.join(',')}>`;
        }
        knownType(node, type);
        if (typeVars.has(type)) reject(node, `Não é possível instanciar o parâmetro de tipo ${type}.`);
        gateType(node, type);
        const cls = classes.get(rawType(type));
        if (cls) {
          if (cls.interface || cls.modifiers.includes('abstract'))
            reject(node, 'Instancie uma classe concreta.');
          const constructor = match(
            node,
            constructors(type).filter((ref) => accessible(ref.owner, ref.method, env)),
            node.args,
            type,
            env,
            state,
          );
          calls.set(node, { ...constructor, kind: 'method', direct: true });
        } else {
          const constructor = match(node, libraryConstructors(type), node.args, type, env, state);
          calls.set(node, { ...constructor, kind: 'native', name: '<init>', owner: type, static: true });
        }
        return type;
      }
      case 'newArray': {
        requireFeature(arrayFeature, node);
        const element = validType(node, node.element);
        if (element.includes('<') || typeVars.has(element.replaceAll('[]', '')))
          return reject(node, 'Java não cria arrays de tipo genérico; use ArrayList.');
        const type = element + '[]'.repeat(node.sizes.length);
        for (const size of node.sizes)
          if (size && !assignable(read(size, env, state), 'int', parents))
            reject(size, 'A dimensão do array precisa ser int.');
        if (node.init) read(node.init, env, state, type);
        return type;
      }
      case 'arrayInit': {
        requireFeature(arrayFeature, node);
        const element = expected && elementOf(expected);
        if (!expected || !element) return reject(node, 'O inicializador exige um tipo de array declarado.');
        if (node.items.length > JAVA_LIMITS.collection)
          reject(node, 'Inicializador excede o limite de coleção Java.', 'unsupported');
        for (const item of node.items)
          checkAssignment(item, read(item, env, state, element), element, constants.get(item));
        return expected;
      }
      case 'unary': {
        if (
          node.op === '-' &&
          node.value.kind === 'literal' &&
          (node.value.type === 'int' || node.value.type === 'long')
        ) {
          constants.set(node, integerLiteral(node.value.raw, node.value.type, node.value, true));
          return node.value.type;
        }
        requireFeature(node.op === '!' ? 'bool' : 'math', node);
        const update = node.op === '++' || node.op === '--';
        const type = update ? checkedTarget(node.value, env, state, true) : read(node.value, env, state);
        const scalar = unboxed(type);
        if (node.op === '!') {
          if (scalar !== 'boolean') reject(node, '! exige um boolean.');
          fold(node, 'boolean', node.value);
          return 'boolean';
        }
        if (!numeric(scalar) || (node.op === '~' && !integral(scalar)))
          reject(node, `${node.op} exige um número compatível.`);
        if (update) {
          markAssigned(node.value, env, state);
          return type;
        }
        const result = unaryType(scalar);
        fold(node, result, node.value);
        return result;
      }
      case 'binary': {
        const logical = node.op === '&&' || node.op === '||';
        requireFeature(logical ? 'bool' : comparisons.has(node.op) ? 'compare' : 'math', node);
        const left = valueType(read(node.left, env, state), node.left);
        const alternative = logical ? copy(state) : state;
        const right = valueType(read(node.right, env, alternative), node.right);
        if (logical) merge(state, [state, alternative]);
        const result = binaryType(node, node.op, left, right);
        fold(node, result);
        return result;
      }
      case 'assign': {
        requireFeature('variables', node);
        const type = checkedTarget(node.left, env, state, node.op !== '=');
        const right = valueType(read(node.right, env, state, type), node.right);
        if (node.op === '=') checkAssignment(node, right, type, constants.get(node.right));
        else {
          binaryType(node, node.op.slice(0, -1), type, right);
        }
        markAssigned(node.left, env, state);
        return type;
      }
      case 'conditional': {
        requireFeature('if', node);
        booleanTest(node.test, env, state);
        const aState = copy(state),
          bState = copy(state);
        const a = valueType(read(node.yes, env, aState, expected), node.yes);
        const b = valueType(read(node.no, env, bState, expected), node.no);
        merge(state, [aState, bState]);
        if (a === b) return a;
        if (unboxed(a) === 'boolean' && unboxed(b) === 'boolean') return 'boolean';
        if (a === 'null' || b === 'null') return boxes[a] ?? boxes[b] ?? (a === 'null' ? b : a);
        if (numeric(unboxed(a)) && numeric(unboxed(b))) {
          if (numericConstantFits(constants.get(node.yes), a, b)) return b;
          if (numericConstantFits(constants.get(node.no), b, a)) return a;
          if ((a === 'byte' && b === 'short') || (b === 'byte' && a === 'short')) return 'short';
          return promoted(unboxed(a), unboxed(b));
        }
        if (assignable(a, b, parents)) return b;
        if (assignable(b, a, parents)) return a;
        return 'Object';
      }
      case 'cast':
      case 'instanceof': {
        requireFeature(node.kind === 'cast' ? 'variables' : 'compare', node);
        const type = validType(node, node.type, { raw: node.kind === 'instanceof' });
        const from = valueType(read(node.value, env, state), node.value);
        if (typeVars.has(type.replaceAll('[]', '')))
          reject(node, 'O tipo genérico é apagado: use uma classe concreta.', 'unsupported');
        // List<Object> e Map<Object,Object> leem as cargas da guilda; a leitura de cada item confere o tipo.
        const unverified = typeArguments(type).some((argument) => argument !== 'Object');
        if (node.kind === 'cast' && unverified && !referenceAssignable(from, type, parents))
          reject(
            node,
            'Conversão não verificável: use argumentos Object, como (List<Object>), e converta cada item.',
            'unsupported',
          );
        if (node.kind === 'instanceof' && (primitive(type) || primitive(from) || type.includes('<')))
          reject(node, 'instanceof exige tipo de referência verificável.');
        if (!castable(from, type, parents)) reject(node, `Conversão inválida de ${from} para ${type}.`);
        if (node.kind === 'cast') fold(node, type, node.value);
        return node.kind === 'cast' ? type : 'boolean';
      }
    }
  }

  function read(node: Expression, env: Env, state: State, expected?: JavaType, wantValue = true) {
    const type = readCore(node, env, state, expected, wantValue);
    types.set(node, type);
    return type;
  }

  function booleanTest(node: Expression, env: Env, state: State) {
    if (unboxed(read(node, env, state)) !== 'boolean') reject(node, 'A condição Java precisa ser boolean.');
  }

  function variables(stmt: Extract<Statement, { kind: 'vars' }>, env: Env, state: State) {
    requireFeature('variables', stmt);
    for (const variable of stmt.variables) {
      const inferred = variable.type === 'var';
      let type = inferred ? 'Object' : validType(variable, variable.type);
      register(variable, env, type, state, false);
      if (variable.init) {
        const actual = valueType(read(variable.init, env, state, inferred ? undefined : type), variable.init);
        if (inferred) {
          if (actual === 'null' || stmt.variables.length !== 1)
            reject(variable, 'var exige um único inicializador com tipo.');
          type = actual;
          locals.set(variable, type);
        } else checkAssignment(variable, actual, type, constants.get(variable.init));
        state.assigned.add(variable);
        state.possible.add(variable);
      } else if (inferred) reject(variable, 'var exige inicializador.');
      // Guardar o que um sensor devolveu só exige variáveis; criar ou indexar a coleção exige mais.
      if (!inferred && !(variable.init && calls.get(variable.init)?.kind === 'host'))
        gateType(variable, type);
    }
  }

  function statements(list: readonly Statement[], env: Env, state: State): Flow {
    let flow: Flow = 'normal';
    for (const stmt of list) {
      if (flow !== 'normal') reject(stmt, 'Instrução inacessível.');
      flow = statement(stmt, env, state);
    }
    return flow;
  }

  function statement(stmt: Statement, env: Env, state: State): Flow {
    switch (stmt.kind) {
      case 'empty':
        return 'normal';
      case 'block':
        return statements(stmt.body, nested(env), state);
      case 'vars':
        variables(stmt, env, state);
        return 'normal';
      case 'expr': {
        const expr = stmt.expression;
        if (
          !['call', 'new', 'assign'].includes(expr.kind) &&
          !(expr.kind === 'unary' && ['++', '--'].includes(expr.op))
        )
          reject(expr, 'Esta expressão não pode ser uma instrução Java.');
        read(expr, env, state);
        return 'normal';
      }
      case 'return': {
        requireFeature('return', stmt);
        const { result } = env;
        if (env.method?.constructorMethod) finalFields(stmt, env, state);
        if (stmt.value) {
          if (result === 'void') reject(stmt, 'Método void não retorna um valor.');
          checkAssignment(
            stmt,
            valueType(read(stmt.value, env, state, result), stmt.value),
            result,
            constants.get(stmt.value),
          );
        } else if (result !== 'void') reject(stmt, `Retorne um valor de tipo ${result}.`);
        return 'return';
      }
      case 'throw': {
        requireFeature('exceptions', stmt);
        const type = read(stmt.value, env, state);
        if (type !== 'null' && !unchecked(type))
          reject(stmt, 'Somente exceções não verificadas são lançáveis neste perfil.', 'unsupported');
        return 'throw';
      }
      case 'break':
      case 'continue': {
        requireFeature('flow', stmt);
        const out = stmt.kind === 'break' ? env.breakOut : env.continueOut;
        if (!out) return reject(stmt, `${stmt.kind} fora de um bloco compatível.`);
        out.push(copy(state));
        return stmt.kind;
      }
      case 'if': {
        requireFeature('if', stmt);
        if (stmt.no) requireFeature('else', stmt);
        booleanTest(stmt.test, env, state);
        const yes = copy(state),
          no = copy(state);
        const a = statement(stmt.yes, nested(env), yes),
          b = stmt.no ? statement(stmt.no, nested(env), no) : 'normal';
        merge(
          state,
          [a === 'normal' ? yes : null, b === 'normal' ? no : null].filter(
            (value): value is State => value !== null,
          ),
        );
        return a === b ? a : a !== 'normal' && b !== 'normal' ? 'abrupt' : 'normal';
      }
      case 'while':
      case 'do':
      case 'for':
      case 'foreach': {
        requireFeature(stmt.kind === 'for' || stmt.kind === 'foreach' ? 'for' : 'while', stmt);
        const breaks: State[] = [],
          continues: State[] = [];
        const outer = nested(env);
        if (stmt.kind === 'for') {
          const [counter] = stmt.init;
          if (stmt.init.length === 1 && counter?.kind === 'vars') counting.add(counter);
          if (stmt.test?.kind === 'binary' && comparisons.has(stmt.test.op)) counting.add(stmt.test);
          for (const item of stmt.update)
            if (item.kind === 'unary' || item.kind === 'assign') counting.add(item);
          statements(stmt.init, outer, state);
        }
        const loop = nested({ ...outer, loops: env.loops + 1, breakOut: breaks, continueOut: continues });
        const source = stmt.kind === 'foreach' ? read(stmt.iterable, env, state) : '';
        if (stmt.kind !== 'do' && stmt.kind !== 'foreach' && stmt.test) booleanTest(stmt.test, loop, state);
        const inside = copy(state);
        if (stmt.kind === 'foreach') {
          const family = collectionFamily(source);
          const type =
            elementOf(source) ?? (family && family !== 'map' ? typeArguments(source)[0] : undefined);
          if (!type) return reject(stmt.iterable, `${source} não é iterável no perfil Java.`);
          const declared = stmt.variable.type === 'var' ? type : validType(stmt.variable, stmt.variable.type);
          checkAssignment(stmt, type, declared);
          register(stmt.variable, loop, declared, inside, true);
        }
        const endless =
          stmt.kind !== 'foreach' && stmt.kind !== 'do' && (!stmt.test || constants.get(stmt.test) === true);
        if ((stmt.kind === 'while' || stmt.kind === 'for') && stmt.test && constants.get(stmt.test) === false)
          reject(stmt.body, 'O corpo do laço é inacessível.');
        const flow = statement(stmt.body, nested(loop), inside);
        const again = [...(flow === 'normal' ? [copy(inside)] : []), ...continues];
        merge(inside, again);
        if (stmt.kind === 'for') for (const item of stmt.update) read(item, loop, inside);
        let exits: State[];
        if (stmt.kind === 'do') {
          booleanTest(stmt.test, loop, inside);
          exits = [...(again.length && constants.get(stmt.test) !== true ? [inside] : []), ...breaks];
          merge(state, exits);
        } else {
          exits = [...(endless ? [] : [copy(state)]), ...breaks];
          merge(state, exits);
          for (const name of inside.possible) state.possible.add(name);
        }
        return exits.length ? 'normal' : 'abrupt';
      }
      case 'switch': {
        requireFeature('if', stmt);
        const type = read(stmt.value, env, state);
        if (!(assignable(type, 'int', parents) || type === 'String' || enums.has(type)))
          reject(stmt, 'switch exige int, String ou enum.');
        const used = new Set<JavaScalar>();
        let defaultSeen = false;
        const paths: State[] = [];
        const child = nested({ ...env, breakOut: paths });
        let fall: State | null = null;
        for (const entry of stmt.cases) {
          const branch = copy(state);
          if (fall) merge(branch, [copy(branch), fall]);
          if (entry.label) {
            const selector =
              enums.has(type) && entry.label.kind === 'name' && enums.get(type)!.includes(entry.label.name);
            if (selector) {
              values.set(entry.label, {
                kind: 'enum',
                type,
                name: entry.label.kind === 'name' ? entry.label.name : '',
              });
              types.set(entry.label, type);
            } else
              checkAssignment(
                entry.label,
                read(entry.label, env, branch),
                unboxed(type),
                constants.get(entry.label),
              );
            const key =
              selector && entry.label.kind === 'name' ? entry.label.name : constants.get(entry.label);
            if (key === undefined || key === null || used.has(key))
              reject(entry.label, 'O rótulo de case precisa ser constante e único.');
            used.add(key);
          } else {
            if (defaultSeen) reject(stmt, 'Há mais de um default.');
            defaultSeen = true;
          }
          const completion = statements(entry.body, entry.arrow ? nested(child) : child, branch);
          fall = completion === 'normal' ? branch : null;
          if (fall && entry.arrow) {
            paths.push(fall);
            fall = null;
          }
        }
        if (fall) paths.push(fall);
        if (!defaultSeen) paths.push(copy(state));
        merge(state, paths);
        return paths.length ? 'normal' : 'abrupt';
      }
      case 'try': {
        requireFeature('exceptions', stmt);
        const normal = copy(state),
          states: State[] = [],
          flows: Flow[] = [];
        const completion = statement(stmt.body, nested(env), normal);
        if (completion === 'normal') states.push(normal);
        flows.push(completion);
        const caught: JavaType[] = [];
        for (const handler of stmt.catches) {
          const type = validType(handler.variable, handler.variable.type);
          if (!referenceAssignable(type, 'Throwable', parents))
            reject(handler.variable, 'catch exige tipo de exceção.');
          if (!unchecked(type) && !['Exception', 'Throwable'].includes(type))
            reject(handler.variable, 'Exceções verificadas ficam fora deste perfil.', 'unsupported');
          if (caught.some((prior) => referenceAssignable(type, prior, parents)))
            reject(handler.variable, 'catch inacessível.');
          caught.push(type);
          const child = nested(env),
            handlerState = copy(state);
          for (const name of normal.possible) handlerState.possible.add(name);
          register(handler.variable, child, type, handlerState, true);
          const completion = statements(handler.body.body, child, handlerState);
          if (completion === 'normal') states.push(handlerState);
          flows.push(completion);
        }
        if (stmt.cleanup) {
          const cleanup = copy(state);
          const tail = statement(stmt.cleanup, nested(env), cleanup);
          if (tail !== 'normal') return tail;
          for (const path of states) {
            for (const name of cleanup.assigned) path.assigned.add(name);
            for (const name of cleanup.possible) path.possible.add(name);
          }
        }
        merge(state, states);
        return flows.includes('normal') ? 'normal' : 'abrupt';
      }
    }
  }

  function finalFields(site: Site, env: Env, state: State) {
    for (const { field } of allMembers.get(env.owner)!.fields.values())
      if (field.final && !field.init && !isStatic(field) && !state.assigned.has(field))
        reject(site, `O construtor precisa inicializar o campo final ${field.name}.`);
  }
  const memberEnv = (owner: JavaClass): Env => ({
    owner,
    method: null,
    result: 'void',
    static: false,
    scopes: [new Map()],
    loops: 0,
    lambda: 0,
    breakOut: null,
    continueOut: null,
  });
  const delegates = (method: JavaMethod) => {
    const first = method.constructorMethod ? method.body?.body[0] : undefined;
    return first?.kind === 'expr' &&
      first.expression.kind === 'call' &&
      first.expression.callee.kind === 'name'
      ? first.expression.callee.name
      : '';
  };

  // Inicializadores primeiro: constantes static final podem rotular um case em qualquer classe.
  for (const [owner, members] of allMembers)
    for (const { field, type } of members.fields.values())
      if (field.init) {
        useTypeVars(owner, field);
        const actual = valueType(
          read(field.init, { ...memberEnv(owner), static: isStatic(field) }, fresh(), type),
          field.init,
        );
        checkAssignment(field.init, actual, type, constants.get(field.init));
      }
  for (const [owner, members] of allMembers) {
    const env = memberEnv(owner);
    if (!members.methods.some((ref) => ref.method.constructorMethod)) finalFields(owner, env, fresh());
    for (const ref of members.methods) {
      const method = ref.method;
      if (!method.body) continue;
      useTypeVars(owner, method);
      const bodyEnv: Env = {
        ...env,
        method,
        result: method.constructorMethod ? 'void' : ref.result,
        static: isStatic(method),
        scopes: [new Map()],
      };
      const state = fresh();
      method.params.forEach((param, i) =>
        register(param, bodyEnv, param.varargs ? `${ref.params[i]}[]` : ref.params[i]!, state, true),
      );
      if (delegates(method) === 'this')
        for (const { field } of members.fields.values())
          if (field.final) {
            state.assigned.add(field);
            state.possible.add(field);
          }
      const flow = statements(method.body.body, bodyEnv, state);
      if (flow === 'normal' && ref.result !== 'void' && !method.constructorMethod)
        reject(method, `Há caminho sem retorno de ${ref.result}.`);
      if (flow === 'normal' && method.constructorMethod) finalFields(method, bodyEnv, state);
    }
    useTypeVars(owner);
    if (!owner.interface && owner.parent) {
      const parent = canonicalType(owner.parent);
      if (!classes.has(rawType(parent))) continue;
      const noArgs = constructors(parent).some(
        (ref) => !ref.params.length && accessible(ref.owner, ref.method, env),
      );
      for (const ref of constructors(owner.name)) {
        const explicit = ['this', 'super'].includes(delegates(ref.method));
        if (!explicit && !noArgs) reject(ref.method, `O construtor precisa invocar super(...) de ${parent}.`);
      }
    }
  }

  for (const [variable, site] of captured)
    if (reassigned.has(variable))
      reject(site, `A lambda só usa variáveis locais que não mudam; ${variable.name} recebe outro valor.`);

  typeVars = new Map();
  return {
    unit,
    classes,
    lambdas,
    dispatch,
    enums,
    entry,
    types,
    values,
    locals,
    calls,
    constants,
    parents,
    methods,
    requirements: { syntax: [...syntax], functions: [...functions] },
  };
}
