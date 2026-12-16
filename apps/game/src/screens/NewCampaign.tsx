import { Portrait } from '../components/Portrait';
import { languageVisual } from '../scenes/languageTheme';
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
  const theme = languageVisual(language);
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
      className="panel-screen new-campaign"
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
        <div
          data-testid="class-showcase"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '8px 12px',
            marginTop: 6,
            borderRadius: 10,
            background: `radial-gradient(circle at 14% 50%, ${theme.hex}2e, rgba(15,23,42,0.75) 68%)`,
            border: `1px solid ${theme.hex}88`,
            boxShadow: `0 0 20px ${theme.hex}24`,
            transition: 'all 220ms ease',
          }}
        >
          <div
            style={{
              display: 'grid',
              placeItems: 'center',
              width: 72,
              height: 78,
              flexShrink: 0,
              borderRadius: 8,
              background: `radial-gradient(circle, ${theme.hex}33, transparent 72%)`,
              filter: `drop-shadow(0 0 8px ${theme.hex}88)`,
            }}
          >
            <Portrait id={language} size={64} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <strong data-testid="campaign-language" style={{ fontSize: 15, color: theme.secondaryHex }}>
              {active.name} · {active.className}
            </strong>
            <span style={{ fontSize: 12, color: '#cbd5e1' }}>
              Assinatura visual: <b style={{ color: theme.hex }}>{theme.label}</b>
            </span>
            <small>
              A linguagem fica definida para toda a campanha. Atributos idênticos em todas as classes.
            </small>
          </div>
        </div>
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
