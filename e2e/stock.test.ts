import { screenshotFullHeight } from "./screenshot-full-height.ts";
import { stockRangeStatistic } from "./stock-range-statistic.ts";
import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import { tokenColor } from "./token-color.ts";
import { locales } from "../app/paraglide/runtime.js";
import type { Locale } from "../app/paraglide/runtime.js";
import { bbcaHolding } from "./bbca-holding.ts";
import { expectAccessibleScreen } from "./expect-accessible-screen.ts";
import { layoutProblems } from "./expect-layout.ts";
import { storeTestHolding } from "./store-test-holding.ts";
import { studentWithPortfolio } from "./student-with-portfolio.ts";
import { openAsNewStudent } from "./open-as-new-student.ts";
import { isPhone } from "./frame.ts";

const texts: Record<
  Locale,
  {
    title: string;
    back: string;
    held: string;
    position: string;
    statistics: string;
    statisticsWindow: string;
    chart: string;
    chartLast: string;
    range: string;
    ranges: readonly string[];
    points: string;
    date: string;
    calculations: string;
    buy: string;
    sell: string;
    noCloses: string;
    quote: string;
    trade: string;
    navigation: string;
    rangeHelp: string;
    dayHelp: string;
    dayRange: string;
    dayExample: string;
    dayTime: string;
    noDayRange: (code: string) => string;
    betaHelp: string;
  }
> = {
  id: {
    rangeHelp: "Apa itu Rentang 52 minggu?",
    dayHelp: "Apa itu Rentang harian?",
    dayRange: "4.900 sampai 5.025",
    dayTime: "30 Okt 2026, 16.14 WIB",
    dayExample:
      "Rentang BBCA pada 30 Okt 2026, 16.14 WIB adalah 4.900 sampai 5.025 rupiah per lembar.",
    noDayRange: (code) =>
      `Portolab belum memiliki harga terendah dan tertinggi harian ${code}. Periksa kembali setelah pembaruan harga membawa keduanya.`,
    betaHelp: "Apa itu Beta?",
    quote: "30 Okt 2026, 16.14 WIB · penutupan sebelumnya Rp 4.940",
    trade: "Order saham",
    navigation: "Navigasi utama",
    title: "Saham BBCA",
    back: "Kembali ke Pasar",
    held: "Keuangan · LQ45 · ada di portofolio Anda",
    position: "Posisi Anda",
    statistics: "Statistik",
    statisticsWindow: "β, σ, E(R): 60 imbal hasil bulanan sampai Sep 2026",
    chart: "Harga penutupan BBCA",
    chartLast: "30 Okt 2026: BBCA Rp\u00a04.980",
    range: "Rentang grafik harga",
    ranges: ["1 bln", "3 bln", "1 thn", "5 thn"],
    points: "Tabel harga penutupan",
    date: "Tanggal penutupan",
    calculations: "Semua perhitungan dan imbal hasil bulanan",
    buy: "Beli",
    sell: "Jual",
    noCloses:
      "Belum ada harga penutupan dalam rentang ini. Periksa kembali setelah pembaruan riwayat harga menyimpan penutupan dalam rentang ini.",
  },
  en: {
    rangeHelp: "What is 52-week range?",
    dayHelp: "What is Day range?",
    dayRange: "4,900 to 5,025",
    dayTime: "Oct 30, 2026, 4:14 PM WIB",
    dayExample:
      "The range of BBCA at Oct 30, 2026, 4:14 PM WIB is 4,900 to 5,025 rupiah per share.",
    noDayRange: (code) =>
      `Portolab has no recorded daily low and high for ${code} yet. Check again when a price update supplies both.`,
    betaHelp: "What is Beta?",
    quote: "Oct 30, 2026, 4:14 PM WIB · previous close IDR 4,940",
    trade: "Stock order",
    navigation: "Main navigation",
    title: "BBCA stock",
    back: "Back to Market",
    held: "Financials · LQ45 · held in your portfolio",
    position: "Your position",
    statistics: "Statistics",
    statisticsWindow: "β, σ, E(R): 60 monthly returns through Sep 2026",
    chart: "BBCA closing prices",
    chartLast: "Oct 30, 2026: BBCA IDR\u00a04,980",
    range: "Price chart range",
    ranges: ["1 mo", "3 mo", "1 yr", "5 yr"],
    points: "Table of closing prices",
    date: "Close date",
    calculations: "All calculations and monthly returns",
    buy: "Buy",
    sell: "Sell",
    noCloses:
      "There are no closing prices in this range yet. Check again when a price history update stores closes in this range.",
  },
};

