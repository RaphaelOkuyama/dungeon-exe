import { parse, type Node, type Program } from 'acorn';
import { ScriptError } from '../types';
import type { ValidationContext } from '../runtime';

export const JS_LIMITS = {
  source: 20_000,
  ast: 6_000,
  nesting: 100,
  frames: 48,
  allocations: 80_000,
  collection: 1_000,
  string: 2_000,
} as const;
export const STRICT_HEADER = '"use strict";\n';

export const syntaxByNode: Readonly<Record<string, string>> = {
  VariableDeclaration: 'variables',
  VariableDeclarator: 'variables',
  AssignmentExpression: 'variables',
  UpdateExpression: 'math',
  UnaryExpression: 'math',
  BinaryExpression: 'math',
  LogicalExpression: 'bool',
  ConditionalExpression: 'if',
  IfStatement: 'if',
  WhileStatement: 'while',
  DoWhileStatement: 'while',
  ForStatement: 'for',
  ForOfStatement: 'for',
  ForInStatement: 'for',
  BreakStatement: 'flow',
  ContinueStatement: 'flow',
  SwitchStatement: 'if',
  SwitchCase: 'if',
  FunctionDeclaration: 'def',
  FunctionExpression: 'def',
  ArrowFunctionExpression: 'def',
  ReturnStatement: 'return',
  ArrayExpression: 'list',
  ArrayPattern: 'tuple',
  ObjectExpression: 'dict',
  Property: 'dict',
  NewExpression: 'dict',
  TryStatement: 'exceptions',
  CatchClause: 'exceptions',
  ThrowStatement: 'exceptions',
  TemplateLiteral: 'variables',
  TemplateElement: 'variables',
  SpreadElement: 'list',
};

const basic = [
  'Program',
  'ExpressionStatement',
  'EmptyStatement',
  'BlockStatement',
  'Identifier',
  'Literal',
  'CallExpression',
  'MemberExpression',
];
const allowed = new Set([...basic, ...Object.keys(syntaxByNode)]);
const comparisons = new Set(['==', '!=', '===', '!==', '<', '<=', '>', '>=', 'in']);

export function place(node: Node) {
  return { line: Math.max(1, (node.loc?.start.line ?? 2) - 1), column: (node.loc?.start.column ?? 0) + 1 };
}

export function parseJavaScript(source: string): Program {
  if (source.length > JS_LIMITS.source)
    throw new ScriptError({
      kind: 'unsupported',
      message: 'Fonte JavaScript excede 20.000 caracteres.',
      line: 1,
      column: 1,
    });
  try {
    const program = parse(STRICT_HEADER + source, {
      ecmaVersion: 2024,
      sourceType: 'script',
      locations: true,
    });
    program.body.shift();
    return program;
  } catch (error) {
    if (error instanceof SyntaxError) {
      const loc = (error as SyntaxError & { loc?: { line: number; column: number } }).loc;
      throw new ScriptError({
        kind: 'syntax',
        message: error.message.replace(/ \(\d+:\d+\)$/, ''),
        line: Math.max(1, (loc?.line ?? 2) - 1),
        column: (loc?.column ?? 0) + 1,
      });
    }
    if (error instanceof RangeError)
      throw new ScriptError({
        kind: 'unsupported',
        message: 'Fonte JavaScript excede a profundidade de parsing.',
        line: 1,
        column: 1,
      });
    throw error;
  }
}

function isNode(value: unknown): value is Node {
  return value !== null && typeof value === 'object' && 'type' in value && typeof value.type === 'string';
}

