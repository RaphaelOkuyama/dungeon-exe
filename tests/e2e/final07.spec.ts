import { inspectTab } from './hud';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from './fixtures';
import { Session } from '../../apps/game/src/runtime/session';
import { DIR4, minoSees, objsAt, terrAt, type WorldState } from '../../packages/engine/src/index';
import { ALL, open, saveCurrent } from './helpers';

const fixture = () => saveCurrent({ techs: ALL, level: 10, essence: 12 });

function mazeFixture() {
  const s = new Session(fixture().world);
  s.runCode('create_maze(7)\nenter_dungeon(Dungeon.Maze)');
  s.advance(150);
  expect(s.world.dunSys.site?.mino).toBeTruthy();
  return s;
}

async function show(page: Page, world: WorldState) {
  await open(page, { ...fixture(), world });
  await inspectTab(page, 'hero');
}

test('expedição, editor e arena cabem na área visível em três resoluções', async ({ page }) => {
  await show(page, mazeFixture().world.state);
  for (const [width, height] of [
    [1366, 768],
    [1440, 860],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const id of [
      'editor',
      'arena',
      'vitals',
      'run',
      'goal',
      'dungeon-state',
      'dungeon-risk',
      'open-tools',
    ])
      await expect(page.getByTestId(id), `${id} em ${width}×${height}`).toBeInViewport();
    await page.getByTestId('open-tools').click();
    for (const id of ['menu', 'save']) await expect(page.getByTestId(id)).toBeInViewport();
    await page.keyboard.press('Escape');
    expect((await page.getByTestId('editor').boundingBox())!.height).toBeGreaterThan(260);
    expect((await page.getByTestId('arena').boundingBox())!.height).toBeGreaterThan(200);
    await expect
      .poll(async () => {
        const arena = (await page.getByTestId('arena').boundingBox())!;
        const canvas = await page.locator('[data-testid="arena"] canvas').boundingBox();
        return !!canvas && canvas.y >= arena.y - 1 && canvas.y + canvas.height <= arena.y + arena.height + 1;
      })
      .toBe(true);
    await expect(page.getByTestId('dungeon-risk')).toHaveText('Minotauro fora de vista');
  }
});

test('evidências visuais da estabilização 07', async ({ page }) => {
  test.skip(!process.env['SHOTS'], 'Galeria opcional (SHOTS=1).');
  const shot = async (name: string) => {
    await expect(page.locator('[data-testid="arena"] canvas')).toBeVisible();
    await page.screenshot({ path: `docs/screenshots/impl07-final-${name}.png` });
  };
  const bosses = [
    ['SlimeKing', 'rei-dos-slimes', 'Rei dos Slimes'],
    ['SkeletonEmperor', 'imperador-esqueleto', 'Imperador Esqueleto'],
    ['AncientHydra', 'hidra-ancestral', 'Hidra Ancestral'],
  ] as const;
  for (const [boss, filename, title] of bosses) {
    const save = fixture();
    for (const id of ['slime_king', 'skeleton_emperor']) {
      save.world.encMeta.done[id] = {
        state: 'REWARD_CLAIMED',
        wins: 1,
        defeats: 0,
        claimed: true,
        best: null,
        last: null,
      };
    }
    const s = new Session(save.world);
    s.runCode(`enter_encounter(Encounter.${boss})`);
    s.advance(40);
    const encounter = s.world.state.enc!;
    const target = encounter.foes[0]!;
    encounter.hx = target.x - 1;
    encounter.hy = target.y;
    s.runCode(`attack(${target.id})\nwhile True:\n    wait(5)`);
    for (let i = 0; i < 1_000 && !encounter.tele.length; i++) s.advance(1);
    expect(target.hp).toBeLessThan(target.maxHp);
    expect(encounter.tele.length).toBeGreaterThan(0);
    await show(page, s.world.state);
    await expect(page.getByTestId('combat-state')).toContainText(title);
    await expect(page.getByTestId('combat-telegraphs')).toContainText('impacto em');
    await shot(filename);
  }

  const s = mazeFixture();
  const world = s.world.state;
  const site = s.world.dunSys.site!;
  const m = site.mino!;
  const directions = ['North', 'East', 'South', 'West'];
  const floor = (x: number, y: number) =>
    terrAt(site, x, y) === 'stone' && !objsAt(site, x, y).some((object) => object.kind === 'gate');
  // Fixture de posicionamento. A movimentação, o aviso e a fuga são executados pelo motor.
  const corner = site.terr.split('').flatMap((_, i) => {
    const x = i % site.w,
      y = Math.floor(i / site.w);
    if (!floor(x, y)) return [];
    return DIR4.flatMap(([dx, dy]) => {
      const hx = x + dx,
        hy = y + dy;
      if (!floor(hx, hy)) return [];
      return DIR4.flatMap(([sx, sy], first) => {
        const bx = hx + sx,
          by = hy + sy;
        if (!floor(bx, by) || (bx === x && by === y)) return [];
        const second = DIR4.findIndex(
          ([tx, ty]) => floor(bx + tx, by + ty) && !minoSees(site, bx + tx, by + ty, x, y),
        );
        return second < 0 ? [] : [{ x, y, hx, hy, first, second }];
      });
    });
  })[0];
  expect(corner).toBeDefined();
  if (!corner) throw new Error('labirinto sem canto para a fixture');
  ({ x: m.x, y: m.y, hx: site.hx, hy: site.hy } = corner);
  s.world.dunSys.look();
  s.runCode('while True:\n    wait(5)');
  for (let i = 0; i < 800 && m.state !== 'TELEGRAPHING'; i++) s.advance(1);
  expect(m.state).toBe('TELEGRAPHING');
  await show(page, world);
  await expect(page.getByTestId('dungeon-risk')).toContainText('impacto em');
  await shot('minotauro-aviso');
  s.stop();
  s.runCode(`move(${directions[corner.first]})\nmove(${directions[corner.second]})\nwait(5)`);
  s.advance(100);
  expect(s.world.dunSys.minoVisible()).toBe(false);
  await show(page, world);
  await expect(page.getByTestId('dungeon-risk')).toHaveText('Minotauro fora de vista');
  await shot('minotauro-evasao');

  const evidencePath = process.env['JOURNEY_EVIDENCE'];
  expect(evidencePath, 'caminho do estado da jornada headless').toBeTruthy();
  const evidence = JSON.parse(readFileSync(evidencePath!, 'utf8')) as Record<string, WorldState>;
  for (const name of ['labirinto-entrada', 'labirinto-tesouro', 'labirinto-retorno']) {
    const world = evidence[name]!;
    expect(world).toBeTruthy();
    await show(page, world);
    if (name === 'labirinto-entrada')
      await expect(page.getByTestId('dungeon-state')).toContainText('Labirinto');
    else await expect(page.getByTestId('ancient')).toContainText('2');
    if (name === 'labirinto-retorno') {
      await expect(page.getByTestId('dungeon-history')).toContainText('1× concluída');
      await page.getByTestId('dungeon-history').scrollIntoViewIfNeeded();
    }
    await shot(name);
  }
});
