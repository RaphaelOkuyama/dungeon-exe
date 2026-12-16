import { useEffect, useMemo, useRef } from 'react';
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import { apiDoc, NAMESPACES, unlockedFunctions, unlockedSyntax } from '@dungeon/engine';
import {
  LEGACY_LANGUAGE,
  NEW_BUILTINS,
  PURE_BUILTINS,
  codeHash,
  javaLibraryMethods,
  csharpApiType,
  goApiType,
  cEnumerator,
  cppEnumerator,
  cppPrototype,
  rustEnumerator,
  rustPrototype,
  cPrototype,
  languageDefinition,
} from '@dungeon/scripting';
import { csharpDoc } from '../lessonsCSharp';
import { goDoc } from '../lessonsGo';
import { cDoc } from '../lessonsC';
import { cppDoc } from '../lessonsCpp';
import { rustDoc } from '../lessonsRust';
import { JAVA_HOST_SIGNATURES } from '../runtime/javaSignatures';
import { useGame } from '../store';

(self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
};

monaco.editor.defineTheme('dungeon', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'keyword', foreground: '72E9CF', fontStyle: 'bold' },
    { token: 'comment', foreground: '88A4B5', fontStyle: 'italic' },
    { token: 'identifier', foreground: 'E8EAF0' },
    { token: 'number', foreground: 'D4AF65' },
    { token: 'string', foreground: '4ADE80' },
  ],
  colors: {
    'editor.background': '#0b141f',
    'editor.lineHighlightBackground': '#182c3b',
    'editorLineNumber.foreground': '#718797',
    'editorLineNumber.activeForeground': '#D4AF65',
    'editorCursor.foreground': '#D4AF65',
    'editor.selectionBackground': '#33cbb944',
  },
});

let providerReady = false;
const METHODS: Record<string, { list: string[]; tech: string }> = {
  list: { list: ['append', 'pop'], tech: 'list' },
  dict: { list: ['get', 'keys', 'values', 'items'], tech: 'dict' },
  set: { list: ['add', 'remove', 'discard'], tech: 'set' },
};
const KEYWORDS: { text: string; syntax: string; snippet?: string; doc: string }[] = [
  {
    text: 'while',
    syntax: 'while',
    snippet: 'while ${1:True}:\n    ${0}',
    doc: 'Repete enquanto a condição for verdadeira.',
  },
  {
    text: 'if',
    syntax: 'if',
    snippet: 'if ${1:condição}:\n    ${0}',
    doc: 'Executa o bloco se a condição for verdadeira.',
  },
  {
    text: 'elif',
    syntax: 'else',
    snippet: 'elif ${1:condição}:\n    ${0}',
    doc: 'Nova condição quando as anteriores falharam.',
  },
  {
    text: 'else',
    syntax: 'else',
    snippet: 'else:\n    ${0}',
    doc: 'Bloco para quando nenhuma condição anterior valeu.',
  },
  {
    text: 'for',
    syntax: 'for',
    snippet: 'for ${1:i} in range(${2:3}):\n    ${0}',
    doc: 'Repete para cada item de uma sequência.',
  },
  { text: 'def', syntax: 'def', snippet: 'def ${1:nome}(${2}):\n    ${0}', doc: 'Define uma função sua.' },
  { text: 'return', syntax: 'return', doc: 'Devolve um valor e encerra a função.' },
  { text: 'break', syntax: 'flow', doc: 'Sai do loop.' },
  { text: 'continue', syntax: 'flow', doc: 'Pula para a próxima volta do loop.' },
  { text: 'and', syntax: 'bool', doc: 'Verdadeiro se as duas condições forem.' },
  { text: 'or', syntax: 'bool', doc: 'Verdadeiro se ao menos uma condição for.' },
  { text: 'not', syntax: 'bool', doc: 'Inverte a condição.' },
  { text: 'in', syntax: 'compare', doc: 'Pertence a uma coleção?' },
];
const JS_KEYWORDS = [
  { text: 'let', syntax: 'variables', template: 'let ${1:nome} = ${2:0};' },
  { text: 'const', syntax: 'variables', template: 'const ${1:nome} = ${2:0};' },
  { text: 'while', syntax: 'while', template: 'while (${1:true}) {\n  $0\n}' },
  { text: 'if', syntax: 'if', template: 'if (${1:condicao}) {\n  $0\n}' },
  { text: 'for', syntax: 'for', template: 'for (let ${1:i} = 0; ${1:i} < ${2:3}; ${1:i}++) {\n  $0\n}' },
  { text: 'function', syntax: 'def', template: 'function ${1:nome}(${2}) {\n  $0\n}' },
  { text: 'return', syntax: 'return', template: 'return ${1:resultado};' },
];
const JAVA_KEYWORDS = [
  { text: 'int', syntax: 'variables', template: 'int ${1:nome} = ${2:0};' },
  { text: 'String', syntax: 'variables', template: 'String ${1:nome} = "${2}";' },
  { text: 'boolean', syntax: 'variables', template: 'boolean ${1:nome} = ${2:false};' },
  { text: 'while', syntax: 'while', template: 'while (${1:true}) {\n    $0\n}' },
  { text: 'if', syntax: 'if', template: 'if (${1:condicao}) {\n    $0\n}' },
  { text: 'for', syntax: 'for', template: 'for (int ${1:i} = 0; ${1:i} < ${2:3}; ${1:i}++) {\n    $0\n}' },
  { text: 'static', syntax: 'def', template: 'static ${1:void} ${2:nome}(${3}) {\n    $0\n}' },
  { text: 'return', syntax: 'return', template: 'return ${1:resultado};' },
  { text: 'List', syntax: 'list', template: 'List<${1:Integer}> ${2:lista} = new ArrayList<>();' },
  { text: 'Map', syntax: 'dict', template: 'Map<${1:String}, ${2:Integer}> ${3:mapa} = new HashMap<>();' },
  { text: 'Set', syntax: 'set', template: 'Set<${1:String}> ${2:conjunto} = new HashSet<>();' },
  {
    text: 'try',
    syntax: 'flow',
    template: 'try {\n    $0\n} catch (${1:RuntimeException} ${2:erro}) {\n}',
  },
];
// Nomes propostos depois do ponto; a biblioteca do runtime decide quais valem para o tipo declarado.
const JAVA_MEMBERS =
  'add addAll addFirst addLast append charAt clear compareTo contains containsKey entrySet equals get getKey getMessage getOrDefault getValue indexOf isEmpty keySet length offer peek poll pollFirst pollLast pop push put putIfAbsent remove reverse set size sort split startsWith substring toString values'.split(
    ' ',
  );
