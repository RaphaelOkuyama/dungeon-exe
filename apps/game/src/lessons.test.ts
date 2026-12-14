import { describe, expect, it } from 'vitest';
import { TECHS, arenaSize, closureOf, createWorldState } from '@dungeon/engine';
import { LESSONS, lessonFor } from './lessons';
import { Session } from './runtime/session';

function play(techs: string[], code: string) {
  const state = createWorldState(42);
  state.techs = techs;
  state.introDone = true;
  for (const k of ['bones', 'crystals', 'cores', 'runes', 'jelly'] as const) state[k] = 60;
  const s = new Session(state);
  s.world.expand(arenaSize(techs));
  s.runCode(code);
  s.advance(20_000);
  return s;
}

describe('grimório', () => {
  it('há uma página para cada conhecimento e nenhuma sobrando', () => {
    expect(LESSONS.map((l) => l.id).sort()).toEqual(TECHS.map((t) => t.id).sort());
  });
  it('páginas obrigatórias existem', () => {
    for (const id of ['if', 'variables', 'movement', 'for_range', 'functions', 'lists', 'sets'])
      expect(lessonFor(id), id).toBeDefined();
  });
  it('todos os campos exigidos estão preenchidos e as relações apontam para páginas reais', () => {
    for (const l of LESSONS) {
      for (const k of [
        'title',
        'why',
        'syntax',
        'params',
        'returns',
        'example',
        'inGame',
        'realWorld',
        'exercise',
      ] as const)
        expect(l[k].length, `${l.id}.${k}`).toBeGreaterThan(0);
      expect(l.what.length, l.id).toBeGreaterThan(0);
      expect(l.mistakes.length, l.id).toBeGreaterThan(0);
      for (const r of l.relations) expect(lessonFor(r), `${l.id} -> ${r}`).toBeDefined();
    }
  });
  for (const l of LESSONS) {
    const techs = closureOf(l.id);
    it(`${l.id}: o exemplo usa só o que já foi liberado e roda sem erro`, () => {
      const s = play(techs, l.example);
      expect(s.snapshot().diagnostics, l.example).toEqual([]);
      expect(s.runState === 'ERROR', `${l.id}: ${JSON.stringify(s.diagnostics)}`).toBe(false);
    });
    it(`${l.id}: cada erro comum realmente falha (e não por estar bloqueado)`, () => {
      for (const m of l.mistakes) {
        const s = play(techs, m.code);
        expect(s.runState, m.code).toBe('ERROR');
        expect(s.diagnostics[0]?.kind, m.code).not.toBe('locked');
      }
    });
  }
});
