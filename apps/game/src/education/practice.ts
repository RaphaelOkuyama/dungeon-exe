import {
  LEGACY_LANGUAGE,
  appendCSharpMain,
  appendJavaMain,
  insertJavaMembers,
  insertCSharpMembers,
  runtimeFor,
  type AvailableLanguage,
} from '@dungeon/scripting';
import { buildScenario } from '../lab/scenarios';
import { TESTED_TARIFF, type Contract, type PublicCase } from './catalog';
import { JAVASCRIPT_TARIFF } from './javascriptReferences';
import { JAVA_TARIFF } from './javaReferences';
import { CSHARP_TARIFF } from './csharpReferences';

export const RESULT = '__retorno_academia';

export function functionSource(
  script: string,
  c: PublicCase,
  language: AvailableLanguage = LEGACY_LANGUAGE,
): string {
  return runtimeFor(language).callSource(script, c.args, RESULT, 'resolver');
}

/** Junta a implementação avaliada aos testes do jogador. Em Java ela entra como membro de Main. */
export function withImplementation(implementation: string, tests: string, language: AvailableLanguage) {
  if (language === 'csharp') return insertCSharpMembers(tests, implementation);
  return language === 'java' ? insertJavaMembers(tests, implementation) : implementation + '\n' + tests;
}

const TARIFFS: Record<AvailableLanguage, string> = {
  python: TESTED_TARIFF,
  javascript: JAVASCRIPT_TARIFF,
  java: JAVA_TARIFF,
  csharp: CSHARP_TARIFF,
};

export function practiceSource(
  contract: Contract,
  c: PublicCase,
  scripts: string[],
  language: AvailableLanguage = LEGACY_LANGUAGE,
): string[] {
  if (contract.modality !== 'Função' && contract.modality !== 'Testes') return scripts;
  try {
    if (contract.modality === 'Testes') return [withImplementation(TARIFFS[language], scripts[0]!, language)];
    const source = functionSource(scripts[0]!, c, language);
    const trace = 'trace_value("retorno público", ' + RESULT + ')';
    if (language === 'csharp') return [appendCSharpMain(source, trace + ';')];
    return [language === 'java' ? appendJavaMain(source, trace + ';') : source + trace + '\n'];
  } catch {
    return scripts;
  }
}

export function prepareCase(contract: Contract, c: PublicCase, agents = contract.agents) {
  const world = buildScenario(c.scenario, { seed: c.seed, agents, challengeLevel: c.params?.sala });
  if (contract.id === 'patrulha') {
    world.x = c.seed % world.w;
    world.y = Math.floor(c.seed / world.w) % world.h;
  }
  if (contract.id === 'prova-engenharia') world.coins = 9000;
  if (contract.id === 'prova-sistemas') world.energy = 120;
  return world;
}
