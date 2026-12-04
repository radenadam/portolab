import type { RouterContextProvider } from "react-router";
import { readPrices } from "~/features/market-data/read-prices.server";
import { readActivitySelection } from "./activity-selection";
import { tradeJournal } from "./trade-journal";
import type { Portfolio } from "./portfolio-store.server";

export function readActivity(
  context: Readonly<RouterContextProvider>,
  { url, portfolio, now }: { url: URL; portfolio: Portfolio; now: Date },
) {
  const selection = readActivitySelection(url.search);
  const prices = readPrices(context, now);
  return {
    orders: portfolio.orders,
    trades: tradeJournal(
      portfolio.orders,
      prices.quotes.filter((quote) => quote.kind === "stock"),
    ),
    prices: {
      now: prices.now,
      source: prices.source,
      latestAttempt: prices.latestAttempt,
    },
    now,
    status: selection.fields === undefined ? 200 : 400,
  };
}
