import { tool } from './hud';
import { expect, test } from './fixtures';
import { ALL, open, runToEnd, saveCurrent, setCode } from './helpers';

const rustMain = (body: string) => `fn main() {\n${body}\n}`;

test('cria, executa e restaura a campanha do Cavaleiro Rúnico', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-new').click();
  await page.getByRole('radio', { name: /Cavaleiro Rúnico/ }).check();
  await expect(page.getByTestId('campaign-language')).toHaveText('Rust · Cavaleiro Rúnico');
  await page.getByTestId('campaign-name').fill('Cavaleiro das Runas');
  await page.getByTestId('campaign-create').click();
  await expect(page.getByTestId('campaign-identity')).toHaveAttribute('data-language', 'rust');
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'rust');
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('fn main()');
  await runToEnd(page);
  await page.getByTestId('open-tree').click();
  await page.getByTestId('tree-search').fill('collect');
  await page.getByTestId('buy-collect').click();
  await page.getByTestId('close-modal').click();
  await setCode(page, rustMain('    attack();\n    collect();'));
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
      path: `docs/screenshots/14.7-cavaleiro-runico-${width}x${height}.png`,
      animations: 'disabled',
    });
  }
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'rust');
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('collect');
  await setCode(page, rustMain('    attack(1, 2);'));
  await page.getByTestId('run').click();
  await expect(page.getByTestId('console')).toContainText(/attack|argumentos/i);
});

test('reproduz replay e julga um contrato Rust no navegador', async ({ page }) => {
  await open(page, {
    ...saveCurrent({
      techs: ALL,
      coins: 150,
      code: rustMain('    attack();\n    collect();'),
      id: 'tool-rust',
    }),
    language: 'rust',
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
  await expect(page.getByTestId('academy-code-0')).toHaveValue(/fn resolver\(entrada: i32\) -> i32/);
  await page.getByTestId('academy-code-0').fill('fn resolver(n: i32) -> i32 { n * 2 }\n\nfn main() {}');
  await page.getByTestId('academy-submit').click();
  await expect(page.getByTestId('academy-report')).toContainText('Rust');
  await expect(page.getByTestId('academy-hidden')).toContainText('3/3 aprovados');
});
