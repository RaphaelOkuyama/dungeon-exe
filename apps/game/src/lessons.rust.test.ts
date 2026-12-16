import { describe, expect, it } from 'vitest';
import { TECHS, arenaSize, closureOf, createWorldState } from '@dungeon/engine';
import { rustSource, runtimeFor } from '@dungeon/scripting';
import { contextualTip } from './education/mentor';
import { lessonsFor } from './lessons';
import { validationContext } from './runtime/knowledge';
import { Session } from './runtime/session';

const pages = lessonsFor('rust');
const mistakeSource = (code: string) => (/\bfn\s+main\s*\(/.test(code) ? code : rustSource(code));

describe('Grimório do Cavaleiro Rúnico', () => {
  it('cobre as 141 tecnologias da campanha sem cair para outra linguagem', () => {
    expect(TECHS).toHaveLength(141);
    expect(TECHS.filter((tech) => !pages.some((page) => page.id === tech.id))).toEqual([]);
    for (const other of ['python', 'javascript', 'java', 'csharp', 'go', 'c', 'cpp'] as const)
      expect(pages.some((page, i) => page === lessonsFor(other)[i])).toBe(false);
  });

  for (const page of pages) {
    it(`${page.id}: executa com os conhecimentos da página e diagnostica os erros`, () => {
      const known = closureOf(page.id);
      const state = createWorldState(42);
      state.techs = known;
      state.introDone = true;
      const session = new Session(state, 42, 'rust');
      session.world.expand(arenaSize(known));
      session.runCode(page.example);
      session.advance(20_000);
      expect(session.diagnostics, page.example).toEqual([]);
      expect(page.mistakes.length).toBeGreaterThan(0);
      const context = validationContext('rust', known, [], false);
      for (const mistake of page.mistakes) {
        const code = mistakeSource(mistake.code);
        const result = runtimeFor('rust').prepare({ language: 'rust', code }, context);
        expect(result.ok, code).toBe(false);
        if (!result.ok) expect(result.diagnostics[0]?.kind, code).not.toBe('locked');
      }
    });
  }
});

describe('Mentor do Cavaleiro Rúnico', () => {
  const diagnose = (body: string) => {
    const state = createWorldState(42);
    state.techs = TECHS.map((tech) => tech.id);
    state.introDone = true;
    const session = new Session(state, 42, 'rust');
    session.runCode(rustSource(body.replace(/^/gm, '    ')));
    session.advance(20_000);
    const message = session.diagnostics[0]?.message;
    expect(message, body).toBeTruthy();
    return contextualTip({ verdict: 'RUNTIME_ERROR', message }, 'rust');
  };

  it.each([
    ['let s = String::from("a");\nlet t = s;\nprintln!("{} {}", s, t);', 'clone'],
    ['let x = 1;\nx = 2;', 'let mut'],
    ['let mut x = 1;\nlet a = &mut x;\nlet b = &mut x;\n*a += 1;\n*b += 1;', '&mut'],
    ['let v = vec![1, 2];\nlet _ = v[5];', 'len()'],
    ['let hp = get_ally_health(9);\nlet _ = hp.unwrap();', 'unwrap_or'],
    ['unsafe { let _x = 1; }', 'unsafe'],
  ])('%s', (body, hint) => {
    expect(diagnose(body)).toContain(hint);
  });

  it('orienta comparações e ownership numa resposta errada', () => {
    expect(contextualTip({ verdict: 'WRONG_ANSWER' }, 'rust')).toContain('ownership');
  });
});
