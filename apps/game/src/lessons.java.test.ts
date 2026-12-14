import { describe, expect, it } from 'vitest';
import { TECHS, arenaSize, closureOf, createWorldState } from '@dungeon/engine';
import { javaSource } from '@dungeon/scripting';
import { lessonFor, lessonsFor } from './lessons';
import { Session } from './runtime/session';

function play(techs: string[], code: string) {
  const state = createWorldState(42);
  state.techs = techs;
  state.introDone = true;
  const s = new Session(state, 42, 'java');
  s.world.expand(arenaSize(techs));
  s.runCode(code);
  s.advance(20_000);
  return s;
}

describe('grimório Java', () => {
  const pages = lessonsFor('java');
  it('cobre todas as tecnologias com texto Java e relações reais', () => {
    expect(TECHS.filter((t) => !pages.some((l) => l.id === t.id)).map((t) => t.id)).toEqual([]);
    const other =
      /\bNone\b|\bTrue\b|\bFalse\b|\bdef\b|\belif\b|range\(|\b(?:uma|de) tuplas?\b|\bdicionários?\b|\bbool\b|\bint\(|\blen\(|\bundefined\b|===|\bconst\b|\blet\b|JavaScript|Python/;
    for (const l of pages) {
      const text = [
        ...l.what,
        l.title,
        l.why,
        l.inGame,
        l.realWorld,
        l.syntax,
        l.params,
        l.returns,
        l.example,
        l.exercise,
        ...l.mistakes.map((m) => m.code + m.why),
      ];
      for (const t of text) expect(t, `${l.id}: ${t}`).not.toMatch(other);
      for (const r of l.relations) expect(lessonFor(r, 'java'), `${l.id} -> ${r}`).toBeDefined();
    }
  });
  for (const l of pages) {
    const techs = closureOf(l.id);
    it(`${l.id}: o exemplo Java usa só o que já foi liberado e roda sem erro`, () => {
      expect(l.example).toContain('public class Main');
      expect(play(techs, l.example).snapshot().diagnostics, l.example).toEqual([]);
    });
    it(`${l.id}: cada erro comum Java falha sem estar bloqueado`, () => {
      expect(l.mistakes.length).toBeGreaterThan(0);
      for (const m of l.mistakes) {
        const s = play(techs, m.code.startsWith('static ') ? javaSource('', m.code) : javaSource(m.code));
        expect(s.runState, m.code).toBe('ERROR');
        expect(s.diagnostics[0]?.kind, `${m.code} ${JSON.stringify(s.diagnostics)}`).not.toBe('locked');
      }
    });
  }
});
