import { test, expect } from './fixtures';
import { open, saveCurrent } from './helpers';

test('atalho do editor, console recolhível e navegação da árvore por teclado', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByTestId('menu-new').click();
  await page.getByTestId('campaign-name').press('Enter');
  const editor = page.getByTestId('editor');
  await expect(page.getByTestId('arena').locator('canvas')).toBeVisible();
  await expect(editor.locator('.view-lines')).toBeVisible();
  await page.screenshot({ path: info.outputPath('partida.png') });
  await editor.locator('.view-lines').click();
  await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'COMPLETED');
  const fold = page.getByRole('button', { name: 'Console', exact: true });
  await expect(page.getByTestId('console')).toBeHidden();
  await fold.click();
  const height = (await editor.boundingBox())!.height;
  await fold.click();
  await expect(page.getByTestId('console')).toBeHidden();
  expect((await editor.boundingBox())!.height).toBeGreaterThan(height);
  await fold.click();
  await expect(page.getByTestId('console')).toContainText('Slime derrotado');
  await page.screenshot({ path: info.outputPath('terminal.png') });
  const tree = page.getByTestId('open-tree');
  await tree.click();
  await expect(page.getByTestId('tech-attack')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('arvore.png') });
  const search = page.getByTestId('tree-search');
  await search.fill('arena');
  const match = page.locator('.node[aria-current="true"]');
  await expect(match).toBeInViewport();
  const first = await match.getAttribute('data-testid');
  await search.press('Enter');
  await expect(match).not.toHaveAttribute('data-testid', first!);
  await expect(match).toBeInViewport();
  await search.press('Shift+Enter');
  await expect(match).toHaveAttribute('data-testid', first!);
  await search.press('Escape');
  await expect(tree).toBeFocused();
});

test('a arena expandida e o editor cabem em janelas estreitas e largas', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(
    page,
    saveCurrent({
      n: 8,
      coins: 10000,
      res: { crystals: 1000, cores: 123, runes: 12, energy: 100 },
      code: 'while True:\n    if enemy_nearby():\n        attack()\n    move(East)\n',
    }),
  );
  await page.getByTestId('open-tools').click();
  await page.getByTestId('toggle-coords').check();
  await page.keyboard.press('Escape');
  const arena = page.getByTestId('arena');
  const widthBefore = (await arena.boundingBox())!.width;
  await page.getByRole('button', { name: 'Minimizar terminal' }).click();
  await expect(page.getByTestId('editor')).toBeHidden();
  await expect.poll(async () => (await arena.boundingBox())!.width).toBeGreaterThan(widthBefore);
  await page.screenshot({ path: info.outputPath('arena.png') });
  await page.getByTestId('toggle-terminal').click();
  await page.getByRole('button', { name: 'Minimizar missões' }).click();
  await expect(page.getByTestId('goal')).toBeHidden();
  await page.getByTestId('missions').click();
  await expect(page.getByTestId('goals-panel')).toBeVisible();
  await page.locator('.objective summary').first().click();
  await expect(page.locator('.objective .tip').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('missoes.png') });
  await page.getByRole('button', { name: 'Restaurar resumo' }).click();
  await expect(page.getByTestId('goal')).toBeVisible();
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [1024, 650],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId('arena').locator('canvas')).toBeInViewport();
    await expect(page.getByTestId('editor')).toBeVisible();
    await expect
      .poll(() => page.locator('.app').evaluate((el) => el.scrollWidth <= el.clientWidth))
      .toBe(true);
    if (width >= 1024) {
      await expect(page.getByRole('button', { name: 'Console', exact: true })).toBeInViewport();
      await expect(page.getByTestId('vitals')).toBeInViewport();
    }
    await expect
      .poll(() =>
        arena.evaluate((el) =>
          Math.abs(
            el.getBoundingClientRect().x +
              el.clientWidth / 2 -
              el.querySelector('canvas')!.getBoundingClientRect().x -
              el.querySelector('canvas')!.clientWidth / 2,
          ),
        ),
      )
      .toBeLessThan(3);
    await page.screenshot({ path: info.outputPath(`grade-${width}.png`) });
  }
});

