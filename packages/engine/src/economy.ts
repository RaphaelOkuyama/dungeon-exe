import { RESOURCE_IDS, type Cost, type ResourceId } from './creatures';

/** Contabilidade econômica: contadores acumulados + anel de baldes temporais (memória limitada, determinística, só inteiros). */
export const BUCKET_TICKS = 600; // 6 s simulados
export const BUCKETS = 60; // 6 min de histórico
export const WINDOW_TICKS = { minute: 6000, five: 30000 } as const;

type Totals = Record<ResourceId, number>;
export interface Ledger {
  /** tick em que a contabilidade começou (saves migrados começam no tick do carregamento) */
  start: number;
  produced: Totals;
  consumed: Totals;
  wasted: Totals;
  ring: { ids: number[]; v: Record<ResourceId, number[]> };
}
export interface EconomyState {
  caps: { energy: number; water: number };
  ledger: Ledger;
  energyMode: 'off' | 'auto' | 'reserve';
  energyReserve: number;
  /** consumo de energia acumulado em milésimos (0..999): evita perda por arredondamento */
  energyFrac: number;
  /** a última ação elegível foi energizada (indicador da interface) */
  energyActive: boolean;
  waterProgress: number;
  /** corrupção acumulada por catalisadores (0 até corruptionThreshold-1); zera ao corromper uma criatura */
  corruption: number;
  upgrades: Record<string, number>;
}

const zero = (): Totals => Object.fromEntries(RESOURCE_IDS.map((k) => [k, 0])) as Totals;
export const createLedger = (start = 0): Ledger => ({
  start,
  produced: zero(),
  consumed: zero(),
  wasted: zero(),
  ring: {
    ids: Array.from({ length: BUCKETS }, () => -1),
    v: Object.fromEntries(
      RESOURCE_IDS.map((k) => [k, Array.from({ length: BUCKETS * 3 }, () => 0)]),
    ) as Record<ResourceId, number[]>,
  },
});
export const createEconomy = (tick = 0): EconomyState => ({
  caps: { energy: 200, water: 100 },
  ledger: createLedger(tick),
  energyMode: 'off',
  energyReserve: 0,
  energyFrac: 0,
  energyActive: false,
  waterProgress: 0,
  corruption: 0,
  upgrades: {},
});

export type Kind = 0 | 1 | 2; // produzido, consumido, desperdiçado
export function record(l: Ledger, tick: number, kind: Kind, id: ResourceId, n: number) {
  if (n <= 0) return;
  const b = Math.floor(tick / BUCKET_TICKS);
  const slot = b % BUCKETS;
  if (l.ring.ids[slot] !== b) {
    l.ring.ids[slot] = b;
    for (const k of RESOURCE_IDS) for (let j = 0; j < 3; j++) l.ring.v[k]![slot * 3 + j] = 0;
  }
  l.ring.v[id]![slot * 3 + kind]! += n;
  (kind === 0 ? l.produced : kind === 1 ? l.consumed : l.wasted)[id] += n;
}

export interface WindowStat {
  produced: number;
  consumed: number;
  wasted: number;
  /** ticks efetivamente observados (≤ janela pedida) */
  observed: number;
}
export function windowStat(l: Ledger, tick: number, id: ResourceId, windowTicks: number): WindowStat {
  const nowB = Math.floor(tick / BUCKET_TICKS);
  const from = Math.max(
    nowB - Math.floor(windowTicks / BUCKET_TICKS) + 1,
    Math.floor(l.start / BUCKET_TICKS),
  );
  const out: WindowStat = { produced: 0, consumed: 0, wasted: 0, observed: 0 };
  for (let b = from; b <= nowB; b++) {
    const slot = b % BUCKETS;
    if (l.ring.ids[slot] !== b) continue;
    out.produced += l.ring.v[id][slot * 3]!;
    out.consumed += l.ring.v[id][slot * 3 + 1]!;
    out.wasted += l.ring.v[id][slot * 3 + 2]!;
  }
  out.observed = Math.max(0, Math.min(windowTicks, tick - l.start));
  return out;
}

/** Quantidade válida: inteiro finito e não negativo, em faixa segura. */
export const validAmount = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 1e9;
export const validCost = (c: Cost): boolean =>
  Object.values(c).every((v) => v === undefined || validAmount(v));
