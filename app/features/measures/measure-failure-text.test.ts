import { expect, test } from "vitest";
import { languageNames } from "~/language-names";
import { locales } from "~/paraglide/runtime.js";
import type { Locale } from "~/paraglide/runtime.js";
import { fail, succeed } from "~/result";
import type { ClassId } from "~/features/classes/classes.schema";
import type { PortfolioReader } from "~/features/trading/text-for-reader";
import { switchLocaleForTest } from "~/switch-locale-for-test";
import { beta } from "~/units/beta";
import {
  measureFailureText,
  riskMeasureFailureText,
  shortMeasureFailureText,
} from "./measure-failure-text";
import type { StoredMeasureFailure } from "./measure-stored.server";

// AADI listed in December 2024, so it has 21 returns in the window that ends in September 2026, and forecast-enough-returns.test.ts explains why January 2027 brings enough. A stock that listed in August 2026 has 1 return in that window. The IHSG with closes from September 2025 has 12 returns, and read-measures.server.test.ts explains why October 2027 brings enough. With closes from 31 August 2026, it has the 1 return of September 2026, and the 23 months to August 2028 bring 24, which the first trading day of September 2028 completes.
const failures = {
  aadi: {
    kind: "tooFewReturns",
    code: "AADI",
    count: 21,
    minimum: 24,
    enoughAfterFirstTradingDayOf: succeed("2027-01-01"),
  },
  withoutHistory: {
    kind: "tooFewReturns",
    code: "ADMR",
    count: 0,
    minimum: 24,
    enoughAfterFirstTradingDayOf: fail({ code: "ADMR" }),
  },
  oneReturn: {
    kind: "tooFewReturns",
    code: "ITMG",
    count: 1,
    minimum: 24,
    enoughAfterFirstTradingDayOf: succeed("2028-08-01"),
  },
  marketWithoutHistory: {
    kind: "tooFewReturns",
    code: "IHSG",
    count: 0,
    minimum: 24,
    enoughAfterFirstTradingDayOf: fail({ code: "IHSG" }),
  },
  marketOfOneYear: {
    kind: "tooFewReturns",
    code: "IHSG",
    count: 12,
    minimum: 24,
    enoughAfterFirstTradingDayOf: succeed("2027-10-01"),
  },
  marketOfOneMonth: {
    kind: "tooFewReturns",
    code: "IHSG",
    count: 1,
    minimum: 24,
    enoughAfterFirstTradingDayOf: succeed("2028-09-01"),
  },
  noVariation: { kind: "noVariation", code: "BBCA" },
  marketWithoutVariation: { kind: "noVariation", code: "IHSG" },
  noRiskFreeRate: { kind: "noRiskFreeRate", date: "2020-12-31" },
} satisfies Record<string, StoredMeasureFailure>;

const owner: PortfolioReader = { kind: "owner", classId: 7 as ClassId };
const lecturer: PortfolioReader = {
  kind: "lecturer",
  studentName: "Siti Rahayu",
};

const texts: Record<
  Locale,
  {
    aadi: string;
    withoutHistory: string;
    oneReturnOfPortfolio: string;
    oneReturnForLecturer: string;
    marketWithoutHistoryOfPortfolio: string;
    marketWithoutHistoryForLecturer: string;
    lineOfOneYear: string;
    lineOfOneMonth: string;
    lineWithoutHistory: string;
    noVariation: string;
    marketWithoutVariation: string;
    noRiskFreeRate: string;
    noRiskFreeRateForLecturer: string;
    shortTooFewReturns: string;
    shortNoVariation: string;
    shortMarketWithoutVariation: string;
    shortNoRiskFreeRate: string;
  }
