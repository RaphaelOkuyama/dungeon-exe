import { writeFileSync } from 'node:fs';
import { expect, test } from './fixtures';

/** Responsividade da UI durante execução contínua (8×8, 16x). Só roda com BENCH=<rótulo>. */
const LABEL = process.env['BENCH'];
test.skip(!LABEL, 'defina BENCH=<rótulo>');

const SAVE = {
  id: 'perf',
  name: 'Perf',
  saveVersion: 1,
  language: 'python',
  updatedAt: 1_700_000_000_000,
  code: 'while True:\n    attack()\n',
  settings: { defaultSpeed: 16, autosave: false },
  world: {
    seed: 1,
    rng: 1,
    tick: 0,
    level: 10,
    xp: 0,
    coins: 99999,
    jelly: 9999,
    techs: ['attack', 'collect', 'while'],
    introDone: true,
    slime: { alive: true, hp: 10, respawnAt: 0, variant: 0.3 },
    loot: { coins: 0, jelly: 0 },
  },
};
const CODE =
  'def work():\n    if enemy_nearby():\n        attack()\n    if can_collect():\n        collect()\n\nwhile True:\n    for y in range(8):\n        for x in range(8):\n            work()\n            move(East)\n        move(North)\n';

test('latência de controles com 8×8 a 16x', async ({ page, context }) => {
  test.setTimeout(120_000);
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
          t.oncomplete = () => (q.result.close(), res());
        };
      }),
    SAVE,
  );
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await page.getByTestId('open-tree').click();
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
    'functions',
    'arena4',
    'arena5',
    'arena8',
  ]) {
    await page.getByTestId('tech-' + id).click();
    await page.getByTestId(`buy-${id}`).click();
  }
  await page.getByTestId('close-modal').click();
  await page.evaluate((c) => navigator.clipboard.writeText(c), CODE);
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+V');
  await page.getByTestId('speed-16').click();
  await page.evaluate(() => {
    (window as never as { __long: number[] }).__long = [];
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => (window as never as { __long: number[] }).__long.push(e.duration)),
    ).observe({ entryTypes: ['longtask'] });
  });
  await page.getByTestId('run').click();
  await page.waitForTimeout(1500);
  const tick0 = Number((await page.getByTestId('tick').innerText()).replace(/\D/g, ''));
  const t0 = Date.now();
  await page.waitForTimeout(3000);
  const tick1 = Number((await page.getByTestId('tick').innerText()).replace(/\D/g, ''));
  const tickRate = (tick1 - tick0) / ((Date.now() - t0) / 1000);
  const lat: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = Date.now();
    await page.getByTestId('pause').click();
    await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'PAUSED');
    lat.push(Date.now() - a);
    await page.getByTestId('run').click();
    await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'RUNNING');
  }
  const long = await page.evaluate(() => (window as never as { __long: number[] }).__long);
  const out = {
    label: LABEL,
    method: 'Chromium headless (Playwright), arena 8×8, patrulha modular, velocidade 16x, 5 pausas',
    displayedTicksPerSec: Math.round(tickRate),
    pauseLatencyMs: { min: Math.min(...lat), max: Math.max(...lat), all: lat },
    longTasksOver50ms: long.length,
    longestTaskMs: long.length ? Math.round(Math.max(...long)) : 0,
  };
  writeFileSync(`docs/benchmarks/ui-${LABEL}.json`, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out));
});
