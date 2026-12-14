import { tool } from './hud';
import { expect, test, type Page } from './fixtures';
import { GuildSession } from '../../apps/game/src/runtime/guildSession';
import { GUILD_SAVE_VERSION } from '../../apps/game/src/persistence/schema';
import { ALL, num, open, save3, saveCurrent, setCode } from './helpers';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

const guild = (p: Page) => tool(p, 'open-guild');
const close = (p: Page) => p.getByTestId('close-modal').click();
const focus = (p: Page, id: number) => p.getByTestId(`select-adventurer-${id}`).click();
const shot = (p: Page, name: string) =>
  p.screenshot({ path: `docs/screenshots/08-${name}.png`, animations: 'disabled' });

test('migra, recruta, executa scripts privados, pausa e restaura a guilda', async ({ page }) => {
  await open(page, save3({ techs: ALL, n: 4, coins: 1_000, code: 'pass' }));
  await guild(page);
  await page.getByLabel('Novo aventureiro').fill('Bia');
  await page.getByTestId('guild-recruit').click();
  await expect(page.getByTestId('guild-capacity')).toContainText('2/32');
  await focus(page, 2);
  const second = 'wait(40)\nprint(wait_message(600))\nmove(East)\nwhile True:\n    attack()\n    collect()';
  await setCode(page, second);
  await guild(page);
  await focus(page, 1);
  await setCode(page, 'send_message(2, "seu setor")\nwhile True:\n    attack()\n    collect()');
  await guild(page);
  await page.getByTestId('guild-run').click();
  await expect(page.getByTestId('adventurer-2')).toHaveAttribute('data-state', 'RUNNING');
  await focus(page, 2);
  await expect(page.getByTestId('console')).toContainText('seu setor');
  await shot(page, 'editor-console');
  await page.getByTestId('pause').click();
  await guild(page);
  await expect(page.getByTestId('adventurer-1')).toHaveAttribute('data-state', 'RUNNING');
  await expect(page.getByTestId('adventurer-2')).toHaveAttribute('data-state', 'PAUSED');
  await page.getByTestId('guild-pause').click();
  await expect(page.getByTestId('guild-pause')).toHaveText('Retomar mundo');
  await shot(page, '2-aventureiros');
  await close(page);
  const frozen = await num(page, 'tick');
  await expect.poll(() => num(page, 'tick'), { timeout: 500 }).toBe(frozen);
  await tool(page, 'menu');
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await guild(page);
  await expect(page.getByTestId('adventurer-2')).toHaveAttribute('data-state', 'IDLE');
  await focus(page, 2);
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('wait_message');
});

function fixture(count: number, one: string, two: string) {
  const base = saveCurrent({
    techs: ALL,
    n: 8,
    level: 10,
    coins: 40_000,
    res: { jelly: 2_000, bones: 500, crystals: 500 },
    code: one,
  });
  const s = new GuildSession(base.world, base.name);
  for (let id = 2; id <= count; id++) {
    expect(s.recruit(`Equipe ${id}`)).toBe(true);
    s.setCode(id, id === 2 ? two : 'while True:\n    wait(100)');
  }
  return { ...base, saveVersion: GUILD_SAVE_VERSION, world: s.world.state };
}

test('mostra reservas, tarefas e espera circular de scripts reais', async ({ page }) => {
  const one =
    'reserve_resource(Resource.Gelatin, 10, 9000)\nsend_message(2, "pedido")\nenqueue_task("produção", 9)\nacquire_lock("A", 5000)\nwait(100)\nacquire_lock("B", 7000)';
  const two = 'acquire_lock("B", 5000)\nwait(100)\nacquire_lock("A", 7000)';
  const base = fixture(2, one, two);
  base.settings.defaultSpeed = 1;
  await open(page, base);
  await guild(page);
  await page.getByTestId('guild-run').click();
  await expect(page.getByTestId('guild-deadlock')).toBeVisible();
  await page.getByTestId('guild-services').locator('summary').click();
  await expect(page.getByTestId('guild-reservations')).toContainText('ACTIVE');
  await expect(page.getByTestId('guild-messages')).toContainText('Disponível');
  await expect(page.getByTestId('guild-locks')).toContainText('1/1');
  await expect(page.getByTestId('guild-tasks')).toContainText('PENDING');
  await shot(page, 'coordenacao');
  await page.getByTestId('guild-stop').click();
  await expect(page.getByTestId('guild-deadlock')).toHaveCount(0);
});