> = {
  id: {
    aadi: "AADI dan IHSG baru sama-sama memiliki 21 imbal hasil bulanan dalam 60 bulan lengkap terakhir, sedangkan Portolab menghitung ukuran suatu saham hanya dari paling sedikit 24 imbal hasil bulanan. Jika AADI dan IHSG tetap memiliki harga penutupan di akhir setiap bulan, Portolab menghitung ukuran AADI setelah pembaruan riwayat harga yang menyimpan harga penutupan hari bursa pertama Januari 2027.",
    withoutHistory:
      "ADMR dan IHSG baru sama-sama memiliki 0 imbal hasil bulanan dalam 60 bulan lengkap terakhir, sedangkan Portolab menghitung ukuran suatu saham hanya dari paling sedikit 24 imbal hasil bulanan. Portolab belum menyimpan riwayat harga ADMR selama satu bulan penuh, sehingga belum dapat memperkirakan kapan ukurannya tersedia. Portolab dapat memperkirakannya setelah pembaruan riwayat harga berikutnya menyimpan riwayat tersebut.",
    oneReturnOfPortfolio:
      "Saham Anda dan IHSG baru sama-sama memiliki 1 imbal hasil bulanan dalam 60 bulan lengkap terakhir, dan ITMG memiliki imbal hasil paling sedikit, sedangkan Portolab menghitung ukuran portofolio hanya dari paling sedikit 24 imbal hasil bulanan. Jika IHSG dan setiap saham Anda tetap memiliki harga penutupan di akhir setiap bulan, Portolab menghitung ukuran portofolio Anda setelah pembaruan riwayat harga yang menyimpan harga penutupan hari bursa pertama Agustus 2028.",
    oneReturnForLecturer:
      "Saham Siti Rahayu dan IHSG baru sama-sama memiliki 1 imbal hasil bulanan dalam 60 bulan lengkap terakhir, dan ITMG memiliki imbal hasil paling sedikit, sedangkan Portolab menghitung ukuran portofolio hanya dari paling sedikit 24 imbal hasil bulanan. Jika IHSG dan setiap saham Siti Rahayu tetap memiliki harga penutupan di akhir setiap bulan, Portolab menghitung ukuran portofolio Siti Rahayu setelah pembaruan riwayat harga yang menyimpan harga penutupan hari bursa pertama Agustus 2028.",
    marketWithoutHistoryForLecturer:
      "Saham Siti Rahayu dan IHSG baru sama-sama memiliki 0 imbal hasil bulanan dalam 60 bulan lengkap terakhir, dan IHSG memiliki imbal hasil paling sedikit, sedangkan Portolab menghitung ukuran portofolio hanya dari paling sedikit 24 imbal hasil bulanan. Portolab belum menyimpan riwayat harga IHSG selama satu bulan penuh, sehingga belum dapat memperkirakan kapan ukurannya tersedia. Portolab dapat memperkirakannya setelah pembaruan riwayat harga berikutnya menyimpan riwayat tersebut.",
    marketWithoutHistoryOfPortfolio:
      "Saham Anda dan IHSG baru sama-sama memiliki 0 imbal hasil bulanan dalam 60 bulan lengkap terakhir, dan IHSG memiliki imbal hasil paling sedikit, sedangkan Portolab menghitung ukuran portofolio hanya dari paling sedikit 24 imbal hasil bulanan. Portolab belum menyimpan riwayat harga IHSG selama satu bulan penuh, sehingga belum dapat memperkirakan kapan ukurannya tersedia. Portolab dapat memperkirakannya setelah pembaruan riwayat harga berikutnya menyimpan riwayat tersebut.",
    lineOfOneYear:
      "IHSG baru memiliki 12 imbal hasil bulanan dalam 60 bulan lengkap terakhir, sedangkan Portolab menghitung garis pasar sekuritas hanya dari paling sedikit 24 imbal hasil bulanan. Jika IHSG tetap memiliki harga penutupan di akhir setiap bulan, Portolab menghitung garis itu setelah pembaruan riwayat harga yang menyimpan harga penutupan hari bursa pertama Oktober 2027.",
    lineOfOneMonth:
      "IHSG baru memiliki 1 imbal hasil bulanan dalam 60 bulan lengkap terakhir, sedangkan Portolab menghitung garis pasar sekuritas hanya dari paling sedikit 24 imbal hasil bulanan. Jika IHSG tetap memiliki harga penutupan di akhir setiap bulan, Portolab menghitung garis itu setelah pembaruan riwayat harga yang menyimpan harga penutupan hari bursa pertama September 2028.",
    lineWithoutHistory:
      "IHSG baru memiliki 0 imbal hasil bulanan dalam 60 bulan lengkap terakhir, sedangkan Portolab menghitung garis pasar sekuritas hanya dari paling sedikit 24 imbal hasil bulanan. Portolab belum menyimpan riwayat harga IHSG selama satu bulan penuh, sehingga belum dapat memperkirakan kapan ukurannya tersedia. Portolab dapat memperkirakannya setelah pembaruan riwayat harga berikutnya menyimpan riwayat tersebut.",
    noVariation:
      "Imbal hasil BBCA sama di setiap bulan ukuran ini, sehingga variansnya nol, dan korelasi dengannya akan membagi dengan nol. Portolab menghitung ukurannya setelah pembaruan riwayat harga menyimpan harga penutupan suatu bulan yang memberi BBCA imbal hasil lain.",
    marketWithoutVariation:
      "Imbal hasil IHSG sama di setiap bulan ukuran ini, sehingga variansnya nol, dan korelasi dengannya akan membagi dengan nol. Portolab menghitung ukurannya setelah pembaruan riwayat harga menyimpan harga penutupan suatu bulan yang memberi IHSG imbal hasil lain.",
    noRiskFreeRate:
      "BI-Rate pada atau sebelum 31 Desember 2020, akhir bulan terakhir dari imbal hasil tersebut, belum tercatat di Portolab, sehingga ukurannya belum memiliki suku bunga bebas risiko. Beri tahu dosen Anda agar BI-Rate hari itu dapat ditambahkan.",
    noRiskFreeRateForLecturer:
      "BI-Rate pada atau sebelum 31 Desember 2020, akhir bulan terakhir dari imbal hasil tersebut, belum tercatat di Portolab, sehingga ukurannya belum memiliki suku bunga bebas risiko. Beri tahu orang yang menjalankan server Portolab ini agar BI-Rate hari itu dapat ditambahkan.",
    shortTooFewReturns:
      "Baru 21 dari 24 imbal hasil bulanan yang dibutuhkan beta dan volatilitas.",
    shortNoVariation: "Imbal hasil BBCA sama di setiap bulan",
    shortMarketWithoutVariation: "Imbal hasil IHSG sama di setiap bulan",
    shortNoRiskFreeRate:
      "BI-Rate pada atau sebelum 31 Desember 2020 belum tercatat",
  },
  en: {
    aadi: "AADI and the IHSG share 21 monthly returns in the latest 60 complete months, but Portolab computes the measures of a stock only from at least 24 monthly returns. If AADI and the IHSG keep a close at the end of every month, Portolab computes the measures of AADI after the update of the price history that stores the close of the first trading day of January 2027.",
    withoutHistory:
      "ADMR and the IHSG share 0 monthly returns in the latest 60 complete months, but Portolab computes the measures of a stock only from at least 24 monthly returns. Portolab has not stored a complete month of the price history of ADMR yet, so it cannot tell when the measures come. It can tell once the next update of the price history stores that history.",
    oneReturnOfPortfolio:
      "Your stocks and the IHSG share 1 monthly return in the latest 60 complete months, and ITMG has the fewest returns, but Portolab computes the measures of a portfolio only from at least 24 monthly returns. If the IHSG and each of your stocks keep a close at the end of every month, Portolab computes the measures of your portfolio after the update of the price history that stores the close of the first trading day of August 2028.",
    oneReturnForLecturer:
      "The stocks of Siti Rahayu and the IHSG share 1 monthly return in the latest 60 complete months, and ITMG has the fewest returns, but Portolab computes the measures of a portfolio only from at least 24 monthly returns. If the IHSG and each stock of Siti Rahayu keep a close at the end of every month, Portolab computes the measures of the portfolio of Siti Rahayu after the update of the price history that stores the close of the first trading day of August 2028.",
    marketWithoutHistoryForLecturer:
      "The stocks of Siti Rahayu and the IHSG share 0 monthly returns in the latest 60 complete months, and the IHSG has the fewest returns, but Portolab computes the measures of a portfolio only from at least 24 monthly returns. Portolab has not stored a complete month of the price history of the IHSG yet, so it cannot tell when the measures come. It can tell once the next update of the price history stores that history.",
    marketWithoutHistoryOfPortfolio:
      "Your stocks and the IHSG share 0 monthly returns in the latest 60 complete months, and the IHSG has the fewest returns, but Portolab computes the measures of a portfolio only from at least 24 monthly returns. Portolab has not stored a complete month of the price history of the IHSG yet, so it cannot tell when the measures come. It can tell once the next update of the price history stores that history.",
    lineOfOneYear:
      "The IHSG has 12 monthly returns in the latest 60 complete months, but Portolab computes the security market line only from at least 24 monthly returns. If the IHSG keeps a close at the end of every month, Portolab computes the line after the update of the price history that stores the close of the first trading day of October 2027.",
    lineOfOneMonth:
      "The IHSG has 1 monthly return in the latest 60 complete months, but Portolab computes the security market line only from at least 24 monthly returns. If the IHSG keeps a close at the end of every month, Portolab computes the line after the update of the price history that stores the close of the first trading day of September 2028.",
    lineWithoutHistory:
      "The IHSG has 0 monthly returns in the latest 60 complete months, but Portolab computes the security market line only from at least 24 monthly returns. Portolab has not stored a complete month of the price history of the IHSG yet, so it cannot tell when the measures come. It can tell once the next update of the price history stores that history.",
    noVariation:
      "The returns of BBCA are the same in every month of the measures, so their variance is zero, and a correlation with them would divide by zero. Portolab computes the measures after an update of the price history stores the close of a month that gives BBCA another return.",
    marketWithoutVariation:
      "The returns of the IHSG are the same in every month of the measures, so their variance is zero, and a correlation with them would divide by zero. Portolab computes the measures after an update of the price history stores the close of a month that gives the IHSG another return.",
    noRiskFreeRate:
      "Portolab has not recorded a BI-Rate on or before December 31, 2020, the end of the last month of the returns, so the measures have no risk-free rate. Tell your lecturer, so that the BI-Rate of that day can be added.",
    noRiskFreeRateForLecturer:
      "Portolab has not recorded a BI-Rate on or before December 31, 2020, the end of the last month of the returns, so the measures have no risk-free rate. Tell the person who runs this Portolab server, so that the BI-Rate of that day can be added.",
    shortTooFewReturns:
      "Only 21 of the 24 monthly returns that beta and volatility need.",
    shortNoVariation: "The returns of BBCA are the same in every month",
    shortMarketWithoutVariation:
      "The returns of the IHSG are the same in every month",
    shortNoRiskFreeRate:
      "No BI-Rate is recorded on or before December 31, 2020",
  },
};

