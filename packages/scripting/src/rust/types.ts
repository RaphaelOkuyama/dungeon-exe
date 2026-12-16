/** Sistema de tipos estático do subconjunto Rust 2021. */

export type PrimKind =
  | 'bool'
  | 'char'
  | 'i8'
  | 'i16'
  | 'i32'
  | 'i64'
  | 'isize'
  | 'u8'
  | 'u16'
  | 'u32'
  | 'u64'
  | 'usize'
  | 'f32'
  | 'f64'
  | 'str'
  | 'unit'
  | 'never';

export interface StructDef {
  name: string;
  kind: 'named' | 'tuple' | 'unit';
  fields: { name: string; ty: Ty }[];
  derives: Set<string>;
  hasDrop: boolean;
  lifetimes: string[];
  typeParams: string[];
}

export interface EnumVariantDef {
  name: string;
  kind: 'unit' | 'tuple' | 'named';
  fields: { name: string; ty: Ty }[];
  discriminant: number;
}

export interface EnumDef {
  name: string;
  variants: EnumVariantDef[];
  derives: Set<string>;
  hasDrop: boolean;
  api?: string; // catálogo da API (Resource, Enemy, Direction...)
  typeParams: string[];
}

export type Ty =
  | { k: 'prim'; p: PrimKind }
  | { k: 'int_var' } // literal inteiro não tipado (default i32)
  | { k: 'float_var' } // literal float não tipado (default f64)
  | { k: 'string' }
  | { k: 'value' } // dungeon::Value (fronteira Object)
  | { k: 'ref'; mut: boolean; lifetime?: string; inner: Ty }
  | { k: 'slice'; inner: Ty }
  | { k: 'array'; inner: Ty; len: number }
  | { k: 'tuple'; elems: Ty[] }
  | { k: 'vec'; inner: Ty }
  | { k: 'box'; inner: Ty }
  | { k: 'option'; inner: Ty }
  | { k: 'result'; ok: Ty; err: Ty }
  | { k: 'map'; key: Ty; val: Ty; btree?: boolean }
  | { k: 'set'; elem: Ty; btree?: boolean }
  | { k: 'range'; inner: Ty; inclusive: boolean }
  | { k: 'iter'; item: Ty }
  | { k: 'struct'; def: StructDef; args: Ty[] }
  | { k: 'enum'; def: EnumDef; args: Ty[] }
  | { k: 'fn'; params: Ty[]; ret: Ty }
  | { k: 'param'; name: string }
  | { k: 'unknown' };

export const T = {
  bool: { k: 'prim', p: 'bool' } as Ty,
  char: { k: 'prim', p: 'char' } as Ty,
  i8: { k: 'prim', p: 'i8' } as Ty,
  i16: { k: 'prim', p: 'i16' } as Ty,
  i32: { k: 'prim', p: 'i32' } as Ty,
  i64: { k: 'prim', p: 'i64' } as Ty,
  isize: { k: 'prim', p: 'isize' } as Ty,
  u8: { k: 'prim', p: 'u8' } as Ty,
  u16: { k: 'prim', p: 'u16' } as Ty,
  u32: { k: 'prim', p: 'u32' } as Ty,
  u64: { k: 'prim', p: 'u64' } as Ty,
  usize: { k: 'prim', p: 'usize' } as Ty,
  f32: { k: 'prim', p: 'f32' } as Ty,
  f64: { k: 'prim', p: 'f64' } as Ty,
  str: { k: 'prim', p: 'str' } as Ty,
  unit: { k: 'prim', p: 'unit' } as Ty,
  never: { k: 'prim', p: 'never' } as Ty,
  intVar: { k: 'int_var' } as Ty,
  floatVar: { k: 'float_var' } as Ty,
  string: { k: 'string' } as Ty,
  value: { k: 'value' } as Ty,
  unknown: { k: 'unknown' } as Ty,
};

export const refOf = (inner: Ty, mut = false, lifetime?: string): Ty => ({ k: 'ref', mut, lifetime, inner });
export const strRef = (lifetime?: string): Ty => refOf(T.str, false, lifetime);
export const vecOf = (inner: Ty): Ty => ({ k: 'vec', inner });
export const sliceOf = (inner: Ty): Ty => ({ k: 'slice', inner });
export const optOf = (inner: Ty): Ty => ({ k: 'option', inner });
export const resOf = (ok: Ty, err: Ty): Ty => ({ k: 'result', ok, err });
export const boxOf = (inner: Ty): Ty => ({ k: 'box', inner });
export const mapOf = (key: Ty, val: Ty, btree = false): Ty => ({ k: 'map', key, val, btree });
export const setOf = (elem: Ty, btree = false): Ty => ({ k: 'set', elem, btree });

