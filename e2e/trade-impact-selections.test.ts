import { expect, test } from "@playwright/test";
import { languageNames } from "../app/language-names.ts";
import { locales } from "../app/paraglide/runtime.js";
import type { Locale } from "../app/paraglide/runtime.js";
import { tradeImpactStudent } from "./trade-impact-student.ts";
import { impactRows } from "./trade-impact-rows.ts";

const labels: Record<Locale, { axis: string; beta: string; risk: string }> = {
  id: {
    axis: "Sumbu risiko dampak order di tiket",
    beta: "Beta",
    risk: "Simpangan baku",
  },
  en: {
    axis: "Ticket trade impact risk axis",
    beta: "Beta",
    risk: "Standard deviation",
  },
};

for (const locale of locales) {
  for (const javaScriptEnabled of [true, false]) {
    test.describe(`with JavaScript ${String(javaScriptEnabled)} in ${languageNames[locale]}`, () => {
      test.use({ javaScriptEnabled });
      test("keeps an old preview link usable and lets the reader select a valid axis", async ({
        page,
        browser,
      }) => {
        const { student, classPath } = await tradeImpactStudent(page, browser, {
          locale,
          kind: "diversified",
        });
        try {
          const query = new URLSearchParams({
            lots: "10",
            range: "3m",
            impact: "0.3",
            impactAxis: " BETA ",
          });
          const response = await student.goto(
            `${classPath}/stocks/BBCA/buy?${query}`,
          );
          expect(response?.status()).toBe(200);
          const impact = student.locator("#ticket-impact");
          const text = labels[locale];
          const axis = impact.getByRole("navigation", { name: text.axis });
          await expect(
            axis.getByRole("link", { name: text.beta, exact: true }),
          ).toHaveAttribute("aria-current", "true");
          await expect(impactRows(impact)).toHaveCount(5);
          await expect(
            impact.locator('svg line[data-map-line][x1="0%"][x2="100%"]'),
          ).toBeVisible();
          await axis
            .getByRole("link", { name: text.risk, exact: true })
            .click();
          await expect(
            axis.getByRole("link", { name: text.risk, exact: true }),
          ).toHaveAttribute("aria-current", "true");
          await expect(student).toHaveURL(
            (url) =>
              url.searchParams.get("impactAxis") === "risk" &&
              url.searchParams.get("range") === "3m",
          );
          await expect(
            student.locator('dialog input[name="lots"]'),
          ).toHaveValue("10");
          await expect(
            impact.locator('svg line[data-map-line][x1="0%"][x2="100%"]'),
          ).toHaveCount(0);
        } finally {
          await student.context().close();
        }
      });
    });
  }
}
