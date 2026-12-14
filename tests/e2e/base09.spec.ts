import { tool } from './hud';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from './fixtures';
import { BASE_SAVE_VERSION } from '../../apps/game/src/persistence/schema';
import { GuildSession } from '../../apps/game/src/runtime/guildSession';
import { FACILITY_IDS, type FacilityId, type WorldState } from '../../packages/engine/src/index';
import { ALL, open, save3, saveCurrent, setCode } from './helpers';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

const base = (page: Page) => tool(page, 'open-base');
const close = (page: Page) => page.getByTestId('close-modal').click();
const capture = (page: Page, name: string) =>
  page.screenshot({ path: `docs/screenshots/09-${name}.png`, animations: 'disabled' });

test('migra, valida terreno, constrói e aprimora o Quartel-general', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page, save3({ techs: ALL, n: 4, coins: 1800, code: 'pass', res: { jelly: 500 } }));
  await page.getByTestId('speed-1').click();
  await base(page);
  await expect(page.getByTestId('base-size')).toHaveText('5 × 5 · 0 instalações');
  await page.getByTestId('base-cell-0-0').click();
  await expect(page.getByTestId('base-build')).toBeDisabled();
  await page.getByTestId('base-cell-1-1').click();
  await page.getByTestId('base-build').click();
  await expect(page.getByTestId('facility-1')).toHaveAttribute('data-state', 'building');
  await capture(page, 'base-inicial');
  await expect(page.getByTestId('facility-1')).toHaveAttribute('data-state', 'ready');
  await page.getByTestId('facility-1').click();
  await page.getByRole('button', { name: 'Aprimorar', exact: true }).click();
  await expect(page.getByTestId('facility-1')).toHaveAttribute('data-state', 'building');
  await expect(page.getByTestId('facility-1')).toContainText('N2');
  await page.getByRole('button', { name: 'Expandir planta' }).click();
  await expect(page.getByTestId('base-size')).toContainText('8 × 8');
});

function seeded(types: FacilityId[], large = false) {
  const initial = saveCurrent({
    id: 'industrial',
    techs: ALL,
    level: 14,
    n: 8,
    coins: 35_000,
    res: { jelly: 3000, bones: 900, crystals: 900, cores: 300, runes: 80, water: 40 },
    essence: 30,
  });
  const sim = new GuildSession(initial.world, initial.name);
  sim.world.state.water = 40;
  const b = sim.world.base;
  b.build('Headquarters', 1, 1);
  sim.activateBase();
  sim.advance(500);
  b.state!.materials = { gel: 40, alloy: 10, refined: 15, pure: 5, core: 5 };
  b.expand();
  if (large) {
    expect(b.upgrade(1)).toBe(true);
    sim.advance(500);
    expect(b.expand()).toBe(true);
  }
  const ids = new Map<FacilityId, number>();
  for (const type of types) {
    for (let i = 0; i < b.size * b.size; i++) {
      const id = b.build(type, i % b.size, Math.floor(i / b.size));
      if (!id) continue;
      ids.set(type, id);
      break;
    }
    expect(ids.has(type), type).toBe(true);
  }
  sim.advance(1000);
  return { fixture: { ...initial, world: sim.world.state, saveVersion: BASE_SAVE_VERSION }, ids };
}

