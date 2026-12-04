import { expect, test } from "@playwright/test";
import { baseLocale } from "../app/paraglide/runtime.js";
import { bbcaHolding } from "./bbca-holding.ts";
import { expectPopoversBeside } from "./expect-popovers-beside.ts";
import { storeTestHolding } from "./store-test-holding.ts";
import { studentOfNewClass } from "./student-of-new-class.ts";
import { widestClassNames } from "./widest-class-names.ts";

const studentScreens: readonly ((classPath: string) => string)[] = [
  (classPath) => classPath,
  (classPath) => `${classPath}/analysis`,
  (classPath) => `${classPath}/stocks/BBCA`,
];

for (const [index, screen] of studentScreens.entries()) {
  test(`opens each popover of screen ${String(index + 1)} of the student beside its button at its final size`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000);
    const { student, classId, classPath } = await studentOfNewClass(
      page,
      browser,
      { locale: baseLocale, ...widestClassNames },
    );
    storeTestHolding(classId, bbcaHolding);
    expect(
      await expectPopoversBeside(student, screen(classPath)),
    ).toBeGreaterThan(0);
  });
}

test("opens each popover of Kelas beside its button at its final size, the card of the code for joining included", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const { classPath } = await studentOfNewClass(page, browser, {
    locale: baseLocale,
    ...widestClassNames,
  });
  expect(await expectPopoversBeside(page, classPath)).toBeGreaterThan(0);
});
