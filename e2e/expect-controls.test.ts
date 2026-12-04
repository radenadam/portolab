import { expect, test } from "@playwright/test";
import { expectCheckboxBox } from "./expect-checkbox-box.ts";
import { expectPopoversBeside } from "./expect-popovers-beside.ts";
import { expectSwitchesInPlace } from "./expect-switches-in-place.ts";

const popoverAddress = "/fixture-popover";

const popoverCases = [
  {
    name: "accepts a stable popover beside its opener",
    style: "",
    failure: undefined,
  },
  {
    name: "rejects an opener whose target stays closed",
    style: "",
    cancel: true,
    failure: "opens",
  },
  {
    name: "rejects a popover far from its opener",
    style: "margin-block: 48px",
    failure: "stands beside its button",
  },
  {
    name: "rejects a popover that leaves the screen",
    style: "transform: translateX(-400px)",
    failure: "stays inside the screen",
  },
  {
    name: "rejects a popover with sideways overflow",
    style: "white-space: nowrap; width: 30px",
    failure: "never scrolls sideways",
  },
  {
    name: "rejects a popover that moves after opening",
    style: "animation: move 400ms linear both",
    failure: "keeps its size and place",
  },
] as const;

for (const fixture of popoverCases) {
  const { name, style, failure } = fixture;
  test(name, async ({ page }) => {
    await page.route(`**${popoverAddress}`, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `
        <!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          button { margin: 80px 40px 0; anchor-name: --opener; }
          #card { --popover-gap: 6px; position-anchor: --opener; position-area: bottom;
            inset: auto; margin: var(--popover-gap) 0; width: 100px; padding: 0; ${style}; }
          @keyframes move { from { transform: translateX(0); } to { transform: translateX(20px); } }
        </style>
        <button popovertarget="card" ${"cancel" in fixture ? 'onclick="event.preventDefault()"' : ""}>Open</button>
        <div id="card" popover>Popover content</div>`,
      }),
    );
    const check = expectPopoversBeside(page, popoverAddress);
    if (failure === undefined) await expect(check).resolves.toBe(1);
    else await expect(check).rejects.toThrow(failure);
  });
}

const switchAddress = "/fixture-switch";

const switchCases = [
  {
    name: "accepts a same-document switch and ignores .data in a query",
    change: 'void fetch("?filename=notes.data");',
    failure: undefined,
  },
  {
    name: "rejects a switch that reloads the document",
    change: "location.assign(link.href); return;",
    failure: "keeps the document",
  },
  {
    name: "rejects a switch that moves the page",
    change: "scrollTo(0, 0);",
    failure: "keeps the scroll position",
  },
  {
    name: "rejects a switch that loads data",
    change: 'void fetch("/fixture-switch.data?selection=second");',
    failure: "asks the server for nothing",
  },
  {
    name: "rejects a switch that leaves its old option selected",
    change: "return;",
    failure: "toBe",
  },
] as const;

for (const { name, change, failure } of switchCases) {
  test(name, async ({ page }) => {
    await page.route("**/fixture-switch**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
      <main style="min-height: 1800px; padding-top: 400px">
        <nav aria-label="Range"><a href="?range=first">First</a> <a href="?range=second">Second</a></nav>
      </main>
      <script>
        const choices = document.querySelectorAll("nav a");
        const choose = () => {
          const current = new URLSearchParams(location.search).get("range") ?? "first";
          for (const choice of choices) {
            if (choice.search === "?range=" + current) choice.setAttribute("aria-current", "true");
            else choice.removeAttribute("aria-current");
          }
        };
        choose();
        document.querySelector("nav").addEventListener("click", (event) => {
          event.preventDefault();
          const link = event.target.closest("a");
          ${change}
          history.replaceState(null, "", link.href);
          choose();
        });
      </script>`,
      }),
    );
    const check = expectSwitchesInPlace(page, switchAddress);
    if (failure === undefined) await expect(check).resolves.toBe(1);
    else await expect(check).rejects.toThrow(failure);
  });
}

for (const [name, target, drawing, failure] of [
  [
    "accepts a checkbox box that fills and restores the starting state",
    "",
    "content: '';",
    undefined,
  ],
  [
    "rejects a checkbox without its drawn box",
    "",
    "content: none; width: 0; height: 0;",
    "The unchecked control and its box match their tokens",
  ],
  [
    "rejects a checkbox whose fill stays the same",
    "",
    "content: ''; background: white !important;",
    "The checked box uses the data color",
  ],
  [
    "rejects a checkbox with a touch area as small as its box",
    "width: var(--size-checkbox); height: var(--size-checkbox);",
    "content: '';",
    "The unchecked control and its box match their tokens",
  ],
] as const) {
  test(name, async ({ page }) => {
    await page.setContent(`
      <style>
        :root { --size-touch-target: 44px; --size-checkbox: 18px; --color-panel: white; --color-data: blue; }
        input { appearance: none; display: grid; place-items: center; width: var(--size-touch-target); height: var(--size-touch-target); ${target} }
        input::before { width: var(--size-checkbox); height: var(--size-checkbox); background: var(--color-panel); ${drawing} }
        input:checked::before { background: var(--color-data); }
      </style>
      <input type="checkbox" aria-label="Choice">`);
    const checkbox = page.getByRole("checkbox");
    const check = expectCheckboxBox(checkbox);
    if (failure === undefined) {
      await check;
      await expect(checkbox).not.toBeChecked();
    } else await expect(check).rejects.toThrow(failure);
  });
}
