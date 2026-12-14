import { inspectTab } from './hud';
import { parseSave } from '../../apps/game/src/persistence/schema';
import { expect, type Page } from '@playwright/test';
import { TECHS } from '../../packages/engine/src/tech';
import { codeHash } from '../../packages/scripting/src/runtime';

export const ALL = TECHS.map((t) => t.id);
export const num = async (page: Page, id: string) =>
  Number((await page.getByTestId(id).innerText()).replace(/\D/g, ''));
export const state = (page: Page) => page.getByTestId('run-state').getAttribute('data-state');

export async function setCode(page: Page, code: string) {
  const lf = code.replaceAll('\r\n', '\n');
  const hashes = [codeHash(lf), codeHash(lf.replaceAll('\n', '\r\n'))];
  const expected = new RegExp(`^(?:${hashes.join('|')})$`);
  const editor = page.getByTestId('editor');
  await expect(async () => {
    if (expected.test((await editor.getAttribute('data-source-hash')) ?? '')) return;
    await editor.locator('.view-lines').click();
    await page.keyboard.press('Control+A');
    await page.evaluate((source) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', source);
      document.activeElement?.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
      );
    }, code);
    await expect(editor).toHaveAttribute('data-source-hash', expected, { timeout: 900 });
  }).toPass({ timeout: 8000 });
}
export async function runToEnd(page: Page, timeout = 60_000) {
  const t0 = await num(page, 'tick');
  await page.getByTestId('run').click();
  await expect
    .poll(
      () =>
        page.evaluate((before) => {
          const status = document.querySelector('[data-testid="run-state"]')?.getAttribute('data-state');
          const tick = Number(
            document.querySelector('[data-testid="tick"]')?.textContent?.replace(/\D/g, ''),
          );
          return (status === 'COMPLETED' || status === 'ERROR') && tick > before;
        }, t0),
      { timeout },
    )
    .toBe(true);
  expect(await state(page)).toBe('COMPLETED');
}

export async function objective(page: Page, id: string) {
  await inspectTab(page, 'goals');
  await expect(page.getByTestId(`objective-${id}`)).toHaveClass(/done/);
}

export const emptyLoot = { coins: 0, jelly: 0, bones: 0, crystals: 0, cores: 0, energy: 0, runes: 0 };
export function save3(opts: {
  n?: number;
  techs?: string[];
  res?: Record<string, number>;
  coins?: number;
  level?: number;
  code?: string;
  id?: string;
}) {
  const n = opts.n ?? 1;
  return {
    id: opts.id ?? 'e2e-03',
    name: 'Herói 03',
    saveVersion: 3,
    language: 'python',
    updatedAt: Date.now(),
    code: opts.code ?? 'pass\n',
    settings: { defaultSpeed: 16, autosave: false },
    world: {
      seed: 5,
      rng: 123456,
      tick: 0,
      level: opts.level ?? 10,
      xp: 0,
      coins: opts.coins ?? 0,
      jelly: 100,
      bones: 0,
      crystals: 0,
      cores: 0,
      energy: 0,
      runes: 0,
      ...opts.res,
      techs: opts.techs ?? ALL,
      introDone: true,
      w: n,
      h: n,
      x: 0,
      y: 0,
      objectives: [],
      nextId: 1,
      fusions: [],
      cells: Array.from({ length: n * n }, () => ({
        alive: true,
        hp: 10,
        respawnAt: 0,
        variant: 0.5,
        loot: { ...emptyLoot },
        surface: 'stone',
        mode: 'slime',
        mon: null,
      })),
    },
  };
}
/** Fixture na versão atual: save3 migrado pelo código real do jogo + essência (v3 não tinha essência; v4+ a preserva). */
export function saveCurrent(opts: Parameters<typeof save3>[0] & { essence?: number }) {
  const r = parseSave(save3(opts));
  if (!r.ok) throw new Error(r.error);
  return { ...r.save, world: { ...r.save.world, essence: opts.essence ?? 0 } };
}
export async function seed(page: Page, raw: object) {
  await page.evaluate(
    (r) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('dungeon-exe');
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('campaigns'))
            req.result.createObjectStore('campaigns', { keyPath: 'id' });
          if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv');
        };
        req.onsuccess = () => {
          const t = req.result.transaction('campaigns', 'readwrite');
          t.objectStore('campaigns').put(r);
          t.oncomplete = () => {
            req.result.close();
            resolve();
          };
          t.onerror = () => reject(t.error);
        };
        req.onerror = () => reject(req.error);
      }),
    raw,
  );
}
export async function open(page: Page, raw: object) {
  await page.goto('/');
  await seed(page, raw);
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
}
export const L = (...l: string[]) => l.join('\n');
export const fill2x2 = (kind: string, extra = '') =>
  L(
    'for y in range(2):',
    '    for x in range(2):',
    '        clear_tile()',
    '        prepare_circle()',
    `        summon(Enemy.${kind})`,
    '        move(East)',
    '    move(North)',
    extra,
  );
