import { Icon } from './Icons';
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../store';

export function Console({ collapsed, collapse }: { collapsed: boolean; collapse: (value: boolean) => void }) {
  const error = useGame((s) => s.runState === 'ERROR');

  const logs = useGame((s) => s.logs);
  const roster = useGame((s) => s.snapshot?.guild?.members);
  const guild = roster && roster.length > 1 ? roster : null;
  const selected = useGame((s) => s.selected);
  const [individual, setIndividual] = useState(false);
  const [category, setCategory] = useState('');
  const follow = useRef(true);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (follow.current) ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [logs, collapsed, category, individual, selected]);
  return (
    <section className="console" data-collapsed={collapsed} aria-label="Console">
      <header>
        <button
          className="fold"
          data-error={error}
          aria-expanded={!collapsed}
          onClick={() => collapse(!collapsed)}
        >
          <Icon name="console" />
          Console
          <Icon name="down" />
        </button>
        {collapsed && error && (
          <span className="last-error">{[...logs].reverse().find((l) => l.kind === 'error')?.text}</span>
        )}
        {!collapsed && guild && (
          <>
            <label>
              <input type="checkbox" checked={individual} onChange={(e) => setIndividual(e.target.checked)} />{' '}
              Só este aventureiro
            </label>
            <select
              aria-label="Categoria do console"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Todas as categorias</option>
              <option value="error">Erros</option>
              <option value="combate">Combate</option>
              <option value="economia">Economia</option>
              <option value="mensagens">Mensagens</option>
              <option value="sincronização">Sincronização</option>
            </select>
          </>
        )}
      </header>
      <div
        className="lines"
        ref={ref}
        onScroll={({ currentTarget: el }) => {
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 16;
        }}
        data-testid="console"
      >
        {logs
          .filter(
            (line) =>
              !guild ||
              ((!individual || line.adventurerId === selected) &&
                (!category || line.kind === category || line.category === category)),
          )
          .map((l, i) => (
            <div key={i} className={`line ${l.kind}`}>
              {guild &&
                l.adventurerId &&
                `[${guild.find((member) => member.id === l.adventurerId)?.name ?? l.adventurerId}] `}
              {l.text}
            </div>
          ))}
      </div>
    </section>
  );
}
