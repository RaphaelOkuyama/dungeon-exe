import { expect, test } from './fixtures';

test('bloqueia HTTP externo no contexto real de gameplay e registra a tentativa', async ({
  page,
  blockedRequests,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('menu-new')).toBeVisible();
  const url = 'https://offline-check.invalid/probe';
  const failed = page.waitForEvent('requestfailed', (request) => request.url() === url);

  expect(
    await page.evaluate(
      (target) =>
        fetch(target).then(
          () => true,
          () => false,
        ),
      url,
    ),
  ).toBe(false);
  expect((await failed).failure()?.errorText).toMatch(/ERR_BLOCKED_BY_CLIENT/);
  expect(blockedRequests).toEqual([{ method: 'GET', url }]);
});
