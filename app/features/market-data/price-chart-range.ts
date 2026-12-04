import { addDays, startOfMonth, startOfUtcDate } from "~/calendar-dates";
import { succeed } from "~/result";
import { checkFieldLengthForReader } from "~/form-text";
import type { Result } from "~/result";
import { parseChoice } from "~/value-parsers";
import type { FieldOption } from "~/form";
import { formatNumber } from "~/formatting";
import { m } from "~/paraglide/messages.js";
import { monthsPerYear } from "~/time-units";

export const marketPriceChartRanges = ["1m", "3m", "1y"] as const;
export const priceChartRanges = [...marketPriceChartRanges, "5y"] as const;
export type PriceChartRange = (typeof priceChartRanges)[number];
/** The range of a chart that a page shows until the reader chooses another. */
const defaultPriceChartRange: PriceChartRange = "1y";
export const priceChartMonths: Readonly<Record<PriceChartRange, number>> = {
  "1m": 1,
  "3m": 3,
  "1y": monthsPerYear,
  "5y": 5 * monthsPerYear,
};

/** The closes for this range include those for every shorter range. */
export function longestChartRange<Range extends PriceChartRange>(
  ranges: readonly [Range, ...Range[]],
): Range {
  let longest = ranges[0];
  for (const range of ranges) {
    if (priceChartMonths[range] > priceChartMonths[longest]) longest = range;
  }
  return longest;
}

export const longestPriceChartRange = longestChartRange(priceChartRanges);

export function priceChartRangeOptions<Range extends PriceChartRange>(
  ranges: readonly Range[],
): FieldOption<Range>[] {
  return ranges.map((value) => ({
    value,
    label:
      priceChartMonths[value] < monthsPerYear
        ? m.market_data_month_range_label({
            count: formatNumber(priceChartMonths[value]),
          })
        : m.market_data_year_range_label({
            count: formatNumber(priceChartMonths[value] / monthsPerYear),
          }),
  }));
}

function parsePriceChartRange(
  value: unknown,
  source: string,
): Result<PriceChartRange, string> {
  if (value === null) return succeed(defaultPriceChartRange);
  if (typeof value === "string") {
    const text = checkFieldLengthForReader(value, source);
    if (!text.ok) return text;
  }
  return parseChoice(value, source, priceChartRanges);
}

/** The range that the search of an address chooses. A link of the page writes only a range that exists, so an address that someone changed by hand shows a year. */
export function readPriceChartRange(search: string): PriceChartRange {
  const range = parsePriceChartRange(
    new URLSearchParams(search).get("range"),
    "range",
  );
  return range.ok ? range.value : defaultPriceChartRange;
}

/** A month may lack the starting day, so subtracting months must stay inside it. */
export function priceChartStart(date: string, range: PriceChartRange): string {
  const first = startOfMonth(date, -priceChartMonths[range]);
  const last = addDays(startOfMonth(first, 1), -1);
  const day = Math.min(
    startOfUtcDate(date).getUTCDate(),
    startOfUtcDate(last).getUTCDate(),
  );
  return addDays(first, day - 1);
}