export const INT_PRIMS = new Set<PrimKind>([
  'i8',
  'i16',
  'i32',
  'i64',
  'isize',
  'u8',
  'u16',
  'u32',
  'u64',
  'usize',
]);
export const SIGNED_PRIMS = new Set<PrimKind>(['i8', 'i16', 'i32', 'i64', 'isize']);
export const FLOAT_PRIMS = new Set<PrimKind>(['f32', 'f64']);

export function isInt(t: Ty): boolean {
  return t.k === 'int_var' || (t.k === 'prim' && INT_PRIMS.has(t.p));
}
export function isFloat(t: Ty): boolean {
  return t.k === 'float_var' || (t.k === 'prim' && FLOAT_PRIMS.has(t.p));
}
export function isNum(t: Ty): boolean {
  return isInt(t) || isFloat(t);
}
export function defaultLiteral(t: Ty): Ty {
  if (t.k === 'int_var') return T.i32;
  if (t.k === 'float_var') return T.f64;
  return t;
}

/** Determina se o tipo implementa semântica Copy (não invalida origem ao mover). */
export function isCopyType(t: Ty): boolean {
  switch (t.k) {
    case 'prim':
      return t.p !== 'str';
    case 'int_var':
    case 'float_var':
    case 'fn':
    case 'unknown':
      return true;
    case 'ref':
      return !t.mut; // &T é Copy, &mut T NÃO é Copy!
    case 'tuple':
      return t.elems.every(isCopyType);
    case 'array':
      return isCopyType(t.inner);
    case 'option':
      return isCopyType(t.inner);
    case 'result':
      return isCopyType(t.ok) && isCopyType(t.err);
    case 'struct':
      return t.def.derives.has('Copy') && !t.def.hasDrop;
    case 'enum':
      return !!t.def.api || (t.def.derives.has('Copy') && !t.def.hasDrop);
    case 'string':
    case 'vec':
    case 'box':
    case 'map':
    case 'set':
    case 'value':
    case 'slice':
    case 'range':
    case 'iter':
    case 'param':
      return false;
  }
}

export function tyEquals(a: Ty, b: Ty): boolean {
  if (a.k === 'unknown' || b.k === 'unknown') return true;
  if (a.k === 'prim' && a.p === 'never') return true;
  if (b.k === 'prim' && b.p === 'never') return true;
  if (a.k === 'int_var' && isInt(b)) return true;
  if (b.k === 'int_var' && isInt(a)) return true;
  if (a.k === 'float_var' && isFloat(b)) return true;
  if (b.k === 'float_var' && isFloat(a)) return true;
  if (a.k !== b.k) return false;
  switch (a.k) {
    case 'prim':
      return a.p === (b as typeof a).p;
    case 'string':
    case 'value':
    case 'int_var':
    case 'float_var':
      return true;
    case 'ref': {
      const rb = b as typeof a;
      return a.mut === rb.mut && tyEquals(a.inner, rb.inner);
    }
    case 'slice':
    case 'vec':
    case 'box':
    case 'option':
      return tyEquals(a.inner, (b as typeof a).inner);
    case 'iter':
      return tyEquals(a.item, (b as typeof a).item);
    case 'array': {
      const ab = b as typeof a;
      return a.len === ab.len && tyEquals(a.inner, ab.inner);
    }
    case 'tuple': {
      const tb = b as typeof a;
      return a.elems.length === tb.elems.length && a.elems.every((e, i) => tyEquals(e, tb.elems[i]!));
    }
    case 'result': {
      const rb = b as typeof a;
      return tyEquals(a.ok, rb.ok) && tyEquals(a.err, rb.err);
    }
    case 'map': {
      const mb = b as typeof a;
      return tyEquals(a.key, mb.key) && tyEquals(a.val, mb.val);
    }
    case 'set':
      return tyEquals(a.elem, (b as typeof a).elem);
    case 'range':
      return tyEquals(a.inner, (b as typeof a).inner);
    case 'struct': {
      const sb = b as typeof a;
      return (
        a.def.name === sb.def.name &&
        a.args.length === sb.args.length &&
        a.args.every((x, i) => tyEquals(x, sb.args[i]!))
      );
    }
    case 'enum': {
      const eb = b as typeof a;
      return (
        a.def.name === eb.def.name &&
        a.args.length === eb.args.length &&
        a.args.every((x, i) => tyEquals(x, eb.args[i]!))
      );
    }
    case 'fn': {
      const fb = b as typeof a;
      return (
        a.params.length === fb.params.length &&
        a.params.every((p, i) => tyEquals(p, fb.params[i]!)) &&
        tyEquals(a.ret, fb.ret)
      );
    }
    case 'param':
      return a.name === (b as typeof a).name;
  }
}

