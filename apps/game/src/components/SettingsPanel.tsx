import type { Settings } from '../persistence/schema';

export function SettingsPanel({ value, onChange }: { value: Settings; onChange: (s: Settings) => void }) {
  return (
    <div className="settings">
      <label>
        Velocidade inicial da simulação
        <select
          data-testid="setting-speed"
          value={value.defaultSpeed}
          onChange={(e) => onChange({ ...value, defaultSpeed: Number(e.target.value) })}
        >
          {[1, 2, 4, 8, 16].map((n) => (
            <option key={n} value={n}>
              {n}x
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          data-testid="setting-autosave"
          checked={value.autosave}
          onChange={(e) => onChange({ ...value, autosave: e.target.checked })}
        />
        Salvar automaticamente
      </label>
    </div>
  );
}
