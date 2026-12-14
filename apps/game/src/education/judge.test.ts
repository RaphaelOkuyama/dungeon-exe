import { describe, expect, it } from 'vitest';
import { World } from '@dungeon/engine';
import { lessonFor } from '../lessons';
import { newCampaign } from '../persistence/db';
import { EDU_SAVE_VERSION, parseSave } from '../persistence/schema';
import { Session } from '../runtime/session';
import { writeFileSync } from 'node:fs';
import { CONTRACTS, FINAL_EXAMPLES, TRACKS, contractById } from './catalog';
import { evaluateContract, recordSubmission } from './judge';
import * as challenge from '../challenges/strategies11';
import { sustainabilityScripts, sustainabilityWorld } from './sustainability';

const options = { yieldControl: async () => undefined };
const contract = (id: string) => contractById(id)!;
const mini = new Map([
  ['snake', challenge.SNAKE_CYCLE],
  ['sokoban', challenge.fill(challenge.SOKOBAN_BFS, 'Apprentice', 2)],
  ['tetromino', challenge.fill(challenge.TETRO_HEURISTIC, 'Apprentice')],
  [
    'runes',
    challenge
      .fill(challenge.RUNES_LOGIC, 'Apprentice')
      .replace(
        'for x in range(n):\n            if get_cell_state',
        'for x in range(n):\n            if get_challenge_state() != ChallengeState.Active:\n                break\n            if get_cell_state',
      ),
  ],
  ['mirrors', challenge.fill(challenge.MIRRORS_BRUTE, 'Apprentice')],
  ['towers', challenge.fill(challenge.TOWERS_GREEDY, 'Apprentice')],
  ['sudoku', challenge.fill(challenge.SUDOKU_BACKTRACK, 'Apprentice')],
  ['chess', challenge.fill(challenge.CHESS_SEARCH, 'Apprentice')],
  ['life', challenge.fill(challenge.LIFE_SHAPES, 'Apprentice')],
]);
const scripts = (id: string) => {
  const c = contract(id);
  if (id === 'cadeia-renovavel') return sustainabilityScripts(sustainabilityWorld(7));
  const program = mini.get(id.slice('desafio-'.length));
  if (program) return [program.replace(/^enter_challenge[^\n]*\n/m, '').trim()];
  if (id === 'prova-engenharia') return FINAL_EXAMPLES;
  const other =
    (
      {
        'sinal-guilda': 'm = wait_message(400)\nshared_set("recebido", m[1])',
        'fila-guilda':
          'feitos = 0\nwhile feitos < lab_param("lotes"):\n    tarefa = claim_task("lote")\n    if tarefa != None:\n        if complete_task(tarefa[0]):\n            feitos += 1\n    else:\n        wait(10)',
      } as Record<string, string>
    )[id] ?? c.example;
  return c.agents > 1 ? [c.example, other] : [c.example];
};

