import { useState } from 'react';
import { TimelineView, WaitGraphView } from './DiagViews';
import type { ValueNode } from '@dungeon/scripting';
import { useGame } from '../store';

/** Valor inspecionável: nós grandes abrem sob demanda (já vêm limitados do worker). */
function Value({ v }: { v: ValueNode }) {
  if (!v.children?.length)
    return (
      <span className={`val val-${v.type}`} title={v.type}>
        {v.text}
        {v.cycle ? ' (ciclo)' : ''}
      </span>
    );
  return (
    <details className="val-tree">
      <summary>
        <span className={`val val-${v.type}`}>{v.text}</span>
        {v.size !== undefined && <em> {v.size} itens</em>}
      </summary>
      <ul>
        {v.children.map(([k, c], i) => (
          <li key={i}>
            <span className="val-key">{k}</span>: <Value v={c} />
          </li>
        ))}
        {v.truncated && <li className="hint">… lista cortada para a visualização</li>}
      </ul>
    </details>
  );
}

export function DevPanel() {
  const snapshot = useGame((s) => s.snapshot);
  const runState = useGame((s) => s.runState);
  const dev = useGame((s) => s.dev);
  const selected = useGame((s) => s.selected);
  const store = useGame.getState();
  const [watch, setWatch] = useState('');
  const techs = snapshot?.world.techs ?? [];
  const dbg = snapshot?.debug;
  const prof = snapshot?.profile;
  const diag = snapshot?.diag;
  const bps = dev.breakpoints[selected] ?? [];
  const paused = runState === 'PAUSED';
  const stale = !!dbg && !!dbg.hash && !!dbg.bpHash && dbg.hash !== dbg.bpHash;
  const multi = (snapshot?.guild?.members.length ?? 0) > 1;

  return (
    <div className="pane dev" data-testid="dev-panel">
      <div className="dev-bar" role="toolbar" aria-label="Controles do depurador">
        <button className="btn" disabled={!paused} onClick={store.debugResume} data-testid="dbg-continue">
          ▶ Continuar
        </button>
        <button
          className="btn"
          disabled={runState === 'RUNNING'}
          onClick={() => store.debugStep('into')}
          data-testid="dbg-into"
        >
          Entrar
        </button>
        <button
          className="btn"
          disabled={!paused}
          onClick={() => store.debugStep('over')}
          data-testid="dbg-over"
        >
          Pular
        </button>
        <button
          className="btn"
          disabled={!paused}
          onClick={() => store.debugStep('out')}
          data-testid="dbg-out"
        >
          Sair
        </button>
      </div>
      {multi && (
        <label className="dev-row">
          Parada{' '}
          <select
            value={dev.mode}
            onChange={(e) => store.setDebugMode(e.target.value as 'global' | 'individual')}
            data-testid="dbg-mode"
          >
            <option value="global">global (o mundo congela)</option>
            <option value="individual">individual (só este aventureiro)</option>
          </select>
        </label>
      )}
      {stale && (
        <p className="warn" data-testid="dbg-stale">
          O código foi editado: os breakpoints valem para a versão nova. Execute de novo para usá-los.
        </p>
      )}
      {dbg?.reason && (
        <p className="dev-reason" data-testid="dbg-reason">
          {dbg.reason.kind === 'breakpoint'
            ? `Breakpoint na linha ${dbg.reason.line}.`
            : dbg.reason.kind === 'step'
              ? `Passo: antes da linha ${dbg.reason.line}.`
              : `Condição inválida na linha ${dbg.reason.line}: ${dbg.reason.message}`}
        </p>
      )}

      <h5>BREAKPOINTS</h5>
      {bps.length === 0 ? (
        <span className="hint">Clique na margem esquerda do editor para marcar uma linha.</span>
      ) : (
        <ul className="bp-list" data-testid="bp-list">
          {bps.map((b) => (
            <li key={b.line}>
              <input
                type="checkbox"
                checked={b.enabled}
                aria-label={`Ativar breakpoint da linha ${b.line}`}
                onChange={(e) => store.editBreakpoint(b.line, { enabled: e.target.checked })}
              />
              <span>linha {b.line}</span>
              <input
                className="bp-cond"
                placeholder="condição (opcional)"
                maxLength={200}
                defaultValue={b.condition ?? ''}
                aria-label={`Condição do breakpoint da linha ${b.line}`}
                onBlur={(e) => {
                  const condition = e.target.value.trim();
                  store.editBreakpoint(b.line, condition ? { condition } : { condition: undefined });
                }}
              />
              <button
                aria-label={`Remover breakpoint da linha ${b.line}`}
                onClick={() => store.editBreakpoint(b.line, null)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <h5>OBSERVAR</h5>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (watch.trim()) store.setWatches([...dev.watches, watch.trim()]);
          setWatch('');
        }}
      >
        <input
          value={watch}
          onChange={(e) => setWatch(e.target.value)}
          placeholder="expressão somente leitura, ex.: len(fila)"
          maxLength={200}
          data-testid="watch-input"
        />
      </form>
      <ul className="watch-list" data-testid="watch-list">
        {dev.watches.map((w, i) => {
          const view = dbg?.watches.find((x) => x.expr === w);
          return (
            <li key={i}>
              <code>{w}</code> ={' '}
              {view?.error ? (
                <span className="err">{view.error}</span>
              ) : view?.value ? (
                <Value v={view.value} />
              ) : (
                '—'
              )}
              <button
                aria-label={`Parar de observar ${w}`}
                onClick={() => store.setWatches(dev.watches.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>

      {dbg && dbg.stack.length > 0 && (
        <>
          <h5>PILHA</h5>
          <ol className="dbg-stack" data-testid="dbg-stack">
            {[...dbg.stack].reverse().map((f, i) => (
              <li key={i}>
                {f.fn}
                {f.line ? ` · linha ${f.line}` : ''}
              </li>
            ))}
          </ol>
        </>
      )}
      {dbg?.scopes.map((s) => (
        <div className="scope" key={s.frame} data-testid={`dbg-scope-${s.frame}`}>
          <h5>{s.name}</h5>
          <table>
            <tbody>
              {s.vars.map((v) => (
                <tr key={v.name} className={v.changed ? 'changed' : ''}>
                  <td>
                    {v.name}
                    {v.param ? ' (parâmetro)' : ''}
                  </td>
                  <td>
                    <Value v={v.value} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {dbg?.errors.map((e, i) => (
        <p className="err" key={i}>
          {e}
        </p>
      ))}

      {techs.includes('profiler') && (
        <>
          <h5>
            PROFILER{' '}
            <label>
              <input
                type="checkbox"
                checked={dev.profiling}
                onChange={(e) => store.setProfiling(e.target.checked)}
                data-testid="prof-toggle"
              />{' '}
              ligado
            </label>
          </h5>
          {dev.profiling && prof && (
            <div className="prof" data-testid="prof-view">
              <p>
                {prof.instructions} instruções · {prof.ticks} ticks ({prof.compute} cálculo, {prof.action}{' '}
                ação) · espera: {prof.wait.message + prof.wait.lock + prof.wait.other}
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Função</th>
                    <th>Chamadas</th>
                    <th>Inclusivo</th>
                    <th>Exclusivo</th>
                  </tr>
                </thead>
                <tbody>
                  {prof.fns.slice(0, 8).map((f) => (
                    <tr key={f.fn}>
                      <td>{f.fn}</td>
                      <td>{f.calls}</td>
                      <td>{f.inclusive}</td>
                      <td>{f.exclusive}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table>
                <thead>
                  <tr>
                    <th>API</th>
                    <th>Chamadas</th>
                    <th>Ticks</th>
                    <th>Falhas</th>
                    <th>Repetidas</th>
                  </tr>
                </thead>
                <tbody>
                  {prof.api.slice(0, 10).map((a) => (
                    <tr key={a.name}>
                      <td>{a.name}</td>
                      <td>{a.calls}</td>
                      <td>{a.ticks}</td>
                      <td>{a.fails}</td>
                      <td>{a.repeats}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {(snapshot?.guild || snapshot?.world.base) && (
        <>
          <h5>
            DIAGNÓSTICO{' '}
            <label>
              <input
                type="checkbox"
                checked={dev.diagnostics}
                onChange={(e) => store.setDiagnostics(e.target.checked)}
                data-testid="diag-toggle"
              />{' '}
              ligado
            </label>
          </h5>
          {dev.diagnostics && diag && (
            <div className="diag" data-testid="diag-view">
              {diag.waits.findings.length === 0 && !diag.industry?.findings.length && (
                <span className="hint">Nenhum problema detectado.</span>
              )}
              <ul>
                {diag.waits.findings.slice(0, 12).map((f, i) => (
                  <li key={i} className={`finding f-${f.kind}`}>
                    <strong>{f.kind}</strong> {f.subject}: {f.evidence}
                  </li>
                ))}
                {diag.industry?.findings.slice(0, 8).map((f, i) => (
                  <li key={`i${i}`} className="finding">
                    {f}
                  </li>
                ))}
              </ul>
              <h6>Grafo de espera</h6>
              <WaitGraphView graph={diag.waits} onAgent={(id) => store.selectAdventurer(id)} />
              <h6>Linha do tempo</h6>
              <TimelineView events={diag.timeline} dropped={diag.dropped} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
