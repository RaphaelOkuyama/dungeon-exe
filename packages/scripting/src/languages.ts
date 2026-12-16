export const LANGUAGES = [
  {
    id: 'python',
    name: 'Python',
    className: 'Guerreiro',
    extension: '.py',
    editor: 'python',
    availability: 'available',
  },
  {
    id: 'javascript',
    name: 'JavaScript',
    className: 'Assassino',
    extension: '.js',
    editor: 'javascript',
    availability: 'available',
  },
  {
    id: 'java',
    name: 'Java',
    className: 'Paladino',
    extension: '.java',
    editor: 'java',
    availability: 'available',
  },
  { id: 'c', name: 'C', className: 'Guardião', extension: '.c', editor: 'c', availability: 'available' },
  {
    id: 'cpp',
    name: 'C++',
    className: 'Arquimago',
    extension: '.cpp',
    editor: 'cpp',
    availability: 'available',
  },
  {
    id: 'go',
    name: 'Go',
    className: 'Necromante',
    extension: '.go',
    editor: 'go',
    availability: 'available',
  },
  {
    id: 'rust',
    name: 'Rust',
    className: 'Cavaleiro Rúnico',
    extension: '.rs',
    editor: 'rust',
    availability: 'available',
  },
  {
    id: 'csharp',
    name: 'C#',
    className: 'Feiticeiro',
    extension: '.cs',
    editor: 'csharp',
    availability: 'available',
  },
] as const;

export type LanguageDefinition = (typeof LANGUAGES)[number];
export type LanguageId = LanguageDefinition['id'];
export type AvailableLanguage = Extract<LanguageDefinition, { availability: 'available' }>['id'];
export const LEGACY_LANGUAGE = 'python' satisfies AvailableLanguage;
export const AVAILABLE_LANGUAGES = [
  'python',
  'javascript',
  'java',
  'csharp',
  'go',
  'c',
  'cpp',
  'rust',
] as const satisfies readonly AvailableLanguage[];

export function isAvailableLanguage(value: unknown): value is AvailableLanguage {
  return languageDefinition(value)?.availability === 'available';
}

export function languageDefinition(id: unknown) {
  return LANGUAGES.find((language) => language.id === id);
}

export function assertLanguage(expected: AvailableLanguage, actual: unknown): void {
  if (actual !== expected)
    throw new Error(`Linguagem incompatível com a execução ${languageDefinition(expected)?.name}.`);
}
