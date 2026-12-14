import { tool, inspectTab } from './hud';
import { expect, test } from './fixtures';
import { ALL, open, runToEnd, saveCurrent, setCode } from './helpers';

test('cria o Assassino, aprende a coleta e salva o editor JavaScript', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-new').click();
  await page.getByRole('radio', { name: /Assassino/ }).check();
  await expect(page.getByTestId('campaign-language')).toHaveText('JavaScript · Assassino');
  await page.getByTestId('campaign-name').fill('Assassino da Cripta');
  await page.getByTestId('campaign-create').click();
  await expect(page.getByTestId('campaign-identity')).toHaveAttribute('data-language', 'javascript');
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'javascript');
  await runToEnd(page);
  await page.getByTestId('open-tree').click();
  await page.getByTestId('tree-search').fill('collect');
  await page.getByTestId('buy-collect').click();
  await page.getByTestId('close-modal').click();
  await setCode(page, 'attack();\ncollect();');
  await runToEnd(page);
  await tool(page, 'save');
  await expect(page.getByTestId('save')).toHaveText('Salvo');
  for (const [width, height] of [
    [1366, 768],
    [1440, 860],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.screenshot({
      path: `docs/screenshots/14.1-assassino-${width}x${height}.png`,
      animations: 'disabled',
    });
  }
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'javascript');
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('collect');
});

test('registra replay e avalia código JavaScript sem converter o script', async ({ page }) => {
  await open(page, {
    ...saveCurrent({ techs: ALL, coins: 150, code: 'attack();\ncollect();', id: 'tool-js' }),
    language: 'javascript',
  });
  await tool(page, 'open-lab');
  await page.getByTestId('lab-tab-replay').click();
  await page.getByTestId('lab-record').click();
  await page.getByTestId('lab-verify').click();
  await expect(page.getByText(/Reprodução fiel/i)).toBeVisible();
  await page.getByTestId('lab-close').click();
  await tool(page, 'open-academy');
  await page
    .getByRole('navigation', { name: 'Seções da Academia' })
    .getByRole('button', { name: 'Contratos', exact: true })
    .click();
  await page.getByTestId('contract-dobro').click();
  await page.getByTestId('academy-code-0').fill('function resolver(n) { return n*2; }');
  await page.getByTestId('academy-submit').click();
  await expect(page.getByTestId('academy-report')).toContainText('JavaScript');
  await expect(page.getByTestId('academy-hidden')).toContainText('3/3 aprovados');
});

const JS_FARM = [
  'function ciclo(n) {',
  '  const total = n * 2;',
  '  attack();',
  '  collect();',
  '  return total;',
  '}',
  'let r = 0;',
  'for (let i = 0; i < 3; i++) r = ciclo(i);',
  'function test_ciclo() { assert_true(2 * 2 === 4); }',
].join('\n');

async function gutter(page: import('@playwright/test').Page, line: number) {
  const n = page.locator('.monaco-editor .line-numbers', { hasText: new RegExp(`^${line}$`) }).first();
  const box = (await n.boundingBox())!;
  const margin = (await page.locator('.monaco-editor .glyph-margin').first().boundingBox())!;
  await page.mouse.click(margin.x + margin.width / 2, box.y + box.height / 2);
}

test('depura, observa, perfila e testa código JavaScript', async ({ page }) => {
  await open(page, {
    ...saveCurrent({ techs: ALL, n: 2, code: JS_FARM, id: 'dbg-js' }),
    language: 'javascript',
  });
  await page.getByTestId('speed-1').click();
  await inspectTab(page, 'dev');
  await gutter(page, 3);
  await page.getByTestId('prof-toggle').check();
  await page.getByTestId('run').click();
  await expect.poll(() => page.getByTestId('run-state').getAttribute('data-state')).toBe('PAUSED');
  await expect(page.getByTestId('dbg-reason')).toHaveText('Breakpoint na linha 3.');
  await expect(page.getByTestId('dbg-stack')).toContainText('ciclo');
  await expect(page.getByTestId('dev-panel')).toContainText('total');
  await page.getByTestId('watch-input').fill('total + 1');
  await page.getByTestId('watch-input').press('Enter');
  await expect(page.getByTestId('watch-list')).toContainText('total + 1 = 1');
  await page.getByTestId('watch-input').fill('r = 9');
  await page.getByTestId('watch-input').press('Enter');
  await expect(page.getByTestId('watch-list')).not.toContainText('r = 9 = 9');
  await page.getByTestId('dbg-over').click();
  await expect(page.getByTestId('dbg-reason')).toContainText('antes da linha 4');
  await gutter(page, 3);
  await page.getByTestId('dbg-continue').click();
  await expect
    .poll(() => page.getByTestId('run-state').getAttribute('data-state'), { timeout: 30_000 })
    .toBe('COMPLETED');
  await expect(page.getByTestId('prof-view')).toContainText('ciclo');
  await page.screenshot({ path: 'docs/screenshots/14.1-depurador-js.png', animations: 'disabled' });
  await tool(page, 'open-lab');
  await page.getByTestId('lab-run-tests').click();
  await expect(page.getByTestId('lab-test-results').locator('tr', { hasText: 'test_ciclo' })).toContainText(
    'passou',
  );
  await page.getByTestId('lab-close').click();
  await setCode(page, 'const limite = 2;\nlimite = 3;');
  await page.getByTestId('run').click();
  await expect(page.getByTestId('console')).toContainText(/const|constante/i);
});
