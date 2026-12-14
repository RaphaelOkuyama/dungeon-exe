import { nextRandom } from '../rng';

/* =============================================================================================
 * Infraestrutura compartilhada dos desafios (impl. 11). Cada minijogo é um conjunto de regras
 * puras sobre um estado JSON: nada aqui conhece o interpretador, React ou Phaser. A camada de host
 * (apps/game/runtime/challengeHost.ts) converte valores Python ↔ dados simples.
 * =========================================================================================== */

export type ChallengeKind =
  | 'snake'
  | 'sokoban'
  | 'tetromino'
  | 'runes'
  | 'mirrors'
  | 'towers'
  | 'circuits'
  | 'sudoku'
  | 'chess'
  | 'life';
export type Difficulty = 'apprentice' | 'expert' | 'master';
export const DIFFICULTIES: Difficulty[] = ['apprentice', 'expert', 'master'];
export const DIFFICULTY_ENUM: Record<Difficulty, string> = {
  apprentice: 'Apprentice',
  expert: 'Expert',
  master: 'Master',
};
export const DIFFICULTY_NAME: Record<Difficulty, string> = {
  apprentice: 'Aprendiz',
  expert: 'Especialista',
  master: 'Mestre',
};
export type ChallengeStatus = 'AVAILABLE' | 'ACTIVE' | 'VICTORY' | 'DEFEAT' | 'ABANDONED' | 'COMPLETED';
export type Dir = 'North' | 'East' | 'South' | 'West';
export const DIRS: Dir[] = ['North', 'East', 'South', 'West'];
/** y cresce para o Sul (mesma convenção da arena). */
export const VEC: Record<Dir, [number, number]> = {
  North: [0, -1],
  East: [1, 0],
  South: [0, 1],
  West: [-1, 0],
};

/** Valor simples trocado com o host: listas viram list, `{ t: [...] }` vira tuple, `{ e: [tipo, nome] }` vira enum. */
export type Plain = number | string | boolean | null | Plain[] | { t: Plain[] } | { e: [string, string] };
export const tup = (...items: Plain[]): { t: Plain[] } => ({ t: items });
export const en = (type: string, name: string): { e: [string, string] } => ({ e: [type, name] });
export const xy = (x: number, y: number) => tup(x, y);

/** Erro pedagógico de uso da API de um desafio (vira HostError com linha/coluna). */
export class ChallengeError extends Error {}

/** Contexto que as regras recebem em cada chamada. */
export interface Ctx {
  tick: number;
  /** artefato ativo nesta tentativa (já validado como compatível) */
  artifact: string | null;
  /** custo base de um sensor e de uma ação de desafio (CONFIG.challenges) */
  costs: { sense: number; action: number };
}

/** Uma função de desafio: aridade, custo em ticks e efeito puro sobre o estado do jogo. */
export interface ApiFn<G> {
  arity: [number, number];
  /** 'sense' | 'action' | número fixo de ticks */
  cost: 'sense' | 'action' | number;
  /** muda o estado? (sensores não mudam; usado para contar ações) */
  acts?: boolean;
  fn(g: G, args: Plain[], ctx: Ctx): Plain;
}

export interface LevelInfo {
  /** rótulo curto mostrado no Salão (ex.: "6×6") */
  label: string;
}

export interface Rules<G> {
  kind: ChallengeKind;
  /** níveis disponíveis por dificuldade (o índice é o argumento `level`, começando em 1) */
  levels: Record<Difficulty, LevelInfo[]>;
  create(d: Difficulty, level: number, seed: number, artifact: string | null): G;
  api: Record<string, ApiFn<G>>;
  status(g: G): 'ACTIVE' | 'VICTORY' | 'DEFEAT';
  score(g: G): number;
  /** eventos temporais (gravidade, ondas): simula até `tick` — função determinística só do tempo decorrido */
  catchUp?(g: G, tick: number): void;
  /** Próximo tick com mudança autônoma na tentativa. */
  due?(g: G): number;
  /** cópia SEGURA para a interface/laboratório: nunca inclui informação oculta (runas, peças futuras além da prévia) */
  view(g: G): unknown;
  /** texto curto do motivo de derrota/vitória */
  reason?(g: G): string;
}

/* ---------------------------------------- RNG local ---------------------------------------- */

/** Sorteios de um desafio usam seu próprio estado (nunca o RNG global, nunca a renderização). */
export function rngFrom(seed: number): { s: number } {
  return { s: (seed ^ 0x9e3779b9) >>> 0 };
}
export function rand(r: { s: number }): number {
  const [v, nx] = nextRandom(r.s);
  r.s = nx;
  return v;
}
export const randInt = (r: { s: number }, n: number) => Math.floor(rand(r) * n);
export function shuffle<T>(r: { s: number }, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(r, i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/* ---------------------------------------- validação ---------------------------------------- */

export function int(name: string, v: Plain | undefined, lo: number, hi: number): number {
  if (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi) return v;
  throw new ChallengeError(`${name}() espera um inteiro entre ${lo} e ${hi}.`);
}
export function dirArg(name: string, v: Plain | undefined): Dir {
  if (typeof v === 'string' && (DIRS as string[]).includes(v)) return v as Dir;
  throw new ChallengeError(`${name}() espera uma direção: North, East, South ou West.`);
}
export function cellArg(name: string, a: Plain[], w: number, h: number): [number, number] {
  const x = a[0];
  const y = a[1];
  if (typeof x === 'number' && typeof y === 'number' && Number.isInteger(x) && Number.isInteger(y)) {
    if (x < 0 || y < 0 || x >= w || y >= h)
      throw new ChallengeError(`${name}(): (${x}, ${y}) está fora do tabuleiro ${w}×${h}.`);
    return [x, y];
  }
  throw new ChallengeError(`${name}() espera coordenadas inteiras x, y.`);
}
/** Aceita (x, y) como tupla/lista de dois inteiros. */
export function pointArg(name: string, v: Plain | undefined, w: number, h: number): [number, number] {
  const items = Array.isArray(v) ? v : v && typeof v === 'object' && 't' in v ? v.t : null;
  if (!items || items.length !== 2) throw new ChallengeError(`${name}() espera uma posição (x, y).`);
  return cellArg(name, items, w, h);
}
export function enumArg(name: string, v: Plain | undefined, type: string, names: readonly string[]): string {
  if (typeof v === 'string' && names.includes(v)) return v;
  throw new ChallengeError(`${name}() espera ${type}.${names[0]} (ou outro valor de ${type}).`);
}

/* --------------------------- transformação de direções (artefatos) --------------------------- */

const ROT: Dir[] = ['North', 'East', 'South', 'West'];
/** Espelho do Inverso: N↔S, L↔O. Bússola do Caos: gira 90° a cada `period` movimentos. */
export function transformDir(d: Dir, artifact: string | null, moves: number, period = 12): Dir {
  if (artifact === 'inverse_mirror') return ROT[(ROT.indexOf(d) + 2) % 4]!;
  if (artifact === 'chaos_compass') return ROT[(ROT.indexOf(d) + Math.floor(moves / period)) % 4]!;
  return d;
}
