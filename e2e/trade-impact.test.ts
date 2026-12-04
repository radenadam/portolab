import { impactAfterValue, impactRows } from "./trade-impact-rows.ts";
import { languageNames } from "../app/language-names.ts";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { locales } from "../app/paraglide/runtime.js";
import type { Locale } from "../app/paraglide/runtime.js";
import { layoutProblems } from "./expect-layout.ts";
import { tradeImpactStudent } from "./trade-impact-student.ts";

const texts: Record<
  Locale,
  {
    title: string;
    buy: string;
    help: string;
    lesson: string;
    lessonTitle: string;
    lots: string;
    reason: string;
    ticketAxis: string;
    risk: string;
    beta: string;
    rows: readonly (readonly [string, string])[];
    comparison: string;
    eleven: string;
    zero: string;
    zeroWeight: string;
    months: string;
    tooFew: string;
  }
> = {
  id: {
    title: "Dampak ke portofolio",
    buy: "Beli",
    help: "Apa itu Dampak ke portofolio?",
    lesson: "Pelajari lebih lanjut di sesi 2",
    lessonTitle: "Teori portofolio",
    lots: "Jumlah lot",
    reason: "Alasan (opsional)",
    ticketAxis: "Sumbu risiko dampak order di tiket",
    risk: "Simpangan baku",
    beta: "Beta",
    rows: [
      ["0,62", "0,68"],
      ["-0,22%", "-0,23%"],
      ["4,07%", "4,50%"],
      ["50,0%", "59,1%"],
      ["50,0%", "59,1%"],
    ],
    comparison: "Beta 0,62 menjadi 0,68.",
    eleven: "0,69",
    zero: "0,00",
    zeroWeight: "0,0%",
    months:
      "Portofolio Anda memakai 60 bulan. Perbandingan ini memakai 38 imbal hasil bulanan yang sama sebelum dan sesudah order, dari Agustus 2023 sampai September 2026, karena mencakup saham order ini.",
    tooFew: "Saham Anda dan IHSG baru sama-sama memiliki 0 imbal hasil bulanan",
  },
  en: {
    title: "Portfolio impact",
    buy: "Buy",
    help: "What is Portfolio impact?",
    lesson: "Learn more in session 2",
    lessonTitle: "Portfolio theory",
    lots: "Lots",
    reason: "Reason (optional)",
    ticketAxis: "Ticket trade impact risk axis",
    risk: "Standard deviation",
    beta: "Beta",
    rows: [
      ["0.62", "0.68"],
      ["-0.22%", "-0.23%"],
      ["4.07%", "4.50%"],
      ["50.0%", "59.1%"],
      ["50.0%", "59.1%"],
    ],
    comparison: "Beta 0.62 becomes 0.68.",
    eleven: "0.69",
    zero: "0.00",
    zeroWeight: "0.0%",
    months:
      "Your portfolio uses 60 months. This comparison uses the same 38 monthly returns before and after the order, from August 2023 to September 2026, because it includes the stock of this order.",
    tooFew: "Your stocks and the IHSG share 0 monthly returns",
  },
};

// Python Decimal independently computed the portfolio's values from the recorded month-end closes, as preview-trade.test.ts describes.
async function expectRows(
  section: Locator,
  rows: readonly (readonly [string, string])[],
) {
  const drawn = impactRows(section);
  await expect(drawn).toHaveCount(rows.length);
  for (const [index, [before, after]] of rows.entries()) {
    await expect(drawn.nth(index).locator(":scope > span").nth(1)).toHaveText(
      before,
    );
    await expect(impactAfterValue(section, index)).toContainText(after);
  }
}

function impactAxes({ risk, beta }: { risk: string; beta: string }) {
  return [
    [risk, "risk"],
    [beta, "beta"],
  ] as const;
}

async function changeImpactAxis(
  page: Page,
  axis: Locator,
  [label, value]: readonly [string, "risk" | "beta"],
) {
  const link = axis.getByRole("link", { name: label, exact: true });
  await link.click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("impactAxis") === value,
  );
  await expect(link).toHaveAttribute("aria-current", "true");
}

