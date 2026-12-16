/** Memória virtual do C: blocos com bytes, mapa de inicialização e sombra de ponteiros. */
import { HostError } from '../runtime';
import type { Func } from './ast';
import { asInt, intInfo, sizeOf, type CType } from './types';

/** Comportamento indefinido detectado: vira erro de execução pedagógico. */
export class CTrap extends Error {}
export const trap = (message: string): never => {
  throw new CTrap(message);
};

export type BlockKind = 'stack' | 'global' | 'heap' | 'literal' | 'host' | 'temp';

export class Block {
  readonly bytes: Uint8Array;
  readonly view: DataView;
  readonly init: Uint8Array;
  ptrs: Map<number, Ptr> | null = null;
  alive = true;
  readonly = false;
  /** Marca do coletor de dados do jogo. */
  mark = 0;
  constructor(
    readonly id: number,
    readonly kind: BlockKind,
    readonly size: number,
    readonly name: string,
  ) {
    this.bytes = new Uint8Array(size);
    this.view = new DataView(this.bytes.buffer);
    this.init = new Uint8Array(size);
  }
  /** Zera e marca como inicializado (globais, calloc, inicializadores com chaves). */
  zero(from = 0, to = this.size) {
    this.bytes.fill(0, from, to);
    this.init.fill(1, from, to);
    this.clearPtrs(from, to - from);
  }
  clearPtrs(off: number, len: number) {
    const ptrs = this.ptrs;
    if (!ptrs || !ptrs.size) return;
    if (len > 64 && ptrs.size < len) {
      for (const k of [...ptrs.keys()]) if (k > off - 8 && k < off + len) ptrs.delete(k);
      return;
    }
    for (let k = off - 7; k < off + len; k++) ptrs.delete(k);
  }
  setPtr(off: number, p: Ptr) {
    (this.ptrs ??= new Map()).set(off, p);
  }
}

export class Ptr {
  constructor(
    readonly b: Block | null,
    readonly o: number,
    readonly f: Func | null = null,
  ) {}
}
export const NULL = new Ptr(null, 0);
export const isNull = (p: Ptr) => !p.b && !p.f;

export type Val = bigint | number | Ptr | Block;

const funcIds = new WeakMap<Func, number>();
let nextFunc = 0;
/** Pseudo-endereço determinístico usado por %p e por conversões para inteiro. */
export function address(p: Ptr): bigint {
  if (p.f) {
    let id = funcIds.get(p.f);
    if (id === undefined) funcIds.set(p.f, (id = ++nextFunc));
    return 0x400000n + BigInt(id) * 16n;
  }
  if (!p.b) return 0n;
  return 0x10000000n + BigInt(p.b.id) * 0x200000n + BigInt(p.o);
}

const describe = (b: Block) =>
  b.kind === 'heap'
    ? `bloco de ${b.size} bytes do ${b.name}`
    : b.kind === 'literal'
      ? 'literal de texto'
      : b.kind === 'host'
        ? `dado do jogo (${b.name})`
        : b.name;

export interface Limits {
  heap: number;
  allocations: number;
  stack: number;
  object: number;
}

export class Memory {
  private nextId = 0;
  heapBytes = 0;
  stackBytes = 0;
  hostBytes = 0;
  /** Blocos vivos que servem de raiz (pilha, globais, heap). */
  readonly roots = new Set<Block>();
  readonly heap = new Set<Block>();
  readonly hosts = new Set<Block>();
  constructor(private limits: Limits) {}

  alloc(kind: BlockKind, size: number, name: string): Block {
    if (size > this.limits.object)
      throw new HostError(`Objeto C de ${size} bytes passa do limite de ${this.limits.object}.`);
    if (kind === 'heap') {
      if (this.heap.size >= this.limits.allocations)
        throw new HostError('Alocações vivas demais (limite de blocos do malloc).');
      if (this.heapBytes + size > this.limits.heap)
        throw new HostError('Orçamento de memória dinâmica excedido.');
      this.heapBytes += size;
    } else if (kind === 'stack') {
      if (this.stackBytes + size > this.limits.stack) throw new HostError('Pilha C esgotada.');
      this.stackBytes += size;
    }
    const b = new Block(++this.nextId, kind, size, name);
    if (kind === 'heap') this.heap.add(b);
    if (kind === 'host') {
      this.hosts.add(b);
      this.hostBytes += size + 16;
    } else if (kind !== 'literal' && kind !== 'temp') this.roots.add(b);
    return b;
  }
  temp(size: number): Block {
    return new Block(0, 'temp', size, 'valor temporário');
  }
  kill(b: Block) {
    if (!b.alive) return;
    b.alive = false;
    this.roots.delete(b);
    if (b.kind === 'stack') this.stackBytes -= b.size;
    if (b.kind === 'heap') {
      this.heap.delete(b);
      this.heapBytes -= b.size;
    }
    if (b.kind === 'host') {
      this.hosts.delete(b);
      this.hostBytes -= b.size + 16;
    }
  }
  free(p: Ptr) {
    if (isNull(p)) return;
    const b = p.b;
    if (!b) return trap('free() recebeu um ponteiro de função.');
    if (b.kind !== 'heap')
      return trap(`free() só libera memória do malloc; este ponteiro aponta para ${describe(b)}.`);
    if (!b.alive) return trap(`free() duplo: ${describe(b)} já foi liberado.`);
    if (p.o !== 0)
      return trap(
        `free() recebeu um ponteiro para o meio do bloco (deslocamento ${p.o}); passe o ponteiro devolvido pelo malloc.`,
      );
    this.kill(b);
  }

