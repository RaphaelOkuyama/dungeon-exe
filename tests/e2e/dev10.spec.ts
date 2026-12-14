import { tool, inspectTab } from './hud';
import { expect, test, type Page } from './fixtures';
import { ALL, L, num, open, save3, setCode, state } from './helpers';

// Impl. 10: depurador, profiler, laboratório, replays e biblioteca, ponta a ponta, sem rede.
test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `docs/screenshots/10-${name}.png`, animations: 'disabled' });

/** Clica na margem de glifos na altura do número da linha. */
async function gutter(page: Page, line: number) {
  const n = page.locator('.monaco-editor .line-numbers', { hasText: new RegExp(`^${line}$`) }).first();
  const box = (await n.boundingBox())!;
  const margin = (await page.locator('.monaco-editor .glyph-margin').first().boundingBox())!;
  await page.mouse.click(margin.x + margin.width / 2, box.y + box.height / 2);
}

const FARM = L(
  'def ciclo(n):',
  '    total = n * 2',
  '    attack()',
  '    collect()',
  '    return total',
  'for i in range(3):',
  '    r = ciclo(i)',
  'print(r)',
);

test('depurador: breakpoint para antes da linha, mostra variáveis, passos e continuar', async ({ page }) => {
  await open(page, save3({ techs: ALL, n: 2, code: FARM }));
  await page.getByTestId('speed-1').click();
  await inspectTab(page, 'dev');
  await gutter(page, 3);
  await expect(page.getByTestId('bp-list')).toContainText('linha 3');
  await expect(page.locator('.bp-glyph')).toHaveCount(1);
  const coins0 = await num(page, 'coins');
  await page.getByTestId('run').click();
  await expect.poll(() => state(page)).toBe('PAUSED');
  await expect(page.getByTestId('dbg-reason')).toHaveText('Breakpoint na linha 3.');
  await expect(page.getByTestId('dbg-stack')).toContainText('ciclo');
  await expect(page.getByTestId('dev-panel')).toContainText('total');
  // relógio congelado na parada
  const t = await num(page, 'tick');
  await page.waitForTimeout(400);
  expect(await num(page, 'tick')).toBe(t);
  await page.getByTestId('watch-input').fill('total + 1');
  await page.getByTestId('watch-input').press('Enter');
  await expect(page.getByTestId('watch-list')).toContainText('total + 1 = 1');
  await page.getByTestId('dbg-over').click();
  await expect(page.getByTestId('dbg-reason')).toContainText('antes da linha 4');
  await page.getByTestId('dbg-out').click();
  await expect(page.getByTestId('dbg-reason')).toContainText('linha 6'); // de volta ao laço do nível superior
  await shot(page, 'depurador');
  // condição somente leitura com efeito colateral é recusada sem executar nada
  await page.locator('.bp-cond').first().fill('attack()');
  await page.locator('.bp-cond').first().blur();
  await page.getByTestId('dbg-continue').click();
  await expect(page.getByTestId('dbg-reason')).toContainText('Condição inválida');
  await gutter(page, 3); // remove
  await page.getByTestId('dbg-continue').click();
  await expect.poll(() => state(page), { timeout: 30_000 }).toBe('COMPLETED');
  expect(await num(page, 'coins')).toBeGreaterThanOrEqual(coins0);
  await inspectTab(page, 'goals');
  await expect(page.locator('[data-testid="vars-panel"], .side')).toContainText('Primeira parada');
});

test('profiler: linhas quentes no editor e tabela de funções', async ({ page }) => {
  await open(page, save3({ techs: ALL, n: 2, code: FARM }));
  await inspectTab(page, 'dev');
  await page.getByTestId('prof-toggle').check();
  await page.getByTestId('run').click();
  await expect.poll(() => state(page), { timeout: 30_000 }).toBe('COMPLETED');
  await expect(page.getByTestId('prof-view')).toContainText('ciclo');
  await expect(page.getByTestId('prof-view')).toContainText('attack');
  await expect(page.locator('.hot-line').first()).toBeVisible();
  await shot(page, 'profiler');
});