const javaType = (source: string, name: string) =>
  new RegExp(`\\b([A-Z][\\w.]*(?:<[\\w<>,.\\[\\] ]*>)?)\\s+${name.replaceAll('$', '\\$')}\\b`)
    .exec(source)?.[1]
    ?.replaceAll(' ', '');
const gameEnum = (name: string) => (name === 'DungeonObject' ? 'Object' : name);
const PYTHON_BUILTINS = new Set<string>(
  [...PURE_BUILTINS, ...NEW_BUILTINS].filter((name) => name !== 'print'),
);

/** Infere o tipo de uma variável pelo que está escrito na atribuição. Heurística de editor; o motor decide de verdade. */
function guessType(text: string, name: string): 'list' | 'dict' | 'set' | null {
  const m = new RegExp(`^\\s*${name}\\s*=\\s*(.*)$`, 'm').exec(text)?.[1]?.trim();
  if (!m) return null;
  if (m.startsWith('[')) return 'list';
  if (m.startsWith('set(')) return 'set';
  if (m.startsWith('{')) return /^\{\s*\}$/.test(m) || /^\{[^}]*:/.test(m) ? 'dict' : 'set';
  return null;
}

/** Assinatura da API na linguagem do editor (Java é a fonte única das assinaturas). */
function apiSignature(
  language: 'java' | 'csharp' | 'go' | 'c' | 'cpp' | 'rust',
  name: string,
  result: string,
  params: readonly string[],
) {
  if (language === 'c') return cPrototype(name, { result, params });
  if (language === 'cpp') return cppPrototype(name, { result, params });
  if (language === 'rust') return rustPrototype(name, { result, params });
  if (language === 'go') {
    const out = goApiType(result);
    return `func ${name}(${params.map(goApiType).join(', ')})${out ? ' ' + out : ''}`;
  }
  const type = (value: string) => (language === 'csharp' ? csharpApiType(value) : value);
  return `${type(result)} ${name}(${params.map(type).join(', ')})`;
}
const languageDoc = (language: string, text: string) =>
  language === 'csharp'
    ? csharpDoc(text)
    : language === 'go'
      ? goDoc(text)
      : language === 'c'
        ? cDoc(text)
        : language === 'cpp'
          ? cppDoc(text)
          : language === 'rust'
            ? rustDoc(text)
            : text;

