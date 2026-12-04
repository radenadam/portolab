import { expect, test } from "vitest";
import {
  longestChartRange,
  priceChartStart,
  readPriceChartRange,
} from "./price-chart-range";

test("keeps chart ranges on the same day and clamps them at the end of a shorter month", () => {
  expect(priceChartStart("2026-11-14", "3m")).toBe("2026-08-14");
  expect(priceChartStart("2025-03-31", "1m")).toBe("2025-02-28");
  expect(priceChartStart("2024-03-31", "1m")).toBe("2024-02-29");
  expect(priceChartStart("2026-12-31", "1y")).toBe("2025-12-31");
});
test("reads the range of an address and shows a year for a range that does not exist", () => {
  expect(readPriceChartRange("?range=5y&returnTo=%2F")).toBe("5y");
  for (const search of ["", "?range=1y", "?range=2y"])
    expect(readPriceChartRange(search)).toBe("1y");
});

test("chooses the range that needs the oldest closes regardless of option order", () => {
  const range = longestChartRange(["3m", "1y", "1m"]);
  expect(priceChartStart("2026-11-14", range)).toBe("2025-11-14");
});
