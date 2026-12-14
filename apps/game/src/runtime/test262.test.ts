import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { runtimeFor } from '@dungeon/scripting';
import { validationContext } from './knowledge';
import { Session } from './session';

/**
 * Amostra representativa do Test262 (revisão, regras e seleção em `tests/test262/manifest.json`). Os casos rodam
 * somente na VM do jogo. O adaptador é limitado: renomeia as chamadas do harness (`assert`, `assert.sameValue`,
 * `assert.notSameValue`, `assert.throws`, `Test262Error`, `$DONOTEVALUATE`) para funções escritas no próprio perfil.
 * O runtime não sabe que está rodando o Test262. Resultado: aprovado, reprovado ou excluído (com motivo).
 * `T262_RECORD=1` regrava `tests/test262/results.json`; sem ele, o teste exige os mesmos resultados registrados.
 */
const DIR = 'tests/test262';
type Case = { path: string; negative: { phase: string; type: string } | null };
type Outcome = { path: string; result: 'pass' | 'fail' | 'excluded'; reason?: string };

const PRELUDE = `function __fail(m) { throw new Error("Test262Error: " + m); }
function __T262(m) { return new Error("Test262Error: " + m); }
function __same(a, b) { if (a === b) return a !== 0 || 1 / a === 1 / b; return a !== a && b !== b; }
function __sameValue(a, b, m) { if (!__same(a, b)) __fail("esperado " + String(b) + ", obtido " + String(a) + (m ? " · " + m : "")); }
function __notSameValue(a, b, m) { if (__same(a, b)) __fail("valores iguais" + (m ? " · " + m : "")); }
function __assert(c, m) { if (c !== true) __fail("asserção falsa" + (m ? " · " + m : "")); }
function __throws(kind, f, m) {
  try { f(); } catch (e) {
    const got = e !== null && typeof e === "object" ? (String(e.message).startsWith("Test262Error:") ? "Test262Error" : e.name) : typeof e;
    if (got !== kind) __fail("esperado " + kind + ", obtido " + got + (m ? " · " + m : ""));
    return;
  }
  __fail("nada foi lançado; esperado " + kind + (m ? " · " + m : ""));
}
`;

const adapt = (source: string) =>
  source
    .replace(/\bassert\.sameValue\(/g, '__sameValue(')
    .replace(/\bassert\.notSameValue\(/g, '__notSameValue(')
    .replace(/\bassert\.throws\(\s*([A-Za-z0-9]+)\s*,/g, '__throws("$1",')
    .replace(/\bassert\(/g, '__assert(')
    .replace(/\bnew Test262Error\(/g, '__T262(')
    .replace(/\$DONOTEVALUATE\(\)/g, '__fail("DONOTEVALUATE")')
    .replace(/\$ERROR\(/g, '__fail(');

const ALL = TECHS.map((t) => t.id);
const OUTSIDE =
  /^(Function|eval|Date|arguments|isNaN|isFinite|parseInt|parseFloat|Symbol|Reflect|Proxy|globalThis|ReferenceError|SyntaxError|EvalError|URIError) não está definido/;

function judge(test: Case): Outcome {
  const source = PRELUDE + adapt(readFileSync(`${DIR}/cases/${test.path}`, 'utf8'));
  const prepared = runtimeFor('javascript').prepare(
    { code: source, language: 'javascript' },
    validationContext('javascript', ALL, [], false),
  );
  const out = (result: Outcome['result'], reason?: string): Outcome => ({
    path: test.path,
    result,
    ...(reason ? { reason: reason.slice(0, 160) } : {}),
  });
  if (!prepared.ok) {
    const d = prepared.diagnostics[0]!;
    if (test.negative?.phase === 'parse' && d.kind === 'syntax') return out('pass');
    if (d.kind === 'unsupported') return out('excluded', `perfil: ${d.message}`);
    return out('fail', `${d.kind}: ${d.message}`);
  }
  if (test.negative?.phase === 'parse') return out('fail', 'programa inválido foi aceito');
  const world = World.create(7).state;
  world.techs = ALL;
  const session = new Session(world, 7, 'javascript');
  session.runCode(source);
  session.advance(200_000);
  const state = session.snapshot().runState;
  const error = session.diagnostics[0];
  if (test.negative) {
    if (state === 'ERROR' && error?.message.includes(test.negative.type)) return out('pass');
    if (error && (/indisponível/.test(error.message) || OUTSIDE.test(error.message)))
      return out('excluded', `perfil (execução): ${error.message}`);
    return out('fail', `esperado ${test.negative.type}; ${state} ${error?.message ?? ''}`);
  }
  if (state === 'COMPLETED' && !error) return out('pass');
  if (state === 'RUNNING') return out('fail', 'não terminou no limite de ticks');
  // Recusa explícita do perfil em tempo de execução, ou global fora da biblioteca documentada em javascript-subset.md.
  if (error && (/indisponível/.test(error.message) || OUTSIDE.test(error.message)))
    return out('excluded', `perfil (execução): ${error.message}`);
  return out('fail', `${error?.kind}: ${error?.message}`);
}

it.runIf(existsSync(`${DIR}/manifest.json`))(
  'amostra do Test262 mantém os resultados registrados',
  () => {
    const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, 'utf8')) as {
      revision: string;
      cases: Case[];
    };
    const outcomes = manifest.cases.map(judge);
    const summary = { pass: 0, fail: 0, excluded: 0 };
    for (const o of outcomes) summary[o.result]++;
    if (process.env['T262_RECORD']) {
      writeFileSync(
        `${DIR}/results.json`,
        JSON.stringify({ revision: manifest.revision, total: outcomes.length, summary, outcomes }, null, 1) +
          '\n',
      );
      return;
    }
    const recorded = JSON.parse(readFileSync(`${DIR}/results.json`, 'utf8')) as { outcomes: Outcome[] };
    expect(outcomes.map((o) => `${o.path} ${o.result}`)).toEqual(
      recorded.outcomes.map((o) => `${o.path} ${o.result}`),
    );
  },
  600_000,
);
