import { Portrait } from '../components/Portrait';
import { useEffect, useState } from 'react';
import { languageDefinition } from '@dungeon/scripting';
import { useGame } from '../store';
import { deleteCampaign, listCampaigns, type CampaignEntry } from '../persistence/db';

export function Load() {
  const { go, startCampaign } = useGame();
  const [items, setItems] = useState<CampaignEntry[] | null>(null);
  const refresh = () =>
    void listCampaigns()
      .then(setItems)
      .catch(() => setItems([]));
  useEffect(refresh, []);
  return (
    <div className="panel-screen">
      <h2>Carregar campanha</h2>
      {items?.length === 0 && <p className="muted">Nenhuma campanha salva ainda.</p>}
      <div className="saves">
        {items?.map((e) => (
          <div key={e.id} className={`save ${e.error ? 'bad' : ''}`} data-testid="save-entry">
            {e.save && <Portrait id={e.save.language} />}
            <div className="save-meta">
              <strong>{e.name ?? 'Sem nome'}</strong>
              {e.save ? (
                <small>
                  {languageDefinition(e.save.language)?.name} · Nível {e.save.world.level} ·{' '}
                  {e.save.world.coins} moedas · {new Date(e.save.updatedAt).toLocaleString('pt-BR')}
                </small>
              ) : (
                <small className="error">Save inválido: {e.error}</small>
              )}
            </div>
            <div className="row">
              {e.save && (
                <button
                  className="btn primary"
                  data-testid="save-load"
                  onClick={() => startCampaign(e.save!)}
                >
                  Carregar
                </button>
              )}
              <button className="btn ghost" onClick={() => void deleteCampaign(e.id).then(refresh)}>
                Apagar
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="row">
        <button className="btn ghost" onClick={() => go('menu')}>
          Voltar
        </button>
      </div>
    </div>
  );
}