function registerCurlyCompletions(
  language: 'javascript' | 'java' | 'csharp' | 'go' | 'c' | 'cpp' | 'rust',
  keywords: typeof JS_KEYWORDS,
) {
  monaco.languages.registerCompletionItemProvider(language, {
    triggerCharacters: ['.'],
    provideCompletionItems(model, position) {
      const techs = useGame.getState().snapshot?.world.techs ?? ['attack'];
      const syntax = unlockedSyntax(techs);
      const enabled = unlockedFunctions(techs);
      const word = model.getWordUntilPosition(position);
      const range = new monaco.Range(
        position.lineNumber,
        word.startColumn,
        position.lineNumber,
        word.endColumn,
      );
      const K = monaco.languages.CompletionItemKind;
      const prefix = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
      const owner = /([A-Za-z_$][\w$]*)\.$/.exec(prefix)?.[1];
      if (owner) {
        const id = language !== 'javascript' ? gameEnum(owner) : owner;
        const type = language === 'java' ? javaType(model.getValue(), owner) : undefined;
        const constants = enabled.includes(id) && Object.hasOwn(NAMESPACES, id) ? (NAMESPACES[id] ?? []) : [];
        if (type)
          return {
            suggestions: JAVA_MEMBERS.flatMap((name) => {
              const overload = javaLibraryMethods(type, name, false)[0];
              return overload
                ? [
                    {
                      label: `${name}()`,
                      kind: K.Method,
                      insertText: overload.params.length ? `${name}($0)` : `${name}()`,
                      insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                      detail: `${overload.result} ${name}(${overload.params.join(', ')})`,
                      range,
                    },
                  ]
                : [];
            }),
          };
        return {
          suggestions: constants.map((name) => ({
            label: name,
            kind: K.EnumMember,
            insertText: name,
            range,
          })),
        };
      }
      const suggestions: monaco.languages.CompletionItem[] = enabled
        .filter((name) => !PYTHON_BUILTINS.has(name))
        .map((name) => {
          const doc = apiDoc(name);
          const signature = JAVA_HOST_SIGNATURES[name]?.at(-1);
          const label = language !== 'javascript' && name === 'Object' ? 'DungeonObject' : name;
          const isFunction = doc && doc.category !== 'constante';
          return {
            label: isFunction ? `${name}()` : label,
            kind: isFunction ? K.Function : K.Constant,
            insertText: isFunction ? `${name}($0)` : label,
            detail:
              language !== 'javascript' && signature
                ? apiSignature(language, name, signature.result, signature.params)
                : undefined,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
            documentation: doc && languageDoc(language, doc.summary),
          };
        });
      // C não tem Namespace.Membro: os enumeradores (NORTH, RESOURCE_CATALYST) entram direto
      if (language === 'c' || language === 'cpp' || language === 'rust')
        for (const id of enabled)
          for (const member of Object.hasOwn(NAMESPACES, id) ? (NAMESPACES[id] ?? []) : []) {
            const name =
              language === 'c'
                ? cEnumerator(id, member)
                : language === 'cpp'
                  ? cppEnumerator(id, member)
                  : rustEnumerator(id, member);
            suggestions.push({ label: name, kind: K.EnumMember, insertText: name, range });
          }
      for (const keyword of keywords)
        if (syntax.includes(keyword.syntax))
          suggestions.push({
            label: keyword.text,
            kind: K.Snippet,
            insertText: keyword.template,
            range,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          });
      return { suggestions };
    },
  });
}

