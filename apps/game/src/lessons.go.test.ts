import { describe, expect, it } from 'vitest';
import { TECHS, arenaSize, closureOf, createWorldState } from '@dungeon/engine';
import { goSource, runtimeFor } from '@dungeon/scripting';
import { lessonsFor } from './lessons';
import { validationContext } from './runtime/knowledge';
import { Session } from './runtime/session';

const pages = lessonsFor('go');
describe('Grimório do Necromante', () => {
  it('cobre as 141 tecnologias da campanha', () => {
    expect(TECHS).toHaveLength(141);
    expect(TECHS.filter((tech) => !pages.some((page) => page.id === tech.id))).toEqual([]);
  });
  it('não herda sintaxe Python das páginas compartilhadas', () => {
    const python = /\bdef \w|\belif\b|\bTrue\b|\bFalse\b|\bNone\b|print\(|[Tt]upla|Python|sorted\(/;
    const leaks = pages.filter(({ title, why, inGame, realWorld, params, returns, what }) =>
      python.test([title, why, inGame, realWorld, params, returns].join(' ') + (what[0] ?? '')),
    );
    expect(
      leaks.map(({ id, why, inGame, returns, params, what }) => [id, why, inGame, returns, params, what]),
    ).toEqual([]);
  });
  for (const page of pages) {
    it(`${page.id}: executa com os conhecimentos da página e diagnostica os erros`, () => {
      const known = closureOf(page.id);
      const state = createWorldState(42);
      state.techs = known;
      state.introDone = true;
      const session = new Session(state, 42, 'go');
      session.world.expand(arenaSize(known));
      session.runCode(page.example);
      session.advance(20_000);
      expect(session.diagnostics, page.example).toEqual([]);
      expect(page.mistakes.length).toBeGreaterThan(0);
      const context = validationContext('go', known, [], false);
      for (const mistake of page.mistakes) {
        const code = goSource(mistake.code);
        const result = runtimeFor('go').prepare({ language: 'go', code }, context);
        expect(result.ok, code).toBe(false);
        if (!result.ok) expect(result.diagnostics[0]?.kind).not.toBe('locked');
      }
    });
  }
});
