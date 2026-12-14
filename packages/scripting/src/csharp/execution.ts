import { BOUNDARY_LIMITS, type BoundaryValue } from '../boundaryValue';
import {
  HostError,
  type ExecutionMeter,
  type FrameView,
  type Probe,
  type RuntimeExecution,
  type RuntimeHost,
  type RuntimeStep,
  type ValueNode,
} from '../runtime';
import { reject, type Site } from '../java/syntax';
import type { Call, Lambda, Local, Model } from './compiler';
import type { Signature } from './library';
import { LIMITS, type Decl, type Expr, type Field, type Method, type Stmt } from './syntax';
import {
  calc,
  component,
  exceptionBase,
  fits,
  floating,
  fullName,
  genericArgs,
  head,
  integer,
  literal,
  neededType,
  normalized,
  numeric,
  promote,
  realText,
  shortName,
  unaryNumber,
  wrap,
  type Scalar,
} from './types';

export type CSharpHost = RuntimeHost<BoundaryValue | undefined> & { feature?(name: string): boolean };
type Work<T> = Generator<RuntimeStep<BoundaryValue | undefined>, T, void>;
type Cell = { value: Value };
type Scope = Map<Local, Cell>;
type Ref = { type: string } & (
  | { kind: 'string' | 'enum' | 'type'; text: string }
  | { kind: 'error'; text: string; inner: Value; fields: Map<Field, Cell> }
  | { kind: 'box'; value: Value }
  | { kind: 'instance'; fields: Map<Field, Cell> }
  | { kind: 'array'; shape: number[]; items: Value[] }
  /** `version` muda quando a coleção invalida um foreach. `origin` liga Keys e Values ao Dictionary. */
  | { kind: 'sequence'; items: Value[]; version: number; order?: Value; origin?: Ref & { kind: 'map' } }
  | { kind: 'map'; entries: [Value, Value][]; version: number }
  | { kind: 'closure'; code: Lambda | Method | Call; capture: Scope[]; receiver: Value }
);
type Value = null | boolean | bigint | number | Ref;
/** Argumento passado por ref, out ou in: a mesma célula do chamador. */
class Alias {
  constructor(readonly cell: Cell) {}
}
type Arg = Value | Alias;
const sequence = (type: string, items: Value[]): Ref => ({ kind: 'sequence', type, items, version: 0 });
const plain = (arg: Arg | undefined): Value => (arg instanceof Alias ? arg.cell.value : (arg ?? null));
type Frame = {
  method: Method | null;
  /** Tipo de retorno do método, acessor, lambda ou função local em execução. */
  result: string;
  /** Lambda ou função local ativa, para o limite de recursão por conhecimento. */
  code?: object;
  holes?: Map<Expr, Value>;
  owner: Decl | null;
  scopes: Scope[];
  receiver: Value;
  pos: Site;
  callLine: number;
};
type Flow = undefined | { tag: 'break' | 'continue' } | { tag: 'return'; value: Value };
const object = (value: Value): value is Ref => value !== null && typeof value === 'object';
class Raised {
  constructor(readonly value: Ref) {}
}

export interface CSharpExecution extends RuntimeExecution<BoundaryValue | undefined> {
  readonly stats: { userCalls: number };
  result(name: string): BoundaryValue | undefined;
  frameValues(index: number): [string, ValueNode][] | undefined;
  storedPositions(): Set<string>;
  observe(node: Expr, budget: number): Value;
}

function display(value: Value, type = 'object'): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'bigint') return type === 'char' ? String.fromCharCode(Number(value)) : String(value);
  if (typeof value === 'number') return realText(value, type);
  if (value.kind === 'type') return fullName(value.text);
  if ('text' in value) return value.text;
  if (value.kind === 'box') return display(value.value, value.type);
  return fullName(value.type);
}
export function inspectCSharp(value: Value): ValueNode {
  const type = object(value)
    ? value.type
    : value === null
      ? 'null'
      : typeof value === 'bigint'
        ? 'inteiro'
        : typeof value;
  if (object(value) && 'items' in value)
    return { type, text: `${type} (${value.items.length})`, size: value.items.length };
  return { type, text: value === null ? 'null' : display(value, type).slice(0, 120) };
}

