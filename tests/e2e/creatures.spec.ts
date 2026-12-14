import { tool } from './hud';
import { test, expect } from './fixtures';
import { num, state, setCode, runToEnd, objective, save3, open, L, fill2x2 } from './helpers';
import { TECHS } from '../../packages/engine/src/tech';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('esqueleto: invocar, derrotar e coletar ossos', async ({ page }) => {
  await open(page, save3({}));
  await setCode(
    page,
    L(
      'clear_tile()',
      'summon(Enemy.Skeleton)',
      'wait(100)',
      'while can_attack():',
      '    attack()',
      'collect()',
    ),
  );
  await runToEnd(page);
  expect(await num(page, 'bones')).toBe(3);
});

test('cristais: cadeia slime → esqueleto → elemental', async ({ page }) => {
  await open(page, save3({ res: { bones: 2 } }));
  await setCode(
    page,
    L(
      'clear_tile()',
      'prepare_circle()',
      'summon(Enemy.CrystalElemental)',
      'while get_enemy_state() != EnemyState.Ready:',
      '    wait(10)',
      'while can_attack():',
      '    attack()',
      'collect()',
    ),
  );
  await runToEnd(page);
  expect(await num(page, 'crystals')).toBe(3);
  await objective(page, 'production_chain');
});

test('golens: fusão 2×2 com recuperação de falhas rende 8 núcleos', async ({ page }) => {
  await open(page, save3({ n: 2, res: { crystals: 20 } }));
  await setCode(
    page,
    fill2x2(
      'Golem',
      L(
        'for y in range(2):',
        '    for x in range(2):',
        '        while get_enemy_state() == EnemyState.Materializing:',
        '            wait(10)',
        '        while get_enemy_state() == EnemyState.Failed:',
        '            clear_tile()',
        '            summon(Enemy.Golem)',
        '            while get_enemy_state() == EnemyState.Materializing:',
        '                wait(10)',
        '        move(East)',
        '    move(North)',
        'while can_attack():',
        '    attack()',
        'collect()',
      ),
    ),
  );
  await runToEnd(page);
  expect(await num(page, 'cores')).toBe(8);
  await objective(page, 'colossus');
});

test('energia: medir, escolher o maior e ganhar o bônus ×4', async ({ page }) => {
  await open(page, save3({ n: 2, res: { crystals: 20 } }));
  await setCode(
    page,
    fill2x2(
      'EnergyElemental',
      L(
        'wait(300)',
        'best = -1',
        'bx = 0',
        'by = 0',
        'for y in range(2):',
        '    for x in range(2):',
        '        v = measure()',
        '        if v != None:',
        '            if v > best:',
        '                best = v',
        '                bx = x',
        '                by = y',
        '        move(East)',
        '    move(North)',
        'for i in range(bx):',
        '    move(East)',
        'for i in range(by):',
        '    move(North)',
        'attack()',
        'collect()',
      ),
    ),
  );
  await runToEnd(page);
  const e = await num(page, 'energy');
  expect(e).toBeGreaterThanOrEqual(28);
  expect(e % 4).toBe(0);
});

test('runas: ordenar linhas e colunas dispara a reação em cadeia', async ({ page }) => {
  await open(page, save3({ n: 2, res: { crystals: 20 } }));
  await setCode(
    page,
    fill2x2(
      'RuneGuardian',
      L(
        'wait(300)',
        'for y in range(2):',
        '    a = measure()',
        '    b = measure(East)',
        '    if a > b:',
        '        swap(East)',
        '    move(North)',
        'for x in range(2):',
        '    a = measure()',
        '    b = measure(North)',
        '    if a > b:',
        '        swap(North)',
        '    move(East)',
        'attack()',
        'collect()',
      ),
    ),
  );
  await runToEnd(page);
  expect(await num(page, 'runes')).toBe(8);
  await objective(page, 'order_chaos');
});

