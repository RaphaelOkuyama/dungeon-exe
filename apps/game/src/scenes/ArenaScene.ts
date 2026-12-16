import { sprites, paintSprite, type SpriteId } from './pixels';
import { drawDungeon } from './dungeonView';
import { playEventSfx } from '../audio/sfx';
import { languageVisual } from './languageTheme';
import Phaser from 'phaser';
import {
  CONFIG,
  encounterDef,
  monsterDef,
  computeStats,
  effectDef,
  enemyDef,
  equipmentTotals,
  heroAt,
  skillDef,
  trainingDef,
  type Cell,
  type GameEvent,
  type Monster,
} from '@dungeon/engine';
import { onGameEvents, useGame } from '../store';

const W = 640;
const H = 400;
/** Tamanho lógico de uma célula 1×1 (unidades dos personagens). */
const UNIT = 360;
const C = {
  violet: 0x42e2cc,
  gold: 0xd4af65,
  green: 0x4ade80,
  blue: 0x60a5fa,
  light: 0xe8eaf0,
};

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: number;
  home?: boolean;
}
interface Ring {
  x: number;
  y: number;
  r: number;
  life: number;
  color: number;
}
interface Geo {
  w: number;
  h: number;
  cs: number;
  ox: number;
  oy: number;
}

const DMG_COLOR: Record<string, string> = {
  physical: '#f87171',
  fire: '#fb923c',
  ice: '#7dd3fc',
  lightning: '#facc15',
  arcane: '#a78bfa',
  reflect: '#9aa3b8',
};

