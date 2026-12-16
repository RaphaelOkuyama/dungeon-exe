import { describe, expect, it } from 'vitest';
import { TECHS, arenaSize, closureOf, createWorldState } from '@dungeon/engine';
import { cSource, runtimeFor } from '@dungeon/scripting';
import { contextualTip } from './education/mentor';
import { lessonsFor } from './lessons';
import { validationContext } from './runtime/knowledge';
import { Session } from './runtime/session';

const pages = lessonsFor('c');
/** Um erro comum é um trecho de main ou, quando declara funções, um programa completo. */
const mistakeSource = (code: string) => (/\bmain\s*\(/.test(code) ? code : cSource(code));

describe('Grimório do Guardião', () => {
  it('cobre as 141 tecnologias da campanha sem cair para outra linguagem', () => {
    expect(TECHS).toHaveLength(141);
    expect(TECHS.filter((tech) => !pages.some((page) => page.id === tech.id))).toEqual([]);
    for (const other of ['python', 'javascript', 'java', 'csharp', 'go'] as const)
      expect(pages.some((page, i) => page === lessonsFor(other)[i])).toBe(false);
  });
  it('não herda sintaxe de outras linguagens nas páginas compartilhadas', () => {
    const foreign =
      /\bdef \w|\belif\b|\bTrue\b|\bFalse\b|\bNone\b|print\(|[Tt]upla|Python|sorted\(|:=|\bfunc \w|\bnil\b|fmt\.|goroutine|\bslices?\b|=>|\blet \w|console\.log|System\.out|ArrayList|\bnull\b/;
    const leaks = pages.filter(({ title, why, inGame, realWorld, params, returns, what }) =>
      foreign.test([title, why, inGame, realWorld, params, returns, ...what].join(' ')),
    );
    expect(
      leaks.map(({ id, title, why, inGame, returns, params, what }) => [
        id,
        title,
        why,
        inGame,
        returns,
        params,
        what,
      ]),
    ).toEqual([]);
  });
  for (const page of pages) {
    it(`${page.id}: executa com os conhecimentos da página e diagnostica os erros`, () => {
      const known = closureOf(page.id);
      const state = createWorldState(42);
      state.techs = known;
      state.introDone = true;
      const session = new Session(state, 42, 'c');
      session.world.expand(arenaSize(known));
      session.runCode(page.example);
      session.advance(20_000);
      expect(session.diagnostics, page.example).toEqual([]);
      expect(page.mistakes.length).toBeGreaterThan(0);
      const context = validationContext('c', known, [], false);
      for (const mistake of page.mistakes) {
        const code = mistakeSource(mistake.code);
        const result = runtimeFor('c').prepare({ language: 'c', code }, context);
        expect(result.ok, code).toBe(false);
        if (!result.ok) expect(result.diagnostics[0]?.kind, code).not.toBe('locked');
      }
    });
  }
});

describe('Mentor do Guardião', () => {
  const diagnose = (body: string) => {
    const state = createWorldState(42);
    state.techs = TECHS.map((tech) => tech.id);
    state.introDone = true;
    const session = new Session(state, 42, 'c');
    session.runCode(cSource(body.replace(/^/gm, '    ')));
    session.advance(20_000);
    const message = session.diagnostics[0]?.message;
    expect(message, body).toBeTruthy();
    return contextualTip({ verdict: 'RUNTIME_ERROR', message }, 'c');
  };
  it.each([
    ['int *p = NULL;\n*p = 1;', 'NULL'],
    ['int a[2] = {0};\nint i = 2;\na[i] = 1;', 'N - 1'],
    ['int *p = malloc(sizeof(int));\n*p = 1;\nfree(p);\n*p = 2;', 'free'],
    ['int *p = malloc(sizeof(int));\nfree(p);\nfree(p);', 'uma única vez'],
    ['int x;\nint y = x + 1;', 'Inicialize'],
    ['int x = 2147483647;\nx = x + 1;', 'INT_MAX'],
    ['char *s = "abc";\ns[0] = \'x\';', 'strcpy'],
    ['int v = 0;\nget_ally_health(1);\nattack(v);', '&v'],
  ])('%s', (body, hint) => {
    expect(diagnose(body)).toContain(hint);
  });
  it('compara textos com strcmp numa resposta errada', () => {
    expect(contextualTip({ verdict: 'WRONG_ANSWER' }, 'c')).toContain('strcmp');
  });
});
