import { tool } from './hud';
import { expect, test, type Page } from './fixtures';

const num = async (page: Page, id: string) =>
  Number((await page.getByTestId(id).innerText()).replace(/\D/g, ''));
const state = (page: Page) => page.getByTestId('run-state').getAttribute('data-state');

/** Digita como um jogador: o Monaco indenta sozinho após ':', então só mandamos o texto sem recuo. */
async function setCode(page: Page, code: string) {
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  const lines = code.split('\n');
  for (const [i, line] of lines.entries()) {
    await page.keyboard.type(line.trimStart());
    await page.keyboard.press('Escape'); // fecha o autocomplete
    if (i < lines.length - 1) await page.keyboard.press('Enter');
  }
}
async function runToEnd(page: Page) {
  const t0 = await num(page, 'tick');
  await page.getByTestId('run').click();
  // o estado COMPLETED da rodada anterior pode ainda estar na tela: exige que o tempo simulado tenha avançado
  await expect
    .poll(
      () =>
        page.evaluate((before) => {
          // Lê o estado e o relógio no mesmo quadro. O Worker pode publicar entre duas leituras.
          const status = document.querySelector('[data-testid="run-state"]')?.getAttribute('data-state');
          const tick = document.querySelector('[data-testid="tick"]')?.textContent ?? '';
          return status === 'COMPLETED' && Number(tick.replace(/\D/g, '')) > before;
        }, t0),
      { timeout: 15_000 },
    )
    .toBe(true);
}

test('jornada completa: attack → collect → while → salvar → recarregar', async ({
  page,
  blockedRequests,
}) => {
  await page.goto('/');
  await page.getByTestId('menu-new').click();
  await page.getByTestId('campaign-name').fill('Teste E2E');
  await page.getByTestId('campaign-create').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('arena').locator('canvas')).toBeVisible();

  // 3. attack() derrota o slime e dá a moeda de introdução
  await runToEnd(page);
  await expect(page.getByTestId('coins')).toContainText('1');
  await expect(page.getByTestId('console')).toContainText('Slime derrotado');

  // collect() bloqueado antes da compra: erro pedagógico
  await setCode(page, 'collect()');
  await page.getByTestId('run').click();
  await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'ERROR');
  await expect(page.getByTestId('console')).toContainText('ainda não foi adquirida');

  // 5. compra collect()
  await page.getByTestId('open-tree').click();
  await page.getByTestId('buy-collect').click();
  await expect(page.getByTestId('tech-collect')).toHaveAttribute('data-status', 'acquired');
  await expect(page.getByTestId('coins')).toContainText('0');
  await page.getByTestId('close-modal').click();

  // 6-7. attack + collect até juntar 5 moedas
  await setCode(page, 'attack()\ncollect()');
  for (let i = 0; i < 5; i++) await runToEnd(page);
  expect(await num(page, 'coins')).toBeGreaterThanOrEqual(5);

  // while ainda é bloqueado? (comprado agora) -> 8. compra while
  await page.getByTestId('open-tree').click();
  await page.getByTestId('buy-while').click();
  await expect(page.getByTestId('tech-while')).toHaveAttribute('data-status', 'acquired');
  await page.getByTestId('close-modal').click();

  // 9-10. automação contínua
  await setCode(page, 'while True:\n    attack()\n    collect()');
  const coins0 = await num(page, 'coins');
  const jelly0 = await num(page, 'jelly');
  await page.getByTestId('run').click();
  await expect.poll(() => num(page, 'coins'), { timeout: 20_000 }).toBeGreaterThan(coins0 + 3);
  expect(await num(page, 'jelly')).toBeGreaterThan(jelly0 + 3);
  expect(await state(page)).toBe('RUNNING');

  // 11-12. pausar: nada mais muda
  await page.getByTestId('pause').click();
  await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'PAUSED');
  const frozen = await num(page, 'coins');
  const frozenTick = await num(page, 'tick');
  await page.waitForTimeout(800);
  expect(await num(page, 'coins')).toBe(frozen);
  expect(await num(page, 'tick')).toBe(frozenTick);

  // 13. continuar
  await page.getByTestId('run').click();
  await expect.poll(() => num(page, 'coins'), { timeout: 15_000 }).toBeGreaterThan(frozen);

  // 14. interromper
  await page.getByTestId('stop').click();
  await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'IDLE');
  const final = await num(page, 'coins');
  await page.waitForTimeout(500);
  expect(await num(page, 'coins')).toBe(final);

  // 15-17. salvar, recarregar, confirmar
  await tool(page, 'save');
  await expect(page.getByTestId('save')).toHaveText('Salvo');
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('coins')).toContainText(String(final));
  expect(await state(page)).toBe('IDLE');
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('while True');
  await page.getByTestId('open-tree').click();
  await expect(page.getByTestId('tech-while')).toHaveAttribute('data-status', 'acquired');

  expect(blockedRequests).toEqual([]);
});

test('passo a passo destaca a linha e erros pedagógicos aparecem', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-new').click();
  await page.getByTestId('campaign-create').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('step').click();
  await expect(page.locator('.exec-line')).toHaveCount(1);
  await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'PAUSED');
  await page.getByTestId('stop').click();

  await setCode(page, 'atack()');
  await page.getByTestId('run').click();
  await expect(page.getByTestId('console')).toContainText('Você quis dizer attack()?');
  await setCode(page, 'while True\n    attack()');
  await page.getByTestId('run').click();
  await expect(page.getByTestId('console')).toContainText("falta o caractere ':'");
});
