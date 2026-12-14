import { expect, test } from './fixtures';
import { open, save3 } from './helpers';

test('inspeção por clique é somente leitura e respeita os sensores desbloqueados', async ({ page }) => {
  const raw = save3({ n: 2, techs: ['attack', 'collect', 'while', 'movement', 'arena2'] });
  const c0 = raw.world.cells[0]!;
  Object.assign(c0, {
    alive: false,
    respawnAt: 9007199254740991,
    mode: 'summon',
    surface: 'circle',
    mon: {
      id: 1,
      type: 'EnergyElemental',
      state: 'READY',
      hp: 10,
      readyAt: 0,
      willFail: false,
      power: 13,
      fusion: null,
      syn: null,
    },
  });
  raw.world.nextId = 5;
  await open(page, raw);
  const box = (await page.getByTestId('arena').boundingBox())!;
  const k = Math.min(box.width / 640, box.height / 400);
  // célula (0,0): canto inferior esquerdo do tabuleiro 2×2 (centro lógico ≈ (235, 291))
  await page.mouse.click(box.x + box.width / 2 + (235 - 320) * k, box.y + box.height / 2 + (291 - 200) * k);
  await expect(page.getByTestId('inspector')).toBeVisible();
  const txt = await page.getByTestId('inspector').innerText();
  expect(txt).toContain('Elemental de Energia');
  expect(txt).not.toContain('Intensidade'); // sensor `measure` ainda não adquirido
  expect(txt).not.toContain('Estado');
  expect(txt).toContain('Somente leitura');
  expect(await page.getByTestId('inspector').getByRole('button').count()).toBe(0);
});
