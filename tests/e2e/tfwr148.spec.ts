import { test, expect } from './fixtures';

test('vitrine de classes, tour guiado, abas multi-arquivo, quick-sim, heatmap e exportar/importar save', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 680 });
  await page.goto('/');
  await page.getByTestId('menu-new').click();

  // 1. Vitrine de classes em viewport 1280×680: 4×2 sem scroll vertical e Começar acessível
  const showcase = page.getByTestId('class-showcase');
  await expect(showcase).toBeVisible();
  const hasScroll = await page.evaluate(
    () => document.documentElement.scrollHeight > document.documentElement.clientHeight + 2,
  );
  expect(hasScroll).toBe(false);
  await page.getByLabel(/Cavaleiro Rúnico/).check();
  await expect(showcase).toContainText('Runas e brasas incandescentes');
  await page.getByTestId('campaign-name').fill('Teste TFWR');
  await page.getByTestId('campaign-create').click();
  await expect(page.getByTestId('run')).toBeVisible();

  // 2. Tour Guiado (6 passos) aparece em campanha nova e pode ser percorrido + reaberto
  const tour = page.getByTestId('onboarding-tour');
  await expect(tour).toBeVisible();
  await expect(tour).toContainText('1/6');
  for (let i = 0; i < 5; i++) await page.getByTestId('tour-next').click();
  await expect(tour).toContainText('6/6');
  await page.getByTestId('tour-next').click();
  await expect(tour).toBeHidden();

  // Reabre via menu de ferramentas + testa toggle do Heatmap
  await page.getByTestId('open-tools').click();
  await page.getByTestId('toggle-heatmap').check();
  await expect(page.getByTestId('toggle-heatmap')).toBeChecked();
  await page.getByTestId('reopen-tour').click();
  await expect(tour).toBeVisible();
  await page.getByTestId('tour-skip').click();
  await expect(tour).toBeHidden();

  // 3. Abas Multi-Arquivo no Terminal: criar, alternar e remover arquivo secundário
  await expect(page.getByTestId('file-tabs')).toBeVisible();
  await page.getByTestId('add-file-btn').click();
  await page.getByTestId('new-file-input').fill('modulo');
  await page.getByTestId('new-file-input').press('Enter');
  await expect(page.getByTestId('file-tab-modulo.rs')).toBeVisible();
  await page.getByTestId('file-tab-main.rs').click();
  await page.getByTestId('file-del-modulo.rs').click();
  await expect(page.getByTestId('file-tab-modulo.rs')).toBeHidden();

  // 4. Atalho rápido ⚡ Sim no Terminal (assíncrono)
  await page.getByTestId('quick-simulate').click();
  const banner = page.getByTestId('quick-sim-banner');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('ticks');

  // 5. Executa 2× para ativar Telemetria de Gargalos e Comparador de Execuções
  await page.getByTestId('run').click();
  await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'COMPLETED', { timeout: 10_000 });
  await page.getByTestId('run').click();
  await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'COMPLETED', { timeout: 10_000 });

  await page.getByTestId('open-tools').click();
  await page.getByTestId('save').click();
  await page.getByTestId('menu').click();

  // 6. Exportar & Importar Save .json na tela Carregar
  await page.getByTestId('menu-load').click();
  await expect(page.getByTestId('save-export')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('save-export').first().click(),
  ]);
  const path = await download.path();
  expect(path).toBeTruthy();
  await page.getByTestId('save-import-input').setInputFiles(path!);
  await expect(page.getByTestId('import-notice')).toContainText('importada com sucesso');
  await expect(page.getByTestId('save-entry')).toHaveCount(2);
});
