import { tool } from './hud';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from './fixtures';
import type { WorldState } from '../../packages/engine/src/index';
import { FINAL_EXAMPLES } from '../../apps/game/src/education/catalog';
import { newCampaign } from '../../apps/game/src/persistence/db';
import { DEFAULT_SETTINGS, EDU_SAVE_VERSION } from '../../apps/game/src/persistence/schema';
import { ALL, num, open, runToEnd, save3, setCode } from './helpers';

const academy = async (page: Page) => {
  await tool(page, 'open-academy');
  await expect(page.getByTestId('academy')).toBeVisible();
};
const sections = (page: Page) => page.getByRole('navigation', { name: 'Seções da Academia' });
const close = (page: Page) => page.getByTestId('close-modal').click();
const select = (page: Page, name: string) =>
  sections(page).getByRole('button', { name, exact: true }).click();
const shot = (page: Page, label: string) =>
  page.screenshot({ path: 'docs/screenshots/12-' + label + '.png', animations: 'disabled' });
const exercise = (page: Page) => page.getByTestId('academy-code-0');
const report = (page: Page) => page.getByTestId('academy-report');
const valid = 'def meu_dobro(x):\n    return x * 2';

test.beforeEach(async ({ page, context }) => {
  page.setDefaultTimeout(15_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('campanha nova na seed 7 aprende Academia e salva o primeiro andar com recompensa única', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(
    page,
    newCampaign('Aprendiz legítimo', { ...DEFAULT_SETTINGS, defaultSpeed: 16, autosave: false }, 7),
  );
  await expect(page.getByTestId('open-academy')).toHaveCount(0);
  const buy = async (tech: string) => {
    await page.getByTestId('open-tree').click();
    await page.getByTestId('tree-search').fill(tech === 'arcane_academy' ? 'Academia Arcana' : tech);
    await page.getByTestId('buy-' + tech).click();
    await close(page);
  };
  await runToEnd(page);
  await buy('collect');
  await setCode(page, Array.from({ length: 12 }, () => 'attack()\ncollect()').join('\n'));
  await runToEnd(page);
  await buy('while');
  if ((await num(page, 'coins')) < 3) {
    await setCode(page, Array.from({ length: 8 }, () => 'attack()\ncollect()').join('\n'));
    await runToEnd(page);
  }
  await buy('arcane_academy');
  const coins = await num(page, 'coins');
  await academy(page);
  await expect(page.getByRole('heading', { name: 'Academia Arcana' })).toBeVisible();
  await shot(page, '1366-academia');
  await select(page, 'Torre');
  await expect(page.getByTestId('academy-tower')).toContainText('0/30');
  await page.getByTestId('contract-prova-engenharia').click();
  await expect(page.getByText('Conclua o andar 29 para desbloquear.')).toBeVisible();
  await shot(page, '1366-prova-integrada');
  await page.getByTestId('contract-dobro').click();
  await exercise(page).fill(valid);
  await page.getByTestId('academy-practice').click();
  await expect(report(page)).toContainText('Aprovado');
  await expect(page.getByTestId('academy-hidden')).toHaveCount(0);
  expect(await num(page, 'coins')).toBe(coins);
  await report(page).scrollIntoViewIfNeeded();
  await shot(page, '1366-caso-publico');
  await page.getByTestId('academy-submit').click();
  await expect(page.getByTestId('academy-hidden')).toContainText('3/3 aprovados');
  await expect(report(page)).toContainText('Ouro');
  await expect(page.getByTestId('academy-tower')).toContainText('1/30');
  const paid = await num(page, 'coins');
  expect(paid).toBeGreaterThan(coins);
  await page.getByTestId('academy-submit').click();
  await expect(report(page)).toContainText('0 moedas creditadas');
  expect(await num(page, 'coins')).toBe(paid);
  await report(page).scrollIntoViewIfNeeded();
  await shot(page, '1366-torre-medalha');
  await close(page);
  await tool(page, 'menu');
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await academy(page);
  await select(page, 'Torre');
  await expect(page.getByTestId('academy-tower')).toContainText('1/30');
  await expect(page.getByTestId('contract-dobro')).toContainText('Ouro');
  expect(await num(page, 'coins')).toBe(paid);
});

test('trilha, exemplo executável, Mentor, histórico e comparação em campanha antiga', async ({ page }) => {
  await open(page, save3({ id: 'legado-12', techs: ALL, coins: 150 }));
  await academy(page);
  await page.getByRole('combobox', { name: 'Trilha', exact: true }).selectOption('2');
  await page.getByRole('combobox', { name: 'Lição', exact: true }).selectOption('1');
  await page.getByRole('button', { name: 'Exercício', exact: true }).click();
  await shot(page, '1440-trilha-exercicio');
  await page.getByRole('button', { name: 'Executar exemplo no Laboratório' }).click();
  await expect(page.getByTestId('lab-academy')).toBeVisible();
  await page.getByTestId('lab-record').click();
  await expect(page.getByTestId('lab-summary')).toContainText('COMPLETED');
  await shot(page, '1440-laboratorio-exemplo');
  await page.getByTestId('lab-close').click();
  await select(page, 'Contratos');
  await page.getByTestId('contract-dobro').click();
  await exercise(page).fill('def fixo(n):\n    return 8');
  await page.getByTestId('academy-submit').click();
  await expect(report(page)).toContainText('Aprovado em parte');
  await expect(page.getByTestId('academy-hidden')).toContainText('0/3 aprovados');
  await expect(report(page)).not.toContainText('36263');
  for (let i = 1; i <= 5; i++) await page.getByRole('button', { name: 'Pedir dica ' + i + '/5' }).click();
  await expect(page.getByText('Exemplo comentado')).toBeVisible();
  await page.getByText('Exemplo comentado').scrollIntoViewIfNeeded();
  await shot(page, '1440-mentor-reprovacao');
  await exercise(page).fill(valid);
  await page.getByTestId('academy-submit').click();
  await expect(report(page)).toContainText('Ouro');
  await page.getByRole('combobox', { name: 'Comparar métricas' }).selectOption('1');
  await expect(report(page)).toContainText('Versão #1');
  await report(page).scrollIntoViewIfNeeded();
  await shot(page, '1440-comparacao');
  await page.getByRole('combobox', { name: 'Histórico' }).selectOption('1');
  await page.getByRole('button', { name: 'Restaurar no editor' }).click();
  await expect(exercise(page)).toHaveValue('def fixo(n):\n    return 8');
  await select(page, 'Competências');
  await expect(page.getByRole('region', { name: 'Competências' })).toContainText('Consolidada');
  await shot(page, '1440-competencias');
});

test('leva o caso isolado ao Laboratório e protege a campanha durante erro e execução longa', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await open(page, save3({ id: 'minijogos-12', techs: ALL, coins: 150 }));
  await academy(page);
  await select(page, 'Contratos');
  await page.getByTestId('contract-desafio-mirrors').click();
  await expect(page.getByRole('heading', { name: 'Feixe refletido' })).toBeVisible();
  await shot(page, '1920-contrato-avancado');
  await page.getByTestId('contract-dobro').click();
  await exercise(page).fill(valid);
  const coins = await num(page, 'coins');
  await page.getByRole('button', { name: 'Depurar no Laboratório' }).click();
  await expect(page.getByTestId('lab-scenario')).toHaveValue('collections');
  await page.getByTestId('lab-record').click();
  await expect(page.getByTestId('lab-summary')).toContainText('retorno público');
  await shot(page, '1920-laboratorio-publico');
  await page.getByTestId('lab-close').click();
  expect(await num(page, 'coins')).toBe(coins);
  await select(page, 'Contratos');
  await exercise(page).fill('def f(x):\n    return x // 0');
  await page.getByTestId('academy-submit').click();
  await expect(report(page)).toContainText('Erro no código');
  await shot(page, '1920-erro-publico');
  await exercise(page).fill('def f(x):\n    while True:\n        pass');
  await page.getByTestId('academy-submit').click();
  const cancel = page.getByTestId('academy-cancel');
  // a avaliação pode terminar entre a checagem e o clique; o aviso abaixo é o que importa
  if (await cancel.isVisible()) await cancel.click({ timeout: 2_000 }).catch(() => undefined);
  await expect(academyNotice(page)).toBeVisible();
  expect(await num(page, 'coins')).toBe(coins);
});

function academyNotice(page: Page) {
  return page.getByText(/Avaliação cancelada|Limite de ticks|Limite de instruções/).first();
}

test('repete a prova integrada da jornada legítima, com três etapas e sem prêmio duplicado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const world: WorldState = JSON.parse(readFileSync('docs/benchmarks/journey-12-world.json', 'utf8'));
  await open(page, {
    ...newCampaign('Finalista da Torre', { ...DEFAULT_SETTINGS, autosave: false }, 7),
    world,
    saveVersion: EDU_SAVE_VERSION,
  });
  await academy(page);
  await select(page, 'Torre');
  await expect(page.getByTestId('academy-tower')).toContainText('30/30');
  await page.getByTestId('contract-prova-engenharia').click();
  await page.getByRole('combobox', { name: 'Casos públicos' }).selectOption('2');
  await expect(page.getByText('Limite de 350 instruções', { exact: false })).toBeVisible();
  await exercise(page).fill(FINAL_EXAMPLES[0]!);
  await page.getByTestId('academy-code-1').fill(FINAL_EXAMPLES[1]!);
  const coins = await num(page, 'coins');
  await page.getByTestId('academy-submit').click();
  await expect(report(page)).toContainText('0 moedas creditadas');
  await expect(page.getByTestId('academy-hidden')).toContainText('6/6 aprovados');
  await report(page).scrollIntoViewIfNeeded();
  await shot(page, '1920-prova-integrada-aprovada');
  expect(await num(page, 'coins')).toBe(coins);
});
