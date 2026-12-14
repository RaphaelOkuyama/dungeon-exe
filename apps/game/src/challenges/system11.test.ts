import { describe, expect, it } from 'vitest';
import { ARTIFACTS, chalSession, copyCampaignState } from './testWorld';
import { CHAL_SAVE_VERSION, DEFAULT_SETTINGS, parseSave } from '../persistence/schema';
import { Session } from '../runtime/session';
import { GuildSession } from '../runtime/guildSession';
import { buildScenario } from '../lab/scenarios';
import * as S from './strategies11';

const START: Record<string, string> = {
  snake: 'craft_artifact(Artifact.SnakeCrown)\nenter_challenge(Challenge.Snake)\nmove(East)',
  sokoban: 'enter_challenge(Challenge.Sokoban)\nmove(East)',
  tetromino: 'enter_challenge(Challenge.Tetromino)\ndrop_piece()',
  runes: 'enter_challenge(Challenge.RuneField)\nreveal_tile(2, 2)',
  mirrors: 'enter_challenge(Challenge.Mirrors)\nrotate_mirror(get_mirrors()[0])',
  towers: 'enter_challenge(Challenge.Siege)\nbuild_tower(Tower.Physical, 3, 1)\nstart_siege()\nwait(300)',
  circuits: 'enter_challenge(Challenge.Circuits)\nplace_component(Component.Not)',
  sudoku: 'enter_challenge(Challenge.Sudoku)',
  chess: 'enter_challenge(Challenge.Chess)',
  life: 'enter_challenge(Challenge.Automaton)\nset_cell(1, 1, True)',
};

const save = (s: Session) =>
  parseSave({
    id: 'c11',
    name: 'Desafios',
    language: 'python',
    code: '',
    settings: DEFAULT_SETTINGS,
    updatedAt: 1,
    saveVersion: CHAL_SAVE_VERSION,
    world: JSON.parse(JSON.stringify(s.snapshot().world)),
  });

