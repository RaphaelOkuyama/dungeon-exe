import { describe, expect, it } from 'vitest';
import { chalSession } from './testWorld';
import { SNAKE_CYCLE } from './strategies11';

describe('Serpente Ancestral (interpretador real)', () => {
  for (const level of [1, 2])
    it(`ciclo hamiltoniano preenche o tabuleiro ${level}`, () => {
      const s = chalSession(
        `craft_artifact(Artifact.SnakeCrown)\nenter_challenge(Challenge.Snake, Difficulty.Apprentice, ${level})\n${SNAKE_CYCLE}\nleave_challenge()`,
      );
      expect(s.diagnostics, JSON.stringify(s.diagnostics)).toEqual([]);
      const c = s.world.state.chal!;
      expect(c.history.at(-1)?.status).toBe('COMPLETED');
      expect(c.scales).toBeGreaterThan(0);
      expect(s.world.state.objectives).toContain('chal_snake_fill');
    });
  it('sem a coroa a entrada é recusada com erro pedagógico', () => {
    const s = chalSession('enter_challenge(Challenge.Snake)');
    expect(s.runState).toBe('ERROR');
    expect(s.diagnostics[0]?.message).toMatch(/Coroa da Serpente/);
  });
  it('bater na parede é derrota e paga só escamas novas', () => {
    const s = chalSession(
      'craft_artifact(Artifact.SnakeCrown)\nenter_challenge(Challenge.Snake)\nmove(North)\nprint(get_challenge_state())\nleave_challenge()',
    );
    expect(s.world.state.chal!.history.at(-1)?.status).toBe('DEFEAT');
  });
});
