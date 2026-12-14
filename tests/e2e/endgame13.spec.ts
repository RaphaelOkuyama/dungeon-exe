import { tool } from './hud';
import { expect, test, type Page } from './fixtures';
import { CAMPAIGN_BOSSES, generateValid } from '../../packages/engine/src/index';
import { ALL, open, saveCurrent } from './helpers';

/** Campanha semeada com as três vitórias e uma expedição concluída; o Portal é aberto pela interface. */
function portalSave() {
  const save = saveCurrent({ id: 'endgame13', techs: ALL, level: 20, n: 4, coins: 500 });
  const crypt = generateValid('crypt', 'crypt', 5).site!;
  crypt.completed = 1;
  save.world.dun.sites['crypt'] = crypt;
  for (const id of CAMPAIGN_BOSSES)
    save.world.encMeta.done[id] = {
      state: 'VICTORY',
      wins: 1,
      defeats: 0,
      claimed: true,
      best: null,
      last: null,
    };
  return save;
}

const tab = (page: Page, name: string) =>
  page.getByTestId('endgame-panel').getByRole('button', { name, exact: true }).click();

const SIZES = [
  [1366, 768],
  [1440, 860],
  [1920, 1080],
] as const;

test('abre o Portal, entra no Abismo e mostra andar e modificadores', async ({ page }) => {
  await open(page, portalSave());
  await tool(page, 'open-endgame');
  await page.getByTestId('endgame-conclude').click();
  await expect(page.getByText('Passagem aberta')).toBeVisible();
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await page.screenshot({ path: `docs/screenshots/13-portal-${w}x${h}.png`, animations: 'disabled' });
  }
  await tab(page, 'Abismo');
  await page.getByTestId('endgame-enter-abyss').click();
  await expect(page.getByTestId('abyss-stage')).toBeVisible();
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await page.screenshot({ path: `docs/screenshots/13-abismo-${w}x${h}.png`, animations: 'disabled' });
  }
});

test('Legado lista as seis regras do New Game+ com efeito e impacto', async ({ page }) => {
  await open(page, portalSave());
  await tool(page, 'open-endgame');
  await page.getByTestId('endgame-conclude').click();
  await tab(page, 'Legado');
  await expect(page.locator('.endgame-check')).toHaveCount(6);
  await expect(page.getByText('Guilda enxuta')).toBeVisible();
  await expect(page.getByTestId('new-game-plus')).toBeEnabled();
});

test('o editor espacial do Sandbox grava o mapa no JSON e valida', async ({ page }) => {
  await open(page, portalSave());
  await tool(page, 'open-endgame');
  await tab(page, 'Sandbox');
  await page.getByText('Editor espacial').click();
  await page.getByTestId('sandbox-map-new').click();
  await expect(page.getByTestId('sandbox-grid').locator('button')).toHaveCount(49);
  await page.getByRole('radio', { name: /parede/ }).click();
  await page.getByRole('button', { name: '1,0: pedra' }).click();
  await expect(page.getByTestId('sandbox-definition')).toHaveValue(/"S#\.\.\.\.\."/);
  await page.getByRole('button', { name: 'Validar cenário' }).click();
  await expect(page.getByText('Definição estruturalmente válida.')).toBeVisible();
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await page.screenshot({ path: `docs/screenshots/13-sandbox-${w}x${h}.png`, animations: 'disabled' });
  }
});

test('capturas da validação final: Arena Mestre, Legado e Console Gênesis', async ({ page }) => {
  await open(page, portalSave());
  await tool(page, 'open-endgame');
  await page.getByTestId('endgame-conclude').click();
  const shots = async (name: string) => {
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await page.screenshot({ path: `docs/screenshots/13-${name}-${w}x${h}.png`, animations: 'disabled' });
    }
  };
  await tab(page, 'Combate');
  await page.getByTestId('endgame-difficulty').selectOption('master');
  await page.getByTestId('endgame-enter-arena').click();
  await expect(page.getByRole('button', { name: 'Abandonar' })).toBeVisible();
  await shots('arena-mestre');
  await page.getByRole('button', { name: 'Abandonar' }).click();
  await tab(page, 'Legado');
  await expect(page.locator('.endgame-check')).toHaveCount(6);
  await shots('legado');
  await tab(page, 'Gênesis');
  await expect(page.getByTestId('genesis-manifest')).toBeVisible();
  await shots('genesis');
});