test('um timeout e um erro preservam a execução do membro que reservou o material', async ({ page }) => {
  const base = fixture(
    2,
    'reserve_resource(Resource.Crystals, 10, 1600)\nwait(120)\nprint(craft(Recipe.ArcaneStaff))\nenqueue_task("oficina", 1)\ntask = claim_task("oficina")\ncomplete_task(task[0])\nwhile True:\n    wait(50)',
    'wait(35)\nprint(craft(Recipe.ArcaneStaff))\nprint(wait_message(25))\nprint(1 / 0)',
  );
  base.world.crystals = 10;
  await open(page, base);
  await guild(page);
  await page.getByTestId('guild-run').click();
  await expect(page.getByTestId('adventurer-2')).toHaveAttribute('data-state', 'ERROR');
  await expect(page.getByTestId('adventurer-1')).toHaveAttribute('data-state', 'RUNNING');
  await page.getByTestId('guild-services').locator('summary').click();
  await expect(page.getByTestId('guild-tasks')).toContainText('COMPLETED');
  await expect(page.getByTestId('guild-reservations')).toContainText('CONSUMED');
  await close(page);
  await expect(page.getByTestId('console')).toContainText('[Equipe 2] False');
  await expect(page.getByTestId('console')).toContainText('[Equipe 2] None');
  await expect(page.getByTestId('console')).toContainText('[Herói 03] True');
  await expect.poll(() => num(page, 'crystals')).toBe(0);
});

test('observa expedições simultâneas e combate no mesmo encontro', async ({ page }) => {
  const base = fixture(
    2,
    'enter_dungeon(Dungeon.Crypt)\nwhile True:\n    wait(100)',
    'enter_dungeon(Dungeon.Crystal)\nwhile True:\n    wait(100)',
  );
  base.world.guild!.members[0]!.level = 10;
  await open(page, base);
  await guild(page);
  await page.getByTestId('guild-run').click();
  await expect(page.getByTestId('adventurer-1')).toContainText('crypt');
  await expect(page.getByTestId('adventurer-2')).toContainText('crystal');
  await shot(page, 'expedicoes');
  await page.getByTestId('guild-stop').click();
  await focus(page, 1);
  await setCode(page, 'leave_dungeon()\nenter_encounter(Encounter.Skirmish)\nwhile True:\n    wait(100)');
  await guild(page);
  await focus(page, 2);
  await setCode(
    page,
    'leave_dungeon()\nwait(100)\njoin_ally_encounter(1)\nprint(get_allies())\nwhile True:\n    wait(100)',
  );
  await guild(page);
  await page.getByTestId('guild-run').click();
  await expect(page.getByTestId('adventurer-1')).toContainText('skirmish');
  await expect(page.getByTestId('adventurer-2')).toContainText('skirmish');
  await focus(page, 1);
  await expect(page.getByTestId('console')).toContainText('[Equipe 2] [1]');
  await shot(page, 'combate-em-equipe');
  await page.getByTestId('open-tree').click();
  await page.getByTestId('tree-search').fill('guild_');
  const sync = page.getByTestId('tech-guild_sync');
  await sync.evaluate((node) => node.scrollIntoView({ block: 'center', inline: 'center' }));
  await expect(sync).toBeInViewport();
  await shot(page, 'arvore');
  await close(page);
  await tool(page, 'open-grimoire');
  await page.getByTestId('lesson-search').fill('guild_');
  await page.getByTestId('lesson-guild_sync').click();
  await shot(page, 'grimorio');
});

for (const [count, width, height] of [
  [4, 1366, 768],
  [8, 1440, 860],
  [16, 1920, 1080],
  [32, 1366, 768],
] as const) {
  test(`acompanha ${count} agentes em ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(
      page,
      fixture(
        count,
        'while True:\n    attack()\n    collect()',
        'move(East)\nwhile True:\n    attack()\n    collect()',
      ),
    );
    await guild(page);
    await expect(page.getByTestId('guild-capacity')).toContainText(`${count}/32`);
    await page.getByTestId('guild-run').click();
    await expect(page.getByTestId(`adventurer-${count}`)).toHaveAttribute('data-state', 'RUNNING');
    await shot(page, `${count}-aventureiros`);
    if (count === 32) {
      const observed = await page.getByTestId('guild-pause').evaluate(async (button) => {
        const start = performance.now();
        const acknowledged = new Promise<number>((resolve) => {
          const observer = new MutationObserver(() => {
            if (!button.textContent?.includes('Retomar')) return;
            observer.disconnect();
            resolve(performance.now() - start);
          });
          observer.observe(button, { childList: true, characterData: true, subtree: true });
        });
        (button as HTMLButtonElement).click();
        return acknowledged;
      });
      console.log(`GUILD08_PAUSE_MS ${observed.toFixed(1)}`);
      await page.getByTestId('adventurer-32').scrollIntoViewIfNeeded();
      await shot(page, '32-fim-da-lista');
    }
    await close(page);
    if (count === 32) {
      const duration = await page.getByTestId('save').evaluate(async (button) => {
        const stamp = document.querySelector('[data-testid="saved-at"]')!;
        const started = performance.now();
        const written = new Promise<number>((resolve) => {
          const observer = new MutationObserver(() => {
            observer.disconnect();
            resolve(performance.now() - started);
          });
          observer.observe(stamp, { childList: true, characterData: true, subtree: true });
        });
        (button as HTMLButtonElement).click();
        return written;
      });
      console.log(`GUILD08_SAVE_MS ${duration.toFixed(1)}`);
      await guild(page);
      await page.getByTestId('guild-pause').click();
      await close(page);
    }
    const start = await num(page, 'tick');
    await expect.poll(() => num(page, 'tick')).toBeGreaterThan(start);
    if (count === 4) await shot(page, 'producao-simultanea');
  });
}
