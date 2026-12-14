import type { CSSProperties } from 'react';
import { CHALLENGES, DIFFICULTY_NAME, artifactDef } from '@dungeon/engine';
import type { ChallengeView } from '../runtime/session';
import { useGame } from '../store';
import '../styles/challenges.css';

type Point = [number, number];
type Tile = { tone: string; glyph?: string; label?: string };
type Link = { from: Point; to: Point; color: string };

const PIECES: Record<string, string> = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
  P: '♙',
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};
const LIGHT: Record<string, string> = { white: '#efe9ff', red: '#fb7185', blue: '#60a5fa' };

function display(view: ChallengeView) {
  const { w, h } = view.board as { w: number; h: number };
  const tiles = Array<Tile>(w * h).fill({ tone: 'empty' });
  const links: Link[] = [];
  const cell = ([x, y]: Point, tone: string, glyph?: string, label?: string) => {
    if (x >= 0 && x < w && y >= 0 && y < h) tiles[y * w + x] = { tone, glyph, label };
  };
  const point = (index: number): Point => [index % w, Math.floor(index / w)];
  let note = '';
  switch (view.kind) {
    case 'snake': {
      const b = view.board as {
        body: Point[];
        orb: Point | null;
        dir: string;
        moves: number;
        budget: number | null;
      };
      b.body.forEach((p, i) =>
        cell(p, i === 0 ? 'head' : 'snake', i === 0 ? '◆' : '', i === 0 ? 'Cabeça' : 'Corpo'),
      );
      if (b.orb) cell(b.orb, 'orb', '✦', 'Orbe');
      note = `${b.body.length} segmentos · ${b.moves} movimentos${b.budget === null ? '' : ` · ${b.budget} restantes`}`;
      break;
    }
    case 'sokoban': {
      const b = view.board as {
        rows: string[];
        keeper: Point;
        boxes: Point[];
        moves: number;
        pushes: number;
      };
      b.rows.forEach((row, y) =>
        Array.from(row).forEach((ch, x) => {
          if (ch === '#') cell([x, y], 'wall');
          if (ch === '.') cell([x, y], 'goal', '◇', 'Destino');
        }),
      );
      b.boxes.forEach(([x, y]) => cell([x, y], b.rows[y]?.[x] === '.' ? 'matched' : 'crate', '▣', 'Bloco'));
      cell(b.keeper, 'head', '◆', 'Guardião');
      note = `${b.moves} movimentos · ${b.pushes} empurrões`;
      break;
    }
    case 'tetromino': {
      const b = view.board as {
        grid: number[][];
        cells: Point[];
        next: string | null;
        lines: number;
        target: number;
      };
      b.grid.forEach((row, y) =>
        row.forEach((n, x) => {
          if (n) cell([x, y], `crystal-${n}`);
        }),
      );
      b.cells.forEach((p) => cell(p, 'current'));
      note = `${b.lines}/${b.target} linhas${b.next ? ` · Próxima peça ${b.next}` : ''}`;
      break;
    }
    case 'runes': {
      const b = view.board as { cells: (number | 'F' | 'X' | null)[]; runes: number };
      b.cells.forEach((value, i) =>
        cell(
          point(i),
          value === null ? 'hidden' : value === 'X' ? 'exploded' : value === 'F' ? 'flag' : 'revealed',
          value === null ? '' : value === 'F' ? '⚑' : value === 'X' ? '✹' : String(value || '·'),
          value === null
            ? 'Célula oculta'
            : value === 'F'
              ? 'Marcada'
              : value === 'X'
                ? 'Runa explosiva'
                : `${value} runas vizinhas`,
        ),
      );
      note = `${b.runes} runas · ${b.cells.filter((v) => v === 'F').length} marcadas`;
      break;
    }
    case 'mirrors': {
      const b = view.board as {
        walls: Point[];
        splitters: Point[];
        filters: [number, number, string][];
        emitters: { x: number; y: number; dir: string }[];
        mirrors: { x: number; y: number; o: number }[];
        receivers: { x: number; y: number; lit: string[]; color: string | null }[];
        rays: Link[];
        rotations: number;
      };
      b.walls.forEach((p) => cell(p, 'wall'));
      b.splitters.forEach((p) => cell(p, 'mirror', '✧', 'Divisor'));
      b.filters.forEach(([x, y, color]) => cell([x, y], `filter-${color}`, '⬡', 'Filtro'));
      b.emitters.forEach(({ x, y, dir }) =>
        cell([x, y], 'orb', { North: '↑', East: '→', South: '↓', West: '←' }[dir], 'Emissor'),
      );
      b.mirrors.forEach(({ x, y, o }) => cell([x, y], 'mirror', o === 0 ? '/' : '\\', 'Espelho'));
      b.receivers.forEach(({ x, y, color, lit }) => {
        const ready = color ? lit.includes(color) : lit.length > 0;
        cell([x, y], ready ? 'matched' : 'goal', ready ? '◉' : '◎', 'Receptor');
      });
      links.push(...b.rays.map((ray) => ({ ...ray, color: LIGHT[ray.color] ?? LIGHT.white! })));
      note = `${b.rotations} giros · ${b.receivers.length} receptores`;
      break;
    }
    case 'towers': {
      const b = view.board as {
        path: Point[];
        towers: { id: number; x: number; y: number; kind: string; level: number }[];
        invaders: { id: number; pos: Point; kind: string }[];
        shots: { from: number; to: number }[];
        wave: number;
        waves: number;
        hp: number;
        gold: number;
      };
      b.path.forEach((p) => cell(p, 'road'));
      cell(b.path[0]!, 'goal', '▷', 'Entrada');
      cell(b.path.at(-1)!, 'crate', '▤', 'Fortaleza');
      b.towers.forEach(({ x, y, kind, level }) =>
        cell([x, y], `tower-${kind.toLowerCase()}`, String(level), `Torre ${kind}`),
      );
      b.invaders.forEach(({ pos, kind }) => cell(pos, 'invader', kind === 'armored' ? '⬢' : '◆', 'Invasor'));
      for (const shot of b.shots) {
        const from = b.towers.find((tower) => tower.id === shot.from);
        const to = b.invaders.find((enemy) => enemy.id === shot.to);
        if (from && to) links.push({ from: [from.x, from.y], to: to.pos, color: '#e5b76f88' });
      }
      note = `Onda ${b.wave}/${b.waves} · Fortaleza ${b.hp} PV · ${b.gold} ouro do cerco`;
      break;
    }
    case 'circuits': {
      const b = view.board as {
        parts: { id: number; kind: string; x: number; y: number; src: (number | null)[] }[];
        values: Record<number, boolean>;
        maxParts: number;
      };
      const positions = new Map<number, Point>();
      const occupied = new Set<number>();
      for (const part of b.parts) {
        let i = part.y * w + part.x;
        while (occupied.has(i)) i = (i + 1) % tiles.length;
        occupied.add(i);
        positions.set(part.id, point(i));
        cell(
          point(i),
          b.values[part.id] ? 'matched' : 'gate',
          part.kind.toUpperCase(),
          `Componente ${part.kind} ${part.id}`,
        );
      }
      for (const part of b.parts) {
        for (const id of part.src) {
          const from = id === null ? undefined : positions.get(id);
          if (from)
            links.push({ from, to: positions.get(part.id)!, color: b.values[id!] ? '#71eeb0' : '#788cac' });
        }
      }
      note = `${b.parts.filter(({ kind }) => kind !== 'in' && kind !== 'out').length}/${b.maxParts} portas`;
      break;
    }
    case 'sudoku': {
      const b = view.board as { grid: number[]; fixed: boolean[]; writes: number };
      const region = Math.sqrt(w);
      b.grid.forEach((n, i) => {
        const [x, y] = point(i);
        const shade = (Math.floor(x / region) + Math.floor(y / region)) % 2;
        cell([x, y], `sudoku-${shade} ${b.fixed[i] ? 'fixed' : ''}`, n ? String(n) : '');
      });
      note = `${b.grid.filter(Boolean).length}/${w * h} preenchidas · ${b.writes} escritas`;
      break;
    }
    case 'chess': {
      const b = view.board as { board: string[]; turn: string; movesLeft: number };
      b.board.forEach((piece, i) => {
        const p = point(i);
        cell(p, `chess-${(p[0] + p[1]) % 2}`, PIECES[piece], piece === '.' ? '' : piece);
      });
      note = `${b.movesLeft} lances para o mate · ${b.turn === 'w' ? 'Brancas' : 'Pretas'}`;
      break;
    }
    case 'life': {
      const b = view.board as { cells: number[]; gen: number; goal: string };
      b.cells.forEach((value, i) => {
        if (value) cell(point(i), 'life');
      });
      note = `Geração ${b.gen} · ${b.goal}`;
      break;
    }
  }
  return { w, h, tiles, links, note };
}

