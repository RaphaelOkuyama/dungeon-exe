import { tool, inspectTab } from './hud';
import { expect, test, type Page } from './fixtures';
import { CAMPAIGN_BOSSES, generateValid } from '../../packages/engine/src/index';
import { javaSource } from '../../packages/scripting/src/index';
import { javaEndgameProgram } from '../../apps/game/src/balance/javaBosses';
import { ALL, open, runToEnd, saveCurrent, setCode } from './helpers';

/**
 * Campanha Java na interface. `14.2-paladino-*` vem de uma campanha criada do zero neste teste; `14.2-fixture-*` usa
 * save preparado. A jornada integral legítima é `session.journeyJavaScript.test.ts` com JOURNEY_JAVA=1.
 */
const SIZES = [
  [1366, 768],
  [1440, 860],
  [1920, 1080],
] as const;
const shots = async (page: Page, name: string) => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.screenshot({
      path: `docs/screenshots/14.2-${name}-${width}x${height}.png`,
      animations: 'disabled',
    });
  }
};
const java = (save: object) => ({ ...save, language: 'java' });

test('cria o Paladino, compra a coleta, salva e reabre a campanha Java', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-new').click();
  await page.getByRole('radio', { name: /Paladino/ }).check();
  await expect(page.getByTestId('campaign-language')).toHaveText('Java · Paladino');
  await page.getByTestId('campaign-name').fill('Paladino da Aurora');
  await shots(page, 'criacao');
  await page.getByTestId('campaign-create').click();
  await expect(page.getByTestId('campaign-identity')).toHaveAttribute('data-language', 'java');
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'java');
  await runToEnd(page);
  await page.getByTestId('open-tree').click();
  await page.getByTestId('tree-search').fill('collect');
  await page.getByTestId('buy-collect').click();
  await page.getByTestId('close-modal').click();
  await setCode(page, javaSource('        attack();\n        collect();'));
  await runToEnd(page);
  await tool(page, 'save');
  await expect(page.getByTestId('save')).toHaveText('Salvo');
  await shots(page, 'paladino');
  await page.reload();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'java');
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('collect');
});

test('campanhas das três linguagens convivem e cada editor abre a própria', async ({ page }) => {
  for (const [name, role, language] of [
    ['Bruna', /Guerreiro/, 'python'],
    ['Cauã', /Assassino/, 'javascript'],
    ['Duda', /Paladino/, 'java'],
  ] as const) {
    await page.goto('/');
    await page.getByTestId('menu-new').click();
    await page.getByRole('radio', { name: role }).check();
    await page.getByTestId('campaign-name').fill(name);
    await page.getByTestId('campaign-create').click();
    await expect(page.getByTestId('editor')).toHaveAttribute('data-language', language);
    await tool(page, 'save');
    await expect(page.getByTestId('save')).toHaveText('Salvo');
  }
  await page.goto('/');
  await page.getByTestId('menu-load').click();
  await expect(page.getByTestId('save-load')).toHaveCount(3);
  for (const language of ['Python', 'JavaScript', 'Java'])
    await expect(page.getByText(new RegExp(`^${language} · Nível`))).toBeVisible();
  await shots(page, 'saves');
});

test('registra replay e avalia código Java sem converter o script', async ({ page }) => {
  await open(
    page,
    java(saveCurrent({ techs: ALL, coins: 150, code: javaSource('attack();\ncollect();'), id: 'tool-java' })),
  );
  await tool(page, 'open-lab');
  await page.getByTestId('lab-tab-replay').click();
  await page.getByTestId('lab-record').click();
  await page.getByTestId('lab-verify').click();
  await expect(page.getByText(/Reprodução fiel/i)).toBeVisible();
  await page.getByTestId('lab-close').click();
  await tool(page, 'open-academy');
  await page
    .getByRole('navigation', { name: 'Seções da Academia' })
    .getByRole('button', { name: 'Contratos', exact: true })
    .click();
  await page.getByTestId('contract-dobro').click();
  await expect(page.getByTestId('academy-code-0')).toHaveValue(/public class Main/);
  await page
    .getByTestId('academy-code-0')
    .fill('public class Main {\n    static int resolver(int n) { return n * 2; }\n}');
  await page.getByTestId('academy-submit').click();
  await expect(page.getByTestId('academy-report')).toContainText('Java');
  await expect(page.getByTestId('academy-hidden')).toContainText('3/3 aprovados');
  await shots(page, 'fixture-academia-java');
});

