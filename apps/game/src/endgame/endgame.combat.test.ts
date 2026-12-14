import { describe, expect, it } from 'vitest';
import { ABYSS_ELITES, ENCOUNTERS, abyssFloor, type World } from '@dungeon/engine';
import { H_BODY, LIB } from '../balance/strategies06';
import { Session } from '../runtime/session';
import { combatWorld } from './fixtures';
import { runCombat, runParty } from '../balance/arena13run';

const indent = (code: string) =>
  code
    .split('\n')
    .map((l) => (l ? '    ' + l : l))
    .join('\n');

/** O script abre a tentativa pela API e luta cada etapa com a estratégia H da 06; decide continuar ou parar. */
const program = (open: string) => `${LIB}
${open}
while True:
${indent(H_BODY)}
    if get_endgame_stage() == None or not continue_endgame():
        break
`;

const arena = combatWorld;

function play(world: World, code: string, ticks = 200_000) {
  const s = new Session(world.state);
  s.runCode(code);
  const seen = new Set<string>();
  for (let t = 0; t < ticks && s.runState === 'RUNNING'; t += 50) {
    s.advance(50);
    if (s.world.state.enc?.active) seen.add(s.world.state.enc.id);
  }
  const w = s.world.state;
  return { s, w, seen, last: w.endgame?.history[0], diag: s.snapshot().diagnostics[0]?.message };
}

describe('lutas exclusivas do endgame pela API Python (substitui a cobertura comum)', () => {
  const endgameOnly = ENCOUNTERS.filter((e) => e.endgameOnly).map((e) => e.id);
  it('todo encontro exclusivo é arena ou elite do Abismo', () => {
    expect(endgameOnly.filter((id) => !id.startsWith('arcane_') && !id.startsWith('abyss_'))).toEqual([]);
    expect(endgameOnly.filter((id) => id.startsWith('abyss_')).sort()).toEqual([...ABYSS_ELITES].sort());
  });

  it('a Arena mestre percorre arcane_pair, arcane_crossfire e arcane_wave; a clássica, arcane_duel', () => {
    const seen = new Set<string>();
    for (const d of ['classic', 'master']) {
      const r = play(arena(7, 10), program(`enter_arcane_arena("${d}")`));
      expect(r.diag).toBeUndefined();
      console.log('ARENA', d, JSON.stringify(r.last), [...r.seen]);
      r.seen.forEach((id) => seen.add(id));
      expect(['victory', 'defeat']).toContain(r.last?.result);
    }
    expect([...seen].filter((id) => id.startsWith('arcane_')).sort()).toEqual(
      endgameOnly.filter((id) => id.startsWith('arcane_')).sort(),
    );
  });

  for (const elite of ABYSS_ELITES)
    it(`elite ${elite}: abre no andar de elite e termina (vitória ou derrota)`, () => {
      const world = arena(11, 10);
      let stage = 5;
      let seed = 1;
      while (abyssFloor({ seed, stage, difficulty: 'master' }).elite !== elite) {
        stage += 5;
        if (stage > 200) [seed, stage] = [seed + 1, 5];
      }
      world.state.endgame!.next = seed;
      const ok = world.endgame.startAbyss('master');
      if (world.endgame.attempt?.seed !== seed) world.endgame.attempt!.seed = seed;
      expect(ok).toBe(true);
      world.dunSys.leave('complete');
      world.endgame.attempt!.stage = stage - 1;
      expect(world.endgame.descend()).toBe(true);
      expect(world.state.enc?.id).toBe(elite);
      const r = play(world, `${LIB}\n${H_BODY}`, 60_000);
      expect(r.diag).toBeUndefined();
      expect(r.w.enc?.active ?? false).toBe(false);
      expect(r.w.endgame?.active?.status ?? r.last?.result).toMatch(/checkpoint|defeat/);
    });
});

const SEEDS = (process.env['ENDGAME_SEEDS'] ?? '').split(',').filter(Boolean).map(Number);
describe.skipIf(!SEEDS.length)('balanceamento: Arena e Boss Rush em seeds', () => {
  for (const seed of SEEDS)
    for (const [mode, d] of [
      ['arcane_arena', 'classic'],
      ['arcane_arena', 'endurance'],
      ['arcane_arena', 'master'],
      ['boss_rush', 'classic'],
      ['boss_rush', 'endurance'],
      ['boss_rush', 'master'],
    ] as const)
      it(`${mode} ${d} · seed ${seed}`, () => {
        const r = play(
          arena(seed, mode === 'boss_rush' ? 14 : 10),
          program(`enter_${mode}("${d}")`),
          400_000,
        );
        console.log(
          'ENDGAME_RUN',
          JSON.stringify({
            seed,
            mode,
            d,
            result: r.last?.result,
            cleared: r.last?.cleared,
            damage: r.last?.damage,
            supplies: r.last?.supplies,
            ticks: r.last ? r.last.ended - r.last.started : null,
            diag: r.diag,
          }),
        );
      }, 300_000);
});

describe('estratégias especializadas da 13 (referência)', () => {
  it('mágica adaptativa (MA) vence o Boss Rush de resistência sozinha, sem descanso entre chefes', () => {
    const r = runCombat('MA', 'boss_rush', 'endurance', 1);
    expect(r.diag).toBeUndefined();
    expect(r.result).toBe('victory');
    expect(r.stages.map((s) => s.result)).toEqual(['VICTORY', 'VICTORY', 'VICTORY']);
    expect(r.supplies).toBeLessThanOrEqual(5);
  });
  it('equipe de 4 vence a Arena Mestre; etapa encerrada por aliado fecha no Portal do líder', () => {
    const r = runParty('MA', 'arcane_arena', 'master', 1, 4);
    expect(r.diag).toBeUndefined();
    expect(r.result).toBe('victory');
    expect(r.cleared).toBe(3);
    expect(r.participants.length).toBe(4);
  });
});