describe('desafios: persistência, ocultação, determinismo', () => {
  for (const [kind, code] of Object.entries(START))
    it(`${kind}: salvar e carregar preserva a tentativa`, () => {
      const s = chalSession(code, 20_000);
      expect(s.diagnostics, JSON.stringify(s.diagnostics)).toEqual([]);
      const before = s.world.chal.view(1);
      expect(before?.kind).toBe(kind);
      const r = save(s);
      expect(r.ok, r.ok ? '' : r.error).toBe(true);
      if (!r.ok) return;
      const t = new Session(r.save.world);
      expect(t.world.chal.view(1)).toEqual(before);
    });
  it('runas: posições nunca saem no snapshot nem no save, e são recalculadas iguais', () => {
    const s = chalSession(START.runes!, 20_000);
    const real = [...(s.world.state.chal!.active['1']!.g as { mines: number[] }).mines];
    expect(real.length).toBe(3);
    const snap = s.snapshot();
    expect((snap.world.chal!.active['1']!.g as { mines: number[] }).mines).toEqual([]);
    expect(JSON.stringify(snap.challenge)).not.toContain('"X"');
    const r = save(s);
    if (!r.ok) throw new Error(r.error);
    const t = new Session(r.save.world);
    expect(t.world.chal.view(1)).toEqual(snap.challenge);
    expect((t.world.state.chal!.active['1']!.g as { mines: number[] }).mines).toEqual([]);
    t.runCode('print(get_adjacent_count(2, 2))');
    t.advance(1_000);
    expect(t.diagnostics).toEqual([]);
    expect((t.world.state.chal!.active['1']!.g as { mines: number[] }).mines).toEqual(real);
  });
  it('mesmo código e semente: mesmo estado de desafio', () => {
    const a = chalSession(S.fill(S.TETRO_HEURISTIC, 'Apprentice'), 300_000);
    const b = chalSession(S.fill(S.TETRO_HEURISTIC, 'Apprentice'), 300_000);
    expect(JSON.stringify(a.world.state.chal)).toBe(JSON.stringify(b.world.state.chal));
  });
  it('import com estado de desafio adulterado é recusado', () => {
    const s = chalSession(START.sokoban!, 20_000);
    const w = JSON.parse(JSON.stringify(s.snapshot().world));
    w.chal.active['1'].g = { lixo: true };
    const r = parseSave({
      id: 'x',
      name: 'x',
      language: 'python',
      code: '',
      settings: DEFAULT_SETTINGS,
      updatedAt: 1,
      saveVersion: CHAL_SAVE_VERSION,
      world: w,
    });
    expect(r.ok).toBe(false);
  });
  it('laboratório não leva tentativas ativas', () => {
    const s = chalSession(START.sudoku!, 20_000);
    const c = copyCampaignState(s.world.state);
    expect(c.chal!.active).toEqual({});
  });
  it('recusa importar um mundo experimental mesmo dentro de um envelope de campanha', () => {
    const world = buildScenario('challenge-snake', { seed: 7, difficulty: 'expert', challengeLevel: 2 });
    expect(world.chal?.active['1']?.difficulty).toBe('expert');
    const r = parseSave({
      id: 'exp',
      name: 'Experimento',
      language: 'python',
      code: '',
      settings: DEFAULT_SETTINGS,
      updatedAt: 1,
      saveVersion: CHAL_SAVE_VERSION,
      world,
    });
    expect(r).toEqual({ ok: false, error: 'Um mundo experimental não pode ser importado como campanha.' });
  });
  it('resolve o prazo no tick exato mesmo depois de o script acabar', () => {
    const world = buildScenario('challenge-sudoku', { seed: 7, artifact: 'hourglass' });
    const results = [1, 701].map((batch) => {
      const guild = new GuildSession(world);
      guild.run(1, 'pass');
      while (guild.active) guild.advance(batch);
      return guild.world.state.chal!.history.at(-1);
    });
    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toMatchObject({ status: 'DEFEAT', start: 0, end: 4001, rewards: '' });
  });
  it('snapshot mostra o desafio do membro selecionado', () => {
    const s = new GuildSession(buildScenario('concurrency', { agents: 2 }));
    s.run(2, 'enter_challenge(Challenge.Sudoku)');
    s.advance(200);
    expect(s.snapshot().challenge).toBeUndefined();
    s.selected = 2;
    expect(s.snapshot().challenge).toMatchObject({ kind: 'sudoku' });
  });
  it('preserva um único contexto físico por aventureiro', () => {
    const session = chalSession('enter_challenge(Challenge.Sudoku)');
    const w = session.world;
    expect(w.dunSys.enter('crypt').ok).toBe(false);
    expect(w.encSys.enter('skirmish').ok).toBe(false);
    expect(w.enterTraining('Slime').ok).toBe(false);
    expect(w.chal.leave()).toBe(true);
    expect(w.enterTraining('Slime').ok).toBe(true);
  });
});

describe('desafios: recompensas e recordes', () => {
  it('primeira vitória paga uma vez; repetir paga só a recompensa repetível; abandono não paga', () => {
    const code = `${S.fill(S.SOKOBAN_BFS, 'Apprentice', 1)}\nleave_challenge()\n${S.fill(S.SOKOBAN_BFS, 'Apprentice', 1)}\nleave_challenge()\nenter_challenge(Challenge.Sokoban)\nleave_challenge()`;
    const s = chalSession(code, 2_000_000);
    expect(s.diagnostics, JSON.stringify(s.diagnostics)).toEqual([]);
    const c = s.world.state.chal!;
    expect(c.history.map((h) => h.status)).toEqual(['COMPLETED', 'COMPLETED', 'ABANDONED']);
    expect(c.history[0]!.rewards).toMatch(/primeira vitória/);
    expect(c.history[1]!.rewards).not.toMatch(/primeira vitória|fragmento/);
    expect(c.history[2]!.rewards).toBe('');
    expect(c.claims.filter((x) => x.startsWith('win|sokoban'))).toHaveLength(1);
    expect(c.fragments).toBe(10 + 3);
    expect(c.records['sokoban|apprentice|1|-']?.result).toBe('VICTORY');
  });
});

