import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, expect, it } from 'vitest';
import { getSave, newCampaign } from './db';
import { listRevisions, listScripts, saveRevision } from './library';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

it('banco v1 com campanha sobe para v2 sem perder a campanha', async () => {
  const c = newCampaign('Antiga', undefined, 3);
  await new Promise<void>((res, rej) => {
    const r = indexedDB.open('dungeon-exe', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('campaigns', { keyPath: 'id' });
      r.result.createObjectStore('kv');
    };
    r.onsuccess = () => {
      const t = r.result.transaction('campaigns', 'readwrite');
      t.objectStore('campaigns').put(c);
      t.oncomplete = () => (r.result.close(), res());
      t.onerror = () => rej(t.error);
    };
  });
  expect(await listScripts()).toEqual([]); // abre em v2 e cria as stores novas
  expect((await getSave(c.id)).name).toBe('Antiga');
});

it('revisões: só grava quando o código muda e encadeia com a anterior', async () => {
  const a = await saveRevision(null, 'farm', 'attack()');
  const same = await saveRevision(a.script.id, 'farm', 'attack()');
  expect(same.created).toBe(false);
  const b = await saveRevision(a.script.id, 'farm', 'attack()\ncollect()', 'coleta');
  expect(b.revision.parent).toBe(a.revision.id);
  const revs = await listRevisions(a.script.id);
  expect(revs.map((r) => r.code)).toEqual(['attack()\ncollect()', 'attack()']);
  await expect(saveRevision(null, 'x', 'a'.repeat(20_001))).rejects.toThrow(/grande demais/);
});
