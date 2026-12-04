import { AnalysisAllocation } from "./analysis-allocation";
import { valuationForTest } from "./measures-for-test.server";
import { conceptLessonDataForTest } from "~/features/learning/concept-lesson-data-for-test";
import { stockQuote } from "~/features/market-data/stock-quote";
import { valuePortfolio } from "~/features/trading/value-portfolio";
import { rupiah } from "~/units/rupiah";
import { shares } from "~/units/shares";
import type { ClassId } from "~/features/classes/classes.schema";
import { renderMarkupForTest } from "~/render-markup-for-test";
import { renderInRouterForTest } from "~/render-in-router-for-test";
import { textOfMarkupForTest } from "~/text-of-markup-for-test";
import { switchLocaleForTest } from "~/switch-locale-for-test";
import { languageNames } from "~/language-names";
import { locales } from "~/paraglide/runtime.js";
import type { Locale } from "~/paraglide/runtime.js";
import { expect, test } from "vitest";

const weightFormulaTexts: Record<Locale, string> = {
  id: "Nilai setiap saham atau kas dibagi nilai total portofolio.",
  en: "The value of each stock or of the cash divided by the total value of the portfolio.",
};

const quoteTexts: Record<
  Locale,
  { time: string; sector: string; note: string }
> = {
  id: {
    time: "29 Okt 2026, 16.14 WIB",
    sector: "Keuangan",
    note: "Waktu harga BMRI: 29 Okt 2026, 16.14 WIB",
  },
  en: {
    time: "Oct 29, 2026, 4:14 PM WIB",
    sector: "Financials",
    note: "Price time for BMRI: Oct 29, 2026, 4:14 PM WIB",
  },
};

for (const locale of locales) {
  test(`says what the formula of a weight computes before the formula in the card of the allocation, in ${languageNames[locale]}`, () => {
    switchLocaleForTest(locale);
    const html = renderMarkupForTest(
      <AnalysisAllocation
        valuation={valuationForTest(["BBCA", "TLKM"])}
        reader={{ kind: "owner", classId: 7 as ClassId }}
      />,
      conceptLessonDataForTest(),
    );
    const sentence = `<p>${weightFormulaTexts[locale]}</p>`;
    expect(html).toContain(sentence);
    // The sentence stands right before the formula that it explains.
    const formula = html.slice(html.indexOf(sentence) + sentence.length);
    expect(
      textOfMarkupForTest(formula.slice(0, formula.indexOf("</p>"))),
    ).toMatch(/^w/u);
  });

  test(`puts a differing price time beside its stock and lists that stock beside its sector in ${languageNames[locale]}`, () => {
    switchLocaleForTest(locale);
    const base = valuationForTest(["BBCA", "TLKM"]);
    // The recorded BMRI quote is one trading day older than BBCA and TLKM.
    const older = stockQuote("BMRI", [3720, 3720], "2026-10-29T09:14:58.000Z");
    const valuation = valuePortfolio(
      {
        cash: base.cash,
        holdings: [
          ...base.holdings,
          { code: "BMRI", shares: shares(100), cost: rupiah(372_558) },
        ],
      },
      base.startingCash,
      new Map([
        ["BMRI", older],
        ...base.holdings.flatMap((holding) =>
          holding.kind === "priced"
            ? [[holding.code, holding.quote] as const]
            : [],
        ),
      ]),
    );
    const reader = { kind: "owner", classId: 7 as ClassId } as const;
    const render = (group: "stock" | "sector"): string =>
      renderInRouterForTest(
        <AnalysisAllocation valuation={valuation} reader={reader} />,
        conceptLessonDataForTest(),
        `/?allocation=${group}`,
      );
    const text = quoteTexts[locale];
    const stocks = render("stock");
    expect(stocks.match(/<time [^>]*>.*?<\/time>/gu)).toHaveLength(1);
    expect(textOfMarkupForTest(stocks)).toContain(`BMRI${text.time}`);
    const sectors = textOfMarkupForTest(render("sector"));
    expect(sectors).toContain(`${text.sector}${text.note}`);
    expect(sectors.split(text.note)).toHaveLength(2);
  });
}
