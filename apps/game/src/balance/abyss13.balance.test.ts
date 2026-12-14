import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isAvailableLanguage } from '@dungeon/scripting';
import { ABYSS_STRATEGIES, type AbyssStrategy } from './abyss13';
import { runAbyss } from './abyss13run';

const ENV = process.env['ABYSS13'];
describe.runIf(!!ENV)('Abismo 13 — comparação de estratégias (ABYSS13)', () => {
  const kinds = (ENV ?? '')
    .split(',')
    .filter((k): k is AbyssStrategy => ABYSS_STRATEGIES.includes(k as AbyssStrategy));
  const seeds = (process.env['ABYSS13_SEEDS'] ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
  const diffs: [string, number][] = (process.env['ABYSS13_DIFFS'] ?? 'classic:8,endurance:6')
    .split(',')
    .map((x) => [x.split(':')[0]!, Number(x.split(':')[1])]);
  for (const kind of kinds)
    for (const [difficulty, floors] of diffs)
      for (const seed of seeds)
        it(`${kind} · ${difficulty} · seed ${seed}`, async () => {
          const language = process.env['ABYSS13_LANGUAGE'] ?? 'python';
          if (!isAvailableLanguage(language)) throw new Error('ABYSS13_LANGUAGE inválida.');
          const r = runAbyss(kind, seed, difficulty, floors, process.env['ABYSS13_CONFIG'] ?? 'v2', language);
          console.log('ABYSS13', JSON.stringify(r));
          if (process.env['ABYSS13_OUT'])
            appendFileSync(process.env['ABYSS13_OUT'], JSON.stringify(r) + '\n');
          // A é o legado da 07 sem alterações; seus erros de script são resultado registrado, não falha do harness.
          if (kind !== 'A') expect(r.diag).toBeUndefined();
          // Entrega os resultados intermediários ao processo pai entre simulações longas.
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }, 600_000);
});
