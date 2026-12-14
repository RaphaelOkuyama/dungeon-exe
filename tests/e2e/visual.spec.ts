import { tool, inspectTab } from './hud';
import { expect, test, type Page } from './fixtures';

/** Evidência visual: grava capturas em docs/screenshots e confere o que está na tela. */
const OUT = 'docs/screenshots';

const SAVE = {
  id: 'vis',
  name: 'Visual',
  saveVersion: 1,
  language: 'python',
  updatedAt: 1_700_000_000_000,
  code: 'while True:\n    attack()\n    collect()\n',
  settings: { defaultSpeed: 8, autosave: false },
  world: {
    seed: 5,
    rng: 99,
    tick: 9000,
    level: 8,
    xp: 0,
    coins: 9000,
    jelly: 900,
    techs: ['attack', 'collect', 'while'],
    introDone: true,
    slime: { alive: true, hp: 10, respawnAt: 0, variant: 0.3 },
    loot: { coins: 0, jelly: 0 },
  },
};

async function setCode(page: Page, code: string) {
  await page.evaluate((c) => navigator.clipboard.writeText(c), code);
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+V');
}

test('capturas: arenas, árvore, grimório, variáveis', async ({ page, context }) => {
  test.setTimeout(180_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.evaluate(
    (r) =>
      new Promise<void>((res) => {
        const q = indexedDB.open('dungeon-exe');
        q.onupgradeneeded = () => {
          q.result.createObjectStore('campaigns', { keyPath: 'id' });
          q.result.createObjectStore('kv');
        };
        q.onsuccess = () => {
          const t = q.result.transaction('campaigns', 'readwrite');
          t.objectStore('campaigns').put(r);
          t.oncomplete = () => {
            q.result.close();
            res();
          };
        };
      }),
    SAVE,
  );
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await page.getByTestId('open-tree').click();
  await page.screenshot({ path: `${OUT}/01-arvore-inicial.png` });
  for (const id of [
    'enemy_sense',
    'if',
    'movement',
    'arena2',
    'variables',
    'compare',
    'for_range',
    'math',
    'pos_sense',
    'arena3',
  ]) {
    await page.getByTestId('tech-' + id).click();
    await page.getByTestId(`buy-${id}`).click();
  }
  await page.getByTestId('tree-search').fill('arena');
  await page.screenshot({ path: `${OUT}/02-arvore-busca-arena.png` });
  await page.getByTestId('close-modal').click();

  await page.getByTestId('open-tools').click();
  await page.getByTestId('toggle-coords').check();
  await page.keyboard.press('Escape');
  await setCode(
    page,
    [
      'while True:',
      '    for y in range(3):',
      '        for x in range(3):',
      '            if enemy_nearby():',
      '                attack()',
      '            move(East)',
      '        move(North)',
      '',
    ].join('\n'),
  );
  await page.getByTestId('run').click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/03-arena-3x3-patrulha.png` });
  await expect(page.getByTestId('arena-pos')).toContainText('3×3');
  await page.getByTestId('pause').click();
  await inspectTab(page, 'vars');
  await page.screenshot({ path: `${OUT}/04-variaveis-pausa.png` });
  await page.getByTestId('stop').click();

  await page.getByTestId('open-tree').click();
  for (const id of [
    'functions',
    'params',
    'returns',
    'arena4',
    'lists',
    'tuples',
    'dicts',
    'sets',
    'arena5',
    'arena8',
  ]) {
    await page.getByTestId('tech-' + id).click();
    await page.getByTestId(`buy-${id}`).click();
  }
  await page.getByTestId('tree-search').fill('');
  await page.screenshot({ path: `${OUT}/05-arvore-completa.png` });
  await page.getByTestId('close-modal').click();
  await expect(page.getByTestId('arena-pos')).toContainText('8×8');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/06-arena-8x8-expansao.png` });

  await tool(page, 'open-grimoire');
  await page.getByTestId('lesson-functions').click();
  await page.screenshot({ path: `${OUT}/07-grimorio-funcoes.png` });
  await page.getByTestId('run-demo').click();
  await expect(page.getByTestId('demo-result')).toBeVisible();
  await page.getByTestId('close-modal').click();

  await setCode(
    page,
    'def work():\n    if enemy_nearby():\n        attack()\n    if can_collect():\n        collect()\n\nwhile True:\n    for y in range(8):\n        for x in range(8):\n            work()\n            move(East)\n        move(North)\n',
  );
  await page.getByTestId('speed-16').click();
  await page.getByTestId('run').click();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${OUT}/08-arena-8x8-patrulha-modular.png` });
});
