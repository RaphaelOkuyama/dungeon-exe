import { describe, expect, it } from 'vitest';
import { TECHS } from '@dungeon/engine';
import { Session } from './session';
import { strategy07 } from '../balance/strategies07';

/** O salto de ticks ociosos (skipIdle) tem de ser indistinguível de chamar tick() um a um, para qualquer tamanho de lote. */
const mk = (seed: number, noSkip: boolean) => {
  const s = new Session(undefined, seed);
  const w = s.world;
  w.state.techs = TECHS.map((t) => t.id);
  w.state.introDone = true;
  Object.assign(w.state, {
    jelly: 500,
    bones: 100,
    crystals: 100,
    cores: 20,
    runes: 20,
    energy: 200,
    coins: 9000,
    essence: 200,
    level: 8,
  });
  w.expand(3);
  if (noSkip) w.skipIdle = () => 0;
  return s;
};
const L = (...l: string[]) => l.join('\n');
const PROGRAMS: Record<string, string> = {
  slimes: L('while True:', '    attack()', '    collect()', '    move(East)'),
  agua_e_bencao: L(
    'wait(900)',
    'use_holy_water()',
    'use_holy_water()',
    'clear_tile()',
    'prepare_circle()',
    'summon(Enemy.CrystalElemental)',
    'wait(1500)',
    'while can_attack():',
    '    attack()',
    'collect()',
    'wait(3000)',
  ),
  catalisador: L(
    'craft_catalyst(2)',
    'clear_tile()',
    'prepare_circle()',
    'summon(Enemy.CrystalElemental)',
    'use_catalyst()',
    'wait(2500)',
    'while can_attack():',
    '    attack()',
    'collect()',
  ),
  // 07: exploração real (armadilhas periódicas, portas, runas) e labirinto com Minotauro (aviso/impacto/recuperação)
  masmorra_cripta: strategy07('H', 'Crypt'),
  labirinto_minotauro: strategy07('N', 'Maze'),
  energia: L(
    'set_energy_mode(EnergyMode.Auto)',
    'for i in range(60):',
    '    attack()',
    '    collect()',
    '    move(East)',
    'wait(500)',
  ),
};
const run = (code: string, seed: number, noSkip: boolean, batch: number, total: number) => {
  const s = mk(seed, noSkip);
  s.runCode(code);
  for (let done = 0; done < total; done += batch) s.advance(batch);
  return JSON.stringify([s.world.state, s.stats, s.snapshot().events.length]);
};

describe('salto de ticks ociosos == tick a tick', () => {
  for (const [name, code] of Object.entries(PROGRAMS))
    for (const seed of [1, 2, 3])
      it(`${name} (seed ${seed}): lotes 1, 8, 100 e 5000 com e sem salto produzem o mesmo estado`, () => {
        const TOTAL = 10000;
        const ref = run(code, seed, true, 1, TOTAL);
        for (const batch of [1, 8, 100, 5000])
          expect(run(code, seed, false, batch, TOTAL), `lote ${batch}`).toBe(ref);
      });
  it('os programas de masmorra de fato exploram dentro da janela (a equivalência acima não é vazia)', () => {
    for (const [name, kind] of [
      ['masmorra_cripta', 'crypt'],
      ['labirinto_minotauro', 'maze'],
    ] as const) {
      const s = mk(1, false);
      s.runCode(PROGRAMS[name]!);
      s.advance(10000);
      const site = s.world.state.dun.sites[kind];
      expect(s.snapshot().diagnostics, name).toEqual([]);
      expect(site?.run.moves ?? 0, name).toBeGreaterThan(10);
    }
  });
  it('água: 1000 ticks de uma vez == dez de 100 == mil de 1, também com melhoria de fonte no meio', () => {
    const go = (batch: number) => {
      const s = mk(1, false);
      s.runCode('while True:\n    wait(1)');
      s.advance(333);
      s.world.state.eco.upgrades = { holy_fountain: 2 };
      for (let d = 0; d < 1000; d += batch) s.advance(batch);
      return [
        s.world.state.water,
        s.world.state.eco.waterProgress,
        s.world.state.eco.ledger.produced.water,
        s.world.state.tick,
      ];
    };
    const a = go(1000);
    expect(go(100)).toEqual(a);
    expect(go(1)).toEqual(a);
  });
});

describe('execução sem tela × com tela', () => {
  it('pedir snapshot() a cada lote (interface) não altera o estado autoritativo', () => {
    const run = (render: boolean) => {
      const s = mk(5, false);
      s.runCode(PROGRAMS['agua_e_bencao']!);
      for (let i = 0; i < 40; i++) {
        s.advance(250);
        if (render) s.snapshot();
      }
      return { w: s.world.state, stats: s.stats };
    };
    const a = run(false);
    const b = run(true);
    expect(b.w).toEqual(a.w);
    expect(b.stats).toEqual(a.stats);
  });
});
