import {
  ALL_FUNCTIONS,
  CONSTANTS,
  NAMESPACES,
  TECHS,
  unlockedFunctions,
  unlockedSyntax,
} from '@dungeon/engine';
import { runtimeFor, type AvailableLanguage, type ValidationContext } from '@dungeon/scripting';
import { GAMEPLAY_OPERATIONS } from './hostApi';
import { JAVA_HOST_SIGNATURES } from './javaSignatures';

const competencies: Readonly<Record<string, string>> = {
  while: 'repetition',
  for: 'repetition',
  flow: 'flow-control',
  if: 'decisions',
  else: 'decisions',
  def: 'functions',
  params: 'functions',
  return: 'functions',
  recursion: 'recursion',
  variables: 'state',
  math: 'arithmetic',
  compare: 'comparison',
  bool: 'logic',
  list: 'sequences',
  tuple: 'fixed-sequences',
  dict: 'key-value',
  set: 'uniqueness',
};

export function knowledgeMap(language: AvailableLanguage) {
  const runtime = runtimeFor(language);
  return TECHS.map((tech) => ({
    technology: tech.id,
    language,
    constructs: tech.unlocksSyntax.map((id) => ({
      id,
      competency: competencies[id],
      implemented: runtime.capabilities.includes(id),
    })),
    operations: GAMEPLAY_OPERATIONS.filter((op) => op.knowledge.includes(tech.id)).map((op) => op.id),
  }));
}

export function validationContext(
  language: AvailableLanguage,
  techs: readonly string[],
  extraFunctions: readonly string[],
  allowExtras: boolean,
): ValidationContext {
  const runtime = runtimeFor(language);
  const functions = unlockedFunctions(techs);
  return {
    knownFunctions: [...ALL_FUNCTIONS, ...extraFunctions],
    constants: CONSTANTS,
    unlockedFunctions: allowExtras ? [...functions, ...extraFunctions] : functions,
    unlockedSyntax: [
      ...unlockedSyntax(techs),
      ...(language !== 'python' && techs.includes('debugger') ? ['exceptions'] : []),
    ].filter((feature) => runtime.capabilities.includes(feature)),
    namespaces: NAMESPACES,
    ...(language === 'java' ||
    language === 'csharp' ||
    language === 'go' ||
    language === 'c' ||
    language === 'cpp' ||
    language === 'rust'
      ? { javaSignatures: JAVA_HOST_SIGNATURES }
      : {}),
  };
}
