import { expect, it } from 'vitest';
import { closureOf, type WorldState } from '@dungeon/engine';
import { strategy07 } from '../balance/strategies07';
import { Session } from '../runtime/session';
import { JOURNEY_TECHS, portalWorld } from './fixtures';
import { runAbyss } from '../balance/abyss13run';
import journey09 from '../../../../docs/benchmarks/journey-09-world.json';

/**
 * Estratégia real: o explorador adaptativo da 07 (N) resolve cada andar pelo código; o próprio script decide descer ou
 * extrair. O texto do andar é repetido (um bloco por andar) porque o explorador usa variáveis globais.
 */
const floorCode = strategy07(process.env['ABYSS_STRAT'] ?? 'H', 'Crypt', { limit: 4000 }).replace(
  'enter_dungeon(Dungeon.Crypt)\n',
  '',
);
const indent = (code: string) =>
  code
    .split('\n')
    .map((l) => (l ? '    ' + l : l))
    .join('\n');
// O script decide: descansa no checkpoint, desce se a vida passar da metade e o andar foi resolvido; senão, extrai.
const program = (difficulty: string, floors: number) =>
  `def recuperar():
    descansos = 0
    while get_health() * 10 < get_max_health() * 9 and descansos < 30:
        rest()
        descansos = descansos + 1

recuperar()
enter_abyss("${difficulty}")
andar = 0
while andar < ${floors}:
    andar = andar + 1
    if andar > 1:
        recuperar()
        if not can_descend() or get_health() * 2 <= get_max_health():
            break
        descend()
${indent(floorCode)}
extract()
`;

const CASES: [number, string, number][] = process.env['ABYSS_SEEDS']
  ? process.env['ABYSS_SEEDS']
      .split(',')
      .flatMap((x) => [
        [Number(x), 'classic', 8] as [number, string, number],
        [Number(x), 'endurance', 6] as [number, string, number],
      ])
  : [[11, 'classic', 6]];
for (const [seed, difficulty, floors] of CASES)
  it(`Abismo ${difficulty} · seed ${seed}: o script desce ${floors} andares e extrai`, () => {
    const world = portalWorld(
      seed,
      JOURNEY_TECHS.flatMap((t) => closureOf(t)),
      // Herói e equipamento da campanha legítima da 09 (nível 39); vitórias e Portal marcados pela fixture.
      journey09 as unknown as WorldState,
    );
    const s = new Session(world.state);
    const coins = s.world.state.coins;
    s.runCode(program(difficulty, floors));
    const logs: string[] = [];
    for (let i = 0; i < 400 && s.snapshot().runState === 'RUNNING'; i++) {
      s.advance(20_000);
      logs.push(...s.snapshot().logs.map((l) => JSON.stringify(l).slice(0, 140)));
    }
    const snap = s.snapshot();
    const last = snap.world.endgame?.history[0];
    console.log(
      'ABYSS_RUN',
      JSON.stringify({
        seed,
        difficulty,
        result: last?.result,
        stage: last?.stage,
        cleared: last?.cleared,
        coins: last?.coins,
        mods: snap.world.endgame?.history.map((h) => h.modifiers),
        diag: snap.diagnostics[0]?.message,
        deaths: logs.filter((l) => l.includes('derrotado')).length,
      }),
    );
    // Modo de medição (ABYSS_SEEDS): só registra; derrotas são resultado de jogo, não falha do teste.
    if (process.env['ABYSS_SEEDS']) return;
    expect(snap.diagnostics).toEqual([]);
    expect(last?.result).toBe('extracted');
    expect(last!.cleared).toBeGreaterThanOrEqual(3);
    expect(snap.world.coins).toBeGreaterThan(coins);
  }, 300_000);

it('especialista em profundidade (E, conhecimentos v2) conclui os 8 andares clássicos da seed 1 e extrai', () => {
  const r = runAbyss('E', 1, 'classic', 8);
  expect(r.diag).toBeUndefined();
  expect(r.outcome).toBe('target');
  expect(r.cleared).toBe(8);
  expect(r.coins).toBeGreaterThan(0);
}, 300_000);
