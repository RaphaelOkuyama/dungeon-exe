import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { ArenaScene } from '../scenes/ArenaScene';
import { useGame } from '../store';
import { Inspector } from './Inspector';

export function Arena() {
  const host = useRef<HTMLDivElement>(null);
  const { view, setView, snapshot } = useGame();
  useEffect(() => {
    const parent = host.current!;
    const scene = new ArenaScene();
    const stage = parent.parentElement!;
    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent,
      width: 640,
      height: 400,
      transparent: true,
      pixelArt: true,
      scene,
      scale: { mode: Phaser.Scale.FIT, expandParent: false, autoCenter: Phaser.Scale.CENTER_BOTH },
      banner: false,
      audio: { noAudio: true },
    });
    const resize = new ResizeObserver(([entry]) => {
      if (!entry || !game.isBooted) return;
      const { width, height } = entry.contentRect;
      game.scale.setParentSize(width, height);
    });
    resize.observe(parent);
    const changeZoom = (value: number) =>
      useGame.getState().setView({ zoom: Math.min(3, Math.max(0.5, value)) });
    const wheel = (e: WheelEvent) => {
      if (!e.deltaY || (e.target as Element).closest('.inspector,.arena-tools')) return;
      e.preventDefault();
      changeZoom(
        useGame.getState().view.zoom *
          Math.exp(-Math.sign(e.deltaY) * Math.min(0.21, Math.abs(e.deltaY) * 0.0018)),
      );
    };
    const pointers = new Map<number, PointerEvent>();
    const distance = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
    };
    let moved = false;
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest('.inspector,.arena-tools')) return;
      stage.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
      moved = pointers.size > 1;
    };
    const move = (e: PointerEvent) => {
      const last = pointers.get(e.pointerId);
      if (!last || !scene.cameras?.main) return;
      const dx = e.clientX - last.clientX,
        dy = e.clientY - last.clientY;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      const before = distance();
      pointers.set(e.pointerId, e);
      const { view, setView } = useGame.getState();
      if (pointers.size > 1) {
        if (before) changeZoom((view.zoom * distance()) / before);
        return;
      }
      const camera = scene.cameras.main;
      const scale = (game.canvas.getBoundingClientRect().width / 640) * camera.zoom;
      const start = view.pan ?? camera.midPoint;
      setView({
        follow: false,
        pan: {
          x: Math.max(120, Math.min(520, start.x - dx / scale)),
          y: Math.max(30, Math.min(370, start.y - dy / scale)),
        },
      });
    };
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId) || moved || e.type !== 'pointerup') return;
      const box = game.canvas.getBoundingClientRect();
      scene.inspectCell(
        ((e.clientX - box.left) * 640) / box.width,
        ((e.clientY - box.top) * 400) / box.height,
      );
    };
    stage.addEventListener('wheel', wheel, { passive: false });
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('lostpointercapture', up);
    stage.addEventListener('pointerup', up);
    return () => {
      stage.removeEventListener('wheel', wheel);
      stage.removeEventListener('pointerdown', down);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('lostpointercapture', up);
      stage.removeEventListener('pointerup', up);
      resize.disconnect();
      game.destroy(true);
    };
  }, []);
  const w = snapshot?.world;
  const space = w?.dun.active ? w.dun.sites[w.dun.active] : w?.enc;
  return (
    <div className="arena-wrap">
      <div
        className="arena"
        data-board={!!(w?.dun.active || w?.enc?.active || (w && w.w * w.h > 1 && !w.training.active))}
        ref={host}
        data-testid="arena"
      />
      <Inspector />
      <div className="arena-tools glass" role="toolbar" aria-label="Visualização da arena">
        <span className="pos" data-testid="arena-pos">
          {w
            ? space
              ? `${space.w}×${space.h} · (${space.hx}, ${space.hy})`
              : `${w.w}×${w.h} · (${w.x}, ${w.y})`
            : ''}
        </span>
        <button
          className="btn"
          data-testid="zoom-out"
          aria-label="Diminuir zoom"
          onClick={() => setView({ zoom: Math.max(0.5, view.zoom / 1.25) })}
        >
          −
        </button>
        <button
          className="btn"
          data-testid="zoom-reset"
          title="Centralizar e redefinir o zoom"
          onClick={() => setView({ zoom: 1, pan: null, follow: true })}
        >
          {Math.round(view.zoom * 100)}%
        </button>
        <button
          className="btn"
          data-testid="zoom-in"
          aria-label="Aumentar zoom"
          onClick={() => setView({ zoom: Math.min(3, view.zoom * 1.25) })}
        >
          +
        </button>
      </div>
    </div>
  );
}