describe('Academia e Torre da Computação', () => {
  it('publica trinta andares distintos, seis provas e dez trilhas com lições reais', () => {
    expect(CONTRACTS.flatMap((c) => c.floor ?? [])).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(new Set(CONTRACTS.map((c) => c.id)).size).toBe(50);
    expect(new Set(CONTRACTS.map((c) => c.modality)).size).toBe(8);
    expect(TRACKS).toHaveLength(10);
    for (const key of [...TRACKS, ...CONTRACTS].flatMap((item) => item.lessons))
      expect(lessonFor(key), key).toBeDefined();
  });

  it.each(CONTRACTS.map((c) => [c.id]))('aprova a referência do contrato %s', async (id) => {
    const c = contract(id!);
    const report = await evaluateContract(c, scripts(c.id), options);
    expect(report.verdict, JSON.stringify(report)).toBe('APPROVED');
    expect(report.medal).toBeTruthy();
    expect(report.hidden.passed).toBeGreaterThanOrEqual(2);
    expect(report.metrics.instructions).toBeGreaterThan(0);
  });

  it('aceita nomes arbitrários e refuta resposta fixada na entrada visível, sem revelar o caso oculto', async () => {
    const c = contract('dobro');
    const fixed = ['def qualquer(x):\n    print(x)\n    return 8'];
    const publicReport = await evaluateContract(c, fixed, { ...options, publicIndex: 0 });
    const complete = await evaluateContract(c, fixed, options);
    expect(publicReport).toMatchObject({ verdict: 'APPROVED', hidden: { total: 0 } });
    expect(publicReport.medal).toBeUndefined();
    expect(complete).toMatchObject({ verdict: 'PARTIALLY_APPROVED', hidden: { passed: 0, total: 3 } });
    expect(JSON.stringify(complete)).not.toMatch(/-13|36263|recebido|seed|trace|logs/);
    expect(complete.medal).toBeUndefined();
    expect(await evaluateContract(c, fixed, options)).toEqual(complete);
  });

  it('distingue orçamento, erro e cancelamento, inclusive em caminhos sem chamadas ao jogo', async () => {
    const c = contract('dobro');
    const loop = ['def f(x):\n    while True:\n        pass'];
    const expired = await evaluateContract(
      { ...c, limits: { ...c.limits, instructions: 21 } },
      loop,
      options,
    );
    expect(expired.publicCases[0]?.verdict).toBe('INSTRUCTION_LIMIT');
    const crash = await evaluateContract(c, ['def f(x):\n    return 4 // 0'], options);
    expect(crash.verdict).toBe('RUNTIME_ERROR');
    expect(crash.metrics.instructions).toBeGreaterThan(0);
    const cancel = await evaluateContract(c, loop, { ...options, cancelled: () => true });
    expect(cancel.verdict).toBe('CANCELLED');
  });

  it('não conta pass nem erros em testes de mutação como uma detecção', async () => {
    const c = contract('testes-custo');
    expect((await evaluateContract(c, ['def test_tarifa():\n    pass'], options)).verdict).toBe(
      'PARTIALLY_APPROVED',
    );
    expect((await evaluateContract(c, ['def test_tarifa():\n    x = 1 // 0'], options)).verdict).toBe(
      'RUNTIME_ERROR',
    );
  });

  it('cobra autoria cooperativa, bloqueia efeitos colaterais em funções e ignora prática no save', async () => {
    const pure = contract('dobro');
    const violation = await evaluateContract(
      pure,
      ['def f(x):\n    return 2 * x + get_gold() - get_gold()'],
      options,
    );
    expect(violation.verdict).toBe('REQUIREMENT_VIOLATION');
    const counter = contract('contador');
    const forged = await evaluateContract(
      counter,
      ['shared_set("lotes", lab_param("lotes") * 2)', 'pass'],
      options,
    );
    expect(forged.verdict).toBe('OBJECTIVE_NOT_REACHED');
    const campaign = World.create(7);
    campaign.state.techs.push('arcane_academy');
    const practice = await evaluateContract(pure, [pure.example], { ...options, publicIndex: 0 });
    expect(recordSubmission(campaign, pure, practice, [pure.example])).toBeUndefined();
    expect(campaign.state.education).toBeUndefined();
  });

  it('credita cada medalha uma vez, conserva fontes e restaura o checkpoint no save v13', async () => {
    const campaign = newCampaign('Torre', undefined, 7);
    const world = new World(campaign.world);
    world.state.techs.push('arcane_academy');
    const c = contract('dobro');
    const source = [c.example];
    const report = await evaluateContract(c, source, options);
    const locked = contract('soma-ate');
    expect(recordSubmission(world, locked, report, source)).toBeUndefined();
    const first = recordSubmission(world, c, { ...report, medal: 'bronze' }, source)!;
    const improved = recordSubmission(world, c, { ...report, medal: 'gold' }, source)!;
    const repeated = recordSubmission(world, c, { ...report, medal: 'gold' }, source)!;
    expect([first.reward, improved.reward, repeated.reward]).toEqual([c.reward, 2, 0]);
    expect(world.state.coins).toBe(4);
    expect(world.state.education?.tower).toBe(1);
    const restored = parseSave({
      ...campaign,
      world: JSON.parse(JSON.stringify(world.state)),
      saveVersion: EDU_SAVE_VERSION,
    });
    expect(restored.ok, JSON.stringify(restored)).toBe(true);
    if (restored.ok) expect(restored.save.world.education).toEqual(world.state.education);
  });

  it('conclui os seis setores em uma campanha nova, sem injetar conhecimentos ou moedas', async () => {
    const campaign = newCampaign('Aprendiz da Torre', undefined, 7);
    const main = new Session(campaign.world);
    const play = (script: string, ticks: number) => {
      main.runCode(script);
      main.advance(ticks);
      expect(main.diagnostics).toEqual([]);
      main.stop();
    };
    play('attack()', 500);
    expect(main.buy('collect').ok).toBe(true);
    play(Array<string>(12).fill('attack()\ncollect()').join('\n'), 3000);
    expect(main.buy('while').ok).toBe(true);
    play('while True:\n    attack()\n    collect()', 4000);
    expect(main.buy('arcane_academy').ok).toBe(true);
    const first = contract('dobro');
    const fixed = ['def resolver(n):\n    return 8'];
    const practice = await evaluateContract(first, fixed, { ...options, publicIndex: 0 });
    expect(practice.verdict).toBe('APPROVED');
    const wrong = await evaluateContract(first, fixed, options);
    const rejected = recordSubmission(main.world, first, wrong, fixed);
    expect(rejected).toMatchObject({ verdict: 'PARTIALLY_APPROVED', reward: 0 });
    for (const c of CONTRACTS.filter((item) => item.floor)) {
      const code = scripts(c.id);
      const evaluation = await evaluateContract(c, code, options);
      expect(evaluation.verdict, c.id).toBe('APPROVED');
      expect(recordSubmission(main.world, c, evaluation, code)?.reward).toBeGreaterThan(0);
    }
    const before = main.world.state.education;
    const save = parseSave({ ...campaign, world: main.snapshot().world, saveVersion: EDU_SAVE_VERSION });
    expect(save.ok).toBe(true);
    if (!save.ok) return;
    const returned = new Session(save.save.world);
    expect(returned.world.state.education?.tower).toBe(30);
    expect(returned.world.state.education).toEqual(before);
    returned.runCode('attack()');
    returned.advance(600);
    expect(returned.runState).toBe('COMPLETED');
    if (process.env['JOURNEY12_WORLD'])
      writeFileSync(process.env['JOURNEY12_WORLD'], JSON.stringify(save.save.world, null, 2) + '\n');
  });

  it.runIf(!!process.env['EDU_BENCH12'])(
    'valida estratégias estocásticas do juiz em sementes independentes',
    async () => {
      const seeds = [101, 419, 587, 1217, 2347, 3229, 4523, 5189, 6133, 7753];
      const rows = [];
      for (const id of ['desafio-snake', 'desafio-tetromino', 'desafio-runes', 'desafio-sudoku']) {
        const c = contract(id);
        for (const seed of seeds) {
          const start = performance.now();
          const report = await evaluateContract({ ...c, cases: [{ ...c.cases[0]!, seed }] }, scripts(id), {
            ...options,
            publicIndex: 0,
          });
          rows.push({
            id,
            seed,
            verdict: report.verdict,
            ...report.metrics,
            realMs: performance.now() - start,
          });
        }
      }
      writeFileSync(
        process.env['EDU_SEED_RESULT'] ?? 'docs/benchmarks/judge-seeds-12.json',
        JSON.stringify(rows, null, 2) + '\n',
      );
      expect(rows).toHaveLength(40);
    },
    60_000,
  );
});
