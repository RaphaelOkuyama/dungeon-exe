/** Verificador semântico, de tipos, traits, generics e tecnologias para Rust 2021. */
import type { JavaHostSignature, ValidationContext } from '../runtime';
import type {
  BlockExpr,
  ConstItem,
  EnumItem,
  Expr,
  FnItem,
  ImplItem,
  Item,
  Pat,
  StructItem,
  TraitItem,
  TypeSyn,
  Unit,
} from './ast';
import { verifyBorrows } from './borrow';
import { syntaxError } from './lexer';
import { parseRust } from './parser';
import { apiEnums, apiTy, DIRECTIONS, FALLBACK, UNSUPPORTED_PATHS } from './prelude';
import {
  boxOf,
  defaultLiteral,
  formatTy,
  isCopyType,
  isFloat,
  isInt,
  isNum,
  mapOf,
  optOf,
  refOf,
  resOf,
  setOf,
  sliceOf,
  strRef,
  T,
  tyAssignable,
  tyEquals,
  vecOf,
  type EnumDef,
  type PrimKind,
  type StructDef,
  type Ty,
} from './types';

export interface FuncEntry {
  item: FnItem;
  params: Ty[];
  ret: Ty;
  selfTy?: Ty;
  traitName?: string;
}

export interface Model {
  unit: Unit;
  funcs: Map<string, FuncEntry>;
  methods: Map<string, Map<string, FuncEntry>>; // typeName -> methodName -> FuncEntry
  traitImpls: Map<string, Set<string>>; // typeName -> Set<traitName>
  traits: Map<string, TraitItem>;
  structs: Map<string, StructDef>;
  enums: Map<string, EnumDef>;
  consts: Map<string, { ty: Ty; expr: Expr }>;
  apiEnums: Map<string, EnumDef>;
  hostSigs: Map<string, readonly JavaHostSignature[]>;
  exprTypes: WeakMap<Expr, Ty>;
  syntax: string[];
  functions: string[];
}

const PRIM_MAP: Record<string, PrimKind> = {
  bool: 'bool',
  char: 'char',
  i8: 'i8',
  i16: 'i16',
  i32: 'i32',
  i64: 'i64',
  isize: 'isize',
  u8: 'u8',
  u16: 'u16',
  u32: 'u32',
  u64: 'u64',
  usize: 'usize',
  f32: 'f32',
  f64: 'f64',
  str: 'str',
};

const BUILTIN_TRAITS = new Set([
  'Clone',
  'Copy',
  'Debug',
  'Display',
  'PartialEq',
  'Eq',
  'PartialOrd',
  'Ord',
  'Default',
  'Drop',
  'Iterator',
  'IntoIterator',
  'From',
  'Into',
  'Fn',
  'FnMut',
  'FnOnce',
]);

class Checker {
  readonly structs = new Map<string, StructDef>();
  readonly enums = new Map<string, EnumDef>();
  readonly traits = new Map<string, TraitItem>();
  readonly funcs = new Map<string, FuncEntry>();
  readonly methods = new Map<string, Map<string, FuncEntry>>();
  readonly traitImpls = new Map<string, Set<string>>();
  readonly consts = new Map<string, { ty: Ty; expr: Expr }>();
  readonly typeAliases = new Map<string, TypeSyn>();
  readonly apiEnums: Map<string, EnumDef>;
  readonly hostSigs = new Map<string, readonly JavaHostSignature[]>();
  readonly exprTypes = new WeakMap<Expr, Ty>();
  readonly patTypes = new WeakMap<Pat, Ty>();
  readonly reqSyntax = new Set<string>();
  readonly reqFuncs = new Set<string>();
  readonly modItems = new Map<string, Item[]>();
  readonly aliases = new Map<string, string>(); // use alias -> full name

  private scopes: Map<string, { ty: Ty; mut: boolean }>[] = [];
  private currentRet: Ty = T.unit;
  private currentSelf: Ty | null = null;
  private currentTypeParams = new Map<string, string[]>(); // T -> bounds
  private inLoop = 0;

  constructor(private readonly ctx: ValidationContext) {
    this.apiEnums = apiEnums(ctx.namespaces);
    for (const def of this.apiEnums.values()) this.enums.set(def.name, def);
    const sigs = ctx.javaSignatures ?? FALLBACK;
    for (const [k, v] of Object.entries(sigs)) this.hostSigs.set(k, v);
  }

  private syntax(name: string, line: number, col: number) {
    this.reqSyntax.add(name);
    if (!this.ctx.unlockedSyntax.includes(name))
      syntaxError(`Recurso '${name}' ainda bloqueado na Árvore de Conhecimento.`, line, col, 'locked');
  }

  private hostFn(name: string, line: number, col: number) {
    this.reqFuncs.add(name);
    if (!this.ctx.unlockedFunctions.includes(name))
      syntaxError(`Operação '${name}' ainda bloqueada na Árvore de Conhecimento.`, line, col, 'locked');
  }

