import type Phaser from 'phaser';
import {
  BIOMES,
  TERRAIN_INFO,
  dunSight,
  trapCells,
  trapPhase,
  visibleCells,
  type DunObj,
  type DunSite,
  type Terrain,
  type WorldState,
} from '@dungeon/engine';

const BIOME_BACKDROP: Record<
  string,
  { bg: number; border: number; accent: number; stone: number; wall: number }
> = {
  crypt: { bg: 0x09131e, border: 0x334e68, accent: 0x94a3b8, stone: 0x243b4e, wall: 0x0b1622 },
  crystal: { bg: 0x100b26, border: 0x38bdf8, accent: 0x67e8f9, stone: 0x242654, wall: 0x120e2b },
  maze: { bg: 0x170a1c, border: 0xc026d3, accent: 0xec4899, stone: 0x341c3d, wall: 0x16091b },
  abyss: { bg: 0x180710, border: 0xe11d48, accent: 0xa855f7, stone: 0x321426, wall: 0x12060c },
};

const TERR_COLOR: Record<Terrain, number> = {
  stone: 0x284356,
  wall: 0x0a1621,
  rubble: 0x4a3f33,
  ice: 0x3b6e8f,
  poison: 0x3f6b2a,
  lava: 0xb23a14,
  water: 0x2a4f8a,
  bridge: 0x6b4a2a,
};
const W = 640;
const H = 400;

/**
 * Desenha a masmorra a partir do ESTADO (nada de recalcular regras): só células descobertas aparecem.
 * Células fora da visão ficam escurecidas e mostram objetos como eram quando foram vistos pela última vez.
 */