for (const locale of locales) {
  const text = texts[locale];
  const language = languageNames[locale];

  test(`explains too few returns of a stock with the month that brings enough, or without it while a stock has no stored history, in ${language}`, () => {
    switchLocaleForTest(locale);
    expect(
      measureFailureText(failures.aadi, { kind: "stock", code: "AADI" }),
    ).toBe(text.aadi);
    expect(
      measureFailureText(failures.withoutHistory, {
        kind: "stock",
        code: "ADMR",
      }),
    ).toBe(text.withoutHistory);
  });

  test(`explains too few returns of a portfolio to its owner and to the lecturer, names the instrument with the fewest, and gives the month that brings enough, or says that the IHSG has no stored history, in ${language}`, () => {
    switchLocaleForTest(locale);
    for (const [reader, oneReturn, marketWithoutHistory] of [
      [owner, text.oneReturnOfPortfolio, text.marketWithoutHistoryOfPortfolio],
      [
        lecturer,
        text.oneReturnForLecturer,
        text.marketWithoutHistoryForLecturer,
      ],
    ] as const) {
      expect(
        measureFailureText(failures.oneReturn, { kind: "portfolio", reader }),
      ).toBe(oneReturn);
      expect(
        measureFailureText(failures.marketWithoutHistory, {
          kind: "portfolio",
          reader,
        }),
      ).toBe(marketWithoutHistory);
    }
  });

  test(`explains returns without variation of a stock or of the IHSG alike for a stock, a portfolio, and the security market line, and a missing BI-Rate with the step of the student or of the lecturer, in ${language}`, () => {
    switchLocaleForTest(locale);
    for (const [subject, noRiskFreeRate] of [
      [{ kind: "stock", code: "BBCA" }, text.noRiskFreeRate],
      [{ kind: "portfolio", reader: owner }, text.noRiskFreeRate],
      [{ kind: "portfolio", reader: lecturer }, text.noRiskFreeRateForLecturer],
      [{ kind: "market" }, text.noRiskFreeRate],
      [{ kind: "market", reader: lecturer }, text.noRiskFreeRateForLecturer],
    ] as const) {
      expect(measureFailureText(failures.noVariation, subject)).toBe(
        text.noVariation,
      );
      expect(measureFailureText(failures.marketWithoutVariation, subject)).toBe(
        text.marketWithoutVariation,
      );
      expect(measureFailureText(failures.noRiskFreeRate, subject)).toBe(
        noRiskFreeRate,
      );
    }
  });

  test(`explains too few returns of the IHSG for the security market line, with the month that brings enough, or without it while the IHSG has no stored history, in ${language}`, () => {
    switchLocaleForTest(locale);
    for (const [failure, expected] of [
      [failures.marketOfOneYear, text.lineOfOneYear],
      [failures.marketOfOneMonth, text.lineOfOneMonth],
      [failures.marketWithoutHistory, text.lineWithoutHistory],
    ] as const) {
      expect(measureFailureText(failure, { kind: "market" })).toBe(expected);
    }
  });

  test(`says in short why a stock has no measures, for a cell of the table of every stock, in ${language}`, () => {
    switchLocaleForTest(locale);
    expect(shortMeasureFailureText(failures.aadi)).toBe(
      text.shortTooFewReturns,
    );
    expect(shortMeasureFailureText(failures.noVariation)).toBe(
      text.shortNoVariation,
    );
    expect(shortMeasureFailureText(failures.marketWithoutVariation)).toBe(
      text.shortMarketWithoutVariation,
    );
    expect(shortMeasureFailureText(failures.noRiskFreeRate)).toBe(
      text.shortNoRiskFreeRate,
    );
  });
}

