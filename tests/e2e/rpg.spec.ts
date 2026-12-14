import { inspectTab } from './hud';
import { expect, test } from './fixtures';
import { ALL, L, open, runToEnd, save3, setCode } from './helpers';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

// Fixture: save v3 (migrado até v5 ao abrir) com todas as técnicas. Não é progressão legítima.
test('campanha antiga migra, o treino roda por código e o painel do personagem mostra o estado real', async ({
  page,
}) => {
  await open(page, save3({ techs: ALL, level: 3 }));
  await inspectTab(page, 'hero');
  await expect(page.getByTestId('hero-hp')).toContainText('Vida 116/116'); // 100 + 8 × 2, cheia pela migração
  await setCode(
    page,
    L(
      'if enter_training(Enemy.Slime):',
      '    kills = 0',
      '    while kills < 2:',
      '        if can_attack():',
      '            attack()',
      '            if not enemy_nearby():',
      '                kills += 1',
      '    leave_training()',
      'print(get_health() < get_max_health())',
    ),
  );
  await runToEnd(page);
  await expect(page.getByTestId('console')).toContainText('True');
  await expect(page.getByTestId('training-kills')).toContainText('2');
  await expect(page.getByTestId('hero-panel')).toContainText('ARENA');
});

test('derrota: o script ingênuo cai, a campanha continua e a recuperação acontece pelo tempo simulado', async ({
  page,
}) => {
  await open(page, save3({ techs: ALL, level: 1 }));
  await inspectTab(page, 'hero');
  await setCode(page, L('enter_training(Enemy.Skeleton)', 'while True:', '    attack()'));
  await page.getByTestId('run').click();
  // a velocidade do fixture é 16×: a queda de 300 ticks dura menos que um quadro de interface, então lemos o registro
  await expect(page.getByTestId('console')).toContainText('Você foi derrotado', { timeout: 60_000 });
  await expect(page.getByTestId('hero-panel')).toContainText('ARENA', { timeout: 60_000 });
  const hp = Number(/Vida (\d+)\//.exec(await page.getByTestId('hero-hp').innerText())![1]);
  expect(hp).toBeGreaterThanOrEqual(25); // 25% de 100, mais a regeneração desde então
  await page.getByTestId('stop').click();
  // a produção continua viável depois de uma derrota
  await setCode(page, L('while get_tick() < 6000:', '    attack()', '    collect()'));
  await runToEnd(page);
});
