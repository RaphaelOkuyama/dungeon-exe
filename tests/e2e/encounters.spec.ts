import { tool, inspectTab } from './hud';
import { expect, test } from './fixtures';
import { ALL, L, open, runToEnd, saveCurrent, setCode } from './helpers';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

const CHASE = [
  'def nearest():',
  '    best = -1',
  '    best_d = 999',
  '    for e in get_enemies():',
  '        d = get_enemy_distance(e)',
  '        if d < best_d:',
  '            best = e',
  '            best_d = d',
  '    return best',
  'def step_toward(e):',
  '    x, y = get_position()',
  '    ex, ey = get_enemy_position(e)',
  '    if ex > x and move(East):',
  '        return',
  '    if ex < x and move(West):',
  '        return',
  '    if ey > y and move(North):',
  '        return',
  '    if ey < y and move(South):',
  '        return',
  '    move(East)',
];

// Fixture (NÃO é progressão legítima): save migrado pelo código real, com todos os conhecimentos e nível 6.
// O combate em si é inteiramente por código do jogador, no interpretador real.
test('encontro por código: vencer a Escaramuça, ver o painel de combate, salvar e recarregar sem duplicar prêmio', async ({
  page,
}) => {
  await open(
    page,
    saveCurrent({
      techs: ALL,
      level: 6,
      res: { jelly: 100, bones: 100, crystals: 100, cores: 10, runes: 30 },
    }),
  );
  await inspectTab(page, 'hero');
  await expect(page.getByTestId('combat-panel')).toContainText('Fora de encontro');
  await setCode(
    page,
    L(
      ...CHASE,
      'enter_encounter(Encounter.Skirmish)',
      'while get_encounter_state() == EncounterState.Active:',
      '    e = nearest()',
      '    if e < 0:',
      '        wait(10)',
      '    elif get_enemy_distance(e) <= 1:',
      '        attack(e)',
      '    else:',
      '        step_toward(e)',
      'print(get_encounter_state() == EncounterState.NotStarted)',
    ),
  );
  await runToEnd(page, 120_000);
  await expect(page.getByTestId('console')).toContainText('True');
  await expect(page.getByTestId('combat-history')).toContainText('1V 0D');
  await expect(page.getByTestId('combat-history')).toContainText('★');
  await tool(page, 'save');
  await expect(page.getByTestId('save')).toHaveText('Salvo');
  await page.waitForTimeout(800);
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await inspectTab(page, 'hero');
  await expect(page.getByTestId('combat-history')).toContainText('1V 0D');
  await expect(page.getByTestId('combat-history')).toContainText('★');
});

test('chefe bloqueado sem a vitória anterior: enter_encounter() devolve False e nada muda', async ({
  page,
}) => {
  await open(page, saveCurrent({ techs: ALL, level: 10 }));
  await setCode(page, L('print(enter_encounter(Encounter.SkeletonEmperor))', 'print(is_training())'));
  await runToEnd(page);
  await expect(page.getByTestId('console')).toContainText('False');
  await inspectTab(page, 'hero');
  await expect(page.getByTestId('combat-panel')).toContainText('Fora de encontro');
});
