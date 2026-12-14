import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { plan, prepare } from '../balance/industry09';
import { chalSession } from './testWorld';
import * as S from './strategies11';

const snake = 'craft_artifact(Artifact.SnakeCrown)\nenter_challenge(Challenge.Snake)\n';
const active = 'while get_challenge_state() == ChallengeState.Active:\n';
const cases = [
  ['snake', 'Reta', snake + active + '    move(East)', 500_000],
  ['snake', 'Busca direta', snake + S.SNAKE_DIRECT, 500_000],
  ['snake', 'BFS', snake + S.SNAKE_BFS, 500_000],
  ['snake', 'Planejamento da cauda', snake + S.SNAKE_TAIL_PLAN, 500_000],
  ['snake', 'Ciclo hamiltoniano', snake + S.SNAKE_CYCLE, 500_000],
  ['snake', 'Híbrida', snake + S.SNAKE_HYBRID, 500_000],
  [
    'sokoban',
    'Reta',
    'enter_challenge(Challenge.Sokoban, Difficulty.Apprentice, 2)\nfor i in range(4):\n    move(East)',
    500_000,
  ],
  ['sokoban', 'BFS por empurrões', S.fill(S.SOKOBAN_BFS, 'Apprentice', 2), 3_000_000],
  [
    'tetromino',
    'Coluna inicial',
    'enter_challenge(Challenge.Tetromino)\n' + active + '    drop_piece()',
    1_000_000,
  ],
  ['tetromino', 'Heurística de alturas', S.fill(S.TETRO_HEURISTIC, 'Apprentice'), 10_000_000],
  ['runes', 'Só a abertura segura', 'enter_challenge(Challenge.RuneField)\nreveal_tile(2, 2)', 500_000],
  ['runes', 'Regras locais', S.fill(S.RUNES_LOGIC, 'Apprentice'), 500_000],
  [
    'towers',
    'Fortaleza sem defesa',
    'enter_challenge(Challenge.Siege)\nstart_siege()\n' + active + '    wait(60)',
    500_000,
  ],
  ['towers', 'Cobertura gulosa', S.fill(S.TOWERS_GREEDY, 'Apprentice'), 500_000],
  [
    'circuits',
    'Fio direto',
    'enter_challenge(Challenge.Circuits)\nconnect_components(get_inputs()[0], get_outputs()[0])\nsubmit_circuit()',
    500_000,
  ],
  ['circuits', 'Porta inversora', S.CIRCUIT_NOT, 500_000],
  ['sudoku', 'Só as pistas', 'enter_challenge(Challenge.Sudoku)\nget_puzzle_size()', 500_000],
  ['sudoku', 'Backtracking', S.fill(S.SUDOKU_BACKTRACK, 'Apprentice'), 500_000],
  [
    'chess',
    'Primeiro lance legal',
    'enter_challenge(Challenge.Chess)\nm = get_legal_moves()[0]\nplay_chess_move(m[0], m[1])',
    500_000,
  ],
  ['chess', 'Busca por tentativas', S.fill(S.CHESS_SEARCH, 'Apprentice'), 3_000_000],
  [
    'life',
    'Célula isolada',
    'enter_challenge(Challenge.Automaton)\nset_cell(2, 2, True)\n' + active + '    advance_generation()',
    500_000,
  ],
  ['life', 'Padrão estável', S.fill(S.LIFE_SHAPES, 'Apprentice'), 500_000],
  ['mirrors', 'Configuração inicial', 'enter_challenge(Challenge.Mirrors)\nget_mirrors()', 500_000],
  ['mirrors', 'Busca de giros', S.fill(S.MIRRORS_BRUTE, 'Apprentice'), 500_000],
] as const;

it.runIf(!!process.env['BENCH11'])(
  'mede programas dos dez desafios em duas sementes',
  () => {
    const rows = [7, 29].flatMap((seed) =>
      cases.map(([kind, strategy, code, limit]) => {
        const heap = process.memoryUsage().heapUsed;
        const start = performance.now();
        const session = chalSession(code, limit, undefined, seed);
        const ms = performance.now() - start;
        expect(session.diagnostics, `${kind} ${strategy} ${seed}`).toEqual([]);
        const state = session.world.state;
        const view = session.world.chal.view(1)!;
        const attempt = state.chal!.active['1']!;
        const beforeSnapshot = performance.now();
        const snapshot = structuredClone(session.snapshot());
        return {
          kind,
          strategy,
          seed,
          result: view.status,
          ticks: state.tick,
          instructions: session.stepCount,
          actions: view.actions,
          score: view.score,
          invalid: attempt.invalid,
          netCoins: state.coins - 5000,
          scales: state.chal!.scales,
          fragments: state.chal!.fragments - 10,
          ms,
          snapshotMs: performance.now() - beforeSnapshot,
          saveBytes: new TextEncoder().encode(JSON.stringify(snapshot.world)).byteLength,
          heapDelta: process.memoryUsage().heapUsed - heap,
        };
      }),
    );
    expect(rows.filter((row) => row.result === 'VICTORY').length).toBeGreaterThanOrEqual(20);
    writeFileSync('docs/benchmarks/strategies-11.json', JSON.stringify(rows, null, 2));
  },
  120_000,
);

it.runIf(!!process.env['BENCH11'])(
  'mede guilda e base com 32 agentes e desafios simultâneos',
  () => {
    const measure = (facilities: number, challenges: boolean) => {
      const guild = prepare(32, facilities, 29);
      const w = guild.world.state;
      const start = w.tick;
      const heapBefore = process.memoryUsage().heapUsed;
      let maxSnapshot = 0;
      let events = 0;
      const begin = performance.now();
      const code = 'enter_challenge(Challenge.Sudoku)\nwhile True:\n    get_challenge_state()\n    wait(75)';
      for (let id = 1; id <= 32; id++) guild.run(id, challenges && id > 24 ? code : plan(guild, id, 'H'));
      for (let i = 0; i < 20; i++) {
        guild.advance(500);
        const t = performance.now();
        const snapshot = structuredClone(guild.snapshot());
        events += snapshot.events.length;
        maxSnapshot = Math.max(maxSnapshot, performance.now() - t);
      }
      const elapsed = performance.now() - begin;
      expect(w.tick - start).toBe(10_000);
      expect(guild.members.flatMap(({ session }) => session.diagnostics)).toEqual([]);
      expect(Object.keys(w.chal?.active ?? {})).toHaveLength(challenges ? 8 : 0);
      const instructions = guild.members.reduce((sum, { session }) => sum + session.stepCount, 0);
      return {
        elapsed,
        maxSnapshot,
        events,
        instructions,
        ticksPerSecond: 10_000_000 / elapsed,
        saveBytes: new TextEncoder().encode(JSON.stringify(w)).byteLength,
        heapDeltaBytes: process.memoryUsage().heapUsed - heapBefore,
      };
    };
    const rows = [0, 15].flatMap((facilities) =>
      [false, true].map((challenges) => {
        measure(facilities, challenges);
        const samples = Array.from({ length: 3 }, () => measure(facilities, challenges)).sort(
          (a, b) => a.elapsed - b.elapsed,
        );
        return {
          facilities,
          challenges,
          median: samples[1],
          minMs: samples[0]!.elapsed,
          maxMs: samples[2]!.elapsed,
        };
      }),
    );
    writeFileSync('docs/benchmarks/scale-11.json', JSON.stringify(rows, null, 2));
  },
  120_000,
);
