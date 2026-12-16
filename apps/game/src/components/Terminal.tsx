import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useGame } from '../store';
import { mainFilename } from '../runtime/modules';
import { Controls } from './Controls';
import { Editor } from './Editor';
import { Console } from './Console';
import { Icon } from './Icons';

type Rect = { x: number; y: number; width: number; height: number };
type Layout = { rect: Rect | null; visible: boolean; consoleOpen: boolean };
const initial: Layout = { rect: null, visible: true, consoleOpen: false };

function readLayout(key: string): Layout {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Layout | null;
    if (
      saved &&
      typeof saved.visible === 'boolean' &&
      typeof saved.consoleOpen === 'boolean' &&
      (!saved.rect ||
        [saved.rect.x, saved.rect.y, saved.rect.width, saved.rect.height].every(Number.isFinite))
    )
      return saved;
  } catch {
    /* Armazenamento indisponível */
  }
  return initial;
}

function fit(rect: Rect | null): Rect {
  const w = window.innerWidth,
    h = window.innerHeight;
  const narrow = w < 800;
  const width = Math.min(
    w - 12,
    Math.max(310, rect?.width ?? (narrow ? w - 16 : Math.min(490, Math.max(366, w * 0.3)))),
  );
  const height = Math.min(
    h - 12,
    Math.max(285, rect?.height ?? (narrow ? h * 0.46 : Math.min(650, Math.max(414, h * 0.56)))),
  );
  return {
    width,
    height,
    x: Math.min(w - width - 6, Math.max(6, rect?.x ?? (narrow ? 8 : 16))),
    y: Math.min(
      h - height - 6,
      Math.max(6, rect?.y ?? (narrow ? h - height - 8 : Math.max(90, (h - height) * 0.5))),
    ),
  };
}

export function useTerminal() {
  const id = useGame((s) => s.campaign?.id);
  const key = 'dungeon:terminal:' + id;
  const [layout, set] = useState(() => readLayout(key));
  const update = (patch: Partial<Layout>) => set((prev) => ({ ...prev, ...patch }));
  useEffect(() => {
    const store = () => {
      try {
        localStorage.setItem(key, JSON.stringify(layout));
      } catch {
        /* A sessão continua sem persistência. */
      }
    };
    const timer = setTimeout(store, 120);
    window.addEventListener('pagehide', store);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', store);
    };
  }, [layout, key]);
  return { ...layout, update, toggle: () => update({ visible: !layout.visible }), reset: () => set(initial) };
}

export function Terminal({ visible, rect, consoleOpen, update, toggle }: ReturnType<typeof useTerminal>) {
  const [, refresh] = useState(0);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const { files, activeFile, setActiveFile, addFile, deleteFile, selected, campaign } = useGame();
  const main = mainFilename(campaign?.language ?? 'python');
  const fileNames = Object.keys(files);
  useEffect(() => {
    const resize = () => refresh((v) => v + 1);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const bounds = fit(rect);
  const drag = useRef<{ origin: Rect; x: number; y: number; id: number } | null>(null);
  const shift = (origin: Rect, resize: boolean, dx: number, dy: number) => {
    const { x, y, width, height } = origin;
    update({
      rect: fit(
        resize
          ? {
              x,
              y,
              width: Math.min(innerWidth - x - 6, width + dx),
              height: Math.min(innerHeight - y - 6, height + dy),
            }
          : { x: x + dx, y: y + dy, width, height },
      ),
    });
  };
  const handle = (resize: boolean) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { origin: bounds, x: e.clientX, y: e.clientY, id: e.pointerId };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (d?.id === e.pointerId) shift(d.origin, resize, e.clientX - d.x, e.clientY - d.y);
    },
    onLostPointerCapture: () => {
      drag.current = null;
    },
    onKeyDown: (e: KeyboardEvent) => {
      const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
      const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
      if (dx || dy) {
        e.preventDefault();
        shift(bounds, resize, dx * 20, dy * 20);
      }
    },
    onDoubleClick: () => update({ rect: null }),
  });
  return (
    <section
      id="terminal"
      aria-label="Terminal"
      className="terminal glass"
      hidden={!visible}
      style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height }}
    >
      <Controls move={handle(false)} minimize={toggle} />
      {selected === 1 && fileNames.length > 0 && (
        <div
          data-testid="file-tabs"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: '4px 8px',
            borderBottom: '1px solid rgba(148,163,184,0.16)',
            overflowX: 'auto',
            fontSize: 12,
          }}
        >
          {fileNames.map((name) => {
            const isActive = name === activeFile;
            return (
              <span
                key={name}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 7px',
                  borderRadius: 4,
                  background: isActive ? 'rgba(66,226,204,0.18)' : 'rgba(15,23,42,0.45)',
                  border: isActive ? '1px solid rgba(66,226,204,0.55)' : '1px solid rgba(148,163,184,0.2)',
                  color: isActive ? '#e2e8f0' : '#94a3b8',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <button
                  type="button"
                  data-testid={`file-tab-${name}`}
                  onClick={() => setActiveFile(name)}
                  style={{
                    background: 'none',
                    border: 0,
                    color: 'inherit',
                    padding: 0,
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  {name}
                </button>
                {name !== main && (
                  <button
                    type="button"
                    aria-label={`Remover ${name}`}
                    data-testid={`file-del-${name}`}
                    onClick={() => deleteFile(name)}
                    style={{
                      background: 'none',
                      border: 0,
                      color: '#94a3b8',
                      padding: '0 2px',
                      cursor: 'pointer',
                      fontSize: 12,
                    }}
                  >
                    ×
                  </button>
                )}
              </span>
            );
          })}
          {adding ? (
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                if (addFile(newName)) {
                  setNewName('');
                  setAdding(false);
                }
              }}
              style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}
            >
              <input
                type="text"
                autoFocus
                data-testid="new-file-input"
                placeholder="modulo"
                value={newName}
                onChange={(ev) => setNewName(ev.target.value)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Escape') {
                    setAdding(false);
                    setNewName('');
                  }
                }}
                style={{
                  width: 96,
                  padding: '2px 5px',
                  fontSize: 12,
                  borderRadius: 4,
                  border: '1px solid rgba(66,226,204,0.5)',
                  background: '#0f172a',
                  color: '#e2e8f0',
                }}
              />
              <button type="submit" className="btn" style={{ padding: '2px 6px', fontSize: 11 }}>
                OK
              </button>
            </form>
          ) : (
            <button
              type="button"
              data-testid="add-file-btn"
              title="Novo arquivo do projeto"
              onClick={() => setAdding(true)}
              style={{
                background: 'rgba(15,23,42,0.45)',
                border: '1px dashed rgba(148,163,184,0.35)',
                borderRadius: 4,
                color: '#cbd5e1',
                padding: '2px 7px',
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              +
            </button>
          )}
        </div>
      )}
      <Editor />
      <Console collapsed={!consoleOpen} collapse={(value) => update({ consoleOpen: !value })} />
      <button
        className="stretch"
        aria-label="Redimensionar terminal"
        title="Redimensionar terminal"
        {...handle(true)}
      >
        <Icon name="resize" />
      </button>
    </section>
  );
}
