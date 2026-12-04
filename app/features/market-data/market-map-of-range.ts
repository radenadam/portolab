import type { MarketRange } from "./market-filters";
import type { readMarketMap } from "./read-market-map.server";

export type MarketMapData = ReturnType<typeof readMarketMap>;

/** The map of one range: the changes over that range, with the holdings that every range shares. */
export function marketMapOfRange(map: MarketMapData, range: MarketRange) {
  const { ranges, ...shared } = map;
  return { ...ranges[range], ...shared };
}

export type MarketRangeMap = ReturnType<typeof marketMapOfRange>;
