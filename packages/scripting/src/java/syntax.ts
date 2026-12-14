import { ScriptError } from '../types';
import type { Diagnostic } from '../diagnostic';

export interface Site {
  readonly line: number;
  readonly column: number;
  readonly start: number;
  readonly end: number;
}

export type JavaType = string;
export type LiteralKind = 'int' | 'long' | 'float' | 'double' | 'char' | 'boolean' | 'String' | 'null';

export type Expression = Site &
  (
    | { kind: 'literal'; type: LiteralKind; raw: string }
    | { kind: 'name'; name: string }
    | { kind: 'member'; object: Expression; name: string }
    | { kind: 'index'; object: Expression; index: Expression }
    | { kind: 'call'; callee: Expression; args: Expression[] }
    | { kind: 'new'; type: JavaType; args: Expression[] }
    | { kind: 'newArray'; element: JavaType; sizes: (Expression | null)[]; init: Expression | null }
    | { kind: 'arrayInit'; items: Expression[] }
    | { kind: 'unary'; op: string; value: Expression; postfix?: boolean }
    | { kind: 'binary' | 'assign'; op: string; left: Expression; right: Expression }
    | { kind: 'conditional'; test: Expression; yes: Expression; no: Expression }
    | { kind: 'cast' | 'instanceof'; type: JavaType; value: Expression }
    | { kind: 'lambda'; params: Variable[]; body: Expression | Block }
  );

export interface Variable extends Site {
  readonly name: string;
  readonly type: JavaType;
  readonly final: boolean;
  readonly init: Expression | null;
  /** Último parâmetro `T...`; `type` já é o array. */
  readonly varargs?: boolean;
}

export type Block = Site & { kind: 'block'; body: Statement[] };

export type Statement =
  | Block
  | (Site &
      (
        | { kind: 'empty' | 'break' | 'continue' }
        | { kind: 'expr'; expression: Expression }
        | { kind: 'vars'; variables: Variable[] }
        | { kind: 'if'; test: Expression; yes: Statement; no: Statement | null }
        | { kind: 'while' | 'do'; test: Expression; body: Statement }
        | { kind: 'for'; init: Statement[]; test: Expression | null; update: Expression[]; body: Statement }
        | { kind: 'foreach'; variable: Variable; iterable: Expression; body: Statement }
        | {
            kind: 'switch';
            value: Expression;
            cases: { label: Expression | null; body: Statement[]; arrow?: boolean }[];
          }
        | { kind: 'return'; value: Expression | null }
        | { kind: 'throw'; value: Expression }
        | { kind: 'try'; body: Block; catches: { variable: Variable; body: Block }[]; cleanup: Block | null }
      ));

export interface JavaField extends Variable {
  readonly kind: 'field';
  readonly modifiers: readonly string[];
}

export interface TypeParameter {
  readonly name: string;
  readonly bound: JavaType;
}

export interface JavaMethod extends Site {
  readonly kind: 'method';
  readonly name: string;
  readonly type: JavaType;
  readonly constructorMethod: boolean;
  readonly typeParams: TypeParameter[];
  readonly modifiers: readonly string[];
  readonly params: Variable[];
  readonly body: Block | null;
}

export interface JavaClass extends Site {
  readonly name: string;
  readonly interface: boolean;
  readonly typeParams: TypeParameter[];
  readonly modifiers: readonly string[];
  readonly parent: JavaType | null;
  readonly interfaces: JavaType[];
  readonly members: (JavaField | JavaMethod)[];
  /** Source offset of the closing brace, used to insert a laboratory entry point. */
  readonly close: number;
}

export interface JavaUnit {
  readonly imports: { name: string; static: boolean; site: Site }[];
  readonly classes: JavaClass[];
}

export const JAVA_LIMITS = {
  source: 20_000,
  nodes: 6_000,
  nesting: 80,
  frames: 48,
  allocations: 65_536,
  collection: 1_000,
  text: 2_000,
} as const;

export function reject(
  site: Pick<Site, 'line' | 'column'>,
  message: string,
  kind: Diagnostic['kind'] = 'syntax',
): never {
  throw new ScriptError({ kind, message, line: site.line, column: site.column });
}