const JAVA_FARM = [
  'import static dungeon.Game.*;',
  'public class Main {',
  '    static int ciclo(int n) {',
  '        int total = n * 2;',
  '        attack();',
  '        collect();',
  '        return total;',
  '    }',
  '    static void test_ciclo() { assert_true(ciclo(2) == 4); }',
  '    public static void main(String[] args) {',
  '        int r = 0;',
  '        for (int i = 0; i < 3; i++) r = ciclo(i);',
  '    }',
  '}',
].join('\n');

async function gutter(page: Page, line: number) {
  // O terminal se reposiciona no evento `resize` (React); espere o quadro seguinte para não medir a posição antiga.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done)))),
  );
  const n = page.locator('.monaco-editor .line-numbers', { hasText: new RegExp(`^${line}$`) }).first();
  const box = (await n.boundingBox())!;
  const margin = (await page.locator('.monaco-editor .glyph-margin').first().boundingBox())!;
  await page.mouse.click(margin.x + margin.width / 2, box.y + box.height / 2);
}

test('depura, observa, perfila, testa e explica erros de compilação Java', async ({ page }) => {
  await open(page, java(saveCurrent({ techs: ALL, n: 2, code: JAVA_FARM, id: 'dbg-java' })));
  await page.getByTestId('speed-1').click();
  await inspectTab(page, 'dev');
  await gutter(page, 5);
  await page.getByTestId('prof-toggle').check();
  await page.getByTestId('run').click();
  await expect.poll(() => page.getByTestId('run-state').getAttribute('data-state')).toBe('PAUSED');
  await expect(page.getByTestId('dbg-reason')).toHaveText('Breakpoint na linha 5.');
  await expect(page.getByTestId('dbg-stack')).toContainText('ciclo');
  await expect(page.getByTestId('dev-panel')).toContainText('total');
  await page.getByTestId('watch-input').fill('total + 1');
  await page.getByTestId('watch-input').press('Enter');
  await expect(page.getByTestId('watch-list')).toContainText('total + 1 = 1');
  await page.getByTestId('watch-input').fill('r = 9');
  await page.getByTestId('watch-input').press('Enter');
  await expect(page.getByTestId('watch-list')).not.toContainText('r = 9 = 9');
  await page.getByTestId('dbg-over').click();
  await expect(page.getByTestId('dbg-reason')).toContainText('antes da linha 6');
  await shots(page, 'fixture-depurador-java');
  await page.setViewportSize({ width: 1440, height: 860 });
  await gutter(page, 5);
  await page.getByTestId('dbg-continue').click();
  await expect
    .poll(() => page.getByTestId('run-state').getAttribute('data-state'), { timeout: 30_000 })
    .toBe('COMPLETED');
  await expect(page.getByTestId('prof-view')).toContainText('ciclo');
  await tool(page, 'open-lab');
  await page.getByTestId('lab-run-tests').click();
  await expect(page.getByTestId('lab-test-results').locator('tr', { hasText: 'test_ciclo' })).toContainText(
    'passou',
  );
  await page.getByTestId('lab-close').click();
  await setCode(page, javaSource('        int alvo = "slime";'));
  await page.getByTestId('run').click();
  await expect(page.getByTestId('console')).toContainText(/String/);
});

