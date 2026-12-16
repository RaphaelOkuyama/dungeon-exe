import { describe, expect, it } from 'vitest';
import { TECHS, arenaSize, closureOf, createWorldState } from '@dungeon/engine';
import { cppSource, runtimeFor } from '@dungeon/scripting';
import { contextualTip } from './education/mentor';
import { lessonsFor } from './lessons';
import { validationContext } from './runtime/knowledge';
import { Session } from './runtime/session';

const pages = lessonsFor('cpp');
/** Um erro comum é um trecho de main ou, quando declara funções, um programa completo. */
const mistakeSource = (code: string) => (/\bmain\s*\(/.test(code) ? code : cppSource(code));

describe('Grimório do Arquimago', () => {
  it('cobre as 141 tecnologias da campanha sem cair para outra linguagem', () => {
    expect(TECHS).toHaveLength(141);
    expect(TECHS.filter((tech) => !pages.some((page) => page.id === tech.id))).toEqual([]);
    for (const other of ['python', 'javascript', 'java', 'csharp', 'go', 'c'] as const)
      expect(pages.some((page, i) => page === lessonsFor(other)[i])).toBe(false);
  });
  it('não herda sintaxe de outras linguagens nas páginas compartilhadas', () => {
    const foreign =
      /\bdef \w|\belif\b|\bTrue\b|\bFalse\b|\bNone\b|print\(|[Tt]upla|Python|sorted\(|:=|\bfunc \w|\bnil\b|fmt\.|goroutine|\bslices?\b|=>|\blet \w|console\.log|System\.out|ArrayList|\bnull\b|\bNULL\b|malloc|IntArray|RESOURCE_|ENEMY_/;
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
      const session = new Session(state, 42, 'cpp');
      session.world.expand(arenaSize(known));
      session.runCode(page.example);
      session.advance(20_000);
      expect(session.diagnostics, page.example).toEqual([]);
      expect(page.mistakes.length).toBeGreaterThan(0);
      const context = validationContext('cpp', known, [], false);
      for (const mistake of page.mistakes) {
        const code = mistakeSource(mistake.code);
        const result = runtimeFor('cpp').prepare({ language: 'cpp', code }, context);
        expect(result.ok, code).toBe(false);
        if (!result.ok) expect(result.diagnostics[0]?.kind, code).not.toBe('locked');
      }
    });
  }
});

describe('Mentor do Arquimago', () => {
  const diagnose = (body: string) => {
    const state = createWorldState(42);
    state.techs = TECHS.map((tech) => tech.id);
    state.introDone = true;
    const session = new Session(state, 42, 'cpp');
    session.runCode(cppSource(body.replace(/^/gm, '    ')));
    session.advance(20_000);
    const message = session.diagnostics[0]?.message;
    expect(message, body).toBeTruthy();
    return contextualTip({ verdict: 'RUNTIME_ERROR', message }, 'cpp');
  };
  it.each([
    ['int* p = nullptr;\n*p = 1;', 'nullptr'],
    ['std::vector<int> v(2);\nv.at(2) = 1;', 'size() - 1'],
    ['int* p = new int(1);\ndelete p;\ndelete p;', 'RAII'],
    ['int* p = new int(1);\ndelete p;\n*p = 2;', 'destruído'],
    ['int* p = new int[3];\ndelete p;', 'delete[]'],
    ['auto v = get_ally_health(9);\nattack(*v);', 'value_or'],
    ['int x = 2147483647;\nx = x + 1;', 'long'],
    ['throw std::runtime_error("falhou");', 'catch'],
  ])('%s', (body, hint) => {
    expect(diagnose(body)).toContain(hint);
  });
  it('compara std::string e const char* numa resposta errada', () => {
    expect(contextualTip({ verdict: 'WRONG_ANSWER' }, 'cpp')).toContain('const char*');
  });
});
