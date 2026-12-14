import { tool } from './hud';
import { expect, test, type Page } from './fixtures';
import { L, open, runToEnd, save3, setCode } from './helpers';

// Evidência visual da implementação 04 (docs/screenshots/impl04-*). Só roda com SHOTS=1.
// Origem: todas partem de um save semeado (save3, todas as técnicas) e usam SCRIPTS do jogador no interpretador real;
// nenhuma é progressão legítima (essa é coberta por creatures.spec "progressão legítima").
test.describe('capturas impl04', () => {
  test.beforeEach(async ({ context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  });
  test.skip(!process.env.SHOTS, 'defina SHOTS=1');
  const shot = async (page: Page, name: string) => {
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `docs/screenshots/impl04-${name}.png` });
  };
  test('galeria', async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1440, height: 860 });
    await open(
      page,
      save3({ n: 3, res: { energy: 150, coins: 3000, crystals: 40, jelly: 60, bones: 20, runes: 10 } }),
    );
    await setCode(
      page,
      L(
        'set_energy_mode(EnergyMode.Auto)',
        'wait(900)',
        'for i in range(400):',
        '    attack()',
        '    collect()',
        '    move(East)',
      ),
    );
    await page.getByTestId('run').click();
    await page.waitForTimeout(2500);
    await shot(page, '01-energia-ativa'); // execução em andamento, aura dourada no guerreiro
    await page
      .getByTestId('pause')
      .click()
      .catch(() => undefined);
    await runToEnd(page).catch(() => undefined);
    await shot(page, '02-reservatorio-agua'); // pílula 💧 na barra superior
    await setCode(page, L('use_holy_water()', 'use_holy_water()', 'use_holy_water()'));
    await runToEnd(page);
    await shot(page, '03-celula-abencoada'); // 3 anéis ao redor da célula
    await setCode(page, L('craft_catalyst(3)'));
    await runToEnd(page);
    await shot(page, '04-catalisador');
    await setCode(
      page,
      L(
        'move(East)',
        'for i in range(5):',
        '    if get_enemy_type() == Enemy.Slime:',
        '        clear_tile()',
        '    if get_tile_type() == Tile.Stone:',
        '        prepare_circle()',
        '    summon(Enemy.CrystalElemental)',
        '    use_catalyst()',
        '    if i < 4:',
        '        while get_enemy_state() == EnemyState.Materializing:',
        '            wait(10)',
        '        while can_attack():',
        '            attack()',
        '        collect()',
      ),
    );
    await runToEnd(page);
    await expect(page.getByText('Concluído', { exact: true })).toBeVisible({ timeout: 60_000 });
    await shot(page, '05-criatura-corrompida'); // aura roxa + marca em X
    await setCode(page, L('wait(300)', 'while can_attack():', '    attack()', 'collect()'));
    await runToEnd(page);
    await shot(page, '06-essencia'); // pílula ☣
    await tool(page, 'open-economy');
    await shot(page, '07-painel-economia');
    await page.getByTestId('buy-upgrade-energy_storage').click();
    await shot(page, '08-arvore-melhorias');
    await page.getByTestId('close-modal').click();
    await tool(page, 'open-grimoire');
    await shot(page, '09-grimorio');
  });

  // 04.1: capturas pendentes. Origem: fixtures (save3 com criaturas colocadas à mão) para inspeção e Golem Colossal;
  // painel de sessão e grafo vêm de um script real no interpretador sobre save semeado.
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
  const withMons = (raw: ReturnType<typeof save3>, mons: ReturnType<typeof mon>[]) => {
    mons.forEach((m, i) => {
      Object.assign(raw.world.cells[i]!, {
        alive: false,
        respawnAt: 9007199254740991,
        mode: 'summon',
        surface: 'circle',
        mon: m,
      });
    });
    raw.world.nextId = 50;
    return raw;
  };
  test('galeria 04.1', async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1440, height: 860 });
    const fused = withMons(
      save3({ n: 2, id: 'g1' }),
      [1, 2, 3, 4].map((i) => mon(i, 'Golem', { state: 'FUSION_MEMBER', fusion: 9 })),
    );
    (fused.world as { fusions: unknown[] }).fusions = [{ id: 9, size: 2, ax: 0, ay: 0, hp: 80, maxHp: 80 }];
    await open(page, fused);
    await shot(page, '10-golem-colossal');
    await open(page, withMons(save3({ n: 2, id: 'g2' }), [mon(1, 'CrystalElemental', { hp: 30 })]));
    const box = (await page.getByTestId('arena').boundingBox())!;
    const k = Math.min(box.width / 640, box.height / 400);
    await page.mouse.click(box.x + box.width / 2 + (235 - 320) * k, box.y + box.height / 2 + (291 - 200) * k);
    await expect(page.getByTestId('inspector')).toBeVisible();
    await shot(page, '11-inspecao-criatura');
    await open(page, save3({ n: 3, id: 'g3', res: { energy: 120, coins: 2000 } }));
    await setCode(
      page,
      L(
        'set_energy_mode(EnergyMode.Auto)',
        'wait(600)',
        'for i in range(9):',
        '    attack()',
        '    collect()',
        '    move(East)',
      ),
    );
    await runToEnd(page);
    await expect(page.getByText('Concluído', { exact: true })).toBeVisible({ timeout: 60_000 });
    await tool(page, 'open-economy');
    await page.getByTestId('win-session').click();
    await shot(page, '12-estatisticas-sessao');
    await page.getByTestId('chain-graph').scrollIntoViewIfNeeded();
    await shot(page, '13-grafo-economico');
  });
});