describe('artefatos', () => {
  const all = (st: { chal?: { artifacts: string[] } }) => {
    st.chal!.artifacts = ARTIFACTS.map((a) => a.id);
  };
  it('Espelho do Inverso: North vira South só dentro do desafio', () => {
    const s = chalSession(
      'equip_artifact(Artifact.InverseMirror)\nenter_challenge(Challenge.Snake)\nprint(get_direction_transform(North))\nmove(West)\nmove(North)\nprint(get_snake_head())',
      50_000,
      all,
    );
    expect(s.diagnostics, JSON.stringify(s.diagnostics)).toEqual([]);
    const head = (s.world.state.chal!.active['1']!.g as { body: number[][] }).body[0];
    expect(head).toEqual([1, 1]);
    const originalX = s.world.state.x;
    s.runCode('leave_challenge()\nmove(East)');
    s.advance(1_000);
    expect(s.world.state.x).toBe(originalX + 1);
  });
  it('Ampulheta: perder o prazo é derrota', () => {
    const s = chalSession(
      'equip_artifact(Artifact.Hourglass)\nenter_challenge(Challenge.Sudoku)\nd = get_challenge_deadline()\nwhile get_tick() <= d:\n    wait(1000)\nprint(get_challenge_state())',
      100_000,
      all,
    );
    expect(s.diagnostics, JSON.stringify(s.diagnostics)).toEqual([]);
    expect(s.world.state.chal!.active['1']!.status).toBe('DEFEAT');
    expect(s.world.state.chal!.active['1']!.why).toMatch(/Ampulheta/);
  });
  it('artefato incompatível impede a entrada com erro pedagógico', () => {
    const s = chalSession(
      'equip_artifact(Artifact.GravityRing)\nenter_challenge(Challenge.Chess)',
      10_000,
      all,
    );
    expect(s.runState).toBe('ERROR');
    expect(s.diagnostics[0]?.message).toMatch(/não é compatível/);
  });
  it('Anel da Gravidade recusa câmaras sem solução por deslizamento', () => {
    const s = chalSession(
      'equip_artifact(Artifact.GravityRing)\nenter_challenge(Challenge.Sokoban, Difficulty.Apprentice, 2)',
      10_000,
      all,
    );
    expect(s.runState).toBe('ERROR');
  });
  it('Coração do Autômato e Fragmento Fractal mudam a regra só na tentativa', () => {
    const a = chalSession(
      'equip_artifact(Artifact.AutomatonHeart)\nenter_challenge(Challenge.Automaton)\nprint(get_automaton_rule())',
      10_000,
      all,
    );
    expect(a.diagnostics).toEqual([]);
    expect(a.drainLogs().some((l) => l.text.includes('([3, 6], [2, 3])'))).toBe(true);
    const f = chalSession(
      'equip_artifact(Artifact.FractalFragment)\nenter_challenge(Challenge.Automaton)\nprint(get_fractal_order())',
      10_000,
      all,
    );
    expect(f.drainLogs().some((l) => l.text === '2')).toBe(true);
  });
  it('Selo do Silêncio: no máximo 5 mensagens, cada uma mais cara', () => {
    const s = chalSession('', 10, (st) => {
      all(st);
      st.chal!.equipped = 'silence_seal';
    });
    s.runCode('enter_challenge(Challenge.Sudoku)');
    s.advance(1_000);
    const costs = Array.from({ length: 5 }, () => s.world.chal.messageCost());
    expect(costs.every((c) => c > 0)).toBe(true);
    expect(() => s.world.chal.messageCost()).toThrow(/Selo do Silêncio/);
  });
  it('forjar cobra escamas e fragmentos; sem material é recusado', () => {
    const s = chalSession('ok1 = craft_artifact(Artifact.Hourglass)\nprint(ok1)', 10_000);
    expect(s.drainLogs().some((l) => l.text === 'False')).toBe(true);
    const t = chalSession(
      'ok1 = craft_artifact(Artifact.Hourglass)\nprint(ok1, get_scales())',
      10_000,
      (st) => {
        st.chal!.scales = 6;
      },
    );
    expect(t.drainLogs().some((l) => l.text === 'True 0')).toBe(true);
  });
});