test('a janela mantém o código ao mover, redimensionar e recolher', async ({ page }, info) => {
  await open(page, saveCurrent({ n: 4, code: 'attack()' }));
  const editor = page.getByTestId('editor');
  const hash = await editor.getAttribute('data-source-hash');
  const box = page.locator('#terminal');
  const before = (await box.boundingBox())!;
  const grip = page.getByRole('button', { name: 'Mover terminal' });
  const resize = page.getByRole('button', { name: 'Redimensionar terminal' });
  const drag = async (loc: typeof grip, x: number, y: number) => {
    const b = (await loc.boundingBox())!;
    await page.mouse.move(b.x + 10, b.y + 10);
    await page.mouse.down();
    await page.mouse.move(b.x + 10 + x, b.y + 10 + y, { steps: 8 });
    await page.mouse.up();
  };
  await drag(grip, 180, 55);
  expect((await box.boundingBox())!.x).toBeCloseTo(before.x + 180, 0);
  await drag(resize, 60, 30);
  expect((await box.boundingBox())!.width).toBeCloseTo(before.width + 60, 0);
  await page.getByTestId('toggle-terminal').click();
  await expect(editor).toBeHidden();
  const canvas = page.getByTestId('arena').locator('canvas');
  await canvas.hover();
  await page.mouse.wheel(0, -150);
  await expect(page.getByTestId('zoom-reset')).not.toHaveText('100%');
  await drag(canvas, 40, 50);
  await expect(page.locator('.inspector')).toBeHidden();
  await page.getByTestId('zoom-reset').click();
  await page.getByTestId('arena-focus').click();
  await expect(page.getByTestId('missions')).toBeHidden();
  await expect(page.getByTestId('coins')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('coins')).toBeVisible();
  await page.getByTestId('toggle-terminal').click();
  await expect(editor).toHaveAttribute('data-source-hash', hash!);
  await page.getByTestId('open-tools').click();
  await page.screenshot({ path: info.outputPath('ferramentas.png') });
  await page.getByRole('button', { name: 'Personagem', exact: true }).click();
  await expect(page.getByTestId('hero-panel')).toBeVisible();
  await page.getByRole('button', { name: 'Recolher painel de inspeção' }).click();
  await page.getByTestId('open-tools').click();
  await page.getByTestId('restore-terminal').click();
  expect((await box.boundingBox())!.x).toBeCloseTo(before.x, 0);
});

test('a árvore cresce para baixo, permite arrastar e leva aos requisitos', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, saveCurrent({ techs: ['attack', 'collect', 'while'], coins: 50 }));
  await page.getByTestId('open-tree').click();
  const map = page.getByTestId('tree-map');
  const root = page.getByTestId('tech-attack');
  const child = page.getByTestId('tech-collect');
  expect((await child.boundingBox())!.y).toBeGreaterThan((await root.boundingBox())!.y);
  const overview = page.getByTestId('tree-overview');
  await overview.click();
  await expect.poll(() => map.evaluate((el) => el.scrollTop)).toBeGreaterThan(300);
  await page.getByTitle('Voltar ao início').click();
  const initial = await map.evaluate((el) => el.scrollTop);
  const b = (await map.boundingBox())!;
  await page.mouse.move(b.x + 200, b.y + 350);
  await page.mouse.down();
  await page.mouse.move(b.x + 300, b.y + 100, { steps: 8 });
  await page.mouse.up();
  expect(await map.evaluate((el) => el.scrollTop)).toBeGreaterThan(initial);
  await page.getByTestId('tree-search').fill('arena2');
  await page
    .getByRole('button', { name: /Movimentação/ })
    .filter({ hasText: '↗' })
    .click();
  await expect(page.getByTestId('tech-movement')).toHaveAttribute('aria-current', 'true');
  await page.getByTestId('tree-next').click();
  await page.getByTestId('tree-zoom-out').click();
  await page.screenshot({ path: info.outputPath('ramos.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('tree-search').fill('arena2');
  await expect(page.getByTestId('tech-arena2')).toBeInViewport();
  await expect(page.getByTestId('lesson-link-arena2')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('arvore-mobile.png') });
});
