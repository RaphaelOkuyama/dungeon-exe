import type { BoundaryValue } from '../boundaryValue';
import type { RuntimeStep } from '../runtime';
import type { MethodRef } from './compiler';
import type { JavaField, JavaType, Variable } from './syntax';
import { javaNumberText } from './numbers';

export type JavaValue = null | boolean | number | bigint | JavaReference;
export type JavaReference = JavaString | JavaArray | JavaObject | JavaEnum | JavaLambda | JavaNative;
export interface JavaString {
  kind: 'string';
  type: 'String';
  value: string;
}
export interface JavaArray {
  kind: 'array';
  type: JavaType;
  items: JavaValue[];
}
export interface JavaObject {
  kind: 'object';
  type: JavaType;
  fields: Map<JavaField, JavaValue>;
  message?: JavaString | null;
}
export interface JavaLambda {
  kind: 'lambda';
  type: JavaType;
  ref: MethodRef;
  receiver: JavaObject | null;
  scopes: Map<Variable, JavaValue>[];
}
export type JavaPair = [JavaValue, JavaValue];
export interface JavaMap {
  kind: 'map';
  type: JavaType;
  entries: JavaPair[];
  index?: Map<unknown, JavaPair[]>;
  mods?: number;
  fixed?: true;
}
export interface JavaBag {
  kind: 'list' | 'set' | 'queue';
  type: JavaType;
  items: JavaValue[];
  comparator?: JavaValue;
  /** Índice por hash de um conjunto; montado na primeira busca. */
  index?: Map<unknown, JavaValue[]>;
  /** Alterações estruturais, para ConcurrentModificationException. */
  mods?: number;
  /** `List.of` não muda; `Arrays.asList` só troca elementos. */
  fixed?: 'all' | 'size';
  /** Visão viva de um mapa: keySet, values ou entrySet. */
  source?: JavaMap;
}
export interface JavaEnum {
  kind: 'enum';
  type: JavaType;
  name: string;
}
export type JavaNative =
  | JavaBag
  | JavaMap
  | ({ type: JavaType } & (
      | { kind: 'entry'; pair: JavaPair }
      | { kind: 'builder'; text: string }
      | { kind: 'box'; scalar: JavaValue }
      | { kind: 'exception'; message: JavaString | null; cause?: JavaReference }
      | { kind: 'stream' }
    ));

export type JavaStep = RuntimeStep<BoundaryValue | undefined>;
export type JavaWork<T> = Generator<JavaStep, T, void>;
export type JavaScalar = null | boolean | bigint | number | string;
export const reference = (value: JavaValue): value is JavaReference =>
  value !== null && typeof value === 'object';
export const nativeScalar = (value: JavaValue): JavaValue =>
  reference(value) && value.kind === 'box' ? value.scalar : value;
export const string = (value: string): JavaString => ({ kind: 'string', type: 'String', value });

export function javaText(value: JavaValue, type: JavaType): string {
  if (value === null) return 'null';
  if (typeof value === 'number' || typeof value === 'bigint') return javaNumberText(value, type);
  if (typeof value === 'boolean') return String(value);
  if (value.kind === 'string') return value.value;
  if (value.kind === 'builder') return value.text;
  if (value.kind === 'enum') return value.name;
  if (value.kind === 'exception') return throwableText(value.type, value.message);
  return value.type;
}

export function equalsValue(a: JavaValue, b: JavaValue): boolean {
  if (!reference(a) || !reference(b)) return Object.is(a, b);
  if (a.kind === 'string' && b.kind === 'string') return a.value === b.value;
  if (a.kind === 'box' && b.kind === 'box') return a.type === b.type && Object.is(a.scalar, b.scalar);
  return a === b;
}

const utilExceptions = new Set(['NoSuchElementException', 'ConcurrentModificationException']);
export function throwableText(
  type: JavaType,
  message: JavaString | null | undefined,
  library = true,
): string {
  const name = library ? `${utilExceptions.has(type) ? 'java.util' : 'java.lang'}.${type}` : type;
  return message ? `${name}: ${message.value}` : name;
}