/** Verifica compatibilidade considerando deref coercion (&String -> &str, &Vec<T> -> &[T], &mut T -> &T). */
export function tyAssignable(actual: Ty, expected: Ty): boolean {
  if (tyEquals(actual, expected)) return true;
  if (expected.k === 'ref' && actual.k === 'ref') {
    // &&T -> &T (deref coercion encadeada)
    if (actual.inner.k === 'ref' && tyAssignable(actual.inner, expected)) return true;
    // &mut T -> &T
    if (actual.mut && !expected.mut && tyAssignable(refOf(actual.inner, false), expected)) return true;
    // &String -> &str
    if (
      !expected.mut &&
      expected.inner.k === 'prim' &&
      expected.inner.p === 'str' &&
      actual.inner.k === 'string'
    )
      return true;
    // &Vec<T> -> &[T], &[T; N] -> &[T]
    if (expected.inner.k === 'slice') {
      if (actual.inner.k === 'vec' && tyEquals(actual.inner.inner, expected.inner.inner)) return true;
      if (actual.inner.k === 'array' && tyEquals(actual.inner.inner, expected.inner.inner)) return true;
    }
    // &Box<T> -> &T
    if (actual.inner.k === 'box' && tyEquals(actual.inner.inner, expected.inner)) return true;
  }
  return false;
}

export function formatTy(t: Ty): string {
  switch (t.k) {
    case 'prim':
      return t.p === 'unit' ? '()' : t.p === 'never' ? '!' : t.p;
    case 'int_var':
      return '{integer}';
    case 'float_var':
      return '{float}';
    case 'string':
      return 'String';
    case 'value':
      return 'Value';
    case 'ref':
      return `&${t.lifetime ? t.lifetime + ' ' : ''}${t.mut ? 'mut ' : ''}${formatTy(t.inner)}`;
    case 'slice':
      return `[${formatTy(t.inner)}]`;
    case 'array':
      return `[${formatTy(t.inner)}; ${t.len}]`;
    case 'tuple':
      return `(${t.elems.map(formatTy).join(', ')})`;
    case 'vec':
      return `Vec<${formatTy(t.inner)}>`;
    case 'box':
      return `Box<${formatTy(t.inner)}>`;
    case 'option':
      return `Option<${formatTy(t.inner)}>`;
    case 'result':
      return `Result<${formatTy(t.ok)}, ${formatTy(t.err)}>`;
    case 'map':
      return `${t.btree ? 'BTreeMap' : 'HashMap'}<${formatTy(t.key)}, ${formatTy(t.val)}>`;
    case 'set':
      return `${t.btree ? 'BTreeSet' : 'HashSet'}<${formatTy(t.elem)}>`;
    case 'range':
      return `Range<${formatTy(t.inner)}>`;
    case 'iter':
      return `Iter<${formatTy(t.item)}>`;
    case 'struct':
      return t.args.length ? `${t.def.name}<${t.args.map(formatTy).join(', ')}>` : t.def.name;
    case 'enum':
      return t.args.length ? `${t.def.name}<${t.args.map(formatTy).join(', ')}>` : t.def.name;
    case 'fn':
      return `fn(${t.params.map(formatTy).join(', ')}) -> ${formatTy(t.ret)}`;
    case 'param':
      return t.name;
    case 'unknown':
      return '_';
  }
}

export function intRange(p: PrimKind): [number, number] | null {
  switch (p) {
    case 'i8':
      return [-128, 127];
    case 'i16':
      return [-32768, 32767];
    case 'i32':
      return [-2147483648, 2147483647];
    case 'i64':
    case 'isize':
      return [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
    case 'u8':
      return [0, 255];
    case 'u16':
      return [0, 65535];
    case 'u32':
      return [0, 4294967295];
    case 'u64':
    case 'usize':
      return [0, Number.MAX_SAFE_INTEGER];
    default:
      return null;
  }
}
