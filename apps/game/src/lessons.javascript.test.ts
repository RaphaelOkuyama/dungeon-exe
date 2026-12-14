import { describe, expect, it } from 'vitest';
import { TECHS, arenaSize, closureOf, createWorldState } from '@dungeon/engine';
import { lessonFor, lessonsFor } from './lessons';
import { Session } from './runtime/session';

function play(techs: string[], code: string) {
  const state = createWorldState(42);
  state.techs = techs;
  state.introDone = true;
  const s = new Session(state, 42, 'javascript');
  s.world.expand(arenaSize(techs));
  s.runCode(code);
  s.advance(20_000);
  return s;
}

describe('grimório JavaScript', () => {
  const pages = lessonsFor('javascript');
  it('cobre todas as tecnologias com texto JavaScript e relações reais', () => {
    expect(TECHS.filter((t) => !pages.some((l) => l.id === t.id)).map((t) => t.id)).toEqual([]);
    const python =
      /\bNone\b|\bTrue\b|\bFalse\b|\bdef\b|\belif\b|range\(|\btuplas?\b|\bdicionários?\b|\blen\(|\.append\(/;
    for (const l of pages) {
      expect(l.example).not.toMatch(/:\n/);
      const text = [
        ...l.what,
        l.syntax,
        l.params,
        l.returns,
        l.example,
        l.exercise,
        ...l.mistakes.map((m) => m.code + m.why),
      ];
      for (const t of text) expect(t, `${l.id}: ${t}`).not.toMatch(python);
      for (const r of l.relations) expect(lessonFor(r, 'javascript'), `${l.id} -> ${r}`).toBeDefined();
    }
  });
  for (const l of pages) {
    const techs = closureOf(l.id);
    it(`${l.id}: o exemplo JavaScript usa só o que já foi liberado e roda sem erro`, () => {
      const s = play(techs, l.example);
      expect(s.snapshot().diagnostics, l.example).toEqual([]);
    });
    it(`${l.id}: cada erro comum JavaScript falha sem estar bloqueado`, () => {
      for (const m of l.mistakes) {
        const s = play(techs, m.code);
        expect(s.runState, m.code).toBe('ERROR');
        expect(s.diagnostics[0]?.kind, `${m.code} ${JSON.stringify(s.diagnostics)}`).not.toBe('locked');
      }
    });
  }
});
