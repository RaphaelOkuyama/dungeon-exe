import { useEffect, useState } from 'react';
import { useGame } from '../store';
import { DEFAULT_SETTINGS, type Settings } from '../persistence/schema';
import { getSettings, putSettings } from '../persistence/db';
import { SettingsPanel } from '../components/SettingsPanel';

export function SettingsScreen() {
  const go = useGame((s) => s.go);
  const [s, setS] = useState<Settings>(DEFAULT_SETTINGS);
  useEffect(() => void getSettings().then(setS), []);
  return (
    <div className="panel-screen">
      <h2>Configurações</h2>
      <p className="muted">Valem para novas campanhas.</p>
      <SettingsPanel
        value={s}
        onChange={(v) => {
          setS(v);
          void putSettings(v);
        }}
      />
      <div className="row">
        <button className="btn ghost" onClick={() => go('menu')}>
          Voltar
        </button>
      </div>
    </div>
  );
}