function registerCompletions() {
  if (providerReady) return;
  providerReady = true;
  monaco.typescript.javascriptDefaults.setModeConfiguration({
    completionItems: false,
    hovers: false,
    diagnostics: false,
  });
  registerCurlyCompletions('javascript', JS_KEYWORDS);
  registerCurlyCompletions('java', JAVA_KEYWORDS);
  registerCurlyCompletions('csharp', [
    { text: 'if', syntax: 'if', template: 'if (${1:condicao}) {\n    $0\n}' },
    { text: 'while', syntax: 'while', template: 'while (${1:true}) {\n    $0\n}' },
    { text: 'foreach', syntax: 'for', template: 'foreach (${1:var} ${2:item} in ${3:colecao}) {\n    $0\n}' },
    { text: 'var', syntax: 'variables', template: 'var ${1:nome} = ${2:valor};' },
    { text: 'class', syntax: 'def', template: 'class ${1:Nome} {\n    $0\n}' },
    { text: 'struct', syntax: 'def', template: 'struct ${1:Nome} {\n    $0\n}' },
    { text: 'interface', syntax: 'def', template: 'interface ${1:INome} {\n    $0\n}' },
  ]);
  registerCurlyCompletions('go', [
    { text: 'if', syntax: 'if', template: 'if ${1:condicao} {\n\t$0\n}' },
    { text: 'for', syntax: 'while', template: 'for ${1:condicao} {\n\t$0\n}' },
    { text: 'for range', syntax: 'for', template: 'for ${1:_}, ${2:item} := range ${3:colecao} {\n\t$0\n}' },
    { text: ':=', syntax: 'variables', template: '${1:nome} := ${2:valor}' },
    { text: 'func', syntax: 'def', template: 'func ${1:nome}(${2}) {\n\t$0\n}' },
    { text: 'struct', syntax: 'tuple', template: 'type ${1:Nome} struct {\n\t$0\n}' },
    { text: 'go', syntax: 'def', template: 'go ${1:tarefa}()' },
  ]);
  registerCurlyCompletions('c', [
    { text: 'if', syntax: 'if', template: 'if (${1:condicao}) {\n    $0\n}' },
    { text: 'while', syntax: 'while', template: 'while (${1:true}) {\n    $0\n}' },
    { text: 'for', syntax: 'for', template: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n    $0\n}' },
    { text: 'int', syntax: 'variables', template: 'int ${1:nome} = ${2:valor};' },
    { text: 'função', syntax: 'def', template: '${1:int} ${2:nome}(${3:void}) {\n    $0\n}' },
    { text: 'struct', syntax: 'tuple', template: 'typedef struct {\n    $0\n} ${1:Nome};' },
  ]);
  registerCurlyCompletions('cpp', [
    { text: 'if', syntax: 'if', template: 'if (${1:condicao}) {\n    $0\n}' },
    { text: 'while', syntax: 'while', template: 'while (${1:true}) {\n    $0\n}' },
    { text: 'for', syntax: 'for', template: 'for (const auto& ${1:item} : ${2:colecao}) {\n    $0\n}' },
    { text: 'auto', syntax: 'variables', template: 'auto ${1:nome} = ${2:valor};' },
    { text: 'função', syntax: 'def', template: '${1:void} ${2:nome}() {\n    $0\n}' },
    { text: 'class', syntax: 'tuple', template: 'class ${1:Nome} {\npublic:\n    $0\n};' },
    { text: 'try', syntax: 'exceptions', template: 'try {\n    $0\n} catch (const std::exception& e) {\n}' },
  ]);
  registerCurlyCompletions('rust', [
    { text: 'if', syntax: 'if', template: 'if ${1:condicao} {\n    $0\n}' },
    { text: 'match', syntax: 'if', template: 'match ${1:valor} {\n    $0\n}' },
    { text: 'while', syntax: 'while', template: 'while ${1:true} {\n    $0\n}' },
    { text: 'for', syntax: 'for', template: 'for ${1:i} in 0..${2:n} {\n    $0\n}' },
    { text: 'let', syntax: 'variables', template: 'let ${1:nome} = ${2:valor};' },
    { text: 'let mut', syntax: 'variables', template: 'let mut ${1:nome} = ${2:valor};' },
    { text: 'fn', syntax: 'def', template: 'fn ${1:nome}() {\n    $0\n}' },
    { text: 'struct', syntax: 'def', template: 'struct ${1:Nome} {\n    $0\n}' },
    { text: 'enum', syntax: 'def', template: 'enum ${1:Nome} {\n    $0\n}' },
    { text: 'trait', syntax: 'def', template: 'trait ${1:Nome} {\n    $0\n}' },
    { text: 'impl', syntax: 'def', template: 'impl ${1:Tipo} {\n    $0\n}' },
  ]);
  for (const language of ['java', 'csharp', 'go', 'c', 'cpp', 'rust'] as const)
    monaco.languages.registerHoverProvider(language, {
      provideHover(model, position) {
        const word = model.getWordAtPosition(position);
        const doc = word && apiDoc(word.word);
        if (!doc) return null;
        const techs = useGame.getState().snapshot?.world.techs ?? ['attack'];
        const owned = unlockedFunctions(techs).includes(doc.name);
        const signatures = (JAVA_HOST_SIGNATURES[doc.name] ?? []).map(({ result, params }) =>
          apiSignature(language, doc.name, result, params),
        );
        return {
          range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
          contents: [
            { value: '```' + language + '\n' + (signatures.join('\n') || doc.name) + '\n```' },
            {
              value: `${languageDoc(language, doc.summary)}\n\n**Custo:** ${doc.cost}`,
            },
            ...(owned ? [] : [{ value: '*ainda não adquirido — veja a Árvore do Conhecimento*' }]),
          ],
        };
      },
    });
  monaco.languages.registerCompletionItemProvider('python', {
    triggerCharacters: ['.'],
    provideCompletionItems(model, position) {
      const techs = useGame.getState().snapshot?.world.techs ?? ['attack'];
      const syntax = unlockedSyntax(techs);
      const word = model.getWordUntilPosition(position);
      const range = new monaco.Range(
        position.lineNumber,
        word.startColumn,
        position.lineNumber,
        word.endColumn,
      );
      const K = monaco.languages.CompletionItemKind;
      const before = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
      const text = model.getValue();
      const dot = /([A-Za-z_]\w*)\.$/.exec(before);
      if (dot) {
        const owner = dot[1]!;
        if (owner === 'Resource' && unlockedFunctions(techs).includes('Resource'))
          return {
            suggestions: NAMESPACES.Resource!.map((n) => ({
              label: n,
              kind: K.EnumMember,
              insertText: n,
              range,
              detail: 'Recurso',
            })),
          };
        const t = guessType(text, owner);
        const kinds = t ? [t] : (Object.keys(METHODS) as (keyof typeof METHODS)[]);
        return {
          suggestions: kinds
            .filter((k) => syntax.includes(METHODS[k]!.tech))
            .flatMap((k) =>
              METHODS[k]!.list.map((m) => ({
                label: m,
                kind: K.Method,
                insertText: `${m}($0)`,
                insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                range,
                detail: `${k}.${m}()`,
              })),
            ),
        };
      }
      const suggestions: monaco.languages.CompletionItem[] = [];
      for (const f of unlockedFunctions(techs)) {
        const doc = apiDoc(f);
        const callable = doc && doc.category !== 'constante';
        const hasArgs = !!doc && !['nenhum', '-'].includes(doc.params);
        suggestions.push({
          label: callable ? `${f}()` : f,
          kind: callable ? K.Function : K.Constant,
          insertText: callable ? (hasArgs ? `${f}(\${1})` : `${f}()`) : f,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          detail: doc?.signature ?? 'Função do jogo',
          documentation: doc ? { value: `${doc.summary}\n\n**Custo:** ${doc.cost}` } : undefined,
        });
      }
      for (const k of KEYWORDS)
        if (syntax.includes(k.syntax))
          suggestions.push({
            label: k.text,
            kind: k.snippet ? K.Snippet : K.Keyword,
            insertText: k.snippet ?? k.text,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
            detail: 'Estrutura',
            documentation: k.doc,
          });
      for (const v of ['True', 'False', 'None'])
        suggestions.push({ label: v, kind: K.Keyword, insertText: v, range });
      // variáveis, funções e parâmetros que o jogador já escreveu
      const seen = new Set<string>();
      for (const m of text.matchAll(/^\s*([A-Za-z_]\w*)\s*(?:[-+*/%]|\/\/|\*\*)?=(?!=)/gm)) seen.add(m[1]!);
      for (const m of text.matchAll(/^\s*def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/gm)) {
        seen.add(m[1]!);
        m[2]!
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean)
          .forEach((p) => seen.add(p));
      }
      for (const m of text.matchAll(/^\s*for\s+([A-Za-z_]\w*)\s+in/gm)) seen.add(m[1]!);
      for (const n of seen)
        suggestions.push({ label: n, kind: K.Variable, insertText: n, range, detail: 'Seu código' });
      return { suggestions };
    },
  });
  monaco.languages.registerHoverProvider('python', {
    provideHover(model, position) {
      const w = model.getWordAtPosition(position);
      if (!w) return null;
      const techs = useGame.getState().snapshot?.world.techs ?? ['attack'];
      const doc = apiDoc(w.word);
      const range = new monaco.Range(position.lineNumber, w.startColumn, position.lineNumber, w.endColumn);
      if (doc) {
        const owned = unlockedFunctions(techs).includes(doc.name);
        return {
          range,
          contents: [
            {
              value: `**${doc.signature}**${owned ? '' : '  \n*ainda não adquirido — veja a Árvore do Conhecimento*'}`,
            },
            {
              value: `${doc.summary}\n\n**Parâmetros:** ${doc.params}  \n**Retorna:** ${doc.returns}  \n**Custo:** ${doc.cost}`,
            },
          ],
        };
      }
      const k = KEYWORDS.find((x) => x.text === w.word);
      return k ? { range, contents: [{ value: `**${k.text}**` }, { value: k.doc }] } : null;
    },
  });
}

