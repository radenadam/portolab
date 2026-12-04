import { expect } from "@playwright/test";
import type { Page, Request } from "@playwright/test";

/** An option of a switch of a view: a group of links in the main part of a page, of which one carries `aria-current` as the chosen option. */
interface SwitchOption {
  group: number;
  label: string;
  option: string;
}

/**
 * Finds the options that are not chosen of every switch of a view on the page. Given one of them, it marks its link with `data-switch-target`, scrolls the page so that the link stands below the top bar, and marks the window, so that a test can see whether the document survives a click.
 *
 * Playwright sends this function to the browser as its source, so it holds every helper that it calls.
 */
function inspectSwitches(marked: SwitchOption | null): SwitchOption[] {
  function switchGroups(): Element[] {
    // A dialog that holds the page, such as the ticket on a phone, leaves the switches behind it out of reach.
    const modal = document.querySelector("dialog:modal");
    const groups: Element[] = [];
    for (const current of document.querySelectorAll(
      'main a[aria-current]:not([aria-current="step"])',
    )) {
      const group = current.parentElement;
      if (
        group === null ||
        groups.includes(group) ||
        !group.checkVisibility() ||
        (modal !== null && !modal.contains(group))
      )
        continue;
      if (group.querySelectorAll(":scope > a").length > 1) groups.push(group);
    }
    return groups;
  }
  // A switch inside a part that scrolls on its own, such as the docked ticket, moves to the middle of that part too, clear of a bar that stays at its edge.
  function showInScrollingPart(link: Element): void {
    for (
      let part = link.parentElement;
      part !== null && part !== document.body;
      part = part.parentElement
    ) {
      const overflow = getComputedStyle(part).overflowY;
      if (
        ["auto", "scroll"].includes(overflow) &&
        part.scrollHeight > part.clientHeight
      ) {
        part.scrollTop +=
          link.getBoundingClientRect().top -
          part.getBoundingClientRect().top -
          part.clientHeight / 2;
        return;
      }
    }
  }
  const groups = switchGroups();
  const options = groups.flatMap((group, index) =>
    [...group.querySelectorAll(":scope > a:not([aria-current])")]
      .filter((link) => link.checkVisibility())
      .map((link) => ({
        group: index,
        label: group.getAttribute("aria-label") ?? "",
        option: link.textContent.trim(),
      })),
  );
  if (marked === null) return options;
  const group =
    marked.label === ""
      ? groups[marked.group]
      : groups.find(
          (candidate) => candidate.getAttribute("aria-label") === marked.label,
        );
  const link = [...(group?.querySelectorAll(":scope > a") ?? [])].find(
    (candidate) => candidate.textContent.trim() === marked.option,
  );
  if (link === undefined)
    throw new Error(`The option "${marked.option}" is missing.`);
  link.setAttribute("data-switch-target", "");
  scrollTo(0, Math.max(0, link.getBoundingClientRect().top + scrollY - 120));
  showInScrollingPart(link);
  (window as unknown as { switchMarker: boolean }).switchMarker = true;
  return options;
}

function isChosen({ label, option }: SwitchOption): boolean {
  return [...document.querySelectorAll("main a[aria-current]")].some(
    (link) =>
      link.textContent.trim() === option &&
      (link.parentElement?.getAttribute("aria-label") ?? "") === label,
  );
}

/**
 * Clicks every option of every switch of a view on a page, each from the page as it loads, and checks that the switch changes its part in place: the clicked option becomes the chosen one, the document stays the same, and the page keeps its scroll position, unless the new view is too short to hold it. A switch that stays on the same path, such as the axis of a map, the range of a chart, or the filter of a list, also asks the server for nothing, because its page holds the data of every option. A tab that opens another page of a section loads the data of that page. Returns how many options it clicked, so that a test can check that the page has switches at all.
 */
export async function expectSwitchesInPlace(
  page: Page,
  address: string,
): Promise<number> {
  await page.goto(address);
  // A page that holds a form, such as the ticket, draws it again once it runs in the browser, which would replace a marked link.
  await page.waitForLoadState("networkidle");
  const options = await page.evaluate(inspectSwitches, null);
  for (const option of options) {
    const what = `${address}: "${option.option}" of "${option.label}"`;
    // The ticket remembers its draft, so each option starts from the page as a reader first opens it.
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.goto(address);
    // A page that holds a form, such as the ticket, draws it again once it runs in the browser, which would replace a marked link.
    await page.waitForLoadState("networkidle");
    await page.evaluate(inspectSwitches, option);
    const target = page.locator("[data-switch-target]");
    const before = await page.evaluate(() => scrollY);
    const samePath =
      new URL((await target.getAttribute("href")) ?? "", page.url())
        .pathname === new URL(page.url()).pathname;
    const dataRequests: string[] = [];
    const recordData = (request: Request): void => {
      // The pointer that rests on a tab prefetches the data of its page, which the server answers without data, so only the request of the click counts.
      if (
        request.url().includes(".data") &&
        request.headers()["sec-purpose"] === undefined
      )
        dataRequests.push(request.url());
    };
    page.on("request", recordData);
    await target.click();
    await expect.poll(() => page.evaluate(isChosen, option), what).toBe(true);
    await page.waitForLoadState("networkidle");
    page.off("request", recordData);
    const after = await page.evaluate(() => ({
      kept:
        (window as unknown as { switchMarker?: boolean }).switchMarker === true,
      scroll: scrollY,
      most: document.documentElement.scrollHeight - innerHeight,
    }));
    expect(after.kept, `${what} keeps the document`).toBe(true);
    expect(
      Math.abs(after.scroll - Math.min(before, after.most)),
      `${what} keeps the scroll position ${String(before)}, but it moves to ${String(after.scroll)} of at most ${String(after.most)}`,
    ).toBeLessThanOrEqual(1);
    if (samePath)
      expect(dataRequests, `${what} asks the server for nothing`).toEqual([]);
  }
  return options.length;
}
