import {
  LEGACY_LANGUAGE,
  appendCSharpMain,
  appendGoMain,
  appendCMain,
  insertCMembers,
  insertCppMembers,
  appendCppMain,
  insertRustMembers,
  appendRustMain,
  insertGoMembers,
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
import { GO_TARIFF } from './goReferences';
import { C_TARIFF } from './cReferences';
import { CPP_TARIFF } from './cppReferences';
import { RUST_TARIFF } from './rustReferences';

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
  if (language === 'go') return insertGoMembers(tests, implementation);
  if (language === 'c') return insertCMembers(tests, implementation);
  if (language === 'cpp') return insertCppMembers(tests, implementation);
  if (language === 'rust') return insertRustMembers(tests, implementation);
  return language === 'java' ? insertJavaMembers(tests, implementation) : implementation + '\n' + tests;
}

const TARIFFS: Record<AvailableLanguage, string> = {
  python: TESTED_TARIFF,
  javascript: JAVASCRIPT_TARIFF,
  java: JAVA_TARIFF,
  csharp: CSHARP_TARIFF,
  go: GO_TARIFF,
  c: C_TARIFF,
  cpp: CPP_TARIFF,
  rust: RUST_TARIFF,
};

/** Em C o retorno vira Value pelo construtor do seu tipo; ponteiros (arrays) ficam sem traço público. */
function cTrace(source: string): string {
  const type = new RegExp(`^(.*?)\\s*\\b${RESULT};$`, 'm')
    .exec(source)?.[1]
    ?.replace(/\b(const|unsigned|signed)\b\s*/g, '')
    .trim();
  const build =
    type === 'Value'
      ? RESULT
      : type === 'bool'
        ? `value_bool(${RESULT})`
        : type === 'double' || type === 'float'
          ? `value_double(${RESULT})`
          : type === 'char *' || type === 'char*'
            ? `value_str(${RESULT})`
            : type && /^(char|short|int|long|long long|size_t)$/.test(type)
              ? `value_int(${RESULT})`
              : null;
  return build ? appendCMain(source, `    trace_value("retorno público", ${build});`) : source;
}

/** Em C++ o retorno vira Value por conversão implícita; classes do jogador ficam sem traço público. */
function cppTrace(source: string): string {
  const type = new RegExp(`^(.*?)\\s*\\b${RESULT};$`, 'm').exec(source)?.[1]?.trim();
  const ok =
    type &&
    /^(int|long|double|bool|char|std::string|Value|std::vector<(int|long|double|bool|std::string|Value)>)$/.test(
      type,
    );
  return ok ? appendCppMain(source, `    trace_value("retorno público", ${RESULT});`) : source;
}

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
    if (language === 'go') return [appendGoMain(source, '\t' + trace)];
    if (language === 'c') return [cTrace(source)];
    if (language === 'cpp') return [cppTrace(source)];
    if (language === 'rust') return [appendRustMain(source, `    ${trace};`)];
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
