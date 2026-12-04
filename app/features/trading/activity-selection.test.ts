import { activityFilters } from "./activity-options";
import { languageNames } from "~/language-names";
import { locales } from "~/paraglide/runtime.js";
import type { Locale } from "~/paraglide/runtime.js";
import { switchLocaleForTest } from "~/switch-locale-for-test";
import { expect, test } from "vitest";
import { fieldMaximumLength } from "~/form-size";
import { activityStatus, readActivitySelection } from "./activity-selection";
import { activityNowForTest, activityOrderForTest } from "./activity-for-test";

test("reads each status of an address, defaults a missing status to all, and refuses other input", () => {
  for (const filter of activityFilters)
    expect(readActivitySelection(`?status=${filter}`)).toEqual({
      filter,
      fields: undefined,
    });
  expect(readActivitySelection("")).toEqual({
    filter: "all",
    fields: undefined,
  });
  for (const value of ["unknown", "x".repeat(100_000)])
    expect(readActivitySelection(`?status=${value}`)).toMatchObject({
      filter: "all",
      fields: { status: value },
    });
});

const longText: Record<Locale, readonly [string, string]> = {
  id: [
    'Kolom "Saring menurut status" berisi 8.001 karakter, lebih banyak daripada yang diterima kolom ini. Isi kolom itu dengan teks yang dimintanya.',
    'Kolom "Saring menurut status" berisi 800.000 karakter, lebih banyak daripada yang diterima kolom ini. Isi kolom itu dengan teks yang dimintanya.',
  ],
  en: [
    'The field "Filter by status" has 8,001 characters, more than this field takes. Fill it in with the text that it asks for.',
    'The field "Filter by status" has 800,000 characters, more than this field takes. Fill it in with the text that it asks for.',
  ],
};
for (const locale of locales) {
  test(`bounds query choices before describing input beyond the field limit in ${languageNames[locale]}`, () => {
    switchLocaleForTest(locale);
    expect(
      readActivitySelection(`?status=${"x".repeat(fieldMaximumLength)}`).fields
        ?.statusFailure,
    ).toContain("x".repeat(fieldMaximumLength));
    for (const index of [0, 1] as const) {
      const length = (
        [fieldMaximumLength + 1, fieldMaximumLength * 100] as const
      )[index];
      expect(
        readActivitySelection(`?status=${"x".repeat(length)}`).fields
          ?.statusFailure,
      ).toBe(longText[locale][index]);
    }
  });
}

test("groups waiting and resting together and derives expiry at its exact moment", () => {
  for (const kind of ["waiting", "resting"] as const) {
    const order = activityOrderForTest(1, { state: { kind } });
    expect(activityStatus(order, activityNowForTest)).toBe("waiting");
    expect(activityStatus(order, new Date(order.expiresAt.getTime() - 1))).toBe(
      "waiting",
    );
    expect(activityStatus(order, order.expiresAt)).toBe("expired");
  }
});

test("reads the filter of an address, and shows every order with the field of a status that does not exist", () => {
  switchLocaleForTest("en");
  expect(readActivitySelection("?status=filled&returnTo=%2F")).toEqual({
    filter: "filled",
    fields: undefined,
  });
  expect(readActivitySelection("")).toEqual({
    filter: "all",
    fields: undefined,
  });
  const refused = readActivitySelection("?status=lost");
  expect(refused.filter).toBe("all");
  expect(refused.fields?.status).toBe("lost");
  expect(refused.fields?.statusFailure).toContain('"lost"');
});
