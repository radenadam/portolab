import { expect, test } from "@playwright/test";
import { languageNames } from "../app/language-names.ts";
import { locales } from "../app/paraglide/runtime.js";
import type { Locale } from "../app/paraglide/runtime.js";
import { expectLayout } from "./expect-layout.ts";
import { holdClientScripts } from "./hold-client-scripts.ts";
import { studentOfNewClass } from "./student-of-new-class.ts";
import { widestClassNames } from "./widest-class-names.ts";

const texts: Record<
  Locale,
  { unavailable: string; twoLots: string; market: string; submit: string }
> = {
  id: {
    unavailable:
      "Order ini menjual 1 lot BBCA, sedangkan Anda tidak memegang saham BBCA, dan Anda hanya dapat menjual saham yang Anda pegang. Periksa kembali sahamnya, dan apakah Anda bermaksud membelinya.",
    twoLots:
      "Order ini menjual 2 lot BBCA, sedangkan Anda tidak memegang saham BBCA, dan Anda hanya dapat menjual saham yang Anda pegang. Periksa kembali sahamnya, dan apakah Anda bermaksud membelinya.",
    market: "Pasar",
    submit: "Pasang order",
  },
  en: {
    unavailable:
      "This order sells 1 lot of BBCA, but you hold no shares of BBCA, and you can sell only shares that you hold. Check the stock, and whether you meant to buy it.",
    twoLots:
      "This order sells 2 lots of BBCA, but you hold no shares of BBCA, and you can sell only shares that you hold. Check the stock, and whether you meant to buy it.",
    market: "Market",
    submit: "Place the order",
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
    const button = ticket.getByRole("button", {
      name: text.submit,
      exact: true,
    });
    await holdClientScripts(student, { address: sell }, async (loadClient) => {
      await expect(ticket.getByRole("alert")).toHaveText(text.unavailable);
      await expect(button).toBeDisabled();
      const limit = ticket.getByRole("link", { name: "Limit", exact: true });
      const address = await limit.getAttribute("href");
      if (address === null) throw new Error("The Limit view needs an address.");
      const response = await student.request.get(address);
      expect(response.status()).toBe(200);
      await loadClient();
      await expect(
        ticket.locator('form[data-ticket-ready="true"]'),
      ).toBeVisible();
      const dataRequests: string[] = [];
      student.on("request", (request) => {
        if (new URL(request.url()).pathname.endsWith(".data"))
          dataRequests.push(request.url());
      });
      await limit.click();
      await expect(limit).toHaveAttribute("aria-current", "true");
      await expect(button).toBeDisabled();
      await ticket.locator("#ticket-lots").fill("2");
      await expect(ticket.getByRole("alert")).toHaveText(text.twoLots);
      await expect(ticket.locator('input[name="seenTotal"]')).toHaveValue("");
      await ticket
        .getByRole("link", { name: text.market, exact: true })
        .click();
      expect(dataRequests).toEqual([]);
      await expectLayout(student);
    });
  });
}
