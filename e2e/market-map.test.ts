import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { locales } from "../app/paraglide/runtime.js";
import type { Locale } from "../app/paraglide/runtime.js";
import { languageNames } from "../app/language-names.ts";
import { chosenPassword, signInAndReturn } from "./accounts.ts";
import { recordedMarketServer } from "./recorded-market-server.ts";
import { newDevice } from "./new-device.ts";
import { holdClientScripts } from "./hold-client-scripts.ts";
import { expectMapLabelsClear } from "./expect-map-labels-clear.ts";
import { expectAccessibleScreen } from "./expect-accessible-screen.ts";
import { captureScreens } from "./capture-screens.ts";
import { chooseLanguage } from "./choose-language.ts";
import { createMarketClass } from "./create-market-class.ts";

const texts: Record<
  Locale,
  {
    title: string;
    axis: string;
    risk: string;
    points: string;
    indexClock: string;
    omitted: string;
    back: string;
    search: string;
    range: string;
    ranges: readonly (readonly [string, string])[];
  }
> = {
  id: {
    title: "Peta saham LQ45",
    axis: "Sumbu risiko",
    risk: "Simpangan baku",
    points: "Lihat titik pada peta",
    indexClock: "09.59 WIB",
    omitted: "Belum ada di peta",
    back: "‹ Kembali ke Pasar",
    search: "Cari saham",
    range: "Rentang perubahan harga",
    ranges: [
      ["1 bln", "1m"],
      ["3 bln", "3m"],
      ["1 thn", "1y"],
    ],
  },
  en: {
    title: "LQ45 stock map",
    axis: "Risk axis",
    risk: "Standard deviation",
    points: "See the points on the map",
    indexClock: "9:59 AM WIB",
    omitted: "Not on the map yet",
    back: "‹ Back to Market",
    search: "Search stocks",
    range: "Price change range",
    ranges: [
      ["1 mo", "1m"],
      ["3 mo", "3m"],
      ["1 yr", "1y"],
    ],
  },
};

for (const locale of locales)
  test(`opens stocks from the map and keeps ranges and filters before and after scripts load in ${languageNames[locale]}`, async ({
    browser,
  }, testInfo) => {
    // The index update can arrive before the stock update. Replaying that minute keeps the map in range when these recorded quotes are old.
    const server = await recordedMarketServer({
      recordedAt: new Date("2026-11-03T03:00:00Z"),
      indexQuotedAt: new Date("2026-11-03T02:59:00Z"),
    });
    const student = await newDevice(browser, locale, { siteUrl: server.url });
    const native = await newDevice(browser, locale, {
      siteUrl: server.url,
      javaScriptEnabled: false,
    });
    try {
      for (const reader of [student, native]) {
        await reader.goto(server.classPath);
        await signInAndReturn(reader, {
          path: server.classPath,
          username: server.studentUsername,
          password: chosenPassword,
        });
      }
      const address = `${server.classPath}/market?view=map`;
      await native.goto(address);
      const map = native.getByRole("region", { name: texts[locale].title });
      await expect(map.locator("svg").first()).toBeVisible();
      await expectMapLabelsClear(map.locator("svg").first());
      for (const [label, value] of texts[locale].ranges) {
        await native
          .getByRole("navigation", { name: texts[locale].range })
          .getByRole("link", { name: label, exact: true })
          .click();
        expect(new URL(native.url()).searchParams.get("mapRange")).toBe(value);
      }
      await native
        .getByRole("navigation", { name: texts[locale].axis })
        .getByRole("link", { name: texts[locale].risk, exact: true })
        .click();
      await expect(native).toHaveURL(/axis=risk/);
      await expectMapLabelsClear(map.locator("svg").first());
      await native
        .getByRole("region", { name: texts[locale].title })
        .getByRole("link", { name: "BBCA", exact: true })
        .first()
        .click();
      await expect(native).toHaveURL(/\/stocks\/BBCA/);
      await native
        .getByRole("link", { name: texts[locale].back, exact: true })
        .click();
      await expect(native).toHaveURL(/axis=risk.*mapRange=1y#market-map-title/);
      await expect(
        native.getByRole("heading", { name: texts[locale].title }),
      ).toBeInViewport();
      await holdClientScripts(student, { address }, async (loadClient) => {
        await student
          .getByRole("searchbox", { name: texts[locale].search })
          .fill("BBCA");
        await loadClient();
        await expect(
          student.getByRole("searchbox", { name: texts[locale].search }),
        ).toHaveValue("BBCA");
        await expect(
          student.getByRole("slider", { name: texts[locale].title }),
        ).toBeVisible();
        await expect(
          student.getByRole("heading", { name: texts[locale].omitted }),
        ).toHaveCount(0);
      });
      await student.goto(address);
      const currentMap = student.getByRole("region", {
        name: texts[locale].title,
      });
      await expect(currentMap.getByRole("slider")).toBeVisible();
      await expectMapLabelsClear(currentMap.locator("svg").first());
      await expectAccessibleScreen(student);
      await captureScreens(student, testInfo, {
        name: `market-map-${locale}`,
        fullPage: true,
        fromTop: true,
        check: () => expectMapLabelsClear(currentMap.locator("svg").first()),
      });
      await currentMap.getByText(texts[locale].points, { exact: true }).click();
      await expect(
        currentMap.getByRole("row", { name: /^BBCA / }),
      ).toBeVisible();
      await expect(
        currentMap.getByRole("row", { name: /^IHSG / }).locator("time"),
      ).toHaveText(texts[locale].indexClock);
      const slider = currentMap.getByRole("slider");
      await slider.focus();
      await slider.press("Home");
      const last = Number(await slider.getAttribute("aria-valuemax"));
      for (let stop = 0; stop <= last; stop += 1) {
        if ((await slider.getAttribute("aria-valuetext"))?.startsWith("IHSG:"))
          break;
        await slider.press("ArrowRight");
      }
      await expect(slider).toHaveAttribute("aria-valuetext", /^IHSG:/);
      await expect(slider.locator("time")).toHaveText(texts[locale].indexClock);
      await expectAccessibleScreen(student);
    } finally {
      await native.context().close();
      await student.context().close();
      await server.stop();
    }
  });

for (const locale of locales)
  test(`keeps refused map choices styled like the existing range field in ${languageNames[locale]}`, async ({
    page,
  }, testInfo) => {
    await chooseLanguage(page, locale);
    const marketClass = await createMarketClass(page);
    const response = await page.goto(
      `${marketClass.path}/market?view=invalid&axis=invalid&mapRange=invalid&range=invalid`,
    );
    expect(response?.status()).toBe(400);
    const reference = await controlStyle(page.locator('select[name="range"]'));
    for (const name of ["view", "axis", "mapRange"]) {
      expect(
        await controlStyle(page.locator(`select[name="${name}"]`)),
      ).toEqual(reference);
    }
    await expectAccessibleScreen(page);
    await captureScreens(page, testInfo, {
      name: `market-refused-fields-${locale}`,
      fullPage: true,
      fromTop: true,
    });
  });

async function controlStyle(control: Locator) {
  return control.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      height: style.minHeight,
      padding: style.padding,
      border: style.border,
      background: style.backgroundColor,
      color: style.color,
      radius: style.borderRadius,
    };
  });
}
