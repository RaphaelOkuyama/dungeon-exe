import { useEffect, useState } from 'react';
import { LEGACY_LANGUAGE, languageDefinition } from '@dungeon/scripting';
import { useGame } from '../store';
import { codeHash } from '../runtime/debugger';
import {
  deleteScript,
  diffLines,
  listRevisions,
  listScripts,
  restoreRevision,
  saveRevision,
  type Revision,
  type ScriptEntry,
} from '../persistence/library';

/** Biblioteca: guarda versões do código do editor fora da campanha; restaurar é uma edição (desfazível). */
export default function Library() {
  const code = useGame((s) => s.code);
  const language = useGame((s) => s.campaign?.language ?? LEGACY_LANGUAGE);
  const [scripts, setScripts] = useState<ScriptEntry[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [revs, setRevs] = useState<Revision[]>([]);
  const [diff, setDiff] = useState<Revision | null>(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = async (id = open) => {
    setScripts(await listScripts());
    setRevs(id ? await listRevisions(id) : []);
  };
  useEffect(() => {
    void refresh();
  }, []);

  const save = async (id: string | null) => {
    try {
      const r = await saveRevision(
        id,
        id ? (scripts.find((s) => s.id === id)?.name ?? name) : name,
        code,
        note,
        language,
      );
      setMsg(r.created ? `Revisão ${r.revision.hash} salva.` : 'Nada mudou desde a última revisão.');
      setOpen(r.script.id);
      setNote('');
      await refresh(r.script.id);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="library" data-testid="library">
      <p className="hint">
        Versão atual do editor: <code>{codeHash(code)}</code> (o mesmo identificador aparece nos resultados do
        Laboratório).
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void save(null);
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="nome do script"
          maxLength={60}
          data-testid="lib-name"
        />
        <button className="btn" type="submit" data-testid="lib-save-new">
          Salvar como novo
        </button>
      </form>
      {msg && <p role="status">{msg}</p>}
      <ul className="lib-scripts">
        {scripts.map((s) => (
          <li key={s.id}>
            <button
              className={`btn ${open === s.id ? 'on' : ''}`}
              onClick={async () => {
                setOpen(s.id);
                setDiff(null);
                setRevs(await listRevisions(s.id));
              }}
            >
              {s.name}
            </button>
            <span className="hint"> {languageDefinition(s.language)?.name ?? 'Linguagem desconhecida'}</span>
          </li>
        ))}
      </ul>
      {open && (
        <section>
          <div className="row">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="nota da revisão (opcional)"
              maxLength={200}
            />
            <button className="btn" onClick={() => void save(open)} data-testid="lib-save-rev">
              Salvar revisão
            </button>
            <button
              className="btn"
              onClick={async () => {
                if (!confirm('Apagar este script e todas as revisões? Não dá para desfazer.')) return;
                await deleteScript(open);
                setOpen(null);
                await refresh(null);
              }}
            >
              Apagar script
            </button>
          </div>
          <table data-testid="lib-revisions">
            <tbody>
              {revs.map((r) => (
                <tr key={r.id}>
                  <td>
                    <code>{r.hash}</code>
                  </td>
                  <td>{new Date(r.at).toLocaleString('pt-BR')}</td>
                  <td>{r.note}</td>
                  <td>
                    <button className="btn" onClick={() => setDiff(diff?.id === r.id ? null : r)}>
                      Diferenças
                    </button>{' '}
                    <button
                      className="btn"
                      disabled={
                        r.language !== language ||
                        scripts.find((script) => script.id === r.script)?.language !== language
                      }
                      onClick={() => useGame.getState().setCode(restoreRevision(r, language))}
                      data-testid="lib-restore"
                    >
                      Restaurar no editor
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {diff && (
            <pre className="lib-diff" data-testid="lib-diff">
              {diffLines(diff.code, code).map((l, i) => (
                <div key={i} className={l.op === '+' ? 'add' : l.op === '-' ? 'del' : ''}>
                  {l.op} {l.text}
                </div>
              ))}
            </pre>
          )}
        </section>
      )}
    </div>
  );
}