export class ArenaScene extends Phaser.Scene {
  private actors: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private zoomLevel = 1;
  private downLabel?: Phaser.GameObjects.Text;
  private g!: Phaser.GameObjects.Graphics;
  private parts: P[] = [];
  private rings: Ring[] = [];
  private motes: P[] = [];
  private labelGrid = '';
  private labels: Phaser.GameObjects.Text[] = [];
  private swing = 1;
  /** flashes do palco de treino (0..1), alimentados só por eventos do motor */
  private stageFx = { enemy: 0, hero: 0, dead: 0, heal: 0 };
  private encFx = new Map<number, number>();
  private squash = 0;
  private appear: number[] = [];
  private occupancy: number[] = [];
  private pos = { x: 0, y: 0, set: false };
  private agentPos = new Map<number, { x: number; y: number }>();
  private hurtAnim = 0;
  private moveHop = 0;
  private trailGhosts: { x: number; y: number; life: number; color: number }[] = [];
  private bossBanner: { name: string; life: number } | null = null;
  private bossBannerText?: Phaser.GameObjects.Text;
  private arrow = { dir: '' as string, life: 0 };
  private flash = new Map<number, number>();
  private known = { w: 1, h: 1 };
  private camX = W / 2;
  private camY = H / 2;
  private off?: () => void;
  private dunTexts: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('arena');
  }

  create() {
    for (const key of Object.keys(sprites) as SpriteId[]) {
      const texture = this.textures.createCanvas(key, 24, sprites[key].length)!;
      paintSprite(texture.getContext(), key);
      texture.refresh();
    }
    this.g = this.add.graphics().setDepth(2);
    for (let i = 0; i < 24; i++)
      this.motes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 6,
        vy: -3 - Math.random() * 6,
        life: Math.random(),
        max: 1,
        r: 1 + Math.random() * 1.6,
        color: Math.random() > 0.5 ? C.violet : C.gold,
      });
    this.off = onGameEvents((evs) => evs.forEach((e) => this.onEvent(e)));
    this.events.once('shutdown', () => this.off?.());
    this.events.once('destroy', () => this.off?.());
    const w = useGame.getState().snapshot?.world;
    if (w) this.known = { w: w.w, h: w.h };
  }

  inspectCell(px: number, py: number) {
    if (!this.cameras?.main) return;
    const point = this.cameras.main.getWorldPoint(px, py);
    const w = useGame.getState().snapshot?.world;
    if (!w || w.dun.active || w.enc?.active || w.training.active) return;
    const gm = this.geo(w.w, w.h);
    const cx = Math.floor((point.x - gm.ox) / gm.cs);
    const ry = Math.floor((point.y - gm.oy) / gm.cs);
    const x = cx;
    const y = gm.h - 1 - ry;
    const old = useGame.getState().inspect;
    useGame.setState({
      inspect: !(old?.x === x && old.y === y) && x >= 0 && y >= 0 && x < gm.w && y < gm.h ? { x, y } : null,
    });
  }

  // Reutiliza as imagens do quadro anterior, inclusive após expandir a arena.
  private actor(id: SpriteId, x: number, feet: number, width: number, height: number) {
    const index = this.used++;
    const sprite =
      this.actors[index] ?? (this.actors[index] = this.add.image(0, 0, id).setOrigin(0.5, 1).setDepth(2.5));
    if (sprite.texture.key !== id) sprite.setTexture(id);
    return sprite.setVisible(true).setPosition(x, feet).setDisplaySize(width, height).setAlpha(1);
  }
  private geo(w: number, h: number): Geo {
    const cs = Math.floor(Math.min(560 / w, 340 / h, UNIT));
    return { w, h, cs, ox: Math.round((W - cs * w) / 2), oy: Math.round((H - cs * h) / 2) + 6 };
  }
  /** Centro da célula (x,y) em px. North = +y: a origem (0,0) fica embaixo à esquerda. */
  private center(gm: Geo, x: number, y: number) {
    return { x: gm.ox + x * gm.cs + gm.cs / 2, y: gm.oy + (gm.h - 1 - y) * gm.cs + gm.cs / 2 };
  }

  private onEvent(e: GameEvent) {
    const w = useGame.getState().snapshot?.world;
    const gm = this.geo(w?.w ?? 1, w?.h ?? 1);
    const k = gm.cs / UNIT;
    const at = (x: number, y: number) => this.center(gm, x, y);
    const fs = (n: number) => Math.max(10, n * Math.sqrt(k));
    const stNow = useGame.getState();
    const lv = languageVisual(stNow.campaign?.language);
    playEventSfx(e, stNow.settings.sound !== false, stNow.speed);
    switch (e.type) {
      case 'ENTITY_ATTACKED': {
        const p = at(e.x, e.y);
        this.swing = 0;
        this.squash = 1;
        this.rings.push({ x: p.x + 95 * k, y: p.y + 10 * k, r: 6, life: 1, color: lv.primary });
        for (let i = 0; i < 6; i++) this.burst(p.x + 95 * k, p.y + 10 * k, lv.primary, 90 * k);
        this.floatText(p.x + 95 * k, p.y - 40 * k, `-${e.damage}`, '#f87171', fs(20));
        break;
      }
      case 'FOE_HIT': {
        const en = w?.enc;
        const f = en?.foes.find((x) => x.id === e.foe);
        if (en && f) {
          const p = this.encCell(en, f.x, f.y);
          this.floatText(
            p.x,
            p.y - 30,
            e.damage > 0 ? `-${e.damage}${e.crit ? '!' : ''}` : 'imune',
            e.crit ? '#fde047' : '#f87171',
            18,
          );
          this.encFx.set(f.id, 1);
        }
        break;
      }
      case 'HERO_STRIKE':
        this.swing = 0;
        break;
      case 'TELEGRAPH_RESOLVED': {
        const en = w?.enc;
        if (en && (e.hit || e.avoided)) {
          const p = this.encCell(en, en.hx, en.hy);
          this.floatText(
            p.x,
            p.y - 60,
            e.avoided ? 'desviou' : `-${e.damage}`,
            e.avoided ? '#4ade80' : '#f87171',
            18,
          );
          if (e.hit) this.stageFx.hero = 1;
        }
        break;
      }
      case 'PHASE_CHANGED':
        this.floatText(W / 2, 110, `FASE ${e.phase}`, '#fde047', 30);
        break;
      case 'STOLEN':
        this.floatText(W / 2, 140, `-${e.amount} moedas`, '#fbbf24', 18);
        break;
      case 'ENEMY_HIT': {
        // combate de treino: cor pelo tipo de dano; crítico em destaque
        this.stageFx.enemy = 1;
        const col = DMG_COLOR[e.damageType] ?? '#f87171';
        this.floatText(W / 2 + 90, 180, `${e.crit ? '!' : ''}-${e.damage}`, col, e.crit ? 30 : 22);
        for (let i = 0; i < (e.crit ? 14 : 6); i++) this.burst(W / 2 + 90, 200, C.light, 70);
        break;
      }
      case 'HERO_HIT':
        this.stageFx.hero = 1;
        this.hurtAnim = 1;
        this.floatText(W / 2 - 90, 180, `-${e.damage}`, DMG_COLOR[e.damageType] ?? '#f87171', 22);
        break;
      case 'HERO_DEFEATED':
        this.stageFx.hero = 1;
        this.hurtAnim = 1;
        this.floatText(W / 2, 150, 'Derrotado', '#f87171', 28);
        break;
      case 'HERO_RECOVERED':
        this.floatText(W / 2, 150, 'Recuperado', '#4ADE80', 24);
        break;
      case 'SKILL_CAST': {
        const heal = e.skill === 'heal';
        this.floatText(W / 2 - 90, 120, skillDef(e.skill)?.name ?? e.skill, heal ? '#4ADE80' : '#A78BFA', 20);
        if (heal) {
          this.stageFx.heal = 1;
          for (let i = 0; i < 12; i++) this.burst(W / 2 - 90, 200, C.green, 60);
        }
        break;
      }
      case 'EFFECT_APPLIED': {
        const d = effectDef(e.effect);
        const col =
          e.effect === 'burning'
            ? '#fb923c'
            : e.effect === 'slow'
              ? '#7dd3fc'
              : d?.target === 'enemy'
                ? '#e8574a'
                : '#5fbf6a';
        this.floatText(W / 2, 100, d?.name ?? e.effect, col, 18);
        break;
      }
      case 'ATTACK_FAILED': {
        const p = at(e.x, e.y);
        this.swing = 0;
        this.floatText(p.x, p.y - 50 * k, 'errou', '#9aa3b8', fs(18));
        break;
      }
      case 'ENEMY_DEFEATED': {
        const p = at(e.x, e.y);
        for (let i = 0; i < 18; i++)
          this.burst(p.x + 95 * k, p.y + 10 * k, C.green, 90 * Math.max(0.4, k * 2));
        break;
      }
      case 'ENEMY_RESPAWNED': {
        const p = at(e.x, e.y);
        this.appear[e.y * gm.w + e.x] = 0;
        this.rings.push({ x: p.x + 95 * k, y: p.y + 20 * k, r: 3, life: 1, color: C.violet });
        break;
      }
      case 'RESOURCE_COLLECTED': {
        const p = at(e.x, e.y);
        for (let i = 0; i < Math.min(8, e.coins * 3); i++) this.fly(p.x, p.y, C.gold);
        for (let i = 0; i < Math.min(8, e.jelly * 3); i++) this.fly(p.x, p.y, C.green);
        const extraColors: Record<string, number> = {
          bones: 0xffdfbb,
          crystals: 0x38bdf8,
          cores: 0xc3bed3,
          energy: 0xfacc15,
          runes: 0xd59bfe,
          essence: 0xec7ba7,
          ancient: 0xffe098,
        };
        if (e.extra) {
          for (const [ek, ev] of Object.entries(e.extra)) {
            const col = extraColors[ek];
            if (col && ev && ev > 0) for (let i = 0; i < Math.min(6, ev * 2); i++) this.fly(p.x, p.y, col);
          }
        }
        if (e.coins) this.floatText(p.x, p.y - 60 * k, `+${e.coins}`, '#D4AF65', fs(20));
        break;
      }
      case 'EXPERIENCE_GAINED': {
        for (let i = 0; i < Math.min(5, Math.ceil(e.amount / 3)); i++)
          this.fly(this.pos.x - 85 * k, this.pos.y + 10 * k, lv.secondary);
        break;
      }
      case 'ENC_STARTED': {
        const def = encounterDef(e.id);
        if (def?.boss) this.bossBanner = { name: def.name.toUpperCase(), life: 2.6 };
        break;
      }
      case 'MOVED': {
        this.arrow = { dir: e.direction, life: 1 };
        this.moveHop = 1;
        const fp = at(e.from.x, e.from.y);
        this.trailGhosts.push({ x: fp.x - 85 * k, y: fp.y + 60 * k, life: 1, color: lv.primary });
        for (let i = 0; i < 3; i++) this.burst(fp.x - 60 * k, fp.y + 50 * k, lv.primary, 55 * k);
        if (e.wrapped) {
          const p = at(e.to.x, e.to.y);
          this.rings.push({ x: p.x, y: p.y, r: 4, life: 1, color: lv.primary });
        }
        break;
      }
      case 'ARENA_EXPANDED': {
        for (let y = 0; y < e.h; y++)
          for (let x = 0; x < e.w; x++)
            if (x >= this.known.w || y >= this.known.h) this.flash.set(y * e.w + x, 1.6);
        this.known = { w: e.w, h: e.h };
        this.appear = [];
        this.occupancy = [];
        this.floatText(W / 2, 40, `Arena ${e.w}×${e.h}`, '#A78BFA', 24);
        break;
      }
      case 'LEVEL_UP':
        this.rings.push(
          { x: this.pos.x - 85 * k, y: this.pos.y + 20 * k, r: 10, life: 1, color: C.gold },
          { x: this.pos.x - 85 * k, y: this.pos.y + 20 * k, r: 28, life: 1, color: lv.primary },
        );
        for (let i = 0; i < 16; i++)
          this.burst(this.pos.x - 85 * k, this.pos.y + 20 * k, lv.primary, 130 * k);
        this.floatText(W / 2, 90, `NÍVEL ${e.level}`, '#D4AF65', 26);
        break;
      case 'TECHNOLOGY_UNLOCKED':
        this.rings.push(
          { x: W / 2, y: H / 2, r: 10, life: 1, color: C.violet },
          { x: W / 2, y: H / 2, r: 50, life: 1, color: C.blue },
        );
        for (let i = 0; i < 22; i++) this.burst(W / 2, H / 2, C.violet, 160);
        this.floatText(W / 2, 120, 'Conhecimento adquirido', '#A78BFA', 22);
        break;
      case 'OBJECTIVE_COMPLETED':
        this.floatText(W / 2, 150, 'Objetivo concluído!', '#4ADE80', 22);
        break;
      default:
        break;
    }
  }

  private burst(x: number, y: number, color: number, speed: number) {
    if (this.reduced.matches || this.parts.length >= 160) return;
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    this.parts.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 40,
      life: 0.8,
      max: 0.8,
      r: 2 + Math.random() * 2,
      color,
    });
  }
  private fly(x: number, y: number, color: number) {
    if (this.reduced.matches || this.parts.length >= 160) return;
    this.parts.push({
      x: x + (Math.random() - 0.5) * 30,
      y,
      vx: 0,
      vy: 0,
      life: 1.2,
      max: 1.2,
      r: 3.5,
      color,
      home: true,
    });
  }
  private floatText(x: number, y: number, text: string, color: string, size = 20) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'Consolas, monospace',
        fontSize: `${size}px`,
        color,
        stroke: '#0B0D14',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(5);
    this.tweens.add({
      targets: t,
      y: y - (this.reduced.matches ? 0 : 36),
      alpha: 0,
      duration: 850,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000;
    const st = useGame.getState();
    const world = st.snapshot?.world;
    const g = this.g;
    g.clear();
    const gm = this.geo(world?.w ?? 1, world?.h ?? 1);
    const cells = world?.cells ?? [];
    const reduced = this.reduced.matches;
    const tt = reduced ? 0 : time / 1000;
    for (let i = 0; i < this.used; i++) this.actors[i]!.setVisible(false);
    this.used = 0;
    this.downLabel?.setVisible(false);
    const { pan, zoom: goalZoom } = st.view;
    this.zoomLevel += (goalZoom - this.zoomLevel) * (reduced ? 1 : 1 - Math.exp(-dt * 16));
    if (Math.abs(this.zoomLevel - goalZoom) < 0.001) this.zoomLevel = goalZoom;
    const zoom = this.zoomLevel;
    this.cameras.main.setZoom(zoom);
    if (world?.dun.active) {
      this.drawLabels(gm, false);
      this.cameras.main.centerOn(pan?.x ?? W / 2, pan?.y ?? H / 2);
      const tile = drawDungeon(
        g,
        world,
        tt,
        {
          pool: this.dunTexts,
          make: (s) =>
            this.add
              .text(0, 0, s, {
                fontFamily: 'Consolas, monospace',
                fontSize: '11px',
                color: '#e8eaf0',
                stroke: '#0B0D14',
                strokeThickness: 3,
              })
              .setDepth(4),
        },
        st.view.coords,
      );
      if (tile)
        this.actor(
          st.campaign?.language ?? 'python',
          tile.hx,
          tile.hy + tile.cs * 0.44,
          tile.cs * 0.8,
          tile.cs * 0.89,
        );
      return;
    }
    for (const t of this.dunTexts) t.setVisible(false);
    if (this.swing < 1) this.swing = Math.min(1, this.swing + dt / 0.32);
    this.squash = Math.max(0, this.squash - dt * 4);
    this.arrow.life = Math.max(0, this.arrow.life - dt * 2.2);

    // câmera: zoom do jogador; com zoom > 1 a câmera segue o guerreiro
    const target = world ? this.center(gm, world.x, world.y) : { x: W / 2, y: H / 2 };
    if (!this.pos.set) this.pos = { ...target, set: true };
    const f = reduced ? 1 : 1 - Math.exp(-dt * 18);
    this.pos.x += (target.x - this.pos.x) * f;
    this.pos.y += (target.y - this.pos.y) * f;
    const follow = st.view.follow && zoom > 1 && !world?.enc?.active && !world?.training.active;
    const ease = reduced || pan ? 1 : 1 - Math.exp(-dt * 9);
    this.camX += ((pan?.x ?? (follow ? this.pos.x : W / 2)) - this.camX) * ease;
    this.camY += ((pan?.y ?? (follow ? this.pos.y : H / 2)) - this.camY) * ease;
    this.cameras.main.centerOn(this.camX, this.camY);

    if (!reduced)
      for (const m of this.motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.life += dt * 0.2;
        if (m.y < -5 || m.life > 1.2) {
          m.x = Math.random() * W;
          m.y = H + 5;
          m.life = 0;
        }
        g.fillStyle(m.color, 0.65 * Math.sin(Math.min(1, m.life) * Math.PI));
        g.fillRect(m.x, m.y, m.r, m.r);
      }

    const k = gm.cs / UNIT;
    if (world?.enc?.active || world?.training.active || world?.hero.downUntil) {
      this.drawLabels(gm, false);
      if (world.enc?.active) this.drawEncounter(g, world, dt, tt);
      else this.drawStage(g, world, dt, tt);
    } else {
      if (gm.w * gm.h > 1) this.drawBoard(g, gm, world?.x ?? 0, world?.y ?? 0, dt, tt);
      this.drawLabels(gm, st.view.coords);
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i]!;
        const x = i % gm.w;
        const y = Math.floor(i / gm.w);
        const p = this.center(gm, x, y);
        const cur = this.appear[i] ?? 1;
        this.appear[i] = c.alive ? Math.min(1, cur + dt * 3) : Math.max(0, cur - dt * 3.2);
        if (st.view.heatmap) {
          const isV2 = (world?.economyVersion ?? 1) >= 2;
          let adjSkel = false;
          if (c.mon?.type === 'Skeleton' && (c.mon.state === 'MATERIALIZING' || c.mon.state === 'READY')) {
            for (const [dx, dy] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ] as const) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && ny >= 0 && nx < gm.w && ny < gm.h) {
                const nm = world?.cells[ny * gm.w + nx]?.mon;
                if (nm?.type === 'Skeleton' && (nm.state === 'MATERIALIZING' || nm.state === 'READY'))
                  adjSkel = true;
              }
            }
          }
          const unblessedCrys = isV2 && c.mon?.type === 'CrystalElemental' && c.bless === 0;
          const lowCircle =
            isV2 && c.surface === 'circle' && (c.circleUses ?? 0) >= CONFIG.v2.circleMaxUses - 1;
          const failedGolem = c.mon?.state === 'FAILED';
          const heatCol =
            adjSkel || failedGolem
              ? 0xef4444
              : unblessedCrys || lowCircle
                ? 0xf59e0b
                : c.bless > 0
                  ? 0x22c55e
                  : null;
          if (heatCol !== null) {
            g.fillStyle(heatCol, 0.28);
            g.fillRect(p.x - gm.cs * 0.48, p.y - gm.cs * 0.48, gm.cs * 0.96, gm.cs * 0.96);
          }
        }
        if (c.surface === 'circle')
          this.drawCircle(
            g,
            p.x,
            p.y,
            gm.cs,
            tt,
            (world?.economyVersion ?? 1) >= 2 ? CONFIG.v2.circleMaxUses - (c.circleUses ?? 0) : undefined,
          );
        this.drawLoot(g, c, p.x + 95 * k, p.y + 60 * k, k);
        if (c.bless > 0) {
          // solo abençoado: brilho aquático + 1 a 4 anéis pulsantes
          g.fillStyle(0x0284c7, 0.12 + (c.bless / 1000) * 0.14);
          g.fillRect(p.x - gm.cs * 0.46, p.y - gm.cs * 0.46, gm.cs * 0.92, gm.cs * 0.92);
          const rings = Math.min(4, Math.ceil(c.bless / 250));
          for (let r = 0; r < rings; r++) {
            g.lineStyle(2, 0x67e8f9, 0.35 + Math.sin(tt * 3 + r) * 0.15);
            g.strokeEllipse(p.x + 95 * k, p.y + 70 * k, (110 + r * 14) * k, (30 + r * 4) * k);
          }
        }
        if (c.mon?.state === 'FUSION_MEMBER') continue;
        if (c.mon) {
          const isV2 = (world?.economyVersion ?? 1) >= 2;
          let adjCount = 0;
          if (c.mon.type === 'Skeleton' && (c.mon.state === 'MATERIALIZING' || c.mon.state === 'READY')) {
            const dirs: [number, number][] = [
              [1, 0],
              [0, 1],
              [-1, 0],
              [0, -1],
            ];
            for (const [dx, dy] of dirs) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= gm.w || ny >= gm.h) continue;
              const nm = world?.cells[ny * gm.w + nx]?.mon;
              if (nm?.type === 'Skeleton' && (nm.state === 'MATERIALIZING' || nm.state === 'READY')) {
                adjCount++;
                if (isV2 && (dx > 0 || dy > 0)) {
                  const np = this.center(gm, nx, ny);
                  g.lineStyle(3, 0xf87171, 0.45 + Math.sin(tt * 5) * 0.2);
                  g.lineBetween(p.x, p.y, np.x, np.y);
                }
              }
            }
          }
          const slowed = isV2 && (adjCount > 0 || (c.mon.type === 'CrystalElemental' && c.bless === 0));
          this.drawCreature(g, c.mon, p.x + 95 * k, p.y + 60 * k, k, tt, world?.tick ?? 0, isV2, slowed);
          if (c.mon.corrupt && c.mon.state !== 'DEFEATED') {
            // corrupção: aura roxa + marca em X (visível sem depender de cor)
            const cx = p.x + 95 * k;
            const cy = p.y - 10 * k;
            g.fillStyle(0x7e22ce, 0.28 + Math.sin(tt * 4) * 0.08);
            g.fillEllipse(cx, cy, 120 * k, 150 * k);
            g.lineStyle(4, 0xe9d5ff, 0.9);
            g.lineBetween(cx - 14 * k, cy - 74 * k, cx + 14 * k, cy - 46 * k);
            g.lineBetween(cx + 14 * k, cy - 74 * k, cx - 14 * k, cy - 46 * k);
          }
          const s = c.mon.syn;
          if (s && !s.used && c.mon.state !== 'DEFEATED') {
            const q = this.center(gm, s.x, s.y);
            g.lineStyle(3, C.gold, 0.45 + Math.sin(tt * 4) * 0.2);
            g.lineBetween(p.x, p.y, q.x, q.y);
            g.strokeCircle(q.x, q.y, gm.cs * 0.2);
          }
          continue;
        }
        const current = x === world?.x && y === world?.y;
        const share = this.occupancy[i] ?? Number(current);
        this.occupancy[i] = share + (Number(current) - share) * f;
        this.drawSlime(g, c, this.appear[i]!, p.x + 95 * k, p.y + 60 * k, k, tt, current, this.occupancy[i]!);
      }
      for (const f of world?.fusions ?? []) this.drawColossus(g, gm, f, tt);
      if (world?.serpent?.active) {
        const sp = world.serpent;
        // Rastro Rúnico (Modo Serpente): segmentos conectados + Essência Rúnica pulsante
        for (let idx = 0; idx < sp.trail.length; idx++) {
          const [tx, ty] = sp.trail[idx]!;
          const tp = this.center(gm, tx, ty);
          const ratio = (idx + 1) / sp.trail.length;
          g.fillStyle(0xa78bfa, 0.22 + ratio * 0.45);
          g.fillRoundedRect(tp.x - gm.cs * 0.28, tp.y - gm.cs * 0.28, gm.cs * 0.56, gm.cs * 0.56, 8);
          if (idx > 0) {
            const [px, py] = sp.trail[idx - 1]!;
            const pp = this.center(gm, px, py);
            g.lineStyle(Math.max(4, gm.cs * 0.14), 0xc4b5fd, 0.65);
            g.lineBetween(pp.x, pp.y, tp.x, tp.y);
          }
        }
        const ap = this.center(gm, sp.apple[0], sp.apple[1]);
        const ar = gm.cs * (0.18 + Math.sin(tt * 6) * 0.04);
        g.fillStyle(0xfbbf24, 0.35);
        g.fillCircle(ap.x, ap.y, ar * 1.6);
        g.fillStyle(0xfef08a, 0.95);
        g.fillCircle(ap.x, ap.y, ar);
        g.lineStyle(2, 0xd97706, 0.9);
        g.strokeCircle(ap.x, ap.y, ar);
      }
      if (world?.eco.energyActive) {
        const pulse = 0.5 + Math.sin(tt * 10) * 0.25;
        g.lineStyle(3, 0xfde047, pulse);
        g.strokeCircle(this.pos.x - 85 * k, this.pos.y + 20 * k, 70 * k);
        g.lineStyle(2, 0xfde047, pulse * 0.6);
        g.strokeCircle(this.pos.x - 85 * k, this.pos.y + 20 * k, 88 * k);
      }
      const other = st.campaignWorld;
      const production: { id: number; x: number; y: number }[] = other?.guild
        ? [
            ...(st.selected !== 1 && !other.dun.active && !other.enc && !other.training.active
              ? [{ id: 1, x: other.x, y: other.y }]
              : []),
            ...other.guild.members
              .filter((m) => m.id !== st.selected && !m.dun.active && !m.enc && !m.team && !m.training.active)
              .map((m) => ({ id: m.id, x: m.x, y: m.y })),
          ]
        : [];
      const AGENT_COLORS = [0x38bdf8, 0xa78bfa, 0xfbbf24, 0x34d399, 0xfb7185, 0x67e8f9];
      const runningIds = new Set(
        (st.snapshot?.guild?.members ?? []).filter((m) => m.status === 'RUNNING').map((m) => m.id),
      );
      const heroId = st.campaign?.language ?? 'python';
      const counts = new Map<number, number>();
      for (const member of production) {
        const index = member.y * gm.w + member.x;
        const offset = counts.get(index) ?? 0;
        counts.set(index, offset + 1);
        const target = this.center(gm, member.x, member.y);
        const tx = target.x - 42 * k + (offset % 4) * 24 * k;
        const ty = target.y + 42 * k - Math.floor(offset / 4) * 20 * k;
        const prev = this.agentPos.get(member.id);
        const ax = prev ? prev.x + (tx - prev.x) * f : tx;
        const ay = prev ? prev.y + (ty - prev.y) * f : ty;
        this.agentPos.set(member.id, { x: ax, y: ay });
        const col = AGENT_COLORS[(member.id - 1) % AGENT_COLORS.length]!;
        const active = runningIds.has(member.id);
        const ak = (k < 0.5 ? k * 1.25 : k) * 0.68;
        g.fillStyle(col, active ? 0.25 : 0.14);
        g.fillEllipse(ax, ay + 24 * ak, 92 * ak, 22 * ak);
        g.lineStyle(2, col, active ? 0.7 + Math.sin(tt * 6 + member.id) * 0.25 : 0.45);
        g.strokeEllipse(ax, ay + 24 * ak, 98 * ak, 24 * ak);
        const bob = active ? Math.sin(tt * 5 + member.id) * 2.5 : 0;
        this.actor(heroId, ax, ay + 24 * ak + bob * ak, 126 * ak, 138 * ak).setAlpha(active ? 0.96 : 0.72);
      }
      this.hurtAnim = Math.max(0, this.hurtAnim - dt * 4);
      this.moveHop = Math.max(0, this.moveHop - dt * 5);
      for (const tg of this.trailGhosts) {
        tg.life -= dt * 3.2;
        if (tg.life > 0) {
          g.fillStyle(tg.color, tg.life * 0.28);
          g.fillEllipse(tg.x, tg.y + 18 * k, 72 * k, 22 * k);
        }
      }
      this.trailGhosts = this.trailGhosts.filter((tg) => tg.life > 0);
      this.drawWarrior(g, this.pos.x - 85 * k, this.pos.y + 60 * k, k < 0.5 ? k * 1.25 : k, tt);
      this.drawArrow(g, gm);
    }

    if (this.bossBanner) {
      this.bossBanner.life -= dt;
      if (this.bossBanner.life <= 0) {
        this.bossBanner = null;
        this.bossBannerText?.setVisible(false);
      } else {
        const a = Math.min(1, this.bossBanner.life * 1.4);
        g.fillStyle(0x070c17, 0.82 * a);
        g.fillRect(W / 2 - 190, 26, 380, 38);
        g.lineStyle(2, 0xd4af65, a);
        g.strokeRect(W / 2 - 190, 26, 380, 38);
        if (!this.bossBannerText) {
          this.bossBannerText = this.add
            .text(W / 2, 45, '', {
              fontFamily: 'system-ui, sans-serif',
              fontSize: '18px',
              fontStyle: 'bold',
              color: '#fde68a',
            })
            .setOrigin(0.5)
            .setDepth(20);
        }
        this.bossBannerText.setText(`⚔ CHEFE · ${this.bossBanner.name}`).setAlpha(a).setVisible(true);
      }
    }

    for (const r of this.rings) {
      r.r += 130 * dt * Math.max(0.35, k * 1.5);
      r.life -= dt * 1.5;
      g.lineStyle(3, r.color, Math.max(0, r.life));
      g.strokeCircle(r.x, r.y, r.r);
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    const hud = { x: this.camX + W / 2 / zoom - 24 / zoom, y: this.camY - H / 2 / zoom + 14 / zoom };
    for (const p of this.parts) {
      p.life -= dt;
      if (p.home) {
        p.vx += (hud.x - p.x) * 5 * dt;
        p.vy += (hud.y - p.y) * 5 * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        if (p.life > 0.9) p.vy -= 120 * dt;
      } else p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.fillStyle(p.color, Math.max(0, p.life / p.max));
      g.fillCircle(p.x, p.y, p.r);
    }
    this.parts = this.parts.filter((p) => p.life > 0);
  }

  private drawBoard(g: Phaser.GameObjects.Graphics, gm: Geo, cx: number, cy: number, dt: number, t: number) {
    const { w, h, cs, ox, oy } = gm;
    g.fillStyle(0x071720, 1);
    g.fillRect(ox - 12, oy - 12, cs * w + 24, cs * h + 24);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = this.center(gm, x, y);
        g.fillStyle((x + y) % 2 === 0 ? 0x264253 : 0x1e3547, 1);
        g.fillRect(p.x - cs / 2, p.y - cs / 2, cs, cs);
        g.lineStyle(1, 0x44677b, 0.8);
        g.strokeRect(p.x - cs / 2, p.y - cs / 2, cs, cs);
        g.fillStyle(0x98ccd4, 0.15);
        g.fillRect(p.x - cs / 2 + 2, p.y - cs / 2 + 2, cs - 4, Math.min(3, cs * 0.04));
        g.fillStyle(0x051424, 0.35);
        g.fillRect(p.x - cs / 2 + 2, p.y + cs / 2 - 4, cs - 4, 3);
        const fl = this.flash.get(y * w + x);
        if (fl) {
          g.fillStyle(C.gold, Math.min(0.45, fl * 0.3));
          g.fillRect(p.x - cs / 2, p.y - cs / 2, cs, cs);
          const left = fl - dt;
          if (left <= 0) this.flash.delete(y * w + x);
          else this.flash.set(y * w + x, left);
        }
      }
    const o = this.center(gm, 0, 0);
    const m = Math.max(8, cs * 0.08);
    g.fillStyle(C.gold, 0.9);
    g.fillTriangle(
      o.x - cs / 2 + 2,
      o.y + cs / 2 - 2,
      o.x - cs / 2 + 2 + m,
      o.y + cs / 2 - 2,
      o.x - cs / 2 + 2,
      o.y + cs / 2 - 2 - m,
    );
    g.lineStyle(2, C.gold, 1);
    g.strokeRect(ox - 4, oy - 4, cs * w + 8, cs * h + 8);
    const cp = this.center(gm, cx, cy);
    g.lineStyle(3, C.violet, 0.6 + Math.sin(t * 4) * 0.3);
    g.strokeRect(cp.x - cs / 2 + 2, cp.y - cs / 2 + 2, cs - 4, cs - 4);
  }

  private drawLabels(gm: Geo, coords: boolean) {
    const key = coords ? `${gm.w}x${gm.h}` : '';
    if (key === this.labelGrid) return;
    this.labelGrid = key;
    const need = coords ? gm.w * gm.h : 0;
    while (this.labels.length < need)
      this.labels.push(
        this.add
          .text(0, 0, '', {
            fontFamily: 'ui-monospace, monospace',
            fontSize: '11px',
            color: '#d6ebe9',
            stroke: '#0a1621',
            strokeThickness: 2,
          })
          .setDepth(3),
      );
    this.labels.forEach((l, i) => {
      l.setVisible(i < need);
      if (i >= need) return;
      const x = i % gm.w;
      const y = Math.floor(i / gm.w);
      const p = this.center(gm, x, y);
      l.setText(`${x},${y}`)
        .setPosition(p.x - gm.cs / 2 + 4, p.y - gm.cs / 2 + 2)
        .setFontSize(Math.max(8, Math.min(14, gm.cs * 0.16)));
    });
  }

  private drawArrow(g: Phaser.GameObjects.Graphics, gm: Geo) {
    if (this.arrow.life <= 0) return;
    const d = ({ North: [0, -1], South: [0, 1], East: [1, 0], West: [-1, 0] } as Record<string, number[]>)[
      this.arrow.dir
    ];
    if (!d) return;
    const dx = d[0]!;
    const dy = d[1]!;
    const s = Math.max(10, gm.cs * 0.18);
    const x = this.pos.x + dx * gm.cs * 0.38;
    const y = this.pos.y + dy * gm.cs * 0.38;
    g.fillStyle(C.blue, this.arrow.life * 0.9);
    g.fillTriangle(
      x + dx * s * 0.5,
      y + dy * s * 0.5,
      x - dy * s * 0.4 - dx * s * 0.3,
      y + dx * s * 0.4 - dy * s * 0.3,
      x + dy * s * 0.4 - dx * s * 0.3,
      y - dx * s * 0.4 - dy * s * 0.3,
    );
  }

  /** Golem Colossal: uma única criatura cobrindo o quadrado n×n (âncora no canto sudoeste). */
  private drawColossus(
    g: Phaser.GameObjects.Graphics,
    gm: Geo,
    f: { size: number; ax: number; ay: number; hp: number; maxHp: number },
    t: number,
  ) {
    const sw = this.center(gm, f.ax, f.ay);
    const ne = this.center(gm, f.ax + f.size - 1, f.ay + f.size - 1);
    const pad = gm.cs * 0.08;
    const x0 = sw.x - gm.cs / 2 + pad;
    const x1 = ne.x + gm.cs / 2 - pad;
    const y0 = ne.y - gm.cs / 2 + pad;
    const y1 = sw.y + gm.cs / 2 - pad;
    const w = x1 - x0;
    const h = y1 - y0;
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse((x0 + x1) / 2, y1, w * 0.95, h * 0.07);
    g.fillStyle(0x78716c, 1);
    g.fillRect(x0, y0 + h * 0.12, w, h * 0.88);
    g.fillStyle(0x57534e, 1);
    g.fillRect(x0, y0 + h * 0.12, w, h * 0.12);
    g.fillRect(x0 - w * 0.04, y0 + h * 0.3, w * 0.08, h * 0.4);
    g.fillRect(x1 - w * 0.04, y0 + h * 0.3, w * 0.08, h * 0.4);
    const glow = 0.7 + Math.sin(t * 3) * 0.2;
    // aura dourada proporcional ao tamanho da fusão
    g.lineStyle(3, 0xfbbf24, 0.25 + Math.sin(t * 2.5) * 0.12);
    g.strokeRect(x0 - 4, y0 + h * 0.12 - 4, w + 8, h * 0.88 + 8);
    // coroa rúnica no topo do Colosso
    g.fillStyle(0xd4af65, 0.95);
    g.fillTriangle(x0 + w * 0.28, y0 + h * 0.12, x0 + w * 0.36, y0 + h * 0.06, x0 + w * 0.44, y0 + h * 0.12);
    g.fillTriangle(x0 + w * 0.42, y0 + h * 0.12, x0 + w * 0.5, y0 + h * 0.04, x0 + w * 0.58, y0 + h * 0.12);
    g.fillTriangle(x0 + w * 0.56, y0 + h * 0.12, x0 + w * 0.64, y0 + h * 0.06, x0 + w * 0.72, y0 + h * 0.12);
    // olhos e fissura energética central
    g.fillStyle(0xfbbf24, glow);
    g.fillRect(x0 + w * 0.22, y0 + h * 0.34, w * 0.18, h * 0.07);
    g.fillRect(x0 + w * 0.6, y0 + h * 0.34, w * 0.18, h * 0.07);
    g.fillStyle(0xfef08a, glow * 0.8);
    g.fillRect(x0 + w * 0.46, y0 + h * 0.52, w * 0.08, h * 0.28);
    g.lineStyle(4, 0xd4af65, 1);
    g.strokeRect(x0, y0 + h * 0.12, w, h * 0.88);
    // barra de vida da fusão
    g.fillStyle(0x0b0d14, 0.8);
    g.fillRect(x0, y0 + h * 0.01, w, h * 0.04);
    g.fillStyle(0xf87171, 1);
    g.fillRect(x0, y0 + h * 0.01, w * Math.max(0, f.hp / f.maxHp), h * 0.04);
  }

  private drawCircle(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cs: number,
    t: number,
    charges?: number,
  ) {
    const r = cs * 0.4;
    const low = charges !== undefined && charges <= 1;
    const col = low ? 0xf59e0b : C.violet;
    g.lineStyle(2, col, 0.55 + Math.sin(t * 2) * 0.15);
    g.strokeCircle(x, y + cs * 0.05, r);
    g.strokeCircle(x, y + cs * 0.05, r * 0.72);
    const nodes = charges !== undefined ? CONFIG.v2.circleMaxUses : 5;
    for (let i = 0; i < nodes; i++) {
      const a = (i / nodes) * Math.PI * 2 - Math.PI / 2 + t * 0.2;
      const lit = charges === undefined || i < charges;
      g.fillStyle(lit ? col : 0x334155, lit ? 0.8 : 0.4);
      g.fillCircle(x + Math.cos(a) * r, y + cs * 0.05 + Math.sin(a) * r, Math.max(2.5, cs * 0.025));
    }
  }

  /** Cada criatura tem silhueta e paleta próprias; o estado muda opacidade/cor (nunca só a cor). */
  private drawCreature(
    g: Phaser.GameObjects.Graphics,
    m: Monster,
    x0: number,
    y0: number,
    k: number,
    t: number,
    tick: number,
    isV2 = false,
    slowed = false,
  ) {
    const baseMat =
      (isV2 ? (CONFIG.v2.materialization as Partial<Record<string, number>>)[m.type] : undefined) ??
      enemyDef(m.type)?.materializationTicks ??
      100;
    const prog =
      m.state === 'MATERIALIZING'
        ? Math.max(
            0.08,
            Math.min(
              1,
              m.work !== undefined ? 1 - m.work / (baseMat * 1000) : 1 - (m.readyAt - tick) / baseMat,
            ),
          )
        : 1;
    const a = prog;
    const bob = Math.sin(t * 2.2 + m.id) * 3;
    g.save();
    g.translateCanvas(x0, y0);
    g.scaleCanvas(k, k);
    g.fillStyle(0x000000, 0.35 * a);
    g.fillEllipse(0, 6, 92, 16);
    switch (m.type) {
      case 'Skeleton': {
        this.actor('skeleton', x0, y0 + 6 * k, 112 * k, (124 + bob) * k).setAlpha(a);
        break;
      }
      case 'CrystalElemental': {
        const pulse = 1 + Math.sin(t * 3 + m.id) * 0.04;
        g.fillStyle(0x38bdf8, 0.9 * a);
        g.fillTriangle(0, -118 * pulse + bob, -34, -52 + bob, 34, -52 + bob);
        g.fillTriangle(-34, -52 + bob, 34, -52 + bob, 0, -4);
        g.fillStyle(0xbae6fd, 0.7 * a);
        g.fillTriangle(0, -118 * pulse + bob, -34, -52 + bob, -6, -52 + bob);
        g.lineStyle(2, 0x0369a1, a);
        g.strokeTriangle(0, -118 * pulse + bob, -34, -52 + bob, 34, -52 + bob);
        break;
      }
      case 'Golem': {
        const failed = m.state === 'FAILED';
        const member = m.state === 'FUSION_MEMBER';
        g.fillStyle(failed ? 0x7f1d1d : 0x78716c, a);
        g.fillRect(-42, -96, 84, 92);
        g.fillStyle(failed ? 0x450a0a : 0x57534e, a);
        g.fillRect(-42, -96, 84, 14);
        g.fillStyle(failed ? 0x9ca3af : 0xfbbf24, a);
        if (failed) {
          g.lineStyle(3, 0x0b0d14, 1);
          g.lineBetween(-30, -70, -10, -50);
          g.lineBetween(-10, -70, -30, -50);
          g.lineBetween(10, -70, 30, -50);
          g.lineBetween(30, -70, 10, -50);
          g.lineBetween(-20, -96, 4, -40);
          g.lineBetween(4, -40, -8, -6);
        } else {
          g.fillRect(-26, -70, 18, 10);
          g.fillRect(8, -70, 18, 10);
        }
        if (member) {
          g.lineStyle(4, C.gold, 0.9);
          g.strokeRect(-46, -100, 92, 100);
        }
        break;
      }
      case 'EnergyElemental': {
        const r = 22 + m.power * 1.6;
        const glow = 0.5 + Math.sin(t * 5 + m.id) * 0.2;
        g.fillStyle(0xfacc15, 0.25 * a * glow);
        g.fillCircle(0, -52 + bob, r * 1.6);
        g.fillStyle(0xfde047, a);
        g.fillCircle(0, -52 + bob, r);
        g.fillStyle(0xffffff, 0.8 * a);
        g.fillCircle(-r * 0.3, -52 - r * 0.3 + bob, r * 0.28);
        g.lineStyle(2, 0xca8a04, a);
        for (let i = 0; i < 6; i++) {
          const an = (i / 6) * Math.PI * 2 + t * 1.5;
          g.lineBetween(
            Math.cos(an) * r * 1.1,
            -52 + bob + Math.sin(an) * r * 1.1,
            Math.cos(an) * r * 1.5,
            -52 + bob + Math.sin(an) * r * 1.5,
          );
        }
        break;
      }
      case 'RuneGuardian': {
        g.fillStyle(0x4c1d95, a);
        g.fillRect(-34, -104, 68, 100);
        g.fillTriangle(-34, -104, 34, -104, 0, -122);
        g.lineStyle(3, 0xc4b5fd, a);
        g.lineBetween(0, -92, 0, -50);
        g.lineBetween(-16, -76, 16, -62);
        g.lineBetween(16, -76, -16, -62);
        g.strokeCircle(0, -30, 10);
        break;
      }
      default:
        break;
    }
    if (m.state === 'MATERIALIZING') {
      const ringCol = slowed ? 0xf59e0b : C.violet;
      g.lineStyle(3, ringCol, 0.3);
      g.strokeCircle(0, -50, 46);
      g.lineStyle(4, ringCol, 0.9);
      g.beginPath();
      g.arc(0, -50, 46, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2, false);
      g.strokePath();
    }
    g.restore();
  }

  private drawLoot(g: Phaser.GameObjects.Graphics, c: Cell, x0: number, y0: number, k: number) {
    g.save();
    g.translateCanvas(x0, y0);
    g.scaleCanvas(k, k);
    for (let i = 0; i < Math.min(c.loot.coins, 6); i++) {
      const x = -70 + i * 13;
      g.fillStyle(C.gold, 1);
      g.fillEllipse(x, 36, 11, 6);
      g.lineStyle(1, 0x8a6d2f, 1);
      g.strokeEllipse(x, 36, 11, 6);
    }
    for (let i = 0; i < Math.min(c.loot.jelly, 6); i++) {
      g.fillStyle(C.green, 0.85);
      g.fillEllipse(28 + i * 12, 36, 10, 8);
    }
    const extra: [number, number, number][] = [
      [c.loot.bones, 0xe8e4d4, 52],
      [c.loot.crystals, 0x38bdf8, 40],
      [c.loot.cores, 0x78716c, 28],
      [c.loot.energy, 0xfde047, 16],
      [c.loot.runes, 0xc4b5fd, 4],
    ];
    for (const [n, col, dy] of extra)
      for (let i = 0; i < Math.min(n, 5); i++) {
        g.fillStyle(col, 1);
        g.fillRect(-70 + i * 11, 36 + dy / 4, 8, 8);
      }
    g.restore();
  }

  private drawSlime(
    g: Phaser.GameObjects.Graphics,
    c: Cell,
    a: number,
    x0: number,
    y0: number,
    k: number,
    t: number,
    current: boolean,
    share: number,
  ) {
    if (a <= 0.01) return;

    const pulse = Math.sin(t * 2.4 + c.variant * 6) * 0.05;
    const sq = current ? this.squash : 0;
    const grow = c.alive ? 1 - Math.pow(1 - a, 3) * 0.9 + Math.sin(a * Math.PI) * 0.08 : a;
    const sx = (1 + pulse + sq * 0.35) * grow;
    const sy = (1 - pulse - sq * 0.3) * grow * (c.alive ? 1 : 0.7 + a * 0.3);
    const feet = y0 + 36 * k;
    const scale = k < 0.5 ? 1.66 - share * 0.34 : 1;
    const x = x0 - (k < 0.5 ? (1 - share) * 82 * k : 0);
    g.fillStyle(0x03111a, 0.55 * a);
    g.fillEllipse(x, feet, 104 * grow * k * scale, 20 * grow * k);
    this.actor('slime', x, feet, 118 * sx * k * scale, 78 * sy * k * scale).setAlpha(a);
  }

  /** Palco do campo de treinamento: lê só o estado do motor (training, hero, skills.fx); flashes vêm de eventos. */
  private drawStage(
    g: Phaser.GameObjects.Graphics,
    w: NonNullable<ReturnType<typeof useGame.getState>['snapshot']>['world'],
    dt: number,
    t: number,
  ) {
    const f = this.stageFx;
    for (const key of ['enemy', 'hero', 'heal'] as const) f[key] = Math.max(0, f[key] - dt * 3.5);
    const tr = w.training;
    const down = w.hero.downUntil > 0;
    const eq = equipmentTotals(w.inv);
    const maxHp = computeStats(w.level, eq.stats).maxHealth;
    const hero = heroAt(w.hero, w.tick, w.level, eq.stats);
    const hx = W / 2 - 140;
    const ex = W / 2 + 140;
    const gy = H / 2 + 70;
    this.drawWarrior(g, hx, gy + (down ? 30 : 0), 1, t);
    if (f.hero > 0) {
      g.fillStyle(0xe8574a, f.hero * 0.45);
      g.fillCircle(hx, gy - 20, 70);
    }
    if (f.heal > 0) {
      g.lineStyle(3, C.green, f.heal);
      g.strokeCircle(hx, gy - 20, 60 + (1 - f.heal) * 40);
    }
    this.bar(g, hx - 60, gy - 120, 120, hero.hp / Math.max(1, maxHp), 0x4ade80, down ? 'CAÍDO' : null);
    // efeitos do aventureiro e do inimigo: letras/ícones, não só cor
    let ix = hx - 60;
    const iy = gy + 74;
    let jx = ex - 60;
    for (const fx of w.skills.fx) {
      const d = effectDef(fx.id);
      const mine = d?.target !== 'enemy';
      const lx = mine ? ix : jx;
      g.fillStyle(mine ? 0x1d3b2a : 0x3b1d1d, 0.95);
      g.fillRoundedRect(lx, mine ? iy : gy + 74, 30, 22, 4);
      g.lineStyle(1, mine ? C.green : 0xe8574a, 1);
      g.strokeRoundedRect(lx, mine ? iy : gy + 74, 30, 22, 4);
      if (mine) ix += 34;
      else jx += 34;
    }
    if (tr.active && tr.present) {
      const def = trainingDef(tr.kind);
      const k = 1 + f.enemy * 0.08;
      g.save();
      g.translateCanvas(ex, gy);
      g.scaleCanvas(k, k);
      if (tr.kind === 'Skeleton' || tr.kind === 'Slime') {
        const skeleton = tr.kind === 'Skeleton';
        this.actor(
          skeleton ? 'skeleton' : 'slime',
          ex,
          gy + 32,
          120 * k,
          (skeleton ? 126 : 80) * k + Math.sin(t * 2) * 3,
        ).setAlpha(1 - f.enemy * 0.55);
      } else this.drawTrainingEnemy(g, tr.kind, t, f.enemy);
      g.restore();
      this.bar(g, ex - 60, gy - 120, 120, tr.enemyHp / Math.max(1, def?.hp ?? 1), 0xe8574a, null);
      f.dead = 1;
    } else if (tr.active) {
      // reaparecimento: anel que fecha até o próximo nascimento
      const left = Math.max(0, tr.spawnAt - w.tick);
      g.lineStyle(3, C.violet, 0.8);
      g.strokeCircle(ex, gy - 20, 20 + Math.min(60, left / 2));
      if (f.dead > 0) f.dead = Math.max(0, f.dead - dt * 2);
      g.fillStyle(0xffffff, f.dead * 0.2);
      g.fillCircle(ex, gy - 20, 50 * (1 - f.dead + 0.4));
    }
  }

  /** Centro (em pixels) de uma célula do encontro. North = +y (para cima na tela). */
  private encGeo(en: { w: number; h: number }) {
    const cs = Math.min(70, (W - 160) / en.w, (H - 210) / en.h);
    return { cs, x0: W / 2 - (en.w * cs) / 2, y0: 96 + (H - 210 - en.h * cs) / 2 };
  }
  private encCell(en: { w: number; h: number }, x: number, y: number) {
    const gm = this.encGeo(en);
    return { x: gm.x0 + (x + 0.5) * gm.cs, y: gm.y0 + (en.h - 1 - y + 0.5) * gm.cs };
  }

  private drawEncounter(
    g: Phaser.GameObjects.Graphics,
    w: NonNullable<ReturnType<typeof useGame.getState>['snapshot']>['world'],
    dt: number,
    t: number,
  ) {
    const en = w.enc!;
    const gm = this.encGeo(en);
    const cs = gm.cs;
    g.fillStyle(0x0b0d14, 1);
    g.fillRoundedRect(40, 56, W - 80, H - 100, 14);
    g.lineStyle(2, C.violet, 0.6);
    g.strokeRoundedRect(40, 56, W - 80, H - 100, 14);
    for (let y = 0; y < en.h; y++)
      for (let x = 0; x < en.w; x++) {
        const p = this.encCell(en, x, y);
        g.fillStyle((x + y) % 2 ? 0x161a28 : 0x1c2133, 1);
        g.fillRect(p.x - cs / 2, p.y - cs / 2, cs, cs);
      }
    // paredes sólidas
    g.lineStyle(4, 0x6b7280, 1);
    g.strokeRect(gm.x0, gm.y0, en.w * cs, en.h * cs);
    // ataques anunciados: hachura diagonal + cantos + barra de tempo (forma, não só cor)
    for (const tg of en.tele) {
      const frac = Math.min(1, Math.max(0, (w.tick - tg.start) / Math.max(1, tg.impact - tg.start)));
      const pulse = 0.28 + 0.12 * Math.sin(t * 10);
      for (const [cx, cy] of tg.cells) {
        const p = this.encCell(en, cx, cy);
        const x0 = p.x - cs / 2;
        const y0 = p.y - cs / 2;
        g.fillStyle(0xe8574a, pulse + frac * 0.2);
        g.fillRect(x0 + 2, y0 + 2, cs - 4, cs - 4);
        g.lineStyle(2, 0xfca5a5, 0.9);
        for (let d = 8; d < cs * 2 - 8; d += 12) {
          const ax = x0 + Math.min(d, cs);
          const ay = y0 + Math.max(0, d - cs);
          const bx = x0 + Math.max(0, d - cs);
          const by = y0 + Math.min(d, cs);
          g.lineBetween(ax, ay, bx, by);
        }
        g.lineStyle(3, 0xffffff, 0.9);
        g.strokeRect(x0 + 3, y0 + 3, cs - 6, cs - 6);
        g.fillStyle(0xffffff, 0.9);
        g.fillRect(p.x - cs / 2 + 4, p.y + cs / 2 - 9, (cs - 8) * frac, 5);
      }
    }
    // inimigos
    const adaptiveShieldOn =
      (w.economyVersion ?? 1) >= 2 && en.hist.length >= 3 && en.hist.slice(-3).every((a) => a === 'attack');
    for (const f of [...en.foes].sort((a, b) => b.y - a.y)) {
      const p = this.encCell(en, f.x, f.y);
      const hit = this.encFx.get(f.id) ?? 0;
      this.encFx.set(f.id, Math.max(0, hit - dt * 4));
      this.drawFoe(g, f, p.x, p.y + cs * 0.25, cs, t, hit);
      if (adaptiveShieldOn && monsterDef(f.type)?.boss) {
        // Escudo Adaptativo (90% redução física): hexágono pulsante azul-aço ao redor do chefe
        const r = cs * 0.48;
        g.lineStyle(3, 0x38bdf8, 0.65 + Math.sin(t * 7) * 0.25);
        g.beginPath();
        for (let s = 0; s < 6; s++) {
          const ang = (s / 6) * Math.PI * 2 + t * 0.8;
          const sx = p.x + Math.cos(ang) * r;
          const sy = p.y - cs * 0.05 + Math.sin(ang) * r;
          if (s === 0) g.moveTo(sx, sy);
          else g.lineTo(sx, sy);
        }
        g.closePath();
        g.strokePath();
      }
      this.bar(g, p.x - cs * 0.4, p.y - cs * 0.62, cs * 0.8, f.hp / Math.max(1, f.maxHp), 0xe8574a, null);
    }
    // aventureiro
    const hp = this.encCell(en, en.hx, en.hy);
    const k = Math.max(0.3, cs / 150);
    const { campaignWorld, selected } = useGame.getState();
    const party = campaignWorld?.guild?.members ?? [];
    const central = campaignWorld?.enc;
    if (central && (selected === 1 || party[selected - 2]?.team)) {
      const allies = party.flatMap((m) => (m.team && m.id !== selected ? [m.team] : []));
      if (selected !== 1) allies.push({ x: central.hx, y: central.hy, invulnerableUntil: 0, lastTarget: 0 });
      for (const ally of allies) {
        const p = this.encCell(en, ally.x, ally.y);
        this.drawWarrior(g, p.x, p.y + cs * 0.3, k, t);
        g.lineStyle(2, 0x67e8f9, 0.7);
        g.strokeCircle(p.x, p.y, cs * 0.36);
      }
    }
    this.drawWarrior(g, hp.x, hp.y + cs * 0.3, k, t);
    if (en.invulnUntil > w.tick) {
      g.lineStyle(3, 0x67e8f9, 0.9);
      g.strokeCircle(hp.x, hp.y, cs * 0.5);
    }
    const f2 = this.stageFx;
    for (const key of ['hero', 'heal'] as const) f2[key] = Math.max(0, f2[key] - dt * 3.5);
    if (f2.hero > 0) {
      g.fillStyle(0xe8574a, f2.hero * 0.4);
      g.fillCircle(hp.x, hp.y, cs * 0.55);
    }
    const eq = equipmentTotals(w.inv);
    const maxHp = computeStats(w.level, eq.stats).maxHealth;
    const hero = heroAt(w.hero, w.tick, w.level, eq.stats);
    this.bar(g, 60, H - 70, 150, hero.hp / Math.max(1, maxHp), 0x4ade80, null);
    // chefe: barra larga no topo e fase
    const bosses = en.foes.filter((f) => f.maxHp >= 250 || f.type === 'ancient_head');
    if (bosses.length) {
      const cur = bosses.reduce((a, f) => a + f.hp, 0);
      const tot = bosses.reduce((a, f) => a + f.maxHp, 0);
      this.bar(g, 120, 66, W - 240, cur / Math.max(1, tot), 0xa855f7, null);
      for (let i = 1; i <= 3; i++) {
        g.fillStyle(i <= en.phase ? 0xfde047 : 0x374151, 1);
        g.fillRect(W / 2 - 30 + (i - 1) * 22, 82, 18, 6);
      }
    }
  }

  /** Silhuetas por espécie; estado desenhado por símbolo (alerta, escudo, atordoado), não só cor. */
  private drawFoe(
    g: Phaser.GameObjects.Graphics,
    f: { type: string; state: string; mem: Record<string, number> },
    x: number,
    y: number,
    cs: number,
    t: number,
    hit: number,
  ) {
    const d = monsterDef(f.type);
    const u = cs / 70;
    const tint = hit > 0 ? 0xffffff : (d?.color ?? 0x888888);
    const bob = Math.sin(t * 3 + x) * 2 * u;
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(x, y, 40 * u, 8 * u);
    g.fillStyle(tint, 1);
    switch (d?.shape) {
      case 'goblin':
        g.fillCircle(x, y - 22 * u + bob, 11 * u);
        g.fillTriangle(x - 18 * u, y - 24 * u, x - 8 * u, y - 30 * u, x - 8 * u, y - 18 * u);
        g.fillTriangle(x + 18 * u, y - 24 * u, x + 8 * u, y - 30 * u, x + 8 * u, y - 18 * u);
        g.fillRect(x - 7 * u, y - 12 * u + bob, 14 * u, 14 * u);
        break;
      case 'archer':
        g.fillTriangle(x, y - 40 * u + bob, x - 14 * u, y, x + 14 * u, y);
        g.lineStyle(3, 0xfde047, 1);
        g.strokeCircle(x + 14 * u, y - 18 * u, 12 * u);
        break;
      case 'wolf':
      case 'alpha':
        g.fillTriangle(x - 20 * u, y, x + 20 * u, y, x + 10 * u, y - 24 * u + bob);
        g.fillTriangle(x + 6 * u, y - 22 * u, x + 18 * u, y - 30 * u, x + 20 * u, y - 14 * u);
        if (d.shape === 'alpha') {
          g.fillStyle(0xfde047, 1);
          g.fillTriangle(x + 4 * u, y - 36 * u, x + 10 * u, y - 46 * u, x + 16 * u, y - 36 * u);
        }
        break;
      case 'chameleon': {
        const form = [0xf97316, 0xe8574a, 0x67e8f9, 0xfde047, 0xa855f7][(f.mem.form ?? 0) % 5]!;
        g.fillStyle(hit > 0 ? 0xffffff : form, 1);
        g.fillEllipse(x, y - 16 * u + bob, 40 * u, 26 * u);
        g.lineStyle(3, form, 1);
        g.strokeCircle(x + 22 * u, y - 20 * u, 6 * u);
        break;
      }
      case 'vampire':
        g.fillTriangle(x, y - 40 * u + bob, x - 12 * u, y, x + 12 * u, y);
        g.fillTriangle(x - 12 * u, y - 24 * u, x - 32 * u, y - 36 * u, x - 20 * u, y - 10 * u);
        g.fillTriangle(x + 12 * u, y - 24 * u, x + 32 * u, y - 36 * u, x + 20 * u, y - 10 * u);
        break;
      case 'spider':
        g.fillCircle(x, y - 14 * u + bob, 12 * u);
        g.lineStyle(2, tint, 1);
        for (let i = 0; i < 4; i++) {
          g.lineBetween(x - 10 * u, y - 14 * u, x - 28 * u, y - 24 * u + i * 8 * u);
          g.lineBetween(x + 10 * u, y - 14 * u, x + 28 * u, y - 24 * u + i * 8 * u);
        }
        break;
      case 'mirror':
        g.fillStyle(0x94a3b8, 0.5);
        g.fillRect(x - 16 * u, y - 44 * u + bob, 32 * u, 44 * u);
        g.lineStyle(3, hit > 0 ? 0xffffff : 0xe2e8f0, 1);
        g.strokeRect(x - 16 * u, y - 44 * u + bob, 32 * u, 44 * u);
        break;
      case 'head':
        g.fillRect(x - 5 * u, y - 24 * u, 10 * u, 24 * u);
        g.fillCircle(x, y - 30 * u + bob, 14 * u);
        g.fillStyle(0x0b0d14, 1);
        g.fillCircle(x - 5 * u, y - 32 * u + bob, 2.5 * u);
        g.fillCircle(x + 5 * u, y - 32 * u + bob, 2.5 * u);
        break;
      case 'king':
        g.fillEllipse(x, y - 20 * u + bob, 60 * u, 40 * u);
        g.fillStyle(0xfde047, 1);
        g.fillTriangle(x - 16 * u, y - 40 * u, x - 8 * u, y - 52 * u, x, y - 40 * u);
        g.fillTriangle(x, y - 40 * u, x + 8 * u, y - 52 * u, x + 16 * u, y - 40 * u);
        break;
      case 'guard':
        g.fillCircle(x, y - 28 * u + bob, 10 * u);
        g.fillRect(x - 10 * u, y - 18 * u, 20 * u, 18 * u);
        break;
      case 'emperor':
        g.fillCircle(x, y - 34 * u + bob, 14 * u);
        g.fillRect(x - 16 * u, y - 20 * u, 32 * u, 20 * u);
        g.fillStyle(0xfde047, 1);
        g.fillTriangle(x - 14 * u, y - 46 * u, x, y - 58 * u, x + 14 * u, y - 46 * u);
        break;
      case 'blob_big':
        g.fillEllipse(x, y - 18 * u + bob * 0.5, 58 * u, 38 * u);
        break;
      case 'blob_small':
        g.fillEllipse(x, y - 8 * u + bob * 0.5, 22 * u, 16 * u);
        break;
      default:
        g.fillEllipse(x, y - 12 * u + bob * 0.5, 40 * u, 26 * u);
    }
    if (f.state === 'TELEGRAPHING') {
      g.fillStyle(0xfde047, 1);
      g.fillTriangle(x, y - 62 * u, x - 8 * u, y - 48 * u, x + 8 * u, y - 48 * u);
    } else if (f.state === 'DEFENDING') {
      g.lineStyle(3, 0x67e8f9, 1);
      g.strokeCircle(x, y - 20 * u, 26 * u);
    } else if (f.state === 'STUNNED') {
      g.lineStyle(3, 0xfde047, 1);
      g.lineBetween(x - 8 * u, y - 60 * u, x + 8 * u, y - 48 * u);
      g.lineBetween(x + 8 * u, y - 60 * u, x - 8 * u, y - 48 * u);
    } else if (f.state === 'RECOVERING') {
      g.lineStyle(2, 0x9ca3af, 1);
      g.strokeCircle(x, y - 52 * u, 5 * u);
    }
  }

  private bar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    frac: number,
    color: number,
    label: string | null,
  ) {
    g.fillStyle(0x000000, 0.7);
    g.fillRoundedRect(x - 2, y - 2, w + 4, 12, 4);
    g.fillStyle(color, 1);
    g.fillRoundedRect(x, y, Math.max(0, Math.min(1, frac)) * w, 8, 3);
    if (label) {
      this.downLabel ??= this.add
        .text(0, 0, label, { fontSize: '13px', color: '#ff8787', stroke: '#091526', strokeThickness: 3 })
        .setOrigin(0.5)
        .setDepth(6);
      this.downLabel.setVisible(true).setPosition(x + w / 2, y - 14);
    }
  }

  /** Silhuetas distintas por espécie (forma, não só cor). Origem em (0,0) = pés. */
  private drawTrainingEnemy(g: Phaser.GameObjects.Graphics, kind: string, t: number, hit: number) {
    const bob = Math.sin(t * 3) * 3;
    const tint = hit > 0 ? 0xffffff : null;
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(0, 28, 90, 16);
    switch (kind) {
      case 'CrystalElemental': {
        g.fillStyle(tint ?? 0x8b7bf0, 1);
        g.fillTriangle(0, -96 + bob, -34, -20, 34, -20);
        g.fillTriangle(0, 20, -34, -20, 34, -20);
        g.fillStyle(0xffffff, 0.35);
        g.fillTriangle(0, -96 + bob, -10, -20, 6, -20);
        break;
      }
      case 'EnergyElemental': {
        g.fillStyle(tint ?? 0xfde047, 0.95);
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + t * 2;
          g.fillTriangle(
            Math.cos(a) * 46,
            -40 + bob + Math.sin(a) * 46,
            Math.cos(a + 0.35) * 16,
            -40 + bob + Math.sin(a + 0.35) * 16,
            Math.cos(a - 0.35) * 16,
            -40 + bob + Math.sin(a - 0.35) * 16,
          );
        }
        g.fillStyle(0xffffff, 1);
        g.fillCircle(0, -40 + bob, 12);
        break;
      }
      default: {
        g.fillStyle(tint ?? 0x4ade80, 0.95);
        g.fillEllipse(0, -26 + bob * 0.5, 84 + bob, 64 - bob);
        g.fillStyle(0x0b0d14, 1);
        g.fillCircle(-12, -30, 4);
        g.fillCircle(12, -30, 4);
      }
    }
  }

  private drawWarrior(g: Phaser.GameObjects.Graphics, bx: number, by: number, k: number, t: number) {
    const st = useGame.getState();
    const id = st.campaign?.language ?? 'python';
    const lv = languageVisual(id);
    const running = st.runState === 'RUNNING';
    const strike = Math.sin(this.swing * Math.PI);
    const reach = this.reduced.matches ? 0 : strike;
    const hop = this.reduced.matches ? 0 : Math.sin(this.moveHop * Math.PI) * 14 * k;
    const recoil = this.reduced.matches ? 0 : this.hurtAnim * 18 * k;
    const x = bx + reach * 57 * k - recoil;
    const feet = by + 36 * k - hop;
    const idle = Math.sin(t * (running ? 4.2 : 2.1));
    // iluminação dinâmica no solo sob o herói + sombra projetada
    g.fillStyle(lv.primary, running ? 0.14 : 0.06);
    g.fillEllipse(x, by + 36 * k, 155 * k, 38 * k);
    g.fillStyle(0x02101b, 0.58);
    g.fillEllipse(x, by + 36 * k, (110 - hop * 0.4) * k, 20 * k);
    // aparência evolutiva por nível (5+, 15+, 25+)
    const lvl = st.snapshot?.world.level ?? 1;
    if (lvl >= 5) {
      g.lineStyle(1.5, lv.primary, 0.35 + Math.sin(t * 3) * 0.15);
      g.strokeEllipse(x, by + 36 * k, 118 * k, 24 * k);
    }
    if (lvl >= 15) {
      g.lineStyle(2, lv.secondary, 0.42 + Math.sin(t * 4) * 0.18);
      g.strokeCircle(x, feet - 62 * k, 62 * k);
    }
    if (lvl >= 25) {
      g.lineStyle(2, 0xfbbf24, 0.5 + Math.sin(t * 5) * 0.2);
      g.strokeEllipse(x, feet - 148 * k, 46 * k, 10 * k);
    }
    // assinatura visual exclusiva por linguagem durante a execução
    if (running && !this.reduced.matches) {
      const cy = feet - 66 * k;
      switch (lv.motif) {
        case 'pulse': // Python: energia turquesa
          g.lineStyle(2.5, lv.primary, 0.45 + Math.sin(t * 6) * 0.25);
          g.strokeCircle(x, cy, (48 + Math.sin(t * 5) * 8) * k);
          break;
        case 'shadow': // JS: sombras violetas
          g.fillStyle(lv.primary, 0.22);
          g.fillEllipse(x - 18 * k, cy + 12 * k, 68 * k, 104 * k);
          break;
        case 'halo': // Java: luz sagrada dourada
          g.lineStyle(2, lv.primary, 0.55);
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2 + t * 1.4;
            g.lineBetween(
              x + Math.cos(a) * 38 * k,
              cy + Math.sin(a) * 38 * k,
              x + Math.cos(a) * 62 * k,
              cy + Math.sin(a) * 62 * k,
            );
          }
          break;
        case 'flame': // C#: chamas escarlates
          for (let i = 0; i < 4; i++) {
            const fx = x + Math.sin(t * 7 + i * 1.7) * 34 * k;
            const fy = feet - ((t * 55 + i * 28) % 90) * k;
            g.fillStyle(i % 2 === 0 ? lv.primary : lv.secondary, 0.55);
            g.fillTriangle(fx - 6 * k, fy + 8 * k, fx, fy - 10 * k, fx + 6 * k, fy + 8 * k);
          }
          break;
        case 'wisp': // Go: invocações espectrais verdes
          for (let i = 0; i < 3; i++) {
            const a = t * 2.6 + (i * Math.PI * 2) / 3;
            g.fillStyle(lv.primary, 0.65);
            g.fillCircle(x + Math.cos(a) * 52 * k, cy + Math.sin(a) * 24 * k, 6 * k);
          }
          break;
        case 'shard': // C: fragmentos de pedra
          for (let i = 0; i < 3; i++) {
            const a = t * 1.8 + (i * Math.PI * 2) / 3;
            const sx = x + Math.cos(a) * 50 * k;
            const sy = cy + Math.sin(a) * 28 * k;
            g.fillStyle(lv.primary, 0.7);
            g.fillRect(sx - 5 * k, sy - 5 * k, 10 * k, 10 * k);
          }
          break;
        case 'star': // C++: constelações e círculos azuis
          g.lineStyle(1.8, lv.primary, 0.55);
          g.strokeCircle(x, cy, 56 * k);
          for (let i = 0; i < 5; i++) {
            const a = t * 1.2 + (i * Math.PI * 2) / 5;
            g.fillStyle(lv.secondary, 0.85);
            g.fillCircle(x + Math.cos(a) * 56 * k, cy + Math.sin(a) * 56 * k, 3.5 * k);
          }
          break;
        case 'ember': // Rust: runas e brasas incandescentes
          for (let i = 0; i < 5; i++) {
            const ex = x + Math.cos(t * 3 + i * 1.3) * 42 * k;
            const ey = feet - ((t * 48 + i * 22) % 105) * k;
            g.fillStyle(i % 2 === 0 ? lv.primary : 0xfef08a, 0.8);
            g.fillCircle(ex, ey, 3.5 * k);
          }
          break;
      }
    }
    const height = (138 + idle * (running ? 2.5 : 3.5)) * k;
    const heroActor = this.actor(id, x, feet - reach * 6 * k, 126 * k, height);
    if (this.hurtAnim > 0.1) heroActor.setTint(0xf87171);
    else heroActor.clearTint();
    if (reach > 0.25) {
      // arco de golpe na cor exclusiva da linguagem
      g.lineStyle(4 * k, lv.primary, reach * 0.85);
      g.beginPath();
      g.arc(x + 28 * k, feet - 64 * k, 58 * k, -1.1, 0.7, false);
      g.strokePath();
    }
    const w = useGame.getState().snapshot?.world;
    if (w?.chal?.equipped || w?.endgame?.equipped) {
      // relíquia/artefato equipado: coroa dourada flutuante sobre o herói (estilo chapéus do TFWR)
      const cy = feet - height - 10 * k + Math.sin(t * 4) * 2.5 * k;
      const crownCol = w.endgame?.equipped ? 0xa78bfa : 0xfbbf24;
      g.fillStyle(crownCol, 0.92);
      g.fillTriangle(x - 16 * k, cy + 8 * k, x - 10 * k, cy - 4 * k, x - 2 * k, cy + 8 * k);
      g.fillTriangle(x - 6 * k, cy + 8 * k, x, cy - 8 * k, x + 6 * k, cy + 8 * k);
      g.fillTriangle(x + 2 * k, cy + 8 * k, x + 10 * k, cy - 4 * k, x + 16 * k, cy + 8 * k);
      g.lineStyle(1.5, 0xfef08a, 0.85);
      g.strokeEllipse(x, cy + 8 * k, 34 * k, 6 * k);
    }
    // O giro nasce na mão do personagem. A lâmina retorna à posição de repouso antes do próximo golpe.
    const angle = -1.17 + reach * 1.58;
    const rogue = id === 'javascript';
    const length = rogue ? 40 : 67;
    g.save();
    g.translateCanvas(x + 46 * k, feet - (36 + idle + reach * 10) * k);
    g.scaleCanvas(k, k);
    if (reach > 0.2) {
      g.lineStyle(7, 0x9affed, 0.55 * reach);
      g.beginPath();
      g.arc(0, 0, length + 7, -1.4, angle);
      g.strokePath();
    }
    g.rotateCanvas(angle);
    g.fillStyle(0x0a1222);
    g.fillRect(-12, -4, 30, 8);
    g.fillRect(4, -15, 10, 30);
    g.fillStyle(0xffc15e);
    g.fillRect(-10, -2, 24, 4);
    g.fillRect(6, -13, 6, 26);
    if (id === 'csharp') {
      g.fillStyle(0x432711);
      g.fillRect(10, -4, 54, 8);
      g.fillStyle(0xefa744);
      g.fillRect(14, -2, 46, 4);
      g.fillStyle(0xff7016, 0.26 + reach * 0.35);
      g.fillCircle(67, 0, 17);
      g.fillStyle(0xf13438);
      g.fillTriangle(54, 0, 67, -12, 78, 0);
      g.fillTriangle(54, 0, 67, 12, 78, 0);
      g.fillStyle(0xffe38a);
      g.fillCircle(67, 0, 4);
    } else if (id === 'java') {
      g.fillStyle(0x432711);
      g.fillRect(12, -5, 45, 10);
      g.fillStyle(0xe6a945);
      g.fillRect(12, -2, 45, 4);
      g.fillStyle(0x0c1424);
      g.fillRect(48, -15, 24, 30);
      g.fillStyle(0xffce68);
      g.fillRect(50, -12, 20, 24);
      g.fillStyle(0xfff9c9);
      g.fillRect(52, -11, 15, 5);
    } else {
      g.fillStyle(0x091525);
      g.fillRect(12, -7, length - 12, 14);
      g.fillTriangle(length, -7, length + 10, 0, length, 7);
      g.fillStyle(0x92bcd2);
      g.fillRect(13, -5, length - 13, 10);
      g.fillTriangle(length, -5, length + 8, 0, length, 5);
      g.fillStyle(0xf2ffff);
      g.fillRect(13, -5, length - 13, 5);
    }
    g.restore();
  }
}
