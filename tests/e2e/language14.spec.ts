import { tool } from './hud';
import { expect, test } from './fixtures';
import { CAMPAIGN_BOSSES, generateValid } from '../../packages/engine/src/index';
import { ALL, open, runToEnd, save3, saveCurrent } from './helpers';

test('cria um Guerreiro Python e apresenta as quatro linguagens planejadas sem controles de seleção', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('menu-new').click();
  await expect(page.getByTestId('campaign-language')).toHaveText('Python · Guerreiro');
  await page.getByText('Linguagens planejadas').click();
  const planned = page.getByRole('list', { name: 'Linguagens planejadas' });
  await expect(planned.getByRole('listitem')).toHaveCount(4);
  await expect(planned.getByText(/Go.*indisponível/)).toBeVisible();
  await expect(planned.getByRole('button')).toHaveCount(0);
  await page.getByTestId('campaign-name').fill('Guarda da fronteira');
  await page.getByTestId('campaign-create').click();
  await expect(page.getByTestId('campaign-identity')).toHaveAttribute('data-language', 'python');
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'python');
  await runToEnd(page);
});

test('migra um save sem linguagem e bloqueia a restauração de uma revisão incompatível', async ({ page }) => {
  const legacy: Partial<ReturnType<typeof save3>> = save3({ techs: ALL, code: 'attack()' });
  delete legacy.language;
  await open(page, legacy);
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'python');
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const db = indexedDB.open('dungeon-exe');
        db.onsuccess = () => {
          const transaction = db.result.transaction(['scripts', 'revisions'], 'readwrite');
          transaction.objectStore('scripts').put({
            id: 'estranho',
            name: 'Rascunho externo',
            language: 'javascript',
            head: 'rev',
            updatedAt: 1,
          });
          transaction.objectStore('revisions').put({
            id: 'rev',
            script: 'estranho',
            language: 'javascript',
            hash: '12345678',
            code: 'collect()',
            note: '',
            at: 1,
            parent: null,
          });
          transaction.oncomplete = () => {
            db.result.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
        db.onerror = () => reject(db.error);
      }),
  );
  await tool(page, 'open-library');
  await page.getByRole('button', { name: 'Rascunho externo' }).click();
  await expect(page.getByTestId('lib-restore')).toBeDisabled();
  await page.getByTestId('lib-name').fill('Patrulha Python');
  await page.getByTestId('lib-save-new').click();
  await expect(page.getByText('Python', { exact: true })).toBeVisible();
  await expect(page.getByTestId('lib-restore')).toBeEnabled();
});

test('recusa manifesto de outra linguagem e abre New Game+ com o mesmo editor', async ({ page }) => {
  const save = saveCurrent({ techs: ALL, coins: 500, id: 'legado14' });
  const site = generateValid('crypt', 'crypt', 7).site!;
  site.completed = 1;
  save.world.dun.sites['crypt'] = site;
  for (const id of CAMPAIGN_BOSSES)
    save.world.encMeta.done[id] = {
      state: 'VICTORY',
      wins: 1,
      defeats: 0,
      claimed: true,
      best: null,
      last: null,
    };
  await open(page, save);
  await tool(page, 'open-endgame');
  await page.getByTestId('endgame-conclude').click();
  await expect(page.getByText('Passagem aberta')).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'Seções do Portal' });
  await tabs.getByRole('button', { name: 'Gênesis' }).click();
  const input = page.getByTestId('genesis-manifest');
  const text = await input.inputValue();
  await input.fill(text.replace('"python"', '"javascript"'));
  await page.getByTestId('genesis-practice').click();
  await expect(page.getByRole('status').filter({ hasText: /incompatível/ })).toBeVisible();
  await input.fill(text);
  await page.getByTestId('genesis-practice').click();
  await expect(page.getByTestId('genesis-result')).toContainText('Modalidade aprovada');
  await tabs.getByRole('button', { name: 'Legado' }).click();
  await page.getByTestId('new-game-plus').click();
  await expect(page.getByTestId('campaign-identity')).toContainText('NG+');
  await expect(page.getByTestId('campaign-identity')).toHaveAttribute('data-language', 'python');
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'python');
});
