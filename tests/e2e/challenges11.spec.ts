import { tool, inspectTab } from './hud';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from './fixtures';
import { CHAL_SAVE_VERSION, GUILD_SAVE_VERSION } from '../../apps/game/src/persistence/schema';
import { GuildSession } from '../../apps/game/src/runtime/guildSession';
import { SNAKE_CYCLE } from '../../apps/game/src/challenges/strategies11';
import type { WorldState } from '../../packages/engine/src/index';
import { ALL, num, open, runToEnd, save3, saveCurrent, setCode } from './helpers';

test.beforeEach(async ({ page, context }) => {
  page.setDefaultTimeout(15_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `docs/screenshots/11-${name}.png`, animations: 'disabled' });
const hall = (page: Page) => tool(page, 'open-challenges');
const close = (page: Page) => page.getByTestId('close-modal').click();
const board = (page: Page) => page.getByTestId('challenge-board');

test('campanha legítima preserva artefatos, escamas e recordes, e equipa a Ampulheta', async ({ page }) => {
  const world: WorldState = JSON.parse(readFileSync('docs/benchmarks/journey-11-world.json', 'utf8'));
  await open(page, {
    ...saveCurrent({ id: 'legitima-11', code: 'pass' }),
    world,
    saveVersion: CHAL_SAVE_VERSION,
  });
  await hall(page);
  await expect(page.getByTestId('challenge-history')).toContainText('Vitória');
  await shot(page, 'salao');
  await page.getByTestId('challenge-choice-snake').click();
  await expect(page.getByTestId('challenge-wallet')).toContainText(`${world.chal!.scales} escamas`);
  await expect(page.getByTestId('challenge-history')).toContainText('16 pontos');
  await shot(page, 'recordes');
  await page.getByRole('button', { name: 'Artefatos', exact: true }).click();
  const card = page
    .locator('.chal-card')
    .filter({ has: page.getByRole('heading', { name: 'Ampulheta Arcana' }) });
  await card.getByRole('button', { name: 'Equipar para próxima tentativa' }).click();
  await expect(card.getByRole('button', { name: 'Retirar' })).toBeVisible();
  await shot(page, 'artefatos');
  await page.getByRole('button', { name: 'Desafios', exact: true }).last().click();
  await page.getByTestId('challenge-enter').click();
  await page.getByRole('button', { name: 'Ver tabuleiro' }).click();
  await expect(board(page)).toContainText('Ampulheta Arcana');
  await expect(board(page)).toContainText('ticks restantes');
  await shot(page, 'serpente-pequena');
});

test('campanha antiga vence a Câmara, forja a Coroa, salva a Serpente crescida e registra colisão', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page, save3({ code: 'pass', techs: ALL, coins: 1200, n: 8 }));
  await hall(page);
  await page.getByTestId('challenge-choice-snake').click();
  await expect(page.getByTestId('challenge-enter')).toBeDisabled();
  await page.getByTestId('challenge-choice-sokoban').click();
  await page.getByTestId('challenge-enter').click();
  await page.getByRole('button', { name: 'Ver tabuleiro' }).click();
  await setCode(page, 'move(East)\nmove(East)\nmove(East)');
  await runToEnd(page);
  await expect(board(page)).toHaveAttribute('data-state', 'VICTORY');
  await shot(page, 'sokoban');
  await hall(page);
  await page.getByRole('button', { name: 'Encerrar tentativa' }).click();
  await page.getByRole('button', { name: 'Artefatos', exact: true }).click();
  await page.getByTestId('craft-snake_crown').click();
  await expect(page.getByText('Adquirido', { exact: true }).first()).toBeVisible();
  await close(page);
  const growth = SNAKE_CYCLE.replace(
    'while get_challenge_state() == ChallengeState.Active:',
    'while get_snake_length() < 4:',
  );
  await setCode(page, `enter_challenge(Challenge.Snake, Difficulty.Expert, 1)\n${growth}`);
  await runToEnd(page);
  await expect(board(page)).toContainText('4 segmentos');
  await shot(page, 'serpente-avancada');
  await tool(page, 'menu');
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(board(page)).toContainText('4 segmentos');
  await setCode(page, 'while get_challenge_state() == ChallengeState.Active:\n    move(West)');
  await runToEnd(page);
  await expect(board(page)).toHaveAttribute('data-state', 'DEFEAT');
  await hall(page);
  await expect(page.getByTestId('challenge-history')).toContainText('Derrota');
  await expect(page.getByTestId('challenge-wallet')).toContainText('6 escamas');
});

const cases = [
  ['tetromino', 'Tetromino', 'drop_piece()'],
  ['runes', 'RuneField', 'reveal_tile(2, 2)'],
  ['mirrors', 'Mirrors', 'rotate_mirror(get_mirrors()[0])'],
  ['towers', 'Siege', 'build_tower(Tower.Physical, 3, 1)'],
  [
    'circuits',
    'Circuits',
    'p = place_component(Component.Not, 5, 2)\nconnect_components(get_inputs()[0], p)\nconnect_components(p, get_outputs()[0])\nsimulate_circuit()',
  ],
  ['sudoku', 'Sudoku', 'print(get_puzzle_size())'],
  ['chess', 'Chess', 'print(get_legal_moves())'],
  [
    'life',
    'Automaton',
    'set_cell(1, 1, True)\nset_cell(2, 1, True)\nset_cell(3, 1, True)\nadvance_generation()',
  ],
] as const;

