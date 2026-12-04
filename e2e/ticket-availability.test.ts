import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { expectNoDataRequests } from "./expect-no-data-requests.ts";
import { languageNames } from "../app/language-names.ts";
import { locales } from "../app/paraglide/runtime.js";
import type { Locale } from "../app/paraglide/runtime.js";
import { expectLayout } from "./expect-layout.ts";
import { holdClientScripts } from "./hold-client-scripts.ts";
import { studentOfNewClass } from "./student-of-new-class.ts";
import { widestClassNames } from "./widest-class-names.ts";

const texts: Record<
  Locale,
  {
    unavailable: string;
    twoLots: string;
    buy: string;
    reference: string;
    market: string;
    submit: string;
    breakdown: string;
  }
> = {
  id: {
    unavailable:
      "Order ini menjual 1 lot BBCA, sedangkan Anda tidak memegang saham BBCA, dan Anda hanya dapat menjual saham yang Anda pegang. Periksa kembali sahamnya, dan apakah Anda bermaksud membelinya.",
    twoLots:
      "Order ini menjual 2 lot BBCA, sedangkan Anda tidak memegang saham BBCA, dan Anda hanya dapat menjual saham yang Anda pegang. Periksa kembali sahamnya, dan apakah Anda bermaksud membelinya.",
    buy: "MAPI tidak termasuk LQ45 pada 19 November 2026, dan di Portolab Anda hanya dapat membeli saham LQ45 pada hari bursa tersebut. Pilih saham yang termasuk LQ45 pada hari itu.",
    reference:
      "BEI menetapkan rentang harga order limit dari harga penutupan terakhir BBCA sebelum hari bursa order ini, tetapi Portolab belum memiliki harga penutupan final BBCA untuk 18 November 2026. Order limit dapat dipasang setelah pembaruan riwayat harga menyimpan harga penutupan itu, jika BBCA diperdagangkan pada 18 November 2026, atau setelah Portolab memiliki harga BBCA dari hari bursa order ini. Order harga pasar tidak membutuhkan limit.",
    market: "Pasar",
    submit: "Pasang order",
    breakdown: "Apa itu Rincian biaya?",
  },
  en: {
    unavailable:
      "This order sells 1 lot of BBCA, but you hold no shares of BBCA, and you can sell only shares that you hold. Check the stock, and whether you meant to buy it.",
    twoLots:
      "This order sells 2 lots of BBCA, but you hold no shares of BBCA, and you can sell only shares that you hold. Check the stock, and whether you meant to buy it.",
    buy: "MAPI is not in the LQ45 on November 19, 2026, and Portolab lets you buy only the stocks of the LQ45 of the trading day. Choose a stock that is in the LQ45 on that day.",
    reference:
      "IDX sets the range of prices of a limit order from the latest close of BBCA before the trading day of the order, but Portolab has no final close of BBCA for November 18, 2026 yet. A limit order becomes possible once an update of the price history stores that close, if BBCA traded on November 18, 2026, or once Portolab has a price of BBCA from the trading day of the order. A market order needs no limit.",
    market: "Market",
    submit: "Place the order",
    breakdown: "What is Cost breakdown?",
  },
};

for (const locale of locales) {
  test(`blocks a sale without holdings and keeps both price kinds usable as views in ${languageNames[locale]}`, async ({
    page,
    browser,
  }) => {
    const { student, classPath } = await studentOfNewClass(page, browser, {
      locale,
      ...widestClassNames,
    });
    const sell = `${classPath}/stocks/BBCA/sell`;
    const text = texts[locale];
    const ticket = student.locator("dialog[open]");
    await holdClientScripts(student, { address: sell }, async (loadClient) => {
      expect((await student.request.get(sell)).status()).toBe(400);
      await expectBlockedTicket(ticket, text, text.unavailable);
      const limit = ticket.getByRole("link", { name: "Limit", exact: true });
      const address = await limit.getAttribute("href");
      if (address === null) throw new Error("The Limit view needs an address.");
      const response = await student.request.get(address);
      expect(response.status()).toBe(400);
      await loadClient();
      await expect(
        ticket.locator('form[data-ticket-ready="true"]'),
      ).toBeVisible();
      await expectNoDataRequests(student, async () => {
        await limit.click();
        await expect(limit).toHaveAttribute("aria-current", "true");
        await ticket.locator("#ticket-lots").fill("2");
        await expectBlockedTicket(ticket, text, text.twoLots);
        await ticket
          .getByRole("link", { name: text.market, exact: true })
          .click();
      });
      await expectLayout(student);
    });
    await student.context().close();
  });

  test(`blocks an ineligible purchase and a limit without a reference price in ${languageNames[locale]}`, async ({
    page,
    browser,
  }) => {
    const { student, classPath } = await studentOfNewClass(page, browser, {
      locale,
      ...widestClassNames,
    });
    const ticket = student.locator("dialog[open]");
    const text = texts[locale];
    try {
      const stock = `${classPath}/stocks`;
      expect((await student.goto(`${stock}/MAPI/buy`))?.status()).toBe(400);
      await expectBlockedTicket(ticket, text, text.buy);
      expect(
        (await student.goto(`${stock}/BBCA/buy?priceKind=limit`))?.status(),
      ).toBe(503);
      await expectBlockedTicket(ticket, text, text.reference);
      await expect(ticket.locator('[data-ticket-ready="true"]')).toBeVisible();
      await ticket
        .getByRole("link", { name: text.market, exact: true })
        .click();
      await expect(ticket.getByRole("alert")).toHaveCount(0);
      await expect(
        ticket.getByRole("button", { name: text.breakdown, exact: true }),
      ).toBeVisible();
      await expect(ticket.locator("#ticket-impact")).toBeVisible();
      await expect(ticket.locator('input[name="seenTotal"]')).toHaveValue(
        /^\d+$/u,
      );
    } finally {
      await student.context().close();
    }
  });
}

async function expectBlockedTicket(
  ticket: Locator,
  text: (typeof texts)[Locale],
  refusal: string,
): Promise<void> {
  await expect(ticket.getByRole("alert")).toHaveText(refusal);
  await expect(
    ticket.getByRole("button", { name: text.submit, exact: true }),
  ).toBeDisabled();
  await expect(ticket.locator('input[name="seenTotal"]')).toHaveValue("");
  await expect(
    ticket.getByRole("button", { name: text.breakdown, exact: true }),
  ).toHaveCount(0);
  await expect(ticket.locator("#ticket-impact")).toHaveCount(0);
}
