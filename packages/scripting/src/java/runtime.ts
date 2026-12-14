import type { BoundaryValue } from '../boundaryValue';
import {
  codeHash,
  ObservationError,
  type LanguageRuntime,
  type LiteralInput,
  type PreparedProgram,
  type WatchExpression,
} from '../runtime';
import { ScriptError } from '../types';
import { compileJava, type JavaModel } from './compiler';
import { executeJava, inspectJava, type JavaExecution, type JavaHost } from './execution';
import { parseJava, parseJavaExpression } from './parser';
import { reject, type Expression, type JavaClass, type JavaMethod, type Site } from './syntax';
import { canonicalType, elementOf, rawType, typeArguments, unboxed } from './typesystem';
import { nativeScalar } from './values';

const version = 'java-1';
const compiled = new WeakMap<PreparedProgram, JavaModel>();
const watches = new WeakMap<WatchExpression, Expression>();
const gameImport = 'import static dungeon.Game.*;';
export const JAVA_STARTER = `${gameImport}\n\npublic class Main {\n    public static void main(String[] args) {\n        attack();\n    }\n}`;

export function javaSource(
  mainBody: string,
  members = '',
  imports = `import java.util.*;\n${gameImport}`,
): string {
  return `${imports}\n\npublic class Main {\n${members ? `${members}\n` : ''}    public static void main(String[] args) {\n${mainBody}\n    }\n}\n`;
}

function mainClass(source: string) {
  const cls = parseJava(source).classes.find((entry) => entry.name === 'Main');
  if (!cls) throw new ScriptError({ kind: 'syntax', message: 'Declare a classe Main.', line: 1, column: 1 });
  return cls;
}

function staticMethods(cls: JavaClass): JavaMethod[] {
  return cls.members.filter(
    (member): member is JavaMethod =>
      member.kind === 'method' &&
      !member.constructorMethod &&
      member.modifiers.includes('static') &&
      !!member.body,
  );
}

/** Acrescenta membros à classe Main sem deslocar as linhas escritas pelo jogador. */
export function insertJavaMembers(source: string, members: string): string {
  const { close } = mainClass(source);
  return `${source.slice(0, close)}\n${members}\n${source.slice(close)}`;
}

/** Acrescenta instruções ao fim do método main. */
export function appendJavaMain(source: string, body: string): string {
  const main = staticMethods(mainClass(source)).find((method) => method.name === 'main');
  if (!main?.body) return source;
  const end = main.body.end - 1;
  return `${source.slice(0, end)} ${body} ${source.slice(end)}`;
}

function installMain(source: string, cls: JavaClass, body: string, members = '') {
  const existing = staticMethods(cls).find(
    (method) =>
      method.name === 'main' &&
      method.params.length === 1 &&
      canonicalType(method.params[0]!.type) === 'String[]',
  );
  if (existing?.body)
    return `${source.slice(0, existing.body.start)}{ ${body} }${source.slice(existing.body.end, cls.close)}\n${members}\n${source.slice(cls.close)}`;
  return `${source.slice(0, cls.close)}\n${members}\npublic static void main(String[] args) { ${body} }\n${source.slice(cls.close)}`;
}

function javaLiteral(input: LiteralInput, written: string, site: Site): string {
  if (input === null) return 'null';
  const type = canonicalType(written),
    scalar = unboxed(type);
  if (typeof input === 'string') {
    if (scalar === 'char' && input.length === 1) return `(char) ${input.charCodeAt(0)}`;
    return JSON.stringify(input).replace(
      /\u2028|\u2029/g,
      (value) => `" + (char) ${value.charCodeAt(0)} + "`,
    );
  }
  if (typeof input === 'boolean') return String(input);
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return reject(site, 'O caso contém número fora da fronteira.');
    if (scalar === 'long') return `${input}L`;
    if (scalar === 'float') return `${input}F`;
    if (scalar === 'double') return `${input}D`;
    if (scalar === 'byte' || scalar === 'short') return `(${scalar}) ${input}`;
    return String(input);
  }
  const generics = typeArguments(type);
  if (Array.isArray(input)) {
    const element = elementOf(type);
    if (element) return `new ${type} { ${input.map((item) => javaLiteral(item, element, site)).join(', ')} }`;
    const kind = rawType(type);
    if ((kind === 'List' || kind === 'ArrayList' || type === 'Object') && !input.includes(null)) {
      const items = input.map((item) => javaLiteral(item, generics[0] ?? 'Object', site)).join(', ');
      const list = `java.util.List.of(${items})`;
      return kind === 'ArrayList' ? `new ${type}(${list})` : list;
    }
    return reject(site, `A entrada do juiz exige um array ou uma List compatível com ${type}.`);
  }
  if (
    (rawType(type) === 'Map' || type === 'Object') &&
    Object.values(input).every((value) => value !== null)
  ) {
    return `java.util.Map.of(${Object.entries(input)
      .flatMap(([key, value]) => [JSON.stringify(key), javaLiteral(value, generics[1] ?? 'Object', site)])
      .join(', ')})`;
  }
  return reject(site, `A entrada do juiz exige um Map compatível com ${type}.`);
}