export function ChallengeBoard({
  view,
  tick,
  trace = [],
}: {
  view: ChallengeView;
  tick: number;
  trace?: Point[];
}) {
  const { w, h, tiles, links, note } = display(view);
  const visible = trace.filter(([x, y]) => x >= 0 && x < w && y >= 0 && y < h).slice(-150);
  for (let i = 1; i < visible.length; i++) {
    if (visible[i]![0] === visible[i - 1]![0] && visible[i]![1] === visible[i - 1]![1]) continue;
    links.push({ from: visible[i - 1]!, to: visible[i]!, color: '#d6a3faab' });
  }
  const name = CHALLENGES.find((item) => item.kind === view.kind)!.name;
  const status = view.status === 'ACTIVE' ? 'Em curso' : view.status === 'VICTORY' ? 'Vitória' : 'Derrota';
  return (
    <section
      className="chal-stage"
      data-testid="challenge-board"
      data-kind={view.kind}
      data-state={view.status}
    >
      <header>
        <strong>{name}</strong>
        <span>
          {DIFFICULTY_NAME[view.difficulty]} · {view.score} pontos
        </span>
      </header>
      <div className="chal-mat">
        <div
          className="chal-grid"
          style={{ '--cols': w, '--rows': h, '--scale': w / h } as CSSProperties}
          role="img"
          aria-label={`${name}, tabuleiro ${w} por ${h}. ${note}`}
        >
          {tiles.map(({ tone, glyph, label }, i) => (
            <span key={i} className={`chal-cell ${tone}`} title={label} aria-hidden>
              {glyph}
            </span>
          ))}
          {links.map(({ from, to, color }, i) => {
            const dx = to[0] - from[0];
            const dy = to[1] - from[1];
            return (
              <i
                key={i}
                className="chal-link"
                style={{
                  left: `${(100 * (from[0] + 0.5)) / w}%`,
                  top: `${(100 * (from[1] + 0.5)) / h}%`,
                  width: `${(100 * Math.hypot(dx, dy)) / w}%`,
                  backgroundColor: color,
                  transform: `rotate(${Math.atan2(dy, dx)}rad)`,
                }}
              />
            );
          })}
        </div>
      </div>
      <footer>
        <b data-tone={view.status}>{status}</b>
        <span>{note}</span>
        <span>
          {view.actions} ações · {tick - view.start} ticks
        </span>
        {visible.length > 0 && <span>{visible.length} posições registradas</span>}
        {view.deadline !== null && <span>{Math.max(0, view.deadline - tick)} ticks restantes</span>}
        {view.artifact && <span>{artifactDef(view.artifact)?.name}</span>}
        {view.why && <span>{view.why}</span>}
      </footer>
    </section>
  );
}

export function ChallengeArena({ view, tick }: { view: ChallengeView; tick: number }) {
  const openModal = useGame((s) => s.openModal);
  return (
    <div className="arena-wrap chal-wrap">
      <ChallengeBoard view={view} tick={tick} />
      <div className="arena-tools">
        <button className="btn" onClick={() => openModal('challenges')}>
          Abrir Salão
        </button>
      </div>
    </div>
  );
}