export function drawDungeon(
  g: Phaser.GameObjects.Graphics,
  world: WorldState,
  tt: number,
  texts: { pool: Phaser.GameObjects.Text[]; make: (s: string) => Phaser.GameObjects.Text },
  coords: boolean,
) {
  const site: DunSite | undefined = world.dun.sites[world.dun.active ?? ''];
  if (!site) return;
  const biomeKey = world.dun.active === 'abyss' ? 'abyss' : site.kind;
  const theme = BIOME_BACKDROP[biomeKey] ?? BIOME_BACKDROP.crypt!;
  // cenário de fundo exclusivo por bioma
  g.fillStyle(theme.bg, 1);
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 6; i++) {
    const bx = (((i * 113 + Math.sin(tt * 0.5 + i) * 18) % W) + W) % W;
    const by = (((i * 71 + Math.cos(tt * 0.4 + i) * 14) % H) + H) % H;
    g.fillStyle(theme.accent, 0.08 + Math.sin(tt * 2 + i) * 0.03);
    g.fillCircle(bx, by, 32 + (i % 3) * 14);
  }
  const cs = Math.floor(Math.min(600 / site.w, 340 / site.h));
  const ox = Math.round((W - cs * site.w) / 2);
  const oy = Math.round((H - cs * site.h) / 2) + 6;
  g.lineStyle(2, theme.border, 0.65);
  g.strokeRect(ox - 4, oy - 4, cs * site.w + 8, cs * site.h + 8);
  const px = (x: number) => ox + x * cs;
  const py = (y: number) => oy + (site.h - 1 - y) * cs;
  const vis = new Set(
    visibleCells(
      site,
      site.hx,
      site.hy,
      dunSight(
        world.techs,
        world.inv,
        world.dun.active === 'abyss' && world.endgame?.active?.modifiers.includes('Névoa profunda'),
        world.dun.active === 'abyss' && world.endgame?.active?.relic === 'lantern',
      ),
    ).map(([x, y]) => y * site.w + x),
  );
  const tick = world.tick;
  let tIdx = 0;
  const label = (s: string, x: number, y: number) => {
    const t = texts.pool[tIdx] ?? (texts.pool[tIdx] = texts.make(s));
    tIdx++;
    t.setText(s).setPosition(x, y).setVisible(true);
  };

  for (let y = 0; y < site.h; y++)
    for (let x = 0; x < site.w; x++) {
      const k = y * site.w + x;
      if (site.disc[k] !== '1') {
        g.fillStyle(0x07080c, 1);
        g.fillRect(px(x), py(y), cs, cs);
        continue;
      }
      const ch = site.terr[k]!;
      const t =
        (
          {
            '.': 'stone',
            '#': 'wall',
            r: 'rubble',
            i: 'ice',
            p: 'poison',
            l: 'lava',
            w: 'water',
            b: 'bridge',
          } as Record<string, Terrain>
        )[ch] ?? 'stone';
      const col = t === 'stone' ? theme.stone : t === 'wall' ? theme.wall : TERR_COLOR[t];
      g.fillStyle(col, 1);
      g.fillRect(px(x), py(y), cs, cs);
      g.lineStyle(1, 0x000000, 0.25);
      g.strokeRect(px(x), py(y), cs, cs);
      if (t === 'rubble') {
        g.fillStyle(0x7a6a58, 0.8);
        g.fillCircle(px(x) + cs * 0.3, py(y) + cs * 0.6, cs * 0.12);
        g.fillCircle(px(x) + cs * 0.65, py(y) + cs * 0.35, cs * 0.1);
      } else if (t === 'ice') {
        g.lineStyle(1, 0xcdeeff, 0.6);
        g.lineBetween(px(x) + 2, py(y) + cs - 3, px(x) + cs - 3, py(y) + 2);
      } else if (t === 'poison' || t === 'lava' || t === 'water') {
        g.lineStyle(1, 0xffffff, 0.25 + Math.sin(tt * 2 + x + y) * 0.1);
        g.strokeCircle(px(x) + cs / 2, py(y) + cs / 2, cs * 0.25);
      }
    }

  // áreas de armadilhas visíveis: aviso e ativação (forma + cor)
  const overlay = (cells: [number, number][], color: number, alpha: number, hatch: boolean) => {
    for (const [x, y] of cells) {
      g.fillStyle(color, alpha);
      g.fillRect(px(x) + 1, py(y) + 1, cs - 2, cs - 2);
      if (hatch) {
        g.lineStyle(1, color, 0.9);
        g.lineBetween(px(x) + 2, py(y) + cs - 2, px(x) + cs - 2, py(y) + 2);
      }
    }
  };
  for (const o of site.objs) {
    const k = o.y * site.w + o.x;
    if (site.disc[k] !== '1' || o.kind === 'entry') continue;
    const visible = vis.has(k);
    const st = visible ? o.s : (site.seen[o.id] ?? o.s);
    if (o.kind === 'trap' && o.sub !== 'crumble' && o.p['off'] !== 1 && visible) {
      const ph = trapPhase(o, tick);
      if (ph !== 'idle')
        overlay(
          trapCells(site, o).filter(([x, y]) => vis.has(y * site.w + x)),
          ph === 'warn' ? 0xfacc15 : 0xef4444,
          ph === 'warn' ? 0.28 : 0.5,
          ph === 'warn',
        );
    }
    drawObj(g, o, px(o.x), py(o.y), cs, st, tt, visible);
  }
  // Minotauro (só se à vista) e golpe anunciado
  const m = site.mino;
  if (m && m.state !== 'DEFEATED' && vis.has(m.y * site.w + m.x)) {
    if (m.state === 'TELEGRAPHING') overlay(m.atk, 0xef4444, 0.45, true);
    const cx = px(m.x) + cs / 2;
    const cy = py(m.y) + cs / 2;
    g.fillStyle(0x7f1d1d, 1);
    g.fillCircle(cx, cy, cs * 0.42);
    g.lineStyle(2, 0xfca5a5, 1);
    g.strokeCircle(cx, cy, cs * 0.42);
    g.lineBetween(cx - cs * 0.3, cy - cs * 0.3, cx - cs * 0.15, cy - cs * 0.5);
    g.lineBetween(cx + cs * 0.3, cy - cs * 0.3, cx + cs * 0.15, cy - cs * 0.5);
    const frac = m.hp / Math.max(1, m.maxHp);
    g.fillStyle(0x000000, 0.7);
    g.fillRect(px(m.x), py(m.y) - 4, cs, 3);
    g.fillStyle(0xef4444, 1);
    g.fillRect(px(m.x), py(m.y) - 4, cs * frac, 3);
  }
  // aventureiro
  const hx = px(site.hx) + cs / 2;
  const hy = py(site.hy) + cs / 2;
  g.fillStyle(0x1feecc, 0.16);
  g.fillRect(hx - cs / 2, hy - cs / 2, cs, cs);
  g.lineStyle(2, 0x65ffdf, 1);
  g.strokeRect(hx - cs / 2 + 1, hy - cs / 2 + 1, cs - 2, cs - 2);
  // névoa histórica: células descobertas fora da visão ficam escurecidas
  for (let y = 0; y < site.h; y++)
    for (let x = 0; x < site.w; x++) {
      const k = y * site.w + x;
      if (site.disc[k] === '1' && !vis.has(k)) {
        g.fillStyle(0x05060a, 0.5);
        g.fillRect(px(x), py(y), cs, cs);
      }
    }
  // minimapa: só o que foi descoberto
  const mm = 3;
  const mx = W - site.w * mm - 8;
  const my = 8;
  g.fillStyle(0x000000, 0.55);
  g.fillRect(mx - 2, my - 2, site.w * mm + 4, site.h * mm + 4);
  for (let y = 0; y < site.h; y++)
    for (let x = 0; x < site.w; x++) {
      if (site.disc[y * site.w + x] !== '1') continue;
      const wall = site.terr[y * site.w + x] === '#';
      g.fillStyle(wall ? 0x4b5163 : 0xa5adc2, 1);
      g.fillRect(mx + x * mm, my + (site.h - 1 - y) * mm, mm, mm);
    }
  g.fillStyle(0xfacc15, 1);
  g.fillRect(mx + site.hx * mm - 1, my + (site.h - 1 - site.hy) * mm - 1, mm + 2, mm + 2);
  // nome do bioma
  label(BIOMES[site.kind].name, 8, 6);
  if (coords) {
    for (let x = 0; x < site.w; x++) label(String(x), px(x) + cs / 2 - 3, oy + site.h * cs + 1);
    for (let y = 0; y < site.h; y++) label(String(y), ox - 14, py(y) + cs / 2 - 6);
  }
  for (let i = tIdx; i < texts.pool.length; i++) texts.pool[i]!.setVisible(false);
  return { hx, hy, cs };
}

