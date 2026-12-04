import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/**
 * Clicks every visible button of a page that opens a popover, each from the page as it loads, and checks that the popover opens beside its button and inside the screen, that it keeps its size and place from its first frame on, and that it never scrolls sideways. A sheet, which no button anchors, only has to open. Returns how many popovers it opened, so that a test can check that the page has popovers at all.
 */
export async function expectPopoversBeside(
  page: Page,
  address: string,
): Promise<number> {
  await page.goto(address);
  const openers = await page.evaluate(() =>
    [...document.querySelectorAll("[popovertarget]")].flatMap(
      (button, index) =>
        button.checkVisibility() && button.getBoundingClientRect().width > 0
          ? [index]
          : [],
    ),
  );
  for (const index of openers) {
    await page.goto(address);
    const button = page.locator("[popovertarget]").nth(index);
    await button.scrollIntoViewIfNeeded();
    const target = (await button.getAttribute("popovertarget")) ?? "";
    await page.evaluate((target) => {
      const popover = document.getElementById(target);
      const frames: string[] = [];
      (window as unknown as { popoverFrames: string[] }).popoverFrames = frames;
      popover?.addEventListener(
        "toggle",
        () => {
          const start = performance.now();
          const record = (): void => {
            const box = popover.getBoundingClientRect();
            frames.push(
              [box.x, box.y, box.width, box.height]
                .map((value) => String(Math.round(value)))
                .join(","),
            );
            if (performance.now() - start < 600) requestAnimationFrame(record);
          };
          record();
        },
        { once: true },
      );
    }, target);
    await button.click();
    await page.waitForTimeout(700);
    const what = `${address}: the popover of "${(await button.getAttribute("aria-label")) ?? (await button.innerText())}"`;
    const shown = await page.evaluate(
      ({ target, index }) => {
        const popover = document.getElementById(target);
        const opener = document.querySelectorAll("[popovertarget]")[index];
        if (popover === null || opener === undefined) return undefined;
        const probe = document.createElement("div");
        probe.style.cssText =
          "position: absolute; width: var(--popover-gap, 0px)";
        popover.append(probe);
        // One pixel on each edge allows for the borders and fractional positions.
        const largestGap = probe.getBoundingClientRect().width + 2;
        probe.remove();
        const box = popover.getBoundingClientRect();
        const anchor = opener.getBoundingClientRect();
        return {
          open: popover.matches(":popover-open"),
          // A sheet, such as every reason of Kelas, rises from the edge of the screen instead of standing beside its button.
          sheet: getComputedStyle(popover).positionArea === "none",
          gap: Math.min(
            Math.abs(box.top - anchor.bottom),
            Math.abs(anchor.top - box.bottom),
          ),
          largestGap,
          inside:
            box.top >= -1 &&
            box.left >= -1 &&
            box.bottom <= innerHeight + 1 &&
            box.right <= innerWidth + 1,
          sideways: popover.scrollWidth > popover.clientWidth + 1,
          frames: new Set(
            (window as unknown as { popoverFrames: string[] }).popoverFrames,
          ).size,
        };
      },
      { target, index },
    );
    if (shown === undefined) throw new Error(`${what} has no target.`);
    expect(shown.open, `${what} opens`).toBe(true);
    if (shown.sheet) continue;
    expect(shown.gap, `${what} stands beside its button`).toBeLessThanOrEqual(
      shown.largestGap,
    );
    expect(shown.inside, `${what} stays inside the screen`).toBe(true);
    expect(shown.sideways, `${what} never scrolls sideways`).toBe(false);
    expect(shown.frames, `${what} keeps its size and place`).toBe(1);
  }
  return openers.length;
}