test('persiste trabalhos ativos, energia em espera e retoma a saída quando o jogador recolhe', async ({
  page,
}) => {
  const { fixture, ids } = seeded(['Refinery', 'Blacksmith', 'ArcaneTower']);
  fixture.world.energy = 0;
  fixture.world.base!.materials = {};
  const refinery = ids.get('Refinery')!;
  const forge = ids.get('Blacksmith')!;
  const tower = ids.get('ArcaneTower')!;
  const first = fixture.world.base!.nextId;
  await open(page, fixture);
  await page.getByTestId('speed-4').click();
  await setCode(
    page,
    `a = enqueue_production(${refinery}, IndustrialRecipe.ConcentratedGel, 6)
b = enqueue_production(${refinery}, IndustrialRecipe.ConcentratedGel, 6)
c = enqueue_production(${forge}, IndustrialRecipe.BoneSword, 1)
charge = enqueue_production(${tower}, IndustrialRecipe.ArcaneCharge, 3)
while True:
    wait(100)`,
  );
  await page.getByTestId('run').click();
  await base(page);
  await expect(
    page.locator(
      `[data-testid="facility-${refinery}"][data-state="working"], [data-testid="facility-${tower}"][data-state="working"]`,
    ),
  ).toHaveCount(2);
  await capture(page, 'producao-simultanea');
  await page.getByTestId(`facility-${forge}`).click();
  await expect(page.getByTestId(`base-job-${first + 2}`)).toHaveAttribute('data-state', 'WAITING_ENERGY');
  await capture(page, 'falta-energia');
  await page.getByTestId(`facility-${refinery}`).click();
  await expect(page.getByTestId(`base-job-${first + 1}`)).toHaveAttribute('data-state', 'WAITING_OUTPUT');
  await capture(page, 'fila-e-backpressure');
  await close(page);
  await tool(page, 'menu');
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await base(page);
  await page.getByTestId(`facility-${refinery}`).click();
  await expect(page.getByTestId(`base-job-${first + 1}`)).toHaveAttribute('data-state', 'WAITING_OUTPUT');
  await close(page);
  await setCode(
    page,
    `collect_production(${first})\nwait(50)\ncollect_production(${first + 1})\nenqueue_production(${refinery}, IndustrialRecipe.StabilizedCore, 1)`,
  );
  await page.getByTestId('run').click();
  await base(page);
  await page.getByTestId(`facility-${refinery}`).click();
  await expect(page.getByTestId(`base-job-${first + 1}`)).toHaveAttribute('data-state', 'COMPLETED');
  await expect(page.getByTestId(`base-job-${first + 4}`)).toHaveAttribute('data-state', 'WAITING_RESOURCES');
  await page.getByTestId('base-flow').click();
  await expect(page.getByTestId('base-production-graph')).toContainText('Gel concentrado');
  await page.getByText('Fluxo de insumos compartilhados', { exact: true }).click();
  await expect(page.getByText(/consumidos · .* descartados/)).toBeVisible();
  await capture(page, 'grafo');
});

test('continua a jornada legítima de 32 agentes e compra e vende pelo mercado local', async ({ page }) => {
  const world: WorldState = JSON.parse(readFileSync('docs/benchmarks/journey-09-world.json', 'utf8'));
  const fixture = saveCurrent({ id: 'legitima-09', techs: ALL, code: 'pass' });
  await open(page, { ...fixture, world, saveVersion: BASE_SAVE_VERSION });
  await base(page);
  await expect(page.getByTestId('base-size')).toHaveText('8 × 8 · 9 instalações');
  await capture(page, 'guilda-industrial-legitima');
  await close(page);
  await expect(page.getByTestId('open-guild')).toContainText('32/32');
  await setCode(
    page,
    'p = get_buy_price(Resource.Bones, 2)\nprint(market_buy(Resource.Bones, 2, p))\nprint(market_sell(Resource.Gelatin, 5, 1))',
  );
  await page.getByTestId('run').click();
  await base(page);
  await page.getByTestId('base-market').click();
  const history = page.getByTestId('base-market-panel');
  await expect(history).toContainText('Compra · 2 Ossos');
  await expect(history).toContainText('Venda · 5 Gelatina');
  await capture(page, 'mercado');
  await close(page);
  await tool(page, 'open-guild');
  await page.getByTestId('guild-run').click();
  await expect(page.getByTestId('adventurer-32')).toHaveAttribute('data-state', 'RUNNING');
  const pauseMs = await page.getByTestId('guild-pause').evaluate((button) => {
    const t0 = performance.now();
    return new Promise<number>((resolve) => {
      const observer = new MutationObserver(() => {
        if (!button.textContent?.includes('Retomar')) return;
        observer.disconnect();
        resolve(performance.now() - t0);
      });
      observer.observe(button, { childList: true, characterData: true, subtree: true });
      (button as HTMLButtonElement).click();
    });
  });
  console.log(`BASE09_PAUSE_MS ${pauseMs.toFixed(1)}`);
});

test('inspeciona as quinze instalações em uma base avançada', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const { fixture, ids } = seeded(
    FACILITY_IDS.filter((id) => id !== 'Headquarters'),
    true,
  );
  await open(page, fixture);
  await base(page);
  await expect(page.getByTestId('base-size')).toHaveText('12 × 12 · 15 instalações');
  await capture(page, 'base-avancada');
  for (const id of [
    'Blacksmith',
    'Alchemist',
    'Refinery',
    'ArcaneTower',
    'Warehouse',
    'Academy',
    'Sanctuary',
  ] as const) {
    await page.getByTestId(`facility-${ids.get(id)}`).click();
    await capture(page, id.toLowerCase());
  }
  await close(page);
  await page.getByTestId('open-tree').click();
  await page.getByTestId('tree-search').fill('base_');
  const factory = page.getByTestId('tech-base_industry');
  await factory.evaluate((node) => node.scrollIntoView({ block: 'center', inline: 'center' }));
  await expect(factory).toBeInViewport();
  await capture(page, 'arvore');
  await close(page);
  await tool(page, 'open-grimoire');
  await page.getByTestId('lesson-search').fill('base_');
  await page.getByTestId('lesson-base_logistics').click();
  await capture(page, 'grimorio');
});