test('laboratório: testes, isolamento da campanha, replay fiel e busca', async ({ page }) => {
  const code = L(
    'def dano(a, d):',
    '    return a - d',
    'def test_dano():',
    '    assert_equal(dano(20, 5), 15)',
    'def test_minimo():',
    '    assert_true(dano(3, 5) >= 0)',
    'while True:',
    '    attack()',
    '    collect()',
  );
  await open(page, save3({ techs: ALL, n: 2, coins: 50, code }));
  await page.getByTestId('speed-1').click();
  const coins = await num(page, 'coins');
  const tick = await num(page, 'tick');
  await tool(page, 'open-lab');
  await expect(page.getByTestId('lab')).toBeVisible();
  await page.getByTestId('lab-run-tests').click();
  const table = page.getByTestId('lab-test-results');
  await expect(table).toContainText('test_dano');
  await expect(table.locator('tr', { hasText: 'test_dano' })).toContainText('passou');
  await expect(table.locator('tr', { hasText: 'test_minimo' })).toContainText('falhou');
  await expect(table.locator('tr', { hasText: 'test_minimo' })).toContainText('linha 6');
  await shot(page, 'laboratorio-testes');

  await page.getByTestId('lab-tab-replay').click();
  await page.getByTestId('lab-record').click();
  await expect(page.getByTestId('lab-verify')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('lab-verify').click();
  await expect(page.getByTestId('lab-replay-check')).toContainText(
    /Reprodução fiel: ([1-9]\d*) checkpoints/,
    { timeout: 60_000 },
  );
  await page.getByTestId('lab-seek').fill('40');
  await page.getByTestId('lab-seek-go').click();
  await expect(page.getByTestId('lab-replay-check')).toContainText('instrução 40');
  await expect(page.getByTestId('lab-summary')).toContainText('40 instruções');
  await shot(page, 'laboratorio-replay');

  await page.getByTestId('lab-tab-compare').click();
  await page.locator('textarea[aria-label="Versão B"]').fill('x = 1 / 0');
  await page.getByTestId('lab-run-compare').click();
  await expect(page.getByTestId('lab-compare-results')).toContainText('A', { timeout: 90_000 });
  await expect(page.getByTestId('lab-compare-results').locator('tr', { hasText: /^B/ })).toContainText('10'); // 10 erros
  await shot(page, 'laboratorio-comparacao');

  await page.getByTestId('lab-close').click();
  // a campanha não recebeu nada do laboratório (relógio parado em 1×: nada rodou)
  expect(await num(page, 'coins')).toBe(coins);
  expect(await num(page, 'tick')).toBeGreaterThanOrEqual(tick);
  await page.getByTestId('run').click();
  await expect.poll(() => state(page)).toBe('RUNNING');
  await page.getByTestId('stop').click();
});

test('laboratório: cancelar encerra o trabalho sem resultado parcial', async ({ page }) => {
  await open(page, save3({ techs: ALL, n: 2, code: 'while True:\n    pass' }));
  await tool(page, 'open-lab');
  await page.getByTestId('lab-tab-compare').click();
  await page.locator('.lab-world input[type="number"]').nth(2).fill('2000000');
  await page.locator('.lab-body select').selectOption('1000');
  await page.getByTestId('lab-run-compare').click();
  await page.getByTestId('lab-cancel').click();
  await expect(page.locator('.lab-error')).toContainText('Cancelado');
});

test('biblioteca: salvar revisões, ver diferenças e restaurar', async ({ page }) => {
  await open(page, save3({ techs: ALL, n: 2, code: 'attack()' }));
  await tool(page, 'open-library');
  await page.getByTestId('lib-name').fill('fazenda');
  await page.getByTestId('lib-save-new').click();
  await expect(page.getByRole('status')).toContainText('salva');
  await page.getByTestId('close-modal').click();
  await setCode(page, 'attack()\ncollect()');
  await tool(page, 'open-library');
  await page.getByRole('button', { name: 'fazenda' }).click();
  await page.getByTestId('lib-save-rev').click();
  await expect(page.getByTestId('lib-revisions').locator('tr')).toHaveCount(2);
  await page.getByTestId('lib-revisions').getByRole('button', { name: 'Diferenças' }).nth(1).click();
  await expect(page.getByTestId('lib-diff')).toContainText('+ collect()');
  await shot(page, 'biblioteca');
  await page.getByTestId('lib-restore').nth(1).click();
  await page.getByTestId('close-modal').click();
  await expect(page.locator('.monaco-editor .view-lines')).not.toContainText('collect');
});

for (const [w, h] of [
  [1366, 768],
  [1440, 860],
  [1920, 1080],
] as const)
  test(`telas da 10 em ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, save3({ techs: ALL, n: 2, code: FARM }));
    await inspectTab(page, 'dev');
    await gutter(page, 3);
    await page.getByTestId('run').click();
    await expect.poll(() => state(page)).toBe('PAUSED');
    await shot(page, `depurador-${w}x${h}`);
    await tool(page, 'open-lab');
    await expect(page.getByTestId('lab')).toBeVisible();
    await shot(page, `laboratorio-${w}x${h}`);
  });

test('depurador: editar o código invalida os breakpoints até executar de novo', async ({ page }) => {
  await open(page, save3({ techs: ALL, n: 2, code: FARM }));
  await page.getByTestId('speed-1').click();
  await inspectTab(page, 'dev');
  await gutter(page, 3);
  await page.getByTestId('run').click();
  await expect.poll(() => state(page)).toBe('PAUSED');
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('# preparação');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dbg-stale')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Ativar breakpoint da linha 4' })).toBeVisible();
  await page.getByTestId('stop').click();
});

test('campanha: chamar função de laboratório é erro claro; script com test_ roda', async ({ page }) => {
  await open(
    page,
    save3({ techs: ALL, n: 2, code: L('def test_a():', '    assert_true(True)', 'attack()') }),
  );
  await page.getByTestId('run').click();
  await expect.poll(() => state(page), { timeout: 30_000 }).toBe('COMPLETED');
  await setCode(page, 'lab_param("n")');
  await page.getByTestId('run').click();
  await expect.poll(() => state(page)).toBe('ERROR');
  await expect(page.locator('.console, [data-testid="console"]').first()).toContainText(
    'só existe no Laboratório',
  );
});

test('laboratório: integração com asserções e crescimento medido', async ({ page }) => {
  await open(
    page,
    save3({
      techs: ALL,
      n: 2,
      code: L(
        'n = lab_param("n")',
        's = 0',
        'if n != None:',
        '    for i in range(n):',
        '        for j in range(n):',
        '            s += 1',
      ),
    }),
  );
  await tool(page, 'open-lab');
  await page.getByTestId('lab-tab-growth').click();
  await page.getByTestId('lab-run-growth').click();
  await expect(page.getByTestId('lab-growth-results')).toContainText('160', { timeout: 60_000 });
  await expect(page.getByTestId('lab')).toContainText('quadrático');
  await page.getByTestId('lab-tab-integration').click();
  await page.getByTestId('lab-run-integration').click();
  await expect(page.getByTestId('lab-integration-result')).toContainText('passou', { timeout: 60_000 });
});

test('laboratório: replay inválido é recusado sem executar nada', async ({ page }) => {
  await open(page, save3({ techs: ALL, n: 2, code: 'attack()' }));
  await tool(page, 'open-lab');
  await page.getByTestId('lab-tab-replay').click();
  await page.locator('.lab-file input').setInputFiles({
    name: 'x.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      '{"format":1,"engine":"x","initial":{},"commands":[{"kind":"eval","tick":0,"pulses":0}],"checkpoints":[],"end":{"tick":0,"pulses":0}}',
    ),
  });
  await page.getByTestId('lab-verify').click();
  await expect(page.locator('.lab-error')).toContainText('inválido');
});
