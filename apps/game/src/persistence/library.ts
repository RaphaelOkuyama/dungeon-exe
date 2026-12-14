import {
  assertLanguage,
  codeHash,
  LEGACY_LANGUAGE,
  runtimeFor,
  type AvailableLanguage,
  type LanguageId,
} from '@dungeon/scripting';
import { tx } from './db';

/** Biblioteca de scripts (fora do save da campanha): scripts nomeados e revisões imutáveis. */
export interface ScriptEntry {
  id: string;
  name: string;
  updatedAt: number;
  head: string; // id da última revisão
  language: LanguageId;
}
export interface Revision {
  id: string;
  script: string;
  hash: string;
  code: string;
  note: string;
  at: number;
  parent: string | null;
  language: LanguageId;
}
export const LIBRARY_LIMITS = { scripts: 200, revisions: 100, code: 20_000, name: 60, note: 200 } as const;

type Legacy<T extends { language: LanguageId }> = Omit<T, 'language'> & { language?: LanguageId };

export const listScripts = async () =>
  ((await tx('scripts', 'readonly', (s) => s.getAll())) as Legacy<ScriptEntry>[])
    .map((entry) => ({ ...entry, language: entry.language === undefined ? LEGACY_LANGUAGE : entry.language }))
    .sort((a, b) => b.updatedAt - a.updatedAt);

export const listRevisions = async (script: string) =>
  ((await tx('revisions', 'readonly', (s) => s.index('script').getAll(script))) as Legacy<Revision>[])
    .map((entry) => ({ ...entry, language: entry.language === undefined ? LEGACY_LANGUAGE : entry.language }))
    .sort((a, b) => b.at - a.at);

export function restoreRevision(revision: Revision, language: AvailableLanguage) {
  assertLanguage(language, revision.language);
  return revision.code;
}

/** Grava uma revisão nova só se o código mudou; devolve a revisão atual. */
export async function saveRevision(
  scriptId: string | null,
  name: string,
  code: string,
  note = '',
  language: AvailableLanguage = LEGACY_LANGUAGE,
): Promise<{ script: ScriptEntry; revision: Revision; created: boolean }> {
  runtimeFor(language);
  if (code.length > LIBRARY_LIMITS.code)
    throw new Error('Código grande demais para a biblioteca (limite 20 000 caracteres).');
  const scripts = await listScripts();
  let script = scripts.find((s) => s.id === scriptId) ?? null;
  if (script) assertLanguage(language, script.language);
  if (!script && scripts.length >= LIBRARY_LIMITS.scripts)
    throw new Error('A biblioteca está cheia (200 scripts).');
  const revs = script ? await listRevisions(script.id) : [];
  const hash = codeHash(code);
  if (revs[0]) assertLanguage(language, revs[0].language);
  if (script && revs[0]?.hash === hash && revs[0].code === code)
    return { script, revision: revs[0], created: false };
  const now = Date.now();
  const id = crypto.randomUUID();
  script = {
    id: script?.id ?? crypto.randomUUID(),
    name: (name.trim() || 'Sem nome').slice(0, LIBRARY_LIMITS.name),
    updatedAt: now,
    head: id,
    language,
  };
  const revision: Revision = {
    id,
    script: script.id,
    hash,
    code,
    note: note.slice(0, LIBRARY_LIMITS.note),
    at: now,
    parent: revs[0]?.id ?? null,
    language,
  };
  await tx('revisions', 'readwrite', (s) => s.put(revision));
  await tx('scripts', 'readwrite', (s) => s.put(script));
  // shortcut: revisões além de 100 por script são apagadas da mais antiga; exportar antes se quiser guardar tudo
  for (const old of revs.slice(LIBRARY_LIMITS.revisions - 1))
    await tx('revisions', 'readwrite', (s) => s.delete(old.id));
  return { script, revision, created: true };
}

export async function deleteScript(id: string) {
  for (const r of await listRevisions(id)) await tx('revisions', 'readwrite', (s) => s.delete(r.id));
  await tx('scripts', 'readwrite', (s) => s.delete(id));
}

export type DiffLine = { op: ' ' | '+' | '-'; text: string; a?: number; b?: number };
/** Diff por linhas (LCS). Entradas acima de 2000 linhas caem para comparação linha a linha. */
export function diffLines(a: string, b: string): DiffLine[] {
  const x = a.split('\n');
  const y = b.split('\n');
  if (x.length * y.length > 4_000_000)
    return [
      ...x.map((t, i) => ({ op: '-' as const, text: t, a: i + 1 })),
      ...y.map((t, i) => ({ op: '+' as const, text: t, b: i + 1 })),
    ];
  const n = x.length;
  const m = y.length;
  const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      L[i]![j] = x[i] === y[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) out.push({ op: ' ', text: x[i]!, a: ++i, b: ++j });
    else if (L[i + 1]![j]! >= L[i]![j + 1]!) out.push({ op: '-', text: x[i]!, a: ++i });
    else out.push({ op: '+', text: y[j]!, b: ++j });
  }
  while (i < n) out.push({ op: '-', text: x[i]!, a: ++i });
  while (j < m) out.push({ op: '+', text: y[j]!, b: ++j });
  return out;
}