async function expectChangeInk(page: Page): Promise<void> {
  const chartTokens = {
    rise: "--color-gain",
    fall: "--color-loss",
    none: "--color-muted",
  } as const;
  for (const [direction, token] of Object.entries(chartTokens)) {
    for (const line of await page
      .locator(`[data-line="${direction}"] path[vector-effect]`)
      .all())
      await expect(line).toHaveCSS("stroke", await tokenColor(page, token));
  }
  const tokens = {
    rise: {
      ink: "--color-gain",
      pillInk: "--color-gain",
      tint: "--color-gain-soft",
    },
    fall: {
      ink: "--color-loss",
      pillInk: "--color-loss-on-soft",
      tint: "--color-loss-soft",
    },
  } as const;
  for (const [direction, token] of Object.entries(tokens)) {
    for (const value of await page
      .locator(`[data-change="${direction}"]`)
      .all()) {
      const isQuote = await value.evaluate(
        (element) => element.closest("main header") !== null,
      );
      await expect(value).toHaveCSS(
        "color",
        await tokenColor(page, isQuote ? token.pillInk : token.ink),
      );
      if (isQuote) {
        await expect(value.locator("..")).toHaveCSS(
          "background-color",
          await tokenColor(page, token.tint),
        );
      }
    }
  }
}

/** Beli and Jual stand at the end of the row of the name of the stock on a wide screen. On a phone they are a bar fixed right above the tab bar, where a thumb reaches them while the page scrolls. */
async function expectTradeActions(
  page: Page,
  { trade, navigation }: { trade: string; navigation: string },
): Promise<void> {
  const actions = page.getByRole("navigation", { name: trade, exact: true });
  const actionsBox = await actions.boundingBox();
  const nameBox = await page.getByRole("heading", { level: 1 }).boundingBox();
  if (actionsBox === null || nameBox === null)
    throw new Error("The stock shows its name and its trade actions.");
  if (isPhone()) {
    await expect(actions).toHaveCSS("position", "fixed");
    const tabBar = await page
      .getByRole("navigation", { name: navigation, exact: true })
      .filter({ visible: true })
      .boundingBox();
    if (tabBar === null) throw new Error("A phone shows the tab bar.");
    // The bar rests on the line at the top of the tab bar, which the two may share.
    expect(
      Math.abs(actionsBox.y + actionsBox.height - tabBar.y),
    ).toBeLessThanOrEqual(1);
  } else {
    expect(actionsBox.x).toBeGreaterThan(nameBox.x + nameBox.width);
    expect(actionsBox.y).toBeLessThan(nameBox.y + nameBox.height);
    expect(actionsBox.y + actionsBox.height).toBeGreaterThan(nameBox.y);
  }
}

async function openHeldStock(
  page: Page,
  browser: Browser,
  locale: Locale,
): Promise<{ student: Page; classPath: string; path: string }> {
  const { student, classPath } = await studentWithPortfolio(page, browser, {
    locale,
    givePortfolio: (classId) => {
      storeTestHolding(classId, bbcaHolding);
    },
  });
  const path = `${classPath}/stocks/BBCA`;
  await student.goto(path);
  return { student, classPath, path };
}

async function rangeLabelGap(page: Page, help: string): Promise<number> {
  const statistic = stockRangeStatistic(page, help);
  const track = await statistic.getByRole("img").boundingBox();
  const labels = await statistic.locator("dd > svg + span").boundingBox();
  if (track === null || labels === null)
    throw new Error("The price range needs a visible track and labels.");
  return labels.y - track.y - track.height;
}

