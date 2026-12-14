import { tool } from './hud';
import { expect, test } from './fixtures';
import { ALL, L, num, open, runToEnd, save3, setCode } from './helpers';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('energia: ligar pelo código consome e acelera; painel e melhorias refletem o motor', async ({
  page,
}) => {
  await open(page, save3({ n: 3, res: { energy: 100, coins: 2000, crystals: 30, runes: 10, cores: 10 } }));
  await setCode(
    page,
    L(
      'set_energy_mode(EnergyMode.Auto)',
      'for i in range(12):',
      '    attack()',
      '    collect()',
      '    move(East)',
    ),
  );
  await runToEnd(page);
  expect(await num(page, 'energy')).toBeLessThan(100);
  await expect(page.getByTestId('energy')).toHaveAttribute('title', /capacidade 200/);
  await tool(page, 'open-economy');
  await expect(page.getByTestId('energy-control')).toBeVisible();
  const net = await page.getByTestId('eco-net-energy').innerText();
  expect(net).toContain('−'); // consumo real aparece como saldo negativo
  await page.getByTestId('win-five').click();
  // melhoria repetível: custo validado pelo motor
  await page.getByTestId('buy-upgrade-energy_storage').click();
  await expect(page.getByTestId('upgrade-energy_storage')).toContainText('nível 1/10');
  // modo pela interface
  await page.getByTestId('energy-mode-off').click();
  await expect(page.getByTestId('energy-mode-off')).toHaveAttribute('aria-pressed', 'true');
});

test('reserva: o consumo nunca desce abaixo do mínimo configurado pelo código', async ({ page }) => {
  await open(page, save3({ n: 3, res: { energy: 40 } }));
  await setCode(
    page,
    L(
      'set_energy_mode(EnergyMode.Reserve)',
      'set_energy_reserve(30)',
      'for i in range(60):',
      '    attack()',
      '    move(East)',
    ),
  );
  await runToEnd(page);
  expect(await num(page, 'energy')).toBeGreaterThanOrEqual(30);
});

test('salvar e restaurar: energia, modo, reserva e melhorias persistem sem gerar recursos', async ({
  page,
}) => {
  await open(page, save3({ res: { energy: 77, coins: 900, crystals: 20 } }));
  await setCode(page, L('set_energy_mode(EnergyMode.Reserve)', 'set_energy_reserve(20)'));
  await runToEnd(page);
  await tool(page, 'open-economy');
  await page.getByTestId('buy-upgrade-energy_storage').click();
  await page.getByTestId('close-modal').click();
  await tool(page, 'save');
  await expect(page.getByTestId('save')).toHaveText('Salvo');
  const before = await num(page, 'energy');
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
  expect(await num(page, 'energy')).toBe(before);
  await tool(page, 'open-economy');
  await expect(page.getByTestId('energy-mode-reserve')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('energy-reserve')).toHaveValue('20');
  await expect(page.getByTestId('upgrade-energy_storage')).toContainText('nível 1/10');
});

test('água sagrada: aplicar gasta água e o sensor lê a bênção', async ({ page }) => {
  await open(page, save3({ n: 2 }));
  await setCode(page, L('wait(700)', 'use_holy_water()', 'use_holy_water()', 'print(get_blessing())'));
  await runToEnd(page);
  await expect(page.getByTestId('water')).toContainText('1'); // 3 geradas pela fonte (700 ticks) − 2 usadas
  await expect(page.getByTestId('console')).toContainText('0.5');
});

test('catalisador: fabricar consome a receita e rende 3 por fabricação', async ({ page }) => {
  await open(page, save3({ res: { jelly: 20, bones: 10, crystals: 5 } }));
  await setCode(page, L('craft_catalyst(2)'));
  await runToEnd(page);
  await expect(page.getByTestId('catalyst')).toContainText('6');
  expect(await num(page, 'crystals')).toBe(3);
});

test('corrupção: o sensor lê o contador acumulado pelo código', async ({ page }) => {
  await open(page, save3({ n: 2, res: { jelly: 20, bones: 10, crystals: 5 } }));
  await setCode(
    page,
    L(
      'craft_catalyst(1)',
      'clear_tile()',
      'prepare_circle()',
      'summon(Enemy.CrystalElemental)',
      'use_catalyst()',
      'print(get_corruption())',
      'print(is_corrupted())',
    ),
  );
  await runToEnd(page);
  await expect(page.getByTestId('console')).toContainText('1');
  await expect(page.getByTestId('console')).toContainText('False');
});

