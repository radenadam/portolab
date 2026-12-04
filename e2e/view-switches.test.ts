import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import { baseLocale } from "../app/paraglide/runtime.js";
import { bbcaHolding } from "./bbca-holding.ts";
import { expectSwitchesInPlace } from "./expect-switches-in-place.ts";
import { storeTestHolding } from "./store-test-holding.ts";
import { studentOfNewClass } from "./student-of-new-class.ts";
import { widestClassNames } from "./widest-class-names.ts";

/** A screen with switches of a view, as one reader of a class whose student holds BBCA opens it. */
interface SwitchScreen {
  reader: "student" | "lecturer";
  path: (addresses: { classPath: string; studentPath: string }) => string;
}

const screens: readonly SwitchScreen[] = [
  { reader: "student", path: ({ classPath }) => classPath },
  { reader: "student", path: ({ classPath }) => `${classPath}?view=time` },
  { reader: "student", path: ({ classPath }) => `${classPath}/market` },
  {
    reader: "student",
    path: ({ classPath }) => `${classPath}/market?view=map`,
  },
  { reader: "student", path: ({ classPath }) => `${classPath}/stocks/BBCA` },
  {
    reader: "student",
    path: ({ classPath }) => `${classPath}/stocks/BBCA/buy`,
  },
  { reader: "student", path: ({ classPath }) => `${classPath}/analysis` },
  { reader: "student", path: ({ classPath }) => `${classPath}/activity` },
  { reader: "lecturer", path: ({ classPath }) => classPath },
  { reader: "lecturer", path: ({ classPath }) => `${classPath}/students` },
  { reader: "lecturer", path: ({ studentPath }) => studentPath },
  {
    reader: "lecturer",
    path: ({ studentPath }) => `${studentPath}/analysis`,
  },
  { reader: "lecturer", path: ({ studentPath }) => `${studentPath}/journal` },
  {
    reader: "lecturer",
    path: ({ classPath }) => `${classPath}/demonstration`,
  },
  {
    reader: "lecturer",
    path: ({ classPath }) => `${classPath}/demonstration/activity`,
  },
  {
    reader: "lecturer",
    path: ({ classPath }) => `${classPath}/demonstration/analysis`,
  },
];

async function classWithHolding(
  page: Page,
  browser: Browser,
): Promise<{
  readers: Record<SwitchScreen["reader"], Page>;
  addresses: { classPath: string; studentPath: string };
}> {
  const { student, classId, classPath } = await studentOfNewClass(
    page,
    browser,
    { locale: baseLocale, ...widestClassNames },
  );
  storeTestHolding(classId, bbcaHolding);
  await page.goto(`${classPath}/students`);
  const studentLink = page.locator(`main a[href^="${classPath}/students/"]`);
  await expect(studentLink.first()).toBeVisible();
  const studentPath = new URL(
    (await studentLink.first().getAttribute("href")) ?? "",
    page.url(),
  ).pathname;
  return {
    readers: { student, lecturer: page },
    addresses: { classPath, studentPath },
  };
}

for (const [index, screen] of screens.entries()) {
  test(`changes each view of screen ${String(index + 1)} of the ${screen.reader} in place, keeping the scroll position and the document`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000);
    const { readers, addresses } = await classWithHolding(page, browser);
    const clicked = await expectSwitchesInPlace(
      readers[screen.reader],
      screen.path(addresses),
    );
    expect(clicked).toBeGreaterThan(0);
  });
}
