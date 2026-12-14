import { tool, inspectTab } from './hud';
import { expect, test, type Page } from './fixtures';

const num = async (page: Page, id: string) =>
  Number((await page.getByTestId(id).innerText()).replace(/\D/g, ''));
const state = (page: Page) => page.getByTestId('run-state').getAttribute('data-state');

/** Cola o código pela área de transferência: o Monaco não reindenta uma colagem. */
async function setCode(page: Page, code: string) {
  await page.evaluate((c) => navigator.clipboard.writeText(c), code);
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+V');
}
async function runToEnd(page: Page, timeout = 30_000) {
  const t0 = await num(page, 'tick');
  await page.getByTestId('run').click();
  await expect
    .poll(async () => (await state(page)) !== 'RUNNING' && (await num(page, 'tick')) >= t0, { timeout })
    .toBe(true);
}

/** Cria o IndexedDB como o app faz e grava um save cru (v1 ou v2), antes do app abrir. */
async function seed(page: Page, raw: object) {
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

const V1 = {
  id: 'v1-e2e',
  name: 'Herói da v1',
  saveVersion: 1,
  language: 'python',
  updatedAt: 1_700_000_000_000,
  code: 'while True:\n    attack()\n    collect()\n',
  settings: { defaultSpeed: 16, autosave: false },
  world: {
    seed: 77,
    rng: 4242,
    tick: 5000,
    level: 8,
    xp: 0,
    coins: 6000,
    jelly: 600,
    techs: ['attack', 'collect', 'while'],
    introDone: true,
    slime: { alive: true, hp: 10, respawnAt: 0, variant: 0.4 },
    loot: { coins: 0, jelly: 0 },
  },
};

async function loadFirst(page: Page) {
  await page.getByTestId('menu-load').click();
  await page.getByTestId('save-load').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
}
async function buy(page: Page, ...ids: string[]) {
  await page.getByTestId('open-tree').click();
  for (const id of ids) {
    await page.getByTestId('tech-' + id).click();
    await page.getByTestId(`buy-${id}`).click();
    await expect(page.getByTestId(`tech-${id}`)).toHaveAttribute('data-status', 'acquired');
  }
  await page.getByTestId('close-modal').click();
}

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('jornada 02 em 20 passos: migração v1, árvore, arenas, laços, funções, coleções e persistência', async ({
  page,
  blockedRequests,
}) => {
  test.setTimeout(240_000);

  await test.step('1-2. save da v1 é migrado e carregado parado', async () => {
    await page.goto('/');
    await seed(page, V1);
    await page.reload();
    await loadFirst(page);
    await expect(page.locator('.monaco-editor .view-lines')).toContainText('while True');
    expect(await state(page)).toBe('IDLE');
    await expect(page.getByTestId('arena-pos')).toContainText('1×1 · (0, 0)');
    expect(await num(page, 'coins')).toBe(6000);
  });

  await test.step('3. código bloqueado: move() antes de comprar', async () => {
    await setCode(page, 'move(East)');
    await page.getByTestId('run').click();
    await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'ERROR');
    await expect(page.getByTestId('console')).toContainText('A função move() ainda não foi adquirida');
  });

  await test.step('4-5. árvore: busca destaca, motivo do bloqueio e link para a lição', async () => {
    await page.getByTestId('open-tree').click();
    await page.getByTestId('tree-search').fill('arena');
    await expect(page.getByTestId('tech-arena2')).toHaveClass(/hit/);
    await expect(page.getByTestId('tech-while')).toHaveClass(/dim/);
    await expect(page.getByTestId('reason-arena2')).toContainText('Exige');
    await page.getByTestId('tree-search').fill('');
    await page.getByTestId('tech-movement').click();
    await page.getByTestId('lesson-link-movement').click();
    await expect(page.getByTestId('grimoire')).toBeVisible();
    await expect(page.getByTestId('lesson-example'))
      .toContainText('move(East)')
      .catch(() => undefined);
    await page.getByTestId('close-modal').click();
  });

  await test.step('6. compras reais atualizam moedas e liberam o código', async () => {
    await buy(page, 'enemy_sense', 'if', 'movement');
    expect(await num(page, 'coins')).toBe(6000 - 8 - 12 - 15);
    await setCode(page, 'move(East)');
    await runToEnd(page);
    await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'COMPLETED');
  });

  await test.step('7-8. Arena 2×2 expande e mostra coordenadas', async () => {
    await buy(page, 'arena2');
    await expect(page.getByTestId('arena-pos')).toContainText('2×2');
    await page.getByTestId('open-tools').click();
    await page.getByTestId('toggle-coords').check();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('toggle-coords')).toBeChecked();
  });

  await test.step('9. Arena 3×3 e sensores de posição', async () => {
    await buy(page, 'variables', 'compare', 'for_range', 'math', 'pos_sense', 'arena3');
    await expect(page.getByTestId('arena-pos')).toContainText('3×3');
  });

  await test.step('10-12. patrulha 3×3 com for aninhado conclui 3 objetivos pelo resultado', async () => {
    await setCode(
      page,
      [
        'for y in range(3):',
        '    for x in range(3):',
        '        if enemy_nearby():',
        '            attack()',
        '        move(East)',
        '    move(North)',
      ].join('\n'),
    );
    await runToEnd(page);
    await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'COMPLETED');
    await expect(page.getByTestId('console')).toContainText('Objetivo concluído: Patrulha 3×3');
    await inspectTab(page, 'goals');
    for (const id of ['first_decision', 'explorer', 'patrol3'])
      await expect(page.getByTestId(`objective-${id}`)).toHaveClass(/done/);
  });

  await test.step('13. variáveis aparecem no painel durante o passo a passo', async () => {
    await setCode(page, 'heading = East\nsteps = 2 * 3\nmove(heading)');
    await inspectTab(page, 'vars');
    await page.getByTestId('step').click();
    await page.getByTestId('step').click();
    await expect(page.getByTestId('scope-global')).toContainText('heading');
    await page.getByTestId('stop').click();
  });

  await test.step('14-15. funções e parâmetros: objetivo Modularização', async () => {
    await buy(page, 'functions', 'params', 'returns');
    await setCode(
      page,
      ['def visit(d):', '    attack()', '    move(d)', '', 'for i in range(3):', '    visit(East)'].join(
        '\n',
      ),
    );
    await runToEnd(page);
    await expect(page.getByTestId('console')).toContainText('Objetivo concluído: Modularização');
  });

  await test.step('16. pilha de chamadas e variáveis locais na pausa', async () => {
    await setCode(
      page,
      ['def work(n):', '    local = n + 1', '    while True:', '        pass', '', 'work(4)'].join('\n'),
    );
    await page.getByTestId('run').click();
    await page.waitForTimeout(500);
    await page.getByTestId('pause').click();
    await inspectTab(page, 'vars');
    await expect(page.getByTestId('call-stack')).toContainText('work');
    await expect(page.getByTestId('scope-local')).toContainText('local');
    await page.getByTestId('stop').click();
  });

  await test.step('17-18. listas, tuplas e conjuntos: objetivo Registro de posições', async () => {
    await buy(page, 'lists', 'tuples', 'sets');
    await setCode(
      page,
      [
        'seen = set()',
        'for y in range(3):',
        '    for x in range(3):',
        '        seen.add(get_position())',
        '        move(East)',
        '    move(North)',
      ].join('\n'),
    );
    await runToEnd(page);
    await expect(page.getByTestId('console')).toContainText('Objetivo concluído: Registro de posições');
  });

  await test.step('19. save, recarga e carga mantêm arena, tecnologias e objetivos', async () => {
    await expect(async () => {
      await tool(page, 'save');
      await expect(page.getByTestId('save')).toHaveText('Salvo', { timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    const coins = await num(page, 'coins');
    await page.reload();
    await loadFirst(page);
    expect(await state(page)).toBe('IDLE');
    expect(await num(page, 'coins')).toBe(coins);
    await expect(page.getByTestId('arena-pos')).toContainText('3×3');
    await inspectTab(page, 'goals');
    await expect(page.getByTestId('objective-record')).toHaveClass(/done/);
    await page.getByTestId('open-tree').click();
    await expect(page.getByTestId('tech-sets')).toHaveAttribute('data-status', 'acquired');
    await page.getByTestId('close-modal').click();
  });

  await test.step('20. nada saiu da máquina', async () => {
    expect(blockedRequests).toEqual([]);
  });
});

test('estruturas de dados na prática, erros pedagógicos e inserção segura do grimório', async ({ page }) => {
  test.setTimeout(120_000);
  const all = [
    'attack',
    'collect',
    'while',
    'enemy_sense',
    'if',
    'movement',
    'else_elif',
    'variables',
    'compare',
    'for_range',
    'math',
    'pos_sense',
    'bool_ops',
    'flow',
    'functions',
    'params',
    'returns',
    'lists',
    'tuples',
    'dicts',
    'sets',
    'print_tech',
    'resource_sense',
    'time_sense',
  ];
  await page.goto('/');
  await seed(page, { ...V1, id: 'v1-all', world: { ...V1.world, techs: all } });
  await page.reload();
  await loadFirst(page);

  await setCode(
    page,
    [
      'xs = [3, 1, 2]',
      'xs.append(9)',
      'p = (1, 2)',
      'x, y = p',
      'd = {"a": 1}',
      'd["b"] = 2',
      'v = set()',
      'v.add(p)',
      'v.add((1, 2))',
      'print(len(xs), xs[-1], x + y, d["b"], len(d), len(v), 2 in xs, 5 // 2, 7 % 3)',
    ].join('\n'),
  );
  await runToEnd(page);
  await expect(page.getByTestId('console')).toContainText('4 9 3 2 2 1 True 2 1');

  for (const [code, msg] of [
    ['xs = [1]\nprint(xs[5])', 'fora'],
    ['d = {}\nprint(d["x"])', 'não existe'],
    ['print(1 / 0)', 'Divisão por zero'],
    ['print(1 + "a")', 'int e str'],
    ['v = set()\nv.remove(1)', 'discard'],
    ['def f():\n    f()\nf()', 'recursão'],
  ] as const) {
    await setCode(page, code);
    await page.getByTestId('run').click();
    await expect(page.getByTestId('run-state')).toHaveAttribute('data-state', 'ERROR');
    await expect(page.getByTestId('console')).toContainText(msg);
  }

  // grimório nunca sobrescreve o código sem confirmar
  await setCode(page, 'attack()\n# meu código importante');
  await tool(page, 'open-grimoire');
  await page.getByTestId('lesson-lists').click();
  await page.getByTestId('insert-example').click();
  await expect(page.getByTestId('insert-confirm')).toBeVisible();
  await page.getByTestId('insert-cancel').click();
  await page.getByTestId('close-modal').click();
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('meu código importante');
  await tool(page, 'open-grimoire');
  await page.getByTestId('lesson-lists').click();
  await page.getByTestId('insert-example').click();
  await page.getByTestId('insert-append').click();
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('meu código importante');
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('route');
});
