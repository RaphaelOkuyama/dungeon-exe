import { tool, inspectTab } from './hud';
import { test, type Page } from './fixtures';
import { ALL, L, open, runToEnd, save3, setCode } from './helpers';

// Evidência visual da implementação 05 (docs/screenshots/impl05-*). Só roda com SHOTS=1.
// Origem: TODAS partem de um save semeado (save3 com todos os conhecimentos e materiais fixos) e usam scripts do jogador
// no interpretador real. Nenhuma é progressão legítima; a compra pela árvore está em rpg-gear.spec.ts.
test.describe('capturas impl05', () => {
  test.beforeEach(async ({ context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  });
  test.skip(!process.env.SHOTS, 'defina SHOTS=1');
  const shot = async (page: Page, name: string) => {
    await page.waitForTimeout(900);
    await page.screenshot({ path: `docs/screenshots/impl05-${name}.png` });
  };
  test('galeria', async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1440, height: 860 });
    await open(
      page,
      save3({
        techs: ALL,
        level: 6,
        res: { jelly: 800, bones: 200, crystals: 200, cores: 20, runes: 40, coins: 2000 },
      }),
    );
    await inspectTab(page, 'hero');
    await shot(page, '01-personagem-inicial');
    await setCode(
      page,
      L(
        'craft(Recipe.BoneSword)',
        'craft(Recipe.BoneArmor)',
        'craft(Recipe.MinorHealthPotion, 4)',
        'craft(Recipe.RunicShield)',
        'ids = get_items(Slot.Weapon)',
        'equip(ids[1])',
        'upgrade_item(ids[1])',
        'upgrade_item(ids[1])',
        'equip(get_items(Slot.Armor)[0])',
        'equip(get_items(Slot.Offhand)[0])',
      ),
    );
    await runToEnd(page, 120_000);
    await shot(page, '02-equipamentos-e-oficina');
    await setCode(
      page,
      L(
        'enter_training(Enemy.Skeleton)',
        'cast(Skill.FireBurst)',
        'wait(30)',
        'cast(Skill.Guard)',
        'wait(900)',
      ),
    );
    await page.getByTestId('run').click();
    await page.waitForTimeout(1200);
    await shot(page, '03-treino-habilidades-e-efeitos');
    await page.getByTestId('stop').click();
    await page.getByTestId('open-tree').click();
    await shot(page, '04-arvore');
    await page.getByTestId('close-modal').click();
    await tool(page, 'open-grimoire');
    await shot(page, '05-grimorio');
  });
  test('derrota e recuperação (nível 1)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 860 });
    await open(page, save3({ techs: ALL, level: 1 }));
    await inspectTab(page, 'hero');
    await setCode(page, L('enter_training(Enemy.Skeleton)', 'while True:', '    attack()'));
    await page.getByTestId('run').click();
    await page.getByRole('button', { name: 'Console', exact: true }).click();
    await page.getByTestId('console').getByText('Você foi derrotado').waitFor({ timeout: 90_000 });
    await shot(page, '06-derrota');
  });
});
