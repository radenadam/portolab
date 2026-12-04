import type { Locator, Page } from "@playwright/test";

export function stockRangeStatistic(page: Page, name: string): Locator {
  return page
    .locator("dt")
    .filter({ has: page.getByRole("button", { name, exact: true }) })
    .locator("..");
}
