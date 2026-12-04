import { expect, test } from "vitest";
import { databaseContext } from "~/database/database.server";
import { languageNames } from "~/language-names";
import { locales } from "~/paraglide/runtime.js";
import type { Locale } from "~/paraglide/runtime.js";
import { switchLocaleForTest } from "~/switch-locale-for-test";
import { defaultMarketFilters } from "./market-filters";
import { marketContextForTest } from "./market-context-for-test.server";
import { stockQuotes, indexQuotes } from "./market-data.schema";
import { readMarket } from "./read-market.server";
import {
  marketViewPropsForTest,
  marketRowForTest,
  renderMarketForTest,
} from "./market-view-for-test";

const texts: Record<
  Locale,
  {
    shared: string;
    reason: string;
    heading: string;
    missing: string;
    missingValue: string;
    olderDay: string;
    olderTime: string;
  }
> = {
  id: {
    shared: "Harga 30 Okt 2026, 16.14 WIB.",
    reason:
      "Baru 0 dari 24 imbal hasil bulanan yang dibutuhkan beta dan volatilitas.",
    heading: "Mengapa beta dan volatilitas belum tersedia",
    missing: "Portolab belum memiliki harga WIFI.",
    missingValue: "-",
    olderDay: "29 Okt 2026",
    olderTime: "29 Okt 2026, 16.14",
  },
  en: {
    shared: "Prices Oct 30, 2026, 4:14 PM WIB.",
    reason: "Only 0 of the 24 monthly returns that beta and volatility need.",
    heading: "Why beta and volatility are unavailable",
    missing: "Portolab has no price for WIFI yet.",
    missingValue: "-",
    olderDay: "Oct 29, 2026",
    olderTime: "Oct 29, 2026, 4:14 PM",
  },
};

for (const locale of locales) {
  test(`states one shared quote time and keeps exceptions beside their prices, even for one stock, in ${languageNames[locale]}`, async () => {
    switchLocaleForTest(locale);
    const props = await marketViewPropsForTest();
    const html = renderMarketForTest(props);
    expect(html.split(texts[locale].shared)).toHaveLength(2);
    for (const code of ["BBCA", "TLKM", "GOTO", "UNVR"])
      expect(marketRowForTest(html, code)).not.toContain("<time");
    for (const [code, date] of [
      ["BMRI", "2026-10-29T"],
      ["KLBF", "2026-10-30T09:13:"],
      ["ITMG", "2026-10-30T09:10:"],
    ] as const)
      expect(marketRowForTest(html, code)).toMatch(
        new RegExp(`<time datetime="${date}`, "i"),
      );
    // The column of prices is too narrow for a date with its time, so a price of another day shows its day alone, and the page of the stock shows its time.
    expect(marketRowForTest(html, "BMRI")).toContain(texts[locale].olderDay);
    expect(marketRowForTest(html, "BMRI")).not.toContain(
      texts[locale].olderTime,
    );
    expect(marketRowForTest(html, "WIFI")).toContain(texts[locale].missing);
    expect(marketRowForTest(html, "WIFI")).not.toContain("<time");
    const single = renderMarketForTest(props, {
      filters: { ...defaultMarketFilters, query: "BBCA" },
    });
    // The one stock and the IHSG share no minute, so the latest of them is stated once.
    expect(single.split(texts[locale].shared)).toHaveLength(2);
    expect(marketRowForTest(single, "BBCA")).not.toContain("<time");
  });

  test(`keeps missing measures in value cells and explains each reason once below the table in ${languageNames[locale]}`, async () => {
    switchLocaleForTest(locale);
    const props = await marketViewPropsForTest();
    const html = renderMarketForTest(props);
    const row = marketRowForTest(html, "GOTO");
    expect(row.match(/aria-describedby="market-measure-notes"/g)).toHaveLength(
      2,
    );
    expect(row.split(`>${texts[locale].missingValue}</td>`)).toHaveLength(3);
    expect(row).not.toContain(texts[locale].reason);
    expect(html.split(texts[locale].reason)).toHaveLength(2);
    expect(html).toContain(texts[locale].heading);
    const single = renderMarketForTest(props, {
      filters: { ...defaultMarketFilters, query: "BBCA" },
    });
    expect(single).not.toContain(texts[locale].heading);
  });

  test(`omits the shared quote note when the price store has no quotes in ${languageNames[locale]}`, async () => {
    switchLocaleForTest(locale);
    const props = await marketViewPropsForTest();
    const context = await marketContextForTest();
    context.get(databaseContext).delete(stockQuotes).run();
    context.get(databaseContext).delete(indexQuotes).run();
    const market = readMarket(context, props.now);
    expect(market.quotes).toHaveLength(0);
    const html = renderMarketForTest(props, market);
    expect(html).not.toContain(texts[locale].shared);
    expect(html).not.toContain("<time");
    expect(html).toContain(texts[locale].missing);
  });
}
