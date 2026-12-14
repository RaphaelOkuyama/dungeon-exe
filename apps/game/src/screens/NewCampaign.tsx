import { Portrait } from '../components/Portrait';
import { useState } from 'react';
import { LANGUAGES, LEGACY_LANGUAGE, languageDefinition, type AvailableLanguage } from '@dungeon/scripting';
import { useGame } from '../store';
import { getSettings, newCampaign, putSave } from '../persistence/db';

export function NewCampaign() {
  const { go, startCampaign } = useGame();
  const [name, setName] = useState('Aventureiro');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [language, setLanguage] = useState<AvailableLanguage>(LEGACY_LANGUAGE);
  const active = languageDefinition(language)!;
  async function create() {
    setBusy(true);
    try {
      const save = newCampaign(name, await getSettings(), undefined, language);
      await putSave(save);
      startCampaign(save);
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
      setBusy(false);
    }
  }
  return (
    <form
      className="panel-screen"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void create();
      }}
    >
      <h2>Nova campanha</h2>
      <label>
        Nome do aventureiro
        <input
          data-testid="campaign-name"
          value={name}
          autoComplete="off"
          onFocus={(e) => e.target.select()}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div className="lang">
        <fieldset className="campaign-classes">
          <legend>Classe e linguagem</legend>
          {LANGUAGES.flatMap((entry) =>
            entry.availability !== 'available'
              ? []
              : [
                  <label className={'campaign-class ' + entry.id} key={entry.id}>
                    <input
                      type="radio"
                      name="campaign-language"
                      checked={language === entry.id}
                      onChange={() => setLanguage(entry.id)}
                    />
                    <Portrait id={entry.id} />
                    <span>{entry.className}</span>
                    <small>
                      {entry.name} · {entry.extension}
                    </small>
                  </label>,
                ],
          )}
        </fieldset>
        <strong data-testid="campaign-language">
          {active.name} · {active.className}
        </strong>
        <small>A linguagem fica definida para toda a campanha.</small>
        <details>
          <summary>Linguagens planejadas</summary>
          <ul aria-label="Linguagens planejadas">
            {LANGUAGES.filter((language) => language.availability === 'planned').map((language) => (
              <li key={language.id}>
                {language.name} · {language.className} · indisponível
              </li>
            ))}
          </ul>
        </details>
      </div>
      {err && <p className="error">{err}</p>}
      <div className="row">
        <button type="button" className="btn ghost" onClick={() => go('menu')}>
          Voltar
        </button>
        <button className="btn primary" data-testid="campaign-create" disabled={busy} type="submit">
          {busy ? 'Preparando…' : 'Começar'}
        </button>
      </div>
    </form>
  );
}