test('ressonância: esqueleto na posição pedida triplica os cristais', async ({ page }) => {
  await open(page, save3({ n: 2, res: { bones: 2 } }));
  await setCode(
    page,
    L(
      'clear_tile()',
      'prepare_circle()',
      'summon(Enemy.CrystalElemental)',
      'kind, pos = get_synergy()',
      'x, y = pos',
      'if x == 1:',
      '    move(East)',
      'if y == 1:',
      '    move(North)',
      'clear_tile()',
      'summon(Enemy.Skeleton)',
      'wait(300)',
      'if x == 1:',
      '    move(West)',
      'if y == 1:',
      '    move(South)',
      'while can_attack():',
      '    attack()',
      'collect()',
    ),
  );
  await runToEnd(page);
  expect(await num(page, 'crystals')).toBe(9);
  await objective(page, 'resonance');
});

test('invocação falha de verdade: erro pedagógico e nada é cobrado', async ({ page }) => {
  await open(page, save3({}));
  await setCode(page, 'summon(Enemy.Dragon)\n');
  await page.getByTestId('run').click();
  await expect.poll(() => state(page)).toBe('ERROR');
  expect(await num(page, 'jelly')).toBe(100);
});

test('salvar e restaurar: criaturas em materialização e recursos sobrevivem a recarregar', async ({
  page,
}) => {
  await open(page, save3({ res: { bones: 5, crystals: 4 } }));
  await setCode(page, L('clear_tile()', 'prepare_circle()', 'summon(Enemy.Golem)'));
  await runToEnd(page);
  await tool(page, 'save');
  await expect(page.getByTestId('save')).toHaveText('Salvo');
  const before = [await num(page, 'bones'), await num(page, 'crystals'), await num(page, 'jelly')];
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
  expect([await num(page, 'bones'), await num(page, 'crystals'), await num(page, 'jelly')]).toEqual(before);
  await setCode(page, L('wait(300)', 'if get_enemy_state() == EnemyState.Empty:', '    summon(Enemy.Slime)'));
  await tool(page, 'open-bestiary');
  await expect(page.getByTestId('beast-Golem')).toBeVisible();
});

test('progressão legítima: comprar as técnicas novas pela árvore e invocar', async ({
  page,
  blockedRequests,
}) => {
  const base = TECHS.filter((x) => x.category !== 'invocacao').map((x) => x.id);
  await open(page, save3({ techs: base, coins: 500, level: 10 }));
  await page.getByTestId('open-tree').click();
  for (const id of ['tile_clear', 'summon_basic', 'skeleton']) {
    await page.getByTestId('tech-' + id).click();
    await page.getByTestId(`buy-${id}`).click();
    await expect(page.getByTestId(`tech-${id}`)).toHaveAttribute('data-status', 'acquired');
  }
  await page.getByTestId('close-modal').click();
  await setCode(
    page,
    L(
      'clear_tile()',
      'summon(Enemy.Skeleton)',
      'wait(100)',
      'while can_attack():',
      '    attack()',
      'collect()',
    ),
  );
  await runToEnd(page);
  expect(await num(page, 'bones')).toBe(3);
  expect(blockedRequests).toEqual([]);
});

