/** Verificador estático do C do jogo: tipos, escopos, conversões implícitas e conhecimento. */
import type { JavaHostSignature, ValidationContext } from '../runtime';
import type {
  Declaration,
  Declarator,
  Expr,
  Func,
  FuncDef,
  Init,
  InitAction,
  Pos,
  Ref,
  Specs,
  Stmt,
  TypeName,
  Unit,
  Var,
  VarDecl,
} from './ast';
import {
  apiCType,
  cOutResult,
  DIRECTIONS,
  dungeonTypes,
  FALLBACK,
  HEADER_TYPEDEFS,
  LIBRARY,
  LIBRARY_OUTSIDE,
  type DungeonTypes,
  type LibSig,
} from './headers';
import { syntaxError } from './lexer';
import { parseC } from './parser';
import { FormatError, parseFormat } from './format';
import {
  arr,
  isArith,
  isComplete,
  isFloat,
  isInt,
  isPtr,
  isScalar,
  isVoidPtr,
  layout,
  MAX,
  MIN,
  newRecord,
  promote,
  ptr,
  same,
  signed,
  sizeOf,
  T,
  typeString,
  unqual,
  usual,
  withConst,
  wrap,
  type CType,
  type EnumDef,
} from './types';

type Scope = Map<string, Ref | { k: 'type'; type: CType }>;
type FuncType = Extract<CType, { k: 'func' }>;

export interface Model {
  unit: Unit;
  source: string;
  funcs: Map<string, Func>;
  main: Func;
  /** Globais e statics locais na ordem de declaração. */
  globals: Var[];
  syntax: string[];
  functions: string[];
  dungeon: DungeonTypes;
}

function fail(at: { line: number; column: number }, message: string, kind = 'syntax'): never {
  return syntaxError(message, at.line, at.column, kind);
}
const show = (t: CType) => typeString(t);
let varIds = 0;

/** Nomes de typedef conhecidos pelo parser antes da verificação. */
function typedefNames(d: DungeonTypes): string[] {
  return [...d.typedefs.keys(), ...Object.keys(HEADER_TYPEDEFS)];
}