export function executeCSharp(
  model: Model,
  host: CSharpHost,
  initialMeter?: ExecutionMeter,
): CSharpExecution {
  const start = { line: 1, column: 1, start: 0, end: 0 };
  const frames: Frame[] = [],
    statics = new Map<Field, Cell>(),
    initialized = new Set<Decl>(),
    interned = new Map<string, Ref>();
  const stats = { userCalls: 0 };
  let probe: Probe | null = null,
    meter = initialMeter,
    pos: Site = start,
    errors: FrameView[] | undefined;
  let workUnits = 0,
    allocation = 0,
    cancelled = false,
    pendingText = '';
  let caught: Ref | null = null;
  const type = (node: Expr) => model.types.get(node)!;
  const frame = () => frames.at(-1)!;

  function allocate(size: number) {
    allocation += size;
    if (allocation <= LIMITS.heap) return;
    const seen = new Set<Ref>(),
      cells = new Set<Cell>(),
      pending: Value[] = [...interned.values()];
    const append = (scope: Iterable<Cell>) => {
      for (const cell of scope)
        if (!cells.has(cell)) {
          cells.add(cell);
          pending.push(cell.value);
        }
    };
    append(statics.values());
    for (const item of frames) {
      pending.push(item.receiver);
      for (const local of item.scopes) append(local.values());
    }
    let units = 0;
    while (pending.length) {
      const value = pending.pop()!;
      if (!object(value) || seen.has(value)) continue;
      seen.add(value);
      units++;
      if ('items' in value) {
        units += value.items.length;
        pending.push(...value.items);
      }
      if ('fields' in value) {
        units += value.fields.size;
        append(value.fields.values());
      }
      if (value.kind === 'error') pending.push(value.inner);
      if (value.kind === 'sequence') pending.push(value.order ?? null, value.origin ?? null);
      if (value.kind === 'map') {
        units += value.entries.length * 2;
        for (const [key, item] of value.entries) pending.push(key, item);
      }
      if (value.kind === 'closure') {
        pending.push(value.receiver);
        for (const local of value.capture) append(local.values());
      }
      if (value.kind === 'box') pending.push(value.value);
      if ('text' in value) units += Math.ceil(value.text.length / 16);
      if (units + cells.size + size > LIMITS.heap / 2)
        throw new HostError('Orçamento de memória C# excedido.');
    }
    allocation = units + cells.size + size;
  }
  function pooled(kind: 'string' | 'enum' | 'type', type: string, text: string, intern = true): Ref {
    if (text.length > LIMITS.text) throw new HostError('Texto C# excede o limite.');
    const key = JSON.stringify([kind, type, text]);
    const prior = intern && interned.get(key);
    if (prior) return prior;
    allocate(1 + Math.ceil(text.length / 16));
    const value: Ref = { kind, type, text };
    if (intern) interned.set(key, value);
    return value;
  }
  function fail(name: string, text: string): never {
    throw new Raised({ kind: 'error', type: name, text, inner: null, fields: new Map() });
  }
  function* work(units = 1): Work<void> {
    workUnits += units;
    if (meter) meter.instructions += units;
    const ticks = Math.floor(workUnits / 4);
    if (!ticks) return;
    workUnits %= 4;
    if (meter) meter.computeTicks += ticks;
    yield { line: pos.line, column: pos.column, ticks };
  }
  function* flush(): Work<void> {
    if (!workUnits) return;
    workUnits = 0;
    if (meter) meter.computeTicks++;
    yield { line: pos.line, column: pos.column, ticks: 1 };
  }
  function defaultValue(type: string): Value {
    if (integer(type)) return 0n;
    if (floating(type)) return 0;
    if (type === 'bool') return false;
    const decl = model.declarations.get(type);
    if (decl?.kind === 'struct') return emptyObject(decl);
    if (decl?.kind === 'enum') return enumOf(type, 0n);
    if (model.enums.has(type)) return pooled('enum', type, model.enums.get(type)?.[0] ?? '0');
    return null;
  }
  function emptyObject(decl: Decl): Ref {
    const fields = new Map<Field, Cell>();
    for (const owner of hierarchy(decl))
      for (const field of owner.members)
        if (
          !field.modifiers.some((m) => m === 'static' || m === 'const' || m === 'abstract') &&
          !field.property?.getter &&
          !field.property?.setter
        )
          fields.set(field, { value: defaultValue(normalized(field.type)) });
    allocate(fields.size + 1);
    if (decl.kind === 'class' && model.canAssign(decl.name, 'Exception'))
      return { kind: 'error', type: decl.name, text: unnamed(decl.name), inner: null, fields };
    return { kind: 'instance', type: decl.name, fields };
  }
  const unnamed = (name: string) => `Exception of type '${fullName(name)}' was thrown.`;
  function enumNumber(type: string, name: string): bigint {
    const known = model.enumValues.get(type)?.get(name);
    if (known !== undefined) return known;
    const index = model.enums.get(type)?.indexOf(name) ?? -1;
    return index >= 0 ? BigInt(index) : BigInt(name);
  }
  function enumOf(type: string, value: bigint): Ref {
    const found = [...(model.enumValues.get(type) ?? [])].find(([, number]) => number === value);
    return pooled('enum', type, found?.[0] ?? String(value));
  }
  function hierarchy(decl: Decl): Decl[] {
    const chain = [decl];
    for (const owner of chain) {
      const parent = owner.bases[0] && model.declarations.get(normalized(owner.bases[0]));
      if (parent && parent.kind === 'class') chain.push(parent);
    }
    return chain;
  }
  function copy(value: Value): Value {
    if (!object(value) || value.kind !== 'instance' || model.declarations.get(value.type)?.kind !== 'struct')
      return value;
    allocate(value.fields.size + 1);
    return {
      kind: 'instance',
      type: value.type,
      fields: new Map([...value.fields].map(([field, cell]) => [field, { value: copy(cell.value) }])),
    };
  }
  const isValueType = (type: string) =>
    numeric(type) || type === 'bool' || enumType(type) || model.declarations.get(type)?.kind === 'struct';
  const enumType = (type: string) => model.declarations.get(type)?.kind === 'enum' || model.enums.has(type);
  function numericValue(value: Value, type: string, check = false): number | bigint {
    if (typeof value !== 'number' && typeof value !== 'bigint')
      return fail('InvalidCastException', `Esperado ${type}.`);
    if (floating(type)) return type === 'float' ? Math.fround(Number(value)) : Number(value);
    if (typeof value === 'number' && !Number.isFinite(value))
      return check ? fail('OverflowException', 'Conversão para inteiro excedeu o intervalo.') : 0n;
    const result = typeof value === 'bigint' ? value : BigInt(Math.trunc(value));
    if (check && !fits(result, type))
      return fail('OverflowException', `Conversão para ${type} excedeu o intervalo.`);
    return wrap(result, type);
  }
  function convert(value: Value, from: string, to: string, check = false): Value {
    if (from === to) return copy(value);
    const target = neededType(to),
      origin = neededType(from);
    if (value === null) {
      if (isValueType(target) && !to.endsWith('?'))
        return fail('InvalidOperationException', 'Nullable sem valor.');
      return null;
    }
    if (
      !isValueType(target) &&
      (isValueType(origin) || (to === 'object' && object(value) && value.kind === 'enum'))
    ) {
      allocate(1);
      return { kind: 'box', type: origin, value: copy(value) };
    }
    if (object(value) && value.kind === 'box') {
      if (!isValueType(target)) {
        if (target === 'object' || model.canAssign(value.type, target)) return value;
        return fail('InvalidCastException', `Box contém ${value.type}, não ${target}.`);
      }
      if (target !== value.type)
        return fail('InvalidCastException', `Box contém ${value.type}, não ${target}.`);
      return copy(value.value);
    }
    if (numeric(target)) {
      const source = object(value) && value.kind === 'enum' ? enumNumber(value.type, value.text) : value;
      return numericValue(source, target, check);
    }
    if (model.enumValues.has(target) && !object(value))
      return enumOf(target, BigInt(numericValue(value, 'int', check)));
    if (object(value) && value.kind === 'closure')
      return value.type === target || to === 'object' ? value : { ...value, type: target };
    if (to !== 'object' && object(value) && !model.canAssign(value.type, target))
      return fail('InvalidCastException', `Referência ${value.type} não é ${to}.`);
    return copy(value);
  }
  function scalar(value: Scalar): Value {
    return typeof value === 'string' ? pooled('string', 'string', value) : value;
  }
  function encode(
    value: Value,
    kind: string,
    count: { nodes: number },
    active = new Set<Ref>(),
    depth = 0,
  ): BoundaryValue {
    if (++count.nodes > BOUNDARY_LIMITS.nodes || depth > BOUNDARY_LIMITS.depth)
      throw new HostError('Valor C# excede a fronteira do jogo.');
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'bigint') {
      if (kind === 'char') return String.fromCharCode(Number(value));
      const n = Number(value);
      if (!Number.isSafeInteger(n)) throw new HostError('Inteiro C# fora do intervalo exato da API.');
      return n;
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new HostError('A API não admite número não finito.');
      return { kind: 'float', value };
    }
    if (value.kind === 'string') return value.text;
    if (value.kind === 'enum')
      return {
        kind: 'enum',
        namespace: value.type === 'DungeonObject' ? 'Object' : value.type,
        name: value.text,
      };
    if (active.has(value)) throw new HostError('Referência cíclica na fronteira C#.');
    active.add(value);
    try {
      const args = genericArgs(value.type);
      const item = (part: Value, itemType: string) => encode(part, itemType, count, active, depth + 1);
      if (value.kind === 'box') return item(value.value, value.type);
      if ('items' in value) {
        const elem = component(value.type) ?? args[0] ?? 'object';
        return {
          kind: head(value.type) === 'HashSet' ? 'set' : 'list',
          items: elements(value).map((v) => item(v, elem)),
        };
      }
      if (value.kind === 'map')
        return {
          kind: 'map',
          items: value.entries.map(([k, v]) => [item(k, args[0] ?? 'object'), item(v, args[1] ?? 'object')]),
        };
      throw new HostError(`A API não transporta ${value.type}.`);
    } finally {
      active.delete(value);
    }
  }
  function decode(value: BoundaryValue | undefined, wanted: string, depth = 0): Value {
    if (wanted === 'void' || value == null) return null;
    if (depth > BOUNDARY_LIMITS.depth) throw new HostError('Resposta excede a fronteira C#.');
    const kind = neededType(wanted),
      args = genericArgs(kind),
      item = (part: BoundaryValue, type = 'object') => decode(part, type, depth + 1);
    if (typeof value === 'boolean') return kind === 'object' ? convert(value, 'bool', 'object') : value;
    if (typeof value === 'string')
      return kind === 'char'
        ? BigInt(value.charCodeAt(0))
        : kind === 'string' || kind === 'object'
          ? pooled('string', 'string', value, false)
          : pooled('enum', kind, value);
    if (typeof value === 'number' || value.kind === 'float') {
      const n = typeof value === 'number' ? BigInt(value) : value.value,
        inferred = typeof value === 'number' ? (fits(BigInt(value), 'int') ? 'int' : 'long') : 'double';
      return kind === 'object' ? convert(n, inferred, 'object') : numericValue(n, kind, true);
    }
    if (value.kind === 'enum')
      return pooled('enum', value.namespace === 'Object' ? 'DungeonObject' : value.namespace, value.name);
    if (value.kind === 'coordinate')
      return { type: 'int[]', kind: 'array', shape: [2], items: [BigInt(value.x), BigInt(value.y)] };
    if (value.kind === 'map') {
      allocate(value.items.length * 2 + 1);
      return {
        type: kind === 'object' ? 'Dictionary<object,object>' : kind,
        kind: 'map',
        version: 0,
        entries: value.items.map(([k, v]) => [item(k, args[0]), item(v, args[1])]),
      };
    }
    const elem = component(kind) ?? args[0] ?? 'object';
    const items = value.items.map((entry) => item(entry, elem));
    allocate(items.length + 1);
    if (component(kind) || value.kind === 'tuple')
      return { type: component(kind) ? kind : 'object[]', kind: 'array', shape: [items.length], items };
    return sequence(
      kind === 'object' ? (value.kind === 'set' ? 'HashSet<object>' : 'List<object>') : kind,
      items,
    );
  }
  /** Itens na ordem de enumeração do .NET. Stack percorre do topo para a base. */
  function elements(value: Ref): Value[] {
    if (value.kind === 'string') return value.text.split('').map((ch) => BigInt(ch.charCodeAt(0)));
    if (value.kind === 'map') {
      const type = `KeyValuePair<${genericArgs(value.type).join(',')}>`,
        decl = model.declarations.get(type)!;
      allocate(value.entries.length * 3);
      return value.entries.map((entry) => ({
        kind: 'instance',
        type,
        fields: new Map(decl.members.map((field, i) => [field, { value: copy(entry[i]!) }])),
      }));
    }
    if (value.kind === 'sequence' && value.origin) {
      const part = head(value.type) === 'KeyCollection' ? 0 : 1;
      return value.origin.entries.map((entry) => entry[part]);
    }
    if (!('items' in value)) return fail('InvalidOperationException', 'Valor não iterável.');
    return head(value.type) === 'Stack' ? [...value.items].reverse() : value.items;
  }

  function safeRef(value: Value): Ref {
    if (!object(value)) return fail('NullReferenceException', 'Referência C# ausente.');
    return value;
  }
  const eq = (a: Value, b: Value) =>
    a === b || (object(a) && object(b) && a.kind === 'string' && b.kind === 'string' && a.text === b.text);
  function equalCollection(a: Value, b: Value): boolean {
    if (eq(a, b) || (typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b)))
      return true;
    if (!object(a) || !object(b) || a.type !== b.type) return false;
    if (a.kind === 'box' && b.kind === 'box') return equalCollection(a.value, b.value);
    if (a.kind === 'enum' && b.kind === 'enum') return a.text === b.text;
    if (a.kind === 'instance' && b.kind === 'instance' && model.declarations.get(a.type)?.kind === 'struct')
      return [...a.fields].every(([field, cell]) =>
        equalCollection(cell.value, b.fields.get(field)?.value ?? null),
      );
    return false;
  }
  function property(value: Value, name: string, wanted: string): Value {
    if (name === 'HasValue') return value !== null;
    if (name === 'Value') {
      if (value === null) return fail('InvalidOperationException', 'Nullable sem valor.');
      return value;
    }
    const ref = safeRef(value);
    if (name === 'Name' && ref.kind === 'type') return pooled('string', 'string', shortName(ref.text), false);
    if (name === 'InnerException' && ref.kind === 'error') return ref.inner;
    if ((name === 'Keys' || name === 'Values') && ref.kind === 'map') {
      allocate(1);
      return { kind: 'sequence', type: wanted, items: [], version: 0, origin: ref };
    }
    if (name === 'Count' && ref.kind === 'sequence' && ref.origin) return BigInt(ref.origin.entries.length);
    if (name === 'Message' && ref.kind === 'error') return pooled('string', 'string', ref.text, false);
    if (name === 'Length' && ref.kind === 'string') return BigInt(ref.text.length);
    if (name === 'Rank' && ref.kind === 'array') return BigInt(ref.shape.length);
    if ((name === 'Length' || name === 'Count') && 'items' in ref) return BigInt(ref.items.length);
    if (name === 'Count' && ref.kind === 'map') return BigInt(ref.entries.length);
    return fail('InvalidOperationException', 'Propriedade C# indisponível.');
  }

  function* staticInit(owner: Decl): Work<void> {
    if (initialized.has(owner)) return;
    initialized.add(owner);
    const fields = owner.members.filter(
      (field) =>
        field.modifiers.some((m) => m === 'static' || m === 'const') &&
        !field.property?.getter &&
        !field.property?.setter,
    );
    for (const field of fields) statics.set(field, { value: defaultValue(normalized(field.type)) });
    for (const field of fields)
      if (field.init)
        statics.get(field)!.value = convert(
          yield* expression(field.init, false),
          type(field.init),
          normalized(field.type),
        );
    const setup = owner.methods.find((method) => method.constructor && method.modifiers.includes('static'));
    if (setup) yield* invoke(setup, owner, null, []);
  }
  type RefSlot = { read(): Value; write(value: Value): void; cell?: Cell };
  type PropertySlot = { get: () => Work<Value>; set: (value: Value) => Work<void> };
  const location = (cell: Cell): RefSlot => ({
    cell,
    read: () => cell.value,
    write: (value) => {
      cell.value = value;
    },
  });
  function* readSlot(slot: RefSlot | PropertySlot): Work<Value> {
    return 'get' in slot ? yield* slot.get() : slot.read();
  }
  function* writeSlot(slot: RefSlot | PropertySlot, value: Value): Work<void> {
    if ('set' in slot) yield* slot.set(value);
    else slot.write(value);
  }
  /** Numa atribuição simples, o C# avalia o lado direito antes de falhar por null ou por índice. */
  function delayed<T extends RefSlot | PropertySlot>(simple: boolean, resolve: () => T): T | RefSlot {
    try {
      return resolve();
    } catch (error) {
      if (!simple || !(error instanceof Raised)) throw error;
      const raise = () => {
        throw error;
      };
      return { read: raise, write: raise };
    }
  }
  function* address(node: Expr, checked: boolean, simple = false): Work<RefSlot | PropertySlot> {
    const ref = model.links.get(node);
    if (ref?.kind === 'local') {
      for (let i = frame().scopes.length - 1; i >= 0; i--) {
        const cell = frame().scopes[i]!.get(ref.slot);
        if (cell) return location(cell);
      }
      return reject(node, 'Variável fora do frame C#.', 'internal');
    }
    if (ref?.kind === 'this') {
      const self = safeRef(frame().receiver);
      return {
        read: () => self,
        write: (item) => {
          if (self.kind !== 'instance' || !object(item) || item.kind !== 'instance') return;
          for (const [field, cell] of item.fields) self.fields.get(field)!.value = cell.value;
        },
      };
    }
    if (ref?.kind === 'field') {
      const statically = ref.field.modifiers.some((m) => m === 'static' || m === 'const');
      if (statically) yield* staticInit(ref.owner);
      const found =
        !statically && (node.tag === 'member' ? yield* expression(node.receiver, checked) : frame().receiver);
      return delayed(simple, () => member(node, ref, found));
    }
    if (node.tag === 'index') {
      const receiver = yield* expression(node.receiver, checked),
        indices: Value[] = [];
      for (const expr of node.indices) indices.push(yield* expression(expr, checked));
      if (head(type(node.receiver)) === 'Dictionary' && object(receiver) && receiver.kind === 'map')
        yield* work(Math.max(1, receiver.entries.length));
      return delayed(simple, () => element(node, receiver, indices));
    }
    return reject(node, 'Destino não atribuível.', 'internal');
  }
  function member(node: Expr, ref: { field: Field; owner: Decl }, found: Value): RefSlot | PropertySlot {
    const statically = ref.field.modifiers.some((m) => m === 'static' || m === 'const');
    const value = statically ? null : unboxed(safeRef(found));
    const direct = statically || !ref.field.property || (node.tag === 'member' && isBase(node.receiver));
    const { field, owner } = direct ? ref : concreteProperty(value!.type, ref);
    const { getter, setter } = field.property ?? {};
    if (getter || setter)
      return {
        get: function* () {
          return getter
            ? yield* invoke(getter, owner, value, [])
            : fail('InvalidOperationException', 'Propriedade sem get.');
        },
        set: function* (input) {
          if (setter) yield* invoke(setter, owner, value, [input]);
          else fail('InvalidOperationException', 'Propriedade sem set.');
        },
      };
    if (statically) return location(statics.get(field)!);
    const cell = value && 'fields' in value ? value.fields.get(field) : undefined;
    return cell ? location(cell) : fail('InvalidOperationException', 'Campo inválido.');
  }
  function element(node: Extract<Expr, { tag: 'index' }>, receiver: Value, indices: Value[]): RefSlot {
    const value = safeRef(receiver);
    if (value.kind === 'map') {
      const key = convert(indices[0]!, type(node.indices[0]!), genericArgs(value.type)[0]!);
      return {
        read: () => {
          const entry = value.entries.find(([k]) => equalCollection(k, key));
          return entry ? entry[1] : fail('KeyNotFoundException', 'Chave ausente.');
        },
        write: (item) => {
          const entry = value.entries.find(([k]) => equalCollection(k, key));
          if (entry) entry[1] = item;
          else {
            if (key === null) fail('ArgumentNullException', 'Chave ausente.');
            grow(value.entries.length);
            value.version++;
            value.entries.push([copy(key), item]);
          }
        },
      };
    }
    let index = Number(indices[0]);
    if (value.kind === 'array') {
      index = 0;
      for (let i = 0; i < value.shape.length; i++) {
        const at = Number(indices[i]),
          size = value.shape[i]!;
        if (at < 0 || at >= size) fail('IndexOutOfRangeException', 'Índice do array fora do intervalo.');
        index = index * size + at;
      }
    }
    const length = 'items' in value ? value.items.length : value.kind === 'string' ? value.text.length : 0;
    if (index < 0 || index >= length)
      return fail(
        value.kind === 'sequence' ? 'ArgumentOutOfRangeException' : 'IndexOutOfRangeException',
        'Índice fora do intervalo.',
      );
    return {
      read: () =>
        value.kind === 'string'
          ? BigInt(value.text.charCodeAt(index))
          : 'items' in value
            ? value.items[index]!
            : null,
      write: (item) => {
        if ('items' in value) {
          if (
            value.kind === 'array' &&
            object(item) &&
            !model.canAssign(item.kind === 'box' ? 'object' : item.type, component(value.type)!)
          )
            fail('ArrayTypeMismatchException', 'Tipo incompatível com o array real.');
          value.items[index] = item;
          if (value.kind === 'sequence') value.version++;
        } else fail('InvalidOperationException', 'Texto imutável.');
      },
    };
  }
  function grow(size: number) {
    if (size >= LIMITS.collection) throw new HostError('Coleção C# excede o limite.');
    allocate(1);
  }

  const isBase = (node: Expr) => node.tag === 'name' && node.name === 'base';
  const unboxed = (value: Ref): Ref => (value.kind === 'box' && object(value.value) ? value.value : value);
  /** Encontra a implementação da propriedade no tipo real do objeto. */
  function concreteProperty(
    name: string,
    found: { field: Field; owner: Decl },
  ): { field: Field; owner: Decl } {
    const shared = found.owner.kind === 'interface',
      concrete = model.declarations.get(name);
    if (
      !concrete ||
      (!shared && !found.field.modifiers.some((m) => ['virtual', 'override', 'abstract'].includes(m)))
    )
      return found;
    const target = slot(concrete, found.owner, (owner) =>
      owner.members.find((candidate) => candidate.property && candidate.name === found.field.name),
    );
    return target ? { field: target.member, owner: target.owner } : found;
  }
  /**
   * Implementação virtual no tipo real. Um membro igual sem `override` abre outra posição virtual, então o que
   * vem abaixo dele não conta. Na interface, a busca parte da classe mais derivada que a declara.
   */
  function slot<M extends { modifiers: readonly string[] }>(
    concrete: Decl,
    declared: Decl | string,
    find: (owner: Decl) => M | undefined,
  ): { member: M; owner: Decl } | undefined {
    const chain = hierarchy(concrete);
    let end = typeof declared === 'string' ? -1 : chain.indexOf(declared);
    if (end < 0) {
      const wanted = typeof declared === 'string' ? declared : declared.name;
      const declares = (owner: Decl): boolean =>
        owner.bases.map(normalized).some((base) => {
          if (base === wanted || head(base) === wanted) return true;
          const parent = model.declarations.get(base);
          return parent?.kind === 'interface' && declares(parent);
        });
      const from = chain.findIndex(declares);
      if (from < 0) return undefined;
      end = chain.findIndex((owner, i) => i >= from && find(owner)?.modifiers.includes('public'));
      if (end < 0) return undefined;
      while (find(chain[end]!)?.modifiers.includes('override') && end < chain.length - 1) end++;
    }
    for (let i = end, best: { member: M; owner: Decl } | undefined; ; i--) {
      const owner = chain[i],
        member = owner && find(owner);
      if (!owner || (member && i < end && !member.modifiers.includes('override'))) return best;
      if (member) best = { member, owner };
    }
  }
  /** Texto de um valor, com o override de ToString() do jogador. */
  function* text(value: Value, type = 'object'): Work<string> {
    const subject = object(value) ? unboxed(value) : value;
    if (!object(subject) || !('fields' in subject)) return display(value, type);
    const concrete = model.declarations.get(subject.type);
    if (head(subject.type) === 'KeyValuePair') {
      const parts: string[] = [];
      for (const [field, cell] of subject.fields) parts.push(yield* text(cell.value, normalized(field.type)));
      return `[${parts.join(', ')}]`;
    }
    for (const owner of concrete ? hierarchy(concrete) : []) {
      const method = owner.methods.find(
        (m) => m.name === 'ToString' && !m.params.length && m.modifiers.includes('override'),
      );
      if (method) return display(yield* invoke(method, owner, subject, []));
    }
    return subject.kind === 'error' ? `${fullName(subject.type)}: ${subject.text}` : fullName(subject.type);
  }
  const typeOf = (value: Value, statically: string) => (object(value) ? value.type : neededType(statically));
  function matches(value: Value, from: string, to: string): boolean {
    if (value === null) return false;
    const actual = typeOf(value, from),
      target = neededType(to);
    return isValueType(target) ? actual === target : model.canAssign(actual, target);
  }

  function operation(
    node: Expr,
    op: string,
    a: Value,
    b: Value,
    ta: string,
    tb: string,
    checked: boolean,
  ): Value {
    if (op === '??') return a ?? b;
    if (a === null || b === null) {
      if (op === '==' || op === '!=') return op === '==' ? a === b : a !== b;
      return ['<', '>', '<=', '>='].includes(op) ? false : null;
    }
    if (typeof a === 'boolean' && typeof b === 'boolean')
      return op === '&' ? a && b : op === '|' ? a || b : op === '==' ? a === b : a !== b;
    const left = neededType(ta),
      right = neededType(tb);
    if (numeric(left) && numeric(right)) {
      const shift = op === '<<' || op === '>>' || op === '>>>';
      const tp = shift
        ? unaryNumber(left)
        : promote(
            left,
            right,
            node,
            node.tag === 'binary' ? model.constants.get(node.left) : undefined,
            node.tag === 'binary' ? model.constants.get(node.right) : undefined,
          );
      return scalar(calc(op, numericValue(a, tp), numericValue(b, shift ? 'int' : tp), tp, checked, fail));
    }
    if (object(a) && object(b) && a.kind === 'enum' && b.kind === 'enum' && !['==', '!='].includes(op))
      return calc(op, enumNumber(left, a.text), enumNumber(right, b.text), 'long', false, fail) === true;
    if (op === '==' || op === '!=') {
      const same = ta !== 'object' && tb !== 'object' ? eq(a, b) : a === b;
      return op === '==' ? same : !same;
    }
    return fail('InvalidOperationException', `Operador ${op} indisponível.`);
  }

  function* expression(node: Expr, checked: boolean): Work<Value> {
    pos = node;
    yield* work();
    const wanted = type(node);
    if (model.constants.has(node)) return scalar(model.constants.get(node)!);
    switch (node.tag) {
      case 'literal':
        return scalar(literal(node).value);
      case 'name':
      case 'member': {
        const resolved = model.links.get(node);
        if (resolved?.kind === 'enum')
          return model.enumValues.has(resolved.type)
            ? enumOf(resolved.type, enumNumber(resolved.type, resolved.name))
            : pooled('enum', resolved.type, resolved.name);
        if (resolved?.kind === 'hole') return frame().holes?.get(node) ?? null;
        if (resolved?.kind === 'group') {
          const { call } = resolved;
          let receiver: Value = null;
          if (call.kind === 'user' && !call.method.modifiers.includes('static'))
            receiver = node.tag === 'member' ? yield* held(node.receiver, checked) : frame().receiver;
          if (receiver === null && call.kind === 'user' && !call.method.modifiers.includes('static'))
            return fail('ArgumentException', 'Delegate sobre referência ausente.');
          allocate(1);
          return { kind: 'closure', type: wanted, code: call, capture: [], receiver };
        }
        if (resolved?.kind === 'type') return null;
        if (resolved?.kind === 'this') return frame().receiver;
        if (resolved?.kind === 'property' && node.tag === 'member')
          return property(yield* expression(node.receiver, checked), node.name, wanted);
        return yield* readSlot(yield* address(node, checked));
      }
      case 'index':
        return yield* readSlot(yield* address(node, checked));
      case 'typeof':
        return pooled('type', 'Type', normalized(node.type));
      case 'default':
        return defaultValue(wanted);
      case 'checked':
        return yield* expression(node.operand, node.active);
      case 'cast':
        return convert(yield* expression(node.operand!, checked), type(node.operand!), wanted, checked);
      case 'conditional': {
        const select = (yield* expression(node.test, checked)) === true ? node.yes : node.no;
        return convert(yield* expression(select, checked), type(select), wanted, checked);
      }
      case 'lambda':
        allocate(1);
        return {
          kind: 'closure',
          type: wanted,
          code: node,
          capture: frame().scopes.map((scope) => new Map(scope)),
          receiver: frame().receiver,
        };
      case 'new':
        return yield* create(node, wanted, checked);
      case 'group':
        return yield* arrayOf(node, wanted, checked);
      case 'ref':
        return reject(node, 'ref fora de argumento.', 'internal');
      case 'is': {
        const value = yield* expression(node.operand, checked),
          from = type(node.operand);
        let found: boolean;
        if (node.value) {
          const constant = yield* expression(node.value, checked),
            raw = object(value) && value.kind === 'box' ? value.value : value;
          const same =
            value === null ||
            constant === null ||
            from !== 'object' ||
            typeOf(value, from) === type(node.value);
          found =
            same &&
            (numeric(neededType(from)) && typeof constant === 'bigint'
              ? Number(raw) === Number(constant) && raw !== null
              : eq(raw, constant));
        } else {
          found = matches(value, from, normalized(node.type));
          if (found && node.slot)
            frame()
              .scopes.at(-1)!
              .set(node.slot, { value: convert(value, from, normalized(node.type)) });
        }
        return found !== node.negate;
      }
      case 'as': {
        const value = yield* expression(node.operand, checked);
        return matches(value, type(node.operand), wanted) ? convert(value, type(node.operand), wanted) : null;
      }
      case 'interpolation': {
        let built = '';
        for (const part of node.parts)
          built +=
            typeof part === 'string' ? part : yield* text(yield* expression(part, checked), type(part));
        return pooled('string', 'string', built, false);
      }
      case 'safe': {
        const value = yield* expression(node.receiver, checked);
        if (value === null) return null;
        const { holes = new Map<Expr, Value>() } = frame();
        frame().holes = holes;
        holes.set(node.hole, value);
        return convert(yield* expression(node.access, checked), type(node.access), wanted, checked);
      }
      case 'call':
        return yield* call(node, checked);
      case 'unary': {
        const origin = type(node.operand);
        if (node.op === '++' || node.op === '--') {
          const link = yield* address(node.operand, checked),
            prior = yield* readSlot(link),
            target = unaryNumber(neededType(origin));
          if (prior === null && origin.endsWith('?')) return null;
          const n = numericValue(prior, target),
            one = integer(target) ? 1n : 1;
          const result = convert(
            scalar(calc(node.op === '++' ? '+' : '-', n, one, target, checked, fail)),
            target,
            origin,
            checked,
          );
          yield* writeSlot(link, result);
          return node.postfix ? prior : result;
        }
        const value = yield* expression(node.operand, checked),
          user = model.calls.get(node);
        if (user) return yield* dispatch(user, null, [convert(value, origin, user.params[0]!)], node);
        if (node.op === '!') return value !== true;
        if (value === null && wanted.endsWith('?')) return null;
        const target = neededType(wanted),
          n = numericValue(value, target);
        if (node.op === '~') return wrap(~BigInt(n), target);
        if (node.op === '-') return scalar(calc('-', integer(target) ? 0n : -0, n, target, checked, fail));
        return n;
      }
      case 'binary': {
        const a = yield* expression(node.left, checked);
        if (node.op === '&&') return a === true && (yield* expression(node.right, checked)) === true;
        if (node.op === '||') return a === true || (yield* expression(node.right, checked)) === true;
        if (node.op === '??') {
          const branch = a === null ? node.right : node.left;
          return convert(
            a === null ? yield* expression(node.right, checked) : a,
            type(branch),
            wanted,
            checked,
          );
        }
        const b = yield* expression(node.right, checked),
          ta = type(node.left),
          tb = type(node.right),
          user = model.calls.get(node);
        if (user)
          return yield* dispatch(
            user,
            null,
            [convert(a, ta, user.params[0]!), convert(b, tb, user.params[1]!)],
            node,
          );
        if (node.op === '+' && wanted === 'string')
          return pooled('string', 'string', (yield* text(a, ta)) + (yield* text(b, tb)), false);
        return operation(node, node.op, a, b, ta, tb, checked);
      }
      case 'assignment': {
        const target = yield* address(node.left, checked, node.op === '='),
          from = type(node.right),
          to = type(node.left);
        let result: Value;
        if (node.op === '=') result = convert(yield* expression(node.right, checked), from, to, checked);
        else {
          const prior = yield* readSlot(target);
          if (node.op === '??=' && prior !== null) return prior;
          const right = yield* expression(node.right, checked),
            user = model.calls.get(node),
            op = node.op.slice(0, -1);
          if (user) {
            const args = [convert(prior, to, user.params[0]!), convert(right, from, user.params[1]!)];
            result = convert(yield* dispatch(user, null, args, node), user.result, to, checked);
          } else if (op === '+' && to === 'string')
            result = pooled('string', 'string', (yield* text(prior, to)) + (yield* text(right, from)), false);
          else if (op === '??') result = convert(right, from, to, checked);
          else {
            const output = operation(node, op, prior, right, to, from, checked);
            result =
              output !== null && numeric(neededType(to))
                ? numericValue(output, neededType(to), checked)
                : copy(output);
          }
        }
        yield* writeSlot(target, result);
        return result;
      }
    }
  }

  /** Receptor de uma chamada. Um struct que não é variável chega ao método como cópia. */
  function* held(node: Expr, checked: boolean): Work<Value> {
    const value = yield* expression(node, checked);
    return model.detached.has(node) ? copy(value) : value;
  }
  function* arrayOf(node: Expr, wanted: string, checked: boolean): Work<Ref> {
    const { shape, items } = model.shapes.get(node)!,
      elem = component(wanted)!,
      values: Value[] = [];
    if (items.length > LIMITS.collection) throw new HostError('Array C# excede o limite.');
    allocate(items.length + 1);
    yield* work(items.length + 1);
    for (const part of items)
      values.push(convert(yield* expression(part, checked), type(part), elem, checked));
    return { kind: 'array', type: wanted, shape: [...shape], items: values };
  }
  /** Inicializa campos, encadeia a base e executa o corpo, na ordem do C#. */
  function* construct(owner: Decl, method: Method | undefined, obj: Ref, args: Arg[]): Work<void> {
    if (building >= LIMITS.frames) throw new HostError('Limite de profundidade C# excedido.');
    building++;
    try {
      yield* build(owner, method, obj, args);
    } finally {
      building--;
    }
  }
  /** Construções abertas. Um inicializador de campo cria objetos sem abrir um frame. */
  let building = 0;
  function* build(owner: Decl, method: Method | undefined, obj: Ref, args: Arg[]): Work<void> {
    const chain = method && model.chains.get(method),
      native = chain?.kind === 'native';
    let inputs: Arg[] = [];
    const evaluate = function* (): Work<void> {
      if (!method?.chain || !chain) return;
      const locals = parameters(method, args);
      frames.push({
        owner,
        method,
        result: 'void',
        receiver: null,
        scopes: [locals],
        pos: method,
        callLine: pos.line,
      });
      try {
        inputs = yield* argumentsFor(method.chain.args, chain, false);
      } finally {
        frames.pop();
      }
    };
    if (method?.chain?.to === 'this') {
      yield* evaluate();
      yield* construct(owner, chain?.kind === 'user' ? chain.method : undefined, obj, inputs);
    } else {
      yield* staticInit(owner);
      const parent = frame(),
        previous = parent.receiver;
      parent.receiver = obj;
      try {
        for (const field of owner.members)
          if (field.init && 'fields' in obj && obj.fields.has(field))
            obj.fields.get(field)!.value = convert(
              yield* expression(field.init, false),
              type(field.init),
              normalized(field.type),
            );
      } finally {
        parent.receiver = previous;
      }
      yield* evaluate();
      const base = hierarchy(owner)[1];
      if (native && obj.kind === 'error') {
        const [message, inner] = inputs.map(plain);
        obj.text = display(message ?? null);
        obj.inner = inner ?? null;
      } else if (base) {
        const implicit = base.methods.find(
          (m) => m.constructor && !m.params.length && !m.modifiers.includes('static'),
        );
        yield* construct(base, chain?.kind === 'user' ? chain.method : implicit, obj, inputs);
      }
    }
    if (method) yield* invoke(method, owner, obj, args);
  }
  function* create(node: Extract<Expr, { tag: 'new' }>, wanted: string, checked: boolean): Work<Value> {
    const elem = component(wanted);
    if (elem && node.items) return yield* arrayOf(node, wanted, checked);
    if (elem) {
      const shape: number[] = [];
      for (const size of node.size ?? []) shape.push(Number(yield* expression(size, checked)));
      if (shape.some((n) => n < 0)) return fail('OverflowException', 'Dimensão negativa.');
      const size = shape.reduce((n, m) => n * m, 1);
      if (size > LIMITS.collection || shape.some((n) => n > LIMITS.collection))
        throw new HostError('Array C# excede o limite.');
      allocate(size + 1);
      yield* work(size + 1);
      const items: Value[] = [];
      for (let i = 0; i < size; i++) items.push(defaultValue(elem));
      return { kind: 'array', type: wanted, shape, items };
    }
    const decl = model.declarations.get(wanted);
    if (decl) {
      yield* staticInit(decl);
      if (decl.kind === 'enum') return enumOf(wanted, 0n);
      const obj = emptyObject(decl);
      const constructor = model.calls.get(node);
      const args = constructor?.kind === 'user' ? yield* argumentsFor(node.args, constructor, checked) : [];
      if (decl.kind !== 'struct' || constructor)
        yield* construct(decl, constructor?.kind === 'user' ? constructor.method : undefined, obj, args);
      for (const item of node.items ?? []) {
        if (item.tag !== 'assignment') continue;
        const link = model.links.get(item.left);
        if (link?.kind !== 'field') continue;
        const value = convert(
          yield* expression(item.right, checked),
          type(item.right),
          normalized(link.field.type),
          checked,
        );
        const { field, owner } = link.field.property ? concreteProperty(obj.type, link) : link,
          setter = field.property?.setter;
        if (setter) yield* invoke(setter, owner, obj, [value]);
        else if ('fields' in obj) obj.fields.get(field)!.value = value;
      }
      return obj;
    }
    if (wanted === 'object') {
      allocate(1);
      return { kind: 'instance', type: wanted, fields: new Map() };
    }
    if (Object.hasOwn(exceptionBase, wanted)) {
      const given = node.args[0] ? yield* expression(node.args[0], checked) : null,
        inner = node.args[1] ? yield* expression(node.args[1], checked) : null;
      allocate(1);
      return {
        kind: 'error',
        type: wanted,
        text: given === null ? unnamed(wanted) : display(given),
        inner,
        fields: new Map(),
      };
    }
    if (isValueType(wanted)) return defaultValue(wanted);
    const preset = model.calls.get(node);
    const [from = null] = preset ? (yield* argumentsFor(node.args, preset, checked)).map(plain) : [];
    if (typeof from === 'bigint' && from < 0n)
      return fail('ArgumentOutOfRangeException', 'Capacidade negativa.');
    if (preset && from === null) return fail('ArgumentNullException', 'Coleção de origem ausente.');
    if (head(wanted) === 'Dictionary') {
      allocate(1);
      const map: Ref = { kind: 'map', type: wanted, entries: [], version: 0 };
      if (object(from) && from.kind === 'map') {
        yield* work(Math.max(1, from.entries.length));
        allocate(from.entries.length * 2);
        map.entries = from.entries.map(([key, value]) => [copy(key), copy(value)]);
      }
      const [keyType, valueType] = genericArgs(wanted);
      for (const item of node.items ?? []) {
        if (item.tag !== 'group') continue;
        const [a, b] = item.items as [Expr, Expr],
          key = convert(yield* expression(a, checked), type(a), keyType!, checked),
          value = convert(yield* expression(b, checked), type(b), valueType!, checked);
        yield* work(Math.max(1, map.entries.length));
        const prior = map.entries.find(([known]) => equalCollection(known, key));
        if (key === null) return fail('ArgumentNullException', 'Chave ausente.');
        if (prior && !item.indexed) return fail('ArgumentException', 'Chave duplicada.');
        if (prior) prior[1] = value;
        else {
          grow(map.entries.length);
          map.entries.push([key, value]);
        }
      }
      return map;
    }
    const items: Value[] = [];
    if (object(from) && head(wanted) !== 'PriorityQueue') {
      const source = elements(from);
      yield* work(Math.max(1, source.length));
      for (const item of source)
        if (head(wanted) !== 'HashSet' || !items.some((known) => equalCollection(known, item))) {
          grow(items.length);
          items.push(copy(item));
        }
    }
    for (const part of node.items ?? []) {
      grow(items.length);
      const item = convert(yield* expression(part, checked), type(part), genericArgs(wanted)[0]!, checked);
      if (head(wanted) !== 'HashSet' || !items.some((v) => equalCollection(v, item))) items.push(item);
    }
    allocate(1);
    return {
      kind: 'sequence',
      type: wanted,
      items,
      version: 0,
      ...(head(wanted) === 'PriorityQueue' && { order: from }),
    };
  }
  function* argumentsFor(expressions: Expr[], signature: Signature, checked: boolean): Work<Arg[]> {
    const args: Arg[] = [];
    for (const [i, expr] of expressions.entries())
      if (expr.tag === 'ref') {
        yield* work();
        if (expr.slot) {
          const cell = { value: defaultValue(signature.params[i]!) };
          frame().scopes.at(-1)!.set(expr.slot, cell);
          args.push(new Alias(cell));
        } else if (expr.mode === 'in')
          args.push(new Alias({ value: copy(yield* expression(expr.operand!, checked)) }));
        else {
          const slot = yield* address(expr.operand!, checked);
          if ('get' in slot) return reject(expr, 'ref sobre propriedade.', 'internal');
          const cell = slot.cell ?? {
            get value() {
              return slot.read();
            },
            set value(value: Value) {
              slot.write(value);
            },
          };
          args.push(new Alias(cell));
        }
      } else args.push(convert(yield* expression(expr, checked), type(expr), signature.params[i]!, checked));
    return args;
  }
  function* call(node: Extract<Expr, { tag: 'call' }>, checked: boolean): Work<Value> {
    const resolved = model.calls.get(node)!,
      { callee } = node;
    const receiver =
      resolved.kind === 'lambda'
        ? yield* expression(resolved.through && callee.tag === 'member' ? callee.receiver : callee, checked)
        : callee.tag === 'member'
          ? yield* held(callee.receiver, checked)
          : frame().receiver;
    const args = yield* argumentsFor(node.args, resolved, checked);
    const direct = callee.tag === 'member' && isBase(callee.receiver);
    return yield* dispatch(resolved, receiver, args, node, direct);
  }
  /** Executa um delegate: lambda, função local ou grupo de métodos. */
  function* apply(target: Value, args: Arg[], signature: Signature, site: Site): Work<Value> {
    const closure = safeRef(target);
    if (closure.kind !== 'closure') return fail('InvalidOperationException', 'Delegate inválido.');
    const { code } = closure;
    if ('kind' in code) {
      const inputs = args.map((arg, i) => convert(plain(arg), signature.params[i]!, code.params[i]!));
      return convert(yield* dispatch(code, closure.receiver, inputs, site), code.result, signature.result);
    }
    const isFunction = !('tag' in code);
    checkFrame();
    if (!host.recursion?.() && frames.some((item) => item.code === code))
      throw new HostError('Conhecimento de recursão bloqueado.');
    const members = isFunction
      ? parameters(code, args)
      : new Map<Local, Cell>(model.bindings.get(code)!.map((param, i) => [param, { value: plain(args[i]) }]));
    frames.push({
      ...frame(),
      ...(isFunction && { method: code, pos: code }),
      code,
      holes: undefined,
      result: signature.result,
      receiver: closure.receiver,
      scopes: [...closure.capture, members],
      callLine: site.line,
    });
    if (isFunction) {
      stats.userCalls++;
      probe?.enter?.(code.name, code.line);
    }
    try {
      const body = isFunction ? code.body : code.block;
      if (body) {
        const flow = yield* statement(body, false);
        return flow?.tag === 'return' ? flow.value : null;
      }
      const inline = (code as Lambda).body!,
        value = yield* expression(inline, false);
      return signature.result === 'void' ? null : convert(value, type(inline), signature.result);
    } catch (error) {
      errors ??= stack();
      throw error;
    } finally {
      if (isFunction) probe?.leave?.(code.name);
      frames.pop();
    }
  }
  function* dispatch(resolved: Call, receiver: Value, args: Arg[], node: Site, direct = false): Work<Value> {
    if (resolved.kind === 'lambda') return yield* apply(receiver, args, resolved, node);
    if (resolved.kind === 'user') {
      if (object(receiver) && receiver.kind === 'closure')
        return yield* apply(receiver, args, resolved, node);
      if (object(receiver) && receiver.kind === 'box') {
        if (!object(receiver.value) || receiver.value.kind !== 'instance')
          return yield* nativeCall(
            { ...resolved, kind: 'native', owner: receiver.type, name: resolved.method.name },
            args,
            receiver.value,
          );
        receiver = receiver.value;
      }
      if (object(receiver) && receiver.kind === 'string' && resolved.owner.kind === 'interface')
        return yield* nativeCall(
          { ...resolved, kind: 'native', owner: 'string', name: resolved.method.name },
          args,
          receiver,
        );
      if (resolved.method.modifiers.includes('static')) yield* staticInit(resolved.owner);
      else if (object(receiver) && 'fields' in receiver && !direct) {
        const interfaceCall = resolved.owner.kind === 'interface';
        if (
          interfaceCall ||
          resolved.method.modifiers.some((m) => ['virtual', 'override', 'abstract'].includes(m))
        ) {
          const concrete = model.declarations.get(receiver.type);
          const target =
            concrete &&
            slot(concrete, resolved.owner, (owner) =>
              owner.methods.find(
                (candidate) =>
                  candidate.name === resolved.method.name &&
                  candidate.params.length === resolved.params.length &&
                  candidate.params.every((param, i) => normalized(param.type) === resolved.params[i]) &&
                  !candidate.modifiers.includes('static'),
              ),
            );
          if (target) return yield* invoke(target.member, target.owner, receiver, args);
        }
      }
      return yield* invoke(resolved.method, resolved.owner, receiver, args);
    }
    if (resolved.kind === 'native' || resolved.name === 'print')
      return yield* nativeCall(resolved, args, receiver);
    if (!host.isCallable(resolved.name))
      return reject(node, `Operação ${resolved.name} indisponível.`, 'action');
    try {
      const count = { nodes: 0 },
        input = args.map((value, i) => encode(plain(value), resolved.params[i]!, count));
      if (count.nodes > args.length) yield* work(count.nodes - args.length);
      yield* flush();
      const reply = host.call(resolved.name, input);
      if (meter) {
        meter.instructions++;
        meter.apiCalls++;
        meter.gameplayTicks += reply.ticks;
      }
      yield { line: node.line, column: node.column, ticks: reply.ticks, wait: reply.wait };
      const value = reply.wait ? reply.wait.finish() : reply.value;
      if (value == null && isValueType(resolved.result))
        return reject(node, `A API retornou null para ${resolved.result}.`, 'action');
      return decode(value, resolved.result);
    } catch (error) {
      if (error instanceof HostError) return reject(node, error.message, 'action');
      throw error;
    }
  }

  function* nativeCall(
    call: Extract<Call, { kind: 'host' | 'native' }>,
    args: Arg[],
    receiver: Value,
  ): Work<Value> {
    const extra = yield* library(call, args, receiver);
    if (extra !== undefined) return extra;
    const [a, b] = args.map(plain),
      arg = a ?? null;
    if (call.owner === 'Console' || call.name === 'print') {
      if (host.feature && !host.feature('print'))
        throw new HostError('Conhecimento de saída ainda bloqueado.');
      pendingText += yield* text(arg, call.params[0]);
      if (pendingText.length > LIMITS.text) throw new HostError('Saída C# excede o limite.');
      if (call.name !== 'Write') {
        yield* flush();
        host.print(pendingText);
        pendingText = '';
        yield* work(4);
      }
      return null;
    }
    if (call.owner === 'Math') {
      const x = Number(a),
        y = Number(b);
      if (call.name === 'Sqrt') return Math.sqrt(x);
      if (call.name === 'Floor') return Math.floor(x);
      if (call.name === 'Ceiling') return Math.ceil(x);
      if (call.name === 'Truncate') return Math.trunc(x);
      if (call.name === 'Pow') return x ** y;
      if (call.name === 'Min' || call.name === 'Max')
        return typeof a === 'bigint' && typeof b === 'bigint'
          ? (call.name === 'Min' ? a <= b : a >= b)
            ? a
            : b
          : call.name === 'Min'
            ? Math.min(x, y)
            : Math.max(x, y);
      if (call.name === 'Abs')
        return typeof a === 'bigint' ? (a < 0n ? numericValue(-a, call.result, true) : a) : Math.abs(x);
    }
    if (call.name === 'ReferenceEquals') return a === b;
    if (call.name === 'ToString') {
      if (receiver === null) return fail('NullReferenceException', 'ToString() em null.');
      if (object(receiver) && receiver.kind === 'string') return receiver;
      return pooled('string', 'string', yield* text(receiver, call.owner), false);
    }
    const ref = safeRef(receiver);
    if (ref.kind === 'string') {
      const content = ref.text,
        operand = object(arg) && arg.kind === 'string' ? arg.text : null;
      yield* work(Math.max(1, Math.ceil(content.length / 16)));
      if (['Contains', 'StartsWith', 'EndsWith'].includes(call.name)) {
        if (operand === null) return fail('ArgumentException', 'A busca exige texto.');
        return call.name === 'Contains'
          ? content.includes(operand)
          : call.name === 'StartsWith'
            ? content.startsWith(operand)
            : content.endsWith(operand);
      }
      if (call.name === 'Substring') {
        const start = Number(arg),
          end = b === undefined ? content.length : start + Number(b);
        if (start < 0 || start > end || end > content.length)
          return fail('ArgumentOutOfRangeException', 'Substring fora do intervalo.');
        return pooled('string', 'string', content.slice(start, end), false);
      }
      return pooled(
        'string',
        'string',
        call.name === 'ToUpperInvariant'
          ? content.toUpperCase()
          : call.name === 'ToLowerInvariant'
            ? content.toLowerCase()
            : content.trim(),
        false,
      );
    }
    if (ref.kind === 'map') {
      yield* work(Math.max(1, ref.entries.length));
      if (call.name === 'Clear') {
        ref.entries.length = 0;
        return null;
      }
      const index = ref.entries.findIndex(([key]) => equalCollection(key, arg));
      if (call.name === 'ContainsKey') return index >= 0;
      if (call.name === 'Remove') {
        if (index < 0) return false;
        ref.entries.splice(index, 1);
        return true;
      }
      if (call.name === 'Add') {
        if (arg === null) return fail('ArgumentNullException', 'Chave ausente.');
        if (index >= 0) return fail('ArgumentException', 'Chave duplicada.');
        grow(ref.entries.length);
        ref.version++;
        ref.entries.push([copy(arg), b ?? null]);
        return null;
      }
    }
    if (ref.kind === 'sequence') {
      const items = ref.items,
        family = head(ref.type);
      if (call.name === 'Add' || call.name === 'Push' || call.name === 'Enqueue') {
        if (family === 'HashSet') {
          yield* work(Math.max(1, items.length));
          if (items.some((item) => equalCollection(item, arg))) return false;
        }
        grow(items.length);
        ref.version++;
        if (family === 'PriorityQueue') {
          const priority = b ?? null;
          yield* work(items.length + 1);
          let index = -1;
          for (const [at, item] of items.entries()) {
            const other = object(item) && item.kind === 'array' ? item.items[1]! : null;
            if ((yield* compare(priority, other, genericArgs(ref.type)[1]!, ref.order ?? null)) >= 0)
              continue;
            index = at;
            break;
          }
          const entry: Ref = { kind: 'array', type: 'object[]', shape: [2], items: [arg, priority] };
          items.splice(index < 0 ? items.length : index, 0, entry);
        } else items.push(arg);
        return family === 'HashSet' ? true : null;
      }
      yield* work(Math.max(1, items.length));
      if (call.name === 'Clear') {
        items.length = 0;
        ref.version++;
        return null;
      }
      if (call.name === 'ToArray') {
        allocate(items.length + 1);
        return { kind: 'array', type: call.result, shape: [items.length], items: elements(ref).map(copy) };
      }
      if (call.name === 'RemoveAt') {
        const index = Number(arg);
        if (index < 0 || index >= items.length)
          return fail('ArgumentOutOfRangeException', 'Índice fora do intervalo.');
        items.splice(index, 1);
        ref.version++;
        return null;
      }
      if (call.name !== 'Peek' && ['Pop', 'Dequeue'].includes(call.name)) ref.version++;
      if (call.name === 'Peek' || call.name === 'Pop' || call.name === 'Dequeue') {
        if (!items.length) return fail('InvalidOperationException', 'Coleção vazia.');
        const found =
          call.name === 'Pop'
            ? items.pop()!
            : call.name === 'Dequeue'
              ? items.shift()!
              : family === 'Stack'
                ? items.at(-1)!
                : items[0]!;
        return family === 'PriorityQueue' && object(found) && found.kind === 'array'
          ? copy(found.items[0]!)
          : copy(found);
      }
      const index = items.findIndex((value) => equalCollection(value, arg));
      if (call.name === 'IndexOf') return BigInt(index);
      if (call.name === 'Contains') return index >= 0;
      if (call.name === 'Remove') {
        if (index < 0) return false;
        items.splice(index, 1);
        if (family === 'List') ref.version++;
        return true;
      }
    }
    return fail('InvalidOperationException', `Método ${call.name} indisponível.`);
  }

  /** Ordem natural ou do comparador do jogador. Textos usam a ordem ordinal da cultura invariante. */
  function* compare(a: Value, b: Value, type: string, order: Value): Work<number> {
    if (object(order)) {
      const signature = { params: [type, type], result: 'int' };
      if (order.kind === 'closure') return Number(yield* apply(order, [copy(a), copy(b)], signature, pos));
      const found = implementation(order, 'IComparer', 'Compare', 2);
      if (found) return Number(yield* invoke(found.member, found.owner, unboxed(order), [copy(a), copy(b)]));
    }
    if (a === null || b === null) return Number(a !== null) - Number(b !== null);
    if (typeof a === 'boolean') return Number(a) - Number(b);
    if (!object(a) || !object(b)) {
      if (Number.isNaN(a) || Number.isNaN(b)) return Number(!Number.isNaN(a)) - Number(!Number.isNaN(b));
      return a < b ? -1 : a > b ? 1 : 0;
    }
    if (a.kind === 'box') return yield* compare(a.value, b.kind === 'box' ? b.value : b, a.type, null);
    if (a.kind === 'enum' && b.kind === 'enum')
      return yield* compare(enumNumber(a.type, a.text), enumNumber(b.type, b.text), 'long', null);
    if (a.kind === 'string' && b.kind === 'string') {
      const size = Math.min(a.text.length, b.text.length);
      for (let i = 0; i < size; i++)
        if (a.text[i] !== b.text[i]) return a.text.charCodeAt(i) - b.text.charCodeAt(i);
      return a.text.length - b.text.length;
    }
    const found = implementation(a, 'IComparable', 'CompareTo', 1);
    if (found) return Number(yield* invoke(found.member, found.owner, a, [copy(b)]));
    return fail('InvalidOperationException', `${type} não implementa IComparable.`);
  }
  function implementation(value: Ref, contract: string, name: string, size: number) {
    const concrete = model.declarations.get(unboxed(value).type);
    return (
      concrete &&
      slot(concrete, contract, (owner) =>
        owner.methods.find(
          (m) => m.name === name && m.params.length === size && m.modifiers.includes('public'),
        ),
      )
    );
  }
  /** Intercalação estável. A ordem entre iguais não é garantida pelo .NET. */
  function* sorted(items: readonly Value[], type: string, order: Value): Work<Value[]> {
    if (items.length < 2) return [...items];
    const middle = items.length >> 1,
      left = yield* sorted(items.slice(0, middle), type, order),
      right = yield* sorted(items.slice(middle), type, order),
      merged: Value[] = [];
    let i = 0,
      j = 0;
    while (i < left.length && j < right.length) {
      yield* work();
      merged.push((yield* compare(left[i]!, right[j]!, type, order)) <= 0 ? left[i++]! : right[j++]!);
    }
    return [...merged, ...left.slice(i), ...right.slice(j)];
  }
  function parsed(text: string, type: string): bigint | number | string {
    const clean = text.trim();
    if (type === 'double') {
      if (!/^[+-]?(?:\d[\d,]*\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(clean)) return 'FormatException';
      return Number(clean.replaceAll(',', ''));
    }
    if (!/^[+-]?\d+$/.test(clean)) return 'FormatException';
    const value = BigInt(clean.replace('+', ''));
    return fits(value, type) ? value : 'OverflowException';
  }
  /** Biblioteca além do núcleo. Devolve undefined quando a operação é do núcleo. */
  function* library(
    call: Extract<Call, { kind: 'host' | 'native' }>,
    given: Arg[],
    receiver: Value,
  ): Work<Value | undefined> {
    const args = given.map(plain),
      [a = null, b = null, third = null] = args,
      { name, owner } = call,
      root = head(owner),
      make = (text: string) => pooled('string', 'string', text, false);
    const write = (index: number, value: Value) => {
      const target = given[index];
      if (target instanceof Alias) target.cell.value = copy(value);
    };
    const invokeItem = function* (item: Value): Work<Value> {
      const result = name === 'ForEach' ? 'void' : 'bool';
      return yield* apply(a, [copy(item)], { params: [genericArgs(owner)[0]!], result }, pos);
    };
    if (name === 'GetType') {
      if (receiver === null) return fail('NullReferenceException', 'GetType() em null.');
      return pooled('type', 'Type', typeOf(receiver, owner));
    }
    if (name === 'CompareTo' && (numeric(owner) || owner === 'string' || owner === 'bool'))
      return BigInt(yield* compare(receiver, a, owner, null));
    if (name === 'Equals') {
      if (receiver === null && !owner.endsWith('?'))
        return fail('NullReferenceException', 'Equals() em null.');
      const boxed = object(receiver) && receiver.kind === 'box' ? receiver : null,
        other = object(a) && a.kind === 'box' ? a : null;
      if (call.params[0] === 'object' && (boxed ?? isValueType(neededType(owner))) && other)
        return (
          other.type === (boxed?.type ?? neededType(owner)) &&
          equalCollection(boxed ? boxed.value : receiver, other.value)
        );
      if (boxed) return false;
      return equalCollection(receiver, a);
    }
    if (name === 'Parse' || name === 'TryParse') {
      const found = object(a)
        ? parsed(display(a), owner)
        : a === null && name === 'Parse'
          ? 'ArgumentNullException'
          : 'FormatException';
      yield* work();
      if (name === 'Parse')
        return typeof found === 'string' ? fail(found, 'Texto numérico inválido.') : found;
      write(1, typeof found === 'string' ? defaultValue(owner) : found);
      return typeof found !== 'string';
    }
    if (root === 'char') {
      const ch = String.fromCharCode(Number(a));
      if (name === 'IsDigit') return /\p{Nd}/u.test(ch);
      if (name === 'IsLetter') return /\p{L}/u.test(ch);
      if (name === 'IsWhiteSpace') return /\s/.test(ch);
    }
    if (root === 'Comparer') return { ...safeRef(a), type: call.result };
    if (root === 'Math') {
      const x = Number(a);
      if (name === 'Sign')
        return Number.isNaN(x) ? fail('ArithmeticException', 'Math.Sign(NaN).') : BigInt(Math.sign(x));
      if (name === 'Round') {
        const floor = Math.floor(x),
          half = x - floor === 0.5;
        return half
          ? (floor % 2 === 0 ? floor : floor + 1) || (x < 0 ? -0 : 0)
          : x - floor < 0.5
            ? floor
            : Math.ceil(x);
      }
      if (name === 'Clamp') {
        if (b! > third!) return fail('ArgumentException', 'Intervalo invertido em Clamp.');
        return a! < b! ? b : a! > third! ? third : a;
      }
      return undefined;
    }
    if (owner === 'string' && (name === 'IsNullOrEmpty' || name === 'IsNullOrWhiteSpace'))
      return a === null || (name === 'IsNullOrEmpty' ? display(a) : display(a).trim()) === '';
    if (owner === 'string' && name === 'Join') {
      const list = elements(safeRef(b)),
        parts: string[] = [],
        type = component(call.params[1]!) ?? genericArgs(call.params[1]!)[0] ?? 'object';
      yield* work(Math.max(1, list.length));
      for (const item of list) parts.push(yield* text(item, type));
      return make(parts.join(display(a)));
    }
    if (
      owner === 'string' &&
      !['Contains', 'StartsWith', 'EndsWith', 'Substring', 'Trim', 'ToString'].includes(name)
    ) {
      if (name.endsWith('Invariant') || call.owner === 'Game') return undefined;
      const content = display(safeRef(receiver)),
        of = (value: Value, i: number) => display(value, call.params[i]);
      yield* work(Math.max(1, Math.ceil(content.length / 16)));
      if (a === null && call.params[0] === 'string') return fail('ArgumentNullException', 'Texto ausente.');
      switch (name) {
        case 'ToUpper':
          return make(content.toUpperCase());
        case 'ToLower':
          return make(content.toLowerCase());
        case 'IndexOf':
          return BigInt(content.indexOf(of(a, 0)));
        case 'Replace':
          if (of(a, 0) === '') return fail('ArgumentException', 'Texto procurado vazio.');
          return make(content.replaceAll(of(a, 0), () => of(b, 1)));
        case 'PadLeft':
        case 'PadRight': {
          const size = Number(a),
            fill = call.params.length > 1 ? of(b, 1) : ' ';
          if (size < 0) return fail('ArgumentOutOfRangeException', 'Largura negativa.');
          if (size > LIMITS.text) throw new HostError('Texto C# excede o limite.');
          return make(name === 'PadLeft' ? content.padStart(size, fill) : content.padEnd(size, fill));
        }
        case 'Split':
        case 'ToCharArray': {
          const separator = name === 'Split' ? of(a, 0) : '',
            parts = name === 'Split' && !separator ? [content] : content.split(separator);
          if (parts.length > LIMITS.collection) throw new HostError('Coleção C# excede o limite.');
          allocate(parts.length + 1);
          const items = parts.map((part): Value =>
            name === 'Split' ? make(part) : BigInt(part.charCodeAt(0)),
          );
          return { kind: 'array', type: call.result, shape: [items.length], items };
        }
      }
      return undefined;
    }
    if (root === 'Array') {
      const ref = safeRef(a);
      if (ref.kind !== 'array') return undefined;
      const elem = component(ref.type)!;
      yield* work(Math.max(1, ref.items.length));
      if (name === 'Sort') ref.items = yield* sortedBy(ref.items, elem, b);
      if (name === 'Reverse') ref.items.reverse();
      if (name === 'Fill') ref.items = ref.items.map(() => copy(b));
      if (name === 'IndexOf') return BigInt(ref.items.findIndex((item) => equalCollection(item, b)));
      return null;
    }
    if (!object(receiver)) return undefined;
    if (receiver.kind === 'array' && name === 'GetLength')
      return BigInt(receiver.shape[Number(a)] ?? fail('IndexOutOfRangeException', 'Dimensão inexistente.'));
    if (receiver.kind === 'map') {
      const index = () => {
        if (a === null) fail('ArgumentNullException', 'Chave ausente.');
        return receiver.entries.findIndex(([key]) => equalCollection(key, a));
      };
      const known = ['TryGetValue', 'GetValueOrDefault', 'TryAdd', 'ContainsValue'].includes(name);
      if (known) yield* work(Math.max(1, receiver.entries.length));
      if (name === 'TryGetValue') {
        const at = index();
        write(1, at < 0 ? defaultValue(genericArgs(owner)[1]!) : receiver.entries[at]![1]);
        return at >= 0;
      }
      if (name === 'GetValueOrDefault') {
        const at = index();
        return at >= 0 ? copy(receiver.entries[at]![1]) : args.length > 1 ? b : defaultValue(call.result);
      }
      if (name === 'ContainsValue') return receiver.entries.some(([, value]) => equalCollection(value, a));
      if (name === 'TryAdd') {
        if (index() >= 0) return false;
        grow(receiver.entries.length);
        receiver.version++;
        receiver.entries.push([a, b]);
        return true;
      }
      return undefined;
    }
    if (receiver.kind !== 'sequence') return undefined;
    const { items } = receiver,
      elem = genericArgs(receiver.type)[0] ?? 'object';
    const others = () => elements(safeRef(a));
    const inside = (list: readonly Value[], item: Value) =>
      list.some((known) => equalCollection(known, item));
    switch (name) {
      case 'Sort':
        yield* work(Math.max(1, items.length));
        receiver.items = yield* sortedBy(items, elem, a);
        receiver.version++;
        return null;
      case 'Reverse':
        yield* work(Math.max(1, items.length));
        items.reverse();
        receiver.version++;
        return null;
      case 'Insert': {
        const at = Number(a);
        yield* work(Math.max(1, items.length));
        if (at < 0 || at > items.length)
          return fail('ArgumentOutOfRangeException', 'Índice fora do intervalo.');
        grow(items.length);
        items.splice(at, 0, b);
        receiver.version++;
        return null;
      }
      case 'GetRange': {
        const start = Number(a),
          size = Number(b);
        if (start < 0 || size < 0) return fail('ArgumentOutOfRangeException', 'Intervalo negativo.');
        if (start + size > items.length) return fail('ArgumentException', 'Intervalo fora da lista.');
        yield* work(Math.max(1, size));
        allocate(size + 1);
        return sequence(receiver.type, items.slice(start, start + size).map(copy));
      }
      case 'AddRange':
      case 'UnionWith': {
        const added = [...others()];
        yield* work(Math.max(1, added.length));
        for (const item of added)
          if (name === 'AddRange' || !inside(items, item)) {
            grow(items.length);
            items.push(copy(item));
            receiver.version++;
          }
        return null;
      }
      case 'IntersectWith':
      case 'ExceptWith': {
        const other = [...others()];
        yield* work(Math.max(1, items.length + other.length));
        receiver.items = items.filter((item) => inside(other, item) === (name === 'IntersectWith'));
        return null;
      }
      case 'SetEquals':
      case 'IsSubsetOf':
      case 'IsSupersetOf':
      case 'Overlaps': {
        const other = others();
        yield* work(Math.max(1, items.length + other.length));
        const subset = items.every((item) => inside(other, item)),
          superset = other.every((item) => inside(items, item));
        if (name === 'Overlaps') return other.some((item) => inside(items, item));
        return name === 'SetEquals' ? subset && superset : name === 'IsSubsetOf' ? subset : superset;
      }
      case 'RemoveAll':
      case 'FindAll':
      case 'FindIndex':
      case 'Exists':
      case 'Find':
      case 'ForEach': {
        const kept: Value[] = [],
          found: Value[] = [],
          { version } = receiver;
        safeRef(a);
        for (const [i, item] of [...items].entries()) {
          yield* work();
          const hit = yield* invokeItem(item);
          if (name === 'ForEach' && version !== receiver.version)
            return fail('InvalidOperationException', 'Coleção mudou durante ForEach.');
          (hit === true ? found : kept).push(item);
          if (hit !== true) continue;
          if (name === 'FindIndex') return BigInt(i);
          if (name === 'Exists') return true;
          if (name === 'Find') return copy(item);
        }
        if (name === 'RemoveAll') {
          receiver.items = kept;
          if (found.length) receiver.version++;
          return BigInt(found.length);
        }
        if (name === 'FindAll') {
          allocate(found.length + 1);
          return sequence(receiver.type, found.map(copy));
        }
        return name === 'FindIndex'
          ? -1n
          : name === 'Exists'
            ? false
            : name === 'Find'
              ? defaultValue(elem)
              : null;
      }
      case 'TryDequeue':
      case 'TryPop':
      case 'TryPeek': {
        yield* work();
        const last = head(receiver.type) === 'Stack',
          found = last ? items.at(-1) : items[0],
          [first = elem, second] = genericArgs(receiver.type);
        const pair = second && object(found ?? null) ? (found as Ref & { kind: 'array' }).items : null;
        write(0, found === undefined ? defaultValue(first) : pair ? pair[0]! : found);
        if (second) write(1, pair ? pair[1]! : defaultValue(second));
        if (found === undefined) return false;
        if (name !== 'TryPeek') {
          receiver.version++;
          if (last) items.pop();
          else items.shift();
        }
        return true;
      }
    }
    return undefined;
  }
  function* sortedBy(items: readonly Value[], type: string, order: Value): Work<Value[]> {
    try {
      return yield* sorted(items, type, order);
    } catch (error) {
      if (!(error instanceof Raised)) throw error;
      const { text: message } = error.value as Ref & { kind: 'error' };
      throw new Raised({
        kind: 'error',
        type: 'InvalidOperationException',
        text: `A comparação falhou: ${message}`,
        inner: error.value,
        fields: new Map(),
      });
    }
  }

  const parameters = (method: Method, args: Arg[]): Scope =>
    new Map<Local, Cell>(
      method.params.map((param, i) => {
        const arg = args[i];
        return [param, param.mode && arg instanceof Alias ? arg.cell : { value: plain(arg) }];
      }),
    );
  function checkFrame() {
    if (frames.length >= LIMITS.frames) throw new HostError('Limite de profundidade C# excedido.');
  }
  function* invoke(method: Method, owner: Decl, receiver: Value, args: Arg[]): Work<Value> {
    checkFrame();
    if (!host.recursion?.() && frames.some((frame) => frame.method === method))
      throw new HostError('Conhecimento de recursão bloqueado.');
    const locals = parameters(method, args);
    if (method.modifiers.includes('static')) receiver = null;
    else if (receiver === null) return fail('NullReferenceException', 'Método de instância em null.');
    const result = normalized(method.result);
    frames.push({ owner, method, result, receiver, scopes: [locals], pos: method, callLine: pos.line });
    stats.userCalls++;
    probe?.enter?.(method.name, method.line);
    try {
      const flow = yield* statement(method.body, false);
      return flow?.tag === 'return' ? flow.value : null;
    } catch (error) {
      errors ??= stack();
      throw error;
    } finally {
      probe?.leave?.(method.name);
      frames.pop();
    }
  }
  function* scoped(body: () => Work<Flow>): Work<Flow> {
    const scope = frame().scopes;
    scope.push(new Map());
    try {
      return yield* body();
    } finally {
      scope.pop();
    }
  }
  function* list(body: Stmt[], checked: boolean): Work<Flow> {
    for (const item of body)
      if (item.tag === 'function') {
        const scopes = frame().scopes;
        allocate(1);
        scopes.at(-1)!.set(item.slot, {
          value: {
            kind: 'closure',
            type: model.slots.get(item.slot)!,
            code: item.method,
            capture: [...scopes],
            receiver: frame().receiver,
          },
        });
      }
    for (const item of body) {
      const flow = yield* statement(item, checked);
      if (flow) return flow;
    }
  }
  function* loop(
    stmt: Extract<Stmt, { tag: 'for' | 'foreach' | 'while' | 'do' }>,
    checked: boolean,
  ): Work<Flow> {
    if (stmt.tag === 'foreach') {
      const value = safeRef(yield* expression(stmt.source, checked)),
        entries = value.kind === 'map' ? [...value.entries] : [],
        source = value.kind === 'array' ? value.items : [...elements(value)];
      const watched = value.kind === 'sequence' ? (value.origin ?? value) : value,
        version = 'version' in watched ? watched.version : 0;
      const changed = () => 'version' in watched && watched.version !== version;
      const sourceType = type(stmt.source),
        args = genericArgs(value.type),
        item =
          component(sourceType) ??
          (sourceType === 'string'
            ? 'char'
            : value.kind === 'map'
              ? `KeyValuePair<${args.join(',')}>`
              : genericArgs(sourceType)[head(sourceType) === 'ValueCollection' ? 1 : 0]!);
      const { length } = source;
      for (let i = 0; i < length; i++) {
        if (changed()) return fail('InvalidOperationException', 'Coleção mudou durante foreach.');
        // Remove de Dictionary e HashSet não invalida o foreach do .NET: o item removido só deixa de aparecer.
        if (value.kind === 'map' && !value.entries.includes(entries[i]!)) continue;
        if (head(value.type) === 'HashSet' && 'items' in value && !value.items.includes(source[i]!)) continue;
        yield* work();
        const flow = yield* scoped(function* () {
          frame()
            .scopes.at(-1)!
            .set(stmt.slot, { value: convert(source[i]!, item, model.slots.get(stmt.slot)!) });
          return yield* statement(stmt.body, checked);
        });
        if (flow?.tag === 'return') return flow;
        if (flow?.tag === 'break') return;
      }
      if (changed()) return fail('InvalidOperationException', 'Coleção mudou durante foreach.');
      return;
    }
    if (stmt.tag === 'for') yield* list(stmt.init, checked);
    let first = stmt.tag === 'do';
    while (first || !stmt.test || (yield* expression(stmt.test, checked)) === true) {
      first = false;
      pos = stmt;
      yield* work();
      const flow = yield* scoped(() => statement(stmt.body, checked));
      if (flow?.tag === 'return') return flow;
      if (flow?.tag === 'break') return;
      if (stmt.tag === 'for') for (const update of stmt.updates) yield* expression(update, checked);
    }
  }
  function* statement(stmt: Stmt, checked: boolean): Work<Flow> {
    pos = frame().pos = stmt;
    if (stmt.tag !== 'block') {
      if (probe?.before(stmt.line, stmt.column, frames.length))
        yield { line: stmt.line, column: stmt.column, ticks: 0, pause: true };
      yield* work();
    }
    switch (stmt.tag) {
      case 'empty':
      case 'function':
        return;
      case 'block':
        return yield* scoped(() => list(stmt.body, checked));
      case 'local':
        for (const slot of stmt.slots) {
          const wanted = model.slots.get(slot)!;
          frame()
            .scopes.at(-1)!
            .set(slot, {
              value: slot.init
                ? convert(yield* expression(slot.init, checked), type(slot.init), wanted, checked)
                : defaultValue(wanted),
            });
        }
        return;
      case 'expr':
        yield* expression(stmt.expr, checked);
        return;
      case 'if': {
        const branch = (yield* expression(stmt.test, checked)) === true ? stmt.yes : stmt.no;
        return branch ? yield* scoped(() => statement(branch, checked)) : undefined;
      }
      case 'while':
      case 'do':
      case 'for':
      case 'foreach':
        return yield* scoped(() => loop(stmt, checked));
      case 'return':
        return {
          tag: 'return',
          value: stmt.value
            ? convert(yield* expression(stmt.value, checked), type(stmt.value), frame().result, checked)
            : null,
        };
      case 'break':
      case 'continue':
        return { tag: stmt.tag };
      case 'checked':
        return yield* statement(stmt.body, stmt.active);
      case 'switch': {
        const current = yield* expression(stmt.value, checked);
        let body: Stmt[] | undefined, fallback: Stmt[] | undefined;
        for (const section of stmt.sections)
          for (const label of section.labels) {
            if (!label) fallback = section.body;
            else if (eq(current, convert(yield* expression(label, checked), type(label), type(stmt.value))))
              body ??= section.body;
          }
        if (!body && !fallback) return;
        const flow = yield* scoped(() => list(body ?? fallback!, checked));
        return flow?.tag === 'break' ? undefined : flow;
      }
      case 'throw': {
        const value = stmt.value ? yield* expression(stmt.value, checked) : caught;
        if (!object(value)) return fail('NullReferenceException', 'throw null.');
        throw new Raised(value);
      }
      case 'try': {
        let flow: Flow, error: Raised | undefined;
        try {
          try {
            flow = yield* statement(stmt.body, checked);
          } catch (problem) {
            if (!(problem instanceof Raised)) throw problem;
            let handler: (typeof stmt.handlers)[number] | undefined;
            for (const candidate of stmt.handlers) {
              if (!model.canAssign(problem.value.type, normalized(candidate.type))) continue;
              if (candidate.filter && !(yield* accepted(candidate, problem.value, checked))) continue;
              handler = candidate;
              break;
            }
            if (!handler) throw problem;
            errors = undefined;
            const before = caught;
            caught = problem.value;
            try {
              flow = yield* scoped(function* () {
                if (handler.slot) frame().scopes.at(-1)!.set(handler.slot, { value: problem.value });
                return yield* statement(handler.body, checked);
              });
            } finally {
              caught = before;
            }
          }
        } catch (problem) {
          if (!(problem instanceof Raised)) throw problem;
          error = problem;
        }
        if (stmt.cleanup) yield* statement(stmt.cleanup, checked);
        if (error) throw error;
        return flow;
      }
    }
  }

  /** Avalia `when`. Uma exceção dentro do filtro conta como falso, como no .NET. */
  function* accepted(
    handler: { slot: Local | null; filter: Expr | null },
    value: Ref,
    checked: boolean,
  ): Work<boolean> {
    const { scopes } = frame();
    scopes.push(new Map(handler.slot ? [[handler.slot, { value }]] : []));
    try {
      return (yield* expression(handler.filter!, checked)) === true;
    } catch (error) {
      if (error instanceof Raised) return false;
      throw error;
    } finally {
      scopes.pop();
    }
  }

  function* script(): Work<void> {
    frames.push({
      owner: model.entryOwner,
      method: null,
      result: 'void',
      receiver: null,
      scopes: [new Map()],
      pos: start,
      callLine: 1,
    });
    try {
      if (model.entry && model.entryOwner) {
        yield* staticInit(model.entryOwner);
        const args: Value[] = model.entry.params.length
          ? [{ kind: 'array', type: 'string[]', shape: [0], items: [] }]
          : [];
        yield* invoke(model.entry, model.entryOwner, null, args);
      } else yield* list(model.unit.top, false);
      yield* flush();
      if (pendingText) host.print(pendingText);
    } finally {
      frames.pop();
    }
  }
  const stack = (): FrameView[] =>
    frames.map((item) => ({
      fn: item.method?.name ?? '<C#>',
      line: item.pos.line,
      callLine: item.callLine,
      args: [],
    }));
  function visible(frame: Frame) {
    const visible = new Map<string, Value>();
    for (const layer of frame.scopes) for (const [local, cell] of layer) visible.set(local.name, cell.value);
    for (const [field, cell] of statics)
      if (frame.owner?.members.includes(field)) visible.set(field.name, cell.value);
    return visible;
  }
  function release() {
    frames.length = 0;
    statics.clear();
    initialized.clear();
    interned.clear();
    caught = null;
    pendingText = '';
    probe = null;
  }
  const generator = script();
  return {
    stats,
    next() {
      if (cancelled) return { done: true, value: undefined };
      try {
        return generator.next();
      } catch (error) {
        errors ??= stack();
        release();
        cancelled = true;
        if (error instanceof Raised)
          return reject(pos, `${error.value.type}: ${display(error.value)}`, 'runtime');
        if (error instanceof HostError) return reject(pos, error.message, 'runtime');
        throw error;
      }
    },
    cancel() {
      cancelled = true;
      probe = null;
      generator.return(undefined);
      release();
    },
    setMeter(value) {
      meter = value;
    },
    setProbe(value) {
      probe = value;
    },
    depth: () => frames.length,
    stack,
    errorStack: () => errors ?? stack(),
    callNames: () => stack().map((item) => item.fn),
    inspect: () =>
      frames.map((frame) => ({
        name: frame.method?.name ?? '<C#>',
        vars: [...visible(frame)].slice(0, 40).map(([name, value]) => [name, inspectCSharp(value).text]),
      })),
    frameValues(index) {
      return (
        frames[index] &&
        [...visible(frames[index])].slice(0, 40).map(([name, value]) => [name, inspectCSharp(value)])
      );
    },
    result(name) {
      for (const [field, cell] of statics)
        if (field.name === name) return encode(cell.value, normalized(field.type), { nodes: 0 });
      return undefined;
    },
    storedPositions() {
      const found = new Set<string>();
      const check = (value: Value) => {
        if (object(value) && value.kind === 'array' && value.type === 'int[]' && value.items.length === 2)
          found.add(value.items.join(','));
      };
      for (const frame of frames)
        for (const scope of frame.scopes) for (const cell of scope.values()) check(cell.value);
      return found;
    },
    observe(node, budget) {
      if (!frames.length) throw new HostError('Sem escopo C# ativo.');
      const vars = visible(frame());
      const evaluate = (expr: Expr): Value => {
        if (--budget < 0) throw new HostError('Orçamento de Watch excedido.');
        if (expr.tag === 'literal') {
          const value = literal(expr).value;
          return typeof value === 'string' ? { kind: 'string', type: 'string', text: value } : value;
        }
        if (expr.tag === 'name' && vars.has(expr.name)) return vars.get(expr.name)!;
        if (expr.tag === 'binary') {
          const a = evaluate(expr.left);
          if (expr.op === '&&') return a === true && evaluate(expr.right) === true;
          if (expr.op === '||') return a === true || evaluate(expr.right) === true;
          const b = evaluate(expr.right),
            infer = (v: Value) =>
              typeof v === 'number'
                ? 'double'
                : typeof v === 'bigint'
                  ? 'long'
                  : typeof v === 'boolean'
                    ? 'bool'
                    : object(v)
                      ? v.type
                      : 'null';
          if (expr.op === '+' && (infer(a) === 'string' || infer(b) === 'string'))
            return { kind: 'string', type: 'string', text: (display(a) + display(b)).slice(0, LIMITS.text) };
          return operation(expr, expr.op, a, b, infer(a), infer(b), false);
        }
        if (expr.tag === 'conditional') return evaluate(evaluate(expr.test) === true ? expr.yes : expr.no);
        throw new HostError('Watch C# aceita apenas leitura de locais, literais e operadores sem efeitos.');
      };
      return evaluate(node);
    },
  };
}