type Runtime = Omit<LanguageRuntime<BoundaryValue | undefined, JavaExecution>, 'createExecution'> & {
  language: 'java';
  createExecution(
    program: PreparedProgram,
    host: JavaHost,
    meter?: Parameters<typeof executeJava>[2],
  ): JavaExecution;
};

export const javaRuntime: Runtime = {
  language: 'java',
  semanticVersion: version,
  costModel: 'java-ast-1',
  capabilities: Object.freeze([
    'variables',
    'math',
    'compare',
    'bool',
    'if',
    'else',
    'while',
    'for',
    'flow',
    'def',
    'params',
    'return',
    'recursion',
    'list',
    'tuple',
    'dict',
    'set',
    'exceptions',
  ]),
  prepare(document, context) {
    try {
      if (document.language !== 'java')
        return reject({ line: 1, column: 1 }, 'Fonte incompatível com Java.', 'unsupported');
      const model = compileJava(parseJava(document.code), context);
      const program = Object.freeze<PreparedProgram>({
        language: 'java',
        hash: codeHash(document.code),
        semanticVersion: version,
        diagnostics: Object.freeze([]),
        sourceLines: document.code.split('\n').length,
        requirements: Object.freeze({
          syntax: Object.freeze(model.requirements.syntax),
          functions: Object.freeze(model.requirements.functions),
        }),
      });
      compiled.set(program, model);
      return { ok: true, program };
    } catch (error) {
      if (error instanceof ScriptError) return { ok: false, diagnostics: [error.diagnostic] };
      throw error;
    }
  },
  createExecution(program, host, meter) {
    const model = compiled.get(program);
    if (!model || program.language !== 'java' || program.semanticVersion !== version)
      throw new Error('Programa preparado incompatível com Java.');
    return executeJava(model, host, meter);
  },
  parseWatch(source) {
    try {
      const ast = parseJavaExpression(source);
      const pending: unknown[] = [ast];
      while (pending.length) {
        const node = pending.pop();
        if (!node || typeof node !== 'object' || !('kind' in node)) continue;
        if (
          !['name', 'literal', 'unary', 'binary', 'index', 'member', 'conditional'].includes(
            String(node.kind),
          ) ||
          (node.kind === 'unary' && 'op' in node && (node.op === '++' || node.op === '--'))
        )
          throw new ObservationError('Use uma expressão Java sem chamadas, alocação ou escrita.');
        pending.push(...Object.values(node));
      }
      const expression = Object.freeze({ source });
      watches.set(expression, ast);
      return expression;
    } catch (error) {
      throw new ObservationError(error instanceof Error ? error.message : String(error));
    }
  },
  observe(execution) {
    const evaluate = (expression: WatchExpression, budget: number) => {
      const ast = watches.get(expression);
      if (!ast) throw new ObservationError('Expressão observacional incompatível com Java.');
      try {
        return execution.observe(ast, budget);
      } catch (error) {
        throw new ObservationError(error instanceof Error ? error.message : String(error));
      }
    };
    return {
      frame: (index) => execution.frameValues(index),
      evaluate: (expr) => inspectJava(evaluate(expr, 2000)),
      condition: (expr, budget) => {
        const result = nativeScalar(evaluate(expr, budget));
        if (typeof result !== 'boolean')
          throw new ObservationError('A condição do breakpoint Java deve ser boolean.');
        return result;
      },
    };
  },
  discoverTests(source) {
    try {
      return {
        names: staticMethods(mainClass(source))
          .filter(
            (method) =>
              method.name.startsWith('test_') && method.params.length === 0 && method.type === 'void',
          )
          .map((method) => method.name),
      };
    } catch (error) {
      return { names: [], error: error instanceof Error ? error.message : String(error) };
    }
  },
  testSource(source, name) {
    const cls = mainClass(source);
    if (
      !staticMethods(cls).some(
        (method) => method.name === name && method.type === 'void' && method.params.length === 0,
      )
    )
      return reject(cls, `Defina static void ${name}().`);
    return installMain(source, cls, `${name}();`);
  },
  callSource(source, args, output, preferred) {
    const cls = mainClass(source);
    const methods = staticMethods(cls).filter((method) => method.name !== 'main' && method.type !== 'void');
    const selected =
      methods.find((method) => method.name === preferred && method.params.length === args?.length) ??
      methods.at(-1);
    if (!args || !selected || selected.params.length !== args.length)
      return reject(cls, 'Declare um método static com o retorno e os parâmetros do contrato.');
    if (!/^[_a-zA-Z][_a-zA-Z0-9]*$/.test(output)) return reject(cls, 'Identificador de retorno inválido.');
    const values = args.map((item, i) => javaLiteral(item, selected.params[i]!.type, selected.params[i]!));
    return installMain(
      source,
      cls,
      `${output} = ${selected.name}(${values.join(', ')});`,
      `static ${selected.type} ${output};`,
    );
  },
};