// Capturas de evidência visual (docs/screenshots). Só roda com SHOTS=1.
const mon = (id: number, type: string, o: Record<string, unknown> = {}) => ({
  id,
  type,
  state: 'READY',
  hp: 20,
  readyAt: 0,
  willFail: false,
  power: 0,
  fusion: null,
  syn: null,
  ...o,
});
function withMons(raw: ReturnType<typeof save3>, mons: (ReturnType<typeof mon> | null)[]) {
  mons.forEach((m, i) => {
    const c = raw.world.cells[i]!;
    Object.assign(
      c,
      m ? { alive: false, respawnAt: 9007199254740991, mode: 'summon', surface: 'circle', mon: m } : {},
    );
  });
  raw.world.nextId = 50;
  return raw;
}
test.describe('capturas 03', () => {
  test.skip(!process.env.SHOTS, 'defina SHOTS=1');
  const shot = async (page: Page, name: string) => {
    await page.waitForTimeout(1500); // anima e assenta antes de capturar
    await page.screenshot({ path: `docs/screenshots/impl03-${name}.png` });
  };
  test('galeria', async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1440, height: 860 });
    await open(page, save3({ n: 3 }));
    await shot(page, '01-arena-slimes');
    await open(
      page,
      withMons(save3({ n: 3, id: 's2' }), [
        mon(1, 'Skeleton', { hp: 20 }),
        null,
        mon(2, 'Skeleton'),
        null,
        mon(3, 'Skeleton'),
        null,
        mon(4, 'Skeleton'),
        null,
        mon(5, 'Skeleton'),
      ]),
    );
    await shot(page, '02-esqueletos-formacao');
    await open(page, save3({ n: 2, id: 's3' }));
    await setCode(
      page,
      'for i in range(4):\n    clear_tile()\n    prepare_circle()\n    move(East)\n    if i == 1:\n        move(North)\n',
    );
    await runToEnd(page);
    await shot(page, '03-circulos-magicos');
    await open(
      page,
      withMons(save3({ n: 2, id: 's4' }), [
        mon(1, 'CrystalElemental', { hp: 30 }),
        mon(2, 'CrystalElemental', { hp: 30, state: 'MATERIALIZING', readyAt: 1e9 }),
        mon(3, 'CrystalElemental', { hp: 30, syn: { type: 'Skeleton', x: 0, y: 0, used: false } }),
        mon(4, 'Skeleton'),
      ]),
    );
    await shot(page, '04-elementais-cristal');
    await open(
      page,
      withMons(save3({ n: 2, id: 's5' }), [
        mon(1, 'Golem', { state: 'FAILED', willFail: true }),
        mon(2, 'Golem'),
        mon(3, 'Golem', { state: 'MATERIALIZING', readyAt: 1e9 }),
        mon(4, 'Golem'),
      ]),
    );
    await shot(page, '05-golem-falho');
    const fused = withMons(
      save3({ n: 2, id: 's6' }),
      [1, 2, 3, 4].map((i) => mon(i, 'Golem', { state: 'FUSION_MEMBER', fusion: 9 })),
    );
    (fused.world as { fusions: unknown[] }).fusions = [{ id: 9, size: 2, ax: 0, ay: 0, hp: 80, maxHp: 80 }];
    await open(page, fused);
    await shot(page, '06-golem-fundido');
    await open(
      page,
      withMons(
        save3({ n: 2, id: 's7' }),
        [9, 12, 7, 15].map((p, i) => mon(i + 1, 'EnergyElemental', { hp: 10, power: p })),
      ),
    );
    await shot(page, '07-elementais-energia');
    const runes = (vals: number[]) =>
      withMons(
        save3({ n: 2, id: 'rn', res: { crystals: 20 } }),
        vals.map((v, i) => mon(i + 1, 'RuneGuardian', { hp: 10, power: v })),
      );
    await open(page, runes([7, 2, 5, 1]));
    await shot(page, '08-runas-desordenadas');
    await setCode(
      page,
      L(
        'for y in range(2):',
        '    a = measure()',
        '    b = measure(East)',
        '    if a > b:',
        '        swap(East)',
        '    move(North)',
        'for x in range(2):',
        '    a = measure()',
        '    b = measure(North)',
        '    if a > b:',
        '        swap(North)',
        '    move(East)',
        'attack()',
        'collect()',
      ),
    );
    await runToEnd(page);
    await shot(page, '09-runas-ordenadas-reacao');
    await open(
      page,
      withMons(save3({ n: 2, id: 's10' }), [
        mon(1, 'CrystalElemental', { hp: 30, syn: { type: 'Skeleton', x: 1, y: 0, used: false } }),
        mon(2, 'Skeleton'),
        null,
        null,
      ]),
    );
    await shot(page, '10-ressonancia');
    await tool(page, 'open-bestiary');
    await shot(page, '11-bestiario');
    await page.getByTestId('close-modal').click();
    await page.getByTestId('open-tree').click();
    await shot(page, '12-arvore');
    await page.getByTestId('close-modal').click();
    await tool(page, 'open-grimoire');
    await shot(page, '13-grimorio');
  });
});
