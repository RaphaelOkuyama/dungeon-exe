import { useState } from 'react';
import { CATEGORIES, CONFIG, TECHS, arenaSize, closureOf, createWorldState } from '@dungeon/engine';
import { LEGACY_LANGUAGE, type AvailableLanguage } from '@dungeon/scripting';
import { lessonFor, lessonsFor } from '../lessons';
import { Session } from '../runtime/session';
import { useGame } from '../store';

/** Demonstração isolada: roda o exemplo num mundo descartável que tem só o que a página já liberou. */
function demo(id: string, code: string, language: AvailableLanguage) {
  const techs = closureOf(id);
  const state = createWorldState(42);
  state.techs = techs;
  state.introDone = true;
  const s = new Session(state, 1, language);
  s.world.expand(arenaSize(techs));
  s.runCode(code);
  s.advance(6 * CONFIG.ticksPerSecond);
  const w = s.world.state;
  const snap = s.snapshot();
  return {
    summary: `Em 6 segundos simulados: ${w.coins} moeda(s), ${w.jelly} gelatina(s), ${s.stats.kills} slime(s) derrotado(s).`,
    lines: snap.logs
      .filter((l) => l.kind === 'event' || l.kind === 'print' || l.kind === 'error')
      .slice(0, 6)
      .map((l) => l.text),
    state: s.runState,
  };
}

const Paragraphs = ({ items }: { items: string[] }) => (
  <>
    {items.map((p, i) => (
      <p key={i}>{p}</p>
    ))}
  </>
);

export function Grimoire() {
  const { snapshot, grimoirePage, openModal, setCode, code, campaign } = useGame();
  const language = campaign?.language ?? LEGACY_LANGUAGE;
  const lessons = lessonsFor(language);
  const owned = snapshot?.world.techs ?? ['attack'];
  const lesson = lessonFor(grimoirePage, language) ?? lessons[0]!;
  const unlocked = owned.includes(lesson.id);
  const [result, setResult] = useState<ReturnType<typeof demo> | null>(null);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [q, setQ] = useState('');
  const example = lesson.example + '\n';
  const needle = q.trim().toLowerCase();
  const go = (id: string) => {
    openModal('grimoire', id);
    setResult(null);
    setAsking(false);
  };

  const insert = () => {
    const cur = code.trim();
    if (!cur || cur === lesson.example.trim()) {
      setCode(example);
      openModal(null);
    } else setAsking(true);
  };

  return (
    <div className="grimoire" data-testid="grimoire">
      <aside>
        <input
          type="search"
          placeholder="Buscar página…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          data-testid="lesson-search"
          aria-label="Buscar página"
        />
        {CATEGORIES.map((c) => {
          const items = lessons.filter(
            (l) =>
              TECHS.find((t) => t.id === l.id)?.category === c.id &&
              (!needle || l.title.toLowerCase().includes(needle) || l.id.includes(needle)),
          );
          if (!items.length) return null;
          return (
            <div key={c.id} className="group">
              <h6>{c.name}</h6>
              {items.map((l) => (
                <button
                  key={l.id}
                  className={`${l.id === lesson.id ? 'on' : ''} ${owned.includes(l.id) ? '' : 'locked'}`}
                  data-testid={`lesson-${l.id}`}
                  onClick={() => go(l.id)}
                >
                  <code>{l.title}</code>
                  <small>{owned.includes(l.id) ? 'Página revelada' : 'Bloqueada'}</small>
                </button>
              ))}
            </div>
          );
        })}
      </aside>
      {!unlocked ? (
        <article className="lesson sealed">
          <h2>
            <code>{lesson.title}</code>
          </h2>
          <p>
            Esta página está selada. Adquira o conhecimento correspondente na Árvore do Conhecimento para
            revelá-la.
          </p>
          <button className="btn primary" onClick={() => openModal('tree')}>
            Abrir a Árvore
          </button>
        </article>
      ) : (
        <article className="lesson" data-testid="lesson-page">
          <h2>
            <code>{lesson.title}</code>
          </h2>
          <h4>O que é</h4>
          <Paragraphs items={lesson.what} />
          <h4>Por que usar</h4>
          <p>{lesson.why}</p>
          <h4>Sintaxe</h4>
          <pre>{lesson.syntax}</pre>
          <div className="two">
            <div>
              <h4>Parâmetros</h4>
              <p>{lesson.params}</p>
            </div>
            <div>
              <h4>Retorno</h4>
              <p>{lesson.returns}</p>
            </div>
          </div>
          <h4>Exemplo</h4>
          <pre className="example" data-testid="lesson-example">
            {lesson.example}
          </pre>
          <div className="row">
            <button className="btn primary" data-testid="insert-example" onClick={insert}>
              Inserir no editor
            </button>
            <button
              className="btn"
              onClick={() => {
                void navigator.clipboard?.writeText(lesson.example).then(() => setCopied(true));
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? 'Copiado' : 'Copiar'}
            </button>
            <button
              className="btn"
              data-testid="run-demo"
              onClick={() => setResult(demo(lesson.id, lesson.example, language))}
            >
              Testar em um mundo isolado
            </button>
          </div>
          {asking && (
            <div className="confirm" role="alertdialog" data-testid="insert-confirm">
              <p>Você já tem código no editor. O que fazer com o exemplo?</p>
              <div className="row">
                <button
                  className="btn primary"
                  data-testid="insert-replace"
                  onClick={() => {
                    setCode(example);
                    openModal(null);
                  }}
                >
                  Substituir meu código
                </button>
                <button
                  className="btn"
                  data-testid="insert-append"
                  onClick={() => {
                    setCode(code.replace(/\s*$/, '\n\n') + example);
                    openModal(null);
                  }}
                >
                  Acrescentar ao final
                </button>
                <button className="btn ghost" data-testid="insert-cancel" onClick={() => setAsking(false)}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
          {result && (
            <div className="demo" data-testid="demo-result">
              <strong>{result.summary}</strong>
              {result.lines.map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </div>
          )}
          <h4>No jogo</h4>
          <p>{lesson.inGame}</p>
          <h4>No mundo real</h4>
          <p>{lesson.realWorld}</p>
          <h4>Erros comuns</h4>
          {lesson.mistakes.map((m, i) => (
            <div className="mistake" key={i}>
              <pre>{m.code}</pre>
              <p>{m.why}</p>
            </div>
          ))}
          <h4>Exercício</h4>
          <p>{lesson.exercise}</p>
          {lesson.relations.length > 0 && (
            <>
              <h4>Relacionado</h4>
              <div className="row">
                {lesson.relations.map((r) => (
                  <button key={r} className="btn" data-testid={`rel-${r}`} onClick={() => go(r)}>
                    {lessonFor(r, language)?.title ?? r}
                  </button>
                ))}
              </div>
            </>
          )}
        </article>
      )}
    </div>
  );
}