  private pushScope() {
    this.scopes.push(new Map());
  }
  private popScope() {
    this.scopes.pop();
  }
  private bindVar(name: string, ty: Ty, mut: boolean) {
    this.scopes[this.scopes.length - 1]!.set(name, { ty: defaultLiteral(ty), mut });
  }
  private lookupVar(name: string) {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const v = this.scopes[i]!.get(name);
      if (v) return v;
    }
    return undefined;
  }

  private addMethod(typeName: string, name: string, entry: FuncEntry) {
    let map = this.methods.get(typeName);
    if (!map) {
      map = new Map();
      this.methods.set(typeName, map);
    }
    map.set(name, entry);
  }

  private addTraitImpl(typeName: string, traitName: string) {
    let set = this.traitImpls.get(typeName);
    if (!set) {
      set = new Set();
      this.traitImpls.set(typeName, set);
    }
    set.add(traitName);
  }

  private hasTrait(ty: Ty, traitName: string): boolean {
    const bare = traitName.includes('::') ? traitName.split('::').pop()! : traitName;
    if (ty.k === 'unknown') return true;
    if (ty.k === 'param') {
      const bounds = this.currentTypeParams.get(ty.name) ?? [];
      return bounds.some((b) => b === bare || b.endsWith('::' + bare)) || bare === 'Debug';
    }
    if (bare === 'Copy') return isCopyType(ty);
    if (
      bare === 'Clone' ||
      bare === 'Debug' ||
      bare === 'PartialEq' ||
      bare === 'Eq' ||
      bare === 'PartialOrd' ||
      bare === 'Ord' ||
      bare === 'Default' ||
      bare === 'Display'
    ) {
      if (
        ty.k === 'prim' ||
        ty.k === 'int_var' ||
        ty.k === 'float_var' ||
        ty.k === 'string' ||
        ty.k === 'vec' ||
        ty.k === 'option' ||
        ty.k === 'result' ||
        ty.k === 'tuple' ||
        ty.k === 'array' ||
        ty.k === 'ref' ||
        ty.k === 'box' ||
        ty.k === 'value'
      )
        return true;
      if (ty.k === 'struct') {
        if (ty.def.derives.has(bare)) return true;
        return this.traitImpls.get(ty.def.name)?.has(bare) ?? false;
      }
      if (ty.k === 'enum') {
        if (ty.def.api || ty.def.derives.has(bare)) return true;
        return this.traitImpls.get(ty.def.name)?.has(bare) ?? false;
      }
    }
    const tname = this.typeKey(ty);
    return tname ? (this.traitImpls.get(tname)?.has(bare) ?? false) : false;
  }

  private typeKey(ty: Ty): string | null {
    if (ty.k === 'struct') return ty.def.name;
    if (ty.k === 'enum') return ty.def.name;
    if (ty.k === 'ref') return this.typeKey(ty.inner);
    if (ty.k === 'box') return this.typeKey(ty.inner);
    return null;
  }

  checkUnit(unit: Unit): Model {
    // 1. Coletar itens de módulos e declarações de tipos/traits/use
    this.collectItems(unit.items, '');

    // 2. Resolver campos de structs, variantes de enums, constantes e assinaturas de funções/impls
    this.resolveDecls(unit.items, '');

    // 3. Verificar existência de fn main()
    if (!this.funcs.has('main')) syntaxError('Declare `fn main() { ... }`.', 1, 1);

    // 4. Checar corpos de constantes, funções e métodos + borrow checker
    for (const c of this.consts.values()) {
      const vt = this.checkExpr(c.expr, c.ty);
      if (!tyAssignable(vt, c.ty))
        syntaxError(
          `Constante espera '${formatTy(c.ty)}', mas recebeu '${formatTy(vt)}'.`,
          c.expr.line,
          c.expr.column,
        );
    }

    for (const [, entry] of this.funcs) this.checkFnBody(entry);
    for (const [, mmap] of this.methods) {
      for (const [, entry] of mmap) this.checkFnBody(entry);
    }

    return {
      unit,
      funcs: this.funcs,
      methods: this.methods,
      traitImpls: this.traitImpls,
      traits: this.traits,
      structs: this.structs,
      enums: this.enums,
      consts: this.consts,
      apiEnums: this.apiEnums,
      hostSigs: this.hostSigs,
      exprTypes: this.exprTypes,
      syntax: [...this.reqSyntax],
      functions: [...this.reqFuncs],
    };
  }

  private collectItems(items: Item[], prefix: string) {
    for (const item of items) {
      const qn = (n: string) => (prefix ? `${prefix}::${n}` : n);
      switch (item.tag) {
        case 'use': {
          const full = item.path.join('::');
          for (const [bad, msg] of Object.entries(UNSUPPORTED_PATHS)) {
            if (full === bad || full.startsWith(bad + '::'))
              syntaxError(msg, item.line, item.column, 'unsupported');
          }
          if (item.group) {
            for (const g of item.group) {
              const gp = `${full}::${g.name}`;
              for (const [bad, msg] of Object.entries(UNSUPPORTED_PATHS)) {
                if (gp === bad || g.name === bad) syntaxError(msg, item.line, item.column, 'unsupported');
              }
              this.aliases.set(g.alias ?? g.name, gp);
            }
          } else if (!item.glob) {
            const last = item.path[item.path.length - 1]!;
            this.aliases.set(item.alias ?? last, full);
          }
          break;
        }
        case 'mod':
          this.modItems.set(qn(item.name), item.items);
          this.collectItems(item.items, qn(item.name));
          break;
        case 'struct': {
          this.syntax('def', item.line, item.column);
          const derives = new Set<string>();
          for (const a of item.attrs) if (a.name === 'derive') for (const d of a.args) derives.add(d);
          const def: StructDef = {
            name: qn(item.name),
            kind: item.kind,
            fields: [],
            derives,
            hasDrop: false,
            lifetimes: item.generics.filter((g) => g.kind === 'lifetime').map((g) => g.name),
            typeParams: item.generics.filter((g) => g.kind === 'type').map((g) => g.name),
          };
          this.structs.set(def.name, def);
          break;
        }
        case 'enum': {
          this.syntax('def', item.line, item.column);
          const derives = new Set<string>();
          for (const a of item.attrs) if (a.name === 'derive') for (const d of a.args) derives.add(d);
          const def: EnumDef = {
            name: qn(item.name),
            variants: [],
            derives,
            hasDrop: false,
            typeParams: item.generics.filter((g) => g.kind === 'type').map((g) => g.name),
          };
          this.enums.set(def.name, def);
          break;
        }
        case 'trait':
          this.syntax('def', item.line, item.column);
          this.traits.set(qn(item.name), item);
          break;
        case 'type':
          this.typeAliases.set(qn(item.name), item.ty);
          break;
        default:
          break;
      }
    }
  }

  private resolveDecls(items: Item[], prefix: string) {
    const qn = (n: string) => (prefix ? `${prefix}::${n}` : n);
    for (const item of items) {
      switch (item.tag) {
        case 'mod':
          this.resolveDecls(item.items, qn(item.name));
          break;
        case 'struct':
          this.resolveStruct(item, qn(item.name));
          break;
        case 'enum':
          this.resolveEnum(item, qn(item.name));
          break;
        case 'const':
          this.resolveConst(item, qn(item.name));
          break;
        case 'fn':
          this.resolveFn(item, qn(item.name));
          break;
        case 'impl':
          this.resolveImpl(item);
          break;
        default:
          break;
      }
    }
  }

  private withTypeParams<R>(
    generics: { kind: string; name: string; bounds: string[] }[],
    where: { target: string; bounds: string[] }[],
    cb: () => R,
  ): R {
    const prev = new Map(this.currentTypeParams);
    for (const g of generics) if (g.kind === 'type') this.currentTypeParams.set(g.name, [...g.bounds]);
    for (const w of where) {
      const cur = this.currentTypeParams.get(w.target);
      if (cur) cur.push(...w.bounds);
    }
    try {
      return cb();
    } finally {
      this.currentTypeParams = prev;
    }
  }

  private resolveStruct(item: StructItem, name: string) {
    const def = this.structs.get(name)!;
    this.withTypeParams(item.generics, item.where, () => {
      def.fields = item.fields.map((f) => ({ name: f.name, ty: this.resolveType(f.ty) }));
      if (def.derives.has('Copy')) {
        for (const f of def.fields) {
          if (!isCopyType(f.ty) && f.ty.k !== 'param')
            syntaxError(
              `Struct '${def.name}' não pode derivar Copy: campo '${f.name}' (${formatTy(f.ty)}) não é Copy.`,
              item.line,
              item.column,
            );
        }
      }
    });
  }

  private resolveEnum(item: EnumItem, name: string) {
    const def = this.enums.get(name)!;
    this.withTypeParams(item.generics, item.where, () => {
      def.variants = item.variants.map((v, i) => ({
        name: v.name,
        kind: v.kind,
        fields: v.fields.map((f) => ({ name: f.name, ty: this.resolveType(f.ty) })),
        discriminant: i,
      }));
    });
  }

  private resolveConst(item: ConstItem, name: string) {
    const ty = this.resolveType(item.ty);
    this.consts.set(name, { ty, expr: item.value });
  }

  private resolveFn(item: FnItem, name: string) {
    if (name !== 'main') this.syntax('def', item.line, item.column);
    if (item.params.length > 0) this.syntax('params', item.line, item.column);
    if (item.ret) this.syntax('return', item.line, item.column);
    this.withTypeParams(item.generics, item.where, () => {
      const params = item.params.map((p) => (p.ty ? this.resolveType(p.ty) : T.unknown));
      const ret = item.ret ? this.resolveType(item.ret) : T.unit;
      this.funcs.set(name, { item, params, ret });
    });
  }

  private resolveImpl(item: ImplItem) {
    this.syntax('def', item.line, item.column);
    this.withTypeParams(item.generics, item.where, () => {
      const target = this.resolveType(item.target);
      const tname = this.typeKey(target);
      if (!tname) syntaxError(`Tipo alvo inválido em impl: '${formatTy(target)}'.`, item.line, item.column);
      const prevSelf = this.currentSelf;
      this.currentSelf = target;
      try {
        if (item.traitName) {
          const bareTrait = item.traitName.includes('::')
            ? item.traitName.split('::').pop()!
            : item.traitName;
          if (
            !BUILTIN_TRAITS.has(bareTrait) &&
            !this.traits.has(item.traitName) &&
            !this.traits.has(bareTrait)
          ) {
            syntaxError(`Trait desconhecido '${item.traitName}'.`, item.line, item.column, 'unknown-name');
          }
          this.addTraitImpl(tname, bareTrait);
          if (bareTrait === 'Drop') {
            const sd = this.structs.get(tname);
            if (sd) {
              if (sd.derives.has('Copy'))
                syntaxError(
                  `Tipo '${tname}' não pode implementar Copy e Drop simultaneamente.`,
                  item.line,
                  item.column,
                );
              sd.hasDrop = true;
            }
            const ed = this.enums.get(tname);
            if (ed) ed.hasDrop = true;
          }
          // Copia métodos default do trait se não sobrescritos
          const tdef = this.traits.get(item.traitName) ?? this.traits.get(bareTrait);
          if (tdef) {
            const implNames = new Set(item.methods.map((m) => m.name));
            for (const tm of tdef.methods) {
              if (!implNames.has(tm.name)) {
                if (!tm.body)
                  syntaxError(
                    `Método obrigatório '${tm.name}' do trait '${bareTrait}' não foi implementado para '${tname}'.`,
                    item.line,
                    item.column,
                  );
                const params = tm.params.map((p) => this.resolveParamTy(p, target));
                const ret = tm.ret ? this.resolveType(tm.ret) : T.unit;
                this.addMethod(tname, tm.name, {
                  item: tm,
                  params,
                  ret,
                  selfTy: target,
                  traitName: bareTrait,
                });
              }
            }
          }
        }
        for (const m of item.methods) {
          if (m.params.length > 0 && !(m.params.length === 1 && m.params[0]!.selfKind))
            this.syntax('params', m.line, m.column);
          if (m.ret) this.syntax('return', m.line, m.column);
          this.withTypeParams(m.generics, m.where, () => {
            const params = m.params.map((p) => this.resolveParamTy(p, target));
            const ret = m.ret ? this.resolveType(m.ret) : T.unit;
            this.addMethod(tname, m.name, {
              item: m,
              params,
              ret,
              selfTy: target,
              traitName: item.traitName ?? undefined,
            });
          });
        }
      } finally {
        this.currentSelf = prevSelf;
      }
    });
  }

  private resolveParamTy(p: FnItem['params'][number], selfTy: Ty): Ty {
    if (p.selfKind === 'val' || p.selfKind === 'mutval') return selfTy;
    if (p.selfKind === 'ref') return refOf(selfTy, false);
    if (p.selfKind === 'mutref') return refOf(selfTy, true);
    return p.ty ? this.resolveType(p.ty) : T.unknown;
  }

  resolveType(syn: TypeSyn): Ty {
    switch (syn.tag) {
      case 'infer':
        return T.unknown;
      case 'never':
        return T.never;
      case 'ref':
        return refOf(this.resolveType(syn.inner), syn.mut, syn.lifetime);
      case 'slice':
        this.syntax('list', syn.line, syn.column);
        return sliceOf(this.resolveType(syn.inner));
      case 'array':
        this.syntax('list', syn.line, syn.column);
        return { k: 'array', inner: this.resolveType(syn.inner), len: syn.len };
      case 'tuple':
        if (syn.elems.length === 0) return T.unit;
        this.syntax('tuple', syn.line, syn.column);
        return { k: 'tuple', elems: syn.elems.map((e) => this.resolveType(e)) };
      case 'fn':
        return {
          k: 'fn',
          params: syn.params.map((p) => this.resolveType(p)),
          ret: syn.ret ? this.resolveType(syn.ret) : T.unit,
        };
      case 'path': {
        const full = syn.segments.map((s) => s.name).join('::');
        for (const [bad, msg] of Object.entries(UNSUPPORTED_PATHS)) {
          if (full === bad || full.startsWith(bad + '::'))
            syntaxError(msg, syn.line, syn.column, 'unsupported');
        }
        const last = syn.segments[syn.segments.length - 1]!;
        const name = last.name;
        if (name === 'Self' && this.currentSelf) return this.currentSelf;
        if (PRIM_MAP[name]) return { k: 'prim', p: PRIM_MAP[name]! };
        if (name === 'String') return T.string;
        if (name === 'Value') return T.value;
        if (name === 'Vec') {
          this.syntax('list', syn.line, syn.column);
          return vecOf(last.args[0] ? this.resolveType(last.args[0]) : T.unknown);
        }
        if (name === 'Box') return boxOf(last.args[0] ? this.resolveType(last.args[0]) : T.unknown);
        if (name === 'Option') return optOf(last.args[0] ? this.resolveType(last.args[0]) : T.unknown);
        if (name === 'Result') {
          this.syntax('exceptions', syn.line, syn.column);
          return resOf(
            last.args[0] ? this.resolveType(last.args[0]) : T.unknown,
            last.args[1] ? this.resolveType(last.args[1]) : T.string,
          );
        }
        if (name === 'HashMap' || name === 'BTreeMap') {
          this.syntax('dict', syn.line, syn.column);
          return mapOf(
            last.args[0] ? this.resolveType(last.args[0]) : T.unknown,
            last.args[1] ? this.resolveType(last.args[1]) : T.unknown,
            name === 'BTreeMap',
          );
        }
        if (name === 'HashSet' || name === 'BTreeSet') {
          this.syntax('set', syn.line, syn.column);
          return setOf(last.args[0] ? this.resolveType(last.args[0]) : T.unknown, name === 'BTreeSet');
        }
        if (this.currentTypeParams.has(name)) return { k: 'param', name };
        const aliased = this.aliases.get(full) ?? full;
        const ta = this.typeAliases.get(aliased) ?? this.typeAliases.get(name);
        if (ta) return this.resolveType(ta);
        const sd = this.structs.get(aliased) ?? this.structs.get(name);
        if (sd) return { k: 'struct', def: sd, args: last.args.map((a) => this.resolveType(a)) };
        const ed = this.enums.get(aliased) ?? this.enums.get(name);
        if (ed) return { k: 'enum', def: ed, args: last.args.map((a) => this.resolveType(a)) };
        syntaxError(`Tipo desconhecido '${full}'.`, syn.line, syn.column, 'unknown-name');
      }
    }
  }

  private checkFnBody(entry: FuncEntry) {
    const fn = entry.item;
    if (!fn.body) return;
    const prevRet = this.currentRet;
    const prevSelf = this.currentSelf;
    this.currentRet = entry.ret;
    this.currentSelf = entry.selfTy ?? null;
    this.withTypeParams(fn.generics, fn.where, () => {
      this.pushScope();
      fn.params.forEach((p, idx) => this.bindPat(p.pat, entry.params[idx] ?? T.unknown));
      const bodyTy = this.checkBlock(fn.body!, entry.ret);
      if (entry.ret.k !== 'prim' || entry.ret.p !== 'unit') {
        if (!tyAssignable(bodyTy, entry.ret) && bodyTy.k !== 'prim') {
          syntaxError(
            `Função '${fn.name}' espera retorno '${formatTy(entry.ret)}', encontrado '${formatTy(bodyTy)}'.`,
            fn.body!.tail?.line ?? fn.line,
            fn.body!.tail?.column ?? fn.column,
          );
        }
      }
      this.popScope();

      // Verificação estática de ownership, borrowing e lifetimes ANTES da execução!
      const hasRefInput = entry.params.some(
        (t) => t.k === 'ref' || (t.k === 'struct' && t.def.lifetimes.length > 0),
      );
      verifyBorrows(fn, entry.params, {
        exprTypes: this.exprTypes,
        patTypes: this.patTypes,
        fnReturnTy: entry.ret,
        fnHasRefInput: hasRefInput,
      });
    });
    this.currentRet = prevRet;
    this.currentSelf = prevSelf;
  }

  private bindPat(pat: Pat, ty: Ty) {
    const eff = defaultLiteral(ty);
    this.patTypes.set(pat, eff);
    switch (pat.tag) {
      case 'wild':
      case 'lit':
      case 'range':
        return;
      case 'ident':
        this.bindVar(pat.name, pat.ref ? refOf(eff, pat.mut) : eff, pat.mut);
        return;
      case 'ref':
        this.bindPat(pat.inner, eff.k === 'ref' ? eff.inner : eff);
        return;
      case 'tuple': {
        const base = eff.k === 'ref' ? eff.inner : eff;
        pat.elems.forEach((el, i) => {
          const et = base.k === 'tuple' ? (base.elems[i] ?? T.unknown) : T.unknown;
          this.bindPat(el, eff.k === 'ref' ? refOf(et, eff.mut) : et);
        });
        return;
      }
      case 'path': {
        const last = pat.segments[pat.segments.length - 1]!;
        if (last === 'Some' && pat.args?.[0]) {
          this.bindPat(pat.args[0], eff.k === 'option' ? eff.inner : T.unknown);
          return;
        }
        if (last === 'Ok' && pat.args?.[0]) {
          this.bindPat(pat.args[0], eff.k === 'result' ? eff.ok : T.unknown);
          return;
        }
        if (last === 'Err' && pat.args?.[0]) {
          this.bindPat(pat.args[0], eff.k === 'result' ? eff.err : T.unknown);
          return;
        }
        if (pat.args && eff.k === 'enum') {
          const v = eff.def.variants.find((x) => x.name === last);
          if (v) pat.args.forEach((a, i) => this.bindPat(a, v.fields[i]?.ty ?? T.unknown));
        } else if (pat.args && eff.k === 'struct') {
          pat.args.forEach((a, i) => this.bindPat(a, eff.def.fields[i]?.ty ?? T.unknown));
        }
        return;
      }
      case 'struct': {
        if (eff.k === 'struct') {
          for (const f of pat.fields) {
            const fd = eff.def.fields.find((x) => x.name === f.name);
            this.bindPat(f.pat, fd?.ty ?? T.unknown);
          }
        } else if (eff.k === 'enum') {
          const vname = pat.segments[pat.segments.length - 1]!;
          const v = eff.def.variants.find((x) => x.name === vname);
          for (const f of pat.fields) {
            const fd = v?.fields.find((x) => x.name === f.name);
            this.bindPat(f.pat, fd?.ty ?? T.unknown);
          }
        } else {
          for (const f of pat.fields) this.bindPat(f.pat, T.unknown);
        }
        return;
      }
      case 'or':
        for (const a of pat.alts) this.bindPat(a, eff);
        return;
    }
  }

  private checkBlock(block: BlockExpr, expected?: Ty): Ty {
    this.pushScope();
    for (const s of block.stmts) {
      if (s.tag === 'let') {
        this.syntax('variables', s.line, s.column);
        const ann = s.ty ? this.resolveType(s.ty) : undefined;
        let ty: Ty = ann ?? T.unknown;
        if (s.init) {
          const it = this.checkExpr(s.init, ann);
          if (ann && !tyAssignable(it, ann)) {
            syntaxError(
              `Tipo incompatível em let: esperado '${formatTy(ann)}', encontrado '${formatTy(it)}'.`,
              s.line,
              s.column,
            );
          }
          ty = ann && ann.k !== 'unknown' ? ann : defaultLiteral(it);
        }
        this.bindPat(s.pat, ty);
      } else if (s.tag === 'item') {
        this.collectItems([s.item], '');
        this.resolveDecls([s.item], '');
      } else {
        this.checkExpr(s.expr);
      }
    }
    const res = block.tail ? this.checkExpr(block.tail, expected) : T.unit;
    this.popScope();
    this.exprTypes.set(block, res);
    return res;
  }

  private checkExpr(expr: Expr, expected?: Ty): Ty {
    const ty = this.checkExprInner(expr, expected);
    this.exprTypes.set(expr, ty);
    return ty;
  }

  private checkExprInner(expr: Expr, expected?: Ty): Ty {
    switch (expr.tag) {
      case 'int': {
        if (expr.suffix && PRIM_MAP[expr.suffix]) return { k: 'prim', p: PRIM_MAP[expr.suffix]! };
        if (expected && isInt(expected)) return expected;
        return T.intVar;
      }
      case 'float': {
        if (expr.suffix && PRIM_MAP[expr.suffix]) return { k: 'prim', p: PRIM_MAP[expr.suffix]! };
        if (expected && isFloat(expected)) return expected;
        return T.floatVar;
      }
      case 'bool':
        return T.bool;
      case 'char':
        return T.char;
      case 'str':
        return strRef("'static");
      case 'paren':
        return this.checkExpr(expr.expr, expected);
      case 'block':
        return this.checkBlock(expr, expected);
      case 'tuple': {
        if (expr.elems.length === 0) return T.unit;
        this.syntax('tuple', expr.line, expr.column);
        const expElems = expected?.k === 'tuple' ? expected.elems : [];
        return {
          k: 'tuple',
          elems: expr.elems.map((e, i) => defaultLiteral(this.checkExpr(e, expElems[i]))),
        };
      }
      case 'array': {
        this.syntax('list', expr.line, expr.column);
        const expEl = expected?.k === 'array' || expected?.k === 'slice' ? expected.inner : undefined;
        let elemTy: Ty = expEl ?? T.unknown;
        for (const e of expr.elems) {
          const t = this.checkExpr(e, elemTy.k === 'unknown' ? undefined : elemTy);
          if (elemTy.k === 'unknown') elemTy = defaultLiteral(t);
          else if (!tyAssignable(t, elemTy))
            syntaxError(
              `Elemento do array incompatível: esperado '${formatTy(elemTy)}', encontrado '${formatTy(t)}'.`,
              e.line,
              e.column,
            );
        }
        return { k: 'array', inner: elemTy, len: expr.elems.length };
      }
      case 'repeat': {
        this.syntax('list', expr.line, expr.column);
        const elemTy = defaultLiteral(this.checkExpr(expr.elem));
        const cntTy = this.checkExpr(expr.count, T.usize);
        if (!isInt(cntTy))
          syntaxError('Tamanho de repetição de array deve ser inteiro.', expr.count.line, expr.count.column);
        const len = expr.count.tag === 'int' ? expr.count.value : 0;
        return { k: 'array', inner: elemTy, len };
      }
      case 'struct': {
        const full = expr.path.map((s) => s.name).join('::');
        const aliased = this.aliases.get(full) ?? full;
        // Enum struct variant: Enum::Variant { ... }
        if (expr.path.length >= 2) {
          const ename = expr.path
            .slice(0, -1)
            .map((s) => s.name)
            .join('::');
          const vname = expr.path[expr.path.length - 1]!.name;
          const ed = this.enums.get(this.aliases.get(ename) ?? ename) ?? this.enums.get(ename);
          if (ed) {
            const v = ed.variants.find((x) => x.name === vname);
            if (!v)
              syntaxError(
                `Variante '${vname}' não existe em '${ed.name}'.`,
                expr.line,
                expr.column,
                'unknown-name',
              );
            for (const f of expr.fields) {
              const fd = v.fields.find((x) => x.name === f.name);
              if (!fd)
                syntaxError(
                  `Campo '${f.name}' não existe na variante '${ed.name}::${vname}'.`,
                  expr.line,
                  expr.column,
                );
              this.checkExpr(f.value, fd.ty);
            }
            return { k: 'enum', def: ed, args: [] };
          }
        }
        const sd = this.structs.get(aliased) ?? this.structs.get(expr.path[expr.path.length - 1]!.name);
        if (!sd) syntaxError(`Struct desconhecida '${full}'.`, expr.line, expr.column, 'unknown-name');
        const provided = new Set<string>();
        const argMap = new Map<string, Ty>();
        for (const f of expr.fields) {
          const fd = sd.fields.find((x) => x.name === f.name);
          if (!fd)
            syntaxError(`Campo '${f.name}' não existe na struct '${sd.name}'.`, expr.line, expr.column);
          provided.add(f.name);
          const vt = this.checkExpr(f.value, fd.ty.k === 'param' ? undefined : fd.ty);
          if (fd.ty.k === 'param') argMap.set(fd.ty.name, defaultLiteral(vt));
          else if (!tyAssignable(vt, fd.ty))
            syntaxError(
              `Campo '${f.name}' espera '${formatTy(fd.ty)}', encontrado '${formatTy(vt)}'.`,
              f.value.line,
              f.value.column,
            );
        }
        if (expr.base) this.checkExpr(expr.base);
        else {
          for (const fd of sd.fields) {
            if (!provided.has(fd.name))
              syntaxError(
                `Campo obrigatório '${fd.name}' ausente ao construir '${sd.name}'.`,
                expr.line,
                expr.column,
              );
          }
        }
        const args = sd.typeParams.map((p) => argMap.get(p) ?? T.unknown);
        return { k: 'struct', def: sd, args };
      }
      case 'path':
        return this.checkPath(expr, expected);
      case 'ref': {
        const inner = this.checkExpr(expr.expr);
        return refOf(defaultLiteral(inner), expr.mut);
      }
      case 'unary': {
        if (expr.op === '*') {
          const inner = this.checkExpr(expr.expr);
          if (inner.k === 'ref') return inner.inner;
          if (inner.k === 'box') return inner.inner;
          syntaxError(`Não é possível derreferenciar tipo '${formatTy(inner)}'.`, expr.line, expr.column);
        }
        if (expr.op === '-') {
          if (expr.expr.tag !== 'int' && expr.expr.tag !== 'float')
            this.syntax('math', expr.line, expr.column);
          const inner = this.checkExpr(expr.expr, expected);
          if (!isNum(inner))
            syntaxError(
              `Operador '-' exige número, encontrado '${formatTy(inner)}'.`,
              expr.line,
              expr.column,
            );
          return inner;
        }
        // '!'
        const inner = this.checkExpr(expr.expr, expected);
        if (inner.k === 'prim' && inner.p === 'bool') {
          this.syntax('bool', expr.line, expr.column);
          return T.bool;
        }
        if (isInt(inner)) return inner;
        return syntaxError(
          `Operador '!' exige bool ou inteiro, encontrado '${formatTy(inner)}'.`,
          expr.line,
          expr.column,
        );
      }
      case 'binary': {
        const op = expr.op;
        if (op === '&&' || op === '||') {
          this.syntax('bool', expr.line, expr.column);
          const l = this.checkExpr(expr.left, T.bool);
          const r = this.checkExpr(expr.right, T.bool);
          if (!tyEquals(l, T.bool) || !tyEquals(r, T.bool))
            syntaxError(`Operador '${op}' exige operandos bool.`, expr.line, expr.column);
          return T.bool;
        }
        if (op === '==' || op === '!=' || op === '<' || op === '<=' || op === '>' || op === '>=') {
          this.syntax('compare', expr.line, expr.column);
          const l = this.checkExpr(expr.left);
          const r = this.checkExpr(expr.right, l.k === 'int_var' || l.k === 'float_var' ? undefined : l);
          const lu = l.k === 'ref' ? l.inner : l;
          const ru = r.k === 'ref' ? r.inner : r;
          const strCompat =
            (lu.k === 'string' && ru.k === 'prim' && ru.p === 'str') ||
            (ru.k === 'string' && lu.k === 'prim' && lu.p === 'str');
          if (
            !strCompat &&
            !tyEquals(lu, ru) &&
            !(
              isNum(lu) &&
              isNum(ru) &&
              (lu.k === 'int_var' || ru.k === 'int_var' || lu.k === 'float_var' || ru.k === 'float_var')
            )
          ) {
            syntaxError(
              `Comparação '${op}' entre tipos incompatíveis '${formatTy(l)}' e '${formatTy(r)}'.`,
              expr.line,
              expr.column,
            );
          }
          return T.bool;
        }
        this.syntax('math', expr.line, expr.column);
        const l = this.checkExpr(expr.left, expected);
        const r = this.checkExpr(expr.right, l.k === 'int_var' || l.k === 'float_var' ? expected : l);
        const lu = l.k === 'ref' ? l.inner : l;
        const ru = r.k === 'ref' ? r.inner : r;
        if (op === '+' && lu.k === 'string' && tyAssignable(r, strRef())) return T.string;
        if (isInt(lu) && isInt(ru)) {
          if (lu.k !== 'int_var') return lu;
          if (ru.k !== 'int_var') return ru;
          return T.intVar;
        }
        if (isFloat(lu) && isFloat(ru)) {
          if (lu.k !== 'float_var') return lu;
          if (ru.k !== 'float_var') return ru;
          return T.floatVar;
        }
        if (lu.k === 'unknown' || ru.k === 'unknown' || lu.k === 'param' || ru.k === 'param')
          return lu.k !== 'unknown' ? lu : ru;
        return syntaxError(
          `Operador '${op}' inválido para '${formatTy(l)}' e '${formatTy(r)}'.`,
          expr.line,
          expr.column,
        );
      }
      case 'assign': {
        if (expr.op !== '=') this.syntax('math', expr.line, expr.column);
        const lt = this.checkExpr(expr.target);
        const rt = this.checkExpr(expr.value, lt);
        if (
          !tyAssignable(rt, lt) &&
          !(isNum(lt) && isNum(rt) && (rt.k === 'int_var' || rt.k === 'float_var'))
        ) {
          syntaxError(
            `Atribuição incompatível: esperado '${formatTy(lt)}', encontrado '${formatTy(rt)}'.`,
            expr.line,
            expr.column,
          );
        }
        return T.unit;
      }
      case 'cast': {
        this.checkExpr(expr.expr);
        return this.resolveType(expr.ty);
      }
      case 'range': {
        const lt = expr.lo ? this.checkExpr(expr.lo) : T.intVar;
        const rt = expr.hi ? this.checkExpr(expr.hi, lt.k === 'int_var' ? undefined : lt) : lt;
        return { k: 'range', inner: defaultLiteral(lt.k !== 'int_var' ? lt : rt), inclusive: expr.inclusive };
      }
      case 'field': {
        const rt = this.checkExpr(expr.recv);
        const base = rt.k === 'ref' || rt.k === 'box' ? rt.inner : rt;
        if (base.k === 'tuple') {
          const idx = parseInt(expr.name, 10);
          if (Number.isNaN(idx) || idx < 0 || idx >= base.elems.length)
            syntaxError(`Índice de tupla '.${expr.name}' fora dos limites.`, expr.line, expr.column);
          return base.elems[idx]!;
        }
        if (base.k === 'struct') {
          const fd = base.def.fields.find((f) => f.name === expr.name);
          if (!fd)
            syntaxError(`Campo '${expr.name}' não existe em '${base.def.name}'.`, expr.line, expr.column);
          if (fd.ty.k === 'param') {
            const pIdx = base.def.typeParams.indexOf(fd.ty.name);
            return pIdx >= 0 && base.args[pIdx] ? base.args[pIdx]! : fd.ty;
          }
          return fd.ty;
        }
        if (base.k === 'unknown') return T.unknown;
        return syntaxError(
          `Tipo '${formatTy(rt)}' não possui campo '.${expr.name}'.`,
          expr.line,
          expr.column,
        );
      }
      case 'index': {
        const rt = this.checkExpr(expr.recv);
        const base = rt.k === 'ref' || rt.k === 'box' ? rt.inner : rt;
        const it = this.checkExpr(expr.index);
        if (it.k === 'range') {
          if (base.k === 'vec' || base.k === 'array' || base.k === 'slice') return sliceOf(base.inner);
          if (base.k === 'string' || (base.k === 'prim' && base.p === 'str')) return T.str;
        }
        if (base.k === 'vec' || base.k === 'array' || base.k === 'slice') {
          if (!isInt(it))
            syntaxError(
              `Índice deve ser inteiro, encontrado '${formatTy(it)}'.`,
              expr.index.line,
              expr.index.column,
            );
          return base.inner;
        }
        if (base.k === 'map') return base.val;
        if (base.k === 'unknown') return T.unknown;
        return syntaxError(`Tipo '${formatTy(rt)}' não suporta indexação.`, expr.line, expr.column);
      }
      case 'try': {
        this.syntax('exceptions', expr.line, expr.column);
        const inner = this.checkExpr(expr.expr);
        if (inner.k === 'option') {
          if (this.currentRet.k !== 'option')
            syntaxError(
              "Operador '?' em Option só pode ser usado em função que retorna Option.",
              expr.line,
              expr.column,
            );
          return inner.inner;
        }
        if (inner.k === 'result') {
          if (this.currentRet.k !== 'result')
            syntaxError(
              "Operador '?' em Result só pode ser usado em função que retorna Result.",
              expr.line,
              expr.column,
            );
          return inner.ok;
        }
        return syntaxError(
          `Operador '?' exige Option ou Result, encontrado '${formatTy(inner)}'.`,
          expr.line,
          expr.column,
        );
      }
      case 'call':
        return this.checkCall(expr, expected);
      case 'method':
        return this.checkMethod(expr, expected);
      case 'if': {
        this.syntax('if', expr.line, expr.column);
        const ct = this.checkExpr(expr.cond, T.bool);
        if (!tyEquals(ct, T.bool))
          syntaxError(
            `Condição de if deve ser bool, encontrado '${formatTy(ct)}'.`,
            expr.cond.line,
            expr.cond.column,
          );
        const t1 = this.checkBlock(expr.then, expected);
        if (expr.otherwise) {
          this.syntax('else', expr.otherwise.line, expr.otherwise.column);
          const t2 =
            expr.otherwise.tag === 'block'
              ? this.checkBlock(expr.otherwise, expected)
              : this.checkExpr(expr.otherwise, expected);
          return t1.k === 'prim' && t1.p === 'never' ? t2 : t1;
        }
        return T.unit;
      }
      case 'if_let': {
        this.syntax('if', expr.line, expr.column);
        const et = this.checkExpr(expr.expr);
        this.pushScope();
        this.bindPat(expr.pat, et);
        const t1 = this.checkBlock(expr.then, expected);
        this.popScope();
        if (expr.otherwise) {
          this.syntax('else', expr.otherwise.line, expr.otherwise.column);
          const t2 =
            expr.otherwise.tag === 'block'
              ? this.checkBlock(expr.otherwise, expected)
              : this.checkExpr(expr.otherwise, expected);
          return t1.k === 'prim' && t1.p === 'never' ? t2 : t1;
        }
        return T.unit;
      }
      case 'while': {
        this.syntax('while', expr.line, expr.column);
        const ct = this.checkExpr(expr.cond, T.bool);
        if (!tyEquals(ct, T.bool))
          syntaxError(
            `Condição de while deve ser bool, encontrado '${formatTy(ct)}'.`,
            expr.cond.line,
            expr.cond.column,
          );
        this.inLoop++;
        this.checkBlock(expr.body);
        this.inLoop--;
        return T.unit;
      }
      case 'while_let': {
        this.syntax('while', expr.line, expr.column);
        const et = this.checkExpr(expr.expr);
        this.inLoop++;
        this.pushScope();
        this.bindPat(expr.pat, et);
        this.checkBlock(expr.body);
        this.popScope();
        this.inLoop--;
        return T.unit;
      }
      case 'loop': {
        this.syntax('while', expr.line, expr.column);
        this.inLoop++;
        this.checkBlock(expr.body);
        this.inLoop--;
        return expected ?? T.unit;
      }
      case 'for': {
        this.syntax('for', expr.line, expr.column);
        const it = this.checkExpr(expr.iter);
        let itemTy: Ty = T.unknown;
        if (it.k === 'range') itemTy = it.inner;
        else if (it.k === 'vec' || it.k === 'array' || it.k === 'slice') itemTy = it.inner;
        else if (it.k === 'ref' && (it.inner.k === 'vec' || it.inner.k === 'array' || it.inner.k === 'slice'))
          itemTy = refOf(it.inner.inner, it.mut);
        else if (it.k === 'iter') itemTy = it.item;
        else if (it.k === 'set') itemTy = it.elem;
        else if (it.k === 'map') itemTy = { k: 'tuple', elems: [it.key, it.val] };
        else if (it.k === 'ref' && it.inner.k === 'map')
          itemTy = { k: 'tuple', elems: [refOf(it.inner.key), refOf(it.inner.val)] };
        else if (it.k === 'ref' && it.inner.k === 'set') itemTy = refOf(it.inner.elem);
        this.inLoop++;
        this.pushScope();
        this.bindPat(expr.pat, itemTy);
        this.checkBlock(expr.body);
        this.popScope();
        this.inLoop--;
        return T.unit;
      }
      case 'match': {
        this.syntax('if', expr.line, expr.column);
        const st = this.checkExpr(expr.scrutinee);
        let resTy: Ty = expected ?? T.unknown;
        for (const arm of expr.arms) {
          this.pushScope();
          this.bindPat(arm.pat, st);
          if (arm.guard) {
            const gt = this.checkExpr(arm.guard, T.bool);
            if (!tyEquals(gt, T.bool))
              syntaxError('Guarda de match deve ser bool.', arm.guard.line, arm.guard.column);
          }
          const bt = this.checkExpr(arm.body, resTy.k === 'unknown' ? undefined : resTy);
          this.popScope();
          if (resTy.k === 'unknown' && !(bt.k === 'prim' && bt.p === 'never')) resTy = bt;
        }
        return resTy.k === 'unknown' ? T.unit : resTy;
      }
      case 'closure': {
        this.syntax('def', expr.line, expr.column);
        this.pushScope();
        const pTypes = expr.params.map((p, i) => {
          const pt = p.ty
            ? this.resolveType(p.ty)
            : expected?.k === 'fn'
              ? (expected.params[i] ?? T.unknown)
              : T.unknown;
          this.bindPat(p.pat, pt);
          return pt;
        });
        const expRet = expr.ret
          ? this.resolveType(expr.ret)
          : expected?.k === 'fn'
            ? expected.ret
            : undefined;
        const ret = this.checkExpr(expr.body, expRet);
        this.popScope();
        return { k: 'fn', params: pTypes, ret };
      }
      case 'return': {
        this.syntax('return', expr.line, expr.column);
        const vt = expr.value ? this.checkExpr(expr.value, this.currentRet) : T.unit;
        if (!tyAssignable(vt, this.currentRet))
          syntaxError(
            `return incompatível: esperado '${formatTy(this.currentRet)}', encontrado '${formatTy(vt)}'.`,
            expr.line,
            expr.column,
          );
        return T.never;
      }
      case 'break': {
        this.syntax('flow', expr.line, expr.column);
        if (this.inLoop === 0) syntaxError("'break' fora de um laço.", expr.line, expr.column);
        if (expr.value) this.checkExpr(expr.value);
        return T.never;
      }
      case 'continue': {
        this.syntax('flow', expr.line, expr.column);
        if (this.inLoop === 0) syntaxError("'continue' fora de um laço.", expr.line, expr.column);
        return T.never;
      }
      case 'macro':
        return this.checkMacro(expr, expected);
    }
  }

  private checkPath(expr: Extract<Expr, { tag: 'path' }>, expected?: Ty): Ty {
    const full = expr.segments.map((s) => s.name).join('::');
    for (const [bad, msg] of Object.entries(UNSUPPORTED_PATHS)) {
      if (full === bad || full.startsWith(bad + '::'))
        syntaxError(msg, expr.line, expr.column, 'unsupported');
    }
    if (expr.segments.length === 1) {
      const name = expr.segments[0]!.name;
      const v = this.lookupVar(name);
      if (v) return v.ty;
      if (name === 'None') return expected?.k === 'option' ? expected : optOf(T.unknown);
      if (DIRECTIONS.includes(name)) return { k: 'enum', def: this.apiEnums.get('Direction')!, args: [] };
      const c = this.consts.get(name);
      if (c) return c.ty;
      const f = this.funcs.get(name);
      if (f) return { k: 'fn', params: f.params, ret: f.ret };
      const sd = this.structs.get(name);
      if (sd && sd.kind === 'unit') return { k: 'struct', def: sd, args: [] };
      const aliased = this.aliases.get(name);
      if (aliased && aliased !== name) {
        const parts = aliased.split('::').map((n) => ({ name: n }));
        return this.checkPath({ ...expr, segments: parts }, expected);
      }
      syntaxError(`Nome desconhecido '${name}'.`, expr.line, expr.column, 'unknown-name');
    }
    // Enum::Variant ou mod::item
    const head = expr.segments
      .slice(0, -1)
      .map((s) => s.name)
      .join('::');
    const tail = expr.segments[expr.segments.length - 1]!.name;
    if ((head === 'Option' || head === 'std::option::Option') && tail === 'None')
      return expected?.k === 'option' ? expected : optOf(T.unknown);
    const ed = this.enums.get(this.aliases.get(head) ?? head) ?? this.enums.get(head);
    if (ed) {
      const v = ed.variants.find((x) => x.name === tail);
      if (!v)
        syntaxError(`Variante '${tail}' não existe em '${ed.name}'.`, expr.line, expr.column, 'unknown-name');
      return { k: 'enum', def: ed, args: [] };
    }
    const c = this.consts.get(full);
    if (c) return c.ty;
    const f = this.funcs.get(full);
    if (f) return { k: 'fn', params: f.params, ret: f.ret };
    if (head === 'i32' && (tail === 'MAX' || tail === 'MIN')) return T.i32;
    if (head === 'i64' && (tail === 'MAX' || tail === 'MIN')) return T.i64;
    if (head === 'usize' && (tail === 'MAX' || tail === 'MIN')) return T.usize;
    if (
      head === 'f64' &&
      (tail === 'INFINITY' || tail === 'NEG_INFINITY' || tail === 'MAX' || tail === 'MIN')
    )
      return T.f64;
    syntaxError(`Caminho desconhecido '${full}'.`, expr.line, expr.column, 'unknown-name');
  }

  private checkCall(expr: Extract<Expr, { tag: 'call' }>, expected?: Ty): Ty {
    if (expr.callee.tag === 'path') {
      const segs = expr.callee.segments;
      const full = segs.map((s) => s.name).join('::');
      for (const [bad, msg] of Object.entries(UNSUPPORTED_PATHS)) {
        if (full === bad || full.startsWith(bad + '::'))
          syntaxError(msg, expr.line, expr.column, 'unsupported');
      }

      // Construtores built-in
      if (full === 'Some' || full === 'Option::Some') {
        if (expr.args.length !== 1) syntaxError('Some espera 1 argumento.', expr.line, expr.column);
        const expIn = expected?.k === 'option' ? expected.inner : undefined;
        return optOf(defaultLiteral(this.checkExpr(expr.args[0]!, expIn)));
      }
      if (full === 'Ok' || full === 'Result::Ok') {
        this.syntax('exceptions', expr.line, expr.column);
        if (expr.args.length !== 1) syntaxError('Ok espera 1 argumento.', expr.line, expr.column);
        const expOk = expected?.k === 'result' ? expected.ok : undefined;
        const expErr = expected?.k === 'result' ? expected.err : T.unknown;
        return resOf(defaultLiteral(this.checkExpr(expr.args[0]!, expOk)), expErr);
      }
      if (full === 'Err' || full === 'Result::Err') {
        this.syntax('exceptions', expr.line, expr.column);
        if (expr.args.length !== 1) syntaxError('Err espera 1 argumento.', expr.line, expr.column);
        const expOk = expected?.k === 'result' ? expected.ok : T.unknown;
        const expErr = expected?.k === 'result' ? expected.err : undefined;
        return resOf(expOk, defaultLiteral(this.checkExpr(expr.args[0]!, expErr)));
      }
      if (full === 'drop' || full === 'std::mem::drop') {
        if (expr.args.length !== 1) syntaxError('drop espera 1 argumento.', expr.line, expr.column);
        this.checkExpr(expr.args[0]!);
        return T.unit;
      }
      if (full === 'String::new' || full === 'String::from') {
        for (const a of expr.args) this.checkExpr(a);
        return T.string;
      }
      if (full === 'Vec::new' || full === 'Vec::with_capacity') {
        this.syntax('list', expr.line, expr.column);
        for (const a of expr.args) this.checkExpr(a);
        const turbo = segs[0]?.args?.[0];
        if (turbo) return vecOf(this.resolveType(turbo));
        return expected?.k === 'vec' ? expected : vecOf(T.unknown);
      }
      if (full === 'Box::new') {
        if (expr.args.length !== 1) syntaxError('Box::new espera 1 argumento.', expr.line, expr.column);
        return boxOf(defaultLiteral(this.checkExpr(expr.args[0]!)));
      }
      if (full === 'HashMap::new' || full === 'BTreeMap::new') {
        this.syntax('dict', expr.line, expr.column);
        return expected?.k === 'map' ? expected : mapOf(T.unknown, T.unknown, full.startsWith('BTree'));
      }
      if (full === 'HashSet::new' || full === 'BTreeSet::new') {
        this.syntax('set', expr.line, expr.column);
        return expected?.k === 'set' ? expected : setOf(T.unknown, full.startsWith('BTree'));
      }
      if (full === 'Value::null' || full === 'Value::from') {
        for (const a of expr.args) this.checkExpr(a);
        return T.value;
      }
      if (full === 'std::cmp::min' || full === 'std::cmp::max') {
        if (expr.args.length !== 2) syntaxError(`${full} espera 2 argumentos.`, expr.line, expr.column);
        const a = this.checkExpr(expr.args[0]!, expected);
        const b = this.checkExpr(expr.args[1]!, a);
        return a.k === 'int_var' ? b : a;
      }

      // Host API call (339 operações do Dungeon.exe)
      if (segs.length === 1) {
        const name = segs[0]!.name;
        const sigs = this.hostSigs.get(name);
        if (sigs && !this.funcs.has(name) && !this.lookupVar(name)) {
          this.hostFn(name, expr.line, expr.column);
          return this.checkHostCall(name, sigs, expr.args, expr.line, expr.column);
        }
      }

      // Tuple struct constructor: Point(1, 2)
      const sd = this.structs.get(this.aliases.get(full) ?? full) ?? this.structs.get(full);
      if (sd && sd.kind === 'tuple') {
        if (expr.args.length !== sd.fields.length)
          syntaxError(`Struct '${sd.name}' espera ${sd.fields.length} campos.`, expr.line, expr.column);
        expr.args.forEach((a, i) => this.checkExpr(a, sd.fields[i]!.ty));
        return { k: 'struct', def: sd, args: [] };
      }

      // Enum tuple variant constructor: MyEnum::Var(x)
      if (segs.length >= 2) {
        const ename = segs
          .slice(0, -1)
          .map((s) => s.name)
          .join('::');
        const vname = segs[segs.length - 1]!.name;
        const ed = this.enums.get(this.aliases.get(ename) ?? ename) ?? this.enums.get(ename);
        if (ed) {
          const v = ed.variants.find((x) => x.name === vname);
          if (!v)
            syntaxError(
              `Variante '${vname}' não existe em '${ed.name}'.`,
              expr.line,
              expr.column,
              'unknown-name',
            );
          if (expr.args.length !== v.fields.length)
            syntaxError(
              `Variante '${ed.name}::${vname}' espera ${v.fields.length} argumento(s).`,
              expr.line,
              expr.column,
            );
          expr.args.forEach((a, i) => this.checkExpr(a, v.fields[i]!.ty));
          return { k: 'enum', def: ed, args: [] };
        }
        // Associated function: Type::method(...)
        const resolvedType = this.aliases.get(ename) ?? ename;
        const m = this.methods.get(resolvedType)?.get(vname) ?? this.methods.get(ename)?.get(vname);
        if (m) return this.checkFnCall(m, expr.args, segs[segs.length - 1]?.args, expr.line, expr.column);
      }

      // User function call (com alias ou módulo)
      const fnName = this.aliases.get(full) ?? full;
      const fn = this.funcs.get(fnName);
      if (fn) return this.checkFnCall(fn, expr.args, segs[segs.length - 1]?.args, expr.line, expr.column);
    }

    // Chamada de closure / valor fn
    const ct = this.checkExpr(expr.callee);
    if (ct.k === 'fn') {
      if (ct.params.length !== expr.args.length)
        syntaxError(
          `Esperado ${ct.params.length} argumento(s), recebido ${expr.args.length}.`,
          expr.line,
          expr.column,
        );
      expr.args.forEach((a, i) => this.checkExpr(a, ct.params[i]));
      return ct.ret;
    }
    if (ct.k === 'unknown') {
      for (const a of expr.args) this.checkExpr(a);
      return T.unknown;
    }
    syntaxError(`Expressão do tipo '${formatTy(ct)}' não é chamável.`, expr.line, expr.column);
  }

  private checkFnCall(
    entry: FuncEntry,
    args: Expr[],
    explicitTypeArgs: TypeSyn[] | undefined,
    line: number,
    col: number,
  ): Ty {
    if (entry.params.length !== args.length)
      syntaxError(
        `Função '${entry.item.name}' espera ${entry.params.length} argumento(s), recebeu ${args.length}.`,
        line,
        col,
      );
    const subst = new Map<string, Ty>();
    const tparams = entry.item.generics.filter((g) => g.kind === 'type');
    if (explicitTypeArgs) {
      tparams.forEach((tp, i) => {
        if (explicitTypeArgs[i]) subst.set(tp.name, this.resolveType(explicitTypeArgs[i]!));
      });
    }
    args.forEach((a, i) => {
      const pt = entry.params[i]!;
      const at = this.checkExpr(a, pt.k === 'param' ? subst.get(pt.name) : pt);
      this.unifyParam(pt, defaultLiteral(at), subst, a.line, a.column);
    });
    // Verifica trait bounds dos parâmetros genéricos!
    for (const tp of tparams) {
      const boundTy = subst.get(tp.name);
      if (!boundTy) continue;
      const allBounds = [...tp.bounds];
      for (const w of entry.item.where) if (w.target === tp.name) allBounds.push(...w.bounds);
      for (const b of allBounds) {
        if (b.startsWith("'")) continue;
        if (!this.hasTrait(boundTy, b)) {
          syntaxError(
            `Tipo '${formatTy(boundTy)}' não implementa o trait '${b}' exigido por '${entry.item.name}'.`,
            line,
            col,
          );
        }
      }
    }
    return this.applySubst(entry.ret, subst);
  }

  private unifyParam(param: Ty, actual: Ty, subst: Map<string, Ty>, line: number, col: number) {
    if (tyAssignable(actual, param)) return;
    if (param.k === 'param') {
      const existing = subst.get(param.name);
      if (!existing) subst.set(param.name, actual);
      else if (!tyAssignable(actual, existing) && !tyAssignable(existing, actual))
        syntaxError(
          `Argumento genérico '${param.name}' conflitante: '${formatTy(existing)}' vs '${formatTy(actual)}'.`,
          line,
          col,
        );
      return;
    }
    if (param.k === 'ref' && actual.k === 'ref') {
      this.unifyParam(param.inner, actual.inner, subst, line, col);
      return;
    }
    if (param.k === 'slice' && (actual.k === 'vec' || actual.k === 'array' || actual.k === 'slice')) {
      this.unifyParam(param.inner, actual.inner, subst, line, col);
      return;
    }
    if (param.k === 'vec' && actual.k === 'vec') {
      this.unifyParam(param.inner, actual.inner, subst, line, col);
      return;
    }
    if (param.k === 'option' && actual.k === 'option') {
      this.unifyParam(param.inner, actual.inner, subst, line, col);
      return;
    }
    if (!tyAssignable(actual, param)) {
      syntaxError(
        `Argumento incompatível: esperado '${formatTy(param)}', encontrado '${formatTy(actual)}'.`,
        line,
        col,
      );
    }
  }

  private applySubst(t: Ty, subst: Map<string, Ty>): Ty {
    if (t.k === 'param') return subst.get(t.name) ?? t;
    if (t.k === 'ref') return refOf(this.applySubst(t.inner, subst), t.mut, t.lifetime);
    if (t.k === 'vec') return vecOf(this.applySubst(t.inner, subst));
    if (t.k === 'option') return optOf(this.applySubst(t.inner, subst));
    if (t.k === 'result') return resOf(this.applySubst(t.ok, subst), this.applySubst(t.err, subst));
    if (t.k === 'box') return boxOf(this.applySubst(t.inner, subst));
    if (t.k === 'tuple') return { k: 'tuple', elems: t.elems.map((e) => this.applySubst(e, subst)) };
    return t;
  }

  private checkHostCall(
    name: string,
    sigs: readonly JavaHostSignature[],
    args: Expr[],
    line: number,
    col: number,
  ): Ty {
    const argTypes = args.map((a) => this.checkExpr(a));
    for (const sig of sigs) {
      if (sig.params.length !== args.length) continue;
      let ok = true;
      for (let i = 0; i < sig.params.length; i++) {
        const expected = apiTy(sig.params[i]!, 'param', this.apiEnums, name);
        const actual = argTypes[i]!;
        if (expected.k === 'value') continue; // Value aceita qualquer valor na fronteira
        // Aceita Vec<T> onde &[T] é esperado ou &String onde &str é esperado
        const vecToSlice =
          expected.k === 'ref' &&
          expected.inner.k === 'slice' &&
          actual.k === 'vec' &&
          tyEquals(actual.inner, expected.inner.inner);
        const strOwned =
          expected.k === 'ref' &&
          expected.inner.k === 'prim' &&
          expected.inner.p === 'str' &&
          actual.k === 'string';
        const intCompat = isInt(expected) && isInt(actual);
        if (!tyAssignable(actual, expected) && !vecToSlice && !strOwned && !intCompat) {
          ok = false;
          break;
        }
      }
      if (ok) return apiTy(sig.result, 'result', this.apiEnums, name);
    }
    syntaxError(`Argumentos incompatíveis para '${name}(${argTypes.map(formatTy).join(', ')})'.`, line, col);
  }

  private checkMethod(expr: Extract<Expr, { tag: 'method' }>, expected?: Ty): Ty {
    const rt = this.checkExpr(expr.recv);
    const base = rt.k === 'ref' || rt.k === 'box' ? rt.inner : rt;
    const m = expr.name;

    // Métodos definidos pelo usuário (impl)
    const tname = this.typeKey(base);
    if (tname) {
      const um = this.methods.get(tname)?.get(m);
      if (um) {
        const nonSelfParams = um.params.slice(1);
        if (nonSelfParams.length !== expr.args.length)
          syntaxError(
            `Método '${m}' espera ${nonSelfParams.length} argumento(s), recebeu ${expr.args.length}.`,
            expr.line,
            expr.column,
          );
        expr.args.forEach((a, i) => this.checkExpr(a, nonSelfParams[i]));
        return um.ret;
      }
    }

    // clone()
    if (m === 'clone' && expr.args.length === 0) return base;

    // Option<T>
    if (base.k === 'option') {
      if (m === 'is_some' || m === 'is_none') return T.bool;
      if (m === 'unwrap' || m === 'expect') {
        for (const a of expr.args) this.checkExpr(a);
        return base.inner;
      }
      if (m === 'unwrap_or') {
        const d = this.checkExpr(expr.args[0]!, base.inner);
        return base.inner.k === 'unknown' ? d : base.inner;
      }
      if (m === 'unwrap_or_else') {
        const f = this.checkExpr(expr.args[0]!);
        return f.k === 'fn' ? f.ret : base.inner;
      }
      if (m === 'map') {
        const f = this.checkExpr(expr.args[0]!, { k: 'fn', params: [base.inner], ret: T.unknown });
        return optOf(f.k === 'fn' ? f.ret : T.unknown);
      }
      if (m === 'and_then') {
        const f = this.checkExpr(expr.args[0]!, { k: 'fn', params: [base.inner], ret: optOf(T.unknown) });
        return f.k === 'fn' ? f.ret : optOf(T.unknown);
      }
      if (m === 'as_ref') return optOf(refOf(base.inner));
      if (m === 'ok_or') {
        const e = this.checkExpr(expr.args[0]!);
        return resOf(base.inner, e);
      }
    }

    // Result<T, E>
    if (base.k === 'result') {
      if (m === 'is_ok' || m === 'is_err') return T.bool;
      if (m === 'unwrap' || m === 'expect') {
        for (const a of expr.args) this.checkExpr(a);
        return base.ok;
      }
      if (m === 'unwrap_err') return base.err;
      if (m === 'unwrap_or') {
        this.checkExpr(expr.args[0]!, base.ok);
        return base.ok;
      }
      if (m === 'ok') return optOf(base.ok);
      if (m === 'err') return optOf(base.err);
      if (m === 'map') {
        const f = this.checkExpr(expr.args[0]!, { k: 'fn', params: [base.ok], ret: T.unknown });
        return resOf(f.k === 'fn' ? f.ret : T.unknown, base.err);
      }
      if (m === 'map_err') {
        const f = this.checkExpr(expr.args[0]!, { k: 'fn', params: [base.err], ret: T.unknown });
        return resOf(base.ok, f.k === 'fn' ? f.ret : T.unknown);
      }
    }

    // String / &str
    if (base.k === 'string' || (base.k === 'prim' && base.p === 'str')) {
      for (const a of expr.args) this.checkExpr(a);
      if (m === 'len') return T.usize;
      if (m === 'is_empty' || m === 'contains' || m === 'starts_with' || m === 'ends_with') return T.bool;
      if (
        m === 'to_string' ||
        m === 'to_owned' ||
        m === 'to_uppercase' ||
        m === 'to_lowercase' ||
        m === 'replace' ||
        m === 'repeat'
      )
        return T.string;
      if (m === 'as_str' || m === 'trim') return strRef();
      if (m === 'push_str' || m === 'push' || m === 'clear') return T.unit;
      if (m === 'chars') return { k: 'iter', item: T.char };
      if (m === 'split') return { k: 'iter', item: strRef() };
      if (m === 'parse') {
        const tt = expr.turbo?.[0] ? this.resolveType(expr.turbo[0]) : T.i32;
        return resOf(tt, T.string);
      }
    }

    // Vec<T> / [T; N] / &[T]
    if (base.k === 'vec' || base.k === 'array' || base.k === 'slice') {
      if (m === 'len') return T.usize;
      if (m === 'is_empty' || m === 'contains') {
        for (const a of expr.args) this.checkExpr(a);
        return T.bool;
      }
      if (m === 'push') {
        const at = this.checkExpr(expr.args[0]!, base.inner.k === 'unknown' ? undefined : base.inner);
        if (base.inner.k === 'unknown') base.inner = defaultLiteral(at);
        return T.unit;
      }
      if (m === 'pop') return optOf(base.inner);
      if (m === 'get' || m === 'first' || m === 'last') {
        for (const a of expr.args) this.checkExpr(a);
        return optOf(refOf(base.inner));
      }
      if (m === 'remove') {
        this.checkExpr(expr.args[0]!, T.usize);
        return base.inner;
      }
      if (
        m === 'insert' ||
        m === 'swap' ||
        m === 'truncate' ||
        m === 'clear' ||
        m === 'reverse' ||
        m === 'sort' ||
        m === 'dedup' ||
        m === 'extend'
      ) {
        for (const a of expr.args) this.checkExpr(a);
        return T.unit;
      }
      if (m === 'sort_by' || m === 'retain') {
        this.checkExpr(expr.args[0]!);
        return T.unit;
      }
      if (m === 'to_vec') return vecOf(base.inner);
      if (m === 'as_slice') return refOf(sliceOf(base.inner));
      if (m === 'iter') return { k: 'iter', item: refOf(base.inner) };
      if (m === 'iter_mut') return { k: 'iter', item: refOf(base.inner, true) };
      if (m === 'into_iter') return { k: 'iter', item: base.inner };
      if (m === 'join') {
        this.checkExpr(expr.args[0]!);
        return T.string;
      }
    }

    // HashMap / BTreeMap
    if (base.k === 'map') {
      if (m === 'len') return T.usize;
      if (m === 'is_empty' || m === 'contains_key') {
        for (const a of expr.args) this.checkExpr(a);
        return T.bool;
      }
      if (m === 'insert') {
        const kt = this.checkExpr(expr.args[0]!, base.key.k === 'unknown' ? undefined : base.key);
        const vt = this.checkExpr(expr.args[1]!, base.val.k === 'unknown' ? undefined : base.val);
        if (base.key.k === 'unknown') base.key = defaultLiteral(kt);
        else if (!tyAssignable(kt, base.key))
          syntaxError(
            `Chave incompatível no HashMap: esperado '${formatTy(base.key)}', encontrado '${formatTy(kt)}'.`,
            expr.args[0]!.line,
            expr.args[0]!.column,
          );
        if (base.val.k === 'unknown') base.val = defaultLiteral(vt);
        else if (!tyAssignable(vt, base.val))
          syntaxError(
            `Valor incompatível no HashMap: esperado '${formatTy(base.val)}', encontrado '${formatTy(vt)}'.`,
            expr.args[1]!.line,
            expr.args[1]!.column,
          );
        return optOf(base.val);
      }
      if (m === 'get') {
        this.checkExpr(expr.args[0]!);
        return optOf(refOf(base.val));
      }
      if (m === 'get_mut') {
        this.checkExpr(expr.args[0]!);
        return optOf(refOf(base.val, true));
      }
      if (m === 'remove') {
        this.checkExpr(expr.args[0]!);
        return optOf(base.val);
      }
      if (m === 'clear') return T.unit;
      if (m === 'keys') return { k: 'iter', item: refOf(base.key) };
      if (m === 'values') return { k: 'iter', item: refOf(base.val) };
      if (m === 'iter') return { k: 'iter', item: { k: 'tuple', elems: [refOf(base.key), refOf(base.val)] } };
    }

    // HashSet / BTreeSet
    if (base.k === 'set') {
      if (m === 'len') return T.usize;
      if (m === 'is_empty' || m === 'contains' || m === 'remove') {
        for (const a of expr.args) this.checkExpr(a);
        return T.bool;
      }
      if (m === 'insert') {
        const et = this.checkExpr(expr.args[0]!, base.elem.k === 'unknown' ? undefined : base.elem);
        if (base.elem.k === 'unknown') base.elem = defaultLiteral(et);
        else if (!tyAssignable(et, base.elem))
          syntaxError(
            `Elemento incompatível no HashSet: esperado '${formatTy(base.elem)}', encontrado '${formatTy(et)}'.`,
            expr.args[0]!.line,
            expr.args[0]!.column,
          );
        return T.bool;
      }
      if (m === 'clear') return T.unit;
      if (m === 'iter') return { k: 'iter', item: refOf(base.elem) };
    }

    // Iteradores & Range
    if (base.k === 'iter' || base.k === 'range') {
      const item = base.k === 'iter' ? base.item : base.inner;
      if (m === 'map') {
        const f = this.checkExpr(expr.args[0]!, { k: 'fn', params: [item], ret: T.unknown });
        return { k: 'iter', item: f.k === 'fn' ? f.ret : T.unknown };
      }
      if (m === 'filter') {
        this.checkExpr(expr.args[0]!, { k: 'fn', params: [refOf(item)], ret: T.bool });
        return { k: 'iter', item };
      }
      if (m === 'enumerate') return { k: 'iter', item: { k: 'tuple', elems: [T.usize, item] } };
      if (m === 'zip') {
        const other = this.checkExpr(expr.args[0]!);
        const oitem = other.k === 'iter' ? other.item : other.k === 'range' ? other.inner : T.unknown;
        return { k: 'iter', item: { k: 'tuple', elems: [item, oitem] } };
      }
      if (m === 'take' || m === 'skip') {
        this.checkExpr(expr.args[0]!, T.usize);
        return { k: 'iter', item };
      }
      if (m === 'rev' || m === 'copied' || m === 'cloned') {
        return {
          k: 'iter',
          item: (m === 'copied' || m === 'cloned') && item.k === 'ref' ? item.inner : item,
        };
      }
      if (m === 'count') return T.usize;
      if (m === 'sum')
        return expr.turbo?.[0] ? this.resolveType(expr.turbo[0]) : item.k === 'ref' ? item.inner : item;
      if (m === 'min' || m === 'max') return optOf(item);
      if (m === 'any' || m === 'all') {
        this.checkExpr(expr.args[0]!, { k: 'fn', params: [item], ret: T.bool });
        return T.bool;
      }
      if (m === 'find') {
        this.checkExpr(expr.args[0]!, { k: 'fn', params: [refOf(item)], ret: T.bool });
        return optOf(item);
      }
      if (m === 'fold') {
        const init = this.checkExpr(expr.args[0]!);
        this.checkExpr(expr.args[1]!, { k: 'fn', params: [init, item], ret: init });
        return init;
      }
      if (m === 'collect') {
        if (expr.turbo?.[0]) {
          const tt = this.resolveType(expr.turbo[0]);
          if (tt.k === 'vec' && tt.inner.k === 'unknown') return vecOf(item);
          return tt;
        }
        return expected?.k === 'vec' ||
          expected?.k === 'string' ||
          expected?.k === 'set' ||
          expected?.k === 'map'
          ? expected
          : vecOf(item);
      }
    }

    // Value (dungeon::Value)
    if (base.k === 'value') {
      for (const a of expr.args) this.checkExpr(a);
      if (
        m === 'is_null' ||
        m === 'is_bool' ||
        m === 'is_int' ||
        m === 'is_float' ||
        m === 'is_string' ||
        m === 'is_list' ||
        m === 'is_enum'
      )
        return T.bool;
      if (m === 'as_bool') return T.bool;
      if (m === 'as_int' || m === 'as_i32') return T.i32;
      if (m === 'as_i64') return T.i64;
      if (m === 'as_float' || m === 'as_f64') return T.f64;
      if (m === 'as_string' || m === 'enum_name') return T.string;
      if (m === 'as_list') return vecOf(T.value);
    }

    // Métodos numéricos & char & to_string
    if (m === 'to_string' && expr.args.length === 0) return T.string;
    if (isNum(base)) {
      for (const a of expr.args) this.checkExpr(a);
      if (
        [
          'abs',
          'min',
          'max',
          'clamp',
          'pow',
          'sqrt',
          'floor',
          'ceil',
          'round',
          'saturating_sub',
          'saturating_add',
        ].includes(m)
      )
        return defaultLiteral(base);
    }
    if (base.k === 'prim' && base.p === 'char') {
      if (
        [
          'is_ascii_digit',
          'is_alphabetic',
          'is_alphanumeric',
          'is_whitespace',
          'is_uppercase',
          'is_lowercase',
        ].includes(m)
      )
        return T.bool;
      if (m === 'to_ascii_uppercase' || m === 'to_ascii_lowercase') return T.char;
    }

    if (base.k === 'unknown' || base.k === 'param') {
      for (const a of expr.args) this.checkExpr(a);
      return T.unknown;
    }

    syntaxError(
      `Método '${m}' não encontrado para o tipo '${formatTy(rt)}'.`,
      expr.line,
      expr.column,
      'unknown-name',
    );
  }

  private checkMacro(expr: Extract<Expr, { tag: 'macro' }>, expected?: Ty): Ty {
    switch (expr.name) {
      case 'println':
      case 'print':
        for (const a of expr.args) this.checkExpr(a);
        return T.unit;
      case 'format':
        for (const a of expr.args) this.checkExpr(a);
        return T.string;
      case 'vec': {
        this.syntax('list', expr.line, expr.column);
        if (expr.repeat) {
          const el = defaultLiteral(
            this.checkExpr(expr.repeat.elem, expected?.k === 'vec' ? expected.inner : undefined),
          );
          const cnt = this.checkExpr(expr.repeat.count, T.usize);
          if (!isInt(cnt))
            syntaxError(
              'Quantidade em vec![v; n] deve ser inteira.',
              expr.repeat.count.line,
              expr.repeat.count.column,
            );
          return vecOf(el);
        }
        let elTy: Ty = expected?.k === 'vec' ? expected.inner : T.unknown;
        for (const a of expr.args) {
          const t = this.checkExpr(a, elTy.k === 'unknown' ? undefined : elTy);
          if (elTy.k === 'unknown') elTy = defaultLiteral(t);
          else if (!tyAssignable(t, elTy))
            syntaxError(
              `Elemento em vec! incompatível: esperado '${formatTy(elTy)}', encontrado '${formatTy(t)}'.`,
              a.line,
              a.column,
            );
        }
        return vecOf(elTy);
      }
      case 'assert':
        if (expr.args.length < 1) syntaxError('assert! exige condição.', expr.line, expr.column);
        this.checkExpr(expr.args[0]!, T.bool);
        for (let i = 1; i < expr.args.length; i++) this.checkExpr(expr.args[i]!);
        return T.unit;
      case 'assert_eq':
      case 'assert_ne':
        if (expr.args.length < 2) syntaxError(`${expr.name}! exige 2 argumentos.`, expr.line, expr.column);
        for (const a of expr.args) this.checkExpr(a);
        return T.unit;
      case 'panic':
      case 'todo':
      case 'unimplemented':
      case 'unreachable':
        this.syntax('exceptions', expr.line, expr.column);
        for (const a of expr.args) this.checkExpr(a);
        return T.never;
      case 'matches':
        if (expr.matchPat) {
          const et = this.checkExpr(expr.matchPat.expr);
          this.pushScope();
          this.bindPat(expr.matchPat.pat, et);
          if (expr.matchPat.guard) this.checkExpr(expr.matchPat.guard, T.bool);
          this.popScope();
        }
        return T.bool;
      case 'dbg':
        return expr.args[0] ? this.checkExpr(expr.args[0]!, expected) : T.unit;
      default:
        syntaxError(`Macro '${expr.name}!' não suportada.`, expr.line, expr.column, 'unsupported');
    }
  }
}

export function checkRust(source: string, context: ValidationContext): Model {
  const unit = parseRust(source);
  return new Checker(context).checkUnit(unit);
}