test('o editor completa membros pelo tipo declarado', async ({ page }) => {
  await open(page, java(saveCurrent({ techs: ALL, id: 'editor-java' })));
  await setCode(page, javaSource('        List<Integer> fila = new ArrayList<>();\n        fila'));
  await page.locator('.monaco-editor .view-line', { hasText: /^\s*fila$/ }).click();
  await page.keyboard.press('End');
  await page.keyboard.type('.');
  const widget = page.locator('.suggest-widget.visible');
  for (const [width, height] of SIZES) {
    // Redimensionar fecha ou esvazia a lista: pede as sugestões de novo em cada tamanho.
    await page.setViewportSize({ width, height });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('.');
    await expect(widget).toContainText('add');
    await expect(widget).toContainText('size');
    await page.screenshot({ path: `docs/screenshots/14.2-fixture-editor-java-${width}x${height}.png` });
  }
});

test('grimório Java cobre conhecimentos avançados sem páginas de outra linguagem', async ({ page }) => {
  await open(page, java(saveCurrent({ techs: ALL, id: 'grimorio-java' })));
  await tool(page, 'open-grimoire');
  for (const [query, text] of [
    ['abyss_portal', 'enter_abyss()'],
    ['guild_messages', 'send_message(1, "pronto");'],
  ] as const) {
    await page.getByTestId('lesson-search').fill(query);
    await page.getByTestId(`lesson-${query}`).click();
    await expect(page.getByTestId('lesson-example')).toContainText(text);
    await expect(page.getByTestId('lesson-page')).not.toContainText(/\bdef |\belif\b|\bTrue\b|\bconst /);
  }
  await page.getByTestId('lesson-search').fill('abyss_portal');
  await page.getByTestId('lesson-abyss_portal').click();
  await page.getByTestId('run-demo').click();
  await expect(page.getByTestId('demo-result')).toBeVisible();
  await shots(page, 'fixture-grimorio-java');
});

test('Portal, Gênesis, Arena e New Game+ conduzidos por código Java', async ({ page }) => {
  test.setTimeout(240_000);
  const save = saveCurrent({ id: 'endgame-java', techs: ALL, level: 20, n: 4, coins: 500 });
  const crypt = generateValid('crypt', 'crypt', 5).site!;
  crypt.completed = 1;
  save.world.dun.sites['crypt'] = crypt;
  for (const id of CAMPAIGN_BOSSES)
    save.world.encMeta.done[id] = {
      state: 'VICTORY',
      wins: 1,
      defeats: 0,
      claimed: true,
      best: null,
      last: null,
    };
  await open(page, java(save));
  await tool(page, 'open-endgame');
  await page.getByTestId('endgame-conclude').click();
  await expect(page.getByText('Passagem aberta')).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'Seções do Portal' });
  await tabs.getByRole('button', { name: 'Gênesis' }).click();
  const input = page.getByTestId('genesis-manifest');
  const text = await input.inputValue();
  expect(text).toContain('"java"');
  await input.fill(text.replaceAll('"java"', '"python"'));
  await page.getByTestId('genesis-practice').click();
  await expect(page.getByRole('status').filter({ hasText: /incompatível/ })).toBeVisible();
  await input.fill(text);
  await page.getByTestId('genesis-practice').click();
  await expect(page.getByTestId('genesis-result')).toContainText('Modalidade aprovada');
  await shots(page, 'fixture-genesis-java');
  await page.getByTestId('close-modal').click();
  await setCode(page, javaEndgameProgram('enter_arcane_arena("classic")'));
  await runToEnd(page, 180_000);
  await shots(page, 'fixture-arena-java');
  await tool(page, 'open-endgame');
  await page.getByTestId('endgame-panel').getByRole('button', { name: 'Legado', exact: true }).click();
  await page.getByTestId('new-game-plus').click();
  await expect(page.getByTestId('editor')).toHaveAttribute('data-language', 'java');
});
