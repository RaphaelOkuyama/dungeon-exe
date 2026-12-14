import { tool, inspectTab } from './hud';
import { expect, test } from './fixtures';
import { TECHS } from '../../packages/engine/src/tech';
import { ALL, L, open, runToEnd, save3, saveCurrent, setCode } from './helpers';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

// Fixture (NÃO é progressão legítima): save v3 migrado até a versão atual, com todos os conhecimentos e materiais fixos.
// A jornada em si (fabricar, equipar, aprimorar, treinar, lançar, usar poção, reciclar, salvar, recarregar) é toda por código.
test('jornada de RPG por código: fabricar, equipar, treinar, habilidades, poção, reciclar, salvar e recarregar', async ({
  page,
}) => {
  await open(
    page,
    save3({
      techs: ALL,
      level: 6,
      res: { jelly: 500, bones: 100, crystals: 100, cores: 10, runes: 30 },
    }),
  );
  await inspectTab(page, 'hero');
  await expect(page.getByTestId('slot-weapon')).toContainText('Espada do Aprendiz');
  await setCode(
    page,
    L(
      'craft(Recipe.BoneSword)',
      'craft(Recipe.MinorHealthPotion, 3)',
      'ids = get_items(Slot.Weapon)',
      'old = ids[0]',
      'new = ids[1]',
      'before = get_stat(Stat.Attack)',
      'equip(new)',
      'upgrade_item(new)',
      'print(before < get_stat(Stat.Attack), get_item_level(new))',
      'enter_training(Enemy.Skeleton)',
      'kills = 0',
      'while kills < 3:',
      '    if get_health() < 40:',
      '        if can_use_item(Item.MinorHealthPotion):',
      '            use_item(Item.MinorHealthPotion)',
      '    if can_attack():',
      '        if can_cast(Skill.PowerStrike):',
      '            cast(Skill.PowerStrike)',
      '        else:',
      '            attack()',
      '        if not enemy_nearby():',
      '            kills += 1',
      'leave_training()',
      'recycle_item(old)',
      'print(len(get_items(Slot.Weapon)))',
    ),
  );
  await runToEnd(page, 120_000);
  await expect(page.getByTestId('console')).toContainText('True 1');
  await expect(page.getByTestId('slot-weapon')).toContainText('Espada de Osso +1');
  await expect(page.getByTestId('skill-power_strike')).toBeVisible();
  await expect(page.getByTestId('bag-minor_health')).toContainText('3');
  await expect(page.getByTestId('training-kills')).toContainText('3');
  // salvar, recarregar e conferir que nada voltou ao zero nem foi duplicado
  await tool(page, 'save');
  await expect(page.getByTestId('save')).toHaveText('Salvo');
  await page.waitForTimeout(800);
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await inspectTab(page, 'hero');
  await expect(page.getByTestId('slot-weapon')).toContainText('Espada de Osso +1');
  await expect(page.getByTestId('bag-minor_health')).toContainText('3');
  await expect(page.getByTestId('training-kills')).toContainText('3');
});

// Progressão pela interface: compra de conhecimentos de RPG pela árvore (moedas reais), depois uso por código.
// Ponto de partida semeado (todas as técnicas anteriores e moedas); só a compra e o uso do RPG são exercitados.
test('progressão: adquirir Sinais vitais e Equipamentos pela árvore e usar equip()/get_equipped() por código', async ({
  page,
}) => {
  const rpg = new Set(TECHS.filter((t) => t.category === 'rpg').map((t) => t.id));
  await open(page, save3({ techs: ALL.filter((t) => !rpg.has(t)), coins: 300, level: 3 }));
  await page.getByTestId('open-tree').click();
  await page.getByTestId('tech-vitals').click();
  await page.getByTestId('buy-vitals').click();
  await expect(page.getByTestId('tech-vitals')).toHaveAttribute('data-status', 'acquired');
  await page.getByTestId('tech-equipment').click();
  await page.getByTestId('buy-equipment').click();
  await expect(page.getByTestId('tech-equipment')).toHaveAttribute('data-status', 'acquired');
  await page.getByTestId('close-modal').click();
  await setCode(page, L('w = get_equipped(Slot.Weapon)', 'print(unequip(Slot.Weapon), equip(w))'));
  await runToEnd(page);
  await expect(page.getByTestId('console')).toContainText('True True');
});

// Fixture: save migrado pelo código real + essência semeada (a essência real vem de corrupção, coberta em testes de motor).
test('encantamento: peça fabricada, atributo muda, limite de 2, persiste após recarregar', async ({
  page,
}) => {
  await open(
    page,
    saveCurrent({
      techs: ALL,
      level: 6,
      res: { jelly: 500, bones: 100, crystals: 100, cores: 10, runes: 40 },
      essence: 4,
    }),
  );
  await inspectTab(page, 'hero');
  await setCode(
    page,
    L(
      'craft(Recipe.BoneSword)',
      'w = get_items(Slot.Weapon)[1]',
      'equip(w)',
      'a = get_stat(Stat.Attack)',
      'print(enchant(w, Enchant.Power))',
      'print(get_stat(Stat.Attack) - a)',
      'print(enchant(w, Enchant.Vigor))',
      'print(enchant(w, Enchant.Focus))',
      'print(enchant(w, Enchant.Power))',
    ),
  );
  await runToEnd(page, 60_000);
  const out = page.getByTestId('console');
  await expect(out.locator('.line.print')).toHaveText(['True', '3', 'True', 'False', 'False']);
  await expect(page.getByTestId('slot-weapon')).toContainText('Poder');
  await tool(page, 'save');
  await expect(page.getByTestId('save')).toHaveText('Salvo');
  await page.waitForTimeout(800);
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await inspectTab(page, 'hero');
  await expect(page.getByTestId('slot-weapon')).toContainText('Poder');
});