const riskTexts: Record<
  Locale,
  { noVariation: string; betaOfZero: string; betaBelowZero: string }
> = {
  id: {
    noVariation:
      "Imbal hasil portofolio sama di setiap bulan, sehingga varians dan simpangan bakunya nol, dan ukuran yang membagi dengan keduanya tidak memiliki nilai. Portolab menghitung ukuran seperti itu setelah suatu order tereksekusi atau pembaruan riwayat harga memberi portofolio imbal hasil yang berbeda dari bulan ke bulan.",
    betaOfZero:
      "Rasio Treynor membagi imbal hasil di atas suku bunga bebas risiko dengan beta, sehingga memerlukan beta di atas nol, tetapi beta portofolio ini 0,00. Beta nol membuat pembagian itu tidak terdefinisi, dan beta di bawah nol akan membuat imbal hasil di bawah suku bunga bebas risiko tampak sebagai imbalan atas risiko. Portolab menghitung rasio ini setelah suatu order tereksekusi atau pembaruan riwayat harga memberi portofolio beta di atas nol.",
    betaBelowZero:
      "Rasio Treynor membagi imbal hasil di atas suku bunga bebas risiko dengan beta, sehingga memerlukan beta di atas nol, tetapi beta portofolio ini -0,12. Beta nol membuat pembagian itu tidak terdefinisi, dan beta di bawah nol akan membuat imbal hasil di bawah suku bunga bebas risiko tampak sebagai imbalan atas risiko. Portolab menghitung rasio ini setelah suatu order tereksekusi atau pembaruan riwayat harga memberi portofolio beta di atas nol.",
  },
  en: {
    noVariation:
      "The returns of the portfolio are the same in every month, so its variance and its standard deviation are zero, and a measure that divides by them has no value. Portolab computes such a measure once an order fills or an update of the price history gives the portfolio returns that differ from month to month.",
    betaOfZero:
      "The Treynor ratio divides the return above the risk-free rate by beta, so it needs a beta above zero, but the beta of the portfolio is 0.00. A beta of zero leaves the division undefined, and a beta below zero would turn a return below the risk-free rate into a reward for risk. Portolab computes the ratio once an order fills or an update of the price history gives the portfolio a beta above zero.",
    betaBelowZero:
      "The Treynor ratio divides the return above the risk-free rate by beta, so it needs a beta above zero, but the beta of the portfolio is -0.12. A beta of zero leaves the division undefined, and a beta below zero would turn a return below the risk-free rate into a reward for risk. Portolab computes the ratio once an order fills or an update of the price history gives the portfolio a beta above zero.",
  },
};

for (const locale of locales) {
  test(`explains why a portfolio lacks a measure that divides by its risk: returns without variation, a beta of zero, and a beta below zero, in ${languageNames[locale]}`, () => {
    switchLocaleForTest(locale);
    const text = riskTexts[locale];
    expect(riskMeasureFailureText({ kind: "noPortfolioVariation" })).toBe(
      text.noVariation,
    );
    // Cash alone has a beta of zero, and a portfolio of a stock that rises when the IHSG falls has a beta below zero.
    expect(
      riskMeasureFailureText({ kind: "betaNotPositive", beta: beta(0) }),
    ).toBe(text.betaOfZero);
    expect(
      riskMeasureFailureText({ kind: "betaNotPositive", beta: beta(-0.1234) }),
    ).toBe(text.betaBelowZero);
  });
}
