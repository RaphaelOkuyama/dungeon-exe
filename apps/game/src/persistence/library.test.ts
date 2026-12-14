import { expect, it } from 'vitest';
import { diffLines } from './library';

it('diff por linhas mostra só o que mudou', () => {
  const d = diffLines('a\nb\nc', 'a\nx\nc\nd');
  expect(d.map((l) => l.op + l.text)).toEqual([' a', '-b', '+x', ' c', '+d']);
  expect(diffLines('igual', 'igual').every((l) => l.op === ' ')).toBe(true);
  expect(diffLines('', 'novo').map((l) => l.op)).toEqual(['-', '+']);
});
