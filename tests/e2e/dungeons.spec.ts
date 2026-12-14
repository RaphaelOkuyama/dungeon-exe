import { tool, inspectTab } from './hud';
import { expect, test, type Page } from './fixtures';
import { ALL, open, runToEnd, saveCurrent, setCode } from './helpers';
import { strategy07 } from '../../apps/game/src/balance/strategies07';

// Fixture (NÃO é progressão legítima): save migrado pelo código real, todos os conhecimentos, nível 8.
// A exploração em si é inteiramente por código do jogador (estratégia H da 07) no interpretador real, dentro do worker.
// Capturas (docs/screenshots/impl07-*) só com SHOTS=1; origem: este save semeado.
test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});
test.afterEach(({ blockedRequests }) => expect(blockedRequests).toEqual([]));

const shot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(700);
  await page.screenshot({ path: `docs/screenshots/impl07-${name}.png` });
};
const seeded = () =>
  saveCurrent({
    techs: ALL,
    level: 8,
    essence: 200,
    res: { jelly: 200, bones: 200, crystals: 200, cores: 20, runes: 40 },
  });

test('cripta por código: névoa durante a exploração, conclusão, salvar e recarregar mantém o histórico', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await open(page, seeded());
  await inspectTab(page, 'hero');
  await expect(page.getByTestId('dungeon-panel')).toContainText('Fora de masmorras');
  await setCode(page, strategy07('H', 'Crypt'));
  await page.getByTestId('run').click();
  await expect(page.getByTestId('dungeon-state')).toContainText('Cripta', { timeout: 30_000 });
  await shot(page, '01-cripta-nevoa');
  await expect
    .poll(async () => (await page.getByTestId('run-state').getAttribute('data-state')) !== 'RUNNING', {
      timeout: 200_000,
    })
    .toBe(true);
  expect(await page.getByTestId('run-state').getAttribute('data-state')).toBe('COMPLETED');
  await expect(page.getByTestId('dungeon-history')).toContainText('1× concluída');
  await shot(page, '02-cripta-concluida');
  await tool(page, 'save');
  await expect(page.getByTestId('save')).toHaveText('Salvo');
  await page.waitForTimeout(800);
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await inspectTab(page, 'hero');
  await expect(page.getByTestId('dungeon-history')).toContainText('1× concluída');
});

test('cavernas: exploração parcial aparece no painel; parar no meio não quebra a sessão', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await open(page, seeded());
  await inspectTab(page, 'hero');
  await setCode(page, strategy07('H', 'Crystal'));
  await page.getByTestId('run').click();
  await expect(page.getByTestId('dungeon-state')).toContainText('Cavernas', { timeout: 30_000 });
  await expect
    .poll(
      async () => Number((await page.getByTestId('dungeon-state').innerText()).match(/(\d+)%/)?.[1] ?? 0),
      {
        timeout: 120_000,
      },
    )
    .toBeGreaterThan(5);
  await shot(page, '03-cavernas-exploracao');
  await page.getByTestId('stop').click();
  await expect(page.getByTestId('run-state')).not.toHaveAttribute('data-state', 'RUNNING');
  await setCode(page, 'print(get_world_type() == WorldType.Dungeon)');
  await runToEnd(page);
  await expect(page.getByTestId('console')).toContainText('True');
});
