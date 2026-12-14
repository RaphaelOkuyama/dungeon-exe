import { expect, it } from 'vitest';
import { TECHS, blockReason, closureOf, createWorldState } from '@dungeon/engine';
import { Session } from './session';
import { codeHash } from './debugger';
import { buildScenario, copyCampaign } from '../lab/scenarios';
import { LabRun } from '../lab/labRun';
import { runUnitTests } from '../lab/testing';

/**
 * Progressão legítima da 10: campanha nova → moedas só por código → fecho do Laboratório comprado na árvore →
 * primeira parada no depurador → profiler → testes no Laboratório sobre uma cópia, sem tocar a campanha.
 */
it('campanha nova chega ao depurador, profiler e laboratório só jogando', () => {
  const s = new Session(createWorldState(7));
  const w = s.world.state;
  const farm = (code: string, ticks: number) => {
    s.runCode(code);
    s.advance(ticks);
    s.stop();
  };
  const buyAll = (goal: string) => {
    const need = new Set(closureOf(goal));
    for (let pass = 0; pass < 4; pass++)
      for (const t of TECHS)
        if (
          need.has(t.id) &&
          !w.techs.includes(t.id) &&
          !blockReason(w.techs, w.level, w.coins, w.jelly, t.id, {
            bones: w.bones,
            crystals: w.crystals,
            cores: w.cores,
            runes: w.runes,
            ancient: w.ancient,
          })
        )
          expect(s.buy(t.id).ok).toBe(true);
    return [...need].every((id) => w.techs.includes(id));
  };
  // primeiro ataque (só attack() está liberado), depois coleta e laço comprados na árvore
  farm('attack()', 500);
  expect(buyAll('collect')).toBe(true);
  farm(Array(10).fill('attack()\ncollect()').join('\n'), 3000);
  expect(buyAll('while')).toBe(true);
  let guard = 0;
  while (![buyAll('profiler'), buyAll('laboratory')].every(Boolean)) {
    expect(
      ++guard,
      `travou em ${w.tick}: ${[...new Set([...closureOf('profiler'), ...closureOf('laboratory')])]
        .filter((id) => !w.techs.includes(id))
        .map(
          (id) =>
            `${id}: ${blockReason(w.techs, w.level, w.coins, w.jelly, id, { bones: w.bones, crystals: w.crystals, cores: w.cores, runes: w.runes, ancient: w.ancient })}`,
        )
        .join('; ')}`,
    ).toBeLessThan(200);
    farm('while True:\n    attack()\n    collect()', 20_000);
  }
  const tick = w.tick;

  // depurador: para antes da linha, sem custo, e registra o objetivo (recompensa 0)
  const code = 'def ciclo():\n    attack()\n    collect()\nfor i in range(3):\n    ciclo()';
  s.setBreakpoints(codeHash(code), [{ line: 2, enabled: true }]);
  const coins = w.coins;
  s.runCode(code);
  s.advance(1000);
  expect(s.runState).toBe('PAUSED');
  expect(w.objectives).toContain('dev_first_break');
  expect(w.coins).toBe(coins);
  s.setBreakpoints(codeHash(code), []);
  s.setProfiling(true);
  s.resumeDebug();
  s.advance(5000);
  expect(s.runState).toBe('COMPLETED');
  expect(w.objectives).toContain('dev_profile');

  // laboratório sobre uma cópia da campanha: testes rodam lá, a campanha fica igual
  const before = JSON.stringify(w);
  const copy = copyCampaign(w, 99);
  expect(copy.ok).toBe(true);
  if (!copy.ok) return;
  const r = runUnitTests('def um():\n    return 1\ndef test_um():\n    assert_equal(um(), 1)', () =>
    structuredClone(copy.state),
  );
  expect(r.results.map((x) => x.status)).toEqual(['PASSED']);
  const lab = new LabRun(buildScenario('slime', { seed: 1 }));
  lab.command({ kind: 'run', agent: 1, code: 'while True:\n    attack()\n    collect()' });
  lab.runTo(lab.tick + 5000);
  expect(JSON.stringify(w)).toBe(before);
  console.log('JOURNEY10', JSON.stringify({ tickAtLab: tick, techs: w.techs.length, level: w.level }));
}, 120_000);