for (const locale of locales) {
  const text = texts[locale];
  test(`previews the entered lots and keeps a typed ticket while its map and help change in ${languageNames[locale]}`, async ({
    page,
    browser,
  }) => {
    const { student, classPath } = await tradeImpactStudent(page, browser, {
      locale,
      kind: "diversified",
    });
    const path = `${classPath}/stocks/BBCA`;
    await student.goto(path);
    await student.getByRole("link", { name: text.buy, exact: true }).click();
    const ticket = student.locator("dialog[open]");
    await expect(
      ticket.locator('form[data-ticket-ready="true"]'),
    ).toBeVisible();
    const lots = ticket.getByRole("textbox", { name: text.lots, exact: true });
    await expect(lots).toHaveValue("1");
    await lots.fill("10");
    await expect(
      ticket.getByRole("heading", { name: text.title, exact: true }),
    ).toBeVisible();
    await expectRows(ticket, text.rows);
    await expect(
      ticket.getByText(text.comparison, { exact: true }),
    ).toHaveCount(1);
    await lots.fill("11");
    await ticket
      .getByLabel(text.reason, { exact: true })
      .fill("Tesis tetap tersimpan.");
    await expect(impactAfterValue(ticket, 0)).toContainText(text.eleven);
    const axis = ticket.getByRole("navigation", { name: text.ticketAxis });
    for (const choice of impactAxes(text)) {
      await changeImpactAxis(student, axis, choice);
      await expect(lots).toHaveValue("11");
      await expect(ticket.getByLabel(text.reason, { exact: true })).toHaveValue(
        "Tesis tetap tersimpan.",
      );
    }
    await ticket.getByRole("button", { name: text.help, exact: true }).click();
    const help = student.locator("[popover]:popover-open");
    await expect(help).toBeVisible();
    await student.keyboard.press("Escape");
    await expect(lots).toHaveValue("11");
    await lots.fill("10");
    await expect(impactAfterValue(ticket, 0)).toContainText(
      text.rows[0]?.[1] ?? "",
    );
    const pointValues = ticket.locator("summary:visible").first();
    await pointValues.click();
    await expect(ticket.locator("table:visible")).toHaveCount(1);
    expect(await layoutProblems(student)).toEqual([]);
    await pointValues.click();
    await student.context().close();
  });

  test(`keeps a typed impact ticket while its lesson opens in place in ${languageNames[locale]}`, async ({
    page,
    browser,
  }) => {
    const { student, classPath } = await tradeImpactStudent(page, browser, {
      locale,
      kind: "diversified",
    });
    const path = `${classPath}/stocks/BBCA/buy?lots=10`;
    await student.goto(path);
    await expect(
      student.locator('dialog form[data-ticket-ready="true"]'),
    ).toBeVisible();
    const ticket = student.locator("dialog[open]");
    const lots = ticket.getByRole("textbox", { name: text.lots, exact: true });
    const reason = ticket.getByLabel(text.reason, { exact: true });
    await lots.fill("11");
    await reason.fill("Tesis tetap tersimpan.");
    await ticket.getByRole("button", { name: text.help, exact: true }).click();
    const more = student
      .locator("[popover]:popover-open")
      .getByRole("link", { name: text.lesson, exact: true });
    await more.click();
    const lesson = student.getByRole("dialog", {
      name: text.lessonTitle,
      exact: true,
    });
    await expect(lesson).toBeVisible();
    await expect(student).toHaveURL(path);
    await student.keyboard.press("Escape");
    await expect(lesson).toHaveCount(0);
    await expect(more).toBeFocused();
    await expect(lots).toHaveValue("11");
    await expect(reason).toHaveValue("Tesis tetap tersimpan.");
    await expect(impactAfterValue(ticket, 0)).toContainText(text.eleven);
    await student.context().close();
  });

  test(`names the common months in ${languageNames[locale]}`, async ({
    page,
    browser,
  }) => {
    const { student, classPath } = await tradeImpactStudent(page, browser, {
      locale,
      kind: "diversified",
    });
    await student.goto(`${classPath}/stocks/AMMN/buy?lots=10`);
    await expect(
      student.locator("dialog").getByText(text.months, { exact: true }),
    ).toBeVisible();
    await student.context().close();
  });

  test(`shows cash alone after selling the last holding in ${languageNames[locale]}`, async ({
    page,
    browser,
  }) => {
    const { student, classPath } = await tradeImpactStudent(page, browser, {
      locale,
      kind: "lastHolding",
    });
    await student.goto(`${classPath}/stocks/BBCA/sell?lots=10`);
    const ticket = student.locator("dialog");
    const rows = impactRows(ticket);
    await expect(rows).toHaveCount(5);
    for (const [index, suffix] of ["", "%", "%", "%", "%"].entries())
      await expect(impactAfterValue(ticket, index)).toContainText(
        index < 3 ? `${text.zero}${suffix}` : text.zeroWeight,
      );
    await student.context().close();
  });

  test(`explains a portfolio without measures and a draft without cash in ${languageNames[locale]}`, async ({
    page,
    browser,
  }) => {
    const { student, classPath } = await tradeImpactStudent(page, browser, {
      locale,
      kind: "unmeasured",
    });
    await student.goto(`${classPath}/stocks/BBCA/buy?lots=10`);
    const impact = student.locator(
      'dialog section[aria-labelledby~="ticket-impact-title"]',
    );
    await expect(impact).toContainText(text.tooFew);
    await expect(impact.locator("svg")).toHaveCount(0);
    await student.goto(`${classPath}/stocks/BBCA/buy?lots=30`);
    await expect(impact).not.toContainText(text.tooFew);
    await expect(impact.locator("svg")).toHaveCount(0);
    await student.context().close();
  });

  test.describe(`without JavaScript in ${languageNames[locale]}`, () => {
    test.use({ javaScriptEnabled: false });
    test("changes the ticket axis and keeps the entered lots before JavaScript loads", async ({
      page,
      browser,
    }) => {
      const { student, classPath } = await tradeImpactStudent(page, browser, {
        locale,
        kind: "diversified",
      });
      await student.goto(classPath + "/stocks/BBCA?range=3m&lots=10");
      await student.getByRole("link", { name: text.buy, exact: true }).click();
      const ticket = student.locator("dialog[open]");
      const impact = ticket.locator("#ticket-impact");
      await expect(impact.locator("svg").first()).toBeVisible();
      const axis = impact.getByRole("navigation", { name: text.ticketAxis });
      for (const choice of impactAxes(text)) {
        await changeImpactAxis(student, axis, choice);
        await expect(student).toHaveURL(/#ticket-impact$/);
        await expect(impact).toBeInViewport();
        await expect(
          ticket.getByRole("textbox", { name: text.lots, exact: true }),
        ).toHaveValue("10");
        await expectRows(impact, text.rows);
      }
      await student.context().close();
    });
  });
}