function drawObj(
  g: Phaser.GameObjects.Graphics,
  o: DunObj,
  x: number,
  y: number,
  cs: number,
  st: number,
  tt: number,
  visible: boolean,
) {
  const cx = x + cs / 2;
  const cy = y + cs / 2;
  const a = visible ? 1 : 0.7;
  switch (o.kind) {
    case 'door':
      g.lineStyle(2, (o.p['lock'] ?? 0) > 0 ? 0xfacc15 : 0xb08968, a);
      if (st === 1) g.strokeRect(x + 3, y + 3, cs - 6, cs - 6);
      else {
        g.fillStyle(0x6b4a2a, a);
        g.fillRect(x + 2, y + 2, cs - 4, cs - 4);
        g.strokeRect(x + 2, y + 2, cs - 4, cs - 4);
      }
      break;
    case 'gate':
      if (st !== 1 && !(o.sub === 'timed' && visible)) {
        g.lineStyle(2, 0x9aa3b8, a);
        for (let i = 1; i < 4; i++) g.lineBetween(x + (cs * i) / 4, y + 2, x + (cs * i) / 4, y + cs - 2);
      } else {
        g.lineStyle(1, 0x9aa3b8, 0.4);
        g.strokeRect(x + 2, y + 2, cs - 4, cs - 4);
      }
      break;
    case 'key':
      if (st !== 1) {
        g.fillStyle(0xfacc15, a);
        g.fillCircle(cx - cs * 0.1, cy, cs * 0.14);
        g.fillRect(cx - cs * 0.05, cy - 1, cs * 0.3, 3);
      }
      break;
    case 'plate':
      g.lineStyle(2, st === 1 ? 0x4ade80 : 0xa3a3a3, a);
      g.strokeRect(x + 4, y + 4, cs - 8, cs - 8);
      if (st === 1) {
        g.fillStyle(0x4ade80, 0.4);
        g.fillRect(x + 4, y + 4, cs - 8, cs - 8);
      }
      break;
    case 'portal':
      g.lineStyle(3, 0xa78bfa, a);
      g.strokeCircle(cx, cy, cs * (0.3 + Math.sin(tt * 3) * 0.04));
      g.lineStyle(1, 0xe9d5ff, a);
      g.strokeCircle(cx, cy, cs * 0.18);
      break;
    case 'trap':
      if (o.sub === 'crumble') {
        g.lineStyle(1, 0xcbd5e1, a);
        g.lineBetween(x + 3, y + 3, x + cs - 3, y + cs - 3);
        g.lineBetween(x + cs - 3, y + 3, x + 3, y + cs - 3);
        if (st === 2) {
          g.fillStyle(0x000000, 0.8);
          g.fillRect(x + 1, y + 1, cs - 2, cs - 2);
        }
      } else {
        const col =
          o.p['off'] === 1 ? 0x6b7280 : o.sub === 'fire' ? 0xfb923c : o.sub === 'rune' ? 0xc084fc : 0xe5e7eb;
        g.lineStyle(2, col, a);
        if (o.sub === 'spikes') {
          for (let i = 0; i < 3; i++)
            g.lineBetween(x + cs * (0.2 + i * 0.3), y + cs - 3, x + cs * (0.35 + i * 0.3), y + 4);
        } else if (o.sub === 'dart') g.strokeTriangle(x + 3, y + 3, x + cs - 3, cy, x + 3, y + cs - 3);
        else g.strokeCircle(cx, cy, cs * 0.28);
      }
      break;
    case 'rune':
      g.lineStyle(2, st === 1 ? 0x4ade80 : 0xc084fc, a);
      g.strokeCircle(cx, cy, cs * 0.28);
      for (let i = 0; i < (o.p['glyph'] ?? 1); i++) g.fillCircle(cx - cs * 0.15 + i * cs * 0.12, cy, 1.5);
      break;
    case 'mirror':
      g.lineStyle(3, 0x7dd3fc, a);
      if (st === 0) g.lineBetween(x + 3, y + cs - 3, x + cs - 3, y + 3);
      else g.lineBetween(x + 3, y + 3, x + cs - 3, y + cs - 3);
      break;
    case 'emitter':
      g.fillStyle(0xfde047, a);
      g.fillCircle(cx, cy, cs * 0.22);
      break;
    case 'receiver':
      g.lineStyle(2, st === 1 ? 0xfde047 : 0x9ca3af, a);
      g.strokeCircle(cx, cy, cs * 0.26);
      break;
    case 'chest':
      g.fillStyle(st === 1 ? 0x4b5563 : 0xd4af65, a);
      g.fillRect(x + 4, y + cs * 0.3, cs - 8, cs * 0.45);
      g.lineStyle(1, 0x0b0d14, 1);
      g.strokeRect(x + 4, y + cs * 0.3, cs - 8, cs * 0.45);
      break;
    case 'exit':
      g.lineStyle(2, 0x4ade80, a);
      g.strokeRect(x + 3, y + 3, cs - 6, cs - 6);
      g.lineBetween(cx, y + 6, cx, y + cs - 6);
      g.lineBetween(cx - 4, y + cs - 10, cx, y + cs - 6);
      g.lineBetween(cx + 4, y + cs - 10, cx, y + cs - 6);
      break;
    default:
      break;
  }
}

export const TERRAIN_LEGEND = (Object.keys(TERRAIN_INFO) as Terrain[]).map((t) => ({
  id: t,
  name: TERRAIN_INFO[t].name,
  color: TERR_COLOR[t],
}));