export function validateJavaScript(program: Program, context?: ValidationContext, observational = false) {
  const syntax = new Set<string>();
  const functions = new Set<string>();
  const known = new Set(context?.knownFunctions);
  const unlocked = new Set(context?.unlockedFunctions);
  const features = new Set(context?.unlockedSyntax);
  const pending: { node: Node; depth: number; field?: string; parent?: string }[] = [
    { node: program, depth: 0 },
  ];
  let count = 0;
  // A variável do cabeçalho de for...of/for...in faz parte do laço, como `for x in` no Python.
  const loopHead = new WeakSet<Node>();
  const watch = new Set([
    'Program',
    'ExpressionStatement',
    'Literal',
    'Identifier',
    'UnaryExpression',
    'BinaryExpression',
    'LogicalExpression',
    'ConditionalExpression',
    'MemberExpression',
  ]);
  const refuse = (node: Node, message: string, kind: 'locked' | 'unsupported' = 'unsupported'): never => {
    throw new ScriptError({ ...place(node), kind, message });
  };
  while (pending.length) {
    const { node, depth, field, parent } = pending.pop()!;
    const ast = node as Node & Record<string, unknown>;
    if (++count > JS_LIMITS.ast || depth > JS_LIMITS.nesting)
      refuse(node, 'Programa excede o limite de nós ou profundidade da AST.');
    if (
      !allowed.has(node.type) ||
      (observational && !watch.has(node.type)) ||
      ast['async'] ||
      ast['generator'] ||
      ast['optional'] ||
      (node.type === 'Literal' && (ast['regex'] || ast['bigint'] !== undefined)) ||
      (node.type === 'Property' && (ast['kind'] !== 'init' || ast['method'])) ||
      (node.type === 'UnaryExpression' && ast['operator'] === 'delete')
    )
      refuse(node, `Construção JavaScript indisponível neste perfil (${node.type}).`);
    let feature = Object.hasOwn(syntaxByNode, node.type) ? syntaxByNode[node.type] : undefined;
    if (
      node.type === 'VariableDeclaration' &&
      field === 'left' &&
      (parent === 'ForOfStatement' || parent === 'ForInStatement')
    ) {
      loopHead.add(node);
      for (const declarator of ast['declarations'] as Node[]) loopHead.add(declarator);
    }
    if (loopHead.has(node)) feature = undefined;
    if (node.type === 'BinaryExpression' && comparisons.has(String(ast['operator']))) feature = 'compare';
    if (node.type === 'UnaryExpression' && ast['operator'] === '!') feature = 'bool';
    // Um número negativo escrito no código é um valor, como no Python: só a negação de expressões é aritmética.
    if (
      node.type === 'UnaryExpression' &&
      ast['operator'] === '-' &&
      (ast['argument'] as { type?: string; value?: unknown } | undefined)?.type === 'Literal' &&
      typeof (ast['argument'] as { value?: unknown }).value === 'number'
    )
      feature = undefined;
    if (
      (node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression') &&
      Array.isArray(ast['params']) &&
      ast['params'].length
    ) {
      syntax.add('params');
      if (context && !features.has('params'))
        refuse(node, 'Parâmetros de funções ainda estão bloqueados.', 'locked');
    }
    if (node.type === 'NewExpression') {
      const callee = ast['callee'] as { type?: string; name?: string } | undefined;
      if (callee?.type === 'Identifier' && callee.name === 'Set') feature = 'set';
      if (callee?.type === 'Identifier' && callee.name === 'Array') feature = 'list';
    }
    if (feature) {
      syntax.add(feature);
      if (context && !features.has(feature))
        refuse(node, `O conhecimento JavaScript ${feature} ainda está bloqueado.`, 'locked');
    }
    if (
      node.type === 'Identifier' &&
      typeof ast['name'] === 'string' &&
      known.has(ast['name']) &&
      !context?.constants.includes(ast['name']) &&
      !(field === 'property' && parent === 'MemberExpression') &&
      field !== 'key'
    ) {
      functions.add(ast['name']);
      if (!unlocked.has(ast['name']))
        refuse(node, `A função ${ast['name']}() ainda não foi adquirida.`, 'locked');
    }
    for (const [key, value] of Object.entries(node)) {
      if (isNode(value))
        pending.push({
          node: value,
          depth: depth + 1,
          field: ast['computed'] ? undefined : key,
          parent: node.type,
        });
      else if (Array.isArray(value))
        for (let i = value.length - 1; i >= 0; i--) {
          const child: unknown = value[i];
          if (isNode(child)) pending.push({ node: child, depth: depth + 1, field: key, parent: node.type });
        }
    }
  }
  return { syntax: [...syntax], functions: [...functions] };
}
