import { expect, test } from "@playwright/test";
import { locales } from "../app/paraglide/runtime.js";
import type { Locale } from "../app/paraglide/runtime.js";
import { languageNames } from "../app/language-names.ts";
import { recordedMarketServer } from "./recorded-market-server.ts";
import { chosenPassword, signInAndReturn } from "./accounts.ts";
import { newDevice } from "./new-device.ts";
import { impactRows } from "./trade-impact-rows.ts";
import { expectAccessibleScreen } from "./expect-accessible-screen.ts";
import { layoutProblems } from "./expect-layout.ts";

const texts: Record<Locale, { body: string; time: string }> = {
  id: {
    body: "Waktu harga AMMN dan TLKM: 30 Okt 2026, 16.14 WIB",
    time: "30 Okt 2026, 16.14 WIB",
  },
  en: {
    body: "Price time for AMMN and TLKM: Oct 30, 2026, 4:14 PM WIB",
    time: "Oct 30, 2026, 4:14 PM WIB",
  },
};

for (const javaScriptEnabled of [true, false]) {
  test.describe(`impact quote times with JavaScript ${String(javaScriptEnabled)}`, () => {
    test.use({ javaScriptEnabled });
    for (const locale of locales) {
      test(`shows portfolio quote times that differ from the ticket in ${languageNames[locale]}`, async ({
        browser,
      }) => {
        const server = await recordedMarketServer({ holdEarlierStocks: true });
        try {
          const student = await newDevice(browser, locale, {
            siteUrl: server.url,
            javaScriptEnabled,
          });
          try {
            const classPath = server.classPath;
            await student.goto(classPath);
            await signInAndReturn(student, {
              path: classPath,
              username: server.studentUsername,
              password: chosenPassword,
            });
            const impact = student.locator("#ticket-impact");
            await student.goto(classPath + "/stocks/TLKM/buy?lots=10");
            await expect(impactRows(impact)).toHaveCount(5);
            const label = texts[locale].body.split(":")[0] ?? "";
            await expect(impact.getByText(label)).toHaveCount(0);
            await student.goto(classPath + "/stocks/BBCA/buy?lots=10");
            await expect(impactRows(impact)).toHaveCount(5);
            const notice = impact.getByText(texts[locale].body, {
              exact: true,
            });
            await expect(notice).toBeVisible();
            await expect(
              student
                .locator("main header")
                .getByText(texts[locale].body, { exact: true }),
            ).toHaveCount(0);
            await expect(notice.locator("[data-number]")).toHaveText(
              texts[locale].time,
            );
            expect(await layoutProblems(student)).toEqual([]);
            if (javaScriptEnabled) await expectAccessibleScreen(student);
          } finally {
            await student.context().close();
          }
        } finally {
          await server.stop();
        }
      });
    }
  });
}