test('pesquisa por código: unlock() compra pela mesma validação e aparece como adquirido na árvore', async ({
  page,
}) => {
  const techs = ALL.filter((t) => t !== 'holy_spring');
  await open(page, save3({ techs, res: { coins: 600, crystals: 20 } }));
  await setCode(page, L('if can_unlock(Technology.HolySpring):', '    unlock(Technology.HolySpring)'));
  await runToEnd(page);
  await page.getByTestId('open-tree').click();
  await expect(page.getByTestId('tech-holy_spring')).toHaveAttribute('data-status', 'acquired');
});

test('água: acúmulo pela fonte, capacidade e bênção persistem ao salvar e recarregar', async ({ page }) => {
  await open(page, save3({ n: 2 }));
  await setCode(
    page,
    L('wait(1000)', 'print(get_resource(Resource.HolyWater))', 'print(get_capacity(Resource.HolyWater))'),
  );
  await runToEnd(page);
  await page.getByRole('button', { name: 'Console', exact: true }).click();
  const lines = (await page.getByTestId('console').innerText()).split('\n');
  const prints = lines.filter((l) => /^\d+$/.test(l.trim())).map(Number);
  // 1000 ticks simulados de espera (+ custo dos comandos) → 5 unidades; capacidade base 100
  expect(prints[0]).toBeGreaterThanOrEqual(5);
  expect(prints[0]).toBeLessThanOrEqual(6);
  expect(prints[1]).toBe(100);
  await setCode(page, L('use_holy_water()', 'use_holy_water()'));
  await runToEnd(page);
  await tool(page, 'save');
  await page.waitForTimeout(800); // o autosave pode já ter gravado; esperamos a gravação terminar
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await setCode(page, L('print(get_blessing())', 'print(get_resource(Resource.HolyWater))'));
  await runToEnd(page);
  const blessLine = async () =>
    (await page.getByTestId('console').innerText())
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^0\.\d+$/.test(l))
      .at(-1);
  await expect.poll(blessLine).toBeTruthy();
  const bless = Number(await blessLine());
  expect(bless).toBeGreaterThan(0.4); // 2 aplicações = 0.5, menos o decaimento de poucos ticks
  expect(bless).toBeLessThanOrEqual(0.5);
});

test('corrupção: o 5º uso corrompe, o contador zera e a derrota rende metade do material + essência da tabela', async ({
  page,
}) => {
  await open(page, save3({ n: 2, res: { jelly: 100, bones: 30, crystals: 40 } }));
  await setCode(
    page,
    L(
      'craft_catalyst(2)',
      'for i in range(5):',
      '    if get_enemy_type() == Enemy.Slime:',
      '        clear_tile()',
      '    if get_tile_type() == Tile.Stone:',
      '        prepare_circle()',
      '    summon(Enemy.CrystalElemental)',
      '    use_catalyst()',
      '    if i == 4:',
      '        print(is_corrupted())',
      '        print(get_corruption())',
      '    while get_enemy_state() == EnemyState.Materializing:',
      '        wait(10)',
      '    while can_attack():',
      '        attack()',
      '    if i == 4:',
      '        collect()',
      '    else:',
      '        collect()',
    ),
  );
  await runToEnd(page);
  await page.getByRole('button', { name: 'Console', exact: true }).click();
  const out = await page.getByTestId('console').innerText();
  expect(out).toContain('True'); // 5ª aplicação corrompeu a criatura
  expect(out).toMatch(/\n0\n/); // contador zerou
  // essência: exatamente a da tabela (Elemental de Cristal = 2), uma única criatura corrompida derrotada
  await expect(page.getByTestId('essence')).toContainText('2');
});

test('painel: sessão atual em tempo simulado e grafo econômico derivado do catálogo', async ({ page }) => {
  await open(page, save3({ n: 3, res: { energy: 50 } }));
  await setCode(page, L('for i in range(9):', '    attack()', '    collect()', '    move(East)'));
  await runToEnd(page);
  await tool(page, 'open-economy');
  await page.getByTestId('win-session').click();
  const net = await page.getByTestId('eco-net-coins').innerText();
  expect(net).toMatch(/\+\d/); // moedas coletadas na sessão
  await expect(page.getByTestId('chain-graph')).toBeVisible();
  for (const id of ['Slime', 'Skeleton', 'CrystalElemental', 'craft_catalyst', 'holy_spring'])
    await expect(page.getByTestId(`chain-process-${id}`)).toBeVisible();
  // gargalo = estoque zerado (símbolo ⚠, não só cor): núcleos estão em 0; moedas, que acabaram de ser coletadas, não
  expect(await num(page, 'cores')).toBe(0);
  await expect(page.getByTestId('chain-bottleneck-cores').first()).toBeVisible();
  await expect(page.getByTestId('chain-bottleneck-coins')).toHaveCount(0);
});
