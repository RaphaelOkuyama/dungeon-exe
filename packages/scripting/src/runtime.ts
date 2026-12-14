import type { Diagnostic } from './diagnostic';
import type { LanguageId } from './languages';

export interface SourceDocument {
  readonly language: LanguageId;
  readonly code: string;
}

export type LiteralInput =
  null | boolean | number | string | LiteralInput[] | { [key: string]: LiteralInput };

export interface ValidationContext {
  knownFunctions: readonly string[];
  constants: readonly string[];
  unlockedFunctions: readonly string[];
  unlockedSyntax: readonly string[];
  namespaces: Readonly<Record<string, readonly string[]>>;
  javaSignatures?: Readonly<Record<string, readonly JavaHostSignature[]>>;
}

export interface JavaHostSignature {
  readonly params: readonly string[];
  readonly result: string;
  readonly varargs?: boolean;
}

export interface PreparedProgram {
  readonly language: LanguageId;
  readonly hash: string;
  readonly semanticVersion: string;
  readonly diagnostics: readonly Diagnostic[];
  readonly requirements: Readonly<{ syntax: readonly string[]; functions: readonly string[] }>;
  readonly sourceLines: number;
}

export type PreparationResult =
  { ok: true; program: PreparedProgram } | { ok: false; diagnostics: Diagnostic[] };

export interface HostCosts {
  condition: number;
  iteration: number;
  assign: number;
  op: number;
  call: number;
  return: number;
  statement: number;
  collectionOp: number;
  print: number;
}

export interface PendingAction<T> {
  kind: 'message' | 'lock';
  label?: string;
  until: number;
  ready(): boolean;
  finish(): T;
}

export interface ActionReply<T> {
  value: T;
  ticks: number;
  wait?: PendingAction<T>;
}

export interface RuntimeHost<T> {
  costs: HostCosts;
  recursion?(): boolean;
  isCallable(name: string): boolean;
  constant(name: string): T | undefined;
  attr(namespace: string, name: string): T | undefined;
  call(name: string, args: T[]): ActionReply<T>;
  print(text: string): void;
}

export interface RuntimeStep<T> {
  line: number;
  column: number;
  ticks: number;
  wait?: PendingAction<T>;
  /** Parada de depuração antes do comando, sem custo. */
  pause?: true;
}

export interface ScopeView {
  name: string;
  vars: [string, string][];
}

export interface Probe {
  before(line: number, column: number, depth: number): boolean;
  enter?(fn: string, line: number): void;
  leave?(fn: string): void;
}

export interface FrameView {
  fn: string;
  line: number;
  callLine: number;
  args: [string, string][];
}

export interface ValueNode {
  type: string;
  text: string;
  size?: number;
  children?: [string, ValueNode][];
  cycle?: boolean;
  truncated?: boolean;
}

export interface WatchExpression {
  readonly source: string;
}
export interface RuntimeObserver {
  frame(index: number): [string, ValueNode][] | undefined;
  evaluate(expression: WatchExpression): ValueNode;
  condition(expression: WatchExpression, budget: number): boolean;
}

export class ObservationError extends Error {}

export interface ExecutionMeter {
  instructions: number;
  computeTicks: number;
  gameplayTicks: number;
  apiCalls: number;
}

export interface RuntimeExecution<T> {
  next(): IteratorResult<RuntimeStep<T>, void>;
  cancel(): void;
  inspect(): ScopeView[];
  stack(): FrameView[];
  errorStack(): FrameView[];
  depth(): number;
  callNames(): string[];
  setMeter(meter?: ExecutionMeter): void;
  setProbe(probe: Probe | null): void;
}

export interface LanguageRuntime<T, E extends RuntimeExecution<T> = RuntimeExecution<T>> {
  readonly language: LanguageId;
  readonly semanticVersion: string;
  readonly costModel: string;
  readonly capabilities: readonly string[];
  prepare(document: SourceDocument, context: ValidationContext): PreparationResult;
  createExecution(program: PreparedProgram, host: RuntimeHost<T>, meter?: ExecutionMeter): E;
  parseWatch(source: string): WatchExpression;
  observe(execution: E, host: Pick<RuntimeHost<T>, 'attr'>): RuntimeObserver;
  discoverTests(source: string): { names: string[]; error?: string };
  testSource(source: string, name: string): string;
  callSource(source: string, args: LiteralInput[] | undefined, output: string, preferred: string): string;
}

export class HostError extends Error {}

/** Identidade de conteúdo existente, independente da gramática. */
export function codeHash(code: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