async function expectWideRangeLabels(
  page: Page,
  name: string,
  { locale, screenshotPath }: { locale: Locale; screenshotPath: string },
): Promise<void> {
  const labels = page
    .getByRole("img", { name, exact: true })
    .locator("..")
    .locator("[data-number]");
  await expect(labels).toHaveCount(2);
  const previous = await labels.allTextContents();
  // This probes the parser's widest labels without inventing a price recording for a real stock.
  const widest = new Intl.NumberFormat(locale).format(Number.MAX_SAFE_INTEGER);
  try {
    for (const label of await labels.all()) {
      await label.evaluate((element, text) => {
        element.textContent = text;
      }, widest);
      expect(
        await label.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getClientRects().length;
        }),
      ).toBe(1);
    }
    expect(await layoutProblems(page)).toEqual([]);
    await screenshotFullHeight(page, { path: screenshotPath });
  } finally {
    for (const [index, label] of (await labels.all()).entries()) {
      await label.evaluate((element, text) => {
        element.textContent = text;
      }, previous[index] ?? "");
    }
  }
}

for (const locale of locales) {
  const text = texts[locale];
  test(`opens a held stock and explores its closes in ${locale}`, async ({
    page,
    browser,
  }) => {
    const { student, path } = await openHeldStock(page, browser, locale);
    await expect(student).toHaveTitle(`${text.title} | Portolab`);
    await expect(student.getByText(text.held, { exact: true })).toBeVisible();
    await expect(
      student.getByRole("heading", { name: text.position }),
    ).toBeVisible();
    await expect(
      student.getByRole("heading", { name: text.statistics }),
    ).toBeVisible();
    await expect(
      student.getByText(text.statisticsWindow, { exact: true }),
    ).toBeVisible();
    await expect(student.getByText(text.quote, { exact: true })).toBeVisible();
    await expect(
      student.getByRole("img", { name: text.dayRange, exact: true }),
    ).toBeVisible();
    const help = student.getByRole("button", {
      name: text.dayHelp,
      exact: true,
    });
    await help.click();
    await expect(
      student.getByRole("dialog").getByText(text.dayExample, { exact: true }),
    ).toBeVisible();
    const quoteTime = student
      .getByRole("dialog")
      .getByText(text.dayTime, { exact: true });
    await expect(quoteTime).toHaveAttribute("data-number", "");
    expect(
      await quoteTime.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getClientRects().length;
      }),
    ).toBe(1);
    await student.keyboard.press("Escape");
    await expect(help).toBeFocused();
    const range = student.getByRole("navigation", { name: text.range });
    await expect(range.getByRole("link")).toHaveText(text.ranges);
    const values = ["1m", "3m", "1y", "5y"];
    for (const [index, label] of text.ranges.entries()) {
      await range.getByRole("link", { name: label, exact: true }).click();
      await expect(student).toHaveURL(`${path}?range=${values[index] ?? ""}`);
      await expect(
        range.getByRole("link", { name: label, exact: true }),
      ).toHaveAttribute("aria-current", "true");
    }
    await range.getByRole("link").nth(2).click();
    const slider = student.getByRole("slider", { name: text.chart });
    await slider.focus();
    await slider.press("Home");
    const first = await slider.getAttribute("aria-valuetext");
    await slider.press("End");
    await expect(slider).not.toHaveAttribute("aria-valuetext", first ?? "");
    await expect(slider).toHaveAttribute("aria-valuetext", text.chartLast);
    await slider.press("Escape");
    await student.getByRole("heading", { level: 1 }).click();
    await expectAccessibleScreen(student);
    await student.context().close();
  });

  test(`keeps the held stock layout and change ink at reference widths in ${locale}`, async ({
    page,
    browser,
  }, testInfo) => {
    const { student } = await openHeldStock(page, browser, locale);
    const errors: string[] = [];
    student.on("pageerror", (error) => errors.push(error.message));
    const widths = testInfo.project.name === "phone" ? [360] : [1440, 1920];
    for (const width of widths) {
      await student.setViewportSize({ width, height: 900 });
      for (const colorScheme of ["light", "dark"] as const) {
        await student.emulateMedia({ colorScheme });
        await expectChangeInk(student);
        expect(await layoutProblems(student)).toEqual([]);
        await expectTradeActions(student, text);
        const [rangeGroup, beta, day] = await Promise.all(
          [text.rangeHelp, text.betaHelp, text.dayHelp].map((label) =>
            student
              .getByRole("region", { name: text.statistics, exact: true })
              .getByRole("button", { name: label, exact: true })
              .evaluate((element) => {
                const box = element.closest("dl")?.getBoundingClientRect();
                return box === undefined
                  ? undefined
                  : { width: box.width, top: box.top };
              }),
          ),
        );
        if (rangeGroup === undefined || beta === undefined || day === undefined)
          throw new Error("The stock statistics are visible.");
        expect(day.top).toBeCloseTo(rangeGroup.top, 0);
        const tracks = await Promise.all(
          [text.dayHelp, text.rangeHelp].map((name) =>
            stockRangeStatistic(student, name).getByRole("img").boundingBox(),
          ),
        );
        const [dayTrack, yearTrack] = tracks;
        if (
          dayTrack === null ||
          dayTrack === undefined ||
          yearTrack === null ||
          yearTrack === undefined
        )
          throw new Error("The stock statistics need both range tracks.");
        expect(dayTrack.y).toBeCloseTo(yearTrack.y, 0);
        expect(rangeGroup.width).toBeGreaterThan(beta.width * 1.5);
        if (testInfo.project.name === "phone") {
          expect(beta.top).toBeGreaterThan(rangeGroup.top);
        } else {
          expect(beta.top).toBeCloseTo(rangeGroup.top, 0);
        }
        await screenshotFullHeight(student, {
          path: testInfo.outputPath(
            `stock-${locale}-${String(width)}-${colorScheme}.png`,
          ),
        });
        await expectWideRangeLabels(student, text.dayRange, {
          locale,
          screenshotPath: testInfo.outputPath(
            `stock-widest-${locale}-${String(width)}-${colorScheme}.png`,
          ),
        });
      }
    }
    expect(errors).toEqual([]);
    await student.context().close();
  });

  test(`opens the held stock closing data and calculations in ${locale}`, async ({
    page,
    browser,
  }) => {
    const { student } = await openHeldStock(page, browser, locale);
    await student.getByText(text.points, { exact: true }).click();
    await expect(
      student.getByRole("columnheader", { name: text.date }),
    ).toBeVisible();
    await student.getByText(text.calculations, { exact: true }).click();
    await expectAccessibleScreen(student);
    expect(await layoutProblems(student)).toEqual([]);
    await student.context().close();
  });

  test(`starts each side of an order from a held stock and returns to the market in ${locale}`, async ({
    page,
    browser,
  }, testInfo) => {
    const { student, classPath, path } = await openHeldStock(
      page,
      browser,
      locale,
    );
    await student.goto(`${path}?range=1y`);
    await student.getByText(text.points, { exact: true }).click();
    await expect(
      student.getByRole("columnheader", { name: text.date }),
    ).toBeVisible();
    for (const [side, label] of [
      ["buy", text.buy],
      ["sell", text.sell],
    ] as const) {
      const startTrade = student.getByRole("link", {
        name: label,
        exact: true,
      });
      await startTrade.scrollIntoViewIfNeeded();
      const resting = await tokenColor(student, `--color-${side}`);
      await expect(startTrade).toHaveCSS("background-color", resting);
      let hovered: string | undefined;
      if (testInfo.project.name === "desktop") {
        await startTrade.hover();
        hovered = await startTrade.evaluate(
          (link) => getComputedStyle(link).backgroundColor,
        );
        expect(hovered).not.toBe(resting);
      }
      const scroll = await student.evaluate(() => window.scrollY);
      await startTrade.click();
      await expect(student).toHaveURL(
        `${classPath}/stocks/BBCA/${side}?range=1y`,
      );
      await expect(
        student.locator(`dialog a[data-side="${side}"]`),
      ).toHaveAttribute("aria-current", "true");
      const confirm = student.locator('dialog button[type="submit"]');
      await expect(confirm).toBeEnabled();
      await student.mouse.move(0, 0);
      await expect(confirm).toHaveCSS("background-color", resting);
      if (hovered !== undefined) {
        await confirm.hover();
        await expect(confirm).toHaveCSS("background-color", hovered);
      }
      if (testInfo.project.name === "phone") {
        await student.keyboard.press("Escape");
        await expect(student).toHaveURL(`${path}?range=1y`);
        await expect(startTrade).toBeFocused();
        await expect
          .poll(() => student.evaluate(() => window.scrollY))
          .toBeCloseTo(scroll, 0);
        await expect(
          student.getByRole("columnheader", { name: text.date }),
        ).toBeVisible();
      } else {
        await student.goto(`${path}?range=1y`);
      }
    }
    await student.getByRole("link", { name: text.back }).click();
    await expect(student).toHaveURL(`${classPath}/market`);
    await student.context().close();
  });

  test(`shows a stock not held, a shorter history, too few returns, and missing closes in ${locale}`, async ({
    page,
    browser,
  }) => {
    const { student, classPath } = await studentWithPortfolio(page, browser, {
      locale,
    });
    await student.goto(`${classPath}/stocks/BBCA`);
    const availableGap = await rangeLabelGap(student, text.rangeHelp);
    for (const code of ["AMMN", "AADI", "ADMR", "UNVR", "WIFI"]) {
      await student.goto(`${classPath}/stocks/${code}`);
      await expect(
        student.getByRole("heading", { name: text.position }),
      ).toHaveCount(0);
      await expect(
        student.getByRole("heading", { name: text.statistics }),
      ).toBeVisible();
      await expect(
        student
          .getByText(text.noDayRange(code), { exact: true })
          .filter({ visible: true }),
      ).toHaveCount(1);
      if (code === "AMMN") {
        expect(await rangeLabelGap(student, text.rangeHelp)).toBeCloseTo(
          availableGap,
          0,
        );
      }
      if (code === "ADMR")
        await expect(
          student.getByText(text.noCloses, { exact: true }).first(),
        ).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await student.emulateMedia({ colorScheme });
        await expectChangeInk(student);
      }
      await expectAccessibleScreen(student);
    }
    await student.context().close();
  });

  test.describe(`before JavaScript loads in ${locale}`, () => {
    test.use({ javaScriptEnabled: false });
    test("draws the price chart, changes its range, opens help, and reaches the order form", async ({
      page,
      browser,
    }) => {
      const { lecturer } = await openAsNewStudent(page, browser, {
        locale,
        path: "/stocks/BBCA",
      });
      await expect(page.getByText(text.quote, { exact: true })).toBeVisible();
      await expect(page.getByRole("slider")).toHaveCount(0);
      const chart = page.getByRole("region", { name: text.chart });
      const drawing = chart.locator("svg").first();
      await expect(drawing).toBeVisible();
      await chart
        .getByRole("navigation", { name: text.range })
        .getByRole("link")
        .first()
        .click();
      // The fragment of the range brings the reader back to the chart before JavaScript loads.
      await expect(page).toHaveURL(/range=1m#price-chart-title$/);
      await expect(drawing).toBeVisible();
      await page
        .getByRole("button", { name: text.dayHelp, exact: true })
        .click();
      await expect(
        page.getByRole("dialog").getByText(text.dayExample, { exact: true }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByText(text.points, { exact: true }).click();
      await expect(
        page.getByRole("columnheader", { name: text.date }),
      ).toBeVisible();
      await page.getByRole("link", { name: text.sell, exact: true }).click();
      await expect(page.locator('dialog a[data-side="sell"]')).toHaveAttribute(
        "aria-current",
        "true",
      );
      await lecturer.context().close();
    });
  });
}