  /** Confere um acesso de `size` bytes em `p`. */
  access(p: Ptr, size: number, write: boolean): Block {
    const b = p.b;
    if (!b)
      return trap(
        p.f
          ? 'Ponteiro de função usado como dado.'
          : `Desreferência de ponteiro NULL (${write ? 'escrita' : 'leitura'}).`,
      );
    if (!b.alive)
      return trap(
        b.kind === 'heap'
          ? `Uso de memória já liberada com free() (${describe(b)}).`
          : b.kind === 'stack'
            ? `Ponteiro pendente: ${b.name} já saiu de escopo (a função ou o bloco terminou).`
            : `Uso de ${describe(b)} que não existe mais.`,
      );
    if (p.o < 0 || p.o + size > b.size)
      return trap(
        `Acesso fora dos limites: ${write ? 'escrita' : 'leitura'} de ${size} byte(s) no deslocamento ${p.o} (${describe(b)}, ${b.size} bytes).`,
      );
    if (write && b.readonly)
      return trap(
        b.kind === 'literal'
          ? 'Escrita em literal de texto: copie para um array char antes de alterar.'
          : b.kind === 'host'
            ? 'Os dados devolvidos pelo jogo são somente leitura.'
            : `Escrita em objeto const (${b.name}).`,
      );
    return b;
  }
  private checkInit(b: Block, o: number, size: number, what: string) {
    for (let k = 0; k < size; k++)
      if (!b.init[o + k])
        return trap(
          b.kind === 'heap'
            ? `Leitura de memória não inicializada (${what}; ${describe(b)}): o malloc não zera os bytes.`
            : `Leitura de ${what} sem valor inicial (${b.name}, deslocamento ${o + k}).`,
        );
  }

  read(p: Ptr, t: CType): Val {
    const size = sizeOf(t);
    const b = this.access(p, size, false);
    const o = p.o;
    if (t.k === 'record') {
      const agg = this.temp(size);
      copyInto(agg, 0, b, o, size);
      return agg;
    }
    this.checkInit(b, o, size, t.k === 'ptr' ? 'ponteiro' : 'valor');
    return readRaw(b, o, t);
  }
  write(p: Ptr, t: CType, v: Val) {
    const size = sizeOf(t);
    const b = this.access(p, size, true);
    if (t.k === 'record') {
      copyInto(b, p.o, v as Block, 0, size);
      return;
    }
    writeRaw(b, p.o, t, v);
  }
}

/** Leitura sem verificações (blocos já conferidos). */
export function readRaw(b: Block, o: number, t: CType): Val {
  const v = b.view;
  switch (t.k) {
    case 'float':
      return t.size === 4 ? v.getFloat32(o, true) : v.getFloat64(o, true);
    case 'ptr': {
      const p = b.ptrs?.get(o);
      if (p) return p;
      for (let k = 0; k < 8; k++)
        if (b.bytes[o + k])
          return trap('Estes bytes não guardam um ponteiro válido (foram gravados como outro tipo).');
      return NULL;
    }
    default: {
      const info = intInfo(asInt(t));
      if (info.size === 1)
        return info.signed
          ? BigInt(v.getInt8(o))
          : BigInt(asInt(t).name === 'bool' ? +(v.getUint8(o) !== 0) : v.getUint8(o));
      if (info.size === 2) return BigInt(info.signed ? v.getInt16(o, true) : v.getUint16(o, true));
      if (info.size === 4) return BigInt(info.signed ? v.getInt32(o, true) : v.getUint32(o, true));
      return info.signed ? v.getBigInt64(o, true) : v.getBigUint64(o, true);
    }
  }
}
export function writeRaw(b: Block, o: number, t: CType, x: Val) {
  const v = b.view;
  const size = sizeOf(t);
  b.init.fill(1, o, o + size);
  b.clearPtrs(o, size);
  switch (t.k) {
    case 'float':
      if (t.size === 4) v.setFloat32(o, x as number, true);
      else v.setFloat64(o, x as number, true);
      return;
    case 'ptr': {
      const p = x as Ptr;
      v.setBigUint64(o, address(p), true);
      if (p.b || p.f) b.setPtr(o, p);
      return;
    }
    default: {
      const n = x as bigint;
      if (size === 1) v.setUint8(o, Number(BigInt.asUintN(8, n)));
      else if (size === 2) v.setUint16(o, Number(BigInt.asUintN(16, n)), true);
      else if (size === 4) v.setUint32(o, Number(BigInt.asUintN(32, n)), true);
      else v.setBigUint64(o, BigInt.asUintN(64, n), true);
    }
  }
}
/** Copia bytes, inicialização e ponteiros (memmove: regiões podem se sobrepor). */
export function copyInto(dst: Block, d: number, src: Block, s: number, n: number) {
  if (!n) return;
  const moved = src.ptrs?.size ? [...src.ptrs].filter(([k]) => k >= s && k + 8 <= s + n) : [];
  if (dst === src) {
    dst.bytes.copyWithin(d, s, s + n);
    dst.init.copyWithin(d, s, s + n);
  } else {
    dst.bytes.set(src.bytes.subarray(s, s + n), d);
    dst.init.set(src.init.subarray(s, s + n), d);
  }
  dst.clearPtrs(d, n);
  for (const [k, p] of moved) dst.setPtr(k - s + d, p);
}