export function Editor() {
  const host = useRef<HTMLDivElement>(null);
  const ed = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const activeId = useRef(1);
  const models = useRef(
    new Map<number, { model: monaco.editor.ITextModel; view: monaco.editor.ICodeEditorViewState | null }>(),
  );
  const deco = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const bpDeco = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const heatDeco = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const breakpoints = useGame((s) => s.dev.breakpoints[s.selected]);
  const profiling = useGame((s) => s.dev.profiling);
  const hot = useGame((s) => (s.dev.profiling ? s.snapshot?.profile?.lines : undefined));
  const code = useGame((s) => s.code);
  const sourceHash = useMemo(() => codeHash(code), [code]);
  const language = useGame((s) => s.campaign?.language ?? LEGACY_LANGUAGE);
  const editorLanguage = languageDefinition(language)!.editor;
  const selected = useGame((s) => s.selected);
  const line = useGame((s) => s.line);
  const diagnostics = useGame((s) => s.diagnostics);

  useEffect(() => {
    registerCompletions();
    const initialId = useGame.getState().selected;
    const model = monaco.editor.createModel(useGame.getState().code, editorLanguage);
    activeId.current = initialId;
    const documents = models.current;
    documents.set(initialId, { model, view: null });
    const editor = monaco.editor.create(host.current!, {
      model,
      theme: 'dungeon',
      fontSize: 16,
      lineHeight: 25,
      lineNumbersMinChars: 3,
      scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
      fontFamily: "'Cascadia Code', Consolas, 'Courier New', monospace",
      lineNumbers: 'on',
      minimap: { enabled: false },
      automaticLayout: true,
      tabSize: language === 'javascript' ? 2 : 4,
      insertSpaces: true,
      scrollBeyondLastLine: false,
      padding: { top: 12 },
      renderLineHighlight: 'line',
      glyphMargin: true,
      quickSuggestions: true,
      acceptSuggestionOnCommitCharacter: false,
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      const state = useGame.getState();
      if (!state.modal && state.runState !== 'RUNNING') state.run();
    });
    ed.current = editor;
    deco.current = editor.createDecorationsCollection();
    bpDeco.current = editor.createDecorationsCollection();
    heatDeco.current = editor.createDecorationsCollection();
    // clique na margem liga/desliga o breakpoint daquela linha
    editor.onMouseDown((ev) => {
      if (ev.target.type !== monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN) return;
      const ln = ev.target.position?.lineNumber;
      if (ln) useGame.getState().toggleBreakpoint(ln);
    });
    editor.onDidChangeModelContent(() => {
      if (activeId.current !== useGame.getState().selected) return;
      // breakpoints seguem as decorações rastreadas do Monaco (linhas inseridas/removidas acima)
      const model = editor.getModel();
      const ranges = bpDeco.current?.getRanges() ?? [];
      if (model && ranges.length)
        useGame.getState().remapBreakpoints(
          ranges.map((r) => r.startLineNumber),
          (l) => l <= model.getLineCount() && model.getLineContent(l).trim() !== '',
        );
      const v = editor.getValue();
      if (v !== useGame.getState().code) useGame.getState().setCode(v);
    });
    return () => {
      editor.dispose();
      for (const { model } of documents.values()) model.dispose();
      documents.clear();
    };
  }, [editorLanguage]);

  // Mudanças externas (grimório, carregar save) entram como edição: preserva desfazer/refazer.
  useEffect(() => {
    const e = ed.current;
    if (!e) return;
    if (activeId.current !== selected) {
      const previous = models.current.get(activeId.current);
      if (previous) previous.view = e.saveViewState();
      let current = models.current.get(selected);
      if (!current) {
        current = { model: monaco.editor.createModel(code, editorLanguage), view: null };
        current.model.updateOptions({ tabSize: language === 'javascript' ? 2 : 4, insertSpaces: true });
        models.current.set(selected, current);
      }
      e.setModel(current.model);
      if (current.view) e.restoreViewState(current.view);
      activeId.current = selected;
      deco.current = e.createDecorationsCollection();
      bpDeco.current?.clear();
      bpDeco.current = e.createDecorationsCollection();
      heatDeco.current?.clear();
      heatDeco.current = e.createDecorationsCollection();
    }
    if (e.getValue() !== code) {
      e.executeEdits('external', [{ range: e.getModel()!.getFullModelRange(), text: code }]);
      e.pushUndoStop();
    }
  }, [code, editorLanguage, selected]);

  useEffect(() => {
    deco.current?.set(
      line
        ? [
            {
              range: new monaco.Range(line, 1, line, 1),
              options: { isWholeLine: true, className: 'exec-line', glyphMarginClassName: 'exec-glyph' },
            },
          ]
        : [],
    );
    if (line) ed.current?.revealLineInCenterIfOutsideViewport(line);
  }, [line, selected]);

  useEffect(() => {
    const model = ed.current?.getModel();
    if (!model) return;
    monaco.editor.setModelMarkers(
      model,
      'dungeon',
      diagnostics.map((d) => ({
        severity: d.kind === 'syntax' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
        message: d.message,
        startLineNumber: d.line,
        startColumn: d.column,
        endLineNumber: d.line,
        endColumn: model.getLineMaxColumn(Math.min(d.line, model.getLineCount())),
      })),
    );
  }, [diagnostics, selected]);

  useEffect(() => {
    const max = Math.max(1, ...(hot ?? []).map((l) => l.ticks));
    bpDeco.current?.set(
      (breakpoints ?? []).map((b) => ({
        range: new monaco.Range(b.line, 1, b.line, 1),
        options: {
          stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
          glyphMarginClassName: !b.enabled
            ? 'bp-glyph bp-off'
            : b.condition
              ? 'bp-glyph bp-cond'
              : 'bp-glyph',
          glyphMarginHoverMessage: {
            value: b.condition
              ? `Breakpoint condicional: \`${b.condition}\``
              : 'Breakpoint (clique para remover)',
          },
        },
      })),
    );
    heatDeco.current?.set(
      (profiling ? (hot ?? []) : [])
        .filter((l) => l.ticks / max >= 0.05)
        .map((l) => ({
          range: new monaco.Range(l.line, 1, l.line, 1),
          options: {
            isWholeLine: true,
            className: `hot-line hot-${Math.min(4, Math.ceil((l.ticks / max) * 4))}`,
            hoverMessage: {
              value: `${l.instructions} instruções · ${l.ticks} ticks (${l.compute} cálculo, ${l.action} ação)`,
            },
          },
        })),
    );
  }, [breakpoints, hot, profiling, selected]);

  return (
    <div
      className="editor"
      ref={host}
      data-testid="editor"
      data-language={editorLanguage}
      data-source-hash={sourceHash}
    />
  );
}
