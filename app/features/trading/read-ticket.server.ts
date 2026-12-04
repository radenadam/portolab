import type { Database } from "~/database/database.server";
import {
  findStockQuote,
  listFreshStockQuotes,
} from "~/features/market-data/quote-store.server";
import { listStockHistory } from "~/features/market-data/history-store.server";
import { succeed } from "~/result";
import { lots, smallestOrderLots } from "~/units/lots";
import { rupiah } from "~/units/rupiah";
import { acceptedPriceRange } from "./accepted-prices";
import { cashSetAside, sharesInLots, sharesOfStock } from "./open-orders";
import type { OrderFailure } from "./order";
import { orderTradingDay } from "./order-trading-day";
import type { OrderTradingDay } from "./order-trading-day";
import type { SharesOfStock } from "./open-orders";
import type { Portfolio } from "./portfolio-store.server";
import { referencePrice } from "./reference-price";
import {
  attemptForCodes,
  missingQuoteText,
  quoteFailureText,
} from "~/features/market-data/quote-failure-text";
import { readLatestUpdateAttempt } from "~/features/market-data/update-attempts.server";
import { isPriceOfOrder } from "./check-order";
import { readTradePortfolio } from "./read-trade-portfolio.server";

/** The browser needs draft quantities without the student's full order history. */
export function readTicket(
  database: Database,
  portfolio: Portfolio,
  {
    code,
    now,
    delayMinutes,
  }: { code: string; now: Date; delayMinutes: number },
) {
  const day = orderTradingDay(now, delayMinutes);
  const quote = findStockQuote(database, code);
  const fresh = listFreshStockQuotes(database).get(code);
  const attempt = attemptForCodes(readLatestUpdateAttempt(database, "quotes"), [
    code,
  ]);
  const sale = sellableLots(
    code,
    sharesOfStock(portfolio, code, now),
    day.ok ? day.value : undefined,
  );
  const impact = readTradePortfolio(database, portfolio, { code, now, day });
  const buyable = impact.ok
    ? impact.value.stocks.find((holding) => holding.code === code)?.buyable
    : undefined;
  const reference =
    day.ok && quote !== undefined
      ? referencePrice(
          code,
          { quote, closes: listStockHistory(database, code) },
          day.value,
        )
      : undefined;
  return {
    impact,
    buyable,
    ...sale,
    now,
    day,
    quote,
    canFillNow:
      day.ok &&
      fresh !== undefined &&
      isPriceOfOrder(
        { tradingDay: day.value.date, tradesFrom: day.value.tradesFrom },
        fresh.quotedAt,
      ),
    quoteNotice:
      quote === undefined
        ? missingQuoteText(code, attempt, { now, delayMinutes })
        : quoteFailureText(attempt, [quote], { now, delayMinutes }),
    available: rupiah(
      portfolio.cash - cashSetAside(portfolio.orders, now).amount,
    ),
    range:
      reference === undefined || !day.ok
        ? undefined
        : reference.ok
          ? succeed(acceptedPriceRange(reference.value, day.value.rules))
          : reference,
  };
}

function sellableLots(
  code: string,
  stock: SharesOfStock,
  day: OrderTradingDay | undefined,
) {
  const free =
    day === undefined
      ? lots(0)
      : lots(
          Math.floor(
            (stock.held - stock.setAside.amount) / day.rules.lotShares,
          ),
        );
  const saleBlock:
    Extract<OrderFailure, { kind: "notEnoughShares" }> | undefined =
    day !== undefined && free < smallestOrderLots
      ? {
          kind: "notEnoughShares",
          code,
          lots: smallestOrderLots,
          ...sharesInLots(stock, day.rules.lotShares),
        }
      : undefined;
  return { free, saleBlock };
}
