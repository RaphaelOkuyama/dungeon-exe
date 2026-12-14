export const MARKET_GOODS = {
  jelly: { reference: 120, price: 3, restock: 18 },
  bones: { reference: 70, price: 6, restock: 9 },
  crystals: { reference: 40, price: 11, restock: 4 },
  water: { reference: 36, price: 6, restock: 3 },
} as const;
export type MarketGood = keyof typeof MARKET_GOODS;
export const MARKET_IDS = Object.keys(MARKET_GOODS) as MarketGood[];
export const TRADE_INTERVAL = 600;
export const TRADE_BATCH = 30;

export interface MarketState {
  stock: Record<MarketGood, number>;
  due: number;
  history: {
    tick: number;
    actor: number;
    resource: MarketGood;
    count: number;
    coins: number;
    side: 'buy' | 'sell';
  }[];
}

export function newMarket(tick: number): MarketState {
  return {
    stock: Object.fromEntries(
      MARKET_IDS.map((id) => [id, MARKET_GOODS[id].reference]),
    ) as MarketState['stock'],
    due: tick + TRADE_INTERVAL,
    history: [],
  };
}

/** Garante em qualquer estoque que o maior preço de venda fique abaixo do menor preço de compra. */
export function marketPrice(id: MarketGood, stock: number, side: 'buy' | 'sell'): number {
  const { reference, price } = MARKET_GOODS[id];
  const scarcity = Math.max(0, Math.min(1, (reference - stock) / reference));
  return side === 'buy'
    ? Math.ceil(price * (1 + 0.7 * scarcity))
    : Math.max(1, Math.floor(price * (0.38 + 0.32 * scarcity)));
}
