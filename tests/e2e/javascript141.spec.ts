import { tool } from './hud';
import { expect, test, type Page } from './fixtures';
import { CAMPAIGN_BOSSES, generateValid } from '../../packages/engine/src/index';
import { jsEndgameProgram } from '../../apps/game/src/balance/javascriptBosses';
import { ALL, open, runToEnd, saveCurrent, setCode } from './helpers';

/**
 * Conclusão da 14.1 na interface. Origem das capturas: save preparado (fixture), nunca progressão integral; a jornada
 * legítima do Assassino é `session.journeyJavaScript.test.ts`.
 */
const SIZES = [
  [1366, 768],
  [1440, 860],
  [1920, 1080],
] as const;
const shots = async (page: Page, name: string) => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.screenshot({
      path: `docs/screenshots/14.1-fixture-${name}-${width}x${height}.png`,
      animations: 'disabled',
    });
  }
};

function portalSave() {
  const save = saveCurrent({ id: 'endgame-js', techs: ALL, level: 20, n: 4, coins: 500 });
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
  return { ...save, language: 'javascript' };
}

test('grimório JavaScript cobre conhecimentos avançados sem páginas Python', async ({ page }) => {
  await open(page, { ...saveCurrent({ techs: ALL, id: 'grimorio-js' }), language: 'javascript' });
  await tool(page, 'open-grimoire');
  for (const [query, id, text] of [
    ['abyss_portal', 'abyss_portal', 'enter_abyss()'],
    ['dynamic_events', 'dynamic_events', 'new Map()'],
    ['guild_messages', 'guild_messages', 'send_message(1, "pronto");'],
  ] as const) {
    await page.getByTestId('lesson-search').fill(query);
    await page.getByTestId(`lesson-${id}`).click();
    const example = page.getByTestId('lesson-example');
    await expect(example).toContainText(text);
    await expect(example).not.toContainText('None');
    await expect(page.getByTestId('lesson-page')).not.toContainText(/\bdef |\belif\b|\bTrue\b/);
  }
  await page.getByTestId('lesson-search').fill('abyss_portal');
  await page.getByTestId('lesson-abyss_portal').click();
  await page.getByTestId('run-demo').click();
  await expect(page.getByTestId('demo-result')).toBeVisible();
  await shots(page, 'grimorio-js');
});

test('Portal, Abismo, Arena e New Game+ conduzidos por código JavaScript', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, portalSave());
  await tool(page, 'open-endgame');
  await page.getByTestId('endgame-conclude').click();
  await expect(page.getByText('Passagem aberta')).toBeVisible();
  await page.getByTestId('close-modal').click();
  await setCode(page, 'enter_abyss("classic");\nprint(get_abyss_depth());\nextract();');
  await runToEnd(page);
  await shots(page, 'abismo-js');
  await setCode(page, jsEndgameProgram('enter_arcane_arena("classic")'));
  await runToEnd(page, 180_000);
  await shots(page, 'arena-js');
  await tool(page, 'open-endgame');
  await page.getByTestId('endgame-panel').getByRole('button', { name: 'Legado', exact: true }).click();
  await expect(page.locator('.endgame-check')).toHaveCount(6);
  await shots(page, 'legado-js');
  await page.getByTestId('new-game-plus').click();
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'javascript');
});
