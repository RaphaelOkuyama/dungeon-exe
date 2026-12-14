import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMBAT13, type Combat13 } from './arena13';
import { runCombat, runParty } from './arena13run';

const ENV = process.env['ARENA13'];
describe.runIf(!!ENV)('Arena Mestre e Boss Rush — famílias de estratégia (ARENA13)', () => {
  const kinds = (ENV ?? '').split(',').filter((k): k is Combat13 => COMBAT13.includes(k as Combat13));
  const seeds = (process.env['ARENA13_SEEDS'] ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
  const modes = (process.env['ARENA13_MODES'] ?? 'arcane_arena:master,boss_rush:endurance,boss_rush:master')
    .split(',')
    .map((x) => x.split(':') as [string, string]);
  for (const kind of kinds)
    for (const [mode, difficulty] of modes)
      for (const seed of seeds)
        it(`${kind} · ${mode} ${difficulty} · seed ${seed}`, () => {
          const level = process.env['ARENA13_LEVEL'] ? Number(process.env['ARENA13_LEVEL']) : undefined;
          const r = runCombat(kind, mode, difficulty, seed, level);
          console.log('ARENA13', JSON.stringify(r));
          if (process.env['ARENA13_OUT'])
            appendFileSync(process.env['ARENA13_OUT'], JSON.stringify(r) + '\n');
          expect(r.diag).toBeUndefined();
        }, 600_000);
});

const PARTY = process.env['ARENA13_PARTY'];
describe.runIf(!!PARTY)('modos avançados com equipe (ARENA13_PARTY)', () => {
  const kinds = (PARTY ?? '').split(',').filter((k): k is Combat13 => COMBAT13.includes(k as Combat13));
  const seeds = (process.env['ARENA13_SEEDS'] ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
  const size = Number(process.env['ARENA13_SIZE'] ?? 4);
  const modes = (process.env['ARENA13_MODES'] ?? 'arcane_arena:master,boss_rush:master')
    .split(',')
    .map((x) => x.split(':') as [string, string]);
  for (const kind of kinds)
    for (const [mode, difficulty] of modes)
      for (const seed of seeds)
        it(`${kind} · ${mode} ${difficulty} · equipe de ${size} · seed ${seed}`, () => {
          const r = runParty(kind, mode, difficulty, seed, size);
          console.log('ARENA13', JSON.stringify(r));
          if (process.env['ARENA13_OUT'])
            appendFileSync(process.env['ARENA13_OUT'], JSON.stringify(r) + '\n');
          expect(r.diag).toBeUndefined();
        }, 600_000);
});