export function checkC(source: string, context: ValidationContext): Model {
  const signatures: Record<string, readonly JavaHostSignature[]> = {
    ...FALLBACK,
    ...(context.javaSignatures ?? {}),
  };
  // Catálogos citados por assinaturas mas ausentes do contexto viram enums vazios.
  const namespaces: Record<string, readonly string[]> = { ...context.namespaces };
  for (const list of Object.values(signatures))
    for (const sig of list)
      for (const j of [...sig.params, sig.result]) {
        const base = j.replace(/\[\]/g, '');
        if (/^[A-Z]/.test(base) && !/^(String|Object|Integer|Long|Double|Boolean|Map<.*)$/.test(base)) {
          const ns = base === 'DungeonObject' ? 'Object' : base;
          if (ns !== 'Direction' && !Object.hasOwn(namespaces, ns)) namespaces[ns] = [];
        }
      }
  const d = dungeonTypes(namespaces);
  const unit = parseC(source, { typedefs: typedefNames(d) });
  const headers = unit.headers;
  const model: Model = {
    unit,
    source,
    funcs: new Map(),
    main: null!,
    globals: [],
    syntax: [],
    functions: [],
    dungeon: d,
  };
  const seenSyntax = new Set<string>(),
    usedOps = new Set<string>();
  /** Nós do cabeçalho `for (int i = a; i < b; i++)`: fazem parte do laço, como o range() do Python. */
  const counting = new Set<Pos>();
  const enable = (at: Pos, what: string) => {
    if (counting.has(at)) return;
    seenSyntax.add(what);
    if (!context.unlockedSyntax.includes(what))
      fail(at, `Conhecimento bloqueado para ${what} em C.`, 'locked');
  };
  const permit = (at: Pos, name: string) => {
    usedOps.add(name);
    if (!context.unlockedFunctions.includes(name)) fail(at, `A operação ${name}() está bloqueada.`, 'locked');
  };

  // ---------- escopos ----------
  const dungeonScope: Scope = new Map();
  for (const [name, type] of d.typedefs) dungeonScope.set(name, { k: 'type', type });
  for (const [name, type] of Object.entries(HEADER_TYPEDEFS))
    if (type.header === 'base' || headers.has(type.header))
      dungeonScope.set(name, { k: 'type', type: type.type });
  for (const [name, e] of d.enumerators) {
    if (e.ns === 'Direction' && !context.constants.includes(e.member)) continue;
    dungeonScope.set(name, { k: 'const', value: e.value });
  }
  const enumeratorType = new Map<string, CType>([...d.enumerators].map(([n, e]) => [n, e.type]));
  const hostNames = new Set(
    [...context.knownFunctions, ...Object.keys(FALLBACK)].filter((n) => signatures[n]),
  );
  for (const name of hostNames) dungeonScope.set(name, { k: 'host', name });
  for (const name of Object.keys(d.constructors)) dungeonScope.set(name, { k: 'lib', name });
  for (const [name, sig] of Object.entries(LIBRARY))
    if (headers.has(sig.header)) dungeonScope.set(name, { k: 'lib', name });
  if (headers.has('assert.h')) dungeonScope.set('assert', { k: 'lib', name: 'assert' });
  const libSig = (name: string): LibSig => LIBRARY[name] ?? d.constructors[name]!;

  const scopes: Scope[] = [dungeonScope, new Map()];
  const tagScopes: Map<string, CType>[] = [new Map()];
  const enumTypeOfConst = new Map<string, CType>();
  const lookup = (name: string) => {
    for (let k = scopes.length - 1; k >= 0; k--) {
      const r = scopes[k]!.get(name);
      if (r) return r;
    }
    return undefined;
  };
  const declare = (name: string, ref: Ref | { k: 'type'; type: CType }, at: Pos) => {
    const scope = scopes.at(-1)!;
    const prior = scope.get(name);
    if (prior) fail(at, `${name} redeclarado neste escopo.`);
    const outer = dungeonScope.get(name);
    if (outer && (outer.k === 'host' || outer.k === 'lib') && scopes.length === 2)
      fail(at, `${name} já é um nome da API do jogo ou da biblioteca; escolha outro nome.`);
    scope.set(name, ref);
  };
  const push = () => {
    scopes.push(new Map());
    tagScopes.push(new Map());
  };
  const pop = () => {
    scopes.pop();
    tagScopes.pop();
  };
  const findTag = (tag: string) => {
    for (let k = tagScopes.length - 1; k >= 0; k--) {
      const t = tagScopes[k]!.get(tag);
      if (t) return t;
    }
    return undefined;
  };

  // ---------- tipos ----------
  function baseType(specs: Specs): CType {
    let t: CType;
    if (specs.typedefName) {
      const r = lookup(specs.typedefName);
      if (r?.k !== 'type') {
        const td = HEADER_TYPEDEFS[specs.typedefName];
        if (td && td.header !== 'base') fail(specs, `${specs.typedefName} requer #include <${td.header}>.`);
        return fail(specs, `Tipo desconhecido ${specs.typedefName}.`);
      }
      t = r.type;
    } else if (specs.record) t = recordType(specs.record);
    else if (specs.enumSpec) t = enumType(specs.enumSpec);
    else t = wordsType(specs);
    return specs.isConst ? withConst(t) : t;
  }
  function wordsType(specs: Specs): CType {
    const w = specs.words;
    const n = (x: string) => w.filter((y) => y === x).length;
    const longs = n('long');
    if (w.some((x) => n(x) > 1 && x !== 'long') || longs > 2)
      fail(specs, `Combinação de tipo inválida: ${w.join(' ')}.`);
    const uns = n('unsigned') > 0,
      sig = n('signed') > 0;
    if (uns && sig) fail(specs, 'signed e unsigned juntos.');
    const only = (...allowed: string[]) => {
      if (w.some((x) => !allowed.includes(x))) fail(specs, `Combinação de tipo inválida: ${w.join(' ')}.`);
    };
    if (n('void')) return (only('void'), T.void);
    if (n('_Bool')) return (only('_Bool'), T.bool);
    if (n('float')) return (only('float'), T.float);
    if (n('double')) {
      if (longs) fail(specs, 'long double está fora do perfil C do jogo.', 'unsupported');
      return (only('double'), T.double);
    }
    if (n('char')) {
      only('char', 'signed', 'unsigned');
      return uns ? T.uchar : sig ? T.schar : T.char;
    }
    if (n('short')) {
      only('short', 'int', 'signed', 'unsigned');
      return uns ? T.ushort : T.short;
    }
    only('long', 'int', 'signed', 'unsigned');
    if (longs === 2) return uns ? T.ullong : T.llong;
    if (longs === 1) return uns ? T.ulong : T.long;
    return uns ? T.uint : T.int;
  }
  function recordType(r: NonNullable<Specs['record']>): CType {
    const kind = r.union ? 'union' : 'struct';
    if (!r.fields) {
      const found = r.tag ? findTag(r.tag) : undefined;
      if (found) {
        if (found.k !== 'record' || found.def.union !== r.union) fail(r.pos, `${r.tag} não é ${kind}.`);
        return found;
      }
      const t: CType = { k: 'record', def: newRecord(r.tag, r.union) };
      tagScopes.at(-1)!.set(r.tag!, t);
      return t;
    }
    enable(r.pos, 'tuple');
    let t = r.tag ? tagScopes.at(-1)!.get(r.tag) : undefined;
    if (t && (t.k !== 'record' || t.def.union !== r.union || t.def.fields))
      fail(r.pos, `${kind} ${r.tag} redefinida.`);
    if (!t) {
      t = { k: 'record', def: newRecord(r.tag, r.union) };
      if (r.tag) tagScopes.at(-1)!.set(r.tag, t);
    }
    const def = (t as { def: Parameters<typeof layout>[0] }).def;
    const names = new Set<string>();
    const fields = r.fields.map((f) => {
      const ft = declType(baseType(f.specs), f.decl, false);
      const name = f.decl.name!;
      if (names.has(name)) fail(f.decl, `Campo ${name} repetido.`);
      names.add(name);
      if (ft.k === 'func') fail(f.decl, `Campo ${name} não pode ser função; use ponteiro de função.`);
      if (!isComplete(ft)) {
        if (ft.k === 'array' && ft.len === null)
          fail(f.decl, 'Membro de array flexível está fora do perfil C do jogo.', 'unsupported');
        fail(f.decl, `Campo ${name} tem tipo incompleto ${show(ft)}.`);
      }
      return { name, type: ft };
    });
    if (!fields.length) fail(r.pos, `${kind} sem campos.`);
    layout(def, fields);
    return t;
  }
  function enumType(e: NonNullable<Specs['enumSpec']>): CType {
    if (!e.members) {
      const found = e.tag ? findTag(e.tag) : undefined;
      if (!found || found.k !== 'enum')
        return fail(e.pos, `enum ${e.tag} não declarado (enums incompletos não existem em C).`);
      return found;
    }
    enable(e.pos, 'def');
    if (e.tag && tagScopes.at(-1)!.get(e.tag)) fail(e.pos, `enum ${e.tag} redefinido.`);
    const def: EnumDef = { tag: e.tag, members: e.members.map((m) => m.name) };
    const t: CType = { k: 'enum', def };
    if (e.tag) tagScopes.at(-1)!.set(e.tag, t);
    let next = 0n;
    for (const m of e.members) {
      if (m.value) {
        const x = rv(m.value);
        if (x.cv === undefined || !isInt(x.t!))
          fail(m.value, `O valor de ${m.name} precisa ser constante inteira.`);
        next = x.cv;
      }
      if (next < MIN(T.int) || next > MAX(T.int)) fail(m.pos, `Valor de ${m.name} não cabe em int.`);
      declare(m.name, { k: 'const', value: next }, m.pos);
      enumTypeOfConst.set(m.name, t);
      next++;
    }
    return t;
  }
  /** Aplica as derivações do declarador; `param` ajusta arrays e funções para ponteiros. */
  function declType(base: CType, decl: Declarator, param: boolean): CType {
    let t = base;
    for (const op of decl.ops) {
      if (op.k === 'ptr') {
        if (t.k === 'array' || t.k === 'record' || t.k === 'int') void 0;
        t = ptr(t);
        if (op.isConst) t = withConst(t);
        enable(decl, 'list');
      } else if (op.k === 'array') {
        if (t.k === 'func') fail(decl, 'Array de funções não existe; use array de ponteiros de função.');
        if (!isComplete(t)) fail(decl, `Array de tipo incompleto ${show(t)}.`);
        let len: number | null = null;
        if (op.len) {
          const x = rv(op.len);
          if (!isInt(x.t!)) fail(op.len, 'Tamanho de array precisa ser inteiro.');
          if (x.cv === undefined)
            fail(
              op.len,
              'Arrays de tamanho variável (VLA) estão fora do perfil; use uma constante (enum ou #define).',
              'unsupported',
            );
          if (x.cv <= 0n) fail(op.len, 'Tamanho de array precisa ser positivo.');
          if (x.cv * BigInt(Math.max(sizeOf(t), 1)) > 1_048_576n)
            fail(op.len, 'Array grande demais (limite de 1 MiB).');
          len = Number(x.cv);
        }
        t = { k: 'array', of: t, len, ...(t.const && { const: true as const }) };
        enable(decl, 'list');
      } else {
        if (t.k === 'array' || t.k === 'func') fail(decl, 'Função não pode devolver array nem função.');
        push();
        const params = op.params.map((p) => {
          const pt = declType(baseType(p.specs), p.decl, true);
          if (pt.k === 'void') fail(p.pos, 'void só pode aparecer sozinho na lista de parâmetros.');
          return pt;
        });
        pop();
        t = { k: 'func', ret: t, params, variadic: op.variadic, proto: op.proto };
      }
    }
    if (param) {
      if (t.k === 'array') t = ptr(t.of);
      else if (t.k === 'func') t = ptr(t);
    }
    return t;
  }
  const typeName = (tn: TypeName) => declType(baseType(tn.specs), tn.decl, false);

  // ---------- expressões ----------
  const strip = (e: Expr): Expr => (e.tag === 'paren' ? strip(e.x) : e);
  const isNull = (e: Expr): boolean => {
    const x = strip(e);
    if (x.cv === 0n && isInt(x.t!)) return true;
    if ((x.tag === 'cast' || x.tag === 'conv') && isVoidPtr(x.t!)) return isNull(x.x);
    return false;
  };
  const conv = (e: Expr, to: CType): Expr => {
    const t = unqual(to);
    if (same(e.t!, t, true)) return e;
    const out: Expr = { tag: 'conv', x: e, t, line: e.line, column: e.column, start: e.start, end: e.end };
    if (e.cv !== undefined && isInt(t)) out.cv = wrap(t, e.cv);
    return out;
  };
  /** Valor (rvalue): decai arrays e funções em ponteiros e tira qualificadores. */
  function rv(e: Expr): Expr {
    check(e);
    const t = e.t!;
    if (t.k === 'array' || t.k === 'func') {
      const to = t.k === 'array' ? ptr(t.of) : ptr(t);
      return { tag: 'decay', x: e, t: to, line: e.line, column: e.column, start: e.start, end: e.end };
    }
    if (t.const) e.t = unqual(t);
    return e;
  }
  /** Conversão como por atribuição (C11 6.5.16.1). */
  function assignTo(e: Expr, to: CType, what: string): Expr {
    const from = e.t!;
    const t = unqual(to);
    if (isArith(t) && isArith(from)) return conv(e, t);
    if (t.k === 'int' && t.name === 'bool' && isPtr(from)) return conv(e, t);
    if (t.k === 'record' && from.k === 'record' && t.def === from.def) return e;
    if (isPtr(t)) {
      if (isNull(e)) return conv(e, t);
      if (isPtr(from)) {
        const a = (t as { to: CType }).to,
          b = (from as { to: CType }).to;
        if (b.const && !a.const) fail(e, `${what}: descartar const de ${show(from)} exige cast.`);
        if (
          same(unqual(a), unqual(b)) ||
          (a.k === 'void' && b.k !== 'func') ||
          (b.k === 'void' && a.k !== 'func')
        )
          return conv(e, t);
        return fail(e, `${what}: ${show(from)} não é compatível com ${show(t)}.`);
      }
      if (isInt(from)) fail(e, `${what}: inteiro não vira ponteiro sem cast (só a constante 0 ou NULL).`);
    }
    return fail(e, `${what}: esperava ${show(t)}, recebeu ${show(from)}.`);
  }
  const needLvalue = (e: Expr, what: string) => {
    if (!e.lv) fail(e, `${what} precisa de uma variável ou posição de memória.`);
    const t = e.t!;
    if (t.k === 'array') fail(e, `Arrays não podem ser atribuídos; copie elemento a elemento ou use memcpy.`);
    if (t.const) fail(e, `${what}: o objeto é const.`);
    if (t.k === 'record' && t.def.fields?.some((f) => f.type.const))
      fail(e, `${what}: a struct tem campo const.`);
  };
  const markMemory = (e: Expr) => {
    const x = strip(e);
    if (x.tag === 'ident' && x.ref?.k === 'var') x.ref.v.memory = true;
  };
  const fold = (e: Expr, value: bigint | undefined) => {
    if (value !== undefined && isInt(e.t!) && value >= MIN(e.t!) && value <= MAX(e.t!)) e.cv = value;
  };
  const isLiteralNumber = (e: Expr) => {
    const x = strip(e);
    return x.tag === 'int' || x.tag === 'float' || x.tag === 'char';
  };

  function intLiteral(e: Extract<Expr, { tag: 'int' }>) {
    const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|[0-9]+)([uUlL]*)$/.exec(e.raw);
    if (!m) return fail(e, `Número inválido ${e.raw}.`);
    const [, digits, suffix] = m as unknown as [string, string, string];
    if (/^0[bB]/.test(digits)) return fail(e, 'Literais binários (0b) não são C11.', 'unsupported');
    const s = suffix.toLowerCase();
    if (!['', 'u', 'l', 'ul', 'lu', 'll', 'ull', 'llu'].includes(s) || /lL|Ll/.test(suffix))
      return fail(e, `Sufixo inválido em ${e.raw}.`);
    const octal = digits.length > 1 && digits[0] === '0' && !/^0[xX]/.test(digits);
    if (octal && /[89]/.test(digits)) return fail(e, `Dígito inválido em octal ${e.raw}.`);
    const value = octal ? BigInt('0o' + digits.slice(1)) : BigInt(digits);
    const decimal = !octal && !/^0[xX]/.test(digits);
    const u = s.includes('u'),
      l = s.replace('u', '');
    const candidates: CType[] =
      l === 'll'
        ? u
          ? [T.ullong]
          : decimal
            ? [T.llong]
            : [T.llong, T.ullong]
        : l === 'l'
          ? u
            ? [T.ulong, T.ullong]
            : decimal
              ? [T.long, T.llong]
              : [T.long, T.ulong, T.llong, T.ullong]
          : u
            ? [T.uint, T.ulong, T.ullong]
            : decimal
              ? [T.int, T.long, T.llong]
              : [T.int, T.uint, T.long, T.ulong, T.llong, T.ullong];
    const t = candidates.find((c) => value <= MAX(c));
    if (!t) return fail(e, `Constante ${e.raw} grande demais para qualquer inteiro.`);
    e.t = t;
    e.value = value;
    e.cv = value;
  }

  function check(e: Expr): Expr {
    if (e.t) return e;
    switch (e.tag) {
      case 'int':
        intLiteral(e);
        break;
      case 'float': {
        let raw = e.raw;
        if (/[lL]$/.test(raw)) fail(e, 'long double está fora do perfil C do jogo.', 'unsupported');
        const f = /[fF]$/.test(raw);
        if (f) raw = raw.slice(0, -1);
        const v = Number(raw);
        if (Number.isNaN(v) || !/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(raw))
          fail(e, `Número inválido ${e.raw}.`);
        e.value = f ? Math.fround(v) : v;
        e.t = f ? T.float : T.double;
        break;
      }
      case 'char':
        e.t = T.int;
        e.cv = BigInt(e.value > 127 ? e.value - 256 : e.value);
        break;
      case 'str':
        e.t = arr(T.char, e.bytes.length + 1);
        e.lv = true;
        break;
      case 'ident': {
        const r = lookup(e.name);
        if (!r) {
          if (LIBRARY[e.name]) fail(e, `${e.name}() requer #include <${LIBRARY[e.name]!.header}>.`);
          if (e.name === 'assert') fail(e, 'assert requer #include <assert.h>.');
          if (Object.hasOwn(LIBRARY_OUTSIDE, e.name)) fail(e, LIBRARY_OUTSIDE[e.name]!, 'unsupported');
          if (signatures[e.name] && !hostNames.has(e.name))
            fail(e, `Operação ${e.name} não existe no jogo.`, 'unknown-name');
          if (DIRECTIONS.some((dir) => dir.toUpperCase() === e.name))
            fail(e, `A constante ${e.name} ainda está bloqueada.`, 'locked');
          if (['true', 'false', 'bool'].includes(e.name)) void 0;
          return fail(e, `${e.name} não foi declarado.`, 'unknown-name');
        }
        if (r.k === 'type') return fail(e, `${e.name} é um tipo, não um valor.`);
        e.ref = r;
        if (r.k === 'var') {
          e.t = r.v.type;
          e.lv = true;
        } else if (r.k === 'func') e.t = r.f.type;
        else if (r.k === 'const') {
          e.t = T.int;
          e.cv = r.value;
        } else if (r.k === 'lib') fail(e, `${e.name} é função da biblioteca: chame-a com ().`, 'unsupported');
        else fail(e, `${e.name} é uma operação do jogo: chame-a com ().`);
        break;
      }
      case 'paren':
        check(e.x);
        e.t = e.x.t;
        e.lv = e.x.lv;
        if (e.x.cv !== undefined) e.cv = e.x.cv;
        break;
      case 'unary':
        unary(e);
        break;
      case 'incdec': {
        check(e.x);
        needLvalue(e.x, e.op);
        const t = e.x.t!;
        if (!isScalar(t)) fail(e, `${e.op} precisa de número ou ponteiro.`);
        if (isPtr(t) && !isComplete((t as { to: CType }).to))
          fail(e, `${e.op} em ponteiro para tipo incompleto.`);
        e.t = unqual(t);
        enable(e, 'math');
        break;
      }
      case 'binary':
        binary(e);
        break;
      case 'logical':
        e.l = rv(e.l);
        e.r = rv(e.r);
        if (!isScalar(e.l.t!) || !isScalar(e.r.t!)) fail(e, `${e.op} precisa de valores escalares.`);
        e.t = T.int;
        enable(e, 'bool');
        if (e.l.cv !== undefined && e.r.cv !== undefined)
          e.cv = BigInt(
            e.op === '&&' ? +(e.l.cv !== 0n && e.r.cv !== 0n) : +(e.l.cv !== 0n || e.r.cv !== 0n),
          );
        break;
      case 'assign':
        assign(e);
        break;
      case 'cond': {
        e.c = rv(e.c);
        if (!isScalar(e.c.t!)) fail(e.c, 'A condição do ?: precisa ser escalar.');
        e.a = rv(e.a);
        e.b = rv(e.b);
        const a = e.a.t!,
          b = e.b.t!;
        enable(e, 'if');
        if (isArith(a) && isArith(b)) {
          const t = usual(a, b);
          e.a = conv(e.a, t);
          e.b = conv(e.b, t);
          e.t = t;
          if (e.c.cv !== undefined && e.a.cv !== undefined && e.b.cv !== undefined)
            e.cv = e.c.cv !== 0n ? e.a.cv : e.b.cv;
        } else if (a.k === 'void' && b.k === 'void') e.t = T.void;
        else if (a.k === 'record' && b.k === 'record' && a.def === b.def) e.t = a;
        else if (isPtr(a) && isNull(e.b)) {
          e.b = conv(e.b, a);
          e.t = a;
        } else if (isPtr(b) && isNull(e.a)) {
          e.a = conv(e.a, b);
          e.t = b;
        } else if (isPtr(a) && isPtr(b)) {
          const pa = (a as { to: CType }).to,
            pb = (b as { to: CType }).to;
          const c = pa.const || pb.const;
          let to: CType;
          if (pa.k === 'void' || pb.k === 'void') to = T.void;
          else if (same(unqual(pa), unqual(pb))) to = unqual(pa);
          else return fail(e, `?: com ponteiros incompatíveis ${show(a)} e ${show(b)}.`);
          const t = ptr(c ? withConst(to) : to);
          e.a = conv(e.a, t);
          e.b = conv(e.b, t);
          e.t = t;
        } else fail(e, `?: com tipos incompatíveis ${show(a)} e ${show(b)}.`);
        break;
      }
      case 'comma':
        e.l = rv(e.l);
        e.r = rv(e.r);
        e.t = e.r.t;
        break;
      case 'call':
        call(e);
        break;
      case 'index': {
        e.x = rv(e.x);
        e.i = rv(e.i);
        if (isInt(e.x.t!) && isPtr(e.i.t!)) [e.x, e.i] = [e.i, e.x];
        if (!isPtr(e.x.t!)) fail(e, `${show(e.x.t!)} não pode ser indexado; use um array ou ponteiro.`);
        if (!isInt(e.i.t!)) fail(e.i, 'O índice precisa ser inteiro.');
        const to = (e.x.t as { to: CType }).to;
        if (!isComplete(to)) fail(e, `Índice em ponteiro para tipo incompleto ${show(to)}.`);
        e.t = to;
        e.lv = true;
        enable(e, 'list');
        break;
      }
      case 'member': {
        let rt: CType;
        if (e.arrow) {
          e.x = rv(e.x);
          const t = e.x.t!;
          if (!isPtr(t) || (t as { to: CType }).to.k !== 'record')
            fail(e, `-> precisa de ponteiro para struct; ${show(t)} não é.`);
          rt = (t as { to: CType }).to;
          e.lv = true;
        } else {
          check(e.x);
          rt = e.x.t!;
          if (rt.k !== 'record')
            fail(
              e,
              isPtr(rt) && (rt as { to: CType }).to.k === 'record'
                ? `Use -> para acessar ${e.name} por ponteiro.`
                : `${show(rt)} não é struct.`,
            );
          e.lv = e.x.lv;
        }
        const def = (rt as { def: { fields: { name: string; type: CType; offset: number }[] | null } }).def;
        if (!def.fields) fail(e, `${show(rt)} é incompleta.`);
        const field = def.fields!.find((f) => f.name === e.name);
        if (!field) return fail(e, `${show(unqual(rt))} não tem o campo ${e.name}.`);
        e.field = field;
        e.t = rt.const ? withConst(field.type) : field.type;
        enable(e, 'tuple');
        break;
      }
      case 'cast': {
        const to = typeName(e.type);
        e.x = rv(e.x);
        const from = e.x.t!;
        if (to.k === 'void') {
          e.t = T.void;
          break;
        }
        if (!isScalar(to)) fail(e, `Cast só converte valores escalares (não ${show(to)}).`);
        if (!isScalar(from)) fail(e, `Não dá para converter ${show(from)} com cast.`);
        if (isPtr(to) && isFloat(from)) fail(e, 'Ponto flutuante não vira ponteiro.');
        if (isFloat(to) && isPtr(from)) fail(e, 'Ponteiro não vira ponto flutuante.');
        if (isPtr(to) && isInt(from) && e.x.cv !== 0n)
          fail(
            e,
            'Converter inteiro em ponteiro está fora do perfil (memória virtual); só 0/NULL.',
            'unsupported',
          );
        if (isPtr(to) && isPtr(from)) {
          const a = (to as { to: CType }).to,
            b = (from as { to: CType }).to;
          if ((a.k === 'func') !== (b.k === 'func') && !isNull(e.x))
            fail(e, 'Converter ponteiro de função em ponteiro de dados está fora do perfil.', 'unsupported');
        }
        e.t = unqual(to);
        if (e.x.cv !== undefined && isInt(to)) e.cv = wrap(to, e.x.cv);
        break;
      }
      case 'sizeof': {
        let t: CType;
        if (e.type) t = typeName(e.type);
        else {
          check(e.x!);
          t = e.x!.t!;
        }
        if (t.k === 'func') fail(e, 'sizeof de função não existe.');
        if (!isComplete(t)) fail(e, `sizeof de tipo incompleto ${show(t)}.`);
        e.t = T.ulong;
        e.value = BigInt(sizeOf(t));
        e.cv = e.value;
        break;
      }
      case 'conv':
      case 'decay':
        break;
    }
    return e;
  }

  function unary(e: Extract<Expr, { tag: 'unary' }>) {
    if (e.op === '&') {
      check(e.x);
      const x = strip(e.x);
      enable(e, 'list');
      if (x.tag === 'ident' && x.ref?.k === 'func') {
        e.t = ptr(x.t!);
        return;
      }
      if (!e.x.lv) fail(e, '& precisa de uma variável ou posição de memória.');
      markMemory(e.x);
      e.t = ptr(e.x.t!);
      return;
    }
    if (e.op === '*') {
      e.x = rv(e.x);
      const t = e.x.t!;
      if (!isPtr(t)) fail(e, `* precisa de ponteiro; ${show(t)} não é.`);
      const to = (t as { to: CType }).to;
      if (to.k === 'void') fail(e, 'Não dá para desreferenciar void *; converta para o tipo certo.');
      e.t = to;
      e.lv = to.k !== 'func';
      enable(e, 'list');
      return;
    }
    e.x = rv(e.x);
    const t = e.x.t!;
    if (e.op === '!') {
      if (!isScalar(t)) fail(e, `! precisa de valor escalar.`);
      e.t = T.int;
      enable(e, 'bool');
      if (e.x.cv !== undefined) e.cv = e.x.cv === 0n ? 1n : 0n;
      return;
    }
    if (e.op === '~' ? !isInt(t) : !isArith(t))
      fail(e, `${e.op} precisa de ${e.op === '~' ? 'inteiro' : 'número'}.`);
    const pt = promote(t);
    e.x = conv(e.x, pt);
    e.t = pt;
    if (e.op !== '+' && !isLiteralNumber(e.x)) enable(e, 'math');
    const c = e.x.cv;
    if (c !== undefined) fold(e, e.op === '-' ? -c : e.op === '~' ? wrap(pt, ~c) : c);
  }

  function binary(e: Extract<Expr, { tag: 'binary' }>) {
    e.l = rv(e.l);
    e.r = rv(e.r);
    const op = e.op;
    let a = e.l.t!,
      b = e.r.t!;
    const cmp = ['==', '!=', '<', '>', '<=', '>='].includes(op);
    enable(e, cmp ? 'compare' : 'math');
    const objPtr = (t: CType, what: string) => {
      const to = (t as { to: CType }).to;
      if (to.k === 'void')
        fail(e, `Aritmética com void * não é C padrão; converta para char * ou outro tipo.`);
      if (!isComplete(to)) fail(e, `${what} em ponteiro para tipo incompleto.`);
    };
    if (op === '+' && isInt(a) && isPtr(b)) {
      [e.l, e.r] = [e.r, e.l];
      [a, b] = [b, a];
    }
    if ((op === '+' || op === '-') && isPtr(a) && isInt(b)) {
      objPtr(a, 'Aritmética');
      e.ptrOp = op === '+' ? 'add' : 'sub';
      e.r = conv(e.r, T.long);
      e.t = a;
      return;
    }
    if (op === '-' && isPtr(a) && isPtr(b)) {
      objPtr(a, 'Subtração');
      if (!same(unqual((a as { to: CType }).to), unqual((b as { to: CType }).to)))
        fail(e, `Subtração de ponteiros de tipos diferentes (${show(a)} e ${show(b)}).`);
      e.ptrOp = 'diff';
      e.t = T.long;
      return;
    }
    if (cmp && (isPtr(a) || isPtr(b))) {
      const eq = op === '==' || op === '!=';
      if (isPtr(a) && isNull(e.r) && eq) e.r = conv(e.r, a);
      else if (isPtr(b) && isNull(e.l) && eq) e.l = conv(e.l, b);
      else if (isPtr(a) && isPtr(b)) {
        const pa = unqual((a as { to: CType }).to),
          pb = unqual((b as { to: CType }).to);
        const ok =
          same(pa, pb) ||
          (eq && ((pa.k === 'void' && pb.k !== 'func') || (pb.k === 'void' && pa.k !== 'func')));
        if (!ok) fail(e, `Comparação entre ponteiros incompatíveis (${show(a)} e ${show(b)}).`);
      } else fail(e, `Comparação entre ponteiro e inteiro (${show(a)} e ${show(b)}).`);
      e.t = T.int;
      return;
    }
    const int = ['%', '<<', '>>', '&', '|', '^'].includes(op);
    if (int ? !isInt(a) || !isInt(b) : !isArith(a) || !isArith(b))
      fail(e, `${op} não aceita ${show(a)} e ${show(b)}.`);
    if (op === '<<' || op === '>>') {
      const pa = promote(a),
        pb = promote(b);
      e.l = conv(e.l, pa);
      e.r = conv(e.r, pb);
      e.t = pa;
      e.ct = pa;
      if (e.l.cv !== undefined && e.r.cv !== undefined) {
        const s = e.r.cv;
        if (s >= 0n && s < BigInt(sizeOf(pa) * 8)) {
          if (op === '>>') fold(e, e.l.cv >> s);
          else if (!signed(pa)) fold(e, wrap(pa, e.l.cv << s));
          else if (e.l.cv >= 0n) fold(e, e.l.cv << s);
        }
      }
      return;
    }
    const ct = usual(a, b);
    e.l = conv(e.l, ct);
    e.r = conv(e.r, ct);
    e.ct = ct;
    e.t = cmp ? T.int : ct;
    const x = e.l.cv,
      y = e.r.cv;
    if (x === undefined || y === undefined || !isInt(ct)) return;
    const w = (v: bigint) => (signed(ct) ? v : wrap(ct, v));
    switch (op) {
      case '+':
        return fold(e, w(x + y));
      case '-':
        return fold(e, w(x - y));
      case '*':
        return fold(e, w(x * y));
      case '/':
      case '%':
        if (y === 0n) fail(e, 'Divisão por zero em expressão constante.');
        return fold(e, op === '/' ? x / y : x % y);
      case '&':
        return fold(e, x & y);
      case '|':
        return fold(e, x | y);
      case '^':
        return fold(e, x ^ y);
      default: {
        const r =
          op === '=='
            ? x === y
            : op === '!='
              ? x !== y
              : op === '<'
                ? x < y
                : op === '>'
                  ? x > y
                  : op === '<='
                    ? x <= y
                    : x >= y;
        e.cv = r ? 1n : 0n;
      }
    }
  }

  function assign(e: Extract<Expr, { tag: 'assign' }>) {
    check(e.l);
    needLvalue(e.l, e.op);
    e.r = rv(e.r);
    const lt = unqual(e.l.t!);
    e.t = lt;
    if (e.op === '=') {
      e.r = assignTo(e.r, lt, 'Atribuição');
      enable(e, 'variables');
      return;
    }
    enable(e, 'math');
    const op = e.op.slice(0, -1);
    const b = e.r.t!;
    if ((op === '+' || op === '-') && isPtr(lt)) {
      if (!isInt(b)) fail(e, `${e.op} em ponteiro precisa de inteiro.`);
      if (!isComplete((lt as { to: CType }).to)) fail(e, 'Aritmética em ponteiro para tipo incompleto.');
      e.ptrOp = op === '+' ? 'add' : 'sub';
      e.r = conv(e.r, T.long);
      return;
    }
    const int = ['%', '<<', '>>', '&', '|', '^'].includes(op);
    if (int ? !isInt(lt) || !isInt(b) : !isArith(lt) || !isArith(b))
      fail(e, `${e.op} não aceita ${show(lt)} e ${show(b)}.`);
    if (op === '<<' || op === '>>') {
      e.ct = promote(lt);
      e.r = conv(e.r, promote(b));
    } else {
      e.ct = usual(lt, b);
      e.r = conv(e.r, e.ct);
    }
  }

  function call(e: Extract<Expr, { tag: 'call' }>) {
    const callee = strip(e.fn);
    if (callee.tag === 'ident') {
      const r = lookup(callee.name);
      if (r?.k === 'lib') return libCall(e, callee.name);
      if (r?.k === 'host') return hostCall(e, callee.name);
      if (!r && callee.name === 'printf') void 0;
    }
    e.fn = rv(e.fn);
    let ft = e.fn.t!;
    if (isPtr(ft)) ft = (ft as { to: CType }).to;
    if (ft.k !== 'func') return fail(e, `${show(e.fn.t!)} não é função.`);
    const f = ft as FuncType;
    const target = strip(e.fn.tag === 'decay' ? e.fn.x : e.fn);
    if (target.tag === 'ident' && target.ref?.k === 'func') {
      const fn = target.ref.f;
      fn.used ??= target;
      e.call = { k: 'user', f: fn };
    } else e.call = { k: 'ptr' };
    if (!f.proto && e.args.length)
      fail(
        e,
        'Declare o protótipo com os tipos dos parâmetros (ex.: int f(int x);) antes de chamar com argumentos.',
        'unsupported',
      );
    if (f.variadic) fail(e, 'Funções variádicas do jogador estão fora do perfil.', 'unsupported');
    if (e.args.length !== f.params.length)
      fail(e, `A função recebe ${f.params.length} argumento(s), mas a chamada passa ${e.args.length}.`);
    e.args = e.args.map((a, i) => assignTo(rv(a), f.params[i]!, `Argumento ${i + 1}`));
    e.t = f.ret.k === 'void' ? T.void : unqual(f.ret);
  }
  const defaultPromote = (e: Expr): Expr => {
    const t = e.t!;
    if (t.k === 'float' && t.size === 4) return conv(e, T.double);
    if (isInt(t)) return conv(e, promote(t));
    return e;
  };

  function libCall(e: Extract<Expr, { tag: 'call' }>, name: string) {
    e.call = { k: 'lib', name };
    if (name === 'assert') {
      enable(e, 'exceptions');
      if (e.args.length !== 1) fail(e, 'assert recebe uma condição.');
      e.args[0] = rv(e.args[0]!);
      if (!isScalar(e.args[0].t!)) fail(e, 'assert precisa de condição escalar.');
      e.source = model.source.slice(e.args[0].start, e.args[0].end);
      e.t = T.void;
      return;
    }
    const sig = libSig(name);
    if (['printf', 'puts', 'putchar'].includes(name)) permit(e, 'print');
    if (['malloc', 'calloc', 'realloc', 'free'].includes(name)) enable(e, 'list');
    const fixed = sig.params.length;
    if (sig.variadic ? e.args.length < fixed : e.args.length !== fixed)
      fail(
        e,
        `${name}() recebe ${sig.variadic ? 'pelo menos ' : ''}${fixed} argumento(s), mas recebeu ${e.args.length}.`,
      );
    e.args = e.args.map((a, i) => {
      const x = rv(a);
      return i < fixed ? assignTo(x, sig.params[i]!, `Argumento ${i + 1} de ${name}()`) : defaultPromote(x);
    });
    if (sig.variadic) {
      const fmt = strip(
        e.args[fixed - 1]!.tag === 'conv' ? (e.args[fixed - 1] as { x: Expr }).x : e.args[fixed - 1]!,
      );
      const lit = fmt.tag === 'decay' ? strip(fmt.x) : fmt;
      if (lit.tag === 'str') {
        try {
          const specs = parseFormat(lit.bytes);
          const extra = e.args.slice(fixed);
          if (specs.length !== extra.length)
            fail(
              e,
              `O formato de ${name} pede ${specs.length} valor(es), mas a chamada passa ${extra.length}.`,
            );
          specs.forEach((spec, i) => {
            const why = spec.accepts(extra[i]!.t!);
            if (why) fail(extra[i]!, `${name}: ${why}`);
          });
        } catch (error) {
          if (error instanceof FormatError) fail(lit, error.message, error.kind);
          throw error;
        }
      }
    }
    e.t = sig.ret.k === 'void' ? T.void : sig.ret;
  }

  function hostCall(e: Extract<Expr, { tag: 'call' }>, name: string) {
    permit(e, name);
    const list = signatures[name]!;
    const out = cOutResult(name, list[0]!.result);
    const arity = e.args.length - (out ? 1 : 0);
    const candidates = list.filter((s) => s.params.length === arity);
    if (!candidates.length) {
      const counts = [...new Set(list.map((s) => s.params.length + (out ? 1 : 0)))].join(' ou ');
      fail(e, `${name}() recebe ${counts} argumento(s)${out ? ' (o último é o ponteiro de saída)' : ''}.`);
    }
    const args = e.args.map((a) => rv(a));
    const enumOf = (x: Expr) => {
      const s = strip(x.tag === 'conv' ? x.x : x);
      if (s.tag === 'ident' && s.ref?.k === 'const')
        return enumeratorType.get(s.name) ?? enumTypeOfConst.get(s.name);
      return x.t!.k === 'enum' ? x.t : undefined;
    };
    const ctypes = (s: JavaHostSignature) => s.params.map((p) => apiCType(p, 'param', d));
    const sig =
      candidates.find((s) =>
        ctypes(s).every((t, i) => t.k !== 'enum' || !enumOf(args[i]!) || same(t, enumOf(args[i]!)!)),
      ) ?? candidates[0]!;
    const params = ctypes(sig);
    e.args = args.map((a, i) => {
      if (i < params.length) {
        const pt = params[i]!;
        // Enumeradores da API têm tipo int em C; o tipo do catálogo é conferido pela sobrecarga.
        return assignTo(a, pt, `Argumento ${i + 1} de ${name}()`);
      }
      return a;
    });
    let outType: CType | null = null;
    if (out) {
      outType = apiCType(sig.result, 'result', d);
      const last = e.args.length - 1;
      e.args[last] = assignTo(e.args[last]!, ptr(outType), `Ponteiro de saída de ${name}()`);
      e.t = T.bool;
    } else e.t = unqual(apiCType(sig.result, 'result', d));
    e.call = { k: 'host', name, params, javaParams: [...sig.params], result: sig.result, out: outType };
  }

  // ---------- inicializadores ----------
  function initObject(t: CType, init: Init, actions: InitAction[], off: number, constant: boolean): CType {
    if (init.k === 'expr') {
      const s = strip(init.x);
      if (t.k === 'array' && s.tag === 'str' && isInt(t.of) && sizeOf(t.of) === 1) {
        const len = t.len ?? s.bytes.length + 1;
        if (s.bytes.length > len) fail(init, `Texto com ${s.bytes.length} bytes não cabe em char[${len}].`);
        actions.push({ off, bytes: s.bytes, len });
        return t.len === null ? arr(t.of, len) : t;
      }
      if (t.k === 'array') return fail(init, 'Inicialize arrays com { ... }.');
      const x = assignTo(rv(init.x), t, 'Inicialização');
      if (constant) constantInit(x);
      actions.push({ off, t, x });
      return t;
    }
    if (isScalar(t)) {
      if (init.items.length !== 1 || init.items[0]!.designators.length)
        fail(init, 'Escalar inicializado com chaves aceita exatamente um valor.');
      return initObject(t, init.items[0]!.init, actions, off, constant);
    }
    return braced(t, init.items, actions, off, constant);
  }
  const count = (t: CType) =>
    t.k === 'array' ? (t.len ?? Infinity) : t.k === 'record' ? (t.def.union ? 1 : t.def.fields!.length) : 1;
  const element = (t: CType, off: number, i: number): [CType, number] => {
    if (t.k === 'array') return [t.of, off + i * sizeOf(t.of)];
    const f = (t as { def: { fields: { type: CType; offset: number }[] } }).def.fields[i]!;
    return [t.const ? withConst(f.type) : f.type, off + f.offset];
  };
  const fitsWhole = (sub: CType, init: Init) => {
    if (init.k === 'list' || isScalar(sub)) return true;
    const s = strip(init.x);
    if (sub.k === 'array' && s.tag === 'str') return true;
    if (sub.k === 'record') {
      check(init.x);
      return init.x.t!.k === 'record' && (init.x.t as { def: unknown }).def === sub.def;
    }
    return false;
  };
  function braced(
    t: CType,
    items: Extract<Init, { k: 'list' }>['items'],
    actions: InitAction[],
    off: number,
    constant: boolean,
  ): CType {
    if (t.k !== 'array' && t.k !== 'record')
      return fail(items[0]?.init ?? { line: 1, column: 1 }, 'Inicializador inválido.');
    let pos = 0,
      max = 0,
      i = 0;
    const n = count(t);
    while (i < items.length) {
      const item = items[i]!;
      if (item.designators.length) {
        let cur: CType = t,
          at = off;
        item.designators.forEach((dsg, k) => {
          let index: number;
          if (dsg.k === 'field') {
            if (cur.k !== 'record') fail(dsg, `.${dsg.name} só vale para struct.`);
            index = (cur as { def: { fields: { name: string }[] } }).def.fields.findIndex(
              (f) => f.name === dsg.name,
            );
            if (index < 0) fail(dsg, `${show(cur)} não tem o campo ${dsg.name}.`);
          } else {
            if (cur.k !== 'array') fail(dsg, '[índice] só vale para array.');
            const x = rv(dsg.x);
            if (x.cv === undefined || x.cv < 0n)
              fail(dsg, 'Índice de designador precisa ser constante não negativa.');
            index = Number(x.cv);
            if (index >= count(cur)) fail(dsg, 'Índice do designador além do tamanho do array.');
          }
          if (k === 0) pos = index;
          [cur, at] = element(cur, at, index);
        });
        initObject(cur, item.init, actions, at, constant);
        pos++;
        i++;
      } else {
        if (pos >= n) fail(item.init, 'Elementos demais no inicializador.');
        const [sub, at] = element(t, off, pos);
        if (fitsWhole(sub, item.init)) {
          initObject(sub, item.init, actions, at, constant);
          i++;
        } else i = elided(sub, items, i, actions, at, constant);
        pos++;
      }
      max = Math.max(max, pos);
    }
    return t.k === 'array' && t.len === null ? arr(t.of, Math.max(max, 1)) : (t as CType);
  }
  function elided(
    t: CType,
    items: Extract<Init, { k: 'list' }>['items'],
    i: number,
    actions: InitAction[],
    off: number,
    constant: boolean,
  ): number {
    let pos = 0;
    const n = count(t);
    while (i < items.length && pos < n && !items[i]!.designators.length) {
      const [sub, at] = element(t, off, pos);
      if (fitsWhole(sub, items[i]!.init)) {
        initObject(sub, items[i]!.init, actions, at, constant);
        i++;
      } else i = elided(sub, items, i, actions, at, constant);
      pos++;
    }
    return i;
  }
  /** Inicializador de global ou static: constantes, endereços de globais e textos. */
  function constantInit(x: Expr) {
    const walk = (e: Expr): void => {
      switch (e.tag) {
        case 'int':
        case 'float':
        case 'char':
        case 'str':
        case 'sizeof':
          return;
        case 'ident':
          if (e.ref?.k === 'func' || e.ref?.k === 'const') return;
          if (e.ref?.k === 'var' && e.ref.v.global && e.t!.k === 'array') return;
          return fail(e, `O valor inicial de uma global precisa ser constante; ${e.name} não é.`);
        case 'unary':
          if (e.op === '&') {
            const place = (x: Expr): boolean => {
              const s = strip(x.tag === 'decay' ? x.x : x);
              if (s.tag === 'ident') return s.ref?.k === 'func' || (s.ref?.k === 'var' && s.ref.v.global);
              if (s.tag === 'str') return true;
              if (s.tag === 'index') return s.i.cv !== undefined && place(s.x);
              if (s.tag === 'member') return !s.arrow && place(s.x);
              return false;
            };
            if (place(e.x)) return;
            return fail(e, 'Endereço em inicializador de global precisa ser de outra global.');
          }
          return walk(e.x);
        case 'paren':
        case 'conv':
        case 'decay':
        case 'cast':
          return walk(e.x);
        case 'binary':
        case 'logical':
          walk(e.l);
          return walk(e.r);
        case 'cond':
          walk(e.c);
          walk(e.a);
          return walk(e.b);
      }
      fail(e, 'O valor inicial de uma global precisa ser constante (sem chamadas nem atribuições).');
    };
    if (x.cv === undefined) walk(x);
  }

  // ---------- declarações ----------
  function declaration(dcl: Declaration, global: boolean, out: Stmt[] | null) {
    const base = baseType(dcl.specs);
    for (const vd of dcl.vars) declareVar(dcl, vd, base, global);
    void out;
  }
  function declareVar(dcl: Declaration, vd: VarDecl, base: CType, global: boolean) {
    let t = declType(base, vd.decl, false);
    if (dcl.specs.storage === 'typedef') {
      enable(vd, 'def');
      declare(vd.name, { k: 'type', type: t }, vd);
      return;
    }
    if (t.k === 'func') {
      if (!global) fail(vd, 'Declare protótipos de função fora de outras funções.', 'unsupported');
      if (vd.init) fail(vd, 'Função não recebe valor inicial.');
      declareFunc(vd.name, t as FuncType, null, vd);
      return;
    }
    if (t.k === 'void') fail(vd, `Variável ${vd.name} não pode ser void.`);
    const isStatic = global || dcl.specs.storage === 'static';
    if (!isComplete(t) && !(t.k === 'array' && t.len === null && vd.init))
      fail(vd, `${vd.name} tem tipo incompleto ${show(t)}.`);
    enable(vd, 'variables');
    const v: Var = {
      name: vd.name,
      type: t,
      global: isStatic,
      memory: isStatic || t.k === 'array' || t.k === 'record',
      pos: vd,
      id: ++varIds,
      init: null,
      readonly: !!t.const || (t.k === 'array' && !!t.of.const),
    };
    declare(vd.name, { k: 'var', v }, vd);
    if (vd.init) {
      const actions: InitAction[] = [];
      t = initObject(t, vd.init, actions, 0, isStatic);
      v.type = t;
      v.init = actions;
    } else if (t.const && !isStatic) fail(vd, `${vd.name} é const e precisa de valor inicial.`);
    if (sizeOf(v.type) > 1_048_576) fail(vd, `${vd.name} é grande demais (limite de 1 MiB por objeto).`);
    vd.v = v;
    if (isStatic) model.globals.push(v);
  }
  function declareFunc(name: string, type: FuncType, def: FuncDef | null, at: Pos): Func {
    const prior = scopes[1]!.get(name);
    let f: Func;
    if (prior) {
      if (prior.k !== 'func') return fail(at, `${name} redeclarado com outro significado.`);
      f = prior.f;
      if (!same(f.type, type))
        fail(at, `${name} redeclarada com outro tipo (${show(type)} × ${show(f.type)}).`);
      if (type.proto) f.type = type;
      if (def && f.body) fail(at, `${name} definida duas vezes.`);
    } else {
      if (dungeonScope.get(name)?.k === 'host' || signatures[name])
        fail(at, `${name} já é uma operação do jogo; escolha outro nome.`);
      if (dungeonScope.get(name)?.k === 'lib' || LIBRARY[name])
        fail(at, `${name} já é função da biblioteca; escolha outro nome.`);
      f = { name, type, params: [], body: null, pos: at };
      scopes[1]!.set(name, { k: 'func', f });
      model.funcs.set(name, f);
    }
    return f;
  }

  // ---------- comandos ----------
  let current: Func | null = null;
  let loops = 0,
    switches = 0;
  const switchStack: Extract<Stmt, { tag: 'switch' }>[] = [];
  function stmt(st: Stmt): void {
    switch (st.tag) {
      case 'block':
        push();
        for (const s of st.body) stmt(s);
        pop();
        return;
      case 'decl':
        declaration(st.d, false, null);
        return;
      case 'expr':
        st.x = rv(st.x);
        return;
      case 'empty':
        return;
      case 'if':
        enable(st, 'if');
        st.c = cond(st.c);
        scoped(st.a);
        if (st.b) {
          enable(st.b, 'else');
          scoped(st.b);
        }
        return;
      case 'while':
      case 'do':
        enable(st, 'while');
        st.c = cond(st.c);
        loops++;
        scoped(st.body);
        loops--;
        return;
      case 'for':
        enable(st, 'for');
        if (st.init?.tag === 'decl' && st.init.d.vars.length === 1) counting.add(st.init.d.vars[0]!);
        if (st.c?.tag === 'binary' && ['==', '!=', '<', '<=', '>', '>='].includes(st.c.op))
          counting.add(st.c);
        if (st.step?.tag === 'incdec' || st.step?.tag === 'assign') counting.add(st.step);
        push();
        if (st.init) stmt(st.init);
        if (st.c) st.c = cond(st.c);
        if (st.step) st.step = rv(st.step);
        loops++;
        scoped(st.body);
        loops--;
        pop();
        return;
      case 'switch': {
        enable(st, 'if');
        st.x = rv(st.x);
        if (!isInt(st.x.t!)) fail(st.x, 'switch precisa de valor inteiro.');
        st.x = conv(st.x, promote(st.x.t!));
        if (st.body.tag !== 'block') fail(st.body, 'Use { } no corpo do switch.', 'unsupported');
        st.cases = [];
        switchStack.push(st);
        switches++;
        push();
        const body = (st.body as { body: Stmt[] }).body;
        body.forEach((s, index) => {
          if (s.tag === 'case' || s.tag === 'default') {
            let value: bigint | null = null;
            if (s.tag === 'case') {
              const x = rv(s.x);
              if (x.cv === undefined || !isInt(x.t!)) fail(s, 'case precisa de constante inteira.');
              value = wrap(st.x.t!, x.cv);
              s.value = value;
            }
            if (st.cases!.some((c) => c.value === value))
              fail(s, value === null ? 'default repetido.' : `case ${value} repetido.`);
            st.cases!.push({ value, index });
          } else stmt(s);
        });
        pop();
        switches--;
        switchStack.pop();
        return;
      }
      case 'case':
      case 'default':
        return fail(
          st,
          switchStack.length
            ? 'case/default precisam estar direto no bloco do switch.'
            : `${st.tag} fora de switch.`,
          switchStack.length ? 'unsupported' : 'syntax',
        );
      case 'break':
        enable(st, 'flow');
        if (!loops && !switches) fail(st, 'break fora de laço ou switch.');
        return;
      case 'continue':
        enable(st, 'flow');
        if (!loops) fail(st, 'continue fora de laço.');
        return;
      case 'return': {
        const f = current!;
        const ret = f.type.ret;
        const inMain = f.name === 'main';
        if (!(inMain && st.x && rv(st.x).cv !== undefined)) enable(st, 'return');
        if (!st.x) {
          if (ret.k !== 'void') fail(st, `${f.name} precisa devolver ${show(ret)}.`);
          return;
        }
        st.x = rv(st.x);
        if (ret.k === 'void') fail(st, `${f.name} é void e não devolve valor.`);
        st.x = assignTo(st.x, ret, 'Retorno');
        return;
      }
    }
  }
  function scoped(st: Stmt) {
    push();
    stmt(st);
    pop();
  }
  function cond(e: Expr): Expr {
    const x = rv(e);
    if (!isScalar(x.t!)) fail(e, `Condição precisa ser número ou ponteiro, não ${show(x.t!)}.`);
    return x;
  }

  // ---------- unidade ----------
  for (const item of unit.items) {
    if (item.tag === 'decl') {
      declaration(item, true, null);
      continue;
    }
    const base = baseType(item.specs);
    const ft = declType(base, item.decl, false) as FuncType;
    const name = item.decl.name!;
    if (item.specs.storage === 'static') void 0;
    const fnOp = item.decl.ops.at(-1) as Extract<Declarator['ops'][number], { k: 'func' }>;
    if (fnOp.variadic) fail(item.decl, 'Funções variádicas do jogador estão fora do perfil.', 'unsupported');
    const defType: FuncType = { ...ft, proto: true };
    const f = declareFunc(name, defType, item, item.decl);
    f.type = defType;
    if (name === 'main') {
      if (ft.ret.k !== 'int' || ft.ret.name !== 'int')
        fail(item.decl, 'main precisa devolver int: int main(void).');
      if (ft.params.length)
        fail(
          item.decl,
          'main com argumentos (argc/argv) está fora do perfil; use int main(void).',
          'unsupported',
        );
    } else {
      enable(item.decl, 'def');
      if (ft.params.length) enable(item.decl, 'params');
    }
    current = f;
    push();
    f.params = fnOp.params.map((p, i) => {
      if (!p.decl.name) return fail(p.pos, 'Parâmetro sem nome na definição da função.');
      const t = ft.params[i]!;
      if (!isComplete(t)) fail(p.pos, `Parâmetro ${p.decl.name} com tipo incompleto.`);
      const v: Var = {
        name: p.decl.name,
        type: t,
        global: false,
        memory: t.k === 'record',
        pos: p.pos,
        id: ++varIds,
        init: null,
        readonly: false,
      };
      declare(v.name, { k: 'var', v }, p.pos);
      return v;
    });
    f.body = item.body;
    if (f.name !== 'main' && ft.ret.k !== 'void' && !isComplete(ft.ret))
      fail(item.decl, 'Tipo de retorno incompleto.');
    for (const s of item.body.body) stmt(s);
    pop();
    current = null;
  }
  for (const f of model.funcs.values())
    if (!f.body && f.used) fail(f.used, `A função ${f.name} foi declarada mas não definida.`);
  const main = model.funcs.get('main');
  if (!main?.body) fail({ line: 1, column: 1 }, 'Declare int main(void) { ... }.');
  model.main = main!;
  model.syntax = [...seenSyntax];
  model.functions = [...usedOps];
  return model;
}
