import { expect, it } from 'vitest';
import { LANGUAGES } from '@dungeon/scripting';
import { sprites } from './pixels';

it('toda classe do catálogo, jogável ou planejada, tem sprite de 24 pixels de largura', () => {
  for (const { id } of LANGUAGES) {
    expect(sprites[id].length, id).toBeGreaterThan(0);
    expect(Math.max(...sprites[id].map((row) => row.length)), id).toBeLessThanOrEqual(24);
  }
});
