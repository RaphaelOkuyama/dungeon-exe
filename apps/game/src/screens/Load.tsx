import { Portrait } from '../components/Portrait';
import { useEffect, useRef, useState } from 'react';
import { languageDefinition } from '@dungeon/scripting';
import { useGame } from '../store';
import { deleteCampaign, listCampaigns, putSave, type CampaignEntry } from '../persistence/db';
import { parseSave, type Save } from '../persistence/schema';

function exportSaveFile(save: Save) {
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug =
    save.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'campanha';
  a.href = url;
  a.download = `dungeon-exe-${slug}-${save.language}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function Load() {
  const { go, startCampaign } = useGame();
  const [items, setItems] = useState<CampaignEntry[] | null>(null);
  const [notice, setNotice] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const refresh = () =>
    void listCampaigns()
      .then(setItems)
      .catch(() => setItems([]));
  useEffect(refresh, []);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    setNotice('');
    try {
      const parsed = parseSave(JSON.parse(await file.text()));
      if (!parsed.ok) {
        setNotice(`Falha ao importar: ${parsed.error}`);
        return;
      }
      const existing = items?.some((i) => i.id === parsed.save.id);
      const toStore: Save = existing
        ? { ...parsed.save, id: crypto.randomUUID(), name: `${parsed.save.name.slice(0, 46)} (importado)` }
        : parsed.save;
      await putSave(toStore);
      setNotice(`Campanha "${toStore.name}" importada com sucesso.`);
      refresh();
    } catch {
      setNotice('Arquivo JSON inválido ou corrompido.');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <div className="panel-screen">
      <h2>Carregar campanha</h2>
      {notice && (
        <p role="status" data-testid="import-notice">
          {notice}
        </p>
      )}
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
                <>
                  <button
                    className="btn primary"
                    data-testid="save-load"
                    onClick={() => startCampaign(e.save!)}
                  >
                    Carregar
                  </button>
                  <button
                    className="btn"
                    data-testid="save-export"
                    title="Baixar backup .json da campanha e arquivos"
                    onClick={() => exportSaveFile(e.save!)}
                  >
                    Exportar
                  </button>
                </>
              )}
              <button className="btn ghost" onClick={() => void deleteCampaign(e.id).then(refresh)}>
                Apagar
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="row">
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          data-testid="save-import-input"
          hidden
          onChange={(ev) => void onImport(ev.target.files?.[0])}
        />
        <button className="btn" data-testid="save-import" onClick={() => fileInput.current?.click()}>
          Importar .json
        </button>
        <button className="btn ghost" onClick={() => go('menu')}>
          Voltar
        </button>
      </div>
    </div>
  );
}
