import type { AvailableLanguage } from '@dungeon/scripting';

export type VisualMotif = 'pulse' | 'shadow' | 'halo' | 'flame' | 'wisp' | 'shard' | 'star' | 'ember';

export interface LanguageVisual {
  primary: number;
  secondary: number;
  hex: string;
  secondaryHex: string;
  label: string;
  motif: VisualMotif;
}

/** Assinatura visual exclusiva de cada linguagem durante a execução e na seleção de classes. */
export const LANGUAGE_VISUALS: Record<AvailableLanguage, LanguageVisual> = {
  python: {
    primary: 0x42e2cc,
    secondary: 0x99f6e4,
    hex: '#42e2cc',
    secondaryHex: '#99f6e4',
    label: 'Energia turquesa',
    motif: 'pulse',
  },
  javascript: {
    primary: 0xa855f7,
    secondary: 0xd8b4fe,
    hex: '#a855f7',
    secondaryHex: '#d8b4fe',
    label: 'Rastros de sombras violetas',
    motif: 'shadow',
  },
  java: {
    primary: 0xfbbf24,
    secondary: 0xfef08a,
    hex: '#fbbf24',
    secondaryHex: '#fef08a',
    label: 'Luz sagrada dourada',
    motif: 'halo',
  },
  csharp: {
    primary: 0xef4444,
    secondary: 0xfca5a5,
    hex: '#ef4444',
    secondaryHex: '#fca5a5',
    label: 'Chamas escarlates',
    motif: 'flame',
  },
  go: {
    primary: 0x22c55e,
    secondary: 0x86efac,
    hex: '#22c55e',
    secondaryHex: '#86efac',
    label: 'Invocações espectrais verdes',
    motif: 'wisp',
  },
  c: {
    primary: 0x94a3b8,
    secondary: 0xe2e8f0,
    hex: '#94a3b8',
    secondaryHex: '#e2e8f0',
    label: 'Fragmentos de pedra',
    motif: 'shard',
  },
  cpp: {
    primary: 0x38bdf8,
    secondary: 0xbae6fd,
    hex: '#38bdf8',
    secondaryHex: '#bae6fd',
    label: 'Constelações e círculos azuis',
    motif: 'star',
  },
  rust: {
    primary: 0xf97316,
    secondary: 0xfdba74,
    hex: '#f97316',
    secondaryHex: '#fdba74',
    label: 'Runas e brasas incandescentes',
    motif: 'ember',
  },
};

export function languageVisual(lang: string | undefined): LanguageVisual {
  return LANGUAGE_VISUALS[(lang as AvailableLanguage) ?? 'python'] ?? LANGUAGE_VISUALS.python;
}