for (const [kind, challenge, action] of cases)
  test(`tabuleiro ${kind} responde ao código`, async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await open(page, save3({ code: `enter_challenge(Challenge.${challenge})\n${action}`, techs: ALL, n: 8 }));
    await runToEnd(page);
    await expect(board(page)).toHaveAttribute('data-kind', kind);
    await expect(board(page).getByRole('img')).toBeVisible();
    expect(await board(page).locator('.chal-cell').count()).toBeGreaterThan(8);
    if (kind === 'runes') await expect(board(page).locator('.exploded')).toHaveCount(0);
    if (kind === 'circuits' || kind === 'mirrors')
      expect(await board(page).locator('.chal-link').count()).toBeGreaterThan(0);
    await shot(page, kind);
  });

test('laboratório compara estratégias e mostra trajetória registrada sem transferir a recompensa', async ({
  page,
}) => {
  const code =
    'trace_value("posição", get_snake_head())\n' +
    SNAKE_CYCLE.replace(
      'move(next_dir(p[0], p[1], s[0], s[1]))',
      'move(next_dir(p[0], p[1], s[0], s[1]))\n    trace_value("posição", get_snake_head())',
    );
  await open(page, save3({ code, techs: ALL, coins: 700, n: 8 }));
  const before = await num(page, 'coins');
  await tool(page, 'open-lab');
  await page.getByTestId('lab-scenario').selectOption('challenge-snake');
  await page.getByTestId('lab-tab-compare').click();
  await page
    .getByRole('textbox', { name: 'Versão B' })
    .fill('move(East)\nmove(East)\nmove(East)\nmove(East)');
  await page.getByTestId('lab-run-compare').click();
  await expect(page.getByRole('columnheader', { name: /Pontuação do desafio/ })).toBeVisible();
  await page.getByTestId('lab-tab-matrix').click();
  await page.getByTestId('lab-axis-agents').fill('1');
  await page.getByTestId('lab-run-matrix').click();
  await expect(page.getByTestId('lab-matrix-summary')).toContainText('3');
  await shot(page, 'matriz');
  await page.getByTestId('lab-tab-replay').click();
  await page.getByTestId('lab-record').click();
  await expect(board(page)).toHaveAttribute('data-state', 'VICTORY');
  await expect(board(page)).toContainText('posições registradas');
  await shot(page, 'laboratorio-visualizacao');
  await page.getByTestId('lab-seek').fill('0');
  await page.getByTestId('lab-seek-go').click();
  await expect(board(page)).toHaveAttribute('data-state', 'ACTIVE');
  await page.getByTestId('lab-branch').click();
  await expect(page.getByTestId('lab-branch-result')).toBeVisible();
  await expect(board(page)).toHaveAttribute('data-state', 'VICTORY');
  await shot(page, 'ramificacao');
  await page.getByRole('button', { name: 'Voltar à campanha' }).click();
  expect(await num(page, 'coins')).toBe(before);
  await hall(page);
  await expect(page.getByTestId('challenge-wallet')).toContainText('0 escamas · 0 fragmentos');
});

test('linha do tempo e grafo registram espera circular, árvore e grimório mostram a Serpente', async ({
  page,
}) => {
  const base = saveCurrent({
    techs: ALL,
    n: 8,
    coins: 1000,
    res: { jelly: 200 },
    code: 'acquire_lock("A", 5000)\nwait(100)\nacquire_lock("B", 7000)',
  });
  const session = new GuildSession(base.world, base.name);
  expect(session.recruit('Bia')).toBe(true);
  session.setCode(2, 'acquire_lock("B", 5000)\nwait(100)\nacquire_lock("A", 7000)');
  await open(page, {
    ...base,
    saveVersion: GUILD_SAVE_VERSION,
    settings: { ...base.settings, defaultSpeed: 1 },
    world: session.world.state,
  });
  await inspectTab(page, 'dev');
  await page.getByTestId('diag-toggle').check();
  await tool(page, 'open-guild');
  await page.getByTestId('guild-run').click();
  await expect(page.getByTestId('guild-deadlock')).toBeVisible();
  await page.getByTestId('guild-pause').click();
  await close(page);
  await expect(page.getByTestId('waitgraph')).toBeVisible();
  await page.getByTestId('waitgraph').scrollIntoViewIfNeeded();
  await shot(page, 'grafo-espera');
  const lock = page
    .getByTestId('tl-mark')
    .filter({ hasText: /^locks/ })
    .first();
  await lock.click({ timeout: 5000 });
  await expect(page.getByTestId('tl-picked')).toBeVisible();
  await shot(page, 'timeline');
  await page.getByTestId('open-tree').click();
  await page.getByTestId('tree-search').fill('serpent_crown');
  await page
    .getByTestId('tech-serpent_crown')
    .evaluate((node) => node.scrollIntoView({ block: 'center', inline: 'center' }));
  await expect(page.getByTestId('tech-serpent_crown')).toBeInViewport();
  await shot(page, 'arvore');
  await close(page);
  await tool(page, 'open-grimoire');
  await page.getByTestId('lesson-search').fill('serpent_crown');
  await page.getByTestId('lesson-serpent_crown').click();
  await shot(page, 'grimorio');
});
