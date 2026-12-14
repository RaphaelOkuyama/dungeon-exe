import type { Page } from './fixtures';

export async function tool(page: Page, id: string) {
  const button = page.getByTestId(id);
  if (!(await button.isVisible())) await page.getByTestId('open-tools').click();
  await button.click();
}

export async function inspectTab(page: Page, id: string) {
  const tab = page.getByTestId('tab-' + id);
  if (!(await tab.isVisible())) await page.getByTestId('missions').click();
  await tab.click();
}
