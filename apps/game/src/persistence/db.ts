import { ECONOMY_VERSION, NG_RULES, createWorldState, newEndgame, type NewGameRule } from '@dungeon/engine';
import {
  C_STARTER,
  CPP_STARTER,
  RUST_STARTER,
  CSHARP_STARTER,
  GO_STARTER,
  JAVA_STARTER,
  LEGACY_LANGUAGE,
  runtimeFor,
  type AvailableLanguage,
} from '@dungeon/scripting';
import {
  DEFAULT_SETTINGS,
  ENDGAME_SAVE_VERSION,
  SAVE_VERSION,
  SettingsSchema,
  parseSave,
  type Save,
  type Settings,
} from './schema';

const DB_NAME = 'dungeon-exe';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // v2 (impl. 10): só acrescenta a biblioteca de scripts; campanhas e kv ficam como estão
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('campaigns')) db.createObjectStore('campaigns', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('scripts')) db.createObjectStore('scripts', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('revisions'))
        db.createObjectStore('revisions', { keyPath: 'id' }).createIndex('script', 'script');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function tx<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req.result);
      t.onerror = t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export const INITIAL_CODE = 'attack()\n';
const INITIAL_SOURCES: Record<AvailableLanguage, string> = {
  python: INITIAL_CODE,
  javascript: 'attack();\n',
  java: JAVA_STARTER + '\n',
  csharp: CSHARP_STARTER + '\n',
  go: GO_STARTER + '\n',
  c: C_STARTER,
  cpp: CPP_STARTER,
  rust: RUST_STARTER,
};

export function newCampaign(
  name: string,
  settings: Settings = DEFAULT_SETTINGS,
  seed = Date.now() % 2 ** 31,
  language: AvailableLanguage = LEGACY_LANGUAGE,
): Save {
  runtimeFor(language);
  return {
    id: crypto.randomUUID(),
    name: name.trim() || 'Aventureiro',
    saveVersion: SAVE_VERSION,
    language,
    updatedAt: Date.now(),
    code: INITIAL_SOURCES[language],
    settings,
    world: createWorldState(seed, ECONOMY_VERSION),
  };
}

export function newGamePlus(source: Save, rules: NewGameRule[], seed: number): Save | null {
  if (
    source.world.endgame?.completed == null ||
    'experimental' in source.world ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0x7fffffff ||
    rules.some((rule) => !NG_RULES.includes(rule))
  )
    return null;
  const next = newCampaign(source.name.slice(0, 48) + ' · NG+', source.settings, seed, source.language);
  next.saveVersion = ENDGAME_SAVE_VERSION;
  next.world.endgame = {
    ...newEndgame(),
    origin: { name: source.name, seed: source.world.seed, rules: [...new Set(rules)] },
  };
  return next;
}

export async function putSave(save: Save): Promise<void> {
  const ok = parseSave(save);
  if (!ok.ok) throw new Error(`Save inválido: ${ok.error}`);
  let incompatible = false;
  try {
    await tx('campaigns', 'readwrite', (store) => {
      const existing = store.get(save.id);
      existing.onsuccess = () => {
        const previous = existing.result as { language?: unknown } | undefined;
        if (
          previous &&
          (previous.language === undefined ? LEGACY_LANGUAGE : previous.language) !== ok.save.language
        ) {
          incompatible = true;
          store.transaction.abort();
          return;
        }
        store.put({ ...ok.save, updatedAt: Date.now() });
      };
      return existing;
    });
  } catch (error) {
    if (incompatible) throw new Error('A linguagem de uma campanha existente é imutável.', { cause: error });
    throw error;
  }
}

export type CampaignEntry = { id: string; name?: string; updatedAt?: number; save?: Save; error?: string };

/** Lista tudo; entradas corrompidas aparecem com `error` para o jogador poder removê-las. */
export async function listCampaigns(): Promise<CampaignEntry[]> {
  const rows = (await tx('campaigns', 'readonly', (s) => s.getAll())) as Record<string, unknown>[];
  return rows
    .map((raw): CampaignEntry => {
      const id = String(raw?.id ?? '?');
      const r = parseSave(raw);
      return r.ok
        ? { id, name: r.save.name, updatedAt: r.save.updatedAt, save: r.save }
        : { id, name: typeof raw?.name === 'string' ? raw.name : undefined, error: r.error };
    })
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export async function getSave(id: string): Promise<Save> {
  const raw = await tx('campaigns', 'readonly', (s) => s.get(id));
  const r = parseSave(raw);
  if (!r.ok) throw new Error(`Save corrompido ou incompatível: ${r.error}`);
  return r.save;
}

export const deleteCampaign = (id: string) => tx('campaigns', 'readwrite', (s) => s.delete(id));

export async function getSettings(): Promise<Settings> {
  try {
    const r = SettingsSchema.safeParse(await tx('kv', 'readonly', (s) => s.get('settings')));
    return r.success ? r.data : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const putSettings = (s: Settings) =>
  tx('kv', 'readwrite', (st) => st.put(s, 'settings')).then(() => undefined);

export const getKv = (key: string): Promise<unknown> => tx('kv', 'readonly', (s) => s.get(key));
export const putKv = (key: string, value: unknown) =>
  tx('kv', 'readwrite', (s) => s.put(value, key)).then(() => undefined);
